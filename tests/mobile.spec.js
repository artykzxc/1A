import {readFile} from 'node:fs/promises';
import {test, expect} from '@playwright/test';

const sizes = [[320,568],[360,740],[390,844],[430,932]];
const themes = ['almighty','requiem','transcendence'];
const baseline = process.env.FLOW_BASELINE === '1';

async function start(page, theme='almighty', seeded=true, time='2026-12-21T13:47:00+06:00') {
    await page.clock.setFixedTime(new Date(time));
    await page.addInitScript(({theme,seeded})=>{
        if (sessionStorage.getItem('ready')) return;
        sessionStorage.setItem('ready','1');
        localStorage.setItem('1a:pi-theme',theme);
        if (!seeded) return;
        const semester='2026-2027-03', createdAt='2026-12-21T07:30:00.000Z';
        const homework=[{
            id:'tree',subject:'A',title:'Разобрать обход дерева',createdAt,updatedAt:createdAt,
            done:false,deleted:false,dueDate:'2026-12-21',
            dueLesson:{subject:'A',date:'2026-12-21',group:1,start:16,end:17,kind:'с'},
            documents:[{name:'tree.txt',size:4,data:'dGVzdA=='}]
        }];
        localStorage.setItem('1a:personal:'+semester, JSON.stringify({semester,version:4,homework,notes:[],materials:[]}));
    },{theme,seeded});
    await page.goto('./');
    await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
    await expect(page.locator('#smart-state')).not.toBeEmpty();
    await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
}

async function checkWidth(page) {
    const overflow = await page.evaluate(()=>[document.documentElement,document.body,
        ...document.querySelectorAll('.app-screen:not([hidden]),dialog[open],dialog[open] .aw-scroll,.app-nav')]
        .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.id||el.tagName));
    expect(overflow).toEqual([]);
}

for(const [width,height] of sizes) for(const theme of themes) {
    test('layout '+width+' '+theme, async({page},info)=>{
        const errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        await page.setViewportSize({width,height});
        await start(page,theme);
        await expect(page.locator('.ad-nearest-link')).toBeVisible();
        // Include the delayed focusCurrent() in 3.0.1. Record document positions independently of scrolling.
        if(baseline)await page.waitForTimeout(900);
        const y=selector=>page.locator(selector).first().evaluate(el=>Math.round(el.getBoundingClientRect().top+scrollY));
        const capture=async name=>{
            if(!baseline) await checkWidth(page);
            await page.screenshot({path:info.outputPath(name+'.png'),animations:'disabled'});
        };
        const lesson=await y('#list .card');
        const nav=await page.locator('.app-nav').evaluate(el=>Math.round(el.getBoundingClientRect().top));
        if(!baseline){
            await page.locator('#screen-schedule').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
            expect(await page.evaluate(()=>scrollY)).toBe(0);
            expect(lesson).toBeLessThan(nav-36);
            const phase1={320:435,360:435,390:470,430:475};
            expect(lesson).toBeLessThanOrEqual(phase1[width]+1);
            await expect(page.locator('#smart-following')).toContainText('303');
        }
        await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
        await capture('schedule');
        await page.locator('[data-route=tasks]').tap();
        await expect(page.locator('.ad-item')).toContainText('Разобрать обход дерева');
        await page.locator('#screen-tasks').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
        const task=await y('.ad-item');
        console.log(JSON.stringify({width,height,theme,lesson,task,nav}));
        if(!baseline)expect(task).toBeLessThanOrEqual(width<=360?216:220);
        await capture('tasks');
        await page.locator('[data-task-action=open]').tap();
        await page.locator('#academic-workspace .aw-add').tap();
        await capture('editor');
        await page.locator('.aw-cancel').tap();
        await page.locator('#academic-workspace .aw-close').tap();
        for(const route of ['subjects','settings']){
            await page.locator('[data-route='+route+']').tap();
            await capture(route);
        }
        expect(errors).toEqual([]);
    });
}

test.describe('Academic Flow',()=>{
    test.skip(baseline,'Only measure the original UI on v3.0.1');
    for(const [width,height] of sizes){
        test('living day touch targets and reading order '+width,async({page})=>{
            await page.setViewportSize({width,height});
            await start(page);
            const targets=async selector=>{
                await checkWidth(page);
                const small=await page.locator(selector).evaluateAll(nodes=>nodes.flatMap(n=>{
                    const {offsetWidth:width,offsetHeight:height}=n;
                    return width<44||height<44
                        ?[[n.id||n.className||n.textContent,width,height]]:[];
                }));
                expect(small).toEqual([]);
            };
            await expect(page.locator('#list .card.is-live')).toBeVisible();
            const firstOnScreen=async selector=>{
                const first=await page.locator(selector).first().boundingBox();
                const nav=await page.locator('.app-nav').boundingBox();
                expect(first.y+first.height).toBeLessThanOrEqual(nav.y+1);
            };
            await firstOnScreen('#list .card');
            await page.tap('#schedule-filter');
            await targets('#filters button,#smart-capture,#schedule-filter,.app-nav button');
            await page.tap('#schedule-filter');
            await page.tap('[data-route=tasks]');
            await expect(page.locator('.ad-lead')).toBeVisible();
            await firstOnScreen('.ad-lead');
            await targets('#task-create,#task-camera,.ad-refine,.ad-toolbar button,.ad-lead .aw-check');
            await page.tap('[data-route=subjects]');
            await firstOnScreen('.st-course');
            await targets('.st-links button,.st-about,.aw-directory-link');
            await page.tap('[data-route=settings]');
            await page.tap('[data-icon=soft]');
            await targets('.utility-details>summary,#sound-studio button:not([hidden]),#sound-studio select,#premium-volume');
            for(const category of ['interface','study']){
                await page.tap('#sound-studio [data-category='+category+']');
                await targets('[data-sound-preview]');
            }
        });
    }
    const editor='#academic-workspace';
    const save=editor+' .aw-form-actions [type=submit]';
    const close=editor+' .aw-close';
    const text=editor+' textarea';
    const route=(page,name)=>page.locator('[data-route='+name+']').tap();

    test('group, calendar, keyboard shortcuts, navigation history and break',async({page},info)=>{
        await start(page);
        await page.locator('[data-g="2"]').tap();
        await expect(page.locator('#list')).toContainText('324');
        await page.locator('[data-d="3"]').tap();
        await expect(page.locator('#smart-panel')).toHaveClass(/is-compact/);
        await expect(page.locator('#smart-following')).toBeHidden();
        await expect(page.locator('#list .n').first()).toHaveText('География');
        await page.screenshot({path:info.outputPath('other-day.png'),animations:'disabled'});
        await page.locator('#dt').tap();
        await expect(page.locator('[data-d="1"]')).toHaveAttribute('aria-pressed','true');
        await page.locator('#app-title').focus();
        await page.keyboard.press('/');
        await expect(page.locator('#search-input')).toBeFocused();
        await page.locator('#search-input').fill('324');
        await expect(page.locator('#list .card')).toHaveCount(1);
        await page.locator('#search-input').fill('');
        await page.locator('[data-k="с"]').tap();
        await expect(page.locator('#list .card.л')).toHaveCount(0);
        await page.locator('[data-k=all]').tap();
        await page.locator('#schedule-filter').tap();
        await page.locator('#app-title').focus();
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#dt')).toContainText('Вторник');
        await page.keyboard.press('t');
        await route(page,'subjects');
        await page.goBack();
        await expect(page.locator('#screen-schedule')).toBeVisible();
        await page.clock.setFixedTime(new Date('2026-12-21T13:52:00+06:00'));
        await expect(page.locator('#smart-state')).toHaveText('Перемена');
        await expect(page.locator('#smart-room')).toContainText('303');
        await page.locator('.day-head .calendar-share').tap();
        await expect(page.locator('.schedule-share-status')).toContainText('готово');
        await page.keyboard.press('Escape');
        await page.reload();
        await expect(page.locator('[data-g="2"]')).toHaveAttribute('aria-pressed','true');
    });

    test('new homework, changed deadline, files, search and completed state',async({page})=>{
        await start(page,'requiem',false);
        await route(page,'tasks');
        await expect(page.locator('.ad-list')).toContainText('Заданий пока нет');
        await page.locator('#task-create').tap();
        await expect(page.locator('.aw-subject')).toHaveValue('A');
        await page.locator(text).fill('Подготовить пример');
        await page.locator('.aw-deadline-day').nth(1).locator('input').check();
        await page.locator('.aw-date select:visible').selectOption({index:1});
        await page.locator('.aw-doc-input').setInputFiles({name:'test.txt',mimeType:'text/plain',buffer:Buffer.from('test')});
        await expect(page.locator('.aw-doc-count')).toHaveText('1 / 3');
        await page.locator('.aw-photo-input').setInputFiles('public/assets/icons/icon-192.png');
        await expect(page.locator('.aw-photo-count')).toHaveText('1 / 4');
        await page.locator(save).tap();
        await expect(page.locator('.aw-linked-deadline')).toContainText('28 декабря');
        await expect(page.locator('.aw-linked-deadline')).toContainText('16:00');
        await page.locator(close).tap();
        await page.locator('[data-task-action=photos]').tap();
        await expect(page.locator('.ad-photo-grid img')).toBeVisible();
        await page.locator('[data-task-action=documents]').tap();
        await expect(page.locator(editor+' .aw-content')).toContainText('test.txt');
        await page.locator(editor+' .aw-content').getByText('Изменить').tap();
        await page.locator(text).fill('Изменённое задание');
        await page.locator(save).tap();
        await expect(page.locator('.aw-form')).toBeHidden();
        await page.locator(close).tap();
        await page.locator('.ad-refine').tap();
        await page.locator('.ad-search').fill('физика');
        await expect(page.locator('.ad-list')).toContainText('Ничего не найдено');
        await page.getByText('Сбросить фильтры',{exact:true}).tap();
        await expect(page.locator('.ad-list')).toContainText('Изменённое задание');
        await page.locator('[data-task-action=toggle]').tap();
        await expect(page.locator('.ad-list')).toContainText('Все задания выполнены');
        await page.locator('[data-status=done]').tap();
        await page.locator('[data-task-action=toggle]').tap();
        await page.locator('[data-status=open]').tap();
        await expect(page.locator('.ad-item')).toHaveCount(1);
    });

    test('draft protection, notes, material, export, offline restart and merge',async({page,context},info)=>{
        await start(page,'transcendence');
        await route(page,'subjects');
        const subject=page.locator('.st-row').filter({has:page.locator('[data-workspace-subject=A]')});
        await subject.getByText('Заметки',{exact:true}).tap();
        await page.locator(editor+' .aw-add').tap();
        await page.locator(text).fill('Сохранить вопрос');
        page.once('dialog',d=>d.dismiss());
        await page.keyboard.press('Escape');
        await expect(page.locator(text)).toHaveValue('Сохранить вопрос');
        await page.locator(save).tap();
        await expect(page.locator(editor+' .aw-content')).toContainText('Сохранить вопрос');
        await page.locator(close).tap();
        await subject.getByText('Материалы',{exact:true}).tap();
        await page.locator(editor+' .aw-add').tap();
        await page.locator('[name=materialTitle]').fill('Деревья');
        await page.locator(text).fill('Конспект');
        await page.locator(save).tap();
        await expect(page.locator(editor+' .aw-content')).toContainText('Конспект');
        await page.locator(close).tap();
        await route(page,'settings');
        await page.locator('[data-icon=backup]').tap();
        const download=page.waitForEvent('download');
        await page.locator('#premium-export').tap();
        const path=info.outputPath('copy.json');
        await (await download).saveAs(path);
        await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
        await context.setOffline(true);
        await page.reload();
        await expect(page.locator('.app-nav')).toHaveCSS('position','fixed');
        await expect(page.locator('#bc-materials')).toHaveText('1');
        await page.locator('[data-icon=backup]').tap();
        await page.locator('#premium-file').setInputFiles(path);
        await expect(page.locator('#bc-file')).toContainText('v7');
        await page.locator('#bc-restore').tap();
        await expect(page.locator('#bc-result')).toContainText('объединены');
        for(const name of ['materials','notes','homework','documents'])
            await expect(page.locator('#bc-'+name)).toHaveText('1');
        await route(page,'tasks');
        await page.locator('[data-task-action=toggle]').tap();
        await expect(page.locator('.ad-list')).toContainText('Все задания выполнены');
        await page.reload();
        await page.locator('[data-status=done]').tap();
        await expect(page.locator('.ad-item')).toContainText('Разобрать обход дерева');
    });

    test('upcoming deadline wins over older tasks, widgets are optional',async({page})=>{
        await start(page);
        await route(page,'settings');
        await page.locator('[data-icon=widgets]').tap();
        await page.locator('input[data-id=quick]').uncheck();
        await route(page,'tasks');
        await expect(page.locator('.sw-quick')).toHaveCount(0);
        await page.locator('#task-create').tap();
        await page.locator(text).fill('Сдать на следующей неделе');
        await page.locator('.aw-deadline-day').nth(1).locator('input').check();
        await page.locator(save).tap();
        await expect(page.locator('.aw-form')).toBeHidden();
        await page.locator(close).tap();
        await page.clock.setFixedTime(new Date('2026-12-21T16:05:00+06:00'));
        await expect(page.locator('.ad-item').first()).toContainText('следующей неделе');
        await page.locator('.ad-refine').tap();
        await page.locator('[data-status=overdue]').tap();
        await expect(page.locator('.ad-item')).toHaveCount(1);
        await expect(page.locator('.ad-item')).toContainText('Разобрать обход дерева');
        await page.locator('[data-status=all]').tap();
        await expect(page.locator('.ad-item')).toHaveCount(2);
    });

    for (const [width,height] of sizes) {
        test('short viewport, long titles and expanded settings '+width,async({page},info)=>{
            await page.setViewportSize({width,height});
            await start(page,'almighty',false,'2026-12-21T18:10:00+06:00');
            await checkWidth(page);
            await page.locator('#smart-open').tap();
            await page.locator(editor+' .aw-add').tap();
            await page.locator(text).fill('Длинный текст '.repeat(80));
            // Resize simulates less space. A real OS keyboard also changes viewport offsets and focus.
            await page.setViewportSize({width,height:300});
            await expect(page.locator(editor)).toHaveClass(/aw-short/);
            await expect(page.locator(save)).toBeInViewport({ratio:1});
            await checkWidth(page);
            await page.screenshot({path:info.outputPath('short.png'),animations:'disabled'});
            await page.locator(save).tap();
            await expect(page.locator('.aw-form')).toBeHidden();
            await page.setViewportSize({width,height});
            await page.locator(close).tap();
            await route(page,'tasks');
            await page.locator('.ad-refine').tap();
            await checkWidth(page);
            await route(page,'settings');
            for(const section of ['theme','soft','widgets','backup']){
                await page.locator('[data-icon='+section+']').tap();
                await checkWidth(page);
            }
            await page.locator('[data-theme-choice=requiem]').tap();
            await expect(page.locator('html')).toHaveAttribute('data-theme','requiem');
            await expect(page.locator('html')).toHaveAttribute('data-fx-quality','cinematic');
            await expect(page.locator('html')).toHaveAttribute('data-compact','');
            await expect(page.locator('html[data-lite]')).toHaveCount(0);
            await expect(page.locator('.app-settings [data-icon=filters]')).toHaveCount(0);
            await page.locator('#theme-btn').tap();
            await expect(page.locator('html')).toHaveAttribute('data-theme','transcendence');
            await page.locator('#sound-btn').tap();
            await expect(page.locator('#sound-btn')).toHaveAttribute('aria-pressed','false');
        });
    }
});

test('tap counts on the same assignment and directory',async({page})=>{
    await start(page);
    await expect(page.locator('.ad-nearest-link')).toBeVisible();
    const counts={};
    async function measure(name,selectors){
        let taps=0;
        for(const selector of selectors){
            await page.locator(selector).first().tap();
            taps++;
        }
        counts[name]=taps;
    }
    if(!baseline){
        await measure('fromLive',['#smart-capture']);
        await expect(page.locator('#aw-editor textarea')).toBeFocused();
        await page.locator('#academic-workspace .aw-close').tap();
    }
    await measure('group',['[data-g="2"]']);
    await expect(page.locator('[data-g="2"]')).toHaveAttribute('aria-pressed','true');
    await measure('lectures',baseline?['[data-k="л"]']:['#schedule-filter','[data-k="л"]']);
    await expect(page.locator('[data-k="л"]')).toHaveAttribute('aria-pressed','true');
    await page.locator('[data-route=tasks]').tap();
    await measure('newTask',baseline?['.sw-action','.sw-picker [type=submit]']:['#task-create']);
    await expect(page.locator('.aw-form')).toBeVisible();
    await page.locator('.aw-cancel').tap();
    await page.locator('#academic-workspace .aw-close').tap();
    await measure('complete',['[data-task-action=toggle]']);
    await expect(page.locator('.ad-item')).toHaveCount(0);
    await page.locator('[data-route=subjects]').tap();
    for(const [tab,index] of [['notes',1],['materials',2]]){
        await measure(tab,baseline?['.aw-directory-link','[data-tab='+tab+']']:['.st-links button:nth-child('+index+')']);
        await expect(page.locator('[data-tab='+tab+']')).toHaveAttribute('aria-pressed','true');
        await page.locator('#academic-workspace .aw-close').tap();
    }
    console.log('Measured tap sequences',counts);
});

test.describe('Context and Capture',()=>{
    test.skip(baseline,'Phase 2 scenarios');
    const save='.aw-form-actions [type=submit]',text='#aw-editor textarea',close='#academic-workspace .aw-close';
    const stored=page=>expect(page.locator('.aw-draft-status')).toHaveAttribute('data-state','saved');
    const shoot=async(page,info,name)=>{
        await checkWidth(page);
        await page.screenshot({path:info.outputPath(name+'.png'),animations:'disabled'});
    };
    const changeTime=(page,time)=>page.clock.setFixedTime(new Date('2026-12-'+time+'+06:00'));
    const restore=async page=>{
        await page.locator('.aw-recovery summary').tap();
        await page.locator('.aw-recovery button').first().tap();
        await expect(page.locator(text)).toBeVisible();
    };
    test('live vs viewed day, room transfer, same room, window, midnight and weekend',async({page},info)=>{
        await page.setViewportSize({width:320,height:568});
        await start(page,'requiem',false);
        await page.locator('[data-d="3"]').tap();
        await expect(page.locator('#smart-name')).toContainText('Алгоритмы');
        await expect(page.locator('#list .card').first()).toContainText('География');
        await page.locator('[data-d="1"]').tap();
        await changeTime(page,'21T13:50:00');
        await expect(page.locator('#smart-kind')).toHaveText('Смена аудитории');
        await expect(page.locator('#smart-room')).toHaveText('403 → 303');
        await shoot(page,info,'transfer');
        await changeTime(page,'23T15:10:00');
        await expect(page.locator('#smart-state')).toHaveText('Свободное окно');
        await expect(page.locator('#smart-time')).toHaveText('00:50:00');
        await expect(page.locator('#list .gap')).toContainText('1 ч 10 мин');
        await shoot(page,info,'window');
        await page.locator('[data-route=tasks]').tap();
        await expect(page.locator('.sw-window')).toContainText('50 мин');
        await page.locator('[data-route=schedule]').tap();
        await changeTime(page,'24T15:53:00');
        await expect(page.locator('#smart-kind')).toHaveText('Продолжение');
        await expect(page.locator('#smart-room')).toHaveText('ауд. 405');
        await changeTime(page,'26T23:59:59');
        await expect(page.locator('#smart-state')).toHaveText('День завершён');
        await changeTime(page,'27T00:00:00');
        await expect(page.locator('#smart-state')).toHaveText('Выходной');
        await expect(page.locator('#smart-sub')).toContainText('28 дек');
        await changeTime(page,'28T00:00:00');
        await expect(page.locator('#smart-state')).toHaveText('До занятий');
        await expect(page.locator('#dt')).toContainText('28 дек');
    });

    test('offline recovery of changed assignment, attachments and independent references',async({page,context},info)=>{
        await start(page,'almighty',false,'2026-12-21T14:16:00+06:00');
        await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
        await context.setOffline(true);
        await page.locator('#smart-capture').tap();
        await expect(page.locator(text)).toBeFocused();
        await expect(page.locator('.aw-subject')).toHaveValue('A');
        await page.locator(text).fill('Выучить сортировки');
        await page.locator('.aw-deadline-day').nth(1).locator('input').check();
        await page.locator('.aw-date select:visible').selectOption({index:1});
        await page.locator('.aw-photo-input').setInputFiles('public/assets/icons/icon-192.png');
        await expect(page.locator('.aw-photo-count')).toHaveText('1 / 4');
        await page.locator('.aw-doc-input').setInputFiles({name:'offline.txt',mimeType:'text/plain',buffer:Buffer.from('test')});
        await expect(page.locator('.aw-doc-count')).toHaveText('1 / 3');
        await stored(page);
        await page.reload();
        await expect(page.locator('.aw-recovery')).toBeVisible();
        await page.locator('[data-g="2"]').tap();
        await restore(page);
        await expect(page.locator(text)).toHaveValue('Выучить сортировки');
        await expect(page.locator('.aw-photo-count')).toHaveText('1 / 4');
        await expect(page.locator('.aw-draft-docs')).toContainText('offline.txt');
        await expect(page.locator('[name=due]')).toHaveValue('saved-lesson');
        await shoot(page,info,'resumed');
        await page.locator(save).tap();
        await expect(page.locator('.aw-source')).toContainText('14:00–14:50');
        await expect(page.locator('.aw-linked-deadline')).toContainText('16:00–17:50');
        await expect(page.locator('.aw-linked-deadline')).toContainText('28 декабря');
        await shoot(page,info,'saved');
        await page.locator(close).tap();
        await page.reload();
        await expect(page.locator('.aw-recovery')).toBeHidden();
        expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toMatch(/offline\.txt|data:image\/jpeg/);
        await page.locator('[data-route=settings]').tap();
        await page.locator('[data-icon=backup]').tap();
        const download=page.waitForEvent('download');
        await page.locator('#premium-export').tap();
        const path=info.outputPath('backup.json');
        await (await download).saveAs(path);
        const copy=JSON.parse(await readFile(path,'utf8'));
        expect(copy.version).toBe(7);
        const record=copy.personal.homework[0];
        expect(record.sourceLesson).toMatchObject({date:'2026-12-21',group:1,start:14,end:14});
        expect(record.dueLesson).toMatchObject({date:'2026-12-28',group:1,start:16,end:17});
        expect(record.documents).toHaveLength(1);
        expect(record.photos).toHaveLength(1);
        await page.locator('#premium-file').setInputFiles(path);
        await expect(page.locator('#bc-file')).toContainText('v7');
        await page.locator('#bc-restore').tap();
        await expect(page.locator('#bc-result')).toContainText('объединены');
        await expect(page.locator('#bc-homework')).toHaveText('1');
    });

    test('break suggestions, note and material, changing subject clears provenance',async({page},info)=>{
        await start(page,'transcendence',false,'2026-12-21T14:55:00+06:00');
        await page.locator('#smart-capture').tap();
        await expect(page.locator('.aw-origin')).toHaveCount(2);
        await expect(page.locator('.aw-origin').first()).toContainText('Алгоритмы');
        await page.locator('.aw-origin').last().tap();
        await expect(page.locator('.aw-subject')).toHaveValue('G');
        await page.locator('[data-capture=notes]').tap();
        await page.locator(text).fill('Обсудить карту');
        await stored(page);
        await shoot(page,info,'choice');
        await page.locator(save).tap();
        await expect(page.locator('.aw-source')).toContainText('15:00–15:50');
        await page.locator(close).tap();
        await page.locator('#smart-capture').tap();
        await page.locator('[data-capture=materials]').tap();
        await page.locator('[name=materialTitle]').fill('Лекция');
        await page.locator(text).fill('Конспект');
        await stored(page);
        page.once('dialog',d=>d.accept());
        await page.locator(close).tap();
        await restore(page);
        await expect(page.locator('[name=materialTitle]')).toHaveValue('Лекция');
        await page.locator(save).tap();
        await expect(page.locator('.aw-source')).toContainText('14:00–14:50');
        await page.locator(close).tap();
        await page.locator('#smart-capture').tap();
        await page.locator('.aw-subject').selectOption('IB');
        await expect(page.locator('.aw-origin[aria-pressed=true]')).toHaveCount(0);
        await page.locator(text).fill('Другой предмет');
        await page.locator(save).tap();
        await expect(page.locator('.aw-form')).toBeHidden();
        await expect(page.locator('.aw-source')).toHaveCount(0);
    });

    test('explicit deletion and failed draft transactions',async({page})=>{
        await start(page,'almighty',false);
        await page.locator('#smart-capture').tap();
        await page.locator(text).fill('Первый вариант');
        await stored(page);
        await page.evaluate(()=>{
            const put=IDBObjectStore.prototype.put;
            IDBObjectStore.prototype.put=function(...args){
                const request=put.apply(this,args);
                if(this.name==='drafts')this.transaction.abort();
                return request;
            };
        });
        await page.locator(text).fill('Второй вариант');
        await expect(page.locator('.aw-draft-status')).toHaveAttribute('data-state','error');
        page.once('dialog',d=>d.accept());
        await page.locator(close).tap();
        await page.reload();
        await restore(page);
        await expect(page.locator(text)).toHaveValue('Первый вариант');
        page.once('dialog',d=>d.accept());
        await page.locator('.aw-cancel').tap();
        await expect(page.locator('.aw-form')).toBeHidden();
        await page.reload();
        await expect(page.locator('#smart-capture')).toBeEnabled();
        await expect(page.locator('.aw-recovery')).toBeHidden();
    });

    test('old cancellation in a backup cannot change the central schedule or saved deadline',async({page})=>{
        await start(page);
        await page.locator('[data-route=settings]').tap();
        await page.locator('[data-icon=backup]').tap();
        const backup={version:6,settings:{},notes:{'2026-12-21|1-1-16-A':{status:'cancelled'}},attendance:{},
            personal:{semester:'2026-2027-03',version:4,homework:[],notes:[],materials:[]}};
        await page.locator('#premium-file').setInputFiles({name:'old.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
        await expect(page.locator('#bc-warning')).toContainText('не меняют расписание');
        await page.locator('#bc-restore').tap();
        await expect(page.locator('#bc-result')).toContainText('объединены');
        await page.locator('[data-route=schedule]').tap();
        await changeTime(page,'21T16:15:00');
        await expect(page.locator('#smart-state')).toHaveText('Сейчас');
        await expect(page.locator('#smart-time')).toHaveText('00:35:00');
        await expect(page.locator('.card.is-cancelled')).toHaveCount(0);
        await expect(page.locator('.card.is-live')).toContainText('Алгоритмы');
        await page.locator('.card.is-live').tap();
        await expect(page.locator('.aw-linked-deadline')).toContainText('21 декабря');
        await page.locator('#academic-workspace .aw-content').getByText('Изменить').tap();
        await expect(page.locator('[name=due]')).toHaveValue('saved-lesson');
        await page.locator(text).fill('Оставить срок');
        await page.locator(save).tap();
        await expect(page.locator('.aw-linked-deadline')).toContainText('16:00');
    });
    test('a failed personal write keeps the draft until a confirmed retry',async({page})=>{
        await start(page,'almighty',false);
        await page.locator('#smart-capture').tap();
        await page.locator(text).fill('Вложение');
        await page.locator('.aw-doc-input').setInputFiles({name:'note.txt',mimeType:'text/plain',buffer:Buffer.from('data')});
        await expect(page.locator('.aw-doc-count')).toHaveText('1 / 3');
        await stored(page);
        await page.evaluate(()=>{
            const put=IDBObjectStore.prototype.put;
            IDBObjectStore.prototype.put=function(...args){
                const request=put.apply(this,args);
                if(this.name==='records')this.transaction.abort();
                return request;
            };
        });
        await page.locator(save).tap();
        await expect(page.locator('#academic-workspace .aw-message')).toContainText('Не удалось сохранить');
        await expect(page.locator(text)).toHaveValue('Вложение');
        await page.reload();
        await restore(page);
        await expect(page.locator('.aw-draft-docs')).toContainText('note.txt');
        await page.locator(save).tap();
        await expect(page.locator('#academic-workspace .aw-content')).toContainText('Вложение');
        await page.locator(close).tap();
        await expect(page.locator('.aw-recovery')).toBeHidden();
    });

    test('recovery updates the original record, does not duplicate it',async({page})=>{
        await start(page);
        await page.locator('[data-route=tasks]').tap();
        await page.locator('[data-task-action=open]').tap();
        await page.locator('#academic-workspace .aw-content').getByText('Изменить').tap();
        await page.locator(text).fill('Исправленный вариант');
        await stored(page);
        await page.reload();
        await restore(page);
        await expect(page.locator(text)).toHaveValue('Исправленный вариант');
        await page.locator(save).tap();
        await expect(page.locator('.aw-form')).toBeHidden();
        await expect(page.locator('.aw-source')).toHaveCount(0);
        await page.locator(close).tap();
        await expect(page.locator('.ad-item')).toHaveCount(1);
        await expect(page.locator('.ad-item')).toContainText('Исправленный вариант');
    });
});
