import { motionOff, curTheme, onMotionChange, lowFX } from './performance.js';
import { motionProfile } from '../core/motion-policy.js';

// List motion is owned by one native animation, started in the same render task.
// No per-card timelines, delayed fromTo, or inline styles to revert on completion.
let intent=null;
let animation=null;
export function cancelCardMotion(){
    intent=null;
    const previous=animation;
    animation=null;
    previous?.cancel();
}
export function slideCards(mode,dir){
    cancelCardMotion();
    if(!motionOff())intent={mode,dir};
}
export function playCards(){
    const next=intent;
    intent=null;
    const list=document.getElementById('list');
    if(!next||motionOff()||!list?.animate||document.documentElement.dataset.screen!=='schedule')return;
    const p=motionProfile(curTheme(),lowFX());
    const distance=Math.min(p.distance,8);
    // Use the independent CSS translate property so a touch gesture's transform
    // never competes with the transition. No opacity dip below 94%.
    const start=next.mode==='day'?`${next.dir==='prev'?-distance:distance}px 0`:`0 ${Math.min(distance,4)}px`;
    const a=list.animate([{translate:start,opacity:.94},{translate:'0 0',opacity:1}],{
        duration:Math.round(p.duration*1000),easing:'cubic-bezier(.22,.61,.36,1)',fill:'none'
    });
    animation=a;
    a.onfinish=a.oncancel=()=>{if(animation===a)animation=null;};
}
onMotionChange(cancelCardMotion);
document.addEventListener('1a:screenchange',cancelCardMotion);
