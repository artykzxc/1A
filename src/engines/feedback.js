// One semantic instant. Preferences stay independent: motion may be disabled
// while sound is on (and vice versa). Never wait for playback or animation.
const patterns=Object.freeze({
    'lesson-start':12,'lesson-end':8,'room-change':8,'day-end':18,
    done:12,undo:8,save:8,attach:6
});
export function createFeedback({visual,light,audio,haptic,hidden}){
    return function feedback(event,target){
        if(hidden()||!event)return;
        visual(event,target);
        // Group already has a click sound. The winter timetable lists starts
        // only; its visual cues are not alarms or inferred end-of-event signals.
        if(event==='group'||event==='day-ready'||event.startsWith('session-'))return;
        light?.(target);
        audio(event);
        if(Object.hasOwn(patterns,event))haptic(patterns[event]);
    };
}
