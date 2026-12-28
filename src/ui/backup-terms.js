import {activeSemester,catalogs,semesterKey} from '../data/semester.js';
import {storage} from '../core/storage.js';

const label=id=>Number(id.slice(-2))+' семестр · '+id.slice(0,9).replace('-','–');
function read(key){
    const value=JSON.parse(storage.getItem(key)??'{}');
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Проверьте старые отметки семестра. Они оставлены без изменений.');
    return value;
}

// This selector scopes only the portable file. It never changes the live
// course, deadlines, preferences, or the library seen by other screens.
export function backupTerms(personal,currentData,change){
    const active=activeSemester.id,previous=Object.keys(catalogs).filter(id=>id!==active).sort().reverse();
    const select=document.createElement('select');
    select.id='bc-term';
    select.add(new Option(label(active)+' · текущий',active));
    if(previous.length){
        const field=document.createElement('label'),note=document.createElement('p');
        field.textContent='Семестр для копии';field.htmlFor=select.id;
        note.className='bc-muted';
        note.textContent='Показатели выше относятся к текущему семестру. Копии других семестров восстанавливаются отдельно, без замены настроек.';
        for(const id of previous)select.add(new Option(label(id),id));
        document.getElementById('bc-last').before(field,select,note);
        select.onchange=change;
    }
    const id=()=>select.value;
    const requestKey=()=>semesterKey('pi-backup-request',id());
    async function target(){
        await personal.ready;
        const semester=id();
        if(semester===active)return {semester,store:personal,active:true,...currentData()};
        if(!Object.hasOwn(catalogs,semester))throw Error('Неизвестный семестр');
        const notesKey=semesterKey('pi-lesson-notes',semester),attendanceKey=semesterKey('pi-attended-lessons',semester);
        const notes=read(notesKey),attendance=read(attendanceKey);
        const store=personal.forBackup({semester,subjects:Object.keys(catalogs[semester]),legacyNotes:notes});
        await store.ready;
        return {store,semester,notes,attendance,active:false,mergeLegacy(v){
            for(const [key,entries] of [[notesKey,v.notes],[attendanceKey,v.attendance]]){
                if(Object.keys(entries).length)storage.setItem(key,JSON.stringify({...read(key),...entries}));
            }
        }};
    }
    return {select,id,target,requestKey};
}
