import * as store from './store.js';
import * as render from './plan-render.js';
import * as openingGeom from './plan-openings.js';
import * as windowTypes from './window-types.js'; // S687: domyslny typ okna przy wstawianiu z menu Dodaj
import * as i18n from './i18n.js';
import { svgToPNGDataURL } from './svg-export.js';
import * as topRender from './plan-top-render.js'; // S651: renderowany podkład top w rzucie

let planTool = 'select';
let planOpeningKind = 'door'; // S687: rodzaj otworu wstawianego narzędziem 'opening'
let planDimEditCb = null; // S685: klik w cyfrę wymiaru
let planToolChangeCb = null;
const dimHitsMap = new Map(); // S685: canvas -> [{axis,x,y,r}]
let wallDraft = null;
let selectedOpeningId = null; // zaznaczony otwór (okno/drzwi) w rzucie
let openingSelectCb = null;
const planCanvases = [];
let planDims = true;      // wymiary na rzucie (CAD)
let planGrid = true;      // siatka 1 m (kreskowana) na rzucie
let wallThick = 120;      // grubość nowych ścian (mm)
let onChangeCb = null;
let activeCanvas = null;
let wallKeysReady = false;
let bgImg = null, bgImgSrc = null;
let bgCalib = null; // kalibracja skali tła: { pts: [[x,z], ...] }
let bgChangeCb = null;
let bgCalibMm = () => 1000;
export function setPlanBgChangeCb(cb) { bgChangeCb = cb; }
export function setPlanBgCalibMm(fn) { bgCalibMm = fn; }
export function startBgCalib() { bgCalib = { pts: [] }; redrawAll(); }
export function stopBgCalib() { if (bgCalib) { bgCalib = null; redrawAll(); } }
export function isBgCalib() { return !!bgCalib; }
export function redrawPlans() { redrawAll(); }
const redrawAll = () => planCanvases.forEach((cv) => drawPlan(cv));
export function setPlanDims(v) { planDims = !!v; redrawAll(); }
export function setPlanDimEditCb(cb) { planDimEditCb = cb; } // S685
export function setPlanToolChangeCb(cb) { planToolChangeCb = cb; } // S687
export function getPlanOpeningKind() { return planOpeningKind; } // S687
export function getDimHits(canvas) { return (dimHitsMap.get(canvas) || []).slice(); } // S685
export function getPlanDims() { return planDims; }
export function setPlanGrid(v) { planGrid = !!v; redrawAll(); }
export function getPlanGrid() { return planGrid; }
export function setWallThickness(t) { wallThick = Math.max(60, Math.min(500, Number(t) || 120)); }
export function getWallThickness() { return wallThick; }

// ——— S147: zaznaczanie i edycja ścian w rzucie (mury działowe planWalls + 4 ściany pomieszczenia) ———
export const WALL_HIT_MARGIN_PX = 9;
export const WALL_HANDLE_RADIUS_PX = 10;
export const ROOM_WALL_SIDES = ['back', 'front', 'left', 'right'];
let selectedWall = null; // { kind: 'planWall', wall } | { kind: 'roomWall', side }
let hoverWall = null;
let wallSelectCb = null;
let wallSelectKeysReady = false;

function distToSegment(wx, wz, x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1;
  const l2 = dx * dx + dz * dz;
  let t = l2 > 0 ? ((wx - x1) * dx + (wz - z1) * dz) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(wx - (x1 + t * dx), wz - (z1 + t * dz));
}
function hitMarginMm(opts) {
  opts = opts || {};
  if (opts.marginMm != null && isFinite(Number(opts.marginMm))) return Math.max(0, Number(opts.marginMm));
  const s = Number(opts.scale) > 0 ? Number(opts.scale) : 1;
  const px = opts.marginPx != null ? Number(opts.marginPx) : WALL_HIT_MARGIN_PX;
  return Math.max(0, px) / s;
}
// Prostokąt ściany pomieszczenia w mm (pas grubości WALL_T na zewnątrz obrysu pokoju).
export function roomWallRect(side, room, wallT) {
  const r = room || store.room || {};
  const w = Math.max(600, Number(r.width) || 3000);
  const d = Math.max(600, Number(r.depth) || 4000);
  const t = Math.max(1, Number(wallT) || render.WALL_T || 120);
  if (side === 'back') return { x0: -w / 2 - t, x1: w / 2 + t, z0: -d / 2 - t, z1: -d / 2 };
  if (side === 'front') return { x0: -w / 2 - t, x1: w / 2 + t, z0: d / 2, z1: d / 2 + t };
  if (side === 'left') return { x0: -w / 2 - t, x1: -w / 2, z0: -d / 2, z1: d / 2 };
  if (side === 'right') return { x0: w / 2, x1: w / 2 + t, z0: -d / 2, z1: d / 2 };
  return null;
}
export function roomWallLength(side, room) {
  const r = room || store.room || {};
  if (side === 'back' || side === 'front') return Math.max(600, Number(r.width) || 3000);
  return Math.max(600, Number(r.depth) || 4000);
}
// Hit-test muru działowego (planWalls): odległość od odcinka ≤ grubość/2 + margines.
export function planWallHitAt(wx, wz, opts) {
  opts = opts || {};
  const walls = opts.walls || (store.planWalls || []);
  const margin = hitMarginMm(opts);
  let best = null, bestScore = Infinity;
  for (const pw of walls) {
    if (!pw || pw.lintel) continue;
    const x1 = Number(pw.x1) || 0, z1 = Number(pw.z1) || 0, x2 = Number(pw.x2) || 0, z2 = Number(pw.z2) || 0;
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 1) continue;
    const t = Math.max(40, Number(pw.t) || 120);
    const dist = distToSegment(wx, wz, x1, z1, x2, z2);
    if (dist > t / 2 + margin) continue;
    const score = dist - t / 2;
    if (score < bestScore) { bestScore = score; best = { kind: 'planWall', wall: pw, dist }; }
  }
  return best;
}
// Hit-test 4 ścian pomieszczenia (pas na zewnątrz obrysu + margines).
export function roomWallHitAt(wx, wz, opts) {
  opts = opts || {};
  const room = opts.room || store.room || {};
  const wallT = Number(opts.wallT) || render.WALL_T || 120;
  const margin = hitMarginMm(opts);
  let best = null, bestDist = Infinity;
  for (const side of ROOM_WALL_SIDES) {
    const r = roomWallRect(side, room, wallT);
    if (!r) continue;
    const dx = wx < r.x0 ? r.x0 - wx : (wx > r.x1 ? wx - r.x1 : 0);
    const dz = wz < r.z0 ? r.z0 - wz : (wz > r.z1 ? wz - r.z1 : 0);
    const dist = Math.hypot(dx, dz);
    if (dist > margin) continue;
    if (dist < bestDist) { bestDist = dist; best = { kind: 'roomWall', side, dist }; }
  }
  return best;
}
// Wspólny hit-test ścian: mury działowe mają pierwszeństwo przy równej odległości (są edytowalne).
export function hitWallAt(wx, wz, opts) {
  const pw = planWallHitAt(wx, wz, opts);
  const rw = roomWallHitAt(wx, wz, opts);
  if (pw && rw) {
    const pwT = Math.max(40, Number(pw.wall.t) || 120);
    const pwScore = pw.dist - pwT / 2;
    return pwScore <= rw.dist ? pw : rw;
  }
  return pw || rw;
}
// Uchwyt końca ściany (0 = x1/z1, 1 = x2/z2) w pobliżu promienia w pikselach.
export function hitWallHandle(wx, wz, wall, opts) {
  if (!wall) return null;
  opts = opts || {};
  const s = Number(opts.scale) > 0 ? Number(opts.scale) : 1;
  const rad = (opts.radiusPx != null ? Number(opts.radiusPx) : WALL_HANDLE_RADIUS_PX) / s;
  if (Math.hypot(wx - (Number(wall.x1) || 0), wz - (Number(wall.z1) || 0)) <= rad) return 0;
  if (Math.hypot(wx - (Number(wall.x2) || 0), wz - (Number(wall.z2) || 0)) <= rad) return 1;
  return null;
}
export function wallLengthMm(wall) {
  if (!wall) return 0;
  return Math.hypot((Number(wall.x2) || 0) - (Number(wall.x1) || 0), (Number(wall.z2) || 0) - (Number(wall.z1) || 0));
}

// Zaznaczenie ściany w rzucie (panel właściwości ściany). Ściana i otwór wykluczają się wzajemnie.
export function setPlanWallSelectCb(cb) { wallSelectCb = cb; }
function sameWallSelection(a, b) {
  if (!a || !b) return a === b;
  if (a.kind !== b.kind) return false;
  if (a.kind === 'planWall') return a.wall === b.wall;
  return a.side === b.side;
}
export function getSelectedWall() {
  validatePlanWallSelection();
  return selectedWall;
}
export function validatePlanWallSelection() {
  if (!selectedWall) return false;
  let ok = false;
  if (selectedWall.kind === 'planWall') ok = (store.planWalls || []).indexOf(selectedWall.wall) >= 0;
  else if (selectedWall.kind === 'roomWall') ok = ROOM_WALL_SIDES.indexOf(selectedWall.side) >= 0;
  if (!ok) {
    selectedWall = null;
    if (wallSelectCb) wallSelectCb(null);
  }
  return ok;
}
export function selectPlanWall(sel) {
  let next = null;
  if (sel && sel.kind === 'planWall' && sel.wall && (store.planWalls || []).indexOf(sel.wall) >= 0) next = { kind: 'planWall', wall: sel.wall };
  else if (sel && sel.kind === 'roomWall' && ROOM_WALL_SIDES.indexOf(sel.side) >= 0) next = { kind: 'roomWall', side: sel.side };
  if (sameWallSelection(next, selectedWall)) return;
  selectedWall = next;
  if (selectedWall && selectedOpeningId) {
    selectedOpeningId = null;
    if (openingSelectCb) openingSelectCb(null);
  }
  if (wallSelectCb) wallSelectCb(selectedWall ? { kind: selectedWall.kind, wall: selectedWall.wall, side: selectedWall.side } : null);
  redrawAll();
}
export function clearPlanWallSelection() {
  if (!selectedWall) return;
  selectPlanWall(null);
}
// Edycja właściwości zaznaczonej ściany działowej: grubość t (40..500 mm) i wysokość h (0 = pełna).
export function setPlanWallProps(patch, undoLabelKey) {
  const sel = getSelectedWall();
  if (!sel || sel.kind !== 'planWall') return null;
  const w = sel.wall;
  const next = {};
  if (patch && patch.t != null && isFinite(Number(patch.t))) {
    const t = Math.max(40, Math.min(500, Math.round(Number(patch.t))));
    const curT = Math.round(Math.max(40, Number(w.t) || 120));
    if (t !== curT) next.t = t;
  }
  if (patch && patch.h != null && isFinite(Number(patch.h))) {
    const h = Math.max(0, Math.min(6000, Math.round(Number(patch.h))));
    const curH = Math.round(Number(w.h) || 0);
    if (h !== curH) next.h = h;
  }
  if (!Object.keys(next).length) return null;
  store.pushUndo(i18n.t(undoLabelKey || 'plan.wall.undoThickness'));
  store.updatePlanWall(w, next);
  redrawAll();
  if (onChangeCb) onChangeCb();
  return w;
}
export function deleteSelectedWall() {
  const sel = getSelectedWall();
  if (!sel || sel.kind !== 'planWall') return false;
  store.pushUndo(i18n.t('plan.wall.undoDelete'));
  store.removePlanWall(sel.wall);
  selectedWall = null;
  hoverWall = null;
  if (wallSelectCb) wallSelectCb(null);
  redrawAll();
  if (onChangeCb) onChangeCb();
  return true;
}
// Klawiatura w rzucie: Delete/Backspace usuwa zaznaczony mur działowy, Esc odznacza.
export function handlePlanWallKey(e) {
  if (!e || store.workMode !== 'plan') return false;
  const tag = String((e.target && e.target.tagName) || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return false;
  if (e.key === 'Escape') {
    if (!getSelectedWall()) return false;
    clearPlanWallSelection();
    return true;
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    const sel = getSelectedWall();
    if (!sel) return false;
    if (sel.kind === 'planWall') return deleteSelectedWall();
    return true; // ściany pomieszczenia nie usuwamy, ale nie pozwalamy Delete skasować mebla w tle
  }
  return false;
}
function installWallSelectKeys() {
  if (wallSelectKeysReady) return;
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  wallSelectKeysReady = true;
  window.addEventListener('keydown', (e) => {
    if (handlePlanWallKey(e)) {
      if (e.preventDefault) e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
    }
  }, true);
}

// Zaznaczenie otworu w rzucie (panel właściwości okna/drzwi).
export function setPlanOpeningSelectCb(cb) { openingSelectCb = cb; }
export function getSelectedOpeningId() { return selectedOpeningId; }
export function getSelectedOpening() {
  if (!selectedOpeningId) return null;
  return (store.openings || []).find((o) => o && o.id === selectedOpeningId && o.type !== 'roof') || null;
}
export function selectPlanOpening(id) {
  const next = id && (store.openings || []).some((o) => o && o.id === id && o.type !== 'roof') ? id : null;
  if (next === selectedOpeningId) return;
  selectedOpeningId = next;
  if (next && selectedWall) {
    selectedWall = null;
    if (wallSelectCb) wallSelectCb(null);
  }
  if (openingSelectCb) openingSelectCb(next);
  redrawAll();
}
export function validatePlanOpeningSelection() {
  if (selectedOpeningId && !(store.openings || []).some((o) => o && o.id === selectedOpeningId && o.type !== 'roof')) {
    selectedOpeningId = null;
    if (openingSelectCb) openingSelectCb(null);
  }
}
export function clearPlanOpeningSelection() {
  if (!selectedOpeningId) return;
  selectedOpeningId = null;
  if (openingSelectCb) openingSelectCb(null);
  redrawAll();
}

function applyTypedLength() {
  if (!wallDraft || !wallDraft.pts.length) return false;
  const val = parseFloat(wallDraft.typed);
  if (!isFinite(val) || val < 10) return false;
  const last = wallDraft.pts[wallDraft.pts.length - 1];
  const cur = wallDraft.cur || last;
  let dx = cur[0] - last[0], dz = cur[1] - last[1];
  let len = Math.hypot(dx, dz);
  if (len < 1) { dx = 1; dz = 0; len = 1; }
  const p = [Math.round(last[0] + (dx / len) * val), Math.round(last[1] + (dz / len) * val)];
  store.pushUndo(i18n.t('plan.undoWall'));
  store.addPlanWall({ x1: last[0], z1: last[1], x2: p[0], z2: p[1], t: wallThick, h: 0 });
  wallDraft.pts.push(p);
  wallDraft.cur = p;
  wallDraft.typed = '';
  if (onChangeCb) onChangeCb();
  redrawAll();
  return true;
}

function installWallKeys() {
  if (wallKeysReady) return;
  wallKeysReady = true;
  window.addEventListener('keydown', (e) => {
    if (planTool !== 'wall') return;
    if (e.key === 'Escape') { wallDraft = null; redrawAll(); return; }
    if (!wallDraft) return;
    if (e.key === 'Enter') {
      if (applyTypedLength()) { e.preventDefault(); e.stopPropagation(); }
      return;
    }
    if (e.key === 'Backspace') {
      if (wallDraft.typed) { wallDraft.typed = wallDraft.typed.slice(0, -1); e.preventDefault(); e.stopPropagation(); redrawAll(); }
      return;
    }
    if (e.key === '.' || e.key === ',') {
      if (wallDraft.typed.length < 6 && wallDraft.typed.indexOf('.') < 0) { wallDraft.typed += '.'; e.preventDefault(); e.stopPropagation(); redrawAll(); }
      return;
    }
    if (/^[0-9]$/.test(e.key)) {
      if (wallDraft.typed.length < 6) { wallDraft.typed += e.key; e.preventDefault(); e.stopPropagation(); redrawAll(); }
    }
  }, true);
}

export function setPlanTool(t, kind) {
  if (t === 'opening') { planOpeningKind = (kind === 'window' || kind === 'roof') ? kind : 'door'; }
  planTool = (t === 'wall' || t === 'label' || t === 'opening') ? t : 'select';
  wallDraft = null;
  hoverWall = null;
  if (planTool !== 'select' && selectedOpeningId) {
    selectedOpeningId = null;
    if (openingSelectCb) openingSelectCb(null);
  }
  if (planTool !== 'select' && selectedWall) {
    selectedWall = null;
    if (wallSelectCb) wallSelectCb(null);
  }
  planCanvases.forEach((cv) => drawPlan(cv));
  if (planToolChangeCb) planToolChangeCb(planTool, planOpeningKind);
}
export function getPlanTool() { return planTool; }
export function cancelWallDraft() { wallDraft = null; planCanvases.forEach((cv) => drawPlan(cv)); }

const openingLen = render.openingLen;

// S253: zoom/pan rzutu 2D. Pinch i przyciski +/- trzymają się zakresu 0.3x-5x; kółko myszy ma szerszy zakres CAD.
export const PLAN_DEFAULT_ZOOM = 1; // start: cały arkusz z wymiarami po 4 stronach
export const PLAN_ZOOM_MIN = 0.3;
export const PLAN_ZOOM_MAX = 5;
export const PLAN_WHEEL_MIN = 0.25;
export const PLAN_WHEEL_MAX = 25;
let planZoom = PLAN_DEFAULT_ZOOM;
let planCenter = { x: 0, z: 0 };
let planPanned = false;

export function resetPlanView() {
  planZoom = PLAN_DEFAULT_ZOOM;
  planCenter = { x: 0, z: 0 };
  planPanned = false;
  planCanvases.forEach((cv) => drawPlan(cv));
}
export function zoomPlanBy(factor) {
  const f = Number(factor);
  if (!isFinite(f) || f <= 0) return planZoom;
  planZoom = Math.max(PLAN_ZOOM_MIN, Math.min(PLAN_ZOOM_MAX, planZoom * f));
  planCanvases.forEach((cv) => drawPlan(cv));
  return planZoom;
}
export function getPlanViewState(canvas) {
  const cv = canvas || planCanvases[planCanvases.length - 1] || null;
  const v = cv ? view(cv) : null;
  return {
    zoom: planZoom,
    center: { x: planCenter.x, z: planCenter.z },
    panned: planPanned,
    scale: v ? v.s : null,
    cx: v ? v.cx : null,
    cz: v ? v.cz : null
  };
}
function planBounds() {
  const w = (store.room && store.room.width) || 3000, d = (store.room && store.room.depth) || 3000;
  const b = { w, d, minX: -w / 2, maxX: w / 2, minZ: -d / 2, maxZ: d / 2 };
  (store.planWalls || []).forEach((pw) => {
    b.minX = Math.min(b.minX, pw.x1, pw.x2); b.maxX = Math.max(b.maxX, pw.x1, pw.x2);
    b.minZ = Math.min(b.minZ, pw.z1, pw.z2); b.maxZ = Math.max(b.maxZ, pw.z1, pw.z2);
  });
  (store.planStairs || []).forEach((st) => {
    b.minX = Math.min(b.minX, st.x1, st.x2); b.maxX = Math.max(b.maxX, st.x1, st.x2);
    b.minZ = Math.min(b.minZ, st.z1, st.z2); b.maxZ = Math.max(b.maxZ, st.z1, st.z2);
  });
  return b;
}
function view(canvas, zoomOverride) {
  const b = planBounds();
  const m = render.PLAN_MARGIN;
  const minX = b.minX - m, maxX = b.maxX + m, minZ = b.minZ - m, maxZ = b.maxZ + m;
  const pad = 24;
  const bw = Math.max(1, maxX - minX), bd = Math.max(1, maxZ - minZ);
  const base = Math.min((canvas.width - 2 * pad) / bw, (canvas.height - 2 * pad) / bd);
  const zoom = zoomOverride != null ? zoomOverride : planZoom;
  const s = base * zoom;
  const cxW = planPanned ? planCenter.x : (minX + maxX) / 2;
  const czW = planPanned ? planCenter.z : (minZ + maxZ) / 2;
  const px = (x) => canvas.width / 2 + (x - cxW) * s;
  const pz = (z) => canvas.height / 2 + (z - czW) * s;
  return { w: b.w, d: b.d, s, ox: px(-b.w / 2), oy: pz(-b.d / 2), cx: cxW, cz: czW, px, pz };
}

function openingSeg(v, o) {
  const len = openingLen(o);
  const pos = o.pos || 0.5;
  let x0, y0, x1, y1, wall;
  if (o.wall === 'front' || o.wall === 'back') {
    const cx = v.px((pos - 0.5) * v.w);
    const cy = o.wall === 'front' ? v.pz(v.d / 2) : v.pz(-v.d / 2);
    x0 = cx - len * v.s / 2; y0 = cy; x1 = cx + len * v.s / 2; y1 = cy;
    wall = 'h';
  } else {
    const cx = o.wall === 'left' ? v.px(-v.w / 2) : v.px(v.w / 2);
    const cy = v.pz((pos - 0.5) * v.d);
    x0 = cx; y0 = cy - len * v.s / 2; x1 = cx; y1 = cy + len * v.s / 2;
    wall = 'v';
  }
  return { o, x0, y0, x1, y1, wall };
}

// Podgląd rysowanej ściany w stylu CAD: pas o grubości ściany, oś, węzły, wymiar z grotami, kąt, wpisywana długość.
function drawWallPreview(ctx, v) {
  if (!wallDraft || !wallDraft.pts.length) return;
  ctx.save();
  const thickPx = Math.max(3, wallThick * v.s);
  // wcześniejsze odcinki łańcucha
  if (wallDraft.pts.length > 1) {
    ctx.strokeStyle = 'rgba(180,83,9,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(v.px(wallDraft.pts[0][0]), v.pz(wallDraft.pts[0][1]));
    for (let i = 1; i < wallDraft.pts.length; i++) ctx.lineTo(v.px(wallDraft.pts[i][0]), v.pz(wallDraft.pts[i][1]));
    ctx.stroke();
  }
  const drawNode = (p, filled) => {
    const x = v.px(p[0]), y = v.pz(p[1]);
    ctx.fillStyle = filled ? '#b45309' : '#fff7e6';
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 1.5;
    ctx.fillRect(x - 3.5, y - 3.5, 7, 7);
    ctx.strokeRect(x - 3.5, y - 3.5, 7, 7);
  };
  wallDraft.pts.forEach((p) => drawNode(p, true));
  const last = wallDraft.pts[wallDraft.pts.length - 1];
  const cur = wallDraft.cur || last;
  const dx = cur[0] - last[0], dz = cur[1] - last[1];
  const len = Math.hypot(dx, dz);
  if (len > 0.5) {
    const p1x = v.px(last[0]), p1y = v.pz(last[1]), p2x = v.px(cur[0]), p2y = v.pz(cur[1]);
    ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgba(224,163,59,0.38)';
    ctx.lineWidth = thickPx;
    ctx.beginPath(); ctx.moveTo(p1x, p1y); ctx.lineTo(p2x, p2y); ctx.stroke();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(p1x, p1y); ctx.lineTo(p2x, p2y); ctx.stroke();
    ctx.setLineDash([]);
    const lpx = Math.hypot(p2x - p1x, p2y - p1y);
    if (lpx > 18) {
      const nx = -(p2y - p1y) / lpx, ny = (p2x - p1x) / lpx;
      const off = Math.max(24, thickPx / 2 + 14);
      const ax = p1x + nx * off, ay = p1y + ny * off, bx = p2x + nx * off, by = p2y + ny * off;
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      // linie pomocnicze od ściany (mały odstęp) do linii wymiarowej i trochę za nią
      const gapPx = 5, overPx = 7, halfT = thickPx / 2;
      ctx.moveTo(p1x + nx * (halfT + gapPx), p1y + ny * (halfT + gapPx)); ctx.lineTo(ax + nx * overPx, ay + ny * overPx);
      ctx.moveTo(p2x + nx * (halfT + gapPx), p2y + ny * (halfT + gapPx)); ctx.lineTo(bx + nx * overPx, by + ny * overPx);
      ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
      ctx.moveTo(p1x + nx * (off - 5), p1y + ny * (off - 5)); ctx.lineTo(p1x + nx * (off + 5), p1y + ny * (off + 5));
      ctx.moveTo(p2x + nx * (off - 5), p2y + ny * (off - 5)); ctx.lineTo(p2x + nx * (off + 5), p2y + ny * (off + 5));
      ctx.stroke();
      const ah = 6;
      const ux = (bx - ax) / lpx, uy = (by - ay) / lpx;
      ctx.fillStyle = '#b45309';
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + ux * ah + nx * ah * 0.45, ay + uy * ah + ny * ah * 0.45); ctx.lineTo(ax + ux * ah - nx * ah * 0.45, ay + uy * ah - ny * ah * 0.45); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - ux * ah + nx * ah * 0.45, by - uy * ah + ny * ah * 0.45); ctx.lineTo(bx - ux * ah - nx * ah * 0.45, by - uy * ah - ny * ah * 0.45); ctx.closePath(); ctx.fill();
      let angDeg = Math.round(Math.atan2(-dz, dx) * 180 / Math.PI);
      if (angDeg < 0) angDeg += 360;
      const label = (wallDraft.typed ? '→ ' + wallDraft.typed + ' mm' : Math.round(len) + ' mm') + '  ·  ' + angDeg + '°';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(label).width + 12;
      const tx = (ax + bx) / 2, ty = (ay + by) / 2;
      const rx = tx - tw / 2, ry = ty - 10;
      ctx.fillStyle = 'rgba(30,31,36,0.92)';
      ctx.strokeStyle = '#e0a33b';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(rx, ry, tw, 20, 5); else ctx.rect(rx, ry, tw, 20);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = wallDraft.typed ? '#ffd166' : '#f3f4f6';
      ctx.fillText(label, tx, ty + 1);
    }
  }
  drawNode(cur, false);
  if (wallDraft.pts.length === 1) {
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const msg = 'Kliknij koniec ściany · Shift = 45° · wpisz długość + Enter · Esc/PPN anuluj';
    const x = v.px(last[0]) + 12, y = v.pz(last[1]) - 26;
    const tw = ctx.measureText(msg).width + 12;
    ctx.fillStyle = 'rgba(30,31,36,0.88)';
    ctx.fillRect(x, y - 10, tw, 20);
    ctx.fillStyle = '#e5e7eb';
    ctx.fillText(msg, x + 6, y + 1);
  }
  ctx.restore();
}

function getBgImage(bg) {
  if (!bg || !bg.image) return null;
  if (bgImgSrc !== bg.image) {
    bgImgSrc = bg.image;
    bgImg = new Image();
    bgImg.onload = () => { redrawAll(); };
    bgImg.src = bg.image;
  }
  return (bgImg && bgImg.complete && bgImg.naturalWidth) ? bgImg : null;
}

function drawBgCalib(ctx, v) {
  if (!bgCalib) return;
  ctx.save();
  ctx.fillStyle = '#ffb020'; ctx.strokeStyle = '#1b1c21'; ctx.lineWidth = 2;
  bgCalib.pts.forEach((p) => {
    const x = v.px(p[0]), y = v.pz(p[1]);
    ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  });
  if (bgCalib.pts.length === 1) {
    const p = bgCalib.pts[0];
    const x = v.px(p[0]), y = v.pz(p[1]);
    ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const msg = 'Kliknij 2. punkt / Click 2nd point';
    ctx.fillStyle = 'rgba(30,31,36,0.9)'; ctx.fillRect(x + 12, y - 24, ctx.measureText(msg).width + 12, 20);
    ctx.fillStyle = '#ffd166'; ctx.fillText(msg, x + 18, y - 13);
  }
  ctx.restore();
}

// ——— S147: nakładka zaznaczonej / podświetlonej ściany w rzucie ———
function drawWallTag(ctx, text, lx, ly) {
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = ctx.measureText(text).width + 16;
  const bx = lx - tw / 2, by = ly - 11;
  ctx.fillStyle = 'rgba(30,31,36,0.94)';
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(bx, by, tw, 22, 5); else ctx.rect(bx, by, tw, 22);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffe9bf';
  ctx.fillText(text, lx, ly + 1);
}
function drawPlanWallHighlight(ctx, v, wall, strong) {
  const x1 = v.px(Number(wall.x1) || 0), y1 = v.pz(Number(wall.z1) || 0);
  const x2 = v.px(Number(wall.x2) || 0), y2 = v.pz(Number(wall.z2) || 0);
  const t = Math.max(40, Number(wall.t) || 120);
  const tPx = Math.max(4, t * v.s);
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = strong ? 'rgba(245,158,11,0.95)' : 'rgba(245,158,11,0.55)';
  ctx.lineWidth = tPx + (strong ? 6 : 4);
  ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = strong ? 'rgba(245,158,11,0.34)' : 'rgba(245,158,11,0.16)';
  ctx.lineWidth = tPx;
  ctx.stroke();
  if (strong) {
    const r = 6;
    for (const p of [[x1, y1], [x2, y2]]) {
      ctx.beginPath();
      ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
      ctx.fillStyle = '#fff7e6';
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.restore();
  return { x1, y1, x2, y2, tPx };
}
function drawRoomWallHighlight(ctx, v, side, strong) {
  const r = roomWallRect(side, store.room, render.WALL_T);
  if (!r) return null;
  const x0 = v.px(r.x0), x1 = v.px(r.x1), y0 = v.pz(r.z0), y1 = v.pz(r.z1);
  ctx.save();
  ctx.fillStyle = strong ? 'rgba(245,158,11,0.42)' : 'rgba(245,158,11,0.18)';
  ctx.strokeStyle = strong ? '#f59e0b' : 'rgba(245,158,11,0.65)';
  ctx.lineWidth = strong ? 2.5 : 1.5;
  ctx.beginPath();
  ctx.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
  ctx.fill(); ctx.stroke();
  ctx.restore();
  return { x0, x1, y0, y1 };
}
function drawWallOverlay(ctx, v) {
  if (!selectedWall && !hoverWall) return;
  if (hoverWall && !sameWallSelection(hoverWall, selectedWall)) {
    if (hoverWall.kind === 'planWall') drawPlanWallHighlight(ctx, v, hoverWall.wall, false);
    else if (hoverWall.kind === 'roomWall') drawRoomWallHighlight(ctx, v, hoverWall.side, false);
  }
  const sel = selectedWall;
  if (!sel) return;
  ctx.save();
  if (sel.kind === 'planWall') {
    const g = drawPlanWallHighlight(ctx, v, sel.wall, true);
    const w = sel.wall;
    let nx = g.y2 - g.y1, ny = -(g.x2 - g.x1);
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl; ny /= nl;
    const off = g.tPx / 2 + 26;
    const lx = (g.x1 + g.x2) / 2 + nx * off, ly = (g.y1 + g.y2) / 2 + ny * off;
    const len = Math.round(wallLengthMm(w));
    drawWallTag(ctx, i18n.t('plan.wall.tag').replace('{len}', String(len)), lx, ly);
  } else if (sel.kind === 'roomWall') {
    const g = drawRoomWallHighlight(ctx, v, sel.side, true);
    if (g) {
      const r = store.room || {};
      let lx, ly;
      if (sel.side === 'back') { lx = (g.x0 + g.x1) / 2; ly = v.pz(-(Number(r.depth) || 4000) / 2) + 30; }
      else if (sel.side === 'front') { lx = (g.x0 + g.x1) / 2; ly = v.pz((Number(r.depth) || 4000) / 2) - 30; }
      else if (sel.side === 'left') { lx = v.px(-(Number(r.width) || 3000) / 2) + 110; ly = (g.y0 + g.y1) / 2; }
      else { lx = v.px((Number(r.width) || 3000) / 2) - 110; ly = (g.y0 + g.y1) / 2; }
      const len = Math.round(roomWallLength(sel.side, store.room));
      drawWallTag(ctx, i18n.t('room.wall.' + sel.side) + ' · ' + i18n.t('plan.wall.tag').replace('{len}', String(len)), lx, ly);
    }
  }
  ctx.restore();
}

// Nakładka zaznaczonego otworu: podświetlenie na ścianie + etykieta z pozycją środka i szerokością (mm).
function drawOpeningOverlay(ctx, v) {
  const o = getSelectedOpening();
  if (!o) return;
  const seg = openingSeg(v, o);
  const center = openingGeom.openingCenterMm(o, store.room);
  const width = openingGeom.openingWidth(o);
  const halfT = Math.max(9, (render.WALL_T || 120) * v.s / 2 + 4);
  ctx.save();
  ctx.fillStyle = 'rgba(37,99,235,0.16)';
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 2;
  const pad = 5;
  let lx, ly;
  if (seg.wall === 'h') {
    const x0 = Math.min(seg.x0, seg.x1), x1 = Math.max(seg.x0, seg.x1);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x0 - pad, seg.y0 - halfT, x1 - x0 + 2 * pad, 2 * halfT, 6); else ctx.rect(x0 - pad, seg.y0 - halfT, x1 - x0 + 2 * pad, 2 * halfT);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2563eb';
    [x0, x1].forEach((x) => { ctx.beginPath(); ctx.arc(x, seg.y0, 4, 0, Math.PI * 2); ctx.fill(); });
    ly = o.wall === 'front' ? seg.y0 - halfT - 24 : seg.y0 + halfT + 24;
    lx = (x0 + x1) / 2;
  } else {
    const y0 = Math.min(seg.y0, seg.y1), y1 = Math.max(seg.y0, seg.y1);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(seg.x0 - halfT, y0 - pad, 2 * halfT, y1 - y0 + 2 * pad, 6); else ctx.rect(seg.x0 - halfT, y0 - pad, 2 * halfT, y1 - y0 + 2 * pad);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2563eb';
    [y0, y1].forEach((y) => { ctx.beginPath(); ctx.arc(seg.x0, y, 4, 0, Math.PI * 2); ctx.fill(); });
    lx = o.wall === 'left' ? seg.x0 + halfT + 120 : seg.x0 - halfT - 120;
    ly = (y0 + y1) / 2;
  }
  const label = 'środek ' + Math.round(center) + ' mm · szer. ' + Math.round(width) + ' mm';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = ctx.measureText(label).width + 16;
  const bx = lx - tw / 2, by = ly - 11;
  ctx.fillStyle = 'rgba(30,31,36,0.94)';
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(bx, by, tw, 22, 5); else ctx.rect(bx, by, tw, 22);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e8f0ff';
  ctx.fillText(label, lx, ly + 1);
  ctx.restore();
}

export function drawPlan(canvas) {
  const ctx = canvas.getContext('2d');
  const v = view(canvas);
  const model = render.computePlanModel();
  // S685: hit-testy cyfr wymiarów (góra = szerokość, lewa = głębokość; jak w plan-render DIM_OFF_TOTAL + 82)
  const dimHits = [];
  if (planDims) {
    const off = (render.DIM_OFF_TOTAL || 410) + 82;
    const wallT = render.WALL_T || 120;
    dimHits.push({ axis: 'width', value: model.w, x: v.px(0), y: v.pz(-(model.d / 2 + wallT) - off), r: 24 });
    dimHits.push({ axis: 'depth', value: model.d, x: v.px(-(model.w / 2 + wallT) - off), y: v.pz(0), r: 24 });
  }
  dimHitsMap.set(canvas, dimHits);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = render.PLAN.paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // S651: tryb renderowany — podkład z 3D (top overlay) pod schematem; schemat na wierzchu z przezroczystością.
  const topOverlay = topRender.isPlanRenderMode();
  const schemaAlpha = topOverlay ? topRender.drawPlanTopOverlay(ctx, canvas, v) : 1;
  const bg = store.planBg;
  const prims = render.buildPlanPrimitives({
    model, dims: planDims, grid: planGrid,
    bg: bg || null, bgImg: getBgImage(bg), title: !topOverlay, overlay: topOverlay
  });
  if (topOverlay && schemaAlpha < 1) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, schemaAlpha);
    render.drawPlanPrimitives(ctx, prims, v.s, v.px(0), v.pz(0));
    ctx.restore();
  } else render.drawPlanPrimitives(ctx, prims, v.s, v.px(0), v.pz(0));
  // nakładki edycji (podgląd rysowanej ściany, kalibracja tła) w pikselach canvas
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawWallPreview(ctx, v);
  drawWallOverlay(ctx, v);
  drawOpeningOverlay(ctx, v);
  drawBgCalib(ctx, v);
}

// Eksport SVG (wektor) i PNG — z tego samego renderera co widok na ekranie.
export function exportSVGString(opts) {
  const o = opts || {};
  const model = render.computePlanModel();
  return render.buildPlanSVG({ model, dims: planDims, grid: planGrid, bg: store.planBg || null, width: 1800, print: !!o.print });
}

export async function exportPNGDataURL(targetW) {
  return svgToPNGDataURL(exportSVGString(), {
    targetW: targetW || 2200,
    fallbackW: 1800,
    fallbackH: 1200,
    background: render.PLAN.paper,
    signedViewBox: true
  });
}

export { computePlanModel } from './plan-render.js';

function hitDimAt(canvas, mx, my) {
  const list = dimHitsMap.get(canvas) || [];
  let rectW = 0;
  try { const r = canvas.getBoundingClientRect && canvas.getBoundingClientRect(); rectW = r && r.width ? r.width : 0; } catch (e) {}
  const k = rectW > 0 ? (canvas.width / rectW) : 1;
  for (const h of list) {
    const rad = Math.max(h.r || 24, 22) * k;
    if (Math.hypot(mx - h.x, my - h.y) <= rad) return h;
  }
  return null;
}
export function hitPlanDimension(canvas, mx, my) { return hitDimAt(canvas, mx, my); } // S685 (test)

export function initPlan(canvas, onChange) {
  if (planCanvases.indexOf(canvas) < 0) planCanvases.push(canvas);
  onChangeCb = onChange || onChangeCb;
  installWallSelectKeys();
  let drag = null;
  let bgDrag = null;
  let pan = null;
  let wallDrag = null;
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return [(e.clientX - rect.left) * (canvas.width / rect.width), (e.clientY - rect.top) * (canvas.height / rect.height)];
  };
  const rawWorld = (e) => {
    const [mx, my] = toCanvas(e);
    const v = view(canvas);
    return [(mx - v.ox) / v.s - v.w / 2, (my - v.oy) / v.s - v.d / 2];
  };
  const snapWorld = (wx, wz, ignoreWall) => {
    const v = view(canvas);
    const g = Math.max(10, store.gridSize || 0);
    let x = Math.round(wx / g) * g, z = Math.round(wz / g) * g;
    const tol = 15 / v.s;
    (store.planWalls || []).forEach((w) => {
      if (w === ignoreWall) return;
      if (Math.hypot(w.x1 - x, w.z1 - z) <= tol) { x = w.x1; z = w.z1; }
      else if (Math.hypot(w.x2 - x, w.z2 - z) <= tol) { x = w.x2; z = w.z2; }
    });
    return [x, z];
  };
  const toWorld = (e) => {
    const [mx, my] = toCanvas(e);
    const v = view(canvas);
    const x = (mx - v.ox) / v.s - v.w / 2;
    const z = (my - v.oy) / v.s - v.d / 2;
    return snapWorld(x, z, null);
  };
  // Hit-test otworu: odległość od odcinka na ścianie (nie tylko od środka — działa też na końcach okna).
  const hit = (mx, my) => {
    const v = view(canvas);
    const tol = 24;
    const segs = (store.openings || []).filter((o) => o && o.type !== 'roof').map((o) => openingSeg(v, o));
    let best = null, bd = Infinity;
    for (let i = segs.length - 1; i >= 0; i--) {
      const seg = segs[i];
      let d;
      if (seg.wall === 'h') {
        const lo = Math.min(seg.x0, seg.x1), hi = Math.max(seg.x0, seg.x1);
        const dx = mx < lo ? lo - mx : (mx > hi ? mx - hi : 0);
        d = Math.hypot(dx, my - seg.y0);
      } else {
        const lo = Math.min(seg.y0, seg.y1), hi = Math.max(seg.y0, seg.y1);
        const dy = my < lo ? lo - my : (my > hi ? my - hi : 0);
        d = Math.hypot(mx - seg.x0, dy);
      }
      if (d <= tol && d < bd) { bd = d; best = seg.o; }
    }
    return best;
  };
  // Hit-test ściany (planWalls / 4 ściany pokoju) z promieniem w pikselach ekranu.
  const hitWall = (mx, my) => {
    const v = view(canvas);
    const wx = (mx - v.ox) / v.s - v.w / 2;
    const wz = (my - v.oy) / v.s - v.d / 2;
    return hitWallAt(wx, wz, { walls: store.planWalls, room: store.room, wallT: render.WALL_T, scale: v.s, marginPx: WALL_HIT_MARGIN_PX });
  };
  const startOpeningDrag = (e, op) => {
    const v = view(canvas);
    const p = rawWorld(e);
    const horizontal = openingGeom.isHorizontalWall(op.wall);
    const along = horizontal ? p[0] + v.w / 2 : p[1] + v.d / 2;
    const c0 = openingGeom.openingCenterMm(op, store.room);
    selectPlanOpening(op.id);
    drag = { o: op, horizontal, grab: along - c0, pushed: false, moved: false };
  };
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const [mx, my] = toCanvas(e);
    const v = view(canvas);
    const wx = (mx - v.ox) / v.s - v.w / 2;
    const wz = (my - v.oy) / v.s - v.d / 2;
    const factor = e.deltaY > 0 ? 1 / 1.12 : 1.12;
    planZoom = Math.max(PLAN_WHEEL_MIN, Math.min(PLAN_WHEEL_MAX, planZoom * factor));
    planPanned = true;
    const v2 = view(canvas);
    planCenter.x = wx - (mx - canvas.width / 2) / v2.s;
    planCenter.z = wz - (my - canvas.height / 2) / v2.s;
    planCanvases.forEach((cv) => drawPlan(cv));
  }, { passive: false });
  // Snap do ścian w stylu CAD: końce istniejących ścian, siatka, kąty 45° (Shift wymusza)
  const snapWallPoint = (e) => {
    const p = toWorld(e);
    if (!wallDraft || !wallDraft.pts.length) return p;
    const last = wallDraft.pts[wallDraft.pts.length - 1];
    const v = view(canvas);
    const tol = 15 / v.s;
    let isEnd = false;
    (store.planWalls || []).forEach((w) => {
      if (w.lintel) return;
      if (Math.hypot(w.x1 - p[0], w.z1 - p[1]) <= tol || Math.hypot(w.x2 - p[0], w.z2 - p[1]) <= tol) isEnd = true;
    });
    if (isEnd) return p;
    let dx = p[0] - last[0], dz = p[1] - last[1];
    const len = Math.hypot(dx, dz);
    if (len < 5) return p;
    let ang = Math.atan2(dz, dx);
    const step = Math.PI / 4;
    const near = Math.round(ang / step) * step;
    let diff = Math.abs(ang - near);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (e.shiftKey || diff <= (7 * Math.PI / 180)) ang = near;
    return [Math.round(last[0] + Math.cos(ang) * len), Math.round(last[1] + Math.sin(ang) * len)];
  };
  // S687: wstawianie otworu z menu + Dodaj (drzwi/okno/okno dachowe) — klik na ścianie (lub w planie dla dachowego).
  const placeOpeningAt = (e) => {
    const v = view(canvas);
    const p = rawWorld(e);
    const room = store.room || {};
    const w = Math.max(600, Number(room.width) || 3000), d = Math.max(600, Number(room.depth) || 4000);
    const kind = planOpeningKind;
    store.pushUndo(i18n.t('opening.undoAdd'));
    let op = null;
    if (kind === 'roof') {
      const pos = Math.max(0.1, Math.min(0.9, 0.5 + p[0] / w));
      op = store.addOpening('roof', 'roof', Math.round(pos * 1000) / 1000);
    } else {
      const wv = hitWallAt(p[0], p[1], { walls: store.planWalls, room: store.room, wallT: render.WALL_T, scale: v.s, marginPx: 26 });
      let side = (wv && wv.kind === 'roomWall') ? wv.side : null;
      if (!side) {
        const cands = [['back', Math.abs(p[1] + d / 2)], ['front', Math.abs(p[1] - d / 2)], ['left', Math.abs(p[0] + w / 2)], ['right', Math.abs(p[0] - w / 2)]];
        cands.sort((a, b2) => a[1] - b2[1]);
        side = cands[0][0];
      }
      const L = (side === 'back' || side === 'front') ? w : d;
      const along = (side === 'back' || side === 'front') ? p[0] + w / 2 : p[1] + d / 2;
      const margin = Math.min(0.45, (kind === 'door' ? 500 : 400) / Math.max(1, L));
      const pos = Math.max(margin, Math.min(1 - margin, along / Math.max(1, L)));
      if (kind === 'window') op = store.addOpening('window', side, Math.round(pos * 10000) / 10000, 0, { winType: windowTypes.DEFAULT_WINDOW_TYPE });
      else op = store.addOpening('door', side, Math.round(pos * 10000) / 10000);
    }
    if (!op) return;
    setPlanTool('select');
    selectPlanOpening(op.id);
    if (onChange) onChange();
    redrawAll();
  };
  const handleDown = (e) => {
    activeCanvas = canvas;
    if (bgCalib && e.button === 0) {
      const p = rawWorld(e);
      bgCalib.pts.push(p);
      if (bgCalib.pts.length >= 2) {
        const p1 = bgCalib.pts[0], p2 = bgCalib.pts[1];
        const bg = store.planBg;
        const distW = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
        const target = Number(bgCalibMm ? bgCalibMm() : 0) || 0;
        if (bg && distW > 0 && target > 0) {
          const oldScale = Number(bg.scale) || 1;
          const distPx = distW / oldScale;
          if (distPx > 0) {
            const newScale = target / distPx;
            const k = newScale / oldScale;
            const cx = Number(bg.cx) || 0, cz = Number(bg.cz) || 0;
            store.patchPlanBg({ scale: Math.round(newScale * 10000) / 10000, cx: p1[0] + (cx - p1[0]) * k, cz: p1[1] + (cz - p1[1]) * k });
          }
        }
        bgCalib = null;
        if (bgChangeCb) bgChangeCb('calib');
      }
      redrawAll();
      return;
    }
    if (planTool === 'label' && e.button === 0) {
      const p = toWorld(e);
      const nm = window.prompt('Nazwa pomieszczenia:', '');
      if (nm && nm.trim()) {
        store.pushUndo(i18n.t('plan.undoLabel'));
        store.addPlanLabel({ x: p[0], z: p[1], name: nm.trim() });
        if (onChange) onChange();
        drawPlan(canvas);
      }
      return;
    }
    if (e.button === 1) {
      const v0 = view(canvas);
      planPanned = true;
      planCenter.x = v0.cx; planCenter.z = v0.cz;
      pan = { x: e.clientX, y: e.clientY, cx: planCenter.x, cz: planCenter.z, moved: false };
      if (e.preventDefault) e.preventDefault();
      return;
    }
    if (planTool === 'opening' && e.button === 0) {
      placeOpeningAt(e);
      if (e.preventDefault) e.preventDefault();
      return;
    }
    if (planTool === 'wall') {
      if (e.button !== 0) return;
      installWallKeys();
      const p = snapWallPoint(e);
      if (!wallDraft) {
        wallDraft = { pts: [p], cur: p, typed: '' };
        redrawAll();
        return;
      }
      const last = wallDraft.pts[wallDraft.pts.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 10) { redrawAll(); return; }
      let closing = false;
      if (wallDraft.pts.length >= 2) {
        const first = wallDraft.pts[0];
        const tol = 15 / view(canvas).s;
        if (Math.hypot(p[0] - first[0], p[1] - first[1]) <= tol) { p[0] = first[0]; p[1] = first[1]; closing = true; }
      }
      store.pushUndo(i18n.t('plan.undoWall'));
      store.addPlanWall({ x1: last[0], z1: last[1], x2: p[0], z2: p[1], t: wallThick, h: 0 });
      if (closing) {
        wallDraft = null;
      } else {
        wallDraft.pts.push(p);
        wallDraft.cur = p;
        wallDraft.typed = '';
      }
      if (onChange) onChange();
      redrawAll();
      return;
    }
    if (e.button === 0 && planTool === 'select') {
      const [mx, my] = toCanvas(e);
      const dimHit = hitDimAt(canvas, mx, my); // S685: klik w cyfrę wymiaru pomieszczenia
      if (dimHit) {
        if (planDimEditCb) planDimEditCb({ axis: dimHit.axis, value: dimHit.value, canvas, clientX: e.clientX, clientY: e.clientY });
        if (e.preventDefault) e.preventDefault();
        return;
      }
      const op = hit(mx, my);
      if (op) {
        startOpeningDrag(e, op);
        if (e.preventDefault) e.preventDefault();
        return;
      }
      // Uchwyt końca zaznaczonej ściany działowej (przeciąganie = zmiana długości/kąta).
      const curSel = getSelectedWall();
      if (curSel && curSel.kind === 'planWall') {
        const v = view(canvas);
        const p = rawWorld(e);
        const hIdx = hitWallHandle(p[0], p[1], curSel.wall, { scale: v.s, radiusPx: WALL_HANDLE_RADIUS_PX });
        if (hIdx != null) {
          wallDrag = { wall: curSel.wall, end: hIdx, pushed: false, moved: false };
          if (e.preventDefault) e.preventDefault();
          return;
        }
      }
      const wh = hitWall(mx, my);
      if (wh) {
        selectPlanWall(wh);
        if (e.preventDefault) e.preventDefault();
        return;
      }
      if (selectedOpeningId) selectPlanOpening(null);
      if (selectedWall) clearPlanWallSelection();
      const bg = store.planBg;
      if (bg && bg.image && bg.visible !== false) {
        const p = rawWorld(e);
        bgDrag = { sx: p[0], sz: p[1], cx: Number(bg.cx) || 0, cz: Number(bg.cz) || 0, moved: false };
        if (e.preventDefault) e.preventDefault();
      }
    }
  };
  const handleMove = (e) => {
    if (pan) {
      if (Math.abs(e.clientX - pan.x) > 3 || Math.abs(e.clientY - pan.y) > 3) pan.moved = true;
      const rect = canvas.getBoundingClientRect();
      const v = view(canvas);
      planCenter.x = pan.cx - (e.clientX - pan.x) * (canvas.width / rect.width) / v.s;
      planCenter.z = pan.cz - (e.clientY - pan.y) * (canvas.height / rect.height) / v.s;
      planCanvases.forEach((cv) => drawPlan(cv));
      return;
    }
    if (wallDrag) {
      if (!wallDrag.wall || (store.planWalls || []).indexOf(wallDrag.wall) < 0) { wallDrag = null; return; }
      const [mx, my] = toCanvas(e);
      const v = view(canvas);
      const wx = (mx - v.ox) / v.s - v.w / 2;
      const wz = (my - v.oy) / v.s - v.d / 2;
      const p = snapWorld(wx, wz, wallDrag.wall);
      const w = wallDrag.wall;
      const curX = wallDrag.end === 0 ? Number(w.x1) || 0 : Number(w.x2) || 0;
      const curZ = wallDrag.end === 0 ? Number(w.z1) || 0 : Number(w.z2) || 0;
      const otherX = wallDrag.end === 0 ? Number(w.x2) || 0 : Number(w.x1) || 0;
      const otherZ = wallDrag.end === 0 ? Number(w.z2) || 0 : Number(w.z1) || 0;
      if (Math.hypot(p[0] - otherX, p[1] - otherZ) < 50) return;
      if (Math.hypot(p[0] - curX, p[1] - curZ) > 0.01) {
        if (!wallDrag.pushed) { store.pushUndo(i18n.t('plan.wall.undoMove')); wallDrag.pushed = true; }
        store.updatePlanWall(w, wallDrag.end === 0 ? { x1: p[0], z1: p[1] } : { x2: p[0], z2: p[1] });
        wallDrag.moved = true;
        redrawAll();
        if (onChange) onChange();
      }
      return;
    }
    if (bgDrag) {
      const [mx, my] = toCanvas(e);
      const v = view(canvas);
      const wx = (mx - v.ox) / v.s - v.w / 2;
      const wz = (my - v.oy) / v.s - v.d / 2;
      const dx = wx - bgDrag.sx, dz = wz - bgDrag.sz;
      if (Math.abs(dx) > 0.01 || Math.abs(dz) > 0.01) bgDrag.moved = true;
      store.patchPlanBg({ cx: bgDrag.cx + dx, cz: bgDrag.cz + dz });
      redrawAll();
      if (bgChangeCb) bgChangeCb('move');
      return;
    }
    if (drag) {
      if (!drag.o) { drag = null; return; }
      const [mx, my] = toCanvas(e);
      const v = view(canvas);
      // odległość kursora od początku ściany w mm (wzdłuż ściany)
      const along = drag.horizontal ? (mx - v.ox) / v.s : (my - v.oy) / v.s;
      const want = along - drag.grab;
      const res = openingGeom.resolveOpeningCenter(drag.o, want, store.room, store.openings, {
        drag: true, snap: !e.altKey, step: openingGeom.OPENING_POS_SNAP_MM
      });
      if (!res.ok) return;
      const cur = openingGeom.openingCenterMm(drag.o, store.room);
      if (Math.abs(res.center - cur) > 0.01) {
        if (!drag.pushed) { store.pushUndo(i18n.t('opening.undoMove')); drag.pushed = true; }
        store.updateOpening(drag.o.id, { pos: res.pos });
        drag.moved = true;
        redrawAll();
        if (onChange) onChange();
      }
      return;
    }
    if (planTool === 'wall' && wallDraft) {
      wallDraft.cur = snapWallPoint(e);
      redrawAll();
    }
  };
  const handleUp = (e) => {
    if (e && e.button === 1) pan = null;
    drag = null;
    bgDrag = null;
    wallDrag = null;
  };
  canvas.addEventListener('mousedown', handleDown);
  canvas.addEventListener('mousemove', (e) => {
    if (planTool === 'wall' && wallDraft) {
      wallDraft.cur = snapWallPoint(e);
      redrawAll();
      return;
    }
    // S147: hover — kursor i delikatne podświetlenie ściany pod kursorem w trybie Zaznacz.
    if (planTool === 'opening') { if (canvas.style) canvas.style.cursor = 'crosshair'; return; } // S687
    if (planTool !== 'select' || pan || drag || bgDrag || wallDrag) return;
    const [mx, my] = toCanvas(e);
    let cursor = '';
    let nextHover = null;
    if (hit(mx, my)) {
      cursor = 'pointer';
    } else {
      const curSel = getSelectedWall();
      if (curSel && curSel.kind === 'planWall') {
        const v = view(canvas);
        const p = rawWorld(e);
        if (hitWallHandle(p[0], p[1], curSel.wall, { scale: v.s, radiusPx: WALL_HANDLE_RADIUS_PX }) != null) cursor = 'move';
      }
      const wh = hitWall(mx, my);
      if (wh) {
        nextHover = wh;
        if (!cursor) cursor = 'pointer';
      }
    }
    if (canvas.style) canvas.style.cursor = cursor;
    if (!sameWallSelection(nextHover, hoverWall)) {
      hoverWall = nextHover;
      redrawAll();
    }
  });
  canvas.addEventListener('mouseleave', () => {
    if (canvas.style) canvas.style.cursor = '';
    if (hoverWall) { hoverWall = null; redrawAll(); }
  });
  canvas.addEventListener('dblclick', () => {
    if (planTool === 'wall') { wallDraft = null; redrawAll(); }
    else if (planTool !== 'label') { resetPlanView(); }
  });
  canvas.addEventListener('contextmenu', (e) => {
    if (planTool === 'wall') { e.preventDefault(); wallDraft = null; redrawAll(); }
  });
  window.addEventListener('mousemove', handleMove);
  window.addEventListener('mouseup', handleUp);
  // S253: Dotyk — jeden palec na pustym płótnie (tryb Zaznacz) przesuwa plan,
  // jeden palec na otworze/ścianie zaznacza i przeciąga (jak mysz), dwa palce = pinch-zoom 0.3x-5x.
  const touchEvent = (e, end) => {
    const list = end ? (e.changedTouches || []) : (e.touches || []);
    const t = list[0] || (e.changedTouches && e.changedTouches[0]);
    if (!t) return null;
    const src = e;
    return {
      clientX: t.clientX, clientY: t.clientY, button: 0, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false,
      preventDefault() { if (src && src.cancelable) src.preventDefault(); }
    };
  };
  let pinch = null;
  let touchMode = null; // null | 'gesture' (otwór/ściana/narzędzie) | 'pan'
  let suppressTouchUntilEnd = false;
  const clientToCanvas = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    return [(clientX - rect.left) * (canvas.width / rect.width), (clientY - rect.top) * (canvas.height / rect.height)];
  };
  const twoTouchCenter = (e) => {
    const list = e.touches || [];
    if (list.length < 2) return null;
    const [x1, y1] = clientToCanvas(list[0].clientX, list[0].clientY);
    const [x2, y2] = clientToCanvas(list[1].clientX, list[1].clientY);
    return { midX: (x1 + x2) / 2, midY: (y1 + y2) / 2, dist: Math.hypot(x2 - x1, y2 - y1) || 1 };
  };
  const beginPinch = (e) => {
    const c = twoTouchCenter(e);
    if (!c) return;
    drag = null;
    bgDrag = null;
    wallDrag = null;
    pan = null;
    touchMode = null;
    const v = view(canvas);
    pinch = {
      d0: c.dist,
      zoom0: planZoom,
      wx: (c.midX - v.ox) / v.s - v.w / 2,
      wz: (c.midY - v.oy) / v.s - v.d / 2
    };
  };
  canvas.addEventListener('touchstart', (e) => {
    activeCanvas = canvas;
    const touches = e.touches || [];
    if (touches.length >= 2) {
      if (!pinch) beginPinch(e);
      if (e.cancelable) e.preventDefault();
      return;
    }
    if (touches.length !== 1) return;
    if (pinch || suppressTouchUntilEnd) return;
    const tt = touches[0];
    const [mx, my] = clientToCanvas(tt.clientX, tt.clientY);
    let startPan = false;
    if (planTool === 'select' && !bgCalib) {
      startPan = !hit(mx, my);
      if (startPan && hitDimAt(canvas, mx, my)) startPan = false; // S685: tap w cyfrę wymiaru edytuje zamiast przesuwać plan
      if (startPan) {
        const curSel = getSelectedWall();
        if (curSel && curSel.kind === 'planWall') {
          const v = view(canvas);
          const wx = (mx - v.ox) / v.s - v.w / 2;
          const wz = (my - v.oy) / v.s - v.d / 2;
          if (hitWallHandle(wx, wz, curSel.wall, { scale: v.s, radiusPx: WALL_HANDLE_RADIUS_PX }) != null) startPan = false;
        }
        if (startPan && hitWall(mx, my)) startPan = false;
      }
    }
    if (startPan) {
      const v0 = view(canvas);
      planPanned = true;
      planCenter.x = v0.cx;
      planCenter.z = v0.cz;
      pan = { x: tt.clientX, y: tt.clientY, cx: planCenter.x, cz: planCenter.z, moved: false };
      touchMode = 'pan';
      if (e.cancelable) e.preventDefault();
      return;
    }
    const t = touchEvent(e);
    if (!t) return;
    touchMode = 'gesture';
    handleDown(t);
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    const touches = e.touches || [];
    if (pinch && touches.length >= 2) {
      const c = twoTouchCenter(e);
      if (!c) return;
      const z = Math.max(PLAN_ZOOM_MIN, Math.min(PLAN_ZOOM_MAX, pinch.zoom0 * c.dist / pinch.d0));
      planZoom = z;
      const v2 = view(canvas, z);
      planPanned = true;
      planCenter.x = pinch.wx - (c.midX - canvas.width / 2) / v2.s;
      planCenter.z = pinch.wz - (c.midY - canvas.height / 2) / v2.s;
      planCanvases.forEach((cv) => drawPlan(cv));
      if (e.cancelable) e.preventDefault();
      return;
    }
    const tt = touches[0];
    if (!tt) return;
    if (touchMode === 'pan' && pan) {
      if (Math.abs(tt.clientX - pan.x) > 3 || Math.abs(tt.clientY - pan.y) > 3) pan.moved = true;
      handleMove({ clientX: tt.clientX, clientY: tt.clientY });
      if (e.cancelable) e.preventDefault();
      return;
    }
    if (touchMode === 'gesture') {
      const t = touchEvent(e);
      if (!t) return;
      handleMove(t);
      if (drag || bgDrag || pan || wallDrag || wallDraft) { if (e.cancelable) e.preventDefault(); }
    }
  }, { passive: false });
  const endTouch = (e) => {
    const touches = e.touches || [];
    if (pinch) {
      if (touches.length < 2) {
        pinch = null;
        suppressTouchUntilEnd = touches.length > 0;
      }
      if (touches.length === 0) suppressTouchUntilEnd = false;
      if (e.cancelable) e.preventDefault();
      return;
    }
    if (touchMode === 'pan') {
      const wasPan = pan;
      pan = null;
      touchMode = null;
      if (wasPan && !wasPan.moved) {
        if (selectedOpeningId) selectPlanOpening(null);
        if (selectedWall) clearPlanWallSelection();
        redrawAll();
      }
      if (touches.length === 0) suppressTouchUntilEnd = false;
      return;
    }
    if (touchMode === 'gesture') {
      const t = touchEvent(e, true);
      if (t) handleUp(t);
      touchMode = null;
    }
    if (touches.length === 0) suppressTouchUntilEnd = false;
  };
  canvas.addEventListener('touchend', endTouch, { passive: false });
  canvas.addEventListener('touchcancel', endTouch, { passive: false });
}
