import { t as tr } from '../i18n.js';

export const kind = 'szafa';
export const icon = '🚪';
export function label() { return tr('tpl.wardrobe'); }
export const defaults = {
  materialId: null, width: 1200, height: 2000, depth: 600, thickness: 18,
  shelfCount: 1, doors: 2, drawers: 0, drawerThickness: 18, hangingRail: true, hangers: 6,
  connectionTop: 'confirmat', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'sides'
};
