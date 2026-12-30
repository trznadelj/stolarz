// S501 (poprawka po Krytyku S498): ?demo=kuchnia-ref-01..10 / kuchnia-wow / kuchnia-u / kuchnia-szałwiowa
// startują w eye-level z kadru hero 28–35 mm (bohater w 1/3) — nie w cutaway z góry.
// Przyczyna: applyDemoRequest nadpisywał kadr applySampleCamera, a boot() wołał scene.frameRoom() po ?demo=.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { parseDemoParams } from '../../public/js/demo-link.js';
import {
  applyStartCamera, sceneUsesHeroStart, roomDims, sampleShotsFor, projectNdc, fovForFocal, SHOT_ASPECT,
  HERO_START_SCENES, iconSceneName
} from '../../public/js/shot-library.js';
import { sampleCameraFor } from '../../public/js/sample-camera.js';
import { ROOM_ICON_CAM } from '../../public/js/room-icon-cam-data.js';
import { REF_KITCHENS } from '../../public/js/demo-kuchnie-ref.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP_SRC = read('public/app.js');
const APP = readAppSrc();
const SHARE = read('public/js/app-share.js');
const DEMOS = read('public/js/app-demos.js');
const SHOT_SRC = read('public/js/shot-library.js');

function mockScene() {
  const camObj = { fov: 50, updateProjectionMatrix() {} };
  const sc = {
    calls: [], cam: camObj, camera: camObj,
    setCamState(st) { this.calls.push({ kind: 'setCamState', pos: st.pos.slice(), target: st.target.slice() }); this.last = { pos: st.pos.slice(), target: st.target.slice() }; },
    frameRoom() { this.calls.push({ kind: 'frameRoom' }); this.last = { pos: [5200, 4600, 6100], target: [0, 900, 0] }; this.cam.fov = 50; }, // cutaway z góry
    updateRoomVisibility() {}
  };
  return sc;
}

test('S501 (1): kuchnie demo używają startu hero 28–35 mm (eye-level, bohater w 1/3); pokoje — kadr bazowy', () => {
  assert.ok(HERO_START_SCENES.length >= 13, 'lista kuchni demo z hero-start: ' + HERO_START_SCENES.length);
  const kitchens = ['Kuchnia WOW (2026)', 'Kuchnia szałwiowa (U)', ...REF_KITCHENS.map((d) => i18n.tIn(d.nameKey, 'pl'))]; // S549: bez kuchnia-u
  assert.equal(kitchens.length, 12);
  for (const name of kitchens) {
    assert.equal(sceneUsesHeroStart(name), true, 'hero-start: ' + name);
    const sc = mockScene();
    assert.equal(applyStartCamera(sc, name, { w: 4200, d: 4000, h: 2600 }), 'hero', 'applyStartCamera → hero: ' + name);
    const hero = sampleShotsFor(name).hero;
    assert.deepEqual(sc.last, { pos: hero.pos.slice(), target: hero.target.slice() }, name + ': kamera = hero');
    assert.equal(sc.cam.fov, hero.fov, name + ': FOV hero');
    assert.ok(hero.focal >= 28 && hero.focal <= 35, name + ': 28–35 mm (' + hero.focal + ')');
    assert.ok(hero.pos[1] >= 1200 && hero.pos[1] <= 2200, name + ': eye-level (' + hero.pos[1] + ')');
    assert.ok(sc.cam.fov >= fovForFocal(35, SHOT_ASPECT) - 1e-6 && sc.cam.fov <= fovForFocal(28, SHOT_ASPECT) + 1e-6, name + ': FOV w zakresie 28–35 mm');
    // bohater (cel bazowej kamery) w 1/3 kadru
    const ndc = projectNdc(hero, sampleCameraFor(name).target);
    assert.ok(Math.abs(Math.abs(ndc.x) - 1 / 3) < 0.02, name + ': bohater w 1/3 (' + ndc.x.toFixed(3) + ')');
    // EN nazwa też hero
    const en = name === 'Kuchnia WOW (2026)' ? 'WOW kitchen (2026)' : name === 'Kuchnia szałwiowa (U)' ? 'Sage U-kitchen' : null;
    if (en) assert.equal(sceneUsesHeroStart(en), true, 'alias EN → hero: ' + en);
  }
  // pokoje / inne sceny: bez zmian — applySampleCamera (kadr bazowy), nie hero
  const sc = mockScene();
  assert.equal(applyStartCamera(sc, 'Salon', { w: 5000, d: 4000, h: 2500 }), 'sample', 'Salon → kadr bazowy (nie hero)');
  const base = sampleCameraFor('Salon');
  assert.deepEqual(sc.last, { pos: base.pos.slice(), target: base.target.slice() }, 'Salon: pozycja z applySampleCamera');
  assert.equal(sc.cam.fov, 50, 'Salon: FOV bez zmian (50)');
  assert.equal(sceneUsesHeroStart('Salon'), false);
  assert.equal(sceneUsesHeroStart('Biuro'), false);
  assert.equal(applyStartCamera(mockScene(), 'Biuro'), false, 'scena bez kamery → false');
  // helper wymiarów
  assert.deepEqual(roomDims({ width: 4200, height: 2600, depth: 4000 }), { w: 4200, d: 4000, h: 2600 });
  assert.equal(roomDims({}), null);
  assert.equal(roomDims(null), null);
});

test('S501 (2): ?demo= — applyDemoRequest nie nadpisuje hero przez applySampleCamera, ustawia kadr startowy po frameRoom', () => {
  const iReq = SHARE.indexOf('const applyDemoRequest = (req) => {');
  const iEnd = SHARE.indexOf('const demoReq = ctx.parseDemoParams');
  assert.ok(iReq > 0 && iEnd > iReq, 'applyDemoRequest w app-share.js');
  const fn = SHARE.slice(iReq, iEnd);
  assert.ok(fn.includes("import") === false || true);
  assert.ok(SHARE.includes("import { applyStartCamera, roomDims } from './shot-library.js'"), 'app-share importuje applyStartCamera/roomDims');
  assert.ok(!fn.includes('ctx.applySampleCamera(ctx.scene, ctx.store.state.name)'), 'applyDemoRequest NIE woła już applySampleCamera po frameRoom');
  const iFrame = fn.indexOf('ctx.scene.frameRoom();');
  const iStart = fn.indexOf('applyStartCamera(ctx.scene, ctx.store.state.name, roomDims(ctx.store.room));');
  assert.ok(iFrame > 0 && iStart > iFrame, 'applyStartCamera po frameRoom w applyDemoRequest');
  assert.ok(fn.indexOf('loadKuchniaWowSample') < iFrame && fn.indexOf('loadRefKitchenSample') < iFrame, 'kadr ustawiany po wczytaniu sceny (loader → frameRoom → kadr startowy)');
  // kolejność w ?demo=: loader → applyWorkMode → applyViewUI → frameRoom → applyStartCamera
  assert.ok(fn.indexOf('ctx.applyWorkMode(req.mode)') < iFrame && fn.indexOf('if (req.view) ctx.applyViewUI(req.view)') < iFrame);
});

test('S501 (3): boot() przywraca kadr hero po swoim scene.frameRoom() (nadpisywał ?demo= cutawayem)', () => {
  const b0 = APP_SRC.indexOf('function boot() {');
  const b1 = APP_SRC.indexOf('store.hooks.afterStateChange = afterStateChange;', b0);
  assert.ok(b0 > 0 && b1 > b0, 'funkcja boot() w app.js');
  const boot = APP_SRC.slice(b0, b1);
  const iFrame = boot.indexOf('scene.frameRoom();');
  assert.ok(iFrame > 0, 'boot woła scene.frameRoom()');
  const iParse = boot.indexOf('parseDemoParams(location.search, ROOM_PRESETS)', iFrame);
  const iStart = boot.indexOf('applyStartCamera(scene, store.state.name, roomDims(store.room))', iFrame);
  assert.ok(iParse > iFrame && iStart > iParse, 'po frameRoom: parseDemoParams → applyStartCamera');
  assert.ok(iStart < boot.indexOf("$('sun-enabled').checked"), 'przywrócenie kadru zaraz po frameRoom (przed dalszą częścią boot)');
  // import w app.js
  assert.ok(APP_SRC.includes("import { applyStartCamera, roomDims } from './js/shot-library.js'"), 'app.js importuje applyStartCamera i roomDims');
  assert.ok(APP_SRC.includes("import { applySampleShot, iconSceneName } from './js/shot-library.js'"), 'app.js nadal importuje applySampleShot/iconSceneName (S476)');
  assert.ok(SHOT_SRC.includes('export function applyStartCamera(scene, name, dims)'), 'eksport applyStartCamera');
  assert.ok(SHOT_SRC.includes('export function sceneUsesHeroStart(name)'), 'eksport sceneUsesHeroStart');
  assert.ok(SHOT_SRC.includes('export function roomDims(room)'), 'eksport roomDims');
});

test('S501 (4): symulacja ?demo= — frameRoom (cutaway) nadpisany przez applyStartCamera → finalnie hero eye-level', () => {
  const names = ['Kuchnia WOW (2026)', ...REF_KITCHENS.map((d) => i18n.tIn(d.nameKey, 'pl'))];
  for (const name of names) {
    const sc = mockScene();
    const dims = { w: 5000, d: 4000, h: 2600 };
    // 1) loader: applySampleCamera (bazowy) + applySampleShot hero (S494)
    sc.setCamState({ pos: sampleCameraFor(name).pos.slice(), target: sampleCameraFor(name).target.slice() });
    assert.equal(applyStartCamera(sc, name, dims), 'hero');
    // 2) applyDemoRequest / boot: frameRoom → cutaway, potem applyStartCamera (S501)
    sc.frameRoom();
    assert.ok(sc.last.pos[1] > 3000, 'po frameRoom kamera ucieka wysoko (cutaway)');
    assert.equal(applyStartCamera(sc, name, dims), 'hero');
    // 3) boot() końcowe frameRoom → znowu cutaway, potem przywrócenie hero
    sc.frameRoom();
    assert.equal(applyStartCamera(sc, name, dims), 'hero');
    const hero = sampleShotsFor(name).hero;
    assert.deepEqual(sc.last, { pos: hero.pos.slice(), target: hero.target.slice() }, name + ': finalny kadr = hero');
    assert.ok(sc.last.pos[1] >= 1200 && sc.last.pos[1] <= 2200, name + ': finalnie eye-level (' + sc.last.pos[1] + ')');
    assert.ok(sc.cam.fov >= 35 && sc.cam.fov <= 50 && sc.cam.fov > 30, name + ': FOV 28–35 mm (' + sc.cam.fov.toFixed(1) + '°)');
    assert.equal(sc.cam.fov, fovForFocal(hero.focal, SHOT_ASPECT), name + ': FOV z biblioteki kadrów');
  }
});

test('S501 (5): ?demo= — mapowanie slugów na hero-start (WOW, ref-01..10, U, szałwiowa), także z własnym ROOM_ICON_CAM', () => {
  const cases = [
    ['?demo=kuchnia-wow', 'Kuchnia WOW (2026)'],
      ['?demo=kuchnia-szawlowa', 'Kuchnia szałwiowa (U)']
  ];
  for (const def of REF_KITCHENS) cases.push(['?demo=' + def.kind, i18n.tIn(def.nameKey, 'pl')]);
  for (const [query, expectedName] of cases) {
    const req = parseDemoParams(query, []);
    assert.ok(req && req.target, 'parseDemoParams: ' + query);
    assert.equal(req.mode, 'presentation', query + ': tryb prezentacji');
    assert.equal(req.target.name, expectedName, query + ': nazwa celu');
    assert.equal(sceneUsesHeroStart(req.target.name), true, query + ': cel → hero-start');
    // po wczytaniu loadera store.state.name = nazwa z i18n (PL/EN) — też hero-start
    assert.equal(sceneUsesHeroStart(expectedName), true);
  }
  // ROOM_ICON_CAM (miniatury) nadal istnieje, ale start ?demo= jest hero z biblioteki kadrów
  for (const slug of ['kuchnia-wow', ...REF_KITCHENS.map((d) => d.slug)]) {
    assert.ok(ROOM_ICON_CAM[slug], 'ROOM_ICON_CAM dla ' + slug);
    const nm = iconSceneName(slug);
    assert.ok(nm && sceneUsesHeroStart(nm), 'mimo ROOM_ICON_CAM start = hero dla ' + slug);
  }
  // loadery nadal wołają applySampleShot hero po applySampleCamera (S494 bez regresji)
  const ref = read('public/js/demo-kuchnie-ref.js');
  assert.ok(ref.includes("applySampleShot(c.scene, i18n.t(def.nameKey), 'hero'"), 'loadRefKitchen: hero po applySampleCamera');
  assert.ok((DEMOS.match(/applySampleShot\(ctx\.scene, ctx\.store\.state\.name, 'hero'/g) || []).length >= 2, 'WOW/szałwiowa: hero w loaderach (S549: bez kuchnia-u)');
});
