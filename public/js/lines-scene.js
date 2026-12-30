// S419: rysowanie linii (krawędzi) i płaszczyzn (twarzy) w scenie Three.js + podgląd wyciągania (push/pull).
// Linie = cienkie walce (klikalne, widoczne), twarze = półprzezroczyste wielokąty; zaznaczone zmieniają kolor.
import * as THREE from 'three';
import * as store from './store.js';
import { linesOf, facesOf, lineLength, faceNormal, faceBasis } from './lines.js';
import { selectedMeasurements, fmtMm } from './line-labels.js'; // S422: etykiety długości zaznaczonych linii

const LINE_R = 3.2; // mm — promień walca linii (łatwo trafić kursorem)
const COL_LINE = 0x1f4f86, COL_LINE_SEL = 0xff8a1f;
const COL_FACE = 0x4a9fe8, COL_FACE_SEL = 0xffb020, COL_FACE_HOVER = 0x8fd0ff;

let group = null;
let geoSig = ''; // S433: tania sygnatura geometrii (linie + twarze) — bez serializacji JSON
let labelsSig = ''; // S433: sygnatura etykiet (geometria + zaznaczenie + prowadnice)
let lastScene = null;
let lineMeshes = [];
let faceMeshes = [];
let hoverFaceId = null;
let labelSprites = []; // S422: etykiety długości zaznaczonych linii (3D)

// S433: tanie mieszanie liczb/tekstów (FNV-1a) — sygnatura bez alokacji JSON-a.
function hashNum(h, v) {
  const n = Number(v);
  const q = Number.isFinite(n) ? Math.round(n * 100) : 0;
  return Math.imul(h ^ (q | 0), 16777619) >>> 0;
}
function hashStr(h, s) {
  const str = s == null ? '' : String(s);
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619) >>> 0;
  return h;
}

// Sygnatura geometrii: liczba linii/twarzy + hash ich id i współrzędnych.
function geometrySignature(lines, faces) {
  let h = 2166136261;
  h = hashNum(h, lines.length);
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l) continue;
    h = hashStr(h, l.id);
    const a = l.a || {}, b = l.b || {};
    h = hashNum(h, a.x); h = hashNum(h, a.y); h = hashNum(h, a.z);
    h = hashNum(h, b.x); h = hashNum(h, b.y); h = hashNum(h, b.z);
  }
  h = hashNum(h, faces.length);
  for (let i = 0; i < faces.length; i++) {
    const f = faces[i];
    if (!f) continue;
    h = hashStr(h, f.id);
    const pts = f.pts || [];
    h = hashNum(h, pts.length);
    for (let j = 0; j < pts.length; j++) {
      const p = pts[j] || {};
      h = hashNum(h, p.x); h = hashNum(h, p.y); h = hashNum(h, p.z);
    }
  }
  return lines.length + ':' + faces.length + ':' + h;
}

// Sygnatura prowadnic potrzebnych do etykiet: tylko zaznaczone + bryła pomieszczenia/gospodarza (przycinanie).
function guidesSignature(selGuides, guides) {
  if (!selGuides.length) return '0';
  let h = 2166136261;
  for (let i = 0; i < guides.length; i++) {
    const g = guides[i];
    if (!g || selGuides.indexOf(g.id) < 0) continue;
    h = hashStr(h, g.id); h = hashStr(h, g.type || ''); h = hashStr(h, g.axis || '');
    const o = g.origin || {}, d = g.dir || {};
    h = hashNum(h, o.x); h = hashNum(h, o.y); h = hashNum(h, o.z);
    h = hashNum(h, d.x); h = hashNum(h, d.y); h = hashNum(h, d.z);
    h = hashNum(h, g.offset || 0);
    const host = (g.hostId && typeof store.getEl === 'function') ? store.getEl(g.hostId) : null;
    if (host) {
      const t = host.transform || {};
      h = hashStr(h, host.id);
      h = hashNum(h, t.x); h = hashNum(h, t.y); h = hashNum(h, t.z);
      h = hashNum(h, t.rx); h = hashNum(h, t.ry); h = hashNum(h, t.rz);
      h = hashNum(h, host.width); h = hashNum(h, host.height); h = hashNum(h, host.thickness); h = hashNum(h, host.depth);
    }
  }
  const r = store.room || {};
  h = hashNum(h, r.width); h = hashNum(h, r.height); h = hashNum(h, r.depth);
  return selGuides.length + ':' + h;
}

// Etykieta tekstowa w 3D (sprite z canvasu) — długość w mm przy linii.
function makeLengthSprite(text, at) {
  if (!text || typeof document === 'undefined' || !document.createElement) return null;
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return null;
    const fontPx = 56, padX = 20, padY = 10;
    ctx.font = 'bold ' + fontPx + 'px system-ui,sans-serif';
    const tw = Math.ceil(ctx.measureText(text).width) || 80;
    canvas.width = Math.max(64, tw + padX * 2);
    canvas.height = fontPx + padY * 2;
    ctx.fillStyle = 'rgba(30,31,36,0.9)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold ' + fontPx + 'px system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 3);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }));
    sp.position.set(at.x, at.y + 70, at.z);
    const hMm = 62;
    sp.scale.set(hMm * (canvas.width / canvas.height), hMm, 1);
    sp.renderOrder = 965;
    sp.userData.isLineLengthLabel = true;
    return sp;
  } catch (e) { return null; }
}

export function linesSceneVisible() {
  return store.workMode === 'construction' || store.workMode === 'furniture';
}

function disposeObject(obj) {
  if (!obj) return;
  const geos = new Set();
  obj.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    if (o.material) { const mats = Array.isArray(o.material) ? o.material : [o.material]; mats.forEach((m) => { if (m && m.dispose) m.dispose(); }); }
  });
  geos.forEach((g) => { if (g && g.dispose) g.dispose(); });
}

function makeLineObject(line, selected) {
  const a = line.a, b = line.b;
  const A = new THREE.Vector3(a.x, a.y, a.z), B = new THREE.Vector3(b.x, b.y, b.z);
  const len = A.distanceTo(B);
  if (!(len > 0.05)) return null;
  const geo = new THREE.CylinderGeometry(LINE_R, LINE_R, len, 8, 1, false);
  const mat = new THREE.MeshBasicMaterial({ color: selected ? COL_LINE_SEL : COL_LINE });
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  const dir = B.clone().sub(A).normalize();
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  m.userData.lineId = line.id;
  m.userData.selLine = !!selected;
  m.renderOrder = 940;
  return m;
}

// Płaszczyzna (twarz) jako półprzezroczysty wielokąt (+ obrys).
function makeFaceObject(face, selected, hovered) {
  const pts = face.pts || [];
  if (pts.length < 3) return null;
  const basis = faceBasis(pts);
  const shape = new THREE.Shape();
  pts.forEach((p, i) => {
    const v = new THREE.Vector3(p.x, p.y, p.z).sub(basis.o);
    const x = v.dot(basis.u), y = v.dot(basis.v);
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  });
  shape.closePath();
  let geo;
  try { geo = new THREE.ShapeGeometry(shape); } catch (e) { return null; }
  const m4 = new THREE.Matrix4().makeBasis(basis.u, basis.v, basis.n).setPosition(basis.o);
  geo.applyMatrix4(m4);
  const mat = new THREE.MeshBasicMaterial({ color: selected ? COL_FACE_SEL : (hovered ? COL_FACE_HOVER : COL_FACE), transparent: true, opacity: selected ? 0.55 : (hovered ? 0.42 : 0.22), side: THREE.DoubleSide, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.faceId = face.id;
  mesh.renderOrder = 930;
  return mesh;
}

function faceOutline(face) {
  const pts = face.pts || [];
  if (pts.length < 3) return null;
  const arr = [];
  pts.forEach((p) => arr.push(new THREE.Vector3(p.x, p.y, p.z)));
  arr.push(new THREE.Vector3(pts[0].x, pts[0].y, pts[0].z));
  const geo = new THREE.BufferGeometry().setFromPoints(arr);
  const mat = new THREE.LineBasicMaterial({ color: 0x2b6fb5, transparent: true, opacity: 0.9 });
  const ln = new THREE.Line(geo, mat);
  ln.userData.faceOutlineId = face.id;
  return ln;
}

// S433: czyści tylko etykiety (sprity), nie ruszając walców linii ani siatek twarzy.
function clearLabels() {
  if (!group) { labelSprites = []; return; }
  labelSprites.forEach((sp) => { group.remove(sp); disposeObject(sp); });
  labelSprites = [];
}

// S433: przebudowa samych etykiet długości (zaznaczone krawędzie + linie pomocnicze).
function rebuildLabels(selLines, selGuides) {
  clearLabels();
  const meas = selectedMeasurements(store.state, selLines, selGuides);
  meas.items.forEach((it) => {
    if (!it.mid) return;
    const sp = makeLengthSprite(fmtMm(it.length), it.mid);
    if (sp) { sp.userData.labelKind = it.kind; sp.userData.labelId = it.id; group.add(sp); labelSprites.push(sp); }
  });
}

// S433: kolor i przezroczystość (zaznaczenie/hover) aktualizowane w miejscu — bez przebudowy geometrii.
function applyLineDecor(selLines) {
  const sel = new Set(selLines);
  lineMeshes.forEach((m) => {
    const on = sel.has(m.userData.lineId);
    m.userData.selLine = on;
    if (m.material && m.material.color) m.material.color.setHex(on ? COL_LINE_SEL : COL_LINE);
  });
}
function applyFaceDecor(selFace) {
  faceMeshes.forEach((m) => {
    const fid = m.userData.faceId;
    const on = selFace === fid;
    const hov = hoverFaceId === fid;
    if (m.material) {
      if (m.material.color) m.material.color.setHex(on ? COL_FACE_SEL : (hov ? COL_FACE_HOVER : COL_FACE));
      m.material.opacity = on ? 0.55 : (hov ? 0.42 : 0.22);
    }
  });
}

// Synchronizuje grupę linii/twarzy ze stanem.
// S433: geometria (walce + siatki) przebudowywana tylko gdy zmieniły się linie/twarze (tania sygnatura),
// zaznaczenie i hover zmieniają jedynie materiały, a etykiety mają własną, wąską sygnaturę.
export function syncLines(scene) {
  if (!scene) return null;
  lastScene = scene;
  if (!group) {
    group = new THREE.Group();
    group.name = 'lines-group';
  }
  if (group.parent !== scene) {
    if (group.parent) group.parent.remove(group);
    scene.add(group);
  }
  const lines = linesOf(store.state);
  const faces = facesOf(store.state);
  const selLines = (store.selectedLineIds || []);
  const selFace = store.selectedFaceId || null;
  const selGuides = (store.selectedGuideIds || []);
  const guides = ((store.state && store.state.guides) || []);
  const geoKey = geometrySignature(lines, faces);
  if (geoKey !== geoSig) {
    clearLabels();
    for (let i = group.children.length - 1; i >= 0; i--) {
      const ch = group.children[i];
      group.remove(ch);
      disposeObject(ch);
    }
    lineMeshes = [];
    faceMeshes = [];
    lines.forEach((l) => {
      const obj = makeLineObject(l, false);
      if (obj) { group.add(obj); lineMeshes.push(obj); }
    });
    faces.forEach((f) => {
      const obj = makeFaceObject(f, false, false);
      if (obj) { group.add(obj); faceMeshes.push(obj); }
      const ol = faceOutline(f);
      if (ol) group.add(ol);
    });
    geoSig = geoKey;
    labelsSig = '';
  }
  applyLineDecor(selLines);
  applyFaceDecor(selFace);
  // Etykiety długości: przebudowa tylko gdy zmieniła się geometria, zaznaczenie albo prowadnice.
  const labKey = geoSig + '|' + selLines.join(',') + '|' + selGuides.join(',') + '|' + guidesSignature(selGuides, guides);
  if (labKey !== labelsSig) {
    rebuildLabels(selLines, selGuides);
    labelsSig = labKey;
  }
  group.visible = linesSceneVisible();
  return group;
}

export function refreshLinesScene() {
  if (lastScene) return syncLines(lastScene);
  return group;
}

export function setHoverFace(id) {
  const next = id || null;
  if (next === hoverFaceId) return;
  hoverFaceId = next;
  refreshLinesScene();
}
export function getHoverFace() { return hoverFaceId; }

export function linePickObjects() { return lineMeshes; }
export function lineLabelSprites() { return labelSprites; } // S422: etykiety długości (do testów)
export function facePickObjects() { return faceMeshes; }
function getLinesGroup() { return group; }
export function resetLinesScene() {
  if (group && group.parent) group.parent.remove(group);
  if (group) disposeObject(group);
  group = null; geoSig = ''; labelsSig = ''; lastScene = null; lineMeshes = []; faceMeshes = []; labelSprites = []; hoverFaceId = null;
}
