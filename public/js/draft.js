import * as store from './store.js';
import * as i18n from './i18n.js';
import { refreshSaveStatus, initSaveStatus, DRAFT_AT_KEY } from './save-status.js';
import { addSnapshot, readSnapshots, removeSnapshot, snapshotStats, storageWarning, MAX_SNAPSHOTS } from './snapshot-store.js';
const $ = store.$;

// S452: bezpieczniki auto-przywracania szkicu na starcie i autozapisu w trybach podgladu/demo.
// S524: czy wolno zapisać szkic? Blokują: read-only, URL podglądu (?demo=/?share=/?render...) oraz otwarty przykład/demo z Przykładów.
export function draftWriteBlocked(o) {
  const x = o || {};
  return !!(x.readOnly || x.viewOnlyUrl || x.demoActive);
}
export function draftHasContent(d) {
  if (!d || typeof d !== 'object') return false;
  const els = Array.isArray(d.elements) ? d.elements.length : 0;
  const walls = Array.isArray(d.planWalls) ? d.planWalls.length : 0;
  const openings = Array.isArray(d.openings) ? d.openings.length : 0;
  const kr = d.kitchenRun && Array.isArray(d.kitchenRun.items) ? d.kitchenRun.items.length : 0;
  return !!(els || walls || openings || kr);
}
function urlParams(search) { try { return new URLSearchParams(String(search || '')); } catch (e) { return null; } }
// Tryby podgladu (demo/share/ikony/render/read-only) — nie ruszamy szkicu uzytkownika.
export function draftViewOnlyUrl(search) {
  const p = urlParams(search);
  if (!p) return false;
  return ['demo', 'room-icon', 'icon', 'share', 'project', 'render'].some((k) => p.has(k));
}
// Auto-restore na starcie: tylko zwykly start (bez ?demo=, ?room-icon=, ?icon=, ?share=, read-only, ?render, ?new=1).
export function shouldAutoRestoreDraft(search) {
  const p = urlParams(search);
  if (!p) return false;
  if (p.has('new')) return false;
  return !draftViewOnlyUrl(search);
}

// S283: autoszkic i historia szkicow przeniesione 1:1 z public/app.js. S411: saveDraftNow + status zapisu.
export function createDraft(ctx) {
  const afterStateChange = ctx.afterStateChange;
  const closeFileMenu = ctx.closeFileMenu;
  let draftTimer = null;
  let suppressNextHistory = false; // S452: po auto-restore nie dopisujemy tej samej wersji do historii
  let demoCheck = null; // S524: funkcja sprawdzająca, czy otwarty jest przykład/demo (wtedy nie ruszamy szkicu użytkownika)

  function refreshDraftButton() {
    try {
      const rb = $('btn-restore-draft');
      if (rb) rb.classList.toggle('hidden', !localStorage.getItem('stolarz_draft'));
      const hb = $('btn-draft-history');
      if (hb) hb.classList.toggle('hidden', !readSnapshots(localStorage).length);
    } catch (e) {}
    try { refreshSaveStatus(); } catch (e) {}
  }

  function persistDraft() {
    try {
      if (draftWriteBlocked({ demoActive: !!(demoCheck && demoCheck()) })) return; // S524: przykład/demo nie nadpisuje szkicu użytkownika
      const s = store.state || {};
      const hasContent = !!((s.elements && s.elements.length) || (store.planWalls && store.planWalls.length) || (store.openings && store.openings.length) || (s.kitchenRun && s.kitchenRun.items && s.kitchenRun.items.length)); // S448: sam ciąg kuchni też jest zapisywany
      if (hasContent) {
        const data = JSON.stringify(store.serializeProject());
        const prev = localStorage.getItem('stolarz_draft');
        if (prev === data) { suppressNextHistory = false; refreshDraftButton(); try { refreshSaveStatus(); } catch (e) {} return; } // bez podwojnego zapisu
        localStorage.setItem('stolarz_draft', data);
        try { localStorage.setItem(DRAFT_AT_KEY, String(Date.now())); } catch (e0) {}
        // S630: snapshoty auto — nowa wersja najwyzej co 15 s, limit ${MAX_SNAPSHOTS} (pruning w snapshot-store) + dedupe/kompresja
        if (!suppressNextHistory) try {
          const hist = readSnapshots(localStorage);
          const last = hist[hist.length - 1];
          const now = Date.now();
          if ((!last || last.data !== data) && (!last || (now - (last.t || 0)) > 15000)) {
            addSnapshot(localStorage, { t: now, name: s.name || '', data, kind: 'auto' });
          }
        } catch (e2) {}
        suppressNextHistory = false;
      }
      // pusty projekt nie kasuje zapisanego szkicu - mozna go przywrocic z menu Plik
    } catch (e) {}
    refreshDraftButton();
    try { refreshSaveStatus(); } catch (e) {}
  }

  function saveDraftSoon() {
    if (store.isReadOnly && store.isReadOnly()) return;
    if (draftViewOnlyUrl(typeof location !== 'undefined' ? location.search : '')) return; // S452: demo/share/ikony/read-only nie nadpisuja szkicu
    if (demoCheck && demoCheck()) return; // S524: przykład z Przykładów (bez ?demo= w URL) też nie nadpisuje szkicu
    clearTimeout(draftTimer);
    draftTimer = setTimeout(persistDraft, 500);
  }

  function saveDraftNow() {
    clearTimeout(draftTimer);
    draftTimer = null;
    persistDraft();
  }

  function snapshotInfo(h) {
    const when = new Date(h.t || Date.now());
    const ds = when.toLocaleDateString('pl-PL') + ' ' + when.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
    let nEl = 0;
    try { const d = JSON.parse(h.data); if (d && Array.isArray(d.elements)) nEl = d.elements.length; } catch (e) {}
    return ds + (nEl ? ' \x07 ' + nEl + ' elem.' : '') + (h.name ? ' - ' + h.name : '');
  }

  function renderSnapshotControls(prefix) {
    const stats = snapshotStats(localStorage);
    const stEl = $(prefix + '-stats');
    if (stEl) stEl.textContent = i18n.t('draftHist.stats').replace('{count}', String(stats.count)).replace('{max}', String(stats.max)).replace('{kb}', String(stats.kb));
    const wEl = $(prefix + '-warn');
    if (wEl) {
      const w = storageWarning(localStorage);
      if (w.warn) {
        wEl.textContent = i18n.t(w.key).replace('{pct}', String(w.pct));
        wEl.className = 'snap-warn' + (w.critical ? ' critical' : '');
        if (wEl.classList && wEl.classList.remove) wEl.classList.remove('hidden');
      } else { wEl.textContent = ''; wEl.className = 'snap-warn hidden'; }
    }
  }

  function restoreSnapshot(h) {
    try {
      const d = JSON.parse(h.data);
      store.applyProjectData(d);
      store.setSelectedId(null);
      store.clearHistory();
      store.hooks.afterStateChange();
      if (store.hooks.afterProjectLoad) store.hooks.afterProjectLoad();
      const ov = $('overlay-draft-history'); if (ov) ov.classList.add('hidden');
      closeFileMenu();
    } catch (e) { alert('Nie udalo sie przywrocic wersji: ' + e.message); }
  }

  function renderSnapshotList(listEl, hist) {
    if (!listEl) return;
    listEl.innerHTML = '';
    if (!Array.isArray(hist) || !hist.length) {
      const empty = document.createElement('div'); empty.className = 'hint'; empty.textContent = i18n.t('draftHist.empty'); listEl.appendChild(empty); return;
    }
    hist.slice().reverse().forEach((h) => {
      const row = document.createElement('div');
      row.className = 'draft-hist-row ' + (h.kind === 'manual' ? 'manual' : 'auto');
      const lab = document.createElement('span');
      lab.className = 'draft-hist-lab';
      lab.textContent = (h.kind === 'manual' ? '\u2605 ' : '') + snapshotInfo(h);
      const kind = document.createElement('span');
      kind.className = 'draft-hist-kind' + (h.kind === 'manual' ? ' manual' : '');
      kind.textContent = i18n.t(h.kind === 'manual' ? 'draftHist.kindManual' : 'draftHist.kindAuto');
      const btns = document.createElement('span');
      btns.className = 'draft-hist-btns';
      const btn = document.createElement('button');
      btn.textContent = i18n.t('draftHist.restore');
      btn.onclick = () => restoreSnapshot(h);
      const del = document.createElement('button');
      del.className = 'danger draft-hist-del';
      del.textContent = i18n.t('draftHist.delete');
      del.onclick = () => { const r = removeSnapshot(localStorage, h.t, h.hash); refreshDraftButton(); renderDraftHistory(); return r; };
      btns.appendChild(btn); btns.appendChild(del);
      row.appendChild(lab); row.appendChild(kind); row.appendChild(btns);
      listEl.appendChild(row);
    });
  }

  // S630: lista + przywróć + usuń; widoczna w Historii szkiców i w panelu Wersja projektu.
  function renderDraftHistory() {
    const hist = readSnapshots(localStorage);
    renderSnapshotControls('draft-hist');
    renderSnapshotControls('ver-snap');
    renderSnapshotList($('draft-history-list'), hist);
    renderSnapshotList($('ver-snapshots'), hist);
  }

  // S630: ręczny snapshot (kind: manual) — zachowywany przy pruningowaniu limitu.
  function saveSnapshotManual() {
    if (!store.state) return false;
    if (store.isReadOnly && store.isReadOnly()) return false;
    try {
      const data = JSON.stringify(store.serializeProject());
      const res = addSnapshot(localStorage, { t: Date.now(), name: store.state.name || '', data, kind: 'manual' }, { force: true });
      refreshDraftButton();
      renderDraftHistory();
      return !!(res && res.ok);
    } catch (e) { return false; }
  }
  ['draft-hist-save', 'ver-snap-save'].forEach((id) => { const el = $(id); if (el) el.onclick = () => { saveSnapshotManual(); }; });

  initSaveStatus();
  const copyBtn = $('btn-save-copy');
  if (copyBtn) copyBtn.onclick = () => { saveDraftNow(); const dl = $('btn-download'); if (dl) dl.click(); };

  function markRestored() { suppressNextHistory = true; }
  function setDemoCheck(fn) { demoCheck = typeof fn === 'function' ? fn : null; }
  return { refreshDraftButton, saveDraftSoon, saveDraftNow, renderDraftHistory, saveSnapshotManual, markRestored, setDemoCheck };
}
