import { t as tr } from '../i18n.js';

export const kind = 'szafa-przesuwna';
export const icon = '🚪';
export function label() { return tr('tpl.slidingWardrobe'); }
export const defaults = {
  materialId: null, width: 2000, height: 2200, depth: 620, thickness: 18,
  shelfCount: 2, doors: 2, drawers: 0, drawerThickness: 18, hangingRail: true, interiorDrawers: 0, topLight: false, trackShelf: true,
  slideSystem: 'sevroll-frame-line', drawerConnector: 'confirmat', hangers: 6,
  connectionTop: 'confirmat', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'sides'
};
