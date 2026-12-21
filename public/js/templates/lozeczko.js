import { t as tr } from '../i18n.js';

export const kind = 'lozeczko';
export const icon = '🛏️';
export function label() { return tr('tpl.crib'); }
export const defaults = {
  materialId: null, width: 1200, height: 950, depth: 650, thickness: 18
};
