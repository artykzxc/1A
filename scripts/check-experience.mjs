import assert from 'node:assert/strict';
import {fitPhoto,movePhoto,MAX_ZOOM,pageCount,readPage,canReadText} from '../src/core/reading.js';

import {libraryCounts} from '../src/ui/directory.js';
import {taskDeadline} from '../src/dashboard/academic-dashboard.js';
const now=new Date('2026-12-31T23:58:00');
assert.equal(taskDeadline({dueDate:null},now),'Без срока');
assert.equal(taskDeadline({dueDate:'2027-01-01',dueLesson:{start:12}},now),'Завтра к 12:00');
assert.equal(taskDeadline({dueDate:'2026-12-31'},now),'Сегодня');
assert.match(taskDeadline({dueDate:'2026-01-01',overdue:true},now),/^Просрочено/);

const library=libraryCounts({
    homework:[{subject:'A',done:true},{subject:'A',done:false},{subject:'G',deleted:true},{subject:'SO',done:true}],
    notes:[{subject:'A'},{subject:'G'}],materials:[{subject:'G'},{subject:'G'},{subject:'A',deleted:true}]
});
assert.deepEqual(library.get('A'),{homework:1,notes:1,materials:0});
assert.deepEqual(library.get('G'),{homework:0,notes:1,materials:2});
assert.ok(library.has('SO')); // the completed task is still reachable

const first={zoom:1,x:0,y:0};
const frame=fitPhoto(1200,800,300,500);
assert.equal(frame.h,200);
const rotated=fitPhoto(1200,800,300,500,1);
assert.equal(rotated.height,300);
assert.equal(rotated.h,450);
assert.deepEqual(movePhoto(frame,first,2,{x:35,y:5}),{zoom:2,x:-35,y:0});
const pan=movePhoto(frame,first,10,{x:0,y:0},{x:800,y:-900});
assert.deepEqual(pan,{zoom:MAX_ZOOM,x:600,y:-250});
assert.deepEqual(movePhoto(frame,pan,.25),first);
for(const name of ['readme.md','данные.CSV','Задание.txt'])assert.ok(canReadText(name));
for(const name of ['docs.txt.zip','text.pdf','help.html','x.docx'])assert.ok(!canReadText(name));
// Every possible split inside UTF-8, across consecutive pages.
for(const symbol of ['Я','→','📚'])for(let i=0;i<4;i++){
    const text=('x'.repeat(24*1024-i)+symbol).repeat(5),blob=new Blob([text]);
    let joined='';
    for(let n=0;n<pageCount(blob);n++)joined+=await readPage(blob,n);
    assert.equal(joined,text);
    await assert.rejects(readPage(blob,pageCount(blob)));
}
const end='a'.repeat(24*1024-1)+'📚';
assert.equal(await readPage(new Blob([end]),1),'📚');
const words='Академическая запись · с пробелами и переносами\n'.repeat(5200);
const book=new Blob([words]),parts=[];
for(let n=0;n<pageCount(book);n++)parts.push(await readPage(book,n));
assert.ok(parts.slice(0,-1).every(page=>/\s$/.test(page)));
assert.equal(parts.join(''),words);
await assert.rejects(readPage(new Blob([new Uint8Array([0xfd])]),0));
console.log('[ OK ] Relative deadlines, directory counts, photo geometry and UTF-8 pages');
