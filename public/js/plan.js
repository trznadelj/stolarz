import * as store from './store.js';

function openingLen(o) {
  if (o.type === 'garage') return 2600;
  if (o.type === 'window') return 1200;
  return 900;
}
function openingColor(o) {
  return o.type === 'window' ? '#7db9d8' : '#8a6a48';
}

function view(canvas) {
  const w = store.room.width || 3000, d = store.room.depth || 3000;
  const pad = 56;
  const s = Math.min((canvas.width - 2 * pad) / w, (canvas.height - 2 * pad) / d);
  const ox = (canvas.width - w * s) / 2;
  const oy = (canvas.height - d * s) / 2;
  return { w, d, s, ox, oy, px: (x) => ox + (x + w / 2) * s, pz: (z) => oy + (z + d / 2) * s };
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
  // ściany
  ctx.strokeStyle = '#55606e';
  ctx.lineWidth = 4;
  ctx.strokeRect(v.ox, v.oy, v.w * v.s, v.d * v.s);
  // wymiary
  drawDimensions(ctx, v);
}

export function initPlan(canvas, onChange) {
  let drag = null;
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
  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const my = (e.clientY - rect.top) * (canvas.height / rect.height);
    drag = hit(mx, my);
  });
  window.addEventListener('mousemove', (e) => {
    if (!drag) return;
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const my = (e.clientY - rect.top) * (canvas.height / rect.height);
    const v = view(canvas);
    let pos;
    if (drag.wall === 'front' || drag.wall === 'back') pos = ((mx - v.ox) / v.s - v.w / 2) / v.w + 0.5;
    else pos = ((my - v.oy) / v.s - v.d / 2) / v.d + 0.5;
    drag.pos = Math.max(0.02, Math.min(0.98, pos));
    drawPlan(canvas);
    if (onChange) onChange();
  });
  window.addEventListener('mouseup', () => { drag = null; });
}
