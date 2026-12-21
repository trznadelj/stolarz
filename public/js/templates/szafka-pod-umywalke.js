import { t as tr } from '../i18n.js';

export const kind = 'szafka-pod-umywalke';
export const icon = '🛁';
export function label() { return tr('tpl.vanity'); }
export const defaults = {
  materialId: null, width: 800, height: 520, depth: 500, thickness: 18,
  drawers: 2, runner: 'lm-rolkowa', drawerThickness: 16,
  connectionTop: 'confirmat', connectionBottom: 'confirmat',
  backType: 'board', backMount: 'rear', topOverlap: 'sides', handleModel: null
};
