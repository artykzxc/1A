import {localDate,weeklySchedule,lessonDateKey,lessonTarget,lessonTargetId} from './academic-day.js';
import {createTimelineCache,chronosContext,blockCardState} from './chronos.js';
import {upcomingLessons} from './lesson-deadlines.js';
import {isSessionEvent,sessionCapture,sessionClock,sessionDate} from './session-events.js';

export function createAcademicContext({rows,calendar={},group,exception=()=>null,session=()=>null}){
    const blocks=weeklySchedule(rows);
    const isCancelled=(gr,date,item)=>exception(lessonDateKey(gr,date,item))?.status==='cancelled';
    const timeline=createTimelineCache({blocks,calendar,isCancelled});

    function live(now=new Date()){
        const gr=group();
        const period=session();
        if(period)return sessionClock(period.events,now,gr);
        if(!rows.length)return {...chronosContext({now,group:gr,calendar:{end:localDate(now)},getTimeline:timeline.get}),unpublished:true};
        return chronosContext({now,group:gr,calendar,getTimeline:timeline.get,dayGaps:timeline.day(now,gr).gaps});
    }
    function view(date,now=new Date()){
        const period=session();
        if(period){
            const iso=typeof date==='string'?date:sessionDate(date);
            const events=period.on(iso);
            return {date:iso,group:group(),events,total:events.length,session:true};
        }
        const gr=group(),day=timeline.day(date,gr);
        const cards=day.planned.map(item=>({
            item,key:lessonDateKey(gr,date,item),target:lessonTargetId(lessonTarget(date,gr,item)),
            cancelled:day.cancelled.has(item),gap:day.gaps.find(g=>g.kind==='window'&&g.next.item===item),
            ...blockCardState(item,date,now,day.slots)
        }));
        return {...day,cards,done:cards.filter(c=>c.state==='past').length,total:cards.length-day.cancelled.size};
    }
    function subject(code,now=new Date()){
        const ctx=live(now);
        if(ctx.session){
            const events=session().events.filter(event=>event.subject===code);
            return {code,current:null,upcoming:events.filter(e=>e.at>now).map(e=>e.reference),
                today:events.filter(event=>event.date===ctx.date),events};
        }
        const upcoming=upcomingLessons({subject:code,group:ctx.group,calendar,now,getTimeline:timeline.get,limit:Infinity,maxDays:4});
        return {code,upcoming,current:ctx.current?.item.s===code?ctx.current:null,
            today:ctx.today.filter(s=>s.item.s===code)};
    }
    // Freeze suggestions at editor opening, even if the clock crosses a slot boundary.
    function capture(now=new Date()){
        const ctx=live(now);
        if(ctx.session)return sessionCapture(ctx);
        const {current,gap,focus}=ctx;
        const choices=current?[{label:'Сейчас',ref:current.reference}]:gap?[
            {label:gap.kind==='break'?'Было':'До окна',ref:gap.previous.reference},{label:'Далее',ref:gap.next.reference}
        ]:[];
        return {suggested:choices[0]?.ref.subject??focus?.item.s,choices};
    }
    // Read the same completed blocks as Chronos. Never treat the first hour
    // of a merged lesson as its own predecessor, even from its second hour.
    function previousLesson(ref,now=new Date()){
        if(isSessionEvent(ref))return null;
        const start=new Date(ref.date+'T00:00:00');
        start.setHours(ref.start,ref.minute??0);
        const cutoff=Math.min(+start,+now);
        const cursor=new Date(cutoff);
        cursor.setHours(12,0,0,0);
        // Match the six-week planning horizon when no term start is supplied.
        for(let days=0;days<42;days++,cursor.setDate(cursor.getDate()-1)){
            if(calendar.start&&localDate(cursor)<calendar.start)break;
            const slots=timeline.get(cursor,ref.group);
            for(let i=slots.length-1;i>=0;i--){
                const slot=slots[i];
                if(slot.item.s===ref.subject&&slot.hour===slot.blockEnd&&slot.end<=cutoff)return slot.block;
            }
        }
        return null;
    }
    return {live,view,subject,capture,previousLesson,blocks,isCancelled,invalidate:timeline.invalidate};
}
