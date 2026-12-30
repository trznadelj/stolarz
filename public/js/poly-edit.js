// S593: tryb „Edytuj kontur" — uchwyty wierzchołków płyty wielokątnej (44 px, touch), przeciąganie ze snapem 10 mm,
// dodawanie wierzchołka (dwuklik na krawędzi), usuwanie (długie przytrzymanie / przycisk), zaokrąglanie narożnika.
import * as THREE from 'three';
import * as store from './store.js';
import { t } from './i18n.js';
import { scene, camera, renderer, controls, buildScene } from './scene.js';
import { POLY_SNAP, POLY_TOUCH_PX, moveVertex, insertVertex, deleteVertex, nearestEdge, normalizePoly, rectPolyPoints, clampCornerRadius, contourPoints, roundMm } from './poly-contour.js';

let edit = { elId: null, vertex: 0, layer: null, raf: 0, drag: null, pressTimer: 0 };

export function isEditing() { return !!edit.elId; }
export function getEditing() { return edit.elId ? { elId: edit.elId, vertex: edit.vertex } : null; }
function elNow() { return edit.elId && store.getEl ? store.getEl(edit.elId) : null; }

function quatOf(el) { const t = (el && el.transform) || {}; return new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx || 0, t.ry || 0, t.rz || 0, 'XYZ')); }
function centerOf(el) { const t = (el && el.transform) || {}; return new THREE.Vector3(t.x || 0, t.y || 0, t.z || 0); }

function clientToLocal(el, clientX, clientY) {
  try {
    const dom = renderer && renderer.domElement; if (!dom || !camera) return null;
    const rect = dom.getBoundingClientRect(); if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -(((clientY - rect.top) / rect.height) * 2 - 1));
    const rc = new THREE.Raycaster(); rc.setFromCamera(ndc, camera);
    const q = quatOf(el), center = centerOf(el), normal = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, center);
    const hit = new THREE.Vector3(); if (!rc.ray.intersectPlane(plane, hit)) return null;
    const local = hit.clone().sub(center).applyQuaternion(q.clone().invert());
    return { x: local.x, y: local.y };
  } catch (e) { return null; }
}

function projectLocal(el, x, y) {
  try {
    const dom = renderer && renderer.domElement; if (!dom || !camera) return null;
    const rect = dom.getBoundingClientRect();
    const q = quatOf(el), center = centerOf(el);
    const w = new THREE.Vector3(x, y, 0).applyQuaternion(q).add(center);
    const p = w.clone().project(camera);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || p.z > 1) return null;
    return { x: rect.left + (p.x * 0.5 + 0.5) * rect.width, y: rect.top + (-p.y * 0.5 + 0.5) * rect.height };
  } catch (e) { return null; }
}

function emitChange(opts) {
  try { buildScene(); } catch (e) {}
  try { if (store.hooks && typeof store.hooks.refreshProps === 'function') store.hooks.refreshProps(); } catch (e) {}
  try { if (store.hooks && typeof store.hooks.draftSoon === 'function' && !(opts && opts.noDraft)) store.hooks.draftSoon(); } catch (e) {}
}

// Zapisuje kontur z recentrowaniem (bbox center → 0,0) i kompensacją pozycji elementu w świecie.
function applyPoints(el, pts, radii, opts) {
  const norm = normalizePoly(pts, radii);
  const q = quatOf(el), t = el.transform || (el.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
  const shiftWorld = new THREE.Vector3(norm.shift.x, norm.shift.y, 0).applyQuaternion(q);
  t.x = (t.x || 0) + shiftWorld.x; t.y = (t.y || 0) + shiftWorld.y; t.z = (t.z || 0) + shiftWorld.z;
  el.poly = norm.poly; el.polyRadii = norm.radii;
  el.width = Math.max(10, Math.round(norm.bbox.w)); el.height = Math.max(10, Math.round(norm.bbox.h));
  if (!(opts && opts.silent)) emitChange(opts);
  return norm;
}

function ensureLayer() {
  if (edit.layer && edit.layer.parentNode) return edit.layer;
  const d = document.createElement('div');
  d.id = 'poly-edit-layer';
  d.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9000;';
  d.innerHTML = '<div id="poly-edit-tip" style="position:fixed;left:50%;bottom:18px;transform:translateX(-50%);background:rgba(20,22,28,.92);color:#ffd54a;padding:8px 14px;border-radius:10px;font:600 14px system-ui;pointer-events:none;white-space:nowrap;"></div>';
  document.body.appendChild(d);
  edit.layer = d;
  return d;
}
function clearHandles() {
  if (!edit.layer) return;
  edit.layer.querySelectorAll('.poly-handle').forEach((n) => n.remove());
}
function renderHandles() {
  const el = elNow();
  if (!el || !Array.isArray(el.poly)) { stopContourEdit(); return; }
  const layer = ensureLayer();
  clearHandles();
  const tip = layer.querySelector('#poly-edit-tip');
  if (tip) tip.textContent = t('poly.hint');
  const pts = el.poly;
  pts.forEach((pt, idx) => {
    const scr = projectLocal(el, pt[0], pt[1]);
    if (!scr) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'poly-handle' + (idx === edit.vertex ? ' active' : '');
    b.dataset.idx = String(idx);
    const sz = POLY_TOUCH_PX;
    b.style.cssText = 'position:fixed;width:' + sz + 'px;height:' + sz + 'px;padding:0;margin:0;border:0;background:transparent;pointer-events:auto;touch-action:none;left:' + (scr.x - sz / 2) + 'px;top:' + (scr.y - sz / 2) + 'px;cursor:grab;';
    b.innerHTML = '<span style="display:block;width:16px;height:16px;margin:14px;border-radius:50%;background:' + (idx === edit.vertex ? '#ffd54a' : '#ffffff') + ';border:3px solid #1b1e24;box-shadow:0 0 0 2px ' + (idx === edit.vertex ? '#1b1e24' : '#ffd54a') + ';pointer-events:none;"></span>';
    b.addEventListener('pointerdown', (e) => onHandleDown(e, idx));
    layer.appendChild(b);
  });
}
function loop() {
  if (!edit.elId) return;
  renderHandles();
  edit.raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame(loop) : 0;
}

export function startContourEdit(elId) {
  const el = store.getEl ? store.getEl(elId) : null;
  if (!el || !Array.isArray(el.poly) || el.poly.length < 3) return false;
  stopContourEdit();
  edit.elId = elId; edit.vertex = Math.min(edit.vertex || 0, el.poly.length - 1);
  try { if (controls) controls.enabled = false; } catch (e) {}
  const dom = renderer && renderer.domElement;
  if (dom && typeof dom.addEventListener === 'function') dom.addEventListener('dblclick', onCanvasDblClick, true);
  ensureLayer(); renderHandles(); loop();
  try { if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps(); } catch (e) {}
  return true;
}
export function stopContourEdit() {
  if (edit.pressTimer) { clearTimeout(edit.pressTimer); edit.pressTimer = 0; }
  edit.elId = null; edit.drag = null;
  if (edit.raf) { try { cancelAnimationFrame(edit.raf); } catch (e) {} edit.raf = 0; }
  try { if (controls) controls.enabled = true; } catch (e) {}
  const dom = renderer && renderer.domElement;
  if (dom && typeof dom.removeEventListener === 'function') dom.removeEventListener('dblclick', onCanvasDblClick, true);
  if (edit.layer && edit.layer.parentNode) edit.layer.parentNode.removeChild(edit.layer);
  edit.layer = null;
  try { if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps(); } catch (e) {}
}
export function selectVertex(idx) {
  const el = elNow(); if (!el || !Array.isArray(el.poly)) return false;
  edit.vertex = Math.max(0, Math.min(el.poly.length - 1, Math.round(Number(idx) || 0)));
  try { if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps(); } catch (e) {}
  return true;
}

function onCanvasDblClick(e) {
  const el = elNow(); if (!el || !Array.isArray(el.poly)) return;
  const p = clientToLocal(el, e.clientX, e.clientY); if (!p) return;
  const near = nearestEdge(el.poly, p.x, p.y); if (!near) return;
  e.preventDefault(); e.stopPropagation();
  store.pushUndo(t('poly.undoAdd'));
  const rad = Array.isArray(el.polyRadii) ? el.polyRadii.slice() : []; while (rad.length < el.poly.length) rad.push(0);
  const ins = insertVertex(el.poly, near.edge, near.x, near.y);
  rad.splice(ins.index, 0, 0);
  edit.vertex = ins.index;
  applyPoints(el, ins.poly, rad);
}

function onHandleDown(e, idx) {
  const el = elNow(); if (!el) return;
  e.preventDefault(); e.stopPropagation();
  edit.vertex = idx;
  if (e.pointerType === 'touch' || e.pointerType === 'pen') { /* dlugie przytrzymanie = usun */ } else { /* mysz tez */ }
  const startX = e.clientX, startY = e.clientY;
  let moved = false, drag = null;
  const dom = e.currentTarget;
  try { if (dom.setPointerCapture) dom.setPointerCapture(e.pointerId); } catch (err) {}
  const onMove = (ev) => {
    if (!moved && Math.hypot(ev.clientX - startX, ev.clientY - startY) > 6) { moved = true; if (edit.pressTimer) { clearTimeout(edit.pressTimer); edit.pressTimer = 0; } startDrag(); }
    if (drag) drag.move(ev);
  };
  const onUp = (ev) => {
    if (edit.pressTimer) { clearTimeout(edit.pressTimer); edit.pressTimer = 0; }
    window.removeEventListener('pointermove', onMove, true);
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointercancel', onUp, true);
    if (drag) drag.end(ev); else selectVertex(idx);
  };
  const startDrag = () => {
    if (drag) return;
    store.pushUndo(t('poly.undoMove'));
    const el2 = elNow(); if (!el2) return;
    const rad = Array.isArray(el2.polyRadii) ? el2.polyRadii.slice() : []; while (rad.length < el2.poly.length) rad.push(0);
    let lastPts = el2.poly.map((p) => [p[0], p[1]]);
    drag = {
      move(ev) {
        const el3 = elNow(); if (!el3) return;
        const loc = clientToLocal(el3, ev.clientX, ev.clientY); if (!loc) return;
        lastPts = moveVertex(lastPts, idx, loc.x, loc.y, POLY_SNAP);
        // live: bez recentrowania (srodek bbox zostaje, brak skokow uchwytow w trakcie przeciagania)
        el3.poly = lastPts.map((p) => [roundMm(p[0]), roundMm(p[1])]);
        try { buildScene(); } catch (err) {}
      },
      end() {
        const el3 = elNow(); if (!el3) return;
        applyPoints(el3, lastPts, rad);
        drag = null;
        if (!edit.elId) return;
        try { if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps(); } catch (err) {}
        renderHandles();
      }
    };
  };
  edit.pressTimer = setTimeout(() => {
    edit.pressTimer = 0;
    if (moved) return;
    // dlugie przytrzymanie = usun wierzcholek (min. 3)
    const el3 = elNow(); if (!el3) return;
    const rad = Array.isArray(el3.polyRadii) ? el3.polyRadii.slice() : [];
    const del = deleteVertex(el3.poly, rad, idx);
    if (!del) { try { if (store.hooks && store.hooks.toast) store.hooks.toast(t('poly.minVerts')); } catch (err) {} return; }
    store.pushUndo(t('poly.undoDelete'));
    edit.vertex = del.index;
    applyPoints(el3, del.poly, del.radii);
  }, 550);
  window.addEventListener('pointermove', onMove, true);
  window.addEventListener('pointerup', onUp, true);
  window.addEventListener('pointercancel', onUp, true);
}

// --- UI w props (prawy panel): przyciski + edycja promienia/usuwanego wierzchołka ---
export function polyPanelHtml(el, tr) {
  const T = typeof tr === 'function' ? tr : t;
  if (!el || (el.type !== 'panel' && el.type !== 'door')) return '';
  const isPoly = Array.isArray(el.poly) && el.poly.length >= 3;
  if (!isPoly) return '<div class="props-row"><button type="button" id="btn-poly-to-contour" class="wide" style="width:100%">' + T('poly.toContour') + '</button></div>';
  const editing = edit.elId === el.id;
  let box = '';
  if (editing) {
    const idx = Math.max(0, Math.min(el.poly.length - 1, edit.vertex || 0));
    const r = clampCornerRadius(el.poly, idx, (Array.isArray(el.polyRadii) ? el.polyRadii[idx] : 0) || 0);
    box = '<div id="p-poly-edit-box" style="margin-top:8px">' +
      '<div class="hint">' + T('poly.hint') + '</div>' +
      '<div class="props-field"><label>' + T('poly.vertex') + ' ' + (idx + 1) + ' / ' + el.poly.length + '</label>' +
      '<input type="number" id="p-poly-radius" min="0" step="5" value="' + Math.round(r) + '" inputmode="decimal" enterkeyhint="done"></div>' +
      '<div class="hint">' + T('poly.radiusHint') + '</div>' +
      '<button type="button" id="btn-poly-del" class="wide" style="width:100%">' + T('poly.delVertex') + '</button>' +
      '<button type="button" id="btn-poly-finish" class="wide" style="width:100%;margin-top:6px">' + T('poly.finish') + '</button></div>';
  }
  return '<div class="hint" id="p-poly-hint">' + T('p.polyHint') + '</div>' +
    '<div class="props-row"><button type="button" id="btn-poly-edit" class="wide" style="width:100%">' + T(editing ? 'poly.finish' : 'poly.editBtn') + '</button></div>' + box;
}

export function bindPolyProps(el, opts) {
  const o = opts || {};
  const $ = (id) => (typeof document !== 'undefined' && document.getElementById ? document.getElementById(id) : null);
  const refresh = () => { try { if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps(); } catch (e) {} };
  const toContour = $('btn-poly-to-contour');
  if (toContour) toContour.onclick = () => {
    if (!el) return;
    store.pushUndo(t('poly.undoContour'));
    el.poly = rectPolyPoints(el.width, el.height); el.polyRadii = [0, 0, 0, 0];
    emitChange();
    startContourEdit(el.id);
    refresh();
  };
  const editBtn = $('btn-poly-edit');
  if (editBtn) editBtn.onclick = () => { if (!el) return; if (edit.elId === el.id) stopContourEdit(); else startContourEdit(el.id); refresh(); };
  const finish = $('btn-poly-finish');
  if (finish) finish.onclick = () => { stopContourEdit(); refresh(); };
  const radIn = $('p-poly-radius');
  if (radIn) radIn.onchange = () => {
    if (!el || !Array.isArray(el.poly)) return;
    const idx = Math.max(0, Math.min(el.poly.length - 1, edit.vertex || 0));
    const rad = Array.isArray(el.polyRadii) ? el.polyRadii.slice() : []; while (rad.length < el.poly.length) rad.push(0);
    store.pushUndo(t('poly.undoRadius'));
    rad[idx] = clampCornerRadius(el.poly, idx, Number(radIn.value) || 0);
    el.polyRadii = rad;
    emitChange();
    refresh();
  };
  const delBtn = $('btn-poly-del');
  if (delBtn) delBtn.onclick = () => {
    if (!el || !Array.isArray(el.poly)) return;
    const idx = Math.max(0, Math.min(el.poly.length - 1, edit.vertex || 0));
    const del = deleteVertex(el.poly, el.polyRadii, idx);
    if (!del) { try { if (store.hooks && store.hooks.toast) store.hooks.toast(t('poly.minVerts')); } catch (e) {} return; }
    store.pushUndo(t('poly.undoDelete'));
    edit.vertex = del.index;
    applyPoints(el, del.poly, del.radii);
    refresh();
  };
}

// API dla testow/sterowania z zewnatrz
export function polyContourOf(el) { return el && Array.isArray(el.poly) ? contourPoints(el.poly, el.polyRadii) : null; }
