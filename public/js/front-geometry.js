// S237: geometria 3D frontów — płaska płyta, shaker (rama 4 listwy + płyta wpuszczona 6 mm), MDF frezowany (pole z profilem).
// Buduje grupę w lokalnym układzie frontu: środek w (0,0,0), X = szerokość, Y = wysokość, Z = grubość (przód +t/2).
// Zawiasy i uchwyty dokładane są do grupy jak dotąd (pivot w krawędzi, uchwyt na z = t/2).
import * as THREE from 'three';
import { normalizeFrontStyle, normalizeFrontProfile, shakerParts, milledProfilePath, MILLED_DEPTH, SHAKER_BEVEL, MILLED_BEVEL } from './front-style.js';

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

// Shaker: rama z 4 listew (bevel z zewnątrz i fazowany wewnętrzny rant) + płyta wpuszczona 6 mm.
// Rama = ExtrudeGeometry prostokąta z otworem (bevel daje fazę), płyta = Box cofnięty o 6 mm.
export function shakerFrontMultimesh(w, h, t) {
  const W = Number(w) || 0, H = Number(h) || 0, T = Number(t) || 18;
  const sp = shakerParts(W, H, T);
  const bv = SHAKER_BEVEL;
  const fr = sp.frame;
  // Zarys zewnętrzny pomniejszony o bevel (bevel rośnie na zewnątrz) — bbox = W×H×T.
  const shape = rectShape(W - 2 * bv, H - 2 * bv);
  const hole = polygonHole([[- (W - 2 * fr) / 2, -(H - 2 * fr) / 2], [(W - 2 * fr) / 2, -(H - 2 * fr) / 2], [(W - 2 * fr) / 2, (H - 2 * fr) / 2], [-(W - 2 * fr) / 2, (H - 2 * fr) / 2]]);
  if (hole) shape.holes.push(hole);
  const depth = Math.max(1, T - 2 * bv);
  const frameGeom = centerZ(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: 1, curveSegments: 1, steps: 1 }));
  const panelGeom = new THREE.BoxGeometry(sp.panel.w, sp.panel.h, sp.panel.t);
  panelGeom.translate(0, 0, sp.panel.z);
  return [
    { part: 'frame', geometry: frameGeom, z: 0 },
    { part: 'panel', geometry: panelGeom, z: 0 }
  ];
}

// MDF frezowany: płyta bazowa (t − 6 mm) + czoło z wyfrezowanym polem (profil rect / diamond / arch).
// Czoło = ExtrudeGeometry prostokąta z otworem profilu (bevel 2 mm = faza frezu) — pole cofnięte o 6 mm.
export function milledFrontMultimesh(w, h, t, profile) {
  const W = Number(w) || 0, H = Number(h) || 0, T = Number(t) || 18;
  const pr = normalizeFrontProfile(profile);
  const bv = MILLED_BEVEL;
  const gd = Math.min(MILLED_DEPTH, Math.max(2, T * 0.4));
  const baseT = Math.max(2, T - gd);
  const baseGeom = new THREE.BoxGeometry(W, H, baseT);
  baseGeom.translate(0, 0, -gd / 2);
  const shape = rectShape(W - 2 * bv, H - 2 * bv);
  const pts = milledProfilePath(W, H, pr);
  const hole = polygonHole(pts);
  if (hole) shape.holes.push(hole);
  const layerDepth = Math.max(0.5, gd - 2 * bv);
  const layerGeom = centerZ(new THREE.ExtrudeGeometry(shape, { depth: layerDepth, bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: 1, curveSegments: 6, steps: 1 }));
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
  if (style === 'flat') return null;
  const w = Number(el.width) || 0, h = Number(el.height) || 0, t = Number(el.thickness) || 18;
  const parts = style === 'shaker' ? shakerFrontMultimesh(w, h, t) : milledFrontMultimesh(w, h, t, el.frontProfile);
  const grp = new THREE.Group();
  parts.forEach((p) => {
    const m = new THREE.Mesh(p.geometry, mat);
    m.position.z = p.z || 0;
    m.castShadow = true; m.receiveShadow = true;
    m.userData.frontPart = p.part;
    if (p.profile) m.userData.frontProfile = p.profile;
    grp.add(m);
  });
  grp.userData.frontStyle = style;
  return grp;
}
