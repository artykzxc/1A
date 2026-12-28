import assert from 'node:assert/strict';
import {motionProfile,motionDisabled,routeDirection,expansionFrom,swipeDirection} from '../src/core/motion-policy.js';
const routes=['schedule','tasks','subjects','settings'];
for(const theme of ['almighty','requiem','transcendence','unknown','__proto__']){
 const p=motionProfile(theme), low=motionProfile(theme,true);
 assert.ok(p.duration>=.18&&p.duration<=.25&&p.distance<=8&&p.stagger===0);
 assert.ok(low.duration<=p.duration&&low.distance<=p.distance&&low.stagger===0);
 assert.ok(p.press>0.9&&p.press<1);
 for(const tokens of [p,low]){
  assert.ok(tokens.micro<tokens.step&&tokens.step<tokens.screen&&tokens.screen<tokens.sheet&&tokens.sheet<=300);
  assert.match(tokens.ease,/^cubic-bezier\(/);
  assert.ok(Object.isFrozen(tokens));
 }
 assert.ok(low.sheet<=p.sheet);
}
for(const low of [false,true]){
 const themes=['almighty','transcendence','requiem'].map(t=>motionProfile(t,low));
 assert.equal(new Set(themes.map(p=>p.ease)).size,3);
 assert.equal(new Set(themes.map(p=>p.sheet)).size,3);
}
const dialog={left:10,top:30,width:300,height:400};
assert.deepEqual(expansionFrom({left:40,right:190,top:450,bottom:620},dialog,320,550),{x:30,y:420,sx:.5,sy:.25});
assert.equal(expansionFrom({left:0,right:300,top:-200,bottom:-20},dialog,320,550),null);
assert.equal(expansionFrom(null,dialog,320,550),null);
assert.equal(swipeDirection(-62,8,320),1);
assert.equal(swipeDirection(89,4,430),-1);
assert.equal(swipeDirection(75,73,390),0);
assert.equal(swipeDirection(-46,2,320),0);
for(const [a,b] of routes.flatMap(a=>routes.map(b=>[a,b])))assert.equal(routeDirection(a,b,routes),a===b?'none':routes.indexOf(a)<routes.indexOf(b)?'forward':'back');
assert.equal(routeDirection(null,'schedule',routes),'none');
assert.equal(routeDirection('bad','tasks',routes),'none');
assert.equal(motionDisabled(),false);
for(const input of [{hidden:true},{lite:true},{reduced:true},{quality:'lite'}])assert.equal(motionDisabled(input),true);
assert.equal(motionDisabled({quality:'balanced'}),false);
console.log('Motion: bounded theme profiles, low-power policy, reduced motion, visibility and route directions OK');
