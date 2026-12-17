// A deadline is a snapshot of a planned lesson, never a moving "next lesson" pointer.
export function localDate(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
export const lessonTargetId = target => `${target.date}|${target.group}|${target.subject}|${target.start}|${target.kind}`;
export const lessonKinds = Object.freeze({'л':'лекция','с':'семинар','я':'занятие'});
export const lessonTime = target => `${String(target.start).padStart(2,'0')}:00–${String(target.end).padStart(2,'0')}:50`;
export const lessonLabel = target => `${new Date(target.date+'T12:00:00').toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'long'})} · ${lessonTime(target)} · ${lessonKinds[target.kind]}`;
export function lessonTarget(date, group, item) {
    return { date:localDate(date),group,subject:item.s,start:item.b,end:item.e,kind:item.k };
}
export function upcomingLessons({subject,group,blocks,now=new Date(),calendar={},isCancelled=()=>false,limit=6,maxDays=Infinity}) {
    const result=[];let days=0;
    // Bound the search when official dates are missing or the subject has no lessons.
    for(let offset=0;offset<42 && result.length<limit;offset++){
        const date=new Date(now);date.setHours(0,0,0,0);date.setDate(date.getDate()+offset);
        const iso=localDate(date),day=date.getDay();
        if(calendar.end&&iso>calendar.end)break;
        if(!day||(calendar.start&&iso<calendar.start)||calendar.holidays?.includes(iso))continue;
        if(days>=maxDays)break;
        const before=result.length;
        for(const item of [...blocks(group,day)].sort((a,b)=>a.b-b.b)){
            if(item.s!==subject||!Object.hasOwn(lessonKinds,item.k)||isCancelled(group,date,item))continue;
            const start=new Date(date);start.setHours(item.b,0,0,0);
            if(start<=now)continue;
            result.push({...lessonTarget(date,group,item),rooms:item.r.join(', ')});
            if(result.length===limit)break;
        }
        if(result.length>before)days++;
    }
    return result;
}
export function groupLessonDays(lessons){
    const days=new Map();
    for(const lesson of lessons){
        if(!days.has(lesson.date))days.set(lesson.date,[]);
        days.get(lesson.date).push(lesson);
    }
    return [...days].sort(([a],[b])=>a.localeCompare(b)).map(([date,items])=>({date,lessons:items.sort((a,b)=>a.start-b.start)}));
}
export function isHomeworkOverdue(item,now=new Date(),today=localDate(now)){
    if(item.done||!item.dueDate)return false;
    if(item.dueDate!==today)return item.dueDate<today;
    return !!item.dueLesson&&localDate(now)===today&&now.getHours()>=item.dueLesson.start;
}
