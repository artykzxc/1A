// Short, deterministic synth fallbacks. Recordings remain in the Classic bank.
const PROFILES = Object.freeze({
    almighty: Object.freeze({name:'Eclipse', character:'Кристалл · точная атака', type:'triangle', pitch:0.9, gain:0.19, attack:0.008, length:1}),
    requiem: Object.freeze({name:'Requiem', character:'Дерево · тёплый отклик', type:'sine', pitch:1.15, gain:0.21, attack:0.006, length:0.9}),
    transcendence: Object.freeze({name:'Transcendence', character:'Пространство · мягкое эхо', type:'sine', pitch:0.78, gain:0.22, attack:0.014, length:1.15})
});
// Each note: frequency, offset, duration, relative volume; optional end frequency.
const RECIPES = {
    turn:[[510,0,.048,.23,394]],
    attach:[[494,0,.055,.31],[740,.038,.068,.23]],
    capture:[[440,0,.065,.34,554],[659,.045,.075,.30]],
    'room-change':[[784,0,.085,.4],[587,.085,.135,.4,659]],
    route:[[480,0,.075,.55,620]], day:[[620,0,.065,.5]], group:[[440,0,.075,.55],[660,.065,.1,.42]],
    filter:[[560,0,.055,.45,460]], open:[[380,0,.095,.48,600]], close:[[600,0,.075,.42,380]],
    touch:[[530,0,.045,.36]], accent:[[660,0,.07,.5],[880,.055,.09,.4]],
    theme:[[440,0,.12,.55],[660,.075,.15,.4]], save:[[523,0,.095,.65],[784,.075,.145,.48]],
    done:[[587,0,.08,.48],[880,.052,.11,.39]], undo:[[660,0,.07,.48],[440,.065,.11,.4]],
    clear:[[480,0,.1,.5,300]], notification:[[660,0,.12,.6],[880,.12,.16,.5]],
    'lesson-start':[[523,0,.12,.6],[784,.11,.16,.5]], 'lesson-end':[[784,0,.1,.55],[523,.1,.16,.45]],
    'day-end':[[523,0,.1,.6],[659,.09,.12,.5],[784,.18,.17,.42]],
    win:[[523,0,.1,.6],[659,.09,.12,.5],[784,.18,.17,.42]], on:[[600,0,.08,.5],[800,.07,.11,.4]],
    soft:[[600,0,.075,.42]]
};
export function sonicProfile(theme){return Object.hasOwn(PROFILES,theme)?PROFILES[theme]:PROFILES.almighty;}
export function soundNotes(event,theme){
    const profile=sonicProfile(theme);
    if(!Object.hasOwn(RECIPES,event))return [];
    return RECIPES[event].map(([hz,at,duration,gain,end])=>({hz:hz*profile.pitch,at,duration:duration*profile.length,gain:gain*profile.gain,end:end?end*profile.pitch:undefined,type:profile.type,attack:profile.attack}));
}
export function soundAllowed({hidden=false,mode='soft',volume=65,contextual=false,automatic=false}={}){
    return !hidden && (mode==='on'||mode==='soft') && Number.isFinite(volume) && volume>0 && (!automatic||contextual);
}
