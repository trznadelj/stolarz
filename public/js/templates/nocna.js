import { t as tr } from '../i18n.js';

export const kind = 'nocna';
export const icon = '🛏️';
export function label() { return tr('tpl.nightstand'); }
export const defaults = {
  materialId: null, width: 450, height: 500, depth: 400, thickness: 18,
  shelfCount: 0, doors: 0, drawers: 2, drawerThickness: 18,
  connectionTop: 'eccentric', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'top', legs: 0 };
