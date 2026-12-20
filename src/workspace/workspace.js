import {icon} from '../ui/icons.js';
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
const statusText = {loading:'Загрузка…',empty:'Локальное хранилище готово',saved:'Сохранено на устройстве',indexeddb:'Сохранено в IndexedDB',localstorage:'Сохранено в localStorage',memory:'Только текущий сеанс! Сделайте экспорт в настройках.',recovery:'Хранилище требует восстановления. Запись заблокирована.'};
const el = (tag, cls, text) => { const node=document.createElement(tag); if(cls)node.className=cls; if(text!==undefined)node.textContent=text; return node; };
const button = (text, cls, action) => {const node=el('button',cls,text);node.type='button';node.addEventListener('click',action);return node;};
export function createWorkspace({store, ready=store.ready, getSubject, getUpcoming=()=>[], onChange=()=>{}, sound=()=>{}}) {
    const dialog=el('dialog','aw-dialog');dialog.id='academic-workspace';dialog.setAttribute('aria-labelledby','aw-title');
    dialog.innerHTML=`
        <div class="aw-shell">
            <header class="aw-header">
                <div class="aw-top">
                    <h2 id="aw-title"></h2>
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
                    <label class="aw-field aw-material-field" hidden>Название материала
                        <input name="materialTitle" maxlength="200" placeholder="Например, лекция 3">
                    </label>
                    <label class="aw-field aw-material-field" hidden>Ссылка (необязательно)
                        <input name="materialUrl" type="url" maxlength="2048" placeholder="https://…">
                    </label>
                    <label class="aw-field">
                        <span class="aw-input-label"></span>
                        <textarea name="body" rows="3" maxlength="10000"></textarea>
                    </label>
                    <div class="aw-tools">
                        <button type="button" class="aw-photo-add aw-secondary">Фото <span class="aw-photo-count"></span></button>
                        <button type="button" class="aw-doc-add aw-secondary">Файл <span class="aw-doc-count"></span></button>
                    </div>
                    <input type="file" accept="image/*" multiple class="aw-photo-input" hidden>
                    <input type="file" class="aw-doc-input" multiple hidden>
                    <p class="aw-photo-message" role="status"></p>
                    <p class="aw-doc-message aw-photo-message" role="status"></p>
                    <div class="aw-photo-grid aw-draft-photos"></div>
                    <div class="aw-draft-docs aw-doc-list"></div>
                    <fieldset class="aw-date">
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
                <button type="button" class="aw-add aw-primary">+ Добавить задание</button>
                <div class="aw-form-actions" hidden>
                    <button type="button" class="aw-cancel aw-secondary">Отмена</button>
                    <button type="submit" form="aw-editor" class="aw-primary">Сохранить</button>
                </div>
            </footer>
        </div>`;
    document.body.append(dialog);
    const homeworkShare=createHomeworkShare();
    const viewer=el('dialog','aw-photo-viewer');viewer.setAttribute('aria-label','Просмотр фотографии');
    const viewerHeader=el('div','aw-viewer-header'),viewerName=el('span','aw-viewer-name'),viewerClose=button('×','aw-viewer-close',()=>viewer.close()),viewerImage=el('img','aw-viewer-image');
    viewerClose.setAttribute('aria-label','Закрыть фотографию');viewerHeader.append(viewerName,viewerClose);viewer.append(viewerHeader,viewerImage);document.body.append(viewer);
    let viewerTrigger=null;
    viewer.addEventListener('close',()=>{viewerImage.removeAttribute('src');viewerTrigger?.focus({preventScroll:true});viewerTrigger=null;});
    viewer.addEventListener('click',event=>{if(event.target===viewer)viewer.close();});
    function showPhoto(photo,source){if(viewer.open)return;viewerTrigger=source;viewerName.textContent=photo.name;viewerImage.alt=photo.name;viewerImage.src=photo.data;viewer.showModal();viewerClose.focus();}

    const $=sel=>dialog.querySelector(sel), form=$('.aw-form'), body=form.elements.body, due=form.elements.due, content=$('.aw-content'), add=$('.aw-add');
    let subject=null, info=null, tab='homework', editing=null, pending=false, trigger=null, loaded=false, scrollBefore=0, sourceScreen=null, deadlineChoices=new Map(), draftPhotos=[],draftDocuments=[];
    const materialTitle=form.elements.materialTitle, materialUrl=form.elements.materialUrl;
    const tell=message=>{$('.aw-message').textContent=message;};
    const writable=()=>loaded && store.status!=='recovery' && !pending;
    const dirty=()=>!form.hidden&&(body.value!==editing?.body || due.value!==(editing?.due??'') || draftPhotos!==editing?.photos || draftDocuments!==editing?.documents || materialTitle.value!==(editing?.materialTitle??'') || materialUrl.value!==(editing?.materialUrl??''));
    $('.aw-photo-add').prepend(icon('photo'));
    $('.aw-doc-add').prepend(icon('file'));
    const viewport=window.visualViewport;
    function fitKeyboard(){
        if(!viewport||viewport.scale!==1)return;
        dialog.style.setProperty('--editor-height',viewport.height+'px');
        dialog.style.setProperty('--editor-top',viewport.offsetTop+'px');
        dialog.classList.toggle('aw-short',viewport.height<450);
    }
    function protectDraft(event){
        if(!dirty()&&!pending)return;
        event.preventDefault();
        event.returnValue=true;
    }
    function showEditor(visible){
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
    function discard(){if(dirty()&&!window.confirm('Закрыть редактор без сохранения?'))return false;showEditor(false);editing=null;materialTitle.value='';materialUrl.value='';body.value='';due.value='';draftPhotos=[];draftDocuments=[];paintDraftPhotos();paintDraftDocuments();return true;}
    function updateStatus(){const status=store.status;$('.aw-storage').textContent=statusText[status]??status;$('.aw-storage').dataset.warning=String(['memory','recovery'].includes(status));add.disabled=!writable();$('.aw-form-actions [type=submit]').disabled=!writable();$('.aw-close').disabled=pending;$('.aw-cancel').disabled=pending;body.disabled=pending;materialTitle.disabled=pending;materialUrl.disabled=pending;$('.aw-date').disabled=pending;$('.aw-photo-input').disabled=pending;$('.aw-photo-add').disabled=!writable()||draftPhotos.length>=MAX_PHOTOS;$('.aw-draft-photos').querySelectorAll('button').forEach(b=>b.disabled=pending);$('.aw-doc-input').disabled=pending;$('.aw-doc-add').disabled=!writable()||draftDocuments.length>=MAX_DOCUMENTS;$('.aw-draft-docs').querySelectorAll('button').forEach(b=>b.disabled=pending);}
    const photoInput=$('.aw-photo-input'), photoMessage=$('.aw-photo-message');
    function photoGrid(photos, editable=false){
        const grid=el('div','aw-photo-grid');
        for(const [index,photo] of photos.entries()){
            const tile=el('div','aw-photo-tile');
            const preview=button('','aw-photo-preview',()=>showPhoto(photo,preview));preview.setAttribute('aria-label',`Открыть фото ${index+1}: ${photo.name}`);
            const image=el('img');image.alt=photo.name;image.loading='lazy';image.decoding='async';image.src=photo.data;preview.append(image);tile.append(preview);
            if(editable){const remove=button('×','aw-photo-remove',()=>{draftPhotos=draftPhotos.filter((_,i)=>i!==index);photoMessage.textContent='';docMessage.textContent='';paintDraftPhotos();paintDraftDocuments();$('.aw-photo-add').focus({preventScroll:true});});remove.setAttribute('aria-label',`Убрать фото ${index+1}`);tile.append(remove);}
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
        }finally{pending=false;paintDraftPhotos();render();}
    });
    const docInput=$('.aw-doc-input'),docMessage=$('.aw-doc-message');docInput.accept=DOCUMENT_ACCEPT;
    function documentList(files,editable=false){
        const list=el('div','aw-doc-list');
        for(const [index,file] of files.entries()){
            const row=el('div','aw-doc-row'),badge=el('span','aw-doc-type',file.name.split('.').pop().toUpperCase()),info=el('div','aw-doc-info');
            info.append(el('strong','',file.name),el('small','aw-muted',documentSize(file.size)));
            const download=button('↓','aw-secondary aw-doc-action',()=>downloadDocument(file));download.setAttribute('aria-label',`Скачать ${file.name}`);row.append(badge,info,download);
            if(editable){const remove=button('×','aw-secondary aw-doc-action',()=>{draftDocuments=draftDocuments.filter((_,i)=>i!==index);docMessage.textContent='';paintDraftDocuments();$('.aw-doc-add').focus({preventScroll:true});});remove.setAttribute('aria-label',`Убрать ${file.name}`);row.append(remove);}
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
        }finally{pending=false;paintDraftDocuments();render();}
    });
    function paintDeadlineChoices(item){
        const options=$('.aw-deadline-options');options.replaceChildren();deadlineChoices=new Map();
        const upcoming=getUpcoming(subject);
        const savedTarget=item?.dueLesson;
        const exactMatch=savedTarget&&upcoming.some(t=>lessonTargetId(t)===lessonTargetId(savedTarget)&&t.end===savedTarget.end);
        const current=savedTarget?(exactMatch?lessonTargetId(savedTarget):'saved-lesson'):item?.dueDate?'legacy-date':'none';
        const rows=[];
        const selectKey=key=>{
            due.value=key;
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
                    row.detail.textContent=`${lessonTime(target)} · ${lessonKinds[target.kind]}${row.keys.length>1&&!active?` · ещё ${row.keys.length-1}`:''} · ауд. ${target.rooms}`;
                }
            }
        };
        const addOption=(key,target,date,title,detail,kind)=>{
            deadlineChoices.set(key,{dueDate:date,dueLesson:target});
            const label=el('label','aw-deadline-option');if(kind)label.dataset.kind=kind;
            const radio=el('input');radio.type='radio';radio.name='due-choice';radio.value=key;
            radio.addEventListener('change',()=>selectKey(key));
            const text=el('span','aw-deadline-copy');text.append(el('strong','',title));if(detail)text.append(el('small','',detail));
            label.append(radio,text);options.append(label);rows.push({radio,label,keys:[key]});
        };
        if(savedTarget&&!exactMatch)addOption(current,item.dueLesson,item.dueDate,lessonLabel(item.dueLesson),`Сохранённая пара · группа ${item.dueLesson.group} · вне списка ближайших`,item.dueLesson.kind);
        if(item?.dueDate&&!item.dueLesson)addOption('legacy-date',null,item.dueDate,dateLabel(item.dueDate),'Старый срок без привязки к паре');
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
        addOption('none',null,null,'Без срока','Можно выполнить в любое время');
        selectKey(item?current:upcoming.length?lessonTargetId(upcoming[0]):'none');
        $('.aw-deadline-help').textContent=upcoming.length?'Срок — до начала выбранной пары.':'Ближайших плановых занятий нет. Можно сохранить задание без срока.';
    }
    function begin(item=null){
        if(!writable()||!discard())return;
        if(tab==='homework')paintDeadlineChoices(item);else due.value='';
        materialTitle.value=tab==='materials'?(item?.title??''):'';materialUrl.value=tab==='materials'?(item?.url??''):'';dialog.querySelectorAll('.aw-material-field').forEach(n=>{n.hidden=tab!=='materials';});draftPhotos=item?.photos??[];draftDocuments=item?.documents??[];editing={id:item?.id,body:tab==='homework'?(item?.title??''):(item?.body??''),due:due.value,photos:draftPhotos,documents:draftDocuments,materialTitle:materialTitle.value,materialUrl:materialUrl.value};photoMessage.textContent='';docMessage.textContent='';paintDraftPhotos();paintDraftDocuments();
        body.value=editing.body;$('.aw-form-title').textContent=item?'Редактирование':tab==='homework'?'Новое задание':tab==='materials'?'Новый материал':'Новая заметка';$('.aw-input-label').textContent=tab==='homework'?'Что нужно сделать?':tab==='materials'?'Описание / учебный текст':'Текст заметки';$('.aw-date').hidden=tab!=='homework';showEditor(true);tell('');(tab==='materials'?materialTitle:body).focus();
    }
    function close(){if(pending||!discard())return;dialog.close();}
    dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
    $('.aw-close').addEventListener('click',close);
    $('.aw-cancel').addEventListener('click',()=>{if(discard()){add.hidden=false;add.focus();}});
    dialog.addEventListener('close',()=>{showEditor(false);document.documentElement.classList.remove('aw-open');if(sourceScreen===document.documentElement.dataset.screen)window.scrollTo(0,scrollBefore);const visible=n=>n?.isConnected&&!n.closest('[hidden]');const target=visible(trigger)?trigger:[...document.querySelectorAll('[data-workspace-subject]')].find(n=>n.dataset.workspaceSubject===subject&&visible(n))??document.getElementById('app-title');target?.focus({preventScroll:true});trigger=null;});
    async function change(operation, message, after=()=>{}){if(!writable())return;pending=true;updateStatus();content.querySelectorAll('button').forEach(b=>b.disabled=true);tell('Сохранение…');try{await operation();after();tell(store.status==='memory'?'Изменено только в текущем сеансе. Сделайте экспорт.':message);sound('save');}catch(error){tell(error?.message||'Не удалось сохранить изменения');}finally{pending=false;render();if(dialog.open&&form.hidden)add.focus({preventScroll:true});else if(dialog.open)body.focus({preventScroll:true});}}
    form.addEventListener('submit',event=>{
        event.preventDefault();if(!editing||(!body.value.trim()&&!draftPhotos.length&&!draftDocuments.length&&!(tab==='materials'&&materialUrl.value.trim()))){tell(tab==='materials'?'Добавьте описание, ссылку, фото или документ':'Введите текст или прикрепите файл');body.focus();return;}
        const value=body.value.trim(),id=editing.id;
        if(tab==='materials'&&!materialTitle.value.trim()){tell('Введите название материала');materialTitle.focus();return;}
        const target=deadlineChoices.get(due.value);
        if(tab==='homework'&&!target){tell('Выберите занятие или «Без срока»');return;}
        if(tab==='homework'&&target.dueLesson&&!(id&&due.value===editing.due)&&!getUpcoming(subject).some(t=>lessonTargetId(t)===due.value)){tell('Эта пара больше не входит в ближайшие. Обновите выбор.');const draft=body.value;paintDeadlineChoices(id?store.list(subject).homework.find(x=>x.id===id):null);body.value=draft;return;}
        const operation=tab==='homework'?()=>store.saveHomework(subject,{title:value,...target,photos:draftPhotos,documents:draftDocuments},id):tab==='materials'?()=>store.saveMaterial(subject,{title:materialTitle.value,body:value,url:materialUrl.value,photos:draftPhotos,documents:draftDocuments},id):()=>store.saveNote(subject,value,id,draftPhotos,draftDocuments);
        void change(operation,'Сохранено',()=>{showEditor(false);editing=null;materialTitle.value='';materialUrl.value='';body.value='';due.value='';draftPhotos=[];draftDocuments=[];paintDraftPhotos();paintDraftDocuments();});
    });
    add.addEventListener('click',()=>begin());
    function setTab(value){if(pending||value===tab||!discard())return;tab=value;tell('');render();content.dataset.motionTab=content.dataset.motionTab==='a'?'b':'a';}
    dialog.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.tab)));
    function render(){if(!dialog.open)return;const records=store.list(subject), today=localDate(), summary=homeworkSummary(records.homework,today);$('.aw-tab-count').textContent=summary.open?String(summary.open):'';dialog.querySelectorAll('[data-tab]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.tab===tab));b.disabled=pending;});content.replaceChildren();add.hidden=tab==='overview'||!form.hidden;add.textContent=tab==='notes'?'+ Добавить заметку':tab==='materials'?'+ Добавить материал':'+ Добавить задание';
        if(tab==='overview'){
            const grid=el('div','aw-metrics');for(const [n,label] of [[info.slots,'слотов в неделю'],[summary.open,'активных ДЗ'],[summary.done,'выполнено']]){const box=el('div','aw-metric');box.append(el('strong','',String(n)),el('small','',label));grid.append(box);}content.append(grid,el('h3','','Типовое расписание'));
            for(const lesson of info.lessons){const row=el('div','aw-lesson');row.append(el('strong','',lesson.day),el('span','',lesson.time),el('small','',`${lesson.kind} · ауд. ${lesson.rooms}`));content.append(row);}content.append(el('p','aw-muted','Плановая неделя выбранной группы, без учёта отмен. Один слот — 50 минут.'));if(info.knowledge?.length){content.append(el('h3','','О дисциплине'));for(const [i,text] of info.knowledge.entries()){const section=el('section','aw-item');section.append(el('strong','',['Что изучает','Цель','Основные понятия','Применение'][i]??'Справка'),el('p','aw-text',text));content.append(section);}content.append(el('p','aw-muted','Общеобразовательная справка, не официальная программа курса.'));}
        }else{
            const items=tab==='homework'?records.homework.sort((a,b)=>Number(a.done)-Number(b.done)||(a.dueDate||'9999').localeCompare(b.dueDate||'9999')||(a.dueLesson?.start??24)-(b.dueLesson?.start??24)||b.updatedAt.localeCompare(a.updatedAt)):records[tab].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
            if(tab==='homework'){const summaryRow=el('div','aw-summary');summaryRow.append(el('strong','',`${summary.open} активных · ${summary.done} выполнено`));if(summary.overdue)summaryRow.append(el('span','aw-overdue',`Просрочено: ${summary.overdue}`));content.append(summaryRow);}
            if(!items.length){const empty=el('div','aw-empty');empty.append(el('span','aw-empty-icon',tab==='homework'?'✓':'≡'),el('h3','',tab==='homework'?'Заданий пока нет':tab==='materials'?'Материалов пока нет':'Заметок пока нет'),el('p','',tab==='homework'?'Добавь первое задание по этой дисциплине.':tab==='materials'?'Сохрани полезную ссылку, конспект, фото или документ.':'Запиши важные мысли, темы или вопросы.'));content.append(empty);}
            for(const item of items){const row=el('article','aw-item');row.dataset.recordId=item.id;const isHomework=tab==='homework';if(isHomework){row.dataset.done=String(item.done);row.dataset.overdue=String(isHomeworkOverdue(item));}const main=el('div','aw-item-main');if(isHomework){const toggle=button(item.done?'✓':'○','aw-check',()=>void change(()=>store.saveHomework(subject,{done:!item.done},item.id),item.done?'Задание снова активно':'Задание выполнено'));toggle.setAttribute('aria-label',item.done?'Вернуть в активные':'Отметить выполненным');toggle.setAttribute('aria-pressed',String(item.done));main.append(toggle);}const description=el('div','aw-description');if(tab==='materials')description.append(el('strong','aw-material-title',item.title));const message=isHomework?item.title:item.body;if(message)description.append(el('p','aw-text',message));description.append(el('small','aw-muted',isHomework?(item.dueLesson?`К паре: ${lessonLabel(item.dueLesson)} · группа ${item.dueLesson.group}`:dateLabel(item.dueDate)):new Date(item.updatedAt).toLocaleDateString('ru-RU')));if(isHomework&&item.dueLesson){description.lastElementChild.classList.add('aw-linked-deadline');description.lastElementChild.dataset.kind=item.dueLesson.kind;}if(tab==='materials'&&item.url){const link=el('a','aw-material-link','Открыть источник ↗');link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';description.append(link,el('small','aw-material-domain',new URL(item.url).hostname));}main.append(description);row.append(main);if(item.photos?.length)row.append(photoGrid(item.photos));if(item.documents?.length)row.append(documentList(item.documents));const actions=el('div','aw-item-actions');if(isHomework){const share=button('Поделиться','aw-secondary',()=>homeworkShare.open(item,info.name,share));actions.append(share);}actions.append(button('Изменить','aw-secondary',()=>begin(item)),button('Удалить','aw-secondary aw-delete',()=>{if(window.confirm('Удалить эту запись?'))void change(()=>isHomework?store.removeHomework(subject,item.id):tab==='materials'?store.removeMaterial(subject,item.id):store.removeNote(subject,item.id),'Удалено');}));row.append(actions);content.append(row);}
            content.querySelectorAll('button').forEach(b=>b.disabled=!writable());
        }updateStatus();
    }
    store.subscribe(()=>{onChange();if(!pending&&dialog.open)render();});
    Promise.resolve(ready).then(()=>{loaded=true;onChange();render();}).catch(()=>{loaded=true;render();});
    return {get isOpen(){return dialog.open;},open(code,source,recordId,options={}){if(dialog.open)return;delete content.dataset.motionTab;const data=getSubject(code);if(!data)return;subject=code;info=data;trigger=source;tab=['notes','materials','overview'].includes(options.tab)?options.tab:'homework';editing=null;form.hidden=true;materialTitle.value='';materialUrl.value='';body.value='';due.value='';draftPhotos=[];draftDocuments=[];photoMessage.textContent='';docMessage.textContent='';paintDraftPhotos();paintDraftDocuments();tell('');$('.aw-teacher').textContent=data.teachers;$('#aw-title').textContent=data.name;scrollBefore=window.scrollY;sourceScreen=document.documentElement.dataset.screen;document.documentElement.classList.add('aw-open');dialog.showModal();render();$('.aw-scroll').scrollTop=0;$('.aw-close').focus({preventScroll:true});if(recordId){const target=[...content.querySelectorAll('[data-record-id]')].find(n=>n.dataset.recordId===recordId);if(target){target.scrollIntoView({block:'nearest'});target.querySelector('button')?.focus({preventScroll:true});}}if(options.compose&&writable()){begin();if(options.photo)$('.aw-photo-add').focus();}sound('open');},close};
}
