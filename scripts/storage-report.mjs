// Print the comparison from raw storage-benchmark.mjs runs (milliseconds).
import {existsSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const dir=process.argv[2]??'.vite';
const latest=process.argv[3]??(existsSync(dir+'/bench-p4.json')?'p4':'p3');
const versions=latest==='rc1'?['dev6','rc1']:latest==='p6'?['p5','p6']:latest==='p3'?['p2','p3']:['p3','p4'];
const [before,after]=versions.map(v=>JSON.parse(readFileSync(dir+'/bench-'+v+'.json')));
assert.equal(before.chromium,after.chromium);
const sizes=[0,5,20];
function samples(data,mb,op){
    const rows=data.results.filter(r=>r.mb===mb);
    assert.ok(rows.length);
    if(op==='toggle')return rows.flatMap(r=>r.toggleSeries);
    if(op==='total')return rows.map(r=>({duration:r.preview+r.import.visual}));
    return op?rows.map(r=>r[op]).filter(Boolean):rows;
}
function stat(rows,key,mode){
    if(!rows.length)return '—';
    const values=rows.map(r=>r[key]).sort((a,b)=>a-b);
    assert.ok(values.every(Number.isFinite));
    const n=values.length;
    const result=mode==='max'?values[n-1]:mode==='p95'?values[Math.ceil(.95*n)-1]:
        (values[Math.floor((n-1)/2)]+values[Math.floor(n/2)])/2;
    return Number(result.toFixed(1));
}
console.log('| Измерение, мс | 0 МБ | 5 МБ | 20 МБ |\n| --- | ---: | ---: | ---: |');
for(const [title,op,key,mode] of [
    ['Первый запуск, один замер',null,'initial'],
    ['Повторный запуск',null,'boot'],
    ['Экран заданий','tasks','visual'],
    ['Статус, возможность отрисовки','toggle','response'],
    ['Статус, подтверждение','toggle','commit'],
    ['Статус, подтверждение p95','toggle','commit','p95'],
    ['Статус, максимум','toggle','commit','max'],
    ['Статус, видимый результат','toggle','visual'],
    ['Статус, видимый результат p95','toggle','visual','p95'],
    ['Дисциплина','subject','visual'],
    ['Файл, готовность скачивания','file','link'],
    ['Заметка, подтверждение','note','commit'],
    ['Заметка, видимый результат','note','visual'],
    ['Удаление, подтверждение','remove','commit'],
    ['Удаление, видимый результат','remove','visual'],
    ['Экспорт, готовность скачивания','export','link'],
    ['Выбор копии до предпросмотра',null,'preview'],
    ['Импорт от подтверждения до записи','import','commit'],
    ['Импорт вместе с просмотром до результата','total','duration']
]){
    const cells=sizes.map(mb=>{
        const a=samples(before,mb,op),b=samples(after,mb,op);
        assert.equal(a.length,b.length);
        return a.length?stat(a,key,mode)+' → '+stat(b,key,mode):'—';
    });
    console.log('| '+[title,...cells].join(' | ')+' |');
}
const extra=dir+'/bench-p4-linked.json';
if(latest==='p4'&&existsSync(extra)){
    const linked=JSON.parse(readFileSync(extra));
    assert.equal(after.chromium,linked.chromium);
    console.log('\n| Задание с четырьмя ссылками, мс | 0 МБ | 5 МБ | 20 МБ |\n| --- | ---: | ---: | ---: |');
    for(const [title,op,key,mode] of [
        ['Статус, подтверждение','toggle','commit'],
        ['Статус, подтверждение p95','toggle','commit','p95'],
        ['Статус, максимум','toggle','commit','max'],
        ['Статус, видимый результат','toggle','visual'],
        ['Материал и его использования','usage','visual'],
        ['Экспорт v8','export','link'],
        ['Импорт v8 с просмотром','total','duration']
    ]){
        const cells=sizes.map(mb=>{
            const rows=samples(linked,mb,op);
            assert.equal(rows.length,samples(after,mb,op==='usage'?'subject':op).length);
            return stat(rows,key,mode);
        });
        console.log('| '+[title,...cells].join(' | ')+' |');
    }
}
