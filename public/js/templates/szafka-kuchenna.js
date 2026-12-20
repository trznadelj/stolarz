import { t as tr } from '../i18n.js';

export const kind = 'szafka-kuchenna';
export const icon = '🍽️';
export function label() { return tr('tpl.kitchenBase'); }
export const defaults = {
  materialId: null, width: 600, height: 720, depth: 560, thickness: 18,
  shelfCount: 1, doors: 2, drawers: 1, drawerThickness: 18,
  connectionTop: 'eccentric', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'sides', legsOn: true, legs: 100, noTop: true
};
