// S251: przycisk Wstecz (Android/iOS PWA) + pelny ekran.
// Czyste funkcje z wstrzykiwanymi zaleznosciami (latwe testy w node, bez DOM).

export const FS_STORAGE_KEY = 'stolarz_fullscreen';
export const BACK_TOAST = 'Naciśnij Wstecz jeszcze raz, aby wyjść';

// PWA standalone / pelny ekran z ekranu glownego (iOS: navigator.standalone).
export function isStandalone(win) {
  if (!win) return false;
  try {
    if (typeof win.matchMedia === 'function') {
      if (win.matchMedia('(display-mode: standalone)').matches) return true;
      if (win.matchMedia('(display-mode: fullscreen)').matches) return true;
    }
  } catch (e) {}
  try {
    if (win.navigator && win.navigator.standalone === true) return true;
  } catch (e) {}
  return false;
}

// --- Pelny ekran (Fullscreen API + prefiksy dla starych WebKit) ---

export function fullscreenElement(doc) {
  if (!doc) return null;
  return doc.fullscreenElement || doc.webkitFullscreenElement || doc.msFullscreenElement || null;
}

export function isFullscreen(doc) {
  return !!fullscreenElement(doc);
}

export function canRequestFullscreen(el) {
  return !!(el && (el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen));
}

export function requestFullscreen(el) {
  if (!el) return Promise.resolve(false);
  const fn = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
  if (typeof fn !== 'function') return Promise.resolve(false);
  let res;
  try { res = fn.call(el); } catch (e) { return Promise.resolve(false); }
  if (res && typeof res.then === 'function') {
    return res.then(() => true, () => false);
  }
  return Promise.resolve(true);
}

export function exitFullscreen(doc) {
  if (!doc) return Promise.resolve(false);
  const fn = doc.exitFullscreen || doc.webkitExitFullscreen || doc.msExitFullscreen;
  if (typeof fn !== 'function') return Promise.resolve(false);
  let res;
  try { res = fn.call(doc); } catch (e) { return Promise.resolve(false); }
  if (res && typeof res.then === 'function') return res.then(() => true, () => false);
  return Promise.resolve(true);
}

function safeStorage(storage) {
  if (storage) return storage;
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch (e) {}
  return null;
}

// Kontroler pelnego ekranu: przyciski, pamiec wyboru (localStorage), auto-fullscreen na pierwszym tapnieciu.
export function createFullscreenController(opts = {}) {
  const win = opts.win || (typeof window !== 'undefined' ? window : null);
  const doc = opts.doc || (win && win.document) || (typeof document !== 'undefined' ? document : null);
  const el = opts.el || (doc && doc.documentElement) || null;
  const storage = safeStorage(opts.storage);
  const key = opts.storageKey || FS_STORAGE_KEY;
  const onHint = typeof opts.onHint === 'function' ? opts.onHint : () => {};
  const onState = typeof opts.onState === 'function' ? opts.onState : () => {};
  const hintUnsupported = opts.hintUnsupported || 'Pełny ekran nie jest dostępny w tej przeglądarce — na iPhone dodaj stronę do ekranu głównego (Udostępnij → Dodaj do ekranu głównego).';
  const gestureTarget = opts.gestureTarget || doc;
  let wanted = false;
  let autoArmed = false;
  let bound = false;

  const readPref = () => { try { return storage && storage.getItem(key) === '1'; } catch (e) { return false; } };
  const savePref = (on) => { try { if (storage) storage.setItem(key, on ? '1' : '0'); } catch (e) {} };

  function supported() { return canRequestFullscreen(el); }

  function emit() {
    const on = isFullscreen(doc);
    try { onState(on); } catch (e) {}
    return on;
  }

  async function enter() {
    if (isFullscreen(doc)) { emit(); return true; }
    if (!supported()) { onHint(hintUnsupported); return false; }
    const ok = await requestFullscreen(el);
    if (ok) { wanted = true; savePref(true); }
    emit();
    return ok;
  }

  async function exit() {
    if (!isFullscreen(doc)) { emit(); return false; }
    const ok = await exitFullscreen(doc);
    wanted = false;
    savePref(false);
    emit();
    return ok;
  }

  async function toggle() {
    if (isFullscreen(doc)) return exit();
    if (!supported()) { onHint(hintUnsupported); return false; }
    return enter();
  }

  function bind(btn) {
    if (!btn || typeof btn.addEventListener !== 'function') return btn;
    btn.addEventListener('click', (e) => {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      toggle();
    });
    return btn;
  }

  function armAutoEnter() {
    if (autoArmed || !gestureTarget || typeof gestureTarget.addEventListener !== 'function') return false;
    autoArmed = true;
    const onGesture = () => {
      if (!wanted || isFullscreen(doc)) return;
      enter();
    };
    ['pointerdown', 'touchstart', 'click'].forEach((t) => {
      try { gestureTarget.addEventListener(t, onGesture, { passive: true, once: true }); } catch (e) { try { gestureTarget.addEventListener(t, onGesture); } catch (e2) {} }
    });
    return true;
  }

  function attach() {
    if (bound || !doc || typeof doc.addEventListener !== 'function') return;
    bound = true;
    const onChange = () => {
      const on = isFullscreen(doc);
      if (on) { wanted = true; savePref(true); }
      else if (wanted) { wanted = false; savePref(false); }
      emit();
    };
    doc.addEventListener('fullscreenchange', onChange);
    doc.addEventListener('webkitfullscreenchange', onChange);
  }

  // Po starcie: jesli uzytkownik wczesniej wybral pelny ekran, sprobuj od razu; bez gestu sie nie uda → auto na 1. tapnieciu.
  function restore() {
    attach();
    if (!readPref()) { emit(); return; }
    wanted = true;
    if (!supported()) { emit(); return; }
    requestFullscreen(el).then((ok) => {
      if (ok) { wanted = true; savePref(true); emit(); }
      else { armAutoEnter(); emit(); }
    });
  }

  return { supported, enter, exit, toggle, bind, attach, restore, armAutoEnter, emit, isWanted: () => wanted };
}

// --- Strażnik przycisku Wstecz ---
// Rejestr warstw: kazda warstwa to { name, open?, close }. closeTopLayer zamyka najwyzsza otwarta.
export function createBackGuard(opts = {}) {
  const win = opts.win || null;
  const hist = opts.history || (win && win.history) || null;
  const loc = opts.location || (win && win.location) || null;
  const standalone = opts.standalone !== undefined ? !!opts.standalone : isStandalone(win);
  const now = typeof opts.now === 'function' ? opts.now : () => Date.now();
  const doubleMs = opts.doubleMs != null ? opts.doubleMs : 2000;
  const toast = typeof opts.onToast === 'function' ? opts.onToast : () => {};
  const toastMessage = opts.toastMessage || BACK_TOAST;
  const layers = [];
  let started = false;
  let exiting = false;
  let lastBackAt = -Infinity;
  let handler = null;

  function registerLayer(def) {
    if (!def || typeof def.close !== 'function') return () => {};
    const layer = { name: def.name || '', open: def.open, close: def.close };
    layers.push(layer);
    return () => {
      const i = layers.indexOf(layer);
      if (i >= 0) layers.splice(i, 1);
    };
  }

  function closeTopLayer() {
    for (let i = layers.length - 1; i >= 0; i--) {
      const l = layers[i];
      let open = true;
      try { open = typeof l.open === 'function' ? !!l.open() : true; } catch (e) { open = false; }
      if (!open) continue;
      try {
        if (l.close() !== false) return true;
      } catch (e) {}
    }
    return false;
  }

  function pushRoot() {
    if (standalone || !hist || typeof hist.pushState !== 'function') return false;
    try {
      hist.pushState({ stolarz: 'root' }, '', (loc && loc.href) || undefined);
      return true;
    } catch (e) { return false; }
  }

  function handlePop() {
    if (exiting) return;
    if (closeTopLayer()) {
      lastBackAt = -Infinity;
      pushRoot();
      return;
    }
    if (standalone) return; // PWA: w widoku glownym nie ma historii do opuszczenia
    const t = now();
    if (t - lastBackAt <= doubleMs) {
      lastBackAt = -Infinity;
      exiting = true;
      try { if (hist && typeof hist.back === 'function') hist.back(); } catch (e) {}
      return;
    }
    lastBackAt = t;
    toast(toastMessage);
    pushRoot();
  }

  function start() {
    if (started) return false;
    started = true;
    handler = handlePop;
    if (win && typeof win.addEventListener === 'function') win.addEventListener('popstate', handler);
    if (!standalone) pushRoot();
    return true;
  }

  function stop() {
    if (!started) return;
    started = false;
    if (win && typeof win.removeEventListener === 'function' && handler) win.removeEventListener('popstate', handler);
  }

  return {
    start, stop, handlePop, registerLayer, closeTopLayer, pushRoot,
    layers: () => layers.slice(),
    isStandalone: () => standalone,
    state: () => ({ started, exiting, lastBackAt })
  };
}
