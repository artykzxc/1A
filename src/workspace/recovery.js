import {validateDocuments} from '../core/documents.js';
import {validatePhotos} from '../core/photos.js';

const labels={homework:'Задание',notes:'Заметка',materials:'Материал'};

// Only display actual persisted drafts. Keep the four routes and the single editor.
export function createRecovery({store,subjects,resume}){
    const shelf=document.createElement('details');
    shelf.className='aw-recovery';
    shelf.hidden=true;
    document.getElementById('app-main').before(shelf);
    const summary=document.createElement('summary'),list=document.createElement('div');
    const notice=document.createElement('p');
    notice.setAttribute('role','status');
    shelf.append(summary,list,notice);
    function action(label,onClick){
        const button=document.createElement('button');
        button.type='button';button.textContent=label;
        button.onclick=async()=>{
            button.disabled=true;
            notice.textContent='';
            try{await onClick(button);}
            catch(error){notice.textContent=error.message||'Не удалось открыть черновик';}
            finally{button.disabled=false;}
        };
        return button;
    }
    let request=0;
    async function refresh(){
        const token=++request;
        let drafts;
        try{drafts=await store.list();}
        catch{
            if(!shelf.hidden)notice.textContent='Не удалось обновить список черновиков.';
            return;
        }
        if(token!==request)return;
        list.replaceChildren();notice.textContent='';
        shelf.hidden=!drafts.length;
        summary.textContent='Черновики · '+drafts.length;
        for(const d of drafts){
            const row=document.createElement('div');
            const date=new Date(d.updated).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
            const label=labels[d.tab]+' · '+subjects[d.subject]+' · '+date;
            const restore=action(label,async button=>{
                const draft=await store.read(d.id);
                if(!draft||!Object.hasOwn(labels,draft.tab)||!Object.hasOwn(subjects,draft.subject))throw Error('Черновик недоступен');
                draft.photos=validatePhotos(draft.photos);
                draft.documents=validateDocuments(draft.documents);
                await resume(draft,button);
            });
            const remove=action('Удалить',async()=>{
                if(!confirm('Удалить черновик вместе с вложениями?'))return;
                await store.remove(d.id,d.revision);
                await refresh();
            });
            const preview=document.createElement('small');
            preview.textContent=(d.materialTitle||d.body||'Вложения').slice(0,70);
            restore.append(preview);
            row.append(restore,remove);list.append(row);
        }
    }
    return refresh;
}
