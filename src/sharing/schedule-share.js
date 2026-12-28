import {returnPoint} from '../ui/return-point.js';
import {openSurface} from '../engines/motion.js';
import {drawSchedule,scheduleShareText,scheduleFilename} from '../core/schedule-sharing.js';
import {icon} from '../ui/icons.js';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
export function createScheduleShare({getSnapshot,sessionTitle}){
 const dialog=el('dialog','schedule-share-dialog');dialog.setAttribute('aria-labelledby','schedule-share-title');
 const head=el('header','schedule-share-head'),title=el('h2','','Поделиться расписанием');title.id='schedule-share-title';
 const close=button('',()=>dialog.close());
 close.append(icon('close'));close.setAttribute('aria-label','Закрыть');head.append(title,close);
 const body=el('div','schedule-share-body'),hint=el('p','','В изображении только расписание выбранной группы. Личные записи не передаются.');const label=el('label','schedule-share-period','Период');const select=el('select');for(const [v,t] of [['day','Выбранный день'],['week','Учебная неделя']]){const o=el('option','',t);o.value=v;select.append(o);}label.append(select);const preview=el('img','schedule-share-preview');preview.alt='Предпросмотр расписания';const actions=el('div','schedule-share-actions'),status=el('p','schedule-share-status');status.setAttribute('role','status');
 let restore=null,url='',file=null,snapshot=null,revision=0;
 function button(text,fn){const b=el('button','',text);b.type='button';b.addEventListener('click',fn);return b;}
 function release(){if(url)URL.revokeObjectURL(url);url='';preview.removeAttribute('src');file=null;}
 const save=button('Скачать PNG',()=>{if(!file||!url)return;const a=el('a');a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();});
 const share=button('Поделиться PNG',async()=>{if(!file)return;try{await navigator.share({files:[file]});}catch(e){if(e.name!=='AbortError')status.textContent='Не удалось отправить. Можно скачать PNG.';}});
 const copy=button('Копировать текст',async()=>{if(!snapshot)return;const text=scheduleShareText(snapshot);try{await navigator.clipboard.writeText(text);status.textContent='Текст скопирован.';}catch{const b=new Blob([text],{type:'text/plain;charset=utf-8'});const href=URL.createObjectURL(b);const a=el('a');a.href=href;a.download='1A-schedule.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),2000);status.textContent='Копирование недоступно, подготовлен текстовый файл.';}});
 save.prepend(icon('download'));share.prepend(icon('share'));
 actions.append(save,share,copy);body.append(hint,label,preview,actions,status);dialog.append(head,body);document.body.append(dialog);
 async function refresh(){const token=++revision;release();snapshot=null;save.disabled=true;copy.disabled=true;share.hidden=true;status.textContent='Подготовка изображения…';try{snapshot=getSnapshot(select.value);copy.disabled=false;const canvas=el('canvas');drawSchedule(canvas,snapshot);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(token!==revision||!dialog.open)return;if(!blob)throw Error('PNG недоступен');file=new File([blob],scheduleFilename(snapshot),{type:'image/png'});url=URL.createObjectURL(blob);preview.src=url;save.disabled=false;try{share.hidden=!(typeof navigator.share==='function'&&navigator.canShare?.({files:[file]}));}catch{share.hidden=true;}status.textContent='Изображение готово.';}catch{if(token===revision)status.textContent='Не удалось создать PNG. Попробуй копирование текста.';}}
 select.addEventListener('change',refresh);dialog.addEventListener('close',()=>{if(dialog.open)return;revision++;release();snapshot=null;restore?.();restore=null;});
 return {get isOpen(){return dialog.open;},open(trigger,winter=false,whole=false){
    if(dialog.open)return;
    restore=returnPoint(trigger);
    select.options[1].value=winter?'session':'week';
    select.options[1].textContent=winter?'Вся сессия':'Учебная неделя';
    select.value=whole?'session':'day';
    hint.textContent=winter&&sessionTitle?sessionTitle+' · время Бишкека. Личные записи не передаются.':winter?'Общий график ПИ по времени Бишкека. Сверьте даты своей группы. Личные записи не передаются.':'В изображении только расписание выбранной группы. Личные записи не передаются.';
    openSurface(dialog,trigger);refresh();
 }};
}
