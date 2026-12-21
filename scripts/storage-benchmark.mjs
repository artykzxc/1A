import {chromium} from '@playwright/test';
import {preview} from 'vite';
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';

const version=process.argv[2]??'rc1', rounds=Number(process.env.ROUNDS||5);
assert.ok(['p2','p3','p4','p4-linked','p5','p6','dev6','rc1'].includes(version));
const linked=version==='p4-linked';
const outDir=({'p2':'.vite/p2-storage','p3':'.vite/p3-flow','p5':'.vite/p5-flow','dev6':'.vite/p6-flow'})[version]??'dist';
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4189,strictPort:true}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)});
const results=[];
mkdirSync('.vite',{recursive:true});
const output='.vite/bench-'+version+'.json';
try{
for(const mb of [0,5,20]){
    const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Bishkek',isMobile:true,hasTouch:true,acceptDownloads:true});
    const page=await ctx.newPage();
    page.on('pageerror',error=>console.error(error));
    await page.route('**/1A/seed',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}));
    await page.goto('http://127.0.0.1:4189/1A/seed');
    // Same v5 input in both builds. Four equal-sized text files, unique bytes.
    const bytes=await page.evaluate(async ({mb,linked})=>{
        const semester='2026-2027-03',date='2026-12-01T00:00:00.000Z';
        const row=id=>({id,subject:'A',createdAt:date,updatedAt:date,deleted:false});
        const materials=Array.from({length:4},(_,i)=>{
            const size=mb*187500;
            return {...row('m'+i),title:'File '+i,body:'Data',url:'',...(mb?{documents:[{size,name:i+'.txt',data:btoa(String(i).repeat(size))}]}:{})};
        });
        const doc={semester,version:5,materials,notes:[],homework:[{...row('task'),title:'Bench',done:false,dueDate:'2027-01-11'}]};
        if(linked)doc.homework[0].links=materials.map(({id})=>({semester,type:'materials',id}));
        await new Promise((ok,no)=>{
            const r=indexedDB.open('1a-personal',1);
            r.onupgradeneeded=()=>r.result.createObjectStore('documents');
            r.onsuccess=()=>{const tx=r.result.transaction('documents','readwrite');tx.objectStore('documents').put(doc,'1a:personal:'+semester);
                tx.oncomplete=()=>{r.result.close();ok();};tx.onabort=no;};
        });
        return JSON.stringify(doc).length;
    },{mb,linked});
    await page.unrouteAll();
    await page.addInitScript(()=>{
        // Include the old semester payload without serializing it again in the timed path.
        const estimate=v=>{
            if(!v)return 0;
            if(v instanceof Blob)return v.size;
            if(v.materials&&v.homework){
                let size=0;
                const materials=v.materials.map(m=>{
                    if(!m.documents)return m;
                    const documents=m.documents.map(file=>{size+=file.data.length;return {...file,data:''};});
                    return {...m,documents};
                });
                return size+new TextEncoder().encode(JSON.stringify({...v,materials})).length;
            }
            return new TextEncoder().encode(JSON.stringify(v)).length;
        };
        const q=s=>document.querySelector(s);
        window.confirm=()=>true;
        window.startBench=()=>{window.sample={start:performance.now(),read:0,written:0};};
        startBench();
        const proto=IDBObjectStore.prototype;
        for(const method of ['get','getAll','put','add']){
            const original=proto[method];
            proto[method]=function(...args){
                const s=window.sample,r=original.apply(this,args);
                if(method.startsWith('get'))r.addEventListener('success',()=>{s.read+=estimate(r.result);});
                else{
                    s.written+=estimate(args[0]);
                    if(['records','documents'].includes(this.name))this.transaction.addEventListener('complete',()=>{s.commit=performance.now()-s.start;});
                }
                return r;
            };
        }
        const old=HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click=function(){if(this.download)sample.link=performance.now()-sample.start;return old.call(this);};
        window.runBench=async(selector,done)=>{
            startBench();
            const frame=()=>new Promise(ok=>requestAnimationFrame(ok));
            const s=sample;
            frame().then(frame).then(()=>s.response=performance.now()-s.start);
            if(selector)q(selector).click();
            const ready=()=>{
                if(done==='toggle')return !q('.ad-item');
                if(done==='save')return q('.aw-form').hidden;
                if(done==='delete')return !q('#academic-workspace .aw-item');
                if(done==='link')return !!sample.link;
                if(done==='restore')return q('#bc-result').textContent.includes('объединены');
                return q(done);
            };
            while(!ready()){
                if(performance.now()-sample.start>45000)throw Error('Timeout '+selector+' '+done+' '+q('#bc-error').textContent);
                await frame();
            }
            await frame();await frame();
            return {...sample,visual:performance.now()-sample.start};
        };
    });
    const url='http://127.0.0.1:4189/1A/';
    const boot=async()=>{
        await page.goto(url,{waitUntil:'commit'});
        return page.evaluate(async()=>{
            while(!document.querySelector('#smart-capture:enabled')){if(performance.now()>45000)throw Error('Startup '+document.body.innerText);await new Promise(ok=>requestAnimationFrame(ok));}
            await new Promise(ok=>requestAnimationFrame(ok));return performance.now();
        });
    };
    const initial=await boot();
    await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
    for(let i=0;i<rounds;i++){
        const metrics={mb,i,bytes,initial,boot:await boot()};
        const click=selector=>page.evaluate(selector=>document.querySelector(selector).click(),selector);
        const run=(selector,done)=>page.evaluate(([s,d])=>runBench(s,d),[selector,done]);
        metrics.tasks=await run('[data-route=tasks]','.ad-item');
        metrics.toggle=await run('[data-task-action=toggle]','toggle');
        metrics.toggleSeries=[metrics.toggle];
        for(const status of ['done','open','done','open']){
            await click('[data-status='+status+']');
            const sample=await run('[data-task-action=toggle]','toggle');
            assert.ok(sample.commit);
            metrics.toggleSeries.push(sample);
        }
        await click('[data-status=done]');
        metrics.subject=await run('[data-task-action=open]','#academic-workspace .aw-item');
        if(linked){
            assert.equal(await page.locator('.aw-item .cw-link').count(),4);
            metrics.usage=await run('.aw-item .cw-card','.cw-body .cw-owner');
            assert.equal(metrics.usage.read,0,'Unexpected object-store read on indexed usage query');
            await click('.cw-close');
        }
        await click('[data-tab=materials]');
        if(mb)metrics.file=await run('.aw-content .aw-doc-action','link');
        await click('[data-tab=notes]');await click('#academic-workspace .aw-add');
        await page.fill('#aw-editor textarea','Benchmark note');
        await page.waitForSelector('[data-state=saved].aw-draft-status');
        metrics.note=await run('.aw-form-actions [type=submit]','save');
        metrics.remove=await run('#academic-workspace .aw-delete','delete');
        await click('#academic-workspace .aw-close');await click('[data-route=settings]');await click('[data-icon=backup]');
        const download=page.waitForEvent('download');
        metrics.export=await run('#premium-export','link');
        const path=await (await download).path();
        const backup=JSON.parse(readFileSync(path,'utf8'));
        if(linked)assert.equal(backup.version,8);
        // A real merge reopens the task with a strictly newer timestamp.
        const task=backup.personal.homework[0];
        task.done=false;task.updatedAt=new Date(Date.parse(task.updatedAt)+1).toISOString();
        const input=JSON.stringify(backup);
        const importPath='.vite/bench-input.json';writeFileSync(importPath,input);
        await page.evaluate(()=>startBench());
        await page.locator('#premium-file').setInputFiles(importPath);
        await page.waitForSelector('#bc-preview:not([hidden])',{timeout:60000});
        metrics.preview=await page.evaluate(()=>performance.now()-sample.start);
        metrics.import=await run('#bc-restore','restore');
        for(const key of ['toggle','note','remove','import'])assert.ok(metrics[key].commit,key);
        console.log(mb,i,Math.round(metrics.toggle.commit),Math.round(metrics.import.commit));
        results.push(metrics);
        writeFileSync(output,JSON.stringify({version,chromium:browser.version(),results},null,2)+'\n');
    }
    await ctx.close();
}
}finally{await browser.close();await server.close();}
