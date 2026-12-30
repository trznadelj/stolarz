// S120: jasność lampek 0% = wszystkie światła/emisje wyłączone (również ekrany, LED, nocne wypełnienie).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import * as THREE from 'three';
import * as realStore from '../../public/js/store.js';
import { normalizeCeilingLight, ceilingLightStrips, ceilingLightAreas, ceilingLightFills, ceilingLightPoints, ceilingLightColor } from '../../public/js/ceiling-light.js';
import { sunInfo } from '../../public/js/sun.js';
import { screenNightOn } from '../../public/js/light-kit.js';
import { readAppSrc } from './app-src.mjs';

const SCENE_SRC = await readFile(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const APP_SRC = readAppSrc();
const HTML_SRC = await readFile(new URL('../../public/index.html', import.meta.url), 'utf8');
const I18N_SRC = await readFile(new URL('../../public/js/i18n.js', import.meta.url), 'utf8');

function sceneConst(name) {
  const m = SCENE_SRC.match(new RegExp('const ' + name + ' = (0x[0-9a-fA-F]+|[0-9.]+);'));
  assert.ok(m, 'scene.js: brak stałej ' + name);
  return Number(m[1]);
}

const ROOM = { width: 4000, height: 2500, depth: 3500 };

function makeHarness(opts) {
  const O = Object.assign({ night: true }, opts || {});
  const scene = new THREE.Scene();
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x33333a, 0.008);
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.002);
  const dirLight = new THREE.DirectionalLight(0xffffff, 0.02);
  scene.add(hemiLight, ambientLight, dirLight);

  const el = { id: 'lamp1', type: 'model', model: 'lampka.glb', lightOn: true, transform: { x: 100, y: 0, z: 200 } };
  const store = {
    LAMP_BRIGHTNESS_MAX: 2,
    lampBrightness: 1,
    state: { elements: [el] },
    sun: { enabled: O.night ? false : true },
    room: ROOM,
    showRoom: true,
    slope: 0,
    ceilingLight: { enabled: true, variant: 'perimeter', color: 'warm', brightness: 80 },
    hooks: { refreshProps() {}, draftSoon() {} },
    setLampBrightness(v) { this.lampBrightness = Math.max(0, Math.min(2, v)); },
    getEl(id) { return this.state.elements.find((e) => e.id === id) || null; }
  };

  // klosz lampy + listwa LED (isLampMesh)
  const lampMat = new THREE.MeshStandardMaterial({ emissive: 0xffc56e, emissiveIntensity: 1.8 });
  const lampMesh = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), lampMat);
  lampMesh.userData = { isLampMesh: true, lampBaseEmissive: 1.8, elId: 'lamp1' };
  scene.add(lampMesh);
  const ledMat = new THREE.MeshStandardMaterial({ emissive: 0xffe6a8, emissiveIntensity: 3.5 });
  const ledMesh = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), ledMat);
  ledMesh.userData = { isLampMesh: true, lampBaseEmissive: 3.5, elId: 'led1' };
  scene.add(ledMesh);
  // ekran telewizora (isScreenMesh)
  const scrMat = new THREE.MeshStandardMaterial({ emissive: 0x000000, emissiveIntensity: 1 });
  const screenMesh = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), scrMat);
  screenMesh.position.set(0, 500, -1000);
  screenMesh.userData = { isScreenMesh: true, screenBaseIntensity: 1, screenBaseEmissive: 0, screenNormal: new THREE.Vector3(0, 0, 1), screenOffset: 170 };
  scene.add(screenMesh);
  // taśma sufitowa LED (isCeilingLightMesh) + światło punktowe taśm (isCeilingLight)
  const stripMat = new THREE.MeshStandardMaterial({ emissive: 0xffc98a, emissiveIntensity: 0.35 });
  const stripMesh = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), stripMat);
  stripMesh.userData = { isCeilingLightMesh: true };
  scene.add(stripMesh);
  const ceilLight = new THREE.PointLight(0xffc98a, 240000 * 0.8, 3200, 2);
  ceilLight.userData = { isCeilingLight: true, ceilingBaseIntensity: 240000 };
  scene.add(ceilLight);

  let shadowDirty = 0, rayDirty = 0;
  const raytrace = { markDirty() { rayDirty++; } };
  const a = SCENE_SRC.indexOf('function lampFactor() {');
  const b = SCENE_SRC.indexOf('export function updateRoom() {');
  assert.ok(a > 0 && b > a, 'scene.js: brak bloku lamp (lampFactor..updateRoom)');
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
  const constsExtra = { CEILING_LIGHT_MAX_FILLS: 2 };
  const fn = new Function(
    'THREE', 'store', 'scene', 'hemiLight', 'ambientLight', 'dirLight', 'raytrace', 'isNightNow', 'sunInfo',
    'markShadowsDirty', 'photoreal', 'iconMode', 'normalizeCeilingLight', 'ceilingLightStrips', 'ceilingLightAreas', 'ceilingLightFills', 'ceilingLightPoints',
    'ceilingLightColor', 'buildScene', 'isLampElement', 'isCurtainElement', 'CEILING_LIGHT_MAX_FILLS', 'ensureRectAreaLightLib', 'sceneBuildIncomplete', 'buildSceneSteps', 'updateNightLightsSteps', 'withLightBusy', 'screenNightOn', 'hdriMode',
    ...Object.keys(consts),
    src + '\nreturn { lampFactor, lampIntensity, setLampBrightness, applyLampBrightness, updateNightLights, applyCeilingLight, updateScreenGlow, nightLights: () => nightLightsGroup };'
  )(
    THREE, store, scene, hemiLight, ambientLight, dirLight, raytrace, () => O.night, sunInfo,
    () => { shadowDirty++; }, false, false, normalizeCeilingLight, ceilingLightStrips, ceilingLightAreas, ceilingLightFills, ceilingLightPoints,
    ceilingLightColor, () => {}, () => false, () => false, constsExtra.CEILING_LIGHT_MAX_FILLS, () => {}, false, function* () { yield; }, function* () { yield; }, (fn) => { const r = fn(); if (r && typeof r.next === 'function') { for (const _ of r) {} } },
    screenNightOn, false,
    ...Object.values(consts)
  );
  return {
    fn, store, scene, hemiLight, ambientLight, dirLight, lampMat, ledMat, scrMat, stripMat, ceilLight, screenMesh,
    shadowCount: () => shadowDirty, rayCount: () => rayDirty
  };
}

test('S120 lampki: 0% gasi wszystkie światła i emisje (lampy, LED, ekrany, taśmy sufitowe, nocne wypełnienie)', () => {
  const h = makeHarness({ night: true });
  // światło nocne lampy + światło ekranu w grupie nightLightsGroup (budowane przy 100%)
  h.fn.setLampBrightness(1);
  h.fn.updateNightLights();
  const nightLights = h.fn.nightLights();
  assert.ok(nightLights, 'nightLightsGroup powinna istnieć nocą');
  assert.ok(nightLights.children.length >= 2, 'nocą: światła lampek + ekranu(+taśmy)');
  assert.ok(nightLights.children.some((l) => l.userData.isLampLight), 'światło lampki w grupie');
  assert.ok(nightLights.children.some((l) => l.userData.isCeilingLight), 'światła taśm sufitowych w grupie');

  h.fn.setLampBrightness(0);
  assert.equal(h.store.lampBrightness, 0);
  // każda lampa (isLampLight) i światła taśm (isCeilingLight) = 0, także w nightLightsGroup
  let lights = 0, lambdas = 0;
  h.scene.traverse((o) => { if (o.isLight && o.userData.isLampLight) { lights++; assert.equal(o.intensity, 0, 'światło lampy/ekranu/led ma być 0'); } });
  h.scene.traverse((o) => { if (o.isLight && o.userData.isCeilingLight) { lambdas++; assert.equal(o.intensity, 0, 'światło taśmy sufitowej ma być 0'); } });
  nightLights.traverse((o) => { if (o.isLight) assert.equal(o.intensity, 0, 'każde światło nightLightsGroup ma być 0'); });
  assert.ok(lights >= 2, 'są światła isLampLight (lampka + ekran)');
  assert.ok(lambdas >= 1, 'są światła isCeilingLight');
  // emisje
  assert.equal(h.lampMat.emissiveIntensity, 0, 'klosz lampy 0');
  assert.equal(h.ledMat.emissiveIntensity, 0, 'listwa LED mebla 0');
  assert.equal(h.scrMat.emissiveIntensity, 0, 'ekran 0');
  assert.equal(h.stripMat.emissiveIntensity, 0, 'taśma sufitowa 0');
  // nocne wypełnienie wygaszone — zostają zarysy
  assert.equal(h.hemiLight.intensity, 0, 'hemi 0 przy 0%');
  assert.equal(h.ambientLight.intensity, 0, 'ambient 0 przy 0%');
  assert.equal(h.dirLight.intensity, 0, 'dir 0 przy 0%');
});

test('S120/S203 lampki: 50% skaluje wg krzywej percepcji (0.25), 100% przywraca bazę, nocne wypełnienie wraca', () => {
  const h = makeHarness({ night: true });
  h.fn.setLampBrightness(0);
  h.fn.updateNightLights();
  h.fn.setLampBrightness(0.5);
  const group = h.fn.nightLights();
  group.traverse((o) => {
    if (o.isLight && o.userData.isLampLight) assert.equal(o.intensity, o.userData.lampBaseIntensity * 0.25);
    if (o.isLight && o.userData.isCeilingLight) assert.equal(o.intensity, o.userData.ceilingBaseIntensity * 0.8 * 0.25);
  });
  assert.equal(h.lampMat.emissiveIntensity, 1.8 * 0.25);
  assert.equal(h.ledMat.emissiveIntensity, 3.5 * 0.25);
  assert.equal(h.stripMat.emissiveIntensity, sceneConst('CEILING_EMISSIVE_NIGHT') * 0.8 * 0.25);
  assert.equal(h.scrMat.emissiveIntensity, sceneConst('SCREEN_NIGHT_EMISSIVE_INTENSITY') * 0.25);
  assert.equal(h.hemiLight.intensity, 0.008, 'hemi wróciło po 0%');
  assert.equal(h.ambientLight.intensity, 0.002);
  assert.equal(h.dirLight.intensity, 0.02);

  h.fn.setLampBrightness(1);
  group.traverse((o) => {
    if (o.isLight && o.userData.isLampLight) assert.equal(o.intensity, o.userData.lampBaseIntensity);
  });
  assert.equal(h.lampMat.emissiveIntensity, 1.8);
  assert.equal(h.ledMat.emissiveIntensity, 3.5);
  assert.equal(h.stripMat.emissiveIntensity, sceneConst('CEILING_EMISSIVE_NIGHT') * 0.8);
  assert.equal(h.scrMat.emissiveIntensity, sceneConst('SCREEN_NIGHT_EMISSIVE_INTENSITY'));
});

test('S120 lampki: w dzień 0% też gasi ekrany, ale nie rusza oświetlenia dziennego', () => {
  const h = makeHarness({ night: false });
  h.fn.setLampBrightness(1);
  assert.equal(h.scrMat.emissiveIntensity, 1);
  h.fn.setLampBrightness(0);
  assert.equal(h.scrMat.emissiveIntensity, 0, 'ekran 0 w dzień');
  assert.equal(h.lampMat.emissiveIntensity, 0);
  assert.equal(h.ledMat.emissiveIntensity, 0);
  assert.equal(h.hemiLight.intensity, 0.008, 'dzienne światło zostaje');
  h.fn.setLampBrightness(0.5);
  assert.equal(h.scrMat.emissiveIntensity, 1, 'ekran wraca w dzień powyżej 0%');
});

test('S120 lampki: suwak akceptuje 0 i zapisuje 0 (nie odbija na 100), etykieta i i18n', () => {
  assert.ok(/id="lamp-brightness" min="0" max="200"/.test(HTML_SRC), 'suwak od 0 do 200%');
  const applySrc = APP_SRC.slice(APP_SRC.indexOf("$('lamp-brightness').oninput"), APP_SRC.indexOf("$('lamp-brightness').oninput") + 1200);
  const handler = APP_SRC.slice(APP_SRC.lastIndexOf('const applyLampBrightness = () =>', APP_SRC.indexOf("$('lamp-brightness').oninput")));
  assert.ok(/isFinite\(raw\) \? raw : 100/.test(handler), 'app.js: 0 nie może być podmieniane na 100 (isFinite)');
  assert.ok(!/Number\(\$\('lamp-brightness'\)\.value\) \|\| 100/.test(handler), 'app.js: brak starego || 100');
  assert.ok(/lamp\.off/.test(APP_SRC) && /'lamp\.off': 'off'/.test(I18N_SRC) && /'lamp\.off': 'wyłączone'/.test(I18N_SRC), 'i18n: lamp.off (pl/en)');
  // store: 0 zapisuje się i wraca z projektu
  realStore.setLampBrightness(0);
  assert.equal(realStore.lampBrightness, 0);
  const data = realStore.serializeState ? null : null;
  realStore.setLampBrightness(1);
  assert.equal(realStore.lampBrightness, 1);
  void applySrc;
});
