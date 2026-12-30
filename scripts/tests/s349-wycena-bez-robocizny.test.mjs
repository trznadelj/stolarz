// S349: wycena bez robocizny (DIY) — opcja labor:false w BOM/wycenie, przełącznik w modalu, warianty, oferta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as pricing from '../../public/js/pricing.js';
import * as bom from '../../public/js/bom.js';
import * as quote from '../../public/js/quote.js';
import * as i18n from '../../public/js/i18n.js';
import * as qv from '../../public/js/quote-variants.js';
import { resetStore, resetStorage } from './helpers.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const approx = (a, b, eps = 0.06) => assert.ok(Math.abs(a - b) <= eps, a + ' != ' + b);

function makeState() {
  resetStore(store);
  const p = store.newPanel({ name: 'Bok', width: 560, height: 720, thickness: 18, materialId: 'm-white18', edgeBanding: { top: true, bottom: true, left: true, right: true } });
  const d = store.newDoor({ name: 'Drzwi', width: 500, height: 700, thickness: 18, hingeCount: 2, hingeModel: 'blum-clip', handleModel: 'bar-128-black' });
  store.state.elements = [p, d];
  store.state.hardware = [{ id: 'h1', type: 'legs', count: 4 }];
}

test('s349: pricingTotals labor:false — zero robocizny, brak pozycji, direct/netto/brutto bez robocizny', () => {
  resetStorage();
  pricing.resetPriceOverrides();
  bom.setPricingSettings(25, 23, 0);
  makeState();
  const on = bom.pricingTotals();
  const off = bom.pricingTotals(null, { labor: false });
  assert.ok(on.laborCost > 0, 'domyślnie robocizna jest liczona');
  assert.equal(on.laborItems.length, 4, 'domyślnie 4 pozycje robocizny');
  assert.equal(off.laborCost, 0, 'labor:false → laborCost 0');
  assert.equal(off.hours, 0, 'labor:false → 0 godzin');
  assert.deepEqual(off.laborItems, [], 'labor:false → brak pozycji robocizny');
  assert.equal(off.matCost, on.matCost, 'materiały bez zmian');
  assert.equal(off.fittingCost, on.fittingCost, 'okucia bez zmian');
  assert.equal(off.direct, off.matCost + off.fittingCost, 'direct = materiały + okucia');
  assert.ok(off.direct < on.direct, 'direct bez robocizny jest mniejszy');
  assert.ok(off.net < on.net && off.gross < on.gross, 'netto/brutto bez robocizny mniejsze');
  approx(off.net, off.direct * 1.25, 0.02);
  approx(off.vat, off.net * 0.23, 0.02);
  approx(off.gross, off.net + off.vat, 0.02);
  // Jawnie włączona robocizna = dotychczasowe zachowanie.
  const onExplicit = bom.pricingTotals(null, { labor: true });
  assert.equal(onExplicit.laborCost, on.laborCost);
  assert.equal(onExplicit.gross, on.gross);
});

test('s349: computeQuote/quoteHTML/quoteCSV bez robocizny — brak sekcji, godzin i wiersza robocizny', () => {
  resetStorage();
  pricing.resetPriceOverrides();
  bom.setPricingSettings(25, 23, 0);
  makeState();
  i18n.setLang('pl');
  const qOn = quote.computeQuote();
  const qOff = quote.computeQuote(null, { labor: false });
  assert.equal(qOff.laborOn, false);
  assert.equal(qOn.laborOn, true);
  assert.deepEqual(qOff.sections.map((s) => s.id), ['materials', 'fittings'], 'brak sekcji robocizny');
  assert.ok(qOn.sections.some((s) => s.id === 'labor'));
  assert.equal(qOff.totals.hours, 0);
  const labOn = qOn.sections.find((s) => s.id === 'labor').total;
  approx(qOff.totals.direct, qOn.totals.direct - labOn, 0.05);
  approx(qOff.totals.gross, qOn.totals.gross * (qOff.totals.direct / qOn.totals.direct), 0.05);
  // Podział per mebel nadal sumuje się do brutto bez robocizny.
  const pf = qOff.perFurniture;
  const sum = pf.rows.reduce((s, r) => s + r.gross, 0) + (pf.hasCommon ? pf.common : 0);
  assert.equal(Math.round(sum * 100), Math.round(qOff.totals.gross * 100));

  const htmlOff = quote.quoteHTML(null, { labor: false });
  assert.ok(htmlOff.includes(i18n.t('quote.hintNoLabor')), 'hint bez robocizny');
  assert.ok(!htmlOff.includes(i18n.t('quote.group.labor')), 'brak nagłówka sekcji robocizny');
  assert.ok(!htmlOff.includes('data-section="labor"'), 'brak sekcji labor');
  assert.ok(!htmlOff.includes(i18n.t('price.labor.')), 'brak pozycji robocizny');
  assert.ok(!htmlOff.includes(i18n.t('quote.meta.hours')), 'brak godzin w metadanych');
  assert.ok(htmlOff.includes(i18n.t('quote.group.materials')) && htmlOff.includes(i18n.t('quote.group.fittings')));
  assert.ok(htmlOff.includes('quote-summary'));
  const htmlOn = quote.quoteHTML();
  assert.ok(htmlOn.includes(i18n.t('quote.group.labor')) && htmlOn.includes(i18n.t('quote.meta.hours')));

  const csvOff = quote.quoteCSV(null, { labor: false });
  assert.ok(!csvOff.includes(i18n.t('price.labor.edge')), 'CSV bez pozycji robocizny');
  assert.ok(!csvOff.includes(i18n.t('quote.meta.hours')), 'CSV bez wiersza godzin');
  assert.ok(csvOff.includes(i18n.t('price.direct')) && csvOff.includes(i18n.t('price.gross')));
  const csvOn = quote.quoteCSV();
  assert.ok(csvOn.includes(i18n.t('price.labor.edge')) && csvOn.includes(i18n.t('quote.meta.hours')));

  // EN — ten sam brak robocizny i przetłumaczony hint.
  i18n.setLang('en');
  const enOff = quote.quoteHTML(null, { labor: false });
  assert.ok(enOff.includes(i18n.t('quote.hintNoLabor')));
  assert.ok(!enOff.includes(i18n.t('quote.group.labor')));
  assert.ok(!enOff.includes('data-section="labor"'));
  i18n.setLang('pl');
});

test('s349: preferencja w localStorage stolarz_quote_labor (domyślnie ON)', () => {
  resetStorage();
  assert.equal(quote.LABOR_STORAGE_KEY, 'stolarz_quote_labor');
  assert.equal(quote.isLaborOn(), true, 'domyślnie robocizna włączona');
  quote.setLaborOn(false);
  assert.equal(localStorage.getItem('stolarz_quote_labor'), '0');
  assert.equal(quote.isLaborOn(), false);
  quote.setLaborOn(true);
  assert.equal(localStorage.getItem('stolarz_quote_labor'), '1');
  assert.equal(quote.isLaborOn(), true);
});

test('s349: warianty wyceny bez robocizny i ukrycie wiersza Robocizna w porównaniu', () => {
  resetStorage();
  pricing.resetPriceOverrides();
  bom.setPricingSettings(25, 23, 0);
  makeState();
  i18n.setLang('pl');
  const vOffA = qv.saveVariant(null, null, { labor: false });
  assert.equal(vOffA.laborOn, false);
  assert.equal(vOffA.labor, 0);
  assert.deepEqual(vOffA.items.labor, []);
  assert.equal(vOffA.totals.hours, 0);
  const vOffB = qv.saveVariant(null, null, { labor: false });
  const cmpOff = qv.compareVariants(vOffA.id, vOffB.id);
  assert.equal(cmpOff.rows.labor.b, 0);
  assert.equal(cmpOff.rows.hours.b, 0);
  const htmlOff = qv.variantsHTML(vOffA.id, vOffB.id);
  assert.ok(!htmlOff.includes('data-row="labor"'), 'oba bez robocizny → brak wiersza Robocizna');
  assert.ok(!htmlOff.includes('data-row="hours"'), 'oba bez robocizny → brak wiersza godzin');
  assert.ok(htmlOff.includes('data-row="gross"') && htmlOff.includes('data-row="net"'));
  // Wariant z robocizną (domyślny) zachowuje się jak dotychczas.
  const vOn = qv.saveVariant(null);
  assert.equal(vOn.laborOn, undefined);
  assert.ok(vOn.labor > 0 && vOn.items.labor.length === 4);
  const htmlMix = qv.variantsHTML(vOffA.id, vOn.id);
  assert.ok(htmlMix.includes('data-row="labor"') && htmlMix.includes(i18n.t('variants.row.labor')));
  assert.ok(vOn.totals.gross > vOffA.totals.gross);
  i18n.setLang('pl');
});

test('s349: oferta (offerHTML) respektuje labor:false', () => {
  resetStorage();
  pricing.resetPriceOverrides();
  bom.setPricingSettings(25, 23, 0);
  makeState();
  i18n.setLang('pl');
  const off = bom.offerHTML({ scope: null, client: 'Klient', contractor: 'Wykonawca', labor: false, mode: 'workshop' });
  assert.ok(!off.includes(i18n.t('offer.labor') + ' ('), 'brak wiersza Robocizna w ofercie');
  assert.ok(!off.includes(i18n.t('price.labor.edge')), 'brak rozbicia robocizny w ofercie');
  assert.ok(off.includes(i18n.t('offer.materials')) && off.includes(i18n.t('offer.gross')));
  const on = bom.offerHTML({ scope: null, mode: 'workshop' });
  assert.ok(on.includes(i18n.t('offer.labor') + ' ('));
  assert.ok(on.includes(i18n.t('price.labor.edge')));
});

test('s349: UI — checkbox w okienku wyceny, i18n PL/EN, localStorage i przeniesienie stanu', () => {
  const html = read('public/index.html');
  assert.ok(/<input[^>]*type="checkbox"[^>]*id="quote-labor"/.test(html), 'checkbox quote-labor w index.html');
  assert.ok(html.includes('data-i18n="quote.laborToggle"'), 'etykieta przełącznika i18n');
  assert.ok(html.includes('data-i18n-title="quote.laborToggleHint"'), 'podpowiedź przełącznika i18n');
  const app = readAppSrc();
  for (const needle of [
    'quote.isLaborOn()',
    'quote.setLaborOn(',
    "$('quote-labor').onchange",
    'quote.quoteHTML(scope, quoteLaborOpts())',
    'quote.quoteCSV(bomScope(), quoteLaborOpts())',
    'quoteVariants.saveVariant(null, scope, quoteLaborOpts())',
    'labor: quote.isLaborOn()'
  ]) assert.ok(app.includes(needle), 'app.js: ' + needle);
  assert.ok(read('public/js/quote.js').includes("'stolarz_quote_labor'"));
  // Domyślny stan checkboxa i etykieta PL/EN.
  i18n.setLang('pl');
  const pl = i18n.t('quote.laborToggle');
  assert.ok(/robocizn/i.test(pl), 'PL etykieta: ' + pl);
  assert.ok(i18n.t('quote.hintNoLabor').length > 20);
  assert.ok(i18n.t('quote.laborToggleHint').length > 20);
  i18n.setLang('en');
  const en = i18n.t('quote.laborToggle');
  assert.ok(/labor/i.test(en), 'EN etykieta: ' + en);
  assert.ok(i18n.t('quote.hintNoLabor').length > 20);
  assert.ok(/DIY/i.test(i18n.t('quote.laborToggleHint')));
  assert.notEqual(pl, en);
  i18n.setLang('pl');
});
