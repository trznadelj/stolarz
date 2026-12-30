// S408: bryły odcinków blatu L/U (monolit) — osobny mesh na deskę między łączeniami
// (osobny materiał → podświetlenie tylko zaznaczonej deski; wycięcia zlewu/płyty przypisane do deski).
import * as THREE from 'three';
import { countertopSegments, segmentCutoutHoles } from './countertop-segments.js';
import { polyPanelGeometry } from './scene-geometry.js';

export function buildBlatSegmentMeshes(el, pmat) {
  const segs = (!el.light && el.monolith) ? countertopSegments(el) : [];
  if (segs.length < 2) return null;
  const meshes = segs.map((seg, si) => {
    const sEl = Object.assign({}, el, { poly: seg.poly, cutoutHoles: segmentCutoutHoles(el, seg), joints: [], monolith: false });
    const sbase = polyPanelGeometry(sEl);
    const sm = new THREE.Mesh(sbase, si === 0 ? pmat : pmat.clone());
    sm.userData.isPanelPlate = true;
    sm.userData.edgeSourceGeometry = sbase;
    sm.userData.blatSeg = si;
    sm.castShadow = true; sm.receiveShadow = true;
    return sm;
  });
  return { meshes, pbase: meshes[0].userData.edgeSourceGeometry };
}

// Pudełko świata zaznaczonego odcinka blatu (wymiary pojedynczej deski) — null, gdy brak aktywnego odcinka.
export function blatSegmentWorldBox(el, selectedSegment, group, segs) {
  const list = segs || ((el && el.monolith) ? countertopSegments(el) : []);
  if (!el || !list.length || !selectedSegment || selectedSegment.elId !== el.id || !group) return null;
  const seg = list[Number(selectedSegment.index)];
  if (!seg) return null;
  group.updateMatrixWorld(true);
  const ht = (Number(el.thickness) || 18) / 2;
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (const sx of [seg.x0, seg.x1]) for (const sy of [seg.y0, seg.y1]) for (const sz of [-ht, ht]) { v.set(sx, sy, sz).applyMatrix4(group.matrixWorld); box.expandByPoint(v); }
  return box.isEmpty() ? null : box;
}
