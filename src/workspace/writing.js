import {icon} from '../ui/icons.js';
import {startLabel} from '../core/session-events.js';

// Both layouts use the same textarea, selection, draft session and form.
export function initWriting(dialog,form){
    const body=form.elements.body,scroll=dialog.querySelector('.aw-scroll');
    const expand=form.querySelector('.aw-expand'),due=form.querySelector('.aw-jump-due');
    const clock=icon('time');
    let offset=0;
    function setExpanded(on,focus=true){
        if(expanded()===on)return;
        if(on)offset=scroll.scrollTop;
        dialog.classList.toggle('aw-expanded',on);
        expand.setAttribute('aria-expanded',String(on));
        expand.setAttribute('aria-label',on?'Свернуть поле текста':'Развернуть поле текста');
        expand.replaceChildren(icon(on?'collapse':'expand'));
        scroll.scrollTop=on?0:offset;
        if(focus)body.focus({preventScroll:true});
    }
    const expanded=()=>dialog.classList.contains('aw-expanded');
    expand.append(icon('expand'));
    expand.onclick=()=>setExpanded(!expanded());
    due.onclick=()=>{
        setExpanded(false,false);
        const selected=form.querySelector('.aw-date input:checked,.aw-any-day[data-selected=true] input');
        if(!selected)return;
        selected.focus({preventScroll:true});
        selected.closest('label').scrollIntoView({block:'center'});
    };
    // Hidden invalid URL fields must become visible before native validation.
    form.addEventListener('invalid',()=>setExpanded(false,false),true);
    dialog.addEventListener('keydown',event=>{
        if(form.hidden||event.isComposing||event.repeat||event.key!=='Enter'||!(event.ctrlKey||event.metaKey))return;
        event.preventDefault();
        if(!dialog.querySelector('[type=submit]').disabled)form.requestSubmit();
    });
    return {
        expanded,collapse:(focus=false)=>setExpanded(false,focus),
        deadline({dueDate,dueLesson}){
            const date=dueDate&&new Date(dueDate+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'short'});
            const label=date?date+(dueLesson?' · '+startLabel(dueLesson):''):'Без срока';
            due.replaceChildren(clock,label);
            due.setAttribute('aria-label','Изменить срок · '+label);
        }
    };
}
