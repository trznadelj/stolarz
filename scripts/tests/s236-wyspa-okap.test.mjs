// S236: WYSPA / PÓŁWYSEP w kreatorze kuchni + OKAP WYSPOWY + półka śniadaniowa/hokery.
import test from 'node:test';
import { kitchenSource } from './kitchen-src.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as bom from '../../public/js/bom.js';
import * as i18n from '../../public/js/i18n.js';
import * as decorations from '../../public/js/decorations.js';
import * as pricing from '../../public/js/pricing.js';
import * as shopping from '../../public/js/shopping.js';
import { applianceGroup } from '../../public/js/appliances.js';

const BASE = (id, w, type) => ({ id, type: type || 'base-door', width: w || 600, height: 720, depth: 560 });

function setup(W, D) {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  store.setRoom({ width: W || 4000, height: 2500, depth: D || 4000 });
}
const groupsOf = (pred) => (store.state.groups || []).filter((g) => g && pred(g));
const elsOf = (pred) => (store.state.elements || []).filter((e) => e && pred(e));
const topGroups = () => groupsOf((g) => g.kitchenPart === 'countertop' && g.kitchenFreeRun);
const topElOf = (grp) => elsOf((e) => e.groupId === grp.id && e.isCountertop)[0];

function mkIsland(opts) {
  const run = kitchen.addKitchenRun(Object.assign({ kind: 'island' }, opts || {}));
  return run;
}

test('S236a: wyspa — moduły, blat monolit 4-stronny z przedłużeniem, BOM, 3D, przejścia', () => {
  setup();
  const run = mkIsland({ length: 1800, depth: 600, overhang: 300, hood: true, hokers: 2, x: 0, z: 0 });
  assert.equal(run.wall, 'island');
  assert.equal(run.islandDepth, 600);
  assert.equal(run.islandOverhang, 300);
  run.items.push(BASE('i1', 600), BASE('i2', 600, 'sink'), BASE('i3', 600, 'drawers'));
  const lay = kitchen.computeLayout(run);
  assert.equal(lay.baseItems.length, 3, '3 moduły dolne');
  assert.equal(lay.wallItems.length, 0, 'wyspa bez szafek górnych');
  assert.equal(lay.lowerLen, 1800);
  assert.equal(lay.topDepth, 900, 'blat 600 + 300 przedłużenia na hokery');
  assert.equal(lay.clearance.ok, true, 'przejścia min. 900 mm w pokoju 4000×4000');
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  // blat: 1 monolit 4-stronny
  const tops = topGroups();
  assert.equal(tops.length, 1, '1 blat wyspy (komplet z 4 stron)');
  const grp = tops[0];
  assert.equal(grp.kitchenIslandTop, true);
  assert.equal(grp.kitchenFreeRun, 'island');
  const top = topElOf(grp);
  assert.equal(top.islandTop, true);
  assert.equal(top.width, 1800);
  assert.equal(top.height, 900);
  assert.equal(top.thickness, 38);
  assert.equal(top.transform.y, 839, 'środek blatu 38 mm (TOP_CENTER_Y; S566 K-15 blat 820–858)');
  assert.equal(grp.kitchenTopOverhang, 300);
  // korpusy
  const korpusy = groupsOf((g) => g.kitchenFreeRun === 'island' && g.kitchenPart !== 'countertop');
  assert.ok(korpusy.length >= 3, 'korpusy + cokół wyspy w 3D');
  assert.ok(elsOf((e) => e.type === 'panel').length > 0, 'płyty korpusów');
  assert.ok(elsOf((e) => e.type === 'door' || e.type === 'drawer').length > 0, 'fronty wyspy');
  // okap wyspowy + hokery w 3D
  const hoodGrp = groupsOf((g) => g.kitchenPart === 'agd-hood-island')[0];
  assert.ok(hoodGrp, 'grupa okapu wyspowego');
  const hoodEl = elsOf((e) => e.groupId === hoodGrp.id)[0];
  assert.equal(hoodEl.appliance, 'hood-island');
  assert.equal(hoodEl.transform.y, 1600, 'spód okapu 1600 mm nad podłogą');
  assert.equal(hoodEl.height, 900, 'komin do sufitu (2500 - 1600)');
  const hokers = elsOf((e) => e.appliance === 'hoker');
  assert.equal(hokers.length, 2, '2 hokery barowe');
  assert.ok(hokers.every((h) => h.groupId && h.kitchenRun === true), 'hokery w grupach kuchni');
  // BOM: 1 blat + AGD okap + 2 hokery + łączniki
  const b = bom.computeBOM();
  const blatRows = b.rows.filter((r) => /^Blat/i.test(r.name || ''));
  assert.equal(blatRows.length, 1, 'BOM: 1 blat wyspy');
  assert.equal(blatRows[0].w, 1800);
  assert.equal(blatRows[0].h, 900);
  assert.ok(b.rows.some((r) => r.part === 'agd' && /Okap wyspowy/i.test(r.name)), 'BOM: okap wyspowy jako AGD');
  assert.equal(b.hardware.hoker, 2, 'BOM: hokery jako akcesoria (2 szt.)');
  assert.ok(b.hardware.confirmat + b.hardware.eccentric > 0, 'łączniki korpusów wyspy liczone');
  assert.ok(b.rows.some((r) => r.part === 'panel' && Array.isArray(r.holes) && r.holes.length > 0), 'wiercenia paneli wyspy policzone');
});

test('S236b: wyspa obrócona 90°, plan 2D jako osobny blok z hokerami; dozwolone tylko korpusy dolne', () => {
  setup();
  const run = mkIsland({ length: 1500, depth: 900, overhang: 0, rotation: 90, hokers: 3 });
  run.items.push(BASE('r1', 750), BASE('r2', 750, 'drawers'));
  assert.equal(run.rotation, 90);
  const resWall = kitchen.addItem('wall-door');
  assert.equal(resWall.ok, false);
  assert.equal(resWall.reason, 'free-run', 'wyspa bez szafek górnych');
  const resTall = kitchen.addItem('tall');
  assert.equal(resTall.ok, false, 'wyspa bez słupka');
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const tops = topGroups();
  assert.equal(tops.length, 1);
  const top = topElOf(tops[0]);
  assert.equal(top.height, 900);
  const tq = new THREE.Quaternion().setFromEuler(new THREE.Euler(top.transform.rx || 0, top.transform.ry || 0, top.transform.rz || 0, 'XYZ'));
  const wAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(tq);
  assert.ok(Math.abs(Math.abs(wAxis.z) - 1) < 0.01, 'element obrócony o 90° (oś szerokości wzdłuż Z)');
  // 2D plan zbiorczy
  const ov = kitchen.buildRunsOverviewSVG(kitchen.getKitchenRuns(), run.id);
  assert.match(ov, /class="kt-ov-run kt-ov-free kt-ov-island/);
  assert.match(ov, /data-wall="island"/);
  assert.match(ov, /data-rotation="90"/);
  assert.match(ov, /class="kt-ov-top"/);
  assert.match(ov, /class="kt-ov-body"/);
  assert.equal((ov.match(/class="kt-ov-hoker"/g) || []).length, 3, '3 hokery na planie 2D');
});

test('S236c: półwysep — ciąg od ściany pod 90°, blat z przedłużeniem, 2D, BOM', () => {
  setup();
  const run = kitchen.addKitchenRun({ kind: 'peninsula', attachWall: 'back', offset: 600, depth: 900, overhang: 300, hokers: 1 });
  assert.equal(run.wall, 'peninsula');
  assert.equal(run.attachWall, 'back');
  run.items.push(BASE('p1', 600), BASE('p2', 600, 'drawers'));
  const lay = kitchen.computeLayout(run);
  assert.equal(lay.lowerLen, 1200);
  assert.equal(lay.wallItems.length, 0);
  assert.equal(lay.topDepth, 1200, '900 + 300 przedłużenia');
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const tops = topGroups();
  assert.equal(tops.length, 1);
  assert.equal(tops[0].kitchenFreeRun, 'peninsula');
  const top = topElOf(tops[0]);
  assert.equal(top.width, 1200);
  assert.equal(top.height, 1200);
  assert.ok(Math.abs(top.transform.x - (-780)) < 1, 'X: (-2000+20) + 600 + 600');
  assert.ok(Math.abs(top.transform.z - (-1380)) < 1, 'Z: (-2000+20) + 600 (środek blatu 1200)');
  const ov = kitchen.buildRunsOverviewSVG(kitchen.getKitchenRuns(), run.id);
  assert.match(ov, /class="kt-ov-run kt-ov-free kt-ov-peninsula/);
  assert.match(ov, /data-wall="peninsula"/);
  const b = bom.computeBOM();
  assert.equal(b.rows.filter((r) => /^Blat/i.test(r.name || '')).length, 1, 'BOM: 1 blat półwyspu');
  assert.equal(b.hardware.hoker, 1);
});

test('S236d: okap wyspowy + hokery — dekoracje, cennik, lista zakupów, kolizje przejść', () => {
  i18n.setLang('pl');
  const okap = decorations.decorationById('okap-wyspowy');
  assert.ok(okap && okap.proc === 'hood-island', 'dekoracja okap-wyspowy');
  assert.equal(okap.width, 900);
  assert.equal(okap.depth, 500);
  const hoker = decorations.decorationById('hoker');
  assert.ok(hoker && hoker.proc === 'hoker', 'dekoracja hoker');
  assert.ok(pricing.PRICES.hardware.hoker > 0, 'cena hokera w cenniku');
  assert.ok(pricing.PRICES.shop.hoodIsland > 0, 'cena okapu wyspowego w liście zakupów');
  // geometria 3D
  const gHood = new THREE.Group();
  applianceGroup({ appliance: 'hood-island', width: 900, height: 900, depth: 500 }, gHood);
  gHood.updateMatrixWorld(true);
  const bbH = new THREE.Box3().setFromObject(gHood);
  assert.ok(gHood.children.length >= 8, 'okap wyspowy: korpus, filtr, komin, linki');
  assert.ok(bbH.max.y - bbH.min.y > 850, 'komin do sufitu ~900 mm');
  assert.ok(bbH.max.x - bbH.min.x > 850, 'szerokość ~900 mm');
  const gHok = new THREE.Group();
  applianceGroup({ appliance: 'hoker', width: 400, height: 900, depth: 400 }, gHok);
  gHok.updateMatrixWorld(true);
  const bbK = new THREE.Box3().setFromObject(gHok);
  assert.ok(gHok.children.length >= 8, 'hoker: siedzisko, nogi, podnóżek, oparcie');
  assert.ok(bbK.max.y - bbK.min.y > 700, 'hoker barowy wysokość ~900 mm');
  // mieszkanie na wyspę 1800 w pokoju 3000 → przejście < 900 mm
  setup(3000, 4000);
  const small = mkIsland({ length: 1800, depth: 600, overhang: 300, hood: false, hokers: 0, x: 0, z: 0 });
  small.items.push(BASE('s1', 600), BASE('s2', 600), BASE('s3', 600));
  const cl = kitchen.islandClearance(small, null, kitchen.computeLayout(small));
  assert.equal(cl.ok, false, 'za wąskie przejście wykryte');
  assert.ok(cl.minAisle < 900);
  assert.ok(cl.issues.some((x) => x.type === 'wall'));
  // lista zakupów zawiera okap wyspowy i hokery
  setup();
  const big = mkIsland({ length: 1800, depth: 600, overhang: 300, hood: true, hokers: 2, x: 0, z: 0 });
  big.items.push(BASE('b1', 600), BASE('b2', 600), BASE('b3', 600));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const shop = shopping.computeShopping();
  const shopNames = shop.groups.flatMap((g) => g.items.map((it) => it.name)).join(' | ');
  assert.match(shopNames, /Okap wyspowy/i, 'lista zakupów: okap wyspowy');
  assert.match(shopNames, /Hoker barowy/i, 'lista zakupów: hokery');
});

test('S236e: UI kreatora — przyciski wyspa/półwysep, panel wyspy, i18n PL/EN', () => {
  const SRC = kitchenSource();
  ['kt-add-island', 'kt-add-peninsula', 'kt-island-x', 'kt-island-z', 'kt-island-rot', 'kt-island-len', 'kt-island-depth', 'kt-island-overhang', 'kt-island-hokers', 'kt-island-hood', 'kt-island-hoodw', 'kt-island-hoody', 'kt-peninsula-wall', 'kt-peninsula-off'].forEach((id) => {
    assert.ok(SRC.includes("'" + id + "'") || SRC.includes("'#" + id + "'"), 'binding: ' + id);
  });
  assert.ok(SRC.includes('addIslandRun'), 'funkcja addIslandRun');
  assert.ok(SRC.includes('addPeninsulaRun'), 'funkcja addPeninsulaRun');
  i18n.setLang('pl');
  assert.equal(i18n.t('kt.runIsland'), 'Wyspa');
  assert.match(i18n.t('kt.warn.islandAisle'), /przejście/);
  assert.ok(i18n.t('kt.warn.islandAisle').includes('{req}'));
  assert.equal(i18n.t('dec.hoker'), 'Hoker barowy');
  i18n.setLang('en');
  assert.equal(i18n.t('kt.runIsland'), 'Island');
  assert.equal(i18n.t('dec.okapWyspowy'), 'Island hood');
  i18n.setLang('pl');
  const i18nSrc = fs.readFileSync(new URL('../../public/js/i18n.js', import.meta.url), 'utf8');
  assert.ok(i18nSrc.includes("'kt.islandOverhang': 'Przedłużenie blatu (hokery)'"));
  assert.ok(i18nSrc.includes("'kt.islandOverhang': 'Countertop overhang (stools)'"));
});

test('S236f (S236b): U + wyspa — monolit L/U i blat wyspy są niezależne (wstawianie wyspy nie kasuje U, ponowne U nie kasuje wyspy)', () => {
  setup(5400, 4200);
  store.setRoom({ width: 5400, depth: 4200, height: 2600 });
  const it = (type, width, extra) => Object.assign({ id: store.newId('k'), type, width, height: 720, depth: 560 }, extra || {});
  const C128 = () => ({ id: store.newId('k'), type: 'corner-128', width: 1280, height: 720, depth: 600 });
  const TALL = () => ({ id: store.newId('k'), type: 'tall-oven', width: 600, height: 2100, depth: 560, agdConfig: 'oven+microwave' });
  kitchen.setKitchenRun({ id: 'rL', wall: 'left', wallLength: 4160, offset: 0, upperOffset: 0, alignEnd: false, ceilingHeight: 2600, items: [C128(), it('sink', 600), it('drawers', 600)] });
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const back = kitchen.addKitchenRun({ wall: 'back' }); back.id = 'rB';
  back.items.push(it('drawers', 600), it('base-door', 600), it('base-door', 600), it('base-door', 600), it('base-door', 600), it('base-door', 600), it('base-door', 560));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const right = kitchen.addKitchenRun({ wall: 'right' }); right.id = 'rR';
  right.items.push(it('base-door', 600), it('base-door', 600), TALL(), C128());
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const tops = () => groupsOf((g) => g.kitchenRun && g.kitchenPart === 'countertop');
  const uTop = () => tops().filter((g) => g.kitchenMonolith && !g.kitchenIslandTop);
  const iTop = () => tops().filter((g) => g.kitchenIslandTop);
  assert.equal(uTop().length, 1, 'po wstawieniu U: 1 monolit U');
  const uGid = uTop()[0].id;
  // wstaw wyspę — monolit U musi zostać
  const isl = kitchen.addIslandRun({});
  isl.id = 'rI'; isl.wallLength = 2400;
  isl.items.push(it('base-door', 600), it('base-door', 600), it('drawers', 600), it('base-door', 600));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  assert.equal(uTop().length, 1, 'po wstawieniu wyspy: monolit U nadal istnieje');
  assert.equal(uTop()[0].id, uGid, 'grupa monolitu U nie została usunięta/przebudowana');
  assert.equal(iTop().length, 1, 'blat wyspy istnieje');
  assert.ok(elsOf((e) => e.groupId === uGid && e.isCountertop), 'element blatu U istnieje');
  const iGid = iTop()[0].id;
  assert.equal(topElOf(iTop()[0]).width, 2400);
  // ponowne wstawienie ciągu U (prawy) — blat wyspy musi zostać, monolit U odtworzony
  kitchen.setActiveKitchenRun('rR');
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  assert.equal(iTop().length, 1, 'po ponownym wstawieniu U: blat wyspy nadal istnieje');
  assert.equal(iTop()[0].id, iGid, 'grupa blatu wyspy nie została skasowana');
  assert.equal(uTop().length, 1, 'po ponownym wstawieniu U: monolit U nadal istnieje');
  assert.equal(topElOf(iTop()[0]).width, 2400);
  assert.ok(elsOf((e) => e.groupId === iTop()[0].id && e.isCountertop), 'element blatu wyspy istnieje');
});
