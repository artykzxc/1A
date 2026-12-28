import {motionOff,lowFX} from './performance.js';

// Each bar is the largest absolute PCM sample in its time bin (both channels).
// The cursor follows the Web Audio clock, including the voice's start offset.
export function studioWave(canvas,audio){
    const ctx=canvas.getContext('2d');
    const {width,height}=canvas,middle=height/2;
    const bars=new Float32Array(110),samples=new Uint8Array(256);
    let frame=0,previous=0;

    function clear(){
        cancelAnimationFrame(frame);frame=0;
        ctx?.clearRect(0,0,width,height);
    }
    function show(buffer,voice=null){
        clear();
        if(!ctx)return;
        const color=getComputedStyle(canvas).color;
        bars.fill(0);
        if(buffer){
            for(let ch=0;ch<buffer.numberOfChannels;ch++){
                const pcm=buffer.getChannelData(ch);
                for(let i=0;i<pcm.length;i++){
                    const bin=Math.floor(i*bars.length/pcm.length);
                    bars[bin]=Math.max(bars[bin],Math.abs(pcm[i]));
                }
            }
        }
        const scale=(middle-4)/Math.max(.1,...bars);
        function plot(position){
            ctx.clearRect(0,0,width,height);
            ctx.fillStyle=color;
            const step=width/bars.length;
            bars.forEach((amplitude,index)=>{
                if(!amplitude)return;
                const h=Math.max(1,Math.round(amplitude*scale));
                ctx.globalAlpha=position==null ? .78 : index/bars.length<position ? 1 : .35;
                ctx.fillRect(index*step+1,middle-h,step-2,h*2);
            });
            ctx.globalAlpha=1;
            if(position!=null)ctx.fillRect(Math.round(width*position),0,2,height);
        }
        const interval=lowFX()?50:1000/30;
        function tick(now){
            if(voice!==audio.preview||motionOff()){
                frame=0;
                if(buffer)plot(null);
                return;
            }
            if(now-previous>=interval){
                previous=now;
                if(buffer)plot(Math.max(0,Math.min(1,(audio.currentTime-voice.start)/voice.duration)));
                else if(audio.analyser){
                    // No sample exists for a synth cue. Show the real live trace.
                    audio.analyser.getByteTimeDomainData(samples);
                    ctx.clearRect(0,0,width,height);
                    ctx.strokeStyle=color;ctx.lineWidth=3;ctx.beginPath();
                    samples.forEach((v,i)=>ctx.lineTo(i*width/(samples.length-1),middle+(v-128)*1.5));
                    ctx.stroke();
                }
            }
            frame=requestAnimationFrame(tick);
        }
        if(buffer)plot(null);
        if(voice&&!motionOff())frame=requestAnimationFrame(tick);
    }
    return {show,clear};
}
