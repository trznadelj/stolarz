import { t as tr } from '../i18n.js';

export const kind = 'szafka-narozna-128-lemans';
export const icon = '⟳';
export function label() { return tr('tpl.corner128Lemans'); }
// S277: narożna 128×60 z mechanizmem wieloosiowym LeMans II (obrót ~90° + wysuw 480 mm).
export const defaults = {
  materialId: null, armA: 1280, armB: 600, width: 1280, height: 720, depth: 600, thickness: 18,
  doors: 2, shelfCount: 0, legsOn: true, legs: 100, mech: 'lemans', backType: 'mdf', backMount: 'rear'
};
