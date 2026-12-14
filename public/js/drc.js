import * as THREE from 'three';
import * as store from './store.js';
import { elementGroups } from './scene.js';
import { t } from './i18n.js';

function box(id) {
  const g = elementGroups.get(id);
  if (!g) return null;
  g.updateMatrixWorld(true);
  const b = new THREE.Box3();
  const tmp = new THREE.Box3();
  g.traverse((o) => {
    if (!o.isMesh || o.userData.isHardware) return; // pomijamy zawiasy/okleinę (jak w detekcji kolizji)
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    b.union(tmp);
  });
  return b.isEmpty() ? null : b;
}

export function runDRC() {
  const issues = [];
  const solidTypes = ['panel', 'door', 'drawer', 'frame'];
  const solids = store.state.elements.filter((e) => solidTypes.indexOf(e.type) >= 0);
  const eps = 1;

  const boxes = solids.map((e) => ({ el: e, b: box(e.id) })).filter((x) => x.b);

  // 1) Nakładanie się płytek
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      const ox = Math.min(a.b.max.x, b.b.max.x) - Math.max(a.b.min.x, b.b.min.x);
      const oy = Math.min(a.b.max.y, b.b.max.y) - Math.max(a.b.min.y, b.b.min.y);
      const oz = Math.min(a.b.max.z, b.b.max.z) - Math.max(a.b.min.z, b.b.min.z);
      if (ox > eps && oy > eps && oz > eps) {
        issues.push({ kind: 'error', text: t('drc.overlap') + ': „' + a.el.name + '" × „' + b.el.name + '"' });
      }
    }
  }

  // 2) Łączenia poza płytą
  const conns = store.state.elements.filter((e) => e.type === 'confirmat' || e.type === 'eccentric');
  conns.forEach((c) => {
    const cb = box(c.id);
    if (!cb) return;
    let inside = false;
    for (const s of boxes) { if (s.b.intersectsBox(cb)) { inside = true; break; } }
    if (!inside) issues.push({ kind: 'warning', text: t('drc.floating') + ': „' + c.name + '"' });
  });

  // 3) Małe szczeliny między płytami (prawie styk, ale nie dotyka)
  const gapMin = 0.1, gapMax = 3;
  const isMoving = (e) => e.type === 'drawer' || (e.type === 'door' && e.doorType === 'sliding');
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (isMoving(a.el) || isMoving(b.el)) continue; // szuflady/drzwi przesuwne mają luz roboczy
      const g = [
        Math.max(a.b.min.x, b.b.min.x) - Math.min(a.b.max.x, b.b.max.x),
        Math.max(a.b.min.y, b.b.min.y) - Math.min(a.b.max.y, b.b.max.y),
        Math.max(a.b.min.z, b.b.min.z) - Math.min(a.b.max.z, b.b.max.z)
      ];
      const overlapCount = g.filter((v) => v < -eps).length;
      const gapCount = g.filter((v) => v >= gapMin && v <= gapMax).length;
      if (overlapCount >= 2 && gapCount >= 1) {
        issues.push({ kind: 'warning', text: t('drc.gap') + ': „' + a.el.name + '" ↔ „' + b.el.name + '"' });
      }
    }
  }

  // 4) Drzwi otwierające się w stronę ściany (front skierowany do ściany, brak miejsca na otwarcie)
  if (store.room && store.room.width > 0 && store.room.depth > 0) {
    const hw = store.room.width / 2, hd = store.room.depth / 2;
    const margin = 80;
    store.state.elements.forEach((el) => {
      if (el.type !== 'door' || el.doorType === 'sliding') return;
      const e = new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ');
      const front = new THREE.Vector3(0, 0, 1).applyEuler(e);
      const px = el.transform.x || 0, pz = el.transform.z || 0;
      const clearance = (el.width || 600) + margin;
      let toWall = false;
      if (front.z > 0.5 && (hd - pz) < clearance) toWall = true;
      else if (front.z < -0.5 && (pz + hd) < clearance) toWall = true;
      else if (front.x > 0.5 && (hw - px) < clearance) toWall = true;
      else if (front.x < -0.5 && (px + hw) < clearance) toWall = true;
      if (toWall) issues.push({ kind: 'warning', text: t('drc.doorToWall') + ': „' + el.name + '"' });
    });
  }

  // 5) Pływające płyty (na wysokości, bez podparcia — spadłyby)
  boxes.forEach((x) => {
    const el = x.el;
    if (el.type !== 'panel') return;
    if (el.groupId) {
      const g = store.getGroup(el.groupId);
      if (g && g.assembly) return; // parametryczne zestawy są poprawne konstrukcyjnie
    }
    if (x.b.min.y <= eps + 1) return; // leży na podłodze
    let supported = false;
    for (const s of boxes) {
      if (s === x) continue;
      const topNear = Math.abs(s.b.max.y - x.b.min.y) <= 2;
      const ox = Math.min(x.b.max.x, s.b.max.x) - Math.max(x.b.min.x, s.b.min.x);
      const oz = Math.min(x.b.max.z, s.b.max.z) - Math.max(x.b.min.z, s.b.min.z);
      if (topNear && ox > eps && oz > eps) { supported = true; break; }
    }
    if (!supported) issues.push({ kind: 'warning', text: t('drc.unsupported') + ': „' + el.name + '"' });
  });

  // 6) Szerokie drzwi (długie ramię — ryzyko zwisania, zalecane 3 zawiasy)
  store.state.elements.forEach((el) => {
    if (el.type !== 'door' || el.doorType === 'sliding') return;
    if ((el.width || 0) > 650) issues.push({ kind: 'warning', text: t('drc.doorWide') + ': „' + el.name + '" (' + Math.round(el.width) + ' mm)' });
  });

  return issues;
}

export function drcHTML() {
  const issues = runDRC();
  if (!issues.length) return '<div class="drc-ok">✔ ' + t('drc.ok') + '</div>';
  return issues
    .map((i) => '<div class="drc-' + i.kind + '">' + (i.kind === 'error' ? '●' : '○') + ' ' + store.escapeHtml(i.text) + '</div>')
    .join('');
}
