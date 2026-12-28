// A day is local calendar time. Keep the unpadded Monday key used by legacy cancellations.
export function localDate(date=new Date()){
    return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}
export function lessonDateKey(group,date,item){
    const monday=new Date(date);
    monday.setDate(monday.getDate()-(monday.getDay()+6)%7);
    const key=`${monday.getFullYear()}-${monday.getMonth()+1}-${monday.getDate()}|${group}-${date.getDay()}-${item.b}-${item.s}`;
    return item.lessonId?key+'|'+item.lessonId:key;
}
export function lessonTargetId(t){
    const key=[t.date,t.group,t.subject,t.minute==null?t.start:t.start+':'+String(t.minute).padStart(2,'0'),t.kind].join('|');
    return t.lessonId?[key,t.lessonId,t.end,t.endMinute].join('|'):key;
}
export const slotCount=item=>item.lessonId?1:item.e-item.b+1;
export const teachingMinutes=item=>item.lessonId?(item.e-item.b)*60+item.endMinute-item.minute:slotCount(item)*50;
export function lessonTarget(date,group,item){
    const ref={date:localDate(date),group,subject:item.s,start:item.b,end:item.e,kind:item.k};
    return item.lessonId?{...ref,lessonId:item.lessonId,minute:item.minute,endMinute:item.endMinute}:ref;
}

// Merge before search. A room filter must never split a block or change its identity.
export function weeklySchedule(rows){
    const weeks=new Map();
    return (group,weekday,date)=>{
        const key=group+':'+weekday;
        if(!weeks.has(key))weeks.set(key,forWeekday(group,weekday));
        const items=weeks.get(key);
        if(!date||!items.some(item=>item.dates))return items;
        const iso=localDate(date);
        return items.filter(item=>!item.dates||item.dates.has(iso));
    };
    function forWeekday(group,weekday){
        const result=[];
        for(const row of rows.filter(r=>r.d===weekday&&(!r.g||r.g===group)).sort((a,b)=>a.h-b.h||(a.minute??0)-(b.minute??0))){
            if(row.lessonId){
                const {s,t,k,h:b,end:e,r,minute,endMinute,lessonId,dates}=row;
                result.push({s,t,k,b,e,r:[r],minute,endMinute,lessonId,dates:new Set(dates)});
                continue;
            }
            const last=result.at(-1);
            if(last&&!last.lessonId&&last.s===row.s&&last.k===row.k&&last.t===row.t&&last.e+1===row.h){
                last.e=row.h;
                last.roomsByHour[row.h]=row.r;
                if(!last.r.includes(row.r))last.r.push(row.r);
            }else result.push({s:row.s,t:row.t,k:row.k,b:row.h,e:row.h,r:[row.r],roomsByHour:{[row.h]:row.r}});
        }
        return result;
    }
}
export function plannedBlocks(date,group,blocks,calendar={}){
    const iso=localDate(date),weekday=date.getDay();
    if(!weekday||(calendar.start&&iso<calendar.start)||(calendar.end&&iso>calendar.end)||calendar.holidays?.includes(iso))return [];
    return [...blocks(group,weekday,date)].sort((a,b)=>a.b-b.b||(a.minute??0)-(b.minute??0));
}
export function academicDay({date,group,blocks,calendar,isCancelled=()=>false}){
    const day=new Date(date);
    day.setHours(0,0,0,0);
    const planned=plannedBlocks(day,group,blocks,calendar),slots=[],cancelled=new Set();
    for(const item of planned){
        if(isCancelled(group,day,item)){cancelled.add(item);continue;}
        const block=lessonTarget(day,group,item);
        for(let hour=item.b;hour<item.b+slotCount(item);hour++){
            const start=new Date(day),end=new Date(day);
            start.setHours(hour,item.minute??0);end.setHours(item.lessonId?item.e:hour,item.endMinute??50);
            const reference=item.lessonId?block:{...block,start:hour,end:hour};
            slots.push({item,start,end,date:block.date,group,hour,room:item.roomsByHour?.[hour]??item.r.join(', '),
                blockStart:item.b,blockEnd:item.lessonId?item.b:item.e,block,reference,id:lessonTargetId(reference)});
        }
    }
    return {date:localDate(day),group,planned,cancelled,slots,gaps:intervals(slots)};
}
export const dayTimeline=options=>academicDay(options).slots;

export function intervals(slots){
    const gaps=[];
    for(let i=1;i<slots.length;i++){
        const previous=slots[i-1],next=slots[i],start=previous.end,end=next.start;
        if(previous.date!==next.date||start>=end)continue;
        const duration=(end-start)/60000;
        gaps.push({previous,next,start,end,duration,kind:duration>=20?'window':'break'});
    }
    return gaps;
}
export function freeWindow(gaps,now){
    const gap=gaps.find(g=>g.kind==='window'&&g.end>now);
    if(!gap)return null;
    const {start,end}=gap;
    return {start,end,active:start<=now,minutes:Math.ceil((end-Math.max(+start,+now))/60000)};
}
export function* calendarDays(now,calendar={},offset=0){
    const date=new Date(now);date.setHours(0,0,0,0);date.setDate(date.getDate()+offset);
    if(calendar.start&&localDate(date)<calendar.start)date.setTime(new Date(calendar.start+'T00:00:00').getTime());
    for(;offset<42;offset++,date.setDate(date.getDate()+1)){
        if(calendar.end&&localDate(date)>calendar.end)break;
        yield new Date(date);
    }
}
