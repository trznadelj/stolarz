import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as decorations from '../../public/js/decorations.js';
import * as drc from '../../public/js/drc.js';
import * as i18n from '../../public/js/i18n.js';
import { elementGroups } from './stubs/scene-stub.mjs';

const OPTS = { slope: 0, slopeAngle: 40 };

function paintingEl(room, wall, along, extra) {
  const o = Object.assign({ width: 600, height: 780, depth: 42 }, extra || {});
  const pose = decorations.paintingPoseOnWall(room, wall, along, o);
  return {
    id: 'obraz-1', type: 'appliance', appliance: 'painting', name: 'Obraz',
    width: o.width, height: o.height, depth: o.depth,
    wallHung: wall, hangCenterY: pose.centerY,
    transform: { x: pose.x, y: pose.y, z: pose.z, rx: 0, ry: pose.ry, rz: 0 }
  };
}

function putPaintingInScene(el) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(el.width, el.height, el.depth), new THREE.MeshBasicMaterial());
  m.position.set(0, el.height / 2, 0);
  g.add(m);
  g.position.set(el.transform.x, el.transform.y, el.transform.z);
  g.rotation.set(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0);
  elementGroups.set(el.id, g);
}

test('S122: wallOpeningRect — okno na ścianie (pos, w, sill, h) i drzwi; roof bez prostokąta', () => {
  const room = { width: 4000, depth: 3500, height: 2600 };
  const win = decorations.wallOpeningRect(room, { type: 'window', wall: 'back', pos: 0.5, w: 1200 });
  assert.equal(win.wall, 'back');
  assert.ok(Math.abs(win.c) < 0.01);
  assert.equal(win.halfW, 600);
  assert.equal(win.y0, 1000);
  assert.equal(win.y1, 2200);
  const left = decorations.wallOpeningRect(room, { type: 'window', wall: 'left', pos: 0.5, w: 800, sill: 400, h: 1000 });
  assert.equal(left.halfW, 400);
  assert.equal(left.y0, 400);
  assert.equal(left.y1, 1400);
  const door = decorations.wallOpeningRect(room, { type: 'door', wall: 'front', pos: 0.25 });
  assert.equal(door.halfW, 450);
  assert.equal(door.y0, 0);
  assert.equal(door.y1, 2000);
  assert.equal(decorations.wallOpeningRect(room, { type: 'roof', wall: 'roof', pos: 0.5 }), null);
});

test('S122: obraz na oknie → konflikt DRC; obok okna → brak konfliktu', () => {
  const room = { width: 4000, depth: 3500, height: 2600 };
  const openings = [{ type: 'window', wall: 'back', pos: 0.5, w: 1200 }];
  const onWindow = paintingEl(room, 'back', 0);
  const c1 = decorations.wallHangOpeningConflicts(room, onWindow, openings, OPTS);
  assert.equal(c1.length, 1);
  assert.equal(c1[0].type, 'window');
  assert.ok(c1[0].overlapU > 500 && c1[0].overlapY > 700, 'pelne nachodzenie: ' + JSON.stringify(c1[0]));
  // środek 850: krawędź obrazu 550 wchodzi 50 mm w okno [-600, 600] → konflikt (bez progu 300 mm)
  const small = paintingEl(room, 'back', 850);
  const c2 = decorations.wallHangOpeningConflicts(room, small, openings, OPTS);
  assert.equal(c2.length, 1);
  assert.ok(Math.abs(c2[0].overlapU - 50) < 0.01);
  // środek 900: krawędź obrazu 600 tylko dotyka okna → 0
  const beside = paintingEl(room, 'back', 900);
  assert.equal(decorations.wallHangOpeningConflicts(room, beside, openings, OPTS).length, 0);
  // okno na innej ścianie nie przeszkadza
  assert.equal(decorations.wallHangOpeningConflicts(room, onWindow, [{ type: 'window', wall: 'left', pos: 0.5, w: 1200 }], OPTS).length, 0);
  // okno wyżej (sill 2000..h 600) — obraz 1110..1890 nie koliduje w pionie
  assert.equal(decorations.wallHangOpeningConflicts(room, onWindow, [{ type: 'window', wall: 'back', pos: 0.5, w: 1200, sill: 2000, h: 600 }], OPTS).length, 0);
  // drzwi w tej samej ścianie też łapane
  const onDoor = paintingEl(room, 'back', 0, { height: 780 });
  const c3 = decorations.wallHangOpeningConflicts(room, onDoor, [{ type: 'door', wall: 'back', pos: 0.5 }], OPTS);
  assert.equal(c3.length, 1);
  assert.equal(c3[0].type, 'door');
});

test('S122: obraz 600×780 obok okna 1200 na ścianie 3960 (pokój 4000) — wolne pole i środek 1500', () => {
  const room = { width: 4000, depth: 3500, height: 2600 };
  const openings = [{ type: 'window', wall: 'back', pos: 0.5, w: 1200 }];
  const slot = decorations.freeWallHangSlot(room, 'back', 0, { width: 600, height: 780, depth: 42, slope: 0, slopeAngle: 40 }, openings);
  assert.equal(slot.wall, 'back');
  assert.equal(slot.moved, true);
  assert.ok(Math.abs(Math.abs(slot.along) - 1000) < 0.01, 'środek 1000 od środka: ' + slot.along);
  const pose = decorations.paintingPoseOnWall(room, slot.wall, slot.along, { width: 600, height: 780, depth: 42 });
  const el = paintingEl(room, slot.wall, slot.along);
  assert.equal(decorations.wallHangOpeningConflicts(room, el, openings, OPTS).length, 0);
  assert.ok(Math.abs((pose.y + 780 / 2) - 1500) < 0.01, 'środek na 1500');
  assert.ok(Math.abs(pose.x - slot.along) < 0.01);
  // margines od okna >= 100 mm: krawędź obrazu 700 vs okno 600 → 100
  assert.ok(Math.abs((Math.abs(slot.along) - 300) - 600) >= 99.99);
  // żądanie na wolnym polu (1400) zostaje bez zmian
  const far = decorations.freeWallHangSlot(room, 'back', 1400, { width: 600, height: 780, depth: 42, slope: 0, slopeAngle: 40 }, openings);
  assert.equal(far.wall, 'back');
  assert.equal(far.along, 1400);
  assert.equal(far.moved, false);
  // margines od krawędzi ściany 100 mm
  const edge = decorations.freeWallHangSlot(room, 'back', 5000, { width: 600, height: 780, depth: 42, slope: 0, slopeAngle: 40 }, openings);
  assert.ok(Math.abs(edge.along - 1580) < 0.01, 'maxU = 2000-20-300-100 = 1580: ' + edge.along);
});

test('S122: obraz na oknie w kuchni z wyspą (5400, okno 1500 @0.76) — przesuwa się przed okno', () => {
  const room = { width: 5400, depth: 4400, height: 2600 };
  const openings = [{ type: 'window', wall: 'back', pos: 0.76, w: 1500 }];
  // okno: c = 1404, krawędzie [654, 2154]; obraz na 760 wisiałby na oknie
  const onWin = paintingEl(room, 'back', 760);
  assert.equal(decorations.wallHangOpeningConflicts(room, onWin, openings, OPTS).length, 1);
  const slot = decorations.freeWallHangSlot(room, 'back', 760, { width: 600, height: 780, depth: 42, slope: 0, slopeAngle: 40 }, openings);
  assert.equal(slot.wall, 'back');
  assert.ok(Math.abs(slot.along - 254) < 0.01, 'środek 254 (krawędź 554, 100 mm przed oknem 654): ' + slot.along);
  const el = paintingEl(room, slot.wall, slot.along);
  assert.equal(decorations.wallHangOpeningConflicts(room, el, openings, OPTS).length, 0);
  assert.ok(Math.abs((el.transform.y + 390) - 1500) < 0.01, 'środek 1500');
});

test('S122: brak miejsca na ścianie z oknem → następna (najbliższa) ściana', () => {
  const room = { width: 1600, depth: 3000, height: 2500 };
  const openings = [{ type: 'window', wall: 'back', pos: 0.5, w: 1400 }];
  const slot = decorations.freeWallHangSlot(room, 'back', 0, { width: 600, height: 780, depth: 42, slope: 0, slopeAngle: 40 }, openings);
  assert.notEqual(slot.wall, 'back', 'back zajęta przez okno');
  assert.ok(slot.wall === 'left' || slot.wall === 'right', 'najbliższa boczna ściana: ' + slot.wall);
  const el = paintingEl(room, slot.wall, slot.along);
  assert.equal(decorations.wallHangOpeningConflicts(room, el, openings, OPTS).length, 0);
  assert.ok(Math.abs((el.transform.y + 390) - 1500) < 0.01);
});

test('S122: skos dachu — obraz wchodzący nad linię ściany to konflikt, wybór miejsca mieści się pod skosem', () => {
  const room = { width: 4000, depth: 3500, height: 2600 };
  const opts = { slope: 900, slopeAngle: 40 };
  const roomOpenings = [{ type: 'roof', wall: 'roof', pos: 0.3 }];
  const high = paintingEl(room, 'back', 1550);
  const cf = decorations.wallHangOpeningConflicts(room, high, roomOpenings, opts);
  assert.ok(cf.some((c) => c.type === 'slope'), 'skos wykryty: ' + JSON.stringify(cf));
  const low = paintingEl(room, 'back', 0);
  assert.equal(decorations.wallHangOpeningConflicts(room, low, roomOpenings, opts).length, 0, 'środek pod skosem OK');
  const slot = decorations.freeWallHangSlot(room, 'back', 1550, { width: 600, height: 780, depth: 42, slope: 900, slopeAngle: 40 }, roomOpenings);
  const chosen = paintingEl(room, slot.wall, slot.along);
  assert.equal(decorations.wallHangOpeningConflicts(room, chosen, roomOpenings, opts).length, 0, 'wybrane miejsce pod skosem: ' + slot.wall + ' @ ' + slot.along);
  // prawa ściana (wysokość 1700) za niska dla obrazu o środku 1500 (góra 1890) → wolna lewa/tył
  const rightSlot = decorations.freeWallHangSlot(room, 'right', 0, { width: 600, height: 780, depth: 42, slope: 900, slopeAngle: 40 }, roomOpenings);
  const rp = decorations.paintingPoseOnWall(room, rightSlot.wall, rightSlot.along, { width: 600, height: 780, depth: 42 });
  assert.equal(decorations.wallHangOpeningConflicts(room, Object.assign({ wallHung: rightSlot.wall, width: 600, height: 780, depth: 42, hangCenterY: 1500, transform: { x: rp.x, y: rp.y, z: rp.z } }, {}), roomOpenings, opts).length, 0);
});

test('S122: DRC runDRC — wiszący obraz na oknie zgłoszony jako error wallOnOpening, obok okna bez zgłoszenia', () => {
  store.setState(store.emptyState('S122'));
  store.setRoom({ width: 4000, height: 2600, depth: 3500 });
  store.setSlope(0);
  store.setSlopeAngle(40);
  store.setOpenings([{ type: 'window', wall: 'back', pos: 0.5, w: 1200 }]);
  const room = store.room;
  const el = paintingEl(room, 'back', 0);
  store.state.elements.push(el);
  putPaintingInScene(el);
  i18n.setLang('pl');
  let issues = drc.runDRC();
  let mine = issues.filter((i) => i.elId === el.id);
  assert.equal(mine.length, 1, 'jeden blad DRC: ' + JSON.stringify(issues));
  assert.equal(mine[0].kind, 'error');
  assert.ok(mine[0].text.indexOf(i18n.t('drc.wallOnOpening')) >= 0, mine[0].text);
  assert.ok(mine[0].text.indexOf(i18n.t('room.window')) >= 0, mine[0].text);
  // przesunięty obok okna: 0 zgłoszeń
  el.transform.x = 1000;
  putPaintingInScene(el);
  issues = drc.runDRC();
  assert.equal(issues.filter((i) => i.elId === el.id).length, 0, JSON.stringify(issues.filter((i) => i.elId === el.id)));
  // to samo w EN: komunikat z i18n
  el.transform.x = 0;
  putPaintingInScene(el);
  i18n.setLang('en');
  mine = drc.runDRC().filter((i) => i.elId === el.id);
  assert.equal(mine.length, 1);
  assert.ok(mine[0].text.indexOf(i18n.t('drc.wallOnOpening')) >= 0, mine[0].text);
  i18n.setLang('pl');
  elementGroups.delete(el.id);
});

test('S122: i18n — komunikaty wallOnOpening / wallOnSlope w PL i EN', () => {
  i18n.setLang('pl');
  const pl = i18n.t('drc.wallOnOpening');
  const plS = i18n.t('drc.wallOnSlope');
  i18n.setLang('en');
  const en = i18n.t('drc.wallOnOpening');
  const enS = i18n.t('drc.wallOnSlope');
  assert.ok(pl && pl !== 'drc.wallOnOpening' && en && en !== 'drc.wallOnOpening');
  assert.notEqual(pl, en);
  assert.ok(plS && plS !== 'drc.wallOnSlope' && enS && enS !== 'drc.wallOnSlope');
  assert.notEqual(plS, enS);
  i18n.setLang('pl');
});
