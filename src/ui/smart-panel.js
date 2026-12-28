import {formatCountdown} from '../core/chronos.js';
import {formatSessionCountdown,sessionKinds,sessionLabel,shortDate} from '../core/session-events.js';
import {icon} from './icons.js';

const states={live:'Сейчас',break:'Перемена',window:'Свободное окно',before:'До занятий',finished:'День завершён',weekend:'Выходной',rest:'Свободный день',empty:'Нет занятий'};
const clock=date=>date.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
const slotLabel=s=>s.start.toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'short'})+' · '+clock(s.start)+'–'+clock(s.end);
function describe(button,value){
    if(button.getAttribute('aria-label')!==value)button.setAttribute('aria-label',value);
}
const put=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
function setProgress(track,fill,value){
    const v=String(Math.round(value));
    if(track.getAttribute('aria-valuenow')!==v)track.setAttribute('aria-valuenow',v);
    if(fill instanceof SVGElement){
        const offset=(100-value).toFixed(2);
        if(fill.getAttribute('stroke-dashoffset')!==offset)fill.setAttribute('stroke-dashoffset',offset);
    }else{
        const width=value.toFixed(2)+'%';
        if(fill.style.width!==width)fill.style.width=width;
    }
}

export function createSmartPanel({subjects,kinds,workspace,personal,ready}){
    const get=id=>document.getElementById('smart-'+id);
    const panel=get('panel'),open=get('open'),capture=get('capture');
    const following=get('following');
    const bind=(button,slot)=>{
        const lesson=JSON.stringify(slot.block);
        if(button.dataset.lesson!==lesson)button.dataset.lesson=lesson;
        if(button.dataset.workspaceSubject!==slot.item.s)button.dataset.workspaceSubject=slot.item.s;
    };
    capture.append(icon('notes'));
    capture.addEventListener('click',()=>workspace.capture(capture));
    const enabled=()=>{capture.disabled=personal.status==='recovery';};
    ready.then(()=>{enabled();personal.subscribe(enabled);});

    function paintSession({mode,focus,starting,previous,seconds,date}){
        if(panel.dataset.state!==mode)panel.dataset.state=mode;
        const event=focus??previous;
        if(panel.dataset.kind!==event.kind)panel.dataset.kind=event.kind;
        put(get('state'),starting?'Начало по графику':focus?'Далее':'Новых дат нет');
        put(get('kind'),sessionKinds[event.kind]);
        put(get('time'),starting?event.time:focus?formatSessionCountdown(seconds):shortDate(event.date));
        put(get('label'),starting?'Бишкек':focus?'до начала':'последняя дата');
        get('track').hidden=true;
        get('day-count').closest('.smart-day').hidden=true;
        following.hidden=true;
        delete following.dataset.lesson;delete following.dataset.workspaceSubject;
        open.hidden=false;
        bind(open,{block:event.reference,item:{s:event.subject}});
        put(get('name'),event.name);
        put(get('sub'),(event.date===date?'Сегодня · ':'')+sessionLabel(event));
        get('room').classList.remove('room-change');
        const room=event.room?'ауд. '+event.room:'Ауд. уточнить';
        put(get('room'),room);
        describe(open,[event.name,sessionKinds[event.kind],sessionLabel(event),'Бишкек',room,'открыть дисциплину'].join(' · '));
    }
    function paint(ctx){
        if(ctx.session){paintSession(ctx);return;}
        const {mode,current,focus,next,transition:move,gap,total,done}=ctx;
        if(panel.dataset.state!==mode)panel.dataset.state=mode;
        const transfer=move?.change?move.from+' → '+move.to:null;
        put(get('state'),states[mode]);
        put(get('label'),!focus?'Нет ближайших занятий':current?current.item.lessonId?'до конца занятия':'до конца часа':'до начала');
        put(get('time'),formatCountdown(ctx.seconds));
        get('track').hidden=!current;
        setProgress(get('track'),get('progress'),ctx.slotProgress);
        open.hidden=!focus;
        if(focus){
            const {item}=focus,room=focus.room||'уточнить';
            const slot=slotLabel(focus);
            bind(open,focus);
            if(panel.dataset.kind!==item.k)panel.dataset.kind=item.k;
            put(get('kind'),focus.date!==ctx.date?'':gap&&move.change?'Смена аудитории':gap&&move.continuation?'Продолжение':kinds[item.k]);
            put(get('name'),subjects[item.s]);
            put(get('sub'),gap?'Далее · '+clock(focus.start):slot);
            put(get('room'),gap&&transfer?transfer:'ауд. '+room);
            get('room').classList.toggle('room-change',!!gap&&!!transfer);
            const place=gap&&transfer?'из аудитории '+move.from+' в '+room:'ауд. '+room;
            describe(open,subjects[item.s]+' · '+kinds[item.k]+' · '+slot+' · '+place+' · открыть дисциплину');
        }else{
            delete panel.dataset.kind;delete open.dataset.workspaceSubject;delete open.dataset.lesson;
            put(get('kind'),'');
        }
        following.hidden=!current||!next;
        if(current&&next){
            bind(following,next);
            const room=next.room||'уточнить';
            const when=next.date===ctx.date?clock(next.start):slotLabel(next);
            put(get('following-time'),'Далее · '+when);
            const kind={'л':'лекции','с':'семинара','я':'занятия'}[next.item.k];
            put(get('following-name'),move?.continuation?'Продолжение '+kind:subjects[next.item.s]+' · '+kinds[next.item.k]);
            put(get('following-room'),transfer||(move?.continuation?'Здесь · ':'ауд. ')+room);
            following.classList.toggle('has-transfer',!!transfer);
            const place=transfer?'из аудитории '+move.from+' в '+room:'ауд. '+room;
            describe(following,'Далее · '+when+' · '+subjects[next.item.s]+' · '+kinds[next.item.k]+' · '+place+' · открыть дисциплину');
        }else{
            delete following.dataset.lesson;delete following.dataset.workspaceSubject;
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
