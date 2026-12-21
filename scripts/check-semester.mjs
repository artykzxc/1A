import assert from 'node:assert/strict';
import {activeSemester,semesterKey} from '../src/data/semester.js';
import {E,S,T,K} from '../src/data/schedule.js';
assert.equal(activeSemester.number,3);
// Schedule updates can move or remove hours. The personal library still
// addresses this semester and its subjects, even those with no remaining rows.
assert.equal(activeSemester.id,'2026-2027-03');
for(const id of ['A','G','ST','IB','SO','TI','AV','AY','DG','IY']){
    assert.ok(Object.hasOwn(S,id),'Keep the subject ID used by existing records: '+id);
}
assert.equal(E.length,45);
assert.equal(E.filter(x=>x.g===0||x.g===1).length,32);
assert.equal(E.filter(x=>x.g===0||x.g===2).length,30);
for(const x of E) assert.ok(S[x.s]&&T[x.t]&&K[x.k]&&x.r&&x.d>=1&&x.d<=6);
assert.equal(semesterKey('pi-lesson-notes'),'pi-lesson-notes');
assert.notEqual(semesterKey('pi-lesson-notes','2026-2027-04'),'pi-lesson-notes');
console.log('[ OK ] Semester data and storage isolation');
