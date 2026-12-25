// S300: przycisk „Sprawdź” na liście „Moje uwagi” — odtworzenie widoku z kontekstu uwagi.
// Czyste, testowalne funkcje: normalizacja pola view z backendu, plan akcji (view -> akcje app)
// i wykonanie planu przez wstrzyknięte API aplikacji (window.__stolarzViewApi w przeglądarce).
import { resolveDemoTarget, demoSlugForName } from './demo-link.js';

export const FEEDBACK_VIEW_STR_MAX = 200;
export const FEEDBACK_VIEW_MODES = ['presentation', 'construction', 'furniture', 'plan'];
export const FEEDBACK_VIEW_VIEWS = ['persp', 'iso', 'quad', 'top', 'front', 'side'];
export const FEEDBACK_VIEW_RENDERS = ['normal', 'fast', 'photo', 'hdri', 'raytrace'];
export const FEEDBACK_VIEW_DAYNIGHT = ['day', 'night'];
export const FEEDBACK_VIEW_PROJ = ['persp', 'ortho'];
// Kontekst zapisuje 'raytrace' (pathtracer); w app.js to tryb 'ray-*' (domyślnie średni: ray-smooth).
export const FEEDBACK_RENDER_TO_APP = {
  normal: 'normal', fast: 'fast', photo: 'photo', hdri: 'hdri', raytrace: 'ray-smooth'
};
export const FEEDBACK_CHECK_STATUS = 'done';

function cleanStr(v, max) {
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max || FEEDBACK_VIEW_STR_MAX);
  return s || null;
}
function enumOf(v, allowed) {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return allowed.indexOf(s) >= 0 ? s : null;
}
function vec3(v) {
  if (!Array.isArray(v) || v.length < 3) return null;
  const out = [];
  for (let i = 0; i < 3; i++) {
    const n = v[i];
    if (typeof n !== 'number' || !Number.isFinite(n)) return null;
    out.push(Math.round(n * 1000) / 1000);
  }
  return out;
}

// Bezpieczna kopia pola view (ta sama whitelista co backend) — null gdy brak sensownych danych.
export function normalizeFeedbackView(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  const demo = cleanStr(raw.demo, 120); if (demo) out.demo = demo;
  const project = cleanStr(raw.project, FEEDBACK_VIEW_STR_MAX); if (project) out.project = project;
  const url = cleanStr(raw.url, FEEDBACK_VIEW_STR_MAX);
  if (url && /^\/(?!\/)/.test(url) && !/\s/.test(url)) out.url = url;
  const mode = enumOf(raw.mode, FEEDBACK_VIEW_MODES); if (mode) out.mode = mode;
  const view = enumOf(raw.view, FEEDBACK_VIEW_VIEWS); if (view) out.view = view;
  const render = enumOf(raw.render, FEEDBACK_VIEW_RENDERS); if (render) out.render = render;
  const dayNight = enumOf(raw.dayNight, FEEDBACK_VIEW_DAYNIGHT); if (dayNight) out.dayNight = dayNight;
  if (typeof raw.walk === 'boolean') out.walk = raw.walk;
  const sc = raw.camera && typeof raw.camera === 'object' && !Array.isArray(raw.camera) ? raw.camera : null;
  if (sc) {
    const cam = {};
    const pos = vec3(sc.pos); if (pos) cam.pos = pos;
    const target = vec3(sc.target); if (target) cam.target = target;
    const proj = enumOf(sc.proj, FEEDBACK_VIEW_PROJ); if (proj) cam.proj = proj;
    if (Object.keys(cam).length) out.camera = cam;
  }
  return Object.keys(out).length ? out : null;
}

function demoSlugFromUrl(url) {
  if (!url) return '';
  try {
    const q = new URLSearchParams(String(url).split('?')[1] || '');
    return String(q.get('demo') || '').trim();
  } catch (e) { return ''; }
}

// Zamienia view na plan akcji. Puste/„New project” → target=null (nie ładujemy pokoju, ale resztę stosujemy).
export function planFeedbackRestore(raw, opts = {}) {
  const v = normalizeFeedbackView(raw);
  if (!v) return null;
  const presets = Array.isArray(opts.presets) ? opts.presets : [];
  let slug = '';
  let target = null;
  const trySlug = (s) => {
    const raw2 = String(s || '').trim();
    if (!raw2) return null;
    const t = resolveDemoTarget(raw2, presets);
    if (t) slug = raw2.toLowerCase();
    return t;
  };
  if (v.demo) target = trySlug(v.demo);
  if (!target) {
    const u = demoSlugFromUrl(v.url);
    if (u) target = trySlug(u);
  }
  if (!target && v.project) {
    const s = demoSlugForName(v.project);
    if (s) target = trySlug(s);
  }
  const cam = v.camera && v.camera.pos
    ? { pos: v.camera.pos.slice(0, 3), target: v.camera.target ? v.camera.target.slice(0, 3) : null, proj: v.camera.proj || null }
    : null;
  return {
    slug,
    target,
    mode: v.mode || null,
    view: v.view || null,
    render: v.render || null,
    renderMode: v.render ? (FEEDBACK_RENDER_TO_APP[v.render] || null) : null,
    dayNight: v.dayNight || null,
    walk: typeof v.walk === 'boolean' ? v.walk : null,
    camera: cam,
    viewData: v
  };
}

// Wykonuje plan przez API aplikacji:
//   loadTarget(target), applyWorkMode(mode), applyViewUI(view), setCamera({pos,target}),
//   setDayNight('day'|'night'), applyRenderUI(mode), setWalk(bool), presets[]
export function restoreFeedbackView(raw, api) {
  const a = api || {};
  const result = { ok: false, loaded: false, target: null, steps: [] };
  let plan = null;
  try { plan = planFeedbackRestore(raw, { presets: a.presets || [] }); } catch (e) { plan = null; }
  if (!plan) { result.error = 'empty_view'; return result; }
  try {
    if (plan.target && typeof a.loadTarget === 'function') {
      const loaded = a.loadTarget(plan.target);
      result.loaded = loaded !== false;
      result.target = plan.target.kind + ':' + (plan.target.name || '');
      result.steps.push('room');
    }
    if (plan.mode && typeof a.applyWorkMode === 'function') { a.applyWorkMode(plan.mode); result.steps.push('mode'); }
    if (plan.view && typeof a.applyViewUI === 'function') { a.applyViewUI(plan.view); result.steps.push('view'); }
    if (plan.dayNight && typeof a.setDayNight === 'function') { a.setDayNight(plan.dayNight); result.steps.push('dayNight'); }
    if (plan.renderMode && typeof a.applyRenderUI === 'function') { a.applyRenderUI(plan.renderMode); result.steps.push('render'); }
    // Zawsze wyjdź z chodzenia PRZED ustawieniem kamery: setWalkMode(false) przywraca kamerę sprzed wejścia,
    // a applyWorkMode mógł wejść w chodzenie z zapamiętanej preferencji. (walk=true -> wejdziemy ponownie po kamerze.)
    const camWanted = !!(plan.camera && plan.camera.pos);
    if (typeof a.setWalk === 'function' && (plan.walk === false || plan.walk === true || camWanted)) {
      a.setWalk(false); result.steps.push('walk:off');
    }
    if (camWanted && typeof a.setCamera === 'function') {
      a.setCamera({ pos: plan.camera.pos, target: plan.camera.target || undefined, proj: plan.camera.proj || undefined });
      result.steps.push('camera');
    }
    // Wejście w chodzenie PO kamerze (walker liczy start z pozycji kamery i celu).
    if (plan.walk === true && typeof a.setWalk === 'function') { a.setWalk(true); result.steps.push('walk:on'); }
    result.ok = true;
    result.plan = plan;
  } catch (e) {
    result.ok = false;
    result.error = String((e && e.message) || e || 'error');
  }
  return result;
}
