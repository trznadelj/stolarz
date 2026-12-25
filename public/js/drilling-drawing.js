// S163: rysunek warsztatowy płyty z otworami i wymiarami inline (styl CAD).
// Czyste SVG (bez DOM/three.js) — wspólne dla instrukcji składania (HTML) i PDF (mono).
// Układ płyty: X od lewej, Y od dołu (mm); faceSign +1 = lico, -1 = rewers (widok od tyłu = lustro X).

const DIM_FS = 13;
const LAB_FS = 11.5;
const TITLE_FS = 20;
const SIDE_FS = 14;
const LEG_FS = 11.5;
const DIM_GAP = 30;
const DIM_BASE = 24;
const MAX_PANEL_W = 700;
const MAX_PANEL_H = 900;

const TYPE_ORDER = [
  'confirmat-face', 'confirmat-edge', 'eccentric-cam', 'eccentric-face', 'eccentric-tunnel',
  'through-face', 'through-edge', 'hinge-cup', 'hinge-screw', 'hinge-plate',
  'hinge-plate-10', 'hinge-clamp', 'handle', 'runner', 'dowel', 'groove', 'cutout', 'system32'
];
const EDGE_KEYS = ['top', 'bottom', 'left', 'right'];

let UID = 0;

function r1(v) { const n = Number(v); return Math.round((Number.isFinite(n) ? n : 0) * 10) / 10; }
function r2(v) { const n = Number(v); return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100; }
function num(v, def) { const n = Number(v); return Number.isFinite(n) ? n : (def || 0); }
function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function fmtDim(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '0';
  const x = Math.round(n * 10) / 10;
  return Math.abs(x - Math.round(x)) < 0.05 ? String(Math.round(x)) : String(x);
}

function padNr(nr) {
  return String(nr || '').replace(/^P(\d+)$/i, (m, d) => 'P' + String(d).padStart(2, '0'));
}

// Łańcuch wymiarowy: stacje (mm) -> segmenty z poziomami (0 = najbliżej płyty).
// Poziomy rozdzielają etykiety, które nie mieszczą się nad krótkim odcinkiem.
export function layoutDimChain(stations, scale, fs) {
  const fsz = num(fs, DIM_FS);
  const sc = num(scale, 1);
  const sorted = (Array.isArray(stations) ? stations : []).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  const uniq = [];
  for (const s of sorted) {
    if (!uniq.length || Math.abs(s - uniq[uniq.length - 1]) > 0.5) uniq.push(s);
  }
  const segments = [];
  const lastEnd = [];
  let maxLevel = 0;
  for (let i = 0; i < uniq.length - 1; i++) {
    const a = uniq[i], b = uniq[i + 1];
    const delta = b - a;
    if (delta < 0.05) continue;
    const label = fmtDim(delta);
    const textW = label.length * fsz * 0.56 + 2;
    const mid = ((a + b) / 2) * sc;
    const s0 = mid - textW / 2 - 2;
    const s1 = mid + textW / 2 + 2;
    let level = 0;
    while (level < lastEnd.length && s0 < lastEnd[level] + 2) level++;
    if (level >= lastEnd.length) lastEnd.push(-Infinity);
    lastEnd[level] = s1;
    if (level > maxLevel) maxLevel = level;
    segments.push({ a, b, delta, label, level });
  }
  return { segments, maxLevel, stations: uniq };
}

function parseEdges(panel) {
  const out = { top: false, bottom: false, left: false, right: false };
  const obj = (panel && panel.edges && typeof panel.edges === 'object') ? panel.edges
    : ((panel && panel.edgeBanding && typeof panel.edgeBanding === 'object') ? panel.edgeBanding : null);
  if (obj) {
    for (const k of EDGE_KEYS) if (obj[k]) out[k] = true;
    return out;
  }
  const txt = (panel && typeof panel.edges === 'string') ? panel.edges
    : ((panel && typeof panel.edgeBanding === 'string') ? panel.edgeBanding : '');
  if (txt) {
    if (/\blewa\b|\bleft\b/i.test(txt)) out.left = true;
    if (/\bprawa\b|\bright\b/i.test(txt)) out.right = true;
    if (/\bg[oó]rna\b|\btop\b/i.test(txt)) out.top = true;
    if (/\bdolna\b|\bbottom\b/i.test(txt)) out.bottom = true;
  }
  return out;
}

function isEdgeType(type) {
  return type === 'confirmat-edge' || type === 'through-edge' || type === 'eccentric-tunnel' || type === 'hinge-clamp';
}

// Główny renderer. panel: { nr, name, w, h, t, grain, holes, edges/edgeBanding }
// helpers: { colors, monoColor, labelFn, t }
export function renderDrillMapSVG(panel, helpers, lang, opts) {
  const p = panel || {};
  const H = helpers || {};
  const o = opts || {};
  const mono = !!o.mono;
  const isEn = lang === 'en';
  const w = num(p.w), h = num(p.h), t = num(p.t);
  if (w <= 0 || h <= 0) return '';
  const tFun = typeof H.t === 'function' ? H.t : (typeof o.t === 'function' ? o.t : null);

  function tr(key, vars, fallback) {
    let s = '';
    if (tFun) { try { s = tFun(key); } catch (e) { s = ''; } }
    if (!s || s === key) s = fallback;
    if (vars) {
      for (const k of Object.keys(vars)) s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
    }
    return s;
  }
  function typeLabel(type) {
    if (typeof H.labelFn === 'function') { try { return H.labelFn(type); } catch (e) {} }
    return type;
  }
  function typeColor(type) {
    if (mono) {
      if (type === 'system32') return '#444444';
      if (typeof H.monoColor === 'function') { try { return H.monoColor(type); } catch (e) {} }
      return '#333333';
    }
    return (H.colors && H.colors[type]) || '#8a94a6';
  }
  function typeFill(type) {
    if (mono) {
      if (type === 'hinge-cup') return '#d0d0d0';
      if (type === 'system32') return '#666666';
      if (type === 'eccentric-cam') return '#333333';
      return '#4d4d4d';
    }
    if (type === 'hinge-cup') return typeColor(type);
    if (type === 'eccentric-cam') return '#343a44';
    return '#343a44';
  }

  function sizeLabel(ho) {
    const type = ho.type;
    const dia = num(ho.dia), dep = num(ho.depth);
    if (type === 'cutout') return fmtDim(num(ho.w)) + '×' + fmtDim(num(ho.h));
    if (type === 'groove') {
      const gw = num(ho.width, 4), gd = num(ho.depth, 8);
      return tr('drill.grooveSize', { w: fmtDim(gw), d: fmtDim(gd) }, isEn ? ('groove ' + fmtDim(gw) + '×' + fmtDim(gd)) : ('rowęk ' + fmtDim(gw) + '×' + fmtDim(gd)));
    }
    if (type === 'hinge-cup' || dia >= 30) return 'Ø' + fmtDim(dia);
    if (dia <= 5.5) return 'Ø' + fmtDim(dia);
    if (dep > 0) return 'Ø' + fmtDim(dia) + ' ' + tr('drill.depthShort', null, isEn ? 'd.' : 'gł.') + ' ' + fmtDim(dep);
    return 'Ø' + fmtDim(dia);
  }

  const rawHoles = Array.isArray(p.holes) ? p.holes.filter(Boolean) : [];
  const holes = rawHoles.map((ho) => Object.assign({}, ho, { faceSign: ho.faceSign === -1 ? -1 : 1 }));
  const hasLico = holes.some((x) => x.faceSign === 1);
  const hasBack = holes.some((x) => x.faceSign === -1);
  const sides = hasLico && hasBack ? [1, -1] : (hasLico ? [1] : [-1]);
  const out = [];
  for (const side of sides) {
    const sideHoles = holes.filter((x) => x.faceSign === side);
    if (!sideHoles.length && holes.length) continue;
    out.push(renderSide(p, sideHoles, side));
  }
  return out.join('');

  function renderSide(panel, sideHoles, side) {
    const uid = ++UID;
    const mirror = side === -1;
    const c = mono ? {
      bg: '#ffffff', title: '#000000', sub: '#333333', dim: '#000000', dimLine: '#444444',
      panelStroke: '#000000', label: '#111111', labelMuted: '#333333',
      accent: '#000000', accentBack: '#555555', edgeBand: '#000000', casing: '#000000',
      header: '#ffffff', grain: '#777777', halo: '#ffffff'
    } : {
      bg: '#23252d', title: '#f3f5f8', sub: '#b9c0cd', dim: '#e8ebf1', dimLine: '#aeb7c6',
      panelStroke: '#7d6b53', label: '#1d222b', labelMuted: '#4b5361',
      accent: '#1f7a9c', accentBack: '#c97b1e', edgeBand: '#1f7a9c', casing: '#1c2027',
      header: '#ffffff', grain: '#9b8a70', halo: '#23252d'
    };

    const scale = Math.min(MAX_PANEL_W / w, MAX_PANEL_H / h, 4);
    const nx = (v) => num(v);
    const mx = (x) => (mirror ? w - nx(x) : nx(x));
    const ny = (y) => nx(y);

    const geoms = [];
    const stationsX = [0];
    const stationsY = [0];
    const sysGroups = new Map();
    const counts = new Map();

    for (const ho of sideHoles) {
      counts.set(ho.type, (counts.get(ho.type) || 0) + 1);
      if (ho.type === 'cutout') {
        let x0 = ho.x0 != null ? nx(ho.x0) : (nx(ho.x) - num(ho.w) / 2);
        const y0 = ho.y0 != null ? nx(ho.y0) : (nx(ho.y) - num(ho.h) / 2);
        const cw = Math.max(0, num(ho.w)), ch = Math.max(0, num(ho.h));
        let x0m = mirror ? (w - (x0 + cw)) : x0;
        if (!Number.isFinite(x0m)) x0m = 0;
        geoms.push({ kind: 'cutout', x0: x0m, y0: y0, w: cw, h: ch, r: num(ho.r), hole: ho, type: ho.type, label: sizeLabel(ho) });
        stationsX.push(x0m, x0m + cw);
        stationsY.push(y0, y0 + ch);
        continue;
      }
      if (ho.type === 'groove') {
        const x1 = mx(ho.x1), y1 = ny(ho.y1), x2 = mx(ho.x2), y2 = ny(ho.y2);
        const gw = Math.max(1, num(ho.width, 4));
        geoms.push({ kind: 'groove', x1, y1, x2, y2, width: gw, hole: ho, type: ho.type, label: sizeLabel(ho) });
        if (Math.abs(x1 - x2) < 0.5) stationsX.push(x1);
        else if (Math.abs(y1 - y2) < 0.5) stationsY.push(y1);
        else { stationsX.push(x1, x2); stationsY.push(y1, y2); }
        continue;
      }
      const hx = mx(ho.x), hy = ny(ho.y);
      const isEdge = ho.side === 'edge' || isEdgeType(ho.type);
      const dia = num(ho.dia, 5);
      const r = Math.max((dia / 2) * scale, 2.8);
      const g = { kind: isEdge ? 'edge' : 'circle', x: hx, y: hy, r, dia, hole: ho, type: ho.type, label: sizeLabel(ho) };
      geoms.push(g);
      if (ho.type === 'system32') {
        const key = fmtDim(hx);
        if (!sysGroups.has(key)) sysGroups.set(key, { x: hx, ys: [], count: 0 });
        const grp = sysGroups.get(key);
        grp.ys.push(hy);
        grp.count++;
        stationsX.push(hx);
      } else {
        stationsX.push(hx);
        stationsY.push(hy);
      }
    }

    let sysSpacing = 32;
    for (const grp of sysGroups.values()) {
      grp.ys.sort((a, b) => a - b);
      stationsY.push(grp.ys[0]);
      if (grp.ys.length > 1) stationsY.push(grp.ys[grp.ys.length - 1]);
      if (grp.ys.length > 1) {
        const diffs = [];
        for (let i = 0; i < grp.ys.length - 1; i++) {
          const d = grp.ys[i + 1] - grp.ys[i];
          if (d > 1) diffs.push(d);
        }
        if (diffs.length) {
          diffs.sort((a, b) => a - b);
          sysSpacing = Math.round(diffs[Math.floor(diffs.length / 2)]);
        }
      }
    }

    const clampX = (v) => Math.max(0, Math.min(w, v));
    const clampY = (v) => Math.max(0, Math.min(h, v));
    const sX = stationsX.map(clampX);
    const sY = stationsY.map(clampY);
    const chainX = layoutDimChain(sX, scale, DIM_FS);
    const chainY = layoutDimChain(sY, scale, DIM_FS);
    const overallLX = chainX.maxLevel + 1;
    const overallLY = chainY.maxLevel + 1;
    const topSpace = DIM_BASE + overallLX * DIM_GAP + DIM_FS + 12;
    const leftSpace = DIM_BASE + overallLY * DIM_GAP + DIM_FS + 14;
    const titleBand = 64;
    const panelX = leftSpace;
    const panelY = titleBand + topSpace;
    const panelW = w * scale;
    const panelH = h * scale;
    const rightMargin = 64;
    const VW = panelX + panelW + rightMargin;

    // --- legenda: typ -> kolor -> symbol (liczby otworów po tej stronie) ---
    const present = [];
    for (const tp of TYPE_ORDER) if (counts.has(tp)) present.push(tp);
    for (const tp of counts.keys()) if (!present.includes(tp)) present.push(tp);
    const everyWord = tr('drill.every', { s: fmtDim(sysSpacing) }, isEn ? ('every ' + fmtDim(sysSpacing)) : ('co ' + fmtDim(sysSpacing)));
    const legendItems = present.map((tp) => {
      let txt = typeLabel(tp) + ' ×' + counts.get(tp);
      if (tp === 'system32') txt += ' · ' + everyWord;
      const textW = txt.length * LEG_FS * 0.56 + 2;
      return { type: tp, text: txt, w: 18 + textW + 16 };
    });
    const legRowMax = Math.max(320, VW - 16);
    let lx = 16, lrow = 0;
    const legendRows = [];
    for (const it of legendItems) {
      if (lx > 16 && lx + it.w > legRowMax) { lrow++; lx = 16; }
      legendRows.push({ item: it, x: lx, row: lrow });
      lx += it.w;
    }
    const rowsCount = legendRows.length ? (lrow + 1) : 0;
    const legendTop = panelY + panelH + 54;
    const headingY = legendTop + 16;
    const itemsBaseY = legendTop + 40;
    const notesTop = itemsBaseY + Math.max(0, rowsCount - 1) * 22 + 12;
    const notes = [];
    const edges = parseEdges(panel);
    const banded = EDGE_KEYS.filter((k) => edges[k]);
    if (banded.length) {
      const names = banded.map((k) => tr('drill.side.' + k, null, isEn ? k : ({ top: 'górna', bottom: 'dolna', left: 'lewa', right: 'prawa' })[k])).join(', ');
      notes.push({ kind: 'edge', text: tr('drill.edgeBandingNote', null, isEn ? 'Thick line on the outline = edge banding' : 'Gruba linia na obwodzie = okleina') + ': ' + names });
    }
    if (panel.grain === 0 || panel.grain === 90) {
      const gtxt = tr(panel.grain === 0 ? 'drill.grainH' : 'drill.grainV', null, isEn ? (panel.grain === 0 ? 'horizontal' : 'vertical') : (panel.grain === 0 ? 'poziomo' : 'pionowo'));
      notes.push({ kind: 'grain', text: tr('drill.grain', null, isEn ? 'Grain' : 'Słój') + ': ' + gtxt });
    }
    const notesBaseY = notesTop + 12;
    const legendBottom = notes.length ? (notesBaseY + (notes.length - 1) * 16 + 8) : (itemsBaseY + Math.max(0, rowsCount - 1) * 22 + 8);
    const VH = Math.max(240, Math.ceil(legendBottom + 10));

    // --- tytuł i strona ---
    const nr = padNr(panel.nr);
    const dims = Math.round(w) + '×' + Math.round(h) + (t > 0 ? '×' + Math.round(t) : '');
    const title = [nr, panel.name, dims].filter((x) => x != null && String(x) !== '').join(' · ');
    const countText = tr('drill.holeCount', { n: sideHoles.length }, isEn ? (sideHoles.length + ' holes') : (sideHoles.length + ' otw.'));
    const sideLbl = side === -1 ? tr('drill.sideBack', null, isEn ? 'BACK' : 'REWERS') : tr('drill.sideFace', null, isEn ? 'FACE' : 'LICO');
    const sideNote = side === -1 ? tr('drill.backView', null, isEn ? 'view from the back' : 'widok od tyłu') : tr('drill.faceView', null, isEn ? 'front view' : 'widok na lico');
    const frontLbl = tr('drill.front', null, isEn ? 'FRONT' : 'PRZÓD');
    const badgeCol = side === -1 ? c.accentBack : c.accent;
    const badgeW = sideLbl.length * SIDE_FS * 0.62 + 16;

    let svg = '<svg class="drill-map" viewBox="0 0 ' + r1(VW) + ' ' + r1(VH) + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + esc(title) + '">';
    const gradId = 'drillPanelGrad' + uid;
    svg += '<defs><linearGradient id="' + gradId + '" x1="0" y1="0" x2="1" y2="1">'
      + (mono
        ? '<stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#f0f0f0"/><stop offset="1" stop-color="#dedede"/>'
        : '<stop offset="0" stop-color="#fcf7ee"/><stop offset="0.55" stop-color="#f0e7d6"/><stop offset="1" stop-color="#dfd0b7"/>')
      + '</linearGradient></defs>';
    svg += '<rect x="0" y="0" width="' + r1(VW) + '" height="' + r1(VH) + '" fill="' + c.bg + '"/>';
    svg += '<text x="16" y="27" font-size="' + TITLE_FS + '" font-weight="800" fill="' + c.title + '" font-family="Segoe UI, Arial, sans-serif">' + esc(title) + '</text>';
    svg += '<text x="' + r1(VW - 16) + '" y="27" font-size="13" font-weight="600" fill="' + c.sub + '" text-anchor="end" font-family="Segoe UI, Arial, sans-serif">' + esc(countText) + '</text>';
    svg += '<rect x="16" y="37" width="' + r1(badgeW) + '" height="20" rx="3" fill="' + badgeCol + '"/>';
    svg += '<text x="24" y="52" font-size="' + SIDE_FS + '" font-weight="800" fill="' + c.header + '" font-family="Segoe UI, Arial, sans-serif">' + esc(sideLbl) + '</text>';
    svg += '<text x="' + r1(24 + badgeW) + '" y="52" font-size="12" fill="' + c.sub + '" font-family="Segoe UI, Arial, sans-serif">' + esc(sideNote) + '</text>';

    // --- płyta ---
    svg += '<rect x="' + r1(panelX + 5) + '" y="' + r1(panelY + 5) + '" width="' + r1(panelW) + '" height="' + r1(panelH) + '" fill="#000000" opacity="0.16"/>';
    svg += '<rect x="' + r1(panelX) + '" y="' + r1(panelY) + '" width="' + r1(panelW) + '" height="' + r1(panelH) + '" fill="url(#' + gradId + ')" stroke="' + c.panelStroke + '" stroke-width="2.2"/>';

    // oklejane krawędzie (gruba linia na obwodzie)
    if (banded.length) {
      for (const k of banded) {
        let x1, y1, x2, y2;
        if (k === 'top') { x1 = panelX; y1 = panelY; x2 = panelX + panelW; y2 = panelY; }
        else if (k === 'bottom') { x1 = panelX; y1 = panelY + panelH; x2 = panelX + panelW; y2 = panelY + panelH; }
        else if (k === 'left') { x1 = panelX; y1 = panelY; x2 = panelX; y2 = panelY + panelH; }
        else { x1 = panelX + panelW; y1 = panelY; x2 = panelX + panelW; y2 = panelY + panelH; }
        svg += '<line x1="' + r1(x1) + '" y1="' + r1(y1) + '" x2="' + r1(x2) + '" y2="' + r1(y2) + '" stroke="' + c.edgeBand + '" stroke-width="5" stroke-linecap="square"/>';
      }
    }

    // słój (delikatna linia z grotem)
    if (panel.grain === 0 || panel.grain === 90) {
      const gcol = c.grain;
      if (panel.grain === 0) {
        const gy = panelY + panelH / 2;
        const xa = panelX + panelW * 0.12, xb = panelX + panelW * 0.88;
        svg += '<line x1="' + r1(xa) + '" y1="' + r1(gy) + '" x2="' + r1(xb) + '" y2="' + r1(gy) + '" stroke="' + gcol + '" stroke-width="1.3" stroke-dasharray="8 5" opacity="0.65"/>';
        svg += '<polyline points="' + r1(xb - 9) + ',' + r1(gy - 4) + ' ' + r1(xb) + ',' + r1(gy) + ' ' + r1(xb - 9) + ',' + r1(gy + 4) + '" fill="none" stroke="' + gcol + '" stroke-width="1.3" opacity="0.65"/>';
      } else {
        const gx = panelX + panelW / 2;
        const ya = panelY + panelH * 0.88, yb = panelY + panelH * 0.12;
        svg += '<line x1="' + r1(gx) + '" y1="' + r1(ya) + '" x2="' + r1(gx) + '" y2="' + r1(yb) + '" stroke="' + gcol + '" stroke-width="1.3" stroke-dasharray="8 5" opacity="0.65"/>';
        svg += '<polyline points="' + r1(gx - 4) + ',' + r1(yb + 9) + ' ' + r1(gx) + ',' + r1(yb) + ' ' + r1(gx + 4) + ',' + r1(yb + 9) + '" fill="none" stroke="' + gcol + '" stroke-width="1.3" opacity="0.65"/>';
      }
    }

    // --- geometria ekranowa ---
    const obstRects = [];
    const obstCircles = [];
    const obstSegs = [];
    const drawGeoms = [];
    for (const g of geoms) {
      if (g.kind === 'cutout') {
        const sx = panelX + g.x0 * scale;
        const sy = panelY + panelH - (g.y0 + g.h) * scale;
        const sw = g.w * scale, sh = g.h * scale;
        const dg = Object.assign({}, g, { sx, sy, sw, sh });
        drawGeoms.push(dg);
        obstRects.push({ x: sx, y: sy, w: sw, h: sh });
      } else if (g.kind === 'groove') {
        const sx1 = panelX + g.x1 * scale, sy1 = panelY + panelH - g.y1 * scale;
        const sx2 = panelX + g.x2 * scale, sy2 = panelY + panelH - g.y2 * scale;
        const dg = Object.assign({}, g, { sx1, sy1, sx2, sy2 });
        drawGeoms.push(dg);
        obstSegs.push({ x1: sx1, y1: sy1, x2: sx2, y2: sy2 });
      } else {
        const sx = panelX + g.x * scale, sy = panelY + panelH - g.y * scale;
        const dg = Object.assign({}, g, { sx, sy });
        drawGeoms.push(dg);
        obstCircles.push({ x: sx, y: sy, r: g.r + 1.5 });
      }
    }

    // --- rysowanie otworów ---
    for (const g of drawGeoms) {
      if (g.kind === 'cutout') {
        const col = typeColor(g.type);
        svg += '<rect x="' + r1(g.sx) + '" y="' + r1(g.sy) + '" width="' + r1(g.sw) + '" height="' + r1(g.sh) + '" rx="' + r1(g.r * scale) + '" fill="' + col + '" fill-opacity="' + (mono ? '0.22' : '0.16') + '" stroke="' + col + '" stroke-width="2.4" stroke-dasharray="7 4"/>';
        const txt = g.label;
        svg += '<text x="' + r1(g.sx + g.sw / 2) + '" y="' + r1(g.sy + g.sh / 2 + 4) + '" font-size="12" font-weight="700" fill="' + c.label + '" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif">' + esc(txt) + '</text>';
        continue;
      }
      if (g.kind === 'groove') {
        const col = typeColor(g.type);
        const bw = Math.max(3, g.width * scale);
        svg += '<line x1="' + r1(g.sx1) + '" y1="' + r1(g.sy1) + '" x2="' + r1(g.sx2) + '" y2="' + r1(g.sy2) + '" stroke="' + col + '" stroke-opacity="0.35" stroke-width="' + r1(bw) + '"/>';
        svg += '<line x1="' + r1(g.sx1) + '" y1="' + r1(g.sy1) + '" x2="' + r1(g.sx2) + '" y2="' + r1(g.sy2) + '" stroke="' + (mono ? '#000000' : '#4a5260') + '" stroke-width="1.2" stroke-dasharray="6 4"/>';
        continue;
      }
      const col = typeColor(g.type);
      const fill = typeFill(g.type);
      const ringW = g.type === 'system32' ? 1.8 : 2.6;
      const rr = g.r;
      if (g.kind === 'edge') {
        const d = Math.max(rr * 1.7, 5.2);
        const pts = [r1(g.sx) + ',' + r1(g.sy - d), r1(g.sx + d) + ',' + r1(g.sy), r1(g.sx) + ',' + r1(g.sy + d), r1(g.sx - d) + ',' + r1(g.sy)].join(' ');
        svg += '<polygon points="' + pts + '" fill="' + fill + '" stroke="' + c.casing + '" stroke-width="' + r1(ringW + 2.2) + '"/>';
        svg += '<polygon points="' + pts + '" fill="' + fill + '" stroke="' + col + '" stroke-width="' + ringW + '"/>';
        svg += '<circle cx="' + r1(g.sx) + '" cy="' + r1(g.sy) + '" r="' + r1(Math.max(1.3, d * 0.22)) + '" fill="' + col + '"/>';
      } else {
        if (g.type === 'hinge-cup') {
          svg += '<circle cx="' + r1(g.sx) + '" cy="' + r1(g.sy) + '" r="' + r1(rr) + '" fill="' + fill + '" fill-opacity="' + (mono ? '1' : '0.55') + '" stroke="' + c.casing + '" stroke-width="' + r1(ringW + 2.2) + '"/>';
          svg += '<circle cx="' + r1(g.sx) + '" cy="' + r1(g.sy) + '" r="' + r1(rr) + '" fill="' + fill + '" fill-opacity="' + (mono ? '1' : '0.55') + '" stroke="' + col + '" stroke-width="' + ringW + '"/>';
          const cl = rr * 0.55;
          svg += '<line x1="' + r1(g.sx - cl) + '" y1="' + r1(g.sy) + '" x2="' + r1(g.sx + cl) + '" y2="' + r1(g.sy) + '" stroke="' + c.casing + '" stroke-width="1.5"/>';
          svg += '<line x1="' + r1(g.sx) + '" y1="' + r1(g.sy - cl) + '" x2="' + r1(g.sx) + '" y2="' + r1(g.sy + cl) + '" stroke="' + c.casing + '" stroke-width="1.5"/>';
        } else {
          svg += '<circle cx="' + r1(g.sx) + '" cy="' + r1(g.sy) + '" r="' + r1(rr) + '" fill="' + fill + '" stroke="' + c.casing + '" stroke-width="' + r1(ringW + 2.2) + '"/>';
          svg += '<circle cx="' + r1(g.sx) + '" cy="' + r1(g.sy) + '" r="' + r1(rr) + '" fill="' + fill + '" stroke="' + col + '" stroke-width="' + ringW + '"/>';
          if (g.type === 'eccentric-cam' || (g.dia >= 14 && g.dia < 30)) {
            svg += '<circle cx="' + r1(g.sx) + '" cy="' + r1(g.sy) + '" r="' + r1(rr * 0.42) + '" fill="' + (mono ? '#bdbdbd' : '#ffffff') + '" fill-opacity="0.55" stroke="' + col + '" stroke-width="1.2"/>';
          } else if (g.type === 'confirmat-face' && g.dia >= 8) {
            svg += '<circle cx="' + r1(g.sx) + '" cy="' + r1(g.sy) + '" r="' + r1(rr * 0.34) + '" fill="' + col + '" fill-opacity="0.85"/>';
          }
        }
      }
    }

    // --- etykiety rozmiarów przy otworach (z liderami przy ciasnych układach) ---
    const placedRects = [];
    function rectsOverlap(a, b, pad) {
      return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
    }
    function circleHitsRect(cir, rect, pad) {
      const cx = Math.max(rect.x, Math.min(cir.x, rect.x + rect.w));
      const cy = Math.max(rect.y, Math.min(cir.y, rect.y + rect.h));
      const dx = cir.x - cx, dy = cir.y - cy;
      return dx * dx + dy * dy < (cir.r + pad) * (cir.r + pad);
    }
    function segHitsRect(s, rect, pad) {
      const horizontal = Math.abs(s.y1 - s.y2) < 1;
      const vertical = Math.abs(s.x1 - s.x2) < 1;
      if (horizontal) {
        const y = s.y1;
        if (rect.y - pad > y || rect.y + rect.h + pad < y) return false;
        const xa = Math.min(s.x1, s.x2), xb = Math.max(s.x1, s.x2);
        return !(rect.x + rect.w + pad < xa || rect.x - pad > xb);
      }
      if (vertical) {
        const x = s.x1;
        if (rect.x - pad > x || rect.x + rect.w + pad < x) return false;
        const ya = Math.min(s.y1, s.y2), yb = Math.max(s.y1, s.y2);
        return !(rect.y + rect.h + pad < ya || rect.y - pad > yb);
      }
      return false;
    }
    function collides(rect) {
      for (const r of placedRects) if (rectsOverlap(rect, r, 3)) return true;
      for (const r of obstRects) if (rectsOverlap(rect, r, 2)) return true;
      for (const cir of obstCircles) if (circleHitsRect(cir, rect, 1.2)) return true;
      for (const sg of obstSegs) if (segHitsRect(sg, rect, 2)) return true;
      return false;
    }
    function inside(rect, x0, y0, ww, hh, pad) {
      const p0 = pad == null ? 2 : pad;
      return rect.x >= x0 + p0 && rect.y >= y0 + p0 && rect.x + rect.w <= x0 + ww - p0 && rect.y + rect.h <= y0 + hh - p0;
    }
    function makeRect(tx, ty, anchor, textW) {
      const x = anchor === 'start' ? tx : (anchor === 'end' ? tx - textW : tx - textW / 2);
      return { x, y: ty - LAB_FS * 0.82, w: textW, h: LAB_FS * 1.15 };
    }

    const labelReqs = [];
    for (const g of drawGeoms) {
      if (g.kind === 'cutout') continue;
      if (g.kind === 'groove') {
        const mxp = (g.sx1 + g.sx2) / 2, myp = (g.sy1 + g.sy2) / 2;
        labelReqs.push({ x: mxp, y: myp, r: 4, text: g.label, prio: 6 });
        continue;
      }
      if (g.type === 'system32') continue;
      labelReqs.push({ x: g.sx, y: g.sy, r: g.r, text: g.label, prio: g.r });
    }
    labelReqs.sort((a, b) => b.prio - a.prio);

    const panelPasses = [
      { x0: panelX, y0: panelY, ww: panelW, hh: panelH, pad: 3 },
      { x0: 4, y0: 4, ww: VW - 8, hh: VH - 8, pad: 1 }
    ];

    // --- adnotacje rzędu systemu 32 (przed etykietami, z unikaniem kolizji) ---
    const sysAnnots = [];
    for (const grp of sysGroups.values()) {
      const gx = panelX + grp.x * scale;
      const yTopS = panelY + panelH - grp.ys[grp.ys.length - 1] * scale;
      const yBotS = panelY + panelH - grp.ys[0] * scale;
      const midY = (yTopS + yBotS) / 2;
      const txt = everyWord + ' ×' + grp.count;
      const textW = txt.length * LAB_FS * 0.56 + 2;
      const cands = [
        { tx: gx + 14, ty: yTopS + LAB_FS + 8, anchor: 'start', rot: false },
        { tx: gx + 14, ty: yBotS - 6, anchor: 'start', rot: false },
        { tx: gx + 18, ty: midY + 4, anchor: 'start', rot: false },
        { tx: gx + 18, ty: midY - 20, anchor: 'start', rot: false },
        { tx: gx + 18, ty: midY + 28, anchor: 'start', rot: false },
        { tx: gx + 18, ty: midY, anchor: 'middle', rot: true }
      ];
      let chosen = null;
      for (const pass of panelPasses) {
        for (const cd of cands) {
          const rect = cd.rot
            ? { x: cd.tx - LAB_FS * 0.6, y: cd.ty - textW / 2, w: LAB_FS * 1.2, h: textW }
            : makeRect(cd.tx, cd.ty, cd.anchor, textW);
          if (!inside(rect, pass.x0, pass.y0, pass.ww, pass.hh, pass.pad)) continue;
          if (collides(rect)) continue;
          chosen = cd; chosen.rect = rect;
          break;
        }
        if (chosen) break;
      }
      if (!chosen) {
        const cd = { tx: gx + 18, ty: midY, anchor: 'middle', rot: true };
        cd.rect = { x: cd.tx - LAB_FS * 0.6, y: cd.ty - textW / 2, w: LAB_FS * 1.2, h: textW };
        chosen = cd;
      }
      placedRects.push(chosen.rect);
      sysAnnots.push({ txt: txt, chosen: chosen, gx: gx, yTopS: yTopS, yBotS: yBotS, midY: midY });
    }

    for (const req of labelReqs) {
      const textW = req.text.length * LAB_FS * 0.56 + 2;
      const r = req.r;
      const cands = [
        { dx: r + 6, dy: 4, anchor: 'start', leader: false },
        { dx: -r - 6, dy: 4, anchor: 'end', leader: false },
        { dx: r + 4, dy: -(r + 3), anchor: 'start', leader: true },
        { dx: -r - 4, dy: -(r + 3), anchor: 'end', leader: true },
        { dx: r + 4, dy: r + LAB_FS + 2, anchor: 'start', leader: true },
        { dx: -r - 4, dy: r + LAB_FS + 2, anchor: 'end', leader: true },
        { dx: 0, dy: -(r + 6), anchor: 'middle', leader: true },
        { dx: 0, dy: r + LAB_FS + 6, anchor: 'middle', leader: true },
        { dx: r + 30, dy: 4, anchor: 'start', leader: true },
        { dx: -r - 30, dy: 4, anchor: 'end', leader: true },
        { dx: r + 30, dy: -(r + 20), anchor: 'start', leader: true },
        { dx: -r - 30, dy: -(r + 20), anchor: 'end', leader: true },
        { dx: 0, dy: -(r + 28), anchor: 'middle', leader: true },
        { dx: 0, dy: r + LAB_FS + 28, anchor: 'middle', leader: true }
      ];
      let chosen = null, chosenRect = null, chosenTx = 0, chosenTy = 0;
      for (const pass of panelPasses) {
        for (const cand of cands) {
          const tx = req.x + cand.dx, ty = req.y + cand.dy;
          const rect = makeRect(tx, ty, cand.anchor, textW);
          if (!inside(rect, pass.x0, pass.y0, pass.ww, pass.hh, pass.pad)) continue;
          if (collides(rect)) continue;
          chosen = cand; chosenRect = rect; chosenTx = tx; chosenTy = ty;
          break;
        }
        if (chosen) break;
      }
      if (!chosen) {
        const cand = { dx: r + 30, dy: 4, anchor: 'start', leader: true };
        chosen = cand;
        chosenTx = req.x + cand.dx;
        chosenTy = req.y + cand.dy;
        chosenRect = makeRect(chosenTx, chosenTy, cand.anchor, textW);
      }
      const outsidePanel = !inside(chosenRect, panelX, panelY, panelW, panelH, 2);
      const leader = chosen.leader || outsidePanel;
      if (leader) {
        const ex = Math.max(chosenRect.x, Math.min(req.x, chosenRect.x + chosenRect.w));
        const ey = Math.max(chosenRect.y, Math.min(req.y, chosenRect.y + chosenRect.h));
        const ang = Math.atan2(ey - req.y, ex - req.x);
        const sxp = req.x + Math.cos(ang) * Math.min(r + 1, Math.max(2, r));
        const syp = req.y + Math.sin(ang) * Math.min(r + 1, Math.max(2, r));
        svg += '<line x1="' + r1(sxp) + '" y1="' + r1(syp) + '" x2="' + r1(ex) + '" y2="' + r1(ey) + '" stroke="' + c.dimLine + '" stroke-width="1" opacity="0.9"/>';
        svg += '<circle cx="' + r1(sxp) + '" cy="' + r1(syp) + '" r="1.4" fill="' + c.dimLine + '"/>';
      }
      placedRects.push(chosenRect);
      const fillCol = outsidePanel ? (mono ? '#000000' : c.title) : c.label;
      svg += '<text x="' + r1(chosenTx) + '" y="' + r1(chosenTy) + '" font-size="' + LAB_FS + '" font-weight="600" fill="' + fillCol + '" text-anchor="' + chosen.anchor + '" font-family="Segoe UI, Arial, sans-serif">' + esc(req.text) + '</text>';
    }

    // --- rysowanie adnotacji rzędu systemu 32 ---
    for (const an of sysAnnots) {
      const cd = an.chosen;
      if (!cd.rot) {
        const ly = Math.max(an.yTopS, Math.min(an.yBotS, cd.ty - 4));
        svg += '<line x1="' + r1(an.gx + 3) + '" y1="' + r1(ly) + '" x2="' + r1(cd.tx - 3) + '" y2="' + r1(cd.ty - 4) + '" stroke="' + c.dimLine + '" stroke-width="1" opacity="0.8"/>';
        svg += '<text x="' + r1(cd.tx) + '" y="' + r1(cd.ty) + '" font-size="' + LAB_FS + '" font-weight="700" fill="' + c.labelMuted + '" text-anchor="' + cd.anchor + '" font-family="Segoe UI, Arial, sans-serif">' + esc(an.txt) + '</text>';
      } else {
        svg += '<text x="' + r1(cd.tx) + '" y="' + r1(cd.ty) + '" transform="rotate(-90 ' + r1(cd.tx) + ' ' + r1(cd.ty) + ')" font-size="' + LAB_FS + '" font-weight="700" fill="' + c.labelMuted + '" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif">' + esc(an.txt) + '</text>';
      }
    }

    // --- wymiary inline (łańcuch CAD wokół płyty) ---
    function haloText(x, y, text, anchor, rotate) {
      const rot = rotate ? ' transform="rotate(-90 ' + r1(x) + ' ' + r1(y) + ')"' : '';
      return '<text x="' + r1(x) + '" y="' + r1(y) + '" font-size="' + DIM_FS + '" font-weight="600" fill="' + c.dim + '" text-anchor="' + (anchor || 'middle') + '" stroke="' + c.halo + '" stroke-width="3.2" paint-order="stroke" font-family="Segoe UI, Arial, sans-serif"' + rot + '>' + esc(text) + '</text>';
    }

    // X: góra płyty
    (function drawX() {
      const levels = new Map();
      const setLvl = (s, l) => { const k = r1(s); const cur = levels.has(k) ? levels.get(k) : -1; if (l > cur) levels.set(k, l); };
      for (const seg of chainX.segments) { setLvl(seg.a, seg.level); setLvl(seg.b, seg.level); }
      setLvl(0, overallLX); setLvl(w, overallLX);
      for (const [k, lvl] of levels) {
        const x = panelX + k * scale;
        const yTop = panelY - DIM_BASE - lvl * DIM_GAP;
        svg += '<line x1="' + r1(x) + '" y1="' + r1(panelY - 2) + '" x2="' + r1(x) + '" y2="' + r1(yTop - 5) + '" stroke="' + c.dimLine + '" stroke-width="1" opacity="0.85"/>';
      }
      for (const seg of chainX.segments) {
        const xa = panelX + seg.a * scale, xb = panelX + seg.b * scale;
        const y = panelY - DIM_BASE - seg.level * DIM_GAP;
        svg += '<line x1="' + r1(xa) + '" y1="' + r1(y) + '" x2="' + r1(xb) + '" y2="' + r1(y) + '" stroke="' + c.dim + '" stroke-width="1.3"/>';
        for (const x of [xa, xb]) {
          svg += '<line x1="' + r1(x - 4) + '" y1="' + r1(y + 4) + '" x2="' + r1(x + 4) + '" y2="' + r1(y - 4) + '" stroke="' + c.dim + '" stroke-width="1.6"/>';
        }
        svg += haloText((xa + xb) / 2, y - 5, seg.label, 'middle', false);
      }
      const yo = panelY - DIM_BASE - overallLX * DIM_GAP;
      svg += '<line x1="' + r1(panelX) + '" y1="' + r1(yo) + '" x2="' + r1(panelX + panelW) + '" y2="' + r1(yo) + '" stroke="' + c.dim + '" stroke-width="1.5"/>';
      for (const x of [panelX, panelX + panelW]) {
        svg += '<line x1="' + r1(x - 5) + '" y1="' + r1(yo + 5) + '" x2="' + r1(x + 5) + '" y2="' + r1(yo - 5) + '" stroke="' + c.dim + '" stroke-width="1.8"/>';
      }
      svg += haloText(panelX + panelW / 2, yo - 6, fmtDim(w) + ' mm', 'middle', false);
    })();

    // Y: lewa strona płyty
    (function drawY() {
      const levels = new Map();
      const setLvl = (s, l) => { const k = r1(s); const cur = levels.has(k) ? levels.get(k) : -1; if (l > cur) levels.set(k, l); };
      for (const seg of chainY.segments) { setLvl(seg.a, seg.level); setLvl(seg.b, seg.level); }
      setLvl(0, overallLY); setLvl(h, overallLY);
      for (const [k, lvl] of levels) {
        const y = panelY + panelH - k * scale;
        const xLeft = panelX - DIM_BASE - lvl * DIM_GAP;
        svg += '<line x1="' + r1(panelX - 2) + '" y1="' + r1(y) + '" x2="' + r1(xLeft - 5) + '" y2="' + r1(y) + '" stroke="' + c.dimLine + '" stroke-width="1" opacity="0.85"/>';
      }
      for (const seg of chainY.segments) {
        const ya = panelY + panelH - seg.a * scale, yb = panelY + panelH - seg.b * scale;
        const x = panelX - DIM_BASE - seg.level * DIM_GAP;
        svg += '<line x1="' + r1(x) + '" y1="' + r1(ya) + '" x2="' + r1(x) + '" y2="' + r1(yb) + '" stroke="' + c.dim + '" stroke-width="1.3"/>';
        for (const y of [ya, yb]) {
          svg += '<line x1="' + r1(x - 4) + '" y1="' + r1(y + 4) + '" x2="' + r1(x + 4) + '" y2="' + r1(y - 4) + '" stroke="' + c.dim + '" stroke-width="1.6"/>';
        }
        svg += haloText(x - 5, (ya + yb) / 2, seg.label, 'middle', true);
      }
      const xo = panelX - DIM_BASE - overallLY * DIM_GAP;
      svg += '<line x1="' + r1(xo) + '" y1="' + r1(panelY) + '" x2="' + r1(xo) + '" y2="' + r1(panelY + panelH) + '" stroke="' + c.dim + '" stroke-width="1.5"/>';
      for (const y of [panelY, panelY + panelH]) {
        svg += '<line x1="' + r1(xo - 5) + '" y1="' + r1(y + 5) + '" x2="' + r1(xo + 5) + '" y2="' + r1(y - 5) + '" stroke="' + c.dim + '" stroke-width="1.8"/>';
      }
      svg += haloText(xo - 6, panelY + panelH / 2, fmtDim(h) + ' mm', 'middle', true);
    })();

    // --- przód płyty ---
    const fcx = panelX + panelW / 2;
    const fby = panelY + panelH;
    svg += '<line x1="' + r1(fcx) + '" y1="' + r1(fby + 24) + '" x2="' + r1(fcx) + '" y2="' + r1(fby + 9) + '" stroke="' + c.dim + '" stroke-width="1.6"/>';
    svg += '<polygon points="' + r1(fcx) + ',' + r1(fby + 4) + ' ' + r1(fcx - 5) + ',' + r1(fby + 14) + ' ' + r1(fcx + 5) + ',' + r1(fby + 14) + '" fill="' + c.dim + '"/>';
    svg += '<text x="' + r1(fcx) + '" y="' + r1(fby + 40) + '" font-size="13" font-weight="800" fill="' + c.dim + '" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif">' + esc(frontLbl) + '</text>';

    // --- legenda ---
    if (legendItems.length) {
      svg += '<text x="16" y="' + r1(headingY) + '" font-size="12.5" font-weight="800" fill="' + c.title + '" font-family="Segoe UI, Arial, sans-serif">' + esc(tr('drill.legend', null, isEn ? 'Legend' : 'Legenda')) + '</text>';
      for (const row of legendRows) {
        const y = itemsBaseY + row.row * 22;
        const cx = row.x + 8, cy = y - 4;
        const tp = row.item.type;
        const col = typeColor(tp);
        const fill = typeFill(tp);
        if (tp === 'groove') {
          svg += '<line x1="' + r1(cx - 7) + '" y1="' + r1(cy) + '" x2="' + r1(cx + 7) + '" y2="' + r1(cy) + '" stroke="' + col + '" stroke-width="4" opacity="0.55"/>';
          svg += '<line x1="' + r1(cx - 7) + '" y1="' + r1(cy) + '" x2="' + r1(cx + 7) + '" y2="' + r1(cy) + '" stroke="' + (mono ? '#000000' : '#4a5260') + '" stroke-width="1.2" stroke-dasharray="4 3"/>';
        } else if (tp === 'cutout') {
          svg += '<rect x="' + r1(cx - 6) + '" y="' + r1(cy - 5) + '" width="12" height="10" fill="' + col + '" fill-opacity="0.2" stroke="' + col + '" stroke-width="1.8" stroke-dasharray="4 2.5"/>';
        } else if (isEdgeType(tp)) {
          const d = 6;
          const pts = [r1(cx) + ',' + r1(cy - d), r1(cx + d) + ',' + r1(cy), r1(cx) + ',' + r1(cy + d), r1(cx - d) + ',' + r1(cy)].join(' ');
          svg += '<polygon points="' + pts + '" fill="' + fill + '" stroke="' + col + '" stroke-width="2"/>';
        } else {
          svg += '<circle cx="' + r1(cx) + '" cy="' + r1(cy) + '" r="5.5" fill="' + fill + '" stroke="' + col + '" stroke-width="2"/>';
          if (tp === 'hinge-cup') {
            svg += '<line x1="' + r1(cx - 3) + '" y1="' + r1(cy) + '" x2="' + r1(cx + 3) + '" y2="' + r1(cy) + '" stroke="' + c.casing + '" stroke-width="1.2"/>';
            svg += '<line x1="' + r1(cx) + '" y1="' + r1(cy - 3) + '" x2="' + r1(cx) + '" y2="' + r1(cy + 3) + '" stroke="' + c.casing + '" stroke-width="1.2"/>';
          }
        }
        svg += '<text x="' + r1(row.x + 20) + '" y="' + r1(y) + '" font-size="' + LEG_FS + '" fill="' + c.title + '" font-family="Segoe UI, Arial, sans-serif">' + esc(row.item.text) + '</text>';
      }
    }
    if (notes.length) {
      svg += '<line x1="16" y1="' + r1(notesTop) + '" x2="' + r1(VW - 16) + '" y2="' + r1(notesTop) + '" stroke="' + c.dimLine + '" stroke-width="0.8" opacity="0.6"/>';
      notes.forEach((nt, i) => {
        const y = notesBaseY + i * 16;
        if (nt.kind === 'edge') {
          svg += '<line x1="18" y1="' + r1(y - 4) + '" x2="' + r1(42) + '" y2="' + r1(y - 4) + '" stroke="' + c.edgeBand + '" stroke-width="4"/>';
          svg += '<text x="48" y="' + r1(y) + '" font-size="10.5" fill="' + c.sub + '" font-family="Segoe UI, Arial, sans-serif">' + esc(nt.text) + '</text>';
        } else {
          svg += '<line x1="18" y1="' + r1(y - 4) + '" x2="' + r1(42) + '" y2="' + r1(y - 4) + '" stroke="' + c.grain + '" stroke-width="1.3" stroke-dasharray="5 3"/>';
          svg += '<text x="48" y="' + r1(y) + '" font-size="10.5" fill="' + c.sub + '" font-family="Segoe UI, Arial, sans-serif">' + esc(nt.text) + '</text>';
        }
      });
    }

    svg += '</svg>';
    return svg;
  }
}
