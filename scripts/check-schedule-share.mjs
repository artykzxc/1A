import assert from 'node:assert/strict';
import {scheduleSnapshot,scheduleShareText,scheduleFilename,drawSchedule} from '../src/core/schedule-sharing.js';
const date=new Date(2026,11,18,12),item={b:13,e:14,s:'A',k:'с',t:'teacher',r:['302'],secret:'PRIVATE',hw:'PRIVATE'};
const params={group:2,dates:[date],blocks:()=>[item],subjects:{A:'Алгоритмы и структуры данных'},teachers:{teacher:'Преподаватель'},updated:'01.12.2026',isCancelled:()=>true};
const snapshot=scheduleSnapshot(params);assert.equal(snapshot.days[0].lessons[0].time,'13:00–14:50');assert.equal(snapshot.days[0].lessons[0].cancelled,true);assert(!JSON.stringify(snapshot).includes('PRIVATE'));assert(scheduleShareText(snapshot).includes('Отменено'));assert.equal(scheduleFilename(snapshot),'1A-group-2-2026-12-18.png');assert.equal(scheduleSnapshot({...params,calendar:{holidays:['2026-12-18']}}).days[0].lessons.length,0);assert.throws(()=>scheduleSnapshot({...params,group:3}));
const week=Array.from({length:6},(_,i)=>new Date(2026,11,14+i,12));assert.equal(scheduleSnapshot({...params,dates:week}).days.length,6);
const text=[];const ctx={measureText:s=>({width:s.length*15}),fillText:(s,x,y)=>text.push({s,x,y}),fillRect(){},beginPath(){},roundRect(){},fill(){}};const canvas={getContext:()=>ctx};
for(const theme of ['almighty','requiem','transcendence']){const s=scheduleSnapshot({...params,dates:week,theme});text.length=0;const size=drawSchedule(canvas,s);assert.equal(size.width,1600);assert(size.height>0);assert(text.some(x=>x.s==='ОТМЕНЕНО'));assert(text.every(x=>x.y>=0&&x.y<size.height));}
console.log('Schedule Sharing: explicit public projection, date/group, holiday, cancelled lessons, week, text, PNG layout and themes OK');
