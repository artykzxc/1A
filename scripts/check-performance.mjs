import assert from 'node:assert/strict';
import {createTimelineCache, chronosContext} from '../src/core/chronos.js';
const day=new Date(2026,11,18,13,0,0);
let calls=0,cancelled=false;
const blocks=(_group,d)=>{calls++;return d===5?[{b:13,e:14,s:'A',k:'л',r:['302']}]:[];};
const cache=createTimelineCache({blocks,isCancelled:()=>cancelled,maxEntries:48});
const context=(now,group=1)=>chronosContext({now,group,getTimeline:cache.get});
const first=context(day);assert.equal(first.seconds,3000);
const initial=calls;
for(let i=1;i<60;i++){const next=context(new Date(+day+i*1000));assert.equal(next.seconds,3000-i);assert.equal(next.mode,'live');}
assert.equal(calls,initial,'59 ticks must reuse day timelines');
assert.equal(context(new Date(2026,11,18,13,50)).mode,'break');
context(day,2);assert.ok(calls>initial,'group-specific cache');
cancelled=true;cache.invalidate();assert.equal(context(day).current,null,'exceptions must invalidate timelines');
for(let i=0;i<100;i++){const d=new Date(day);d.setDate(d.getDate()+i);cache.get(d,1);}
assert.ok(cache.size<=48,'bounded cache');
cache.invalidate();assert.equal(cache.size,0);
console.log('Performance: 59 repeated countdown ticks reuse timeline, exact seconds, group separation, cancellation invalidation, bounded cache OK');
