import {columns,tables} from './format.js';
import {courseIcons,courseTones,lessonTypes,minutes,packageCalendar} from '../../src/data/academic-package.js';
import {SESSION_ZONE,sessionDate,startsAt} from '../../src/core/session-events.js';

const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const integer=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
const token=x=>typeof x==='string'&&/^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/.test(x)&&!Object.hasOwn(Object.prototype,x);
const subject=x=>typeof x==='string'&&/^[A-Z][A-Z0-9_]{0,23}$/.test(x);
const term=x=>typeof x==='string'&&/^\d{4}-\d{4}-\d{2}$/.test(x);
const text=x=>typeof x==='string'&&x.trim()&&x.length<=300&&!/[<>\u0000-\u001f\ufffd]/.test(x);
const time=x=>typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x);
const validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const list=(items,max)=>Array.isArray(items)&&items.length>0&&new Set(items).size===items.length&&items.every(x=>integer(x,1,max));
const statuses=['preliminary','confirmed','synthetic'];
const day=86400000;
const fields='format revision id year course number program institution status updated calendar sessionTitle totals'.split(' ');

// Invalid input blocks preview. Incomplete but truthful input can be
// previewed. Warnings require acknowledgement before a public activation.
export function validate(pkg){
    const errors=[],pending=[],warnings=[],result={errors,pending,warnings};
    const check=(ok,msg)=>{if(!ok)errors.push(msg);};
    const requireKeys=(row,keys,where,required=keys)=>{
        for(const key of Object.keys(row))check(keys.includes(key),where+' · неизвестное поле '+key);
        for(const key of required)check(Object.hasOwn(row,key),where+' · отсутствует '+key);
    };
    if(!object(pkg)){errors.push('Ожидался пакет JSON');return result;}
    requireKeys(pkg,[...fields,...Object.keys(tables)],'Пакет');
    check(pkg.format===1,'Нужен format 1');
    check(integer(pkg.revision,1,999999),'Неверная ревизия');
    check(statuses.includes(pkg.status),'Неизвестный статус пакета');
    check(typeof pkg.year==='string'&&/^\d{4}-\d{4}$/.test(pkg.year)&&+pkg.year.slice(5)===+pkg.year.slice(0,4)+1,'year · ожидается учебный год YYYY-YYYY');
    check(integer(pkg.number,1,99)&&pkg.course===Math.ceil(pkg.number/2),'Не совпадают курс и номер семестра');
    check(term(pkg.id)&&pkg.id===pkg.year+'-'+String(pkg.number).padStart(2,'0'),'id · нужен учебный год и двузначный номер семестра');
    for(const key of ['program','institution'])check(text(pkg[key])&&pkg[key].length<=32,'Проверьте '+key);
    check(pkg.sessionTitle===''||(text(pkg.sessionTitle)&&pkg.sessionTitle.length<=36),'Проверьте sessionTitle');
    if(pkg.updated===null)pending.push('Нет даты сверки данных');
    else check(validDate(pkg.updated),'updated · нужна дата YYYY-MM-DD');
    if(pkg.status!=='confirmed')pending.push('Статус пакета · '+pkg.status);
    const index={};
    for(const key of Object.keys(tables)){
        const rows=pkg[key],names=columns(key),required=tables[key].split(' ').filter(k=>!k.endsWith('?'));
        index[key]=new Map();
        if(!Array.isArray(rows)){errors.push(key+' · нужен массив');continue;}
        rows.forEach((row,i)=>{
            const path=key+'['+(i+1)+']';
            if(!object(row)){errors.push(path+' · нужна запись');return;}
            requireKeys(row,names,path,required);
            const {id}=row;
            check(key==='groups'?integer(id,1,9999):key==='subjects'?subject(id):token(id),path+' · некорректный id');
            check(!index[key].has(id),path+' · повтор id '+id);
            index[key].set(id,row);
            for(const k of names){
                if(['id','credits','weekday','weeks','groups'].includes(k)||!(k in row))continue;
                check(text(row[k]),path+' · проверьте текст '+k);
                if(typeof row[k]==='string'&&/^(?:\?+|tbd|todo|неизвестно|уточнить|неразборчиво)$/i.test(row[k]))
                    pending.push(path+' · неоднозначное поле '+k);
            }
        });
    }
    if(!object(pkg.totals)||!object(pkg.calendar))errors.push('Нужны totals и calendar');
    if(errors.length)return result;
    const {sources,subjects,teachers,rooms,groups,periods}=index;
    for(const row of pkg.sources){
        check(statuses.includes(row.status),'sources · статус '+row.id);
        if(row.status!=='confirmed')pending.push('Источник не подтверждён · '+row.label);
    }
    for(const key of Object.keys(tables)){
        if(['sources','review'].includes(key))continue;
        for(const row of pkg[key])check(sources.has(row.source),key+'/'+row.id+' · неизвестный источник '+row.source);
    }
    for(const row of pkg.review)pending.push(row.field+' · '+row.note);
    for(const key of ['sources','groups','subjects','lessons'])if(!pkg[key].length)pending.push('Не заполнено · '+key);
    for(const row of pkg.groups)check(row.name.length<=32,'Слишком длинная подпись группы '+row.id);
    for(const key of ['groups','subjects','teachers','rooms']){
        const names=new Set();
        for(const row of pkg[key]){
            if(names.has(row.name))warnings.push(key+' · одинаковое название «'+row.name+'», проверьте ID');
            names.add(row.name);
        }
    }
    const totals={subjects:pkg.subjects.length,assessments:pkg.assessments.length,credits:0};
    for(const row of pkg.subjects){
        check(integer(row.credits,0,100),row.id+' · неверные кредиты');
        check(courseIcons.includes(row.icon)&&courseTones.includes(row.tone),row.id+' · неизвестная иконка или тон');
        const forms=pkg.assessments.filter(a=>a.subject===row.id);
        if(!forms.length)pending.push(row.id+' · нет формы аттестации');
        else check(forms.reduce((sum,a)=>sum+a.credits,0)===row.credits,row.id+' · сумма кредитов аттестаций не совпадает');
        totals.credits+=row.credits;
    }
    for(const row of pkg.assessments){
        check(subjects.has(row.subject),row.id+' · неизвестная дисциплина '+row.subject);
        check(integer(row.credits,0,100),row.id+' · неверные кредиты аттестации');
    }
    requireKeys(pkg.totals,Object.keys(totals),'totals');
    for(const key of Object.keys(totals)){
        if(pkg.totals[key]===null)pending.push('Укажите контрольную сумму '+key);
        else check(pkg.totals[key]===totals[key],'totals.'+key+' · получилось '+totals[key]);
    }
    const mapped=new Set();
    for(const row of pkg.continuations){
        check(term(row.fromSemester)&&row.fromSemester!==pkg.id&&subject(row.fromSubject)&&subjects.has(row.toSubject),row.id+' · неверное сопоставление');
        const key=row.fromSemester+'|'+row.fromSubject,target=row.fromSemester+'>'+row.toSubject;
        check(!mapped.has(key)&&!mapped.has(target),row.id+' · неоднозначное сопоставление');
        mapped.add(key);mapped.add(target);
    }
    requireKeys(pkg.calendar,['start','end','weekOne'],'calendar');
    const {start,end,weekOne}=pkg.calendar;
    const missing=[start,end,weekOne].some(x=>x===null);
    for(const [key,date] of Object.entries(pkg.calendar))if(date!==null)check(validDate(date),'calendar.'+key+' · неверная дата');
    if(missing){
        pending.push('Не заполнены границы семестра или первая неделя');
        check(!pkg.periods.length&&!pkg.lessons.length&&!pkg.events.length,'Для периодов и расписания нужен заполненный календарь');
    }else if(!errors.length){
        check(start<=end&&Date.parse(end)-Date.parse(start)<366*day&&pkg.year.split('-').includes(start.slice(0,4))&&
            pkg.year.split('-').includes(end.slice(0,4)),'Календарь вне учебного года или неверная длительность');
        check(new Date(weekOne).getUTCDay()===1&&weekOne<=start&&Date.parse(start)-Date.parse(weekOne)<7*day,'weekOne · нужен понедельник недели начала семестра');
    }
    for(const p of pkg.periods){
        check(['teaching','module','session','holiday','vacation'].includes(p.type),p.id+' · неизвестный тип периода');
        check(validDate(p.start)&&validDate(p.end)&&start<=p.start&&p.start<=p.end&&p.end<=end,p.id+' · период вне календаря или неверные даты');
        if(p.type==='module')check(pkg.periods.some(t=>t.type==='teaching'&&t.start<=p.start&&p.end<=t.end),p.id+' · модуль вне обучения');
    }
    if(errors.length)return result;
    for(const [i,p] of pkg.periods.entries())for(const q of pkg.periods.slice(0,i)){
        if(p.start>q.end||q.start>p.end)continue;
        const incompatible=p.type===q.type||([p.type,q.type].includes('session')&&[p.type,q.type].some(t=>t==='teaching'||t==='module'));
        check(!incompatible,p.id+' и '+q.id+' · пересекаются периоды');
    }
    const {occurrences,calendar}=packageCalendar(pkg);
    const occupied=new Map(),points=new Map(),resources=new Map(),flagged=new Set();
    // Multiple groups can share one lecture. A separate, simultaneous
    // booking of a teacher or room deserves review even across groups.
    function checkResource(row,date,kind,id){
        if(!id)return;
        const key=[kind,id,date].join('|');
        if(!resources.has(key))resources.set(key,[]);
        const busy=resources.get(key);
        for(const other of busy){
            if(row.groups.some(g=>other.groups.includes(g)))continue;
            const conflict=row.end?row.start<other.end&&other.start<row.end:row.start===other.start;
            const pair=[kind,id,row.id,other.id].join('|');
            if(!conflict||flagged.has(pair))continue;
            flagged.add(pair);
            warnings.push(kind+' '+id+' · совпадение '+row.id+' и '+other.id+' ('+date+'). Для общего занятия укажите группы в одной строке.');
        }
        busy.push(row);
    }
    const clock=new Intl.DateTimeFormat('ru-RU',{timeZone:SESSION_ZONE,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    const maxWeek=Math.floor((Date.parse(end)-Date.parse(weekOne))/(7*day))+1;
    for(const table of ['lessons','events'])for(const row of pkg[table]){
        const event=table==='events',path=table+'/'+row.id+' · ',p=periods.get(row.period);
        const before=errors.length;
        check(subjects.has(row.subject),path+'неизвестная дисциплина '+row.subject);
        check(list(row.groups,9999)&&row.groups.every(id=>groups.has(id)),path+'проверьте группы');
        check(time(row.start),path+'неверное время начала');
        if(row.teacher)check(teachers.has(row.teacher),path+'неизвестный преподаватель '+row.teacher);
        if(row.assistant){
            check(teachers.has(row.assistant),path+'неизвестный ассистент');
            check(row.teacher!==row.assistant,path+'совпадают преподаватель и ассистент');
        }
        if(row.room)check(rooms.has(row.room),path+'неизвестная аудитория '+row.room);
        if(!row.teacher||!row.room)warnings.push(path+'не указаны '+[!row.teacher&&'преподаватель',!row.room&&'аудитория'].filter(Boolean).join(', '));
        check(event?p?.type==='session':['teaching','module'].includes(p?.type),path+'неверный учебный период');
        if(event){
            check(!index.lessons.has(row.id),path+'ID уже занят строкой занятий');
            check(['consultation','exam'].includes(row.kind),path+'ожидалась консультация или экзамен');
            check(validDate(row.date),path+'неверная дата');
        }else{
            check(Object.hasOwn(lessonTypes,row.kind),path+'неизвестный вид занятия');
            check(time(row.end)&&row.start<row.end,path+'неверное время окончания');
            check(row.date?validDate(row.date)&&!('weekday' in row)&&!('weeks' in row)&&new Date(row.date).getUTCDay()!==0:
                integer(row.weekday,1,6)&&(!('weeks' in row)||list(row.weeks,maxWeek)),path+'нужна дата Пн–Сб или день недели и допустимые номера недель');
        }
        if(errors.length!==before)continue;
        const dates=occurrences(row);
        check(dates.length,path+'нет учебных дат в периоде, проверьте выходные и недели');
        if(row.weeks)for(const w of row.weeks){
            const iso=new Date(Date.parse(weekOne)+((w-1)*7+row.weekday-1)*day).toISOString().slice(0,10);
            check(iso>=p.start&&iso<=p.end,path+'неделя '+w+' вне периода');
            if(calendar.holidays.includes(iso))warnings.push(path+iso+' пропущено по календарю');
        }
        if(event){
            const at=startsAt({date:row.date,start:Math.floor(minutes(row.start)/60),minute:minutes(row.start)%60});
            check(sessionDate(at)===row.date&&clock.format(at)===row.start,path+'проверьте время Бишкека');
        }
        for(const date of dates){
            checkResource(row,date,'Преподаватель',row.teacher);
            checkResource(row,date,'Преподаватель',row.assistant);
            checkResource(row,date,'Аудитория',row.room);
        }
        for(const id of row.groups){
            if(event){
                const k=id+'|'+row.subject;
                if(!points.has(k))points.set(k,{});
                const pair=points.get(k);
                check(!pair[row.kind],path+'повтор события для группы '+id);
                pair[row.kind]=row.date+'T'+row.start;
                if(pair.exam&&pair.consultation)check(pair.exam>pair.consultation,path+'консультация должна предшествовать экзамену');
            }
            for(const date of dates){
                const k=id+'|'+date;
                if(!occupied.has(k))occupied.set(k,[]);
                const entries=occupied.get(k);
                for(const other of entries){
                    const collides=event?row.start===other.start:row.start<other.end&&row.end>other.start;
                    check(!collides,path+'пересечение с '+other.id+' · группа '+id+' · '+date);
                }
                entries.push(row);
            }
        }
    }
    for(const {id} of pkg.groups)if(!pkg.lessons.some(r=>Array.isArray(r.groups)&&r.groups.includes(id)))pending.push('Нет занятий для группы '+id);
    if(!pkg.events.length)warnings.push('Графика сессии нет. Режим сессии будет недоступен.');
    else for(const {id} of pkg.groups)if(!pkg.events.some(r=>Array.isArray(r.groups)&&r.groups.includes(id)))warnings.push('Нет графика сессии для группы '+id);
    return result;
}
