import { t as tr } from '../i18n.js';

export const kind = 'szafka-cargo';
export const icon = '🗄️';
export function label() { return tr('tpl.cargo'); }
export const defaults = {
  materialId: null, width: 300, height: 720, depth: 560, thickness: 18,
  shelfCount: 3, doors: 1, drawers: 0, drawerThickness: 18, cargoMaxima: false,
  connectionTop: 'confirmat', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'mdf', backMount: 'rear', topOverlap: 'sides', legsOn: true, legs: 100, noTop: true
};
