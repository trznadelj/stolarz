import { t as tr } from '../i18n.js';

export const kind = 'komoda-mix';
export const icon = '🗄️';
export function label() { return tr('tpl.chestMix'); }
export const defaults = {
  materialId: null, width: 1200, height: 850, depth: 420, thickness: 18,
  shelfCount: 1, doors: 2, drawers: 2, drawerThickness: 18,
  connectionTop: 'confirmat', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'sides', legs: 0 };
