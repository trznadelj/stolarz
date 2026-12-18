import { t as tr } from '../i18n.js';

export const kind = 'szafka-lustro';
export const icon = '🪞';
export function label() { return tr('tpl.mirrorCabinet'); }
export const defaults = {
  materialId: null, width: 700, height: 700, depth: 170, thickness: 18,
  shelfCount: 1, doors: 2,
  connectionTop: 'confirmat', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'sides'
};
