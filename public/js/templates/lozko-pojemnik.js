import { t as tr } from '../i18n.js';

export const kind = 'lozko-pojemnik';
export const icon = '🛏️';
export function label() { return tr('tpl.storageBed'); }
export const defaults = {
  materialId: null, width: 1600, height: 420, depth: 2000, thickness: 18,
  headboardHeight: 900, legs: 60, drawers: 2, drawerThickness: 16, liftUp: true,
  runner: 'lm-rolkowa', drawerConnector: 'confirmat', handleModel: 'bar-128-black'
};
