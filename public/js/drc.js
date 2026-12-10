import * as THREE from 'three';
import * as store from './store.js';
import { elementGroups } from './scene.js';
import { t } from './i18n.js';

function box(id) {
  const g = elementGroups.get(id);
  if (!g) return null;
  return new THREE.Box3().setFromObject(g);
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
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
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

  return issues;
}

export function drcHTML() {
  const issues = runDRC();
  if (!issues.length) return '<div class="drc-ok">✔ ' + t('drc.ok') + '</div>';
  return issues
    .map((i) => '<div class="drc-' + i.kind + '">' + (i.kind === 'error' ? '●' : '○') + ' ' + store.escapeHtml(i.text) + '</div>')
    .join('');
}
