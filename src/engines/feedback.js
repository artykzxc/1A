// A small tactile vocabulary. No timer chains, screen-reader hacks or
// dependency on audio unlock. Vibration can still be refused by the OS.
const patterns=Object.freeze({
    touch:5,day:5,group:5,filter:5,attach:6,
    save:[7,24,11],done:12,undo:8,error:[16,38,16],
    'lesson-start':12,'lesson-end':8,'room-change':8,'day-end':18
});
export function createHaptics(enabled){
    let last='',until=0;
    function pulse(event){
        if(!enabled()||document.hidden||!Object.hasOwn(patterns,event))return false;
        const now=performance.now();
        const important=['save','done','undo','error'].includes(event);
        if(now<until&&(!important||event===last))return false;
        try{
            if(!navigator.vibrate||navigator.vibrate(patterns[event])===false)return false;
            last=event;until=now+(important?115:72);
            return true;
        }catch{return false;}
    }
    function cancel(){
        if(last){try{navigator.vibrate?.(0);}catch{}}
        last='';until=0;
    }
    return {pulse,cancel};
}

// One semantic instant. Neither interruption nor animation completion
// produces a second audio/haptic event.
export function createFeedback({visual,light,audio,haptic,hidden}){
    return function feedback(event,target){
        if(hidden()||!event)return;
        visual(event,target);
        // Session timings are informational, never an alarm.
        if(event==='day-ready'||event.startsWith('session-'))return;
        if(event!=='group')light?.(target);
        audio(event);
        if(Object.hasOwn(patterns,event))haptic(event);
    };
}
