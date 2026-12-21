import {curTheme,fxOff,lowFX,quality,onMotionChange} from './performance.js';
import {atmosphereProfile,atmosphereBudget,canvasSize} from '../core/atmosphere-profile.js';

// One bounded decorative canvas. The static CSS background is always available.
const canvas=document.createElement('canvas');
canvas.className='atmosphere-canvas';canvas.hidden=true;
canvas.setAttribute('aria-hidden','true');
const ctx=canvas.getContext('2d');
if(ctx){
 document.body.prepend(canvas);
 const root=document.documentElement;
 let frame=0,last=null,w=0,h=0,theme='',signature='',particles=[],profile,budget,active=false,suspended=false;
 function seed(initial=false){
  return {x:Math.random()*w,y:initial?Math.random()*h:h+10,color:`rgb(${profile.colors[Math.floor(Math.random()*profile.colors.length)]})`,r:.8+Math.random()*1.6,phase:Math.random()*Math.PI*2,speed:profile.speed*(.6+Math.random()*.8),alpha:.14+Math.random()*.20};
 }
 function resize(){
  w=Math.max(1,canvas.clientWidth);h=Math.max(1,canvas.clientHeight);
  const size=canvasSize(w,h,window.devicePixelRatio||1,budget);
  canvas.width=size.width;canvas.height=size.height;
  ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  particles=Array.from({length:budget.count},()=>seed(true));last=null;
 }
 function stop(){
  active=false;if(frame)cancelAnimationFrame(frame);frame=0;last=null;
  canvas.hidden=true;root.removeAttribute('data-atmosphere');
 }
 function tick(now){
  frame=0;if(!active||suspended||fxOff()){stop();return;}
  if(last===null||now-last>=1000/budget.fps-1){
   const dt=last===null?0:Math.min((now-last)/1000,.08);last=now;
   ctx.clearRect(0,0,w,h);
   for(let i=0;i<particles.length;i++){
    const a=particles[i];a.phase+=dt*.5;a.y-=a.speed*dt;a.x+=Math.sin(a.phase)*dt*6;
    if(a.y<-10||a.x<-10||a.x>w+10){particles[i]=seed();continue;}
    const fade=Math.min(1,Math.max(0,a.y/32),Math.max(0,(h+10-a.y)/32));
    ctx.globalAlpha=a.alpha*fade;ctx.fillStyle=ctx.strokeStyle=a.color;ctx.beginPath();
    if(profile.kind==='spark'){ctx.lineWidth=1;ctx.moveTo(a.x,a.y);ctx.lineTo(a.x-1,a.y+a.r*2.4);ctx.stroke();}
    else if(profile.kind==='orb'){ctx.lineWidth=.8;ctx.arc(a.x,a.y,a.r*1.5,0,Math.PI*2);ctx.stroke();}
    else{ctx.arc(a.x,a.y,a.r*.8,0,Math.PI*2);ctx.fill();}
   }
   ctx.globalAlpha=1;
  }
  frame=requestAnimationFrame(tick);
 }
 function sync(){
  if(suspended||fxOff()||document.querySelector('dialog[open]')){stop();return;}
  const next=curTheme(),nextBudget=atmosphereBudget({theme:next,low:lowFX(),quality:quality()});
  const nextSignature=JSON.stringify([next,nextBudget]);
  canvas.hidden=false;root.setAttribute('data-atmosphere','');
  if(!active||signature!==nextSignature){theme=next;signature=nextSignature;profile=atmosphereProfile(theme);budget=nextBudget;resize();}
  active=true;if(!frame)frame=requestAnimationFrame(tick);
 }
 window.addEventListener('resize',()=>{if(active)resize();},{passive:true});
 window.addEventListener('pagehide',()=>{suspended=true;stop();});
 window.addEventListener('pageshow',()=>{suspended=false;sync();});
 // Stop the entire frame loop under a sheet, including nested readers and
 // pickers. Resume only once the last modal has given the screen back.
 document.addEventListener('toggle',event=>{if(event.target.matches?.('dialog'))sync();},true);
 document.addEventListener('close',event=>{if(event.target.matches?.('dialog'))sync();},true);
 onMotionChange(sync);
}
