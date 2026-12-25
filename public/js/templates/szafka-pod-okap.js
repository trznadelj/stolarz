import { t as tr } from '../i18n.js';

export const kind = 'szafka-pod-okap';
export const icon = '▭';
export function label() { return tr('tpl.underHood'); }
export const defaults = {
  materialId: null, width: 600, height: 360, depth: 300, thickness: 18,
  shelfCount: 0, doors: 2, drawers: 0, drawerThickness: 18,
  connectionTop: 'eccentric', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'mdf', backMount: 'rear', topOverlap: 'top',
  hood: true, hoodFull: false,
  // S206: pod szafka z okapem nie montujemy tasmy LED.
  underLight: false, underLightType: 'none'
};
