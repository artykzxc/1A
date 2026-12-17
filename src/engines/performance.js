import { storage } from '../core/storage.js';
import { motionDisabled } from '../core/motion-policy.js';
const root = document.documentElement;
const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const listeners = new Set();
export function curTheme(){return root.dataset.theme || 'almighty';}
export function motionOff(){return motionDisabled({hidden:document.hidden,lite:root.hasAttribute('data-lite'),reduced:query?.matches,quality:quality()});}
const modes = ['auto','lite','balanced','cinematic'];
export function constrainedDevice(){return (navigator.hardwareConcurrency || 4)<=4 || (navigator.deviceMemory || 8)<=4;}
export function quality(){return root.dataset.fxQuality || 'auto';}
export function fxOff(){return motionOff() || quality()==='lite';}
export function lowFX(){return constrainedDevice() || quality()==='balanced';}
export function particleBudget(){return fxOff()?0:lowFX()?12:quality()==='cinematic'?30:24;}
const select=document.getElementById('fx-quality');
const saved=storage.getItem('pi-fx-quality');
root.dataset.fxQuality=modes.includes(saved)?saved:'auto';
export function setQuality(value){
 if(!modes.includes(value)) return false;
 root.dataset.fxQuality=value;
 if(select) select.value=value;
 storage.setItem('pi-fx-quality',value);
 return true;
}
if(select){select.value=quality();select.addEventListener('change',()=>setQuality(select.value));}
export function onMotionChange(fn){listeners.add(fn);fn();return ()=>listeners.delete(fn);}
function sync(){
 root.toggleAttribute('data-paused',document.hidden);
 if(motionOff()) document.getElementById('theme-veil')?.remove();
 for(const fn of listeners) fn();
}
document.addEventListener('visibilitychange',sync);
if(query?.addEventListener) query.addEventListener('change',sync); else query?.addListener?.(sync);
new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-lite','data-theme','data-fx-quality']});
sync();
