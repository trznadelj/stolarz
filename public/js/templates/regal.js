import { t as tr } from '../i18n.js';

export const kind = 'regal';
export const icon = '📚';
export function label() { return tr('tpl.shelf'); }
export const defaults = {
  materialId: null, width: 800, height: 1800, depth: 300, thickness: 18,
  shelfCount: 3, doors: 0, drawers: 0, drawerThickness: 18,
  connectionTop: 'confirmat', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'sides'
};
