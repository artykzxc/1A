import { curTheme, fxOff, onMotionChange, lowFX } from './performance.js';

const light = document.createElement('div');
light.className = 'cinematic-light';
light.setAttribute('aria-hidden', 'true');
document.body.prepend(light);
const profiles = {
 almighty: { duration: 650, peak: .62 },
 requiem: { duration: 420, peak: .38 },
 transcendence: { duration: 850, peak: .55 }
};
let animation, last = -Infinity, theme;
function clear() { animation?.cancel(); animation = undefined; }
function pulse(x, y) {
 if (fxOff() || !light.animate) return;
 const now = performance.now();
 if (now - last < 180) return;
 last = now;
 clear();
 const p = profiles[curTheme()] || profiles.almighty;
 light.style.setProperty('--light-x', `${x}%`);
 light.style.setProperty('--light-y', `${y}%`);
 animation = light.animate([{opacity:.12},{opacity:p.peak * (lowFX() ? .65 : 1),offset:.3},{opacity:.12}], {duration:p.duration,easing:'ease-in-out'});
}
onMotionChange(() => {
 const next = curTheme();
 clear();
 light.hidden = fxOff();
 if (theme && theme !== next) { last = -Infinity; pulse(70,25); }
 theme = next;
});
export function lightTarget(control) {
 if (!control) return;
 const r = control.getBoundingClientRect();
 if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return;
 pulse(Math.max(0,Math.min(100,(r.left+r.width/2)/Math.max(1,innerWidth)*100)),Math.max(0,Math.min(100,(r.top+r.height/2)/Math.max(1,innerHeight)*100)));
}
document.addEventListener('click', event => {
 if (!(event.target instanceof Element)) return;
 lightTarget(event.target.closest('button:not(:disabled), summary'));
});
window.addEventListener('pagehide', clear);
