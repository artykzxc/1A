import source from '../../docs/1a-winter-session-2027.json' with {type:'json'};
import {activeSemester} from './semester.js';
import {S} from './semesters/semester-03.js';
import {lessonTargetId} from '../core/academic-day.js';
import {SESSION_ZONE,sessionDate,startsAt} from '../core/session-events.js';

// Explicit correspondence to the active curriculum. Source labels, including
// Digital and IT and the examiner's initials, stay intact on the session views.
export const winterSubjects=Object.freeze({
    'information-security':'IB',
    'algorithms-and-data-structures':'A',
    'english':'IY',
    'computer-systems-architecture':'AV',
    'sociology':'SO',
    'information-theory':'TI',
    'stochastic-modeling':'ST',
    'geography-kyrgyzstan':'G',
    'algorithmic-languages':'AY',
    'digital-it':'DG'
});

function requireData(condition){
    if(!condition)throw Error('Проверьте данные зимней сессии ПИ.');
}

export function winterSchedule(data){
    requireData(data.program==='Программная инженерия'&&data.year===2&&data.timezone===SESSION_ZONE);
    requireData(data.source.groupLabels.join('|')==='ПИоч1-25|ПИоч2-25'&&data.source.groupScope==='unconfirmed-shared-block');
    const clock=new Intl.DateTimeFormat('ru-RU',{timeZone:SESSION_ZONE,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    const seen=new Set(),starts=new Set();
    const courses=data.subjects.map(row=>{
        const subject=winterSubjects[row.sourceKey];
        requireData(Object.hasOwn(S,subject)&&!seen.has(subject));
        seen.add(subject);
        const points={};
        for(const kind of ['consultation','exam']){
            const {date,start:time,end}=row[kind];
            requireData(/^\d{4}-\d{2}-\d{2}$/.test(date)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)&&end===null);
            const [start,minute]=time.split(':').map(Number);
            const point={date,subject,kind,start,minute,end:null};
            const at=startsAt(point);
            requireData(Number.isFinite(at)&&sessionDate(at)===date&&clock.format(at)===time&&!starts.has(at));
            starts.add(at);
            points[kind]={...point,at,time,name:row.name,examiner:row.examiner,assistant:row.assistant,
                room:kind==='exam'?row.listedRoom:null,sourcePage:row.sourcePage};
        }
        requireData(points.consultation.at<points.exam.at);
        return {subject,...points};
    }).sort((a,b)=>a.exam.at-b.exam.at);
    requireData(courses.length===Object.keys(winterSubjects).length);
    const dates=[];
    for(let t=Date.parse(data.firstListedEvent);t<=Date.parse(data.lastListedEvent);t+=86400000){
        dates.push(new Date(t).toISOString().slice(0,10));
    }
    const byGroup=new Map();
    // Pages 4–5 list the two groups once, in the same block. We show that
    // block with a qualification, keeping the selected group on personal refs.
    for(const group of [1,2]){
        const scoped=event=>{
            const {date,subject,kind,start,minute,end}=event;
            const reference=Object.freeze({date,group,subject,start,minute,end,kind});
            return Object.freeze({...event,group,reference,id:lessonTargetId(reference)});
        };
        const pairs=Object.freeze(courses.map(({subject,consultation,exam})=>Object.freeze({
            subject,consultation:scoped(consultation),exam:scoped(exam)
        })));
        const events=Object.freeze(pairs.flatMap(pair=>[pair.consultation,pair.exam]).sort((a,b)=>a.at-b.at));
        requireData(events[0].date===dates[0]&&events.at(-1).date===dates.at(-1));
        byGroup.set(group,Object.freeze({
            pairs,events,pair:subject=>pairs.find(pair=>pair.subject===subject),
            on:date=>events.filter(event=>event.date===date)
        }));
    }
    return Object.freeze({id:data.id,title:data.title,dates:Object.freeze(dates),forGroup:group=>byGroup.get(group)});
}
export const winter=activeSemester.session??winterSchedule(source);
