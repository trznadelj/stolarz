#!/usr/bin/env node
// Generator własnych modeli GLB zawiasów (public/models/hinge-<typ>-<door|fixed>.glb).
// Geometria pochodzi z public/js/hinge-shapes.js (własna, proceduralna — bez cudzych plików).
// Użycie: node scripts/gen-hinge-models.mjs
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const THREE_PATH = path.join(ROOT, 'public/vendor/three/three.module.js');
const SHAPES_PATH = path.join(ROOT, 'public/js/hinge-shapes.js');
const OUT_DIR = path.join(ROOT, 'public/models');
const WIDTH = 600, THICKNESS = 18; // układ eksportu: drzwi 600 mm (półszerokość 300), grubość 18

const threeSrc = await readFile(THREE_PATH, 'utf8');
const THREE = await import('data:text/javascript;base64,' + Buffer.from(threeSrc).toString('base64'));
const shapesSrc = await readFile(SHAPES_PATH, 'utf8');
const { buildHingeShape, HINGE_SHAPE_TYPES } = await import('data:text/javascript;base64,' + Buffer.from(shapesSrc).toString('base64'));

function pad4(buf, fill) {
  const rem = buf.length % 4;
  if (!rem) return buf;
  return Buffer.concat([buf, Buffer.alloc(4 - rem, fill)]);
}

function buildGLB(group) {
  group.updateMatrixWorld(true);
  const chunks = [];
  let offset = 0;
  const bufferViews = [];
  const accessors = [];
  const meshes = [];
  const nodes = [];
  const materials = [];
  const matIndex = new Map();
  function addView(buf, target) {
    const b = pad4(buf, 0);
    const bv = { buffer: 0, byteOffset: offset, byteLength: buf.length };
    if (target) bv.target = target;
    chunks.push(b);
    offset += b.length;
    bufferViews.push(bv);
    return bufferViews.length - 1;
  }
  function addAccessor(arr, compType, type, target, withBounds) {
    const bv = addView(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), target);
    const acc = { bufferView: bv, componentType: compType, count: type === 'VEC3' ? arr.length / 3 : arr.length, type };
    if (withBounds) {
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < arr.length; i += 3) for (let k = 0; k < 3; k++) { const v = arr[i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
      acc.min = min; acc.max = max;
    }
    accessors.push(acc);
    return accessors.length - 1;
  }
  function matFor(m) {
    if (matIndex.has(m.uuid)) return matIndex.get(m.uuid);
    const idx = materials.length;
    matIndex.set(m.uuid, idx);
    const c = m.color || { r: 0.5, g: 0.5, b: 0.5 };
    materials.push({
      name: m.name || 'Mat',
      pbrMetallicRoughness: {
        baseColorFactor: [c.r, c.g, c.b, 1],
        metallicFactor: m.metalness != null ? m.metalness : 0,
        roughnessFactor: m.roughness != null ? m.roughness : 0.5
      }
    });
    return idx;
  }
  const list = [];
  group.traverse((o) => { if (o.isMesh && o.geometry) list.push(o); });
  // scalenie geometrii wg materiału (draw calls: max 2-3 na część zawiasu)
  const buckets = new Map();
  for (const o of list) {
    const g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const mi = matFor(o.material);
    if (!buckets.has(mi)) buckets.set(mi, { positions: [], normals: [], indices: [] });
    const bk = buckets.get(mi);
    const base = bk.positions.length / 3;
    for (let i = 0; i < pos.count; i++) {
      bk.positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      bk.normals.push(nor ? nor.getX(i) : 0, nor ? nor.getY(i) : 0, nor ? nor.getZ(i) : 1);
    }
    if (g.index) {
      const src = g.index.array;
      for (let i = 0; i < src.length; i++) bk.indices.push(base + src[i]);
    } else {
      for (let i = 0; i < pos.count; i++) bk.indices.push(base + i);
    }
    g.dispose();
  }
  for (const [mi, bk] of buckets) {
    const posArr = new Float32Array(bk.positions);
    const norArr = new Float32Array(bk.normals);
    const idxArr = posArr.length / 3 > 65535 ? new Uint32Array(bk.indices) : new Uint16Array(bk.indices);
    const aPos = addAccessor(posArr, 5126, 'VEC3', 34962, true);
    const aNor = addAccessor(norArr, 5126, 'VEC3', 34962, false);
    const aIdx = addAccessor(idxArr, idxArr instanceof Uint16Array ? 5123 : 5125, 'SCALAR', 34963, false);
    const meshIdx = meshes.length;
    const matName = materials[mi].name;
    meshes.push({ name: matName, primitives: [{ attributes: { POSITION: aPos, NORMAL: aNor }, indices: aIdx, material: mi, mode: 4 }] });
    nodes.push({ mesh: meshIdx, name: matName });
  }
  const bin = chunks.length ? Buffer.concat(chunks) : Buffer.alloc(0);
  const json = {
    asset: { version: '2.0', generator: 'Stolarz gen-hinge-models (hinge-shapes.js)' },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes, meshes, materials, accessors, bufferViews,
    buffers: [{ byteLength: bin.length }]
  };
  const jsonBuf = pad4(Buffer.from(JSON.stringify(json), 'utf8'), 0x20);
  const binBuf = pad4(bin, 0);
  const total = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546C67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(total, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(jsonBuf.length, 0); jh.writeUInt32LE(0x4E4F534A, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(binBuf.length, 0); bh.writeUInt32LE(0x004E4942, 4);
  return Buffer.concat([header, jh, jsonBuf, bh, binBuf]);
}

await mkdir(OUT_DIR, { recursive: true });
for (const type of HINGE_SHAPE_TYPES) {
  const shape = buildHingeShape(THREE, type, { width: WIDTH, thickness: THICKNESS });
  for (const part of ['door', 'fixed']) {
    const glb = buildGLB(shape[part]);
    const file = path.join(OUT_DIR, 'hinge-' + type + '-' + part + '.glb');
    await writeFile(file, glb);
    console.log('zapisano', path.basename(file), glb.length, 'B');
  }
}
console.log('HINGE MODELS DONE');
