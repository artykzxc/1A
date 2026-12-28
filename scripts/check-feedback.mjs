import assert from 'node:assert/strict';
import { createFeedback,createHaptics } from '../src/engines/feedback.js';
const calls=[]; let hidden=false;
const f=createFeedback({visual:()=>calls.push('visual'),light:()=>calls.push('light'),audio:()=>calls.push('audio'),haptic:()=>calls.push('haptic'),hidden:()=>hidden});
f('lesson-start',{}); assert.deepEqual(calls.splice(0),['visual','light','audio','haptic']);
f('group',{}); assert.deepEqual(calls.splice(0),['visual','audio','haptic']);
f('restore',{}); assert.deepEqual(calls.splice(0),['visual','light','audio']);
hidden=true; f('day-end',{}); assert.deepEqual(calls,[]);
hidden=false; f(null,{}); assert.deepEqual(calls,[]);
for(const event of ['session-start','session-next','session-last','day-ready']){
 f(event,{});assert.deepEqual(calls.splice(0),['visual']);
}
const record=createFeedback({hidden:()=>false,visual:(event,node)=>calls.push([event,node]),audio:id=>calls.push(id),haptic:t=>calls.push(t)});
for(const name of ['save','done','undo','attach','error','day','group','filter','touch']){
 record(name,'target');assert.deepEqual(calls.splice(0),[[name,'target'],name,name]);
}
globalThis.document={hidden:false};
const device={vibrate:pattern=>{calls.push(pattern);return true;}};
Object.defineProperty(globalThis,'navigator',{value:device,configurable:true});
let enabled=true;
const h=createHaptics(()=>enabled);
for(const name of ['day','filter','save','touch','save','done','undo','error'])h.pulse(name);
assert.deepEqual(calls.splice(0),[5,[7,24,11],12,8,[16,38,16]]);
h.cancel();assert.deepEqual(calls.splice(0),[0]);
enabled=false;assert.equal(h.pulse('save'),false);
enabled=true;document.hidden=true;assert.equal(h.pulse('day'),false);
document.hidden=false;assert.equal(h.pulse('session-start'),false);
device.vibrate=()=>false;assert.equal(h.pulse('save'),false);
device.vibrate=()=>{throw Error('permission')};assert.equal(h.pulse('save'),false);
delete device.vibrate;assert.equal(h.pulse('done'),false);
assert.deepEqual(calls,[]);
console.log('[ OK ] Semantic feedback, independent haptics, pattern admission, hidden and unsupported devices');
