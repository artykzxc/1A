import assert from 'node:assert/strict';
import {createAcademicContext} from '../src/core/academic-context.js';
import {personalCodec} from '../src/core/personal.js';
import {parseBackup} from '../src/core/backup.js';
import {E} from '../src/data/semesters/semester-03.js';
import {activeSemester} from '../src/data/semester.js';

const model=(group=1,calendar={},rows=E)=>createAcademicContext({rows,group:()=>group,calendar});
const now=new Date('2026-12-21T14:16:00');
const first=model(),second=model(2);
const current=first.live(now).current;
const previous={date:'2026-12-14',group:1,subject:'A',kind:'с',start:16,end:17};
assert.deepEqual(first.previousLesson(current.reference,now),previous);
assert.deepEqual(first.previousLesson(current.block,now),previous);
assert.deepEqual(second.previousLesson(second.live(now).current.block,now),
    {...previous,group:2,date:'2026-12-17',start:17});
assert.deepEqual(second.previousLesson(current.block,now),previous); // source group survives UI switch
const seminar={...previous,date:'2026-12-21'};
assert.deepEqual(first.previousLesson(seminar,now),previous); // lecture still running
assert.deepEqual(first.previousLesson(seminar,new Date('2026-12-21T14:50:00')),current.block);
assert.deepEqual(first.previousLesson(seminar,new Date('2026-12-21T17:10:00')),current.block);
assert.deepEqual(first.previousLesson(previous,now),{...current.block,date:previous.date});
assert.deepEqual(model(1,{holidays:[previous.date]}).previousLesson(current.block,now),
    {...previous,date:'2026-12-07'});
assert.equal(model(1,{start:'2026-12-15'}).previousLesson(current.block,now),null);
assert.equal(model(1,{},E.filter(r=>r.s!=='A')).previousLesson(current.block,now),null);

// A timetable edit does not invalidate the personal document or infer a source.
const semester=activeSemester.id,codec=personalCodec(semester,['A']);
const stamp='2026-12-01T00:00:00.000Z';
const common={id:'entry',subject:'A',createdAt:stamp,updatedAt:stamp,deleted:false};
const material={...common,title:'Курс',url:'',body:'План'};
const doc={...codec.empty(),materials:[material],notes:[{...common,body:'Текст'}],
    homework:[{...common,title:'Задача',sourceLesson:current.reference,dueLesson:seminar,dueDate:seminar.date,done:false}]};
function restore(fields){
    const personal={...doc,materials:[{...material,...fields}]};
    return parseBackup(JSON.stringify({version:7,semester,settings:{},notes:{},attendance:{},personal}),
        {semester,validatePersonal:codec.validate}).personal;
}
assert.deepEqual(restore(),doc);
assert.deepEqual(restore({pinned:false}),doc);
assert.equal(restore({pinned:true}).materials[0].pinned,true);
assert.equal(restore({deleted:true,pinned:true}).materials[0].pinned,undefined);
assert.throws(()=>restore({pinned:'false'}),/закрепление/);
console.log('[ OK ] Academic Continuation · groups, blocks, calendar, saved references and pins');
