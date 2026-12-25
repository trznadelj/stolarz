// S290: Garaż — uwagi z przycisku Uwaga (25.12 wieczorem):
// 160304-7c64 (stelaż na opony niski, nad bramą), 160319-21e9 (szafka z boku), 160341-3484 (tablica narzędziowa),
// 160401-b029 (bez opon na podłodze, szafka na całą wysokość).
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as THREE from 'three';
import { applianceGroup } from '../../public/js/appliances.js';
import * as decorations from '../../public/js/decorations.js';
import * as cm from '../../public/js/cabinet-model.js';
import { ROOM_PRESETS, ROOM_FURNISH, ROOM_OPENINGS } from '../../public/js/rooms-data.js';

const dec = (id) => decorations.decorationById(id);
const roomOf = (name) => ROOM_PRESETS.find((p) => p.name === name);
const byDec = (id) => (ROOM_FURNISH['Garaż'] || []).filter((f) => f && f.dec === id);

function geomOf(el) {
  const g = new THREE.Group();
  applianceGroup(el, g);
  g.updateMatrixWorld(true);
  return g;
}

test('S290 Garaż (160304-7c64): stelaż na opony — 1 opona wysokości, nad bramą, poza strefą otwarcia', () => {
  const room = roomOf('Garaż');
  const rack = byDec('stojak-opony-sufit')[0];
  assert.ok(rack, 'stelaż sufitowy w Garażu');
  const d = dec('stojak-opony-sufit');
  assert.equal(d.hanging, true, 'montaż do sufitu (hanging)');
  assert.ok(d.height <= 220, 'niski stelaż (na 1 oponę wysokości): ' + d.height);
  // geometria: 4 opony w jednej warstwie (1 poziom), nic nad sufitem, nic poza gabarytem
  const g = geomOf({ appliance: d.proc, width: d.width, height: d.height, depth: d.depth, materialId: 'm-grey18' });
  const tireY = [];
  g.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.type === 'TorusGeometry') tireY.push(o.position.y); });
  assert.equal(tireY.length, 4, '4 opony w rzędzie');
  assert.equal(new Set(tireY.map((y) => Math.round(y))).size, 1, 'jedna warstwa opon (bez drugiego poziomu)');
  const bb = new THREE.Box3().setFromObject(g);
  assert.ok(bb.max.y <= 1, 'nic nad sufitem: ' + bb.max.y);
  assert.ok(bb.min.y >= -d.height - 1, 'wysokość stelaża: ' + Math.round(bb.min.y));
  assert.ok(bb.max.x - bb.min.x <= d.width + 1 && bb.max.z - bb.min.z <= d.depth + 1, 'geometria w gabarycie dekoracji');
  // zawieszony nad bramą garażową: przy ścianie frontowej, na środku otworu bramy
  const door = ROOM_OPENINGS['Garaż'].find((o) => o.type === 'garage');
  assert.ok(door && door.wall === 'front', 'brama na ścianie frontowej');
  const doorCx = (door.pos - 0.5) * room.w;
  const box = { x0: rack.x - d.width / 2, x1: rack.x + d.width / 2, z0: rack.z - d.depth / 2, z1: rack.z + d.depth / 2 };
  assert.ok(box.x0 >= doorCx - 1300 && box.x1 <= doorCx + 1300, 'stelaż nad otworem bramy (x): ' + JSON.stringify(box));
  assert.ok(box.z1 <= room.d / 2 - 20 && box.z0 > 0, 'przy ścianie frontowej (z): ' + JSON.stringify(box));
  // strefa otwarcia bramy: otwór 2600 × 2200 (y 0..2200) oraz panele otwartej bramy segmentowej
  // leżące poziomo pod sufitem na wysokości 2347–2393 mm (garage-door.js: yTop = doorH + 170, grubość 46)
  const bottomY = room.h - d.height;
  assert.ok(bottomY > 2200, 'spód stelaża ponad otworem bramy (2200): ' + bottomY);
  assert.ok(bottomY >= 2393, 'spód stelaża ponad panelami otwartej bramy (2393): ' + bottomY);
  assert.ok(rack.y == null || rack.y === 0, 'wysokość liczona od sufitu (brak ręcznego y)');
});

test('S290 Garaż (160401-b029): brak stojaka na opony na podłodze — opony tylko pod sufitem', () => {
  const gr = ROOM_FURNISH['Garaż'];
  assert.equal(gr.filter((f) => f.dec === 'stojak-na-opony').length, 0, 'stojak na podłodze usunięty');
  assert.equal(gr.filter((f) => f.dec === 'stojak-opony-sufit').length, 1, 'jeden stelaż — pod sufitem');
  const racks = gr.filter((f) => /opony/.test(f.dec || ''));
  assert.deepEqual(racks.map((f) => f.dec), ['stojak-opony-sufit'], 'tylko stelaż sufitowy (nad bramą)');
});

test('S290 Garaż (160319-21e9 + 160401-b029): szafka przy lewej ścianie na całą wysokość (do sufitu)', () => {
  const room = roomOf('Garaż');
  const gr = ROOM_FURNISH['Garaż'];
  const black = gr.find((f) => f.cabinet && f.cabinet.materialId === 'm-anthracite18');
  assert.ok(black, 'czarna szafka (antracyt) w Garażu');
  assert.ok(black.cabinet.height >= room.h - 40, 'na całą wysokość: ' + black.cabinet.height);
  assert.ok(black.cabinet.height <= room.h - 10, '20–40 mm pod sufitem: ' + black.cabinet.height);
  assert.equal(black.y || 0, 0, 'stoi na podłodze');
  // pełna wysokość nie jest jednym skrzydłem 2,5 m: 2 rzędy skrzydeł (góra/dół) w każdym pionie
  const cfg = cm.normalizeCabinetConfig(black.cabinet);
  const lay = cm.computeCabinetLayout(cfg);
  // S316 (uwaga 20251225-203425-0b23): bez cokołu/blendy przy podłodze — dolne skrzydła schodzą do podłogi
  assert.ok(black.cabinet.plinth && black.cabinet.plinth.enabled === false, 'bez cokołu (blenda przy podłodze)');
  assert.equal(lay.plinthH, 0, 'brak cokołu w układzie (plinthH = 0)');
  assert.deepEqual(lay.warnings, [], 'bez ostrzeżeń układu: ' + JSON.stringify(lay.warnings));
  assert.equal(cfg.doors.perSection[0].rows, 2, '2 rzędy skrzydeł');
  const upper = lay.doors.filter((d) => d.row === 0);
  const lower = lay.doors.filter((d) => d.row === 1);
  assert.equal(upper.length, 2, '2 górne skrzydła');
  assert.equal(lower.length, 2, '2 dolne skrzydła');
  lower.forEach((d) => assert.ok(d.y - d.h / 2 <= 8, 'dolne skrzydła przy podłodze (bez cokołu): ' + Math.round(d.y - d.h / 2)));
  upper.forEach((d) => assert.ok(d.y + d.h / 2 >= black.cabinet.height - 5, 'górne skrzydła pod wieńcem: ' + Math.round(d.y + d.h / 2)));
  // przy lewej ścianie (front +X), w granicach pokoju
  const leftFace = -room.w / 2 + 20;
  assert.ok(Math.abs((black.x - black.cabinet.depth / 2) - leftFace) <= 5, 'szafka przy lewej ścianie: ' + Math.round(black.x - black.cabinet.depth / 2 - leftFace) + ' mm');
  const cabZ0 = black.z - black.cabinet.width / 2, cabZ1 = black.z + black.cabinet.width / 2;
  assert.ok(cabZ0 >= -room.d / 2 + 20 && cabZ1 <= room.d / 2 - 20, 'szafka w granicach pokoju');
  // skrzydła otwierają się w pełni (DRC, audyt s279): odsunięta od stołu warsztatowego i od drzwi bocznych
  const table = gr.find((f) => f.kind === 'stol');
  const tableZ1 = table.z + table.overrides.depth / 2;
  assert.ok(cabZ0 >= tableZ1 + 100, 'szafka odsunięta od stołu warsztatowego: ' + Math.round(cabZ0 - tableZ1) + ' mm');
  const door = ROOM_OPENINGS['Garaż'].find((o) => o.type === 'door' && o.wall === 'left');
  const doorZ0 = (door.pos - 0.5) * room.d - 450;
  assert.ok(cabZ1 <= doorZ0 - 200, 'szafka nie zastawia drzwi bocznych: ' + Math.round(doorZ0 - cabZ1) + ' mm');
});

test('S290 Garaż (160341-3484): tablica narzędziowa czarna, perforowana, z czerwonymi akcesoriami', () => {
  const gr = ROOM_FURNISH['Garaż'];
  const tb = gr.find((f) => f.dec === 'tablica-narzedzi');
  assert.ok(tb, 'tablica narzędziowa w Garażu');
  const d = dec('tablica-narzedzi');
  assert.equal(d.proc, 'toolboard', 'dekoracja proceduralna toolboard');
  const g = geomOf({ appliance: 'toolboard', width: d.width, height: d.height, depth: d.depth });
  let boardMesh = null, holes = null, red = 0, acc = 0, tools = 0, steel = 0;
  g.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData.pegboardBoard) boardMesh = o;
    if (o.userData.pegboardHoles) holes = o;
    if (o.userData.pegboardAccessory) acc++;
    if (o.userData.pegboardTool) tools++;
    if (o.material && o.material.color) {
      const c = o.material.color;
      const isRed = c.r > 0.45 && c.g < 0.35 && c.b < 0.35;
      if (isRed) red++;
      if (o.material.metalness > 0.6 && !isRed) steel++; // stalowe narzędzia (klucze, trzpienie, głowica młotka)
    }
  });
  // czarna tablica
  assert.ok(boardMesh, 'panel tablicy');
  const bc = boardMesh.material.color;
  assert.ok(Math.max(bc.r, bc.g, bc.b) < 0.25, 'tablica czarna (ciemna): ' + bc.getHexString());
  // siatka otworów — jedna scalona geometria (dużo okręgów), ciemniejsza od tablicy
  assert.ok(holes, 'siatka otworów (scalona geometria)');
  assert.ok(holes.geometry.attributes.position.count >= 300, 'dużo otworów: ' + holes.geometry.attributes.position.count);
  const hc = holes.material.color;
  assert.ok(Math.max(hc.r, hc.g, hc.b) < 0.08, 'otwory czarne: ' + hc.getHexString());
  const holeBb = new THREE.Box3().setFromObject(holes);
  assert.ok(holeBb.min.x < -300 && holeBb.max.x > 300, 'siatka otworów na całej szerokości: ' + Math.round(holeBb.min.x) + '..' + Math.round(holeBb.max.x));
  assert.ok(holeBb.min.y > 50 && holeBb.max.y < d.height - 50, 'siatka otworów na całej wysokości: ' + Math.round(holeBb.min.y) + '..' + Math.round(holeBb.max.y));
  // czerwone akcesoria/wieszaki + stalowe narzędzia
  assert.ok(red >= 8, 'czerwone akcesoria/wieszaki (meshe): ' + red);
  assert.ok(acc >= 12, 'akcesoria — kołki, listwy, haki: ' + acc);
  assert.ok(tools >= 15, 'narzędzia na tablicy: ' + tools);
  assert.ok(steel >= 8, 'stalowe narzędzia: ' + steel);
  // w gabarycie dekoracji (haki mogą wystawać do przodu)
  const bb = new THREE.Box3().setFromObject(g);
  assert.ok(bb.min.y >= -1 && bb.max.y <= d.height + 1, 'wysokość tablicy: ' + Math.round(bb.min.y) + '..' + Math.round(bb.max.y));
  assert.ok(bb.max.x - bb.min.x <= d.width + 20, 'szerokość tablicy: ' + Math.round(bb.max.x - bb.min.x));
  assert.ok(bb.min.z >= -d.depth / 2 - 5, 'tył tablicy przy ścianie');
});
