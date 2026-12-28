import {sonicProfile} from '../core/sonic-profile.js';
import {icon} from '../ui/icons.js';
import {studioWave} from './studio-wave.js';

const groups={
    records:[['save','Сохранение','save'],['done','Готово','done'],['undo','Отмена','today'],
        ['attach','Вложение','file'],['capture','Редактор','notes'],['error','Ошибка','error']],
    interface:[['route','Навигация','route'],['turn','Листание','images'],['touch','Касание','touch'],
        ['theme','Тема','theme'],['accent','Акцент','spark'],['open','Открытие','expand']],
    study:[['lesson-start','Начало пары','sunrise'],['lesson-end','Конец пары','sunset'],['day-end','Конец дня','moon'],
        ['group','Группа','people'],['room-change','Аудитория','room'],['notification','Сигнал','notification']]
};

export function initSoundStudio(audio,studio,storage){
    const el=id=>document.getElementById(id);
    const details=studio.closest('details'),header=el('sound-btn'),mode=el('studio-mode');
    const volume=el('premium-volume'),context=el('studio-context'),vibrate=el('premium-haptics');
    const probe=el('studio-haptic'),note=el('premium-haptic-note');
    const theme=el('studio-theme'),events=el('studio-events'),status=el('sound-studio-status');
    const wave=studioWave(el('studio-wave'),audio);
    const classic=el('studio-classic'),lab=el('studio-lab'),stop=el('studio-stop');
    const supported=typeof navigator.vibrate==='function';
    const visible=()=>details.open&&!studio.closest('[hidden]')&&!document.hidden;
    let audible='soft',selected,revision=0;

    function headerState(){
        const off=audio.soundMode==='off';
        if(!off)audible=audio.soundMode;
        const label=off?'Звук выключен':!audio.audioVolume?'Громкость 0%':audio.soundMode==='soft'?'Тихий режим':'Звук включён';
        header.replaceChildren(icon(audio.soundMode));
        header.setAttribute('aria-pressed',String(!off));
        header.setAttribute('aria-label',label);
        header.title=off?'Вернуть звук':'Выключить звук';
        mode.value=audio.soundMode;
    }
    function volumeState(){
        volume.value=audio.audioVolume;
        const value=audio.audioVolume+'%';
        el('premium-volume-label').textContent=value;
        volume.setAttribute('aria-valuetext',value);
    }
    function vibrationState(){
        vibrate.checked=audio.hapticsEnabled&&supported;
        vibrate.disabled=!supported;
        probe.disabled=!vibrate.checked;
        probe.hidden=!supported;
        note.textContent=supported?'':'Вибрация недоступна в этом браузере';
    }
    function cancel(){
        revision++;
        audio.stopPreview();
        wave.clear();
    }
    function sync(){
        headerState();volumeState();vibrationState();
        context.checked=audio.contextualEnabled;
        theme.value=document.documentElement.dataset.theme;
        inspect();
    }
    function setMode(next){
        audio.soundMode=next;
        storage.setItem(audio.SND_KEY,next);
        headerState();
        inspect();
        if(!audio.quietAudio())audio.sfx(next);
    }
    // One tap to silence the room. Restore the last audible level in this tab.
    header.addEventListener('click',()=>setMode(audio.soundMode==='off'?audible:'off'));
    mode.addEventListener('change',()=>setMode(mode.value));
    volume.addEventListener('input',()=>{
        const silent=audio.quietAudio();
        audio.audioVolume=Number(volume.value);
        volumeState();
        if(silent!==audio.quietAudio()){headerState();inspect();}
        storage.setItem('pi-audio-volume',audio.audioVolume);
    });
    volume.addEventListener('change',()=>{if(!audio.preview)audio.sfx('soft');});
    context.addEventListener('change',()=>{
        audio.contextualEnabled=context.checked;
        storage.setItem('pi-context-audio',context.checked?'1':'0');
    });
    vibrate.addEventListener('change',()=>{
        audio.hapticsEnabled=vibrate.checked;
        storage.setItem('pi-haptics',vibrate.checked?'1':'0');
        vibrationState();
        if(vibrate.checked)audio.buzz('touch');
    });
    probe.addEventListener('click',()=>{
        note.textContent=audio.buzz('save')?'Проба сохранения · два импульса':'Вибрация сейчас недоступна';
    });

    function select(button,useLab){
        selected=button;
        const recorded=audio.hasRecording(theme.value,button.dataset.soundPreview);
        for(const b of events.children)b.setAttribute('aria-pressed',String(b===button));
        el('studio-event').textContent=button.textContent;
        classic.querySelector('span').textContent=recorded?'Classic':'Синтез';
        classic.title=recorded?'Sonic Identity Classic':'Синтез Web Audio';
        classic.setAttribute('aria-label',classic.textContent+' · прослушать «'+button.textContent+'»');
        lab.setAttribute('aria-label','Lab · прослушать «'+button.textContent+'»');
        lab.disabled=!recorded;
        el('studio-note').textContent=recorded?'Lab звучит только в студии.':'Для этого сигнала есть только синтез.';
        lab.setAttribute('aria-pressed',String(useLab&&recorded));
        classic.setAttribute('aria-pressed',String(!useLab||!recorded));
        el('studio-duration').textContent='';
    }
    function category(key){
        for(const b of studio.querySelectorAll('[data-category]'))b.setAttribute('aria-pressed',String(b.dataset.category===key));
        events.replaceChildren();
        for(const [name,label,glyph] of groups[key]){
            const b=document.createElement('button');
            b.type='button';b.dataset.soundPreview=name;
            b.append(icon(glyph),label);events.append(b);
        }
        selected=events.firstElementChild;
    }
    function quiet(){
        if(!audio.quietAudio())return false;
        status.textContent=audio.soundMode==='off'?'Звук выключен':'Увеличьте громкость для прослушивания';
        return true;
    }
    function duration(seconds){el('studio-duration').textContent=Math.round(seconds*1000)+' мс';}
    // Changing the audition theme must not change the product theme, or play anything.
    async function inspect(){
        cancel();
        select(selected,false);
        status.textContent=sonicProfile(theme.value).character;
        if(!visible()||quiet())return;
        const id=revision;
        const buffer=await audio.recording(theme.value,selected.dataset.soundPreview);
        if(buffer&&revision===id&&visible()){
            wave.show(buffer);duration(buffer.duration);
        }
    }
    async function audition(button,useLab){
        const id=++revision;
        select(button,useLab);
        wave.clear();
        if(quiet())return;
        const sample=button.dataset.soundPreview;
        const experiment=useLab&&!lab.disabled;
        status.textContent='Подготовка звука…';
        const played=await audio.previewSound(sample,{theme:theme.value,lab:experiment});
        if(id!==revision||!visible())return;
        const voice=audio.preview;
        if(!played||!voice){
            wave.clear();
            status.textContent=experiment?'Lab требует доступной записи Classic':'Браузер не запустил звук. Повторите попытку.';
            return;
        }
        duration(voice.duration);
        wave.show(voice.buffer,voice);
        if(voice.kind==='Синтез'){
            status.textContent=lab.disabled?'Синтез · '+button.textContent:'Резервный синтез · запись недоступна';
        }else{
            const profile=sonicProfile(theme.value);
            status.textContent=voice.kind+' · '+(experiment?profile.character:profile.name+' · моно');
        }
    }
    classic.prepend(icon('play'));lab.prepend(icon('play'));stop.append(icon('stop'));
    category('records');
    sync();
    studio.addEventListener('click',event=>{
        const b=event.target.closest('button');
        if(!b)return;
        if(b===stop){
            const buffer=audio.preview?.buffer;
            cancel();audio.stopAudio();
            if(buffer)wave.show(buffer);
            status.textContent='Звук остановлен';
        }else if(b.dataset.category){
            if(b.getAttribute('aria-pressed')!=='true'){
                category(b.dataset.category);
                inspect();
            }
        }else if(b.dataset.soundPreview)void audition(b,lab.getAttribute('aria-pressed')==='true');
        else if(b.dataset.take)void audition(selected,b===lab);
    });
    theme.addEventListener('change',inspect);
    details.addEventListener('toggle',()=>{if(details.open)inspect();else cancel();});
    document.addEventListener('1a:screenchange',()=>{
        if(!details.open)return;
        if(visible())inspect();else cancel();
    });
    document.addEventListener('student-settings-restored',sync);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();else if(visible())inspect();});
    window.addEventListener('pagehide',cancel);
    new MutationObserver(()=>{
        theme.value=document.documentElement.dataset.theme;
        inspect();
    }).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
}
