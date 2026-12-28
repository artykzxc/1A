import {soundNotes,soundAllowed} from '../core/sonic-profile.js';
import {createSampleBank} from '../core/sonic-samples.js';
import {sonicCue,canPlay} from '../core/sonic-mix.js';
import {renderLab} from '../core/sonic-lab.js';
import {createHaptics} from './feedback.js';

export function createAudioEngine(storage) {
    const SND_KEY='pi-sound', SND_MODES=['on','soft','off'];
    let soundMode='soft', audioVolume=65, hapticsEnabled=true, contextualEnabled=false;
    try {
        const mode=storage.getItem(SND_KEY), volume=storage.getItem('pi-audio-volume');
        if(SND_MODES.includes(mode))soundMode=mode;
        if(volume!==null&&Number.isFinite(Number(volume)))audioVolume=Math.max(0,Math.min(100,Number(volume)));
        hapticsEnabled=storage.getItem('pi-haptics')!=='0';
        contextualEnabled=storage.getItem('pi-context-audio')==='1';
    }catch{}
    let parked=false;
    const haptics=createHaptics(()=>hapticsEnabled&&!parked);
    const voices=new Set(), bank=createSampleBank();
    const theme=()=>document.documentElement.dataset.theme;
    const quietAudio=()=>!soundAllowed({hidden:parked||document.hidden,mode:soundMode,volume:audioVolume});
    const level=()=>quietAudio()?0:audioVolume/100*(soundMode==='soft' ? .45 : .85);
    let actx=null,master=null,unlocked=false,idleTimer=0,session=0;
    let pending=null,foreground=null,last=null,lab=null;

    function updateAudioGain(){
        if(!master)return;
        const now=actx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(level(),now,.012);
    }
    function suspend(){
        clearTimeout(idleTimer);
        if(actx?.state==='running')actx.suspend().catch(()=>{});
    }
    function scheduleIdle(){
        clearTimeout(idleTimer);
        if(actx?.state!=='running'||quietAudio()||pending||voices.size)return;
        idleTimer=setTimeout(suspend,15000);
    }
    function dispose(entry){
        if(!voices.delete(entry))return;
        if(foreground===entry)foreground=null;
        for(const node of entry.nodes){try{node.disconnect();}catch{}}
        scheduleIdle();
    }
    function release(entry,immediate=false){
        if(!entry||entry.releasing&&!immediate)return;
        entry.releasing=true;
        const now=actx.currentTime;
        if(!immediate)entry.bus.gain.setTargetAtTime(0,now,.004);
        for(const source of entry.sources){try{source.stop(now+(immediate?0:.018));}catch{}}
        if(immediate)dispose(entry);
    }
    function stopAudio(){
        pending?.cancel();
        for(const entry of voices)release(entry,true);
        last=null;
        scheduleIdle();
    }
    function stopPreview(){
        if(pending?.cue.preview)pending.cancel();
        for(const entry of voices)if(entry.cue.preview)release(entry,true);
    }
    function getCtx(){
        if(quietAudio())return null;
        if(actx?.state==='closed'){
            stopAudio();actx=master=lab=null;unlocked=false;
        }
        if(!actx){
            const AC=window.AudioContext||window.webkitAudioContext;
            if(!AC)return null;
            try{
                const ctx=actx=new AC({latencyHint:'interactive'});
                master=ctx.createGain();master.gain.value=level();master.connect(ctx.destination);
                ctx.addEventListener?.('statechange',()=>{
                    if(ctx!==actx)return;
                    if(ctx.state==='running'){
                        if(quietAudio())suspend();
                        else scheduleIdle();
                    }else if(ctx.state==='interrupted'||ctx.state==='closed'||voices.size){
                        // A phone call can freeze already scheduled sources.
                        stopAudio();
                    }
                });
            }catch{
                try{actx?.close().catch(()=>{});}catch{}
                actx=master=null;return null;
            }
        }
        if(actx.state==='running')unlocked=true;
        scheduleIdle();return actx;
    }
    function resumeContext(ctx){
        if(ctx.state==='running')return Promise.resolve(true);
        if(ctx.state!=='suspended'&&ctx.state!=='interrupted')return Promise.resolve(false);
        // A late unlock from a previous foreground session must not arm
        // automatic sounds on its own. Retry on each fresh gesture.
        const requested=session;
        try{return Promise.resolve(ctx.resume()).then(()=>{
            if(ctx!==actx||ctx.state!=='running')return false;
            if(session!==requested){
                if(!unlocked&&!pending&&!voices.size)suspend();
                return false;
            }
            if(quietAudio()){suspend();return false;}
            unlocked=true;scheduleIdle();return true;
        },()=>false);}catch{return Promise.resolve(false);}
    }
    function unlockAudio(){
        const ctx=getCtx();
        if(!ctx)return Promise.resolve(false);
        bank.prepare(ctx,theme());
        return resumeContext(ctx);
    }
    // Inspect the recording for a static waveform without starting a source.
    async function recording(key,name){
        if(!bank.has(key,name))return null;
        const ctx=getCtx();
        if(!ctx)return null;
        await bank.prepare(ctx,key);
        return ctx===actx&&!quietAudio()?bank.get(ctx,key,name):null;
    }
    function startVoice(ctx,cue,buffer,isLab=false){
        // Even if many preview buttons fire during the same frame, only two
        // short release tails can coexist with the new foreground source.
        release(foreground);
        if(voices.size>=3)release(voices.values().next().value,true);
        const bus=ctx.createGain();
        const entry={cue,bus,nodes:[bus],sources:[],buffer,start:ctx.currentTime+.003,
            kind:buffer?(isLab?'Lab':'Classic'):'Синтез'};
        voices.add(entry);
        clearTimeout(idleTimer);
        try{
            bus.gain.value=(buffer?cue.sample:cue.synth)*(soundMode==='soft'?cue.quiet:1);
            bus.connect(master);
            if(buffer){
                const source=ctx.createBufferSource();
                entry.sources.push(source);entry.nodes.push(source);
                source.buffer=buffer;source.connect(bus);
                entry.duration=buffer.duration;
                source.addEventListener('ended',()=>dispose(entry),{once:true});
                source.start(entry.start);
            }else{
                // A meter is only needed for a synthetic Studio preview.
                if(cue.preview&&ctx.createAnalyser){
                    entry.meter=ctx.createAnalyser();entry.meter.fftSize=256;
                    bus.connect(entry.meter);
                }
                const notes=soundNotes(cue.name==='error'?'clear':cue.name,cue.theme);
                let remaining=notes.length;
                entry.duration=Math.max(...notes.map(n=>n.at+n.duration));
                for(const note of notes){
                    const start=entry.start+note.at,end=start+note.duration;
                    const osc=ctx.createOscillator(),env=ctx.createGain();
                    entry.sources.push(osc);entry.nodes.push(osc,env);
                    osc.type=note.type;osc.frequency.setValueAtTime(note.hz,start);
                    if(note.end)osc.frequency.exponentialRampToValueAtTime(note.end,end);
                    env.gain.setValueAtTime(.0001,start);
                    env.gain.exponentialRampToValueAtTime(note.gain,start+Math.min(note.attack,note.duration*.35));
                    env.gain.exponentialRampToValueAtTime(note.gain*.24,start+note.duration*.66);
                    env.gain.exponentialRampToValueAtTime(.0001,end);
                    osc.connect(env);env.connect(bus);
                    osc.addEventListener('ended',()=>{if(--remaining===0)dispose(entry);},{once:true});
                    osc.start(start);osc.stop(end+.008);
                }
            }
        }catch{release(entry,true);return false;}
        foreground=entry;
        last={cue,at:performance.now()};
        return true;
    }
    function requestSound(name,preview=null){
        if(quietAudio())return false;
        const currentTheme=theme(),key=preview?.theme??currentTheme;
        const cue=sonicCue(name,key,!!preview),now=performance.now();
        if(!cue||!canPlay(cue,last?.cue,now-last?.at,!!foreground)||
            pending&&!canPlay(cue,pending.cue,now-pending.at,true))return false;
        const ctx=getCtx();if(!ctx)return false;
        pending?.cancel();
        if(preview&&foreground?.cue.preview)release(foreground);
        const loading=bank.has(key,name)?bank.prepare(ctx,key):null;
        const play=()=>{
            if(quietAudio()||ctx!==actx||ctx.state!=='running'||theme()!==currentTheme)return false;
            try{
                const buffer=bank.get(ctx,key,name);
                if(preview?.lab){
                    if(!buffer)return false;
                    if(lab?.original!==buffer)lab={original:buffer,buffer:renderLab(ctx,buffer,key)};
                    return startVoice(ctx,cue,lab.buffer,true);
                }
                return (buffer&&startVoice(ctx,cue,buffer))||startVoice(ctx,cue,null);
            }catch{return false;}
        };
        // A normal gesture uses the synth immediately on a cold bank. Only
        // an explicit Studio A/B request can wait for its recording.
        if(ctx.state==='running'&&(!preview||!loading))return play();
        const limit=preview?450:180;
        clearTimeout(idleTimer);
        return new Promise(resolve=>{
            const ticket=pending={cue,at:now,cancel:()=>finish(false)};
            let fallback;
            function finish(ok){
                if(pending!==ticket)return;
                pending=null;clearTimeout(timeout);clearTimeout(fallback);
                resolve(ok&&performance.now()-now<=limit&&play());
                scheduleIdle();
            }
            const timeout=setTimeout(ticket.cancel,limit);
            const resumed=resumeContext(ctx);
            if(preview&&loading){
                // A slow pack can fall back once. A Lab audition always
                // requires the real clip, never substitute a different take.
                if(!preview.lab)fallback=setTimeout(()=>finish(ctx.state==='running'),230);
                Promise.all([resumed,loading]).then(([ready])=>finish(ready),ticket.cancel);
            }else resumed.then(finish,ticket.cancel);
        });
    }
    function sfx(name,arg,preview=false){return requestSound(name,preview?{}:null)!==false;}
    async function previewSound(name,options={}){return await requestSound(name,options);}
    function contextualAudio(event){
        if(event==='group')return sfx('group');
        if(event==='restore')return sfx('save');
        if(!contextualEnabled||!unlocked||!actx||!['lesson-start','lesson-end','room-change','day-end'].includes(event))return false;
        return sfx(event);
    }
    function pause(){
        session++;stopAudio();haptics.cancel();suspend();lab=null;unlocked=false;
    }
    document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
    // pagehide and visibilitychange need not arrive together in an installed PWA.
    window.addEventListener('pagehide',()=>{parked=true;pause();});
    window.addEventListener('pageshow',()=>{parked=false;});
    return {SND_KEY,SND_MODES,sfx,contextualAudio,buzz:haptics.pulse,stopAudio,stopPreview,updateAudioGain,
        quietAudio,unlockAudio,previewSound,recording,hasRecording:bank.has,
        get analyser(){return foreground?.meter;},get activeVoices(){return voices.size;},
        get preview(){return foreground?.cue.preview&&!foreground.releasing?foreground:null;},
        get currentTime(){return actx?.currentTime??0;},
        get soundMode(){return soundMode;},set soundMode(value){
            if(!SND_MODES.includes(value)||value===soundMode)return;
            soundMode=value;stopAudio();updateAudioGain();if(quietAudio())suspend();
        },
        get audioVolume(){return audioVolume;},set audioVolume(value){
            if(!Number.isFinite(value))return;
            audioVolume=Math.max(0,Math.min(100,value));
            if(!audioVolume){stopAudio();suspend();}
            updateAudioGain();
        },
        get hapticsEnabled(){return hapticsEnabled;},set hapticsEnabled(value){
            hapticsEnabled=Boolean(value);if(!hapticsEnabled)haptics.cancel();
        },
        get contextualEnabled(){return contextualEnabled;},set contextualEnabled(value){
            contextualEnabled=Boolean(value);
            if(contextualEnabled)return;
            if(pending?.cue.category==='lesson'&&!pending.cue.preview)pending.cancel();
            if(foreground?.cue.category==='lesson'&&!foreground.cue.preview)release(foreground);
        }
    };
}
