import {icon} from '../ui/icons.js';
import {sessionLabel} from '../core/session-events.js';
import {normalizeLayout,changeLayout,completion} from '../core/widget-model.js';
const KEY='pi-widget-layout-v1';
const names={quick:'Быстрые действия',window:'Свободное окно',progress:'Выполнение ДЗ'};
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;};
const button=(text,cls,fn)=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;};
const clock=date=>date.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
const put=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
export function createSmartWidgets({host,settingsHost,storage,store,ready=store.ready,openComposer}){
    let layout;try{layout=normalizeLayout(JSON.parse(storage.getItem(KEY)));}catch{layout=normalizeLayout(null);}
    let loaded=false,context=null,counts=completion([]);
    const header=el('div','sw-header'),title=el('h2','','Быстрый доступ'),settings=el('details','sw-settings'),summary=el('summary','','Настроить');settings.append(summary);header.append(title,settings);
    const options=el('div','sw-options'),grid=el('div','sw-grid'),notice=el('p','sw-notice');notice.setAttribute('role','status');notice.hidden=true;settings.append(options);host.append(header,grid,notice);
    if(settingsHost){settingsHost.append(options,notice);settings.remove();}
    const create = document.getElementById('task-create');
    const camera = document.getElementById('task-camera');
    create.prepend(icon('add'));
    create.addEventListener('click',()=>openComposer(create,'homework'));
    camera.append(icon('photo'));
    camera.addEventListener('click',()=>openComposer(camera,'homework',true));
    const tiles=new Map();
    const quick=el('section','sw-tile sw-quick');quick.setAttribute('aria-label','Быстрые действия');
    const actions=el('div','sw-actions');const actionButtons=[];
    for(const [id,label,symbol] of [['homework','Задание','tasks'],['note','Заметка','notes'],['photo','Фото','photo']]){
        const b=button('','sw-action',()=>openComposer(b,id==='homework'?'homework':'notes',id==='photo'));b.append(icon(symbol),el('span','',label));actions.append(b);actionButtons.push(b);
    }
    quick.append(actions);tiles.set('quick',quick);
    const gap=el('section','sw-tile sw-window'),gapValue=el('strong','sw-value'),gapDetail=el('p','sw-detail');gap.append(el('h3','','Свободное окно'),gapValue,gapDetail);tiles.set('window',gap);
    const progress=el('section','sw-tile sw-progress'),progressValue=el('strong','sw-value'),progressDetail=el('p','sw-detail'),bar=el('progress','sw-progress-bar');bar.max=100;bar.setAttribute('aria-label','Выполнение домашних заданий');progress.append(el('h3','','Выполнение ДЗ'),progressValue,bar,progressDetail);tiles.set('progress',progress);
    function paint(){
        for(const b of [create,camera,...actionButtons])b.disabled=!loaded||store.status==='recovery';
        const window=context?.window,exam=context?.nextExam;
        if(context?.session){
            put(gapValue,exam?sessionLabel(exam):'Новых дат нет');
            put(gapDetail,exam?exam.name+' · ауд. '+(exam.room||'уточнить')+' · Бишкек':'В графике нет следующих экзаменов');
        }else if(context?.unpublished){
            put(gapValue,'Нет графика');put(gapDetail,'Окна появятся вместе с расписанием');
        }else{
            put(gapValue,!context?'—':window?`${window.minutes} мин`:'Нет окон');
            put(gapDetail,!context?'Загрузка расписания…':window?`${window.active?'Сейчас · до '+clock(window.end):clock(window.start)+'–'+clock(window.end)}`:'Между оставшимися занятиями сегодня');
        }
        put(progressValue,loaded?`${counts.done}/${counts.total}`:'—');put(progressDetail,loaded?counts.total?`${counts.percent}% выполнено · весь семестр`:'Пока нет заданий':'Загрузка…');
        if(bar.value!==counts.percent)bar.value=counts.percent;
    }
    function paintLayout(focusId,focusAction){
        grid.replaceChildren(...layout.filter(x=>x.visible).map(x=>tiles.get(x.id)));grid.hidden=!grid.childElementCount;header.hidden=grid.hidden;
        options.replaceChildren();
        for(const [i,item] of layout.entries()){
            const row=el('div','sw-option'),label=el('label','sw-option-label'),check=el('input');check.type='checkbox';check.checked=item.visible;check.dataset.id=item.id;check.dataset.action='toggle';
            check.addEventListener('change',()=>update(item.id,'toggle'));label.append(check,el('span','',names[item.id]));row.append(label);
            for(const [dir,symbol,disabled] of [['up','↑',i===0],['down','↓',i===layout.length-1]]){const b=button(symbol,'sw-order',()=>update(item.id,dir));b.disabled=disabled;b.dataset.id=item.id;b.dataset.action=dir;b.setAttribute('aria-label',`${names[item.id]}: ${dir==='up'?'выше':'ниже'}`);row.append(b);}
            options.append(row);
        }
        options.append(button('Сбросить порядок и видимость','sw-reset',()=>{layout=normalizeLayout(null);persist();paintLayout();(settingsHost?options.querySelector('input'):summary)?.focus();}));
        if(focusId){const controls=[...options.querySelectorAll('[data-id]')];(controls.find(n=>n.dataset.id===focusId&&n.dataset.action===focusAction&&!n.disabled)??controls.find(n=>n.dataset.id===focusId&&n.dataset.action==='toggle'))?.focus({preventScroll:true});}
        paint();
    }
    function persist(){storage.setItem(KEY,JSON.stringify(layout));notice.hidden=storage.persistent!==false;notice.textContent=notice.hidden?'':'Настройка доступна только в текущем сеансе.';}
    function update(id,operation){layout=changeLayout(layout,id,operation);persist();paintLayout(id,operation);}
    function refreshRecords(){counts=completion(store.list(undefined,{includePhotos:false,only:"homework"}).homework);paint();}
    store.subscribe(refreshRecords);Promise.resolve(ready).then(()=>{loaded=true;refreshRecords();},()=>{loaded=true;refreshRecords();});
    paintLayout();
    return {refresh(ctx){context=ctx;paint();},period(winter){
        names.window=winter?'Ближайший экзамен':'Свободное окно';
        put(gap.firstElementChild,names.window);
        paintLayout();
    }};
}
