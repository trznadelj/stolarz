import * as store from './store.js';
import * as i18n from './i18n.js';
const $ = store.$;

// S283: autoszkic i historia szkicow przeniesione 1:1 z public/app.js.
export function createDraft(ctx) {
  const afterStateChange = ctx.afterStateChange;
  const closeFileMenu = ctx.closeFileMenu;
  let draftTimer = null;
  function refreshDraftButton() {
    try {
      const rb = $('btn-restore-draft');
      if (rb) rb.classList.toggle('hidden', !localStorage.getItem('stolarz_draft'));
      const hb = $('btn-draft-history');
      if (hb) { let hist = []; try { hist = JSON.parse(localStorage.getItem('stolarz_draft_hist') || '[]') || []; } catch (e) {} hb.classList.toggle('hidden', !(Array.isArray(hist) && hist.length)); }
    } catch (e) {}
  }
  function saveDraftSoon() {
    if (store.isReadOnly && store.isReadOnly()) return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      try {
        const s = store.state || {};
        const hasContent = !!((s.elements && s.elements.length) || (store.planWalls && store.planWalls.length) || (store.openings && store.openings.length));
        if (hasContent) {
          const data = JSON.stringify(store.serializeProject());
          localStorage.setItem('stolarz_draft', data);
          // Historia szkiców: do 5 wersji, nowa wersja najwyżej co 15 s (żeby nie zapychać localStorage)
          try {
            let hist = [];
            try { hist = JSON.parse(localStorage.getItem('stolarz_draft_hist') || '[]') || []; } catch (e3) { hist = []; }
            if (!Array.isArray(hist)) hist = [];
            const last = hist[hist.length - 1];
            if ((!last || last.data !== data) && (!last || (Date.now() - (last.t || 0)) > 15000)) {
              hist.push({ t: Date.now(), name: s.name || '', data });
              while (hist.length > 5) hist.shift();
              try { localStorage.setItem('stolarz_draft_hist', JSON.stringify(hist)); }
              catch (e4) { hist = hist.slice(-2); try { localStorage.setItem('stolarz_draft_hist', JSON.stringify(hist)); } catch (e5) {} }
            }
          } catch (e2) {}
        }
        // pusty projekt nie kasuje zapisanego szkicu — można go przywrócić z menu Plik
      } catch (e) {}
      refreshDraftButton();
    }, 500);
  }
  function renderDraftHistory() {
    const list = $('draft-history-list');
    if (!list) return;
    let hist = [];
    try { hist = JSON.parse(localStorage.getItem('stolarz_draft_hist') || '[]') || []; } catch (e) { hist = []; }
    if (!Array.isArray(hist) || !hist.length) { list.innerHTML = '<div class="hint">' + i18n.t('draftHist.empty') + '</div>'; return; }
    list.innerHTML = '';
    hist.slice().reverse().forEach((h) => {
      const row = document.createElement('div');
      row.className = 'draft-hist-row';
      const when = new Date(h.t || Date.now());
      const ds = when.toLocaleDateString('pl-PL') + ' ' + when.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
      let info = '';
      try { const d = JSON.parse(h.data); if (d && d.elements) info = ' · ' + d.elements.length + ' elem.'; } catch (e) {}
      const lab = document.createElement('span');
      lab.textContent = ds + info + (h.name ? ' — ' + h.name : '');
      const btn = document.createElement('button');
      btn.textContent = i18n.t('draftHist.restore');
      btn.onclick = () => {
        try {
          const d = JSON.parse(h.data);
          store.applyProjectData(d);
          store.setSelectedId(null);
          store.clearHistory();
          store.hooks.afterStateChange();
          if (store.hooks.afterProjectLoad) store.hooks.afterProjectLoad();
          $('overlay-draft-history').classList.add('hidden');
          closeFileMenu();
        } catch (e) { alert('Nie udało się przywrócić wersji: ' + e.message); }
      };
      row.appendChild(lab); row.appendChild(btn);
      list.appendChild(row);
    });
  }
  return { refreshDraftButton, saveDraftSoon, renderDraftHistory };
}
