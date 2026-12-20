import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { exportSceneOBJ, exportSceneMTL } from '../../public/js/obj-export.js';

function sampleScene() {
  const scene = new THREE.Scene();
  const mat = new THREE.MeshStandardMaterial({ color: 0x805030, roughness: 0.4, metalness: 0.1, name: 'Drewno' });
  const box = new THREE.Mesh(new THREE.BoxGeometry(100, 200, 18), mat);
  box.name = 'Bok lewy';
  box.position.set(10, 20, 30);
  scene.add(box);
  const mat2 = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 1, name: 'Metal' });
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(50, 50, 50), mat2));
  return scene;
}

test('obj-export: OBJ zawiera v/vn/f, grupy, materiały i bibliotekę MTL', () => {
  const obj = exportSceneOBJ(sampleScene(), { mtl: 'projekt.mtl' });
  assert.ok(obj.startsWith('# Stolarz OBJ export'));
  assert.ok(obj.includes('mtllib projekt.mtl'));
  assert.equal((obj.match(/^v /gm) || []).length, 2 * 24);
  assert.equal((obj.match(/^vn /gm) || []).length, 2 * 24);
  assert.equal((obj.match(/^f /gm) || []).length, 2 * 12);
  assert.ok(obj.includes('g Bok_lewy'));
  assert.ok(obj.includes('usemtl Drewno'));
  assert.ok(obj.includes('usemtl Metal'));
  // twarze OBJ są indeksowane od 1 i mieszczą się w liczbie wierzchołków
  const faces = obj.split('\n').filter((l) => l.startsWith('f '));
  for (const f of faces) {
    for (const tok of f.slice(2).split(' ')) {
      const vi = Number(tok.split('/')[0]);
      assert.ok(vi >= 1 && vi <= 48, 'zły indeks wierzchołka: ' + tok);
    }
  }
  // pozycja (10,20,30) wpleciona w wierzchołki
  assert.ok(obj.includes('v 60 120 39') || obj.includes('v 60 120 21'), 'brak przesunięcia świata');
});

test('obj-export: OBJ bez normalnych/UV używa f v i nadaje unikalne nazwy materiałów', () => {
  const scene = new THREE.Scene();
  const m1 = new THREE.MeshBasicMaterial({ color: 0xff0000, name: 'material' });
  const m2 = new THREE.MeshBasicMaterial({ color: 0x00ff00, name: 'material' });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0]), 3));
  scene.add(new THREE.Mesh(g, m1));
  const g2 = g.clone();
  const mesh2 = new THREE.Mesh(g2, m2);
  mesh2.position.x = 100;
  scene.add(mesh2);
  const obj = exportSceneOBJ(scene);
  assert.equal((obj.match(/^f /gm) || []).length, 2);
  assert.ok(/^f 1 2 3$/m.test(obj));
  assert.ok(obj.includes('usemtl material\n'));
  assert.ok(obj.includes('usemtl material_2\n'));
  // brak vn/vt – same wierzchołki
  assert.equal((obj.match(/^vn /gm) || []).length, 0);
});

test('obj-export: MTL ma Kd, Ns, d i strony PBR', () => {
  const mtl = exportSceneMTL(sampleScene());
  assert.ok(mtl.includes('newmtl Drewno'));
  assert.ok(mtl.includes('newmtl Metal'));
  assert.ok(/Kd \d/.test(mtl), 'brak Kd Drewno: ' + mtl);
  assert.ok(/Ns 301/.test(mtl)); // roughness 0.4 → (1-0.4)*500+1
  assert.ok(mtl.includes('d 1'));
});
