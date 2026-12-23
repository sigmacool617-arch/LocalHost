'use strict';
/* LocalHost — сценарии, события и запуск */

/* ---------- Порт: проверка и изменение ---------- */
function portStateNow() {
  const raw = A.portDraftRaw != null ? A.portDraftRaw : String(validPort(A.state.port) ? A.state.port : (A.snap.port || 8080));
  const t = String(raw).trim();
  if (!/^\d{1,5}$/.test(t)) return { raw, invalid: true, port: NaN };
  const p = parseInt(t, 10);
  if (!validPort(p)) return { raw, invalid: true, port: NaN };
  return { raw, invalid: false, port: p };
}

function scheduleCheckPort(delay) {
  clearTimeout(A.checkTimer);
  if (A.snap.running) {
    A.portStatus = { key: '', status: 'running' };
    renderPortCard();
    return;
  }
  const st = portStateNow();
  if (st.invalid) {
    A.portStatus = { key: '', status: 'invalid' };
    renderPortCard();
    return;
  }
  const key = st.port + '|' + (A.state.lan ? '1' : '0');
  if (A.portStatus && A.portStatus.key === key && A.portStatus.status !== 'checking') {
    renderPortCard();
    return;
  }
  A.portStatus = { key, status: 'checking' };
  renderPortCard();
  A.checkTimer = setTimeout(() => {
    const cur = portStateNow();
    if (cur.invalid || A.snap.running) return;
    const k = cur.port + '|' + (A.state.lan ? '1' : '0');
    if (!A.portStatus || A.portStatus.key !== k || A.portStatus.status !== 'checking') return;
    let status = 'busy';
    try {
      const res = B.call('checkPort', cur.port, !!A.state.lan);
      if (res === 'free' || res === 'busy' || res === 'invalid') status = res === 'invalid' ? 'busy' : res;
    } catch (e) { }
    A.portStatus = { key: k, status };
    renderPortCard();
  }, delay == null ? 160 : delay);
}

function setPortValue(np) {
  np = clamp(Math.round(Number(np) || MIN_PORT), MIN_PORT, MAX_PORT);
  A.state.port = np;
  A.portDraftRaw = null;
  saveState();
  const inp = $('portInput');
  if (inp) inp.value = String(np);
  renderServer();
  scheduleCheckPort();
}

function adjustPort(delta) {
  if (A.snap.running || A.busy) return;
  const st = portStateNow();
  const base = st.invalid ? (validPort(A.state.port) ? A.state.port : 8080) : st.port;
  setPortValue(base + delta);
}

function onPortInput() {
  const inp = $('portInput');
  let v = inp.value.replace(/\D+/g, '').slice(0, 5);
  if (v !== inp.value) inp.value = v;
  A.portDraftRaw = v;
  const p = /^\d{1,5}$/.test(v) ? parseInt(v, 10) : NaN;
  if (validPort(p)) { A.state.port = p; saveState(); }
  renderServer();
  scheduleCheckPort();
}

function onPortBlur() {
  const st = portStateNow();
  A.portDraftRaw = null;
  if (!st.invalid) { A.state.port = st.port; saveState(); }
  const inp = $('portInput');
  if (inp) inp.value = String(A.state.port);
  renderServer();
  scheduleCheckPort(0);
}

function bindPortInput() {
  const inp = $('portInput');
  inp.addEventListener('focus', () => {
    setTimeout(() => { try { inp.select(); } catch (e) { } }, 20);
  });
  inp.addEventListener('input', onPortInput);
  inp.addEventListener('blur', onPortBlur);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); try { inp.blur(); } catch (err) { } } });
}

function toggleLan() {
  if (A.snap.running || A.busy) return;
  A.state.lan = !A.state.lan;
  saveState();
  const sw = $('lanSwitch');
  sw.classList.toggle('on', A.state.lan);
  sw.setAttribute('aria-checked', A.state.lan ? 'true' : 'false');
  A.portStatus = { key: '', status: 'checking' };
  scheduleCheckPort(0);
}

/* ---------- Запуск и остановка ---------- */
function resetLogTracking() {
  A.lastLogsKey = '';
  A.lastTopLogId = 0;
}

function doStart(opts) {
  opts = opts || {};
  if (A.busy) return;
  const port = A.state.port;
  if (!validPort(port)) { showSnack(t('Сначала укажите порт от 1024 до 49151')); return; }
  A.portDraftRaw = null;
  saveState();
  A.busy = true; A.busyLabel = 'Запуск…';
  hideSnack();
  renderServer();
  setTimeout(() => {
    let r = null;
    try { r = B.json('startServer', port, !!A.state.lan); } catch (e) { r = null; }
    A.busy = false; A.busyLabel = '';
    if (r && r.ok) {
      resetLogTracking();
      if (r.snapshot) applySnapshot(r.snapshot);
      renderServer(); renderPresets(); renderJournal();
      if (!opts.silent) showSnack(t('Сервер запущен на порту {port}{lan}', { port: port, lan: A.state.lan ? t(' · доступен по Wi‑Fi') : '' }));
    } else {
      const code = r && r.code;
      if (code === 'busy') A.portStatus = { key: port + '|' + (A.state.lan ? '1' : '0'), status: 'busy' };
      renderServer();
      scheduleCheckPort(0);
      showSnack((r && r.error) || t('Не удалось запустить сервер'), null, null, 4200);
    }
  }, 50);
}

function doStop(opts) {
  opts = opts || {};
  if (A.busy) return;
  A.busy = true; A.busyLabel = 'Остановка…';
  renderServer();
  setTimeout(() => {
    let r = null;
    try { r = B.json('stopServer'); } catch (e) { r = null; }
    A.busy = false; A.busyLabel = '';
    if (r && r.ok && r.snapshot) applySnapshot(r.snapshot);
    else { A.snap.running = false; }
    renderServer(); renderPresets(); renderJournal();
    scheduleCheckPort(0);
    if (!opts.silent) showSnack(t('Сервер остановлен'));
  }, 40);
}

function startServerAt(port, lan, cb) {
  if (!validPort(port)) {
    const r = { ok: false, code: 'invalid', error: t('Порт должен быть от 1024 до 49151') };
    showSnack(r.error);
    if (cb) cb(r);
    return;
  }
  A.state.port = port;
  A.state.lan = !!lan;
  A.portDraftRaw = null;
  saveState();
  A.busy = true; A.busyLabel = 'Запуск…';
  renderServer();
  setTimeout(() => {
    let r = null;
    try { r = B.json('startServer', port, !!lan); } catch (e) { r = null; }
    A.busy = false; A.busyLabel = '';
    if (r && r.ok) {
      resetLogTracking();
      if (r.snapshot) applySnapshot(r.snapshot);
      renderServer(); renderPresets();
    } else {
      if (r && r.code === 'busy') A.portStatus = { key: port + '|' + (lan ? '1' : '0'), status: 'busy' };
      renderServer();
      scheduleCheckPort(0);
    }
    if (cb) cb(r || { ok: false, error: t('Не удалось запустить сервер') });
  }, 50);
}

/* ---------- Применение источника ---------- */
function applySourceNative(mode, uri, name, newPort) {
  return new Promise(resolve => {
    if (A.pendingSource) {
      const old = A.pendingSource;
      A.pendingSource = null;
      clearTimeout(old.timer);
      old.resolve({ ok: false, error: t('Операция отменена новым выбором') });
    }
    const timer = setTimeout(() => {
      if (A.pendingSource && A.pendingSource.timer === timer) {
        A.pendingSource = null;
        resolve({ ok: false, error: t('Превышено время ожидания. Попробуйте ещё раз.') });
      }
    }, 60000);
    A.pendingSource = { resolve, timer };
    let started = 'started';
    try { started = B.call('applySource', mode || 'demo', uri || '', name || '', newPort || 0); }
    catch (e) { started = 'error'; }
    if (started !== 'started') {
      if (A.pendingSource && A.pendingSource.timer === timer) {
        A.pendingSource = null;
        clearTimeout(timer);
        resolve({ ok: false, error: t('Не удалось запустить применение источника') });
      }
    }
  });
}

async function applySourceFlow(mode, uri, name, opts) {
  opts = opts || {};
  A.applyingSource = true;
  renderSourceCard();
  const r = await applySourceNative(mode, uri, name, opts.newPort || 0);
  A.applyingSource = false;
  if (!r) {
    showSnack(t('Не удалось применить источник'));
    renderServer();
    return null;
  }
  if (!r.ok) {
    showSnack(r.error || t('Не удалось применить источник'), null, null, 4200);
    renderServer();
    if (!A.snap.running) scheduleCheckPort(0);
    return r;
  }
  if (r.snapshot) applySnapshot(r.snapshot);
  renderServer(); renderPresets(); updateTabsUI();
  if (!opts.silent) {
    if (r.wasRunning) {
      if (r.restartError) showSnack(t('Источник сохранён, но сервер не перезапустился: {err}', { err: r.restartError }), null, null, 4800);
      else if (r.restarted) showSnack(t('Источник изменён — сервер перезапущен'));
      else showSnack(t('Источник изменён'));
    } else {
      showSnack(t('Источник изменён'));
    }
  }
  if (!A.snap.running) scheduleCheckPort(0);
  return r;
}

function handleSourceAppliedEvent(d) {
  const p = A.pendingSource;
  if (p) {
    A.pendingSource = null;
    clearTimeout(p.timer);
    p.resolve((d && typeof d === 'object') ? d : { ok: false, error: t('Нет ответа от сервера') });
  } else if (d && d.snapshot) {
    applySnapshot(d.snapshot);
    renderServer(); renderPresets(); updateTabsUI();
    if (!A.snap.running) scheduleCheckPort(0);
  }
}

function handlePickerEvent(d) {
  if (d.purpose === 'preset') { handlePresetPicked(d); return; }
  if (d.cancelled) return;
  if (!d.ok) { showSnack(d.error || t('Не удалось прочитать источник'), null, null, 4200); return; }
  const s = d.source || {};
  applySourceFlow(s.mode, s.uri || '', s.name || '');
}

function onSourceOption(kind) {
  if (kind === 'tree' || kind === 'file') {
    closeSheet();
    setTimeout(() => { B.call('pickSource', kind, 'active'); }, 140);
  } else if (kind === 'demo') {
    closeSheet();
    setTimeout(() => { applySourceFlow('demo', '', 'Демо-сайт'); }, 180);
  }
}

/* ---------- Пресеты ---------- */
function findPreset(id) { return (A.state.presets || []).find(p => p.id === id); }
function presetHasSource(p) { return p.mode === 'demo' || p.mode === 'tree' || p.mode === 'file'; }
function presetSourceArgs(p) {
  return [p.mode, p.mode === 'tree' || p.mode === 'file' ? (p.uri || '') : '', p.mode === 'demo' ? 'Демо-сайт' : (p.sourceName || '')];
}

async function applyPreset(id) {
  const p = findPreset(id);
  if (!p) return;
  if (A.busy || A.applyingSource) { showSnack(t('Дождитесь завершения операции')); return; }
  const hasSrc = presetHasSource(p);
  A.state.port = p.port; A.portDraftRaw = null; saveState();
  if (A.snap.running) {
    if (hasSrc) {
      A.busy = true; A.busyLabel = 'Применение…';
      renderServer();
      const args = presetSourceArgs(p);
      const r = await applySourceNative(args[0], args[1], args[2], p.port);
      A.busy = false; A.busyLabel = '';
      if (r && r.ok) {
        if (r.snapshot) applySnapshot(r.snapshot);
        if (r.restartError) showSnack(t('Пресет сохранён, но сервер не перезапустился: {err}', { err: r.restartError }), null, null, 4800);
        else showSnack(t('Пресет «{name}» применён', { name: presetDisplayName(p.name) }));
      } else {
        showSnack((r && r.error) || t('Не удалось применить пресет'), null, null, 4200);
      }
      renderServer(); renderPresets();
    } else if (A.snap.port === p.port) {
      showSnack(t('Пресет «{name}» уже активен', { name: presetDisplayName(p.name) }));
    } else {
      renderServer();
      startServerAt(p.port, A.state.lan, (r) => {
        if (r && r.ok) showSnack(t('Пресет «{name}» применён — сервер перезапущен на порту {port}', { name: presetDisplayName(p.name), port: p.port }));
        else showSnack((r && r.error) || t('Не удалось перезапустить сервер'), null, null, 4200);
        renderPresets();
      });
    }
  } else {
    if (hasSrc) {
      const args = presetSourceArgs(p);
      const r = await applySourceFlow(args[0], args[1], args[2], { silent: true });
      if (r && r.ok) showSnack(t('Пресет «{name}» применён', { name: presetDisplayName(p.name) }));
    } else {
      showSnack(t('Пресет «{name}» применён: порт {port}', { name: presetDisplayName(p.name), port: p.port }));
    }
    renderServer(); renderPresets();
    scheduleCheckPort(0);
  }
  updateTabsUI();
  switchTab('server');
  renderServer();
}

async function launchPreset(id) {
  const p = findPreset(id);
  if (!p) return;
  if (A.busy || A.applyingSource) { showSnack(t('Дождитесь завершения операции')); return; }
  const hasSrc = presetHasSource(p);
  A.state.port = p.port; A.portDraftRaw = null; saveState();

  if (A.snap.running) {
    if (hasSrc) {
      A.busy = true; A.busyLabel = 'Запуск…';
      renderServer();
      const args = presetSourceArgs(p);
      const r = await applySourceNative(args[0], args[1], args[2], p.port);
      A.busy = false; A.busyLabel = '';
      if (r && r.ok) {
        if (r.snapshot) applySnapshot(r.snapshot);
        if (r.restartError) showSnack(t('Не удалось перезапустить сервер: {err}', { err: r.restartError }), null, null, 4800);
        else showSnack(t('Пресет «{name}» запущен на порту {port}', { name: presetDisplayName(p.name), port: p.port }));
      } else {
        showSnack((r && r.error) || t('Не удалось запустить пресет'), null, null, 4200);
      }
      renderServer(); renderPresets(); updateTabsUI();
    } else {
      startServerAt(p.port, A.state.lan, (r) => {
        if (r && r.ok) showSnack(t('Пресет «{name}» запущен на порту {port}', { name: presetDisplayName(p.name), port: p.port }));
        else showSnack((r && r.error) || t('Не удалось запустить пресет'), null, null, 4200);
        renderPresets();
      });
    }
    updateTabsUI();
    switchTab('server');
    return;
  }

  if (hasSrc) {
    const args = presetSourceArgs(p);
    const r = await applySourceFlow(args[0], args[1], args[2], { silent: true });
    if (!r || !r.ok) { renderServer(); switchTab('server'); return; }
  }
  switchTab('server');
  startServerAt(p.port, A.state.lan, (r) => {
    if (r && r.ok) showSnack(t('Пресет «{name}» запущен на порту {port}', { name: presetDisplayName(p.name), port: p.port }) + (A.state.lan ? t(' · доступен по Wi‑Fi') : ''));
    else showSnack((r && r.error) || t('Не удалось запустить пресет'), null, null, 4200);
    renderPresets(); updateTabsUI();
  });
  renderPresets();
  updateTabsUI();
}

function openPresetMenu(anchor, id) {
  const p = findPreset(id);
  if (!p) return;
  openMenu(anchor, [
    { icon: 'check', label: t('Применить'), onClick: () => applyPreset(id) },
    { icon: 'edit', label: t('Изменить'), onClick: () => openPresetSheet(id) },
    { icon: 'folder_copy', label: t('Дублировать'), onClick: () => duplicatePreset(id) },
    { icon: 'delete', label: t('Удалить'), danger: true, onClick: () => confirmDeletePreset(id, false) }
  ]);
}

function duplicatePreset(id) {
  const p = findPreset(id);
  if (!p) return;
  const copy = Object.assign({}, p, {
    id: genId(),
    name: (p.name + ' (копия)').slice(0, 60),
    tint: ((Number(p.tint) || 0) + 1) % 5
  });
  const idx = A.state.presets.indexOf(p);
  A.state.presets.splice(idx + 1, 0, copy);
  saveState();
  renderPresets(); updateTabsUI();
  showSnack(t('Создана копия пресета'));
}

function confirmDeletePreset(id, fromSheet) {
  const p = findPreset(id);
  if (!p) return;
  openDialog({
    icon: 'delete', danger: true,
    title: t('Удалить пресет?'),
    text: t('Пресет <b>{name}</b> (порт {port}) будет удалён. Сразу после удаления его можно вернуть.', { name: esc(presetDisplayName(p.name)), port: p.port }),
    actions: [
      { label: t('Отмена') },
      { label: t('Удалить'), danger: true, onClick: () => doDeletePreset(id, fromSheet) }
    ]
  });
}

function doDeletePreset(id, fromSheet) {
  const idx = A.state.presets.findIndex(x => x.id === id);
  if (idx < 0) return;
  const removed = A.state.presets.splice(idx, 1)[0];
  saveState();
  if (fromSheet) closeSheet();
  renderPresets(); updateTabsUI();
  showSnack(t('Пресет «{name}» удалён', { name: presetDisplayName(removed.name) }), t('Вернуть'), () => {
    A.state.presets.splice(Math.min(idx, A.state.presets.length), 0, removed);
    saveState(); renderPresets(); updateTabsUI();
  }, 5000);
}

function confirmResetPresets() {
  openDialog({
    icon: 'restart_alt',
    title: t('Сбросить пресеты?'),
    text: t('Список вернётся к пяти стандартным пресетам: <b>LocalHost, Vite, Python http.server, Live Server и Node.js</b>. Ваши пресеты будут удалены.'),
    actions: [
      { label: t('Отмена') },
      {
        label: t('Сбросить'), onClick: () => {
          A.state.presets = defaultPresets();
          saveState(); renderPresets(); updateTabsUI();
          showSnack(t('Пресеты сброшены к стандартным'));
        }
      }
    ]
  });
}

function handlePresetPicked(d) {
  if (d.cancelled) return;
  const pd = A.presetDraft;
  if (!pd || A.sheetKind !== 'preset') return;
  if (!d.ok) { showSnack(d.error || t('Не удалось прочитать источник'), null, null, 4200); return; }
  const s = d.source || {};
  pd.mode = s.mode === 'file' ? 'file' : 'tree';
  pd.uri = s.uri || '';
  pd.sourceName = s.name || '';
  pd.count = Number(s.count) || 0;
  renderPresetSheet(true);
  showSnack(t('Источник выбран: {name}', { name: pd.sourceName || t('без названия') }));
}

function savePresetFromSheet() {
  const pd = A.presetDraft;
  if (!pd) return;
  const name = String(pd.name || '').trim().replace(/\s+/g, ' ');
  const info = parseRawPort(pd.portRaw);
  if (!name) {
    const el = $('pfName');
    if (el) { el.classList.add('err'); try { el.focus(); } catch (e) { } }
    showSnack(t('Введите название пресета'));
    return;
  }
  if (info.invalid) {
    const el = $('pfPort');
    if (el) { try { el.focus(); } catch (e) { } }
    showSnack(t('Порт должен быть целым числом от 1024 до 49151'));
    return;
  }
  const srcMode = pd.mode === 'tree' || pd.mode === 'file';
  if (srcMode && !pd.uri) {
    showSnack(t(pd.mode === 'file' ? 'Выберите HTML-файл для пресета' : 'Выберите папку с сайтом для пресета'));
    return;
  }
  const data = {
    name,
    port: info.port,
    mode: pd.mode,
    uri: srcMode ? pd.uri : '',
    sourceName: srcMode ? (pd.sourceName || '') : (pd.mode === 'demo' ? 'Демо-сайт' : ''),
    count: srcMode ? (Number(pd.count) || 0) : 0
  };
  if (pd.editingId) {
    const p = findPreset(pd.editingId);
    if (!p) { closeSheet(); return; }
    Object.assign(p, data);
    saveState(); renderPresets(); updateTabsUI(); closeSheet();
    showSnack(t('Пресет сохранён'));
  } else {
    const p = Object.assign({ id: genId(), icon: pickIcon(name), tint: (A.state.presets.length || 0) % 5 }, data);
    A.state.presets.push(p);
    saveState(); renderPresets(); updateTabsUI(); closeSheet();
    showSnack(t('Пресет «{name}» создан', { name: presetDisplayName(name) }));
  }
}

/* ---------- Журнал ---------- */
function confirmClearLogs() {
  if (!A.snap.logs || !A.snap.logs.length) return;
  openDialog({
    icon: 'delete_sweep', danger: true,
    title: t('Очистить журнал?'),
    text: t('Все записи журнала, счётчики запросов и объём отданных данных будут сброшены.') + (A.snap.running ? t(' Сервер продолжит работу.') : ''),
    actions: [
      { label: t('Отмена') },
      {
        label: t('Очистить'), danger: true, onClick: () => {
          resetLogTracking();
          try { B.call('clearLogs'); } catch (e) { }
          pollOnce(true);
          renderJournal(); updateTabsUI();
          showSnack(t('Журнал очищен'));
        }
      }
    ]
  });
}

/* ---------- Тема ---------- */
function onThemeMode(mode) {
  if (['light', 'system', 'dark'].indexOf(mode) < 0 || A.state.theme.mode === mode) return;
  A.state.theme.mode = mode;
  saveState();
  applyTheme();
}

function onPalette(id) {
  if (id !== 'dynamic' && !PALETTES.some(p => p.id === id)) return;
  if (id === 'dynamic' && !A.device.dynamicAvailable) {
    showSnack(t('Динамический цвет доступен на Android 12+ и берётся из обоев'));
    return;
  }
  if (A.state.theme.palette === id) return;
  A.state.theme.palette = id;
  saveState();
  applyTheme();
}

function onContrast(c) {
  if (['standard', 'medium', 'high'].indexOf(c) < 0 || A.state.theme.contrast === c) return;
  A.state.theme.contrast = c;
  saveState();
  applyTheme();
}

function toggleAutoStart() {
  A.state.autoStart = !A.state.autoStart;
  saveState();
  renderDesign();
  showSnack(A.state.autoStart ? t('Сервер будет запускаться при открытии приложения') : t('Автозапуск при открытии выключен'));
}

function onLang(lang) {
  if (['system', 'ru', 'en'].indexOf(lang) < 0 || A.state.lang === lang) return;
  A.state.lang = lang;
  saveState();
  applyLanguage();
}

function applyLanguage() {
  const lang = currentLang();
  document.documentElement.lang = lang;
  syncNativeLang();
  applyStaticI18n();
  if (A.menuOpen) closeMenu();
  if (A.dialogOpen) closeDialog();
  if (!A.state) return;
  renderAll();
  const kind = A.sheetKind;
  if (kind === 'source') openSourceSheet();
  else if (kind === 'preset') renderPresetSheet(true);
  else if (kind === 'about') openAboutSheet();
  else if (kind === 'credits') openCreditsSheet();
}

/* ---------- Открытие сайта ---------- */
function copyToClipboard(text, okMsg) {
  if (!text) return;
  const r = B.call('copyText', text);
  showSnack(r === 'error' ? t('Не удалось скопировать') : (okMsg || t('Скопировано')));
}

function openBrowser() {
  if (!A.snap.running) { showSnack(t('Сначала запустите сервер')); return; }
  const url = A.snap.url || ('http://127.0.0.1:' + A.snap.port);
  const r = B.call('openExternal', url);
  if (r === 'error') showSnack(t('Не нашлось браузера для открытия адреса'));
}

function openPreview() {
  if (!A.snap.running) { showSnack(t('Сначала запустите сервер')); return; }
  const url = A.snap.url || ('http://127.0.0.1:' + A.snap.port);
  const T = A.theme || {};
  const payload = JSON.stringify({
    primary: T.primary, surface: T.surface, onSurface: T.onSurface,
    surfaceContainer: T.surfaceContainer, surfaceContainerHigh: T.surfaceContainerHigh,
    outlineVariant: T.outlineVariant, error: T.error, errorContainer: T.errorContainer,
    onErrorContainer: T.onErrorContainer, inverseSurface: T.inverseSurface,
    inverseOnSurface: T.inverseOnSurface, primaryContainer: T.primaryContainer,
    onPrimaryContainer: T.onPrimaryContainer, dark: !!T.dark, lang: currentLang()
  });
  const r = B.call('openPreview', url, payload);
  if (r === 'error') showSnack(t('Не удалось открыть просмотр'));
}

/* ---------- Снимки и опрос ---------- */
function applySnapshot(raw) {
  if (!raw || typeof raw !== 'object') return;
  const s = normalizeSnapshot(raw);
  const prev = A.snap || normalizeSnapshot({});
  A.snap = s;
  A.lastPollKey = snapKey(s);
  const sk = serverKeyOf(s);
  const prevLogs = (prev.logs || []).length;
  const nextLogs = (s.logs || []).length;
  const serverChanged = sk !== A.lastServerKey || !!prev.running !== !!s.running;
  if (serverChanged) {
    A.lastServerKey = sk;
    renderServer();
    renderPresets();
    if (prev.running && !s.running) scheduleCheckPort(0);
    else if (!s.running && (prevLogs === 0) !== (nextLogs === 0)) updateTabsUI();
  }
  renderJournal();
  if (prevLogs === 0 && nextLogs > 0) updateTabsUI();
  if (prevLogs > 0 && nextLogs === 0) updateTabsUI();
}

function pollOnce(force) {
  if (!hasAndroid) return;
  let raw = null;
  try { raw = B.call('getSnapshot'); } catch (e) { raw = null; }
  if (typeof raw !== 'string') return;
  let s = null;
  try { s = JSON.parse(raw); } catch (e) { s = null; }
  if (!s) return;
  const ns = normalizeSnapshot(s);
  const k = snapKey(ns);
  if (!force && k === A.lastPollKey) return;
  A.lastPollKey = k;
  applySnapshot(ns);
}

function refreshDevice() {
  try {
    const raw = B.call('bootstrap');
    if (!raw) return;
    const b = JSON.parse(raw);
    if (!b || !b.device) return;
    const prev = A.device;
    const prevLang = currentLang();
    A.device = Object.assign({}, prev, b.device);
    const dynChanged = !!prev.dynamicAvailable !== !!A.device.dynamicAvailable;
    const seedChanged = (prev.wallpaperSeed || '') !== (A.device.wallpaperSeed || '');
    if (!A.state) return;
    const langChanged = currentLang() !== prevLang;
    if (A.state.theme.palette === 'dynamic' && !A.device.dynamicAvailable) {
      A.state.theme.palette = 'indigo';
      saveState();
      applyTheme();
    } else if (A.state.theme.mode === 'system' || (A.state.theme.palette === 'dynamic' && (dynChanged || seedChanged))) {
      applyTheme();
    } else {
      renderDesign();
    }
    if (langChanged) applyLanguage();
  } catch (e) { }
}

function onResume() {
  A.paused = false;
  refreshDevice();
  pollOnce(true);
}

function handleEvent(type, json) {
  let d = {};
  if (json) {
    try { d = (typeof json === 'string') ? JSON.parse(json) : json; } catch (e) { d = {}; }
  }
  if (!d || typeof d !== 'object') d = {};
  if (type === 'resume') onResume();
  else if (type === 'pause') { A.paused = true; if (A.menuOpen) closeMenu(); }
  else if (type === 'config') {
    if (typeof d.systemDark === 'boolean' && A.device.systemDark !== d.systemDark) {
      A.device.systemDark = d.systemDark;
      if (A.state && A.state.theme.mode === 'system') applyTheme();
    }
  }
  else if (type === 'toast') { if (d.text) showSnack(d.text); }
  else if (type === 'picker') handlePickerEvent(d);
  else if (type === 'sourceApplied') handleSourceAppliedEvent(d);
}
window.__lsEvent = handleEvent;

window.__lsBack = function () {
  if (A.dialogOpen) {
    const fn = A.dialogClose;
    if (fn) fn(); else closeDialog();
    return true;
  }
  if (A.menuOpen) { closeMenu(); return true; }
  if (A.sheetKind) { closeSheet(); return true; }
  if (A.tab !== 'server') { switchTab('server'); return true; }
  return false;
};

/* ---------- Привязка событий ---------- */
function bindEvents() {
  // Навигация
  $('navInner').addEventListener('click', e => {
    const btn = e.target.closest('.nav-item');
    if (!btn) return;
    closeMenu();
    switchTab(btn.dataset.tab);
  });
  $('btnTheme').addEventListener('click', () => switchTab('design'));
  $('btnInfo').addEventListener('click', openAboutSheet);
  $('btnClearTop').addEventListener('click', confirmClearLogs);
  $('btnClearLogs').addEventListener('click', confirmClearLogs);
  document.querySelectorAll('.pane').forEach(p => {
    p.addEventListener('scroll', () => {
      if (p.classList.contains('active')) $('topbar').classList.toggle('scrolled', p.scrollTop > 4);
      if (A.menuOpen) closeMenu();
    }, { passive: true });
  });

  // Сервер
  $('btnPower').addEventListener('click', () => {
    if (A.busy) return;
    if (A.snap.running) doStop(); else doStart();
  });
  $('btnOpen').addEventListener('click', openBrowser);
  $('btnPreview').addEventListener('click', openPreview);
  $('btnCopyUrl').addEventListener('click', () => copyToClipboard($('heroUrl').textContent, t('Адрес скопирован')));
  $('btnCopyLan').addEventListener('click', () => copyToClipboard($('heroLanUrl').textContent, t('Адрес для локальной сети скопирован')));
  $('sourceCard').addEventListener('click', openSourceSheet);
  $('sourceCard').addEventListener('keydown', e => {
    if (e.target !== $('sourceCard')) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSourceSheet(); }
  });
  $('portMinus').addEventListener('click', () => adjustPort(-1));
  $('portPlus').addEventListener('click', () => adjustPort(1));
  $('quickChips').addEventListener('click', e => {
    const ch = e.target.closest('.chip');
    if (!ch || ch.disabled) return;
    setPortValue(Number(ch.dataset.port));
  });
  $('lanSwitch').addEventListener('click', toggleLan);
  bindPortInput();

  // Пресеты
  $('presetsList').addEventListener('click', e => {
    const card = e.target.closest('.preset-card');
    if (!card) return;
    const id = card.dataset.pid;
    const actEl = e.target.closest('[data-act]');
    if (actEl) {
      e.stopPropagation();
      if (actEl.dataset.act === 'launch') launchPreset(id);
      else if (actEl.dataset.act === 'more') openPresetMenu(actEl, id);
      return;
    }
    applyPreset(id);
  });
  $('btnResetPresets').addEventListener('click', confirmResetPresets);
  $('addPresetFab').addEventListener('click', () => openPresetSheet(null));

  // Дизайн
  $('segMode').addEventListener('click', e => {
    const b = e.target.closest('[data-mode]');
    if (b) onThemeMode(b.dataset.mode);
  });
  $('paletteGrid').addEventListener('click', e => {
    const b = e.target.closest('[data-pal]');
    if (b) onPalette(b.dataset.pal);
  });
  $('segContrast').addEventListener('click', e => {
    const b = e.target.closest('[data-contrast]');
    if (b) onContrast(b.dataset.contrast);
  });
  const segLang = $('segLang');
  if (segLang) segLang.addEventListener('click', e => {
    const b = e.target.closest('[data-lang]');
    if (b) onLang(b.dataset.lang);
  });
  $('autoStartSwitch').addEventListener('click', toggleAutoStart);
  $('btnAbout').addEventListener('click', openAboutSheet);
  $('btnAboutCredits').addEventListener('click', openCreditsSheet);

  // Шторка
  $('sheetScrim').addEventListener('click', closeSheet);
  $('sheetClose').addEventListener('click', closeSheet);
  $('sheetContent').addEventListener('click', onSheetClick);

  // Диалог, меню
  $('dialogScrim').addEventListener('click', () => {
    if (!A.dialogOpen) return;
    const fn = A.dialogClose;
    if (fn) fn(); else closeDialog();
  });
  $('menuScrim').addEventListener('click', closeMenu);
  window.addEventListener('resize', () => { if (A.menuOpen) closeMenu(); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (A.dialogOpen) { const fn = A.dialogClose; if (fn) fn(); else closeDialog(); }
    else if (A.menuOpen) closeMenu();
    else if (A.sheetKind) closeSheet();
  });
}

function onSheetClick(e) {
  const t = e.target;
  if (!t || !t.closest) return;
  const src = t.closest('[data-src]');
  if (src) { onSourceOption(src.dataset.src); return; }
  if (A.sheetKind !== 'preset') return;
  const pd = A.presetDraft;
  if (!pd) return;
  const pm = t.closest('[data-pmode]');
  if (pm) {
    const m = pm.dataset.pmode;
    if (m === 'file') {
      if (pd.mode !== 'tree' && pd.mode !== 'file') pd.mode = 'tree';
    } else pd.mode = m;
    renderPresetSheet(true);
    return;
  }
  const step = t.closest('[data-pstep]');
  if (step) {
    const delta = Number(step.dataset.pstep) || 0;
    const info = parseRawPort(pd.portRaw);
    const base = info.invalid ? (validPort(A.state.port) ? A.state.port : 8080) : info.port;
    const np = clamp(base + delta, MIN_PORT, MAX_PORT);
    pd.portRaw = String(np); pd.port = np;
    const inp = $('pfPort');
    if (inp) inp.value = pd.portRaw;
    updatePresetPortUI();
    return;
  }
  const pick = t.closest('[data-pick]');
  if (pick) {
    const kind = pick.dataset.pick === 'file' ? 'file' : 'tree';
    pd.mode = kind;
    B.call('pickSource', kind, 'preset');
    return;
  }
  const act = t.closest('[data-pact]');
  if (act) {
    const a = act.dataset.pact;
    if (a === 'cancel') closeSheet();
    else if (a === 'save') savePresetFromSheet();
    else if (a === 'delete') { if (pd.editingId) confirmDeletePreset(pd.editingId, true); }
    else if (a === 'unpick') { pd.uri = ''; pd.sourceName = ''; pd.count = 0; renderPresetSheet(true); }
  }
}

/* ---------- Автозапуск и старт ---------- */
function maybeAutoStart() {
  if (A.autoStarted) return;
  A.autoStarted = true;
  if (!A.state.autoStart || A.snap.running) return;
  setTimeout(() => {
    if (A.state.autoStart && !A.snap.running && !A.busy && !A.applyingSource) doStart({ silent: false });
  }, 700);
}

function init() {
  recordStaticI18n();
  hydrateIcons(document);
  let boot = {};
  try {
    const raw = B.call('bootstrap');
    boot = raw ? JSON.parse(raw) : {};
  } catch (e) { boot = {}; }
  if (boot && boot.device) A.device = Object.assign({}, A.device, boot.device);
  A.state = loadState(boot && boot.state ? boot.state : '');
  if (boot && boot.snapshot) {
    A.snap = normalizeSnapshot(boot.snapshot);
  } else {
    A.snap = normalizeSnapshot({});
  }
  A.lastServerKey = serverKeyOf(A.snap);
  A.lastPollKey = snapKey(A.snap);
  A.lastLogsKey = '';
  A.lastTopLogId = 0;

  document.documentElement.lang = currentLang();
  syncNativeLang();
  applyStaticI18n();
  applyTheme({ silent: true });
  renderAll();
  bindEvents();
  switchTab('server');
  scheduleCheckPort(0);

  A.pollTimer = setInterval(() => { if (!A.paused) pollOnce(false); }, 800);
  A.tickTimer = setInterval(updateStats, 1000);
  maybeAutoStart();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
