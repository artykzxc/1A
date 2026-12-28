import assert from 'node:assert/strict';
import {academicSky,atmosphereProfile,atmosphereBudget,canvasSize} from '../src/core/atmosphere-profile.js';
import {createFrameGuard,frameSampleSize,immersionLevel} from '../src/core/immersion.js';
import {sessionClock} from '../src/core/session-events.js';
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
for(const mode of ['before','live','break','window','finished']){
 for(const seconds of [59,12,1,0])assert.equal(academicSky({mode,seconds}),mode);
}
for(const mode of ['empty','weekend','rest'])assert.equal(academicSky({mode}),'quiet');
const exam={kind:'exam',at:Date.UTC(2027,0,1,5)};
const eventSky=ms=>academicSky(sessionClock([exam],new Date(exam.at+ms),1));
assert.equal(eventSky(-1),'preparation');
assert.equal(eventSky(0),'session-start');
assert.equal(eventSky(59999),'session-start');
assert.equal(eventSky(60000),'quiet');

assert.equal(immersionLevel(),'immersive');
for(const options of [{compact:true},{constrained:true},{quality:'balanced'},{ceiling:2}]){
 assert.equal(immersionLevel(options),'balanced');
}
assert.equal(immersionLevel({quality:'cinematic',off:true}),'minimal');
assert.equal(immersionLevel({quality:'cinematic',ceiling:1}),'essential');
for(const quality of ['lite','essential'])assert.equal(atmosphereBudget({quality}).fps,0);

const guard=createFrameGuard();
function sample(ms,at,expected){
 const values=Array.isArray(ms)?ms:Array(frameSampleSize).fill(ms);
 const previous=guard.ceiling;
 assert.equal(guard.sample(values,at),previous!==expected);
 assert.equal(guard.ceiling,expected);
}
sample(33,1000,3);
sample(16,1400,3); // Isolated hiccup.
sample([40,40,40],1500,3); // Interrupted sample.
sample(33,2000,3);
sample(33,2600,2);
sample(33,3200,2);
sample(33,3800,2); // Stable 30 Hz at balanced detail.
sample(55,4400,2);
sample(55,5100,2); // Hold before another downgrade.
sample([85,84,93,80,89,97,93,85],6000,1);
sample(16,7100,1);
sample(16,8000,1);
sample(16,9000,1); // No early rebound.
sample(16,21100,2);
sample(16,37000,2);
sample(16,37500,2);
sample(16,38000,3);
console.log('Atmosphere: bounded scenes, Chronos phases, point events, quality ceilings and frame hysteresis OK');
