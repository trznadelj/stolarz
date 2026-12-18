import * as store from './js/store.js';
import * as scene from './js/scene.js';
import * as interaction from './js/interaction.js';
import * as props from './js/props.js';
import * as templates from './js/templates.js';
import * as decorations from './js/decorations.js';
import * as plan from './js/plan.js';
import { planDXF } from './js/plan-dxf.js';
import * as bom from './js/bom.js';
import * as cut from './js/cut.js';
import * as shopping from './js/shopping.js';
import * as api from './js/api.js';
import * as ui from './js/ui.js';
import * as drc from './js/drc.js';
import * as i18n from './js/i18n.js';
import { preloadHingeModels } from './js/hinge.js';
import * as THREE from 'three';
import * as hints from './js/hints.js';
import { SLIDING_SYSTEMS } from './js/sliding-systems.js';
import * as nlp from './js/nlp.js';
import { initWardrobeWizard } from './js/wardrobe-wizard.js';
import * as vr from './js/vr.js';

const $ = store.$;
const IS_ANDROID = /Android/i.test(navigator.userAgent || '');

// Data (miesiąc + dzień) <-> dzień roku (1..365) dla panelu Słońce.
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function dayOfYear(m, d) { let s = 0; for (let i = 0; i < m - 1; i++) s += DAYS_IN_MONTH[i]; return s + d; }
function monthDayFromDoY(doy) {
  doy = Math.max(1, Math.min(365, doy));
  let rem = doy, m = 1;
  for (let i = 0; i < 12; i++) { if (rem <= DAYS_IN_MONTH[i]) { m = i + 1; break; } rem -= DAYS_IN_MONTH[i]; }
  return { month: m, day: rem };
}
function fillSunDays(month, selDay) {
  const dSel = $('sun-day');
  const ndays = DAYS_IN_MONTH[month - 1];
  dSel.innerHTML = '';
  for (let i = 1; i <= ndays; i++) {
    const o = document.createElement('option'); o.value = i; o.textContent = i;
    if (i === selDay) o.selected = true;
    dSel.appendChild(o);
  }
}
function populateSunDate(doy) {
  const md = monthDayFromDoY(doy);
  const mSel = $('sun-month');
  mSel.innerHTML = '';
  for (let i = 1; i <= 12; i++) {
    const o = document.createElement('option'); o.value = i; o.textContent = i18n.t('mon.' + i);
    if (i === md.month) o.selected = true;
    mSel.appendChild(o);
  }
  fillSunDays(md.month, md.day);
}

// Wysokość sufitu (Y) w punkcie x — uwzględnia skos zwykły lub łamany (płaski sufit + skos pod kątem).
function ceilingYAt(x) {
  const room = store.room || {};
  const w = room.width || 0;
  const hh = room.height || 2500;
  const slopeDrop = Math.min(store.slope || 0, hh - 200);
  if (slopeDrop <= 0 || w <= 0) return hh;
  const slopeAngle = Math.max(5, Math.min(85, store.slopeAngle || 40)) * Math.PI / 180;
  const slopeRun = slopeDrop / Math.tan(slopeAngle);
  if (slopeRun >= w) return hh - (slopeDrop * (x + w / 2)) / w;
  if (x <= w / 2 - slopeRun) return hh;
  return hh - (slopeDrop * (x - (w / 2 - slopeRun))) / slopeRun;
}

import { ROOM_PRESETS, ROOM_FURNISH, PARTER_WALL_DEFS, PARTER_DOORS, PARTER_STAIRS, PARTER_OPENINGS, PARTER_LABELS, ROOM_OPENINGS, parterWallSegments, MIESZKANIE, MIESZKANIE_WALL_DEFS, MIESZKANIE_OPENINGS, MIESZKANIE_DOORS, MIESZKANIE_LABELS, MIESZKANIE_FURNISH, mieszkanieWallSegments } from './js/rooms-data.js';

function placeFurniture(kind, x, z, ry, material, y, overrides) {
  const tpl = templates.getTemplate(kind);
  if (!tpl) return;
  const params = Object.assign({}, tpl.defaults, overrides || {});
  if (material) params.materialId = material;
  const els = templates.generateFor(kind, params);
  const gid = store.newId('g');
  const rad = (ry * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const yRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -rad);
  els.forEach((e) => {
    e.groupId = gid;
    const cx = e.transform.x, cz = e.transform.z;
    e.transform.x = cx * cos - cz * sin + x;
    e.transform.z = cx * sin + cz * cos + z;
    if (y) e.transform.y += y;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(e.transform.rx || 0, e.transform.ry || 0, e.transform.rz || 0, 'XYZ'));
    q.premultiply(yRot);
    const ne = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    e.transform.rx = ne.x; e.transform.ry = ne.y; e.transform.rz = ne.z;
  });
  store.state.elements = store.state.elements.concat(els);
  store.state.groups.push({ id: gid, name: tpl.label(), memberIds: els.map((e) => e.id), assembly: { kind, params, origin: { x, y: y || 0, z }, rotation: ry || 0 } });
}

function placeDecoration(decId, x, z, ry, y, over) {
  const dec = decorations.decorationById(decId);
  if (!dec) return;
  const el = decorationElement(dec, x, z, ry, y);
  if (over) { if (over.w) el.width = over.w; if (over.h) el.height = over.h; if (over.d) el.depth = over.d; }
  store.state.elements.push(el);
}

// Buduje element dekoracji: model GLB lub sprzęt proceduralny (AGD).
function decorationElement(dec, x, z, ry, y) {
  if (dec.proc) {
    return {
      id: store.newId(), type: 'appliance', appliance: dec.proc, name: i18n.t(dec.labelKey),
      materialId: store.state.materials[0].id, width: dec.width || 600, height: dec.height || 200, depth: dec.depth || 500, grain: 0,
      transform: { x, y: dec.hanging ? ceilingYAt(x) : (y || 0), z, rx: 0, ry: ((ry || 0) * Math.PI) / 180, rz: 0 }
    };
  }
  return {
    id: store.newId(), type: 'model', model: dec.model, name: i18n.t(dec.labelKey),
    materialId: store.state.materials[0].id, width: dec.width || 200, height: dec.height || 200, depth: 200, grain: 0, flat: !!dec.flat, hanging: !!dec.hanging,
    rot: dec.rot ? { rx: (dec.rot.rx || 0) * Math.PI / 180, ry: (dec.rot.ry || 0) * Math.PI / 180, rz: (dec.rot.rz || 0) * Math.PI / 180 } : null,
    transform: { x, y: dec.hanging ? ceilingYAt(x) : (y || 0), z, rx: 0, ry: ((ry || 0) * Math.PI) / 180, rz: 0 }
  };
}

function furnishRoom(name) {
  const furn = ROOM_FURNISH[name];
  if (!furn) return;
  store.pushUndo();
  store.state.elements = [];
  store.state.groups = [];
  store.state.hardware = [];
  store.clearOpenings();
  store.clearPlanWalls();
  store.setPlanStairs([]);
  store.setPlanLabels([{ x: 0, z: 0, name: name }]);
  (ROOM_OPENINGS[name] || []).forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w));
  furn.forEach((f) => {
    if (f.dec) placeDecoration(f.dec, f.x, f.z, f.ry || 0, f.y || 0, f);
    else placeFurniture(f.kind, f.x, f.z, f.ry || 0, f.material, f.y, f.overrides);
  });
  store.setSelectedId(null);
  store.setMultiSelect([]);
  afterStateChange();
  scene.updateRoom();
  // przykładowe pomieszczenia: ustaw kamerę tak, by całość była dobrze widoczna
  applyViewUI('persp');
  scene.frameRoom();
}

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
        $('file-menu').classList.add('hidden');
      } catch (e) { alert('Nie udało się przywrócić wersji: ' + e.message); }
    };
    row.appendChild(lab); row.appendChild(btn);
    list.appendChild(row);
  });
}
function afterStateChange() {
  saveDraftSoon();
  $('project-name').value = store.state.name;
  scene.buildScene();
  if (scene.updateNightLights) scene.updateNightLights();
  scene.applyHighlight();
  scene.updateDimensions();
  scene.updateHandles();
  ui.refreshMaterialsList();
  ui.refreshHardwareList();
  props.refreshProps();
  store.updateUndoButtons();
}

function applyDecoration(id) {
  const dec = decorations.decorationById(id);
  if (!dec) return;
  store.pushUndo('Dodanie dekoracji');
  const sx = decorations.spawnX();
  const el = decorationElement(dec, sx, 0, 0, 0);
  store.state.elements.push(el);
  store.setPickedGroup(false);
  afterStateChange();
  scene.setSelected(el.id);
}

function renderDecorations() {
  const grid = $('decorations-grid');
  if (!grid) return;
  grid.innerHTML = '';
  decorations.DECORATIONS.forEach((dec) => {
    const b = document.createElement('button');
    b.className = 'tpl-card';
    const icon = document.createElement('span');
    icon.className = 'tpl-icon';
    const img = document.createElement('img');
    img.src = 'icons/' + dec.id + '.png';
    img.alt = '';
    img.onerror = () => { icon.textContent = dec.icon || '🪑'; img.remove(); };
    icon.appendChild(img);
    const label = document.createElement('span');
    label.textContent = i18n.t(dec.labelKey);
    b.appendChild(icon);
    b.appendChild(label);
    b.onclick = () => { applyDecoration(dec.id); $('overlay-decorations').classList.add('hidden'); };
    grid.appendChild(b);
  });
}

function addElement(type) {
  if (type === 'frame') { templates.addFrameGroup(); return; }
  store.pushUndo('Dodanie elementu');
  let el;
  if (type === 'confirmat' || type === 'eccentric') {
    const sel = store.getEl(store.selectedId);
    const pos = sel ? { x: sel.transform.x, y: sel.transform.y, z: sel.transform.z } : { x: 0, y: 0, z: 0 };
    el = store.newConnection(type, pos);
    el.panelIds = sel ? [sel.id] : [];
    store.state.elements.push(el);
    afterStateChange();
    scene.setSelected(el.id);
    return;
  }
  if (type === 'panel') el = store.newPanel({ name: i18n.t('n.panel') + ' ' + (store.state.elements.length + 1) });
  else if (type === 'door') el = store.newDoor({ name: i18n.t('n.door') + ' ' + (store.state.elements.length + 1) });
  else el = store.newDrawer({ name: i18n.t('n.drawer') + ' ' + (store.state.elements.length + 1) });
  el.transform.x = (Math.random() * 400) - 200;
  el.transform.z = (Math.random() * 400) - 200;
  el.transform.y = (el.height || 100) / 2;
  store.state.elements.push(el);
  afterStateChange();
  scene.setSelected(el.id);
}

function groupSelected() {
  const ids = (store.multiSelect || []).filter((id) => store.getEl(id));
  if (ids.length < 2) { alert('Zaznacz co najmniej 2 elementy (Ctrl+klik), aby je zgrupować.'); return; }
  store.pushUndo();
  const gid = store.newId('g');
  ids.forEach((id) => {
    const el = store.getEl(id);
    const oldGid = el.groupId;
    el.groupId = gid;
    if (oldGid) {
      const og = store.state.groups.find((g) => g.id === oldGid);
      if (og) {
        og.memberIds = og.memberIds.filter((mid) => mid !== id);
        if (og.memberIds.length < 2) store.state.groups = store.state.groups.filter((g) => g.id !== oldGid);
      }
    }
  });
  store.state.groups.push({ id: gid, name: 'Grupa ' + (store.state.groups.length + 1), memberIds: ids.slice() });
  store.setMultiSelect(ids.slice());
  store.setSelectedId(ids[ids.length - 1]);
  afterStateChange();
}

// Połączenie sąsiadujących płyt: otwiera okno wyboru typu i liczby łączników.
function connectSelected() {
  const ids = (store.multiSelect || []).filter((id) => {
    const el = store.getEl(id);
    return el && el.type === 'panel';
  });
  if (ids.length < 2) { alert('Zaznacz co najmniej 2 płyty (Ctrl+klik), aby je połączyć.'); return; }
  let pairs = 0;
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (touching(ids[i], ids[j])) pairs++;
  const info = $('connect-info');
  if (info) info.textContent = pairs
    ? ('Zaznaczono ' + ids.length + ' płyt, wykryto ' + pairs + ' styków.')
    : ('Zaznaczono ' + ids.length + ' płyt, ale NIE wykryto stykających się płyt — płyty zostaną tylko zgrupowane (bez łączników).');
  $('overlay-connect').classList.remove('hidden');
}

function doConnect() {
  $('overlay-connect').classList.add('hidden');
  const ids = (store.multiSelect || []).filter((id) => {
    const el = store.getEl(id);
    return el && el.type === 'panel';
  });
  if (ids.length < 2) return;
  const type = ($('connect-type') && $('connect-type').value) || 'confirmat';
  const n = Math.max(1, Math.round(Number(($('connect-points') && $('connect-points').value) || 1)));
  const conns = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      conns.push.apply(conns, connectionsBetween(ids[i], ids[j], type, n));
    }
  }
  store.pushUndo();
  const gid = store.newId('g');
  ids.forEach((id) => {
    const el = store.getEl(id);
    const oldGid = el.groupId;
    el.groupId = gid;
    if (oldGid) {
      const og = store.state.groups.find((g) => g.id === oldGid);
      if (og) {
        og.memberIds = og.memberIds.filter((mid) => mid !== id);
        if (og.memberIds.length < 2) store.state.groups = store.state.groups.filter((g) => g.id !== oldGid);
      }
    }
  });
  const members = ids.slice();
  conns.forEach((c) => { c.groupId = gid; members.push(c.id); store.state.elements.push(c); });
  store.state.groups.push({ id: gid, name: 'Zestaw ' + (store.state.groups.length + 1), memberIds: members });
  store.setMultiSelect(ids.slice());
  store.setSelectedId(ids[ids.length - 1]);
  afterStateChange();
}

// Czy obwiednie dwóch płyt stykają się (odległość <= tol na każdej osi).
function touching(aId, bId) {
  const ga = scene.elementGroups.get(aId), gb = scene.elementGroups.get(bId);
  if (!ga || !gb) return false;
  const ba = new THREE.Box3().setFromObject(ga);
  const bb = new THREE.Box3().setFromObject(gb);
  const tol = 5;
  const gaps = [
    Math.max(ba.min.x, bb.min.x) - Math.min(ba.max.x, bb.max.x),
    Math.max(ba.min.y, bb.min.y) - Math.min(ba.max.y, bb.max.y),
    Math.max(ba.min.z, bb.min.z) - Math.min(ba.max.z, bb.max.z)
  ];
  return gaps.every((g) => g <= tol);
}

// Zwraca n łączników między dwiema stykającymi się płytami (rozłożonych wzdłuż linii styku).
function connectionsBetween(aId, bId, type, n) {
  const a = store.getEl(aId), b = store.getEl(bId);
  if (!a || !b) return [];
  const ga = scene.elementGroups.get(aId), gb = scene.elementGroups.get(bId);
  if (!ga || !gb) return [];
  const ba = new THREE.Box3().setFromObject(ga);
  const bb = new THREE.Box3().setFromObject(gb);
  const tol = 5;
  const gaps = ['x', 'y', 'z'].map((ax) => ({
    axis: ax,
    v: Math.max(ba.min[ax], bb.min[ax]) - Math.min(ba.max[ax], bb.max[ax]),
    min: Math.max(ba.min[ax], bb.min[ax]),
    max: Math.min(ba.max[ax], bb.max[ax])
  }));
  if (gaps.some((g) => g.v > tol)) return [];
  const joint = gaps.reduce((best, g) => (g.max - g.min) > (best.max - best.min) ? g : best, gaps[0]);
  const face = gaps.reduce((best, g) => (g.v > best.v ? g : best), gaps[0]);
  // Łeb konfirmatu / trzpień mimośrodu w stronę płyty cieńszej wzdłuż osi śruby (przewiercanej),
  // niezależnie od kolejności zaznaczania płyt.
  const ca = new THREE.Vector3(); ba.getCenter(ca);
  const cb = new THREE.Vector3(); bb.getCenter(cb);
  const axisVec = new THREE.Vector3(face.axis === 'x' ? 1 : 0, face.axis === 'y' ? 1 : 0, face.axis === 'z' ? 1 : 0);
  const aExt = ba.max[face.axis] - ba.min[face.axis];
  const bExt = bb.max[face.axis] - bb.min[face.axis];
  const towardA = aExt <= bExt;
  const delta = new THREE.Vector3().subVectors(towardA ? ca : cb, towardA ? cb : ca);
  const dir = axisVec.multiplyScalar(delta.dot(axisVec) >= 0 ? 1 : -1);
  const nPts = Math.max(1, Math.round(n || 1));
  const extent = joint.max - joint.min;
  // Łączniki bliżej końców (stały odsad), nie równo rozłożone — jak w prawdziwych meblach.
  const inset = Math.max(0, Math.min(60, extent / (nPts + 1)));
  const out = [];
  for (let k = 0; k < nPts; k++) {
    let t;
    if (nPts === 1 || extent < 1) t = 0.5;
    else t = (inset + k * (extent - 2 * inset) / (nPts - 1)) / extent;
    const p = {};
    gaps.forEach((g) => { p[g.axis] = (g.axis === joint.axis) ? (g.min + (g.max - g.min) * t) : ((g.min + g.max) / 2); });
    const c = store.newConnection(type, { x: p.x, y: p.y, z: p.z });
    c.panelIds = [aId, bId];
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
    out.push(c);
  }
  return out;
}

let clipboard = null;

function captureSelection() {
  if (!store.selectedId) return null;
  const el = store.getEl(store.selectedId);
  if (!el) return null;
  const isGroup = !!(store.pickedGroup && el.groupId);
  const ids = isGroup
    ? store.state.elements.filter((e) => e.groupId === el.groupId).map((e) => e.id)
    : [el.id];
  const els = ids.map((id) => store.clone(store.getEl(id))).filter(Boolean);
  let group = null;
  if (isGroup) {
    const g = store.getGroup(el.groupId);
    if (g) group = store.clone(g);
  }
  return { els, group, isGroup };
}

function pasteSelection(off) {
  if (!clipboard) return null;
  // Inteligentne przesunięcie: obok obrysu oryginału (po jego szerokości), żeby kopia nie nachodziła na niego
  // i nie zmieniała pozycji płyt względem siebie.
  let ox = off || 250, oz = 0;
  const box = new THREE.Box3();
  clipboard.els.forEach((e) => {
    const g = scene.elementGroups.get(e.id);
    if (g) { g.updateMatrixWorld(true); box.expandByObject(g); }
  });
  if (!box.isEmpty()) ox = (box.max.x - box.min.x) + 100;
  const newEls = clipboard.els.map((e) => {
    const c = store.clone(e);
    c.id = store.newId();
    c.transform = Object.assign({}, c.transform, { x: (c.transform.x || 0) + ox, z: (c.transform.z || 0) + oz });
    return c;
  });
  if (clipboard.isGroup && clipboard.group) {
    const gid = store.newId('g');
    newEls.forEach((e) => { e.groupId = gid; });
    const ng = store.clone(clipboard.group);
    ng.id = gid;
    ng.memberIds = newEls.map((e) => e.id);
    if (ng.assembly && ng.assembly.origin) {
      ng.assembly.origin = { x: (ng.assembly.origin.x || 0) + ox, y: ng.assembly.origin.y || 0, z: (ng.assembly.origin.z || 0) + oz };
    }
    store.state.groups.push(ng);
  }
  store.state.elements = store.state.elements.concat(newEls);
  return newEls;
}

function copySelection() { clipboard = captureSelection(); }

function pasteSelectionAction() {
  if (!clipboard) return;
  store.pushUndo('Wklejenie');
  const newEls = pasteSelection(250);
  if (newEls && newEls.length) {
    store.setPickedGroup(!!clipboard.isGroup);
    store.setMultiSelect(newEls.map((e) => e.id));
    store.setSelectedId(newEls[newEls.length - 1].id);
  }
  afterStateChange();
}

function duplicateSelected() {
  if (!store.selectedId) return;
  clipboard = captureSelection();
  store.pushUndo('Duplikowanie');
  const newEls = pasteSelection(250);
  if (newEls && newEls.length) {
    store.setPickedGroup(!!(clipboard && clipboard.isGroup));
    store.setMultiSelect(newEls.map((e) => e.id));
    store.setSelectedId(newEls[newEls.length - 1].id);
  }
  afterStateChange();
}

// Duplikuje zaznaczenie dokładnie w tym samym miejscu (bez przesunięcia) — komenda `clone`.
function cloneInPlace() {
  if (!store.selectedId) return 0;
  const snap = captureSelection();
  if (!snap || !snap.els.length) return 0;
  store.pushUndo();
  const newEls = snap.els.map((e) => {
    const c = store.clone(e);
    c.id = store.newId();
    return c;
  });
  if (snap.isGroup && snap.group) {
    const gid = store.newId('g');
    newEls.forEach((e) => { e.groupId = gid; });
    const ng = store.clone(snap.group);
    ng.id = gid;
    ng.memberIds = newEls.map((e) => e.id);
    store.state.groups.push(ng);
  }
  store.state.elements = store.state.elements.concat(newEls);
  store.setPickedGroup(!!(snap && snap.isGroup));
  store.setMultiSelect(newEls.map((e) => e.id));
  store.setSelectedId(newEls[newEls.length - 1].id);
  afterStateChange();
  return newEls.length;
}

async function exportFBX() {
  try {
    const { FBXExporter } = await import('three/addons/exporters/FBXExporter.js');
    const group = new THREE.Group();
    scene.elementGroups.forEach((g) => { if (g) group.add(g.clone(true)); });
    const exporter = new FBXExporter();
    const result = exporter.parse(group, { binary: true });
    store.download('projekt.fbx', result, 'application/octet-stream');
  } catch (e) {
    alert('Eksport FBX nie powiódł się: ' + (e && e.message));
  }
}

function deleteSelected() {
  if (!store.selectedId) return;
  store.pushUndo('Usunięcie');
  const el = store.getEl(store.selectedId);
  const gid = el && el.groupId;
  const removedId = store.selectedId;
  store.state.elements = store.state.elements.filter((e) => e.id !== removedId);
  removeConnectionsFor([removedId]);
  if (gid) {
    const g = store.state.groups.find((x) => x.id === gid);
    if (g) {
      g.memberIds = g.memberIds.filter((id) => id !== store.selectedId);
      if (g.memberIds.length < 2) store.state.groups = store.state.groups.filter((x) => x.id !== gid);
    }
  }
  store.setSelectedId(null);
  afterStateChange();
}

// Usuwa łączniki (konfirmaty/mimośrody) powiązane z usuniętymi płytami.
function removeConnectionsFor(panelIds) {
  const idSet = new Set(panelIds);
  store.state.elements = store.state.elements.filter((e) => {
    if (e.type !== 'confirmat' && e.type !== 'eccentric') return true;
    if (!e.panelIds || !e.panelIds.length) return true;
    return !e.panelIds.some((p) => idSet.has(p));
  });
}

function ungroup(groupId) {
  store.pushUndo();
  store.state.elements.forEach((e) => { if (e.groupId === groupId) delete e.groupId; });
  store.state.groups = store.state.groups.filter((g) => g.id !== groupId);
  afterStateChange();
}

function deleteAssembly(groupId) {
  const grp = store.getGroup(groupId);
  if (!grp) return;
  if (!confirm('Usunąć cały zestaw "' + grp.name + '"?')) return;
  store.pushUndo();
  const removedIds = store.state.elements.filter((e) => e.groupId === groupId).map((e) => e.id);
  store.state.elements = store.state.elements.filter((e) => e.groupId !== groupId);
  removeConnectionsFor(removedIds);
  store.state.groups = store.state.groups.filter((g) => g.id !== groupId);
  store.setSelectedId(null);
  store.setMultiSelect([]);
  afterStateChange();
}

// Usuwa cały mebel (wszystkie elementy zestawu) — z potwierdzeniem.
function deleteGroupAll(groupId) {
  const grp = store.getGroup(groupId);
  if (!grp) return;
  if (!confirm('Usunąć cały mebel "' + grp.name + '"?')) return;
  store.pushUndo();
  const removedIds = store.state.elements.filter((e) => e.groupId === groupId).map((e) => e.id);
  store.state.elements = store.state.elements.filter((e) => e.groupId !== groupId);
  removeConnectionsFor(removedIds);
  store.state.groups = store.state.groups.filter((g) => g.id !== groupId);
  store.setSelectedId(null);
  store.setMultiSelect([]);
  afterStateChange();
}

// Rozgrupowuje wygenerowany zestaw: przestaje być generowany, elementy stają się ręczne (niezależne).
function detachAssembly(groupId) {
  const grp = store.getGroup(groupId);
  if (!grp || !grp.assembly) return;
  store.pushUndo();
  delete grp.assembly;
  store.state.elements.forEach((e) => { if (e.groupId === groupId) delete e.groupId; });
  store.state.groups = store.state.groups.filter((g) => g.id !== groupId);
  store.setSelectedId(null);
  store.setMultiSelect([]);
  afterStateChange();
}

function addHardware(type) {
  store.pushUndo();
  const existing = store.state.hardware.find((h) => h.type === type);
  if (existing) existing.count += 1;
  else store.state.hardware.push({ id: store.newId('h'), type, count: 1 });
  afterStateChange();
}

function showHelp() {
  $('help-content').innerHTML =
    hints.animationsHTML() +
    '<p><b>Tryby pracy (zakładki u góry):</b> Konstrukcja / Ustawianie / Prezentacja / Rzut — Rzut to pełnoekranowy plan 2D (ściany, drzwi, schody, nazwy pomieszczeń; kółko = zoom, środkowy przycisk = przesuń).</p>' +
    '<p><b>Skróty klawiszowe:</b> <code>1</code> Rzut · <code>2</code> Konstrukcja · <code>3</code> Ustawianie · <code>4</code> Prezentacja · <code>K</code> krawędzie · <code>C</code> kolizje · <code>G</code> siatka (cykl) · <code>F</code> kadruj · <code>H</code> tryb kinowy (prezentacja) · <code>R</code> obrót · <code>Ctrl+K</code> linia komend · <code>Ctrl+Z/Y</code> cofnij/ponów · <code>Ctrl+S</code> zapisz · <code>Esc</code> zamknij okno / wyjdź z trybu kinowego · <code>Del</code> usuń · spacja podskok kamery, W/A/S/D/Q/E sterowanie kamerą.</p>' +
    '<p><b>Pasek kontekstowy:</b> po zaznaczeniu elementu nad nim pojawia się mały pasek: duplikuj, obróć 90°, na podłogę, usuń. W DRC kliknięcie błędu wybiera i pokazuje element; w Ustawianiu najechanie na mebel delikatnie podświetla całą grupę.</p>' +
    '<p><b>Plik → Lista elementów (BOM):</b> marża % i VAT %, przycisk Oferta (gotowa do druku wycena), Rozkrój płyt, CSV; w menu Plik „Przywróć szkic” odzyskuje ostatnią autozapisaną wersję.</p>' +
    '<p><b>Commands (English):</b></p>' +
    '<div class="help-row"><code>panel</code> <code>door</code> <code>drawer</code> <code>frame</code> — add element</div>' +
    '<div class="help-row"><code>confirmat</code> <code>eccentric</code> — add connector</div>' +
    '<div class="help-row"><code>cabinet</code> <code>wardrobe</code> <code>shelf</code> <code>chest</code> — add template</div>' +
    '<div class="help-row"><code>move [x] [y] [z]</code> — move selected (mm, relative)</div>' +
    '<div class="help-row"><code>pos [x] [y] [z]</code> — set absolute position (mm)</div>' +
    '<div class="help-row"><code>floor</code> — move selected (or group) down to the floor</div>' +
    '<div class="help-row"><code>size|dim [w] [h] [t]</code> — resize selected</div>' +
    '<div class="help-row"><code>rotate [x|y|z] [deg]</code> — rotate 90° or set absolute angle</div>' +
    '<div class="help-row"><code>material &lt;id&gt;</code> / <code>mats</code> — set / list materials</div>' +
    '<div class="help-row"><code>edge [top|bottom|left|right|all] [on|off]</code> — edge banding</div>' +
    '<div class="help-row"><code>name &lt;text&gt;</code> — rename selected</div>' +
    '<div class="help-row"><code>select [next|prev|&lt;typ&gt; [n]|&lt;nazwa&gt;]</code>, <code>none</code> — select element</div>' +
    '<div class="help-row"><code>info</code> — selected properties; <code>ls [typ]</code> — element list</div>' +
    '<div class="help-row"><code>find &lt;tekst&gt;</code> / <code>find type &lt;typ&gt;</code> — select all matching elements/groups (multi-select)</div>' +
    '<div class="help-row"><code>array &lt;n&gt; &lt;x|y|z&gt; &lt;step&gt;</code> — repeat selection, e.g. <code>array 4 y 180</code></div>' +
    '<div class="help-row"><code>mirror [x|z]</code> — mirror selected/group</div>' +
    '<div class="help-row"><code>copy</code> / <code>paste</code> — clipboard; <code>undo</code> / <code>redo</code></div>' +
    '<div class="help-row"><code>tpl &lt;kind&gt; [key=value ...]</code> — add template with params, e.g. <code>tpl szafka width=900</code></div>' +
    '<div class="help-row"><code>set [key=value ...]</code> — change params of selected assembly live</div>' +
    '<div class="help-row"><code>ungroup</code> / <code>explode</code> — ungroup / detach assembly</div>' +
    '<div class="help-row"><code>add [shelf|drawer|door|divider]</code> — add part to selected assembly</div>' +
    '<div class="help-row"><code>view [persp|iso|top|left|front|side|quad]</code>, <code>render</code> — view / render mode</div>' +
    '<div class="help-row"><code>frame</code> — fit camera to room / scene</div>' +
    '<div class="help-row"><code>bom</code> <code>offer</code> <code>cut</code> <code>drc</code> — BOM / quotation / cut plan / DRC check</div>' +
    '<div class="help-row"><code>tool [move|resize|pencil|measure]</code> — active tool (pencil = draw panel on a face, measure = Metr)</div>' +
    '<div class="help-row"><code>nl &quot;dodaj szafkę 80x220x60&quot;</code>, <code>nl &quot;przesuń o 20 cm w lewo&quot;</code> — natural language (rules; LLM plug-in via nlp.registerProvider)</div>' +
    '<div class="help-row"><code>llm</code> — status modelu językowego</div>' +
    '<div class="help-row"><code>axis [free|x|y|z|auto]</code> — move direction lock</div>' +
    '<div class="help-row">Resize: type a number + <code>Enter</code> while dragging to set exact size (Esc cancels)</div>' +
    '<div class="help-row"><code>room [w] [h] [d]</code> — room size; <code>sun [hour] [day]</code>, <code>north &lt;deg&gt;</code></div>' +
    '<div class="help-row"><code>up [h]</code> <code>down [h]</code> <code>left [d]</code> <code>right [d]</code> <code>far [d]</code> <code>near [d]</code> — move selected / camera (left/right/far/near względem kierunku patrzenia)</div>' +
    '<div class="help-row"><code>delete</code> / <code>del</code> — delete selected</div>' +
    '<div class="help-row"><code>clone</code> — duplicate selected in place</div>' +
    '<div class="help-row"><code>group</code> — group multi-selected (Ctrl+click)</div>' +
    '<div class="help-row"><code>help</code> — show this help</div>' +
    '<p style="margin-top:10px">Any other input runs as JavaScript. Available: <code>store</code>, <code>scene</code>, <code>templates</code>, <code>bom</code>, <code>api</code>, <code>ui</code>, <code>addElement</code>.</p>';
  $('overlay-help').classList.remove('hidden');
}

function parseKV(arr) {
  const out = {};
  arr.forEach((a) => {
    const i = a.indexOf('=');
    if (i <= 0) return;
    const k = a.slice(0, i), raw = a.slice(i + 1);
    let v = raw;
    if (/^-?\d+(\.\d+)?$/.test(raw)) v = Number(raw);
    else if (raw === 'true') v = true;
    else if (raw === 'false') v = false;
    out[k] = v;
  });
  return out;
}

const AXIS_MODES = ['free', 'x', 'y', 'z', 'dominant'];
const AXIS_ICONS = { free: '✥', dominant: '⇢', x: '↔', y: '↕', z: '⤢' };

// Ustawia kierunek przesuwania (przycisk „Ruch po” jak narzędzia) i podświetla ikonę kierunku.
function applyAxisLockUI(mode) {
  const m = AXIS_MODES.indexOf(mode) >= 0 ? mode : 'free';
  interaction.setAxisLock(m);
  const b = $('axis-lock');
  if (!b) return m;
  b.dataset.axis = m;
  b.classList.toggle('axis-locked', m !== 'free');
  const ic = $('axis-icon'), lb = $('axis-label');
  if (ic) ic.textContent = AXIS_ICONS[m] || '✥';
  if (lb) lb.textContent = (m === 'x' || m === 'y' || m === 'z') ? m.toUpperCase() : i18n.t('axis.' + m);
  b.title = i18n.t('axis') + ': ' + ((m === 'x' || m === 'y' || m === 'z') ? m.toUpperCase() : i18n.t('axis.' + m)) + ' (kliknij, aby zmienić)';
  const menu = $('axis-menu');
  if (menu) menu.querySelectorAll('button[data-axis]').forEach((x) => x.classList.toggle('active', x.dataset.axis === m));
  return m;
}

// Widok: przycisk z rozwijanym menu w dół (stała, kwadratowa szerokość przycisku).
const VIEW_ICONS = { persp: '👁', iso: '◩', quad: '⊞', top: '▣', front: '▤', side: '▥' };
function applyViewUI(mode) {
  const map = { left: 'side' };
  const valid = ['persp', 'iso', 'quad', 'top', 'front', 'side'];
  let m = map[mode] || mode;
  if (valid.indexOf(m) < 0) m = 'persp';
  scene.setView(m);
  const lb = $('view-label');
  if (lb) lb.textContent = i18n.t('view.' + m);
  const ic = $('view-icon');
  if (ic) ic.textContent = VIEW_ICONS[m] || '👁';
  const vb = $('view-btn');
  if (vb) vb.title = i18n.t('view') + ': ' + i18n.t('view.' + m) + ' (kliknij, aby zmienić)';
  const menu = $('view-select-menu');
  if (menu) menu.querySelectorAll('button[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === m));
  if (scene.updateDimensions) scene.updateDimensions(); // wymiary mebli per widok (izo/góra/przód/bok)
  return m;
}

let renderModeApply = null;
const RENDER_LABEL_KEY = {
  'normal': 'render.normal', 'photo': 'render.photo',
  'ray-fast': 'render.rayFast', 'ray-fast-denoise': 'render.rayFastDenoise',
  'ray-smooth': 'render.raySmooth', 'ray-smooth-denoise': 'render.raySmoothDenoise',
  'ray-best': 'render.rayBest', 'ray-best-denoise': 'render.rayBestDenoise'
};
const RENDER_MODES = ['normal', 'photo', 'ray-fast', 'ray-fast-denoise', 'ray-smooth', 'ray-smooth-denoise', 'ray-best', 'ray-best-denoise'];

function applyRenderUI(mode) {
  const m = RENDER_MODES.indexOf(mode) >= 0 ? mode : 'normal';
  const lb = $('render-label');
  if (lb) lb.textContent = i18n.t(RENDER_LABEL_KEY[m] || 'render.normal');
  const ic = $('render-icon');
  if (ic) ic.textContent = m.indexOf('ray') === 0 ? '✦' : (m === 'photo' ? '◉' : '◐');
  const rb = $('render-btn');
  if (rb) rb.title = i18n.t('render.title') + ': ' + i18n.t(RENDER_LABEL_KEY[m] || 'render.normal');
  const menu = $('render-menu');
  if (menu) menu.querySelectorAll('button[data-render]').forEach((b) => b.classList.toggle('active', b.dataset.render === m));
  if (renderModeApply) renderModeApply(m);
  return m;
}

function applyGridUI(val) {
  const v = String(val);
  const ok = ['0', '0.1', '1', '10', '100'].indexOf(v) >= 0 ? v : '1';
  store.setGridSize(Number(ok) || 0);
  const lb = $('grid-label');
  if (lb) lb.textContent = ok === '0' ? i18n.t('grid.off') : (ok === '10' ? '1 cm' : (ok === '100' ? '10 cm' : ok + ' mm'));
  const menu = $('grid-menu');
  if (menu) menu.querySelectorAll('button[data-grid]').forEach((b) => b.classList.toggle('active', b.dataset.grid === ok));
  return ok;
}

function applyLayerUI(val) {
  const m = ['all', 'panels', 'joints'].indexOf(val) >= 0 ? val : 'all';
  store.setLayer(m);
  scene.updateConnectionVisibility();
  const lb = $('layer-label');
  if (lb) lb.textContent = i18n.t('layer.' + m);
  const menu = $('layer-menu');
  if (menu) menu.querySelectorAll('button[data-layer]').forEach((b) => b.classList.toggle('active', b.dataset.layer === m));
  return m;
}

function runCommand(text) {
  const t = String(text).trim();
  if (!t) return '';
  const parts = t.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const args = parts.slice(1);

  if (cmd === 'help' || cmd === '?') { showHelp(); return i18n.t('cmd.help'); }

  // Język naturalny (parser regułowy; z podłączonym providerem LLM też model)
  if (cmd === 'nl' || cmd === 'powiedz') {
    const res = nlp.run(args.join(' '), runCommand);
    return res || i18n.t('cmd.nlNoMatch');
  }
  if (cmd === 'llm') {
    const names = nlp.providerNames();
    return names.length ? ('LLM: ' + names.join(', ') + (nlp.getProvider() ? ' (aktywny: ' + nlp.getProvider() + ')' : '')) : i18n.t('cmd.llmNone');
  }

  const elMap = { panel: 'panel', door: 'door', drawer: 'drawer', frame: 'frame', confirmat: 'confirmat', eccentric: 'eccentric' };
  if (elMap[cmd] && args.length === 0) { addElement(elMap[cmd]); return i18n.t('cmd.added') + ': ' + elMap[cmd]; }

  const tplMap = { cabinet: 'szafka', wardrobe: 'szafa', shelf: 'regal', chest: 'komoda', chestdrawer: 'komoda-d', chestmix: 'komoda-mix', tv: 'rtv', nightstand: 'nocna' };
  if (tplMap[cmd] && args.length === 0) { templates.applyTemplate(tplMap[cmd]); return i18n.t('cmd.template') + ': ' + tplMap[cmd]; }

  if (cmd === 'delete' || cmd === 'del') {
    if (!store.selectedId) return i18n.t('cmd.nothing');
    deleteSelected();
    return i18n.t('cmd.deleted');
  }

  if (cmd === 'move' || cmd === 'mv') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const dx = parseFloat(args[0]) || 0;
    const dy = args.length > 1 ? (parseFloat(args[1]) || 0) : 0;
    const dz = args.length > 2 ? (parseFloat(args[2]) || 0) : 0;
    el.transform.x = store.round(el.transform.x + dx, 1);
    el.transform.y = store.round(el.transform.y + dy, 1);
    el.transform.z = store.round(el.transform.z + dz, 1);
    store.hooks.afterStateChange();
    return i18n.t('cmd.moved') + ' ' + dx + ', ' + dy + ', ' + dz;
  }

  if (cmd === 'size' || cmd === 'resize' || cmd === 'dim') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const w = parseFloat(args[0]), h = parseFloat(args[1]), d = parseFloat(args[2]);
    if (!isNaN(w)) el.width = w;
    if (!isNaN(h)) el.height = h;
    if (!isNaN(d)) { if (el.type === 'panel' || el.type === 'door') el.thickness = d; else if (el.type === 'drawer' || el.type === 'frame') el.depth = d; }
    store.hooks.afterStateChange();
    return i18n.t('cmd.resized');
  }

  if (cmd === 'rotate' || cmd === 'rot') {
    if (!store.selectedId) return i18n.t('cmd.nothing');
    const axis = ['x', 'y', 'z'].indexOf((args[0] || 'y').toLowerCase()) >= 0 ? args[0].toLowerCase() : 'y';
    const deg = parseFloat(args[1]);
    if (!isNaN(deg)) {
      const el = store.getEl(store.selectedId);
      if (!el) return i18n.t('cmd.nothing');
      store.pushUndo();
      el.transform['r' + axis] = (deg * Math.PI) / 180;
      store.hooks.afterStateChange();
      return 'obrót ' + axis + ' = ' + deg + '°';
    }
    interaction.rotateSelected(axis);
    return i18n.t('cmd.rotated') + ' ' + axis;
  }

  if (cmd === 'group') { groupSelected(); return i18n.t('cmd.grouped'); }

  if (cmd === 'clone' || cmd === 'duplicate') {
    if (!store.selectedId) return i18n.t('cmd.nothing');
    const n = cloneInPlace();
    return n ? i18n.t('cmd.cloned') + ' ' + n : i18n.t('cmd.nothing');
  }

  if (cmd === 'floor') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const ids = (el.groupId && store.pickedGroup)
      ? store.state.elements.filter((x) => x.groupId === el.groupId).map((x) => x.id)
      : [el.id];
    let minY = Infinity;
    const anchors = [];
    for (const id of ids) {
      const a = scene.elementAnchor(id);
      if (a) { anchors.push({ id }); minY = Math.min(minY, a.corner.y); }
    }
    if (!anchors.length || minY === Infinity) return i18n.t('cmd.nothing');
    const shift = -minY;
    anchors.forEach(({ id }) => {
      const m = store.getEl(id);
      if (m) m.transform.y = store.round(m.transform.y + shift, 1);
    });
    store.hooks.afterStateChange();
    return i18n.t('cmd.floored') + ' ' + store.round(shift, 1);
  }

  // --- select / info / ls / pos / dim / material / edge / name ---
  if (cmd === 'select' || cmd === 'sel' || cmd === 'none' || cmd === 'deselect') {
    const list = store.state.elements || [];
    const a0 = (args[0] || '').toLowerCase();
    if (cmd === 'none' || cmd === 'deselect' || a0 === 'none' || a0 === 'clear') {
      store.setMultiSelect([]);
      store.setPickedGroup(true);
      scene.setSelected(null);
      return 'odznaczono';
    }
    if (!list.length) return 'brak elementów';
    let el = null;
    if (a0 === 'next' || a0 === 'prev') {
      const n = list.length;
      const cur = list.findIndex((x) => x.id === store.selectedId);
      const step = a0 === 'next' ? 1 : -1;
      const idx = cur < 0 ? (step > 0 ? 0 : n - 1) : (cur + step + n) % n;
      el = list[idx];
    } else if (a0) {
      const byType = list.filter((x) => String(x.type).toLowerCase() === a0);
      const num = args[1] ? Number(args[1]) : NaN;
      if (byType.length) el = (Number.isFinite(num) && num >= 1 ? byType[Math.floor(num) - 1] : byType[0]) || null;
      if (!el) el = list.find((x) => String(x.name || '').toLowerCase().includes(a0)) || null;
    } else {
      el = list[0];
    }
    if (!el) return 'nie znaleziono: ' + args.join(' ');
    store.setMultiSelect([]);
    store.setPickedGroup(false);
    scene.setSelected(el.id);
    return 'wybrano: ' + (el.name || el.type) + ' [' + el.type + ']';
  }

  if (cmd === 'find' || cmd === 'szukaj') {
    const list = store.state.elements || [];
    const q = args.join(' ').toLowerCase().trim();
    if (!q) return 'find <tekst> | find type <typ>';
    let hits;
    if (args[0].toLowerCase() === 'type' && args[1]) {
      const tp = args[1].toLowerCase();
      hits = list.filter((x) => String(x.type).toLowerCase() === tp);
    } else {
      hits = list.filter((x) => {
        if (String(x.name || '').toLowerCase().indexOf(q) >= 0) return true;
        if (x.groupId) { const g = store.getGroup(x.groupId); if (g && String(g.name || '').toLowerCase().indexOf(q) >= 0) return true; }
        return false;
      });
    }
    if (!hits.length) return 'brak dopasowań: ' + q;
    const ids = hits.map((x) => x.id);
    store.setMultiSelect(ids);
    store.setPickedGroup(false);
    scene.setSelected(ids[0]);
    return i18n.t('cmd.found') + ' ' + ids.length + ': ' + (hits[0].name || hits[0].type);
  }

  if (cmd === 'stats') return toggleStats();

  if (cmd === 'info') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const tr = el.transform || {};
    const dims = [el.width, el.height, el.thickness != null ? el.thickness : el.depth].filter((v) => v != null).join('×');
    const md = store.materialDef(el.materialId);
    const rot = ['rx', 'ry', 'rz'].map((k) => Math.round(((tr[k] || 0) * 180) / Math.PI)).join('/');
    return (el.name || el.type) + ' [' + el.type + '] ' + dims + ' mm @ ' +
      Math.round(tr.x || 0) + ',' + Math.round(tr.y || 0) + ',' + Math.round(tr.z || 0) +
      ' rot ' + rot + '°' + (md ? ' ' + (md.name || md.id) : '') + (el.groupId ? ' (grupa)' : '');
  }

  if (cmd === 'ls' || cmd === 'list') {
    const list = store.state.elements || [];
    if (args[0]) {
      const f = args[0].toLowerCase();
      const m = list.filter((x) => String(x.type).toLowerCase() === f || String(x.name || '').toLowerCase().includes(f));
      if (!m.length) return 'brak';
      return m.map((x, i) => (i + 1) + '.' + (x.name || x.type) + ' @' + Math.round(x.transform.x || 0) + ',' + Math.round(x.transform.y || 0) + ',' + Math.round(x.transform.z || 0)).join(' | ');
    }
    if (!list.length) return 'brak elementów';
    const counts = {};
    list.forEach((x) => { counts[x.type] = (counts[x.type] || 0) + 1; });
    return list.length + ' elem.: ' + Object.keys(counts).map((k) => k + '×' + counts[k]).join(', ');
  }

  if (cmd === 'pos' || cmd === 'at') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const x = parseFloat(args[0]), y = parseFloat(args[1]), z = parseFloat(args[2]);
    store.pushUndo();
    if (!isNaN(x)) el.transform.x = store.round(x, 1);
    if (!isNaN(y)) el.transform.y = store.round(y, 1);
    if (!isNaN(z)) el.transform.z = store.round(z, 1);
    store.hooks.afterStateChange();
    return 'pozycja: ' + el.transform.x + ', ' + el.transform.y + ', ' + el.transform.z;
  }

  if (cmd === 'material' || cmd === 'mat' || cmd === 'mats' || cmd === 'materials') {
    const mats = store.state.materials || [];
    const el = store.getEl(store.selectedId);
    if (!args[0] || cmd === 'mats' || cmd === 'materials') {
      return 'materiały: ' + mats.map((m) => m.id).join(', ');
    }
    if (!el) return i18n.t('cmd.nothing');
    const q = args[0].toLowerCase();
    const md = mats.find((m) => String(m.id).toLowerCase() === q) || mats.find((m) => String(m.name || '').toLowerCase().includes(q));
    if (!md) return 'brak materiału: ' + args[0];
    store.pushUndo();
    const ids = (store.multiSelect && store.multiSelect.length > 1) ? store.multiSelect : [el.id];
    ids.forEach((id) => { const e = store.getEl(id); if (e) e.materialId = md.id; });
    store.hooks.afterStateChange();
    return 'materiał: ' + (md.name || md.id);
  }

  if (cmd === 'edge') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const side = (args[0] || 'all').toLowerCase();
    const on = !(args[1] && ['off', '0', 'false', 'no', 'nie'].includes(args[1].toLowerCase()));
    store.pushUndo();
    if (!el.edgeBanding) el.edgeBanding = { top: false, bottom: false, left: false, right: false };
    const sides = side === 'all' ? ['top', 'bottom', 'left', 'right'] : [side];
    sides.forEach((s) => { if (s in el.edgeBanding) el.edgeBanding[s] = on; });
    store.hooks.afterStateChange();
    return 'okleina ' + side + ': ' + (on ? 'on' : 'off');
  }

  if (cmd === 'name') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    if (!args.length) return 'nazwa: ' + (el.name || '');
    store.pushUndo();
    el.name = args.join(' ');
    store.hooks.afterStateChange();
    return 'nazwa: ' + el.name;
  }

  if (cmd === 'undo') { store.undo(); return 'cofnięto'; }
  if (cmd === 'redo') { store.redo(); return 'ponowiono'; }
  if (cmd === 'copy') { copySelection(); return clipboard ? 'skopiowano ' + clipboard.els.length : i18n.t('cmd.nothing'); }
  if (cmd === 'paste') { pasteSelectionAction(); return 'wklejono'; }

  if (cmd === 'array') {
    if (!store.selectedId) return i18n.t('cmd.nothing');
    const n = Math.max(2, Math.min(50, Math.round(parseFloat(args[0]) || 2)));
    const axis = ['x', 'y', 'z'].indexOf((args[1] || 'y').toLowerCase()) >= 0 ? args[1].toLowerCase() : 'y';
    const step = parseFloat(args[2]);
    if (isNaN(step)) return 'array <n> <oś> <odstęp mm>, np. array 4 y 180';
    const snap = captureSelection();
    if (!snap || !snap.els.length) return i18n.t('cmd.nothing');
    store.pushUndo();
    const off = { x: axis === 'x' ? step : 0, y: axis === 'y' ? step : 0, z: axis === 'z' ? step : 0 };
    const created = [];
    for (let i = 1; i < n; i++) {
      const newEls = snap.els.map((e) => {
        const c = store.clone(e);
        c.id = store.newId();
        c.transform = Object.assign({}, c.transform, {
          x: (c.transform.x || 0) + off.x * i,
          y: (c.transform.y || 0) + off.y * i,
          z: (c.transform.z || 0) + off.z * i
        });
        return c;
      });
      if (snap.isGroup && snap.group) {
        const gid = store.newId('g');
        newEls.forEach((e) => { e.groupId = gid; });
        const ng = store.clone(snap.group);
        ng.id = gid;
        ng.memberIds = newEls.map((e) => e.id);
        if (ng.assembly && ng.assembly.origin) {
          ng.assembly.origin = { x: (ng.assembly.origin.x || 0) + off.x * i, y: (ng.assembly.origin.y || 0) + off.y * i, z: (ng.assembly.origin.z || 0) + off.z * i };
        }
        store.state.groups.push(ng);
      }
      store.state.elements = store.state.elements.concat(newEls);
      created.push.apply(created, newEls);
    }
    store.setPickedGroup(!!snap.isGroup);
    store.setMultiSelect(created.map((e) => e.id));
    store.setSelectedId(created[created.length - 1].id);
    store.hooks.afterStateChange();
    return 'array: ' + n + ' × ' + axis + ' co ' + step + ' mm';
  }

  if (cmd === 'mirror') {
    const axis = (args[0] || 'x').toLowerCase() === 'z' ? 'z' : 'x';
    if (!store.selectedId) return i18n.t('cmd.nothing');
    const el0 = store.getEl(store.selectedId);
    if (!el0) return i18n.t('cmd.nothing');
    const snap = captureSelection();
    if (!snap || !snap.els.length) return i18n.t('cmd.nothing');
    const ids = (snap.isGroup && el0.groupId)
      ? store.state.elements.filter((x) => x.groupId === el0.groupId).map((x) => x.id)
      : [el0.id];
    const els = ids.map((id) => store.getEl(id)).filter(Boolean);
    const xs = els.map((e) => e.transform[axis] || 0);
    const c = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2;
    store.pushUndo();
    els.forEach((e) => {
      e.transform[axis] = store.round(2 * c - (e.transform[axis] || 0), 1);
      if (axis === 'x') {
        e.transform.ry = -(e.transform.ry || 0);
        e.transform.rz = -(e.transform.rz || 0);
      } else {
        e.transform.ry = -(e.transform.ry || 0);
        e.transform.rx = -(e.transform.rx || 0);
      }
    });
    store.hooks.afterStateChange();
    return 'odbicie względem osi ' + axis;
  }

  if (cmd === 'ungroup' || cmd === 'explode') {
    const el = store.getEl(store.selectedId);
    const gid = args[0] || (el && el.groupId);
    const grp = gid ? store.getGroup(gid) : null;
    if (!grp) return 'brak grupy';
    if (cmd === 'ungroup') { ungroup(gid); return 'rozgrupowano'; }
    detachAssembly(gid);
    return 'rozbito zestaw';
  }

  if (cmd === 'tpl' || cmd === 'template') {
    const a0 = (args[0] || '').toLowerCase();
    const map = { cabinet: 'szafka', wardrobe: 'szafa', shelf: 'regal', chest: 'komoda', chestdrawer: 'komoda-d', chestmix: 'komoda-mix', tv: 'rtv', nightstand: 'nocna' };
    const kind = map[a0] || (templates.getTemplate(a0) ? a0 : null);
    if (!kind) return 'znane szablony: ' + templates.TEMPLATES.map((x) => x.kind).join(', ');
    const kv = parseKV(args.slice(1));
    templates.applyTemplate(kind, kv);
    return 'szablon: ' + kind + (Object.keys(kv).length ? ' ' + JSON.stringify(kv) : '');
  }

  if (cmd === 'set') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const gid = el.groupId;
    const grp = gid ? store.getGroup(gid) : null;
    if (!grp || !grp.assembly) return 'zaznaczenie nie jest zestawem parametrycznym';
    const kv = parseKV(args);
    if (!Object.keys(kv).length) return 'parametry: ' + JSON.stringify(grp.assembly.params);
    templates.updateAssemblyParams(gid, kv);
    return 'zestaw: ' + JSON.stringify(kv);
  }

  if (cmd === 'axis') {
    let m = (args[0] || '').toLowerCase();
    if (m === 'auto') m = 'dominant';
    if (AXIS_MODES.indexOf(m) < 0) return 'kierunek ruchu: free, x, y, z, auto';
    applyAxisLockUI(m);
    return 'ruch: ' + m;
  }

  if (cmd === 'tool') {
    const t = (args[0] || '').toLowerCase();
    if (['move', 'resize', 'pencil', 'measure'].indexOf(t) < 0) return 'narzędzia: move, resize, pencil, measure';
    store.setTool(t);
    if (t !== 'measure' && interaction.clearMeasure) interaction.clearMeasure();
    ['tool-move', 'tool-resize', 'tool-pencil', 'tool-measure'].forEach((id) => {
      const b = $(id);
      if (b) b.classList.toggle('active', id === 'tool-' + t);
    });
    if (t !== 'resize') scene.hideFaceHighlight();
    return 'narzędzie: ' + t;
  }

  if (cmd === 'add') {
    const what = (args[0] || '').toLowerCase();
    const map = { shelf: 'shelf', polka: 'shelf', półka: 'shelf', drawer: 'drawers', drawers: 'drawers', szuflada: 'drawers', door: 'door', doors: 'door', drzwi: 'door', divider: 'divider', przegroda: 'divider' };
    if (!map[what]) return 'add: shelf, drawer, door, divider';
    const el = store.getEl(store.selectedId);
    if (!el || !el.groupId) return 'zaznacz element zestawu';
    const ok = templates.arrangementAdd(el.groupId, map[what]);
    return ok ? 'dodano: ' + map[what] : 'nie udało się dodać';
  }

  if (cmd === 'view') {
    const mode = (args[0] || '').toLowerCase();
    const valid = ['persp', 'top', 'left', 'front', 'side', 'iso', 'quad'];
    if (valid.indexOf(mode) < 0) return 'widoki: ' + valid.join(', ');
    const m = applyViewUI(mode);
    return 'widok: ' + m;
  }

  if (cmd === 'frame') {
    applyViewUI('persp');
    scene.frameRoom();
    return 'kadr: pomieszczenie w widoku';
  }
  if (cmd === 'bom') { const b = document.getElementById('btn-bom'); if (b) b.click(); return 'lista elementów (BOM)'; }
  if (cmd === 'offer') { const b = document.getElementById('bom-offer'); if (b) b.click(); return 'oferta do druku'; }
  if (cmd === 'cut') { const b = document.getElementById('btn-cut'); if (b) b.click(); return 'rozkrój płyt'; }
  if (cmd === 'drc') { const d = document.getElementById('btn-drc'); if (d) d.click(); return 'kontrola DRC'; }

  if (cmd === 'render') {
    const mode = (args[0] || '').toLowerCase();
    if (!mode) return 'tryby: ' + RENDER_MODES.join(', ');
    if (RENDER_MODES.indexOf(mode) < 0) return 'tryby: ' + RENDER_MODES.join(', ');
    applyRenderUI(mode);
    return 'render: ' + mode;
  }

  if (cmd === 'room') {
    const r = Object.assign({}, store.room);
    const kv = parseKV(args);
    if (Object.keys(kv).length) {
      if (kv.w != null) r.width = kv.w;
      if (kv.h != null) r.height = kv.h;
      if (kv.d != null) r.depth = kv.d;
    } else {
      const w = parseFloat(args[0]), h = parseFloat(args[1]), d = parseFloat(args[2]);
      if (!isNaN(w)) r.width = w;
      if (!isNaN(h)) r.height = h;
      if (!isNaN(d)) r.depth = d;
      if (isNaN(w) && isNaN(h) && isNaN(d)) return 'pokój: ' + r.width + '×' + r.height + '×' + r.depth + ' mm (room <w> <h> <d>)';
    }
    store.setRoom(r);
    const rw = $('room-w'), rh = $('room-h'), rd = $('room-d');
    if (rw) rw.value = r.width || '';
    if (rh) rh.value = r.height || '';
    if (rd) rd.value = r.depth || '';
    scene.updateGrid();
    scene.updateRoom();
    scene.buildScene();
    scene.applyHighlight();
    return 'pokój: ' + r.width + '×' + r.height + '×' + r.depth + ' mm';
  }

  if (cmd === 'sun' || cmd === 'north') {
    const s = Object.assign({}, store.sun);
    if (cmd === 'north') {
      const n = parseFloat(args[0]);
      if (isNaN(n)) return 'north <stopnie> (0=N, 90=E)';
      s.north = n;
    } else {
      if (args[0] === 'on' || args[0] === 'off') s.enabled = args[0] === 'on';
      else {
        const hour = parseFloat(args[0]);
        if (!isNaN(hour)) s.hour = Math.max(0, Math.min(24, hour));
        const day = parseFloat(args[1]);
        if (!isNaN(day)) s.day = Math.max(1, Math.min(365, day));
      }
    }
    store.setSun(s);
    const eh = $('sun-hour'), en = $('sun-north'), ee = $('sun-enabled');
    if (eh) eh.value = s.hour;
    if (en) en.value = s.north;
    if (ee) ee.checked = !!s.enabled;
    const hv = $('sun-hour-val');
    if (hv) { const hh = Math.floor(s.hour), mm = Math.round((s.hour - hh) * 60); hv.textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'); }
    scene.updateSun();
    return 'słońce: ' + s.hour + ':00, północ ' + s.north + '°' + (s.enabled ? '' : ' (wył.)');
  }

  // ruch kamery: up/down/left/right/far/near (kierunki zależne od patrzenia kamery)
  if (['up', 'down', 'left', 'right', 'far', 'near'].indexOf(cmd) >= 0) {
    const d = parseFloat(args[0]) || 0;
    const cam = scene.camera, tgt = scene.controls.target;
    const fwd = new THREE.Vector3().subVectors(tgt, cam.position); fwd.y = 0; fwd.normalize();
    const useXForward = Math.abs(fwd.x) >= Math.abs(fwd.z);
    const fwdSign = (useXForward ? fwd.x : fwd.z) >= 0 ? 1 : -1;
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
    const sideSign = (useXForward ? right.z : right.x) >= 0 ? 1 : -1;
    // wektor ruchu wzdłuż osi głównych świata (kamera tylko wybiera, która oś to lewo/prawo i przód/tył)
    let vec;
    if (cmd === 'up') vec = new THREE.Vector3(0, d, 0);
    else if (cmd === 'down') vec = new THREE.Vector3(0, -d, 0);
    else if (cmd === 'left') vec = useXForward ? new THREE.Vector3(0, 0, -sideSign * d) : new THREE.Vector3(-sideSign * d, 0, 0);
    else if (cmd === 'right') vec = useXForward ? new THREE.Vector3(0, 0, sideSign * d) : new THREE.Vector3(sideSign * d, 0, 0);
    else if (cmd === 'far') vec = useXForward ? new THREE.Vector3(fwdSign * d, 0, 0) : new THREE.Vector3(0, 0, fwdSign * d);
    else vec = useXForward ? new THREE.Vector3(-fwdSign * d, 0, 0) : new THREE.Vector3(0, 0, -fwdSign * d); // near
    // zaznaczony obiekt ma pierwszeństwo; kamera tylko gdy nic nie jest zaznaczone
    const el = store.getEl(store.selectedId);
    if (el) {
      el.transform.x = store.round(el.transform.x + vec.x, 1);
      el.transform.y = store.round(el.transform.y + vec.y, 1);
      el.transform.z = store.round(el.transform.z + vec.z, 1);
      store.hooks.afterStateChange();
      return i18n.t('cmd.moved') + ' ' + cmd + ' ' + d;
    }
    if (cmd === 'far' || cmd === 'near') vec.multiplyScalar(-1); // kamera: far/near działają odwrotnie
    cam.position.add(vec);
    tgt.add(vec);
    scene.controls.update();
    return 'kamera ' + cmd + ' ' + d;
  }

  try {
    const fn = new Function('store', 'scene', 'templates', 'bom', 'api', 'ui', 'addElement', 'return (' + t + ');');
    const r = fn(store, scene, templates, bom, api, ui, addElement);
    return r === undefined ? '✓ ok' : String(r);
  } catch (err) {
    return i18n.t('cmd.error') + ': ' + err.message + ' — ' + i18n.t('cmd.helpHint');
  }
}


function renderTemplates() {
  const grid = $('templates-grid');
  grid.innerHTML = '';
  grid.className = 'tpl-cats';
  const makeCard = (t) => {
    const b = document.createElement('button');
    b.className = 'tpl-card';
    const icon = document.createElement('span');
    icon.className = 'tpl-icon';
    const img = document.createElement('img');
    img.src = 'icons/' + t.kind + '.png';
    img.alt = '';
    img.onerror = () => { icon.textContent = t.icon || '🪑'; img.remove(); };
    icon.appendChild(img);
    const label = document.createElement('span');
    label.textContent = t.label();
    b.appendChild(icon);
    b.appendChild(label);
    b.onclick = () => { templates.applyTemplate(t.kind); $('overlay-templates').classList.add('hidden'); };
    return b;
  };
  const searchEl = $('templates-search');
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
  const q = norm(searchEl ? searchEl.value.trim() : '');
  const matches = (t) => !q || norm(t.label()).indexOf(q) >= 0 || norm(t.kind).indexOf(q) >= 0;
  const groups = templates.TEMPLATE_CATEGORIES.map((c) => ({
    key: c.key,
    items: c.kinds.map((k) => templates.getTemplate(k)).filter((t) => t && matches(t))
  })).filter((g) => g.items.length);
  const known = new Set();
  groups.forEach((g) => g.items.forEach((t) => known.add(t.kind)));
  const rest = templates.TEMPLATES.filter((t) => !known.has(t.kind) && matches(t));
  if (rest.length) groups.push({ key: 'other', items: rest });
  if (!groups.length) {
    const empty = document.createElement('div');
    empty.className = 'hint tpl-empty';
    empty.textContent = i18n.t('tpl.noResults');
    grid.appendChild(empty);
    return;
  }
  groups.forEach((g) => {
    const sec = document.createElement('div');
    sec.className = 'tpl-cat';
    sec.dataset.cat = g.key;
    const h = document.createElement('div');
    h.className = 'tpl-cat-title';
    h.textContent = i18n.t('tpl.cat.' + g.key);
    const inner = document.createElement('div');
    inner.className = 'templates-grid';
    g.items.forEach((t) => inner.appendChild(makeCard(t)));
    sec.appendChild(h);
    sec.appendChild(inner);
    grid.appendChild(sec);
  });
}

function selectAll() {
  const ids = store.state.elements.filter((el) => ['panel', 'door', 'drawer', 'frame'].indexOf(el.type) >= 0).map((el) => el.id);
  if (!ids.length) return;
  store.setMultiSelect(ids.slice());
  store.setPickedGroup(false);
  scene.setSelected(ids[0]);
}

let ctxTargetId = null;
let ctxPending = null;
let savedMouseButtons = null;

function pauseRightOrbit() {
  if (!savedMouseButtons) savedMouseButtons = scene.controls.mouseButtons;
  scene.controls.mouseButtons = { LEFT: savedMouseButtons.LEFT, MIDDLE: savedMouseButtons.MIDDLE, RIGHT: null };
}
function resumeRightOrbit() {
  if (savedMouseButtons) { scene.controls.mouseButtons = savedMouseButtons; savedMouseButtons = null; }
}
function hideCtxMenu() {
  const m = $('ctx-menu');
  if (m) m.classList.add('hidden');
  ctxTargetId = null;
  resumeRightOrbit();
}
function showCtxMenu(e, elId) {
  const menu = $('ctx-menu');
  if (!menu) return;
  ctxTargetId = elId;
  const el = store.getEl(elId);
  const grp = (el && el.groupId) ? store.getGroup(el.groupId) : null;
  const item = (label, act, danger) => '<div class="ctx-item' + (danger ? ' danger' : '') + '" data-act="' + act + '">' + label + '</div>';
  let html = (grp && grp.assembly)
    ? item('↻ Obróć Y (cały zestaw)', 'rot:y')
    : item('↻ Obróć X', 'rot:x') + item('↻ Obróć Y', 'rot:y') + item('↻ Obróć Z', 'rot:z');
  html += '<div class="ctx-sep"></div>' + item('⧉ Duplikuj', 'dup');
  if (grp) {
    html += '<div class="ctx-sep"></div>';
    html += grp.assembly ? item('Rozgrupuj (ręczna edycja)', 'detach') : item('Rozgrupuj', 'ungroup');
    html += item('🗑 Usuń cały mebel', 'delgroup', true);
  }
  html += '<div class="ctx-sep"></div>' + item('Usuń', 'delete', true);
  menu.innerHTML = html;
  menu.style.left = Math.min(e.clientX, window.innerWidth - 200) + 'px';
  menu.style.top = e.clientY + 'px';
  menu.classList.remove('hidden');
  resumeRightOrbit();
}
function ctxRotate(elId, axis) {
  const el = store.getEl(elId);
  if (!el) return;
  if (el.groupId) {
    const grp = store.getGroup(el.groupId);
    if (grp && grp.assembly) { if (axis === 'y') templates.rotateAssembly(el.groupId); return; }
    if (templates.rotateGroup(el.groupId, axis)) return;
  }
  store.pushUndo();
  const key = axis === 'x' ? 'rx' : (axis === 'y' ? 'ry' : 'rz');
  el.transform[key] = ((el.transform[key] || 0) + Math.PI / 2) % (Math.PI * 2);
  if (el.transform[key] < 0) el.transform[key] += Math.PI * 2;
  afterStateChange();
}
function initContextMenu() {
  const canvas = $('canvas');
  const menu = $('ctx-menu');
  if (!canvas || !menu) return;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 2) return;
    // Shift+PPN = przesuwanie kamery (nigdy nie blokujemy go meblem i nie pokazujemy menu); izometria: PPM obraca widok
    if (e.shiftKey || scene.getView() === 'iso') { ctxPending = null; return; }
    const hit = interaction.pick(e);
    if (hit && hit.elId && store.getEl(hit.elId)) {
      ctxPending = { elId: hit.elId, x: e.clientX, y: e.clientY };
    } else {
      ctxPending = null;
    }
  }, true);
  canvas.addEventListener('contextmenu', (e) => {
    // długie przytrzymanie na dotyku (oraz menu przeglądarki) nie może przykrywać własnego menu
    if (e.button !== 2) { e.preventDefault(); ctxPending = null; return; }
    if (e.shiftKey || scene.getView() === 'iso') { e.preventDefault(); ctxPending = null; return; }
    if (ctxPending) {
      e.preventDefault();
      // menu tylko po kliknięciu (bez przeciągania) — przesuwanie kamery PPM nad meblem nie otwiera menu
      const moved = Math.hypot(e.clientX - ctxPending.x, e.clientY - ctxPending.y);
      if (moved <= 5) showCtxMenu(e, ctxPending.elId);
      ctxPending = null;
    }
  });
  canvas.addEventListener('pointerup', (e) => { if (e.button === 2) resumeRightOrbit(); });
  menu.addEventListener('click', (e) => {
    const it = e.target.closest('.ctx-item');
    if (!it) return;
    const act = it.dataset.act;
    const elId = ctxTargetId;
    hideCtxMenu();
    if (!elId) return;
    const el = store.getEl(elId);
    if (act === 'delete') { store.setSelectedId(elId); store.hooks.deleteSelected(); }
    else if (act === 'delgroup') { if (el && el.groupId) deleteGroupAll(el.groupId); }
    else if (act === 'dup') { store.setSelectedId(elId); store.setPickedGroup(!!(el && el.groupId)); duplicateSelected(); }
    else if (act === 'detach') { if (el && el.groupId) store.hooks.detachAssembly(el.groupId); }
    else if (act === 'ungroup') { if (el && el.groupId) store.hooks.ungroup(el.groupId); }
    else if (act.indexOf('rot:') === 0) ctxRotate(elId, act.slice(4));
  });
  document.addEventListener('click', (e) => { if (!menu.classList.contains('hidden') && !menu.contains(e.target)) hideCtxMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideCtxMenu(); });
}

function bindEvents() {
  // Hamburger zamiast „Plik” — menu główne na początku paska (jak w Androidzie).
  const menuBtnWrap = $('btn-file') && $('btn-file').closest('.file-menu');
  if (menuBtnWrap && $('topbar')) $('topbar').prepend(menuBtnWrap);
  document.querySelectorAll('.elbtn[data-add]').forEach((b) => b.addEventListener('click', () => addElement(b.dataset.add)));
  document.querySelectorAll('.hwbtn').forEach((b) => b.addEventListener('click', () => addHardware(b.dataset.hw)));
  const btnTpl = $('btn-templates');
  if (btnTpl) btnTpl.onclick = () => {
    const se = $('templates-search');
    if (se) se.value = '';
    renderTemplates();
    $('overlay-templates').classList.remove('hidden');
    if (se) setTimeout(() => se.focus(), 30);
  };
  const tplSearch = $('templates-search');
  if (tplSearch) tplSearch.oninput = () => renderTemplates();
  initWardrobeWizard();
  $('btn-decorations').onclick = () => { renderDecorations(); $('overlay-decorations').classList.remove('hidden'); };
  $('btn-group').onclick = groupSelected;
  $('btn-select-all').onclick = selectAll;
  const btnConnect = $('btn-connect');
  if (btnConnect) btnConnect.onclick = connectSelected;
  const btnConnectDo = $('btn-connect-do');
  if (btnConnectDo) btnConnectDo.onclick = doConnect;
  const btnConnectCancel = $('btn-connect-cancel');
  if (btnConnectCancel) btnConnectCancel.onclick = () => $('overlay-connect').classList.add('hidden');
  initContextMenu();
  const closePanels = () => {
    ['left', 'right'].forEach((p) => { const e = $(p); if (e) e.classList.remove('open'); });
    const bd = $('panel-backdrop');
    if (bd) bd.classList.add('hidden');
    document.body.classList.remove('panel-open');
  };
  const togglePanel = (which) => {
    const el = $(which);
    const open = el.classList.contains('open');
    ['left', 'right'].forEach((p) => { const e = $(p); if (e) e.classList.remove('open'); });
    const bd = $('panel-backdrop');
    if (!open) {
      el.classList.add('open');
      if (bd) bd.classList.remove('hidden');
      document.body.classList.add('panel-open');
    } else {
      if (bd) bd.classList.add('hidden');
      document.body.classList.remove('panel-open');
    }
  };
  $('btn-panel-left').onclick = () => togglePanel('left');
  $('btn-panel-right').onclick = () => togglePanel('right');
  if ($('panel-backdrop')) $('panel-backdrop').onclick = closePanels;

  // Zwijanie paneli bocznych (desktop) — stan zapamiętany, widok 3D dostaje więcej miejsca.
  try {
    if (localStorage.getItem('stolarz_hide_left') === '1') document.body.classList.add('hide-left');
    if (localStorage.getItem('stolarz_hide_right') === '1') document.body.classList.add('hide-right');
  } catch (e) {}
  const syncSideToggles = () => {
    const bl = $('btn-toggle-left'), br = $('btn-toggle-right');
    if (bl) bl.classList.toggle('off', document.body.classList.contains('hide-left'));
    if (br) br.classList.toggle('off', document.body.classList.contains('hide-right'));
  };
  const toggleSide = (side) => {
    const on = document.body.classList.toggle(side === 'left' ? 'hide-left' : 'hide-right');
    try { localStorage.setItem('stolarz_hide_' + side, on ? '1' : '0'); } catch (e) {}
    syncSideToggles();
    window.dispatchEvent(new Event('resize'));
    if (store.workMode === 'plan') drawPlanFull();
  };
  const isMobileLayout = () => window.matchMedia('(max-width: 820px)').matches;
  const syncPanelCloseButtons = () => {
    const m = isMobileLayout();
    const bl = $('btn-toggle-left'), br = $('btn-toggle-right');
    if (bl) { bl.textContent = m ? '✕' : '◧'; bl.title = m ? 'Zamknij panel elementów' : 'Zwiń panel boczny'; }
    if (br) { br.textContent = m ? '✕' : '◨'; br.title = m ? 'Zamknij panel właściwości' : 'Zwiń panel właściwości'; }
  };
  syncPanelCloseButtons();
  window.addEventListener('resize', syncPanelCloseButtons);
  if ($('btn-toggle-left')) $('btn-toggle-left').onclick = () => { if (isMobileLayout()) closePanels(); else toggleSide('left'); };
  if ($('btn-toggle-right')) $('btn-toggle-right').onclick = () => { if (isMobileLayout()) closePanels(); else toggleSide('right'); };
  if ($('btn-float-left')) $('btn-float-left').onclick = () => toggleSide('left');
  if ($('btn-float-right')) $('btn-float-right').onclick = () => toggleSide('right');
  syncSideToggles();

  // Zwijane sekcje panelu bocznego: zapamiętaj stan otwarcia.
  document.querySelectorAll('details.side-sec').forEach((d) => {
    if (!d.id) return;
    try {
      const v = localStorage.getItem('stolarz_sec_' + d.id);
      if (v === '1') d.open = true; else if (v === '0') d.open = false;
    } catch (e) {}
    d.addEventListener('toggle', () => { try { localStorage.setItem('stolarz_sec_' + d.id, d.open ? '1' : '0'); } catch (e) {} });
  });

  $('btn-new').onclick = api.newProject;
  $('btn-save').onclick = api.saveProject;
  $('btn-open').onclick = api.openProjects;
  $('btn-download').onclick = api.downloadProject;
  refreshDraftButton();
  if ($('btn-restore-draft')) $('btn-restore-draft').onclick = () => {
    try {
      const d = JSON.parse(localStorage.getItem('stolarz_draft') || 'null');
      if (!d) return;
      store.applyProjectData(d);
      store.setSelectedId(null);
      store.clearHistory();
      store.hooks.afterStateChange();
      if (store.hooks.afterProjectLoad) store.hooks.afterProjectLoad();
      $('file-menu').classList.add('hidden');
    } catch (e) { alert('Nie udało się przywrócić szkicu: ' + e.message); }
  };
  if ($('btn-draft-history')) $('btn-draft-history').onclick = () => { renderDraftHistory(); $('overlay-draft-history').classList.remove('hidden'); };
  // PWA: instalacja aplikacji (Android/Chrome — beforeinstallprompt)
  let deferredInstall = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstall = e;
    const b = $('btn-install-pwa');
    if (b) b.classList.remove('hidden');
  });
  if ($('btn-install-pwa')) $('btn-install-pwa').onclick = async () => {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    try { await deferredInstall.userChoice; } catch (e) {}
    deferredInstall = null;
    $('btn-install-pwa').classList.add('hidden');
    $('file-menu').classList.add('hidden');
  };
  window.addEventListener('appinstalled', () => { const b = $('btn-install-pwa'); if (b) b.classList.add('hidden'); });
  // Ujęcia kamery (sloty 1-4, prezentacja)
  const SHOT_KEY = 'stolarz_shots';
  const readShots = () => { try { const a = JSON.parse(localStorage.getItem(SHOT_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  document.querySelectorAll('[data-shot-save]').forEach((b) => {
    b.onclick = () => {
      const i = Number(b.dataset.shotSave);
      const arr = readShots();
      arr[i] = scene.getCamState();
      try { localStorage.setItem(SHOT_KEY, JSON.stringify(arr)); } catch (e) {}
      const old = b.textContent;
      b.textContent = '✓';
      setTimeout(() => { b.textContent = i18n.t('shot.save'); }, 900);
    };
  });
  document.querySelectorAll('[data-shot-go]').forEach((b) => {
    b.onclick = () => {
      const i = Number(b.dataset.shotGo);
      const st = readShots()[i];
      if (st) scene.setCamState(st);
    };
  });
  $('btn-fbx').onclick = exportFBX;
  $('file-import').onchange = (e) => { if (e.target.files[0]) api.importProject(e.target.files[0]); e.target.value = ''; };
  $('btn-file').onclick = (e) => { e.stopPropagation(); $('file-menu').classList.toggle('hidden'); };
  $('file-menu').addEventListener('click', () => $('file-menu').classList.add('hidden'));
  document.addEventListener('click', () => $('file-menu').classList.add('hidden'));
  $('btn-cmd').onclick = () => {
    const c = $('cmd-bar');
    c.classList.toggle('hidden');
    if (!c.classList.contains('hidden')) $('cmd-input').focus();
  };
  $('btn-undo').onclick = store.undo;
  $('btn-redo').onclick = store.redo;
  try { const ps = JSON.parse(localStorage.getItem('stolarz_pricing') || 'null'); if (ps) bom.setPricingSettings(ps.marginPct, ps.vatPct); } catch (e) {}
  try {
    const co = JSON.parse(localStorage.getItem('stolarz_offer_party') || 'null');
    if (co && $('offer-client')) $('offer-client').value = co.client || '';
    if (co && $('offer-contractor')) $('offer-contractor').value = co.contractor || '';
  } catch (e) {}
  // Zakres eksportu: wszystko albo tylko zaznaczenie (z całymi meblami — groupId)
  const bomScope = () => ($('bom-selection') && $('bom-selection').checked) ? 'selection' : null;
  const renderBOM = () => {
    const ps = bom.getPricingSettings();
    if ($('price-margin')) $('price-margin').value = ps.marginPct;
    if ($('price-vat')) $('price-vat').value = ps.vatPct;
    const scope = bomScope();
    if (scope) {
      const ids = store.scopeIds(scope);
      if (!ids || !ids.size) { $('bom-content').innerHTML = '<p class="hint">' + i18n.t('bom.noSel') + '</p>'; return; }
    }
    $('bom-content').innerHTML = bom.bomHTML($('bom-group').checked, scope) + bom.pricingHTML(scope);
  };
  $('btn-bom').onclick = () => { renderBOM(); $('overlay-bom').classList.remove('hidden'); };
  $('cmd-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const out = runCommand($('cmd-input').value);
      $('cmd-output').textContent = out || '';
      $('cmd-input').value = '';
      e.preventDefault();
    }
  });
  $('btn-drc').onclick = () => { $('drc-content').innerHTML = drc.drcHTML(); $('overlay-drc').classList.remove('hidden'); };
  if ($('drc-autofix')) $('drc-autofix').onclick = () => {
    store.pushUndo('Auto-naprawa DRC');
    const n = drc.autoFix();
    if (n) afterStateChange();
    $('drc-content').innerHTML = drc.drcHTML();
    $('cmd-output').textContent = n ? ('DRC: automatycznie naprawiono ' + n + ' usterek') : 'DRC: brak automatycznych poprawek';
  };
  // Klikalne bledy DRC: wybierz element (lub grupe) i podjedz kamera
  const focusDrcIssue = (elId, gid) => {
    let id = elId;
    if (!id && gid) {
      const m = store.state.elements.find((e) => e.groupId === gid && ['panel', 'door', 'drawer', 'frame'].indexOf(e.type) >= 0) || store.state.elements.find((e) => e.groupId === gid);
      if (m) id = m.id;
    }
    if (!id) return;
    const el = store.getEl(id);
    if (!el) return;
    $('overlay-drc').classList.add('hidden');
    store.setMultiSelect([]);
    if (el.groupId) store.setPickedGroup(true);
    scene.setSelected(id);
    if (scene.focusElement) scene.focusElement(id);
  };
  const drcContentEl = $('drc-content');
  if (drcContentEl) drcContentEl.addEventListener('click', (e) => {
    const d = e.target.closest('[data-el],[data-group]');
    if (!d) return;
    focusDrcIssue(d.dataset.el, d.dataset.group);
  });
  $('btn-help').onclick = showHelp;
  const syncLangCards = () => {
    document.querySelectorAll('#overlay-lang .lang-card').forEach((b) => b.classList.toggle('active', b.dataset.lang === i18n.getLang()));
  };
  $('lang-select').onchange = (e) => { i18n.setLang(e.target.value); i18n.applyI18n(); renderDecorations(); afterStateChange(); syncLangCards(); };
  // Język — osobne okno wyboru (big karty PL / EN) zamiast listy w hamburgerze
  if ($('btn-lang-menu')) $('btn-lang-menu').onclick = () => { syncLangCards(); $('overlay-lang').classList.remove('hidden'); };
  document.querySelectorAll('#overlay-lang .lang-card').forEach((b) => {
    b.onclick = () => {
      const sel = $('lang-select');
      sel.value = b.dataset.lang;
      sel.dispatchEvent(new Event('change'));
      $('overlay-lang').classList.add('hidden');
    };
  });
  syncLangCards();
  $('bom-group').onchange = renderBOM;
  if ($('bom-selection')) $('bom-selection').onchange = renderBOM;
  $('bom-copy').onclick = () => { navigator.clipboard.writeText(bom.bomText($('bom-group').checked, bomScope())); alert('Skopiowano do schowka.'); };
  $('bom-csv').onclick = () => store.download('bom.csv', bom.bomCSV($('bom-group').checked, bomScope()), 'text/csv;charset=utf-8');
  $('bom-print').onclick = () => window.print();
  if ($('btn-bom-labels')) $('btn-bom-labels').onclick = () => {
    const b = bom.computeBOM(bomScope());
    const rows = b.rows || [];
    const cards = rows.map((r) => '<div class="lbl"><div class="nr">' + (r.nr || '') + '</div><div class="nm">' + store.escapeHtml(r.name || r.kind || '') + '</div><div class="dim">' + Math.round(r.w || 0) + ' × ' + Math.round(r.h || 0) + ' × ' + (r.t || '') + ' mm</div><div class="mt">' + store.escapeHtml(r.mat || '') + '</div><div class="ed">' + store.escapeHtml(r.edges || '') + '</div><div class="fu">' + store.escapeHtml(r.furniture || '') + '</div></div>').join('');
    const html = '<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>Etykiety części</title><style>' +
      '@page{margin:8mm}body{font-family:Arial,sans-serif;margin:0;padding:10px}h2{margin:0 0 10px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6mm}' +
      '.lbl{border:1px solid #333;border-radius:4px;padding:6px 8px;height:42mm;box-sizing:border-box;page-break-inside:avoid;position:relative}' +
      '.nr{position:absolute;top:4px;right:8px;font-weight:700;font-size:14px}.nm{font-weight:700;font-size:13px;margin-bottom:3px;padding-right:44px}.dim{font-size:16px;margin:4px 0}.mt,.ed,.fu{font-size:10px;color:#333;line-height:1.35}' +
      'button{margin:0 0 10px;padding:6px 14px;font-size:13px}@media print{button{display:none}}' +
      '</style></head><body><button onclick="window.print()">🖨 Drukuj / zapisz PDF</button><h2>Etykiety części — ' + store.escapeHtml((store.state && store.state.name) || '') + '</h2><div class="grid">' + cards + '</div></body></html>';
    const w = window.open('', '_blank');
    if (!w) { alert('Zablokowano okno etykiet'); return; }
    w.document.write(html); w.document.close();
  };
  const savePricing = () => { try { localStorage.setItem('stolarz_pricing', JSON.stringify(bom.getPricingSettings())); } catch (e) {} };
  if ($('price-margin')) $('price-margin').onchange = () => { bom.setPricingSettings($('price-margin').value, $('price-vat').value); savePricing(); renderBOM(); };
  if ($('price-vat')) $('price-vat').onchange = () => { bom.setPricingSettings($('price-margin').value, $('price-vat').value); savePricing(); renderBOM(); };
  if ($('bom-offer')) $('bom-offer').onclick = () => {
    const party = { client: $('offer-client') ? $('offer-client').value.trim() : '', contractor: $('offer-contractor') ? $('offer-contractor').value.trim() : '' };
    try { localStorage.setItem('stolarz_offer_party', JSON.stringify(party)); } catch (e) {}
    const html = bom.offerHTML({ client: party.client, contractor: party.contractor, scope: bomScope() });
    const w = window.open('', '_blank');
    if (!w) { store.download('oferta.html', html, 'text/html;charset=utf-8'); return; }
    w.document.open(); w.document.write(html); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 350);
  };
  $('btn-cut').onclick = () => {
    $('overlay-bom').classList.add('hidden');
    const panels = cut.collectPanels(bomScope());
    localStorage.setItem('stolarz_cut_data', JSON.stringify({ panels }));
    window.open('cut.html', '_blank');
  };
  const renderShop = () => {
    const mode = $('shop-board-mode') ? $('shop-board-mode').value : 'sheets';
    $('shop-content').innerHTML = shopping.shopHTML(bomScope(), { boardMode: mode });
  };
  const openShop = () => {
    if ($('overlay-bom')) $('overlay-bom').classList.add('hidden');
    if ($('file-menu')) $('file-menu').classList.add('hidden');
    renderShop();
    $('overlay-shop').classList.remove('hidden');
  };
  if ($('btn-shop')) $('btn-shop').onclick = openShop;
  if ($('btn-shop-bom')) $('btn-shop-bom').onclick = openShop;
  if ($('shop-board-mode')) $('shop-board-mode').onchange = renderShop;
  if ($('shop-csv')) $('shop-csv').onclick = () => {
    const mode = $('shop-board-mode') ? $('shop-board-mode').value : 'sheets';
    store.download('lista_zakupow.csv', shopping.shopCSV(bomScope(), { boardMode: mode }), 'text/csv;charset=utf-8');
  };
  if ($('shop-print')) $('shop-print').onclick = () => window.print();
  if ($('btn-assembly')) $('btn-assembly').onclick = () => {
    $('overlay-bom').classList.add('hidden');
    const b = bom.computeBOM(bomScope());
    localStorage.setItem('stolarz_assembly_data', JSON.stringify({ name: store.state.name || '', rows: b.rows, hardware: b.hardware, materials: b.materials || [] }));
    window.open('assembly.html', '_blank');
  };
  $('btn-login').onclick = () => api.openAuth('login');
  $('btn-register').onclick = () => api.openAuth('register');
  $('btn-logout').onclick = api.logout;
  $('auth-form').onsubmit = api.submitAuth;
  $('btn-add-material').onclick = () => {
    store.pushUndo();
    const id = store.newId('m');
    store.state.materials.push({ id, name: 'Nowy materiał', thickness: 18, kind: 'plain', color: '#cccccc' });
    afterStateChange();
  };
  $('axis-lock').onclick = (e) => {
    e.stopPropagation();
    const m = $('axis-menu');
    if (m) m.classList.toggle('hidden');
  };
  const axisMenuEl = $('axis-menu');
  if (axisMenuEl) {
    axisMenuEl.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-axis]');
      if (!b) return;
      applyAxisLockUI(b.dataset.axis);
      axisMenuEl.classList.add('hidden');
    });
  }
  applyAxisLockUI('free');
  const wireTbMenu = (btnId, menuId, attr, apply) => {
    const btn = $(btnId), menu = $(menuId);
    if (!btn || !menu) return;
    btn.onclick = (e) => { e.stopPropagation(); menu.classList.toggle('hidden'); };
    menu.addEventListener('click', (e) => {
      const b = e.target.closest('button[' + attr + ']');
      if (!b) return;
      apply(b.getAttribute(attr));
      menu.classList.add('hidden');
    });
  };
  wireTbMenu('grid-btn', 'grid-menu', 'data-grid', (v) => applyGridUI(v));
  wireTbMenu('layer-btn', 'layer-menu', 'data-layer', (v) => applyLayerUI(v));
  wireTbMenu('render-btn', 'render-menu', 'data-render', (v) => applyRenderUI(v));
  const syncDenoiseUI = () => {
    const v = scene.getDenoiseStrength();
    const lb = $('denoise-strength-label');
    if (lb) lb.textContent = i18n.t(v === 'strong' ? 'render.denoiseStrong' : 'render.denoiseLight');
    const b = $('btn-denoise-strength');
    if (b) b.classList.toggle('active', v === 'strong');
  };
  if ($('btn-denoise-strength')) $('btn-denoise-strength').onclick = () => {
    scene.setDenoiseStrength(scene.getDenoiseStrength() === 'strong' ? 'light' : 'strong');
    syncDenoiseUI();
  };
  syncDenoiseUI();
  if (IS_ANDROID) {
    document.querySelectorAll('#render-menu button[data-render^="ray"]').forEach((b) => { b.disabled = true; b.style.opacity = '0.45'; b.title = 'Ray tracing niedostępny w wersji Android'; });
    const rlbl = document.querySelector('#render-menu .file-menu-label');
    if (rlbl) rlbl.textContent = '--- Ray tracing (niedostępny na Androidzie) ---';
  }
  applyGridUI('1');
  const syncLayersUI = () => {
    store.LAYER_IDS.forEach((id) => {
      const vis = document.querySelector('[data-layer-vis="' + id + '"]');
      const sel = document.querySelector('[data-layer-sel="' + id + '"]');
      const cfg = store.layers[id] || {};
      if (vis) vis.checked = cfg.visible !== false;
      if (sel) sel.checked = cfg.selectable !== false;
    });
  };
  document.querySelectorAll('[data-layer-vis]').forEach((cb) => {
    cb.onchange = () => { store.setLayerProp(cb.dataset.layerVis, 'visible', cb.checked); scene.applyLayerVisibility(); saveDraftSoon(); };
  });
  document.querySelectorAll('[data-layer-sel]').forEach((cb) => {
    cb.onchange = () => { store.setLayerProp(cb.dataset.layerSel, 'selectable', cb.checked); saveDraftSoon(); };
  });
  syncLayersUI();
  scene.applyLayerVisibility();
  // Rozwijane menu „Asysty” (X-ray, krawędzie, kolizje, przyciąganie)
  const assistBtnEl = $('assist-btn'), assistMenuEl = $('assist-menu');
  if (assistBtnEl && assistMenuEl) {
    assistBtnEl.onclick = (e) => { e.stopPropagation(); assistMenuEl.classList.toggle('hidden'); };
    assistMenuEl.addEventListener('click', (e) => {
      if (!e.target.closest('button')) return;
      setTimeout(() => assistMenuEl.classList.add('hidden'), 0);
    });
  }
  document.addEventListener('click', (e) => {
    if (assistMenuEl && !e.target.closest('#assist-menu') && !e.target.closest('#assist-btn')) assistMenuEl.classList.add('hidden');
  });
  document.addEventListener('click', (e) => {
    [['grid-menu', 'grid-btn'], ['layer-menu', 'layer-btn'], ['render-menu', 'render-btn']].forEach(([mid, bid]) => {
      if (!e.target.closest('#' + mid) && !e.target.closest('#' + bid)) { const m = $(mid); if (m) m.classList.add('hidden'); }
    });
  });
  const viewBtnEl = $('view-btn');
  if (viewBtnEl) viewBtnEl.onclick = (e) => {
    e.stopPropagation();
    const vm = $('view-select-menu');
    if (vm) vm.classList.toggle('hidden');
  };
  const viewMenuEl = $('view-select-menu');
  if (viewMenuEl) {
    viewMenuEl.addEventListener('click', (e) => {
      // Przełączniki X-ray / Krawędzie: tylko zamykają menu, nie zmieniają widoku.
      if (e.target.closest('#btn-xray') || e.target.closest('#btn-edges') || e.target.closest('#btn-bw')) { viewMenuEl.classList.add('hidden'); return; }
      const b = e.target.closest('button[data-view]');
      if (!b) return;
      applyViewUI(b.dataset.view);
      viewMenuEl.classList.add('hidden');
    });
  }
  applyViewUI('persp');
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#axis-menu') && !e.target.closest('#axis-lock')) { const m = $('axis-menu'); if (m) m.classList.add('hidden'); }
    if (!e.target.closest('#view-select-menu') && !e.target.closest('#view-btn')) { const vm = $('view-select-menu'); if (vm) vm.classList.add('hidden'); }
  });
  const syncToggleBtn = (btn, on) => {
    if (!btn) return;
    btn.classList.toggle('on', !!on);
    const ic = btn.querySelector('.tb-ico');
    if (ic) ic.textContent = on ? '☑' : '☐';
  };
  const collBtn = $('collision-label');
  if (collBtn) collBtn.onclick = () => {
    const on = !store.collisionResist;
    store.setCollisionResist(on);
    syncToggleBtn(collBtn, on);
  };
  syncToggleBtn(collBtn, store.collisionResist);
  const snapBtn = $('snap-label');
  if (snapBtn) snapBtn.onclick = () => {
    const on = !store.snapEnabled;
    store.setSnapEnabled(on);
    syncToggleBtn(snapBtn, on);
  };
  syncToggleBtn(snapBtn, store.snapEnabled);
  const dimsBtn = $('dims-label');
  if (dimsBtn) dimsBtn.onclick = () => {
    const on = !store.showFurnitureDims;
    store.setShowFurnitureDims(on);
    syncToggleBtn(dimsBtn, on);
    scene.updateDimensions();
  };
  syncToggleBtn(dimsBtn, store.showFurnitureDims);
  const setToolUI = (t) => {
    store.setTool(t);
    if (t !== 'measure' && interaction.clearMeasure) interaction.clearMeasure();
    ['tool-move', 'tool-resize', 'tool-pencil', 'tool-measure'].forEach((id) => {
      const b = $(id);
      if (b) b.classList.toggle('active', id === 'tool-' + t);
    });
    if (t !== 'resize') scene.hideFaceHighlight();
    const hint = $('cmd-output');
    if (hint && t === 'pencil') hint.textContent = i18n.t('tool.pencilHint');
  };
  $('tool-move').onclick = () => setToolUI('move');
  $('tool-resize').onclick = () => setToolUI('resize');
  if ($('tool-pencil')) $('tool-pencil').onclick = () => setToolUI('pencil');
  if ($('tool-measure')) $('tool-measure').onclick = () => setToolUI('measure');

  // Tryby pracy: prezentacja / ustawianie mebli / konstrukcja mebli.
  const MODE_SECTIONS = {
    presentation: ['sec-decorations', 'sec-sun', 'sec-shots'],
    furniture: ['sec-room', 'sec-templates', 'sec-decorations', 'sec-materials', 'sec-controls'],
    construction: ['sec-elements', 'sec-hardware', 'sec-templates', 'sec-materials', 'sec-controls'],
    plan: ['sec-room', 'sec-controls']
  };
  const MODE_TOOLBAR_HIDE = {
    presentation: ['tool-group', 'collision-label', 'snap-label', 'dims-label', 'grid-wrap', 'layer-wrap', 'btn-xray', 'undo-group', 'btn-cmd'], // krawędzie (btn-edges) i widok dostępne też w prezentacji
    furniture: ['layer-wrap', 'tool-resize', 'tool-pencil', 'btn-daynight', 'btn-cinema', 'btn-shot-png'], // w Pokoju: szablony/dekoracje/pokój/kolizje + widok/siatka + tryb renderowania; X-ray i krawędzie widoczne
    construction: ['dims-label', 'btn-daynight', 'btn-cinema', 'btn-shot-png', 'layer-wrap', 'render-wrap'], // w Meblu: narzędzia, cofnij, widok, siatka
    plan: ['tool-group', 'collision-label', 'snap-label', 'dims-label', 'grid-wrap', 'layer-wrap', 'btn-xray', 'btn-edges', 'btn-bw', 'assist-wrap', 'btn-daynight', 'btn-cinema', 'btn-shot-png', 'render-wrap']
  };
  const drawPlanFull = () => {
    const wrap = $('plan-full'), cv = $('plan-full-canvas');
    if (!wrap || !cv) return;
    const w = Math.max(200, wrap.clientWidth), h = Math.max(150, wrap.clientHeight);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    plan.drawPlan(cv);
  };
  function planSetToolUI(t) {
    const m = (t === 'wall' || t === 'label') ? t : 'select';
    plan.setPlanTool(m);
    ['plan-tool-select', 'plan-tool-wall', 'plan-tool-label'].forEach((id) => {
      const b = $(id);
      if (b) b.classList.toggle('active', id === 'plan-tool-' + m);
    });
    drawPlanFull();
  }
  window.addEventListener('resize', () => { if (store.workMode === 'plan') drawPlanFull(); });
  const applyWorkMode = (mode) => {
    store.setWorkMode(mode);
    if (mode === 'presentation') { store.setSelectedId(null); store.setMultiSelect([]); scene.setSelected(null); }
    // w trybie prezentacji i ustawiania mebli tylko narzędzie Przesuń (budowa płyt tylko w trybie konstrukcji)
    if (mode !== 'construction') setToolUI('move');
    const sections = ['sec-elements', 'sec-hardware', 'sec-materials', 'sec-templates', 'sec-decorations', 'sec-room', 'sec-sun', 'sec-shots', 'sec-controls'];
    const visible = MODE_SECTIONS[mode] || MODE_SECTIONS.construction;
    sections.forEach((id) => { const el = $(id); if (el) el.style.display = visible.indexOf(id) >= 0 ? '' : 'none'; });
    ['tool-group', 'tool-resize', 'tool-pencil', 'collision-label', 'snap-label', 'dims-label', 'axis-lock', 'grid-wrap', 'layer-wrap', 'render-wrap', 'btn-xray', 'btn-edges', 'btn-bw', 'view-btn', 'assist-wrap', 'btn-daynight', 'btn-cinema', 'btn-shot-png'].forEach((id) => { const el = $(id); if (el) el.style.display = ''; });
    (MODE_TOOLBAR_HIDE[mode] || []).forEach((id) => { const el = $(id); if (el) el.style.display = 'none'; });
    document.body.classList.toggle('mode-presentation', mode === 'presentation');
    document.body.classList.toggle('mode-plan', mode === 'plan');
    const pf = $('plan-full');
    if (pf) {
      if (mode === 'plan') { pf.classList.remove('hidden'); drawPlanFull(); }
      else { pf.classList.add('hidden'); planSetToolUI('select'); }
    }
    // po zmianie trybu zmienia się szerokość/wysokość widoku (pasek, panele) — przelicz canvas
    window.dispatchEvent(new Event('resize'));
    // w trybie prezentacji linia komend nie ma sensu — ukryta
    const cmdBar = $('cmd-bar');
    if (cmdBar) cmdBar.style.display = (mode === 'presentation') ? 'none' : '';
    const vmenu = $('view-select-menu');
    if (vmenu && mode === 'presentation') vmenu.classList.add('hidden');
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
    // wyjdź z trybu kinowego przy zmianie trybu; wyczyść podświetlenie hover
    if (mode !== 'presentation' && document.body.classList.contains('cinema')) { document.body.classList.remove('cinema'); window.dispatchEvent(new Event('resize')); }
    if (scene.setHoverElement) scene.setHoverElement(null);
    // odśwież oświetlenie: w prezentacji nocą włączają się lampy + minimalny ambient
    scene.updateSun();
    // wymiary mebli zależą od trybu (tylko Ustawianie)
    scene.updateDimensions();
  };
  document.querySelectorAll('.mode-btn').forEach((b) => { b.onclick = () => applyWorkMode(b.dataset.mode); });
  applyWorkMode(store.workMode || 'construction');
  const applyRoom = () => {
    store.setRoom({ width: Number($('room-w').value) || 0, height: Number($('room-h').value) || 0, depth: Number($('room-d').value) || 0 });
    scene.updateGrid();
    scene.updateRoom();
    scene.buildScene();
    scene.applyHighlight();
    if (store.workMode === 'plan') drawPlanFull();
  };
  $('room-w').oninput = applyRoom;
  $('room-h').oninput = applyRoom;
  $('room-d').oninput = applyRoom;
  $('room-show').onchange = (e) => { store.setShowRoom(e.target.checked); scene.updateRoom(); };
  $('wall-color').oninput = (e) => { store.setWallColor(e.target.value); scene.updateRoom(); };
  if ($('floor-color')) $('floor-color').oninput = (e) => { store.setFloorColor(e.target.value); scene.updateRoom(); };
  if ($('floor-type')) $('floor-type').onchange = (e) => { store.setFloorType(e.target.value); scene.updateRoom(); };
  const applyBand = () => { store.setWallBand({ enabled: $('band-enabled').checked, height: Number($('band-height').value) || 0, color: $('band-color').value }); scene.updateRoom(); };
  $('band-enabled').onchange = applyBand;
  $('band-height').oninput = applyBand;
  $('band-color').oninput = applyBand;
  const applyBaseboard = () => { store.setBaseboard({ enabled: $('baseboard-enabled').checked, height: Number($('baseboard-height').value) || 0, color: $('baseboard-color').value }); scene.updateRoom(); };
  $('baseboard-enabled').onchange = applyBaseboard;
  $('baseboard-height').oninput = applyBaseboard;
  $('baseboard-color').oninput = applyBaseboard;
  $('slope').oninput = (e) => { store.setSlope(Number(e.target.value) || 0); scene.updateRoom(); };
  $('slope-angle').oninput = (e) => { store.setSlopeAngle(Math.max(5, Math.min(85, Number(e.target.value) || 40))); scene.updateRoom(); };
  const applySun = () => {
    const month = Number($('sun-month').value) || 6;
    const day = Number($('sun-day').value) || 21;
    store.setSun({
      enabled: $('sun-enabled').checked,
      north: Number($('sun-north').value) || 0,
      hour: Number($('sun-hour').value) || 0,
      day: dayOfYear(month, day)
    });
    scene.updateSun();
    const h = Number($('sun-hour').value) || 0;
    const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    const hv = $('sun-hour-val');
    if (hv) hv.textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
    if (typeof syncDayNight === 'function') syncDayNight();
  };
  const syncDayNight = () => {
    const on = $('sun-enabled') ? $('sun-enabled').checked : true;
    const ic = $('daynight-icon'), lb = $('daynight-label'), btn = $('btn-daynight');
    if (ic) ic.textContent = on ? '☀️' : '🌙';
    if (lb) lb.textContent = i18n.t(on ? 'day.label' : 'night.label');
    if (btn) btn.classList.toggle('on', !on);
  };
  $('sun-enabled').onchange = applySun;
  $('sun-north').onchange = applySun;
  $('sun-hour').oninput = applySun;
  $('sun-month').onchange = () => { fillSunDays(Number($('sun-month').value), 1); applySun(); };
  $('sun-day').onchange = applySun;
  syncDayNight();
  if ($('btn-daynight')) $('btn-daynight').onclick = () => {
    const cb = $('sun-enabled');
    if (!cb) return;
    cb.checked = !cb.checked;
    cb.dispatchEvent(new Event('change'));
    syncDayNight();
  };
  // Tryb kinowy prezentacji: ukrywa pasek i panele (H / przycisk); Esc lub H wraca
  const toggleCinema = (force) => {
    const on = force == null ? !document.body.classList.contains('cinema') : !!force;
    document.body.classList.toggle('cinema', on);
    window.dispatchEvent(new Event('resize'));
    return on;
  };
  if ($('btn-cinema')) $('btn-cinema').onclick = () => toggleCinema();
  if ($('btn-cinema-exit')) $('btn-cinema-exit').onclick = () => toggleCinema(false);
  window.__toggleCinema = toggleCinema;
  if ($('btn-shot-png')) $('btn-shot-png').onclick = saveShotPNG;
  let openingPos = 0.25;
  const nextPos = () => { openingPos += 0.25; if (openingPos > 0.75) openingPos = 0.25; return openingPos; };
  $('btn-room-door').onclick = () => { store.addOpening('door', 'front', nextPos()); scene.updateRoom(); renderOpenings(); };
  $('btn-room-window').onclick = () => { store.addOpening('window', 'back', nextPos()); scene.updateRoom(); renderOpenings(); };
  $('btn-room-roof').onclick = () => { store.addOpening('roof', 'roof', nextPos()); scene.updateRoom(); renderOpenings(); };
  $('btn-room-clear').onclick = () => { store.clearOpenings(); scene.updateRoom(); renderOpenings(); };
  plan.initPlan($('plan-canvas'), () => { scene.updateRoom(); renderOpenings(); if (store.workMode === 'plan') drawPlanFull(); saveDraftSoon(); });
  plan.initPlan($('plan-full-canvas'), () => { scene.updateRoom(); renderOpenings(); saveDraftSoon(); });
  // --- Tło rysunku w trybie Rzut: import, skala, przesuwanie, obrót, przezroczystość, zapis localStorage ---
  const PLAN_BG_KEY = 'stolarz_plan_bg';
  const bgMsg = (key) => { const el = $('plan-bg-msg'); if (el) el.textContent = key ? i18n.t(key) : ''; };
  const savePlanBg = () => {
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
  const syncPlanBgUI = (resetCalib) => {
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


  $('btn-plan').onclick = () => applyWorkMode('plan');
  if ($('plan-tool-select')) $('plan-tool-select').onclick = () => planSetToolUI('select');
  if ($('plan-tool-wall')) $('plan-tool-wall').onclick = () => planSetToolUI('wall');
  if ($('plan-tool-label')) $('plan-tool-label').onclick = () => planSetToolUI('label');
  if ($('plan-wall-thick')) $('plan-wall-thick').onchange = (e) => { plan.setWallThickness(e.target.value); };
  if ($('btn-plan-svg')) $('btn-plan-svg').onclick = () => {
    const cv = $('plan-full-canvas');
    if (!cv || !cv.width || !cv.height) return;
    const raw = (store.state && store.state.name) || 'rzut';
    const safe = raw.replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '_') || 'rzut';
    const png = cv.toDataURL('image/png');
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + cv.width + '" height="' + cv.height + '" viewBox="0 0 ' + cv.width + ' ' + cv.height + '"><rect width="100%" height="100%" fill="#ffffff"/><image width="' + cv.width + '" height="' + cv.height + '" href="' + png + '"/></svg>';
    store.download(safe + '_rzut.svg', svg, 'image/svg+xml;charset=utf-8');
  };
  if ($('btn-plan-dxf')) $('btn-plan-dxf').onclick = () => {
    const raw = (store.state && store.state.name) || 'rzut';
    const safe = raw.replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '_') || 'rzut';
    store.download(safe + '_rzut.dxf', planDXF(), 'application/dxf');
  };
  if ($('plan-dims-toggle')) $('plan-dims-toggle').onclick = () => { const b = $('plan-dims-toggle'); b.classList.toggle('active'); plan.setPlanDims(b.classList.contains('active')); };
  if ($('btn-plan-png')) $('btn-plan-png').onclick = () => {
    const cv = $('plan-full-canvas');
    if (!cv || !cv.width || !cv.height) return;
    const out = document.createElement('canvas');
    out.width = cv.width; out.height = cv.height;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(cv, 0, 0);
    const raw = (store.state && store.state.name) || 'rzut';
    const safe = raw.replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '_') || 'rzut';
    out.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = safe + '_rzut.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  };
  if ($('plan-walls-clear')) $('plan-walls-clear').onclick = () => {
    store.clearPlanWalls();
    scene.updateRoom();
    drawPlanFull();
    saveDraftSoon();
  };
  if ($('plan-wall-undo')) $('plan-wall-undo').onclick = () => {
    if (!store.removeLastPlanWall()) return;
    scene.updateRoom();
    drawPlanFull();
    saveDraftSoon();
  };
  if ($('plan-label-undo')) $('plan-label-undo').onclick = () => {
    if (!store.removeLastPlanLabel()) return;
    drawPlanFull();
    saveDraftSoon();
  };
  store.hooks.afterProjectLoad = () => {
    $('room-w').value = (store.room && store.room.width) || '';
    $('room-h').value = (store.room && store.room.height) || '';
    $('room-d').value = (store.room && store.room.depth) || '';
    if ($('room-show')) $('room-show').checked = !!store.showRoom;
    if ($('wall-color')) $('wall-color').value = store.wallColor || '#e9e3d6';
    if ($('floor-color')) $('floor-color').value = store.floorColor || '#b07a45';
    if ($('floor-type')) $('floor-type').value = store.floorType || 'planks';
    const wb = store.wallBand || {};
    if ($('band-enabled')) $('band-enabled').checked = !!wb.enabled;
    if ($('band-height')) $('band-height').value = wb.height || 1200;
    if ($('band-color')) $('band-color').value = wb.color || '#a8c8d8';
    const bb = store.baseboard || {};
    if ($('baseboard-enabled')) $('baseboard-enabled').checked = !!bb.enabled;
    if ($('baseboard-height')) $('baseboard-height').value = bb.height || 80;
    if ($('baseboard-color')) $('baseboard-color').value = bb.color || '#e8e2d6';
    if ($('slope')) $('slope').value = store.slope || 0;
    if ($('slope-angle')) $('slope-angle').value = store.slopeAngle || 40;
    const sn = store.sun || {};
    if ($('sun-enabled')) $('sun-enabled').checked = sn.enabled !== false;
    if ($('sun-north')) $('sun-north').value = sn.north || 0;
    scene.updateGrid();
    scene.updateRoom();
    renderOpenings();
    syncLayersUI();
    scene.applyLayerVisibility();
    if (store.workMode === 'plan') { drawPlanFull(); planSetToolUI('select'); }
    syncPlanBgUI(true);
    savePlanBg();
    plan.redrawPlans();
  };
  function renderOpenings() {
    const wrap = $('room-openings');
    const list = store.openings || [];
    if (!list.length) { wrap.innerHTML = ''; if (store.workMode === 'plan') drawPlanFull(); return; }
    const walls = ['front', 'back', 'left', 'right'];
    const wallLabel = (w) => i18n.t('room.wall.' + w);
    wrap.innerHTML = '<div class="hint" style="margin-top:6px;font-weight:600">' + i18n.t('room.openings') + '</div>' +
      list.map((o, i) => {
        const isRoof = o.type === 'roof';
        const wallSel = walls.map((w) => '<option value="' + w + '"' + (o.wall === w ? ' selected' : '') + '>' + wallLabel(w) + '</option>').join('');
        const label = o.type === 'door' ? i18n.t('room.door') : (o.type === 'garage' ? i18n.t('room.garage') : (isRoof ? i18n.t('room.roofWindow') : i18n.t('room.window')));
        const wallCtrl = isRoof ? '<span class="opening-wall-label">' + i18n.t('room.roof') + '</span>' : '<select class="opening-wall">' + wallSel + '</select>';
        return '<div class="opening-row" data-oi="' + i + '">' +
          '<span class="opening-label">' + label + '</span>' +
          wallCtrl +
          '<input type="range" class="opening-pos" min="0.05" max="0.95" step="0.01" value="' + (o.pos || 0.5) + '" title="' + i18n.t('room.position') + '">' +
          '<button class="opening-del" title="' + i18n.t('p.delete') + '">✕</button></div>';
      }).join('');
    wrap.querySelectorAll('.opening-row').forEach((row) => {
      const i = Number(row.dataset.oi);
      const wallSelEl = row.querySelector('.opening-wall');
      if (wallSelEl) wallSelEl.onchange = (e) => { store.openings[i].wall = e.target.value; scene.updateRoom(); if (store.workMode === 'plan') drawPlanFull(); };
      row.querySelector('.opening-pos').oninput = (e) => { store.openings[i].pos = Number(e.target.value); scene.updateRoom(); if (store.workMode === 'plan') drawPlanFull(); };
      row.querySelector('.opening-del').onclick = () => { store.openings.splice(i, 1); renderOpenings(); scene.updateRoom(); };
    });
    if (store.workMode === 'plan') drawPlanFull();
  }
  const introDismiss = () => { const o = $('overlay-intro'); if (o) o.classList.add('hidden'); try { localStorage.setItem('stolarz-intro-done', '1'); } catch (e) {} };
  const resetBaseboardForSample = () => {
    store.setBaseboard({ enabled: true, height: 80, color: '#e8e2d6' });
    const bbe = $('baseboard-enabled'), bbh = $('baseboard-height'), bbc = $('baseboard-color');
    if (bbe) bbe.checked = true;
    if (bbh) bbh.value = 80;
    if (bbc) bbc.value = '#e8e2d6';
  };
  // Styl pomieszczenia: pas płytek na ścianach (łazienka) — dla pozostałych próbek wyłączony.
  // Styl kolorystyczny pomieszczeń przykładowych: pas płytek, kolor ścian, kolor i typ podłogi.
  const SAMPLE_STYLE = {
    'Salon': { wall: '#e8dfcf', floor: '#a9713f', type: 'planks' },
    'Sypialnia': { wall: '#e4dcd0', floor: '#c49a6c', type: 'planks' },
    'Biuro': { wall: '#e4e7e2', floor: '#8f6a45', type: 'planks' },
    'Przedpokój': { wall: '#eae5da', floor: '#9c7a52', type: 'planks' },
    'Łazienka': { wall: '#eef1f2', floor: '#b9c4c8', type: 'tiles', band: { enabled: true, height: 2100, color: '#d7e2e6' } },
    'Garaż': { wall: '#dcdcd8', floor: '#9a9c9e', type: 'tiles' },
    'Poddasze': { wall: '#ebe4d6', floor: '#b98b58', type: 'planks' },
    'Kuchnia': { wall: '#e9ece9', floor: '#b9ad9c', type: 'tiles' },
    'Pralnia': { wall: '#eef1f2', floor: '#b9c4c8', type: 'tiles', band: { enabled: true, height: 1400, color: '#d7e2e6' } },
    'Pokój nastolatka': { wall: '#e6e3ee', floor: '#c49a6c', type: 'planks' },
    'Salon — wariant 2': { wall: '#e9e6e0', floor: '#b98b58', type: 'planks' }
  };
  const setSampleBand = (name) => {
    const stl = SAMPLE_STYLE[name] || { wall: '#e9e3d6', floor: '#b07a45', type: 'planks' };
    const bandStyle = stl.band || { enabled: false, height: 1200, color: '#a8c8d8' };
    store.setWallBand(bandStyle);
    if ($('band-enabled')) $('band-enabled').checked = bandStyle.enabled;
    if ($('band-height')) $('band-height').value = bandStyle.height;
    if ($('band-color')) $('band-color').value = bandStyle.color;
    store.setWallColor(stl.wall);
    if ($('wall-color')) $('wall-color').value = stl.wall;
    store.setFloorColor(stl.floor);
    if ($('floor-color')) $('floor-color').value = stl.floor;
    store.setFloorType(stl.type);
    if ($('floor-type')) $('floor-type').value = stl.type;
  };
  const loadSampleRoom = (name) => {
    const p = ROOM_PRESETS.find((x) => x.name === name);
    if (!p) return;
    $('room-w').value = p.w; $('room-h').value = p.h; $('room-d').value = p.d;
    const slopeVal = p.slope || 0;
    $('slope').value = slopeVal;
    store.setSlope(slopeVal);
    $('slope-angle').value = 40;
    store.setSlopeAngle(40);
    resetBaseboardForSample();
    setSampleBand(name);
    applyRoom();
    furnishRoom(name);
    renderOpenings();
    applyWorkMode('furniture');
  };
  const be = $('btn-intro-blank'); if (be) be.onclick = introDismiss;
  const bs = $('btn-intro-sample'); if (bs) bs.onclick = () => { introDismiss(); loadSampleRoom('Kuchnia'); };
  const bm = $('btn-start-mebel'); if (bm) bm.onclick = () => { introDismiss(); applyWorkMode('construction'); const bt = $('btn-templates'); if (bt) bt.click(); };
  const bp = $('btn-start-pokoj'); if (bp) bp.onclick = () => { introDismiss(); applyWorkMode('furniture'); const ov = $('overlay-rooms'); if (ov) ov.classList.remove('hidden'); };
  const br = $('btn-start-rzut'); if (br) br.onclick = () => { introDismiss(); applyWorkMode('plan'); };
  const bc = $('btn-intro-close'); if (bc) bc.onclick = introDismiss;
  let introDone = false;
  try { introDone = localStorage.getItem('stolarz-intro-done') === '1'; } catch (e) {}
  if (!introDone) { const o = $('overlay-intro'); if (o) o.classList.remove('hidden'); }

  const loadParterSample = () => {
    introDismiss();
    $('room-w').value = 11450; $('room-h').value = 2700; $('room-d').value = 8950;
    $('slope').value = 0; store.setSlope(0);
    $('slope-angle').value = 40; store.setSlopeAngle(40);
    resetBaseboardForSample();
    setSampleBand('');
    store.setShowRoom(true);
    if ($('room-show')) $('room-show').checked = true;
    store.clearOpenings();
    PARTER_OPENINGS.forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w));
    store.setRoom({ width: 11450, height: 2700, depth: 8950 });
    store.clearPlanWalls();
    parterWallSegments().forEach((w) => store.addPlanWall(Object.assign({ t: 120, h: 0 }, w)));
    store.setPlanStairs(PARTER_STAIRS);
    store.setPlanLabels(PARTER_LABELS);
    store.state.elements = [];
    store.state.groups = [];
    store.state.hardware = [];
    PARTER_DOORS.forEach((d) => {
      const door = store.newDoor({
        name: d.mat === 'm-glass4' ? 'Drzwi tarasowe' : 'Drzwi', width: d.w, height: 2050, thickness: d.th || 40,
        hingeCount: 0, materialId: d.mat || 'm-white18', grain: 0,
        edgeBanding: { top: true, bottom: true, left: true, right: true }
      });
      door.transform = { x: d.x, y: 1025, z: d.z, rx: 0, ry: d.ry || 0, rz: 0 };
      store.state.elements.push(door);
    });
    store.setSelectedId(null);
    store.setMultiSelect([]);
    scene.updateGrid();
    scene.updateRoom();
    scene.buildScene();
    renderOpenings();
    applyViewUI('persp');
    scene.frameRoom();
    if (store.workMode === 'plan') drawPlanFull();
    saveDraftSoon();
  };
  // Przykładowe pomieszczenia — osobne okno (jak Dekoracje/Szablony).
  const rp = $('rooms-grid');
  // Miniatury renderowane w trybie normalnym (bez krawędzi): public/icons/rooms/<slug>.png
  const ROOM_IMAGES = { 'Salon': 'salon', 'Sypialnia': 'sypialnia', 'Biuro': 'biuro', 'Przedpokój': 'przedpokoj', 'Łazienka': 'lazienka', 'Garaż': 'garaz', 'Poddasze': 'poddasze', 'Kuchnia': 'kuchnia', 'Pralnia': 'pralnia', 'Pokój nastolatka': 'nastolatek', 'Salon — wariant 2': 'salon2' };
  const roomThumb = (name) => ROOM_IMAGES[name] ? '<img class="room-thumb" src="icons/rooms/' + ROOM_IMAGES[name] + '.png" alt="" loading="lazy">' : '';
  if ($('btn-room-presets')) $('btn-room-presets').onclick = () => $('overlay-rooms').classList.remove('hidden');
  rp.innerHTML = ROOM_PRESETS.map((p, i) => '<button class="tpl-card room-card" data-room="' + i + '">' + roomThumb(p.name) + '<b>' + p.name + '</b><span class="tpl-sub">' + (p.w / 1000) + ' × ' + (p.d / 1000) + ' m</span></button>').join('');
  rp.querySelectorAll('button').forEach((b) => {
    b.onclick = () => {
      $('overlay-rooms').classList.add('hidden');
      const p = ROOM_PRESETS[Number(b.dataset.room)];
      $('room-w').value = p.w; $('room-h').value = p.h; $('room-d').value = p.d;
      const slopeVal = p.slope || 0;
      $('slope').value = slopeVal;
      store.setSlope(slopeVal);
      $('slope-angle').value = 40;
      store.setSlopeAngle(40);
      resetBaseboardForSample();
      setSampleBand(p.name);
      applyRoom();
      furnishRoom(p.name);
      renderOpenings();
      applyWorkMode('furniture');
    };
  });
  const parterBtn = document.createElement('button');
  parterBtn.className = 'tpl-card room-card';
  parterBtn.innerHTML = '<img class="room-thumb" src="icons/rooms/parter.png" alt="" loading="lazy"><b>Parter — dom</b><span class="tpl-sub">szkic z rzutu</span>';
  parterBtn.onclick = () => { $('overlay-rooms').classList.add('hidden'); loadParterSample(); };
  rp.appendChild(parterBtn);
  // Mieszkanie w bloku (2 pokoje, ~45 m²): ściany z planu + umeblowanie jak w próbkach pomieszczeń
  const loadMieszkanieSample = () => {
    introDismiss();
    $('room-w').value = MIESZKANIE.w; $('room-h').value = MIESZKANIE.h; $('room-d').value = MIESZKANIE.d;
    $('slope').value = 0; store.setSlope(0);
    $('slope-angle').value = 40; store.setSlopeAngle(40);
    resetBaseboardForSample();
    setSampleBand('');
    store.setShowRoom(true);
    if ($('room-show')) $('room-show').checked = true;
    store.clearOpenings();
    MIESZKANIE_OPENINGS.forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w));
    store.setRoom({ width: MIESZKANIE.w, height: MIESZKANIE.h, depth: MIESZKANIE.d });
    store.clearPlanWalls();
    mieszkanieWallSegments().forEach((w) => store.addPlanWall(Object.assign({ t: 120, h: 0 }, w)));
    store.setPlanStairs([]);
    store.setPlanLabels(MIESZKANIE_LABELS);
    store.state.elements = [];
    store.state.groups = [];
    store.state.hardware = [];
    MIESZKANIE_DOORS.forEach((d) => {
      const door = store.newDoor({ name: 'Drzwi', width: d.w, height: 2050, thickness: 40, hingeCount: 0, materialId: d.mat || 'm-white18', grain: 0, edgeBanding: { top: true, bottom: true, left: true, right: true } });
      door.transform = { x: d.x, y: 1025, z: d.z, rx: 0, ry: d.ry || 0, rz: 0 };
      store.state.elements.push(door);
    });
    MIESZKANIE_FURNISH.forEach((f) => {
      if (f.dec) placeDecoration(f.dec, f.x, f.z, f.ry || 0, f.y || 0, f);
      else placeFurniture(f.kind, f.x, f.z, f.ry || 0, f.material, f.y, f.overrides);
    });
    store.setSelectedId(null);
    store.setMultiSelect([]);
    scene.updateGrid();
    scene.updateRoom();
    scene.buildScene();
    renderOpenings();
    applyWorkMode('furniture');
    applyViewUI('persp');
    scene.frameRoom();
    if (store.workMode === 'plan') drawPlanFull();
    saveDraftSoon();
  };
  const mieszkanieBtn = document.createElement('button');
  mieszkanieBtn.className = 'tpl-card room-card';
  mieszkanieBtn.innerHTML = '<img class="room-thumb" src="icons/rooms/mieszkanie.png" alt="" loading="lazy"><b>Mieszkanie w bloku</b><span class="tpl-sub">2 pokoje, ~45 m²</span>';
  mieszkanieBtn.onclick = () => { $('overlay-rooms').classList.add('hidden'); loadMieszkanieSample(); };
  rp.appendChild(mieszkanieBtn);
  $('btn-xray').onclick = () => {
    store.setXray(!store.xray);
    $('btn-xray').classList.toggle('active', store.xray);
    scene.buildScene();
  };
  $('btn-edges').onclick = () => {
    store.setEdgeHighlight(!store.edgeHighlight);
    $('btn-edges').classList.toggle('active', store.edgeHighlight);
    scene.buildScene();
  };
  if ($('btn-bw')) $('btn-bw').onclick = () => {
    store.setBwMode(!store.bwMode);
    $('btn-bw').classList.toggle('active', store.bwMode);
  };
  async function setRenderMode(mode) {
    if (mode && mode.indexOf('ray') === 0 && IS_ANDROID) { alert('Ray tracing nie jest dostępny w wersji Android — używam trybu Normalny.'); applyRenderUI('normal'); return; }
    if (mode === 'normal') {
      scene.stopRaytrace();
      scene.setPhotoreal(false);
    } else if (mode === 'photo') {
      scene.stopRaytrace();
      scene.setPhotoreal(true);
    } else {
      // raytrace: 'ray-fast' | 'ray-smooth' | 'ray-best' (+ opcjonalny przyrostek '-denoise')
      const denoise = mode.endsWith('-denoise');
      const base = denoise ? mode.slice(0, -8) : mode; // '-denoise'.length === 8
      scene.setDenoise(denoise);
      const spp = base === 'ray-fast' ? 1 : (base === 'ray-smooth' ? 3 : 6);
      scene.setRayQuality(spp);
      if (scene.isPhotoreal()) scene.setPhotoreal(false);
      if (!scene.isRaytracing()) {
        if (!scene.raytraceSupported()) { alert(i18n.t('raytrace.unsupported')); applyRenderUI('normal'); return; }
        const r = await scene.startRaytrace();
        if (!r.ok) { alert(i18n.t('raytrace.unsupported')); applyRenderUI('normal'); return; }
      }
    }
  }

  renderModeApply = setRenderMode;

  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => $(b.dataset.close).classList.add('hidden')));
  document.querySelectorAll('.overlay').forEach((o) => o.addEventListener('pointerdown', (e) => { if (e.target === o) o.classList.add('hidden'); }));

  const canvas = $('canvas');
  canvas.addEventListener('pointerdown', interaction.onPointerDown);
  window.addEventListener('pointermove', interaction.onPointerMove);
  window.addEventListener('pointerup', interaction.onPointerUp);
  canvas.addEventListener('dblclick', interaction.onDoubleClick);
  canvas.addEventListener('pointerleave', () => { if (scene.setHoverElement) scene.setHoverElement(null); });

  // Pasek kontekstowy zaznaczenia (unosi sie nad wybranym meblem)
  const selBarEl0 = $('sel-toolbar');
  if (selBarEl0) selBarEl0.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-selact]');
    if (!b) return;
    e.stopPropagation();
    const act = b.dataset.selact;
    if (act === 'dup') duplicateSelected();
    else if (act === 'rot') interaction.rotateSelected('y');
    else if (act === 'floor') { const r = runCommand('floor'); if (r) $('cmd-output').textContent = r; }
    else if (act === 'tech') openTechDraw();
    else if (act === 'del') deleteSelected();
  });

  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const inField = tag === 'input' || tag === 'textarea' || tag === 'select';
    // Ctrl+K — linia komend
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); const cb = $('cmd-bar'); if (cb) cb.classList.remove('hidden'); const ci = $('cmd-input'); if (ci) ci.focus(); return; }
    if (e.key === 'Escape') {
      if (document.body.classList.contains('cinema') && window.__toggleCinema) { window.__toggleCinema(false); return; }
      if (document.querySelector('#left.open, #right.open')) { closePanels(); return; }
      const ov = Array.prototype.slice.call(document.querySelectorAll('.overlay')).filter((o) => !o.classList.contains('hidden'));
      if (ov.length) { ov[ov.length - 1].classList.add('hidden'); return; }
    }
    if (inField) return;
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      const modeByKey = { Digit1: 'plan', Digit2: 'construction', Digit3: 'furniture', Digit4: 'presentation' };
      if (modeByKey[e.code]) { e.preventDefault(); applyWorkMode(modeByKey[e.code]); return; }
      if (e.code === 'KeyK') { e.preventDefault(); const b = $('btn-edges'); if (b) b.click(); return; }
      if (e.code === 'KeyB') { e.preventDefault(); const b = $('btn-bw'); if (b) b.click(); return; }
      if (e.code === 'KeyC') { e.preventDefault(); const b = $('collision-label'); if (b) b.click(); return; }
      if (e.code === 'KeyG') { e.preventDefault(); const order = ['1', '10', '100', '0']; const cur = String(store.gridSize); const i = order.indexOf(cur); applyGridUI(order[(i + 1) % order.length]); return; }
      if (e.code === 'KeyF') { e.preventDefault(); scene.frameRoom(); return; }
      if (e.code === 'KeyH' && store.workMode === 'presentation') { e.preventDefault(); if (window.__toggleCinema) window.__toggleCinema(); return; }
    }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].includes(e.code)) { scene.setKey(e.code, true); }
    if (e.code === 'Space') { e.preventDefault(); scene.jump(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); store.undo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); store.redo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); api.saveProject(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); selectAll(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') { e.preventDefault(); copySelection(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') { e.preventDefault(); pasteSelectionAction(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); }
    else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); interaction.rotateSelected(e.shiftKey ? 'y' : 'z'); }
  });
  window.addEventListener('keyup', (e) => {
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].includes(e.code)) { scene.setKey(e.code, false); }
  });

  $('project-name').oninput = (e) => { store.state.name = e.target.value; };
  window.addEventListener('resize', scene.updateSize);
}

function openTechDraw() {
  const el = store.getEl(store.selectedId);
  if (!el) return;
  const ids = (el.groupId && store.pickedGroup) ? store.state.elements.filter((x) => x.groupId === el.groupId).map((x) => x.id) : [el.id];
  const box = new THREE.Box3();
  let any = false;
  ids.forEach((id) => {
    const m = store.getEl(id);
    if (!m || ['panel', 'door', 'drawer', 'frame'].indexOf(m.type) < 0) return;
    const g = scene.elementGroups.get(id);
    if (g) { box.union(new THREE.Box3().setFromObject(g)); any = true; }
  });
  if (!any) return;
  const size = box.getSize(new THREE.Vector3());
  const W = Math.round(size.x), H = Math.round(size.y), D = Math.round(size.z);
  const grp = el.groupId ? store.getGroup(el.groupId) : null;
  const name = (grp && grp.name) || el.name || 'Meble';
  const sc = Math.min(0.16, 460 / Math.max(W, 1));
  const fw = Math.max(60, Math.round(W * sc)), fh = Math.max(40, Math.round(H * sc)), sw = Math.max(40, Math.round(D * sc));
  const x2 = 70 + fw + 70;
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + (x2 + sw + 120) + '" height="' + (fh + 190) + '" font-family="Arial,sans-serif" font-size="12">' +
    '<text x="70" y="28" font-size="15" font-weight="700">' + store.escapeHtml(name) + ' — rysunek techniczny</text>' +
    '<rect x="70" y="50" width="' + fw + '" height="' + fh + '" fill="#f5f0e7" stroke="#222" stroke-width="1.5"/>' +
    '<rect x="' + x2 + '" y="50" width="' + sw + '" height="' + fh + '" fill="#efe9df" stroke="#222" stroke-width="1.5"/>' +
    '<text x="' + (70 + fw / 2) + '" y="' + (50 + fh + 16) + '" text-anchor="middle" fill="#777">widok z przodu</text>' +
    '<text x="' + (x2 + sw / 2) + '" y="' + (50 + fh + 16) + '" text-anchor="middle" fill="#777">widok z boku</text>' +
    '<line x1="70" y1="' + (50 + fh + 32) + '" x2="' + (70 + fw) + '" y2="' + (50 + fh + 32) + '" stroke="#c62828"/>' +
    '<text x="' + (70 + fw / 2) + '" y="' + (50 + fh + 47) + '" text-anchor="middle" fill="#c62828">' + W + ' mm</text>' +
    '<line x1="' + (x2 + sw + 16) + '" y1="50" x2="' + (x2 + sw + 16) + '" y2="' + (50 + fh) + '" stroke="#c62828"/>' +
    '<text x="' + (x2 + sw + 0) + '" y="' + (50 + fh + 32) + '" text-anchor="end" fill="#c62828">' + D + ' mm</text>' +
    '<text x="' + (70 + fw + 8) + '" y="' + (50 + fh / 2) + '" fill="#c62828">' + H + ' mm</text>' +
    '</svg>';
  const html = '<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>' + store.escapeHtml(name) + ' — rysunek</title>' +
    '<style>body{font-family:Arial,sans-serif;padding:16px;color:#111}button{padding:7px 14px;font-size:13px;margin-bottom:10px}p{font-size:12px;color:#444}@media print{button{display:none}}</style></head><body>' +
    '<button onclick="window.print()">🖨 Drukuj / zapisz PDF</button>' + svg +
    '<p>Wymiary gabarytowe: ' + W + ' × ' + H + ' × ' + D + ' mm (szer. × wys. × gł.) · Projekt: ' + store.escapeHtml((store.state && store.state.name) || '') + ' · ' + new Date().toLocaleDateString('pl-PL') + '</p></body></html>';
  const w = window.open('', '_blank');
  if (!w) { alert('Zablokowano okno rysunku'); return; }
  w.document.write(html);
  w.document.close();
}

function saveShotPNG() {
  try {
    scene.renderFrame();
    const cv = scene.renderer.domElement;
    const url = cv.toDataURL('image/png');
    const raw = (store.state && store.state.name) || 'prezentacja';
    const safe = raw.replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '_') || 'prezentacja';
    const a = document.createElement('a');
    a.href = url;
    a.download = safe + '_prezentacja.png';
    document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { alert('Nie udało się zapisać zrzutu: ' + e.message); }
}

let statsBox = null, statsFrames = 0, statsT0 = 0;
function toggleStats() {
  if (statsBox) { statsBox.remove(); statsBox = null; return 'statystyki: wyłączone'; }
  statsBox = document.createElement('div');
  statsBox.className = 'stats-box';
  statsBox.textContent = 'FPS …';
  document.body.appendChild(statsBox);
  statsFrames = 0;
  statsT0 = performance.now();
  return 'statystyki: włączone';
}
function statsTick() {
  if (!statsBox) return;
  statsFrames++;
  const now = performance.now();
  const dt = now - statsT0;
  if (dt < 500) return;
  const fps = Math.round((statsFrames * 1000) / dt);
  const inf = scene.renderer && scene.renderer.info;
  statsBox.textContent = 'FPS ' + fps + (inf ? ' · draw ' + inf.render.calls + ' · tri ' + inf.render.triangles + ' · geo ' + inf.memory.geometries : '');
  statsFrames = 0;
  statsT0 = now;
}

function updateSelToolbar() {
  const bar = $('sel-toolbar');
  if (!bar) return;
  const el = store.selectedId ? store.getEl(store.selectedId) : null;
  const ok = !!el && (store.workMode === 'construction' || store.workMode === 'furniture') && scene.camera && scene.elementGroups;
  if (!ok) { bar.classList.add('hidden'); return; }
  const g = scene.elementGroups.get(el.id);
  if (!g) { bar.classList.add('hidden'); return; }
  const b = new THREE.Box3().setFromObject(g);
  if (b.isEmpty()) { bar.classList.add('hidden'); return; }
  const c = b.getCenter(new THREE.Vector3()); c.y = b.max.y + 30;
  const v = c.clone().project(scene.camera);
  if (v.z > 1 || v.z < -1) { bar.classList.add('hidden'); return; }
  const wrap = $('viewport-wrap');
  if (!wrap) return;
  const r = wrap.getBoundingClientRect();
  let x = r.left + (v.x * 0.5 + 0.5) * r.width;
  let y = r.top + (-v.y * 0.5 + 0.5) * r.height;
  if (x < r.left || x > r.right || y < r.top || y > r.bottom) { bar.classList.add('hidden'); return; }
  bar.classList.remove('hidden');
  // na wąskim ekranie pasek nie może wyjechać poza krawędzie
  const hw = (bar.offsetWidth || 0) / 2 + 6;
  if (hw > 0 && r.width > hw * 2) x = Math.min(Math.max(x, r.left + hw), r.right - hw);
  const minY = r.top + (bar.offsetHeight || 0) + 8;
  if (y < minY) y = minY;
  bar.style.left = Math.round(x) + 'px';
  bar.style.top = Math.round(Math.max(r.top + 28, y)) + 'px';
}

function bootIcon(kind) {
  document.body.classList.add('icon-mode');
  store.setState(store.emptyState('icon'));
  scene.setIconMode(true);
  store.setEdgeHighlight(true);
  scene.initThree();
  scene.setPhotoreal(true);
  scene.hideHelpers();
  const dec = decorations.decorationById(kind);
  if (dec) {
    if (dec.model) scene.loadModels([dec.model]);
    store.state.elements = [decorationElement(dec, 0, 0, 0, 0)];
    scene.buildScene();
    let f = 0;
    function loop() { requestAnimationFrame(() => { scene.controls.update(); scene.renderFrame(); if (f < 90) { scene.frameIcon(); f++; } loop(); }); }
    loop();
    return;
  }
  const params = templates.PARAM_DEFS[kind] ? templates.PARAM_DEFS[kind].params : {};
  const els = templates.generateFor(kind, Object.assign({}, params));
  const wood = store.state.materials.find((m) => m.kind === 'wood');
  if (wood) els.forEach((e) => { e.materialId = wood.id; });
  store.state.elements = els;
  scene.buildScene();
  scene.frameIcon();
  function loop() { requestAnimationFrame(loop); scene.controls.update(); scene.renderFrame(); }
  loop();
}

function boot() {
  const iconKind = new URLSearchParams(location.search).get('icon');
  if (iconKind && (templates.PARAM_DEFS[iconKind] || decorations.decorationById(iconKind))) { bootIcon(iconKind); return; }
  store.setState(store.emptyState(i18n.t('project.name')));
  scene.initThree();
  scene.loadModels(decorations.modelFilenames());
  renderDecorations();
  bindEvents();
  vr.initVR({});
  $('lang-select').value = i18n.getLang();
  i18n.applyI18n();
  $('room-w').value = store.room.width || '';
  $('room-h').value = store.room.height || '';
  $('room-d').value = store.room.depth || '';
  $('room-show').checked = !!store.showRoom;
  $('baseboard-enabled').checked = !!store.baseboard.enabled;
  $('baseboard-height').value = store.baseboard.height || 80;
  $('baseboard-color').value = store.baseboard.color || '#e8e2d6';
  scene.updateRoom();
  scene.frameRoom();
  $('sun-enabled').checked = store.sun.enabled !== false;
  $('sun-north').value = store.sun.north || 0;
  $('sun-hour').value = store.sun.hour != null ? store.sun.hour : 12;
  populateSunDate(store.sun.day || 172);
  scene.updateSun();
  afterStateChange();
  preloadHingeModels().then(() => afterStateChange()).catch(() => {});
  store.setUser(store.token, store.username);
  if (!store.DEMO && store.token) { api.api('/api/me').then((r) => store.setUser(store.token, r.username)).catch(() => store.setUser(null, null)); }
  function loop() { requestAnimationFrame(loop); if (vr.isActive()) return; scene.controls.update(); scene.updateAnimations(); scene.updateRoomVisibility(); updateSelToolbar(); statsTick(); scene.renderFrame(); }
  loop();
}

store.hooks.afterStateChange = afterStateChange;
store.hooks.refreshProps = props.refreshProps;
store.hooks.deleteSelected = deleteSelected;
store.hooks.ungroup = ungroup;
store.hooks.deleteAssembly = deleteAssembly;
store.hooks.detachAssembly = detachAssembly;

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
boot();
hints.initHints();
