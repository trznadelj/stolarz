// S182: drzwi/szuflady zatrzymuja sie na kolizji ze sciana i meblem, dekoracja "Miska dla kota",
// szafka pod okap w kreatorze kuchni (typ hood) — 700 mm jak szafki wiszace, hoodFull ignorowane.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as bom from '../../public/js/bom.js';
import * as decorations from '../../public/js/decorations.js';
import * as i18n from '../../public/js/i18n.js';
import * as drc from '../../public/js/drc.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { doorSwingLimit, doorSwingObstacles, doorMaxOpenAngle, drawerSlideLimit } from '../../public/js/door-swing.js';
import { resetStore, resetStorage } from './helpers.mjs';

function setupRoom(over) {
  resetStore(store); resetStorage();
  i18n.setLang('pl');
  store.setRoom(Object.assign({ width: 1600, height: 2500, depth: 2000 }, over || {}));
  store.setOpenings([]);
}

// Drzwi skierowane frontem w lewa sciane (ry = -90 deg): skrzydlo otwiera sie w strone -X.
function doorFacingLeftWall(x, over) {
  return Object.assign({
    id: 'd1', type: 'door', doorType: 'swing', name: 'Front', width: 500, height: 700, thickness: 18,
    hingeSide: 'left', hingeCount: 2,
    transform: { x, y: 1000, z: 0, rx: 0, ry: -Math.PI / 2, rz: 0 }
  }, over || {});
}

test('S182: doorSwingLimit / doorMaxOpenAngle - skrzydlo przy scianie zatrzymuje sie przed kontaktem', () => {
  setupRoom({ width: 1600, height: 2500, depth: 2000 }); // lewe lico sciany x = -800
  const room = store.room;
  const doorNear = doorFacingLeftWall(-700); // 90 mm od sciany
  const limNear = doorMaxOpenAngle(doorNear, { room }, { maxAngle: 90, step: 1 });
  assert.equal(limNear.blocked, true, 'sciana blisko blokuje');
  assert.ok(limNear.angle > 0 && limNear.angle < 45, 'maxOpen < 45 dla sciany 90 mm: ' + limNear.angle);
  const obs = doorSwingObstacles(doorNear, { room });
  const atLim = doorSwingLimit({ x: doorNear.transform.x, z: doorNear.transform.z, width: 500, thickness: 18, ry: doorNear.transform.ry, hingeSide: 'left' }, obs, { maxAngle: limNear.angle, step: 1 });
  assert.equal(atLim.blocked, false, 'do maxOpen nie ma przenikania (kat ' + limNear.angle + ')');
  const pastLim = doorSwingLimit({ x: doorNear.transform.x, z: doorNear.transform.z, width: 500, thickness: 18, ry: doorNear.transform.ry, hingeSide: 'left' }, obs, { maxAngle: limNear.angle + 1, step: 1 });
  assert.equal(pastLim.blocked, true, 'o 1 stopien dalej jest kontakt');

  const doorMid = doorFacingLeftWall(-400); // 390 mm od sciany
  const limMid = doorMaxOpenAngle(doorMid, { room }, { maxAngle: 90, step: 1 });
  assert.equal(limMid.blocked, true);
  assert.ok(limMid.angle > 30 && limMid.angle < 90, 'maxOpen posredni: ' + limMid.angle);
  assert.ok(limMid.angle > limNear.angle, 'dalej od sciany = wiekszy kat');

  // pelne 90 stopni, gdy miejsca dość (drzwi w srodku pokoju, frontem do +Z)
  const doorFree = doorFacingLeftWall(0, { transform: { x: 0, y: 1000, z: 0, rx: 0, ry: 0, rz: 0 } });
  const limFree = doorMaxOpenAngle(doorFree, { room }, { maxAngle: 90, step: 1 });
  assert.equal(limFree.blocked, false);
  assert.equal(limFree.angle, 90, 'wolna przestrzen = 90 stopni');

  // 90 stopni w strone sciany jest kolizja (numer kontrolny)
  const hit90 = doorSwingLimit({ x: doorNear.transform.x, z: doorNear.transform.z, width: 500, thickness: 18, ry: doorNear.transform.ry, hingeSide: 'left' }, obs, { maxAngle: 90, step: 1 });
  assert.equal(hit90.blocked, true);
  assert.ok(hit90.angle < 90);
});

test('S182: maxOpen z uwzglednieniem Y - dekoracja niska nie blokuje gornego skrzydla, a inny mebel w zasiegu tak', () => {
  setupRoom({ width: 4000, height: 2500, depth: 4000 });
  const door = doorFacingLeftWall(0, { transform: { x: 0, y: 1800, z: 0, rx: 0, ry: 0, rz: 0 } }); // szafka wiszaca, front +Z
  // przeszkoda (inny mebel) 150 mm przed skrzydlem na tej samej wysokosci
  const boxHigh = { el: { id: 'x', groupId: 'g2', name: 'Szafka' }, b: new THREE.Box3(new THREE.Vector3(-400, 1500, 150), new THREE.Vector3(400, 2000, 500)) };
  const limHit = doorMaxOpenAngle(door, { room: store.room, boxes: [boxHigh] }, { maxAngle: 90, step: 1 });
  assert.equal(limHit.blocked, true, 'inny mebel w zasiegu blokuje');
  // ta sama bryla nisko (dywan/stolik) - skrzydlo na 1800 mm nie koliduje
  const boxLow = { el: { id: 'y', groupId: 'g3', name: 'Stolik' }, b: new THREE.Box3(new THREE.Vector3(-400, 0, 150), new THREE.Vector3(400, 400, 500)) };
  const limOk = doorMaxOpenAngle(door, { room: store.room, boxes: [boxLow] }, { maxAngle: 90, step: 1 });
  assert.equal(limOk.blocked, false, 'niski mebel nie blokuje gornego skrzydla');
  assert.equal(limOk.angle, 90);
});

test('S182: animacja drzwi (updateAnimations) zatrzymuje skrzydlo na maxOpen, a szuflada ogranicza wysuw', async () => {
  setupRoom({ width: 1600, height: 2500, depth: 2000 });
  const door = doorFacingLeftWall(-700);
  store.state.elements = [door];
  const sc = await import('../../public/js/scene.js');
  sc.clearSwingLimitCache();
  const pivot = { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } };
  sc.doorPivots.set(door.id, pivot);
  door.open = 1;
  for (let i = 0; i < 400; i++) sc.updateAnimations();
  const ang = Math.abs(pivot.rotation.y) * 180 / Math.PI;
  const lim = sc.maxOpenAngleFor(door);
  assert.ok(lim > 0 && lim < 45, 'limit z geometrii: ' + lim);
  assert.ok(Math.abs(ang - lim) < 0.5, 'animacja zatrzymala sie na limicie: ' + ang + ' vs ' + lim);
  assert.ok(ang < 90, 'skrzydlo nie otwiera sie do 90 przy scianie');
  sc.doorPivots.delete(door.id);

  // czysta geometria szuflady: wysuw zatrzymuje sie przed przeszkoda
  const box = new THREE.Box3(new THREE.Vector3(-250, 100, -300), new THREE.Vector3(250, 700, 0));
  const obst = [{ minX: -500, maxX: 500, minZ: 150, maxZ: 300 }];
  assert.equal(drawerSlideLimit(box, { x: 0, z: 1 }, obst, { maxTravel: 400, step: 10 }), 150, 'pierwszy kontakt 150 mm');
  assert.equal(drawerSlideLimit(box, { x: 0, z: 1 }, [], { maxTravel: 400, step: 10 }), 400, 'brak przeszkod = pelny wysuw');
});

function baseRun(items, over) {
  return Object.assign({
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: items || []
  }, over || {});
}

test('S182: dekoracja "Miska dla kota" - katalog, i18n PL/EN, model 3D i dodanie elementu', () => {
  setupRoom({ width: 3000, height: 2500, depth: 3000 });
  const dec = decorations.decorationById('miska-dla-kota');
  assert.ok(dec, 'dekoracja w katalogu');
  assert.equal(dec.labelKey, 'dec.miskaDlaKota');
  assert.equal(dec.proc, 'cat-bowl');
  assert.equal(dec.width, 140); assert.equal(dec.height, 50); assert.equal(dec.depth, 140);
  assert.ok(decorations.filterDecorations('kot').some((d) => d.id === 'miska-dla-kota'), 'szukanie "kot"');
  assert.ok(decorations.filterDecorations('cat').some((d) => d.id === 'miska-dla-kota'), 'szukanie "cat"');
  assert.ok(decorations.DECORATIONS.some((d) => d.id === 'miska-dla-kota'), 'katalog dekoracji (i biblioteka AI)');
  i18n.setLang('pl');
  assert.equal(i18n.t('dec.miskaDlaKota'), 'Miska dla kota');
  i18n.setLang('en');
  assert.equal(i18n.t('dec.miskaDlaKota'), 'Cat bowl');
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');

  // element w stylu decorationElement(dec, ...) + model proceduralny
  const el = { id: store.newId(), type: 'appliance', appliance: dec.proc, name: i18n.t(dec.labelKey),
    materialId: store.state.materials[0].id, width: dec.width, height: dec.height, depth: dec.depth,
    transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  store.state.elements.push(el);
  assert.ok(store.getEl(el.id), 'element dodany do projektu');
  const grp = new THREE.Group();
  applianceGroup(el, grp);
  assert.ok(grp.children.length >= 5, 'miska zbudowana z prymitywow: ' + grp.children.length);
  const bb = new THREE.Box3().setFromObject(grp);
  assert.ok(bb.min.y >= -2 && bb.max.y <= 52, 'wysokosc miseczki ~50 mm: ' + bb.min.y.toFixed(1) + '..' + bb.max.y.toFixed(1));
  assert.ok(bb.max.x - bb.min.x <= 142 && bb.max.z - bb.min.z <= 142, 'srednica ~140 mm');
});

test('S182: szafka nad okapem (typ hood) — 700 mm jak szafki wiszące, jeden rząd, hoodFull ignorowane', () => {
  setupRoom({ width: 4000, height: 2500, depth: 3500 });
  const type = kitchen.KITCHEN_TYPES.find((t) => t.key === 'hood');
  assert.ok(type && type.kind === 'szafka-pod-okap', 'typ hood w KITCHEN_TYPES');
  assert.equal(type.h, 700, 'domyślna wysokość 700');
  kitchen.setKitchenRun(baseRun([{ id: 'k-hood', type: 'hood', width: 600, height: 700, depth: 300, hoodFull: true }]));
  let lay = kitchen.computeLayout(kitchen.getKitchenRun());
  let w = lay.wallItems[0];
  assert.equal(w.hoodFull, false, 'hoodFull ignorowane');
  assert.equal(w.height, 700, 'wysokosc 700 jak szafki wiszace');
  assert.equal(w.effH, 700);
  const svg = kitchen.buildElevationSVG(lay);
  assert.match(svg, /data-type="hood"[^>]*data-height="700"/, 'elewacja: 700 mm');
  assert.ok(!/data-height="1050"/.test(svg), 'bez pelnej wysokosci do sufitu');
  // zmiana sufitu nie rozciaga szafki
  kitchen.getKitchenRun().ceilingHeight = 2400;
  lay = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.equal(lay.wallItems[0].height, 700, 'sufit 2400 -> nadal 700');
  kitchen.getKitchenRun().ceilingHeight = 2500;

  // panel kuchni ma nadal checkbox pelnej wysokosci, ale hoodFull nic nie zmienia
  const kSrc = fs.readFileSync(new URL('../../public/js/kitchen.js', import.meta.url), 'utf8');
  assert.match(kSrc, /id="kt-sel-hoodfull"/, 'checkbox pelnej wysokosci w panelu szafki');
  assert.match(kSrc, /it\.hoodFull = v/, 'obsluga checkboxa hoodFull');
  assert.match(i18n.t('kt.hoodFull'), /[Pp]e.n. wysoko/, 'etykieta PL');
  i18n.setLang('en');
  assert.match(i18n.t('kt.hoodFull'), /Full height/, 'etykieta EN');
  i18n.setLang('pl');

  // 3D + BOM po wstawieniu do projektu: jeden rzad frontow
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const gh = (store.state.groups || []).find((g) => g && g.kitchenRun && g.kitchenItemId === 'k-hood' && g.kitchenKind === 'szafka-pod-okap');
  assert.ok(gh, 'grupa szafki nad okapem w 3D');
  const hEls = store.state.elements.filter((e) => e.groupId === gh.id);
  assert.equal(hEls.filter((e) => e.type === 'door').length, 2, '2 fronty (jeden rzad)');
  assert.ok(hEls.some((e) => e.type === 'panel' && Math.abs(e.height - 664) < 0.01), 'bok 664 mm w 3D');
  const rows = bom.computeBOM().rows;
  assert.ok(rows.some((r) => r.elType === 'panel' && Math.abs((Number(r.h) || 0) - 664) < 0.01), 'BOM: plyta 664');
  assert.equal(rows.filter((r) => r.elType === 'door' && Math.abs((Number(r.h) || 0) - 694) < 0.01).length, 2, 'BOM: 2 fronty 694');
});
