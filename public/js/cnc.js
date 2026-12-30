// Eksport plików maszynowych CNC (poza DXF): BTL (Biesse), WoodWop MPR/XML (Homag),
// TCN oraz G-code (RS-274). Czysta matematyka i generowanie tekstu — bez three.js.
//
// Wspólny model pośredni (cncOperations) normalizuje otwory z mapy wierceń (drilling.js):
//   - współrzędne X od lewej, Y od dołu, mm (taki sam układ jak drillMapSVG / buildPanelDXF)
//   - Z = 0 na licu płyty (góra), wiercenie w dół
//   - otwory dzielimy na: pionowe (lico), poziome (krawędź), rowki i wycięcia.
//
// Format BTL / MPR / TCN to zastrzeżone formaty producentów maszyn bez publicznej
// specyfikacji — generujemy tu czytelny, deterministyczny zapis najlepszego wysiłku
// (best-effort), poprawny strukturalnie. G-code jest zgodny z RS-274 (G21/G90).
import { panelNrPadded, layerForHole } from './drilling.js';
import { asciiFold as fold, escXml, fmt2 as mm, fmt1 as mm1 } from './format.js';

// ---------- model pośredni operacji CNC ----------
// panel: { nr, name, w, h, t, grain, holes } (holes z computeDrilling)
export function cncOperations(panel) {
  const w = Number(panel.w) || 0, h = Number(panel.h) || 0, t = Number(panel.t) || 18;
  const holes = Array.isArray(panel.holes) ? panel.holes : [];
  const vdrills = [];
  const hdrills = [];
  const grooves = [];
  const cutouts = [];
  for (const hole of holes) {
    if (!hole) continue;
    if (hole.type === 'groove') {
      grooves.push({ x1: Number(hole.x1) || 0, y1: Number(hole.y1) || 0, x2: Number(hole.x2) || 0, y2: Number(hole.y2) || 0, width: Number(hole.width) || 4, depth: Number(hole.depth) || 8, layer: 'GROOVE' });
      continue;
    }
    if (hole.type === 'cutout') {
      cutouts.push({ x: Number(hole.x0 != null ? hole.x0 : (hole.x - hole.w / 2)) || 0, y: Number(hole.y0 != null ? hole.y0 : (hole.y - hole.h / 2)) || 0, w: Number(hole.w) || 0, h: Number(hole.h) || 0, r: Number(hole.r) || 0, depth: Number(hole.depth) || t, layer: 'CUTOUT' });
      continue;
    }
    const op = { dia: Number(hole.dia) || 5, depth: Number(hole.depth) || 12, type: hole.type || 'drill', layer: layerForHole(hole) };
    if (hole.side === 'edge') {
      op.edge = hole.edge || 'left';
      op.x = Number(hole.x) || 0;
      op.y = Number(hole.y) || 0;
      hdrills.push(op);
    } else {
      op.x = Number(hole.x) || 0;
      op.y = Number(hole.y) || 0;
      vdrills.push(op);
    }
  }
  return { nr: panel.nr || '', name: panel.name || '', w, h, t, grain: panel.grain === 90 ? 90 : 0, vdrills, hdrills, grooves, cutouts };
}

// ---------- BTL (Biesse) — program wierceń, zapis liniowy ----------
// Linia 'PANEL' opisuje formatkę (LX=dlugosc w osi X, LY=szerokosc w osi Y, LP=grubosc),
// potem operacje: B (wiercenie pionowe), BX/BY (poziome), F (frezowanie rowka), S (wyciecie).
export function buildBTL(panels) {
  const list = Array.isArray(panels) ? panels : [];
  const L = [';BTL Stolarz (Biesse) - program wiercen - mm'];
  list.forEach((p) => {
    const o = cncOperations(p);
    L.push('PANEL ' + fold(panelNrPadded(o.nr)) + ' ' + fold(o.name || 'plyta') + ' LX=' + mm(o.w) + ' LY=' + mm(o.h) + ' LP=' + mm(o.t));
    if (o.grain === 90) L.push('  GRAIN 90');
    o.vdrills.forEach((d) => { L.push('  B X=' + mm(d.x) + ' Y=' + mm(d.y) + ' D=' + mm(d.dia) + ' P=' + mm(d.depth)); });
    o.hdrills.forEach((d) => { L.push('  B' + (d.edge === 'top' || d.edge === 'bottom' ? 'Y' : 'X') + ' ' + d.edge.toUpperCase() + ' S=' + mm(d.edge === 'top' || d.edge === 'bottom' ? d.x : d.y) + ' D=' + mm(d.dia) + ' P=' + mm(d.depth)); });
    o.grooves.forEach((g) => { L.push('  F X1=' + mm(g.x1) + ' Y1=' + mm(g.y1) + ' X2=' + mm(g.x2) + ' Y2=' + mm(g.y2) + ' W=' + mm(g.width) + ' P=' + mm(g.depth)); });
    o.cutouts.forEach((c) => { L.push('  S X=' + mm(c.x) + ' Y=' + mm(c.y) + ' W=' + mm(c.w) + ' H=' + mm(c.h) + ' R=' + mm(c.r) + ' P=' + mm(c.depth)); });
  });
  L.push('END');
  return L.join('\n') + '\n';
}

// ---------- WoodWop MPR / XML (Homag) ----------
// WoodWop 7+ używa plików .mpr w formacie XML. Generujemy dokument z elementem
// <Workpiece> (formatka) i operacjami <Drilling>, <Groove>, <Cutting>.
export function buildWoodWop(panels) {
  const list = Array.isArray(panels) ? panels : [];
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<MPR version="1.0">\n';
  list.forEach((p) => {
    const o = cncOperations(p);
    xml += '  <Part name="' + escXml(fold(panelNrPadded(o.nr) + ' ' + o.name)) + '">\n';
    xml += '    <Workpiece length="' + mm(o.w) + '" width="' + mm(o.h) + '" thickness="' + mm(o.t) + '" grain="' + o.grain + '"/>\n';
    o.vdrills.forEach((d) => { xml += '    <Drilling x="' + mm(d.x) + '" y="' + mm(d.y) + '" diameter="' + mm(d.dia) + '" depth="' + mm(d.depth) + '" side="top"/>\n'; });
    o.hdrills.forEach((d) => { xml += '    <Drilling edge="' + d.edge + '" offset="' + mm(d.edge === 'top' || d.edge === 'bottom' ? d.x : d.y) + '" diameter="' + mm(d.dia) + '" depth="' + mm(d.depth) + '" side="edge"/>\n'; });
    o.grooves.forEach((g) => { xml += '    <Groove x1="' + mm(g.x1) + '" y1="' + mm(g.y1) + '" x2="' + mm(g.x2) + '" y2="' + mm(g.y2) + '" width="' + mm(g.width) + '" depth="' + mm(g.depth) + '"/>\n'; });
    o.cutouts.forEach((c) => { xml += '    <Cutting x="' + mm(c.x) + '" y="' + mm(c.y) + '" width="' + mm(c.w) + '" height="' + mm(c.h) + '" radius="' + mm(c.r) + '" depth="' + mm(c.depth) + '"/>\n'; });
    xml += '  </Part>\n';
  });
  xml += '</MPR>\n';
  return xml;
}

// ---------- TCN — zapis liniowy (najlepszy wysiłek) ----------
// Czytelny format tekstowy: nagłówek arkusza, po nim rekordy per formatka z operacjami.
export function buildTCN(panels) {
  const list = Array.isArray(panels) ? panels : [];
  const L = ['TCN', 'VER 1.0', 'UNIT MM'];
  list.forEach((p) => {
    const o = cncOperations(p);
    L.push('P|' + fold(panelNrPadded(o.nr)) + '|' + fold(o.name || '') + '|' + mm(o.w) + '|' + mm(o.h) + '|' + mm(o.t) + '|' + o.grain);
    o.vdrills.forEach((d) => { L.push('  VD|' + mm(d.x) + '|' + mm(d.y) + '|' + mm(d.dia) + '|' + mm(d.depth)); });
    o.hdrills.forEach((d) => { L.push('  HD|' + d.edge + '|' + mm(d.edge === 'top' || d.edge === 'bottom' ? d.x : d.y) + '|' + mm(d.dia) + '|' + mm(d.depth)); });
    o.grooves.forEach((g) => { L.push('  G|' + mm(g.x1) + '|' + mm(g.y1) + '|' + mm(g.x2) + '|' + mm(g.y2) + '|' + mm(g.width) + '|' + mm(g.depth)); });
    o.cutouts.forEach((c) => { L.push('  C|' + mm(c.x) + '|' + mm(c.y) + '|' + mm(c.w) + '|' + mm(c.h) + '|' + mm(c.r) + '|' + mm(c.depth)); });
  });
  L.push('END');
  return L.join('\n') + '\n';
}

// ---------- G-code (RS-274) ----------
// 3-osiowa frezarka/ploter: wiercenia pionowe jako realne ruchy, poziome (krawędziowe)
// jako komentarze (wymagają wrzeciona poziomego). mm, G21/G90.
export function buildGCode(panels, opts) {
  const o = opts || {};
  const safe = Number(o.safe) || 20;
  const feedPlunge = Number(o.feedPlunge) || 800;
  const feedCut = Number(o.feedCut) || 2500;
  const feedRapid = Number(o.feedRapid) || 6000;
  const arcs = o.arcs === true || String(o.arcs || '').toUpperCase() === 'IJK' || String(o.arcs || '').toUpperCase() === 'G2/G3';
  const layersOut = o.layers !== false;
  const toolChanges = o.toolChanges === true;
  const units = o.units === 'inch' ? 'inch' : 'mm';
  const cv = units === 'inch' ? (v) => (Number(v) / 25.4).toFixed(3) : (v) => mm(v);
  const list = Array.isArray(panels) ? panels : [];
  const L = [];
  L.push(';Stolarz CNC - G-code (RS-274, ' + units + ')');
  L.push(units === 'inch' ? 'G20 ; inch' : 'G21 ; mm');
  L.push('G90 ; absolute');
  L.push('G17 ; XY plane');
  let prevTool = null;
  const toolNo = (id) => { const i = CNC_TOOLS.findIndex((t) => t.id === id); return i >= 0 ? i + 1 : 1; };
  const maybeTool = (op) => {
    if (!toolChanges) return;
    const t = cncToolForOperation(op);
    if (t && t.id !== prevTool) { L.push('T' + toolNo(t.id) + ' M6 ; ' + t.name); prevTool = t.id; }
  };
  list.forEach((p) => {
    const c = cncOperations(p);
    L.push('');
    L.push(';PANEL ' + fold(panelNrPadded(c.nr)) + ' ' + fold(c.name || '') + ' ' + mm(c.w) + 'x' + mm(c.h) + 'x' + mm(c.t));
    L.push('G0 Z' + cv(safe));
    c.vdrills.forEach((d) => {
      maybeTool({ kind: 'drill', dia: d.dia, layer: d.layer });
      if (layersOut) L.push(';LAYER ' + (d.layer || cncLayerOfOperation({ kind: 'drill', dia: d.dia })) + ' TOOL ' + cncToolForOperation({ kind: 'drill', dia: d.dia }).id);
      L.push('G0 X' + cv(d.x) + ' Y' + cv(d.y) + ' F' + cv(feedRapid));
      L.push('G1 Z-' + cv(d.depth) + ' F' + cv(feedPlunge));
      L.push('G0 Z' + cv(safe));
    });
    c.grooves.forEach((g) => {
      maybeTool({ kind: 'groove', dia: g.width, layer: 'GROOVE' });
      if (layersOut) L.push(';LAYER GROOVE TOOL mill-6');
      L.push(';groove ' + mm(g.width) + 'x' + mm(g.depth));
      L.push('G0 X' + cv(g.x1) + ' Y' + cv(g.y1));
      L.push('G1 Z-' + cv(g.depth) + ' F' + cv(feedPlunge));
      L.push('G1 X' + cv(g.x2) + ' Y' + cv(g.y2) + ' F' + cv(feedCut));
      L.push('G0 Z' + cv(safe));
    });
    c.cutouts.forEach((cu) => {
      maybeTool({ kind: 'cutout', dia: 6, layer: 'CUTOUT' });
      if (layersOut) L.push(';LAYER CUTOUT TOOL mill-6');
      const rr = Math.max(0, Math.min(Number(cu.r) || 0, cu.w / 2, cu.h / 2));
      if (arcs && rr > 0.01) {
        L.push(';cutout rounded ' + mm(cu.w) + 'x' + mm(cu.h) + ' r' + mm(rr));
        L.push('G0 X' + cv(cu.x + rr) + ' Y' + cv(cu.y));
        L.push('G1 Z-' + cv(cu.depth) + ' F' + cv(feedPlunge));
        L.push('G1 X' + cv(cu.x + cu.w - rr) + ' Y' + cv(cu.y) + ' F' + cv(feedCut));
        L.push('G3 X' + cv(cu.x + cu.w) + ' Y' + cv(cu.y + rr) + ' I0 J' + cv(rr) + ' F' + cv(feedCut));
        L.push('G1 X' + cv(cu.x + cu.w) + ' Y' + cv(cu.y + cu.h - rr));
        L.push('G3 X' + cv(cu.x + cu.w - rr) + ' Y' + cv(cu.y + cu.h) + ' I-' + cv(rr) + ' J0');
        L.push('G1 X' + cv(cu.x + rr) + ' Y' + cv(cu.y + cu.h));
        L.push('G3 X' + cv(cu.x) + ' Y' + cv(cu.y + cu.h - rr) + ' I0 J-' + cv(rr));
        L.push('G1 X' + cv(cu.x) + ' Y' + cv(cu.y + rr));
        L.push('G3 X' + cv(cu.x + rr) + ' Y' + cv(cu.y) + ' I' + cv(rr) + ' J0');
        L.push('G0 Z' + cv(safe));
      } else {
        L.push(';cutout ' + mm(cu.w) + 'x' + mm(cu.h) + ' r' + mm(cu.r));
        L.push('G0 X' + cv(cu.x) + ' Y' + cv(cu.y));
        L.push('G1 Z-' + cv(cu.depth) + ' F' + cv(feedPlunge));
        L.push('G1 X' + cv(cu.x + cu.w) + ' Y' + cv(cu.y) + ' F' + cv(feedCut));
        L.push('G1 X' + cv(cu.x + cu.w) + ' Y' + cv(cu.y + cu.h));
        L.push('G1 X' + cv(cu.x) + ' Y' + cv(cu.y + cu.h));
        L.push('G1 X' + cv(cu.x) + ' Y' + cv(cu.y));
        L.push('G0 Z' + cv(safe));
      }
    });
    c.hdrills.forEach((d) => {
      L.push(';edge drill ' + d.edge + ' D=' + mm(d.dia) + ' (horizontal spindle required)');
    });
  });
  L.push('G0 Z' + cv(safe));
  L.push('M30');
  return L.join('\n') + '\n';
}

// ---------- pliki (nazwy) ----------
export function cncFileName(panel, ext) {
  const nr = panelNrPadded(panel.nr || 'P00');
  const slug = fold(panel.name || 'plyta').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24) || 'plyta';
  return nr + '_' + slug + '.' + ext;
}

// ===== S628: postprocesory konfigurowalne, narzędzia i symulacja =====
export const CNC_TOOLS = Object.freeze([
  { id: 'drill-5', name: 'Wiertło Ø5', type: 'drill', dia: 5, feedPlunge: 900, feedRapid: 6000, layer: 'DRILL_5' },
  { id: 'drill-8', name: 'Wiertło Ø8', type: 'drill', dia: 8, feedPlunge: 700, feedRapid: 6000, layer: 'DRILL_8' },
  { id: 'drill-10', name: 'Wiertło Ø10', type: 'drill', dia: 10, feedPlunge: 550, feedRapid: 6000, layer: 'DRILL_10' },
  { id: 'drill-35', name: 'Wiertło Ø35 (puszka zawiasu)', type: 'drill', dia: 35, feedPlunge: 120, feedRapid: 5000, layer: 'DRILL_35' },
  { id: 'mill-6', name: 'Frez Ø6', type: 'mill', dia: 6, feedPlunge: 800, feedCut: 2500, feedRapid: 6000, layer: 'GROOVE' }
]);
export const CNC_POSTPROCESSORS = Object.freeze([
  { id: 'gcode', label: 'G-code (RS-274)', ext: 'nc', mime: 'text/plain;charset=utf-8' },
  { id: 'hpgl', label: 'HPGL (ploter)', ext: 'plt', mime: 'text/plain;charset=utf-8' },
  { id: 'btl', label: 'BTL (Biesse)', ext: 'btl', mime: 'text/plain;charset=utf-8' },
  { id: 'woodwop', label: 'WoodWop MPR (Homag)', ext: 'mpr', mime: 'application/xml;charset=utf-8' },
  { id: 'tcn', label: 'TCN', ext: 'tcn', mime: 'text/plain;charset=utf-8' }
]);
export function cncLayerOfOperation(op) {
  if (!op) return 'DRILL_5';
  if (op.layer) return op.layer;
  if (op.kind === 'groove') return 'GROOVE';
  if (op.kind === 'cutout') return 'CUTOUT';
  const d = Number(op.dia) || 0;
  if (d >= 30) return 'DRILL_35';
  if (d >= 9) return 'DRILL_10';
  if (d >= 7) return 'DRILL_8';
  return 'DRILL_5';
}
export function cncToolForOperation(op) {
  const kind = op && op.kind ? op.kind : (op && op.type === 'groove' ? 'groove' : (op && op.type === 'cutout' ? 'cutout' : 'drill'));
  if (kind === 'groove' || kind === 'cutout') return CNC_TOOLS.find((t) => t.id === 'mill-6');
  const d = Number(op && op.dia) || 5;
  const drills = CNC_TOOLS.filter((t) => t.type === 'drill').sort((a, b) => a.dia - b.dia);
  if (d >= 30) return drills.find((t) => t.id === 'drill-35');
  const fit = drills.find((t) => t.dia >= d);
  return fit || drills[drills.length - 1];
}
function fmtTime(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  return m + ':' + String(s % 60).padStart(2, '0');
}
// Plan narzędzi i przebiegu: kolejność operacji, narzędzie, warstwa, orientacyjny czas.
export function cncToolPlan(panels, opts) {
  const o = opts || {};
  const feedRapid = Number(o.feedRapid) || 6000;
  const includeEdge = o.includeEdge !== false;
  const list = Array.isArray(panels) ? panels : [];
  const steps = [];
  const toolMap = new Map();
  const layerCounts = {};
  let order = 0, prevTool = null, prevX = 0, prevY = 0, total = 0;
  const addStep = (panel, kind, op, x, y, extra) => {
    const tool = cncToolForOperation(Object.assign({ kind, dia: op.dia, layer: cncLayerOfOperation(Object.assign({ kind, dia: op.dia }, op)) }, extra && extra.toolHint ? { dia: extra.toolHint } : {}));
    const layer = kind === 'groove' ? 'GROOVE' : (kind === 'cutout' ? 'CUTOUT' : cncLayerOfOperation(op));
    const lx = Number(x) || 0, ly = Number(y) || 0;
    let sec = 0;
    const travel = Math.hypot(lx - prevX, ly - prevY) / feedRapid * 60;
    sec += travel;
    if (prevTool && prevTool !== tool.id) sec += 3; // zmiana narzędzia
    if (kind === 'drill') {
      const depth = Number(op.depth) || 12;
      sec += depth / (tool.feedPlunge || 800) * 60 + 1.2;
    } else if (kind === 'groove') {
      const depth = Number(op.depth) || 8;
      const len = Math.hypot((Number(op.x2) || 0) - (Number(op.x1) || 0), (Number(op.y2) || 0) - (Number(op.y1) || 0));
      sec += depth / (tool.feedPlunge || 800) * 60 + len / (tool.feedCut || 2500) * 60 + 0.8;
    } else {
      const c = op;
      const depth = Number(c.depth) || Number(panel.t) || 18;
      const r = Math.max(0, Math.min(Number(c.r) || 0, (Number(c.w) || 0) / 2, (Number(c.h) || 0) / 2));
      const perim = 2 * ((Number(c.w) || 0) + (Number(c.h) || 0)) - 8 * r + 2 * Math.PI * r;
      sec += depth / (tool.feedPlunge || 800) * 60 + perim / (tool.feedCut || 2500) * 60 + 1;
    }
    sec = Math.round(sec * 10) / 10;
    total += sec;
    prevTool = tool.id; prevX = lx; prevY = ly;
    order += 1;
    layerCounts[layer] = (layerCounts[layer] || 0) + 1;
    if (!toolMap.has(tool.id)) toolMap.set(tool.id, { id: tool.id, name: tool.name, dia: tool.dia, type: tool.type, ops: 0, timeSec: 0 });
    const tm = toolMap.get(tool.id); tm.ops += 1; tm.timeSec = Math.round((tm.timeSec + sec) * 10) / 10;
    steps.push({ order, panelNr: panel.nr || '', panelName: panel.name || '', kind, layer, toolId: tool.id, toolName: tool.name, x: lx, y: ly, depth: Number(op.depth) || 0, dia: Number(op.dia) || 0, estSec: sec, axis: extra && extra.axis ? extra.axis : 'top' });
  };
  list.forEach((p) => {
    const c = cncOperations(p);
    c.vdrills.forEach((d) => addStep(p, 'drill', d, d.x, d.y));
    if (includeEdge) c.hdrills.forEach((d) => addStep(p, 'drill', d, d.x, d.y, { axis: 'edge' }));
    c.grooves.forEach((g) => addStep(p, 'groove', g, g.x1, g.y1, { toolHint: g.width }));
    c.cutouts.forEach((cu) => addStep(p, 'cutout', cu, cu.x, cu.y));
  });
  const tools = Array.from(toolMap.values());
  return {
    panels: list.length, tools, steps, layerCounts,
    totalOps: steps.length, totalTimeSec: Math.round(total * 10) / 10, totalTimeText: fmtTime(total),
    toolCount: tools.length
  };
}
export function cncSimulationHTML(panels, opts) {
  const plan = cncToolPlan(panels, opts);
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  let h = '';
  if (!plan.totalOps) return '<p class="muted">Brak operacji CNC.</p>';
  h += '<p class="muted"><b>Narzędzia:</b> ' + plan.tools.map((t) => esc(t.name) + ' (' + t.ops + ' op., ' + fmtTime(t.timeSec) + ')').join(' · ') + ' — <b>czas orientacyjny:</b> ' + esc(plan.totalTimeText) + ' (' + plan.totalOps + ' operacji)</p>';
  h += '<p class="muted"><b>Warstwy:</b> ' + Object.keys(plan.layerCounts).sort().map((k) => esc(k) + ': ' + plan.layerCounts[k]).join(' · ') + '</p>';
  h += '<table class="cuts"><thead><tr><th>#</th><th>Płyta</th><th>Warstwa</th><th>Narzędzie</th><th>Operacja</th><th>X</th><th>Y</th><th>Gł.</th><th>Czas</th></tr></thead><tbody>';
  plan.steps.slice(0, 300).forEach((s) => {
    h += '<tr><td>' + s.order + '</td><td>' + esc(s.panelNr) + '</td><td>' + esc(s.layer) + '</td><td>' + esc(s.toolName) + '</td><td>' + esc(s.kind) + (s.axis === 'edge' ? ' (krawędź)' : '') + '</td><td>' + mm(s.x) + '</td><td>' + mm(s.y) + '</td><td>' + mm(s.depth) + '</td><td>' + mm1(s.estSec) + ' s</td></tr>';
  });
  h += '</tbody></table>';
  if (plan.steps.length > 300) h += '<p class="muted">… pokazano pierwsze 300 z ' + plan.steps.length + ' operacji.</p>';
  return h;
}
// HPGL (ploter): SP1 = DRILL, SP2 = GROOVE, SP3 = CUTOUT.
export function buildHPGL(panels, opts) {
  const o = opts || {};
  const list = Array.isArray(panels) ? panels : [];
  const L = ['IN;', ';Stolarz CNC - HPGL (mm)'];
  list.forEach((p) => {
    const c = cncOperations(p);
    L.push(';PANEL ' + fold(panelNrPadded(c.nr)) + ' ' + fold(c.name || '') + ' ' + mm(c.w) + 'x' + mm(c.h) + 'x' + mm(c.t));
    if (c.vdrills.length) {
      L.push(';LAYER DRILL');
      L.push('SP1;');
      c.vdrills.forEach((d) => { L.push(';drill ' + mm(d.dia) + 'x' + mm(d.depth)); L.push('PU' + mm(d.x) + ',' + mm(d.y) + ';PD;CI' + mm(d.dia / 2) + ';PU;'); });
    }
    if (c.grooves.length) {
      L.push(';LAYER GROOVE');
      L.push('SP2;');
      c.grooves.forEach((g) => { L.push(';groove ' + mm(g.width) + 'x' + mm(g.depth)); L.push('PU' + mm(g.x1) + ',' + mm(g.y1) + ';PD;PA' + mm(g.x2) + ',' + mm(g.y2) + ';PU;'); });
    }
    if (c.cutouts.length) {
      L.push(';LAYER CUTOUT');
      L.push('SP3;');
      c.cutouts.forEach((cu) => {
        const x = cu.x, y = cu.y, w = cu.w, h = cu.h;
        L.push(';cutout ' + mm(w) + 'x' + mm(h) + ' r' + mm(cu.r));
        L.push('PU' + mm(x) + ',' + mm(y) + ';PD;PA' + mm(x + w) + ',' + mm(y) + ';PA' + mm(x + w) + ',' + mm(y + h) + ';PA' + mm(x) + ',' + mm(y + h) + ';PA' + mm(x) + ',' + mm(y) + ';PU;');
      });
    }
    if (c.hdrills.length) c.hdrills.forEach((d) => L.push(';edge drill ' + d.edge + ' D=' + mm(d.dia) + ' (horizontal spindle required)'));
  });
  L.push('SP0;');
  L.push('IN;');
  return L.join('\n') + '\n';
}
export function buildCNC(panels, opts) {
  const o = opts || {};
  const f = String(o.format || o.post || 'gcode').toLowerCase();
  if (f === 'hpgl' || f === 'plt') return buildHPGL(panels, o);
  if (f === 'btl') return buildBTL(panels, o);
  if (f === 'woodwop' || f === 'mpr') return buildWoodWop(panels, o);
  if (f === 'tcn') return buildTCN(panels, o);
  return buildGCode(panels, o);
}
