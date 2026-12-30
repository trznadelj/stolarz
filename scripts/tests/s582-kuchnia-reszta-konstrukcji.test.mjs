// S582: kuchnia — reszta konstrukcji po T3b: K-08, K-09, K-10, K-11, K-12, K-13, K-14, K-19.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as drilling from '../../public/js/drilling.js';
import * as pricing from '../../public/js/pricing.js';
import * as shopping from '../../public/js/shopping.js';
import { hardwareSku } from '../../public/js/fitting-skus.js';

function setup(items) {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2500, depth: 3500 });
  store.state.name = 'S582';
  kitchen.setKitchenRun({
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: items || []
  });
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  return store.state;
}
const els = () => store.state.elements || [];
const groupsOf = (kind) => (store.state.groups || []).filter((g) => g && (g.kitchenKind === kind || (g.assembly && g.assembly.kind === kind)));

test('S582 K-08: wysokie szafki kuchenne na nóżkach 100 + cokole, korpus 2000 (100..2100), AGD bez zmian', () => {
  for (const type of ['tall-oven', 'tall-oven-cargo', 'spizarka', 'tall-cargo']) {
    setup([{ id: 't1', type, width: 600, height: 2100, depth: 560 }]);
    const legs = els().filter((e) => e.type === 'leg');
    assert.ok(legs.length >= 4, type + ': nóżki regulowane w 3D (' + legs.length + ')');
    assert.ok(legs.every((l) => l.height === 100), type + ': nóżki 100 mm');
    const cokol = els().find((e) => e.type === 'panel' && /Cokół/i.test(e.name || ''));
    assert.ok(cokol, type + ': listwa cokołowa 100');
    const side = els().find((e) => e.type === 'panel' && /Bok lewy/i.test(e.name || ''));
    assert.ok(side, type + ': bok korpusu');
    assert.equal(side.height, 2000, type + ': korpus 2000 mm (było 2100 na podłodze)');
    assert.equal(side.transform.y + side.height / 2, 2100, type + ': góra korpusu 2100 bez zmian');
    assert.equal(side.transform.y - side.height / 2, 100, type + ': dół korpusu 100 (nóżki/cokół)');
    if (type === 'tall-oven') {
      const ov = els().find((e) => e.appliance === 'oven');
      assert.equal(ov.transform.y, 880, 'piekarnik nadal na 880 mm (bezwzględnie od podłogi)');
      const front = els().find((e) => e.type === 'door' && /dolny/i.test(e.name || ''));
      assert.ok(front && Math.abs((front.transform.y - front.height / 2) - 103) < 0.6, 'dolny front od 103 mm jak szafki dolne');
    }
  }
  // lodówka do zabudowy: zostaje z własną kratką wentylacyjną (bez cokołu pod nią — brak kolizji)
  setup([{ id: 'f1', type: 'fridge', width: 600, height: 2100, depth: 560 }]);
  const cokF = els().find((e) => e.type === 'panel' && /Cokół/i.test(e.name || ''));
  assert.equal(cokF, undefined, 'lodówka: bez listwy cokołowej (ma kratkę wentylacyjną u dołu)');
});

test('S582 K-09/K-10: listwy górne w szafkach noTop (bez szuflad) + wycięcie na rury w szafce pod zlew', () => {
  resetStore(store); i18n.setLang('pl'); store.state.name = 'S582';
  templates.applyTemplate('szafka-pod-zlew', { width: 800, height: 720, depth: 560, materialId: 'm-white18' });
  const sink = store.state.elements;
  const rails = sink.filter((e) => e.type === 'panel' && /Belka (przednia|tylna)/.test(e.name || ''));
  assert.equal(rails.length, 2, 'zlew: 2 listwy górne (przód/tył)');
  assert.ok(rails.every((r) => r.height === 80 && r.thickness === 18), 'listwy 80×18');
  const back = sink.find((e) => e.type === 'panel' && /^Tył/.test(e.name || ''));
  assert.ok(back && Array.isArray(back.cutouts) && back.cutouts.length === 1, 'zlew: wycięcie na rury w plecach');
  assert.equal(back.cutouts[0].type, 'pipe');
  assert.equal(back.cutouts[0].w, 100); assert.equal(back.cutouts[0].d, 100);
  const b = bom.computeBOM();
  assert.ok(b.rows.filter((r) => /Belka (przednia|tylna)/.test(r.name || '')).length === 2, 'BOM: listwy górne zlewu');
  assert.match(b.rows.find((r) => /^Tył/.test(r.name || '')).name, /wycięciem/i, 'BOM: tył z wycięciem na rury');

  // K-10: base-door (bez szuflad) dostaje listwy; szuflady — nie (pełny front/box pod blatem)
  resetStore(store); i18n.setLang('pl'); store.state.name = 'S582';
  templates.applyTemplate('szafka-kuchenna', { width: 600, height: 720, depth: 560, doors: 2, drawers: 0, shelfCount: 1, materialId: 'm-white18' });
  assert.equal(store.state.elements.filter((e) => /Belka (przednia|tylna)/.test(e.name || '')).length, 2, 'base-door: 2 listwy górne');
  resetStore(store); i18n.setLang('pl'); store.state.name = 'S582';
  templates.applyTemplate('szuflady-kuchnia', { width: 600, height: 720, depth: 560, doors: 0, drawers: 4, materialId: 'm-white18' });
  // S592 (K-10): szuflady tez dostaja 2 poziome trawersy pod blatem (top drawer box nizej)
  const drRails = store.state.elements.filter((e) => /Belka (przednia|tylna)/.test(e.name || ''));
  assert.equal(drRails.length, 2, 'szuflady: 2 poziome listwy gorne');
  assert.ok(drRails.every((r) => Math.abs((r.transform.rx || 0) + Math.PI / 2) < 1e-6 && r.height === 80 && r.thickness === 18), 'listwy 80 gleb. x 18 gr. (rx=-90)');
});

test('S582 K-11: szafki wiszące mają korpus 332 mm + front 18 = 350 mm standard (było 320)', () => {
  for (const key of ['wall-door', 'wall-drawers', 'wall-glass', 'wall-narrow-150', 'wall-narrow-300']) {
    const tp = kitchen.KITCHEN_TYPES.find((t) => t.key === key);
    assert.ok(tp, key);
    assert.equal(tp.d, 332, key + ': głębokość korpusu 332');
  }
  assert.equal(templates.getTemplate('szafka-wiszaca').defaults.depth, 332, 'szablon szafka-wiszaca: 332');
  assert.equal(kitchen.KITCHEN_TYPES.find((t) => t.key === 'hood').d, 300, 'okap zostaje 300 (płytszy świadomie)');
  setup([{ id: 'w1', type: 'wall-door', width: 600, height: 700, depth: 332 }]);
  const side = els().find((e) => e.type === 'panel' && /Bok lewy/i.test(e.name || ''));
  assert.equal(side.width, 332, 'bok szafki wiszącej 332 mm');
});

test('S582 K-12: mechanizmy 128×60 mają osobne SKU/ceny (128), a 900 nadal 900', () => {
  const cases128 = [['szafka-narozna-128', 'karuzela34_128', 'karuzela-3-4-128', /128×60/], ['szafka-narozna-128-lemans', 'lemans_128', 'blum-lemans-128', /128×60/], ['szafka-narozna-128-magic', 'magicCorner_128', 'blum-magic-corner-128', /128×60/]];
  for (const [kind, key, sku, re] of cases128) {
    resetStore(store); i18n.setLang('pl'); templates.applyTemplate(kind, {});
    const b = bom.computeBOM();
    assert.ok(b.hardware[key] >= 1, kind + ': BOM ' + key + ' = ' + b.hardware[key]);
    const base = key.replace('_128', '');
    assert.equal(b.hardware[base] || 0, 0, kind + ': brak klucza 900 ' + base);
    assert.ok(pricing.PRICES.hardware[key] > 0, kind + ': cena ' + key);
    assert.equal(hardwareSku(key), sku, kind + ': SKU');
    const html = bom.bomHTML(false);
    assert.match(html, re, kind + ': etykieta 128×60 (nie 900)');
    const shopTxt = shopping.computeShopping().groups.map((gr) => gr.items.map((x) => x.name + ' ' + x.sku).join(' | ')).join(' | ');
    assert.match(shopTxt, re, kind + ': lista zakupów 128×60');
    assert.ok(shopTxt.includes(sku), kind + ': lista zakupów SKU ' + sku);
  }
  // 900: stare klucze i etykiety 900
  resetStore(store); i18n.setLang('pl'); templates.applyTemplate('szafka-narozna', { width: 900, height: 720, depth: 560, mech: 'lemans', materialId: 'm-white18' });
  const b900 = bom.computeBOM();
  assert.equal(b900.hardware.lemans, 1, '900: LeMans 900');
  assert.equal(b900.hardware.lemans_128 || 0, 0, '900: brak klucza 128');
  assert.match(bom.bomHTML(false), /LeMans 900/, '900: etykieta LeMans 900');
});

test('S582 K-13: blat kamienny bez okleiny także w rozkroju/etykietach (noEdgeBands)', () => {
  resetStore(store); i18n.setLang('pl'); store.state.name = 'S582';
  const el = {
    id: store.newId(), type: 'panel', name: 'Blat kamienny', width: 1200, height: 600, thickness: 20,
    materialId: 'm-white18', grain: 0, noEdgeBands: true,
    edgeBanding: { top: true, bottom: true, left: true, right: true },
    transform: { x: 0, y: 900, z: 0, rx: 0, ry: 0, rz: 0 }
  };
  store.state.elements.push(el);
  const panels = cut.collectPanels();
  const p = panels.find((x) => x.elId === el.id);
  assert.ok(p, 'blat w collectPanels');
  assert.equal(p.edgeBanding, null, 'rozkrój: brak okleiny dla noEdgeBands');
  const row = bom.computeBOM().rows.find((r) => r.elId === el.id);
  assert.equal(row.edges, '—', 'BOM: bez okleiny');
  const dxf = cut.cutDXF(cut.computeCutPlan(2800, 2070, 5, null, 10), 2800, 2070);
  assert.ok(dxf.includes(p.code), 'DXF: blat jest w rozkroju');
});

test('S582 K-14: wentylacja nisz AGD — wycięcia wlot/wylot w plecach (fridge 2, piekarnik/tall-oven 1/2), z marginesem 40 mm', () => {
  setup([{ id: 'f1', type: 'fridge', width: 600, height: 2100, depth: 560 }]);
  const backF = els().find((e) => e.type === 'panel' && /^Tył/.test(e.name || ''));
  assert.ok(backF && backF.cutouts && backF.cutouts.length === 2, 'lodówka: 2 wycięcia wentylacyjne (dół+góra)');
  for (const c of backF.cutouts) {
    assert.equal(c.type, 'vent');
    assert.ok(c.front >= 40, 'margines dolny >= 40: ' + c.front);
    assert.ok(c.front + c.d <= backF.height - 40, 'margines górny >= 40');
    assert.ok(c.x - c.w / 2 >= 40 && c.x + c.w / 2 <= backF.width - 40, 'margines boczny >= 40');
  }
  setup([{ id: 'o1', type: 'oven', width: 600, height: 720, depth: 560 }]);
  const backO = els().find((e) => e.type === 'panel' && /^Tył/.test(e.name || ''));
  assert.ok(backO && backO.cutouts && backO.cutouts.some((c) => c.type === 'vent'), 'piekarnik pod blatem: wycięcie wentylacyjne');
  setup([{ id: 't1', type: 'tall-oven', width: 600, height: 2100, depth: 560 }]);
  const backT = els().find((e) => e.type === 'panel' && /^Tył/.test(e.name || ''));
  assert.ok(backT && backT.cutouts && backT.cutouts.length === 2, 'słupek AGD: wlot+wylot w plecach');
  const plan = cut.computeCutPlan(2800, 2070, 5, null, 10);
  const cutouts = plan.reduce((s, g) => s + g.boards.reduce((s2, b) => s2 + b.placed.reduce((s3, p) => s3 + (p.holes || []).filter((h) => h.type === 'cutout').length, 0), 0), 0);
  assert.ok(cutouts >= 2, 'rozkrój: 2 wycięcia wentylacyjne słupka trafiają do DXF/CNC (' + cutouts + ')');
});

test('S582 K-19: półka nośna pod piekarnikiem ma bolce/wiercenia w BOM (Półka (AGD))', () => {
  setup([{ id: 'o1', type: 'oven', width: 600, height: 720, depth: 560 }]);
  const shelf = els().find((e) => e.ovenShelf);
  assert.ok(shelf, 'półka (AGD) w 3D');
  assert.equal(drilling.isShelfPanel(shelf), true, 'isShelfPanel rozpoznaje Półka (AGD)');
  const b = bom.computeBOM();
  assert.ok(b.hardware.shelfPin >= 4, 'BOM: 4 bolce podpółkowe na półkę AGD: ' + b.hardware.shelfPin);
  assert.ok(b.hardware.confirmat >= 16, 'BOM: konfirmaty korpusu+szuflady nadal 16: ' + b.hardware.confirmat);
  const dm = drilling.computeDrilling(els(), null, { groups: store.state.groups });
  const side = els().find((e) => e.type === 'panel' && /Bok lewy/i.test(e.name || ''));
  const holes = (dm[side.id] && dm[side.id].whole) || [];
  const shelfBottomLocal = shelf.transform.y - shelf.thickness / 2 - side.transform.y + side.height / 2;
  const pins = holes.filter((h) => h.type === 'system32' && Math.abs(h.y - shelfBottomLocal) < 1.1);
  assert.ok(pins.length >= 1, 'wiercenia: otwory pod bolce na wysokości spodu półki AGD (' + shelfBottomLocal.toFixed(1) + ')');
});
