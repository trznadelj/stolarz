import { t as tr } from '../i18n.js';

export const kind = 'szuflady-kuchnia';
export const icon = '🗄️';
export function label() { return tr('tpl.kitchenDrawers'); }
export const defaults = {
  materialId: null, width: 600, height: 720, depth: 560, thickness: 18,
  shelfCount: 0, doors: 0, drawers: 4, drawerThickness: 18,
  connectionTop: 'confirmat', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'sides', legsOn: true, legs: 100, noTop: true
};
