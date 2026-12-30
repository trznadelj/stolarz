import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as decorations from '../../public/js/decorations.js';
import * as drc from '../../public/js/drc.js';
import { ROOM_KITCHEN_RUN } from '../../public/js/rooms-data.js';
import { applianceGroup } from '../../public/js/appliances.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

function setupRoom(run, opts) {
  const o = opts || {};
  const W = o.width || 4000, D = o.depth || 3500, H = o.height || 2500;
  store.setState(store.emptyState('S118'));
  store.setRoom({ width: W, height: H, depth: D });
  store.setOpenings([]);
  kitchen.setKitchenRun(run);
  return { W, D, H };
}

function kitchenGroups() { return (store.state.groups || []).filter((g) => g && g.kitchenRun); }
function elementsOfGroup(gid) { return (store.state.elements || []).filter((e) => e.groupId === gid); }

test('S118: run kuchni ma globalny material (domyslnie z bodyMaterial) i applyRunMaterial zmienia cala kuchnie', () => {
  const run = JSON.parse(JSON.stringify(ROOM_KITCHEN_RUN['Kuchnia']));
  delete run.material;
  setupRoom(run);
  const r = kitchen.ensureKitchenRun();
  assert.equal(r.material, run.bodyMaterial, 'stary zapis bez material: material = bodyMaterial');
  assert.equal(r.material, 'm-white18');
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const gids = new Set(kitchenGroups().map((g) => g.id));
  // S461: plecy MDF/HDF 3 mm to osobny material (m-mdf3/m-hdf3) — nie naleza do materialu korpusow/frontow
  const isMdfBack = (e) => e.type === 'panel' && Number(e.thickness) === 3 && (e.materialId === 'm-mdf3' || e.materialId === 'm-hdf3');
  const solid = (store.state.elements || []).filter((e) => gids.has(e.groupId) && ['panel', 'door', 'drawer', 'frame'].indexOf(e.type) >= 0);
  assert.ok(solid.length > 30, 'elementy kuchni: ' + solid.length);
  const topEls = (store.state.elements || []).filter((e) => gids.has(e.groupId) && e.isCountertop);
  assert.ok(topEls.length >= 1, 'blat w projekcie');
  assert.ok(topEls.every((e) => e.materialId === run.topMaterial), 'blat: material topMaterial');
  const bodyGids = new Set(kitchenGroups().filter((g) => g.kitchenPart !== 'countertop').map((g) => g.id));
  const bodyAll = solid.filter((e) => bodyGids.has(e.groupId));
  const backEls = bodyAll.filter(isMdfBack);
  const bodyEls = bodyAll.filter((e) => !isMdfBack(e));
  assert.ok(backEls.length >= 5, 'plecy MDF w kuchni: ' + backEls.length);
  assert.ok(backEls.every((e) => e.materialId === 'm-mdf3'), 'plecy MDF: osobny material m-mdf3');
  assert.ok(bodyEls.every((e) => e.materialId === 'm-white18'), 'korpusy i fronty: material kuchni');
  const changed = kitchen.applyRunMaterial('m-green18');
  assert.ok(changed > 20, 'zmienione elementy: ' + changed);
  assert.equal(r.material, 'm-green18');
  assert.equal(r.bodyMaterial, 'm-green18');
  assert.ok(bodyEls.every((e) => e.materialId === 'm-green18'), 'wszystkie plyty/drzwi/szuflady zmienione');
  assert.ok(backEls.every((e) => e.materialId === 'm-mdf3'), 'plecy MDF bez zmian po applyRunMaterial');
  assert.ok(topEls.every((e) => e.materialId === run.topMaterial), 'blat bez zmian');
  const before = bodyEls[0].materialId;
  assert.equal(kitchen.applyRunMaterial('nie-ma-takiego'), 0);
  assert.equal(bodyEls[0].materialId, before);
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const gids2 = new Set(kitchenGroups().filter((g) => g.kitchenPart !== 'countertop').map((g) => g.id));
  const body2All = (store.state.elements || []).filter((e) => gids2.has(e.groupId) && ['panel', 'door', 'drawer', 'frame'].indexOf(e.type) >= 0);
  const back2 = body2All.filter(isMdfBack);
  const body2 = body2All.filter((e) => !isMdfBack(e));
  assert.ok(body2.length > 20);
  assert.ok(body2.every((e) => e.materialId === 'm-green18'), 'nowe wstawienie: material calej kuchni');
  assert.ok(back2.length >= 5 && back2.every((e) => e.materialId === 'm-mdf3'), 'nowe wstawienie: plecy MDF zostaja m-mdf3');
  body2[0].materialId = 'm-oak-natural18';
  body2[0].kitchenMaterialOverride = true;
  kitchen.applyRunMaterial('m-grafit18');
  assert.ok(body2.every((e) => e.materialId === 'm-grafit18'), 'calosc nadpisuje indywidualne ustawienie');
  assert.equal(body2[0].kitchenMaterialOverride, undefined);
});

test('S118: typ fridge w KITCHEN_TYPES — szafka wysoka 600x2100 z lodowka do zabudowy', () => {
  const tp = kitchen.KITCHEN_TYPES.find((t) => t.key === 'fridge');
  assert.ok(tp, 'typ fridge w palecie');
  assert.equal(tp.zone, 'base');
  assert.equal(tp.tall, true);
  assert.equal(tp.kind, 'obudowa-lodowki');
  assert.equal(tp.front, 'fridge');
  assert.ok(tp.w === 600 && tp.h === 2100 && tp.d === 560);
  assert.ok(tp.labelKey && tp.shortKey);
  const run = JSON.parse(JSON.stringify(ROOM_KITCHEN_RUN['Kuchnia']));
  setupRoom(run);
  run.items = run.items.filter((i) => i.type !== 'tall');
  run.items.unshift({ id: 'k-fridge', type: 'fridge', width: 600, height: 2100, depth: 560 });
  kitchen.setKitchenRun(run);
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.ok(lay.baseItems.length > 0);
  const svg = kitchen.buildElevationSVG(lay);
  assert.ok(/data-type="fridge"/.test(svg), 'elewacja rysuje lodowke');
});

test('S118: pelna scianka kuchni (lodowka, zlew, piekarnik, cargo, szafki) z oknem nad zlewem buduje sie', () => {
  const W = 4000, D = 3500, H = 2500;
  const run = {
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 1800, ceilingHeight: H,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: H, side: 'left', start: 0, len: 0 },
    items: [
      { id: 'k-drawers-0', type: 'drawers', width: 600, height: 720, depth: 560, doors: 0, drawers: 4 },
      { id: 'k-sink', type: 'sink', width: 600, height: 720, depth: 560, doors: 2, sinkDecor: true },
      { id: 'k-oven', type: 'oven', width: 600, height: 720, depth: 560, agd: true },
      { id: 'k-cargo', type: 'cargo', width: 300, height: 720, depth: 560, doors: 1 },
      { id: 'k-drawers', type: 'drawers', width: 600, height: 720, depth: 560, doors: 0, drawers: 4 },
      { id: 'k-fridge', type: 'fridge', width: 600, height: 2100, depth: 560 },
      { id: 'k-wall', type: 'wall-door', width: 900, height: 700, depth: 320, doors: 2, shelfCount: 1 }
    ]
  };
  setupRoom(run, { width: W, depth: D, height: H });
  const lay0 = kitchen.computeLayout(kitchen.getKitchenRun());
  const sinkB = lay0.baseItems.find((b) => b.type.key === 'sink');
  const sinkWorldX = -W / 2 + 20 + (sinkB.x0 + sinkB.x1) / 2;
  const winPos = 0.5 + sinkWorldX / W;
  store.setOpenings([{ type: 'window', wall: 'back', pos: winPos, w: 1200 }]);
  const res = kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  assert.ok(res.elements > 30, 'elementy: ' + res.elements);
  const grps = kitchenGroups();
  const gFridge = grps.find((g) => g.kitchenItemId === 'k-fridge' && g.kitchenKind === 'obudowa-lodowki');
  assert.ok(gFridge, 'grupa obudowy lodowki');
  const fridgeHousing = elementsOfGroup(gFridge.id);
  assert.ok(fridgeHousing.length >= 8, 'obudowa lodowki: ' + fridgeHousing.length + ' elementow');
  const gFridgeDec = grps.find((g) => g.kitchenItemId === 'k-fridge' && g.kitchenPart === 'agd-fridge');
  assert.ok(gFridgeDec, 'grupa dekoracji lodowki');
  const frEl = elementsOfGroup(gFridgeDec.id).find((e) => e.appliance === 'fridgebuilt');
  assert.ok(frEl, 'dekor lodowka-do-zabudowy (fridgebuilt)');
  assert.ok(frEl.noCollide, 'lodowka w obudowie: noCollide');
  assert.ok(Math.abs(frEl.width - 560) < 1 && Math.abs(frEl.height - 1770) < 1, 'lodowka 560x1770 w niszy');
  assert.equal(frEl.transform.y, 100, 'lodowka na dole niszy (100 mm)');
  const gSinkDec = grps.find((g) => g.kitchenItemId === 'k-sink' && g.kitchenPart === 'agd-sink');
  assert.ok(gSinkDec, 'grupa zlewu');
  const sinkEl = elementsOfGroup(gSinkDec.id).find((e) => e.appliance === 'sink');
  assert.ok(sinkEl && sinkEl.appliance === 'sink', 'zlew w blacie');
  assert.ok(grps.some((g) => g.kitchenItemId === 'k-sink' && g.kitchenKind === 'szafka-pod-zlew'), 'szafka pod zlew');
  assert.ok(grps.some((g) => g.kitchenItemId === 'k-oven' && g.kitchenPart === 'agd-oven'), 'grupa piekarnika');
  assert.ok(grps.some((g) => g.kitchenItemId === 'k-oven' && g.kitchenPart === 'agd-hob'), 'grupa plyty indukcyjnej');
  assert.ok(grps.some((g) => g.kitchenItemId === 'k-cargo' && g.kitchenKind === 'szafka-cargo'), 'cargo');
  assert.ok(grps.some((g) => g.kitchenItemId === 'k-drawers'), 'szuflady');
  assert.ok(grps.some((g) => g.kitchenItemId === 'k-wall'), 'szafka wiszaca');
  const top = (store.state.elements || []).find((e) => e.isCountertop && Array.isArray(e.cutouts));
  assert.ok(top, 'blat');
  assert.ok(top.cutouts.some((c) => c.type === 'sink'), 'wyciecie pod zlew');
  assert.ok(top.cutouts.some((c) => c.type === 'hob'), 'wyciecie pod plyte');
  const gids = new Set(grps.map((g) => g.id));
  const all = (store.state.elements || []).filter((e) => gids.has(e.groupId));
  for (const e of all) {
    assert.ok(Number.isFinite(e.transform.x) && Number.isFinite(e.transform.y) && Number.isFinite(e.transform.z), 'transform skonczony: ' + e.name);
    assert.ok(Math.abs(e.transform.x) <= W / 2 + 5, 'x w pokoju: ' + e.name + ' ' + e.transform.x);
    assert.ok(Math.abs(e.transform.z) <= D / 2 + 5, 'z w pokoju: ' + e.name + ' ' + e.transform.z);
    assert.ok(e.transform.y >= -0.5 && e.transform.y <= H + 5, 'y w pokoju: ' + e.name);
  }
  const fridgeAxisZ = -D / 2 + 20 + 560 / 2; // os obudowy (srodek glebokosci 560) przy scianie tylnej
  assert.ok(Math.abs(frEl.transform.z - (fridgeAxisZ + 16)) < 1, 'lodowka przy froncie obudowy (+16 mm od osi)');
  assert.ok(frEl.transform.z - frEl.depth / 2 > fridgeAxisZ - 280 - 1 && frEl.transform.z + frEl.depth / 2 <= fridgeAxisZ + 280 + 20, 'lodowka w glebokosci obudowy');
  const issues = drc.runDRC();
  assert.ok(Array.isArray(issues), 'DRC zwraca liste');
});

test('S118: stol jadalniany — dekoracja proceduralna 1400x760x800 (blat 38, nogi) + ikona', () => {
  const dec = decorations.decorationById('stol-jadalniany');
  assert.ok(dec, 'stol-jadalniany w katalogu');
  assert.equal(dec.proc, 'table');
  assert.equal(dec.width, 1400); assert.equal(dec.height, 760); assert.equal(dec.depth, 800);
  assert.ok(fs.existsSync(path.join(ROOT, 'public', 'icons', 'stol-jadalniany.png')), 'ikona stolu');
  const g = new THREE.Group();
  applianceGroup({ appliance: 'table', width: 1400, height: 760, depth: 800 }, g);
  let meshes = 0;
  g.traverse((o) => { if (o.isMesh) meshes++; });
  assert.ok(meshes >= 10, 'stol: siatki ' + meshes);
  g.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(g);
  assert.ok(Math.abs((bb.max.x - bb.min.x) - 1400) < 1, 'szerokosc 1400');
  assert.ok(Math.abs((bb.max.y - bb.min.y) - 760) < 1, 'wysokosc 760');
  assert.ok(Math.abs((bb.max.z - bb.min.z) - 800) < 1, 'glebokosc 800');
  assert.ok(Math.abs(bb.min.y) < 0.5, 'stoi na podlodze (y=0)');
});

test('S118: obraz wisi na scianie — poza na wszystkich scianach, srodek 1500, tyl 12 mm od lica', () => {
  const room = { width: 4000, depth: 3500, height: 2500 };
  const th = decorations.WALL_T;
  const W = room.width, D = room.depth;
  const opts = { width: 600, height: 780, depth: 42 };
  const faces = { back: -(D / 2 - th), front: D / 2 - th, left: -(W / 2 - th), right: W / 2 - th };
  for (const wall of ['back', 'front', 'left', 'right']) {
    const p = decorations.paintingPoseOnWall(room, wall, 300, opts);
    assert.ok(p.y + opts.height / 2 > 1450 && p.y + opts.height / 2 < 1550, wall + ': srodek 1450-1550');
    assert.ok(p.y > 1000, wall + ': transform.y > 1000 (nie stoi na podlodze)');
    if (wall === 'back') {
      assert.ok(Math.abs((p.z - opts.depth / 2) - (faces.back + 12)) < 0.01, 'back: tyl 12 mm od sciany');
      assert.ok(p.z > faces.back, 'back: obraz w pokoju');
      assert.ok(Math.abs(p.ry) < 1e-9, 'back: ry=0');
    } else if (wall === 'front') {
      assert.ok(Math.abs((p.z + opts.depth / 2) - (faces.front - 12)) < 0.01, 'front: tyl 12 mm od sciany');
      assert.ok(p.z < faces.front, 'front: obraz w pokoju');
      assert.ok(Math.abs(Math.abs(p.ry) - Math.PI) < 1e-9, 'front: ry=180');
    } else if (wall === 'left') {
      assert.ok(Math.abs((p.x - opts.depth / 2) - (faces.left + 12)) < 0.01, 'left: tyl 12 mm od sciany');
      assert.ok(p.x > faces.left, 'left: obraz w pokoju');
      assert.ok(Math.abs(p.ry - Math.PI / 2) < 1e-9, 'left: ry=90');
    } else {
      assert.ok(Math.abs((p.x + opts.depth / 2) - (faces.right - 12)) < 0.01, 'right: tyl 12 mm od sciany');
      assert.ok(p.x < faces.right, 'right: obraz w pokoju');
      assert.ok(Math.abs(p.ry + Math.PI / 2) < 1e-9, 'right: ry=-90');
    }
    const fx = Math.sin(p.ry), fz = Math.cos(p.ry);
    if (wall === 'back') assert.ok(fz > 0.9);
    if (wall === 'front') assert.ok(fz < -0.9);
    if (wall === 'left') assert.ok(fx > 0.9);
    if (wall === 'right') assert.ok(fx < -0.9);
  }
  // przy krawedzi sciany obraz nie wychodzi za sciane ani za naroznik
  const far = decorations.paintingPoseOnWall(room, 'back', 100000, opts);
  assert.ok(far.x > 0 && far.x + opts.width / 2 <= W / 2 - th - 19.9, 'obraz przy krawedzi sciany');
  // obrazy wiszace: dekoracje maja wallMount
  for (const id of ['obraz', 'obraz-botanika', 'obraz-geometryczny', 'obraz-pejzaz']) {
    assert.equal(decorations.decorationById(id).wallMount, true, id + ': wallMount');
  }
});

test('S118: snapWallHang trzyma obraz przy scianie (przeciaganie po scianie nie odjezdza w glab)', () => {
  const room = { width: 4000, depth: 3500, height: 2500 };
  const base = decorations.paintingPoseOnWall(room, 'back', 0, { width: 600, height: 780, depth: 42 });
  const el = { wallHung: 'back', width: 600, height: 780, depth: 42, transform: { x: 500, y: base.y, z: 900, ry: 1.2 } };
  const s = decorations.snapWallHang(el, room);
  assert.ok(s, 'snap zwraca pozycje');
  assert.ok(Math.abs(s.z - base.z) < 0.01, 'z przy scianie mimo transform.z=900');
  assert.equal(s.x, 500, 'x (wzdluz sciany) zachowane');
  assert.equal(s.y, base.y, 'wysokosc zachowana');
  assert.equal(s.ry, 0, 'obrot przodem do pokoju');
  // za daleko w bok: ograniczone do dlugosci sciany
  el.transform.x = 99999;
  const s2 = decorations.snapWallHang(el, room);
  assert.ok(s2.x <= room.width / 2 - 20 - 300 - 20 + 0.01, 'x ograniczone do sciany');
  // lewa sciana: z wzdluz sciany, x przy scianie, obrot +90
  const left = decorations.paintingPoseOnWall(room, 'left', 100, { width: 600, height: 780, depth: 42 });
  const elL = { wallHung: 'left', width: 600, height: 780, depth: 42, transform: { x: 0, y: left.y, z: 700 } };
  const sL = decorations.snapWallHang(elL, room);
  assert.ok(Math.abs(sL.x - left.x) < 0.01, 'lewa: x przy scianie');
  assert.equal(sL.z, 700, 'lewa: z wzdluz sciany');
  assert.ok(Math.abs(sL.ry - Math.PI / 2) < 1e-9);
  // najblizsza sciana dla punktu
  assert.equal(decorations.nearestWallForPoint(room, -1950, 200).wall, 'left');
  assert.equal(decorations.nearestWallForPoint(room, 1900, -100).wall, 'right');
  assert.equal(decorations.nearestWallForPoint(room, 100, 1700).wall, 'front');
  assert.equal(decorations.nearestWallForPoint(room, 100, -1700).wall, 'back');
  // wysokosc zawieszenia trzyma sie mimo zmiany transform.y w dol (auto-wysokosc przy przeciaganiu XZ)
  const elH = { wallHung: 'back', hangCenterY: 1500, width: 600, height: 780, depth: 42, transform: { x: 0, y: 0, z: 0 } };
  const sH = decorations.snapWallHang(elH, room);
  assert.ok(Math.abs(sH.y - 1110) < 0.01, 'hangCenterY 1500 -> dol obrazu 1110 mimo transform.y=0');
});

test('S118: geometria obrazu z wieszakiem miesci sie w obrysie 600x780x42', () => {
  const g = new THREE.Group();
  applianceGroup({ appliance: 'painting', width: 600, height: 780, depth: 42, art: 'abstract', frame: 'wood', matte: true }, g);
  g.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(g);
  assert.ok(Math.abs((bb.max.x - bb.min.x) - 600) < 1);
  assert.ok(Math.abs((bb.max.y - bb.min.y) - 780) < 1);
  assert.ok(bb.min.z >= -21.5 && bb.max.z <= 21.5, 'glebokosc w obrysie 42: ' + bb.min.z + '..' + bb.max.z);
  assert.ok(bb.min.y > -0.5 && bb.min.y < 0.5, 'dol obrazu w y=0 (origin)');
});

test('S118: DRC — zlew i plyta w wycieciu blatu nie sa kolizja z blatem, ale z innym meblem tak', () => {
  const bx = (x0, x1, y0, y1, z0, z1) => ({ min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 } });
  const sink = { id: 's1', type: 'appliance', appliance: 'sink', name: 'Zlew' };
  const cooktop = { id: 'c1', type: 'appliance', appliance: 'cooktop', name: 'Płyta indukcyjna' };
  const top = { id: 't1', type: 'panel', name: 'Blat', isCountertop: true, groupId: 'g-top' };
  const cab = { id: 'p1', type: 'panel', name: 'Bok szafki', groupId: 'g-cab' };
  const sinkBox = bx(-280, 280, 700, 1050, -230, 230);
  const topBox = bx(-600, 600, 821, 859, -310, 310);
  assert.equal(drc.decorFurnitureClashes([{ el: sink, b: sinkBox }], [{ el: top, b: topBox }]).length, 0, 'zlew w wycieciu blatu: bez kolizji');
  assert.equal(drc.decorFurnitureClashes([{ el: cooktop, b: bx(-300, 300, 840, 880, -260, 260) }], [{ el: top, b: topBox }]).length, 0, 'plyta w wycieciu blatu: bez kolizji');
  assert.equal(drc.decorFurnitureClashes([{ el: sink, b: bx(-280, 280, 0, 900, -230, 230) }], [{ el: cab, b: bx(-300, 300, 0, 720, -280, 280) }]).length, 1, 'zlew wchodzacy w szafke: kolizja wykryta');
});
