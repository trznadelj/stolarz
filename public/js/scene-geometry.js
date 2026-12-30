import * as THREE from 'three';
import * as store from './store.js';
import { contourPoints } from './poly-contour.js'; // S593: kontur poly z zaokrąglonymi narożnikami (łuki)
import { connectorHolesForPanel } from './drilling.js';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import { edgeBevelFor } from './countertop-presets.js';

const csgEvaluator = new Evaluator();
const csgMat = new THREE.MeshBasicMaterial();
const holeGeomCache = new Map();

// S360: wycięcia w płycie (el.cuts = [[[x,y], ...], ...] w układzie lokalnym płyty, mm) — otwory na wylot
// grubości (jak cutoutHoles blatu): dokładane do kształtu płyty prostokątnej, ciętej i poly.
export function addCutHolesToShape(shape, el) {
  const cuts = Array.isArray(el && el.cuts) ? el.cuts : [];
  cuts.forEach((poly) => {
    if (!Array.isArray(poly) || poly.length < 3) return;
    const hole = new THREE.Path();
    let started = false;
    poly.forEach((pt) => {
      const x = Number(pt && pt[0]), y = Number(pt && pt[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      if (!started) { hole.moveTo(x, y); started = true; } else hole.lineTo(x, y);
    });
    if (!started) return;
    hole.closePath();
    if (Array.isArray(shape.holes)) shape.holes.push(hole);
  });
  return shape;
}

// Prawdziwe otwory w płycie pod łączniki (CSG): w LICU (Ø5×12 / kołki — płyta A; kieszeń Ø15 — płyta B)
// oraz w KRAWĘDZI (tunel Ø8×34, kołki Ø8 — płyta B).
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
  addCutHolesToShape(s, el);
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

// Płyta o dowolnym obrysie (el.poly = [[x,y], ...] w układzie płyty, mm): blat narożny L, blat L/U, dno narożnika itd.
export function polyPanelGeometry(el) {
  const w = el.width || 1, h = el.height || 1, t = el.thickness || 18;
  const shape = new THREE.Shape();
  const contour = contourPoints(el.poly || [], el.polyRadii); // S593: łuki narożników (polyRadii) rozwijane do punktów
  (contour.length >= 3 ? contour : (el.poly || [])).forEach((pt, i) => { if (i === 0) shape.moveTo(pt[0], pt[1]); else shape.lineTo(pt[0], pt[1]); });
  shape.closePath();
  // S234: otwory (zlew/płyta) w blacie L/U — wycięcia w układzie płyty monolitu.
  const cutHoles = Array.isArray(el.cutoutHoles) ? el.cutoutHoles : [];
  cutHoles.forEach((c) => {
    if (!c) return;
    const cw = Math.max(5, Number(c.w) || 0), cd = Math.max(5, Number(c.d) || 0);
    const r = Math.max(0, Math.min(Number(c.r) || 0, cw / 2 - 0.1, cd / 2 - 0.1));
    const x0 = (Number(c.x) || 0) - cw / 2, x1 = x0 + cw;
    const y0 = (Number(c.y) || 0) - cd / 2, y1 = y0 + cd;
    const hole = new THREE.Path();
    if (r > 0.01) {
      hole.moveTo(x0 + r, y0);
      hole.lineTo(x1 - r, y0); hole.quadraticCurveTo(x1, y0, x1, y0 + r);
      hole.lineTo(x1, y1 - r); hole.quadraticCurveTo(x1, y1, x1 - r, y1);
      hole.lineTo(x0 + r, y1); hole.quadraticCurveTo(x0, y1, x0, y1 - r);
      hole.lineTo(x0, y0 + r); hole.quadraticCurveTo(x0, y0, x0 + r, y0);
    } else {
      hole.moveTo(x0, y0); hole.lineTo(x1, y0); hole.lineTo(x1, y1); hole.lineTo(x0, y1); hole.lineTo(x0, y0);
    }
    shape.holes.push(hole);
  });
  addCutHolesToShape(shape, el);
  const geo = extrudePanelWithBevel(shape, t, edgeBevelFor(el.edgeProfile, t));
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
    uv.needsUpdate = true;
  }
  return geo;
}

// S234: ExtrudeGeometry z profilem krawędzi (chamfer 45° / R3 / R10) przy zachowaniu grubości płyty.
export function extrudePanelWithBevel(shape, t, bevel) {
  const T = Math.max(1, Number(t) || 1);
  if (bevel && bevel.enabled) {
    const bt = Math.min(Math.max(0.5, bevel.bevelThickness), T / 2 - 0.01);
    const depth = Math.max(0.5, T - 2 * bt);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: true, bevelThickness: bt, bevelSize: Math.min(bevel.bevelSize, bt),
      bevelSegments: bevel.bevelSegments || 3, curveSegments: 6
    });
    geo.translate(0, 0, -T / 2 + bt);
    return geo;
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false, curveSegments: 6 });
  geo.translate(0, 0, -T / 2);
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
  addCutHolesToShape(shape, el);
  // S234: profil krawędzi (faza/zaokrąglenie) także na blacie z wycięciem.
  const geo = extrudePanelWithBevel(shape, t, edgeBevelFor(el.edgeProfile, t));
  // UV 0..1 jak na płycie prostokątnej (tekstury oklein/fornirów)
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
    uv.needsUpdate = true;
  }
  return geo;
}

export function panelHolesGeometry(el, geom, opts) {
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
  if (opts && opts.defer) {
    // S130: tryb szybki — płyta od razu w scenie bez otworów (CSG), otwory dokłada kolejka po klatce.
    geom.userData = geom.userData || {};
    geom.userData.pendingPanelHoles = true;
    return geom;
  }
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


// Miękka poduszka (panel o profilu wybrzuszonym): zaokrąglony prostokąt z fazą + wybrzuszenie środka.
// Lokalnie: X = szerokość, Y = długość, Z = grubość (jak zwykły panel, więc działa transform i kolizje).
export function pillowGeometry(el) {
  const w = Math.max(20, el.width || 400), h = Math.max(20, el.height || 380), t = Math.max(20, el.thickness || 130);
  const bt = Math.min(t * 0.3, 42);
  const bs = Math.min(Math.min(w, h) * 0.04, 18, bt * 0.9);
  const wi = Math.max(10, w - 2 * bs), hi = Math.max(10, h - 2 * bs);
  const r = Math.min(wi, hi) * 0.16;
  const x0 = -wi / 2, x1 = wi / 2, y0 = -hi / 2, y1 = hi / 2;
  const shape = new THREE.Shape();
  shape.moveTo(x0 + r, y0);
  shape.lineTo(x1 - r, y0); shape.quadraticCurveTo(x1, y0, x1, y0 + r);
  shape.lineTo(x1, y1 - r); shape.quadraticCurveTo(x1, y1, x1 - r, y1);
  shape.lineTo(x0 + r, y1); shape.quadraticCurveTo(x0, y1, x0, y1 - r);
  shape.lineTo(x0, y0 + r); shape.quadraticCurveTo(x0, y0, x0 + r, y0);
  const depth = Math.max(1, t - 2 * bt);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelSegments: 4, curveSegments: 8 });
  geo.translate(0, 0, -depth / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = Math.min(1, Math.abs(pos.getX(i)) / (w / 2));
    const v = Math.min(1, Math.abs(pos.getY(i)) / (h / 2));
    const puff = 0.58 + 0.42 * (1 - u * u) * (1 - v * v);
    pos.setZ(i, pos.getZ(i) * puff);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  return geo;
}

export function addEdgeBands(mesh, el, isIconMode) {
  if (!el.edgeBanding || el.noEdgeBands) return;
  const md = store.materialDef(el.materialId);
  // S199: szkło i lustro nie mają okleiny - bez pasków krawędzi (i bez czerwonych "brak okleiny").
  if (md && (md.kind === 'glass' || md.kind === 'mirror')) return;
  const faceColor = md ? md.color : '#e9e7e2';
  // S409: okleina w dekorze lica (tekstura drewna/laminatu) zamiast jednolitego koloru — uwaga 20261227-132926-62f1.
  const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const srcMap = srcMat && srcMat.map ? srcMat.map : null;
  const bandMat = new THREE.MeshStandardMaterial({ color: srcMap ? 0xffffff : faceColor, roughness: 0.6, metalness: 0.0, map: srcMap || null });
  const rawMat = (isIconMode || window.__stolarzCleanRender) ? bandMat : new THREE.MeshStandardMaterial({ color: 0xff3333, roughness: 0.5, metalness: 0.0 });
  const w = el.width, h = el.height, t = el.thickness || el.depth || 18;
  const bandFor = (len) => {
    if (!srcMap) return bandMat;
    const m = bandMat.clone();
    m.map = srcMap.clone();
    m.map.repeat.set(Math.max(1, (Number(len) || 1) / 600), 0.15);
    m.map.offset.set(0, 0);
    m.map.needsUpdate = true;
    return m;
  };
  const bandH = bandFor(w), bandV = bandFor(h);
  const edges = [
    ['top', w, 1.2, t + 0.8, 0, h / 2, 0],
    ['bottom', w, 1.2, t + 0.8, 0, -h / 2, 0],
    ['left', 1.2, h, t + 0.8, -w / 2, 0, 0],
    ['right', 1.2, h, t + 0.8, w / 2, 0, 0]
  ];
  edges.forEach((e) => {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(e[1], e[2], e[3]), el.edgeBanding[e[0]] ? (e[0] === 'top' || e[0] === 'bottom' ? bandH : bandV) : rawMat);
    strip.userData.isEdgeBand = true; // okleina nie wpływa na wykrywanie kolizji / DRC
    strip.position.set(e[4], e[5], e[6]);
    strip.userData.isHardware = true;
    mesh.add(strip);
  });
}

// S234: widoczne linie łączeń 45° na blacie L/U (cienkie paski na górnej powierzchni płyty).
// S593: okleina krawędzi płyty wielokątnej — paski wzdłuż każdej krawędzi obrysu (z łukami).
export function addPolyEdgeBands(mesh, el, isIconMode) {
  if (!el.edgeBanding || el.noEdgeBands) return;
  const md = store.materialDef(el.materialId);
  if (md && (md.kind === 'glass' || md.kind === 'mirror')) return;
  const faceColor = md ? md.color : '#e9e7e2';
  const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const srcMap = srcMat && srcMat.map ? srcMat.map : null;
  const bandMat = new THREE.MeshStandardMaterial({ color: srcMap ? 0xffffff : faceColor, roughness: 0.6, metalness: 0.0, map: srcMap || null });
  const rawMat = (isIconMode || window.__stolarzCleanRender) ? bandMat : new THREE.MeshStandardMaterial({ color: 0xff3333, roughness: 0.5, metalness: 0.0 });
  const t = el.thickness || el.depth || 18;
  const anyBand = !!(el.edgeBanding && (el.edgeBanding.top || el.edgeBanding.bottom || el.edgeBanding.left || el.edgeBanding.right));
  const pts = contourPoints(el.poly || [], el.polyRadii);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 0.5) continue;
    let mat = anyBand ? bandMat : rawMat;
    if (anyBand && srcMap) { mat = bandMat.clone(); mat.map = srcMap.clone(); mat.map.repeat.set(Math.max(1, len / 600), 0.15); mat.map.offset.set(0, 0); mat.map.needsUpdate = true; }
    const strip = new THREE.Mesh(new THREE.BoxGeometry(len, 1.2, t + 0.8), mat);
    strip.userData.isEdgeBand = true; strip.userData.isHardware = true;
    strip.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
    strip.rotation.z = Math.atan2(dy, dx);
    mesh.add(strip);
  }
}

export function addCountertopJointMarkers(mesh, el) {
  if (!el || !Array.isArray(el.joints) || !el.joints.length) return;
  const t = Number(el.thickness) || 38;
  const mat = new THREE.MeshStandardMaterial({ color: 0x7c4a03, roughness: 0.55, metalness: 0.1 });
  el.joints.forEach((j) => {
    const dx = (Number(j.x2) || 0) - (Number(j.x1) || 0);
    const dy = (Number(j.y2) || 0) - (Number(j.y1) || 0);
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(len, 5, 0.9), mat);
    strip.position.set(((Number(j.x1) || 0) + (Number(j.x2) || 0)) / 2, ((Number(j.y1) || 0) + (Number(j.y2) || 0)) / 2, t / 2 + 0.35);
    strip.rotation.z = Math.atan2(dy, dx);
    strip.userData.isJointMarker = true;
    strip.userData.jointId = j.id;
    strip.userData.isHardware = true;
    mesh.add(strip);
  });
}

