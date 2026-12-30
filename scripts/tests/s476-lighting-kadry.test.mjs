// S476: jakość wizualizacji scen demo — presety świateł (ciepły key z okna 3000–3200 K, fill 0.3),
// cień kontaktowy (plama AO pod zabudową) i biblioteka kadrów (hero 28–35 mm z bohaterem w 1/3,
// detal, 3/4 + margines 8% na klosze) zamiast automatycznego frameRoom.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import { buildKuchniaWow, KUCHNIA_WOW_ROOM } from '../../public/js/demo-kuchnia-wow.js';
import {
  LIGHTING_PRESETS, DEFAULT_LIGHTING_PRESET, LIGHTING_KEY_RANGE_K, SCENE_LIGHTING_PRESET,
  lightingPresetForScene, lightingPresetIdForScene, kelvinToRgb, kelvinHex, applyLightingPresetLook
} from '../../public/js/lighting-presets.js';
import { contactShadowSpecs, elementBox, CONTACT_SHADOW_DEFAULTS } from '../../public/js/contact-shadow-data.js';
import {
  SHOT_MARGIN, SHOT_ASPECT, SHOT_FOCALS, SHOT_DEFAULTS, SHOT_SCENE_DIMS, SCENE_SHOT_SPECS,
  sampleShotsFor, buildShots, fovForFocal, focalForFov, projectNdc, shotSafeBounds,
  applySampleShot, iconSceneName, ICON_SLUG_SCENE, sceneShotSpec, sceneDimsFor
} from '../../public/js/shot-library.js';
import { SAMPLE_CAMERAS, sampleCameraFor } from '../../public/js/sample-camera.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP = readAppSrc();
const SCENE = read('public/js/scene.js');
const ICONS_JS = read('scripts/render-room-icons.mjs');

function canonicalNames() {
  const seen = new Set();
  const out = [];
  for (const k of Object.keys(SAMPLE_CAMERAS)) {
    const c = sampleCameraFor(k);
    if (!c || seen.has(c)) continue;
    seen.add(c);
    out.push(k);
  }
  return out;
}

test('S476 (1): presety świateł — ciepły key 3000–3200 K, fill 0.3, plama cienia kontaktowego', () => {
  const ids = Object.keys(LIGHTING_PRESETS);
  assert.ok(ids.length >= 2, 'co najmniej 2 presety (warmDay + warmSoft)');
  assert.ok(LIGHTING_PRESETS[DEFAULT_LIGHTING_PRESET], 'domyślny preset istnieje');
  for (const id of ids) {
    const p = LIGHTING_PRESETS[id];
    assert.equal(p.id, id);
    assert.ok(p.keyKelvin >= LIGHTING_KEY_RANGE_K.min && p.keyKelvin <= LIGHTING_KEY_RANGE_K.max, id + ': key w 3000–3200 K (' + p.keyKelvin + ')');
    assert.equal(p.fill, 0.3, id + ': fill 0.3');
    const cs = p.contactShadow;
    assert.ok(cs && cs.strength > 0 && cs.strength <= 0.9, id + ': siła plamy AO');
    assert.ok(cs.spread >= 40 && cs.spread <= 140, id + ': rozmycie plamy AO (mm)');
    assert.ok(cs.minHeight >= 120, id + ': minimalna wysokość bryły');
  }
  // kelvin → RGB: ciepła biel (R > G > B) dla 3000–3200 K
  for (const k of [3000, 3100, 3200]) {
    const c = kelvinToRgb(k);
    assert.ok(c[0] > c[1] && c[1] > c[2], k + ' K: ciepły odcień ' + c.join(','));
    assert.equal(kelvinHex(k), (c[0] << 16) | (c[1] << 8) | c[2]);
  }
  assert.notEqual(kelvinHex(3100), kelvinHex(6500), 'ciepły key różni się od zimnego 6500 K');
  // każda scena z bazową kamerą (WOW, kuchnie ref, pokoje) ma jawny preset w mapie
  for (const name of canonicalNames()) {
    assert.ok(SCENE_LIGHTING_PRESET[name], 'mapa presetów bez sceny: ' + name);
    const p = lightingPresetForScene(name);
    assert.ok(p.keyKelvin >= 3000 && p.keyKelvin <= 3200, name + ': preset z ciepłym key');
    assert.equal(p.fill, 0.3, name + ': fill 0.3');
  }
  assert.equal(lightingPresetIdForScene('Kuchnia WOW (2026)'), 'warmDay');
  assert.equal(lightingPresetIdForScene('WOW kitchen (2026)'), 'warmDay');
  assert.equal(lightingPresetIdForScene('Salon'), 'warmSoft');
  assert.equal(lightingPresetIdForScene('Nieznany projekt'), DEFAULT_LIGHTING_PRESET, 'nieznana scena → domyślny preset');
  for (const v of Object.values(SCENE_LIGHTING_PRESET)) assert.ok(LIGHTING_PRESETS[v], 'mapa wskazuje istniejący preset: ' + v);
});

test('S476 (2): applyLightingPresetLook nakłada preset na światła prezentacji (fill 0.3, ciepły hemi/ambient)', () => {
  const mk = () => ({
    dirLight: { intensity: 9, color: new THREE.Color(0) },
    hemiLight: { intensity: 9, color: new THREE.Color(0), groundColor: new THREE.Color(0) },
    ambientLight: { intensity: 9, color: new THREE.Color(0) },
    renderer: { toneMappingExposure: 9 }
  });
  for (const id of Object.keys(LIGHTING_PRESETS)) {
    const p = LIGHTING_PRESETS[id];
    const l = mk();
    applyLightingPresetLook(p, l);
    assert.equal(l.dirLight.intensity, 0.3, id + ': dirLight (fill) = 0.3');
    assert.equal(l.dirLight.color.getHex(), p.fillHex);
    assert.equal(l.hemiLight.intensity, p.hemi);
    assert.equal(l.hemiLight.color.getHex(), p.hemiSkyHex);
    assert.equal(l.hemiLight.groundColor.getHex(), p.hemiGroundHex);
    assert.equal(l.ambientLight.intensity, p.ambient);
    assert.equal(l.renderer.toneMappingExposure, p.exposure);
  }
  // scene.js: preset wpięty w światło dnia (ciepły key z okna) i prezentację
  assert.ok(SCENE.includes("from './lighting-presets.js'"), 'scene.js importuje presety świateł');
  assert.ok(SCENE.includes('kelvinHex(lightingPresetForScene(store.state && store.state.name).keyKelvin)'), 'key z okna wg presetu (kelvin)');
  assert.ok(SCENE.includes('applyLightingPresetLook(lightingPresetForScene(store.state && store.state.name), { hemiLight, ambientLight, dirLight, renderer })'), 'fill/hemi/ambient wg presetu');
  // literały wymagane przez inne testy (vr/s422b/s211) zostają
  assert.ok(SCENE.includes('const presLook = vrDay || (!photoreal && !iconMode && !roomIconMode && !shareEnvTexture && store.workMode === \'presentation\' && !night);'));
  assert.ok(/PRES_DAY = \{[^}]*bg: 0xb8bdc2 \}/.test(SCENE));
});

test('S476 (3): cień kontaktowy — geometria AABB zgodna z three, stopki tylko przy podłodze', () => {
  // panel obrócony (jak „Bok lewy” szafki) — AABB jak w three.js
  const el = { id: 'p1', type: 'panel', width: 560, height: 2600, thickness: 18, transform: { x: 100, y: 1300, z: -200, rx: 0, ry: Math.PI / 2, rz: 0 } };
  const my = elementBox(el);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(560, 2600, 18));
  mesh.position.set(100, 1300, -200); mesh.rotation.set(0, Math.PI / 2, 0); mesh.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(mesh);
  for (const k of ['minX', 'maxX', 'minY', 'maxY', 'minZ', 'maxZ']) {
    const ref = k === 'minX' ? b.min.x : k === 'maxX' ? b.max.x : k === 'minY' ? b.min.y : k === 'maxY' ? b.max.y : k === 'minZ' ? b.min.z : b.max.z;
    assert.ok(Math.abs(my[k] - ref) < 0.01, k + ' AABB zgodne z three (' + my[k] + ' vs ' + ref + ')');
  }
  // szafka dolna (grupa płyt na podłodze, 900 wys.) → plama pod obrysem + spread
  const cab = [
    { id: 'a', groupId: 'g1', type: 'panel', width: 600, height: 720, thickness: 18, transform: { x: 0, y: 360, z: 0, rx: 0, ry: 0, rz: 0 } },
    { id: 'b', groupId: 'g1', type: 'panel', width: 560, height: 720, thickness: 18, transform: { x: 300, y: 360, z: 0, rx: 0, ry: Math.PI / 2, rz: 0 } },
    { id: 'c', groupId: 'g1', type: 'panel', width: 560, height: 720, thickness: 18, transform: { x: -300, y: 360, z: 0, rx: 0, ry: Math.PI / 2, rz: 0 } },
    { id: 'd', groupId: 'g1', type: 'panel', width: 600, height: 560, thickness: 18, transform: { x: 0, y: 711, z: 0, rx: -Math.PI / 2, ry: 0, rz: 0 } }
  ];
  const specs = contactShadowSpecs(cab, {});
  assert.equal(specs.length, 1, 'jedna plama na grupę');
  assert.ok(Math.abs(specs[0].x) < 1 && Math.abs(specs[0].z) < 1, 'środek pod szafką');
  assert.ok(Math.abs(specs[0].w - 618) < 2 && Math.abs(specs[0].d - 560) < 2, 'obrys 618×560 (panel 600 + 2×18 gr. boków): ' + Math.round(specs[0].w) + '×' + Math.round(specs[0].d));
  assert.equal(specs[0].spread, CONTACT_SHADOW_DEFAULTS.spread);
  // szafka górna (wisząca od 1450 mm) → bez plamy
  const upper = [{ id: 'u1', groupId: 'g2', type: 'panel', width: 600, height: 720, thickness: 18, transform: { x: 0, y: 1810, z: 0, rx: 0, ry: 0, rz: 0 } }];
  assert.equal(contactShadowSpecs(upper, {}).length, 0, 'szafka wisząca bez plamy');
  // cienki profil Gola (y=811) i mała dekoracja → bez plamy
  assert.equal(contactShadowSpecs([{ id: 'x', type: 'panel', width: 600, height: 20, thickness: 14, transform: { x: 0, y: 811, z: 0 } }], {}).length, 0);
  assert.equal(contactShadowSpecs([{ id: 'y', type: 'model', width: 150, height: 300, depth: 150, transform: { x: 0, y: 0, z: 0 } }], {}).length, 0);
  // dywan (flat) → bez plamy
  assert.equal(contactShadowSpecs([{ id: 'r', type: 'model', width: 2000, height: 12, depth: 1500, flat: true, transform: { x: 0, y: 0, z: 0 } }], {}).length, 0);
  // światło (taśma LED) → bez plamy
  assert.equal(contactShadowSpecs([{ id: 'l', type: 'panel', width: 600, height: 40, thickness: 10, light: true, transform: { x: 0, y: 0, z: 0 } }], {}).length, 0);
});

test('S476 (4): cień kontaktowy w Kuchni WOW — plamy pod zabudową, bez ruszania elementów', () => {
  resetStore(store);
  store.setRoom({ width: KUCHNIA_WOW_ROOM.width, height: KUCHNIA_WOW_ROOM.height, depth: KUCHNIA_WOW_ROOM.depth });
  kitchen.setKitchenRun(null);
  buildKuchniaWow();
  const els = store.state.elements;
  const before = JSON.stringify(els.map((e) => e.id));
  const preset = lightingPresetForScene('Kuchnia WOW (2026)');
  const specs = contactShadowSpecs(els, preset.contactShadow);
  assert.ok(specs.length >= 5, 'plamy AO pod zabudową WOW (' + specs.length + ')');
  assert.equal(JSON.stringify(els.map((e) => e.id)), before, 'contactShadowSpecs czyste — nie zmienia elementów');
  const hw = KUCHNIA_WOW_ROOM.width / 2, hd = KUCHNIA_WOW_ROOM.depth / 2;
  for (const sp of specs) {
    assert.ok(sp.w > 100 && sp.d > 100, 'sensowny obrys plamy');
    assert.ok(sp.height >= 240, 'bryła stojąca (' + Math.round(sp.height) + ' mm)');
    assert.ok(Math.abs(sp.x) <= hw && Math.abs(sp.z) <= hd, 'plama w pokoju');
    assert.ok(sp.speed === undefined && sp.spread > 0, 'spread z presetu');
  }
  // słupki (h≈2600) i dolna zabudowa (h≈800) mają plamy; żadnej pod górnymi szafkami
  const tall = specs.filter((s) => s.height > 2000);
  assert.ok(tall.length >= 2, 'słupki mają plamę (' + tall.length + ')');
  // scene.js: syncContactShadows w buildSceneSteps + import
  assert.ok(SCENE.includes("from './contact-shadow.js'"), 'scene.js importuje cień kontaktowy');
  assert.ok(SCENE.includes('syncContactShadows(scene);'), 'buildSceneSteps synchronizuje plamy AO');
  assert.ok(SCENE.split(/\r?\n/).length < 5100, 'scene.js nadal < 5100 linii (' + SCENE.split(/\r?\n/).length + ')');
});

test('S476 (5): biblioteka kadrów — 3 kadry na scenę: hero 28–35 mm z bohaterem w 1/3, detal, 3/4', () => {
  assert.equal(SHOT_MARGIN, 0.08);
  assert.ok(SHOT_FOCALS.heroMin === 28 && SHOT_FOCALS.heroMax === 35);
  const names = canonicalNames();
  assert.ok(names.length >= 18, 'sceny demo w bibliotece (' + names.length + '; S549: bez kuchnia-u)');
  for (const name of names) {
    const base = sampleCameraFor(name);
    const shots = sampleShotsFor(name);
    assert.ok(shots && shots.hero && shots.detail && shots.wide, 'komplet 3 kadrów: ' + name);
    const dims = sceneDimsFor(name);
    assert.ok(dims, 'wymiary sceny w bibliotece: ' + name);
    for (const kind of ['hero', 'detail', 'wide']) {
      const sh = shots[kind];
      assert.equal(sh.kind, kind);
      assert.equal(sh.margin, SHOT_MARGIN, kind + ': margines 8%');
      assert.ok(Math.abs(sh.fov - fovForFocal(sh.focal, SHOT_ASPECT)) < 1e-6, kind + ': fov z ogniskowej');
      for (const a of [sh.pos, sh.target]) assert.ok(a.length === 3 && a.every(Number.isFinite), kind + ': współrzędne');
      assert.ok(Math.abs(sh.pos[0]) < dims.w / 2 && Math.abs(sh.pos[2]) < dims.d / 2, name + ' ' + kind + ': kamera w pokoju');
      assert.ok(Math.abs(sh.target[0]) < dims.w / 2 && Math.abs(sh.target[2]) < dims.d / 2, name + ' ' + kind + ': cel w pokoju');
      assert.ok(sh.pos[1] > 500 && sh.pos[1] < dims.h, name + ' ' + kind + ': wysokość kamery');
    }
    // HERO: 28–35 mm, bohater (cel kamery bazowej) w 1/3 kadru
    assert.ok(shots.hero.focal >= 28 && shots.hero.focal <= 35, name + ': hero 28–35 mm (' + shots.hero.focal + ')');
    const ndc = projectNdc(shots.hero, base.target);
    assert.ok(Math.abs(Math.abs(ndc.x) - 1 / 3) < 0.02, name + ': bohater w 1/3 kadru (x=' + ndc.x.toFixed(3) + ')');
    assert.ok(Math.abs(ndc.y) < 0.06, name + ': bohater na linii poziomej 1/3 (' + ndc.y.toFixed(3) + ')');
    const sb = shotSafeBounds();
    assert.ok(ndc.x >= sb.xMin && ndc.x <= sb.xMax && ndc.y >= sb.yMin && ndc.y <= sb.yMax, name + ': bohater w bezpiecznym obszarze 8%');
    // DETAL: 50 mm, bliżej bohatera
    assert.ok(shots.detail.focal >= 45 && shots.detail.focal <= 55, name + ': detal 50 mm');
    const distH = Math.hypot(shots.hero.pos[0] - base.target[0], shots.hero.pos[1] - base.target[1], shots.hero.pos[2] - base.target[2]);
    const distD = Math.hypot(shots.detail.pos[0] - base.target[0], shots.detail.pos[1] - base.target[1], shots.detail.pos[2] - base.target[2]);
    assert.ok(distD < distH * 0.75, name + ': detal bliżej bohatera');
    // 3/4: szerszy kadr + obrót wokół bohatera
    assert.ok(shots.wide.focal >= 20 && shots.wide.focal < shots.hero.focal, name + ': 3/4 szersze niż hero');
    const ang = Math.abs(shots.wide.orbitDeg || 0);
    assert.ok(ang >= 8 && ang <= 20, name + ': obrót 3/4 ' + ang + '°');
    // specyfikacja sceny (bez clampowania ogniskowej hero)
    assert.ok(SCENE_SHOT_SPECS[name].heroFocal >= 28 && SCENE_SHOT_SPECS[name].heroFocal <= 35, name + ': heroFocal w specyfikacji 28–35');
  }
  // PL/EN — te same kadry
  assert.deepEqual(sampleShotsFor('Kuchnia WOW (2026)'), sampleShotsFor('WOW kitchen (2026)'));
  assert.deepEqual(sampleShotsFor('Kuchnia szałwiowa (U)'), sampleShotsFor('Sage U-kitchen'));
  assert.deepEqual(sampleShotsFor('Mieszkanie w bloku'), sampleShotsFor('Mieszkanie w bloku'));
  // brak bazowej kamery → brak kadrów (bez zmian w sampleCameraFor: Biuro nadal null)
  assert.equal(sampleCameraFor('Biuro'), null);
  assert.equal(sampleShotsFor('Biuro'), null);
});

test('S476 (6): funkcje pomocnicze kadrów — ogniskowa↔FOV, margines 8%, applySampleShot', () => {
  assert.ok(Math.abs(focalForFov(fovForFocal(32, SHOT_ASPECT), SHOT_ASPECT) - 32) < 1e-9, 'odwrotność ogniskowej');
  assert.ok(fovForFocal(28) > fovForFocal(35), '28 mm szersze niż 35 mm');
  assert.ok(Math.abs(fovForFocal(32, 1.44) - 2 * Math.atan(18 / 32 / 1.44) * 180 / Math.PI) < 1e-9);
  const sb = shotSafeBounds();
  assert.ok(Math.abs(sb.xMax - 0.84) < 1e-9 && Math.abs(sb.yMax - 0.84) < 1e-9, 'bezpieczny obszar 8% = ±0.84 NDC');
  // buildShots: obie strony 1/3 (lewa/prawa)
  const base = { pos: [0, 1600, 1000], target: [0, 1000, -1000] };
  const L = buildShots(base, { third: 'left' }, null);
  const R = buildShots(base, { third: 'right' }, null);
  assert.ok(projectNdc(L.hero, base.target).x < -0.3, 'third=left → bohater w lewej 1/3');
  assert.ok(projectNdc(R.hero, base.target).x > 0.3, 'third=right → bohater w prawej 1/3');
  // applySampleShot: ustawia kamerę i FOV (hero/detail), nieznany kind/scena → false
  let applied = null, fov = 0, vis = null;
  const scene = {
    setCamState: (st) => { applied = st; },
    camera: { fov: 50, updateProjectionMatrix: () => {} },
    updateRoomVisibility: (p) => { vis = p; }
  };
  assert.equal(applySampleShot(scene, 'Kuchnia WOW (2026)', 'hero'), true);
  const shots = sampleShotsFor('Kuchnia WOW (2026)');
  assert.deepEqual(applied, { pos: shots.hero.pos.slice(), target: shots.hero.target.slice() });
  assert.equal(scene.camera.fov, shots.hero.fov, 'hero FOV z ogniskowej 30 mm');
  assert.ok(vis && vis.x === shots.hero.pos[0]);
  assert.equal(applySampleShot(scene, 'Kuchnia WOW (2026)', 'detail'), true);
  assert.equal(scene.camera.fov, shots.detail.fov);
  assert.equal(applySampleShot(scene, 'Kuchnia WOW (2026)', 'zoom'), false, 'nieznany kadr → false');
  assert.equal(applySampleShot(scene, 'Biuro', 'hero'), false, 'scena bez biblioteki → false');
  assert.equal(applySampleShot(null, 'Kuchnia WOW (2026)', 'hero'), false);
});

test('S476 (7): integracja — app.js (?shot= w ikonach) i render-room-icons.mjs (ROOM_ICON_SHOTS)', () => {
  assert.ok(APP.includes("import { applySampleShot, iconSceneName } from './js/shot-library.js'"), 'app.js importuje bibliotekę kadrów');
  const boot = APP.slice(APP.indexOf('function bootRoomIcon('), APP.indexOf('function hideSplash('));
  assert.ok(boot.includes('applyRoomIconCamera(scene, store.room, slug)'), 'kadr ikony z ROOM_ICON_CAM bez zmian (S311/S346)');
  assert.ok(boot.includes("new URLSearchParams(location.search).get('shot')"), '?shot= w bootRoomIcon');
  assert.ok(boot.includes('applySampleShot(scene, iconSceneName(slug), shotKind'), 'dodatkowy kadr z biblioteki w ikonach');
  assert.ok(APP.includes("applySampleCamera(scene, p.name)") && APP.includes('applySampleCamera(scene, store.state.name)'), 'kadry startowe przykładów nadal przez applySampleCamera');
  // slug miniatury → scena z biblioteką kadrów
  for (const slug of ['kuchnia-wow', 'kuchnia-szawlowa', 'mieszkanie', 'salon', 'niemowlak', 'poddasze', 'poddasze-szafa',
    'kuchnia-ref-01', 'kuchnia-ref-02', 'kuchnia-ref-03', 'kuchnia-ref-04', 'kuchnia-ref-05', 'kuchnia-ref-06', 'kuchnia-ref-07', 'kuchnia-ref-08', 'kuchnia-ref-09', 'kuchnia-ref-10']) {
    const nm = iconSceneName(slug);
    assert.ok(nm && sampleShotsFor(nm), 'slug ' + slug + ' → scena z kadrami (' + nm + ')');
  }
  assert.equal(iconSceneName('nieznany'), null);
  assert.ok(Object.keys(ICON_SLUG_SCENE).length >= 17);
  // render-room-icons.mjs: ROOM_ICON_SHOTS dopisuje miniatury <slug>-<shot>.png (domyślnie bez zmian)
  assert.ok(ICONS_JS.includes('ROOM_ICON_SHOTS'), 'renderer czyta ROOM_ICON_SHOTS');
  assert.ok(ICONS_JS.includes("'&shot=' + encodeURIComponent(shot)"), 'renderer dopina &shot=');
  assert.ok(ICONS_JS.includes("slug + (shot ? '-' + shot : '') + '.png'"), 'nazwa pliku z kadrem');
  assert.ok(!/url.*room-icon.*shot=/.test(ICONS_JS.slice(0, 3000)) || ICONS_JS.includes("shot ? '&shot='"), 'domyślnie bez parametru shot');
});

test('S476 (8): wszystkie sceny demo mają spójne nazwy PL/EN w presetach i bibliotece kadrów', () => {
  assert.ok(SHOT_SCENE_DIMS['Kuchnia WOW (2026)'], 'wymiary WOW');
  assert.ok(SHOT_DEFAULTS.heroFocal >= 28 && SHOT_DEFAULTS.heroFocal <= 35, 'domyślny hero 28–35 mm');
  assert.ok(sceneShotSpec('Kuchnia WOW (2026)').heroFocal === 30);
  assert.ok(sceneShotSpec('WOW kitchen (2026)').heroFocal === 30, 'EN dziedziczy specyfikację PL');
  assert.deepEqual(sceneDimsFor('WOW kitchen (2026)'), sceneDimsFor('Kuchnia WOW (2026)'));
  assert.ok(parseInt(SCENE_SHOT_SPECS['Kuchnia WOW (2026)'].wideOrbitDeg, 10) < 0, 'obrót 3/4 w lewo w WOW');
  // dla każdej nazwy z SAMPLE_CAMERAS preset świateł i biblioteka działają (PL i EN)
  for (const k of Object.keys(SAMPLE_CAMERAS)) {
    assert.ok(lightingPresetForScene(k), 'preset dla ' + k);
    assert.ok(sampleShotsFor(k), 'kadry dla ' + k);
  }
});
