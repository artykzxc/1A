// Version 3 keeps the entire legacy "documents" store. Old clients explicitly
// request version 1 or 2 and close on versionchange, so they cannot reopen as writers.
export function openDatabase(name,upgrade,onChange=()=>{},version=2){
    return new Promise((resolve,reject)=>{
        const request=indexedDB.open(name,version);
        let blocked=false;
        request.onblocked=()=>{
            blocked=true;
            reject(Error('Закройте другие окна 1A и повторите запуск.'));
        };
        request.onupgradeneeded=()=>{
            if(blocked){request.transaction.abort();return;}
            upgrade(request.result,request.transaction);
        };
        request.onerror=()=>reject(request.error);
        request.onsuccess=()=>{
            const db=request.result;
            if(blocked){db.close();return;}
            db.onversionchange=()=>{db.close();onChange();};
            db.onclose=onChange;
            resolve(db);
        };
    });
}
export function schema(db,tx){
    if(!db.objectStoreNames.contains('records'))createBase(db);
    const records=tx.objectStore('records');
    for(const store of [records,tx.objectStore('drafts')]){
        store.createIndex('uses','linkKeys',{multiEntry:true});
    }
    for(const [name,path] of [['received','sourceLesson'],['due','dueLesson']]){
        records.createIndex(name,['semester',...['date','group','subject','kind','start'].map(field=>path+'.'+field)]);
    }
}
function createBase(db){
    if(!db.objectStoreNames.contains('documents'))db.createObjectStore('documents');
    const records=db.createObjectStore('records',{keyPath:['semester','type','id']});
    records.createIndex('subject',['semester','subject','type']);
    records.createIndex('changes',['semester','revision']);
    records.createIndex('deadline',['semester','dueDate']);
    const drafts=db.createObjectStore('drafts',{keyPath:['semester','id']});
    for(const store of [records,drafts]){
        store.createIndex('semester','semester');
        store.createIndex('files','fileKeys',{multiEntry:true});
    }
    db.createObjectStore('files',{keyPath:['semester','id']}).createIndex('semester','semester');
    db.createObjectStore('blobs');
    db.createObjectStore('operations',{keyPath:['semester','id']});
    db.createObjectStore('meta');
    db.createObjectStore('legacy');
}
export const request=req=>new Promise((ok,no)=>{
    req.onsuccess=()=>ok(req.result);
    req.onerror=()=>no(req.error);
});

// Inside run, await only requests on this transaction. File conversion, hashing,
// validation of archives and UI callbacks belong outside the transaction.
export async function transaction(db,names,mode,run){
    const tx=db.transaction(names,mode);
    const stores=Object.fromEntries(names.map(name=>[name,tx.objectStore(name)]));
    const completion=new Promise((ok,no)=>{
        tx.oncomplete=ok;
        tx.onabort=()=>no(tx.error??Error('Запись прервана'));
    });
    try{
        const result=await run(stores);
        await completion;
        return result;
    }catch(error){
        try{tx.abort();}catch{}
        await completion.catch(()=>{});
        throw error;
    }
}
export const read=(db,names,run)=>transaction(db,names,'readonly',run);
export const write=(db,names,run)=>transaction(db,names,'readwrite',run);
export const scope=['records','drafts','files','blobs','operations','meta'];
export const all=(store,semester)=>request(store.index('semester').getAll(semester));
export function storageError(error){
    if(error?.name==='QuotaExceededError')return Error('Недостаточно места. Освободите место и повторите попытку. Исходные данные сохранены.');
    return error;
}
