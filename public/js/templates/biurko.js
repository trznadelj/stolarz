import { t as tr } from '../i18n.js';

export const kind = 'biurko';
export const icon = '🖥️';
export function label() { return tr('tpl.desk'); }
export const defaults = {
  materialId: null, width: 1200, height: 750, depth: 600, thickness: 18,
  drawers: 0, connectionTop: 'eccentric', connectionBottom: 'confirmat'
};
