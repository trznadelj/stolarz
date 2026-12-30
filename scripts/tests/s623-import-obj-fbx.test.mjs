// S623: import modeli 3D OBJ (opcjonalnie MTL) i FBX jako dekoracja — parsowanie, skala mm, pozycja, nazwa z pliku,
// rejestracja w scenie, limity rozmiaru i komunikaty błędów; loadery three lokalnie (bez CDN).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as mi from '../../public/js/model-import.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

const OBJ_CUBE = [
  '# test cube',
  'o TestCube',
  'v 0 0 0', 'v 100 0 0', 'v 100 100 0', 'v 0 100 0',
  'v 0 0 100', 'v 100 0 100', 'v 100 100 100', 'v 0 100 100',
  'vt 0 0', 'vt 1 0', 'vt 1 1', 'vt 0 1',
  'vn 0 0 1', 'vn 0 0 -1',
  'usemtl TestMat',
  'f 1/1/1 2/2/1 3/3/1 4/4/1',
  'f 5/1/2 6/2/2 7/3/2 8/4/2',
  'f 1/1/1 5/2/1 6/3/1 2/4/1',
  'f 2/1/2 6/2/2 7/3/2 3/4/2',
  'f 3/1/1 7/2/1 8/3/1 4/4/1',
  'f 4/1/2 8/2/2 5/3/2 1/4/2'
].join('\n');
const MTL_RED = ['newmtl TestMat', 'Kd 1.0 0.0 0.0', 'Ka 0.1 0.0 0.0', 'Ks 0.0 0.0 0.0', 'Ns 10'].join('\n');
const FBX_CUBE = [
  '; FBX 7.4.0 project file',
  'FBXHeaderExtension:  {', '\tFBXHeaderVersion: 1003', '\tFBXVersion: 7400', '}',
  'GlobalSettings:  {', '\tVersion: 1000', '\tProperties70:  {', '\t}', '}',
  'Objects:  {',
  '\tGeometry: 1001, "Geometry::Cube", "Mesh" {',
  '\t\tVertices: *24 {', '\t\t\ta: 0,0,0,100,0,0,100,100,0,0,100,0,0,0,100,100,0,100,100,100,100,0,100,100', '\t\t}',
  '\t\tPolygonVertexIndex: *24 {', '\t\t\ta: 0,1,2,-3,4,5,6,-7,0,1,5,-4,1,2,6,-5,2,3,7,-6,3,0,4,-7', '\t\t}',
  '\t\tGeometryVersion: 124', '\t}',
  '\tModel: 2001, "Model::Cube", "Mesh" {', '\t\tVersion: 232', '\t\tProperties70:  {', '\t\t}', '\t\tShading: T', '\t\tCulling: "CullingOff"', '\t}',
  '}',
  'Connections:  {', '\tC: "OO",1001,2001', '}'
].join('\n');

test('S623a: OBJ + MTL — parser, skala do mm, nazwa z pliku, pozycja, materiały, rejestracja w scenie', async () => {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  const parsed = mi.parseOBJText(OBJ_CUBE, MTL_RED);
  assert.equal(parsed.ok, true, 'OBJ sparsowany');
  assert.equal(parsed.format, 'obj');
  assert.ok(parsed.triangles >= 10, 'trójkąty policzone (' + parsed.triangles + ')');
  assert.ok(parsed.mtl.some((m) => m.name === 'TestMat'), 'MTL: materiał TestMat');
  const red = parsed.mtl.find((m) => m.name === 'TestMat');
  assert.ok(red && (red.color & 0xff0000) > 0, 'MTL: kolor czerwony zastosowany (0x' + (red.color || 0).toString(16) + ')');
  let registered = null;
  const file = { name: 'krzeslo-test.obj', size: OBJ_CUBE.length, text: OBJ_CUBE };
  const res = await mi.importModelFile(file, { height: 450, x: 120, z: -80, mtlText: MTL_RED, register: (k, g) => { registered = { k, g }; return true; } });
  assert.equal(res.ok, true, 'import OK: ' + JSON.stringify(res));
  assert.ok(registered && registered.k === res.element.model, 'model zarejestrowany w scenie pod kluczem elementu');
  assert.match(res.element.model, /^imported-.*\.obj$/, 'klucz modelu imported-*.obj');
  assert.equal(res.element.type, 'model', 'element jako dekoracja (model)');
  assert.equal(res.element.customModel, true);
  assert.equal(res.element.name, 'krzeslo-test', 'nazwa z pliku (bez rozszerzenia)');
  assert.equal(res.element.modelFormat, 'obj');
  assert.equal(res.element.transform.x, 120, 'pozycja X');
  assert.equal(res.element.transform.z, -80, 'pozycja Z');
  assert.equal(Math.round(res.element.height), 450, 'wysokość 450 mm (skalowanie do mm)');
  assert.ok(res.element.width > 0 && res.element.depth > 0, 'szerokość/głębokość policzone');
  assert.ok(res.element.transform.y === 0, 'baza na podłodze');
  // grupa zarejestrowana: bbox 450 mm wysokości, baza y=0, środek x/z = 0
  const bb = new THREE.Box3().setFromObject(registered.g);
  const size = bb.getSize(new THREE.Vector3());
  const ctr = bb.getCenter(new THREE.Vector3());
  assert.ok(Math.abs(size.y - 450) < 1, 'bbox wysokość 450 (jest ' + size.y.toFixed(1) + ')');
  assert.ok(Math.abs(bb.min.y) < 0.5, 'baza modelu na y=0');
  assert.ok(Math.abs(ctr.x) < 0.5 && Math.abs(ctr.z) < 0.5, 'wyśrodkowany w X/Z');
  assert.equal(store.state.elements.length, 1, 'element dodany do projektu');
  assert.equal(res.info.materials.includes('TestMat'), true, 'materiał zachowany');
});

test('S623b: FBX (ASCII) — parsowanie, dekoracja w mm, trójkąty, rejestracja', async () => {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  const buf = new TextEncoder().encode(FBX_CUBE).buffer;
  const parsed = mi.parseFBXBuffer(buf);
  assert.equal(parsed.ok, true, 'FBX sparsowany: ' + JSON.stringify(parsed));
  assert.equal(parsed.format, 'fbx');
  assert.equal(parsed.meshes, 1);
  assert.ok(parsed.triangles >= 10, 'trójkąty FBX (' + parsed.triangles + ')');
  let registered = null;
  const res = await mi.importModelFile({ name: 'cube.fbx', size: buf.byteLength, buffer: buf }, { height: 300, register: (k, g) => { registered = { k, g }; return true; } });
  assert.equal(res.ok, true, 'import FBX OK: ' + JSON.stringify(res));
  assert.equal(res.element.name, 'cube', 'nazwa z pliku FBX');
  assert.equal(res.element.type, 'model');
  assert.equal(res.element.modelFormat, 'fbx');
  assert.equal(Math.round(res.element.height), 300);
  assert.equal(res.element.width, 300, 'sześcian 100/100/100 → 300×300×300 mm');
  assert.equal(res.element.depth, 300);
  assert.ok(registered && registered.k === res.element.model, 'FBX zarejestrowany w scenie');
  const bb = new THREE.Box3().setFromObject(registered.g);
  assert.ok(Math.abs((bb.max.y - bb.min.y) - 300) < 1, 'FBX bbox 300 mm');
});

test('S623c: błędy i limity — nieobsługiwany format, za duży plik, pusty, uszkodzony OBJ/FBX, brak siatki', async () => {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  assert.equal(mi.validateModelImportFile({ name: 'model.stl', size: 10 }).error, 'unsupported', 'STL nieobsługiwany');
  assert.equal(mi.validateModelImportFile({ name: 'model.obj', size: mi.MAX_MODEL_IMPORT_BYTES + 1 }).error, 'tooBig', 'limit rozmiaru (20 MB)');
  assert.equal(mi.validateModelImportFile({ name: 'model.obj', size: 0 }).error, 'empty', 'pusty plik');
  assert.equal(mi.MAX_MODEL_IMPORT_BYTES, 20 * 1024 * 1024, 'limit 20 MB');
  assert.equal(mi.isModelImportName('a.OBJ'), true);
  assert.equal(mi.isModelImportName('a.fbx'), true);
  assert.equal(mi.isModelImportName('a.mtl'), false, 'MTL to tylko załącznik');
  assert.equal(mi.isModelImportName('a.glb'), true, 'S634: GLB obsługiwany');
  // uszkodzony OBJ
  let r = await mi.importModelFile({ name: 'bad.obj', size: 20, text: 'to nie jest obj' }, { register: () => true });
  assert.equal(r.ok, false); assert.equal(r.error, 'corrupt');
  // OBJ bez siatki (tylko wierzchołki)
  r = await mi.importModelFile({ name: 'puste.obj', size: 30, text: 'v 0 0 0\nv 1 1 1\n' }, { register: () => true });
  assert.equal(r.ok, false); assert.equal(r.error, 'noMesh', 'brak ścian = brak siatki');
  // uszkodzony FBX
  const junk = new TextEncoder().encode('to nie jest fbx').buffer;
  r = await mi.importModelFile({ name: 'bad.fbx', size: junk.byteLength, buffer: junk }, { register: () => true });
  assert.equal(r.ok, false); assert.equal(r.error, 'corrupt');
  // puste bajty FBX
  r = await mi.importModelFile({ name: 'empty.fbx', size: 0, buffer: new ArrayBuffer(0) }, { register: () => true });
  assert.equal(r.ok, false); assert.equal(r.error, 'empty');
  // komunikaty błędów PL/EN istnieją
  for (const k of ['unsupported', 'tooBig', 'empty', 'corrupt', 'noMesh']) {
    assert.ok(i18n.tIn('modelImport.err.' + k, 'pl') && i18n.tIn('modelImport.err.' + k, 'en'), 'i18n błędu: ' + k);
  }
  assert.equal(store.state.elements.length, 0, 'błędne pliki nie tworzą elementów');
});

test('S623d: importModelFiles (OBJ + MTL razem) i bindModelImport/menu/drag-drop + lokalne loadery', async () => {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  const files = [
    { name: 'stol.obj', size: OBJ_CUBE.length, text: OBJ_CUBE },
    { name: 'stol.mtl', size: MTL_RED.length, text: MTL_RED }
  ];
  let toasts = [], alerts = [], changed = 0;
  let reg = 0;
  const res = await mi.importModelFiles(files, { toast: (m) => toasts.push(m), alert: (m) => alerts.push(m), afterStateChange: () => { changed++; }, register: (k, g) => { reg++; return true; }, height: 600 });
  assert.equal(res.ok, true, 'import wielu plików OK');
  assert.equal(res.imported.length, 1, 'jeden model (MTL jako załącznik)');
  assert.equal(reg, 1, 'rejestracja 1 modelu');
  assert.equal(store.state.elements.length, 1, 'jeden element w projekcie');
  assert.ok(toasts.some((t) => /Zaimportowano model: stol/.test(t)), 'toast z nazwą modelu: ' + toasts.join(' | '));
  assert.equal(changed, 1, 'afterStateChange wywołane raz');
  assert.equal(alerts.length, 0);
  // nieobsługiwane pliki → komunikat błędu
  const bad = await mi.importModelFiles([{ name: 'plik.txt', size: 5, text: 'x' }], { toast: (m) => toasts.push(m), alert: (m) => alerts.push(m) });
  assert.equal(bad.ok, false);
  assert.equal(bad.errors[0].error, 'unsupported');
  // UI: menu Import + hook + drag&drop + i18n
  const HTML = read('public/index.html');
  const APP = read('public/app.js');
  const MI = read('public/js/model-import.js');
  assert.ok(HTML.includes('id="file-import-model"'), 'menu: input pliku modelu');
  assert.ok(/accept="\.obj,\.mtl,\.fbx,\.glb,\.gltf/.test(HTML), 'menu: accept .obj/.mtl/.fbx/.glb/.gltf');
  assert.ok(HTML.includes('data-i18n="modelImport.menu"'), 'menu: i18n etykiety');
  assert.ok(APP.includes("import('./js/model-import.js').then((m) => { m.bindModelImport"), 'app.js: podpięcie importu modelu');
  assert.ok(APP.includes("'file-import-model-label'"), 'app.js: pozycja w widoczności menu');
  assert.ok(MI.includes("window.addEventListener('drop'"), 'drag&drop: drop na okno');
  assert.ok(MI.includes("window.addEventListener('dragover'"), 'drag&drop: dragover');
  assert.ok(MI.includes("if (hasModel(e)) { e.preventDefault(); }"), 'drag&drop: tylko pliki OBJ/FBX przechwytywane');
  // loadery three lokalnie (bez CDN)
  for (const f of ['OBJLoader.js', 'MTLLoader.js', 'FBXLoader.js', 'libs/fflate.module.js', 'curves/NURBSCurve.js', 'curves/NURBSUtils.js']) {
    assert.ok(fs.existsSync(new URL('../../public/vendor/three/addons/' + (f.startsWith('libs/') || f.startsWith('curves/') ? '' : 'loaders/') + f, import.meta.url)), 'lokalny plik loadera: ' + f);
  }
  assert.ok(MI.includes("from 'three/addons/loaders/OBJLoader.js'"), 'import OBJLoader z vendor');
  assert.ok(MI.includes("from 'three/addons/loaders/FBXLoader.js'"), 'import FBXLoader z vendor');
  assert.ok(!/unpkg|jsdelivr|cdn/.test(MI), 'brak CDN w module importu');
  // scena: rejestracja importowanych modeli
  const SCENE = read('public/js/scene.js');
  assert.ok(SCENE.includes('export function registerImportedModel(key, group)'), 'scene: rejestracja importowanego modelu');
  assert.ok(SCENE.includes('modelCache.set(key, group)'), 'scene: model w modelCache');
  // i18n PL/EN pełne
  for (const k of ['modelImport.menu', 'modelImport.undo', 'modelImport.toast', 'modelImport.errTitle']) assert.ok(i18n.tIn(k, 'pl') && i18n.tIn(k, 'en'), 'i18n: ' + k);
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
});
