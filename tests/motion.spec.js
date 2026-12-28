import {test,expect} from '@playwright/test';
import {start,route} from './support/student.js';

// Observe real native animations at their start; never rely on catching a
// particular frame on a busy CI machine. No replacement timers or mock data API.
async function watch(page){
    await page.addInitScript(()=>{
        const animate=Element.prototype.animate;
        window.started=[];
        Element.prototype.animate=function(frames,options){
            const result=animate.call(this,frames,options);
            if(result.id.startsWith('1a-'))window.started.push(result.id.slice(3));
            return result;
        };
    });
}
const active=page=>page.evaluate(()=>document.getAnimations().filter(a=>a.id.startsWith('1a-')).map(a=>a.id));
const close='#academic-workspace .aw-close';

for(const [width,height,theme] of [[320,568,'almighty'],[360,740,'requiem'],[390,844,'transcendence'],[430,932,'almighty']]){
    test('interruptible routes, lesson origin and keyboard return '+width,async({page})=>{
        await page.setViewportSize({width,height});
        // Exercise full as well as constrained motion regardless of the CI host.
        await page.addInitScript(cores=>{
            Object.defineProperty(navigator,'hardwareConcurrency',{value:cores});
            Object.defineProperty(navigator,'deviceMemory',{value:8});
        },width===320?4:8);
        await start(page,theme);
        const result=await page.evaluate(()=>{
            const el=s=>document.querySelector(s);
            const click=s=>el(s).click();
            const moving=target=>target.getAnimations().find(a=>a.id.startsWith('1a-'));
            for(const key of ['tasks','subjects','settings','tasks','schedule'])click('[data-route='+key+']');
            const route=moving(el('#screen-schedule')).effect.getKeyframes()[0].translate;
            for(const key of [2,3,2,1])click('[data-d="'+key+'"]');
            const list=el('#list').getAnimations().filter(a=>a.id==='1a-list').length;
            const card=el('#list .card.is-live');
            scrollTo({top:100,behavior:'instant'});
            const y=scrollY;
            const parent=moving(el('#screen-schedule'));
            let miss=0;
            for(let n=0;n<4;n++){
                const rect=card.children[1].getBoundingClientRect();
                card.click();
                const plane=el('.motion-plane');
                const expansion=moving(plane);
                expansion.pause();expansion.currentTime=0;
                const origin=plane.getBoundingClientRect();
                miss=Math.max(miss,Math.abs(origin.left-rect.left),Math.abs(origin.top-rect.top));
                if(n<3)click('#academic-workspace .aw-close');
            }
            const dialog=el('#academic-workspace');
            const close=el('#academic-workspace .aw-close'),box=close.getBoundingClientRect();
            const controlsReady=close.contains(document.elementFromPoint(box.left+10,box.top+10));
            for(const tab of ['notes','materials','overview','notes'])click('[data-tab='+tab+']');
            return {route,list,miss,y,controlsReady,parent:!!parent,planes:document.querySelectorAll('.motion-plane').length,
                tabs:dialog.querySelector('.aw-content').getAnimations().filter(a=>a.id==='1a-content').length};
        });
        expect(result.route).toMatch(/^-/);
        expect(result).toMatchObject({list:1,parent:false,controlsReady:true,planes:1,tabs:1});
        expect(result.miss).toBeLessThan(1.1);
        await expect(page.locator('[data-tab=notes]')).toHaveAttribute('aria-pressed','true');
        await page.keyboard.press('Escape');
        await expect(page.locator('#list .card.is-live')).toBeFocused();
        await expect(page.locator('.motion-plane')).toHaveCount(0);
        expect(await page.evaluate(()=>scrollY)).toBe(result.y);
        await page.keyboard.press('Enter');
        await expect(page.locator('#academic-workspace')).toBeVisible();
        await page.locator('.aw-tabs [data-tab=homework]').press('ArrowRight');
        await expect(page.locator('.aw-tabs [data-tab=notes]')).toBeFocused();
        await expect(page.locator('.aw-tabs [data-tab=notes]')).toHaveAttribute('aria-pressed','true');
        await page.tap(close);
        await expect(page.locator('#list .card.is-live')).toBeFocused();
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    });
}

test('reduced motion and low power stop an active expansion without replaying it',async({page})=>{
    await watch(page);
    await start(page);
    await page.evaluate(()=>{
        document.querySelector('#smart-capture').click();
        for(const a of document.getAnimations())if(a.id.startsWith('1a-'))a.pause();
    });
    await expect(page.locator('#aw-body')).toBeFocused();
    expect(await active(page)).toContain('1a-expand');
    await page.emulateMedia({reducedMotion:'reduce'});
    await expect(page.locator('.motion-plane')).toHaveCount(0);
    await expect(page.locator('#aw-body')).toBeFocused();
    await page.evaluate(()=>{window.started=[];});
    await page.tap(close);
    await expect(page.locator('#smart-capture')).toBeFocused();
    await route(page,'tasks');
    await page.tap('[data-status=done]');
    await route(page,'settings');
    await page.tap('[data-icon=filters]');
    await page.selectOption('#fx-quality','lite');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await route(page,'subjects');
    await page.tap('[data-return-key="notes:A"]');
    await page.tap(close);
    await expect(page.locator('[data-return-key="notes:A"]')).toBeFocused();
    expect(await page.evaluate(()=>window.started)).toEqual([]);
    await route(page,'settings');
    await page.selectOption('#fx-quality','balanced');
    await route(page,'schedule');
    await page.tap('#list .card.is-live');
    expect(await page.evaluate(()=>window.started)).toContain('expand');
    await expect.poll(()=>active(page)).toEqual([]);
});

test('horizontal intent, cancellation, system edges and a second finger',async({page})=>{
    await start(page);
    const results=await page.evaluate(()=>{
        const el=document.querySelector('#list');
        const result=[];
        function swipe(x,y,dx,dy,cancel=false,second=false){
            const finger=(id,left,top)=>new Touch({identifier:id,target:el,clientX:left,clientY:top});
            const emit=(type,touches,changed=touches)=>el.dispatchEvent(new TouchEvent(type,{bubbles:true,touches,changedTouches:changed}));
            const moved=finger(1,x+dx,y+dy);
            emit('touchstart',[finger(1,x,y)]);
            emit('touchmove',[moved]);
            if(second)emit('touchstart',[moved,finger(2,x+70,y)]);
            emit(cancel?'touchcancel':'touchend',[],[moved]);
            result.push([document.querySelector('#days [aria-pressed=true]').dataset.d,el.style.translate]);
        }
        swipe(7,460,118,0);
        swipe(382,460,-112,0);
        swipe(240,460,-90,125);
        swipe(240,460,-100,0,true);
        swipe(240,460,-100,0,false,true);
        swipe(240,460,-38,0);
        swipe(240,460,-100,0);
        swipe(100,460,118,2);
        return result;
    });
    expect(results).toEqual(['1','1','1','1','1','1','2','1'].map(n=>[n,'']));
    await page.locator('#app-title').focus();
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('[data-d="6"]')).toHaveAttribute('aria-pressed','true');
    await page.locator('[data-d="6"]').press('ArrowLeft');
    await expect(page.locator('[data-d="5"]')).toBeFocused();
    await expect(page.locator('[data-d="5"]')).toHaveAttribute('aria-pressed','true');
});


test('Chronos cues once at a real transfer and only on the published session minute',async({page})=>{
    await watch(page);
    await start(page,'almighty','21T13:49:59');
    const set=t=>page.clock.setFixedTime(new Date(t+'+06:00'));
    const cues=()=>page.evaluate(()=>window.started.filter(x=>x.startsWith('chronos-')||x==='transfer'));
    await set('2026-12-21T13:50:00');
    await expect(page.locator('#smart-room')).toHaveText('403 → 303');
    await set('2026-12-21T13:50:01');
    await expect(page.locator('#smart-time')).toHaveText('00:09:59');
    expect(await cues()).toEqual(['chronos-break','transfer']);
    await route(page,'settings');
    await set('2027-01-12T12:59:59');
    await page.tap('#period [data-period=winter]');
    await route(page,'schedule');
    await expect(page.locator('#smart-time')).toHaveText('00:00:01');
    await set('2027-01-12T13:00:00');
    await expect(page.locator('#smart-state')).toHaveText('Начало по графику');
    await set('2027-01-12T13:00:59');
    // Synchronize the clock at the end of the published minute without a real minute of waiting.
    await page.tap('#seg [aria-pressed=true]');
    await set('2027-01-12T13:01:00');
    await expect(page.locator('#smart-kind')).toHaveText('консультация');
    expect(await cues()).toEqual(['chronos-break','transfer','chronos-session-start','chronos-session-next']);
});

test('the photo pulls down only at fit, never while panning, and returns to the same thumbnail',async({page,context})=>{
    await start(page,'requiem');
    await route(page,'tasks');
    await page.tap('[data-task-action=photos]');
    const thumb=page.locator('.ad-photo-grid button').first();
    await thumb.tap();
    await expect(page.locator('.reader img')).toHaveJSProperty('naturalWidth',1320);
    const stage=page.locator('.reader-stage');
    const box=await stage.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
    const cdp=await context.newCDPSession(page);
    const touch=(type,points=[])=>cdp.send('Input.dispatchTouchEvent',{type,
        touchPoints:points.map(([dx,dy],id)=>({id,x:x+dx,y:y+dy}))});
    const drag=async delta=>{
        await touch('touchStart',[[0,0]]);
        await touch('touchMove',[[4,delta]]);
        await touch('touchEnd');
    };
    await page.tap('.reader [data-op=add]');
    await expect(stage).toHaveAttribute('data-zoomed','true');
    await drag(145);
    await expect(stage).toBeVisible();
    await expect(stage).toHaveAttribute('data-zoomed','true');
    await page.tap('.reader [data-op=reset]');
    await expect(stage).toHaveAttribute('data-zoomed','false');
    await drag(35);
    await expect(stage).toBeVisible();
    await drag(145);
    await expect(page.locator('.reader')).toBeHidden();
    await expect(thumb).toBeFocused();
    await expect(page.locator('.motion-plane')).toHaveCount(0);
});

test('adding a document, saving, completing and undo each produce one feedback event',async({page})=>{
    await watch(page);
    await start(page);
    await page.tap('#smart-capture');
    await page.fill('#aw-body','Микровзаимодействия');
    await page.setInputFiles('.aw-doc-input',{name:'Глава.txt',mimeType:'text/plain',buffer:Buffer.from('Текст')});
    await expect(page.locator('.aw-draft-docs .aw-doc-row')).toHaveCount(1);
    await page.tap('.aw-form-actions [type=submit]');
    await expect(page.locator('.aw-message')).toHaveText('Сохранено');
    await page.tap(close);
    await route(page,'tasks');
    const id=await page.locator('.ad-item').first().getAttribute('data-task-id');
    const toggle=page.locator('[data-task-id="'+id+'"] .aw-check');
    await toggle.press('Space');
    await expect(page.locator('.task-receipt .receipt-undo')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.task-receipt')).toContainText('Снова в активных');
    await expect(toggle).toBeFocused();
    const events=await page.evaluate(()=>window.started.filter(x=>['save','attach','done','undo'].includes(x)));
    expect(events).toEqual(['attach','save','done','undo']);
});
