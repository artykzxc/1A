import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {contrastRatio} from '../src/engines/theme.js';
const semantic=readFileSync(new URL('../src/styles/chromatic.css',import.meta.url),'utf8');
const base=readFileSync(new URL('../src/styles/cinematic.css',import.meta.url),'utf8');
let pairs=0;
for(const theme of ['almighty','requiem','transcendence']){
 const get=css=>css.match(new RegExp(`:root\\[data-theme="${theme}"\\]\\s*\\{([^}]+)\\}`))[1];
 const tokens=get(base)+get(semantic);
 const color=k=>tokens.match(new RegExp(`--${k}:(#[0-9a-f]{6})(?:;|\\s)`,'i'))?.[1];
 const check=(a,b,min=4.5)=>{assert.ok(color(a)&&color(b),`${theme} ${a}/${b} missing`);const ratio=contrastRatio(color(a),color(b));assert.ok(ratio>=min,`${theme} ${a}/${b}: ${ratio}`);pairs++};
 for(const k of ['lecture','seminar','session']){
  check(`${k}-marker`,`${k}-on`);
  for(const bg of [`${k}-fill`,`${k}-base`])for(const fg of ['ink','mute',`${k}-marker`])check(fg,bg);
 }
 assert.equal(new Set(['lecture','seminar','session'].map(k=>color(`${k}-fill`))).size,3);
 check('room-fill','room-ink');check('due-fill','due-ink');check('live','bg');
}
console.log(`Academic Color Language: ${pairs} semantic solid-color contrast checks OK`);
