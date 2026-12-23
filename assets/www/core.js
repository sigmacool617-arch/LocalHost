'use strict';
/* LocalHost — ядро: состояние, тема, утилиты, оверлеи */

const MIN_PORT = 1024;
const MAX_PORT = 49151;
const QUICK_PORTS = [3000, 5173, 5500, 8000, 8080];
const APP_TABS = ['server', 'presets', 'journal', 'design'];

const PALETTES = [
  { id: 'indigo', name: 'Индиго', hex: '#6750A4' },
  { id: 'azure', name: 'Лазурь', hex: '#0061A4' },
  { id: 'teal', name: 'Бирюза', hex: '#006A6A' },
  { id: 'forest', name: 'Лес', hex: '#2E6C3B' },
  { id: 'rose', name: 'Роза', hex: '#A23F6B' },
  { id: 'amber', name: 'Янтарь', hex: '#8B5000' },
  { id: 'graphite', name: 'Графит', hex: '#60646C' }
];

const DEFAULT_PRESETS = [
  { id: 'd-localhost', name: 'LocalHost', port: 8080, mode: 'demo', uri: '', sourceName: 'Демо-сайт', count: 0, icon: 'rocket', tint: 0 },
  { id: 'd-vite', name: 'Vite', port: 5173, mode: 'port', uri: '', sourceName: '', count: 0, icon: 'flare', tint: 1 },
  { id: 'd-python', name: 'Python http.server', port: 8000, mode: 'port', uri: '', sourceName: '', count: 0, icon: 'code', tint: 2 },
  { id: 'd-live', name: 'Live Server', port: 5500, mode: 'port', uri: '', sourceName: '', count: 0, icon: 'play_arrow', tint: 3 },
  { id: 'd-node', name: 'Node.js', port: 3000, mode: 'port', uri: '', sourceName: '', count: 0, icon: 'memory', tint: 4 }
];

const DEFAULT_SNAPSHOT = {
  running: false, port: 8080, lan: false, startedAt: 0, sessionId: 0,
  requestCount: 0, bytesSent: 0, url: '', localIp: '', lanUrl: '',
  source: { mode: 'demo', uri: '', name: 'Демо-сайт', count: 0 }, logs: []
};

const A = {
  state: null,
  snap: JSON.parse(JSON.stringify(DEFAULT_SNAPSHOT)),
  device: { sdk: 0, android: '', version: '1.0.0', lang: '', localIp: '', systemDark: false, dynamicAvailable: false, wallpaperSeed: '', wallpaperPrimary: '', wallpaperSecondary: '', wallpaperTertiary: '' },
  theme: null,
  dark: false,
  tab: 'server',
  paused: false,
  busy: false,
  busyLabel: '',
  autoStarted: false,
  applyingSource: false,
  lastPollKey: '',
  lastServerKey: '',
  lastLogsKey: '',
  lastTopLogId: 0,
  pendingSource: null,
  presetDraft: null,
  sheetKind: '',
  dialogOpen: false,
  dialogClose: null,
  menuOpen: false,
  portStatus: { key: '', status: 'checking' },
  portDraftRaw: null,
  staticI18n: null,
  checkTimer: null,
  pollTimer: null,
  tickTimer: null,
  snackTimer: null,
  sheetCloseTimer: null
};

/* ---------- Мост в Android ---------- */
const hasAndroid = (typeof Android !== 'undefined' && Android);
const B = {
  call(name) {
    if (!hasAndroid) return undefined;
    const args = Array.prototype.slice.call(arguments, 1);
    try {
      if (typeof Android[name] !== 'function') return undefined;
      return Android[name].apply(Android, args);
    } catch (e) {
      try { console.warn('bridge ' + name, e); } catch (_) { }
      return undefined;
    }
  },
  json(name) {
    const r = B.call.apply(B, arguments);
    if (typeof r !== 'string') return null;
    try { return JSON.parse(r); } catch (e) { return null; }
  }
};

/* ---------- Локализация ---------- */
const I18N_EN = {
  /* Статичная разметка index.html */
  'Открыть дизайн': 'Open design',
  'Очистить журнал': 'Clear log',
  'О приложении': 'About app',
  'Остановлен': 'Stopped',
  'Локальный сервер': 'Local server',
  'Запустите сервер, чтобы открыть сайт в браузере': 'Start the server to open the site in the browser',
  'Запустить сервер': 'Start server',
  'Скопировать адрес': 'Copy address',
  'Скопировать адрес в сети': 'Copy network address',
  'Страница доступна другим устройствам в этой же сети Wi‑Fi': 'The page is available to other devices on the same Wi‑Fi network',
  'Открыть в браузере': 'Open in browser',
  'Просмотр': 'Preview',
  '0 запросов': '0 requests',
  '0 Б': '0 B',
  'Изменить источник сайта': 'Change site source',
  'Источник сайта': 'Site source',
  'Что раздаёт сервер': 'What the server shares',
  'Изменить': 'Edit',
  'Демо-сайт': 'Demo site',
  'Демо-страница': 'Demo site',
  'Встроенная страница LocalHost': 'Built-in LocalHost page',
  'Порт': 'Port',
  'Допустимый диапазон: 1024–49151': 'Allowed range: 1024–49151',
  'Проверка…': 'Checking…',
  'Уменьшить порт': 'Decrease port',
  'Номер порта': 'Port number',
  'Увеличить порт': 'Increase port',
  'Быстрый выбор': 'Quick select',
  'Доступ по локальной сети': 'Local network access',
  'Открыть сайт другим устройствам в той же Wi‑Fi. Иначе сервер виден только на этом телефоне.': 'Let other devices on the same Wi‑Fi open the site. Otherwise the server is visible only on this phone.',
  'Пресеты': 'Presets',
  'Готовые связки порта и источника — запуск в одно касание': 'Ready-made port and source pairs — launch with one tap',
  'Сбросить пресеты': 'Reset presets',
  'Сервер остановлен': 'Server stopped',
  'Запустите сервер на вкладке «Сервер»': 'Start the server on the “Server” tab',
  'Выкл': 'Off',
  'Запросов': 'Requests',
  'Отдано данных': 'Data sent',
  'Время работы': 'Uptime',
  'Журнал запросов': 'Request log',
  'Очистить': 'Clear',
  'Дизайн': 'Design',
  'Material 3 · цвета подстраиваются под тему': 'Material 3 · colors adapt to the theme',
  '5 готовых': '5 ready',
  'Журнал': 'Log',
  'Запросы': 'Requests',
  'Тема оформления': 'Appearance',
  'Светлая, тёмная или автоматически как в системе': 'Light, dark, or follow the system',
  'Светлая': 'Light',
  'Системная': 'System',
  'Тёмная': 'Dark',
  'Цветовая схема': 'Color scheme',
  'Динамический цвет берётся из обоев (Android 12+), либо выберите свой оттенок': 'Dynamic color comes from the wallpaper (Android 12+), or pick your own shade',
  'Цвета интерфейса строятся по алгоритмам Material Color Utilities.': 'Interface colors are generated by Material Color Utilities.',
  'Контраст': 'Contrast',
  'Насколько контрастными будут надписи и фоны': 'How contrasting the text and backgrounds are',
  'Обычный': 'Standard',
  'Средний': 'Medium',
  'Высокий': 'High',
  'Язык': 'Language',
  'Язык интерфейса и уведомлений': 'App and notification language',
  'Язык интерфейса': 'Interface language',
  'Системный': 'System',
  'Автозапуск при открытии': 'Auto-start on open',
  'Поднимать сервер сразу при входе в приложение': 'Start the server as soon as the app opens',
  'Версия': 'Version',
  'Карманный веб-сервер: раздавайте HTML-сайты из памяти телефона и открывайте их в браузере или встроенном просмотре.': 'A pocket web server: share HTML sites from your phone storage and open them in a browser or the built-in preview.',
  'Как пользоваться': 'How to use',
  'О технологиях': 'About technologies',
  'Новый пресет': 'New preset',
  'Разделы': 'Sections',
  'Сервер': 'Server',
  'Выбор источника': 'Choose source',
  'Закрыть': 'Close',

  /* Палитры и единицы */
  'Индиго': 'Indigo',
  'Лазурь': 'Azure',
  'Бирюза': 'Teal',
  'Лес': 'Forest',
  'Роза': 'Rose',
  'Янтарь': 'Amber',
  'Графит': 'Graphite',
  'Динамика': 'Dynamic',
  'файл': 'file', 'файла': 'files', 'файлов': 'files',
  'запрос': 'request', 'запроса': 'requests', 'запросов': 'requests',
  'мс': 'ms',
  'Пресет {n}': 'Preset {n}',
  ' (копия)': ' (copy)',
  'Папка': 'Folder',
  'HTML-файл': 'HTML file',

  /* Сервер и порт */
  'Подождите…': 'Please wait…',
  'Работает': 'Running',
  'порт {port}': 'port {port}',
  'Останавливаем или перезапускаем сервер…': 'Stopping or restarting the server…',
  'Запускаем локальный сервер…': 'Starting the local server…',
  'Сервер запущен': 'Server is running',
  '«{name}» доступен в браузере и встроенном просмотре': '“{name}” is available in the browser and built-in preview',
  'Запустите сервер, чтобы открыть сайт в браузере на этом телефоне': 'Start the server to open the site in the browser on this phone',
  'Остановить сервер': 'Stop server',
  'Нет подключения к Wi‑Fi — адрес в локальной сети недоступен': 'No Wi‑Fi connection — the local network address is unavailable',
  'Активен': 'Active',
  'Сервер работает на порту {port}. Чтобы сменить порт, остановите его.': 'The server is running on port {port}. Stop it to change the port.',
  'Неверный': 'Invalid',
  'Введите целое число от 1024 до 49151': 'Enter a whole number from 1024 to 49151',
  'Свободен': 'Free',
  'Порт свободен — можно запускать сервер': 'Port is free — you can start the server',
  'Занят': 'In use',
  'Порт занят другим приложением — выберите другой': 'Port is in use by another app — choose another',
  'Проверяем доступность порта…': 'Checking port availability…',
  'Сейчас сервер работает на этом порту': 'The server is running on this port now',
  'Порт свободен{lan}': 'Port is free{lan}',
  ' для доступа по Wi‑Fi': ' for Wi‑Fi access',
  'Порт занят — запуск может не получиться. Можно сохранить и выбрать другой позже.': 'Port is in use — launching may fail. You can save it and choose another later.',
  'Папка · {count}': 'Folder · {count}',
  'Один HTML-файл': 'Single HTML file',
  'Встроенный демо-сайт': 'Built-in demo site',
  'Применяю новый источник…': 'Applying new source…',
  'Применение…': 'Applying…',
  'Запуск…': 'Starting…',
  'Остановка…': 'Stopping…',

  /* Пресеты */
  'Пресетов пока нет': 'No presets yet',
  'Нажмите «Новый пресет», чтобы сохранить порт и источник для быстрого запуска.': 'Tap “New preset” to save a port and source for quick launching.',
  'Только порт': 'Port only',
  'Запуск': 'Launch',
  'Запустить пресет {name}': 'Launch preset {name}',
  'Действия с пресетом {name}': 'Preset actions {name}',
  'Текущий порт': 'Current port',
  'Пресет будет менять только порт. Источник сайта останется текущим.': 'The preset will change only the port. The site source will stay as is.',
  'При запуске сервер будет раздавать встроенный демо-сайт LocalHost.': 'When launched, the server will share the built-in LocalHost demo site.',
  'Источник выбран': 'Source selected',
  'Источник не выбран': 'No source selected',
  'Выберите папку с index.html или один HTML-файл': 'Choose a folder with index.html or a single HTML file',
  'Убрать': 'Remove',
  'У одиночного HTML-файла соседние стили и скрипты не раздаются — для сайта выбирайте папку.': 'For a single HTML file, adjacent styles and scripts are not served — choose a folder for a site.',
  'Название': 'Name',
  'Например, Мой проект': 'For example, My project',
  'Порт пресета': 'Preset port',
  'Источник': 'Source',
  'Источник пресета': 'Preset source',
  'Демо': 'Demo',
  'Папка/файл': 'Folder/file',
  'Удалить пресет': 'Delete preset',
  'Отмена': 'Cancel',
  'Сохранить': 'Save',
  'Изменить пресет': 'Edit preset',
  'Название, порт и источник': 'Name, port and source',
  'Сохраните порт и источник для быстрого запуска': 'Save a port and source for quick launching',

  /* Журнал */
  'Сервер работает': 'Server is running',
  'Вкл': 'On',
  'Запросов пока нет': 'No requests yet',
  'Откройте сайт в браузере или встроенном просмотре — запросы появятся здесь.': 'Open the site in a browser or the built-in preview — requests will appear here.',
  'Запустите сервер и откройте сайт, чтобы увидеть журнал запросов.': 'Start the server and open the site to see the request log.',

  /* Дизайн */
  'Динамический цвет из обоев': 'Dynamic color from wallpaper',
  'Обои': 'Wallpaper',
  'Схема {name}': 'Scheme {name}',
  'тёмную': 'dark',
  'светлую': 'light',
  'Динамический цвет: оттенок взят из обоев и адаптирован под {theme} тему.': 'Dynamic color: the shade is taken from the wallpaper and adapted for the {theme} theme.',
  'Схема «{name}». Динамический цвет из обоев станет доступен на Android 12+.': '“{name}” scheme. Dynamic wallpaper color becomes available on Android 12+.',
  'Схема «{name}»: все оттенки интерфейса построены алгоритмом Material Color Utilities.': '“{name}” scheme: all interface shades are generated by Material Color Utilities.',
  'Динамический цвет доступен на Android 12+ и берётся из обоев': 'Dynamic color is available on Android 12+ and comes from the wallpaper',
  'Сервер будет запускаться при открытии приложения': 'The server will start when the app opens',
  'Автозапуск при открытии выключен': 'Auto-start on open is off',

  /* Шторка источника и справка */
  'Папка с сайтом': 'Folder with a site',
  'index.html и все вложенные файлы: стили, скрипты, картинки': 'index.html and all nested files: styles, scripts, images',
  'Одна HTML-страница. Соседние CSS и JS-файлы подключить не получится': 'A single HTML page. Adjacent CSS and JS files cannot be loaded',
  'Демо-сайт LocalHost': 'LocalHost demo site',
  'Встроенная страница-визитка — попробовать сервер без файлов': 'Built-in landing page to try the server without files',
  'Сервер сейчас работает. После выбора источника он автоматически перезапустится.': 'The server is running now. After you choose a source, it will restart automatically.',
  'Что будет раздавать сервер': 'What the server will share',
  '1. Выберите источник': '1. Choose a source',
  'Папка с index.html (стили, скрипты и картинки подхватятся сами), один HTML-файл или встроенный демо-сайт.': 'A folder with index.html (styles, scripts and images are picked up automatically), a single HTML file, or the built-in demo site.',
  '2. Настройте порт': '2. Set the port',
  'Любой свободный порт от 1024 до 49151. Для доступа с других устройств в той же Wi‑Fi включите переключатель локальной сети.': 'Any free port from 1024 to 49151. To allow access from other devices on the same Wi‑Fi, turn on the local network switch.',
  '3. Запустите сервер': '3. Start the server',
  'Нажмите большую кнопку питания на вкладке «Сервер». Сервер продолжит работать в фоне, а в шторке уведомлений появится кнопка остановки.': 'Tap the big power button on the “Server” tab. The server keeps running in the background, and a stop button appears in the notification shade.',
  '4. Откройте сайт': '4. Open the site',
  '«Открыть в браузере» запустит системный браузер, «Просмотр» — встроенное окно с кнопками навигации и обновления.': '“Open in browser” launches the system browser, and “Preview” opens a built-in window with navigation and reload buttons.',
  'Пресеты на вкладке «Пресеты» запоминают порт и источник и запускают сервер одним касанием.': 'Presets on the “Presets” tab remember the port and source and start the server with one tap.',
  'Тему, цветовую схему и контраст можно настроить на вкладке «Дизайн».': 'Theme, color scheme and contrast can be adjusted on the “Design” tab.',
  'Коротко о главном': 'The basics',
  'Что внутри': 'Under the hood',
  'Material 3 и Material You': 'Material 3 and Material You',
  'Цветовые схемы строятся на Material Color Utilities 0.4.0: динамический цвет из обоев и семь фирменных оттенков.': 'Color schemes are built with Material Color Utilities 0.4.0: dynamic wallpaper color and seven brand shades.',
  'Переменный шрифт Roboto для кириллицы и латиницы (Apache License 2.0).': 'Variable Roboto font for Cyrillic and Latin (Apache License 2.0).',
  'Библиотека иконок Google Material Symbols (Apache License 2.0).': 'Google Material Symbols icon library (Apache License 2.0).',
  'Сборка без Gradle': 'Building without Gradle',
  'Ресурсы — aapt2, код — javac и d8, подпись — apksig. Сервер и мост написаны на Java, интерфейс — на HTML/CSS/JS.': 'Resources — aapt2, code — javac and d8, signing — apksig. The server and bridge are written in Java, the interface in HTML/CSS/JS.',
  'LocalHost {v} · офлайн-приложение, без рекламы и аналитики.': 'LocalHost {v} · offline app, no ads or analytics.',

  /* Сценарии и сообщения */
  'Сначала укажите порт от 1024 до 49151': 'First set a port from 1024 to 49151',
  'Сервер запущен на порту {port}{lan}': 'Server started on port {port}{lan}',
  ' · доступен по Wi‑Fi': ' · available over Wi‑Fi',
  'Не удалось запустить сервер': 'Could not start the server',
  'Порт должен быть от 1024 до 49151': 'Port must be from 1024 to 49151',
  'Порт должен быть от 1024 до 49151.': 'Port must be from 1024 to 49151.',
  'Операция отменена новым выбором': 'The operation was cancelled by a new selection',
  'Превышено время ожидания. Попробуйте ещё раз.': 'Timed out. Please try again.',
  'Не удалось запустить применение источника': 'Could not start applying the source',
  'Не удалось применить источник': 'Could not apply the source',
  'Источник сохранён, но сервер не перезапустился: {err}': 'Source saved, but the server did not restart: {err}',
  'Источник изменён — сервер перезапущен': 'Source changed — server restarted',
  'Источник изменён': 'Source changed',
  'Нет ответа от сервера': 'No response from the server',
  'Не удалось прочитать источник': 'Could not read the source',
  'Дождитесь завершения операции': 'Wait for the current operation to finish',
  'Пресет сохранён, но сервер не перезапустился: {err}': 'Preset saved, but the server did not restart: {err}',
  'Пресет «{name}» применён': 'Preset “{name}” applied',
  'Не удалось применить пресет': 'Could not apply the preset',
  'Пресет «{name}» уже активен': 'Preset “{name}” is already active',
  'Пресет «{name}» применён — сервер перезапущен на порту {port}': 'Preset “{name}” applied — server restarted on port {port}',
  'Пресет «{name}» применён: порт {port}': 'Preset “{name}” applied: port {port}',
  'Не удалось перезапустить сервер': 'Could not restart the server',
  'Не удалось перезапустить сервер: {err}': 'Could not restart the server: {err}',
  'Пресет «{name}» запущен на порту {port}': 'Preset “{name}” launched on port {port}',
  'Не удалось запустить пресет': 'Could not launch the preset',
  'Применить': 'Apply',
  'Дублировать': 'Duplicate',
  'Удалить': 'Delete',
  'Создана копия пресета': 'Preset copy created',
  'Удалить пресет?': 'Delete preset?',
  'Пресет <b>{name}</b> (порт {port}) будет удалён. Сразу после удаления его можно вернуть.': 'Preset <b>{name}</b> (port {port}) will be deleted. You can restore it right after deletion.',
  'Пресет «{name}» удалён': 'Preset “{name}” deleted',
  'Вернуть': 'Undo',
  'Сбросить пресеты?': 'Reset presets?',
  'Список вернётся к пяти стандартным пресетам: <b>LocalHost, Vite, Python http.server, Live Server и Node.js</b>. Ваши пресеты будут удалены.': 'The list will return to the five standard presets: <b>LocalHost, Vite, Python http.server, Live Server and Node.js</b>. Your presets will be deleted.',
  'Сбросить': 'Reset',
  'Пресеты сброшены к стандартным': 'Presets reset to defaults',
  'Источник выбран: {name}': 'Source selected: {name}',
  'без названия': 'untitled',
  'Введите название пресета': 'Enter a preset name',
  'Порт должен быть целым числом от 1024 до 49151': 'Port must be a whole number from 1024 to 49151',
  'Выберите HTML-файл для пресета': 'Choose an HTML file for the preset',
  'Выберите папку с сайтом для пресета': 'Choose a folder with a site for the preset',
  'Пресет сохранён': 'Preset saved',
  'Пресет «{name}» создан': 'Preset “{name}” created',
  'Очистить журнал?': 'Clear log?',
  'Все записи журнала, счётчики запросов и объём отданных данных будут сброшены.': 'All log entries, request counters and the amount of data sent will be reset.',
  ' Сервер продолжит работу.': ' The server will keep running.',
  'Журнал очищен': 'Log cleared',
  'Не удалось скопировать': 'Could not copy',
  'Скопировано': 'Copied',
  'Адрес скопирован': 'Address copied',
  'Адрес для локальной сети скопирован': 'Local network address copied',
  'Сначала запустите сервер': 'Start the server first',
  'Не нашлось браузера для открытия адреса': 'No browser found to open the address',
  'Не удалось открыть просмотр': 'Could not open preview'
};

function currentLang() {
  const s = A.state && A.state.lang;
  if (s === 'ru' || s === 'en') return s;
  const d = String((A.device && A.device.lang) || '').toLowerCase();
  if (!d) return 'ru';
  return d.indexOf('ru') === 0 ? 'ru' : 'en';
}
function t(str, vars) {
  let out = String(str == null ? '' : str);
  if (currentLang() === 'en' && Object.prototype.hasOwnProperty.call(I18N_EN, out)) out = I18N_EN[out];
  if (vars) {
    out = out.replace(/\{(\w+)\}/g, (m, k) => {
      const v = vars[k];
      return v == null ? m : String(v);
    });
  }
  return out;
}
function locPlural(n, one, few, many) {
  if (currentLang() === 'en') return t(Number(n) === 1 ? one : many);
  return t(plural(n, one, few, many));
}
function presetDisplayName(name) {
  let s = String(name == null ? '' : name);
  s = s.replace(/^Пресет (\d+)(?= |$)/, (m, n) => t('Пресет {n}', { n }));
  s = s.replace(/ \(копия\)$/, m => t(m));
  return s;
}
function displaySourceName(name, mode) {
  const raw = String(name == null ? '' : name);
  if (mode === 'demo' || raw === 'Демо-сайт' || raw === 'Демо-страница' || raw === 'Demo site') return t('Демо-сайт');
  if (raw === '') return mode === 'file' ? t('HTML-файл') : mode === 'tree' ? t('Папка') : t('Демо-сайт');
  if (raw === 'Папка' || raw === 'Folder') return t('Папка');
  if (raw === 'HTML-файл' || raw === 'HTML file') return t('HTML-файл');
  return raw;
}
function recordStaticI18n() {
  if (A.staticI18n || !document.body) return;
  const rec = { text: [], attrs: [] };
  const skipParent = el => !!el && !!el.closest && !!el.closest('script,style,noscript,#sheetContent,#dialog,#menu,#snackbar');
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
  let node;
  while ((node = walker.nextNode())) {
    const val = node.nodeValue;
    if (!val || !val.trim()) continue;
    if (skipParent(node.parentElement)) continue;
    const m = val.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!m || !m[2]) continue;
    rec.text.push({ node, key: m[2], lead: m[1], trail: m[3] });
  }
  document.querySelectorAll('[aria-label],[placeholder],[title],[alt]').forEach(el => {
    if (skipParent(el)) return;
    ['aria-label', 'placeholder', 'title', 'alt'].forEach(a => {
      if (el.hasAttribute(a)) rec.attrs.push({ el, attr: a, key: el.getAttribute(a) });
    });
  });
  A.staticI18n = rec;
}
function applyStaticI18n() {
  const rec = A.staticI18n;
  if (!rec) return;
  rec.text.forEach(r => {
    const v = t(r.key);
    if (r.node.nodeValue !== r.lead + v + r.trail) r.node.nodeValue = r.lead + v + r.trail;
  });
  rec.attrs.forEach(r => {
    const v = t(r.key);
    if (r.el.getAttribute(r.attr) !== v) r.el.setAttribute(r.attr, v);
  });
}
function syncNativeLang() {
  try { B.call('setLang', currentLang()); } catch (e) { }
}

/* ---------- Утилиты ---------- */
function $(id) { return document.getElementById(id); }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function attr(s) { return esc(s).replace(/[\r\n]+/g, ' '); }
function clone(o) { return JSON.parse(JSON.stringify(o)); }

function svgIcon(name, filled) {
  const map = filled ? MS_ICONS_FILLED : MS_ICONS;
  const d = (map && map[name]) || (MS_ICONS && MS_ICONS[name]) || MS_ICONS.web;
  return '<svg viewBox="0 -960 960 960" aria-hidden="true"><path d="' + d + '"/></svg>';
}
function ic(name, cls, filled) {
  if (!name) return '';
  return '<span class="icon' + (cls ? ' ' + cls : '') + '">' + svgIcon(name, filled) + '</span>';
}
function hydrateIcons(root) {
  (root || document).querySelectorAll('[data-icon]').forEach(el => {
    el.innerHTML = svgIcon(el.dataset.icon, el.dataset.fill === '1');
  });
}
function setIcon(el, name, filled) {
  if (!el) return;
  el.dataset.icon = name;
  el.innerHTML = svgIcon(name, filled);
}

function plural(n, one, few, many) {
  const a = Math.abs(Number(n) || 0) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}
function fmtInt(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0'); }
function fmtCount(n, one, few, many) { return fmtInt(n) + '\u00A0' + locPlural(Number(n) || 0, one, few, many); }
function fmtBytes(b) {
  b = Number(b) || 0;
  const en = currentLang() === 'en';
  if (b < 1024) return Math.round(b) + (en ? ' B' : ' Б');
  const u = en ? ['KB', 'MB', 'GB', 'TB'] : ['КБ', 'МБ', 'ГБ', 'ТБ'];
  let i = -1, v = b;
  do { v /= 1024; i++; } while (v >= 1024 && i < u.length - 1);
  const s = v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2).replace(/\.?0+$/, '');
  return (en ? s : s.replace('.', ',')) + ' ' + u[i];
}
function fmtUptime(ms) {
  let s = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  const p = n => String(n).padStart(2, '0');
  return h > 0 ? h + ':' + p(m) + ':' + p(s) : p(m) + ':' + p(s);
}
function fmtTime(t) {
  const d = new Date(t || Date.now());
  const p = n => String(n).padStart(2, '0');
  return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}
function validPort(p) { return Number.isInteger(p) && p >= MIN_PORT && p <= MAX_PORT; }
function uptimeMs() {
  return A.snap && A.snap.running && A.snap.startedAt ? Math.max(0, Date.now() - A.snap.startedAt) : 0;
}
function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

function hexToRgb(hex) {
  let h = String(hex || '#000000').replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  if (!isFinite(n)) return '0,0,0';
  return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255);
}

/* ---------- Тема Material You ---------- */
const THEME_VARS = ['primary', 'onPrimary', 'primaryContainer', 'onPrimaryContainer', 'secondary', 'onSecondary', 'secondaryContainer', 'onSecondaryContainer', 'tertiary', 'onTertiary', 'tertiaryContainer', 'onTertiaryContainer', 'error', 'onError', 'errorContainer', 'onErrorContainer', 'surface', 'onSurface', 'surfaceVariant', 'onSurfaceVariant', 'outline', 'outlineVariant', 'shadow', 'scrim', 'inverseSurface', 'inverseOnSurface', 'inversePrimary', 'surfaceDim', 'surfaceBright', 'surfaceContainerLowest', 'surfaceContainerLow', 'surfaceContainer', 'surfaceContainerHigh', 'surfaceContainerHighest', 'surfaceTint'];

function computeTheme() {
  const th = A.state.theme;
  const dark = th.mode === 'dark' ? true : th.mode === 'light' ? false : !!A.device.systemDark;
  let seedHex, dyn = false, palName = '';
  if (th.palette === 'dynamic' && A.device.dynamicAvailable && A.device.wallpaperSeed) {
    seedHex = A.device.wallpaperSeed; dyn = true; palName = 'Динамика';
  } else {
    const p = PALETTES.find(x => x.id === th.palette) || PALETTES[0];
    seedHex = p.hex; palName = p.name;
  }
  const contrast = th.contrast === 'high' ? 1.0 : th.contrast === 'medium' ? 0.5 : 0.0;
  let scheme = null;
  try {
    scheme = new MCU.SchemeTonalSpot(MCU.Hct.fromInt(MCU.argbFromHex(seedHex)), dark, contrast);
  } catch (e) {
    try { scheme = new MCU.SchemeTonalSpot(MCU.Hct.fromInt(MCU.argbFromHex('#6750A4')), dark, contrast); } catch (e2) { }
  }
  const T = { dark, dynamic: dyn, palName, seed: seedHex, contrast };
  THEME_VARS.forEach(k => {
    let v = null;
    try { v = scheme ? scheme[k] : null; } catch (e) { v = null; }
    T[k] = typeof v === 'number' ? MCU.hexFromArgb(v) : '#000000';
  });
  T.heroA = T.primaryContainer;
  T.heroB = T.tertiaryContainer;
  T.heroFg = T.onPrimaryContainer;
  return T;
}

function applyTheme(opts) {
  const T = A.theme = computeTheme();
  A.dark = T.dark;
  const root = document.documentElement.style;
  const kebab = k => k.replace(/[A-Z]/g, m => '-' + m.toLowerCase());
  THEME_VARS.forEach(k => {
    const name = '--' + kebab(k);
    root.setProperty(name, T[k]);
    root.setProperty(name + '-rgb', hexToRgb(T[k]));
  });
  root.setProperty('--hero-a', T.heroA);
  root.setProperty('--hero-b', T.heroB);
  root.setProperty('--hero-fg', T.heroFg);
  root.setProperty('--hero-fg-rgb', hexToRgb(T.heroFg));
  root.setProperty('--shadow-rgb', hexToRgb(T.shadow));
  document.documentElement.dataset.theme = T.dark ? 'dark' : 'light';
  B.call('setSystemBars', T.surface, T.surfaceContainer, !!T.dark);
  if (!opts || !opts.silent) updateThemeLabels();
}

/* ---------- Состояние приложения ---------- */
function defaultTheme() {
  return {
    mode: 'system',
    palette: A.device.dynamicAvailable ? 'dynamic' : 'indigo',
    contrast: 'standard'
  };
}
function defaultPresets() { return clone(DEFAULT_PRESETS); }

function sanitizePreset(p, i) {
  p = p && typeof p === 'object' ? p : {};
  const port = Number(p.port);
  const mode = ['port', 'demo', 'tree', 'file'].indexOf(p.mode) >= 0 ? p.mode : 'port';
  const name = String(p.name == null ? '' : p.name).trim().slice(0, 60) || ('Пресет ' + (i + 1));
  const hasSrc = mode === 'tree' || mode === 'file';
  return {
    id: String(p.id || ('p-' + Date.now().toString(36) + '-' + i + '-' + Math.random().toString(36).slice(2, 6))),
    name,
    port: validPort(port) ? port : 8080,
    mode,
    uri: hasSrc ? String(p.uri || '') : '',
    sourceName: hasSrc ? String(p.sourceName || '') : (mode === 'demo' ? 'Демо-сайт' : ''),
    count: hasSrc ? (Number(p.count) || 0) : 0,
    icon: (p.icon && MS_ICONS[p.icon]) ? p.icon : pickIcon(name),
    tint: Number.isFinite(Number(p.tint)) ? (Math.abs(Math.round(Number(p.tint))) % 5) : (i % 5)
  };
}

function loadState(raw) {
  let s = {};
  try { s = JSON.parse(raw || '{}') || {}; } catch (e) { s = {}; }
  const d = { port: 8080, lan: false, autoStart: false, lang: 'system', theme: defaultTheme(), presets: defaultPresets() };
  const th = Object.assign({}, d.theme, (s.theme && typeof s.theme === 'object') ? s.theme : {});
  if (['light', 'system', 'dark'].indexOf(th.mode) < 0) th.mode = 'system';
  if (['standard', 'medium', 'high'].indexOf(th.contrast) < 0) th.contrast = 'standard';
  if (th.palette !== 'dynamic' && !PALETTES.some(p => p.id === th.palette)) th.palette = d.theme.palette;
  if (th.palette === 'dynamic' && !A.device.dynamicAvailable) th.palette = 'indigo';
  let presets = d.presets;
  if (Array.isArray(s.presets)) {
    presets = s.presets.map((p, i) => sanitizePreset(p, i));
    const seen = {};
    presets.forEach(p => { while (seen[p.id]) p.id += 'x'; seen[p.id] = true; });
  }
  const port = Number(s.port);
  return {
    port: validPort(port) ? port : 8080,
    lan: !!s.lan,
    autoStart: !!s.autoStart,
    lang: (s.lang === 'ru' || s.lang === 'en' || s.lang === 'system') ? s.lang : 'system',
    theme: th,
    presets
  };
}
function saveState() {
  try { B.call('saveState', JSON.stringify(A.state)); } catch (e) { }
}
function genId() { return 'p-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6); }

const PRESET_ICON_NAMES = ['rocket', 'flare', 'code', 'play_arrow', 'memory', 'html', 'deployed_code', 'devices', 'language', 'public', 'web', 'article'];
function pickIcon(name) {
  const n = String(name || '').toLowerCase();
  if (/vite|vitejs|nuxt/.test(n)) return 'flare';
  if (/python|flask|django|fastapi/.test(n)) return 'code';
  if (/live/.test(n)) return 'play_arrow';
  if (/node|express|next|nest/.test(n)) return 'memory';
  if (/localhost|local|локальн/.test(n)) return 'rocket';
  if (/html|сайт|site|web|ленд|land|portfolio|портфолио/.test(n)) return 'html';
  let h = 0;
  for (let i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0;
  return PRESET_ICON_NAMES[h % PRESET_ICON_NAMES.length];
}

/* ---------- Снимок сервера ---------- */
function normalizeSnapshot(s) {
  s = s || {};
  const out = Object.assign({}, DEFAULT_SNAPSHOT, s);
  out.running = !!s.running;
  out.port = Number(s.port) || 8080;
  out.lan = !!s.lan;
  out.requestCount = Number(s.requestCount) || 0;
  out.bytesSent = Number(s.bytesSent) || 0;
  out.startedAt = Number(s.startedAt) || 0;
  out.sessionId = Number(s.sessionId) || 0;
  out.url = s.url || '';
  out.lanUrl = s.lanUrl || '';
  out.localIp = s.localIp || '';
  out.source = Object.assign({ mode: 'demo', uri: '', name: 'Демо-сайт', count: 0 }, s.source || {});
  out.logs = Array.isArray(s.logs) ? s.logs : [];
  return out;
}
function snapKey(s) {
  const lg = s.logs || [];
  return [s.running ? 1 : 0, s.port, s.lan ? 1 : 0, s.sessionId, s.requestCount, s.bytesSent, s.startedAt, lg.length, lg.length ? lg[0].id : 0, s.url, s.lanUrl, s.localIp, s.source && s.source.mode, s.source && s.source.name, s.source && s.source.count].join('|');
}
function serverKeyOf(s) {
  return [s.running ? 1 : 0, s.port, s.lan ? 1 : 0, s.sessionId, s.startedAt, s.source && s.source.mode, s.source && s.source.name, s.source && s.source.count, s.url, s.lanUrl, s.localIp].join('|');
}

/* ---------- Снэкбар ---------- */
function hideSnack() {
  const bar = $('snackbar');
  if (bar) bar.classList.remove('show');
}
function showSnack(text, actionLabel, onAction, ms) {
  const bar = $('snackbar'), tx = $('snackText'), ac = $('snackAction');
  if (!bar) return;
  clearTimeout(A.snackTimer);
  tx.textContent = text;
  if (actionLabel) {
    ac.hidden = false; ac.textContent = actionLabel;
    ac.onclick = () => { hideSnack(); if (onAction) { try { onAction(); } catch (e) { } } };
  } else { ac.hidden = true; ac.onclick = null; }
  bar.classList.remove('show');
  void bar.offsetWidth;
  bar.classList.add('show');
  A.snackTimer = setTimeout(hideSnack, ms || (actionLabel ? 4500 : 2800));
}

/* ---------- Шторка ---------- */
function openSheet(kind, title, sub, html, opts) {
  clearTimeout(A.sheetCloseTimer);
  A.sheetKind = kind;
  $('sheetTitle').textContent = title;
  const subEl = $('sheetSub');
  if (sub) { subEl.textContent = sub; subEl.hidden = false; } else { subEl.hidden = true; }
  const c = $('sheetContent');
  c.innerHTML = html;
  hydrateIcons(c);
  if (!opts || !opts.keepScroll) c.scrollTop = 0;
  $('sheetScrim').classList.add('open');
  $('sheet').classList.add('open');
  if (opts && opts.after) opts.after(c);
}
function closeSheet() {
  if (!A.sheetKind) return;
  A.sheetKind = '';
  A.presetDraft = null;
  const ae = document.activeElement;
  if (ae && ae.blur) { try { ae.blur(); } catch (e) { } }
  $('sheetScrim').classList.remove('open');
  $('sheet').classList.remove('open');
  clearTimeout(A.sheetCloseTimer);
  A.sheetCloseTimer = setTimeout(() => {
    if (!A.sheetKind) $('sheetContent').innerHTML = '';
  }, 420);
}

/* ---------- Диалог ---------- */
function closeDialog() {
  if (!A.dialogOpen) return;
  A.dialogOpen = false; A.dialogClose = null;
  $('dialogScrim').classList.remove('open');
  $('dialog').classList.remove('open');
}
function openDialog(cfg) {
  A.dialogOpen = true;
  const d = $('dialog');
  let html = '';
  if (cfg.icon) html += '<div class="dialog-ic' + (cfg.danger ? ' danger' : '') + '">' + ic(cfg.icon) + '</div>';
  html += '<div class="dialog-title">' + esc(cfg.title || '') + '</div>';
  if (cfg.text) html += '<div class="dialog-text">' + cfg.text + '</div>';
  html += '<div class="dialog-actions">' + (cfg.actions || []).map((a, i) =>
    '<button class="text-btn' + (a.danger ? ' danger' : '') + '" data-di="' + i + '">' + esc(a.label) + '</button>').join('') + '</div>';
  d.innerHTML = html;
  hydrateIcons(d);
  d.querySelectorAll('[data-di]').forEach(btn => {
    btn.addEventListener('click', () => {
      const a = cfg.actions[Number(btn.dataset.di)];
      closeDialog();
      if (a && a.onClick) setTimeout(a.onClick, 0);
    });
  });
  const dismiss = () => { closeDialog(); if (cfg.onDismiss) { try { cfg.onDismiss(); } catch (e) { } } };
  A.dialogClose = dismiss;
  $('dialogScrim').classList.add('open');
  d.classList.add('open');
}

/* ---------- Меню ---------- */
function closeMenu() {
  A.menuOpen = false;
  $('menuScrim').classList.remove('open');
  $('menu').classList.remove('open');
}
function openMenu(anchor, items) {
  const m = $('menu');
  m.innerHTML = items.map((it, i) =>
    '<button class="menu-item' + (it.danger ? ' danger' : '') + '" data-mi="' + i + '" role="menuitem">' +
    (it.icon ? ic(it.icon) : '') + '<span>' + esc(it.label) + '</span></button>').join('');
  m.querySelectorAll('[data-mi]').forEach(btn => {
    btn.addEventListener('click', () => {
      const it = items[Number(btn.dataset.mi)];
      closeMenu();
      if (it && it.onClick) setTimeout(it.onClick, 0);
    });
  });
  const r = anchor.getBoundingClientRect();
  const mw = m.offsetWidth, mh = m.offsetHeight;
  const left = clamp(r.right - mw, 8, Math.max(8, window.innerWidth - mw - 8));
  let top = r.bottom + 6;
  if (top + mh > window.innerHeight - 12) top = Math.max(12, r.top - mh - 6);
  m.style.left = Math.round(left) + 'px';
  m.style.top = Math.round(top) + 'px';
  void m.offsetWidth;
  A.menuOpen = true;
  $('menuScrim').classList.add('open');
  m.classList.add('open');
}

/* ---------- Волны (ripple) ---------- */
const RIPPLE_SEL = '.btn,.icon-btn,.text-btn,.chip,.step-btn,.fab,.seg-btn,.swatch,.option,.preset-launch,.preset-more,.snack-action,.menu-item,.preset-card';
document.addEventListener('pointerdown', e => {
  const t = e.target && e.target.closest ? e.target.closest(RIPPLE_SEL) : null;
  if (!t || t.disabled || t.classList.contains('switch')) return;
  const r = t.getBoundingClientRect();
  const size = Math.max(r.width, r.height) * 2.2;
  const sp = document.createElement('span');
  sp.className = 'ripple';
  sp.style.width = sp.style.height = size + 'px';
  sp.style.left = (e.clientX - r.left - size / 2) + 'px';
  sp.style.top = (e.clientY - r.top - size / 2) + 'px';
  t.appendChild(sp);
  setTimeout(() => { try { sp.remove(); } catch (err) { } }, 620);
}, { passive: true });
