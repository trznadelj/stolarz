import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as pricing from '../../public/js/pricing.js';
import * as bom from '../../public/js/bom.js';
import * as shopping from '../../public/js/shopping.js';
import * as i18n from '../../public/js/i18n.js';
import * as skus from '../../public/js/fitting-skus.js';
import { resetStore, resetStorage } from './helpers.mjs';

function makeState() {
  resetStore(store);
  const p = store.newPanel({ name: 'Bok', width: 560, height: 720, thickness: 18, materialId: 'm-white18' });
  const d = store.newDoor({ name: 'Drzwi', width: 500, height: 700, thickness: 18, hingeCount: 2, hingeModel: 'blum-clip', handleModel: 'bar-128-black' });
  const dr = store.newDrawer({ name: 'Szuflada', width: 500, height: 150, dimsV: 2, runner: 'blum-tandem-560h', runnerLength: 500, depth: 500, connector: 'eccentric', connectorVariant: 'ecc-15-34', handleModel: 'bar-128-black' });
  const c1 = store.newConnection('confirmat', { x: 0, y: 0, z: 0 });
  const c2 = store.newConnection('through', { x: 0, y: 0, z: 0 }, { variant: 'thr-m6-60' });
  store.state.elements = [p, d, dr, c1, c2];
}

test('fitting-skus: katalog ma kody SKU i znanych producentow', () => {
  const cat = skus.fittingCatalog();
  assert.ok(cat.length > 25);
  for (const it of cat) {
    assert.ok(it.sku && typeof it.sku === 'string', 'brak SKU: ' + JSON.stringify(it));
    assert.ok(it.type && it.name);
  }
  const brands = new Set(cat.map((x) => x.brand));
  for (const b of ['Blum', 'Hettich', 'Häfele', 'Grass']) assert.ok(brands.has(b), 'brak marki ' + b);
  const types = new Set(cat.map((x) => x.type));
  for (const ty of ['handle', 'runner', 'eccentric', 'through', 'hinge', 'confirmat']) assert.ok(types.has(ty), 'brak typu ' + ty);
  assert.match(skus.runnerSku('blum-tandem-560h', 500), /^blum-tandem-560h-500$/);
  assert.equal(skus.handleSku('bar-128-black'), 'bar-128-black');
  assert.equal(skus.handleSku('none'), '');
  assert.equal(skus.eccentricSku('ecc-15-34'), 'ecc-15-34');
  assert.equal(skus.throughSku('thr-m6-60'), 'thr-m6-60');
  assert.equal(skus.hingeSku('blum-clip'), 'blum-clip');
  assert.ok(skus.confirmatSku().length > 0);
});

test('fitting-skus: BOM pokazuje kody SKU okuć', () => {
  resetStorage();
  pricing.resetPriceOverrides();
  makeState();
  const b = bom.computeBOM();
  assert.ok(b.hardware.confirmat > 0);
  assert.ok(b.hardware.eccentric > 0);
  assert.ok(b.hardware.through > 0);
  assert.ok(b.hinges.some(([id]) => id === 'blum-clip'));
  assert.ok(b.eccentricVariants.some(([id]) => id === 'ecc-15-34'));
  assert.ok(b.throughVariants.some(([id]) => id === 'thr-m6-60'));
  assert.ok(b.runners.some((r) => r.id === 'blum-tandem-560h' && r.length === 500));
  i18n.setLang('pl');
  const html = bom.bomHTML(false);
  for (const code of ['confirmat-7x50', 'ecc-15-34', 'thr-m6-60', 'blum-clip', 'bar-128-black', 'blum-tandem-560h-500']) {
    assert.ok(html.includes('[SKU: ' + code + ']'), 'BOM HTML bez SKU ' + code);
  }
  assert.ok(html.includes(i18n.t('bom.skuNote')));
  const txt = bom.bomText(false);
  for (const code of ['confirmat-7x50', 'ecc-15-34', 'thr-m6-60', 'blum-clip', 'bar-128-black', 'blum-tandem-560h-500']) {
    assert.ok(txt.includes('[SKU: ' + code + ']'), 'BOM text bez SKU ' + code);
  }
  const csv = bom.bomCSV(false);
  assert.ok(csv.includes('Okucia;Ilosc;SKU'));
  for (const code of ['confirmat-7x50', 'ecc-15-34', 'thr-m6-60', 'blum-clip', 'bar-128-black', 'blum-tandem-560h-500']) {
    assert.ok(csv.includes(';' + code), 'BOM CSV bez SKU ' + code);
  }
});

test('fitting-skus: lista zakupow pokazuje kody SKU i kolumne SKU w CSV', () => {
  resetStorage();
  pricing.resetPriceOverrides();
  makeState();
  i18n.setLang('pl');
  const data = shopping.computeShopping();
  const fit = data.groups.find((g) => g.id === 'fittings');
  assert.ok(fit, 'brak grupy okucia');
  const skuList = fit.items.map((it) => it.sku).filter(Boolean);
  for (const code of ['confirmat-7x50', 'ecc-15-34', 'thr-m6-60', 'blum-clip', 'bar-128-black', 'blum-tandem-560h-500']) {
    assert.ok(skuList.includes(code), 'lista zakupow bez SKU ' + code);
  }
  const html = shopping.shopHTML();
  for (const code of ['confirmat-7x50', 'ecc-15-34', 'thr-m6-60', 'blum-clip', 'bar-128-black', 'blum-tandem-560h-500']) {
    assert.ok(html.includes('[SKU: ' + code + ']'), 'lista HTML bez SKU ' + code);
  }
  assert.ok(html.includes(i18n.t('shop.skuNote')));
  const csv = shopping.shopCSV();
  assert.ok(csv.includes('Grupa;Pozycja;SKU;Ilosc;Jednostka'));
  assert.ok(csv.includes('blum-tandem-560h-500'));
  // EN i18n
  i18n.setLang('en');
  assert.ok(i18n.t('bom.skuNote').length > 0);
  assert.ok(i18n.t('shop.skuNote').length > 0);
  i18n.setLang('pl');
});
