import {validateDocuments,MAX_DOCUMENTS,MAX_DOCUMENT_BYTES} from '../documents.js';
import {validatePhotos,MAX_PHOTOS,MAX_PHOTO_BYTES} from '../photos.js';
import {read,request} from './db.js';

const prefix='data:image/jpeg;base64,';
const kinds=['photos','documents'];
const jsonSize=value=>new TextEncoder().encode(JSON.stringify(value)).length;
export const uuid=()=>crypto.randomUUID?.()??crypto.getRandomValues(new Uint32Array(4)).join('-');
/** @typedef {{id:string, name:string, size:number}} Attachment */
export async function contentId(bytes,kind){
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    return kind+':'+Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
}
function bytesOf(encoded){
    if(Uint8Array.fromBase64)return Uint8Array.fromBase64(encoded);
    const text=atob(encoded),bytes=new Uint8Array(text.length);
    for(let i=0;i<text.length;i++)bytes[i]=text.charCodeAt(i);
    return bytes;
}
function validateReference(ref,kind){
    const limit=kind==='photos'?MAX_PHOTO_BYTES:MAX_DOCUMENT_BYTES;
    if(typeof ref?.id!=='string'||!ref.id.startsWith(kind+':')||!/^(photos|documents):[0-9a-f]{64}$/.test(ref.id)||
        typeof ref.name!=='string'||!ref.name.trim()||!Number.isSafeInteger(ref.size)||ref.size<1||ref.size>limit||
        ref.data!==undefined)throw Error('Некорректная ссылка на файл');
}
export function validateLinks(row){
    for(const kind of kinds){
        const files=row[kind]??[];
        if(!Array.isArray(files)||files.length>(kind==='photos'?MAX_PHOTOS:MAX_DOCUMENTS))throw Error('Некорректный список вложений');
        for(const file of files)validateReference(file,kind);
    }
    if(JSON.stringify(keys(row.semester,row))!==JSON.stringify(row.fileKeys))throw Error('Нарушена связь с вложением');
}
const staged=new WeakMap();
async function prepare(file,kind){
    if(staged.has(file))return staged.get(file);
    const image=kind==='photos';
    const [valid]=image?validatePhotos([file]):validateDocuments([file]);
    const bytes=bytesOf(image?valid.data.slice(prefix.length):valid.data);
    const id=await contentId(bytes,kind);
    const blob=new Blob([bytes],{type:image?'image/jpeg':'application/octet-stream'});
    const result={ref:{id,name:valid.name,size:blob.size},blob};
    staged.set(file,result);
    return result;
}

// Only newly supplied files carry data. Renaming a reference doesn't change its identity.
export async function detach(item,pending){
    const result={...item};
    for(const kind of kinds){
        const files=item[kind]??[];
        if(!Array.isArray(files)||files.length>(kind==='photos'?MAX_PHOTOS:MAX_DOCUMENTS))throw Error('Превышен лимит вложений');
        delete result[kind];
        for(const file of files){
            let ref=file;
            if(file.data!==undefined){
                const entry=await prepare(file,kind);
                pending.set(entry.ref.id,entry.blob);
                ref=entry.ref;
            }
            validateReference(ref,kind);
            (result[kind]??=[]).push({id:ref.id,name:ref.name,size:ref.size});
        }
    }
    return result;
}
export const attachments=item=>[...item?.photos??[],...item?.documents??[]];
export const keys=(semester,item)=>[...new Set(attachments(item).map(file=>semester+'|'+file.id))];
export const bare=({semester,type,revision,fileKeys,linkKeys,...item})=>item;

// Preserve the previous 24 MB serialized budget even when several owners
// reference the same Blob. No need to reconstruct base64 to count its bytes.
export function portableBytes(item){
    const projected={...item};let extra=0;
    for(const kind of kinds)if(item[kind])projected[kind]=item[kind].map(({name,size})=>{
        extra+=4*Math.ceil(size/3);
        return kind==='photos'?{name,data:prefix}:{name,size,data:''};
    });
    return jsonSize(projected)+extra;
}
export function track(changed,item){
    for(const file of attachments(item))changed.set(file.id,file.size);
}

// Owners are already inserted/deleted in the same transaction. Both indexes
// must agree that a file is orphaned before any bytes can be reclaimed.
export async function reconcile(stores,meta,changed,pending){
    const {semester}=meta;
    for(const [id,size] of changed){
        const key=[semester,id],linked=semester+'|'+id;
        const [file,records,drafts]=await Promise.all([
            request(stores.files.get(key)),request(stores.records.index('files').count(linked)),
            request(stores.drafts.index('files').count(linked))
        ]);
        const kind=id.split(':')[0];
        if(file&&file.size!==size)throw Error('Размер вложения не совпадает');
        if(!records&&!drafts){
            if(file){
                stores.files.delete(key);stores.blobs.delete(key);
                meta[kind]-=size;meta.fileCount--;
            }
            continue;
        }
        if(!file){
            const blob=pending.get(id);
            if(!blob||blob.size!==size)throw Error('Отсутствует вложение');
            stores.blobs.add(blob,key);meta[kind]+=size;meta.fileCount++;
        }
        stores.files.put({semester,id,kind,size,records,drafts});
    }
}
export async function verifiedBytes(blob,ref){
    if(!(blob instanceof Blob)||blob.size!==ref.size)throw Error('Файл отсутствует или повреждён');
    const bytes=new Uint8Array(await blob.arrayBuffer());
    if(await contentId(bytes,ref.id.split(':')[0])!==ref.id)throw Error('Содержимое файла повреждено');
    return bytes;
}
export async function loadBlob(db,semester,ref){
    if(ref.data){
        const entry=await prepare(ref,ref.data.startsWith(prefix)?'photos':'documents');
        return entry.blob;
    }
    const blob=await read(db,['blobs'],s=>request(s.blobs.get([semester,ref.id])));
    await verifiedBytes(blob,ref);
    return blob;
}
function encode(bytes){
    if(bytes.toBase64)return bytes.toBase64();
    let value='';
    for(let i=0;i<bytes.length;i+=16384)value+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return btoa(value);
}
export async function hydrate(item,blobs){
    const result={...item};
    for(const kind of kinds)if(item[kind]){
        result[kind]=[];
        for(const file of item[kind]){
            const {name,size}=file;
            const data=encode(await verifiedBytes(blobs.get(file.id),file));
            result[kind].push(kind==='photos'?{name,data:prefix+data}:{name,size,data});
        }
    }
    return result;
}

// A compact optional v7 checksum over the association of each file with its owner.
export function fileManifest(rows){
    const entries=[];
    for(const {type,item} of rows){
        const files=attachments(item);
        if(files.length)entries.push(JSON.stringify([type,item.id,files.map(f=>[f.id,f.name])]));
    }
    return contentId(new TextEncoder().encode(JSON.stringify(entries.sort())),'vault');
}
