// Package v1 is public academic data only. Both the CLI and the browser use
// these exact occurrences, including holidays, selected weeks and shared rows.
import {lessonTargetId} from '../core/academic-day.js';
import {startsAt} from '../core/session-events.js';

export const lessonTypes={lecture:'л',seminar:'с',class:'я'};
export const courseIcons=['book','brain','leaf','scroll','graduation','case','languages','blocks','terminal','landmark','hash',
    'network','globe','chart','shield','people','binary','chip','code','spark'];
export const courseTones=['accent','lecture','seminar','class'];
const day=86400000;
const stamp=iso=>Date.parse(iso+'T00:00:00Z');
const label=iso=>iso?.split('-').reverse().join('.')??'';
export const minutes=time=>Number(time.slice(0,2))*60+Number(time.slice(3));
export function datesBetween(start,end){
    const days=[];
    for(let t=stamp(start),last=stamp(end);t<=last&&days.length<370;t+=day)
        days.push(new Date(t).toISOString().slice(0,10));
    return days;
}

export function packageCalendar(pkg){
    const {start,end,weekOne}=pkg.calendar;
    const periods=new Map(pkg.periods.map(p=>[p.id,p]));
    const closed=new Set(pkg.periods.filter(p=>['holiday','vacation'].includes(p.type)).flatMap(p=>datesBetween(p.start,p.end)));
    function occurrences(row){
        const period=periods.get(row.period);
        if(!period)return [];
        const dates=row.date?[row.date]:datesBetween(period.start,period.end);
        return dates.filter(date=>{
            if(date<period.start||date>period.end||closed.has(date))return false;
            if(row.date)return true;
            const t=stamp(date),week=1+Math.floor((t-stamp(weekOne))/(7*day));
            return new Date(t).getUTCDay()===row.weekday&&(!row.weeks?.length||row.weeks.includes(week));
        });
    }
    return {calendar:{start,end,weekOne,holidays:[...closed],periods:pkg.periods},occurrences};
}

function indexSession(pkg,S,T,rooms,groups){
    const byGroup=new Map(),days=pkg.events.map(e=>e.date).sort();
    for(const group of pkg.groups){
        const pairs=new Map();
        const events=pkg.events.filter(e=>e.groups.includes(group.id)).map(e=>{
            const {subject,kind,date}=e,[start,minute]=e.start.split(':').map(Number);
            const reference={date,group:group.id,subject,start,minute,end:null,kind,lessonId:e.id};
            return {...reference,reference,id:lessonTargetId(reference),at:startsAt(reference),time:e.start,name:S[subject],
                room:rooms[e.room]??null,examiner:T[e.teacher]??'',assistant:T[e.assistant]??''};
        }).sort((a,b)=>a.at-b.at);
        if(!events.length)continue;
        for(const event of events){
            if(!pairs.has(event.subject))pairs.set(event.subject,{subject:event.subject});
            pairs.get(event.subject)[event.kind]=event;
        }
        byGroup.set(group.id,{events,pairs:[...pairs.values()],pair:s=>pairs.get(s),on:date=>events.filter(e=>e.date===date),
            title:pkg.sessionTitle||'Сессия',notice:groups[group.id]+' · Время Бишкека'});
    }
    return {id:pkg.id+'-session',sources:[...new Set(pkg.events.map(e=>e.source))],title:pkg.sessionTitle||'Сессия',dates:days.length?datesBetween(days[0],days.at(-1)):[],
        forGroup:g=>byGroup.get(g)};
}

const names=items=>Object.fromEntries(items.map(item=>[item.id,item.name]));
export function compileSemester(pkg){
    const S=names(pkg.subjects),T=names(pkg.teachers),rooms=names(pkg.rooms),groups=names(pkg.groups);
    const {calendar,occurrences}=packageCalendar(pkg);
    const curriculum=Object.fromEntries(pkg.subjects.map(subject=>[subject.id,{...subject,
        assessments:pkg.assessments.filter(a=>a.subject===subject.id)}]));
    // An interval in a package is explicit. Never round it to a legacy
    // 50-minute slot or manufacture an intermediate break.
    const E=pkg.lessons.flatMap(row=>{
        const [h,minute]=row.start.split(':').map(Number),[end,endMinute]=row.end.split(':').map(Number);
        const dates=occurrences(row),d=row.date?new Date(stamp(row.date)).getUTCDay():row.weekday;
        return row.groups.map(g=>({g,d,h,minute,end,endMinute,dates,lessonId:row.id,
            s:row.subject,k:lessonTypes[row.kind],t:row.teacher||'',r:rooms[row.room]??''}));
    });
    const data={S,T,E,RAW:[],K:{л:'лекция',с:'семинар',я:'занятие'},academic:{},
        DN:['','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'],
        DS:['','Пн','Вт','Ср','Чт','Пт','Сб']};
    return {id:pkg.id,year:pkg.year.replace('-','–'),course:pkg.course,number:pkg.number,half:pkg.number%2?1:2,
        institution:pkg.institution,program:pkg.program,updated:label(pkg.updated),status:pkg.status,revision:pkg.revision,
        groups,curriculum,calendar,data,sources:pkg.sources,continuations:pkg.continuations,session:indexSession(pkg,S,T,rooms,groups)};
}
