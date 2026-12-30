import * as store from './store.js';
import * as scene from './scene.js';
import * as i18n from './i18n.js';
import { buildShapePoly, normalizeShapeKind, shapeFields, shapePreviewPoints, SHAPE_DEFAULTS } from './panel-offset.js';
const $ = store.$;

// S336: „Dodaj → Płyta” - mały dialog z wymiarami (W/S/G, domyślnie 600×400×18) i przewidywalne miejsce.
// Nowa płyta staje obok zaznaczenia (po prawej), a bez zaznaczenia - w środku widoku, na podłodze.
// S359: wybór kształtu (Prostokąt | Trójkąt | Trapez pod skos | Narożnik wycięty) + podgląd; kształty tworzą el.poly (S357).
const DEFAULT_DIMS = { width: 600, height: 400, thickness: 18 };
// S398: szybki element „Półka” (prosta płyta-półka): domyślnie 564×500×18, wymiary można zmienić w propsach.
export const SHELF_DIMS = { width: 564, height: 500, thickness: 18 };

function placeNewPanel(el) {
  const w = Number(el.width) || 600, h = Number(el.height) || 400, t = Number(el.thickness) || 18;
  let corner = null;
  const sel = store.selectedId ? store.getEl(store.selectedId) : null;
  if (sel && sel.id) {
    let box = null;
    try { box = scene.elementWorldBox(sel.id); } catch (e) { box = null; }
    if (box && !box.isEmpty()) corner = { x: box.max.x + 100, y: Math.max(0, box.min.y), z: box.min.z };
  }
  if (!corner) {
    let cx = 0, cz = 0;
    try {
      const st = scene.getCamState ? scene.getCamState() : null;
      if (st && Array.isArray(st.target)) { cx = Number(st.target[0]) || 0; cz = Number(st.target[2]) || 0; }
    } catch (e) { /* brak kamery w testach */ }
    corner = { x: store.round(cx - w / 2, 1), y: 0, z: store.round(cz - t / 2, 1) };
  }
  el.transform.x = store.round(corner.x + w / 2, 1);
  el.transform.y = store.round(corner.y + h / 2, 1);
  el.transform.z = store.round(corner.z + t / 2, 1);
}

// S359: pola zależne od kształtu (trapez: górna szerokość, narożnik: cięcia X/Y).
export function shapeDialogDims(shape, vals) {
  const kind = normalizeShapeKind(shape);
  const v = vals || {};
  const base = { shape: kind, width: v.width, height: v.height, thickness: v.thickness };
  if (kind === 'trapez') base.top = v.top;
  if (kind === 'corner') { base.cutX = v.cutX; base.cutY = v.cutY; }
  return base;
}

export function addShelfNow(ctx, dims) {
  const d = Object.assign({}, SHELF_DIMS, dims || {});
  const width = Math.max(20, store.round(Number(d.width) || SHELF_DIMS.width, 1));
  const height = Math.max(20, store.round(Number(d.height) || SHELF_DIMS.height, 1));
  const thickness = Math.max(1, store.round(Number(d.thickness) || SHELF_DIMS.thickness, 1));
  store.pushUndo('Dodanie półki');
  const el = store.newPanel({ name: i18n.t('n.shelf') + ' ' + (store.state.elements.length + 1), width, height, thickness });
  el.isShelf = true;
  placeNewPanel(el);
  store.setMultiSelect([]);
  store.setPickedGroup(false);
  store.state.elements.push(el);
  if (ctx && ctx.afterStateChange) ctx.afterStateChange();
  if (ctx && ctx.setSelected) ctx.setSelected(el.id);
  return el;
}

export function addPanelNow(ctx, dims) {
  const d = dims || DEFAULT_DIMS;
  const shape = normalizeShapeKind(d.shape);
  const thickness = Math.max(1, store.round(Number(d.thickness) || DEFAULT_DIMS.thickness, 1));
  let width, height, poly = null;
  if (shape !== 'rect') {
    const built = buildShapePoly(shape, d);
    if (!built.ok) return null;
    width = built.width;
    height = built.height;
    poly = built.poly.map((pt) => [pt[0], pt[1]]);
  } else {
    width = Math.max(20, store.round(Number(d.width) || DEFAULT_DIMS.width, 1));
    height = Math.max(20, store.round(Number(d.height) || DEFAULT_DIMS.height, 1));
  }
  store.pushUndo('Dodanie płyty');
  const name = shape === 'rect'
    ? (i18n.t('n.panel') + ' ' + (store.state.elements.length + 1))
    : i18n.t('shape.panel.' + shape);
  const over = { name, width, height, thickness };
  if (poly) {
    over.poly = poly;
    over.edgeBanding = { top: false, bottom: false, left: false, right: false };
  }
  const el = store.newPanel(over);
  placeNewPanel(el);
  store.setMultiSelect([]);
  store.setPickedGroup(false);
  store.state.elements.push(el);
  if (ctx && ctx.afterStateChange) ctx.afterStateChange();
  if (ctx && ctx.setSelected) ctx.setSelected(el.id);
  return el;
}

// S359: podgląd kształtu w SVG - punkty lokalne (mm) przeskalowane do viewBox i z odwróconą osią Y.
export function shapePreviewSvgPoints(points) {
  const pts = Array.isArray(points) ? points : [];
  if (!pts.length) return '';
  let mx = 0, my = 0;
  pts.forEach((p) => { mx = Math.max(mx, Math.abs(Number(p[0]) || 0)); my = Math.max(my, Math.abs(Number(p[1]) || 0)); });
  const k = Math.min(mx > 0 ? 150 / mx : 1, my > 0 ? 100 / my : 1);
  return pts.map((p) => (store.round((Number(p[0]) || 0) * k, 1) + ',' + store.round(-(Number(p[1]) || 0) * k, 1))).join(' ');
}

export function openPanelAddDialog(ctx) {
  const ov = $('overlay-add-panel');
  const wI = $('ap-w'), hI = $('ap-h'), tI = $('ap-t');
  if (!ov || !wI || !hI || !tI) { addPanelNow(ctx, DEFAULT_DIMS); return null; }
  const shapeSel = $('ap-shape');
  const topI = $('ap-top'), cutxI = $('ap-cutx'), cutyI = $('ap-cuty');
  const topWrap = $('ap-top-wrap'), cutxWrap = $('ap-cutx-wrap'), cutyWrap = $('ap-cuty-wrap');
  const wLabel = $('ap-w-label'), hLabel = $('ap-h-label');
  const prevPoly = $('ap-shape-prev-poly'), errEl = $('ap-shape-err');
  wI.value = DEFAULT_DIMS.width;
  hI.value = DEFAULT_DIMS.height;
  tI.value = DEFAULT_DIMS.thickness;
  if (topI) topI.value = SHAPE_DEFAULTS.trapez.top;
  if (cutxI) cutxI.value = SHAPE_DEFAULTS.corner.cutX;
  if (cutyI) cutyI.value = SHAPE_DEFAULTS.corner.cutY;
  if (shapeSel) shapeSel.value = 'rect';

  const gather = () => shapeDialogDims(shapeSel ? shapeSel.value : 'rect', {
    width: wI.value, height: hI.value, thickness: tI.value,
    top: topI ? topI.value : undefined, cutX: cutxI ? cutxI.value : undefined, cutY: cutyI ? cutyI.value : undefined
  });

  // S359: przełączanie kształtu - widoczność pól, etykiety i podgląd SVG na żywo.
  const syncShapeUi = () => {
    const kind = normalizeShapeKind(shapeSel ? shapeSel.value : 'rect');
    const f = shapeFields(kind);
    const show = (wrap, on) => { if (wrap) wrap.style.display = on ? '' : 'none'; };
    show(topWrap, f.top); show(cutxWrap, f.cutX); show(cutyWrap, f.cutY);
    if (wLabel) { wLabel.textContent = i18n.t(f.labels.width); wLabel.setAttribute('data-i18n', f.labels.width); }
    if (hLabel) { hLabel.textContent = i18n.t(f.labels.height); hLabel.setAttribute('data-i18n', f.labels.height); }
    const prev = shapePreviewPoints(kind, gather());
    if (prevPoly) prevPoly.setAttribute('points', prev.ok ? shapePreviewSvgPoints(prev.points) : '');
    if (errEl) errEl.textContent = prev.ok ? '' : i18n.t('shape.err');
  };
  if (shapeSel) shapeSel.onchange = syncShapeUi;
  [wI, hI, tI, topI, cutxI, cutyI].forEach((inp) => { if (inp) inp.oninput = syncShapeUi; });
  syncShapeUi();

  ov.classList.remove('hidden');
  if (wI.focus) wI.focus();
  if (wI.select) wI.select();
  const addBtn = $('btn-ap-add'), cancelBtn = $('btn-ap-cancel');
  const doAdd = () => {
    const dims = gather();
    const el = addPanelNow(ctx, dims);
    if (!el) { syncShapeUi(); return; }
    ov.classList.add('hidden');
  };
  if (addBtn) addBtn.onclick = doAdd;
  if (cancelBtn) cancelBtn.onclick = () => ov.classList.add('hidden');
  [wI, hI, tI, topI, cutxI, cutyI].forEach((inp) => {
    if (!inp) return;
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); doAdd(); } };
  });
  return ov;
}
