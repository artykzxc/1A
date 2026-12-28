import {test,expect} from '@playwright/test';
import {start,route} from './support/student.js';

// Observe actual Web Audio starts/stops without substituting audio nodes.
// A vibrate request is observable here, the physical result is not.
async function watch(page,vibration=true){
    await page.addInitScript(supported=>{
        const log=window.signals=[];
        Object.defineProperty(navigator,'vibrate',{value:supported?value=>{
            log.push('haptic:'+value);return true;
        }:undefined});
        for(const method of ['createOscillator','createBufferSource']){
            const create=AudioContext.prototype[method];
            AudioContext.prototype[method]=function(...params){
                window.audioCtx=this;
                const node=create.apply(this,params);
                for(const action of ['start','stop']){
                    const run=node[action].bind(node);
                    node[action]=(...args)=>{
                        log.push(action+':'+(node.buffer?.length??'synth'));
                        return run(...args);
                    };
                }
                return node;
            };
        }
    },vibration);
}
const clear=page=>page.evaluate(()=>{window.signals.length=0;});
const calls=page=>page.evaluate(()=>window.signals);
const studio=async page=>{
    await route(page,'settings');
    await page.tap('[data-icon=soft]');
    await expect(page.locator('#studio-duration')).toHaveText('420 мс');
};

test('an aborted transaction warns once, only commit confirms, rapid navigation protects save',async({page})=>{
    await watch(page);
    await start(page);
    await studio(page);
    await route(page,'schedule');
    await page.tap('#smart-capture');
    await clear(page);
    await page.locator('#aw-body').pressSequentially('Конспект 1А');
    await expect(page.locator('.aw-draft-status')).toHaveAttribute('data-state','saved');
    expect(await calls(page)).toEqual([]);
    await page.evaluate(()=>{
        let fail=true;
        // Register before storage's oncomplete. Chromium can run promise
        // continuations between independently registered event listeners.
        const finishing=new WeakSet(),transaction=IDBDatabase.prototype.transaction;
        IDBDatabase.prototype.transaction=function(...args){
            const tx=transaction.apply(this,args);
            tx.addEventListener('complete',()=>{if(finishing.has(tx))window.signals.push('commit');});
            return tx;
        };
        const remove=IDBObjectStore.prototype.delete;
        IDBObjectStore.prototype.delete=function(...args){
            const r=remove.apply(this,args);
            if(this.name==='drafts'){
                const tx=this.transaction;
                tx.addEventListener('abort',()=>window.signals.push('abort'));
                finishing.add(tx);
                if(fail){fail=false;tx.abort();window.signals.push('abort-request');}
            }
            return r;
        };
    });
    const save=page.locator('.aw-form-actions [type=submit]');
    await save.tap();
    await expect(page.locator('.aw-message')).toContainText('Не удалось');
    // The next IDB request can reject before the asynchronous abort event.
    await expect.poll(()=>calls(page)).toContain('abort');
    expect((await calls(page)).filter(x=>!x.startsWith('stop')&&x!=='abort')).toEqual(['abort-request','start:8400','haptic:16,38,16']);
    await clear(page);
    await save.tap();
    await expect(page.locator('.aw-message')).toHaveText('Сохранено');
    await page.evaluate(()=>{
        document.querySelector('.aw-close').click();
        for(const route of ['tasks','subjects','schedule','tasks'])document.querySelector('[data-route='+route+']').click();
    });
    const signals=await calls(page);
    expect(signals.filter(x=>!x.startsWith('stop')).slice(0,3)).toEqual(['commit','start:10080','haptic:7,24,11']);
    expect(signals).not.toContain('stop:10080');
    expect(signals.filter(x=>x==='start:10080')).toHaveLength(1);
});

test('offline Classic and Lab use the selected theme only in Studio, even with reduced motion',async({page})=>{
    await watch(page,false);
    await page.emulateMedia({reducedMotion:'reduce'});
    await start(page,'requiem');
    await page.reload();
    await studio(page);
    await expect(page.locator('#premium-haptics')).toBeDisabled();
    await expect(page.locator('#premium-haptic-note')).toContainText('недоступна');
    await page.selectOption('#studio-theme','transcendence');
    await expect(page.locator('html')).toHaveAttribute('data-theme','requiem');
    const classic=page.locator('#studio-classic'),lab=page.locator('#studio-lab');
    await lab.press('Enter');
    await expect(lab).toBeFocused();
    await expect(page.locator('#studio-duration')).toHaveText('552 мс');
    await expect(page.locator('#sound-studio-status')).toContainText('Lab · Пространство');
    const waveform=()=>page.locator('#studio-wave').evaluate(n=>n.toDataURL());
    const a=await waveform();
    await page.waitForTimeout(90);
    expect(await waveform()).toBe(a);
    await classic.press('Space');
    await expect(page.locator('#sound-studio-status')).toContainText('Classic · Transcendence');
    expect(await waveform()).not.toBe(a);
    await page.tap('#studio-stop');
    await expect(page.locator('#sound-studio-status')).toContainText('остановлен');
    await page.locator('[data-category=records]').press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-category=study]')).toBeFocused();
    await page.tap('[data-sound-preview=day-end]');
    await expect(lab).toBeDisabled();
    await expect(page.locator('#sound-studio-status')).toContainText('Синтез');
    expect(await page.evaluate(()=>localStorage.getItem('1a:pi-theme'))).toBe('requiem');
});

test('one-tap mute, independent vibration, volume zero and foreground re-entry',async({page})=>{
    await watch(page);
    await start(page);
    await studio(page);
    await page.selectOption('#studio-mode','on');
    await page.tap('[data-category=study]');
    await page.tap('[data-sound-preview=lesson-start]');
    await page.evaluate(()=>document.querySelector('#sound-btn').click());
    await expect(page.locator('#studio-mode')).toHaveValue('off');
    await expect.poll(()=>page.evaluate(()=>window.audioCtx.state)).toBe('suspended');
    await clear(page);
    await page.tap('#studio-classic');
    await page.tap('#studio-haptic');
    expect(await calls(page)).toEqual(['haptic:7,24,11']);
    await page.uncheck('#premium-haptics');
    await expect(page.locator('#studio-haptic')).toBeDisabled();
    await page.tap('#sound-btn');
    await expect(page.locator('#studio-mode')).toHaveValue('on');
    await page.locator('#premium-volume').press('Home');
    await expect(page.locator('#premium-volume')).toHaveAttribute('aria-valuetext','0%');
    await clear(page);
    await page.tap('#studio-lab');
    expect(await calls(page)).toEqual([]);
    await page.locator('#premium-volume').press('End');
    await page.tap('#studio-classic');
    await expect(page.locator('#sound-studio-status')).toContainText('Classic');
    await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')));
    await expect.poll(()=>page.evaluate(()=>window.audioCtx.state)).toBe('suspended');
    await clear(page);
    await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow')));
    expect(await calls(page)).toEqual([]);
    await page.tap('#studio-classic');
    await expect.poll(()=>calls(page)).toContain('start:17280');
    await page.tap('[data-icon=soft]');
    await expect.poll(()=>calls(page)).toContain('stop:17280');
    await page.evaluate(()=>window.audioCtx.close());
    await clear(page);
    await page.tap('[data-icon=soft]');
    await page.tap('#studio-classic');
    await expect.poll(()=>calls(page)).toContain('start:17280');
});

test('a missing pack is never passed off as Classic or Lab and a late load cannot replay',async({page})=>{
    await watch(page);
    await page.addInitScript(()=>{
        const fetch=window.fetch;
        window.fetch=(...args)=>String(args[0]).includes('/sonic/')?
            new Promise(resolve=>window.finishPack=()=>resolve(new Response(null,{status:503}))):fetch(...args);
    });
    await start(page);
    await route(page,'settings');
    await page.tap('[data-icon=soft]');
    await page.tap('#studio-classic');
    await page.tap('#studio-stop');
    await clear(page);
    await page.evaluate(()=>window.finishPack());
    await expect(page.locator('#sound-studio-status')).toContainText('остановлен');
    expect(await calls(page)).toEqual([]);
    await page.tap('#studio-lab');
    await expect(page.locator('#sound-studio-status')).toContainText('требует');
    expect(await calls(page)).toEqual([]);
    await page.tap('#studio-classic');
    await expect(page.locator('#sound-studio-status')).toContainText('Резервный синтез');
    expect((await calls(page)).filter(x=>x==='start:synth')).toHaveLength(2);
});

test('no Web Audio or vibration still leaves accessible visual confirmation and undo',async({page})=>{
    await page.addInitScript(()=>{
        window.AudioContext=window.webkitAudioContext=undefined;
        Object.defineProperty(navigator,'vibrate',{value:undefined});
    });
    await start(page);
    await route(page,'settings');
    await page.tap('[data-icon=soft]');
    await page.tap('#studio-classic');
    await expect(page.locator('#sound-studio-status')).toContainText('Браузер не запустил звук');
    await expect(page.locator('#premium-haptics')).toBeDisabled();
    await route(page,'tasks');
    const check=page.locator('[data-task-id=tree] .aw-check');
    await check.press('Space');
    const receipt=page.locator('.task-receipt');
    await expect(receipt).toContainText('Задание выполнено');
    await expect(receipt.locator('.receipt-undo')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(receipt).toContainText('Снова в активных');
    await expect(check).toBeFocused();
});
