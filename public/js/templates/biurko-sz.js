import { t as tr } from '../i18n.js';

export const kind = 'biurko-sz';
export const icon = '🗄️';
export function label() { return tr('tpl.deskDrawers'); }
export const defaults = {
  materialId: null, width: 1400, height: 750, depth: 600, thickness: 18,
  drawers: 3, connectionTop: 'eccentric', connectionRail: 'confirmat',
  connectionBottom: 'confirmat', backType: 'board', backMount: 'rear'
};
