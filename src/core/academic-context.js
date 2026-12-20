import {weeklySchedule,lessonDateKey,lessonTarget,lessonTargetId} from './academic-day.js';
import {createTimelineCache,chronosContext,blockCardState} from './chronos.js';
import {upcomingLessons} from './lesson-deadlines.js';

export function createAcademicContext({rows,calendar,group,exception=()=>null}){
    const blocks=weeklySchedule(rows);
    const isCancelled=(gr,date,item)=>exception(lessonDateKey(gr,date,item))?.status==='cancelled';
    const timeline=createTimelineCache({blocks,calendar,isCancelled});

    function live(now=new Date()){
        const gr=group();
        return chronosContext({now,group:gr,calendar,getTimeline:timeline.get,dayGaps:timeline.day(now,gr).gaps});
    }
    function view(date,now=new Date()){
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
        const upcoming=upcomingLessons({subject:code,group:ctx.group,calendar,now,getTimeline:timeline.get,limit:Infinity,maxDays:4});
        return {code,upcoming,current:ctx.current?.item.s===code?ctx.current:null,
            today:ctx.today.filter(s=>s.item.s===code)};
    }
    // Freeze suggestions at editor opening, even if the clock crosses a slot boundary.
    function capture(now=new Date()){
        const {current,gap,focus}=live(now);
        const choices=current?[{label:'Сейчас',ref:current.reference}]:gap?[
            {label:gap.kind==='break'?'Было':'До окна',ref:gap.previous.reference},{label:'Далее',ref:gap.next.reference}
        ]:[];
        return {suggested:choices[0]?.ref.subject??focus?.item.s,choices};
    }
    return {live,view,subject,capture,blocks,isCancelled,invalidate:timeline.invalidate};
}
