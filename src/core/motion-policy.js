// Seconds for the original list duration. All WAAPI/CSS tokens use milliseconds.
function profile(micro,step,screen,sheet,distance,press,ease){
    return Object.freeze({micro,step,screen,sheet,distance,press,ease,duration:screen/1000,stagger:0});
}
const PROFILES=Object.freeze({
    almighty:profile(112,162,206,242,6,.96,'cubic-bezier(.16,.76,.23,1)'),
    requiem:profile(138,186,224,268,5,.975,'cubic-bezier(.26,.6,.32,1)'),
    transcendence:profile(154,208,248,296,8,.955,'cubic-bezier(.18,.57,.19,1)')
});
export function motionProfile(theme,low=false){
    const p=Object.hasOwn(PROFILES,theme)?PROFILES[theme]:PROFILES.almighty;
    if(!low)return p;
    const shorter=ms=>Math.round(ms*.82);
    return profile(shorter(p.micro),shorter(p.step),shorter(p.screen),shorter(p.sheet),
        Math.round(p.distance*.6),(1+p.press)/2,p.ease);
}
export function motionDisabled({hidden=false,lite=false,reduced=false,quality='auto'}={}){
    return !!(hidden||lite||reduced||quality==='lite');
}
export function routeDirection(previous,next,routes){
    const from=routes.indexOf(previous),to=routes.indexOf(next);
    return from<0||to<0||from===to?'none':to>from?'forward':'back';
}

// FLIP from the visible part of the source. Never move the actual hit targets.
export function expansionFrom(source,destination,width,height){
    if(!source||!destination.width||!destination.height)return null;
    const left=Math.max(0,source.left),top=Math.max(0,source.top);
    const w=Math.min(width,source.right)-left,h=Math.min(height,source.bottom)-top;
    if(w<8||h<8)return null;
    return {x:left-destination.left,y:top-destination.top,sx:w/destination.width,sy:h/destination.height};
}

// The gesture owner excludes system edges. A diagonal or vertical pan stays native.
export function swipeDirection(dx,dy,width){
    const threshold=Math.max(52,Math.min(76,width*.18));
    return Math.abs(dx)>=threshold&&Math.abs(dx)>Math.abs(dy)*1.35?(dx<0?1:-1):0;
}
