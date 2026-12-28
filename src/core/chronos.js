import {academicDay,dayTimeline,localDate,calendarDays,intervals,freeWindow} from './academic-day.js';
export {dayTimeline};
// Bounded day cache. The caller invalidates it whenever schedule exceptions change.
// Only the timeline is cached; countdowns and progress always use the current clock.
export function createTimelineCache({blocks,calendar={},isCancelled=()=>false,maxEntries=48}) {
    const entries=new Map();
    const limit=Math.max(1,Math.min(96,Math.floor(maxEntries)||48));
    function day(date,group){
        const midnight=new Date(date);midnight.setHours(0,0,0,0);
        const key=`${group}|${localDate(date)}|${midnight.getTimezoneOffset()}`;
        if(entries.has(key))return entries.get(key);
        const value=academicDay({date,group,blocks,calendar,isCancelled});
        if(entries.size>=limit)entries.delete(entries.keys().next().value);
        entries.set(key,value);return value;
    }
    return {
        day,get:(date,group)=>day(date,group).slots,
        invalidate(){entries.clear();},
        get size(){return entries.size;}
    };
}
const percent=(part,total)=>total>0?Math.max(0,Math.min(100,100*part/total)):0;
export function chronosContext({now=new Date(),group,blocks,calendar={},isCancelled=()=>false,dayGaps,getTimeline=(date,gr)=>dayTimeline({date,group:gr,blocks,calendar,isCancelled})}){
    const date=localDate(now),today=getTimeline(now,group);
    const done=today.filter(s=>s.end<=now).length;
    const current=today.find(s=>s.start<=now&&now<s.end)??null;
    const previous=today.filter(s=>s.end<=now).at(-1)??null;
    let nextDay=null;
    for(const d of calendarDays(now,calendar,1)){
        const first=getTimeline(d,group)[0];
        if(first){nextDay=first;break;}
    }
    const next=today.find(s=>s.start>now)??nextDay,focus=current??next;
    const gaps=dayGaps??intervals(today),gap=gaps.find(g=>g.start<=now&&now<g.end)??null;
    const mode=current?'live':gap?gap.kind:next?.date===date?'before':today.length?'finished':now.getDay()===0?'weekend':next?'rest':'empty';
    const from=current??gap?.previous;
    const transition=from&&next?.date===date?{
        from:from.room,to:next.room,continuation:from.item===next.item,
        change:!!from.room&&!!next.room&&from.room!==next.room
    }:null;
    const target=current?.end??next?.start??null;
    const seconds=target?Math.max(0,Math.ceil((target-now)/1000)):null;
    const slotProgress=current?percent(now-current.start,current.end-current.start):0;
    return {date,group,mode,nextDay,gap,gaps,window:freeWindow(gaps,now),transition,
        currentRoom:current?.room??null,nextRoom:next?.room??null,today,done,total:today.length,current,next,previous,focus,seconds,slotProgress,dayProgress:percent(done,today.length),remainingMinutes:today.reduce((n,s)=>n+Math.max(0,Math.ceil((s.end-Math.max(+now,+s.start))/60000)),0)};
}
export function formatCountdown(seconds){
    if(seconds===null)return '—';
    const pad=n=>String(n).padStart(2,'0');
    return `${pad(Math.floor(seconds/3600))}:${pad(Math.floor(seconds/60)%60)}:${pad(seconds%60)}`;
}

// Preserve the merged card identity but expose the real room for each slot.
export function blockRoomLabel(item){
    if(!item.roomsByHour || item.r.length<2)return item.r.join(', ');
    return Object.entries(item.roomsByHour).map(([hour,room])=>`${hour}:00 — ${room}`).join(' · ');
}
export function blockCardState(item,date,now=new Date(),slots=dayTimeline({date,group:1,blocks:()=>[item]})){
    const inactive={state:'',leftMins:0,waitMins:0,nextHour:item.b};
    const block=slots.filter(s=>s.item===item);
    const last=block.at(-1);
    if(!last)return inactive;
    if(last.end<=now)return {...inactive,state:'past'};
    if(localDate(date)!==localDate(now))return inactive;
    const slot=block.find(s=>now<s.end);
    if(slot.start>now)return {...inactive,state:'upcoming',nextHour:slot.hour,nextMinute:slot.start.getMinutes(),waitMins:Math.ceil((slot.start-now)/60000)};
    return {...inactive,state:'live',leftMins:Math.ceil((last.end-now)/60000),progress:percent(now-block[0].start,last.end-block[0].start)};
}
