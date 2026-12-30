// S482 (dev meble, lista-realizacji A9 — persona hurtownia): JEDNO „Zamówienie do hurtowni” (HTML do druku + CSV)
// łączące płyty (Nr/Kod, wymiary, okleina kolor+szerokość taśmy, usłojenie), okucia (SKU + ilości) i listę zakupów,
// pod jednym nagłówkiem (nr zamówienia, data, projekt) i ze spójnymi ID. Istniejące eksporty zostają.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as bom from '../../public/js/bom.js';
import * as shopping from '../../public/js/shopping.js';
import * as cut from '../../public/js/cut.js';
import * as production from '../../public/js/production.js';
import * as i18n from '../../public/js/i18n.js';
import * as supplierOrder from '../../public/js/supplier-order.js';
import { panelCode } from '../../public/js/panel-ids.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

function buildProject() {
  resetStore(store);
  i18n.setLang('pl');
  store.state.name = 'Projekt S482';
  const mats = store.state.materials || [];
  const wood = mats.find((m) => m.kind === 'wood') || mats[0];
  const g1 = store.newId('g');
  const g2 = store.newId('g');
  const eb = { top: true, bottom: true, left: true, right: true, color: 'Dąb Sonoma', width: 22 };
  const pA = store.newPanel({ name: 'Bok', width: 560, height: 720, thickness: 18, materialId: wood.id, edgeBanding: eb });
  const pB = store.newPanel({ name: 'Bok', width: 560, height: 720, thickness: 18, materialId: wood.id, edgeBanding: eb });
  const pC = store.newPanel({ name: 'Półka', width: 520, height: 480, thickness: 18, materialId: wood.id, edgeBanding: { bottom: true } });
  const d1 = store.newDoor({ name: 'Front', width: 500, height: 700, thickness: 18, materialId: wood.id, hingeCount: 2, hingeModel: 'blum-clip', handleModel: 'bar-128-black' });
  const d2 = store.newDrawer({ name: 'Szuflada', width: 560, height: 160, depth: 500, openingWidth: 524, dimsV: 2, runner: 'lm-rolkowa', runnerLength: 500, materialId: wood.id });
  pA.groupId = g1; pB.groupId = g2; pC.groupId = g1; d1.groupId = g1; d2.groupId = g1;
  store.state.elements = [pA, pB, pC, d1, d2];
  store.state.groups = [
    { id: g1, name: 'Szafka A', memberIds: [pA.id, pC.id, d1.id, d2.id] },
    { id: g2, name: 'Szafka B', memberIds: [pB.id] }
  ];
  store.state.hardware = [{ id: store.newId('h'), type: 'legs', count: 4 }];
  return { g1, g2, wood, pA, pB, pC, d1, d2 };
}

const cleanRows = (html) => html;

test('S482 (1): „Zamówienie do hurtowni” HTML — jeden nagłówek i trzy sekcje: płyty z Nr/Kodem/okleiną/usłojeniem, okucia z SKU, lista zakupów', () => {
  const { wood, pA, pB } = buildProject();
  const html = supplierOrder.supplierOrderHTML(null, { date: '2026-12-28' });
  assert.equal(supplierOrder.orderHTML, supplierOrder.supplierOrderHTML, 'alias orderHTML');
  assert.ok(html.startsWith('<!doctype html>'), 'HTML do druku (pełny dokument)');
  // JEDEN nagłówek: nr zamówienia + data + projekt
  const num = supplierOrder.supplierOrderNumber('Projekt S482', '2026-12-28');
  assert.equal(num, 'ZAM-20261228-Projekt-S482', 'numer = projekt + data');
  assert.equal(supplierOrder.orderNumber('Projekt S482', '2026-12-28'), num, 'alias orderNumber');
  assert.equal((html.match(/<h1>/g) || []).length, 1, 'jeden nagłówek H1');
  assert.ok(html.includes('data-order-number="' + num + '"'), 'nagłówek: nr zamówienia');
  assert.equal((html.match(/data-order-number=/g) || []).length, 1, 'nr zamówienia w jednym nagłówku (data-order-number)');
  assert.ok((html.match(new RegExp(num, 'g')) || []).length <= 2, 'nr zamówienia tylko w nagłówku (bez powtórek w sekcjach)');
  assert.ok(html.includes('28.12.2026'), 'nagłówek: data');
  assert.ok(html.includes('Projekt S482'), 'nagłówek: projekt');
  assert.ok(html.includes(i18n.t('supplier.title')) && html.includes(i18n.t('supplier.number')) && html.includes(i18n.t('supplier.date')) && html.includes(i18n.t('supplier.project')), 'etykiety nagłówka');
  // Sekcje
  assert.ok(html.includes(i18n.t('supplier.boards')), 'sekcja Płyty');
  assert.ok(html.includes(i18n.t('supplier.fittings')), 'sekcja Okucia');
  assert.ok(html.includes(i18n.t('supplier.shopping')), 'sekcja Lista zakupów');
  // PŁYTY: Nr/Kod (panel-ids), wymiary, materiał, usłojenie, okleina kolor+szerokość taśmy
  const raw = bom.computeBOM(null).rows.filter((r) => Number(r.w) > 0 && Number(r.h) > 0 && r.part !== 'agd' && r.part !== 'install');
  for (const r of raw) {
    assert.ok(html.includes(r.code), 'płyta ' + r.nr + ': Kod w zamówieniu (' + r.code + ')');
    assert.ok(html.includes(r.nr), 'płyta ' + r.nr + ': Nr w zamówieniu');
    assert.equal(r.code, panelCode({ nr: r.nr, w: r.w, h: r.h, t: r.t }, { project: 'Projekt S482' }), 'Kod spójny z panel-ids: ' + r.nr);
  }
  const rowA = raw.find((r) => r.elId === pA.id);
  const rowB = raw.find((r) => r.elId === pB.id);
  assert.ok(rowA && rowB, 'wiersze paneli w BOM');
  assert.ok(html.includes(rowA.edgeColor + ' ' + rowA.edgeWidth + ' mm'), 'okleina: kolor + szerokość taśmy (' + rowA.edgeColor + ' ' + rowA.edgeWidth + ' mm)');
  assert.equal(rowA.edgeColor, 'Dąb Sonoma'); assert.equal(rowA.edgeWidth, 22);
  assert.notEqual(rowA.grain, '—', 'materiał z usłojeniem → etykieta usłojenia');
  assert.ok(html.includes(rowA.grain), 'usłojenie na zamówieniu: ' + rowA.grain);
  assert.ok(html.includes(String(rowA.w)) && html.includes(String(rowA.h)) && html.includes(String(rowA.t)), 'wymiary płyty');
  // zgrupowane identyczne Boki: ×2 + oba Nr/Kody
  assert.ok(html.includes('×2'), 'grupa ×2 na zamówieniu');
  assert.ok(html.includes(rowA.nr) && html.includes(rowB.nr), 'oba Nr grupy');
  assert.ok(html.includes(rowA.code) && html.includes(rowB.code), 'oba Kody grupy');
  // OKUCIA: SKU + ilości (z listy zakupów/BOM)
  const sh = shopping.computeShopping(null);
  const fitGroup = sh.groups.find((g) => g.id === 'fittings');
  assert.ok(fitGroup && fitGroup.items.length > 0, 'okucia w liście zakupów');
  fitGroup.items.forEach((it) => {
    assert.ok(html.includes(it.name), 'okucie: nazwa ' + it.name);
    assert.ok(html.includes(it.sku), 'okucie: SKU ' + it.sku);
  });
  assert.ok(fitGroup.items.some((it) => /blum/i.test(String(it.sku)) || /zawias/i.test(it.name)), 'zawiasy w okuciach z SKU');
  assert.ok(fitGroup.items.some((it) => /uchwyt|handle/i.test(it.name)), 'uchwyty w okuciach');
  // LISTA ZAKUPÓW: wszystkie grupy + sumy netto/VAT/brutto
  sh.groups.forEach((g) => {
    assert.ok(html.includes(g.label), 'lista zakupów: grupa ' + g.label);
    g.items.forEach((it) => { assert.ok(html.includes(it.name), 'lista zakupów: pozycja ' + it.name); });
  });
  assert.ok(html.includes(i18n.t('supplier.total.net')) && html.includes(i18n.t('supplier.total.vat')) && html.includes(i18n.t('supplier.total.gross')), 'podsumowanie listy zakupów');
  const totalsHtml = [sh.totals.net, sh.totals.vat, sh.totals.gross].map((n) => (Math.round(n * 100) / 100).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' zł');
  totalsHtml.forEach((x) => assert.ok(html.includes(x), 'kwota w HTML: ' + x));
  // spójność z etykietami i rozkrojem
  const labels = production.panelLabels();
  const cp = cut.collectPanels(null);
  for (const r of raw.filter((x) => ['panel', 'door', 'drawer'].indexOf(x.elType) >= 0)) {
    const lab = labels.find((l) => l.nr === r.nr);
    assert.ok(lab && lab.code === r.code, 'etykieta spójna z zamówieniem: ' + r.nr);
    const c = cp.find((x) => x.nr === r.nr);
    assert.ok(c && c.code === r.code, 'rozkrój spójny z zamówieniem: ' + r.nr);
  }
});

test('S482 (2): „Zamówienie do hurtowni” CSV — jeden nagłówek + sekcje Płyty/Okucia/Lista zakupów z tymi samymi ID i SKU', () => {
  buildProject();
  const csv = supplierOrder.supplierOrderCSV(null, { date: '2026-12-28' });
  assert.equal(supplierOrder.orderCSV, supplierOrder.supplierOrderCSV, 'alias orderCSV');
  const lines = csv.split('\n');
  const num = supplierOrder.supplierOrderNumber('Projekt S482', '2026-12-28');
  // JEDEN nagłówek (pierwsza linia): nazwa dokumentu, nr, data, projekt
  assert.ok(lines[0].includes(num) && lines[0].includes('28.12.2026') && lines[0].includes('Projekt S482'), 'nagłówek CSV: ' + lines[0]);
  assert.equal(csv.split(num).length - 1, 1, 'nr zamówienia tylko raz w nagłówku CSV');
  // Nagłówki sekcji
  const idxBoards = lines.findIndex((l) => l.startsWith('Nr;Kod;Nazwa;Mebel;'));
  assert.ok(idxBoards > 0, 'sekcja Płyty w CSV');
  const hdrB = lines[idxBoards].split(';');
  for (const col of ['Nr', 'Kod', 'Nazwa', 'Szerokosc', 'Wysokosc', 'Grubosc', 'Material', 'Uslojenie', 'Okleina_kolor', 'Okleina_szerokosc_mm', 'Ilosc', 'ElIds', 'Kody']) {
    assert.ok(hdrB.includes(col), 'CSV Płyty: kolumna ' + col);
  }
  const raw = bom.computeBOM(null).rows.filter((r) => Number(r.w) > 0 && Number(r.h) > 0 && r.part !== 'agd' && r.part !== 'install');
  // każda płyta: wiersz w CSV z Nr, Kodem, wymiarem, kolorem i szerokością taśmy, usłojeniem
  const boardLines = lines.slice(idxBoards + 1, lines.findIndex((l, i) => i > idxBoards && l === ''));
  assert.equal(boardLines.length > 0, true, 'wiersze płyt w CSV');
  boardLines.forEach((l) => assert.equal(l.split(';').length, hdrB.length, 'CSV Płyty: spójna liczba kolumn: ' + l.slice(0, 60)));
  for (const r of raw) {
    assert.ok(csv.includes(r.code), 'CSV: Kod płyty ' + r.code);
  }
  const rowA = raw.find((r) => /Bok/.test(r.name));
  const grpLine = boardLines.find((l) => l.split(';')[hdrB.indexOf('ElIds')].split(', ').length === 2 && l.split(';')[hdrB.indexOf('Nazwa')] === 'Bok');
  assert.ok(grpLine, 'CSV: grupa ×2 (Bok)');
  const cols = grpLine.split(';');
  assert.equal(cols[hdrB.indexOf('Ilosc')], '2', 'CSV: ilość 2');
  assert.ok(cols.includes('Dąb Sonoma'), 'CSV: kolor taśmy');
  assert.ok(cols.includes('22'), 'CSV: szerokość taśmy 22 mm');
  const grainCol = cols[hdrB.indexOf('Uslojenie')];
  assert.equal(grainCol, rowA.grain, 'CSV: usłojenie');
  assert.ok(cols[hdrB.indexOf('Kody')].includes(rowA.code), 'CSV: Kody grupy');
  const elIdsCol = cols[hdrB.indexOf('ElIds')];
  assert.ok(elIdsCol.includes(',') && elIdsCol.split(', ').length === 2, 'CSV: ElIds obu formatek grupy: ' + elIdsCol);
  // OKUCIA: SKU + ilości
  const idxFit = lines.findIndex((l) => l.startsWith('Okucia;Nazwa;SKU;'));
  assert.ok(idxFit > 0, 'sekcja Okucia w CSV');
  const hdrF = lines[idxFit].split(';');
  assert.deepEqual(hdrF.slice(0, 4), ['Okucia', 'Nazwa', 'SKU', 'Ilosc'], 'CSV Okucia: nagłówek');
  const sh = shopping.computeShopping(null);
  const fitItems = sh.groups.find((g) => g.id === 'fittings').items;
  const fitLines = lines.slice(idxFit + 1, lines.findIndex((l, i) => i > idxFit && l === ''));
  assert.equal(fitLines.length, fitItems.length, 'CSV Okucia: liczba pozycji = okucia z listy zakupów');
  fitItems.forEach((it) => {
    const ln = fitLines.find((l) => l.includes(it.sku));
    assert.ok(ln, 'CSV Okucia: SKU ' + it.sku);
    const c = ln.split(';');
    assert.equal(c[2], it.sku, 'CSV Okucia: kolumna SKU');
    assert.equal(c[3], String(Math.round(it.qty * 100) / 100).replace('.', ','), 'CSV Okucia: ilość dla ' + it.sku);
  });
  // LISTA ZAKUPÓW: grupy + pozycje z SKU + sumy
  const idxShop = lines.findIndex((l) => l === i18n.t('supplier.shopping'));
  assert.ok(idxShop > 0, 'sekcja Lista zakupów w CSV');
  assert.ok(lines[idxShop + 1].startsWith('Grupa;Pozycja;SKU;Ilosc;'), 'CSV Lista zakupów: nagłówek');
  assert.ok(csv.includes('Netto;') && csv.includes('VAT ') && csv.includes('Brutto;'), 'CSV: sumy netto/VAT/brutto');
  assert.ok(csv.includes(String(Math.round(sh.totals.gross * 100) / 100).replace('.', ',')), 'CSV: kwota brutto');
  sh.groups.forEach((g) => {
    assert.ok(csv.includes(g.label), 'CSV lista zakupów: grupa ' + g.label);
    g.items.forEach((it) => {
      if (it.sku) assert.ok(csv.includes(it.sku), 'CSV lista zakupów: SKU ' + it.sku);
    });
  });
});

test('S482 (3): numer/data/projekt opcjonalne, EN, i18n, UI i brak usuwania istniejących eksportów', () => {
  buildProject();
  // własny numer/data/projekt
  const custom = supplierOrder.supplierOrderHTML(null, { number: 'ZAM/2027/01/17', date: '2027-01-17', project: 'Kuchnia Kowalscy' });
  assert.ok(custom.includes('ZAM/2027/01/17') && custom.includes('17.01.2027') && custom.includes('Kuchnia Kowalscy'), 'własny nagłówek');
  // domyślny numer/data (dzisiaj) gdy brak opcji
  const def = supplierOrder.supplierHeader(null, {});
  assert.ok(/^ZAM-\d{8}-Projekt-S482$/.test(def.number), 'domyślny numer: ' + def.number);
  assert.ok(def.date && def.project === 'Projekt S482');
  // EN
  i18n.setLang('en');
  const en = supplierOrder.supplierOrderHTML(null, { date: '2026-12-28' });
  assert.ok(en.includes('Supplier order') && en.includes('Order no.') && en.includes('Panels') && en.includes('Fittings') && en.includes('Shopping list'), 'EN: sekcje zamówienia');
  assert.ok(en.includes('Edging (colour + tape width)'), 'EN: okleina');
  i18n.setLang('pl');
  // i18n PL/EN nowych kluczy + parytet
  const keys = ['supplier.title', 'supplier.number', 'supplier.date', 'supplier.project', 'supplier.boards', 'supplier.fittings', 'supplier.shopping', 'supplier.btn', 'supplier.csv', 'supplier.foot', 'supplier.col.nr', 'supplier.col.code', 'supplier.col.name', 'supplier.col.dims', 'supplier.col.material', 'supplier.col.grain', 'supplier.col.edging', 'supplier.col.qty', 'supplier.col.sku', 'supplier.col.unit', 'supplier.col.unitPrice', 'supplier.col.total', 'supplier.total.net', 'supplier.total.vat', 'supplier.total.gross'];
  i18n.setLang('pl'); const pl = keys.map((k) => i18n.t(k));
  i18n.setLang('en'); const enT = keys.map((k) => i18n.t(k));
  keys.forEach((k, idx) => {
    assert.notEqual(pl[idx], k, 'PL: ' + k);
    assert.notEqual(enT[idx], k, 'EN: ' + k);
    if (k !== 'supplier.col.sku' && k !== 'supplier.total.vat') assert.notEqual(pl[idx], enT[idx], 'PL/EN różne: ' + k);
  });
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
  i18n.setLang('pl');
  // UI: przyciski w panelu BOM; app.js podłącza eksport
  const html = read('public/index.html');
  assert.ok(html.includes('id="btn-supplier-order"') && html.includes('data-i18n="supplier.btn"'), 'index.html: przycisk Zamówienie');
  assert.ok(html.includes('id="btn-supplier-csv"') && html.includes('data-i18n="supplier.csv"'), 'index.html: przycisk CSV zamówienia');
  const app = readAppSrc();
  assert.ok(app.includes("lazyLoad('./js/supplier-order.js')"), 'app.js: lazy import modułu zamówienia (S543)');
  assert.ok(app.includes('supplierOrder.supplierOrderHTML(') && app.includes('supplierOrder.supplierOrderCSV('), 'app.js: handlery HTML/CSV');
  assert.ok(app.includes("zamowienie.html") && app.includes("zamowienie.csv"), 'app.js: nazwy plików eksportu');
  // istniejące eksporty zostają (BOM, rozkrój, etykiety, lista zakupów, oferta, raport, paczka)
  for (const id of ['bom-csv', 'bom-offer', 'btn-cut', 'btn-production', 'btn-shop', 'btn-shop-bom', 'shop-csv', 'shop-print', 'shop-print', 'quote-csv', 'quote-print']) {
    assert.ok(html.includes('id="' + id + '"'), 'istniejący eksport zachowany: #' + id);
  }
  assert.ok(app.includes('shopping.shopCSV(') && app.includes('bom.bomCSV(') && app.includes('bom.offerHTML(') && app.includes('quote.quoteCSV('), 'app.js: stare eksporty nadal podpięte');
});
