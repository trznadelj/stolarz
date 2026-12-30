// S647: dynamiczne obiekty sceny (lista czasowa: drzwi dopiero gdy się ruszają, kot, osłony, TV) + bramka renderu —
// statyczne obiekty nie są przerabiane w klatkach animacji; bez dynamicznych i bez ruchu kamery zero klatek.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { createSceneDynamics, isDynamicElement, isActiveDynamic } from '../../public/js/scene-dynamic.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SCENE = read('public/js/scene.js');
const APP = read('public/app.js');

test('S647: lista dynamicznych — tylko kot/drzwi/szuflady/osłony/TV; panele i lampy statyczne', () => {
  assert.equal(isDynamicElement({ type: 'panel', id: 'p1' }), false, 'płyta statyczna');
  assert.equal(isDynamicElement({ type: 'appliance', appliance: 'cooktop' }), false, 'płyta indukcyjna statyczna');
  assert.equal(isDynamicElement({ type: 'door', id: 'd1' }), true, 'drzwi dynamiczne (potencjalnie)');
  assert.equal(isDynamicElement({ type: 'drawer', id: 's1' }), true, 'szuflada');
  assert.equal(isDynamicElement({ type: 'appliance', appliance: 'roller', id: 'r1' }), true, 'roleta');
  assert.equal(isDynamicElement({ type: 'appliance', appliance: 'curtains', id: 'c1' }), true, 'zasłony');
  assert.equal(isDynamicElement({ type: 'appliance', appliance: 'wow-cat', id: 'k1', catWalk: true }), true, 'kot');
  assert.equal(isDynamicElement({ type: 'model', model: 'kot.glb', id: 'k2' }), true, 'kot GLB');
  // lista czasowa: zamknięte drzwi nie są aktywne; po otwarciu tak
  assert.equal(isActiveDynamic({ type: 'door', open: 0, _open: 0 }, false), false, 'zamknięte drzwi statyczne');
  assert.equal(isActiveDynamic({ type: 'door', open: 1, _open: 0.2 }, false), true, 'otwierane drzwi aktywne');
  assert.equal(isActiveDynamic({ type: 'drawer', open: 0, _open: 0 }, false), false, 'zamknięta szuflada statyczna');
  assert.equal(isActiveDynamic({ type: 'drawer', open: 1, _open: 0.5 }, false), true, 'wysuwana szuflada aktywna');
  assert.equal(isActiveDynamic({ type: 'appliance', appliance: 'wow-cat', catWalk: true }, false), false, 'kot poza Prezentacją statyczny');
  assert.equal(isActiveDynamic({ type: 'appliance', appliance: 'wow-cat', catWalk: true }, true), true, 'kot w Prezentacji aktywny');
  const dyn = createSceneDynamics();
  const els = [
    { id: 'p1', type: 'panel' }, { id: 'd1', type: 'door', open: 0 }, { id: 'd2', type: 'door', open: 1, _open: 1 },
    { id: 'k1', type: 'appliance', appliance: 'wow-cat', catWalk: true }
  ];
  assert.equal(dyn.rebuild(els), 3, '3 obiekty potencjalnie dynamiczne (p1 odpada)');
  assert.equal(dyn.isDynamic(els[0]), false);
  assert.deepEqual(dyn.active(els, true), ['d2', 'k1'], 'aktywne teraz: otwarte drzwi + kot w Prezentacji');
  assert.deepEqual(dyn.active(els, false), ['d2'], 'poza Prezentacją kot nieaktywny');
});

test('S647: bramka renderu — dirty/kamera/rozmiar/ruch dynamiczny; bez zmian zero klatek', () => {
  const dyn = createSceneDynamics();
  const cam = { updateMatrixWorld() {}, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } };
  const ren = { domElement: { width: 1280, height: 800 }, getPixelRatio() { return 1; } };
  assert.equal(dyn.shouldRender(cam, ren, { active: [] }), true, 'pierwsza klatka (dirty)');
  assert.equal(dyn.shouldRender(cam, ren, { active: [] }), false, 'bez zmian — zero klatek');
  assert.equal(dyn.shouldRender(cam, ren, { active: [] }), false, 'nadal bez zmian — zero klatek');
  dyn.markDirty();
  assert.equal(dyn.shouldRender(cam, ren, { active: [] }), true, 'dirty wymusza klatkę');
  assert.equal(dyn.shouldRender(cam, ren, { active: [] }), false);
  assert.equal(dyn.shouldRender(cam, ren, { active: [], moving: true }), true, 'ruch dynamiczny renderuje');
  assert.equal(dyn.shouldRender(cam, ren, { active: [], moving: true }), true, 'aktywna animacja renderuje kolejne klatki');
  cam.matrixWorld.elements[12] = 250;
  assert.equal(dyn.shouldRender(cam, ren, { active: [] }), true, 'zmiana kamery renderuje');
  ren.domElement.width = 1920;
  assert.equal(dyn.shouldRender(cam, ren, { active: [] }), true, 'resize renderuje');
  assert.equal(dyn.shouldRender(cam, ren, { active: [] }), false);
  assert.equal(dyn.shouldRender(cam, ren, { active: ['k1'] }), true, 'aktywny dynamiczny obiekt wymusza klatkę');
});

test('S647: integracja — scene.useData.dynamic, updateAnimations tylko dynamiczne, app loop przez shouldRenderFrame', () => {
  assert.ok(SCENE.includes("import { createSceneDynamics } from './scene-dynamic.js'; const dynTracker = createSceneDynamics();"), 'tracker w scene.js');
  assert.ok(SCENE.includes('dynTracker.rebuild(store.state.elements); if (scene && scene.userData) scene.userData.dynamic = dynTracker.list();'), 'buildScene buduje listę dynamicznych');
  assert.ok(SCENE.includes('export function shouldRenderFrame(moving)'), 'eksport bramki renderu');
  assert.ok(SCENE.includes('dynTracker.shouldRender(camera, renderer, { active: act, moving: !!moving, force: raytrace.isActive() })'), 'bramka: dirty/kamera/ruch dynamiczny (+raytrace)');
  assert.ok(SCENE.includes('if (!dynTracker.isDynamic(el)) return; // S647: statyczne elementy nie sa przerabiane w klatkach animacji'), 'updateAnimations pomija statyczne');
  assert.ok(SCENE.includes("!(Number(el.open) || 0) && !(Number(el._open) || 0)) return;"), 'zamknięte drzwi pomijane (statyczne do startu animacji)');
  assert.ok(SCENE.includes('return moving; // S647: moving → bramka renderu'), 'updateAnimations zwraca moving');
  assert.ok(APP.includes('const movingAnim = scene.updateAnimations();') || APP.includes('movingAnim = scene.updateAnimations();'), 'app loop odbiera moving');
  assert.ok(APP.includes('if (!scene.shouldRenderFrame || scene.shouldRenderFrame(movingAnim)) scene.renderFrame();'), 'app loop renderuje przez bramkę');
  assert.ok(APP.includes('document.hidden)) return;'), 'S647: karta ukryta = pauza renderu');
  assert.ok(SCENE.includes('export function invalidate() { dynTracker.markDirty(); }'), 'S647: jawne invalidate() dla animacji/busy/pomiarów');
  assert.ok(SCENE.includes('hoveredElId = id || null; dynTracker.markDirty();'), 'S647: hover/highlight unieważnia klatkę');
  assert.ok(SCENE.split('\n').length <= 5085, 'scene.js <= 5085 linii (jest ' + SCENE.split('\n').length + ')');
});
