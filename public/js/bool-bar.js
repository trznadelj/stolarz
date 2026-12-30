// S573: pasek operacji logicznych (CSG) — Suma / Odejmij (A−B) / Przecięcie.
// Widoczny, gdy zaznaczone są >= 2 bryły (kolejność A, B = kolejność w multiSelect: pierwszy = A).
// Wynik ten sam co komenda `bool union|diff|intersect` (csgOps.runBoolean).
import * as store from './store.js';
import { t } from './i18n.js';

export const BOOL_OPS = ['union', 'diff', 'intersect'];

// Idy brył w kolejności zaznaczenia (multiSelect), tylko istniejące i bez duplikatów.
export function boolSelection(s) {
  const src = s || store;
  const ms = Array.isArray(src.multiSelect) ? src.multiSelect : [];
  const els = (src.state && Array.isArray(src.state.elements)) ? src.state.elements : [];
  const have = new Set(els.map((e) => e && e.id).filter(Boolean));
  const out = [];
  for (const id of ms) { if (id && have.has(id) && out.indexOf(id) < 0) out.push(id); }
  return out;
}

export function boolBarVisible(s) {
  const src = s || store;
  const mode = src.workMode;
  if (mode !== 'construction' && mode !== 'furniture') return false;
  if (src.pickedGroup) return false; // zaznaczony caly mebel (grupa) to nie multi-select bryl do CSG
  return boolSelection(src).length >= 2;
}

// S573: dodanie elementu do zaznaczenia bez Ctrl (długie przytrzymanie / PPM) z zachowaniem kolejności A, B.
export function addToBoolSelection(cur, selectedId, elId) {
  const out = Array.isArray(cur) ? cur.slice() : [];
  if (selectedId && selectedId !== elId && out.length === 0 && out.indexOf(selectedId) < 0) out.unshift(selectedId);
  if (elId && out.indexOf(elId) < 0) out.push(elId);
  return out;
}

function elName(src, id) {
  let el = null;
  try { el = src && typeof src.getEl === 'function' ? src.getEl(id) : ((src && src.state && src.state.elements) || []).find((e) => e && e.id === id); } catch (e) {}
  return (el && (el.name || el.type)) || id || '';
}

// Podpowiedź kolejności: A = pierwszy zaznaczony, B = drugi (A−B = A bez B).
export function boolBarOrderText(s) {
  const src = s || store;
  const ids = boolSelection(src);
  const key = ids.length > 2 ? 'bool.ui.orderMore' : 'bool.ui.order';
  return t(key).replace('{a}', elName(src, ids[0])).replace('{b}', elName(src, ids[1])).replace('{n}', String(ids.length));
}

export function updateBoolBar(doc, s) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d || typeof d.getElementById !== 'function') return false;
  const bar = d.getElementById('bool-bar');
  if (!bar) return false;
  const src = s || store;
  const overlay = typeof d.querySelector === 'function' ? d.querySelector('.overlay:not(.hidden)') : null;
  const show = boolBarVisible(src) && !overlay;
  bar.classList.toggle('hidden', !show);
  if (show) {
    const hint = d.getElementById('bool-bar-hint');
    if (hint) hint.textContent = boolBarOrderText(src);
  }
  return show;
}
