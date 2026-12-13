import { t as tr } from '../i18n.js';

export const kind = 'kwiatek';
export const icon = '🪴';
export function label() { return tr('tpl.flower'); }
export const defaults = {
  materialId: null, width: 180, height: 450, depth: 180, thickness: 18
};
