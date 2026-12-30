// S512: operacje logiczne (CSG) na 2 zaznaczonych bryłach — suma / różnica (A − B) / przecięcie.
// Wynik = nowy element type 'csg' z zapisaną geometrią el.meshGeom (JSON: pozycje/normalne/indeksy, mm, lokalnie)
// — renderowany jak każdy element, zaznaczalny/możliwy do przesuwania; gotowy do późniejszej dekompozycji na płyty 18 mm.
import * as THREE from 'three';
import { Brush, Evaluator, ADDITION, SUBTRACTION, INTERSECTION } from 'three-bvh-csg';
import * as store from './store.js';
import { t } from './i18n.js';
import { materialFor } from './materials.js';

const evaluator = new Evaluator();
const csgMat = new THREE.MeshBasicMaterial();

function round3(v) { return Math.round((Number(v) || 0) * 1000) / 1000 || 0; }

export function normalizeBoolOp(op) {
  const s = String(op == null ? '' : op).trim().toLowerCase();
  if (s === 'union' || s === 'suma' || s === 'add' || s === 'dodaj') return 'union';
  if (s === 'diff' || s === 'difference' || s === 'subtract' || s === 'roznica' || s === 'różnica') return 'diff';
  if (s === 'intersect' || s === 'intersection' || s === 'przeciecie' || s === 'przecięcie') return 'intersect';
  return null;
}

export function serializeGeometry(geo) {
  if (!geo || !geo.attributes || !geo.attributes.position) return null;
  geo.computeBoundingBox();
  const pos = geo.attributes.position, nor = geo.attributes.normal, idx = geo.index;
  const positions = new Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    positions[i * 3] = round3(pos.getX(i)); positions[i * 3 + 1] = round3(pos.getY(i)); positions[i * 3 + 2] = round3(pos.getZ(i));
  }
  const normals = new Array(pos.count * 3);
  if (nor) for (let i = 0; i < nor.count; i++) { normals[i * 3] = round3(nor.getX(i)); normals[i * 3 + 1] = round3(nor.getY(i)); normals[i * 3 + 2] = round3(nor.getZ(i)); }
  let indices;
  if (idx) { indices = new Array(idx.count); for (let i = 0; i < idx.count; i++) indices[i] = idx.getX(i); }
  else { indices = new Array(pos.count); for (let i = 0; i < pos.count; i++) indices[i] = i; }
  const bb = geo.boundingBox;
  return { positions, normals, indices, units: 'mm', space: 'local', bbox: bb ? { min: bb.min.toArray(), max: bb.max.toArray() } : null };
}

export function geometryFromMeshGeom(mg) {
  if (!mg || !Array.isArray(mg.positions) || mg.positions.length < 9) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(mg.positions, 3));
  if (Array.isArray(mg.normals) && mg.normals.length === mg.positions.length) geo.setAttribute('normal', new THREE.Float32BufferAttribute(mg.normals, 3));
  else geo.computeVertexNormals();
  if (Array.isArray(mg.indices) && mg.indices.length >= 3) geo.setIndex(mg.indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function elementMatrix(el) {
  const tr = (el && el.transform) || {};
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tr.rx || 0, tr.ry || 0, tr.rz || 0, 'XYZ'));
  return new THREE.Matrix4().compose(new THREE.Vector3(Number(tr.x) || 0, Number(tr.y) || 0, Number(tr.z) || 0), q, new THREE.Vector3(1, 1, 1));
}

let meshGeomProvider = null;
// S678: rejestracja dostawcy geometrii z realnej siatki elementu (scene.js: elementGroups) — dla brył innych niż płyty/drzwi.
export function setElementMeshGeomProvider(fn) { meshGeomProvider = typeof fn === 'function' ? fn : null; }
export function hasElementMeshGeomProvider() { return !!meshGeomProvider; }

// S678: geometria z grupy THREE (siatki dzieci) w lokalnym układzie grupy (bez transformu elementu) — kopia + merge.
export function geometryFromObjectGroup(root, opts) {
  if (!root || !root.traverse) return null;
  const skipHardware = !!(opts && opts.skipHardware); // S696: płyta/drzwi/szuflada — bez okuć i oklein (tylko bryła)
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const parts = [];
  const hidden = new Set();
  root.traverse((m) => {
    if (!m) return;
    if (m.visible === false) hidden.add(m);
    let parentHidden = false;
    for (let q = m.parent; q; q = q.parent) { if (hidden.has(q) || q.visible === false) { parentHidden = true; break; } }
    if (parentHidden || m.visible === false || !m.isMesh || !m.geometry || !m.geometry.attributes || !m.geometry.attributes.position) return;
    if (m.userData && (m.userData.isLampGlow || m.userData.isEdgeLine || m.userData.isHelper || m.userData.isEdgeBand)) return; // S696: okleina to nie bryła
    if (skipHardware && m.userData && m.userData.isHardware) return; // S696: uchwyty/zawiasy/prowadnice poza bryłą płyty
    const g = m.geometry.clone();
    const rel = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
    g.applyMatrix4(rel);
    parts.push(g);
  });
  if (!parts.length) return null;
  let totalPos = 0, totalIdx = 0;
  parts.forEach((g) => { const n = g.attributes.position.count; totalPos += n; totalIdx += g.index ? g.index.count : n; });
  if (totalPos < 3 || totalIdx < 3) { parts.forEach((g) => { try { g.dispose(); } catch (e) {} }); return null; }
  const positions = new Float32Array(totalPos * 3), normals = new Float32Array(totalPos * 3);
  const indices = totalPos > 65535 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx);
  let po = 0, io = 0;
  parts.forEach((g) => {
    const pos = g.attributes.position, nor = g.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      positions[(po + i) * 3] = pos.getX(i); positions[(po + i) * 3 + 1] = pos.getY(i); positions[(po + i) * 3 + 2] = pos.getZ(i);
      if (nor && i < nor.count) { normals[(po + i) * 3] = nor.getX(i); normals[(po + i) * 3 + 1] = nor.getY(i); normals[(po + i) * 3 + 2] = nor.getZ(i); }
    }
    if (g.index) { for (let i = 0; i < g.index.count; i++) indices[io++] = g.index.getX(i) + po; }
    else { for (let i = 0; i < pos.count; i++) indices[io++] = po + i; }
    po += pos.count;
    try { g.dispose(); } catch (e) {}
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  if (!out.attributes.normal || !out.attributes.normal.count) out.computeVertexNormals();
  out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}

// S678: typy, dla których bounding box jest dokładną bryłą (płyty/drzwi/szuflady) — bez geometrii z siatki.
const BOX_EXACT_TYPES = { panel: 1, door: 1, drawer: 1 };
// S696: czy element ma kształt inny niż prostopadłościan (poly/kontur, skos cut, wycięcia, poduszka, blat, monolit).
export function hasNonBoxShape(el) {
  if (!el) return false;
  if (el.poly) return true; // poly = [[x,y], ...] (także z polyRadii)
  if (el.cut) return true; // ukośne cięcie górnej krawędzi { left, right }
  if (el.cutout) return true;
  if (Array.isArray(el.cutouts) && el.cutouts.length) return true;
  if (Array.isArray(el.cuts) && el.cuts.length) return true;
  if (el.soft === 'pillow') return true;
  if (el.tableTop) return true;
  if (el.monolith) return true;
  if (Array.isArray(el.polyRadii) && el.polyRadii.some((r) => Number(r) > 0)) return true;
  if (Array.isArray(el.points) && el.points.length >= 3) return true;
  if (Array.isArray(el.outline) && el.outline.length >= 3) return true;
  if (Array.isArray(el.contour) && el.contour.length >= 3) return true;
  if (el.trapez || el.slopedTop) return true;
  return false;
}
// S696: box jest dokładną bryłą TYLKO dla prostokątnych płyt/drzwi/szuflad; wyciągnięte z konturu/skosu idą z realnej siatki.
export function isBoxExactSolid(el) { return !!(el && BOX_EXACT_TYPES[el.type] && !hasNonBoxShape(el)); }

// Geometria bryły elementu w świecie (mm). Obsluguje boxy plyt/drzwi/szuflad/ram, wczesniejsze wyniki csg i inne bryly.
export function elementSolidGeometry(el) {
  if (!el) return null;
  let geo;
  if (el.type === 'csg' && el.meshGeom) {
    geo = geometryFromMeshGeom(el.meshGeom);
    if (!geo) return null;
  } else {
    // S678: dla brył innych niż płyty/drzwi/szuflady — realna siatka elementu (walce, gałki, modele, AGD, dekoracje),
    // z fallbackiem do boxa gdy scena nie ma grupy elementu (testy/headless).
    if (!isBoxExactSolid(el) && meshGeomProvider) {
      try { const real = meshGeomProvider(el); if (real && real.attributes && real.attributes.position && real.attributes.position.count >= 3) geo = real; } catch (e) { geo = null; }
    }
    if (!geo) {
      const w = Math.max(0.01, Number(el.width) || 100);
      const h = Math.max(0.01, Number(el.height) || 100);
      const z = (el.type === 'panel' || el.type === 'door') ? (Number(el.thickness) || 18) : (Number(el.depth) || Number(el.thickness) || 18);
      geo = new THREE.BoxGeometry(w, h, Math.max(0.01, z));
    }
  }
  geo.applyMatrix4(elementMatrix(el));
  return geo;
}

function boundsOf(geo) { geo.computeBoundingBox(); return geo.boundingBox; }

// Wykonuje bool na 2 pierwszych zaznaczonych elementach (kolejnosc z multiSelect: pierwszy − drugi dla różnicy).
export function runBoolean(op) {
  const kind = normalizeBoolOp(op);
  if (!kind) return { ok: false, error: 'badOp' };
  const ids = Array.isArray(store.multiSelect) ? store.multiSelect.slice() : [];
  if (ids.length < 2) return { ok: false, error: 'needTwo' };
  const a = store.getEl(ids[0]), b = store.getEl(ids[1]);
  if (!a || !b) return { ok: false, error: 'needTwo' };
  let ga = null, gb = null;
  try { ga = elementSolidGeometry(a); gb = elementSolidGeometry(b); } catch (e) { ga = gb = null; }
  if (!ga || !gb) return { ok: false, error: 'failed' };
  let resultGeo = null;
  try {
    const brushA = new Brush(ga, csgMat); brushA.updateMatrixWorld();
    const brushB = new Brush(gb, csgMat); brushB.updateMatrixWorld();
    evaluator.useGroups = false;
    const code = kind === 'union' ? ADDITION : (kind === 'diff' ? SUBTRACTION : INTERSECTION);
    const out = evaluator.evaluate(brushA, brushB, code);
    resultGeo = out && out.geometry ? out.geometry : null;
    if (resultGeo && (!resultGeo.attributes || !resultGeo.attributes.position || resultGeo.attributes.position.count < 3)) resultGeo = null;
  } catch (e) { resultGeo = null; }
  if (!resultGeo) { try { ga.dispose(); gb.dispose(); } catch (e) {} return { ok: false, error: 'failed' }; }
  // centrujemy geometrie w lokalnym ukladzie wyniku; transform = srodek bryly
  const bb = boundsOf(resultGeo);
  const center = bb.getCenter(new THREE.Vector3());
  resultGeo.translate(-center.x, -center.y, -center.z);
  const size = bb.getSize(new THREE.Vector3());
  resultGeo.computeVertexNormals();
  const mg = serializeGeometry(resultGeo);
  if (!mg) { try { ga.dispose(); gb.dispose(); resultGeo.dispose(); } catch (e) {} return { ok: false, error: 'failed' }; }
  const matId = a.materialId || b.materialId || ((store.state.materials && store.state.materials[0] && store.state.materials[0].id) || undefined);
  const el = {
    id: store.newId('csg'), type: 'csg', name: t('bool.name.' + kind), materialId: matId, grain: 0,
    width: Math.round(size.x * 10) / 10, height: Math.round(size.y * 10) / 10, depth: Math.round(size.z * 10) / 10, thickness: Math.round(size.z * 10) / 10,
    transform: { x: Math.round(center.x * 100) / 100, y: Math.round(center.y * 100) / 100, z: Math.round(center.z * 100) / 100, rx: 0, ry: 0, rz: 0 },
    meshGeom: mg, csg: { op: kind, inputs: [a.id, b.id], materialId: matId }
  };
  store.pushUndo(t('bool.undo'));
  store.state.elements = (store.state.elements || []).filter((e) => e && e.id !== a.id && e.id !== b.id);
  store.state.elements.push(el);
  store.setSelectedId(el.id);
  store.setMultiSelect([el.id]);
  store.setPickedGroup(false);
  try { ga.dispose(); gb.dispose(); resultGeo.dispose(); } catch (e) {}
  return { ok: true, element: el, op: kind, width: el.width, height: el.height, depth: el.depth };
}

export function boolResultText(res) {
  if (!res || !res.ok) return t('bool.err.' + ((res && res.error) || 'failed'));
  return t('bool.done').replace('{op}', res.op).replace('{w}', String(Math.round(res.width))).replace('{h}', String(Math.round(res.height))).replace('{d}', String(Math.round(res.depth)));
}
