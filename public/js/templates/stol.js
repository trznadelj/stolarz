import { t as tr } from '../i18n.js';

export const kind = 'stol';
export const icon = '🍽️';
export function label() { return tr('tpl.table'); }
export const defaults = {
  materialId: null, width: 1400, height: 750, depth: 800, thickness: 18
};
