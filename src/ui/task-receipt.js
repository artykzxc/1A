import {icon} from './icons.js';

// One short-lived acknowledgement, outside the list that changes after a
// commit. Keep the revision returned by the store, never a fresh one on undo.
export function taskReceipt(footer){
    const panel=document.createElement('aside');
    panel.className=footer?'aw-receipt flow-receipt':'task-receipt flow-receipt';
    panel.hidden=true;
    panel.innerHTML='<span role="status" aria-atomic="true"></span><button type="button" class="receipt-undo">Отменить</button><button type="button" class="receipt-close" aria-label="Скрыть сообщение"></button>';
    const message=panel.firstElementChild,undo=panel.querySelector('.receipt-undo'),close=panel.querySelector('.receipt-close');
    close.append(icon('close'));
    if(footer)footer.prepend(panel);
    else document.body.append(panel);
    let timer=0;
    function clear(){
        clearTimeout(timer);
        panel.hidden=true;undo.onclick=null;message.textContent='';
    }
    function expire(){
        if(panel.contains(document.activeElement)||panel.hidden)return;
        clear();
    }
    close.onclick=clear;
    panel.addEventListener('focusin',()=>clearTimeout(timer));
    panel.addEventListener('focusout',()=>{if(!panel.hidden)timer=setTimeout(expire,8000);});
    if(!footer){
        document.addEventListener('1a:screenchange',clear);
        document.addEventListener('toggle',event=>{
            if(event.target.matches('dialog[open]'))clear();
        },true);
    }
    function show(text,revert,error=false){
        clear();
        if(!footer&&(document.documentElement.dataset.screen!=='tasks'||document.querySelector('dialog[open]')))return;
        panel.hidden=false;
        panel.dataset.error=String(error);
        message.textContent=text;
        undo.hidden=!revert;
        undo.onclick=revert??null;
        timer=setTimeout(expire,revert||error?8000:2600);
    }
    return {
        clear,
        confirmed(result,revert){
            show(result.done?'Задание выполнено':'Снова в активных',revert&&(()=>revert(result)));
            return panel;
        },
        failed(error,reversing){
            const reason=error?.message||'Не удалось сохранить задание';
            show(reversing?'Не удалось отменить. '+reason:reason,null,true);
            return panel;
        }
    };
}
