import assert from 'node:assert/strict';
import {winter,winterSchedule} from '../src/data/winter-session.js';
import data from '../docs/1a-winter-session-2027.json' with {type:'json'};
import {S,E} from '../src/data/schedule.js';
import {createAcademicContext} from '../src/core/academic-context.js';
import {sessionDate} from '../src/core/session-events.js';
import {lessonLabel,isHomeworkOverdue} from '../src/core/lesson-deadlines.js';
import {sessionSnapshot,scheduleShareText} from '../src/core/schedule-sharing.js';
import {personalCodec} from '../src/core/personal.js';
import {backupVersion,parseBackup} from '../src/core/backup.js';
import {relationManifest} from '../src/core/storage/relations.js';
import {fileManifest} from '../src/core/storage/vault.js';

// Original PDF day numbers shifted by 14 calendar days.
const date=(day,time="00:00:00")=>{
    const iso=new Date(Date.UTC(2027,0,Number(day)+14))
        .toISOString().slice(0,10);
    return new Date(iso+"T"+time+"+06:00");
};
assert.equal(sessionDate(date(17)),'2027-01-31');
assert.equal(winter.dates.length,13);
assert.equal(winter.forGroup(3),undefined);
// Independent transcription of the printed PI rows, pp. 4–5, in source order.
const rows=['TI 16 15 18 13','IB 11 15 12 13','AY 21 16 22 13','DG 22 15 23 13',
    'AV 14 15 15 13','A 12 15 13 13','ST 18 15 19 13','SO 15 15 16 13','G 20 15 21 14','IY 13 15 14 13'];
const ids=new Set();
for(const group of [1,2]){
    const period=winter.forGroup(group);
    let selected=null;
    const context=createAcademicContext({rows:E,group:()=>group,session:()=>selected});
    const regular=context.view(date(12),date(12));
    selected=period;
    assert.equal(period.events.length,20);
    assert.deepEqual(period.pairs.map(p=>p.subject).sort(),Object.keys(S).sort());
    for(const row of rows){
        const [code,d,h,e,t]=row.split(' ');
        const {consultation,exam}=period.pair(code);
        assert.equal(consultation.at,+date(d,h+':00:00'));
        assert.equal(exam.at,+date(e,t+':00:00'));
        assert.equal(consultation.room,null);
        assert.equal(exam.room,'405');
        assert.equal(exam.sourcePage,code==='IY'?5:4);
        for(const event of [consultation,exam]){
            assert.equal(event.group,group);
            assert.equal(event.end,null);
            assert(!ids.has(event.id));ids.add(event.id);
            const before=context.live(new Date(event.at-1));
            assert.equal(before.seconds,1);
            assert.equal(before.next,event);
            assert.equal(context.live(new Date(event.at)).starting,event);
            const after=context.live(new Date(event.at+60000));
            assert.equal(after.starting,null);
            assert.equal(after.current,null);
            assert.equal(after.window,null);
            assert.equal(after.previous,event);
            assert(!lessonLabel(event.reference).includes('–'));
            const item={dueDate:event.date,dueLesson:event.reference};
            assert(!isHomeworkOverdue(item,new Date(event.at-1)));
            assert(isHomeworkOverdue(item,new Date(event.at)));
        }
    }
    assert.equal(context.live(date(10)).next.subject,'IB');
    assert.equal(context.live(date(17)).next.subject,'TI');
    assert.equal(context.live(date(24)).focus,null);
    assert.equal(context.view(date(17)).total,0);
    assert.equal(context.capture(date(12)).manual,true);
    assert.equal(context.subject('A',date(12)).upcoming.length,2);
    const text=scheduleShareText(sessionSnapshot(period));
    assert.equal(text.match(/ · экзамен · /g).length,10);
    assert.equal(text.match(/ · консультация · аудиторию уточните/g).length,10);
    assert(!/undefined|null|:50|ПИоч-/.test(text));
    selected=null;
    assert.deepEqual(context.view(date(12),date(12)),regular);
}
const bad=structuredClone(data);bad.subjects[0].exam.end='13:50';
assert.throws(()=>winterSchedule(bad));
const semester='2026-2027-03',codec=personalCodec(semester,Object.keys(S));
const {exam,consultation}=winter.forGroup(2).pair('AY');
const stamp=date(11).toISOString();
const task={id:'a',subject:'AY',done:false,title:'Повторить',dueDate:exam.date,deleted:false,
    sourceLesson:consultation.reference,dueLesson:exam.reference,createdAt:stamp,updatedAt:stamp};
const doc={...codec.empty(),homework:[task]};
const payload={...doc,fileManifest:await fileManifest([]),relationManifest:await relationManifest(doc)};
const parse=version=>parseBackup(JSON.stringify({version,semester,settings:{},attendance:{},notes:{},personal:payload}),
    {semester,validatePersonal:codec.validate});
assert.equal(backupVersion(payload),9);
assert.deepEqual(parse(9).personal,doc);
assert.throws(()=>parse(8));
assert.throws(()=>codec.validateItem('homework',{...task,dueLesson:{...task.dueLesson,end:13}}));
assert.throws(()=>codec.validateItem('homework',{...task,dueLesson:{...task.dueLesson,minute:60}}));
const changed=structuredClone(doc);changed.homework[0].dueLesson.minute=5;
assert.notEqual(await relationManifest(changed),payload.relationManifest);
console.log('[ OK ] Winter · shifted PDF rows, both groups, Bishkek, point events, sharing, deadlines and v9');
