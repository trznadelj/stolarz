// S740: lewy panel w Prezentacji i Pokoju — domyślnie zwinięty przy wejściu w tryb; wybór użytkownika zapamiętany per tryb (desktop).
// Telefon: panel to szuflada — domyślnie zamknięta przy wejściu w tryb; otwiera ją widoczny przycisk #btn-panel-left / Więcej.
import { t } from './i18n.js';

export const LEFT_PANEL_MODES = ['presentation', 'furniture'];
export function leftPanelPrefKey(mode) { return 'stolarz_left_open_' + mode; }
export function isLeftPanelMode(mode) { return mode === 'presentation' || mode === 'furniture'; }
export function readLeftPanelPref(mode, storage) {
  try { return storage && storage.getItem(leftPanelPrefKey(mode)) === '1'; } catch (e) { return false; }
}
export function writeLeftPanelPref(mode, open, storage) {
  try { if (storage) storage.setItem(leftPanelPrefKey(mode), open ? '1' : '0'); } catch (e) {}
}

export function applyLeftPanelMode(mode, opts) {
  const o = opts || {};
  const d = o.doc || (typeof document !== 'undefined' ? document : null);
  const w = o.win || (typeof window !== 'undefined' ? window : null);
  if (!d || !d.body) return null;
  const body = d.body;
  const storage = o.storage || (w && w.localStorage) || null;
  const left = d.getElementById ? d.getElementById('left') : null;
  const bd = d.getElementById ? d.getElementById('panel-backdrop') : null;
  if (!isLeftPanelMode(mode)) {
    // Inne tryby: przywróć globalne hide-left (nie dziedziczą stanu panelu z Prezentacji/Pokoju).
    let g = false;
    try { g = !!(storage && storage.getItem('stolarz_hide_left') === '1'); } catch (e) {}
    body.classList.toggle('hide-left', g);
    return { mode, relevant: false, collapsed: g };
  }
  const isMobile = o.isMobile != null ? !!o.isMobile : !!(w && w.matchMedia && w.matchMedia('(max-width: 820px)').matches);
  if (isMobile) {
    // telefon: szuflada domyślnie zamknięta
    if (left) left.classList.remove('open');
    if (bd) bd.classList.add('hidden');
    body.classList.remove('panel-open');
    body.classList.remove('hide-left');
  } else {
    const open = readLeftPanelPref(mode, storage);
    body.classList.toggle('hide-left', !open); // domyślnie zwinięty (brak wyboru -> hide-left)
    if (left) left.classList.remove('open');
    if (bd) bd.classList.add('hidden');
    body.classList.remove('panel-open');
  }
  if (o.labelButton !== false) {
    const btn = d.getElementById ? d.getElementById('btn-panel-left') : null;
    if (btn) {
      const lbl = t(mode === 'presentation' ? 'more.presLight' : 'more.elements');
      btn.title = lbl;
      if (btn.setAttribute) btn.setAttribute('aria-label', lbl);
    }
  }
  return { mode, relevant: true, collapsed: isMobile ? true : !readLeftPanelPref(mode, storage), mobile: isMobile };
}
