// Obsługa trybu Rzut 2D: rysowanie na canvasie, pasek narzędzi, tło rysunku (import/skala/kalibracja),
// eksporty PNG/SVG/DXF, cofanie ścian i nazw. Wydzielone z app.js bez zmian zachowania (te same id/eventy).
import * as store from './store.js';
import * as plan from './plan.js';
import * as openingGeom from './plan-openings.js';
import * as windowTypes from './window-types.js';
import { planDXF } from './plan-dxf.js';
import { dxfWalls } from './plan-dxf-import.js';
import * as i18n from './i18n.js';
import * as furniturePrint from './furniture-print.js';
import { tf } from './util.js';
import { safeBaseName, downloadURL } from './svg-export.js';
import * as dimEdit from './plan-dim-edit.js'; // S685: walidacja wymiarow z rzutu
import * as planTop from './plan-top-render.js'; // S651: tryb Rzut — schemat / renderowany podkład 3D
import './plan-top-3d.js'; // S651: rejestruje renderer top (three + scene.js), tylko w przeglądarce

const $ = (id) => document.getElementById(id);
const PLAN_BG_KEY = 'stolarz_plan_bg';

export function drawPlanFull() {
  const wrap = $('plan-full'), cv = $('plan-full-canvas');
  if (!wrap || !cv) return;
  const w = Math.max(200, wrap.clientWidth), h = Math.max(150, wrap.clientHeight);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  plan.drawPlan(cv);
}

// S651: przełącznik widoku rzutu (Schemat / Renderowany) + suwak zmieszania schematu z podkładem 3D.
export function syncPlanRenderUI() {
  const render = planTop.isPlanRenderMode();
  const bs = $('plan-render-schema'), br = $('plan-render-top'), mix = $('plan-render-mix');
  if (bs) { bs.classList.toggle('active', !render); bs.setAttribute('aria-pressed', !render ? 'true' : 'false'); }
  if (br) { br.classList.toggle('active', render); br.setAttribute('aria-pressed', render ? 'true' : 'false'); }
  const mx = $('plan-render-mix'), wrap = $('plan-render-mix-wrap');
  if (mx) { mx.value = String(Math.round(planTop.getPlanRenderMix() * 100)); mx.disabled = !render; }
  if (wrap) wrap.classList.toggle('disabled', !render);
  if ($('plan-opts-icon')) $('plan-opts-icon').textContent = render ? '🖼' : '👁';
}

function syncPlanToolUI(t, kind) {
  const m = (t === 'wall' || t === 'label' || t === 'opening') ? t : 'select';
  const k = (kind === 'window' || kind === 'roof') ? kind : 'door';
  ['plan-tool-select', 'plan-tool-wall', 'plan-tool-label'].forEach((id) => {
    const b = $(id);
    if (b) b.classList.toggle('active', id === 'plan-tool-' + m);
  });
  // S687: aktywny stan narzędzia w menu + Dodaj (przycisk + pozycje Drzwi/Okno/Okno dachowe/Ściana)
  const addBtn = $('plan-add-btn');
  if (addBtn) addBtn.classList.toggle('active', m === 'opening');
  document.querySelectorAll('#plan-add-menu [data-plan-tool]').forEach((b) => {
    const bt = b.getAttribute('data-plan-tool');
    const bk = b.getAttribute('data-plan-kind') || 'door';
    const on = (bt === 'opening' && m === 'opening' && bk === k) || (bt === 'wall' && m === 'wall');
    b.classList.toggle('active', on);
    if (b.setAttribute) b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  // S215/S687: kontekstowa plakietka na płótnie - pokazuje tylko aktywne narzędzie.
  const status = $('plan-tool-status');
  if (status) {
    const key = m === 'wall' ? 'plan.tool.wall' : (m === 'label' ? 'plan.tool.label' : (m === 'opening' ? (k === 'window' ? 'plan.tool.window' : (k === 'roof' ? 'plan.tool.roof' : 'plan.tool.door')) : ''));
    status.textContent = key ? i18n.t(key) : '';
    status.classList.toggle('hidden', !key);
  }
}
export function planSetToolUI(t, kind) {
  const m = (t === 'wall' || t === 'label' || t === 'opening') ? t : 'select';
  const k = (kind === 'window' || kind === 'roof') ? kind : 'door';
  plan.setPlanTool(m, k);
  syncPlanToolUI(m, k);
  drawPlanFull();
}

const bgMsg = (key) => { const el = $('plan-bg-msg'); if (el) el.textContent = key ? i18n.t(key) : ''; };
const dxfMsg = (text) => { const el = $('plan-dxf-msg'); if (el) el.textContent = text || ''; };
let refreshOpeningPanel = null;
let refreshWallPanel = null;

export const savePlanBg = () => {
  try {
    if (store.planBg) localStorage.setItem(PLAN_BG_KEY, JSON.stringify(store.planBg));
    else localStorage.removeItem(PLAN_BG_KEY);
    return true;
  } catch (e) {
    bgMsg('plan.bg.noSpace');
    return false;
  }
};

let bgSaveTimer = null;
const savePlanBgSoon = () => { clearTimeout(bgSaveTimer); bgSaveTimer = setTimeout(() => { savePlanBg(); }, 200); };

export const syncPlanBgUI = (resetCalib) => {
  const bg = store.planBg;
  if ($('plan-bg-show')) $('plan-bg-show').checked = bg ? bg.visible !== false : false;
  if ($('plan-bg-opacity')) $('plan-bg-opacity').value = bg ? Math.round((bg.opacity != null ? bg.opacity : 0.6) * 100) : 60;
  if ($('plan-bg-rot')) $('plan-bg-rot').value = bg ? Math.round(Number(bg.rot) || 0) : 0;
  if ($('plan-bg-scale')) $('plan-bg-scale').value = bg ? (Math.round((Number(bg.scale) || 0) * 1000) / 1000) : '';
  if ($('plan-bg-name')) $('plan-bg-name').textContent = bg ? (bg.name || '') : '';
  if ($('plan-bg-del')) $('plan-bg-del').disabled = !bg;
  if (resetCalib) { plan.stopBgCalib(); if ($('plan-bg-calib')) $('plan-bg-calib').classList.remove('active'); bgMsg(''); }
};

const redrawPlanBg = () => { if (store.workMode === 'plan') drawPlanFull(); plan.redrawPlans(); };

// Odświeżenie rzutu po wczytaniu projektu (wywoływane z afterProjectLoad w app.js).
export function refreshPlanAfterLoad() {
  if (store.workMode === 'plan') { drawPlanFull(); planSetToolUI('select'); }
  syncPlanBgUI(true);
  syncPlanRenderUI();
  savePlanBg();
  plan.redrawPlans();
  if (plan.validatePlanOpeningSelection) plan.validatePlanOpeningSelection();
  if (refreshOpeningPanel) refreshOpeningPanel(true);
  if (plan.validatePlanWallSelection) plan.validatePlanWallSelection();
  if (refreshWallPanel) refreshWallPanel(true);
}

export function initPlanUI(deps) {
  deps = deps || {};
  const applyWorkMode = deps.applyWorkMode || (() => {});
  const _onRoomDirty = deps.onRoomDirty || (() => {});
  const onRoomDirty = (...a) => { planTop.invalidatePlanTopOverlay(); return _onRoomDirty(...a); };
  const _onRoomUpdate = deps.onRoomUpdate || (() => {});
  deps = Object.assign({}, deps, { onRoomUpdate: (...a) => { planTop.invalidatePlanTopOverlay(); return _onRoomUpdate(...a); } });
  syncPlanRenderUI();
  const saveDraftSoon = deps.saveDraftSoon || (() => {});
  const onRoomDimChange = deps.onRoomDimChange || (() => {}); // S685: zmiana wymiaru z rysunku rzutu

  window.addEventListener('resize', () => { if (store.workMode === 'plan') drawPlanFull(); });

  const applyPlanBgChange = (reason) => {
    syncPlanBgUI(false);
    if (reason === 'move') savePlanBgSoon(); else savePlanBg();
    redrawPlanBg();
    saveDraftSoon();
  };
  plan.setPlanBgChangeCb(applyPlanBgChange);
  plan.setPlanBgCalibMm(() => Number($('plan-bg-refmm') && $('plan-bg-refmm').value) || 1000);

  const loadPlanBgFromStorage = () => {
    try {
      const raw = localStorage.getItem(PLAN_BG_KEY);
      if (raw) { const bg = JSON.parse(raw); if (bg && bg.image) store.setPlanBg(bg); }
    } catch (e) {}
    syncPlanBgUI(true);
    redrawPlanBg();
  };

  const downscaleBgImage = (img) => {
    const MAX = 1600;
    const sw = img.naturalWidth || img.width || 1200, sh = img.naturalHeight || img.height || 800;
    const k = Math.min(1, MAX / Math.max(sw, sh));
    let w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
    let q = 0.72, data = '';
    for (let i = 0; i < 6; i++) {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const cx = cv.getContext('2d'); cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, w, h); cx.drawImage(img, 0, 0, w, h);
      data = cv.toDataURL('image/jpeg', q);
      if (data.length <= 1200000) break;
      if (i === 0) q = 0.56; else if (i === 1) q = 0.46; else if (i === 2) q = 0.36; else { w = Math.max(240, Math.round(w * 0.75)); h = Math.max(240, Math.round(h * 0.75)); q = 0.45; }
    }
    return { data, w, h };
  };

  if ($('plan-tool-bg')) $('plan-tool-bg').onclick = () => { const p = $('plan-bg-panel'); if (p) p.classList.toggle('hidden'); };
  if ($('plan-bg-close')) $('plan-bg-close').onclick = () => { const p = $('plan-bg-panel'); if (p) p.classList.add('hidden'); };
  if ($('plan-bg-choose')) $('plan-bg-choose').onclick = () => { if ($('plan-bg-file')) $('plan-bg-file').click(); };
  if ($('plan-bg-file')) $('plan-bg-file').addEventListener('change', (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        let ds;
        try { ds = downscaleBgImage(img); } catch (e) { bgMsg('plan.bg.loadErr'); return; }
        if (!ds || !ds.data || ds.data.length > 1600000) { bgMsg('plan.bg.tooBig'); return; }
        const rw = (store.room && store.room.width) || 3000, rd = (store.room && store.room.depth) || 3000;
        const fit = Math.min(rw / ds.w, rd / ds.h);
        store.setPlanBg({ image: ds.data, w: ds.w, h: ds.h, scale: Math.round(fit * 1000) / 1000, cx: 0, cz: 0, rot: 0, opacity: 0.6, visible: true, name: file.name || '' });
        syncPlanBgUI(true);
        bgMsg('');
        savePlanBg();
        redrawPlanBg();
        saveDraftSoon();
      };
      img.onerror = () => bgMsg('plan.bg.loadErr');
      img.src = fr.result;
    };
    fr.onerror = () => bgMsg('plan.bg.loadErr');
    fr.readAsDataURL(file);
    ev.target.value = '';
  });
  if ($('plan-bg-show')) $('plan-bg-show').onchange = (e) => { if (!store.planBg) return; store.patchPlanBg({ visible: e.target.checked }); applyPlanBgChange('toggle'); };
  if ($('plan-bg-opacity')) $('plan-bg-opacity').oninput = (e) => { if (!store.planBg) return; store.patchPlanBg({ opacity: Math.max(0, Math.min(1, Number(e.target.value) / 100)) }); applyPlanBgChange('move'); };
  if ($('plan-bg-rot')) $('plan-bg-rot').oninput = (e) => { if (!store.planBg) return; store.patchPlanBg({ rot: Number(e.target.value) || 0 }); applyPlanBgChange('move'); };
  if ($('plan-bg-scale')) $('plan-bg-scale').onchange = (e) => { const v = Number(e.target.value); if (!store.planBg || !(v > 0)) return; store.patchPlanBg({ scale: v }); applyPlanBgChange('scale'); };
  if ($('plan-bg-calib')) $('plan-bg-calib').onclick = () => {
    if (!store.planBg) { bgMsg('plan.bg.none'); return; }
    if (plan.isBgCalib()) { plan.stopBgCalib(); $('plan-bg-calib').classList.remove('active'); return; }
    planSetToolUI('select');
    plan.startBgCalib();
    $('plan-bg-calib').classList.add('active');
    bgMsg('plan.bg.calibOn');
  };
  if ($('plan-bg-del')) $('plan-bg-del').onclick = () => {
    store.setPlanBg(null);
    syncPlanBgUI(true);
    savePlanBg();
    redrawPlanBg();
    saveDraftSoon();
  };
  loadPlanBgFromStorage();

  // Panel zaznaczonego otworu w rzucie: pozycja w mm od początku ściany + rozmiar (szerokość, wysokość, parapet) + typ okna.
  const openingPanel = $('plan-opening-panel');
  const openingMsgEl = $('opening-msg');
  const openingWinType = $('opening-win-type');
  if (openingWinType) {
    openingWinType.innerHTML = windowTypes.WINDOW_TYPES.map((wt) => '<option value="' + wt.id + '">' + i18n.t(wt.labelKey) + '</option>').join('');
  }
  let openingMsg = '';
  let openingMsgVars = null;
  const setOpeningMsg = (key, vars) => {
    openingMsg = key || '';
    openingMsgVars = vars || null;
    if (openingMsgEl) openingMsgEl.textContent = openingMsg ? tf(openingMsg, openingMsgVars) : '';
  };
  const notifyOpeningChange = () => {
    if (store.hooks && typeof store.hooks.afterOpeningChange === 'function') store.hooks.afterOpeningChange();
    else { onRoomDirty(); if (store.workMode === 'plan') drawPlanFull(); }
  };
  const openingErrorText = (res) => {
    const code = (res && res.errors && res.errors[0]) || 'num';
    return openingGeom.OPENING_ERROR_KEYS[code] || 'opening.err.num';
  };
  const syncOpeningPanel = (force) => {
    if (!openingPanel) return;
    const o = plan.getSelectedOpening ? plan.getSelectedOpening() : null;
    if (!o) {
      openingPanel.classList.add('hidden');
      setOpeningMsg('');
      return;
    }
    openingPanel.classList.remove('hidden');
    const isWin = o.type === 'window';
    const isGarage = o.type === 'garage';
    const titleKey = isWin ? 'room.window' : (isGarage ? 'room.garage' : (o.type === 'roof' ? 'room.roofWindow' : 'room.door'));
    if ($('opening-panel-title')) $('opening-panel-title').textContent = i18n.t(titleKey);
    if ($('opening-win-type-row')) $('opening-win-type-row').classList.toggle('hidden', !isWin);
    if ($('opening-h-field')) $('opening-h-field').classList.toggle('hidden', !isWin);
    if ($('opening-sill-field')) $('opening-sill-field').classList.toggle('hidden', !isWin);
    const dims = isWin ? windowTypes.windowDims(o) : { w: openingGeom.openingWidth(o), h: isGarage ? 2200 : 2000, sill: 0 };
    if (openingWinType && isWin) openingWinType.value = windowTypes.windowTypeById(o.winType).id;
    const setField = (id, v) => {
      const el = $(id);
      if (el && (force || document.activeElement !== el)) el.value = String(Math.round(v));
    };
    setField('opening-w', dims.w);
    setField('opening-h', dims.h);
    setField('opening-sill', dims.sill);
    setField('opening-pos-mm', openingGeom.openingCenterMm(o, store.room));
    const L = openingGeom.wallLen(o.wall, store.room);
    const w = openingGeom.openingWidth(o);
    const info = $('opening-range');
    if (info) info.textContent = tf('opening.wallLen', { len: Math.round(L) }) + ' · ' + tf('opening.range', { min: Math.round(w / 2), max: Math.round(L - w / 2) });
    if (openingMsgEl) openingMsgEl.textContent = openingMsg ? tf(openingMsg, openingMsgVars) : '';
  };
  plan.setPlanOpeningSelectCb(() => { openingMsg = ''; openingMsgVars = null; syncOpeningPanel(true); });
  refreshOpeningPanel = syncOpeningPanel;
  if ($('opening-panel-close')) $('opening-panel-close').onclick = () => { plan.selectPlanOpening(null); };

  const applyOpeningSizeFromPanel = () => {
    const o = plan.getSelectedOpening();
    if (!o) return;
    const patch = { w: Number(($('opening-w') || {}).value) };
    if (o.type === 'window') {
      patch.h = Number(($('opening-h') || {}).value);
      patch.sill = Number(($('opening-sill') || {}).value);
    }
    const res = openingGeom.validateOpeningSize(o, patch, store.room, store.openings);
    if (!res.ok) {
      setOpeningMsg(openingErrorText(res));
      syncOpeningPanel(true);
      drawPlanFull();
      return;
    }
    const curCenter = openingGeom.openingCenterMm(o, store.room);
    const nextPatch = {};
    if (o.type === 'window') { nextPatch.w = res.values.w; nextPatch.h = res.values.h; nextPatch.sill = res.values.sill; }
    else nextPatch.w = res.values.w;
    if (res.center != null && Math.abs(res.center - curCenter) > 0.01) nextPatch.pos = openingGeom.posFromCenter(res.center, o.wall, store.room);
    store.pushUndo(i18n.t('opening.undoSize'));
    store.updateOpening(o.id, nextPatch);
    setOpeningMsg('');
    notifyOpeningChange();
    syncOpeningPanel(true);
  };
  ['opening-w', 'opening-h', 'opening-sill'].forEach((id) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener('change', applyOpeningSizeFromPanel);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
  });
  if (openingWinType) openingWinType.addEventListener('change', () => {
    const o = plan.getSelectedOpening();
    if (!o || o.type !== 'window') return;
    const wt = windowTypes.windowTypeById(openingWinType.value);
    const res = openingGeom.validateOpeningSize(o, { winType: wt.id, w: wt.w, h: wt.h, sill: wt.sill }, store.room, store.openings);
    if (!res.ok) {
      setOpeningMsg(openingErrorText(res));
      syncOpeningPanel(true);
      return;
    }
    const curCenter = openingGeom.openingCenterMm(o, store.room);
    const patch = { winType: wt.id, w: undefined, h: undefined, sill: undefined };
    if (res.center != null && Math.abs(res.center - curCenter) > 0.01) patch.pos = openingGeom.posFromCenter(res.center, o.wall, store.room);
    store.pushUndo(i18n.t('opening.undoType'));
    store.updateOpening(o.id, patch);
    setOpeningMsg('');
    notifyOpeningChange();
    syncOpeningPanel(true);
  });
  const posInput = $('opening-pos-mm');
  if (posInput) {
    const applyPos = () => {
      const o = plan.getSelectedOpening();
      if (!o) return;
      if (posInput.value === '') { setOpeningMsg('opening.err.num'); syncOpeningPanel(true); return; }
      const raw = Number(posInput.value);
      if (!isFinite(raw)) { setOpeningMsg('opening.err.num'); syncOpeningPanel(true); return; }
      const res = openingGeom.resolveOpeningCenter(o, raw, store.room, store.openings, { snap: false });
      if (!res.ok) {
        setOpeningMsg(res.reason === 'overlap' || res.reason === 'width' ? 'opening.err.wOverlap' : 'opening.err.num');
        syncOpeningPanel(true);
        drawPlanFull();
        return;
      }
      const cur = openingGeom.openingCenterMm(o, store.room);
      if (Math.abs(res.center - cur) > 0.01) {
        store.pushUndo(i18n.t('opening.undoMove'));
        store.updateOpening(o.id, { pos: res.pos });
        setOpeningMsg(res.clamped ? 'opening.posClamped' : '', { mm: Math.round(res.center) });
        notifyOpeningChange();
      } else {
        setOpeningMsg(res.clamped ? 'opening.posClamped' : '', { mm: Math.round(res.center) });
      }
      syncOpeningPanel(true);
      drawPlanFull();
    };
    posInput.addEventListener('change', applyPos);
    posInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); posInput.blur(); } });
  }

  // S147: panel zaznaczonej ściany w rzucie (mury działowe planWalls + 4 ściany pomieszczenia).
  const wallPanel = $('plan-wall-panel');
  const syncWallPanel = (force) => {
    if (!wallPanel) return;
    const sel = plan.getSelectedWall ? plan.getSelectedWall() : null;
    if (!sel) {
      wallPanel.classList.add('hidden');
      return;
    }
    wallPanel.classList.remove('hidden');
    const isPlan = sel.kind === 'planWall';
    if ($('wall-plan-fields')) $('wall-plan-fields').classList.toggle('hidden', !isPlan);
    if ($('wall-room-fields')) $('wall-room-fields').classList.toggle('hidden', isPlan);
    if (isPlan) {
      const w = sel.wall;
      if ($('wall-panel-title')) $('wall-panel-title').textContent = i18n.t('plan.wall.panelTitle');
      if ($('wall-len')) $('wall-len').textContent = Math.round(plan.wallLengthMm(w)) + ' mm';
      const tEl = $('wall-t'), hEl = $('wall-h');
      if (tEl && (force || document.activeElement !== tEl)) tEl.value = String(Math.round(Math.max(40, Number(w.t) || 120)));
      if (hEl && (force || document.activeElement !== hEl)) hEl.value = String(Math.round(Number(w.h) || 0));
    } else {
      const side = sel.side;
      if ($('wall-panel-title')) $('wall-panel-title').textContent = i18n.t('plan.wall.roomTitle') + ': ' + i18n.t('room.wall.' + side);
      if ($('wall-room-info')) {
        const len = Math.round(plan.roomWallLength(side, store.room));
        let info = tf('plan.wall.roomInfo', { len });
        const sl = Number(store.slope) || 0;
        if (sl > 0) info += ' · ' + tf('plan.wall.slopeInfo', { drop: Math.round(sl) });
        $('wall-room-info').textContent = info;
      }
    }
  };
  refreshWallPanel = syncWallPanel;
  plan.setPlanWallSelectCb(() => syncWallPanel(true));
  if ($('wall-panel-close')) $('wall-panel-close').onclick = () => { plan.clearPlanWallSelection(); };
  const applyWallField = (field) => {
    const sel = plan.getSelectedWall ? plan.getSelectedWall() : null;
    if (!sel || sel.kind !== 'planWall') return;
    const el = $(field === 't' ? 'wall-t' : 'wall-h');
    const raw = Number(el && el.value);
    if (!isFinite(raw) || (el && el.value === '')) { syncWallPanel(true); return; }
    const patch = field === 't' ? { t: raw } : { h: raw };
    const label = field === 't' ? 'plan.wall.undoThickness' : 'plan.wall.undoHeight';
    plan.setPlanWallProps(patch, label);
    syncWallPanel(true);
  };
  ['wall-t', 'wall-h'].forEach((id) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener('change', () => applyWallField(id === 'wall-t' ? 't' : 'h'));
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
  });
  if ($('wall-del')) $('wall-del').onclick = () => { plan.deleteSelectedWall(); };
  if ($('wall-room-open')) $('wall-room-open').onclick = () => {
    const sec = $('sec-room');
    if (sec) {
      sec.open = true;
      try { if (sec.scrollIntoView) sec.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    }
    const wc = $('wall-color');
    if (wc && wc.focus) { try { wc.focus(); } catch (e) {} }
  };

  // Interakcja na kanwach rzutu (mały plan w oknie + pełnoekranowy).
  // S685: edycja wymiaru pomieszczenia z rysunku rzutu (klik w cyfre wymiaru -> input type-to-set, Enter zatwierdza, Esc anuluje).
  const dimInput = $('plan-dim-input');
  let dimPending = null;
  const hideDimInput = () => {
    if (dimInput) { dimInput.classList.add('hidden'); dimInput.value = ''; dimInput.classList.remove('invalid'); dimInput.setAttribute('aria-invalid', 'false'); }
    dimPending = null;
  };
  const showDimInput = (info) => {
    if (!dimInput || !info) return;
    const axis = info.axis === 'depth' ? 'depth' : 'width';
    dimPending = { axis, canvas: info.canvas };
    dimInput.value = String(Math.round(Number(info.value) || 0));
    dimInput.placeholder = i18n.t('plan.dimEditHint');
    dimInput.title = i18n.t('plan.dimEditHint') + ' (' + dimEdit.roomDimHint(axis) + ')';
    dimInput.setAttribute('aria-label', i18n.t('plan.dimEditAria') + ': ' + i18n.t(axis === 'width' ? 'plan.dimWidth' : 'plan.dimDepth'));
    dimInput.classList.remove('invalid');
    dimInput.setAttribute('aria-invalid', 'false');
    const wrap = $('plan-full');
    if (wrap && wrap.getBoundingClientRect && info.clientX != null) {
      const wr = wrap.getBoundingClientRect();
      const w = Math.max(84, Math.min(120, wr.width - 16));
      const lx = info.clientX - wr.left, ly = info.clientY - wr.top;
      dimInput.style.left = Math.round(Math.max(8, Math.min(Math.max(8, wr.width - w - 8), lx - w / 2))) + 'px';
      dimInput.style.top = Math.round(Math.max(8, Math.min(Math.max(8, wr.height - 48), ly - 46))) + 'px';
    }
    dimInput.classList.remove('hidden');
    try { dimInput.focus(); if (dimInput.select) dimInput.select(); } catch (e) {}
  };
  if (dimInput) {
    dimInput.addEventListener('input', () => { dimInput.classList.remove('invalid'); dimInput.setAttribute('aria-invalid', 'false'); });
    dimInput.addEventListener('blur', () => { hideDimInput(); });
    dimInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const pending = dimPending;
        if (!pending) { hideDimInput(); return; }
        const res = dimEdit.parseRoomDimInput(dimInput.value, pending.axis);
        if (!res.ok) { dimInput.classList.add('invalid'); dimInput.setAttribute('aria-invalid', 'true'); dimInput.title = i18n.t(res.key) + ' (' + dimEdit.roomDimHint(pending.axis) + ')'; return; }
        hideDimInput();
        onRoomDimChange(pending.axis, res.value);
        drawPlanFull();
        plan.redrawPlans();
        return;
      }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hideDimInput(); }
    });
  }
  plan.setPlanDimEditCb(showDimInput);
  plan.initPlan($('plan-canvas'), () => { onRoomDirty(); if (store.workMode === 'plan') drawPlanFull(); syncOpeningPanel(); syncWallPanel(); });
  plan.initPlan($('plan-full-canvas'), () => { onRoomDirty(); syncOpeningPanel(); syncWallPanel(); });
  // S253: przyciski zoomu rzutu (44 px, dolny róg na telefonie) + reset widoku.
  // S686: przyciski +/- usunięte (zoom: pinch/kółko/klawisze); zostaje sam reset/wyśrodkowanie.
  if ($('plan-zoom-reset')) $('plan-zoom-reset').onclick = () => { plan.resetPlanView(); };

  $('btn-plan').onclick = () => applyWorkMode('plan');
  // S184: w Rzucie pobieranie/import/druk pod jednym przyciskiem "Plik".
  const planFileBtn = $('plan-file-btn'), planFileMenu = $('plan-file-menu');
  if (planFileBtn && planFileMenu) {
    planFileBtn.onclick = (e) => {
      e.stopPropagation();
      const open = planFileMenu.classList.toggle('hidden') === false;
      planFileBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    planFileMenu.addEventListener('click', (e) => {
      if (e.target.closest('button')) { planFileMenu.classList.add('hidden'); planFileBtn.setAttribute('aria-expanded', 'false'); }
    });
    document.addEventListener('click', (e) => {
      if (planFileMenu.classList.contains('detached')) return;
      if (!e.target.closest('#plan-file-menu') && !e.target.closest('#plan-file-btn')) {
        planFileMenu.classList.add('hidden'); planFileBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }
  // S185: w Rzucie opcje widoku (siatka/wymiary/tło) pod przyciskiem "Widok" w górnym pasku.
  const planOptsBtn = $('plan-opts-btn'), planOptsMenu = $('plan-opts-menu');
  if (planOptsBtn && planOptsMenu) {
    planOptsBtn.onclick = (e) => {
      e.stopPropagation();
      const open = planOptsMenu.classList.toggle('hidden') === false;
      planOptsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    planOptsMenu.addEventListener('click', (e) => {
      if (e.target.closest('button')) { planOptsMenu.classList.add('hidden'); planOptsBtn.setAttribute('aria-expanded', 'false'); }
    });
    document.addEventListener('click', (e) => {
      if (planOptsMenu.classList.contains('detached')) return;
      if (!e.target.closest('#plan-opts-menu') && !e.target.closest('#plan-opts-btn')) {
        planOptsMenu.classList.add('hidden'); planOptsBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }
  plan.setPlanToolChangeCb((tool, kind) => { syncPlanToolUI(tool, kind); }); // S687: po wstawieniu otworu wróć do Zaznacz (aktywny stan)
  // S687: menu + Dodaj w pasku rzutu (Drzwi / Okno / Okno dachowe / Ściana)
  const planAddBtn = $('plan-add-btn'), planAddMenu = $('plan-add-menu');
  if (planAddBtn && planAddMenu) {
    const closeAddMenu = () => { planAddMenu.classList.add('hidden'); planAddBtn.setAttribute('aria-expanded', 'false'); };
    planAddBtn.onclick = (e) => {
      e.stopPropagation();
      const open = planAddMenu.classList.toggle('hidden') === false;
      planAddBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    planAddMenu.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-plan-tool]');
      if (!b) return;
      const tool = b.getAttribute('data-plan-tool');
      const kind = b.getAttribute('data-plan-kind') || 'door';
      closeAddMenu();
      planSetToolUI(tool === 'wall' ? 'wall' : 'opening', kind);
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#plan-add-menu') && !e.target.closest('#plan-add-btn')) closeAddMenu();
    });
  }
  if ($('plan-tool-select')) $('plan-tool-select').onclick = () => planSetToolUI('select');
  if ($('plan-tool-wall')) $('plan-tool-wall').onclick = () => planSetToolUI('wall');
  if ($('plan-tool-label')) $('plan-tool-label').onclick = () => planSetToolUI('label');
  if ($('plan-wall-thick')) $('plan-wall-thick').onchange = (e) => { plan.setWallThickness(e.target.value); };
  if ($('btn-plan-svg')) $('btn-plan-svg').onclick = () => {
    const safe = safeBaseName(store.state && store.state.name, '_rzut', 'rzut');
    store.download(safe + '.svg', plan.exportSVGString(), 'image/svg+xml;charset=utf-8');
  };
  if ($('btn-plan-dxf')) $('btn-plan-dxf').onclick = () => {
    const safe = safeBaseName(store.state && store.state.name, '_rzut', 'rzut');
    store.download(safe + '.dxf', planDXF(), 'application/dxf');
  };
  if ($('btn-plan-dxf-import')) $('btn-plan-dxf-import').onclick = () => { if ($('plan-dxf-file')) $('plan-dxf-file').click(); };
  if ($('plan-dxf-file')) $('plan-dxf-file').addEventListener('change', (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const fr = new FileReader();
    fr.onload = () => {
      let res = null;
      try { res = dxfWalls(String(fr.result || ''), { thickness: Number(($('plan-wall-thick') || {}).value) || 120 }); } catch (e) { res = null; }
      if (!res) { dxfMsg(i18n.t('plan.dxfImport.err')); return; }
      if (!res.walls || !res.walls.length) { dxfMsg(i18n.t('plan.dxfImport.empty')); return; }
      store.pushUndo(i18n.t('plan.undoWall'));
      res.walls.forEach((w) => store.addPlanWall(w));
      dxfMsg(i18n.t('plan.dxfImport.ok').replace('{n}', String(res.walls.length)));
      if (deps.onRoomUpdate) deps.onRoomUpdate();
      drawPlanFull();
      plan.redrawPlans();
      saveDraftSoon();
    };
    fr.onerror = () => dxfMsg(i18n.t('plan.dxfImport.err'));
    fr.readAsText(file);
    ev.target.value = '';
  });
  if ($('btn-plan-print')) $('btn-plan-print').onclick = () => {
    let w = null;
    try { w = window.open('', '_blank'); } catch (e) {}
    if (!w) { alert(i18n.t('plan.popupBlocked')); return; }
    // S220b: przy jednym meblu (bez urzadzonego pokoju) drukujemy rysunek mebla, nie plan pomieszczenia.
    const one = furniturePrint.singleFurnitureProject((store.state && store.state.elements) || [], (store.state && store.state.groups) || []);
    if (one) {
      const html = furniturePrint.buildFurniturePrintHTML(one, { lang: i18n.getLang() });
      w.document.open();
      w.document.write(html);
      w.document.close();
      setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 400);
      return;
    }
    const title = ((store.state && store.state.name) || i18n.t('plan.printTitle')).replace(/[<>&]/g, '');
    let svg = '';
    try { svg = plan.exportSVGString({ print: true }); } catch (e) { svg = ''; }
    w.document.open();
    w.document.write('<!doctype html><html lang="' + i18n.getLang() + '"><head><meta charset="utf-8"><title>' + title + '</title><style>@page{size:A4 landscape;margin:10mm}html,body{margin:0;padding:0}body{font-family:Arial,Helvetica,sans-serif;color:#111;background:#fff}h1{font-size:16px;margin:4mm 6mm 2mm}svg{display:block;width:auto;height:auto;max-width:100%;max-height:170mm;margin:0 auto;break-inside:avoid;page-break-inside:avoid}button{margin:8px 6mm;padding:6px 12px;font-size:13px}@media print{button{display:none}}</style></head><body><button onclick="window.print()">🖨 ' + i18n.t('plan.print') + '</button><h1>' + title + ' — ' + i18n.t('plan.printTitle') + '</h1>' + svg + '</body></html>');
    w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 400);
  };
  if ($('plan-dims-toggle')) $('plan-dims-toggle').onclick = () => { const b = $('plan-dims-toggle'); b.classList.toggle('active'); plan.setPlanDims(b.classList.contains('active')); };
  if ($('plan-grid-toggle')) $('plan-grid-toggle').onclick = () => { const b = $('plan-grid-toggle'); b.classList.toggle('active'); plan.setPlanGrid(b.classList.contains('active')); };
  // S651: Schemat <-> Renderowany (podkład z tej samej sceny 3D). Przełączenie unieważnia tylko podkład,
  // schemat 2D rysuje się dalej z plan-render (na wierzchu, z kryciem z suwaka).
  const applyPlanViewMode = (m) => {
    planTop.setPlanRenderMode(m);
    syncPlanRenderUI();
    if (store.workMode === 'plan') drawPlanFull();
    plan.redrawPlans();
  };
  if ($('plan-render-schema')) $('plan-render-schema').onclick = () => applyPlanViewMode('schema');
  if ($('plan-render-top')) $('plan-render-top').onclick = () => applyPlanViewMode('render');
  if ($('plan-render-mix')) {
    const onMix = () => { planTop.setPlanRenderMix((Number($('plan-render-mix').value) || 0) / 100); if (store.workMode === 'plan') drawPlanFull(); plan.redrawPlans(); };
    $('plan-render-mix').addEventListener('input', onMix);
    $('plan-render-mix').addEventListener('change', onMix);
  }
  if ($('btn-plan-png')) $('btn-plan-png').onclick = async () => {
    const safe = safeBaseName(store.state && store.state.name, '_rzut', 'rzut');
    let url = '';
    try { url = await plan.exportPNGDataURL(2400); } catch (e) { url = ''; }
    if (!url) return;
    downloadURL(url, safe + '.png');
  };
  if ($('plan-walls-clear')) $('plan-walls-clear').onclick = () => {
    if (!(store.planWalls || []).length) return;
    store.pushUndo(i18n.t('plan.clearWalls'));
    store.clearPlanWalls();
    if (deps.onRoomUpdate) deps.onRoomUpdate();
    drawPlanFull();
    saveDraftSoon();
  };
  // S185: w Rzucie jest jedno cofanie — wspólny przycisk Cofnij w górnym pasku (historia store).
}
