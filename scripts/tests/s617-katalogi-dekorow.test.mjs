// S617: katalog dekorów (Kronospan 10 + Egger 15) w aplikacji — kody/nazwy/HEX/cena/grupa, UI producent+kod, szukanie po kodzie, wycena.
// Pfleiderer: brak danych (nie dodano). Ceny z katalogu są danymi nowych materiałów; bazowe ceny 120 materiałów bez zmian.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as pricing from '../../public/js/pricing.js';
import * as quote from '../../public/js/quote.js';
import * as i18n from '../../public/js/i18n.js';
import * as cut from '../../public/js/import-cutlist.js';
import { DECOR_CATALOG, CATALOG_MATERIALS, CATALOG_OVERRIDES, KRONO_ID_BY_CODE, materialTag, materialLabel, materialSearchText, matchMaterialQuery, filterMaterialsByQuery, normalizeDecorSearch } from '../../public/js/decor-catalog.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const PICKER = read('public/js/material-picker.js');
const PROPS = read('public/js/props.js');
const UI = read('public/js/ui.js');
const CSS = read('public/style.css');
const S617 = CSS.slice(CSS.lastIndexOf('/* === S617:'));

i18n.setLang('pl');

test('S617 (1): katalog — 25 dekorów (10 Kronospan + 15 Egger, bez Pfleiderera), kody/HEX/ceny/grupy wg JSON', () => {
  assert.equal(DECOR_CATALOG.length, 37, '37 pozycji katalogu (S664: +12 Pfleiderer)');
  const kr = DECOR_CATALOG.filter((d) => d.producer === 'Kronospan');
  const eg = DECOR_CATALOG.filter((d) => d.producer === 'Egger');
  assert.equal(kr.length, 10, '10 Kronospan');
  assert.equal(eg.length, 15, '15 Egger');
  assert.equal(DECOR_CATALOG.filter((d) => d.producer === 'Pfleiderer').length, 12, 'S664: 12 Pfleiderer');
  const codes = DECOR_CATALOG.map((d) => d.producer + '|' + d.code);
  assert.equal(new Set(codes).size, codes.length, 'kody unikalne');
  for (const d of DECOR_CATALOG) {
    assert.ok(d.code && d.name && d.hex && /^#[0-9A-Fa-f]{6}$/.test(d.hex), 'kod/nazwa/HEX: ' + d.code);
    assert.ok(d.price_m2 > 0, 'cena > 0: ' + d.code);
    assert.equal(d.thickness_mm, 18, 'grubość 18: ' + d.code);
    assert.equal(d.format, '2800x2070', 'format: ' + d.code);
    assert.ok((d.producer === 'Pfleiderer' ? ['n/d'] : ['E', 'S', 'P', 'Premium']).includes(d.price_group), 'grupa cenowa: ' + d.code);
    assert.ok((d.producer === 'Pfleiderer' ? ['brak — szacunek'] : ['app_estimate', 'retail_centrum_meble']).includes(d.price_source), 'źródło ceny: ' + d.code);
  }
  const by = (p, c) => DECOR_CATALOG.find((d) => d.producer === p && d.code === c);
  assert.equal(by('Kronospan', '3025').name, 'Light Vintage Oak'); assert.equal(by('Kronospan', '3025').price_m2, 43);
  assert.equal(by('Kronospan', '1715').name, 'Birch');
  assert.equal(by('Kronospan', 'U5981').name, 'Kaszmir (BS)'); assert.equal(by('Kronospan', 'U5981').price_m2, 35.48);
  assert.equal(by('Kronospan', 'WU8685').name, 'Biel Alpejska (SMK)'); assert.equal(by('Kronospan', 'WU8685').price_m2, 39.95);
  assert.equal(by('Egger', 'W960').price_m2, 39.24); assert.equal(by('Egger', 'U702').price_m2, 61.66);
  assert.equal(by('Egger', 'U702').hex, '#D8CBB8'); assert.equal(by('Egger', 'U702').structure, 'ST9');
  assert.equal(by('Egger', 'H1714').price_m2, 97.45); assert.equal(by('Egger', 'H1714').price_group, 'Premium'); assert.equal(by('Egger', 'H1714').structure, 'ST19');
  assert.equal(by('Egger', 'H3730').price_m2, 84.24); assert.equal(by('Egger', 'H3730').structure, 'ST10');
});

test('S617 (2): materiały — 137 w DEFAULT_MATERIALS (10 Kronospan, 15 Egger), 6 nazw poprawionych, ceny bazowe bez zmian', () => {
  const mats = store.DEFAULT_MATERIALS;
  assert.equal(mats.length, 149, '120 bazowych + 29 z katalogu (S664: +12 Pfleiderer)');
  assert.equal(mats.filter((m) => m.producer === 'Kronospan').length, 10);
  assert.equal(mats.filter((m) => m.producer === 'Egger').length, 15);
  assert.equal(mats.filter((m) => m.producer === 'Pfleiderer').length, 12, 'S664: 12 Pfleiderer');
  assert.equal(CATALOG_MATERIALS.length, 29, '29 nowych materiałów (2 Kronospan + 15 Egger + 12 Pfleiderer)');
  assert.equal(CATALOG_OVERRIDES.length, 8, '8 istniejących dekorów Kronospan z kodem');
  // 6 poprawionych nazw wg raportu + zachowana stara nazwa (legacyName)
  const fix = { 'm-sonoma18': ['Light Vintage Oak', 'Dąb Sonoma'], 'm-oak-natural18': ['Fine Oak', 'Dąb Naturalny'], 'm-oak-rustic18': ['Oxide Vintage Oak', 'Dąb Rustykalny'], 'm-oak-sherwood18': ['Ferrara Oak', 'Dąb Sherwood'], 'm-buk18': ['Classic Beech', 'Buk Bawaria'], 'm-ash18': ['Birch', 'Jesion'] };
  for (const id of Object.keys(fix)) {
    const m = mats.find((x) => x.id === id);
    assert.ok(m, 'materiał ' + id);
    assert.equal(m.name, fix[id][0], id + ': nazwa wg katalogu');
    assert.equal(m.legacyName, fix[id][1], id + ': stara nazwa w legacyName');
    assert.equal(m.producer, 'Kronospan', id + ': producent');
    assert.equal(typeof m.code, 'string', id + ': kod');
  }
  assert.equal(mats.find((x) => x.id === 'm-walnut18').code, '0729');
  assert.equal(mats.find((x) => x.id === 'm-wenge18').code, '0854');
  // nowe pozycje: id, kod, HEX->color, cena=price_m2, grupa, format, source
  const u702 = mats.find((x) => x.id === 'm-egger-u702');
  assert.ok(u702, 'Egger U702 w liście');
  assert.deepEqual({ name: u702.name, code: u702.code, producer: u702.producer, color: u702.color, price: u702.price, price_m2: u702.price_m2, price_group: u702.price_group, format: u702.format, structure: u702.structure, catalog: u702.catalog }, { name: 'Kaszmir (ST9)', code: 'U702', producer: 'Egger', color: '#D8CBB8', price: 61.66, price_m2: 61.66, price_group: 'S', format: '2800x2070', structure: 'ST9', catalog: true });
  const h1714 = mats.find((x) => x.id === 'm-egger-h1714');
  assert.equal(h1714.price, 97.45); assert.equal(h1714.category, 'walnut'); assert.equal(h1714.kind, 'wood');
  const k1 = mats.find((x) => x.id === 'm-krono-u5981');
  assert.ok(k1 && k1.code === 'U5981' && k1.price === 35.48 && k1.producer === 'Kronospan');
  // ceny bazowych materiałów bez zmian
  for (const [id, price] of [['m-white18', 36], ['m-sage18', 40], ['m-brass18', 240], ['m-glass4', 90], ['m-mdf6', 14], ['m-walnut18', 47], ['m-wenge18', 48], ['m-sonoma18', 43]]) {
    assert.equal(mats.find((x) => x.id === id).price, price, 'cena bazowa bez zmian: ' + id);
  }
  // nowe ID z katalogu są w stanie pustego projektu
  resetStore(store);
  assert.equal(store.state.materials.filter((m) => m.catalog).length, 29, 'nowy projekt dostaje materiały katalogowe');
  assert.ok(store.materialDef('m-egger-w960'), 'materialDef(m-egger-w960)');
});

test('S617 (3): wyszukiwanie po kodzie/nazwie/producencie (U702, H1714, 3025, stara nazwa) + etykiety z kodem', () => {
  const mats = store.DEFAULT_MATERIALS;
  assert.deepEqual(filterMaterialsByQuery(mats, 'U702').map((m) => m.id), ['m-egger-u702']);
  assert.deepEqual(filterMaterialsByQuery(mats, 'u702').map((m) => m.id), ['m-egger-u702'], 'wielkość liter bez znaczenia');
  assert.deepEqual(filterMaterialsByQuery(mats, 'H1714').map((m) => m.id), ['m-egger-h1714']);
  assert.ok(filterMaterialsByQuery(mats, 'H1145').some((m) => m.id === 'm-egger-h1145'));
  assert.ok(filterMaterialsByQuery(mats, '3025').some((m) => m.id === 'm-sonoma18'), 'kod Kronospan 3025');
  assert.ok(filterMaterialsByQuery(mats, 'Kronospan 8431').some((m) => m.id === 'm-oak-natural18'), 'producent + kod');
  assert.deepEqual(filterMaterialsByQuery(mats, 'Dąb Sonoma').map((m) => m.id), ['m-sonoma18'], 'stara nazwa nadal znajduje');
  assert.equal(filterMaterialsByQuery(mats, 'egger').length, 15, 'producer: wszyscy Egger');
  assert.ok(filterMaterialsByQuery(mats, 'egger dab').every((m) => m.producer === 'Egger') && filterMaterialsByQuery(mats, 'egger dab').length >= 4, 'Egger + dąb (bez kronospan)');
  assert.deepEqual(filterMaterialsByQuery(mats, 'H1180').map((m) => m.id), [], 'H1180 spoza danych (15 Egger z JSON) — brak fałszywego trafienia');
  assert.equal(filterMaterialsByQuery(mats, '').length, mats.length, 'puste zapytanie = wszystkie');
  assert.equal(matchMaterialQuery(mats.find((m) => m.id === 'm-white18'), 'biala'), true, 'bez polskich znaków: biała');
  assert.equal(normalizeDecorSearch('Łazienka Dąb'), 'lazienka dab');
  assert.equal(materialTag(mats.find((m) => m.id === 'm-egger-u702')), 'Egger U702');
  assert.equal(materialTag(mats.find((m) => m.id === 'm-white18')), '', 'materiał spoza katalogu bez tagu');
  assert.equal(materialLabel(mats.find((m) => m.id === 'm-egger-u702')), 'Kaszmir (ST9) · Egger U702');
  assert.equal(materialLabel(mats.find((m) => m.id === 'm-krono-u5981')), 'Kaszmir (BS) · Kronospan U5981');
  assert.equal(materialLabel(mats.find((m) => m.id === 'm-white18')), 'Biała');
  assert.ok(materialSearchText(mats.find((m) => m.id === 'm-sonoma18')).includes('Dąb Sonoma'), 'tekst szukania zawiera legacyName');
  // import listy cięcia: kod / producent+kod / stara nazwa
  assert.equal(cut.matchMaterialName('U702', mats), 'm-egger-u702');
  assert.equal(cut.matchMaterialName('Egger U702', mats), 'm-egger-u702');
  assert.equal(cut.matchMaterialName('Dąb Sonoma', mats), 'm-sonoma18');
  assert.equal(cut.matchMaterialName('Dab Sonoma 18 mm', mats), 'm-sonoma18');
  assert.equal(cut.matchMaterialName('H1714', mats), 'm-egger-h1714');
});

test('S617 (4): materiał z katalogu liczy się w wycenie (boardPriceM2/sheetPrice/quote) — ceny bazowe bez zmian', () => {
  assert.equal(pricing.boardPriceM2(store.materialDef('m-egger-u702')), 61.66);
  assert.equal(pricing.sheetPrice(store.materialDef('m-egger-u702')), 357.38, 'arkusz 5,796 m² × 61,66');
  assert.equal(pricing.boardPriceM2(store.materialDef('m-egger-h1714')), 97.45);
  assert.equal(pricing.sheetPrice(store.materialDef('m-egger-h1714')), 564.82);
  assert.equal(pricing.boardPriceM2(store.materialDef('m-krono-u5981')), 35.48);
  assert.equal(pricing.boardPriceM2(store.materialDef('m-white18')), 36, 'cena bazowa bez zmian');
  resetStore(store);
  const p = store.newPanel({ name: 'Płyta', width: 1000, height: 500, thickness: 18, materialId: 'm-egger-u702', edgeBanding: { top: true, bottom: true, left: true, right: true } });
  store.state.elements = [p];
  const q = quote.computeQuote();
  const sec = (q.sections || []).find((s) => s.id === 'materials');
  assert.ok(sec, 'sekcja Materiały w wycenie');
  const item = sec.items.find((it) => /Kaszmir/.test(it.name));
  assert.ok(item, 'pozycja Kaszmir (ST9) w wycenie');
  assert.equal(item.unitPrice, 61.66, 'wycena bierze cenę z katalogu (price_m2)');
  assert.equal(item.amount, 30.83, '0,5 m² × 61,66 = 30,83 zł');
});

test('S617 (5): UI — producent+kod przy nazwie i szukajka po kodzie (picker, props, lista materiałów, kreatory); i18n/CSS', () => {
  assert.ok(PICKER.includes("import { materialTag, filterMaterialsByQuery } from './decor-catalog.js';"), 'picker importuje katalog');
  assert.ok(PICKER.includes('id="mp-search"'), 'pole szukajki w pickerze');
  assert.ok(PICKER.includes("searchEl.addEventListener('input', () => { searchQuery = searchEl.value || ''; page = 0; render(ov); });"), 'szukajka filtruje na żywo');
  assert.ok(PICKER.includes('if (!ignoreSearch && String(searchQuery || \'\').trim()) return filterMaterialsByQuery(mats, searchQuery);'), 'szukajka po wszystkich kategoriach');
  assert.ok(PICKER.includes("'<span class=\"mp-code\">' + store.escapeHtml(catTag) + '</span>'"), 'kod producenta przy nazwie na karcie');
  assert.ok(PICKER.includes("t('mp.emptySearch').replace('{q}', q)"), 'komunikat pustego wyszukiwania');
  assert.ok(PICKER.includes("searchEl.placeholder = t('mp.searchPh');"), 'placeholder i18n');
  assert.ok(PROPS.includes("import { materialLabel } from './decor-catalog.js';"), 'props importuje etykietę');
  assert.ok(PROPS.includes('store.escapeHtml(materialLabel(m))'), 'selecty materiałów z producentem/kodem');
  assert.ok(!PROPS.includes('store.escapeHtml(m.name) + \' (\' + m.thickness'), 'stare option bez kodu zastąpione');
  assert.ok(UI.includes("import { materialTag, materialLabel } from './decor-catalog.js';"), 'ui.js importuje tag');
  assert.ok(UI.includes("catTag.className = 'mat-tag'; catTag.textContent = materialTag(m);"), 'lista materiałów: tag producent/kod');
  assert.ok(read('public/js/cabinet.js').includes('label: materialLabel(m)'), 'kreator mebla: etykieta z kodem');
  assert.ok(read('public/js/wardrobe.js').includes('label: materialLabel(m)'), 'kreator szafy: etykieta z kodem');
  assert.ok(read('public/js/kitchen/kitchen-ui.js').includes('label: materialLabel(m)'), 'kreator kuchni: etykieta z kodem');
  assert.ok(read('public/js/import-cutlist.js').includes('m.code && normMaterial(m.code) === nv'), 'import CSV: po kodzie');
  assert.ok(i18n.tIn('mp.searchPh', 'pl').includes('U702') && i18n.tIn('mp.searchPh', 'en').includes('U702'));
  assert.ok(i18n.tIn('mp.searchLabel', 'pl') && i18n.tIn('mp.searchLabel', 'en'));
  assert.ok(i18n.tIn('mp.emptySearch', 'pl').includes('{q}') && i18n.tIn('mp.emptySearch', 'en').includes('{q}'));
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  assert.ok(S617.length > 120, 'blok S617 w style.css');
  assert.match(S617, /\.mp-code \{[^}]*border-radius:\s*999px;/, 'badge kodu');
  assert.match(S617, /#mp-search \{[^}]*min-height:\s*40px;/, 'pole szukajki');
  const mob = S617.slice(S617.indexOf('@media (max-width: 820px)'));
  assert.match(mob, /#mp-search \{[^}]*min-height:\s*var\(--tap\);/, 'telefon: 44 px');
});
