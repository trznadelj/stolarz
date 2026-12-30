// S338: „Dodaj płytę przyległą” — nowa płyta dopasowana wymiarem do zaznaczonej, przy jej krawędzi
// (styk bez szczelin, grubość T wzdłuż wybranej osi), od razu połączona konfirmatami i zaznaczona.
import * as THREE from 'three';
import * as store from './store.js';
import { t as tr } from './i18n.js';

const AXES = ['x', 'y', 'z'];
// side -> [oś (0=X,1=Y,2=Z), kierunek (+1/−1)]
export const ADJACENT_SIDES = Object.freeze({
  right: { axis: 0, sign: 1 },
  left: { axis: 0, sign: -1 },
  up: { axis: 1, sign: 1 },
  down: { axis: 1, sign: -1 },
  front: { axis: 2, sign: 1 },
  back: { axis: 2, sign: -1 }
});
export const ADJACENT_MENU = Object.freeze([
  ['right', 'p.adjRight'], ['left', 'p.adjLeft'], ['up', 'p.adjUp'],
  ['down', 'p.adjDown'], ['front', 'p.adjFront'], ['back', 'p.adjBack']
]);

// Światowa obwiednia płyty (AABB) z jej wymiarów i obrotu (rx/ry/rz).
export function panelWorldBox(el) {
  const w = Number(el.width) || 0, h = Number(el.height) || 0, t = Number(el.thickness) || 18;
  const tr2 = el.transform || {};
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tr2.rx || 0, tr2.ry || 0, tr2.rz || 0, 'XYZ'));
  const m = new THREE.Matrix4().makeRotationFromQuaternion(q).elements;
  const ex = Math.abs(m[0]) * w / 2 + Math.abs(m[4]) * h / 2 + Math.abs(m[8]) * t / 2;
  const ey = Math.abs(m[1]) * w / 2 + Math.abs(m[5]) * h / 2 + Math.abs(m[9]) * t / 2;
  const ez = Math.abs(m[2]) * w / 2 + Math.abs(m[6]) * h / 2 + Math.abs(m[10]) * t / 2;
  const cx = Number(tr2.x) || 0, cy = Number(tr2.y) || 0, cz = Number(tr2.z) || 0;
  return {
    min: { x: cx - ex, y: cy - ey, z: cz - ez },
    max: { x: cx + ex, y: cy + ey, z: cz + ez },
    center: { x: cx, y: cy, z: cz }
  };
}

// Opis nowej płyty przyległej z podanej strony zaznaczonej płyty.
export function adjacentSpec(el, side) {
  const sd = ADJACENT_SIDES[side];
  if (!el || el.type !== 'panel' || !sd) return null;
  const box = panelWorldBox(el);
  const T = Math.max(1, Number(el.thickness) || 18);
  const ext = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z];
  const newExt = ext.slice();
  newExt[sd.axis] = T;
  const center = [box.center.x, box.center.y, box.center.z];
  center[sd.axis] = sd.sign > 0 ? box.max[AXES[sd.axis]] + T / 2 : box.min[AXES[sd.axis]] - T / 2;
  const nBox = {
    min: { x: box.min.x, y: box.min.y, z: box.min.z },
    max: { x: box.max.x, y: box.max.y, z: box.max.z }
  };
  if (sd.sign > 0) { nBox.min[AXES[sd.axis]] = box.max[AXES[sd.axis]]; nBox.max[AXES[sd.axis]] = box.max[AXES[sd.axis]] + T; }
  else { nBox.max[AXES[sd.axis]] = box.min[AXES[sd.axis]]; nBox.min[AXES[sd.axis]] = box.min[AXES[sd.axis]] - T; }
  // S350: nowa płyta pozioma (nad/pod) nie może wchodzić w plecy korpusu — dociągnij jej tył do lica pleców
  // (jak półka w kreatorze: głębokość D−T, środek z = T/2), zachowując styk z płytą bazową w Y.
  const isFlat = (box.max.y - box.min.y) <= Math.min(box.max.x - box.min.x, box.max.z - box.min.z) + 0.5;
  if (sd.axis === 1 && isFlat && store.state && Array.isArray(store.state.elements)) {
    let zMin = box.min.z;
    store.state.elements.forEach((b) => {
      if (!b || b.id === el.id || b.type !== 'panel') return;
      const bb = panelWorldBox(b);
      const thin = bb.max.z - bb.min.z < (box.max.z - box.min.z) - 0.5;
      const atRear = bb.min.z <= box.min.z + Math.max(40, T) && bb.max.z > box.min.z + 0.5;
      if (!(thin && atRear)) return; // tylko cieńsza płyta przy tyle (plecy), nie np. cokół z przodu
      const sameGroup = !!(el.groupId && b.groupId === el.groupId);
      const touchesBase = bb.min.x <= box.max.x + 1 && bb.max.x >= box.min.x - 1 &&
        bb.min.y <= box.max.y + 1 && bb.max.y >= box.min.y - 1 &&
        bb.min.z <= box.max.z + 1 && bb.max.z >= box.min.z - 1;
      if (!sameGroup && !(touchesBase && !(b.groupId && el.groupId))) return;
      if (!(bb.min.x < nBox.max.x - 0.5 && bb.max.x > nBox.min.x + 0.5)) return;
      if (!(bb.min.y < nBox.max.y - 0.5 && bb.max.y > nBox.min.y + 0.5)) return;
      if (bb.max.z > nBox.min.z + 0.5 && bb.min.z < nBox.max.z - 0.5) zMin = Math.max(zMin, bb.max.z);
    });
    if (zMin > box.min.z + 0.5 && box.max.z - zMin >= T - 0.01) {
      nBox.min.z = zMin;
      newExt[2] = box.max.z - zMin;
      center[2] = (zMin + box.max.z) / 2;
    }
  }
  // Orientacja grubości: lokalne Z = oś przesunięcia, lokalne X/Y = pozostałe wymiary.
  let width, height, rx = 0, ry = 0, rz = 0;
  if (sd.axis === 0) { width = newExt[2]; height = newExt[1]; ry = Math.PI / 2; }
  else if (sd.axis === 1) { width = newExt[0]; height = newExt[2]; rx = -Math.PI / 2; }
  else { width = newExt[0]; height = newExt[1]; }
  return {
    side, axis: sd.axis, sign: sd.sign,
    width: store.round(width, 1), height: store.round(height, 1), thickness: T,
    x: store.round(center[0], 1), y: store.round(center[1], 1), z: store.round(center[2], 1), rx, ry, rz,
    selBox: box, box: nBox,
    plane: sd.sign > 0 ? box.max[AXES[sd.axis]] : box.min[AXES[sd.axis]]
  };
}

// Łączniki (konfirmaty) między zaznaczoną płytą a nową — wzdłuż linii styku, 2 szt. (albo 1 przy krótkim styku).
export function adjacentConnections(sel, newEl, spec, opts) {
  const o = opts || {};
  const type = o.connectType === 'through' ? 'through' : 'confirmat';
  const axis = spec.axis;
  const others = [0, 1, 2].filter((i) => i !== axis).map((i) => ({
    axis: i, lo: spec.selBox.min[AXES[i]], hi: spec.selBox.max[AXES[i]], len: spec.selBox.max[AXES[i]] - spec.selBox.min[AXES[i]]
  }));
  const joint = others[0].len >= others[1].len ? others[0] : others[1];
  const third = joint === others[0] ? others[1] : others[0];
  const pts = joint.len >= 160 ? [joint.lo + joint.len * 0.25, joint.lo + joint.len * 0.75] : [(joint.lo + joint.hi) / 2];
  const dir = new THREE.Vector3();
  dir[AXES[axis]] = spec.sign;
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  const out = [];
  pts.forEach((pt) => {
    const pos = { x: 0, y: 0, z: 0 };
    pos[AXES[axis]] = spec.plane + spec.sign * 1; // 1 mm w nową płytę (pewno styk z obiema bryłami)
    pos[AXES[joint.axis]] = pt;
    pos[AXES[third.axis]] = (third.lo + third.hi) / 2;
    const c = store.newConnection(type, { x: store.round(pos.x, 1), y: store.round(pos.y, 2), z: store.round(pos.z, 1) });
    c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
    c.panelIds = [sel.id, newEl.id];
    out.push(c);
  });
  return out;
}

// Dodaje płytę przyległą do zaznaczonej (stukających się), w tej samej grupie i z łącznikami.
export function addAdjacentPanel(side, opts) {
  const o = opts || {};
  const sel = store.getEl(store.selectedId);
  if (!sel || sel.type !== 'panel') return null;
  const spec = adjacentSpec(sel, side);
  if (!spec) return null;
  store.pushUndo(tr('p.adjUndo'));
  const nPanels = (store.state.elements || []).filter((e) => e && e.type === 'panel').length + 1;
  const el = store.newPanel({
    name: tr('n.panel') + ' ' + nPanels,
    width: spec.width, height: spec.height, thickness: spec.thickness,
    materialId: sel.materialId, grain: sel.grain || 0,
    edgeBanding: Object.assign({}, sel.edgeBanding || {}),
    transform: { x: spec.x, y: spec.y, z: spec.z, rx: spec.rx, ry: spec.ry, rz: spec.rz }
  });
  const grp = sel.groupId ? store.getGroup(sel.groupId) : null;
  if (grp) el.groupId = grp.id;
  store.state.elements.push(el);
  if (grp) grp.memberIds = (grp.memberIds || []).concat(el.id);
  const conns = adjacentConnections(sel, el, spec, o);
  conns.forEach((c) => {
    if (grp) c.groupId = grp.id;
    store.state.elements.push(c);
    if (grp) grp.memberIds.push(c.id);
  });
  store.setMultiSelect([]);
  store.setPickedGroup(false);
  store.setSelectedId(el.id);
  if (typeof o.afterStateChange === 'function') o.afterStateChange();
  else if (store.hooks && typeof store.hooks.afterStateChange === 'function') store.hooks.afterStateChange();
  if (typeof o.setSelected === 'function') o.setSelected(el.id);
  return { panel: el, connections: conns, spec };
}

// Sekcja „szybkie akcje” w panelu Właściwości (tylko dla płyty).
export function adjacentActionsHtml() {
  const btn = (side, key) => '<button type="button" class="elbtn" data-adj="' + side + '">' + tr(key) + '</button>';
  return '<div class="props-field" id="p-adj-actions"><label>' + tr('p.adjTitle') + '</label>' +
    '<div class="props-row">' + btn('left', 'p.adjLeft') + btn('right', 'p.adjRight') + btn('up', 'p.adjUp') + '</div>' +
    '<div class="props-row">' + btn('down', 'p.adjDown') + btn('front', 'p.adjFront') + btn('back', 'p.adjBack') + '</div>' +
    '<div class="hint">' + tr('p.adjHint') + '</div></div>';
}

export function bindAdjacentActions(wrap, opts) {
  if (!wrap || !wrap.querySelectorAll) return;
  wrap.querySelectorAll('[data-adj]').forEach((b) => {
    b.onclick = () => { addAdjacentPanel(b.dataset.adj, opts || {}); };
  });
}

