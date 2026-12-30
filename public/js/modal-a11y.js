// S490: A11Y — minimalny, bezpieczny pakiet.
// (1) aria-live/role dla toastu i błędów (uzupełniane też w index.html),
// (2) focus-trap + Escape w GŁÓWNYCH modalach (lista A11Y_MODALS; reszta okien bez zmian — A11Y_MODALS_SKIPPED),
// (3) etykiety aria-label dla przycisków ikonowych: .close → „Zamknij”, pozostałe z title → aria-label.
export const A11Y_MODALS = Object.freeze([
  'overlay-templates', 'overlay-rooms', 'overlay-workshop', 'overlay-bom', 'overlay-quick-cabinet',
  'overlay-ai-furniture', 'overlay-library', 'overlay-decorations', 'overlay-help', 'overlay-room-new',
  'overlay-projects', 'overlay-intro'
]);
// Okna świadomie pominięte w S490 (własne Esc/zamykanie, duże kreatory 2D albo rzadko używane dialogi):
export const A11Y_MODALS_SKIPPED = Object.freeze([
  'overlay-kitchen', 'overlay-wardrobe', 'overlay-cabinet', 'overlay-plan', 'overlay-photo-quote', 'overlay-ai-designer',
  'overlay-furniture-detail', 'overlay-shop', 'overlay-market', 'overlay-order', 'overlay-quote', 'overlay-production',
  'overlay-measure', 'overlay-version', 'overlay-prices', 'overlay-drc', 'overlay-render', 'overlay-auth', 'overlay-lang',
  'overlay-profile', 'overlay-draft-history', 'overlay-add-panel', 'overlay-elevations', 'overlay-material-picker',
  'overlay-wizard', 'overlay-connect'
]);
export const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function isModalOpen(el) {
  return !!(el && el.classList && typeof el.classList.contains === 'function' && !el.classList.contains('hidden'));
}

// Lista fokusowalnych elementów w modalu (pomija ukryte przez display:none — getClientRects().length === 0).
export function modalFocusables(modal) {
  if (!modal || typeof modal.querySelectorAll !== 'function') return [];
  let nodes = [];
  try { nodes = Array.prototype.slice.call(modal.querySelectorAll(FOCUSABLE_SELECTOR)); } catch (e) { nodes = []; }
  return nodes.filter((n) => {
    try {
      if (n.disabled) return false;
      if (typeof n.getClientRects === 'function') {
        const rects = n.getClientRects();
        if (rects && rects.length === 0) return false;
      }
    } catch (e) {}
    return true;
  });
}

// Indeks następnego/poprzedniego fokusu przy Tab / Shift+Tab (zawijanie w kółko).
export function trapTabIndex(activeIndex, count, shift) {
  if (count <= 0) return -1;
  if (activeIndex < 0) return shift ? count - 1 : 0;
  return shift ? (activeIndex - 1 + count) % count : (activeIndex + 1) % count;
}

// Najwyżej w DOM otwarty modal z listy (zwykle ostatni w kolejności nakładania).
export function topOpenModal(doc, ids) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d || typeof d.getElementById !== 'function') return null;
  let top = null;
  for (const id of ids || []) {
    const el = d.getElementById(id);
    if (isModalOpen(el)) top = el;
  }
  return top;
}

// Przycisk zamknięcia w modalu (do obsługi Escape).
export function closeButtonIn(modal) {
  if (!modal || typeof modal.querySelector !== 'function') return null;
  for (const sel of ['.dialog-head .close', '.dialog .close', 'button.close', '[data-close]', '[data-a11y-close]']) {
    let b = null;
    try { b = modal.querySelector(sel); } catch (e) { b = null; }
    if (b) return b;
  }
  return null;
}

// Montuje pakiet A11Y. Zwraca kontroler (do testów): { onKeyDown, labelIcons, syncFocus, topModal }.
export function authModalA11y(opts = {}) {
  const doc = opts.doc || (typeof document !== 'undefined' ? document : null);
  const win = opts.win || (typeof window !== 'undefined' ? window : null);
  if (!doc || typeof doc.addEventListener !== 'function' || typeof doc.getElementById !== 'function') return null;
  if (doc.__a11yBound) return doc.__a11yBound;
  const ids = opts.modals || A11Y_MODALS;
  const t = typeof opts.t === 'function' ? opts.t : (k) => k;
  let lastFocus = null, focusedFor = null;

  const getAttr = (el, name) => (el && typeof el.getAttribute === 'function' ? el.getAttribute(name) : null);
  const setAttr = (el, name, v) => { if (el && typeof el.setAttribute === 'function') el.setAttribute(name, v); };

  // (3) etykiety aria-label dla przycisków ikonowych.
  const labelIcons = () => {
    let n = 0;
    try {
      const buttons = typeof doc.querySelectorAll === 'function' ? doc.querySelectorAll('button') : [];
      Array.prototype.forEach.call(buttons, (b) => {
        if (getAttr(b, 'aria-label')) return;
        const cls = String(b.className || '');
        const title = getAttr(b, 'title') || b.title || '';
        if (/\bclose\b/.test(cls) || /close|collapse/.test(String(b.id || ''))) {
          setAttr(b, 'aria-label', t('a11y.close'));
          n++;
        } else if (title) {
          setAttr(b, 'aria-label', String(title));
          n++;
        }
      });
    } catch (e) {}
    return n;
  };

  const topModal = () => topOpenModal(doc, ids);

  // Fokus: przy otwarciu modalu przenieś do środka (jeśli fokus nie jest w modalu), przy zamknięciu przywróć.
  const syncFocus = () => {
    const modal = topModal();
    if (modal) {
      const active = doc.activeElement;
      const inside = !!(active && typeof modal.contains === 'function' && modal.contains(active));
      if (!inside) {
        if (focusedFor !== modal) { lastFocus = active && active !== doc.body ? active : null; focusedFor = modal; }
        const list = modalFocusables(modal);
        const target = list[0] || modal.querySelector('.dialog, [role="dialog"]') || modal;
        try { if (target && typeof target.focus === 'function') target.focus(); } catch (e) {}
      }
    } else if (focusedFor) {
      focusedFor = null;
      try { if (lastFocus && typeof lastFocus.focus === 'function' && (!doc.body || doc.body.contains(lastFocus))) lastFocus.focus(); } catch (e) {}
      lastFocus = null;
    }
  };

  const onKeyDown = (ev) => {
    if (!ev || !ev.key) return;
    const modal = topModal();
    if (!modal) return;
    if (ev.key === 'Escape') {
      if (ev.defaultPrevented) return;
      const btn = closeButtonIn(modal);
      if (btn && typeof btn.click === 'function') { if (ev.preventDefault) ev.preventDefault(); if (ev.stopPropagation) ev.stopPropagation(); btn.click(); }
      return;
    }
    if (ev.key === 'Tab') {
      const list = modalFocusables(modal);
      if (!list.length) return;
      const active = doc.activeElement;
      const idx = list.indexOf(active);
      const inModal = !!(active && typeof modal.contains === 'function' && modal.contains(active));
      if (!inModal || idx < 0) {
        if (ev.preventDefault) ev.preventDefault();
        const target = list[trapTabIndex(-1, list.length, !!ev.shiftKey)];
        try { if (target && typeof target.focus === 'function') target.focus(); } catch (e) {}
        return;
      }
      if (!ev.shiftKey && idx === list.length - 1) {
        if (ev.preventDefault) ev.preventDefault();
        try { list[0].focus(); } catch (e) {}
      } else if (ev.shiftKey && idx === 0) {
        if (ev.preventDefault) ev.preventDefault();
        try { list[list.length - 1].focus(); } catch (e) {}
      }
    }
  };

  doc.addEventListener('keydown', onKeyDown, true);
  // Obserwuj otwieranie/zamykanie modali, żeby przenosić i przywracać fokus.
  if (typeof MutationObserver === 'function') {
    try {
      const mo = new MutationObserver(() => { try { syncFocus(); } catch (e) {} });
      ids.forEach((id) => { const el = doc.getElementById(id); if (el && el.classList) { try { mo.observe(el, { attributes: true, attributeFilter: ['class'] }); } catch (e) {} } });
    } catch (e) {}
  }
  labelIcons();
  const ctrl = { onKeyDown, labelIcons, syncFocus, topModal, ids: ids.slice() };
  try { doc.__a11yBound = ctrl; } catch (e) {}
  return ctrl;
}
