// Rysunek techniczny 2D mebla w oknie szczegółów: trzy widoki ortho (przód, bok, góra)
// + linie wymiarowe (szerokość, wysokość, głębokość, grubość blatu) i wycięcia w blacie.
// Czysta funkcja generująca SVG (bez DOM/three) — testowalna w Node.
import { elementBox, drillingMarkers, elementLocalToWorld } from './furniture-detail-model.js';
import { isConnType } from './connectors.js';
import { HOLE_TYPE_COLORS } from './drilling.js';
import { t } from './i18n.js';
import { escXml } from './format.js';

const INK = '#1c1d20';
const DIMC = '#1f2937';
const FONT = 'Arial, Helvetica, sans-serif';

function f1(v) { return String(Math.round(v * 10) / 10); }
function e(s) { return escXml(s); }

// Macierz obrotu Euler 'XYZ' (jak w Three.js): R = Rx * Ry * Rz.
export function rotMatrix(rx, ry, rz) {
  const a = Math.cos(rx || 0), b = Math.sin(rx || 0);
  const c = Math.cos(ry || 0), d = Math.sin(ry || 0);
  const ee = Math.cos(rz || 0), f = Math.sin(rz || 0);
  const ae = a * ee, af = a * f, be = b * ee, bf = b * f;
  return [
    c * ee, -c * f, d,
    af + be * d, ae - bf * d, -b * c,
    bf - ae * d, be + af * d, a * c
  ];
}
function rotPoint(m, v) {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2]
  ];
}

function dimText(x, y, str, opts) {
  const o = opts || {};
  const anchor = o.anchor || 'middle';
  const size = o.size || 12;
  const fill = o.fill || DIMC;
  const rot = o.rot ? ' transform="rotate(' + o.rot + ' ' + f1(x) + ' ' + f1(y) + ')"' : '';
  return '<text x="' + f1(x) + '" y="' + f1(y) + '" text-anchor="' + anchor + '" font-family="' + FONT + '" font-size="' + size + '" font-weight="600" fill="' + fill + '" stroke="#ffffff" stroke-width="3.2" paint-order="stroke" stroke-linejoin="round"' + rot + '>' + e(str) + '</text>';
}

function arrowH(x, y, dir) {
  return '<path d="M' + f1(x) + ' ' + f1(y) + ' L' + f1(x - dir * 7) + ' ' + f1(y - 2.5) + ' L' + f1(x - dir * 7) + ' ' + f1(y + 2.5) + ' Z" fill="' + DIMC + '"/>';
}
function arrowV(x, y, dir) {
  return '<path d="M' + f1(x) + ' ' + f1(y) + ' L' + f1(x - 2.5) + ' ' + f1(y - dir * 7) + ' L' + f1(x + 2.5) + ' ' + f1(y - dir * 7) + ' Z" fill="' + DIMC + '"/>';
}

function dimH(x1, x2, y, yExt, text) {
  if (x2 < x1) { const tmp = x1; x1 = x2; x2 = tmp; }
  const dir = y >= yExt ? 1 : -1;
  let s = '';
  s += '<line x1="' + f1(x1) + '" y1="' + f1(yExt + dir * 3) + '" x2="' + f1(x1) + '" y2="' + f1(y + dir * 5) + '" stroke="' + DIMC + '" stroke-width="0.8"/>';
  s += '<line x1="' + f1(x2) + '" y1="' + f1(yExt + dir * 3) + '" x2="' + f1(x2) + '" y2="' + f1(y + dir * 5) + '" stroke="' + DIMC + '" stroke-width="0.8"/>';
  s += '<line x1="' + f1(x1) + '" y1="' + f1(y) + '" x2="' + f1(x2) + '" y2="' + f1(y) + '" stroke="' + DIMC + '" stroke-width="0.9"/>';
  s += arrowH(x1, y, -1) + arrowH(x2, y, 1);
  s += dimText((x1 + x2) / 2, y - 5, text, { anchor: 'middle' });
  return s;
}

function dimV(y1, y2, x, xExt, text) {
  if (y2 < y1) { const tmp = y1; y1 = y2; y2 = tmp; }
  const dir = x <= xExt ? -1 : 1;
  let s = '';
  s += '<line x1="' + f1(xExt + dir * 3) + '" y1="' + f1(y1) + '" x2="' + f1(x + dir * 5) + '" y2="' + f1(y1) + '" stroke="' + DIMC + '" stroke-width="0.8"/>';
  s += '<line x1="' + f1(xExt + dir * 3) + '" y1="' + f1(y2) + '" x2="' + f1(x + dir * 5) + '" y2="' + f1(y2) + '" stroke="' + DIMC + '" stroke-width="0.8"/>';
  s += '<line x1="' + f1(x) + '" y1="' + f1(y1) + '" x2="' + f1(x) + '" y2="' + f1(y2) + '" stroke="' + DIMC + '" stroke-width="0.9"/>';
  s += arrowV(x, y1, -1) + arrowV(x, y2, 1);
  s += dimText(x - 5, (y1 + y2) / 2, text, { anchor: 'middle', rot: -90 });
  return s;
}

function fillFor(el) {
  if (!el) return '#eeeae2';
  if (el.type === 'door') return '#e6d5ba';
  if (el.type === 'drawer') return '#e0cdae';
  if (el.type === 'frame') return '#eceae4';
  if (el.type === 'leg') return '#d9d9d9';
  if (el.light) return '#fff3c4';
  return '#f2ede3';
}

// members — elementy mebla (jak w furnitureTarget().members); opts: { name }.
export function furnitureDrawingSVG(members, opts) {
  const o = opts || {};
  const boxes = [];
  (members || []).forEach((el) => {
    if (!el || isConnType(el.type)) return;
    const b = elementBox(el);
    if (!b) return;
    if (b.size.x < 0.01 && b.size.y < 0.01 && b.size.z < 0.01) return;
    boxes.push({ el, box: b });
  });
  if (!boxes.length) return '';
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  boxes.forEach(({ box }) => {
    if (box.min.x < minX) minX = box.min.x; if (box.max.x > maxX) maxX = box.max.x;
    if (box.min.y < minY) minY = box.min.y; if (box.max.y > maxY) maxY = box.max.y;
    if (box.min.z < minZ) minZ = box.min.z; if (box.max.z > maxZ) maxZ = box.max.z;
  });
  const W = Math.max(maxX - minX, 1), H = Math.max(maxY - minY, 1), D = Math.max(maxZ - minZ, 1);

  const s = Math.min(460 / W, 300 / H, 240 / D, 2.2);
  const left = 72, top = 48, gap = 84;
  const fw = W * s, fh = H * s, sd = D * s;
  const frontX = left;
  const frontBottom = top + fh;
  const sideX = frontX + fw + gap;
  const topTop = frontBottom + 66;
  const topBottom = topTop + sd;
  const svgW = Math.max(sideX + sd + 210, 480);
  const svgH = topBottom + 56;

  const projFront = (b) => ({
    x0: frontX + (b.min.x - minX) * s, x1: frontX + (b.max.x - minX) * s,
    y0: frontBottom - (b.max.y - minY) * s, y1: frontBottom - (b.min.y - minY) * s,
    depth: b.max.z
  });
  const projSide = (b) => ({
    x0: sideX + (b.min.z - minZ) * s, x1: sideX + (b.max.z - minZ) * s,
    y0: frontBottom - (b.max.y - minY) * s, y1: frontBottom - (b.min.y - minY) * s,
    depth: b.max.x
  });
  const projTop = (b) => ({
    x0: frontX + (b.min.x - minX) * s, x1: frontX + (b.max.x - minX) * s,
    y0: topTop + (maxZ - b.max.z) * s, y1: topTop + (maxZ - b.min.z) * s,
    depth: b.max.y
  });

  const renderView = (projFn) => {
    const list = boxes.map(({ el, box }) => ({ el, r: projFn(box) }))
      .filter((it) => (it.r.x1 - it.r.x0) > 0.05 && (it.r.y1 - it.r.y0) > 0.05);
    list.sort((a, b) => a.r.depth - b.r.depth);
    return list.map(({ el, r }) => '<rect x="' + f1(r.x0) + '" y="' + f1(r.y0) + '" width="' + f1(r.x1 - r.x0) + '" height="' + f1(r.y1 - r.y0) + '" fill="' + fillFor(el) + '" stroke="' + INK + '" stroke-width="1.1"/>').join('');
  };

  let svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + f1(svgW) + ' ' + f1(svgH) + '" preserveAspectRatio="xMidYMid meet" class="fd-drawing-svg" role="img" aria-label="' + e(t('fd.drawing')) + '">';
  svg += '<rect x="0" y="0" width="' + f1(svgW) + '" height="' + f1(svgH) + '" fill="#ffffff"/>';

  // Widoki
  svg += renderView(projFront) + renderView(projSide) + renderView(projTop);

  // Wycięcia w blatach — widok z góry (płyty poziome).
  boxes.forEach(({ el }) => {
    if (el.type !== 'panel') return;
    const cuts = (Array.isArray(el.cutouts) && el.cutouts.length) ? el.cutouts : (el.cutout ? [el.cutout] : []);
    if (!cuts.length) return;
    const ew = Number(el.width) || 0, eh = Number(el.height) || 0;
    if (!(ew > 0 && eh > 0)) return;
    const tr = el.transform || {};
    const m = rotMatrix(tr.rx || 0, tr.ry || 0, tr.rz || 0);
    const n = rotPoint(m, [0, 0, 1]);
    if (Math.abs(n[1]) < 0.85) return; // tylko płyty poziome (blat)
    const tx = tr.x || 0, tz = tr.z || 0;
    cuts.forEach((c) => {
      if (!c) return;
      const cw = Math.min(Number(c.w) || 0, ew), cd = Math.min(Number(c.d) || 0, eh);
      if (!(cw > 0 && cd > 0)) return;
      const x0 = (Number(c.x) || 0) - cw / 2 - ew / 2;
      const x1 = (Number(c.x) || 0) + cw / 2 - ew / 2;
      const y0 = -eh / 2 + (Number(c.front) || 0);
      const y1 = y0 + cd;
      const loc = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((p) => {
        const wv = rotPoint(m, [p[0], p[1], 0]);
        return [tx + wv[0], tz + wv[2]];
      });
      const pts = loc.map((p) => f1(frontX + (p[0] - minX) * s) + ',' + f1(topTop + (maxZ - p[1]) * s)).join(' ');
      svg += '<polygon points="' + pts + '" fill="#ffffff" stroke="#b45309" stroke-width="1.4" stroke-dasharray="5 3"/>';
      const cx = loc.reduce((a, p) => a + p[0], 0) / 4, cz = loc.reduce((a, p) => a + p[1], 0) / 4;
      if (Math.min(cw * s, cd * s) > 22) {
        svg += dimText(frontX + (cx - minX) * s, topTop + (maxZ - cz) * s + 4, t('fd.dim.cutout') + ' ' + Math.round(cw) + '×' + Math.round(cd), { size: 10, fill: '#92400e' });
      }
    });
  });

  // S209: otwory (miejsca wiercenia) w trzech widokach — pozycje liczone z danych wierceń,
  // przez ten sam obrót i przesunięcie płyty co w 3D (elementLocalToWorld).
  if (o.drillMap) {
    const byId = new Map();
    boxes.forEach(({ el }) => byId.set(el.id, el));
    const holeEls = boxes.map(({ el }) => el);
    const holeDots = [];
    drillingMarkers(o.drillMap, holeEls).forEach((mk) => {
      const el = byId.get(mk.elId);
      if (!el) return;
      const w = elementLocalToWorld(el, mk.pos);
      if (!w) return;
      holeDots.push({ type: mk.type, dia: mk.dia || 5, w });
    });
    const dot = (cx, cy, h) => {
      if (!Number.isFinite(cx) || !Number.isFinite(cy)) return '';
      const rr = Math.max(1.1, Math.min(6, (h.dia / 2) * s));
      const col = HOLE_TYPE_COLORS[h.type] || '#2563eb';
      return '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + f1(rr) + '" fill="' + col + '" fill-opacity="0.55" stroke="#1c1d20" stroke-width="0.3"/>';
    };
    holeDots.forEach((h) => {
      svg += dot(frontX + (h.w[0] - minX) * s, frontBottom - (h.w[1] - minY) * s, h);
    });
    holeDots.forEach((h) => {
      svg += dot(sideX + (h.w[2] - minZ) * s, frontBottom - (h.w[1] - minY) * s, h);
    });
    holeDots.forEach((h) => {
      svg += dot(frontX + (h.w[0] - minX) * s, topTop + (maxZ - h.w[2]) * s, h);
    });
  }

  // Opisy widoków
  svg += dimText(frontX, top - 14, t('fd.view.front'), { anchor: 'start', size: 12, fill: '#334155' });
  svg += dimText(sideX, top - 14, t('fd.view.side'), { anchor: 'start', size: 12, fill: '#334155' });
  svg += dimText(frontX, topTop - 14, t('fd.view.top'), { anchor: 'start', size: 12, fill: '#334155' });

  // Wymiarowanie: szerokość i wysokość (przód), głębokość (bok i góra)
  svg += dimH(frontX, frontX + fw, frontBottom + 28, frontBottom, Math.round(W) + ' mm');
  svg += dimV(frontBottom, top, frontX - 28, frontX, Math.round(H) + ' mm');
  svg += dimH(sideX, sideX + sd, frontBottom + 28, frontBottom, Math.round(D) + ' mm');
  svg += dimV(topTop, topBottom, frontX - 28, frontX, Math.round(D) + ' mm');
  svg += dimH(frontX, frontX + fw, topBottom + 28, topBottom, Math.round(W) + ' mm');

  // Grubość blatu — linia wymiarowa po prawej stronie widoku boku
  const ct = boxes.find(({ el }) => el.isCountertop);
  if (ct) {
    const tmm = Number(ct.el.thickness) || 18;
    const pyTop = frontBottom - (ct.box.max.y - minY) * s;
    const pyBot = frontBottom - (ct.box.max.y - tmm - minY) * s;
    const xr = sideX + sd;
    const tx = xr + 16;
    svg += '<line x1="' + f1(xr + 4) + '" y1="' + f1(pyTop) + '" x2="' + f1(tx + 6) + '" y2="' + f1(pyTop) + '" stroke="' + DIMC + '" stroke-width="0.8"/>';
    svg += '<line x1="' + f1(xr + 4) + '" y1="' + f1(pyBot) + '" x2="' + f1(tx + 6) + '" y2="' + f1(pyBot) + '" stroke="' + DIMC + '" stroke-width="0.8"/>';
    svg += '<line x1="' + f1(tx) + '" y1="' + f1(pyTop) + '" x2="' + f1(tx) + '" y2="' + f1(pyBot) + '" stroke="' + DIMC + '" stroke-width="1"/>';
    svg += dimText(tx + 8, (pyTop + pyBot) / 2 + 4, t('fd.dim.thickness') + ': ' + Math.round(tmm) + ' mm', { anchor: 'start', size: 11 });
  }

  // S209: podziałka (100 mm) — czytelna skala rysunku niezależnie od rozmiaru okna.
  const barLen = 100 * s;
  const barX = 12, barY = svgH - 26;
  svg += '<line x1="' + f1(barX) + '" y1="' + f1(barY) + '" x2="' + f1(barX + barLen) + '" y2="' + f1(barY) + '" stroke="' + INK + '" stroke-width="1.2"/>';
  svg += '<line x1="' + f1(barX) + '" y1="' + f1(barY - 4) + '" x2="' + f1(barX) + '" y2="' + f1(barY + 4) + '" stroke="' + INK + '" stroke-width="1.2"/>';
  svg += '<line x1="' + f1(barX + barLen) + '" y1="' + f1(barY - 4) + '" x2="' + f1(barX + barLen) + '" y2="' + f1(barY + 4) + '" stroke="' + INK + '" stroke-width="1.2"/>';
  svg += dimText(barX + barLen + 8, barY + 3, t('fd.scale') + ': 100 mm', { anchor: 'start', size: 10, fill: '#334155' });
  svg += dimText(12, svgH - 10, t('fd.drawingNote'), { anchor: 'start', size: 10, fill: '#64748b' });
  svg += '</svg>';
  return svg;
}
