import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as drilling from '../../public/js/drilling.js';
import * as bom from '../../public/js/bom.js';
import * as pricing from '../../public/js/pricing.js';
import * as shopping from '../../public/js/shopping.js';
import * as i18n from '../../public/js/i18n.js';
import { buildAssemblySteps } from '../../public/js/assembly-steps.js';
import { hardwareSku, fittingSku } from '../../public/js/fitting-skus.js';
import { resetStore } from './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);
const RUNNER_SKU = 'belmeb-wkret-4x16';

function buildChest(runner, drawers = 2) {
  resetStore(store);
  pricing.resetPriceOverrides();
  i18n.setLang('pl');
  templates.applyTemplate('komoda', { width: 800, height: 720, depth: 560, drawers, runner });
  return store.state.elements;
}

function runnerHolesOf(dm, el) {
  const d = dm[el.id];
  if (!d) return 0;
  if (d.drawer) return ['front', 'side1', 'side2', 'back', 'bottom'].reduce((n, k) => n + (d.drawer[k] || []).filter((h) => h.type === 'runner').length, 0);
  return (d.whole || []).filter((h) => h.type === 'runner').length;
}

test('S162: wzor otworow pod prowadnice — rail 4/strona korpusu + 2/strona szuflady', () => {
  const els = buildChest('lm-rolkowa', 2);
  const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
  const sides = els.filter((e) => e.type === 'panel' && /^(Bok lewy|Bok prawy)$/i.test(String(e.name || '').trim()));
  assert.equal(sides.length, 2);
  for (const s of sides) {
    const rh = (dm[s.id].whole || []).filter((h) => h.type === 'runner');
    assert.equal(rh.length, 8, s.name + ': 4 otwory na szuflade na stronie korpusu (x2 szuflady)');
    for (const h of rh) {
      assert.equal(h.dia, 5, 'otwor pod prowadnice: Ø5');
      assert.equal(h.depth, 12, 'otwor pod prowadnice: gleb. 12');
    }
    // system 32 nie dubluje otworow prowadnic (collision-check)
    const s32 = (dm[s.id].whole || []).filter((h) => h.type === 'system32');
    for (const h of s32) {
      for (const r of rh) assert.ok(Math.hypot(h.x - r.x, h.y - r.y) > 4.9, 'system32 koliduje z otworem prowadnicy');
    }
  }
  const drawers = els.filter((e) => e.type === 'drawer');
  assert.equal(drawers.length, 2);
  for (const d of drawers) {
    assert.equal(runnerHolesOf(dm, d), 4, 'szuflada z plyty: 2 otwory na kazdym boku (4 lacznie)');
  }
  const b = bom.computeBOM();
  assert.equal(b.hardware.runnerScrew, 24, 'BOM: 16 w korpusie + 8 w szufladach = 24 wkrety');
});

test('S162: undermount — po 2 otwory na strone korpusu, 2 na strone szuflady', () => {
  const els = buildChest('blumotion', 2);
  const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
  const sides = els.filter((e) => e.type === 'panel' && /^(Bok lewy|Bok prawy)$/i.test(String(e.name || '').trim()));
  for (const s of sides) {
    const rh = (dm[s.id].whole || []).filter((h) => h.type === 'runner');
    assert.equal(rh.length, 4, s.name + ': 2 otwory na szuflade na stronie korpusu');
    for (const h of rh) {
      assert.equal(h.dia, 5);
      assert.equal(h.type, 'runner');
    }
  }
  const drawers = els.filter((e) => e.type === 'drawer');
  for (const d of drawers) {
    const side1 = (dm[d.id].drawer.side1 || []).filter((h) => h.type === 'runner');
    const side2 = (dm[d.id].drawer.side2 || []).filter((h) => h.type === 'runner');
    assert.equal(side1.length, 2, 'undermount: 2 otwory na boku szuflady');
    assert.equal(side2.length, 2, 'undermount: 2 otwory na boku szuflady');
  }
  const b = bom.computeBOM();
  assert.equal(b.hardware.runnerScrew, 16, 'undermount: 8 w korpusie + 8 w szufladach');
});

test('S162: metal box — 4 otwory/strona korpusu, brak otworow na boku szuflady', () => {
  const els = buildChest('merivobox', 2);
  const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
  const sides = els.filter((e) => e.type === 'panel' && /^(Bok lewy|Bok prawy)$/i.test(String(e.name || '').trim()));
  for (const s of sides) {
    const rh = (dm[s.id].whole || []).filter((h) => h.type === 'runner');
    assert.equal(rh.length, 8, s.name + ': 4 otwory na szuflade na stronie korpusu');
  }
  const drawers = els.filter((e) => e.type === 'drawer');
  for (const d of drawers) {
    assert.equal(runnerHolesOf(dm, d), 0, 'metalowy box: bok szuflady bez wiercenia');
  }
  const b = bom.computeBOM();
  assert.equal(b.hardware.runnerScrew, 16, 'metal box: 16 wkrety (tylko korpus)');
});

test('S162: wkrety do prowadnic w BOM, wycenie i liscie zakupow (SKU, cena w PRICES)', () => {
  buildChest('lm-rolkowa', 2);
  assert.equal(hardwareSku('runnerScrew'), RUNNER_SKU);
  assert.equal(fittingSku('runnerScrew'), RUNNER_SKU);
  assert.equal(pricing.PRICES.hardware.runnerScrew, 0.08, 'cena tylko w PRICES.hardware');
  assert.equal(pricing.defaultPriceFor('hardware', 'runnerScrew'), 0.08);

  const b = bom.computeBOM();
  assert.equal(b.hardware.runnerScrew, 24);
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: store.state.groups });
  const holes = store.state.elements.reduce((n, el) => n + runnerHolesOf(dm, el), 0);
  assert.equal(b.hardware.runnerScrew, holes, 'liczba wkrety = liczba otworow runner (1:1)');

  const txt = bom.bomText(false);
  assert.ok(txt.includes('Wkręty do prowadnic 4×16 mm'), 'BOM tekst: nazwa');
  assert.ok(txt.includes(RUNNER_SKU), 'BOM tekst: SKU');
  assert.ok(txt.includes('24'), 'BOM tekst: liczba');
  const html = bom.bomHTML(false);
  assert.ok(html.includes(RUNNER_SKU), 'BOM HTML: SKU');
  assert.ok(html.includes('24'), 'BOM HTML: liczba');

  const p = bom.pricingTotals();
  const fit = p.fitItems.find((x) => x.key === 'runnerScrew');
  assert.ok(fit, 'wycena: pozycja wkrętów do prowadnic');
  assert.equal(fit.qty, 24);
  assert.equal(fit.unitPrice, 0.08);
  assert.equal(fit.amount, 1.92);
  const sumFit = p.fitItems.reduce((s, x) => s + x.amount, 0);
  assert.ok(Math.abs(sumFit - p.fittingCost) < 0.02, 'fittingCost = suma pozycji okuc');

  const sh = shopping.computeShopping();
  const items = sh.groups.reduce((acc, g) => acc.concat(g.items), []);
  const sc = items.find((it) => it.sku === RUNNER_SKU);
  assert.ok(sc, 'lista zakupow: pozycja wkrętów');
  assert.equal(sc.qty, 24);
  assert.equal(sc.unitPrice, 0.08);
  assert.equal(sc.total, 1.92);
});

test('S162: instrukcja — wiertlo Ø5, liczba wkrety 4x16, wyrównaj poziomicą', () => {
  const els = buildChest('lm-rolkowa', 2);
  const b = bom.computeBOM();
  const steps = buildAssemblySteps(b.rows, { hardware: b.hardware });
  const guides = steps.find((s) => s.key === 'guides');
  assert.ok(guides, 'krok guides');
  assert.ok(/Ø5/.test(guides.text), 'instrukcja: wiertlo Ø5 mm');
  assert.ok(/wyrównaj poziomicą/i.test(guides.text), 'instrukcja: wyrównaj poziomicą');
  assert.ok(guides.text.includes('24 wkrętów 4×16'), 'instrukcja: liczba wkrętów 24');
  assert.ok(guides.text.includes('16 w korpusie') && guides.text.includes('8 w szufladach'), 'instrukcja: podzial korpus/szuflady');
  assert.ok(guides.text.includes('Prowadnica rolkowa'), 'instrukcja: typ prowadnicy');

  const en = i18n.tIn('asm.step.guides.text', 'en');
  assert.ok(/Ø5/.test(en) && /spirit level/i.test(en) && /\{screws\}/.test(en), 'EN: Ø5, poziomica, {screws}');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  assert.ok(i18n.tIn('hw.runnerScrew', 'pl').includes('4×16'), 'i18n hw.runnerScrew');
  assert.ok(i18n.tIn('shop.item.runnerScrew', 'en').includes('4×16'), 'i18n shop.item.runnerScrew');
  assert.ok(i18n.tIn('prices.hw.runnerScrew', 'pl').includes('zł/szt.'), 'i18n prices.hw.runnerScrew');

  const src = fs.readFileSync(new URL('public/js/assembly-standalone.js', ROOT), 'utf8');
  assert.ok(/'runner': 'wiertło Ø5 mm/.test(src), 'assembly-standalone: wiertlo Ø5 dla runner');
  assert.ok(!/'runner': 'wiertło Ø4 mm'/.test(src), 'assembly-standalone: brak Ø4 dla runner');
  assert.ok(/guides: '.*wkręty 4×16.*poziomica/.test(src), 'assembly-standalone: narzedzia kroku guides');
});
