import assert from 'node:assert/strict';
import {soundNotes,sonicProfile,soundAllowed} from '../src/core/sonic-profile.js';
import {createAudioEngine} from '../src/engines/audio.js';
const events=['turn','attach','capture','room-change','route','day','group','filter','open','close','touch','accent','theme','save','done','undo','clear','notification','lesson-start','lesson-end','day-end','win','on','soft'];
for(const theme of ['almighty','requiem','transcendence','__proto__','unknown'])for(const event of events){
    const notes=soundNotes(event,theme);
    assert.ok(notes.length>=1&&notes.length<=3);
    assert.deepEqual(notes,soundNotes(event,theme));
    for(const n of notes){assert.ok(n.hz>200&&n.hz<1500&&n.gain>0&&n.gain<.16&&n.at+n.duration<.4);assert.ok(n.attack>0);}
}
assert.equal(new Set(['almighty','requiem','transcendence'].map(t=>sonicProfile(t).name)).size,3);
for(const e of ['focus','key','constructor','__proto__'])assert.deepEqual(soundNotes(e,'almighty'),[]);
assert.equal(soundAllowed(),true);
for(const options of [{hidden:true},{mode:'off'},{volume:0},{volume:NaN},{automatic:true}])assert.equal(soundAllowed(options),false);
assert.equal(soundAllowed({automatic:true,contextual:true}),true);
// Web Audio test doubles: inspect graph lifecycle, not audible quality.
class Param {value=1;setValueAtTime(v){this.value=v;} exponentialRampToValueAtTime(v){this.value=v;} setTargetAtTime(v){this.value=v;} cancelScheduledValues(){}}
class Node extends EventTarget {gain=new Param();frequency=new Param();connect(){}disconnect(){}start(){}stop(){} }
let ctx;
class AudioContext {constructor(){ctx=this;}state='running';currentTime=1;destination={};createGain(){return new Node();}createAnalyser(){return new Node();}createOscillator(){return new Node();}async suspend(){this.state='suspended';}async resume(){await Promise.resolve();this.state='running';}}
globalThis.document=Object.assign(new EventTarget(),{hidden:false,documentElement:{dataset:{theme:'almighty'}}});
globalThis.window=Object.assign(new EventTarget(),{AudioContext});
const saved=new Map([['pi-sound','on'],['pi-audio-volume','48']]);
const engine=createAudioEngine({getItem:k=>saved.get(k)??null});
assert.equal(engine.soundMode,'on');assert.equal(engine.audioVolume,48);assert.equal(engine.contextualEnabled,false);
assert.equal(engine.contextualAudio('lesson-start'),false);assert.equal(engine.contextualAudio('room-change'),false);assert.equal(ctx,undefined);
assert.equal(engine.sfx('save',null,true),true);assert.equal(engine.activeVoices,1);
for(let i=0;i<12;i++)assert.equal(engine.sfx('route',null,true),true);
assert.ok(engine.activeVoices<=4);engine.soundMode='off';assert.equal(engine.activeVoices,0);assert.equal(engine.sfx('route'),false);
engine.soundMode='soft';assert.equal(engine.sfx('route',null,true),true);engine.audioVolume=0;assert.equal(engine.activeVoices,0);engine.audioVolume=50;
ctx.state='suspended';assert.equal(await engine.previewSound('route'),true);assert.equal(ctx.state,'running');assert.equal(engine.activeVoices,1);
engine.stopAudio();ctx.state='suspended';const pending=engine.previewSound('save');engine.soundMode='off';assert.equal(await pending,false);assert.equal(engine.activeVoices,0);
engine.soundMode='on';ctx.state='suspended';const first=engine.previewSound('route'), second=engine.previewSound('save');assert.equal(await first,false);assert.equal(await second,true);
engine.stopAudio();await new Promise(resolve=>setTimeout(resolve,100));ctx.state='suspended';engine.contextualEnabled=true;assert.equal(engine.contextualAudio('lesson-start'),true);await new Promise(resolve=>setTimeout(resolve,10));assert.equal(engine.activeVoices,1);
engine.stopAudio();ctx.state='suspended';const resume=ctx.resume.bind(ctx);ctx.resume=()=>new Promise(()=>{});assert.equal(await engine.previewSound('route'),false);assert.equal(engine.activeVoices,0);ctx.resume=resume;
assert.equal(await engine.previewSound('route'),true);
engine.contextualEnabled=true;document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));assert.equal(engine.activeVoices,0);assert.equal(engine.sfx('save',null,true),false);assert.equal(engine.contextualAudio('lesson-start'),false);
window.dispatchEvent(new Event('pagehide'));
console.log('Sonic: deterministic bounded earcons, theme profiles, silent typing, opt-in context, mute, voice budget, asynchronous resume, cancellation, autoplay timeout and lifecycle OK');
