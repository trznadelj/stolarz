import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as pricing from '../../public/js/pricing.js';
import * as bom from '../../public/js/bom.js';
import * as quote from '../../public/js/quote.js';
import * as i18n from '../../public/js/i18n.js';
import { resetStore, resetStorage } from './helpers.mjs';

const approx = (a, b, eps = 0.06) => assert.ok(Math.abs(a - b) <= eps, a + ' != ' + b);

function makeState() {
  resetStore(store);
  const p = store.newPanel({ name: 'Bok', width: 560, height: 720, thickness: 18, materialId: 'm-white18', edgeBanding: { top: true, bottom: true, left: true, right: true } });
  const d = store.newDoor({ name: 'Drzwi', width: 500, height: 700, thickness: 18, hingeCount: 2, hingeModel: 'blum-clip', handleModel: 'bar-128-black' });
  store.state.elements = [p, d];
  store.state.hardware = [{ id: 'h1', type: 'legs', count: 4 }];
}

test('quote: pozycje materialow, okuć i robocizny sumuja sie do kosztow', () => {
  resetStorage();
  pricing.resetPriceOverrides();
  makeState();
  const q = quote.computeQuote();
  const p = bom.pricingTotals();
  assert.equal(q.hasItems, true);
  assert.deepEqual(q.sections.map((s) => s.id), ['materials', 'fittings', 'labor']);
  const sum = (sec) => sec.items.reduce((s, it) => s + it.amount, 0);
  const mat = q.sections.find((s) => s.id === 'materials');
  const fit = q.sections.find((s) => s.id === 'fittings');
  const lab = q.sections.find((s) => s.id === 'labor');
  assert.ok(mat.items.length >= 1, 'brak pozycji materialow');
  assert.ok(fit.items.length >= 3, 'brak pozycji okuć: ' + fit.items.length);
  assert.equal(lab.items.length, 4);
  approx(sum(mat), p.matCost, 0.1);
  approx(sum(fit), p.fittingCost, 0.1);
  approx(sum(lab), p.laborCost, 0.1);
  approx(mat.total, p.matCost, 0.05);
  approx(fit.total, p.fittingCost, 0.05);
  approx(lab.total, p.laborCost, 0.05);
  const tt = q.totals;
  approx(tt.direct, p.matCost + p.fittingCost + p.laborCost, 0.05);
  approx(tt.net, tt.direct + tt.margin, 0.05);
  assert.equal(tt.discountPct, 0);
  assert.equal(tt.discount, 0);
  approx(tt.vat, tt.net * tt.vatPct / 100, 0.05);
  approx(tt.gross, tt.net + tt.vat, 0.05);
  // pozycje okuć maja nazwy i ceny
  assert.ok(fit.items.some((it) => /Zawias|Hinge/.test(it.name) && it.qty === 2), 'brak zawiasow w wycenie');
  assert.ok(fit.items.some((it) => /Uchwyt|Handle/.test(it.name) && it.qty === 1), 'brak uchwytu w wycenie');
});

test('quote: HTML i CSV zawieraja tabele, podsumowanie i eksport', () => {
  resetStorage();
  pricing.resetPriceOverrides();
  makeState();
  i18n.setLang('pl');
  const html = quote.quoteHTML();
  assert.ok(html.includes('quote-table'), 'brak tabeli wyceny');
  assert.ok(html.includes('quote-summary'), 'brak podsumowania');
  assert.ok(html.includes('quote-total'), 'brak sumy brutto');
  assert.ok(html.includes(i18n.t('quote.group.materials')));
  assert.ok(html.includes(i18n.t('quote.group.fittings')));
  assert.ok(html.includes(i18n.t('quote.group.labor')));
  assert.ok(html.includes(i18n.t('quote.sum.gross')));
  const csv = quote.quoteCSV();
  const lines = csv.split('\n');
  assert.ok(lines[0].includes(i18n.t('quote.col.item')));
  assert.ok(csv.includes(i18n.t('price.direct')));
  assert.ok(csv.includes(i18n.t('price.gross')));
  assert.ok(csv.includes(i18n.t('price.labor.edge')));
});

test('quote: rabat i marza — netto przed rabatem, rabat, VAT, brutto', () => {
  resetStorage();
  pricing.resetPriceOverrides();
  makeState();
  bom.setPricingSettings(20, 23, 10);
  const q = quote.computeQuote();
  const tt = q.totals;
  assert.equal(tt.marginPct, 20);
  assert.equal(tt.discountPct, 10);
  approx(tt.margin, tt.direct * 20 / 100, 0.06);
  approx(tt.netBeforeDiscount, tt.direct + tt.margin, 0.06);
  approx(tt.discount, tt.netBeforeDiscount * 10 / 100, 0.06);
  approx(tt.net, tt.netBeforeDiscount - tt.discount, 0.06);
  approx(tt.vat, tt.net * 23 / 100, 0.06);
  approx(tt.gross, tt.net + tt.vat, 0.06);
  assert.ok(tt.discount > 0);
  const html = quote.quoteHTML();
  assert.ok(html.includes(i18n.t('quote.sum.netBeforeDiscount')));
  assert.ok(html.includes(i18n.t('price.discount')));
  const csv = quote.quoteCSV();
  assert.ok(csv.includes(i18n.t('price.discount') + ' 10%'));
  assert.ok(csv.includes(i18n.t('quote.sum.netBeforeDiscount')));
  // granice rabatu
  bom.setPricingSettings(25, 23, 150);
  assert.equal(bom.getPricingSettings().discountPct, 100);
  bom.setPricingSettings(25, 23, -5);
  assert.equal(bom.getPricingSettings().discountPct, 0);
  bom.setPricingSettings(25, 23, 0);
  assert.equal(bom.getPricingSettings().discountPct, 0);
  const base = quote.computeQuote();
  approx(base.totals.net, base.totals.netBeforeDiscount, 0.001);
});

test('quote: pusty projekt i i18n EN', () => {
  resetStorage();
  pricing.resetPriceOverrides();
  resetStore(store);
  const empty = quote.computeQuote();
  assert.equal(empty.hasItems, false);
  assert.ok(quote.quoteHTML().includes(i18n.t('quote.empty')));
  makeState();
  i18n.setLang('en');
  const en = quote.quoteHTML();
  assert.ok(en.includes('Materials (boards)'));
  assert.ok(en.includes('Total to pay (gross)'));
  assert.ok(en.includes('PLN'));
  i18n.setLang('pl');
  const pl = quote.quoteHTML();
  assert.ok(pl.includes('Materiały (płyty)'));
  assert.ok(pl.includes('Razem do zapłaty (brutto)'));
});
