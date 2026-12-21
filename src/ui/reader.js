import {fitPhoto,movePhoto,MAX_ZOOM,readPage,pageCount,canReadText} from '../core/reading.js';
import {downloadDocument} from '../core/documents.js';
import {returnPoint} from './return-point.js';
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
            <button type="button" class="aw-viewer-close" data-op="close" aria-label="Закрыть просмотр" autofocus></button>
        </header>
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
    const position=get('.reader-position'),status=get('.reader-status'),hint=get('.reader-hint');
    const controls=Object.fromEntries([...dialog.querySelectorAll('[data-op]')].map(b=>[b.dataset.op,b]));
    for(const [op,b] of Object.entries(controls))if(op!=='reset')b.append(icon(op));
    let files=[],file=null,blob=null,content='',index=0,count=0,generation=0,restore=null;
    let image=null,url='',turns=0,frame=null,view=origin(),font=17,photo=false;
    let gesture=null,lastTap=null;
    const pointers=new Map();

    function release(){
        generation++;gesture=null;lastTap=null;pointers.clear();
        if(url)URL.revokeObjectURL(url);
        url='';image=null;frame=null;stage.replaceChildren();text.textContent='';
    }
    function clearSource(){
        release();files=[];file=null;blob=null;content='';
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
    function fit(){
        if(!image?.naturalWidth||!stage.clientWidth||!stage.clientHeight)return;
        frame=fitPhoto(image.naturalWidth,image.naturalHeight,stage.clientWidth,stage.clientHeight,turns);
        image.style.width=frame.width+'px';image.style.height=frame.height+'px';
        view=origin();draw();
    }
    if(globalThis.ResizeObserver)new ResizeObserver(fit).observe(stage);
    else window.addEventListener('resize',fit);
    function setFont(size){
        const fraction=text.scrollTop/Math.max(1,text.scrollHeight-text.clientHeight);
        font=Math.max(14,Math.min(26,size));
        text.style.fontSize=font+'px';
        if(fraction)text.scrollTop=fraction*(text.scrollHeight-text.clientHeight);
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
        controls.reset.setAttribute('aria-label',photo?'Сбросить масштаб и поворот':'Исходный размер текста');
        hint.textContent=photo?'Двойное касание для масштаба'+(count>1?' · Свайп для смены фото':'')
            :count>1?'Длинный документ разбит на части':'';
    }
    async function showPage(next){
        release();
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
                    blob=raw;count=pageCount(blob);showPosition();
                }
                const value=blob?await readPage(blob,index):content;
                if(!active())return;
                text.textContent=value;text.scrollTop=0;setFont(font);
                controls.download.disabled=false;
            }
            controls.reset.disabled=false;
            status.textContent='';
        }catch{
            if(!active())return;
            release();
            status.textContent='Не удалось открыть. Проверьте, доступна ли запись на устройстве.';
        }
    }
    function open(source,at){
        restore=returnPoint(source);
        document.documentElement.classList.add('reading');
        dialog.showModal();
        void showPage(at);sound('open');
    }
    function step(delta){
        const next=index+delta;
        if(next<0||next>=count)return;
        // Don't lose keyboard navigation when the current control becomes disabled.
        (photo?stage:text).focus({preventScroll:true});
        void showPage(next);
    }
    controls.close.onclick=()=>dialog.close();
    controls.add.onclick=()=>zoomBy(1.5);
    controls.minus.onclick=()=>zoomBy(1/1.5);
    controls.reset.onclick=()=>{if(photo){turns=0;fit();}else setFont(17);};
    controls.back.onclick=()=>step(-1);
    controls.next.onclick=()=>step(1);
    controls.rotate.onclick=()=>{turns=(turns+1)%4;fit();};
    controls.download.onclick=()=>{if(blob&&file)downloadDocument(file,blob);};
    dialog.addEventListener('keydown',e=>{
        if(e.altKey||e.ctrlKey||e.metaKey)return;
        const op={ArrowLeft:'back',ArrowRight:'next','+':'add','=':'add','-':'minus','0':'reset'}[e.key];
        if(op){e.preventDefault();controls[op].click();}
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
        const zoom=b?gesture.view.zoom*distance(a,b)/gesture.span:gesture.view.zoom;
        view=movePhoto(frame,gesture.view,zoom,gesture.centre,to);draw();
    });
    function finishGesture(e){
        if(!pointers.delete(e.pointerId))return;
        const start=gesture;
        startGesture(false);
        if(e.type!=='pointerup'||!start||pointers.size||!frame){lastTap=null;return;}
        const end=coords(e),dx=end.x-start.centre.x,dy=end.y-start.centre.y;
        if(start.swipe&&Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)*1.4)step(dx<0?1:-1);
        else if(start.tap&&distance(end,start.centre)<9&&performance.now()-start.time<380){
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
