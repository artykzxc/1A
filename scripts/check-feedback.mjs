import assert from 'node:assert/strict';
import { createFeedback } from '../src/engines/feedback.js';
const calls=[]; let hidden=false;
const f=createFeedback({visual:()=>calls.push('visual'),light:()=>calls.push('light'),audio:()=>calls.push('audio'),haptic:()=>calls.push('haptic'),hidden:()=>hidden});
f('lesson-start',{}); assert.deepEqual(calls.splice(0),['visual','light','audio','haptic']);
f('group',{}); assert.deepEqual(calls.splice(0),['visual']);
f('restore',{}); assert.deepEqual(calls.splice(0),['visual','light','audio']);
hidden=true; f('day-end',{}); assert.deepEqual(calls,[]);
hidden=false; f(null,{}); assert.deepEqual(calls,[]);
for(const event of ['session-start','session-next','session-last','day-ready']){
 f(event,{});assert.deepEqual(calls.splice(0),['visual']);
}
const record=createFeedback({hidden:()=>false,visual:(event,node)=>calls.push([event,node]),audio:id=>calls.push(id),haptic:t=>calls.push(t)});
for(const [name,ms] of [['save',8],['done',12],['undo',8],['attach',6]]){
 record(name,'target');assert.deepEqual(calls.splice(0),[[name,'target'],name,ms]);
}
console.log('[ OK ] Feedback routing');
