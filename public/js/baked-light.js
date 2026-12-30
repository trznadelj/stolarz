// S681: przełącznik „Oświetlenie wypieczone (lightmap)" — włącz/wyłącz baked light.
// Stan trzymany w localStorage per pokój/lightmapa (klucz np. demo:kuchnia / share:kuchnia), NIE w projekcie.
// Wyłączenie: reset lightmap (podłoga/ściany/meble) + normalne światła/środowisko (setPhotoreal) + schowany badge.
// Włączenie: ponowne wczytanie lightmap przez zarejestrowane źródło (lightmaps-loader.js / share-view.js) + badge.
export const BAKED_STORAGE_KEY = 'stolarz_baked_light';
export const BAKED_BADGE_STANDARD = 'Oświetlenie: standardowe';

let deps = { scene: null, doc: null, t: null };
let source = null;
let enabled = false;

export function configureBakedLight(next) {
  if (!next) return;
  if (next.scene) deps.scene = next.scene;
  if (next.doc) deps.doc = next.doc;
  if (typeof next.t === 'function') deps.t = next.t;
}

function safeDoc(doc) {
  if (doc) return doc;
  if (deps.doc) return deps.doc;
  try { return typeof document !== 'undefined' ? document : null; } catch (e) { return null; }
}

function safeStorage(st) {
  if (st) return st;
  try { return typeof localStorage !== 'undefined' && localStorage ? localStorage : null; } catch (e) { return null; }
}

export function bakedLightKey(kind, id) {
  return kind && id != null && id !== '' ? String(kind) + ':' + String(id) : '';
}

// S682: domyślnie WYŁĄCZONE (decyzja użytkownika 29.12 19:59) — włączenie tylko po świadomym przełączeniu.
export function readBakedPref(key, st) {
  const s = safeStorage(st);
  if (!s || !key) return false;
  try {
    const raw = s.getItem(BAKED_STORAGE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    return !!(map && map[key] === true);
  } catch (e) { return false; }
}

export function writeBakedPref(key, on, st) {
  const s = safeStorage(st);
  if (!s || !key) return false;
  try {
    const raw = s.getItem(BAKED_STORAGE_KEY);
    let map = {};
    try { map = raw ? JSON.parse(raw) : {}; } catch (e) { map = {}; }
    if (!map || typeof map !== 'object') map = {};
    map[key] = !!on;
    s.setItem(BAKED_STORAGE_KEY, JSON.stringify(map));
    return true;
  } catch (e) { return false; }
}

export function currentBakedLightSource() { return source; }
export function isBakedLightEnabled() { return enabled; }
export function isBakedLightAvailable() { return !!(source && typeof source.apply === 'function'); }

export function registerBakedLightSource(src) {
  source = src || null;
  enabled = source ? readBakedPref(source.key) : false;
  updateBakedLightUi();
  return enabled;
}

export function clearBakedLightSource() {
  source = null;
  enabled = false;
  updateBakedLightUi();
}

export function hideBakedBadges(doc) {
  const d = safeDoc(doc);
  if (!d) return;
  try {
    const b = d.getElementById('lightmap-badge');
    if (b) { if (b.classList && b.classList.add) b.classList.add('hidden'); else if (b.remove) b.remove(); }
  } catch (e) {}
  try {
    const sb = d.getElementById('share-badge');
    if (sb) sb.textContent = BAKED_BADGE_STANDARD;
  } catch (e) {}
}

// Wyłączenie baked light: ta sama polityka co bez lightmapy (zwykłe światła/środowisko).
export function applyBakedLightOff(api, doc) {
  const s = api || deps.scene;
  if (!s) return false;
  try { if (typeof s.resetShareLightmap === 'function') s.resetShareLightmap(); } catch (e) {}
  try { if (typeof s.resetShareWallLightmap === 'function') s.resetShareWallLightmap(); } catch (e) {}
  try { if (typeof s.resetShareFurnitureLightmap === 'function') s.resetShareFurnitureLightmap(); } catch (e) {}
  hideBakedBadges(doc);
  try { if (typeof s.setPhotoreal === 'function' && typeof s.isPhotoreal === 'function') s.setPhotoreal(s.isPhotoreal()); } catch (e) {}
  try { if (typeof s.updateSun === 'function') s.updateSun(); } catch (e) {}
  try { if (typeof s.invalidate === 'function') s.invalidate(); } catch (e) {}
  try { window.__demoLightmaps = null; window.__lightmap = null; window.__shareLightmap = false; } catch (e) {}
  return true;
}

export async function setBakedLightEnabled(on, opts) {
  on = !!on;
  if (source && (!opts || opts.persist !== false)) writeBakedPref(source.key, on);
  enabled = on;
  if (on) {
    if (source && typeof source.apply === 'function') {
      try { await source.apply(); } catch (e) {}
    }
  } else {
    applyBakedLightOff(deps.scene, deps.doc);
  }
  updateBakedLightUi();
  return enabled;
}

export function updateBakedLightUi(doc, tfn) {
  const d = safeDoc(doc);
  if (!d) return;
  const avail = isBakedLightAvailable();
  const cb = d.getElementById('baked-light-toggle');
  const hint = d.getElementById('baked-light-hint');
  const field = d.getElementById('baked-light-field');
  if (cb) {
    cb.disabled = !avail;
    cb.checked = avail ? enabled : false;
    if (cb.setAttribute) cb.setAttribute('aria-checked', cb.checked ? 'true' : 'false');
  }
  const t = typeof tfn === 'function' ? tfn : (deps.t || ((k) => k));
  const key = avail ? 'baked.hint' : 'baked.none';
  if (hint) {
    if (hint.setAttribute) hint.setAttribute('data-i18n', key);
    hint.textContent = t(key);
    if (hint.dataset) hint.dataset.bakedState = avail ? (enabled ? 'on' : 'off') : 'none';
  }
  if (field && field.classList) {
    field.classList.toggle('is-unavailable', !avail);
    field.classList.toggle('is-on', avail && enabled);
    field.classList.toggle('is-off', avail && !enabled);
  }
}

export function initBakedLightUi(doc, tfn) {
  configureBakedLight({ doc: doc || null, t: tfn });
  const d = safeDoc(doc);
  const cb = d && d.getElementById ? d.getElementById('baked-light-toggle') : null;
  if (cb && !cb.__bakedLightBound) {
    cb.__bakedLightBound = true;
    if (cb.addEventListener) cb.addEventListener('change', () => { setBakedLightEnabled(!!cb.checked); });
  }
  updateBakedLightUi(d, tfn);
}
