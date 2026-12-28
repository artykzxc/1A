import {returnPoint} from '../ui/return-point.js';
import {openSurface,moveContent} from '../engines/motion.js';
import {icon} from '../ui/icons.js';
import {lessonLabel} from '../core/lesson-deadlines.js';
import {isSessionEvent,startLabel,startMinutes} from '../core/session-events.js';
import {keyOf,referenceOf,sameRecord} from '../core/storage/relations.js';
import {MAX_DOCUMENTS,documentSize} from '../core/documents.js';
import {MAX_PHOTOS} from '../core/photos.js';

const types={materials:'Материал',notes:'Заметка',homework:'Задание',photos:'Фото',documents:'Документ'};
const icons={materials:'materials',notes:'notes',homework:'tasks',photos:'images',documents:'file'};
const title=item=>item.title||item.body||item.name||types[item.type]||'Запись';
const node=(tag,cls,text)=>{
    const n=document.createElement(tag);n.className=cls;
    if(text!==undefined)n.textContent=text;
    return n;
};
function action(cls,label,shape,run){
    const b=node('button',cls,label);b.type='button';
    if(shape)b.prepend(icon(shape));
    b.dataset.returnKey=cls||label;
    b.onclick=()=>{
        // Safari may leave focus on the previous control after a touch.
        b.focus({preventScroll:true});
        run();
    };
    return b;
}
const hint=text=>node('p','cw-hint',text);
const heading=text=>node('h3','cw-heading',text);
function shortDeadline({dueDate,dueLesson}){
    if(!dueDate)return 'Без срока';
    const date=new Date(dueDate+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'short'});
    return dueLesson?date+' · '+startLabel(dueLesson)+(isSessionEvent(dueLesson)?' · Бишкек':'')+' · группа '+dueLesson.group:date;
}
const subtitle=item=>[types[item.type],item.photos?.length&&'Фото · '+item.photos.length,
    item.documents?.length&&'Файлы · '+item.documents.length].filter(Boolean).join(' · ');

// Read-only views and the picker share one sheet. All mutations go through
// the existing workspace form, including creation from another record.
export function createConnections({store,previousLesson,getPair,semester,subjects,sound,photoGrid,documentList,paragraph,compose,isEditing}){
    const sheet=node('dialog','aw-dialog cw-sheet');
    sheet.setAttribute('aria-labelledby','cw-title');
    sheet.innerHTML=`<div class="aw-shell">
        <header class="cw-header"><button class="cw-back" aria-label="Назад"></button>
        <h2 id="cw-title" tabindex="-1"></h2><button class="cw-close" aria-label="Закрыть окно"></button></header>
        <div class="cw-controls"></div><div class="aw-scroll cw-scroll"><div class="aw-content cw-body"></div></div>
        <div class="cw-notice" role="status"></div><footer class="aw-footer cw-footer"></footer></div>`;
    document.body.append(sheet);
    const find=s=>sheet.querySelector(s);
    find('.cw-close').append(icon('close'));
    const body=find('.cw-body'),controls=find('.cw-controls'),footer=find('.cw-footer'),notice=find('.cw-notice');
    const stack=[];
    const scroll=find('.cw-scroll');
    let generation=0,entry=null;
    const dismiss=()=>{
        generation++;stack.length=0;sheet.close();
        body.replaceChildren();controls.replaceChildren();footer.replaceChildren();
        entry?.();entry=null;
    };
    function remember(view){
        view.scroll=scroll.scrollTop;
        view.restore=returnPoint(sheet.contains(document.activeElement)?document.activeElement:null);
    }
    const back=()=>{if(stack.length<2)return dismiss();stack.pop();paint(-1);};
    find('.cw-close').onclick=dismiss;
    find('.cw-back').append(icon('back'));
    find('.cw-back').onclick=back;
    sheet.addEventListener('cancel',event=>{event.preventDefault();back();});
    function push(name,render,interactive=false){
        if(!sheet.open){
            entry=returnPoint(document.activeElement);
            openSurface(sheet,document.activeElement);sound('open');
        }else remember(stack.at(-1));
        stack.push({name,render,interactive});void paint(stack.length>1?1:0);
    }
    async function paint(direction=0){
        const view=stack.at(-1);
        if(!view)return;
        const token=++generation;
        find('#cw-title').textContent=view.name;
        find('.cw-back').hidden=stack.length===1;
        body.replaceChildren();controls.replaceChildren();footer.replaceChildren();notice.textContent='';
        const active=()=>generation===token;
        try{
            await view.render(active);
            if(!active())return;
            scroll.scrollTop=view.scroll??0;
            const restored=view.restore?.();
            delete view.scroll;delete view.restore;
            if(!restored&&!sheet.contains(document.activeElement))find('#cw-title').focus({preventScroll:true});
            if(direction)moveContent(body,direction);
        }catch(error){if(active())notice.textContent=error.message;}
    }
    const card=(item,run,detail=subtitle(item),section='link')=>{
        const b=action('cw-card','',null,run);
        const mark=node('span','cw-icon');mark.append(icon(icons[item.type]));
        const label=node('span','cw-label');
        label.append(node('small','',detail),node('strong','',title(item).slice(0,180)));
        b.append(mark,label,icon('next'));b.dataset.type=item.type;
        // A material may occur both as a link and as an owner of the same file.
        b.dataset.returnKey=JSON.stringify([section,...keyOf(item)]);
        return b;
    };
    function linked(refs,remove){
        const list=node('div','cw-links');
        for(const ref of refs){
            const item=store.resolve(ref);
            const row=node('div','cw-link');
            if(item)row.append(card(item,()=>inspect(ref)));
            else row.append(hint('Запись недоступна · '+types[ref.type].toLowerCase()));
            if(remove){
                const unlink=action('cw-unlink','', 'unlink',()=>remove(ref));
                unlink.setAttribute('aria-label','Убрать связь · '+(item?title(item):types[ref.type]));
                row.append(unlink);
            }
            list.append(row);
        }
        return list;
    }
    function usageRows(usage){
        const list=node('div','cw-links');
        const owners=new Map();
        function add(row,file){
            const key=JSON.stringify(keyOf(row));
            if(!owners.has(key))owners.set(key,{row,files:[],direct:false});
            const entry=owners.get(key);
            if(!file)entry.direct=true;
            else entry.files.push([...row.photos??[],...row.documents??[]].find(f=>f.id===file.id).name);
        }
        for(const row of [...usage.records,...usage.drafts])add(row);
        for(const file of usage.files)for(const row of [...file.records,...file.drafts])add(row,file);
        for(const {row,direct,files} of owners.values()){
            const details=[direct?'Ссылка на запись':'',files.length?'Общий файл · '+files.join(', '):''].filter(Boolean);
            const group=node('div','cw-owner');
            if(row.type)group.append(card(row,()=>inspect(row),types[row.type]+' · '+subjects[row.subject],'owner'));
            else group.append(hint('Черновик · '+(row.materialTitle||row.body||types[row.tab]).slice(0,80)));
            for(const description of details)group.append(hint(description));
            list.append(group);
        }
        if(!owners.size)list.append(hint('Эта запись пока нигде не используется.'));
        return list;
    }
    function inspect(ref,usageOnly=false){
        push(usageOnly?'Где используется':types[ref.type],async active=>{
            const item=store.resolve(ref);
            if(!item){body.append(hint('Запись удалена. Другие записи сохранены.'));return;}
            const hero=node('section','cw-hero');
            const subject=subjects[item.subject];
            hero.append(node('small','',subject));
            if(item.type==='materials')hero.append(node('h3','',title(item)));
            else hero.append(paragraph(title(item),subject));
            body.append(hero);
            if(!usageOnly){
                if(item.title&&item.body)body.append(paragraph(item.body,item.title));
                if(item.url){
                    const a=node('a','aw-material-link','Открыть источник ↗');
                    a.href=item.url;a.target='_blank';a.rel='noopener noreferrer';body.append(a);
                }
                if(item.sourceLesson)body.append(sourceButton(item.sourceLesson));
                if(item.type==='homework')body.append(hint('Срок · '+(item.dueLesson?lessonLabel(item.dueLesson):item.dueDate||'Без срока')));
                if(item.links?.length)body.append(heading('Связанные записи'),linked(item.links));
                if(item.photos?.length)body.append(photoGrid(item.photos));
                if(item.documents?.length)body.append(documentList(item.documents));
                if(!isEditing()&&item.type!=='homework')footer.append(createTask(item));
            }
            const usage=await store.connections.usage(item.type,item);
            if(!active())return;
            if(!usageOnly)body.append(heading('Где используется'));
            body.append(usageRows(usage));
        });
    }
    const createTask=item=>action('cw-create','Создать задание','add',()=>{
        if(!store.resolve(item)){notice.textContent='Запись удалена';return;}
        if(sheet.open)dismiss();
        compose('homework',item.subject,item.sourceLesson,[referenceOf(item)]);
    });
    const sourceButton=ref=>action('aw-source cw-source','Получено · '+lessonLabel(ref)+' · группа '+ref.group,'time',()=>lesson(ref));
    function resources(received,exclude=[]){
        const sources=new Set([...received,...exclude].map(item=>JSON.stringify(keyOf(item))));
        const related=new Map();
        for(const row of received)for(const link of row.links??[]){
            const key=JSON.stringify(keyOf(link));
            const item=store.resolve(link);
            if(item&&!sources.has(key))related.set(key,item);
        }
        const files=kind=>[...new Map(received.flatMap(row=>row[kind]??[]).map(file=>[file.id,file])).values()];
        return {related:[...related.values()],photos:files('photos'),docs:files('documents')};
    }
    function resumeButton(ref){
        return isSessionEvent(ref)?action('ac-continue','Подготовка к экзамену','materials',()=>continuation(ref)):
            action('ac-continue','С прошлого занятия','back',()=>continuation(ref));
    }
    function continuation(ref){
        const preparing=isSessionEvent(ref);
        const previous=preparing?getPair(ref)?.consultation?.reference:previousLesson(ref);
        push(preparing?'Подготовка к экзамену':'Продолжить работу',async active=>{
            const [lessonData,catalog]=await Promise.all([
                previous?store.connections.lesson(previous):{received:[]},
                store.connections.catalog(ref.subject)
            ]);
            if(!active())return;
            const {received}=lessonData;
            const tasks=catalog.filter(r=>r.type==='homework'&&!r.done).sort((a,b)=>
                (a.dueDate||'9999').localeCompare(b.dueDate||'9999')||startMinutes(a.dueLesson)-startMinutes(b.dueLesson));
            const pins=catalog.filter(r=>r.type==='materials'&&r.pinned);
            const {related,photos,docs}=resources(received,[...pins,...tasks]);
            const head=node('section','cw-hero');
            head.append(node('small','','Группа '+ref.group+' · по расписанию'),node('h3','',subjects[ref.subject]));
            if(previous)head.append(action('aw-source cw-source',lessonLabel(previous),'time',()=>lesson(previous)));
            body.append(head);
            if(preparing){
                if(!received.length)body.append(hint('Записей с консультации пока нет.'));
                const seen=new Set(received.filter(r=>r.type==='notes').map(r=>r.id));
                const recent=catalog.filter(r=>r.type==='notes'&&!seen.has(r.id)).slice(0,3);
                if(recent.length)body.append(heading('Последние конспекты'),linked(recent));
                if(received.length)body.append(heading('С консультации'));
            }else if(!previous)body.append(hint('За последние шесть недель нет предыдущего завершённого занятия.'));
            else if(!received.length)body.append(hint('С прошлого занятия пока нет записей. Можно закрепить полезный материал в дисциплине.'));
            for(const row of received){
                if(!row.pinned&&(row.type!=='homework'||row.done))body.append(card(row,()=>inspect(row)));
            }
            if(related.length)body.append(heading('Связанные записи'),linked(related));
            if(photos.length)body.append(photoGrid(photos));
            if(docs.length)body.append(documentList(docs));
            body.append(heading('Открытые задания по дисциплине · '+tasks.length));
            if(!tasks.length)body.append(hint('Открытых заданий по дисциплине нет.'));
            for(const item of tasks)body.append(card(item,()=>inspect(item),shortDeadline(item)));
            body.append(heading('Закреплено'),pins.length?linked(pins):hint('Нажмите на булавку у материала, чтобы видеть его здесь.'));
        });
    }
    function lesson(ref){
        let focus=ref;
        const event=isSessionEvent(ref);
        push(event?ref.kind==='exam'?'Экзамен':'Консультация':'Занятие',async active=>{
            const head=node('section','cw-hero');
            head.append(node('small','',lessonLabel(ref)+' · группа '+ref.group),node('h3','',subjects[ref.subject]));
            if(event){
                const info=getPair(ref)?.[ref.kind];
                if(info&&info.date===ref.date&&info.time===startLabel(ref)&&info.reference.lessonId===ref.lessonId)
                    head.append(hint([info.room?'Ауд. '+info.room:'Аудиторию уточните у преподавателя.',info.examiner,
                        info.assistant?'ассистент '+info.assistant:''].filter(Boolean).join(' · ')));
            }
            controls.append(head);
            if(!ref.lessonId&&ref.end>ref.start){
                const hours=node('div','cw-switch');
                const option=(label,target)=>{
                    const b=action('',''+label,null,()=>{focus=target;void paint();});
                    b.setAttribute('aria-pressed',String(focus.start===target.start&&focus.end===target.end));
                    hours.append(b);
                };
                option('Весь блок',ref);
                for(let h=ref.start;h<=ref.end;h++)option(h+':00',{...ref,start:h,end:h});
                controls.append(hours);
            }
            const {received,deadlines}=await store.connections.lesson(focus);
            if(!active())return;
            const group=(label,rows)=>{
                if(!rows.length)return;
                body.append(heading(label+' · '+rows.length));
                for(const row of rows)body.append(card(row,()=>inspect(row),subtitle(row),label));
            };
            if(!event||ref.kind==='exam')body.append(resumeButton(focus));
            group('Конспекты',received.filter(i=>i.type==='notes'));
            group('Полученные задания',received.filter(i=>i.type==='homework'));
            group('Учебные материалы',received.filter(i=>i.type==='materials'));
            const {related,photos,docs}=resources(received);
            group('Ссылки из записей',related);
            if(photos.length)body.append(heading('Фото занятия'),photoGrid(photos));
            if(docs.length)body.append(heading('Документы'),documentList(docs));
            if(!received.length)body.append(hint('Здесь появятся записи с этого занятия.'));
            group('Сдать к занятию',deadlines);
            if(!isEditing()){
                if(!event&&focus.start!==focus.end)footer.append(hint('Выберите час для новой записи.'));
                else{
                    const start=(kind,photo=false)=>{dismiss();compose(kind,focus.subject,focus,[],photo);};
                    const buttons=node('div','cw-switch');
                    buttons.append(action('','Заметка','notes',()=>start('notes')),action('','Фото','photo',()=>start('notes',true)),
                        action('','Задание','tasks',()=>start('homework')));
                    footer.append(buttons);
                }
            }
        });
    }
    function picker({subject,owner,links,photos,documents,accept}){
        const selected=new Map(),existing=new Set([...photos,...documents].map(f=>f.id));
        let code=subject,query='',mode='records';
        push('Из библиотеки',async active=>{
            const select=node('select','cw-subject');
            select.setAttribute('aria-label','Дисциплина в библиотеке');
            for(const [k,label] of Object.entries(subjects))select.add(new Option(label,k));
            select.value=code;
            const search=node('input','cw-search');
            search.type='search';search.placeholder='Найти в дисциплине';search.value=query;
            search.setAttribute('aria-label',search.placeholder);
            const toggle=node('div','cw-switch');
            const tallies=new Map();
            select.onchange=()=>{code=select.value;query='';void paint();};
            for(const [value,label,shape] of [['records','Записи','materials'],['files','Файлы','file']]){
                const b=action('',label,shape,()=>{mode=value;query='';void paint();});
                const badge=node('span','cw-tally');
                // Counts describe the current selection without changing the control's name.
                const description=node('span');
                description.id='cw-selected-'+value;
                description.hidden=true;
                badge.setAttribute('aria-hidden','true');
                b.setAttribute('aria-describedby',description.id);
                tallies.set(value,n=>{
                    badge.textContent=n>99?'99+':n||'';
                    description.textContent='Выбрано '+n;
                });
                b.append(badge,description);
                b.setAttribute('aria-pressed',String(value===mode));toggle.append(b);
            }
            const apply=action('aw-primary cw-apply','Прикрепить',null,()=>{
                const initial=selected.size;
                for(const [key,choice] of selected){
                    const item=store.resolve(choice.ref??choice.source);
                    if(!item||choice.file&&!item[choice.kind]?.some(f=>f.id===choice.file.id))selected.delete(key);
                }
                if(initial!==selected.size){
                    count();results();
                    notice.textContent='Убраны недоступные объекты. Проверьте выбор.';
                    return;
                }
                dismiss();accept([...selected.values()]);
            });
            // The selection spans searches, subjects and both tabs.
            const count=()=>{
                let files=0;
                for(const choice of selected.values())if(choice.file)files++;
                tallies.get('files')(files);
                tallies.get('records')(selected.size-files);
                apply.disabled=!selected.size;
                apply.textContent='Прикрепить · '+selected.size;
            };
            apply.disabled=true;footer.append(apply);
            controls.append(select,search,toggle);
            const help=mode==='records'?'Запись откроется по ссылке. Изменения будут видны сразу.':'Файл сохранится и после удаления исходной записи.';
            footer.prepend(hint(help));
            const records=await store.connections.catalog(code);
            if(!active())return;
            count();
            function results(){
                body.replaceChildren();
                const used=new Set();
                function option(item,key,selection,detail,view){
                    const row=node('div','cw-option');
                    const check=action('cw-check','',null,()=>{
                        notice.textContent='';
                        if(selected.has(key))selected.delete(key);
                        else{
                            const kind=selection.kind;
                            if(kind){
                                const max=kind==='photos'?MAX_PHOTOS:MAX_DOCUMENTS;
                                const base=kind==='photos'?photos:documents;
                                if(base.length+[...selected.values()].filter(s=>s.kind===kind).length>=max){
                                    notice.textContent='Лимит на запись · '+max;return;
                                }
                            }
                            selected.set(key,selection);
                        }
                        update();count();
                    });
                    const update=()=>{
                        check.setAttribute('aria-pressed',String(selected.has(key)));
                        check.replaceChildren(icon(selected.has(key)?'done':'add'));
                    };
                    check.setAttribute('aria-label','Выбрать · '+title(item));update();
                    row.append(card(item,view,detail),check);body.append(row);
                }
                const matches=s=>s.toLowerCase().includes(query.toLowerCase().trim());
                for(const row of records){
                    if(!store.resolve(row))continue;
                    if(mode==='records'){
                        if(sameRecord(owner,row)||links.some(r=>sameRecord(r,row))||!matches([row.title,row.body].join(' ')))continue;
                        option(row,JSON.stringify(keyOf(row)),{ref:referenceOf(row)},subtitle(row),()=>inspect(row));
                    }else for(const kind of ['photos','documents'])for(const file of row[kind]??[]){
                        if(used.has(file.id)||existing.has(file.id)||!matches(file.name+' '+title(row)))continue;
                        used.add(file.id);
                        option({...file,type:kind},file.id,{kind,file,source:referenceOf(row)},documentSize(file.size)+' · '+title(row).slice(0,50),()=>{
                            push(types[kind],async active=>{
                                body.append(heading(file.name),kind==='photos'?photoGrid([file]):documentList([file]));
                                const owners=await store.connections.fileUsage(file.id);
                                if(active())body.append(heading('Где используется'),usageRows({records:[],drafts:[],files:[owners]}));
                            });
                        });
                    }
                }
                if(!body.childElementCount)body.append(hint(query?'Ничего не найдено.':'Нет доступных объектов. Выберите другую дисциплину.'));
            }
            search.oninput=()=>{query=search.value;results();};
            results();
        },true);
    }
    function attach(row,item,type){
        const ref={semester,type,id:item.id};
        if(item.links?.length)row.append(linked(item.links));
        const actions=node('div','cw-actions');
        if(type!=='homework')actions.append(createTask({...item,...ref}));
        actions.append(action('cw-usage','Где используется','links',()=>inspect(ref,true)));
        row.append(actions);
    }
    async function confirmDelete(type,item){
        const usage=await store.connections.usage(type,item);
        const shared=usage.files.filter(f=>f.records.length||f.drafts.length).length;
        const detail=usage.records.length||usage.drafts.length?
            'Ссылки станут недоступны. Записей со ссылкой — '+usage.records.length+', черновиков — '+usage.drafts.length+'. Сами записи останутся. ':'';
        const files=usage.files.length?'Общие файлы останутся ('+shared+'). Остальные вложения этой записи будут удалены.':'';
        return confirm('Удалить запись «'+title({...item,type}).slice(0,60)+'»? '+detail+files)?usage.token:null;
    }
    store.subscribe(()=>{
        const view=stack.at(-1);
        if(!sheet.open||!view||view.interactive)return;
        remember(view);void paint();
    });
    return {linked,attach,resumeButton,sourceButton,lesson,picker,confirmDelete,inspect};
}
