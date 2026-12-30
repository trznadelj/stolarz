import * as store from './store.js';
import { t } from './i18n.js';
import * as kitchen from './kitchen.js';
import { materialTag, filterMaterialsByQuery } from './decor-catalog.js'; // S617: kod producenta przy nazwie + szukanie po kodzie

// Okno wyboru materiału — ulubione (localStorage), kategorie, duże kafle, mało opcji naraz.
export const FAV_KEY = 'stolarz_fav_materials';
export const PAGE_SIZE = 6;

const $ = store.$;
let initialized = false;
let activeCat = 'uni';
let page = 0;
let currentId = null;
let pickHandler = null;
let hintText = '';
let scopeMode = 'kitchen'; // 'kitchen' = cała kuchnia (gdy zaznaczony element należy do ciągu), 'single' = tylko ten element
let scopeAllowed = true;
let searchQuery = ''; // S617: szukajka po nazwie/kodzie (U702, 3025, H3157…)

// Zaznaczony element należy do ciągu kuchennego (grupa z kitchenRun)? Wtedy materiał można zmienić całej kuchni.
function kitchenTargetForSelection() {
  if (!store.state || !store.getEl) return null;
  const ids = (store.multiSelect && store.multiSelect.length > 1) ? store.multiSelect : [store.selectedId];
  if (!ids || ids.length !== 1 || !ids[0]) return null;
  const el = store.getEl(ids[0]);
  if (!el || !el.groupId) return null;
  if (['panel', 'door', 'drawer', 'frame'].indexOf(el.type) < 0) return null;
  const grp = store.getGroup ? store.getGroup(el.groupId) : null;
  if (!grp || !grp.kitchenRun) return null;
  if (grp.kitchenPart === 'countertop') return null; // blat ma własny materiał (topMaterial)
  return { el, group: grp };
}

function ensureScope(ov) {
  if (!ov) return null;
  let box = ov.querySelector('#mp-scope');
  if (box) return box;
  box = document.createElement('div');
  box.id = 'mp-scope';
  box.className = 'mp-scope hidden';
  box.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:0 0 8px;padding:8px 10px;border:1px solid var(--border,#d9dde3);border-radius:8px;background:var(--panel,#f7f8fa)';
  box.innerHTML = '<span style="font-weight:600">' + store.escapeHtml(t('mp.scope.label')) + '</span>' +
    '<label style="display:flex;align-items:center;gap:4px;cursor:pointer"><input type="radio" name="mp-scope-mode" value="kitchen" checked> ' + store.escapeHtml(t('mp.scope.kitchen')) + '</label>' +
    '<label style="display:flex;align-items:center;gap:4px;cursor:pointer"><input type="radio" name="mp-scope-mode" value="single"> ' + store.escapeHtml(t('mp.scope.single')) + '</label>';
  const hint = ov.querySelector('#mp-hint');
  if (hint && hint.parentNode) hint.parentNode.insertBefore(box, hint.nextSibling);
  else { const body = ov.querySelector('.mp-body') || ov; body.insertBefore(box, body.firstChild); }
  box.querySelectorAll('input[name="mp-scope-mode"]').forEach((r) => {
    r.addEventListener('change', () => { if (r.checked) scopeMode = r.value === 'single' ? 'single' : 'kitchen'; });
  });
  return box;
}

export function getFavorites() {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(FAV_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch (e) { return []; }
}

function saveFavorites(list) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(FAV_KEY, JSON.stringify(list));
  } catch (e) { /* brak miejsca / prywatny tryb */ }
}

export function isFavorite(id) {
  return !!id && getFavorites().indexOf(id) >= 0;
}

export function toggleFavorite(id) {
  if (!id) return false;
  const list = getFavorites();
  const i = list.indexOf(id);
  let nowFav;
  if (i >= 0) { list.splice(i, 1); nowFav = false; }
  else { list.push(id); nowFav = true; }
  saveFavorites(list);
  return nowFav;
}

export function categoryOf(m) {
  return store.materialCategory ? store.materialCategory(m) : 'uni';
}

export function pickerCategories() {
  return ['fav'].concat(store.MATERIAL_CATEGORIES || []);
}

function catLabel(cat) {
  return t('mp.cat.' + cat);
}

function materialsInCategory(cat, ignoreSearch) {
  const mats = (store.state && store.state.materials) || [];
  if (!ignoreSearch && String(searchQuery || '').trim()) return filterMaterialsByQuery(mats, searchQuery); // S617: szukajka po wszystkich kategoriach
  if (cat === 'fav') {
    const favs = getFavorites();
    return mats.filter((m) => favs.indexOf(m.id) >= 0);
  }
  return mats.filter((m) => categoryOf(m) === cat);
}

// S626: statyczny overlay w index.html nie miał pola szukajki — wstrzykujemy je także do istniejącego DOM (poza ensureDom).
export function ensureSearchBox(ov) {
  if (!ov || typeof ov.querySelector !== 'function' || ov.querySelector('#mp-search')) return null;
  if (typeof document === 'undefined' || !document.createElement) return null;
  const body = ov.querySelector('.mp-body') || ov;
  const hint = ov.querySelector('#mp-hint');
  const wrap = document.createElement('div'); wrap.id = 'mp-search-wrap'; wrap.className = 'mp-search-wrap';
  const ico = document.createElement('span'); ico.className = 'mp-search-ico'; ico.setAttribute('aria-hidden', 'true'); ico.textContent = '🔍';
  const inp = document.createElement('input'); inp.id = 'mp-search'; inp.type = 'search'; inp.setAttribute('autocomplete', 'off'); inp.setAttribute('spellcheck', 'false');
  wrap.appendChild(ico); wrap.appendChild(inp);
  if (hint && hint.parentNode && hint.parentNode.insertBefore) hint.parentNode.insertBefore(wrap, hint.nextSibling || null);
  else if (body.insertBefore) body.insertBefore(wrap, body.firstChild || null); else if (body.appendChild) body.appendChild(wrap);
  inp.addEventListener('input', () => { searchQuery = inp.value || ''; page = 0; render(ov); }); // S626: filtrowanie po nazwie/kodzie/producencie/legacyName
  return inp;
}

function ensureDom() {
  let ov = $('overlay-material-picker');
  if (ov) { ensureSearchBox(ov); return ov; }
  if (typeof document === 'undefined' || !document.body) return null;
  ov = document.createElement('div');
  ov.id = 'overlay-material-picker';
  ov.className = 'overlay hidden';
  ov.innerHTML = '<div class="dialog wide mp-dialog" role="dialog" aria-modal="true" aria-labelledby="mp-title">' +
    '<div class="dialog-head"><h2 id="mp-title"></h2><button class="close" data-close="overlay-material-picker" aria-label="' + store.escapeHtml(t('mp.close')) + '">✕</button></div>' +
    '<div class="dialog-body mp-body"><div id="mp-hint" class="mp-hint hidden"></div>' +
    '<div id="mp-search-wrap" class="mp-search-wrap"><span class="mp-search-ico" aria-hidden="true">🔍</span><input id="mp-search" type="search" autocomplete="off" spellcheck="false"></div>' +
    '<div id="mp-cats" class="mp-cats" role="tablist"></div>' +
    '<div id="mp-grid" class="mp-grid"></div><div id="mp-empty" class="mp-empty hidden"></div>' +
    '<div id="mp-pager" class="mp-pager hidden"><button id="mp-prev" type="button" class="mp-page-btn"></button><span id="mp-page-info" class="mp-page-info"></span><button id="mp-next" type="button" class="mp-page-btn"></button></div></div></div>';
  document.body.appendChild(ov);
  return ov;
}

function bindOverlay(ov) {
  if (!ov || ov.dataset.mpBound === '1') return;
  ov.dataset.mpBound = '1';
  ensureSearchBox(ov); // S626: staticzny DOM pickera też dostaje #mp-search
  ov.addEventListener('pointerdown', (e) => { if (e.target === ov) closeMaterialPicker(); });
  const closeBtn = ov.querySelector('[data-close]');
  if (closeBtn) closeBtn.addEventListener('click', () => closeMaterialPicker());
  const searchEl = ov.querySelector('#mp-search');
  if (searchEl) searchEl.addEventListener('input', () => { searchQuery = searchEl.value || ''; page = 0; render(ov); }); // S617: szukanie po kodzie/nazwie
}

function renderCats(ov) {
  const box = ov.querySelector('#mp-cats');
  if (!box) return;
  const cats = pickerCategories();
  box.innerHTML = cats.map((cat) => {
    const count = materialsInCategory(cat, true).length;
    const icon = cat === 'fav' ? '❤ ' : '';
    return '<button type="button" class="mp-cat' + (cat === activeCat ? ' active' : '') + '" role="tab" aria-selected="' + (cat === activeCat ? 'true' : 'false') + '" data-mp-cat="' + store.escapeHtml(cat) + '">' +
      icon + store.escapeHtml(catLabel(cat)) + ' <span class="mp-cat-count">(' + count + ')</span></button>';
  }).join('');
  box.querySelectorAll('[data-mp-cat]').forEach((b) => {
    b.onclick = () => {
      activeCat = b.getAttribute('data-mp-cat') || 'uni';
      page = 0;
      render(ov);
    };
  });
}

function cardHtml(m) {
  const sel = m.id === currentId;
  const fav = isFavorite(m.id);
  const kind = m.kind === 'wood' ? ' wood' : ((m.kind === 'glass' || m.kind === 'mirror') ? ' glass' : '');
  const cat = categoryOf(m);
  const meta = (m.thickness || 18) + ' mm · ' + catLabel(cat);
  const catTag = materialTag(m); // S617: „Kronospan 3025” / „Egger U702” przy nazwie
  return '<div class="mp-card' + (sel ? ' selected' : '') + '" data-mat-id="' + store.escapeHtml(m.id) + '">' +
    '<button type="button" class="mp-card-main" data-mp-pick="' + store.escapeHtml(m.id) + '" aria-pressed="' + (sel ? 'true' : 'false') + '">' +
      '<span class="mp-swatch' + kind + '" style="background-color:' + store.escapeHtml(m.color || '#cccccc') + '"></span>' +
      '<span class="mp-info"><span class="mp-name">' + store.escapeHtml(m.name) + (catTag ? '<span class="mp-code">' + store.escapeHtml(catTag) + '</span>' : '') + '</span><span class="mp-meta">' + store.escapeHtml(meta) + '</span></span>' +
      '<span class="mp-check" aria-hidden="true">✓</span>' +
    '</button>' +
    '<button type="button" class="mp-fav' + (fav ? ' active' : '') + '" data-mp-fav="' + store.escapeHtml(m.id) + '" aria-pressed="' + (fav ? 'true' : 'false') + '" aria-label="' + store.escapeHtml(t(fav ? 'mp.favRemove' : 'mp.favAdd')) + '" title="' + store.escapeHtml(t(fav ? 'mp.favRemove' : 'mp.favAdd')) + '">' + (fav ? '❤' : '♡') + '</button>' +
  '</div>';
}

function render(ov) {
  if (!ov) return;
  const title = ov.querySelector('#mp-title');
  if (title) title.textContent = t('mp.title');
  const hint = ov.querySelector('#mp-hint');
  if (hint) {
    hint.textContent = hintText || '';
    hint.classList.toggle('hidden', !hintText);
  }
  const searchEl = ov.querySelector('#mp-search');
  if (searchEl) {
    if (searchEl.value !== searchQuery) searchEl.value = searchQuery;
    searchEl.placeholder = t('mp.searchPh');
    searchEl.setAttribute('aria-label', t('mp.searchLabel'));
  }
  const scopeBox = ensureScope(ov);
  if (scopeBox) {
    const kt = scopeAllowed ? kitchenTargetForSelection() : null;
    scopeBox.classList.toggle('hidden', !kt);
    if (kt) {
      scopeBox.querySelectorAll('input[name="mp-scope-mode"]').forEach((r) => { r.checked = (r.value === scopeMode); });
    }
  }
  renderCats(ov);
  const grid = ov.querySelector('#mp-grid');
  const empty = ov.querySelector('#mp-empty');
  const pager = ov.querySelector('#mp-pager');
  const list = materialsInCategory(activeCat);
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  if (page >= pages) page = pages - 1;
  if (page < 0) page = 0;
  const slice = list.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  if (grid) {
    grid.innerHTML = slice.map(cardHtml).join('');
    grid.querySelectorAll('[data-mp-pick]').forEach((b) => {
      b.onclick = () => pick(b.getAttribute('data-mp-pick'));
    });
    grid.querySelectorAll('[data-mp-fav]').forEach((b) => {
      b.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleFavorite(b.getAttribute('data-mp-fav'));
        render(ov);
      };
    });
  }
  if (empty) {
    const noFav = activeCat === 'fav';
    const q = String(searchQuery || '').trim();
    empty.textContent = list.length ? '' : (q ? t('mp.emptySearch').replace('{q}', q) : t(noFav ? 'mp.emptyFav' : 'mp.empty'));
    empty.classList.toggle('hidden', list.length > 0);
  }
  if (pager) {
    pager.classList.toggle('hidden', pages <= 1);
    const prev = ov.querySelector('#mp-prev');
    const next = ov.querySelector('#mp-next');
    const info = ov.querySelector('#mp-page-info');
    if (prev) { prev.textContent = '‹ ' + t('mp.prev'); prev.disabled = page <= 0; prev.onclick = () => { page = Math.max(0, page - 1); render(ov); }; }
    if (next) { next.textContent = t('mp.next') + ' ›'; next.disabled = page >= pages - 1; next.onclick = () => { page = Math.min(pages - 1, page + 1); render(ov); }; }
    if (info) info.textContent = t('mp.page') + ' ' + (page + 1) + ' / ' + pages;
  }
}

function pick(id) {
  if (!id) return;
  const mat = (store.state && store.state.materials || []).find((m) => m.id === id);
  if (!mat) return;
  const cb = pickHandler;
  closeMaterialPicker();
  if (cb) cb(id);
}

export function closeMaterialPicker() {
  const ov = $('overlay-material-picker');
  if (ov) ov.classList.add('hidden');
}

// opts: { currentId, onPick(id), hint, startCat }
export function openMaterialPicker(opts) {
  const o = opts || {};
  const ov = ensureDom();
  if (!ov) return;
  bindOverlay(ov);
  searchQuery = ''; // S617: kazde otwarcie zaczyna od pelnej listy kategorii
  const searchEl0 = ov.querySelector('#mp-search'); if (searchEl0) searchEl0.value = '';
  currentId = o.currentId || null;
  pickHandler = typeof o.onPick === 'function' ? o.onPick : null;
  hintText = o.hint || '';
  scopeAllowed = !o.noScope;
  scopeMode = 'kitchen';
  const cur = currentId ? (store.state.materials || []).find((m) => m.id === currentId) : null;
  const favs = getFavorites();
  if (o.startCat && pickerCategories().indexOf(o.startCat) >= 0) activeCat = o.startCat;
  else if (cur && favs.indexOf(cur.id) >= 0) activeCat = 'fav';
  else if (cur) activeCat = categoryOf(cur);
  else activeCat = favs.length ? 'fav' : 'uni';
  const list = materialsInCategory(activeCat);
  const idx = cur ? list.findIndex((m) => m.id === cur.id) : -1;
  page = idx >= 0 ? Math.floor(idx / PAGE_SIZE) : 0;
  render(ov);
  ov.classList.remove('hidden');
  const first = ov.querySelector('.mp-card-main');
  if (first && first.focus) { try { first.focus(); } catch (e) {} }
}

function applyToSelection(id) {
  if (!store.state) return;
  const kt = kitchenTargetForSelection();
  if (kt && scopeMode === 'kitchen') {
    store.pushUndo('Materiał kuchni');
    kitchen.applyRunMaterial(id);
    if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange();
    return;
  }
  const ids = (store.multiSelect && store.multiSelect.length > 1) ? store.multiSelect.slice() : [store.selectedId];
  const targets = ids.map((x) => store.getEl(x)).filter(Boolean);
  if (!targets.length) return;
  store.pushUndo('Materiał');
  targets.forEach((el) => { el.materialId = id; if (kt) el.kitchenMaterialOverride = true; });
  if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange();
}

// Podpięcie pod przyciski „Wybierz z listy…” (data-mat-pick="idSelect") i panel boczny.
export function initMaterialPicker() {
  if (initialized) return;
  if (typeof document === 'undefined' || !document.addEventListener) return;
  initialized = true;
  const ov = ensureDom();
  bindOverlay(ov);
  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('[data-mat-pick]') : null;
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const selId = btn.getAttribute('data-mat-pick');
    const sel = selId ? $(selId) : null;
    if (sel) {
      const inKitchenEditor = !!(sel.closest && sel.closest('#overlay-kitchen'));
      openMaterialPicker({
        currentId: sel.value,
        noScope: inKitchenEditor,
        onPick: (id) => {
          if (!inKitchenEditor && scopeAllowed && scopeMode === 'kitchen' && kitchenTargetForSelection()) {
            store.pushUndo('Materiał kuchni');
            kitchen.applyRunMaterial(id);
            sel.value = id;
            if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange();
            return;
          }
          sel.value = id;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
      return;
    }
    const curEl = store.selectedId && store.getEl ? store.getEl(store.selectedId) : null;
    const hint = curEl ? '' : t('mp.hintSelect');
    openMaterialPicker({
      currentId: curEl ? curEl.materialId : null,
      hint,
      onPick: (id) => { applyToSelection(id); }
    });
  }, true);
  document.addEventListener('keydown', (e) => {
    const ov2 = $('overlay-material-picker');
    if (!ov2 || ov2.classList.contains('hidden')) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMaterialPicker(); }
    else if (e.key === 'ArrowLeft' && activeCat) { page = Math.max(0, page - 1); render(ov2); }
    else if (e.key === 'ArrowRight') { page += 1; render(ov2); }
  }, true);
}

// Przycisk w panelu bocznym (Materiały) — wybór dla zaznaczonego elementu lub przeglądanie ulubionych.
export function openPickerFromSidebar() {
  const curEl = store.selectedId && store.getEl ? store.getEl(store.selectedId) : null;
  openMaterialPicker({
    currentId: curEl ? curEl.materialId : null,
    hint: curEl ? '' : t('mp.hintSelect'),
    onPick: (id) => {
      if (curEl) applyToSelection(id);
    }
  });
}
