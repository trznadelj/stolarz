import { t as tr } from '../i18n.js';
import * as store from '../store.js';
import { metalFramePlan } from '../metal-frame.js';

export const kind = 'stol-stelaz';
export const icon = '▭';
export function label() { return tr('tpl.tableFrame'); }
export const defaults = {
  materialId: null, width: 1600, depth: 850, height: 750, topThickness: 38,
  profile: '40', color: 'black', variant: 'weld'
};

// S658: blat drewniany (30–40 mm, panel do rozkroju/BOM) + stelaż metalowy (appliance metal-frame).
export function generateStolStelaz(p) {
  const plan = metalFramePlan(p || {});
  const q = plan.params;
  const matId = q.materialId || store.state.materials[0].id;
  const top = {
    id: store.newId(), type: 'panel', name: tr('tpl.tableFrameTop'), width: q.width, height: q.depth,
    thickness: q.topThickness, materialId: matId, grain: 0,
    edgeBanding: { top: true, bottom: true, left: true, right: true },
    tableTop: true, edgeRadius: 6,
    transform: { x: 0, y: q.height - q.topThickness / 2, z: 0, rx: -Math.PI / 2, ry: 0, rz: 0 }
  };
  const frame = {
    id: store.newId(), type: 'appliance', appliance: 'metal-frame', name: tr('tpl.tableFrame'),
    width: q.width, height: q.height, depth: q.depth, materialId: matId, grain: 0,
    variant: q.variant, frameVariant: q.variant, color: q.color, frameColor: q.color,
    profile: q.profile, frameProfile: q.profile, topThickness: q.topThickness, frameHeight: plan.frameHeight,
    frameMeters: plan.meters, frameKg: plan.kg, frameSku: plan.sku,
    transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
  };
  return [top, frame];
}
