import {test,expect} from '@playwright/test';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
const baseline=process.env.EXPERIENCE_BASELINE==='1';
const viewport=[[320,568,'requiem'],[360,740,'transcendence'],[390,844,'almighty'],[430,932,'requiem']];
const at=(page,time)=>page.clock.setFixedTime(new Date('2026-12-'+time+'+06:00'));
const route=(page,screen)=>page.locator('[data-route='+screen+']').tap();
const editor='#aw-editor textarea',save='.aw-form-actions [type=submit]',close='#academic-workspace .aw-close';
async function start(page,theme='almighty',time='21T13:47:00',url='./'){
    await at(page,time);
    await page.addInitScript(theme=>{
        if(sessionStorage.seed)return;
        sessionStorage.seed='yes';
        localStorage.setItem('1a:pi-theme',theme);
        const semester='2026-2027-03',stamp='2026-12-14T10:02:00.000Z';
        const row=(id,subject='A')=>({id,subject,createdAt:stamp,updatedAt:stamp,deleted:false});
        const lesson=(date,start,end,kind='с')=>({date:'2026-12-'+date,start,end,kind,group:1,subject:'A'});
        const sourceLesson=lesson(14,16,16);
        // Two synthetic board photos. Fine lines and small captions help assess reading at 1× and 2×.
        function board(second){
            const canvas=document.createElement('canvas');
            canvas.width=1320;canvas.height=900;
            const ctx=canvas.getContext('2d');
            ctx.fillStyle=second?'#222f49':'#14383a';ctx.fillRect(0,0,1320,900);
            ctx.fillStyle='#ffffff24';
            for(let x=20;x<1320;x+=30)for(let y=20;y<900;y+=30)ctx.fillRect(x,y,2,2);
            ctx.fillStyle='#fff8dc';ctx.font='bold 50px sans-serif';ctx.fillText(second?'02    Обход в глубину':'01    Обход в ширину',65,91);
            ctx.lineWidth=5;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='46px sans-serif';
            const points=[[660,202],[369,407],[950,407],[190,611],[515,611],[820,611],[1142,611]];
            for(let i=1;i<points.length;i++){
                ctx.strokeStyle='#b0d2d6';ctx.beginPath();ctx.moveTo(...points[Math.floor((i-1)/2)]);ctx.lineTo(...points[i]);ctx.stroke();
            }
            points.forEach(([x,y],i)=>{
                ctx.strokeStyle=i<3?'#ffdf82':'#c8f5ff';ctx.fillStyle=second?'#273957':'#144342';
                ctx.beginPath();ctx.arc(x,y,60,0,2*Math.PI);ctx.fill();ctx.stroke();
                ctx.fillStyle=ctx.strokeStyle;ctx.fillText('ABCDEFG'[i],x,y+1);
            });
            ctx.fillStyle='#fff8dc';ctx.font='42px monospace';
            ctx.fillText(second?'A → B → D → E → C → F → G':'A → B → C → D → E → F → G',660,773);
            ctx.font='27px sans-serif';ctx.fillStyle='#b0d2d6';ctx.fillText(second?'DFS   /   стек':'BFS   /   очередь',660,845);
            return {name:second?'Обход в глубину.jpg':'Обход в ширину.jpg',data:canvas.toDataURL('image/jpeg',.8)};
        }
        const photos=[board(false),board(true)];
        const text='Обход в ширину\n\n1. Положить корень в очередь.\n2. Извлечь вершину и отметить её.\n3. Добавить соседей.\n\n<em>O(V + E)</em>\n\nПроверить случай, когда в графе есть цикл.';
        const bytes=new TextEncoder().encode(text);
        const documents=[{name:'Практикум.txt',size:bytes.length,data:btoa(String.fromCharCode(...bytes))}];
        const guide={id:'guide',semester,type:'materials'};
        const personal={semester,version:5,homework:[
            {...row('tree'),title:'Реализовать обход графа в ширину',done:false,sourceLesson,dueDate:'2026-12-21',dueLesson:lesson(21,16,17),photos,documents,links:[guide]},
            {...row('infosec','IB'),title:'Разобрать модель угроз',done:false,dueDate:'2026-12-22'},
            {...row('report','SO'),title:'Подготовить вопросы к опросу',done:false,dueDate:null},
            {...row('passed','A'),title:'Решить задачу о деревьях',done:true,dueDate:null}
        ],notes:[{...row('chapter'),sourceLesson,body:'Сравнение BFS и DFS',photos,documents,links:[guide]}],
        materials:[{...row('guide'),title:'Алгоритмы на графах',body:'Таблица сложности и примеры обхода.',url:'',documents}]};
        localStorage.setItem('1a:personal:'+semester,JSON.stringify(personal));
    },theme);
    await page.goto(url);
    await expect(page.locator('#smart-capture')).toBeEnabled();
    await expect(page.locator('.ad-nearest-link')).toBeVisible();
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await page.context().setOffline(true);
}
async function shot(page,info,name){
    await page.waitForTimeout(280);
    const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.app-screen:not([hidden]),dialog[open],dialog[open] .aw-scroll,.app-nav')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className||el.id));
    expect(overflow).toEqual([]);
    await page.screenshot({path:info.outputPath(name+'.png'),animations:'disabled'});
}
for(const [width,height,theme] of viewport){
    test('daily walk '+width+' '+theme,async({page},info)=>{
        const errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        await page.setViewportSize({width,height});
        await start(page,theme);
        await shot(page,info,'day-'+width);
        const beforeNav=selector=>page.locator(selector).evaluateAll(rows=>{
            const nav=document.querySelector('.app-nav').getBoundingClientRect().top;
            return {top:Math.round(rows[0].getBoundingClientRect().top),
                full:rows.filter(row=>row.getBoundingClientRect().bottom<=nav).length,
                height:Math.round(rows[0].getBoundingClientRect().height)};
        });
        const schedule=await beforeNav('#list .card');
        await page.tap('#smart-capture');
        await page.fill(editor,'Проверить обход графа с циклом');
        await expect(page.locator('.aw-draft-status')).toHaveAttribute('data-state','saved');
        await shot(page,info,'capture-'+width);
        page.once('dialog',d=>d.accept());
        await page.tap('.aw-cancel');await page.tap(close);
        await at(page,'21T13:53:00');
        await expect(page.locator('#smart-state')).toHaveText('Перемена');
        await shot(page,info,'break-'+width);
        await route(page,'tasks');
        await shot(page,info,'tasks-'+width);
        const tasks=await beforeNav('.ad-item');
        console.log('Experience '+JSON.stringify({baseline,width,theme,schedule,tasks}));
        await page.tap('[data-task-action=photos]');
        await expect(page.locator('.ad-photo-grid img').first()).toHaveJSProperty('naturalWidth',1320);
        await shot(page,info,'photos-'+width);
        await page.locator('[data-task-action=open]').first().tap();
        await page.locator('#academic-workspace .aw-item[data-record-id=tree] .aw-photo-preview').first().tap();
        await expect(page.locator('.aw-viewer-image')).toHaveJSProperty('naturalWidth',1320);
        await shot(page,info,'reader-'+width);
        await page.tap('.aw-viewer-close');await page.tap(close);
        await route(page,'subjects');await shot(page,info,'subjects-'+width);
        await route(page,'settings');await shot(page,info,'settings-'+width);
        expect(errors).toEqual([]);
    });
}

test.describe('Offline reading',()=>{
    test.skip(baseline);
    test('one gallery across a task, lesson and editor, with pan, swipe, pinch, rotation and return',async({page,context},info)=>{
        await start(page);
        await route(page,'tasks');
        await page.tap('[data-task-action=photos]');
        const origin=page.locator('.ad-photo-grid button').first();
        await origin.tap();
        const reader=page.locator('.reader'),stage=reader.locator('.reader-stage');
        const button=op=>reader.locator('[data-op='+op+']');
        await expect(reader.locator('img')).toHaveJSProperty('naturalWidth',1320);
        await expect(reader.locator('h2')).toHaveText('Обход в ширину.jpg');
        const center=async()=>{
            const {x,y,width,height}=await stage.boundingBox();
            return {x:x+width/2,y:y+height/2};
        };
        await page.waitForTimeout(300);
        const {x,y}=await center();
        const tap=()=>page.touchscreen.tap(x,y);
        await tap();await tap();
        await expect(button('reset')).toHaveText('250%');
        await shot(page,info,'zoom');
        const cdp=await context.newCDPSession(page);
        const touch=(type,points=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([dx,dy],id)=>({id,x:x+dx,y:y+dy}))});
        async function swipe(){
            await touch('touchStart',[[65,0]]);
            await touch('touchMove',[[-60,-5]]);
            await touch('touchEnd');
        }
        await swipe(); // pan, not advance
        await expect(reader.locator('h2')).toHaveText('Обход в ширину.jpg');
        expect(await reader.locator('img').evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).m41)).toBeLessThan(-50);
        await button('reset').click();
        await expect(button('reset')).toHaveText('100%');
        await swipe();
        await expect(reader.locator('h2')).toHaveText('Обход в глубину.jpg');
        await expect(button('rotate')).toBeEnabled();
        await expect(button('next')).toBeDisabled();
        await touch('touchStart',[[-25,0],[25,0]]);
        await touch('touchMove',[[-75,0],[75,0]]);
        await touch('touchEnd');
        await expect(button('reset')).toHaveText('300%');
        await button('rotate').click();
        await expect(button('reset')).toHaveText('100%');
        await expect(reader.locator('img')).toHaveCSS('transform','matrix(0, 1, -1, 0, 0, 0)');
        await shot(page,info,'rotate');
        await page.setViewportSize({width:844,height:390});
        await shot(page,info,'landscape');
        await page.keyboard.press('ArrowLeft');
        await expect(reader.locator('h2')).toHaveText('Обход в ширину.jpg');
        await expect(button('add')).toBeEnabled();
        await page.keyboard.press('+');
        await expect(button('reset')).toHaveText('150%');
        await page.keyboard.press('Escape');
        await expect(origin).toBeFocused();
        await page.setViewportSize({width:390,height:844});
        await page.locator('[data-task-action=open]').first().tap();
        const source=page.locator('.aw-item .cw-source').first();
        await source.tap();
        await page.locator('.cw-body .aw-photo-preview').last().tap();
        await expect(reader.locator('h2')).toHaveText('Обход в глубину.jpg');
        await button('close').tap();
        await expect(page.locator('.cw-body .aw-photo-preview').last()).toBeFocused();
        await page.tap('.cw-close');
        await page.locator('.aw-item').filter({hasText:'Реализовать'}).getByText('Изменить').tap();
        await page.locator('.aw-draft-photos .aw-photo-preview').first().tap();
        await expect(reader.locator('img')).toHaveJSProperty('naturalWidth',1320);
        await button('close').tap();
        await expect(page.locator(editor)).toHaveValue('Реализовать обход графа в ширину');
    });

    test('plain text remains inert, adjustable and downloadable offline',async({page},info)=>{
        await start(page,'requiem');
        await page.tap('#smart-open');
        const doc=page.locator('.aw-content .aw-doc-read').first();
        await doc.tap();
        const preview=page.locator('.reader-text');
        await expect(preview).toContainText('<em>O(V + E)</em>');
        await expect(preview.locator('em')).toHaveCount(0);
        await page.tap('[data-op=add]');
        await expect(preview).toHaveCSS('font-size','19px');
        await shot(page,info,'text');
        const download=page.waitForEvent('download');
        await page.tap('[data-op=download]');
        const item=await download;
        expect(item.suggestedFilename()).toBe('Практикум.txt');
        expect(await readFile(await item.path(),'utf8')).toBe(await preview.textContent());
        await page.tap('.aw-viewer-close');
        await expect(doc).toBeFocused();
    });
});

test.describe('Day and tasks',()=>{
    test.skip(baseline);
    test('the next row opens that block, even across a change of subject and room',async({page},info)=>{
        await start(page,'transcendence','21T14:39:00');
        const next=page.locator('#smart-following');
        await expect(next).toContainText('География');
        await next.tap();
        await expect(page.locator('#aw-title')).toHaveText('География');
        await expect(page.locator('.cw-lesson')).toContainText('15:00');
        await page.tap(close);
        await expect(next).toBeFocused();
        await page.tap('[data-d="3"]');
        await expect(next).toBeHidden();
        await shot(page,info,'viewed');
        await page.tap('[data-d="1"]');
        const bar=page.locator('#smart-track');
        await expect(bar).toHaveAttribute('aria-valuenow','78');
        await expect(page.locator('#smart-progress')).toHaveAttribute('stroke-dashoffset','22.00');
        await at(page,'21T14:50:00');
        await expect(bar).toBeHidden();
        await expect(next).toBeHidden();
        await expect(page.locator('#smart-state')).toHaveText('Перемена');
        await at(page,'21T18:56:00');
        await expect(page.locator('#smart-state')).toHaveText('День завершён');
        await shot(page,info,'finished');
    });

    const first='[data-task-id=tree] [data-task-action=toggle]';
    const undo='.task-receipt .receipt-undo';
    test('show a receipt only after completion. Undo offline, reload and abort a write',async({page},info)=>{
        await page.addInitScript(()=>{
            const open=IDBObjectStore.prototype.put;
            const transaction=IDBDatabase.prototype.transaction,writes=new WeakSet();
            // Listen before the app registers oncomplete. A listener added later
            // can run after microtasks queued by that same completion event.
            IDBDatabase.prototype.transaction=function(...args){
                const tx=transaction.apply(this,args);
                tx.addEventListener('complete',()=>{if(writes.has(tx))window.receipts.push('commit');});
                return tx;
            };
            window.receipts=[];
            IDBObjectStore.prototype.put=function(row,...args){
                const r=open.call(this,row,...args);
                if(this.name==='records'&&row.id==='tree'){
                    window.receipts.push('put');
                    writes.add(this.transaction);
                    if(window.breakWrite)this.transaction.abort();
                }
                return r;
            };
        });
        await start(page);await route(page,'tasks');
        await page.evaluate(()=>{
            window.receipts=[];
            new MutationObserver(()=>{
                if(!document.querySelector('.task-receipt').hidden)window.receipts.push('receipt');
            }).observe(document.querySelector('.task-receipt'),{attributes:true,attributeFilter:['hidden']});
        });
        await page.tap(first);
        await expect(page.locator(undo)).toBeVisible();
        expect(await page.evaluate(()=>window.receipts.slice(0,3))).toEqual(['put','commit','receipt']);
        await expect(page.locator(first)).toHaveCount(0);
        await shot(page,info,'undo');
        await page.tap(undo);
        await expect(page.locator(first)).toHaveAttribute('aria-pressed','false');
        await page.reload();
        await expect(page.locator(first)).toBeEnabled();
        await page.evaluate(()=>window.breakWrite=true);
        await page.tap(first);
        await expect(page.locator('.task-receipt[data-error=true]')).toBeVisible();
        await expect(page.locator(undo)).toBeHidden();
        await expect(page.locator(first)).toHaveAttribute('aria-pressed','false');
    });
    test('undo declines a stale task revision in another tab',async({page,context})=>{
        await start(page);
        const second=await context.newPage();
        await second.goto('./#tasks');
        await expect(second.locator(first)).toBeEnabled();
        await route(page,'tasks');
        await page.tap(first);
        await expect(page.locator(undo)).toBeVisible();
        await second.tap('[data-status=done]');
        const task=second.locator('[data-task-id=tree]');
        await task.locator('[data-task-action=open]').tap();
        await second.locator('[data-record-id=tree]').getByText('Изменить').tap();
        await second.fill(editor,'Уточнение из другой вкладки');
        await second.tap(save);
        await expect(second.locator(editor)).toBeHidden();
        await page.tap(undo);
        await expect(page.locator('.task-receipt')).toContainText('Не удалось отменить');
        await page.tap('[data-status=done]');
        await expect(page.locator('[data-task-id=tree]')).toContainText('Уточнение из другой вкладки');
        await expect(page.locator(first)).toHaveAttribute('aria-pressed','true');
    });
});

test.describe('Directory and preferences',()=>{
    test.skip(baseline);
    test('narrow to courses with records and jump straight to notes',async({page},info)=>{
        await page.setViewportSize({width:320,height:568});
        await start(page,'requiem');
        await route(page,'subjects');
        const filter=page.locator('#st-personal'),list=page.locator('#st-directory');
        await expect(filter).toHaveText('С записями · 3');
        await filter.tap();
        await expect(list.locator('.st-course')).toHaveCount(3);
        const course=list.locator('.st-course').filter({has:page.locator('[data-workspace-subject=A]')});
        await expect(course.locator('.st-count')).toHaveText(['1','1','1']);
        await shot(page,info,'personal');
        await course.locator('.st-about').tap();
        await expect(course.locator('.st-academic-body')).toContainText('Аудитории');
        await page.fill('#st-search','Алгор');
        await expect(list.locator('.st-course')).toHaveCount(1);
        await expect(course.locator('.st-about')).toHaveAttribute('aria-expanded','true');
        await course.locator('.st-links button').first().tap();
        await expect(page.locator('#academic-workspace .aw-content')).toContainText('Сравнение BFS');
        await page.tap(close);
        await page.fill('#st-search','');
        await page.selectOption('#st-mode','teachers');
        await expect(filter).toBeHidden();
        await expect(list.locator('.st-row').first()).toBeVisible();
        await page.selectOption('#st-mode','subjects');
        await expect(filter).toHaveAttribute('aria-pressed','true');
        await filter.tap();
        await expect(list.locator('.st-course')).toHaveCount(10);
        await page.evaluate(()=>scrollTo(0,1000));
        await route(page,'subjects');
        await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);
    });
    test('current choices remain visible on folded settings',async({page})=>{
        await start(page);
        await route(page,'settings');
        const summary=key=>page.locator('[data-icon='+key+']');
        await expect(summary('theme')).toContainText('Eclipse · Стандарт');
        await expect(summary('backup')).toContainText('из 24 МБ');
        await summary('theme').tap();
        await page.tap('[data-theme-choice=requiem]');
        await page.tap('[data-accent=indigo]');
        await summary('theme').tap();
        await expect(summary('theme')).toContainText('Requiem · Индиго');
        await summary('widgets').tap();
        await page.locator('#widget-settings-host input').first().uncheck();
        await expect(summary('widgets')).toContainText('Включено 1 из 3');
        await page.tap('.sw-reset');
        await expect(summary('widgets')).toContainText('Включено 2 из 3');
        await page.tap('#theme-btn');
        await expect(summary('theme')).toContainText('Transcendence');
    });
});

test.describe('Writing and returning',()=>{
    test.skip(baseline);
    test('expand an existing task, keep selection, attachments and deadline, save above a small keyboard',async({page},info)=>{
        await page.setViewportSize({width:320,height:568});
        await start(page,'transcendence');await route(page,'tasks');
        const docs=page.locator('[data-task-action=documents]');
        await docs.tap();
        const row=page.locator('[data-record-id=tree]');
        await expect(row.locator('.aw-doc-read')).toBeFocused();
        await expect(row.locator('.aw-doc-read')).toBeInViewport();
        await row.getByText('Изменить').tap();
        const textarea=page.locator(editor);
        await expect(page.locator('.aw-jump-due')).toContainText('16:00');
        const previous=await page.inputValue('[name=due]');
        await textarea.evaluate(el=>el.setSelectionRange(2,7));
        await page.tap('.aw-expand');
        await expect(textarea).toBeFocused();
        expect(await textarea.evaluate(el=>[el.selectionStart,el.selectionEnd])).toEqual([2,7]);
        await expect(page.locator('.aw-tools')).toBeHidden();
        await page.tap('.aw-jump-due');
        await expect(page.locator('.aw-date input:checked')).toBeFocused();
        await expect(page.locator('.aw-date input:checked')).toBeInViewport();
        await page.tap('.aw-expand');
        await page.setViewportSize({width:320,height:300});
        await textarea.fill('Проверить обходы BFS и DFS');
        await expect(page.locator('.aw-draft-status')).toHaveAttribute('data-state','saved');
        await expect(page.locator(save)).toBeInViewport({ratio:1});
        await expect(textarea).toBeInViewport({ratio:.95});
        await shot(page,info,'small-write');
        await page.keyboard.press('Escape');
        await expect(page.locator('.aw-tools')).toBeVisible();
        expect(await page.inputValue('[name=due]')).toBe(previous);
        await expect(page.locator('.aw-draft-photos button.aw-photo-preview')).toHaveCount(2);
        await page.setViewportSize({width:320,height:568});
        await page.tap('.aw-expand');
        await page.keyboard.press('Control+Enter');
        await expect(row).toBeFocused();
        await expect(row).toContainText('Проверить обходы');
        await expect(row).toContainText('16:00');
        await expect(row.locator('.aw-photo-preview')).toHaveCount(2);
        await expect(row.locator('.cw-link')).toHaveCount(1);
        await page.tap(close);
        await expect(docs).toBeFocused();
        const links=page.locator('[data-task-action=links]');
        await links.tap();
        await expect(row.locator('.cw-card')).toBeFocused();
        await page.tap(close);
        await expect(links).toBeFocused();
    });
    test('read a long saved note, recover the same editor and never trade text for markup',async({page},info)=>{
        await start(page);
        await page.tap('#smart-capture');await page.tap('[data-capture=notes]');
        const message=['Обходы графа', '', 'BFS · поиск в ширину', 'Добавляем вершину в очередь, отмечаем её и идём к соседям.','','DFS · поиск в глубину', 'Идём дальше по одной ветви, пока есть непосещённые вершины. Затем возвращаемся.', '', 'К практике', 'Проверить несвязный граф, цикл и петлю.','','В обоих случаях сложность O(V + E).'].join('\n');
        await page.tap('.aw-expand');
        await page.fill(editor,message);
        await expect(page.locator('.aw-draft-status')).toHaveAttribute('data-state','saved');
        await shot(page,info,'write');
        await page.reload();
        await page.tap('.aw-recovery summary');
        await page.locator('.aw-recovery button').first().tap();
        await expect(page.locator(editor)).toHaveValue(message);
        await expect(page.locator('.aw-expand')).toHaveAttribute('aria-expanded','false');
        await page.tap(save);
        const read=page.locator('.aw-read-more').first();
        await read.tap();
        expect(await page.locator('.reader-text').textContent()).toBe(message);
        await expect(page.locator('[data-op=download]')).toBeHidden();
        await page.tap('[data-op=add]');
        await shot(page,info,'note');
        await page.tap('.aw-viewer-close');
        await expect(read).toBeFocused();
        await page.tap(close);
        await expect(page.locator('.aw-recovery')).toBeHidden();
    });
    test('keep the source and scroll position through a chain of linked records',async({page},info)=>{
        await page.setViewportSize({width:360,height:640});
        await start(page,'requiem');
        await page.tap('#smart-open');
        const resume=page.locator('#academic-workspace .ac-continue');
        await resume.tap();
        const sheet=page.locator('.cw-sheet'),card=sheet.locator('.cw-card[data-type=homework]').first();
        await expect(card).toBeVisible();
        const scroll=()=>sheet.locator('.cw-scroll').evaluate(el=>el.scrollTop);
        const settle=()=>sheet.evaluate(el=>Promise.all(el.getAnimations({subtree:true})
            .filter(a=>a.effect.getComputedTiming().iterations!==Infinity).map(a=>a.finished)));
        await settle();
        await card.evaluate(el=>{
            el.scrollIntoView({block:'center',behavior:'instant'});
            // Playwright can move the viewport when preparing a tap. The
            // position that matters to the user is the one at pointerdown.
            el.addEventListener('pointerdown',()=>window.yAtTap=el.closest('.cw-scroll').scrollTop,{once:true});
        });
        await card.tap();
        const y=await page.evaluate(()=>window.yAtTap);
        expect(y).toBeGreaterThan(0);
        const guide=sheet.locator('.cw-link .cw-card[data-type=materials]');
        await guide.tap();
        await expect(sheet.locator('#cw-title')).toHaveText('Материал');
        await sheet.locator('.aw-doc-read').tap();
        await page.tap('.aw-viewer-close');
        await expect(sheet.locator('.aw-doc-read')).toBeFocused();
        await sheet.locator('.cw-back').tap();
        await expect(guide).toBeFocused();
        const owner=sheet.locator('.cw-owner .cw-card[data-type=materials]');
        await owner.tap();
        await sheet.locator('.cw-back').tap();
        await expect(owner).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(card).toBeFocused();
        await settle();
        expect(Math.abs(await scroll()-y)).toBeLessThan(3);
        await expect(card).toBeInViewport({ratio:1});
        await shot(page,info,'returned');
        await sheet.locator('.cw-close').tap();
        await expect(resume).toBeFocused();
    });
});

test.describe('Accessible feedback and offline documents',()=>{
    test.skip(baseline);
    test('a status change has an undo inside a course, with independent haptic, sound and motion preferences',async({page},info)=>{
        await page.emulateMedia({reducedMotion:'reduce'});
        await page.addInitScript(()=>{
            localStorage.setItem('1a:pi-sound','off');
            window.haptics=[];window.voices=0;
            Object.defineProperty(navigator,'vibrate',{value:n=>window.haptics.push(n)});
            const create=AudioContext.prototype.createOscillator;
            AudioContext.prototype.createOscillator=function(){window.voices++;return create.call(this);};
        });
        await page.setViewportSize({width:320,height:568});
        await start(page,'requiem');
        await page.tap('#smart-open');
        const toggle=page.locator('[data-record-id=tree] .aw-check');
        await toggle.tap();
        await expect(toggle).toHaveAttribute('aria-pressed','true');
        const receipt=page.locator('.aw-receipt');
        await expect(receipt).toContainText('Задание выполнено');
        await expect(page.locator('[data-record-id=tree]')).toHaveCSS('animation-name','none');
        await shot(page,info,'course-undo');
        await receipt.locator('.receipt-undo').tap();
        await expect(toggle).toHaveAttribute('aria-pressed','false');
        expect(await page.evaluate(()=>window.haptics)).toEqual([12,8]);
        await page.tap(close);
        await route(page,'settings');
        await page.tap('[data-icon=soft]');
        await page.uncheck('#premium-haptics');
        await page.evaluate(()=>window.haptics=[]);
        await route(page,'tasks');
        await page.locator('[data-task-action=toggle]').first().tap();
        await expect(page.locator('.task-receipt')).toBeVisible();
        expect(await page.evaluate(()=>[window.haptics,window.voices])).toEqual([[],0]);
    });
    test('page through an unsaved text attachment and keep the draft after a bad material URL',async({page},info)=>{
        await start(page,'transcendence');
        await page.tap('#smart-capture');
        await page.tap('[data-capture=materials]');
        await page.fill('[name=materialTitle]','Практика');
        await page.fill('[name=materialUrl]','invalid-url');
        const text=('Определение · 📚\nВершина A соединена с B и C.\n').repeat(1300)+'Конец';
        await page.setInputFiles('.aw-doc-input',{name:'Практика.md',mimeType:'text/markdown',buffer:Buffer.from(text)});
        await page.tap('.aw-draft-docs .aw-doc-read');
        const reader=page.locator('.reader'),content=reader.locator('.reader-text');
        await expect(content).toContainText('Вершина A');
        let reconstructed=await content.textContent();
        await content.evaluate(el=>el.scrollTop=(el.scrollHeight-el.clientHeight)*.65);
        await reader.locator('[data-op=add]').tap();
        expect(await content.evaluate(el=>el.scrollTop/(el.scrollHeight-el.clientHeight))).toBeCloseTo(.65,2);
        const next=reader.locator('[data-op=next]');
        for(let n=1;n<10&&await next.isEnabled();n++){
            await next.tap();
            await expect(reader.locator('[data-op=reset]')).toBeEnabled();
            expect(await content.evaluate(el=>el.scrollTop)).toBe(0);
            reconstructed+=await content.textContent();
        }
        expect(reconstructed).toBe(text);
        await reader.locator('[data-op=back]').tap();
        await expect(content).toContainText('Вершина A');
        await page.tap('.aw-viewer-close');
        await page.tap('.aw-expand');
        await page.fill(editor,'Практическое занятие');
        await page.tap(save);
        await expect(page.locator('[name=materialUrl]')).toBeFocused();
        await page.fill('[name=materialUrl]','');
        await expect(page.locator('.aw-draft-status')).toHaveAttribute('data-state','saved');
        await page.tap(save);
        await expect(page.locator('[data-record-id] .aw-doc-read').first()).toContainText('Практика.md');
    });
});

// Serve the two real app shells from one isolated loopback origin. Intercepting
// requests in the page would bypass the service worker's install fetches.
test('Phase 5 → 6 service worker update preserves an open linked draft and works offline',async({page,context})=>{
    const prior='.vite/p5-flow';
    test.skip(baseline||!existsSync(prior+'/sw.js'),'Build 2501ad1 into .vite/p5-flow to exercise the upgrade');
    let site=prior;
    const types={js:'text/javascript',css:'text/css',html:'text/html',json:'application/json',
        webmanifest:'application/manifest+json',svg:'image/svg+xml',png:'image/png'};
    const server=createServer(async(req,res)=>{
        try{
            const path=new URL(req.url,'http://localhost').pathname;
            if(!/^\/1A\/(?:assets\/(?:icons\/)?)?[\w.-]*$/.test(path))throw Error('Unknown path');
            const name=path.slice(4)||'index.html';
            const bytes=await readFile(site+'/'+name);
            res.writeHead(200,{'Content-Type':types[name.split('.').pop()]??'application/octet-stream','Cache-Control':'no-store'});
            res.end(bytes);
        }catch{res.writeHead(404);res.end();}
    });
    await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok));
    try{
        const url='http://127.0.0.1:'+server.address().port+'/1A/';
        await start(page,'transcendence','21T13:47:00',url);
        const priorCache=await page.evaluate(()=>caches.keys());
        await expect(page.locator('#smart-track circle')).toHaveCount(0);
        await page.tap('#smart-capture');
        await page.fill(editor,'Доделать обход в глубину');
        await page.tap('.cw-picker');
        await page.getByRole('button',{name:'Выбрать · Сравнение BFS и DFS'}).tap();
        await page.tap('.cw-apply');
        await expect(page.locator('.aw-draft-status')).toHaveAttribute('data-state','saved');
        const due=await page.inputValue('[name=due]');
        await context.setOffline(false);
        site='dist';
        await page.evaluate(async()=>{
            const reg=await navigator.serviceWorker.ready;
            await reg.update();
            const worker=reg.installing??reg.waiting;
            if(!worker)throw Error('The updated build did not start installing');
            if(worker.state!=='installed')await new Promise((ok,no)=>{
                worker.addEventListener('statechange',()=>{
                    if(worker.state==='installed')ok();
                    if(worker.state==='redundant')no(Error('Service worker installation failed'));
                });
            });
            worker.postMessage({type:'SKIP_WAITING'});
        });
        await expect(page.locator('.pwa-update-apply')).toHaveText('Перезагрузить');
        await expect(page.locator(editor)).toHaveValue('Доделать обход в глубину');
        // controllerchange can arrive before the activate handler finishes
        // deleting the old cache. Inspect storage only after 'activated'.
        await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
        const currentCache=await page.evaluate(()=>caches.keys());
        expect(currentCache).toHaveLength(1);
        expect(currentCache).not.toEqual(priorCache);
        await context.setOffline(true);
        await page.reload();
        await expect(page.locator('circle#smart-progress')).toHaveCount(1);
        await expect(page.locator('html')).toHaveAttribute('data-theme','transcendence');
        await page.tap('.aw-recovery summary');
        await page.locator('.aw-recovery button').first().tap();
        await expect(page.locator(editor)).toHaveValue('Доделать обход в глубину');
        expect(await page.inputValue('[name=due]')).toBe(due);
        await expect(page.locator('.cw-selection')).toContainText('Сравнение BFS и DFS');
        await page.tap(save);
        const task=page.locator('#academic-workspace [data-record-id]').filter({hasText:'Доделать обход'});
        await expect(task).toHaveCount(1);
        await task.locator('.cw-card').tap();
        await expect(page.locator('.cw-body .aw-photo-preview img').first()).toHaveJSProperty('naturalWidth',1320);
        await page.tap('.cw-body .aw-doc-read');
        await expect(page.locator('.reader-text')).toContainText('Обход в ширину');
        await page.tap('.aw-viewer-close');
        await page.tap('.cw-close');
        await page.tap(close);
        await route(page,'settings');
        await page.tap('[data-icon=backup]');
        const downloaded=page.waitForEvent('download');
        await page.tap('#premium-export');
        const copy=JSON.parse(await readFile(await (await downloaded).path(),'utf8'));
        expect(copy.version).toBe(8);
        expect(copy.personal.homework.filter(item=>item.title==='Доделать обход в глубину')).toHaveLength(1);
        expect(copy.personal.homework.find(item=>item.title==='Доделать обход в глубину').links[0].id).toBe('chapter');
        await expect(page.locator('#bc-drafts')).toHaveText('0');
    }finally{
        server.closeAllConnections();
        await new Promise(resolve=>server.close(resolve));
    }
});

test.describe('Photo lifecycle',()=>{
    test.skip(baseline);
    test('compress a board through the real editor, reopen offline and release viewer URLs',async({page},info)=>{
        await start(page);
        await page.evaluate(()=>{
            const create=URL.createObjectURL,revoke=URL.revokeObjectURL;
            window.viewerFiles=new Map();
            URL.createObjectURL=function(blob){
                const url=create.call(this,blob);
                if(blob.type==='image/jpeg')window.viewerFiles.set(url,blob.size);
                return url;
            };
            URL.revokeObjectURL=function(url){
                window.viewerFiles.delete(url);
                return revoke.call(this,url);
            };
        });
        const png=await page.evaluate(()=>{
            const canvas=document.createElement('canvas');
            canvas.width=3000;canvas.height=2000;
            const ctx=canvas.getContext('2d');
            ctx.fillStyle='#173739';ctx.fillRect(0,0,3000,2000);
            ctx.fillStyle='#fff8df';ctx.textAlign='center';
            ctx.font='bold 105px sans-serif';ctx.fillText('Алгоритмы на графах',1500,380);
            ctx.font='68px sans-serif';ctx.fillText('Списки смежности',1500,690);
            ctx.strokeStyle='#80d7cb';ctx.lineWidth=5;
            ctx.beginPath();ctx.moveTo(890,760);ctx.lineTo(2110,760);ctx.stroke();
            ctx.font='60px monospace';
            for(const [i,text] of ['A  →  B, C','B  →  D, E','C  →  F, G'].entries())ctx.fillText(text,1500,915+130*i);
            ctx.font='58px sans-serif';ctx.fillStyle='#ffdd83';
            ctx.fillText('O(V + E)',1500,1370);
            ctx.font='44px sans-serif';ctx.fillStyle='#efffff';
            ctx.fillText('V — вершины     E — рёбра',1500,1510);
            return canvas.toDataURL('image/png').split(',')[1];
        });
        await page.tap('#smart-capture');await page.tap('[data-capture=notes]');
        await page.fill(editor,'Списки смежности');
        await page.setInputFiles('.aw-photo-input',{name:'Доска.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
        await expect(page.locator('.aw-photo-count')).toHaveText('1 / 4');
        await expect(page.locator('.aw-draft-status')).toHaveAttribute('data-state','saved');
        await page.tap(save);
        const note=page.locator('#academic-workspace [data-record-id]').filter({hasText:'Списки смежности'});
        await note.locator('.aw-photo-preview').tap();
        await expect(page.locator('.aw-viewer-image')).toHaveJSProperty('naturalWidth',1600);
        const {url,size}=await page.locator('.aw-viewer-image').evaluate(el=>({url:el.src,size:window.viewerFiles.get(el.src)}));
        expect(size).toBeGreaterThan(0);expect(size).toBeLessThanOrEqual(280000);
        console.log('Board JPEG bytes '+size);
        await page.tap('[data-op=add]');await page.tap('[data-op=add]');
        await shot(page,info,'board');
        await page.tap('.aw-viewer-close');
        await expect.poll(()=>page.evaluate(url=>window.viewerFiles.has(url),url)).toBe(false);
        await page.reload();
        await page.tap('#smart-open');await page.tap('[data-tab=notes]');
        await note.locator('.aw-photo-preview').tap();
        await expect(page.locator('.aw-viewer-image')).toHaveJSProperty('naturalWidth',1600);
        await page.tap('.aw-viewer-close');
        await expect(note.locator('.aw-photo-preview')).toBeFocused();
    });

    test('a failed or late photo decode never covers the next photo',async({page})=>{
        await start(page);await route(page,'tasks');
        await page.tap('[data-task-action=photos]');
        await page.evaluate(()=>{
            const decode=HTMLImageElement.prototype.decode;
            HTMLImageElement.prototype.decode=function(){
                if(this.matches('.aw-viewer-image')&&this.alt.includes('ширину'))return Promise.reject(Error('decode'));
                return decode.call(this);
            };
        });
        await page.locator('.ad-photo-grid button').first().tap();
        await expect(page.locator('.reader-status')).toContainText('Не удалось открыть');
        await expect(page.locator('[data-op=add]')).toBeDisabled();
        await page.tap('[data-op=next]');
        await expect(page.locator('.aw-viewer-image')).toHaveJSProperty('naturalWidth',1320);
        await expect(page.locator('.reader-status')).toBeEmpty();
        await page.evaluate(()=>{
            const decode=HTMLImageElement.prototype.decode;
            HTMLImageElement.prototype.decode=function(){
                if(this.matches('.aw-viewer-image')&&this.alt.includes('ширину'))return new Promise(ok=>window.finishOld=ok);
                return decode.call(this);
            };
        });
        await page.tap('[data-op=back]');
        await page.waitForFunction(()=>typeof window.finishOld==='function');
        await page.tap('[data-op=next]');
        await expect(page.locator('.aw-viewer-image')).toHaveJSProperty('naturalWidth',1320);
        await page.evaluate(()=>window.finishOld());
        await expect(page.locator('.aw-viewer-image')).toHaveCount(1);
        await expect(page.locator('.aw-viewer-image')).toHaveAttribute('alt','Обход в глубину.jpg');
    });
});
