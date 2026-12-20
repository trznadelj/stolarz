import { t as tr } from '../i18n.js';

export const kind = 'garderoba';
export const icon = '🚪';
export function label() { return tr('tpl.walkIn'); }
export const defaults = {
  materialId: null, width: 2400, height: 2200, depth: 600, thickness: 18,
  sections: 3, shelfCount: 4, drawerCount: 3, doubleRail: true, doors: 0, mirror: false,
  hangers: 4, runner: 'lm-rolkowa', drawerThickness: 16, drawerConnector: 'confirmat',
  handleModel: 'bar-128-black', connectionTop: 'confirmat', connectionBottom: 'confirmat',
  backType: 'board', backMount: 'rear', topOverlap: 'sides'
};
