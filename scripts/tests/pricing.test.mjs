import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as pricing from '../../public/js/pricing.js';
import * as bom from '../../public/js/bom.js';
import * as quote from '../../public/js/quote.js';
import * as shopping from '../../public/js/shopping.js';
import { resetStore, resetStorage } from './helpers.mjs';

const approx = (a, b, eps = 0.02) => assert.ok(Math.abs(a - b) <= eps, a + ' != ' + b);

function makeState() {
  resetStore(store);
  const p = store.newPanel({ name: 'Bok', width: 560, height: 720, thickness: 18, materialId: 'm-white18', edgeBanding: { top: true, bottom: true, left: true, right: true } });
  const d = store.newDoor({ name: 'Drzwi', width: 500, height: 700, thickness: 18, hingeCount: 2, hingeModel: 'blum-clip', handleModel: 'bar-128-black' });
  store.state.elements = [p, d];
  store.state.hardware = [{ id: 'h1', type: 'legs', count: 4 }];
}

test('pricing: pricingTotals z robocizna pozycyjna (edge/cut/drill/assembly)', () => {
  pricing.resetPriceOverrides();
  makeState();
  const t = bom.pricingTotals();
  assert.equal(t.panelCount, 2);
  assert.ok(t.matCost > 0);
  assert.ok(t.fittingCost > 0, 'okucia: ' + t.fittingCost);
  assert.ok(t.laborCost > 0);
  assert.equal(t.laborItems.length, 4);
  assert.deepEqual(t.laborItems.map((i) => i.key), ['edge', 'cut', 'drill', 'assembly']);
  for (const it of t.laborItems) {
    assert.ok(it.qty >= 0 && it.rate >= 0 && it.amount >= 0 && it.hours >= 0, JSON.stringify(it));
  }
  const sumItems = t.laborItems.reduce((s, i) => s + i.amount, 0);
  approx(t.laborCost, sumItems);
  assert.ok(t.hours >= 0.5);
  approx(t.direct, t.matCost + t.fittingCost + t.laborCost, 0.05);
  approx(t.margin, t.direct * t.marginPct / 100, 0.05);
  approx(t.net, t.direct + t.margin, 0.05);
  approx(t.vat, t.net * t.vatPct / 100, 0.05);
  approx(t.gross, t.net + t.vat, 0.05);
  assert.equal(t.marginPct, 25);
  assert.equal(t.vatPct, 23);
  assert.equal(t.edgeM > 0, true);
  assert.ok(t.sheets > 0); // S166: tryb auto może wybrać połówkę (0,5 arkusza)
  assert.ok(t.holes >= 4, 'otwory: ' + t.holes); // 2 zawiasy x (miska + 2 wkretki) + ...
});

test('pricing: cennik override i przywrocenie (localStorage + effectivePriceList + totals)', () => {
  resetStorage();
  pricing.resetPriceOverrides();
  const def = pricing.effectivePriceList();
  assert.equal(def.edgePerM, 8);
  assert.equal(def.laborRate, 90);
  assert.equal(def.sheet18, 210);
  assert.equal(def.hinge, 11);
  makeState();
  const before = bom.pricingTotals();
  assert.equal(before.laborItems.find((i) => i.key === 'edge').rate, 8);
  const ov = pricing.savePriceOverrides({ edgePerM: 20, laborRate: 150, sheet18: 300, hinge: 20 });
  assert.equal(ov.edgePerM, 20);
  assert.equal(pricing.PRICES.labor.edgePerM, 20);
  assert.equal(pricing.PRICES.laborRate, 150);
  assert.equal(pricing.PRICES.sheet18, 300);
  assert.equal(pricing.PRICES.hinges[0].price, 20);
  const eff = pricing.effectivePriceList();
  assert.equal(eff.edgePerM, 20);
  assert.equal(eff.sheet18, 300);
  assert.equal(eff.hinge, 20);
  assert.ok(localStorage.getItem('stolarz_prices'), 'brak zapisu w localStorage');
  const after = bom.pricingTotals();
  assert.equal(after.laborItems.find((i) => i.key === 'edge').rate, 20);
  assert.ok(after.laborCost > before.laborCost);
  assert.ok(after.matCost > before.matCost);
  pricing.resetPriceOverrides();
  assert.equal(pricing.PRICES.labor.edgePerM, 8);
  assert.equal(pricing.PRICES.laborRate, 90);
  assert.equal(pricing.PRICES.sheet18, 210);
  assert.equal(pricing.PRICES.hinges[0].price, 11);
  assert.equal(localStorage.getItem('stolarz_prices'), null);
  const restored = pricing.effectivePriceList();
  assert.deepEqual(restored, def);
  const again = bom.pricingTotals();
  approx(again.laborCost, before.laborCost);
});

test('pricing: loadPriceOverrides czyta stolarz_prices z localStorage', () => {
  resetStorage();
  localStorage.setItem('stolarz_prices', JSON.stringify({ edgePerM: 12.5, cutPerSheet: 30 }));
  pricing.loadPriceOverrides();
  assert.equal(pricing.PRICES.labor.edgePerM, 12.5);
  assert.equal(pricing.PRICES.labor.cutPerSheet, 30);
  pricing.resetPriceOverrides();
  assert.equal(pricing.PRICES.labor.edgePerM, 8);
  assert.equal(pricing.PRICES.labor.cutPerSheet, 25);
});

test('pricing: rozszerzony cennik — materiały, okucia wg wariantów, zawiasy, prowadnice, uchwyty, przesuwne, lista zakupów', () => {
  resetStorage();
  pricing.resetPriceOverrides();
  resetStore(store);
  const p = store.newPanel({ name: 'Bok', width: 560, height: 720, thickness: 18, materialId: 'm-white18', edgeBanding: { top: true, bottom: true, left: true, right: true } });
  const d = store.newDoor({ name: 'Drzwi', width: 500, height: 700, thickness: 18, hingeCount: 2, hingeModel: 'hafele-110', handleModel: 'knob-black' });
  const dr = store.newDrawer({ name: 'Szuflada', dimsV: 2, runner: 'lm-rolkowa', runnerLength: 500, depth: 500, materialId: 'm-white18' });
  const ecc = store.newConnection('eccentric', { x: 0, y: 0, z: 0 }, { variant: 'ecc-15-44' });
  const thr = store.newConnection('through', { x: 0, y: 0, z: 0 }, { variant: 'thr-m6-80' });
  const sd = store.newDoor({ name: 'Przesuwne', width: 800, height: 2000, hingeCount: 0, handle: false, doorType: 'sliding', slideSystem: 'sevroll-drive' });
  store.state.elements = [p, d, dr, ecc, thr, sd];
  const before = bom.pricingTotals();
  // nadpisania wszystkich kategorii
  pricing.savePriceOverrides({
    materials: { 'm-white18': 60 },
    hardware: { confirmat: 0.9 },
    eccentric: { 'ecc-15-44': 2.5 },
    through: { 'thr-m6-80': 3.0 },
    hinges: { 'hafele-110': 9.5 },
    handles: { 'knob-black': 15.0 },
    runners: { 'lm-rolkowa': 30 },
    runnerLengths: { 'lm-rolkowa|500': 33.33 },
    sliding: { 'sevroll-drive': 299 },
    shop: { glue: 30 }
  });
  assert.equal(pricing.boardPriceM2(store.materialDef('m-white18')), 60);
  assert.equal(pricing.eccentricPrice('ecc-15-44'), 2.5);
  assert.equal(pricing.throughPrice('thr-m6-80'), 3.0);
  assert.equal(pricing.hingePrice(pricing.hingeModel('hafele-110')), 9.5);
  assert.equal(pricing.handlePrice({ id: 'knob-black', price: 9.9 }), 15.0);
  assert.equal(pricing.runnerPrice({ id: 'lm-rolkowa', price: 22, lengths: [500] }, 500), 33.33);
  assert.equal(pricing.slidingPrice({ id: 'sevroll-drive', price: 260 }), 299);
  assert.equal(pricing.PRICES.hardware.confirmat, 0.9);
  assert.equal(pricing.PRICES.shop.glue, 30);
  assert.ok(localStorage.getItem('stolarz_prices'));
  const after = bom.pricingTotals();
  const fitNames = after.fitItems.map((x) => x.name).join(' | ');
  assert.ok(fitNames.includes('Häfele 110°'), fitNames);
  assert.ok(fitNames.includes('M6 × 80 mm'), fitNames);
  assert.ok(after.runners.some((r) => r.unitPrice === 33.33), 'prowadnica 500 wg nadpisania');
  assert.ok(after.fitItems.some((x) => x.unitPrice === 2.5), 'mimośród wg wariantu');
  assert.ok(after.fitItems.some((x) => x.unitPrice === 3.0), 'przelot wg wariantu');
  assert.ok(after.fitItems.some((x) => x.unitPrice === 15.0), 'uchwyt wg modelu');
  assert.ok(after.fitItems.some((x) => x.unitPrice === 299), 'system przesuwny');
  approx(after.matCost, before.matCost * 60 / 36, 0.2);
  // lista zakupów używa tych samych cen
  const afterShop = shopping.computeShopping();
  const allShop = afterShop.groups.reduce((s, g) => s.concat(g.items), []);
  const allShopCut = shopping.computeShopping(null, { boardMode: 'cut' }).groups.reduce((s, g) => s.concat(g.items), []);
  assert.ok(allShopCut.some((it) => /Biała 18 mm/.test(it.name) && it.unitPrice === 60), 'materiał w liście zakupów');
  assert.ok(allShop.some((it) => /Konfirmat/.test(it.name) && it.unitPrice === 0.9));
  assert.ok(allShop.some((it) => /Häfele 110°/.test(it.name) && it.unitPrice === 9.5));
  assert.ok(allShop.some((it) => /M6 × 80 mm/.test(it.name) && it.unitPrice === 3.0));
  assert.ok(allShop.some((it) => /Sevroll Drive/.test(it.name) && it.unitPrice === 299));
  const q = quote.computeQuote();
  assert.ok(q.sections.find((s) => s.id === 'materials').items.some((it) => it.name.includes('Biała') && it.unitPrice === 60));
  // przywrócenie domyślnych czyści wszystkie kategorie
  pricing.resetPriceOverrides();
  assert.equal(pricing.boardPriceM2(store.materialDef('m-white18')), 36);
  assert.equal(pricing.eccentricPrice('ecc-15-44'), 1.5);
  assert.equal(pricing.throughPrice('thr-m6-80'), 1.2);
  assert.equal(pricing.hingePrice(pricing.hingeModel('hafele-110')), 7.0);
  assert.equal(pricing.runnerPrice({ id: 'lm-rolkowa', price: 22, lengths: [500] }, 500), 22);
  assert.equal(pricing.slidingPrice({ id: 'sevroll-drive', price: 260 }), 260);
  approx(bom.pricingTotals().matCost, before.matCost, 0.05);
});
