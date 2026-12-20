import * as store from '../store.js';
import { t as tr } from '../i18n.js';

export const kind = 'cokol';
export const icon = '▬';
export function label() { return tr('tpl.cokol'); }
export const defaults = {
  materialId: null, width: 2400, height: 100, depth: 560, thickness: 18, recess: 50
};
// Cokół (listwa cokołowa): pozioma listwa przy podłodze, cofnięta od frontu ciągu kuchennego.
// Parametry: szerokosc x wysokosc x grubosc; recess = cofniecie przedniej krawedzi od frontu korpusu (mm).
export function generate(_kind, p) {
  const matId = p.materialId || store.state.materials[0].id;
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const w = Number(p.width) || 2400;
  const h = Math.max(20, Number(p.height) || 100);
  const t = Number(p.thickness) || 18;
  const runD = Number(p.depth) || 560;
  const rec = Math.max(0, Number(p.recess) || 0);
  const z = runD / 2 - rec - t / 2;
  return [{
    id: store.newId(), type: 'panel', name: tr('n.plinth'), width: w, height: h, thickness: t,
    materialId: matId, grain: 0, edgeBanding: ebAll,
    transform: { x: 0, y: h / 2, z, rx: 0, ry: 0, rz: 0 }
  }];
}