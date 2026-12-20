import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as pricing from '../../public/js/pricing.js';
import * as bom from '../../public/js/bom.js';
import * as quote from '../../public/js/quote.js';
import * as i18n from '../../public/js/i18n.js';
import * as qv from '../../public/js/quote-variants.js';
import { resetStore, resetStorage } from './helpers.mjs';

const approx = (a, b, eps = 0.06) => assert.ok(Math.abs(a - b) <= eps, a + ' != ' + b);

function makeState(extra) {
  resetStore(store);
  const p = store.newPanel({ name: 'Bok', width: 560, height: 720, thickness: 18, materialId: 'm-white18', edgeBanding: { top: true, bottom: true, left: true, right: true } });
  const d = store.newDoor({ name: 'Drzwi', width: 500, height: 700, thickness: 18, hingeCount: 2, hingeModel: 'blum-clip', handleModel: 'bar-128-black' });
  const els = [p, d];
  if (extra) els.push(...extra);
  store.state.elements = els;
}

test('quote-variants: zapis dwoch wariantow w localStorage i porownanie roznic', () => {
  resetStorage();
  pricing.resetPriceOverrides();
  i18n.setLang('pl');
  makeState();
  const qA = quote.computeQuote();
  const vA = qv.saveVariant(null);
  assert.equal(vA.name, 'Wariant A');
  approx(vA.totals.gross, qA.totals.gross, 0.02);
  approx(vA.materials, qA.sections.find((s) => s.id === 'materials').total, 0.02);
  approx(vA.labor, qA.sections.find((s) => s.id === 'labor').total, 0.02);
  assert.ok(vA.items.materials.length > 0);
  assert.equal(vA.items.labor.length, 4);
  assert.ok(localStorage.getItem(qv.STORAGE_KEY).includes(vA.id));

  makeState([store.newPanel({ name: 'Polka', width: 540, height: 500, thickness: 18, materialId: 'm-white18' })]);
  bom.setPricingSettings(30, 23, 0);
  const qB = quote.computeQuote();
  const vB = qv.saveVariant(null);
  assert.equal(vB.name, 'Wariant B');
  approx(vB.totals.gross, qB.totals.gross, 0.02);
  assert.equal(vB.totals.marginPct, 30);
  assert.equal(qv.listVariants().length, 2);
  assert.ok(vB.totals.gross > vA.totals.gross);
  assert.ok(vB.totals.sheets >= vA.totals.sheets);

  const cmp = qv.compareVariants(vA.id, vB.id);
  assert.ok(cmp);
  assert.equal(cmp.a.id, vA.id);
  assert.equal(cmp.b.id, vB.id);
  for (const key of ['materials', 'fittings', 'labor', 'direct', 'margin', 'net', 'vat', 'gross', 'sheets', 'panelCount', 'hours']) {
    assert.ok(cmp.rows[key], 'brak wiersza ' + key);
    approx(cmp.rows[key].delta, cmp.rows[key].b - cmp.rows[key].a, 0.02);
  }
  approx(cmp.rows.gross.a, vA.totals.gross, 0.02);
  approx(cmp.rows.gross.b, vB.totals.gross, 0.02);
  approx(cmp.rows.gross.delta, vB.totals.gross - vA.totals.gross, 0.02);
  assert.ok(cmp.rows.materials.delta > 0);
  assert.ok(cmp.rows.sheets.b >= cmp.rows.sheets.a);
  assert.equal(qv.compareVariants('nie-ma', vB.id), null);

  // usuwanie / czyszczenie / uszkodzone dane
  qv.removeVariant(vA.id);
  assert.equal(qv.listVariants().length, 1);
  assert.equal(qv.listVariants()[0].id, vB.id);
  qv.clearVariants();
  assert.equal(qv.listVariants().length, 0);
  localStorage.setItem(qv.STORAGE_KEY, '{to nie json');
  assert.deepEqual(qv.listVariants(), []);
  i18n.setLang('pl');
});

test('quote-variants: HTML porownania — tabela, roznice, wybor A/B, i18n PL/EN', () => {
  resetStorage();
  pricing.resetPriceOverrides();
  i18n.setLang('pl');
  makeState();
  assert.ok(qv.variantsHTML().includes(i18n.t('variants.empty')));
  const vA = qv.saveVariant(null);
  const oneHtml = qv.variantsHTML();
  assert.ok(oneHtml.includes(vA.name));
  assert.ok(oneHtml.includes(i18n.t('variants.one')));
  assert.ok(!oneHtml.includes('variant-table'));
  makeState([store.newPanel({ name: 'Polka', width: 540, height: 500, thickness: 18, materialId: 'm-white18' })]);
  const vB = qv.saveVariant(null);
  const html = qv.variantsHTML();
  assert.ok(html.includes('quote-variants-box'));
  assert.ok(html.includes('variant-table'));
  assert.ok(html.includes(i18n.t('variants.row.materials')));
  assert.ok(html.includes(i18n.t('variants.row.labor')));
  assert.ok(html.includes(i18n.t('variants.row.net')));
  assert.ok(html.includes(i18n.t('variants.row.vat')));
  assert.ok(html.includes(i18n.t('variants.row.gross')));
  assert.ok(html.includes(i18n.t('variants.row.sheets')));
  assert.ok(html.includes(i18n.t('variants.col.delta')));
  assert.ok(html.includes(vA.name) && html.includes(vB.name));
  assert.ok(html.includes('variant-a-select') && html.includes('variant-b-select'));
  assert.ok(html.includes(i18n.t('variants.settings')));
  // jawne wskazanie wariantow A/B
  const vC = qv.saveVariant('Wariant C');
  const sel = qv.variantsHTML(vA.id, vC.id);
  assert.ok(sel.includes('value="' + vA.id + '" selected'));
  assert.ok(sel.includes('value="' + vC.id + '" selected'));
  // EN
  i18n.setLang('en');
  const en = qv.variantsHTML();
  assert.ok(en.includes(i18n.t('variants.row.gross')));
  assert.ok(en.includes('Variant A') && en.includes('Variant B'));
  assert.ok(en.includes(i18n.t('variants.col.delta')));
  i18n.setLang('pl');
  // limit wariantow
  for (let i = 0; i < 10; i++) qv.saveVariant('X' + i);
  assert.ok(qv.listVariants().length <= qv.MAX_VARIANTS);
  i18n.setLang('pl');
});
