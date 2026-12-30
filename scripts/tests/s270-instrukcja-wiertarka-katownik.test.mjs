// S270: instrukcja składania — wkrętarka zamiast wiertarki (gdzie się wkręca), kątownik
// w narzędziach i w kroku korpusu; generator wierceń — otwory pod półki (Ø5) omijają strefę
// zawiasu (min. 25 mm od otworu zawiasu).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as drilling from '../../public/js/drilling.js';
import { toolsHTML, toolIconSVG, stepTipsHTML } from '../../public/js/assembly-ikea.js';

const ROOT = new URL('../../', import.meta.url);

function assertGrayscale(svg, label) {
  for (const m of svg.matchAll(/#([0-9a-fA-F]{6})/g)) {
    const h = m[1].toLowerCase();
    assert.ok(h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4, 6), label + ': kolor #' + h + ' nie jest szary');
  }
}

test('S270: narzędzia — wkrętarka zamiast wiertarki + kątownik (PL/EN, ikony mono)', () => {
  i18n.setLang('pl');
  assert.equal(i18n.tIn('asm.s170.tool.drill', 'pl'), 'Wkrętarka');
  assert.equal(i18n.tIn('asm.s170.tool.square', 'pl'), 'Kątownik');
  const pl = toolsHTML();
  assert.ok(pl.includes('data-tool="square"'), 'kafelek kątownika');
  assert.ok(pl.includes('class="tool-icon tool-square"'), 'ikona kątownika');
  assert.ok(pl.includes('Wkrętarka') && pl.includes('Kątownik'));
  assert.ok(!/>Wiertarka</.test(pl), 'w narzędziach składania nie ma „Wiertarka” (to wkrętarka)');
  const sq = toolIconSVG('square');
  assert.ok(sq.includes('tool-square') && sq.includes('<rect') && !sq.includes('NaN'));
  assertGrayscale(sq, 'kątownik');

  i18n.setLang('en');
  assert.equal(i18n.tIn('asm.s170.tool.drill', 'en'), 'Drill/driver');
  assert.equal(i18n.tIn('asm.s170.tool.square', 'en'), 'Try square');
  const en = toolsHTML();
  assert.ok(en.includes('Drill/driver') && en.includes('Try square'));
  assert.ok(!/>Drill</.test(en), 'EN: bez samego „Drill” w narzędziach składania');
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
});

test('S270: krok „sklej korpus” — kątownik (kąt prosty) i przekątne, także w tipach', () => {
  i18n.setLang('pl');
  const plText = i18n.tIn('asm.step.carcass.text', 'pl');
  assert.ok(/kątownikiem/.test(plText) && /przekątne/.test(plText), 'PL: kątownik + przekątne w kroku korpusu');
  const plTip = i18n.tIn('asm.s235.tip.square', 'pl');
  assert.ok(/kątownikiem/i.test(plTip) && /przekątne/i.test(plTip));
  const tips = stepTipsHTML({ key: 'carcass', rows: [{ holes: [{ type: 'confirmat-face' }] }] });
  assert.ok(tips.includes('data-tip="square"') && tips.includes('tip-square'), 'tip kątownika w kroku korpusu');

  i18n.setLang('en');
  const enText = i18n.tIn('asm.step.carcass.text', 'en');
  assert.ok(/try square/i.test(enText) && /diagonals/i.test(enText), 'EN: try square + diagonals');
  assert.ok(/try square/i.test(i18n.tIn('asm.s235.tip.square', 'en')));
  const enTips = stepTipsHTML({ key: 'carcass', rows: [{ holes: [{ type: 'eccentric-cam' }] }] });
  assert.ok(enTips.includes('data-tip="square"'));
  i18n.setLang('pl');

  const standalone = fs.readFileSync(new URL('public/js/assembly-standalone.js', ROOT), 'utf8');
  const prep = standalone.match(/prep:\s*'([^']+)'/);
  assert.ok(prep, 'TOOL_BY_STEP.prep');
  assert.ok(!/wiertarka/i.test(prep[1]), 'prep: bez „wiertarka” (jest wkrętarka): ' + prep[1]);
  assert.ok(/wkrętarka/i.test(prep[1]) && /kątownik/i.test(prep[1]), 'prep: wkrętarka + kątownik');
  const guides = standalone.match(/guides:\s*'([^']+)'/);
  assert.ok(guides && /wiertarka/i.test(guides[1]) && /wiertło Ø5/i.test(guides[1]), 'guides: wiertarka zostaje (naprawdę wiercimy Ø5)');
  const carcass = standalone.match(/carcass:\s*'([^']+)'/);
  assert.ok(carcass && /kątownik/i.test(carcass[1]), 'carcass: kątownik w narzędziach kroku');
});

function drillingFor(tpl, params) {
  resetStore(store);
  templates.applyTemplate(tpl, params);
  const els = store.state.elements;
  const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
  return { els, dm };
}

test('S270: otwory pod półki (Ø5) nie kolidują z otworami zawiasów — min. 25 mm', () => {
  assert.equal(drilling.SHELF_HINGE_MIN_GAP, 25);
  const cases = [
    ['szafka-kuchenna', { width: 600, height: 720, depth: 560, doors: 2, drawers: 0, shelfCount: 1 }],
    ['szafka', { width: 800, height: 720, depth: 560, doors: 2, drawers: 0, shelfCount: 2 }],
    ['szafa', { width: 800, height: 2000, depth: 600, doors: 2, shelfCount: 3 }]
  ];
  for (const [tpl, params] of cases) {
    const { els, dm } = drillingFor(tpl, params);
    const sides = els.filter((e) => e.type === 'panel' && /^(Bok lewy|Bok prawy)$/i.test(String(e.name || '').trim()));
    assert.ok(sides.length >= 2, tpl + ': boki korpusu');
    const shelves = els.filter((e) => drilling.isShelfPanel(e));
    assert.ok(shelves.length >= 1, tpl + ': półki');
    let hingeTotal = 0, shelfPinTotal = 0;
    for (const side of sides) {
      const holes = (dm[side.id] && dm[side.id].whole) || [];
      const hingeHoles = holes.filter((h) => /^hinge/i.test(h.type));
      hingeTotal += hingeHoles.length;
      const sys = holes.filter((h) => h.type === 'system32');
      assert.ok(sys.length > 0, tpl + ': otwory Ø5 na boku ' + side.name);
      for (const s of sys) {
        for (const hh of hingeHoles) {
          const d = Math.hypot(hh.x - s.x, hh.y - s.y);
          assert.ok(d >= 25 - 1e-6, tpl + ' ' + side.name + ': otwór Ø5 (' + s.x + ',' + s.y + ') za blisko otworu zawiasu ' + hh.type + ' (' + hh.x + ',' + hh.y + ') d=' + d.toFixed(1));
        }
      }
      // otwory pod bolce podpółkowe na wysokości spodu każdej półki
      for (const shelf of shelves) {
        const underY = (shelf.transform.y - shelf.thickness / 2) - side.transform.y + side.height / 2;
        const pins = sys.filter((h) => Math.abs(h.y - underY) < 1.1);
        shelfPinTotal += pins.length;
        for (const p of pins) {
          for (const hh of hingeHoles) {
            const d = Math.hypot(hh.x - p.x, hh.y - p.y);
            assert.ok(d >= 25 - 1e-6, tpl + ': bolec podpółkowy za blisko zawiasu d=' + d.toFixed(1));
          }
        }
      }
    }
    assert.ok(hingeTotal > 0, tpl + ': otwory zawiasów na bokach (płytki)');
    assert.ok(shelfPinTotal > 0, tpl + ': otwory pod bolce podpółkowe istnieją');
  }
});

test('S566: szafka z zawiasami i półkami — 37 otworów Ø5 na boku (półka na 460: spód 451, bolec pokrywa się z otworem system32 448)', () => {
  const { els, dm } = drillingFor('szafka-kuchenna', { width: 600, height: 720, depth: 560, doors: 2, drawers: 0, shelfCount: 1 });
  const sides = els.filter((e) => e.type === 'panel' && /^(Bok lewy|Bok prawy)$/i.test(String(e.name || '').trim()));
  for (const side of sides) {
    const holes = dm[side.id].whole;
    const sys = holes.filter((h) => h.type === 'system32');
    assert.equal(sys.length, 37, side.name + ': system32=' + sys.length + ' (S566: 37 zamiast 39 — K-16 wyśrodkował półkę, 2 bolce pokrywają się z otworami system32)');
    const hinge = holes.filter((h) => /^hinge/i.test(h.type));
    assert.ok(hinge.some((h) => h.type === 'hinge-plate-10' && h.dia === 10), 'płytki Ø10');
    for (const s of sys) assert.ok(s.dia === 5);
  }
});
