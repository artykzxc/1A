// Small, local widgets. Order and visibility are independent of academic data.
export const WIDGET_IDS=Object.freeze(['quick','window','progress']);
export function normalizeLayout(value){
    const result=[], seen=new Set();
    if(Array.isArray(value))for(const entry of value){
        if(!entry||!WIDGET_IDS.includes(entry.id)||seen.has(entry.id))continue;
        seen.add(entry.id);result.push({id:entry.id,visible:typeof entry.visible==='boolean'?entry.visible:entry.id!=='progress'});
    }
    for(const id of WIDGET_IDS)if(!seen.has(id))result.push({id,visible:id!=='progress'});
    return result;
}
export function changeLayout(layout,id,operation){
    const next=normalizeLayout(layout),i=next.findIndex(x=>x.id===id);
    if(i<0)return next;
    if(operation==='toggle')next[i].visible=!next[i].visible;
    const j=i+(operation==='up'?-1:operation==='down'?1:0);
    if(j!==i&&j>=0&&j<next.length)[next[i],next[j]]=[next[j],next[i]];
    return next;
}
// Only gaps between today's actual teaching slots (not pre-class waiting, overnight or 10-minute breaks).
export function nextFreeWindow(slots,now=new Date()){
    const sorted=[...slots].sort((a,b)=>a.start-b.start);
    for(let i=1;i<sorted.length;i++){
        const previous=sorted[i-1],next=sorted[i],start=previous.end,end=next.start;
        if(previous.date!==next.date||end<=now||end-start<20*60000)continue;
        return {start,end,active:start<=now,minutes:Math.ceil((end-Math.max(+start,+now))/60000)};
    }
    return null;
}
export function completion(items){
    const active=items.filter(x=>!x.deleted),done=active.filter(x=>x.done).length;
    return {done,total:active.length,percent:active.length?Math.round(100*done/active.length):0};
}
