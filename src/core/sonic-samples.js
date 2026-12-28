// Selected original Sonic Lab recordings, packed without resampling.
// Each pack is a canonical mono PCM16 WAV at 24 kHz. Offsets are in samples.
const PACKS = {
  "eclipse": {
    "file": "eclipse-59cda01d86ce.wav",
    "frames": 107759,
    "events": {
      "touch": [
        0,
        3360
      ],
      "route": [
        3360,
        6720
      ],
      "save": [
        10080,
        10080
      ],
      "done": [
        20160,
        12720
      ],
      "lesson-start": [
        32880,
        17280
      ],
      "lesson-end": [
        50160,
        16320
      ],
      "error": [
        66480,
        8400
      ],
      "theme": [
        74880,
        13200
      ],
      "attach": [
        88080,
        6959
      ],
      "turn": [
        95039,
        4560
      ],
      "undo": [
        99599,
        8160
      ]
    }
  },
  "requiem": {
    "file": "requiem-14844e6233a0.wav",
    "frames": 107759,
    "events": {
      "touch": [
        0,
        3360
      ],
      "route": [
        3360,
        6720
      ],
      "save": [
        10080,
        10080
      ],
      "done": [
        20160,
        12720
      ],
      "lesson-start": [
        32880,
        17280
      ],
      "lesson-end": [
        50160,
        16320
      ],
      "error": [
        66480,
        8400
      ],
      "theme": [
        74880,
        13200
      ],
      "attach": [
        88080,
        6959
      ],
      "turn": [
        95039,
        4560
      ],
      "undo": [
        99599,
        8160
      ]
    }
  },
  "transcendence": {
    "file": "transcendence-97419ecf0d87.wav",
    "frames": 107759,
    "events": {
      "touch": [
        0,
        3360
      ],
      "route": [
        3360,
        6720
      ],
      "save": [
        10080,
        10080
      ],
      "done": [
        20160,
        12720
      ],
      "lesson-start": [
        32880,
        17280
      ],
      "lesson-end": [
        50160,
        16320
      ],
      "error": [
        66480,
        8400
      ],
      "theme": [
        74880,
        13200
      ],
      "attach": [
        88080,
        6959
      ],
      "turn": [
        95039,
        4560
      ],
      "undo": [
        99599,
        8160
      ]
    }
  }
};
const RATE=24000;
const themeKey=theme=>theme==='almighty'||theme==='eclipse'?'eclipse':Object.hasOwn(PACKS,theme)?theme:'eclipse';
export function createSampleBank({fetcher=globalThis.fetch,base=import.meta.env?.BASE_URL??'./'}={}){
    const packs=new Map(), pending=new Map(), retries=new Map(), buffers=new WeakMap();
    function supported(ctx){return typeof ctx?.createBuffer==='function'&&typeof ctx.createBufferSource==='function'&&typeof fetcher==='function';}
    function prepare(ctx,theme){
        if(!supported(ctx))return null;
        const key=themeKey(theme),pack=PACKS[key];
        if(packs.has(key))return null;
        if(pending.has(key))return pending.get(key);
        if((retries.get(key)??0)>Date.now())return null;
        const controller=new AbortController();
        const timeout=setTimeout(()=>controller.abort(),4000);
        const promise=Promise.resolve().then(()=>fetcher(`${base.replace(/\/?$/,'/')}sonic/${pack.file}`,{signal:controller.signal})).then(response=>{
            if(!response.ok)throw new Error('Unavailable audio pack');
            return response.arrayBuffer();
        }).then(bytes=>{
            const view=new DataView(bytes);
            if(view.byteLength!==44+pack.frames*2||view.getUint32(0)!==0x52494646||view.getUint32(8)!==0x57415645||view.getUint32(12)!==0x666d7420||view.getUint32(36)!==0x64617461||view.getUint32(16,true)!==16||view.getUint16(20,true)!==1||view.getUint16(22,true)!==1||view.getUint32(24,true)!==RATE||view.getUint16(34,true)!==16||view.getUint32(40,true)!==pack.frames*2)throw new Error('Invalid audio pack');
            packs.set(key,view);retries.delete(key);
        }).catch(()=>{retries.set(key,Date.now()+15000);}).finally(()=>{clearTimeout(timeout);pending.delete(key);});
        pending.set(key,promise);return promise;
    }
    function get(ctx,theme,event){
        const key=themeKey(theme),pack=PACKS[key];
        if(!supported(ctx)||!Object.hasOwn(pack.events,event)||!packs.has(key))return null;
        let cache=buffers.get(ctx);if(!cache){cache=new Map();buffers.set(ctx,cache);}
        const id=key+'/'+event;
        if(cache.has(id)){
            const existing=cache.get(id);cache.delete(id);cache.set(id,existing);
            return existing;
        }
        try{
            const [offset,count]=pack.events[event],view=packs.get(key),buffer=ctx.createBuffer(1,count,RATE),channel=buffer.getChannelData(0);
            for(let i=0;i<count;i++)channel[i]=view.getInt16(44+(offset+i)*2,true)/32768;
            // Keep a full theme plus the last comparison. A playing source
            // holds its own reference, so eviction cannot interrupt it.
            if(cache.size>=12)cache.delete(cache.keys().next().value);
            cache.set(id,buffer);return buffer;
        }catch{return null;}
    }
    return {prepare,get,has:(theme,event)=>Object.hasOwn(PACKS[themeKey(theme)].events,event)};
}
