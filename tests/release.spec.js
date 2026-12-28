import {test,expect} from '@playwright/test';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {upgradeSite} from './support/upgrade.js';
import {at,route,shot} from './support/student.js';
import pkg from '../package.json' with {type:'json'};

const published='.vite/v301-flow';
const save='#academic-workspace .aw-form-actions [type=submit]';
const pageVersion=page=>page.locator('#pwa-status');
const oldWorkspace=page=>page.locator('#academic-workspace');
async function exportCopy(page){
    const pending=page.waitForEvent('download');
    await page.tap('#premium-export');
    return JSON.parse(await readFile(await (await pending).path(),'utf8'));
}
async function legacyRecords(page){
    const task='Подготовить дерево поиска',note='Хранить список смежности';
    await page.locator('#list .card[data-workspace-subject=A]').first().tap();
    await page.tap('.aw-add');
    await page.fill('[name=body]',task);
    await page.locator('.aw-deadline-day input').first().check();
    await page.setInputFiles('.aw-doc-input',{name:'Дерево.txt',mimeType:'text/plain',buffer:Buffer.from('Алгоритм обхода · № 3')});
    await expect(page.locator('.aw-doc-count')).toContainText('1 / 3');
    await page.setInputFiles('.aw-photo-input','public/assets/icons/icon-192.png');
    await expect(page.locator('.aw-photo-count')).toContainText('1 / 4');
    await page.tap(save);
    await expect(oldWorkspace(page).locator('.aw-content')).toContainText(task);
    await page.tap('[data-tab=notes]');await page.tap('.aw-add');
    await page.fill('[name=body]',note);await page.tap(save);
    await expect(oldWorkspace(page).locator('.aw-content')).toContainText(note);
    await page.tap('[data-tab=materials]');await page.tap('.aw-add');
    await page.fill('[name=materialTitle]','Практикум № 3');
    await page.fill('[name=body]','Сортировка и поиск');await page.tap(save);
    await expect(oldWorkspace(page).locator('.aw-content')).toContainText('Сортировка и поиск');
    await page.tap('#academic-workspace .aw-close');
    await route(page,'settings');
    await page.locator('details:has(#premium-export)>summary').tap();
    const copy=await exportCopy(page);
    expect(copy.version).toBe(6);
    expect(copy.personal.homework[0].dueLesson).toBeTruthy();
    return copy;
}

async function dbStatus(page){
    return page.evaluate(async()=>{
        const request=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
        const db=await request(indexedDB.open('1a-personal'));
        const tx=db.transaction(['meta','documents','files','blobs','records','legacy']);
        const [meta,source,files,blobs,records,legacy]=await Promise.all(
            ['meta','documents','files','blobs','records','legacy'].map(store=>request(tx.objectStore(store).getAll())));
        db.close();
        return {version:db.version,meta:meta[0],source:source[0],mirror:JSON.parse(legacy[0].mirror),
            files:files.length,records:records.length,blobSizes:blobs.map(f=>f.size)};
    });
}

test('v3.0.1 → RC via the actual PWA update, offline migration and v6 replay',async({page,context},info)=>{
    test.skip(!existsSync(published+'/sw.js'),'Run npm run prepare:upgrades');
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const site=await upgradeSite(published);
    try{
        await at(page,'21T13:47:00');
        await page.goto(site.url);
        await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
        await expect(pageVersion(page)).toContainText('3.0.1');
        const before=await legacyRecords(page);
        const priorCache=await page.evaluate(()=>caches.keys());
        site.switchBuild();
        await page.evaluate(async()=>{const reg=await navigator.serviceWorker.ready;await reg.update();});
        const update=page.locator('.pwa-update-apply');
        await expect(update).toBeVisible();await update.tap();
        await expect(update).toHaveText('Перезагрузить');
        await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
        await context.setOffline(true);
        await Promise.all([page.waitForNavigation(),update.tap()]);
        await expect(pageVersion(page)).toContainText(pkg.version);
        await expect(page.locator('#smart-capture')).toBeEnabled();
        const cache=await page.evaluate(()=>caches.keys());
        expect(cache).toHaveLength(1);expect(cache).not.toEqual(priorCache);
        const data=await dbStatus(page);
        expect(data).toMatchObject({version:3,meta:{stage:'active'},files:2,records:3});
        expect(data.blobSizes.every(size=>size>0)).toBe(true);
        expect(data.source).toEqual(before.personal);expect(data.mirror).toEqual(before.personal);
        await page.tap('[data-icon=backup]');
        await shot(page,info,'migration');
        const after=await exportCopy(page);
        for(const type of ['homework','notes','materials']){
            expect(after.personal[type]).toHaveLength(1);
            expect(after.personal[type][0]).toMatchObject(before.personal[type][0]);
        }
        await page.setInputFiles('#premium-file',{name:'v6.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(before))});
        await expect(page.locator('#bc-preview')).toBeVisible();
        await page.tap('#bc-restore');
        await expect(page.locator('#bc-result')).toContainText('объединены');
        await page.reload();
        await expect(page.locator('#smart-capture')).toBeEnabled();
        expect(await dbStatus(page)).toMatchObject({files:2,records:3});
        await route(page,'tasks');
        await page.tap('[data-task-action=open]');
        await expect(oldWorkspace(page).locator('.aw-photo-preview img')).toHaveJSProperty('naturalWidth',192);
        await page.tap('#academic-workspace .aw-doc-read');
        await expect(page.locator('.reader-text')).toHaveText('Алгоритм обхода · № 3');
        await page.tap('.aw-viewer-close');await page.tap('#academic-workspace .aw-close');
        await page.tap('[data-task-action=toggle]');
        await expect(page.locator('.task-receipt')).toContainText('выполнено');
        await page.reload();
        await page.tap('[data-status=done]');
        await expect(page.locator('.ad-item')).toContainText('Подготовить дерево поиска');
        expect(errors).toEqual([]);
    }finally{await site.close();}
});

test('mixed assets cannot replace a working offline app',async({page,context})=>{
    const prior='.vite/p6-flow';
    test.skip(!existsSync(prior+'/sw.js'),'Run npm run prepare:upgrades');
    const site=await upgradeSite(prior);
    try{
        await page.goto(site.url);
        await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
        await expect(pageVersion(page)).toContainText('4.0.0-dev.6');
        const cache=await page.evaluate(()=>caches.keys());
        site.switchBuild('dist',{mixed:true});
        const outcome=await page.evaluate(async()=>{
            const reg=await navigator.serviceWorker.ready;
            const result=new Promise(resolve=>reg.addEventListener('updatefound',()=>{
                const worker=reg.installing;
                worker.onstatechange=()=>{
                    if(['installed','redundant'].includes(worker.state))resolve(worker.state);
                };
            },{once:true}));
            await reg.update();return result;
        });
        expect(outcome).toBe('redundant');
        expect(await page.evaluate(()=>caches.keys())).toEqual(cache);
        await context.setOffline(true);
        await page.reload();
        await expect(pageVersion(page)).toContainText('4.0.0-dev.6');
        await expect(page.locator('#smart-capture')).toBeEnabled();
    }finally{await site.close();}
});

test('offline inventory, failed repair, successful repair and clean restart without touching personal records',async({page,context},info)=>{
    await at(page,'21T13:47:00');
    await page.goto('./');
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
    await page.tap('#smart-capture');await page.fill('#aw-body','Моя запись');await page.tap(save);
    await expect(page.locator('#academic-workspace .aw-content')).toContainText('Моя запись');
    await page.tap('#academic-workspace .aw-close');await route(page,'settings');
    const files=page.locator('#pwa-files');
    await expect(files).toHaveAttribute('data-state','ready');
    await page.locator('#pwa-panel').scrollIntoViewIfNeeded();
    await shot(page,info,'offline');
    // Simulate eviction of one *build asset* in this isolated browser profile.
    const missing=await page.evaluate(async()=>{
        const cache=await caches.open((await caches.keys()).find(name=>name.startsWith('1a-v1-')));
        const asset=(await cache.keys()).find(req=>req.url.endsWith('.css'));
        return await cache.delete(asset);
    });
    expect(missing).toBe(true);
    await context.setOffline(true);
    await page.tap('#pwa-verify');
    await expect(files).toHaveAttribute('data-state','missing');
    await page.tap('#pwa-verify');
    await expect(files).toContainText('Не удалось загрузить');
    await context.setOffline(false);await page.tap('#pwa-verify');
    await expect(files).toHaveAttribute('data-state','ready');
    await context.setOffline(true);await page.reload();
    await expect(page.locator('.app-nav')).toHaveCSS('position','fixed');
    await expect(files).toHaveAttribute('data-state','ready');
    await route(page,'tasks');
    await expect(page.locator('.ad-item')).toHaveText(/Моя запись/);
});
