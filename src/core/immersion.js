// Keep the persisted 4.0 quality keys. The current ceiling is local to this
// page and never changes the user's setting, the motion profile or the sound.
const levels=['minimal','essential','balanced','immersive'];
export const qualityModes=['auto','lite','essential','balanced','cinematic'];

export function immersionLevel({quality='auto',off=false,compact=false,constrained=false,ceiling=3}={}){
    if(off||quality==='lite')return levels[0];
    const wanted=quality==='essential'?1:quality==='balanced'?2:
        quality==='cinematic'?3:compact||constrained?2:3;
    return levels[Math.min(wanted,ceiling)];
}

// Sample an actual transition, never idle time or a permanent FPS meter.
// A single late frame (e.g. first use of a font) cannot lower the ceiling.
// Deliberately accept a stable 30 Hz display at balanced detail.
export const frameSampleSize=14;
export function createFrameGuard(){
    let ceiling=3,slow=0,stable=0,changed=-Infinity;
    return {
        get ceiling(){return ceiling;},
        sample(deltas,now){
            if(deltas.length>frameSampleSize||deltas.some(ms=>ms<=0||ms>250||!Number.isFinite(ms)))return false;
            const strained=deltas.filter(ms=>ms>(ceiling===3?28:40)).length>=5;
            // A very slow transition can end before all 14 frames arrive.
            if(deltas.length<frameSampleSize&&!strained)return false;
            const smooth=deltas.filter(ms=>ms<=(ceiling===1?35:21)).length>=13;
            slow=strained?slow+1:0;
            stable=smooth?stable+1:0;
            const elapsed=now-changed;
            if(slow>=2&&ceiling>1&&elapsed>=3000)ceiling--;
            else if(stable>=3&&ceiling<3&&elapsed>=15000)ceiling++;
            else return false;
            changed=now;
            slow=stable=0;
            return true;
        }
    };
}
