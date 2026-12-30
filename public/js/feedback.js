// S256: przycisk „💬 Uwaga” — użytkownik wysyła uwagę z kontekstem tego, na co patrzy.
// Widoczny tylko tam, gdzie działa backend stolarz-orders (/api/health). Na GitHub Pages (bez backendu) ukryty.
// Moduł jest testowalny w Node: funkcje czyste (probeBackend, buildContext, submitFeedback) przyjmują zależności.
import { t, getLang } from './i18n.js';
import { normalizeFeedbackView, restoreFeedbackView } from './feedback-view.js';
import { bindVoiceMic } from './voice/voice-mic.js'; // S703: dyktowanie uwag (wspólny silnik tinyasr)
import { readNlFails, nlFailPatterns } from './nl-fails.js'; // S708: podgląd nieudanych komend nl

export const FEEDBACK_TEXT_MAX = 2000;
export const FEEDBACK_SHOT_MAX = 1.5 * 1024 * 1024;
export const HEALTH_SERVICE = 'stolarz-orders';

// ── S280: „Twoje uwagi” — ostatnie wysłane uwagi i odpowiedzi Frody ────────
export const FEEDBACK_IDS_KEY = 'stolarz_feedback_ids';
export const FEEDBACK_IDS_MAX = 10;
export const FEEDBACK_MINE_TEXT_MAX = 200;
export const FEEDBACK_MINE_REPLY_MAX = 2000;
export const FEEDBACK_MINE_POLL_MS = 20000;
export const FEEDBACK_STATUSES = ['new', 'done', 'rejected'];
const FEEDBACK_ID_RE = /^\d{8}-\d{6}-[0-9a-f]{4}$/;

let depsPromise = null;

// store.js i scene.js ładujemy leniwie (scene.js wymaga THREE/WebGL — nie da się go zaimportować w Node).
export function loadDeps() {
  if (!depsPromise) {
    depsPromise = Promise.all([
      import('./store.js').catch(() => null),
      import('./scene.js').catch(() => null)
    ]).then(([store, scene]) => ({ store, scene }));
  }
  return depsPromise;
}

// ── Probe backendu: 200 + service === 'stolarz-orders' ──────────────────────
export async function probeBackend(fetchImpl) {
  const f = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!f) return false;
  try {
    const head = await f('/api/health', { method: 'HEAD', cache: 'no-store' });
    if (!head || !head.ok) return false;
    const res = await f('/api/health', { method: 'GET', cache: 'no-store', headers: { Accept: 'application/json' } });
    if (!res || !res.ok) return false;
    const data = await res.json();
    return !!(data && data.ok && data.service === HEALTH_SERVICE);
  } catch (e) {
    return false;
  }
}

function round3(v) { return Math.round(Number(v) * 1000) / 1000; }
function vec3(v) {
  if (!v) return null;
  if (Array.isArray(v)) return v.slice(0, 3).map(round3);
  if (typeof v.x === 'number') return [round3(v.x), round3(v.y), round3(v.z)];
  return null;
}

// ── Kontekst: co widzi użytkownik (zwarte klucze po angielsku) ──────────────
export function buildContext(opts = {}) {
  const store = opts.store || {};
  const scene = opts.scene || {};
  const doc = opts.doc || (typeof document !== 'undefined' ? document : null);
  const win = opts.win || (typeof window !== 'undefined' ? window : null);
  let loc = opts.location || null;
  if (!loc && win && win.location) loc = win.location;
  if (!loc && typeof location !== 'undefined') loc = location;
  const nav = (win && win.navigator) || (typeof navigator !== 'undefined' ? navigator : null);
  const nowDate = opts.now instanceof Date ? opts.now : new Date();

  const st = store.state || {};
  const roomSrc = store.room || st.room || null;
  const room = roomSrc ? { w: round3(roomSrc.width || 0), h: round3(roomSrc.height || 0), d: round3(roomSrc.depth || 0) } : null;

  let project = '';
  if (doc && typeof doc.getElementById === 'function') {
    const inp = doc.getElementById('project-name');
    if (inp && typeof inp.value === 'string') project = inp.value;
  }
  if (!project && st && typeof st.name === 'string') project = st.name;

  let selection = null;
  const selectedId = store.selectedId || null;
  if (selectedId) {
    let el = null;
    if (typeof store.getEl === 'function') { try { el = store.getEl(selectedId); } catch (e) {} }
    if (!el && Array.isArray(st.elements)) el = st.elements.find((x) => x.id === selectedId) || null;
    selection = el
      ? { id: el.id, name: el.name || '', type: el.type || '' }
      : { id: selectedId, name: '', type: '' };
    if (el && el.groupId) selection.group = el.groupId;
  }

  const tool = store.tool || '';
  let view = 'persp';
  try { if (typeof scene.getView === 'function') view = scene.getView(); } catch (e) {}
  let render = 'normal';
  try {
    if (typeof scene.isRaytracing === 'function' && scene.isRaytracing()) render = 'raytrace';
    else if (typeof scene.isPhotoreal === 'function' && scene.isPhotoreal()) render = 'photo';
    else if (typeof scene.isFastRender === 'function' && scene.isFastRender()) render = 'fast';
  } catch (e) {}

  const cam = scene.camera || null;
  const ctrl = scene.controls || null;
  const camera = {
    pos: cam ? vec3(cam.position) : null,
    target: ctrl ? vec3(ctrl.target) : null,
    proj: cam && cam.isOrthographicCamera ? 'ortho' : 'persp'
  };

  const dayNight = store.sun && store.sun.enabled === false ? 'night' : 'day';

  let url = '';
  let demo = '';
  let tv = false;
  if (loc) {
    url = (loc.pathname || '') + (loc.search || '');
    try {
      const q = new URLSearchParams(loc.search || '');
      demo = q.get('demo') || '';
      tv = q.get('tv') === '1';
    } catch (e) {}
  }

  const viewport = {
    w: win && win.innerWidth ? Math.round(win.innerWidth) : 0,
    h: win && win.innerHeight ? Math.round(win.innerHeight) : 0,
    dpr: win && win.devicePixelRatio ? round3(win.devicePixelRatio) : 1
  };

  const ctx = {
    mode: store.workMode || '',
    room,
    project: String(project || '').slice(0, 120),
    selection,
    multi: Array.isArray(store.multiSelect) ? store.multiSelect.length : 0,
    tool,
    view,
    render,
    dayNight,
    camera,
    walk: typeof scene.isWalking === 'function' ? !!scene.isWalking() : false,
    url,
    demo,
    tv,
    viewport,
    lang: getLang(),
    ua: nav && nav.userAgent ? String(nav.userAgent).slice(0, 300) : '',
    time: nowDate.toISOString()
  };
  return ctx;
}

// ── Zrzut ekranu z canvasa WebGL (JPEG, max 960 px szerokości, jakość 0.6) ──
// S256b: Firefox (Gecko) czyści bufor WebGL (preserveDrawingBuffer=false) przy odczycie kanwy —
// dlatego: 1) render + JEDEN drawImage (bez dodatkowego próbkowania WebGL), 2) fallback gl.readPixels,
// 3) fallback bezpośrednie canvas.toDataURL, 4) retry w kolejnych klatkach. Powód pominięcia w debugu.
const SHOT_MAX_W = 960;
const SHOT_QUALITY = 0.6;

function shotDebug(scene, doc) {
  if (!doc) return 'no_doc';
  if (!scene) return 'no_scene';
  if (!scene.renderer || !scene.renderer.domElement) return 'no_renderer';
  if (!scene.scene || !scene.camera) return 'no_scene_camera';
  return '';
}

function analyzeImage(doc, srcCanvas, w, h) {
  try {
    const pw = Math.max(1, Math.min(24, w || 24));
    const ph = Math.max(1, Math.min(24, h || 24));
    const probe = doc.createElement('canvas');
    probe.width = pw; probe.height = ph;
    const pctx = probe.getContext('2d');
    if (!pctx) return { ok: false, reason: 'no_2d_probe' };
    pctx.drawImage(srcCanvas, 0, 0, pw, ph);
    const px = pctx.getImageData(0, 0, pw, ph).data;
    let any = false, min = 255, max = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] === 0) continue;
      any = true;
      const l = Math.round(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]);
      if (l < min) min = l;
      if (l > max) max = l;
    }
    if (!any) return { ok: false, reason: 'blank_transparent' };
    if (max - min < 3) return { ok: false, reason: 'blank_uniform' };
    return { ok: true, reason: '' };
  } catch (e) {
    return { ok: false, reason: 'probe_error:' + ((e && e.name) || 'Error') };
  }
}

function scaledCanvasFrom(doc, src, w, h) {
  const scale = Math.min(1, SHOT_MAX_W / w);
  const cv = doc.createElement('canvas');
  cv.width = Math.max(1, Math.round(w * scale));
  cv.height = Math.max(1, Math.round(h * scale));
  const g = cv.getContext('2d');
  if (!g) return { cv: null, reason: 'no_2d' };
  g.drawImage(src, 0, 0, cv.width, cv.height);
  return { cv, reason: '' };
}

function validateJpeg(url) {
  if (typeof url !== 'string' || !url.startsWith('data:image/jpeg;base64,')) return 'dataurl_invalid';
  if (url.length < 200) return 'dataurl_too_small';
  if (url.length > FEEDBACK_SHOT_MAX) return 'dataurl_too_big';
  return '';
}

// Zwraca dataURL JPEG albo null; debug = { ok, reason, strategy, w, h }.
export function captureShotWithDebug(scene, opts = {}, dbg = null) {
  const debug = dbg || {};
  debug.ok = false; debug.reason = ''; debug.strategy = ''; debug.w = 0; debug.h = 0;
  const doc = opts.doc || (typeof document !== 'undefined' ? document : null);
  const early = shotDebug(scene, doc);
  if (early) { debug.reason = early; return null; }
  const renderer = scene.renderer;
  const src = renderer.domElement;
  const reasons = [];
  const renderOnce = () => { renderer.render(scene.scene, scene.camera); };
  const finish = (url, strategy, w, h) => { debug.ok = true; debug.strategy = strategy; debug.w = w; debug.h = h; return url; };

  // 1) render + JEDEN drawImage WebGL→2D (ta sama klatka) → JPEG
  try {
    renderOnce();
    if (!src.width || !src.height) { reasons.push('canvas_' + src.width + 'x' + src.height); }
    else {
      const sc = scaledCanvasFrom(doc, src, src.width, src.height);
      if (sc.cv) {
        const an = analyzeImage(doc, sc.cv, sc.cv.width, sc.cv.height);
        if (an.ok) {
          const url = sc.cv.toDataURL('image/jpeg', SHOT_QUALITY);
          const bad = validateJpeg(url);
          if (!bad) return finish(url, '2d-drawImage', sc.cv.width, sc.cv.height);
          reasons.push(bad + '_' + (url ? url.length : 0));
        } else reasons.push('2d_' + an.reason);
      } else reasons.push(sc.reason);
    }
  } catch (e) { reasons.push('2d_error:' + ((e && e.name) || 'Error')); }

  // 2) fallback: gl.readPixels po świeżym renderze (Firefox/Gecko — bez polegania na drawImage z WebGL)
  try {
    renderOnce();
    if (src.width && src.height) {
      let gl = null;
      try { if (typeof renderer.getContext === 'function') gl = renderer.getContext(); } catch (e) {}
      if (!gl && typeof src.getContext === 'function') { try { gl = src.getContext('webgl2') || src.getContext('webgl'); } catch (e) {} }
      if (gl && typeof gl.readPixels === 'function') {
        const w = src.width, h = src.height;
        const buf = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA || 6408, gl.UNSIGNED_BYTE || 5121, buf);
        const full = doc.createElement('canvas');
        full.width = w; full.height = h;
        const fctx = full.getContext('2d');
        if (fctx && fctx.createImageData) {
          const img = fctx.createImageData(w, h);
          const dst = img.data;
          for (let y = 0; y < h; y++) {
            const ro = (h - 1 - y) * w * 4, dow = y * w * 4;
            dst.set(buf.subarray(ro, ro + w * 4), dow);
          }
          fctx.putImageData(img, 0, 0);
          const an = analyzeImage(doc, full, w, h);
          if (an.ok) {
            const sc = scaledCanvasFrom(doc, full, w, h);
            if (sc.cv) {
              const url = sc.cv.toDataURL('image/jpeg', SHOT_QUALITY);
              const bad = validateJpeg(url);
              if (!bad) return finish(url, 'gl-readPixels', sc.cv.width, sc.cv.height);
              reasons.push('gl_' + bad);
            }
          } else reasons.push('gl_' + an.reason);
        } else reasons.push('gl_no_2d');
      } else reasons.push('no_gl');
    }
  } catch (e) { reasons.push('gl_error:' + ((e && e.name) || 'Error')); }

  // 3) fallback: bezpośrednio kanwa WebGL (ostatnia szansa; npm. Chrome po render w tej samej klatce)
  try {
    if (src.width && src.height && typeof src.toDataURL === 'function') {
      const url = src.toDataURL('image/jpeg', SHOT_QUALITY);
      const bad = validateJpeg(url);
      if (!bad) return finish(url, 'canvas-toDataURL', src.width, src.height);
      reasons.push('direct_' + bad);
    }
  } catch (e) { reasons.push('direct_error:' + ((e && e.name) || 'Error')); }

  debug.reason = reasons.join('; ') || 'unknown';
  return null;
}

// ============ S436: zrzut z otwartego edytora 2D (elewacja SVG) zamiast pustego pokoju 3D pod nakładką ============
// Kolejność: najpierw widoczna elewacja edytora 2D (kuchnia / szafa / kreator mebla), potem dopiero kanwa 3D.
const EDITOR_SVG_SELECTORS = [
  '#overlay-kitchen:not(.hidden) .kd-canvas svg',
  '#overlay-wardrobe:not(.hidden) .kd-canvas svg',
  '#overlay-cabinet:not(.hidden) .kd-canvas svg'
];

export function findEditorElevationSvg(doc) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d || typeof d.querySelector !== 'function') return null;
  for (const sel of EDITOR_SVG_SELECTORS) {
    let svg = null;
    try { svg = d.querySelector(sel); } catch (e) { svg = null; }
    if (svg) return svg;
  }
  return null;
}

// Rasteryzuje elewację SVG do JPEG (białe tło, max 960 px szerokości, kolejne skale gdy dataURL za duży).
export function captureEditorShot(doc, opts = {}) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  const svg = opts.svg || findEditorElevationSvg(d);
  const debug = { ok: false, reason: '', strategy: '', w: 0, h: 0 };
  if (!d || !svg) { debug.reason = 'no_editor_svg'; return Promise.resolve({ url: null, debug }); }
  if (typeof XMLSerializer !== 'function' || typeof Image !== 'function') { debug.reason = 'no_svg_support'; return Promise.resolve({ url: null, debug }); }
  return new Promise((resolve) => {
    let done = false;
    const finish = (url) => { if (done) return; done = true; resolve({ url: url || null, debug }); };
    try {
      const clone = svg.cloneNode(true);
      if (!clone.getAttribute('xmlns')) clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      const vb = svg.viewBox && svg.viewBox.baseVal ? svg.viewBox.baseVal : null;
      const vbW = (vb && vb.width) || Number(svg.getAttribute('width')) || 1200;
      const vbH = (vb && vb.height) || Number(svg.getAttribute('height')) || 800;
      const xml = new XMLSerializer().serializeToString(clone);
      const img = new Image();
      const timer = setTimeout(() => { debug.reason = debug.reason || 'editor_svg_timeout'; finish(null); }, 2000);
      img.onload = () => {
        try {
          const baseW = 960;
          const baseH = Math.max(1, Math.round(baseW * vbH / Math.max(1, vbW)));
          let url = null;
          for (const scale of [1, 0.8, 0.62, 0.5]) {
            const cv = d.createElement('canvas');
            cv.width = Math.max(1, Math.round(baseW * scale)); cv.height = Math.max(1, Math.round(baseH * scale));
            const g = cv.getContext('2d');
            if (!g) break;
            g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height);
            g.drawImage(img, 0, 0, cv.width, cv.height);
            const u = cv.toDataURL('image/jpeg', SHOT_QUALITY);
            if (!validateJpeg(u)) { url = u; debug.w = cv.width; debug.h = cv.height; break; }
          }
          clearTimeout(timer);
          if (url) { debug.ok = true; debug.strategy = 'editor-svg'; debug.reason = ''; finish(url); }
          else { debug.reason = debug.reason || 'editor_svg_jpeg_invalid'; finish(null); }
        } catch (e) { clearTimeout(timer); debug.reason = 'editor_svg_draw:' + ((e && e.name) || 'Error'); finish(null); }
      };
      img.onerror = () => { clearTimeout(timer); debug.reason = 'editor_svg_load'; finish(null); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
    } catch (e) { debug.reason = 'editor_svg_error:' + ((e && e.name) || 'Error'); finish(null); }
  });
}

export function captureShot(scene, opts = {}) {
  const dbg = {};
  const url = captureShotWithDebug(scene, opts, dbg);
  if (opts.debug) Object.assign(opts.debug, dbg);
  if (typeof opts.onDebug === 'function') { try { opts.onDebug(dbg); } catch (e) {} }
  return url;
}

// Retry w kolejnych klatkach (np. gdy przeglądarka wyczyści bufor między renderem a odczytem).
export async function captureShotRetry(scene, opts = {}) {
  const attempts = Math.max(1, Math.min(5, Number(opts.attempts) || 3));
  const waitFrame = (fn) => {
    if (typeof opts.raf === 'function') { opts.raf(fn); return; }
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(fn);
    else setTimeout(fn, 16);
  };
  const debug = { ok: false, reason: '', strategy: '', w: 0, h: 0, attempt: 0, attempts: [] };
  for (let i = 0; i < attempts; i++) {
    const d = {};
    const url = captureShotWithDebug(scene, opts, d);
    d.attempt = i + 1;
    debug.attempts.push({ attempt: d.attempt, ok: d.ok, reason: d.reason, strategy: d.strategy });
    debug.attempt = d.attempt;
    if (url) {
      debug.ok = true; debug.reason = ''; debug.strategy = d.strategy; debug.w = d.w; debug.h = d.h;
      return { url, debug };
    }
    debug.reason = d.reason;
    if (i < attempts - 1) await new Promise((res) => waitFrame(res));
  }
  debug.ok = false;
  return { url: null, debug };
}

// ── Wysyłka ─────────────────────────────────────────────────────────────────
export async function submitFeedback(payload, fetchImpl) {
  const f = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!f) throw new Error('fetch unavailable');
  const text = String((payload && payload.text) || '').trim().slice(0, FEEDBACK_TEXT_MAX);
  const body = { text, context: (payload && payload.context) || {} };
  if (payload && payload.shot) body.shot = payload.shot;
  const res = await f('/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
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

// ── S280: lista wysłanych uwag (localStorage) i odpowiedzi z GET /api/feedback/mine ──
function storageOf(win) {
  try {
    if (win && win.localStorage) return win.localStorage;
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch (e) {}
  return null;
}

// Przyjmuje tablicę albo string JSON; zwraca unikalne, poprawne id (max 10, kolejność zachowana).
export function parseFeedbackIds(raw) {
  let arr = raw;
  if (typeof raw === 'string') { try { arr = JSON.parse(raw); } catch (e) { arr = []; } }
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const v of arr) {
    const id = String(v == null ? '' : v).trim();
    if (!FEEDBACK_ID_RE.test(id) || out.indexOf(id) >= 0) continue;
    out.push(id);
    if (out.length >= FEEDBACK_IDS_MAX) break;
  }
  return out;
}

export function readFeedbackIds(win) {
  const ls = storageOf(win);
  if (!ls || typeof ls.getItem !== 'function') return [];
  try { return parseFeedbackIds(ls.getItem(FEEDBACK_IDS_KEY)); } catch (e) { return []; }
}

export function writeFeedbackIds(win, ids) {
  const clean = parseFeedbackIds(ids);
  const ls = storageOf(win);
  if (ls && typeof ls.setItem === 'function') {
    try { ls.setItem(FEEDBACK_IDS_KEY, JSON.stringify(clean)); } catch (e) {}
  }
  return clean;
}

// Zapisuje id po udanym POST (najnowsze pierwsze, bez duplikatów, max 10).
export function rememberFeedbackId(win, id) {
  const cur = readFeedbackIds(win);
  const clean = String(id == null ? '' : id).trim();
  if (!FEEDBACK_ID_RE.test(clean)) return cur;
  return writeFeedbackIds(win, [clean].concat(cur.filter((x) => x !== clean)));
}

// Normalizuje odpowiedź /api/feedback/mine do bezpiecznych obiektów dla UI.
export function normalizeMineItems(data) {
  if (!Array.isArray(data)) return [];
  const out = [];
  for (const it of data) {
    if (!it || typeof it !== 'object') continue;
    const id = String(it.id == null ? '' : it.id).trim();
    if (!FEEDBACK_ID_RE.test(id)) continue;
    const reply = typeof it.reply === 'string' && it.reply.trim() ? it.reply.trim().slice(0, FEEDBACK_MINE_REPLY_MAX) : null;
    const status = FEEDBACK_STATUSES.indexOf(it.status) >= 0 ? it.status : (reply ? 'done' : 'new');
    out.push({
      id,
      ts: typeof it.ts === 'string' && it.ts ? it.ts : null,
      text: String(it.text == null ? '' : it.text).replace(/\s+/g, ' ').trim().slice(0, FEEDBACK_MINE_TEXT_MAX),
      reply,
      status,
      repliedAt: typeof it.repliedAt === 'string' && it.repliedAt ? it.repliedAt : null,
      view: normalizeFeedbackView(it.view)
    });
  }
  return out;
}

// Pobiera odpowiedzi dla podanych id. Błąd sieci / brak id → [] (UI po prostu nic nie pokazuje).
export async function fetchMyFeedback(ids, fetchImpl) {
  const f = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  const clean = parseFeedbackIds(ids);
  if (!f || !clean.length) return [];
  try {
    const res = await f('/api/feedback/mine?ids=' + clean.join(','), { method: 'GET', cache: 'no-store', headers: { Accept: 'application/json' } });
    if (!res || !res.ok) return [];
    const data = await res.json();
    return normalizeMineItems(data).filter((x) => clean.indexOf(x.id) >= 0);
  } catch (e) {
    return [];
  }
}

export function formatFeedbackWhen(iso, lang) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const loc = lang === 'en' ? 'en-GB' : 'pl-PL';
  try { return d.toLocaleString(loc, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  catch (e) { return String(iso).slice(0, 16).replace('T', ' '); }
}

export function isPhoneLayout(win) {
  const w = win || (typeof window !== 'undefined' ? window : null);
  try { return !!(w && typeof w.matchMedia === 'function' && w.matchMedia('(max-width: 820px)').matches); } catch (e) { return false; }
}

// S706: jednoznaczna ikona mikrofonu (SVG) — ta sama w linii komend i w formularzu uwag
const MIC_SVG = "<svg class=\"mic-ico\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" focusable=\"false\"><path fill=\"currentColor\" d=\"M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z\"/></svg>";

function mk(doc, tag, props) {
  const el = doc.createElement(tag);
  if (props) {
    for (const k of Object.keys(props)) {
      if (k === 'class') { if (el.classList && el.classList.add) props[k].split(' ').forEach((c) => c && el.classList.add(c)); el.className = props[k]; }
      else el[k] = props[k];
    }
  }
  return el;
}

// ── UI (w przeglądarce) ─────────────────────────────────────────────────────
export async function initFeedback(opts = {}) {
  const doc = opts.doc || (typeof document !== 'undefined' ? document : null);
  const win = opts.win || (typeof window !== 'undefined' ? window : null);
  const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!doc || !win) return { visible: false };
  const probe = opts.probe !== false;
  if (probe) {
    let ok = false;
    try { ok = await probeBackend(fetchImpl); } catch (e) { ok = false; }
    if (!ok) return { visible: false };
  }
  if (win.__s256Feedback) return win.__s256Feedback;

  let state = null;
  try {
    const button = mk(doc, 'button', { id: 'btn-feedback', type: 'button', className: 'fb-btn fb-top-btn', title: t('feedback.button'), textContent: t('feedback.button'), 'aria-label': t('feedback.button') });
    button.setAttribute('data-i18n', 'feedback.button');
    button.setAttribute('aria-label', t('feedback.button'));
    const topbar = doc.getElementById('topbar');
    if (topbar && topbar.appendChild) topbar.appendChild(button);

    const place = () => {
      const phone = isPhoneLayout(win);
      const moreBody = doc.getElementById('mobile-more-body');
      if (phone && moreBody && moreBody.appendChild) {
        button.className = 'fb-btn fb-more-btn';
        if (button.parentNode !== moreBody) moreBody.appendChild(button);
      } else if (topbar && topbar.appendChild) {
        button.className = 'fb-btn fb-top-btn';
        if (button.parentNode !== topbar) topbar.appendChild(button);
      }
      button.hidden = false;
    };
    place();
    const onResize = () => place();
    if (typeof win.addEventListener === 'function') win.addEventListener('resize', onResize);

    let overlay = null, textEl = null, shotChk = null, shotRow = null, thumb = null, thumbWrap = null, errEl = null, sendBtn = null, cancelBtn = null, closeBtn = null;
    let fbMic = null, micBtn = null, micNote = null;
    let nlWrap = null, nlList = null;
    let shotUrl = null;
    let lastCapture = null;
    let sending = false;
    let toastEl = null, toastTimer = null;
    // S280: „Twoje uwagi” — karty z odpowiedziami (odświeżane przy otwarciu i co 20 s)
    let mineWrap = null, mineList = null, mineTimer = null, mineSeq = 0;

    const clearNode = (node) => {
      if (!node || !node.children) return;
      while (node.children.length) {
        const c = node.children[0];
        if (c && typeof c.remove === 'function') c.remove();
        else break;
      }
    };
    const badgeClass = (status) => 'fb-mine-badge ' + (status === 'done' ? 'done' : status === 'rejected' ? 'rejected' : 'new');
    const badgeLabel = (status) => t(status === 'done' ? 'feedback.mine.statusDone' : status === 'rejected' ? 'feedback.mine.statusRejected' : 'feedback.mine.statusNew');

    const renderMine = (items) => {
      if (!mineList) return;
      clearNode(mineList);
      for (const it of items) {
        const card = mk(doc, 'div', { className: 'fb-mine-card', role: 'listitem' });
        card.setAttribute('data-id', it.id);
        card.setAttribute('data-status', it.status);
        const row = mk(doc, 'div', { className: 'fb-mine-row' });
        const badge = mk(doc, 'span', { className: badgeClass(it.status), textContent: badgeLabel(it.status) });
        const when = mk(doc, 'span', { className: 'fb-mine-when', textContent: formatFeedbackWhen(it.ts, getLang()) });
        if (row.appendChild) { row.appendChild(badge); row.appendChild(when); }
        const txt = mk(doc, 'div', { className: 'fb-mine-text', textContent: it.text });
        if (card.appendChild) { card.appendChild(row); card.appendChild(txt); }
        if (it.reply) {
          const rp = mk(doc, 'div', { className: 'fb-mine-reply' });
          const lbl = mk(doc, 'span', { className: 'fb-mine-reply-lbl', textContent: t('feedback.mine.reply') });
          const rt = mk(doc, 'span', { className: 'fb-mine-reply-txt', textContent: it.reply });
          if (rp.appendChild) { rp.appendChild(lbl); rp.appendChild(rt); }
          if (card.appendChild) card.appendChild(rp);
        }
        // S300: „Sprawdź” — odtwórz widok zgłoszony w uwadze (tylko zrobione + zapisany widok).
        if (it.status === 'done' && it.view) {
          const chk = mk(doc, 'button', { type: 'button', className: 'fb-mine-check', textContent: t('feedback.mine.check'), title: t('feedback.mine.check') });
          chk.setAttribute('data-fb-check', it.id);
          chk.setAttribute('aria-label', t('feedback.mine.check'));
          if (chk.addEventListener) chk.addEventListener('click', () => {
            const api = (opts && opts.viewApi) || (win && win.__stolarzViewApi) || null;
            if (!api) return;
            close();
            try { restoreFeedbackView(it.view, api); } catch (e) { console.warn('[feedback] przywrocenie widoku:', e); }
          });
          if (card.appendChild) card.appendChild(chk);
        }
        if (mineList.appendChild) mineList.appendChild(card);
      }
    };

    const refreshMine = async () => {
      const ids = readFeedbackIds(win);
      if (!ids.length) { if (mineWrap) mineWrap.classList.add('hidden'); return; }
      const seq = ++mineSeq;
      const items = await fetchMyFeedback(ids, fetchImpl);
      if (seq !== mineSeq) return; // starsza odpowiedź
      if (overlay && overlay.classList.contains('hidden')) return;
      if (items.length) {
        renderMine(items);
        if (mineWrap) mineWrap.classList.remove('hidden');
      } else if (mineWrap) {
        mineWrap.classList.add('hidden');
      }
    };
    const stopMinePoll = () => { if (mineTimer) { clearInterval(mineTimer); mineTimer = null; } };
    const startMinePoll = () => {
      stopMinePoll();
      mineTimer = setInterval(() => { refreshMine().catch(() => {}); }, FEEDBACK_MINE_POLL_MS);
      if (mineTimer && typeof mineTimer.unref === 'function') mineTimer.unref();
    };

    const showErr = (msg) => {
      if (!errEl) return;
      if (msg) { errEl.textContent = msg; errEl.classList.remove('hidden'); } else { errEl.textContent = ''; errEl.classList.add('hidden'); }
    };
    const toast = (msg) => {
      if (!doc.body || !doc.body.appendChild) return;
      if (!toastEl) { toastEl = mk(doc, 'div', { id: 'fb-toast', className: 'fb-toast', role: 'status' }); doc.body.appendChild(toastEl); }
      toastEl.textContent = msg;
      toastEl.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { try { toastEl.classList.remove('show'); } catch (e) {} }, 2600);
    };

    // S708: podgląd nieudanych komend nl z localStorage (patterny — licznik powtarzających się fraz)
    const renderNlFails = () => {
      if (!nlWrap || !nlList) return;
      const fails = readNlFails(storageOf(win));
      const pats = nlFailPatterns(fails, 10);
      try { nlList.innerHTML = ''; } catch (e) {}
      if (!pats.length) { nlWrap.classList.add('hidden'); return; }
      nlWrap.classList.remove('hidden');
      pats.forEach((pt) => {
        const row = mk(doc, 'div', { className: 'fb-nl-row', role: 'listitem' });
        const tx = mk(doc, 'span', { className: 'fb-nl-text', textContent: pt.text, title: pt.text });
        const ct = mk(doc, 'b', { className: 'fb-nl-count', textContent: '×' + pt.count, title: String(pt.count) });
        if (row.appendChild) { row.appendChild(tx); row.appendChild(ct); }
        if (nlList.appendChild) nlList.appendChild(row);
      });
    };
    const close = () => {
      if (!overlay) return;
      try { if (fbMic && fbMic.getController) { const vc = fbMic.getController(); if (vc && vc.isBusy && vc.isBusy()) vc.stop(); } } catch (e) {}
      stopMinePoll();
      overlay.classList.add('hidden');
      overlay.setAttribute('aria-hidden', 'true');
      doc.body.classList.remove('fb-open');
      sending = false;
    };

    const open = async () => {
      if (!overlay) build();
      showErr('');
      if (textEl) textEl.value = '';
      shotUrl = null;
      lastCapture = null;
      // Checkbox „Dołącz zrzut ekranu” jest domyślnie zaznaczony; chowamy wiersz, dopóki zrzut się nie zrobi.
      if (shotChk) shotChk.checked = true;
      if (shotRow) shotRow.classList.add('hidden');
      if (thumbWrap) thumbWrap.classList.add('hidden');
      overlay.classList.remove('hidden');
      overlay.setAttribute('aria-hidden', 'false');
      doc.body.classList.add('fb-open');
      refreshMine().catch(() => {});
      renderNlFails(); // S708
      startMinePoll();
      if (textEl && textEl.focus) { try { textEl.focus(); } catch (e) {} }

      // Zrzut robimy PO otwarciu arkusza (nie blokuje UI) i w retry (Firefox czyści bufor WebGL).
      try {
        const deps = opts.deps || await loadDeps();
        // S436: otwarty edytor 2D (kuchnia/szafa/mebel) -> zrzut elewacji zamiast pustego pokoju 3D za nakładką.
        const edShot = opts.editorShot === false ? { url: null, debug: null } : await captureEditorShot(doc);
        const res = edShot && edShot.url ? edShot : await captureShotRetry(deps && deps.scene ? deps.scene : null, { doc });
        lastCapture = res.debug || null;
        if (win) win.__s256LastCapture = lastCapture;
        if (overlay.classList.contains('hidden')) return; // zamknięto w międzyczasie
        shotUrl = res.url || null;
        if (shotUrl) {
          if (shotChk) shotChk.checked = true;
          if (shotRow) shotRow.classList.remove('hidden');
          if (thumbWrap) { thumbWrap.classList.remove('hidden'); thumbWrap.classList.remove('dim'); }
          if (thumb) thumb.src = shotUrl;
        } else {
          const why = (lastCapture && lastCapture.reason) || 'unknown';
          if (win && win.console && win.console.warn) win.console.warn('[feedback] zrzut ekranu pominiety:', why);
          console.warn('[feedback] zrzut ekranu pominiety:', why);
        }
      } catch (e) {
        lastCapture = { ok: false, reason: 'capture_exception:' + ((e && e.name) || 'Error'), attempt: 0, attempts: [] };
        if (win) win.__s256LastCapture = lastCapture;
        console.warn('[feedback] zrzut ekranu pominiety:', lastCapture.reason);
      }
    };

    const send = async () => {
      if (sending) return;
      const text = (textEl && textEl.value ? textEl.value : '').trim();
      if (!text) { showErr(t('feedback.empty')); if (textEl && textEl.focus) textEl.focus(); return; }
      showErr('');
      sending = true;
      if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = t('feedback.sending'); sendBtn.classList.add('busy'); }
      try {
        const deps = opts.deps || await loadDeps();
        const context = buildContext({
          store: deps && deps.store ? deps.store : null,
          scene: deps && deps.scene ? deps.scene : null,
          doc, win,
          location: win.location || null
        });
        const payload = { text, context };
        if (shotChk && shotChk.checked && shotUrl && shotUrl.length <= FEEDBACK_SHOT_MAX) {
          payload.shot = shotUrl;
          context.shotMeta = { strategy: (lastCapture && lastCapture.strategy) || '', w: (lastCapture && lastCapture.w) || 0, h: (lastCapture && lastCapture.h) || 0 };
        } else if (!shotUrl) {
          context.shotSkipped = (lastCapture && (lastCapture.reason || (lastCapture.ok ? 'capture_pending' : 'capture_failed'))) || 'capture_pending';
        }
        const sent = await submitFeedback(payload, fetchImpl);
        if (sent && sent.id) rememberFeedbackId(win, sent.id);
        sending = false;
        if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = t('feedback.send'); sendBtn.classList.remove('busy'); }
        close();
        toast(t('feedback.thanks'));
      } catch (err) {
        sending = false;
        if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = t('feedback.send'); sendBtn.classList.remove('busy'); }
        showErr(t('feedback.error').replace('{msg}', (err && err.message) || 'error'));
      }
    };

    const build = () => {
      overlay = mk(doc, 'div', { id: 'fb-overlay', className: 'fb-overlay hidden', 'aria-hidden': 'true' });
      const bd = mk(doc, 'div', { className: 'fb-backdrop' });
      if (bd.addEventListener) bd.addEventListener('click', close);
      const sheet = mk(doc, 'div', { className: 'fb-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fb-title' });
      const head = mk(doc, 'div', { className: 'fb-head' });
      const title = mk(doc, 'b', { id: 'fb-title', textContent: t('feedback.title') });
      title.setAttribute('data-i18n', 'feedback.title');
      closeBtn = mk(doc, 'button', { id: 'fb-close', type: 'button', className: 'fb-close', textContent: '✕', 'aria-label': t('feedback.close'), title: t('feedback.close') });
      closeBtn.setAttribute('data-i18n-aria-label', 'feedback.close');
      if (closeBtn.addEventListener) closeBtn.addEventListener('click', close);
      if (head.appendChild) { head.appendChild(title); head.appendChild(closeBtn); }

      const body = mk(doc, 'div', { className: 'fb-body' });
      const label = mk(doc, 'label', { className: 'fb-label', htmlFor: 'fb-text', textContent: t('feedback.prompt') });
      label.setAttribute('data-i18n', 'feedback.prompt');
      textEl = mk(doc, 'textarea', { id: 'fb-text', className: 'fb-text', rows: 4, maxLength: FEEDBACK_TEXT_MAX });
      textEl.setAttribute('maxlength', String(FEEDBACK_TEXT_MAX));
      textEl.setAttribute('data-i18n-ph', 'feedback.placeholder');
      textEl.placeholder = t('feedback.placeholder');
      micBtn = mk(doc, 'button', { id: 'fb-mic', type: 'button', className: 'fb-mic hidden', innerHTML: MIC_SVG, title: t('voice.feedbackMic'), 'aria-label': t('voice.feedbackAria') });
      micBtn.setAttribute('data-i18n-title', 'voice.feedbackMic');
      micBtn.setAttribute('data-i18n-aria-label', 'voice.feedbackAria');
      micBtn.setAttribute('aria-pressed', 'false');
      micNote = mk(doc, 'span', { id: 'fb-voice-note', className: 'fb-voice-note hidden', role: 'status' });
      micNote.setAttribute('aria-live', 'polite');
      const textRow = mk(doc, 'div', { className: 'fb-text-row' });
      if (textRow.appendChild) { textRow.appendChild(textEl); textRow.appendChild(micBtn); }

      shotRow = mk(doc, 'label', { id: 'fb-shot-row', className: 'fb-shot-row hidden' });
      shotChk = mk(doc, 'input', { id: 'fb-shot', type: 'checkbox' });
      shotChk.checked = true;
      const shotLbl = mk(doc, 'span', { textContent: t('feedback.includeShot') });
      shotLbl.setAttribute('data-i18n', 'feedback.includeShot');
      if (shotRow.appendChild) { shotRow.appendChild(shotChk); shotRow.appendChild(shotLbl); }

      const textRowForAppend = textRow;
      thumbWrap = mk(doc, 'div', { id: 'fb-thumb-wrap', className: 'fb-thumb-wrap hidden' });
      thumb = mk(doc, 'img', { id: 'fb-thumb', className: 'fb-thumb', alt: t('feedback.shotAlt') });
      thumb.setAttribute('data-i18n-alt', 'feedback.shotAlt');
      if (thumbWrap.appendChild) thumbWrap.appendChild(thumb);
      if (shotChk.addEventListener) shotChk.addEventListener('change', () => {
        if (thumbWrap) thumbWrap.classList.toggle('dim', !shotChk.checked);
      });

      errEl = mk(doc, 'div', { id: 'fb-err', className: 'fb-err hidden', role: 'alert' });

      const actions = mk(doc, 'div', { className: 'fb-actions' });
      sendBtn = mk(doc, 'button', { id: 'fb-send', type: 'button', className: 'fb-send', textContent: t('feedback.send') });
      sendBtn.setAttribute('data-i18n', 'feedback.send');
      if (sendBtn.addEventListener) sendBtn.addEventListener('click', send);
      cancelBtn = mk(doc, 'button', { id: 'fb-cancel', type: 'button', className: 'fb-cancel', textContent: t('feedback.cancel') });
      cancelBtn.setAttribute('data-i18n', 'feedback.cancel');
      if (cancelBtn.addEventListener) cancelBtn.addEventListener('click', close);
      if (actions.appendChild) { actions.appendChild(sendBtn); actions.appendChild(cancelBtn); }

      // S280: „Twoje uwagi” — lista na dole pod formularzem
      mineWrap = mk(doc, 'div', { id: 'fb-mine', className: 'fb-mine hidden' });
      const mineTitle = mk(doc, 'div', { className: 'fb-mine-title', textContent: t('feedback.mine.title') });
      mineTitle.setAttribute('data-i18n', 'feedback.mine.title');
      mineList = mk(doc, 'div', { id: 'fb-mine-list', className: 'fb-mine-list', role: 'list' });
      if (mineWrap.appendChild) { mineWrap.appendChild(mineTitle); mineWrap.appendChild(mineList); }
      nlWrap = mk(doc, 'div', { id: 'fb-nl-fails', className: 'fb-nl-fails hidden' });
      const nlTitle = mk(doc, 'div', { className: 'fb-nl-fails-title', textContent: t('feedback.nlFails.title') });
      nlTitle.setAttribute('data-i18n', 'feedback.nlFails.title');
      nlList = mk(doc, 'div', { id: 'fb-nl-fails-list', className: 'fb-nl-fails-list', role: 'list' });
      if (nlWrap.appendChild) { nlWrap.appendChild(nlTitle); nlWrap.appendChild(nlList); }

      [label, textRowForAppend, micNote, shotRow, thumbWrap, errEl, actions, nlWrap, mineWrap].forEach((n) => { if (body.appendChild) body.appendChild(n); });
      if (sheet.appendChild) { sheet.appendChild(head); sheet.appendChild(body); }
      if (overlay.appendChild) { overlay.appendChild(bd); overlay.appendChild(sheet); }
      if (doc.body && doc.body.appendChild) doc.body.appendChild(overlay);
      try { fbMic = bindVoiceMic({ doc, win, button: micBtn, input: textEl, note: micNote, wrapCommand: false, titleKey: 'voice.feedbackMic', ariaKey: 'voice.feedbackAria' }); } catch (e) { fbMic = null; }

      if (doc.addEventListener) doc.addEventListener('keydown', (e) => {
        if (e && e.key === 'Escape' && overlay && !overlay.classList.contains('hidden')) close();
      });
    };

    if (button.addEventListener) button.addEventListener('click', open);
    state = { visible: true, button, open, close, refreshMine };
    win.__s256Feedback = state;
    try { syncFeedbackButtons(doc, win); } catch (e) {} // S425/S429: przycisk „Zgłoś uwagę” w edytorach 2D
    return state;
  } catch (e) {
    return { visible: false, error: String(e && e.message || e) };
  }
}

// S429: wspólne otwieranie okna uwag z przycisków .kd-feedback w edytorach 2D (także z dynamicznie renderowanych nagłówków).
export async function openFeedbackDialog(opts) {
  const o = opts || {};
  const win = o.win || (typeof window !== 'undefined' ? window : null);
  if (!win) return false;
  let st = win.__s256Feedback || null;
  if (!st || !st.open) { try { st = await initFeedback(Object.assign({}, o, { win })); } catch (e) { st = null; } }
  if (st && st.open) { try { await st.open(); return true; } catch (e) { return false; } }
  return false;
}
// Pokazuje przycisk .kd-feedback tylko gdy backend uwag działa (jak przycisk w głównym edytorze).
export function syncFeedbackButtons(doc, win) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  const w = win || (typeof window !== 'undefined' ? window : null);
  const vis = !!(w && w.__s256Feedback && w.__s256Feedback.visible);
  if (d && d.querySelectorAll) { try { d.querySelectorAll('.kd-feedback').forEach((b) => { if (b && 'hidden' in b) b.hidden = !vis; }); } catch (e) {} }
  return vis;
}
// Delegacja kliknięć (.kd-feedback) + odsłanianie przycisków po każdym renderze edytora 2D.
export function bindFeedbackTriggers(doc, win) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  const w = win || (typeof window !== 'undefined' ? window : null);
  if (!d || !w || !d.addEventListener || d.__s256FbTriggers) return false;
  d.__s256FbTriggers = true;
  d.addEventListener('click', (e) => {
    const t = e && e.target && e.target.closest ? e.target.closest('.kd-feedback') : null;
    if (!t) return;
    if (e.preventDefault) e.preventDefault();
    if (t.__fbBusy) return;
    t.__fbBusy = true;
    Promise.resolve(openFeedbackDialog({ doc: d, win: w })).catch(() => {}).then(() => { t.__fbBusy = false; });
  });
  if (typeof MutationObserver === 'function' && d.body) {
    try { new MutationObserver(() => syncFeedbackButtons(d, w)).observe(d.body, { childList: true, subtree: true }); } catch (e) {}
  }
  syncFeedbackButtons(d, w);
  return true;
}
// Auto-start w przeglądarce (tylko realne DOM + matchMedia; w Node/tescie nie).
if (typeof document !== 'undefined' && typeof window !== 'undefined' && typeof window.matchMedia === 'function' && !window.__S256_NO_AUTO_INIT) {
  const boot = () => { try { bindFeedbackTriggers(document, window); } catch (e) {} initFeedback().then(() => syncFeedbackButtons(document, window)).catch(() => syncFeedbackButtons(document, window)); };
  if (document.readyState === 'loading' && typeof document.addEventListener === 'function') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
}
