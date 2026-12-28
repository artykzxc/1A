import assert from 'node:assert/strict';
import {soundNotes,sonicProfile,soundAllowed} from '../src/core/sonic-profile.js';
import {createAudioEngine} from '../src/engines/audio.js';
import {sonicCue,canPlay} from '../src/core/sonic-mix.js';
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
const save=sonicCue('save','almighty'),route=sonicCue('route','almighty');
assert(!canPlay(route,save,400,true));
assert(canPlay(save,route,0,true));
assert(canPlay(sonicCue('undo'),sonicCue('done'),1,true));
assert(!canPlay(sonicCue('day'),route,60,false));
assert(!canPlay(save,save,100,false));
assert(canPlay(save,save,200,false));
assert(!sonicCue('session-start')&&!sonicCue('constructor'));
for(const name of events){
    for(const theme of ['almighty','requiem','transcendence']){
        const cue=sonicCue(name,theme);
        assert(cue.rank>0&&cue.sample<.65&&cue.quiet>0&&cue.quiet<=1);
        assert(soundNotes(name,theme).every(n=>n.gain*cue.synth<.55));
    }
}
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
assert.ok(engine.activeVoices<=3);engine.soundMode='off';assert.equal(engine.activeVoices,0);assert.equal(engine.sfx('route'),false);
engine.soundMode='soft';assert.equal(engine.sfx('route',null,true),true);engine.audioVolume=0;assert.equal(engine.activeVoices,0);engine.audioVolume=50;
ctx.state='suspended';assert.equal(await engine.previewSound('route'),true);assert.equal(ctx.state,'running');assert.equal(engine.activeVoices,1);
engine.stopAudio();ctx.state='suspended';const pending=engine.previewSound('save');engine.soundMode='off';assert.equal(await pending,false);assert.equal(engine.activeVoices,0);
engine.soundMode='on';ctx.state='suspended';const first=engine.previewSound('route'), second=engine.previewSound('save');assert.equal(await first,false);assert.equal(await second,true);
engine.stopAudio();await new Promise(resolve=>setTimeout(resolve,100));ctx.state='suspended';engine.contextualEnabled=true;assert.equal(engine.contextualAudio('lesson-start'),true);await new Promise(resolve=>setTimeout(resolve,10));assert.equal(engine.activeVoices,1);
engine.stopAudio();ctx.state='suspended';const resume=ctx.resume.bind(ctx);ctx.resume=()=>new Promise(()=>{});assert.equal(await engine.previewSound('route'),false);assert.equal(engine.activeVoices,0);ctx.resume=resume;
assert.equal(await engine.previewSound('route'),true);
engine.stopAudio();
assert(engine.sfx('route'));
assert(!engine.sfx('route'));
assert(engine.sfx('save'));
assert(!engine.sfx('route'));
assert(!engine.sfx('save'));
assert(engine.sfx('done')&&engine.sfx('undo'));
assert.ok(engine.activeVoices<=3);
engine.stopAudio();
ctx.state='suspended';
let wake;
ctx.resume=()=>new Promise(ok=>{wake=()=>{ctx.state='running';ok();};});
assert(engine.sfx('save'));
assert(!engine.sfx('route'),'route must not steal a waiting confirmation');
wake();await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(engine.activeVoices,1);
engine.stopAudio();ctx.state='suspended';
const interrupted=engine.previewSound('done');
window.dispatchEvent(new Event('pagehide'));
wake();assert.equal(await interrupted,false);
assert.equal(engine.sfx('save'),false,'a late commit must not wake a parked page');
assert.equal(engine.buzz('save'),false);
window.dispatchEvent(new Event('pageshow'));
ctx.state='suspended';
const late=engine.previewSound('save');
assert.equal(await late,false);
wake();await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(engine.activeVoices,0,'late resume must not replay anything');
ctx.state='suspended';
const changed=engine.previewSound('route');
document.documentElement.dataset.theme='requiem';
wake();assert.equal(await changed,false);
ctx.resume=resume;
engine.contextualEnabled=true;document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));assert.equal(engine.activeVoices,0);assert.equal(engine.sfx('save',null,true),false);assert.equal(engine.contextualAudio('lesson-start'),false);
window.dispatchEvent(new Event('pagehide'));
console.log('Sonic: deterministic bounded earcons, theme profiles, silent typing, opt-in context, mute, voice budget, asynchronous resume, cancellation, autoplay timeout and lifecycle OK');
