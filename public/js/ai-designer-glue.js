import * as store from './store.js';
import * as scene from './scene.js';
import * as kitchen from './kitchen.js';
import * as decorations from './decorations.js';
import * as templates from './templates.js';
import * as drc from './drc.js';
import * as i18n from './i18n.js';
import { showBusy, hideBusy } from './busy.js';
import * as THREE from 'three';
import { ROOM_PRESETS, ROOM_OPENINGS } from './rooms-data.js';

export function createAiDesignerGlue(ctx) {
  const $ = store.$;
  const closeFileMenu = ctx.closeFileMenu;
  const afterStateChange = ctx.afterStateChange;
  const placeDecoration = ctx.placeDecoration;
  const placeFurniture = ctx.placeFurniture;
  let photoQuote = null, photoQuoteUI = null, photoQuotePromise = null;
  let aiDesigner = null, aiDesignerUI = null, aiDesignerPromise = null;
  let aiDesignUndoSnapshot = null;
function bindPhotoQuote() {
  const b = $('btn-photo-quote');
  if (!b) return;
  b.onclick = async () => {
    closeFileMenu();
    showBusy(i18n.t('busy.loading'), { delay: 150 });
    try {
      await ensurePhotoQuote();
      hideBusy();
      photoQuoteUI.open();
    } catch (err) {
      hideBusy();
      alert(i18n.t('pq.loadError'));
    }
  };
}
function ensurePhotoQuote() {
  if (photoQuoteUI) return Promise.resolve();
  if (!photoQuotePromise) {
    photoQuotePromise = Promise.all([import('./photo-quote.js'), import('./photo-quote-ui.js')])
      .then(([pq, ui]) => { photoQuote = pq; photoQuoteUI = ui; initPhotoQuote(); })
      .catch((err) => { photoQuotePromise = null; throw err; });
  }
  return photoQuotePromise;
}
function initPhotoQuote() {
  if (!photoQuoteUI) return;
  photoQuoteUI.init({
    getMaterials: () => (store.state && store.state.materials) || [],
    onInsertProject: (modules, opts) => {
      const o = opts || {};
      const mats = (store.state && store.state.materials) || [];
      const bodyId = mats.some((m) => m.id === o.materialId)
        ? o.materialId
        : ((mats.find((m) => m.id === 'm-white18') || mats[0] || {}).id || null);
      const oldRun = store.state && store.state.kitchenRun;
      const topId = oldRun && oldRun.topMaterial && mats.some((m) => m.id === oldRun.topMaterial)
        ? oldRun.topMaterial
        : ((mats.find((m) => m.id === 'm-sonoma18') || mats.find((m) => m.kind === 'wood') || mats[0] || {}).id || null);
      const built = photoQuote.modulesToKitchenRun(modules, {
        wallWidthMm: o.wallWidthMm,
        ceilingHeight: (store.room && store.room.height) || 2500,
        bodyMaterial: bodyId,
        topMaterial: topId
      });
      const res = kitchen.insertKitchenIntoProject({ run: built.run });
      if (afterStateChange) afterStateChange();
      if (scene.frameRoom) scene.frameRoom();
      return { groups: res.groups, elements: res.elements, skipped: built.skipped };
    }
  });
}

// ── Zaprojektuj wnętrze (AI) — Etap 1: prompt -> rozmieszczenie mebli w pokoju ─────────────
function bindAiDesigner() {
  const b = $('btn-ai-designer');
  if (!b) return;
  b.onclick = async () => {
    closeFileMenu();
    showBusy(i18n.t('busy.loading'), { delay: 150 });
    try {
      await ensureAiDesigner();
      hideBusy();
      aiDesignerUI.open();
    } catch (err) {
      hideBusy();
      alert(i18n.t('ad.loadError'));
    }
  };
}
function ensureAiDesigner() {
  if (aiDesignerUI) return Promise.resolve();
  if (!aiDesignerPromise) {
    aiDesignerPromise = Promise.all([import('./ai-designer.js'), import('./ai-designer-ui.js')])
      .then(([ad, ui]) => { aiDesigner = ad; aiDesignerUI = ui; initAiDesigner(); })
      .catch((err) => { aiDesignerPromise = null; throw err; });
  }
  return aiDesignerPromise;
}
function initAiDesigner() {
  if (!aiDesignerUI) return;
  aiDesignerUI.init({
    getTargets: () => [{ id: 'current', label: i18n.t('ad.target.current') }].concat(
      ROOM_PRESETS.map((p) => ({ id: 'preset:' + p.name, label: p.name + ' — ' + (p.w / 1000) + ' × ' + (p.d / 1000) + ' m' }))
    ),
    getTargetContext: (targetId) => designerTargetContext(String(targetId || 'current')),
    onApply: (payload) => applyAiDesign(payload)
  });
}
function collectDesignerObstacles() {
  const out = [];
  if (!store.state || !Array.isArray(store.state.elements)) return out;
  const els = store.state.elements;
  const seen = new Set();
  (store.state.groups || []).forEach((g) => {
    const box = new THREE.Box3();
    let any = false;
    (g.memberIds || []).forEach((id) => {
      if (seen.has(id)) return;
      seen.add(id);
      const b = scene.elementWorldBox ? scene.elementWorldBox(id) : null;
      if (b && !b.isEmpty()) { box.union(b); any = true; }
    });
    if (any && !box.isEmpty()) {
      out.push({ name: g.name || (g.assembly && g.assembly.kind) || 'meble', x1: box.min.x, z1: box.min.z, x2: box.max.x, z2: box.max.z, y0: box.min.y, y1: box.max.y });
    }
  });
  els.forEach((el) => {
    if (seen.has(el.id)) return;
    if (el.type !== 'model' && el.type !== 'appliance') return;
    if (el.flat || el.hanging) return;
    const b = scene.elementWorldBox ? scene.elementWorldBox(el.id) : null;
    if (b && !b.isEmpty()) out.push({ name: el.name || el.model || el.appliance || 'dekoracja', x1: b.min.x, z1: b.min.z, x2: b.max.x, z2: b.max.z, y0: b.min.y, y1: b.max.y });
  });
  return out;
}
function designerTargetContext(targetId) {
  if (targetId.indexOf('preset:') === 0) {
    const name = targetId.slice(7);
    const p = ROOM_PRESETS.find((x) => x.name === name);
    if (!p) return null;
    const openings = (ROOM_OPENINGS[p.name] || []).map((o) => Object.assign({}, o));
    return { targetLabel: p.name, isPreset: true, obstacles: [], room: { width: p.w, depth: p.d, height: p.h, slope: p.slope || 0, openings, obstacles: [] } };
  }
  const obstacles = collectDesignerObstacles();
  const openings = (store.openings || []).map((o) => Object.assign({}, o));
  const r = store.room || { width: 3000, depth: 4000, height: 2500 };
  return { targetLabel: i18n.t('ad.target.current'), isPreset: false, obstacles, room: { width: r.width, depth: r.depth, height: r.height, slope: store.slope || 0, openings, obstacles } };
}
function resolveDesignerMaterial(hint) {
  if (!hint) return null;
  const mats = (store.state && store.state.materials) || [];
  const h = String(hint).toLowerCase().trim();
  if (!h) return null;
  let m = mats.find((x) => String(x.id || '').toLowerCase() === h);
  if (m) return m.id;
  m = mats.find((x) => x.name && h.length >= 3 && (x.name.toLowerCase().includes(h) || h.includes(x.name.toLowerCase())));
  if (m) return m.id;
  const keys = [
    ['oak', 'm-oak'], ['dab', 'm-oak'], ['dąb', 'm-oak'], ['walnut', 'm-walnut'], ['orzech', 'm-walnut'],
    ['sonoma', 'm-sonoma'], ['white', 'm-white'], ['bial', 'm-white'], ['biał', 'm-white'],
    ['black', 'm-black'], ['czarn', 'm-black'], ['grey', 'm-grey'], ['gray', 'm-grey'], ['szar', 'm-grey'],
    ['ash', 'm-ash'], ['jesion', 'm-ash'], ['pine', 'm-pine'], ['sosn', 'm-pine'], ['beech', 'm-beech'], ['buk', 'm-beech']
  ];
  for (const [k, pref] of keys) {
    if (h.indexOf(k) >= 0) {
      const hit = mats.find((x) => String(x.id || '').indexOf(pref) === 0);
      if (hit) return hit.id;
    }
  }
  return null;
}
// Cofnięcie z obsługą pełnego snapshotu (pokój + otwory + styl) dla operacji AI na przykładzie.
function appUndo() {
  const pending = aiDesignUndoSnapshot;
  if (pending && store.undoStack.length === pending.depth) {
    aiDesignUndoSnapshot = null;
    store.undo();
    try {
      store.applyProjectData(pending.snapshot);
      store.setSelectedId(null);
      store.setMultiSelect([]);
      const restoreUi = ctx.getDesignerRestoreUi ? ctx.getDesignerRestoreUi() : null;
      if (typeof restoreUi === 'function') restoreUi();
      afterStateChange();
      scene.updateRoom();
      if (scene.frameRoom) scene.frameRoom();
      if (store.clearRedo) store.clearRedo(); else if (store.redoStack) store.redoStack.length = 0;
      store.updateUndoButtons();
    } catch (e) {}
    return;
  }
  aiDesignUndoSnapshot = null;
  store.undo();
}
function applyAiDesign(payload) {
  if (!payload || !Array.isArray(payload.placed) || !payload.placed.length) return { error: 'no_items' };
  const snapshot = JSON.parse(JSON.stringify(store.serializeProject()));
  aiDesignUndoSnapshot = null;
  let inserted = 0;
  try {
    store.pushUndo(i18n.t('ad.undoLabel'));
    const targetId = String(payload.targetId || 'current');
    const presetLoader = ctx.getDesignerPresetLoader ? ctx.getDesignerPresetLoader() : null;
    if (targetId.indexOf('preset:') === 0 && typeof presetLoader === 'function') {
      presetLoader(targetId.slice(7));
    }
    const groupsBefore = (store.state.groups || []).length;
    let elementsBefore = (store.state.elements || []).length;
    const failed = [];
    const failedIds = new Set();
    payload.placed.forEach((it) => {
      const i = it.index;
      try {
        const x = Math.round(Number(it.x) || 0), z = Math.round(Number(it.z) || 0), ry = Number(it.ry) || 0;
        const y = Number(it.y) || 0;
        if (it.dec) {
          const dec = decorations.decorationById(it.dec);
          if (!dec) throw new Error('unknown_decoration');
          const entry = aiDesigner.catalogEntry(it.dec);
          const over = {};
          if (entry && entry.flat) { over.w = it.width; }
          else if (entry && entry.resize) { over.w = it.width; over.h = it.height; over.d = it.depth; }
          placeDecoration(it.dec, x, z, ry, y, over);
        } else if (it.kind) {
          if (!templates.getTemplate(it.kind)) throw new Error('unknown_kind');
          const matId = resolveDesignerMaterial(it.material);
          placeFurniture(it.kind, x, z, ry, matId, y, { width: it.width, height: it.height, depth: it.depth });
        } else {
          throw new Error('invalid_item');
        }
        inserted++;
      } catch (e) {
        failedIds.add(i);
        failed.push({ index: i, kind: it.kind, dec: it.dec, namePl: it.namePl, nameEn: it.nameEn, reason: 'invalid' });
      }
    });
    if (!inserted) throw new Error('nothing_inserted');
    store.setSelectedId(null);
    store.setMultiSelect([]);
    afterStateChange();
    if (scene.frameRoom) scene.frameRoom();
    let drcInfo = null;
    try {
      const issues = drc.runDRC();
      if (Array.isArray(issues)) drcInfo = { warnings: issues.length, sample: issues.slice(0, 5).map((q) => q.text || '') };
    } catch (e) {}
    const groupsAdded = Math.max(0, (store.state.groups || []).length - groupsBefore);
    if (targetId.indexOf('preset:') === 0) aiDesignUndoSnapshot = { snapshot, depth: store.undoStack.length };
    return { inserted, groups: groupsAdded, elements: store.state.elements.length, skipped: failed, failedIds, drc: drcInfo };
  } catch (err) {
    try {
      store.applyProjectData(snapshot);
      store.setSelectedId(null);
      store.setMultiSelect([]);
      afterStateChange();
      scene.updateRoom();
      if (scene.frameRoom) scene.frameRoom();
      if (snapshot.room) {
        if ($('room-w')) $('room-w').value = snapshot.room.width;
        if ($('room-h')) $('room-h').value = snapshot.room.height;
        if ($('room-d')) $('room-d').value = snapshot.room.depth;
      }
      if ($('slope')) $('slope').value = snapshot.slope || 0;
      if ($('slope-angle')) $('slope-angle').value = snapshot.slopeAngle || 40;
      if (scene.updateGrid) scene.updateGrid();
    } catch (e) {}
    return { error: String((err && err.message) || err) };
  }
}
  return { bindPhotoQuote, bindAiDesigner, appUndo };
}
