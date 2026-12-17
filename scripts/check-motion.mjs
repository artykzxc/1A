import assert from 'node:assert/strict';
import {motionProfile,motionDisabled,routeDirection} from '../src/core/motion-policy.js';
const routes=['schedule','tasks','subjects','settings'];
for(const theme of ['almighty','requiem','transcendence','unknown','__proto__']){
 const p=motionProfile(theme), low=motionProfile(theme,true);
 assert.ok(p.duration>=.18&&p.duration<=.25&&p.distance<=8&&p.stagger===0);
 assert.ok(low.duration<=p.duration&&low.distance<=p.distance&&low.stagger===0);
 assert.ok(p.press>0.9&&p.press<1);
}
for(const [a,b] of routes.flatMap(a=>routes.map(b=>[a,b])))assert.equal(routeDirection(a,b,routes),a===b?'none':routes.indexOf(a)<routes.indexOf(b)?'forward':'back');
assert.equal(routeDirection(null,'schedule',routes),'none');
assert.equal(routeDirection('bad','tasks',routes),'none');
assert.equal(motionDisabled(),false);
for(const input of [{hidden:true},{lite:true},{reduced:true},{quality:'lite'}])assert.equal(motionDisabled(input),true);
assert.equal(motionDisabled({quality:'balanced'}),false);
console.log('Motion: bounded theme profiles, low-power policy, reduced motion, visibility and route directions OK');
