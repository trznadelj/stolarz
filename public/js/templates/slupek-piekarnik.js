import { t as tr } from '../i18n.js';

export const kind = 'slupek-piekarnik';
export const icon = '▤';
export function label() { return tr('tpl.tallOvenHousing'); }
export const defaults = {
  materialId: null, width: 600, height: 2100, depth: 560, thickness: 18,
  agdConfig: 'oven', doors: 0, drawers: 0, shelfCount: 0, legs: 0,
  connectionTop: 'confirmat', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'sides'
};
