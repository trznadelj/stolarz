import { t as tr } from '../i18n.js';

export const kind = 'panel-tv';
export const icon = '📺';
export function label() { return tr('tpl.tvPanel'); }
export const defaults = {
  materialId: null, width: 1800, height: 1200, thickness: 18, depth: 240,
  shelf: true, led: true, wallMount: true
};
