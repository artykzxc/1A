import {icon} from './icons.js';
import {sessionLabel} from '../core/session-events.js';
import {E,S,T,DN,DS,academic} from '../data/schedule.js';

const el=id=>document.getElementById(id);
const node=(tag,cls,text)=>{
    const n=document.createElement(tag);
    n.className=cls;
    if(text!==undefined)n.textContent=text;
    return n;
};
const unique=values=>[...new Set(values)];
const labels=['Что изучает','Цель дисциплины','Основные понятия','Применение в IT и на практике'];
const glyphs={A:'network',G:'globe',ST:'chart',IB:'shield',SO:'people',TI:'binary',AV:'chip',AY:'code',DG:'spark',IY:'languages'};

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
    const open=node('button','aw-directory-link');
    open.type='button';
    open.dataset.workspaceSubject=code;
    open.dataset.returnKey='subject:'+code;
    const mark=node('span','st-mark');
    mark.append(icon(glyphs[code]??'materials'));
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
        if(tab!=='homework')link.append(icon(tab));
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
    toggle.append(node('span','','О дисциплине'),node('small','',days),icon('next'));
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

export function initDirectory({store,workspace,group,session=()=>null}){
    const list=el('st-directory'),mode=el('st-mode'),search=el('st-search'),mine=el('st-personal');
    let rows=[],counts=new Map(),signature='',filtered=false;
    function render(){
        const openIds=new Set([...list.querySelectorAll('[aria-expanded=true]')].map(n=>n.getAttribute('aria-controls')));
        const key=mode.value==='subjects'?'s':mode.value==='teachers'?'t':'r';
        const query=search.value.trim().toLocaleLowerCase('ru');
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
                const row=node('div','st-row');
                row.append(node('strong','',name),node('div','st-meta',key==='t'?subjects:subjects+' · '+teachers),
                    node('div','st-meta',period?'Экзамены · '+days:item.rows.length+' слотов в неделю · '+days));
                result.append(row);
            }
        }
        if(!result.childElementCount)result.append(node('p','st-empty',query?'Ничего не найдено':'Здесь появятся дисциплины с вашими записями.'));
        list.replaceChildren(result);
    }
    function refresh(){
        if(el('screen-subjects').hidden)return;
        // list() contains metadata only. No IDB scan, photo decode or Blob reads.
        const next=libraryCounts(store.list());
        const key=JSON.stringify([group(),!!session(),...next]);
        if(key===signature)return;
        counts=next;signature=key;paint();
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
