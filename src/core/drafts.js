// Independent of the personal database and backups. One transaction per revision.
// Reading the recovery list and typing text never deserialize or rewrite attachments.
export function createDraftStore(semester){
    let database;
    function open(){
        if(database)return database;
        database=new Promise((resolve,reject)=>{
            const request=indexedDB.open('1a-drafts',1);
            let expired=false;
            const timer=setTimeout(()=>{expired=true;reject(Error('Хранилище не ответило'));},3000);
            request.onupgradeneeded=()=>{
                request.result.createObjectStore('forms').createIndex('semester','semester');
                request.result.createObjectStore('files');
            };
            request.onerror=()=>{clearTimeout(timer);reject(request.error);};
            request.onsuccess=()=>{
                clearTimeout(timer);
                const db=request.result;
                if(expired){db.close();return;}
                db.onversionchange=()=>{db.close();database=null;};
                resolve(db);
            };
        }).catch(error=>{database=null;throw error;});
        return database;
    }
    async function transaction(mode,run){
        const db=await open();
        return new Promise((resolve,reject)=>{
            const tx=db.transaction(['forms','files'],mode);
            let failure;
            const abort=error=>{failure=error;tx.abort();};
            tx.onabort=()=>reject(failure??tx.error??Error('Запись прервана'));
            const result=run(tx.objectStore('forms'),tx.objectStore('files'),abort);
            tx.oncomplete=()=>resolve(result());
        });
    }
    function change(id,revision,data,attachments){
        return transaction('readwrite',(forms,files,abort)=>{
            const key=[semester,id],read=forms.get(key);
            read.onsuccess=()=>{
                if((read.result?.revision??0)!==revision){
                    abort(Error('Черновик изменён в другой вкладке'));return;
                }
                if(!data){forms.delete(key);files.delete(key);return;}
                forms.put({...data,id,semester,revision:revision+1,updated:Date.now()},key);
                if(attachments)files.put(attachments,key);
            };
            return ()=>revision+1;
        });
    }
    return {
        list:()=>transaction('readonly',forms=>{
            const all=forms.index('semester').getAll(semester);
            return ()=>all.result.sort((a,b)=>b.updated-a.updated);
        }),
        read:id=>transaction('readonly',(forms,files)=>{
            const form=forms.get([semester,id]),media=files.get([semester,id]);
            return ()=>form.result&&media.result?{...form.result,...media.result}:null;
        }),
        write:change,
        remove:(id,revision)=>change(id,revision,null)
    };
}

// Serialize saves and cleanup. Only a completed transaction can report success.
// Array identity changes only when the editor adds or removes a file.
export function draftSession(store,restored,notify){
    const id=restored?.id??crypto.randomUUID?.()??crypto.getRandomValues(new Uint32Array(4)).join('-');
    let revision=restored?.revision??0,photos=restored?.photos,documents=restored?.documents;
    let queue=Promise.resolve(),sequence=0,status=restored?'saved':'idle';
    function report(value){status=value;notify(value);}
    return {
        get status(){return status;},
        save({photos:images,documents:docs,...form}){
            const token=++sequence;
            report('writing');
            queue=queue.then(async()=>{
                const media=images!==photos||docs!==documents?{photos:images,documents:docs}:null;
                revision=await store.write(id,revision,form,media);
                photos=images;documents=docs;
                if(sequence===token)report('saved');
            }).catch(()=>{if(sequence===token)report('error');});
            return queue;
        },
        async remove(){
            await queue;
            if(revision)await store.remove(id,revision);
        }
    };
}
