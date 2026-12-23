'use strict';
/* LocalHost — экраны и шторки */

function updateTabsUI() {
  if (!A.state) return;
  const titles = { server: 'Сервер', presets: 'Пресеты', journal: 'Журнал', design: 'Дизайн' };
  $('topTitle').textContent = titles[A.tab] || 'Сервер';
  const pc = $('presetCount');
  if (A.tab === 'presets') { pc.hidden = false; pc.textContent = String(A.state.presets.length); } else pc.hidden = true;
  $('btnTheme').hidden = A.tab !== 'server';
  $('btnClearTop').hidden = A.tab !== 'journal';
  $('btnInfo').hidden = A.tab !== 'design';
  const clearDisabled = !(A.snap.logs && A.snap.logs.length);
  $('btnClearTop').disabled = clearDisabled;
  const logsBtn = $('btnClearLogs');
  if (logsBtn) logsBtn.disabled = clearDisabled;
  document.querySelectorAll('#navInner .nav-item').forEach(btn => {
    const on = btn.dataset.tab === A.tab;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-current', on ? 'page' : 'false');
    const el = btn.querySelector('.icon');
    if (el) {
      const base = el.dataset.base || el.dataset.icon;
      el.dataset.base = base;
      el.innerHTML = svgIcon(base, on);
    }
  });
  const fab = $('addPresetFab');
  if (fab) fab.classList.toggle('hide', A.tab !== 'presets');
}

function switchTab(tab) {
  if (APP_TABS.indexOf(tab) < 0) tab = 'server';
  A.tab = tab;
  document.querySelectorAll('.pane').forEach(p => p.classList.toggle('active', p.id === 'pane-' + tab));
  const pane = $('pane-' + tab);
  if (pane) pane.scrollTop = 0;
  const tb = $('topbar'); if (tb) tb.classList.remove('scrolled');
  updateTabsUI();
}

function renderAll() {
  renderServer();
  renderPresets();
  renderJournal();
  renderDesign();
  updateTabsUI();
}

/* ================= Сервер ================= */
function renderSourceCard() {
  const src = (A.snap && A.snap.source) || { mode: 'demo', name: 'Демо-сайт', count: 0 };
  let icon = 'web', meta = '';
  if (src.mode === 'tree') { icon = 'folder_open'; meta = 'Папка · ' + fmtCount(src.count || 0, 'файл', 'файла', 'файлов'); }
  else if (src.mode === 'file') { icon = 'html'; meta = 'Один HTML-файл'; }
  else { icon = 'web'; meta = 'Встроенный демо-сайт' + (src.count ? ' · ' + fmtCount(src.count, 'файл', 'файла', 'файлов') : ''); }
  setIcon($('sourceIcon'), icon);
  const nameEl = $('sourceName');
  nameEl.textContent = src.name || 'Демо-сайт';
  nameEl.title = nameEl.textContent;
  $('sourceMeta').textContent = A.applyingSource ? 'Применяю новый источник…' : meta;
}

function renderPortCard() {
  const running = !!A.snap.running;
  const busy = A.busy;
  const st = portStateNow();
  const lan = running ? !!A.snap.lan : !!A.state.lan;
  const port = running ? A.snap.port : A.state.port;
  const input = $('portInput');
  const field = $('portFieldWrap');
  input.disabled = running || busy;
  if (running) {
    if (input.value !== String(A.snap.port)) input.value = String(A.snap.port);
  } else if (document.activeElement !== input) {
    if (input.value !== st.raw) input.value = st.raw;
  }
  field.classList.toggle('err', !running && st.invalid);

  const badge = $('portBadge'), helper = $('portHelper');
  let bCls = 'badge ', bIcon = 'check_circle', bText = '', hCls = 'helper', hIcon = 'check_circle', hText = '', spin = false;
  if (running) {
    bCls += 'active'; bIcon = 'check_circle'; bText = 'Активен';
    hCls += ' ok'; hIcon = 'check_circle'; hText = 'Сервер работает на порту ' + A.snap.port + '. Чтобы сменить порт, остановите его.';
  } else if (st.invalid) {
    bCls += 'soft'; bIcon = 'error'; bText = 'Неверный';
    hCls += ' err'; hIcon = 'error'; hText = 'Введите целое число от 1024 до 49151';
  } else {
    const key = st.port + '|' + (lan ? '1' : '0');
    const ps = (A.portStatus && A.portStatus.key === key) ? A.portStatus.status : 'checking';
    if (ps === 'free') {
      bCls += 'free'; bIcon = 'check_circle'; bText = 'Свободен';
      hCls += ' ok'; hIcon = 'check_circle'; hText = 'Порт свободен — можно запускать сервер';
    } else if (ps === 'busy') {
      bCls += 'busy'; bIcon = 'error'; bText = 'Занят';
      hCls += ' err'; hIcon = 'error'; hText = 'Порт занят другим приложением — выберите другой';
    } else {
      bCls += 'soft'; bIcon = 'progress_activity'; bText = 'Проверка…';
      hIcon = 'progress_activity'; hText = 'Проверяем доступность порта…'; spin = true;
    }
  }
  badge.className = bCls;
  badge.innerHTML = ic(bIcon, spin ? 'spin' : '') + '<span>' + esc(bText) + '</span>';
  helper.className = hCls;
  helper.innerHTML = ic(hIcon, spin ? 'xs spin' : 'xs') + '<span>' + esc(hText) + '</span>';

  const chips = $('quickChips');
  if (chips.dataset.built !== '1') {
    chips.innerHTML = QUICK_PORTS.map(p => '<button type="button" class="chip" data-port="' + p + '">' + p + '</button>').join('');
    chips.dataset.built = '1';
  }
  chips.querySelectorAll('.chip').forEach(ch => {
    const cp = Number(ch.dataset.port);
    ch.classList.toggle('on', cp === port);
    ch.disabled = running || busy;
  });
  $('portMinus').disabled = running || busy;
  $('portPlus').disabled = running || busy;

  const sw = $('lanSwitch');
  sw.classList.toggle('on', lan);
  sw.setAttribute('aria-checked', lan ? 'true' : 'false');
  sw.disabled = running || busy;
}

function renderServer() {
  if (!A.state) return;
  const s = A.snap || {};
  const running = !!s.running;
  const busy = A.busy;
  const port = running ? s.port : A.state.port;
  const hero = $('hero');
  hero.classList.toggle('running', running && !busy);
  hero.classList.toggle('busy', busy);

  $('heroStatus').textContent = busy ? (A.busyLabel || 'Подождите…') : running ? 'Работает' : 'Остановлен';
  $('heroTag').textContent = 'порт ' + port;

  const title = $('heroTitle'), desc = $('heroDesc');
  if (busy) {
    title.textContent = A.busyLabel || 'Подождите…';
    desc.textContent = running ? 'Останавливаем или перезапускаем сервер…' : 'Запускаем локальный сервер…';
  } else if (running) {
    title.textContent = 'Сервер запущен';
    const srcName = (s.source && s.source.name) || 'сайт';
    desc.textContent = '«' + srcName + '» доступен в браузере и встроенном просмотре';
  } else {
    title.textContent = 'Локальный сервер';
    desc.textContent = 'Запустите сервер, чтобы открыть сайт в браузере на этом телефоне';
  }

  const pIcon = $('powerIcon');
  pIcon.className = 'icon' + (busy ? ' spin' : '');
  pIcon.innerHTML = svgIcon(busy ? 'progress_activity' : running ? 'stop' : 'power_settings_new', false);
  const pb = $('btnPower');
  pb.disabled = busy || (!running && portStateNow().invalid);
  pb.setAttribute('aria-label', running ? 'Остановить сервер' : 'Запустить сервер');

  const url = running ? (s.url || ('http://127.0.0.1:' + s.port)) : ('http://127.0.0.1:' + port);
  $('heroUrl').textContent = url;

  const lanWrap = $('heroLanWrap');
  if (running && s.lan) {
    lanWrap.hidden = false;
    const lanPill = lanWrap.querySelector('.lan-url');
    const lanHint = lanWrap.querySelector('.lan-hint');
    const lu = s.lanUrl || '';
    lanPill.hidden = !lu;
    if (lu) $('heroLanUrl').textContent = lu;
    const hintIcon = lanHint.querySelector('.icon');
    const hintTx = lanHint.lastElementChild;
    if (lu) {
      setIcon(hintIcon, 'info');
      hintTx.textContent = 'Страница доступна другим устройствам в этой же сети Wi‑Fi';
      lanHint.style.background = '';
    } else {
      setIcon(hintIcon, 'error');
      hintTx.textContent = 'Нет подключения к Wi‑Fi — адрес в локальной сети недоступен';
      lanHint.style.background = 'rgba(var(--error-container-rgb),.85)';
    }
  } else {
    lanWrap.hidden = true;
  }

  $('btnOpen').disabled = !running || busy;
  $('btnPreview').disabled = !running || busy;

  renderSourceCard();
  renderPortCard();
  updateStats();
}

/* ================= Пресеты ================= */
function presetIconName(p) {
  if (p.icon && MS_ICONS[p.icon]) return p.icon;
  return pickIcon(p.name);
}

function renderPresets() {
  if (!A.state) return;
  const list = $('presetsList');
  const presets = A.state.presets || [];
  const running = !!A.snap.running;
  const activePort = running ? A.snap.port : A.state.port;
  if (!presets.length) {
    list.innerHTML = '<div class="card" style="margin-top:12px"><div class="empty" style="padding:26px 12px 22px"><div class="empty-ic">' + ic('bookmark') + '</div><div class="empty-title">Пресетов пока нет</div><div class="empty-text">Нажмите «Новый пресет», чтобы сохранить порт и источник для быстрого запуска.</div></div></div>';
    return;
  }
  const tintCls = ['', 't1', 't2', 't3', 't4'];
  list.innerHTML = presets.map((p, i) => {
    const cur = p.port === activePort;
    const tint = tintCls[Math.abs(Number(p.tint) || 0) % 5];
    let srcPill = '';
    if (p.mode === 'demo') srcPill = '<span class="mini-pill">' + ic('web') + 'Демо-сайт</span>';
    else if (p.mode === 'tree' || p.mode === 'file') {
      const nm = p.sourceName || (p.mode === 'file' ? 'HTML-файл' : 'Папка');
      const short = nm.length > 22 ? nm.slice(0, 21) + '…' : nm;
      srcPill = '<span class="mini-pill">' + ic(p.mode === 'file' ? 'html' : 'folder_open') + esc(short) + '</span>';
    } else srcPill = '<span class="mini-pill">' + ic('swap_vert') + 'Только порт</span>';
    return '<div class="preset-card' + (cur ? ' current' : '') + '" data-pid="' + attr(p.id) + '" style="animation-delay:' + Math.min(i, 6) * 28 + 'ms">' +
      '<div class="preset-icon ' + tint + '">' + ic(presetIconName(p)) + '</div>' +
      '<div class="preset-main">' +
      '<div class="preset-name">' + (cur ? '<span class="preset-now" title="Текущий порт"></span>' : '') + '<span class="preset-name-tx">' + esc(p.name) + '</span></div>' +
      '<div class="preset-tags"><span class="mini-pill port">' + ic('lan') + p.port + '</span>' + srcPill + '</div>' +
      '</div>' +
      '<div class="preset-side">' +
      '<button type="button" class="preset-launch" data-act="launch" data-pid="' + attr(p.id) + '" aria-label="Запустить пресет ' + attr(p.name) + '">' + ic('play_arrow', '', true) + '<span>Запуск</span></button>' +
      '<button type="button" class="preset-more" data-act="more" data-pid="' + attr(p.id) + '" aria-label="Действия с пресетом ' + attr(p.name) + '">' + ic('more_vert') + '</button>' +
      '</div></div>';
  }).join('');
}

/* ================= Журнал ================= */
function logRowHtml(e, fresh) {
  const st = Number(e.status) || 0;
  const cls = st >= 500 ? 'error' : st >= 400 ? 'client' : st >= 300 ? 'redirect' : st >= 200 ? 'ok' : '';
  const method = String(e.method || 'GET').toUpperCase();
  const path = String(e.path || '/');
  const title = method + ' ' + path + ' · ' + st + ' · ' + fmtBytes(e.bytes || 0) + ' · ' + (e.ms || 0) + ' мс';
  return '<div class="log-item' + (fresh ? ' fresh' : '') + '" title="' + attr(title) + '">' +
    '<span class="log-method">' + esc(method) + '</span>' +
    '<span class="log-path">' + esc(path) + '</span>' +
    '<span class="log-code ' + cls + '">' + (st || '—') + '</span>' +
    '<span class="log-time">' + fmtTime(e.t) + '</span></div>';
}

function renderJournal() {
  if (!A.state) return;
  const s = A.snap || {};
  const running = !!s.running;
  $('journalStatus').classList.toggle('on', running);
  $('jStatusTitle').textContent = running ? 'Сервер работает' : 'Сервер остановлен';
  $('jStatusSub').textContent = running
    ? ((s.url || ('http://127.0.0.1:' + s.port)) + ' · ' + ((s.source && s.source.name) || 'сайт'))
    : 'Запустите сервер на вкладке «Сервер»';
  const jb = $('jStatusBadge');
  jb.className = 'badge ' + (running ? 'active' : 'soft');
  jb.textContent = running ? 'Вкл' : 'Выкл';

  const logs = Array.isArray(s.logs) ? s.logs : [];
  $('logCount').textContent = String(logs.length);
  const noLogs = !logs.length;
  const ct = $('btnClearTop'), cl = $('btnClearLogs');
  if (ct) ct.disabled = noLogs;
  if (cl) cl.disabled = noLogs;
  const sig = logs.length ? (logs.length + ':' + logs[0].id + ':' + logs[logs.length - 1].id) : '0';
  if (sig !== A.lastLogsKey) {
    A.lastLogsKey = sig;
    const area = $('logArea');
    const fresh = !!A.lastLogsKey && logs.length > 0 && logs[0].id > A.lastTopLogId;
    if (!logs.length) {
      area.innerHTML = '<div class="empty"><div class="empty-ic">' + ic('receipt_long') + '</div><div class="empty-title">Запросов пока нет</div><div class="empty-text">' +
        (running ? 'Откройте сайт в браузере или встроенном просмотре — запросы появятся здесь.' : 'Запустите сервер и откройте сайт, чтобы увидеть журнал запросов.') +
        '</div></div>';
    } else {
      area.innerHTML = '<div class="log-list">' + logs.map((e, i) => logRowHtml(e, fresh && i === 0)).join('') + '</div>';
    }
    A.lastTopLogId = logs.length ? logs[0].id : 0;
  }
  updateStats();
}

function updateStats() {
  const s = A.snap || {};
  const req = s.requestCount || 0;
  const bytes = s.bytesSent || 0;
  const up = fmtUptime(uptimeMs());
  const sr = $('statReq'), sb = $('statBytes'), st = $('statTime');
  if (sr) sr.textContent = fmtCount(req, 'запрос', 'запроса', 'запросов');
  if (sb) sb.textContent = fmtBytes(bytes);
  if (st) st.textContent = up;
  const jr = $('jReq'), jb = $('jBytes'), jt = $('jTime');
  if (jr) jr.textContent = fmtInt(req);
  if (jb) jb.textContent = fmtBytes(bytes);
  if (jt) jt.textContent = up;
}

/* ================= Дизайн ================= */
function updateThemeLabels() {
  if (!A.state || !A.theme) return;
  if ($('segMode')) renderDesign();
}

function renderDesign() {
  if (!A.state || !A.theme) return;
  const th = A.state.theme, T = A.theme;
  document.querySelectorAll('#segMode .seg-btn').forEach(b => {
    const on = b.dataset.mode === th.mode;
    b.classList.toggle('selected', on);
    b.setAttribute('aria-checked', on ? 'true' : 'false');
  });
  document.querySelectorAll('#segContrast .seg-btn').forEach(b => {
    const on = b.dataset.contrast === th.contrast;
    b.classList.toggle('selected', on);
    b.setAttribute('aria-checked', on ? 'true' : 'false');
  });

  const dynOk = !!A.device.dynamicAvailable;
  const rawSel = th.palette;
  const sel = (rawSel === 'dynamic' && !dynOk) ? 'indigo' : rawSel;
  const grid = $('paletteGrid');
  if (grid) {
    let html = '<button type="button" class="swatch' + (sel === 'dynamic' ? ' selected' : '') + '" data-pal="dynamic"' +
      (dynOk ? '' : ' disabled') + ' aria-label="Динамический цвет из обоев">' +
      '<span class="swatch-dot dyn">' + ic(dynOk ? 'flare' : 'lock') + '</span>' +
      '<span class="swatch-label">Обои</span><span class="swatch-check">' + ic('check', '', true) + '</span></button>';
    PALETTES.forEach(p => {
      html += '<button type="button" class="swatch' + (sel === p.id ? ' selected' : '') + '" data-pal="' + p.id + '" aria-label="Схема ' + attr(p.name) + '">' +
        '<span class="swatch-dot" style="background:' + p.hex + '"></span>' +
        '<span class="swatch-label">' + esc(p.name) + '</span><span class="swatch-check">' + ic('check', '', true) + '</span></button>';
    });
    grid.innerHTML = html;
    hydrateIcons(grid);
  }

  const tp = $('tpScheme');
  if (tp) tp.textContent = (T.dynamic ? 'Динамика' : T.palName) + ' · ' + (T.dark ? 'Тёмная' : 'Светлая');
  const hint = $('paletteHint');
  if (hint) {
    const pname = (PALETTES.find(x => x.id === sel) || PALETTES[0]).name;
    if (sel === 'dynamic') hint.textContent = 'Динамический цвет: оттенок взят из обоев и адаптирован под ' + (T.dark ? 'тёмную' : 'светлую') + ' тему.';
    else if (!dynOk) hint.textContent = 'Схема «' + pname + '». Динамический цвет из обоев станет доступен на Android 12+.';
    else hint.textContent = 'Схема «' + pname + '»: все оттенки интерфейса построены алгоритмом Material Color Utilities.';
  }
  const asw = $('autoStartSwitch');
  if (asw) {
    asw.classList.toggle('on', !!A.state.autoStart);
    asw.setAttribute('aria-checked', A.state.autoStart ? 'true' : 'false');
  }
  const ver = $('aboutVersion');
  if (ver) ver.textContent = A.device.version || '1.0.0';
}

/* ================= Шторка: выбор источника ================= */
function openSourceSheet() {
  const src = (A.snap && A.snap.source) || { mode: 'demo' };
  const cur = src.mode || 'demo';
  const opt = (key, icon, title, desc) =>
    '<button type="button" class="option' + (cur === key ? ' selected' : '') + '" data-src="' + key + '">' +
    '<span class="option-ic">' + ic(icon) + '</span>' +
    '<span class="option-copy"><span class="option-title" style="display:block">' + title + '</span><span class="option-desc" style="display:block">' + desc + '</span></span>' +
    '<span class="option-chev">' + ic(cur === key ? 'check_circle' : 'chevron_right') + '</span></button>';
  const html =
    opt('tree', 'folder_open', 'Папка с сайтом', 'index.html и все вложенные файлы: стили, скрипты, картинки') +
    opt('file', 'html', 'HTML-файл', 'Одна HTML-страница. Соседние CSS и JS-файлы подключить не получится') +
    opt('demo', 'web', 'Демо-сайт LocalHost', 'Встроенная страница-визитка — попробовать сервер без файлов') +
    (A.snap.running ? '<div class="form-note">' + ic('info') + '<span>Сервер сейчас работает. После выбора источника он автоматически перезапустится.</span></div>' : '');
  openSheet('source', 'Источник сайта', 'Что будет раздавать сервер', html);
}

/* ================= Шторка: пресет ================= */
function parseRawPort(raw) {
  const t = String(raw == null ? '' : raw).trim();
  if (!/^\d{1,5}$/.test(t)) return { invalid: true, port: NaN };
  const p = parseInt(t, 10);
  if (!validPort(p)) return { invalid: true, port: NaN };
  return { invalid: false, port: p };
}

function newPresetDraft() {
  const base = validPort(A.state.port) ? A.state.port : 8080;
  return {
    editingId: null, name: '', portRaw: String(base), port: base, mode: 'port',
    uri: '', sourceName: '', count: 0, icon: pickIcon(''), tint: (A.state.presets.length || 0) % 5
  };
}

function openPresetSheet(id) {
  if (id) {
    const p = A.state.presets.find(x => x.id === id);
    if (!p) return;
    A.presetDraft = {
      editingId: p.id, name: p.name, portRaw: String(p.port), port: p.port, mode: p.mode,
      uri: p.uri || '', sourceName: p.sourceName || '', count: p.count || 0, icon: p.icon, tint: p.tint
    };
  } else {
    A.presetDraft = newPresetDraft();
  }
  renderPresetSheet(false);
}

function updatePresetPortUI() {
  const pd = A.presetDraft;
  if (!pd) return;
  const badge = $('pfPortBadge'), helper = $('pfPortHelper'), wrap = $('pfPortWrap');
  if (!badge || !helper || !wrap) return;
  const info = parseRawPort(pd.portRaw);
  if (info.invalid) {
    wrap.classList.add('err');
    badge.className = 'badge busy'; badge.textContent = 'Неверный';
    helper.className = 'helper err';
    helper.innerHTML = ic('error', 'xs') + '<span>Введите целое число от 1024 до 49151</span>';
    return;
  }
  pd.port = info.port;
  wrap.classList.remove('err');
  if (A.snap.running && A.snap.port === info.port) {
    badge.className = 'badge active'; badge.textContent = 'Активен';
    helper.className = 'helper ok';
    helper.innerHTML = ic('check_circle', 'xs') + '<span>Сейчас сервер работает на этом порту</span>';
    return;
  }
  let st = 'busy';
  try {
    const r = B.call('checkPort', info.port, !!A.state.lan);
    if (r === 'free' || r === 'busy' || r === 'invalid') st = r;
  } catch (e) { }
  if (st === 'free') {
    badge.className = 'badge free'; badge.textContent = 'Свободен';
    helper.className = 'helper ok';
    helper.innerHTML = ic('check_circle', 'xs') + '<span>Порт свободен' + (A.state.lan ? ' для доступа по Wi‑Fi' : '') + '</span>';
  } else {
    badge.className = 'badge busy'; badge.textContent = 'Занят';
    helper.className = 'helper warn';
    helper.innerHTML = ic('info', 'xs') + '<span>Порт занят — запуск может не получиться. Можно сохранить и выбрать другой позже.</span>';
  }
}

function renderPresetSheet(keepScroll) {
  const pd = A.presetDraft;
  if (!pd) return;
  const c = $('sheetContent');
  const scroll = keepScroll ? c.scrollTop : 0;
  const editing = !!pd.editingId;
  let srcHtml = '';
  if (pd.mode === 'port') {
    srcHtml = '<div class="form-note">' + ic('info') + '<span>Пресет будет менять только порт. Источник сайта останется текущим.</span></div>';
  } else if (pd.mode === 'demo') {
    srcHtml = '<div class="form-note">' + ic('web') + '<span>При запуске сервер будет раздавать встроенный демо-сайт LocalHost.</span></div>';
  } else {
    const isFile = pd.mode === 'file';
    srcHtml =
      '<div class="pick-row"><div class="pick-ic">' + ic(pd.uri ? (isFile ? 'html' : 'folder_open') : (isFile ? 'html' : 'folder_open')) + '</div>' +
      '<div class="pick-copy"><div class="pick-name">' + (pd.uri ? esc(pd.sourceName || 'Источник выбран') : 'Источник не выбран') + '</div>' +
      '<div class="pick-meta">' + (pd.uri ? ((isFile ? 'HTML-файл' : 'Папка') + (pd.count ? ' · ' + fmtCount(pd.count, 'файл', 'файла', 'файлов') : '')) : 'Выберите папку с index.html или один HTML-файл') + '</div></div>' +
      (pd.uri ? '<button type="button" class="text-btn danger tiny" data-pact="unpick">Убрать</button>' : '') + '</div>' +
      '<div class="chips" style="margin-top:10px">' +
      '<button type="button" class="chip' + (pd.uri && !isFile ? ' primary' : '') + '" data-pick="tree">' + ic('folder_open') + 'Папка</button>' +
      '<button type="button" class="chip' + (pd.uri && isFile ? ' primary' : '') + '" data-pick="file">' + ic('html') + 'HTML-файл</button>' +
      '</div>' +
      '<div class="helper" style="align-items:flex-start">' + ic('info', 'xs') + '<span>У одиночного HTML-файла соседние стили и скрипты не раздаются — для сайта выбирайте папку.</span></div>';
  }
  const html =
    '<div class="field"><label class="field-label" for="pfName"><span>Название</span></label>' +
    '<input class="text-field" id="pfName" type="text" maxlength="48" autocomplete="off" spellcheck="false" placeholder="Например, Мой проект" value="' + attr(pd.name) + '"></div>' +
    '<div class="field"><div class="field-label"><span>Порт</span><span class="badge soft" id="pfPortBadge">…</span></div>' +
    '<div class="port-row"><button type="button" class="step-btn" data-pstep="-1" aria-label="Уменьшить порт">' + ic('remove') + '</button>' +
    '<div class="port-field" id="pfPortWrap"><input id="pfPort" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="5" autocomplete="off" spellcheck="false" value="' + attr(pd.portRaw) + '" aria-label="Порт пресета"></div>' +
    '<button type="button" class="step-btn" data-pstep="1" aria-label="Увеличить порт">' + ic('add') + '</button></div>' +
    '<div class="helper" id="pfPortHelper"></div></div>' +
    '<div class="field"><div class="field-label"><span>Источник</span></div>' +
    '<div class="segmented" id="pfModeSeg" role="radiogroup" aria-label="Источник пресета">' +
    '<button type="button" class="seg-btn' + (pd.mode === 'port' ? ' selected' : '') + '" data-pmode="port">Только порт</button>' +
    '<button type="button" class="seg-btn' + (pd.mode === 'demo' ? ' selected' : '') + '" data-pmode="demo">Демо</button>' +
    '<button type="button" class="seg-btn' + (pd.mode === 'tree' || pd.mode === 'file' ? ' selected' : '') + '" data-pmode="file">Папка/файл</button>' +
    '</div><div id="pfSourceBox">' + srcHtml + '</div></div>' +
    '<div class="sheet-actions">' +
    (editing ? '<button type="button" class="icon-btn" data-pact="delete" style="background:var(--error-container);color:var(--on-error-container)" aria-label="Удалить пресет">' + ic('delete') + '</button>' : '') +
    '<button type="button" class="btn tonal" data-pact="cancel">Отмена</button>' +
    '<button type="button" class="btn filled" data-pact="save">' + ic('check') + 'Сохранить</button></div>';

  openSheet('preset', editing ? 'Изменить пресет' : 'Новый пресет',
    editing ? 'Название, порт и источник' : 'Сохраните порт и источник для быстрого запуска',
    html, { keepScroll: keepScroll !== false });
  if (keepScroll) c.scrollTop = scroll;

  const nameIn = $('pfName');
  if (nameIn) nameIn.addEventListener('input', () => { pd.name = nameIn.value; nameIn.classList.remove('err'); });
  const portIn = $('pfPort');
  if (portIn) {
    portIn.addEventListener('input', () => {
      let v = portIn.value.replace(/\D+/g, '').slice(0, 5);
      if (v !== portIn.value) portIn.value = v;
      pd.portRaw = v;
      updatePresetPortUI();
    });
    portIn.addEventListener('blur', () => {
      const info = parseRawPort(pd.portRaw);
      if (info.invalid) {
        pd.portRaw = String(validPort(pd.port) ? pd.port : 8080);
        portIn.value = pd.portRaw;
        updatePresetPortUI();
      }
    });
  }
  updatePresetPortUI();
}

/* ================= Шторки: справка ================= */
function openAboutSheet() {
  const steps = [
    ['folder_open', '1. Выберите источник', 'Папка с index.html (стили, скрипты и картинки подхватятся сами), один HTML-файл или встроенный демо-сайт.'],
    ['lan', '2. Настройте порт', 'Любой свободный порт от 1024 до 49151. Для доступа с других устройств в той же Wi‑Fi включите переключатель локальной сети.'],
    ['power_settings_new', '3. Запустите сервер', 'Нажмите большую кнопку питания на вкладке «Сервер». Сервер продолжит работать в фоне, а в шторке уведомлений появится кнопка остановки.'],
    ['open_in_browser', '4. Откройте сайт', '«Открыть в браузере» запустит системный браузер, «Просмотр» — встроенное окно с кнопками навигации и обновления.']
  ];
  const html = steps.map(s =>
    '<div class="option" style="pointer-events:none"><div class="option-ic">' + ic(s[0]) + '</div>' +
    '<div class="option-copy"><div class="option-title">' + s[1] + '</div><div class="option-desc">' + s[2] + '</div></div></div>').join('') +
    '<div class="form-note" style="margin-top:14px">' + ic('bookmark') + '<span>Пресеты на вкладке «Пресеты» запоминают порт и источник и запускают сервер одним касанием.</span></div>' +
    '<div class="form-note" style="margin-top:10px">' + ic('palette') + '<span>Тему, цветовую схему и контраст можно настроить на вкладке «Дизайн».</span></div>';
  openSheet('about', 'Как пользоваться', 'Коротко о главном', html);
}

function openCreditsSheet() {
  const rows = [
    ['palette', 'Material 3 и Material You', 'Цветовые схемы строятся на Material Color Utilities 0.4.0: динамический цвет из обоев и семь фирменных оттенков.'],
    ['language', 'Roboto', 'Переменный шрифт Roboto для кириллицы и латиницы (Apache License 2.0).'],
    ['flare', 'Material Symbols Rounded', 'Библиотека иконок Google Material Symbols (Apache License 2.0).'],
    ['code', 'Сборка без Gradle', 'Ресурсы — aapt2, код — javac и d8, подпись — apksig. Сервер и мост написаны на Java, интерфейс — на HTML/CSS/JS.']
  ];
  const html = rows.map(s =>
    '<div class="option" style="pointer-events:none"><div class="option-ic">' + ic(s[0]) + '</div>' +
    '<div class="option-copy"><div class="option-title">' + s[1] + '</div><div class="option-desc">' + s[2] + '</div></div></div>').join('') +
    '<div class="form-note" style="margin-top:14px">' + ic('info') + '<span>LocalHost ' + esc(A.device.version || '1.0.0') + ' · офлайн-приложение, без рекламы и аналитики.</span></div>';
  openSheet('credits', 'О технологиях', 'Что внутри', html);
}
