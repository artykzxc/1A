import {MAX_BYTES,TYPES} from '../personal.js';
import {keyOf} from './relations.js';
import {request} from './db.js';
import {bare,detach,keys,portableBytes,track} from './vault.js';

export const conflict=()=>Error('Запись изменилась в другом окне. Проверьте новую версию. Ваши изменения остаются в редакторе.');
export const draftConflict=()=>Error('Черновик изменён или уже сохранён в другом окне.');
export function metadata(semester,empty){
    return {semester,stage:'checking',revision:0,bytes:portableBytes(empty),counts:{homework:0,notes:0,materials:0},
        fileCount:0,photos:0,documents:0,draftCount:0};
}
export function recordRow(semester,type,record,revision){
    return {...record,semester,type,revision,linkKeys:record.links?.map(keyOf)??[],fileKeys:keys(semester,record)};
}
export function putRecord(stores,meta,type,item,old,changed){
    const row=recordRow(meta.semester,type,item,++meta.revision);
    const count=meta.counts[type];
    meta.bytes+=portableBytes(item)-(old?portableBytes(bare(old)):0)+(!old&&count?1:0);
    if(!old)meta.counts[type]++;
    if(JSON.stringify(old?.fileKeys)!==JSON.stringify(row.fileKeys)){
        track(changed,old);track(changed,row);
    }
    stores.records.put(row);
    return row;
}
export function checkBudget(meta){
    if(meta.bytes>MAX_BYTES)throw Error('Достигнут лимит библиотеки 24 МБ. Освободите место и повторите сохранение.');
}
export function draftRow(semester,item){
    return {...item,semester,linkKeys:item.links?.map(keyOf)??[],fileKeys:keys(semester,item)};
}
export function publicDraft({fileKeys,linkKeys,...draft}){return draft;}
export function tombstone(type,item,updatedAt){
    const {subject,id,createdAt}=item;
    const fields=type==='homework'?{done:false,title:'',dueDate:null}:type==='notes'?{body:''}:{title:'',url:'',body:''};
    return {id,subject,createdAt,updatedAt,deleted:true,...fields};
}

export async function splitDocument(doc,pending){
    const rows=[];
    for(const type of TYPES)for(const item of doc[type])rows.push({type,item:await detach(item,pending)});
    return rows;
}
export async function insertRows(s,meta,rows,changed){
    const updates=[];
    for(const {type,item} of rows){
        const old=await request(s.records.get([meta.semester,type,item.id]));
        if(old&&JSON.stringify(bare(old))===JSON.stringify(item))continue;
        updates.push(putRecord(s,meta,type,item,old,changed));
    }
    checkBudget(meta);
    return updates;
}
