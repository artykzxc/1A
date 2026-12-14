const root = document.documentElement;
const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const listeners = new Set();
export function curTheme(){return root.dataset.theme || 'almighty';}
export function motionOff(){return document.hidden || root.hasAttribute('data-lite') || !!query?.matches;}
export function particleBudget(){return (navigator.hardwareConcurrency || 4) <= 4 ? 12 : 24;}
export function onMotionChange(fn){listeners.add(fn);fn();return ()=>listeners.delete(fn);}
function sync(){
 root.toggleAttribute('data-paused',document.hidden);
 if(motionOff()) document.getElementById('theme-veil')?.remove();
 for(const fn of listeners) fn();
}
document.addEventListener('visibilitychange',sync);
if(query?.addEventListener) query.addEventListener('change',sync); else query?.addListener?.(sync);
new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-lite','data-theme']});
sync();
