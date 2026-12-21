// Decorative policy only. Academic colors and app motion are independent.
const profiles=Object.freeze({
 almighty:Object.freeze({colors:['60,139,255','53,213,255','255,150,72'],count:16,speed:12,kind:'spark',pulse:0.30,duration:420}),
 requiem:Object.freeze({colors:['0,108,104','229,102,69','70,109,118'],count:12,speed:6,kind:'dust',pulse:0.18,duration:340}),
 transcendence:Object.freeze({colors:['167,124,255','46,218,180','245,196,81'],count:14,speed:8,kind:'orb',pulse:0.25,duration:480})
});
export function atmosphereProfile(theme){return Object.hasOwn(profiles,theme)?profiles[theme]:profiles.almighty;}
export function atmosphereBudget({theme,low=false,off=false,quality='auto'}={}){
 const p=atmosphereProfile(theme);
 return {count:off?0:low?Math.ceil(p.count/2):quality==='cinematic'?p.count+4:p.count,fps:off?0:low?20:30,pixels:low?500000:1000000,dpr:low?1:1.25};
}
export function canvasSize(width,height,ratio=1,budget=atmosphereBudget()){
 const w=Math.max(1,Number.isFinite(width)?width:1),h=Math.max(1,Number.isFinite(height)?height:1);
 const scale=Math.min(Math.max(.01,Number.isFinite(ratio)?ratio:1),budget.dpr,Math.sqrt(budget.pixels/(w*h)));
 return {width:Math.max(1,Math.floor(w*scale)),height:Math.max(1,Math.floor(h*scale))};
}
