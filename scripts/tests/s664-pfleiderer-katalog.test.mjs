// S664: Pfleiderer — 12 dekorów jednobarwnych metalicznych z katalogu (stolarz-katalogi-dekorow.json):
// DECOR_CATALOG + CATALOG_MATERIALS (+ DEFAULT_MATERIALS z catalog:true), szukanie po kodzie/nazwie/producencie, wycena.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as cut from '../../public/js/import-cutlist.js';
import * as pricing from '../../public/js/pricing.js';
import * as quote from '../../public/js/quote.js';
import * as bom from '../../public/js/bom.js';
import * as templates from '../../public/js/templates.js';
import { DECOR_CATALOG, CATALOG_MATERIALS, filterMaterialsByQuery, materialTag, materialLabel, materialSearchText, matchMaterialQuery } from '../../public/js/decor-catalog.js';

const PF = [
  ['F70002', 'Cava Beż', '#C0B192'],
  ['F70004', 'Białe Aluminium', '#B8B4B1'],
  ['F70008', 'Metallic Toffee', '#4C3D2C'],
  ['F70014', 'Antracyt Metalik', '#404042'],
  ['F70015', 'Szary Metalik', '#A1A9AC'],
  ['F70028', 'Prestige', '#C7B18C'],
  ['F73009', 'Quartz Stone', '#DCDCD6'],
  ['F76001', 'Loftec', '#888E90'],
  ['F76006', 'Stal Hartowana', '#5B5753'],
  ['F76016', 'Flash Czarny', '#26252A'],
  ['F76023', 'Alu Szlifowane', '#B1B0AC'],
  ['F76026', 'Ceramic Rust', '#3A2317']
];
const EST = 65;

test('S664 (1): katalog — 12 dekorów Pfleiderer (kody/nazwy/HEX z JSON, cena szacunkowa 65 zł/m², price_source „brak — szacunek”)', () => {
  const pf = DECOR_CATALOG.filter((d) => d.producer === 'Pfleiderer');
  assert.equal(pf.length, 12, '12 pozycji Pfleiderer w DECOR_CATALOG');
  assert.equal(DECOR_CATALOG.length, 37, 'katalog 37 (10 Kronospan + 15 Egger + 12 Pfleiderer)');
  const codes = pf.map((d) => d.code).sort();
  assert.deepEqual(codes, PF.map((x) => x[0]).sort(), 'kody Pfleiderer wg JSON');
  for (const [code, name, hex] of PF) {
    const d = DECOR_CATALOG.find((x) => x.producer === 'Pfleiderer' && x.code === code);
    assert.ok(d, 'dekor Pfleiderer ' + code);
    assert.equal(d.name, name, code + ': nazwa');
    assert.equal(d.catalogName, name, code + ': catalogName');
    assert.equal(d.hex, hex, code + ': HEX');
    assert.equal(d.thickness_mm, 18, code + ': grubość 18 mm');
    assert.equal(d.format, '2800x2070', code + ': format');
    assert.equal(d.price_m2, EST, code + ': szacunkowa cena > 0');
    assert.equal(d.price_group, 'n/d', code + ': grupa cenowa z katalogu (n/d)');
    assert.equal(d.price_source, 'brak — szacunek', code + ': oznaczone źródło ceny');
    assert.equal(d.structure, null, code + ': brak struktury (jednobarwny)');
    assert.ok(/Dekory jednobarwne metaliczne|Kreatywne/i.test(d.group || ''), code + ': grupa z katalogu');
  }
  // unikalność kodów w całym katalogu
  const all = DECOR_CATALOG.map((d) => d.producer + '|' + d.code);
  assert.equal(new Set(all).size, all.length, 'kody unikalne');
});

test('S664 (2): materiały — DEFAULT_MATERIALS 149 (12 Pfleiderer z catalog:true), CATALOG_MATERIALS 29, pusty projekt je dostaje', () => {
  assert.equal(CATALOG_MATERIALS.filter((m) => m.producer === 'Pfleiderer').length, 12, 'CATALOG_MATERIALS: 12 Pfleiderer');
  assert.equal(CATALOG_MATERIALS.length, 29, '29 nowych materiałów katalogowych');
  const mats = store.DEFAULT_MATERIALS;
  assert.equal(mats.length, 149, '120 bazowych + 29 katalogowych');
  const pfMats = mats.filter((m) => m.producer === 'Pfleiderer');
  assert.equal(pfMats.length, 12, 'DEFAULT_MATERIALS: 12 Pfleiderer');
  for (const [code, name, hex] of PF) {
    const m = mats.find((x) => x.producer === 'Pfleiderer' && x.code === code);
    assert.ok(m, 'materiał ' + code);
    assert.equal(m.id, 'm-pflei-' + code.toLowerCase(), code + ': id');
    assert.equal(m.name, name, code + ': nazwa');
    assert.equal(m.color, hex, code + ': HEX -> color');
    assert.equal(m.price, EST, code + ': price = price_m2 (szacunek)');
    assert.equal(m.price_m2, EST, code + ': price_m2');
    assert.equal(m.pcPrice ?? null, null, code + ': brak ceny hurtowej');
    assert.equal(m.catalog, true, code + ': catalog:true');
    assert.equal(m.kind, 'plain', code + ': kind plain');
    assert.equal(m.category, 'uni', code + ': category uni');
    assert.equal(m.thickness, 18);
    assert.equal(m.format, '2800x2070');
    assert.equal(m.price_group, 'n/d');
    assert.equal(m.price_source, 'brak — szacunek');
    assert.equal(m.structure, undefined, code + ': structure tylko gdy jest (tu brak)');
  }
  resetStore(store);
  assert.equal(store.state.materials.filter((m) => m.catalog).length, 29, 'nowy projekt dostaje 29 materiałów katalogowych');
  assert.equal(store.state.materials.filter((m) => m.producer === 'Pfleiderer').length, 12);
  assert.ok(store.materialDef('m-pflei-f76016') && store.materialDef('m-pflei-f76016').name === 'Flash Czarny', 'materialDef(m-pflei-f76016)');
  // ceny bazowe 120 materiałów bez zmian
  for (const [id, price] of [['m-white18', 36], ['m-sage18', 40], ['m-walnut18', 47], ['m-sonoma18', 43], ['m-egger-u702', 61.66]]) {
    assert.equal(mats.find((x) => x.id === id).price, price, 'cena bez zmian: ' + id);
  }
});

test('S664 (3): wyszukiwanie/picker — „Pfleiderer”, kod F70002, nazwa z diakrytykami i bez, tag/etykieta, import listy cięcia', () => {
  const mats = store.DEFAULT_MATERIALS;
  assert.equal(filterMaterialsByQuery(mats, 'Pfleiderer').length, 12, 'producent: wszyscy Pfleiderer (12)');
  assert.ok(filterMaterialsByQuery(mats, 'pfleiderer').every((m) => m.producer === 'Pfleiderer'), 'wielkość liter bez znaczenia');
  assert.deepEqual(filterMaterialsByQuery(mats, 'F70002').map((m) => m.id), ['m-pflei-f70002'], 'kod F70002');
  assert.deepEqual(filterMaterialsByQuery(mats, 'f76016').map((m) => m.id), ['m-pflei-f76016'], 'kod małymi literami');
  assert.deepEqual(filterMaterialsByQuery(mats, 'Cava Beż').map((m) => m.id), ['m-pflei-f70002'], 'nazwa z diakrytykiem');
  assert.deepEqual(filterMaterialsByQuery(mats, 'cava bez').map((m) => m.id), ['m-pflei-f70002'], 'nazwa bez diakrytyku');
  assert.deepEqual(filterMaterialsByQuery(mats, 'Białe Aluminium').map((m) => m.id), ['m-pflei-f70004']);
  assert.ok(filterMaterialsByQuery(mats, 'Pfleiderer F76026').some((m) => m.id === 'm-pflei-f76026'), 'producent + kod');
  assert.deepEqual(filterMaterialsByQuery(mats, 'metalik').map((m) => m.id).sort(), ['m-pflei-f70014', 'm-pflei-f70015'], 'nazwy z „Metalik”');
  assert.deepEqual(filterMaterialsByQuery(mats, 'Quartz Stone').map((m) => m.id), ['m-pflei-f73009']);
  assert.ok(filterMaterialsByQuery(mats, 'egger').length === 15 && filterMaterialsByQuery(mats, 'kronospan').length === 10, 'Egger/Kronospan bez zmian');
  assert.equal(filterMaterialsByQuery(mats, 'F99999').length, 0, 'nieznany kod = brak fałszywych trafień');
  const m = mats.find((x) => x.id === 'm-pflei-f70002');
  assert.equal(materialTag(m), 'Pfleiderer F70002');
  assert.equal(materialLabel(m), 'Cava Beż · Pfleiderer F70002');
  const st = materialSearchText(m);
  assert.ok(st.includes('Cava') && st.includes('F70002') && st.includes('Pfleiderer'), 'tekst szukania: nazwa + kod + producent');
  assert.equal(matchMaterialQuery(m, 'pfleiderer 70002'), true, 'producent + fragment kodu');
  assert.equal(cut.matchMaterialName('F70002', mats), 'm-pflei-f70002', 'import listy cięcia: kod');
  assert.equal(cut.matchMaterialName('Pfleiderer F70002', mats), 'm-pflei-f70002', 'import: producent + kod');
  assert.equal(cut.matchMaterialName('Cava Bez 18 mm', mats), 'm-pflei-f70002', 'import: nazwa bez diakrytyku');
  // i18n bez zmian — parytet zachowany
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});

test('S664 (4): wycena — materiał Pfleiderer liczy się z price (szacunek 65 zł/m²): boardPriceM2, sheetPrice, BOM, quote', () => {
  const m = store.materialDef('m-pflei-f70002');
  assert.ok(m, 'materiał w stanie');
  assert.equal(pricing.boardPriceM2(m), EST, 'boardPriceM2 = 65');
  const sheet = pricing.sheetPrice(m);
  assert.ok(Math.abs(sheet - EST * 2.8 * 2.07) < 0.02, 'sheetPrice = 65 × 5,796 m² (' + sheet + ')');
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 3000, height: 2500, depth: 3000 });
  templates.applyTemplate('szafka', { width: 600, height: 720, depth: 560, materialId: 'm-pflei-f70002' });
  const b = bom.computeBOM();
  assert.ok(b.rows.some((r) => r.matId === 'm-pflei-f70002'), 'BOM zawiera płytę z materiału Pfleiderer');
  const q = quote.computeQuote(null, { labor: false });
  assert.ok(q.totals.direct > 0, 'wycena materiału > 0');
  assert.ok(q.totals.direct >= EST * 0.1, 'wycena uwzględnia cenę materiału (65 zł/m²)');
});
