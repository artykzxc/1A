import {plannedBlocks} from './academic-day.js';
import {sessionKinds} from './session-events.js';
import {localDate,lessonKinds,lessonTime} from './lesson-deadlines.js';

// Canvas must also render outside a DOM. Keep these flat colors in sync
// with the UI tokens (covered by check:semantic).
const PALETTES={
 almighty:{bg:'#08111f',surface:'#152238',ink:'#f3f8ff',muted:'#b9cbe1',accent:'#8ab4ff',kinds:{'л':['#103d42','#5ee0d0'],'с':['#432f22','#ffb86b'],'я':['#352d54','#c3a6ff']}},
 requiem:{bg:'#f5f1e8',surface:'#fffcf5',ink:'#202e26',muted:'#575f54',accent:'#2f6148',kinds:{'л':['#dceee6','#14665c'],'с':['#ffe8d5','#a64b22'],'я':['#ece5fa','#5b4394']}},
 transcendence:{bg:'#130d1f',surface:'#21172f',ink:'#fbf6ff',muted:'#d4c7e6',accent:'#d9a8ff',kinds:{'л':['#19384e','#86d4f5'],'с':['#4a2938','#ffad9e'],'я':['#362d59','#b4a2ff']}}
};
const dateLabel=date=>date.toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'});
// Explicit public projection: no personal tasks, notes, attendance or attachments.
export function scheduleSnapshot({group,groups={1:'ПИоч-1-25',2:'ПИоч-2-25'},dates,blocks,subjects,teachers,calendar={},isCancelled=()=>false,updated='',theme='almighty'}){
 if(!Number.isInteger(group)||!Object.hasOwn(groups,group)||!Array.isArray(dates)||!dates.length||dates.length>6)throw new Error('Неверный период расписания');
 const days=dates.map(date=>{const iso=localDate(date);
 const lessons=plannedBlocks(date,group,blocks,calendar).map(it=>({time:lessonTime({start:it.b,minute:it.minute,end:it.e,endMinute:it.endMinute}),subject:subjects[it.s]??it.s,kind:it.k,kindLabel:lessonKinds[it.k]??'занятие',teacher:teachers[it.t]??'',room:it.r.join(', '),cancelled:!!isCancelled(group,date,it)}));
 return {date:iso,label:dateLabel(date),lessons};});
 return {group,groupName:groups[group],theme:Object.hasOwn(PALETTES,theme)?theme:'almighty',updated:String(updated),days};
}
// Group-neutral export. A subject has one listed room, with no independently
// specified room for its consultation. Never copy a private record or badge.
export function sessionSnapshot(period,selectedDate,theme='almighty'){
 const dates=selectedDate?[selectedDate]:[...new Set(period.events.map(e=>e.date))];
 const days=dates.map(date=>({date,label:dateLabel(new Date(date+'T12:00:00')),lessons:period.on(date).map(e=>({
    time:e.time,subject:e.name,kind:e.kind,kindLabel:sessionKinds[e.kind],
    room:e.room,teacher:e.kind==='exam'?[e.examiner,e.assistant?'асс. '+e.assistant:''].filter(Boolean).join(' · '):''
 }))}));
 return {session:true,theme,days,title:period.title,notice:period.notice??'ПИ · 2 курс · Время Бишкека · Сверьте общий график со своей группой'};
}
const metadata=l=>l.kindLabel+' · '+(l.room?'ауд. '+l.room:'аудиторию уточните')+(l.teacher?' · '+l.teacher:'');
export function scheduleShareText(snapshot){
 if(snapshot.session){
    const text=[snapshot.title?'1A · '+snapshot.title:'1A · Зимняя сессия · МУКР · январь 2027',snapshot.notice];
    for(const day of snapshot.days){
        text.push('',day.label);
        if(!day.lessons.length)text.push('Событий в графике нет');
        for(const l of day.lessons)text.push([l.time,l.subject,metadata(l)].join(' · '));
    }
    return text.join('\n');
 }
 const lines=[`1A · Расписание · ${snapshot.groupName}`];
 for(const day of snapshot.days){lines.push('',day.label+' · '+day.date.split('-').reverse().join('.'));if(!day.lessons.length)lines.push('Занятий нет');for(const l of day.lessons)lines.push(`${l.time} · ${l.subject} · ${l.kindLabel} · ауд. ${l.room||'уточнить'}${l.teacher?' · '+l.teacher:''}${l.cancelled?' · Отменено':''}`);}
 if(snapshot.updated)lines.push('',`Данные расписания от ${snapshot.updated}`);return lines.join('\n');
}
export function scheduleFilename(s){return (s.session?s.title?'1A-session-':'1A-PI-winter-':'1A-group-'+s.group+'-')+s.days[0].date+(s.days.length>1?'-'+s.days.at(-1).date:'')+'.png';}
function wrap(ctx,text,width){
 const result=[];let line='';for(const word of String(text).split(/\s+/u)){if(!word)continue;if(ctx.measureText(word).width>width){if(line){result.push(line);line='';}for(const ch of word){if(line&&ctx.measureText(line+ch).width>width){result.push(line);line='';}line+=ch;}continue;}const next=line?line+' '+word:word;if(line&&ctx.measureText(next).width>width){result.push(line);line=word;}else line=next;}if(line)result.push(line);return result;
}
const font=(ctx,size,weight=400)=>{ctx.font=`${weight} ${size}px system-ui, sans-serif`;};
function lines(ctx,values,x,y,step,color){ctx.fillStyle=color;for(const value of values){ctx.fillText(value,x,y);y+=step;}}
function rect(ctx,x,y,w,h,color,r=16){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
export function drawSchedule(canvas,s){
 const p=PALETTES[s.theme]??PALETTES.almighty,week=s.days.length>1,cols=week?2:1,width=week?1600:1000,pad=40,gap=24,colWidth=(width-pad*2-gap*(cols-1))/cols;
 const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Графический экспорт недоступен');
 const textWidth=colWidth-48;
 const plans=s.days.map(day=>{const items=day.lessons.map(l=>{font(ctx,28,700);const name=wrap(ctx,l.subject,textWidth);font(ctx,21);const meta=wrap(ctx,metadata(l),textWidth);return {l,name,meta,h:92+name.length*34+meta.length*27+(l.cancelled?28:0)};});return {day,items,h:76+(items.length?items.reduce((a,i)=>a+i.h+12,0):66)};});
 const rows=[];for(let i=0;i<plans.length;i+=cols)rows.push(plans.slice(i,i+cols));
 const height=200+rows.reduce((sum,row)=>sum+Math.max(...row.map(x=>x.h))+gap,0)+60;
 canvas.width=width;canvas.height=height;ctx.textBaseline='top';ctx.fillStyle=p.bg;ctx.fillRect(0,0,width,height);
 font(ctx,52,800);lines(ctx,['1A'],pad,32,60,p.accent);font(ctx,36,750);lines(ctx,[s.session?s.title??'Зимняя сессия · январь 2027':week?'Расписание недели':'Расписание дня'],pad+100,39,44,p.ink);
 font(ctx,25,600);lines(ctx,[s.session?s.notice:`${s.groupName} · ${s.days[0].date.split('-').reverse().join('.')}${week?' — '+s.days.at(-1).date.split('-').reverse().join('.'):''}`],pad,114,32,p.muted);
 let y=170;for(const row of rows){let x=pad;for(const plan of row){rect(ctx,x,y,colWidth,plan.h,p.surface,24);font(ctx,28,750);lines(ctx,[plan.day.label],x+24,y+20,34,p.ink);let cy=y+64;if(!plan.items.length){font(ctx,24);lines(ctx,[s.session?'Событий в графике нет':'Занятий нет'],x+24,cy+12,30,p.muted);}for(const {l,name,meta,h} of plan.items){const [fill,marker]=p.kinds[l.kind==='exam'?'с':l.kind==='consultation'?'л':l.kind]??[p.surface,p.accent];rect(ctx,x+12,cy,colWidth-24,h,fill,16);rect(ctx,x+12,cy+10,5,h-20,marker,2);font(ctx,28,800);lines(ctx,[l.time],x+24,cy+14,34,marker);font(ctx,28,700);lines(ctx,name,x+24,cy+52,34,p.ink);font(ctx,21);lines(ctx,meta,x+24,cy+58+name.length*34,27,p.muted);if(l.cancelled){font(ctx,22,750);lines(ctx,['ОТМЕНЕНО'],x+24,cy+h-34,28,marker);}cy+=h+12;}x+=colWidth+gap;}y+=Math.max(...row.map(x=>x.h))+gap;}
 font(ctx,22);lines(ctx,[s.session?s.title?'1A · Время Бишкека · Указано только начало':'МУКР · Программная инженерия · График, стр. 4–5 · Указано только начало':s.updated?`1A · Данные расписания от ${s.updated}`:'1A · Academic Experience'],pad,height-48,28,p.muted);return {width,height};
}
