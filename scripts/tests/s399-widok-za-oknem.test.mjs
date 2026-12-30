// S399: widok za oknem w aplikacji (app-side S386) — kopuła nieba (S383), drzewa/krzewy/płot/budynki,
// mniej kryjące szyby, nocne przyciemnienie, przełącznik „Otoczenie za oknem” + i18n.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as ext from '../../public/js/scene-exterior.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();
const SCENE = read('public/js/scene.js');
const MOD = read('public/js/scene-exterior.js');
const SW = read('public/sw.js');
const memStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };

test('S399: szyby mniej kryjące — kolor, roughness, opacity 0.14 (okno i dach)', () => {
  assert.equal(ext.GLASS_COLOR, 0xcfe7f2);
  assert.equal(ext.GLASS_OPACITY, 0.14);
  assert.equal(ext.GLASS_ROUGHNESS, 0.05);
  assert.equal(ext.ROOF_GLASS_OPACITY, 0.14);
  const g = ext.makeWindowGlassMaterial();
  assert.equal(g.transparent, true); assert.equal(g.opacity, 0.14); assert.equal(g.depthWrite, false);
  assert.equal(g.color.getHex(), 0xcfe7f2); assert.equal(g.roughness, 0.05); assert.equal(g.metalness, 0);
  const rg = ext.makeRoofGlassMaterial();
  assert.equal(rg.opacity, 0.14); assert.equal(rg.color.getHex(), 0xcfe7f2); assert.equal(rg.roughness, 0.05);
  assert.ok(SCENE.includes('const glassMat = makeWindowGlassMaterial()'), 'scene.js: szyba okna z modułu');
  assert.ok(SCENE.includes('const roofGlassMat = makeRoofGlassMaterial()'), 'scene.js: szyba dachowa z modułu');
  assert.ok(!SCENE.includes('color: 0xbfe0ea'), 'bez starych szarych szyb 0xbfe0ea');
});

test('S422b: brak przełącznika otoczenia — otoczenie zawsze włączone (tylko przez okna, maska stencil)', () => {
  // S422b: usunięty przełącznik „Otoczenie za oknem”, localStorage i settery; otoczenie widoczne zawsze, ale tylko przez okna.
  assert.equal(typeof ext.EXTERIOR_STORAGE_KEY, 'undefined', 'brak klucza localStorage');
  assert.equal(typeof ext.readExteriorPref, 'undefined', 'brak readExteriorPref');
  assert.equal(typeof ext.saveExteriorPref, 'undefined', 'brak saveExteriorPref');
  assert.equal(typeof ext.normalizeExteriorPref, 'undefined', 'brak normalizeExteriorPref');
  assert.ok(!SCENE.includes('setExteriorEnabled') && !SCENE.includes('isExteriorEnabled') && !SCENE.includes('exteriorEnabled'), 'scene.js bez flagi/setterów przełącznika');
  assert.ok(SCENE.includes('exteriorGroup.visible = !!store.showRoom && !roomIconMode && !iconMode;'), 'otoczenie zawsze widoczne w pokoju (poza ikonami)');
  assert.ok(SCENE.includes('applyExteriorStencil(exteriorGroup)') && SCENE.includes('syncExteriorPortal(scene, exteriorGroup)'), 'widoczność ogranicza maska portali okien (S422)');
  assert.ok(SCENE.includes('applyExteriorNight(exteriorSkyMat, exteriorGroundMat, night)'), 'noc przyciemnia kopułę i grunt');
});

test('S399: układ otoczenia — deterministyczny, drzewa/krzewy/płot/budynki poza pokojem', () => {
  const room = { width: 3000, height: 2500, depth: 4000 };
  const L = ext.exteriorLayout(room);
  const L2 = ext.exteriorLayout(room);
  assert.deepEqual(L, L2, 'deterministyczny układ');
  assert.equal(L.rw, 1500); assert.equal(L.rd, 2000);
  assert.equal(L.trees.length, 12);
  L.trees.forEach((t) => {
    assert.ok(t.h >= 2800 && t.h <= 5000, 'wysokość drzewa ' + t.h);
    assert.ok(Math.abs(t.x) >= L.rw + 2200 || Math.abs(t.z) >= L.rd + 2200, 'drzewo poza pokojem: ' + t.x + ',' + t.z);
    assert.equal(t.foliage.length, 3);
    t.foliage.forEach((f) => { assert.ok(f.r >= 600 && f.r <= 1700); assert.ok(f.mat >= 0 && f.mat < 4); });
  });
  assert.ok(L.bushes.length >= 1 && L.bushes.length <= 10, 'krzewy: ' + L.bushes.length);
  L.bushes.forEach((b) => { assert.ok(b.sc >= 420 && b.sc <= 800); assert.ok(Math.abs(b.x) >= L.rw + 1300 || Math.abs(b.z) >= L.rd + 1300, 'krzew poza pokojem'); });
  assert.equal(L.fence.fx, L.rw + 2500); assert.equal(L.fence.fz, L.rd + 2700);
  assert.deepEqual(L.fence.rails, [250, 540, 830, 1120]);
  assert.equal(L.buildings.length, 6);
  L.buildings.forEach((b) => {
    const r = Math.hypot(b.x, b.z);
    assert.ok(r >= 58000, 'budynek w oddali: ' + r);
    assert.ok(b.w >= 12000 && b.w <= 22000 && b.h >= 8000 && b.h <= 19000 && b.d >= 8000 && b.d <= 14000);
  });
  // mniejszy pokój → mniejszy płot; domyślny rozmiar bez room
  const Ls = ext.exteriorLayout({ width: 2000, depth: 2000 });
  assert.equal(Ls.fence.fx, 3500);
  assert.ok(ext.exteriorLayout(null).trees.length === 12);
});

test('S399: scena otoczenia — grupa, kopuła nieba z S383, mesh-e, noc', () => {
  const room = { width: 3000, height: 2500, depth: 4000 };
  const L = ext.exteriorLayout(room);
  const env = ext.buildExteriorEnv(room);
  assert.equal(env.name, 'exterior-env');
  assert.ok(env.children.length > 40, 'drzewa, krzewy, płot, budynki: ' + env.children.length);
  const expected = L.trees.length * 4 + L.bushes.length + 4 * L.fence.rails.length + L.buildings.length;
  assert.equal(env.children.length, expected, 'liczba mesh-y = drzewa + krzewy + płot + budynki');

  const tex = new THREE.Texture();
  const sky = ext.buildSkyDome(tex);
  assert.equal(sky.dome.name, 'exterior-sky');
  assert.equal(sky.dome.userData.isExteriorSky, true);
  assert.equal(sky.dome.renderOrder, -10);
  assert.equal(sky.dome.geometry.parameters.radius, 150000);
  assert.equal(sky.mat.map, tex, 'kopuła używa przekazanej tekstury');
  assert.equal(sky.mat.side, THREE.BackSide);
  assert.equal(sky.mat.depthWrite, false); assert.equal(sky.mat.fog, false); assert.equal(sky.mat.toneMapped, false);

  let added = null;
  const stub = { add(o) { added = o; } };
  const ex = ext.createExterior(stub, { room, skyTexture: tex });
  assert.equal(added, ex.group);
  assert.equal(ex.group.name, 'exterior-ground');
  assert.ok(ex.group.children.some((c) => c.userData && c.userData.isExteriorGround), 'grunt');
  assert.ok(ex.group.children.some((c) => c.userData && c.userData.isExteriorSky), 'kopuła nieba');
  assert.ok(ex.group.children.some((c) => c.name === 'exterior-env'), 'otoczenie');
  const ground = ex.group.children.find((c) => c.userData && c.userData.isExteriorGround);
  assert.equal(ground.position.y, ext.GROUND_Y); assert.equal(ext.GROUND_Y, -1, 'S401: grunt na poziomie podłogi pokoju (y=-1 mm)'); assert.equal(ground.rotation.x, -Math.PI / 2);

  ext.applyExteriorNight(ex.skyMat, ex.groundMat, true);
  assert.equal(ex.skyMat.color.getHex(), 0x2a3958, 'nocna kopuła nieba');
  assert.equal(ex.groundMat.color.getHex(), 0x1e2a22, 'nocny grunt');
  ext.applyExteriorNight(ex.skyMat, ex.groundMat, false);
  assert.equal(ex.skyMat.color.getHex(), 0xffffff, 'dzienna kopuła');
  assert.equal(ex.groundMat.color.getHex(), 0x829b6f, 'dzienny grunt');

  // brak dublowania canvasu nieba — spójność z S383 (skyGradientTexture)
  assert.ok(MOD.includes("import { skyGradientTexture } from './scene-env-helpers.js'"), 'moduł importuje S383 skyGradientTexture');
  assert.ok(MOD.includes('texture || skyGradientTexture()'), 'domyślna tekstura kopuły = S383');
  assert.ok(!MOD.includes('createLinearGradient') && !MOD.includes('ctx.fillRect'), 'brak duplikatu canvasu nieba');
  assert.ok(SCENE.includes('skyTexture: skyGradientTexture()'), 'scene.js podaje teksturę S383 do otoczenia');
});

test('S399: integracja — scene.js (ensureExterior), Widok checkbox, app.js, i18n PL/EN, sw.js', () => {
  assert.ok(SCENE.includes('createExterior(scene, { room: store.room, skyTexture: skyGradientTexture() })'), 'scene.js: ensureExterior przez moduł');
  assert.ok(!SCENE.includes('openingsSeeOutside(store.openings)'), 'S422b: bez warunku okien — otoczenie zawsze włączone, widoczne tylko przez maskę (S422)');
  assert.ok(SCENE.includes('!roomIconMode && !iconMode'), 'S311/S383 nadal: bez otoczenia w ikonach');
  assert.ok(SCENE.includes("scene.background = skyGradientTexture()"), 'S383: tło ikon nadal działa');
  assert.ok(SCENE.split('\n').length < 5100, 'scene.js < 5100 (jest ' + SCENE.split('\n').length + ')');
  assert.ok(APP.split('\n').length < 5400, 'app.js < 5400 (jest ' + APP.split('\n').length + ')');
  assert.ok(!APP.includes('chk-exterior') && !APP.includes('ExteriorEnabled'), 'app.js: brak obsługi przełącznika otoczenia (S422b)');

  assert.ok(!HTML.includes('chk-exterior') && !HTML.includes('view.exterior'), 'HTML: brak checkboxa Otoczenie za oknem (S422b)');
  assert.ok(!HTML.includes('view.exteriorHint'), 'HTML: brak tooltipa przełącznika (S422b)');
  assert.equal(i18n.tIn('view.exterior', 'pl'), 'view.exterior', 'PL: klucz usunięty');
  assert.equal(i18n.tIn('view.exterior', 'en'), 'view.exterior', 'EN: klucz usunięty');
  assert.equal(i18n.tIn('view.exteriorHint', 'pl'), 'view.exteriorHint', 'PL: brak view.exteriorHint');
  assert.equal(i18n.checkI18nParity().ok, true, 'paritet i18n');

  assert.ok(SW.includes('./js/scene-exterior.js'), 'sw.js: nowy moduł w precache');
});
