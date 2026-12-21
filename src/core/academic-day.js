// A day is local calendar time. Keep the unpadded Monday key used by legacy cancellations.
export function localDate(date=new Date()){
    return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}
export function lessonDateKey(group,date,item){
    const monday=new Date(date);
    monday.setDate(monday.getDate()-(monday.getDay()+6)%7);
    return `${monday.getFullYear()}-${monday.getMonth()+1}-${monday.getDate()}|${group}-${date.getDay()}-${item.b}-${item.s}`;
}
export const lessonTargetId=t=>[t.date,t.group,t.subject,t.minute==null?t.start:t.start+':'+String(t.minute).padStart(2,'0'),t.kind].join('|');
export function lessonTarget(date,group,item){
    return {date:localDate(date),group,subject:item.s,start:item.b,end:item.e,kind:item.k};
}

// Merge before search. A room filter must never split a block or change its identity.
export function weeklySchedule(rows){
    const weeks=new Map();
    return (group,weekday)=>{
        const key=group+':'+weekday;
        if(weeks.has(key))return weeks.get(key);
        const result=[];
        for(const row of rows.filter(r=>r.d===weekday&&(!r.g||r.g===group)).sort((a,b)=>a.h-b.h)){
            const last=result.at(-1);
            if(last&&last.s===row.s&&last.k===row.k&&last.t===row.t&&last.e+1===row.h){
                last.e=row.h;
                last.roomsByHour[row.h]=row.r;
                if(!last.r.includes(row.r))last.r.push(row.r);
            }else result.push({s:row.s,t:row.t,k:row.k,b:row.h,e:row.h,r:[row.r],roomsByHour:{[row.h]:row.r}});
        }
        weeks.set(key,result);
        return result;
    };
}
export function plannedBlocks(date,group,blocks,calendar={}){
    const iso=localDate(date),weekday=date.getDay();
    if(!weekday||(calendar.start&&iso<calendar.start)||(calendar.end&&iso>calendar.end)||calendar.holidays?.includes(iso))return [];
    return [...blocks(group,weekday)].sort((a,b)=>a.b-b.b);
}
export function academicDay({date,group,blocks,calendar,isCancelled=()=>false}){
    const day=new Date(date);
    day.setHours(0,0,0,0);
    const planned=plannedBlocks(day,group,blocks,calendar),slots=[],cancelled=new Set();
    for(const item of planned){
        if(isCancelled(group,day,item)){cancelled.add(item);continue;}
        const block=lessonTarget(day,group,item);
        for(let hour=item.b;hour<=item.e;hour++){
            const start=new Date(day),end=new Date(day);
            start.setHours(hour,0);end.setHours(hour,50);
            const reference={...block,start:hour,end:hour};
            slots.push({item,start,end,date:block.date,group,hour,room:item.roomsByHour?.[hour]??item.r.join(', '),
                blockStart:item.b,blockEnd:item.e,block,reference,id:lessonTargetId(reference)});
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
    for(;offset<42;offset++,date.setDate(date.getDate()+1)){
        if(calendar.end&&localDate(date)>calendar.end)break;
        yield new Date(date);
    }
}
