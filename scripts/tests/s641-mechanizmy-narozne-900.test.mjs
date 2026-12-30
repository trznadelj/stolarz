// S641: rzeczywiste mechanizmy narożne 900×900 — karuzela 3/4 okrągła, LeMans, Magic Corner:
// wymiary konstrukcyjne, kosze/półki w 3D, własne SKU i ceny (BOM/okucia/wycena), dobór w kreatorze kuchni.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as bom from '../../public/js/bom.js';
import * as shopping from '../../public/js/shopping.js';
import * as pricing from '../../public/js/pricing.js';
import * as drc from '../../public/js/drc.js';
import * as i18n from '../../public/js/i18n.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { hardwareSku } from '../../public/js/fitting-skus.js';
import { CORNER900_SPECS, corner900Spec, corner900Sku, corner900HardwareKey, corner900Dims } from '../../public/js/corner-mechanisms-900.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const mkRun = (id, wall, wallLength, items) => ({ id, wall, wallLength, offset: 0, upperOffset: 0, alignEnd: false, ceilingHeight: 2500, items: items || [] });
function setup(run) {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  store.setRoom({ width: 3000, height: 2500, depth: 4000 });
  kitchen.setKitchenRun(run);
}
const groupOf = (kind) => (store.state.groups || []).find((g) => g && g.kitchenRun && g.kitchenKind === kind) || null;
const elsIn = (g) => (store.state.elements || []).filter((e) => e.groupId === g.id);
function meshInfo(el) {
  const g = new THREE.Group();
  applianceGroup(el, g);
  const out = { meshes: 0, post: 0, trays: [], baskets: [] };
  g.traverse((o) => {
    if (!o.isMesh) return;
    out.meshes++;
    if (o.userData.carouselPost || o.userData.lemansPost || o.userData.magicPost) out.post++;
    if (o.userData.carouselTray) out.trays.push(o.userData.carouselTray);
    if (o.userData.carouselBasket || o.userData.lemansBasket || o.userData.magicBasket) out.baskets.push(o.userData.carouselBasket || o.userData.lemansBasket || o.userData.magicBasket);
  });
  out.trays.sort((a, b) => a - b);
  return out;
}

test('S641-1: specyfikacje mechanizmów 900 — wymiary, SKU, normalizacja', () => {
  assert.deepEqual(Object.keys(CORNER900_SPECS).sort(), ['karuzela', 'lemans', 'magic']);
  assert.equal(corner900Sku('karuzela'), 'karuzela-3-4');
  assert.equal(corner900Sku('lemans'), 'blum-lemans');
  assert.equal(corner900Sku('magic'), 'blum-magic-corner');
  assert.equal(corner900HardwareKey('karuzela'), 'karuzela34');
  assert.equal(corner900HardwareKey('lemans'), 'lemans');
  assert.equal(corner900HardwareKey('magic'), 'magicCorner');
  assert.equal(corner900Sku('none'), '');
  assert.equal(corner900Spec('none'), null);
  assert.equal(corner900Spec('magic-corner').id, 'magic', 'alias magic-corner');

  const k = corner900Dims('karuzela', { armA: 900, armB: 900, height: 720, thickness: 18 });
  assert.equal(k.mech, 'karuzela');
  assert.equal(k.sku, 'karuzela-3-4');
  assert.equal(k.trays, 2, '2 półki obrotowe');
  assert.equal(k.trayThickness, 16);
  assert.equal(k.postDia, 140, 'słupek centralny Ø140');
  assert.ok(k.trayRadius >= 380 && k.trayRadius <= 420, 'promień półki 3/4 ok. 400: ' + k.trayRadius);
  assert.equal(k.trayDia, 2 * k.trayRadius);
  assert.ok(k.trayDia > 0.8 * 900, 'średnica półki ~810 mm mieści się w 900×900: ' + k.trayDia);
  assert.equal(k.openAngle, 70, 'obrót 70°');
  assert.ok(k.trayHeight > 500 && k.trayHeight <= 624);

  const l = corner900Dims('lemans', { armA: 900, armB: 900, height: 720, thickness: 18 });
  assert.equal(l.sku, 'blum-lemans');
  assert.equal(l.levels, 2, '2 poziomy koszy');
  assert.ok(l.basketW >= 380 && l.basketW <= 430, 'szerokość kosza ~415: ' + l.basketW);
  assert.ok(l.basketD >= 380 && l.basketD <= 430, 'głębokość kosza ~420: ' + l.basketD);
  assert.equal(l.basketH, 150);
  assert.equal(l.travel, 420, 'wysuw 420 mm');
  assert.equal(l.openAngle, 100, 'obrót 100°');
  assert.equal(l.postDia, 34);
  assert.ok(l.basketW <= l.clearA && l.basketD <= l.clearB, 'kosz mieści się w korpusie');

  const m = corner900Dims('magic', { armA: 900, armB: 900, height: 720, thickness: 18 });
  assert.equal(m.sku, 'blum-magic-corner');
  assert.equal(m.openAngle, 90);
  assert.equal(m.travel, 420);
  assert.ok(m.rear.w > 300 && m.rear.d > 300 && m.front.w > 300 && m.front.d > 250, 'kosz tylny i przedni: ' + JSON.stringify([m.rear, m.front]));
  assert.equal(m.rear.levels, 2);
  assert.equal(m.front.levels, 2);
  assert.ok(m.rear.w <= m.clearA && m.rear.d <= m.clearB, 'kosz tylny w korpusie');
  assert.ok(m.front.w <= m.clearA && m.front.d <= m.clearB, 'kosz przedni w korpusie');
  // większa narożna 1000×1000 → proporcjonalnie większe wymiary, nadal w korpusie
  const big = corner900Dims('magic', { armA: 1000, armB: 1000, height: 720, thickness: 18 });
  assert.ok(big.rear.w >= m.rear.w && big.clearA === 964);
});

test('S641-2: generator szafki narożnej 900 — karuzela 3/4 okrągła, LeMans, Magic Corner w 3D', () => {
  // karuzela 3/4 okrągła: słupek Ø140 + 2 półki 3/4 koła (Ø ~812) + kosze
  let els = templates.generateFor('szafka-narozna', { materialId: 'm-sonoma18', armA: 900, armB: 900, height: 720, depth: 560, thickness: 18, mech: 'karuzela', legsOn: false });
  let car = els.find((e) => e.type === 'appliance' && e.appliance === 'carousel');
  assert.ok(car, 'karuzela 3/4 w 3D');
  assert.equal(car.mechSku, 'karuzela-3-4');
  assert.equal(car.mechKey, 'karuzela');
  assert.equal(car.mechAngle, 70);
  assert.equal(car.carouselTrays, 2);
  assert.equal(car.carouselTrayThickness, 16);
  assert.equal(car.carouselPostDia, 140);
  assert.equal(car.carouselRadius, corner900Dims('karuzela', { armA: 900, armB: 900, height: 720, thickness: 18 }).trayRadius);
  assert.equal(car.width, 2 * car.carouselRadius);
  assert.ok(car.width > 760 && car.width <= 864, 'średnica półki w świetle korpusu: ' + car.width);
  let mi = meshInfo(car);
  assert.equal(mi.post, 1, 'słupek centralny');
  assert.deepEqual(mi.trays, [1, 2], '2 półki obrotowe 3/4');
  assert.ok(mi.baskets.length >= 6, 'kosze na półkach: ' + mi.baskets.length);
  assert.ok(mi.meshes >= 14, 'pełna geometria karuzeli: ' + mi.meshes);

  // LeMans: 2 poziomy koszy na ramionach, obrót 100°, wysuw 420
  els = templates.generateFor('szafka-narozna', { materialId: 'm-sonoma18', armA: 900, armB: 900, height: 720, depth: 560, thickness: 18, mech: 'lemans', legsOn: false });
  const lem = els.find((e) => e.type === 'appliance' && e.appliance === 'lemans');
  assert.ok(lem, 'LeMans w 3D');
  assert.equal(lem.mechSku, 'blum-lemans');
  assert.equal(lem.mechAngle, 100);
  assert.equal(lem.mechTravel, 420);
  assert.equal(lem.basketW, 415);
  assert.equal(lem.basketD, 420);
  assert.equal(lem.basketH, 150);
  assert.equal(lem.basketLevels, 2);
  assert.equal(lem.postDia, 34);
  assert.equal(lem.width, 415);
  assert.equal(lem.depth, 420);
  mi = meshInfo(lem);
  assert.equal(mi.post, 1);
  assert.deepEqual(mi.baskets, [1, 2], 'kosze LeMans na 2 poziomach');
  assert.ok(mi.meshes >= 18, 'kosze druciane + ramiona: ' + mi.meshes);

  // Magic Corner: przedni wysuwany + tylny obracający się, wspólna prowadnica
  els = templates.generateFor('szafka-narozna', { materialId: 'm-sonoma18', armA: 900, armB: 900, height: 720, depth: 560, thickness: 18, mech: 'magic', legsOn: false });
  const back = els.find((e) => e.type === 'appliance' && e.appliance === 'magic-corner');
  const front = els.find((e) => e.type === 'appliance' && e.appliance === 'magic-front');
  assert.ok(back && front, 'Magic Corner: 2 kosze');
  assert.equal(back.mechSku, 'blum-magic-corner');
  assert.equal(front.mechSku, 'blum-magic-corner');
  assert.equal(back.mechAngle, 90);
  assert.equal(back.basketLevels, 2);
  assert.equal(front.basketLevels, 2);
  assert.equal(front.cargoTravel, 420);
  assert.equal(front.width, 405);
  assert.ok(back.width >= 300 && back.depth >= 300, 'wymiary kosza tylnego: ' + back.width + '×' + back.depth);
  const mib = meshInfo(back), mif = meshInfo(front);
  assert.equal(mib.post, 1);
  assert.deepEqual(mib.baskets, [1]);
  assert.deepEqual(mif.baskets, [2]);
  assert.ok(mib.meshes >= 10 && mif.meshes >= 10, 'pełne kosze: ' + mib.meshes + '/' + mif.meshes);

  // brak mechanizmu: żadnych elementów mechanizmu
  els = templates.generateFor('szafka-narozna', { materialId: 'm-sonoma18', armA: 900, armB: 900, height: 720, depth: 560, thickness: 18, mech: 'none', legsOn: false });
  assert.equal(els.filter((e) => e.appliance === 'carousel' || e.appliance === 'lemans' || e.appliance === 'magic-corner' || e.appliance === 'magic-front').length, 0, 'mech:none → brak mechanizmu');
});

test('S641-3: BOM / okucia / wycena / lista zakupów — własne SKU i ceny mechanizmów 900', () => {
  const cases = [
    { mech: 'karuzela', hw: 'karuzela34', sku: 'karuzela-3-4', name: /Karuzela 3\/4 900/, shopName: /Karuzela 3\/4/, price: pricing.PRICES.hardware.karuzela34, appliance: 'carousel' },
    { mech: 'lemans', hw: 'lemans', sku: 'blum-lemans', name: /LeMans 900/, shopName: /LeMans/, price: pricing.PRICES.hardware.lemans, appliance: 'lemans' },
    { mech: 'magic', hw: 'magicCorner', sku: 'blum-magic-corner', name: /Magic corner 900/i, shopName: /Magic corner/i, price: pricing.PRICES.hardware.magicCorner, appliance: 'magic-corner' }
  ];
  assert.ok(cases[0].price > 0 && cases[1].price > cases[0].price && cases[2].price > cases[1].price, 'ceny orientacyjne rosnąco: ' + cases.map((c) => c.price).join(' / '));
  for (const c of cases) {
    assert.equal(hardwareSku(c.hw), c.sku, 'SKU mechanizmu 900: ' + c.hw);
    setup(mkRun('r-left', 'left', 3960, [{ id: 'c1', type: 'corner', width: 900, height: 720, depth: 560, armB: 900, mech: c.mech }]));
    kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
    const drcErrs = drc.runDRC().filter((x) => x.kind === 'error' || x.severity === 'error');
    assert.equal(drcErrs.length, 0, 'DRC 0 błędów dla narożnej 900 (' + c.mech + '): ' + drcErrs.slice(0, 2).map((x) => x.code || x.text).join(' | '));
    const g = groupOf('szafka-narozna');
    assert.ok(g, 'grupa narożnej 900 (' + c.mech + ')');
    const els = elsIn(g);
    assert.ok(els.some((e) => e.appliance === c.appliance), 'element mechanizmu w grupie: ' + c.appliance);
    const b = bom.computeBOM();
    assert.equal(b.hardware[c.hw], 1, 'BOM: 1 kpl. ' + c.hw + ' (' + c.mech + ')');
    for (const other of cases) if (other.hw !== c.hw) assert.equal(b.hardware[other.hw] || 0, 0, 'BOM: brak ' + other.hw + ' przy ' + c.mech);
    const hwRow = bom.fittingsList().find((it) => it.key === c.hw);
    assert.ok(hwRow, 'wycena/okucia: pozycja ' + c.hw);
    assert.equal(hwRow.qty, 1);
    assert.equal(hwRow.sku, c.sku, 'okucia: SKU ' + c.sku);
    assert.equal(hwRow.unitPrice, c.price, 'okucia: cena ' + c.price);
    assert.match(hwRow.name, c.name, 'okucia: nazwa ' + hwRow.name);
    assert.ok(hwRow.amount === c.price, 'kwota = cena × 1');
    const html = bom.bomHTML(false);
    assert.ok(html.includes('[SKU: ' + c.sku + ']'), 'BOM HTML: [SKU: ' + c.sku + ']');
    const shopTxt = shopping.computeShopping().groups.map((gr) => gr.items.map((x) => (x.name || '') + ' ' + (x.sku || '')).join(' | ')).join(' | ');
    assert.ok(shopTxt.includes(c.sku), 'lista zakupów: SKU ' + c.sku);
    assert.match(shopTxt, c.shopName, 'lista zakupów: nazwa mechanizmu ' + c.shopName);
  }
});

test('S641: kreator kuchni — dobór mechanizmu dla narożnej 900 + i18n PL/EN', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  for (const k of ['kt.mechHint900Karuzela', 'kt.mechHint900Lemans', 'kt.mechHint900Magic']) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl !== k && en !== k, 'klucz PL/EN: ' + k);
    assert.ok(/900/.test(pl) && /900/.test(en), 'opis mechanizmu 900: ' + k);
  }
  const ui = read('public/js/kitchen/kitchen-ui.js');
  assert.ok(ui.includes('kt-sel-mech') && ui.includes('corner900Spec') && ui.includes('kt-mech900-hint'), 'kreator: wybór mechanizmu 900 + podpowiedź');
  assert.ok(ui.includes("value: 'none'") && ui.includes("value: 'karuzela'") && ui.includes("value: 'lemans'") && ui.includes("value: 'magic'"), 'kreator: 4 opcje (brak / karuzela / LeMans / Magic)');
  assert.ok(ui.includes("tp.kind === 'szafka-narozna'"), 'kreator: sekcja dla szafki narożnej 900');
  const kt = read('public/js/kitchen/kitchen-core.js');
  assert.ok(kt.includes("key: 'corner'") && kt.includes("kind: 'szafka-narozna'"), 'paleta: narożna 900');
  const tpl = read('public/js/templates.js');
  assert.ok(tpl.includes('corner900Dims') && tpl.includes('mechSku: cs.sku'), 'generator: spec 900 → elementy 3D');
  assert.ok(read('public/js/corner-mechanisms-900.js').includes('CORNER900_SPECS'));
  const m3d = read('public/js/corner-mechanisms-900-3d.js');
  assert.ok(m3d.includes('carouselTrays') && m3d.includes('basketW') && m3d.includes('basketLevels') && m3d.includes('carouselRadius'), '3D: wymiary z elementu (moduł corner-mechanisms-900-3d.js)');
  assert.ok(read('public/js/appliances.js').includes('addCornerMechanism900(g, el'), 'appliances.js woła moduł 3D mechanizmów narożnych');
});
