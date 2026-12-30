import * as store from './store.js';
import * as scene from './scene.js';
import * as THREE from 'three';
import { contactPairs } from './snap-magnet.js';
import { t as i18nText } from './i18n.js';

// S339: po puszczeniu przeciaganej plyty wykrywa styk z innymi plytami i dodaje lacznik (jak "Polacz").
export function autoConnectAfterDrop(movedIds, opts) {
  const o = opts || {};
  if (!movedIds || !movedIds.length || !store.state || !store.state.elements) return { pairs: 0, created: 0 };
  const boxOf = (id) => scene.elementWorldBox(id);
  const pairs = contactPairs(movedIds, store.state.elements, boxOf, {
    tol: o.tol == null ? 1 : o.tol,
    types: ['panel'],
    existing: store.state.elements
  });
  if (!pairs.length) return { pairs: 0, created: 0 };
  let created = 0;
  pairs.forEach((p) => {
    const c = store.newConnection('confirmat', p.pos);
    c.panelIds = [p.a, p.b];
    const dir = new THREE.Vector3(p.axis === 'x' ? 1 : 0, p.axis === 'y' ? 1 : 0, p.axis === 'z' ? 1 : 0)
      .multiplyScalar(p.dirSign || 1);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
    store.state.elements.push(c);
    created++;
  });
  if (created && !o.silent) {
    const toast = store.$('toast');
    if (toast) {
      toast.textContent = i18nText('snap.contactToast').replace('{n}', String(created));
      toast.classList.remove('hidden');
      clearTimeout(autoConnectAfterDrop._t);
      autoConnectAfterDrop._t = setTimeout(() => toast.classList.add('hidden'), 2400);
    }
  }
  return { pairs: pairs.length, created };
}
