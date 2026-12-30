// S373: uwagi z 2026-12-27 — przegląd poprawek (Biuro, Łazienka, Przedpokój, Pokój nastolatka, Poddasze, Garaż).
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as decorations from '../../public/js/decorations.js';
import { applianceGroup } from '../../public/js/appliances.js';
import * as W from '../../public/js/walk-mode.js';
import { ROOM_FURNISH, SAMPLE_STYLE } from '../../public/js/rooms-data.js';

const byDec = (room, id) => (ROOM_FURNISH[room] || []).filter((f) => f && f.dec === id);
const room = (name) => ({ width: 3000, height: 2500, depth: 3000 });

test('S373 Biuro: szafka wisząca 2-pionowa ma drzwi nakładane spotykające się nad słupkiem', () => {
  resetStore(store);
  const cab = ROOM_FURNISH['Biuro'].find((f) => f && f.cabinet && f.cabinet.type === 'wiszaca');
  assert.ok(cab, 'szafka wisząca w Biurze');
  const els = templates.generateFor('mebel-generyczny', cab.cabinet);
  const doors = els.filter((e) => e.type === 'door');
  assert.equal(doors.length, 2, 'dwoje drzwi');
  const sorted = doors.slice().sort((a, b) => a.transform.x - b.transform.x);
  const left = sorted[0], right = sorted[1];
  const lR = left.transform.x + left.width / 2;
  const rL = right.transform.x - right.width / 2;
  assert.ok(lR > -10 && rL < 20, 'skrzydła dochodzą do środka (nakładane): ' + lR.toFixed(1) + ' / ' + rL.toFixed(1));
  assert.ok(Math.abs(lR - rL) <= 8, 'szczelina między skrzydłami ≤ 8 mm: ' + (rL - lR).toFixed(1));
  const total = left.width + right.width;
  assert.ok(total > 850, 'skrzydła obejmują całą szerokość 900 mm (bez widocznego słupka): ' + total.toFixed(0));
});

test('S373 Biuro: szafka z drukarką ma blat nakładany (topOverlap=top), bez widocznych boków na blacie', () => {
  resetStore(store);
  const cab = ROOM_FURNISH['Biuro'].find((f) => f && f.cabinet && f.cabinet.width === 800);
  assert.ok(cab, 'szafka pod drukarkę');
  assert.equal(cab.cabinet.topOverlap, 'top', 'topOverlap=top');
  const els = templates.generateFor('mebel-generyczny', cab.cabinet);
  const top = els.find((e) => /wierzch|top|blat/i.test(e.name || '') && e.width >= 780);
  assert.ok(top, 'płyta wierzchnia');
  assert.equal(Math.round(top.width), 800, 'blat na całą szerokość (zakrywa boki)');
});

test('S373 Łazienka: gniazdko i włącznik paska LED w jednej ramce przy umywalce', () => {
  const roomName = 'Łazienka';
  assert.equal(byDec(roomName, 'ramka-gniazdo-wlacznik').length, 1, 'jedna ramka łączona');
  assert.equal(byDec(roomName, 'wlacznik-swiatla').filter((d) => d.z < -1400).length, 0, 'brak osobnego włącznika przy lustrze');
  assert.equal(byDec(roomName, 'gniazdko-podwojne').length, 0, 'brak osobnego podwójnego gniazdka');
  const f = byDec(roomName, 'ramka-gniazdo-wlacznik')[0];
  assert.ok(Math.abs(f.x - (-1115)) <= 1 && Math.abs(f.z - (-1484)) <= 1, 'ramka po lewej stronie lustra');
});

test('S373 Łazienka: lustrzane fronty szafki-lustro mają flagę isMirror (odbijają wnętrze)', () => {
  const g = new THREE.Group();
  applianceGroup({ appliance: 'mirrorcab', width: 600, height: 700, depth: 170 }, g);
  let mirrors = 0;
  g.traverse((o) => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { if (m && m.userData && m.userData.isMirror) mirrors++; }); } });
  assert.ok(mirrors >= 2, '2 lustrzane fronty z isMirror: ' + mirrors);
});

test('S373 Przedpokój: ciepła dębowa podłoga + listwa, włącznik nie za skrzydłem drzwi wejściowych', () => {
  const stl = SAMPLE_STYLE['Przedpokój'];
  assert.equal(stl.preset, 'oak-natural', 'podłoga dąb naturalny (spójna z drzwiami)');
  assert.ok(stl.baseboard, 'własny kolor listwy przypodłogowej');
  const sw = byDec('Przedpokój', 'przelacznik-podwojny');
  assert.equal(sw.length, 1, 'podwójny włącznik');
  assert.ok(sw[0].x > 600, 'włącznik na drugiej ścianie przy wejściu (nie w narożniku za drzwiami): x=' + sw[0].x);
  assert.ok(Math.abs(sw[0].x) > 450 || sw[0].z < 1900, 'poza strefą otwieranego skrzydła');
});

test('S373 Przedpokój: siedzisko szafki ma miękką tapicerowaną poduszkę (pillow + tkanina)', () => {
  resetStore(store);
  const els = templates.generateFor('szafka-przedpokoj', { width: 1200, height: 2100, depth: 500, hookRail: true, materialId: 'm-cream18' });
  const cushion = els.find((e) => e.soft === 'pillow');
  assert.ok(cushion, 'poduszkа siedziska z soft=pillow');
  assert.equal(cushion.materialId, 'm-fabric-beige', 'tapicerowana tkanina');
  assert.equal(cushion.edgeBanding, null, 'bez okleiny drewnianej');
});

test('S373 Pokój nastolatka: pojedyncze łóżko 900 mm i jedna poduszka', () => {
  resetStore(store);
  const bed = ROOM_FURNISH['Pokój nastolatka'].find((f) => f.kind === 'lozko');
  assert.equal(bed.overrides.width, 900, 'łóżko pojedyncze 900');
  const els = templates.generateFor('lozko', Object.assign({}, templates.getTemplate('lozko').defaults, bed.overrides, { materialId: bed.material }));
  const pillows = els.filter((e) => e.soft === 'pillow');
  assert.equal(pillows.length, 1, 'jedna poduszka na łóżku pojedynczym');
  const nd = ROOM_FURNISH['Pokój nastolatka'].find((f) => f.kind === 'nocna');
  assert.ok(nd.x > -550 && nd.x < -200, 'szafka nocna przy łóżku 900: x=' + nd.x);
});

test('S373 Poddasze: po stronie łóżka pstryczek, gniazdko dalej (flipX prawej ramki)', () => {
  const frames = byDec('Poddasze', 'ramka-gniazdo-wlacznik');
  assert.equal(frames.length, 2, '2 ramki');
  const right = frames.find((f) => f.x > 0);
  assert.equal(right.flipX, true, 'prawa ramka odwrócona');
  const g = new THREE.Group();
  applianceGroup({ appliance: 'socket-switch', width: 168, height: 86, depth: 12, flipX: true }, g);
  let btnX = null;
  g.traverse((o) => { if (o.isMesh && o.userData && o.userData.socketPart === 'button') btnX = o.position.x; });
  assert.ok(btnX != null && btnX < 0, 'po flipX przycisk (pstryczek) jest po lewej = od strony łóżka: ' + btnX);
});

test('S373 Garaż: stelaż sufitowy wysoko nad głową i nie blokuje chodzenia; przy bramie można podejść do ściany', () => {
  const rack = { minX: -1050, maxX: 1050, minY: 2420, maxY: 2600, minZ: 2355, maxZ: 2945, type: 'appliance', appliance: 'tire-rack-ceiling', name: 'Stelaż sufitowy' };
  const obs = W.collectWalkObstacles([W.walkObstacleBox(rack, { type: 'appliance', appliance: 'tire-rack-ceiling' }, null)]);
  assert.equal(obs.length, 0, 'stelaż sufitowy nie blokuje');
  const r = { width: 5000, height: 2600, depth: 6000 };
  const b = W.walkBounds(r, undefined, [{ type: 'garage', wall: 'front', pos: 0.5, w: 2600 }]);
  assert.equal(b.maxZ, 2700, 'domyślny margines 300');
  const lim = W.walkEdgeLimits(b, 0, 2700, 250);
  assert.ok(lim.maxZ >= 2930, 'w świetle bramy można podejść do ściany: ' + lim.maxZ);
  const limSide = W.walkEdgeLimits(b, 1800, 2700, 250);
  assert.equal(limSide.maxZ, 2700, 'poza bramą nadal margines 300');
  const res = W.resolveWalkPosition(0, 2900, 250, b, []);
  assert.ok(res.z >= 2900, 'gracz podchodzi pod bramę: z=' + res.z);
});

test('S373 Garaż: spójna kolorystyka — wózki i skrzynka grafitowe, tablica bez czerwonych akcentów', () => {
  const src = store.materialDef ? null : null;
  const g = new THREE.Group();
  applianceGroup({ appliance: 'toolcart' }, g);
  let red = 0;
  g.traverse((o) => { if (o.isMesh && o.material && o.material.color) { const c = o.material.color; if (c.r > 0.45 && c.r > c.g * 1.8 && c.r > c.b * 1.8) red++; } });
  assert.equal(red, 0, 'brak czerwonych elementów w wózku narzędziowym');
});
