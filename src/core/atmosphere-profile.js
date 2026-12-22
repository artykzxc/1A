// Decorative policy only. Academic colors and app motion are independent.
const profiles=Object.freeze({
 almighty:Object.freeze({colors:['131,186,255','81,217,238','255,179,106'],count:16,speed:12,kind:'spark',pulse:0.30,duration:420}),
 requiem:Object.freeze({colors:['18,94,73','227,125,66','74,124,104'],count:12,speed:6,kind:'dust',pulse:0.18,duration:340}),
 transcendence:Object.freeze({colors:['232,180,255','133,206,255','255,216,138'],count:14,speed:8,kind:'orb',pulse:0.25,duration:480})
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
