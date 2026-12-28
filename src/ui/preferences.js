import {icon} from './icons.js';

// Mirror the same landscape and custom accent as the schedule, including in winter.
function themeCover(summary){
    const sky=document.querySelector('#smart-panel .smart-sky').cloneNode(true);
    sky.classList.add('studio-sky');
    const palette=document.createElement('span');
    palette.className='studio-swatches';
    palette.setAttribute('aria-hidden','true');
    for(let i=0;i<3;i++)palette.append(document.createElement('i'));
    summary.querySelector('span').append(palette);
    summary.append(sky);
}

// Summarise the controls that already own the settings. No second preferences store.
export function initPreferenceSummaries(){
    const el=id=>document.getElementById(id);
    const sections={};
    for(const summary of document.querySelectorAll('.app-settings summary[data-icon]')){
        const line=document.createElement('small');
        sections[summary.dataset.icon]=line;
        summary.querySelector('span').append(line);
        if(summary.dataset.icon==='theme')themeCover(summary);
        else summary.prepend(icon(summary.dataset.icon));
    }
    const previews={route:'route',theme:'theme',accent:'spark',save:'done',notification:'notification',
        touch:'touch','lesson-start':'sunrise','lesson-end':'sunset','day-end':'moon'};
    for(const button of el('sound-studio').querySelectorAll('[data-sound-preview]')){
        button.prepend(icon(previews[button.dataset.soundPreview]));
    }
    el('studio-stop').prepend(icon('stop'));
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
