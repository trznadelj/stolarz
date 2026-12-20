import { t as tr } from '../i18n.js';

export const kind = 'szafka-pod-skos';
export const icon = '📐';
export function label() { return tr('tpl.slopedCabinet'); }
export const defaults = {
  materialId: null, width: 1600, height: 2200, depth: 600, thickness: 18,
  heightLow: 1400, heightHigh: 2200, slopeSide: 'left', legs: 100, doors: 2,
  shelfCount: 2, hangingRail: true, hangers: 4, doorMount: 'external', doorOpenDir: 'left',
  handleModel: 'bar-128-black', connectionTop: 'confirmat', connectionBottom: 'confirmat',
  backType: 'board', backMount: 'rear', topOverlap: 'sides'
};
