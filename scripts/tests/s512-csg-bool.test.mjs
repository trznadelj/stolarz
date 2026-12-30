// S512: operacje logiczne CSG na 2 zaznaczonych bryłach — suma / różnica (A−B) / przecięcie.
// Wynik = nowy element type 'csg' z el.meshGeom (JSON, mm, lokalnie), zaznaczalny i renderowany jak normalny element; undo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as csgOps from '../../public/js/csg-ops.js';
import * as scene from '../../public/js/scene.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

function fresh() {
  resetStore(store);
  i18n.setLang('pl');
  store.state.elements = [];
  store.state.groups = [];
  store.state.hardware = [];
  store.setSelectedId(null); store.setMultiSelect([]); store.setPickedGroup(false);
}
function boxEl(id, x, size) {
  const s = size || 200;
  const mat = store.state.materials[0].id;
  return { id, type: 'panel', name: id, width: s, height: s, thickness: s, materialId: mat, grain: 0, transform: { x, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
}
function setup() {
  fresh();
  const A = boxEl('A', -100), B = boxEl('B', 0); // A: x -200..0, B: x -100..100
  store.state.elements = [A, B];
  store.setMultiSelect(['A', 'B']); // kolejnosc A, B
  return { A, B };
}

test('S512: normalizeBoolOp i walidacja — 2 bryły wymagane, zła operacja', () => {
  assert.equal(csgOps.normalizeBoolOp('union'), 'union');
  assert.equal(csgOps.normalizeBoolOp('suma'), 'union');
  assert.equal(csgOps.normalizeBoolOp('diff'), 'diff');
  assert.equal(csgOps.normalizeBoolOp('roznicа'), null); // cyrylica nie jest wspierana
  assert.equal(csgOps.normalizeBoolOp('różnica'), 'diff');
  assert.equal(csgOps.normalizeBoolOp('intersect'), 'intersect');
  assert.equal(csgOps.normalizeBoolOp('przecięcie'), 'intersect');
  assert.equal(csgOps.normalizeBoolOp('bad'), null);
  setup();
  store.setMultiSelect(['A']);
  assert.equal(csgOps.runBoolean('union').error, 'needTwo', 'jedna bryła → needTwo');
  store.setMultiSelect(['A', 'B']);
  assert.equal(csgOps.runBoolean('bad').error, 'badOp', 'zła operacja');
  assert.equal(store.state.elements.length, 2, 'błąd nie zmienia sceny');
});

test('S512: union / diff / intersect na 2 prostopadłościanach — wymiary, pozycja, undo, meshGeom', () => {
  const expect = {
    union: { w: 300, cx: -50 },
    diff: { w: 100, cx: -150 }, // A − B: pozostaje x -200..-100
    intersect: { w: 100, cx: -50 } // x -100..0
  };
  for (const op of ['union', 'diff', 'intersect']) {
    setup();
    const res = csgOps.runBoolean(op);
    assert.equal(res.ok, true, op + ': ok ' + JSON.stringify(res));
    const el = res.element;
    assert.equal(el.type, 'csg', op + ': nowy element csg');
    assert.equal(el.csg.op, op, op + ': metadane operacji');
    assert.deepEqual(el.csg.inputs, ['A', 'B'], op + ': wejścia A,B');
    assert.equal(el.meshGeom.units, 'mm', op + ': geometria w mm');
    assert.ok(el.meshGeom.positions.length >= 9 * 3 && el.meshGeom.indices.length >= 3, op + ': zapisana geometria (pozycje+indeksy)');
    assert.ok(Array.isArray(el.meshGeom.normals) && el.meshGeom.normals.length === el.meshGeom.positions.length, op + ': normalne zapisane');
    assert.ok(Math.abs(el.width - expect[op].w) < 2, op + ': szerokość ' + el.width + ' (oczekiwane ' + expect[op].w + ')');
    assert.ok(Math.abs(el.height - 200) < 2 && Math.abs(el.depth - 200) < 2, op + ': wysokość/głębokość 200');
    assert.ok(Math.abs(el.transform.x - expect[op].cx) < 2, op + ': środek x ' + el.transform.x + ' (oczekiwane ' + expect[op].cx + ')');
    assert.equal(store.state.elements.length, 1, op + ': 2 wejścia zastąpione wynikiem');
    assert.equal(store.selectedId, el.id, op + ': wynik zaznaczony');
    // geometria odtwarzalna z JSON (zapis/odczyt projektu)
    const round = csgOps.geometryFromMeshGeom(JSON.parse(JSON.stringify(el.meshGeom)));
    assert.ok(round && round.attributes.position.count === el.meshGeom.positions.length / 3, op + ': roundtrip meshGeom');
    assert.ok(round.boundingBox && Math.abs(round.boundingBox.max.x - round.boundingBox.min.x - expect[op].w) < 2, op + ': bbox geometrii po roundtrip');
    // undo przywraca 2 wejścia
    store.undo();
    assert.equal(store.state.elements.length, 2, op + ': undo przywraca 2 bryły');
    assert.ok(store.state.elements.some((e) => e.id === 'A') && store.state.elements.some((e) => e.id === 'B'), op + ': undo przywraca A i B');
  }
});

test('S512: element CSG renderuje się i jest zaznaczalny (elementGroup + userData.elId), CLI bool', () => {
  setup();
  const res = csgOps.runBoolean('union');
  assert.ok(res.ok);
  const g = scene.elementGroup(res.element);
  assert.ok(g && g.children.length > 0, 'grupa elementu CSG zbudowana');
  let mesh = null;
  g.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  assert.ok(mesh && mesh.geometry && mesh.geometry.attributes.position.count >= 12, 'siatka CSG w scenie');
  assert.equal(mesh.userData.elId, res.element.id, 'userData.elId → picking/zaznaczanie');
  assert.ok(csgOps.elementSolidGeometry(res.element), 'geometria bryły wynikowej do dalszych operacji');
  // CLI/komenda
  const CMD = read('public/js/app-command.js');
  assert.ok(CMD.includes("cmd === 'bool' || cmd === 'boolean'") && CMD.includes('csgOps.runBoolean(args[0])'), 'app-command: bool union|diff|intersect');
  assert.ok(read('public/js/scene.js').includes("el.type === 'csg'") && read('public/js/scene.js').includes('geometryFromMeshGeom(el.meshGeom)'), 'scene.js: render elementu csg');
  i18n.setLang('pl');
  assert.match(i18n.t('bool.done'), /{op}.*{w}x{h}x{d}/);
  assert.match(i18n.t('bool.err.needTwo'), /2 bryły/);
  i18n.setLang('en');
  assert.match(i18n.t('bool.err.badOp'), /union \| diff \| intersect/);
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  i18n.setLang('pl');
});
