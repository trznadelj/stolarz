import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as bom from '../../public/js/bom.js';
import * as pricing from '../../public/js/pricing.js';
import * as drc from '../../public/js/drc.js';
import * as shopping from '../../public/js/shopping.js';
import * as i18n from '../../public/js/i18n.js';
import { normalizeLift, liftStrutCount, liftPriceKey, liftFrontCount, AVENTOS_INFO } from '../../public/js/aventos.js';
import { resetStore, resetStorage } from './helpers.mjs';

function setupKitchen(items, wall) {
  resetStore(store);
  resetStorage();
  pricing.resetPriceOverrides();
  i18n.setLang('pl');
  const W = 5200;
  store.setRoom({ width: W, height: 2500, depth: W });
  store.setOpenings([]);
  const run = {
    wall: wall || 'back', wallLength: W, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-sonoma18', bodyMaterial: 'm-sonoma18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: items.map((it, i) => Object.assign({ id: 'k' + (i + 1) + '-' + it.type, depth: it.depth || 320, height: it.height || 700 }, it))
  };
  kitchen.setKitchenRun(run);
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  return { run };
}

function doorsOf() {
  return store.state.elements.filter((e) => e.type === 'door');
}

test('S158: normalizacja i definicje podnosnikow Aventos HK/HL/HF', () => {
  assert.equal(normalizeLift('hk'), 'hk');
  assert.equal(normalizeLift('HL'), 'hl');
  assert.equal(normalizeLift('aventos-hf'), 'hf');
  assert.equal(normalizeLift(''), '');
  assert.equal(normalizeLift('brak'), '');
  assert.equal(liftFrontCount('hk'), 1);
  assert.equal(liftFrontCount('hl'), 1);
  assert.equal(liftFrontCount('hf'), 2);
  assert.equal(liftStrutCount('hk', 600), 2);
  assert.equal(liftStrutCount('hl', 900), 2);
  assert.equal(liftStrutCount('hl', 1000), 4);
  assert.equal(liftPriceKey('hk'), 'aventosHk');
  assert.equal(liftPriceKey('hl'), 'aventosHl');
  assert.equal(liftPriceKey('hf'), 'aventosHf');
  assert.equal(AVENTOS_INFO.hf.fronts, 2);
  assert.ok(pricing.PRICES.hardware.aventosHk > 0);
  assert.ok(pricing.PRICES.hardware.aventosHl > pricing.PRICES.hardware.aventosHk);
  assert.ok(pricing.PRICES.hardware.aventosHf > pricing.PRICES.hardware.aventosHl);
  assert.ok(pricing.PRICES.hardware.liftStrut > 0);
  assert.ok(pricing.PRICES.hardware.flapHinge > 0);
});

test('S158: szablon szafka-wiszaca z lift HK/HL/HF - fronty klapowe, brak zwyklych zawiasow', () => {
  const tpl = templates.getTemplate('szafka-wiszaca');
  assert.ok('lift' in tpl.defaults, 'szablon szafka-wiszaca ma parametr lift');

  const hk = templates.generateFor('szafka-wiszaca', Object.assign({}, tpl.defaults, { materialId: 'm-oak-natural18', width: 600, height: 700, depth: 320, lift: 'hk' }));
  const hkDoors = hk.filter((e) => e.type === 'door');
  assert.equal(hkDoors.length, 1, 'HK: jedna klapa na cala szerokosc');
  assert.equal(hkDoors[0].doorType, 'flap', 'HK: front uchylny (animacja w gore)');
  assert.equal(hkDoors[0].hingeType, 'flap');
  assert.equal(hkDoors[0].liftType, 'hk');
  assert.equal(hkDoors[0].hingeCount, 2);

  const hl = templates.generateFor('szafka-wiszaca', Object.assign({}, tpl.defaults, { materialId: 'm-oak-natural18', width: 1000, height: 700, depth: 320, lift: 'hl' }));
  const hlDoors = hl.filter((e) => e.type === 'door');
  assert.equal(hlDoors.length, 1);
  assert.equal(hlDoors[0].doorType, 'flap');
  assert.equal(hlDoors[0].liftType, 'hl');
  assert.equal(hlDoors[0].hingeType, 'flap');

  const hf = templates.generateFor('szafka-wiszaca', Object.assign({}, tpl.defaults, { materialId: 'm-oak-natural18', width: 900, height: 700, depth: 320, lift: 'hf' }));
  const hfDoors = hf.filter((e) => e.type === 'door');
  assert.equal(hfDoors.length, 2, 'HF: uchylno-skladany - 2 fronty');
  hfDoors.forEach((d) => {
    assert.equal(d.doorType, 'flap');
    assert.equal(d.hingeType, 'flap');
    assert.equal(d.liftType, 'hf');
    assert.equal(d.hingeCount, 2);
    assert.ok(d.width > 800, 'fronty HF na cala szerokosc');
  });
  const hfH = hfDoors.map((d) => d.height).sort((a, b) => b - a);
  assert.ok(hfH[0] > hfH[1] && hfH[0] + hfH[1] > 650 && hfH[0] + hfH[1] < 700, 'HF: dwa fronty dziela wysokosc klapy');

  // Bez podnosnika: zwykle drzwi (2 skrzydla, bez typu flap) - zgodnosc wstecz.
  const plain = templates.generateFor('szafka-wiszaca', Object.assign({}, tpl.defaults, { materialId: 'm-oak-natural18', width: 600, height: 700, depth: 320 }));
  const plainDoors = plain.filter((e) => e.type === 'door');
  assert.equal(plainDoors.length, 2);
  assert.ok(plainDoors.every((d) => d.doorType !== 'flap' && d.hingeType !== 'flap'));
});

test('S158: kreator kuchni - podnosnik na szafce gornej generuje klape i wpisuje sie w BOM', () => {
  assert.equal(kitchen.liftCapable({ kind: 'szafka-wiszaca', front: 'doors' }), true);
  assert.equal(kitchen.liftCapable({ kind: 'szafka-wiszaca', front: 'drawers' }), false);
  assert.equal(kitchen.itemDoors({ lift: 'hf', doors: 2 }, { kind: 'szafka-wiszaca' }), 1);
  assert.equal(kitchen.itemLift({ lift: 'HL' }), 'hl');

  // HK 600
  setupKitchen([{ type: 'wall-door', width: 600, height: 700, lift: 'hk', doors: 2 }]);
  let ds = doorsOf();
  assert.equal(ds.length, 1);
  assert.equal(ds[0].doorType, 'flap');
  assert.equal(ds[0].liftType, 'hk');
  let b = bom.computeBOM();
  assert.equal(b.hardware.aventosHk, 1, '1 kpl. Aventos HK');
  assert.equal(b.hardware.liftStrut, 2, '2 silowniki dla 600 mm');
  assert.equal(b.hardware.flapHinge, 2, '2 zawiasy klapowe');
  assert.equal(b.hardware.hinge, 0, 'brak zwyklych zawiasow 35 mm');
  assert.equal(b.hardware.gasLift, 0, 'bez podwojnego liczenia silownikow gazowych');

  // HF 600: dwa fronty, ale komplet podnosnika i silowniki liczone raz na szafke
  setupKitchen([{ type: 'wall-door', width: 600, height: 700, lift: 'hf', doors: 2 }]);
  ds = doorsOf();
  assert.equal(ds.length, 2);
  assert.ok(ds.every((d) => d.doorType === 'flap' && d.liftType === 'hf'));
  b = bom.computeBOM();
  assert.equal(b.hardware.aventosHf, 1, 'HF: komplet raz na szafke');
  assert.equal(b.hardware.liftStrut, 2);
  assert.equal(b.hardware.flapHinge, 4, 'HF: 4 zawiasy klapowe (2 na front)');
  assert.equal(b.hardware.hinge, 0);

  // HL 1000: szersza szafka -> 4 silowniki wg szerokosci
  setupKitchen([{ type: 'wall-door', width: 1000, height: 700, lift: 'hl', doors: 2 }]);
  b = bom.computeBOM();
  assert.equal(b.hardware.aventosHl, 1);
  assert.equal(b.hardware.liftStrut, 4);
  assert.equal(b.hardware.flapHinge, 2);
});

test('S158: wycena i lista zakupow - pozycje Podnosnik Aventos, Silownik, Zawias klapowy', () => {
  setupKitchen([{ type: 'wall-door', width: 600, height: 700, lift: 'hk', doors: 2 }]);
  const totals = bom.pricingTotals();
  const byKey = new Map(totals.fitItems.filter((f) => f.key).map((f) => [f.key, f]));
  const kit = byKey.get('aventosHk');
  const strut = byKey.get('liftStrut');
  const hinge = byKey.get('flapHinge');
  assert.ok(kit && strut && hinge, 'brak pozycji Aventos w wycenie');
  assert.equal(kit.unitPrice, pricing.PRICES.hardware.aventosHk);
  assert.equal(kit.qty, 1);
  assert.equal(kit.unit, i18n.t('shop.unit.set'));
  assert.ok(kit.name.indexOf('Aventos HK') >= 0 && kit.name.indexOf('Podno') >= 0, kit.name);
  assert.equal(strut.qty, 2);
  assert.equal(strut.unitPrice, pricing.PRICES.hardware.liftStrut);
  assert.equal(strut.unit, i18n.t('shop.unit.pcs'));
  assert.equal(hinge.qty, 2);
  assert.equal(hinge.unitPrice, pricing.PRICES.hardware.flapHinge);
  assert.ok(hinge.name.indexOf('Zawias') >= 0, hinge.name);
  assert.equal(byKey.has('hinge'), false, 'brak pozycji zwyklego zawiasu dla klapy');
  const sum = kit.amount + strut.amount + hinge.amount;
  assert.equal(Math.round(sum * 100) / 100, Math.round((90 + 2 * 40 + 2 * 15) * 100) / 100);

  const shop = shopping.computeShopping();
  const items = shop.groups.reduce((s, g) => s.concat(g.items), []);
  assert.ok(items.some((it) => /Aventos HK/.test(it.name) && it.unitPrice === pricing.PRICES.hardware.aventosHk));
  assert.ok(items.some((it) => /Siłownik Aventos/.test(it.name) && it.qty === 2));
  assert.ok(items.some((it) => it.name.includes('Zawias środkowy/klapowy') && it.qty === 2));

  // BOM HTML/tekst pokazuja nowe okucia
  const html = bom.bomHTML(false);
  assert.ok(html.includes(i18n.t('hw.aventosHk')) || html.includes('Aventos HK'), 'BOM HTML bez Aventos');
  assert.ok(html.includes(i18n.t('hw.flapHinge')) || html.includes('Zawias klapowy'), 'BOM HTML bez zawiasu klapowego');
});

test('S158: DRC nie zglasza braku zawiasow 35 mm ani zbyt szerokiego skrzydla dla klapy', () => {
  setupKitchen([{ type: 'wall-door', width: 1000, height: 900, lift: 'hl', doors: 2 }]);
  const ds = doorsOf();
  assert.equal(ds.length, 1);
  assert.equal(ds[0].doorType, 'flap');
  const issues = drc.runDRC();
  const bad = issues.filter((i) => {
    const txt = String(i.text || '');
    return txt.indexOf(i18n.t('drc.hingesNeeded')) === 0 || txt.indexOf(i18n.t('drc.doorWide')) === 0;
  });
  assert.deepEqual(bad, [], 'klapa nie wymaga zawiasow 35 mm / 3 zawiasow: ' + JSON.stringify(bad));
});

test('S158: elewacja kuchni 2D pokazuje podnosnik Aventos przy szafce', () => {
  const { run } = setupKitchen([{ type: 'wall-door', width: 600, height: 700, lift: 'hk', doors: 2 }]);
  const svg = kitchen.buildElevationSVG(kitchen.computeLayout(run));
  assert.ok(svg.includes('Aventos HK'), 'brak oznaczenia Aventos HK w elewacji');
  assert.ok(svg.includes('data-type="wall-door"'));
});
