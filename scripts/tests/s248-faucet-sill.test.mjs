// S248: DRC — kran/bateria (także wbudowana w zlew) nie może przechodzić przez parapet ani otwór okna.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as drc from '../../public/js/drc.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { buildKuchniaSzawlowa, KUCHNIA_SZAWLOWA_ROOM } from '../../public/js/demo-kuchnia-szawlowa.js';
import { elementGroups } from './stubs/scene-stub.mjs';

const ROOM = { width: 4000, depth: 3500, height: 2500 };
const WIN_BACK = { type: 'window', wall: 'back', pos: 0.5, w: 1200 };
const WIN_LEFT = { type: 'window', wall: 'left', pos: 0.5, w: 1100, sill: 1010, h: 1320 };

function bx(x0, x1, y0, y1, z0, z1) {
  return { min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 } };
}

function setup(opening) {
  resetStore(store);
  elementGroups.clear();
  i18n.setLang('pl');
  store.setRoom({ width: ROOM.width, height: ROOM.height, depth: ROOM.depth });
  store.setOpenings(opening ? [opening] : []);
}

function addElement(el) {
  el.id = el.id || store.newId();
  if (store.state.elements.indexOf(el) < 0) store.state.elements.push(el);
  let g = null;
  if (el.type === 'appliance') {
    g = new THREE.Group();
    applianceGroup(el, g);
  } else if (el.type === 'panel') {
    g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(el.width, el.height, el.thickness || 18), new THREE.MeshBasicMaterial()));
  }
  if (g) {
    g.position.set(el.transform.x, el.transform.y || 0, el.transform.z);
    g.rotation.set(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0);
    elementGroups.set(el.id, g);
  }
  return el;
}

function faucetEl(x, y, z, extra) {
  return Object.assign({
    type: 'appliance', appliance: 'faucet', name: 'Bateria (kran)',
    width: 180, height: 360, depth: 220, faucetType: 'high-arc', faucetColor: 'black', faucetMount: 'deck',
    transform: { x: x, y: y, z: z, rx: 0, ry: 0, rz: 0 }
  }, extra || {});
}

function faucetPartBoxOf(el) {
  const g = elementGroups.get(el.id);
  g.updateMatrixWorld(true);
  const b = new THREE.Box3();
  const tmp = new THREE.Box3();
  g.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.userData.faucetPart && o.userData.sinkPart !== 'faucet') return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    b.union(tmp);
  });
  return b;
}

test('S248: geometria okna — strefa parapetu/otworu (ściana tylna i lewa, okno z/bez parapetu)', () => {
  // ściana tylna: lico z = -1750 + 20 = -1730; parapet 10..70 mm, y od sill-28=972 do 2200
  assert.equal(drc.faucetThroughWindow(bx(-100, 100, 980, 1100, -1700, -1660), WIN_BACK, ROOM), true, 'w parapet (30..70 mm od ściany)');
  assert.equal(drc.faucetThroughWindow(bx(-100, 100, 1010, 1200, -1720, -1665), WIN_BACK, ROOM), true, 'w otwór okna nad parapetem');
  assert.equal(drc.faucetThroughWindow(bx(-100, 100, 980, 1100, -1640, -1600), WIN_BACK, ROOM), false, 'przed parapetem (90..130 mm)');
  assert.equal(drc.faucetThroughWindow(bx(-100, 100, 850, 970, -1700, -1660), WIN_BACK, ROOM), false, 'poniżej spodu parapetu');
  assert.equal(drc.faucetThroughWindow(bx(-100, 100, 2210, 2300, -1700, -1660), WIN_BACK, ROOM), false, 'powyżej okna');
  assert.equal(drc.faucetThroughWindow(bx(700, 900, 980, 1100, -1700, -1660), WIN_BACK, ROOM), false, 'obok okna (poza światłem)');
  // ściana lewa pokoju 2440: lico x = -1220 + 20 = -1200
  const roomL = { width: 2440, depth: 3800, height: 2500 };
  assert.equal(drc.faucetThroughWindow(bx(-1200, -1170, 1000, 1200, -100, 100), WIN_LEFT, roomL), true, 'lewa ściana — strefa parapetu');
  assert.equal(drc.faucetThroughWindow(bx(-1110, -1070, 1000, 1200, -100, 100), WIN_LEFT, roomL), false, 'lewa ściana — 90..130 mm przed ścianą');
  // okno bez parapetu (drzwi balkonowe, sill 0) — strefa otworu od podłogi
  const noSill = { type: 'window', wall: 'back', pos: 0.5, w: 900, sill: 0, h: 2200, winType: 'balcony' };
  assert.equal(drc.faucetThroughWindow(bx(-100, 100, 100, 300, -1700, -1660), noSill, ROOM), true, 'otwór bez parapetu');
});

test('S248: deska parapetu (panel 200 mm od ściany) — kolizja bryły baterii', () => {
  setup(WIN_BACK);
  // deska parapetu: 500 szer., 200 głęb., 30 grub., góra = sill 1000
  addElement({
    type: 'panel', name: 'Parapet (dąb)', width: 500, height: 200, thickness: 30, materialId: 'm-oak-natural18',
    noCollide: true,
    transform: { x: 0, y: 1000 - 15, z: -1730 + 100, rx: -Math.PI / 2, ry: 0, rz: 0 }
  });
  // bateria 100..300 mm od ściany (poza standardową strefą 70 mm), ale w bryle deski
  const f = addElement(faucetEl(0, 859, -1730 + 120));
  const fb = faucetPartBoxOf(f);
  const pb = bx(-250, 250, 970, 1000, -1730, -1530);
  assert.equal(drc.faucetHitsSillBoard(fb, pb, WIN_BACK, ROOM), true, 'bateria wchodzi w deskę parapetu');
  assert.equal(drc.faucetThroughWindow(fb, WIN_BACK, ROOM), false, 'poza standardową strefą 70 mm (test ma sens)');
  const issues = drc.runDRC().filter((i) => i.elId === f.id);
  assert.equal(issues.length, 1, JSON.stringify(issues));
  assert.equal(issues[0].kind, 'error');
  assert.ok(issues[0].text.indexOf(i18n.t('drc.faucetSill')) >= 0, issues[0].text);
  // poza deską (środek okna w świetle, ale 500 mm od ściany) — czysto
  const f2 = addElement(faucetEl(0, 859, -1730 + 500, { id: 'f2' }));
  elementGroups.delete(f.id);
  assert.equal(drc.runDRC().filter((i) => i.elId === f2.id).length, 0, 'bateria 500 mm od ściany — bez błędu');
});

test('S248: runDRC — bateria w strefie parapetu/otworu okna → błąd DRC (PL/EN), przesunięta → 0 błędów', () => {
  setup(WIN_BACK);
  const f = addElement(faucetEl(0, 859, -1730 + 60));
  let mine = drc.runDRC().filter((i) => i.elId === f.id);
  assert.equal(mine.length, 1, JSON.stringify(mine));
  assert.equal(mine[0].kind, 'error');
  assert.ok(mine[0].text.indexOf(i18n.t('drc.faucetSill')) >= 0, mine[0].text);
  assert.ok(mine[0].text.indexOf(i18n.t('room.window')) >= 0, mine[0].text);
  // EN
  i18n.setLang('en');
  mine = drc.runDRC().filter((i) => i.elId === f.id);
  assert.equal(mine.length, 1);
  assert.ok(mine[0].text.indexOf(i18n.t('drc.faucetSill')) >= 0, mine[0].text);
  assert.ok(/window/i.test(mine[0].text), mine[0].text);
  i18n.setLang('pl');
  // przesunięta przed parapet (dalsze niż 70 mm od ściany) — 0 błędów
  f.transform.z = -1730 + 200;
  elementGroups.get(f.id).position.z = f.transform.z;
  assert.equal(drc.runDRC().filter((i) => i.elId === f.id).length, 0);
});

test('S248: bateria wbudowana w zlew (sinkPart=faucet) — też wykrywana', () => {
  setup(WIN_BACK);
  const s = addElement({
    type: 'appliance', appliance: 'sink', name: 'Zlew', width: 560, height: 200, depth: 460,
    sinkType: 'ceramic', sinkColor: 'graphite',
    transform: { x: 0, y: 859, z: -1730 + 150, rx: 0, ry: 0, rz: 0 }
  });
  const fb = faucetPartBoxOf(s);
  assert.ok(drc.faucetThroughWindow(fb, WIN_BACK, ROOM), 'bateria zlewu w strefie parapetu/okna: ' + fb.min.z + '..' + fb.max.z);
  const mine = drc.runDRC().filter((i) => i.elId === s.id);
  assert.equal(mine.length, 1, JSON.stringify(mine));
  assert.equal(mine[0].kind, 'error');
  assert.ok(mine[0].text.indexOf(i18n.t('drc.faucetSill')) >= 0, mine[0].text);
});

test('S248: demo kuchnia szałwiowa — krany w przerwie parapetu, DRC czyste (0 drc.faucetSill)', () => {
  resetStore(store);
  elementGroups.clear();
  i18n.setLang('pl');
  store.setRoom({ width: KUCHNIA_SZAWLOWA_ROOM.width, height: KUCHNIA_SZAWLOWA_ROOM.height, depth: KUCHNIA_SZAWLOWA_ROOM.depth });
  buildKuchniaSzawlowa();
  const els = store.state.elements || [];
  els.forEach((el) => {
    if (el.type !== 'appliance' && el.type !== 'panel') return;
    addElement(el);
  });
  const standalone = els.find((e) => e.appliance === 'faucet');
  const sink = els.find((e) => e.appliance === 'sink');
  assert.ok(standalone, 'czarna bateria w demo');
  assert.ok(sink, 'zlew w demo');
  const boards = els.filter((e) => e.type === 'panel' && /Parapet/.test(e.name || ''));
  assert.equal(boards.length, 2, 'parapet w dwóch odcinkach (z przerwą)');
  // obie baterie (czarna + wbudowana w zlew) nie przecinają desek parapetu
  const boardBoxes = boards.map((b) => {
    const g = elementGroups.get(b.id);
    g.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(g);
  });
  [standalone, sink].forEach((el) => {
    const fb = faucetPartBoxOf(el);
    boardBoxes.forEach((bb) => {
      assert.equal(fb.intersectsBox(bb), false, el.name + ': bryła baterii poza deską parapetu');
    });
  });
  const issues = drc.runDRC().filter((i) => String(i.text || '').indexOf(i18n.t('drc.faucetSill')) >= 0);
  assert.equal(issues.length, 0, JSON.stringify(issues));
});

test('S248: i18n — drc.faucetSill PL/EN (parity)', () => {
  i18n.setLang('pl');
  const pl = i18n.t('drc.faucetSill');
  i18n.setLang('en');
  const en = i18n.t('drc.faucetSill');
  assert.ok(pl && pl !== 'drc.faucetSill', pl);
  assert.ok(en && en !== 'drc.faucetSill', en);
  assert.notEqual(pl, en);
  assert.ok(/parapet/i.test(pl) && /okno/i.test(pl), pl);
  assert.ok(/sill|window/i.test(en), en);
  i18n.setLang('pl');
});
