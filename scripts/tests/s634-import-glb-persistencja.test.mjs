// S634: import GLB/GLTF (drag&drop + Plik → Import), trwały zapis modelu w projekcie (base64, limit 5 MB), restore po reloadzie, ?share=/read-only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as mi from '../../public/js/model-import.js';
import * as versioning from '../../public/js/versioning.js';
import { normalizeProject, MAX_IMPORTED_MODELS_BYTES } from '../../public/js/project-schema.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
if (typeof globalThis.ProgressEvent === 'undefined') globalThis.ProgressEvent = class ProgressEvent { constructor(type, init) { this.type = type; Object.assign(this, init || {}); } };

function cubeGltf(bin) {
  const positions = new Float32Array([
    -1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1,
    -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1
  ]);
  const indices = new Uint16Array([
    0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1,
    1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0
  ]);
  const buf = Buffer.concat([Buffer.from(positions.buffer), Buffer.from(indices.buffer)]);
  const g = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    buffers: [{ byteLength: buf.length, uri: bin ? undefined : 'data:application/octet-stream;base64,' + buf.toString('base64') }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: positions.byteLength, target: 34962 }, { buffer: 0, byteOffset: positions.byteLength, byteLength: indices.byteLength, target: 34963 }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 8, type: 'VEC3', min: [-1, -1, -1], max: [1, 1, 1] },
      { bufferView: 1, componentType: 5123, count: 36, type: 'SCALAR' }
    ]
  };
  if (bin) delete g.buffers[0].uri;
  return { g, buf };
}
function gltfText() { return JSON.stringify(cubeGltf(false).g); }
function glbBuffer() {
  const { g, buf } = cubeGltf(true);
  const jb = Buffer.from(JSON.stringify(g), 'utf8');
  const jl = Math.ceil(jb.length / 4) * 4;
  const bl = Math.ceil(buf.length / 4) * 4;
  const total = 12 + 8 + jl + 8 + bl;
  const out = Buffer.alloc(total);
  out.writeUInt32LE(0x46546C67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(total, 8);
  out.writeUInt32LE(jl, 12); out.writeUInt32LE(0x4E4F534A, 16); jb.copy(out, 20);
  for (let i = jb.length; i < jl; i++) out[20 + i] = 0x20;
  out.writeUInt32LE(bl, 20 + jl); out.writeUInt32LE(0x004E4942, 24 + jl); buf.copy(out, 28 + jl);
  return out;
}
function setup() {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2600, depth: 4000 });
  store.state.name = 'S634';
}
const OBJ_CUBE = 'v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nvt 0 0\nvn 0 0 1\nf 1/1/1 2/1/1 3/1/1 4/1/1\n';

test('S634: GLB/GLTF — walidacja, import z pliku i przez drag&drop/menu', async () => {
  assert.ok(mi.MODEL_IMPORT_EXTS.includes('glb') && mi.MODEL_IMPORT_EXTS.includes('gltf'));
  assert.equal(mi.isModelImportName('lampa.glb'), true);
  assert.equal(mi.isModelImportName('lampa.gltf'), true);
  assert.equal(mi.validateModelImportFile({ name: 'a.glb', size: 100 }).ok, true);
  assert.equal(mi.validateModelImportFile({ name: 'a.gltf', size: 100 }).ok, true);
  assert.equal(mi.validateModelImportFile({ name: 'a.exe', size: 100 }).ok, false);

  setup();
  const json = gltfText();
  let reg = null;
  const r1 = await mi.importModelFile({ name: 'kostka.gltf', size: json.length, text: json }, { height: 300, x: 100, z: -200, register: (k, g) => { reg = { k, g }; return true; } });
  assert.equal(r1.ok, true, JSON.stringify(r1));
  assert.equal(r1.info.format, 'gltf');
  assert.equal(r1.element.type, 'model');
  assert.equal(r1.element.customModel, true);
  assert.equal(r1.element.modelFormat, 'gltf');
  assert.ok(r1.element.width > 250 && r1.element.height > 250 && r1.element.depth > 250, 'wymiary po normalizacji: ' + [r1.element.width, r1.element.height, r1.element.depth]);
  assert.ok(reg && reg.k === r1.element.model, 'GLTF zarejestrowany w scenie');
  const bb = new THREE.Box3().setFromObject(reg.g);
  assert.ok(Math.abs((bb.max.y - bb.min.y) - 300) < 2, 'wysokość 300 mm: ' + (bb.max.y - bb.min.y));

  const glb = glbBuffer();
  let reg2 = null;
  const r2 = await mi.importModelFile({ name: 'kostka.glb', size: glb.length, buffer: glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength) }, { height: 450, register: (k, g) => { reg2 = { k, g }; return true; } });
  assert.equal(r2.ok, true, JSON.stringify(r2));
  assert.equal(r2.info.format, 'glb');
  assert.equal(r2.element.modelFormat, 'glb');
  assert.ok(reg2 && reg2.k === r2.element.model, 'GLB zarejestrowany w scenie');
  const bb2 = new THREE.Box3().setFromObject(reg2.g);
  assert.ok(Math.abs((bb2.max.y - bb2.min.y) - 450) < 2, 'wysokość 450 mm: ' + (bb2.max.y - bb2.min.y));
  // uszkodzony GLB → czytelny błąd
  const bad = await mi.importModelFile({ name: 'bad.glb', size: 16, buffer: new Uint8Array(16).buffer }, { register: () => true });
  assert.equal(bad.ok, false);
  assert.ok(bad.error === 'corrupt' || bad.error === 'empty' || bad.error === 'noMesh');
});

test('S634: trwały zapis w projekcie (base64, limit 5 MB) i odtworzenie po reloadzie (GLTF + OBJ)', async () => {
  setup();
  const json = gltfText();
  const r = await mi.importModelFile({ name: 'kostka.gltf', size: json.length, text: json }, { height: 300, register: () => true });
  assert.equal(r.ok, true);
  const key = r.element.model;
  const models = store.state.importedModels || {};
  assert.ok(models[key], 'model zapisany w state.importedModels');
  assert.equal(models[key].format, 'gltf');
  assert.ok(models[key].data && models[key].data.length > 50, 'base64 z geometrią');
  assert.equal(mi.base64ToBytes(models[key].data).length, models[key].size, 'base64 dekoduje się do rozmiaru źródła');
  // OBJ też jest trwały
  const obj = await mi.importModelFile({ name: 'objek.obj', size: OBJ_CUBE.length, text: OBJ_CUBE }, { height: 200, register: () => true });
  assert.equal(obj.ok, true);
  assert.equal(store.state.importedModels[obj.element.model].format, 'obj');

  // zapis projektu → symulowany reload (nowy pusty store) → applyProjectData
  const saved = store.serializeProject();
  assert.ok(saved.importedModels[key] && saved.importedModels[obj.element.model], 'serializeProject zawiera modele');
  const jsonSaved = JSON.stringify(saved);
  resetStore(store);
  assert.deepEqual(Object.keys(store.state.importedModels || {}), [], 'po resecie brak modeli');
  store.applyProjectData(JSON.parse(jsonSaved));
  assert.ok(store.state.importedModels[key], 'projekt po wczytaniu ma model');
  assert.ok(store.state.elements.some((e) => e.model === key && e.customModel), 'element modelu w projekcie');
  // restore: rejestracja w scenie
  const got = new Map();
  const rr = await mi.restoreImportedModels({ register: (k, g) => { got.set(k, g); return true; } });
  assert.equal(rr.ok, true, JSON.stringify(rr));
  assert.ok(rr.restored.includes(key), 'GLTF przywrócony: ' + JSON.stringify(rr.restored));
  assert.ok(rr.restored.includes(obj.element.model), 'OBJ przywrócony');
  assert.ok(got.has(key) && got.has(obj.element.model), 'modele zarejestrowane w scenie po reloadzie');
  const bb = new THREE.Box3().setFromObject(got.get(key));
  assert.ok(Math.abs((bb.max.y - bb.min.y) - 300) < 2, 'przywrócony model ma wysokość 300 mm');

  // limit 5 MB: przekroczenie → czytelny błąd, normalizacja odrzuca za duże
  const tooBig = mi.storeImportedModel('big.model', { format: 'glb', name: 'big.glb', size: MAX_IMPORTED_MODELS_BYTES + 1, data: 'AAAA' });
  assert.equal(tooBig.ok, false);
  assert.equal(tooBig.error, 'tooBigProject');
  assert.ok(tooBig.message && tooBig.message !== 'modelImport.err.tooBigProject' && tooBig.message.length > 10, 'czytelny komunikat limitu: ' + tooBig.message);
  assert.equal(i18n.tIn('modelImport.err.tooBigProject', 'pl') !== 'modelImport.err.tooBigProject', true);
  const norm = normalizeProject({ name: 'limit', elements: [], importedModels: { ok: { format: 'obj', name: 'a.obj', size: 10, data: 'AAAA' }, huge: { format: 'glb', name: 'h.glb', size: MAX_IMPORTED_MODELS_BYTES + 5, data: 'AAAA' } } });
  assert.ok(norm.importedModels.ok, 'mały model zachowany');
  assert.ok(!norm.importedModels.huge, 'za duży model odrzucony przez sanityzację');
});

test('S634: ?share=/link read-only z modelem — w limicie albo czytelny komunikat', async () => {
  setup();
  const json = gltfText();
  const r = await mi.importModelFile({ name: 'kostka.gltf', size: json.length, text: json }, { height: 300, register: () => true });
  assert.equal(r.ok, true);
  const saved = store.serializeProject();
  const url = await versioning.buildReadOnlyUrl('https://example.com/', saved, { slug: 's634' });
  assert.equal(url.ok, true, 'mały model mieści się w linku read-only: ' + JSON.stringify({ len: url.length, max: url.max, reason: url.reason }));
  assert.ok(url.url.includes('#p='), 'payload w URL');
  // duży model (ale < 5 MB) → link za długi → czytelny komunikat w UI
  let rnd = '', seed = 1234567;
  for (let i = 0; i < 40000; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; rnd += 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'[seed % 64]; }
  store.state.importedModels['big.gltf'] = { format: 'gltf', name: 'big.gltf', size: 30000, height: 300, data: rnd };
  const big = store.serializeProject();
  const bad = await versioning.buildReadOnlyUrl('https://example.com/', big, { slug: 's634' });
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'too-long');
  const app = read('public/app.js');
  assert.ok(app.includes('ver.linkTooLongModels'), 'app.js: komunikat o zbyt długim linku z modelem');
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  for (const k of ['ver.linkTooLongModels', 'modelImport.err.tooBigProject']) assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'klucz PL/EN: ' + k);
});

test('S634: UI — menu Plik → Import (GLB/GLTF), drag&drop i restore po wczytaniu projektu', () => {
  const html = read('public/index.html');
  assert.ok(/id="file-import-model"[^>]*accept="[^"]*\.glb[^"]*\.gltf/.test(html), 'input akceptuje GLB/GLTF');
  const json = read('public/js/i18n.js');
  assert.ok(json.includes('OBJ/FBX/GLB/GLTF'), 'etykieta menu PL/EN zawiera GLB/GLTF');
  const src = read('public/js/model-import.js');
  assert.ok(src.includes("from 'three/addons/loaders/GLTFLoader.js'") && src.includes('parseGLTFData'), 'GLTFLoader w module importu');
  assert.ok(src.includes('export async function restoreImportedModels') && src.includes('storeImportedModel'), 'restore i zapis modeli');
  assert.ok(src.includes('export function bindModelImport') && src.includes('dragover') && src.includes('drop'), 'drag&drop');
  const app = read('public/app.js');
  assert.ok(app.includes('restoreImportedModels'), 'app.js: restore po wczytaniu');
  assert.ok(app.includes('afterProjectLoad') && /afterProjectLoad = \(\) => \{[\s\S]{0,400}restoreImportedModels/.test(app), 'restore w hooku afterProjectLoad');
});
