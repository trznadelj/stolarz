// S523 (uwagi klienta 18:08–18:14):
// (1) Mieszkanie w bloku: pled na kanapie („ręcznik”) był współpłaszczyznowy z podłokietnikiem → z-fighting; przesunięty 1.5 mm poza lica.
// (2) Mieszkanie: szafka RTV miała mieszane kolory (wenge korpus + grafit blat/fronty) → jednolity grafit.
// (3) Przedpokój: „drzewo w szafie” = lustrzane skrzydło szafy odbijało okno z drzewem → bez lustra w szafie (lustro nad szafką na buty zostaje);
//     poprawa kontrastu: szałwiowe fronty (m-sage18) na jaśniejszej ścianie (#f3efe6), ciemniejsza listwa.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as cm from '../../public/js/cabinet-model.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { MIESZKANIE_FURNISH, ROOM_FURNISH, SAMPLE_STYLE } from '../../public/js/rooms-data.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APPL = read('public/js/appliances.js');
const ROOMS = read('public/js/rooms-data.js');
const lum = (hex) => { const n = parseInt(String(hex).replace('#', ''), 16); return ((n >> 16) & 255) * 0.2126 + ((n >> 8) & 255) * 0.7152 + (n & 255) * 0.0722; };

function boxesOf(group) {
  group.updateMatrixWorld(true);
  const out = [];
  group.traverse((o) => { if (!o.isMesh || !o.geometry) return; const b = new THREE.Box3().setFromObject(o); if (b.isEmpty()) return; const c = o.material && o.material.color ? o.material.color.getHex() : 0; out.push({ box: b, color: c }); });
  return out;
}

test('S523 (1): pled na kanapie (sofa3) nie jest współpłaszczyznowy z podłokietnikiem — brak z-fightingu', () => {
  store.setState(store.emptyState('t'));
  const g = new THREE.Group();
  applianceGroup({ appliance: 'sofa3', width: 2200, height: 850, depth: 950, materialId: 'm-white18' }, g);
  const boxes = boxesOf(g);
  const THROW = [0x4f5b45, 0x3f4a37];
  const throwBoxes = boxes.filter((b) => THROW.includes(b.color));
  const sofaBoxes = boxes.filter((b) => !THROW.includes(b.color));
  assert.equal(throwBoxes.length, 3, 'pled: góra + dwie płachty (przód/tył podłokietnika)');
  assert.ok(sofaBoxes.length >= 8, 'kanapa: siedziska, oparcia, podłokietniki, podstawa');
  // brak par (pled, element kanapy) z pokrywającą się płaszczyzną (|lica A − lica B| < 0.4 mm) i nakładaniem w pozostałych osiach > 2 mm
  const faces = (b, ax) => ax === 0 ? [b.min.x, b.max.x] : ax === 1 ? [b.min.y, b.max.y] : [b.min.z, b.max.z];
  const ov = (a, b, ax) => Math.min(faces(a, ax)[1], faces(b, ax)[1]) - Math.max(faces(a, ax)[0], faces(b, ax)[0]);
  const conflicts = [];
  for (const T of throwBoxes) for (const S of sofaBoxes) {
    for (let ax = 0; ax < 3; ax++) {
      const o1 = ov(T.box, S.box, (ax + 1) % 3), o2 = ov(T.box, S.box, (ax + 2) % 3);
      if (o1 <= 2 || o2 <= 2) continue;
      for (const fa of faces(T.box, ax)) for (const fb of faces(S.box, ax)) {
        if (Math.abs(fa - fb) < 0.4) conflicts.push('oś ' + ax + ': pled ' + fa.toFixed(1) + ' vs kanapa ' + fb.toFixed(1));
      }
    }
  }
  assert.deepEqual(conflicts, [], 'współpłaszczyznowe lica (z-fighting): ' + conflicts.slice(0, 6).join('; '));
  // pled celowo 1.5 mm poza licami podłokietnika
  assert.ok(APPL.includes('S523: pled oliwkowy 1.5 mm poza licami podłokietnika'), 'komentarz S523 w appliances.js');
  assert.ok(APPL.includes('w / 2 + 14.5') && APPL.includes('w / 2 - armW - 14.5'), 'płachty pledu 1.5 mm poza podłokietnikiem');
  assert.ok(!APPL.includes('w / 2 - armW / 2 - 13, aTop + 14'), 'stara współpłaszczyznowa geometria pledu usunięta');
  assert.ok(APPL.includes('pled oliwkowy'), 's421/s432: nadal „pled oliwkowy” w źródle');
});

test('S523 (2): szafka RTV w Mieszkaniu — jednolity grafit (korpus, blat, fronty); koniec mieszania kolorów', () => {
  const rtv = MIESZKANIE_FURNISH.find((f) => f.kind === 'rtv');
  assert.ok(rtv, 'szafka RTV w Mieszkaniu');
  assert.equal(rtv.material, 'm-grafit18', 'korpus grafit (był wenge + grafit = dziwne kolory)');
  assert.equal(rtv.overrides.topMaterialId, undefined, 'brak osobnego materiału blatu (grafit z korpusu)');
  assert.equal(rtv.overrides.doorMaterialId, undefined, 'brak osobnego materiału frontów (grafit z korpusu)');
  assert.equal(rtv.overrides.topOverlap, 'top', 'blat nakrywa boki (ciągła gładka powierzchnia)');
  assert.equal(rtv.overrides.legs, 80, 'nóżki 80 mm jak w salonie');
  const tp = templates.getTemplate('rtv');
  const params = Object.assign({}, tp.defaults, rtv.overrides || {}, { materialId: rtv.material });
  const els = templates.generateFor('rtv', params);
  const mats = new Set(els.map((e) => e.materialId).filter(Boolean));
  assert.deepEqual([...mats], ['m-grafit18'], 'cała szafka RTV w jednym kolorze (grafit): ' + [...mats].join(','));
  const doors = els.filter((e) => e.type === 'door');
  assert.equal(doors.length, 2, 'dwa fronty');
  assert.ok(doors.every((d) => d.materialId === 'm-grafit18'), 'fronty grafit');
  assert.ok(!/SZAFKA RTV|m-wenge18.*topMaterialId/.test(ROOMS), 'brak mieszanego wariantu w danych');
});

test('S523 (3a): Przedpokój — bez lustrzanego skrzydła w szafie („drzewo w szafie” z lustra usunięte)', () => {
  const entry = ROOM_FURNISH['Przedpokój'].find((f) => f.cabinet && f.cabinet.type === 'przesuwna');
  assert.ok(entry, 'szafa przesuwna w Przedpokoju');
  const cfg = cm.normalizeCabinetConfig(entry.cabinet);
  assert.equal(cfg.sliding.mirrorLeaf, 0, 'S523: żadne skrzydło szafy nie jest lustrem');
  const els = templates.generateFor('mebel-generyczny', cfg);
  const doors = els.filter((e) => e.type === 'door' && e.doorType === 'sliding');
  assert.equal(doors.length, 3, '3 skrzydła przesuwne');
  assert.deepEqual(doors.map((d) => !!d.mirror), [false, false, false], 'w szafie przedpokoju nie ma tafli lustra (nie odbija okna z drzewem)');
  // lustro na ścianie nad szafką na buty zostaje (osobna dekoracja „lustro”)
  const lustro = ROOM_FURNISH['Przedpokój'].find((f) => f.dec === 'lustro');
  assert.ok(lustro, 'lustro nad szafką na buty nadal jest');
  assert.ok(ROOMS.includes('S523: bez lustrzanego skrzydła'), 'komentarz S523 w danych');
});

test('S523 (3b): Przedpokój — kontrast kolorystyki: szałwiowe fronty na jaśniejszej ścianie, ciemniejsza listwa', () => {
  const stl = SAMPLE_STYLE['Przedpokój'];
  assert.equal(stl.wall, '#f3efe6', 'jaśniejsza ściana (była #eae5da)');
  assert.equal(stl.preset, 'oak-natural', 'podłoga dąb naturalny bez zmian');
  assert.equal(stl.baseboard, '#d9c9b0', 'ciemniejsza listwa (kontrast z podłogą i ścianą)');
  const furn = ROOM_FURNISH['Przedpokój'];
  const wd = furn.find((f) => f.cabinet && f.cabinet.type === 'przesuwna');
  assert.equal(wd.cabinet.materialId, 'm-sage18', 'szafa: szałwia (była kremowa — zlewała się ze ścianą)');
  const hall = furn.find((f) => f.kind === 'szafka-przedpokoj');
  assert.equal(hall.material, 'm-sage18', 'szafka z siedziskiem: szałwia');
  const shoe = furn.find((f) => f.cabinet && f.cabinet.type === 'skrzydlowa');
  assert.equal(shoe.cabinet.materialId, 'm-sage18', 'szafka na buty: szałwia');
  // kontrast ściana vs front (luminancja): szałwia #a9b9a5 wyraźnie ciemniejsza od ściany #f3efe6
  store.setState(store.emptyState('t'));
  const sage = store.materialDef('m-sage18');
  assert.ok(sage && sage.color, 'materiał m-sage18 w katalogu');
  const diff = lum(stl.wall) - lum(sage.color);
  assert.ok(diff >= 25, 'kontrast ściana–front ≥ 25 pkt luminancji (jest ' + diff.toFixed(1) + ')');
  const oldDiff = lum('#eae5da') - lum('#e9ddc6');
  assert.ok(diff > oldDiff * 2, 'kontrast co najmniej 2× lepszy niż przy kremie na kremie (' + diff.toFixed(1) + ' vs ' + oldDiff.toFixed(1) + ')');
  // lista mebli Przedpokoju bez starego kremu
  const park = ROOMS.slice(ROOMS.indexOf("'Przedpokój': ["), ROOMS.indexOf("'Łazienka': [", ROOMS.indexOf("'Przedpokój': [")));
  assert.ok(!park.includes('m-cream18'), 'Przedpokój: brak kremowych frontów (m-cream18)');
});
