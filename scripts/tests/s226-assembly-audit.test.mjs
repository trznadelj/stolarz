import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as i18n from '../../public/js/i18n.js';
import { buildAssemblySteps } from '../../public/js/assembly-steps.js';
import { buildDiagramParts } from '../../public/js/assembly-diagram.js';
import { buildLetters, buildFittings, renderIkeaStepSVG, zoomForStep, shortStepTitle } from '../../public/js/assembly-ikea.js';

const ROOT = new URL('../../', import.meta.url);

const MODELS = {
  'szafka-szuflada': ['komoda-mix', { width: 600, height: 640, depth: 560, thickness: 18, drawers: 1, doors: 1, shelfCount: 1, legs: 80, drawersBottom: true, backType: 'mdf' }],
  'komoda-3': ['komoda', { width: 1000, height: 800, depth: 420, thickness: 18, drawers: 3, doors: 0, shelfCount: 0, legs: 60, topOverlap: 'sides' }],
  'szafa-przesuwna': ['szafa-przesuwna', {}],
  'witryna': ['witryna', {}],
  'regal': ['regal', {}],
  'piekarnik': ['szafka-pod-piekarnik', {}]
};

function build(id) {
  const [kind, params] = MODELS[id];
  resetStore(store);
  i18n.setLang('pl');
  templates.applyTemplate(kind, params, { atX: 0, atZ: 0, noHook: true });
  const b = bom.computeBOM();
  return { b, steps: buildAssemblySteps(b.rows, { hardware: b.hardware }), rows: b.rows };
}

test('S226: kolejność kroków ma sens montera (prowadnice → korpus → nóżki → półki → plecy → szuflady → drzwi → wsuń szuflady → uchwyty)', () => {
  const { steps } = build('szafka-szuflada');
  assert.deepEqual(steps.map((s) => s.key), ['prep', 'guides', 'carcass', 'legs', 'shelves', 'back', 'drawers', 'fronts', 'insertDrawers', 'handles', 'finish']);
  const order = steps.map((s) => s.key);
  assert.ok(order.indexOf('guides') < order.indexOf('carcass'), 'prowadnice przed korpusem');
  assert.ok(order.indexOf('carcass') < order.indexOf('legs'), 'nóżki po korpusie (przed półkami)');
  assert.ok(order.indexOf('legs') < order.indexOf('shelves'), 'nóżki przed półkami');
  assert.ok(order.indexOf('fronts') > order.indexOf('back'), 'drzwi na końcu');
  assert.ok(order.indexOf('handles') > order.indexOf('fronts') && order.indexOf('handles') > order.indexOf('insertDrawers'), 'uchwyty na końcu');
});

test('S226: każda reguła ma krok z rysunkiem i nie ma pustych/zdublowanych kroków', () => {
  for (const id of Object.keys(MODELS)) {
    const { steps, rows, b } = build(id);
    const parts = buildDiagramParts(rows);
    const letters = buildLetters(rows);
    const printed = steps.filter((s) => s.group && (s.hl.length || s.count));
    assert.ok(printed.length >= 3, id + ': są kroki do wydruku');
    for (const s of printed) {
      assert.ok(s.title && s.text, id + '/' + s.key + ': tytuł i opis');
      assert.ok(s.hl.length > 0 || s.count > 0, id + '/' + s.key + ': krok nie jest pusty');
      assert.ok(!/—\s*$/.test(s.title), id + '/' + s.key + ': tytuł bez wiszącego myślnika');
      const svg = renderIkeaStepSVG(s, { parts, letters });
      assert.ok(svg && svg.includes('<svg') && svg.includes('ikea-zoom'), id + '/' + s.key + ': rysunek kroku z kółkiem-zoom');
      assert.ok(!/NaN|undefined/.test(svg), id + '/' + s.key + ': SVG bez NaN/undefined');
    }
    // brak sąsiednich kroków o identycznym zestawie części (poza celowymi krokami szuflad 1/2/3)
    for (let i = 1; i < steps.length; i++) {
      const a = steps[i - 1], c = steps[i];
      if (c.key === 'drawer' && a.key === 'drawer') continue;
      assert.notEqual(a.key + '|' + a.partNames.join(','), c.key + '|' + c.partNames.join(','), id + ': zdublowany krok ' + c.key);
    }
    // wszystkie pozycje BOM są w co najmniej jednym kroku (żadna część nie ginie)
    const used = new Set();
    steps.forEach((s) => s.rows.forEach((r) => used.add(r.nr)));
    const missing = rows.filter((r) => !used.has(r.nr)).map((r) => r.nr + ' ' + r.name);
    assert.deepEqual(missing, [], id + ': części pominięte w krokach: ' + missing.join(', '));
    assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  }
});

test('S226: szafa przesuwna — krok skrzydeł zamiast drzwi/zawiasów, brak pustego kroku uchwytów, system w częściach', () => {
  const { steps, b } = build('szafa-przesuwna');
  const keys = steps.map((s) => s.key);
  assert.ok(keys.includes('rail'), 'krok drążka');
  assert.ok(keys.includes('sliding'), 'krok skrzydeł przesuwnych');
  assert.ok(!keys.includes('fronts'), 'brak kroku drzwi na zawiasach');
  assert.ok(!keys.includes('handles'), 'brak pustego kroku uchwytów (skrzydła bez uchwytów)');
  const sliding = steps.find((s) => s.key === 'sliding');
  assert.equal(sliding.title, 'Skrzydła przesuwne — Szafa przesuwna');
  assert.equal(shortStepTitle(sliding), 'Skrzydła przesuwne');
  assert.deepEqual(zoomForStep(sliding), { icon: 'sliding', count: 2 }, 'zoom: 2 skrzydła (nie 3 z półką pod stelaż)');
  const parts = buildDiagramParts(b.rows);
  const letters = buildLetters(b.rows);
  const svg = renderIkeaStepSVG(sliding, { parts, letters });
  assert.ok(svg.includes('class="ikea-zoom"') && svg.includes('>2×</text>'));
  assert.ok(!svg.includes('ikea-hinge-inset'), 'skrzydła przesuwne bez insetu wiercenia Ø35');
  const fit = buildFittings({ rows: b.rows, hardware: b.hardware, sliding: b.sliding, hinges: b.hinges });
  const sys = fit.find((x) => x.key === 'sliding-sevroll-frame-line');
  assert.ok(sys && sys.qty === 2 && sys.icon === 'sliding', 'system przesuwny w częściach: 2×');
  assert.ok(/Sevroll/.test(sys.name));
});

test('S226: nóżki na elementach sprzętowych (szafka pod piekarnik) mają krok z ikoną 4× i rysunkiem (bez pustych etykiet)', () => {
  const { steps, b } = build('piekarnik');
  const legs = steps.find((s) => s.key === 'legs');
  assert.ok(legs, 'krok nóżek');
  assert.equal(legs.rows.length, 0, 'nóżki sprzętowe nie są wierszami płyt');
  assert.equal(legs.count, 4);
  assert.deepEqual(zoomForStep(legs), { icon: 'leg', count: 4 });
  const parts = buildDiagramParts(b.rows);
  const letters = buildLetters(b.rows);
  const svg = renderIkeaStepSVG(legs, { parts, letters });
  assert.ok(svg.includes('class="ikea-zoom"') && svg.includes('>4×</text>'));
  assert.ok(!svg.includes('>A<'), 'bez etykiet płyt na kroku nóżek sprzętowych');
  assert.ok(svg.includes('class="ikea-zoom-leader"'));
});

test('S226: pojedyncza szuflada ma liczbę pojedynczą w tytule kroku', () => {
  const { steps } = build('szafka-szuflada');
  const dr = steps.find((s) => s.key === 'drawers');
  assert.equal(dr.single, true);
  assert.equal(shortStepTitle(dr), 'Szuflada');
});

test('S226: układ wydruku — mapy wierceń mieszczą się na stronie, nagłówek płyty nie powiela tytułu, stopka tabel', () => {
  const html = fs.readFileSync(new URL('public/assembly.html', ROOT), 'utf8');
  assert.match(html, /\.drill-map \{[^}]*max-height:220mm/, 'mapa wierceń ograniczona wysokością (nie ucina się między stronami)');
  assert.match(html, /thead \{ display:table-header-group/, 'powtarzanie nagłówka tabeli na nowej stronie');
  assert.match(html, /\.pr-cover-title \{ font-size:32px/, 'tytuł okładki nie łamie się na 3 linie');
  assert.match(html, /ikea-fig svg\.ikea-step-svg \{[^}]*max-width:165mm/, 'dwa kroki na stronie');
  const src = fs.readFileSync(new URL('public/js/assembly-standalone.js', ROOT), 'utf8');
  assert.ok(!/pr-drill-title\">' \+ esc\(panelNrPadded/.test(src), 'nagłówek płyty nie powiela tytułu SVG');
  assert.ok(src.includes("esc(t('n.panel')) + ' ' + esc(p.letter)"), 'nagłówek płyty: „Płyta A”');
  assert.ok(src.includes('sliding: data.sliding'), 'assembly-standalone przekazuje systemy przesuwne do części');
});
