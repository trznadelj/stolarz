import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { buildDiagramParts } from '../../public/js/assembly-diagram.js';
import {
  letterForIndex, buildLetters, buildFittings, fittingsHTML, toolsHTML, boardListHTML, drillNoteHTML,
  shortStepTitle, zoomForStep, renderIkeaStepSVG, ikeaStepCardHTML, fittingIconSVG, toolIconSVG
} from '../../public/js/assembly-ikea.js';

const ROOT = new URL('../../', import.meta.url);

function sampleRows() {
  return [
    { nr: 'P1', name: 'Bok lewy', w: 560, h: 640, t: 18, transform: { x: 0, y: 0, z: 0 },
      holes: [
        { type: 'confirmat-face', side: 'face', faceSign: 1, dia: 8, depth: 13, x: 100, y: 100 },
        { type: 'confirmat-face', side: 'face', faceSign: 1, dia: 8, depth: 13, x: 100, y: 500 },
        { type: 'hinge-plate', side: 'face', faceSign: 1, dia: 5, depth: 13, x: 37, y: 100 }
      ] },
    { nr: 'P2', name: 'Półka', w: 560, h: 500, t: 18, transform: { x: 0, y: 100, z: 0 },
      holes: [{ type: 'dowel', side: 'face', faceSign: 1, dia: 8, depth: 12, x: 50, y: 50 }] }
  ];
}

function sampleData() {
  return {
    rows: sampleRows(),
    hardware: { confirmat: 8, eccentric: 4, dowel: 8, hinge: 2, runnerScrew: 8, legs: 4, through: 2 },
    eccentricVariants: [['ecc-15-34', 4]],
    throughVariants: [['thr-m6-60', 2]],
    hinges: [['blum-clip', 2]],
    runners: [{ id: 'lm-rolkowa', length: 500, count: 1 }],
    handles: [['bar-128-black', 2]]
  };
}

function assertGrayscale(svg, label) {
  for (const m of svg.matchAll(/#([0-9a-fA-F]{6})/g)) {
    const h = m[1].toLowerCase();
    assert.ok(h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4, 6), label + ': kolor #' + h + ' nie jest szary');
  }
  for (const m of svg.matchAll(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/g)) {
    assert.ok(m[1] === m[2] && m[2] === m[3], label + ': rgb(' + m[1] + ',' + m[2] + ',' + m[3] + ') nie jest szary');
  }
}

test('S170: litery płyt A, B, C… wg kolejności P01..Pxx', () => {
  assert.equal(letterForIndex(0), 'A');
  assert.equal(letterForIndex(1), 'B');
  assert.equal(letterForIndex(25), 'Z');
  assert.equal(letterForIndex(26), 'AA');
  const map = buildLetters(sampleRows());
  assert.deepEqual(map, { P1: 'A', P2: 'B' });
  const rows17 = Array.from({ length: 17 }, (_, i) => ({ nr: 'P' + (i + 1) }));
  const m17 = buildLetters(rows17);
  assert.equal(m17.P1, 'A');
  assert.equal(m17.P17, 'Q');
  assert.equal(new Set(Object.values(m17)).size, 17);
});

test('S170: strona narzędzi i zasad (PL/EN) — ikonki + krótkie podpisy', () => {
  i18n.setLang('pl');
  const pl = toolsHTML();
  assert.ok(pl.includes('class="pr-section pr-tools"'), 'sekcja narzędzi');
  assert.equal((pl.match(/class="tool-item"/g) || []).length, 11, '11 narzędzi (S225b: frezy puszkowe Ø15/Ø35, wiertła kręte; S270: wkrętarka + kątownik)');
  assert.equal((pl.match(/class="rule-item"/g) || []).length, 7, '7 zasad (S176 + S225b: szablony zawiasów, mimośrodów i konfirmatów)');
  assert.ok(pl.includes('Narzędzia i zasady'));
  assert.ok(pl.includes('Śrubokręt PZ2') && pl.includes('Wkrętarka') && pl.includes('Kątownik') && pl.includes('Wiertła kręte Ø5 · Ø8') && pl.includes('Frez puszkowy (sernik) Ø15 — mimośród') && pl.includes('Frez puszkowy (sernik) Ø35 — zawias'));
  assert.ok(pl.includes('data-rule="hingetpl"') && pl.includes('szablon (wzornik) do zawiasów'), 'S176: ikona szablonu do zawiasów');
  assert.ok(pl.includes('data-rule="eccentrictpl"') && pl.includes('data-rule="confirmatdepth"'), 'S225b: szablony mimośrodów i konfirmatów');
  assert.ok(pl.includes('Młotek') && pl.includes('Ołówek') && pl.includes('Miarka') && pl.includes('Poziomica') && pl.includes('Kątownik'));
  assert.ok(pl.includes('Najpierw przeczytaj instrukcję') && pl.includes('Kładź płyty na kartonie'));
  assert.ok(pl.includes('Meble wysokie montuj w dwie osoby') && pl.includes('Przymocuj do ściany'));
  assert.ok((pl.match(/<svg class="tool-icon/g) || []).length === 11);
  assert.ok((pl.match(/<svg class="rule-icon/g) || []).length === 7);
  assertGrayscale(pl, 'tools PL');

  i18n.setLang('en');
  const en = toolsHTML();
  assert.ok(en.includes('Tools and rules') && en.includes('Screwdriver PZ2') && en.includes('Read the instructions first'));
  assert.ok(en.includes('Lay boards on cardboard') && en.includes('Anchor to the wall'));
  i18n.setLang('pl');
});

test('S170: części (okucia) z BOM — rysunek + duża ilość „8×” + SKU', () => {
  i18n.setLang('pl');
  const list = buildFittings(sampleData());
  const keys = list.map((x) => x.key);
  for (const k of ['confirmat', 'eccentric-ecc-15-34', 'through-thr-m6-60', 'dowel', 'hinge', 'runner-lm-rolkowa-500', 'runnerScrew', 'handle-bar-128-black', 'legs']) {
    assert.ok(keys.includes(k), 'brak okucia: ' + k);
  }
  const byKey = Object.fromEntries(list.map((x) => [x.key, x]));
  assert.equal(byKey.confirmat.qty, 8);
  assert.equal(byKey.confirmat.sku, 'confirmat-7x50');
  assert.equal(byKey['eccentric-ecc-15-34'].qty, 4);
  assert.equal(byKey['eccentric-ecc-15-34'].sku, 'ecc-15-34');
  assert.equal(byKey['through-thr-m6-60'].sku, 'thr-m6-60');
  assert.equal(byKey.dowel.sku, 'belmeb-kolek-8x30');
  assert.equal(byKey.hinge.qty, 2);
  assert.equal(byKey.hinge.sku, 'blum-clip');
  assert.equal(byKey['runner-lm-rolkowa-500'].qty, 2);
  assert.equal(byKey['runner-lm-rolkowa-500'].sku, 'lm-rolkowa-500');
  assert.equal(byKey.runnerScrew.qty, 8);
  assert.equal(byKey.runnerScrew.sku, 'belmeb-wkret-4x16');
  assert.equal(byKey['handle-bar-128-black'].qty, 2);
  assert.equal(byKey['handle-bar-128-black'].sku, 'bar-128-black');
  assert.equal(byKey.legs.qty, 4);
  assert.equal(byKey.legs.sku, 'leg-adjustable');

  const html = fittingsHTML(sampleData());
  assert.ok(html.includes('class="pr-section pr-fittings"'));
  assert.equal((html.match(/class="fit-card"/g) || []).length, list.length);
  assert.equal((html.match(/class="fit-icon"/g) || []).length, list.length);
  assert.ok(html.includes('class="fit-qty">8×</div>'), 'duża ilość 8×');
  assert.ok(html.includes('class="fit-qty">4×</div>'), 'duża ilość 4×');
  assert.ok(html.includes('class="fit-qty">2×</div>'), 'duża ilość 2×');
  assert.ok(html.includes('class="fit-sku">confirmat-7x50</div>'));
  assert.ok(html.includes('class="fit-sku">ecc-15-34</div>'));
  assert.ok(html.includes('class="fit-sku">blum-clip</div>'));
  assert.ok(html.includes('class="fit-sku">lm-rolkowa-500</div>'));
  assert.ok(html.includes('class="fit-sku">leg-adjustable</div>'));
  assert.ok(!html.includes('Uchwyty Uchwyt'), 'nazwa uchwytu bez podwójnego „Uchwyty”');
  assertGrayscale(html, 'fittings');

  // ikony wszystkich typów okuć są rysunkami liniowymi SVG (mono)
  for (const type of ['confirmat', 'eccentric', 'dowel', 'hinge', 'runner', 'handle', 'leg', 'screw', 'through']) {
    const ico = fittingIconSVG(type);
    assert.ok(ico.startsWith('<svg class="fit-icon"') && ico.includes('<path') || ico.includes('<rect'), 'ikona ' + type);
    assertGrayscale(ico, 'ikona ' + type);
  }
  const toolIco = toolIconSVG('drill');
  assert.ok(toolIco.includes('tool-drill') && toolIco.includes('<svg'));
  assertGrayscale(toolIco, 'ikona wiertarki');

  i18n.setLang('en');
  const en = buildFittings(sampleData());
  assert.ok(en.some((x) => x.key === 'confirmat' && x.name === 'Confirmat'));
  assert.ok(en.some((x) => x.key === 'legs' && x.name === 'Adjustable legs'));
  i18n.setLang('pl');
});

test('S170: lista płyt z literami (litera + nazwa + wymiary)', () => {
  const rows = sampleRows();
  const html = boardListHTML(rows, buildLetters(rows));
  assert.ok(html.includes('class="pr-board-list"'));
  assert.equal((html.match(/class="pr-board-item"/g) || []).length, 2);
  assert.ok(html.includes('data-letter="A"') && html.includes('data-letter="B"'));
  assert.ok(html.includes('>A</span>') && html.includes('>B</span>'));
  assert.ok(html.includes('Bok lewy') && html.includes('560×640×18 mm'));
  assert.ok(html.includes('Półka') && html.includes('560×500×18 mm'));
});

test('S170: sekcja wiercenia — nota CNC PL/EN (pomiń przy zamówieniu z wierceniem / wierć wg rysunków)', () => {
  i18n.setLang('pl');
  const pl = drillNoteHTML();
  assert.ok(pl.includes('class="pr-cnc-note"'));
  assert.ok(pl.includes('Zamawiasz płyty z wierceniem/frezowaniem (CNC)? Pomiń tę sekcję.'));
  assert.ok(pl.includes('Płyty bez wiercenia: wierć wg rysunków poniżej (litery płyt jak w krokach).'));
  i18n.setLang('en');
  const en = drillNoteHTML();
  assert.ok(en.includes('Ordering boards drilled/milled (CNC)? Skip this section.'));
  assert.ok(en.includes('Boards without drilling: drill per the drawings below (board letters as in the steps).'));
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  assert.ok(i18n.tIn('asm.s170.toolsTitle', 'pl') === 'Narzędzia i zasady' && i18n.tIn('asm.s170.toolsTitle', 'en') === 'Tools and rules');
  assert.ok(i18n.tIn('asm.s170.fittingsTitle', 'pl').includes('Części') && i18n.tIn('asm.s170.fittingsTitle', 'en').includes('Parts'));
  assert.ok(i18n.tIn('asm.s170.drillTitle', 'pl') === 'Wiercenie otworów' && i18n.tIn('asm.s170.drillTitle', 'en') === 'Drilling holes');
});

test('S170: krok IKEA — wielki numer, krótki tytuł, litery płyt, strzałki, obrót, zoom z liczbą, wyrównanie (mono)', () => {
  i18n.setLang('pl');
  const rows = sampleRows();
  const parts = buildDiagramParts(rows);
  const letters = buildLetters(rows);
  const step = {
    key: 'carcass', group: 'Szafka', title: 'Korpus — Szafka',
    text: 'Bardzo długi akapit opisu, którego w widoku IKEA nie pokazujemy wcale.',
    hl: ['P1', 'P2'], rows: rows
  };
  const z = zoomForStep(step);
  assert.deepEqual(z, { icon: 'confirmat', count: 2 }, 'zoom: 2 konfirmaty (otwory w licu)');

  const svg = renderIkeaStepSVG(step, { parts: parts, letters: letters });
  assert.ok(svg.includes('class="step-diagram ikea-step-svg"'), 'baza rysunku + klasa IKEA');
  assert.ok(svg.includes('viewBox="0 0 730 '), 'poszerzone płótno na kółko-zoom');
  assert.ok(svg.includes('class="ikea-arrow"'), 'strzałki ruchu');
  assert.ok(svg.includes('class="ikea-zoom"') && svg.includes('class="ikea-count"'), 'kółko-zoom z liczbą');
  assert.ok(svg.includes('>2×</text>'), 'liczba w kółku-zoom');
  assert.ok(svg.includes('class="ikea-rot"'), 'łuk obrotu + śrubokręt');
  assert.ok(svg.includes('class="ikea-align"') && svg.includes('stroke-dasharray'), 'linie przerywane wyrównania');
  assert.ok(svg.includes('class="ikea-zoom-leader"'), 'linia prowadząca do zoomu');
  assert.ok(svg.includes('>A<') && svg.includes('>B<'), 'litery płyt na rysunku (zamiast P1/P2)');
  assert.ok(!svg.includes('Bardzo długi akapit'), 'bez akapitów w rysunku');
  assert.ok(!svg.includes('Krok 1'), 'numer kroku jest w karcie HTML, nie w rysunku');
  assertGrayscale(svg, 'krok IKEA');
  assert.ok(!svg.includes('NaN'), 'brak NaN w SVG');

  const card = ikeaStepCardHTML(step, 1, { parts: parts, letters: letters, index: 3 });
  assert.ok(card.includes('class="card step-card ikea-step"'));
  assert.ok(card.includes('class="step-no ikea-step-no">1</span>'), 'wielki numer kroku');
  assert.ok(card.includes('>Korpus</span>'), 'krótki tytuł (bez „— Szafka”)');
  assert.ok(!card.includes('Bardzo długi akapit'), 'krok bez akapitów');
  assert.ok(!/<p[\s>]/.test(card), 'karta kroku bez akapitów <p>');
  assert.ok(card.includes('ikea-step-svg'), 'rysunek w karcie');
  assert.equal(shortStepTitle(step), 'Korpus');

  // kolejne klucze — dobór okucia do kółka-zoom
  const hole = (type) => ({ type: type, dia: 5, depth: 12, x: 1, y: 1 });
  assert.deepEqual(zoomForStep({ key: 'fronts', rows: [{ holes: [hole('hinge-cup'), hole('hinge-cup'), hole('hinge-screw')] }] }), { icon: 'hinge', count: 2 });
  assert.deepEqual(zoomForStep({ key: 'handles', rows: [{ holes: [hole('handle'), hole('handle'), hole('handle'), hole('handle')] }] }), { icon: 'handle', count: 2 });
  assert.deepEqual(zoomForStep({ key: 'legs', rows: [{}, {}, {}, {}] }), { icon: 'leg', count: 4 });
  assert.deepEqual(zoomForStep({ key: 'carcass', rows: [{ holes: [hole('eccentric-cam'), hole('eccentric-cam')] }] }), { icon: 'eccentric', count: 2 });
  assert.deepEqual(zoomForStep({ key: 'guides', rows: [{ holes: [hole('runner'), hole('runner'), hole('runner')] }] }), { icon: 'screw', count: 3 });

  // EN: krótkie tytuły
  i18n.setLang('en');
  assert.equal(shortStepTitle({ key: 'carcass', title: 'Carcass — X' }), 'Carcass');
  assert.equal(shortStepTitle({ key: 'insertDrawers', title: 'x' }), 'Insert drawers');
  i18n.setLang('pl');
});

test('S170: instrukcja (HTML/PDF) używa modułu IKEA, sekcji narzędzi/części, liter i noty CNC w wierceniu', () => {
  const src = fs.readFileSync(new URL('public/js/assembly-standalone.js', ROOT), 'utf8');
  assert.ok(src.includes("from './assembly-ikea.js'"), 'import modułu IKEA');
  for (const fn of ['buildLetters', 'toolsHTML', 'fittingsHTML', 'drillNoteHTML', 'boardListHTML', 'ikeaStepCardHTML', 'ruleIconSVG']) {
    assert.ok(src.includes(fn), 'standalone używa ' + fn);
  }
  assert.ok(src.includes('letter: letters[r.nr]'), 'litery płyt w mapach wierceń');
  assert.ok(src.includes('class="pr-drill-head"'), 'nagłówek płyty z literą w sekcji wiercenia');
  assert.ok(src.includes("t('asm.s170.drillTitle')") && src.includes('drillNoteHTML()'), 'nagłówek „Wiercenie otworów” + nota CNC');
  assert.ok(src.includes('+ bom + drillSecHtml'), 'wiercenie przed krokami (po częściach)');
  assert.ok(src.includes('bom = toolsHTML({ metalFrame: isMetalFrame })') && src.includes('fittingsHTML({ rows: rows, hardware: hw'), 'sekcje narzędzi (metalowe dla stol-stelaz) i części w dokumencie');
  assert.ok(src.includes("t('asm.s170.boardsTitle')") && src.includes('boardListHTML(rows, letters)'), 'sekcja płyt z literami');
  assert.ok(src.includes('ikeaStepCardHTML(s, ikeaStepNo, { parts: parts, letters: letters, index: i })'), 'kroki IKEA w trybie druku');
  assert.ok(!src.includes('if (PRINT) stepsCards += stepExtraHtml(s);'), 'brak starych rozbudowanych opisów narzędzi w kroku');
  assert.ok(src.includes('asm.s170.safetyWall') && src.includes('ruleIconSVG(\'wall\')'), 'końcowa strona: bezpieczeństwo (przymocuj do ściany)');

  const html = fs.readFileSync(new URL('public/assembly.html', ROOT), 'utf8');
  for (const sel of ['.pr-tools-grid', '.pr-fit-grid', '.fit-qty', '.fit-sku', '.pr-board-list', '.pr-drill-head', '.pr-cnc-note', '.ikea-step-no', '.ikea-fig', '.pr-safety']) {
    assert.ok(html.includes(sel), 'style: ' + sel);
  }
  assert.ok(html.includes('body.print-doc .pr-tools, body.print-doc .pr-fittings'), 'osobne strony narzędzi i części');

  const render = fs.readFileSync(new URL('scripts/render-assembly-pdf.mjs', ROOT), 'utf8');
  assert.ok(render.includes(".pr-tools .tool-item") && render.includes(".pr-fittings .fit-card"), 'render sprawdza narzędzia i części');
  assert.ok(render.includes(".pr-bom .pr-board-list .pr-letter") && render.includes(".pr-drill .pr-cnc-note"), 'render sprawdza litery i notę CNC');
  assert.ok(render.includes("stepTextParas === 0") && render.includes('doc.stepZooms >= 1') && render.includes('doc.stepArrows >= 1'), 'render wymaga kroków bez akapitów i z nakładkami');
  assert.ok(render.includes('RENDER: OK'), 'render nadal waliduje');
});
