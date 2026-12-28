import {curriculumCard} from '../ui/curriculum.js';
import {taskReceipt} from '../ui/task-receipt.js';
import {initWriting} from './writing.js';
import {isSessionEvent,sessionLabel,startLabel,startMinutes} from '../core/session-events.js';
import {returnPoint,focusHere} from '../ui/return-point.js';
import {openSurface,moveContent} from '../engines/motion.js';
import {createReader} from '../ui/reader.js';
import {canReadText} from '../core/reading.js';
import {previewAttachment} from '../ui/attachment.js';
import {createConnections} from './connections.js';
import {draftSession} from '../core/drafts.js';
import {createRecovery} from './recovery.js';
import {icon,courseIcon} from '../ui/icons.js';
// Academic Workspace 1.0 — local, semester-scoped personal records.
import {localDate, lessonTargetId, lessonLabel, lessonTime, lessonKinds, groupLessonDays, isHomeworkOverdue} from '../core/lesson-deadlines.js';
import {createHomeworkShare} from '../sharing/homework-share.js';
import {MAX_PHOTOS, preparePhoto} from '../core/photos.js';
import {MAX_DOCUMENTS,DOCUMENT_ACCEPT,prepareDocument,downloadDocument,documentSize} from '../core/documents.js';
export {localDate};
export function homeworkSummary(items, today = localDate(), now = new Date()) {
    const open = items.filter(item => !item.done);
    return { open: open.length, done: items.length-open.length, overdue: open.filter(item => isHomeworkOverdue(item,now,today)).length };
}
const dateLabel = value => value ? new Date(value+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'}) : 'Без срока';
const statusText = {loading:'Загрузка…',empty:'Локальное хранилище готово',saved:'Сохранено на устройстве',indexeddb:'На устройстве',localstorage:'На устройстве',memory:'Только текущий сеанс! Сделайте экспорт в настройках.',recovery:'Хранилище требует восстановления. Запись заблокирована.'};
const el = (tag, cls, text) => { const node=document.createElement(tag); if(cls)node.className=cls; if(text!==undefined)node.textContent=text; return node; };
const button = (text, cls, action) => {const node=el('button',cls,text);node.type='button';node.addEventListener('click',action);return node;};
export function createWorkspace({store, previousLesson, getPair, ready=store.ready, semester, subjects, getCapture, getSubject, getUpcoming=()=>[], onChange=()=>{}, sound=()=>{}}) {
    const dialog=el('dialog','aw-dialog');dialog.id='academic-workspace';dialog.setAttribute('aria-labelledby','aw-title');
    dialog.innerHTML=`
        <div class="aw-shell">
            <header class="aw-header">
                <div class="aw-top">
                    <h2 id="aw-title"></h2>
                    <select class="aw-subject" aria-label="Дисциплина" hidden></select>
                    <button type="button" class="aw-close" aria-label="Закрыть дисциплину">×</button>
                </div>
                <p class="aw-teacher"></p>
            </header>
            <nav class="aw-tabs" aria-label="Разделы дисциплины">
                <button type="button" data-tab="homework">Задания <span class="aw-tab-count"></span></button>
                <button type="button" data-tab="notes">Заметки</button>
                <button type="button" data-tab="materials">Материалы</button>
                <button type="button" data-tab="overview">Обзор</button>
            </nav>
            <div class="aw-scroll">
                <div class="aw-content"></div>
                <form id="aw-editor" class="aw-form" hidden>
                    <h3 class="aw-form-title"></h3>
                    <div class="aw-types" role="group" aria-label="Тип записи">
                        <button type="button" data-capture="homework">Задание</button>
                        <button type="button" data-capture="notes">Заметка</button>
                        <button type="button" data-capture="materials">Материал</button>
                    </div>
                    <div class="aw-origins" role="group" aria-label="На каком занятии получена запись"></div>
                    <label class="aw-field aw-material-field" hidden>Название материала
                        <input name="materialTitle" maxlength="200" placeholder="Например, лекция 3">
                    </label>
                    <label class="aw-field aw-material-field" hidden>Ссылка (необязательно)
                        <input name="materialUrl" type="url" maxlength="2048" placeholder="https://…">
                    </label>
                    <div class="aw-field aw-compose-field">
                        <div class="aw-body-head">
                            <label class="aw-input-label" for="aw-body"></label>
                            <button type="button" class="aw-jump-due" aria-controls="aw-deadlines"></button>
                            <button type="button" class="aw-expand" aria-label="Развернуть поле текста" aria-expanded="false" aria-controls="aw-body"></button>
                        </div>
                        <textarea id="aw-body" name="body" rows="3" maxlength="10000" aria-keyshortcuts="Control+Enter Meta+Enter"></textarea>
                    </div>
                    <div class="aw-tools">
                        <button type="button" class="aw-photo-add aw-secondary"><span class="aw-tool-label">Фото <span class="aw-photo-count"></span></span></button>
                        <button type="button" class="aw-doc-add aw-secondary"><span class="aw-tool-label">Файл <span class="aw-doc-count"></span></span></button>
                        <button type="button" class="cw-picker">Библиотека</button>
                    </div>
                    <input type="file" accept="image/*" multiple class="aw-photo-input" hidden>
                    <input type="file" class="aw-doc-input" multiple hidden>
                    <p class="aw-photo-message" role="status"></p>
                    <p class="aw-doc-message aw-photo-message" role="status"></p>
                    <div class="cw-selection"></div>
                    <div class="aw-photo-grid aw-draft-photos"></div>
                    <div class="aw-draft-docs aw-doc-list"></div>
                    <fieldset class="aw-date" id="aw-deadlines">
                        <legend>К какому занятию?</legend>
                        <p class="aw-deadline-help"></p>
                        <div class="aw-deadline-options"></div>
                        <input type="hidden" name="due">
                    </fieldset>
                    <details class="aw-help">
                        <summary>Форматы и ограничения файлов</summary>
                        <p>До 4 фото из галереи или камеры, сжатие на устройстве. PDF, DOCX, XLSX, PPTX, TXT, CSV, MD · до 3 файлов по 5 МБ.</p>
                    </details>
                </form>
            </div>
            <footer class="aw-footer">
                <p class="aw-message" role="status" aria-live="polite"></p>
                <p class="aw-storage"></p>
                <p class="aw-draft-status" role="status"></p>
                <button type="button" class="aw-add aw-primary">+ Добавить задание</button>
                <div class="aw-form-actions" hidden>
                    <button type="button" class="aw-cancel aw-secondary">Отмена</button>
                    <button type="submit" form="aw-editor" class="aw-primary">Сохранить</button>
                </div>
            </footer>
        </div>`;
    document.body.append(dialog);
    const homeworkShare=createHomeworkShare(store);
    const reader=createReader({store,sound});

    const $=sel=>dialog.querySelector(sel), form=$('.aw-form'), body=form.elements.body, due=form.elements.due, content=$('.aw-content'), add=$('.aw-add');
    let subject=null, info=null, tab='homework', editing=null, pending=false, restore=null, loaded=false, scrollBefore=0, sourceScreen=null, deadlineChoices=new Map(), draftPhotos=[],draftDocuments=[];
    const scroll=$('.aw-scroll'),offsets=new Map();
    const viewKey=()=>subject+':'+tab;
    let editorReturn=null;
    const writing=initWriting(dialog,form);
    function paintCourse(){
        const title=$('#aw-title');
        title.replaceChildren(courseIcon(subject,title),el('span','',info.name));
        $('.aw-teacher').textContent=info.teachers;
    }
    const receipt=taskReceipt($('.aw-footer'));
    $('.aw-close').replaceChildren(icon('close'));
    for(const button of dialog.querySelectorAll('[data-capture]')){
        button.prepend(icon(button.dataset.capture==='homework'?'tasks':button.dataset.capture));
    }
    const materialTitle=form.elements.materialTitle, materialUrl=form.elements.materialUrl;
    const notice=$('.aw-message');
    function tell(message,state='error'){
        notice.dataset.state=message?state:'idle';
        notice.textContent=message;
    }
    function warn(message){tell(message);sound('error',notice);}
    const writable=()=>loaded && store.status!=='recovery' && !pending;
    const dirty=()=>session&&session.status!=='idle';
    $('.aw-photo-add').prepend(icon('photo'));
    $('.aw-doc-add').prepend(icon('file'));
    $('.aw-form-actions [type=submit]').prepend(icon('done'));
    const viewport=window.visualViewport;
    function fitKeyboard(){
        if(!viewport||viewport.scale!==1)return;
        dialog.style.setProperty('--editor-height',viewport.height+'px');
        dialog.style.setProperty('--editor-top',viewport.offsetTop+'px');
        dialog.classList.toggle('aw-short',viewport.height<450);
    }
    function protectDraft(event){
        if(!pending&&(!dirty()||session.status==='saved'))return;
        event.preventDefault();
        event.returnValue=true;
    }
    function showEditor(visible){
        if(!visible)writing.collapse();
        form.hidden=!visible;
        dialog.classList.toggle('aw-editing',visible);
        content.hidden=visible;
        $('.aw-tabs').hidden=visible;
        $('.aw-form-actions').hidden=!visible;
        add.hidden=visible||tab==='overview';
        if(visible){
            $('.aw-scroll').scrollTop=0;
            $('.aw-help').open=false;
            window.addEventListener('beforeunload',protectDraft);
            viewport?.addEventListener('resize',fitKeyboard);
            viewport?.addEventListener('scroll',fitKeyboard);
            fitKeyboard();
        }else{
            window.removeEventListener('beforeunload',protectDraft);
            viewport?.removeEventListener('resize',fitKeyboard);
            viewport?.removeEventListener('scroll',fitKeyboard);
            dialog.classList.remove('aw-short');
        }
    }
    function updateStatus(){
        const status=store.status;
        $('.aw-storage').textContent=statusText[status]??status;
        $('.aw-storage').dataset.warning=String(['memory','recovery'].includes(status));
        add.disabled=$('.aw-form-actions [type=submit]').disabled=!writable();
        $('.aw-close').disabled=$('.aw-cancel').disabled=body.disabled=subjectSelect.disabled=pending;
        materialTitle.disabled=materialUrl.disabled=pending||tab!=='materials';
        for(const control of form.querySelectorAll('[data-capture],.aw-origin,.aw-expand,.aw-jump-due,.aw-date,input[type=file],.aw-draft-photos button,.aw-draft-docs button,.cw-selection button')){
            control.disabled=pending;
        }
        $('.cw-picker').disabled=!writable();
        $('.aw-photo-add').disabled=!writable()||draftPhotos.length>=MAX_PHOTOS;
        $('.aw-doc-add').disabled=!writable()||draftDocuments.length>=MAX_DOCUMENTS;
    }
    const photoInput=$('.aw-photo-input'), photoMessage=$('.aw-photo-message');
    function photoGrid(photos, editable=false){
        const grid=el('div','aw-photo-grid');
        for(const [index,photo] of photos.entries()){
            const tile=el('div','aw-photo-tile');
            const preview=button('','aw-photo-preview',()=>reader.photos(photos,index,preview));preview.dataset.returnKey='photo:'+(photo.id??index);
            preview.setAttribute('aria-label',`Открыть фото ${index+1}: ${photo.name}`);
            const image=el('img');image.decoding='async';previewAttachment(image,photo,store);preview.append(image);tile.append(preview);
            if(editable){const remove=button('×','aw-photo-remove',()=>{draftPhotos=draftPhotos.filter((_,i)=>i!==index);photoMessage.textContent='';docMessage.textContent='';paintDraftPhotos();paintDraftDocuments();autosave();$('.aw-photo-add').focus({preventScroll:true});});remove.setAttribute('aria-label',`Убрать фото ${index+1}`);tile.append(remove);}
            grid.append(tile);
        }return grid;
    }
    function paintDraftPhotos(){
        $('.aw-draft-photos').replaceChildren(...photoGrid(draftPhotos,true).children);$('.aw-photo-count').textContent=`${draftPhotos.length} / ${MAX_PHOTOS}`;updateStatus();
    }
    $('.aw-photo-add').addEventListener('click',()=>{if(writable()&&draftPhotos.length<MAX_PHOTOS)photoInput.click();});
    photoInput.addEventListener('change',async()=>{
        const files=Array.from(photoInput.files??[]);photoInput.value='';if(!files.length||!editing||!writable())return;
        const available=MAX_PHOTOS-draftPhotos.length;if(available<=0)return;
        pending=true;updateStatus();dialog.querySelectorAll('[data-tab],.aw-content button').forEach(b=>b.disabled=true);photoMessage.textContent='Обработка фото…';
        const errors=[], added=[];try{
            for(const file of files.slice(0,available))try{added.push(await preparePhoto(file));}catch(error){errors.push(`${file.name}: ${error.message}`);}
            if(added.length)draftPhotos=[...draftPhotos,...added];
            if(files.length>available)errors.push(`Можно прикрепить максимум ${MAX_PHOTOS} фото.`);
            photoMessage.textContent=[added.length?`Добавлено фото: ${added.length}.`:'',...errors].filter(Boolean).join(' ');
        }finally{pending=false;paintDraftPhotos();render();autosave();}
        if(added.length)sound('attach',$('.aw-photo-add'));
        else if(errors.length)sound('error',photoMessage);
    });
    const docInput=$('.aw-doc-input'),docMessage=$('.aw-doc-message');docInput.accept=DOCUMENT_ACCEPT;
    function documentList(files,editable=false){
        const list=el('div','aw-doc-list');
        for(const [index,file] of files.entries()){
            const row=el('div','aw-doc-row'),badge=el('span','aw-doc-type',file.name.split('.').pop().toUpperCase());
            const readable=canReadText(file.name);
            const info=readable?button('','aw-doc-info aw-doc-read',()=>reader.document(file,info)):el('div','aw-doc-info');
            const label=el('span');
            label.append(el('strong','',file.name),el('small','aw-muted',(readable?'Читать · ':'')+documentSize(file.size)));
            info.append(label);
            if(readable){
                info.dataset.returnKey='doc:'+(file.id??index);
                info.append(icon('next'));
            }
            const download=button('','aw-secondary aw-doc-action',async()=>{
                if(download.disabled)return;
                download.disabled=true;
                if(row.nextElementSibling?.classList.contains('aw-file-error'))row.nextElementSibling.remove();
                try{downloadDocument(file,await store.blob(file));}
                catch(error){
                    const notice=el('p','aw-file-error',error.message);
                    notice.setAttribute('role','alert');
                    row.after(notice);
                }finally{download.disabled=false;}
            });
            download.append(icon('download'));
            download.setAttribute('aria-label',`Скачать ${file.name}`);row.append(badge,info,download);
            if(editable){const remove=button('×','aw-secondary aw-doc-action',()=>{draftDocuments=draftDocuments.filter((_,i)=>i!==index);docMessage.textContent='';paintDraftDocuments();autosave();$('.aw-doc-add').focus({preventScroll:true});});remove.setAttribute('aria-label',`Убрать ${file.name}`);row.append(remove);}
            list.append(row);
        }return list;
    }
    function paintDraftDocuments(){
        $('.aw-draft-docs').replaceChildren(...documentList(draftDocuments,true).children);$('.aw-doc-count').textContent=`${draftDocuments.length} / ${MAX_DOCUMENTS}`;updateStatus();
    }
    $('.aw-doc-add').addEventListener('click',()=>{if(writable()&&draftDocuments.length<MAX_DOCUMENTS)docInput.click();});
    docInput.addEventListener('change',async()=>{
        const files=Array.from(docInput.files??[]);docInput.value='';if(!files.length||!editing||!writable())return;
        const available=MAX_DOCUMENTS-draftDocuments.length;if(available<=0)return;
        pending=true;updateStatus();dialog.querySelectorAll('[data-tab],.aw-content button').forEach(b=>b.disabled=true);docMessage.textContent='Проверка документов…';
        const added=[],errors=[];try{
            for(const file of files.slice(0,available))try{added.push(await prepareDocument(file));}catch(error){errors.push(`${file.name}: ${error.message}`);}
            if(added.length)draftDocuments=[...draftDocuments,...added];
            if(files.length>available)errors.push(`Можно прикрепить максимум ${MAX_DOCUMENTS} документа.`);
            docMessage.textContent=[added.length?`Добавлено документов: ${added.length}.`:'',...errors].filter(Boolean).join(' ');
        }finally{pending=false;paintDraftDocuments();render();autosave();}
        if(added.length)sound('attach',$('.aw-doc-add'));
        else if(errors.length)sound('error',docMessage);
    });
    function paintDeadlineChoices(item){
        const options=$('.aw-deadline-options');options.replaceChildren();deadlineChoices=new Map();
        const upcoming=getUpcoming(subject);
        const savedTarget=item?.dueLesson;
        const exactMatch=savedTarget&&upcoming.some(t=>lessonTargetId(t)===lessonTargetId(savedTarget)&&t.end===savedTarget.end);
        const current=savedTarget?(exactMatch?lessonTargetId(savedTarget):'saved-lesson'):item?.dueDate?'date':'none';
        const rows=[];
        const daily=el('label','aw-any-day'),calendar=el('input');
        calendar.type='date';calendar.max='9999-12-31';
        calendar.setAttribute('aria-label','Сдать до конца дня, без привязки к паре');
        daily.append(icon('calendar'),el('span','','До конца дня'),calendar);
        if(current==='date'){
            calendar.value=item.dueDate;
            deadlineChoices.set('date',{dueDate:item.dueDate,dueLesson:null});
        }
        const selectKey=key=>{
            due.value=key;
            daily.dataset.selected=String(key==='date');
            if(key!=='date')calendar.value='';
            writing.deadline(deadlineChoices.get(key));
            for(const row of rows){
                const active=row.keys.includes(key);
                row.radio.checked=active;
                if(row.select){
                    row.chooser.hidden=!active;
                    if(active)row.select.value=key;
                }
                const target=deadlineChoices.get(active?key:row.select?.value??row.keys[0])?.dueLesson;
                if(row.day&&target){
                    row.label.dataset.kind=target.kind;
                    row.detail.textContent=`${lessonTime(target)} · ${lessonKinds[target.kind]}${row.keys.length>1&&!active?` · ещё ${row.keys.length-1}`:''}`+(target.rooms?' · ауд. '+target.rooms:'');
                }
            }
        };
        options.onchange=()=>{autosave();sound('touch');};
        const addOption=(key,target,date,title,detail,kind)=>{
            deadlineChoices.set(key,{dueDate:date,dueLesson:target});
            const label=el('label','aw-deadline-option');if(kind)label.dataset.kind=kind;
            const radio=el('input');radio.type='radio';radio.name='due-choice';radio.value=key;
            radio.addEventListener('change',()=>selectKey(key));
            const text=el('span','aw-deadline-copy');text.append(el('strong','',title));if(detail)text.append(el('small','',detail));
            label.append(radio,text);options.append(label);rows.push({radio,label,keys:[key]});
        };
        if(savedTarget&&!exactMatch)addOption(current,item.dueLesson,item.dueDate,lessonLabel(item.dueLesson),`${isSessionEvent(savedTarget)?'Сохранённый срок':'Сохранённая пара'} · группа ${item.dueLesson.group} · вне списка ближайших`,item.dueLesson.kind);
        // Date-only work uses the same contract as imported personal tasks.
        // Choosing a date never manufactures an event or changes its source.
        calendar.onchange=()=>{
            if(calendar.value&&calendar.validity.valid){
                deadlineChoices.set('date',{dueDate:calendar.value,dueLesson:null});
                selectKey('date');
            }else if(!calendar.value&&!calendar.validity.badInput&&due.value==='date')selectKey('none');
        };
        if(current==='date')options.append(daily);
        for(const [i,day] of groupLessonDays(upcoming).entries()){
            const keys=day.lessons.map(t=>lessonTargetId(t));
            day.lessons.forEach((t,j)=>deadlineChoices.set(keys[j],{dueDate:t.date,dueLesson:t}));
            const group=el('div','aw-deadline-day'),label=el('label','aw-deadline-option');
            const radio=el('input');radio.type='radio';radio.name='due-choice';radio.value=keys[0];
            const text=el('span','aw-deadline-copy'),detail=el('small');
            const title=new Date(day.date+'T12:00:00').toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'long'});
            text.append(el('strong','',`${title}${i===0?' · ближайший день':''}`),detail);label.append(radio,text);group.append(label);
            const row={radio,label,keys,day,detail};
            if(keys.length>1){
                const chooser=el('label','aw-deadline-time-choice');chooser.hidden=true;
                const select=el('select');chooser.append(el('span','','Конкретная пара'),select);
                day.lessons.forEach((t,j)=>{const option=el('option','',`${lessonTime(t)} · ${lessonKinds[t.kind]} · ауд. ${t.rooms}`);option.value=keys[j];select.append(option);});
                select.addEventListener('change',()=>selectKey(select.value));group.append(chooser);row.select=select;row.chooser=chooser;
            }
            radio.addEventListener('change',()=>selectKey(row.select?.value??keys[0]));
            rows.push(row);options.append(group);
        }
        if(current!=='date')options.append(daily);
        addOption('none',null,null,'Без срока','Можно выполнить в любое время');
        selectKey(item?current:!info.pair&&upcoming.length?lessonTargetId(upcoming[0]):'none');
        $('.aw-date legend').textContent='Когда сдать?';
        $('.aw-deadline-help').textContent=info.pair?
            (upcoming.length?'Выберите срок до начала события по Бишкеку.':'Новых событий по дисциплине в графике нет.'):
            upcoming.length?'До начала пары или до конца выбранного дня.':'Ближайших занятий нет. Выберите дату или оставьте без срока.';
    }
    const subjectSelect=$('.aw-subject'),kindButtons=[...form.querySelectorAll('[data-capture]')];
    const draftStatus=$('.aw-draft-status'),drafts=store.drafts;
    let session=null,sourceLesson=null,choices=[];
    const types={homework:'Задание',notes:'Текст заметки',materials:'Описание материала'};
    const prompts={homework:'Что нужно сделать?',notes:'Основная мысль, формула или вопрос…',materials:'Текст или пояснение к файлам…'};
    const statuses={writing:'Сохраняю черновик…',saved:'Черновик на устройстве',error:'Изменения черновика не сохранены. Не закрывайте редактор.'};
    for(const code of Object.keys(subjects).sort((a,b)=>subjects[a].localeCompare(subjects[b],'ru'))){
        subjectSelect.add(new Option(subjects[code],code));
    }
    const refreshDrafts=createRecovery({store:drafts,subjects,async resume(draft,button){
        await ready;
        if(!writable()||dialog.open)throw Error('Редактор сейчас недоступен');
        if(draft.itemId){
            await store.refresh();
            const saved=store.list(draft.subject,{includePhotos:false})[draft.tab].find(x=>x.id===draft.itemId);
            if(!saved||saved.updatedAt!==draft.baseTime){
                if(!confirm('Исходная запись изменилась или удалена. Восстановить как новую?'))return;
                draft.itemId=null;
            }
        }
        open(draft.subject,button,null,{tab:draft.tab,compose:true,draft});
    }});
    void refreshDrafts();
    window.addEventListener('focus',()=>{if(!dialog.open)void refreshDrafts();});

    let draftLinks=[],lessonContext=null;
    const connections=createConnections({
        store,previousLesson,getPair,semester,subjects,sound,photoGrid,documentList,paragraph:reader.paragraph,isEditing:()=>!!editing,
        compose(kind,code,ref,links,photo){
            if(!writable()||editing)return;
            subject=code;info=getSubject(code);tab=kind;
            paintCourse();
            const context={choices:ref?[{ref,label:'Источник'}]:[]};
            begin(null,{context,links});
            if(links.length)autosave();
            sound('capture');
            if(photo)photoInput.click();
        }
    });
    const picker=$('.cw-picker');
    picker.prepend(icon('materials'));
    function paintLinks(){
        const host=$('.cw-selection');
        host.replaceChildren();
        if(!draftLinks.length)return;
        const heading=el('div','cw-linked-title','Связанные записи · '+draftLinks.length);
        heading.prepend(icon('links'));
        host.append(heading,connections.linked(draftLinks,ref=>{
            if(!writable())return;
            draftLinks=draftLinks.filter(x=>x!==ref);
            paintLinks();autosave();picker.focus({preventScroll:true});
        }));
    }
    picker.onclick=()=>{
        if(!writable()||!editing)return;
        picker.focus({preventScroll:true});
        connections.picker({
            subject,owner:{semester,type:tab,id:editing.id},links:draftLinks,photos:draftPhotos,documents:draftDocuments,
            accept(selected){
                for(const {ref,file,kind} of selected){
                    if(ref)draftLinks=[...draftLinks,ref];
                    else if(kind==='photos')draftPhotos=[...draftPhotos,file];
                    else draftDocuments=[...draftDocuments,file];
                }
                paintLinks();paintDraftPhotos();paintDraftDocuments();autosave();
                if(selected.length)sound('attach',picker);
                picker.scrollIntoView({block:'nearest'});
            }
        });
    };
    let idleAnnouncement;
    function paintStatus(value){
        // Expose the real write state immediately, but avoid a live region
        // announcement per keystroke. Never delay a storage error.
        clearTimeout(idleAnnouncement);
        if(value==='writing')draftStatus.setAttribute('aria-busy','true');
        draftStatus.dataset.state=value;
        draftStatus.textContent=statuses[value]??'';
        if(value==='saved'){
            idleAnnouncement=setTimeout(()=>draftStatus.removeAttribute('aria-busy'),650);
        }else if(value!=='writing')draftStatus.removeAttribute('aria-busy');
        $('.aw-cancel').textContent=value==='idle'?'Отмена':'Удалить черновик';
        $('.aw-cancel').classList.toggle('aw-discard',value!=='idle');
    }
    function autosave(){
        if(!session||pending||form.hidden)return;
        tell('');
        const draft={tab,subject,links:draftLinks,itemId:editing.id,baseTime:editing.baseTime,sourceLesson,choices,
            body:body.value,materialTitle:materialTitle.value,materialUrl:materialUrl.value,
            photos:draftPhotos,documents:draftDocuments,...deadlineChoices.get(due.value)};
        void session.save(draft);
    }
    form.addEventListener('input',event=>{
        if([body,materialTitle,materialUrl].includes(event.target))autosave();
    });
    function paintTypes(){
        const fixed=!!editing.id;
        subjectSelect.hidden=fixed;
        $('#aw-title').hidden=!fixed;
        $('.aw-form-title').hidden=!fixed;
        $('.aw-types').hidden=fixed;
        for(const control of kindButtons)control.setAttribute('aria-pressed',String(control.dataset.capture===tab));
        for(const n of form.querySelectorAll('.aw-material-field'))n.hidden=tab!=='materials';
        materialTitle.disabled=materialUrl.disabled=pending||tab!=='materials';
        $('.aw-input-label').textContent=types[tab];
        body.placeholder=prompts[tab];
        $('.aw-jump-due').hidden=tab!=='homework';
        $('.aw-date').hidden=tab!=='homework';
        $('.aw-any-day input').disabled=tab!=='homework';
        const origins=$('.aw-origins');
        origins.replaceChildren();
        if(!fixed)for(const {label,ref} of choices){
            const selected=sourceLesson&&lessonTargetId(ref)===lessonTargetId(sourceLesson);
            const choice=button('','aw-origin',()=>selectSubject(ref.subject,selected?null:ref));
            const date=ref.date.slice(5).split('-').reverse().join('.');
            if(isSessionEvent(ref)){
                choice.append(el('strong','',lessonKinds[ref.kind]+' · '+startLabel(ref)),el('span','',selected?'Источник ×':date+' · '+subjects[ref.subject]));
            }else if(choices.length===1&&subject===ref.subject){
                choice.append(el('strong','',date+' · '+lessonTime(ref)),el('span','',selected?'Источник ×':'Привязать'));
            }else{
                choice.append(el('strong','',(editing.restored?date:label)+' · '+startLabel(ref)),el('span','',subjects[ref.subject]));
            }
            choice.setAttribute('aria-pressed',String(!!selected));
            choice.title=selected?'Убрать привязку к занятию':'Связать с занятием';
            origins.append(choice);
        }
        origins.hidden=!origins.childElementCount;
    }
    function selectSubject(code,ref){
        if(pending||editing.id)return;
        if(subject!==code){
            subject=code;info=getSubject(code);
            subjectSelect.value=subject;
            paintCourse();
            paintDeadlineChoices(due.value==='date'?deadlineChoices.get('date'):null);
        }
        sourceLesson=ref;
        paintTypes();autosave();sound('touch');
    }
    subjectSelect.addEventListener('change',()=>{
        const ref=choices.find(c=>c.ref.subject===subjectSelect.value&&!isSessionEvent(c.ref))?.ref;
        selectSubject(subjectSelect.value,ref??null);
    });
    for(const control of kindButtons)control.addEventListener('click',()=>{
        if(pending||editing.id||tab===control.dataset.capture)return;
        tab=control.dataset.capture;
        paintTypes();tell('');autosave();sound('touch');
        (tab==='materials'?materialTitle:body).focus({preventScroll:true});
    });
    function begin(item=null,options={}){
        if(!writable()||!form.hidden)return;
        receipt.clear();
        offsets.set(viewKey(),scroll.scrollTop);
        editorReturn=returnPoint(options.trigger??add);
        const draft=options.draft;
        const capture=options.context??(info.pair?{manual:true,choices:[info.pair.consultation,info.pair.exam].filter(Boolean)
            .map(e=>({ref:e.reference,label:lessonKinds[e.kind]}))}:getCapture());
        choices=draft?.choices??capture.choices;
        sourceLesson=draft?draft.sourceLesson:item?item.sourceLesson:capture.manual?null:choices.find(c=>c.ref.subject===subject)?.ref;
        sourceLesson??=null;
        subjectSelect.value=subject;
        paintDeadlineChoices(draft??item??(options.plannedDate?{dueDate:options.plannedDate}:null));
        materialTitle.value=draft?.materialTitle??(tab==='materials'?item?.title??'':'');
        materialUrl.value=draft?.materialUrl??item?.url??'';
        body.value=draft?.body??(tab==='homework'?item?.title:item?.body)??options.prefill??'';
        draftLinks=draft?.links??item?.links??options.links??[];paintLinks();
        draftPhotos=draft?.photos??item?.photos??[];
        draftDocuments=draft?.documents??item?.documents??[];
        editing={restored:!!draft,id:draft?.itemId??item?.id,baseTime:draft?.baseTime??item?.updatedAt};
        session=draftSession(drafts,draft,paintStatus);
        paintStatus(session.status);
        photoMessage.textContent='';docMessage.textContent='';
        paintDraftPhotos();paintDraftDocuments();
        $('.aw-form-title').textContent='Редактирование';
        paintTypes();showEditor(true);tell('');
        if(options.prefill)autosave();
        if(!options.compose)moveContent(form,1);
        (tab==='materials'?materialTitle:body).focus({preventScroll:true});
    }
    function resetEditor(){
        showEditor(false);editing=null;session=null;
        $('#aw-title').hidden=false;subjectSelect.hidden=true;
        materialTitle.value='';materialUrl.value='';body.value='';due.value='';
        draftLinks=[];paintLinks();draftPhotos=[];draftDocuments=[];paintDraftPhotos();paintDraftDocuments();
        paintStatus('idle');void refreshDrafts();
    }
    function close(){
        if(pending)return;
        if(dirty()){
            if(session.status==='writing')return;
            const message=session.status==='saved'?'Закрыть редактор и оставить черновик?':'Последние изменения не сохранены. Всё равно закрыть?';
            if(!confirm(message))return;
        }
        if(editing)resetEditor();
        dialog.close();
    }
    dialog.addEventListener('cancel',event=>{
        event.preventDefault();
        if(writing.expanded())writing.collapse(true);
        else close();
    });
    $('.aw-close').addEventListener('click',close);
    $('.aw-cancel').addEventListener('click',async()=>{
        if(pending||!session)return;
        if(dirty()&&!confirm('Удалить черновик вместе с вложениями? Сохранённые записи в библиотеке останутся.'))return;
        pending=true;updateStatus();
        try{await session.remove();resetEditor();tell('');}
        catch{tell('Не удалось удалить черновик');}
        finally{
            pending=false;render();
            if(form.hidden){
                scroll.scrollTop=offsets.get(viewKey())??0;
                moveContent(content,-1);
                if(!editorReturn?.())add.focus({preventScroll:true});
                editorReturn=null;
            }
        }
    });
    dialog.addEventListener('close',()=>{
        if(dialog.open)return;
        showEditor(false);document.documentElement.classList.remove('aw-open');
        if(sourceScreen===document.documentElement.dataset.screen){
            window.scrollTo(0,scrollBefore);
            if(!restore?.())document.getElementById('app-title').focus({preventScroll:true});
        }
        restore=null;editorReturn=null;receipt.clear();
        content.replaceChildren();
    });
    function reveal(id,focus){
        const row=[...content.querySelectorAll('[data-record-id]')].find(n=>n.dataset.recordId===id);
        if(!row)return false;
        const selector=focus==='documents'?'.aw-doc-read,.aw-doc-action':focus==='links'?'.cw-card':null;
        const target=(selector&&row.querySelector(selector))||row;
        scroll.scrollTop+=target.getBoundingClientRect().top-scroll.getBoundingClientRect().top-10;
        return focusHere(target);
    }
    function toggleTask(item,reversing=false){
        return change(()=>store.saveHomework(item.subject,{done:!item.done},item.id,item.updatedAt),
            '',{statusChange:true,reversing});
    }
    async function change(operation,message,{after,statusChange=false,reversing=false}={}){
        if(!writable())return;
        receipt.clear();
        pending=true;updateStatus();
        content.querySelectorAll('button').forEach(b=>b.disabled=true);
        tell('Сохранение…','pending');
        let saved;
        try{
            const result=await operation();
            if(result&&!result.deleted)saved=result.id;
            after?.(result);
            if(store.status==='memory')warn('Изменено только в текущем сеансе. Сделайте экспорт.');
            else if(statusChange){
                tell('');
                const message=receipt.confirmed(result,reversing?null:revision=>void toggleTask(revision,true));
                sound(result.done?'done':'undo',message);
            }else{
                tell(message,'saved');sound('save',notice);
            }
        }catch(error){
            if(statusChange){
                tell('');sound('error',receipt.failed(error,reversing));
            }else warn('Не удалось сохранить. '+(error?.message??''));
        }finally{
            pending=false;render();
            if(dialog.open&&(!saved||!form.hidden||!reveal(saved))){
                (form.hidden?add:body).focus({preventScroll:true});
            }
        }
    }
    form.addEventListener('submit',event=>{
        event.preventDefault();if(!editing||(!body.value.trim()&&!draftPhotos.length&&!draftDocuments.length&&!(tab==='materials'&&materialUrl.value.trim()))){warn(tab==='materials'?'Добавьте описание, ссылку, фото или документ':'Введите текст или прикрепите файл');body.focus();return;}
        const value=body.value.trim(),id=editing.id;
        if(tab==='materials'&&!materialTitle.value.trim()){warn('Введите название материала');writing.collapse();materialTitle.focus();return;}
        const target=deadlineChoices.get(due.value);
        if(tab==='homework'&&!target){warn('Выберите занятие или «Без срока»');return;}
        // Keep an exact saved or restored deadline even after cancellations, midnight or a group change.
        const shared={links:draftLinks,photos:draftPhotos,documents:draftDocuments,sourceLesson};
        const fields=tab==='homework'?{title:value,...target}:tab==='materials'?
            {title:materialTitle.value,body:value,url:materialUrl.value}:{body:value};
        const operation=async()=>store.finish(tab,subject,{...fields,...shared},id,await session.operation(editing.baseTime));
        void change(operation,'Сохранено',{after(){
            editorReturn=null;resetEditor();
            moveContent(content,-1);
        }});
    });
    add.addEventListener('click',()=>begin());
    function setTab(value){
        if(pending||value===tab||!form.hidden)return;
        receipt.clear();
        offsets.set(viewKey(),scroll.scrollTop);
        const order=[...dialog.querySelectorAll('[data-tab]')].map(b=>b.dataset.tab);
        const direction=order.indexOf(value)-order.indexOf(tab);
        tab=value;tell('');render();
        scroll.scrollTop=offsets.get(viewKey())??0;
        moveContent(content,direction);
        sound('filter');
    }
    dialog.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.tab)));
    function render(){
        if(!dialog.open)return;
        if(!form.hidden){updateStatus();return;}
        const records=store.list(subject), today=localDate(), summary=homeworkSummary(records.homework,today);$('.aw-tab-count').textContent=summary.open?String(summary.open):'';dialog.querySelectorAll('[data-tab]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.tab===tab));b.disabled=pending;});content.replaceChildren();add.hidden=tab==='overview'||!form.hidden;add.textContent=tab==='notes'?'+ Добавить заметку':tab==='materials'?'+ Добавить материал':'+ Добавить задание';
        if(info.pair){
            const pair=el('div','ws-workspace');
            for(const event of [info.pair.consultation,info.pair.exam].filter(Boolean)){
                const b=button('','ws-point '+event.kind,()=>{b.focus({preventScroll:true});connections.lesson(event.reference);});
                b.dataset.returnKey=event.id;
                if(lessonContext&&lessonTargetId(lessonContext)===event.id)b.dataset.selected='true';
                b.append(el('span','',lessonKinds[event.kind]),el('strong','',sessionLabel(event)));
                pair.append(b);
            }
            if(info.pair.exam)pair.append(connections.resumeButton(info.pair.exam.reference));
            content.append(pair);
        }else if(lessonContext&&lessonContext.subject===subject){
            const b=button('Занятие · '+lessonLabel(lessonContext),'cw-lesson',()=>{b.focus({preventScroll:true});connections.lesson(lessonContext);});
            b.dataset.returnKey='lesson';b.prepend(icon('time'));b.append(icon('next'));
            const shortcuts=el('div','cw-lesson-actions');
            shortcuts.append(b,connections.resumeButton(lessonContext));content.append(shortcuts);
        }
        if(tab==='overview'){
            if(info.entry)content.append(curriculumCard(info.entry,a=>{
                setTab('homework');
                begin(null,{prefill:'Подготовка · '+a.form+' · '+info.name,context:{manual:true,choices:[]}});
            }));
            if(info.pair){
                for(const event of [info.pair.consultation,info.pair.exam].filter(Boolean)){
                    const meta=[lessonKinds[event.kind],event.room?'ауд. '+event.room:'аудиторию уточните',
                        event.assistant?'ассистент '+event.assistant:''].filter(Boolean);
                    content.append(el('p','aw-muted',meta.join(' · ')));
                }
                content.append(el('p','aw-muted','Время Бишкека. Указано только начало.'));
            }else{
                const grid=el('div','aw-metrics');
                for(const [n,label] of [[info.entry?records.notes.length:info.slots,info.entry?'заметок':'слотов в неделю'],
                    [summary.open,'активных ДЗ'],[summary.done,'выполнено']]){
                    const box=el('div','aw-metric');box.append(el('strong','',String(n)),el('small','',label));grid.append(box);
                }
                content.append(grid);
                if(info.lessons.length)content.append(el('h3','',info.entry?'На этой неделе':'Типовое расписание'));
                else if(info.entry)content.append(el('p','aw-muted','На эту неделю занятия не указаны.'));
                for(const lesson of info.lessons){
                    const row=el('div','aw-lesson');
                    row.append(el('strong','',lesson.day),el('span','',lesson.time),el('small','',lesson.kind+' · ауд. '+(lesson.rooms||'уточнить')));
                    content.append(row);
                }
                if(!info.entry)content.append(el('p','aw-muted','Плановая неделя выбранной группы, без учёта отмен. Один слот — 50 минут.'));
            }
            if(info.knowledge?.length){content.append(el('h3','','О дисциплине'));for(const [i,text] of info.knowledge.entries()){const section=el('section','aw-item');section.append(el('strong','',['Что изучает','Цель','Основные понятия','Применение'][i]??'Справка'),el('p','aw-text',text));content.append(section);}content.append(el('p','aw-muted','Общеобразовательная справка, не официальная программа курса.'));}
        }else{
            const items=tab==='homework'?records.homework.sort((a,b)=>Number(a.done)-Number(b.done)||(a.dueDate||'9999').localeCompare(b.dueDate||'9999')||startMinutes(a.dueLesson)-startMinutes(b.dueLesson)||b.updatedAt.localeCompare(a.updatedAt)):records[tab].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
            if(tab==='homework'){const summaryRow=el('div','aw-summary');summaryRow.append(el('strong','',`${summary.open} активных · ${summary.done} выполнено`));if(summary.overdue)summaryRow.append(el('span','aw-overdue',`Просрочено: ${summary.overdue}`));content.append(summaryRow);}
            if(!items.length){
                const empty=el('div','aw-empty');
                const [symbol,title,hint]={
                    homework:['tasks','Заданий пока нет','Добавь первое задание по этой дисциплине.'],
                    notes:['notes','Заметок пока нет','Запиши важные мысли, темы или вопросы.'],
                    materials:['materials','Материалов пока нет','Сохрани полезную ссылку, конспект, фото или документ.']
                }[tab];
                empty.append(icon(symbol),el('h3','',title),el('p','',hint));
                content.append(empty);
            }
            if(tab==='materials')items.sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned));
            for(const item of items){
                const row=el('article','aw-item'),main=el('div','aw-item-main');
                row.dataset.recordId=item.id;row.tabIndex=-1;
                const isHomework=tab==='homework';
                if(isHomework){
                    row.dataset.done=String(item.done);
                    row.dataset.overdue=String(isHomeworkOverdue(item));
                    const toggle=button('','aw-check',()=>void toggleTask(item));
                    toggle.append(icon(item.done?'done':'open'));
                    toggle.setAttribute('aria-label',(item.done?'Вернуть в активные':'Отметить выполненным')+' · '+(item.title||'Задание с вложениями').slice(0,90));
                    toggle.setAttribute('aria-pressed',String(item.done));
                    main.append(toggle);
                }
                const description=el('div','aw-description');
                if(tab==='materials')description.append(el('strong','aw-material-title',item.title));
                const message=isHomework?item.title:item.body;
                if(message)description.append(reader.paragraph(message,tab==='materials'?item.title:info.name));
                description.append(el('small','aw-muted',isHomework?(item.dueLesson?`${isSessionEvent(item.dueLesson)?"Срок":"К паре"}: ${lessonLabel(item.dueLesson)} · группа ${item.dueLesson.group}`:dateLabel(item.dueDate)):new Date(item.updatedAt).toLocaleDateString('ru-RU')));if(isHomework&&item.dueLesson){description.lastElementChild.classList.add('aw-linked-deadline');description.lastElementChild.dataset.kind=item.dueLesson.kind;}if(item.sourceLesson){
                    const origin=connections.sourceButton(item.sourceLesson);
                    origin.dataset.sourceId=lessonTargetId(item.sourceLesson);
                    description.append(origin);
                }
                if(tab==='materials'&&item.url){
                    const link=el('a','aw-material-link','Открыть источник ↗');
                    link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';
                    description.append(link,el('small','aw-material-domain',new URL(item.url).hostname));
                }
                main.append(description);
                if(tab==='materials'){
                    const pin=button('','ac-pin',()=>void change(()=>store.pinMaterial(item),item.pinned?'Откреплено':'Материал закреплён'));
                    pin.append(icon('pin'));pin.setAttribute('aria-pressed',String(!!item.pinned));
                    pin.title=item.pinned?'Открепить':'Закрепить';
                    pin.setAttribute('aria-label',pin.title+' · '+item.title);
                    main.append(pin);
                }
                row.append(main);
                if(item.photos?.length)row.append(photoGrid(item.photos));
                if(item.documents?.length)row.append(documentList(item.documents));
                connections.attach(row,item,tab);
                const actions=el('div','aw-item-actions');
                if(isHomework){
                    const share=button('Поделиться','aw-secondary',()=>homeworkShare.open(item,info.name,share));
                    share.dataset.returnKey='share';
                    actions.append(share);
                }
                const type=tab;
                const edit=button('Изменить','aw-secondary',()=>begin(item,{trigger:edit}));
                edit.dataset.returnKey='edit';
                actions.append(edit,button('Удалить','aw-secondary aw-delete',async()=>{
                    try{
                        const token=await connections.confirmDelete(type,item);
                        if(token!==null)await change(()=>store.remove(type,item.subject,item,token),'Удалено');
                    }catch(error){tell(error.message);}
                }));
                row.append(actions);content.append(row);
            }
            content.querySelectorAll('button').forEach(b=>b.disabled=!writable());
        }updateStatus();
    }
    store.subscribe((status,draftsChanged)=>{
        onChange();
        if(!dialog.open&&draftsChanged)void refreshDrafts();
        if(dialog.open&&!pending){
            if(editing)paintLinks();
            render();
        }
    });
    Promise.resolve(ready).then(()=>{loaded=true;onChange();render();}).catch(()=>{loaded=true;render();});
    function open(code,source,recordId,options={}){
        if(dialog.open)return;
        const data=getSubject(code);if(!data)return;
        subject=code;info=data;restore=returnPoint(source);lessonContext=options.lesson??null;
        offsets.clear();scroll.scrollTop=0;
        tab=['notes','materials','overview'].includes(options.tab)?options.tab:'homework';
        tell('');
        paintCourse();
        scrollBefore=window.scrollY;sourceScreen=document.documentElement.dataset.screen;
        document.documentElement.classList.add('aw-open');
        openSurface(dialog,source);
        if(options.compose&&writable()){
            begin(null,options);
            sound('capture');
            if(options.photo)photoInput.click();
            return;
        }
        render();scroll.scrollTop=0;
        if(recordId)reveal(recordId,options.focus);
        sound('open');
    }
    function capture(source,tab='homework',photo=false,plannedDate=null){
        const context=getCapture();
        open(context.suggested??subjectSelect.options[0].value,source,null,{tab,compose:true,photo,context,plannedDate});
    }
    return {get isOpen(){return dialog.open;},open,capture,close,photoGrid};
}
