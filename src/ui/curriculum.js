import {activeSemester as term,hasSchedule,preview,catalogs} from '../data/semester.js';
import {courseIcon,icon} from './icons.js';

const el=(tag,cls,text)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(text)n.textContent=text;
    return n;
};
const plural=new Intl.PluralRules('ru');
const count=(n,one,few,many)=>n+' '+({one,few,many}[plural.select(n)]??many);
const credits=n=>count(n,'кредит','кредита','кредитов');
export const planSummary=entry=>[credits(entry.credits),...entry.assessments.map(a=>a.form)].join(' · ');
const planStatus=()=>term.status==='synthetic'?'Тестовые данные':term.status==='confirmed'?'Учебный план':'Предварительный план';
export function curriculumCard(entry,prepare){
    const section=el('section','term-component');
    section.append(el('h4','',planStatus()+(prepare?' · Аттестация':' · '+credits(entry.credits))));
    for(const link of term.continuations.filter(c=>c.toSubject===entry.id)){
        const from=catalogs[link.fromSemester]?.[link.fromSubject];
        if(from)section.append(el('p','','Продолжение курса «'+from+'» · '+Number(link.fromSemester.slice(-2))+' семестр'));
    }
    if(entry.details)section.append(el('p','',entry.details));
    for(const a of entry.assessments){
        const row=el(prepare?'button':'div','term-assessment');
        row.append(el('span','',a.form),el('small','',credits(a.credits)));
        if(prepare){
            row.type='button';
            row.setAttribute('aria-label','Добавить задание для подготовки · '+a.form);
            row.append(icon('add'));
            row.onclick=()=>prepare(a);
        }
        section.append(row);
    }
    if(prepare)section.append(el('small','aw-muted','Нажми на аттестацию, чтобы запланировать подготовку.'));
    return section;
}

// No substitute group, clock or placeholder pair while the curriculum is
// known but the timetable is not. Workspaces use the ordinary record editor.
export function installTerm(groups,navigation,onWeek){
    const heading=document.querySelector('.group-heading');
    heading.replaceChildren(term.institution+' · '+term.program,el('br'),term.course+' курс');
    const entries=Object.entries(term.groups);
    groups.replaceChildren();
    if(entries.length>2||entries.some(([,name])=>name.length>12)){
        const select=el('select','term-group');select.setAttribute('aria-label','Учебная группа');
        for(const [id,name] of entries)select.add(new Option(name,id));
        groups.append(select);
    }else for(const [id,name] of entries){
        const button=el('button','',name);
        button.type='button';button.dataset.g=id;groups.append(button);
    }
    if(term.session.dates.length){
        const source=document.querySelector('.ws-source');
        const used=new Set(term.session.sources);
        const labels=term.sources.filter(s=>used.has(s.id)).map(s=>s.label);
        if(labels.length)source.append(el('p','','Источник · '+labels.join(' · ')));
    }
    if(preview&&hasSchedule){
        const label=el('div','term-preview');
        label.append(el('span','',term.status==='synthetic'?'Тестовые данные':'Предпросмотр'));
        const select=el('select','term-group');
        select.id='term-week';
        select.setAttribute('aria-label','Неделя предпросмотра');
        select.add(new Option('По календарю',''));
        // This is a browsing cursor only. Chronos always uses the real time.
        const {weekOne,end}=term.calendar;
        for(let date=Date.parse(weekOne),i=1;date<=Date.parse(end);date+=7*86400000,i++){
            const iso=new Date(date).toISOString().slice(0,10);
            select.add(new Option('Нед. '+i+' · '+iso.slice(5).split('-').reverse().join('.'),iso));
        }
        select.onchange=()=>onWeek(select.value);
        label.append(select);
        document.getElementById('smart-panel').before(label);
    }
    if(hasSchedule)return;
    document.documentElement.dataset.curriculum='only';
    for(const part of document.querySelectorAll('.group-line,#smart-panel,#days,.day-head,#summary,.app-progress-panel'))
        part.hidden=true;
    document.getElementById('st-metrics').closest('details').hidden=true;
    const list=document.getElementById('list');
    const plan=Object.values(term.curriculum);
    const card=el('section','term-intro'),top=el('div','term-kicker',planStatus());
    top.prepend(icon('exam'));
    const description=el('p','','Расписание пока не опубликовано. Уже можно сохранять материалы и планировать задания.');
    const open=el('button','term-open','Все дисциплины');
    open.type='button';open.append(icon('next'));open.onclick=()=>navigation.go('subjects');
    card.append(top,el('h2','',term.number+' семестр'),el('strong','',term.year+' · '+term.course+' курс · '+term.program),description,open);
    const total=plan.reduce((n,s)=>n+s.credits,0);
    const summary=el('h3','term-summary',count(plan.length,'компонент','компонента','компонентов')+' · '+credits(total));
    const items=el('section','term-list');
    for(const entry of plan){
        const button=el('button','term-course'),title=el('span');
        button.type='button';button.dataset.workspaceSubject=entry.id;button.dataset.openTab='overview';button.dataset.returnKey='plan:'+entry.id;
        title.append(el('strong','',entry.name),el('small','',planSummary(entry)));
        button.append(courseIcon(entry.id,button),title,icon('next'));
        items.append(button);
    }
    list.replaceChildren(card,summary,items);
}
