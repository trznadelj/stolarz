import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import {
  buildDiagramParts, renderAssemblySVG, partsBounds, explodeParts, partJoinPoints, partCenter, rotMatrix
} from '../../public/js/assembly-diagram.js';

function drawerRows() {
  return [
    { nr: 'P1', name: 'Szuflada 1 — front', elType: 'drawer', elId: 'd1', part: 'front', partIndex: 0, w: 594, h: 282, t: 18, transform: { x: 0, y: 0, z: 0 }, holes: [] },
    { nr: 'P2', name: 'Szuflada 1 — bok', elType: 'drawer', elId: 'd1', part: 'bok', partIndex: 0, w: 500, h: 160, t: 18, transform: { x: 0, y: 0, z: 0 }, holes: [] },
    { nr: 'P3', name: 'Szuflada 1 — bok', elType: 'drawer', elId: 'd1', part: 'bok', partIndex: 1, w: 500, h: 160, t: 18, transform: { x: 0, y: 0, z: 0 }, holes: [] },
    { nr: 'P4', name: 'Szuflada 1 — tył', elType: 'drawer', elId: 'd1', part: 'tył', partIndex: 0, w: 558, h: 142, t: 18, transform: { x: 0, y: 0, z: 0 }, holes: [] },
    { nr: 'P5', name: 'Szuflada 1 — dno', elType: 'drawer', elId: 'd1', part: 'dno', partIndex: 0, w: 558, h: 500, t: 16, transform: { x: 0, y: 0, z: 0 }, holes: [] }
  ];
}

test('assembly-diagram: części szuflady mają realne, różne położenie (front, boki, tył, dno)', () => {
  const parts = buildDiagramParts(drawerRows());
  assert.equal(parts.length, 5);
  const byNr = Object.fromEntries(parts.map((p) => [p.nr, p]));
  // front: płyta w oryginalnej orientacji, wysunięta na +Z (przed płaszczyznę frontu)
  assert.deepEqual([byNr.P1.dx, byNr.P1.dy, byNr.P1.dz], [594, 282, 18]);
  assert.equal(byNr.P1.oz, 9);
  // boki: grubość wzdłuż X, wysokość wzdłuż Y, głębokość wzdłuż Z; po obu stronach skrzyni
  assert.deepEqual([byNr.P2.dx, byNr.P2.dy, byNr.P2.dz], [18, 160, 500]);
  assert.deepEqual([byNr.P3.dx, byNr.P3.dy, byNr.P3.dz], [18, 160, 500]);
  assert.ok(Math.abs(byNr.P2.ox + byNr.P3.ox) < 1e-6, 'boki symetrycznie');
  assert.ok(byNr.P2.ox < 0 && byNr.P3.ox > 0);
  assert.ok(Math.abs(byNr.P2.ox) > 250, 'bok na zewnątrz dna: ' + byNr.P2.ox);
  assert.ok(byNr.P2.oz < 0 && byNr.P2.oz > -260, 'skrzynia za frontem: ' + byNr.P2.oz);
  // tył: za skrzynią, nad dnem
  assert.equal(byNr.P4.oz, -500 + 9);
  assert.ok(byNr.P4.oy > byNr.P5.oy, 'tył nad dnem');
  // dno: płasko, w środku skrzyni
  assert.deepEqual([byNr.P5.dx, byNr.P5.dy, byNr.P5.dz], [558, 16, 500]);
  assert.equal(byNr.P5.oz, -250);
  // wszystkie środki różne (wcześniej części leżały w jednym punkcie)
  const centers = parts.map((p) => JSON.stringify(partCenter(p).map((v) => Math.round(v * 10) / 10)));
  assert.equal(new Set(centers).size, 5);
  // granice skrzyni: głębokość ~500 + front
  const b = partsBounds(parts);
  assert.ok(b.d >= 500 && b.d <= 600, 'głębokość skrzyni: ' + b.d);
});

test('assembly-diagram: panel bez obrotu zachowuje wymiary i środek; bounds liczy gabaryty', () => {
  const rows = [
    { nr: 'P1', name: 'Płyta', elType: 'panel', w: 600, h: 400, t: 18, transform: { x: 10, y: 20, z: 30 } }
  ];
  const parts = buildDiagramParts(rows);
  assert.equal(parts.length, 1);
  assert.deepEqual([parts[0].dx, parts[0].dy, parts[0].dz], [600, 400, 18]);
  assert.deepEqual(partCenter(parts[0]), [10, 20, 30]);
  const b = partsBounds(parts);
  assert.equal(Math.round(b.w), 600);
  assert.equal(Math.round(b.h), 400);
  assert.equal(Math.round(b.d), 18);
});

test('assembly-diagram: widok rozstrzelony wysuwa tylko części bieżącego kroku', () => {
  const rows = [
    { nr: 'P1', name: 'Bok L', elType: 'panel', w: 560, h: 720, t: 18, transform: { x: -291, y: 0, z: 0, ry: Math.PI / 2 } },
    { nr: 'P2', name: 'Bok P', elType: 'panel', w: 560, h: 720, t: 18, transform: { x: 291, y: 0, z: 0, ry: Math.PI / 2 } },
    { nr: 'P3', name: 'Półka', elType: 'panel', w: 560, h: 540, t: 18, transform: { x: 0, y: 100, z: 0, rx: Math.PI / 2 } }
  ];
  const parts = buildDiagramParts(rows);
  const b0 = partsBounds(parts);
  const exploded = explodeParts(parts, new Set(['P1', 'P2']));
  // P3 (kontekst) zostaje na miejscu
  assert.equal(exploded.find((p) => p.nr === 'P3').cx, parts.find((p) => p.nr === 'P3').cx);
  // P1/P2 odsunięte na zewnątrz wzdłuż X (normalna płyty)
  const p1 = exploded.find((p) => p.nr === 'P1'), p2 = exploded.find((p) => p.nr === 'P2');
  assert.ok(p1.cx < -291 - 100, 'P1 w lewo: ' + p1.cx);
  assert.ok(p2.cx > 291 + 100, 'P2 w prawo: ' + p2.cx);
  assert.ok(Array.isArray(p1.guideFrom), 'ślad miejsca złożenia');
  const b1 = partsBounds(exploded);
  assert.ok(b1.w > b0.w * 1.5, 'widok szerszy: ' + b0.w + ' → ' + b1.w);
});

test('assembly-diagram: punkty łączeń tylko dla widocznych ścianek i typów połączeniowych', () => {
  const base = {
    nr: 'P1', name: 'Bok', elType: 'panel', w: 500, h: 700, t: 18,
    transform: { x: 0, y: 0, z: 0 },
    holes: [
      { type: 'confirmat-face', side: 'face', faceSign: 1, dia: 8, depth: 13, x: 100, y: 200 },
      { type: 'system32', side: 'face', faceSign: 1, dia: 5, depth: 12, x: 37, y: 300 },
      { type: 'handle', side: 'face', faceSign: 1, dia: 5, depth: 12, x: 250, y: 600 },
      { type: 'confirmat-edge', side: 'edge', edge: 'top', dia: 5, depth: 34, x: 100, y: 0 }
    ]
  };
  const front = buildDiagramParts([base])[0];
  const pts = partJoinPoints(front);
  assert.equal(pts.length, 2, 'confirmat-face + confirmat-edge (bez system32 i handle)');
  const types = pts.map((p) => p.type).sort();
  assert.deepEqual(types, ['confirmat-edge', 'confirmat-face']);
  // obrót o 180° wokół X — lico (+Z) jest niewidoczne, a górna krawędź staje się dolną (też niewidoczna)
  const back = buildDiagramParts([Object.assign({}, base, { transform: { x: 0, y: 0, z: 0, rx: Math.PI } })])[0];
  assert.equal(partJoinPoints(back).length, 0);
});

test('assembly-diagram: renderuje SVG z wymiarowaniem, etykietami i widokiem rozstrzelonym', () => {
  i18n.setLang('pl');
  const rows = [
    { nr: 'P1', name: 'Bok', elType: 'panel', w: 600, h: 400, t: 18, transform: { x: 0, y: 0, z: 0 }, holes: [{ type: 'confirmat-face', side: 'face', faceSign: 1, dia: 8, depth: 13, x: 100, y: 200 }] },
    { nr: 'P2', name: 'Półka', elType: 'panel', w: 560, h: 380, t: 18, transform: { x: 0, y: 150, z: 0 } }
  ];
  const parts = buildDiagramParts(rows);
  const svg = renderAssemblySVG({ parts, highlight: ['P1'], stepNo: 3 });
  assert.match(svg, /^<svg class="step-diagram" viewBox="0 0 560 \d+"/);
  assert.ok((svg.match(/<polygon/g) || []).length >= 6, 'ścianki');
  assert.ok(svg.includes('Krok 3'), 'numer kroku PL');
  assert.ok(svg.includes('>P1<') && svg.includes('>P2<'), 'numery pozycji');
  assert.ok(svg.includes('>600 mm<'), 'szerokość gabarytowa');
  assert.ok(svg.includes('>540 mm<'), 'wysokość gabarytowa (400 + półka nad płytą)');
  assert.ok(svg.includes('>18 mm<'), 'głębokość gabarytowa');
  // części bieżącego kroku: pełne bursztynowe ścianki; kontekst: przygaszone „duchy"
  assert.ok(svg.includes('fill-opacity="0.42"'), 'duchy kontekstu');
  assert.match(svg, /fill="rgb\(2[0-4]\d,[12]\d\d,[12]\d\d\)"/, 'bursztynowe ścianki kroku');
  // punkt łączenia (kolor typu confirmat-face z drilling.js)
  assert.ok(svg.includes('#f2b84b'), 'znacznik otworu łącznika');

  // EN: numer kroku po angielsku
  i18n.setLang('en');
  const svgEn = renderAssemblySVG({ parts, highlight: ['P1'], stepNo: 3 });
  assert.ok(svgEn.includes('Step 3') && !svgEn.includes('Krok 3'));
  i18n.setLang('pl');

  // widok rozstrzelony: linie prowadzące, bez wymiarów gabarytowych
  const partsExp = buildDiagramParts([
    { nr: 'P1', name: 'Bok', elType: 'panel', w: 600, h: 400, t: 18, transform: { x: 0, y: 0, z: 0 } },
    { nr: 'P2', name: 'Front', elType: 'door', w: 600, h: 400, t: 18, transform: { x: 0, y: 0, z: 200 } }
  ]);
  const exp = renderAssemblySVG({ parts: partsExp, highlight: ['P1', 'P2'], mode: 'exploded', stepNo: 3 });
  assert.ok(exp.includes('stroke-dasharray="4 3"'), 'linie prowadzące rozstrzelenia');
  assert.ok(!/>\d+ mm<\/text>/.test(exp), 'brak wymiarów w widoku rozstrzelonym');
  // części wysunięte są dalej od siebie niż w widoku złożonym
  const bx = partsBounds(partsExp);
  const exSvg = renderAssemblySVG({ parts: partsExp, highlight: ['P1', 'P2'], mode: 'exploded' });
  assert.ok(exSvg.length > 0 && exSvg !== exp);
  assert.ok(bx.d >= 200 && bx.d <= 230, 'gabaryt złożeniowy: ' + bx.d);

  // brak wyróżnienia → wszystkie części bieżącego kroku (bez duchów)
  const all = renderAssemblySVG({ parts, highlight: [] });
  assert.ok(!all.includes('fill-opacity="0.42"'));
});

test('assembly-diagram: etykiety numerów nie nakładają się na siebie', () => {
  const rows = [
    { nr: 'P1', name: 'A', elType: 'panel', w: 600, h: 400, t: 18, transform: { x: 0, y: 0, z: 0 } },
    { nr: 'P2', name: 'B', elType: 'panel', w: 600, h: 400, t: 18, transform: { x: 0, y: 0, z: 0 } }
  ];
  const svg = renderAssemblySVG({ parts: buildDiagramParts(rows), highlight: ['P1', 'P2'], stepNo: 1 });
  const rects = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="4"/g)]
    .map((m) => ({ x: +m[1], y: +m[2], w: +m[3], h: +m[4] }));
  assert.equal(rects.length, 2);
  const [a, b] = rects;
  const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  assert.equal(overlap, false, 'etykiety P1/P2 nie mogą się nakładać');
});

test('assembly-diagram: tryb mono (druk B&W) rysuje tylko szarości, bez akcentów i bez wymiarów na okładce', () => {
  i18n.setLang('pl');
  const rows = [
    { nr: 'P1', name: 'Bok', elType: 'panel', w: 600, h: 400, t: 18, transform: { x: 0, y: 0, z: 0 }, holes: [{ type: 'confirmat-face', side: 'face', faceSign: 1, dia: 8, depth: 13, x: 100, y: 200 }] },
    { nr: 'P2', name: 'Półka', elType: 'panel', w: 560, h: 380, t: 18, transform: { x: 0, y: 150, z: 0 } }
  ];
  const parts = buildDiagramParts(rows);
  const svg = renderAssemblySVG({ parts, highlight: ['P1'], stepNo: 2, mono: true });
  assert.ok(svg.includes('fill="#ffffff"'), 'białe tła plakietek');
  assert.ok(!svg.includes('#f2c66d') && !svg.includes('#8d95a6') && !svg.includes('#b8c0d0'), 'brak kolorów akcentów');
  const rgb = [...svg.matchAll(/(?:fill|stroke)="rgb\((\d+),(\d+),(\d+)\)"/g)];
  assert.ok(rgb.length > 0, 'są wypełnienia szare');
  rgb.forEach((m) => assert.ok(m[1] === m[2] && m[2] === m[3], 'kolor rgb(' + m[1] + ',' + m[2] + ',' + m[3] + ') nie jest szary'));
  // okładka: bez numerów pozycji i bez wymiarowania (wymiary są w tabeli)
  const cover = renderAssemblySVG({ parts, highlight: [], mono: true, labels: false, showDims: false });
  assert.ok(!cover.includes(' mm</text>'), 'brak wymiarów na okładce');
  assert.ok(!cover.includes('>P1<') && !cover.includes('>P2<'), 'brak etykiet pozycji na okładce');
  assert.ok(cover.includes('<polygon'), 'geometria nadal jest rysowana');
});

