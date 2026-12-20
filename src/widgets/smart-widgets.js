import {icon} from '../ui/icons.js';
import {normalizeLayout,changeLayout,nextFreeWindow,completion} from '../core/widget-model.js';
const KEY='pi-widget-layout-v1';
const names={quick:'Быстрые действия',window:'Свободное окно',progress:'Выполнение ДЗ'};
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;};
const button=(text,cls,fn)=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;};
const clock=date=>date.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
const put=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
export function createSmartWidgets({host,settingsHost,storage,store,ready=store.ready,subjects,getGroupSubjects,openComposer,sound=()=>{}}){
    let layout;try{layout=normalizeLayout(JSON.parse(storage.getItem(KEY)));}catch{layout=normalizeLayout(null);}
    let loaded=false,context=null,now=new Date(),counts=completion([]),trigger=null,action='homework',handoff=false;
    const header=el('div','sw-header'),title=el('h2','','Быстрый доступ'),settings=el('details','sw-settings'),summary=el('summary','','Настроить');settings.append(summary);header.append(title,settings);
    const options=el('div','sw-options'),grid=el('div','sw-grid'),notice=el('p','sw-notice');notice.setAttribute('role','status');notice.hidden=true;settings.append(options);host.append(header,grid,notice);
    if(settingsHost){settingsHost.append(options,notice);settings.remove();}
    const dialog=el('dialog','aw-dialog sw-dialog');dialog.setAttribute('aria-labelledby','sw-title');
    dialog.innerHTML='<div class="aw-shell"><header class="aw-header"><div class="aw-top"><span class="aw-kicker">1A / БЫСТРОЕ ДЕЙСТВИЕ</span><button type="button" class="aw-close" aria-label="Закрыть">×</button></div><h2 id="sw-title"></h2><p class="aw-muted">Выбери дисциплину текущей группы.</p></header><form class="sw-picker"><label>Дисциплина<select required name="subject"></select></label><p class="sw-suggestion"></p><button type="submit" class="aw-primary">Продолжить →</button></form></div>';
    document.body.append(dialog);
    const form=dialog.querySelector('form'),select=form.elements.subject;
    const close=()=>{dialog.close();document.documentElement.classList.remove('sw-open');};
    dialog.querySelector('.aw-close').addEventListener('click',close);dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.addEventListener('close',()=>{if(!handoff){document.documentElement.classList.remove('sw-open');trigger?.focus({preventScroll:true});}trigger=null;handoff=false;});
    const create = document.getElementById('task-create');
    create.prepend(icon('add'));
    create.addEventListener('click',()=>openPicker('homework',create));
    const tiles=new Map();
    function openPicker(kind,source){
        if(!loaded||store.status==='recovery'||dialog.open)return;
        action=kind;trigger=source;handoff=false;
        const ids=[...new Set(getGroupSubjects())].filter(id=>Object.hasOwn(subjects,id)).sort((a,b)=>subjects[a].localeCompare(subjects[b],'ru'));
        select.replaceChildren();const placeholder=el('option','','Выбрать дисциплину');placeholder.value='';placeholder.disabled=true;select.append(placeholder);
        for(const id of ids){const opt=el('option','',subjects[id]);opt.value=id;select.append(opt);}
        const suggested=context?.focus?.item?.s;select.value=ids.includes(suggested)?suggested:'';
        put(dialog.querySelector('#sw-title'),kind==='homework'?'Новое задание':kind==='photo'?'Заметка с фото':'Новая заметка');
        put(dialog.querySelector('.sw-suggestion'),select.value?'Предложена ближайшая или текущая дисциплина. Можно изменить.':'');
        form.querySelector('[type=submit]').disabled=!ids.length;
        document.documentElement.classList.add('sw-open');dialog.showModal();select.focus({preventScroll:true});sound('open');
    }
    select.addEventListener('change',()=>put(dialog.querySelector('.sw-suggestion'),''));
    form.addEventListener('submit',event=>{
        event.preventDefault();const id=select.value;
        if(!id||!getGroupSubjects().includes(id)||!loaded||store.status==='recovery')return;
        const source=trigger;handoff=true;close();openComposer(id,source,action==='homework'?'homework':'notes',action==='photo');
    });
    const quick=el('section','sw-tile sw-quick');quick.setAttribute('aria-label','Быстрые действия');
    const actions=el('div','sw-actions');const actionButtons=[];
    for(const [id,label,symbol] of [['homework','Задание','tasks'],['note','Заметка','notes'],['photo','Фото','photo']]){
        const b=button('','sw-action',()=>openPicker(id,b));b.append(icon(symbol),el('span','',label));actions.append(b);actionButtons.push(b);
    }
    quick.append(actions);tiles.set('quick',quick);
    const gap=el('section','sw-tile sw-window'),gapValue=el('strong','sw-value'),gapDetail=el('p','sw-detail');gap.append(el('h3','','Свободное окно'),gapValue,gapDetail);tiles.set('window',gap);
    const progress=el('section','sw-tile sw-progress'),progressValue=el('strong','sw-value'),progressDetail=el('p','sw-detail'),bar=el('progress','sw-progress-bar');bar.max=100;bar.setAttribute('aria-label','Выполнение домашних заданий');progress.append(el('h3','','Выполнение ДЗ'),progressValue,bar,progressDetail);tiles.set('progress',progress);
    function paint(){
        for(const b of [create,...actionButtons])b.disabled=!loaded||store.status==='recovery';
        const window=nextFreeWindow(context?.today??[],now);
        put(gapValue,!context?'—':window?`${window.minutes} мин`:'Нет окон');
        put(gapDetail,!context?'Загрузка расписания…':window?`${window.active?'Сейчас · до '+clock(window.end):clock(window.start)+'–'+clock(window.end)}`:'Между оставшимися занятиями сегодня');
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
    function refreshRecords(){counts=completion(store.list(undefined,{includePhotos:false}).homework);paint();}
    store.subscribe(refreshRecords);Promise.resolve(ready).then(()=>{loaded=true;refreshRecords();},()=>{loaded=true;refreshRecords();});
    paintLayout();
    return {get isOpen(){return dialog.open;},refresh(ctx,date=new Date()){context=ctx;now=date;paint();}};
}
