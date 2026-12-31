import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const start='2027-01-26T12:52:00+06:00';
const route=(page,name)=>page.tap('[data-route='+name+']');
const day=(page,n)=>page.tap('#winter-dates [data-date="'+n+'"]');
const mode=async(page,value)=>{
    await route(page,'settings');await page.tap('#period [data-period='+value+']');
    await route(page,'schedule');
};
const ready=page=>expect(page.locator('#smart-capture')).toBeEnabled();
const open=async(page,theme='almighty',time=start)=>{
    await page.clock.setFixedTime(new Date(time));
    await page.addInitScript(theme=>localStorage.setItem('1a:pi-theme',theme),theme);
    await page.goto('./');await ready(page);
};
const shot=async(page,info,name)=>{
    await page.waitForTimeout(360);
    await page.screenshot({path:info.outputPath(name+'.png')});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0);
};
for(const [width,height,theme] of [[320,568,'requiem'],[360,740,'transcendence'],[390,844,'almighty'],[430,932,'requiem']]){
    test('winter timetable and groups '+width,async({page},info)=>{
        const errors=[];page.on('pageerror',e=>errors.push(e.message));
        await page.setViewportSize({width,height});await open(page,theme);
        const ordinary=await page.locator('#list').innerText();
        await route(page,'settings');
        await page.tap('#period [data-period=winter]');
        await shot(page,info,'settings-'+width);
        await route(page,'schedule');
        await expect(page.locator('#smart-time')).toHaveText('00:08:00');
        await expect(page.locator('.ws-primary')).toHaveCount(2);
        await expect(page.locator('.ws-card.exam')).toContainText('Информационная безопасность');
        await expect(page.locator('.ws-card.consultation')).not.toContainText('405');
        await shot(page,info,'day-'+width);
        if(width===320){
            const source=page.locator('.ws-source summary');
            await expect(source).toHaveAccessibleName(/время Бишкека/);
            await expect(page.locator('.ws-city')).toBeVisible();
            const card=await page.locator('.ws-card.exam').boundingBox();
            expect(card.y+card.height).toBeLessThanOrEqual((await page.locator('.app-nav').boundingBox()).y);
            await source.tap();
            await expect(page.locator('.ws-source p').first()).toBeVisible();
            await expect(page.locator('.ws-city')).toBeHidden();
            await source.tap();
            await expect(page.locator('#winter-dates [aria-pressed=true]')).toBeInViewport();
        }
        await page.tap('[data-g="2"]');
        await expect(page.locator('.ws-card.exam .ws-primary')).toHaveAttribute('data-lesson',/"group":2/);
        await page.tap('.ws-card.consultation .ws-jump');
        await expect(page.locator('.ws-card.exam')).toContainText('Алгоритмы и структуры данных');
        await expect(page.locator('#smart-name')).toContainText('Информационная безопасность');
        await day(page,"2027-01-31");await expect(page.locator('.ws-empty')).toContainText('событий нет');
        await page.tap('.ws-empty .ws-jump');await expect(page.locator('.ws-card.exam')).toContainText('Теория информации');
        await day(page,"2027-02-04");await expect(page.locator('.ws-card.exam')).toContainText('14:00');
        await expect(page.locator('.ws-card.consultation')).toContainText('16:00');
        await shot(page,info,'special-'+width);
        await page.tap('#winter-whole');await expect(page.locator('.ws-pair')).toHaveCount(10);
        await shot(page,info,'all-'+width);
        await page.locator('.ws-point.exam').last().tap();
        await expect(page.locator('.ws-card.exam')).toContainText('Digital and IT');
        await page.tap('.ws-primary');
        await expect(page.locator('#aw-title')).toContainText('Digital & AI');
        await shot(page,info,'course-'+width);await page.tap('.aw-close');
        await route(page,'tasks');await expect(page.locator('.sw-window')).toContainText('Ближайший экзамен');
        await route(page,'subjects');await expect(page.locator('.st-course')).toHaveCount(10);
        await expect(page.locator('#screen-subjects .app-progress-panel')).toBeHidden();
        await page.locator('.st-about').first().tap();await shot(page,info,'subjects-'+width);
        await route(page,'schedule');await page.tap('[data-g="1"]');await mode(page,'regular');
        await expect(page.locator('#winter-controls')).toBeHidden();
        expect(await page.locator('#list').innerText()).toBe(ordinary);
        expect(errors).toEqual([]);
    });
}

test('offline session, sharing the full schedule without a private record',async({page,context},info)=>{
    await open(page);await mode(page,'winter');
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
    await context.setOffline(true);
    await page.reload();await ready(page);await expect(page.locator('#winter-controls')).toBeVisible();
    await page.tap('#winter-whole');await page.tap('#winter-controls .calendar-share');
    await expect(page.locator('.schedule-share-period select')).toHaveValue('session');
    const download=page.waitForEvent('download');
    await page.getByRole('button',{name:'Скачать PNG'}).tap();
    const png=await download;
    expect(png.suggestedFilename()).toBe('1A-PI-winter-2027-01-25-2027-02-06.png');
    await png.saveAs(info.outputPath('session.png'));
    expect((await readFile(await png.path())).subarray(1,4).toString()).toBe('PNG');
    await page.locator('.schedule-share-period select').selectOption('day');
    await expect(page.locator('.schedule-share-status')).toContainText('готово');
    await shot(page,info,'share');
});

const backup=async page=>{
    const downloading=page.waitForEvent('download');await page.tap('#premium-export');
    return JSON.parse(await readFile(await (await downloading).path(),'utf8'));
};
const importCopy=async(page,data,applySettings=false)=>{
    await page.locator('#premium-file').setInputFiles({
        name:'winter.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))
    });
    if(applySettings)await page.check('#bc-settings');
    await page.tap('#bc-restore');
    await expect(page.locator('#bc-result')).toContainText('объединены');
};
const save='.aw-form-actions [type=submit]';
const stored=page=>expect(page.locator('.aw-draft-status')).toHaveAttribute('data-state','saved');
test('consultation → preparation → deadline → offline recovery → v9 in a fresh library',async({page,browser,context},info)=>{
    test.setTimeout(52000);
    await open(page);
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
    await context.setOffline(true);await mode(page,'winter');
    await page.tap('.ws-card.consultation .ws-primary');
    await page.tap('.ws-workspace .consultation');
    await page.locator('.cw-sheet').getByRole('button',{name:'Заметка',exact:true}).tap();
    await page.fill('#aw-body','Что повторить по деревьям');
    await page.locator('.aw-doc-input').setInputFiles({name:'Консультация.txt',mimeType:'text/plain',buffer:Buffer.from('Три вопроса')});
    await expect(page.locator('.aw-doc-count')).toHaveText('1 / 3');
    await stored(page);await page.tap(save);
    await page.tap('.aw-item .cw-create');
    await page.fill('#aw-body','Повторить обходы');
    await expect(page.locator('.aw-jump-due')).toContainText('Без срока');
    await page.tap('.aw-jump-due');
    await page.tap('.aw-deadline-option[data-kind=exam]');
    await stored(page);
    await expect(page.locator('.aw-jump-due')).toContainText('13:00');
    await page.reload();await ready(page);
    await page.tap('.aw-recovery summary');
    await page.locator('.aw-recovery button').first().tap();
    await expect(page.locator('#aw-body')).toHaveValue('Повторить обходы');
    await expect(page.locator('.aw-jump-due')).toContainText('13:00');
    await page.tap(save);
    await page.tap('.aw-close');
    await day(page,"2027-01-27");
    await expect(page.locator('.ws-card.exam .aw-due-badge')).toContainText('1 ДЗ');
    await page.tap('.ws-card.exam .ws-primary');
    await page.tap('.ws-workspace .ac-continue');
    await expect(page.locator('.cw-body')).toContainText('Что повторить по деревьям');
    await expect(page.locator('.cw-body')).toContainText('Консультация.txt');
    await expect(page.locator('.cw-body')).toContainText('Повторить обходы');
    await shot(page,info,'prep');
    await page.tap('.cw-close');await page.tap('.ws-workspace .exam');
    await expect(page.locator('.cw-body')).toContainText('Сдать к занятию');
    await page.tap('.cw-close');await page.tap('.aw-close');
    await mode(page,'regular');await route(page,'tasks');
    await expect(page.locator('.ad-item')).toContainText('экзамен');
    await page.tap('[data-task-action=open]');
    await page.getByRole('button',{name:'Изменить',exact:true}).tap();
    await expect(page.locator('.aw-date input:checked')).toHaveValue('saved-lesson');
    await page.fill('#aw-body','Повторить два обхода');await stored(page);await page.tap(save);
    await page.tap('.aw-close');await mode(page,'winter');
    await route(page,'settings');await page.tap('[data-icon=backup]');
    const copy=await backup(page);
    expect(copy.version).toBe(9);
    expect(copy.personal.homework[0]).toMatchObject({dueDate:'2027-01-27',
        sourceLesson:{kind:'consultation',date:'2027-01-26',subject:'A',end:null},
        dueLesson:{kind:'exam',date:'2027-01-27',subject:'A',start:13,minute:0,end:null}});
    const fresh=await browser.newPage({timezoneId:'Asia/Bishkek',hasTouch:true});
    try{
        await open(fresh);await route(fresh,'settings');await fresh.tap('[data-icon=backup]');
        const legacyCopy={
            ...copy,
            settings:{...copy.settings,fxQuality:'lite',lite:true,compact:false}
        };
        await importCopy(fresh,legacyCopy,true);
        await expect(fresh.locator('html')).toHaveAttribute('data-fx-quality','cinematic');
        await expect(fresh.locator('html')).toHaveAttribute('data-compact','');
        await expect(fresh.locator('html[data-lite]')).toHaveCount(0);
        await importCopy(fresh,copy);
        const result=await backup(fresh);
        expect(result.personal).toEqual(copy.personal);
        expect(result.settings).toMatchObject({
            fxQuality:'cinematic',lite:false,compact:true
        });
        await route(fresh,'schedule');await expect(fresh.locator('#winter-controls')).toBeVisible();
        await day(fresh,"2027-01-27");await fresh.tap('.ws-card.exam .ws-primary');
        await fresh.tap('.ws-workspace .ac-continue');
        await expect(fresh.locator('.cw-body')).toContainText('Консультация.txt');
    }finally{await fresh.close();}
});

test('a mode change never rewrites an existing regular deadline',async({page})=>{
    await open(page,'almighty','2026-12-21T13:45:00+06:00');
    await page.tap('#smart-capture');await page.fill('#aw-body','Практика');await page.tap(save);
    await page.tap('.aw-close');await route(page,'settings');await page.tap('[data-icon=backup]');
    const normal=await backup(page);
    expect(normal.version).toBe(7);
    expect(normal.personal.homework[0].dueLesson.kind).toBe('с');
    await page.tap('#period [data-period=winter]');
    expect((await backup(page)).personal).toEqual(normal.personal);
    await route(page,'schedule');await expect(page.locator('#smart-time')).toContainText('д');
    await route(page,'tasks');await page.tap('[data-task-action=open]');
    await page.getByRole('button',{name:'Изменить',exact:true}).tap();
    await expect(page.locator('.aw-date input:checked')).toHaveValue('saved-lesson');
    await page.tap(save);await page.tap('.aw-close');
    await route(page,'settings');
    const after=await backup(page);
    expect(after.personal.homework[0].dueLesson).toEqual(normal.personal.homework[0].dueLesson);
    expect(after.personal.homework[0].sourceLesson).toEqual(normal.personal.homework[0].sourceLesson);
});
