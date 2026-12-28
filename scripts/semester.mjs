import {parseArgs} from 'node:util';
import {writeFileSync} from 'node:fs';
import {readPackage,writeTemplate,pretty} from './semester/format.js';
import {readState,changePackage,current,compatibility,describeDiff,token,nextState,rollbackTarget} from './semester/state.js';
import {validate} from './semester/validate.js';

const help='npm run semester -- <команда>\n'+[
    'status',
    'init <новая-папка> [--from <пакет>] [--json]',
    'import <папка или JSON> --out <новый.json>',
    'validate <пакет> [--strict]',
    'diff | compat | dry-run <пакет>',
    'preview <пакет> [--build-only] [--fixture]',
    'activate <пакет> --confirm <ID@отпечаток> [--accept-warnings]',
    'rollback --confirm <активный-ID@отпечаток>'
].join('\n');
const allowed={
    status:[],init:['from','json'],import:['out'],validate:['strict'],diff:[],compat:[],
    'dry-run':[],preview:['build-only','fixture'],activate:['confirm','accept-warnings'],rollback:['confirm']
};
const report=({errors=[],pending=[],warnings=[]})=>{
    for(const msg of errors)console.error('ОШИБКА · '+msg);
    for(const msg of pending)console.log('ДО АКТИВАЦИИ · '+msg);
    for(const msg of warnings)console.log('ПРОВЕРИТЬ · '+msg);
};

async function preview(state,pkg,options){
    if(!pkg.subjects.length)throw Error('Для предпросмотра нужна хотя бы одна дисциплина');
    const fixture=pkg.status==='synthetic'||pkg.sources.some(row=>row.status==='synthetic');
    if(fixture!==!!options.fixture)throw Error('Для синтетических данных нужен --fixture. Для реальных уберите этот флаг.');
    const [{build,preview:serve},{applicationConfig}]=await Promise.all([import('vite'),import('../vite.config.js')]);
    const app=applicationConfig(nextState(state,pkg,true));
    const outDir=fixture?'.vite/semester-fixture':'.vite/semester-preview';
    await build({...app,configFile:false,logLevel:'warn',build:{...app.build,outDir}});
    console.log('Изолированная сборка · '+outDir+'. Активный пакет и dist не изменены.');
    if(options['build-only'])return;
    const server=await serve({configFile:false,base:app.base,build:{outDir},
        preview:{host:'127.0.0.1',port:fixture?4190:4189,strictPort:true}});
    server.printUrls();
}

async function run(){
    const flag={type:'boolean'},str={type:'string'};
    const {positionals,values:options}=parseArgs({allowPositionals:true,options:{
        from:str,json:flag,out:str,strict:flag,'build-only':flag,fixture:flag,confirm:str,'accept-warnings':flag,help:flag
    }});
    const [cmd,path]=positionals;
    if(options.help||!cmd){console.log(help);return;}
    if(!Object.hasOwn(allowed,cmd)||positionals.length!==(['status','rollback'].includes(cmd)?1:2)||
        Object.keys(options).some(key=>!allowed[cmd].includes(key)))throw Error(help);
    if(cmd==='init'){
        const pkg=readPackage(options.from??'academic/templates/blank.json');
        if(options.from&&validate(pkg).errors.length)throw Error('Проверьте --from командой validate');
        writeTemplate(path,pkg,options.json);
        console.log('Шаблон · '+path);return;
    }
    const root=process.cwd(),state=readState(root);
    if(cmd==='status'){
        const pkg=current(state);
        console.log('Активен · '+token(pkg)+' · дисциплин '+pkg.subjects.length+' · групп '+pkg.groups.length+
            ' · строк расписания '+pkg.lessons.length+'\nОткат · '+(rollbackTarget(root,state)??'нет предыдущего пакета'));
        return;
    }
    if(cmd==='rollback'){
        const restored=changePackage(root,{confirm:options.confirm});
        console.log('Восстановлен пакет · '+token(current(restored)));return;
    }
    const pkg=readPackage(path),review=validate(pkg);
    console.log('Пакет · '+token(pkg));
    if(cmd!=='diff'||review.errors.length)report(review);
    if(review.errors.length){process.exitCode=1;return;}
    if(cmd==='import'){
        if(!options.out)throw Error('Укажите --out <новый.json>');
        writeFileSync(options.out,pretty(pkg),{flag:'wx'});
        console.log('Подготовлен '+options.out+'. Активация не выполнялась.');return;
    }
    if(cmd==='validate'){
        if(options.strict&&review.pending.length)process.exitCode=1;
        console.log('Структура корректна · '+(review.pending.length?'только предпросмотр':'проверьте совместимость'));
        return;
    }
    if(cmd==='diff'||cmd==='dry-run')console.log(describeDiff(state,pkg).join('\n'));
    const compat=compatibility(state,pkg);
    report(compat);
    if(cmd==='diff')return;
    if(compat.errors.length){process.exitCode=1;return;}
    if(cmd==='preview')return preview(state,pkg,options);
    if(cmd==='activate'){
        const next=changePackage(root,{pkg,confirm:options.confirm,acceptWarnings:options['accept-warnings']});
        console.log('Локально активирован · '+token(current(next))+' · проверьте git diff и соберите PWA');return;
    }
    const ready=!review.pending.length;
    console.log('Совместимость проверена · '+(ready?'возможна явная активация':'активация заблокирована'));
    if(cmd==='dry-run'&&!ready)process.exitCode=1;
}
run().catch(error=>{console.error('Ошибка · '+error.message);process.exitCode=1;});
