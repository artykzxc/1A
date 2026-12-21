import assert from 'node:assert/strict';
import {recordRow,draftRow,publicDraft,tombstone} from '../src/core/storage/records.js';
import {keyOf,checkIndex,checkedLinks,checkAdded,relationManifest,checkTargets} from '../src/core/storage/relations.js';
import {bare,fileManifest} from '../src/core/storage/vault.js';
import {personalCodec} from '../src/core/personal.js';
import {parseBackup,backupVersion} from '../src/core/backup.js';

const semester='2026-2027-03', stamp='2026-12-21T05:00:00.000Z';
const codec=personalCodec(semester,['A','G']);
const entry={id:'same|id',subject:'A',createdAt:stamp,updatedAt:stamp,deleted:false};
const target={type:'notes',semester,id:entry.id};
const note={...entry,subject:'G',body:'Связанная заметка'};
const task={...entry,title:'Задача',done:false,dueDate:null,links:[target]};
const doc=codec.validate({...codec.empty(),homework:[task],notes:[note]});
const owner={...target,type:'homework'};
assert.deepEqual(checkedLinks([target],owner),[target]);
for(const invalid of [null,{},[target,target],[owner],[{...target,semester:'other'}],
    [{...target,id:''}],[{...target,type:'photos'}],[{...target,id:' '.repeat(20)}]]){
    assert.throws(()=>checkedLinks(invalid,owner));
}
assert.throws(()=>checkedLinks([target],{...owner,deleted:true}));
const row=recordRow(semester,'homework',task,3);
assert.deepEqual(row.linkKeys,[keyOf(target)]);
assert.deepEqual(bare(row),task);
checkIndex(row);
checkIndex(note);
assert.throws(()=>checkIndex({...row,linkKeys:[]}));
const draft=draftRow(semester,{id:'pending',links:[target]});
assert.deepEqual(draft.linkKeys,row.linkKeys);
assert.deepEqual(publicDraft(draft),{semester,id:'pending',links:[target]});
assert.throws(()=>checkTargets({...doc,notes:[]}),/отсутствует/);
const gone=tombstone('notes',note,stamp);
assert.deepEqual(checkTargets({...doc,notes:[gone]}),{total:1,unavailable:1});
assert.equal(tombstone('homework',task,stamp).links,undefined);
const records={get(){const req={result:gone};queueMicrotask(()=>req.onsuccess());return req;}};
await assert.rejects(checkAdded(records,task),/удалена/);
await checkAdded(records,{...task,done:true},task);
const manifest=await relationManifest(doc);
assert.equal(manifest,await relationManifest({...doc,homework:[{...task,done:true}]}));
assert.notEqual(manifest,await relationManifest({...doc,homework:[{...task,id:'new'}]}));
const parse=(version,personal)=>parseBackup(JSON.stringify({version,semester,notes:{},attendance:{},settings:{},personal}),
    {semester,validatePersonal:codec.validate});
const payload={...doc,relationManifest:manifest,fileManifest:await fileManifest([])};
assert.equal(backupVersion(payload),8);
assert.deepEqual(parse(8,payload).personal,doc);
assert.throws(()=>parse(7,payload));
assert.throws(()=>parse(8,{...payload,relationManifest:undefined}));
assert.throws(()=>parse(8,{...payload,fileManifest:undefined}));
assert.throws(()=>parse(8,{...payload,notes:[]}));
assert.deepEqual(parse(7,codec.empty()).personal,codec.empty());
console.log('Connected Workspace — scoped identities, indexes, drafts, deleted targets, v7 and v8 OK');
