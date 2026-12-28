import {icon} from './icons.js';
import {sessionDate,sessionLabel,sessionKinds,shortDate} from '../core/session-events.js';
import {slideCards} from '../engines/motion.js';

const el=id=>document.getElementById(id);
const node=(tag,cls,text)=>{
    const n=document.createElement(tag);n.className=cls;
    if(text)n.textContent=text;
    return n;
};
const button=(cls,fn)=>{
    const b=node('button',cls);b.type='button';b.onclick=fn;return b;
};
const dateLabel=iso=>new Date(iso+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long'});
const dateRange=dates=>{
    if(!dates.length)return '';
    const first=dates[0],last=dates.at(-1);
    const from=first.slice(0,7)===last.slice(0,7)?Number(first.slice(-2)):dateLabel(first);
    return (first===last?'':from+'–')+dateLabel(last)+' '+last.slice(0,4);
};
const weekday=date=>new Date(date+'T12:00:00').toLocaleDateString('ru-RU',{weekday:'short'});

// Date navigation is independent of the live Chronos clock. There are no
// weekly repetitions and the day without published events stays reachable.
export function createWinterView({winter,session,context,render,sound}){
    const dates=winter.dates,rail=el('winter-dates'),toggle=el('winter-whole'),heading=el('winter-date');
    const range=dateRange(dates);
    rail.setAttribute('aria-label',range||'Дни сессии');
    let date,whole=false,stamp='',signature='',centred='';
    const clamp=iso=>iso<dates[0]?dates[0]:iso>dates.at(-1)?dates.at(-1):iso;
    const toToday=()=>select(clamp(sessionDate()));
    function sync(now=new Date(),reset=false){
        const today=sessionDate(now);
        if(!reset&&stamp===today)return;
        stamp=today;date=clamp(stamp);whole=false;signature='';centred='';
    }
    sync();
    function select(iso,fromList=false){
        if(!iso)return;
        if(iso!==date||whole){
            slideCards('day',iso<date?'prev':'next');
            sound('day');
        }
        date=iso;whole=false;centred='';
        render();
        if(fromList){
            heading.focus({preventScroll:true});
            window.scrollTo({top:0,behavior:'instant'});
        }
    }
    function advance(delta){
        const target=dates[dates.indexOf(date)+delta];
        if(whole||!target)return false;
        select(target);
        return true;
    }
    heading.onclick=toToday;
    toggle.onclick=()=>{whole=!whole;sound('filter');slideCards('filter');render();};
    el('winter-controls').querySelector('summary').prepend(icon('info'));
    const guide=node('div','ws-rail-guide');
    guide.setAttribute('aria-hidden','true');
    const thumb=node('i','');
    guide.append(thumb);
    rail.after(guide);
    function paintGuide(){
        const width=rail.clientWidth,total=rail.scrollWidth;
        guide.hidden=!width||total<=width;
        if(guide.hidden)return;
        thumb.style.width=(100*width/total)+'%';
        thumb.style.transform='translateX('+100*rail.scrollLeft/width+'%)';
    }
    rail.addEventListener('scroll',paintGuide,{passive:true});
    if(window.ResizeObserver)new ResizeObserver(paintGuide).observe(rail);
    for(const iso of dates){
        const b=button('',()=>select(iso));
        b.dataset.date=iso;
        b.append(node('span','',weekday(iso)),node('strong','',iso.slice(-2)));
        b.append(node('span','ws-marks'));
        rail.append(b);
    }
    function showDate(){
        if(whole||centred===date||!rail.clientWidth)return;
        const active=rail.querySelector('[aria-pressed=true]');
        if(!active)return;
        rail.scrollLeft+=active.getBoundingClientRect().left-rail.getBoundingClientRect().left-(rail.clientWidth-active.offsetWidth)/2;
        centred=date;
        paintGuide();
    }
    function openEvent(event){
        const b=button('ws-primary');
        b.dataset.workspaceSubject=event.subject;
        b.dataset.returnKey='event:'+event.id;
        b.dataset.deadlineTarget=event.id;
        b.dataset.lesson=JSON.stringify(event.reference);
        const clock=node('span','ws-time',event.time);
        const caption=node('span','ws-type');
        caption.append(icon(event.kind),node('span','',sessionKinds[event.kind]));
        const line=node('span','ws-line');
        line.append(clock,caption);
        const room=node('span','ws-room',event.room?'Ауд. '+event.room:'Ауд. уточнить');
        room.dataset.published=String(!!event.room);
        line.append(room);
        const name=node('strong','ws-name',event.name);
        name.append(icon('next'));
        const meta=node('span','ws-meta');
        if(event.kind==='exam'&&event.examiner)meta.append(node('span','','Экзаменатор · '+event.examiner));
        for(const cls of ['aw-due-badge','aw-badge']){
            const badge=node('small',cls);badge.hidden=true;meta.append(badge);
        }
        b.append(line,name,meta);
        return b;
    }
    function dayCard(event,live){
        const card=node('article','ws-card '+event.kind);
        card.dataset.state=live.starting===event?'start':live.next===event?'next':event.at<=(live.previous?.at??0)?'past':'';
        const pair=session().pair(event.subject);
        const other=event.kind==='exam'?pair.consultation:pair.exam;
        const open=openEvent(event);
        if(card.dataset.state==='past')open.querySelector('.ws-meta').prepend(node('span','','Время начала прошло'));
        card.append(open);
        if(other){
            const jump=button('ws-jump',()=>select(other.date,true));
            jump.append(icon(other.kind),node('span','',sessionKinds[other.kind]),node('strong','',sessionLabel(other)),icon('next'));
            card.append(jump);
        }
        return card;
    }
    function pairCard({exam,consultation}){
        const card=node('article','ws-card ws-pair');
        const title=button('ws-name');
        const main=exam??consultation;
        title.dataset.workspaceSubject=main.subject;
        title.dataset.returnKey='pair:'+main.subject;
        title.append(main.name,icon('next'));
        card.append(title);
        for(const event of [consultation,exam].filter(Boolean)){
            const b=button('ws-point '+event.kind,()=>select(event.date,true));
            b.dataset.date=event.date;
            b.append(node('span','',sessionKinds[event.kind]),node('strong','',sessionLabel(event)));
            card.append(b);
        }
        return card;
    }
    function paint(now=new Date()){
        const period=session(),live=context.live(now);
        const key=[date,whole,live.group,live.date,live.starting?.id,live.next?.id].join('|');
        // A clock tick must not drag the rail back while the student is
        // exploring later dates. Only centre after an explicit selection.
        if(key===signature){showDate();return;}
        signature=key;
        const same=date===live.date;
        rail.hidden=whole;
        guide.hidden=whole;
        for(const b of rail.children){
            if(b.dataset.group!==String(live.group)){
                const events=period.on(b.dataset.date);
                b.querySelector('.ws-marks').replaceChildren(...events.map(e=>node('i',e.kind)));
                b.setAttribute('aria-label',dateLabel(b.dataset.date)+' · '+(events.map(e=>sessionKinds[e.kind]).join(', ')||'нет событий'));
                b.dataset.group=String(live.group);
            }
            b.setAttribute('aria-pressed',String(b.dataset.date===date));
            if(b.dataset.date===live.date)b.setAttribute('aria-current','date');
            else b.removeAttribute('aria-current');
        }
        heading.textContent=whole?range:dateLabel(date)+' · '+(same?'сегодня':weekday(date));
        heading.title='Вернуться к текущей или ближайшей дате графика';
        if(!whole&&date!==clamp(stamp))heading.append(icon('today'));
        heading.setAttribute('aria-label',heading.textContent+' · '+heading.title);
        toggle.setAttribute('aria-pressed',String(whole));
        toggle.replaceChildren(icon(whole?'calendar':'widgets'),whole?'По дням':'Вся сессия');
        const list=el('list'),fragment=document.createDocumentFragment();
        if(whole){
            for(const pair of period.pairs)fragment.append(pairCard(pair));
        }else{
            const {events}=context.view(date,now);
            for(const event of events)fragment.append(dayCard(event,live));
            if(!events.length){
                const empty=node('div','ws-empty','На эту дату в графике событий нет.');
                const next=period.events.find(e=>e.date>date);
                if(next){
                    const b=button('ws-jump',()=>select(next.date));
                    b.append('Далее · '+shortDate(next.date)+' · '+next.name,icon('next'));empty.append(b);
                }
                fragment.append(empty);
            }
        }
        const share=button('share-btn');share.id='share-btn';share.textContent='Поделиться расписанием';
        share.dataset.returnKey='export-day';
        fragment.append(share);
        const focused=list.contains(document.activeElement)?document.activeElement?.dataset.returnKey:null;
        list.replaceChildren(fragment);
        if(focused)[...list.querySelectorAll('[data-return-key]')].find(el=>el.dataset.returnKey===focused)?.focus({preventScroll:true});
        showDate();
    }
    return {sync,paint,advance,toToday,range,get date(){return date;},get whole(){return whole;}};
}
