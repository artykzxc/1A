import {mkdirSync,readdirSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

// One column definition for CSV templates, import and JSON validation.
// Optional columns are present in the template but can be left empty.
export const tables={
    sources:'id label status',
    groups:'id name source',
    subjects:'id name credits icon tone details? source',
    assessments:'id subject form credits source',
    teachers:'id name source',
    rooms:'id name source',
    periods:'id type start end name? source',
    lessons:'id groups subject kind teacher? room? period weekday? weeks? date? start end source',
    events:'id groups subject kind teacher? assistant? room? period date start source',
    continuations:'id fromSemester fromSubject toSubject source',
    review:'id field note'
};
export const columns=table=>tables[table].replaceAll('?','').split(' ');
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const number=value=>typeof value==='string'&&/^(0|[1-9]\d*)$/.test(value)?Number(value):value;
const clean=value=>typeof value==='string'?value.trim().normalize('NFC'):value;

export function normalize(data){
    if(!plain(data))throw Error('Нужен объект пакета JSON');
    const pkg=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,clean(v)]));
    for(const k of ['format','revision','course','number'])pkg[k]=number(pkg[k]);
    if(plain(pkg.totals))pkg.totals=Object.fromEntries(Object.entries(pkg.totals).map(([k,v])=>[k,number(v)]));
    for(const table of Object.keys(tables)){
        if(!Array.isArray(pkg[table]))continue;
        pkg[table]=pkg[table].map(row=>{
            if(!plain(row))return row;
            const pairs=[];
            for(const [k,raw] of Object.entries(row)){
                let value=clean(raw);
                if((value===''||value==null)&&tables[table].split(' ').includes(k+'?'))continue;
                if(k==='groups'||k==='weeks'){
                    if(typeof value==='string')value=value.split(/\s+/);
                    if(Array.isArray(value))value=value.map(number);
                }else if(k==='credits'||k==='weekday'||(k==='id'&&table==='groups'))value=number(value);
                pairs.push([k,value]);
            }
            return Object.fromEntries(pairs);
        });
    }
    return pkg;
}

// Comma or Excel semicolon, UTF-8 BOM, escaped quotes and CRLF. Reject
// broken lines: guessing which column contains a group or date is unsafe.
export function parseTable(text,table){
    text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    const delimiter=text.split('\n',1)[0].includes(';')?';':',';
    const rows=[];
    let row=[],value='',quoted=false,closed=false,line=1;
    const bad=what=>{throw Error(table+'.csv, строка '+line+' · '+what);};
    for(let i=0;i<=text.length;i++){
        const c=text[i]??'\n';
        if(quoted){
            if(c==='"'){
                if(text[i+1]==='"'){value+='"';i++;}
                else {quoted=false;closed=true;}
            }else value+=c;
        }else if(c===delimiter||c==='\n'){
            row.push(value.trim());value='';closed=false;
            if(c==='\n'){
                if(row.some(Boolean))rows.push({cells:row,line});
                row=[];
            }
        }else if(closed)bad('символ после закрывающей кавычки');
        else if(c==='"'){
            if(value)bad('лишняя кавычка');
            quoted=true;
        }else value+=c;
        if(c==='\n')line++;
    }
    if(quoted)bad('незакрытая кавычка');
    const header=rows.shift()?.cells??[],expected=columns(table);
    if(header.length!==expected.length||expected.some(k=>!header.includes(k))){
        throw Error(table+'.csv · нужны ровно эти столбцы · '+expected.join(','));
    }
    return rows.map(({cells,line})=>{
        if(cells.length!==header.length)throw Error(table+'.csv, строка '+line+' · неверное число столбцов');
        return Object.fromEntries(header.map((key,i)=>[key,cells[i]]));
    });
}

const read=file=>readFileSync(file,'utf8').replace(/^\uFEFF/,'');
export const readJSON=file=>JSON.parse(read(file));
export const pretty=pkg=>JSON.stringify(pkg,null,2)+'\n';
export function readPackage(path){
    if(!statSync(path).isDirectory())return normalize(readJSON(path));
    const data=readJSON(join(path,'semester.json'));
    if(!plain(data))throw Error('Нужен объект semester.json');
    // A directory is either a complete JSON package or a metadata file
    // plus all the CSVs. Never silently prefer one version of a table.
    const keys=Object.keys(tables);
    for(const file of readdirSync(path)){
        if(/\.csv$/i.test(file)&&!keys.some(key=>file===key+'.csv'))throw Error('Неизвестная таблица · '+file);
    }
    for(const key of keys){
        const file=join(path,key+'.csv');
        if(statSync(file,{throwIfNoEntry:false})){
            if(Object.hasOwn(data,key))throw Error('Две версии '+key+' · выберите JSON или CSV');
            data[key]=parseTable(read(file),key);
        }
    }
    return normalize(data);
}
const cell=value=>{
    const raw=Array.isArray(value)?value.join(' '):String(value??'');
    return /[",;\r\n]/.test(raw)?'"'+raw.replaceAll('"','""')+'"':raw;
};
export function writeTemplate(dir,pkg,json=false){
    mkdirSync(dir);
    const meta={...pkg};
    if(!json)for(const key of Object.keys(tables)){
        const header=columns(key),rows=pkg[key].map(row=>header.map(k=>cell(row[k])).join(','));
        writeFileSync(join(dir,key+'.csv'),[header.join(','),...rows].join('\r\n')+'\r\n',{flag:'wx'});
        delete meta[key];
    }
    writeFileSync(join(dir,'semester.json'),pretty(meta),{flag:'wx'});
}
