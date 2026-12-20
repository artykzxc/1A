import assert from 'node:assert/strict';
import {E} from '../src/data/schedule.js';
import {createAcademicContext} from '../src/core/academic-context.js';
import {lessonTargetId} from '../src/core/academic-day.js';
import {createPersonalStore} from '../src/core/personal.js';
import {parseBackup,BACKUP_VERSION} from '../src/core/backup.js';
import {draftSession} from '../src/core/drafts.js';

const at=(day,hour=0,minute=0)=>new Date(2026,11,day,hour,minute);
let group=1;
const exceptions={};
const config={rows:E,group:()=>group,exception:key=>exceptions[key]};
const model=createAcademicContext(config);
for(group of [1,2]){
    const slotIds=new Set();
    for(let weekday=1;weekday<=6;weekday++){
        const day=model.view(at(20+weekday));
        const rows=E.filter(r=>r.d===weekday&&(!r.g||r.g===group));
        assert.equal(day.slots.length,rows.length);
        for(const row of rows){
            const t=at(20+weekday,row.h,25);
            const ctx=model.live(t);
            assert.equal(ctx.mode,'live');
            assert.equal(ctx.seconds,1500);
            assert.equal(ctx.currentRoom,row.r);
            assert.equal(ctx.current.item.s,row.s);
            assert.equal(ctx.current.reference.start,row.h);
            assert.equal(ctx.current.reference.end,row.h);
            assert.equal(ctx.current.id,lessonTargetId(ctx.current.reference));
            assert(!slotIds.has(ctx.current.id));slotIds.add(ctx.current.id);
            const card=model.view(t,t).cards.find(c=>c.state==='live');
            assert.equal(card.target,lessonTargetId(ctx.current.block));
            assert.equal(model.capture(t).choices[0].ref,ctx.current.reference);
            if(ctx.next?.date===ctx.date){
                const pause=model.live(at(20+weekday,row.h,50));
                assert.equal(pause.mode,ctx.next.hour===row.h+1?'break':'window');
                assert.equal(pause.previous.id,ctx.current.id);
                assert.equal(pause.next.id,ctx.next.id);
                assert.equal(pause.currentRoom,null);
                assert.equal(pause.nextRoom,ctx.next.room);
            }
        }
    }
    const monday=model.live(at(21,13,49));
    assert.equal(monday.nextRoom,'303');
    assert.equal(monday.transition.change,true);
    assert.equal(monday.transition.continuation,true);
    assert.equal(monday.nextDay.date,'2026-12-22');
    assert.deepEqual(model.capture(at(21,14,55)).choices.map(c=>c.ref.subject),group===1?['A','G']:['A','A']);
    assert.equal(model.live(at(24,15,55)).transition.change,false);
    assert.equal(model.live(at(24,15,55)).transition.continuation,true);
    assert.equal(model.live(at(26,23,59)).mode,'finished');
    assert.equal(model.live(at(27)).mode,'weekend');
    assert.equal(model.live(at(27)).next.date,'2026-12-28');
    assert.equal(model.live(at(28)).mode,'before');
    assert.equal(model.live(at(28)).previous,null);
}
group=1;
const window=model.live(at(23,15,10));
assert.equal(window.mode,'window');
assert.equal(window.window.minutes,50);
assert.equal(window.gap.duration,70);
assert.equal(window.seconds,3000);
assert.equal(model.view(at(23)).gaps.find(g=>g.kind==='window').duration,70);
const calendar=createAcademicContext({...config,calendar:{holidays:['2026-12-21'],end:'2026-12-22'}});
assert.equal(calendar.live(at(21)).nextDay.date,'2026-12-22');
assert.equal(calendar.view(at(21)).cards.length,0);
assert.deepEqual(calendar.subject('A',at(21)).upcoming,[]);
assert.equal(calendar.live(at(22,23)).nextDay,null);

const semester='term',adapter=()=>({read(){return this.value;},write(v){this.value=v;}});
const mirror={...adapter(),textOnly:true},store=createPersonalStore({semester,subjects:['A'],primary:adapter(),mirror});
await store.ready;
const now=at(21,14,10);
const sourceLesson=model.capture(now).choices[0].ref,dueLesson=model.subject('A',now).upcoming[0];
assert.deepEqual([sourceLesson.start,dueLesson.start,dueLesson.end],[14,16,17]);
const hw=await store.saveHomework('A',{title:'Обход дерева',sourceLesson,dueLesson,dueDate:dueLesson.date});
await store.saveNote('A','Вопрос',undefined,[],[],sourceLesson);
await store.saveMaterial('A',{title:'Схема',sourceLesson,documents:[{name:'tree.txt',size:4,data:'dGVzdA=='}]});
assert(!JSON.stringify(mirror.value).includes('dGVzdA=='));
exceptions['2026-12-21|1-1-16-A']={status:'cancelled'};
model.invalidate();
assert.equal(model.live(at(21,16,15)).mode,'window');
assert.equal(model.live(at(21,16,15)).window.minutes,105);
assert.equal(model.view(at(21)).cancelled.size,1);
assert.equal(model.subject('A',now).upcoming[0].date,'2026-12-28');
await store.saveHomework('A',{done:true},hw.id);
assert.equal(store.list().homework[0].dueLesson.start,16);
const snapshot=store.snapshot();
const fresh=createPersonalStore({semester,subjects:['A'],primary:adapter()});
await fresh.ready;
const parse=(version,personal)=>parseBackup(JSON.stringify({version,semester,settings:{},notes:{},attendance:{},personal}),
    {semester,validatePersonal:fresh.validateBackup});
for(const version of [1,2,3,4,5,6]){
    const legacy=parse(version,{...snapshot,version:4});
    if(version<3)assert.equal(legacy.personal,null);
    else{
        assert.equal(legacy.personal.version,5);
        assert.equal(legacy.personal.homework[0].sourceLesson,undefined);
        assert.deepEqual(legacy.personal.homework[0].dueLesson,hw.dueLesson);
    }
}
for(let i=0;i<2;i++)await fresh.restoreBackup(parse(BACKUP_VERSION,snapshot).personal);
assert.deepEqual(fresh.snapshot(),snapshot);
for(const type of ['homework','notes','materials']){
    assert.deepEqual(fresh.list()[type][0].sourceLesson,sourceLesson);
    const broken=structuredClone(snapshot);
    broken[type][0].sourceLesson.end=17;
    assert.throws(()=>parse(BACKUP_VERSION,broken));
}
await fresh.removeHomework('A',hw.id);
assert(!fresh.snapshot().homework[0].sourceLesson);
console.log('Academic context: all slots in both groups, rooms, windows, references, holidays, midnight, cancellations and v1–7 backups OK');

const calls=[],media={photos:[],documents:[]};
let fail=true;
const session=draftSession({
    async write(id,rev,data,files){if(fail)throw Error('quota');calls.push([rev,data.body,!!files]);return rev+1;},
    async remove(id,rev){calls.push(['delete',rev]);}
},null,()=>{});
await session.save({...media,body:'a'});
assert.equal(session.status,'error');
fail=false;
void session.save({...media,body:'b'});
void session.save({...media,body:'c'});
void session.save({...media,body:'d',photos:[{}]});
await session.remove();
assert.deepEqual(calls,[[0,'b',true],[1,'c',false],[2,'d',true],['delete',3]]);
console.log('Drafts: failed transaction, ordered retry, media isolation and deletion OK');
