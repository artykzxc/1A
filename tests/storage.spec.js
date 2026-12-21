import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const semester='2026-2027-03';
const save='.aw-form-actions [type=submit]',text='#aw-editor textarea';
const message='#academic-workspace .aw-message';
const ready=page=>expect(page.locator('#personal-storage-status')).toContainText('IndexedDB');
const saved=page=>expect(page.locator('.aw-draft-status')).toHaveAttribute('data-state','saved');
async function seed(page,options={}){
    await page.route('**/1A/seed',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}));
    await page.goto('./seed');
    await page.evaluate(async({semester,options})=>{
        const create=(name,stores,write)=>new Promise((ok,no)=>{
            const open=indexedDB.open(name,1);
            open.onupgradeneeded=()=>stores.forEach(name=>{
                const store=open.result.createObjectStore(name);
                if(name==='forms')store.createIndex('semester','semester');
            });
            open.onsuccess=()=>{
                const tx=open.result.transaction(stores,'readwrite');
                write(tx);tx.onabort=no;tx.oncomplete=()=>{open.result.close();ok();};
            };
            open.onerror=no;
        });
        const stamp='2026-12-01T00:00:00.000Z',row=id=>({id,subject:'A',createdAt:stamp,updatedAt:stamp,deleted:false});
        const ref={date:'2026-12-21',group:1,start:16,end:16,subject:'A',kind:'с'};
        const documents=[{name:'plan.txt',size:4,data:'dGVzdA=='}];
        const canvas=document.createElement('canvas');
        const photos=[{name:'paper.jpg',data:canvas.toDataURL('image/jpeg')}];
        const homework=[{...row('one'),title:'Проект',done:false,dueDate:ref.date,sourceLesson:ref,dueLesson:{...ref,end:17},documents,photos},
            {...row('two'),title:'Семинар',done:false,dueDate:null}];
        const materials=[{...row('m'),title:'Лекция',body:'Описание',url:'',documents:options.large?
            [{name:'data.txt',size:3750000,data:btoa('a'.repeat(3750000))}]:documents}];
        const notes=[{...row('gone'),body:'',deleted:true}];
        const doc={semester,version:5,homework,materials,notes};
        if(options.invalid)doc.homework[0].sourceLesson={...ref,subject:'B'};
        const key='1a:personal:'+semester;
        localStorage.setItem(key,JSON.stringify({semester,version:1,homework:[],notes:[{...row('mirror'),body:'Через зеркало'}]}));
        await create('1a-personal',['documents'],tx=>tx.objectStore('documents').put(doc,key));
        await create('1a-drafts',['forms','files'],tx=>{
            const id='draft';
            tx.objectStore('forms').put({semester,id,revision:1,updated:Date.now(),tab:'notes',subject:'A',choices:[],body:'Запись с пары'},[semester,id]);
            tx.objectStore('files').put({photos:[],documents},[semester,id]);
        });
    },{semester,options});
    await page.unrouteAll();
    await page.addInitScript(()=>{
        window.confirm=()=>true;
        window.binaryReads=0;
        const get=IDBObjectStore.prototype.get;
        IDBObjectStore.prototype.get=function(...args){
            if(this.name==='blobs')binaryReads++;
            return get.apply(this,args);
        };
    });
}
async function state(page){
    return page.evaluate(async()=>{
        const db=await new Promise(ok=>{const r=indexedDB.open('1a-personal');r.onsuccess=()=>ok(r.result);});
        const stores=['records','drafts','operations','meta','files','documents','legacy'];
        const tx=db.transaction(stores);
        const data=await Promise.all(stores.map(name=>new Promise(ok=>{
            const r=tx.objectStore(name).getAll();
            r.onsuccess=()=>ok([name,r.result]);
        })));
        db.close();return Object.fromEntries(data);
    });
}
async function start(page,options){
    await seed(page,options);await page.goto('./');await ready(page);
}
async function tasks(page){
    await page.click('[data-route=tasks]');
    await page.click('[data-task-id=one] [data-task-action=open]');
}
async function restore(page){
    await page.click('.aw-recovery summary');
    await page.click('.aw-recovery button:first-child');
    await expect(page.locator(text)).toHaveValue('Запись с пары');
}
async function settings(page){
    await page.click('[data-route=settings]');
    await page.click('[data-icon=backup]');
}
async function download(page,selector){
    const event=page.waitForEvent('download');
    await page.click(selector);
    return readFile(await (await event).path());
}
const upload=(page,data)=>page.locator('#premium-file').setInputFiles({
    name:'1A-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))
});

test('v1 mirror + v5 primary + old drafts, lazy previews and last-owner reclamation',async({page})=>{
    await start(page);
    const first=await state(page);
    expect(first.records.map(x=>x.id).sort()).toEqual(['gone','m','mirror','one','two']);
    expect(first.records.find(x=>x.id==='gone').deleted).toBe(true);
    expect(first.records.find(x=>x.id==='one')).toMatchObject({sourceLesson:{end:16},dueLesson:{end:17}});
    expect(first.files).toHaveLength(2);
    expect(first.files.find(x=>x.kind==='documents')).toMatchObject({records:2,drafts:1});
    expect(first.meta[0].stage).toBe('active');
    expect(first.legacy[0].mirror).toContain('Через зеркало');
    await page.reload();await ready(page);
    expect((await state(page)).meta).toEqual(first.meta);
    await page.click('[data-route=tasks]');
    expect(await page.evaluate(()=>binaryReads)).toBe(0);
    await page.click('[data-task-id=one] [data-task-action=open]');
    const image=page.locator('.aw-content .aw-photo-preview img');
    await expect.poll(()=>image.evaluate(i=>i.naturalWidth)).toBe(300);
    await image.click();
    await expect.poll(()=>page.locator('.aw-viewer-image').evaluate(i=>i.naturalWidth)).toBe(300);
    await page.click('.aw-viewer-close');
    expect(String(await download(page,'.aw-content .aw-doc-action'))).toBe('test');
    await page.locator('[data-record-id=one]').getByText('Поделиться').click();
    await page.check('.hw-share-file [value=d0]');
    expect(String(await download(page,'.hw-share-fallback button'))).toBe('test');
    await page.click('.hw-share-close');
    await page.click('[data-record-id=one] .aw-delete');
    await expect(page.locator('[data-record-id=one]')).toHaveCount(0);
    expect((await state(page)).files).toMatchObject([{records:1,drafts:1}]);
    await page.click('[data-tab=materials]');
    await page.click('[data-record-id=m] .aw-delete');
    await expect(page.locator('[data-record-id=m]')).toHaveCount(0);
    expect((await state(page)).files).toMatchObject([{records:0,drafts:1}]);
    await page.click('#academic-workspace .aw-close');
    await page.click('.aw-recovery summary');await page.click('.aw-recovery button:last-child');
    await expect(page.locator('.aw-recovery')).toBeHidden();
    expect((await state(page)).files).toHaveLength(0);
    await page.reload();await ready(page);
    expect((await state(page)).records.filter(x=>x.deleted)).toHaveLength(3);
});

for(const failure of ['copy','activate','quota','binary','invalid']){
    test('safe migration / '+failure,async({page})=>{
        await seed(page,{invalid:failure==='invalid'});
        await page.addInitScript(failure=>{
            if(sessionStorage.getItem('injected'))return;
            sessionStorage.setItem('injected','yes');
            for(const name of ['put','add']){
                const op=IDBObjectStore.prototype[name];
                IDBObjectStore.prototype[name]=function(value,...args){
                    if(this.name==='blobs'&&failure==='quota')throw new DOMException('full','QuotaExceededError');
                    if(this.name==='blobs'&&failure==='binary')value=new Blob([new Uint8Array(value.size)]);
                    const result=op.call(this,value,...args);
                    if((failure==='copy'&&this.name==='records')||
                        (failure==='activate'&&this.name==='meta'&&value.stage==='active'))this.transaction.abort();
                    return result;
                };
            }
        },failure);
        await page.goto('./');await settings(page);
        await expect(page.locator('#bc-state')).toHaveText('Запись заблокирована');
        const s=await state(page);
        expect(s.documents[0].homework[0].documents[0].data).toBe('dGVzdA==');
        if(['binary','activate'].includes(failure))expect(s.meta[0].stage).toBe('checking');
        else expect(s.records).toEqual([]);
        if(failure==='quota')await expect(page.locator('#personal-storage-status')).toContainText('Недостаточно места');
        if(['invalid','binary'].includes(failure)){
            const backup=JSON.parse(await download(page,'#premium-export'));
            expect(backup.personal.notes.some(x=>x.id==='mirror')).toBe(true);
            await page.reload();await settings(page);
            await expect(page.locator('#bc-state')).toHaveText('Запись заблокирована');
        }else{
            await page.reload();await ready(page);
            const next=await state(page);
            expect(next.records).toHaveLength(5);
            expect(next.drafts).toHaveLength(1);
            expect(next.files).toHaveLength(2);
        }
    });
}

test('abort at draft deletion, retry and replay the same operation in two tabs',async({page,context})=>{
    await start(page);await restore(page);
    await page.evaluate(()=>{
        const remove=IDBObjectStore.prototype.delete;
        IDBObjectStore.prototype.delete=function(...args){
            const r=remove.apply(this,args);
            if(this.name==='drafts')this.transaction.abort();
            return r;
        };
    });
    await page.click(save);
    await expect(page.locator(message)).toContainText('Не удалось');
    const interrupted=await state(page);
    expect(interrupted.records).toHaveLength(5);
    expect(interrupted.operations).toHaveLength(0);
    expect(interrupted.drafts).toHaveLength(1);
    const second=await context.newPage();
    await page.reload();await second.goto('./');
    await Promise.all([restore(page),restore(second)]);
    await Promise.all([page.click(save),second.click(save)]);
    for(const tab of [page,second])await expect(tab.locator(text)).toBeHidden();
    await page.reload();await ready(page);
    const final=await state(page);
    expect(final.operations).toMatchObject([{id:'draft'}]);
    expect(final.drafts).toHaveLength(0);
    expect(final.records.filter(x=>x.body==='Запись с пары')).toHaveLength(1);
});

test('blocked and closed broadcast channels still publish committed changes to other tabs',async({page,context})=>{
    await page.addInitScript(()=>{
        window.BroadcastChannel=class {
            constructor(){throw new DOMException('Blocked','NotAllowedError');}
        };
    });
    await start(page);
    const second=await context.newPage();
    await second.addInitScript(()=>{
        BroadcastChannel.prototype.postMessage=()=>{throw new DOMException('Closed','InvalidStateError');};
    });
    await second.goto('./');await ready(second);
    await Promise.all([tasks(page),tasks(second)]);
    for(const [writer,reader,value] of [[page,second,'Первое окно'],[second,page,'Второе окно']]){
        await writer.locator('[data-record-id=one]').getByText('Изменить').click();
        await writer.fill(text,value);await saved(writer);
        await writer.click(save);
        await expect(writer.locator(text)).toBeHidden();
        for(const tab of [writer,reader]){
            await expect(tab.locator('[data-record-id=one]')).toContainText(value);
            await expect(tab.locator('#personal-storage-status')).toContainText('IndexedDB');
        }
        const signal=await writer.evaluate(s=>localStorage.getItem('1a:storage:'+s),semester);
        expect(signal).toBeTruthy();
        expect(signal).not.toContain(value);
    }
    const {records,drafts}=await state(page);
    expect(records.filter(row=>row.id==='one')).toMatchObject([{title:'Второе окно'}]);
    expect(drafts.map(d=>d.id)).toEqual(['draft']);
});

test('independent edits, stale editor and remote deletion',async({page,context})=>{
    await start(page);
    const second=await context.newPage();
    await second.goto('./');await ready(second);
    await Promise.all([tasks(page),tasks(second)]);
    async function edit(tab,id,value){
        await tab.locator('[data-record-id='+id+']').getByText('Изменить').click();
        await tab.fill(text,value);await saved(tab);
    }
    await Promise.all([edit(page,'one','Первый'),edit(second,'two','Второй')]);
    await Promise.all([page.click(save),second.click(save)]);
    for(const tab of [page,second]){
        await expect(tab.locator('[data-record-id=one]')).toContainText('Первый');
        await expect(tab.locator('[data-record-id=two]')).toContainText('Второй');
    }
    await edit(page,'one','Локальный');await edit(second,'one','Победитель');
    await second.click(save);await expect(second.locator(text)).toBeHidden();
    await page.click(save);await expect(page.locator(message)).toContainText('другом окне');
    await expect(page.locator(text)).toHaveValue('Локальный');
    second.once('dialog',d=>d.accept());
    await second.click('[data-record-id=one] .aw-delete');
    await expect(second.locator('[data-record-id=one]')).toHaveCount(0);
    await page.click(save);await expect(page.locator(message)).toContainText('другом окне');
    const s=await state(page);
    expect(s.drafts.some(x=>x.body==='Локальный')).toBe(true);
    expect(s.records.find(x=>x.id==='one').deleted).toBe(true);
});

test('mobile monitor, integrity, atomic restore, repeat import into a clean profile',async({page,browser},info)=>{
    test.setTimeout(45000);
    await start(page,{large:true});await settings(page);
    await expect(page.locator('#bc-files')).toContainText('3');
    await expect(page.locator('#bc-bytes-size')).toContainText('5.00');
    for(const width of [320,360,430,390]){
        await page.setViewportSize({width,height:844});
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
    const capture=async(selector,name)=>{
        await page.locator(selector).evaluate(el=>window.scrollTo({top:el.getBoundingClientRect().top+scrollY-20,behavior:'instant'}));
        await page.waitForTimeout(450);
        await page.screenshot({path:info.outputPath(name+'.png'),animations:'disabled'});
    };
    await capture('#backup-center','monitor');
    const copy=JSON.parse(await download(page,'#premium-export'));
    expect(copy.personal.fileManifest).toMatch(/^vault:/);
    expect(copy.personal.notes).toHaveLength(2);
    const tampered=structuredClone(copy);
    tampered.personal.homework[0].documents[0].data='YWJjZA==';
    await upload(page,tampered);
    await expect(page.locator('#bc-error')).toContainText('Контрольная сумма');
    await expect(page.locator('#bc-preview')).toBeHidden();
    const target=await browser.newPage({viewport:{width:390,height:844},isMobile:true,timezoneId:'Asia/Bishkek'});
    try{
        await target.goto(page.url());await ready(target);await settings(target);
        await target.evaluate(()=>{
            const add=IDBObjectStore.prototype.add;
            IDBObjectStore.prototype.add=function(...args){
                if(this.name==='blobs'){
                    IDBObjectStore.prototype.add=add;
                    throw new DOMException('full','QuotaExceededError');
                }
                return add.apply(this,args);
            };
        });
        await upload(target,copy);await target.click('#bc-restore');
        await expect(target.locator('#bc-error')).toContainText('Недостаточно места');
        expect((await state(target)).records).toHaveLength(0);
        for(let i=0;i<2;i++){
            await upload(target,copy);
            await target.click('#bc-restore');
            await expect(target.locator('#bc-result')).toContainText('объединены');
            expect((await state(target)).meta[0].revision).toBe(5);
        }
        expect(JSON.parse(await download(target,'#premium-export')).personal).toEqual(copy.personal);
    }finally{await target.close();}
    await upload(page,copy);
    await expect(page.locator('#bc-preview')).toBeVisible();
    await capture('#bc-preview','preview');
});

test('old writer retires and an outdated preview cannot overwrite a new change',async({page,context})=>{
    await seed(page);
    await page.evaluate(async()=>{
        const r=indexedDB.open('1a-personal',1);
        await new Promise(ok=>{r.onsuccess=ok;});
        r.result.onversionchange=()=>{r.result.close();window.retired=true;};
    });
    const next=await context.newPage();await next.goto('./');await ready(next);
    expect(await page.evaluate(()=>window.retired)).toBe(true);
    for(const name of ['1a-personal','1a-drafts']){
        expect(await page.evaluate(name=>new Promise(ok=>{
            const r=indexedDB.open(name,1);r.onerror=()=>ok(r.error.name);r.onsuccess=()=>ok('opened');
        }),name)).toBe('VersionError');
    }
    await settings(next);
    const copy=JSON.parse(await download(next,'#premium-export'));
    await upload(next,copy);await expect(next.locator('#bc-preview')).toBeVisible();
    await page.goto('./');await ready(page);await page.click('[data-route=tasks]');
    await page.click('[data-task-id=one] [data-task-action=toggle]');
    await expect(page.locator('[data-task-id=one]')).toHaveCount(0);
    await next.click('#bc-restore');
    await expect(next.locator('#bc-error')).toContainText('Данные изменились');
    expect((await state(next)).records.find(x=>x.id==='one').done).toBe(true);
});

test('service worker activation with editor open, then offline restart',async({page,context})=>{
    await start(page);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await restore(page);
    await page.fill(text,'Смена версии');await saved(page);
    await page.evaluate(async()=>{
        const sw=navigator.serviceWorker;
        const changed=new Promise(ok=>sw.addEventListener('controllerchange',()=>ok(true),{once:true}));
        const registration=await sw.register('/1A/sw.js?update-test',{scope:'/1A/'});
        const worker=registration.installing??registration.waiting;
        if(worker.state!=='installed')await new Promise(ok=>{
            worker.addEventListener('statechange',()=>{if(worker.state==='installed')ok();});
        });
        worker.postMessage({type:'SKIP_WAITING'});
        return changed;
    });
    await expect(page.locator('.pwa-update-apply')).toHaveText('Перезагрузить');
    await page.evaluate(()=>document.querySelector('.pwa-update-apply').click());
    await expect(page.locator(text)).toHaveValue('Смена версии');
    await context.setOffline(true);
    await page.reload();await ready(page);
    await page.click('.aw-recovery summary');await page.click('.aw-recovery button:first-child');
    await expect(page.locator(text)).toHaveValue('Смена версии');
    await page.click(save);await expect(page.locator(text)).toBeHidden();
    await page.reload();await ready(page);
    const s=await state(page);
    expect(s.drafts).toHaveLength(0);
    expect(s.records.find(x=>x.body==='Смена версии').documents[0].size).toBe(4);
});

test('concurrent first launch without Web Locks and a divergent draft replay',async({page,context})=>{
    await seed(page);
    await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
    const second=await context.newPage();
    await Promise.all([page.goto('./'),second.goto('./')]);
    await Promise.all([ready(page),ready(second)]);
    await Promise.all([restore(page),restore(second)]);
    await page.click(save);await expect(page.locator(text)).toBeHidden();
    await second.fill(text,'Не затирать');
    await expect(second.locator('.aw-draft-status')).toHaveAttribute('data-state','error');
    await second.click(save);
    await expect(second.locator(message)).toContainText('другом окне');
    await expect(second.locator(text)).toHaveValue('Не затирать');
    const s=await state(second);
    expect(s.operations).toHaveLength(1);
    expect(s.records.filter(x=>x.body==='Запись с пары')).toHaveLength(1);
});

test('older v2 backup, tombstone preview, and stale copy after deletion',async({page})=>{
    await start(page);await settings(page);
    const old={version:2,notes:{'2026-12-14|1-1-13-A':{hw:'Архив'}},attendance:{},settings:{}};
    for(let i=0;i<2;i++){
        await upload(page,old);await page.click('#bc-restore');
        await expect(page.locator('#bc-result')).toContainText('объединены');
    }
    const backup=JSON.parse(await download(page,'#premium-export'));
    expect(backup.personal.homework.filter(r=>r.title==='Архив')).toHaveLength(1);
    const deletion=structuredClone(backup);
    const item=deletion.personal.homework.find(r=>r.id==='two');
    Object.assign(item,{updatedAt:'2026-12-22T00:00:00.000Z',deleted:true,title:''});
    await upload(page,deletion);
    await expect(page.locator('#bc-warning')).toContainText('удалены');
    await page.click('#bc-restore');await expect(page.locator('#bc-result')).toContainText('объединены');
    await upload(page,backup);await page.click('#bc-restore');
    await expect(page.locator('#bc-result')).toContainText('объединены');
    expect((await state(page)).records.find(r=>r.id==='two').deleted).toBe(true);
});
