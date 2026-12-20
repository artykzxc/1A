// Local documents are opaque downloads: never rendered as HTML or executed.
export const MAX_DOCUMENTS=3;
export const MAX_DOCUMENT_BYTES=5_000_000;
export const DOCUMENT_FORMATS=Object.freeze({pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',txt:'text/plain',csv:'text/csv',md:'text/markdown'});
export const DOCUMENT_ACCEPT=Object.keys(DOCUMENT_FORMATS).map(ext=>'.'+ext).join(',');
const office={docx:'word/document.xml',xlsx:'xl/workbook.xml',pptx:'ppt/presentation.xml'};
const error=message=>{throw Error(message);};
function fileName(name){
    if(typeof name!=='string'||!name.trim()||name.length>180||/[\x00-\x1f\x7f/\\\u202a-\u202e\u2066-\u2069]/.test(name))error('Некорректное имя файла');
    const clean=name.trim(), ext=clean.split('.').pop().toLowerCase();
    if(!clean.includes('.')||!Object.hasOwn(DOCUMENT_FORMATS,ext))error('Разрешены PDF, DOCX, XLSX, PPTX, TXT, CSV, MD');
    return {name:clean,ext};
}
// Bound the ZIP directory scan; do not decompress or execute Office contents.
function officeDirectory(bytes,ext){
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength), n=bytes.length;
    if(n<22||v.getUint32(0,true)!==0x04034b50)return false;
    let e=n-22;while(e>=Math.max(0,n-65557)){if(v.getUint32(e,true)===0x06054b50&&e+22+v.getUint16(e+20,true)===n)break;e--;}
    if(e<Math.max(0,n-65557)||v.getUint16(e+4,true)||v.getUint16(e+6,true))return false;
    const count=v.getUint16(e+10,true),size=v.getUint32(e+12,true),start=v.getUint32(e+16,true);
    if(!count||count>10000||count!==v.getUint16(e+8,true)||start+size!==e)return false;
    let p=start;const names=new Set();
    for(let i=0;i<count;i++){
        if(p+46>e||v.getUint32(p,true)!==0x02014b50||(v.getUint16(p+8,true)&1))return false;
        const len=v.getUint16(p+28,true),extra=v.getUint16(p+30,true),comment=v.getUint16(p+32,true),next=p+46+len+extra+comment;
        if(!len||next>e)return false;
        const name=new TextDecoder().decode(bytes.subarray(p+46,p+46+len));
        if(/vbaproject|vbadata|activex/i.test(name))return false;
        names.add(name);p=next;
    }
    return p===e&&names.has('[Content_Types].xml')&&names.has(office[ext]);
}
function checkBytes(bytes,ext){
    if(!bytes.length||bytes.length>MAX_DOCUMENT_BYTES)error('Документ должен быть не больше 5 МБ');
    if(ext==='pdf'){
        if(new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')error('Некорректный PDF');
    }else if(office[ext]){
        if(!officeDirectory(bytes,ext))error('Некорректный или неподдерживаемый документ Office');
    }else{
        let value;try{value=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{error('Текстовый файл должен быть в UTF-8');}
        if(value.includes('\0'))error('Некорректный текстовый файл');
    }
}
function decode(data){
    if(typeof data!=='string'||!data.length||data.length>Math.ceil(MAX_DOCUMENT_BYTES/3)*4||data.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))error('Некорректное вложение');
    if(Uint8Array.fromBase64)return Uint8Array.fromBase64(data);
    const raw=atob(data),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return bytes;
}
function encode(bytes){if(bytes.toBase64)return bytes.toBase64();let value='';for(let i=0;i<bytes.length;i+=16384)value+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(value);}
export function validateDocuments(raw=[]){
    if(!Array.isArray(raw)||raw.length>MAX_DOCUMENTS)error(`До ${MAX_DOCUMENTS} документов на запись`);
    return raw.map(file=>{const {name,ext}=fileName(file?.name),bytes=decode(file.data);checkBytes(bytes,ext);if(file.size!==bytes.length)error('Некорректный размер файла');return {name,size:bytes.length,data:file.data};});
}
export async function prepareDocument(file){
    const {name,ext}=fileName(file?.name);if(!file.size||file.size>MAX_DOCUMENT_BYTES)error('Документ должен быть не больше 5 МБ');
    const bytes=new Uint8Array(await file.arrayBuffer());checkBytes(bytes,ext);return {name,size:bytes.length,data:encode(bytes)};
}
export function downloadDocument(file,blob){
    const {name}=fileName(file.name);
    // Force download, not inline execution; use an opaque MIME type.
    const url=URL.createObjectURL(new Blob([blob??decode(file.data)],{type:'application/octet-stream'}));
    const link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export const documentSize=size=>size>=1_000_000?`${(size/1_000_000).toFixed(1)} МБ`:`${Math.max(1,Math.ceil(size/1000))} КБ`;
