import {onEnvironmentChange,reportTransition} from './performance.js';
import {academicSky,atmosphereProfile,atmosphereBudget,canvasSize} from '../core/atmosphere-profile.js';
import {frameSampleSize} from '../core/immersion.js';
import landscapes from '../ui/landscapes.svg?raw';

const root=document.documentElement;
// One local SVG definition bank for the live panel, cover and three previews.
document.getElementById('app-shell').insertAdjacentHTML('afterbegin',landscapes);
const canvas=document.createElement('canvas');
canvas.className='atmosphere-canvas';
canvas.setAttribute('aria-hidden','true');
canvas.hidden=true;
const ctx=canvas.getContext('2d');
let env,budget,profile,width,height,frame=0,started,lastPaint,lastFrame;
let duration=0,drift=0;
const timings=[];

// Stable, normalised positions survive rotation, changes of density and
// keyboard resizes. A new tier reveals more of the same field.
const fraction=n=>n-Math.floor(n);
const field=Array.from({length:20},(_,i)=>({
    x:fraction(.618034*i+.24),y:fraction(.414214*i+.034),
    depth:.35+.65*fraction(.75488*i+.3),phase:2*Math.PI*fraction(.317*i)
}));

function paint(){
    ctx.clearRect(0,0,width,height);
    for(let i=0;i<budget.count;i++){
        const {x,y,depth,phase}=field[i];
        const t=drift*(depth+.25);
        const cx=x*width+Math.sin(phase+t*.7)*6;
        const cy=fraction(y-t*profile.speed/height)*height;
        const r=depth*2;
        const intensity=(.15+.26*depth)*Math.min(1,cy/22,(height-cy)/22);
        ctx.fillStyle=ctx.strokeStyle='rgb('+profile.colors[i%3]+')';
        ctx.globalAlpha=intensity;
        ctx.beginPath();
        if(profile.kind==='spark'){
            ctx.moveTo(cx,cy-r*2.3);ctx.lineTo(cx+r*.64,cy);
            ctx.lineTo(cx,cy+r*2.3);ctx.lineTo(cx-r*.64,cy);
        }else if(profile.kind==='dust'){
            ctx.ellipse(cx,cy,r*.73,r*1.5,phase+t*.45,0,Math.PI*2);
        }else{
            ctx.arc(cx,cy,r*3,0,Math.PI*2);
            ctx.globalAlpha=intensity*.19;ctx.fill();
            ctx.globalAlpha=intensity*1.45;ctx.beginPath();
            ctx.arc(cx,cy,r*.72,0,Math.PI*2);
        }
        ctx.fill();
    }
    ctx.globalAlpha=1;
}
function resize(force=false){
    if(!env.decorative||!ctx)return;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const size=canvasSize(w,h,devicePixelRatio,budget);
    if(!w||!h)return;
    if(w!==width||h!==height||canvas.width!==size.width||canvas.height!==size.height){
        width=w;height=h;
        canvas.width=size.width;canvas.height=size.height;
        ctx.setTransform(size.width/w,0,0,size.height/h,0,0);
        force=true;
    }
    if(force)paint();
}

function stop(){
    if(frame)cancelAnimationFrame(frame);
    frame=0;
    timings.length=0;
    started=lastFrame=lastPaint=undefined;
}
function tick(now){
    frame=0;
    if(document.hidden||env.paused||env.focus)return;
    if(started===undefined)started=lastPaint=now;
    const progress=Math.min(1,(now-started)/duration);
    if(env.decorative&&height&&now-lastPaint>=1000/budget.fps-1){
        drift+=Math.min(.08,(now-lastPaint)/1000)*(1-progress*progress);
        lastPaint=now;
        paint();
    }
    // Only take the first few frame intervals of an actual transition.
    // With a fallback to static scenery we can still sample a route change.
    if(lastFrame!==undefined&&timings.length<frameSampleSize){
        timings.push(now-lastFrame);
        if(timings.length===frameSampleSize||progress===1){
            reportTransition(timings,now);
            if(started===undefined)return; // A tier change retired this transition.
        }
    }
    lastFrame=now;
    if(progress<1&&(env.decorative||timings.length<frameSampleSize))frame=requestAnimationFrame(tick);
}
function move(ms){
    if(!ctx||(!env.decorative&&!env.probe))return;
    stop();
    duration=env.level==='immersive'?ms:ms*.7;
    frame=requestAnimationFrame(tick);
}

if(ctx){
    document.body.prepend(canvas);
    onEnvironmentChange((next,previous)=>{
        env=next;
        stop();
        root.toggleAttribute('data-atmosphere',next.decorative);
        canvas.hidden=!next.decorative;
        if(!next.decorative)return;
        const changed=profile!==atmosphereProfile(next.theme);
        profile=atmosphereProfile(next.theme);
        const lastCount=budget?.count;
        budget=atmosphereBudget({theme:next.theme,quality:next.preference,low:next.level==='balanced'});
        resize(changed||lastCount!==budget.count);
        // Resuming after focus or page suspension never replays an entrance.
        if(changed&&!previous?.focus&&!previous?.paused)move(1550);
    });
    window.addEventListener('resize',()=>resize(),{passive:true});
    document.addEventListener('1a:screenchange',({detail})=>{
        if(detail.previous)move(1000);
    });
}

// Called by the existing live Chronos pipeline. No timer or feedback dispatch.
export function setAcademicEnvironment(context){
    const next=academicSky(context);
    const previous=root.dataset.sky;
    if(previous===next)return;
    root.dataset.sky=next;
    if(previous&&env?.decorative&&root.dataset.screen==='schedule')move(1800);
}
