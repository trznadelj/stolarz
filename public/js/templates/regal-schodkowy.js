import { t as tr } from '../i18n.js';

export const kind = 'regal-schodkowy';
export const icon = '🪜';
export function label() { return tr('tpl.stepShelf'); }
export const defaults = {
  materialId: null, width: 1200, height: 1600, depth: 320, thickness: 18, steps: 4,
  backType: 'board', backMount: 'rear' };
