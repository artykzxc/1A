import {test,expect} from '@playwright/test';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readPackage} from '../scripts/semester/format.js';
import {validate} from '../scripts/semester/validate.js';
import {nextState} from '../scripts/semester/state.js';
import {upgradeSite} from './support/upgrade.js';
import {route,shot,start} from './support/student.js';

const iv=readPackage('academic/semester-04');
const sample=readPackage('tests/fixtures/semester-synthetic.json');
const original={format:1,package:null,digest:null,previous:null};
const future=nextState(original,iv,true);
const save='.aw-form-actions button[type=submit]';
const builds=new Map();
// Each worker uses a temporary output. No editable timetable, package switch
// or shared preview server is needed to simulate successive PWA versions.
async function output(state){
    if(!builds.has(state)){
        if(state.package)expect(validate(state.package).errors).toEqual([]);
        const [{build},{applicationConfig}]=await Promise.all([import('vite'),import('../vite.config.js')]);
        const app=applicationConfig(state),outDir=await mkdtemp(join(tmpdir(),'1a-semester-browser-'));
        await build({...app,configFile:false,logLevel:'warn',build:{...app.build,outDir}});
        builds.set(state,outDir);
    }
    return builds.get(state);
}
async function open(page,state,time='2027-02-08T09:25:00',theme='almighty'){
    const server=await upgradeSite(await output(state));
    await page.clock.setFixedTime(new Date(time+'+06:00'));
    await page.addInitScript(theme=>{localStorage.setItem('1a:pi-theme',theme);},theme);
    try{
        await page.goto(server.url);
        await expect(page.locator('#smart-capture')).toBeEnabled();
        await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
        await page.context().setOffline(true);
        return server;
    }catch(error){await server.close();throw error;}
}
const errors=new WeakMap();
test.beforeEach(({page})=>{
    const events=[];
    errors.set(page,events);
    page.on('pageerror',error=>events.push(error.message));
    page.on('console',message=>{if(message.type()==='error')events.push(message.text());});
});
test.afterEach(({page})=>{expect(errors.get(page)).toEqual([]);});
const exportFile=async page=>{
    const download=page.waitForEvent('download');
    await page.tap('#premium-export');
    const path=await (await download).path();
    return JSON.parse(await readFile(path,'utf8'));
};

test('IV · all components without invented lessons or dates, C# coursework offline',async({page},info)=>{
    const site=await open(page,future);
    try{
        await expect(page.locator('title')).toHaveCount(1);
        await expect(page.locator('.term-course')).toHaveCount(10);
        await expect(page.locator('.term-summary')).toHaveText('10 компонентов · 30 кредитов');
        await expect(page.locator('#smart-panel')).toBeHidden();
        await expect(page.locator('#list .card,#seg button')).toHaveCount(0);
        await shot(page,info,'plan');
        await page.tap('.term-open');
        await expect(page.locator('.st-course')).toHaveCount(10);
        const shapes=await page.locator('.st-mark svg').evaluateAll(nodes=>nodes.map(n=>n.innerHTML));
        expect(new Set(shapes).size).toBe(10);
        await page.tap('[data-course="STATE"] .st-about');
        await expect(page.locator('#st-info-STATE')).toContainText('Кыргызский язык и литература');
        await page.tap('[data-course="PRACT"] .st-about');
        await expect(page.locator('#st-info-PRACT')).toContainText('Курс/пр');
        await page.tap('.aw-directory-link[data-workspace-subject="CSHARP"]');
        await page.tap('[data-tab=overview]');
        const forms=page.locator('.aw-content .term-assessment');
        await expect(forms).toHaveCount(2);
        await expect(forms.last()).toContainText('0 кредитов');
        await shot(page,info,'coursework');
        await forms.last().tap();
        await expect(page.locator('#aw-body')).toHaveValue(/Курсовая работа/);
        await expect(page.locator('#aw-editor [name=due]')).toHaveValue('none');
        await page.tap(save);
        await expect(page.locator('.aw-content [data-record-id]')).toHaveCount(1);
        await page.tap('.aw-close');
        await page.reload();
        await route(page,'tasks');
        await expect(page.locator('#academic-dashboard-page')).toContainText('Курсовая работа');
        await route(page,'settings');
        await expect(page.locator('[data-period=winter]')).toBeDisabled();
        await expect(page.locator('#period-note')).toContainText('графика сессии пока нет');
    }finally{await site.close();}
});

test('IV · responsive plan, badges and editor across palettes',async({page},info)=>{
    const site=await open(page,future);
    try{
        for(const [width,height,theme] of [[320,568,'almighty'],[360,740,'requiem'],[390,844,'transcendence'],[430,932,'almighty']]){
            await page.setViewportSize({width,height});
            await route(page,'schedule');
            if((await page.locator('html').getAttribute('data-theme'))!==theme)await page.tap('#theme-btn');
            await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
            await expect(page.locator('.term-intro')).toBeVisible();
            expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
            await route(page,'subjects');
            await expect(page.locator('.st-mark').first()).toBeVisible();
            const badges=await page.locator('.st-mark').evaluateAll(nodes=>nodes.map(n=>{
                const a=n.getBoundingClientRect(),b=n.closest('.st-course').getBoundingClientRect();
                return n.offsetWidth===n.offsetHeight&&Math.round(a.left-b.left)>=6&&Math.round(a.top-b.top)>=4;
            }));
            expect(badges).toEqual(Array(10).fill(true));
            await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
            if(width!==430)await shot(page,info,'subjects-'+width);
            await page.tap('.aw-directory-link[data-workspace-subject=ARCH]');
            await page.tap('[data-tab=materials]');
            await page.tap('.aw-add');
            await expect(page.locator(save)).toBeInViewport();
            expect(await page.locator('#academic-workspace').evaluate(n=>n.scrollWidth<=n.clientWidth+1)).toBe(true);
            await page.tap('.aw-close');
        }
    }finally{await site.close();}
});

test('Synthetic · group, exact Chronos, timeline, PNG and portable timed references',async({page})=>{
    const site=await open(page,nextState(original,sample,true));
    try{
        await page.tap('[data-g="7"]');
        await expect(page.locator('#list .card')).toHaveCount(3);
        await expect(page.locator('#smart-name')).toHaveText('Алгоритмы · тест');
        await expect(page.locator('#smart-time')).toHaveText('01:10:00');
        await expect(page.locator('#list .card.is-live')).toContainText('10:35');
        await expect(page.locator('#smart-following-room')).toContainText('Тест Y');
        await page.selectOption('#term-week','2027-02-15');
        await expect(page.locator('#list')).toContainText('Нерабочий день');
        await expect(page.locator('#smart-time')).toHaveText('01:10:00');
        await page.selectOption('#term-week','2027-02-22');
        await expect(page.locator('#list')).toContainText('Каникулы');
        await page.selectOption('#term-week','2027-03-08');
        await expect(page.locator('#list .card')).toHaveCount(2);
        await page.tap('#dt');
        await expect(page.locator('#list .card.is-live')).toBeVisible();
        await page.tap('.day-head .calendar-share');
        await expect(page.locator('.schedule-share-preview')).toHaveJSProperty('complete',true);
        await expect.poll(()=>page.locator('.schedule-share-preview').evaluate(n=>n.naturalWidth)).toBeGreaterThan(500);
        await page.tap('.schedule-share-head button');
        await page.tap('#smart-capture');
        await page.tap('[data-capture=homework]');
        await page.fill('#aw-body','Разобрать алгоритм');
        await page.locator('.aw-deadline-day input').first().check();
        await page.tap(save);
        await expect(page.locator('.aw-content [data-record-id]')).toHaveCount(1);
        await page.tap('.aw-close');
        await page.reload();
        await expect(page.locator('[data-g="7"]')).toHaveAttribute('aria-pressed','true');
        await route(page,'settings');
        await page.tap('summary[data-icon=backup]');
        const copy=await exportFile(page);
        expect(copy.version).toBe(10);
        expect(copy.personal.homework[0]).toMatchObject({
            sourceLesson:{start:9,minute:15,end:10,endMinute:35,lessonId:'common',group:7},
            dueLesson:{date:'2027-03-01',lessonId:'lab',group:7,endMinute:12}
        });
        const changed=structuredClone(copy);
        changed.personal.homework[0].dueLesson.minute=1;
        await upload(page,changed);
        await expect(page.locator('#bc-error')).toContainText('Контрольная сумма');
        await upload(page,copy);
        await page.tap('#bc-restore');
        await expect(page.locator('#bc-result')).toContainText('объединены');
        expect((await exportFile(page)).personal).toEqual(copy.personal);
    }finally{await site.close();}
});

test('Synthetic · start-only exam, missing consultation and missing schedule for another group',async({page})=>{
    const pkg=structuredClone(sample);
    pkg.sessionTitle='Тестовая сессия';
    pkg.periods.push({id:'exams',type:'session',start:'2027-03-21',end:'2027-03-28',source:'fixture'});
    pkg.events.push({id:'point',subject:'ALG4',groups:[7],period:'exams',kind:'exam',date:'2027-03-22',start:'12:35',source:'fixture'});
    const site=await open(page,nextState(original,pkg,true),'2027-03-22T12:30:00');
    try{
        await route(page,'settings');
        await expect(page.locator('[data-period=winter]')).toBeDisabled();
        await route(page,'schedule');
        await page.tap('[data-g="7"]');
        await route(page,'settings');
        await page.tap('[data-period=winter]');
        await route(page,'schedule');
        await expect(page.locator('#app-title')).toHaveText(pkg.sessionTitle);
        await expect(page.locator('#smart-time')).toHaveText('00:05:00');
        await expect(page.locator('#winter-date')).toContainText('22 марта');
        await expect(page.locator('.ws-card .ws-jump')).toHaveCount(0);
        await page.tap('.ws-primary');
        await page.tap('[data-tab=overview]');
        await expect(page.locator('#academic-workspace')).not.toContainText(/null|undefined|января/);
        await page.tap('.aw-close');
        await page.tap('#winter-whole');
        await expect(page.locator('.ws-pair .ws-point')).toHaveCount(1);
        await route(page,'subjects');
        await expect(page.locator('.st-course')).toHaveCount(2);
        await route(page,'schedule');
        await page.tap('[data-g="1"]');
        await expect(page.locator('#winter-controls')).toBeHidden();
    }finally{await site.close();}
});

const upload=(page,data)=>page.setInputFiles('#premium-file',{name:'copy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
async function changeBuild(page,site,to){
    const next=await output(to);
    await page.context().setOffline(false);
    const before=await page.evaluate(()=>caches.keys());
    site.switchBuild(next);
    await page.evaluate(async()=>{
        const reg=await navigator.serviceWorker.ready;
        await reg.update();
        const worker=reg.installing??reg.waiting;
        if(!worker)throw Error('PWA update unavailable');
        if(worker.state!=='installed')await new Promise((resolve,reject)=>{
            worker.addEventListener('statechange',()=>{
                if(worker.state==='installed')resolve();
                if(worker.state==='redundant')reject(Error('PWA install failed'));
            });
        });
        worker.postMessage({type:'SKIP_WAITING'});
    });
    await expect(page.locator('.pwa-update-apply')).toHaveText('Перезагрузить');
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
    expect(await page.evaluate(()=>caches.keys())).not.toEqual(before);
    await page.context().setOffline(true);
    await page.reload();
    await expect(page.locator('#smart-capture')).toBeEnabled();
}
async function backupPanel(page){
    await route(page,'settings');
    if(!await page.locator('#premium-export').isVisible())await page.tap('summary[data-icon=backup]');
}

test('PWA · III → IV → rollback → IV offline, scoped backups, shared files and draft survive',async({page,browser})=>{
    test.setTimeout(62000);
    const site=await upgradeSite(await output(original));
    try{
        await start(page,'requiem','21T13:47:00',site.url);
        await page.tap('#seg [data-g="2"]');
        await backupPanel(page);
        const old=await exportFile(page);
        expect(old.semester).toBe('2026-2027-03');
        expect(old.personal.homework[0].dueDate).toBeTruthy();
        await route(page,'schedule');
        await page.tap('#smart-capture');
        await page.fill('#aw-body','Черновик III');
        await page.tap('.cw-picker');
        await page.getByRole('button',{name:'Выбрать · Сравнение BFS и DFS'}).tap();
        await page.tap('.cw-apply');
        await expect(page.locator('.aw-draft-status')).toHaveAttribute('data-state','saved');
        await changeBuild(page,site,future);
        await expect(page.locator('html')).toHaveAttribute('data-theme','requiem');
        await expect(page.locator('.term-course')).toHaveCount(10);
        await expect(page.locator('.aw-recovery')).toBeHidden();
        await page.tap('.term-course[data-course=OS]');
        await page.tap('[data-tab=notes]');
        await page.tap('.aw-add');
        await page.fill('#aw-body','Запись IV');
        await page.tap(save);
        await expect(page.locator('#academic-workspace .aw-content [data-record-id]')).toContainText('Запись IV');
        await page.tap('.aw-close');
        await backupPanel(page);
        await expect(page.locator('#bc-homework')).toHaveText('0');
        await expect(page.locator('#bc-notes')).toHaveText('1');
        const newer=await exportFile(page);
        await upload(page,old);
        await expect(page.locator('#bc-error')).toContainText('другого семестра');
        await page.selectOption('#bc-term',old.semester);
        const prior=await exportFile(page);
        expect(prior.personal).toEqual(old.personal);
        await upload(page,prior);
        await expect(page.locator('#bc-preview')).toBeVisible();
        await expect(page.locator('#bc-settings')).toBeHidden();
        await page.tap('#bc-restore');
        await expect(page.locator('#bc-result')).toContainText(old.semester);

        // Prove a real restore into an empty prior namespace, not only a
        // no-op against a library already present in the same browser.
        const fresh=await browser.newContext({timezoneId:'Asia/Bishkek',hasTouch:true});
        try{
            const other=await fresh.newPage();
            await other.goto(site.url);
            await expect(other.locator('#smart-capture')).toBeEnabled();
            await backupPanel(other);
            await other.selectOption('#bc-term',old.semester);
            await upload(other,old);
            await other.tap('#bc-restore');
            await expect(other.locator('#bc-result')).toContainText(old.semester);
            expect((await exportFile(other)).personal).toEqual(old.personal);
            await expect(other.locator('#bc-homework')).toHaveText('0');
        }finally{await fresh.close();}
        await route(page,'schedule');
        const rollback={...original,catalog:{...future.catalog,[iv.id]:Object.fromEntries(iv.subjects.map(s=>[s.id,s.name]))}};
        await changeBuild(page,site,rollback);
        await expect(page.locator('[data-g="2"]')).toHaveAttribute('aria-pressed','true');
        await page.tap('.aw-recovery summary');
        await page.locator('.aw-recovery button').first().tap();
        await expect(page.locator('#aw-body')).toHaveValue('Черновик III');
        await expect(page.locator('.cw-selection')).toContainText('Сравнение BFS и DFS');
        await changeBuild(page,site,future);
        await backupPanel(page);
        expect((await exportFile(page)).personal).toEqual(newer.personal);
    }finally{await site.close();}
});

test('Revised timetable · additional group, missing metadata, saved time remains immutable',async({page})=>{
    test.setTimeout(37000);
    const pkg=structuredClone(sample);
    pkg.groups.push({id:42,name:'Дополнительная группа',source:'fixture'});
    const row=pkg.lessons[0];
    row.groups.push(42);delete row.room;delete row.teacher;
    const first=nextState(original,pkg,true);
    const site=await open(page,first,'2027-02-08T08:15:00');
    try{
        await page.setViewportSize({width:320,height:568});
        await page.selectOption('#seg select','42');
        await expect(page.locator('#list .card')).toHaveCount(1);
        await expect(page.locator('#list')).not.toContainText(/undefined|null/);
        await expect(page.locator('#smart-room')).toContainText('уточнить');
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
        await page.tap('#list .card');
        await page.tap('[data-tab=overview]');
        await expect(page.locator('#academic-workspace')).toContainText('Продолжение курса «Алгоритмы и структуры данных»');
        await page.tap('[data-tab=homework]');
        await page.tap('.aw-add');
        await page.fill('#aw-body','Старый срок');
        await page.locator('.aw-deadline-day input').first().check();
        await page.tap(save);
        await expect(page.locator('#academic-workspace [data-record-id]')).toHaveCount(1);
        await page.tap('.aw-close');
        const revised=structuredClone(pkg);
        revised.revision=2;
        Object.assign(revised.lessons[0],{start:'11:40',end:'12:45',room:'Y',teacher:'second'});
        await changeBuild(page,site,nextState(first,revised,true));
        await expect(page.locator('#seg select')).toHaveValue('42');
        await expect(page.locator('#list .card')).toContainText('11:40');
        await expect(page.locator('#list .card')).toContainText('Тест Y');
        await expect(page.locator('#list .card')).toContainText('Преподаватель Б');
        await expect(page.locator('#list .aw-due-badge')).toBeHidden();
        await backupPanel(page);
        const backup=await exportFile(page);
        expect(backup.personal.homework[0].dueLesson).toMatchObject({start:9,minute:15,end:10,endMinute:35,group:42});
    }finally{await site.close();}
});
