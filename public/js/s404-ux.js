// S404: UX sprint 2 — AI mebel w menu AI/Dodaj, 3 karty startu, empty state z 3 akcjami, PDF z Warsztatu.
// Lekki modul DOM (bez three.js): spina nowe elementy z istniejacymi akcjami (aiFurniture.open, btn-templates, btn-bom).
import * as store from './store.js';
export function initS404UX(ctx) {
  if (typeof document === 'undefined' || !document.querySelectorAll) return false;
  const $ = (id) => document.getElementById(id);
  const on = (el, fn) => { if (el && el.addEventListener) el.addEventListener('click', fn); };
  const hideMenu = () => { const fm = $('file-menu'); if (fm) fm.classList.add('hidden'); };
  const openAi = () => {
    const tp = $('overlay-templates'); if (tp) tp.classList.add('hidden');
    if (ctx && ctx.aiFurniture && typeof ctx.aiFurniture.open === 'function') ctx.aiFurniture.open();
  };
  const clickMode = (m) => { const b = document.querySelector('.mode-btn[data-mode="' + m + '"]'); if (b) b.click(); };
  const dismissIntro = () => { const b = $('btn-intro-blank'); if (b) b.click(); };

  // 1) AI mebel: menu AI, Dodaj i empty state (dotychczas tylko Szablony -> Kreatory).
  document.querySelectorAll('[data-open-ai-furniture]').forEach((b) => on(b, (e) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    hideMenu();
    openAi();
  }));

  // 3) Start w 1 ekranie: 3 karty (Projektuj / Szablon / AI mebel).
  on($('btn-start-projektuj'), () => { dismissIntro(); clickMode('construction'); });
  on($('btn-start-szablon'), () => { dismissIntro(); clickMode('construction'); const t = $('btn-templates'); if (t) t.click(); });
  on($('btn-start-ai'), () => { dismissIntro(); clickMode('construction'); openAi(); });

  // 4) Empty state: 3 glowne akcje.
  on($('btn-empty-template'), () => { const b = $('btn-templates'); if (b) b.click(); });
  on($('btn-empty-ai'), (e) => { if (e && typeof e.preventDefault === 'function') e.preventDefault(); openAi(); });
  on($('btn-empty-example'), () => { const b = $('btn-intro-examples'); if (b) b.click(); else { const r = $('btn-room-presets'); if (r) r.click(); } });

  // S415: zamkniecie nakladki pustego stanu (X) — flaga w store, nie wraca do konca pustego projektu.
  on($('btn-empty-close'), (e) => { if (e && typeof e.preventDefault === 'function') e.preventDefault(); store.dismissEmptyHint(); const eh = $('empty-hint'); if (eh) eh.style.display = 'none'; });

  // 5) PDF wprost z Warsztatu: otwiera Liste czesci i wywoluje druk/PDF.
  const openWsPdf = () => {
    const ws = $('overlay-workshop'); if (ws) ws.classList.add('hidden');
    const b = $('btn-bom'); if (b) b.click();
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      setTimeout(() => { try { window.print(); } catch (e) {} }, 250);
    }
  };
  document.querySelectorAll('[data-ws-pdf]').forEach((b) => on(b, openWsPdf)); // S420: PDF takze w Liscie czesci
  return true;
}
