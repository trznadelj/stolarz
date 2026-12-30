// S347: nakładka diagnostyczna "Test pilota / zdarzeń TV" (Samsung Tizen).
// Zbiera realne zdarzenia (keydown/keyup/mouse/pointer/click/contextmenu/touch/focus/blur/wheel),
// pokazuje je na żywo (czcionka pod 960×540 CSS px), zapisuje ostatnie 200 w localStorage
// i wysyła POST /api/feedback ("TV diag: ..."). Nie wymaga logowania.
import { keyAction, pointerNavDelta, pointerNavAction } from './tv-mode.js';

export const TV_DIAG_EVENTS = Object.freeze([
  'keydown', 'keyup', 'mousedown', 'mouseup', 'mousemove',
  'pointerdown', 'pointerup', 'pointermove', 'pointerrawupdate',
  'click', 'contextmenu', 'touchstart', 'focusin', 'blur', 'wheel'
]);
export const TV_DIAG_MAX_EVENTS = 200;
export const TV_DIAG_VISIBLE = 14;
export const TV_DIAG_TEXT_MAX = 4000;
export const TV_DIAG_STORAGE_KEY = 'stolarz_tvdiag_log';

export function tvDiagWanted(search) {
  let q = null;
  try { q = new URLSearchParams(String(search == null ? '' : search)); } catch (e) { q = null; }
  if (!q) return false;
  const v = q.get('tvdiag');
  return v === '1' || v === 'true';
}

export function formatTvDiagTime(ts) {
  const n = Number(ts);
  if (!isFinite(n) || n <= 0) return '';
  try { return new Date(n).toISOString().slice(11, 23); } catch (e) { return ''; }
}

function tagOfTarget(target) {
  if (!target) return 'none';
  if (target.nodeType === 9) return '#document';
  const tag = String(target.tagName || target.nodeName || '?').toLowerCase();
  const id = target.id ? String(target.id) : '';
  return id ? (tag + '#' + id) : tag;
}

const round1 = (v) => Math.round((Number(v) || 0) * 10) / 10;

// Zwięzły, jednolinijkowy opis zdarzenia dla TV i logu.
export function formatTvDiagEvent(e, ts) {
  if (!e) return '';
  const type = String(e.type || '?');
  const parts = [];
  if (ts != null) { const t = formatTvDiagTime(ts); if (t) parts.push(t); }
  parts.push(type);
  const isKey = /^key/.test(type);
  const isPointer = type.indexOf('pointer') === 0 || type === 'pointerrawupdate';
  const isMouse = /^(mouse|pointer|click|contextmenu|wheel)/.test(type);
  const push = (k, v) => { if (v !== undefined && v !== null) parts.push(k + '=' + v); };
  if (isKey) {
    push('key', String(e.key == null ? '' : e.key));
    push('code', String(e.code == null ? '' : e.code));
    push('kc', e.keyCode == null ? (e.which == null ? '' : e.which) : e.keyCode);
    push('which', e.which == null ? (e.keyCode == null ? '' : e.keyCode) : e.which);
    push('rep', e.repeat ? 1 : 0);
  }
  if (isMouse) {
    push('btn', e.button == null ? -1 : e.button);
    if (e.buttons != null) push('btns', e.buttons);
    if (isPointer) {
      push('pt', String(e.pointerType == null ? '' : e.pointerType));
      push('pid', e.pointerId == null ? '' : e.pointerId);
      if (e.isPrimary === false) push('aux', 1);
    }
    if (e.clientX != null) push('x', Math.round(Number(e.clientX) || 0));
    if (e.clientY != null) push('y', Math.round(Number(e.clientY) || 0));
    if (e.movementX != null || e.movementY != null) {
      push('mx', round1(e.movementX));
      push('my', round1(e.movementY));
    }
    if (type === 'wheel' && e.deltaY != null) push('dy', Math.round(Number(e.deltaY) || 0));
  }
  if (type === 'touchstart') {
    push('touch', e.touches ? e.touches.length : 0);
    if (e.clientX != null) push('x', Math.round(Number(e.clientX) || 0));
    if (e.clientY != null) push('y', Math.round(Number(e.clientY) || 0));
  }
  if (type === 'focusin' || type === 'blur') {
    if (e.relatedTarget) push('from', tagOfTarget(e.relatedTarget));
  }
  push('tgt', tagOfTarget(e.target));
  push('def', e.defaultPrevented ? 'Y' : 'N');
  return parts.join(' ');
}

// Strzałka/OK/Powrót dla wskaźnika na nakładce (keydown).
export function tvDiagArrow(e) {
  if (!e) return '';
  const t = String(e.type || '');
  if (t !== 'keydown' && t !== 'keyup') return '';
  const a = keyAction(e);
  if (a === 'left') return '◀';
  if (a === 'right') return '▶';
  if (a === 'up') return '▲';
  if (a === 'down') return '▼';
  if (a === 'enter') return 'OK';
  if (a === 'back') return 'Powrót';
  return '';
}

export function formatTvDiagEnv(env) {
  const e = env || {};
  const parts = [];
  if (e.w != null || e.h != null) parts.push('win=' + (e.w != null ? e.w : '?') + 'x' + (e.h != null ? e.h : '?'));
  if (e.dpr != null) parts.push('dpr=' + e.dpr);
  if (e.sw != null || e.sh != null) parts.push('screen=' + (e.sw != null ? e.sw : '?') + 'x' + (e.sh != null ? e.sh : '?'));
  if (e.touch != null) parts.push('touch=' + (e.touch ? 1 : 0));
  if (e.hoverNone != null) parts.push('hoverNone=' + (e.hoverNone ? 1 : 0));
  if (e.pointerLock != null) parts.push('pointerLock=' + (e.pointerLock ? 1 : 0));
  if (e.platform) parts.push('platform=' + String(e.platform).slice(0, 60));
  const ua = String(e.ua || '').replace(/\s+/g, ' ').trim().slice(0, 220);
  let out = parts.join(' ');
  if (ua) out += (out ? '\n' : '') + 'UA=' + ua;
  return out || 'brak danych o urzadzeniu';
}

// Tekst zgłoszenia: "TV diag: " + środowisko + ostatnie zdarzenia (max 200, przycięte do 4000 znaków).
export function buildTvDiagText(events, env) {
  const list = Array.isArray(events) ? events.map((x) => String(x == null ? '' : (typeof x === 'string' ? x : (x.line || '')))).filter(Boolean) : [];
  const last = list.slice(-TV_DIAG_MAX_EVENTS).map((l) => l.slice(0, 300));
  const header = 'TV diag: ' + formatTvDiagEnv(env);
  const prefix = header.slice(0, TV_DIAG_TEXT_MAX) + '\n';
  let budget = TV_DIAG_TEXT_MAX - prefix.length;
  if (budget <= 0) return header.slice(0, TV_DIAG_TEXT_MAX);
  const kept = [];
  let used = 0;
  let skipped = 0;
  for (let i = last.length - 1; i >= 0; i--) {
    const cost = last[i].length + 1;
    if (used + cost > budget) { skipped = i + 1; break; }
    kept.push(last[i]); used += cost;
  }
  kept.reverse();
  let body = kept.join('\n');
  if (skipped > 0) {
    const note = '(pominięto starszych: ' + skipped + ')\n';
    if (prefix.length + note.length + body.length <= TV_DIAG_TEXT_MAX) body = note + body;
  }
  return (prefix + body).slice(0, TV_DIAG_TEXT_MAX);
}

export function buildTvDiagPayload(events, env) {
  const e = env || {};
  const ctx = { demo: null, project: 'TV diag' };
  if (e.w != null && e.h != null) ctx.win = String(e.w) + 'x' + e.h;
  if (e.dpr != null) ctx.dpr = e.dpr;
  return { text: buildTvDiagText(events, e), context: ctx };
}

export async function sendTvDiag(payload, fetchImpl) {
  const f = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!f) throw new Error('fetch unavailable');
  const body = payload || {};
  const res = await f('/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: String(body.text || ''), context: body.context || {} })
  });
  let data = null;
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) {
    const err = new Error((data && data.message) || ('HTTP ' + res.status));
    err.status = res.status;
    err.code = data && data.error;
    throw err;
  }
  return data || { ok: true };
}

export function pushTvDiagEvent(events, line, max) {
  const cap = Math.max(1, Number(max) || TV_DIAG_MAX_EVENTS);
  const out = Array.isArray(events) ? events.slice() : [];
  const s = String(line == null ? '' : line);
  if (s) out.push(s);
  return out.length > cap ? out.slice(out.length - cap) : out;
}

export function parseTvDiagStorage(raw) {
  if (!raw) return [];
  let arr = raw;
  if (typeof raw === 'string') { try { arr = JSON.parse(raw); } catch (e) { return []; } }
  if (!Array.isArray(arr)) return [];
  return arr.filter((x) => typeof x === 'string' && x).slice(-TV_DIAG_MAX_EVENTS);
}

export function readTvDiagLog(storage) {
  try { if (storage && typeof storage.getItem === 'function') return parseTvDiagStorage(storage.getItem(TV_DIAG_STORAGE_KEY)); } catch (e) {}
  return [];
}

export function writeTvDiagLog(storage, events) {
  try {
    if (storage && typeof storage.setItem === 'function') storage.setItem(TV_DIAG_STORAGE_KEY, JSON.stringify((Array.isArray(events) ? events : []).slice(-TV_DIAG_MAX_EVENTS)));
  } catch (e) {}
}

const DIAG_HTML = [
  '<div class="tv-diag-top">',
  '  <b>TEST PILOTA / ZDARZEŃ TV</b>',
  '  <span id="tv-diag-count">0 zdarzeń</span>',
  '  <span id="tv-diag-status"></span>',
  '</div>',
  '<div class="tv-diag-live">',
  '  <div class="tv-diag-box" id="tv-diag-cursor">KURSOR: dx=0 dy=0</div>',
  '  <div class="tv-diag-box" id="tv-diag-arrows">STRZAŁKI: —</div>',
  '  <div class="tv-diag-box" id="tv-diag-delta">dotknij pilotem / myszką…</div>',
  '</div>',
  '<ol id="tv-diag-list" class="tv-diag-list"></ol>',
  '<div class="tv-diag-btns">',
  '  <button type="button" id="tv-diag-clear">Wyczyść</button>',
  '  <button type="button" id="tv-diag-capture">Test przechwycenia</button>',
  '  <button type="button" id="tv-diag-send">Wyślij log do nas</button>',
  '  <button type="button" id="tv-diag-close">Zamknij</button>',
  '</div>',
  '<div id="tv-diag-toast" class="tv-diag-toast hidden"></div>'
].join('');

export function initTvDiag(opts) {
  const o = opts || {};
  const doc = o.document || (typeof document !== 'undefined' ? document : null);
  const win = o.window || (typeof window !== 'undefined' ? window : null);
  if (!doc || !doc.body) return null;
  const old = doc.getElementById('tv-diag');
  if (old && old.parentNode) old.parentNode.removeChild(old);
  const overlay = doc.createElement('div');
  overlay.id = 'tv-diag';
  overlay.className = 'tv-diag hidden';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', 'Test pilota / zdarzeń TV');
  overlay.innerHTML = DIAG_HTML;
  doc.body.appendChild(overlay);
  const $id = (id) => doc.getElementById(id);
  const listEl = $id('tv-diag-list');
  const countEl = $id('tv-diag-count');
  const statusEl = $id('tv-diag-status');
  const cursorEl = $id('tv-diag-cursor');
  const arrowEl = $id('tv-diag-arrows');
  const deltaEl = $id('tv-diag-delta');
  const clearBtn = $id('tv-diag-clear');
  const captureBtn = $id('tv-diag-capture');
  const sendBtn = $id('tv-diag-send');
  const closeBtn = $id('tv-diag-close');
  const toastEl = $id('tv-diag-toast');
  const navButtons = [clearBtn, captureBtn, sendBtn, closeBtn].filter(Boolean);
  let storage = null;
  try { storage = win && win.localStorage; } catch (e) { storage = null; }
  const now = () => (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const state = { open: false, destroyed: false, sending: false, events: readTvDiagLog(storage), openedAt: 0, lastPointerId: null, lastX: null, lastY: null, renderTimer: 0, saveTimer: 0, toastTimer: 0 };

  function envInfo() {
    const e = { w: win && win.innerWidth, h: win && win.innerHeight, dpr: win && win.devicePixelRatio };
    try { e.sw = win.screen && win.screen.width; e.sh = win.screen && win.screen.height; } catch (err) {}
    try {
      e.ua = (win.navigator && win.navigator.userAgent) || '';
      e.platform = (win.navigator && win.navigator.platform) || '';
      e.touch = !!(win.matchMedia && win.matchMedia('(pointer: coarse)').matches);
      e.hoverNone = !!(win.matchMedia && win.matchMedia('(hover: none)').matches);
    } catch (err) {}
    try { e.pointerLock = !!(doc.pointerLockElement); } catch (err) {}
    return e;
  }

  function setStatus(text) { if (statusEl) statusEl.textContent = String(text || ''); }
  function toast(text, ms) {
    if (!toastEl) return;
    toastEl.textContent = String(text || '');
    toastEl.classList.remove('hidden');
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => { if (toastEl) toastEl.classList.add('hidden'); state.toastTimer = 0; }, ms || 2500);
  }
  function addRawLine(line) {
    state.events = pushTvDiagEvent(state.events, line);
    scheduleSave();
    scheduleRender();
  }
  function diagLine(msg) { addRawLine(formatTvDiagTime(Date.now()) + ' diag ' + String(msg || '')); }

  function scheduleSave() {
    if (state.saveTimer) return;
    state.saveTimer = setTimeout(() => { state.saveTimer = 0; writeTvDiagLog(storage, state.events); }, 400);
  }
  function flushSave() {
    if (state.saveTimer) { clearTimeout(state.saveTimer); state.saveTimer = 0; }
    writeTvDiagLog(storage, state.events);
  }
  function scheduleRender() {
    if (state.renderTimer) return;
    state.renderTimer = setTimeout(() => { state.renderTimer = 0; render(); }, 50);
  }

  function updateLive(e, delta) {
    const type = String(e.type || '');
    const tgt = tagOfTarget(e.target);
    if (/^(mouse|pointer|click|contextmenu|wheel)/.test(type)) {
      const d = delta || { dx: round1(e.movementX), dy: round1(e.movementY), usedMovement: false };
      const dx = round1(d.dx), dy = round1(d.dy);
      if (cursorEl) cursorEl.textContent = 'KURSOR: dx=' + (dx > 0 ? '+' : '') + dx + ' dy=' + (dy > 0 ? '+' : '') + dy + ' x=' + Math.round(Number(e.clientX) || 0) + ' y=' + Math.round(Number(e.clientY) || 0);
      const nav = pointerNavAction(d.dx, d.dy);
      if (arrowEl && nav) arrowEl.textContent = 'STRZAŁKI: ' + ({ left: '◀', right: '▶', up: '▲', down: '▼' })[nav.action] + ' (ruch kursora)';
      if (deltaEl) deltaEl.textContent = 'typ=' + type + ' btn=' + (e.button == null ? '-' : e.button) + ' btns=' + (e.buttons == null ? '-' : e.buttons) + ' pt=' + (e.pointerType == null || e.pointerType === '' ? '-' : e.pointerType) + ' pid=' + (e.pointerId == null ? '-' : e.pointerId) + (d.usedMovement ? ' mov=1' : '') + ' tgt=' + tgt + ' def=' + (e.defaultPrevented ? 'Y' : 'N');
    }
    if (type === 'keydown' || type === 'keyup') {
      const ar = tvDiagArrow(e);
      if (arrowEl && ar) arrowEl.textContent = 'STRZAŁKI: ' + ar + '  ' + (type === 'keydown' ? 'keydown' : 'keyup');
      if (deltaEl) deltaEl.textContent = 'typ=' + type + ' key=' + String(e.key == null ? '' : e.key) + ' code=' + String(e.code == null ? '' : e.code) + ' kc=' + (e.keyCode == null ? '' : e.keyCode) + ' which=' + (e.which == null ? '' : e.which) + ' rep=' + (e.repeat ? 1 : 0) + ' tgt=' + tgt + ' def=' + (e.defaultPrevented ? 'Y' : 'N');
    }
    if (type === 'focusin' || type === 'blur') {
      if (deltaEl) deltaEl.textContent = 'typ=' + type + ' tgt=' + tgt + (e.relatedTarget ? ' from=' + tagOfTarget(e.relatedTarget) : '');
    }
  }

  function record(e) {
    if (!e || state.destroyed) return;
    const line = formatTvDiagEvent(e, Date.now());
    if (!line) return;
    let delta = null;
    const type = String(e.type || '');
    if (/^(mouse|pointer|click|contextmenu|wheel)/.test(type)) {
      const hasPrev = state.lastX != null && state.lastY != null;
      delta = pointerNavDelta(e, hasPrev ? { x: state.lastX, y: state.lastY } : null);
      if (e.clientX != null && e.clientY != null) { state.lastX = Number(e.clientX); state.lastY = Number(e.clientY); }
    }
    state.events = pushTvDiagEvent(state.events, line);
    updateLive(e, delta);
    scheduleSave();
    scheduleRender();
  }

  function render() {
    if (!listEl || state.destroyed) return;
    if (countEl) countEl.textContent = state.events.length + ' zdarzeń (max ' + TV_DIAG_MAX_EVENTS + ')';
    const last = state.events.slice(-TV_DIAG_VISIBLE).reverse();
    listEl.textContent = '';
    if (!last.length) {
      const li = doc.createElement('li');
      li.textContent = 'Brak zdarzeń — porusz pilotem / myszką, kliknij w ekran.';
      listEl.appendChild(li);
      return;
    }
    for (const line of last) {
      const li = doc.createElement('li');
      li.textContent = String(line).slice(0, 220);
      listEl.appendChild(li);
    }
  }

  function clear() {
    state.events = [];
    state.lastX = null; state.lastY = null;
    flushSave();
    if (cursorEl) cursorEl.textContent = 'KURSOR: dx=0 dy=0';
    if (arrowEl) arrowEl.textContent = 'STRZAŁKI: —';
    if (deltaEl) deltaEl.textContent = 'dotknij pilotem / myszką…';
    render();
  }

  function doCaptureTest() {
    const canvas = doc.getElementById('canvas');
    const lines = [];
    if (!canvas) lines.push('brak #canvas');
    else {
      try {
        if (typeof canvas.requestPointerLock === 'function') {
          const res = canvas.requestPointerLock();
          if (res && typeof res.then === 'function') {
            res.then(() => diagLine('pointerlock promise: OK')).catch((err) => diagLine('pointerlock promise: ' + ((err && err.name) || 'err')));
          }
          lines.push('requestPointerLock wywolane');
        } else lines.push('requestPointerLock: brak API');
      } catch (err) { lines.push('requestPointerLock blad: ' + ((err && err.name) || 'err')); }
      try {
        if (typeof canvas.setPointerCapture === 'function' && state.lastPointerId != null) {
          canvas.setPointerCapture(state.lastPointerId);
          const has = typeof canvas.hasPointerCapture === 'function' ? canvas.hasPointerCapture(state.lastPointerId) : null;
          lines.push('setPointerCapture id=' + state.lastPointerId + ': ' + (has === false ? 'brak' : 'ok'));
        } else lines.push('setPointerCapture: ' + (state.lastPointerId == null ? 'brak pointerId (najpierw kliknij)' : 'brak API'));
      } catch (err) { lines.push('setPointerCapture blad: ' + ((err && err.name) || 'err')); }
      try { lines.push('pointerLockElement=' + (doc.pointerLockElement ? (doc.pointerLockElement.id || 'element') : 'brak')); } catch (err) {}
    }
    lines.forEach((m) => diagLine(m));
    flushSave();
    render();
    toast('Test: ' + lines.join('; '), 4000);
  }

  async function doSend() {
    if (state.sending) return;
    state.sending = true;
    if (sendBtn) sendBtn.disabled = true;
    const payload = buildTvDiagPayload(state.events, envInfo());
    toast('Wysyłam…', 4000);
    try {
      const f = o.fetchImpl || (win && win.fetch ? win.fetch.bind(win) : (typeof fetch === 'function' ? fetch : null));
      await sendTvDiag(payload, f);
      toast('Wysłano', 2500);
      setStatus('wysłano ' + formatTvDiagTime(Date.now()));
    } catch (err) {
      toast('Nie wysłano: ' + ((err && err.message) || 'błąd') + ' — log zapisany lokalnie', 4000);
      setStatus('błąd wysyłki');
    } finally {
      state.sending = false;
      if (sendBtn) sendBtn.disabled = false;
    }
  }

  function focusBtn(el) {
    if (!el || typeof el.focus !== 'function') return;
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
  }
  function moveBtnFocus(dir) {
    if (!navButtons.length) return;
    let i = navButtons.indexOf(doc.activeElement);
    if (i < 0) i = navButtons.length - 1;
    const step = (dir === 'left' || dir === 'up') ? -1 : 1;
    focusBtn(navButtons[((i + step) % navButtons.length + navButtons.length) % navButtons.length]);
  }

  function onAnyEvent(e) {
    if (!state.open || state.destroyed || !e) return;
    if (e.type === 'pointerdown' || e.type === 'mousedown') {
      if (e.pointerId != null) state.lastPointerId = e.pointerId;
      else if (state.lastPointerId == null) state.lastPointerId = 1;
    }
    record(e);
  }

  function onKeyDown(e) {
    if (state.destroyed || !e) return;
    // S347: F9 albo Ctrl+Alt+D przelacza nakladke (skrot do testow).
    if (e.key === 'F9' || ((e.ctrlKey || e.metaKey) && e.altKey && String(e.key || '').toLowerCase() === 'd')) {
      if (e.preventDefault) e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
      toggle();
      return;
    }
    if (!state.open) return;
    if (e.__tvDiagSeen) return;
    try { e.__tvDiagSeen = true; } catch (err) {}
    if (now() - state.openedAt < 80) return; // ten sam klawisz, ktory otworzyl nakladke
    record(e);
    const action = keyAction(e);
    if (!action) return;
    if (action === 'back') {
      if (e.preventDefault) e.preventDefault();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      close();
      return;
    }
    if (action === 'left' || action === 'right' || action === 'up' || action === 'down') {
      if (e.preventDefault) e.preventDefault();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      moveBtnFocus(action);
      return;
    }
    if (action === 'enter') {
      if (e.preventDefault) e.preventDefault();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      const a = doc.activeElement;
      if (a && a.tagName === 'BUTTON' && overlay.contains && overlay.contains(a)) { try { a.click(); } catch (err) {} }
      else focusBtn(closeBtn);
      return;
    }
  }

  function onLockChange() {
    if (!state.open) return;
    try { diagLine('pointerlockchange element=' + (doc.pointerLockElement ? (doc.pointerLockElement.id || 'element') : 'brak')); } catch (err) {}
  }

  if (clearBtn) clearBtn.addEventListener('click', clear);
  if (captureBtn) captureBtn.addEventListener('click', doCaptureTest);
  if (sendBtn) sendBtn.addEventListener('click', doSend);
  if (closeBtn) closeBtn.addEventListener('click', close);
  const listening = [];
  function listen(target, type, fn) {
    if (!target || typeof target.addEventListener !== 'function') return;
    target.addEventListener(type, fn, true);
    listening.push([target, type, fn]);
  }
  for (const type of TV_DIAG_EVENTS) {
    if (type === 'keydown') continue;
    listen(win, type, onAnyEvent);
  }
  listen(win, 'keydown', onKeyDown);
  listen(doc, 'pointerlockchange', onLockChange);
  listen(doc, 'pointerlockerror', () => { if (state.open) diagLine('pointerlockerror'); });

  function open() {
    if (state.destroyed || state.open) return;
    state.open = true;
    state.openedAt = now();
    state.lastX = null; state.lastY = null;
    overlay.classList.remove('hidden');
    try { doc.body.classList.add('tv-diag-open'); } catch (e) {}
    render();
    try { if (typeof o.onOpen === 'function') o.onOpen(); } catch (e) {}
    focusBtn(closeBtn);
  }
  function close() {
    if (!state.open) return;
    state.open = false;
    overlay.classList.add('hidden');
    try { doc.body.classList.remove('tv-diag-open'); } catch (e) {}
    flushSave();
    try { if (typeof o.onClose === 'function') o.onClose(); } catch (e) {}
  }
  function toggle() { if (state.open) close(); else open(); }

  const controller = {
    open, close, toggle,
    isOpen: () => state.open,
    getEvents: () => state.events.slice(),
    clear,
    send: doSend,
    captureTest: doCaptureTest,
    destroy: () => {
      state.destroyed = true;
      if (state.renderTimer) clearTimeout(state.renderTimer);
      if (state.saveTimer) clearTimeout(state.saveTimer);
      if (state.toastTimer) clearTimeout(state.toastTimer);
      flushSave();
      for (const [target, type, fn] of listening) { try { target.removeEventListener(type, fn, true); } catch (e) {} }
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      try { doc.body.classList.remove('tv-diag-open'); } catch (e) {}
    }
  };
  render();
  return controller;
}
