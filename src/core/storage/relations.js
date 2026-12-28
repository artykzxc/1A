// One directed relation means “uses this record”. Files and teaching slots
// retain their own identities and lifetimes. No recursive traversal is needed.
import {read,request} from './db.js';
import {attachments,contentId} from './vault.js';
import {isSessionEvent} from '../session-events.js';
import {lessonTargetId} from '../academic-day.js';

export const recordTypes=['homework','notes','materials'];
export const keyOf=({semester,type,id})=>[semester,type,id];
export const sameRecord=(a,b)=>a.type===b.type&&a.id===b.id&&a.semester===b.semester;
export const referenceOf=({semester,type,id})=>({semester,type,id});

export function checkedLinks(links=[],owner){
    if(!Array.isArray(links)||owner.deleted&&links.length)throw Error('Некорректные связи записи');
    const seen=new Set();
    return links.map(target=>{
        if(!target||target.semester!==owner.semester||!recordTypes.includes(target.type)||
            typeof target.id!=='string'||!target.id.trim()||target.id.length>256||sameRecord(owner,target))
            throw Error('Некорректная ссылка на запись');
        const key=JSON.stringify(keyOf(target));
        if(seen.has(key))throw Error('Повторная ссылка на запись');
        seen.add(key);
        return referenceOf(target);
    });
}

export function checkIndex(row){
    if(JSON.stringify(row.linkKeys??[])!==JSON.stringify((row.links??[]).map(keyOf)))
        throw Error('Нарушен индекс связей записи');
}
export function checkTargets(doc){
    const ids=new Map();
    for(const type of recordTypes)for(const item of doc[type])ids.set(JSON.stringify([doc.semester,type,item.id]),item);
    let total=0,unavailable=0;
    for(const type of recordTypes)for(const item of doc[type])for(const ref of item.links??[]){
        // A tombstone is a known, explicitly unavailable target.
        const target=ids.get(JSON.stringify(keyOf(ref)));
        if(!target)throw Error('В копии отсутствует связанная запись');
        total++;
        if(target.deleted)unavailable++;
    }
    return {total,unavailable};
}
export async function relationManifest(doc){
    const rows=[];
    for(const type of recordTypes)for(const item of doc[type]){
        if(item.links?.length)rows.push(JSON.stringify([doc.semester,type,item.id,item.links.map(keyOf)]));
        for(const field of ['sourceLesson','dueLesson']){
            if(isSessionEvent(item[field])||item[field]?.lessonId)rows.push(JSON.stringify([doc.semester,type,item.id,field,lessonTargetId(item[field])]));
        }
    }
    if(rows.length)return contentId(new TextEncoder().encode(JSON.stringify(rows.sort())),'relations');
}

// Transaction-local validation closes the race between choosing a target and
// committing. Existing links to tombstones remain removable, including offline.
export async function checkAdded(records,item,previous){
    const old=new Set((previous?.links??[]).map(link=>JSON.stringify(keyOf(link))));
    for(const link of item.links??[]){
        if(old.has(JSON.stringify(keyOf(link))))continue;
        const row=await request(records.get(keyOf(link)));
        if(!row||row.deleted)throw Error('Связанная запись удалена. Уберите ссылку из редактора.');
    }
}
const indexRows=(store,name,key)=>request(store.index(name).getAll(key));
async function fileOwners(stores,semester,id,exclude){
    const key=semester+'|'+id;
    const [records,drafts]=await Promise.all(['records','drafts'].map(name=>indexRows(stores[name],'files',key)));
    return {id,records:exclude?records.filter(r=>!sameRecord(exclude,r)):records,drafts};
}
export async function usageIn(stores,owner){
    const [records,drafts]=await Promise.all(['records','drafts'].map(name=>indexRows(stores[name],'uses',keyOf(owner))));
    const ids=new Set(attachments(owner).map(f=>f.id));
    const files=await Promise.all([...ids].map(id=>fileOwners(stores,owner.semester,id,owner)));
    // A new dependency between confirmation and deletion requires another prompt.
    const token=JSON.stringify([records.map(keyOf),drafts.map(d=>d.id),
        files.map(f=>[f.id,f.records.map(keyOf),f.drafts.map(d=>d.id)])]);
    return {records,drafts,files,token};
}

export function relations(database,semester){
    const query=(names,run)=>read(database(),names,run);
    const bySubject=(subject,type)=>IDBKeyRange.only([semester,subject,type]);
    return {
        async catalog(subject){
            const groups=await query(['records'],s=>Promise.all(recordTypes.map(type=>
                indexRows(s.records,'subject',bySubject(subject,type)))));
            return groups.flat().filter(row=>!row.deleted).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
        },
        usage(type,item){
            return query(['records','drafts'],s=>usageIn(s,{...item,type,semester}));
        },
        fileUsage(id){
            return query(['records','drafts'],s=>fileOwners(s,semester,id));
        },
        async lesson(ref){
            const key=[semester,ref.date,ref.group,ref.subject,ref.kind];
            if(isSessionEvent(ref)||ref.lessonId){
                // Existing indexes cover the start hour. Refine by minute so
                // two published starts within an hour cannot share records.
                const point=IDBKeyRange.only([...key,ref.start]);
                const [received,deadlines]=await query(['records'],s=>Promise.all([
                    indexRows(s.records,'received',point),indexRows(s.records,'due',point)
                ]));
                const id=lessonTargetId(ref);
                return {received:received.filter(r=>lessonTargetId(r.sourceLesson)===id),
                    deadlines:deadlines.filter(r=>lessonTargetId(r.dueLesson)===id)};
            }
            const range=IDBKeyRange.bound([...key,ref.start],[...key,ref.end]);
            const [received,deadlines]=await query(['records'],s=>Promise.all([
                indexRows(s.records,'received',range),indexRows(s.records,'due',IDBKeyRange.bound([...key,0],[...key,ref.end]))
            ]));
            return {received,deadlines:deadlines.filter(r=>r.dueLesson.end>=ref.start)};
        }
    };
}
