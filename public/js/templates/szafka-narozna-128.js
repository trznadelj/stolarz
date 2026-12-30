import { t as tr } from '../i18n.js';

export const kind = 'szafka-narozna-128';
export const icon = '◔';
export function label() { return tr('tpl.corner128'); }
export const defaults = {
  materialId: null, armA: 1280, armB: 600, width: 1280, height: 720, depth: 600, thickness: 18,
  doors: 2, shelfCount: 0, legsOn: true, legs: 100, mech: 'karuzela', backType: 'mdf', backMount: 'rear'
};
