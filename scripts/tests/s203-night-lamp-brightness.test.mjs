// S203: nocna jasność lampek — krzywa percepcji (10% = ledwo widoczna poświata, 50% = nastrojowo, 100% = baza).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import * as THREE from 'three';
import { normalizeCeilingLight, ceilingLightStrips, ceilingLightPoints, ceilingLightColor, ceilingLightAreas, ceilingLightFills } from '../../public/js/ceiling-light.js';
import { sunInfo } from '../../public/js/sun.js';
import { isLampElement, isCurtainElement } from '../../public/js/decorations.js';

const SCENE_SRC = await readFile(new URL('../../public/js/scene.js', import.meta.url), 'utf8');

function sceneConst(name) {
  const m = SCENE_SRC.match(new RegExp('const ' + name + ' = (0x[0-9a-fA-F]+|[0-9.]+);'));
  assert.ok(m, 'scene.js: brak stałej ' + name);
  return Number(m[1]);
}

const ROOM = { width: 4200, height: 2600, depth: 3800 };

function makeHarness(night) {
  const scene = new THREE.Scene();
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x33333a, 0.008);
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.002);
  const dirLight = new THREE.DirectionalLight(0xffffff, 0.02);
  scene.add(hemiLight, ambientLight, dirLight);
  const elements = [
    { id: 'sw1', type: 'appliance', appliance: 'wall-switch', transform: { x: 0, y: 1000, z: 0 } },
    { id: 'kinkiet1', type: 'appliance', appliance: 'wall-lamp', height: 300, lightOn: true, transform: { x: -800, y: 1000, z: 0 } },
    { id: 'kinkiet2', type: 'appliance', appliance: 'wall-lamp', height: 300, lightOn: true, transform: { x: 800, y: 1000, z: 0 } },
    { id: 'lampka1', type: 'model', model: 'lampka.glb', lightOn: true, transform: { x: 0, y: 0, z: -700 } },
    { id: 'sufit1', type: 'model', model: 'lampa-sufitowa.glb', lightOn: true, transform: { x: 0, y: 2400, z: 0 } },
    { id: 'plafon1', type: 'appliance', appliance: 'ceiling-plafond', height: 420, lightOn: true, transform: { x: 1000, y: 2300, z: 500 } }
  ];
  const store = {
    LAMP_BRIGHTNESS_MAX: 2,
    lampBrightness: 1,
    state: { elements },
    sun: { enabled: !night },
    room: ROOM,
    showRoom: true,
    slope: 0,
    ceilingLight: { enabled: false, variant: 'perimeter', color: 'warm', brightness: 75 },
    hooks: { refreshProps() {}, draftSoon() {} },
    setLampBrightness(v) { this.lampBrightness = Math.max(0, Math.min(2, v)); },
    getEl(id) { return this.state.elements.find((e) => e.id === id) || null; }
  };
  const raytrace = { markDirty() {} };
  const a = SCENE_SRC.indexOf('function lampFactor() {');
  const b = SCENE_SRC.indexOf('export function updateRoom() {');
  assert.ok(a > 0 && b > a, 'scene.js: brak bloku lamp');
  const src = SCENE_SRC.slice(a, b).replace(/^export /gm, '');
  const consts = {
    SCREEN_NIGHT_EMISSIVE: sceneConst('SCREEN_NIGHT_EMISSIVE'),
    SCREEN_NIGHT_EMISSIVE_INTENSITY: sceneConst('SCREEN_NIGHT_EMISSIVE_INTENSITY'),
    SCREEN_LIGHT_COLOR: sceneConst('SCREEN_LIGHT_COLOR'),
    SCREEN_LIGHT_BASE: sceneConst('SCREEN_LIGHT_BASE'),
    SCREEN_LIGHT_BASE_PHOTO: sceneConst('SCREEN_LIGHT_BASE_PHOTO'),
    SCREEN_LIGHT_RANGE: sceneConst('SCREEN_LIGHT_RANGE'),
    CEILING_EMISSIVE_DAY: sceneConst('CEILING_EMISSIVE_DAY'),
    CEILING_EMISSIVE_NIGHT: sceneConst('CEILING_EMISSIVE_NIGHT'),
    CEILING_WASH_DAY: sceneConst('CEILING_WASH_DAY'),
    CEILING_WASH_NIGHT: sceneConst('CEILING_WASH_NIGHT'),
    CEILING_LIGHT_FILL_RANGE: sceneConst('CEILING_LIGHT_FILL_RANGE')
  };
  const fn = new Function(
    'THREE', 'store', 'scene', 'hemiLight', 'ambientLight', 'dirLight', 'raytrace', 'isNightNow', 'sunInfo',
    'markShadowsDirty', 'photoreal', 'hdriMode', 'iconMode', 'normalizeCeilingLight', 'ceilingLightStrips', 'ceilingLightPoints', 'ceilingLightAreas', 'ceilingLightFills',
    'ceilingLightColor', 'buildScene', 'updateRoom', 'isLampElement', 'isCurtainElement', 'withLightBusy', 'CEILING_LIGHT_MAX_FILLS', 'ensureRectAreaLightLib', 'sceneBuildIncomplete', 'buildSceneSteps', 'updateNightLightsSteps',
    ...Object.keys(consts),
    src + '\nreturn { lampFactor, lampIntensity, setLampBrightness, applyLampBrightness, updateNightLights, toggleLightsNearSwitch, nightLights: () => nightLightsGroup };'
  )(
    THREE, store, scene, hemiLight, ambientLight, dirLight, raytrace, () => night, sunInfo,
    () => {}, false, false, false, normalizeCeilingLight, ceilingLightStrips, ceilingLightPoints, ceilingLightAreas, ceilingLightFills,
    ceilingLightColor, () => {}, () => {}, isLampElement, isCurtainElement, (fn) => { const r = fn(); if (r && typeof r.next === 'function') { for (const _ of r) {} } }, 2, () => {}, false, function* () { yield; }, function* () { yield; },
    ...Object.values(consts)
  );
  return { fn, store, scene };
}

function lampIntensities(scene) {
  const map = {};
  scene.traverse((o) => {
    if (o.isLight && o.userData.isLampLight) map[o.userData.lampElId || 'fallback'] = o.intensity;
  });
  return map;
}

test('S203: 10% daje ≤ 15% mocy 100% (ledwo widoczna poświata), 50% nastrojowo, 100% baza', () => {
  const h = makeHarness(true);
  h.fn.setLampBrightness(1);
  h.fn.updateNightLights();
  const base = lampIntensities(h.scene);
  const ids = ['kinkiet1', 'kinkiet2', 'lampka1', 'sufit1', 'plafon1'];
  for (const id of ids) assert.ok(base[id] > 0, 'światło lampy ' + id);

  h.fn.setLampBrightness(0.1);
  const at10 = lampIntensities(h.scene);
  for (const id of ids) {
    const ratio = at10[id] / base[id];
    assert.ok(ratio > 0 && ratio <= 0.15, id + ': 10%/' + '100% = ' + ratio + ' (ma być ≤ 0.15)');
    assert.ok(Math.abs(ratio - 0.01) < 1e-9, id + ': 10% → 1% mocy (kwadrat)');
  }

  h.fn.setLampBrightness(0.5);
  const at50 = lampIntensities(h.scene);
  for (const id of ids) {
    const ratio = at50[id] / base[id];
    assert.ok(Math.abs(ratio - 0.25) < 1e-9, id + ': 50% → 25% mocy');
  }

  h.fn.setLampBrightness(1);
  const at100 = lampIntensities(h.scene);
  for (const id of ids) assert.ok(Math.abs(at100[id] - base[id]) < 1e-6, id + ': 100% = baza');

  h.fn.setLampBrightness(2);
  const at200 = lampIntensities(h.scene);
  for (const id of ids) assert.ok(Math.abs(at200[id] - base[id] * 2) < 1e-6, id + ': 200% = 2x baza (bez przepału krzywej)');
});

test('S203: mniej lampek w pokoju (2 kinkiety w sypialni) — każda świeci tak samo, sumarycznie 2x', () => {
  const h = makeHarness(true);
  h.fn.setLampBrightness(0.1);
  h.fn.updateNightLights();
  const at10 = lampIntensities(h.scene);
  assert.equal(at10.kinkiet1, at10.kinkiet2, 'oba kinkiety równe');
  assert.equal(at10.kinkiet1, at10.lampka1, 'kinkiet i lampka mają tę samą bazę i mnożnik');
});

test('S203: włącznik światła (wlacznik-swiatla) włącza/wyłącza kinkiety z tą samą krzywą jasności', () => {
  const h = makeHarness(true);
  h.fn.setLampBrightness(0.1);
  h.fn.updateNightLights();
  assert.ok(lampIntensities(h.scene).kinkiet1 > 0, 'kinkiety świecą');

  h.fn.toggleLightsNearSwitch('sw1', 3000); // wyłącz
  assert.equal(h.store.getEl('kinkiet1').lightOn, false);
  assert.equal(h.store.getEl('kinkiet2').lightOn, false);
  const off = lampIntensities(h.scene);
  assert.equal(off.kinkiet1 || 0, 0, 'wyłączony kinkiet bez światła (S212: światło zostaje z mocą 0)');

  h.fn.toggleLightsNearSwitch('sw1', 3000); // włącz
  assert.equal(h.store.getEl('kinkiet1').lightOn, true);
  assert.equal(h.store.getEl('kinkiet2').lightOn, true);
  const on = lampIntensities(h.scene);
  assert.ok(on.kinkiet1 > 0 && on.kinkiet1 === on.kinkiet2, 'po włączeniu oba kinkiety z tą samą jasnością 10%');
});

test('S203: źródło — krzywa lampFactor poniżej 1 kwadratowa, 0% = 0, brak liniowego 10% → 10%', () => {
  const h = makeHarness(true);
  h.fn.setLampBrightness(0);
  assert.equal(h.fn.lampFactor(), 0);
  h.fn.setLampBrightness(0.1);
  assert.ok(Math.abs(h.fn.lampFactor() - 0.01) < 1e-9);
  h.fn.setLampBrightness(1);
  assert.equal(h.fn.lampFactor(), 1);
});
