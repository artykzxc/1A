import {soundNotes,soundAllowed} from '../core/sonic-profile.js';
import {createSampleBank} from '../core/sonic-samples.js';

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
    let actx=null, master=null, analyser=null, idleTimer=0, unlocked=false, generation=0, lastEvent=-Infinity;
    const voices=new Set(), sampleBank=createSampleBank();
    const quietAudio=()=>!soundAllowed({hidden:document.hidden,mode:soundMode,volume:audioVolume});
    const level=()=>quietAudio()?0:audioVolume/100*(soundMode==='soft'?.45:.85);
    function updateAudioGain(){if(master&&actx){master.gain.cancelScheduledValues(actx.currentTime);master.gain.setTargetAtTime(level(),actx.currentTime,.012);}}
    function scheduleIdle(){
        clearTimeout(idleTimer);
        if(!actx||document.hidden)return;
        idleTimer=setTimeout(()=>{if(!voices.size&&actx?.state==='running')actx.suspend().catch(()=>{});},20000);
    }
    function dispose(entry){
        if(!voices.delete(entry))return;
        for(const node of entry.nodes){try{node.disconnect();}catch{}}
        if(!voices.size)scheduleIdle();
    }
    // Fade previous feedback before stopping sources; never stack whole melodies.
    function release(entry,immediate=false){
        if(entry.releasing&&!immediate)return;
        entry.releasing=true;
        const now=actx.currentTime;
        if(!immediate){entry.bus.gain.cancelScheduledValues(now);entry.bus.gain.setTargetAtTime(0,now,.004);}
        for(const osc of entry.sources){try{osc.stop(now+(immediate?0:.018));}catch{}}
        if(immediate)dispose(entry);
    }
    function stopAudio(){generation++;for(const entry of [...voices])release(entry,true);scheduleIdle();}
    function getCtx(){
        if(quietAudio())return null;
        if(!actx){
            const AC=window.AudioContext||window.webkitAudioContext;
            if(!AC)return null;
            try{
                actx=new AC();master=actx.createGain();master.gain.value=level();
                analyser=actx.createAnalyser();analyser.fftSize=256;
                master.connect(analyser);analyser.connect(actx.destination);
            }catch{try{actx?.close().catch(()=>{});}catch{}actx=master=analyser=null;return null;}
        }
        if(actx.state==='running')unlocked=true;
        scheduleIdle();return actx;
    }
    function resumeContext(ctx){
        if(ctx.state==='running'){unlocked=true;return Promise.resolve(true);}
        if(ctx.state!=='suspended'&&ctx.state!=='interrupted')return Promise.resolve(false);
        // Retry on each actual gesture: an earlier resume may be blocked by autoplay policy.
        try{return Promise.resolve(ctx.resume()).then(()=>{
            if(quietAudio()){if(ctx.state==='running')ctx.suspend().catch(()=>{});return false;}
            if(ctx.state==='running')unlocked=true;
            return ctx.state==='running';
        },()=>false);}catch{return Promise.resolve(false);}
    }
    function unlockAudio(){const ctx=getCtx();if(ctx)sampleBank.prepare(ctx,document.documentElement.dataset.theme);return ctx?resumeContext(ctx):Promise.resolve(false);}
    function playSample(ctx,buffer,now){
        if(quietAudio()||ctx.state!=='running')return false;
        if(voices.size>=4)stopAudio();else for(const entry of voices)release(entry);
        const bus=ctx.createGain();bus.gain.value=.5;bus.connect(master);
        const entry={bus,nodes:[bus],sources:[],releasing:false};voices.add(entry);
        try{
            const source=ctx.createBufferSource();entry.sources.push(source);entry.nodes.push(source);
            source.buffer=buffer;source.connect(bus);
            source.addEventListener('ended',()=>dispose(entry),{once:true});
            source.start(ctx.currentTime+.004);
        }catch{release(entry,true);return false;}
        lastEvent=now;return true;
    }
    function playNotes(ctx,notes,now){
        if(quietAudio()||ctx.state!=='running')return false;
        if(voices.size>=4)stopAudio();else for(const entry of voices)release(entry);
        const bus=ctx.createGain();bus.gain.value=1;bus.connect(master);
        const entry={bus,nodes:[bus],sources:[],releasing:false};voices.add(entry);
        let remaining=notes.length;
        const t=ctx.currentTime+.004;
        try{
            for(const note of notes){
                const start=t+note.at,end=start+note.duration;
                const osc=ctx.createOscillator(),env=ctx.createGain();
                entry.sources.push(osc);entry.nodes.push(osc,env);
                osc.type=note.type;osc.frequency.setValueAtTime(note.hz,start);
                if(note.end)osc.frequency.exponentialRampToValueAtTime(note.end,end);
                env.gain.setValueAtTime(.0001,start);
                env.gain.exponentialRampToValueAtTime(note.gain,start+Math.min(note.attack,note.duration*.35));
                env.gain.exponentialRampToValueAtTime(.0001,end);
                osc.connect(env);env.connect(bus);
                osc.addEventListener('ended',()=>{if(--remaining===0)dispose(entry);},{once:true});
                osc.start(start);osc.stop(end+.012);
            }
        }catch{release(entry,true);return false;}
        lastEvent=now;return true;
    }
    function requestSound(name,preview=false){
        if(quietAudio())return false;
        const theme=document.documentElement.dataset.theme;
        const notes=soundNotes(name==='error'?'clear':name,theme);
        if(!notes.length)return false;
        const now=performance.now();
        if(!preview&&now-lastEvent<90)return false;
        const ctx=getCtx();if(!ctx)return false;
        const ticket=++generation;
        const pending=sampleBank.has(theme,name)?sampleBank.prepare(ctx,theme):null;
        const play=()=>{
            const buffer=sampleBank.get(ctx,theme,name);
            return (buffer&&playSample(ctx,buffer,performance.now()))||playNotes(ctx,notes,performance.now());
        };
        // Ordinary feedback never waits for a fetch. An explicit preview can wait briefly.
        if(ctx.state==='running'){
            if(!preview||!pending)return play();
            return new Promise(resolve=>{
                let settled=false;
                const finish=()=>{
                    if(settled)return;settled=true;clearTimeout(timer);
                    if(generation!==ticket||quietAudio()||ctx.state!=='running'||document.documentElement.dataset.theme!==theme){resolve(false);return;}
                    try{resolve(play());}catch{resolve(false);}
                };
                const timer=setTimeout(finish,250);
                pending.then(finish,finish);
            });
        }
        // Keep only the latest requested earcon, and never play it after a long autoplay wait.
        return new Promise(resolve=>{
            const timeout=setTimeout(()=>{if(generation===ticket)generation++;resolve(false);},500);
            resumeContext(ctx).then(ok=>{
                clearTimeout(timeout);
                if(!ok||generation!==ticket||performance.now()-now>500||quietAudio()){resolve(false);return;}
                try{resolve(document.documentElement.dataset.theme===theme&&play());}catch{resolve(false);}
            },()=>{clearTimeout(timeout);resolve(false);});
        });
    }
    function sfx(name,arg,preview=false){const result=requestSound(name,preview);return result!==false;}
    async function previewSound(name){return await requestSound(name,true);}
    function contextualAudio(event){
        if(!actx||!unlocked||quietAudio())return false;
        if(event==='restore')return sfx('save');
        if(!contextualEnabled||!['lesson-start','lesson-end','room-change','day-end'].includes(event))return false;
        return sfx(event);
    }
    function suspendAudio(){stopAudio();clearTimeout(idleTimer);if(actx?.state==='running')actx.suspend().catch(()=>{});}
    document.addEventListener('visibilitychange',()=>{if(document.hidden)suspendAudio();});
    window.addEventListener('pagehide',suspendAudio);
    function buzz(pattern){try{if(hapticsEnabled&&!document.hidden&&navigator.vibrate)navigator.vibrate(pattern);}catch{}}
    return {SND_KEY,SND_MODES,sfx,contextualAudio,buzz,stopAudio,updateAudioGain,quietAudio,unlockAudio,previewSound,
        get analyser(){return analyser;},get activeVoices(){return voices.size;},
        get soundMode(){return soundMode;},set soundMode(value){if(SND_MODES.includes(value)){soundMode=value;if(quietAudio())stopAudio();updateAudioGain();}},
        get audioVolume(){return audioVolume;},set audioVolume(value){if(Number.isFinite(value)){audioVolume=Math.max(0,Math.min(100,value));if(quietAudio())stopAudio();updateAudioGain();}},
        get hapticsEnabled(){return hapticsEnabled;},set hapticsEnabled(value){hapticsEnabled=Boolean(value);},
        get contextualEnabled(){return contextualEnabled;},set contextualEnabled(value){contextualEnabled=Boolean(value);}
    };
}
