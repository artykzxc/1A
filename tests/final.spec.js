import {test,expect} from '@playwright/test';
import {at,route,start,shot} from './support/student.js';
import {readFile} from 'node:fs/promises';

const save='.aw-form-actions [type=submit]',close='#academic-workspace .aw-close';
const calendar='.aw-any-day input';
const saved=page=>expect(page.locator('.aw-draft-status')).toHaveAttribute('data-state','saved');
const winter=async page=>{
    await page.clock.setFixedTime(new Date('2027-01-26T12:52:00+06:00'));
    await route(page,'settings');
    await page.tap('#period [data-period=winter]');
    await route(page,'schedule');
};

test('day agenda, date-only draft and saved lesson survive filters, midnight and mode changes',async({page},info)=>{
    await page.setViewportSize({width:320,height:568});
    await start(page,'requiem');
    await expect(page.locator('#days [data-deadlines]')).toHaveCount(2);
    await page.tap('#days [data-d="2"]');
    await expect(page.locator('.ad-nearest-link')).toContainText('модель угроз');
    await shot(page,info,'tomorrow');
    await page.tap('.ad-day');
    await expect(page.locator('.ad-item')).toHaveCount(1);
    await expect(page.locator('.ad-reset')).toContainText('22 дек');
    await expect(page.locator('#task-create')).toContainText('Добавить на 22 дек');
    await page.tap('#task-create');
    await expect(page.locator(calendar)).toHaveValue('2026-12-22');
    await page.selectOption('.aw-subject','G');
    await expect(page.locator(calendar)).toHaveValue('2026-12-22');
    await page.fill('#aw-body','Послать схему преподавателю');
    await page.fill(calendar,'2026-12-23');
    await expect(page.locator('.aw-jump-due')).toContainText('23 дек');
    await saved(page);
    await page.tap('.aw-jump-due');
    await shot(page,info,'any-day');
    await page.reload();
    await page.tap('.aw-recovery summary');
    await page.locator('.aw-recovery button').first().tap();
    await expect(page.locator(calendar)).toHaveValue('2026-12-23');
    await page.tap(save);
    await expect(page.locator('#academic-workspace .aw-content')).toContainText('23 декабря');
    await page.tap(close);
    await page.tap('.ad-refine');
    await page.fill('.ad-date','2026-12-23');
    await expect(page.locator('.ad-item')).toHaveCount(1);
    await page.tap('.ad-refine');
    await expect(page.locator('.ad-reset')).toContainText('23 дек');
    await page.tap('.ad-reset');
    await expect(page.locator('.ad-item')).toHaveCount(4);
    await route(page,'schedule');
    await at(page,'24T00:01:00');
    await expect(page.locator('#days [aria-current]')).toHaveAttribute('data-d','4');
    await page.tap('#days [data-d="3"]');
    await expect(page.locator('.ad-nearest-link')).toHaveClass(/is-late/);
    await page.tap('.ad-day');
    await expect(page.locator('.ad-item')).toContainText('Послать схему');
    await page.tap('[data-task-action=toggle]');
    await expect(page.locator('.ad-list')).toContainText('Ничего не найдено');
    await page.tap('[data-status=done]');
    await expect(page.locator('.ad-item')).toContainText('Послать схему');
    await winter(page);
    await route(page,'settings');await page.tap('[data-icon=backup]');
    const download=page.waitForEvent('download');
    await page.tap('#premium-export');
    const copy=JSON.parse(await readFile(await (await download).path(),'utf8'));
    const tasks=copy.personal.homework;
    expect(tasks.find(x=>x.id==='tree').dueLesson).toMatchObject({date:'2026-12-21',start:16,end:17,group:1});
    const extra=tasks.find(x=>x.title.startsWith('Послать'));
    expect(extra).toMatchObject({subject:'G',dueDate:'2026-12-23',done:true});
    expect(extra.dueLesson??null).toBeNull();
});

test('a minute tick retains the focused photo and a real deadline still changes the task',async({page})=>{
    await start(page);
    await route(page,'tasks');
    const task=page.locator('[data-task-id=tree]');
    await task.locator('[data-task-action=photos]').tap();
    const photo=task.locator('.aw-photo-preview').first();
    await expect.poll(()=>photo.locator('img').evaluate(image=>image.naturalWidth)).toBeGreaterThan(0);
    await photo.focus();
    const original=await photo.elementHandle();
    await at(page,'21T13:48:01');
    await page.waitForTimeout(1300);
    expect(await original.evaluate(button=>button.isConnected)).toBe(true);
    await expect(photo).toBeFocused();
    await expect(task).toHaveAttribute('data-overdue','false');
    await at(page,'21T16:00:00');
    await expect(task).toHaveAttribute('data-overdue','true');
    await expect(task.locator('.ad-due')).toContainText('Просрочено');
});

test('calendar focus and the winter rail stay put across automatic ticks',async({page})=>{
    await start(page);
    const card=page.locator('#list .card').first();
    await card.focus();
    await at(page,'21T13:48:01');
    await expect(card.locator('.tag-live')).toContainText('62 мин');
    await expect(card).toBeFocused();
    await winter(page);
    const rail=page.locator('#winter-dates');
    const offset=await rail.evaluate(n=>n.scrollLeft=n.scrollWidth-n.clientWidth);
    expect(offset).toBeGreaterThan(50);
    await page.clock.setFixedTime(new Date('2027-01-26T12:53:01+06:00'));
    await expect(page.locator('#smart-time')).toContainText('06:59');
    await expect.poll(()=>rail.evaluate(n=>n.scrollLeft)).toBeGreaterThanOrEqual(offset-1);
});

for(const [theme,label] of [['almighty','eclipse'],['requiem','requiem'],['transcendence','transcendence']]){
    test('acceptance gallery '+label,async({page},info)=>{
        const errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        const image=scene=>shot(page,info,label+'-'+scene);
        await start(page,theme);
        await image('schedule');
        await route(page,'tasks');await image('tasks');
        await route(page,'subjects');await image('subjects');
        await route(page,'settings');await image('settings');
        await page.tap('[data-icon=theme]');await image('themes');
        const previews=await page.locator('.theme-art').evaluateAll(items=>items.map(item=>getComputedStyle(item).backgroundColor));
        expect(new Set(previews).size).toBe(3);
        await page.tap('[data-icon=theme]');
        await page.tap('[data-icon=soft]');
        await page.tap('#sound-studio [data-category=study]');
        await page.locator('#sound-studio').evaluate(node=>node.scrollIntoView({block:'center'}));
        // A generic settings button rule must not override the event colors.
        for(const [event,kind] of [['lesson-start','lecture'],['lesson-end','seminar'],['day-end','session']]){
            const marker=await page.locator('.accent-semantic-preview [data-preview-kind='+kind+']')
                .evaluate(node=>getComputedStyle(node).backgroundColor);
            await expect(page.locator('[data-sound-preview='+event+']')).toHaveCSS('color',marker);
        }
        await image('sound');
        await page.tap('[data-icon=soft]');
        await winter(page);
        await expect(page.locator('.ad-nearest-link')).toHaveClass(/is-late/);
        await image('winter');
        expect(errors).toEqual([]);
    });
}

test('room switch, exam directory and shared pins lead back to the right material',async({page},info)=>{
    await page.setViewportSize({width:360,height:740});
    await start(page,'transcendence');
    await route(page,'subjects');
    await page.selectOption('#st-mode','rooms');
    await page.fill('#st-search','303');
    await page.tap('[data-lookup="r:303"] summary');
    const room=page.locator('[data-lookup="r:303"]');
    await expect(room.locator('.st-slot').first()).toContainText('Пн 14:00');
    await expect(room.locator('.st-slot').filter({hasText:'Пн 13:00'})).toHaveCount(0);
    await shot(page,info,'lookup');
    await room.locator('.st-slot').first().tap();
    await page.tap('[data-tab=materials]');
    await page.tap('.ac-pin');
    await expect(page.locator('.ac-pin')).toHaveAttribute('aria-pressed','true');
    await page.tap(close);
    await page.selectOption('#st-mode','subjects');await page.fill('#st-search','');
    await page.tap('#st-pins summary');
    await shot(page,info,'pins');
    await page.tap('#st-pin-list button');
    await expect(page.locator('[data-record-id=guide]')).toBeFocused();
    await page.tap(close);
    await expect(page.locator('#st-pin-list button')).toBeFocused();
    await winter(page);await route(page,'subjects');
    await page.selectOption('#st-mode','rooms');
    await page.tap('.st-lookup summary');
    await expect(page.locator('.st-slot:visible')).toHaveCount(10);
    await page.locator('.st-slot:visible').first().tap();
    await expect(page.locator('.ws-workspace .exam')).toHaveAttribute('data-selected','true');
});

test('remember the part of a long file in this tab, restore the font and seek safely offline',async({page},info)=>{
    await page.setViewportSize({width:320,height:568});
    await start(page,'requiem');
    await page.tap('#smart-capture');
    await page.tap('[data-capture=materials]');
    await page.fill('[name=materialTitle]','Структуры данных');
    const book=Array.from({length:1900},(_,i)=>(i+1)+'. Обход графа — упражнения, подсказки, ответы.').join('\n');
    await page.setInputFiles('.aw-doc-input',{name:'Графы.txt',mimeType:'text/plain',buffer:Buffer.from(book)});
    await expect(page.locator('.aw-draft-docs')).toContainText('Графы.txt');
    await saved(page);await page.tap(save);
    const read=page.locator('#academic-workspace .aw-doc-read').filter({hasText:'Графы.txt'});
    await read.tap();
    const range=page.locator('.reader-seek input'),body=page.locator('.reader-text');
    await expect(range).toBeVisible();
    await expect(body).toContainText('1. Обход графа');
    await page.tap('[data-op=add]');
    await range.fill('47');
    await expect(page.locator('.reader-position')).toHaveText(/Документ.*[2-9] из/);
    await expect(range).toBeEnabled();
    await expect.poll(()=>range.inputValue()).toBe('47');
    const firstLine=(await body.textContent()).slice(0,100);
    await shot(page,info,'reading');
    await page.reload();
    await page.tap('#smart-open');
    await page.tap('[data-tab=materials]');await read.tap();
    await expect(body).toContainText(firstLine);
    await expect(body).toHaveCSS('font-size','19px');
    await expect(range).toHaveValue('47');
    expect(await page.evaluate(()=>sessionStorage.getItem('1a:reading:1'))).not.toMatch(/Графы|упражнения/);
    await range.focus();
    await page.keyboard.press('End');
    await expect(body).toContainText('1900. Обход графа');
    await range.focus();await page.keyboard.press('Home');
    await expect(body).toContainText('1. Обход графа');
    await page.tap('.aw-viewer-close');await expect(read).toBeFocused();
    await read.tap();await expect(range).toHaveValue('0');
});

test('hide photo controls and preserve the enlarged board in landscape',async({page},info)=>{
    await start(page);
    await route(page,'tasks');await page.tap('[data-task-action=photos]');
    const photo=page.locator('.ad-photo-grid button').first();
    await photo.tap();await page.tap('[data-op=add]');
    const size=page.locator('[data-op=reset]'),expand=page.locator('.reader [data-op=expand]');
    await expect(size).toHaveText('150%');
    await expand.tap();
    await expect(page.locator('.reader footer')).toBeHidden();
    await page.setViewportSize({width:844,height:390});
    await shot(page,info,'immersive');
    await expect(size).toHaveText('150%');
    await expect(expand).toBeInViewport();
    await expand.tap();
    await expect(size).toBeVisible();
    await expect(size).toHaveText('150%');
    await expand.tap();await page.tap('.aw-viewer-close');
    await expect(photo).toBeFocused();await photo.tap();
    await expect(size).toBeVisible();
    await expect(size).toHaveText('100%');
});

test('decorative canvas rests under nested sheets and remains off with reduced motion',async({page})=>{
    await start(page);
    const particles=page.locator('.atmosphere-canvas');
    await expect(particles).toBeVisible();
    await page.tap('#smart-open');
    await expect(particles).toBeHidden();
    await page.tap('#academic-workspace .aw-doc-read');
    await expect(page.locator('.reader-text')).toContainText('Обход в ширину');
    await page.tap('.aw-viewer-close');
    await expect(particles).toBeHidden();
    await page.tap(close);
    await expect(particles).toBeVisible();
    await page.emulateMedia({reducedMotion:'reduce'});
    await expect(particles).toBeHidden();
    await page.tap('#smart-open');await page.tap(close);
    await expect(particles).toBeHidden();
});

test('a short screen keeps the first class, group switch and next room in reach',async({page},info)=>{
    await page.setViewportSize({width:320,height:568});
    await start(page,'requiem');
    await shot(page,info,'small-day');
    const gap=()=>page.evaluate(()=>Math.round(document.querySelector('.app-nav').getBoundingClientRect().top-document.querySelector('#list .card').getBoundingClientRect().bottom));
    console.log('Short phone clearance',await gap());
    expect(await gap()).toBeGreaterThanOrEqual(0);
    await expect(page.locator('#smart-following-room')).toContainText('403 → 303');
    await page.tap('#seg [data-g="2"]');
    await route(page,'subjects');
    await expect(page.locator('#seg')).toBeHidden();
    await expect(page.locator('#app-title')).toHaveText('Дисциплины');
    await route(page,'schedule');
    await page.setViewportSize({width:390,height:844});
    await expect(page.locator('.group-line #seg [aria-pressed=true]')).toHaveAttribute('data-g','2');
    await page.setViewportSize({width:320,height:568});
    await winter(page);await shot(page,info,'small-winter');
});

test('one tap opens a photo task and installed shortcuts reopen their screens offline',async({page},info)=>{
    await page.setViewportSize({width:320,height:568});
    await start(page,'transcendence');
    const shortcuts=await page.evaluate(async()=> (await (await fetch('./manifest.webmanifest')).json()).shortcuts);
    const root=page.url();
    await page.goto(new URL(shortcuts[0].url,root).href);
    await page.reload();
    await expect(page.locator('#screen-tasks')).toBeVisible();
    await shot(page,info,'small-tasks');
    const pick=page.waitForEvent('filechooser');
    await page.tap('#task-camera');
    await (await pick).setFiles('public/assets/icons/icon-192.png');
    await expect(page.locator('[data-capture=homework]')).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('.aw-photo-count')).toContainText('1 / 4');
    await saved(page);await page.tap(save);
    await expect(page.locator('.aw-form')).toBeHidden();
    await page.tap(close);
    await expect(page.locator('#task-camera')).toBeFocused();
    await expect(page.locator('.ad-list')).toContainText('Задание с фото');
    await page.goto(new URL(shortcuts[1].url,root).href);await page.reload();
    await expect(page.locator('#st-directory .st-course')).toHaveCount(10);
});
