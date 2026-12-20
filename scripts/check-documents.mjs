import assert from 'node:assert/strict';
import {createPersonalStore} from '../src/core/personal.js';
import {prepareDocument,validateDocuments,MAX_DOCUMENT_BYTES,MAX_DOCUMENTS,DOCUMENT_ACCEPT} from '../src/core/documents.js';
const file=(name,body)=>new File([body],name);
const pdf=await prepareDocument(file('Конспект.pdf','%PDF-1.4\n%%EOF\n'));
const txt=await prepareDocument(file('Заметка.txt','Привет!'));
const csv=await prepareDocument(file('data.csv','a,b\n1,2'));
const md=await prepareDocument(file('notes.md','# Тема'));
assert.equal(Buffer.from(txt.data,'base64').toString(),'Привет!');
assert.deepEqual(validateDocuments([pdf,txt,csv]),[pdf,txt,csv]);
// Small stored ZIP archives with central directories, representative of Office containers.
function zip(names){
    const locals=[],directory=[];let offset=0;
    for(const name of names){const n=Buffer.from(name),l=Buffer.alloc(30),c=Buffer.alloc(46);l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt16LE(n.length,26);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(n.length,28);c.writeUInt32LE(offset,42);locals.push(l,n);directory.push(c,n);offset+=l.length+n.length;}
    const dir=Buffer.concat(directory),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(names.length,8);end.writeUInt16LE(names.length,10);end.writeUInt32LE(dir.length,12);end.writeUInt32LE(offset,16);return Buffer.concat([...locals,dir,end]);
}
for(const [ext,path] of [['docx','word/document.xml'],['xlsx','xl/workbook.xml'],['pptx','ppt/presentation.xml']]){
    const doc=await prepareDocument(file(`file.${ext}`,zip(['[Content_Types].xml',path])));
    assert.deepEqual(validateDocuments([doc]),[doc]);
    await assert.rejects(prepareDocument(file(`file.${ext}`,zip(['[Content_Types].xml','wrong.xml']))));
    await assert.rejects(prepareDocument(file(`file.${ext}`,zip(['[Content_Types].xml',path,'word/vbaProject.bin']))));
}
for(const name of ['test.exe','test.js','test.html','test.svg','test.zip','test.docm','test.xls','test.doc','../test.txt','foo\\test.txt','file.txt\u202e'])await assert.rejects(prepareDocument(file(name,'test')));
await assert.rejects(prepareDocument(file('fake.pdf','not pdf')));
await assert.rejects(prepareDocument(file('bad.txt',new Uint8Array([255,0]))));
await assert.rejects(prepareDocument(file('big.txt',new Uint8Array(MAX_DOCUMENT_BYTES+1))));
assert.throws(()=>validateDocuments(Array(MAX_DOCUMENTS+1).fill(txt)));
assert.throws(()=>validateDocuments([{...pdf,size:1}]));
assert.throws(()=>validateDocuments([{...pdf,data:'%%%%'}]));
assert.ok(DOCUMENT_ACCEPT.includes('.pdf'));
const adapter=()=>({value:null,fail:false,async read(){return structuredClone(this.value);},async write(v){if(this.fail)throw Error('quota');this.value=structuredClone(v);}});
const primary=adapter(),mirror=adapter();let seq=0;
const cfg={semester:'test',subjects:['A','IB'],id:()=>`file-${++seq}`,primary,mirror};
let store=createPersonalStore(cfg);await store.ready;
const hw=await store.saveHomework('A',{title:'',documents:[pdf]});
const note=await store.saveNote('A','',undefined,[],[txt]);
const material=await store.saveMaterial('IB',{title:'Учебник',documents:[csv,md]});
assert.equal(store.list('A').homework[0].documents[0].name,pdf.name);
assert.equal(store.list(undefined,{includePhotos:false,includePhotoCount:true}).homework[0].documentCount,1);
assert.equal(store.list(undefined,{includePhotos:false}).homework[0].documents,undefined);
await store.saveHomework('A',{done:true},hw.id);assert.deepEqual(store.list('A').homework[0].documents,[pdf]);
await store.saveNote('A','Текст',note.id);assert.deepEqual(store.list('A').notes[0].documents,[txt]);
await store.saveMaterial('IB',{body:'Описание'},material.id);assert.deepEqual(store.list('IB').materials[0].documents,[csv,md]);
const backup=store.snapshot();store=createPersonalStore(cfg);await store.ready;assert.deepEqual(store.snapshot(),backup);
const target=createPersonalStore({...cfg,primary:adapter(),mirror:adapter()});await target.ready;await target.importBackup(backup);assert.deepEqual(target.snapshot(),backup);
await target.removeHomework('A',hw.id);await target.removeNote('A',note.id);await target.removeMaterial('IB',material.id);await target.importBackup(backup);assert.equal(target.list().homework.length,0);assert.ok(target.snapshot().homework.every(x=>!x.documents));
const legacy={version:3,semester:'test',homework:[],notes:[],materials:[]};assert.equal(store.validateBackup(legacy).version,5);
mirror.fail=true;await store.saveMaterial('A',{title:'IDB',documents:[pdf]});assert.equal(store.status,'indexeddb');
const before=store.snapshot();primary.fail=true;await assert.rejects(store.saveNote('A','',undefined,[],[pdf]),/Не удалось сохранить/);assert.deepEqual(store.snapshot(),before);
console.log('Documents: 7 formats, content checks, limits, document-only entries, CRUD, metadata, migration, reload, backup, tombstones and failed writes OK');
