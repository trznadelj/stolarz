import { t as tr } from '../i18n.js';

export const kind = 'szafka-cargo-wysoka';
export const icon = '🥫';
export function label() { return tr('tpl.cargoTall'); }
export const defaults = {
  materialId: null, width: 300, height: 2100, depth: 560, thickness: 18,
  shelfCount: 5, doors: 1, drawers: 0, drawerThickness: 18,
  connectionTop: 'confirmat', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'sides'
};
