import {lessonKinds,lessonTime} from './lesson-deadlines.js';
import {validatePhotos} from './photos.js';
import {validateDocuments,DOCUMENT_FORMATS} from './documents.js';

export function homeworkShareText(item,subject){
    const lines=['Домашнее задание · 1A',String(subject||'Дисциплина')];
    if(item.title?.trim())lines.push('',item.title.trim());
    if(item.dueLesson){const l=item.dueLesson;lines.push('',`К занятию: ${l.date.split('-').reverse().join('.')} · ${lessonTime(l)} · ${lessonKinds[l.kind]} · группа ${l.group}`);}
    else if(item.dueDate)lines.push('',`Срок: ${item.dueDate.split('-').reverse().join('.')}`);
    else lines.push('','Без срока');
    return lines.join('\n');
}
const bytes=data=>Uint8Array.from(atob(data),c=>c.charCodeAt(0));
const safeName=name=>String(name).replace(/[\\/\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'_').slice(0,110);
export function homeworkShareFiles(item,selected=[],FileCtor=globalThis.File){
    const wanted=new Set(selected),files=[];
    for(const [i,p] of (item.photos??[]).entries())if(wanted.has(`p${i}`)){
        const [photo]=validatePhotos([p]);const name=safeName(photo.name).replace(/\.[^.]+$/,'')||`Фото-${i+1}`;
        files.push(new FileCtor([bytes(photo.data.split(',')[1])],`${name}.jpg`,{type:'image/jpeg'}));
    }
    for(const [i,d] of (item.documents??[]).entries())if(wanted.has(`d${i}`)){
        const [doc]=validateDocuments([d]);files.push(new FileCtor([bytes(doc.data)],doc.name,{type:DOCUMENT_FORMATS[doc.name.split('.').pop().toLowerCase()]}));
    }
    return files;
}
export function homeworkShareCapability(nav,payload){
    if(typeof nav?.share!=='function')return false;
    if(typeof nav.canShare==='function'){try{return nav.canShare(payload);}catch{return false;}}
    return !payload.files?.length;
}
