// S717: „Puste miejsce górne” i „Puste miejsce dolne” jako typy szafek kuchennych.
// Slot zajmuje szerokość w ciągu (przesuwa kolejne moduły), nie generuje korpusu/drzwi/3D/BOM/okuc/wyceny,
// w elewacji 2D jest pustym polem z etykietą; upperOffset w UI tylko dla starych ciągów (legacy).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as bom from '../../public/js/bom.js';

function setup() {
  resetStore(store);
  i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
}

function mk(type, w, h, d) {
  const tp = kitchen.KITCHEN_TYPES.find((t) => t.key === type);
  return { id: store.newId('k'), type, width: w != null ? w : tp.w, height: h != null ? h : tp.h, depth: d != null ? d : tp.d };
}

function makeRun(items) {
  return {
    id: 'r-s717', wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0,
    ceilingHeight: 2500, items, blatMode: 'pieces'
  };
}

test('S717 (1): typy „puste miejsce” — paleta, domyślne wymiary, strefy i i18n PL/EN', () => {
  const top = kitchen.KITCHEN_TYPES.find((t) => t.key === 'empty-top');
  const bot = kitchen.KITCHEN_TYPES.find((t) => t.key === 'empty-bottom');
  assert.ok(top && bot, 'oba typy w KITCHEN_TYPES');
  assert.equal(top.zone, 'wall');
  assert.equal(bot.zone, 'base');
  assert.equal(top.empty, true);
  assert.equal(bot.empty, true);
  assert.equal(top.kind, null);
  assert.equal(bot.kind, null);
  assert.equal(top.w, 300, 'domyślna szerokość górnego 300');
  assert.equal(bot.w, 600, 'domyślna szerokość dolnego 600');
  assert.equal(top.h, 700);
  assert.equal(bot.h, 720);
  assert.ok(top.icon && bot.icon, 'ikony w palecie');
  assert.ok(kitchen.visibleKitchenTypes('wall').some((t) => t.key === 'empty-top'), 'widoczne w palecie górnej');
  assert.ok(kitchen.visibleKitchenTypes('base').some((t) => t.key === 'empty-bottom'), 'widoczne w palecie dolnej');
  assert.ok(kitchen.filterKitchenTypes('puste').some((t) => t.key === 'empty-top'), 'szukajka: puste (górne)');
  assert.ok(kitchen.filterKitchenTypes('puste').some((t) => t.key === 'empty-bottom'), 'szukajka: puste (dolne)');
  // i18n PL
  i18n.setLang('pl');
  assert.equal(i18n.t('kt.type.emptyTop'), 'Puste miejsce górne');
  assert.equal(i18n.t('kt.type.emptyBottom'), 'Puste miejsce dolne');
  assert.equal(i18n.t('kt.short.emptyTop'), 'Puste górne');
  assert.equal(i18n.t('kt.short.emptyBottom'), 'Puste dolne');
  assert.equal(i18n.t('kt.emptySpace'), 'puste miejsce');
  assert.ok(i18n.t('kt.hint.empty').length > 5, 'podpowiedź PL');
  // i18n EN
  i18n.setLang('en');
  assert.equal(i18n.t('kt.type.emptyTop'), 'Empty upper space');
  assert.equal(i18n.t('kt.type.emptyBottom'), 'Empty lower space');
  assert.equal(i18n.t('kt.short.emptyTop'), 'Empty upper');
  assert.equal(i18n.t('kt.short.emptyBottom'), 'Empty lower');
  assert.equal(i18n.t('kt.emptySpace'), 'empty space');
  assert.ok(i18n.t('kt.hint.empty').length > 5, 'podpowiedź EN');
});

test('S717 (2): layout — puste miejsca zajmują szerokość i przesuwają kolejne moduły', () => {
  setup();
  const base1 = mk('base-door', 600);
  const emptyB = mk('empty-bottom', 600);
  const drawers = mk('drawers', 600);
  const wall1 = mk('wall-door', 600);
  const emptyT = mk('empty-top', 300);
  const wall2 = mk('wall-door', 600);
  kitchen.setKitchenRun(makeRun([base1, emptyB, drawers, wall1, emptyT, wall2]));
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.deepEqual(lay.baseItems.map((b) => b.type.key), ['base-door', 'empty-bottom', 'drawers']);
  assert.equal(lay.baseItems[1].empty, true, 'flaga empty na slocie dolnym');
  assert.equal(lay.baseItems[1].width, 600);
  assert.equal(lay.baseItems[1].x0, 600);
  assert.equal(lay.baseItems[1].x1, 1200);
  assert.equal(lay.baseItems[2].x0, 1200, 'szuflady przesunięte o szerokość pustego miejsca');
  assert.equal(lay.baseItems[2].x1, 1800);
  assert.deepEqual(lay.wallItems.map((w) => w.type.key), ['wall-door', 'empty-top', 'wall-door']);
  assert.equal(lay.wallItems[1].empty, true, 'flaga empty na slocie górnym');
  assert.equal(lay.wallItems[1].width, 300);
  assert.equal(lay.wallItems[1].x0, 600);
  assert.equal(lay.wallItems[1].x1, 900);
  assert.equal(lay.wallItems[2].x0, 900, 'druga szafka górna przesunięta o 300');
  assert.equal(lay.upperEnd, 1500);
  // szerokość pustego miejsca można zmienić — kolejne moduły przesuwają się
  const r = kitchen.resizeItemWidth(emptyB.id, 750, { step: 10 });
  assert.equal(r.ok, true);
  assert.equal(r.width, 750);
  const lay2 = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.equal(lay2.baseItems[1].x1, 1350);
  assert.equal(lay2.baseItems[2].x0, 1350);
});

test('S717 (3): projekt 3D/BOM/okucia — puste miejsca nie generują korpusu ani pozycji', () => {
  setup();
  const base1 = mk('base-door', 600);
  const emptyB = mk('empty-bottom', 600);
  const drawers = mk('drawers', 600);
  const wall1 = mk('wall-door', 600);
  const emptyT = mk('empty-top', 300);
  const wall2 = mk('wall-door', 600);
  kitchen.setKitchenRun(makeRun([base1, emptyB, drawers, wall1, emptyT, wall2]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const groups = (store.state.groups || []).filter((g) => g && g.kitchenRun);
  const itemGroups = groups.filter((g) => g.kitchenItemId);
  assert.ok(!itemGroups.some((g) => g.kitchenItemId === emptyB.id), 'brak grupy 3D dolnego pustego miejsca');
  assert.ok(!itemGroups.some((g) => g.kitchenItemId === emptyT.id), 'brak grupy 3D górnego pustego miejsca');
  assert.deepEqual(itemGroups.map((g) => g.assembly && g.assembly.kind).sort(), ['szafka-kuchenna', 'szafka-wiszaca', 'szafka-wiszaca', 'szuflady-kuchnia'].sort(), 'tylko prawdziwe szafki w 3D');
  const els = store.state.elements || [];
  assert.ok(!els.some((e) => e.groupId && groups.some((g) => g.id === e.groupId && (g.kitchenItemId === emptyB.id || g.kitchenItemId === emptyT.id))), 'brak elementów pustych miejsc');
  // BOM: żadnej pozycji „puste miejsce”
  const b = bom.computeBOM();
  assert.ok(!(b.rows || []).some((row) => /puste|empty/i.test(String(row.name || ''))), 'BOM bez pozycji pustego miejsca');
  assert.ok(!(b.rows || []).some((row) => /^K\d+ · puste/i.test(String(row.name || ''))), 'brak pozycji z nazwą Kx · puste');
  // okucia: zawieszki tylko od 2 prawdziwych szafek wiszących (pusty slot górny nic nie dodaje)
  const susp = (store.state.hardware || []).filter((h) => h && h.kitchenSusp);
  const rowKeys = (b.rows || []).map((row) => String(row.name || '')).sort();
  // kontrola: ten sam ciąg bez pustych miejsc daje identyczną listę pozycji BOM i okuć zawieszeń
  setup();
  kitchen.setKitchenRun(makeRun([mk('base-door', 600), mk('drawers', 600), mk('wall-door', 600), mk('wall-door', 600)]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const baseSusp = (store.state.hardware || []).filter((h) => h && h.kitchenSusp);
  const baseRows = (bom.computeBOM().rows || []).map((row) => String(row.name || '')).sort();
  assert.equal(susp.length, baseSusp.length, 'okucia zawieszeń identyczne jak bez pustych miejsc');
  // cokół jest przerwany na pustym miejscu (2 odcinki zamiast 1), reszta pozycji BOM identyczna
  const nonPlinth = (arr) => arr.filter((n) => n !== 'Cokół');
  assert.equal(rowKeys.filter((n) => n === 'Cokół').length, baseRows.filter((n) => n === 'Cokół').length + 1, 'cokół przerwany na pustym miejscu dolnym');
  assert.deepEqual(nonPlinth(rowKeys), nonPlinth(baseRows), 'BOM (poza podziałem cokołu) identyczny jak bez pustych miejsc');
  // elementy i grupy nie zawierają itemId pustych miejsc
  assert.ok(!groups.some((g) => g.kitchenItemId === emptyB.id || g.kitchenItemId === emptyT.id), 'grupy bez pustych miejsc');
});

test('S717 (4): elewacja 2D — puste pola z etykietą „puste miejsce” i bez korpusu', () => {
  setup();
  const items = [mk('base-door', 600), mk('empty-bottom', 600), mk('drawers', 600), mk('wall-door', 600), mk('empty-top', 300), mk('wall-door', 600)];
  kitchen.setKitchenRun(makeRun(items));
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  const svg = kitchen.buildElevationSVG(lay);
  assert.ok(svg.includes('data-type="empty-bottom"'), 'slot dolny na elewacji');
  assert.ok(svg.includes('data-type="empty-top"'), 'slot górny na elewacji');
  assert.ok(svg.includes('data-empty="1"'), 'oznaczenie pustego pola');
  assert.ok(/class="kt-item kt-empty"/.test(svg), 'klasa kt-empty');
  assert.ok(svg.includes('puste miejsce'), 'etykieta „puste miejsce”');
  assert.ok(/stroke-dasharray/.test(svg), 'obrys przerywany');
});

test('S717 (5): upperOffset ukryty w UI dla nowych ciągów, działa dla zapisanych (legacy)', () => {
  // nowy projekt: domyślny ciąg ltr -> pole upperOffset nie renderowane
  setup();
  const fresh = kitchen.ensureKitchenRun();
  assert.equal(fresh.wallOrder, 'ltr');
  const htmlNew = fs.readFileSync('public/js/kitchen/kitchen-ui.js', 'utf8');
  assert.ok(htmlNew.includes("if (run.wallOrder !== 'ltr') s += fieldRow(T('kt.upperOffset')"), 'pole upperOffset tylko dla legacy');
  // stary zapisany ciąg z upperOffset > 0 nadal działa w układzie
  setup();
  kitchen.setKitchenRun({ id: 'legacy', wall: 'back', wallLength: 3960, offset: 0, upperOffset: 600, ceilingHeight: 2500, items: [mk('wall-door', 600)], blatMode: 'pieces', wallOrder: 'legacy' });
  const layLeg = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.equal(kitchen.getKitchenRun().upperOffset, 600);
  assert.equal(layLeg.wallItems[0].x0, 600, 'legacy: górna szafka startuje na 600 mm jak wcześniej');
});
