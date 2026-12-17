// Shared, bounded motion vocabulary. No DOM access at import time.
const PROFILES = Object.freeze({
 almighty:Object.freeze({duration:0.22,stagger:0,distance:6,ease:'power3.out',press:0.96}),
 requiem:Object.freeze({duration:0.20,stagger:0,distance:5,ease:'power2.out',press:0.97}),
 transcendence:Object.freeze({duration:0.25,stagger:0,distance:8,ease:'power3.out',press:0.96})
});
export function motionProfile(theme,low=false){
 const p=Object.hasOwn(PROFILES,theme)?PROFILES[theme]:PROFILES.almighty;
 return low?{...p,duration:Math.min(p.duration,.22),distance:Math.min(p.distance,8),stagger:0}:p;
}
export function motionDisabled({hidden=false,lite=false,reduced=false,quality='auto'}={}){
 return !!(hidden||lite||reduced||quality==='lite');
}
export function routeDirection(previous,next,routes){
 const from=routes.indexOf(previous),to=routes.indexOf(next);
 return from<0||to<0||from===to?'none':to>from?'forward':'back';
}
