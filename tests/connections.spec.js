import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {test,expect} from '@playwright/test';

const editor='#aw-editor textarea',save='.aw-form-actions [type=submit]',close='#academic-workspace .aw-close';
const sheet='.cw-sheet',ready=page=>expect(page.locator('#smart-capture')).toBeEnabled();
const stored=page=>expect(page.locator('.aw-draft-status')).toHaveAttribute('data-state','saved');
const at='2026-12-21T14:16:00+06:00';
const semester='2026-2027-03';
test.setTimeout(45000);
async function setup(page,theme='almighty',url='./'){
    await page.clock.setFixedTime(new Date(at));
    await page.addInitScript(({semester,theme})=>{
        if(sessionStorage.initialized)return;
        sessionStorage.initialized='yes';
        const stamp='2026-12-01T00:00:00.000Z';
        const entry=(id,subject='A')=>({id,subject,createdAt:stamp,updatedAt:stamp,deleted:false});
        const file={name:'Задачи.txt',size:4,data:'dGVzdA=='};
        const raw={semester,version:5,homework:[],notes:[
            {...entry('extra'),body:'Сложность алгоритмов'},
            {...entry('other','G'),body:'Реки Кыргызстана'}
        ],materials:[
            {...entry('guide'),title:'Методичка по сортировкам',body:'Порядок выполнения и задания к семинару.',url:'',documents:[file]},
            {...entry('example'),title:'Двоичный поиск',body:'Пример на Python',url:''}
        ]};
        localStorage.setItem('1a:personal:'+semester,JSON.stringify(raw));
        localStorage.setItem('1a:pi-theme',theme);
    },{semester,theme});
    await page.goto(url);await ready(page);
}
async function state(page){
    return page.evaluate(async()=>{
        const db=await new Promise(ok=>{const r=indexedDB.open('1a-personal');r.onsuccess=()=>ok(r.result);});
        const names=['records','drafts','files','meta','operations'],tx=db.transaction([...names,'blobs']);
        const read=r=>new Promise(ok=>{r.onsuccess=()=>ok(r.result);});
        const [records,drafts,files,meta,operations,blobs]=await Promise.all([
            ...names.map(n=>read(tx.objectStore(n).getAll())),read(tx.objectStore('blobs').count())
        ]);
        db.close();return {version:db.version,records,drafts,files,meta,operations,blobs};
    });
}
async function capture(page,info,name){
    await page.waitForTimeout(300);
    const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open],dialog[open] .aw-scroll')]
        .filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className));
    expect(overflow).toEqual([]);
    await page.screenshot({path:info.outputPath(name+'.png'),animations:'disabled'});
}
const button=(page,label)=>page.locator(sheet).getByRole('button',{name:label,exact:true});
const choose=(page,label)=>button(page,'Выбрать · '+label).click();
const guide='Методичка по сортировкам';
const matter=page=>page.locator('[data-record-id=guide]');
const openTasks=async page=>{
    await page.click('[data-route=tasks]');await page.click('[data-task-action=open]');
};
const backupUI=async page=>{
    await page.click('[data-route=settings]');await page.click('[data-icon=backup]');
};
async function backup(page){
    const event=page.waitForEvent('download');await page.click('#premium-export');
    return JSON.parse(await readFile(await (await event).path(),'utf8'));
}
const upload=(page,copy)=>page.locator('#premium-file').setInputFiles({
    name:'1A.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(copy))
});
async function restore(page,copy){
    await upload(page,copy);await page.click('#bc-restore');
    await expect(page.locator('#bc-result')).toContainText('объединены');
}
async function board(page){
    // A small, local classroom fixture. No user photos or remote URLs.
    const jpeg=await page.evaluate(()=>{
        const c=document.createElement('canvas');c.width=600;c.height=360;
        const g=c.getContext('2d');g.fillStyle='#143d39';g.fillRect(0,0,600,360);
        g.fillStyle='#f6f4d8';g.font='italic 36px serif';
        ['Merge sort','[7, 2, 4, 1]','[2, 7]    +    [1, 4]','[1, 2, 4, 7]'].forEach((s,i)=>g.fillText(s,50,60+i*80));
        return c.toDataURL('image/jpeg').split(',')[1];
    });
    await page.locator('.aw-photo-input').setInputFiles({name:'Доска.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg,'base64')});
    await expect(page.locator('.aw-photo-count')).toHaveText('1 / 4');await stored(page);
}

test('live lesson → board → task → picker → usage → unlink → offline v8 round trip',async({page,context,browser},info)=>{
    await setup(page);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await page.click('#list .card.is-live');await page.click('.cw-lesson');
    await button(page,'14:00').click();await button(page,'Заметка').click();
    await page.fill(editor,'Сортировка слиянием');await board(page);await page.click(save);
    await expect(page.locator('.aw-source')).toContainText('14:00');
    await page.click('.aw-source');
    await expect(page.locator('.cw-body')).toContainText('Сортировка слиянием');
    await expect(page.locator('.cw-body')).not.toContainText('Сложность алгоритмов');
    await capture(page,info,'lesson');
    await page.click('.cw-close');
    await page.locator('.aw-item').filter({hasText:'Сортировка слиянием'}).locator('.cw-create').click();
    await page.fill(editor,'Реализовать слияние массивов');
    await page.locator('.aw-deadline-day input').first().check();
    await page.click('.cw-picker');
    await choose(page,guide);await choose(page,'Сложность алгоритмов');
    await capture(page,info,'picker');
    await button(page,'Файлы').click();
    await page.locator('.cw-option .cw-card').filter({hasText:'Задачи.txt'}).click();
    await expect(page.locator('.cw-owner')).toContainText(guide);
    await page.click('.cw-back');await choose(page,'Задачи.txt');
    await page.click('.cw-apply');await stored(page);
    await expect(page.locator('.cw-selection .cw-card')).toHaveCount(3);
    await page.locator('.cw-selection .cw-card').filter({hasText:guide}).click();
    await expect(page.locator('.cw-body')).toContainText('Задачи.txt');
    await page.click('.cw-close');await page.click(save);
    await expect(page.locator(editor)).toBeHidden();
    await page.click(close);await openTasks(page);
    await capture(page,info,'task');
    await page.locator('.aw-item .cw-card').filter({hasText:guide}).click();
    await expect(page.locator('.cw-body')).toContainText('Реализовать слияние');
    await expect(page.locator('.cw-body')).toContainText('Общий файл');
    await expect(page.locator('.cw-owner')).toHaveCount(1);
    await capture(page,info,'usage');
    await page.click('.cw-close');
    await page.locator('.aw-item .cw-card').filter({hasText:'Сортировка слиянием'}).click();
    await expect(page.locator('.cw-body .aw-photo-preview')).toHaveCount(1);
    await page.click('.cw-close');
    await page.locator('.aw-item').getByText('Изменить').click();
    await page.getByRole('button',{name:'Убрать связь · '+guide}).click();
    await page.click(save);await expect(page.locator(editor)).toBeHidden();
    await page.click(close);
    await context.setOffline(true);await page.reload();await ready(page);
    const s=await state(page),task=s.records.find(r=>r.type==='homework');
    expect(task.links).toHaveLength(2);
    expect(task.sourceLesson).toMatchObject({start:14,end:14});
    expect(task.dueLesson).toMatchObject({start:16,end:17});
    expect(s.records.find(r=>r.id==='guide').deleted).toBe(false);
    expect(s.blobs).toBe(2);expect(s.files.find(f=>f.kind==='documents').records).toBe(2);
    await page.click('[data-route=schedule]');
    await page.locator('#list .card[data-workspace-subject=A]').last().click();
    await page.click('.cw-lesson');
    await expect(page.locator('.cw-body')).toContainText('Сдать к занятию');
    await expect(page.locator('.cw-body')).not.toContainText('Конспекты');
    await page.click('.cw-close');await page.click(close);
    await backupUI(page);
    const copy=await backup(page);expect(copy.version).toBe(8);
    await restore(page,copy);await restore(page,copy);
    expect((await state(page)).records).toEqual(s.records);
    const clean=await browser.newPage({viewport:{width:390,height:844},isMobile:true});
    try{
        await clean.goto(new URL('./',page.url()).href);await ready(clean);await backupUI(clean);
        await restore(clean,copy);await restore(clean,copy);
        expect((await backup(clean)).personal).toEqual(copy.personal);
        const restored=await state(clean);
        expect(restored.blobs).toBe(2);
        expect(restored.files.find(f=>f.kind==='documents').records).toBe(2);
        await openTasks(clean);await clean.locator('.cw-card').filter({hasText:'Сортировка слиянием'}).click();
        await expect(clean.locator('.cw-body')).toContainText('Реализовать слияние');
    }finally{await clean.close();}
});

for(const [width,theme] of [[320,'requiem'],[360,'transcendence'],[430,'almighty']]){
    test('picker '+width+' '+theme+' · scoped search, selection, lazy file access',async({page},info)=>{
        await page.setViewportSize({width,height:width===320?568:800});
        await setup(page,theme);
        await page.evaluate(()=>{
            window.io=[];
            for(const proto of [IDBIndex.prototype,IDBObjectStore.prototype])for(const method of ['get','getAll']){
                const original=proto[method];proto[method]=function(...args){io.push(this.name);return original.apply(this,args);};
            }
        });
        await page.click('#smart-capture');await page.click('.cw-picker');
        await expect(page.locator('.cw-subject')).toHaveValue('A');
        await expect(page.locator('.cw-option')).toHaveCount(3);
        await choose(page,guide);await capture(page,info,'picker-'+theme);
        await page.locator('.cw-option .cw-card').filter({hasText:guide}).click();
        await expect(page.locator('.cw-body')).toContainText('пока нигде');
        await page.click('.cw-back');
        await button(page,'Файлы').click();
        await expect(page.locator('.cw-option')).toHaveCount(1);
        await choose(page,'Задачи.txt');
        await expect(button(page,'Файлы')).toHaveAccessibleDescription('Выбрано 1');
        await expect(button(page,'Записи')).toHaveAccessibleDescription('Выбрано 1');
        await button(page,'Записи').click();await page.selectOption('.cw-subject','G');
        await page.fill('.cw-search','кыргыз');
        await choose(page,'Реки Кыргызстана');
        await expect(button(page,'Записи')).toHaveAccessibleDescription('Выбрано 2');
        await expect(button(page,'Файлы')).toHaveAccessibleDescription('Выбрано 1');
        await page.click('.cw-apply');await stored(page);
        const calls=await page.evaluate(()=>io);
        for(const index of ['subject','uses','files'])expect(calls).toContain(index);
        expect(calls).not.toContain('blobs');expect(calls).not.toContain('semester');
        await expect(page.locator('.cw-selection .cw-card')).toHaveCount(2);
        await capture(page,info,'editor-'+theme);
        await page.reload();await ready(page);
        await page.click('.aw-recovery summary');await page.click('.aw-recovery button:first-child');
        await expect(page.locator('.cw-selection')).toContainText('Реки Кыргызстана');
        await expect(page.locator('.aw-draft-docs')).toContainText('Задачи.txt');
    });
}

async function selectGuide(page){
    await page.click('.cw-picker');await choose(page,guide);
    await button(page,'Файлы').click();await choose(page,'Задачи.txt');
    await page.click('.cw-apply');await stored(page);
}
async function deleteWithWarning(page,selector){
    const answer=page.waitForEvent('dialog').then(async d=>{
        const message=d.message();await d.accept();return message;
    });
    await page.click(selector);return answer;
}
test('picker keeps other selections when another tab deletes a selected file and record',async({page,context})=>{
    await setup(page);await page.click('#smart-capture');await page.click('.cw-picker');
    await choose(page,guide);await choose(page,'Сложность алгоритмов');
    await button(page,'Файлы').click();await choose(page,'Задачи.txt');
    const other=await context.newPage();await other.goto('./');await ready(other);
    await other.click('.card.is-live');await other.click('[data-tab=materials]');
    await deleteWithWarning(other,'[data-record-id=guide] .aw-delete');
    await expect(matter(other)).toHaveCount(0);
    await page.click('.cw-apply');
    await expect(page.locator('.cw-notice')).toContainText('недоступные');
    await page.click('.cw-apply');await stored(page);
    const current=await state(page);
    expect(current.drafts[0].links).toMatchObject([{id:'extra'}]);
    expect(current.blobs).toBe(0);
});

test('a new owner during deletion confirmation invalidates consent',async({page,context})=>{
    await setup(page);await page.click('.card.is-live');await page.click('[data-tab=materials]');
    const other=await context.newPage();await other.goto('./');await ready(other);
    await other.click('#smart-capture');await other.click('.cw-picker');await choose(other,guide);
    const confirmation=page.waitForEvent('dialog');
    const deletion=matter(page).locator('.aw-delete').click();
    const warning=await confirmation;
    try{
        await other.click('.cw-apply');await stored(other);
    }finally{await warning.accept();await deletion;}
    await expect(page.locator('#academic-workspace .aw-message')).toContainText('Список связей изменился');
    const current=await state(page);
    expect(current.records.find(row=>row.id==='guide').deleted).toBe(false);
    expect(current.drafts[0].links).toMatchObject([{id:'guide'}]);
});

test('other tab deletes the source while a draft owns its file, then last owner is removed',async({page,context})=>{
    await setup(page);
    await page.click('#smart-capture');await page.fill(editor,'Общий файл');
    await selectGuide(page);
    const other=await context.newPage();await other.goto('./');await ready(other);
    await other.click('.card.is-live');await other.click('[data-tab=materials]');
    await matter(other).locator('.cw-usage').click();
    await expect(other.locator('.cw-body')).toContainText('Общий файл');
    await other.click('.cw-close');
    const warning=await deleteWithWarning(other,'[data-record-id=guide] .aw-delete');
    expect(warning).toContain('черновиков — 1');
    await expect(page.locator('.cw-selection')).toContainText('недоступ');
    expect((await state(page)).files).toMatchObject([{records:0,drafts:1}]);
    await page.click(save);await expect(page.locator('#academic-workspace .aw-message')).toContainText('удалена');
    await page.reload();await ready(page);
    await page.click('.aw-recovery summary');await page.click('.aw-recovery button:first-child');
    await page.click('.cw-unlink');await page.click(save);
    await expect(page.locator(editor)).toBeHidden();
    const download=page.waitForEvent('download');await page.click('.aw-content .aw-doc-action');
    expect(String(await readFile(await (await download).path()))).toBe('test');
    expect((await state(page)).files).toMatchObject([{records:1,drafts:0}]);
    await deleteWithWarning(page,'#academic-workspace .aw-delete');
    await expect(page.locator('.aw-content [data-record-id]')).toHaveCount(0);
    expect((await state(page)).blobs).toBe(0);
});

test('linked save rollback, tombstone, stale copy and invalid references never destroy the task',async({page})=>{
    await setup(page);await page.click('.card.is-live');await page.click('[data-tab=materials]');
    await matter(page).locator('.cw-create').click();
    await expect(page.locator('.aw-origins')).toBeHidden();
    await page.fill(editor,'Практикум');await stored(page);
    await page.evaluate(()=>{
        const old=IDBObjectStore.prototype.delete;
        IDBObjectStore.prototype.delete=function(...args){
            const r=old.apply(this,args);
            if(this.name==='drafts'){IDBObjectStore.prototype.delete=old;this.transaction.abort();}
            return r;
        };
    });
    await page.click(save);
    await expect(page.locator('#academic-workspace .aw-message')).toContainText('Не удалось');
    const failed=await state(page);expect(failed.drafts[0].links[0].id).toBe('guide');
    expect(failed.records).toHaveLength(4);expect(failed.operations).toHaveLength(0);
    await page.click(save);await expect(page.locator(editor)).toBeHidden();
    await page.click(close);await backupUI(page);
    const copy=await backup(page);expect(copy.version).toBe(8);
    const before=await state(page);
    for(const [field,value] of [['id','missing'],['id','example'],['semester','2025'],['type','blobs']]){
        const invalid=structuredClone(copy);
        invalid.personal.homework[0].links[0][field]=value;
        await upload(page,invalid);
        await expect(page.locator('#bc-error')).not.toBeEmpty();
        await expect(page.locator('#bc-preview')).toBeHidden();
        expect(await state(page)).toEqual(before);
    }
    await openTasks(page);await page.click('[data-tab=materials]');
    const message=await deleteWithWarning(page,'[data-record-id=guide] .aw-delete');
    expect(message).toContain('Записей со ссылкой — 1');
    await expect(matter(page)).toHaveCount(0);
    await page.click('[data-tab=homework]');
    await expect(page.locator('.aw-item .cw-links')).toContainText('недоступ');
    await page.click('#academic-workspace .aw-item .aw-check');
    await expect(page.locator('#academic-workspace .aw-item .aw-check')).toHaveAttribute('aria-pressed','true');
    await page.click(close);await page.click('[data-route=settings]');
    await restore(page,copy);
    const after=await backup(page);
    expect(after.personal.materials.find(m=>m.id==='guide').deleted).toBe(true);
    expect(after.personal.homework[0].links).toHaveLength(1);
    expect(after.personal.homework[0].sourceLesson).toBeUndefined();
    await restore(page,after);expect((await state(page)).blobs).toBe(0);
});

test('legacy v7 without manifest, reused photo, v8 import abort and retry',async({page,browser})=>{
    await setup(page);await backupUI(page);
    const v7=await backup(page);expect(v7.version).toBe(7);delete v7.personal.fileManifest;
    v7.personal.notes.push({...v7.personal.notes[0],id:'v7',body:'Заметка v7'});
    await restore(page,v7);
    expect((await state(page)).records.some(r=>r.id==='v7')).toBe(true);
    await page.click('[data-route=schedule]');await page.click('#smart-capture');
    await page.click('[data-capture=notes]');await page.fill(editor,'Схема');
    await board(page);await page.click(save);await expect(page.locator(editor)).toBeHidden();
    await page.locator('.aw-item').filter({hasText:'Схема'}).locator('.cw-create').click();
    await page.fill(editor,'Разбор схемы');await page.click('.cw-picker');
    await button(page,'Файлы').click();await page.locator('.cw-option').filter({hasText:'Доска'}).locator('.cw-check').click();
    await page.click('.cw-apply');await stored(page);
    expect((await state(page)).files.find(f=>f.kind==='photos')).toMatchObject({records:1,drafts:1});
    await page.click(save);await expect(page.locator(editor)).toBeHidden();
    await page.click(close);
    await expect.poll(()=>page.evaluate(()=>innerWidth)).toBe(390);
    await page.click('[data-route=settings]');
    const copy=await backup(page);
    const target=await browser.newPage();
    try{
        await target.goto(new URL('./',page.url()).href);await ready(target);await backupUI(target);
        await restore(target,v7);
        const before=await state(target);
        await target.evaluate(()=>{
            const put=IDBObjectStore.prototype.put;
            IDBObjectStore.prototype.put=function(value,...args){
                const r=put.call(this,value,...args);
                if(this.name==='records'&&value.links?.length){
                    IDBObjectStore.prototype.put=put;this.transaction.abort();
                }
                return r;
            };
        });
        await upload(target,copy);await target.click('#bc-restore');
        await expect(target.locator('#bc-error')).not.toBeEmpty();
        expect(await state(target)).toEqual(before);
        await restore(target,copy);
        const after=await state(target);
        expect(after.blobs).toBe(2);
        expect(after.files.find(f=>f.kind==='photos')).toMatchObject({records:2,drafts:0});
    }finally{await target.close();}
});

test.describe('upgrade from the production bundle of Phase 3',()=>{
    test.use({serviceWorkers:'block'});
    test('v2 indexes, lesson and unfinished form survive the upgrade to v3',async({page},info)=>{
        const base='.vite/p3-flow';
        test.skip(!existsSync(base+'/index.html'),'Build a13cc5f into .vite/p3-flow for this cross-version test');
        await page.route('**/1A/previous',r=>r.fulfill({path:base+'/index.html'}));
        await page.route('**/1A/assets/index-*',r=>r.fulfill({path:base+'/assets/'+new URL(r.request().url()).pathname.split('/').pop()}));
        await setup(page,'almighty','./previous');
        await page.click('#smart-capture');
        await page.fill(editor,'Разобрать пример');await stored(page);
        await capture(page,info,'editor-before');
        await page.click(save);await expect(page.locator(editor)).toBeHidden();
        await page.click('[data-tab=materials]');await capture(page,info,'library-before');
        await page.click('.aw-add');await page.fill(editor,'В работе');await stored(page);
        const original=await state(page);expect(original.version).toBe(2);
        await page.unrouteAll();await page.goto('./');await ready(page);
        const current=await state(page);
        expect(current).toEqual({...original,version:3});
        await page.click('.card.is-live');await page.click('.cw-lesson');
        await expect(page.locator('.cw-body')).toContainText('Разобрать пример');
        await page.click('.cw-close');await page.click('[data-tab=materials]');
        await capture(page,info,'library-after');
        await page.click(close);await page.click('#smart-capture');await page.fill(editor,'Разобрать пример');
        await stored(page);await capture(page,info,'editor-after');
    });
});


test('live highlight never moves the navigation beyond the mobile viewport',async({page})=>{
    await setup(page);
    await page.evaluate(()=>{
        for(const animation of document.getAnimations()){
            if(animation.animationName==='liveSweep'){animation.pause();animation.currentTime=3330;}
        }
    });
    await expect.poll(()=>page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth])).toEqual([390,390]);
    await page.click('[data-route=settings]',{timeout:3000});
});
