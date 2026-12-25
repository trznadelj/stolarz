// S217: „Karta do marketu" — kompaktowa, czarno-biała lista zakupów do wydruku (A4).
// Płyty wg formatek do cięcia (cut.collectPanels): materiał, wymiary, usłojenie i okleina krawędzi.
// Okucia/AGD/akcesoria z listy zakupów (shopping.js). Bez cen — karta jest listą zakupową.
import * as store from './store.js';
import * as cut from './cut.js';
import { computeShopping } from './shopping.js';
import { t, getLang } from './i18n.js';

function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
function qtyFmt(n) { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('pl-PL', { maximumFractionDigits: 2 }); }
function tf(key, vars) {
  let s = t(key);
  if (vars) Object.keys(vars).forEach((k) => { s = s.split('{' + k + '}').join(String(vars[k])); });
  return s;
}

// S221b: liczba mebli w zakresie — grupy mebli + pojedyncze (niezgrupowane) elementy.
function furnitureCount(scope) {
  const scopeSet = store.scopeIds ? store.scopeIds(scope) : null;
  const els = (store.state.elements || []).filter((e) => e && !e.light && (!scopeSet || scopeSet.has(e.id)));
  const groups = new Set();
  let loose = 0;
  els.forEach((e) => { if (e.groupId) groups.add(e.groupId); else loose += 1; });
  return groups.size + loose;
}

function roomLabel(opts, scope) {
  // S221b: przy jednym meblu pomieszczenie nie ma znaczenia — bez wymiarów pokoju w nagłówku.
  if (furnitureCount(scope) <= 1) return '';
  if (opts && opts.room != null) return String(opts.room);
  const r = store.room || {};
  if (r.width && r.depth && r.height) return r.width + ' × ' + r.depth + ' × ' + r.height + ' mm';
  return '';
}

// S217: skróty oklejanych krawędzi (G/D/L/P w PL, T/B/L/R w EN) + kolor/okleina.
const EDGE_SIDES = ['top', 'bottom', 'left', 'right'];
function edgeInfo(eb, matName) {
  const b = eb || {};
  const sides = EDGE_SIDES.filter((k) => !!b[k]);
  const codes = sides.map((k) => t('shop.market.edge.' + k));
  const color = b.color ? String(b.color) : (matName ? String(matName) : '');
  const none = t('shop.market.edgesNone');
  return {
    sides,
    key: sides.length ? (codes.join('/') + '|' + color) : 'none',
    text: sides.length ? codes.join(', ') : none,
    color: sides.length ? color : ''
  };
}

// S217: kierunek usłojenia z formatki (grainDir: 90 = pion, 0 = poziom, null = płyta jednolita).
function grainInfo(p) {
  const dir = (p && (p.grainDir === 90 || p.grainDir === 0)) ? p.grainDir : null;
  const label = dir === 90 ? t('shop.market.grainV') : (dir === 0 ? t('shop.market.grainH') : t('shop.market.grainNone'));
  return { dir, key: dir == null ? 'n' : String(dir), label };
}

// S217: pozycja listy zakupów bez cen. Wymiary wyciągamy z nazwy (np. AGD „(600×600×560 mm)").
function itemRow(it) {
  let name = String(it.name || '');
  let dims = '—';
  const m = name.match(/\((\d+(?:\.\d+)?×\d+(?:\.\d+)?(?:×\d+(?:\.\d+)?)?)\s*mm\)/);
  if (m) { dims = m[1]; name = name.replace(m[0], '').replace(/\s+/g, ' ').trim(); }
  return {
    kind: 'item',
    name,
    type: it.sku ? String(it.sku) : '—',
    dims,
    qty: Number(it.qty) || 0,
    unit: String(it.unit || '')
  };
}

function dimsSort(a, b) {
  const pa = String(a.dims || '').split('×').map(Number);
  const pb = String(b.dims || '').split('×').map(Number);
  return (pb[0] || 0) - (pa[0] || 0) || (pb[1] || 0) - (pa[1] || 0) || String(a.dims).localeCompare(String(b.dims));
}

// S221: druga strona karty — miniatury formatek (P#) i miniaturowy rzut mebla (izometryczny schemat).
function n1(v) { return Math.round((Number(v) || 0) * 10) / 10; }
function svgEscape(s) { return store.escapeHtml(String(s == null ? '' : s)); }
const ISO_C = Math.cos(Math.PI / 6);
const ISO_S = Math.sin(Math.PI / 6);
function isoProj(x, y, z) { return [(x - z) * ISO_C, (x + z) * ISO_S - y]; }

// Lekki AABB elementu (bez importu modelu 3D/three): wymiary lokalne + obrót Euler XYZ.
function localDims(el) {
  if (!el) return { w: 0, h: 0, d: 0 };
  if (el.type === 'panel' || el.type === 'door') return { w: Number(el.width) || 0, h: Number(el.height) || 0, d: Number(el.thickness) || 18 };
  if (el.type === 'drawer') return { w: Number(el.width) || 0, h: Number(el.height) || 0, d: Number(el.depth) || 0 };
  if (el.type === 'frame') return { w: Number(el.width) || 0, h: Number(el.height) || 0, d: Number(el.depth) || 18 };
  if (el.type === 'leg') { const dd = Number(el.diameter) || 40; return { w: dd, h: Number(el.height) || 100, d: dd }; }
  return { w: Number(el.width) || 0, h: Number(el.height) || 0, d: Number(el.depth) || 0 };
}
function elBox(el) {
  const { w, h, d } = localDims(el);
  if (!(w > 0) && !(h > 0) && !(d > 0)) return null;
  const tr = (el && el.transform) || {};
  const tx = Number(tr.x) || 0, ty = Number(tr.y) || 0, tz = Number(tr.z) || 0;
  const a = Math.cos(tr.rx || 0), b = Math.sin(tr.rx || 0);
  const c = Math.cos(tr.ry || 0), dd = Math.sin(tr.ry || 0);
  const e = Math.cos(tr.rz || 0), f = Math.sin(tr.rz || 0);
  // R = Rx·Ry·Rz (Euler 'XYZ'), jak w Three.js
  const m = [c * e, -c * f, dd, a * f + b * e * dd, a * e - b * f * dd, -b * c, b * f - a * e * dd, b * e + a * f * dd, a * c];
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const vx = sx * w / 2, vy = sy * h / 2, vz = sz * d / 2;
    const x = m[0] * vx + m[1] * vy + m[2] * vz + tx;
    const y = m[3] * vx + m[4] * vy + m[5] * vz + ty;
    const z = m[6] * vx + m[7] * vy + m[8] * vz + tz;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  return { min: { x: minX, y: minY, z: minZ }, max: { x: maxX, y: maxY, z: maxZ }, size: { x: maxX - minX, y: maxY - minY, z: maxZ - minZ } };
}

// Miniatura jednej formatki w skali 1:1 w układzie płyty (mm), dopasowana przez viewBox.
// Gruba linia = oklejona krawędź, strzałka = usłojenie, kreska = wycięcie, kropki = otwory.
function panelThumbSVG(p) {
  const w = Number(p.w) || 0, h = Number(p.h) || 0;
  if (!(w > 0) || !(h > 0)) return '';
  const maxD = Math.max(w, h);
  const pad = maxD * 0.05;
  const vbW = w + 2 * pad, vbH = h + 2 * pad;
  let s = '<svg class="mc-mini-svg" viewBox="' + n1(-pad) + ' ' + n1(-pad) + ' ' + n1(vbW) + ' ' + n1(vbH) + '" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + svgEscape(p.nr + ' ' + p.name) + '">';
  s += '<rect x="0" y="0" width="' + n1(w) + '" height="' + n1(h) + '" fill="#ffffff" stroke="#000000" stroke-width="1" vector-effect="non-scaling-stroke"/>';
  // usłojenie (strzałka pozioma/pionowa)
  if (p.grainDir === 0 || p.grainDir === 90) {
    const ah = maxD * 0.05;
    if (p.grainDir === 0) {
      const y = h / 2, x0 = w * 0.16, x1 = w * 0.84;
      s += '<line x1="' + n1(x0) + '" y1="' + n1(y) + '" x2="' + n1(x1) + '" y2="' + n1(y) + '" stroke="#555555" stroke-width="0.8" vector-effect="non-scaling-stroke"/>';
      s += '<path d="M' + n1(x0) + ' ' + n1(y) + ' L' + n1(x0 + ah) + ' ' + n1(y - ah * 0.55) + ' L' + n1(x0 + ah) + ' ' + n1(y + ah * 0.55) + ' Z" fill="#555555"/>';
      s += '<path d="M' + n1(x1) + ' ' + n1(y) + ' L' + n1(x1 - ah) + ' ' + n1(y - ah * 0.55) + ' L' + n1(x1 - ah) + ' ' + n1(y + ah * 0.55) + ' Z" fill="#555555"/>';
    } else {
      const x = w / 2, y0 = h * 0.84, y1 = h * 0.16;
      s += '<line x1="' + n1(x) + '" y1="' + n1(y0) + '" x2="' + n1(x) + '" y2="' + n1(y1) + '" stroke="#555555" stroke-width="0.8" vector-effect="non-scaling-stroke"/>';
      s += '<path d="M' + n1(x) + ' ' + n1(y0) + ' L' + n1(x - ah * 0.55) + ' ' + n1(y0 - ah) + ' L' + n1(x + ah * 0.55) + ' ' + n1(y0 - ah) + ' Z" fill="#555555"/>';
      s += '<path d="M' + n1(x) + ' ' + n1(y1) + ' L' + n1(x - ah * 0.55) + ' ' + n1(y1 + ah) + ' L' + n1(x + ah * 0.55) + ' ' + n1(y1 + ah) + ' Z" fill="#555555"/>';
    }
  }
  // wycięcia (np. zlew / płyta)
  (p.cutouts || []).forEach((c) => {
    if (!(c.w > 0) || !(c.d > 0)) return;
    const x0 = c.x - c.w / 2, y0 = h - (c.front + c.d);
    s += '<rect class="mc-mini-cut" x="' + n1(x0) + '" y="' + n1(y0) + '" width="' + n1(c.w) + '" height="' + n1(c.d) + '" fill="#ffffff" stroke="#333333" stroke-width="0.8" stroke-dasharray="2 1.5" vector-effect="non-scaling-stroke"/>';
  });
  // otwory (widok lica; Y płyty od dołu → Y SVG od góry)
  const rh = Math.max(maxD * 0.016, 1);
  (p.holes || []).forEach((ho) => {
    const r = Math.max(rh, (Number(ho.dia) || 0) / 2);
    s += '<circle class="mc-mini-hole" cx="' + n1(ho.x) + '" cy="' + n1(h - ho.y) + '" r="' + n1(r) + '" fill="#000000"/>';
  });
  // oklejone krawędzie (gruba linia)
  const sides = (p.edges && p.edges.sides) || [];
  const sw = 2.4;
  if (sides.indexOf('top') >= 0) s += '<line class="mc-mini-edge" x1="0" y1="0" x2="' + n1(w) + '" y2="0" stroke="#000000" stroke-width="' + sw + '" vector-effect="non-scaling-stroke"/>';
  if (sides.indexOf('bottom') >= 0) s += '<line class="mc-mini-edge" x1="0" y1="' + n1(h) + '" x2="' + n1(w) + '" y2="' + n1(h) + '" stroke="#000000" stroke-width="' + sw + '" vector-effect="non-scaling-stroke"/>';
  if (sides.indexOf('left') >= 0) s += '<line class="mc-mini-edge" x1="0" y1="0" x2="0" y2="' + n1(h) + '" stroke="#000000" stroke-width="' + sw + '" vector-effect="non-scaling-stroke"/>';
  if (sides.indexOf('right') >= 0) s += '<line class="mc-mini-edge" x1="' + n1(w) + '" y1="0" x2="' + n1(w) + '" y2="' + n1(h) + '" stroke="#000000" stroke-width="' + sw + '" vector-effect="non-scaling-stroke"/>';
  s += '</svg>';
  return s;
}

function panelMiniHTML(p) {
  const esc = store.escapeHtml;
  const dims = p.w + '×' + p.h + '×' + p.t + ' mm';
  const sub = [];
  sub.push(esc(p.mat || '—'));
  if (p.grainDir === 0 || p.grainDir === 90) {
    sub.push(esc(t('shop.market.grainShort') + ': ' + (p.grainDir === 90 ? t('shop.market.grainV') : t('shop.market.grainH'))));
  }
  const edges = p.edges;
  if (edges && edges.sides && edges.sides.length) {
    const colorTxt = (edges.color && edges.color !== p.mat) ? (' · ' + edges.color) : '';
    sub.push(esc(t('shop.market.edgesShort') + ': ' + edges.text + colorTxt));
  } else {
    sub.push(esc(t('shop.market.edgesShort') + ': ' + t('shop.market.edgesNone')));
  }
  return '<figure class="mc-mini" data-panel="' + esc(p.nr) + '">' + panelThumbSVG(p) +
    '<figcaption><b class="mc-mini-nr">' + esc(p.nr) + '</b> <span class="mc-mini-name">' + esc(p.name || t('shop.market.panel')) + '</span>' +
    '<span class="mc-mini-dim">' + esc(dims) + '</span><span class="mc-mini-sub">' + sub.join(' · ') + '</span></figcaption></figure>';
}

// Miniaturowy rzut izometryczny mebla (czysty SVG, czarno-biały schemat): bryły elementów + etykiety P#.
function renderPlanSVG(plan) {
  const items = (plan && plan.items) || [];
  if (!items.length) return '';
  const faces = [];
  items.forEach((it) => {
    const x0 = it.min.x, x1 = it.max.x, y0 = it.min.y, y1 = it.max.y, z0 = it.min.z, z1 = it.max.z;
    const addFace = (pts, shade) => {
      const pr = pts.map((q) => isoProj(q[0], q[1], q[2]));
      let depth = 0;
      pts.forEach((q) => { depth += q[0] + q[1] + q[2]; });
      faces.push({ pts: pr, depth: depth / 4, shade });
    };
    addFace([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], '#e6e6e6'); // +X (bok)
    addFace([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], '#ffffff'); // +Y (góra)
    addFace([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], '#f2f2f2'); // +Z (przód)
  });
  faces.sort((a, b) => a.depth - b.depth);
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  faces.forEach((f) => f.pts.forEach((q) => {
    if (q[0] < minx) minx = q[0]; if (q[0] > maxx) maxx = q[0];
    if (q[1] < miny) miny = q[1]; if (q[1] > maxy) maxy = q[1];
  }));
  if (!isFinite(minx)) return '';
  const W = Math.max(1, maxx - minx), H = Math.max(1, maxy - miny);
  const VW = 480, MAXH = 250, padX = 30, padY = 26;
  const scale = Math.min((VW - 2 * padX) / W, (MAXH - 2 * padY) / H);
  const VH = Math.max(120, Math.round(H * scale + 2 * padY));
  const ox = (VW - W * scale) / 2 - minx * scale;
  const oy = (VH - H * scale) / 2 - miny * scale;
  const T = (q) => [q[0] * scale + ox, q[1] * scale + oy];
  let s = '<svg class="mc-plan-svg" viewBox="0 0 ' + VW + ' ' + VH + '" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + svgEscape(t('shop.market.sec.plan')) + '">';
  s += '<rect x="0" y="0" width="' + VW + '" height="' + VH + '" fill="#ffffff"/>';
  faces.forEach((f) => {
    const pts = f.pts.map(T).map((q) => n1(q[0]) + ',' + n1(q[1])).join(' ');
    s += '<polygon points="' + pts + '" fill="' + f.shade + '" stroke="#000000" stroke-width="0.9" stroke-linejoin="round"/>';
  });
  // Etykiety P# z unikaniem nakładania (linia prowadząca + biała plakietka).
  const labels = [];
  items.forEach((it) => {
    if (!it.label) return;
    const c = [(it.min.x + it.max.x) / 2, (it.min.y + it.max.y) / 2, (it.min.z + it.max.z) / 2];
    const a = T(isoProj(c[0], c[1], c[2]));
    labels.push({ anchor: a, text: it.label, w: 10 + it.label.length * 6.8, h: 16, priority: it.size.x * it.size.y * it.size.z });
  });
  labels.sort((a, b) => b.priority - a.priority);
  const placed = [];
  const OFFS = [[0, 0], [0, -17], [0, 17], [26, 0], [-26, 0], [20, -17], [-20, -17], [20, 17], [-20, 17], [0, -34], [0, 34], [40, 0], [-40, 0], [34, -30], [-34, -30], [34, 30], [-34, 30], [0, -52], [0, 52], [58, 0], [-58, 0]];
  const overlap = (a, b) => {
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return (w > 0 && h > 0) ? w * h : 0;
  };
  let labelsSvg = '';
  labels.forEach((it) => {
    let best = null, bestOv = Infinity;
    for (const off of OFFS) {
      const r = { x: it.anchor[0] + off[0] - it.w / 2, y: it.anchor[1] + off[1] - it.h / 2, w: it.w, h: it.h };
      if (r.x < 4 || r.y < 4 || r.x + r.w > VW - 4 || r.y + r.h > VH - 4) continue;
      let ov = 0;
      for (const p of placed) ov += overlap(r, p);
      if (ov < bestOv) { bestOv = ov; best = r; }
      if (ov === 0) break;
    }
    if (!best) {
      best = { x: Math.min(Math.max(4, it.anchor[0] - it.w / 2), VW - it.w - 4), y: Math.min(Math.max(4, it.anchor[1] - it.h / 2), VH - it.h - 4), w: it.w, h: it.h };
    }
    placed.push(best);
    const cx = best.x + best.w / 2, cy = best.y + best.h / 2;
    if (Math.hypot(cx - it.anchor[0], cy - it.anchor[1]) > 9) {
      labelsSvg += '<line x1="' + n1(it.anchor[0]) + '" y1="' + n1(it.anchor[1]) + '" x2="' + n1(cx) + '" y2="' + n1(cy) + '" stroke="#555555" stroke-width="0.8"/>';
    }
    labelsSvg += '<circle cx="' + n1(it.anchor[0]) + '" cy="' + n1(it.anchor[1]) + '" r="1.6" fill="#000000"/>';
    labelsSvg += '<rect x="' + n1(best.x) + '" y="' + n1(best.y) + '" width="' + n1(best.w) + '" height="' + best.h + '" rx="2" fill="#ffffff" stroke="#000000" stroke-width="1"/>';
    labelsSvg += '<text x="' + n1(cx) + '" y="' + n1(cy + 3.8) + '" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="11" font-weight="700" fill="#000000">' + svgEscape(it.text) + '</text>';
  });
  s += labelsSvg;
  s += '</svg>';
  return s;
}

function planCaption(p) {
  const esc = store.escapeHtml;
  const dims = tf('shop.market.plan.dims', { w: p.w, h: p.h, d: p.d });
  return '<figcaption><b>' + esc(p.name) + '</b> · ' + esc(dims) + '</figcaption>';
}

function marketPage2HTML(d) {
  const esc = store.escapeHtml;
  if (!d.panels.length && !d.plans.length) return '';
  let html = '<div class="mc-page2" data-page="2">';
  if (d.panels.length) {
    html += '<section class="mc-mini-sec" data-sec="panels">';
    html += '<h2>' + esc(t('shop.market.sec.panels')) + '</h2>';
    html += '<p class="mc-note">' + esc(t('shop.market.panels.note')) + '</p>';
    html += '<div class="mc-mini-grid">';
    d.panels.forEach((p) => { html += panelMiniHTML(p); });
    html += '</div></section>';
  }
  if (d.plans.length) {
    html += '<section class="mc-plan-sec" data-sec="plan">';
    html += '<h2>' + esc(t('shop.market.sec.plan')) + '</h2>';
    html += '<p class="mc-note">' + esc(t('shop.market.plan.note')) + '</p>';
    html += '<div class="mc-plan-grid">';
    d.plans.forEach((pl, i) => {
      html += '<figure class="mc-plan" data-plan="' + i + '">' + renderPlanSVG(pl) + planCaption(pl) + '</figure>';
    });
    html += '</div></section>';
  }
  html += '</div>';
  return html;
}

export function computeMarketCard(scope, opts) {
  const o = opts || {};
  const shop = computeShopping(scope, { boardMode: 'cut' });
  const groupById = new Map((shop.groups || []).map((g) => [g.id, g]));
  const groupItems = (id) => (groupById.get(id) ? groupById.get(id).items : []);

  // 1) Płyty — formatki do cięcia. Agregacja: materiał + grubość + wymiar + usłojenie + okleina.
  const boardRows = [];
  const boardMap = new Map();
  const panels = cut.collectPanels(scope);
  panels.forEach((p) => {
    const w = Math.round(Number(p.w) || 0), h = Math.round(Number(p.h) || 0);
    if (!(w > 0) || !(h > 0)) return;
    const th = Math.round(Number(p.t) || 18);
    const matName = String(p.mat || '—');
    const g = grainInfo(p);
    const e = edgeInfo(p.edgeBanding, matName);
    const key = [p.matId || matName, th, w, h, g.key, e.key].join('|');
    let row = boardMap.get(key);
    if (!row) {
      row = {
        kind: 'board',
        name: '',
        names: [],
        type: th + ' mm · ' + matName,
        dims: w + '×' + h,
        qty: 0,
        unit: t('shop.unit.pcs'),
        grain: g.label,
        grainKey: g.key,
        edges: e.text,
        edgeColor: e.color,
        edgeKey: e.key
      };
      boardMap.set(key, row);
      boardRows.push(row);
    }
    if (p.name && row.names.indexOf(String(p.name)) < 0) row.names.push(String(p.name));
    row.qty += 1;
  });
  boardRows.forEach((r) => {
    r.name = r.names.length ? r.names.join(', ') : t('shop.market.panel');
    r.edgesText = (r.edgeColor && r.edges !== t('shop.market.edgesNone')) ? (r.edges + ' · ' + r.edgeColor) : r.edges;
    delete r.names;
    delete r.grainKey;
    delete r.edgeKey;
  });
  boardRows.sort((a, b) => a.type.localeCompare(b.type, 'pl') || dimsSort(a, b) || String(a.edges).localeCompare(String(b.edges)));

  // Fallback: płyty z listy zakupów, gdy brak formatek (np. same ramy / pozycje poza rozkrojem).
  if (!boardRows.length) {
    groupItems('boards').forEach((it) => {
      const row = itemRow(it);
      row.kind = 'board';
      row.type = '—';
      row.dims = it.note ? String(it.note) : '—';
      row.grain = t('shop.market.grainNone');
      row.edges = t('shop.market.edgesNone');
      row.edgeColor = '';
      row.edgesText = row.edges;
      boardRows.push(row);
    });
  }

  // 2) Okucia + plecy HDF/MDF (plecy trafiają do sekcji Płyty).
  const backName = t('shop.item.back');
  const fittingRows = [];
  const backRows = [];
  groupItems('fittings').forEach((it) => {
    if (!it.sku && it.name === backName) {
      backRows.push({
        kind: 'back',
        name: String(it.name),
        type: t('shop.market.backType'),
        dims: '—',
        qty: Number(it.qty) || 0,
        unit: String(it.unit || ''),
        grain: t('shop.market.grainNone'),
        edges: t('shop.market.edgesNone'),
        edgeColor: '',
        edgesText: t('shop.market.edgesNone')
      });
    } else {
      fittingRows.push(itemRow(it));
    }
  });
  backRows.forEach((r) => boardRows.push(r));

  // 3) Akcesoria / AGD.
  const accRows = [];
  groupItems('agd').forEach((it) => accRows.push(itemRow(it)));
  groupItems('accessories').forEach((it) => accRows.push(itemRow(it)));

  // 4) Inne — okleina oraz nieznane grupy.
  const otherRows = [];
  groupItems('edging').forEach((it) => otherRows.push(itemRow(it)));
  (shop.groups || []).forEach((g) => {
    if (['boards', 'edging', 'fittings', 'agd', 'accessories'].indexOf(g.id) >= 0) return;
    (g.items || []).forEach((it) => otherRows.push(itemRow(it)));
  });

  const defs = [
    ['boards', 'shop.market.sec.boards', boardRows, 'boards'],
    ['fittings', 'shop.market.sec.fittings', fittingRows, 'items'],
    ['acc', 'shop.market.sec.acc', accRows, 'items'],
    ['other', 'shop.market.sec.other', otherRows, 'items']
  ];
  const sections = [];
  defs.forEach(([id, labelKey, rows, table]) => {
    if (!rows.length) return;
    sections.push({ id, label: t(labelKey), rows, table });
  });

  // S221: dane drugiej strony — miniatury formatek + miniaturowy rzut mebla (oznaczone P#).
  const elById = new Map((store.state.elements || []).map((e) => [e && e.id, e]));
  const scopeSet = store.scopeIds ? store.scopeIds(scope) : null;
  const panelThumbs = panels.map((p) => {
    const el = elById.get(p.elId);
    const cutList = el ? ((Array.isArray(el.cutouts) && el.cutouts.length) ? el.cutouts : (el.cutout ? [el.cutout] : [])) : [];
    return {
      kind: 'panelThumb',
      nr: p.nr,
      name: p.name,
      w: p.w,
      h: p.h,
      t: p.t,
      mat: p.mat,
      grainDir: p.grainDir,
      edges: p.edgeBanding ? edgeInfo(p.edgeBanding, p.mat) : { sides: [], key: 'none', text: t('shop.market.edgesNone'), color: '' },
      cutouts: cutList.map((c) => ({ x: Number(c.x) || 0, front: Number(c.front) || 0, w: Number(c.w) || 0, d: Number(c.d) || 0, r: Number(c.r) || 0, type: c.type || 'custom' })),
      holes: []
    };
  });
  const nrByEl = new Map();
  panels.forEach((p) => {
    if (!p.elId) return;
    const arr = nrByEl.get(p.elId) || [];
    arr.push(p.nr);
    nrByEl.set(p.elId, arr);
  });
  const planGroups = new Map();
  (store.state.elements || []).forEach((el) => {
    if (!el) return;
    if (scopeSet && !scopeSet.has(el.id)) return;
    if (el.light) return;
    if (el.type !== 'panel' && el.type !== 'door' && el.type !== 'drawer' && el.type !== 'frame' && el.type !== 'leg') return;
    const b = elBox(el);
    if (!b) return;
    if (b.size.x < 0.5 && b.size.y < 0.5 && b.size.z < 0.5) return;
    const key = el.groupId || 'ungrouped';
    let g = planGroups.get(key);
    if (!g) {
      const grp = (store.state.groups || []).find((x) => x && x.id === key);
      g = { key, name: (grp && grp.name) || (key === 'ungrouped' ? t('shop.market.plan.furniture') : (el.name || t('shop.market.plan.furniture'))), items: [] };
      planGroups.set(key, g);
    }
    const nrs = nrByEl.get(el.id) || [];
    g.items.push({
      nr: nrs.length ? nrs[0] : '',
      label: nrs.length ? (nrs.length > 1 ? nrs[0] + '–' + nrs[nrs.length - 1] : nrs[0]) : '',
      type: el.type,
      min: { x: b.min.x, y: b.min.y, z: b.min.z },
      max: { x: b.max.x, y: b.max.y, z: b.max.z },
      size: { x: b.size.x, y: b.size.y, z: b.size.z }
    });
  });
  const plans = [];
  planGroups.forEach((g) => {
    if (!g.items.length) return;
    let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    g.items.forEach((it) => {
      if (it.min.x < minX) minX = it.min.x; if (it.max.x > maxX) maxX = it.max.x;
      if (it.min.y < minY) minY = it.min.y; if (it.max.y > maxY) maxY = it.max.y;
      if (it.min.z < minZ) minZ = it.min.z; if (it.max.z > maxZ) maxZ = it.max.z;
    });
    plans.push({ name: g.name, w: Math.round(maxX - minX), h: Math.round(maxY - minY), d: Math.round(maxZ - minZ), items: g.items });
  });

  return {
    title: t('shop.market.head'),
    date: o.date || new Date().toISOString().slice(0, 10),
    project: o.project != null ? String(o.project) : ((store.state && store.state.name) || ''),
    room: roomLabel(o, scope),
    legend: tf('shop.market.legend'),
    sections,
    panels: panelThumbs,
    plans
  };
}

function checkCell(label) {
  return '<td class="mc-c-chk"><label class="mc-chk-wrap"><input type="checkbox" class="mc-chk" aria-label="' + label + '"><span class="mc-box" aria-hidden="true">☐</span></label></td>';
}

export function marketCardBodyHTML(scope, opts) {
  const d = computeMarketCard(scope, opts);
  const esc = store.escapeHtml;
  let html = '<div class="sheet market-card">';
  html += '<h1>' + esc(d.title) + '</h1>';
  const meta = [];
  if (d.date) meta.push('<b>' + esc(t('shop.market.date')) + ':</b> ' + esc(d.date));
  if (d.project) meta.push('<b>' + esc(t('shop.market.project')) + ':</b> ' + esc(d.project));
  if (d.room) meta.push('<b>' + esc(t('shop.market.room')) + ':</b> ' + esc(d.room));
  if (meta.length) html += '<p class="mc-meta">' + meta.join(' &nbsp;·&nbsp; ') + '</p>';
  if (!d.sections.length) {
    html += '<p class="mc-empty">' + esc(t('shop.market.empty')) + '</p></div>';
    return html;
  }
  html += '<p class="mc-legend"><b>' + esc(t('shop.market.legendTitle')) + ':</b> ' + esc(d.legend) + '</p>';
  d.sections.forEach((sec) => {
    const isBoards = sec.table === 'boards';
    html += '<section class="mc-sec" data-sec="' + esc(sec.id) + '">';
    html += '<h2>' + esc(sec.label) + '</h2>';
    html += '<table class="mc-table ' + (isBoards ? 'mc-table-boards' : 'mc-table-items') + '"><thead><tr>' +
      '<th class="mc-c-chk"><span class="mc-box" aria-hidden="true">☐</span></th>' +
      '<th class="mc-c-name">' + esc(t('shop.market.col.item')) + '</th>' +
      '<th class="mc-c-type">' + esc(isBoards ? t('shop.market.col.type') : t('shop.market.col.sku')) + '</th>' +
      '<th class="mc-c-dims">' + esc(t('shop.market.col.dims')) + '</th>' +
      (isBoards
        ? '<th class="mc-c-qty">' + esc(t('shop.market.col.qty')) + '</th>' +
          '<th class="mc-c-grain">' + esc(t('shop.market.col.grain')) + '</th>' +
          '<th class="mc-c-edges">' + esc(t('shop.market.col.edges')) + '</th>'
        : '<th class="mc-c-qty">' + esc(t('shop.market.col.qty')) + '</th>') +
      '</tr></thead><tbody>';
    sec.rows.forEach((r) => {
      const qtyText = qtyFmt(r.qty) + (r.unit ? ' ' + r.unit : '');
      const label = r.name + (r.dims && r.dims !== '—' ? ' ' + r.dims : '') + (r.type && r.type !== '—' ? ' — ' + r.type : '');
      html += '<tr class="mc-row" data-row="' + esc(sec.id) + '">' +
        checkCell(esc(label)) +
        '<td class="mc-c-name">' + esc(r.name || '—') + '</td>' +
        '<td class="mc-c-type">' + esc(r.type || '—') + '</td>' +
        '<td class="mc-c-dims">' + esc(r.dims || '—') + '</td>' +
        '<td class="mc-c-qty mc-num">' + esc(qtyText) + '</td>' +
        (isBoards
          ? '<td class="mc-c-grain">' + esc(r.grain || '—') + '</td>' +
            '<td class="mc-c-edges">' + esc(r.edgesText || r.edges || t('shop.market.edgesNone')) + '</td>'
          : '') +
        '</tr>';
    });
    html += '</tbody></table></section>';
  });
  html += '<p class="mc-foot">' + esc(t('shop.market.foot')) + '</p>';
  html += marketPage2HTML(d);
  html += '</div>';
  return html;
}

export function marketCardCSS() {
  return [
    '.market-card{font-family:Arial,Helvetica,sans-serif;color:#000;background:#fff;font-size:11pt;line-height:1.18;width:210mm;max-width:100%;margin:0 auto;padding:10mm;box-sizing:border-box}',
    '.market-card *{box-sizing:border-box}',
    '.market-card h1{font-size:16pt;line-height:1.15;margin:0 0 1.5mm;font-weight:700}',
    '.market-card .mc-meta{font-size:10pt;margin:0 0 1.5mm}',
    '.market-card .mc-legend{font-size:9pt;margin:0 0 3mm;padding:1mm 2mm;border:0.6pt solid #555}',
    '.market-card .mc-sec{margin:0 0 3mm}',
    '.market-card h2{font-size:12pt;margin:0 0 1mm;padding-bottom:0.8mm;border-bottom:1.2pt solid #000;page-break-after:avoid;break-after:avoid}',
    '.market-card table.mc-table{width:100%;border-collapse:collapse;font-size:10pt;margin:0}',
    '.market-card .mc-table th,.market-card .mc-table td{border:0;border-bottom:0.5pt solid #555;padding:0.8mm 1.2mm;text-align:left;vertical-align:top;background:#fff;color:#000}',
    '.market-card .mc-table thead th{border-bottom:1pt solid #000;font-weight:700;font-size:8pt;text-transform:uppercase;letter-spacing:.02em;white-space:nowrap;padding-top:0.5mm;padding-bottom:0.5mm}',
    '.market-card .mc-table tbody tr:last-child td{border-bottom:1pt solid #000}',
    '.market-card .mc-c-chk{width:7mm;text-align:center}',
    '.market-card .mc-table-boards .mc-c-name{width:22%}',
    '.market-card .mc-table-boards .mc-c-type{width:19%}',
    '.market-card .mc-table-boards .mc-c-dims{width:13%;white-space:nowrap}',
    '.market-card .mc-table-boards .mc-c-qty{width:8%}',
    '.market-card .mc-table-boards .mc-c-grain{width:11%}',
    '.market-card .mc-table-boards .mc-c-edges{width:20%}',
    '.market-card .mc-table-items .mc-c-name{width:44%}',
    '.market-card .mc-table-items .mc-c-type{width:22%}',
    '.market-card .mc-table-items .mc-c-dims{width:16%;white-space:nowrap}',
    '.market-card .mc-table-items .mc-c-qty{width:11%}',
    '.market-card .mc-num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}',
    '.market-card .mc-box{font-size:15pt;line-height:1;display:inline-block;font-family:"Segoe UI Symbol","Arial Unicode MS",Arial,sans-serif}',
    '.market-card .mc-chk-wrap{display:inline-flex;align-items:center;justify-content:center;cursor:pointer;position:relative;min-width:6mm;min-height:6mm}',
    '.market-card .mc-chk{position:absolute;opacity:0;width:1px;height:1px;margin:0}',
    '.market-card .mc-chk:checked+.mc-box{font-size:0}',
    '.market-card .mc-chk:checked+.mc-box::before{content:"☑";font-size:15pt}',
    '.market-card .mc-chk:focus-visible+.mc-box{outline:2px solid #000;outline-offset:1px}',
    '.market-card .mc-foot{font-size:8.5pt;margin:2mm 0 0;border-top:0.6pt solid #555;padding-top:1mm}',
    '.market-card .mc-empty{font-size:11pt;padding:4mm 0}',
    '.market-card .mc-page2{page-break-before:always;break-before:page;margin:0}',
    '.market-card .mc-note{font-size:8pt;line-height:1.25;color:#333;margin:0 0 2mm}',
    '.market-card .mc-mini-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:1.6mm}',
    '.market-card .mc-mini{margin:0;padding:1mm;border:0.5pt solid #888;background:#fff;min-width:0;page-break-inside:avoid;break-inside:avoid}',
    '.market-card .mc-mini-svg{display:block;width:100%;height:18mm}',
    '.market-card .mc-mini figcaption{font-size:7.2pt;line-height:1.2;margin-top:0.8mm;overflow-wrap:anywhere}',
    '.market-card .mc-mini-nr{font-weight:700;font-size:8pt}',
    '.market-card .mc-mini-dim{float:right;white-space:nowrap;margin-left:0.8mm}',
    '.market-card .mc-mini-sub{display:block;color:#222}',
    '.market-card .mc-plan-sec{margin-top:4mm}',
    '.market-card .mc-plan-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(80mm,1fr));gap:3mm}',
    '.market-card .mc-plan{margin:0;min-width:0;page-break-inside:avoid;break-inside:avoid}',
    '.market-card .mc-plan-svg{display:block;width:100%;height:auto;max-height:95mm}',
    '.market-card .mc-plan figcaption{font-size:8pt;text-align:center;margin-top:0.6mm}',
    '.market-card tr,.market-card thead{page-break-inside:avoid;break-inside:avoid}',
    '.market-card .mc-sec{page-break-inside:auto;break-inside:auto}',
    '.mc-doc{margin:0;background:#e9e9e9}',
    '.mc-doc .mc-toolbar{position:sticky;top:0;z-index:2;display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 14px;background:#fff;border-bottom:1px solid #bbb;font-family:Arial,Helvetica,sans-serif;font-size:14px}',
    '.mc-doc .mc-toolbar button{font-size:16px;font-weight:700;padding:10px 18px;min-height:44px;cursor:pointer}',
    '.mc-doc .mc-toolbar span{color:#333}',
    '.mc-doc .market-card{margin:12px auto;box-shadow:0 1px 8px rgba(0,0,0,.25)}',
    '@media screen and (max-width:700px){.market-card{padding:4mm;font-size:10pt}.market-card table.mc-table{font-size:9pt}.market-card .mc-table th,.market-card .mc-table td{padding:1mm .8mm}.market-card .mc-table-boards .mc-c-name,.market-card .mc-table-boards .mc-c-type{width:auto}}',
    '@media print{.no-print{display:none!important}.mc-doc{background:#fff!important}.mc-doc .mc-toolbar{display:none!important}.mc-doc .market-card,.market-card{width:auto!important;max-width:none!important;margin:0!important;padding:0!important;box-shadow:none!important;background:#fff!important;color:#000!important}.market-card .mc-table th,.market-card .mc-table td{background:#fff!important;color:#000!important}}'
  ].join('\n');
}

export function ensureMarketCardStyle(doc) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d || !d.getElementById || !d.head) return false;
  if (d.getElementById('market-card-style')) return false;
  const st = d.createElement('style');
  st.id = 'market-card-style';
  st.textContent = marketCardCSS();
  d.head.appendChild(st);
  return true;
}

export function marketCardHTML(scope, opts) {
  const o = opts || {};
  const lang = getLang() === 'en' ? 'en' : 'pl';
  const d = computeMarketCard(scope, o);
  const esc = store.escapeHtml;
  const title = tf('shop.market.head') + (d.project ? ' — ' + d.project : '');
  let html = '<!doctype html><html lang="' + lang + '"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + esc(title) + '</title><style>' + marketCardCSS() + '\n@page{size:A4;margin:10mm}</style></head><body class="mc-doc">';
  html += '<div class="mc-toolbar no-print"><button type="button" onclick="window.print()">' + esc(t('shop.print')) + '</button><span>' + esc(t('shop.market.hint')) + '</span></div>';
  html += marketCardBodyHTML(scope, o);
  html += '</body></html>';
  return html;
}
