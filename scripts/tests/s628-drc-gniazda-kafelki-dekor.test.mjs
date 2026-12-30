// S628: DRC — gniazdka na meblach/otworach, kafelki poza zabudową, dekoracje na blacie (kolizje między sobą i ze zlewem/płytą).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as drc from '../../public/js/drc.js';
import { elementGroups } from '../../scripts/tests/stubs/scene-stub.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const bx = (x0, x1, y0, y1, z0, z1) => ({ min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 } });

function putBox(el, b) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z), new THREE.MeshBasicMaterial());
  m.position.set((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2);
  g.add(m);
  elementGroups.set(el.id, g);
}
function setup() {
  resetStore(store); i18n.setLang('pl');
  elementGroups.clear();
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  store.state.name = 'S628';
  store.state.elements = [];
  if (typeof store.setWallBand === 'function') store.setWallBand({ enabled: false, height: 1200, color: '#a8c8d8' });
}

test('S628-1: gniazdka nachodzące na mebel — helper + DRC (kod socket_on_furniture) i na otwór (socket_on_opening)', () => {
  const socketEl = { id: 'sock1', type: 'appliance', appliance: 'socket', name: 'Gniazdko' };
  const cabEl = { id: 'cab1', type: 'panel', name: 'Bok lewy', groupId: 'g1' };
  const farEl = { id: 'far1', type: 'panel', name: 'Półka', groupId: 'g1' };
  const hits = drc.socketFurnitureClashes([{ el: socketEl, b: bx(0, 80, 1000, 1080, -1750, -1738) }], [{ el: cabEl, b: bx(-10, 100, 900, 1600, -1750, -1200) }, { el: farEl, b: bx(1500, 1800, 0, 800, 0, 500) }]);
  assert.equal(hits.length, 1, 'jedno trafienie gniazdko × mebel');
  assert.equal(hits[0].furniture.id, 'cab1');
  assert.equal(drc.socketFurnitureClashes([{ el: socketEl, b: bx(0, 80, 1000, 1080, 0, 12) }], [{ el: cabEl, b: bx(200, 400, 0, 800, 0, 400) }]).length, 0, 'brak kolizji gdy gniazdko obok mebla');

  // integracja runDRC: gniazdko w bryle szafki
  setup();
  const sock = { id: 's1', type: 'appliance', appliance: 'socket', name: 'Gniazdko', width: 80, height: 80, depth: 12, materialId: 'm-white18', grain: 0, transform: { x: 0, y: 1040, z: -1750, rx: 0, ry: 0, rz: 0 } };
  const panel = { id: 'p1', type: 'panel', name: 'Bok lewy', width: 400, height: 800, thickness: 18, materialId: 'm-white18', grain: 0, transform: { x: 0, y: 1300, z: -1400, rx: 0, ry: 0, rz: 0 }, groupId: 'g1' };
  store.state.elements = [sock, panel];
  store.state.groups = [{ id: 'g1', name: 'Szafka Gniazdo', memberIds: ['p1'] }];
  putBox(sock, bx(-40, 40, 1000, 1080, -1750, -1738));
  putBox(panel, bx(-10, 10, 900, 1700, -1750, -1150));
  let issues = drc.runDRC();
  let hit = issues.find((i) => i.code === 'socket_on_furniture');
  assert.ok(hit, 'DRC: socket_on_furniture');
  assert.equal(hit.elId, 's1', 'podświetlenie gniazdka (elId)');
  assert.equal(hit.kind, 'warning');
  assert.ok(hit.text.includes('Gniazdko') && hit.text.includes('Szafka Gniazdo'), 'tekst z nazwami: ' + hit.text);

  // gniazdko na otworze okna (kod socket_on_opening)
  setup();
  store.setOpenings([{ id: 'o1', type: 'window', wall: 'back', pos: 0.5, w: 1200, h: 1400, sill: 800 }]);
  const sock2 = { id: 's2', type: 'appliance', appliance: 'socket', name: 'Gniazdko', width: 80, height: 80, depth: 12, materialId: 'm-white18', grain: 0, transform: { x: 0, y: 1100, z: -1750, rx: 0, ry: 0, rz: 0 } };
  store.state.elements = [sock2];
  putBox(sock2, bx(-40, 40, 1060, 1140, -1750, -1738));
  issues = drc.runDRC();
  hit = issues.find((i) => i.code === 'socket_on_opening');
  assert.ok(hit, 'DRC: socket_on_opening (istniejąca reguła z kodem)');
  assert.equal(hit.elId, 's2');
});

test('S628-2: kafelki/pas płytek poza zabudową — helper + DRC (kod tiles_outside_cabinets)', () => {
  const room = { width: 4000, height: 2500, depth: 3500 };
  const band = { enabled: true, height: 1450, bottom: 860, walls: ['back'] };
  assert.equal(drc.tilesOutsideCabinets(band, room, []).length, 1, 'pas na ścianie bez szafek → ostrzeżenie');
  assert.equal(drc.tilesOutsideCabinets(band, room, [{ el: { type: 'panel', name: 'Bok' }, b: bx(-600, 600, 0, 900, -1750, -1170) }]).length, 0, 'szafka dolna przy ścianie = zabudowa');
  assert.equal(drc.tilesOutsideCabinets(band, room, [{ el: { type: 'panel', name: 'Bok' }, b: bx(1400, 1800, 0, 900, -1750, -1170) }]).length, 0, 'zabudowa w innym miejscu ściany nadal pokrywa pas (pełna ściana)');
  const bandSpans = { enabled: true, height: 1450, bottom: 860, walls: ['back'], spans: { back: [1300, 1800] } };
  assert.equal(drc.tilesOutsideCabinets(bandSpans, room, [{ el: { type: 'panel', name: 'Bok' }, b: bx(-600, 600, 0, 900, -1750, -1170) }]).length, 1, 'płytki w zakresie spans poza szafkami');
  assert.equal(drc.tilesOutsideCabinets(bandSpans, room, [{ el: { type: 'panel', name: 'Bok' }, b: bx(1300, 1800, 0, 900, -1750, -1170) }]).length, 0, 'płytki w zakresie szafek');
  const bandMulti = { enabled: true, height: 1450, walls: ['back', 'left'] };
  const resMulti = drc.tilesOutsideCabinets(bandMulti, room, [{ el: { type: 'panel', name: 'Bok' }, b: bx(-600, 600, 0, 900, -1750, -1170) }]);
  assert.deepEqual(resMulti.map((x) => x.wall), ['left'], 'ściana lewa bez zabudowy');
  // dysabled → brak
  assert.equal(drc.tilesOutsideCabinets({ enabled: false, height: 1200 }, room, []).length, 0);
  // integracja runDRC
  setup();
  store.setWallBand({ enabled: true, height: 1450, bottom: 860, color: '#a8c8d8', walls: ['left'] });
  const issues = drc.runDRC();
  const hit = issues.find((i) => i.code === 'tiles_outside_cabinets');
  assert.ok(hit, 'DRC: tiles_outside_cabinets');
  assert.equal(hit.kind, 'warning');
  assert.ok(hit.text.includes(i18n.t('drc.wall.left')), 'tekst ze ścianą lewą: ' + hit.text);
  // ściana z zabudową → brak ostrzeżenia
  setup();
  store.setWallBand({ enabled: true, height: 1450, bottom: 860, color: '#a8c8d8', walls: ['back'] });
  const cab = { id: 'c1', type: 'panel', name: 'Bok szafki', width: 600, height: 900, thickness: 18, materialId: 'm-white18', grain: 0, transform: { x: 0, y: 450, z: -1600, rx: 0, ry: 0, rz: 0 }, groupId: 'g-k' };
  store.state.elements = [cab];
  store.state.groups = [{ id: 'g-k', name: 'Kuchnia' }];
  putBox(cab, bx(-300, 300, 0, 900, -1750, -1300));
  assert.ok(!drc.runDRC().some((i) => i.code === 'tiles_outside_cabinets'), 'brak ostrzeżenia gdy szafka jest przy ścianie');
});

test('S628-3: dekoracje na blacie — kolizje między sobą i ze zlewem/płytą (kody decor_counter_overlap, decor_on_sink_hob)', () => {
  const counter = { el: { id: 'ct', type: 'panel', name: 'Blat kuchenny', isCountertop: true }, b: bx(-1000, 1000, 882, 900, -300, 300) };
  const d1 = { el: { id: 'd1', type: 'appliance', appliance: 'vase', name: 'Wazon' }, b: bx(-100, 0, 900, 1200, -50, 50) };
  const d2 = { el: { id: 'd2', type: 'appliance', appliance: 'bottle', name: 'Butelka' }, b: bx(-60, 20, 900, 1150, -20, 40) };
  const d3 = { el: { id: 'd3', type: 'appliance', appliance: 'bowl', name: 'Miska' }, b: bx(500, 700, 900, 1000, 100, 250) };
  let hits = drc.decorCounterClashes([d1, d2, d3], [counter], []);
  assert.equal(hits.length, 1, 'jedna kolizja dekor-dekor na blacie');
  assert.equal(hits[0].kind, 'decor');
  assert.equal(hits[0].a.id, 'd1'); assert.equal(hits[0].b.id, 'd2');
  assert.equal(drc.decorCounterClashes([d1, d3], [counter], []).length, 0, 'osobne miejsca na blacie bez kolizji');
  const dOff = { el: { id: 'off', type: 'appliance', appliance: 'vase', name: 'Wazon na podłodze' }, b: bx(-100, 0, 0, 300, -50, 50) };
  assert.equal(drc.decorCounterClashes([d1, dOff], [counter], []).length, 0, 'dekoracja na podłodze nie liczy się do blatu');
  const sink = { el: { id: 'sink', type: 'appliance', appliance: 'sink', name: 'Zlew' }, b: bx(450, 750, 880, 920, 80, 280) };
  hits = drc.decorCounterClashes([d3], [counter], [sink]);
  assert.ok(hits.some((h) => h.kind === 'appliance' && h.b.id === 'sink'), 'dekoracja nachodząca na zlew');
  assert.equal(drc.decorCounterClashes([d1], [counter], [sink]).length, 0, 'wazon z dala od zlewu');

  // integracja runDRC (mock brył w elementGroups)
  setup();
  const ct = { id: 'ct', type: 'panel', name: 'Blat', isCountertop: true, width: 2000, height: 600, thickness: 18, materialId: 'm-white18', grain: 0, transform: { x: 0, y: 891, z: 0, rx: -Math.PI / 2, ry: 0, rz: 0 }, groupId: 'gk' };
  const v1 = { id: 'v1', type: 'appliance', appliance: 'vase', name: 'Wazon', width: 100, height: 300, depth: 100, materialId: 'm-white18', grain: 0, transform: { x: -50, y: 1050, z: 0, rx: 0, ry: 0, rz: 0 } };
  const v2 = { id: 'v2', type: 'appliance', appliance: 'bottle', name: 'Butelka', width: 80, height: 250, depth: 60, materialId: 'm-white18', grain: 0, transform: { x: -20, y: 1025, z: 10, rx: 0, ry: 0, rz: 0 } };
  store.state.elements = [ct, v1, v2];
  store.state.groups = [{ id: 'gk', name: 'Kuchnia' }];
  putBox(ct, bx(-1000, 1000, 882, 900, -300, 300));
  putBox(v1, bx(-100, 0, 900, 1200, -50, 50));
  putBox(v2, bx(-60, 20, 900, 1150, -20, 40));
  const issues = drc.runDRC();
  const hit = issues.find((i) => i.code === 'decor_counter_overlap');
  assert.ok(hit, 'DRC: decor_counter_overlap');
  assert.equal(hit.kind, 'warning');
  assert.equal(hit.elId, 'v1');
  assert.ok(hit.text.includes('Wazon') && hit.text.includes('Butelka'));
});

test('S628-4: kody w źródle DRC, i18n PL/EN i klucze ścian', () => {
  const src = read('public/js/drc.js');
  for (const code of ['socket_on_furniture', 'socket_on_opening', 'socket_on_door', 'tiles_outside_cabinets', 'decor_counter_overlap', 'decor_on_sink_hob']) {
    assert.ok(src.includes("'" + code + "'"), 'kod DRC w źródle: ' + code);
  }
  assert.ok(src.includes('socketFurnitureClashes') && src.includes('tilesOutsideCabinets') && src.includes('decorCounterClashes'));
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  for (const k of ['drc.socketOnFurniture', 'drc.tilesOutside', 'drc.decorCounterOverlap', 'drc.decorOnSinkHob', 'drc.wall.back', 'drc.wall.front', 'drc.wall.left', 'drc.wall.right']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'klucz PL/EN: ' + k);
  }
  assert.ok(i18n.tIn('drc.socketOnFurniture', 'pl').includes('Gniazdko'));
  assert.ok(i18n.tIn('drc.tilesOutside', 'en').length > 10);
});
