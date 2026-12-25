import { t as tr } from '../i18n.js';

export const kind = 'szafka-kosz';
export const icon = '🗑';
export function label() { return tr('tpl.wasteCabinet'); }
export const defaults = {
  materialId: null, width: 450, height: 720, depth: 560, thickness: 18,
  shelfCount: 0, doors: 0, drawers: 0, drawerThickness: 18, wasteConfig: '2x30',
  connectionTop: 'confirmat', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'mdf', backMount: 'rear', topOverlap: 'sides',
  legsOn: true, legs: 100, noTop: true
};
