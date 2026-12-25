// S255c: Garaż — bez zlewu (decyzja klienta) + stelaż metalowy pod sufitem z oponami;
// Sypialnia — komoda z ciągłym blatem (zakryte boki), łączeniem na mimośród i wpuszczanymi frontami szuflad.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as decorations from '../../public/js/decorations.js';
import * as templates from '../../public/js/templates.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { ROOM_FURNISH, ROOM_PRESETS } from '../../public/js/rooms-data.js';

const dec = (id) => decorations.decorationById(id);
const roomOf = (name) => ROOM_PRESETS.find((p) => p.name === name);
function aabb(f, w, d) {
  const r = ((f.ry || 0) * Math.PI) / 180;
  const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
  const hx = c * w / 2 + s * d / 2, hz = s * w / 2 + c * d / 2;
  return { x0: f.x - hx, x1: f.x + hx, z0: f.z - hz, z1: f.z + hz };
}

test('S255c Garaż: zlewu nie ma, czarna szafka zostaje na podłodze przy ścianie', () => {
  const gr = ROOM_FURNISH['Garaż'];
  assert.equal(gr.filter((f) => f.dec === 'zlew').length, 0, 'brak zlewu w Garażu');
  const black = gr.find((f) => f.cabinet && f.cabinet.materialId === 'm-anthracite18');
  assert.ok(black, 'czarna szafka (antracyt) nadal w Garażu');
  assert.equal(black.y || 0, 0, 'szafka stoi na podłodze (y=0)');
  assert.notEqual(black.cabinet.type, 'wiszaca', 'nie jest wisząca');
  const room = roomOf('Garaż');
  const leftFace = -room.w / 2 + 20;
  const cab = aabb(black, black.cabinet.width, black.cabinet.depth);
  assert.ok(Math.abs(cab.x0 - leftFace) <= 5, 'szafka przy lewej ścianie: ' + Math.round(cab.x0 - leftFace) + ' mm');
});

test('S255c/S290 Garaż: stelaż metalowy pod sufitem z oponami (4 opony, 1 poziom)', () => {
  const gr = ROOM_FURNISH['Garaż'];
  const rack = gr.find((f) => f.dec === 'stojak-opony-sufit');
  const d = dec('stojak-opony-sufit');
  assert.ok(rack && d, 'stelaż sufitowy na opony w Garażu i w katalogu dekoracji');
  assert.equal(d.proc, 'tire-rack-ceiling', 'proceduralny stelaż sufitowy');
  assert.equal(d.hanging, true, 'montowany do sufitu (hanging)');
  assert.equal(rack.y == null || rack.y === 0, true, 'wysokość z sufitu (brak ręcznego y)');
  const room = roomOf('Garaż');
  const box = aabb(rack, d.width, d.depth);
  assert.ok(box.x0 >= -room.w / 2 + 20 && box.x1 <= room.w / 2 - 20 && box.z0 >= -room.d / 2 + 20 && box.z1 <= room.d / 2 - 20, 'stelaż w granicach Garażu');
  assert.ok(d.height <= room.h - 100, 'stelaż nie sięga podłogi: ' + d.height + ' < ' + room.h);
  // geometria: rama metalowa + opony (TorusGeometry), wszystko poniżej sufitu (lokalnie y=0 = sufit)
  const g = new THREE.Group();
  applianceGroup({ appliance: d.proc, width: d.width, height: d.height, depth: d.depth, materialId: 'm-grey18' }, g);
  g.updateMatrixWorld(true);
  let tires = 0, meshes = 0;
  g.traverse((o) => { if (o.isMesh) { meshes++; if (o.geometry && o.geometry.type === 'TorusGeometry') tires++; } });
  assert.ok(tires >= 4 && tires <= 8, 'na stelażu 4–8 opon: ' + tires);
  // S290 (uwaga 20261225-160304-7c64): 1 poziom — 4 opony w jednym rzędzie (stelaż niski, na 1 oponę wysokości)
  assert.equal(tires, 4, '4 opony (1 rząd × 1 warstwa)');
  assert.ok(meshes > tires, 'rama metalowa + opony');
  // wszystkie opony w jednej warstwie (ten sam środek Y) — brak drugiego poziomu
  const tireY = [];
  g.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.type === 'TorusGeometry') tireY.push(Math.round(o.position.y)); });
  assert.equal(new Set(tireY).size, 1, 'jedna warstwa opon: ' + tireY.join(', '));
  assert.ok(d.height <= 220, 'niski stelaż (na 1 oponę wysokości): ' + d.height);
  const bb = new THREE.Box3().setFromObject(g);
  assert.ok(bb.max.y <= 1, 'nic nie wystaje nad sufit: ' + bb.max.y);
  assert.ok(bb.min.y >= -d.height - 1, 'stelaż nie głębszy niż wysokość: ' + Math.round(bb.min.y));
  assert.ok(bb.max.x - bb.min.x <= d.width + 1 && bb.max.z - bb.min.z <= d.depth + 1, 'geometria w gabarycie dekoracji');
});

test('S255c Sypialnia: komoda — ciągły blat (zakryte boki), mimośród na górze, szuflady inset', () => {
  resetStore(store);
  const list = ROOM_FURNISH['Sypialnia'];
  const f = list.find((x) => x.kind === 'komoda');
  assert.ok(f, 'komoda w Sypialni');
  assert.ok(f.overrides && f.overrides.topOverlap === 'top', 'blat nakładany na całą szerokość (topOverlap: top)');
  assert.equal(f.overrides.connectionTop, 'eccentric', 'łączenie blatu na mimośród');
  assert.equal(f.overrides.drawerMount, 'inset', 'szuflady z frontami wpuszczonymi');
  const tpl = templates.getTemplate('komoda');
  const els = templates.generateFor('komoda', Object.assign({}, tpl.defaults, f.overrides, { materialId: f.material }));
  const top = els.find((e) => e.type === 'panel' && /Wierzch|Top/i.test(e.name || ''));
  assert.ok(top, 'panel blatu');
  assert.equal(top.width, tpl.defaults.width, 'blat ciągły na pełną szerokość korpusu: ' + top.width);
  const side = els.find((e) => e.type === 'panel' && /Bok lewy|Left side/i.test(e.name || ''));
  assert.ok(side, 'bok korpusu');
  const sideTop = side.transform.y + side.height / 2;
  const topBottom = top.transform.y - (top.thickness || 18) / 2;
  assert.ok(topBottom >= sideTop - 0.5, 'blat leży na bokach (niewidoczne krawędzie boków): ' + Math.round(topBottom) + ' >= ' + Math.round(sideTop));
  const ecc = els.filter((e) => e.type === 'eccentric');
  assert.ok(ecc.length >= 4, 'mimośrody łączące blat (4 narożniki): ' + ecc.length);
  const topFixes = els.filter((e) => (e.type === 'eccentric' || e.type === 'confirmat') && e.transform.y >= topBottom - 30);
  assert.ok(topFixes.length >= 4 && topFixes.every((e) => e.type === 'eccentric'), 'góra wyłącznie na mimośrodach (bez widocznych konfirmatów)');
  const drawers = els.filter((e) => e.type === 'drawer');
  assert.ok(drawers.length >= 3, 'szuflady komody: ' + drawers.length);
  drawers.forEach((dr) => {
    assert.equal(dr.drawerMount, 'inset', 'front szuflady wpuszczony: ' + dr.name);
    assert.ok(dr.mountGap > 0, 'szczelina montażowa wpuszczenia: ' + dr.mountGap);
    const frontFace = dr.transform.z + (dr.frontThickness || 18);
    assert.ok(frontFace <= tpl.defaults.depth / 2 + 1, 'lico frontu nie wystaje przed korpus: ' + Math.round(frontFace));
    assert.ok(dr.width < tpl.defaults.width - 20, 'front w świetle korpusu (nie nakładany): ' + dr.width);
  });
});
