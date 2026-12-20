import { t as tr } from '../i18n.js';

export const kind = 'obudowa-lodowki';
export const icon = '▯';
export function label() { return tr('tpl.fridgeHousing'); }
export const defaults = {
  materialId: null, width: 600, height: 2100, depth: 560, thickness: 18,
  nicheHeight: 1780, nicheBottom: 100, shelfCount: 0, doors: 0, drawers: 0,
  connectionTop: 'confirmat', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'sides'
};
