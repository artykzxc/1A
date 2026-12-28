import {relations,checkIndex,checkAdded,checkedLinks,checkTargets,relationManifest,usageIn} from './relations.js';
import {personalCodec,TYPES} from '../personal.js';
import {all,openDatabase,read,request,schema,scope,storageError,write} from './db.js';
import {marker,migrate,rescue} from './migration.js';
import {attachments,bare,contentId,detach,fileManifest,hydrate,loadBlob,portableBytes,reconcile,track,uuid,validateLinks} from './vault.js';
import {checkBudget,conflict,draftConflict,draftRow,insertRows,publicDraft,putRecord,splitDocument,tombstone} from './records.js';

const timestamp=old=>new Date(Math.max(Date.now(),old?Date.parse(old.updatedAt)+1:0)).toISOString();
const table=()=>Object.fromEntries(TYPES.map(type=>[type,new Map()]));
const currentMeta=async(s,term)=>{
    const meta=await request(s.meta.get(term));
    if(meta?.stage!=='active')throw Error('Хранилище недоступно. Перезапустите приложение.');
    return meta;
};

/** @typedef {{id:string,revision:number,baseTime?:string}} SaveOperation */
/** One database connection per app. The synchronous UI cache never contains file bytes. */
export function createBrowserPersonalStore({semester,subjects,legacyNotes={}},sharedDB=null){
    const codec=personalCodec(semester,subjects),data=table(),listeners=new Set();
    const signal='1a:storage:'+semester;
    let channel;
    try{
        if(!sharedDB&&typeof BroadcastChannel==='function')channel=new BroadcastChannel(signal);
    }catch{/* Some embedded browsers expose the constructor but restrict it. */}
    let db,meta,status='loading',problem='',ready;
    function emit(draftsChanged=false){
        for(const fn of listeners)try{fn(status,draftsChanged);}catch(error){console.error(error);}
    }
    function block(error){
        status='recovery';problem=storageError(error).message;emit();
    }
    function available(){
        if(status!=='indexeddb')throw Error(problem||'Хранилище ещё не готово');
    }
    function apply(next,rows){
        if(meta&&next.revision<meta.revision)return;
        for(const row of rows)data[row.type].set(row.id,bare(row));
        meta=next;
    }
    function checkWriter(){
        if(localStorage.getItem('1a:personal:'+semester)!==marker){
            const error=Error('Обнаружено изменение старого хранилища. Закройте другие окна и перезапустите 1A.');
            block(error);throw error;
        }
    }
    if(!sharedDB)window.addEventListener('storage',event=>{
        if(event.key===signal){refresh().catch(block);return;}
        if(status==='indexeddb'&&(!event.key||event.key==='1a:personal:'+semester)){
            try{checkWriter();}catch{}
        }
    });
    async function sync(){
        const revision=meta?.revision??-1;
        const [next,rows]=await read(db,['meta','records'],async s=>{
            const next=await currentMeta(s,semester);
            if(revision===next.revision)return [next,[]];
            const range=IDBKeyRange.bound([semester,revision],[semester,next.revision],true);
            return [next,await request(s.records.index('changes').getAll(range))];
        });
        for(const row of rows){
            validateLinks(row);checkIndex(row);
            codec.validateItem(row.type,row,true);
        }
        const draftsChanged=meta?.draftCount!==next.draftCount||meta?.draftEdges!==next.draftEdges;
        const changed=draftsChanged||meta?.fileCount!==next.fileCount;
        apply(next,rows);
        if(rows.length||changed)emit(draftsChanged);
    }
    ready=(async()=>{
        db=sharedDB??await openDatabase('1a-personal',schema,()=>block(Error('База обновлена. Перезагрузите приложение.')),3);
        await migrate(db,{semester,codec,legacyNotes});
        await sync();
        status='indexeddb';emit();
    })().catch(block);
    async function refresh(){
        await ready;
        if(status==='indexeddb')await sync();
    }
    if(channel)channel.onmessage=()=>refresh().catch(block);
    if(!sharedDB)window.addEventListener('pageshow',e=>{if(e.persisted)refresh().catch(block);});
    if(!sharedDB)document.addEventListener('visibilitychange',()=>{
        if(!document.hidden&&status==='indexeddb')refresh().catch(block);
    });

    // A missing or closed channel must never turn a committed write into a
    // failed save. A storage event carries only a nonce, never user content.
    function notifyTabs(revision){
        if(channel){
            try{channel.postMessage(revision);return;}
            catch{/* Use the same fallback as browsers without BroadcastChannel. */}
        }
        try{localStorage.setItem(signal,uuid());}
        catch{/* Catch up from IndexedDB when the other page becomes visible. */}
    }

    // Only publish after IDBTransaction.complete. An intervening write from another
    // tab is caught up via the changes index, including deletion markers.
    async function commit(task){
        await ready;available();
        checkWriter();
        let result;
        try{
            result=await write(db,scope,async s=>{
                const next=await currentMeta(s,semester),base=next.revision;
                const value=await task(s,next);
                return {value,next,base};
            });
        }catch(error){throw storageError(error);}
        const {next,base,value}=result;
        const draftsChanged=meta.draftCount!==next.draftCount||meta.draftEdges!==next.draftEdges;
        const changed=next.revision!==base||draftsChanged||meta.fileCount!==next.fileCount;
        if(changed)notifyTabs(next.revision);
        if(meta.revision===base){
            apply(next,value.rows);
            if(changed)emit(draftsChanged);
        }else{
            // A failed UI refresh cannot turn a committed operation into a failed save.
            try{await sync();}catch(error){block(error);}
        }
        return value.result;
    }
    async function save(type,subject,fields,id,operation,remove=false){
        const pending=new Map();
        const patch=await detach(fields,pending);
        // Explicit empty arrays mean remove all. An omitted field keeps the reference.
        for(const k of ['photos','documents'])if(fields[k]&&!patch[k])patch[k]=[];
        const intent=operation?.id?await contentId(new TextEncoder().encode(
            JSON.stringify([type,subject,id,patch,operation.revision,operation.baseTime])),'save'):null;
        return commit(async(s,next)=>{
            const changed=new Map();
            const key=operation?.id&&[semester,operation.id];
            if(key){
                const receipt=await request(s.operations.get(key));
                if(receipt){
                    if(receipt.intent!==intent)throw draftConflict();
                    const prior=await request(s.records.get([semester,receipt.type,receipt.recordId]));
                    return {result:bare(prior),rows:[]};
                }
                const draft=await request(s.drafts.get(key));
                if((draft?.revision??0)!==operation.revision)throw draftConflict();
                if(draft){
                    track(changed,draft);next.draftCount--;
                }
            }
            const previous=id?await request(s.records.get([semester,type,id])):null;
            if(id&&(!previous||previous.subject!==subject||previous.deleted||
                previous.updatedAt!==operation?.baseTime))throw conflict();
            if(remove){
                const usage=await usageIn(s,previous);
                if(operation.usage!==usage.token)throw Error('Список связей изменился. Проверьте его перед удалением.');
            }
            const time=timestamp(previous);
            const raw=remove?tombstone(type,previous,time):{
                ...(type==='homework'?{done:false,dueDate:null,title:''}:type==='notes'?{body:''}:{title:'',url:'',body:''}),
                ...previous,...patch,id:id??uuid(),subject,createdAt:previous?.createdAt??time,updatedAt:time,deleted:false
            };
            const item=codec.validateItem(type,raw,true);
            await checkAdded(s.records,item,previous);
            const row=putRecord(s,next,type,item,previous,changed);
            checkBudget(next);
            if(key){
                s.operations.add({semester,id:operation.id,intent,type,recordId:item.id});
                if(operation.revision)s.drafts.delete(key);
            }
            await reconcile(s,next,changed,pending);
            s.meta.put(next,semester);
            return {result:item,rows:[row]};
        });
    }

    async function changeDraft(id,revision,form,media){
        await ready;available();
        const pending=new Map();
        const refs=media?await detach(media,pending):null;
        return commit(async(s,next)=>{
            const key=[semester,id],old=await request(s.drafts.get(key));
            if((old?.revision??0)!==revision||await request(s.operations.getKey(key)))throw draftConflict();
            const changed=new Map();
            let edgesChanged=false;
            if(!form){
                if(old){track(changed,old);s.drafts.delete(key);next.draftCount--;}
            }else{
                const draft=draftRow(semester,{...form,id,updated:Date.now(),revision:revision+1,
                    photos:refs?refs.photos??[]:old?.photos??[],documents:refs?refs.documents??[]:old?.documents??[]});
                checkedLinks(draft.links,{semester,type:draft.tab,id:draft.itemId});
                if(!old)next.draftCount++;
                else if(JSON.stringify(old.linkKeys)!==JSON.stringify(draft.linkKeys)||
                    JSON.stringify(old.fileKeys)!==JSON.stringify(draft.fileKeys)){
                    edgesChanged=true;
                    next.draftEdges=(next.draftEdges??0)+1;
                }
                if(refs){track(changed,old);track(changed,draft);}
                s.drafts.put(draft);
            }
            await reconcile(s,next,changed,pending);
            if(!old||!form||changed.size||edgesChanged)s.meta.put(next,semester);
            return {result:revision+1,rows:[]};
        });
    }
    const drafts={
        async list(){
            await ready;available();
            const forms=await read(db,['drafts'],s=>all(s.drafts,semester));
            return forms.map(publicDraft).sort((a,b)=>b.updated-a.updated);
        },
        async read(id){
            await ready;available();
            const draft=await read(db,['drafts'],s=>request(s.drafts.get([semester,id])));
            if(draft){validateLinks(draft);checkIndex(draft);codec.validateDraft(draft);return publicDraft(draft);}
        },
        write:changeDraft,
        remove:(id,revision)=>changeDraft(id,revision,null)
    };
    // One consistent snapshot. Conversion to the portable form happens after
    // the transaction so exporting cannot hold a writer lock while encoding.
    async function snapshot(){
        await ready;
        if(status==='recovery'&&db){
            const salvaged=await rescue(db,semester,codec);
            if(salvaged)return salvaged;
        }else available();
        const {rows,blobs}=await read(db,['records','blobs'],async s=>{
            const rows=await all(s.records,semester);
            const ids=[...new Set(rows.flatMap(attachments).map(f=>f.id))];
            const pairs=await Promise.all(ids.map(async id=>[id,await request(s.blobs.get([semester,id]))]));
            return {rows,blobs:new Map(pairs)};
        });
        const result=codec.empty();
        for(const row of rows){
            validateLinks(row);checkIndex(row);
            result[row.type].push(await hydrate(bare(row),blobs));
        }
        const checked=codec.validate(result);
        checked.fileManifest=await fileManifest(rows.map(item=>({type:item.type,item})));
        const digest=await relationManifest(checked);
        if(digest)checked.relationManifest=digest;
        return checked;
    }
    async function previewRestore(incoming,notes,manifest,digest){
        await refresh();available();
        const revision=meta.revision;
        const pending=new Map(),doc=incoming??codec.empty();
        if(digest!==await relationManifest(doc))throw Error('Контрольная сумма связей не совпадает.');
        const legacy=codec.empty();codec.addLegacy(legacy,notes);
        const rows=await splitDocument(doc,pending);
        if(manifest!==undefined&&manifest!==await fileManifest(rows))throw Error('Контрольная сумма вложений не совпадает.');
        const merged=codec.empty(),changes=[];
        for(const type of TYPES){
            const values=new Map(data[type]);
            for(const row of rows){
                if(row.type!==type)continue;
                const item=codec.validateItem(type,row.item,true),old=values.get(item.id);
                if(old){
                    if(old.updatedAt>item.updatedAt||old.updatedAt===item.updatedAt&&old.deleted)continue;
                    if(old.updatedAt===item.updatedAt&&!item.deleted){
                        if(JSON.stringify(codec.validateItem(type,old,true))!==JSON.stringify(item))throw Error('Две разные версии записи имеют одинаковое время. Объединение остановлено.');
                        continue;
                    }
                }
                values.set(item.id,item);changes.push({type,item});
            }
            if(type==='homework')for(const item of legacy.homework)if(!values.has(item.id)){
                values.set(item.id,item);changes.push({type,item});
            }
            merged[type]=[...values.values()];
        }
        const links=checkTargets(merged);
        const bytes=portableBytes(codec.empty())+TYPES.reduce((n,t)=>n+merged[t].reduce((m,item)=>m+portableBytes(item),0)+Math.max(0,merged[t].length-1),0);
        checkBudget({bytes});
        const removed=changes.filter(({type,item})=>{
            const old=data[type].get(item.id);
            return item.deleted&&old&&!old.deleted;
        }).length;
        const lost=changes.reduce((n,{type,item})=>n+(data[type].get(item.id)?.links??[]).filter(link=>
            !item.links?.some(x=>x.type===link.type&&x.id===link.id)).length,0);
        return {semester,merged,changes,pending,revision,removed,lost,links};
    }
    function restoreBackup(plan){
        return commit(async(s,next)=>{
            if(plan.semester!==semester||plan.revision!==next.revision)throw Error('Данные изменились после проверки. Откройте файл ещё раз.');
            const changed=new Map();
            const rows=await insertRows(s,next,plan.changes,changed);
            await reconcile(s,next,changed,plan.pending);
            s.meta.put(next,semester);
            return {rows};
        });
    }
    function list(subject,{includePhotos=true,includePhotoCount=false,only}={}){
        const result={};
        for(const type of only?[only]:TYPES){
            const items=[];
            for(const item of data[type].values()){
                if(item.deleted||subject&&subject!==item.subject)continue;
                if(includePhotos)items.push(item);
                else{
                    const {photos,documents,...rest}=item;
                    if(includePhotoCount){rest.photoCount=photos?.length??0;rest.documentCount=documents?.length??0;}
                    items.push(rest);
                }
            }
            result[type]=items;
        }
        return result;
    }
    return {
        ready,refresh,list,drafts,snapshot,previewRestore,restoreBackup,validateBackup:codec.validate,
        // Only after an explicit request in Backup Center. Borrow the open
        // connection without extra lifecycle hooks or a second broadcast
        // channel. Let the temporary metadata view go after the operation.
        forBackup(options){
            if(!db||sharedDB)throw Error('Хранилище не готово');
            return createBrowserPersonalStore(options,db);
        },
        get status(){return status;},get problem(){return problem;},
        subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);},
        blob:ref=>loadBlob(db,semester,ref),
        saveHomework:(subject,fields,id,baseTime)=>save('homework',subject,fields,id,{baseTime}),
        pinMaterial:item=>save('materials',item.subject,{pinned:!item.pinned},item.id,{baseTime:item.updatedAt}),
        finish:save,
        remove:(type,subject,item,usage)=>save(type,subject,{},item.id,{baseTime:item.updatedAt,usage},true),
        connections:relations(()=>{available();return db;},semester),
        resolve(ref){
            if(ref.semester!==semester)return null;
            const item=data[ref.type]?.get(ref.id);
            return item&&!item.deleted?{...item,type:ref.type,semester}:null;
        },
        summary(){
            const out={homework:0,notes:0,materials:0,photosCount:0,documentsCount:0};
            for(const type of TYPES)for(const item of data[type].values())if(!item.deleted){
                out[type]++;out.photosCount+=item.photos?.length??0;out.documentsCount+=item.documents?.length??0;
            }
            return {...out,bytes:meta?.bytes??0,photos:meta?.photos??0,documents:meta?.documents??0,
                files:meta?.fileCount??0,drafts:meta?.draftCount??0};
        }
    };
}
