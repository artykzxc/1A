import {test,expect} from '@playwright/test';
import {at,start,route} from './support/student.js';

const root=page=>page.locator('html');
const sky=(page,name)=>expect(root(page)).toHaveAttribute('data-sky',name);
const level=(page,name)=>expect(root(page)).toHaveAttribute('data-immersion',name);
const canvas=page=>page.locator('.atmosphere-canvas');
const paints=page=>page.evaluate(()=>window.skyPaints);
const close='#academic-workspace .aw-close';

async function monitor(page){
    await page.addInitScript(()=>{
        window.skyPaints=0;
        const clear=CanvasRenderingContext2D.prototype.clearRect;
        CanvasRenderingContext2D.prototype.clearRect=function(...args){
            if(this.canvas.matches('.atmosphere-canvas'))window.skyPaints++;
            return clear.apply(this,args);
        };
    });
}

test('the sky follows live Chronos, not browsed dates, ticks or an assumed exam duration',async({page})=>{
    await start(page,'almighty','21T12:57:00');
    await sky(page,'before');
    await page.evaluate(()=>{
        window.shifts=[];
        new MutationObserver(()=>window.shifts.push(document.documentElement.dataset.sky))
            .observe(document.documentElement,{attributeFilter:['data-sky']});
    });
    const tick=()=>page.locator('#seg [aria-pressed=true]').evaluate(b=>b.click());
    await at(page,'21T13:40:00');await tick();
    await sky(page,'live');
    await page.tap('#days [data-d="3"]');
    await expect(page.locator('#smart-panel')).toHaveClass(/is-compact/);
    await at(page,'21T13:40:01');await tick();
    await sky(page,'live');
    await at(page,'21T13:50:00');await tick();
    await sky(page,'break');
    await at(page,'23T15:03:00');await tick();
    await sky(page,'window');
    await page.tap('#seg [data-g="2"]');
    await sky(page,'live');
    await at(page,'23T19:00:00');await tick();
    await sky(page,'finished');
    await at(page,'27T15:03:00');await tick();
    await sky(page,'quiet');
    expect(await page.evaluate(()=>window.shifts)).toEqual(['live','break','window','live','finished','quiet']);

    await route(page,'settings');
    await page.clock.setFixedTime(new Date('2027-01-26T12:59:59+06:00'));
    await page.tap('#period [data-period=winter]');
    await sky(page,'preparation');
    await route(page,'schedule');
    await page.clock.setFixedTime(new Date('2027-01-26T13:00:00+06:00'));await tick();
    await sky(page,'session-start');
    await expect(page.locator('#smart-track')).toBeHidden();
    await page.clock.setFixedTime(new Date('2027-01-26T13:01:00+06:00'));await tick();
    await sky(page,'consultation');
    await page.clock.setFixedTime(new Date('2027-02-20T09:00:00+06:00'));await tick();
    await sky(page,'quiet');
});

test('editors, nested readers and keyboard return to the original field without restarting it',async({page})=>{
    await monitor(page);
    await start(page,'requiem');
    const focus=async()=>{
        await expect(root(page)).toHaveAttribute('data-presence','focus');
        await expect(canvas(page)).toBeHidden();
        await expect(page.locator('.cinematic-light')).toBeHidden();
    };
    await page.tap('#smart-open');
    await focus();
    const saved=await paints(page);
    const pixels=()=>canvas(page).evaluate(c=>c.toDataURL());
    const initial=await pixels();
    await page.tap('#academic-workspace .aw-doc-read');
    await expect(page.locator('.reader-text')).toBeVisible();
    await focus();
    await page.tap('.aw-viewer-close');await focus();
    await page.tap(close);
    await expect(canvas(page)).toBeVisible();
    expect(await pixels()).toBe(initial);
    expect(await paints(page)).toBe(saved);

    await page.tap('#smart-capture');
    await expect(page.locator('#aw-body')).toBeFocused();
    await page.setViewportSize({width:390,height:500});
    await focus();
    await page.setViewportSize({width:390,height:844});
    await page.tap(close);
    await expect(page.locator('#smart-capture')).toBeFocused();
    await expect(canvas(page)).toBeVisible();
    await route(page,'subjects');
    await page.fill('#st-search','Алгоритмы');
    await focus();
    await page.keyboard.press('Tab');
    await expect(canvas(page)).toBeVisible();
    await route(page,'tasks');
    await page.tap('[data-task-action=photos]');
    await focus();
    await page.locator('.ad-photo-grid button').first().tap();
    await expect(page.locator('.reader img')).toHaveJSProperty('naturalWidth',1320);
    await focus();
    await page.tap('.aw-viewer-close');
    await focus();
    await route(page,'subjects');
    await expect(canvas(page)).toBeVisible();
    await route(page,'tasks');
    await focus();
    await page.tap('[data-task-action=photos]');
    await expect(canvas(page)).toBeVisible();
});

test('fixed experience, legacy preferences, reduced motion, idle and background',async({page})=>{
    await monitor(page);
    await page.addInitScript(()=>{
        if(sessionStorage.getItem('legacy-ui-seeded'))return;
        sessionStorage.setItem('legacy-ui-seeded','1');
        localStorage.setItem('1a:pi-fx-quality','lite');
        localStorage.setItem('1a:pi-lite','1');
        localStorage.setItem('1a:pi-compact','0');
    });
    await start(page,'transcendence');
    await route(page,'settings');
    const fixedPreferences=async()=>{
        await expect(root(page)).toHaveAttribute('data-fx-quality','cinematic');
        await expect(root(page)).toHaveAttribute('data-compact','');
        await expect(page.locator('html[data-lite]')).toHaveCount(0);
        await expect(page.locator('.app-settings [data-icon=filters],#fx-quality,#premium-lite,#premium-compact')).toHaveCount(0);
        expect(await page.evaluate(()=>[
            localStorage.getItem('1a:pi-fx-quality'),
            localStorage.getItem('1a:pi-lite'),
            localStorage.getItem('1a:pi-compact')
        ])).toEqual(['cinematic','0','1']);
    };
    await fixedPreferences();
    await level(page,'immersive');
    await expect(canvas(page)).toBeVisible();
    await page.emulateMedia({reducedMotion:'reduce'});
    await level(page,'minimal');
    await expect(canvas(page)).toBeHidden();
    await route(page,'schedule');
    await expect(page.locator('#smart-panel .sky-prism')).toBeVisible();
    await page.emulateMedia({reducedMotion:'no-preference'});
    await level(page,'immersive');
    await page.tap('#theme-btn');
    await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
    await expect(root(page)).toHaveAttribute('data-paused','');
    await expect(canvas(page)).toBeHidden();
    const paused=await paints(page);
    await page.waitForTimeout(260);
    expect(await paints(page)).toBe(paused);
    await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
    await expect(canvas(page)).toBeVisible();
    await fixedPreferences();
    const resumed=await paints(page);
    await page.waitForTimeout(330);
    expect(await paints(page)).toBe(resumed);
    await route(page,'subjects');
    await expect.poll(()=>paints(page)).toBeGreaterThan(resumed);
    await page.waitForTimeout(1150);
    const idle=await paints(page);
    await page.waitForTimeout(430);
    expect(await paints(page)).toBe(idle);
    await page.reload();
    await fixedPreferences();
    await expect(page.locator('.st-course').first()).toBeVisible();
});

for(const theme of ['almighty','requiem','transcendence']){
    test('subject badges stay centred and clear the spine · '+theme,async({page})=>{
        await start(page,theme);
        await route(page,'subjects');
        const badges=page.locator('.st-course .st-mark');
        await expect(badges).toHaveCount(10);
        for(const [width,height] of [[320,568],[360,740],[390,844],[430,932]]){
            await page.setViewportSize({width,height});
            const inspect=()=>badges.evaluateAll(nodes=>nodes.flatMap(node=>{
                const card=node.closest('.st-course');
                const svg=node.querySelector('svg');
                const spine=getComputedStyle(card);
                const box=node.getBoundingClientRect(),glyph=svg.getBoundingClientRect();
                const link=node.closest('button').getBoundingClientRect();
                const x=box.left-card.getBoundingClientRect().left-parseFloat(spine.borderLeftWidth);
                const centred=(a,b,dim,pos)=>Math.abs(a[pos]+a[dim]/2-b[pos]-b[dim]/2)<.6;
                return x>=5.5&&box.top-link.top>=3&&link.height>=44&&box.width===box.height&&
                    centred(box,glyph,'width','left')&&centred(box,glyph,'height','top')&&centred(box,link,'height','top')&&
                    getComputedStyle(svg).color===spine.borderLeftColor&&getComputedStyle(node,'::before').content==='none'
                    ?[]:[card.dataset.course];
            }));
            await expect.poll(inspect,{message:theme+' at '+width}).toEqual([]);
            expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
        }
        const subject=page.locator('.st-course[data-course=A]');
        const ink=await subject.locator('.st-mark svg').evaluate(n=>getComputedStyle(n).color);
        const wash=await subject.locator('.st-mark').evaluate(n=>getComputedStyle(n).backgroundColor);
        await subject.locator('.aw-directory-link').tap();
        await expect(page.locator('#aw-title svg')).toHaveCSS('color',ink);
        await expect(page.locator('#aw-title svg')).toHaveCSS('background-color',wash);
        await page.tap(close);
        await route(page,'tasks');
        await expect(page.locator('.ad-lead .ad-subject-name svg')).toHaveCSS('color',ink);
    });
}
