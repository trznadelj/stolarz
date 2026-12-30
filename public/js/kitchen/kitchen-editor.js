// S439: HUD, wiązanie zdarzeń edytora i inicjalizacja kreatora kuchni (przeniesione z kitchen.js).
import * as store from '../store.js';
import * as templates from '../templates.js';
import { normalizeSinkType, normalizeSinkColor, normalizeSinkDrainSide } from '../sink-types.js';
import { normalizeLift } from '../aventos.js';
import { normalizeFrontStyle, normalizeFrontProfile, normalizeFinish } from '../front-style.js';
import {
  normalizeBlatMode, normalizeBlatPreset, normalizeBlatEdge, normalizeBlatThickness, countertopPreset, applyBlatPresetToRun
} from '../countertop-presets.js';
import { clampNum } from '../util.js';
import { fmt0 as fmt } from '../format.js';
import {
  $, T, esc, shell, tt, fieldRow, optionsHTML, KITCHEN_SNAP_MM, ELEV_PAD, ISLAND_DEFAULT_DEPTH, ISLAND_HOKER_MAX,
  TYPE_MAP, normalizeIslandRotation, normalizeIslandDepth, normalizeIslandOverhang, normalizeIslandCornerRadius,
  resolveBlatJoint, BLAT_THICKNESS_CUSTOM_MIN, BLAT_THICKNESS_CUSTOM_MAX, resolveTopThickness, blatPresetChangeNeeded
} from './kitchen-core.js';
import { kState } from './kitchen-state.js';
import { pushHistory, undoKitchen, redoKitchen, handleKitchenHistoryKeydown } from './kitchen-history.js';
import {
  wallInnerLen, KITCHEN_WALLS, ensureKitchenRuns, ensureKitchenRun, setActiveKitchenRun, addIslandRun,
  addPeninsulaRun, addKitchenRun, removeActiveKitchenRun, applyRunMaterial
} from './kitchen-runs.js';
import { rememberAgdConfig } from './kitchen-items.js';
import { computeLayout, resizeItemWidth, paletteMatch } from './kitchen-layout.js';
import { itemDoors, itemFrontStyle, itemFrontProfile, itemFinish, buildElevationSVG, downloadElevationSVG, downloadElevationPNG } from './kitchen-elevation.js';
import {
  isNarrowKitchenView, revealAddedElement, editorHTML, setItemDim, addItem, changeItemType, moveItem,
  reorderItem, moveItemToRun, clearDropMarks, setDropMark, rowFromPoint, cleanupDrag, duplicateItem, deleteItem, loadExample,
  clearRun, insertFromUI
} from './kitchen-ui.js';
import { cornerArmBDefault, cornerArmBOf } from './kitchen-corner.js';
import { dragExceeded } from '../drag-reorder.js'; // S657: próg 8 px dla drag & drop na rysunku kuchni

// S232: HUD z wymiarem przy kursorze, wpisywanie szerokości (type-to-set), przeciąganie krawędzi.

function kitchenHost() {
  const ov = $('overlay-kitchen');
  return ov ? (ov.querySelector('#kitchen-editor') || ov) : null;
}

function showHud(host, html, clientX, clientY, typing) {
  const hud = host && host.querySelector ? host.querySelector('#kt-hud') : null;
  if (!hud) return;
  if (!html) {
    hud.hidden = true;
    hud.innerHTML = '';
    hud.style.left = '';
    hud.style.top = '';
    hud.style.right = '';
    hud.style.bottom = '';
    hud.classList.remove('kd-hud-typing');
    return;
  }
  hud.hidden = false;
  hud.innerHTML = html;
  hud.classList.toggle('kd-hud-typing', !!typing);
  if (clientX != null && clientY != null) {
    const center = host.querySelector('.kd-center');
    const rect = center && center.getBoundingClientRect ? center.getBoundingClientRect() : null;
    if (rect) {
      const x = Math.max(6, Math.min(Math.max(6, rect.width - 210), clientX - rect.left + 18));
      const y = Math.max(6, Math.min(Math.max(6, rect.height - 52), clientY - rect.top + 18));
      hud.style.left = Math.round(x) + 'px';
      hud.style.top = Math.round(y) + 'px';
      hud.style.right = 'auto';
      hud.style.bottom = 'auto';
    }
  } else {
    hud.style.left = '';
    hud.style.top = '';
    hud.style.right = '';
    hud.style.bottom = '';
  }
}

function svgCursor(svg, clientX, clientY) {
  if (!svg || !svg.getBoundingClientRect) return null;
  const vp = svg.viewBox && svg.viewBox.baseVal;
  const vbW = vp && vp.width ? vp.width : 0;
  const vbH = vp && vp.height ? vp.height : 0;
  const r = svg.getBoundingClientRect();
  if (!vbW || !vbH || !r.width || !r.height) return null;
  const s = Math.min(r.width / vbW, r.height / vbH);
  const ox = r.left + (r.width - vbW * s) / 2;
  const oy = r.top + (r.height - vbH * s) / 2;
  return { sx: (clientX - ox) / s, sy: (clientY - oy) / s, mm: (clientX - ox) / s - ELEV_PAD.L, s };
}

function redrawElevationOnly(host) {
  const run = ensureKitchenRun();
  if (!run) return;
  const cv = host.querySelector('#kd-canvas');
  if (cv) cv.innerHTML = buildElevationSVG(computeLayout(run));
}

function hudWidthHtml(mm, typed) {
  return '<b>' + esc(T('kt.hud.width')) + ': ' + fmt(mm) + ' mm</b><span>' + esc(T(typed ? 'kt.hud.enter' : 'kt.hud.snap')) + '</span>';
}

function hudHoverHtml(pt, itemEl) {
  const pos = Math.round(pt.mm);
  let s = '<b>' + esc(T('kt.hud.pos')) + ': ' + fmt(pos) + ' mm</b>';
  if (itemEl && itemEl.getAttribute) {
    const num = itemEl.getAttribute('data-num');
    const x0 = Number(itemEl.getAttribute('data-x0'));
    const x1 = Number(itemEl.getAttribute('data-x1'));
    if (num && isFinite(x0) && isFinite(x1)) {
      s += '<span>' + esc(num) + ' · ' + fmt(x0) + '–' + fmt(x1) + ' mm (' + fmt(x1 - x0) + ')</span>';
    }
  }
  return s;
}

function commitTypedWidth(host) {
  if (!kState.selectedId || !kState.typedWidth) return false;
  const v = Number(kState.typedWidth);
  kState.typedWidth = '';
  showHud(host, '', 0, 0, false);
  if (!isFinite(v) || v <= 0) return false;
  const res = resizeItemWidth(kState.selectedId, v, { free: true, push: true });
  renderAll();
  return !!res.ok;
}

// Skróty kreatora kuchni (tylko gdy overlay otwarty i fokus nie jest w polu formularza).
export function handleKitchenKeydown(e) {
  if (!e) return false;
  const ov = $('overlay-kitchen');
  if (!ov || (ov.classList && ov.classList.contains && ov.classList.contains('hidden'))) return false;
  const host = kitchenHost();
  if (!host) return false;
  const tgt = e.target;
  const tag = tgt && tgt.tagName ? String(tgt.tagName).toLowerCase() : '';
  const inField = tag === 'input' || tag === 'textarea' || tag === 'select' || (tgt && tgt.isContentEditable);
  const key = String(e.key || '');
  if (inField) {
    if (key === 'Escape' && tgt && tgt.blur) { tgt.blur(); return false; }
    return false;
  }
  if (e.ctrlKey || e.metaKey) {
    if (!e.altKey && key.toLowerCase() === 'd' && kState.selectedId) { duplicateItem(kState.selectedId); return true; }
    return false;
  }
  if (kState.dragResize) {
    if (/^[0-9]$/.test(key)) {
      kState.dragResize.typed = (kState.dragResize.typed + key).slice(0, 4);
      const tv = Number(kState.dragResize.typed);
      if (isFinite(tv) && tv > 0) {
        const res = resizeItemWidth(kState.dragResize.id, tv, { free: true, push: !kState.dragResize.pushed });
        if (res.changed) { kState.dragResize.pushed = true; kState.dragResize.moved = true; redrawElevationOnly(host); }
        showHud(host, hudWidthHtml(res.ok ? res.width : tv, true), null, null, true);
      }
      return true;
    }
    if (key === 'Backspace') {
      kState.dragResize.typed = kState.dragResize.typed.slice(0, -1);
      showHud(host, hudWidthHtml(Number(kState.dragResize.typed) || 0, true), null, null, true);
      return true;
    }
    if (key === 'Enter') { if (kState.endResizeDragFn) kState.endResizeDragFn(); return true; }
    if (key === 'Escape') { if (kState.cancelResizeDragFn) kState.cancelResizeDragFn(); return true; }
    return false;
  }
  if (/^[0-9]$/.test(key)) {
    kState.typedWidth = (kState.typedWidth + key).slice(0, 4);
    showHud(host, hudWidthHtml(Number(kState.typedWidth) || 0, true), null, null, true);
    return true;
  }
  if (key === 'Backspace' && kState.typedWidth) {
    kState.typedWidth = kState.typedWidth.slice(0, -1);
    if (kState.typedWidth) showHud(host, hudWidthHtml(Number(kState.typedWidth) || 0, true), null, null, true);
    else showHud(host, '', 0, 0, false);
    return true;
  }
  if (key === 'Enter' && kState.typedWidth) { commitTypedWidth(host); return true; }
  if (key === 'Escape') {
    if (kState.typedWidth) { kState.typedWidth = ''; showHud(host, '', 0, 0, false); return true; }
    if (kState.sheetOpen || kState.sheetCollapsed || kState.selectedId) {
      kState.typedWidth = '';
      kState.selectedId = null;
      kState.sheetOpen = false;
      kState.sheetCollapsed = false;
      kState.sheetAnim = false;
      renderAll();
      return true;
    }
    return false;
  }
  if (key === 'Delete' || key === 'Backspace') {
    if (kState.selectedId) { deleteItem(kState.selectedId); return true; }
    return false;
  }
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    if (kState.selectedId) { moveItem(kState.selectedId, key === 'ArrowRight' ? 1 : -1); return true; }
    return false;
  }
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    const run = ensureKitchenRun();
    if (!run) return false;
    const lay = computeLayout(run);
    const ids = lay.baseItems.concat(lay.wallItems).map((r) => r.item.id);
    if (!ids.length) return false;
    let idx = kState.selectedId ? ids.indexOf(kState.selectedId) : -1;
    idx = (idx + (key === 'ArrowDown' ? 1 : -1) + ids.length) % ids.length;
    kState.selectedId = ids[idx];
    renderAll();
    return true;
  }
  if (key === '+' || key === '=' || key === '-' || key === '_') {
    const run = ensureKitchenRun();
    const it = run && kState.selectedId ? run.items.find((x) => x.id === kState.selectedId) : null;
    if (!it) return false;
    const step = e.shiftKey ? 10 : KITCHEN_SNAP_MM;
    const dir = (key === '+' || key === '=') ? 1 : -1;
    resizeItemWidth(kState.selectedId, (Number(it.width) || 0) + dir * step, { step, free: false, push: true });
    renderAll();
    return true;
  }
  if (key === '/') {
    const inp = host.querySelector('#kt-pal-search-m') || host.querySelector('#kt-pal-search');
    if (inp && inp.focus) { inp.focus(); return true; }
  }
  return false;
}

function sidebarInput(host, id, handler) {
  const el = host.querySelector('#' + id);
  if (el) {
    el.addEventListener('change', () => { try { handler(el); } catch (e) { console.error(e); } });
  }
}

function bindEditor(host, run) {
  host.querySelectorAll('details.kd-adv').forEach((d, idx) => {
    const key = idx === 0 ? 'suggest' : 'advanced';
    d.dataset.panel = key;
    d.id = 'kd-panel-' + key;
    d.classList.add('kd-panel-' + key);
    if (kState.panelOpen[key]) d.open = true;
    d.addEventListener('toggle', () => { kState.panelOpen[key] = !!d.open; });
  });
  const runSel = host.querySelector('#kt-run-select');
  if (runSel) runSel.onchange = () => { if (setActiveKitchenRun(runSel.value)) { kState.sheetOpen = false; kState.sheetCollapsed = false; renderAll(); } };
  const addRunBtn = host.querySelector('#kt-add-run');
  if (addRunBtn) addRunBtn.onclick = () => { if (addKitchenRun()) { kState.sheetOpen = false; kState.sheetCollapsed = false; renderAll(); } };
  const addIslandBtn = host.querySelector('#kt-add-island');
  if (addIslandBtn) addIslandBtn.onclick = () => { if (addIslandRun()) { kState.sheetOpen = false; kState.sheetCollapsed = false; renderAll(); } };
  const addPeninsulaBtn = host.querySelector('#kt-add-peninsula');
  if (addPeninsulaBtn) addPeninsulaBtn.onclick = () => { if (addPeninsulaRun()) { kState.sheetOpen = false; kState.sheetCollapsed = false; renderAll(); } };
  const delRunBtn = host.querySelector('#kt-del-run');
  if (delRunBtn) delRunBtn.onclick = () => { removeActiveKitchenRun(); };
  host.querySelectorAll('.kd-tab').forEach((b) => {
    b.onclick = () => {
      const nextTab = b.dataset.kdtab || 'draw';
      if (nextTab !== kState.mobileTab) { kState.sheetOpen = false; kState.sheetCollapsed = false; kState.sheetAnim = false; }
      kState.mobileTab = nextTab;
      if (kState.mobileTab !== 'draw' && kState.mobileAddInfo) {
        kState.mobileAddInfo = null;
        const bn = host.querySelector('.kd-added-banner');
        if (bn && bn.parentNode && bn.parentNode.removeChild) bn.parentNode.removeChild(bn);
        else if (bn && bn.remove) bn.remove();
      }
      const body = host.querySelector('.kd-body');
      if (body) { body.classList.remove('kd-mtab-draw', 'kd-mtab-items', 'kd-mtab-settings'); body.classList.add('kd-mtab-' + kState.mobileTab); }
      host.querySelectorAll('.kd-tab').forEach((x) => x.classList.toggle('active', x === b));
      // S171: na telefonie przerysuj naglowek krokow i widok po zmianie kroku.
      if (isNarrowKitchenView()) renderAll();
    };
  });
  const moreBtn = host.querySelector('.kd-more-btn');
  if (moreBtn) moreBtn.onclick = () => { const act = moreBtn.closest('.kd-actions'); if (act) act.classList.toggle('more-open'); };
  const addAnotherBtn = host.querySelector('#kt-add-another');
  if (addAnotherBtn) addAnotherBtn.onclick = () => { kState.mobileAddInfo = null; kState.mobileTab = 'items'; kState.sheetOpen = false; renderAll(); };
  const mclose = host.querySelector('#kt-mclose');
  if (mclose) mclose.onclick = () => closeKitchen();
  const moreTiles = host.querySelector('#kt-more');
  if (moreTiles) moreTiles.onclick = () => { kState.mobileMore = !kState.mobileMore; renderAll(); };
  const exM = host.querySelector('#kt-example-m');
  if (exM) exM.onclick = () => loadExample();
  const clrM = host.querySelector('#kt-clear-m');
  if (clrM) clrM.onclick = () => clearRun();
  const undoM = host.querySelector('#kt-undo-m');
  if (undoM) undoM.onclick = () => { if (undoKitchen()) { /* renderAll w undoKitchen */ } };
  const redoM = host.querySelector('#kt-redo-m');
  if (redoM) redoM.onclick = () => { if (redoKitchen()) { /* renderAll w redoKitchen */ } };
  host.querySelector('#kt-close').onclick = () => closeKitchen();
  // S429: klik w „Zgłoś uwagę” obsługuje delegacja w feedback.js (działa też po ponownym renderze edytora).
  host.querySelector('#kt-example').onclick = () => loadExample();
  host.querySelector('#kt-clear').onclick = () => clearRun();
  host.querySelector('#kt-svg').onclick = () => downloadElevationSVG();
  host.querySelector('#kt-png').onclick = () => { downloadElevationPNG().catch((e) => console.error(e)); };
  host.querySelector('#kt-insert').onclick = () => insertFromUI();
  const undoBtn = host.querySelector('#kt-undo');
  if (undoBtn) undoBtn.onclick = () => { if (undoKitchen()) { /* renderAll w undoKitchen */ } };
  const redoBtn = host.querySelector('#kt-redo');
  if (redoBtn) redoBtn.onclick = () => { if (redoKitchen()) { /* renderAll w redoKitchen */ } };

  host.querySelectorAll('.kt-pal-btn').forEach((b) => {
    b.addEventListener('click', () => addItem(b.dataset.type));
  });
  // S192/S232: filtrowanie kafelków palety (bez przerysowania) — bez polskich znaków, po synonimach,
  // z ukrywaniem pustych kategorii, komunikatem „brak wyników” i Enter = dodaj pierwszy typ.
  const applyPaletteFilter = (q) => {
    const raw = String(q || '');
    let desktopHits = 0, mobileHits = 0, firstType = null;
    host.querySelectorAll('.kt-pal-desktop .kt-pal-btn').forEach((b) => {
      const tp = TYPE_MAP[b.dataset.type];
      const hit = !tp || paletteMatch(tp, raw);
      if (b.style) b.style.display = hit ? '' : 'none';
      if (hit) { desktopHits++; if (!firstType) firstType = b.dataset.type; }
    });
    host.querySelectorAll('.kt-pal-mobile .kt-pal-btn').forEach((b) => {
      const tp = TYPE_MAP[b.dataset.type];
      const hit = !tp || paletteMatch(tp, raw);
      if (b.style) b.style.display = hit ? '' : 'none';
      if (hit) mobileHits++;
    });
    host.querySelectorAll('.kt-pal-cat').forEach((d) => {
      const any = Array.from(d.querySelectorAll('.kt-pal-btn')).some((b) => !b.style || b.style.display !== 'none');
      if (d.style) d.style.display = any ? '' : 'none';
    });
    host.querySelectorAll('.kt-tile-group').forEach((g) => {
      const any = Array.from(g.querySelectorAll('.kt-pal-btn')).some((b) => !b.style || b.style.display !== 'none');
      if (g.style) g.style.display = any ? '' : 'none';
    });
    const qTrim = raw.trim();
    const eD = host.querySelector('#kt-pal-empty');
    const eM = host.querySelector('#kt-pal-empty-m');
    if (eD) eD.hidden = !qTrim || desktopHits > 0;
    if (eM) eM.hidden = !qTrim || mobileHits > 0;
    return firstType;
  };
  const bindPalSearch = (inp) => {
    if (!inp) return;
    inp.oninput = () => applyPaletteFilter(inp.value);
    inp.onkeydown = (ev) => {
      if (ev.key === 'Enter') {
        if (ev.preventDefault) ev.preventDefault();
        const first = applyPaletteFilter(inp.value);
        if (first) addItem(first);
      }
    };
  };
  bindPalSearch(host.querySelector('#kt-pal-search'));
  bindPalSearch(host.querySelector('#kt-pal-search-m'));

  const canvas = host.querySelector('#kd-canvas');
  if (canvas) {
    canvas.addEventListener('click', (e) => {
      if (Date.now() < kState.suppressClickUntil) return;
      const g = e.target && e.target.closest ? e.target.closest('[data-kt-id]') : null;
      if (!g) return;
      const id = g.getAttribute('data-kt-id');
      if (isNarrowKitchenView()) {
        // S171: tap na szafke = zaznaczenie z duza ramka + wysuwany dolny panel (bottom sheet).
        if (kState.selectedId !== id || !kState.sheetOpen) { kState.sheetCollapsed = false; kState.sheetAnim = true; }
        kState.selectedId = id;
        kState.sheetOpen = true;
        kState.mobileAddInfo = null;
        renderAll();
      } else {
        kState.selectedId = id;
        renderAll();
      }
    });
    // S232: przeciąganie prawej krawędzi zaznaczonej szafki = zmiana szerokości (snap 50 mm, Alt = 10 mm,
    // wpisanie liczby = dokładna wartość). HUD pokazuje wymiar przy kursorze.
    let onResizeMove = null, onResizeEnd = null, onResizeCancel = null;
    const detachResize = () => {
      if (onResizeMove) document.removeEventListener('pointermove', onResizeMove, true);
      if (onResizeEnd) document.removeEventListener('pointerup', onResizeEnd, true);
      if (onResizeCancel) document.removeEventListener('pointercancel', onResizeCancel, true);
      onResizeMove = onResizeEnd = onResizeCancel = null;
    };
    const finishResize = (cancel) => {
      if (!kState.dragResize) return;
      const pushed = kState.dragResize.pushed;
      kState.dragResize = null;
      detachResize();
      kState.endResizeDragFn = null;
      kState.cancelResizeDragFn = null;
      showHud(host, '', 0, 0, false);
      if (cancel && pushed) undoKitchen();
      else renderAll();
    };
    kState.endResizeDragFn = () => finishResize(false);
    kState.cancelResizeDragFn = () => finishResize(true);
    onResizeMove = (ev) => {
      if (!kState.dragResize || ev.pointerId !== kState.dragResize.pid) return;
      if (ev.cancelable) ev.preventDefault();
      const svg = canvas.querySelector('svg');
      const cur = svgCursor(svg, ev.clientX, ev.clientY);
      if (!cur) return;
      let want = kState.dragResize.origWidth;
      let free = !!ev.altKey;
      if (kState.dragResize.typed) {
        const tv = Number(kState.dragResize.typed);
        if (isFinite(tv) && tv > 0) { want = tv; free = true; }
      } else {
        want = kState.dragResize.origWidth + (cur.mm - kState.dragResize.startMm);
      }
      const res = resizeItemWidth(kState.dragResize.id, want, { free, push: !kState.dragResize.pushed });
      if (res.changed) { kState.dragResize.pushed = true; kState.dragResize.moved = true; redrawElevationOnly(host); }
      showHud(host, hudWidthHtml(res.ok ? res.width : want, !!kState.dragResize.typed), ev.clientX, ev.clientY, true);
    };
    onResizeEnd = (ev) => {
      if (!kState.dragResize || ev.pointerId !== kState.dragResize.pid) return;
      if (ev.cancelable) ev.preventDefault();
      finishResize(false);
    };
    onResizeCancel = (ev) => {
      if (!kState.dragResize || ev.pointerId !== kState.dragResize.pid) return;
      finishResize(true);
    };
    canvas.addEventListener('pointerdown', (e) => {
      const h = e.target && e.target.closest ? e.target.closest('[data-kt-resize]') : null;
      if (!h) return;
      if (e.button != null && e.button !== 0) return;
      const id = h.getAttribute('data-kt-resize');
      const svg = canvas.querySelector('svg');
      const cur = svgCursor(svg, e.clientX, e.clientY);
      if (!cur) return;
      const it = run.items.find((x) => x.id === id);
      if (!it) return;
      if (e.preventDefault) e.preventDefault();
      kState.suppressClickUntil = Date.now() + 900;
      kState.dragResize = { id, startMm: cur.mm, origWidth: Number(it.width) || 0, pushed: false, moved: false, typed: '', pid: e.pointerId };
      document.addEventListener('pointermove', onResizeMove, true);
      document.addEventListener('pointerup', onResizeEnd, true);
      document.addEventListener('pointercancel', onResizeCancel, true);
      showHud(host, hudWidthHtml(kState.dragResize.origWidth, false), e.clientX, e.clientY, true);
    });
    // S232: wymiar przy kursorze (pozycja mm na ścianie + zakres modułu pod kursorem)
    let lastHover = 0;
    canvas.addEventListener('pointermove', (e) => {
      if (kState.dragResize) return;
      if (e.pointerType === 'touch') return;
      const now = Date.now();
      if (now - lastHover < 40) return;
      lastHover = now;
      const svg = canvas.querySelector('svg');
      const cur = svgCursor(svg, e.clientX, e.clientY);
      if (!cur) return;
      const itemEl = e.target && e.target.closest ? e.target.closest('[data-kt-id]') : null;
      showHud(host, hudHoverHtml(cur, itemEl), e.clientX, e.clientY, false);
    });
    canvas.addEventListener('pointerleave', () => {
      if (kState.dragResize || kState.typedWidth) return;
      showHud(host, '', 0, 0, false);
    });
    // S657: drag & drop kolejności szafek NA RYSUNKU (elewacja SVG) — próg 8 px, długi dotyk 250 ms na telefonie,
    // wskaźnik wstawienia (linia przy sąsiedniej szafce), reorder w ciągu/strefie (reorderItem) i przeniesienie do innego ciągu (mini-plan),
    // klik na szafce → zaznaczenie i podświetlony wiersz w panelu po prawej (+scroll), hover wiersza → podświetlenie na rysunku.
    if (canvas.__ktDragBound !== true) {
      canvas.__ktDragBound = true;
      let drag = null, pressTimer = null;
      const cvSvg = () => (typeof canvas.querySelector === 'function' ? canvas.querySelector('svg') : null);
      const curSvg = () => cvSvg();
      const clearKtDrop = () => { const sv = curSvg(); if (sv) sv.querySelectorAll('.kt-drop-before,.kt-drop-after,.kt-drop-blocked,.kt-dragging').forEach((g) => g.classList.remove('kt-drop-before', 'kt-drop-after', 'kt-drop-blocked', 'kt-dragging')); host.querySelectorAll('.kt-ov-drop').forEach((g) => g.classList.remove('kt-ov-drop')); };
      const endPress = () => { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } };
      const cleanupKt = (d) => { clearKtDrop(); if (d && d.g) d.g.classList.remove('kt-dragging'); endPress(); try { if (d && canvas.releasePointerCapture && d.pointerId != null) canvas.releasePointerCapture(d.pointerId); } catch (err) {} };
      const computeKtDrop = (e, d) => {
        clearKtDrop();
        if (d.g) d.g.classList.add('kt-dragging');
        const el = document.elementFromPoint ? document.elementFromPoint(e.clientX, e.clientY) : null;
        const overItem = el && el.closest ? el.closest('.kt-item[data-kt-drag="1"]') : null;
        if (overItem && overItem !== d.g) {
          if (overItem.dataset.zone !== d.zone) { overItem.classList.add('kt-drop-blocked'); return null; }
          const r = overItem.getBoundingClientRect();
          const after = e.clientX > (r.left + r.right) / 2;
          overItem.classList.add(after ? 'kt-drop-after' : 'kt-drop-before');
          return { kind: 'item', id: overItem.dataset.ktId, after };
        }
        const ovRun = el && el.closest ? el.closest('.kt-ov-run[data-kt-run]') : null;
        if (ovRun && ovRun.dataset.ktRun && ovRun.dataset.ktRun !== d.run) { ovRun.classList.add('kt-ov-drop'); return { kind: 'run', run: ovRun.dataset.ktRun }; }
        return null;
      };
      canvas.addEventListener('pointerdown', (e) => {
        if (e.button != null && e.button !== 0) return;
        const tgt = e.target;
        if (tgt && tgt.closest && tgt.closest('[data-kt-resize]')) return; // uchwyt szerokości ma własną obsługę
        const g = tgt && tgt.closest ? tgt.closest('.kt-item[data-kt-drag="1"]') : null;
        if (!g || !g.dataset.ktId) return;
        endPress();
        drag = { g, id: g.dataset.ktId, zone: g.dataset.zone || '', run: g.dataset.run || '', x0: e.clientX, y0: e.clientY, moved: false, armed: e.pointerType !== 'touch', drop: null, pointerId: e.pointerId };
        if (e.pointerType === 'touch') pressTimer = setTimeout(() => { pressTimer = null; if (drag && drag.g === g) { drag.armed = true; try { if (canvas.setPointerCapture && e.pointerId != null) canvas.setPointerCapture(e.pointerId); } catch (err) {} } }, 250);
        else { try { if (canvas.setPointerCapture && e.pointerId != null) canvas.setPointerCapture(e.pointerId); } catch (err) {} }
        if (e.preventDefault) e.preventDefault();
      });
      canvas.addEventListener('pointermove', (e) => {
        if (!drag || (!drag.armed && !drag.moved)) return;
        if (!drag.moved) {
          if (!dragExceeded(e.clientX - drag.x0, e.clientY - drag.y0, 8)) return;
          drag.moved = true; endPress(); drag.g.classList.add('kt-dragging');
          try { if (canvas.setPointerCapture && e.pointerId != null) canvas.setPointerCapture(e.pointerId); } catch (err) {}
        }
        if (e.preventDefault) e.preventDefault();
        drag.drop = computeKtDrop(e, drag);
      });
      const finishKt = (e, cancelled) => {
        if (!drag) return;
        const d = drag; drag = null;
        cleanupKt(d);
        if (!d.moved) { if (!cancelled) { kState.selectedId = d.id; renderAll(); } return; }
        if (cancelled || !d.drop) return;
        if (d.drop.kind === 'item') { if (reorderItem(d.id, d.drop.id, d.drop.after)) renderAll(); }
        else if (d.drop.kind === 'run') { if (moveItemToRun(d.id, d.drop.run)) renderAll(); }
      };
      canvas.addEventListener('pointerup', (e) => finishKt(e, false));
      canvas.addEventListener('pointercancel', (e) => finishKt(e, true));
    }
    const svgNow = typeof canvas.querySelector === 'function' ? canvas.querySelector('svg') : null;
    if (svgNow) {
      if (kState.selectedId) { const gsel = svgNow.querySelector('.kt-item[data-kt-id="' + kState.selectedId + '"]'); if (gsel) gsel.classList.add('kt-active'); }
    }
    host.querySelectorAll('.kt-row').forEach((row) => {
      row.addEventListener('mouseenter', () => { const sv = typeof canvas.querySelector === 'function' ? canvas.querySelector('svg') : null; const g = sv ? sv.querySelector('.kt-item[data-kt-id="' + row.dataset.id + '"]') : null; if (g) g.classList.add('kt-hover'); });
      row.addEventListener('mouseleave', () => { const sv = typeof canvas.querySelector === 'function' ? canvas.querySelector('svg') : null; if (sv) sv.querySelectorAll('.kt-item.kt-hover').forEach((g) => g.classList.remove('kt-hover')); });
    });
    if (kState.selectedId) {
      const ar = host.querySelector('.kt-row[data-id="' + kState.selectedId + '"]');
      if (ar) { ar.classList.add('kt-row-active'); if (ar.scrollIntoView) { try { ar.scrollIntoView({ block: 'nearest' }); } catch (e) {} } }
    }

  }
  const sheet = host.querySelector('#kd-sheet');
  if (sheet) {
    sheet.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('button[data-sheet-act]') : null;
      if (!btn) return;
      const act = btn.dataset.sheetAct;
      const it = kState.selectedId ? run.items.find((x) => x.id === kState.selectedId) : null;
      if (!it) return;
      const tp = TYPE_MAP[it.type];
      if (act === 'collapse') { kState.sheetCollapsed = true; kState.sheetAnim = false; renderAll(); return; }
      if (act === 'expand') { kState.sheetCollapsed = false; kState.sheetAnim = true; renderAll(); return; }
      if (act === 'step') { kState.mobileStep = Number(btn.dataset.val) === 50 ? 50 : 100; renderAll(); return; }
      if (act === 'w') {
        const dir = Number(btn.dataset.d) < 0 ? -1 : 1;
        setItemDim(kState.selectedId, 'width', (Number(it.width) || tp.w) + dir * kState.mobileStep);
        renderAll();
        return;
      }
      if (act === 'doors') {
        const v = Number(btn.dataset.val) >= 2 ? 2 : 1;
        if (itemDoors(it, tp) !== v) { pushHistory(); it.doors = v; renderAll(); }
        return;
      }
      if (act === 'move') { moveItem(kState.selectedId, Number(btn.dataset.val) < 0 ? -1 : 1); return; }
      if (act === 'del') { deleteItem(kState.selectedId); return; }
    });
  }
  sidebarInput(host, 'kt-sheet-w', (el) => {
    if (!kState.selectedId) return;
    setItemDim(kState.selectedId, 'width', el.value);
    renderAll();
  });

  const list = host.querySelector('#kd-list');
  if (list) {
    list.addEventListener('click', (e) => {
      const btn = e.target.closest ? e.target.closest('button[data-act]') : null;
      if (btn) {
        const id = btn.dataset.id;
        if (btn.dataset.act === 'left') moveItem(id, -1);
        else if (btn.dataset.act === 'right') moveItem(id, 1);
        else if (btn.dataset.act === 'dup') duplicateItem(id);
        else if (btn.dataset.act === 'del') deleteItem(id);
        return;
      }
      if (e.target.closest && e.target.closest('input')) return;
      if (Date.now() < kState.suppressClickUntil) return;
      const row = e.target.closest ? e.target.closest('.kt-row') : null;
      if (row) { kState.selectedId = row.dataset.id; renderAll(); }
    });
    list.addEventListener('change', (e) => {
      const inp = e.target;
      if (inp && inp.classList && inp.classList.contains('kt-w')) {
        setItemDim(inp.dataset.id, 'width', inp.value);
        renderAll();
      }
    });
    // --- Drag & drop (HTML5, mysz) ---
    list.addEventListener('pointerdown', (e) => {
      const t = e.target;
      kState.dragBlocked = !!(t && t.closest && t.closest('input,button'));
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        if (kState.dragBlocked) return;
        const row = t.closest ? t.closest('.kt-row') : null;
        if (!row) return;
        const touch = { row, x: e.clientX, y: e.clientY, active: false, timer: null, pid: e.pointerId };
        const activate = () => {
          if (!row.isConnected) return;
          touch.active = true;
          kState.dragId = row.dataset.id; kState.dragZone = row.dataset.zone; kState.dropTarget = null;
          row.classList.add('dragging');
          kState.suppressClickUntil = Date.now() + 600;
        };
        touch.timer = setTimeout(activate, 220);
        const onMove = (ev) => {
          if (ev.pointerId !== touch.pid) return;
          if (!touch.active) {
            if (Math.abs(ev.clientX - touch.x) > 10 || Math.abs(ev.clientY - touch.y) > 10) {
              clearTimeout(touch.timer); cleanupTouch();
            }
            return;
          }
          if (ev.cancelable) ev.preventDefault();
          const tr = rowFromPoint(list, ev.clientX, ev.clientY);
          if (tr && tr.dataset.zone === kState.dragZone && tr.dataset.id !== kState.dragId) {
            const rect = tr.getBoundingClientRect();
            const after = ev.clientY > rect.top + rect.height / 2;
            kState.dropTarget = { id: tr.dataset.id, after };
            setDropMark(list, tr, after);
          } else {
            kState.dropTarget = null; clearDropMarks(list);
          }
        };
        const cleanupTouch = () => {
          clearTimeout(touch.timer);
          document.removeEventListener('pointermove', onMove, true);
          document.removeEventListener('pointerup', onUp, true);
          document.removeEventListener('pointercancel', onCancel, true);
          touch.row.classList.remove('dragging');
          clearDropMarks(list);
        };
        const onUp = (ev) => {
          if (ev.pointerId !== touch.pid) return;
          const wasActive = touch.active;
          const dt = kState.dropTarget;
          cleanupTouch();
          kState.dragId = null; kState.dragZone = null; kState.dropTarget = null;
          if (wasActive) {
            kState.suppressClickUntil = Date.now() + 400;
            if (dt && reorderItem(row.dataset.id, dt.id, dt.after)) renderAll();
          }
        };
        const onCancel = (ev) => { if (ev.pointerId === touch.pid) { cleanupTouch(); kState.dragId = null; kState.dragZone = null; kState.dropTarget = null; } };
        document.addEventListener('pointermove', onMove, true);
        document.addEventListener('pointerup', onUp, true);
        document.addEventListener('pointercancel', onCancel, true);
      }
    });
    list.addEventListener('dragstart', (e) => {
      if (kState.dragBlocked) { e.preventDefault(); return; }
      const row = e.target && e.target.closest ? e.target.closest('.kt-row') : null;
      if (!row) { e.preventDefault(); return; }
      kState.dragId = row.dataset.id; kState.dragZone = row.dataset.zone; kState.dropTarget = null;
      row.classList.add('dragging');
      try {
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', kState.dragId);
          if (e.dataTransfer.setDragImage) {
            const r = row.getBoundingClientRect();
            e.dataTransfer.setDragImage(row, Math.max(0, e.clientX - r.left), Math.max(0, e.clientY - r.top));
          }
        }
      } catch (err) {}
    });
    list.addEventListener('dragover', (e) => {
      if (!kState.dragId) {
        const dtId = (() => { try { return e.dataTransfer && e.dataTransfer.getData('text/plain'); } catch (er) { return ''; } })();
        if (!dtId) return;
        kState.dragId = dtId;
        const r0 = list.querySelector('.kt-row[data-id="' + dtId + '"]');
        kState.dragZone = r0 ? r0.dataset.zone : null;
      }
      if (!kState.dragId || !kState.dragZone) return;
      const row = rowFromPoint(list, e.clientX, e.clientY) || (e.target && e.target.closest ? e.target.closest('.kt-row') : null);
      if (!row || !list.contains(row)) { kState.dropTarget = null; clearDropMarks(list); return; }
      if (row.dataset.zone !== kState.dragZone || row.dataset.id === kState.dragId) { kState.dropTarget = null; clearDropMarks(list); return; }
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      const rect = row.getBoundingClientRect();
      const after = e.clientY > rect.top + rect.height / 2;
      kState.dropTarget = { id: row.dataset.id, after };
      setDropMark(list, row, after);
    });
    list.addEventListener('drop', (e) => {
      if (!kState.dragId) return;
      let dt = kState.dropTarget;
      if (dt) e.preventDefault();
      const srcId = kState.dragId;
      cleanupDrag(list);
      if (dt && reorderItem(srcId, dt.id, dt.after)) renderAll();
    });
    list.addEventListener('dragend', () => cleanupDrag(list));
    list.addEventListener('dragleave', (e) => {
      if (!list.contains(e.relatedTarget)) { kState.dropTarget = null; clearDropMarks(list); }
    });
  }

  const side = host.querySelector('#kd-side');
  if (side) {
    side.addEventListener('click', (e) => {
      const btn = e.target.closest ? e.target.closest('button[data-act]') : null;
      if (!btn) return;
      // S491: reset nadpisania blatu / frontu zaznaczonej szafki (pola zablokowane z plakietką).
      if (btn.dataset.act === 'blat-reset') {
        const all = ensureKitchenRuns();
        if (!all.some((r) => r.blatThicknessCustom)) return;
        pushHistory();
        all.forEach((r) => { delete r.blatThicknessCustom; applyBlatPresetToRun(r, r.blatPreset); });
        renderAll();
        return;
      }
      if (btn.dataset.act === 'front-reset') {
        const it = (run.items || []).find((x) => x.id === kState.selectedId);
        if (!it) return;
        const what = btn.dataset.front;
        const has = (what === 'style' && it.frontStyle) || (what === 'profile' && it.frontProfile) || (what === 'finish' && it.finish);
        if (!has) return;
        pushHistory();
        if (what === 'style') delete it.frontStyle;
        else if (what === 'profile') delete it.frontProfile;
        else if (what === 'finish') delete it.finish;
        renderAll();
        return;
      }
      const id = btn.dataset.id;
      if (btn.dataset.act === 'left') moveItem(id, -1);
      else if (btn.dataset.act === 'right') moveItem(id, 1);
      else if (btn.dataset.act === 'dup') duplicateItem(id);
      else if (btn.dataset.act === 'del') deleteItem(id);
      else if (btn.dataset.act === 'qwidth') {
        const w = Number(btn.dataset.w);
        if (isFinite(w) && w > 0 && resizeItemWidth(id, w, { free: true }).ok) renderAll();
      }
    });
  }
  // S232: klik na ścianę w podglądzie planu (cała kuchnia L/U) = przełączenie aktywnego ciągu.
  host.querySelectorAll('[data-kt-run]').forEach((g) => {
    g.addEventListener('click', () => {
      const rid = g.getAttribute('data-kt-run');
      const cur = ensureKitchenRun();
      if (rid && cur && rid !== cur.id && setActiveKitchenRun(rid)) {
        kState.sheetOpen = false; kState.sheetCollapsed = false; kState.sheetAnim = false;
        renderAll();
      }
    });
  });
  if (kState.selectedId) {
    const selItem = () => run.items.find((x) => x.id === kState.selectedId);
    sidebarInput(host, 'kt-sel-w', (el) => { setItemDim(kState.selectedId, 'width', el.value); renderAll(); });
    sidebarInput(host, 'kt-sel-h', (el) => { setItemDim(kState.selectedId, 'height', el.value); renderAll(); });
    sidebarInput(host, 'kt-sel-d', (el) => { setItemDim(kState.selectedId, 'depth', el.value); renderAll(); });
    sidebarInput(host, 'kt-sel-armb', (el) => {
      const it = selItem(); if (!it) return;
      const tp = TYPE_MAP[it.type];
      const v = cornerArmBOf({ armB: el.value }, tp);
      if (cornerArmBOf(it, tp) === v) return;
      pushHistory(); it.armB = v; renderAll();
    });
    // S233: mechanizm narożnej (LeMans / Magic corner / karuzela 3/4)
    sidebarInput(host, 'kt-sel-mech', (el) => {
      const it = selItem(); if (!it) return;
      const v = templates.normalizeCornerMechanism(el.value);
      if (templates.normalizeCornerMechanism(it.mech) === v) return;
      pushHistory();
      if (v === 'none') delete it.mech; else it.mech = v;
      renderAll();
    });
    // S233: ślepy narożnik — panel maskujący zamiast drzwi 680
    sidebarInput(host, 'kt-sel-mask', (el) => {
      const it = selItem(); if (!it) return;
      const v = !!el.checked;
      if ((it.mask === true) === v) return;
      pushHistory(); it.mask = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-type', (el) => { if (kState.selectedId) changeItemType(kState.selectedId, el.value); });
    sidebarInput(host, 'kt-sel-doors', (el) => {
      const it = selItem(); if (!it) return;
      const v = Math.max(0, Math.min(2, Math.round(Number(el.value) || 0)));
      if (itemDoors(it, TYPE_MAP[it.type]) === v) return;
      pushHistory(); it.doors = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-lift', (el) => {
      const it = selItem(); if (!it) return;
      const v = normalizeLift(el.value);
      if (normalizeLift(it.lift) === v) return;
      pushHistory();
      if (v) { it.lift = v; it.doors = 1; it.drawers = 0; }
      else delete it.lift;
      renderAll();
    });
    sidebarInput(host, 'kt-sel-hood', (el) => {
      const it = selItem(); if (!it) return;
      const v = !!el.checked;
      if ((it.hood !== false) === v) return;
      pushHistory(); it.hood = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-agd', (el) => {
      const it = selItem(); if (!it) return;
      const v = !!el.checked;
      if ((it.agd !== false) === v) return;
      pushHistory(); it.agd = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-agdconfig', (el) => {
      const it = selItem(); if (!it) return;
      const v = templates.normalizeTallOvenConfig(el.value);
      if (templates.normalizeTallOvenConfig(it.agdConfig) === v) return;
      pushHistory(); it.agdConfig = v; rememberAgdConfig(v); renderAll();
    });
    sidebarInput(host, 'kt-sel-oventowerdrawers', (el) => {
      const it = selItem(); if (!it) return;
      const v = Math.max(0, Math.min(2, Math.round(Number(el.value) || 0)));
      if (Math.max(0, Math.round(Number(it.drawers) || 0)) === v) return;
      pushHistory(); it.drawers = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-sink', (el) => {
      const it = selItem(); if (!it) return;
      const v = !!el.checked;
      if ((it.sinkDecor !== false) === v) return;
      pushHistory(); it.sinkDecor = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-pipes', (el) => {
      const it = selItem(); if (!it) return;
      const v = !!el.checked;
      if ((it.sinkPipes === true) === v) return;
      pushHistory(); it.sinkPipes = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-drainer', (el) => {
      const it = selItem(); if (!it) return;
      const v = !!el.checked;
      if ((it.sinkDrainer === true) === v) return;
      pushHistory(); it.sinkDrainer = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-wasteconfig', (el) => {
      const it = selItem(); if (!it) return;
      const tp = TYPE_MAP[it.type];
      const cur = templates.normalizeWasteConfig(it.wasteConfig || (tp && tp.params && tp.params.wasteConfig));
      const v = templates.normalizeWasteConfig(el.value);
      if (cur === v) return;
      pushHistory(); it.wasteConfig = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-reling', (el) => {
      const it = selItem(); if (!it) return;
      const v = !!el.checked;
      if ((it.wallReling === true) === v) return;
      pushHistory(); it.wallReling = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-sinktype', (el) => {
      const it = selItem(); if (!it) return;
      const v = normalizeSinkType(el.value);
      if (normalizeSinkType(it.sinkType) === v) return;
      pushHistory(); it.sinkType = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-sinkcolor', (el) => {
      const it = selItem(); if (!it) return;
      const v = normalizeSinkColor(el.value);
      if (normalizeSinkColor(it.sinkColor) === v) return;
      pushHistory(); it.sinkColor = v; renderAll();
    });
    sidebarInput(host, 'kt-sel-sinkdrain', (el) => {
      const it = selItem(); if (!it) return;
      const v = normalizeSinkDrainSide(el.value);
      if (normalizeSinkDrainSide(it.sinkDrainSide) === v) return;
      pushHistory(); it.sinkDrainSide = v; renderAll();
    });
  }
  sidebarInput(host, 'kt-wall', (el) => {
    if (run.wall === el.value) return;
    pushHistory();
    run.wall = el.value;
    run.alignEnd = false;
    run.wallLength = wallInnerLen(el.value);
    renderAll();
  });
  sidebarInput(host, 'kt-offset', (el) => {
    const v = clampNum(el.value, 0, 0, 20000);
    if (run.offset === v) return;
    pushHistory(); run.offset = v; renderAll();
  });
  sidebarInput(host, 'kt-upper-offset', (el) => {
    const v = clampNum(el.value, 0, 0, 20000);
    if (run.upperOffset === v) return;
    pushHistory(); run.upperOffset = v; renderAll();
  });
  sidebarInput(host, 'kt-wall-len', (el) => {
    const v = clampNum(el.value, 0, 300, 30000);
    if (run.wallLength === v) return;
    pushHistory(); run.wallLength = v; renderAll();
  });
  // S236: wyspa / półwysep — pozycja, obrót, głębokość, przedłużenie blatu, hokery, okap wyspowy.
  sidebarInput(host, 'kt-island-x', (el) => {
    const v = clampNum(el.value, 0, -20000, 20000);
    if (Number(run.x) === v) return;
    pushHistory(); run.x = v; renderAll();
  });
  sidebarInput(host, 'kt-island-z', (el) => {
    const v = clampNum(el.value, 0, -20000, 20000);
    if (Number(run.z) === v) return;
    pushHistory(); run.z = v; renderAll();
  });
  sidebarInput(host, 'kt-island-rot', (el) => {
    const v = normalizeIslandRotation(el.value);
    if (normalizeIslandRotation(run.rotation) === v) return;
    pushHistory(); run.rotation = v; renderAll();
  });
  sidebarInput(host, 'kt-island-len', (el) => {
    const v = clampNum(el.value, 0, 300, 20000);
    if (Number(run.wallLength) === v) return;
    pushHistory(); run.wallLength = v; renderAll();
  });
  sidebarInput(host, 'kt-island-depth', (el) => {
    const v = normalizeIslandDepth(el.value, ISLAND_DEFAULT_DEPTH);
    if (normalizeIslandDepth(run.islandDepth, ISLAND_DEFAULT_DEPTH) === v) return;
    pushHistory(); run.islandDepth = v; renderAll();
  });
  sidebarInput(host, 'kt-island-overhang', (el) => {
    const v = normalizeIslandOverhang(el.value);
    if (normalizeIslandOverhang(run.islandOverhang) === v) return;
    pushHistory(); run.islandOverhang = v; renderAll();
  });
  sidebarInput(host, 'kt-island-hokers', (el) => {
    const v = clampNum(el.value, 0, 0, ISLAND_HOKER_MAX);
    if (Number(run.islandHokers) === v) return;
    pushHistory(); run.islandHokers = v; renderAll();
  });
  sidebarInput(host, 'kt-island-radius', (el) => {
    const v = normalizeIslandCornerRadius(el.value);
    if (normalizeIslandCornerRadius(run.cornerRadius) === v) return;
    pushHistory(); run.cornerRadius = v; renderAll();
  });
  sidebarInput(host, 'kt-island-hood', (el) => {
    const v = !!el.checked;
    if (!!run.islandHood === v) return;
    pushHistory(); run.islandHood = v; renderAll();
  });
  sidebarInput(host, 'kt-island-hoodw', (el) => {
    const v = clampNum(el.value, 900, 600, 1200);
    if (Number(run.islandHoodWidth) === v) return;
    pushHistory(); run.islandHoodWidth = v; renderAll();
  });
  sidebarInput(host, 'kt-island-hoody', (el) => {
    const v = clampNum(el.value, 1600, 1200, 2200);
    if (Number(run.islandHoodBottom) === v) return;
    pushHistory(); run.islandHoodBottom = v; renderAll();
  });
  sidebarInput(host, 'kt-peninsula-wall', (el) => {
    const v = KITCHEN_WALLS.indexOf(el.value) >= 0 ? el.value : 'back';
    if ((run.attachWall || 'back') === v) return;
    pushHistory(); run.attachWall = v; run.wallLength = wallInnerLen(v); renderAll();
  });
  sidebarInput(host, 'kt-peninsula-off', (el) => {
    const v = clampNum(el.value, 0, 0, 30000);
    if (Number(run.offset) === v) return;
    pushHistory(); run.offset = v; renderAll();
  });
  sidebarInput(host, 'kt-ceiling', (el) => {
    const v = clampNum(el.value, 0, 1800, 4500);
    if (run.ceilingHeight === v) return;
    pushHistory(); run.ceilingHeight = v; renderAll();
  });
  sidebarInput(host, 'kt-slope-on', (el) => {
    const v = !!el.checked;
    if (!!run.slope.enabled === v) return;
    pushHistory(); run.slope.enabled = v; renderAll();
  });
  sidebarInput(host, 'kt-slope-low', (el) => {
    const v = clampNum(el.value, 0, 0, 4500);
    if (run.slope.low === v) return;
    pushHistory(); run.slope.low = v; renderAll();
  });
  sidebarInput(host, 'kt-slope-high', (el) => {
    const v = clampNum(el.value, 0, 0, 4500);
    if (run.slope.high === v) return;
    pushHistory(); run.slope.high = v; renderAll();
  });
  sidebarInput(host, 'kt-slope-start', (el) => {
    const v = clampNum(el.value, 0, 0, 30000);
    if (run.slope.start === v) return;
    pushHistory(); run.slope.start = v; renderAll();
  });
  sidebarInput(host, 'kt-slope-len', (el) => {
    const v = clampNum(el.value, 0, 0, 30000);
    if (run.slope.len === v) return;
    pushHistory(); run.slope.len = v; renderAll();
  });
  sidebarInput(host, 'kt-slope-side', (el) => {
    const v = el.value === 'right' ? 'right' : 'left';
    if (run.slope.side === v) return;
    pushHistory(); run.slope.side = v; renderAll();
  });
  sidebarInput(host, 'kt-mat-all', (el) => {
    const v = el.value;
    if (run.material === v && run.bodyMaterial === v) return;
    pushHistory();
    applyRunMaterial(v);
    try { if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange(); } catch (e) {}
    renderAll();
  });
  sidebarInput(host, 'kt-mat-top', (el) => {
    const v = el.value;
    if (run.topMaterial === v) return;
    pushHistory(); run.topMaterial = v; renderAll();
  });
  // S234: blat L/U (komplet/kawałki), preset grubości (38/40/20) i profil krawędzi — wspólne dla ciągów.
  sidebarInput(host, 'kt-blat-mode', (el) => {
    const v = normalizeBlatMode(el.value);
    const all = ensureKitchenRuns();
    if (all.every((r) => normalizeBlatMode(r.blatMode) === v)) return;
    pushHistory();
    all.forEach((r) => { r.blatMode = v; });
    renderAll();
  });
  sidebarInput(host, 'kt-blat-joint', (el) => {
    const v = el.value === 'miter' ? 'miter' : 'butt';
    const all = ensureKitchenRuns();
    if (all.every((r) => resolveBlatJoint(r) === v)) return;
    pushHistory();
    all.forEach((r) => { r.blatJoint = v; });
    renderAll();
  });
  sidebarInput(host, 'kt-blat-preset', (el) => {
    const v = normalizeBlatPreset(el.value);
    const all = ensureKitchenRuns();
    // S459: ponowny wybór TEGO SAMEGO presetu też resetuje ręczne nadpisanie grubości do grubości presetu.
    if (!blatPresetChangeNeeded(all, v)) return;
    pushHistory();
    all.forEach((r) => { applyBlatPresetToRun(r, v); delete r.blatThicknessCustom; });
    renderAll();
  });
  // S452/S459: ręczna grubość blatu (6–80 mm) nadpisuje preset; zmiana (lub ponowny wybór) presetu czyści nadpisanie.
  sidebarInput(host, 'kt-blat-thickness', (el) => {
    const raw = Number(el.value);
    if (!Number.isFinite(raw) || raw <= 0) { renderAll(); return; }
    const v = Math.max(BLAT_THICKNESS_CUSTOM_MIN, Math.min(BLAT_THICKNESS_CUSTOM_MAX, Math.round(raw)));
    const all = ensureKitchenRuns();
    if (all.every((r) => resolveTopThickness(r) === v && !!r.blatThicknessCustom)) return;
    pushHistory();
    all.forEach((r) => { r.topThickness = v; r.blatThicknessCustom = true; });
    renderAll();
  });
  sidebarInput(host, 'kt-blat-edge', (el) => {
    const v = normalizeBlatEdge(el.value);
    const all = ensureKitchenRuns();
    if (all.every((r) => normalizeBlatEdge(r.blatEdge) === v)) return;
    pushHistory();
    all.forEach((r) => { r.blatEdge = v; });
    renderAll();
  });
  // S237: fronty ciągu — styl (płaski/shaker/MDF frezowany), profil frezu, wykończenie lakierem.
  sidebarInput(host, 'kt-front-style', (el) => {
    const v = normalizeFrontStyle(el.value);
    if (normalizeFrontStyle(run.frontStyle) === v) return;
    pushHistory(); run.frontStyle = v; renderAll();
  });
  sidebarInput(host, 'kt-front-profile', (el) => {
    const v = normalizeFrontProfile(el.value);
    if (normalizeFrontProfile(run.frontProfile) === v) return;
    pushHistory(); run.frontProfile = v; renderAll();
  });
  sidebarInput(host, 'kt-finish', (el) => {
    const v = normalizeFinish(el.value);
    if (normalizeFinish(run.finish) === v) return;
    pushHistory(); run.finish = v; renderAll();
  });
  // S237/S448: fronty zaznaczonej szafki — jawne nadpisanie ('' = dziedziczy z ciągu).
  sidebarInput(host, 'kt-sel-frontstyle', (el) => {
    const it = (run.items || []).find((x) => x.id === kState.selectedId); if (!it) return;
    const raw = el.value === '' ? '' : normalizeFrontStyle(el.value);
    if (it.frontStyle && el.value !== it.frontStyle) return; // S491: aktywne nadpisanie = pole zablokowane (reset przyciskiem)
    if ((it.frontStyle || '') === raw) return;
    pushHistory();
    if (!raw) delete it.frontStyle; else it.frontStyle = raw;
    renderAll();
  });
  sidebarInput(host, 'kt-sel-frontprofile', (el) => {
    const it = (run.items || []).find((x) => x.id === kState.selectedId); if (!it) return;
    const raw = el.value === '' ? '' : normalizeFrontProfile(el.value);
    if (it.frontProfile && el.value !== it.frontProfile) return; // S491: aktywne nadpisanie = pole zablokowane (reset przyciskiem)
    if ((it.frontProfile || '') === raw) return;
    pushHistory();
    if (!raw) delete it.frontProfile; else it.frontProfile = raw;
    renderAll();
  });
  sidebarInput(host, 'kt-sel-finish', (el) => {
    const it = (run.items || []).find((x) => x.id === kState.selectedId); if (!it) return;
    const raw = el.value === '' ? '' : normalizeFinish(el.value);
    if (it.finish && el.value !== it.finish) return; // S491: aktywne nadpisanie = pole zablokowane (reset przyciskiem)
    if ((it.finish || '') === raw) return;
    pushHistory();
    if (!raw) delete it.finish; else it.finish = raw;
    renderAll();
  });
}

export const renderAll = shell.createRenderAll({
    overlayId: 'overlay-kitchen', editorId: 'kitchen-editor',
    prepare: () => {
      const run = ensureKitchenRun();
      if (!run) return false;
      if (kState.selectedId && !run.items.some((i) => i.id === kState.selectedId)) kState.selectedId = null;
      if (!kState.selectedId) { kState.sheetOpen = false; kState.sheetCollapsed = false; }
      return { run, lay: computeLayout(run) };
    },
    saveScroll: (host) => {
      const prevLeft = host.querySelector('.kd-left');
      const prevRight = host.querySelector('.kd-right');
      return { left: prevLeft ? prevLeft.scrollTop : 0, right: prevRight ? prevRight.scrollTop : 0 };
    },
    html: (c) => editorHTML(c.run, c.lay),
    beforeSwap: () => { kState.sheetAnim = false; },
    bind: (host, c) => bindEditor(host, c.run),
    restoreScroll: (host, ov, c, saved) => {
      const nl = host.querySelector('.kd-left'); if (nl) nl.scrollTop = saved.left;
      const nr = host.querySelector('.kd-right'); if (nr) nr.scrollTop = saved.right;
    },
    afterSwap: (host) => {
      if (kState.revealId) {
        const rid = kState.revealId;
        kState.revealId = null;
        if (isNarrowKitchenView()) revealAddedElement(host, rid);
      }
      // S448: każda zmiana w edytorze 2D (renderAll) zapisuje szkic projektu (także sam ciąg kuchni).
      try { if (store.hooks && typeof store.hooks.draftSoon === 'function') store.hooks.draftSoon(); } catch (e) {}
    }
  });

export function openKitchen() {
  const ov = $('overlay-kitchen');
  if (!ov) return;
  const run0 = ensureKitchenRun();
  kState.mobileAddInfo = null;
  kState.revealId = null;
  kState.mobileMore = false;
  kState.sheetOpen = false;
  kState.sheetCollapsed = false;
  kState.sheetAnim = false;
  kState.mobileStep = 100;
  if (isNarrowKitchenView()) kState.mobileTab = (run0 && run0.items && run0.items.length) ? 'draw' : 'items';
  renderAll();
  ov.classList.remove('hidden');
}

export function closeKitchen() {
  const ov = $('overlay-kitchen');
  if (ov) ov.classList.add('hidden');
}

export function initKitchen() {
  if (kState.bound) return;
  kState.bound = true;
  const ov = $('overlay-kitchen');
  if (!ov) return;
  const h = ov.querySelector('#kitchen-editor');
  if (!h) { const d = document.createElement('div'); d.id = 'kitchen-editor'; d.className = 'kitchen-editor'; ov.appendChild(d); }
  const open = (e) => { if (e && e.preventDefault) e.preventDefault(); openKitchen(); };
  const openFromTemplates = (e) => {
    const tp = $('overlay-templates'); if (tp) tp.classList.add('hidden');
    open(e);
  };
  const b1 = $('btn-kitchen'); if (b1) b1.addEventListener('click', openFromTemplates);
  const b1r = $('btn-kitchen-resume'); if (b1r) b1r.addEventListener('click', openFromTemplates);
  const b2 = $('btn-start-kuchnia');
  if (b2) b2.addEventListener('click', (e) => {
    const intro = $('overlay-intro'); if (intro) intro.classList.add('hidden');
    try { localStorage.setItem('stolarz-intro-done', '1'); } catch (er) {}
    open(e);
  });
  ov.addEventListener('click', (e) => { if (e.target === ov) closeKitchen(); });
  // Faza przechwytywania: skróty historii działają tylko przy otwartym kreatorze i nie
  // przeciekają do globalnego Ctrl+Z/Y appki (window keydown w app.js).
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('keydown', (e) => {
      if (!handleKitchenHistoryKeydown(e) && !handleKitchenKeydown(e)) return;
      if (e.preventDefault) e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    }, true);
  }
}

