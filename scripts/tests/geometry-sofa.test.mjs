import test from 'node:test';
import assert from 'node:assert/strict';
import '../tests/helpers.mjs';
import * as THREE from 'three';
import { applianceGroup, roundedBoxGeometry } from '../../public/js/appliances.js';

// Czy w geometrii występują wierzchołki w narożnikach AABB (prostopadłościan) czy nie (zaokrąglenie)?
function cornerVertexCount(geo, tol = 0.6) {
  const pos = geo.attributes.position;
  const bb = geo.boundingBox;
  const xs = [bb.min.x, bb.max.x], ys = [bb.min.y, bb.max.y], zs = [bb.min.z, bb.max.z];
  let n = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (xs.some((v) => Math.abs(x - v) < tol) && ys.some((v) => Math.abs(y - v) < tol) && zs.some((v) => Math.abs(z - v) < tol)) n++;
  }
  return n;
}

test('roundedBoxGeometry: zaokrąglone rogi, wymiary gabarytowe bez zmian', () => {
  const cases = [[2200, 190, 950, 34], [664, 175, 712, 44], [108, 540, 900, 40], [260, 260, 90, 44]];
  for (const [w, h, d, r] of cases) {
    const geo = roundedBoxGeometry(w, h, d, r, 4);
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    assert.ok(Math.abs((bb.max.x - bb.min.x) - w) < 0.05, 'szerokość ' + w);
    assert.ok(Math.abs((bb.max.y - bb.min.y) - h) < 0.05, 'wysokość ' + h);
    assert.ok(Math.abs((bb.max.z - bb.min.z) - d) < 0.05, 'głębokość ' + d);
    assert.ok(Math.abs(bb.min.x + w / 2) < 0.05 && Math.abs(bb.max.x - w / 2) < 0.05, 'wyśrodkowane X');
    assert.ok(Math.abs(bb.min.z + d / 2) < 0.05 && Math.abs(bb.max.z - d / 2) < 0.05, 'wyśrodkowane Z');
    const pos = geo.attributes.position;
    assert.ok(pos.count > 100, 'zagęszczona siatka (rogi/krawędzie): ' + pos.count);
    assert.equal(cornerVertexCount(geo), 0, 'brak ostrych wierzchołków w narożnikach AABB');
    // gładkie normalne (scalona siatka)
    assert.ok(geo.attributes.normal && geo.index, 'scalona siatka z normalnymi');
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Math.abs(pos.getX(i)) <= w / 2 + 0.01 && Math.abs(pos.getY(i)) <= h / 2 + 0.01 && Math.abs(pos.getZ(i)) <= d / 2 + 0.01, 'brak wyjścia poza AABB');
    }
  }
});

test('roundedBoxGeometry: mały promień = zwykły box (fallback)', () => {
  const geo = roundedBoxGeometry(100, 100, 100, 0);
  assert.equal(geo.type, 'BoxGeometry');
});

test('kanapy i fotel: meble tapicerowane mają zaokrągloną geometrię i te same wymiary', () => {
  // S462: aktualna budowa kanap (S276/S421: podsiedziska, poduszki, pled) i fotela (S276: lżejsza bryła, mniejsze AABB)
  // S530: pled S523 wisi NA ZEWNĄTRZ prawego podłokietnika (1.5 mm luzu od lica + 26 mm grubości = +27.5 mm; góra +16 mm),
  // więc AABB z tekstylią jest szerszy niż gabaryt mebla; szerokość bazy/oparcia/podłokietników nadal 2200/1700 (test niżej).
  const cases = [
    { appliance: 'sofa3', width: 2200, height: 850, depth: 950, meshes: 19, aabbMinX: -1100, aabbMaxX: 1127.5, tol: 2 },
    { appliance: 'sofa2', width: 1700, height: 850, depth: 950, meshes: 17, aabbMinX: -850, aabbMaxX: 877.5, tol: 2 },
    { appliance: 'armchair', width: 900, height: 850, depth: 900, meshes: 18, aabbW: 884, aabbH: 841.4, tol: 2 }
  ];
  for (const c of cases) {
    const g = new THREE.Group();
    applianceGroup(c, g);
    assert.equal(g.children.length, c.meshes, c.appliance + ': liczba siatek');
    const bb = new THREE.Box3().setFromObject(g);
    const aw = c.aabbW != null ? c.aabbW : c.width, ah = c.aabbH != null ? c.aabbH : c.height, tol = c.tol || 0.6;
    const minX = c.aabbMinX != null ? c.aabbMinX : -aw / 2, maxX = c.aabbMaxX != null ? c.aabbMaxX : aw / 2;
    assert.ok(Math.abs(bb.min.x - minX) < tol && Math.abs(bb.max.x - maxX) < tol, c.appliance + ': szerokość AABB (' + bb.min.x.toFixed(1) + '..' + bb.max.x.toFixed(1) + ')');
    assert.ok(Math.abs(bb.min.y) < tol && Math.abs(bb.max.y - ah) < tol, c.appliance + ': wysokość AABB');
    const rounded = g.children.filter((m) => m.geometry.type !== 'CylinderGeometry');
    // S462: fotel ma więcej cylindrów (nóżki + wałki ramion), reszta to miękkie ExtrudeGeometry
    assert.ok(rounded.length >= c.meshes - 7, c.appliance + ': tapicerowane części');
    for (const m of rounded) {
      const geo = m.geometry;
      assert.equal(geo.type, 'ExtrudeGeometry', c.appliance + ': miękki box zamiast BoxGeometry');
      const pos = geo.attributes.position;
      assert.ok(pos.count > 100, c.appliance + ': zaokrąglona siatka');
      assert.equal(cornerVertexCount(geo), 0, c.appliance + ': zaokrąglone narożniki');
    }
  }
});

test('sofa3: podstawa, oparcie i podłokietniki zachowują wymiary gabarytowe', () => {
  const g = new THREE.Group();
  applianceGroup({ appliance: 'sofa3', width: 2200, height: 850, depth: 950 }, g);
  const sizes = g.children.filter((m) => m.geometry.type !== 'CylinderGeometry').map((m) => {
    m.geometry.computeBoundingBox();
    const s = new THREE.Vector3();
    m.geometry.boundingBox.getSize(s);
    return [Math.round(s.x), Math.round(s.y), Math.round(s.z)].join('x');
  });
  assert.ok(sizes.includes('2200x170x950'), 'podstawa 2200x170x950: ' + sizes.join(','));
  assert.ok(sizes.includes('2200x550x219'), 'oparcie 2200x550x219: ' + sizes.join(','));
  assert.equal(sizes.filter((s) => s === '170x480x912').length, 2, '2 podłokietniki 170x480x912');
  // S462: AABB głębokości nie może wystawać poza bazę 950 mm (podsiedziska były wysunięte o ~365 mm przez błąd refaktoru)
  const bb = new THREE.Box3().setFromObject(g);
  assert.ok(bb.min.z >= -476 && bb.max.z <= 481, 'głębokość AABB w granicach bazy (+5 mm przód): ' + bb.min.z.toFixed(1) + '..' + bb.max.z.toFixed(1));
});
