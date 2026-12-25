// S285: uwagi usera (25.12, 16:30-16:47, przycisk Uwaga) do pokoi przykładowych A:
// Łazienka, Łazienka z wanną, Pralnia.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as decorations from '../../public/js/decorations.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { ROOM_PRESETS, ROOM_FURNISH, ROOM_OPENINGS } from '../../public/js/rooms-data.js';

const dec = (id) => decorations.decorationById(id);
const byDec = (list, id) => (list || []).filter((f) => f && f.dec === id);
const roomOf = (name) => ROOM_PRESETS.find((p) => p.name === name);
const rad = (ry) => ((ry || 0) * Math.PI) / 180;

function aabb(f, w, d) {
  const r = rad(f.ry);
  const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
  const hx = c * w / 2 + s * d / 2, hz = s * w / 2 + c * d / 2;
  return { x0: f.x - hx, x1: f.x + hx, z0: f.z - hz, z1: f.z + hz };
}
function overlap(a, b) { return Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.z1, b.z1) > Math.max(a.z0, b.z0); }
function gap2(a, b) { const gx = Math.max(0, a.x0 - b.x1, b.x0 - a.x1); const gz = Math.max(0, a.z0 - b.z1, b.z0 - a.z1); return Math.hypot(gx, gz); }
function decSize(id) { const d = dec(id) || {}; return { w: d.width || 600, h: d.height || 200, d: d.depth || 500 }; }

function worldTemplate(kind, f) {
  const tp = templates.getTemplate(kind);
  const params = Object.assign({}, tp.defaults, f.overrides || {});
  if (f.material) params.materialId = f.material;
  const els = templates.generateFor(kind, params);
  const r = rad(f.ry), cos = Math.cos(r), sin = Math.sin(r);
  const yRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -r);
  els.forEach((e) => {
    const cx = e.transform.x, cz = e.transform.z;
    e.transform.x = cx * cos - cz * sin + f.x;
    e.transform.z = cx * sin + cz * cos + f.z;
    if (f.y) e.transform.y += f.y;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(e.transform.rx || 0, e.transform.ry || 0, e.transform.rz || 0, 'XYZ'));
    q.premultiply(yRot);
    const ne = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    e.transform.rx = ne.x; e.transform.ry = ne.y; e.transform.rz = ne.z;
  });
  return els;
}

test('S285 Łazienka (153505-561c): szafka wisząca na całą szerokość blatu nad pralką (2 skrzydła)', () => {
  const laz = ROOM_FURNISH['Łazienka'];
  const blat = laz.find((f) => f.kind === 'blat');
  const cab = laz.find((f) => f.kind === 'szafka-wiszaca');
  assert.ok(blat && cab, 'blat i szafka wisząca');
  assert.ok(cab.overrides.width >= blat.overrides.width - 20, 'szafka ~ pełna szerokość blatu: ' + cab.overrides.width + ' vs ' + blat.overrides.width);
  assert.equal(cab.overrides.doors, 2, '2 skrzydła');
  assert.equal(cab.overrides.height, 800, 'S321: szafka wyższa w górę (500 → 800)');
  assert.equal(cab.overrides.shelfCount, 3, 'S321: 3 półki');
  assert.equal(cab.overrides.depth, 320);
  assert.ok(cab.y > blat.overrides.height + blat.overrides.thickness / 2, 'nad blatem');
  const bb = aabb(blat, blat.overrides.width, blat.overrides.depth);
  const cb = aabb(cab, cab.overrides.width, cab.overrides.depth);
  assert.ok(cb.z0 <= bb.z0 + 30 && cb.z1 >= bb.z1 - 30, 'szafka obejmuje blat na długości: ' + JSON.stringify(cb) + ' vs ' + JSON.stringify(bb));
  assert.ok(cb.z0 >= -1500 + 20 && cb.z1 <= 1500 - 20, 'szafka w świetle ścian: ' + JSON.stringify(cb));
  assert.equal(worldTemplate('szafka-wiszaca', cab).filter((e) => e.type === 'door').length, 2, '2 skrzydła w szablonie');
});

test('S321 Łazienka (20261225-204236-8004): szafka wisząca wyższa w górę — 800 mm, góra 2250 z zapasem do sufitu, 3 półki', () => {
  const laz = ROOM_FURNISH['Łazienka'];
  const cab = laz.find((f) => f.kind === 'szafka-wiszaca');
  const room = roomOf('Łazienka');
  assert.ok(cab, 'szafka wisząca');
  assert.equal(cab.overrides.height, 800, 'wysokość 800 mm (podniesiona w górę)');
  assert.equal(cab.overrides.width, 1180, 'szerokość bez zmian');
  assert.equal(cab.overrides.depth, 320, 'głębokość bez zmian');
  assert.equal(cab.y, 1450, 'dolna krawędź nad blatem bez zmian');
  assert.equal(cab.overrides.shelfCount, 3, '3 półki (4 przegrody po ~200 mm)');
  const top = cab.y + cab.overrides.height;
  assert.equal(top, 2250, 'góra szafki na 2250');
  assert.ok(top <= room.h - 200, 'zapas ≥ 200 mm do sufitu: ' + top + ' / ' + room.h);
  const els = worldTemplate('szafka-wiszaca', cab);
  const shelves = els.filter((e) => /półk|shelf/i.test(e.name || ''));
  assert.equal(shelves.length, 3, '3 półki w szablonie: ' + shelves.map((s) => Math.round(s.transform.y)).join(','));
  const doors = els.filter((e) => e.type === 'door');
  assert.equal(doors.length, 2, '2 skrzydła');
  assert.ok(doors.every((d) => d.height >= 780), 'fronty pełnej wysokości (bez podziału): ' + doors.map((d) => d.height).join(','));
  const maxCenterY = Math.max(...els.map((e) => e.transform.y || 0));
  assert.ok(maxCenterY <= top, 'żaden element szafki nie wychodzi ponad górę korpusu: ' + Math.round(maxCenterY) + ' <= ' + top);
});

test('S285 Łazienka (153556-0a38): pasek LED nad lustrem, włącznik przy lustrze, kontakty bliżej umywalki', () => {
  const laz = ROOM_FURNISH['Łazienka'];
  const room = roomOf('Łazienka');
  assert.equal(byDec(laz, 'kinkiet').length, 0, 'kinkiet zastąpiony paskiem LED');
  const led = byDec(laz, 'pasek-led');
  assert.equal(led.length, 1, 'pasek LED nad lustrem');
  const ld = dec('pasek-led');
  assert.ok(ld && ld.proc === 'led-strip' && ld.cat === 'lighting', 'dekoracja pasek-led (led-strip, oświetlenie)');
  assert.ok(decorations.isLampElement({ type: 'appliance', appliance: ld.proc }), 'pasek LED jest lampą');
  assert.ok(decorations.LAMP_PROCS.includes('led-strip'), 'led-strip w LAMP_PROCS');
  const g = new THREE.Group();
  applianceGroup({ appliance: 'led-strip', width: ld.width, height: ld.height, depth: ld.depth }, g);
  let glow = 0;
  g.traverse((o) => { if (o.isMesh && o.userData.isLampGlow) glow++; });
  assert.ok(glow >= 1, 'świecący dyfuzor paska LED (isLampGlow)');
  const mc = laz.find((f) => f.kind === 'szafka-lustro');
  const ln = led[0];
  assert.ok(Math.abs(ln.x - mc.x) <= 100, 'nad lustrem: x=' + ln.x);
  assert.ok(ln.y >= mc.y + mc.overrides.height && ln.y + (ln.h || ld.height) <= room.h, 'nad szafką z lustrem');
  // włącznik lampy (wall-switch) przy lustrze/umywalce
  const sw = byDec(laz, 'wlacznik-swiatla');
  assert.equal(sw.length, 1, 'włącznik ścienny lampy (przycisk)');
  assert.equal(dec('wlacznik-swiatla').proc, 'wall-switch', 'włącznik = wall-switch');
  assert.ok(Math.abs(sw[0].x - mc.x) <= 500 && Math.abs(sw[0].z - ln.z) <= 80, 'włącznik przy lustrze');
  // gniazdka bliżej umywalki (środek umywalki = środek szafki pod umywalką)
  const van = laz.find((f) => f.kind === 'szafka-pod-umywalke');
  const sock = byDec(laz, 'gniazdko-podwojne')[0];
  assert.ok(sock, 'podwójne gniazdko');
  assert.ok(Math.abs(sock.x - van.x) <= 500, 'gniazdko bliżej umywalki: ' + Math.abs(Math.round(sock.x - van.x)) + ' mm (było ~750)');
  assert.ok(Math.abs(sock.z - (-1500 + 20)) <= 20, 'gniazdko na ścianie tylnej przy umywalce');
});

test('S285 Łazienka (153628-2d5b): wkładka z przegródkami w dolnej szufladzie szafki pod umywalką', () => {
  resetStore(store);
  const laz = ROOM_FURNISH['Łazienka'];
  const van = laz.find((f) => f.kind === 'szafka-pod-umywalke');
  assert.equal(van.overrides.drawerOrganizer, true, 'szafka pod umywalką z włączoną wkładką');
  const els = templates.generateFor('szafka-pod-umywalke', Object.assign({}, templates.getTemplate('szafka-pod-umywalke').defaults, van.overrides, { materialId: van.material }));
  const dr = els.filter((e) => e.type === 'drawer').sort((a, b) => a.transform.y - b.transform.y);
  assert.equal(dr.length, 2, '2 szuflady');
  assert.equal(dr[0].organizer, true, 'dolna szuflada ma przegródki');
  assert.ok(!dr[1].organizer, 'górna (z wycięciem pod syfon) bez przegródek');
  assert.ok(dr[0].siphonCutout === undefined, 'dolna bez wycięcia');
  const org = dec('przegrodki');
  assert.ok(org && org.proc === 'drawer-organizer', 'dekoracja przegrodki (drawer-organizer)');
  const og = new THREE.Group();
  applianceGroup({ appliance: 'drawer-organizer', width: 700, height: 80, depth: 400 }, og);
  og.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(og);
  const sz = bb.getSize(new THREE.Vector3());
  assert.ok(sz.x >= 690 && sz.y >= 75 && sz.z >= 390, 'wkładka 700×80×400: ' + sz.toArray().map((v) => Math.round(v)));
});

test('S285 Łazienka (153654-7c46): kosz na śmieci bez nachodzących (z-fighting) powierzchni', () => {
  const g = new THREE.Group();
  applianceGroup({ appliance: 'waste-bin', width: 320, height: 420, depth: 320 }, g);
  g.updateMatrixWorld(true);
  const boxes = [];
  g.traverse((o) => { if (o.isMesh) boxes.push(new THREE.Box3().setFromObject(o)); });
  assert.ok(boxes.length >= 5, 'kosz z kołnierzem-ramą i dnem');
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    const ox = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
    const oz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
    if (ox > 1 && oz > 1) {
      assert.ok(Math.abs(a.max.y - b.max.y) >= 0.5, 'brak wspólnej górnej powierzchni (' + i + ',' + j + ')');
      assert.ok(Math.abs(a.min.y - b.min.y) >= 0.5, 'brak wspólnej dolnej powierzchni (' + i + ',' + j + ')');
    }
  }
});

test('S285 Łazienka (153715-8630): ręczniki między umywalką a prysznicem', () => {
  const laz = ROOM_FURNISH['Łazienka'];
  const railF = byDec(laz, 'wieszak-reczniki')[0];
  const railD = dec('wieszak-reczniki');
  const rail = aabb(railF, railF.w || railD.width, railD.depth);
  const mc = laz.find((f) => f.kind === 'szafka-lustro');
  const showerF = byDec(laz, 'prysznic')[0], sd = dec('prysznic');
  const shower = aabb(showerF, sd.width, sd.depth);
  const wcF = byDec(laz, 'wc')[0], wd = dec('wc');
  const wc = aabb(wcF, wd.width, wd.depth);
  assert.equal(overlap(rail, shower), false, 'poza kabiną');
  assert.equal(overlap(rail, wc), false, 'nie nad WC');
  const basinRight = mc.x + mc.overrides.width / 2;
  assert.ok(rail.x0 >= basinRight - 10 && rail.x0 - basinRight <= 400, 'blisko umywalki: ' + Math.round(rail.x0 - basinRight) + ' mm od szafki z lustrem');
  assert.ok(shower.x0 - rail.x1 >= 20 && shower.x0 - rail.x1 <= 250, 'blisko prysznica: ' + Math.round(shower.x0 - rail.x1) + ' mm');
  const barY = railF.y + (railF.h || railD.height) - 30;
  assert.ok(barY >= 1200 && barY <= 1600, 'drążek 1,2-1,6 m: ' + barY);
});

test('S285 Łazienka z wanną (154005-b2c2, 154016-dc0b, 154044-e5f2, 154102-7a97)', () => {
  resetStore(store);
  const n = 'Łazienka z wanną';
  const list = ROOM_FURNISH[n];
  const room = roomOf(n);
  const sl = list.filter((f) => f.kind === 'slupek');
  assert.equal(sl.length, 1, 'słupek');
  assert.equal(sl[0].overrides.drawersBottom, true, 'szuflady u dołu (odwrócona kolejność)');
  const els = templates.generateFor('slupek', Object.assign({}, templates.getTemplate('slupek').defaults, sl[0].overrides, { materialId: sl[0].material }));
  const drY = els.filter((e) => e.type === 'drawer').map((e) => e.transform.y);
  const doY = els.filter((e) => e.type === 'door').map((e) => e.transform.y);
  assert.ok(drY.length >= 1 && doY.length === 2, 'szuflady i 2 skrzydła');
  assert.ok(Math.max(...drY) < Math.min(...doY), 'szuflady poniżej skrzydeł: ' + Math.round(Math.max(...drY)) + ' < ' + Math.round(Math.min(...doY)));
  const maxY = Math.max(...els.map((e) => (e.transform.y || 0) + (e.height || 0) / 2));
  assert.ok(maxY <= room.h, 'słupek pod sufitem: ' + maxY);
  // dosunięty do ściany frontowej (światło 2080): bok przy ścianie z 10 mm luzem
  const innerZ = room.d / 2 - 20;
  const slZ1 = sl[0].z + sl[0].overrides.width / 2;
  assert.ok(innerZ - slZ1 >= 0 && innerZ - slZ1 <= 30, 'słupek dosunięty do ściany frontowej: ' + Math.round(innerZ - slZ1) + ' mm');
  // usunięte: kosz na pranie i gniazdka
  assert.equal(byDec(list, 'kosz-na-pranie').length, 0, 'bez kosza na pranie');
  assert.equal(byDec(list, 'gniazdko').length, 0, 'bez gniazdek');
  assert.equal(byDec(list, 'gniazdko-podwojne').length, 0, 'bez gniazdek podwójnych');
  // ręczniki przy umywalce (lewa ściana, między szafką pod umywalką a słupkiem)
  const rails = byDec(list, 'wieszak-reczniki');
  const rd = dec('wieszak-reczniki');
  const left = rails.filter((r) => r.x < 0);
  assert.equal(left.length, 1, 'wieszak przy umywalce (lewa ściana)');
  const lb = aabb(left[0], left[0].w || rd.width, rd.depth);
  const van = list.find((f) => f.kind === 'szafka-pod-umywalke');
  assert.ok(Math.abs(lb.x0 - (-room.w / 2 + 20)) <= 10, 'wieszak przy lewej ścianie: ' + Math.round(lb.x0));
  assert.ok(Math.abs(left[0].z - van.z) <= 900, 'wieszak blisko umywalki: ' + left[0].z + ' vs ' + van.z);
  assert.ok(left[0].z + (left[0].w || rd.width) / 2 < sl[0].z - sl[0].overrides.width / 2 + 1, 'wieszak nie wchodzi w słupek');
});

test('S285 Pralnia (153834-3501): słupek usunięty, szafki i blat zostają, przejście wolne', () => {
  const pr = ROOM_FURNISH['Pralnia'];
  const room = roomOf('Pralnia');
  assert.equal(pr.filter((f) => f.kind === 'mebel-generyczny' || f.cabinet).length, 0, 'brak słupka');
  assert.ok(pr.filter((f) => f.kind === 'szafka-wiszaca').length >= 3, 'szafki wiszące zostają');
  assert.ok(pr.find((f) => f.kind === 'blat'), 'blat zostaje');
  assert.ok(pr.find((f) => f.dec === 'pralka') && pr.find((f) => f.dec === 'suszarka-bebnowa'), 'pralka i suszarka zostają');
  // wolne przejście od drzwi w głąb pokoju (środek pokoju / dawny słupek)
  const door = ROOM_OPENINGS['Pralnia'].find((o) => o.type === 'door' && o.wall === 'front');
  const doorX = (door.pos - 0.5) * room.w;
  const corridor = { x0: doorX - 250, x1: doorX + 250, z0: -300, z1: room.d / 2 - 250 };
  for (const f of pr) {
    if (!f || f.x == null || f.z == null || f.dec === 'dywanik' || f.dec === 'przelacznik' || f.dec === 'gniazdko' || f.kind === 'szafka-wiszaca' || f.dec === 'lampa-sufitowa') continue;
    const d = f.dec ? decSize(f.dec) : { w: (f.overrides && f.overrides.width) || 600, d: (f.overrides && f.overrides.depth) || 500 };
    const b = aabb(f, d.w, d.d);
    assert.equal(overlap(b, corridor), false, 'przejście wolne: ' + (f.dec || f.kind) + ' ' + JSON.stringify(b));
  }
  // prawa strona (dawny słupek) wolna od mebli stojących
  const oldZone = { x0: 600, x1: room.w / 2 - 20, z0: -100, z1: 600 };
  for (const f of pr) {
    if (!f || f.x == null || f.z == null || f.dec === 'dywanik' || f.dec === 'przelacznik' || f.dec === 'gniazdko' || f.kind === 'szafka-wiszaca') continue;
    const d = f.dec ? decSize(f.dec) : { w: (f.overrides && f.overrides.width) || 600, d: (f.overrides && f.overrides.depth) || 500 };
    const b = aabb(f, d.w, d.d);
    assert.equal(overlap(b, oldZone), false, 'dawny słupek wolny: ' + (f.dec || f.kind) + ' ' + JSON.stringify(b));
  }
});

