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
            await expect(page.locator('#smart-following')).toContainText('303');
        }
        await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
        await capture('schedule');
        await page.locator('[data-route=tasks]').tap();
        await expect(page.locator('.ad-item')).toContainText('Разобрать обход дерева');
        await page.locator('#screen-tasks').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
        const task=await y('.ad-item');
        console.log(JSON.stringify({width,height,theme,lesson,task,nav}));
        if(!baseline)expect(task).toBeLessThan(nav-120);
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
        await page.locator('#share-btn').tap();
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
        await expect(page.locator('.sw-picker select')).toHaveValue('A');
        await page.locator('.sw-picker [type=submit]').tap();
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
        await expect(page.locator('#bc-file')).toContainText('v6');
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
        await page.locator('.sw-picker [type=submit]').tap();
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
            for(const section of ['theme','filters','soft','widgets','backup']){
                await page.locator('[data-icon='+section+']').tap();
                await checkWidth(page);
            }
            await page.locator('[data-theme-choice=requiem]').tap();
            await expect(page.locator('html')).toHaveAttribute('data-theme','requiem');
            await page.locator('#premium-lite').check();
            await expect(page.locator('html')).toHaveAttribute('data-lite','');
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
    await measure('group',['[data-g="2"]']);
    await expect(page.locator('[data-g="2"]')).toHaveAttribute('aria-pressed','true');
    await measure('lectures',baseline?['[data-k="л"]']:['#schedule-filter','[data-k="л"]']);
    await expect(page.locator('[data-k="л"]')).toHaveAttribute('aria-pressed','true');
    await page.locator('[data-route=tasks]').tap();
    await measure('newTask',[baseline?'.sw-action':'#task-create','.sw-picker [type=submit]']);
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
