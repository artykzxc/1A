// Summarise the controls that already own the settings. No second preferences store.
export function initPreferenceSummaries(){
    const el=id=>document.getElementById(id);
    const sections={};
    for(const summary of document.querySelectorAll('.app-settings summary[data-icon]')){
        const line=document.createElement('small');
        sections[summary.dataset.icon]=line;
        summary.querySelector('span').append(line);
    }
    const selected=id=>el(id).selectedOptions[0]?.text??'';
    function paint(){
        sections.theme.textContent=selected('premium-theme')+' · '+selected('accent-select');
        const quality=el('premium-lite').checked?'Энергосбережение':selected('fx-quality');
        sections.filters.textContent=quality+(el('premium-compact').checked?' · Компактно':' · Обычные карточки');
        sections.soft.textContent=selected('studio-mode')+(el('studio-mode').value==='off'?'':' · '+el('premium-volume').value+'%');
        const widgets=[...el('widget-settings-host').querySelectorAll('input[type=checkbox]')];
        sections.widgets.textContent='Включено '+widgets.filter(input=>input.checked).length+' из '+widgets.length;
    }
    // Theme gallery and accent palette emit non-bubbling change events.
    for(const id of ['premium-theme','accent-select','premium-lite','fx-quality','premium-compact','studio-mode','widget-settings-host']){
        el(id).addEventListener('change',paint);
    }
    el('widget-settings-host').addEventListener('click',paint);
    el('premium-volume').addEventListener('input',paint);
    for(const id of ['theme-btn','sound-btn'])el(id).addEventListener('click',paint);
    document.addEventListener('student-settings-restored',paint);
    paint();
    return (size,blocked)=>{
        sections.backup.textContent=blocked?'Запись заблокирована':'Записи · '+size+' из 24 МБ';
    };
}
