import {localDate} from './lesson-deadlines.js';

// Use the same local calendar and merged schedule as lesson deadlines.
// A merged block contains individual 50-minute teaching slots separated by breaks.
export function dayTimeline({date,group,blocks,calendar={},isCancelled=()=>false}) {
    const day=new Date(date);day.setHours(0,0,0,0);
    const iso=localDate(day), weekday=day.getDay();
    if(!weekday||(calendar.start&&iso<calendar.start)||(calendar.end&&iso>calendar.end)||calendar.holidays?.includes(iso))return [];
    const slots=[];
    for(const item of blocks(group,weekday)){
        if(isCancelled(group,day,item))continue;
        for(let hour=item.b;hour<=item.e;hour++){
            const start=new Date(day),end=new Date(day);start.setHours(hour,0,0,0);end.setHours(hour,50,0,0);
            slots.push({item,start,end,date:iso,group,hour,room:item.roomsByHour?.[hour]??item.r.join(', '),blockStart:item.b,blockEnd:item.e,id:`${iso}|${group}|${item.s}|${item.k}|${hour}`});
        }
    }
    return slots.sort((a,b)=>a.start-b.start);
}
// Bounded day cache. The caller invalidates it whenever schedule exceptions change.
// Only the timeline is cached; countdowns and progress always use the current clock.
export function createTimelineCache({blocks,calendar={},isCancelled=()=>false,maxEntries=48}) {
    const entries=new Map();
    const limit=Math.max(1,Math.min(96,Math.floor(maxEntries)||48));
    return {
        get(date,group){
            const midnight=new Date(date);midnight.setHours(0,0,0,0);
            const key=`${group}|${localDate(date)}|${midnight.getTimezoneOffset()}`;
            if(entries.has(key))return entries.get(key);
            const slots=dayTimeline({date,group,blocks,calendar,isCancelled});
            if(entries.size>=limit)entries.delete(entries.keys().next().value);
            entries.set(key,slots);return slots;
        },
        invalidate(){entries.clear();},
        get size(){return entries.size;}
    };
}
const percent=(part,total)=>total>0?Math.max(0,Math.min(100,100*part/total)):0;
export function chronosContext({now=new Date(),group,blocks,calendar={},isCancelled=()=>false,getTimeline=(date,gr)=>dayTimeline({date,group:gr,blocks,calendar,isCancelled})}){
    const date=localDate(now),today=getTimeline(now,group);
    const done=today.filter(s=>s.end<=now).length;
    const current=today.find(s=>s.start<=now&&now<s.end)??null;
    const previous=today.filter(s=>s.end<=now).at(-1)??null;
    let next=today.find(s=>s.start>now)??null;
    // Bound searches just like upcomingLessons; don't imply an official term beyond known dates.
    for(let offset=1;!next&&offset<42;offset++){
        const d=new Date(now);d.setDate(d.getDate()+offset);
        if(calendar.end&&localDate(d)>calendar.end)break;
        next=getTimeline(d,group)[0]??null;
    }
    const focus=current??next, sameDay=next?.date===date;
    const mode=current?'live':sameDay?(previous?'break':'before'):today.length?'finished':now.getDay()===0?'weekend':next?'rest':'empty';
    const target=current?.end??next?.start??null;
    const seconds=target?Math.max(0,Math.ceil((target-now)/1000)):null;
    const slotProgress=current?percent(now-current.start,current.end-current.start):0;
    return {date,group,mode,today,done,total:today.length,current,next,previous,focus,seconds,slotProgress,dayProgress:percent(done,today.length),remainingMinutes:today.reduce((n,s)=>n+Math.max(0,Math.ceil((s.end-Math.max(+now,+s.start))/60000)),0)};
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
export function blockCardState(item,date,now=new Date()){
    const inactive={state:'',leftMins:0,waitMins:0,nextHour:item.b};
    const end=new Date(date);end.setHours(item.e,50,0,0);
    if(localDate(date)!==localDate(now))return {...inactive,state:end<=now?'past':''};
    const minute=now.getHours()*60+now.getMinutes(),start=item.b*60,finish=item.e*60+50;
    if(minute>=finish)return {...inactive,state:'past'};
    if(minute<start)return {...inactive,state:'upcoming',waitMins:start-minute};
    if(now.getMinutes()>=50)return {...inactive,state:'upcoming',nextHour:now.getHours()+1,waitMins:60-now.getMinutes()};
    return {...inactive,state:'live',leftMins:finish-minute};
}
