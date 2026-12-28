import {icon,courseIcon} from './icons.js';
import {activeSemester,groupLabel,hasPackage,hasSchedule} from '../data/semester.js';
import {curriculumCard,planSummary} from './curriculum.js';
import {localDate} from '../core/academic-day.js';
import {sessionLabel,startLabel,sessionKinds} from '../core/session-events.js';
import {E,S,T,K,DN,DS,academic} from '../data/schedule.js';
import {returnPoint} from './return-point.js';

const el=id=>document.getElementById(id);
const node=(tag,cls,text)=>{
    const n=document.createElement(tag);
    n.className=cls;
    if(text!==undefined)n.textContent=text;
    return n;
};
const unique=values=>[...new Set(values)];
const totalMinutes=rows=>rows.reduce((sum,r)=>sum+(r.lessonId?(r.end-r.h)*60+r.endMinute-r.minute:50),0);
const duration=n=>Math.floor(n/60)+' ч '+n%60+' мин';
const labels=['Что изучает','Цель дисциплины','Основные понятия','Применение в IT и на практике'];

export function libraryCounts(records){
    const counts=new Map();
    for(const type of ['homework','notes','materials']){
        for(const row of records[type]){
            if(row.deleted)continue;
            const id=row.subject;
            if(!counts.has(id))counts.set(id,{homework:0,notes:0,materials:0});
            if(type!=='homework'||!row.done)counts.get(id)[type]++;
        }
    }
    return counts;
}

function bar(percent){
    const track=node('div','st-bar'),fill=node('span','');
    fill.style.width=percent+'%';track.append(fill);
    return track;
}

function infoPanel(code,rows,total,rooms){
    const body=node('section','st-academic-body'),n=rows.length;
    body.id='st-info-'+code;body.hidden=true;
    const entry=activeSemester.curriculum?.[code];
    if(entry)body.append(curriculumCard(entry));
    if(n){
        const minutes=totalMinutes(rows);
        const block=node('section','st-load'),percentage=100*minutes/total;
        const count=kind=>rows.filter(row=>row.k===kind).length;
        block.append(node('h4','','Учебная нагрузка'),
            node('p','','Аудитории · '+(rooms||'уточняются')),
            node('p','',(entry?'':n+' × 50 мин · ')+duration(minutes)+' · '+percentage.toFixed(1).replace('.',',')+'% недели'),
            node('p','','Лекции · '+count('л')+'   Семинары · '+count('с')+'   Занятия · '+count('я')),
            bar(percentage),node('small','st-meta',hasPackage?'Выбранная неделя.':'Типовая неделя для выбранной группы.'));
        body.append(block);
    }
    for(const [index,value] of (academic[code]??[]).entries()){
        const section=node('section','');
        section.append(node('h4','',labels[index]),node('p','',value));
        body.append(section);
    }
    if(academic[code])body.append(node('small','st-meta','Общеобразовательная справка. Официальную программу уточняйте у преподавателя.'));
    return body;
}

function subjectRow({code,rows,name,teachers,rooms,days,pair},counts,total,workspace,expanded){
    const card=node('article','st-row st-course');
    const open=node('button','aw-directory-link');
    open.type='button';
    open.dataset.workspaceSubject=code;
    open.dataset.returnKey='subject:'+code;
    const mark=node('span','st-mark');
    mark.append(courseIcon(code,card));
    const label=node('span','st-title');
    const entry=activeSemester.curriculum?.[code];
    label.append(node('span','',name),node('small','st-teacher',teachers||(entry?planSummary(entry):'Нет занятий у группы')));
    if(entry&&teachers)label.append(node('small','st-teacher',planSummary(entry)));
    open.append(mark,label,icon('next'));
    card.append(open);
    const links=node('div','st-links');
    for(const [tab,text] of [['notes','Заметки'],['materials','Материалы'],['homework','ДЗ']]){
        const count=counts?.[tab]??0;
        if(tab==='homework'&&!count)continue;
        const link=node('button','');
        link.type='button';
        link.dataset.returnKey=tab+':'+code;
        link.append(icon(tab==='homework'?'tasks':tab));
        link.append(node('span','',text));
        if(count)link.append(node('span','st-count',String(count)));
        link.setAttribute('aria-label',name+' · '+(tab==='homework'?'Открытые задания':text)+' · '+count);
        link.addEventListener('click',()=>workspace.open(code,link,null,{tab}));
        links.append(link);
    }
    const toggle=node('button','st-about');
    let panel;
    toggle.type='button';
    toggle.setAttribute('aria-controls','st-info-'+code);
    toggle.setAttribute('aria-expanded','false');
    toggle.append(node('span','','О дисциплине'),icon('next'),node('small','',days));
    function toggleDetails(){
        if(!panel){
            panel=infoPanel(code,pair?[]:rows,total,rooms);
            if(pair){
                const dates=[pair.consultation,pair.exam].filter(Boolean).map(e=>node('p','',
                    sessionKinds[e.kind]+' · '+sessionLabel(e)+(e.room?' · ауд. '+e.room:' · кабинет уточните')));
                panel.prepend(...dates,node('p','',(pair.exam?.assistant?'Ассистент · '+pair.exam.assistant+' · ':'')+'Время Бишкека'));
            }
            card.append(panel);
        }
        panel.hidden=!panel.hidden;
        toggle.setAttribute('aria-expanded',String(!panel.hidden));
    }
    toggle.onclick=toggleDetails;
    card.append(links,toggle);
    if(expanded)toggleDetails();
    return card;
}

// The directory shows individual periods. A two-hour lecture can change
// rooms halfway through, so a room lookup must retain the actual hour.
function directoryEntry(item,key,period,expanded){
    const {name,subjects,teachers,days,rows}=item;
    const card=node('details','st-row st-lookup');
    const summary=node('summary',''),text=node('span','');
    const heading=key==='r'?'Ауд. '+name:name;
    text.append(node('strong','',heading),node('small','st-meta',key==='t'?subjects:subjects+' · '+teachers),
        node('small','st-meta',period?'Экзамены · '+days:rows.length+' слотов в неделю · '+days));
    summary.append(icon(key==='r'?'room':'people'),text,icon('next'));
    card.append(summary);
    card.dataset.lookup=key+':'+item.code;
    summary.dataset.returnKey=card.dataset.lookup;
    const fill=()=>{
        if(!card.open||card.childElementCount>1)return;
        card.append(node('p','st-meta',period?'Время Бишкека':hasPackage?'Выбранная неделя':'Типовая неделя · без учёта отмен'));
        const sorted=period?rows:rows.slice().sort((a,b)=>a.d-b.d||a.h-b.h);
        for(const row of sorted){
            const link=node('button','st-slot');
            link.type='button';
            link.dataset.workspaceSubject=row.s;
            link.dataset.returnKey=[card.dataset.lookup,row.d,row.lessonId??row.h,row.s].join(':');
            const label=node('span','');
            if(period)link.dataset.lesson=JSON.stringify(row.event.reference);
            const line=[period?sessionKinds[row.event.kind]:K[row.k],key==='r'?period?row.t:T[row.t]:row.r?'ауд. '+row.r:'Ауд. уточнить'];
            label.append(node('strong','',S[row.s]),node('small','',line.filter(Boolean).join(' · ')));
            const when=period?row.d.replace(' · ',' '):DS[row.d]+' '+startLabel({start:row.h,minute:row.minute});
            link.append(node('small','st-when',when),label,icon('next'));
            card.append(link);
        }
    };
    card.ontoggle=fill;
    if(expanded.has(card.dataset.lookup)){card.open=true;fill();}
    return card;
}

export function initDirectory({store,workspace,group,session=()=>null,dateOfDay}){
    const list=el('st-directory'),mode=el('st-mode'),search=el('st-search'),mine=el('st-personal');
    search.before(icon('search'));
    const pins=el('st-pins'),pinList=el('st-pin-list');
    let rows=[],counts=new Map(),signature='',filtered=false,pinned=[];
    function showPins(){
        pinList.replaceChildren();
        if(pins.hidden||!pins.open)return;
        for(const item of pinned){
            const link=node('button','st-slot');
            link.type='button';link.dataset.returnKey='pin:'+item.id;
            const title=node('span','');
            const detail=[S[item.subject],item.photos?.length&&'Фото · '+item.photos.length,item.documents?.length&&'Файлы · '+item.documents.length].filter(Boolean);
            title.append(node('strong','',item.title),node('small','',detail.join(' · ')));
            link.append(icon('materials'),title,icon('next'));
            link.onclick=()=>workspace.open(item.subject,link,item.id,{tab:'materials'});
            pinList.append(link);
        }
    }
    pins.ontoggle=showPins;
    function render(){
        const openIds=new Set([...list.querySelectorAll('[aria-expanded=true]')].map(n=>n.getAttribute('aria-controls')));
        const expanded=new Set([...list.querySelectorAll('[data-lookup][open]')].map(n=>n.dataset.lookup));
        const key=mode.value==='subjects'?'s':mode.value==='teachers'?'t':'r';
        const query=search.value.trim().toLocaleLowerCase('ru');
        pins.hidden=key!=='s'||!pinned.length||!!query;
        pins.querySelector('summary').replaceChildren(icon('pin'),node('span','','Закреплено · '+pinned.length),icon('next'));
        showPins();
        mine.hidden=key!=='s'||(!filtered&&!counts.size);
        mine.setAttribute('aria-pressed',String(filtered));
        mine.textContent='С записями · '+counts.size;
        const groups=new Map();
        const period=session();
        for(const r of rows){
            if(!r[key])continue;
            if(!groups.has(r[key]))groups.set(r[key],[]);
            groups.get(r[key]).push(r);
        }
        // Keep existing work reachable even if a future timetable removes all weekly slots.
        if(key==='s')for(const code of hasPackage?Object.keys(S):counts.keys())if(S[code]&&!groups.has(code))groups.set(code,[]);
        const entries=[...groups].map(([code,items])=>({
            code,rows:items,name:key==='s'?S[code]:key==='t'&&!period?T[code]:code,
            pair:key==='s'?period?.pair(code):null,
            teachers:unique(items.map(r=>period?r.t:T[r.t]).filter(Boolean)).join(' · '),rooms:unique(items.map(r=>r.r).filter(Boolean)).join(', '),
            subjects:unique(items.map(r=>S[r.s])).join(' · '),days:period?items.map(r=>r.d).join(' · '):unique(items.map(r=>r.d)).sort().map(d=>DS[d]).join(' · ')
        })).sort((a,b)=>a.pair&&b.pair?(a.pair.exam??a.pair.consultation).at-(b.pair.exam??b.pair.consultation).at:a.name.localeCompare(b.name,'ru',{numeric:true}));
        const result=document.createDocumentFragment();
        for(const item of entries){
            const {code,name,subjects,teachers,days,rooms}=item;
            if(key==='s'&&filtered&&!counts.has(code))continue;
            if(query&&![name,subjects,teachers,rooms,days,item.pair?.exam?.name,item.pair?.exam?.assistant,activeSemester.curriculum?.[code]?.details,...(key==='s'?academic[code]??[]:[])].join(' ').toLocaleLowerCase('ru').includes(query))continue;
            if(key==='s'){
                result.append(subjectRow(item,counts.get(code),totalMinutes(rows),workspace,openIds.has('st-info-'+code)));
            }else{
                result.append(directoryEntry(item,key,period,expanded));
            }
        }
        if(!result.childElementCount){
            const empty=node('div','st-empty');
            empty.append(icon(query?'search':'materials'),node('strong','',query?'Ничего не найдено':!hasSchedule&&key!=='s'?'Сведения появятся вместе с расписанием':'Пока нет записей'));
            const reset=node('button','',query?'Очистить поиск':'Все дисциплины');
            reset.type='button';
            reset.onclick=()=>{
                if(query)search.value='';
                else filtered=false;
                render();
                (query||mine.hidden?search:mine).focus();
            };
            if(query||filtered)empty.append(reset);
            result.append(empty);
        }
        list.replaceChildren(result);
    }
    function refresh(){
        if(el('screen-subjects').hidden)return;
        // list() contains metadata only. No IDB scan, photo decode or Blob reads.
        const records=store.list(),next=libraryCounts(records);
        const saved=records.materials.filter(item=>item.pinned&&!item.deleted).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
        const key=JSON.stringify([group(),!!session(),hasPackage&&localDate(dateOfDay(1)),...next,saved.map(x=>[x.id,x.updatedAt])]);
        if(key===signature)return;
        const focus=list.contains(document.activeElement)||pinList.contains(document.activeElement)?returnPoint(document.activeElement):null;
        counts=next;pinned=saved;signature=key;paint();focus?.();
    }
    function paint(){
        const period=session();
        mode.options[1].textContent=period?'Экзаменаторы':'Преподаватели';
        if(period){
            rows=period.pairs.map(pair=>pair.exam??pair.consultation).map(event=>({
                s:event.subject,t:event.examiner,r:event.room,d:sessionLabel(event),event}));
            el('st-group').textContent=hasPackage?'Сессия · Бишкек':'Экзамены · Бишкек';
            render();return;
        }
        rows=E.filter(r=>(!r.g||r.g===group())&&(!r.dates||r.dates.includes(localDate(dateOfDay(r.d)))));
        el('st-group').textContent=hasSchedule?groupLabel(group())+' · '+activeSemester.course+' курс':
            activeSemester.number+' семестр · Предварительный план';
        const metrics=el('st-metrics'),total=rows.length;
        metrics.replaceChildren();
        for(const [value,label] of [[total,'слотов'],[duration(totalMinutes(rows)),'учебного времени'],[unique(rows.map(r=>r.s)).length,'дисциплин']]){
            const box=node('div','st-metric');
            box.append(node('strong','',String(value)),node('small','',label));metrics.append(box);
        }
        const days=el('st-days');days.replaceChildren();
        const slots=DN.slice(1).map((_,i)=>rows.filter(r=>r.d===i+1).length),max=Math.max(1,...slots);
        slots.forEach((count,i)=>{
            const n=node('div','st-row');
            n.append(node('strong','',DN[i+1]),node('div','st-meta',count+' слотов · '+totalMinutes(rows.filter(r=>r.d===i+1))+' мин'),bar(100*count/max));days.append(n);
        });
        render();
    }
    mine.onclick=()=>{filtered=!filtered;render();};
    mode.addEventListener('change',render);
    search.addEventListener('input',render);
    // The directory is built on first visit and refreshed on group or record changes.
    document.addEventListener('student-settings-restored',refresh);
    document.addEventListener('1a:screenchange',refresh);
    store.subscribe(refresh);
    refresh();store.ready.then(refresh,refresh);
}
