import assert from 'node:assert/strict';
import {atmosphereProfile,atmosphereBudget,canvasSize} from '../src/core/atmosphere-profile.js';
for(const theme of ['almighty','requiem','transcendence']){
 const p=atmosphereProfile(theme),normal=atmosphereBudget({theme}),low=atmosphereBudget({theme,low:true});
 assert.equal(new Set(p.colors).size,3);assert.ok(p.pulse<=.3&&p.duration<=480);
 assert.ok(low.count<normal.count&&low.fps<normal.fps);
 assert.ok(atmosphereBudget({theme,quality:'cinematic'}).count<=20);
 assert.equal(atmosphereBudget({theme,off:true}).count,0);
 for(const budget of [normal,low])for(const [w,h,dpr] of [[320,750,3],[390,844,3],[1024,768,2],[3840,2160,2],[0,0,0]]){
  const size=canvasSize(w,h,dpr,budget);assert.ok(size.width>=1&&size.height>=1);assert.ok(size.width*size.height<=budget.pixels);
 }
}
assert.equal(atmosphereProfile('constructor'),atmosphereProfile('almighty'));
console.log('Atmosphere: three profiles, particle and frame budgets, bounded canvas sizes, disabled effects and light limits OK');
