// S342/S406: tryb Mebel — po zaznaczeniu izoluje mebel (cała grupa / luźne elementy bez groupId), bez kadrowania kamery.
// Inne grupy i pokój/szkic są ukryte; brak zaznaczenia / Esc → clearIsolation (pokój wraca).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as scene from '../../public/js/scene.js';
import * as i18n from '../../public/js/i18n.js';
import * as mp from '../../public/js/mode-panels.js';
import { addPanelNow } from '../../public/js/panel-add.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP = readAppSrc();
const SCENE = read('public/js/scene.js');
const MODE_PANELS = read('public/js/mode-panels.js');
const AR = read('public/js/ar.js');

function putInScene(el) {
  if (store.state.elements.indexOf(el) < 0) store.state.elements.push(el);
  const g = scene.elementGroup(el);
  scene.positionElementGroup(el, g);
  scene.elementGroups.set(el.id, g);
  g.updateMatrixWorld(true);
  return g;
}
function meshOf(g) { let mesh = null; g.traverse((o) => { if (!mesh && o.isMesh) mesh = o; }); return mesh; }
function emissiveOf(g) { const m = meshOf(g); return m && m.material && m.material.emissive ? m.material.emissive.getHex() : null; }

function setDummyScene() { try { scene.clearIsolation(); } catch (e) {} scene.__setIsolationRefsForTests({ scene: new THREE.Scene() }); }

function makeSpyScene() {
  const calls = { isolate: [], opts: [], frame: [], clear: 0, camGet: 0, camSet: 0 };
  return {
    calls,
    api: {
      isolateElements(ids, opts) { calls.isolate.push(ids.slice()); calls.opts.push(opts || null); },
      frameElements(ids) { calls.frame.push(ids.slice()); },
      clearIsolation() { calls.clear++; },
      getCamState() { calls.camGet++; return { pos: [0, 0, 0], target: [0, 0, 0] }; },
      setCamState() { calls.camSet++; }
    }
  };
}

test('S406: Mebel — luźne płyty razem (nowa płyta nie znika), inne grupy ukryte, bez kadrowania', () => {
  resetStore(store); scene.elementGroups.clear(); setDummyScene();
  store.setWorkMode('construction'); store.setPickedGroup(false); i18n.setLang('pl');
  const p1 = store.newPanel({ name: 'Bok', width: 500, height: 720, thickness: 18 });
  const p2 = store.newPanel({ name: 'Półka', width: 560, height: 18, thickness: 300 });
  const g1 = putInScene(p1), g2 = putInScene(p2);
  // inna grupa (inny mebel) — musi zostać ukryta przy zaznaczeniu luźnych płyt
  const gm = store.newPanel({ name: 'Obcy mebel', width: 400, height: 400, thickness: 18, groupId: 'g-other' });
  const gg = putInScene(gm);
  let sel = { selectedId: null, multiSelect: [], pickedGroup: false };
  const spy = makeSpyScene();
  const view = mp.createMebelView({ scene: spy.api, getElements: () => store.state.elements, getMode: () => store.workMode, getSelection: () => sel });
  view.enterMode();
  assert.equal(g1.visible, true); assert.equal(g2.visible, true); assert.equal(gg.visible, true, 'bez zaznaczenia widać wszystko');
  assert.equal(view.isActive(), false);
  // zaznacz luźną płytę → wszystkie luźne płyty widoczne, obca grupa ukryta
  sel = { selectedId: p1.id, multiSelect: [], pickedGroup: false };
  const r1 = view.syncSelection();
  assert.equal(r1.ok, true); assert.equal(r1.isolated, true);
  assert.deepEqual(r1.visibleIds.slice().sort(), [p1.id, p2.id].sort(), 'wszystkie luźne płyty (bez grupy)');
  assert.equal(spy.calls.isolate.length, 1);
  assert.deepEqual(spy.calls.opts[0], { helpers: false }, 'Mebel: bez ukrywania pomocników');
  // symulacja widoczności jak w scene.isolateElements
  scene.isolateElements(r1.visibleIds, { helpers: false });
  assert.equal(g1.visible, true); assert.equal(g2.visible, true); assert.equal(gg.visible, false, 'inna grupa ukryta');
  assert.equal(view.isActive(), true);
  // dodanie nowej płyty (Dodaj → Płyta): nowa luźna płyta zaznaczona, stare luźne nadal widoczne
  const ctx = {
    afterStateChange: () => { view.syncSelection(); },
    setSelected: (id) => { store.setSelectedId(id); sel = { selectedId: id, multiSelect: [], pickedGroup: false }; view.syncSelection(); }
  };
  const p3 = addPanelNow(ctx, { width: 600, height: 400, thickness: 18 });
  putInScene(p3);
  const r2 = view.syncSelection();
  assert.equal(r2.isolated, true);
  assert.ok(r2.visibleIds.indexOf(p3.id) >= 0 && r2.visibleIds.indexOf(p1.id) >= 0 && r2.visibleIds.indexOf(p2.id) >= 0, 'wszystkie luźne płyty razem');
  scene.isolateElements(r2.visibleIds, { helpers: false });
  assert.equal(scene.elementGroups.get(p1.id).visible, true, 'pierwsza płyta nadal widoczna');
  assert.equal(scene.elementGroups.get(p2.id).visible, true, 'druga płyta nadal widoczna');
  assert.equal(scene.elementGroups.get(p3.id).visible, true, 'nowa płyta widoczna');
  // kamera nietknięta, brak kadrowania
  assert.equal(spy.calls.frame.length, 0, 'brak scene.frameElements');
  assert.equal(spy.calls.camSet, 0, 'kamera nie została przestawiona');
  assert.equal(spy.calls.camGet, 0);
  // highlight działa
  scene.applyHighlight();
  assert.notEqual(emissiveOf(scene.elementGroups.get(p3.id)), 0, 'zaznaczona płyta podświetlona');
  assert.equal(emissiveOf(g1), 0, 'niezaznaczona bez podświetlenia');
  scene.clearIsolation();
  resetStore(store); scene.elementGroups.clear(); store.setWorkMode('furniture');
});

test('S406: Mebel — zaznaczenie grupy izoluje całą grupę; zmiana zaznaczenia; brak zaznaczenia zdejmuje izolację', () => {
  resetStore(store); scene.elementGroups.clear(); setDummyScene();
  store.setWorkMode('construction');
  const l1 = store.newPanel({ name: 'Luźna', width: 300, height: 300, thickness: 18 });
  const m1 = store.newPanel({ name: 'M1', width: 400, height: 400, thickness: 18, groupId: 'g1' });
  const m2 = store.newPanel({ name: 'M2', width: 400, height: 400, thickness: 18, groupId: 'g1' });
  const n1 = store.newPanel({ name: 'N1', width: 400, height: 400, thickness: 18, groupId: 'g2' });
  [l1, m1, m2, n1].forEach(putInScene);
  let sel = { selectedId: m1.id, multiSelect: [], pickedGroup: true };
  const spy = makeSpyScene();
  const view = mp.createMebelView({ scene: spy.api, getElements: () => store.state.elements, getMode: () => store.workMode, getSelection: () => sel });
  view.enterMode();
  assert.deepEqual(spy.calls.isolate[0].slice().sort(), [m1.id, m2.id].sort(), 'zaznaczenie elementu grupy = cała grupa');
  scene.isolateElements(spy.calls.isolate[0], { helpers: false });
  assert.equal(scene.elementGroups.get(m1.id).visible, true); assert.equal(scene.elementGroups.get(m2.id).visible, true);
  assert.equal(scene.elementGroups.get(l1.id).visible, false, 'luźne ukryte przy zaznaczeniu grupy');
  assert.equal(scene.elementGroups.get(n1.id).visible, false, 'inna grupa ukryta');
  // zmiana zaznaczenia na inną grupę
  sel = { selectedId: n1.id, multiSelect: [], pickedGroup: true };
  const r2 = view.syncSelection();
  assert.deepEqual(r2.visibleIds, [n1.id]);
  scene.isolateElements(r2.visibleIds, { helpers: false });
  assert.equal(scene.elementGroups.get(n1.id).visible, true);
  assert.equal(scene.elementGroups.get(m1.id).visible, false, 'poprzednia grupa ukryta');
  // multi-selekcja: suma grup
  sel = { selectedId: m1.id, multiSelect: [m1.id, n1.id], pickedGroup: true };
  const r3 = view.syncSelection();
  assert.deepEqual(r3.visibleIds.slice().sort(), [m1.id, m2.id, n1.id].sort(), 'multiSelect = suma');
  // brak zaznaczenia → clearIsolation i wszystko wraca
  const clearsBefore = spy.calls.clear;
  sel = { selectedId: null, multiSelect: [], pickedGroup: false };
  const r4 = view.syncSelection();
  assert.equal(r4.isolated, false);
  assert.equal(spy.calls.clear, clearsBefore + 1, 'brak zaznaczenia zdejmuje izolację');
  assert.equal(view.isActive(), false);
  scene.clearIsolation();
  [l1, m1, m2, n1].forEach((e) => assert.equal(scene.elementGroups.get(e.id).visible, true, 'po clear wszystko widoczne'));
  assert.equal(spy.calls.frame.length, 0, 'nigdy nie kadruje kamery');
  assert.equal(spy.calls.camSet, 0);
  resetStore(store); scene.elementGroups.clear(); store.setWorkMode('furniture');
});

test('S406: źródła — Mebel izoluje z helpers:false, pokój chroniony w updateRoomVisibility, AR/Esc bez zmian', () => {
  assert.ok(/const mebelView = modePanels\.createMebelView\(/.test(APP), 'app.js tworzy mebelView');
  assert.ok(APP.includes('getSelection: () => ({ selectedId: store.selectedId, multiSelect: store.multiSelect, pickedGroup: store.pickedGroup })'), 'app.js przekazuje getSelection');
  assert.ok(/if \(store\.workMode === 'construction'\) mebelView\.syncSelection\(\);/.test(APP), 'refreshProps synchronizuje izolację Mebla');
  assert.ok(!/createMebelIsolation|mebelIsolation|mebel\.isolateHint/.test(APP), 'brak starej logiki izolacji w app.js');
  // ESC w Meblu: odznacza i leaveMode zdejmuje izolację
  const iEsc = APP.indexOf("if (store.tool === 'measure' || store.tool === 'pencil')");
  const esc = APP.slice(iEsc - 100, iEsc + 1200);
  assert.match(esc, /store\.workMode === 'construction'[\s\S]*?store\.setSelectedId\(null\)/);
  assert.match(esc, /mebelView\.leaveMode\(\)/);
  // kontroler Mebla: izoluje z { helpers: false }, nie kadruje
  assert.ok(MODE_PANELS.includes('export function mebelIsolationIds'), 'mebelIsolationIds');
  assert.ok(MODE_PANELS.includes("sceneApi.isolateElements(ids, { helpers: false })"), 'Mebel izoluje z helpers:false');
  assert.ok(!/frameElements\s*\(/.test(MODE_PANELS), 'kontroler Mebla nie kadruje');
  assert.ok(!/getCamState|setCamState/.test(MODE_PANELS), 'kontroler Mebla nie dotyka kamery');
  // AR nadal pełna izolacja
  assert.ok(AR.includes('scene.isolateElements(plan.ids)'), 'AR nadal używa isolateElements');
  assert.ok(/export function isolateElements\(ids, opts\)/.test(SCENE), 'scene.isolateElements(ids, opts)');
  assert.ok(SCENE.includes('const helpers = !(opts && opts.helpers === false)'), 'opcja helpers:false dla Mebla');
  assert.ok(/export function frameElements\(ids\)/.test(SCENE), 'scene.frameElements zostaje');
  assert.ok(SCENE.includes('reapplyIsolation();'), 'buildScene odtwarza izolację (z zapamiętanymi opts)');
  assert.ok(/if \(isolationIds && isolationIds\.length\) \{ if \(roomSketch\) roomSketch\.visible = false; if \(roomGroup\) roomGroup\.visible = false; return; \}/.test(SCENE), 'updateRoomVisibility nie przywraca pokoju podczas izolacji');
  // i18n: brak nieaktualnego komunikatu o izolowaniu
  i18n.setLang('pl');
  assert.equal(i18n.t('mebel.isolateHint'), 'mebel.isolateHint', 'klucz usunięty');
  i18n.setLang('en');
  assert.equal(i18n.t('mebel.isolateHint'), 'mebel.isolateHint');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  i18n.setLang('pl');
  assert.ok(APP.split('\n').length < 5400, 'app.js < 5400 (' + APP.split('\n').length + ')');
});
