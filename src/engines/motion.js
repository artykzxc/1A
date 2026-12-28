import {expansionFrom,motionProfile} from '../core/motion-policy.js';

// The DOM is bound once at boot. Model and storage consumers of the UI modules
// (including backup tools) can still import them without a browser.
let profile=null,light=false,intent=null,plane=null,drag=null;
const running=new Map();
function stop(node){
    const entry=running.get(node);
    if(!entry)return;
    entry.animation.cancel();
    entry.finish();
}
function reset(){
    intent=null;
    if(drag)releaseDrag(drag.node);
    for(const node of running.keys())stop(node);
}
function play(node,name,frames,duration,easing=profile?.ease,cleanup){
    stop(node);
    if(!profile||!node?.animate||!node.isConnected||document.hidden){
        cleanup?.();return;
    }
    // No fill, timers or inline end states. The DOM already has the final state.
    // A missing animation capability must not turn a committed save into a UI error.
    let animation;
    try{animation=node.animate(frames,{id:'1a-'+name,duration,easing});}
    catch{cleanup?.();return;}
    const finish=()=>{
        if(running.get(node)?.animation!==animation)return;
        running.delete(node);
        cleanup?.();
    };
    running.set(node,{animation,finish});
    animation.oncancel=animation.onfinish=finish;
}

export function initMotion({onMotionChange,curTheme,motionOff,lowFX}){
    onMotionChange(()=>{
        reset();
        light=lowFX();
        const p=motionProfile(curTheme(),light);
        profile=motionOff()?null:p;
        const style=document.documentElement.style;
        for(const key of ['micro','step','screen','sheet'])style.setProperty('--motion-'+key,p[key]+'ms');
        style.setProperty('--motion-ease',p.ease);
        style.setProperty('--motion-press',p.press);
    });
    window.addEventListener('pagehide',reset);
    document.addEventListener('1a:screenchange',({detail:{route,previous}})=>{
        reset();
        if(!profile||!previous||document.querySelector('dialog[open]'))return;
        const screen=document.getElementById('screen-'+route);
        const direction=screen.dataset.motionDirection==='back'?-1:1;
        const x=screen.dataset.restoredScroll==='true'?0:profile.distance*direction;
        play(screen,'route',arrival(x,0),profile.screen);
    });
    document.addEventListener('close',({target})=>{
        // close is queued. A second tap can already have reopened this dialog.
        if(!(target instanceof HTMLDialogElement)||target.open)return;
        if(plane?.owner===target)stop(plane.node);
        for(const node of running.keys())if(target.contains(node))stop(node);
    },true);
}

const arrival=(x,y,opacity=.94)=>[
    {translate:x+'px '+y+'px',opacity},{translate:'0 0',opacity:1}
];
export function cancelCardMotion(){
    intent=null;
    stop(document.getElementById('list'));
}
export function slideCards(mode,dir){
    cancelCardMotion();
    if(profile)intent={mode,dir};
}
export function playCards(){
    const next=intent;
    intent=null;
    if(!next||!profile||document.documentElement.dataset.screen!=='schedule')return;
    stop(document.getElementById('screen-schedule'));
    const x=next.mode==='day'?(next.dir==='prev'?-1:1)*profile.distance:0;
    play(document.getElementById('list'),'list',arrival(x,x?0:4),profile.screen);
}
// One finger can drag one surface. Independent translate leaves the photo's
// own pan/zoom transform intact. Never retain an offset across a preference change.
export function followDrag(node,dx,dy=0){
    if(!profile)return;
    if(drag&&drag.node!==node)releaseDrag(drag.node);
    stop(node);
    const x=22*Math.tanh(dx/104),y=38*Math.tanh(dy/132);
    drag={node,x,y};
    node.style.translate=x+'px '+y+'px';
}
export function releaseDrag(node,rebound=false){
    if(!drag||drag.node!==node)return;
    const {x,y}=drag;
    drag=null;
    node.style.removeProperty('translate');
    if(profile&&rebound)play(node,'rebound',arrival(x,y,1),profile.step);
}

// One transient, non-interactive surface lives UNDER the new native dialog.
// No screenshot, copy of the record, text scaling or extra read of a Blob.
// The real controls and the keyboard are available from the first frame.
export function openSurface(dialog,source){
    const anchor=source?.closest('.aw-photo-preview,.aw-doc-row,.ad-item,.st-course,.card,.ws-card,.cw-card')??source;
    const origin=anchor?.matches('.card')?anchor.children[1]:anchor;
    // Read the visible position before cancelling any in-flight parent translation.
    const rect=profile&&origin?.getBoundingClientRect();
    const host=source?.closest('dialog[open]')??document.body;
    reset();
    dialog.showModal();
    if(!profile||!dialog.animate)return;
    const dest=dialog.getBoundingClientRect();
    const start=expansionFrom(rect,dest,innerWidth,innerHeight);
    if(!start){
        play(dialog,'open',[{opacity:.95},{opacity:1}],profile.micro);
        return;
    }
    const node=document.createElement('div');
    node.className=light?'motion-plane motion-flat':'motion-plane';
    node.setAttribute('aria-hidden','true');
    const style=getComputedStyle(origin);
    const color=style.getPropertyValue('--kind-marker')||style.getPropertyValue('--course-ink');
    if(color)node.style.setProperty('--origin-ink',color);
    Object.assign(node.style,{left:dest.left+'px',top:dest.top+'px',width:dest.width+'px',height:dest.height+'px'});
    host.append(node);
    plane={node,owner:dialog};
    const {x,y,sx,sy}=start;
    play(node,'expand',[
        {transform:'translate('+x+'px,'+y+'px) scale('+sx+','+sy+')'},
        {transform:'translate(0,0) scale(1,1)'}
    ],profile.sheet*.74,profile.ease,()=>{node.remove();plane=null;});
    // Bring in the text only as its new background approaches full size.
    play(dialog,'open',[
        {opacity:0},{opacity:0,offset:.25,easing:'cubic-bezier(.3,0,.16,1)'},{opacity:1}
    ],profile.sheet*.72,'linear');
}

export function moveContent(node,direction=0){
    if(!profile||!node||node.hidden)return;
    stop(node.closest('.app-screen'));
    const dx=Math.sign(direction)*profile.distance;
    play(node,'content',arrival(dx,dx?0:4,.88),profile.step);
}

export function returnHighlight(node){
    if(!profile)return;
    play(node,'return',[
        {boxShadow:'inset 0 0 0 2px var(--accent-text)'},{boxShadow:'inset 0 0 0 2px transparent'}
    ],profile.sheet*1.6);
}

// Triggered by a change in academic context, never by the countdown ticks.
export function clockMotion(panel,event){
    if(!profile)return;
    const mode=panel.dataset.state;
    const distance=profile.distance;
    const end=mode==='finished';
    const pause=mode==='break'||mode==='window';
    const heading=panel.querySelector('.smart-heading');
    const direction=end?-1:1;
    play(heading,'chronos-'+mode,arrival(0,direction*distance,.68),profile.screen);
    if(light&&event!=='room-change')return;
    if(event==='room-change'){
        play(panel.querySelector('#smart-room'),'transfer',arrival(distance,0,.55),profile.sheet);
    }else if(mode==='live'){
        play(panel.querySelector('#smart-track'),'start',[
            {scale:'.84',opacity:.5},{scale:'1',opacity:1}
        ],profile.sheet);
    }else if(end||mode==='window'){
        play(panel.querySelector('.smart-sky'),'horizon',arrival(distance,0,.55),profile.sheet*1.5);
    }else if(pause||event.startsWith('session-')){
        play(panel.querySelector('.smart-clock'),'clock',arrival(-distance,0,.78),profile.sheet);
    }
}

export function recordMotion(event,target){
    if(!profile||!target||target.hidden)return;
    if(event==='attach'){
        play(target,'attach',[{scale:'.94'},{scale:'1.04',offset:.6},{scale:'1'}],profile.step);
    }else if(event==='error'){
        play(target,event,arrival(0,0,.6),profile.micro);
    }else if(event==='save'||event==='done'||event==='undo'){
        const x=event==='undo'?-profile.distance:0;
        play(target,event,arrival(x,x?0:profile.distance,.72),profile.step);
    }
}
