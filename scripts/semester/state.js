import {createHash} from 'node:crypto';
import {closeSync,existsSync,fsyncSync,mkdirSync,openSync,readFileSync,renameSync,unlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {S,E,T} from '../../src/data/semesters/semester-03.js';
import {pretty,readJSON} from './format.js';
import {validate} from './validate.js';

export const legacy={id:'2026-2027-03',revision:0,
    subjects:Object.entries(S).map(([id,name])=>({id,name})),lessons:E,
    groups:[{id:1,name:'ПИоч-1-25'},{id:2,name:'ПИоч-2-25'}],
    teachers:Object.entries(T).map(([id,name])=>({id,name}))};
export const current=state=>state.package??legacy;
const sum=bytes=>createHash('sha256').update(bytes).digest('hex');
export const token=pkg=>pkg.id+'@'+sum(pretty(pkg)).slice(0,12);
const hex=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const active=root=>join(root,'src/data/active.json');
const history=(root,key)=>join(root,'academic/history',key+'.json');
const labels=pkg=>Object.fromEntries(pkg.subjects.map(s=>[s.id,s.name]));
const catalogOf=state=>{
    const pkg=current(state);
    return {...state.catalog,[pkg.id]:{...state.catalog?.[pkg.id],...labels(pkg)}};
};

export function compatibility(state,pkg){
    const old=current(state),catalog=catalogOf(state),errors=[],warnings=[];
    const names=labels(pkg);
    if(pkg.id===legacy.id)errors.push('Исходный III семестр зарезервирован. Для возврата используйте rollback.');
    if(pkg.id===old.id){
        if(pkg.revision<=old.revision)errors.push('Увеличьте revision для исправления действующего пакета');
        for(const row of [...old.lessons,...(old.events??[])]){
            const updated=[...pkg.lessons,...pkg.events].find(r=>r.id===row.id);
            if(updated&&(row.subject!==updated.subject||row.kind!==updated.kind))errors.push('Изменено назначение ID занятия '+row.id);
        }
        for(const row of old.groups)if(!pkg.groups.some(g=>g.id===row.id&&g.name===row.name))
            warnings.push('Группа изменилась · '+row.name+' · проверьте ID, старые ссылки сохранятся');
    }else{
        if(pkg.id<old.id||pkg.number<=old.number)errors.push('Для предыдущего семестра используйте rollback');
        if(old.calendar?.end&&pkg.calendar.start&&pkg.calendar.start<=old.calendar.end)
            errors.push('Границы нового семестра пересекаются с действующим календарём');
    }
    for(const [id,name] of Object.entries(catalog[pkg.id]??{})){
        if(!Object.hasOwn(names,id))errors.push('Сохраните дисциплину '+id+' для персональных записей, даже без занятий');
        else if(name!==names[id])warnings.push('Переименование '+id+' · '+name+' → '+names[id]+'. Убедитесь, что это та же дисциплина.');
    }
    for(const row of pkg.continuations){
        if(!Object.hasOwn(catalog[row.fromSemester]??{},row.fromSubject))errors.push('Неизвестный источник продолжения '+row.fromSemester+'/'+row.fromSubject);
    }
    if(old.id!==pkg.id)for(const s of old.subjects){
        if(names[s.id]&&!pkg.continuations.some(c=>c.fromSemester===old.id&&c.fromSubject===s.id&&c.toSubject===s.id))
            errors.push('Повтор кода '+s.id+' · укажите продолжение в continuations или дайте другой ID');
    }
    return {errors,warnings};
}

export function describeDiff(state,pkg){
    const old=current(state),lines=[token(old)+' → '+token(pkg)];
    for(const key of ['subjects','groups','teachers','rooms','periods','lessons','events','assessments','sources','continuations']){
        const a=old[key]??[],b=pkg[key];
        if(a.some(x=>!x.id))lines.push(key+' · '+a.length+' → '+b.length);
        const before=new Map(a.filter(row=>row.id).map(row=>[row.id,row])),after=new Map(b.map(row=>[row.id,row]));
        const describe=row=>[row.id,row.name??row.label??row.subject??row.type,row.form,row.kind,
            row.groups&&'гр. '+row.groups.join('+'),row.date??(row.weekday?'день '+row.weekday:''),
            row.weeks&&'нед. '+row.weeks.join(','),row.start,row.end,row.teacher,row.room].filter(Boolean).join(' ');
        for(const [id,row] of before)if(!after.has(id))lines.push('− '+key+' · '+describe(row));
        for(const [id,row] of after){
            const prior=before.get(id);
            if(!prior)lines.push('+ '+key+' · '+describe(row));
            else for(const k of new Set([...Object.keys(prior),...Object.keys(row)])){
                if(JSON.stringify(prior[k])!==JSON.stringify(row[k]))lines.push('~ '+key+'/'+id+' '+k+' · '+(prior[k]??'—')+' → '+(row[k]??'—'));
            }
        }
    }
    for(const key of ['updated','calendar','sessionTitle','totals','program','institution','status','review']){
        if(JSON.stringify(old[key])!==JSON.stringify(pkg[key]))lines.push('~ '+key+' · '+JSON.stringify(old[key]??null)+' → '+JSON.stringify(pkg[key]));
    }
    for(const c of pkg.continuations)lines.push('↳ '+c.fromSemester+' / '+c.fromSubject+' → '+c.toSubject+' · без переноса записей');
    return lines;
}

function assertReady(pkg){
    const review=validate(pkg);
    if(review.errors.length||review.pending.length)throw Error('Активация заблокирована · '+[...review.errors,...review.pending].join('\n'));
    return review;
}
function verify(state){
    if(state.format!==1||state.preview||!('package' in state)||!(state.previous===null||hex(state.previous)))throw Error('Неверный указатель активного пакета');
    const {digest,...body}=state;
    if(digest===null){
        if(state.package!==null||state.previous!==null||state.catalog)throw Error('Нет контрольной суммы');
    }else if(digest!==sum(pretty(body)))throw Error('Контрольная сумма пакета не совпала. Проверьте active.json.');
    if(state.package!==null)assertReady(state.package);
    return state;
}
export const readState=(root=process.cwd())=>verify(readJSON(active(root)));
export const rollbackTarget=(root,state)=>state.previous?token(current(previousState(root,state))):null;
export function nextState(state,pkg,preview=false){
    const body={format:1,package:pkg,previous:sum(pretty(state)),catalog:catalogOf(state)};
    return {...body,digest:sum(pretty(body)),...(preview?{preview:true}:{})};
}

function previousState(root,state){
    if(!state.previous)throw Error('Предыдущего пакета нет');
    const bytes=readFileSync(history(root,state.previous));
    if(sum(bytes)!==state.previous)throw Error('Повреждена копия предыдущего пакета');
    return verify(JSON.parse(bytes));
}

// One atomic pointer, immutable snapshots, no edits to the developer's
// source CSV/JSON and no browser storage operations. Re-read inside the lock.
export function changePackage(root,{pkg,confirm,acceptWarnings=false}){
    const file=active(root),lock=file+'.lock';
    const fd=openSync(lock,'wx');
    let renamed=false;
    try{
        const state=readState(root);
        const expected=token(pkg??current(state));
        if(confirm!==expected)throw Error('Сначала проверьте изменения. Для подтверждения укажите --confirm '+expected);
        let next;
        if(pkg){
            const review=assertReady(pkg),compat=compatibility(state,pkg);
            if(compat.errors.length)throw Error(compat.errors.join('\n'));
            const warnings=[...review.warnings,...compat.warnings];
            if(warnings.length&&!acceptWarnings)throw Error(warnings.join('\n')+'\nПосле проверки добавьте --accept-warnings');
            next=nextState(state,pkg);
        }else{
            const previous=previousState(root,state);
            // Retain the public subject dictionary even on rollback. This
            // keeps backups readable for records saved after the switch.
            const body={format:1,package:previous.package,previous:previous.previous,catalog:catalogOf(state)};
            next={...body,digest:sum(pretty(body))};
        }
        verify(next);
        mkdirSync(join(root,'academic/history'),{recursive:true});
        const key=sum(pretty(state)),saved=history(root,key);
        if(!existsSync(saved))writeFileSync(saved,pretty(state),{flag:'wx',flush:true});
        if(sum(readFileSync(saved))!==key)throw Error('Не удалось проверить копию для отката');
        writeFileSync(fd,pretty(next));
        fsyncSync(fd);
        verify(readJSON(lock));
        renameSync(lock,file);renamed=true;
        return next;
    }finally{
        closeSync(fd);
        if(!renamed)unlinkSync(lock);
    }
}
