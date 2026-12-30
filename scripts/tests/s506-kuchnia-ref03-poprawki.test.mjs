// S506 (uwagi klienta 28.12 17:44–17:45, demo „Oliwka z mosiądzem” = kuchnia-ref-03):
// (1) płyta w powietrzu + latające patelnie, (2) karnisz w połowie okna, (3) kran-dekoracja poza zlewem,
// (4) okap nad szafką zamiast nad płytą, (5) zablokowane wejście, (6) migające romby kilimu (z-fighting).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import { buildRefKitchen, ensureRefMaterials, refKitchenDef } from '../../public/js/demo-kuchnie-ref.js';
import { elementBox } from '../../public/js/contact-shadow-data.js';
import { buildWowAppliance } from '../../public/js/wow-ceramics.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

function build03() {
  store.setState(store.emptyState('t'));
  ensureRefMaterials();
  buildRefKitchen('kuchnia-ref-03');
  return store.state.elements;
}
const boxOf = (el) => elementBox(el) || { minX: el.transform.x - (el.width || 0) / 2, maxX: el.transform.x + (el.width || 0) / 2, minZ: el.transform.z - (el.depth || 0) / 2, maxZ: el.transform.z + (el.depth || 0) / 2, minY: el.transform.y || 0, maxY: (el.transform.y || 0) + (el.height || 0) };

test('S506 (1): płyta indukcyjna w całości na blacie, nad szufladami; garnek na płycie', () => {
  const els = build03();
  const W = refKitchenDef('kuchnia-ref-03').room.width, D = refKitchenDef('kuchnia-ref-03').room.depth;
  const hob = els.find((e) => e.appliance === 'cooktop');
  assert.ok(hob, 'płyta indukcyjna jest');
  const hb = boxOf(hob);
  // blat L: suma paneli „Blat L…”; płyta musi leżeć w całości na blacie (wcześniej x 1500 → 1210..1790, blat kończył się na 1650)
  const tops = els.filter((e) => /^Blat L/.test(e.name || '')).map(boxOf);
  const ct = { minX: Math.min(...tops.map((b) => b.minX)), maxX: Math.max(...tops.map((b) => b.maxX)), minZ: Math.min(...tops.map((b) => b.minZ)), maxZ: Math.max(...tops.map((b) => b.maxZ)) };
  assert.ok(hb.minX >= ct.minX && hb.maxX <= ct.maxX, 'płyta w granicach blatu X (' + Math.round(hb.minX) + '..' + Math.round(hb.maxX) + ' ⊂ ' + Math.round(ct.minX) + '..' + Math.round(ct.maxX) + ')');
  assert.ok(hb.minZ >= ct.minZ && hb.maxZ <= ct.maxZ, 'płyta w granicach blatu Z (' + Math.round(hb.minZ) + '..' + Math.round(hb.maxZ) + ')');
  assert.ok(hb.maxX <= ct.maxX - 40, 'płyta nie wystaje za krawędź blatu (zapas ≥ 40 mm)');
  // płyta nad modułem szuflad (K4): środek płyty = środek szuflad (S633: moduł to teraz element kuchenny 'hob' z szufladami)
  const groups = new Map();
  for (const el of els) { if (!el.groupId) continue; if (!groups.has(el.groupId)) groups.set(el.groupId, []); groups.get(el.groupId).push(el); }
  const cookGroup = store.state.groups.find((g) => (g.memberIds || []).includes(hob.id));
  assert.ok(cookGroup && cookGroup.kitchenItemId, 'grupa płyty z kitchenItemId');
  const backDrawers = store.state.groups.find((g) => g.kitchenItemId === cookGroup.kitchenItemId && g.id !== cookGroup.id && g.kitchenKind === 'szafka-kuchenna');
  assert.ok(backDrawers, 'moduł szuflad pod płytą (szafka-kuchenna, kitchenItemId płyty)');
  const db = (groups.get(backDrawers.id) || []).map(boxOf);
  const dCx = (Math.min(...db.map((b) => b.minX)) + Math.max(...db.map((b) => b.maxX))) / 2;
  const hobCx = (hb.minX + hb.maxX) / 2;
  assert.ok(Math.abs(hobCx - dCx) < 10, 'płyta nad szufladami (środek płyty ' + Math.round(hobCx) + ' vs szuflady ' + Math.round(dCx) + ')');
  // garnek stoi na płycie (w obrysie płyty, na jej wysokości)
  const pot = els.find((e) => /garnek/i.test((e.model || e.name || '')));
  assert.ok(pot, 'garnek jest');
  const pb = boxOf(pot);
  assert.ok(pb.minX >= hb.minX && pb.maxX <= hb.maxX && pb.minZ >= hb.minZ && pb.maxZ <= hb.maxZ, 'garnek w obrysie płyty');
  assert.ok(Math.abs(pot.transform.y - hob.transform.y) <= 2, 'garnek stoi na płycie (y=' + Math.round(pot.transform.y) + ' = płyta ' + Math.round(hob.transform.y) + ')');
  // kuchnia ma 2 moduły szuflad — upewnij się, że wybrano właściwy (ściana tylna, z<0)
  assert.ok(D === 3800 && W === 4500);
});

test('S506 (2): okap nad płytą (środek okapu = środek płyty); okno wolne na zasłonę', () => {
  const els = build03();
  const hob = els.find((e) => e.appliance === 'cooktop');
  const hb = boxOf(hob);
  const hobCx = (hb.minX + hb.maxX) / 2;
  const hoods = els.filter((e) => e.appliance === 'hood' || e.appliance === 'hoodbuilt');
  assert.ok(hoods.length >= 1, 'okap (komin/podszafkowy) jest');
  for (const h of hoods) {
    const b = boxOf(h);
    const cx = (b.minX + b.maxX) / 2;
    assert.ok(Math.abs(cx - hobCx) < 25, (h.name || 'okap') + ' nad płytą (x ' + Math.round(cx) + ' vs płyta ' + Math.round(hobCx) + ')');
    assert.ok(b.minY >= hb.maxY, (h.name || 'okap') + ' nad płytą (y ' + Math.round(b.minY) + ' > ' + Math.round(hb.maxY) + ')');
    assert.ok(b.minY <= 1500, 'okap nie wisi pod sufitem: minY=' + Math.round(b.minY));
  }
  // okno (tył, pos 0.30 → x=-900, w 1100 → -1450..-350) — żadna szafka górna/element nie zasłania okna
  const winL = -900 - 550, winR = -900 + 550;
  const upperInWin = els.filter((e) => { const b = boxOf(e); return b && b.minY > 1000 && b.maxX > winL && b.minX < winR && b.minZ < -1400; });
  assert.equal(upperInWin.length, 0, 'górne szafki/okap nie wchodzą w strefę okna: ' + upperInWin.map((e) => e.name).join(', '));
});

test('S506 (3): kran-dekoracja usunięty — jedyna bateria to zlew (brak stojącego kranu na blacie)', () => {
  const els = build03();
  const freeFaucets = els.filter((e) => e.appliance === 'faucet');
  assert.equal(freeFaucets.length, 0, 'brak osobnych dekoracji „bateria” (była mosiężna bateria przy wazonie na blacie)');
  const sinks = els.filter((e) => e.appliance === 'sink');
  assert.equal(sinks.length, 1, 'zlew (z własną baterią) jest jeden');
  const sb = boxOf(sinks[0]);
  assert.ok(sb.minX >= -350 && sb.maxX <= 450, 'zlew nad szafką pod zlew (x -230..330)');
  // żaden model/dekor poza zlewem nie udaje kranu (nazwa „bateria”/„kran”)
  assert.equal(els.filter((e) => /bateria|kran/i.test(e.name || '')).length, 0, 'brak elementów-dekoracji „bateria/kran”');
});

test('S506 (4): karnisz nad oknem (nie w połowie szyby) i zasłona na szerokość okna', () => {
  const els = build03();
  const def = refKitchenDef('kuchnia-ref-03');
  const win = (def.openings || []).find((o) => o.type === 'window' && o.wall === 'back');
  assert.ok(win, 'okno na ścianie tylnej');
  const W = def.room.width;
  const winCx = (win.pos - 0.5) * W;
  const winTop = win.sill + win.h; // 950 + 1300 = 2250
  const cur = els.find((e) => e.appliance === 'curtains');
  assert.ok(cur, 'zasłona jest');
  assert.ok(Math.abs(cur.transform.x - winCx) < 5, 'zasłona wycentrowana na oknie (x ' + Math.round(cur.transform.x) + ' vs ' + Math.round(winCx) + ')');
  assert.ok(cur.width >= win.w, 'szerokość zasłony ≥ okno (' + cur.width + ' ≥ ' + win.w + ')');
  // karnisz: rodY = H - rodR - 8 (H=2500, rodR≈6.6) ≈ 2485 — powyżej górnej krawędzi okna (2250)
  assert.ok(cur.height >= winTop + 200, 'karnisz nad oknem: h=' + cur.height + ' > okno top ' + winTop + ' + 200');
  assert.ok(cur.height <= def.room.height, 'zasłona nie wychodzi ponad sufit (' + cur.height + ' ≤ ' + def.room.height + ')');
  assert.ok(cur.transform.y >= 0 && cur.transform.y < 5, 'zasłona od podłogi (y≈0)');
});

test('S506 (5): patelnie wiszą na listwie z hakami przy ścianie (nie w powietrzu i nie w murze)', () => {
  const els = build03();
  const def = refKitchenDef('kuchnia-ref-03');
  const W = def.room.width, WALL_T = 20;
  const wallX = W / 2 - WALL_T; // 2230
  const pans = els.filter((e) => e.model === 'patelnia.glb');
  assert.equal(pans.length, 3, '3 patelnie (rząd jak w S442)');
  const rail = els.find((e) => e.appliance === 'hookrail');
  assert.ok(rail, 'listwa z hakami (uchwyt-scienny) jest');
  const rb = boxOf(rail);
  assert.ok(rail.transform.x >= wallX - 80, 'listwa przy prawej ścianie (x=' + rail.transform.x + ')');
  for (const p of pans) {
    const b = boxOf(p);
    assert.ok(b.maxX <= wallX + 1, 'patelnia nie wchodzi w ścianę (maxX ' + Math.round(b.maxX) + ' ≤ ' + wallX + ')');
    assert.ok(b.minX > wallX - 320, 'patelnia przy ścianie, nie daleko w pokoju (minX ' + Math.round(b.minX) + ')');
    assert.ok(b.minZ >= rb.minZ - 1 && b.maxZ <= rb.maxZ + 1, 'patelnia w zasięgu listwy Z (' + Math.round(b.minZ) + '..' + Math.round(b.maxZ) + ' ⊂ ' + Math.round(rb.minZ) + '..' + Math.round(rb.maxZ) + ')');
    // patelnia zawieszona na wysokości haków listwy (górna krawędź w pasie listwy: 1330..1470)
    assert.ok(b.maxY >= rail.transform.y + 40 && b.maxY <= rail.transform.y + 160, 'patelnia na wysokości haków (top ' + Math.round(b.maxY) + ' vs listwa ' + Math.round(rail.transform.y) + ')');
  }
  // dawniej patelnie były w murze (x=2214 przy głębokości 220–240 → do 2324 > 2230)
});

test('S506 (6): wejście (drzwi na ścianie frontowej) wolne — brak mebli/dekor w strefie otwarcia', () => {
  const els = build03();
  const def = refKitchenDef('kuchnia-ref-03');
  const W = def.room.width, D = def.room.depth, WALL_T = 20;
  const door = (def.openings || []).find((o) => o.type === 'door' && o.wall === 'front');
  assert.ok(door, 'drzwi na ścianie frontowej');
  const cx = (door.pos - 0.5) * W;
  const dl = cx - door.w / 2, dr = cx + door.w / 2;
  assert.ok(cx < 0 && dl > -1600 && dr < 0, 'drzwi na wolnej części ściany (x ' + Math.round(dl) + '..' + Math.round(dr) + ')');
  const frontFace = D / 2 - WALL_T; // 1880
  // strefa otwarcia skrzydła (900 mm w głąb pokoju) — żaden element (meble, blat, stół, krzesło, dywan) nie może w nią wchodzić
  const corridor = { minX: dl - 2, maxX: dr + 2, minZ: frontFace - door.w, maxZ: frontFace + 2 };
  const blockers = [];
  for (const el of els) {
    if (el.light === true) continue;
    const b = boxOf(el);
    if (!b) continue;
    const ox = Math.min(b.maxX, corridor.maxX) - Math.max(b.minX, corridor.minX);
    const oz = Math.min(b.maxZ, corridor.maxZ) - Math.max(b.minZ, corridor.minZ);
    if (ox > 3 && oz > 3) blockers.push((el.name || el.model || el.type) + ' [' + Math.round(b.minX) + '..' + Math.round(b.maxX) + ' × ' + Math.round(b.minZ) + '..' + Math.round(b.maxZ) + ']');
  }
  assert.deepEqual(blockers, [], 'strefa wejścia wolna od mebli/dekor: ' + blockers.join('; '));
  // ciąg L (lewa ściana) kończy się z zapasem przed drzwiami (wcześniej słupek piekarnika/lodówka stały w narożniku przy drzwiach)
  const leftRun = store.state.groups.filter((g) => g.kitchenRun).flatMap((g) => els.filter((e) => e.groupId === g.id)).map(boxOf);
  const leftMaxX = Math.max(...leftRun.filter((b) => b.maxX < -1500).map((b) => b.maxX));
  assert.ok(dl - leftMaxX >= 600, 'zapas między ciągiem L a drzwiami: ' + Math.round(dl - leftMaxX) + ' mm');
});

test('S506 (7): dywan-kilim w całości w pokoju + romby bez z-fightingu (warstwy na różnych wysokościach)', () => {
  const els = build03();
  const def = refKitchenDef('kuchnia-ref-03');
  const W = def.room.width, D = def.room.depth, WALL_T = 20;
  const rug = els.find((e) => e.appliance === 'wow-kilim');
  assert.ok(rug, 'dywan kilim jest');
  const b = boxOf(rug);
  assert.ok(b.minX >= -W / 2 + WALL_T && b.maxX <= W / 2 - WALL_T, 'dywan w pokoju X (' + Math.round(b.minX) + '..' + Math.round(b.maxX) + ')');
  assert.ok(b.minZ >= -D / 2 + WALL_T && b.maxZ <= D / 2 - WALL_T, 'dywan w pokoju Z (' + Math.round(b.minZ) + '..' + Math.round(b.maxZ) + ')');
  assert.ok(b.maxZ <= D / 2 - WALL_T - 50, 'dywan nie dochodzi do ściany frontowej (było 300 mm za ścianą)');
  // geometria kilimu: romby nachodzą na siebie, więc ich górne płaszczyzny muszą być na różnych wysokościach (anty-z-fight)
  for (const catH of [15, 10]) {
    const g = buildWowAppliance(THREE, { appliance: 'wow-kilim', width: 1600, height: catH, depth: 2200, color: '#b5643c' });
    const bb = new THREE.Box3().setFromObject(g);
    const sz = bb.getSize(new THREE.Vector3());
    assert.ok(sz.y >= 10 && sz.y <= 15.5, 'grubość kilimu ' + sz.y.toFixed(1) + ' mm (10–15.5) dla h=' + catH);
    g.updateMatrixWorld(true);
    const pat = [];
    g.children.forEach((m) => { if (m.geometry && m.geometry.parameters && m.geometry.parameters.height === 2) pat.push(new THREE.Box3().setFromObject(m)); });
    let conflicts = 0, minDiff = 99;
    for (let i = 0; i < pat.length; i++) for (let j = i + 1; j < pat.length; j++) {
      const A = pat[i], B = pat[j];
      const ox = Math.min(A.max.x, B.max.x) - Math.max(A.min.x, B.min.x);
      const oz = Math.min(A.max.z, B.max.z) - Math.max(A.min.z, B.min.z);
      if (ox > 1 && oz > 1) { const d = Math.abs(A.max.y - B.max.y); if (d < minDiff) minDiff = d; if (d < 0.25) conflicts++; }
    }
    assert.equal(conflicts, 0, 'brak współpłaszczyznowych górnych płaszczyzn wzoru (h=' + catH + '), min różnica ' + minDiff.toFixed(2) + ' mm');
    assert.ok(minDiff >= 0.25, 'warstwy wzoru oddzielone ≥ 0.25 mm (jest ' + minDiff.toFixed(2) + ')');
  }
  // źródła: podniesienie anty-z-fight w wow-ceramics.js (diamond z lift)
  const src = read('public/js/wow-ceramics.js');
  assert.match(src, /const diamond = \(size, mat, x, z, lift\)/, 'kilim: diamond z parametrem lift');
  assert.match(src, /diamond\(bodyW \* 0\.30, cols\[i % 3\], 0, -bodyD \* 0\.30 \+ i \* \(bodyD \* 0\.15\), \(i \+ 1\) \* 0\.6\)/, 'kilim: romby kolumny podnoszone o 0.6 mm');
});
