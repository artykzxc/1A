import { motionOff } from './performance.js';
import { sonicProfile } from '../core/sonic-profile.js';
export function initSoundStudio(audio, studio, onMode) {
    const canvas = studio.querySelector('#studio-wave');
    const ctx = canvas.getContext('2d');
    const status = studio.querySelector('#sound-studio-status');
    const mode = studio.querySelector('#studio-mode');
    const details = studio.closest('details');
    const samples = new Uint8Array(256);
    let frame = 0, until = 0, lastDraw = 0, previewId = 0;
    function stopMeter() { cancelAnimationFrame(frame); frame = 0; ctx?.clearRect(0,0,canvas.width,canvas.height); }
    function draw(now) {
        if (!ctx || !audio.analyser || audio.quietAudio() || motionOff() || !details?.open || now >= until) { stopMeter(); return; }
        if (now - lastDraw < 33) { frame = requestAnimationFrame(draw); return; }
        lastDraw = now;
        audio.analyser.getByteTimeDomainData(samples);
        ctx.clearRect(0,0,canvas.width,canvas.height);
        ctx.strokeStyle = getComputedStyle(studio).getPropertyValue('--acc').trim() || '#aaa';
        ctx.lineWidth = 2; ctx.beginPath();
        samples.forEach((v,i) => { const x = i/(samples.length-1)*canvas.width, y = v/256*canvas.height; if(i) ctx.lineTo(x,y); else ctx.moveTo(x,y); });
        ctx.stroke(); frame = requestAnimationFrame(draw);
    }
    function sync() { studio.querySelector('#sonic-profile').textContent = sonicProfile(document.documentElement.dataset.theme).name; mode.value = audio.soundMode; }
    new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    sync();
    mode.addEventListener('change', () => { previewId++; audio.soundMode = mode.value; audio.stopAudio(); stopMeter(); audio.updateAudioGain(); onMode(); });
    studio.addEventListener('click', async event => {
        if (event.target.closest('#studio-stop')) { previewId++; audio.stopAudio(); stopMeter(); status.textContent = 'Воспроизведение остановлено'; return; }
        const button = event.target.closest('button[data-sound-preview]');
        if (!button) return;
        if (audio.quietAudio()) { status.textContent = 'Включите звук и установите громкость выше нуля.'; return; }
        const id = ++previewId; audio.stopAudio(); stopMeter();
        status.textContent = 'Подключение звука…';
        const played = await audio.previewSound(button.dataset.soundPreview);
        if (id !== previewId) return;
        if (!played) { status.textContent = 'Звук недоступен. Проверьте разрешение браузера на воспроизведение звука.'; return; }
        status.textContent = 'Прослушивание: ' + button.textContent;
        until = performance.now()+900;
        if (!motionOff()) frame = requestAnimationFrame(draw);
    });
    document.addEventListener('visibilitychange', () => { if(document.hidden) stopMeter(); });
    details?.addEventListener('toggle', () => { if(!details.open) { stopMeter(); } });
}
