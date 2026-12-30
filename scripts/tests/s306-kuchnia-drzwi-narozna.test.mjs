// S306: uwagi 25.12 wieczorem — Kuchnia szałwiowa (U):
// 1) drzwiczki szafki obok nie otwierały się (margines 60 mm blokował skrzydło przy sąsiedniej szafce narożnej),
//    + reguła DRC: skrzydło musi dać się otworzyć co najmniej do 80° (PL/EN),
// 2) szafka narożna: LeMans II (lewy narożnik) + Magic Corner II (prawy narożnik), bez karuzeli 3/4.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as i18n from '../../public/js/i18n.js';
import * as drc from '../../public/js/drc.js';
import * as bom from '../../public/js/bom.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { drawerDims } from '../../public/js/drawer-systems.js';
import { doorSwingLimit, doorSwingObstacles } from '../../public/js/door-swing.js';
import { elementGroups } from './stubs/scene-stub.mjs';
import { buildKuchniaSzawlowa, KUCHNIA_SZAWLOWA_ROOM } from '../../public/js/demo-kuchnia-szawlowa.js';

const SOLID = ['panel', 'door', 'drawer', 'frame'];
const gOf = (el) => (el && el.groupId ? store.getGroup(el.groupId) : null);

function buildDemo() {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  kitchen.setKitchenRun(null);
  elementGroups.clear();
  store.setRoom({ ...KUCHNIA_SZAWLOWA_ROOM });
  return buildKuchniaSzawlowa();
}

// Bryły AABB jak w scene.js (płyty/stelaże, skrzydła, skrzynie szuflad, AGD).
function buildBoxes() {
  return (store.state.elements || []).map((el) => {
    if (['confirmat', 'through', 'eccentric', 'leg', 'hardware'].indexOf(el.type) >= 0) return null;
    const t = el.transform || {};
    let g = null;
    if (el.type === 'panel' || el.type === 'frame') {
      g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(el.width || 100, el.height || 100, el.thickness || el.depth || 18), new THREE.MeshBasicMaterial()));
    } else if (el.type === 'door') {
      g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(el.width || 600, el.height || 2000, el.thickness || 18), new THREE.MeshBasicMaterial()));
    } else if (el.type === 'drawer') {
      g = new THREE.Group();
      if (el.dimsV === 2) {
        const dv = drawerDims(el);
        const yB = -dv.frontH / 2 + 22;
        const m = new THREE.Mesh(new THREE.BoxGeometry(dv.boxOuterW, dv.sideH, dv.boxDepth), new THREE.MeshBasicMaterial());
        m.position.set(0, yB + dv.sideH / 2, -dv.boxDepth / 2);
        g.add(m);
      } else {
        g.add(new THREE.Mesh(new THREE.BoxGeometry(el.width || 400, el.height || 200, el.depth || 500), new THREE.MeshBasicMaterial()));
      }
    } else if (el.type === 'appliance') {
      g = new THREE.Group();
      try { applianceGroup(el, g); } catch (e) { g = null; }
      if (g && !g.children.length && el.appliance !== 'sink') g.add(new THREE.Mesh(new THREE.BoxGeometry(el.width || 600, el.height || 800, el.depth || 600), new THREE.MeshBasicMaterial()));
    }
    if (!g || !g.children.length) return null;
    g.position.set(t.x || 0, t.y || 0, t.z || 0);
    g.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
    g.updateMatrixWorld(true);
    const b = new THREE.Box3(); const tmp = new THREE.Box3();
    g.traverse((o) => {
      if (!o.isMesh) return;
      if (o.userData && (o.userData.isHardware || o.userData.isEdgeBand || o.userData.noCollide)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      b.union(tmp);
    });
    if (b.isEmpty()) return null;
    return { el, b };
  }).filter(Boolean);
}

function injectBoxes(boxes) {
  elementGroups.clear();
  boxes.forEach(({ el, b }) => {
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    mesh.geometry.boundingBox = new THREE.Box3().copy(b);
    mesh.matrixWorld = new THREE.Matrix4();
    mesh.updateMatrixWorld = () => {};
    g.traverse = (cb) => { cb(mesh); };
    g.updateMatrixWorld = () => {};
    elementGroups.set(el.id, g);
  });
}

// Przeszkody i limit otwarcia jak w scene.maxOpenAngleFor (margines 60 mm, sąsiednie szafki kuchenne tight).
function swingLimitFor(el, boxes, extraOpts) {
  const g = gOf(el);
  const runId = g && g.kitchenRunId ? g.kitchenRunId : null;
  const swingBoxes = boxes.filter((bx) => {
    if (!bx.el || !SOLID.indexOf(bx.el.type) >= 0) return false;
    if (bx.el.id === el.id) return false;
    if (el.groupId && bx.el.groupId === el.groupId) return false;
    if (bx.el.appliance === 'sink') return false;
    if (bx.el.isCountertop) {
      const xg = gOf(bx.el);
      if (!runId || (xg && xg.kitchenRunId === runId)) return false;
    }
    return !!bx.el.groupId;
  }).map((bx) => {
    const xg = gOf(bx.el);
    return { el: bx.el, b: bx.b, tight: !!(xg && xg.kitchenRunId) };
  });
  const obs = doorSwingObstacles(el, { room: store.room, boxes: swingBoxes });
  const t = el.transform || {};
  const swing = {
    x: t.x || 0, z: t.z || 0, width: el.width, thickness: el.thickness || 18,
    rx: t.rx || 0, ry: t.ry || 0, rz: t.rz || 0, hingeSide: el.hingeSide,
    pivotZ: -(el.thickness || 18) / 2
  };
  return doorSwingLimit(swing, obs, Object.assign({ maxAngle: 110, step: 1, hingeOut: el.thickness || 18, clearance: 60 }, extraOpts || {}));
}

test('S306: wszystkie skrzydła szafek w Kuchni szałwiowej (U) otwierają się co najmniej do 80°', () => {
  buildDemo();
  const boxes = buildBoxes();
  const doors = (store.state.elements || []).filter((e) => e.type === 'door' && (e.hingeCount || 0) > 0);
  assert.ok(doors.length >= 18, 'skrzydła szafek: ' + doors.length);
  const bad = [];
  const mins = [];
  for (const d of doors) {
    const g = gOf(d);
    const name = (g && g.name ? g.name : '') + ' / ' + (d.name || '').slice(0, 24) + ' @x=' + Math.round(d.transform.x || 0) + ',z=' + Math.round(d.transform.z || 0);
    const at80 = swingLimitFor(d, boxes, { maxAngle: 80 });
    if (at80.blocked) bad.push(name + ' — kolizja przy ' + at80.angle + '° z „' + ((at80.obstacle && at80.obstacle.label) || '?') + '”');
    const full = swingLimitFor(d, boxes);
    mins.push({ name, lim: full.blocked ? full.angle - 1 : 110 });
  }
  assert.equal(bad.length, 0, 'skrzydła zablokowane przed 80°:\n' + bad.join('\n'));
  const low = mins.filter((m) => m.lim < 80);
  assert.equal(low.length, 0, 'minimy < 80°: ' + low.map((m) => m.name + '=' + m.lim).join('; '));
  // Regresja: szafka 600 na ścianie tylnej obok prawej narożnej (wcześniej lim=0) otwiera się na 110°.
  const backDoor = doors.find((d) => Math.abs((d.transform.x || 0) - 300) < 5 && (d.transform.z || 0) < -1250);
  assert.ok(backDoor, 'szafka 600 obok prawej narożnej');
  const fullBack = swingLimitFor(backDoor, boxes);
  assert.equal(fullBack.blocked, false, 'szafka obok narożnej otwiera się w pełni (margines sąsiedniej szafki kuchennej = 2 mm)');
  // Granica reguły: przy 80° każde skrzydło ma być otwarte.
  const minLim = Math.min.apply(null, mins.map((m) => m.lim));
  assert.ok(minLim >= 80, 'najmniejszy kąt otwarcia w demo: ' + minLim + '°');
});

test('S306: margines 60 mm dotyczy mebli, ale nie sąsiadującej szafki kuchennej (tight)', () => {
  store.setState(store.emptyState()); store.setRoom({ width: 3000, height: 2500, depth: 3000 });
  const door = { x: 0, z: 0, width: 600, thickness: 18, rx: 0, ry: 0, rz: 0, hingeSide: 'left', pivotZ: -9 };
  // sąsiad tuż za krawędzią swobodną skrzydła (3 mm) — poza szerokością skrzydła
  const beside = { minX: 303, maxX: 321, minZ: 70, maxZ: 600, label: 'Szafka narożna' };
  const opts = { maxAngle: 110, step: 1, hingeOut: 18, clearance: 60 };
  const strict = doorSwingLimit(door, [beside], opts);
  assert.equal(strict.blocked, true, 'bez tight margines 60 mm blokuje sąsiada z boku (stare zachowanie)');
  assert.ok(strict.angle < 20, 'blokada od razu: ' + strict.angle);
  const tightObs = [Object.assign({ tight: true }, beside)];
  const tight = doorSwingLimit(door, tightObs, opts);
  assert.equal(tight.blocked, false, 'sąsiadująca szafka kuchenna (tight) nie blokuje skrzydła');
  // przeszkoda w strefie ruchu skrzydła (w szerokości skrzydła, z przodu) nadal blokuje
  const front = { minX: -200, maxX: 200, minZ: 100, maxZ: 300, label: 'Blat' };
  const hit = doorSwingLimit(door, [front], opts);
  assert.equal(hit.blocked, true, 'przeszkoda na drodze skrzydła blokuje');
  assert.ok(hit.angle < 80, 'kąt kolizji < 80°: ' + hit.angle);
  // przeszkoda tight na drodze skrzydła też blokuje (margines tylko mniejszy, nie zero)
  const hitTight = doorSwingLimit(door, [Object.assign({ tight: true }, front)], opts);
  assert.equal(hitTight.blocked, true, 'tight nie wyłącza kolizji');
  assert.ok(hitTight.angle < 80, 'kąt kolizji tight < 80°: ' + hitTight.angle);
});

test('S306: DRC — skrzydło, które nie otwiera się do 80°, zgłaszane jako warning (PL/EN)', () => {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  store.setRoom({ width: 2000, height: 2500, depth: 2000 });
  store.state.groups = [
    { id: 'g-door', name: 'Szafka testowa' },
    { id: 'g-obs', name: 'Przeszkoda' }
  ];
  store.state.elements = [
    { id: 'd1', type: 'door', name: 'Skrzydło', width: 500, height: 700, thickness: 18, hingeSide: 'left', hingeCount: 2, groupId: 'g-door', transform: { x: 0, y: 450, z: 0, rx: 0, ry: 0, rz: 0 } },
    { id: 'p1', type: 'panel', name: 'Dąb', width: 300, height: 700, thickness: 18, groupId: 'g-obs', transform: { x: 0, y: 450, z: 150, rx: 0, ry: 0, rz: 0 } }
  ];
  const boxOf = (w, h, t, x, y, z) => new THREE.Box3(new THREE.Vector3(x - w / 2, y - h / 2, z - t / 2), new THREE.Vector3(x + w / 2, y + h / 2, z + t / 2));
  injectBoxes([
    { el: store.state.elements[0], b: boxOf(500, 700, 18, 0, 450, 0) },
    { el: store.state.elements[1], b: boxOf(300, 700, 18, 0, 450, 150) }
  ]);
  const pl = drc.runDRC().filter((i) => /80°/.test(i.text));
  assert.equal(pl.length, 1, 'jedno ostrzeżenie o skrzydle < 80° (PL): ' + pl.map((i) => i.text).join(' | '));
  assert.ok(pl[0].text.indexOf('nie otwiera się do 80°') >= 0, 'opis PL: ' + pl[0].text);
  assert.ok(pl[0].text.indexOf('° — Przeszkoda)') >= 0, 'opis zawiera kąt i przeszkodę: ' + pl[0].text);
  i18n.setLang('en');
  const en = drc.runDRC().filter((i) => /80°/.test(i.text));
  assert.equal(en.length, 1, 'EN: ' + en.map((i) => i.text).join(' | '));
  assert.ok(en[0].text.indexOf('cannot open to 80°') >= 0, 'opis EN: ' + en[0].text);
  assert.ok(en[0].text.indexOf('° — Przeszkoda)') >= 0, 'EN zawiera kąt i przeszkodę: ' + en[0].text);
  i18n.setLang('pl');
  // bez przeszkody — brak ostrzeżenia
  store.state.elements = store.state.elements.filter((e) => e.id !== 'p1');
  injectBoxes([{ el: store.state.elements[0], b: boxOf(500, 700, 18, 0, 450, 0) }]);
  assert.equal(drc.runDRC().filter((i) => /80°/.test(i.text)).length, 0, 'wolne skrzydło — zero ostrzeżeń');
});

test('S306: szafka narożna w Kuchni szałwiowej — LeMans II + Magic Corner II, bez karuzeli 3/4', () => {
  const runs = buildDemo();
  assert.equal(runs[0].items[0].type, 'corner-128-lemans', 'lewy narożnik: LeMans II');
  assert.equal(runs[2].items.find((i) => /^corner/.test(i.type)).type, 'corner-128-magic', 'prawy narożnik: Magic Corner II');
  const kJ = () => (store.state.groups || []).filter((g) => g && g.kitchenRun);
  assert.equal(kJ().filter((g) => /^szafka-narozna-128/.test(g.kitchenKind || '')).length, 2, '2× szafka narożna 128×60');
  assert.equal(kJ().filter((g) => g.kitchenKind === 'szafka-narozna-128-lemans').length, 1, 'LeMans II w projekcie');
  assert.equal(kJ().filter((g) => g.kitchenKind === 'szafka-narozna-128-magic').length, 1, 'Magic Corner II w projekcie');
  assert.equal(kJ().filter((g) => g.kitchenKind === 'szafka-narozna-128').length, 0, 'zero karuzeli 3/4');
  assert.equal(kJ().filter((g) => g.kitchenKind === 'szafka-narozna').length, 0, 'zero narożnej 900×900');
  const els = store.state.elements || [];
  assert.equal(els.filter((e) => e.appliance === 'carousel').length, 0, 'zero elementów karuzeli 3/4');
  assert.equal(els.filter((e) => e.appliance === 'lemans2').length, 1, 'LeMans II w 3D');
  assert.equal(els.filter((e) => e.appliance === 'magic2-rear').length, 1, 'Magic Corner II — kosz tylny');
  assert.equal(els.filter((e) => e.appliance === 'magic2-front').length, 1, 'Magic Corner II — kosz przedni');
  // szerokości/róg ciągów bez zmian (blat i narożne 128×60 dalej się wpasowują)
  assert.equal(runs[1].offset, 600, 'tył odsunięty o 600 (ramię narożnej)');
  assert.equal(runs[2].alignEnd, true);
  const b = bom.computeBOM();
  assert.equal(b.hardware.lemans_128, 1, 'BOM: 1× LeMans 128×60');
  assert.equal(b.hardware.magicCorner_128, 1, 'BOM: 1× Magic Corner 128×60');
  assert.equal(b.hardware.karuzela34_128 || 0, 0, 'BOM: zero karuzeli');
  // DRC na wygenerowanej geometrii — zero błędów (w tym brak kolizji AABB narożnych)
  const boxes = buildBoxes();
  injectBoxes(boxes);
  const errors = drc.runDRC().filter((i) => i.kind === 'error');
  assert.equal(errors.length, 0, 'DRC błędy: ' + errors.map((i) => i.text).join(' | '));
});
