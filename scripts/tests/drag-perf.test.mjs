// S120: wydajne przeciąganie — lekki ruch istniejących grup (bez buildScene na każdy pointermove),
// tanie kolizje na bboxach, throttlowane cienie, pełna aktualizacja dopiero po puszczeniu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import { resetStore } from './helpers.mjs';
import { findSupportTop, isSupportElement, shouldAutoHeight, SUPPORT_HYSTERESIS } from '../../public/js/drag-height.js';
import { readInteractionSrc } from './interaction-src.mjs';

const SRC = readInteractionSrc();

const RECT = { left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 };
const CANVAS = { getBoundingClientRect: () => RECT, style: {}, addEventListener() {} };
globalThis.document.getElementById = (id) => (id === 'canvas' ? CANVAS : null);
if (globalThis.window) {
  globalThis.window.addEventListener = () => {};
  globalThis.window.matchMedia = () => ({ matches: false });
}

function makeHarness() {
  resetStore(store);
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  store.setSnapEnabled(false);
  store.setGridSize(0);
  store.setCollisionResist(true);
  store.setWorkMode('furniture');
  store.setTool('move');
  store.setPickedGroup(false);
  store.setMultiSelect([]);
  store.setSelectedId(null);
  store.setAxisLock && store.setAxisLock('');
  const elementGroups = new Map();
  const raycasterMeshes = [];
  const connectionMeshes = [];
  const panelMeshes = [];
  const scene3 = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 800 / 600, 1, 20000);
  camera.position.set(0, 3000, 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  let buildCalls = 0, highlightCalls = 0, shadowCalls = 0, dimCalls = 0;
  let lastArrow = null;
  const buildScene = () => {
    buildCalls++;
    store.state.elements.forEach((el) => {
      const g = elementGroups.get(el.id);
      if (g) { g.position.set(el.transform.x, el.transform.y, el.transform.z); g.updateMatrixWorld(true); }
    });
  };
  const applyHighlight = () => { highlightCalls++; };
  const updateDimensions = () => { dimCalls++; };
  const markShadowsDirty = () => { shadowCalls++; };
  const elementWorldBox = (id) => {
    const g = elementGroups.get(id);
    if (!g) return null;
    g.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(g);
    return b.isEmpty() ? null : b;
  };
  const positionElementGroup = (el, g) => {
    g.position.set(el.transform.x, el.transform.y, el.transform.z);
    g.rotation.set(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0);
  };
  const setSelected = (id) => { store.setSelectedId(id); };

  let src = SRC.replace(/^import .*$/gm, '').replace(/^export /gm, '');
  const fn = new Function(
    'THREE', 'store', 'raycaster', 'pointer', 'elementGroups', 'raycasterMeshes', 'connectionMeshes', 'panelMeshes',
    'camera', 'controls', 'buildScene', 'applyHighlight', 'setSelected', 'updateDimensions', 'handleMeshes', 'updateHandles',
    'showDragArrow', 'hideDragArrow', 'isQuadView', 'getQuadCamera', 'showFaceHighlight', 'hideFaceHighlight',
    'pickOpening', 'toggleOpening', 'setHoverElement', 'toggleLamp', 'toggleCurtain', 'isLampElement', 'isCurtainElement',
    'markShadowsDirty', 'elementWorldBox', 'positionElementGroup', 'threeScene', 'rotateAssembly', 'rotateGroup',
    'i18nText', 'findSupportTop', 'isSupportElement', 'shouldAutoHeight', 'SUPPORT_HYSTERESIS',
    'isCoverElement', 'snapCoverToOpening', 'applyCoverFit',
    'kitchenRunIdOf', 'membersForScope', 'nextClickScope', 'defaultScopeFor', 'clickLevelFor', 'kitchenRunMembersOf', // S693: zaznaczanie hierarchiczne
    src + '\nreturn { onPointerDown, onPointerMove, onPointerUp, setAxisLock, clearMeasure, pick };'
  )(
    THREE, store, new THREE.Raycaster(), new THREE.Vector2(), elementGroups, raycasterMeshes, connectionMeshes, panelMeshes,
    camera, { enabled: true }, buildScene, applyHighlight, setSelected, updateDimensions, [], () => {},
    (from, to) => { lastArrow = { from, to }; }, () => {}, () => false, () => camera, () => {}, () => {},
    () => null, () => {}, () => {}, () => {}, () => {}, () => false, () => false,
    markShadowsDirty, elementWorldBox, positionElementGroup, scene3, () => {}, () => {},
    (k) => k, findSupportTop, isSupportElement, shouldAutoHeight, SUPPORT_HYSTERESIS,
    () => false, () => null, () => {},
    () => null, (el) => (el ? [el] : []), () => 'element', (el) => (el && el.groupId ? 'group' : 'element'), () => 'element', (el) => (el ? [el] : []) // S693
  );

  const addEl = (id, x, y, z, extra) => {
    const el = Object.assign({
      id, type: 'panel', width: 400, height: 400, thickness: 400,
      transform: { x, y, z, rx: 0, ry: 0, rz: 0 }
    }, extra || {});
    store.state.elements.push(el);
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(400, 400, 400), new THREE.MeshStandardMaterial());
    mesh.userData.elId = id;
    g.add(mesh);
    g.position.set(x, y, z);
    g.userData.elId = id;
    g.updateMatrixWorld(true);
    elementGroups.set(id, g);
    raycasterMeshes.push(mesh);
    return el;
  };

  const clientAt = (wx, wz, wy) => {
    const v = new THREE.Vector3(wx, wy == null ? 400 : wy, wz).project(camera);
    return { x: (v.x + 1) / 2 * RECT.width, y: (1 - v.y) / 2 * RECT.height };
  };
  const ev = (x, y, extra) => Object.assign({
    target: CANVAS, button: 0, clientX: x, clientY: y,
    altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, pointerType: 'mouse'
  }, extra || {});

  return {
    fn, store, elementGroups, addEl, clientAt, ev, scene3,
    buildCalls: () => buildCalls, highlightCalls: () => highlightCalls, shadowCalls: () => shadowCalls,
    dimCalls: () => dimCalls, arrow: () => lastArrow
  };
}

test('S120 drag: 50 ruchów myszy bez buildScene; ruch przenosi grupę; po puszczeniu pełna aktualizacja', () => {
  const h = makeHarness();
  const el = h.addEl('p1', 0, 200, 0);
  const start = h.clientAt(0, 0);
  h.fn.onPointerDown(h.ev(start.x, start.y));
  assert.equal(h.buildCalls(), 0, 'pointerdown nie przebudowuje sceny');
  assert.equal(h.elementGroups.get('p1').position.x, 0);

  const t0 = performance.now();
  for (let i = 1; i <= 50; i++) {
    const c = h.clientAt(i * 4, 0);
    h.fn.onPointerMove(h.ev(c.x, c.y));
  }
  const dt = performance.now() - t0;
  assert.equal(h.buildCalls(), 0, 'żaden z 50 ruchów nie może wołać buildScene');
  assert.equal(h.highlightCalls(), 0, 'applyHighlight nie jest wołane per ruch');
  assert.ok(h.shadowCalls() <= 2, 'cienie throttlowane (max ~co 120 ms), było: ' + h.shadowCalls());
  assert.ok(dt < 500, '50 ruchów powinno być tanie, było ' + dt.toFixed(1) + ' ms');
  // grupa podąża za store bez przebudowy
  assert.equal(h.elementGroups.get('p1').position.x, el.transform.x);
  assert.ok(el.transform.x > 100, 'element przesunięty: ' + el.transform.x);
  assert.ok(h.arrow(), 'strzałka przesunięcia rysowana');

  const beforeUp = h.buildCalls();
  h.fn.onPointerUp(h.ev(start.x, start.y, { button: 0 }));
  assert.equal(h.buildCalls(), beforeUp + 1, 'po puszczeniu pełna aktualizacja sceny');
  assert.equal(h.highlightCalls(), 1, 'applyHighlight raz po puszczeniu');
  assert.equal(h.elementGroups.get('p1').position.x, el.transform.x, 'grupa spójna z transformem po puszczeniu');
  assert.equal(el.colliding, false);
  assert.equal(el.outOfRoom, false);
});

test('S120 drag: odporność na kolizje (collisionResist) zatrzymuje na bboxie bez buildScene', () => {
  const h = makeHarness();
  const el = h.addEl('p1', 0, 200, 0);
  h.addEl('p2', 1000, 200, 0, { hanging: true }); // bryła stała w drodze (nie jest podporą S117)
  const start = h.clientAt(0, 0);
  h.fn.onPointerDown(h.ev(start.x, start.y));
  for (let i = 1; i <= 10; i++) {
    const c = h.clientAt(90 * i, 0);
    h.fn.onPointerMove(h.ev(c.x, c.y));
  }
  assert.equal(h.buildCalls(), 0, 'kolizje w trakcie drag bez buildScene');
  assert.ok(el.transform.x <= 602 && el.transform.x > 580, 'zatrzymany przed ścianą p2: x=' + el.transform.x);
  assert.equal(el.colliding, false, 'w miejscu zatrzymania bez kolizji');
  h.fn.onPointerUp(h.ev(start.x, start.y));
  assert.equal(h.buildCalls(), 1);
});

test('S120 drag: blokada osi i auto-wysokość S117 działają bez buildScene', () => {
  // blokada osi X: ruch po skosie nie zmienia Z
  const h = makeHarness();
  const el = h.addEl('p1', 0, 200, 0);
  h.fn.setAxisLock('x');
  const s = h.clientAt(0, 0);
  h.fn.onPointerDown(h.ev(s.x, s.y));
  const c = h.clientAt(200, 150);
  h.fn.onPointerMove(h.ev(c.x, c.y));
  assert.ok(el.transform.x > 100, 'oś X się przesuwa');
  assert.equal(el.transform.z, 0, 'oś Z zablokowana');
  assert.equal(h.buildCalls(), 0);
  h.fn.onPointerUp(h.ev(s.x, s.y));

  // auto-wysokość: najazd na blat (top=1000) podnosi element
  const h2 = makeHarness();
  const e1 = h2.addEl('p1', 0, 200, 0);
  h2.addEl('stol', 800, 800, 0, { id: 'stol' });
  const s2 = h2.clientAt(0, 0);
  h2.fn.onPointerDown(h2.ev(s2.x, s2.y));
  const c2 = h2.clientAt(800, 0);
  h2.fn.onPointerMove(h2.ev(c2.x, c2.y));
  assert.equal(h2.buildCalls(), 0);
  assert.ok(Math.abs(e1.transform.x - 800) < 2, 'x na blacie: ' + e1.transform.x);
  assert.ok(Math.abs(e1.transform.y - 1200) < 2, 'S117: podniesione na top 1000 (y=1200), było ' + e1.transform.y);
});

test('S120 drag: guardy źródłowe — brak buildScene/applyHighlight w onPointerMove (poza blokiem poza drag)', () => {
  const a = SRC.indexOf('export function onPointerMove');
  const b = SRC.indexOf('function isSnapSolid');
  const moveSrc = SRC.slice(a, b);
  assert.ok(!/buildScene\(/.test(moveSrc), 'onPointerMove nie woła buildScene');
  assert.ok(!/applyHighlight\(/.test(moveSrc), 'onPointerMove nie woła applyHighlight');
  assert.ok(/markDragShadowsThrottled\(drag\)/.test(moveSrc), 'cienie przez throttle');
  assert.ok(/positionElementGroup\(/.test(SRC), 'lekki ruch przez positionElementGroup');
});
