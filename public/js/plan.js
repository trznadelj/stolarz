import * as store from './store.js';
import * as render from './plan-render.js';

let planTool = 'select';
let wallDraft = null;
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
export function getPlanDims() { return planDims; }
export function setPlanGrid(v) { planGrid = !!v; redrawAll(); }
export function getPlanGrid() { return planGrid; }
export function setWallThickness(t) { wallThick = Math.max(60, Math.min(500, Number(t) || 120)); }
export function getWallThickness() { return wallThick; }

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

export function setPlanTool(t) {
  planTool = (t === 'wall' || t === 'label') ? t : 'select';
  wallDraft = null;
  planCanvases.forEach((cv) => drawPlan(cv));
}
export function getPlanTool() { return planTool; }
export function cancelWallDraft() { wallDraft = null; planCanvases.forEach((cv) => drawPlan(cv)); }

const openingLen = render.openingLen;

const PLAN_DEFAULT_ZOOM = 1; // start: cały arkusz z wymiarami po 4 stronach
let planZoom = PLAN_DEFAULT_ZOOM;
let planCenter = { x: 0, z: 0 };
let planPanned = false;

export function resetPlanView() { planZoom = PLAN_DEFAULT_ZOOM; planPanned = false; planCanvases.forEach((cv) => drawPlan(cv)); }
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
function view(canvas) {
  const b = planBounds();
  const m = render.PLAN_MARGIN;
  const minX = b.minX - m, maxX = b.maxX + m, minZ = b.minZ - m, maxZ = b.maxZ + m;
  const pad = 24;
  const bw = Math.max(1, maxX - minX), bd = Math.max(1, maxZ - minZ);
  const base = Math.min((canvas.width - 2 * pad) / bw, (canvas.height - 2 * pad) / bd);
  const s = base * planZoom;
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

export function drawPlan(canvas) {
  const ctx = canvas.getContext('2d');
  const v = view(canvas);
  const model = render.computePlanModel();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = render.PLAN.paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const bg = store.planBg;
  const prims = render.buildPlanPrimitives({
    model, dims: planDims, grid: planGrid,
    bg: bg || null, bgImg: getBgImage(bg), title: true
  });
  render.drawPlanPrimitives(ctx, prims, v.s, v.px(0), v.pz(0));
  // nakładki edycji (podgląd rysowanej ściany, kalibracja tła) w pikselach canvas
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawWallPreview(ctx, v);
  drawBgCalib(ctx, v);
}

// Eksport SVG (wektor) i PNG — z tego samego renderera co widok na ekranie.
export function exportSVGString() {
  const model = render.computePlanModel();
  return render.buildPlanSVG({ model, dims: planDims, grid: planGrid, bg: store.planBg || null, width: 1800 });
}

function svgDataURL(svg) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }

export async function exportPNGDataURL(targetW) {
  const svg = exportSVGString();
  const m = svg.match(/viewBox="0 0 ([\d.\-]+) ([\d.\-]+) ([\d.]+) ([\d.]+)"/);
  const vbW = m ? Math.abs(parseFloat(m[3])) : 1800;
  const vbH = m ? Math.abs(parseFloat(m[4])) : 1200;
  const Wd = targetW || 2200;
  const Hd = Math.max(200, Math.round(Wd * vbH / vbW));
  const img = new Image();
  await new Promise((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('svg load'));
    img.src = svgDataURL(svg);
  });
  const cv = document.createElement('canvas');
  cv.width = Wd; cv.height = Hd;
  const cx = cv.getContext('2d');
  cx.fillStyle = render.PLAN.paper; cx.fillRect(0, 0, Wd, Hd);
  cx.drawImage(img, 0, 0, Wd, Hd);
  return cv.toDataURL('image/png');
}

export { computePlanModel } from './plan-render.js';

export function initPlan(canvas, onChange) {
  if (planCanvases.indexOf(canvas) < 0) planCanvases.push(canvas);
  onChangeCb = onChange || onChangeCb;
  let drag = null;
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return [(e.clientX - rect.left) * (canvas.width / rect.width), (e.clientY - rect.top) * (canvas.height / rect.height)];
  };
  const rawWorld = (e) => {
    const [mx, my] = toCanvas(e);
    const v = view(canvas);
    return [(mx - v.ox) / v.s - v.w / 2, (my - v.oy) / v.s - v.d / 2];
  };
  let bgDrag = null;
  const toWorld = (e) => {
    const [mx, my] = toCanvas(e);
    const v = view(canvas);
    let x = (mx - v.ox) / v.s - v.w / 2;
    let z = (my - v.oy) / v.s - v.d / 2;
    const g = Math.max(10, store.gridSize || 0);
    x = Math.round(x / g) * g; z = Math.round(z / g) * g;
    const tol = 15 / v.s;
    (store.planWalls || []).forEach((w) => {
      if (Math.hypot(w.x1 - x, w.z1 - z) <= tol) { x = w.x1; z = w.z1; }
      else if (Math.hypot(w.x2 - x, w.z2 - z) <= tol) { x = w.x2; z = w.z2; }
    });
    return [x, z];
  };
  const hit = (mx, my) => {
    const v = view(canvas);
    const segs = (store.openings || []).filter((o) => o.type !== 'roof').map((o) => openingSeg(v, o));
    for (let i = segs.length - 1; i >= 0; i--) {
      const seg = segs[i];
      const dx = mx - (seg.x0 + seg.x1) / 2, dy = my - (seg.y0 + seg.y1) / 2;
      if (Math.abs(dx) < 30 && Math.abs(dy) < 30) return seg.o;
    }
    return null;
  };
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const [mx, my] = toCanvas(e);
    const v = view(canvas);
    const wx = (mx - v.ox) / v.s - v.w / 2;
    const wz = (my - v.oy) / v.s - v.d / 2;
    const factor = e.deltaY > 0 ? 1 / 1.12 : 1.12;
    planZoom = Math.max(0.25, Math.min(25, planZoom * factor));
    planPanned = true;
    const v2 = view(canvas);
    planCenter.x = wx - (mx - canvas.width / 2) / v2.s;
    planCenter.z = wz - (my - canvas.height / 2) / v2.s;
    planCanvases.forEach((cv) => drawPlan(cv));
  }, { passive: false });
  let pan = null;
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
  canvas.addEventListener('mousedown', (e) => {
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
      pan = { x: e.clientX, y: e.clientY, cx: planCenter.x, cz: planCenter.z };
      e.preventDefault();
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
      const bg = store.planBg;
      if (bg && bg.image && bg.visible !== false) {
        const [mx, my] = toCanvas(e);
        const op = hit(mx, my);
        if (op) { drag = op; return; }
        const p = rawWorld(e);
        bgDrag = { sx: p[0], sz: p[1], cx: Number(bg.cx) || 0, cz: Number(bg.cz) || 0, moved: false };
        e.preventDefault();
        return;
      }
    }
    const [mx, my] = toCanvas(e);
    drag = hit(mx, my);
  });
  canvas.addEventListener('mousemove', (e) => {
    if (planTool === 'wall' && wallDraft) {
      wallDraft.cur = snapWallPoint(e);
      redrawAll();
    }
  });
  canvas.addEventListener('dblclick', () => {
    if (planTool === 'wall') { wallDraft = null; redrawAll(); }
  });
  canvas.addEventListener('contextmenu', (e) => {
    if (planTool === 'wall') { e.preventDefault(); wallDraft = null; redrawAll(); }
  });
  window.addEventListener('mousemove', (e) => {
    if (pan) {
      const rect = canvas.getBoundingClientRect();
      const v = view(canvas);
      planCenter.x = pan.cx - (e.clientX - pan.x) * (canvas.width / rect.width) / v.s;
      planCenter.z = pan.cz - (e.clientY - pan.y) * (canvas.height / rect.height) / v.s;
      planCanvases.forEach((cv) => drawPlan(cv));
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
    if (!drag) return;
    const [mx, my] = toCanvas(e);
    const v = view(canvas);
    let pos;
    if (drag.wall === 'front' || drag.wall === 'back') pos = ((mx - v.ox) / v.s - v.w / 2) / v.w + 0.5;
    else pos = ((my - v.oy) / v.s - v.d / 2) / v.d + 0.5;
    drag.pos = Math.max(0.02, Math.min(0.98, pos));
    drawPlan(canvas);
    if (onChange) onChange();
  });
  window.addEventListener('mouseup', (e) => { if (e.button === 1) pan = null; drag = null; bgDrag = null; });
}
