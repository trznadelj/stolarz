// S651: tryb Rzut — renderowany widok z góry (top overlay z tej samej sceny 3D).
// Moduł czysty (bez three): tryb widoku (schemat/render), mieszanie ze schematem i cache podkładu.
// Bramka dirty: podkład renderuje się tylko przy zmianie sceny (rewizja z scene.js) lub granic rzutu —
// zero renderów 3D w bezczynności i przy samym zoomie/panie 2D (bitmapa jest skalowana).
import * as store from './store.js';

export const PLAN_TOP_MODE_KEY = 'stolarz_plan_render_mode';
export const PLAN_TOP_MIX_KEY = 'stolarz_plan_render_mix';
export const PLAN_TOP_RT = 1024; // mniejszy RT: dłuższy bok podkładu (px)
export const PLAN_TOP_MARGIN = 1000; // ten sam margines co PLAN_MARGIN w plan-render.js
export const PLAN_TOP_MODES = ['schema', 'render'];

let mode = 'schema';
let mix = 0.55;
let provider = null;
let revisionFn = null;
let cache = { key: '', img: null };
let dirty = true;
let stats = { renders: 0, cacheHits: 0, failures: 0 };

function lsGet(k) { try { return (typeof localStorage !== 'undefined' && localStorage) ? localStorage.getItem(k) : null; } catch (e) { return null; } }
function lsSet(k, v) { try { if (typeof localStorage !== 'undefined' && localStorage) localStorage.setItem(k, v); } catch (e) {} }
(() => {
  if (lsGet(PLAN_TOP_MODE_KEY) === 'render') mode = 'render';
  const raw = lsGet(PLAN_TOP_MIX_KEY);
  const x = Number(raw);
  if (raw != null && isFinite(x)) mix = Math.max(0, Math.min(1, x));
})();

export function getPlanRenderMode() { return mode; }
export function isPlanRenderMode() { return mode === 'render'; }
export function setPlanRenderMode(m) {
  const next = m === 'render' ? 'render' : 'schema';
  if (next !== mode) dirty = true;
  mode = next;
  lsSet(PLAN_TOP_MODE_KEY, mode);
  return mode;
}
export function getPlanRenderMix() { return mix; }
export function setPlanRenderMix(v) {
  const n = Number(v);
  if (!isFinite(n)) return mix;
  mix = Math.max(0, Math.min(1, n));
  lsSet(PLAN_TOP_MIX_KEY, String(mix));
  return mix;
}

// Rejestracja renderera 3D (plan-top-3d.js) i licznika zmian sceny (scene.js getSceneRevision).
export function setTopOverlayRenderer(fn, revFn) {
  provider = typeof fn === 'function' ? fn : null;
  revisionFn = typeof revFn === 'function' ? revFn : null;
  dirty = true;
}
export function hasTopOverlayRenderer() { return !!provider; }
export function invalidatePlanTopOverlay() { dirty = true; }
export function resetPlanOverlayCache() { cache = { key: '', img: null }; dirty = true; stats = { renders: 0, cacheHits: 0, failures: 0 }; }
export function planOverlayStats() { return { renders: stats.renders, cacheHits: stats.cacheHits, failures: stats.failures, dirty, mode, mix, cached: !!cache.img, key: cache.key }; }

// Granice podkładu w mm — pokrywają rzut (pokój + ściany + schody + margines), jak planBounds() w plan.js.
export function planOverlayBounds() {
  const w = (store.room && store.room.width) || 3000, d = (store.room && store.room.depth) || 3000;
  let minX = -w / 2, maxX = w / 2, minZ = -d / 2, maxZ = d / 2;
  (store.planWalls || []).forEach((pw) => {
    if (!pw) return;
    minX = Math.min(minX, Number(pw.x1) || 0, Number(pw.x2) || 0); maxX = Math.max(maxX, Number(pw.x1) || 0, Number(pw.x2) || 0);
    minZ = Math.min(minZ, Number(pw.z1) || 0, Number(pw.z2) || 0); maxZ = Math.max(maxZ, Number(pw.z1) || 0, Number(pw.z2) || 0);
  });
  (store.planStairs || []).forEach((st) => {
    if (!st) return;
    minX = Math.min(minX, Number(st.x1) || 0, Number(st.x2) || 0); maxX = Math.max(maxX, Number(st.x1) || 0, Number(st.x2) || 0);
    minZ = Math.min(minZ, Number(st.z1) || 0, Number(st.z2) || 0); maxZ = Math.max(maxZ, Number(st.z1) || 0, Number(st.z2) || 0);
  });
  const m = PLAN_TOP_MARGIN;
  minX -= m; maxX += m; minZ -= m; maxZ += m;
  const W = Math.max(1, maxX - minX), D = Math.max(1, maxZ - minZ);
  return { minX, maxX, minZ, maxZ, w: W, d: D, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, halfW: W / 2, halfD: D / 2 };
}

// Wymiary RT z zachowaniem proporcji granic; dłuższy bok <= maxSide (domyślnie 1024).
export function planOverlayTargetSize(w, h, maxSide) {
  const max = Math.max(128, Number(maxSide) || PLAN_TOP_RT);
  const W = Math.max(1, Number(w) || 1), H = Math.max(1, Number(h) || 1);
  if (W >= H) return { width: max, height: Math.max(64, Math.round(max * H / W)) };
  return { width: Math.max(64, Math.round(max * W / H)), height: max };
}

export function planOverlayKey(bounds, revision, rtSize) {
  const r = (v) => Math.round((Number(v) || 0) * 100) / 100;
  return [mode, r(bounds && bounds.minX), r(bounds && bounds.maxX), r(bounds && bounds.minZ), r(bounds && bounds.maxZ), revision || 0, (rtSize && rtSize.width) || 0, (rtSize && rtSize.height) || 0].join('|');
}

// Wywoływane z drawPlan(): rysuje podkład 3D i zwraca krycie schematu (0..1).
export function drawPlanTopOverlay(ctx, canvas, view) {
  if (mode !== 'render') return 1;
  if (!ctx || !canvas) return 1;
  if (!(canvas.width > 0 && canvas.height > 0)) return 1;
  const bounds = planOverlayBounds();
  const rt = planOverlayTargetSize(bounds.w, bounds.d);
  const rev = revisionFn ? revisionFn() : 0;
  const key = planOverlayKey(bounds, rev, rt);
  if (!cache.img || dirty || cache.key !== key) {
    dirty = false;
    let img = null;
    if (provider) {
      try { img = provider({ key, bounds, rtWidth: rt.width, rtHeight: rt.height }); } catch (e) { img = null; }
    }
    if (img) { cache = { key, img }; stats.renders++; }
    else if (!cache.img || cache.key !== key) { cache = { key, img: null }; stats.failures++; }
  } else {
    stats.cacheHits++;
  }
  if (!cache.img) return 1; // brak 3D (testy/awaria) -> czysty schemat
  const x0 = view.px(bounds.minX), y0 = view.pz(bounds.minZ);
  const x1 = view.px(bounds.maxX), y1 = view.pz(bounds.maxZ);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = true;
  try { ctx.drawImage(cache.img, x0, y0, x1 - x0, y1 - y0); } catch (e) {}
  ctx.restore();
  return mix;
}
