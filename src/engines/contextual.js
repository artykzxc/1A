import { motionOff } from './performance.js';
import { ring, ripple } from './effects.js';
import {clockMotion} from './motion.js';

import { classifyTransition } from './context-state.js';

let previous = null;
export function resetContext() { previous = null; }
document.addEventListener('visibilitychange', resetContext);
window.addEventListener('pageshow', resetContext);
export function contextualFeedback(event, target) {
    if (motionOff() || !target) return;
    const r = target.getBoundingClientRect();
    if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return;
    const panel=target.closest('#smart-panel');
    if(panel)return clockMotion(panel,event);
    const x = Math.max(0, Math.min(innerWidth, r.left + r.width / 2));
    const y = Math.max(0, Math.min(innerHeight, r.top + r.height / 2));
    if(event==='group')ripple(x,y);
    else ring(x,y);
}
export function observeContext(current) {
    const event = classifyTransition(previous, current);
    previous = current;
    return event;
}
