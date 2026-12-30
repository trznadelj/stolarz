import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { buildAssemblySteps } from '../../public/js/assembly-steps.js';
import {
  goodPracticeHTML, stepTipsHTML, tipIconSVG, ikeaStepCardHTML, GOOD_PRACTICE_IDS
} from '../../public/js/assembly-ikea.js';
import { buildInstructionHTML } from '../../public/js/production-package.js';

const ROOT = new URL('../../', import.meta.url);

function sampleRows() {
  return [
    { nr: 'P1', name: 'Bok lewy', furniture: 'Szafka', w: 560, h: 640, t: 18,
      holes: [
        { type: 'confirmat-face', x: 100, y: 100 },
        { type: 'runner', x: 50, y: 100 },
        { type: 'eccentric-cam', x: 80, y: 200 }
      ] },
    { nr: 'P2', name: 'Dno', furniture: 'Szafka', w: 560, h: 500, t: 18,
      holes: [{ type: 'confirmat-edge' }] },
    { nr: 'P3', name: 'Plecy', furniture: 'Szafka', w: 600, h: 700, t: 3, holes: [] },
    { nr: 'P4', name: 'Front szuflady', furniture: 'Szafka', elType: 'drawer', part: 'front', kind: 'front', w: 560, h: 150, t: 18, holes: [] },
    { nr: 'P5', name: 'Drzwi', furniture: 'Szafka', elType: 'door', w: 560, h: 600, t: 18, holes: [{ type: 'hinge-cup', x: 100, y: 100 }] }
  ];
}

function assertGrayscale(svg, label) {
  for (const m of svg.matchAll(/#([0-9a-fA-F]{6})/g)) {
    const h = m[1].toLowerCase();
    assert.ok(h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4, 6), label + ': kolor #' + h + ' nie jest szary');
  }
  for (const m of svg.matchAll(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/g)) {
    assert.ok(m[1] === m[2] && m[2] === m[3], label + ': rgb nie jest szary');
  }
}

test('S235: karta „Pamiętaj” — 7 ikon i krótkie zasady PL/EN', () => {
  i18n.setLang('pl');
  const pl = goodPracticeHTML();
  assert.ok(pl.includes('class="pr-section pr-remember"'), 'sekcja karty');
  assert.ok(pl.includes('Pamiętaj'), 'tytuł PL');
  assert.equal((pl.match(/class="remember-item"/g) || []).length, 7, '7 dobrych praktyk');
  assert.equal(GOOD_PRACTICE_IDS.length, 7);
  for (const id of GOOD_PRACTICE_IDS) assert.ok(pl.includes('data-tip="' + id + '"'), 'pozycja ' + id);
  assert.ok(pl.includes('Konfirmat: wkręć do końca i nie przekręcaj'));
  assert.ok(pl.includes('Mimośród: kołek do końca, potem ćwierć obrotu'));
  assert.ok(pl.includes('Prowadnice: wierć wg linii, równolegle'));
  assert.ok(pl.includes('Plecy: zmierz przekątne, zanim przybijesz'));
  assert.ok(pl.includes('Do ściany: kołki w murze. Nigdy tylko w płytę'));
  assert.ok(pl.includes('Wierć prostopadle'));
  assert.ok(pl.includes('Dokręcaj na lekki ścisk'));
  assert.equal((pl.match(/<svg class="tip-icon/g) || []).length, 7, '7 ikon 2D');
  assert.ok(!/<p[\s>]/.test(pl), 'karta bez akapitów');
  assertGrayscale(pl, 'karta Pamiętaj PL');

  i18n.setLang('en');
  const en = goodPracticeHTML();
  assert.ok(en.includes('Remember') && en.includes('Good practice'));
  assert.equal((en.match(/class="remember-item"/g) || []).length, 7);
  assert.ok(en.includes('Confirmat: drive home') && en.includes('Cam lock: push the dowel fully in'));
  assert.ok(en.includes('Runners: drill on the line') && en.includes('Back panel: measure the diagonals'));
  assert.ok(en.includes('To the wall: wall plugs in masonry') && en.includes('Drill square'));

  for (const name of ['confirmat', 'quarter', 'guides', 'diagonal', 'wall', 'perp', 'hinge', 'tight']) {
    const ico = tipIconSVG(name);
    assert.ok(ico.startsWith('<svg class="tip-icon tip-' + name + '"'), 'ikona ' + name);
    assert.ok(ico.includes('<path') || ico.includes('<rect'), 'rysunek ikony ' + name);
    assertGrayscale(ico, 'ikona ' + name);
  }
  i18n.setLang('pl');
});

test('S235: wskazówki w krokach — konfirmat, mimośród, prowadnice, plecy, ściana', () => {
  i18n.setLang('pl');
  const h = (type) => ({ type: type });
  const conf = stepTipsHTML({ key: 'carcass', rows: [{ holes: [h('confirmat-face')] }] });
  assert.ok(conf.includes('class="step-tips"') && conf.includes('data-tip="confirmat"'));
  assert.ok(conf.includes('Nie przekręcaj — w MDF gwint puszcza. Wierć prostopadle'));
  assert.ok(!conf.includes('data-tip="eccentric"'), 'bez mimośrodu, gdy go nie ma');

  const ecc = stepTipsHTML({ key: 'carcass', rows: [{ holes: [h('eccentric-cam')] }] });
  assert.ok(ecc.includes('data-tip="eccentric"'));
  assert.ok(ecc.includes('Kołek wciśnij do końca. Potem ćwierć obrotu śruby w płycie — nie w kołku'));
  assert.ok(ecc.includes('tip-quarter'), 'ikona ćwierć obrotu');

  const both = stepTipsHTML({ key: 'carcass', rows: [{ holes: [h('confirmat-face'), h('eccentric-tunnel')] }] });
  assert.ok(both.includes('data-tips="confirmat,eccentric,square"'), 'tipy w kroku korpusu (konfirmat, mimośród, kątownik S270)');

  const guides = stepTipsHTML({ key: 'guides', rows: [] });
  assert.ok(guides.includes('Wierć dokładnie wg linii, równolegle do krawędzi'));
  assert.ok(guides.includes('Sprawdź, że szuflada wchodzi, zanim przykręcisz front'));
  const back = stepTipsHTML({ key: 'back', rows: [] });
  assert.ok(back.includes('Zmierz obie przekątne') && back.includes('Plecy przybij dopiero po sprawdzeniu'));
  const fronts = stepTipsHTML({ key: 'fronts', rows: [] });
  assert.ok(fronts.includes('Płytki zawiasów przykręć do boków korpusu') && fronts.includes('Ø35'), 'S292: tip o przykręceniu zawiasów i frezowaniu Ø35');
  const finish = stepTipsHTML({ key: 'finish', rows: [] });
  assert.ok(finish.includes('Ustaw w poziomie i przymocuj do ściany kołkami. Nigdy tylko w płytę'));
  assert.equal(stepTipsHTML({ key: 'handles', rows: [] }), '', 'krok bez wskazówek');
  assert.equal(stepTipsHTML(null), '');

  // prawdziwe kroki z buildAssemblySteps dostają tipy
  const steps = buildAssemblySteps(sampleRows(), { hardware: { confirmat: 4, eccentric: 2 } });
  const byKey = Object.fromEntries(steps.map((s) => [s.key, s]));
  assert.ok(stepTipsHTML(byKey.guides).includes('data-tip="guides"'));
  assert.ok(stepTipsHTML(byKey.carcass).includes('confirmat') && stepTipsHTML(byKey.carcass).includes('eccentric'));
  assert.ok(stepTipsHTML(byKey.back).includes('data-tip="back"'));
  assert.ok(stepTipsHTML(byKey.fronts).includes('data-tip="hinges"'));
  assert.ok(stepTipsHTML(byKey.insertDrawers).includes('data-tip="drawerFit"'));

  i18n.setLang('en');
  const en = stepTipsHTML({ key: 'carcass', rows: [{ holes: [h('confirmat-face'), h('eccentric-cam')] }] });
  assert.ok(en.includes("Don't overtighten") && en.includes('quarter-turn the bolt in the board'));
  assert.ok(stepTipsHTML('back').includes('Measure both diagonals'));
  assert.ok(stepTipsHTML('finish').includes('Never into the board alone'));
  i18n.setLang('pl');
});

test('S235: karta kroku IKEA zawiera wskazówki i nie ma akapitów', () => {
  i18n.setLang('pl');
  const step = {
    key: 'carcass', group: 'Szafka', title: 'Korpus — Szafka', text: 'długi opis',
    hl: ['P1'], rows: [{ holes: [{ type: 'confirmat-face' }] }]
  };
  const card = ikeaStepCardHTML(step, 1, { parts: [], letters: {}, index: 0 });
  assert.ok(card.includes('class="step-tips"'), 'tipy w karcie kroku');
  assert.ok(card.includes('data-tip="confirmat"'));
  assert.ok(!/<p[\s>]/.test(card), 'karta kroku bez <p>');
  const noTip = ikeaStepCardHTML({ key: 'handles', title: 'Uchwyty', rows: [] }, 2, { parts: [], letters: {}, index: 1 });
  assert.ok(!noTip.includes('step-tips'), 'krok bez tipów nie ma pustego bloku');
});

test('S235: instrukcja ZIP (buildInstructionHTML) zawiera kartę i wskazówki', () => {
  i18n.setLang('pl');
  let html = '';
  assert.doesNotThrow(() => { html = buildInstructionHTML(sampleRows(), { hardware: { confirmat: 4, eccentric: 2 }, project: 'Test', date: '2026-12-24' }); });
  assert.ok(html.includes('class="pr-section pr-remember"'), 'karta Pamiętaj w paczce');
  assert.ok(html.includes('Pamiętaj') && html.includes('Konfirmat: wkręć do końca'));
  assert.ok(html.includes('Nie przekręcaj — w MDF gwint puszcza'));
  assert.ok(html.includes('ćwierć obrotu śruby w płycie'));
  assert.ok(html.includes('Wierć dokładnie wg linii'));
  assert.ok(html.includes('Zmierz obie przekątne'));
  assert.ok(html.includes('Ustaw w poziomie i przymocuj do ściany kołkami'));
  assert.ok((html.match(/class="step-tips"/g) || []).length >= 4, 'kilka kroków z tipami');
  assert.ok(html.includes('.pr-remember{') && html.includes('.step-tips{'), 'style tipów w paczce');
  assert.ok(html.includes('@page{size:A4'), 'A4');

  i18n.setLang('en');
  const en = buildInstructionHTML(sampleRows(), { hardware: { confirmat: 4 }, project: 'Test', date: '2026-12-24' });
  assert.ok(en.includes('class="pr-section pr-remember"') && en.includes('Remember') && en.includes('Confirmat: drive home'));
  assert.ok(en.includes('Measure both diagonals') && en.includes('Never into the board alone'));
  i18n.setLang('pl');
});

test('S235: standalone/HTML i CSS mają sekcję Pamiętaj + tipy; i18n parity', () => {
  const standalone = fs.readFileSync(new URL('public/js/assembly-standalone.js', ROOT), 'utf8');
  assert.ok(standalone.includes('goodPracticeHTML') && standalone.includes('stepTipsHTML'), 'import w standalone');
  assert.ok(standalone.includes("var rememberHtml = isMetalFrame ? '' : goodPracticeHTML({ rows: rows, hardware: hw })"), 'karta inicjowana (ukryta dla stol-stelaz)');
  assert.ok(standalone.includes("bom = (isMetalFrame ? '' : goodPracticeHTML({ rows: rows, hardware: hw })) + bom"), 'karta w druku po okładce (początek BOM)');
  assert.ok(standalone.includes('drillHtml = rememberHtml + drillHtml'), 'karta w podglądzie HTML');
  assert.ok(standalone.includes('stepsCards += stepTipsHTML(s)'), 'tipy w krokach podglądu');
  const html = fs.readFileSync(new URL('public/assembly.html', ROOT), 'utf8');
  for (const sel of ['.pr-remember', '.remember-grid', '.remember-item', '.remember-text', '.step-tips', '.step-tip', 'body.print-doc .pr-remember']) {
    assert.ok(html.includes(sel), 'style: ' + sel);
  }
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  for (const k of ['asm.s235.rememberTitle', 'asm.s235.rememberSub']) {
    assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en') && i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'klucz ' + k);
  }
  for (const id of GOOD_PRACTICE_IDS) {
    assert.ok(i18n.tIn('asm.s235.card.' + id, 'pl') && i18n.tIn('asm.s235.card.' + id, 'en'), 'karta ' + id);
  }
  for (const id of ['confirmat', 'eccentric', 'guides', 'back', 'wall', 'hinges', 'drawerFit']) {
    assert.ok(i18n.tIn('asm.s235.tip.' + id, 'pl') && i18n.tIn('asm.s235.tip.' + id, 'en'), 'tip ' + id);
  }
});
