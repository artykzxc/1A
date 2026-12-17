import { curTheme, fxOff, lowFX, onMotionChange } from './performance.js';

// One decorative canvas, independent of schedule rendering and touch FX.
const profiles = {
 almighty: {colors:['36,107,254','0,191,255','255,121,31'], count:22, speed:19, kind:'spark'},
 requiem: {colors:['56,189,248','255,20,147','7,89,133'], count:18, speed:8, kind:'dust'},
 transcendence: {colors:['134,84,217','0,229,176','245,196,81'], count:20, speed:11, kind:'orb'}
};
const canvas = document.createElement('canvas');
canvas.className = 'atmosphere-canvas';
canvas.setAttribute('aria-hidden','true');
const ctx = canvas.getContext('2d');
if (ctx) {
 document.body.prepend(canvas);
 const root = document.documentElement;
 let frame = 0, last = 0, w = 0, h = 0, theme = '', particles = [];
 let weak = lowFX();
 let interval = weak ? 1000/24 : 1000/30;
 function seed(p, initial = false) {
  return {x:Math.random()*w,y:initial?Math.random()*h:h+12,
   color:p.colors[Math.floor(Math.random()*p.colors.length)],r:0.7+Math.random()*2.2,phase:Math.random()*Math.PI*2,
   speed:p.speed*(0.5+Math.random()),alpha:0.16+Math.random()*0.36};
 }
 function resize() {
  const nw = Math.max(1,canvas.clientWidth), nh = Math.max(1,canvas.clientHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, weak ? 1 : 1.5, Math.sqrt(1500000/(nw*nh)));
  w=nw; h=nh; canvas.width=Math.max(1,Math.round(w*dpr)); canvas.height=Math.max(1,Math.round(h*dpr));
  ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  const p=profiles[theme] || profiles.almighty;
  particles=Array.from({length:weak?Math.ceil(p.count/2):p.count},()=>seed(p,true));
 }
 function stop() {
  if(frame) cancelAnimationFrame(frame);
  frame=0; last=0; ctx.clearRect(0,0,w,h);
  canvas.hidden=true; root.removeAttribute('data-atmosphere');
 }
 function tick(now) {
  frame=0;
  if(fxOff()) {stop();return;}
  if(!last || now-last>=interval-1) {
   const dt=last?Math.min((now-last)/1000,0.08):0;
   last=now; ctx.clearRect(0,0,w,h);
   const p=profiles[theme] || profiles.almighty;
   for(let i=0;i<particles.length;i++) {
    const a=particles[i]; a.phase+=dt*0.7; a.y-=a.speed*dt;
    a.x+=Math.sin(a.phase)*dt*(p.kind==='dust'?7:12);
    if(a.y < -12 || a.x < -15 || a.x>w+15) {particles[i]=seed(p);continue;}
    const fade=Math.min(1,Math.max(0,a.y/35),Math.max(0,(h+12-a.y)/35));
    ctx.globalAlpha=a.alpha*fade*(0.8+0.2*Math.sin(a.phase));
    ctx.fillStyle=ctx.strokeStyle=`rgb(${a.color})`;
    ctx.beginPath();
    if(p.kind==='spark') {ctx.lineWidth=1;ctx.moveTo(a.x,a.y);ctx.lineTo(a.x-2,a.y+a.r*3);ctx.stroke();}
    else if(p.kind==='orb') {ctx.arc(a.x,a.y,a.r*2,0,Math.PI*2);ctx.lineWidth=0.7;ctx.stroke();}
    else {ctx.arc(a.x,a.y,a.r*0.65,0,Math.PI*2);ctx.fill();}
   }
   ctx.globalAlpha=1;
  }
  frame=requestAnimationFrame(tick);
 }
 function sync() {
  if(fxOff()) {stop();return;}
  const next=curTheme(); canvas.hidden=false; root.setAttribute('data-atmosphere','');
  const changed=weak!==lowFX(); weak=lowFX(); interval=weak?1000/24:1000/30;
  if(next!==theme || !frame || changed) {theme=next;resize();}
  if(!frame) {last=0;frame=requestAnimationFrame(tick);}
 }
 window.addEventListener('resize',()=>{if(frame)resize();},{passive:true});
 window.addEventListener('pagehide',stop);
 window.addEventListener('pageshow',sync);
 onMotionChange(sync);
}
