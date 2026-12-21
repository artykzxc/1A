import {expect} from '@playwright/test';
const at=(page,time)=>page.clock.setFixedTime(new Date('2026-12-'+time+'+06:00'));
const route=(page,screen)=>page.locator('[data-route='+screen+']').tap();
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

export {at,route,start,shot};
