import { t as tr } from '../i18n.js';

export const kind = 'szafka-slepy';
export const icon = '◧';
export function label() { return tr('tpl.cornerBlind'); }
export const defaults = {
  materialId: null, armA: 680, armB: 560, width: 680, height: 720, depth: 560, thickness: 18,
  doors: 1, shelfCount: 1, legsOn: true, legs: 100, backType: 'mdf', backMount: 'rear'
};
