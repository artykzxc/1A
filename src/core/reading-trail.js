// Per-tab reading positions. Never serialize text, names, raw files or notes.
// Content IDs allow the same document to resume from any of its owners.
const key='1a:reading:1';
const limit=12;
const validId=id=>typeof id==='string'&&/^documents:[a-f0-9]{64}$/.test(id);

export function readingTrail(session){
    const recent=new Map();
    const valid=pos=>Number.isInteger(pos?.page)&&pos.page>=0&&Number.isFinite(pos.fraction)&&pos.fraction>=0&&pos.fraction<=1;
    try{
        const saved=JSON.parse(session?.getItem(key)??'[]');
        if(Array.isArray(saved))for(const item of saved.slice(-limit)){
            if(validId(item?.id)&&valid(item))recent.set(item.id,{page:item.page,fraction:item.fraction});
        }
    }catch{/* Private browsing may block session storage. Keep the in-memory trail. */}
    return {
        get(id,pages){
            const pos=recent.get(id);
            return pos?.page<pages?pos:null;
        },
        save(id,pos){
            if(!validId(id)||!valid(pos))return;
            recent.delete(id);
            if(pos.page||pos.fraction>.001)recent.set(id,{page:pos.page,fraction:pos.fraction});
            if(recent.size>limit)recent.delete(recent.keys().next().value);
            try{
                session?.setItem(key,JSON.stringify([...recent].map(([id,value])=>({id,...value}))));
            }catch{/* The reader remains usable even without space for preferences. */}
        }
    };
}

export function readingTarget(percent,pages){
    const offset=Math.max(0,Math.min(100,percent))*pages/100;
    const page=Math.min(Math.floor(offset),pages-1);
    return {page,fraction:offset-page};
}
