import { t as tr } from '../i18n.js';

export const kind = 'szafka-pod-zlew';
export const icon = '🍽';
export function label() { return tr('tpl.sinkBase'); }
export const defaults = {
  materialId: null, width: 800, height: 720, depth: 560, thickness: 18,
  shelfCount: 0, doors: 2, drawers: 0, drawerThickness: 18,
  connectionTop: 'eccentric', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'mdf', backMount: 'rear', topOverlap: 'top', legsOn: true, legs: 100, noTop: true, drainer: false };
