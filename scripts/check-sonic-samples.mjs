import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createSampleBank} from '../src/core/sonic-samples.js';
import {renderLab} from '../src/core/sonic-lab.js';
import {sonicCue} from '../src/core/sonic-mix.js';
const selection=JSON.parse(await readFile(new URL('../docs/sonic-selection.json',import.meta.url),'utf8'));
let requests=0;
const bank=createSampleBank({base:'/1A/',fetcher:async url=>{
    requests++;assert.match(url,/^\/1A\/sonic\/[a-z]+-[a-f0-9]+\.wav$/);
    const bytes=await readFile(new URL('../public/sonic/'+url.split('/').pop(),import.meta.url));
    return {ok:true,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
}});
const ctx={createBufferSource(){},createBuffer(channels,count,rate){
    assert.equal(rate,24000);
    const data=Array.from({length:channels},()=>new Float32Array(count));
    return {getChannelData:(i=0)=>data[i],length:count,numberOfChannels:channels,sampleRate:rate};
}};
const energy=data=>data.reduce((sum,x)=>sum+x*x,0);
const originals=new Set();
for(const theme of ['eclipse','requiem','transcendence']){
    const key=theme==='eclipse'?'almighty':theme;
    assert.equal(bank.get(ctx,key,'touch'),null);
    const a=bank.prepare(ctx,key);assert.equal(a,bank.prepare(ctx,key));await a;
    for(const item of selection.filter(x=>x.theme===theme)){
        assert(bank.has(key,item.event));const buffer=bank.get(ctx,key,item.event);assert(buffer);assert(buffer.length>0);assert(buffer.getChannelData().some(x=>x!==0));assert.equal(bank.get(ctx,key,item.event),buffer);
        originals.add(key+'/'+item.event);
        assert.equal(buffer.numberOfChannels,1);
        const dry=buffer.getChannelData().slice(),lab=renderLab(ctx,buffer,key);
        assert.deepEqual(dry,buffer.getChannelData(),'Lab may not modify a Classic sample');
        assert.equal(lab.numberOfChannels,key==='transcendence'?2:1);
        const cue=sonicCue(item.event,key);
        let wet=0;
        for(let i=0;i<lab.numberOfChannels;i++){
            const samples=lab.getChannelData(i);
            assert(samples.every(x=>Number.isFinite(x)&&Math.abs(x*cue.sample)<.5));
            assert(Math.abs(samples[0])<.01&&Math.abs(samples.at(-1))<.01,'no discontinuity at clip edges');
            wet+=energy(samples)/lab.numberOfChannels;
        }
        assert(Math.abs(wet/energy(dry)-1)<.01);
        assert.notDeepEqual(dry,lab.getChannelData(0));
        if(lab.numberOfChannels===2)assert.notDeepEqual(lab.getChannelData(0),lab.getChannelData(1));
    }
    assert.equal(bank.get(ctx,key,'day-end'),null);
}
assert.equal(originals.size,33);
assert.equal(requests,3);assert.equal(bank.prepare(ctx,'almighty'),null);
assert.equal(bank.prepare({},'almighty'),null);
const failed=createSampleBank({fetcher:async()=>({ok:false})});await failed.prepare(ctx,'almighty');assert.equal(failed.get(ctx,'almighty','touch'),null);assert.equal(failed.prepare(ctx,'almighty'),null);
console.log('Sonic samples: 33 unchanged mono originals, 33 energy-matched Lab renders, stereo, bounds, cache reuse and failure fallback OK');
