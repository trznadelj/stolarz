// S471: zawieszanie szafek wiszących (kuchnia 2D, szablony, kreator) + komplet okuć w BOM (zawieszki wg szerokości, szyna, kołki, wkręty)
// oraz dno szuflady 3 mm HDF respektowane w wymiarówce i BOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as templates from '../../public/js/templates.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as cabinet from '../../public/js/cabinet.js';
import * as cabinetModel from '../../public/js/cabinet-model.js';
import * as bom from '../../public/js/bom.js';
import * as shopping from '../../public/js/shopping.js';
import { drawerDims } from '../../public/js/drawer-systems.js';
import { suspensionCountForWidth, wallHangingPlan, isWallHangingKind, addWallHangingHardware } from '../../public/js/wall-hanging.js';

function fresh() {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
}
const hwSum = (type) => (store.state.hardware || []).filter((h) => h.type === type).reduce((s, h) => s + (Number(h.count) || 0), 0);

test('S471: zawieszki wg szerokości (<=600 → 2, 601-900 → 3, >900 → 4) + szyna, kołki i wkręty', () => {
  assert.equal(suspensionCountForWidth(600), 2);
  assert.equal(suspensionCountForWidth(601), 3);
  assert.equal(suspensionCountForWidth(900), 3);
  assert.equal(suspensionCountForWidth(901), 4);
  const plan = wallHangingPlan(900);
  const byType = Object.fromEntries(plan.map((p) => [p.type, p.count]));
  assert.deepEqual(byType, { suspension: 3, suspensionRail: 1, wallPlug: 6, wallScrew: 6 }, 'plan 900 mm: ' + JSON.stringify(byType));
  assert.ok(isWallHangingKind('szafka-wiszaca') && isWallHangingKind('szafka-pod-okap'));
  assert.equal(isWallHangingKind('szafka-kuchenna'), false, 'szafka dolna nie jest wisząca');
  const list = [];
  addWallHangingHardware(list, 600, { newId: () => 'h' + list.length });
  addWallHangingHardware(list, 600, { newId: () => 'h' + list.length });
  assert.equal(list.find((h) => h.type === 'suspension').count, 4, 'bez tagu scala globalnie (2 szafki × 2)');
});

test('S471: szablon szafka-wiszaca — 600 mm → 2 zawieszki, 900 mm → 3, 1000 mm → 4; zawsze szyna + kołki + wkręty', () => {
  for (const [w, n] of [[600, 2], [900, 3], [1000, 4]]) {
    fresh();
    templates.applyTemplate('szafka-wiszaca', { width: w }, { noRecent: true, noUndo: true });
    assert.ok(store.state.elements.length > 0, 'szablon generuje elementy');
    const b = bom.computeBOM();
    assert.equal(b.hardware.suspension, n, 'w=' + w + ': zawieszki ' + n);
    assert.equal(b.hardware.suspensionRail, 1, 'w=' + w + ': szyna montażowa');
    assert.equal(b.hardware.wallPlug, n * 2, 'w=' + w + ': kołki rozporowe 2/zawieszkę');
    assert.equal(b.hardware.wallScrew, n * 2, 'w=' + w + ': wkręty 2/zawieszkę');
    const fl = bom.fittingsList();
    for (const k of ['suspension', 'suspensionRail', 'wallPlug', 'wallScrew']) {
      assert.ok(fl.some((r) => r.key === k && r.qty > 0), 'fittingsList: ' + k);
    }
  }
});

test('S471: kuchnia 2D — szafki górne dostają zawieszki, szyna, kołki i wkręty w BOM; ponowne wstawienie nie dubluje', () => {
  fresh();
  const run = {
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: [
      { id: 'b1', type: 'base-door', width: 600, height: 720, depth: 560 },
      { id: 'w1', type: 'wall-door', width: 600, height: 700, depth: 320 },
      { id: 'w2', type: 'wall-door', width: 900, height: 700, depth: 320 }
    ]
  };
  kitchen.setKitchenRun(Object.assign({}, run, { items: run.items.map((x) => Object.assign({}, x)) }));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const b = bom.computeBOM();
  assert.equal(b.hardware.suspension, 5, 'kuchnia: 2 (600) + 3 (900) = 5 zawieszek: ' + b.hardware.suspension);
  assert.equal(b.hardware.suspensionRail, 2, 'kuchnia: 2 szyny (jedna na szafkę górną)');
  assert.equal(b.hardware.wallPlug, 10, 'kuchnia: 10 kołków (2/zawieszkę)');
  assert.equal(b.hardware.wallScrew, 10, 'kuchnia: 10 wkrętów (2/zawieszkę)');
  const suspItems = (store.state.hardware || []).filter((h) => h.kitchenSusp);
  assert.equal(suspItems.length, 8, '2 szafki × 4 pozycje okucia zawieszenia');
  const countsBefore = { s: b.hardware.suspension, r: b.hardware.suspensionRail, p: b.hardware.wallPlug, w: b.hardware.wallScrew };
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const b2 = bom.computeBOM();
  assert.deepEqual({ s: b2.hardware.suspension, r: b2.hardware.suspensionRail, p: b2.hardware.wallPlug, w: b2.hardware.wallScrew }, countsBefore, 'przebudowa ciągu nie dubluje okuć zawieszenia');
  assert.equal((store.state.hardware || []).filter((h) => h.kitchenSusp).length, 8, 'stare kitchenSusp usunięte przed dodaniem nowych');
  const txt = bom.bomText();
  assert.ok(txt.includes(i18n.t('hw.suspensionRail')) && txt.includes('Szyna montażowa'), 'BOM tekst: szyna montażowa');
  assert.ok(txt.includes(i18n.t('hw.wallPlug')) && txt.includes(i18n.t('hw.wallScrew')), 'BOM tekst: kołki i wkręty');
  const sh = shopping.computeShopping();
  const items = sh.groups.reduce((acc, g) => acc.concat(g.items), []);
  const names = items.map((it) => it.name).join(' | ');
  assert.ok(items.some((it) => it.sku === 'belmeb-szyna-zawieszkowa' && it.qty === 2), 'lista zakupów: szyna ×2: ' + names);
  assert.ok(items.some((it) => it.sku === 'belmeb-kolek-rozporowy' && it.qty === 10), 'lista zakupów: kołki ×10');
  assert.ok(items.some((it) => it.sku === 'belmeb-wkret-do-zawieszek' && it.qty === 10), 'lista zakupów: wkręty ×10');
  const csv = shopping.shopCSV();
  assert.ok(csv.includes('belmeb-szyna-zawieszkowa'), 'CSV listy zakupów: szyna');
});

test('S471: kreator mebla (typ wiszaca) — zawieszki wg szerokości i wymiana okuć przy edycji', () => {
  fresh();
  const cfg = cabinetModel.sampleConfig('wiszaca');
  cfg.width = 1000;
  store.state.cabinetConfig = cfg;
  cabinet.insertCabinetIntoProject();
  let b = bom.computeBOM();
  assert.equal(b.hardware.suspension, 4, 'kreator 1000 mm: 4 zawieszki');
  assert.equal(b.hardware.suspensionRail, 1, 'kreator: szyna');
  assert.equal(b.hardware.wallPlug, 8, 'kreator: 8 kołków');
  assert.equal(b.hardware.wallScrew, 8, 'kreator: 8 wkrętów');
  // edycja na 700 mm → 3 zawieszki, poprzednie cabinetSusp wymienione (bez dublowania)
  cfg.width = 700;
  store.state.cabinetConfig = cfg;
  cabinet.insertCabinetIntoProject();
  b = bom.computeBOM();
  assert.equal(b.hardware.suspension, 3, 'kreator 700 mm: 3 zawieszki (stare wymienione)');
  assert.equal(b.hardware.wallPlug, 6, 'kreator 700 mm: 6 kołków');
  assert.equal((store.state.hardware || []).filter((h) => h.cabinetSusp).length, 4, 'jeden komplet 4 pozycji');
  // szafka stojąca nie dodaje zawieszenia
  fresh();
  const cfg2 = cabinetModel.sampleConfig('dolna');
  store.state.cabinetConfig = cfg2;
  cabinet.insertCabinetIntoProject();
  assert.equal(bom.computeBOM().hardware.suspension, 0, 'szafka dolna: bez zawieszenia');
});

test('S471: dno szuflady 3 mm HDF — wymiarówka i BOM respektują bottomThickness', () => {
  const el3 = { runner: 'blumotion', width: 600, height: 200, openingWidth: 564, runnerLength: 500, bottomThickness: 3 };
  const d3 = drawerDims(el3);
  assert.equal(d3.bottomT, 3, 'dno 3 mm z elementu ma pierwszeństwo przed 16 mm systemu');
  assert.equal(d3.backH, d3.sideH - 3, 'wysokość tyłu = bok - 3 mm (rowek na dno)');
  const el16 = { runner: 'blumotion', width: 600, height: 200, openingWidth: 564, runnerLength: 500, bottomThickness: 16 };
  assert.equal(drawerDims(el16).bottomT, 16, 'jawne 16 mm działa jak wcześniej');
  const elDef = { runner: 'blumotion', width: 600, height: 200, openingWidth: 564, runnerLength: 500 };
  assert.equal(drawerDims(elDef).bottomT, 16, 'brak pola → domyślne 16 mm systemu');
  // BOM szuflady z szablonu: dno 3 mm ma grubość 3 w wierszu płyty
  fresh();
  const gid = store.newId('g');
  const tpl = templates.getTemplate('komoda');
  const els = templates.generateFor('komoda', Object.assign({}, tpl.defaults, { materialId: 'm-white18' }));
  els.forEach((e) => { e.groupId = gid; });
  store.state.elements = els;
  store.state.groups = [{ id: gid, name: 'Komoda', memberIds: els.map((e) => e.id) }];
  const dr = els.find((e) => e.type === 'drawer');
  assert.ok(dr, 'szablon komody ma szufladę');
  dr.bottomThickness = 3;
  const row = bom.computeBOM().rows.find((r) => r.elType === 'drawer' && r.part === 'dno');
  assert.ok(row, 'wiersz dna szuflady w BOM');
  assert.equal(Number(row.t), 3, 'BOM: dno szuflady t=3 mm (było 16): ' + row.name + ' t=' + row.t);
});

test('S471: i18n PL/EN — komplet kluczy zawieszenia', () => {
  const keys = ['hw.suspensionRail', 'hw.wallPlug', 'hw.wallScrew', 'shop.item.suspensionRail', 'shop.item.wallPlug', 'shop.item.wallScrew'];
  i18n.setLang('pl');
  const pl = keys.map((k) => i18n.t(k));
  i18n.setLang('en');
  const en = keys.map((k) => i18n.t(k));
  keys.forEach((k, idx) => {
    assert.notEqual(pl[idx], k, 'PL brak tłumaczenia: ' + k);
    assert.notEqual(en[idx], k, 'EN brak tłumaczenia: ' + k);
    assert.notEqual(pl[idx], en[idx], 'różne PL/EN: ' + k);
  });
  i18n.setLang('pl');
});
