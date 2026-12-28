import {icon,courseIcon} from './icons.js';
import {sessionLabel} from '../core/session-events.js';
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
    if(n){
        const block=node('section','st-load'),percentage=100*n/total;
        const count=kind=>rows.filter(row=>row.k===kind).length;
        block.append(node('h4','','Учебная нагрузка'),
            node('p','','Аудитории · '+rooms),
            node('p','',n+' × 50 мин · '+Math.floor(n*50/60)+' ч '+n*50%60+' мин · '+percentage.toFixed(1).replace('.',',')+'% недели'),
            node('p','','Лекции · '+count('л')+'   Семинары · '+count('с')+'   Занятия · '+count('я')),
            bar(percentage),node('small','st-meta','Типовая неделя для выбранной группы.'));
        body.append(block);
    }
    for(const [index,value] of (academic[code]??[]).entries()){
        const section=node('section','');
        section.append(node('h4','',labels[index]),node('p','',value));
        body.append(section);
    }
    body.append(node('small','st-meta','Общеобразовательная справка. Официальную программу уточняйте у преподавателя.'));
    return body;
}

function subjectRow({code,rows,name,teachers,rooms,days,pair},counts,total,workspace,expanded){
    const card=node('article','st-row st-course');
    card.dataset.course=code;
    const open=node('button','aw-directory-link');
    open.type='button';
    open.dataset.workspaceSubject=code;
    open.dataset.returnKey='subject:'+code;
    const mark=node('span','st-mark');
    mark.append(courseIcon(code));
    const label=node('span','st-title');
    label.append(node('span','',name),node('small','st-teacher',teachers||'Нет занятий у группы'));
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
            if(pair)panel.prepend(node('p','','Консультация · '+sessionLabel(pair.consultation)+' · кабинет уточните'),
                node('p','','Экзамен · '+sessionLabel(pair.exam)+' · ауд. '+pair.exam.room),
                node('p','','Ассистент · '+pair.exam.assistant+' · время Бишкека'));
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
        card.append(node('p','st-meta',period?'Время Бишкека':'Типовая неделя · без учёта отмен'));
        const sorted=period?rows:rows.slice().sort((a,b)=>a.d-b.d||a.h-b.h);
        for(const row of sorted){
            const link=node('button','st-slot');
            link.type='button';
            link.dataset.workspaceSubject=row.s;
            link.dataset.returnKey=[card.dataset.lookup,row.d,row.h,row.s].join(':');
            const label=node('span','');
            if(period)link.dataset.lesson=JSON.stringify(period.pair(row.s).exam.reference);
            const line=[period?'Экзамен':K[row.k],key==='r'?period?row.t:T[row.t]:'ауд. '+row.r];
            label.append(node('strong','',S[row.s]),node('small','',line.join(' · ')));
            const when=period?row.d.replace(' · ',' '):DS[row.d]+' '+row.h+':00';
            link.append(node('small','st-when',when),label,icon('next'));
            card.append(link);
        }
    };
    card.ontoggle=fill;
    if(expanded.has(card.dataset.lookup)){card.open=true;fill();}
    return card;
}

export function initDirectory({store,workspace,group,session=()=>null}){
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
            if(!groups.has(r[key]))groups.set(r[key],[]);
            groups.get(r[key]).push(r);
        }
        // Keep existing work reachable even if a future timetable removes all weekly slots.
        if(key==='s')for(const code of counts.keys())if(S[code]&&!groups.has(code))groups.set(code,[]);
        const entries=[...groups].map(([code,items])=>({
            code,rows:items,name:key==='s'?S[code]:key==='t'&&!period?T[code]:code,
            pair:key==='s'?period?.pair(code):null,
            teachers:unique(items.map(r=>period?r.t:T[r.t])).join(' · '),rooms:unique(items.map(r=>r.r)).join(', '),
            subjects:unique(items.map(r=>S[r.s])).join(' · '),days:period?items.map(r=>r.d).join(' · '):unique(items.map(r=>r.d)).sort().map(d=>DS[d]).join(' · ')
        })).sort((a,b)=>a.pair&&b.pair?a.pair.exam.at-b.pair.exam.at:a.name.localeCompare(b.name,'ru',{numeric:true}));
        const result=document.createDocumentFragment();
        for(const item of entries){
            const {code,name,subjects,teachers,days,rooms}=item;
            if(key==='s'&&filtered&&!counts.has(code))continue;
            if(query&&![name,subjects,teachers,rooms,days,item.pair?.exam.name,item.pair?.exam.assistant,...(key==='s'?academic[code]??[]:[])].join(' ').toLocaleLowerCase('ru').includes(query))continue;
            if(key==='s'){
                result.append(subjectRow(item,counts.get(code),rows.length,workspace,openIds.has('st-info-'+code)));
            }else{
                result.append(directoryEntry(item,key,period,expanded));
            }
        }
        if(!result.childElementCount){
            const empty=node('div','st-empty');
            empty.append(icon(query?'search':'materials'),node('strong','',query?'Ничего не найдено':'Пока нет записей'));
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
        const key=JSON.stringify([group(),!!session(),...next,saved.map(x=>[x.id,x.updatedAt])]);
        if(key===signature)return;
        const focus=list.contains(document.activeElement)||pinList.contains(document.activeElement)?returnPoint(document.activeElement):null;
        counts=next;pinned=saved;signature=key;paint();focus?.();
    }
    function paint(){
        const period=session();
        mode.options[1].textContent=period?'Экзаменаторы':'Преподаватели';
        if(period){
            rows=period.pairs.map(({subject,exam})=>({s:subject,t:exam.examiner,r:exam.room,d:sessionLabel(exam)}));
            el('st-group').textContent='Экзамены · Бишкек';
            render();return;
        }
        rows=E.filter(r=>!r.g||r.g===group());
        el('st-group').textContent='ПИоч-'+group()+'-25 · 2 курс';
        const metrics=el('st-metrics'),total=rows.length;
        metrics.replaceChildren();
        for(const [value,label] of [[total,'слотов'],[Math.floor(total*50/60)+' ч '+total*50%60+' мин','учебного времени'],[unique(rows.map(r=>r.s)).length,'дисциплин']]){
            const box=node('div','st-metric');
            box.append(node('strong','',String(value)),node('small','',label));metrics.append(box);
        }
        const days=el('st-days');days.replaceChildren();
        const slots=DN.slice(1).map((_,i)=>rows.filter(r=>r.d===i+1).length),max=Math.max(1,...slots);
        slots.forEach((count,i)=>{
            const n=node('div','st-row');
            n.append(node('strong','',DN[i+1]),node('div','st-meta',count+' слотов · '+count*50+' мин'),bar(100*count/max));days.append(n);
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
