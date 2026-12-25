// S222r: realistyczny zawias Blum CLIP top 110° + widoczna mechanika (dwa człony ramienia).
// Miseczka Ø35 wpuszczona w płytę (kołnierz Ø42 z wycięciem, gniazdo metalowe, ciemniejsze dno,
// euro-śruba krzyżowa), korpus ramienia ~56 mm z bevelami + czarny klips zatrzaskowy i schowana
// sprężyna (widoczna tylko w szczelinie), płytka montażowa 48×20×5 z zaokrąglonymi rogami i 2 śrubami.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import {
  buildHingeShape, hingeLayout, hingeKneeDeg, HINGE_CUP_DIA, HINGE_SHAPE_TYPES,
  HINGE_PLATE_SCREW_DY, HINGE_PLATE_SCREW_DZ, HINGE_PLATE_LEN, HINGE_PLATE_W, HINGE_PLATE_T
} from '../../public/js/hinge-shapes.js';
import { doorSwingLimit } from '../../public/js/door-swing.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

function meshes(root) {
  const out = [];
  root.traverse((o) => { if (o.isMesh) out.push(o); });
  return out;
}
function byPart(root, part) {
  return meshes(root).filter((m) => m.userData && m.userData.part === part);
}
function worldBox(mesh) {
  mesh.updateWorldMatrix(true, false);
  const bb = mesh.geometry.boundingBox || (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox);
  return new THREE.Box3().copy(bb).applyMatrix4(mesh.matrixWorld);
}
function unionBox(list) {
  const b = new THREE.Box3();
  for (const m of list) b.union(worldBox(m));
  return b;
}
function center(mesh) { return worldBox(mesh).getCenter(new THREE.Vector3()); }
function angleBetween(a, b) {
  const na = a.length(), nb = b.length();
  return Math.acos(Math.max(-1, Math.min(1, a.dot(b) / (na * nb)))) * 180 / Math.PI;
}

test('S222r: miseczka Ø35 — kołnierz Ø42 z wycięciem, metalowe gniazdo, ciemniejsze dno, euro-śruba', () => {
  const { door } = buildHingeShape(THREE, 'cup', { width: 600, thickness: 18 });
  door.updateMatrixWorld(true);
  const L = hingeLayout('cup', { width: 600, thickness: 18 });
  assert.equal(HINGE_CUP_DIA, 35, 'nominalna średnica miseczki Ø35');
  // gniazdo (powierzchnia obrotowa) — Ø~34,5–35
  const bowl = byPart(door, 'cup');
  assert.equal(bowl.length, 1, 'gniazdo miseczki (powierzchnia obrotowa)');
  const bs = worldBox(bowl[0]).getSize(new THREE.Vector3());
  assert.ok(bs.x > 34.0 && bs.x < 35.6 && bs.y > 34.0 && bs.y < 35.6, 'średnica gniazda ~Ø35: ' + bs.x.toFixed(2));
  assert.equal(bowl[0].material.name, 'Steel', 'wnętrze miseczki w kolorze metalu (nie czarne)');
  // płaska tłoczona stopka ~42×54×1,7 z otworem Ø35 i skrzydłami na wkręty (jak na zdjęciu)
  const flange = byPart(door, 'cup-flange');
  assert.equal(flange.length, 1, 'stopka (flansza) miseczki');
  const fb = worldBox(flange[0]);
  const fs = fb.getSize(new THREE.Vector3());
  assert.ok(fs.x > 41.0 && fs.x < 43.0 && fs.y > 53.0 && fs.y < 55.0, 'stopka ~42×54: ' + fs.x.toFixed(1) + '×' + fs.y.toFixed(1));
  assert.ok(fs.z <= 2.2, 'stopka cienka (~1,7 mm, nie opona): ' + fs.z.toFixed(2));
  // otwór Ø35 w stopce (brak wierzchołków w środku koła r<17)
  const fg = flange[0].geometry.attributes.position;
  let rIn = 99;
  for (let i = 0; i < fg.count; i++) {
    const r = Math.hypot(fg.getX(i), fg.getY(i));
    if (r > 1) rIn = Math.min(rIn, r);
  }
  assert.ok(rIn * 2 > 33.8 && rIn * 2 < 36.2, 'otwór stopki ~Ø35: ' + (rIn * 2).toFixed(2));
  // cienki wytłoczony pierścień wokół otworu, z wycięciem od strony przegubu (+X)
  const rim = byPart(door, 'cup-rim');
  assert.equal(rim.length, 1, 'pierścień miseczki');
  const rs = worldBox(rim[0]).getSize(new THREE.Vector3());
  assert.ok(rs.z <= 0.9, 'pierścień cienki (wytłoczka ~0,7 mm, nie opona): ' + rs.z.toFixed(2));
  const rg = rim[0].geometry.attributes.position;
  let gapMin = 9, rrMax = 0;
  for (let i = 0; i < rg.count; i++) {
    const r = Math.hypot(rg.getX(i), rg.getY(i));
    rrMax = Math.max(rrMax, r);
    if (r > 17.8) gapMin = Math.min(gapMin, Math.abs(Math.atan2(rg.getY(i), rg.getX(i))));
  }
  assert.ok(rrMax * 2 > 36.0 && rrMax * 2 < 38.5, 'pierścień ~Ø37: ' + (rrMax * 2).toFixed(2));
  assert.ok(gapMin > 0.2, 'pierścień z wycięciem od strony przegubu: min kąt ' + gapMin.toFixed(2));
  // dno ciemniejsze (inny materiał) + euro-śruba na środku
  const insert = byPart(door, 'cup-insert');
  assert.equal(insert.length, 1, 'czarny wkład w dnie miseczki');
  assert.equal(insert[0].material.name, 'Plastic', 'wkład z czarnego plastiku');
  const euro = byPart(door, 'euro-screw');
  assert.ok(euro.length >= 1, 'euro-śruba w dnie miseczki');
  const c = center(euro[0]);
  assert.ok(Math.abs(c.x - L.cupX) < 1.5 && Math.abs(c.y) < 1.5, 'euro-śruba na środku miseczki');
  // gniazdo wpuszczone w płytę (płaszcz w płycie) + 2 wkręty na uszach ±21,5 (drilling.js)
  assert.ok(byPart(door, 'cup-shell').length === 1, 'płaszcz miseczki w płycie (X-ray)');
  assert.equal(byPart(door, 'cup-countersink').length, 2, '2 pogłębienia (poliwiki) w skrzydłach stopki');
  const cs2 = byPart(door, 'cup-screw').map((m) => center(m));
  assert.equal(cs2.length, 2, 'dwa wkręty miseczki');
  assert.ok(Math.abs(Math.abs(cs2[0].y) - 21.5) < 1.5 && Math.abs(cs2[1].y - cs2[0].y) > 40, 'wkręty na skrzydłach ±21,5 mm');
});

test('S222r: materiały — chłodny nikiel (metal ~0.95, roughness ~0.22), ciemniejsza stal, czarny plastik', () => {
  const { door, fixed } = buildHingeShape(THREE, 'cup', { width: 600, thickness: 18 });
  const all = meshes(door).concat(meshes(fixed));
  const byName = new Map();
  for (const m of all) byName.set(m.material.name, m.material);
  const st = byName.get('Steel');
  assert.ok(st, 'materiał Steel (nikiel)');
  assert.ok(st.metalness >= 0.92 && st.metalness <= 1, 'nikiel metalness ~0.95: ' + st.metalness);
  assert.ok(st.roughness >= 0.17 && st.roughness <= 0.26, 'nikiel roughness ~0.2: ' + st.roughness);
  const sd = byName.get('SteelDark');
  assert.ok(sd && sd.metalness >= 0.8 && sd.roughness >= 0.3, 'ciemniejsza stal (dno, sprężyna)');
  const pl = byName.get('Plastic');
  assert.ok(pl, 'materiał Plastic (czarny plastik)');
  assert.ok(pl.metalness <= 0.2 && pl.roughness >= 0.55, 'plastik matowy');
  assert.ok(pl.color.r < 0.15 && pl.color.g < 0.15 && pl.color.b < 0.15, 'plastik czarny');
  assert.ok(byPart(fixed, 'clip').length >= 1, 'czarny klips zatrzaskowy na korpusie ramienia');
  assert.ok(byPart(fixed, 'clip').every((m) => m.material.name === 'Plastic'), 'klips z plastiku');
  assert.ok(byPart(fixed, 'clip-lever').length === 1, 'dźwignia klipsa');
});

test('S222r: ramię ~56 mm z bevelami; sprężyna schowana w korpusie (widoczna tylko w szczelinie)', () => {
  const { fixed } = buildHingeShape(THREE, 'cup', { width: 600, thickness: 18 });
  fixed.updateMatrixWorld(true);
  const L = hingeLayout('cup', { width: 600, thickness: 18 });
  assert.ok(L.armLength >= 55 && L.armLength <= 65, 'długość korpusu ramienia ~55–65 mm: ' + L.armLength.toFixed(1));
  const arms = byPart(fixed, 'arm');
  assert.equal(arms.length, 1, 'korpus ramienia');
  const armBox = worldBox(arms[0]);
  const as = armBox.getSize(new THREE.Vector3());
  assert.ok(as.x > 3.5 && as.x <= 6.0, 'ramię to wąska płaska blacha (~5 mm grub.): ' + as.x.toFixed(2));
  assert.ok(as.y > 11.5 && as.y < 14.5, 'szerokość ramienia ~13 mm: ' + as.y.toFixed(2));
  assert.ok(as.z > 54 && as.z <= 65, 'długość korpusu ~58 mm: ' + as.z.toFixed(2));
  assert.ok(arms[0].geometry.attributes.position.count > 80, 'korpus ma fazowane/zaokrąglone krawędzie: ' + arms[0].geometry.attributes.position.count);
  assert.ok(byPart(fixed, 'arm-rib').length >= 5, 'przetłoczenia/żebra na licu blachy');
  // okna na śruby płytki w blasze ramienia (jak na zdjęciu)
  const ray = new THREE.Raycaster();
  const armMesh = arms[0];
  for (const szs of [-HINGE_PLATE_SCREW_DZ, HINGE_PLATE_SCREW_DZ]) {
    const zs = L.plateZ + szs;
    ray.set(new THREE.Vector3(armBox.min.x - 5, 0, zs), new THREE.Vector3(1, 0, 0));
    assert.equal(ray.intersectObject(armMesh, false).length, 0, 'okno w ramieniu nad śrubą płytki (z=' + zs.toFixed(1) + ')');
  }
  ray.set(new THREE.Vector3(armBox.min.x - 5, 0, armBox.min.z + 13.5), new THREE.Vector3(1, 0, 0));
  assert.ok(ray.intersectObject(armMesh, false).length > 0, 'blacha ramienia jest pełna poza oknami');
  const spring = byPart(fixed, 'spring-coil');
  assert.equal(spring.length, 1, 'sprężyna w korpusie');
  assert.equal(spring[0].material.name, 'SteelDark', 'sprężyna ciemna stal (nie biały ślimak)');
  // sprężyna schowana w blasze (cała w obrysie ramienia), drobna, widoczna tylko przez szczelinę
  const spBox = worldBox(spring[0]);
  assert.ok(spBox.min.x >= armBox.min.x && spBox.max.x <= armBox.max.x, 'sprężyna schowana w grubości blachy');
  assert.ok(spBox.min.y >= armBox.min.y && spBox.max.y <= armBox.max.y, 'sprężyna w szerokości ramienia');
  assert.ok(spBox.min.z >= armBox.min.z && spBox.max.z <= armBox.max.z, 'sprężyna w długości ramienia');
  const sSize = spBox.getSize(new THREE.Vector3());
  assert.ok(sSize.x < 3.0 && sSize.y < 3.0, 'sprężyna drobna (nie eksponowana): ' + sSize.y.toFixed(2));
  // widoczna przez szczelinę (środkowe okno w blasze): promień w okno trafia w sprężynę i przechodzi przez blachę
  ray.set(new THREE.Vector3(armBox.min.x - 5, 0, L.plateZ), new THREE.Vector3(1, 0, 0));
  assert.equal(ray.intersectObject(armMesh, false).length, 0, 'szczelina w blasze nad sprężyną');
  assert.ok(ray.intersectObject(spring[0], false).length > 0, 'sprężyna widoczna przez szczelinę');
  // czarny klips: mały, wpuszczony w blachę (ramka + klips + języczek), nie naklejka
  const clip = byPart(fixed, 'clip');
  assert.equal(clip.length, 1, 'czarny klips zatrzaskowy');
  const clS = worldBox(clip[0]).getSize(new THREE.Vector3());
  assert.ok(clS.y <= 10.5 && clS.z <= 13.0, 'klips mały (wpuszczony w blachę): ' + clS.y.toFixed(1) + '×' + clS.z.toFixed(1));
  assert.ok(worldBox(clip[0]).min.x >= armBox.min.x - 1.8, 'klips nie odstaje jak naklejka');
  assert.ok(byPart(fixed, 'clip-frame').length === 1, 'ciemna ramka klipsa');
  assert.ok(byPart(fixed, 'clip-lever').length === 1, 'mały języczek/dźwignia klipsa');
  // przegub na osi obrotu: bęben Ø8 (r≈4) na krawędzi x=half, z=zFace
  const kn = center(byPart(fixed, 'knuckle-ear')[0]);
  // S244e: przegub cofnięty 4 mm od krawędzi płyty (bęben/ucha nie wystają w szczelinę między drzwiami)
  assert.ok(kn.x <= L.half - 3.5 && kn.x >= L.half - 4.5 && Math.abs(kn.z - L.zFace) < 0.5, 'ucha przegubu przy krawędzi, cofnięte do wnętrza płyty');
  assert.equal(byPart(fixed, 'knuckle-ear').length, 2, 'dwa ucha przegubu po stronie korpusu');
});

test('S222t: płytka montażowa 48×20×3 z zaokrąglonymi rogami, 2 śruby stożkowe + 2 otwory', () => {
  const { fixed } = buildHingeShape(THREE, 'cup', { width: 600, thickness: 18 });
  const L = hingeLayout('cup', { width: 600, thickness: 18 });
  fixed.updateMatrixWorld(true);
  assert.equal(HINGE_PLATE_LEN, 48); assert.equal(HINGE_PLATE_W, 20); assert.equal(HINGE_PLATE_T, 3);
  const plate = byPart(fixed, 'plate')[0];
  const pb = worldBox(plate);
  const ps = pb.getSize(new THREE.Vector3());
  assert.ok(Math.abs(ps.x - 3) < 0.35, 'grubość płytki 3 mm (cienka blacha): ' + ps.x.toFixed(2));
  assert.ok(Math.abs(ps.y - 20) < 0.4, 'wysokość płytki 20 mm: ' + ps.y.toFixed(2));
  assert.ok(Math.abs(ps.z - 48) < 0.4, 'długość płytki 48 mm: ' + ps.z.toFixed(2));
  assert.ok(Math.abs(pb.max.x - (L.plateX + 2)) < 0.5, 'płytka dotyka ścianki korpusu');
  // zaokrąglone rogi: brak wierzchołków w narożnikach prostokąta (r ~4)
  const pos = plate.geometry.attributes.position;
  assert.ok(pos.count > 100, 'płytka tłoczona z bevelami (nie klocek): ' + pos.count);
  let cornerHit = 0;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), z = pos.getZ(i);
    if (Math.abs(y) > 9.2 && Math.abs(z) > 22.6) cornerHit++;
  }
  assert.equal(cornerHit, 0, 'rogi płytki zaokrąglone (brak wierzchołków w narożnikach)');
  const screws = byPart(fixed, 'plate-screw');
  const holes = byPart(fixed, 'plate-hole');
  assert.equal(screws.length, 2, '2 śruby płytki');
  assert.equal(holes.length, 2, '2 otwory płytki');
  assert.equal(byPart(fixed, 'plate-countersink').length, 2, '2 pogłębienia (poliwiki) pod śruby');
  const zsList = screws.map((m) => Math.round(center(m).z * 10) / 10).sort((a, b) => a - b);
  assert.deepEqual(zsList, [Math.round((L.plateZ - HINGE_PLATE_SCREW_DZ) * 10) / 10, Math.round((L.plateZ + HINGE_PLATE_SCREW_DZ) * 10) / 10], 'śruby wzdłuż płytki co 25 mm (z = plateZ ± 12,5) — widoczne w oknach ramienia');
  for (const m of screws) {
    const c = center(m);
    assert.ok(Math.abs(c.y) < 0.5, 'śruba na osi płytki (Y=0)');
    assert.ok(c.x < L.plateX - 1.2, 'łeb śruby od strony wnętrza szafki');
  }
  assert.ok(byPart(fixed, 'plate-hole-base').length >= 2, '2 otwory bazowe płytki');
  const armLen = 34;
  assert.ok(Math.abs(L.plateZ - (-9 - armLen - 4)) < 0.001, 'plateZ = zFace - armLen - 4');
});

test('S222r: kąt drugiego członu zmienia się z otwarciem — przy 110° człony prawie w linii', () => {
  const o = { width: 600, thickness: 18 };
  const k0 = hingeKneeDeg(0, 'cup', o), k45 = hingeKneeDeg(45, 'cup', o), k90 = hingeKneeDeg(90, 'cup', o), k110 = hingeKneeDeg(110, 'cup', o);
  assert.ok(k0 > 35 && k0 < 95, 'zamknięte: człony złożone: ' + k0.toFixed(1));
  assert.ok(k45 > k0 + 25, '45°: rozkładają się: ' + k45.toFixed(1));
  assert.ok(k90 > k45 + 25, '90°: dalej: ' + k90.toFixed(1));
  assert.ok(k110 > 160, '110°: prawie w linii: ' + k110.toFixed(1));
  assert.ok(Math.abs((k90 - k0) - 90) < 20, 'zmiana ≈ kąt otwarcia (nie sztywny kąt): ' + (k90 - k0).toFixed(1));
  let prev = -1;
  for (let d = 0; d <= 110; d += 5) {
    const k = hingeKneeDeg(d, 'cup', o);
    if (d > 0) assert.ok(k > prev, 'kąt rośnie monotonicznie przy ' + d + '°');
    prev = k;
  }
});

test('S222r: kąt z geometrii = funkcja; obrót drzwi o 90° wokół przegubu zmienia kąt członów', () => {
  const opts = { width: 600, thickness: 18 };
  const { door, fixed } = buildHingeShape(THREE, 'cup', opts);
  door.updateMatrixWorld(true); fixed.updateMatrixWorld(true);
  const L = hingeLayout('cup', opts);
  const kn = center(byPart(door, 'knuckle')[0]);
  const linkC = center(byPart(door, 'cup-link-anchor')[0]);
  const plateC = center(byPart(fixed, 'plate')[0]);
  const vA = plateC.clone().sub(kn);
  const vB0 = linkC.clone().sub(kn);
  const g0 = angleBetween(vA, vB0);
  assert.ok(Math.abs(g0 - hingeKneeDeg(0, 'cup', opts)) < 4.0, 'kąt zamknięty z geometrii ~ funkcja (S244e: przegub 4 mm od krawędzi): ' + g0.toFixed(1));
  const th = Math.PI / 2;
  const vB90 = new THREE.Vector3(vB0.x * Math.cos(th) + vB0.z * Math.sin(th), 0, -vB0.x * Math.sin(th) + vB0.z * Math.cos(th));
  const g90 = angleBetween(vA, vB90);
  assert.ok(Math.abs(g90 - hingeKneeDeg(90, 'cup', opts)) < 4.0, 'kąt otwarty z geometrii ~ funkcja (S244e: przegub 4 mm od krawędzi): ' + g90.toFixed(1));
  assert.ok(Math.abs(g90 - g0) > 60, 'kąt członów wyraźnie się zmienia: ' + (g90 - g0).toFixed(1));
  assert.ok(Math.abs(L.knuckleZ - L.zFace) < 1e-6, 'przegub na wewnętrznej ściance drzwi');
});

test('S222r: wszystkie typy zawiasów budują się; push bez tłumika, glass bez miseczki', () => {
  for (const type of HINGE_SHAPE_TYPES) {
    const { door, fixed } = buildHingeShape(THREE, type, { width: 600, thickness: 18 });
    assert.ok(meshes(door).length > 2, type + ': część drzwiowa ma geometrię');
    assert.ok(meshes(fixed).length > 2, type + ': część korpusowa ma geometrię');
  }
  const push = buildHingeShape(THREE, 'cup-push', { width: 600, thickness: 18 });
  assert.equal(byPart(push.fixed, 'damper').length, 0, 'push-to-open bez tłumika');
  assert.ok(byPart(push.fixed, 'push-spring').length === 1, 'push-to-open: mechanizm sprężynujący');
  const glass = buildHingeShape(THREE, 'glass', { width: 600, thickness: 18 });
  assert.equal(byPart(glass.door, 'cup').length, 0, 'zawias szklany bez miseczki Ø35');
  assert.ok(byPart(glass.door, 'glass-pad').length >= 1, 'zawias szklany: podkładki zacisku');
  const corner = buildHingeShape(THREE, 'cup-corner', { width: 600, thickness: 18 });
  const Lc = hingeLayout('cup-corner', { width: 600, thickness: 18 });
  assert.ok(Math.abs(center(byPart(corner.door, 'cup')[0]).x - Lc.cupX) < 1.5, 'kątowy: miseczka bliżej krawędzi (19 mm)');
});

test('S222r: drzwi 0–110° i oś obrotu w przegubie (scene.js + door-swing pivotZ)', () => {
  const scene = read('public/js/scene.js');
  assert.match(scene, /export const DOOR_SWING_MAX_DEG = 110;/, 'maksymalne otwarcie drzwi 110°');
  assert.match(scene, /panel\.position\.z = \(el\.thickness \|\| 18\) \/ 2;/, 'panel przesunięty o pół grubości (oś w przegubie)');
  assert.match(scene, /pivot\.position\.set\(hingeSign \* \(el\.width \/ 2\), 0, -\(el\.thickness \|\| 18\) \/ 2\)/, 'pivot na wewnętrznej ściance drzwi');
  assert.match(scene, /pivotZ: -\(el\.thickness \|\| 18\) \/ 2/, 'kolizja liczona względem osi w przegubie');
  const swing = read('public/js/door-swing.js');
  assert.match(swing, /const pz = Number\(door\.pivotZ\) \|\| 0;/, 'doorSwingLimit obsługuje pivotZ (domyślnie 0)');
  const door = { x: 0, z: 0, width: 500, thickness: 18, rx: 0, ry: 0, rz: 0, hingeSide: 'right' };
  const obs = [{ minX: 261, maxX: 270, minZ: 0, maxZ: 400, label: 'przeszkoda' }];
  const a0 = doorSwingLimit(door, obs, { maxAngle: 90, step: 1 });
  const a1 = doorSwingLimit(Object.assign({}, door, { pivotZ: -9 }), obs, { maxAngle: 90, step: 1 });
  assert.equal(a0.blocked, false, 'oś w środku drzwi: brak kontaktu do 90°');
  assert.equal(a1.blocked, true, 'oś w przegubie (pivotZ=-9): skrzydło sięga dalej');
  assert.ok(a1.angle < 60, 'kolizja wyraźnie wcześniej: ' + a1.angle + '°');
});
