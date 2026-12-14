import { motionOff, curTheme, particleBudget, onMotionChange } from './performance.js';
const fxLayer = document.createElement('div');
fxLayer.className = 'fx-layer';
fxLayer.setAttribute('aria-hidden','true');
document.body.appendChild(fxLayer);
function particleOff(){ return motionOff() || curTheme() === 'zenith'; }
const ambient = document.createElement('div');
ambient.className = 'ambient';
ambient.setAttribute('aria-hidden','true');
ambient.innerHTML = '<i></i><i></i>';
document.body.prepend(ambient);
onMotionChange(() => {
  ambient.hidden = motionOff();
  if (motionOff() || fxLayer.childElementCount) {
    for (const node of fxLayer.children) node.getAnimations?.().forEach(a=>a.cancel());
    fxLayer.replaceChildren();
  }
});
        function fxColors() {
            const cs = getComputedStyle(document.documentElement);
            return ["--acc", "--lec", "--sem", "--oth"]
                .map((n) => cs.getPropertyValue(n).trim())
                .filter(Boolean);
        }

export function ripple(x,y) {
 if(motionOff() || fxLayer.childElementCount>=particleBudget())return;
 const theme=curTheme(), size=theme==='aurora'?100:theme==='zenith'?64:76;
 const r=document.createElement('div');r.className='touch-wave';
 r.style.cssText=`width:${size}px;height:${size}px;left:${x-size/2}px;top:${y-size/2}px`;
 fxLayer.appendChild(r);r.addEventListener('animationend',()=>r.remove(),{once:true});
 setTimeout(()=>r.remove(),650);
}
        export function flash(x, y) {
            if (particleOff() || fxLayer.childElementCount >= particleBudget()) return;
            const size = Math.hypot(window.innerWidth, window.innerHeight) * 2;
            const f = document.createElement("div");
            f.className = "fx-flash";
            f.style.width = f.style.height = size + "px";
            f.style.left = (x - size / 2) + "px";
            f.style.top = (y - size / 2) + "px";
            fxLayer.appendChild(f);
            setTimeout(() => f.remove(), 850);
        }

        export function ring(x, y) {
            if (particleOff() || fxLayer.childElementCount >= particleBudget()) return;
            if (!fxLayer.animate) return;
            const size = 130;
            const r = document.createElement("div");
            r.style.cssText = `position:absolute;left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;border-radius:50%;border:2px solid ${fxColors()[0] || "#fff"};`;
            fxLayer.appendChild(r);
            const a = r.animate(
                [{ transform: "scale(0.1)", opacity: 0.9 }, { transform: "scale(1)", opacity: 0 }],
                { duration: 520, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" }
            );
            a.onfinish = a.oncancel = () => r.remove();
        }

        function makeParticle(colors, i) {
            const p = document.createElement("div");
            p.className = "fx-p";
            const c = colors[i % colors.length];
            const theme = curTheme();
            const s = 4 + Math.random() * 5;
            p.style.background = c;
            if (theme === "aurora") {
                p.style.width = p.style.height = (s * 1.3) + "px";
                p.style.borderRadius = "50%";
                p.style.boxShadow = `0 0 10px ${c}`;
                p.style.opacity = "0.9";
            } else {
                p.style.width = s + "px";
                p.style.height = (Math.random() < 0.5 ? s : s * 2.2) + "px";
                p.style.borderRadius = "1px";
                p.style.boxShadow = `0 0 8px ${c}`;
            }
            fxLayer.appendChild(p);
            return p;
        }

        export function burst(x, y, count, power) {
            if (particleOff() || !fxLayer.animate) return;
            count = Math.min(count, Math.max(0, particleBudget() - fxLayer.childElementCount));
            const colors = fxColors();
            const lift = curTheme() === "aurora" ? -50 : 60;
            for (let i = 0; i < count; i++) {
                const p = makeParticle(colors, i);
                p.style.left = x + "px";
                p.style.top = y + "px";
                const ang = Math.random() * Math.PI * 2;
                const dist = power * 0.5 + Math.random() * power;
                const dx = Math.cos(ang) * dist;
                const dy = Math.sin(ang) * dist;
                const rot = (Math.random() - 0.5) * 720;
                const anim = p.animate([
                    { transform: "translate(0px,0px) rotate(0deg) scale(1)", opacity: 1 },
                    { transform: `translate(${dx}px,${dy}px) rotate(${rot / 2}deg) scale(1)`, opacity: 1, offset: 0.6 },
                    { transform: `translate(${dx * 1.1}px,${dy + lift}px) rotate(${rot}deg) scale(0.4)`, opacity: 0 }
                ], { duration: 600 + Math.random() * 500, easing: "cubic-bezier(.15,.7,.3,1)", fill: "forwards" });
                anim.onfinish = anim.oncancel = () => p.remove();
            }
        }

        export function rain(count) {
            if (particleOff() || !fxLayer.animate) return;
            count = Math.min(count, Math.max(0, particleBudget() - fxLayer.childElementCount));
            const colors = fxColors();
            const w = window.innerWidth;
            const h = window.innerHeight;
            for (let i = 0; i < count; i++) {
                const p = makeParticle(colors, i);
                p.style.left = (Math.random() * w) + "px";
                p.style.top = "-14px";
                const sway = (Math.random() - 0.5) * 120;
                const rot = (Math.random() - 0.5) * 900;
                const anim = p.animate([
                    { transform: "translate(0px,0px) rotate(0deg)", opacity: 1 },
                    { transform: `translate(${sway}px,${h + 30}px) rotate(${rot}deg)`, opacity: 1 }
                ], { duration: 1400 + Math.random() * 1000, delay: Math.random() * 450, easing: "cubic-bezier(.3,.1,.6,1)", fill: "both" });
                anim.onfinish = anim.oncancel = () => p.remove();
            }
        }
