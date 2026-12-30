// S237: geometria 3D frontów — płaska płyta, shaker (rama 4 listwy + płyta wpuszczona 6 mm), MDF frezowany (pole z profilem).
// Buduje grupę w lokalnym układzie frontu: środek w (0,0,0), X = szerokość, Y = wysokość, Z = grubość (przód +t/2).
// Zawiasy i uchwyty dokładane są do grupy jak dotąd (pivot w krawędzi, uchwyt na z = t/2).
import * as THREE from 'three';
import { normalizeFrontStyle, normalizeFrontProfile, normalizeFrontEdge, frontEdgeSpec, shakerParts, ramiakParts, milledProfilePath, MILLED_DEPTH, SHAKER_BEVEL, MILLED_BEVEL, RAMIAK_BEVEL } from './front-style.js';

function rectShape(w, h) {
  const s = new THREE.Shape();
  const hw = Math.max(1, w / 2), hh = Math.max(1, h / 2);
  s.moveTo(-hw, -hh); s.lineTo(hw, -hh); s.lineTo(hw, hh); s.lineTo(-hw, hh); s.closePath();
  return s;
}

function polygonHole(pts) {
  const p = new THREE.Path();
  if (!pts || !pts.length) return null;
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
  p.closePath();
  return p;
}

// Centruje bryłę w Z (środek bryły na z = 0) i zwraca ją.
function centerZ(geom) {
  geom.computeBoundingBox();
  const bb = geom.boundingBox;
  const cz = (bb.min.z + bb.max.z) / 2;
  if (Math.abs(cz) > 1e-6) geom.translate(0, 0, -cz);
  geom.computeBoundingBox();
  return geom;
}

// Płaska płyta (front bazowy).
export function flatFrontGeometry(w, h, t) {
  return new THREE.BoxGeometry(w, h, t);
}

// S620: front z profilem krawędzi (fazowanie 45° / zaokrąglenie R2 / R5) — obrys z bevel, bbox = W×H×T.
export function edgeFrontGeometry(w, h, t, edge) {
  const W = Number(w) || 0, H = Number(h) || 0, T = Number(t) || 18;
  const sp = frontEdgeSpec(edge);
  if (sp.kind === 'straight') return new THREE.BoxGeometry(W, H, T);
  const bv = Math.max(0.2, Math.min(sp.size, Math.min(W, H, T) / 2 - 0.1));
  const shape = rectShape(W - 2 * bv, H - 2 * bv);
  const depth = Math.max(0.5, T - 2 * bv);
  const geom = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: Math.max(1, sp.segments), curveSegments: Math.max(4, sp.segments * 2), steps: 1 });
  return centerZ(geom);
}

// Shaker: rama z 4 listew (bevel z zewnątrz i fazowany wewnętrzny rant) + płyta wpuszczona 6 mm.
// Rama = ExtrudeGeometry prostokąta z otworem (bevel daje fazę), płyta = Box cofnięty o 6 mm.
export function shakerFrontMultimesh(w, h, t, edge) {
  const W = Number(w) || 0, H = Number(h) || 0, T = Number(t) || 18;
  const sp = shakerParts(W, H, T);
  const esp = frontEdgeSpec(edge);
  const bv = esp.kind === 'straight' ? SHAKER_BEVEL : Math.max(0.2, Math.min(esp.size, Math.min(W, H, T) / 2 - 0.1));
  const segs = esp.kind === 'straight' ? 1 : Math.max(1, esp.segments);
  const fr = sp.frame;
  // Zarys zewnętrzny pomniejszony o bevel (bevel rośnie na zewnątrz) — bbox = W×H×T.
  const shape = rectShape(W - 2 * bv, H - 2 * bv);
  const hole = polygonHole([[- (W - 2 * fr) / 2, -(H - 2 * fr) / 2], [(W - 2 * fr) / 2, -(H - 2 * fr) / 2], [(W - 2 * fr) / 2, (H - 2 * fr) / 2], [-(W - 2 * fr) / 2, (H - 2 * fr) / 2]]);
  if (hole) shape.holes.push(hole);
  const depth = Math.max(1, T - 2 * bv);
  const frameGeom = centerZ(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: segs, curveSegments: segs, steps: 1 }));
  const panelGeom = new THREE.BoxGeometry(sp.panel.w, sp.panel.h, sp.panel.t);
  panelGeom.translate(0, 0, sp.panel.z);
  return [
    { part: 'frame', geometry: frameGeom, z: 0 },
    { part: 'panel', geometry: panelGeom, z: 0 }
  ];
}

// S620: ramiak — rama z 4 listew + płycina MDF 6 mm (cofnięta 6 mm); profil krawędzi na ramie.
export function ramiakFrontMultimesh(w, h, t, edge) {
  const W = Number(w) || 0, H = Number(h) || 0, T = Number(t) || 18;
  const sp = ramiakParts(W, H, T);
  const esp = frontEdgeSpec(edge);
  const bv = esp.kind === 'straight' ? RAMIAK_BEVEL : Math.max(0.2, Math.min(esp.size, Math.min(W, H, T) / 2 - 0.1));
  const segs = esp.kind === 'straight' ? 1 : Math.max(1, esp.segments);
  const shape = rectShape(W - 2 * bv, H - 2 * bv);
  const hole = polygonHole([[-(W - 2 * sp.frame) / 2, -(H - 2 * sp.frame) / 2], [(W - 2 * sp.frame) / 2, -(H - 2 * sp.frame) / 2], [(W - 2 * sp.frame) / 2, (H - 2 * sp.frame) / 2], [-(W - 2 * sp.frame) / 2, (H - 2 * sp.frame) / 2]]);
  if (hole) shape.holes.push(hole);
  const depth = Math.max(1, T - 2 * bv);
  const frameGeom = centerZ(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: segs, curveSegments: segs, steps: 1 }));
  const panelGeom = new THREE.BoxGeometry(sp.panel.w, sp.panel.h, sp.panel.t);
  panelGeom.translate(0, 0, sp.panel.z);
  return [
    { part: 'frame', geometry: frameGeom, z: 0 },
    { part: 'panel', geometry: panelGeom, z: 0, panelMaterial: sp.material }
  ];
}

// MDF frezowany: płyta bazowa (t − 6 mm) + czoło z wyfrezowanym polem (profil rect / diamond / arch).
// Czoło = ExtrudeGeometry prostokąta z otworem profilu (bevel 2 mm = faza frezu) — pole cofnięte o 6 mm.
export function milledFrontMultimesh(w, h, t, profile, edge) {
  const W = Number(w) || 0, H = Number(h) || 0, T = Number(t) || 18;
  const pr = normalizeFrontProfile(profile);
  const esp = frontEdgeSpec(edge);
  const bv = esp.kind === 'straight' ? MILLED_BEVEL : Math.max(0.2, Math.min(esp.size, Math.min(W, H, T) / 2 - 0.1));
  const segs = esp.kind === 'straight' ? 1 : Math.max(2, esp.segments);
  const gd = Math.min(MILLED_DEPTH, Math.max(2, T * 0.4));
  const baseT = Math.max(2, T - gd);
  const baseGeom = new THREE.BoxGeometry(W, H, baseT);
  baseGeom.translate(0, 0, -gd / 2);
  const shape = rectShape(W - 2 * bv, H - 2 * bv);
  const pts = milledProfilePath(W, H, pr);
  const hole = polygonHole(pts);
  if (hole) shape.holes.push(hole);
  const layerDepth = Math.max(0.5, gd - 2 * bv);
  const layerGeom = centerZ(new THREE.ExtrudeGeometry(shape, { depth: layerDepth, bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: segs, curveSegments: Math.max(6, segs * 2), steps: 1 }));
  layerGeom.translate(0, 0, T / 2 - gd / 2);
  return [
    { part: 'base', geometry: baseGeom, z: 0 },
    { part: 'field', geometry: layerGeom, z: 0, profile: pr }
  ];
}

// Grupa frontu gotowa do wstawienia w scenie (z materiałem mat).
// Zwraca null dla flat (scena buduje wtedy pojedynczą płytę BoxGeometry jak dotąd).
export function styledFrontGroup(el, mat) {
  const style = normalizeFrontStyle(el && el.frontStyle);
  const edge = normalizeFrontEdge(el && el.frontEdge); // S620: profil krawędzi (fazowanie 45° / R2 / R5)
  const flatWithEdge = style === 'flat' && edge !== 'straight';
  if (style === 'flat' && !flatWithEdge) return null;
  const w = Number(el.width) || 0, h = Number(el.height) || 0, t = Number(el.thickness) || 18;
  let parts;
  if (style === 'flat') parts = [{ part: 'body', geometry: edgeFrontGeometry(w, h, t, edge), z: 0 }];
  else if (style === 'shaker') parts = shakerFrontMultimesh(w, h, t, edge);
  else if (style === 'ramiak') parts = ramiakFrontMultimesh(w, h, t, edge);
  else parts = milledFrontMultimesh(w, h, t, el.frontProfile, edge);
  const grp = new THREE.Group();
  parts.forEach((p) => {
    const m = new THREE.Mesh(p.geometry, mat);
    m.position.z = p.z || 0;
    m.castShadow = true; m.receiveShadow = true;
    m.userData.frontPart = p.part;
    if (p.profile) m.userData.frontProfile = p.profile;
    if (p.panelMaterial) m.userData.panelMaterial = p.panelMaterial;
    grp.add(m);
  });
  grp.userData.frontStyle = style;
  grp.userData.frontEdge = edge;
  return grp;
}
