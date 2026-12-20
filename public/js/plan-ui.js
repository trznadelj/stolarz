// Obsługa trybu Rzut 2D: rysowanie na canvasie, pasek narzędzi, tło rysunku (import/skala/kalibracja),
// eksporty PNG/SVG/DXF, cofanie ścian i nazw. Wydzielone z app.js bez zmian zachowania (te same id/eventy).
import * as store from './store.js';
import * as plan from './plan.js';
import { planDXF } from './plan-dxf.js';
import { dxfWalls } from './plan-dxf-import.js';
import * as i18n from './i18n.js';

const $ = (id) => document.getElementById(id);
const PLAN_BG_KEY = 'stolarz_plan_bg';

export function drawPlanFull() {
  const wrap = $('plan-full'), cv = $('plan-full-canvas');
  if (!wrap || !cv) return;
  const w = Math.max(200, wrap.clientWidth), h = Math.max(150, wrap.clientHeight);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  plan.drawPlan(cv);
}

export function planSetToolUI(t) {
  const m = (t === 'wall' || t === 'label') ? t : 'select';
  plan.setPlanTool(m);
  ['plan-tool-select', 'plan-tool-wall', 'plan-tool-label'].forEach((id) => {
    const b = $(id);
    if (b) b.classList.toggle('active', id === 'plan-tool-' + m);
  });
  drawPlanFull();
}

const bgMsg = (key) => { const el = $('plan-bg-msg'); if (el) el.textContent = key ? i18n.t(key) : ''; };
const dxfMsg = (text) => { const el = $('plan-dxf-msg'); if (el) el.textContent = text || ''; };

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
  savePlanBg();
  plan.redrawPlans();
}

export function initPlanUI(deps) {
  deps = deps || {};
  const applyWorkMode = deps.applyWorkMode || (() => {});
  const onRoomDirty = deps.onRoomDirty || (() => {});
  const saveDraftSoon = deps.saveDraftSoon || (() => {});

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

  // Interakcja na kanwach rzutu (mały plan w oknie + pełnoekranowy).
  plan.initPlan($('plan-canvas'), () => { onRoomDirty(); if (store.workMode === 'plan') drawPlanFull(); });
  plan.initPlan($('plan-full-canvas'), () => { onRoomDirty(); });

  $('btn-plan').onclick = () => applyWorkMode('plan');
  if ($('plan-tool-select')) $('plan-tool-select').onclick = () => planSetToolUI('select');
  if ($('plan-tool-wall')) $('plan-tool-wall').onclick = () => planSetToolUI('wall');
  if ($('plan-tool-label')) $('plan-tool-label').onclick = () => planSetToolUI('label');
  if ($('plan-wall-thick')) $('plan-wall-thick').onchange = (e) => { plan.setWallThickness(e.target.value); };
  if ($('btn-plan-svg')) $('btn-plan-svg').onclick = () => {
    const raw = (store.state && store.state.name) || 'rzut';
    const safe = raw.replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '_') || 'rzut';
    store.download(safe + '_rzut.svg', plan.exportSVGString(), 'image/svg+xml;charset=utf-8');
  };
  if ($('btn-plan-dxf')) $('btn-plan-dxf').onclick = () => {
    const raw = (store.state && store.state.name) || 'rzut';
    const safe = raw.replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '_') || 'rzut';
    store.download(safe + '_rzut.dxf', planDXF(), 'application/dxf');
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
    const title = ((store.state && store.state.name) || i18n.t('plan.printTitle')).replace(/[<>&]/g, '');
    let svg = '';
    try { svg = plan.exportSVGString(); } catch (e) { svg = ''; }
    w.document.open();
    w.document.write('<!doctype html><html lang="' + i18n.getLang() + '"><head><meta charset="utf-8"><title>' + title + '</title><style>@page{size:A4 landscape;margin:10mm}body{font-family:Arial,Helvetica,sans-serif;margin:12mm;color:#111}h1{font-size:16px;margin:0 0 8px}svg{width:100%;height:auto;display:block}button{margin-bottom:8px;padding:6px 12px;font-size:13px}@media print{button{display:none}}</style></head><body><button onclick="window.print()">🖨 ' + i18n.t('plan.print') + '</button><h1>' + title + ' — ' + i18n.t('plan.printTitle') + '</h1>' + svg + '</body></html>');
    w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 400);
  };
  if ($('plan-dims-toggle')) $('plan-dims-toggle').onclick = () => { const b = $('plan-dims-toggle'); b.classList.toggle('active'); plan.setPlanDims(b.classList.contains('active')); };
  if ($('plan-grid-toggle')) $('plan-grid-toggle').onclick = () => { const b = $('plan-grid-toggle'); b.classList.toggle('active'); plan.setPlanGrid(b.classList.contains('active')); };
  if ($('btn-plan-png')) $('btn-plan-png').onclick = async () => {
    const raw = (store.state && store.state.name) || 'rzut';
    const safe = raw.replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '_') || 'rzut';
    let url = '';
    try { url = await plan.exportPNGDataURL(2400); } catch (e) { url = ''; }
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = safe + '_rzut.png';
    document.body.appendChild(a); a.click(); a.remove();
  };
  if ($('plan-walls-clear')) $('plan-walls-clear').onclick = () => {
    store.clearPlanWalls();
    if (deps.onRoomUpdate) deps.onRoomUpdate();
    drawPlanFull();
    saveDraftSoon();
  };
  if ($('plan-wall-undo')) $('plan-wall-undo').onclick = () => {
    if (!store.removeLastPlanWall()) return;
    if (deps.onRoomUpdate) deps.onRoomUpdate();
    drawPlanFull();
    saveDraftSoon();
  };
  if ($('plan-label-undo')) $('plan-label-undo').onclick = () => {
    if (!store.removeLastPlanLabel()) return;
    drawPlanFull();
    saveDraftSoon();
  };
}
