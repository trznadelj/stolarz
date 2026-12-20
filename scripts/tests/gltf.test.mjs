import test from 'node:test';
import assert from 'node:assert/strict';
import * as gltf from '../../public/js/gltf.js';

function decodeGLB(buf) {
  const dv = new DataView(buf);
  assert.equal(dv.getUint32(0, true), 0x46546c67, 'magic glTF');
  assert.equal(dv.getUint32(4, true), 2, 'version 2');
  const total = dv.getUint32(8, true);
  assert.equal(total, buf.byteLength, 'total length matches');
  let p = 12;
  const jsonLen = dv.getUint32(p, true); p += 4;
  const jsonType = dv.getUint32(p, true); p += 4;
  assert.equal(jsonType, 0x4e4f534a, 'JSON chunk type');
  const jsonBytes = new Uint8Array(buf, p, jsonLen); p += jsonLen;
  const json = JSON.parse(new TextDecoder().decode(jsonBytes));
  const binLen = dv.getUint32(p, true); p += 4;
  const binType = dv.getUint32(p, true); p += 4;
  assert.equal(binType, 0x004e4942, 'BIN chunk type');
  const bin = new Uint8Array(buf, p, binLen);
  return { total, json, bin, binLen };
}

test('gltf: encodeGLB z kostką tworzy poprawny GLB', () => {
  const mesh = gltf.boxMesh('cube', 100, 200, 18, { name: 'wood', color: [0.5, 0.4, 0.3, 1], metallic: 0.02, roughness: 0.5 });
  const buf = gltf.encodeGLBBytes([mesh]);
  assert.ok(buf instanceof Uint8Array);
  const { json, bin } = decodeGLB(buf.buffer);

  assert.equal(json.asset.version, '2.0');
  assert.equal(json.meshes.length, 1);
  assert.equal(json.nodes.length, 1);
  assert.equal(json.nodes[0].mesh, 0);
  assert.equal(json.materials.length, 1);
  assert.equal(json.materials[0].name, 'wood');
  const pbr = json.materials[0].pbrMetallicRoughness;
  assert.deepEqual(pbr.baseColorFactor, [0.5, 0.4, 0.3, 1]);
  assert.equal(pbr.metallicFactor, 0.02);
  assert.equal(pbr.roughnessFactor, 0.5);

  // accessory POSITION / NORMAL / TEXCOORD_0 / indices
  const prim = json.meshes[0].primitives[0];
  assert.equal(typeof prim.attributes.POSITION, 'number');
  assert.equal(typeof prim.attributes.NORMAL, 'number');
  assert.equal(typeof prim.attributes.TEXCOORD_0, 'number');
  assert.equal(typeof prim.indices, 'number');
  // 24 wierzchołki, 36 indeksów
  const posAcc = json.accessors[prim.attributes.POSITION];
  assert.equal(posAcc.count, 24);
  assert.equal(posAcc.type, 'VEC3');
  const idxAcc = json.accessors[prim.indices];
  assert.equal(idxAcc.count, 36);
  // min/max dla SCALAR muszą być tablicami (specyfikacja glTF), nie liczbami
  assert.deepEqual(idxAcc.min, [0]);
  assert.deepEqual(idxAcc.max, [23]);
  // bufor BIN ma rozsądny rozmiar (24*12 + 24*12 + 24*8 + 36*2 = 288+288+192+72 = 840)
  assert.ok(json.buffers[0].byteLength >= 840, 'BIN byteLength=' + json.buffers[0].byteLength);
});

test('gltf: współczynniki PBR różnych materiałów', () => {
  const m1 = gltf.boxMesh('a', 10, 10, 10, { name: 'metal', color: [0.9, 0.9, 0.9, 1], metallic: 1, roughness: 0.1 });
  const m2 = gltf.boxMesh('b', 10, 10, 10, { name: 'mat', color: [0.2, 0.2, 0.2, 1], metallic: 0, roughness: 0.9 });
  const { json } = decodeGLB(gltf.encodeGLBBytes([m1, m2]).buffer);
  assert.equal(json.materials.length, 2);
  assert.equal(json.materials[0].pbrMetallicRoughness.metallicFactor, 1);
  assert.equal(json.materials[1].pbrMetallicRoughness.roughnessFactor, 0.9);
});

test('gltf: tekstura baseColorTexture dołącza obraz i sampler', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
  const mesh = gltf.boxMesh('tex', 10, 10, 10, { name: 'wood', color: [0.5, 0.4, 0.3, 1], metallic: 0, roughness: 0.5, baseColorTexture: { data: png, mimeType: 'image/png' } });
  const { json } = decodeGLB(gltf.encodeGLBBytes([mesh]).buffer);
  assert.equal(json.materials[0].pbrMetallicRoughness.baseColorTexture.index, 0);
  assert.ok(json.images.length === 1);
  assert.equal(json.images[0].mimeType, 'image/png');
  assert.ok(json.textures.length === 1);
  assert.ok(json.samplers.length === 1);
  const imgView = json.bufferViews[json.images[0].bufferView];
  assert.equal(imgView.byteLength, 8);
});

test('gltf: normalTexture dołącza obraz i sampler jako mapę normal', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 9, 9, 9, 9]);
  const mesh = gltf.boxMesh('nrm', 10, 10, 10, { name: 'wood', color: [0.5, 0.4, 0.3, 1], metallic: 0, roughness: 0.5, normalTexture: { data: png, mimeType: 'image/png' } });
  const { json } = decodeGLB(gltf.encodeGLBBytes([mesh]).buffer);
  assert.equal(json.materials[0].normalTexture.index, 0);
  assert.equal(json.materials[0].pbrMetallicRoughness.baseColorTexture, undefined);
  assert.equal(json.images.length, 1);
  assert.equal(json.images[0].mimeType, 'image/png');
  assert.equal(json.textures.length, 1);
  assert.equal(json.samplers.length, 1);
});

test('gltf: baseColorTexture + normalTexture razem dają dwa obrazy', () => {
  const a = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const b = new Uint8Array([8, 7, 6, 5, 4, 3, 2, 1]);
  const mesh = gltf.boxMesh('both', 10, 10, 10, { name: 'wood', color: [0.5, 0.4, 0.3, 1], metallic: 0, roughness: 0.5, baseColorTexture: { data: a, mimeType: 'image/png' }, normalTexture: { data: b, mimeType: 'image/png' } });
  const { json } = decodeGLB(gltf.encodeGLBBytes([mesh]).buffer);
  assert.equal(json.materials[0].pbrMetallicRoughness.baseColorTexture.index, 0);
  assert.equal(json.materials[0].normalTexture.index, 1);
  assert.equal(json.images.length, 2);
  assert.equal(json.textures.length, 2);
});

test('gltf: anonimowe materiały o tej samej nazwie nie są sklejane', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
  const floorMat = { name: 'material', color: [1, 1, 1, 1], metallic: 0, roughness: 0.5, baseColorTexture: { data: png, mimeType: 'image/png' } };
  const wallMat = { name: 'material', color: [0.9, 0.9, 0.9, 1], metallic: 0, roughness: 0.8 };
  const m1 = gltf.boxMesh('podloga', 10, 1, 10, floorMat);
  const m2 = gltf.boxMesh('sciana', 10, 10, 1, wallMat);
  const { json } = decodeGLB(gltf.encodeGLBBytes([m1, m2]).buffer);
  assert.equal(json.materials.length, 2);
  const floorIdx = json.meshes[0].primitives[0].material;
  const wallIdx = json.meshes[1].primitives[0].material;
  assert.notEqual(floorIdx, wallIdx);
  assert.ok(json.materials[floorIdx].pbrMetallicRoughness.baseColorTexture);
  assert.equal(json.materials[wallIdx].pbrMetallicRoughness.baseColorTexture, undefined);
  assert.equal(json.images.length, 1);
  assert.notEqual(json.materials[floorIdx].name, json.materials[wallIdx].name);
});

test('gltf: ten sam obiekt materiału jest współdzielony', () => {
  const mat = { name: 'wspolny', color: [0.5, 0.5, 0.5, 1], metallic: 0, roughness: 0.5 };
  const a = gltf.boxMesh('a', 10, 10, 10, mat);
  const b = gltf.boxMesh('b', 10, 10, 10, mat);
  const { json } = decodeGLB(gltf.encodeGLBBytes([a, b]).buffer);
  assert.equal(json.materials.length, 1);
  assert.equal(json.meshes[0].primitives[0].material, json.meshes[1].primitives[0].material);
});
