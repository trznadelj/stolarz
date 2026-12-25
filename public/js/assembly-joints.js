// S164 (geometria poprawiona w S173): rysunek „Mimośród czy konfirmat?” — co zostaje na zewnątrz.
// Źródło prawdy: drilling.js (connectorHolesForPanel / eccentricCamLayout) + cabinet-core.js.
// Minifix 15 w standardowym narożniku (topOverlap='top', np. szafka — wierzch i dno nachodzą na boki):
//  - płyta A (wierzch): w LICU (spód wierzchu, od wnętrza) ślepy otwór Ø5×12 na gwint śruby + 2 otwory Ø8
//    na kołki Ø8×30 (po obu stronach śruby, ±30 mm wzdłuż linii złącza) — wszystkie osie prostopadłe do lica A;
//  - płyta B (bok): w GÓRNEJ KRAWĘDZI tunel Ø8×34 + 2 otwory Ø8 na kołki; kieszeń Ø15×14 w WEWNĘTRZNEJ stronie
//    boku, środek 34 mm od górnej krawędzi (koniec tunelu, na osi śruby/tunelu), tarcza z krzyżakiem widoczna
//    od wnętrza szafki (oś kieszeni prostopadła do lica B, czyli prostopadła do osi śruby);
//  - brak otworu Ø8 w licu płyty A; brak tunelu Ø8×34 w krawędzi płyty A;
//  - konfirmat 7×50 (S179): łeb Ø9,5 z gniazdem Hex 4 wpuszczony równo z licem (nie wystaje — zakryty naklejką lub
//    zaślepką plastikową), trzpień Ø7, L=50 mm, wkręt w dolnej krawędzi boku (otwór Ø5×34).
// Przy topOverlap='sides' (np. szafka kuchenna): płyta A = bok (Ø5×12 + 2× Ø8 w wewnętrznej stronie),
// płyta B = wierzch/dno (tunel Ø8×34 + 2× Ø8 w bocznej krawędzi, kieszeń Ø15 w spodzie wierzchu / górze dna 34 mm od krawędzi);
// łeb konfirmatu Ø9,5 Hex 4 wpuszczony równo z licem (nie wystaje), trzpień Ø7, L=50 mm.
import { t } from './i18n.js';
import { escXml as esc } from './format.js';

const W = 700, H = 288;
const TH = 26;              // grubość płyty na rysunku (px) = 18 mm
const MM = TH / 18;         // skala: px na mm
const AX0 = 20, AX1 = 320;  // płyta A (pozioma)
const BX0 = 226, BX1 = 252; // płyta B w przekroju konfirmatu (pionowa), środek 239

function palette(mono) {
  if (mono) return {
    board: '#f2f2f2', boardStroke: '#000000', hole: '#ffffff', holeStroke: '#000000',
    text: '#000000', muted: '#333333', accent: '#000000', metal: '#c9c9c9', metalStroke: '#000000', leader: '#555555',
    sleeve: '#333333', dowel: '#dddddd', dowelStroke: '#000000'
  };
  return {
    board: '#2c303a', boardStroke: '#a7b0c2', hole: '#16181d', holeStroke: '#c9d3e6',
    text: '#e8e9ec', muted: '#b6bfce', accent: '#f0c36a', metal: '#9aa3b5', metalStroke: '#e2e8f2', leader: '#8a93a3',
    sleeve: '#1b1c20', dowel: '#c9a26b', dowelStroke: '#8a6a3f'
  };
}

function txt(x, y, s, P, o) {
  o = o || {};
  return '<text x="' + x + '" y="' + y + '" fill="' + (o.fill || P.text) + '" font-size="' + (o.size || 10.5) + '"'
    + (o.bold ? ' font-weight="700"' : '') + (o.mid ? ' text-anchor="middle"' : '')
    + ' font-family="Segoe UI, Arial, sans-serif">' + esc(s) + '</text>';
}
function box(x, y, w, h, fill, stroke, o) {
  o = o || {};
  return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"'
    + (o.rx ? ' rx="' + o.rx + '"' : '') + (o.cls ? ' class="' + o.cls + '"' : '')
    + ' fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + (o.sw || 1.2) + '"/>';
}
function leader(x1, y1, x2, y2, P) {
  return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + P.leader + '" stroke-width="0.8" stroke-dasharray="2.5 2"/>'
    + '<circle cx="' + x2 + '" cy="' + y2 + '" r="1.6" fill="' + P.leader + '"/>';
}

// (a) Mimośród Minifix 15 (S173): płyta A = wierzch (poziomo) — w LICU/spodzie: Ø5×12 (śruba, gwint) + 2× Ø8 (kołki);
//     płyta B = bok (pionowo pod spodem, krawędź górna) — w KRAWĘDZI tunel Ø8×34 + 2× Ø8 (kołki),
//     w LICU od wnętrza kieszeń Ø15×14 na tarczę, środek 34 mm od krawędzi (koniec tunelu, na osi śruby/tunelu).
function eccentricDrawing(P) {
  let s = '';
  const topY0 = 58, topY1 = topY0 + TH;          // płyta A (wierzch): 58..84 (18 mm)
  const sideX0 = AX1 - TH, sideX1 = AX1;         // płyta B (bok) pod prawą krawędzią wierzchu
  const sideCx = (sideX0 + sideX1) / 2;          // środek grubości boku = oś śruby / tunelu / kołków
  const tunnelW = 8 * MM, tunnelD = 34 * MM;     // tunel Ø8×34 w górnej krawędzi boku (B)
  const pocketD = 14 * MM, pocketH = 15 * MM;    // kieszeń Ø15×14 w wewnętrznej stronie boku (B): gł. 14 mm, Ø15
  const pocketCy = topY1 + tunnelD;              // środek kieszeni 34 mm od górnej krawędzi (oś śruby/tunelu)
  const faceD = 12 * MM, faceW = 5 * MM;         // ślepy otwór Ø5×12 w licu płyty A (gwint śruby)
  s += txt(20, 22, '(a)', P, { bold: true, size: 11 });
  s += txt(170, 22, t('asm.jc.ecc.title'), P, { mid: true, bold: true, size: 12.5, fill: P.accent });
  // powierzchnia zewnętrzna (góra wierzchu) — brak otworów
  s += txt(20, 44, t('asm.jc.svg.outside'), P, { bold: true, size: 10, fill: P.accent });
  s += '<line x1="118" y1="48" x2="118" y2="56" stroke="' + P.accent + '" stroke-width="1"/>';
  s += '<circle cx="118" cy="56" r="1.8" fill="' + P.accent + '"/>';
  // płyta A (wierzch, poziomo) i płyta B (bok, pionowo pod prawą krawędzią wierzchu)
  s += box(AX0, topY0, AX1 - AX0, TH, P.board, P.boardStroke, { rx: 1, cls: 'jc-board' });
  s += txt(28, 75, t('asm.jc.svg.boardA'), P, { size: 10, fill: P.muted });
  s += box(sideX0, topY1, TH, 140, P.board, P.boardStroke, { rx: 1, cls: 'jc-board' });
  s += txt(206, 152, t('asm.jc.svg.boardB'), P, { size: 9.5, fill: P.muted });
  // tunel Ø8×34 w górnej krawędzi boku (B) — od krawędzi w dół do kieszeni
  s += box(sideCx - tunnelW / 2, topY1, tunnelW, tunnelD, P.hole, P.holeStroke, { rx: 2, cls: 'jc-tunnel' });
  // kieszeń Ø15×14 w wewnętrznej stronie boku (B), środek 34 mm od krawędzi (na osi tunelu)
  s += box(sideX0, pocketCy - pocketH / 2, pocketD, pocketH, P.hole, P.holeStroke, { rx: 3, cls: 'jc-cam' });
  // tarcza Ø15 w kieszeni, równo z licem wewnętrznym (x = sideX0); krzyżak widoczny od wnętrza szafki (w lewo)
  const camW = (14 - 0.8) * MM, camH = (15 - 0.3) * MM;
  s += box(sideX0, pocketCy - camH / 2, camW, camH, P.metal, P.metalStroke, { rx: 3, cls: 'jc-cam-body' });
  const cxCross = sideX0 + 3.0;
  s += '<line x1="' + (cxCross - 3.4) + '" y1="' + pocketCy + '" x2="' + (cxCross + 3.4) + '" y2="' + pocketCy + '" stroke="' + P.hole + '" stroke-width="1.6"/>';
  s += '<line x1="' + cxCross + '" y1="' + (pocketCy - 3.4) + '" x2="' + cxCross + '" y2="' + (pocketCy + 3.4) + '" stroke="' + P.hole + '" stroke-width="1.6"/>';
  // 2 kołki Ø8×30 w tej samej osi pionowej (w licu A i w krawędzi B) — linia przerywana
  const dowelHalf = 15 * MM, dowelW = 8 * MM;
  s += '<rect x="' + (sideCx - dowelW / 2) + '" y="' + (topY1 - dowelHalf) + '" width="' + dowelW + '" height="' + (2 * dowelHalf) + '" rx="2" class="jc-dowel" fill="' + P.dowel + '" fill-opacity="0.3" stroke="' + P.dowelStroke + '" stroke-width="1" stroke-dasharray="3 2"/>';
  // śruba MM11-34-EU: tuleja Ø8 w tunelu → kołnierz Ø8 przy tarczy (koniec tunelu) → gwint Ø5×12 w licu płyty A
  const sleeveW = 7.2 * MM, sleeveD = (34 - 7) * MM;
  s += box(sideCx - sleeveW / 2, topY1, sleeveW, sleeveD, P.sleeve, P.metalStroke, { rx: 1.5, cls: 'jc-sleeve' });
  const collarH = 7 * MM;
  s += box(sideCx - tunnelW / 2, topY1 + sleeveD, tunnelW, collarH, P.metal, P.metalStroke, { rx: 1.5, cls: 'jc-bolt' });
  // gwint Ø5×12 w LICU płyty A (w górę od spodu wierzchu) + zwoje
  s += box(sideCx - faceW / 2, topY1 - faceD, faceW, faceD, P.metal, P.metalStroke, { rx: 1, cls: 'jc-bolt' });
  for (let i = 0; i < 4; i++) {
    const ty = topY1 - faceD + 3 + i * (faceD - 6) / 3;
    s += '<line x1="' + (sideCx - faceW / 2) + '" y1="' + ty + '" x2="' + (sideCx + faceW / 2) + '" y2="' + ty + '" stroke="' + P.metalStroke + '" stroke-width="0.6"/>';
  }
  // opis od strony wnętrza szafki
  s += txt(20, 108, t('asm.jc.svg.inside'), P, { bold: true, size: 10, fill: P.accent });
  s += txt(20, 126, t('asm.jc.svg.cam'), P, { size: 10 });
  s += leader(196, 122, sideX0 + 5, pocketCy - 7, P);
  s += txt(20, 164, t('asm.jc.svg.boltEdge'), P, { size: 10 });
  s += leader(200, 160, sideCx, topY1 - faceD + 6, P);
  s += txt(20, 200, t('asm.jc.svg.dowel'), P, { size: 10 });
  s += leader(108, 196, sideCx, topY1 - dowelHalf + 4, P);
  return s;
}

// (b) Konfirmat: płyta A = dno (poziomo na dole), płyta B = bok (pionowo nad dnem).
function confirmatDrawing(P) {
  let s = '';
  s += txt(20, 22, '(b)', P, { bold: true, size: 11 });
  s += txt(170, 22, t('asm.jc.con.title'), P, { mid: true, bold: true, size: 12.5, fill: P.accent });
  // płyta B (bok) i płyta A (dno)
  s += box(BX0, 62, BX1 - BX0, 140, P.board, P.boardStroke, { rx: 1, cls: 'jc-board' });
  s += txt(258, 114, t('asm.jc.svg.boardBSide'), P, { size: 10, fill: P.muted });
  s += box(AX0, 202, AX1 - AX0, TH, P.board, P.boardStroke, { rx: 1, cls: 'jc-board' });
  s += txt(30, 219, t('asm.jc.svg.boardA2'), P, { size: 10, fill: P.muted });
  // otwór Ø8 na wylot w dnie + otwór Ø5 w dolnej krawędzi boku
  s += box(233, 202, 12, 26, P.hole, P.holeStroke, { rx: 1, cls: 'jc-hole' });
  s += box(236.6, 155, 4.8, 47, P.hole, P.holeStroke, { rx: 1.5, cls: 'jc-edgehole' });
  // S179: wkręt konfirmat 7×50 — trzpień Ø7 przez dno (otwór Ø8) w krawędź boku (otwór Ø5×34);
  // łeb stożkowy Ø9,5 z gniazdem Hex 4 wpuszczony równo z licem dna (nie wystaje poza płytę;
  // spód dna = y 228, czoło łba na 227,6 = 0,3 mm pod licem). Gniazdo Hex 4 (w świetle 4 mm, gł. 4 mm).
  s += box(237.6, 152, 2.8, 70.6, P.metal, P.metalStroke, { rx: 1, cls: 'jc-bolt' });
  for (let i = 0; i < 8; i++) {
    const ty = 165 + i * 6.4;
    s += '<line x1="237.5" y1="' + ty + '" x2="240.5" y2="' + ty + '" stroke="' + P.metalStroke + '" stroke-width="0.55" class="jc-thread"/>';
  }
  s += box(232.15, 223.55, 13.7, 4.05, P.metal, P.metalStroke, { rx: 1.2, cls: 'jc-head' });
  s += '<rect x="236.1" y="223.9" width="5.8" height="3.7" rx="0.6" class="jc-hex" fill="' + P.hole + '" stroke="' + P.metalStroke + '" stroke-width="0.45"/>';
  s += '<line x1="232.15" y1="227.6" x2="245.85" y2="227.6" stroke="' + P.metalStroke + '" stroke-width="0.8"/>';
  // opis od strony wnętrza i od zewnątrz (od spodu)
  s += txt(20, 110, t('asm.jc.svg.inside'), P, { bold: true, size: 10, fill: P.accent });
  s += txt(20, 126, t('asm.jc.svg.insideHole'), P, { size: 10 });
  s += leader(120, 122, 237, 206, P);
  s += txt(20, 164, t('asm.jc.svg.edge'), P, { size: 10 });
  s += leader(112, 160, 237, 176, P);
  s += txt(12, 268, t('asm.jc.svg.outsideHead'), P, { bold: true, size: 8.5, fill: P.accent });
  s += leader(178, 264, 239, 231, P);
  return s;
}

// Sam rysunek SVG (dwa przekroje obok siebie). opts.mono = paleta czarno-biała do druku/PDF.
export function jointCompareSVG(opts) {
  const P = palette(!!(opts && opts.mono));
  return '<svg class="jc-svg" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + esc(t('asm.jc.title')) + '">'
    + '<g>' + eccentricDrawing(P) + '</g>'
    + '<g transform="translate(350,0)">' + confirmatDrawing(P) + '</g>'
    + '</svg>';
}

// Sekcja do instrukcji składania (karta w kroku „Korpus” + wzmianka w „Katalogu okuć”).
export function jointCompareHTML(opts) {
  const svg = jointCompareSVG({ mono: !!(opts && opts.mono) });
  return '<div class="card joint-compare" id="joint-compare">'
    + '<h3 class="jc-title">' + esc(t('asm.jc.title')) + '</h3>'
    + '<p class="jc-intro">' + esc(t('asm.jc.intro')) + '</p>'
    + svg
    + '<div class="jc-legend">'
    + '<div class="jc-item jc-ecc"><b>' + esc(t('asm.jc.ecc.title')) + '</b><ul>'
    + '<li>' + esc(t('asm.jc.ecc.outside')) + '</li>'
    + '<li>' + esc(t('asm.jc.ecc.inside')) + '</li>'
    + '<li>' + esc(t('asm.jc.ecc.edge')) + '</li></ul></div>'
    + '<div class="jc-item jc-con"><b>' + esc(t('asm.jc.con.title')) + '</b><ul>'
    + '<li>' + esc(t('asm.jc.con.outside')) + '</li>'
    + '<li>' + esc(t('asm.jc.con.inside')) + '</li>'
    + '<li>' + esc(t('asm.jc.con.edge')) + '</li>'
    + '<li class="jc-dims">' + esc(t('asm.jc.con.dims')) + '</li></ul></div>'
    + '</div>'
    + '<p class="jc-note">' + esc(t('asm.jc.note')) + ' ' + esc(t('asm.jc.noteSides')) + '</p>'
    + '<p class="jc-note jc-params">' + esc(t('asm.jc.params')) + '</p>'
    + '<p class="jc-scale">' + esc(t('asm.jc.svg.scale')) + '</p>'
    + '</div>';
}
