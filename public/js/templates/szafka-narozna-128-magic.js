import { t as tr } from '../i18n.js';

export const kind = 'szafka-narozna-128-magic';
export const icon = '⇄';
export function label() { return tr('tpl.corner128Magic'); }
// S277: narożna 128×60 z mechanizmem wieloosiowym Magic Corner II (kosz przedni wysuwany + tylny obrót ~90° i wysuw).
export const defaults = {
  materialId: null, armA: 1280, armB: 600, width: 1280, height: 720, depth: 600, thickness: 18,
  doors: 2, shelfCount: 0, legsOn: true, legs: 100, mech: 'magic', backType: 'mdf', backMount: 'rear'
};
