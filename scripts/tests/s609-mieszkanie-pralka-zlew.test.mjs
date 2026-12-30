// S609: Mieszkanie w bloku — pralka ma wolną strefę otwarcia drzwi (0 kolizji z WC/meblami) + zlew w kuchni ma otwór blatu pod misą.
// Sprawdzenie kolizji: strefa otwarcia drzwi pralki 600x500 mm przed frontem (lokalnie +Z), obrócona o ry,
// przeliczana na AABB; test sprawdza brak przecięcia z innymi meblami/sprzętami na podłodze i mieszczenie w pomieszczeniu.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as THREE from 'three';
import * as decorations from '../../public/js/decorations.js';
import * as templates from '../../public/js/templates.js';
import { ROOM_PRESETS, ROOM_FURNISH, MIESZKANIE_FURNISH, MIESZKANIE } from '../../public/js/rooms-data.js';

const DOOR_CLEAR = { depth: 500, side: 0 }; // 500 mm przed frontem (szerokość strefy = szerokość pralki)
const FLAT_DEC = new Set(['dywanik', 'dywan', 'mata-lazienkowa', 'roleta', 'obraz']);

const rad = (deg) => (Number(deg) || 0) * Math.PI / 180; // w rooms-data ry jest w stopniach
function rotRect(cx, cz, w, d, ry) {
  // obrót three.js wokół Y: x' = x*cos + z*sin; z' = -x*sin + z*cos
  const c = Math.cos(rad(ry)), s = Math.sin(rad(ry));
  const xs = [], zs = [];
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) {
    xs.push(cx + x * c + z * s); zs.push(cz - x * s + z * c);
  }
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}
function decItemRect(it) {
  const dec = decorations.decorationById(it.dec);
  if (!dec) return null;
  const w = Number(it.w) || dec.width, d = Number(it.d) || dec.depth;
  return rotRect(Number(it.x) || 0, Number(it.z) || 0, w, d, Number(it.ry) || 0);
}
function overlap(a, b, eps = 1) {
  return Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > eps && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > eps;
}
function washerClearZone(it) {
  const dec = decorations.decorationById(it.dec);
  const w = Number(it.w) || dec.width, d = Number(it.d) || dec.depth;
  const ry = rad(it.ry);
  const cx = Number(it.x) || 0, cz = Number(it.z) || 0;
  // strefa przed frontem (+Z lokalnie): x [-w/2-side, w/2+side], z [d/2, d/2+depth]
  const c = Math.cos(ry), s = Math.sin(ry);
  const zs = [d / 2, d / 2 + DOOR_CLEAR.depth];
  const pts = [];
  for (const lx of [-w / 2 - DOOR_CLEAR.side, w / 2 + DOOR_CLEAR.side]) for (const lz of zs) {
    pts.push([cx + lx * c + lz * s, cz - lx * s + lz * c]);
  }
  return {
    x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])),
    z0: Math.min(...pts.map((p) => p[1])), z1: Math.max(...pts.map((p) => p[1])),
    front: { x: cx + Math.sin(ry), z: cz + Math.cos(ry) }
  };
}
function floorObstacles(list, skip) {
  const out = [];
  for (const it of list) {
    if (!it || it === skip || !it.dec) continue;
    if (FLAT_DEC.has(it.dec)) continue;
    const dec = decorations.decorationById(it.dec);
    if (!dec) continue;
    if (Number(it.y) > 400) continue; // wiszące (szafki/lustra) nie blokują podłogi
    if ((Number(dec.height) || 0) < 120) continue; // płaskie drobiazgi
    if (dec.cat === 'lighting' || dec.cat === 'decor' && /gniazd|przelacz|wieszak/.test(it.dec)) continue;
    const r = decItemRect(it);
    if (r) out.push({ it, rect: r });
  }
  return out;
}

test('S609: Mieszkanie w bloku — pralka w łazience ma wolną strefę otwarcia drzwi, 0 kolizji z WC', () => {
  const bath = MIESZKANIE_FURNISH.filter((it) => it && (Number(it.x) < -1760)); // strefa łazienki (x -3900..-1760)
  const washer = bath.find((it) => it.dec === 'pralka');
  const wc = bath.find((it) => it.dec === 'wc');
  assert.ok(washer && wc, 'pralka i WC w łazience Mieszkania');
  assert.equal(washer.ry, 90, 'pralka frontem do wnętrza (+X), nie w ścianę/na WC');
  const zone = washerClearZone(washer);
  // granice łazienki (ściana działowa x=-1700 ma lico -1760; ściany zewnętrzne 60 mm od osi)
  const roomRect = { x0: -3840, x1: -1760, z0: 560, z1: 2840 };
  assert.ok(zone.x0 >= roomRect.x0 - 1 && zone.x1 <= roomRect.x1 + 1 && zone.z0 >= roomRect.z0 - 1 && zone.z1 <= roomRect.z1 + 1, 'strefa otwarcia drzwi pralki w granicach łazienki');
  const wcRect = decItemRect(wc);
  assert.ok(!overlap(zone, wcRect), 'drzwi pralki nie wchodzą na WC');
  for (const ob of floorObstacles(bath, washer)) {
    assert.ok(!overlap(zone, ob.rect), 'strefa drzwi pralki koliduje z ' + ob.it.dec + ' @ ' + ob.it.x + ',' + ob.it.z);
  }
  // pralka nie stoi w świetle drzwi wejściowych do łazienki (strefa drzwi pokoju: x -1760..-2480, z 1700..2500)
  const entry = { x0: -2480, x1: -1760, z0: 1700, z1: 2500 };
  assert.ok(!overlap(zone, entry), 'pralka/drzwi pralki poza strefą wejścia do łazienki');
});

test('S609: audyt AGD — pralki i suszarki w pozostałych pokojach mają wolną strefę drzwi (inne dema)', () => {
  const rooms = [];
  for (const [name, list] of Object.entries(ROOM_FURNISH)) {
    const preset = ROOM_PRESETS.find((p) => p.name === name);
    if (preset) rooms.push({ name, list, bounds: { x0: -preset.w / 2, x1: preset.w / 2, z0: -preset.d / 2, z1: preset.d / 2 } });
  }
  let checked = 0;
  for (const room of rooms) {
    for (const it of room.list) {
      if (!it || (it.dec !== 'pralka' && it.dec !== 'suszarka-bebnowa')) continue;
      checked++;
      const zone = washerClearZone(it);
      assert.ok(zone.x0 >= room.bounds.x0 - 1 && zone.x1 <= room.bounds.x1 + 1 && zone.z0 >= room.bounds.z0 - 1 && zone.z1 <= room.bounds.z1 + 1, room.name + ': ' + it.dec + ' — strefa drzwi w granicach pokoju');
      for (const ob of floorObstacles(room.list, it)) {
        assert.ok(!overlap(zone, ob.rect), room.name + ': drzwi ' + it.dec + ' blokuje ' + ob.it.dec + ' @ ' + ob.it.x + ',' + ob.it.z);
      }
    }
  }
  assert.ok(checked >= 3, 'sprawdzono pralki/suszarki w innych demach (' + checked + ')');
  // Mieszkanie: audyt też tam (WC, kosze, prysznic) — łazienka wyżej; tu liczymy komplet
  assert.ok(MIESZKANIE && MIESZKANIE.w === 7800, 'wymiary Mieszkania bez zmian');
});

test('S609: kuchnia Mieszkania — wycięcie blatu pokrywa się ze zlewem, misa i kran widoczne (nie „płyta”)', () => {
  const kuchnia = MIESZKANIE_FURNISH;
  const blat = kuchnia.find((it) => it && it.kind === 'blat' && it.overrides && Array.isArray(it.overrides.cutouts) && it.overrides.cutouts.some((c) => c.type === 'sink'));
  const zlew = kuchnia.find((it) => it && it.dec === 'zlew' && Number(it.x) > 0);
  assert.ok(blat && zlew, 'blat z wycięciem i zlew w kuchni');
  const cut = blat.overrides.cutouts.find((c) => c.type === 'sink');
  // Transformacja jak w placeFurniture/app-demos: template blat + obrót szablonu wokół Y o -ry + przesunięcie x/z.
  const tp = templates.getTemplate('blat');
  const els = templates.generateFor('blat', Object.assign({}, tp.defaults, blat.overrides, { materialId: 'm-oak-white18' }));
  const rr = rad(blat.ry), cs = Math.cos(rr), sn = Math.sin(rr);
  const yRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -rr);
  els.forEach((e) => {
    const cx = e.transform.x, cz = e.transform.z;
    e.transform.x = cx * cs - cz * sn + blat.x;
    e.transform.z = cx * sn + cz * cs + blat.z;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(e.transform.rx || 0, e.transform.ry || 0, e.transform.rz || 0, 'XYZ'));
    q.premultiply(yRot);
    const ne = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    e.transform.rx = ne.x; e.transform.ry = ne.y; e.transform.rz = ne.z;
  });
  const top = els.find((e) => e.type === 'panel' && e.isCountertop);
  assert.ok(top && top.cutouts && top.cutouts.some((x) => x.type === 'sink'), 'wycięcie typu sink w blacie (geo)');
  const cg = top.cutouts.find((x) => x.type === 'sink');
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(top.transform.rx || 0, top.transform.ry || 0, top.transform.rz || 0, 'XYZ'));
  const wc = new THREE.Vector3(cg.x - top.width / 2, -top.height / 2 + cg.front + cg.d / 2, 0).applyQuaternion(q)
    .add(new THREE.Vector3(top.transform.x, top.transform.y, top.transform.z));
  assert.ok(Math.abs(wc.x - zlew.x) < 1, 'środek wycięcia x = zlew.x (' + wc.x.toFixed(1) + ' vs ' + zlew.x + ')');
  assert.ok(Math.abs(wc.z - zlew.z) < 1, 'środek wycięcia z = zlew.z (' + wc.z.toFixed(1) + ' vs ' + zlew.z + ')');
  const dec = decorations.decorationById('zlew');
  const sw = Number(zlew.w) || dec.width, sd = Number(zlew.d) || dec.depth;
  assert.ok(cut.w < sw && cut.d < sd, 'wycięcie mniejsze od zlewu (ramka zakrywa krawędź): ' + cut.w + 'x' + cut.d + ' vs ' + sw + 'x' + sd);
  assert.ok(sw - cut.w <= 60 && sd - cut.d <= 60, 'zakładka ramki sensowna (20-30 mm/stronę)');
  assert.equal(zlew.sinkType, 'ceramic', 'zlew ceramiczny biały (spójny z jasną kuchnią)');
  assert.equal(zlew.sinkColor, 'white');
  assert.ok(Math.abs(zlew.y - (Number(blat.overrides.height) + 19)) < 1, 'zlew na górnej płaszczyźnie blatu (840+19=859)');
  // zlew nie wchodzi w ścianę (prawa ściana x=3840-3900); tylna krawędź zlewu
  assert.ok(zlew.x + sd / 2 <= 3900, 'zlew nie wchodzi w ścianę');
});
