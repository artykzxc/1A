const panel = document.querySelector('#pwa-panel');
const button = document.querySelector('#pwa-install');
const status = document.querySelector('#pwa-status');
let promptEvent;
let registration, lastCheck = 0;
function checkUpdate() {
  if (!registration || !navigator.onLine || document.hidden || Date.now()-lastCheck < 30000) return;
  lastCheck = Date.now();
  registration.update().catch(() => {});
}
window.addEventListener('online', checkUpdate);
window.addEventListener('pageshow', checkUpdate);
document.addEventListener('visibilitychange', checkUpdate);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function refresh() { panel.hidden = false; button.hidden = standalone(); }
refresh();
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); promptEvent = event; });
window.addEventListener('appinstalled', () => { promptEvent = null; refresh(); });
button.addEventListener('click', async () => {
  if (promptEvent) { const p = promptEvent; promptEvent = null; try { await p.prompt(); await p.userChoice; } catch { status.textContent = 'Используйте меню браузера для установки.'; } }
  else status.textContent = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'В Safari: Поделиться → На экран Домой.' : 'Откройте меню браузера и выберите установку приложения или добавление на главный экран.';
});
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js');
      registration = reg;
      await navigator.serviceWorker.ready;
      status.textContent = 'Расписание сохранено для автономной работы.';
      const notify = () => { status.textContent = 'Новая версия готова. Закройте все окна 1A и откройте снова.'; };
      if (reg.waiting) notify();
      reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) notify(); }); });
      checkUpdate();
    } catch { status.textContent = 'Автономный режим пока недоступен.'; }
  }, {once:true});
}
