import { t as tr } from '../i18n.js';

export const kind = 'lozko-podnoszone';
export const icon = '🛏️';
export function label() { return tr('tpl.liftBed'); }
export const defaults = {
  materialId: null, width: 1600, height: 420, depth: 2000, thickness: 18,
  headboardHeight: 900, legs: 60, drawers: 0, drawerThickness: 16, liftUp: true, platform: true,
  runner: 'lm-rolkowa', drawerConnector: 'confirmat', handleModel: 'bar-128-black'
};
