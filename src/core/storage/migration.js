import {all,openDatabase,read,request,scope,write} from './db.js';
import {metadata,draftRow,publicDraft,insertRows,splitDocument} from './records.js';
import {attachments,bare,detach,keys,portableBytes,reconcile,track,verifiedBytes} from './vault.js';
import {TYPES} from '../personal.js';

export const marker='{"version":"1a-objects-v2"}';
const mismatch=()=>Error('Проверка переноса не пройдена. Исходные данные сохранены.');
const same=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw mismatch();};
const state=(db,term)=>read(db,['meta'],s=>request(s.meta.get(term)));

// Retire the separate draft writer first. Version 1 tabs close on versionchange.
// Its contents are kept intact and are only read during migration.
async function sourceDrafts(term,codec){
    const db=await openDatabase('1a-drafts',db=>{
        if(!db.objectStoreNames.contains('forms')){
            db.createObjectStore('forms').createIndex('semester','semester');
            db.createObjectStore('files');
        }
    });
    try{
        return await read(db,['forms','files'],async s=>{
            const forms=await all(s.forms,term),rows=[];
            for(const form of forms){
                const media=await request(s.files.get([term,form.id]));
                codec.validateDraft(form);
                if(!Array.isArray(media?.photos)||!Array.isArray(media?.documents)||
                    [...media.photos,...media.documents].some(file=>typeof file?.data!=='string'))throw mismatch();
                rows.push({...form,photos:media.photos,documents:media.documents});
            }
            return rows;
        });
    }finally{db.close();}
}

async function verify(db,term,rows,drafts,pending,bytes){
    const snapshot=await read(db,scope,async s=>{
        const [records,forms,files,meta]=await Promise.all([all(s.records,term),all(s.drafts,term),all(s.files,term),request(s.meta.get(term))]);
        const binaries=await Promise.all(files.map(f=>request(s.blobs.get([term,f.id]))));
        return {records,forms,files,binaries,meta};
    });
    const {records,forms,files,binaries,meta}=snapshot;
    if(records.length!==rows.length||forms.length!==drafts.length||files.length!==pending.size||
        bytes!==meta.bytes||meta.draftCount!==forms.length||meta.fileCount!==files.length)throw mismatch();
    for(const type of TYPES)if(meta.counts[type]!==records.filter(r=>r.type===type).length)throw mismatch();
    for(const kind of ['photos','documents']){
        if(meta[kind]!==files.reduce((n,f)=>n+(f.kind===kind?f.size:0),0))throw mismatch();
    }
    const owners=new Map();
    function verifyLinks(row,kind){
        same(row.fileKeys,keys(term,row));
        for(const id of new Set(attachments(row).map(f=>f.id))){
            const entry=owners.get(id)??{records:0,drafts:0};
            entry[kind]++;owners.set(id,entry);
        }
    }
    const expected=new Map(rows.map(({type,item})=>[type+'|'+item.id,item]));
    for(const row of records){
        same(bare(row),expected.get(row.type+'|'+row.id));
        verifyLinks(row,'records');
    }
    const expectedForms=new Map(drafts.map(d=>[d.id,d]));
    for(const form of forms){
        same(publicDraft(form),expectedForms.get(form.id));verifyLinks(form,'drafts');
    }
    for(const [i,file] of files.entries()){
        same({records:file.records,drafts:file.drafts},owners.get(file.id));
        if(!pending.has(file.id))throw mismatch();
        await verifiedBytes(binaries[i],file);
    }
}

// The small unsupported marker also fences the localStorage-only fallback of old
// clients. Preserve an exact copy of that mirror before replacing it. Hold the
// original Web Lock across the entire transition, including asynchronous checks.
export async function migrate(db,{semester:term,codec,legacyNotes}){
    const key='1a:personal:'+term;
    async function run(){
        const current=await state(db,term);
        if(current?.stage==='active'){
            const value=localStorage.getItem(key);
            if(value===null)localStorage.setItem(key,marker);
            else if(value!==marker)throw Error('Обнаружена запись старой версии. Закройте другие окна и сохраните копию.');
            return;
        }
        if(current&&current.stage!=='checking')throw mismatch();
        const [original,archive]=await read(db,['documents','legacy'],s=>Promise.all([
            request(s.documents.get(key)),request(s.legacy.get(term))
        ]));
        const live=localStorage.getItem(key);
        if(live===marker&&!archive){
            if(await read(db,['legacy'],s=>request(s.legacy.getKey(term))))return run();
            throw mismatch();
        }
        if(archive&&live!==marker&&archive.mirror!==live)throw mismatch();
        const mirror=archive?archive.mirror:live;
        const primary=original==null?codec.empty():codec.validate(original);
        const previous=mirror===null?null:codec.validate(JSON.parse(mirror));
        const doc=previous?codec.merge(primary,previous):primary;
        const created=archive?.created??new Date().toISOString();
        const notes=archive?.notes??legacyNotes;
        codec.addLegacy(doc,notes,()=>created);
        const canonical=codec.validate(doc);
        const pending=new Map(),rows=await splitDocument(canonical,pending);
        const drafts=[];
        for(const draft of await sourceDrafts(term,codec))drafts.push(await detach(draft,pending));

        if(!archive){
            // Without Web Locks, a concurrent first launch can win the archive
            // transaction. Restart using its frozen timestamp and notes.
            const published=await write(db,['legacy'],async s=>{
                if(await request(s.legacy.getKey(term)))return false;
                s.legacy.add({mirror,notes,created},term);
                return true;
            });
            if(!published)return run();
        }
        if(live!==marker){
            const latest=localStorage.getItem(key);
            if(latest!==live&&latest!==marker)throw mismatch();
            if(latest!==marker)localStorage.setItem(key,marker);
        }
        if(!current){
            await write(db,scope,async s=>{
                if(await request(s.meta.get(term)))return;
                // Never repopulate an unmarked but non-empty semester.
                for(const name of ['records','drafts','files']){
                    if(await request(s[name].index('semester').count(term)))throw mismatch();
                }
                const meta=metadata(term,codec.empty()),changed=new Map();
                meta.sources=[original?.version,previous?.version].filter(Boolean);
                await insertRows(s,meta,rows,changed);
                for(const draft of drafts){
                    s.drafts.add(draftRow(term,draft));track(changed,draft);
                    meta.draftCount++;
                }
                await reconcile(s,meta,changed,pending);
                s.meta.add(meta,term);
            });
        }
        // A crash here leaves a complete but inactive copy. Reopen and verify
        // against the untouched sources before publishing any editable view.
        try{await verify(db,term,rows,drafts,pending,portableBytes(canonical));}
        catch(error){
            // Another verified client may already have activated and edited.
            if((await state(db,term))?.stage==='active')return run();
            throw error;
        }
        await write(db,['meta'],async s=>{
            const meta=await request(s.meta.get(term));
            if(meta.stage==='active')return;
            if(meta.stage!=='checking'||localStorage.getItem(key)!==marker)throw mismatch();
            s.meta.put({...meta,stage:'active',activated:new Date().toISOString()},term);
        });
    }
    return navigator.locks?.request?navigator.locks.request(key,run):run();
}

// Read-only rescue before activation. A valid surviving copy is preferable to
// a fabricated empty library. Never roll an active semester back to v1.
export async function rescue(db,term,codec){
    const key='1a:personal:'+term;
    const [meta,original,archive]=await read(db,['meta','documents','legacy'],s=>Promise.all([
        request(s.meta.get(term)),request(s.documents.get(key)),request(s.legacy.get(term))
    ]));
    if(meta?.stage==='active')return null;
    if(meta&&meta.stage!=='checking')throw mismatch();
    let primary,mirror;
    try{primary=codec.validate(original);}catch{}
    try{mirror=codec.validate(JSON.parse(archive?.mirror??localStorage.getItem(key)));}catch{}
    if(!primary&&!mirror)throw Error('Нет проверенной копии для экспорта. Исходники оставлены на устройстве.');
    const result=primary&&mirror?codec.merge(primary,mirror):primary??mirror;
    codec.addLegacy(result,archive?.notes);
    return codec.validate(result);
}
