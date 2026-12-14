import { fxOff, curTheme } from './performance.js';
import { ring, burst, ripple } from './effects.js';

import { classifyTransition } from './context-state.js';

let previous = null;
export function resetContext() { previous = null; }
document.addEventListener('visibilitychange', resetContext);
window.addEventListener('pageshow', resetContext);
export function contextualFeedback(event, target) {
    if (fxOff() || !target) return;
    const r = target.getBoundingClientRect();
    if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return;
    const x = Math.max(0, Math.min(innerWidth, r.left + r.width / 2));
    const y = Math.max(0, Math.min(innerHeight, r.top + r.height / 2));
    const count = {almighty:5, requiem:3, transcendence:6}[curTheme()] || 3;
    if (event === 'lesson-end' || event === 'group') ripple(x,y);
    else {
        ring(x,y);
        if (event === 'day-end' || event === 'lesson-start') burst(x,y,count, event === 'day-end' ? 70 : 40);
    }
}
export function observeContext(current, target) {
    const event = classifyTransition(previous, current);
    previous = current;
    if (event) contextualFeedback(event, target);
    return event;
}
