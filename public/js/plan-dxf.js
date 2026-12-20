// Eksport rzutu 2D do DXF (R12-style: LINE / LWPOLYLINE / CIRCLE / TEXT), jednostki mm.
// Warstwy: WALLS, OPENINGS (drzwi/okna), FURNITURE, LABELS, DIMS, GRID.
import * as store from './store.js';
import { windowDims } from './window-types.js';

const DXF_LAYERS = [
  ['WALLS', 7], ['OPENINGS', 4], ['FURNITURE', 3], ['LABELS', 2], ['DIMS', 8], ['GRID', 9]
];

function fold(s) {
  return String(s == null ? '' : s)
    .replace(/ą/g, 'a').replace(/ć/g, 'c').replace(/ę/g, 'e').replace(/ł/g, 'l').replace(/ń/g, 'n').replace(/ó/g, 'o').replace(/ś/g, 's').replace(/ź/g, 'z').replace(/ż/g, 'z')
    .replace(/Ą/g, 'A').replace(/Ć/g, 'C').replace(/Ę/g, 'E').replace(/Ł/g, 'L').replace(/Ń/g, 'N').replace(/Ó/g, 'O').replace(/Ś/g, 'S').replace(/Ź/g, 'Z').replace(/Ż/g, 'Z')
    .replace(/[\r\n]+/g, ' ');
}
function r2(v) { return Math.round((Number(v) || 0) * 100) / 100; }
function layerTable() {
  let s = '0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n' + DXF_LAYERS.length + '\n';
  for (const [name, color] of DXF_LAYERS) {
    s += '0\nLAYER\n2\n' + name + '\n70\n0\n62\n' + color + '\n6\nCONTINUOUS\n';
  }
  s += '0\nENDTAB\n0\nENDSEC\n';
  return s;
}
function dxfLine(layer, x1, y1, x2, y2) {
  return '0\nLINE\n8\n' + layer + '\n10\n' + r2(x1) + '\n20\n' + r2(y1) + '\n11\n' + r2(x2) + '\n21\n' + r2(y2) + '\n';
}
function dxfPoly(layer, pts, closed) {
  let s = '0\nLWPOLYLINE\n8\n' + layer + '\n90\n' + pts.length + '\n70\n' + (closed ? 1 : 0) + '\n43\n0\n';
  pts.forEach((p) => { s += '10\n' + r2(p[0]) + '\n20\n' + r2(p[1]) + '\n'; });
  return s;
}
function dxfText(layer, x, y, h, str) {
  return '0\nTEXT\n8\n' + layer + '\n10\n' + r2(x) + '\n20\n' + r2(y) + '\n40\n' + r2(h) + '\n1\n' + fold(str) + '\n';
}
function openingLen(o) {
  if (o.w) return Number(o.w) || 900;
  if (o.type === 'garage') return 2600;
  if (o.type === 'window') return windowDims(o).w;
  return 900;
}
function openingRect(o, w, d) {
  const len = openingLen(o);
  const pos = Number(o.pos) || 0.5;
  if (o.wall === 'front' || o.wall === 'back') {
    const cx = (pos - 0.5) * w;
    const cz = o.wall === 'front' ? d / 2 : -d / 2;
    return { pts: [[cx - len / 2, cz - 60], [cx + len / 2, cz - 60], [cx + len / 2, cz + 60], [cx - len / 2, cz + 60]], cx, cz };
  }
  const cz = (pos - 0.5) * d;
  const cx = o.wall === 'left' ? -w / 2 : w / 2;
  return { pts: [[cx - 60, cz - len / 2], [cx + 60, cz - len / 2], [cx + 60, cz + len / 2], [cx - 60, cz + len / 2]], cx, cz };
}
function elementFootprint(el) {
  const t = el.transform || {};
  const w = Number(el.width) || 0;
  const h = Number(el.height) || 0;
  const th = Number(el.thickness || el.depth || 18) || 18;
  const rx = Number(t.rx) || 0, ry = Number(t.ry) || 0;
  const depthProj = Math.abs(Math.cos(rx)) * th + Math.abs(Math.sin(rx)) * h;
  if (!(w > 0) || !(depthProj > 0)) return null;
  const cx = Number(t.x) || 0, cz = Number(t.z) || 0;
  const c = Math.cos(ry), s = Math.sin(ry);
  return [[-w / 2, -depthProj / 2], [w / 2, -depthProj / 2], [w / 2, depthProj / 2], [-w / 2, depthProj / 2]].map(([u, v]) => [cx + u * c + v * s, cz - u * s + v * c]);
}
export function planDXF() {
  const room = store.room || {};
  const w = Number(room.width) || 3000, d = Number(room.depth) || 4000;
  let out = '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n';
  out += layerTable();
  out += '0\nSECTION\n2\nENTITIES\n';
  // GRID — siatka 1 m × 1 m wewnątrz pomieszczenia
  for (let x = -w / 2 + 1000; x < w / 2 - 1; x += 1000) out += dxfLine('GRID', x, -d / 2, x, d / 2);
  for (let z = -d / 2 + 1000; z < d / 2 - 1; z += 1000) out += dxfLine('GRID', -w / 2, z, w / 2, z);
  // WALLS — obrys pomieszczenia + ściany działowe (dwie linie o grubości)
  out += dxfPoly('WALLS', [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], true);
  (store.planWalls || []).forEach((pw) => {
    if (pw.lintel) return;
    const x1 = Number(pw.x1) || 0, z1 = Number(pw.z1) || 0, x2 = Number(pw.x2) || 0, z2 = Number(pw.z2) || 0;
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 1) return;
    const th = Number(pw.t) || 120;
    const nx = -(z2 - z1) / len, nz = (x2 - x1) / len;
    out += dxfLine('WALLS', x1 + nx * th / 2, z1 + nz * th / 2, x2 + nx * th / 2, z2 + nz * th / 2);
    out += dxfLine('WALLS', x1 - nx * th / 2, z1 - nz * th / 2, x2 - nx * th / 2, z2 - nz * th / 2);
  });
  // Schody — obrys
  (store.planStairs || []).forEach((st) => {
    const xa = Math.min(st.x1, st.x2), xb = Math.max(st.x1, st.x2), za = Math.min(st.z1, st.z2), zb = Math.max(st.z1, st.z2);
    out += dxfPoly('WALLS', [[xa, za], [xb, za], [xb, zb], [xa, zb]], true);
  });
  // OPENINGS — drzwi/okna/bramy na ścianach pomieszczenia
  (store.openings || []).forEach((o) => {
    if (!o || o.type === 'roof') return;
    const rect = openingRect(o, w, d);
    out += dxfPoly('OPENINGS', rect.pts, true);
    const nm = o.type === 'window' ? 'WINDOW' : (o.type === 'garage' ? 'GARAGE' : 'DOOR');
    out += dxfText('LABELS', rect.cx, rect.cz, 80, nm);
  });
  // FURNITURE — rzuty poziome mebli (grup) z elementów
  const els = (store.state && store.state.elements) || [];
  els.forEach((el) => {
    if (!el.groupId || el.light) return;
    if (['panel', 'door', 'drawer', 'frame'].indexOf(el.type) < 0) return;
    const fp = elementFootprint(el);
    if (fp) out += dxfPoly('FURNITURE', fp, true);
  });
  // LABELS — nazwy pomieszczeń + nazwy mebli w środku grupy
  (store.planLabels || []).forEach((lb) => { if (lb && lb.name) out += dxfText('LABELS', Number(lb.x) || 0, Number(lb.z) || 0, 160, lb.name); });
  (store.state && store.state.groups ? store.state.groups : []).forEach((g) => {
    if (!g || !g.name) return;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    els.forEach((el) => {
      if (el.groupId !== g.id) return;
      const fp = elementFootprint(el);
      if (!fp) return;
      fp.forEach((p) => { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minZ = Math.min(minZ, p[1]); maxZ = Math.max(maxZ, p[1]); });
    });
    if (isFinite(minX)) out += dxfText('LABELS', (minX + maxX) / 2, (minZ + maxZ) / 2, 90, g.name);
  });
  // DIMS — wymiary pomieszczenia (szerokość/głębokość) + długości ścian działowych
  const dimY = -d / 2 - 350, dimX = -w / 2 - 350;
  out += dxfLine('DIMS', -w / 2, dimY, w / 2, dimY);
  out += dxfLine('DIMS', -w / 2, dimY - 80, -w / 2, dimY + 80);
  out += dxfLine('DIMS', w / 2, dimY - 80, w / 2, dimY + 80);
  out += dxfText('DIMS', 0, dimY + 40, 120, Math.round(w) + ' mm');
  out += dxfLine('DIMS', dimX, -d / 2, dimX, d / 2);
  out += dxfLine('DIMS', dimX - 80, -d / 2, dimX + 80, -d / 2);
  out += dxfLine('DIMS', dimX - 80, d / 2, dimX + 80, d / 2);
  out += dxfText('DIMS', dimX - 60, 0, 120, Math.round(d) + ' mm');
  (store.planWalls || []).forEach((pw) => {
    if (pw.lintel) return;
    const x1 = Number(pw.x1) || 0, z1 = Number(pw.z1) || 0, x2 = Number(pw.x2) || 0, z2 = Number(pw.z2) || 0;
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 150) return;
    let nx = -(z2 - z1) / len, nz = (x2 - x1) / len;
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    if (nx * mx + nz * mz < 0) { nx = -nx; nz = -nz; }
    const off = 200;
    out += dxfLine('DIMS', x1 + nx * off, z1 + nz * off, x2 + nx * off, z2 + nz * off);
    out += dxfText('DIMS', mx + nx * (off + 60), mz + nz * (off + 60), 90, Math.round(len) + ' mm');
  });
  // DIMS — dodatkowo łańcuch wymiarów otworów na każdej ścianie (od narożnika + szerokość)
  const dimChainDxf = (wall) => {
    const L = (wall === 'front' || wall === 'back') ? w : d;
    const ivs = [];
    (store.openings || []).forEach((o) => {
      if (!o || o.type === 'roof' || (o.wall || 'front') !== wall) return;
      const len = openingLen(o), c = ((Number(o.pos) || 0.5) - 0.5) * L;
      ivs.push([c - len / 2 + L / 2, c + len / 2 + L / 2]);
    });
    ivs.sort((a, b) => a[0] - b[0]);
    if (!ivs.length) return;
    let cur = 0; const segs = [];
    ivs.forEach(([a, b]) => { a = Math.max(0, a); b = Math.min(L, b); if (a > cur + 1) segs.push([cur, a]); if (b > a + 1) segs.push([a, b]); cur = Math.max(cur, b); });
    if (L > cur + 1) segs.push([cur, L]);
    const isH = wall === 'front' || wall === 'back';
    const offOut = 520;
    segs.forEach(([a, b]) => {
      const mid = (a + b) / 2, len = b - a;
      if (isH) {
        const z = wall === 'front' ? d / 2 + offOut : -d / 2 - offOut;
        out += dxfLine('DIMS', -w / 2 + a, z, -w / 2 + b, z);
        out += dxfLine('DIMS', -w / 2 + a, z - 70, -w / 2 + a, z + 70);
        out += dxfLine('DIMS', -w / 2 + b, z - 70, -w / 2 + b, z + 70);
        out += dxfText('DIMS', -w / 2 + mid, z + 50, 90, Math.round(len) + ' mm');
      } else {
        const x = wall === 'left' ? -w / 2 - offOut : w / 2 + offOut;
        out += dxfLine('DIMS', x, -d / 2 + a, x, -d / 2 + b);
        out += dxfLine('DIMS', x - 70, -d / 2 + a, x + 70, -d / 2 + a);
        out += dxfLine('DIMS', x - 70, -d / 2 + b, x + 70, -d / 2 + b);
        out += dxfText('DIMS', x + 50, -d / 2 + mid, 90, Math.round(len) + ' mm');
      }
    });
  };
  ['front', 'back', 'left', 'right'].forEach(dimChainDxf);
  out += '0\nENDSEC\n0\nEOF\n';
  return out;
}
