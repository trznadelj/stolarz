import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as decorations from '../../public/js/decorations.js';
import * as drc from '../../public/js/drc.js';
import * as i18n from '../../public/js/i18n.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { elementGroups } from './stubs/scene-stub.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

const INSTALL_IDS = [
  'grzejnik-600x1000', 'grzejnik-500x800', 'grzejnik-300x600', 'grzejnik-600x1200', 'grzejnik-drabinkowy',
  'rury-grzejnik', 'rury-pion', 'rury-poziom', 'kratka-wentylacyjna', 'kratka-sufitowa'
];

function build(el) {
  const g = new THREE.Group();
  applianceGroup(el, g);
  g.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g);
  return { g, b, w: b.max.x - b.min.x, h: b.max.y - b.min.y, d: b.max.z - b.min.z };
}

test('S132: katalog instalacji - grzejniki, rury grzewcze, kratki wentylacyjne', () => {
  for (const id of INSTALL_IDS) {
    const dec = decorations.decorationById(id);
    assert.ok(dec, 'brak dekoracji: ' + id);
    assert.ok(dec.proc && dec.width > 0 && dec.height > 0 && dec.depth > 0, 'wymiary i proc: ' + id);
    assert.equal(dec.cat, 'install', 'kategoria instalacje: ' + id);
    const pl = i18n.tIn(dec.labelKey, 'pl'), en = i18n.tIn(dec.labelKey, 'en');
    assert.ok(pl && pl !== dec.labelKey, 'brak PL: ' + id);
    assert.ok(en && en !== dec.labelKey, 'brak EN: ' + id);
  }
  assert.ok(decorations.filterDecorations('kaloryfer').some((d) => d.id === 'grzejnik-600x1000'), 'szukanie: kaloryfer');
  assert.ok(decorations.filterDecorations('kratka wentylacyjna').some((d) => d.id === 'kratka-wentylacyjna'), 'szukanie: kratka wentylacyjna');
  assert.ok(decorations.filterDecorations('rury grzewcze').some((d) => d.id === 'rury-grzejnik'), 'szukanie: rury grzewcze');
  assert.ok(decorations.filterDecorations('heating pipes').some((d) => d.id === 'rury-pion'), 'szukanie EN');
  const install = decorations.categoryDecorationList('install');
  assert.ok(install.length >= 14, 'kategoria instalacje zawiera elektryke + grzewcze/wentylacyjne');
  assert.ok(install.some((d) => d.id === 'gniazdko'));
  for (const id of INSTALL_IDS) assert.ok(fs.existsSync(path.join(ROOT, 'public', 'icons', id + '.png')), 'ikona: ' + id);
});

test('S132: wysokosc montazu na scianie - grzejnik nad podloga, kratka pod sufitem, obraz 1500', () => {
  const room = { width: 4000, height: 2600, depth: 3500 };
  const grz = decorations.decorationById('grzejnik-600x1000');
  assert.equal(decorations.decorationMountCenterY(grz, room), 150 + 300);
  const niski = decorations.decorationById('grzejnik-300x600');
  assert.equal(decorations.decorationMountCenterY(niski, room), 150 + 150);
  const kratka = decorations.decorationById('kratka-wentylacyjna');
  assert.equal(decorations.decorationMountCenterY(kratka, room), 2600 - 200 - 100);
  const obraz = decorations.decorationById('obraz');
  assert.equal(decorations.decorationMountCenterY(obraz, room), decorations.PAINTING_HANG_CENTER_Y);
});

test('S132: grzejnik plytowy - bbox 1000x600x100, zebra, kratka i zawory', () => {
  const dec = decorations.decorationById('grzejnik-600x1000');
  const { g, w, h, d } = build({ appliance: dec.proc, width: dec.width, height: dec.height, depth: dec.depth });
  assert.ok(Math.abs(w - 1000) < 1, 'szerokosc: ' + w);
  assert.ok(Math.abs(h - 600) < 1, 'wysokosc: ' + h);
  assert.ok(Math.abs(d - 100) < 1, 'glebokosc: ' + d);
  assert.ok(g.children.length >= 16, 'elementy grzejnika: ' + g.children.length);
  // warianty wysokosci/szerokosci maja sensowne wymiary
  for (const id of ['grzejnik-500x800', 'grzejnik-300x600', 'grzejnik-600x1200']) {
    const dd = decorations.decorationById(id);
    const r = build({ appliance: dd.proc, width: dd.width, height: dd.height, depth: dd.depth });
    assert.ok(Math.abs(r.w - dd.width) < 1 && Math.abs(r.h - dd.height) < 1, id + ': ' + Math.round(r.w) + 'x' + Math.round(r.h));
    assert.ok(r.g.children.length >= 14, id + ' elementy: ' + r.g.children.length);
  }
  // grzejnik drabinkowy: chrom, poprzeczki, wymiary
  const lad = decorations.decorationById('grzejnik-drabinkowy');
  const rl = build({ appliance: lad.proc, width: lad.width, height: lad.height, depth: lad.depth });
  assert.ok(rl.w <= lad.width + 1 && rl.w > lad.width * 0.8, 'drabinkowy szerokosc: ' + rl.w);
  assert.ok(rl.h <= lad.height + 1 && rl.h > lad.height * 0.9, 'drabinkowy wysokosc: ' + rl.h);
  assert.ok(rl.d <= lad.depth + 1, 'drabinkowy glebokosc: ' + rl.d);
  assert.ok(rl.g.children.length >= 16, 'drabinkowy elementy: ' + rl.g.children.length);
});

test('S132: rury grzewcze - pion do grzejnika, pion 2 m i rury poziome', () => {
  const a = decorations.decorationById('rury-grzejnik');
  const ra = build({ appliance: a.proc, width: a.width, height: a.height, depth: a.depth });
  assert.ok(ra.w > 90 && ra.w <= a.width + 1, 'rury do grzejnika szerokosc: ' + ra.w);
  assert.ok(Math.abs(ra.h - a.height) < 1, 'rury do grzejnika wysokosc: ' + ra.h);
  assert.ok(ra.d <= a.depth + 1, 'rury do grzejnika glebokosc: ' + ra.d);
  // dwie pionowe rury: policz cylindry o obrocie 0 (pionowe) o promieniu 10
  const vertical = ra.g.children.filter((m) => m.geometry && m.geometry.type === 'CylinderGeometry' && m.geometry.parameters.radiusTop === 10 && Math.abs(m.rotation.x) < 1e-6 && Math.abs(m.rotation.z) < 1e-6);
  assert.equal(vertical.length, 2, 'dwie pionowe rury fi 20');
  assert.ok(ra.g.children.length >= 10, 'zlaczki, rozety, zawor: ' + ra.g.children.length);

  const b = decorations.decorationById('rury-pion');
  const rb = build({ appliance: b.proc, width: b.width, height: b.height, depth: b.depth });
  assert.ok(Math.abs(rb.h - b.height) < 1, 'pion 2 m: ' + rb.h);
  assert.ok(rb.w <= b.width + 1 && rb.w > b.width * 0.8, 'pion szerokosc: ' + rb.w);
  assert.ok(rb.g.children.length >= 10, 'pion obejmy: ' + rb.g.children.length);

  const c = decorations.decorationById('rury-poziom');
  const rc = build({ appliance: c.proc, width: c.width, height: c.height, depth: c.depth });
  assert.ok(rc.w > 900 && rc.w <= c.width + 1, 'poziome szerokosc: ' + rc.w);
  assert.ok(rc.h <= c.height + 1 && rc.h > 20, 'poziome wysokosc: ' + rc.h);
  assert.ok(rc.d <= c.depth + 1 && rc.d > c.depth * 0.8, 'poziome glebokosc: ' + rc.d);
  const horizontal = rc.g.children.filter((m) => m.geometry && m.geometry.type === 'CylinderGeometry' && Math.abs(m.rotation.z - Math.PI / 2) < 1e-6);
  assert.ok(horizontal.length >= 2, 'dwie poziome rury: ' + horizontal.length);
});

test('S132: kratki wentylacyjne - scienna 140x200 z zaluzja, sufitowa okragla 150', () => {
  const dec = decorations.decorationById('kratka-wentylacyjna');
  const r = build({ appliance: dec.proc, width: dec.width, height: dec.height, depth: dec.depth });
  assert.ok(Math.abs(r.w - 140) < 1, 'kratka szerokosc: ' + r.w);
  assert.ok(Math.abs(r.h - 200) < 1, 'kratka wysokosc: ' + r.h);
  assert.ok(Math.abs(r.d - 24) < 1, 'kratka glebokosc: ' + r.d);
  const parts = (p) => r.g.children.filter((m) => m.userData && m.userData.ventPart === p).length;
  assert.equal(parts('frame'), 4, 'ramka 4 boki');
  assert.equal(parts('back'), 1, 'ciemne tlo');
  assert.equal(parts('screw'), 2, '2 sruby');
  assert.ok(parts('slat') >= 8, 'zaluzja: ' + parts('slat'));

  const ceil = decorations.decorationById('kratka-sufitowa');
  const rc = build({ appliance: ceil.proc, width: ceil.width, height: ceil.height, depth: ceil.depth });
  assert.ok(Math.abs(rc.w - 150) < 1 && Math.abs(rc.d - 150) < 1, 'sufitowa srednica: ' + rc.w + 'x' + rc.d);
  assert.ok(rc.h <= ceil.height + 1 && rc.h > 20, 'sufitowa wysokosc: ' + rc.h);
  assert.ok(rc.g.children.length >= 10, 'sufitowa elementy: ' + rc.g.children.length);
  assert.ok(rc.b.max.y <= 23, 'kolnierz wpuszczony w sufit: ' + rc.b.max.y);
});

test('S132: montaz na scianie - grzejnik i kratka (wallGap wpuszczony), snap nie psuje S122', () => {
  const room = { width: 4000, height: 2600, depth: 3500 };
  const faceZ = room.depth / 2 - decorations.WALL_T;
  const grz = decorations.decorationById('grzejnik-600x1000');
  const elG = { wallHung: 'back', width: grz.width, height: grz.height, depth: grz.depth, hangCenterY: 450, transform: { x: 120, y: 0, z: 0 } };
  const sg = decorations.snapWallHang(elG, room);
  assert.ok(Math.abs(sg.z - (-faceZ + decorations.PAINTING_WALL_GAP + grz.depth / 2)) < 0.01, 'grzejnik 12 mm od sciany: ' + sg.z);
  assert.ok(Math.abs(sg.y - 150) < 0.01, 'dol grzejnika 150 mm nad podloga: ' + sg.y);

  const kr = decorations.decorationById('kratka-wentylacyjna');
  const elK = { wallHung: 'back', width: kr.width, height: kr.height, depth: kr.depth, wallGap: kr.wallGap, hangCenterY: 2300, transform: { x: 0, y: 0, z: 0 } };
  const sk = decorations.snapWallHang(elK, room);
  const backZ = sk.z - kr.depth / 2;
  assert.ok(Math.abs((backZ - (-faceZ)) - kr.wallGap) < 0.01, 'kratka wpuszczona 8 mm w sciane: ' + (backZ + faceZ));
  assert.ok(backZ < -faceZ, 'tyl kratki za licem sciany');
});

test('S132: DRC - grzejnik pod oknem i kratka na scianie nie zglaszaja bledow', () => {
  store.setState(store.emptyState('S132'));
  store.setRoom({ width: 4000, height: 2600, depth: 3500 });
  store.setSlope(0);
  store.setSlopeAngle(40);
  store.setOpenings([{ type: 'window', wall: 'back', pos: 0.5, w: 1200 }]);
  i18n.setLang('pl');
  const room = store.room;
  const ids = ['grzejnik-600x1000', 'kratka-wentylacyjna'];
  ids.forEach((id, idx) => {
    const dec = decorations.decorationById(id);
    const centerY = decorations.decorationMountCenterY(dec, room);
    const slot = decorations.freeWallHangSlot(room, 'back', 0, { width: dec.width, height: dec.height, depth: dec.depth, centerY, slope: 0, slopeAngle: 40 }, store.openings);
    assert.equal(slot.wall, 'back', id + ' zostaje na scianie z oknem');
    assert.ok(Math.abs(slot.along) < 0.01, id + ' pod oknem (grzejnik) / jak zadaano');
    const pose = decorations.paintingPoseOnWall(room, slot.wall, slot.along, { width: dec.width, height: dec.height, depth: dec.depth, centerY, wallGap: dec.wallGap });
    const conf = decorations.wallHangOpeningConflicts(room, { wallHung: slot.wall, width: dec.width, height: dec.height, depth: dec.depth, wallGap: dec.wallGap, hangCenterY: centerY, transform: { x: pose.x, y: pose.y, z: pose.z } }, store.openings, { slope: 0, slopeAngle: 40 });
    if (id === 'grzejnik-600x1000') assert.equal(conf.length, 0, 'grzejnik pod oknem nie koliduje z otworem');
    const el = {
      id: 's132-' + idx, type: 'appliance', appliance: dec.proc, name: dec.labelKey,
      width: dec.width, height: dec.height, depth: dec.depth, wallHung: pose.wall, wallGap: dec.wallGap, hangCenterY: centerY,
      transform: { x: pose.x, y: pose.y, z: pose.z, rx: 0, ry: pose.ry, rz: 0 }
    };
    store.state.elements.push(el);
    const g = new THREE.Group();
    applianceGroup(el, g);
    const snap = decorations.snapWallHang(el, room);
    g.position.set(snap.x, snap.y, snap.z);
    g.rotation.y = snap.ry;
    elementGroups.set(el.id, g);
  });
  const issues = drc.runDRC().filter((i) => String(i.elId || '').indexOf('s132-') === 0);
  assert.equal(issues.length, 0, 'DRC bez bledow dla grzejnika i kratki: ' + JSON.stringify(issues));
  ids.forEach((_, idx) => elementGroups.delete('s132-' + idx));
});
