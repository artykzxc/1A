import {localDate,dayTimeline,calendarDays} from './academic-day.js';
import {isSessionEvent,sessionKinds,startLabel,startMinutes,startsAt} from './session-events.js';
export {localDate,lessonTargetId,lessonTarget} from './academic-day.js';
export const lessonKinds = Object.freeze({'л':'лекция','с':'семинар','я':'занятие',...sessionKinds});
export const endLabel=target=>startLabel({start:target.end,minute:target.endMinute??50});
export const lessonTime = target => isSessionEvent(target)?startLabel(target)+' (Бишкек)':startLabel(target)+'–'+endLabel(target);
export const lessonLabel = target => `${new Date(target.date+'T12:00:00').toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'long'})} · ${lessonTime(target)} · ${lessonKinds[target.kind]}`;
// A deadline snapshots the full lesson. A continuation of a block already underway
// is not a second due date. Capture uses the individual slot reference instead.
export function upcomingLessons({subject,group,blocks,now=new Date(),calendar={},isCancelled,limit=6,maxDays=Infinity,
    getTimeline=(date,group)=>dayTimeline({date,group,blocks,calendar,isCancelled})}){
    const result=[];let days=0;
    for(const date of calendarDays(now,calendar)){
        if(days>=maxDays||result.length>=limit)break;
        const before=result.length;
        for(const {item,hour,start,block} of getTimeline(date,group)){
            if(hour!==item.b||item.s!==subject||start<=now||!Object.hasOwn(lessonKinds,item.k))continue;
            result.push({...block,rooms:item.r.join(', ')});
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
    return [...days].sort(([a],[b])=>a.localeCompare(b)).map(([date,items])=>({date,lessons:items.sort((a,b)=>startMinutes(a)-startMinutes(b))}));
}
export function isHomeworkOverdue(item,now=new Date(),today=localDate(now)){
    if(item.done||!item.dueDate)return false;
    if(isSessionEvent(item.dueLesson))return +now>=startsAt(item.dueLesson);
    if(item.dueDate!==today)return item.dueDate<today;
    return !!item.dueLesson&&localDate(now)===today&&now.getHours()*60+now.getMinutes()>=startMinutes(item.dueLesson);
}
