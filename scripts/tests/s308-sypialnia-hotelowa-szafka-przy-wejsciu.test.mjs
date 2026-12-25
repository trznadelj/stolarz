// S308/S314: uwagi 20261225-191745-3c6a i 20261225-203214-a962 (Sypialnia hotelowa).
// Mebel wejściowy (szafka-przedpokoj z haczykami, siedziskiem i szafką na buty, S289) był w S308 przestawiony
// przy drzwi, po prawej stronie otworu (x -1600..-700). W S314 użytkownik poprosił, aby zamienić go miejscami
// z komodą — teraz stoi na lewej ścianie, na dawnym miejscu komody (x -2050, z 1400), przed szafą przesuwną,
// a komoda stoi przy drzwiach na ścianie frontowej.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as THREE from 'three';
import * as cm from '../../public/js/cabinet-model.js';
import * as templates from '../../public/js/templates.js';
import * as decorations from '../../public/js/decorations.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { ROOM_PRESETS, ROOM_FURNISH, ROOM_OPENINGS } from '../../public/js/rooms-data.js';

resetStore(store);
const ROOM = 'Sypialnia hotelowa';
const room = ROOM_PRESETS.find((p) => p.name === ROOM);
const list = ROOM_FURNISH[ROOM];
const rad = (ry) => ((ry || 0) * Math.PI) / 180;

function localMatrix(e) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(e.transform.x || 0, e.transform.y || 0, e.transform.z || 0),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(e.transform.rx || 0, e.transform.ry || 0, e.transform.rz || 0, 'XYZ')),
    new THREE.Vector3(1, 1, 1)
  );
}
function placementMatrix(f) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(f.x || 0, f.y || 0, f.z || 0),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -rad(f.ry)),
    new THREE.Vector3(1, 1, 1)
  );
}
function elSolidBox(e) {
  let w, h, d;
  if (e.type === 'panel' || e.type === 'frame') { w = e.width; h = e.height; d = e.thickness || e.depth || 18; }
  else if (e.type === 'door') { w = e.width; h = e.height; d = e.thickness || 18; }
  else if (e.type === 'drawer') { w = e.width; h = e.height; d = e.depth || 500; }
  else return null;
  const b = new THREE.Box3(new THREE.Vector3(-w / 2, -h / 2, -d / 2), new THREE.Vector3(w / 2, h / 2, d / 2));
  b.applyMatrix4(localMatrix(e));
  return b;
}
function furnitureBoxes(f) {
  let els;
  if (f.cabinet) {
    const cfg = cm.normalizeCabinetConfig(f.cabinet);
    cm.fitCabinetSections(cfg);
    els = templates.generateFor('mebel-generyczny', cfg);
  } else {
    const tp = templates.getTemplate(f.kind);
    const params = Object.assign({}, tp.defaults, f.overrides || {});
    if (f.material) params.materialId = f.material;
    els = templates.generateFor(f.kind, params);
  }
  const gm = placementMatrix(f);
  return els.map((e) => { const b = elSolidBox(e); if (!b) return null; b.applyMatrix4(gm); return { el: e, b }; }).filter(Boolean);
}
function unionBox(f) {
  const bb = new THREE.Box3();
  furnitureBoxes(f).forEach(({ b }) => bb.union(b));
  return bb;
}
function decBox(f) {
  const dec = decorations.decorationById(f.dec);
  if (!dec) return null;
  if (dec.proc) {
    const el = {
      id: 'd', type: 'appliance', appliance: dec.proc,
      width: f.w || dec.width || 600, height: f.h || dec.height || 200, depth: f.d || dec.depth || 500,
      transform: { x: f.x, y: f.y || 0, z: f.z, rx: 0, ry: rad(f.ry), rz: 0 }
    };
    if (f.color) el.color = f.color;
    const g = new THREE.Group();
    try { applianceGroup(el, g); } catch (e) { return null; }
    if (!g.children.length) return null;
    g.position.set(f.x || 0, f.y || 0, f.z || 0);
    g.rotation.set(0, rad(f.ry), 0);
    g.updateMatrixWorld(true);
    const b = new THREE.Box3();
    const tmp = new THREE.Box3();
    g.traverse((o) => {
      if (!o.isMesh) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      b.union(tmp);
    });
    return b.isEmpty() ? null : b;
  }
  const w = f.w || dec.width || 200, h = f.h || dec.height || 200, d = f.d || dec.depth || 200;
  const b = new THREE.Box3(new THREE.Vector3(-w / 2, 0, -d / 2), new THREE.Vector3(w / 2, h, d / 2));
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(f.x, f.y || 0, f.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rad(f.ry)),
    new THREE.Vector3(1, 1, 1)
  );
  b.applyMatrix4(m);
  return b;
}
function overlap3(a, b, min) {
  const ox = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
  const oy = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
  const oz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
  return ox > min && oy > min && oz > min;
}
const overlap2 = (b, span, min) => {
  const ox = Math.min(b.max.x, span.maxX) - Math.max(b.min.x, span.minX);
  const oz = Math.min(b.max.z, span.maxZ) - Math.max(b.min.z, span.minZ);
  return ox > min && oz > min;
};

const hall = list.find((f) => f.kind === 'szafka-przedpokoj');
const ward = list.find((f) => f.cabinet && f.cabinet.type === 'przesuwna');
const door = ROOM_OPENINGS[ROOM].find((o) => o.type === 'door');
const doorW = 900;
const doorX = (door.pos - 0.5) * room.w;
const doorL = doorX - doorW / 2, doorR = doorX + doorW / 2;
const hinge = { x: doorL, z: room.d / 2 - 17 };
const frameW = 60;

test('S314 Sypialnia hotelowa (20261225-203214-a962): mebel wejściowy po zamianie stoi na lewej ścianie (dawne miejsce komody)', () => {
  assert.ok(hall, 'mebel wejściowy w Sypialni hotelowej');
  assert.ok(door && door.wall === 'front', 'drzwi wejściowe na ścianie frontowej');
  const hb = unionBox(hall);
  // lewa ściana: tyłem do ściany, frontem do pokoju (+x)
  assert.equal(hall.ry, -90, 'frontem do pokoju (ry -90), tyłem do lewej ściany');
  assert.ok(hall.x < -1700, 'na lewej ścianie: x=' + hall.x);
  assert.ok(hall.z === 1400, 'na dawnym miejscu komody (z=1400): z=' + hall.z);
  const wallGap = hb.min.x + room.w / 2;
  assert.ok(wallGap >= 0 && wallGap <= 30, 'mebel wejściowy przy ścianie lewej (odstęp ' + Math.round(wallGap) + ' mm)');
  // z dala od otworu drzwi — po drugiej stronie pokoju
  assert.ok(hb.max.x < doorL - frameW - 100, 'mebel wejściowy poza strefą drzwi (max x ' + Math.round(hb.max.x) + ' < ' + Math.round(doorL - frameW - 100) + ')');
  // nie wchodzi w szafę przesuwną (koniec szafy na z≈650)
  assert.ok(ward, 'szafa przesuwna');
  const wb = unionBox(ward);
  assert.ok(hb.min.z - wb.max.z >= 100, 'mebel wejściowy nie koliduje z szafą: ' + Math.round(hb.min.z - wb.max.z) + ' mm luzu');
  // nie zasłania okna na prawej ścianie (okno z -900..900)
  const win = ROOM_OPENINGS[ROOM].find((o) => o.type === 'window');
  const winCenter = (win.pos - 0.5) * room.d;
  const winHalf = (win.w || 1200) / 2;
  assert.ok(hb.min.z >= winCenter + winHalf, 'mebel wejściowy poza oknem (z ' + Math.round(hb.min.z) + ' > ' + Math.round(winCenter + winHalf) + ')');
});

test('S314 Sypialnia hotelowa: mebel wejściowy nie blokuje drzwi w DRC/AABB i nie koliduje z meblami ani dekoracjami', () => {
  const hb = unionBox(hall);
  // 1) DRC 5b: bryła stała w pasie przy ścianie (DRC liczy bryły max 600 mm od ściany)
  assert.ok(hb.min.x + room.w / 2 <= 600, 'mebel wejściowy w pasie przy lewej ścianie (DRC sprawdza 0..600 mm)');
  assert.equal(overlap2(hb, { minX: doorL, maxX: doorR, minZ: room.d / 2 - 1000, maxZ: room.d / 2 }, 10), false, 'mebel wejściowy w otworze drzwi (DRC 5b)');
  // 2) AABB meble-meble (przenikanie > 1 mm)
  const others = list.filter((f) => f !== hall && !f.dec && !f.kitchenRun);
  const hits = [];
  others.forEach((f) => {
    const els = furnitureBoxes(f);
    els.forEach(({ el, b }) => {
      if (el.type === 'appliance') return;
      if (overlap3(hb, b, 1)) hits.push((f.kind || (f.cabinet && f.cabinet.type) || '?') + ': ' + (el.name || el.type));
    });
  });
  assert.deepEqual([...new Set(hits)].slice(0, 5), [], 'mebel wejściowy koliduje z meblami: ' + hits.slice(0, 5).join(' | '));
  // 3) dekoracje (DRC decorFurnitureClashes: przenikanie > 20 mm)
  const decHits = [];
  list.filter((f) => f.dec).forEach((f) => {
    const b = decBox(f);
    if (!b) return;
    if (overlap3(hb, b, 20)) decHits.push(f.dec);
  });
  assert.deepEqual(decHits, [], 'mebel wejściowy koliduje z dekoracjami: ' + decHits.join(', '));
  // 4) w granicach pokoju
  assert.ok(hb.min.x >= -room.w / 2 && hb.max.x <= room.w / 2 && hb.min.z >= -room.d / 2 && hb.max.z <= room.d / 2, 'mebel wejściowy w granicach pokoju');
});

test('S308 Sypialnia hotelowa: przełącznik przy drzwiach nie jest zasłonięty szafką', () => {
  const sw = list.find((f) => f.dec === 'przelacznik');
  assert.ok(sw, 'przełącznik w pokoju');
  const sb = decBox(sw);
  assert.ok(sb && !sb.isEmpty(), 'geometria przełącznika');
  const hb = unionBox(hall);
  assert.equal(overlap3(hb, sb, 1), false, 'przełącznik poza bryłą szafki');
  assert.equal(overlap3(hb, sb, 60), false, 'przełącznik z zapasem 60 mm od szafki');
  // nadal przy drzwiach — po lewej stronie ościeżnicy, na ścianie frontowej
  assert.ok(sw.z > room.d / 2 - 60, 'przełącznik na ścianie frontowej');
  assert.ok(sb.max.x <= doorL - frameW - 20, 'przełącznik po lewej stronie ościeżnicy (max x ' + Math.round(sb.max.x) + ')');
  assert.ok(doorL - frameW - sb.max.x <= 250, 'przełącznik tuż przy drzwiach (jest ' + Math.round(doorL - frameW - sb.max.x) + ' mm od ościeżnicy)');
  assert.ok(sw.y >= 900 && sw.y <= 1200, 'przełącznik na wysokości ręki: y=' + sw.y);
  // nie zasłania go też żaden inny mebel
  const blockers = list.filter((f) => !f.dec && !f.kitchenRun && f !== hall).filter((f) => overlap3(unionBox(f), sb, 1)).map((f) => f.kind);
  assert.deepEqual(blockers, [], 'przełącznik zasłonięty przez: ' + blockers.join(', '));
});
