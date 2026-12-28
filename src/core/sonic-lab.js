// Studio only. Derive an audition from the selected recording in a new
// AudioBuffer. Nothing here is installed as an app sound or written to disk.
export function renderLab(ctx,classic,theme){
    const dry=classic.getChannelData(0),rate=classic.sampleRate;
    const space=theme==='transcendence',wood=theme==='requiem';
    const frames=space?dry.length+Math.round(.132*rate):
        wood?dry.length+Math.round(.024*rate):Math.floor(dry.length*.88);
    const result=ctx.createBuffer(space?2:1,frames,rate);
    const left=result.getChannelData(0),right=space?result.getChannelData(1):left;
    let energy=0,peak=0;
    for(const x of dry){energy+=x*x;peak=Math.max(peak,Math.abs(x));}
    if(!peak)return result;
    const delay=ms=>Math.round(ms*rate/1000);
    if(space){
        // A centred direct sound and sparse, asymmetric early reflections.
        // Both channels keep the same polarity when folded to a phone speaker.
        left.set(dry);right.set(dry);
        for(const [ms,l,r] of [[19,.27,.06],[31,.06,.26],[57,.15,.22],[89,.15,.06],[129,.04,.09]]){
            const offset=delay(ms);
            for(let i=0;i<dry.length;i++){
                left[i+offset]+=dry[i]*l;
                right[i+offset]+=dry[i]*r;
            }
        }
    }else if(wood){
        // Soft mallet, a little second harmonic with DC removed, short body.
        const a=delay(11),b=delay(23),attack=delay(9);
        let body=0,dc=0;
        for(let i=0;i<dry.length;i++){
            const x=dry[i]/peak;
            dc+=.025*(x*x-dc);
            body+=.31*(x+.32*(x*x-dc)-body);
            left[i]+=body*Math.min(1,i/attack);
            left[i+a]+=body*.21;
            left[i+b]+=body*.12;
        }
    }else{
        // A bright third partial at the attack, then a more precise release.
        const release=delay(14);
        for(let i=0;i<frames;i++){
            const x=dry[i]/peak;
            left[i]=x*(.77+.65*x*x)*(1-.54*i/frames)*Math.min(1,(frames-i)/release);
        }
    }
    // Match energy, not peaks, so the A/B choice isn't a louder-is-better test.
    let wet=0,maximum=0;
    for(let i=0;i<frames;i++){
        wet+=(left[i]**2+right[i]**2)/2;
        maximum=Math.max(maximum,Math.abs(left[i]),Math.abs(right[i]));
    }
    const gain=Math.min(Math.sqrt(energy/wet),.75/maximum);
    for(let i=0;i<frames;i++){
        left[i]*=gain;
        if(space)right[i]*=gain;
    }
    return result;
}
