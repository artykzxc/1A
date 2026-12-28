// Backup Center: parse and validate without changing stored data.
import {isSessionEvent} from './session-events.js';
export const BACKUP_VERSION=10;
export const MAX_BACKUP_BYTES=36_000_000;
const types=['homework','notes','materials'];
const hasSession=doc=>types.some(type=>doc?.[type].some(row=>isSessionEvent(row.sourceLesson)||isSessionEvent(row.dueLesson)));
// Preserve the previous wire format unless an actual start-only reference
// requires v9. A period preference on its own never upgrades an export.
const hasPackageRefs=doc=>types.some(type=>doc?.[type]?.some(row=>row.sourceLesson?.lessonId||row.dueLesson?.lessonId));
export const backupVersion=doc=>hasPackageRefs(doc)?BACKUP_VERSION:hasSession(doc)?9:doc.relationManifest?8:7;
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const validKey=k=>/^\d{4}-\d{1,2}-\d{1,2}\|(?:[12]-[1-6]-\d{1,2}-[A-Z]+|[1-9]\d{0,3}-[1-6]-\d{1,2}-[A-Z][A-Z0-9_]{0,23}\|[a-zA-Z][a-zA-Z0-9_-]{0,47})$/.test(k);
export function summarizePersonal(doc){
    const result={homework:0,notes:0,materials:0,photos:0,documents:0,deleted:0,bytes:0};
    if(!doc)return result;
    for(const type of types)for(const item of doc[type]??[]){
        if(item.deleted){result.deleted++;continue;}
        result[type]++;result.photos+=item.photos?.length??0;result.documents+=item.documents?.length??0;
    }
    result.bytes=new TextEncoder().encode(JSON.stringify(doc)).length;return result;
}
export function parseBackup(text,{semester,validatePersonal}){
    if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BACKUP_BYTES)throw Error('Файл резервной копии слишком большой');
    let v;try{v=JSON.parse(text);}catch{throw Error('Файл не является корректным JSON');}
    if(!record(v)||![1,2,3,4,5,6,7,8,9,BACKUP_VERSION].includes(v.version)||!record(v.notes)||!record(v.attendance)||(v.version>=2&&!record(v.settings)))throw Error('Неподдерживаемый формат резервной копии');
    if((v.semester??'2026-2027-03')!==semester)throw Error('Резервная копия другого семестра');
    const notes=Object.create(null),attendance=Object.create(null);let ignored=0;
    for(const [k,n] of Object.entries(v.notes)){
        if(validKey(k)&&record(n))notes[k]={hw:typeof n.hw==='string'?n.hw.slice(0,10000):'',status:n.status==='cancelled'?'cancelled':'normal'};else ignored++;
    }
    for(const [k,a] of Object.entries(v.attendance)){if(validKey(k)&&a===true)attendance[k]=true;else ignored++;}
    const personal=v.version>=3?validatePersonal(v.personal):null;
    const connected=types.some(type=>personal?.[type].some(item=>item.links?.length));
    const session=hasSession(personal),precise=hasPackageRefs(personal);
    if(precise!==(v.version===10)||(!precise&&session!==(v.version===9)))throw Error('Версия копии не соответствует ссылкам на занятия');
    if(v.version>=8){
        if((!connected&&!session&&!precise)||typeof v.personal.relationManifest!=='string'||typeof v.personal.fileManifest!=='string')
            throw Error('Неполный формат копии со связями');
    }else if(connected||v.personal?.relationManifest!==undefined)throw Error('Этот формат не поддерживает связи');
    const createdAt=typeof v.createdAt==='string'&&Number.isFinite(Date.parse(v.createdAt))?new Date(v.createdAt).toISOString():null;
    return {version:v.version,semester,relationManifest:v.personal?.relationManifest,fileManifest:v.personal?.fileManifest,createdAt,settings:v.version>=2?v.settings:null,notes,attendance,personal,ignored,summary:summarizePersonal(personal)};
}
export function backupFilename(date=new Date(),semester=''){
    return `1A-backup-${semester?semester+'-':''}${date.toISOString().replace(/[:.]/g,'-')}.json`;
}
export function formatBackupBytes(n){return n<1000?`${n} Б`:n<1000000?`${(n/1000).toFixed(1)} КБ`:`${(n/1000000).toFixed(2)} МБ`;}
