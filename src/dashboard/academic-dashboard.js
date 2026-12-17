import {localDate, lessonLabel, isHomeworkOverdue} from '../core/lesson-deadlines.js';

// Derived view of the existing semester store. No second source of truth.
export function dashboardModel(items, {now=new Date(), subject='', status='open', query='', subjects={}}={}) {
    const today=localDate(now);
    const q=query.trim().toLocaleLowerCase('ru');
    const rows=items.filter(x=>!x.deleted).map(x=>({...x, overdue:isHomeworkOverdue(x,now,today), today:!x.done&&x.dueDate===today}));
    const compare=(a,b)=>Number(a.done)-Number(b.done)||(a.dueDate||'9999').localeCompare(b.dueDate||'9999')||(a.dueLesson?.start??24)-(b.dueLesson?.start??24)||String(b.updatedAt??'').localeCompare(String(a.updatedAt??''))||String(a.id).localeCompare(String(b.id));
    rows.sort(compare);
    const open=rows.filter(x=>!x.done), done=rows.length-open.length;
    const summary={total:rows.length,open:open.length,done,overdue:open.filter(x=>x.overdue).length,today:open.filter(x=>x.today).length,percent:rows.length?Math.round(done/rows.length*100):0};
    const filtered=rows.filter(x=>(!subject||x.subject===subject)&&(!q||`${x.title} ${subjects[x.subject]??x.subject}`.toLocaleLowerCase('ru').includes(q))&&({all:true,open:!x.done,done:x.done,overdue:x.overdue,today:x.today}[status]??true));
    return {summary,rows:filtered,nearest:open.find(x=>x.dueDate&&!x.overdue)??null};
}
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const btn=(text,cls,fn)=>{const n=el('button',cls,text);n.type='button';n.addEventListener('click',fn);return n;};
const dateLabel=item=>item.dueLesson?`${lessonLabel(item.dueLesson)} · группа ${item.dueLesson.group}`:item.dueDate?new Date(item.dueDate+'T12:00:00').toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'long',year:'numeric'}):'Без срока';

export function createAcademicDashboard({store,ready=store.ready,subjects,openSubject,sound=()=>{}}){
    const host=document.getElementById('academic-dashboard-summary');
    const dialog=el('dialog','aw-dialog ad-dialog');dialog.setAttribute('aria-labelledby','ad-title');
    dialog.innerHTML=`<div class="aw-shell"><header class="aw-header"><div class="aw-top"><span class="aw-kicker">1A / УЧЕБНЫЙ ЦЕНТР</span><button type="button" class="aw-close" aria-label="Закрыть задания">×</button></div><h2 id="ad-title">Мои задания</h2><p class="aw-muted">Все дисциплины текущего семестра</p></header><div class="ad-controls"><div class="ad-metrics"></div><div class="ad-progress"><div class="ad-progress-label"></div><progress max="100" value="0" aria-label="Выполнение заданий"></progress></div><div class="ad-filters" role="group" aria-label="Статус задания"></div><div class="ad-inputs"><label>Дисциплина<select class="ad-subject" aria-label="Фильтр по дисциплине"></select></label><label>Поиск<input type="search" class="ad-search" placeholder="Текст задания" autocomplete="off"></label></div></div><div class="aw-scroll ad-scroll"><div class="aw-content ad-list"></div></div><footer class="aw-footer"><p class="aw-message ad-message" role="status"></p><p class="aw-storage ad-storage"></p></footer></div>`;
    document.body.append(dialog);
    const $=s=>dialog.querySelector(s), list=$('.ad-list'), selector=$('.ad-subject'), search=$('.ad-search');
    let loaded=false,pending=false,status='open',trigger=null,navigating=false,expanded=null,lastMinute='',homeSignature='';
    const mainButton=btn('Все задания →','ad-open-button',()=>open(mainButton));
    const stats=el('div','ad-home-counts'), nearest=el('div','ad-nearest');
    const header=el('div','ad-home-header');header.append(el('h2','','Мои задания'),mainButton);host.append(header,stats,nearest);
    const option=(value,text)=>{const n=el('option','',text);n.value=value;return n;};
    selector.append(option('','Все дисциплины'));for(const [code,name] of Object.entries(subjects))selector.append(option(code,name));
    const filters=[['open','Активные'],['today','Сегодня'],['overdue','Просрочено'],['done','Готово'],['all','Все']];
    for(const [key,label] of filters){const b=btn(label,'',()=>{status=key;expanded=null;render();});b.dataset.status=key;$('.ad-filters').append(b);}
    const tell=text=>{$('.ad-message').textContent=text;};
    const writable=()=>loaded&&!pending&&store.status!=='recovery';
    const model=()=>dashboardModel(store.list(undefined,{includePhotos:false,includePhotoCount:true}).homework,{subjects,status,subject:selector.value,query:search.value});
    function paintHome(m){
        const signature=JSON.stringify([loaded,store.status,m.summary,m.nearest]);
        if(signature===homeSignature)return;homeSignature=signature;
        const wasNearest=nearest.contains(document.activeElement);
        stats.replaceChildren();nearest.replaceChildren();
        if(!loaded){stats.append(el('span','aw-muted','Загрузка…'));return;}
        for(const [n,label,cls] of [[m.summary.open,'активных',''],[m.summary.today,'сегодня',''],[m.summary.overdue,'просрочено','ad-danger']]){
            const cell=el('div','ad-home-stat '+cls);cell.append(el('strong','',String(n)),el('small','',label));stats.append(cell);
        }
        if(m.nearest){const item=m.nearest;const link=btn('','ad-nearest-link',()=>openSubject(item.subject,mainButton,item.id));link.append(el('small','','Ближайший срок'),el('strong','',item.title||'Задание с фото'),el('span','',`${subjects[item.subject]??item.subject} · ${dateLabel(item)}`));nearest.append(link);}
        else nearest.append(el('p','aw-muted',m.summary.open?'Нет предстоящих сроков. Открой задания для подробностей.':'Нет активных заданий. Добавь ДЗ в карточке дисциплины.'));
        if(store.status==='memory'||store.status==='recovery')nearest.append(el('p','ad-danger','Проверь хранилище в настройках и сделай резервную копию.'));
        if(wasNearest)(nearest.querySelector('button')??mainButton).focus({preventScroll:true});
    }
    function render(m=model()){
        if(!dialog.open)return;
        const active=document.activeElement, focusId=active?.dataset?.taskAction, focusItem=active?.closest('[data-task-id]')?.dataset.taskId;
        const counts=$('.ad-metrics');counts.replaceChildren();
        for(const [n,label,cls] of [[m.summary.open,'активных',''],[m.summary.today,'сегодня',''],[m.summary.overdue,'просрочено','ad-danger']]){const tile=el('div','aw-metric '+cls);tile.append(el('strong','',String(n)),el('small','',label));counts.append(tile);}
        $('.ad-progress-label').textContent=`Выполнено ${m.summary.done} из ${m.summary.total} · ${m.summary.percent}%`;
        $('.ad-progress progress').value=m.summary.percent;
        $('.ad-filters').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.status===status)));
        $('.ad-storage').textContent=({loading:'Загрузка…',empty:'Локальное хранилище готово',indexeddb:'Сохранено в IndexedDB',localstorage:'Сохранено в localStorage',saved:'Сохранено на устройстве',memory:'Только текущий сеанс! Сделайте экспорт.',recovery:'Хранилище требует восстановления.'})[store.status]??store.status;
        list.replaceChildren();
        if(!loaded){list.append(el('p','aw-muted','Загрузка заданий…'));return;}
        if(!m.rows.length){const empty=el('div','aw-empty');empty.append(el('span','aw-empty-icon','✓'),el('h3','',m.summary.total?'Ничего не найдено':'Заданий пока нет'),el('p','',m.summary.total?'Попробуй другой фильтр или запрос.':'Создай задание в карточке любой дисциплины.'));list.append(empty);}
        for(const item of m.rows){
            const row=el('article','aw-item ad-item');row.dataset.taskId=item.id;row.dataset.done=String(item.done);row.dataset.overdue=String(item.overdue);if(item.dueLesson)row.dataset.kind=item.dueLesson.kind;
            const top=el('div','aw-item-main');const toggle=btn(item.done?'✓':'○','aw-check',()=>void complete(item));toggle.dataset.taskAction='toggle';toggle.disabled=!writable();toggle.setAttribute('aria-label',item.done?'Вернуть в активные':'Отметить выполненным');toggle.setAttribute('aria-pressed',String(item.done));top.append(toggle);
            const desc=el('div','aw-description');desc.append(el('small','ad-subject-name',subjects[item.subject]??item.subject),el('p','aw-text',item.title||'Задание с фото'),el('small','ad-due',`${item.overdue?'Просрочено · ':''}${dateLabel(item)}`));top.append(desc);row.append(top);
            const actions=el('div','aw-item-actions');
            if(item.photoCount){const photo=btn(`${expanded===item.id?'Скрыть':'Фото'} · ${item.photoCount}`,'aw-secondary',()=>{expanded=expanded===item.id?null:item.id;render();});photo.dataset.taskAction='photos';photo.setAttribute('aria-expanded',String(expanded===item.id));actions.append(photo);}
            const go=btn('Дисциплина →','aw-secondary',()=>{navigating=true;close();openSubject(item.subject,mainButton,item.id);});go.dataset.taskAction='open';actions.append(go);row.append(actions);
            if(expanded===item.id&&item.photoCount){const grid=el('div','ad-photo-grid');const record=store.list(item.subject).homework.find(x=>x.id===item.id);for(const photo of record?.photos??[]){const img=el('img');img.src=photo.data;img.alt=photo.name;img.loading='lazy';img.decoding='async';grid.append(img);}row.append(grid);}
            list.append(row);
        }
        if(focusItem&&focusId){const row=[...list.children].find(n=>n.dataset.taskId===focusItem);const target=[...(row?.querySelectorAll('[data-task-action]')??[])].find(n=>n.dataset.taskAction===focusId);if(target&&!target.disabled)target.focus({preventScroll:true});else if(!row)$('.ad-filters button[aria-pressed=true]')?.focus({preventScroll:true});}
    }
    function refresh(){const m=model();paintHome(m);render(m);}
    async function complete(item){if(!writable())return;pending=true;list.querySelectorAll('.aw-check').forEach(b=>b.disabled=true);tell('Сохранение…');try{await store.saveHomework(item.subject,{done:!item.done},item.id);tell(store.status==='memory'?'Изменено только в текущем сеансе. Сделайте экспорт.':item.done?'Возвращено в активные':'Задание выполнено');sound('save');}catch(e){tell(e?.message||'Не удалось сохранить задание');}finally{pending=false;refresh();}}
    function open(source){if(dialog.open)return;trigger=source;navigating=false;status='open';expanded=null;selector.value='';search.value='';tell('');document.documentElement.classList.add('ad-open');dialog.showModal();refresh();$('.ad-scroll').scrollTop=0;$('.aw-close').focus({preventScroll:true});sound('open');}
    function close(){dialog.close();document.documentElement.classList.remove('ad-open');}
    $('.aw-close').addEventListener('click',close);dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.addEventListener('close',()=>{document.documentElement.classList.remove('ad-open');if(!navigating)trigger?.focus({preventScroll:true});trigger=null;expanded=null;list.replaceChildren();});
    selector.addEventListener('change',()=>{expanded=null;render();});search.addEventListener('input',()=>{expanded=null;render();});
    store.subscribe(refresh);Promise.resolve(ready).then(()=>{loaded=true;refresh();},()=>{loaded=true;refresh();});paintHome(model());
    return {get isOpen(){return dialog.open;},refreshMinute(now=new Date()){const minute=Math.floor(now.getTime()/60000);if(minute!==lastMinute){lastMinute=minute;refresh();}}};
}
