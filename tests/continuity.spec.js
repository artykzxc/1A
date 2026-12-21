import {test,expect} from '@playwright/test';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
const base='2026-2027-03';
const ready=page=>expect(page.locator('#smart-capture')).toBeEnabled();
const load=async(page,theme='almighty',url='./')=>{
    await page.clock.setFixedTime(new Date('2026-12-21T14:16:00+06:00'));
    await page.addInitScript(({semester,theme})=>{
        if(sessionStorage.seeded)return;
        sessionStorage.seeded='1';
        localStorage.setItem('1a:pi-theme',theme);
        const stamp='2026-12-01T00:00:00.000Z';
        const sourceLesson={subject:'A',group:1,date:'2026-12-14',kind:'с',start:16,end:16};
        const dueLesson={...sourceLesson,date:'2026-12-21',end:17};
        const row=id=>({id,subject:'A',createdAt:stamp,updatedAt:stamp,deleted:false});
        const documents=[{name:'Алгоритмы.txt',size:4,data:'dGVzdA=='}];
        const ref={semester,id:'guide',type:'materials'};
        const canvas=document.createElement('canvas');
        canvas.width=400;canvas.height=220;
        const pen=canvas.getContext('2d');
        pen.fillStyle='#16383b';pen.fillRect(0,0,400,220);
        pen.strokeStyle='#f0efd9';pen.fillStyle='#f0efd9';pen.lineWidth=3;pen.font='22px serif';
        for(const [i,x,y,parent] of [[1,200,44],[2,110,110,200],[3,290,110,200],[4,55,176,110],[5,165,176,110],[6,290,176,290]]){
            if(parent){pen.beginPath();pen.moveTo(parent,y-46);pen.lineTo(x,y-20);pen.stroke();}
            pen.beginPath();pen.arc(x,y,20,0,Math.PI*2);pen.stroke();pen.fillText(i,x-5,y+7);
        }
        const photos=[{name:'Доска.jpg',data:canvas.toDataURL('image/jpeg')}];
        localStorage.setItem('1a:personal:'+semester,JSON.stringify({semester,version:5,
            materials:[{...row('guide'),title:'Методичка',url:'',body:'Графы',documents}],
            notes:[{...row('past'),sourceLesson,body:'Обход графа',documents,photos,links:[ref]}],
            homework:['Сдать код','Разобрать тесты'].map((title,i)=>({...row('task'+i),title,done:false,dueLesson,dueDate:dueLesson.date,
                documents,links:[ref]}))}));
    },{semester:base,theme});
    await page.goto(url);await ready(page);
    if(url!=='./')return;
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await page.context().setOffline(true);
};
async function shot(page,info,name){
    await page.waitForTimeout(300);
    expect(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open],dialog[open] .aw-scroll')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className))).toEqual([]);
    await page.screenshot({path:info.outputPath(name+'.png'),animations:'disabled'});
}
async function state(page){
    return page.evaluate(async()=>{
        const db=await new Promise(ok=>{const r=indexedDB.open('1a-personal');r.onsuccess=()=>ok(r.result);});
        const names=['records','files','blobs','meta','drafts'],tx=db.transaction(names);
        const entries=await Promise.all(names.map(name=>new Promise(ok=>{
            const r=name==='blobs'?tx.objectStore(name).count():tx.objectStore(name).getAll();
            r.onsuccess=()=>ok([name,r.result]);
        })));
        db.close();return Object.fromEntries(entries);
    });
}
test('offline continuation opens the previous subject block, pins and linked document',async({page},info)=>{
    await load(page);
    await page.click('#smart-open');await page.click('[data-tab=materials]');await page.click('.ac-pin');
    await expect(page.locator('.ac-pin')).toHaveAttribute('aria-pressed','true');
    await page.click('.cw-lesson');await page.click('.cw-sheet .ac-continue');
    await expect(page.locator('.cw-body')).toContainText('14 декабря');
    await expect(page.locator('.cw-body')).toContainText('Обход графа');
    await expect(page.locator('.cw-body')).toContainText('Сдать код');
    await expect(page.locator('.cw-body')).toContainText('Закреплено');
    await expect(page.locator('.cw-body .cw-card').filter({hasText:'Методичка'})).toHaveCount(1);
    await shot(page,info,'continue');
    await page.locator('.cw-body .cw-card').filter({hasText:'Обход графа'}).click();
    const result=page.waitForEvent('download');await page.click('.cw-body .aw-doc-action');
    expect(String(await readFile(await (await result).path()))).toBe('test');
});

for(const [width,theme] of [[320,'requiem'],[360,'transcendence'],[390,'almighty'],[430,'almighty']]){
    test('two taps from schedule, scoped continuation '+width,async({page},info)=>{
        await page.setViewportSize({width,height:width===320?568:844});
        await load(page,theme);
        await page.click('#list .card.is-live');
        await shot(page,info,'entry-'+width);
        await page.click('.cw-lesson-actions .ac-continue');
        await expect(page.locator('.cw-body')).toContainText('Обход графа');
        await expect(page.locator('.cw-body')).toContainText('Методичка');
        const due=page.locator('.cw-body .cw-card[data-type=homework] small').first();
        await expect(due).toContainText('16:00 · группа 1');
        expect(await due.evaluate(el=>el.scrollHeight<=el.clientHeight+1)).toBe(true);
        await expect(page.locator('.cw-body .aw-photo-preview img')).toHaveJSProperty('naturalWidth',400);
        await shot(page,info,'resume-'+width);
        await page.click('.cw-close');await page.click('#academic-workspace .aw-close');
        await page.click('#seg [data-g="2"]');await page.click('#smart-open');
        await page.click('.cw-lesson-actions .ac-continue');
        await expect(page.locator('.cw-body')).not.toContainText('Обход графа');
        await expect(page.locator('.cw-body')).toContainText('пока нет записей');
        await expect(page.locator('.cw-body img')).toHaveCount(0);
    });
}

test('pins survive offline reload, backup and repeated restore without duplicating files',async({page,browser})=>{
    await load(page);
    const before=await state(page);
    await page.click('#smart-open');await page.click('[data-tab=materials]');
    await page.click('.ac-pin');await expect(page.locator('.ac-pin')).toHaveAttribute('aria-pressed','true');
    await page.reload();await ready(page);
    const after=await state(page);
    expect(after.records.find(r=>r.id==='guide').pinned).toBe(true);
    expect(after.files).toEqual(before.files);expect(after.blobs).toBe(before.blobs);
    await page.click('[data-route=settings]');await page.click('[data-icon=backup]');
    const download=page.waitForEvent('download');await page.click('#premium-export');
    const buffer=await readFile(await (await download).path());
    const copy=JSON.parse(buffer);
    expect(copy.version).toBe(8);expect(copy.personal.materials[0].pinned).toBe(true);
    const other=await browser.newPage();
    try{
        await other.goto(new URL('./',page.url()).href);await ready(other);
        await other.click('[data-route=settings]');await other.click('[data-icon=backup]');
        for(let i=0;i<2;i++){
            await other.locator('#premium-file').setInputFiles({name:'copy.json',mimeType:'application/json',buffer});
            await other.click('#bc-restore');await expect(other.locator('#bc-result')).toContainText('объединены');
        }
        const restored=await state(other);
        expect(restored.blobs).toBe(2);
        expect(restored.records.filter(r=>r.pinned).map(r=>r.id)).toEqual(['guide']);
        expect(restored.records.find(r=>r.id==='past').links).toEqual(copy.personal.notes[0].links);
        await page.click('[data-route=schedule]');await page.click('#smart-open');await page.click('[data-tab=materials]');
        await page.click('.ac-pin');await expect(page.locator('.ac-pin')).toHaveAttribute('aria-pressed','false');
        expect((await state(page)).files).toEqual(before.files);
    }finally{await other.close();}
});

test('offline day and week PNG exports ignore legacy local cancellations',async({page})=>{
    await page.addInitScript(()=>localStorage.setItem('1a:pi-lesson-notes',JSON.stringify({
        '2026-12-21|1-1-13-A':{hw:'Старое задание',status:'cancelled'}
    })));
    await load(page);
    await expect(page.locator('#smart-room')).toContainText('303');
    await expect(page.locator('#list .is-cancelled')).toHaveCount(0);
    expect((await state(page)).records.some(r=>r.title==='Старое задание')).toBe(true);
    await page.evaluate(()=>{
        window.drawn=[];
        // Capture the native hand-off locally, without calling any system share target.
        navigator.canShare=({files})=>files.length===1&&files[0].type==='image/png';
        navigator.share=async({files})=>{window.shared=files[0];};
        const original=CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText=function(...args){drawn.push(args[0]);return original.apply(this,args);};
    });
    await page.click('#share-btn');
    const panel=page.locator('.schedule-share-dialog');
    for(const mode of ['day','week']){
        if(mode==='week')await panel.locator('select').selectOption('week');
        await expect(panel.locator('.schedule-share-status')).toContainText('готово');
        const result=page.waitForEvent('download');
        await panel.getByText('Скачать PNG').click();
        const png=await readFile(await (await result).path());
        expect(png.subarray(1,4).toString()).toBe('PNG');
        expect(png.readUInt32BE(16)).toBe(mode==='week'?1600:1000);
        await panel.getByText('Поделиться PNG').click();
        expect(await page.evaluate(()=>[shared.type,shared.size])).toEqual(['image/png',png.length]);
    }
    const drawn=await page.evaluate(()=>drawn.join(' '));
    expect(drawn).toContain('Алгоритмы');
    expect(drawn).not.toMatch(/ОТМЕНЕНО|Старое задание|Сдать код/);
});

test.describe('upgrade from Phase 4',()=>{
    test.use({serviceWorkers:'block'});
    test('central schedule returns without rewriting records, files or the open draft',async({page})=>{
        const old='.vite/p4-flow';
        test.skip(!existsSync(old+'/index.html'),'Build 797f3ee into .vite/p4-flow first');
        await page.route('**/1A/previous',r=>r.fulfill({path:old+'/index.html'}));
        await page.route('**/1A/assets/index-*',r=>r.fulfill({path:old+'/assets/'+new URL(r.request().url()).pathname.split('/').pop()}));
        await page.addInitScript(()=>localStorage.setItem('1a:pi-lesson-notes',JSON.stringify({
            '2026-12-21|1-1-16-A':{status:'cancelled'}
        })));
        await load(page,'almighty','./previous');
        await expect(page.locator('.card.is-cancelled')).toHaveCount(1);
        await page.click('#smart-capture');await page.fill('#aw-editor textarea','Эскиз');
        await expect(page.locator('.aw-draft-status')).toHaveAttribute('data-state','saved');
        const before=await state(page);
        expect(before.drafts).toHaveLength(1);expect(before.blobs).toBe(2);
        await page.unrouteAll();await page.goto('./');await ready(page);
        await expect(page.locator('.card.is-cancelled')).toHaveCount(0);
        expect(await state(page)).toEqual(before);
        await page.click('#smart-open');await page.click('.ac-continue');
        await expect(page.locator('.cw-body')).toContainText('Обход графа');
    });
});
