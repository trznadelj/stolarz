import * as store from '../store.js';
import { t as tr } from '../i18n.js';

export const kind = 'blenda';
export const icon = '▮';
export function label() { return tr('tpl.blenda'); }
export const defaults = {
  materialId: null, width: 50, height: 720, depth: 18, thickness: 18
};

// Blenda (listwa maskująca): pionowy panel przy ścianie / narożniku, wszystkie krawędzie oklejone.
// Szerokość 20-200 mm (domyślnie 50), wysokość np. 720 (szafki dolne) lub 2100 (słupki).
export function generate(_kind, p) {
  const matId = p.materialId || store.state.materials[0].id;
  const ebAll = { top: true, bottom: true, left: true, right: true };
  let w = Number(p.width);
  if (!Number.isFinite(w) || w <= 0) w = 50;
  w = Math.max(20, Math.min(200, w));
  const h = Math.max(40, Number(p.height) || 720);
  const t = Math.max(8, Number(p.thickness) || 18);
  return [{
    id: store.newId(), type: 'panel', name: tr('n.blenda'), width: w, height: h, thickness: t,
    materialId: matId, grain: 90, edgeBanding: ebAll, blenda: true,
    transform: { x: 0, y: h / 2, z: 0, rx: 0, ry: 0, rz: 0, t: t }
  }];
}
