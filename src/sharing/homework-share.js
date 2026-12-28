import {returnPoint} from '../ui/return-point.js';
import {openSurface} from '../engines/motion.js';
import {homeworkShareText,homeworkShareCapability} from '../core/homework-sharing.js';
import {icon} from '../ui/icons.js';
import {documentSize,DOCUMENT_FORMATS} from '../core/documents.js';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const button=(label,cls,fn)=>{const n=el('button',cls,label);n.type='button';n.addEventListener('click',fn);return n;};
function download(file){const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
export function createHomeworkShare(store){
    const dialog=el('dialog','hw-share-dialog');dialog.setAttribute('aria-labelledby','hw-share-title');
    const head=el('header','hw-share-head'), title=el('h2','','Поделиться заданием');title.id='hw-share-title';
    const close=button('','hw-share-close',()=>dialog.close());
    close.append(icon('close'));close.setAttribute('aria-label','Закрыть');head.append(title,close);
    const body=el('div','hw-share-body'),hint=el('p','hw-share-muted','Будет отправлено только это задание. Вложения выбери самостоятельно.'), preview=el('textarea','hw-share-preview');preview.readOnly=true;preview.rows=6;preview.setAttribute('aria-label','Текст для отправки');
    const list=el('div','hw-share-files'),fallback=el('div','hw-share-fallback'),status=el('p','hw-share-status');status.setAttribute('role','status');
    const actions=el('div','hw-share-actions');let record=null,restore=null,busy=false;
    const selected=()=>[...list.querySelectorAll('input:checked')].map(n=>n.value);
    let files=[],generation=0;
    const payload=()=>({text:preview.value,...(files.length?{files}:{})});
    async function prepare(){
        const token=++generation;
        native.disabled=true;fallback.replaceChildren();say('Загрузка вложений…');
        try{
            const prepared=await Promise.all(selected().map(async id=>{
                const photo=id.startsWith('p');
                const ref=record[photo?'photos':'documents'][Number(id.slice(1))];
                const name=photo?(ref.name.replace(/[^a-zа-яё0-9._ -]/gi,'_').replace(/\.[^.]+$/,'')||'Фото')+'.jpg':ref.name;
                const type=photo?'image/jpeg':DOCUMENT_FORMATS[name.split('.').pop().toLowerCase()];
                return new File([await store.blob(ref)],name,{type});
            }));
            if(token===generation){files=prepared;say('');refresh();}
        }catch(error){if(token===generation)say(error.message);}
    }
    const say=t=>{status.textContent=t;};
    const refresh=()=>{if(!record)return;let data;try{data=payload();}catch(e){say(e.message);native.disabled=true;return;}const supported=homeworkShareCapability(navigator,data);native.hidden=!supported;native.disabled=busy;copy.disabled=busy;saveText.disabled=busy;close.disabled=busy;list.querySelectorAll('input').forEach(n=>n.disabled=busy);fallback.replaceChildren();if(data.files?.length){fallback.append(el('p','hw-share-muted',supported?'Или скачай выбранные файлы отдельно.':'Этот браузер не поддерживает отправку выбранных вложений. Скопируй текст и скачай файлы отдельно.'));for(const file of data.files)fallback.append(button(`↓ ${file.name}`,'hw-share-secondary',()=>download(file)));}if(!supported&&!data.files?.length)fallback.append(el('p','hw-share-muted','Системная отправка недоступна. Можно скопировать текст или скачать его.'));};
    const native=button('Поделиться','hw-share-primary',async()=>{if(busy)return;try{const data=payload();if(!homeworkShareCapability(navigator,data)){refresh();return;}busy=true;refresh();await navigator.share(data);say('Передано системному меню отправки.');}catch(e){if(e.name!=='AbortError')say('Не удалось открыть отправку. Используй копирование или скачивание.');}finally{busy=false;refresh();}});
    const copy=button('Копировать текст','hw-share-secondary',async()=>{try{await navigator.clipboard.writeText(preview.value);say('Текст скопирован. Вложения не скопированы.');}catch{preview.focus();preview.select();say('Выделен текст — скопируй его вручную.');}});
    const saveText=button('Скачать текст','hw-share-secondary',()=>download(new File([preview.value],'1A-homework.txt',{type:'text/plain;charset=utf-8'})));
    actions.append(native,copy,saveText);body.append(hint,preview,list,actions,fallback,status);dialog.append(head,body);document.body.append(dialog);
    dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});dialog.addEventListener('close',()=>{if(dialog.open)return;record=null;generation++;files=[];list.replaceChildren();fallback.replaceChildren();preview.value='';say('');restore?.();restore=null;});
    return {open(item,subject,trigger){if(dialog.open)return;record=item;restore=returnPoint(trigger);preview.value=homeworkShareText(item,subject);list.replaceChildren();say('');const entries=[...(item.photos??[]).map((p,i)=>({id:`p${i}`,name:p.name,detail:'Фото'})),...(item.documents??[]).map((d,i)=>({id:`d${i}`,name:d.name,detail:documentSize(d.size)}))];if(entries.length){list.append(el('strong','','Вложения (необязательно)'));for(const e of entries){const label=el('label','hw-share-file'),input=el('input');input.type='checkbox';input.value=e.id;input.addEventListener('change',prepare);const text=el('span','');text.append(el('strong','',e.name),el('small','hw-share-muted',e.detail));label.append(input,text);list.append(label);}}refresh();openSurface(dialog,trigger);close.focus();}};
}
