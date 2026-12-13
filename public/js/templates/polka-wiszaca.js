import { t as tr } from '../i18n.js';

export const kind = 'polka-wiszaca';
export const icon = '📚';
export function label() { return tr('tpl.wallShelf'); }
export const defaults = {
  materialId: null, width: 900, height: 1500, depth: 250, thickness: 18
};
