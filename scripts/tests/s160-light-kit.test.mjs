// S160: oswietlenie meblowe (Belmeb) - profile LED OPAL, tasmy COB, zasilacze, czujniki, sciemniacze.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as shopping from '../../public/js/shopping.js';
import * as pricing from '../../public/js/pricing.js';
import { hardwareSku } from '../../public/js/fitting-skus.js';
import { tIn, checkI18nParity } from '../../public/js/i18n.js';
import {
  UNDER_LIGHT_TYPES, LIGHT_SENSORS, LIGHT_PSUS, LIGHT_BOM_ITEMS,
  normalizeUnderLightType, normalizeLightSensor, normalizeLightPsu,
  lightKitFromParams, lightKitFromElement, lightSourceProfile, lightingCounts
} from '../../public/js/light-kit.js';
import { addLightFixtureParts, lightProfileFor } from '../../public/js/light-kit-3d.js';
import { resetStore } from './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (rel) => fs.readFileSync(new URL(rel, ROOT), 'utf8');

function wallParams(extra) {
  return Object.assign({ width: 600, height: 700, depth: 320, thickness: 18, shelfCount: 1, doors: 2, drawers: 0, underLight: true }, extra || {});
}
function lightEls(els) { return (els || []).filter((e) => e && e.light); }
function parts(g, name) { const out = []; g.traverse((o) => { if (o.userData && o.userData.lightKitPart === name) out.push(o); }); return out; }

test('S160: opcje oswietlenia, normalizacja i parytet i18n PL/EN', () => {
  assert.deepEqual(UNDER_LIGHT_TYPES.map((x) => x.id), ['none', 'led', 'alu', 'cob']);
  assert.deepEqual(LIGHT_SENSORS.map((x) => x.id), ['none', 'pir', 'touch', 'ir']);
  assert.deepEqual(LIGHT_PSUS.map((x) => x.id), ['none', '30', '60', '100']);
  assert.equal(normalizeUnderLightType(undefined), 'led', 'domyslnie tasma LED jak dotad');
  assert.equal(normalizeUnderLightType('xxx'), 'led');
  assert.equal(normalizeUnderLightType('alu'), 'alu');
  assert.equal(normalizeLightSensor(undefined), 'none');
  assert.equal(normalizeLightSensor('ir'), 'ir');
  assert.equal(normalizeLightPsu(undefined), 'none');
  assert.equal(normalizeLightPsu(60), '60');
  assert.equal(normalizeLightPsu('75'), 'none');
  // stare projekty: brak parametrow => LED; underLight:false => brak
  assert.deepEqual(lightKitFromParams({}), { type: 'led', sensor: 'none', psu: 'none', dimmer: false });
  assert.equal(lightKitFromParams({ underLight: false }).type, 'none');
  assert.equal(lightKitFromParams({ underLightType: 'none' }).type, 'none');
  assert.deepEqual(lightKitFromParams({ underLight: true, underLightType: 'cob', lightSensor: 'pir', lightPsu: '60', lightDimmer: true }),
    { type: 'cob', sensor: 'pir', psu: '60', dimmer: true });
  assert.equal(lightKitFromElement({ type: 'panel' }), null, 'panel bez flagi light nie jest oswietleniem');
  assert.equal(lightKitFromElement({ type: 'panel', light: true }).type, 'led');
  const keys = ['light.type.none', 'light.type.led', 'light.type.alu', 'light.type.cob', 'light.sensor', 'light.sensor.pir', 'light.sensor.touch', 'light.sensor.ir',
    'light.psu', 'light.psu.30', 'light.psu.60', 'light.psu.100', 'light.dimmer', 'a.underLightType', 'n.underLightAlu', 'n.underLightCob',
    'shop.item.ledStrip', 'shop.item.aluProfile', 'shop.item.cobStrip', 'shop.item.psu30', 'shop.item.psu60', 'shop.item.psu100',
    'shop.item.sensorPir', 'shop.item.sensorTouch', 'shop.item.sensorIr', 'shop.item.dimmer'];
  for (const k of keys) {
    assert.notEqual(tIn(k, 'pl'), k, 'PL: ' + k);
    assert.notEqual(tIn(k, 'en'), k, 'EN: ' + k);
  }
  assert.equal(tIn('shop.item.aluProfile', 'pl'), 'Profil LED OPAL (mb)');
  assert.equal(tIn('shop.item.cobStrip', 'pl'), 'Taśma COB (mb)');
  assert.equal(tIn('shop.item.psu60', 'pl'), 'Zasilacz LED 60 W');
  assert.equal(tIn('shop.item.sensorPir', 'pl'), 'Czujnik PIR');
  assert.equal(tIn('shop.item.dimmer', 'pl'), 'Ściemniacz dotykowy');
  assert.notEqual(tIn('shop.item.aluProfile', 'pl'), tIn('shop.item.aluProfile', 'en'));
  const parity = checkI18nParity();
  assert.ok(parity.ok, 'i18n parity PL ' + parity.pl + ' / EN ' + parity.en);
  const propsSrc = read('public/js/props.js');
  for (const id of ['as-underlighttype', 'as-lightsensor', 'as-lightpsu', 'as-lightdimmer']) assert.ok(propsSrc.includes(id), 'props: ' + id);
  assert.ok(!/id="as-underlight"/.test(propsSrc), 'stary checkbox zastapiony selectem typu');
});

test('S160: szablon szafki wiszacej generuje wlasciwy typ oswietlenia', () => {
  resetStore(store);
  store.setState(store.emptyState('S160'));
  const led = lightEls(templates.generateFor('szafka-wiszaca', wallParams({})));
  assert.equal(led.length, 1);
  assert.equal(led[0].light, true);
  assert.equal(led[0].lightScale, 0.35, 'suwak jasnosci: bazowa skala bez zmian');
  assert.equal(led[0].lightKind, 'led');
  assert.equal(led[0].width, 520);

  const alu = lightEls(templates.generateFor('szafka-wiszaca', wallParams({ underLightType: 'alu', lightSensor: 'pir', lightPsu: '60', lightDimmer: true })))[0];
  assert.equal(alu.lightKind, 'alu');
  assert.equal(alu.lightSensor, 'pir');
  assert.equal(alu.lightPsu, '60');
  assert.equal(alu.lightDimmer, true);
  assert.equal(alu.name, tIn('n.underLightAlu', 'pl'));
  assert.equal(alu.lightScale, 0.35);

  const cob = lightEls(templates.generateFor('szafka-wiszaca', wallParams({ underLightType: 'cob' })))[0];
  assert.equal(cob.lightKind, 'cob');
  assert.equal(cob.name, tIn('n.underLightCob', 'pl'));

  assert.equal(lightEls(templates.generateFor('szafka-wiszaca', wallParams({ underLightType: 'none' }))).length, 0, 'brak oswietlenia');
  assert.equal(lightEls(templates.generateFor('szafka-wiszaca', wallParams({ underLight: false }))).length, 0, 'stary przelacznik wylacza');
  assert.equal(lightEls(templates.generateFor('szafka-wiszaca', wallParams({ underLight: false, underLightType: 'cob' }))).length, 0);
});

test('S160: 3D - profil ALU z dyfuzorem, tasma COB, czujnik i sciemniacz', () => {
  const aluEl = { type: 'panel', light: true, lightKind: 'alu', lightSensor: 'pir', lightPsu: '60', lightDimmer: true, width: 520, lightScale: 0.35 };
  const g = new THREE.Group();
  const res = addLightFixtureParts(g, aluEl);
  assert.equal(res.kit.type, 'alu');
  assert.ok(parts(g, 'alu-profile').length === 1, 'listwa ALU');
  const rail = parts(g, 'alu-profile')[0];
  assert.equal(rail.material.metalness >= 0.7, true, 'aluminiowa listwa');
  const diff = parts(g, 'alu-diffuser')[0];
  assert.ok(diff, 'mleczny dyfuzor OPAL');
  assert.equal(diff.userData.isLampMesh, true, 'dyfuzor sterowany suwakiem jasnosci');
  assert.ok(diff.userData.lampBaseEmissive > 0);
  const sensor = parts(g, 'sensor')[0];
  assert.ok(sensor && sensor.userData.sensorKind === 'pir', 'czujnik PIR pod szafka');
  assert.ok(sensor.position.y < 0, 'czujnik pod listwa');
  assert.ok(parts(g, 'dimmer').length === 1, 'panel sciemniacza');
  assert.ok(parts(g, 'dimmer-led').length === 1, 'kontrolka sciemniacza');

  const gc = new THREE.Group();
  addLightFixtureParts(gc, { type: 'panel', light: true, lightKind: 'cob', width: 500, lightScale: 0.35 });
  assert.equal(parts(gc, 'cob-strip').length, 1, 'tasma COB');
  assert.equal(parts(gc, 'alu-profile').length, 0);
  const gl = new THREE.Group();
  addLightFixtureParts(gl, { type: 'panel', light: true, lightKind: 'led', width: 500 });
  assert.equal(gl.children.length, 0, 'zwykla tasma LED bez dodatkowych czesci');

  const pLed = lightProfileFor({ type: 'panel', light: true, lightKind: 'led' });
  const pCob = lightProfileFor({ type: 'panel', light: true, lightKind: 'cob' });
  const pAlu = lightProfileFor({ type: 'panel', light: true, lightKind: 'alu' });
  assert.ok(pCob.intensityMul > pLed.intensityMul, 'COB jasniejsza');
  assert.ok(pCob.emissiveMul > pLed.emissiveMul, 'COB mocniej swieci');
  assert.ok(pCob.warmer && !pLed.warmer, 'COB cieplejsza');
  assert.ok(pCob.light !== pLed.light && pAlu.light !== pLed.light);
  assert.ok(pAlu.intensityMul >= pLed.intensityMul, 'OPAL nie ciemniejszy od LED');

  const sceneSrc = read('public/js/scene.js');
  assert.ok(/addLightFixtureParts\(g, el\)/.test(sceneSrc), 'scena dodaje elementy oswietlenia');
  assert.ok(/prof\.intensityMul/.test(sceneSrc) && /prof\.emissiveMul/.test(sceneSrc), 'scena skaluje swiatlo wg typu');
  assert.ok(/lampBaseEmissive/.test(sceneSrc) && /applyLampBrightness/.test(sceneSrc), 'suwak jasnosci zachowany');
});

test('S160: BOM, ceny, SKU i lista zakupow', () => {
  const hwKeys = LIGHT_BOM_ITEMS.map((x) => x.key);
  for (const k of hwKeys) {
    assert.ok(pricing.PRICES.hardware[k] > 0, 'cena w PRICES.hardware: ' + k);
    assert.ok(hardwareSku(k) && hardwareSku(k) !== k, 'SKU: ' + k);
  }
  assert.equal(hardwareSku('lightAluMb'), 'led-profile-opal');
  assert.equal(hardwareSku('lightPsu60'), 'led-psu-60w');
  assert.equal(hardwareSku('lightSensorPir'), 'sensor-pir');
  assert.equal(hardwareSku('lightDimmer'), 'dimmer-touch');

  resetStore(store);
  const st = store.emptyState('S160');
  st.elements = [
    { id: 'l1', type: 'panel', light: true, groupId: 'g1', width: 1000, height: 18, thickness: 20, lightKind: 'alu', lightSensor: 'pir', lightPsu: '60', lightDimmer: true, transform: {} },
    { id: 'l1b', type: 'panel', light: true, groupId: 'g1', width: 1000, height: 18, thickness: 20, lightKind: 'alu', lightSensor: 'pir', lightPsu: '60', lightDimmer: true, transform: {} },
    { id: 'l2', type: 'panel', light: true, groupId: 'g2', width: 600, height: 16, thickness: 14, lightKind: 'cob', lightSensor: 'touch', lightPsu: '30', transform: {} },
    { id: 'l3', type: 'panel', light: true, groupId: 'g3', width: 800, height: 16, thickness: 14, lightKind: 'led', lightSensor: 'ir', lightPsu: '100', transform: {} }
  ];
  st.groups = [];
  store.setState(st);

  const counts = lightingCounts(st.elements);
  assert.equal(counts.lightAluMb, 2);
  assert.equal(counts.lightLedMb, 2.8, 'tasma LED w profilu ALU + zwykla tasma');
  assert.equal(counts.lightCobMb, 0.6);
  assert.equal(counts.lightPsu60, 1, 'zasilacz raz na mebel');
  assert.equal(counts.lightPsu30, 1);
  assert.equal(counts.lightPsu100, 1);
  assert.equal(counts.lightSensorPir, 1);
  assert.equal(counts.lightSensorTouch, 1);
  assert.equal(counts.lightSensorIr, 1);
  assert.equal(counts.lightDimmer, 1);

  const b = bom.computeBOM();
  assert.equal(b.hardware.lightAluMb, 2);
  assert.equal(b.hardware.lightCobMb, 0.6);
  assert.equal(b.hardware.lightPsu60, 1);
  assert.equal(b.hardware.lightSensorPir, 1);
  assert.equal(b.hardware.lightDimmer, 1);

  const tot = bom.pricingTotals();
  const byName = (frag) => tot.fitItems.find((it) => it.name.indexOf(frag) >= 0);
  assert.ok(byName('Profil LED OPAL (mb)'), 'wycena: profil OPAL');
  assert.ok(byName('Taśma COB (mb)'), 'wycena: tasma COB');
  assert.ok(byName('Zasilacz LED 60 W'), 'wycena: zasilacz 60 W');
  assert.ok(byName('Czujnik PIR'), 'wycena: czujnik PIR');
  assert.ok(byName('Ściemniacz dotykowy'), 'wycena: sciemniacz');
  const expected = 2 * pricing.PRICES.hardware.lightAluMb + 2.8 * pricing.PRICES.hardware.lightLedMb + 0.6 * pricing.PRICES.hardware.lightCobMb
    + pricing.PRICES.hardware.lightPsu60 + pricing.PRICES.hardware.lightPsu30 + pricing.PRICES.hardware.lightPsu100
    + pricing.PRICES.hardware.lightSensorPir + pricing.PRICES.hardware.lightSensorTouch + pricing.PRICES.hardware.lightSensorIr + pricing.PRICES.hardware.lightDimmer;
  const lightSum = tot.fitItems.filter((it) => /^light/.test(it.key)).reduce((s, it) => s + it.amount, 0);
  assert.ok(Math.abs(lightSum - expected) < 0.05, 'suma pozycji oswietlenia w wycenie: ' + lightSum + ' vs ' + expected);
  assert.ok(tot.fittingCost >= expected - 0.01, 'koszt okuć zawiera oswietlenie');

  const shop = shopping.computeShopping();
  const items = shop.groups.reduce((a, g) => a.concat(g.items), []);
  assert.ok(items.some((it) => it.name === 'Profil LED OPAL (mb)' && it.sku === 'led-profile-opal' && it.unit === 'mb' && it.qty === 2), 'lista zakupow: profil OPAL');
  assert.ok(items.some((it) => it.name === 'Taśma COB (mb)' && it.sku === 'cob-strip-24v'), 'lista zakupow: tasma COB');
  assert.ok(items.some((it) => it.name === 'Zasilacz LED 60 W' && it.sku === 'led-psu-60w' && it.qty === 1), 'lista zakupow: zasilacz 60 W');
  assert.ok(items.some((it) => it.name === 'Czujnik PIR' && it.sku === 'sensor-pir'), 'lista zakupow: czujnik PIR');
  assert.ok(items.some((it) => it.name === 'Ściemniacz dotykowy' && it.sku === 'dimmer-touch'), 'lista zakupow: sciemniacz');
  const shopSrc = read('public/js/shopping.js');
  assert.ok(/LIGHT_BOM_ITEMS/.test(shopSrc), 'shopping.js korzysta z LIGHT_BOM_ITEMS');
  const storeSrc = read('public/js/store.js');
  assert.ok(storeSrc.includes('lightDimmer') || storeSrc.includes('lightAluMb'), 'store: nazwy oswietlenia w HW_NAMES');
});
