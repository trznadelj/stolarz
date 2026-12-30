// S400/S671: szablon „Mebel pod schody" — parametryczny (długość, wysokość niska/wysoka, głębokość, strona skosu, 1-6 modułów).
// S671: każda szafka to cargo na pełną wysokość (front pullout + kosze cargo na całej wysokości; opcjonalna półka nad cargo).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as i18n from '../../public/js/i18n.js';
import { normalizeStairsParams, MODULE_TYPES, STAIRS_LIMITS, defaults as stairsDefaults } from '../../public/js/templates/mebel-pod-schody.js';
import { elementAabb } from '../../public/js/ai-furniture.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const PROPS = read('public/js/props.js');
const TPL_JS = read('public/js/templates.js');
const K = 'mebel-pod-schody';
const gen = (over) => {
  resetStore(store); i18n.setLang('pl');
  return templates.generateFor(K, Object.assign({}, stairsDefaults, over || {}));
};
const byName = (els, re) => els.filter((e) => re.test(e.name || ''));

test('S671: rejestracja szablonu — Szablony (Szafy), etykieta PL/EN, parametry cargo, i18n', () => {
  const tpl = templates.getTemplate(K);
  assert.ok(tpl, 'szablon zarejestrowany');
  assert.equal(tpl.kind, K);
  assert.equal(tpl.icon, '🪜');
  assert.equal(tpl.label(), 'Mebel pod schody');
  assert.equal(i18n.tIn('tpl.stairsCabinet', 'en'), 'Under-stairs cabinet');
  assert.equal(templates.templateCategory(K), 'wardrobe', 'kategoria Szafy');
  const cat = templates.TEMPLATE_CATEGORIES.find((c) => c.key === 'wardrobe');
  assert.ok(cat && cat.kinds.indexOf(K) >= 0, 'w kategorii wardrobe');
  assert.ok(templates.PARAM_DEFS[K], 'PARAM_DEFS wpis');
  const d = templates.PARAM_DEFS[K].params;
  ['width', 'depth', 'heightLow', 'heightHigh', 'slopeSide', 'modules', 'moduleTypes', 'cargoBaskets', 'cargoShelf'].forEach((k) => assert.ok(k in d, 'parametr ' + k));
  assert.deepEqual(d.moduleTypes, ['cargo', 'cargo', 'cargo'], 'S671: każda szafka = cargo');
  assert.equal(d.cargoBaskets, 2, 'domyślnie 2 kosze na szafkę');
  assert.equal(d.cargoShelf, false, 'półka nad cargo opcjonalna (domyślnie brak)');
  assert.equal(d.heightLow, 900); assert.equal(d.heightHigh, 2100); assert.equal(d.depth, 400); assert.equal(d.modules, 3);
  ['a.stLow', 'a.stHigh', 'a.stSide', 'a.stModules', 'a.stModule', 'a.st.type.shelves', 'a.st.type.drawers', 'a.st.type.doors', 'a.stHint', 'a.stCargoBaskets', 'a.stCargoShelf', 'a.stCargo1', 'a.stCargo2', 'a.stCargo3', 'hw.cargoTall', 'shop.item.cargoTall'].forEach((k) => {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'pl').length > 2, 'PL ' + k);
    assert.ok(i18n.tIn(k, 'en') !== k && i18n.tIn(k, 'en').length > 2, 'EN ' + k);
  });
  assert.match(i18n.tIn('a.stHint', 'pl'), /cargo pełnej wysokości/);
  assert.match(i18n.tIn('a.stHint', 'en'), /cargo/i);
  assert.equal(i18n.checkI18nParity().ok, true, 'paritet i18n');
  assert.ok(TPL_JS.includes("kind === 'mebel-pod-schody'") && TPL_JS.includes('generateStairsCabinet'), 'dispatch w templates.js');
});

test('S671: walidacja parametrów — wymiary jak S400 + cargoBaskets 1-3, cargoShelf, moduleTypes → cargo', () => {
  const ok = normalizeStairsParams({ width: 2400, depth: 400, heightLow: 900, heightHigh: 2100, modules: 3, slopeSide: 'left' });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.params.moduleTypes, ['cargo', 'cargo', 'cargo']);
  assert.equal(ok.params.cargoBaskets, 2);
  assert.equal(ok.params.cargoShelf, false);
  assert.equal(ok.params.slopeSide, 'left');
  assert.deepEqual(STAIRS_LIMITS.heightLow, [100, 2400]);
  assert.deepEqual(STAIRS_LIMITS.depth, [300, 700]);
  assert.deepEqual(STAIRS_LIMITS.modules, [1, 6]);
  assert.deepEqual([...MODULE_TYPES], ['cargo'], 'S671: tylko moduł cargo');
  const low = normalizeStairsParams({ depth: 400, heightLow: 50, heightHigh: 2100, modules: 3 });
  assert.equal(low.ok, false); assert.ok(low.errors.some((e) => e.code === 'heightLow_range'));
  assert.equal(low.params.heightLow, 100, 'H_niska przycięta do 100');
  const high = normalizeStairsParams({ depth: 400, heightLow: 800, heightHigh: 3000, modules: 2 });
  assert.ok(high.errors.some((e) => e.code === 'heightHigh_range')); assert.equal(high.params.heightHigh, 2400);
  const shallow = normalizeStairsParams({ depth: 200, heightLow: 800, heightHigh: 2000, modules: 2 });
  assert.ok(shallow.errors.some((e) => e.code === 'depth_range')); assert.equal(shallow.params.depth, 300);
  assert.equal(normalizeStairsParams({ depth: 900, heightLow: 800, heightHigh: 2000, modules: 2 }).params.depth, 700);
  assert.equal(normalizeStairsParams({ depth: 400, heightLow: 800, heightHigh: 2000, modules: 0 }).params.modules, 1);
  assert.equal(normalizeStairsParams({ depth: 400, heightLow: 800, heightHigh: 2000, modules: 9 }).params.modules, 6);
  const swapped = normalizeStairsParams({ depth: 400, heightLow: 2000, heightHigh: 800, modules: 2 });
  assert.ok(swapped.errors.some((e) => e.code === 'height_order'));
  assert.equal(swapped.params.heightLow, 800); assert.equal(swapped.params.heightHigh, 2000);
  // cargoBaskets: 1-3, clamp; cargoShelf: bool
  assert.equal(normalizeStairsParams({ cargoBaskets: 0 }).params.cargoBaskets, 1);
  assert.equal(normalizeStairsParams({ cargoBaskets: 9 }).params.cargoBaskets, 3);
  assert.equal(normalizeStairsParams({ cargoBaskets: 3 }).params.cargoBaskets, 3);
  assert.equal(normalizeStairsParams({ cargoShelf: true }).params.cargoShelf, true);
  assert.equal(normalizeStairsParams({ cargoShelf: '1' }).params.cargoShelf, true);
  assert.equal(normalizeStairsParams({ cargoShelf: false }).params.cargoShelf, false);
  // stare moduleTypes (shelves/drawers/doors) → każda szafka cargo
  assert.deepEqual(normalizeStairsParams({ modules: 2, moduleTypes: 'doors,shelves' }).params.moduleTypes, ['cargo', 'cargo']);
  assert.deepEqual(normalizeStairsParams({ modules: 5, moduleTypes: ['doors', 'bzdura'] }).params.moduleTypes, ['cargo', 'cargo', 'cargo', 'cargo', 'cargo']);
  assert.equal(normalizeStairsParams({ depth: 400, heightLow: 800, heightHigh: 2000, modules: 2, slopeSide: 'góra' }).params.slopeSide, 'left');
});

test('S671: geometria — skośne boki, skośna góra, dół, plecy trapez, przegrody (skos zachowany)', () => {
  const els = gen();
  const sides = byName(els, /^Bok (lewy|prawy)$/);
  assert.equal(sides.length, 2);
  const L = sides.find((e) => e.name === 'Bok lewy'), R = sides.find((e) => e.name === 'Bok prawy');
  assert.equal(Math.round(L.height), 890, 'lewa ściana kończy się pod spodem skośnego blatu (~900 - 10)');
  assert.equal(Math.round(R.height), 2081, 'prawa ściana pod spodem blatu (~2100 - 19)');
  assert.ok(L.height < 900 && R.height < 2100, 'S673: boki nie wchodzą w skośny blat');
  const back = byName(els, /^Tył$/)[0];
  assert.ok(back && back.backBoard === true);
  assert.deepEqual(back.cut, { left: 1182, right: 0 }, 'plecy ścięte trapezem pod spodem skośnego blatu');
  const bottom = byName(els, /^Dno$/)[0];
  assert.equal(Math.round(bottom.width), 2400 - 36);
  const top = els.find((e) => e.type === 'panel' && e.width > 2000 && Math.abs(e.transform.rx - Math.PI / 2) < 0.01 && e.transform.ry !== 0);
  assert.ok(top, 'skośna góra');
  assert.ok(Math.abs(top.width - Math.hypot(2400, 1200)) < 1, 'długość skośnej góry = hipot(W, drop): ' + top.width);
  assert.ok(Math.abs(top.transform.ry - Math.atan2(1200, 2400)) < 1e-6, 'kąt skosu');
  const parts = byName(els, /^Przegroda$/);
  assert.equal(parts.length, 2, '2 przegrody dla 3 modułów');
  parts.forEach((p) => assert.ok(p.height > 900 && p.height < 1800, 'przegroda pod linią skosu: ' + p.height));
  // skos w prawo: lewa wysoka
  const elsR = gen({ slopeSide: 'right' });
  const LR = byName(elsR, /^Bok lewy$/)[0], RR = byName(elsR, /^Bok prawy$/)[0];
  assert.equal(Math.round(LR.height), 2081); assert.equal(Math.round(RR.height), 890);
  assert.deepEqual(byName(elsR, /^Tył$/)[0].cut, { left: 0, right: 1182 });
  const topR = elsR.find((e) => e.type === 'panel' && e.width > 2000 && Math.abs(e.transform.rx - Math.PI / 2) < 0.01 && Math.abs(e.transform.ry) > 0.1);
  assert.ok(topR && topR.transform.ry < 0, 'kąt skosu w drugą stronę');
  // płaska wersja bez skosu
  const flat = gen({ heightLow: 1500, heightHigh: 1500 });
  assert.equal(byName(flat, /^Tył$/)[0].cut, undefined, 'bez skosu: plecy prostokątne');
  assert.equal(Math.round(byName(flat, /^Bok lewy$/)[0].height), 1482, 'płaska wersja: bok pod blatem (1500 - 18)');
});

test('S671: każda szafka to cargo na pełną wysokość — fronty pullout + kosze, bez szuflad/półek', () => {
  const els = gen();
  const fronts = els.filter((e) => e.type === 'door' && e.doorType === 'pullout');
  assert.equal(fronts.length, 3, '3 szafki = 3 fronty cargo pullout');
  fronts.forEach((f) => {
    assert.equal(f.hingeCount, 0, 'front cargo bez zawiasów');
    assert.equal(f.handle, true, 'front cargo z uchwytem');
    assert.ok(f.cargoGroup && f.cargoUnit, 'wspólna grupa frontu i koszy: ' + f.cargoGroup);
    assert.ok(f.cargoTravel >= 100, 'wysuw cargo: ' + f.cargoTravel);
    assert.equal(f.cargoTall, true);
  });
  // wysokości cargo rosną wraz ze skosem (od niskiej strony 900 do 2100)
  assert.ok(fronts[0].height < fronts[1].height && fronts[1].height < fronts[2].height, 'rosnące cargo: ' + fronts.map((f) => f.height).join(' / '));
  assert.ok(fronts[0].height > 700 && fronts[2].height > 1500, 'cargo na pełną wysokość szafki: ' + fronts[0].height + ' / ' + fronts[2].height);
  // 2 kosze na szafkę (domyślnie), rozłożone na całej wysokości
  const baskets = els.filter((e) => e.appliance === 'cargo-basket');
  assert.equal(baskets.length, 6, '3 szafki × 2 kosze = 6 koszy cargo');
  const units = new Set(baskets.map((b) => b.cargoUnit));
  assert.equal(units.size, 3, '3 niezależne komplety cargo (po szafce)');
  assert.equal(new Set(baskets.map((b) => b.cargoGroup)).size, 3);
  baskets.forEach((b) => {
    assert.equal(b.cargoTall, true);
    assert.ok(b.cargoWidth > 0 && b.cargoWidth < 800, 'szerokość kosza do doboru prowadnic: ' + b.cargoWidth);
    assert.ok(b.cargoTravel >= 100, 'wysuw kosza');
    assert.ok(b.width >= 600 && b.width <= 800, 'kosz wypełnia szerokość szafki: ' + b.width);
    assert.ok(b.height >= 100 && b.height <= 220, 'wysokość kosza: ' + b.height);
    assert.ok(b.depth >= 120 && b.depth <= 400, 'głębokość kosza w korpusie: ' + b.depth);
  });
  for (const grp of fronts) {
    const bs = baskets.filter((b) => b.cargoGroup === grp.cargoGroup).sort((a, b) => a.transform.y - b.transform.y);
    assert.equal(bs.length, 2);
    assert.ok(bs[1].transform.y - bs[0].transform.y > grp.height * 0.35, 'kosze rozłożone na całej wysokości (' + grp.name + '): ' + Math.round(bs[0].transform.y) + ' → ' + Math.round(bs[1].transform.y));
    assert.ok(bs.every((b) => b.transform.y - b.height / 2 >= 0 - 2 && b.transform.y + b.height / 2 <= 2100 + 40), 'kosze w obrysie wysokości');
  }
  assert.equal(els.filter((e) => e.type === 'drawer').length, 0, 'brak szuflad (zamiast nich cargo)');
  assert.equal(byName(els, /^Półka/).length, 0, 'brak półek przy domyślnym cargo pełnej wysokości');
  const fills = byName(els, /^Wypełnienie skosu$/);
  fills.forEach((f) => assert.ok(f.cut && (f.cut.left > 0 || f.cut.right > 0), 'trapezowe wypełnienie nad cargo: ' + JSON.stringify(f.cut)));
  // AABB w obrysie
  els.filter((e) => ['panel', 'door', 'drawer'].indexOf(e.type) >= 0).forEach((e) => {
    const t = e.transform;
    const bb = elementAabb({ width: e.width, height: e.height, thickness: e.thickness != null ? e.thickness : (e.frontThickness || 18), x: t.x, y: t.y, z: t.z, rx: t.rx, ry: t.ry, rz: t.rz });
    assert.ok(bb.min.x >= -1200 - 8 && bb.max.x <= 1200 + 8, e.name + ': X w obrysie');
    assert.ok(bb.min.y >= -2, e.name + ': Y >= 0 (' + bb.min.y.toFixed(1) + ')');
    assert.ok(bb.max.y <= 2100 + 40, e.name + ': Y <= H (' + bb.max.y.toFixed(1) + ')');
    assert.ok(bb.max.z <= 200 + 18 + 2, e.name + ': Z nie wystaje przed front (' + bb.max.z.toFixed(1) + ')');
  });
});

test('S671: warianty — 1..6 szafek, 1/2/3 kosze w szafce, opcjonalna półka nad cargo, głębokość 300-700', () => {
  for (let n = 1; n <= 6; n++) {
    const els = gen({ modules: n, moduleTypes: Array.from({ length: 6 }, (_, i) => ['shelves', 'drawers', 'doors'][i % 3]) });
    assert.equal(byName(els, /^Przegroda$/).length, n - 1, n + ' szafek → ' + (n - 1) + ' przegród');
    assert.equal(els.filter((e) => e.doorType === 'pullout').length, n, n + ' szafek → ' + n + ' frontów cargo (stare typy → cargo)');
    assert.equal(els.filter((e) => e.appliance === 'cargo-basket').length, n * 2, n + ' szafek × 2 kosze');
    assert.equal(els.filter((e) => e.type === 'drawer').length, 0);
  }
  // warianty liczby koszy
  for (const nb of [1, 2, 3]) {
    const els = gen({ modules: 2, cargoBaskets: nb });
    assert.equal(els.filter((e) => e.appliance === 'cargo-basket').length, 2 * nb, nb + ' kosze na szafkę × 2 szafki');
    assert.equal(els.filter((e) => e.doorType === 'pullout').length, 2);
  }
  const one = gen({ modules: 1, cargoBaskets: 1 });
  const oneB = one.filter((e) => e.appliance === 'cargo-basket');
  assert.equal(oneB.length, 1);
  assert.ok(oneB[0].height >= 100, 'pojedynczy kosz na pełnej wysokości: ' + oneB[0].height);
  // wariant z opcjonalną półką nad cargo: krótsze cargo + półka w każdej szafce
  const withShelf = gen({ modules: 2, cargoShelf: true });
  const frontsS = withShelf.filter((e) => e.doorType === 'pullout');
  const frontsNo = gen({ modules: 2, cargoShelf: false }).filter((e) => e.doorType === 'pullout');
  assert.equal(withShelf.filter((e) => /^Półka/.test(e.name || '')).length, 2, '2 szafki → 2 półki nad cargo');
  frontsS.forEach((f, i) => { assert.ok(f.height < frontsNo[i].height - 150, 'cargo krótsze pod półkę: ' + f.height + ' < ' + frontsNo[i].height); });
  // głębokość 300 i 700 (granice) — kosze cargo mieszczą się w korpusie
  [300, 700].forEach((deep) => {
    const els = gen({ depth: deep, modules: 2 });
    const bs = els.filter((e) => e.appliance === 'cargo-basket');
    assert.ok(bs.length === 4, 'kosze przy głębokości ' + deep);
    bs.forEach((b) => { assert.ok(b.depth <= deep - 2 * 18 - 6 + 0.5, 'głębokość kosza <= wnętrze: ' + b.depth); assert.ok(b.depth >= 120); });
  });
});

test('S671: UI/props — pola cargo (kosze, półka), bindy, etykiety; isPlain', () => {
  assert.ok(PROPS.includes("kind === 'mebel-pod-schody'"), 'sekcja parametrów w props.js');
  ['as-st-low', 'as-st-high', 'as-st-side', 'as-st-modules', 'as-st-cargo-baskets', 'as-st-cargo-shelf'].forEach((id) => assert.ok(PROPS.includes('id="' + id + '"'), 'pole ' + id));
  assert.ok(!PROPS.includes("as-st-mod-' + (i + 1)"), 'brak starych pól typów modułów 1-6 (każda szafka cargo)');
  assert.ok(/'as-st-low', 'as-st-high', 'as-st-side', 'as-st-modules'/.test(PROPS), 'bindy onchange');
  assert.ok(PROPS.includes("'as-st-cargo-baskets', 'as-st-cargo-shelf'"), 'bindy onchange cargo');
  assert.ok(PROPS.includes('cargoBaskets:') && PROPS.includes('cargoShelf:') && PROPS.includes("'mebel-pod-schody'].indexOf(kind) >= 0"), 'applyParams: cargoBaskets/cargoShelf + isPlain');
});
