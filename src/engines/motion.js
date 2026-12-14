import { gsap } from 'gsap';
import { motionOff, curTheme, onMotionChange } from './performance.js';
const profiles = {
 almighty:{duration:.22,stagger:.022,distance:18,ease:'power3.out',press:.94},
 transcendence:{duration:.40,stagger:.038,distance:16,ease:'sine.out',press:.96},
 requiem:{duration:.28,stagger:.025,distance:10,ease:'back.out(1.15)',press:.97}
};
const profile=()=>profiles[curTheme()] || profiles.transcendence;
const active=new Map();
let frame=0;
function stop(key){const ctx=active.get(key);if(ctx){ctx.revert();active.delete(key);}}
function run(key,build){
 stop(key); if(motionOff())return;
 const ctx=gsap.context(()=>{});active.set(key,ctx);
 ctx.add(()=>{const tl=gsap.timeline({onComplete:()=>{if(active.get(key)===ctx)stop(key);}});build(tl);});
}
onMotionChange(()=>{cancelAnimationFrame(frame);for(const key of [...active.keys()])stop(key);});
export function slideCards(mode,dir){
 if(motionOff())return;cancelAnimationFrame(frame);
 frame=requestAnimationFrame(()=>{
 const cards=[...document.querySelectorAll('#list .card')].filter(c=>{const r=c.getBoundingClientRect();return r.bottom>0 && r.top<innerHeight+120;});if(!cards.length)return;
 const p=profile();
 cards.forEach(card=>card.classList.add('motion-managed'));
 run('cards',tl=>{
 cards.forEach((card,i)=>{
 const from={x:mode==='day'?(dir==='prev'?-1:1)*p.distance:0,y:mode==='group'||curTheme()==='transcendence'?p.distance/2:0,scale:mode==='filter'?.98:1,opacity:0};
 tl.fromTo(card,from,{x:0,y:0,scale:1,opacity:parseFloat(getComputedStyle(card).opacity)||1,duration:p.duration,ease:p.ease,immediateRender:false},Math.min(i*p.stagger,.12));
 });
 });
 });
}
export function popPressed(sel){
 requestAnimationFrame(()=>{const b=document.querySelector(sel+' button[aria-pressed="true"]');if(!b||motionOff())return;const p=profile();run(sel,tl=>tl.fromTo(b,{scale:p.press},{scale:1,duration:p.duration,ease:p.ease}));});
}
export function titleFx(){const h=document.querySelector('h1');if(!h||motionOff())return;const p=profile();run('title',tl=>tl.fromTo(h,{y:3,opacity:.75},{y:0,opacity:1,duration:p.duration,ease:p.ease}));}
