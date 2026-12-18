import { t as tr } from '../i18n.js';

export const kind = 'rtv';
export const icon = '📺';
export function label() { return tr('tpl.rtv'); }
export const defaults = {
  materialId: null, width: 1600, height: 450, depth: 400, thickness: 18,
  shelfCount: 1, doors: 2, drawers: 0, drawerThickness: 18,
  connectionTop: 'confirmat', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'sides', legs: 0 };
