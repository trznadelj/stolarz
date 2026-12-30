// S130: „Dodaj kuchnię" — natychmiastowy wskaźnik zajętości i odłożenie ciężkiej budowy sceny.
// Sprawdza: (1) leniwe otwory CSG w płytach (panelHolesGeometry defer), (2) insertFromUI pokazuje busy
// od razu i woła buildScene tylko raz (po odłożeniu do kolejnej klatki).
import test from 'node:test';
import { kitchenSource } from './kitchen-src.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as drilling from '../../public/js/drilling.js';
import * as sceneGeom from '../../public/js/scene-geometry.js';
import * as scene from './stubs/scene-stub.mjs';
import * as kitchen from '../../public/js/kitchen.js';
import { ROOM_KITCHEN_RUN } from '../../public/js/rooms-data.js';
import { resetStore } from './helpers.mjs';
import { readAppSrc } from './app-src.mjs';

test('S130: panelHolesGeometry z defer zwraca geometrię bazową i odkłada CSG', () => {
  resetStore(store);
  const els = templates.generateFor('szafka-kuchenna', {
    width: 600, height: 720, depth: 560, materialId: 'm-white18',
    doors: 2, drawers: 0, shelfCount: 1, connectionTop: 'confirmat', connectionBottom: 'confirmat'
  });
  store.state.elements = els;
  const panel = els.find((e) => e.type === 'panel' && drilling.connectorHolesForPanel(e, els).length > 0);
  assert.ok(panel, 'szafka kuchenna ma płytę z otworami pod łączniki');
  const base = new THREE.BoxGeometry(panel.width, panel.height, panel.thickness);
  const fast = sceneGeom.panelHolesGeometry(panel, base, { defer: true });
  assert.equal(fast, base, 'defer: od razu geometria bazowa bez CSG');
  assert.equal(base.userData.pendingPanelHoles, true, 'flaga oczekujących otworów');
  const full = sceneGeom.panelHolesGeometry(panel, new THREE.BoxGeometry(panel.width, panel.height, panel.thickness));
  assert.notEqual(full, base, 'bez defer: geometria CSG z otworami');
  assert.ok(full.attributes.position.count > 24, 'otwory dodają wierzchołki');
  const base2 = new THREE.BoxGeometry(panel.width, panel.height, panel.thickness);
  assert.equal(sceneGeom.panelHolesGeometry(panel, base2, { defer: true }), full, 'kolejny defer trafia w cache bez CSG');
});

test('S130: insertFromUI pokazuje busy od razu, odkłada budowę i woła buildScene raz', async () => {
  resetStore(store);
  // Minimalny DOM dla busy.js (overlay postępu)
  const nodeStub = () => ({
    style: {}, children: [], textContent: '', innerHTML: '',
    classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {}, removeAttribute() {}, appendChild() {}, addEventListener() {},
    querySelector() { return null; }, querySelectorAll() { return []; }
  });
  const origCreate = globalThis.document.createElement;
  const origBody = globalThis.document.body;
  globalThis.document.createElement = () => nodeStub();
  globalThis.document.body = { appendChild() {}, removeChild() {}, contains() { return true; } };
  try {
    kitchen.setKitchenRun(ROOM_KITCHEN_RUN['Kuchnia']);
    let hookCalls = 0;
    store.hooks.afterStateChange = () => { hookCalls++; scene.buildScene(); };
    const before = store.state.elements.length;
    const b0 = scene.counts.buildScene;
    kitchen.insertFromUI();
    assert.equal(window.__busy && window.__busy.visible, true, 'spinner widoczny od razu po kliknięciu');
    assert.equal(store.state.elements.length, before, 'ciężka budowa odłożona do następnej klatki');
    // S461: czekamy na faktyczne zakończenie odkładanej budowy (na wolnym/obciążonym CI 80 ms bywało za mało)
    const t0 = Date.now();
    while (Date.now() - t0 < 5000 && !(store.state.elements.length > before && window.__busy && window.__busy.visible === false)) {
      await new Promise((r) => setTimeout(r, 10));
    }
    assert.ok(store.state.elements.length > before, 'kuchnia wstawiona po odłożeniu');
    assert.equal(window.__busy && window.__busy.visible, false, 'spinner schowany po zakończeniu');
    assert.equal(hookCalls, 1, 'afterStateChange wołane raz');
    assert.equal(scene.counts.buildScene - b0, 1, 'buildScene wołane raz (nie X razy)');
    // drugie kliknięcie w trakcie nie dubluje budowy — po zakończeniu można wstawić ponownie
    assert.equal(store.state.groups.filter((g) => g.kitchenRun).length > 0, true, 'grupy kuchni w projekcie');
  } finally {
    globalThis.document.createElement = origCreate;
    globalThis.document.body = origBody;
    store.hooks.afterStateChange = null;
  }
});

test('S130: źródła — „Wczytaj przykład (Kuchnia)" i kafelki kuchni używają busy', () => {
  const appSrc = readAppSrc();
  assert.match(appSrc, /btn-intro-sample[^\n]*withBusySync\(i18n\.t\('busy\.kitchen\.add'\)/, 'intro sample z busy');
  assert.match(appSrc, /busy\.kitchen\.add/, 'kafelki kuchni z busy.kitchen.add');
  const ktSrc = kitchenSource();
  const m = ktSrc.match(/export function insertFromUI\(\)[\s\S]*?\n}/);
  assert.ok(m, 'insertFromUI istnieje');
  assert.match(m[0], /showBusy\(/, 'insertFromUI pokazuje busy');
  assert.match(m[0], /hideBusy\(/, 'insertFromUI chowa busy');
});
