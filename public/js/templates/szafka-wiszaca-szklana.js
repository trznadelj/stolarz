import { t as tr } from '../i18n.js';

export const kind = 'szafka-wiszaca-szklana';
export const icon = '🪟';
export function label() { return tr('tpl.glassCabinet'); }
export const defaults = {
  materialId: null, doorMaterialId: 'm-glass4', width: 600, height: 700, depth: 330, thickness: 18,
  shelfCount: 2, doors: 2, drawers: 0, drawerThickness: 18,
  connectionTop: 'eccentric', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'mdf', backMount: 'rear', topOverlap: 'top'
};
