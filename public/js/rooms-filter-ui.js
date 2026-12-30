// S612: UI filtrow/tagow w galerii Przykladow (#overlay-rooms) — pasek tagow-kategorii + wyszukiwarka.
// Czysta logika w rooms-filter.js; tu tylko DOM (dziala takze na telefonie: 44 px, zawijanie — CSS S612).
import { ROOM_TAG_DEFS, roomCardTags, matchRoomFilter, countByTag, visibleRoomTags, roomCountText, normalizeRoomFilterState } from './rooms-filter.js';
import { t as i18nT } from './i18n.js';

export function collectRoomItems(doc) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d || typeof d.getElementById !== 'function') return [];
  const grid = d.getElementById('rooms-grid');
  if (!grid || typeof grid.querySelectorAll !== 'function') return [];
  const cards = Array.from(grid.querySelectorAll('.room-card'));
  return cards.map((el) => {
    const b = el.querySelector ? el.querySelector('b') : null;
    const subEl = el.querySelector ? el.querySelector('.tpl-sub') : null;
    const name = String((b && b.textContent) || '').trim();
    const subtitle = String((subEl && subEl.textContent) || '').trim();
    const slug = (el.dataset && el.dataset.pvSlug) || '';
    const id = el.id || '';
    const sec = el.closest ? el.closest('.rooms-group') : null;
    const groupId = (sec && sec.dataset && sec.dataset.roomGroup) || '';
    const titleEl = sec && sec.querySelector ? sec.querySelector('.rooms-group-title') : null;
    const groupTitle = String((titleEl && titleEl.textContent) || '').trim();
    const tags = roomCardTags({ name, slug, groupId, subtitle, id });
    const tagLabels = tags.map((t) => i18nT('rooms.tag.' + t)).join(' ');
    const text = [name, subtitle, slug, id, groupId, groupTitle, tagLabels].join(' ');
    return { el, tags, text, groupEl: sec };
  });
}

function buildTagButtons(doc, tagsEl, counts, state, apply) {
  if (!tagsEl) return;
  try { tagsEl.innerHTML = ''; } catch (e) {}
  visibleRoomTags(counts).forEach((def) => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'rooms-tag';
    b.dataset.tag = def.id;
    b.innerHTML = '<span data-i18n="' + def.labelKey + '">' + i18nT(def.labelKey) + '</span><span class="rt-count">' + (Number(counts[def.id]) || 0) + '</span>';
    b.onclick = () => { state.tag = def.id; apply(); };
    tagsEl.appendChild(b);
  });
}

// Podpina filtry do zbudowanej galerii (po dodaniu wszystkich kart: presety + karty specjalne).
export function bindRoomsFilter(ctx) {
  const doc = (ctx && ctx.document) || (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.getElementById !== 'function') return null;
  const grid = doc.getElementById('rooms-grid');
  const tagsEl = doc.getElementById('rooms-tags');
  if (!grid || !tagsEl) return null;
  if (grid.__roomsFilter) return grid.__roomsFilter;
  const items = collectRoomItems(doc);
  const state = { tag: 'all', query: '' };
  const counts = countByTag(items);
  buildTagButtons(doc, tagsEl, counts, state, () => applyRoomsFilter(doc));

  function applyRoomsFilter(d) {
    const doc2 = d || doc;
    const norm = normalizeRoomFilterState(state, ROOM_TAG_DEFS);
    state.tag = norm.tag; state.query = norm.query;
    let shown = 0;
    items.forEach((it) => {
      const ok = matchRoomFilter(it, state);
      if (ok) shown++;
      if (it.el.classList) it.el.classList.toggle('filtered-out', !ok);
    });
    if (typeof doc2.querySelectorAll === 'function') {
      Array.from(doc2.querySelectorAll('#rooms-grid .rooms-group')).forEach((sec) => {
        const any = Array.from(sec.querySelectorAll('.room-card')).some((c) => !(c.classList && c.classList.contains('filtered-out')));
        if (sec.classList) sec.classList.toggle('filtered-out', !any);
      });
    }
    const newRow = typeof doc2.querySelector === 'function' ? doc2.querySelector('#rooms-grid .rooms-new-row') : null;
    if (newRow && newRow.classList) {
      const anyNew = Array.from(newRow.querySelectorAll('.room-card')).some((c) => !(c.classList && c.classList.contains('filtered-out')));
      newRow.classList.toggle('filtered-out', !anyNew);
    }
    if (typeof doc2.querySelectorAll === 'function') {
      Array.from(doc2.querySelectorAll('#rooms-tags .rooms-tag')).forEach((b) => {
        const on = b.dataset.tag === state.tag;
        if (b.classList) b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    const countEl = doc2.getElementById('rooms-count');
    if (countEl) countEl.textContent = roomCountText(shown, items.length, i18nT);
    const emptyEl = doc2.getElementById('rooms-empty');
    if (emptyEl && emptyEl.classList) emptyEl.classList.toggle('hidden', shown > 0);
    const clearBtn = doc2.getElementById('rooms-search-clear');
    if (clearBtn && clearBtn.classList) clearBtn.classList.toggle('hidden', !String(state.query || '').trim());
    // jesli aktywny tag zniknal (brak kart), wroc do Wszystkie
    const stillThere = visibleRoomTags(countByTag(items)).some((x) => x.id === state.tag);
    if (state.tag !== 'all' && !stillThere) state.tag = 'all';
    return { shown, total: items.length, tag: state.tag, query: state.query };
  }

  const input = doc.getElementById('rooms-search');
  if (input) {
    input.value = state.query;
    if (typeof input.addEventListener === 'function') {
      input.addEventListener('input', () => { state.query = input.value || ''; applyRoomsFilter(doc); });
      input.addEventListener('keydown', (e) => {
        if (e && e.key === 'Escape' && (input.value || '')) { e.preventDefault(); if (e.stopPropagation) e.stopPropagation(); input.value = ''; state.query = ''; applyRoomsFilter(doc); }
      });
    }
  }
  const clearBtn = doc.getElementById('rooms-search-clear');
  if (clearBtn) clearBtn.onclick = () => { if (input) { input.value = ''; try { input.focus(); } catch (e) {} } state.query = ''; applyRoomsFilter(doc); };
  const resetBtn = doc.getElementById('rooms-filter-reset');
  if (resetBtn) resetBtn.onclick = () => { state.tag = 'all'; state.query = ''; if (input) input.value = ''; applyRoomsFilter(doc); };
  const resultsEl = doc.getElementById('rooms-filter-results');
  const ctrl = { state, apply: () => applyRoomsFilter(doc), items, counts: () => countByTag(items) };
  try { grid.__roomsFilter = ctrl; } catch (e) {}
  // odswiez licznik/tagi po ponownym otwarciu galerii (np. po zmianie jezyka)
  if (typeof doc.addEventListener === 'function') {
    doc.addEventListener('click', (e) => {
      const tgt = e && e.target;
      if (!tgt || !tgt.closest) return;
      if (tgt.closest('#btn-room-presets, #menu-examples-all, #ah-examples')) { try { setTimeout(() => applyRoomsFilter(doc), 0); } catch (err) {} }
    });
  }
  applyRoomsFilter(doc);
  return ctrl;
}
