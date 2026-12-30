import * as store from './store.js';
import * as scene from './scene.js';
import * as THREE from 'three';
import { t } from './i18n.js';
import { nextConnectorType } from './connector-actions.js';
import { kitchenRunIdOf, groupOfElement } from './selection-hierarchy.js'; // S693: poziom zaznaczenia w pasku
const $ = store.$;

// S283: pasek kontekstowy zaznaczenia przeniesiony 1:1 z public/app.js.

// S509: możliwość zamknięcia paska (X / Esc). Po zamknięciu pasek nie wraca dla TEGO zaznaczenia —
// wraca dopiero przy zmianie zaznaczenia (inny element / inna grupa).
let dismissedKey = null;
export function selToolbarKey(sel) {
  const s = sel || store;
  const id = (s && s.selectedId) || '';
  const multi = s && Array.isArray(s.multiSelect) ? s.multiSelect.join(',') : '';
  const sc = (s && s.selectionScope && s.selectionScope !== 'element') ? ('|' + s.selectionScope) : ''; // S693: kuchnia vs grupa
  return id + '|' + multi + '|' + (s && s.pickedGroup ? 'g' : 'e') + sc;
}
export function selToolbarAllowed(dismissedFor, key) { return !dismissedFor || dismissedFor !== key; }
export function dismissSelToolbar() {
  dismissedKey = selToolbarKey(store);
  const bar = $('sel-toolbar'); if (bar) bar.classList.add('hidden');
  return dismissedKey;
}
export function restoreSelToolbarDismiss() { dismissedKey = null; }
export function selToolbarDismissedKey() { return dismissedKey; }

// Esc zamyka pasek zaznaczenia (gdy nie ma otwartego okna/menu i fokus nie jest w polu tekstowym).
export function bindSelToolbarKeys(doc, onDismiss) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d || typeof d.addEventListener !== 'function' || d.__selbarKeysBound) return false;
  d.__selbarKeysBound = true;
  const cb = typeof onDismiss === 'function' ? onDismiss : dismissSelToolbar;
  d.addEventListener('keydown', (ev) => {
    if (!ev || ev.key !== 'Escape' || ev.defaultPrevented) return;
    const bar = typeof d.getElementById === 'function' ? d.getElementById('sel-toolbar') : null;
    if (!bar || !bar.classList || bar.classList.contains('hidden')) return;
    const ae = d.activeElement;
    const tag = String((ae && ae.tagName) || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (ae && ae.isContentEditable)) return;
    if (typeof d.querySelector === 'function' && d.querySelector('.overlay:not(.hidden), .file-menu:not(.hidden), #add-hub:not(.hidden), #mobile-more:not(.hidden), #ctx-menu:not(.hidden), #num-sheet:not(.hidden)')) return;
    try { cb(ev); } catch (e) {}
  });
  return true;
}

// S693: opis poziomu zaznaczenia — Kuchnia / Szafka: nazwa / Mebel: nazwa / Element: nazwa.
export function selectionLevelText(el) {
  if (!el) return '';
  const groups = (store.state && store.state.groups) || [];
  if (store.selectionScope === 'kitchen' && kitchenRunIdOf(el, groups)) return t('sel.level.kitchen');
  if (store.pickedGroup && el.groupId) {
    const g = groupOfElement(el, groups) || {};
    const nm = g.name || t('p.scope.group');
    return (g.kitchenRunId ? t('sel.level.cabinet') : t('sel.level.group')).replace('{name}', nm);
  }
  return t('sel.level.element').replace('{name}', el.name || '');
}
export function updateSelToolbar() {
  const bar = $('sel-toolbar');
  if (!bar) return;
  const el = store.selectedId ? store.getEl(store.selectedId) : null;
  const ok = !!el && (store.workMode === 'construction' || store.workMode === 'furniture') && scene.camera && scene.elementGroups;
  if (!ok || document.querySelector('.overlay:not(.hidden)')) { bar.classList.add('hidden'); return; }
  // S509: po zamknięciu paska (X/Esc) nie pokazuj go ponownie dla tego samego zaznaczenia; zmiana zaznaczenia przywraca pasek.
  const selKey = selToolbarKey(store);
  if (!selToolbarAllowed(dismissedKey, selKey)) { bar.classList.add('hidden'); return; }
  if (dismissedKey && dismissedKey !== selKey) dismissedKey = null;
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
  // S337: szczegóły dostępne także dla pojedynczego elementu (bez groupId); łącznik nie ma bryły do podglądu.
  const dbtn = $('btn-furniture-detail');
  const isConn = el.type === 'confirmat' || el.type === 'eccentric' || el.type === 'through';
  if (dbtn) dbtn.classList.toggle('hidden', isConn);
  // S451: po zaznaczeniu łącznika — krok po kroku zmiana typu jednym kliknięciem.
  const cbtn = $('btn-conn-toggle');
  if (cbtn) {
    cbtn.classList.toggle('hidden', !isConn);
    if (isConn) {
      const target = nextConnectorType(el.type);
      const lbl = t(target === 'confirmat' ? 'c.switchToConfirmat' : 'c.switchToEccentric');
      cbtn.title = lbl;
      cbtn.setAttribute('aria-label', lbl);
      cbtn.dataset.connTarget = target;
      cbtn.textContent = target === 'confirmat' ? 'K' : 'M';
    } else { delete cbtn.dataset.connTarget; }
  }
  const lvl = $('sel-level');
  if (lvl) { const lt = selectionLevelText(el); lvl.textContent = lt; lvl.title = lt; lvl.dataset.level = store.selectionScope || 'element'; lvl.classList.remove('hidden'); } // S693: poziom w pasku zaznaczenia
  bar.classList.remove('hidden');
  // na wąskim ekranie pasek nie może wyjechać poza krawędzie
  const hw = (bar.offsetWidth || 0) / 2 + 6;
  if (hw > 0 && r.width > hw * 2) x = Math.min(Math.max(x, r.left + hw), r.right - hw);
  const minY = r.top + (bar.offsetHeight || 0) + 8;
  if (y < minY) y = minY;
  bar.style.left = Math.round(x) + 'px';
  bar.style.top = Math.round(Math.max(r.top + 28, y)) + 'px';
}

// S509: globalny Esc zamyka pasek zaznaczenia (bezpiecznie — tylko gdy nie ma otwartego okna/menu).
if (typeof document !== 'undefined' && typeof window !== 'undefined') { try { bindSelToolbarKeys(document); } catch (e) {} }
