import { t as tr } from '../i18n.js';

export const kind = 'szafka-przedpokoj';
export const icon = '🧥';
export function label() { return tr('tpl.hallUnit'); }
export const defaults = {
  materialId: null, width: 1000, height: 2200, depth: 500, thickness: 18,
  shoeHeight: 450, doors: 2, hangers: 4
};
