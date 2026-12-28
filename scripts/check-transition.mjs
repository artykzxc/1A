import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readPackage,parseTable,pretty,writeTemplate} from './semester/format.js';
import {validate} from './semester/validate.js';
import {changePackage,current,compatibility,legacy,readState,token} from './semester/state.js';
import {compileSemester} from '../src/data/academic-package.js';
import {createAcademicContext} from '../src/core/academic-context.js';
import {isHomeworkOverdue,lessonTime} from '../src/core/lesson-deadlines.js';
import {backupVersion,parseBackup} from '../src/core/backup.js';
import {personalCodec} from '../src/core/personal.js';
import {relationManifest} from '../src/core/storage/relations.js';
import {fileManifest} from '../src/core/storage/vault.js';

const iv=readPackage('academic/semester-04'),fixture=readPackage('tests/fixtures/semester-synthetic.json');
assert.deepEqual(validate(iv).errors,[]);
assert(validate(iv).pending.length);
assert.deepEqual(iv.totals,{subjects:10,assessments:11,credits:30});
assert.equal(new Set(iv.subjects.map(s=>s.icon)).size,10);
assert.deepEqual(iv.assessments.filter(a=>a.subject==='CSHARP').map(a=>a.credits),[5,0]);
assert.equal(iv.assessments.find(a=>a.subject==='PRACT').form,'Курс/пр');
assert(!iv.lessons.length&&!iv.events.length&&!iv.teachers.length&&!iv.rooms.length&&!iv.groups.length);
assert.deepEqual(validate(fixture).errors,[]);
const copy=(fn,orig=fixture)=>{const p=structuredClone(orig);fn(p);return p;};
for(const fn of [
    p=>p.subjects.push(p.subjects[0]),p=>p.groups.push(p.groups[0]),p=>p.lessons[0].teacher='unknown',
    p=>p.lessons[0].subject='UNKNOWN',p=>p.lessons[0].room='missing',p=>p.lessons[0].groups=[6],
    p=>p.lessons[0].start='25:06',p=>p.lessons[0].end='09:15',p=>p.lessons[0].groups=[1,1],
    p=>p.lessons[3].end='09:16',p=>p.lessons[2].date='2027-02-22',p=>p.lessons[2].date='2027-02-31',
    p=>p.lessons[1].weeks=[91],p=>p.lessons[2].weekday=4,p=>p.periods[0].start='2027-03-25',
    p=>p.calendar.end='2027-03-01',p=>p.calendar.weekOne='2027-02-07',p=>p.calendar.start='2027-01-01',
    p=>p.assessments[0].credits=0,p=>p.subjects[0].name='<article>',p=>p.lesson=[],p=>delete p.groups,
    p=>delete p.lessons[0].period,p=>p.subjects[0].source='???',p=>p.lessons[2].groups=null,
    p=>p.events=[null],p=>p.subjects[0].id='__proto__',p=>delete p.format,p=>p.format=2
])assert(validate(copy(fn)).errors.length,String(fn));

const term=compileSemester(fixture);
const model=createAcademicContext({rows:term.data.E,calendar:term.calendar,group:()=>7});
const at=(date,time)=>new Date(date+'T'+time+':00');
const first=at('2027-02-08','09:15');
assert.equal(model.live(at('2027-02-08','09:14')).mode,'break');
const ctx=model.live(first);
assert.equal(ctx.current.room,'Тест X');assert.equal(ctx.seconds,80*60);
assert.equal(ctx.nextRoom,'Тест Y');assert(ctx.transition.change);
assert.equal(ctx.total,3);assert.equal(ctx.remainingMinutes,125);
assert.equal(model.view(first).cards.length,3);
assert.equal(model.view(at('2027-02-15','09:00')).total,0);
assert.equal(model.view(at('2027-02-22','09:00')).total,0);
assert.equal(model.view(at('2027-03-08','09:00')).total,2);
assert.equal(model.view(at('2027-03-29','09:00')).total,0);
assert.equal(model.live(at('2027-03-29','09:00')).seconds,null);
assert.equal(model.previousLesson(ctx.current.reference,first).lessonId,'lab');
assert.equal(lessonTime(ctx.current.block),'09:15–10:35');
assert.equal(model.subject('ALG4',at('2027-02-08','09:12')).upcoming[0].minute,15);
const without=createAcademicContext({rows:compileSemester(iv).data.E,group:()=>null});
assert.equal(without.live(first).seconds,null);assert.equal(without.view(first).total,0);
assert.equal(without.subject('CSHARP',first).upcoming.length,0);

const session=copy(p=>{
    p.periods.push({id:'exams',type:'session',start:'2027-03-21',end:'2027-03-28',source:'fixture'});
    p.events.push({id:'point',subject:'ALG4',groups:[7],period:'exams',kind:'exam',date:'2027-03-22',start:'12:35',source:'fixture'});
});
assert.deepEqual(validate(session).errors,[]);
assert(validate(copy(p=>p.events[0].end='13:00',session)).errors.length);
assert(validate(copy(p=>p.events.push({...p.events[0],id:'clash',subject:'ROB'}),session)).errors.length);
const period=compileSemester(session).session;
assert.equal(period.forGroup(1),undefined);
const point=period.forGroup(7).pair('ALG4').exam;
assert.equal(point.end,null);assert.equal(point.room,null);
assert.equal(point.at,Date.parse('2027-03-22T12:35:00+06:00'));

const codec=personalCodec(term.id,Object.keys(term.data.S)),doc=codec.empty();
const common={subject:'ALG4',createdAt:first.toISOString(),updatedAt:first.toISOString(),deleted:false};
const task={...common,id:'task',title:'Тест',done:false,sourceLesson:ctx.current.reference,dueLesson:ctx.current.block,dueDate:ctx.date};
doc.homework.push(task);
doc.notes.push({...common,id:'note',body:'Тест',sourceLesson:point.reference});
assert(!isHomeworkOverdue(task,new Date(+first-1)));assert(isHomeworkOverdue(task,first));
const payload={...doc,relationManifest:await relationManifest(doc),fileManifest:await fileManifest([])};
const parse=version=>parseBackup(JSON.stringify({version,semester:term.id,personal:payload,notes:{},attendance:{},settings:{}}),
    {semester:term.id,validatePersonal:codec.validate});
assert.equal(backupVersion(payload),10);
assert.deepEqual(parse(10).personal,doc);assert.throws(()=>parse(9));
assert.throws(()=>codec.validateItem('homework',{...task,dueLesson:{...task.dueLesson,endMinute:61}}));
assert.notEqual(await relationManifest(copy(p=>p.homework[0].dueLesson.minute++,doc)),payload.relationManifest);

// Filesystem operations are deliberately limited to an isolated temporary root.
const root=mkdtempSync(join(tmpdir(),'1a-semester-'));
const dir=join(root,'tables');
writeTemplate(dir,fixture);
assert.deepEqual(readPackage(dir),fixture);
assert.deepEqual(parseTable('\uFEFFid;name;source\r\n1;"ПИ, ""А""";p\r\n','groups'),[{id:'1',name:'ПИ, "А"',source:'p'}]);
assert.throws(()=>parseTable('id,name,name\n1,x,p','groups'));
assert.throws(()=>parseTable('id,name,source\n1,"x,p','groups'));
mkdirSync(join(root,'src/data'),{recursive:true});
const file=join(root,'src/data/active.json');
const original={format:1,package:null,digest:null,previous:null};
writeFileSync(file,pretty(original));
const set=pkg=>changePackage(root,{pkg,confirm:token(pkg),acceptWarnings:true});
assert.throws(()=>set(iv));assert.throws(()=>set(fixture));
assert.deepEqual(readState(root),original);
assert(compatibility(original,copy(p=>p.continuations[0].fromSubject='XX')).errors.length);
const approved=copy(p=>{p.status='confirmed';p.sources[0].status='confirmed';});
assert.throws(()=>changePackage(root,{pkg:approved,confirm:'old'}));
assert.throws(()=>changePackage(root,{pkg:approved,confirm:token(approved)}),/accept-warnings/);
const active=set(approved);
assert.deepEqual(current(readState(root)),approved);
assert(compatibility(active,copy(p=>{p.revision++;p.subjects.pop();},approved)).errors.length);
assert.throws(()=>set(approved));
const revision=copy(p=>{p.revision++;p.lessons[0].room='Y';p.lessons[0].teacher='second';},approved);
set(revision);
assert.deepEqual(current(changePackage(root,{confirm:token(revision)})),approved);
const history=join(root,'academic/history',active.previous+'.json');
const saved=readFileSync(history);
writeFileSync(history,'{}');
assert.throws(()=>changePackage(root,{confirm:token(approved)}),/Повреждена/);
assert.deepEqual(current(readState(root)),approved);
writeFileSync(history,saved);
const rollback=changePackage(root,{confirm:token(approved)});
assert.equal(current(rollback).id,legacy.id);assert(rollback.catalog[term.id].ALG4);
assert.deepEqual(current(set(approved)),approved);
writeFileSync(file,pretty({...active,package:revision}));
assert.throws(()=>readState(root),/сумма/);
console.log('[ OK ] Пакеты семестра · CSV, проверка, календарь, минуты, v10, совместимость и обратимая активация');
