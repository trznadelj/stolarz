// S336: poprawki UI według testu „Szafka z płyt” (S335):
//  - X/Y/Z = czysty bbox elementu BEZ okuć (zawiasy/uchwyty nie przesuwają narożnika),
//  - czytelne podpisy/tooltipy pól pozycji i wymiarów po obrocie,
//  - kafelek „Zawias” dodaje zawiasy do zaznaczonych drzwi (+2 szt., strona wg drzwi, toast gdy brak drzwi),
//  - po „Połącz” multi-selekcja wyczyszczona; dodanie nowego elementu nie dziedziczy starej selekcji,
//  - „Dodaj → Płyta” otwiera dialog W/S/G (600×400×18) i wstawia płytę przewidywalnie (obok zaznaczenia / środek widoku).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as scene from '../../public/js/scene.js';
import * as i18n from '../../public/js/i18n.js';
import { createElementActions } from '../../public/js/element-actions.js';
import { createConnections } from '../../public/js/connections.js';
import { openPanelAddDialog, addPanelNow } from '../../public/js/panel-add.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const PROPS = read('public/js/props.js');
const APP = readAppSrc();
const CONNECTIONS = read('public/js/connections.js');
const CAMERA_HELPERS = read('public/js/scene-camera-helpers.js');

function putInScene(el) {
  if (store.state.elements.indexOf(el) < 0) store.state.elements.push(el);
  const g = scene.elementGroup(el);
  scene.positionElementGroup(el, g);
  scene.elementGroups.set(el.id, g);
  g.updateMatrixWorld(true);
  return g;
}

test('S336: elementAnchor używa czystego bbox (bodyBox) — bez okuć', () => {
  assert.match(CAMERA_HELPERS, /import \{ bodyBox \} from '\.\/scene-mesh-helpers\.js'/, 'scene-camera-helpers importuje bodyBox');
  assert.match(CAMERA_HELPERS, /let b = bodyBox\(g\);/, 'elementAnchor liczy bodyBox(g)');
  assert.ok(!/const b = new THREE\.Box3\(\)\.setFromObject\(g\);\s*return \{/.test(CAMERA_HELPERS), 'brak starego setFromObject(g) w anchorze');
});

test('S336: drzwi — X/Y/Z to narożnik skrzydła bez zawiasów i uchwytu (Z = front płyty)', () => {
  resetStore(store);
  scene.elementGroups.clear();
  const el = store.newDoor({ name: 'Drzwi test', width: 600, height: 700, thickness: 18, hingeCount: 2, hingeSide: 'left' });
  el.transform = { x: 0, y: 350, z: 0, rx: 0, ry: 0, rz: 0 };
  const g = putInScene(el);
  const full = new THREE.Box3().setFromObject(g);
  // pełny bbox z okuciami sięga w tył (płytka zawiasu) i w przód (uchwyt)
  assert.ok(full.min.z < -50, 'okucia wystają w tył: ' + full.min.z);
  assert.ok(full.max.z > 20, 'uchwyt wystaje w przód: ' + full.max.z);
  const a = scene.elementAnchor(el.id);
  assert.ok(a, 'anchor istnieje');
  assert.ok(Math.abs(a.corner.x - (-300)) < 0.01, 'X = lewy bok skrzydła: ' + a.corner.x);
  assert.ok(Math.abs(a.corner.y - 0) < 0.01, 'Y = dół skrzydła: ' + a.corner.y);
  assert.ok(Math.abs(a.corner.z - (-9)) < 0.01, 'Z = tył płyty (nie płytka zawiasu): ' + a.corner.z);
  // wpisanie Z = 250 (front korpusu) + offset 9 → transform.z = 259, płyta 250..268
  el.transform.z = 250 + a.offset.z;
  scene.positionElementGroup(el, g);
  g.updateMatrixWorld(true);
  const a2 = scene.elementAnchor(el.id);
  assert.ok(Math.abs(a2.corner.z - 250) < 0.01, 'po wpisaniu Z=250 płyta stoi na 250: ' + a2.corner.z);
});

test('S336: płyta — anchor to czysty bbox płyty (bez bolców półki itp.)', () => {
  resetStore(store);
  scene.elementGroups.clear();
  const el = store.newPanel({ name: 'Bok', width: 500, height: 720, thickness: 18 });
  el.transform = { x: -300, y: 360, z: 250, rx: 0, ry: 0, rz: 0 };
  putInScene(el);
  const a = scene.elementAnchor(el.id);
  assert.ok(a, 'anchor istnieje');
  assert.ok(Math.abs(a.corner.x - (-550)) < 0.01 && Math.abs(a.corner.z - 241) < 0.01, 'narożnik płyty: ' + JSON.stringify(a.corner));
  assert.ok(Math.abs(a.offset.x - 250) < 0.01 && Math.abs(a.offset.z - 9) < 0.01, 'offset = połowa wymiarów');
});

test('S336: podpisy/tooltipy pozycji i „Wymiary po obrocie” + parytet PL/EN', () => {
  assert.ok(PROPS.includes("t('p.posHint')"), 'props: podpowiedź pozycji');
  assert.ok(PROPS.includes('id="p-pos-hint"'), 'props: widoczny hint pod X/Y/Z');
  assert.match(PROPS, /<div class="props-field"><label title="' \+ posHint \+ '">X<\/label>/, 'props: tooltip X = lewy-dolny-tył');
  assert.ok(PROPS.includes("t('p.dimsRotated')"), 'props: podpowiedź wymiarów po obrocie');
  assert.ok(PROPS.includes('id="p-dims-rot-hint"'), 'props: hint pokazywany przy obrocie rx/rz');
  for (const lang of ['pl', 'en']) {
    i18n.setLang(lang);
    for (const k of ['p.posHint', 'p.dimsRotated', 'hw.hingeNeedDoor', 'hw.hingeAdded', 'p.addPanel', 'p.addPanelHint', 'p.addPanelOk']) {
      const v = i18n.t(k);
      assert.ok(v && v !== k, lang + ': klucz ' + k);
    }
  }
  i18n.setLang('pl');
  assert.match(i18n.t('p.posHint'), /lewy-dolny-tył/i, 'PL: X/Y/Z = lewy-dolny-tył');
  assert.match(i18n.t('p.dimsRotated'), /Wymiary po obrocie/i, 'PL: Wymiary po obrocie');
  i18n.setLang('en');
  assert.match(i18n.t('p.posHint'), /bottom-left-back/i, 'EN: bottom-left-back');
  i18n.setLang('pl');
});

test('S336: kafelek „Zawias” dodaje +2 zawiasy do zaznaczonych drzwi (bez licznika okucia w hardware)', () => {
  resetStore(store);
  i18n.setLang('pl');
  let changes = 0;
  const toasts = [];
  const acts = createElementActions({ afterStateChange: () => { changes++; }, onToast: (m) => toasts.push(m) });
  // brak drzwi w zaznaczeniu → toast, bez zmian
  const panel = store.newPanel({ name: 'Płyta' });
  store.state.elements.push(panel);
  store.setSelectedId(panel.id);
  acts.addHardware('hinge');
  assert.equal(toasts.length, 1, 'toast przy braku drzwi');
  assert.match(toasts[0], /Zaznacz drzwi/, 'czytelny toast po polsku');
  assert.equal(store.state.hardware.length, 0, 'brak wpisu w liczniku okucia');
  // zaznaczone drzwi (domyślnie 2 zawiasy → +2 = 4), strona bez zmian
  const door = store.newDoor({ name: 'Drzwi', hingeCount: 2, hingeSide: 'right' });
  store.state.elements.push(door);
  store.setSelectedId(door.id);
  acts.addHardware('hinge');
  assert.equal(door.hingeCount, 4, 'zawiasy dodane (+2)');
  assert.equal(door.hingeSide, 'right', 'strona wg zawiasu drzwi');
  assert.equal(store.state.hardware.length, 0, 'licznik okucia bez sztucznego wpisu hinge');
  assert.equal(changes, 1, 'odświeżenie sceny po dodaniu');
  assert.match(toasts[1], /4/, 'toast podaje liczbę zawiasów');
  // drzwi z 0 zawiasów → ustawia 2
  const door0 = store.newDoor({ name: 'Drzwi 0', hingeCount: 0, hingeSide: 'left' });
  store.state.elements.push(door0);
  store.setMultiSelect([door0.id]);
  store.setSelectedId(null);
  acts.addHardware('hinge');
  assert.equal(door0.hingeCount, 2, 'domyślnie 2 zawiasy');
  assert.equal(door0.hingeSide, 'left', 'strona drzwi bez zmian');
});

function fakeEl(id) {
  return {
    id, value: '', textContent: '', style: {}, dataset: {},
    classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
    addEventListener() {}, focus() {}, select() {}, click() { if (this.onclick) this.onclick(); }
  };
}

test('S336: po „Połącz” multi-selekcja wyczyszczona (zostaje ostatni element)', () => {
  resetStore(store);
  scene.elementGroups.clear();
  const els = {};
  for (const id of ['overlay-connect', 'connect-type', 'connect-points', 'add-ecc-variant']) els[id] = fakeEl(id);
  els['connect-type'].value = 'confirmat';
  els['connect-points'].value = '1';
  const prevGet = document.getElementById;
  document.getElementById = (id) => els[id] || (document._byId ? document._byId[id] : null);
  try {
    const a = store.newPanel({ name: 'Bok lewy', width: 500, height: 720, thickness: 18 });
    a.transform = { x: -300, y: 360, z: 250, rx: 0, ry: 0, rz: 0 };
    const b = store.newPanel({ name: 'Bok prawy', width: 500, height: 720, thickness: 18 });
    b.transform = { x: 200, y: 360, z: 250, rx: 0, ry: 0, rz: 0 };
    putInScene(a); putInScene(b);
    const conn = createConnections({ afterStateChange: () => {} });
    store.setMultiSelect([a.id, b.id]);
    store.setSelectedId(b.id);
    conn.doConnect();
    assert.deepEqual(store.multiSelect, [], 'multiSelect wyczyszczony po Połącz');
    assert.equal(store.selectedId, b.id, 'zostaje zaznaczony ostatni element');
    assert.equal(store.state.groups.length, 1, 'powstał zestaw');
  } finally {
    document.getElementById = prevGet;
  }
  const doConnectSrc = CONNECTIONS.slice(CONNECTIONS.indexOf('function doConnect'), CONNECTIONS.indexOf('function touching'));
  assert.ok(doConnectSrc.includes('store.setMultiSelect([])'), 'doConnect: setMultiSelect([])');
  assert.ok(!doConnectSrc.includes('store.setMultiSelect(ids.slice())'), 'doConnect: nie zostawia multi-selekcji');
});

test('S336: dodanie nowego elementu nie dziedziczy starej multi-selekcji', () => {
  assert.match(APP, /if \(type === 'panel'\) \{ openPanelAddDialog\(\{ afterStateChange, setSelected: scene\.setSelected \}\); return; \}/, 'app.js: Płyta przez dialog');
  assert.match(APP, /el\.transform\.y = \(el\.height \|\| 100\) \/ 2;\s*store\.setMultiSelect\(\[\]\);\s*store\.state\.elements\.push\(el\);/, 'app.js: addElement czyści multiSelect');
});

test('S336: „Dodaj → Płyta” — dialog W/S/G (600×400×18) i przewidywalne miejsce', () => {
  resetStore(store);
  i18n.setLang('pl');
  const html = read('public/index.html');
  for (const id of ['overlay-add-panel', 'ap-w', 'ap-h', 'ap-t', 'btn-ap-add', 'btn-ap-cancel']) assert.ok(html.includes('id="' + id + '"'), 'index.html: ' + id);
  assert.ok(html.includes('value="600"') && html.includes('value="400"') && html.includes('value="18"'), 'domyślne wymiary 600×400×18');
  const els = {};
  for (const id of ['overlay-add-panel', 'ap-w', 'ap-h', 'ap-t', 'btn-ap-add', 'btn-ap-cancel']) els[id] = fakeEl(id);
  const prevGet = document.getElementById;
  document.getElementById = (id) => els[id] || null;
  let selected = null, changes = 0;
  try {
    // 1) brak zaznaczenia → środek widoku (0,0), płyta stoi na podłodze
    openPanelAddDialog({ afterStateChange: () => { changes++; }, setSelected: (id) => { selected = id; } });
    assert.equal(els['ap-w'].value, 600, 'dialog: W=600');
    assert.equal(els['ap-h'].value, 400, 'dialog: H=400');
    assert.equal(els['ap-t'].value, 18, 'dialog: G=18');
    assert.ok(!els['overlay-add-panel'].classList.contains('hidden'), 'dialog widoczny');
    els['btn-ap-add'].click();
    assert.ok(els['overlay-add-panel'].classList.contains('hidden'), 'dialog zamknięty po dodaniu');
    assert.equal(store.state.elements.length, 1, 'płyta dodana');
    const p1 = store.state.elements[0];
    assert.equal(p1.width, 600); assert.equal(p1.height, 400); assert.equal(p1.thickness, 18);
    assert.equal(p1.transform.x, 0, 'środek widoku X');
    assert.equal(p1.transform.y, 200, 'stoi na podłodze (Y = H/2)');
    assert.equal(p1.transform.z, 0, 'środek widoku Z');
    assert.equal(selected, p1.id, 'nowa płyta zaznaczona');
    assert.equal(changes, 1, 'odświeżenie po dodaniu');
    // 2) z zaznaczeniem → płyta obok zaznaczenia (po prawej, +100 mm), własne wymiary
    putInScene(p1);
    store.setSelectedId(p1.id);
    openPanelAddDialog({ afterStateChange: () => { changes++; }, setSelected: (id) => { selected = id; } });
    els['ap-w'].value = '300'; els['ap-h'].value = '800'; els['ap-t'].value = '18';
    els['btn-ap-add'].click();
    const p2 = store.state.elements[1];
    assert.equal(p2.width, 300); assert.equal(p2.height, 800);
    assert.equal(p2.transform.x, 600 / 2 + 100 + 300 / 2, 'obok zaznaczenia (X = prawy bok + 100 mm + W/2)');
    assert.equal(p2.transform.y, 400, 'stoi na podłodze');
    assert.equal(p2.transform.z, 0, 'Z wyśrodkowane wg grubości (tył = tył zaznaczenia)');
    // 3) addPanelNow czyści multi-select (nowa płyta nie dziedziczy starej selekcji)
    store.setMultiSelect([p1.id, p2.id]);
    const p3 = addPanelNow({ afterStateChange: () => {} }, { width: 100, height: 100, thickness: 18 });
    assert.deepEqual(store.multiSelect, [], 'multiSelect wyczyszczony');
    assert.equal(p3.width, 100);
  } finally {
    document.getElementById = prevGet;
  }
});
