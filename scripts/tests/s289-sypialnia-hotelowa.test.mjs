// S289: Sypialnia hotelowa — sejf w szafie, biurko z krzesłem i TV, mebel wejściowy.
// Uwagi z przycisku Uwaga (25.12 wieczorem):
// 20261225-160057-d5bd (sejf w szafie), 20261225-160115-4ac1 (biurko + telewizor),
// 20261225-160153-0ac5 (wieszak/haczyki, siedzisko, miejsce na buty przy wejściu).
import test from 'node:test';
import assert from 'node:assert/strict';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as THREE from 'three';
import * as cm from '../../public/js/cabinet-model.js';
import * as templates from '../../public/js/templates.js';
import * as decorations from '../../public/js/decorations.js';
import * as i18n from '../../public/js/i18n.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { ROOM_PRESETS, ROOM_FURNISH, ROOM_OPENINGS } from '../../public/js/rooms-data.js';

resetStore(store);
const ROOM = 'Sypialnia hotelowa';
const list = ROOM_FURNISH[ROOM];
const room = ROOM_PRESETS.find((p) => p.name === ROOM);
const rad = (ry) => ((ry || 0) * Math.PI) / 180;
const byDec = (id) => list.filter((f) => f && f.dec === id);

function overlap3(a, b, min) {
  const ox = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
  const oy = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
  const oz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
  return ox > min && oy > min && oz > min;
}
function inside(b) {
  return b.min.x >= -room.w / 2 - 25 && b.max.x <= room.w / 2 + 25 && b.min.z >= -room.d / 2 - 25 && b.max.z <= room.d / 2 + 25;
}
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

function allSolids() {
  const out = [];
  list.forEach((f, idx) => {
    if (f.dec || f.kitchenRun) return;
    furnitureBoxes(f).forEach(({ el, b }) => out.push({ f, idx, el, b }));
  });
  return out;
}

test('S289 Sypialnia hotelowa (20261225-160057-d5bd): sejf w otwartym pionie szafy, bez kolizji', () => {
  const dec = decorations.decorationById('sejf');
  assert.ok(dec, 'dekoracja sejf w katalogu');
  assert.equal(dec.proc, 'safe', 'sejf proceduralny');
  assert.ok(dec.width >= 300 && dec.depth >= 250 && dec.height >= 250, 'gabaryty sejfu');
  assert.equal(i18n.tIn('dec.sejf', 'pl'), 'Sejf', 'etykieta PL');
  assert.equal(i18n.tIn('dec.sejf', 'en'), 'Safe', 'etykieta EN');

  const sf = byDec('sejf')[0];
  assert.ok(sf, 'sejf w Sypialni hotelowej');
  const sb = decBox(sf);
  assert.ok(sb && !sb.isEmpty(), 'geometria sejfu (korpus, drzwiczki, klawiatura, pokrętło)');
  assert.ok(inside(sb), 'sejf w granicach pokoju');

  const ward = list.find((f) => f.cabinet && f.cabinet.type === 'przesuwna');
  assert.ok(ward, 'szafa przesuwna');
  const wb = furnitureBoxes(ward);
  assert.ok(wb.length > 5, 'geometria szafy');
  // sejf nie przenika płyt, półek ani szuflad szafy (DRC: przenikanie > 20 mm w każdej osi)
  const hits = wb.filter(({ b }) => overlap3(sb, b, 20)).map(({ el }) => el.name || el.type);
  assert.deepEqual(hits, [], 'sejf koliduje z szafą: ' + hits.join(', '));

  // sejf stoi na półce nad szufladami (nie wisi w powietrzu)
  const shelf = wb.find(({ el, b }) => el.type === 'panel' && /Półka|Shelf/i.test(el.name || '') && Math.abs(b.max.y - sb.min.y) <= 2 && sb.min.x >= b.min.x - 1 && sb.max.x <= b.max.x + 1 && sb.min.z >= b.min.z - 1 && sb.max.z <= b.max.z + 1);
  assert.ok(shelf, 'sejf stoi na półce szafy (półka pod sejfem)');

  // sejf jest w pierwszym (otwartym) pionie szafy — między lewym bokiem a przegrodą
  const verts = wb.filter(({ el }) => el.type === 'panel' && /Bok lewy|Przegroda/i.test(el.name || '')).sort((a, b) => a.b.min.x - b.b.min.x);
  assert.ok(verts.length >= 2, 'boki/przegrody szafy');
  assert.ok(sb.min.x > verts[0].b.min.x && sb.max.x < verts[1].b.max.x, 'sejf w pionie 1 (otwarte skrzydło)');
  assert.ok(sb.max.y < 2300, 'sejf pod drążkiem na ubrania');
});

test('S289 Sypialnia hotelowa (20261225-160115-4ac1): biurko z krzesłem i telewizor na ścianie', () => {
  const desk = list.find((f) => f.kind === 'biurko');
  const chair = list.find((f) => f.kind === 'krzeslo');
  const tv = byDec('telewizor')[0];
  assert.ok(desk, 'biurko w pokoju');
  assert.ok(desk.overrides && desk.overrides.width >= 1200 && desk.overrides.depth >= 550, 'biurko 1400x600 pod ścianą');
  assert.ok(chair, 'krzesło przy biurku');
  assert.ok(tv, 'telewizor na ścianie');
  assert.equal(tv.ry, 180, 'TV ekranem do pokoju (ściana frontowa)');
  assert.ok(tv.y >= 900, 'TV zawieszony na ścianie (nie na podłodze): y=' + tv.y);

  const db = furnitureBoxes(desk);
  const cb = furnitureBoxes(chair);
  assert.ok(db.length, 'geometria biurka');
  // S599: krzesło to dekoracja ruchoma (appliance chair) — bez płyt mebla
  assert.equal(cb.length, 0, 'krzesło bez płyt (dekoracja)');
  db.concat(cb).forEach(({ el, b }) => assert.ok(inside(b), 'biurko/krzesło w pokoju: ' + (el.name || el.type)));

  // krzesło nie wchodzi w płyty biurka
  const chairHits = [];
  cb.forEach(({ el: ce, b: cbox }) => db.forEach(({ el: de, b: dbox }) => {
    if (overlap3(cbox, dbox, 1)) chairHits.push((ce.name || ce.type) + ' × ' + (de.name || de.type));
  }));
  assert.deepEqual(chairHits, [], 'krzesło nie przenika biurka: ' + chairHits.slice(0, 3).join(' | '));

  // telewizor wisi nad blatem (nie koliduje z biurkiem), w granicach pokoju
  const tvb = decBox(tv);
  assert.ok(tvb && !tvb.isEmpty(), 'geometria TV');
  assert.ok(inside(tvb), 'TV w pokoju');
  assert.ok(tvb.min.y >= 900, 'TV nad blatem: min y=' + Math.round(tvb.min.y));
  const tvsolid = db.concat(cb).filter(({ b }) => overlap3(tvb, b, 20));
  assert.deepEqual(tvsolid.map(({ el }) => el.name || el.type), [], 'TV nie koliduje z biurkiem/krzesłem');

  // nowe meble nie stoją w strefie otwierania drzwi (front, pos 0.25, szer. 900)
  const door = ROOM_OPENINGS[ROOM].find((o) => o.type === 'door');
  const dx = (door.pos - 0.5) * room.w;
  const swing = new THREE.Box3(new THREE.Vector3(dx - 450, 0, room.d / 2 - 900), new THREE.Vector3(dx + 450, 2400, room.d / 2));
  db.concat(cb).forEach(({ el, b }) => assert.equal(overlap3(b, swing, 1), false, (el.name || el.type) + ' w strefie drzwi'));

  // biurko/telewizor nie nachodzą na łóżko ani szafę
  const bed = list.find((f) => f.kind === 'lozko-pojemnik');
  const bedb = furnitureBoxes(bed);
  db.forEach(({ b }) => bedb.forEach(({ b: bb }) => assert.equal(overlap3(b, bb, 1), false, 'biurko koliduje z łóżkiem')));
});

test('S289 Sypialnia hotelowa (20261225-160153-0ac5): mebel wejściowy — haczyki, siedzisko, szafka na buty', () => {
  const hall = list.find((f) => f.kind === 'szafka-przedpokoj');
  assert.ok(hall, 'mebel wejściowy (szafka-przedpokoj)');
  assert.equal(hall.overrides.hookRail, true, 'rząd haczyków zamiast drążka (hookRail)');
  assert.equal(hall.overrides.doors, 2, 'drzwiczki szafki na buty');

  const tp = templates.getTemplate('szafka-przedpokoj');
  const params = Object.assign({}, tp.defaults, hall.overrides, { materialId: hall.material });
  const els = templates.generateFor('szafka-przedpokoj', params);
  const hooks = els.filter((e) => e.type === 'appliance' && e.appliance === 'hookrail');
  assert.equal(hooks.length, 1, 'panel z haczykami (hookrail)');
  assert.ok(hooks[0].noCollide, 'haczyki nie wchodzą do kolizji');
  const seat = els.filter((e) => e.type === 'panel' && /Siedzisko|Seat/i.test(e.name || ''));
  const cushion = els.filter((e) => e.type === 'panel' && /Poduszka|Cushion/i.test(e.name || ''));
  assert.ok(seat.length >= 1 && cushion.length >= 1, 'siedzisko z poduszką');
  const doors = els.filter((e) => e.type === 'door');
  assert.ok(doors.length >= 4, 'szafka na buty (2 drzwi) + górna szafka (2 drzwi)');
  const lowDoors = doors.filter((d) => d.transform.y < 500);
  assert.ok(lowDoors.length >= 2, 'drzwiczki szafki na buty u dołu');

  const hb = furnitureBoxes(hall);
  assert.ok(hb.length, 'geometria mebla wejściowego');
  hb.forEach(({ el, b }) => assert.ok(inside(b), 'mebel wejściowy w pokoju: ' + (el.name || el.type)));

  // S314: po zamianie miejsc z komodą (uwaga 20261225-203214-a962) mebel wejściowy stoi na lewej ścianie,
  // na dawnym miejscu komody (przed szafą przesuwną, z dala od otworu drzwi)
  assert.ok(hall.ry === -90 && hall.x < -1700, 'mebel wejściowy na lewej ścianie: x=' + hall.x + ', ry=' + hall.ry);
  const hallMinX = Math.min(...hb.map(({ b }) => b.min.x));
  assert.ok(hall.z === 1370, 'S374: mebel wejściowy na całą szerokość wnęki (z=1370): z=' + hall.z);
  assert.ok(hallMinX + room.w / 2 >= 0 && hallMinX + room.w / 2 <= 30, 'mebel wejściowy przy ścianie lewej (odstęp ' + Math.round(hallMinX + room.w / 2) + ' mm)');
  const hallMaxX = Math.max(...hb.map(({ b }) => b.max.x));
  const door = ROOM_OPENINGS[ROOM].find((o) => o.type === 'door');
  const doorL = (door.pos - 0.5) * room.w - 450; // lewa krawędź otworu drzwi (900 mm)
  assert.ok(hallMaxX < doorL - 60, 'mebel wejściowy poza otworem i ościeżnicą drzwi: max x=' + Math.round(hallMaxX) + ' < ' + Math.round(doorL - 60));
  // nie zasłania okna na prawej ścianie (okno z -900..900)
  const win = ROOM_OPENINGS[ROOM].find((o) => o.type === 'window');
  const winCenter = (win.pos - 0.5) * room.d;
  const winHalf = (win.w || 1200) / 2;
  hb.forEach(({ b }) => assert.ok(b.max.x < room.w / 2 - 1500, 'mebel wejściowy po lewej stronie, z dala od okna na prawej ścianie'));

  // nie koliduje z zasłonami ani z pozostałymi meblami (DRC: przenikanie > 20 mm)
  const curtains = byDec('zaslony')[0];
  const curb = decBox(curtains);
  assert.ok(curb, 'zasłony');
  hb.forEach(({ el, b }) => assert.equal(overlap3(b, curb, 20), false, 'mebel wejściowy koliduje z zasłonami: ' + (el.name || el.type)));

  const others = allSolids().filter((x) => x.f !== hall);
  const hits = [];
  hb.forEach(({ el, b }) => others.forEach(({ el: oe, b: ob }) => {
    if (overlap3(b, ob, 1)) hits.push((el.name || el.type) + ' × ' + (oe.name || oe.type));
  }));
  assert.deepEqual([...new Set(hits)].slice(0, 5), [], 'mebel wejściowy koliduje z meblami: ' + hits.slice(0, 5).join(' | '));
});

test('S289 Sypialnia hotelowa: brak kolizji mebli (płyty/skrzydła/szuflady) i dekoracji z nowych uwag', () => {
  const solids = allSolids();
  const bad = [];
  for (let i = 0; i < solids.length; i++) {
    for (let j = i + 1; j < solids.length; j++) {
      const a = solids[i], b = solids[j];
      if (a.f === b.f) continue; // ten sam mebel: płyty stykają się świadomie
      if (overlap3(a.b, b.b, 1)) bad.push((a.el.name || a.el.type) + ' × ' + (b.el.name || b.el.type));
    }
  }
  assert.deepEqual([...new Set(bad)].slice(0, 8), [], 'kolizje AABB mebli: ' + bad.slice(0, 8).join(' | '));

  // dekoracje z uwag (sejf, TV, zasłony, monstera) nie przenikają mebli (> 20 mm)
  const checkDec = ['sejf', 'telewizor', 'zaslony', 'monstera-srednia'];
  const hits = [];
  checkDec.forEach((id) => byDec(id).forEach((f) => {
    const b = decBox(f);
    if (!b) return;
    solids.forEach(({ el, b: sb }) => {
      if (overlap3(b, sb, 20)) hits.push(id + ' × ' + (el.name || el.type));
    });
  }));
  assert.deepEqual([...new Set(hits)].slice(0, 8), [], 'kolizje dekoracji z meblami: ' + hits.slice(0, 8).join(' | '));
});
