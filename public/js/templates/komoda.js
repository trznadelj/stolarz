import { t as tr } from '../i18n.js';

export const kind = 'komoda';
export const icon = '🗃️';
export function label() { return tr('tpl.chest'); }
export const defaults = {
  materialId: null, width: 1000, height: 800, depth: 420, thickness: 18,
  shelfCount: 0, doors: 0, drawers: 4, drawerThickness: 18,
  connectionTop: 'confirmat', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'sides', legs: 0 };
