import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {drawSchedule} from '../src/core/schedule-sharing.js';
import {contrastRatio} from '../src/engines/theme.js';
const semantic=readFileSync(new URL('../src/styles/chromatic.css',import.meta.url),'utf8');
const base=readFileSync(new URL('../src/styles/cinematic.css',import.meta.url),'utf8');
const flow=readFileSync(new URL('../src/styles/academic-flow.css',import.meta.url),'utf8');
// Test the strongest point of the translucent highlight as well as the base.
function over(hex,base){
 const alpha=parseInt(hex.slice(7,9),16)/255;
 return '#'+base.slice(1).match(/../g).map((v,i)=>{
  const top=parseInt(hex.slice(1+i*2,3+i*2),16);
  return Math.round(parseInt(v,16)*(1-alpha)+top*alpha).toString(16).padStart(2,'0');
 }).join('');
}
let pairs=0;
for(const theme of ['almighty','requiem','transcendence']){
 const get=css=>css.match(new RegExp(`:root\\[data-theme="${theme}"\\]\\s*\\{([^}]+)\\}`))[1];
 const sky=flow.split('[data-theme-choice='+theme+']')[1].split('}')[0];
 const tokens=get(base)+get(semantic)+sky;
 const colors=Object.fromEntries([...tokens.matchAll(/--([a-z-]+):(#[0-9a-f]{6}(?:[0-9a-f]{2})?)(?:;|\s)/gi)].map(m=>[m[1],m[2]]));
 for(const [,role,key] of semantic.matchAll(/--([a-z]+-marker):var\(--(lec|sem|oth)\)/g))colors[role]=colors[key];
 const color=k=>colors[k];
 const check=(a,b,min=4.5)=>{assert.ok(color(a)&&color(b),`${theme} ${a}/${b} missing`);const ratio=contrastRatio(color(a),color(b));assert.ok(ratio>=min,`${theme} ${a}/${b}: ${ratio}`);pairs++};
 for(const k of ['lecture','seminar','session']){
  check(`${k}-marker`,`${k}-on`);
  colors.highlight=over(color('live-sheen'),color(k+'-fill'));
  for(const bg of [k+'-fill',k+'-base','highlight'])for(const fg of ['ink','mute','live','room-ink','due-ink',k+'-marker'])check(fg,bg);
 }
 colors.success=over(color('livebg'),color('card'));
 check('live','success');
 for(const bg of ['sky-base','sky-glow'])for(const fg of ['ink','mute','live','accent-text','lecture-marker','seminar-marker','session-marker'])check(fg,bg);
 assert.equal(new Set(['lecture','seminar','session'].map(k=>color(`${k}-fill`))).size,3);
 for(const bg of ['field','card','bg','surface-raised'])check('control-line',bg,3);
 for(const fg of ['live','lec'])check(fg,'track',3);
 for(const fg of ['mute','ink','due-ink','accent-text'])check(fg,'due-fill');
 check('room-fill','room-ink');check('due-fill','due-ink');check('live','bg');

 // Compare what the production canvas actually paints with the semantic tokens.
 const labels=new Map(),fills=new Set();
 const ctx={measureText:s=>({width:s.length*13}),fillText(s){labels.set(s,this.fillStyle);},
  fillRect(){fills.add(this.fillStyle);},beginPath(){},roundRect(){},fill(){fills.add(this.fillStyle);}};
 const kinds={'л':'lecture','с':'seminar','я':'session',exam:'seminar',consultation:'lecture'};
 const lessons=Object.keys(kinds).map(kind=>({kind,time:kind,subject:'Subject',kindLabel:'Kind',room:'Room'}));
 drawSchedule({getContext:()=>ctx},{theme,days:[{label:'Day',date:'2027-01-01',lessons}]});
 assert.equal(labels.get('1A'),color('acc'));
 for(const [kind,role] of Object.entries(kinds)){
  assert.equal(labels.get(kind),color(role+'-marker'));
  assert.ok(fills.has(color(role+'-fill')));
 }
 for(const key of ['bg','card'])assert.ok(fills.has(color(key)));
}
console.log(`Academic Color Language: ${pairs} semantic solid-color contrast checks OK`);
