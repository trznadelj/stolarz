import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as gltfExport from '../../public/js/gltf-export.js';

test('gltf-export: sceneToMeshes zbiera geometrie i materialy PBR', () => {
  const scene = new THREE.Scene();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(100, 200, 18),
    new THREE.MeshStandardMaterial({ color: 0x805030, roughness: 0.4, metalness: 0.1, name: 'wood' })
  );
  box.position.set(10, 20, 30);
  box.rotation.y = Math.PI / 4;
  scene.add(box);
  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(50, 50, 50),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 1, name: 'metal' })
  );
  scene.add(panel);

  const meshes = gltfExport.sceneToMeshes(scene);
  assert.equal(meshes.length, 2);
  // kostka = 24 wierzchołków
  assert.equal(meshes[0].positions.length, 24 * 3);
  assert.equal(meshes[0].material.roughness, 0.4);
  assert.equal(meshes[0].material.metallic, 0.1);
  // transformacja świata wpływa na współrzędne (pierwszy wierzchołek kostki przesunięty)
  const px = meshes[0].positions[0];
  assert.notEqual(px, -50, 'transformacja świata powinna być wpleciona w geometrię');
});

test('gltf-export: exportSceneGLBBytes daje poprawny GLB', () => {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.5, metalness: 0.0 })));
  const bytes = gltfExport.exportSceneGLBBytes(scene);
  assert.ok(bytes instanceof Uint8Array);
  assert.equal(bytes[0], 0x67); // 'g'
  assert.equal(bytes[1], 0x6c); // 'l'
  assert.equal(bytes[2], 0x54); // 'T'
  assert.equal(bytes[3], 0x46); // 'F'
  assert.equal(bytes[4], 2); // version (little-endian: 0x02 0x00 0x00 0x00)
});

test('gltf-export: heightToNormalMap zamienia height map na mapę normal', () => {
  // płaska mapa → normalne skierowane w +Z (b≈255)
  const flat = new Uint8ClampedArray(4 * 4 * 4).fill(128);
  const nrm = gltfExport.heightToNormalMap(flat, 4, 4, 2);
  assert.equal(nrm.length, 4 * 4 * 4);
  const o = (1 * 4 + 1) * 4;
  assert.equal(nrm[o + 2], 255); // nz=1
  assert.equal(nrm[o + 3], 255); // alpha
  // gradient w X → kanał R (nx) różny od 128
  const grad = new Uint8ClampedArray(4 * 4 * 4);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) grad[(y * 4 + x) * 4] = x * 85; // 0..255
  const nrm2 = gltfExport.heightToNormalMap(grad, 4, 4, 2);
  const o2 = (1 * 4 + 1) * 4;
  assert.notEqual(nrm2[o2], 128, 'kanał R odzwierciedla gradient X');
});
