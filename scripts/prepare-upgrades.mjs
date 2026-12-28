// Rebuild historical app shells from the local git object database only.
// Always use this checkout's Vite and dependencies for a like-for-like run.
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';

const targets=[
    ['v3.0.1','v301-flow'],['a13cc5f','p3-flow'],['797f3ee','p4-flow'],
    ['2501ad1','p5-flow'],['a6e52fd','p6-flow'],['v4.0.2','v402-flow']
];
mkdirSync('.vite',{recursive:true});
for(const [ref,out] of targets){
    const result=resolve('.vite',out);
    if(existsSync(result+'/sw.js')){
        console.log('Existing local build',out);
        continue;
    }
    const work=mkdtempSync(resolve('.vite','fixture-'));
    try{
        const paths=['src','scripts','public','index.html','package.json','vite.config.js'];
        if(['a6e52fd','v4.0.2'].includes(ref))paths.push('docs/1a-winter-session-2027.json');
        const input=execFileSync('git',['archive',ref,...paths],{maxBuffer:32*1024*1024});
        execFileSync('tar',['-x','-C',work],{input});
        execFileSync(process.execPath,[resolve('node_modules/vite/bin/vite.js'),'build','--outDir',result],
            {cwd:work,stdio:'inherit'});
    }finally{
        // Only our unique temporary source directory, never a user checkout.
        rmSync(work,{recursive:true,force:true});
    }
}
