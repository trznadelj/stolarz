import { t as tr } from '../i18n.js';

export const kind = 'szafka-wiszaca';
export const icon = '🧺';
export function label() { return tr('tpl.wallCabinet'); }
export const defaults = {
  materialId: null, width: 600, height: 700, depth: 332, thickness: 18, // S582 (K-11): korpus 332 + front 18 = 350 mm standard
  shelfCount: 1, doors: 2, drawers: 0, drawerThickness: 18,
  connectionTop: 'eccentric', connectionBottom: 'confirmat',
  doorMount: 'external', doorOpenDir: 'left', backType: 'mdf', backMount: 'rear', topOverlap: 'top', underLight: true,
  underLightType: 'led', lightSensor: 'none', lightPsu: 'none', lightDimmer: false,
  lift: ''
};
