
const panel = document.querySelector('#pwa-panel');
const button = document.querySelector('#pwa-install');
const status = document.querySelector('#pwa-status');
const availability = document.querySelector('#pwa-files');
const verify = document.querySelector('#pwa-verify');
const settings = document.querySelector('[data-route=settings]');
const version = '1A v' + __APP_VERSION__;
status.textContent = version;

let promptEvent = null;
let registration = null;
let lastCheck = 0;
let reloading = false;
let updateRequested = false;
let reloadPending = false;
let updateTimer = null;
let repairing = false;

// Ask the controller which *build files* are present, independently of
// navigator.onLine and the separate state of the personal database.
function inspectShell(worker, repair) {
  return new Promise((resolve, reject) => {
    const {port1, port2} = new MessageChannel();
    const timeout = setTimeout(() => {port1.close();reject();},repair?30000:4000);
    port1.onmessage = ({data}) => {
      clearTimeout(timeout);port1.close();
      if (data?.total && Number.isInteger(data.present)) resolve(data);
      else reject();
    };
    try {
      worker.postMessage({type:repair?'REPAIR_SHELL':'CHECK_SHELL'},[port2]);
    } catch (error) {
      clearTimeout(timeout);port1.close();reject(error);
    }
  });
}
async function checkFiles(repair=false) {
  const worker = navigator.serviceWorker?.controller;
  if (!worker || verify.disabled || reloadPending) return;
  verify.hidden=false;verify.disabled=true;
  repairing=repair;
  if (repair) availability.textContent='Загружаем файлы приложения…';
  try {
    const {present,total} = await inspectShell(worker,repair);
    if (worker!==navigator.serviceWorker.controller) return;
    const complete = present===total;
    availability.dataset.state=complete?'ready':'missing';
    availability.textContent=complete?'Готово без сети · '+total+' из '+total+' файлов':
      'Неполная офлайн-копия · '+present+' из '+total+' файлов. Подключитесь к сети для восстановления.';
    verify.textContent=complete?'Проверить офлайн':'Восстановить файлы';
  } catch {
    availability.dataset.state=repair?'missing':'unknown';
    availability.textContent=repair?'Не удалось загрузить файлы. Проверьте сеть и наличие обновлений.':
      'Не удалось проверить доступ без сети.';
  } finally {repairing=false;verify.disabled=false;}
}
verify.onclick=()=>checkFiles(availability.dataset.state==='missing');
document.addEventListener('1a:screenchange',event=>{
  if(event.detail.route==='settings')void checkFiles();
});
function updateBadge(on){
  settings.toggleAttribute('data-update',on);
  if(on)settings.setAttribute('aria-label','Настройки · доступно обновление');
  else settings.removeAttribute('aria-label');
}

const UPDATE_INTERVAL = 5 * 60 * 1000;
const CHECK_COOLDOWN = 30 * 1000;

// Update interface
const updatePanel = document.createElement('div');
updatePanel.className = 'pwa-update-panel';
updatePanel.hidden = true;

updatePanel.innerHTML = `
  <div class="pwa-update-title">
    Доступно обновление 1A
  </div>
  <p class="pwa-update-description">
    Новая версия готова к установке.
    Сохранённые данные останутся на устройстве.
  </p>
  <div class="pwa-update-actions">
    <button type="button" class="pwa-update-apply">
      Обновить
    </button>
    <button type="button" class="pwa-update-later">
      Позже
    </button>
  </div>
`;

panel.append(updatePanel);

const updateButton =
  updatePanel.querySelector('.pwa-update-apply');

const laterButton =
  updatePanel.querySelector('.pwa-update-later');

const description =
  updatePanel.querySelector('.pwa-update-description');

let dismissedWorker = null;

// Update detection
function notifyUpdate() {
  if (reloadPending) {
    updateBadge(true);
    availability.textContent='';
    verify.hidden=true;
    updatePanel.hidden = false;
    updateButton.disabled = false;
    laterButton.disabled = false;
    updateButton.textContent = 'Перезагрузить';
    description.textContent = 'Новая версия активирована. Сохраните открытые записи и перезагрузите приложение.';
    status.textContent = 'Для перехода на новую версию нужна перезагрузка.';
    return;
  }
  const worker = registration?.waiting;

  if (!worker || worker === dismissedWorker) return;
  updateBadge(true);

  updatePanel.hidden = false;
  updateButton.disabled = false;
  laterButton.disabled = false;

  status.textContent =
    'Доступна новая версия приложения.';
}

function watchWorker(worker) {
  if (!worker) return;

  const inspect = () => {
    if (
      worker.state === 'installed' &&
      navigator.serviceWorker.controller
    ) {
      notifyUpdate();
    }
  };

  worker.addEventListener('statechange', inspect);
  inspect();
}

// Update application
updateButton.addEventListener('click', () => {
  if (repairing || document.querySelector('#premium-export:disabled,#bc-preview:not([hidden])')) {
    status.textContent='Дождитесь окончания операции или закройте просмотр резервной копии.';
    return;
  }
  if (reloadPending) {
    if (document.querySelector('dialog[open]')) {
      status.textContent = 'Сначала закройте открытый редактор.';
      return;
    }
    if (reloading) return;
    reloading = true;
    window.location.reload();
    return;
  }
  const worker = registration?.waiting;

  if (!worker) {
    updatePanel.hidden = true;
    return;
  }

  updateRequested = true;
  updateButton.disabled = true;
  laterButton.disabled = true;

  updateButton.textContent = 'Обновление…';

  description.textContent =
    'Активируем новую версию приложения.';

  worker.postMessage({
    type: 'SKIP_WAITING'
  });

  clearTimeout(updateTimer);

  updateTimer = setTimeout(() => {
    updateRequested = false;
    updateButton.disabled = false;
    laterButton.disabled = false;
    updateButton.textContent = 'Повторить';

    description.textContent =
      'Обновление ещё не активировано. ' +
      'Попробуйте снова или закройте все окна 1A.';
  }, 15000);
});

laterButton.addEventListener('click', () => {
  updateBadge(false);
  if (reloadPending) { updatePanel.hidden = true; status.textContent=version+' · Перезапустите приложение для обновления.';return; }
  dismissedWorker = registration?.waiting;
  updatePanel.hidden = true;

  status.textContent =
    'Обновление отложено до следующего запуска.';
});

// Controller lifecycle
if ('serviceWorker' in navigator) {
  let previousController =
    navigator.serviceWorker.controller;

  navigator.serviceWorker.addEventListener(
    'controllerchange',
    () => {
      const current =
        navigator.serviceWorker.controller;

      const shouldReload =
        updateRequested ||
        (previousController &&
         current &&
         previousController !== current);

      previousController = current;

      if (!shouldReload && current) void checkFiles();
      if (!shouldReload || reloading) return;

      updateRequested = false;
      reloadPending = true;
      clearTimeout(updateTimer);
      notifyUpdate();
    }
  );
}

// Automatic update checks
async function checkUpdate() {
  if (
    !registration ||
    !navigator.onLine ||
    document.hidden ||
    Date.now() - lastCheck < CHECK_COOLDOWN
  ) return;

  lastCheck = Date.now();

  try {
    await registration.update();
    notifyUpdate();
  } catch {
    // Offline or temporary network failure.
  }
}

window.addEventListener('online', checkUpdate);
window.addEventListener('pageshow', checkUpdate);

document.addEventListener(
  'visibilitychange',
  checkUpdate
);

// Installation Engine
const standalone = () =>
  matchMedia('(display-mode: standalone)').matches ||
  navigator.standalone === true;

function refresh() {
  panel.hidden = false;
  button.hidden = standalone();
}

refresh();

window.addEventListener(
  'beforeinstallprompt',
  event => {
    event.preventDefault();
    promptEvent = event;
  }
);

window.addEventListener('appinstalled', () => {
  promptEvent = null;
  refresh();
});

button.addEventListener('click', async () => {
  if (promptEvent) {
    const prompt = promptEvent;
    promptEvent = null;

    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch {
      status.textContent =
        'Используйте меню браузера для установки.';
    }

    return;
  }

  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (
      navigator.platform === 'MacIntel' &&
      navigator.maxTouchPoints > 1
    );

  status.textContent = ios
    ? 'В Safari: Поделиться → На экран Домой.'
    : 'Откройте меню браузера и выберите установку приложения.';
});

// PWA Bootstrap
async function initializePWA() {
  try {
    registration =
      await navigator.serviceWorker.register(
        import.meta.env.BASE_URL + 'sw.js',
        { updateViaCache: 'none' }
      );

    registration.addEventListener(
      'updatefound',
      () => watchWorker(registration.installing)
    );

    watchWorker(registration.installing);

    await navigator.serviceWorker.ready;

    status.textContent = version;
    if(document.documentElement.dataset.screen==='settings')void checkFiles();

    notifyUpdate();
    checkUpdate();

    setInterval(checkUpdate, UPDATE_INTERVAL);

  } catch {
    status.textContent =
      'Автономный режим пока недоступен.';
  }
}

if (
  import.meta.env.PROD &&
  'serviceWorker' in navigator
) {
  if (document.readyState === 'complete') {
    initializePWA();
  } else {
    window.addEventListener(
      'load',
      initializePWA,
      { once: true }
    );
  }
}
