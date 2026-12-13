import { t as tr } from '../i18n.js';

export const kind = 'krzeslo';
export const icon = '🪑';
export function label() { return tr('tpl.chair'); }
export const defaults = {
  materialId: null, width: 450, height: 900, depth: 450, thickness: 18
};
