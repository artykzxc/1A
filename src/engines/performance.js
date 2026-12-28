import {storage} from '../core/storage.js';
import {motionDisabled} from '../core/motion-policy.js';
import {clearThemeVeil} from './theme.js';
import {qualityModes,immersionLevel,createFrameGuard} from '../core/immersion.js';

const root=document.documentElement;
const query=window.matchMedia?.('(prefers-reduced-motion: reduce)');
const listeners=new Set(),environmentListeners=new Set();
const guard=createFrameGuard();
const select=document.getElementById('fx-quality');
const hint=document.getElementById('fx-description');
const saved=storage.getItem('pi-fx-quality');
root.dataset.fxQuality=qualityModes.includes(saved)?saved:'auto';
let suspended=false,environment;

export function curTheme(){return root.dataset.theme||'almighty';}
export function quality(){return root.dataset.fxQuality||'auto';}
export function constrainedDevice(){return (navigator.hardwareConcurrency||4)<=4||(navigator.deviceMemory||8)<=4;}
export function motionOff(){
    return motionDisabled({hidden:suspended||document.hidden,lite:root.hasAttribute('data-lite'),reduced:query?.matches,quality:quality()});
}
export function fxOff(){return !environment.decorative||motionOff();}
export function focusActive(){return environment.focus;}
export function lowFX(){return environment.level!=='immersive';}
export function particleBudget(){return fxOff()?0:lowFX()?12:quality()==='cinematic'?30:24;}
export function setQuality(value){
    if(!qualityModes.includes(value))return false;
    root.dataset.fxQuality=value;
    if(select)select.value=value;
    storage.setItem('pi-fx-quality',value);
    return true;
}
if(select){
    select.value=quality();
    select.addEventListener('change',()=>setQuality(select.value));
}

export function onMotionChange(fn){listeners.add(fn);fn();return ()=>listeners.delete(fn);}
// A sheet, a slow transition or a keyboard must not reset Motion's active
// gestures, change stored preferences or interrupt the Sonic mixer.
export function onEnvironmentChange(fn){
    environmentListeners.add(fn);
    fn(environment);
    return ()=>environmentListeners.delete(fn);
}

const descriptions={
    minimal:'Минимум · без движения и фоновых эффектов.',
    essential:'Основное · статичный пейзаж и переходы интерфейса.',
    balanced:'Баланс · мягкий свет и немного частиц.',
    immersive:'Погружение · объёмный свет и детальные пейзажи.'
};
function inFocus(){
    const el=document.activeElement;
    if(root.dataset.screen==='tasks'&&document.querySelector('.ad-photo-grid'))return true;
    return !!(document.fullscreenElement||document.querySelector('dialog[open]')||el?.isContentEditable||
        el?.matches('textarea, input:is([type=text],[type=search],[type=number],[type=email],[type=url],[type=tel],[type=password],:not([type]))'));
}
function refresh(){
    const paused=document.hidden||suspended;
    const focus=inFocus();
    const theme=curTheme();
    const preference=quality();
    const options={quality:preference,off:motionOff(),compact:innerWidth<360||innerHeight<620,constrained:constrainedDevice()};
    const wanted=immersionLevel(options);
    const level=immersionLevel({...options,ceiling:guard.ceiling});
    if(hint&&!paused){
        const text=root.hasAttribute('data-lite')?'Экономия энергии · движение и фоновые эффекты отключены.':
            query?.matches?'В системе включено уменьшение движения.':
            wanted!==level?'Для плавности временно снижена детализация. '+descriptions[level]:descriptions[level];
        if(hint.textContent!==text)hint.textContent=text;
    }
    const last=environment;
    if(last&&last.theme===theme&&last.level===level&&last.focus===focus&&last.paused===paused&&last.preference===preference)return;
    const decorative=!focus&&(level==='immersive'||level==='balanced');
    const probe=!focus&&level==='essential'&&wanted!==level;
    environment={theme,level,focus,paused,preference,decorative,probe};
    root.dataset.immersion=level;
    root.dataset.presence=focus?'focus':'ambient';
    if(!decorative||level!=='immersive')clearThemeVeil();
    for(const fn of environmentListeners)fn(environment,last);
}
export function reportTransition(deltas,now){
    if((environment.decorative||environment.probe)&&guard.sample(deltas,now))refresh();
}
function sync(){
    root.toggleAttribute('data-paused',document.hidden||suspended);
    refresh();
    for(const fn of listeners)fn();
}

document.addEventListener('visibilitychange',sync);
window.addEventListener('pagehide',()=>{suspended=true;sync();});
window.addEventListener('pageshow',()=>{if(suspended){suspended=false;sync();}});
if(query?.addEventListener)query.addEventListener('change',sync);else query?.addListener?.(sync);
new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-lite','data-theme','data-fx-quality']});

// Inspect the final focus/open state instead of counting opens and queued
// closes. Focus stays quiet across a reader, a picker and its parent editor.
let pending=false;
function settle(){
    if(pending)return;
    pending=true;
    queueMicrotask(()=>{pending=false;refresh();});
}
for(const type of ['toggle','close'])document.addEventListener(type,e=>{
    if(e.target.matches?.('dialog'))settle();
},true);
for(const type of ['focusin','focusout','fullscreenchange','1a:screenchange'])document.addEventListener(type,settle);
// Photos expand inside the task list without a dialog or a focus change
// on touch screens. Observe only the rows, not content or countdown ticks.
document.addEventListener('DOMContentLoaded',()=>{
    const rows=document.querySelector('.ad-list');
    if(rows)new MutationObserver(settle).observe(rows,{childList:true});
},{once:true});
window.addEventListener('resize',settle,{passive:true});
sync();
