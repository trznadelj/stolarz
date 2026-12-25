import * as store from './store.js';
import * as scene from './scene.js';
import * as THREE from 'three';
const $ = store.$;

// S283: pasek kontekstowy zaznaczenia przeniesiony 1:1 z public/app.js.

export function updateSelToolbar() {
  const bar = $('sel-toolbar');
  if (!bar) return;
  const el = store.selectedId ? store.getEl(store.selectedId) : null;
  const ok = !!el && (store.workMode === 'construction' || store.workMode === 'furniture') && scene.camera && scene.elementGroups;
  if (!ok || document.querySelector('.overlay:not(.hidden)')) { bar.classList.add('hidden'); return; }
  const g = scene.elementGroups.get(el.id);
  if (!g) { bar.classList.add('hidden'); return; }
  const b = new THREE.Box3().setFromObject(g);
  if (b.isEmpty()) { bar.classList.add('hidden'); return; }
  const c = b.getCenter(new THREE.Vector3()); c.y = b.max.y + 30;
  const v = c.clone().project(scene.camera);
  if (v.z > 1 || v.z < -1) { bar.classList.add('hidden'); return; }
  const wrap = $('viewport-wrap');
  if (!wrap) return;
  const r = wrap.getBoundingClientRect();
  let x = r.left + (v.x * 0.5 + 0.5) * r.width;
  let y = r.top + (-v.y * 0.5 + 0.5) * r.height;
  if (x < r.left || x > r.right || y < r.top || y > r.bottom) { bar.classList.add('hidden'); return; }
  const dbtn = $('btn-furniture-detail');
  if (dbtn) dbtn.classList.toggle('hidden', !el.groupId);
  bar.classList.remove('hidden');
  // na wąskim ekranie pasek nie może wyjechać poza krawędzie
  const hw = (bar.offsetWidth || 0) / 2 + 6;
  if (hw > 0 && r.width > hw * 2) x = Math.min(Math.max(x, r.left + hw), r.right - hw);
  const minY = r.top + (bar.offsetHeight || 0) + 8;
  if (y < minY) y = minY;
  bar.style.left = Math.round(x) + 'px';
  bar.style.top = Math.round(Math.max(r.top + 28, y)) + 'px';
}
