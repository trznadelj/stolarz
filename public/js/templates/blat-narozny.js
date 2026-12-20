import * as store from '../store.js';
import { t as tr } from '../i18n.js';

export const kind = 'blat-narozny';
export const icon = '⌐';
export function label() { return tr('tpl.cornerTop'); }
export const defaults = {
  materialId: null, armA: 2400, armB: 1800, width: 2400, depth: 600, thickness: 38, height: 840
};

// Blat narożny w kształcie L: ramię A wzdłuż ściany tylnej (X), ramię B wzdłuż ściany lewej (Z),
// głębokość (szerokość ramienia) depth. Obrys L z wycięciem wewnętrznym; w 3D płyta z ExtrudeGeometry (el.poly).
// height = wysokość montażu (środek płyty, jak w blacie: 840 -> górna płaszczyzna 859 mm).
export function generate(_kind, p) {
  const matId = p.materialId || store.state.materials[0].id;
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const t = Math.max(18, Number(p.thickness) || 38);
  const A = Math.max(600, Number(p.armA) || Number(p.width) || 2400);
  const B = Math.max(600, Number(p.armB) || 1800);
  let d = Math.max(300, Number(p.depth) || 600);
  d = Math.min(d, A - 100, B - 100);
  const y = p.height != null && p.height !== '' ? Number(p.height) : 840;
  const cx = A / 2, cz = B / 2;
  // Obrys L we współrzędnych płyty (x = światowe X, y = -światowe Z), wyśrodkowany.
  const poly = [
    [-cx, cz], [cx, cz], [cx, cz - d], [d - cx, cz - d], [d - cx, -cz], [-cx, -cz]
  ];
  const el = {
    id: store.newId(), type: 'panel', name: tr('n.cornerTop') + ' ' + Math.round(A) + ' x ' + Math.round(B),
    width: A, height: B, thickness: t, materialId: matId, grain: 0, edgeBanding: ebAll,
    poly, cornerTop: true, isCountertop: true,
    transform: { x: 0, y, z: 0, rx: -Math.PI / 2, ry: 0, rz: 0 }
  };
  return [el];
}
