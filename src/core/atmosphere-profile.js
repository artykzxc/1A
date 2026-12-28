// Decorative policy only. Academic colors and app motion are independent.
const profiles=Object.freeze({
 almighty:Object.freeze({colors:['138,180,255','94,224,208','255,204,135'],count:16,speed:12,kind:'spark',pulse:0.30,duration:420}),
 requiem:Object.freeze({colors:['47,97,72','166,75,34','173,134,67'],count:12,speed:6,kind:'dust',pulse:0.18,duration:340}),
 transcendence:Object.freeze({colors:['217,168,255','134,212,245','180,162,255'],count:14,speed:8,kind:'orb',pulse:0.25,duration:480})
});
export function atmosphereProfile(theme){return Object.hasOwn(profiles,theme)?profiles[theme]:profiles.almighty;}
// Chronos owns all dates, groups, gaps and cancellations. The landscape has
// no separate clock. A winter start is a point, never an inferred interval.
export function academicSky(ctx){
 if(ctx.session){
  if(ctx.mode==='session-start'&&ctx.starting)return 'session-start';
  if(ctx.mode==='session-next'&&ctx.focus?.kind==='exam')return 'preparation';
  if(ctx.mode==='session-next'&&ctx.focus?.kind==='consultation')return 'consultation';
  return 'quiet';
 }
 return ['before','live','break','window','finished'].includes(ctx.mode)?ctx.mode:'quiet';
}
export function atmosphereBudget({theme,low=false,off=false,quality='auto'}={}){
 const p=atmosphereProfile(theme);
 const disabled=off||quality==='essential'||quality==='lite';
 return {count:disabled?0:low?Math.ceil(p.count/2):quality==='cinematic'?p.count+4:p.count,fps:disabled?0:low?20:30,pixels:low?500000:1000000,dpr:low?1:1.25};
}
export function canvasSize(width,height,ratio=1,budget=atmosphereBudget()){
 const w=Math.max(1,Number.isFinite(width)?width:1),h=Math.max(1,Number.isFinite(height)?height:1);
 const scale=Math.min(Math.max(.01,Number.isFinite(ratio)?ratio:1),budget.dpr,Math.sqrt(budget.pixels/(w*h)));
 return {width:Math.max(1,Math.floor(w*scale)),height:Math.max(1,Math.floor(h*scale))};
}
