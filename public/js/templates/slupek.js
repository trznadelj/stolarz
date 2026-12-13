import { t as tr } from '../i18n.js';

export const kind = 'slupek';
export const icon = '🗄️';
export function label() { return tr('tpl.tallChest'); }
export const defaults = {
  materialId: null, width: 500, height: 1600, depth: 420, thickness: 18,
  shelfCount: 0, doors: 0, drawers: 5, drawerThickness: 18,
  connectionTop: 'confirmat', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'top'
};
