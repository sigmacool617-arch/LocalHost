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
  device: { sdk: 0, android: '', version: '1.0.0', localIp: '', systemDark: false, dynamicAvailable: false, wallpaperSeed: '', wallpaperPrimary: '', wallpaperSecondary: '', wallpaperTertiary: '' },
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
function fmtCount(n, one, few, many) { return fmtInt(n) + '\u00A0' + plural(Number(n) || 0, one, few, many); }
function fmtBytes(b) {
  b = Number(b) || 0;
  if (b < 1024) return Math.round(b) + ' Б';
  const u = ['КБ', 'МБ', 'ГБ', 'ТБ'];
  let i = -1, v = b;
  do { v /= 1024; i++; } while (v >= 1024 && i < u.length - 1);
  const s = v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2).replace(/\.?0+$/, '');
  return s.replace('.', ',') + ' ' + u[i];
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
  const d = { port: 8080, lan: false, autoStart: false, theme: defaultTheme(), presets: defaultPresets() };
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
