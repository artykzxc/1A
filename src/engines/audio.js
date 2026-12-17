import {soundNotes,soundAllowed} from '../core/sonic-profile.js';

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
    let actx=null, master=null, analyser=null, idleTimer=0, resuming=false, lastEvent=-Infinity;
    const voices=new Set();
    const quietAudio=()=>!soundAllowed({hidden:document.hidden,mode:soundMode,volume:audioVolume});
    const level=()=>quietAudio()?0:audioVolume/100*(soundMode==='soft'?.25:.6);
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
    function stopAudio(){for(const entry of [...voices])release(entry,true);scheduleIdle();}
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
        if((actx.state==='suspended'||actx.state==='interrupted')&&!resuming){
            resuming=true;
            try{Promise.resolve(actx.resume()).catch(()=>{}).finally(()=>{resuming=false;if(quietAudio()&&actx?.state==='running')actx.suspend().catch(()=>{});});}catch{resuming=false;}
        }
        scheduleIdle();return actx;
    }
    function sfx(name,arg,preview=false){
        if(quietAudio())return false;
        const notes=soundNotes(name,document.documentElement.dataset.theme);
        if(!notes.length)return false;
        const now=performance.now();
        if(!preview&&now-lastEvent<90)return false;
        const ctx=getCtx();
        // A suspended context must not queue old interactions to play after unlocking.
        if(!ctx||ctx.state!=='running')return false;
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
    function contextualAudio(event){
        if(actx?.state!=='running'||quietAudio())return false;
        if(event==='restore')return sfx('save');
        if(!contextualEnabled||!['lesson-start','lesson-end','day-end'].includes(event))return false;
        return sfx(event);
    }
    function suspendAudio(){stopAudio();clearTimeout(idleTimer);if(actx?.state==='running')actx.suspend().catch(()=>{});}
    document.addEventListener('visibilitychange',()=>{if(document.hidden)suspendAudio();});
    window.addEventListener('pagehide',suspendAudio);
    function buzz(pattern){try{if(hapticsEnabled&&!document.hidden&&navigator.vibrate)navigator.vibrate(pattern);}catch{}}
    return {SND_KEY,SND_MODES,sfx,contextualAudio,buzz,stopAudio,updateAudioGain,quietAudio,getCtx,
        get analyser(){return analyser;},get activeVoices(){return voices.size;},
        get soundMode(){return soundMode;},set soundMode(value){if(SND_MODES.includes(value)){soundMode=value;if(quietAudio())stopAudio();updateAudioGain();}},
        get audioVolume(){return audioVolume;},set audioVolume(value){if(Number.isFinite(value)){audioVolume=Math.max(0,Math.min(100,value));if(quietAudio())stopAudio();updateAudioGain();}},
        get hapticsEnabled(){return hapticsEnabled;},set hapticsEnabled(value){hapticsEnabled=Boolean(value);},
        get contextualEnabled(){return contextualEnabled;},set contextualEnabled(value){contextualEnabled=Boolean(value);}
    };
}
