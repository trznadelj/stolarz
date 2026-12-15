import * as store from '../store.js';
import { t as tr } from '../i18n.js';

export const kind = 'blat';
export const icon = '▬';
export function label() { return tr('tpl.countertop'); }
export const defaults = {
  materialId: null, width: 2400, height: 740, depth: 620, thickness: 38
};
// Blat: pozioma płyta (wymiar: szerokość x głębokość, grubość); height = wysokość montażu.
export function generate(_kind, p) {
  const matId = p.materialId || store.state.materials[0].id;
  const ebAll = { top: true, bottom: true, left: true, right: true };
  return [{
    id: store.newId(), type: 'panel', name: tr('n.top'), width: p.width, height: p.depth, thickness: p.thickness || 38,
    materialId: matId, grain: 0, edgeBanding: ebAll,
    transform: { x: 0, y: p.height || 740, z: 0, rx: -Math.PI / 2, ry: 0, rz: 0 }
  }];
}
