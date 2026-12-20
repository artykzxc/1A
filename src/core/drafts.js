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
        async operation(baseTime){
            await queue;
            return {id,revision,baseTime};
        },
        async remove(){
            await queue;
            if(revision)await store.remove(id,revision);
        }
    };
}
