// A published start is an instant. It has no inferred end, duration, occupancy
// or attendance. The academic clock stays in Bishkek even on a phone abroad.
export const SESSION_ZONE='Asia/Bishkek';
export const sessionKinds=Object.freeze({consultation:'консультация',exam:'экзамен'});
export const isSessionEvent=ref=>ref?.kind==='exam'||ref?.kind==='consultation';
const pad=n=>String(n).padStart(2,'0');
export const startLabel=ref=>pad(ref.start)+':'+pad(ref.minute??0);
export const startMinutes=ref=>ref?ref.start*60+(ref.minute??0):1440;
const dateFormat=new Intl.DateTimeFormat('en',{timeZone:SESSION_ZONE,year:'numeric',month:'2-digit',day:'2-digit'});
export function sessionDate(now=new Date()){
    const parts=Object.fromEntries(dateFormat.formatToParts(now).map(part=>[part.type,part.value]));
    return [parts.year,parts.month,parts.day].join('-');
}
export const shortDate=date=>date.slice(5).split('-').reverse().join('.');
export const sessionLabel=ref=>shortDate(ref.date)+' · '+startLabel(ref);

// The supplied 2027 timetable uses UTC+06. Verify the offset against the
// named zone for every published event at ingestion. Saved deadlines retain
// their original start independently of any further timetable changes.
export const startsAt=ref=>Date.parse(ref.date+'T'+startLabel(ref)+':00+06:00');

export function formatSessionCountdown(seconds){
    if(seconds>=86400)return Math.floor(seconds/86400)+' д '+Math.floor(seconds%86400/3600)+' ч';
    return [Math.floor(seconds/3600),Math.floor(seconds%3600/60),seconds%60].map(pad).join(':');
}

export function sessionClock(events,now,group){
    const date=sessionDate(now);
    const today=events.filter(event=>event.date===date);
    const previous=events.filter(event=>event.at<=now).at(-1)??null;
    const next=events.find(event=>event.at>now)??null;
    // Only flag the printed minute itself. Never call an event "in progress".
    const starting=previous&&now-previous.at<60000?previous:null;
    const focus=starting??next;
    return {
        session:true,group,date,today,previous,next,starting,focus,
        mode:starting?'session-start':next?'session-next':'session-last',
        current:null,window:null,gaps:[],gap:null,transition:null,
        nextExam:events.find(event=>event.kind==='exam'&&event.at>now)??null,
        seconds:next?Math.ceil((next.at-now)/1000):null
    };
}

export function sessionCapture(ctx){
    const {focus,today,previous}=ctx;
    // Today's starts are explicit choices, never an assertion that the student
    // attended a consultation or received an assignment there.
    const suggested=focus??previous;
    return {suggested:suggested?.subject,manual:true,
        choices:today.map(event=>({label:event.kind==='exam'?'Экзамен':'Консультация',ref:event.reference}))};
}
