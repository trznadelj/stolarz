// S623: import modeli 3D OBJ (opcjonalnie MTL) i FBX jako dekoracja (type 'model').
// Parsuje plik lokalnymi loaderami three r160 (vendor/three/addons/loaders), skaluje do mm (wysokość docelowa),
// ustawia bazę na podłodze i rejestruje geometrię w scenie (modelCache) pod kluczem elementu.
import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as store from './store.js';
import * as i18n from './i18n.js';
import { MAX_IMPORTED_MODELS_BYTES } from './project-schema.js';

export const MAX_MODEL_IMPORT_BYTES = 20 * 1024 * 1024; // limit rozmiaru pliku modelu (20 MB)
export const MODEL_IMPORT_EXTS = ['obj', 'fbx', 'glb', 'gltf'];
export const MAX_PROJECT_MODEL_BYTES = MAX_IMPORTED_MODELS_BYTES;
export const DEFAULT_IMPORT_HEIGHT = 450; // mm — domyślna wysokość dekoracji po imporcie

export function modelImportExt(name) {
  const m = /\.([a-z0-9]+)$/i.exec(String(name || '').trim());
  return m ? m[1].toLowerCase() : '';
}
export function isModelImportName(name) { return MODEL_IMPORT_EXTS.indexOf(modelImportExt(name)) >= 0; }

function errCode(code, detail) {
  const key = 'modelImport.err.' + code;
  return { ok: false, error: code, message: i18n.t(key) || code, detail: detail || null };
}

export function validateModelImportFile(file) {
  const name = String((file && file.name) || '');
  const ext = modelImportExt(name);
  if (MODEL_IMPORT_EXTS.indexOf(ext) < 0) return errCode('unsupported', ext || name);
  const size = Number(file && file.size) || 0;
  if (size <= 0) return errCode('empty', name);
  if (size > MAX_MODEL_IMPORT_BYTES) return errCode('tooBig', { size, max: MAX_MODEL_IMPORT_BYTES });
  return { ok: true, ext, name, size };
}

function readText(file) {
  if (file && typeof file.text === 'string') return Promise.resolve(file.text);
  if (file && typeof file.text === 'function') return file.text();
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result || ''));
    fr.onerror = () => rej(new Error('read'));
    fr.readAsText(file);
  });
}
function readBuffer(file) {
  if (file && file.buffer instanceof ArrayBuffer) return Promise.resolve(file.buffer);
  if (file && typeof file.arrayBuffer === 'function') return file.arrayBuffer();
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = () => rej(new Error('read'));
    fr.readAsArrayBuffer(file);
  });
}

export function bytesToBase64(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let bin = ''; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}
export function base64ToBytes(b64) {
  if (typeof Buffer !== 'undefined') { const b = Buffer.from(String(b64 || ''), 'base64'); return new Uint8Array(b.buffer, b.byteOffset, b.byteLength); }
  const bin = atob(String(b64 || '')); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function utf8Bytes(str) { return new TextEncoder().encode(String(str || '')); }
function countMeshes(obj) {
  let meshes = 0, tris = 0;
  obj.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    const g = o.geometry;
    if (!g) return;
    const pos = g.attributes && g.attributes.position;
    if (g.index) tris += Math.floor(g.index.count / 3);
    else if (pos) tris += Math.floor(pos.count / 3);
  });
  return { meshes, tris };
}

export function parseOBJText(text, mtlText) {
  const src = String(text || '');
  if (!src.trim()) return errCode('empty', 'obj');
  if (!/^\s*(v|f|o|g)\s/m.test(src)) return errCode('corrupt', 'obj');
  let loader = new OBJLoader();
  let mtlColors = [];
  if (mtlText) {
    try {
      const ml = new MTLLoader();
      ml.setMaterialOptions({ side: THREE.DoubleSide });
      const mats = ml.parse(String(mtlText), '');
      mats.preload();
      loader = new OBJLoader();
      loader.setMaterials(mats);
      Object.keys(mats.materials || {}).forEach((k) => {
        const m = mats.materials[k];
        if (m && m.color && m.color.getHex) mtlColors.push({ name: k, color: m.color.getHex() });
      });
    } catch (e) { /* MTL uszkodzony — importujemy sam OBJ z materiałem domyślnym */ }
  }
  let obj;
  try { obj = loader.parse(src); } catch (e) { return errCode('corrupt', e && e.message); }
  const c = countMeshes(obj);
  if (!c.meshes) return errCode('noMesh', 'obj');
  obj.userData.importFormat = 'obj';
  obj.userData.importMtl = mtlColors;
  return { ok: true, object: obj, format: 'obj', meshes: c.meshes, triangles: c.tris, mtl: mtlColors };
}

export function parseFBXBuffer(buffer) {
  if (!buffer || !buffer.byteLength) return errCode('empty', 'fbx');
  let obj;
  try {
    const loader = new FBXLoader();
    obj = loader.parse(buffer, '');
  } catch (e) { return errCode('corrupt', e && e.message); }
  if (!obj) return errCode('corrupt', 'fbx');
  const c = countMeshes(obj);
  if (!c.meshes) return errCode('noMesh', 'fbx');
  obj.userData.importFormat = 'fbx';
  return { ok: true, object: obj, format: 'fbx', meshes: c.meshes, triangles: c.tris };
}

// S634: GLB/GLTF (GLTFLoader.parse; gltf z osadzonymi zasobami/data URI).
export function parseGLTFData(data, ext) {
  return new Promise((resolve) => {
    let loader;
    try { loader = new GLTFLoader(); } catch (e) { resolve(errCode('corrupt', e && e.message)); return; }
    try {
      loader.parse(data, '', (gltf) => {
        const obj = gltf && (gltf.scene || (gltf.scenes && gltf.scenes[0]));
        if (!obj) { resolve(errCode('corrupt', 'gltf')); return; }
        const c = countMeshes(obj);
        if (!c.meshes) { resolve(errCode('noMesh', ext)); return; }
        obj.userData.importFormat = ext;
        resolve({ ok: true, object: obj, format: ext, meshes: c.meshes, triangles: c.tris, animations: (gltf.animations || []).length });
      }, (err) => resolve(errCode('corrupt', err && (err.message || String(err)))));
    } catch (e) { resolve(errCode('corrupt', e && e.message)); }
  });
}

// S634: magazyn osadzonych modeli w projekcie (limit łączny 5 MB).
export function importedModelsBytes(models) {
  const m = models && typeof models === 'object' ? models : {};
  return Object.keys(m).reduce((a, k) => a + (Number(m[k] && m[k].size) || 0), 0);
}
export function storeImportedModel(key, rec) {
  if (!key || !rec || !rec.data) return errCode('corrupt', 'store');
  if (!store.state) return errCode('corrupt', 'state');
  if (!store.state.importedModels || typeof store.state.importedModels !== 'object') store.state.importedModels = {};
  const models = store.state.importedModels;
  const prev = models[key];
  const total = importedModelsBytes(models) - (prev ? Number(prev.size) || 0 : 0);
  const size = Number(rec.size) || 0;
  if (total + size > MAX_IMPORTED_MODELS_BYTES) return errCode('tooBigProject', { size, total, max: MAX_IMPORTED_MODELS_BYTES });
  models[key] = Object.assign({}, rec);
  return { ok: true, key, size, total: total + size };
}
export function removeImportedModel(key) {
  if (!store.state || !store.state.importedModels) return false;
  if (!store.state.importedModels[key]) return false;
  delete store.state.importedModels[key];
  return true;
}

// Skaluje model do mm (wysokość docelowa), centruje X/Z i stawia bazę na y=0. Zwraca grupę + wymiary.
export function normalizeImportedObject(root, opts) {
  const o = opts || {};
  const targetH = Math.max(10, Number(o.height) || DEFAULT_IMPORT_HEIGHT);
  root.updateMatrixWorld(true);
  const box0 = new THREE.Box3().setFromObject(root);
  const size0 = box0.getSize(new THREE.Vector3());
  if (!(size0.length() > 1e-6)) return errCode('noMesh', 'size');
  const vertical = size0.y > 1e-4 ? size0.y : Math.max(size0.x, size0.z);
  const scale = targetH / vertical;
  root.scale.multiplyScalar(scale);
  root.updateMatrixWorld(true);
  const box1 = new THREE.Box3().setFromObject(root);
  const center = box1.getCenter(new THREE.Vector3());
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= box1.min.y;
  root.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(root);
  const size2 = box2.getSize(new THREE.Vector3());
  const wrapper = new THREE.Group();
  wrapper.add(root);
  wrapper.updateMatrixWorld(true);
  // materiały i tekstury
  const matNames = new Set();
  let textures = 0;
  root.traverse((n) => {
    if (!n.isMesh) return;
    const mats = Array.isArray(n.material) ? n.material : [n.material];
    mats.forEach((m) => {
      if (!m) return;
      if (m.name) matNames.add(m.name);
      ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'].forEach((k) => { if (m[k]) textures++; });
    });
  });
  const c = countMeshes(root);
  return {
    ok: true, group: wrapper, root,
    width: Math.round(size2.x), height: Math.round(size2.y), depth: Math.round(size2.z),
    scale: Math.round(scale * 10000) / 10000,
    original: { width: Math.round(size0.x * 100) / 100, height: Math.round(size0.y * 100) / 100, depth: Math.round(size0.z * 100) / 100 },
    triangles: c.tris, meshes: c.meshes, materials: [...matNames], textures
  };
}

async function registerDefault(key, group) {
  const sc = await import('./scene.js');
  if (sc && typeof sc.registerImportedModel === 'function') return sc.registerImportedModel(key, group);
  return false;
}

// Import jednego pliku (File lub obiekt {name,size,text|buffer}) → element dekoracji + rejestracja w scenie.
export async function importModelFile(file, opts) {
  const o = opts || {};
  const val = validateModelImportFile(file);
  if (!val.ok) return val;
  let parsed, rawBytes = null, mtlText = '';
  try {
    if (val.ext === 'obj') {
      const txt = (typeof file.text === 'string') ? file.text : await readText(file);
      mtlText = o.mtlText || '';
      if (!mtlText && o.mtlFile) mtlText = await readText(o.mtlFile);
      rawBytes = utf8Bytes(txt);
      parsed = parseOBJText(txt, mtlText);
    } else if (val.ext === 'fbx' || val.ext === 'glb') {
      const buf = (file.buffer instanceof ArrayBuffer) ? file.buffer : await readBuffer(file);
      rawBytes = new Uint8Array(buf);
      parsed = val.ext === 'fbx' ? parseFBXBuffer(buf) : await parseGLTFData(buf, 'glb');
    } else if (val.ext === 'gltf') {
      const txt = (typeof file.text === 'string') ? file.text : await readText(file);
      rawBytes = utf8Bytes(txt);
      parsed = await parseGLTFData(txt, 'gltf');
    } else {
      parsed = errCode('unsupported', val.ext);
    }
  } catch (e) {
    return errCode('corrupt', e && e.message);
  }
  if (!parsed || !parsed.ok) return parsed || errCode('corrupt', val.name);
  const norm = normalizeImportedObject(parsed.object, { height: o.height });
  if (!norm.ok) return norm;
  const baseName = String(val.name).replace(/\.[^.]+$/, '') || ('model-' + Date.now());
  const key = 'imported-' + store.newId() + '.' + val.ext;
  if (o.persist !== false) {
    const rec = { format: val.ext, name: val.name, size: rawBytes ? rawBytes.length : 0, height: norm.height, data: bytesToBase64(rawBytes || new Uint8Array(0)) };
    if (mtlText) rec.mtl = mtlText;
    const stored = storeImportedModel(key, rec);
    if (!stored.ok) return stored;
  }
  const register = (typeof o.register === 'function') ? o.register : registerDefault;
  let registered = false;
  try { registered = await register(key, norm.group); } catch (e) { registered = false; }
  if (!registered) { try { const sc = await import('./scene.js'); if (sc && sc.registerImportedModel) registered = sc.registerImportedModel(key, norm.group); } catch (e) {} }
  const mat0 = store.state && store.state.materials && store.state.materials[0];
  const el = {
    id: store.newId(), type: 'model', model: key, name: baseName,
    customModel: true, modelFormat: val.ext, modelSourceName: val.name,
    materialId: (mat0 && mat0.id) || null,
    width: norm.width, height: norm.height, depth: norm.depth, grain: 0,
    transform: { x: Number(o.x) || 0, y: Number(o.y) || 0, z: Number(o.z) || 0, rx: 0, ry: Number(o.ry) || 0, rz: 0 }
  };
  if (typeof o.undo !== 'undefined' && o.pushUndo !== false && store.pushUndo) store.pushUndo(i18n.t('modelImport.undo'));
  store.state.elements.push(el);
  if (typeof o.afterPush === 'function') { try { o.afterPush(el, norm); } catch (e) {} }
  return { ok: true, element: el, info: { format: val.ext, name: baseName, sourceName: val.name, width: norm.width, height: norm.height, depth: norm.depth, scale: norm.scale, triangles: norm.triangles, materials: norm.materials, textures: norm.textures, mtl: parsed.mtl || [], key } };
}

// Import z UI: obsługuje wiele plików (OBJ + opcjonalny MTL, FBX), toast/alert, odświeżenie sceny.
export async function importModelFiles(files, hooks) {
  const h = hooks || {};
  const toast = h.toast || (() => {});
  const list = Array.from(files || []);
  if (!list.length) return { ok: false, errors: [errCode('empty', 'files')] };
  const mtl = list.find((f) => modelImportExt(f && f.name) === 'mtl');
  const main = list.filter((f) => isModelImportName(f && f.name));
  if (!main.length) {
    const e = errCode('unsupported', list.map((f) => f && f.name).join(', '));
    toast(e.message);
    return { ok: false, errors: [e] };
  }
  const imported = [], errors = [];
  for (const f of main) {
    const r = await importModelFile(f, { mtlFile: mtl, height: h.height, x: h.x, z: h.z, register: h.register, afterPush: h.afterPush });
    if (r.ok) imported.push(r); else errors.push(r);
  }
  if (imported.length) {
    if (typeof h.afterStateChange === 'function') h.afterStateChange();
    const last = imported[imported.length - 1];
    const msg = (i18n.t('modelImport.toast') || 'Zaimportowano model: {name}')
      .split('{name}').join(last.info.name)
      .split('{w}').join(String(last.info.width))
      .split('{h}').join(String(last.info.height))
      .split('{d}').join(String(last.info.depth));
    toast(msg);
  }
  if (errors.length) {
    const msg = errors.map((e) => e.message || e.error).join('\n');
    if (typeof h.alert === 'function') h.alert(i18n.t('modelImport.errTitle') + '\n' + msg);
    else toast(errors[0].message);
  }
  return { ok: errors.length === 0 && imported.length > 0, imported, errors };
}

// S634: odtworzenie osadzonych modeli po wczytaniu projektu/szkicu (rejestracja w scenie pod kluczem elementu).
export async function restoreImportedModels(opts) {
  const o = opts || {};
  const models = (store.state && store.state.importedModels) || {};
  const keys = Object.keys(models);
  const restored = [], failed = [];
  if (!keys.length) return { ok: true, restored, failed };
  const register = (typeof o.register === 'function') ? o.register : registerDefault;
  for (const key of keys) {
    const rec = models[key];
    if (!rec || !rec.data) continue;
    try {
      const bytes = base64ToBytes(rec.data);
      const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      let parsed;
      if (rec.format === 'obj') parsed = parseOBJText(new TextDecoder().decode(bytes), rec.mtl || '');
      else if (rec.format === 'fbx') parsed = parseFBXBuffer(buf);
      else if (rec.format === 'glb') parsed = await parseGLTFData(buf, 'glb');
      else if (rec.format === 'gltf') parsed = await parseGLTFData(new TextDecoder().decode(bytes), 'gltf');
      else parsed = errCode('unsupported', rec.format);
      if (!parsed || !parsed.ok) { failed.push({ key, error: parsed && parsed.error }); continue; }
      const norm = normalizeImportedObject(parsed.object, { height: rec.height || DEFAULT_IMPORT_HEIGHT });
      if (!norm.ok) { failed.push({ key, error: norm.error }); continue; }
      let ok = false;
      try { ok = await register(key, norm.group); } catch (e) { ok = false; }
      if (ok) restored.push(key); else failed.push({ key, error: 'register' });
    } catch (e) { failed.push({ key, error: e && e.message }); }
  }
  if (restored.length && typeof o.afterRestore === 'function') { try { o.afterRestore(restored); } catch (e) {} }
  return { ok: failed.length === 0, restored, failed };
}

// Podpina input z menu Plik → Import modelu (OBJ/FBX/GLB/GLTF) i przeciąganie plików na okno.
export function bindModelImport(hooks) {
  const h = hooks || {};
  const inp = (typeof document !== 'undefined') ? document.getElementById('file-import-model') : null;
  if (inp) {
    inp.onchange = (e) => {
      const fs = e.target.files; e.target.value = '';
      if (fs && fs.length) importModelFiles(fs, h);
    };
  }
  if (typeof window !== 'undefined' && typeof document !== 'undefined' && !window.__stolarzModelImportBound) {
    window.__stolarzModelImportBound = true;
    const hasModel = (e) => {
      try { return Array.from((e.dataTransfer && e.dataTransfer.files) || []).some((f) => isModelImportName(f.name)); } catch (er) { return false; }
    };
    window.addEventListener('dragover', (e) => { if (hasModel(e)) { e.preventDefault(); } }, false);
    window.addEventListener('drop', (e) => {
      if (!hasModel(e)) return;
      e.preventDefault();
      const files = e.dataTransfer.files;
      importModelFiles(files, h);
    }, false);
  }
  return inp ? 1 : 0;
}
