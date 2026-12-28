import {motionProfile} from './motion-policy.js';

// One foreground cue plus a short release. The trims precede the user's
// volume control. No compressor, queued melodies or look-ahead latency.
const channels = {
    navigation: {rank:1, sample:.42, synth:1.8, quiet:.62},
    selection:  {rank:1, sample:.52, synth:2,   quiet:.62},
    action:     {rank:2, sample:.50, synth:2.3, quiet:.82},
    lesson:     {rank:3, sample:.36, synth:2.2, quiet:.86},
    commit:     {rank:4, sample:.50, synth:2.5, quiet:1},
    warning:    {rank:4, sample:.58, synth:2.4, quiet:1}
};
const categories = {
    route:'navigation', open:'navigation', close:'navigation', turn:'navigation',
    day:'selection', group:'selection', filter:'selection', touch:'selection',
    theme:'action', accent:'action', attach:'action', capture:'action', on:'action', soft:'action',
    'lesson-start':'lesson', 'lesson-end':'lesson', 'room-change':'lesson', 'day-end':'lesson',
    save:'commit', done:'commit', undo:'commit', win:'commit',
    error:'warning', clear:'warning', notification:'warning'
};

// Relative dB corrections for the three *recordings of the same event*.
// Rounded from the maximum 400 ms momentary loudness of the zero-padded
// Classic clips (Eclipse, Requiem, Transcendence). Keep inter-event dynamics.
const trims = {
    touch:[.5,.5,-1], route:[-.6,.9,-.3], turn:[-.5,.3,.3],
    save:[-.1,.3,-.1], done:[-.3,-.1,.3], undo:[.3,.3,-.5],
    'lesson-start':[.5,-.5,.1], 'lesson-end':[.3,-.3,0],
    attach:[.2,.1,-.2], error:[0,-.2,.3], theme:[.5,.1,-.6]
};
// Short oscillator envelopes carry less energy than the recordings.
// Match their first/cold playback in the same 400 ms measurement window.
const synthTrims={touch:4.4,route:1.7,turn:7.6,save:-.2,done:3,undo:-.2,
    'lesson-start':-.8,'day-end':-1,attach:4.9,error:3.6,theme:-.2};
export function sonicCue(name,theme,preview=false){
    if(!Object.hasOwn(categories,name))return null;
    const category=categories[name],channel=channels[category];
    const index=theme==='requiem'?1:theme==='transcendence'?2:0;
    const db=trims[name]?.[index]??0;
    const synthDb=[3.1,.8,0][index]+(synthTrims[name]??0);
    const {micro,step}=motionProfile(theme);
    return {name,theme,preview,category,rank:preview?4:channel.rank,
        sample:channel.sample*10**(db/20),synth:channel.synth*10**(synthDb/20),quiet:channel.quiet,
        cooldown:channel.rank===1?micro*.8:step};
}

// Also compare against a cue waiting for Web Audio to resume. Navigation
// must never invalidate a save ticket. Done → undo is a deliberate reversal.
export function canPlay(next,previous,elapsed,active){
    if(!previous||next.preview)return true;
    if(previous.preview)return !active||next.rank>=previous.rank;
    if(active&&next.rank<previous.rank)return false;
    if(next.name==='theme'&&next.theme!==previous.theme)return true;
    if(next.name===previous.name)return elapsed>=next.cooldown;
    return next.rank!==1||previous.rank!==1||elapsed>=next.cooldown;
}
