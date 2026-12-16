import * as store from '../store.js';
import { t as tr } from '../i18n.js';

export const kind = 'lamele';
export const icon = '🪵';
export function label() { return tr('tpl.lamella'); }
export const defaults = {
  materialId: null, width: 1200, height: 2400, depth: 40, thickness: 30
};

// Lamele: dekoracyjny panel ścienny — pionowe listwy na cienkim podkładzie (tył).
// width × height = wymiar panelu; depth = wysunięcie listwy; thickness = szerokość listwy.
export function generate(_kind, p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, depth = p.depth, slatW = p.thickness || 30;
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const backT = 18; // podkład (felt/płyta) przy ścianie
  const els = [];
  // Podkład przy ścianie (cienki, na całej powierzchni panelu)
  els.push({
    id: store.newId(), type: 'panel', name: tr('n.slatBack'), width: w, height: h, thickness: backT,
    materialId: matId, grain: 0, edgeBanding: ebAll,
    transform: { x: 0, y: h / 2, z: 0, rx: 0, ry: 0, rz: 0 }
  });
  // Listwy pionowe, równomiernie rozłożone
  const gap = 20;
  const count = Math.max(1, Math.floor((w + gap) / (slatW + gap)));
  const totalSlatW = count * slatW;
  const step = (w - totalSlatW) / (count + 1);
  const z = backT / 2 + depth / 2;
  for (let i = 0; i < count; i++) {
    const x = -w / 2 + step + i * (slatW + step) + slatW / 2;
    els.push({
      id: store.newId(), type: 'panel', name: tr('n.slat'), width: slatW, height: h, thickness: depth,
      materialId: matId, grain: 0, edgeBanding: ebAll,
      transform: { x, y: h / 2, z, rx: 0, ry: 0, rz: 0 }
    });
  }
  return els;
}
