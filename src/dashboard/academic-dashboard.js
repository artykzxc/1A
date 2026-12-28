import {moveContent} from '../engines/motion.js';
import {isSessionEvent,sessionDate,sessionKinds,startLabel,startMinutes} from '../core/session-events.js';
import {taskReceipt} from '../ui/task-receipt.js';
import {icon,courseIcon} from '../ui/icons.js';
import {localDate, lessonLabel, isHomeworkOverdue} from '../core/lesson-deadlines.js';

// Derived view of the existing semester store. No second source of truth.
export function dashboardModel(items, {now=new Date(), subject='', status='open', query='', date='', subjects={}}={}) {
    const today=localDate(now);
    const q=query.trim().toLocaleLowerCase('ru');
    let inBishkek;
    const rows=items.filter(x=>!x.deleted).map(x=>({...x, overdue:isHomeworkOverdue(x,now,today), today:!x.done&&x.dueDate===(isSessionEvent(x.dueLesson)?inBishkek??=sessionDate(now):today)}));
    const compare=(a,b)=>Number(a.done)-Number(b.done)||(a.dueDate||'9999').localeCompare(b.dueDate||'9999')||startMinutes(a.dueLesson)-startMinutes(b.dueLesson)||String(b.updatedAt??'').localeCompare(String(a.updatedAt??''))||String(a.id).localeCompare(String(b.id));
    rows.sort(compare);
    const open=rows.filter(x=>!x.done), done=rows.length-open.length;
    const summary={total:rows.length,open:open.length,done,overdue:open.filter(x=>x.overdue).length,today:open.filter(x=>x.today).length,percent:rows.length?Math.round(done/rows.length*100):0};
    const filtered=rows.filter(x=>(!date||x.dueDate===date)&&(!subject||x.subject===subject)&&(!q||`${x.title} ${subjects[x.subject]??x.subject}`.toLocaleLowerCase('ru').includes(q))&&({all:true,open:!x.done,done:x.done,overdue:x.overdue,today:x.today}[status]??true));
    return {summary,rows:filtered,nearest:open.find(x=>x.dueDate&&!x.overdue)??null};
}
// Group open work by its saved calendar date. Browsing another group or
// switching to the exam timetable must never remap a personal deadline.
export function deadlinesByDay(rows){
    const days=new Map();
    for(const item of rows){
        if(item.done||item.deleted||!item.dueDate)continue;
        const day=days.get(item.dueDate)??{count:0,first:item};
        if(day.first.overdue&&!item.overdue)day.first=item;
        day.count++;
        days.set(item.dueDate,day);
    }
    return days;
}
const dayLabel=date=>new Date(date+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'short'});
const groupTitle=item=>item.overdue?'Срок прошёл':item.today?'Сегодня':item.dueDate?'Предстоит':'Без срока';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const btn=(text,cls,fn)=>{const n=el('button',cls,text);n.type='button';n.addEventListener('click',fn);return n;};
const dateLabel=item=>item.dueLesson?`${lessonLabel(item.dueLesson)} · группа ${item.dueLesson.group}`:item.dueDate?new Date(item.dueDate+'T12:00:00').toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'long',year:'numeric'}):'Без срока';

export function taskDeadline(item,now=new Date()){
    if(!item.dueDate)return 'Без срока';
    const point=isSessionEvent(item.dueLesson);
    if(point)now=new Date(sessionDate(now)+'T12:00:00');
    const tomorrow=new Date(now);tomorrow.setDate(now.getDate()+1);
    const date=new Date(item.dueDate+'T12:00:00');
    const day=item.dueDate===localDate(now)?'Сегодня':item.dueDate===localDate(tomorrow)?'Завтра':
        date.toLocaleDateString('ru-RU',{day:'numeric',month:'short',year:now.getFullYear()!==date.getFullYear()?'numeric':undefined});
    const time=item.dueLesson?' к '+startLabel(item.dueLesson):'';
    return (item.overdue?'Просрочено · ':'')+day+time+(point?' · '+sessionKinds[item.dueLesson.kind]+' · Бишкек':'');
}

export function createAcademicDashboard({store,ready=store.ready,subjects,openSubject,photoGrid,navigate,sound=()=>{}}){
    const host=document.getElementById('academic-dashboard-summary');
    const dialog=el('section','aw-dialog ad-dialog ad-page');dialog.setAttribute('aria-labelledby','ad-title');
    dialog.innerHTML=`
        <div class="aw-shell">
            <div class="ad-controls">
                <div class="ad-toolbar">
                    <div class="ad-filters" role="group" aria-label="Статус задания"></div>
                    <button type="button" class="ad-refine" aria-controls="task-controls" aria-expanded="false" aria-label="Фильтры и поиск"></button>
                </div>
                <div id="task-controls" hidden>
                    <div class="ad-more-filters ad-filters" role="group" aria-label="Другие статусы"></div>
                    <div class="ad-inputs">
                        <label>Дисциплина<select class="ad-subject" aria-label="Фильтр по дисциплине"></select></label>
                        <label>Поиск<input type="search" class="ad-search" placeholder="Текст задания" autocomplete="off"></label>
                        <label>Дата сдачи<input type="date" class="ad-date" max="9999-12-31"></label>
                    </div>
                </div>
                <button type="button" class="ad-reset" hidden></button>
            </div>
            <div class="ad-list-head">
                <h2 id="ad-title"></h2>
                <span class="ad-ratio" hidden></span>
            </div>
            <div class="aw-scroll ad-scroll"><div class="aw-content ad-list"></div></div>
            <p class="aw-storage ad-storage"></p>
            <details class="ad-stats app-subpanel">
                <summary>Прогресс семестра</summary>
                <div class="ad-metrics"></div>
                <div class="ad-progress"><div class="ad-progress-label"></div><progress max="100" value="0" aria-label="Выполнение заданий"></progress></div>
            </details>
        </div>`;
    document.getElementById('academic-dashboard-page').append(dialog);
    const $=s=>dialog.querySelector(s), list=$('.ad-list'), selector=$('.ad-subject'), search=$('.ad-search');
    const addLabel=document.querySelector('#task-create span');
    let loaded=false,pending=false,status='open',expanded=null,lastMinute='',homeSignature='';
    let viewedDate='',home=null,byDate=new Map(),taskClock='';
    const nearest=el('div','ad-nearest');
    host.append(nearest);
    const refine=$('.ad-refine'),controls=$('#task-controls'),date=$('.ad-date'),reset=$('.ad-reset');
    refine.append(icon('filters'));
    refine.addEventListener('click',()=>{
        controls.hidden=!controls.hidden;
        refine.setAttribute('aria-expanded',String(!controls.hidden));
        if(!controls.hidden)moveContent(controls);
    });
    const option=(value,text)=>{const n=el('option','',text);n.value=value;return n;};
    selector.append(option('','Все дисциплины'));for(const [code,name] of Object.entries(subjects))selector.append(option(code,name));
    const filters=[['open','Активные'],['today','Сегодня'],['done','Готово'],['overdue','Просрочено'],['all','Все']];
    for(const [key,label] of filters){
        const b=btn(label,'',()=>{
            const position=value=>filters.findIndex(([id])=>id===value);
            const direction=position(key)-position(status);
            status=key;if(key==='today')date.value='';
            expanded=null;render();
            if(direction){moveContent(list,direction);sound('filter');}
        });
        b.dataset.status=key;
        $(key==='overdue'||key==='all'?'.ad-more-filters':'.ad-filters').append(b);
    }
    function clearFilters(){
        selector.value=search.value=date.value='';status='open';expanded=null;
        controls.hidden=true;refine.setAttribute('aria-expanded','false');
    }
    reset.onclick=()=>{clearFilters();render();refine.focus({preventScroll:true});};
    function openTasks(due=''){
        clearFilters();
        date.value=due;
        navigate('tasks');
    }
    const receipt=taskReceipt();
    const writable=()=>loaded&&!pending&&store.status!=='recovery';
    const model=(schedule=false)=>dashboardModel(store.list(undefined,{includePhotos:false,includePhotoCount:true,only:"homework"}).homework,
        schedule?{}:{subjects,status,subject:selector.value,query:search.value,date:date.value});
    function paintHome(){
        if(!home)return;
        for(const b of document.querySelectorAll('#days [data-date],#winter-dates [data-date]')){
            const count=byDate.get(b.dataset.date)?.count;
            if(count){
                b.dataset.deadlines=String(count);
                b.setAttribute('aria-description','Заданий со сроком в этот день · '+count);
            }else{
                delete b.dataset.deadlines;b.removeAttribute('aria-description');
            }
        }
        const m=home,day=byDate.get(viewedDate);
        const item=day?.first??m.nearest;
        const signature=JSON.stringify([loaded,store.status,m.summary,item,day?.count]);
        if(signature===homeSignature)return;homeSignature=signature;
        const wasNearest=nearest.contains(document.activeElement);
        const wasDay=document.activeElement?.classList.contains('ad-day');
        nearest.replaceChildren();
        const warning=['memory','recovery'].includes(store.status);
        host.hidden=!loaded||(!m.summary.open&&!warning);
        if(host.hidden)return;
        const link=btn('','ad-nearest-link',()=>item?openSubject(item.subject,link,item.id):openTasks());
        link.dataset.returnKey='nearest';
        link.classList.toggle('is-late',item?item.overdue:m.summary.overdue>0);
        if(item){
            const time=item.dueLesson?startLabel(item.dueLesson):'';
            const when=item.today?'Сегодня':dayLabel(item.dueDate);
            link.append(icon('time'),el('small','',when+' '+time),el('strong','',item.title||(item.documentCount?'Задание с документами':'Задание с фото')),icon('next'));
            link.setAttribute('aria-label',(item.overdue?'Просрочено':day?'Срок на выбранную дату':'Ближайший срок')+' · '+subjects[item.subject]+' · '+link.querySelector('strong').textContent+' · '+dateLabel(item));
        }else{
            link.append(icon('tasks'),el('strong','',m.summary.overdue?'Просрочено: '+m.summary.overdue:'Активные задания: '+m.summary.open),icon('next'));
        }
        let dayButton;
        if(m.summary.open){
            const strip=el('div','ad-deadlines');
            strip.append(link);
            if(day){
                dayButton=btn('','ad-day',()=>openTasks(item.dueDate));
                dayButton.title='Все активные задания на '+dayLabel(item.dueDate)+' · '+day.count;
                dayButton.setAttribute('aria-label',dayButton.title);
                dayButton.append(icon('tasks'),day.count>99?'99+':String(day.count));
                strip.append(dayButton);
            }
            nearest.append(strip);
        }
        if(warning)nearest.append(el('p','ad-danger','Проверь хранилище в настройках и сделай резервную копию.'));
        if(wasNearest)(wasDay&&dayButton?dayButton:link).focus({preventScroll:true});
    }
    function render(m=model(),clockOnly=false){
        if(dialog.closest('[hidden]'))return;
        // Minute ticks must not replace focused cards or reload their visible
        // photos. Relative labels change on date rollovers or a deadline.
        const now=new Date();
        const clock=[localDate(now),sessionDate(now),m.summary.overdue].join('|');
        if(clockOnly&&clock===taskClock)return;
        taskClock=clock;
        const active=document.activeElement, focusId=active?.dataset?.taskAction, focusItem=active?.closest('[data-task-id]')?.dataset.taskId;
        const counts=$('.ad-metrics');counts.replaceChildren();
        for(const [n,label,cls] of [[m.summary.open,'активных',''],[m.summary.today,'сегодня',''],[m.summary.overdue,'просрочено','ad-danger']]){const tile=el('div','aw-metric '+cls);tile.append(el('strong','',String(n)),el('small','',label));counts.append(tile);}
        $('.ad-progress-label').textContent=`Выполнено ${m.summary.done} из ${m.summary.total} · ${m.summary.percent}%`;
        $('.ad-progress progress').value=m.summary.percent;
        dialog.querySelectorAll('[data-status]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.status===status)));
        $('.ad-storage').textContent=({memory:'Только текущий сеанс! Сделайте экспорт.',recovery:'Хранилище требует восстановления.'})[store.status]??'';
        const activeCount=m.summary.open;
        const ratio=$('.ad-ratio');
        ratio.hidden=!m.summary.total;
        if(!ratio.hidden){
            const {done,total}=m.summary;
            const marker=done===total?icon('done'):el('span','ad-ring');
            if(done!==total)marker.style.setProperty('--done',100*done/total+'%');
            ratio.replaceChildren(marker,done+' / '+total);
            ratio.setAttribute('role','img');
            ratio.setAttribute('aria-label','Всего выполнено '+m.summary.done+' из '+m.summary.total);
        }
        const countLabel=activeCount?' '+(activeCount>99?'99+':activeCount):'';
        $('.ad-filters [data-status=open]').textContent='Активные'+countLabel;
        list.replaceChildren();
        if(!loaded){list.append(el('p','aw-muted','Загрузка заданий…'));return;}
        const narrowed=!!(selector.value||search.value.trim()||date.value);
        const addText=date.value?'Добавить на '+dayLabel(date.value):'Добавить задание';
        if(addLabel.textContent!==addText)addLabel.textContent=addText;
        refine.classList.toggle('filtered',narrowed||['overdue','all'].includes(status));
        reset.hidden=!narrowed;
        if(narrowed){
            const parts=[date.value&&'Сдать · '+dayLabel(date.value),subjects[selector.value],search.value.trim()&&'«'+search.value.trim()+'»'].filter(Boolean);
            const label=parts.join(' · ');
            reset.setAttribute('aria-label','Сбросить фильтры · '+label);
            reset.replaceChildren(icon(date.value?'calendar':'filters'),el('span','',label),icon('close'));
        }
        const rows=[...m.rows];
        // Promote just the nearest matching deadline. Preserve the order of all other tasks.
        const firstDue=rows.findIndex(x=>!x.done&&!x.overdue&&x.dueDate);
        const lead=firstDue>=0&&['open','today'].includes(status);
        if(lead&&firstDue>0)rows.unshift(...rows.splice(firstDue,1));
        $('#ad-title').textContent=lead?'Ближайший срок':filters.find(([key])=>key===status)[1]+' · '+rows.length;
        if(!rows.length){
            const empty=el('div','aw-empty');
            let title='Ничего не найдено',hint='Попробуй другой фильтр или запрос.';
            if(!narrowed){
                if(!m.summary.total){title='Заданий пока нет';hint='Добавь первое задание и выбери срок по расписанию.';}
                else if(status==='open'){title='Все задания выполнены';hint='Завершённые задания доступны в разделе «Готово».';}
                else if(status==='today'){title='На сегодня всё';hint='Среди активных заданий нет сроков на сегодня.';}
                else if(status==='overdue'){title='Нет просроченных заданий';hint='Все сроки под контролем.';}
                else if(status==='done'){title='Здесь появятся выполненные задания';hint='Отметь готовое задание в списке активных.';}
            }
            empty.append(icon(narrowed?'search':'tasks'),el('h3','',title),el('p','',hint));
            if(narrowed)empty.append(btn('Сбросить фильтры','',()=>reset.click()));
            list.append(empty);
        }
        for(const [index,item] of rows.entries()){
            if(status==='open'&&rows.length>=5&&index>0){
                if((lead&&index===1)||groupTitle(item)!==groupTitle(rows[index-1]))list.append(el('h3','ad-rest',groupTitle(item)));
            }else if(lead&&index===1)list.append(el('h3','ad-rest','Остальные задания'));
            const row=el('article','aw-item ad-item');
            row.classList.toggle('ad-lead',lead&&index===0);
            row.dataset.taskId=item.id;row.dataset.done=String(item.done);
            row.dataset.overdue=String(item.overdue);
            if(item.dueLesson)row.dataset.kind=item.dueLesson.kind;
            const top=el('div','aw-item-main');
            const title=item.title||(item.documentCount?'Задание с документами':'Задание с фото');
            const toggle=btn('','aw-check',()=>void complete(item));
            toggle.append(icon(item.done?'done':'open'));
            toggle.dataset.taskAction='toggle';toggle.disabled=!writable();
            toggle.setAttribute('aria-label',(item.done?'Вернуть в активные':'Отметить выполненным')+' · '+title.slice(0,90));
            toggle.setAttribute('aria-pressed',String(item.done));
            const open=btn('','aw-description ad-open',()=>openSubject(item.subject,open,item.id));
            open.dataset.taskAction='open';
            open.dataset.returnKey='open';
            const due=el('small','ad-due',taskDeadline(item,now));
            due.title=dateLabel(item);
            due.prepend(icon(item.dueDate?'time':'calendar'));
            const course=el('small','ad-subject-name',subjects[item.subject]??item.subject);
            course.dataset.course=item.subject;
            course.prepend(courseIcon(item.subject));
            open.append(course,el('span','aw-text',title),due,icon('next'));
            top.append(toggle,open);row.append(top);

            const actions=el('div','aw-item-actions');
            function action(key,shape,label,run){
                const button=btn(label,'aw-secondary',()=>run(button));
                button.prepend(icon(shape));button.dataset.taskAction=key;button.dataset.returnKey=key;
                actions.append(button);
                return button;
            }
            if(item.photoCount){
                const photo=action('photos','images',(expanded===item.id?'Скрыть':'Фото')+' · '+item.photoCount,()=>{
                    expanded=expanded===item.id?null:item.id;render();
                });
                photo.setAttribute('aria-expanded',String(expanded===item.id));
            }
            const jump=button=>openSubject(item.subject,button,item.id,{focus:button.dataset.taskAction});
            if(item.documentCount)action('documents','file','Файлы · '+item.documentCount,jump);
            if(item.links?.length)action('links','links','Связи · '+item.links.length,jump);
            if(actions.childElementCount)row.append(actions);
            if(expanded===item.id&&item.photoCount){
                const record=store.list(item.subject,{only:'homework'}).homework.find(x=>x.id===item.id);
                const grid=photoGrid(record?.photos??[]);grid.classList.add('ad-photo-grid');row.append(grid);
            }
            list.append(row);
        }
        if(focusItem&&focusId){const row=[...list.children].find(n=>n.dataset.taskId===focusItem);const target=[...(row?.querySelectorAll('[data-task-action]')??[])].find(n=>n.dataset.taskAction===focusId);if(target&&!target.disabled)target.focus({preventScroll:true});else if(!row)($('.ad-toolbar [aria-pressed=true]')??refine).focus({preventScroll:true});}
    }
    function refresh(clockOnly=false){
        if(document.hidden)return;
        const homeVisible=!host.closest('.app-screen').hidden,tasksVisible=!dialog.closest('[hidden]');
        if(!homeVisible&&!tasksVisible)return;
        if(homeVisible){
            home=model(true);byDate=deadlinesByDay(home.rows);paintHome();
        }
        if(tasksVisible)render(model(),clockOnly);
    }
    async function complete(item,reversing=false){
        if(!writable())return;
        const source=document.activeElement;
        const keyboard=source?.matches('.aw-check:focus-visible,.task-receipt .receipt-undo:focus-visible');
        pending=true;
        receipt.clear();
        list.querySelectorAll('.aw-check').forEach(b=>b.disabled=true);
        const pendingCard=[...list.children].find(n=>n.dataset.taskId===item.id);
        pendingCard?.setAttribute('aria-busy','true');
        let message;
        try{
            const result=await store.saveHomework(item.subject,{done:!item.done},item.id,item.updatedAt);
            message=receipt.confirmed(result,reversing?null:revision=>void complete(revision,true));
            sound(store.status==='memory'?'error':result.done?'done':'undo',message);
        }catch(error){
            sound('error',receipt.failed(error,reversing));
        }finally{
            pending=false;
            refresh();
            // The active filter can remove the checked row. Give keyboard users
            // an immediate way back, without stealing focus after a slow write.
            if(keyboard&&!document.hidden&&!dialog.closest('[hidden]')&&!document.querySelector('dialog[open]')&&
                (document.activeElement===document.body||document.activeElement===source)){
                const row=[...list.children].find(n=>n.dataset.taskId===item.id);
                const target=row?.querySelector('.aw-check')??message?.querySelector('.receipt-undo:not([hidden])')??
                    $('.ad-toolbar [aria-pressed=true]')??refine;
                target.focus({preventScroll:true});
            }
        }
    }
    document.addEventListener('1a:screenchange',event=>{if(['tasks','schedule'].includes(event.detail.route))refresh();});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
    selector.addEventListener('change',()=>{expanded=null;render();});search.addEventListener('input',()=>{expanded=null;render();});
    date.addEventListener('change',()=>{if(status==='today')status='open';expanded=null;render();});
    store.subscribe(()=>{if(!pending)refresh();});Promise.resolve(ready).then(()=>{loaded=true;refresh();},()=>{loaded=true;refresh();});refresh();
    return {
        get isOpen(){return false;},
        get plannedDate(){return date.value||null;},
        viewDate(value){viewedDate=value;paintHome();},
        refreshMinute(now=new Date()){const minute=Math.floor(now.getTime()/60000);if(minute!==lastMinute){lastMinute=minute;refresh(true);}}
    };
}
