import {fitPhoto,movePhoto,MAX_ZOOM,readPage,pageCount,canReadText} from '../core/reading.js';
import {readingTarget,readingTrail} from '../core/reading-trail.js';
import {storage} from '../core/storage.js';
import {downloadDocument} from '../core/documents.js';
import {returnPoint} from './return-point.js';
import {openSurface,moveContent,followDrag,releaseDrag} from '../engines/motion.js';
import {icon} from './icons.js';

const origin=()=>({x:0,y:0,zoom:1});
const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const point=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});

// A single reader for all entry points, including unsaved attachments.
// It borrows a file on demand. No view operation changes the stored image.
export function createReader({store,sound}){
    const dialog=document.createElement('dialog');
    dialog.className='aw-photo-viewer reader';
    dialog.setAttribute('aria-labelledby','reader-name');
    dialog.innerHTML=`
        <header class="aw-viewer-header">
            <div><small class="reader-position" aria-live="polite"></small>
                <h2 id="reader-name" class="aw-viewer-name"></h2></div>
            <button type="button" data-op="expand" aria-label="Убрать панели" aria-pressed="false" hidden></button>
            <button type="button" class="aw-viewer-close" data-op="close" aria-label="Закрыть просмотр" autofocus></button>
        </header>
        <label class="reader-seek" hidden>
            <input type="range" min="0" max="100" step=".1" aria-label="Позиция в тексте">
            <output aria-hidden="true"></output>
        </label>
        <div class="reader-surface">
            <div class="reader-stage" tabindex="-1" aria-label="Область фотографии" role="group"></div>
            <article class="reader-text" tabindex="0" hidden></article>
            <p class="reader-status" role="status"></p>
        </div>
        <footer>
            <div class="reader-hint"></div>
            <div class="reader-tools" role="group" aria-label="Управление просмотром">
                <button type="button" data-op="back" aria-label="Назад"></button>
                <button type="button" data-op="minus" aria-label="Уменьшить"></button>
                <button type="button" data-op="reset" aria-label="Сбросить масштаб и поворот"></button>
                <button type="button" data-op="add" aria-label="Увеличить"></button>
                <button type="button" data-op="rotate" aria-label="Повернуть по часовой стрелке"></button>
                <button type="button" data-op="download" aria-label="Скачать документ"></button>
                <button type="button" data-op="next" aria-label="Далее"></button>
            </div>
        </footer>`;
    document.body.append(dialog);
    const get=s=>dialog.querySelector(s);
    const stage=get('.reader-stage'),text=get('.reader-text'),name=get('#reader-name');
    const seek=get('.reader-seek'),slider=seek.querySelector('input'),percent=seek.querySelector('output');
    const position=get('.reader-position'),status=get('.reader-status'),hint=get('.reader-hint');
    const controls=Object.fromEntries([...dialog.querySelectorAll('[data-op]')].map(b=>[b.dataset.op,b]));
    for(const [op,b] of Object.entries(controls))if(op!=='reset')b.append(icon(op));
    let files=[],file=null,blob=null,content='',index=0,count=0,generation=0,restore=null;
    const preferred=Number(storage.getItem('pi-reader-font'));
    let image=null,url='',turns=0,frame=null,view=origin(),font=preferred>=14&&preferred<=26?preferred:17,photo=false;
    let gesture=null,lastTap=null;
    const pointers=new Map();
    let session;
    try{session=window.sessionStorage;}catch{}
    const trail=readingTrail(session);
    let place=null,dragging=false;

    function paintSeek(value){
        const label=Math.round(value)+'%';
        if(percent.textContent!==label)percent.textContent=label;
        slider.setAttribute('aria-valuetext',label);
    }
    function trackText(){
        if(!place||!dialog.open||photo||dragging)return;
        const length=text.scrollHeight-text.clientHeight;
        place.fraction=length?Math.max(0,Math.min(1,text.scrollTop/length)):0;
        const value=100*(index+(length?place.fraction:index===count-1?1:0))/count;
        slider.value=String(value);
        paintSeek(value);
    }
    function checkpoint(){
        if(place&&file?.id)trail.save(file.id,place);
    }
    text.addEventListener('scroll',trackText,{passive:true});
    window.addEventListener('pagehide',checkpoint);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint();});
    slider.oninput=()=>{dragging=true;paintSeek(Number(slider.value));};
    slider.onchange=()=>{
        dragging=false;
        const {page,fraction}=readingTarget(Number(slider.value),count);
        if(page===index){
            text.scrollTop=fraction*(text.scrollHeight-text.clientHeight);
            trackText();
        }else{
            const focused=document.activeElement===slider;
            void showPage(page,fraction).then(()=>{
                if(focused&&dialog.open&&!slider.disabled&&document.activeElement===document.body)slider.focus({preventScroll:true});
            });
        }
    };
    slider.onpointercancel=slider.onblur=()=>{dragging=false;trackText();};

    function release(){
        releaseDrag(image);
        place=null;dragging=false;
        generation++;gesture=null;lastTap=null;pointers.clear();
        if(url)URL.revokeObjectURL(url);
        url='';image=null;frame=null;stage.replaceChildren();text.textContent='';
    }
    function clearSource(){
        checkpoint();
        release();files=[];file=null;blob=null;content='';
        seek.hidden=true;
        setImmersive(false);
    }
    dialog.addEventListener('close',()=>{
        if(dialog.open)return;
        clearSource();
        document.documentElement.classList.remove('reading');
        restore?.();restore=null;
    });
    function draw(){
        if(!frame||!image)return;
        const {x,y,zoom}=view;
        image.style.transform='translate('+x+'px,'+y+'px) rotate('+turns*90+'deg) scale('+zoom+')';
        const value=Math.round(zoom*100)+'%';
        if(controls.reset.textContent!==value)controls.reset.textContent=value;
        controls.minus.disabled=zoom<=1;controls.add.disabled=zoom>=MAX_ZOOM;
        stage.dataset.zoomed=String(zoom>1);
        if(!dialog.contains(document.activeElement))stage.focus({preventScroll:true});
    }
    function fit(preserve=false){
        if(!image?.naturalWidth||!stage.clientWidth||!stage.clientHeight)return;
        const old=frame;
        frame=fitPhoto(image.naturalWidth,image.naturalHeight,stage.clientWidth,stage.clientHeight,turns);
        image.style.width=frame.width+'px';image.style.height=frame.height+'px';
        if(preserve&&old&&view.zoom>1){
            // Keep the same point centred on rotation or when hiding controls.
            const x=view.x*frame.w/old.w,y=view.y*frame.h/old.h;
            view=movePhoto(frame,{x,y,zoom:view.zoom},view.zoom);
        }else view=origin();
        draw();
    }
    function setImmersive(on){
        dialog.classList.toggle('reader-immersive',on);
        controls.expand.replaceChildren(icon(on?'collapse':'expand'));
        controls.expand.setAttribute('aria-label',on?'Показать панели':'Убрать панели');
        controls.expand.setAttribute('aria-pressed',String(on));
        get('footer').hidden=on;
    }
    function resize(){
        if(!dialog.open)return;
        if(photo)fit(true);
        else if(place)positionText(place.fraction);
    }
    if(globalThis.ResizeObserver)new ResizeObserver(resize).observe(get('.reader-surface'));
    else window.addEventListener('resize',resize);
    function positionText(fraction){
        if(!place)return;
        // Check overflow at full height first so short text never needs an
        // extra control. A hidden seek bar has no effect on the reading area.
        if(count===1)seek.hidden=true;
        seek.hidden=count===1&&text.scrollHeight<=text.clientHeight+1;
        text.scrollTop=fraction*(text.scrollHeight-text.clientHeight);
        trackText();
    }
    function setFont(size){
        const fraction=text.scrollTop/Math.max(1,text.scrollHeight-text.clientHeight);
        font=Math.max(14,Math.min(26,size));
        text.style.fontSize=font+'px';
        if(place){
            positionText(fraction);
            storage.setItem('pi-reader-font',String(font));
        }
        controls.reset.textContent=font+' px';
        controls.minus.disabled=font<=14;controls.add.disabled=font>=26;
        if(!dialog.contains(document.activeElement))text.focus({preventScroll:true});
    }
    function zoomBy(factor,centre){
        if(!photo){setFont(font+(factor>1?2:-2));return;}
        if(!frame)return;
        view=movePhoto(frame,view,view.zoom*factor,centre);
        draw();
    }
    function showPosition(){
        const what=photo?'Фото':file?'Документ':'Текст';
        position.textContent=what+(count>1?'  ·  '+(index+1)+' из '+count:'');
        for(const dir of ['back','next'])controls[dir].hidden=count<2;
        controls.back.disabled=index===0;controls.next.disabled=index===count-1;
        controls.download.hidden=!file;controls.rotate.hidden=!photo;
        controls.expand.hidden=!photo;
        controls.reset.setAttribute('aria-label',photo?'Сбросить масштаб и поворот':'Исходный размер текста');
        hint.textContent=photo?'Двойное касание для масштаба'+(count>1?' · Свайп для смены фото':'')
            :count>1?'Длинный документ разбит на части':'';
    }
    async function showPage(next,fraction=0,resume=false){
        const direction=resume?0:Math.sign(next-index);
        checkpoint();
        release();
        slider.disabled=true;
        const token=generation,active=()=>dialog.open&&generation===token;
        index=next;turns=0;
        stage.hidden=!photo;text.hidden=photo;
        status.textContent='Загрузка…';
        controls.add.disabled=controls.minus.disabled=true;
        controls.reset.textContent='100%';
        controls.download.disabled=controls.reset.disabled=controls.rotate.disabled=true;
        if(photo)name.textContent=files[index].name;
        showPosition();
        try{
            if(photo){
                const selected=files[index];
                const raw=await store.blob(selected);
                if(!active())return;
                image=new Image();
                image.className='aw-viewer-image';image.alt=selected.name;
                image.draggable=false;
                url=URL.createObjectURL(raw);
                image.src=url;
                await image.decode();
                if(!active())return;
                stage.append(image);fit();
                controls.rotate.disabled=false;
            }else{
                if(file&&!blob){
                    const raw=await store.blob(file);
                    if(!active())return;
                    blob=raw;count=pageCount(blob);
                    const previous=resume?trail.get(file.id,count):null;
                    if(previous){index=previous.page;fraction=previous.fraction;}
                    showPosition();
                }
                if(file)controls.download.disabled=false;
                const value=blob?await readPage(blob,index):content;
                if(!active())return;
                text.textContent=value;text.scrollTop=0;setFont(font);
                place={page:index,fraction};
                slider.disabled=false;
                positionText(fraction);
                controls.download.disabled=false;
            }
            controls.reset.disabled=false;
            status.textContent='';
            if(direction)moveContent(photo?image:text,direction);
        }catch{
            if(!active())return;
            release();
            seek.hidden=true;
            status.textContent=file&&blob?'Не удалось прочитать текст в UTF-8. Оригинал можно скачать.':
                'Не удалось открыть. Проверьте, доступна ли запись на устройстве.';
        }
    }
    function open(source,at){
        restore=returnPoint(source);
        document.documentElement.classList.add('reading');
        openSurface(dialog,source);
        void showPage(at,0,true);sound('open');
    }
    function step(delta){
        const next=index+delta;
        if(next<0||next>=count)return;
        // Don't lose keyboard navigation when the current control becomes disabled.
        (photo?stage:text).focus({preventScroll:true});
        void showPage(next);sound('turn');
    }
    controls.close.onclick=()=>dialog.close();
    controls.expand.onclick=()=>setImmersive(!dialog.classList.contains('reader-immersive'));
    controls.add.onclick=()=>zoomBy(1.5);
    controls.minus.onclick=()=>zoomBy(1/1.5);
    controls.reset.onclick=()=>{if(photo){turns=0;fit();}else setFont(17);};
    controls.back.onclick=()=>step(-1);
    controls.next.onclick=()=>step(1);
    controls.rotate.onclick=()=>{turns=(turns+1)%4;fit();};
    controls.download.onclick=()=>{if(blob&&file)downloadDocument(file,blob);};
    dialog.addEventListener('keydown',e=>{
        if(e.altKey||e.ctrlKey||e.metaKey||e.target===slider)return;
        const op={ArrowLeft:'back',ArrowRight:'next','+':'add','=':'add','-':'minus','0':'reset'}[e.key];
        if(op){e.preventDefault();if(op==='back'||op==='next')step(op==='next'?1:-1);else controls[op].click();}
    });

    // Contain touch handling to the image. At fit, swipe between images.
    // Once zoomed, the same drag only pans, including at the edges.
    function startGesture(tappable){
        const [a,b]=pointers.values();
        gesture=a?{view,centre:b?point(a,b):a,span:b?Math.max(1,distance(a,b)):0,
            swipe:tappable&&!b&&view.zoom===1,tap:tappable&&!b,time:performance.now()}:null;
    }
    let cx,cy;
    const coords=e=>({x:e.clientX-cx,y:e.clientY-cy});
    stage.addEventListener('pointerdown',e=>{
        if(!frame||e.button!==0||pointers.size>=2)return;
        if(!pointers.size&&e.pointerType==='touch'&&(e.clientX<24||e.clientX>innerWidth-24))return;
        releaseDrag(image);
        const r=stage.getBoundingClientRect();
        cx=r.left+r.width/2;cy=r.top+r.height/2;
        stage.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId,coords(e));
        if(pointers.size>1)lastTap=null;
        startGesture(pointers.size===1);
    });
    stage.addEventListener('pointermove',e=>{
        if(!gesture||!pointers.has(e.pointerId))return;
        pointers.set(e.pointerId,coords(e));
        const [a,b]=pointers.values(),to=b?point(a,b):a;
        if(distance(gesture.centre,to)>8)gesture.tap=false;
        if(gesture.swipe&&!b&&!gesture.tap){
            const dx=to.x-gesture.centre.x,dy=to.y-gesture.centre.y;
            if(!gesture.axis){
                if(Math.abs(dx)>Math.abs(dy)*1.4)gesture.axis='page';
                else if(e.pointerType==='touch'&&dy>Math.abs(dx)*1.5)gesture.axis='down';
            }
            if(gesture.axis==='page')followDrag(image,dx);
            if(gesture.axis==='down')followDrag(image,0,Math.max(0,dy));
            return;
        }
        const zoom=b?gesture.view.zoom*distance(a,b)/gesture.span:gesture.view.zoom;
        view=movePhoto(frame,gesture.view,zoom,gesture.centre,to);draw();
    });
    // Chromium may treat the next tap as a fling stop after a fast photo pan,
    // delivering pointerup but no click. Consume only a drag we already own on
    // the non-scrolling image. Leave edges, taps, pinch and text scrolling alone.
    stage.addEventListener('touchmove',event=>{
        if(event.cancelable&&gesture&&!gesture.tap&&event.touches.length===1&&pointers.size===1)event.preventDefault();
    },{passive:false});
    function finishGesture(e){
        if(!pointers.delete(e.pointerId))return;
        const start=gesture;
        startGesture(false);
        if(e.type!=='pointerup'||!start||pointers.size||!frame){
            lastTap=null;releaseDrag(image);return;
        }
        const end=coords(e),dx=end.x-start.centre.x,dy=end.y-start.centre.y;
        const dismiss=start.axis==='down'&&dy>Math.min(110,innerHeight*.16)&&dy>Math.abs(dx)*1.5;
        const turn=start.swipe&&start.axis!=='down'&&Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)*1.4;
        const delta=dx<0?1:-1;
        releaseDrag(image,!dismiss&&!(turn&&files[index+delta]));
        if(dismiss){dialog.close();return;}
        if(turn){step(delta);return;}
        if(start.tap&&distance(end,start.centre)<9&&performance.now()-start.time<380){
            if(lastTap&&performance.now()-lastTap.time<330&&distance(lastTap,end)<30){
                zoomBy(view.zoom>1?1/view.zoom:2.5,end);
                lastTap=null;
            }else lastTap={...end,time:performance.now()};
        }else lastTap=null;
    }
    for(const event of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(event,finishGesture);
    function note(title,body,source){
        if(dialog.open)return;
        clearSource();photo=false;content=body;count=1;name.textContent=title;
        open(source,0);
    }
    function paragraph(value,title){
        const text=document.createElement('p');
        text.className='aw-text';text.textContent=value;
        if(value.length<=320&&value.split('\n',7).length<=6)return text;
        const block=document.createDocumentFragment(),read=document.createElement('button');
        text.classList.add('is-long');
        read.type='button';read.className='aw-read-more';read.dataset.returnKey='read';
        read.append(icon('text'),'Читать полностью');
        read.onclick=()=>note(title,value,read);
        block.append(text,read);
        return block;
    }
    return {
        paragraph,
        photos(items,at,source){
            if(dialog.open||!items[at])return;
            clearSource();photo=true;files=items;count=items.length;
            open(source,at);
        },
        document(item,source){
            if(dialog.open||!canReadText(item.name))return;
            clearSource();photo=false;file=item;count=1;name.textContent=item.name;
            open(source,0);
        }
    };
}
