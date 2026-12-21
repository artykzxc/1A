import {formatCountdown} from '../core/chronos.js';
import {icon} from './icons.js';

const states={live:'Сейчас',break:'Перемена',window:'Свободное окно',before:'До занятий',finished:'День завершён',weekend:'Выходной',rest:'Свободный день',empty:'Нет занятий'};
const clock=date=>date.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
const slotLabel=s=>s.start.toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'short'})+' · '+clock(s.start)+'–'+clock(s.end);
const put=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
function setProgress(track,fill,value){
    const v=String(Math.round(value));
    if(track.getAttribute('aria-valuenow')!==v)track.setAttribute('aria-valuenow',v);
    const width=value.toFixed(2)+'%';
    if(fill.style.width!==width)fill.style.width=width;
}

export function createSmartPanel({subjects,kinds,workspace,personal,ready}){
    const get=id=>document.getElementById('smart-'+id);
    const panel=get('panel'),open=get('open'),capture=get('capture');
    capture.append(icon('notes'));
    capture.addEventListener('click',()=>workspace.capture(capture));
    const enabled=()=>{capture.disabled=personal.status==='recovery';};
    ready.then(()=>{enabled();personal.subscribe(enabled);});

    function paint(ctx){
        const {mode,current,focus,next,transition:move,gap,total,done}=ctx;
        if(panel.dataset.state!==mode)panel.dataset.state=mode;
        const transfer=move?.change?move.from+' → '+move.to:null;
        put(get('state'),states[mode]);
        put(get('label'),!focus?'Нет ближайших занятий':current?'до конца часа':mode==='finished'?'до следующего дня':'до начала');
        put(get('time'),formatCountdown(ctx.seconds));
        get('track').hidden=!current;
        setProgress(get('track'),get('progress'),ctx.slotProgress);
        open.hidden=!focus;
        if(focus){
            const {item,room}=focus;
            const slot=slotLabel(focus);
            const lesson=JSON.stringify(focus.block);
            if(open.dataset.lesson!==lesson)open.dataset.lesson=lesson;
            if(panel.dataset.kind!==item.k)panel.dataset.kind=item.k;
            put(get('kind'),gap&&move.change?'Смена аудитории':gap&&move.continuation?'Продолжение':kinds[item.k]);
            put(get('name'),subjects[item.s]);
            put(get('sub'),gap?'Далее · '+clock(focus.start):slot);
            put(get('room'),gap&&transfer?transfer:'ауд. '+room);
            get('room').classList.toggle('room-change',!!gap&&!!transfer);
            const label=subjects[item.s]+' · '+slot+' · ауд. '+room+' · открыть дисциплину';
            if(open.getAttribute('aria-label')!==label)open.setAttribute('aria-label',label);
            if(open.dataset.workspaceSubject!==item.s)open.dataset.workspaceSubject=item.s;
        }else{
            delete panel.dataset.kind;delete open.dataset.workspaceSubject;delete open.dataset.lesson;
            put(get('kind'),'');
        }
        get('following').hidden=!current||!next;
        if(current&&next){
            const when=next.date===ctx.date?clock(next.start):slotLabel(next);
            put(get('following-time'),'Далее · '+when);
            const kind={'л':'лекции','с':'семинара','я':'занятия'}[next.item.k];
            put(get('following-name'),move?.continuation?'Продолжение '+kind:subjects[next.item.s]+' · '+kinds[next.item.k]);
            put(get('following-room'),transfer||(move?.continuation?'Здесь · ':'ауд. ')+next.room);
        }
        get('day-count').closest('.smart-day').hidden=!total;
        put(get('day-count'),done+'/'+total);
        put(get('detail'),total?'Учебные слоты сегодня':'Сегодня нет активных занятий');
        const minutes=ctx.remainingMinutes;
        put(get('remaining'),minutes?`Осталось ${Math.floor(minutes/60)?Math.floor(minutes/60)+' ч ':''}${minutes%60} мин занятий`:'Нет оставшихся занятий');
        setProgress(get('day-track'),get('day-progress'),ctx.dayProgress);
    }
    return {paint,target:ctx=>ctx.gap&&ctx.transition.change?get('room'):panel};
}
