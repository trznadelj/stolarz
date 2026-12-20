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
import { panelNrPadded } from './drilling.js';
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
      grooves.push({ x1: Number(hole.x1) || 0, y1: Number(hole.y1) || 0, x2: Number(hole.x2) || 0, y2: Number(hole.y2) || 0, width: Number(hole.width) || 4, depth: Number(hole.depth) || 8 });
      continue;
    }
    if (hole.type === 'cutout') {
      cutouts.push({ x: Number(hole.x0 != null ? hole.x0 : (hole.x - hole.w / 2)) || 0, y: Number(hole.y0 != null ? hole.y0 : (hole.y - hole.h / 2)) || 0, w: Number(hole.w) || 0, h: Number(hole.h) || 0, r: Number(hole.r) || 0, depth: Number(hole.depth) || t });
      continue;
    }
    const op = { dia: Number(hole.dia) || 5, depth: Number(hole.depth) || 12, type: hole.type || 'drill' };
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
  const list = Array.isArray(panels) ? panels : [];
  const L = [];
  L.push(';Stolarz CNC - G-code (RS-274, mm)');
  L.push('G21 ; mm');
  L.push('G90 ; absolute');
  L.push('G17 ; XY plane');
  list.forEach((p) => {
    const c = cncOperations(p);
    L.push('');
    L.push(';PANEL ' + fold(panelNrPadded(c.nr)) + ' ' + fold(c.name || '') + ' ' + mm(c.w) + 'x' + mm(c.h) + 'x' + mm(c.t));
    L.push('G0 Z' + mm(safe));
    c.vdrills.forEach((d) => {
      L.push('G0 X' + mm(d.x) + ' Y' + mm(d.y) + ' F' + mm(feedRapid));
      L.push('G1 Z-' + mm(d.depth) + ' F' + mm(feedPlunge));
      L.push('G0 Z' + mm(safe));
    });
    c.grooves.forEach((g) => {
      L.push(';groove ' + mm(g.width) + 'x' + mm(g.depth));
      L.push('G0 X' + mm(g.x1) + ' Y' + mm(g.y1));
      L.push('G1 Z-' + mm(g.depth) + ' F' + mm(feedPlunge));
      L.push('G1 X' + mm(g.x2) + ' Y' + mm(g.y2) + ' F' + mm(feedCut));
      L.push('G0 Z' + mm(safe));
    });
    c.cutouts.forEach((cu) => {
      L.push(';cutout ' + mm(cu.w) + 'x' + mm(cu.h) + ' r' + mm(cu.r));
      L.push('G0 X' + mm(cu.x) + ' Y' + mm(cu.y));
      L.push('G1 Z-' + mm(cu.depth) + ' F' + mm(feedPlunge));
      L.push('G1 X' + mm(cu.x + cu.w) + ' Y' + mm(cu.y) + ' F' + mm(feedCut));
      L.push('G1 X' + mm(cu.x + cu.w) + ' Y' + mm(cu.y + cu.h));
      L.push('G1 X' + mm(cu.x) + ' Y' + mm(cu.y + cu.h));
      L.push('G1 X' + mm(cu.x) + ' Y' + mm(cu.y));
      L.push('G0 Z' + mm(safe));
    });
    c.hdrills.forEach((d) => {
      L.push(';edge drill ' + d.edge + ' D=' + mm(d.dia) + ' (horizontal spindle required)');
    });
  });
  L.push('G0 Z' + mm(safe));
  L.push('M30');
  return L.join('\n') + '\n';
}

// ---------- pliki (nazwy) ----------
export function cncFileName(panel, ext) {
  const nr = panelNrPadded(panel.nr || 'P00');
  const slug = fold(panel.name || 'plyta').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24) || 'plyta';
  return nr + '_' + slug + '.' + ext;
}
