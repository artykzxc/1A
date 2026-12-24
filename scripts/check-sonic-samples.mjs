import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createSampleBank} from '../src/core/sonic-samples.js';
const selection=JSON.parse(await readFile(new URL('../docs/sonic-selection.json',import.meta.url),'utf8'));
let requests=0;
const bank=createSampleBank({base:'/1A/',fetcher:async url=>{
    requests++;assert.match(url,/^\/1A\/sonic\/[a-z]+-[a-f0-9]+\.wav$/);
    const bytes=await readFile(new URL('../public/sonic/'+url.split('/').pop(),import.meta.url));
    return {ok:true,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
}});
const ctx={createBufferSource(){},createBuffer(channels,count,rate){assert.equal(channels,1);assert.equal(rate,24000);const data=new Float32Array(count);return {getChannelData:()=>data,length:count};}};
for(const theme of ['eclipse','requiem','transcendence']){
    const key=theme==='eclipse'?'almighty':theme;
    assert.equal(bank.get(ctx,key,'touch'),null);
    const a=bank.prepare(ctx,key);assert.equal(a,bank.prepare(ctx,key));await a;
    for(const item of selection.filter(x=>x.theme===theme)){
        assert(bank.has(key,item.event));const buffer=bank.get(ctx,key,item.event);assert(buffer);assert(buffer.length>0);assert(buffer.getChannelData().some(x=>x!==0));assert.equal(bank.get(ctx,key,item.event),buffer);
    }
    assert.equal(bank.get(ctx,key,'day-end'),null);
}
assert.equal(requests,3);assert.equal(bank.prepare(ctx,'almighty'),null);
assert.equal(bank.prepare({},'almighty'),null);
const failed=createSampleBank({fetcher:async()=>({ok:false})});await failed.prepare(ctx,'almighty');assert.equal(failed.get(ctx,'almighty','touch'),null);assert.equal(failed.prepare(ctx,'almighty'),null);
console.log('Sonic samples: 33 selected buffers, theme alias, three fetches, reuse, unsupported context and failure fallback OK');
