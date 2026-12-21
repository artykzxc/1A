// A notification can replace a card while its dialog is open. Resolve only
// inside the originating screen, record and control, even for shared files.
export function returnPoint(source){
    if(!source)return ()=>false;
    const scope=source.closest('dialog,.app-screen')??document;
    const owner=source.closest('[data-record-id],[data-task-id]');
    const ownerId=owner?.dataset.recordId??owner?.dataset.taskId;
    const key=source.dataset.returnKey;
    return ()=>{
        if(scope!==document&&scope.closest('[hidden],dialog:not([open])'))return false;
        if(source.isConnected)return focusHere(source);
        if(!key)return false;
        const root=ownerId?[...scope.querySelectorAll('[data-record-id],[data-task-id]')]
            .find(n=>(n.dataset.recordId??n.dataset.taskId)===ownerId):scope;
        const target=root&&[...root.querySelectorAll('[data-return-key]')].find(n=>n.dataset.returnKey===key);
        return focusHere(target);
    };
}

export function focusHere(target){
    if(!target?.isConnected||target.disabled||target.closest('[hidden],dialog:not([open])'))return false;
    target.focus({preventScroll:true});
    if(document.activeElement!==target)return false;
    target.classList.add('return-focus');
    setTimeout(()=>target.classList.remove('return-focus'),950);
    return true;
}
