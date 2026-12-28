import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const values = new Map();
const inline = new Map();
const meta = new Map();
const root = {dataset:{theme:'almighty'},style:{setProperty:(k,v)=>inline.set(k,v),removeProperty:k=>inline.delete(k)},getAttribute:()=>root.dataset.theme,setAttribute:(_,v)=>root.dataset.theme=v};
globalThis.window={localStorage:{setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k)??null,removeItem:k=>values.delete(k)}};
globalThis.document={documentElement:root,getElementById:()=>null,querySelectorAll:()=>[],querySelector:s=>s==='meta[name="theme-color"]'?{setAttribute:(k,v)=>meta.set(k,v)}:null};
const {THEMES,THEME_COLORS,DEFAULT_ACCENTS,contrastRatio,contrastInk,paintTheme,restoreAccents,exportAccents,normalizeTheme}=await import('../src/engines/theme.js');
const css=readFileSync(new URL('../src/styles/cinematic.css',import.meta.url),'utf8');
const flow=readFileSync(new URL('../src/styles/academic-flow.css',import.meta.url),'utf8');
const edgeWeight=Number(flow.match(/--focus-edge:color-mix\(in srgb,var\(--accent-text\) (\d+)%/)[1])/100;
// sRGB blends used for selected, pressed and raised controls.
const mix=(card,accent,weight)=>'#'+card.slice(1).match(/../g).map((v,i)=>{
 const tint=parseInt(accent.slice(1+i*2,3+i*2),16);
 return Math.round(parseInt(v,16)*(1-weight)+tint*weight).toString(16).padStart(2,'0');
}).join('');
const opts=['default','indigo','violet','cyan','emerald','rose','amber','blue','teal','ruby','orange','orchid','lime'];
const approved={
 almighty:['#08111f','#152238','#8ab4ff','#5ee0d0','#ffb86b','#c3a6ff'],
 requiem:['#f5f1e8','#fffcf5','#2f6148','#14665c','#a64b22','#5b4394'],
 transcendence:['#130d1f','#21172f','#d9a8ff','#86d4f5','#ffad9e','#b4a2ff']
};
const manifest=JSON.parse(readFileSync(new URL('../public/manifest.webmanifest',import.meta.url),'utf8'));
assert.equal(manifest.background_color,THEME_COLORS.almighty);
assert.equal(manifest.theme_color,THEME_COLORS.almighty);
let pairs=0;
for(const theme of THEMES){
 const body=css.match(new RegExp(`:root\\[data-theme="${theme}"\\]\\s*\\{([^}]+)\\}`))[1];
 const glow=flow.split('[data-theme-choice='+theme+']')[1].match(/--sky-glow:\s*(#[0-9a-f]{6})/i)[1];
 const token=k=>body.match(new RegExp(`--${k}:(#[0-9a-f]{6})(?:;|\\s)`,'i'))?.[1];
 assert.equal(token('bg'),THEME_COLORS[theme]);
 assert.equal(token('acc'),DEFAULT_ACCENTS[theme]);
 assert.deepEqual(['bg','card','acc','lec','sem','oth'].map(token),approved[theme]);
 assert.equal(token('primary'),token('acc'));
 assert.ok(body.includes('color-scheme:'+(theme==='requiem'?'light':'dark')));
 for(const k of ['ink','mute','lec','sem','oth','live','next','danger','accent-text','room-extra']) for(const bg of ['bg','card','surface-raised','field']){assert.ok(contrastRatio(token(k),token(bg))>=4.5,`${theme}: ${k} on ${bg}`);pairs++;}
 assert.ok(contrastRatio(token('acc'),token('accink'))>=4.5);pairs++;
 const late=mix(token('card'),token('danger'),.10);
 for(const role of ['ink','danger']){
  assert.ok(contrastRatio(token(role),late)>=4.5,theme+' overdue '+role);pairs++;
 }
 for(const opt of opts){
  restoreAccents({[theme]:opt});paintTheme(theme);
  assert.equal(meta.get('content'),THEME_COLORS[theme]);
  assert.equal(exportAccents()[theme],opt);
  const ink=inline.get('--accent-text')??token('accent-text');
  const tint=inline.get('--acc')??token('acc');
  const onAccent=inline.get('--accink')??token('accink');
  const active=[.14,.15,.16].map(weight=>mix(token('card'),tint,weight));
  const edge=mix(token('card'),ink,edgeWeight);
  for(const surface of active){
   assert.ok(contrastRatio(edge,surface)>=3,theme+'/'+opt+' selected outline');pairs++;
  }
  for(const surface of [...active,token('surface-raised'),token('field'),glow]){
   assert.ok(contrastRatio(ink,surface)>=4.5,`${theme}/${opt}: ${ink} on ${surface}`);pairs++;
  }
  assert.ok(contrastRatio(onAccent,mix(tint,'#ffffff',13/255))>=4.5,theme+'/'+opt+' button sheen');pairs++;
  assert.ok(contrastRatio(tint,token('track'))>=3,theme+'/'+opt+' progress');pairs++;
  if(opt==='default'){assert.equal(inline.size,0);continue;}
  const accent=inline.get('--acc');assert.equal(inline.get('--accink'),contrastInk(accent));
  assert.ok(contrastRatio(accent,inline.get('--accink'))>=4.5);pairs++;
  if(inline.has('--accent-text')) for(const bg of ['bg','card']){assert.ok(contrastRatio(inline.get('--accent-text'),token(bg))>=4.5);pairs++;}
 }
}
assert.equal(normalizeTheme('cyberpunk'),'almighty');assert.equal(normalizeTheme('zenith'),'requiem');assert.equal(normalizeTheme('aurora'),'transcendence');
console.log(`Themes: 3 palettes, ${opts.length*3} accent states, ${pairs} solid-color contrast checks, saved accents and theme-color metadata OK`);
