// Rysunki techniczne do instrukcji składania (assembly.html):
//  - rzut izometryczny z cieniowaniem ścianek (bursztyn = części bieżącego kroku, przygaszone „duchy" = reszta),
//  - widok złożony i rozstrzelony (części bieżącego kroku wysunięte wzdłuż własnej normalnej, z liniami prowadzącymi),
//  - wymiarowanie gabarytowe (szer. × wys. × gł.) z liniami wymiarowymi, przedłużeniami i grotami,
//  - numeracja pozycji BOM z automatycznym unikaniem nakładania etykiet (linie prowadzące),
//  - punkty łączeń (otwory łączników / kołków / zawiasów) na częściach bieżącego kroku.
// Czysta matematyka + tekst SVG (bez DOM i three.js) — testowalne w Node.
import { t } from './i18n.js';
import { HOLE_TYPE_COLORS, holeTypeMonoColor } from './drilling.js';
import { escXml } from './format.js';
import { r1 } from './util.js';

const C30 = Math.cos(Math.PI / 6);
const S30 = Math.sin(Math.PI / 6);
// Kierunek patrzenia rzutu izometrycznego: iso(x,y,z) = ((x - z)·c, (x + z)·s - y).
// Punkt (1,1,1) rzutuje się na (0,0), więc ścianki o normalnej n są widoczne, gdy n·(1,1,1) > 0.
const LIGHT = norm3([0.25, 0.9, 0.45]);

function norm3(v) {
  const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }

// ---- obroty: Euler 'XYZ' jak w Three.js (R = Rx·Ry·Rz) ----
export function rotMatrix(rx, ry, rz) {
  const a = Math.cos(rx || 0), b = Math.sin(rx || 0);
  const c = Math.cos(ry || 0), d = Math.sin(ry || 0);
  const e = Math.cos(rz || 0), f = Math.sin(rz || 0);
  const ae = a * e, af = a * f, be = b * e, bf = b * f;
  return [
    c * e, -c * f, d,
    af + be * d, ae - bf * d, -b * c,
    bf - ae * d, be + af * d, a * c
  ];
}
function xf(m, v) {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2]
  ];
}
export function isoPoint(v) { return [(v[0] - v[2]) * C30, (v[0] + v[2]) * S30 - v[1]]; }

// ---- części z geometrią ----
// Wiersze BOM mają transform (środek elementu), w, h, t. Części skrzyń szuflad dzielą transform
// szuflady — odtwarzamy ich realne położenie lokalne (front na +Z, skrzynia za frontem) tak jak w scenie 3D.
// S672/S725: stelaż metalowy na rysunku — pierścień (2 belki długie + 2 krótkie na styk) + 4 nogi pod ramą (łączenia T);
// nazwy z długościami cięć (Belka długa 1504, Belka krótka 674, Noga 672); nie lita płyta stelaża.
function metalFrameDiagramParts(r) {
  const tr = r.transform || {};
  const mf = r.metal || {};
  const W = Number(mf.width) || Number(r.w) || 1600, H = Number(mf.height) || Number(r.h) || 750, D = Number(mf.depth) || Number(r.depth) || 850;
  const s = Number(mf.size) || Number(r.t) || 40;
  const topT = Number(mf.topThickness) || 38;
  const frameH = Number(mf.frameHeight) || (H - topT);
  const inset = Number(mf.inset) || Math.max(40, Math.min(80, Math.round(s * 1.2)));
  const railLong = Number(mf.railLong) || Math.max(100, W - 2 * inset);
  const railShort = Number(mf.railShort) || Math.max(100, D - 2 * inset - 2 * s);
  const legLen = Number(mf.legLen) || Math.max(100, frameH - s);
  const hx = W / 2 - inset - s / 2, hz = D / 2 - inset - s / 2;
  const base = { nr: r.nr, kind: r.kind || '', furniture: r.furniture || '', elType: 'metalFrame', part: 'metal', elId: r.elId || '', cx: Number(tr.x) || 0, cy: Number(tr.y) || 0, cz: Number(tr.z) || 0, rx: 0, ry: 0, rz: 0, ox: 0, oy: 0, oz: 0, w: s, h: s, t: s, holes: [], holeAxes: false };
  const out = [];
  const push = (name, dx, dy, dz, x, y, z) => out.push(Object.assign({}, base, { name, dx, dy, dz, w: dx, h: dy, t: dz, cx: base.cx + x, cy: base.cy + y, cz: base.cz + z }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) push('Noga ' + legLen, s, legLen, s, sx * hx, legLen / 2, sz * hz);
  for (const sz of [-1, 1]) push('Belka długa ' + railLong, railLong, s, s, 0, frameH - s / 2, sz * hz);
  for (const sx of [-1, 1]) push('Belka krótka ' + railShort, s, s, railShort, sx * hx, frameH - s / 2, 0);
  return out;
}

export function buildDiagramParts(rows) {
  const list = (rows || []).filter((r) => r && r.transform && Number(r.w) > 0 && Number(r.h) > 0);
  const drawers = {};
  list.forEach((r) => {
    if (r.elType !== 'drawer' || !r.elId) return;
    const d = drawers[r.elId] || (drawers[r.elId] = { sides: [] });
    if (r.part === 'front') d.front = r;
    else if (r.part === 'bok') d.sides.push(r);
    else if (r.part === 'tył') d.back = r;
    else if (r.part === 'dno') d.bottom = r;
    if (!d.runnerLength && r.runnerLength) d.runnerLength = Number(r.runnerLength);
  });
  const outParts = [];
  list.forEach((r) => {
    if (r.mechanism === 'metal-frame' && r.metal) { metalFrameDiagramParts(r).forEach((p) => outParts.push(p)); return; }
    if (r.mechanism === 'metal-frame-cut') return; // S725: wiersze listy cięć — rama rysowana raz z planu
    const w = Number(r.w), h = Number(r.h), tk = Number(r.t) || 18;
    const tr = r.transform || {};
    let dx = w, dy = h, dz = tk, ox = 0, oy = 0, oz = 0;
    let holeAxes = true; // standardowo: x płyty → +X, y płyty → +Y, grubość → +Z
    if (r.elType === 'drawer' && r.elId && drawers[r.elId] && r.part && r.part !== 'whole') {
      const d = drawers[r.elId];
      const frontH = d.front ? Number(d.front.h) : h;
      const sideRow = d.sides[0];
      const boxDepth = sideRow ? Number(sideRow.w) : (d.runnerLength || w || 500);
      const bottomT = d.bottom ? Number(d.bottom.t) : 16;
      const yB = -frontH / 2 + 22; // dół skrzyni 22 mm nad dolną krawędzią frontu (jak w scenie)
      if (r.part === 'front') {
        dx = w; dy = h; dz = tk; ox = 0; oy = 0; oz = tk / 2;
      } else if (r.part === 'bok') {
        const innerW = d.bottom ? Number(d.bottom.w) : Math.max(10, w - 2 * tk);
        const sign = (Number(r.partIndex) || 0) === 1 ? 1 : -1;
        dx = tk; dy = h; dz = w;
        ox = sign * (innerW / 2 + tk / 2);
        oy = yB + h / 2;
        oz = -w / 2;
        holeAxes = false; // otwory boków szuflady mają inną orientację płyty — pomijamy
      } else if (r.part === 'tył') {
        dx = w; dy = h; dz = tk;
        ox = 0; oy = yB + bottomT + h / 2; oz = -boxDepth + tk / 2;
      } else if (r.part === 'dno') {
        dx = w; dy = tk; dz = h;
        ox = 0; oy = yB + tk / 2; oz = -boxDepth / 2;
        holeAxes = false;
      }
    }
    outParts.push({
      nr: r.nr, name: r.name || '', kind: r.kind || '', furniture: r.furniture || '',
      elType: r.elType || '', part: r.part || '', elId: r.elId || '',
      cx: Number(tr.x) || 0, cy: Number(tr.y) || 0, cz: Number(tr.z) || 0,
      rx: Number(tr.rx) || 0, ry: Number(tr.ry) || 0, rz: Number(tr.rz) || 0,
      dx, dy, dz, ox, oy, oz,
      w, h, t: tk,
      holes: Array.isArray(r.holes) ? r.holes : [],
      holeAxes
    });
  });
  return outParts;
}

// Środek części w układzie świata (z uwzględnieniem przesunięcia lokalnego, np. skrzyni szuflady).
export function partCenter(p) {
  const m = rotMatrix(p.rx, p.ry, p.rz);
  const o = xf(m, [p.ox || 0, p.oy || 0, p.oz || 0]);
  return [p.cx + o[0], p.cy + o[1], p.cz + o[2]];
}

function partCorners(p) {
  const m = rotMatrix(p.rx, p.ry, p.rz);
  const hx = p.dx / 2, hy = p.dy / 2, hz = p.dz / 2;
  const ox = p.ox || 0, oy = p.oy || 0, oz = p.oz || 0;
  const out = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const v = xf(m, [ox + sx * hx, oy + sy * hy, oz + sz * hz]);
    out.push([p.cx + v[0], p.cy + v[1], p.cz + v[2]]);
  }
  return out;
}

// Gabaryty (AABB świata) części.
export function partsBounds(parts) {
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  (parts || []).forEach((p) => {
    partCorners(p).forEach((c) => {
      if (c[0] < minX) minX = c[0]; if (c[0] > maxX) maxX = c[0];
      if (c[1] < minY) minY = c[1]; if (c[1] > maxY) maxY = c[1];
      if (c[2] < minZ) minZ = c[2]; if (c[2] > maxZ) maxZ = c[2];
    });
  });
  if (!isFinite(minX)) return { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0, w: 0, h: 0, d: 0 };
  return { minX, minY, minZ, maxX, maxY, maxZ, w: maxX - minX, h: maxY - minY, d: maxZ - minZ };
}

// Widok rozstrzelony: części z highlightSet wysuwane wzdłuż dominującej osi własnej normalnej,
// proporcjonalnie do odległości od środka gabarytów. Zwraca nowe części (oryginalne bez zmian);
// przesunięte mają guideFrom = [x,y,z] — miejsce złożenia (do linii prowadzącej).
export function explodeParts(parts, highlightSet, opts) {
  const o = opts || {};
  const k = o.k != null ? o.k : 0.9;
  const minFrac = o.minFrac != null ? o.minFrac : 0.13;
  const b = partsBounds(parts);
  const C = [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2];
  const ext = [b.w, b.h, b.d];
  return (parts || []).map((p) => {
    if (!highlightSet || !highlightSet.has(p.nr)) return p;
    const m = rotMatrix(p.rx, p.ry, p.rz);
    const n = xf(m, [0, 0, 1]); // normalna płyty w świecie
    const an = [Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])];
    const axis = (an[0] > an[1] && an[0] > an[2]) ? 0 : (an[1] >= an[2] ? 1 : 2);
    const c = partCenter(p);
    const d = c[axis] - C[axis];
    const sgn = Math.abs(d) > 1 ? (d < 0 ? -1 : 1) : (n[axis] < 0 ? -1 : 1);
    const shift = sgn * (k * Math.abs(d) + minFrac * ext[axis]);
    const q = Object.assign({}, p);
    if (axis === 0) q.cx = p.cx + shift;
    else if (axis === 1) q.cy = p.cy + shift;
    else q.cz = p.cz + shift;
    q.guideFrom = c;
    return q;
  });
}

// ---- palety cieniowania ----
function mix(a, b, k) {
  return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * k) + ',' + Math.round(a[1] + (b[1] - a[1]) * k) + ',' + Math.round(a[2] + (b[2] - a[2]) * k) + ')';
}
const HL_DARK = [168, 111, 22], HL_LIGHT = [247, 210, 134];
const GH_DARK = [56, 61, 73], GH_LIGHT = [112, 120, 136];
// Paleta czarno-biała do druku (mono): bieżący krok ciemniejsze szarości + czarny obrys, kontekst jasny.
const HL_MONO_DARK = [92, 92, 92], HL_MONO_LIGHT = [218, 218, 218];
const GH_MONO_DARK = [186, 186, 186], GH_MONO_LIGHT = [243, 243, 243];
function faceShade(nw) {
  const dot = nw[0] * LIGHT[0] + nw[1] * LIGHT[1] + nw[2] * LIGHT[2];
  return clamp01((dot - 0.15) / 0.8);
}

function boxFaces(p) {
  const m = rotMatrix(p.rx, p.ry, p.rz);
  const hs = [p.dx / 2, p.dy / 2, p.dz / 2];
  const o = [p.ox || 0, p.oy || 0, p.oz || 0];
  const out = [];
  for (let axis = 0; axis < 3; axis++) {
    for (let sign = -1; sign <= 1; sign += 2) {
      const nl = [0, 0, 0]; nl[axis] = sign;
      const nw = xf(m, nl);
      if (nw[0] + nw[1] + nw[2] <= 1e-6) continue; // ścianka odwrócona od patrzącego
      const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
      const pts = [];
      let depth = 0;
      // narożniki w kolejności cyklicznej wokół ścianki (inaczej wielokąt jest „motylem")
      for (const sc of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const l = [o[0], o[1], o[2]];
        l[axis] += sign * hs[axis];
        l[a1] += sc[0] * hs[a1];
        l[a2] += sc[1] * hs[a2];
        const w = xf(m, l);
        const wp = [p.cx + w[0], p.cy + w[1], p.cz + w[2]];
        depth += wp[0] + wp[1] + wp[2];
        pts.push(isoPoint(wp));
      }
      out.push({ pts, depth: depth / 4, nw });
    }
  }
  return out;
}

// ---- punkty łączeń (otwory) ----
const JOIN_TYPES = {
  'confirmat-face': 1, 'confirmat-edge': 1, 'eccentric-cam': 1, 'eccentric-face': 1, 'eccentric-tunnel': 1,
  'through-face': 1, 'through-edge': 1, 'dowel': 1,
  'hinge-cup': 1, 'hinge-plate': 1, 'hinge-plate-10': 1, 'hinge-clamp': 1
};
const EDGE_NORMALS = { left: [-1, 0, 0], right: [1, 0, 0], top: [0, 1, 0], bottom: [0, -1, 0] };

// Zwraca widoczne punkty łączeń części (w układzie świata): [{nr, type, dia, p:[x,y,z]}].
export function partJoinPoints(p) {
  if (!p.holeAxes || !Array.isArray(p.holes) || !p.holes.length) return [];
  const m = rotMatrix(p.rx, p.ry, p.rz);
  const c = partCenter(p);
  const w = p.w, h = p.h, tk = p.t;
  const out = [];
  for (const hole of p.holes) {
    if (!JOIN_TYPES[hole.type]) continue;
    let px, py, pz = 0;
    let nl;
    if (hole.side === 'edge') {
      nl = EDGE_NORMALS[hole.edge];
      if (!nl) continue;
      px = hole.x - w / 2; py = hole.y - h / 2;
      if (hole.edge === 'left') px = -w / 2;
      else if (hole.edge === 'right') px = w / 2;
      else if (hole.edge === 'top') py = h / 2;
      else if (hole.edge === 'bottom') py = -h / 2;
    } else {
      const fs = hole.faceSign < 0 ? -1 : 1;
      nl = [0, 0, fs];
      px = hole.x - w / 2; py = hole.y - h / 2;
      pz = fs * (tk / 2 + 0.6);
    }
    const nw = xf(m, nl);
    if (nw[0] + nw[1] + nw[2] <= 0.05) continue; // punkt na niewidocznej ściance/krawędzi
    const l = [px, py, pz];
    const d = xf(m, l);
    out.push({ nr: p.nr, type: hole.type, dia: hole.dia || 0, p: [c[0] + d[0], c[1] + d[1], c[2] + d[2]] });
  }
  return out;
}

// ---- linia wymiarowa w przestrzeni ekranu ----
function arrowPath(tip, from, size) {
  const dx = tip[0] - from[0], dy = tip[1] - from[1];
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  const ux = dx / len, uy = dy / len;
  const bx = tip[0] - ux * size, by = tip[1] - uy * size;
  const px = -uy * size * 0.34, py = ux * size * 0.34;
  return 'M' + r1(tip[0]) + ' ' + r1(tip[1]) + ' L' + r1(bx + px) + ' ' + r1(by + py) + ' L' + r1(bx - px) + ' ' + r1(by - py) + ' Z';
}
function svgDim(p1, p2, n, value, color) {
  const off = 24, over = 5, size = 6.5;
  const q1 = [p1[0] + n[0] * off, p1[1] + n[1] * off];
  const q2 = [p2[0] + n[0] * off, p2[1] + n[1] * off];
  const e1 = [q1[0] + n[0] * over, q1[1] + n[1] * over];
  const e2 = [q2[0] + n[0] * over, q2[1] + n[1] * over];
  let ang = Math.atan2(q2[1] - q1[1], q2[0] - q1[0]);
  if (Math.cos(ang) < 0) ang += Math.PI; // tekst czytelny od lewej do prawej
  const mid = [(q1[0] + q2[0]) / 2 + n[0] * 11, (q1[1] + q2[1]) / 2 + n[1] * 11];
  let s = '';
  s += '<line x1="' + r1(p1[0]) + '" y1="' + r1(p1[1]) + '" x2="' + r1(e1[0]) + '" y2="' + r1(e1[1]) + '" stroke="' + color + '" stroke-opacity="0.5" stroke-width="0.8"/>';
  s += '<line x1="' + r1(p2[0]) + '" y1="' + r1(p2[1]) + '" x2="' + r1(e2[0]) + '" y2="' + r1(e2[1]) + '" stroke="' + color + '" stroke-opacity="0.5" stroke-width="0.8"/>';
  s += '<line x1="' + r1(q1[0]) + '" y1="' + r1(q1[1]) + '" x2="' + r1(q2[0]) + '" y2="' + r1(q2[1]) + '" stroke="' + color + '" stroke-width="1"/>';
  s += '<path d="' + arrowPath(q1, q2, size) + '" fill="' + color + '"/>';
  s += '<path d="' + arrowPath(q2, q1, size) + '" fill="' + color + '"/>';
  const deg = (ang * 180 / Math.PI).toFixed(1);
  s += '<text x="' + r1(mid[0]) + '" y="' + r1(mid[1] + 4) + '" text-anchor="middle" font-size="11" font-weight="600" fill="' + color + '" transform="rotate(' + deg + ' ' + r1(mid[0]) + ' ' + r1(mid[1]) + ')">' + value + ' mm</text>';
  return s;
}

// ---- etykiety numerów pozycji z unikaniem nakładania ----
function overlapArea(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return (w > 0 && h > 0) ? w * h : 0;
}
const LABEL_OFFSETS = [[0, 0], [0, -15], [0, 15], [20, 0], [-20, 0], [16, -15], [-16, -15], [16, 15], [-16, 15], [0, -29], [0, 29], [32, 0], [-32, 0], [28, -26], [-28, -26], [28, 26], [-28, 26], [0, -44], [0, 44], [46, 0], [-46, 0]];

function placeLabels(items, bounds) {
  // items: [{anchor:[x,y], w, h, priority}] — zwraca dla każdego {x,y} lewego górnego narożnika lub null (pominięta)
  const placed = [];
  const res = items.map(() => null);
  const order = items.map((it, i) => i).sort((a, b) => items[b].priority - items[a].priority);
  order.forEach((i) => {
    const it = items[i];
    let best = null, bestOverlap = Infinity;
    for (const off of LABEL_OFFSETS) {
      const r = { x: it.anchor[0] + off[0] - it.w / 2, y: it.anchor[1] + off[1] - it.h / 2, w: it.w, h: it.h };
      if (r.x < 4 || r.y < 22 || r.x + r.w > bounds.w - 4 || r.y + r.h > bounds.h - 4) continue;
      let ov = 0;
      for (const p of placed) ov += overlapArea(r, p);
      if (ov === 0) { best = r; bestOverlap = 0; break; }
      if (ov < bestOverlap) { bestOverlap = ov; best = r; }
    }
    if (best && (bestOverlap === 0 || it.priority > 0)) { res[i] = best; placed.push(best); }
    else if (it.priority > 0) {
      // plakietka bieżącego kroku zawsze widoczna — dociągnij do obszaru rysunku
      const r = {
        x: Math.min(Math.max(4, it.anchor[0] - it.w / 2), Math.max(4, bounds.w - it.w - 4)),
        y: Math.min(Math.max(22, it.anchor[1] - it.h / 2), Math.max(22, bounds.h - it.h - 4)),
        w: it.w, h: it.h
      };
      res[i] = r; placed.push(r);
    }
  });
  return res;
}

// ---- główny renderer SVG ----
// opts: { parts, highlight: string[]|Set<string>, mode: 'assembled'|'exploded', stepNo?: number, viewWidth?: number }
export function renderAssemblySVG(opts) {
  const o = opts || {};
  const all = o.parts || [];
  if (!all.length) return '';
  const hl = o.highlight instanceof Set ? o.highlight : new Set(o.highlight || []);
  const hasHl = all.some((p) => hl.has(p.nr));
  const isHl = (p) => (o.ghostAll ? false : (hasHl ? hl.has(p.nr) : true));
  const mode = o.mode === 'exploded' ? 'exploded' : 'assembled';
  const mono = !!o.mono;
  const VW = o.viewWidth || 560;
  const VHMAX = 440;
  const padL = 46, padR = 46, padT = 34, padB = 46;
  const b = partsBounds(all);
  const drawn = mode === 'exploded' ? explodeParts(all, new Set(all.filter(isHl).map((p) => p.nr))) : all;

  // dopasowanie rzutu do płótna
  const projPts = [];
  drawn.forEach((p) => partCorners(p).forEach((c) => projPts.push(isoPoint(c))));
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  projPts.forEach((pt) => { if (pt[0] < minx) minx = pt[0]; if (pt[0] > maxx) maxx = pt[0]; if (pt[1] < miny) miny = pt[1]; if (pt[1] > maxy) maxy = pt[1]; });
  const W = Math.max(1, maxx - minx), H = Math.max(1, maxy - miny);
  let scale = Math.min((VW - padL - padR) / W, (VHMAX - padT - padB) / H);
  if (!isFinite(scale) || scale <= 0) scale = 1;
  const VH = Math.max(200, Math.round(H * scale + padT + padB));
  const ox = padL + (VW - padL - padR - W * scale) / 2 - minx * scale;
  const oy = padT + (VH - padT - padB - H * scale) / 2 - miny * scale;
  const T = (pt) => [pt[0] * scale + ox, pt[1] * scale + oy];
  const Tw = (wp) => T(isoPoint(wp));

  // ścianki: duchy (kontekst) i bieżący krok
  const ghostFaces = [], hlFaces = [];
  drawn.forEach((p) => {
    const hi = isHl(p);
    boxFaces(p).forEach((f) => {
      const k = faceShade(f.nw);
      const fill = mono
        ? mix(hi ? HL_MONO_DARK : GH_MONO_DARK, hi ? HL_MONO_LIGHT : GH_MONO_LIGHT, k)
        : (hi ? mix(HL_DARK, HL_LIGHT, k) : mix(GH_DARK, GH_LIGHT, k));
      (hi ? hlFaces : ghostFaces).push({ pts: f.pts.map(T), depth: f.depth, fill, hi });
    });
  });
  ghostFaces.sort((a, b2) => a.depth - b2.depth);
  hlFaces.sort((a, b2) => a.depth - b2.depth);

  const poly = (f, extra) => '<polygon points="' + f.pts.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ') + '" ' + extra + '/>';

  let svg = '<svg class="step-diagram" viewBox="0 0 ' + VW + ' ' + VH + '" xmlns="http://www.w3.org/2000/svg" role="img">';
  // 1) kontekst — przygaszone „duchy"
  ghostFaces.forEach((f) => {
    svg += poly(f, mono
      ? 'fill="' + f.fill + '" fill-opacity="0.6" stroke="#8a8a8a" stroke-opacity="0.9" stroke-width="0.6" stroke-linejoin="round"'
      : 'fill="' + f.fill + '" fill-opacity="0.42" stroke="#2a2e38" stroke-opacity="0.7" stroke-width="0.6" stroke-linejoin="round"');
  });
  // 2) linie prowadzące rozstrzelenia (od miejsca złożenia do wysuniętej części)
  if (mode === 'exploded') {
    drawn.forEach((p) => {
      if (!p.guideFrom) return;
      const c = partCenter(p);
      const a = Tw(p.guideFrom), d = Tw(c);
      if (Math.hypot(d[0] - a[0], d[1] - a[1]) < 3) return;
      const gcol = mono ? '#4d4d4d' : '#f2c66d';
      svg += '<line x1="' + r1(a[0]) + '" y1="' + r1(a[1]) + '" x2="' + r1(d[0]) + '" y2="' + r1(d[1]) + '" stroke="' + gcol + '" stroke-opacity="' + (mono ? '0.9' : '0.5') + '" stroke-width="1" stroke-dasharray="4 3"/>';
      svg += '<circle cx="' + r1(a[0]) + '" cy="' + r1(a[1]) + '" r="2" fill="none" stroke="' + gcol + '" stroke-opacity="' + (mono ? '0.9' : '0.6') + '" stroke-width="1"/>';
    });
  }
  // 3) części bieżącego kroku — pełne, bursztynowe
  hlFaces.forEach((f) => { svg += poly(f, 'fill="' + f.fill + '" stroke="' + (mono ? '#000000' : '#1b1d23') + '" stroke-width="' + (mono ? '1.25' : '1.1') + '" stroke-linejoin="round"'); });
  // 4) punkty łączeń na częściach bieżącego kroku
  const joins = [];
  let markerBudget = 48;
  drawn.forEach((p) => {
    if (!isHl(p)) return;
    partJoinPoints(p).forEach((jp) => {
      if (markerBudget <= 0) return;
      markerBudget--;
      const t2 = Tw(jp.p);
      const col = mono ? holeTypeMonoColor(jp.type) : (HOLE_TYPE_COLORS[jp.type] || '#dddddd');
      joins.push({ type: jp.type, x: t2[0], y: t2[1], col });
    });
  });
  joins.forEach((j) => {
    if (mono) {
      svg += '<circle cx="' + r1(j.x) + '" cy="' + r1(j.y) + '" r="3.6" fill="#000000" fill-opacity="0.9"/>';
      svg += '<circle cx="' + r1(j.x) + '" cy="' + r1(j.y) + '" r="2.2" fill="' + j.col + '" stroke="#ffffff" stroke-width="0.8"/>';
      return;
    }
    svg += '<circle cx="' + r1(j.x) + '" cy="' + r1(j.y) + '" r="3.9" fill="#16181d" fill-opacity="0.82"/>';
    svg += '<circle cx="' + r1(j.x) + '" cy="' + r1(j.y) + '" r="2.6" fill="' + j.col + '" stroke="#f4f0e0" stroke-width="0.7"/>';
  });
  // 5) wymiarowanie gabarytowe (widok złożony)
  if (mode === 'assembled' && o.showDims !== false) {
    const col = mono ? '#2b2b2b' : '#b8c0d0';
    const dims = [
      { a: [b.minX, b.minY, b.maxZ], c: [b.maxX, b.minY, b.maxZ], val: b.w, n: [-S30, C30] },
      { a: [b.minX, b.minY, b.maxZ], c: [b.minX, b.maxY, b.maxZ], val: b.h, n: [-1, 0] },
      { a: [b.maxX, b.minY, b.maxZ], c: [b.maxX, b.minY, b.minZ], val: b.d, n: [S30, C30] }
    ];
    dims.forEach((dm) => {
      if (!(dm.val >= 1)) return;
      svg += svgDim(Tw(dm.a), Tw(dm.c), dm.n, Math.round(dm.val), col);
    });
  }
  // 6) etykiety numerów pozycji (najpierw bieżący krok, potem kontekst; bez nakładania)
  // Przy dużej liczbie części etykiety kontekstu tylko zaśmiecają rysunek — wtedy numerujemy sam bieżący krok.
  const showLabels = o.labels !== false;
  const showGhostLabels = o.ghostLabels !== false && all.length <= 12 && showLabels;
  const items = [];
  if (showLabels) drawn.forEach((p) => {
    const hi = isHl(p);
    if (!hi && !showGhostLabels) return;
    const c = partCenter(p);
    const a = Tw(c);
    const txt = String(p.nr || '');
    const w = hi ? 14 + txt.length * 7 : 4 + txt.length * 5.8;
    const h = hi ? 17 : 12;
    items.push({ anchor: a, w, h, priority: hi ? 2 : 1, hi, txt, nr: p.nr });
  });
  const slots = placeLabels(items, { w: VW, h: VH });
  let labelsSvg = '';
  items.forEach((it, i) => {
    const r = slots[i];
    if (!r) return;
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    if (it.hi && (Math.abs(cx - it.anchor[0]) > 3 || Math.abs(cy - it.anchor[1]) > 3)) {
      labelsSvg += '<line x1="' + r1(it.anchor[0]) + '" y1="' + r1(it.anchor[1]) + '" x2="' + r1(cx) + '" y2="' + r1(cy) + '" stroke="' + (mono ? '#555555' : '#f2c66d') + '" stroke-opacity="' + (mono ? '0.9' : '0.7') + '" stroke-width="0.9"/>';
    }
    if (it.hi) {
      labelsSvg += mono
        ? '<rect x="' + r1(r.x) + '" y="' + r1(r.y) + '" width="' + r1(r.w) + '" height="' + r1(r.h) + '" rx="0" fill="#ffffff" stroke="#000000" stroke-width="1.1"/>'
        : '<rect x="' + r1(r.x) + '" y="' + r1(r.y) + '" width="' + r1(r.w) + '" height="' + r1(r.h) + '" rx="4" fill="#f2c66d" stroke="#1b1d23" stroke-width="1"/>';
      labelsSvg += '<text x="' + r1(cx) + '" y="' + r1(cy + 4) + '" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + (mono ? '#000000' : '#1b1d23') + '">' + escXml(it.txt) + '</text>';
    } else {
      labelsSvg += mono
        ? '<text x="' + r1(cx) + '" y="' + r1(cy + 3.5) + '" text-anchor="middle" font-size="10" font-weight="600" fill="#444444" paint-order="stroke" stroke="#ffffff" stroke-width="2.4">' + escXml(it.txt) + '</text>'
        : '<text x="' + r1(cx) + '" y="' + r1(cy + 3.5) + '" text-anchor="middle" font-size="10" fill="#aab1bf" fill-opacity="0.85" paint-order="stroke" stroke="#1b1c21" stroke-width="2.4">' + escXml(it.txt) + '</text>';
    }
  });
  svg += labelsSvg;
  // 7) numer kroku w rogu rysunku
  if (o.stepNo != null) {
    const lab = t('asm.step').replace('{n}', String(o.stepNo));
    svg += '<text x="12" y="20" font-size="11" font-weight="700" letter-spacing="0.6" fill="' + (mono ? '#333333' : '#8d95a6') + '">' + escXml(lab) + '</text>';
  }
  svg += '</svg>';
  return svg;
}
