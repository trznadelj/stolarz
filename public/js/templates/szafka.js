import { t as tr } from '../i18n.js';

export const kind = 'szafka';
export const icon = '🗄️';
export function label() { return tr('tpl.cabinet'); }
export const defaults = {
  materialId: null, width: 600, height: 720, depth: 300, thickness: 18,
  shelfCount: 1, doors: 1, drawers: 0, drawerThickness: 18,
  connectionTop: 'eccentric', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'top', legs: 0 };
