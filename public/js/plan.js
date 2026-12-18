import * as store from './store.js';

let planTool = 'select';
let wallDraft = null;
const planCanvases = [];
let planDims = true;      // wymiary ścian na rzucie (CAD)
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

function openingLen(o) {
  if (o.w) return o.w;
  if (o.type === 'garage') return 2600;
  if (o.type === 'window') return 1200;
  return 900;
}
function openingColor(o) {
  return o.type === 'window' ? '#7db9d8' : '#8a6a48';
}

const PLAN_DEFAULT_ZOOM = 0.86; // start: rzut nieco dalej (z zapasem wokół pomieszczenia)
let planZoom = PLAN_DEFAULT_ZOOM;
let planCenter = { x: 0, z: 0 };
let planPanned = false;

export function resetPlanView() { planZoom = PLAN_DEFAULT_ZOOM; planPanned = false; planCanvases.forEach((cv) => drawPlan(cv)); }
function planBounds() {
  const w = store.room.width || 3000, d = store.room.depth || 3000;
  let minX = -w / 2, maxX = w / 2, minZ = -d / 2, maxZ = d / 2;
  (store.planWalls || []).forEach((pw) => {
    minX = Math.min(minX, pw.x1, pw.x2); maxX = Math.max(maxX, pw.x1, pw.x2);
    minZ = Math.min(minZ, pw.z1, pw.z2); maxZ = Math.max(maxZ, pw.z1, pw.z2);
  });
  (store.state && store.state.elements ? store.state.elements : []).forEach((el) => {
    if (el.type !== 'door') return;
    const t = el.transform || {}; const r = (el.width || 800) / 2;
    minX = Math.min(minX, (t.x || 0) - r); maxX = Math.max(maxX, (t.x || 0) + r);
    minZ = Math.min(minZ, (t.z || 0) - r); maxZ = Math.max(maxZ, (t.z || 0) + r);
  });
  return { w, d, minX, maxX, minZ, maxZ };
}
function view(canvas) {
  const b = planBounds();
  const pad = 56;
  const bw = Math.max(1, b.maxX - b.minX), bd = Math.max(1, b.maxZ - b.minZ);
  const base = Math.min((canvas.width - 2 * pad) / bw, (canvas.height - 2 * pad) / bd);
  const s = base * planZoom;
  const cxW = planPanned ? planCenter.x : (b.minX + b.maxX) / 2;
  const czW = planPanned ? planCenter.z : (b.minZ + b.maxZ) / 2;
  const px = (x) => canvas.width / 2 + (x - cxW) * s;
  const pz = (z) => canvas.height / 2 + (z - czW) * s;
  return { w: b.w, d: b.d, s, ox: px(-b.w / 2), oy: pz(-b.d / 2), cx: cxW, cz: czW, px, pz };
}

function fmt(v) { return Math.round(v) + ' mm'; }

// Siatka 1 m × 1 m (tło rzutu).
function drawGrid(ctx, v) {
  const step = 1000;
  ctx.strokeStyle = 'rgba(90,95,105,0.18)';
  ctx.lineWidth = 1;
  for (let x = -v.w / 2; x <= v.w / 2 + 0.5; x += step) {
    const px = v.px(x);
    ctx.beginPath();
    ctx.moveTo(px, v.oy);
    ctx.lineTo(px, v.oy + v.d * v.s);
    ctx.stroke();
  }
  for (let z = -v.d / 2; z <= v.d / 2 + 0.5; z += step) {
    const py = v.pz(z);
    ctx.beginPath();
    ctx.moveTo(v.ox, py);
    ctx.lineTo(v.ox + v.w * v.s, py);
    ctx.stroke();
  }
}

// Wymiary pomieszczenia (szerokość + głębokość) oraz odległości otworów od narożnika.
function drawDimensions(ctx, v) {
  ctx.font = '11px sans-serif';
  const dim = '#8a94a2';
  const label = '#d4d9e0';
  const tick = 4;

  // szerokość (na dole)
  const wy = v.oy + v.d * v.s + 16;
  ctx.strokeStyle = dim;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(v.ox, wy);
  ctx.lineTo(v.ox + v.w * v.s, wy);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(v.ox, wy - tick); ctx.lineTo(v.ox, wy + tick);
  ctx.moveTo(v.ox + v.w * v.s, wy - tick); ctx.lineTo(v.ox + v.w * v.s, wy + tick);
  ctx.stroke();
  ctx.fillStyle = label;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(fmt(v.w), v.ox + v.w * v.s / 2, wy - 6);

  // głębokość (po lewej, obrócona)
  const lx = v.ox - 16;
  ctx.beginPath();
  ctx.moveTo(lx, v.oy);
  ctx.lineTo(lx, v.oy + v.d * v.s);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(lx - tick, v.oy); ctx.lineTo(lx + tick, v.oy);
  ctx.moveTo(lx - tick, v.oy + v.d * v.s); ctx.lineTo(lx + tick, v.oy + v.d * v.s);
  ctx.stroke();
  ctx.save();
  ctx.translate(lx - 6, v.oy + v.d * v.s / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillText(fmt(v.d), 0, 0);
  ctx.restore();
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

// Wymiary ścian działowych na rzucie (jak w CAD): linia wymiarowa z odsunięciem, znaczniki końców, wartość w mm.
function drawWallDims(ctx, v) {
  if (!planDims) return;
  ctx.save();
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cx0 = v.px(0), cy0 = v.pz(0);
  (store.planWalls || []).forEach((w) => {
    if (w.lintel) return;
    const p1x = v.px(w.x1), p1y = v.pz(w.z1), p2x = v.px(w.x2), p2y = v.pz(w.z2);
    const len = Math.hypot(w.x2 - w.x1, w.z2 - w.z1);
    const lpx = Math.hypot(p2x - p1x, p2y - p1y);
    if (len < 150 || lpx < 16) return;
    let nx = -(p2y - p1y) / lpx, ny = (p2x - p1x) / lpx;
    const mx = (p1x + p2x) / 2, my = (p1y + p2y) / 2;
    if (nx * (mx - cx0) + ny * (my - cy0) < 0) { nx = -nx; ny = -ny; }
    const off = 16;
    const ax = p1x + nx * off, ay = p1y + ny * off, bx = p2x + nx * off, by = p2y + ny * off;
    ctx.strokeStyle = 'rgba(75,85,99,0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
    ctx.moveTo(p1x + nx * (off - 4), p1y + ny * (off - 4)); ctx.lineTo(p1x + nx * (off + 4), p1y + ny * (off + 4));
    ctx.moveTo(p2x + nx * (off - 4), p2y + ny * (off - 4)); ctx.lineTo(p2x + nx * (off + 4), p2y + ny * (off + 4));
    ctx.stroke();
    const label = Math.round(len).toString();
    const tw = ctx.measureText(label).width + 8;
    const tx = (ax + bx) / 2, ty = (ay + by) / 2;
    ctx.fillStyle = 'rgba(242,239,232,0.94)';
    ctx.fillRect(tx - tw / 2, ty - 7, tw, 14);
    ctx.fillStyle = '#4b5563';
    ctx.fillText(label, tx, ty + 0.5);
  });
  ctx.restore();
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

function drawPlanBackground(ctx, v) {
  const bg = store.planBg;
  if (!bg || !bg.image || bg.visible === false) return;
  const img = getBgImage(bg);
  if (!img) return;
  const sc = Number(bg.scale) || 1;
  const wpx = (Number(bg.w) || img.naturalWidth) * sc * v.s;
  const hpx = (Number(bg.h) || img.naturalHeight) * sc * v.s;
  if (!(wpx > 0) || !(hpx > 0)) return;
  const cx = v.px(Number(bg.cx) || 0), cy = v.pz(Number(bg.cz) || 0);
  ctx.save();
  ctx.globalAlpha = bg.opacity != null ? Math.max(0, Math.min(1, Number(bg.opacity))) : 0.6;
  ctx.translate(cx, cy);
  ctx.rotate((Number(bg.rot) || 0) * Math.PI / 180);
  ctx.drawImage(img, -wpx / 2, -hpx / 2, wpx, hpx);
  ctx.restore();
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
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#f2efe8';
  ctx.fillRect(v.ox, v.oy, v.w * v.s, v.d * v.s);
  // tło rysunku (import JPG/PNG/SVG) pod siatką i ścianami
  drawPlanBackground(ctx, v);
  // siatka 1 m × 1 m
  drawGrid(ctx, v);
  // ściany pomieszczenia (prostokąt)
  ctx.strokeStyle = '#55606e';
  ctx.lineWidth = 4;
  ctx.strokeRect(v.ox, v.oy, v.w * v.s, v.d * v.s);
  // ściany z planu (wielopokojowe mieszkanie)
  ctx.lineCap = 'round';
  (store.planWalls || []).forEach((w) => {
    if (w.lintel) return; // nadproże nad drzwiami — tylko 3D, w rzucie drzwi bez linii ściany
    const x1 = v.px(w.x1), y1 = v.pz(w.z1), x2 = v.px(w.x2), y2 = v.pz(w.z2);
    const th = Math.max(3, (w.t || 120) * v.s);
    ctx.strokeStyle = '#8b95a1';
    ctx.lineWidth = th;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  });
  // otwory (okna/drzwi) — wyraźne pasy na ścianach
  ctx.save();
  (store.openings || []).forEach((o) => {
    if (o.type === 'roof') return;
    const seg = openingSeg(v, o);
    const isWin = o.type === 'window';
    const len = Math.hypot(seg.x1 - seg.x0, seg.y1 - seg.y0) || 1;
    const thick = Math.max(8, Math.min(16, 90 * v.s));
    ctx.lineCap = 'butt';
    ctx.strokeStyle = isWin ? '#1568a8' : '#8a4b12';
    ctx.lineWidth = thick;
    ctx.beginPath(); ctx.moveTo(seg.x0, seg.y0); ctx.lineTo(seg.x1, seg.y1); ctx.stroke();
    if (isWin) {
      ctx.strokeStyle = '#bfe4ff'; ctx.lineWidth = Math.max(2, thick * 0.42);
      ctx.beginPath(); ctx.moveTo(seg.x0, seg.y0); ctx.lineTo(seg.x1, seg.y1); ctx.stroke();
      ctx.strokeStyle = '#0f4f80'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(seg.x0, seg.y0); ctx.lineTo(seg.x1, seg.y1); ctx.stroke();
    } else {
      const ux = (seg.x1 - seg.x0) / len, uy = (seg.y1 - seg.y0) / len;
      ctx.strokeStyle = '#5c2f08'; ctx.lineWidth = Math.max(2, thick * 0.28);
      ctx.beginPath();
      ctx.moveTo(seg.x1 - ux * thick * 0.6, seg.y1 - uy * thick * 0.6);
      ctx.lineTo(seg.x1 - ux * thick * 0.6 - uy * thick * 0.9, seg.y1 - uy * thick * 0.6 + ux * thick * 0.9);
      ctx.stroke();
    }
  });
  ctx.restore();
  // schody (klatka) — niesymetryczne: wąski krótki bieg od strony pokoju, długi bieg po prawej
  (store.planStairs || []).forEach((st) => {
    const xa = Math.min(st.x1, st.x2) + 40, xb = Math.max(st.x1, st.x2) - 40;
    const za = Math.min(st.z1, st.z2) + 40, zb = Math.max(st.z1, st.z2) - 40;
    const landing = Math.min(900, (zb - za) * 0.32);
    const mid = xa + (xb - xa) * 0.38; // wąski bieg od strony pokoju
    const step = 260;
    const leftZones = 3;
    const leftEnd = za + landing + step * leftZones;
    const lw = 25 * v.s;
    ctx.strokeStyle = '#5f6d7e';
    ctx.lineWidth = Math.max(1, lw);
    ctx.strokeRect(v.px(xa), v.pz(za), (xb - xa) * v.s, (zb - za) * v.s);
    // podest na górze
    ctx.beginPath(); ctx.moveTo(v.px(xa), v.pz(za + landing)); ctx.lineTo(v.px(xb), v.pz(za + landing)); ctx.stroke();
    // krótki bieg od strony pokoju: tylko górna część + 3 stopnie
    ctx.beginPath(); ctx.moveTo(v.px(mid), v.pz(za + landing)); ctx.lineTo(v.px(mid), v.pz(leftEnd)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(v.px(xa), v.pz(leftEnd)); ctx.lineTo(v.px(mid), v.pz(leftEnd)); ctx.stroke();
    for (let i = 1; i <= leftZones; i++) {
      const z = za + landing + step * i;
      ctx.beginPath(); ctx.moveTo(v.px(xa + 15), v.pz(z)); ctx.lineTo(v.px(mid - 20), v.pz(z)); ctx.stroke();
    }
    // długi bieg po prawej — pełna głębokość
    for (let z = za + landing + step; z < zb - 20; z += step) {
      ctx.beginPath(); ctx.moveTo(v.px(mid + 20), v.pz(z)); ctx.lineTo(v.px(xb - 15), v.pz(z)); ctx.stroke();
    }
    // strzałka „w górę” na prawym biegu
    const ax = v.px((mid + xb) / 2), ay0 = v.pz(zb - 120), ay1 = v.pz(za + landing + 110);
    ctx.beginPath(); ctx.moveTo(ax, ay0); ctx.lineTo(ax, ay1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ax - 7, ay1 + 12); ctx.lineTo(ax, ay1); ctx.lineTo(ax + 7, ay1 + 12); ctx.stroke();
  });
  // nazwy pomieszczeń
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  (store.planLabels || []).forEach((lb) => {
    const fs = Math.max(11, Math.min(22, 190 * v.s));
    ctx.font = '700 ' + fs.toFixed(0) + 'px system-ui, sans-serif';
    ctx.fillStyle = '#3b4252';
    ctx.fillText(lb.name, v.px(lb.x), v.pz(lb.z));
  });
  // podgląd rysowanej ściany (CAD: pas, wymiar roboczy, kąt, wpisywana długość)
  drawWallPreview(ctx, v);
  // wymiary ścian działowych
  drawWallDims(ctx, v);
  // wymiary pomieszczenia
  drawDimensions(ctx, v);
  // znaczniki kalibracji skali tła
  drawBgCalib(ctx, v);
}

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
