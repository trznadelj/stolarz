import { t as tr } from '../i18n.js';

export const kind = 'szafka-narozna';
export const icon = '◩';
export function label() { return tr('tpl.corner'); }
export const defaults = {
  materialId: null, armA: 900, armB: 900, width: 900, height: 720, depth: 560, thickness: 18,
  shelfCount: 1, legsOn: true, legs: 100
};
