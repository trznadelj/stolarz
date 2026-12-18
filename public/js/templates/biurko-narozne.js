import { t as tr } from '../i18n.js';

export const kind = 'biurko-narozne';
export const icon = '📐';
export function label() { return tr('tpl.cornerDesk'); }
export const defaults = {
  materialId: null, width: 1600, height: 750, depth: 1400, thickness: 18, topThickness: 28, wing: 600
};
