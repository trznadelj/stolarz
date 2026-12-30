// S217: „Karta do marketu" — lista zakupów do wydruku A4 bez cen: usłojenie i okleina krawędzi płyt.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as pricing from '../../public/js/pricing.js';
import * as i18n from '../../public/js/i18n.js';
import * as marketCard from '../../public/js/market-card.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();
const CSS = read('public/style.css');

function setup() {
  store.setState(store.emptyState('Kuchnia testowa'));
  store.state.elements = [
    store.newPanel({ name: 'Bok', width: 600, height: 720, thickness: 18, materialId: 'm-white18' }),
    store.newPanel({ name: 'Bok 2', width: 600, height: 720, thickness: 18, materialId: 'm-white18' }),
    store.newDoor({ name: 'Front', width: 400, height: 700, thickness: 18, materialId: 'm-sonoma18', hingeCount: 2, hingeModel: 'blum-clip', edgeBanding: { top: true, bottom: true, left: true, right: true } }),
    // S217: ten sam wymiar/materiał, inny kierunek usłojenia → osobne wiersze.
    store.newPanel({ name: 'Półka pozioma', width: 500, height: 800, thickness: 18, materialId: 'm-sonoma18', grain: 0, edgeBanding: { top: true, bottom: false, left: false, right: false } }),
    store.newPanel({ name: 'Półka pionowa', width: 500, height: 800, thickness: 18, materialId: 'm-sonoma18', grain: 90, edgeBanding: { top: true, bottom: false, left: false, right: false } }),
    // S217: ta sama formatka, ale inna okleina → osobny wiersz.
    store.newPanel({ name: 'Półka bez okleiny', width: 500, height: 800, thickness: 18, materialId: 'm-sonoma18', grain: 0, edgeBanding: { top: false, bottom: false, left: false, right: false } })
  ];
  pricing.resetPriceOverrides();
  document.documentElement.lang = 'pl';
  i18n.setLang('pl');
}

test('S217: i18n PL/EN — klucze karty, nowe kolumny i parytet', () => {
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  const keys = ['shop.market', 'shop.market.title', 'shop.market.hint', 'shop.market.head', 'shop.market.date', 'shop.market.project', 'shop.market.room',
    'shop.market.col.item', 'shop.market.col.type', 'shop.market.col.dims', 'shop.market.col.qty', 'shop.market.col.sku',
    'shop.market.col.grain', 'shop.market.col.edges', 'shop.market.grainV', 'shop.market.grainH', 'shop.market.edgesNone',
    'shop.market.legendTitle', 'shop.market.legend', 'shop.market.edge.top', 'shop.market.edge.bottom', 'shop.market.edge.left', 'shop.market.edge.right',
    'shop.market.sec.boards', 'shop.market.sec.fittings', 'shop.market.sec.acc', 'shop.market.sec.other', 'shop.market.panel', 'shop.market.foot', 'shop.market.empty'];
  for (const k of keys) {
    i18n.setLang('pl'); const pl = i18n.t(k);
    i18n.setLang('en'); const en = i18n.t(k);
    assert.ok(pl && pl !== k, k + ' PL');
    assert.ok(en && en !== k, k + ' EN');
  }
  i18n.setLang('pl');
  assert.equal(i18n.t('shop.market.sec.boards'), 'Płyty (do cięcia)');
  assert.equal(i18n.t('shop.market.col.grain'), 'Usłojenie');
  assert.equal(i18n.t('shop.market.col.edges'), 'Okleina krawędzi');
  assert.equal(i18n.t('shop.market.legend'), 'G = góra, D = dół, L = lewo, P = prawo');
  assert.match(i18n.t('shop.market.foot'), /Ceny pominięte/);
  assert.match(i18n.t('shop.market'), /Karta do marketu/);
  // S217: klucze cenowe usunięte.
  for (const k of ['shop.market.col.price', 'shop.market.col.sum', 'shop.market.net', 'shop.market.vat', 'shop.market.total']) {
    assert.equal(i18n.t(k), k, k + ' nie powinien istnieć');
  }
  i18n.setLang('en');
  assert.equal(i18n.t('shop.market.sec.boards'), 'Boards (to cut)');
  assert.equal(i18n.t('shop.market.col.grain'), 'Grain');
  assert.equal(i18n.t('shop.market.legend'), 'T = top, B = bottom, L = left, R = right');
  assert.match(i18n.t('shop.market.foot'), /Prices omitted/);
  i18n.setLang('pl');
});

test('S217: dane karty — formatki z usłojeniem i okleiną, bez cen i sum', () => {
  setup();
  const d = marketCard.computeMarketCard(null, { date: '2026-12-24', room: 'Kuchnia 3000×4000' });
  assert.equal(d.title, 'Stolarz — lista zakupów do marketu');
  assert.equal(d.date, '2026-12-24');
  assert.equal(d.project, 'Kuchnia testowa');
  assert.equal(d.room, 'Kuchnia 3000×4000');
  assert.equal(d.totals, undefined, 'brak sum cenowych');
  assert.deepEqual(d.sections.map((s) => s.id), ['boards', 'fittings', 'acc', 'other'], 'kolejność sekcji');
  const boards = d.sections.find((s) => s.id === 'boards');
  assert.equal(boards.table, 'boards');
  assert.ok(d.sections.filter((s) => s.id !== 'boards').every((s) => s.table === 'items'));

  const white = boards.rows.find((r) => r.dims === '600×720');
  assert.ok(white, 'wiersz formatki 600×720');
  assert.equal(white.type, '18 mm · Biała', 'typ: grubość + materiał');
  assert.equal(white.qty, 2, 'dwie identyczne formatki scalone w jeden wiersz');
  assert.equal(white.grain, '—', 'płyta bez usłojenia (jednolita)');
  assert.equal(white.edges, 'G, D', 'domyślne oklejenie panelu: góra, dół');
  assert.equal(white.edgeColor, 'Biała');
  assert.equal(white.edgesText, 'G, D · Biała');
  assert.equal(white.unitPrice, undefined, 'brak ceny jedn.');
  assert.equal(white.total, undefined, 'brak sumy');

  const door = boards.rows.find((r) => r.dims === '400×700');
  assert.ok(door && /Light Vintage Oak/.test(door.type), 'drzwi jako formatka z materiałem');
  assert.equal(door.grain, 'poziom', 'drzwi: usłojenie poziomo (grain 0)');
  assert.equal(door.edges, 'G, D, L, P', 'drzwi oklejone na 4 krawędzie');
  assert.equal(door.edgesText, 'G, D, L, P · Light Vintage Oak');

  const shelves = boards.rows.filter((r) => r.dims === '500×800');
  assert.equal(shelves.length, 3, 'agregacja rozróżnia usłojenie i okleinę');
  assert.equal(shelves.filter((r) => r.grain === 'pion').length, 1, 'jedna półka z usłojeniem pionowym');
  assert.equal(shelves.filter((r) => r.grain === 'poziom').length, 2, 'dwie półki z usłojeniem poziomym (różna okleina)');
  const vert = shelves.find((r) => r.grain === 'pion');
  assert.equal(vert.edgesText, 'G · Light Vintage Oak', 'oklejona tylko górna krawędź');
  const plainShelf = shelves.find((r) => r.edgesText === 'brak');
  assert.ok(plainShelf, 'wiersz bez okleiny');
  assert.equal(plainShelf.edgeColor, '', 'brak koloru okleiny, gdy nie oklejono');
  assert.ok(shelves.every((r) => r.qty === 1), 'bez sklejenia różnych wariantów');
  assert.ok(boards.rows.every((r) => /^\d+×\d+$/.test(r.dims)), 'wymiary formatek w formacie W×H');

  const fit = d.sections.find((s) => s.id === 'fittings');
  assert.ok(fit.rows.some((r) => /Zawias/.test(r.name)), 'zawiasy w Okuciach');
  assert.ok(fit.rows.every((r) => r.unitPrice === undefined && r.total === undefined), 'okucia bez cen');
  const acc = d.sections.find((s) => s.id === 'acc');
  assert.ok(acc.rows.length > 0, 'akcesoria/AGD mają pozycje');
  const other = d.sections.find((s) => s.id === 'other');
  assert.ok(other.rows.some((r) => /Okleina/.test(r.name)), 'okleina w Inne');
  assert.match(d.legend, /G = góra/);
});

test('S217: HTML karty — kolumny usłojenia i okleiny, checkboxy, bez cen', () => {
  setup();
  const d = marketCard.computeMarketCard(null, { date: '2026-12-24' });
  const totalRows = d.sections.reduce((a, s) => a + s.rows.length, 0);
  const html = marketCard.marketCardBodyHTML(null, { date: '2026-12-24' });
  assert.match(html, /class="sheet market-card"/);
  assert.ok(html.includes('Stolarz — lista zakupów do marketu'));
  assert.ok(html.includes('2026-12-24'), 'data w nagłówku');
  assert.ok(html.includes('Kuchnia testowa'), 'nazwa projektu');
  for (const lab of ['Płyty (do cięcia)', 'Okucia', 'Akcesoria / AGD', 'Inne']) assert.ok(html.includes(lab), 'sekcja ' + lab);
  assert.ok(html.includes('<td class="mc-c-dims">600×720</td>'), 'wymiar formatki');
  assert.ok(html.includes('18 mm · Biała'), 'grubość i materiał płyty');
  const chk = (html.match(/type="checkbox"/g) || []).length;
  assert.equal(chk, totalRows, 'checkbox na każdą pozycję');
  assert.equal((html.match(/class="mc-row"/g) || []).length, totalRows, 'wiersze tabeli');
  assert.equal((html.match(/class="mc-box" aria-hidden="true">☐</g) || []).length, totalRows + d.sections.length, 'widoczne ☐ w wierszach i nagłówkach');
  // S217: nowe kolumny płyt.
  for (const lab of ['Pozycja', 'Typ / grubość', 'Wymiary (mm)', 'Ilość', 'Usłojenie', 'Okleina krawędzi']) assert.ok(html.includes('>' + lab + '</th>'), 'kolumna ' + lab);
  for (const lab of ['Typ / SKU']) assert.ok(html.includes('>' + lab + '</th>'), 'kolumna ' + lab);
  assert.ok(html.includes('Legenda okleiny') && html.includes('G = góra, D = dół, L = lewo, P = prawo'), 'legenda skrótów okleiny');
  assert.ok(html.includes('<td class="mc-c-grain">pion</td>'), 'kierunek usłojenia w wierszu');
  assert.ok(html.includes('<td class="mc-c-edges">G, D, L, P · Light Vintage Oak</td>'), 'okleina krawędzi w wierszu');
  assert.ok(html.includes('<td class="mc-c-grain">poziom</td>'), 'usłojenie poziomo');
  assert.ok(html.includes('Ceny pominięte — sprawdź w sklepie / na liście zakupów w aplikacji.'), 'stopka o cenach');
  // S217: żadnych cen ani sumowań.
  for (const bad of ['Cena jedn.', 'Suma', 'Netto', 'VAT', 'RAZEM', 'zł', 'szacunkowo', 'szacunek', 'mc-totals', 'mc-grand']) {
    assert.ok(!html.includes(bad), 'brak: ' + bad);
  }
  assert.ok(!/<b>Płyty \(do cięcia\)<\/b>/.test(html), 'sekcje oddzielone nagłówkami h2, nie kolumną');
});

test('S217: dokument do druku — A4, @media print, ukrycie UI, przycisk Drukuj / PDF', () => {
  setup();
  const html = marketCard.marketCardHTML(null, { date: '2026-12-24' });
  assert.ok(html.startsWith('<!doctype html><html lang="pl">'), 'pełny dokument HTML');
  assert.ok(html.includes('<meta charset="utf-8">'));
  assert.ok(html.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'), 'meta viewport (telefon)');
  assert.ok(html.includes('@page{size:A4;margin:10mm}'), 'A4');
  assert.ok(html.includes('@media print'), 'reguły druku');
  assert.ok(html.includes('.no-print{display:none!important}'), 'ukrycie toolbaru na wydruku');
  assert.ok(html.includes('onclick="window.print()"'), 'przycisk druku');
  assert.ok(html.includes('🖨 Drukuj / PDF'), 'etykieta przycisku');
  assert.ok(html.includes('font-size:11pt'), 'czytelna czcionka 11 pt');
  assert.ok(html.includes('page-break-inside:avoid') && html.includes('break-inside:avoid'), 'wiersze nie pękają między stronami');
  assert.ok(html.includes('h2{') && html.includes('break-after:avoid'), 'nagłówek sekcji nie zostaje sam');
  assert.ok(!/background:#(?:000|111|1b1c21|24262c)/.test(html), 'bez ciemnych teł');
  assert.ok(html.includes('background:#fff'), 'białe tło');
  const css = marketCard.marketCardCSS();
  assert.ok(css.includes('@media print') && css.includes('.market-card'), 'CSS karty eksportowane');
  assert.ok(css.includes('.mc-c-grain') && css.includes('.mc-c-edges'), 'CSS kolumn usłojenia/okleiny');
  assert.ok(!css.includes('.mc-totals') && !css.includes('.mc-total-table'), 'CSS bez tabeli sum');
});

test('S217: pusta lista — czytelny komunikat, zero checkboxów', () => {
  store.setState(store.emptyState('Pusty'));
  store.state.elements = [];
  pricing.resetPriceOverrides();
  i18n.setLang('pl');
  const d = marketCard.computeMarketCard(null, { date: '2026-12-24' });
  assert.equal(d.sections.length, 0);
  const html = marketCard.marketCardHTML(null, { date: '2026-12-24' });
  assert.ok(html.includes('Brak pozycji do kupienia.'));
  assert.equal((html.match(/type="checkbox"/g) || []).length, 0);
  assert.ok(!html.includes('Legenda okleiny'));
});

test('S217: EN — angielskie nagłówki, legenda i stopka', () => {
  setup();
  i18n.setLang('en');
  const html = marketCard.marketCardHTML(null, { date: '2026-12-24' });
  assert.ok(html.includes('Stolarz — market shopping list'));
  assert.ok(html.includes('Boards (to cut)') && html.includes('Fittings') && html.includes('Accessories / appliances') && html.includes('Other'));
  assert.ok(html.includes('<html lang="en">'));
  assert.ok(html.includes('>Grain</th>') && html.includes('>Edge banding</th>'), 'kolumny EN');
  assert.ok(html.includes('T = top, B = bottom, L = left, R = right'), 'legenda EN');
  assert.ok(html.includes('T, B, L, R · Light Vintage Oak'), 'kody krawędzi EN');
  assert.ok(html.includes('vertical') && html.includes('horizontal'), 'usłojenie EN');
  assert.ok(html.includes('Prices omitted — check in the store / in the app shopping list.'), 'stopka EN');
  assert.ok(!html.includes('TOTAL') && !html.includes('Net'), 'brak cen EN');
  i18n.setLang('pl');
});

test('S217: przycisk w oknie Listy zakupów + podgląd i druk w appce', () => {
  const shopStart = HTML.indexOf('id="overlay-shop"');
  const shopEnd = HTML.indexOf('id="overlay-order"');
  const shop = HTML.slice(shopStart, shopEnd);
  assert.ok(shop.includes('id="shop-market"'), 'przycisk w overlay-shop');
  assert.ok(shop.includes('data-i18n="shop.market"'), 'i18n przycisku');
  assert.ok(shop.indexOf('id="shop-print"') < shop.indexOf('id="shop-market"'), 'obok Drukuj / PDF');
  assert.ok(HTML.includes('id="overlay-market"'), 'okno podglądu karty');
  const ov = HTML.slice(HTML.indexOf('id="overlay-market"'), HTML.indexOf('id="overlay-order"'));
  assert.ok(ov.includes('data-i18n="shop.market.title"'));
  assert.ok(ov.includes('id="market-print"') && ov.includes('id="market-content"'), 'przycisk drukuj i podgląd');
  assert.ok(ov.includes('class="dialog-body market-body"') && ov.includes('no-print'), 'toolbar ukrywany na wydruku');

  assert.ok(APP.includes("lazyLoad('./js/market-card.js')"), 'lazy import modułu (S543)');
  assert.match(APP, /\$\('shop-market'\)\) \$\('shop-market'\)\.onclick = openMarketCard/, 'podpięcie przycisku');
  assert.match(APP, /marketCard\.marketCardBodyHTML\(/, 'podgląd w oknie');
  assert.match(APP, /marketCard\.marketCardHTML\(/, 'dokument do druku');
  assert.match(APP, /\$\('market-print'\)\) \$\('market-print'\)\.onclick/, 'przycisk Drukuj / PDF');
  assert.match(APP, /window\.open\('', '_blank'\)/, 'nowe okno z dokumentem');
  assert.match(APP, /contentWindow\.print\(\)/, 'fallback druku z ramki (telefon / popup blocked)');
  assert.match(APP, /ensureMarketCardStyle\(document\)/, 'styl karty w podglądzie');

  assert.match(CSS, /#overlay-market, #overlay-market \* \{ visibility: visible; \}/, 'wydruk overlayu');
  assert.match(CSS, /#overlay-market \.dialog-head, #overlay-market \.market-actions \{ display: none; \}/, 'ukrycie toolbaru na wydruku');
  assert.match(CSS, /#market-content \{[^}]*overflow-x: auto/, 'przewijanie podglądu na telefonie');
});
