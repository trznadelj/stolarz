import { t as tr } from '../i18n.js';

export const kind = 'lozko';
export const icon = '🛏️';
export function label() { return tr('tpl.bed'); }
export const defaults = {
  materialId: null, width: 1600, height: 900, depth: 2000, thickness: 60, liftUp: true
};
