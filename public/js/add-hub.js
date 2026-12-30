import { visibleSections } from './mode-panels.js'; // S677: kafle panelu tylko dla sekcji dostępnych w trybie
// S478: jeden hub „+ Dodaj” (FAB) — Szablon · Kreator · AI mebel · Przykłady · Import · Pusty pokój.
// Zbiera w jednym miejscu wejścia, które wcześniej były rozrzucone po FAB/panelu Dodaj, arkuszu „Więcej” i menu ☰.
// Kafle klikają istniejące przyciski (te same id i handlery) — bez duplikowania logiki.
export const ADD_HUB_TARGETS = Object.freeze([
  { id: 'ah-template', target: 'btn-templates', key: 'ah.template', subKey: 'ah.templateSub' },
  { id: 'ah-ai', target: 'btn-ai-furniture', key: 'ah.ai', subKey: 'ah.aiSub' },
  { id: 'ah-import', target: 'file-import', key: 'ah.import', subKey: 'ah.importSub' },
  // S559: wejscie do kreatora kuchni 2D na telefonie (mobile #sec-templates idzie do ukrytych legacy-triggers S538)
  { id: 'ah-closet', target: 'btn-closet', key: 'tpl.closet', subKey: 'ah.closetSub' },
  // S666: kreatory wnętrz szafy (przywrócone z legacy-triggers S652)
  { id: 'ah-wardrobe-wizard', target: 'btn-wardrobe-wizard', key: 'tpl.creatorWizard', subKey: 'tpl.creatorWizardDesc' },
  { id: 'ah-wardrobe-2d', target: 'btn-wardrobe-2d', key: 'tpl.creatorWardrobe', subKey: 'wiz.open2dDesc' },
  { id: 'ah-kitchen', target: 'btn-kitchen', key: 'ah.kitchen', subKey: 'ah.kitchenSub' },
  { id: 'ah-kitchen-resume', target: 'btn-kitchen-resume', key: 'ah.kitchenResume', subKey: 'ah.kitchenResumeSub' }
]);

export function initAddHub(ctx) {
  const doc = (typeof document !== 'undefined' ? document : null);
  const $ = (id) => (ctx && typeof ctx.$ === 'function' ? ctx.$(id) : (doc ? doc.getElementById(id) : null));
  const hub = $('add-hub');
  if (!hub || typeof hub.addEventListener !== 'function') return { open() {}, close() {}, toggle() {}, visible: () => false };
  const body = (ctx && ctx.doc && ctx.doc.body) || (doc && doc.body) || (hub.ownerDocument && hub.ownerDocument.body) || null;
  const isOpen = () => !hub.classList.contains('hidden');
  const setBody = (on) => { if (body && body.classList) body.classList.toggle('add-hub-open', !!on); };
  const close = () => {
    if (!isOpen()) return;
    hub.classList.add('hidden');
    hub.setAttribute('aria-hidden', 'true');
    setBody(false);
  };
  const open = () => {
    hub.classList.remove('hidden');
    hub.setAttribute('aria-hidden', 'false');
    setBody(true);
  };
  const toggle = () => { if (isOpen()) close(); else open(); };
  hub.addEventListener('click', (e) => {
    const tgt = e && e.target;
    if (!tgt || typeof tgt.closest !== 'function') return;
    if (tgt.closest('#add-hub-close')) { close(); return; } // S741: tylko X / Esc / ponowne kliknięcie FAB zamykają hub
    if (tgt.closest('#add-hub-backdrop')) return; // S741: klik poza hubem nie zamyka menu (można pracować dalej)
    const panelTile = tgt.closest('[data-ah-panel]');
    if (panelTile) {
      // S667: kafel huba otwiera lewy panel (szufladę na desktopie Pokój/Prezentacja, panel statyczny w Meblu/Rzucie) i przewija do sekcji
      close();
      const bodyMode = body && body.dataset ? body.dataset.mode : '';
      // S677: kafel panelu przewija tylko do sekcji dostępnych w bieżącym trybie (Mebel: bez Pomieszczenia/Światła; Rzut: tylko Pomieszczenie/Ujęcia; Prezentacja: tylko Światło/Ujęcia)
      const allowSec = visibleSections(bodyMode || 'furniture');
      const ids = String(panelTile.getAttribute('data-ah-panel') || '').split(',').map((x) => x.trim()).filter((id) => id && allowSec.includes(id));
      if (!ids.length) return;
      const left = $('left');
      if (left) {
        const deskStatic = (bodyMode === 'construction' || bodyMode === 'plan') && (typeof window === 'undefined' || !window.matchMedia || window.matchMedia('(min-width: 821px)').matches);
        if (!deskStatic && left.classList && !left.classList.contains('open')) {
          ['left', 'right'].forEach((p) => { const e = $(p); if (e && e.classList) e.classList.remove('open'); });
          left.classList.add('open');
          const bd = $('panel-backdrop'); if (bd && bd.classList) bd.classList.remove('hidden');
          if (body && body.classList) body.classList.add('panel-open');
        }
        ids.forEach((id) => { const el = $(id); if (el && el.tagName === 'DETAILS' && el.open !== undefined) el.open = true; });
        const first = $(ids[0]); if (first && typeof first.scrollIntoView === 'function') { try { first.scrollIntoView({ block: 'start' }); } catch (err) {} }
      }
      return;
    }
    const tile = tgt.closest('[data-ah-target]');
    if (!tile) return;
    const targetId = tile.getAttribute('data-ah-target');
    const target = targetId ? $(targetId) : null;
    // S741: hub zostaje otwarty po użyciu kafla akcji (można dodać kilka rzeczy pod rząd) — zamyka się tylko jawnie (X / Esc / klik poza / FAB).
    if (target && typeof target.click === 'function') target.click();
  });
  const onKey = (ev) => { if (ev && ev.key === 'Escape' && isOpen()) close(); };
  if (doc && typeof doc.addEventListener === 'function') doc.addEventListener('keydown', onKey);
  hub.addEventListener('keydown', onKey);
  if (!isOpen()) hub.setAttribute('aria-hidden', 'true');
  return { open, close, toggle, visible: isOpen };
}
