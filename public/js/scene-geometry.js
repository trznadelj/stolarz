import * as THREE from 'three';
import * as store from './store.js';
import { connectorHolesForPanel } from './drilling.js';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';

const csgEvaluator = new Evaluator();
const csgMat = new THREE.MeshBasicMaterial();
const holeGeomCache = new Map();

// Prawdziwe otwory w płycie pod łączniki (CSG): przewiercone na wylot w płycie z twarzą
// prostopadłą do osi śruby oraz ślepe (34 mm) w płycie wierconej z krawędzi.
// Płyta z ukośnym cięciem górnej krawędzi (el.cut = { left, right } — spadek w mm przy lewej/prawej stronie).
export function cutPanelGeometry(el) {
  const w = el.width, h = el.height, t = el.thickness || 18;
  const cl = Math.max(0, Math.min(h - 1, Number(el.cut.left) || 0));
  const cr = Math.max(0, Math.min(h - 1, Number(el.cut.right) || 0));
  const s = new THREE.Shape();
  s.moveTo(-w / 2, -h / 2);
  s.lineTo(w / 2, -h / 2);
  s.lineTo(w / 2, h / 2 - cr);
  s.lineTo(-w / 2, h / 2 - cl);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
  geo.translate(0, 0, -t / 2);
  // UV 0..1 jak na płycie prostokątnej (tekstury oklein)
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
    uv.needsUpdate = true;
  }
  return geo;
}

// Płyta o dowolnym obrysie (el.poly = [[x,y], ...] w układzie płyty, mm): blat narożny L, dno narożnika itd.
export function polyPanelGeometry(el) {
  const w = el.width || 1, h = el.height || 1, t = el.thickness || 18;
  const shape = new THREE.Shape();
  (el.poly || []).forEach((pt, i) => { if (i === 0) shape.moveTo(pt[0], pt[1]); else shape.lineTo(pt[0], pt[1]); });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
  geo.translate(0, 0, -t / 2);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
    uv.needsUpdate = true;
  }
  return geo;
}

// Płyta z wycięciem (blat: zlew / płyta indukcyjna / własne): prostokąt z zaokrąglonym otworem na wylot.
export function cutoutPanelGeometry(el) {
  const w = el.width, h = el.height, t = el.thickness || 18;
  const cuts = (Array.isArray(el.cutouts) && el.cutouts.length) ? el.cutouts : (el.cutout ? [el.cutout] : []);
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -h / 2); shape.lineTo(w / 2, -h / 2); shape.lineTo(w / 2, h / 2); shape.lineTo(-w / 2, h / 2); shape.closePath();
  cuts.forEach((c) => {
    if (!c) return;
    const cw = Math.min(c.w, w), cd = Math.min(c.d, h);
    const r = Math.max(0, Math.min(c.r || 0, cw / 2 - 0.1, cd / 2 - 0.1));
    const cx = c.x - w / 2;
    const cy = -h / 2 + c.front + cd / 2;
    const x0 = cx - cw / 2, x1 = cx + cw / 2, y0 = cy - cd / 2, y1 = cy + cd / 2;
    const hole = new THREE.Path();
    if (r > 0.01) {
      hole.moveTo(x0 + r, y0);
      hole.lineTo(x1 - r, y0);
      hole.quadraticCurveTo(x1, y0, x1, y0 + r);
      hole.lineTo(x1, y1 - r);
      hole.quadraticCurveTo(x1, y1, x1 - r, y1);
      hole.lineTo(x0 + r, y1);
      hole.quadraticCurveTo(x0, y1, x0, y1 - r);
      hole.lineTo(x0, y0 + r);
      hole.quadraticCurveTo(x0, y0, x0 + r, y0);
    } else {
      hole.moveTo(x0, y0); hole.lineTo(x1, y0); hole.lineTo(x1, y1); hole.lineTo(x0, y1); hole.lineTo(x0, y0);
    }
    shape.holes.push(hole);
  });
  const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 6 });
  geo.translate(0, 0, -t / 2);
  // UV 0..1 jak na płycie prostokątnej (tekstury oklein/fornirów)
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
    uv.needsUpdate = true;
  }
  return geo;
}

export function panelHolesGeometry(el, geom) {
  const w = el.width || 0, h = el.height || 0, t = el.thickness || 18;
  if (!w || !h) return geom;
  // otwory liczone wspólnym modułem drilling.js (te same co w mapach wierceń instrukcji)
  const holes = connectorHolesForPanel(el, store.state.elements);
  if (!holes.length) return geom;
  // cache: ta sama płyta + te same otwory = gotowa geometria CSG (oszczędza przeliczanie przy każdej przebudowie sceny)
  const cacheKey = [w, h, t].map((v) => Number(v).toFixed(1)).join('x') + '|' + holes.map((h) =>
    h.r.toFixed(1) + ',' + h.depth.toFixed(1) + ',' + h.center[0].toFixed(0) + ',' + h.center[1].toFixed(0) + ',' + h.center[2].toFixed(0) + ',' +
    h.dir[0].toFixed(2) + ',' + h.dir[1].toFixed(2) + ',' + h.dir[2].toFixed(2)).join(';');
  const cached = holeGeomCache.get(cacheKey);
  if (cached) { geom.dispose(); return cached; }
  csgEvaluator.useGroups = false;
  let current = new Brush(geom, csgMat);
  current.updateMatrixWorld();
  holes.forEach((h) => {
    const cg = new THREE.CylinderGeometry(h.r, h.r, h.depth, 16);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(h.dir[0], h.dir[1], h.dir[2]));
    cg.applyQuaternion(q);
    cg.translate(h.center[0], h.center[1], h.center[2]);
    const b = new Brush(cg, csgMat);
    b.updateMatrixWorld();
    current = csgEvaluator.evaluate(current, b, SUBTRACTION);
    current.updateMatrixWorld();
  });
  geom.dispose();
  if (holeGeomCache.size > 500) holeGeomCache.clear();
  holeGeomCache.set(cacheKey, current.geometry);
  return current.geometry;
}

export function addEdgeBands(mesh, el, isIconMode) {
  if (!el.edgeBanding || el.noEdgeBands) return;
  const md = store.materialDef(el.materialId);
  const faceColor = md ? md.color : '#e9e7e2';
  const bandMat = new THREE.MeshStandardMaterial({ color: faceColor, roughness: 0.6, metalness: 0.0 });
  const rawMat = (isIconMode || window.__stolarzCleanRender) ? bandMat : new THREE.MeshStandardMaterial({ color: 0xff3333, roughness: 0.5, metalness: 0.0 });
  const w = el.width, h = el.height, t = el.thickness || el.depth || 18;
  const edges = [
    ['top', w, 1.2, t + 0.8, 0, h / 2, 0],
    ['bottom', w, 1.2, t + 0.8, 0, -h / 2, 0],
    ['left', 1.2, h, t + 0.8, -w / 2, 0, 0],
    ['right', 1.2, h, t + 0.8, w / 2, 0, 0]
  ];
  edges.forEach((e) => {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(e[1], e[2], e[3]), el.edgeBanding[e[0]] ? bandMat : rawMat);
    strip.userData.isEdgeBand = true; // okleina nie wpływa na wykrywanie kolizji / DRC
    strip.position.set(e[4], e[5], e[6]);
    strip.userData.isHardware = true;
    mesh.add(strip);
  });
}

