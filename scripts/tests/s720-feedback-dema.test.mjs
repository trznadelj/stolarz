// S720: feedback — (1) Kuchnia: talerze i miska z oliwkami rozsunięte na stole (bez kolizji), miska z oliwkami lepszy model;
// (2) Przedpokój: szafka 3-drzwiowa (3 skrzydła górne + 3 dolne zamiast 2 dużych blokujących środek).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as rooms from '../../public/js/rooms-data.js';
import * as decorations from '../../public/js/decorations.js';
import * as templates from '../../public/js/templates.js';
import { buildWowAppliance } from '../../public/js/wow-ceramics.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

test('S720 (1a): Kuchnia — talerze i miska z oliwkami nie nachodzą na siebie (bez kolizji na stole)', () => {
  const furn = rooms.ROOM_FURNISH['Kuchnia'];
  const table = furn.find((f) => f.kind === 'stol');
  assert.ok(table, 'stół w Kuchni');
  const tw = 1400, td = 800; // domyślne wymiary stołu (szablon stol)
  const decs = furn.filter((f) => f.dec && ['galaz-oliwna', 'kubek', 'talerze', 'miska-oliwki'].includes(f.dec));
  const boxes = decs.map((f) => {
    const d = decorations.decorationById(f.dec);
    assert.ok(d, 'dekoracja ' + f.dec);
    return { id: f.dec, x: f.x, z: f.z, w: d.width || 200, d: d.depth || 200, h: d.height || 100, y: f.y || 0 };
  });
  // 1) brak nachodzenia AABB między dekoracjami na stole (talerze kontra miska i reszta)
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
    const oz = Math.min(a.z + a.d / 2, b.z + b.d / 2) - Math.max(a.z - a.d / 2, b.z - b.d / 2);
    assert.ok(!(ox > 0 && oz > 0), a.id + ' i ' + b.id + ' nachodzą na siebie (' + Math.round(ox) + '×' + Math.round(oz) + ' mm)');
  }
  // 2) wszystkie mieszczą się na blacie stołu (x 450..1850, z 600..1400)
  for (const b of boxes) {
    assert.ok(b.x - b.w / 2 >= table.x - tw / 2 + 5 && b.x + b.w / 2 <= table.x + tw / 2 - 5, b.id + ': w granicach blatu X');
    assert.ok(b.z - b.d / 2 >= table.z - td / 2 + 5 && b.z + b.d / 2 <= table.z + td / 2 - 5, b.id + ': w granicach blatu Z');
    assert.equal(b.y, 750, b.id + ': na blacie (y=750)');
  }
  // 3) konkretne pozycje po korekcie: talerze i miska oddzielone
  const plates = boxes.find((b) => b.id === 'talerze'), bowl = boxes.find((b) => b.id === 'miska-oliwki');
  assert.ok(plates && bowl, 'talerze i miska-oliwki');
  const gapX = Math.max(0, Math.max(plates.x - plates.w / 2, bowl.x - bowl.w / 2) - Math.min(plates.x + plates.w / 2, bowl.x + bowl.w / 2));
  const gapZ = Math.max(0, Math.max(plates.z - plates.d / 2, bowl.z - bowl.d / 2) - Math.min(plates.z + plates.d / 2, bowl.z + bowl.d / 2));
  assert.ok(gapX >= 5 || gapZ >= 5, 'talerze i miska nie stykają się (odstęp ' + Math.round(Math.max(gapX, gapZ)) + ' mm)');
});

test('S720 (1b): miska z oliwkami — drobniejsze elipsoidalne oliwki w misce (lepszy model niż kule)', () => {
  const g = buildWowAppliance(THREE, { appliance: 'wow-bowl', fill: 'olives', width: 300, height: 130, depth: 300, color: '#d8c7ae' });
  const meshes = [];
  g.traverse((o) => { if (o.isMesh) meshes.push(o); });
  assert.ok(meshes.length >= 17, 'misa + oliwki (>=16 oliwek): ' + meshes.length);
  const olives = meshes.filter((m) => m.scale && Math.abs(m.scale.x - 1) > 0.01); // oliwki skalowane elipsoidalnie
  assert.ok(olives.length >= 14, 'oliwki elipsoidalne: ' + olives.length);
  for (const o of olives) {
    const s = o.geometry.parameters && o.geometry.parameters.radius;
    assert.ok(s <= 300 * 0.05, 'oliwka drobna (promień <= 15 mm), jest ' + s);
    const dist = Math.hypot(o.position.x, o.position.z);
    assert.ok(dist <= 300 * 0.28, 'oliwka w misce (promień ' + Math.round(dist) + ' mm)');
    assert.ok(o.position.y > 130 * 0.65 && o.position.y < 130 * 0.92, 'oliwka w misie (y=' + Math.round(o.position.y) + ')');
  }
});

test('S720 (2): Przedpokój — szafka 3-drzwiowa (3 górne + 3 dolne skrzydła ~395 mm zamiast 2 dużych ~591 mm)', () => {
  resetStore(store); i18n.setLang('pl');
  const hall = rooms.ROOM_FURNISH['Przedpokój'].find((f) => f.kind === 'szafka-przedpokoj');
  assert.ok(hall, 'szafka-przedpokoj w Przedpokoju');
  assert.equal(hall.overrides.doors, 3, 'dolne drzwi: 3');
  assert.equal(hall.overrides.topDoors, 3, 'górne drzwi: 3');
  const tp = templates.getTemplate('szafka-przedpokoj');
  const els = templates.generateFor('szafka-przedpokoj', Object.assign({}, tp.defaults, hall.overrides, { materialId: hall.material }));
  const doors = els.filter((e) => e.type === 'door');
  assert.equal(doors.length, 6, '3 drzwi dolne + 3 górne = 6 skrzydeł');
  const lower = doors.filter((d) => d.transform.y < 1000), upper = doors.filter((d) => d.transform.y >= 1000);
  assert.equal(lower.length, 3, '3 skrzydła dolnej szafki na buty');
  assert.equal(upper.length, 3, '3 skrzydła górnej szafki');
  for (const d of doors) {
    assert.ok(d.width < 450, 'skrzydło mniejsze niż 450 mm (było ~591): ' + Math.round(d.width));
    assert.ok(d.width > 350, 'skrzydło ~395 mm: ' + Math.round(d.width));
  }
  // skrzydła w każdym rzędzie nie nachodzą na siebie i mieszczą się w szerokości szafki 1200
  for (const band of [lower, upper]) {
    const sorted = band.slice().sort((a, b) => a.transform.x - b.transform.x);
    assert.ok(sorted[0].transform.x - sorted[0].width / 2 >= -600 + 2, 'lewe skrzydło w obrysie');
    assert.ok(sorted[2].transform.x + sorted[2].width / 2 <= 600 - 2, 'prawe skrzydło w obrysie');
    for (let i = 1; i < sorted.length; i++) {
      const prevR = sorted[i - 1].transform.x + sorted[i - 1].width / 2;
      const curL = sorted[i].transform.x - sorted[i].width / 2;
      assert.ok(curL >= prevR - 0.5, 'skrzydła nie nachodzą na siebie (odstęp ' + Math.round(curL - prevR) + ' mm)');
    }
    // środkowe skrzydło otwiera dostęp do środka (jest osobne, ~395 mm)
    assert.ok(sorted[1].transform.x > -50 && sorted[1].transform.x < 50, 'środkowe skrzydło na środku');
  }
  // szablon ogólny: doors: 2 bez zmian (2 skrzydła), doors: 4 → 4 skrzydła
  const els2 = templates.generateFor('szafka-przedpokoj', Object.assign({}, tp.defaults, { width: 1200, height: 2100, depth: 500, hookRail: true, materialId: 'm-sage18' }));
  assert.equal(els2.filter((e) => e.type === 'door').length, 4, 'domyślnie nadal 2+2 drzwi');
  const els4 = templates.generateFor('szafka-przedpokoj', Object.assign({}, tp.defaults, { width: 1200, height: 2100, depth: 500, hookRail: true, doors: 4, topDoors: 3, materialId: 'm-sage18' }));
  assert.equal(els4.filter((e) => e.type === 'door').length, 7, '4 dolne + 3 górne');
});
