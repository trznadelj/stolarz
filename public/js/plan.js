import * as store from './store.js';

let planTool = 'select';
let wallDraft = null;
const planCanvases = [];

export function setPlanTool(t) {
  planTool = (t === 'wall' || t === 'label') ? t : 'select';
  wallDraft = null;
  planCanvases.forEach((cv) => drawPlan(cv));
}
export function getPlanTool() { return planTool; }
export function cancelWallDraft() { wallDraft = null; planCanvases.forEach((cv) => drawPlan(cv)); }

function openingLen(o) {
  if (o.type === 'garage') return 2600;
  if (o.type === 'window') return 1200;
  return 900;
}
function openingColor(o) {
  return o.type === 'window' ? '#7db9d8' : '#8a6a48';
}

let planZoom = 1;
let planCenter = { x: 0, z: 0 };
let planPanned = false;

export function resetPlanView() { planZoom = 1; planPanned = false; planCanvases.forEach((cv) => drawPlan(cv)); }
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

export function drawPlan(canvas) {
  const ctx = canvas.getContext('2d');
  const v = view(canvas);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#f2efe8';
  ctx.fillRect(v.ox, v.oy, v.w * v.s, v.d * v.s);
  // siatka 1 m × 1 m
  drawGrid(ctx, v);
  // otwory
  for (const o of (store.openings || [])) {
    if (o.type === 'roof') continue;
    const seg = openingSeg(v, o);
    ctx.strokeStyle = openingColor(o);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(seg.x0, seg.y0);
    ctx.lineTo(seg.x1, seg.y1);
    ctx.stroke();
  }
  // ściany pomieszczenia (prostokąt)
  ctx.strokeStyle = '#55606e';
  ctx.lineWidth = 4;
  ctx.strokeRect(v.ox, v.oy, v.w * v.s, v.d * v.s);
  // ściany z planu (wielopokojowe mieszkanie)
  ctx.lineCap = 'round';
  (store.planWalls || []).forEach((w) => {
    const x1 = v.px(w.x1), y1 = v.pz(w.z1), x2 = v.px(w.x2), y2 = v.pz(w.z2);
    const th = Math.max(3, (w.t || 120) * v.s);
    ctx.strokeStyle = '#8b95a1';
    ctx.lineWidth = th;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  });
  // schody (klatka) — biegi z podestem, stopnie i strzałka „w górę”
  (store.planStairs || []).forEach((st) => {
    const xa = Math.min(st.x1, st.x2) + 40, xb = Math.max(st.x1, st.x2) - 40;
    const za = Math.min(st.z1, st.z2) + 40, zb = Math.max(st.z1, st.z2) - 40;
    const landing = Math.min(900, (zb - za) * 0.35);
    const mid = (xa + xb) / 2;
    const lw = 25 * v.s;
    ctx.strokeStyle = '#5f6d7e';
    ctx.lineWidth = Math.max(1, lw);
    ctx.strokeRect(v.px(xa), v.pz(za), (xb - xa) * v.s, (zb - za) * v.s);
    ctx.beginPath(); ctx.moveTo(v.px(xa), v.pz(za + landing)); ctx.lineTo(v.px(xb), v.pz(za + landing)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(v.px(mid), v.pz(za + landing)); ctx.lineTo(v.px(mid), v.pz(zb)); ctx.stroke();
    const step = 260;
    for (let z = za + landing + step; z < zb - 20; z += step) {
      ctx.beginPath(); ctx.moveTo(v.px(xa + 15), v.pz(z)); ctx.lineTo(v.px(mid - 20), v.pz(z)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(v.px(mid + 20), v.pz(z)); ctx.lineTo(v.px(xb - 15), v.pz(z)); ctx.stroke();
    }
    const ax = v.px((xa + mid) / 2), ay0 = v.pz(zb - 120), ay1 = v.pz(za + landing + 110);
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
  // drzwi (elementy typu door) — skrzydła na rzucie
  (store.state.elements || []).forEach((el) => {
    if (el.type !== 'door') return;
    const w = el.width || 800;
    const ry = (el.transform && el.transform.ry) || 0;
    const dx = Math.cos(ry) * w / 2, dz = -Math.sin(ry) * w / 2;
    const cx = el.transform.x || 0, cz = el.transform.z || 0;
    ctx.strokeStyle = '#b07d2b';
    ctx.lineWidth = Math.max(2, 45 * v.s);
    ctx.beginPath();
    ctx.moveTo(v.px(cx - dx), v.pz(cz - dz));
    ctx.lineTo(v.px(cx + dx), v.pz(cz + dz));
    ctx.stroke();
  });
  // podgląd rysowanej ściany
  if (wallDraft && wallDraft.pts.length) {
    const pts = wallDraft.pts.slice();
    if (wallDraft.cur) pts.push(wallDraft.cur);
    ctx.strokeStyle = '#ffc107';
    ctx.lineWidth = Math.max(3, 120 * v.s);
    ctx.beginPath();
    ctx.moveTo(v.px(pts[0][0]), v.pz(pts[0][1]));
    for (let i = 1; i < pts.length; i++) ctx.lineTo(v.px(pts[i][0]), v.pz(pts[i][1]));
    ctx.stroke();
    ctx.fillStyle = '#ffc107';
    wallDraft.pts.forEach((p) => {
      ctx.beginPath(); ctx.arc(v.px(p[0]), v.pz(p[1]), 4, 0, Math.PI * 2); ctx.fill();
    });
    if (wallDraft.cur) {
      ctx.beginPath(); ctx.arc(v.px(wallDraft.cur[0]), v.pz(wallDraft.cur[1]), 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  // wymiary
  drawDimensions(ctx, v);
}

export function initPlan(canvas, onChange) {
  if (planCanvases.indexOf(canvas) < 0) planCanvases.push(canvas);
  let drag = null;
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return [(e.clientX - rect.left) * (canvas.width / rect.width), (e.clientY - rect.top) * (canvas.height / rect.height)];
  };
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
  canvas.addEventListener('mousedown', (e) => {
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
      const p = toWorld(e);
      if (!wallDraft) wallDraft = { pts: [p], cur: p };
      else {
        const last = wallDraft.pts[wallDraft.pts.length - 1];
        if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 10) {
          store.addPlanWall({ x1: last[0], z1: last[1], x2: p[0], z2: p[1], t: 120, h: 0 });
          wallDraft.pts.push(p);
          if (onChange) onChange();
        }
      }
      wallDraft.cur = p;
      drawPlan(canvas);
      return;
    }
    const [mx, my] = toCanvas(e);
    drag = hit(mx, my);
  });
  canvas.addEventListener('mousemove', (e) => {
    if (planTool === 'wall' && wallDraft) {
      wallDraft.cur = toWorld(e);
      drawPlan(canvas);
    }
  });
  canvas.addEventListener('dblclick', () => {
    if (planTool === 'wall') { wallDraft = null; drawPlan(canvas); }
  });
  canvas.addEventListener('contextmenu', (e) => {
    if (planTool === 'wall') { e.preventDefault(); wallDraft = null; drawPlan(canvas); }
  });
  window.addEventListener('keydown', (e) => {
    if (planTool === 'wall' && e.key === 'Escape') { wallDraft = null; drawPlan(canvas); }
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
  window.addEventListener('mouseup', (e) => { if (e.button === 1) pan = null; drag = null; });
}
