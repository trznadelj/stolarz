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

function addGroup(name, els) {
  const gid = store.newId('g');
  els.forEach((e) => { e.groupId = gid; store.state.elements.push(e); });
  store.state.groups.push({ id: gid, name, memberIds: els.map((e) => e.id) });
  return gid;
}

function makeFurnitureState() {
  resetStore(store);
  pricing.resetPriceOverrides();
  bom.setPricingSettings(25, 23, 0);
  const g1 = addGroup('Szafka', [
    store.newPanel({ name: 'Bok L', width: 560, height: 720, thickness: 18, materialId: 'm-white18', edgeBanding: { top: true, bottom: true, left: true, right: true } }),
    store.newPanel({ name: 'Bok P', width: 560, height: 720, thickness: 18, materialId: 'm-white18', edgeBanding: { top: true, bottom: true, left: true, right: true } }),
    store.newDoor({ name: 'Front', width: 500, height: 700, thickness: 18, hingeCount: 2, hingeModel: 'blum-clip', handleModel: 'bar-128-black' })
  ]);
  const g2 = addGroup('Komoda', [
    store.newPanel({ name: 'Blat komody', width: 900, height: 400, thickness: 18, materialId: 'm-white18', edgeBanding: { top: true, bottom: true, left: true, right: true } }),
    store.newDrawer({ name: 'Szuflada', width: 800, height: 160, depth: 400, runner: 'lm-rolkowa', connector: 'confirmat', handle: true, handleModel: 'bar-128-black' }),
    { id: store.newId(), type: 'leg', name: 'Nóżka', transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } }
  ]);
  return { g1, g2 };
}

test('quote: wycena per mebel — suma wierszy + wspólne = brutto, tylko kwota, dekoracje pomijane', () => {
  i18n.setLang('pl');
  const { g1, g2 } = makeFurnitureState();
  // Dekoracje (model + sprzęt proceduralny) bez grupy — nie mogą tworzyć wiersza ani kosztu.
  store.state.elements.push(
    { id: store.newId(), type: 'model', model: 'kwiatek.glb', name: 'Kwiatek', width: 180, height: 450, depth: 180, materialId: 'm-white18', grain: 0, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } },
    { id: store.newId(), type: 'appliance', appliance: 'cooktop', name: 'Płyta indukcyjna', width: 600, height: 40, depth: 520, materialId: 'm-white18', grain: 0, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } }
  );
  const q = quote.computeQuote();
  const pf = q.perFurniture;
  assert.equal(pf.rows.length, 2);
  assert.deepEqual(pf.rows.map((r) => r.name), ['Szafka', 'Komoda']);
  assert.deepEqual(pf.rows.map((r) => r.id), [g1, g2]);
  assert.ok(pf.rows.every((r) => r.gross > 0), 'każdy mebel ma dodatnią kwotę');
  assert.deepEqual(Object.keys(pf.rows[0]).sort(), ['gross', 'id', 'name'], 'per mebel tylko kwota (bez rozbicia)');
  const sum = pf.rows.reduce((s, r) => s + r.gross, 0) + (pf.hasCommon ? pf.common : 0);
  assert.equal(Math.round(sum * 100), Math.round(q.totals.gross * 100), 'suma per mebel + wspólne = brutto');
  approx(pf.total, q.totals.gross, 0.001);
  assert.ok(!pf.rows.some((r) => /Kwiatek|Płyta indukcyjna/i.test(r.name)), 'dekoracje nie są meblami');
  // Bez dekoracji wycena i podział są identyczne.
  const withoutDeco = store.state.elements.filter((e) => e.groupId);
  store.state.elements = withoutDeco;
  const q2 = quote.computeQuote();
  approx(q2.totals.gross, q.totals.gross, 0.001);
  assert.deepEqual(q2.perFurniture.rows, pf.rows);
  // HTML: sekcja per mebel z wierszami, bez rozbicia na materiały/okucia/robociznę.
  const html = quote.quoteHTML();
  assert.ok(html.includes('data-section="per-furniture"'), 'brak sekcji per mebel');
  assert.ok(html.includes(i18n.t('quote.perFurniture.title')));
  assert.ok(html.includes('data-furniture-id="' + g1 + '"'));
  assert.ok(html.includes('data-furniture-id="' + g2 + '"'));
  const a = html.indexOf('data-section="per-furniture"');
  const b = html.indexOf('</section>', a);
  const secHtml = html.slice(a, b);
  assert.ok(!/Materiały \(płyty\)|Okucia i akcesoria|Robocizna/.test(secHtml), 'per mebel bez rozbicia kosztów');
  // CSV: tabela per mebel (nazwa + kwota) i suma.
  const csv = quote.quoteCSV();
  assert.ok(csv.includes(i18n.t('quote.perFurniture.title') + ';' + i18n.t('quote.perFurniture.amount')));
  assert.ok(csv.split('\n').some((ln) => ln.startsWith('Szafka;')), 'brak wiersza Szafka w CSV');
  assert.ok(csv.split('\n').some((ln) => ln.startsWith('Komoda;')), 'brak wiersza Komoda w CSV');
  assert.ok(csv.includes(i18n.t('quote.perFurniture.total') + ';' + pf.total.toFixed(2).replace('.', ',')));
});

test('quote: per mebel — wspólne (luźne elementy, okucia globalne) i mebel bez elementów', () => {
  i18n.setLang('pl');
  resetStore(store);
  pricing.resetPriceOverrides();
  bom.setPricingSettings(20, 23, 10);
  addGroup('Szafka', [
    store.newPanel({ name: 'Bok', width: 560, height: 720, thickness: 18, materialId: 'm-white18' }),
    store.newDoor({ name: 'Front', width: 500, height: 700, thickness: 18, hingeCount: 2, hingeModel: 'blum-clip' })
  ]);
  store.state.groups.push({ id: store.newId('g'), name: 'Pusty mebel', memberIds: [] });
  store.state.elements.push(store.newPanel({ name: 'Luźna półka', width: 800, height: 300, thickness: 18, materialId: 'm-white18' }));
  store.state.hardware = [{ id: 'h1', type: 'suspension', count: 1 }, { id: 'h2', type: 'legs', count: 4 }];
  const q = quote.computeQuote();
  const pf = q.perFurniture;
  assert.equal(pf.rows.length, 2);
  const szafka = pf.rows.find((r) => r.name === 'Szafka');
  const empty = pf.rows.find((r) => r.name === 'Pusty mebel');
  assert.ok(szafka && szafka.gross > 0);
  assert.ok(empty, 'mebel bez elementów nadal na liście');
  assert.equal(empty.gross, 0);
  assert.equal(pf.hasCommon, true);
  assert.ok(pf.common > 0, 'wspólne zawierają okucia globalne i luźną płytę');
  // 1 zawieszenie (7) + 4 nóżki (52) + luźna płyta i jej robocizna — z marżą 20%, rabatem 10%, VAT 23%.
  assert.ok(pf.common > 59 * 1.2 * 0.9 * 1.23);
  const sum = pf.rows.reduce((s, r) => s + r.gross, 0) + pf.common;
  assert.equal(Math.round(sum * 100), Math.round(q.totals.gross * 100));
  const html = quote.quoteHTML();
  assert.ok(html.includes(i18n.t('quote.perFurniture.common')));
  assert.ok(html.includes('data-common="1"'));
  const csv = quote.quoteCSV();
  assert.ok(csv.split('\n').some((ln) => ln.startsWith(i18n.t('quote.perFurniture.common') + ';')));
});

test('quote: per mebel — zakres zaznaczenia pokazuje tylko wybrany mebel', () => {
  i18n.setLang('pl');
  const { g1, g2 } = makeFurnitureState();
  const el = store.state.elements.find((e) => e.groupId === g1);
  store.setSelectedId(el.id);
  const q = quote.computeQuote('selection');
  assert.equal(q.perFurniture.rows.length, 1);
  assert.equal(q.perFurniture.rows[0].id, g1);
  assert.equal(q.perFurniture.rows[0].name, 'Szafka');
  assert.ok(!q.perFurniture.rows.some((r) => r.id === g2));
  const sum = q.perFurniture.rows.reduce((s, r) => s + r.gross, 0) + (q.perFurniture.hasCommon ? q.perFurniture.common : 0);
  assert.equal(Math.round(sum * 100), Math.round(q.totals.gross * 100));
  store.setSelectedId(null);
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
