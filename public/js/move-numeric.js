// S581: liczbowe przesuwanie zaznaczenia wzdluz osi strzalki (gizmo przesuwania).
// Telefon: tap w strzalke → num-sheet S473 (minus / pole / plus / Gotowe). Desktop: pole przy strzalkach (wpisz dystans + Enter).
import { createNumSheet, isNumSheetEnabled } from './num-sheet.js';
import { t as i18nT } from './i18n.js';

export const MOVE_DIST_MAX = 50000;
export const MOVE_DIST_STEP = 10;
export const MOVE_DIST_FIELD_ID = 'move-dist';

// "150" / "-150" / "+150" / "12,5" → liczba (mm, 1 miejsce po przecinku, ±50000); zły wpis → null.
export function parseMoveDistance(text) {
  const raw = String(text == null ? '' : text).trim().replace(',', '.').replace(/\s+/g, '');
  if (!/^[+-]?\d+(\.\d+)?$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  const clamped = Math.max(-MOVE_DIST_MAX, Math.min(MOVE_DIST_MAX, n));
  const r = Math.round(clamped * 10) / 10;
  return r === 0 ? 0 : r;
}

export function moveDistLabel(axis, t) {
  const tr = typeof t === 'function' ? t : i18nT;
  return tr('move.dist.title').replace('{axis}', String(axis || 'x').toUpperCase());
}

let hostEl = null, inputEl = null, panelEl = null, sheet = null, pending = null;

function ensureHost(doc) {
  if (hostEl && inputEl) return hostEl;
  hostEl = doc.getElementById('move-dist-host');
  if (!hostEl) { hostEl = doc.createElement('div'); hostEl.id = 'move-dist-host'; hostEl.style.display = 'none'; doc.body.appendChild(hostEl); }
  inputEl = doc.getElementById(MOVE_DIST_FIELD_ID);
  if (!inputEl) {
    inputEl = doc.createElement('input');
    inputEl.id = MOVE_DIST_FIELD_ID;
    inputEl.type = 'number';
    inputEl.setAttribute('inputmode', 'decimal');
    inputEl.setAttribute('step', String(MOVE_DIST_STEP));
    inputEl.setAttribute('min', String(-MOVE_DIST_MAX));
    inputEl.setAttribute('max', String(MOVE_DIST_MAX));
    hostEl.appendChild(inputEl);
  }
  inputEl.onchange = () => { try { commitMoveDistance(); } catch (e) {} };
  inputEl.onkeydown = (ev) => {
    if (!ev) return;
    if (ev.key === 'Enter') { ev.preventDefault(); if (ev.stopPropagation) ev.stopPropagation(); commitMoveDistance(); }
    else if (ev.key === 'Escape') { ev.preventDefault(); if (ev.stopPropagation) ev.stopPropagation(); pending = null; closeMoveDistanceUi(); }
  };
  return hostEl;
}

function ensurePanel(doc) {
  if (panelEl) return panelEl;
  panelEl = doc.createElement('div');
  panelEl.id = 'move-dist-panel';
  panelEl.className = 'move-dist-panel hidden';
  panelEl.setAttribute('role', 'dialog');
  panelEl.setAttribute('aria-modal', 'true');
  panelEl.setAttribute('aria-labelledby', 'move-dist-title');
  const title = doc.createElement('div'); title.id = 'move-dist-title'; title.className = 'md-title';
  const hint = doc.createElement('div'); hint.className = 'md-hint';
  const row = doc.createElement('div'); row.className = 'md-row';
  const ok = doc.createElement('button'); ok.type = 'button'; ok.id = 'move-dist-ok'; ok.className = 'md-ok primary';
  const cancel = doc.createElement('button'); cancel.type = 'button'; cancel.id = 'move-dist-cancel'; cancel.className = 'md-cancel';
  ok.onclick = () => { commitMoveDistance(); };
  cancel.onclick = () => { pending = null; closeMoveDistanceUi(); };
  row.appendChild(ok); row.appendChild(cancel);
  panelEl.appendChild(title); panelEl.appendChild(hint); panelEl.appendChild(row);
  panelEl._title = title; panelEl._hint = hint; panelEl._row = row; panelEl._ok = ok; panelEl._cancel = cancel;
  doc.body.appendChild(panelEl);
  return panelEl;
}

function closeMoveDistanceUi() {
  try { if (panelEl && panelEl.classList) panelEl.classList.add('hidden'); } catch (e) {}
  try { if (sheet && sheet.isOpen && sheet.isOpen()) sheet.close(); } catch (e) {}
  try { if (hostEl && inputEl && inputEl.parentNode !== hostEl) hostEl.appendChild(inputEl); } catch (e) {}
}

function commitMoveDistance() {
  const p = pending;
  if (!p || !inputEl) return false;
  const val = parseMoveDistance(inputEl.value);
  if (val == null) return false; // zły wpis — pole zostaje otwarte do poprawy
  pending = null;
  closeMoveDistanceUi();
  if (val !== 0 && typeof p.onApply === 'function') { try { p.onApply(val); } catch (e) {} }
  return true;
}

// Otwiera liczbowe wpisanie dystansu: telefon → num-sheet (S473), desktop → panel z polem (auto-focus, Enter/Gotowe).
export function openMoveDistanceInput(opts) {
  const o = opts || {};
  const doc = o.doc || (typeof document !== 'undefined' ? document : null);
  const win = o.win || (typeof window !== 'undefined' ? window : null);
  if (!doc || !doc.body || typeof doc.createElement !== 'function') return false;
  ensureHost(doc);
  const axis = o.axis === 'y' || o.axis === 'z' ? o.axis : 'x';
  const tr = typeof o.t === 'function' ? o.t : i18nT;
  const label = moveDistLabel(axis, tr);
  inputEl.setAttribute('aria-label', label);
  inputEl.setAttribute('min', String(-MOVE_DIST_MAX));
  inputEl.setAttribute('max', String(MOVE_DIST_MAX));
  inputEl.setAttribute('step', String(MOVE_DIST_STEP));
  pending = { onApply: o.onApply, axis };
  const mobile = isNumSheetEnabled(win);
  if (mobile) {
    inputEl.value = o.value != null ? String(o.value) : '';
    if (hostEl && hostEl.appendChild) hostEl.appendChild(inputEl);
    try { if (!sheet) sheet = createNumSheet({ doc, win, t: tr }); } catch (e) { sheet = null; }
    if (sheet && sheet.open(inputEl)) return true;
    // brak num-sheet (np. błąd) → panel desktopowy jako fallback
  }
  const panel = ensurePanel(doc);
  if (panel._title) panel._title.textContent = label;
  if (panel._hint) panel._hint.textContent = tr('move.dist.hint');
  if (panel._ok) panel._ok.textContent = tr('move.dist.ok');
  if (panel._cancel) panel._cancel.textContent = tr('move.dist.cancel');
  if (panel._row) { panel._row.appendChild(inputEl); panel._row.appendChild(panel._ok); panel._row.appendChild(panel._cancel); }
  inputEl.value = o.value != null ? String(o.value) : '';
  panel.classList.remove('hidden');
  try { inputEl.focus(); if (inputEl.select) inputEl.select(); } catch (e) {}
  return true;
}

export function closeMoveDistanceInput() { pending = null; closeMoveDistanceUi(); }
export function isMoveDistanceOpen() { return !!pending; }
