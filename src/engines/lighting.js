import { curTheme, fxOff, onEnvironmentChange, lowFX } from './performance.js';
import { atmosphereProfile } from '../core/atmosphere-profile.js';

const light = document.createElement('div');
light.className = 'cinematic-light';
light.setAttribute('aria-hidden', 'true');
document.body.prepend(light);
let animation, last = -Infinity, theme;
function clear() { animation?.cancel(); animation = undefined; }
function pulse(x, y) {
 if (fxOff() || !light.animate) return;
 const now = performance.now();
 if (now - last < 320) return;
 last = now;
 clear();
 const p = atmosphereProfile(curTheme());
 light.style.setProperty('--light-x', `${x}%`);
 light.style.setProperty('--light-y', `${y}%`);
 animation = light.animate([{opacity:0},{opacity:p.pulse * (lowFX() ? .6 : 1),offset:.35},{opacity:0}], {duration:p.duration,easing:'ease-in-out'});
 const current=animation;
 current.onfinish=current.oncancel=()=>{if(animation===current)animation=undefined;};
}
onEnvironmentChange(() => {
 const next = curTheme();
 clear();
 light.hidden = fxOff();
 if (theme && theme !== next) { last = -Infinity; pulse(70,25); }
 theme = next;
});
export function lightTarget(control) {
 if (!control || fxOff()) return;
 const r = control.getBoundingClientRect();
 if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return;
 pulse(Math.max(0,Math.min(100,(r.left+r.width/2)/Math.max(1,innerWidth)*100)),Math.max(0,Math.min(100,(r.top+r.height/2)/Math.max(1,innerHeight)*100)));
}
document.addEventListener('click', event => {
 if (!(event.target instanceof Element)) return;
 const control=event.target.closest('button:not(:disabled), summary');
 if(!control?.closest('#smart-open, #smart-capture, .aw-primary, .sw-action'))return;
 lightTarget(control);
});
window.addEventListener('pagehide', clear);
