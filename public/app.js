import * as store from './js/store.js';
import * as scene from './js/scene.js';
import * as interaction from './js/interaction.js';
import * as props from './js/props.js';
import * as templates from './js/templates.js';
import * as moduleLibrary from './js/module-library.js';
import * as decorations from './js/decorations.js';
import * as windowTypes from './js/window-types.js';
import * as planOpenings from './js/plan-openings.js';
import * as planUI from './js/plan-ui.js';
import * as bom from './js/bom.js';
import * as pricing from './js/pricing.js';
import * as cut from './js/cut.js';
import * as shopping from './js/shopping.js';
import * as quote from './js/quote.js';
import * as production from './js/production.js';
import * as api from './js/api.js';
import * as ui from './js/ui.js';
import * as materialPicker from './js/material-picker.js';
import * as drc from './js/drc.js';
import * as i18n from './js/i18n.js';
import * as analytics from './js/analytics.js';
import { parseDemoParams, demoSlugForName, buildDemoUrl } from './js/demo-link.js';
import { parseShareId, parseShareManifest, shareManifestUrl, shareAssetUrl } from './js/share-manifest.js';
import { showBusy, hideBusy } from './js/busy.js';
import { preloadHingeModels } from './js/hinge.js';
import { normalizeTileBand, tileStyleById } from './js/element-catalog.js';
import * as THREE from 'three';
import * as hints from './js/hints.js';
import { SLIDING_SYSTEMS } from './js/sliding-systems.js';
import * as nlp from './js/nlp.js';
import * as nlpGeometry from './js/nlp-geometry.js';
import * as llmBrowser from './js/llm-browser.js';
// photo-quote (wycena ze zdjecia) ladowane leniwie przy pierwszym uzyciu.
let photoQuote = null, photoQuoteUI = null, photoQuotePromise = null;
// ai-designer (Zaprojektuj wnętrze AI) ladowane leniwie przy pierwszym uzyciu.
let aiDesigner = null, aiDesignerUI = null, aiDesignerPromise = null;
let designerPresetLoader = null;
let designerRestoreUi = null;
let aiDesignUndoSnapshot = null;
// user-library, quote-variants i vr ladowane leniwie przy pierwszym uzyciu.
let userLibrary = null, userLibraryPromise = null;
function ensureUserLibrary() {
  if (userLibrary) return Promise.resolve(userLibrary);
  if (!userLibraryPromise) {
    userLibraryPromise = import('./js/user-library.js')
      .then((m) => { userLibrary = m; return m; })
      .catch((err) => { userLibraryPromise = null; throw err; });
  }
  return userLibraryPromise;
}
let quoteVariants = null, quoteVariantsPromise = null;
function ensureQuoteVariants() {
  if (quoteVariants) return Promise.resolve(quoteVariants);
  if (!quoteVariantsPromise) {
    quoteVariantsPromise = import('./js/quote-variants.js')
      .then((m) => { quoteVariants = m; return m; })
      .catch((err) => { quoteVariantsPromise = null; throw err; });
  }
  return quoteVariantsPromise;
}
let vr = null, vrPromise = null;
function ensureVR() {
  if (vr) return Promise.resolve(vr);
  if (!vrPromise) {
    vrPromise = import('./js/vr.js')
      .then((m) => { vr = m; return m; })
      .catch((err) => { vrPromise = null; throw err; });
  }
  return vrPromise;
}
function bindVRButton() {
  const btn = $('btn-vr');
  if (!btn) return;
  btn.onclick = async () => {
    try { await ensureVR(); } catch (err) { alert(i18n.t('vr.loadError')); return; }
    vr.initVR({});
    if (typeof btn.onclick === 'function') btn.onclick();
  };
}
let ar = null, arPromise = null;
function ensureAR() {
  if (ar) return Promise.resolve(ar);
  if (!arPromise) {
    arPromise = import('./js/ar.js')
      .then((m) => { ar = m; return m; })
      .catch((err) => { arPromise = null; throw err; });
  }
  return arPromise;
}
function bindARButton() {
  ['btn-ar', 'btn-ar-assembly'].forEach((id) => {
    const btn = $(id);
    if (!btn) return;
    btn.onclick = async () => {
      try { await ensureAR(); } catch (err) { alert(i18n.t('ar.loadError')); return; }
      ar.initAR({});
      if (typeof btn.onclick === 'function') btn.onclick();
    };
  });
}
import { initWardrobeWizard } from './js/wardrobe-wizard.js';
import * as profiles from './js/profiles.js';
import * as kitchen from './js/kitchen.js';
import * as wardrobe from './js/wardrobe.js';
import * as cabinet from './js/cabinet.js';
import * as ctxMenu from './js/ctx-menu.js';
import * as elevations from './js/plan-elevations.js';
import * as selectionDelete from './js/selection-delete.js';
import * as furnitureDetail from './js/furniture-detail.js';

const $ = store.$;
const aiChat = { messages: [], lastTarget: null, lastMoveDir: null };
const IS_ANDROID = /Android/i.test(navigator.userAgent || '');

// Menu hamburgera — drill-down (root -> podmenu), max 8 pozycji widocznych naraz.
function fmShowView(name) {
  const m = $('file-menu');
  if (!m) return;
  m.dataset.view = name;
  m.querySelectorAll('[data-fm-view]').forEach((v) => v.classList.toggle('hidden', v.getAttribute('data-fm-view') !== name));
  m.querySelectorAll('.fm-group-btn').forEach((b) => b.setAttribute('aria-expanded', b.dataset.fmGroup === name ? 'true' : 'false'));
  m.scrollTop = 0;
}
function openFileMenu() {
  const m = $('file-menu');
  if (!m) return;
  fmShowView('root');
  m.classList.remove('hidden');
  const b = $('btn-file');
  if (b) b.setAttribute('aria-expanded', 'true');
}
function closeFileMenu() {
  const m = $('file-menu');
  if (!m) return;
  m.classList.add('hidden');
  fmShowView('root');
  const b = $('btn-file');
  if (b) b.setAttribute('aria-expanded', 'false');
}

// Telefon + DPI ekranu: dopasuj skalę UI (czcionki, cele dotykowe) do małego ekranu.
function applyUiScale() {
  const root = document.documentElement;
  const w = window.innerWidth || 1280;
  const dpr = Number(window.devicePixelRatio) || 1;
  const ua = navigator.userAgent || '';
  const touch = (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;
  const mobile = w <= 820 || (touch && /Android|iPhone|iPad|iPod|Mobile/i.test(ua));
  root.classList.toggle('is-mobile', mobile);
  root.classList.toggle('is-touch', touch);
  root.dataset.dpr = dpr >= 3 ? '3' : (dpr >= 2 ? '2' : '1');
  if (mobile) {
    const base = w >= 400 ? 16 : (w >= 370 ? 15.5 : 15);
    const tap = (dpr >= 2.5 || w >= 400) ? 48 : 46;
    root.style.setProperty('--ui-font', base + 'px');
    root.style.setProperty('--tap', tap + 'px');
  } else {
    root.style.removeProperty('--ui-font');
    root.style.removeProperty('--tap');
  }
}
applyUiScale();
let uiScaleTimer = null;
window.addEventListener('resize', () => { clearTimeout(uiScaleTimer); uiScaleTimer = setTimeout(applyUiScale, 120); });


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

import { ROOM_PRESETS, ROOM_FURNISH, ROOM_KITCHEN_RUN, PARTER_WALL_DEFS, PARTER_DOORS, PARTER_STAIRS, PARTER_OPENINGS, PARTER_LABELS, ROOM_OPENINGS, parterWallSegments, MIESZKANIE, MIESZKANIE_WALL_DEFS, MIESZKANIE_OPENINGS, MIESZKANIE_DOORS, MIESZKANIE_LABELS, MIESZKANIE_FURNISH, mieszkanieWallSegments, SAMPLE_STYLE, MIESZKANIE_STYLE } from './js/rooms-data.js';

// SAMPLE_STYLE (styl pomieszczeń przykładowych) jest w rooms-data.js (wspólny z testami).
const ROOM_IMAGES = { 'Nowe pomieszczenie': 'nowe', 'Salon': 'salon', 'Sypialnia': 'sypialnia', 'Biuro': 'biuro', 'Przedpokój': 'przedpokoj', 'Łazienka': 'lazienka', 'Garaż': 'garaz', 'Poddasze': 'poddasze', 'Poddasze — szafa pod skos': 'poddasze-szafa', 'Kuchnia': 'kuchnia', 'Pralnia': 'pralnia', 'Pokój nastolatka': 'nastolatek', 'Salon — wariant 2': 'salon2', 'Salon boho': 'salon-boho', 'Sypialnia hotelowa': 'sypialnia-hotelowa', 'Kuchnia z wyspą': 'kuchnia-z-wyspa', 'Pokój niemowlaka': 'niemowlak', 'Pokój 5-latka': 'pieciolatek', 'Łazienka z wanną': 'lazienka-z-wanna' };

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
  if (over) {
    if (over.w) el.width = over.w; if (over.h) el.height = over.h; if (over.d) el.depth = over.d;
    ['art', 'frame', 'matte', 'color', 'image', 'imageAspect', 'lightOn', 'open', 'curtainOpen', 'sinkType', 'sinkColor', 'sinkDrainSide', 'faucetType', 'faucetColor', 'faucetMount'].forEach((k) => { if (over[k] !== undefined) el[k] = over[k]; });
  }
  store.state.elements.push(el);
}

// Buduje element dekoracji: model GLB lub sprzęt proceduralny (AGD).
function decorationElement(dec, x, z, ry, y) {
  if (dec.proc) {
    const pel = {
      id: store.newId(), type: 'appliance', appliance: dec.proc, name: i18n.t(dec.labelKey),
      materialId: dec.materialId || store.state.materials[0].id, width: dec.width || 600, height: dec.height || 200, depth: dec.depth || 500, grain: 0,
      transform: { x, y: dec.hanging ? ceilingYAt(x) : (y || 0), z, rx: 0, ry: ((ry || 0) * Math.PI) / 180, rz: 0 }
    };
    if (dec.art) pel.art = dec.art;
    if (dec.color) pel.color = dec.color;
    if (dec.faucetType) { pel.faucetType = dec.faucetType; pel.faucetMount = dec.faucetMount || 'deck'; if (dec.faucetColor) pel.faucetColor = dec.faucetColor; }
    if (dec.frame) pel.frame = dec.frame;
    if (dec.matte !== undefined) pel.matte = dec.matte;
    if (dec.wallGap != null) pel.wallGap = dec.wallGap;
    return pel;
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
  kitchen.setKitchenRun(ROOM_KITCHEN_RUN[name] || null);
  (ROOM_OPENINGS[name] || []).forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w));
  furn.forEach((f) => {
    if (f.kitchenRun) kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
    else if (f.dec) placeDecoration(f.dec, f.x, f.z, f.ry || 0, f.y || 0, f);
    else if (f.cabinet) cabinet.placeCabinetConfig(f.cabinet, { x: f.x, z: f.z, y: f.y || 0, ry: f.ry || 0, material: f.material, openDoors: f.openDoors });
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

let activeDemoSlug = null;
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
        closeFileMenu();
      } catch (e) { alert('Nie udało się przywrócić wersji: ' + e.message); }
    };
    row.appendChild(lab); row.appendChild(btn);
    list.appendChild(row);
  });
}
function syncLampBrightnessUI() {
  const el = $('lamp-brightness');
  if (!el) return;
  const v = (typeof store.lampBrightness === 'number') ? store.lampBrightness : 1;
  const maxPct = store.LAMP_BRIGHTNESS_MAX * 100;
  const pct = Math.round(Math.max(0, Math.min(maxPct, v * 100)));
  if (String(el.value) !== String(pct)) el.value = String(pct);
  const lv = $('lamp-brightness-val');
  if (lv) lv.textContent = pct > 0 ? pct + '%' : '0% (' + i18n.t('lamp.off') + ')';
}
function syncCeilingLightUI() {
  const cl = store.ceilingLight || {};
  const en = $('ceiling-light-enabled');
  if (en) en.checked = !!cl.enabled;
  const va = $('ceiling-light-variant');
  if (va) va.value = cl.variant === 'line' ? 'line' : 'perimeter';
  const co = $('ceiling-light-color');
  if (co) co.value = cl.color === 'white' ? 'white' : 'warm';
  const b = (typeof cl.brightness === 'number' && isFinite(cl.brightness)) ? Math.max(0, Math.min(100, cl.brightness)) : 75;
  const br = $('ceiling-light-brightness');
  if (br) br.value = String(b);
  const lv = $('ceiling-light-brightness-val');
  if (lv) lv.textContent = Math.round(b) + '%';
}

function afterStateChange() {
  if (furnitureDetail.isOpen()) furnitureDetail.close();
  saveDraftSoon();
  $('project-name').value = store.state.name;
  scene.buildScene();
  if (scene.updateNightLights) scene.updateNightLights();
  syncLampBrightnessUI();
  scene.applyHighlight();
  scene.updateDimensions();
  scene.updateHandles();
  ui.refreshMaterialsList();
  ui.refreshHardwareList();
  props.refreshProps();
  const kbr = $('btn-kitchen-resume');
  if (kbr) kbr.classList.toggle('hidden', !(store.state && store.state.kitchenRun && Array.isArray(store.state.kitchenRun.items) && store.state.kitchenRun.items.length));
  store.updateUndoButtons();
}

function applyDecoration(id) {
  const dec = decorations.decorationById(id);
  if (!dec) return;
  store.pushUndo('Dodanie dekoracji');
  const sx = decorations.spawnX();
  const el = decorationElement(dec, sx, 0, 0, 0);
  // Obrazy (dekoracje z wallMount) od razu wiszą na ścianie: wybór ściany z widoku kamery,
  // środek ~1500 mm, tył ~12 mm od lica ściany, przodem do pomieszczenia.
  if (dec.wallMount && store.room && store.room.width > 0) {
    const spot = (scene.pickWallHangSpot ? scene.pickWallHangSpot() : null) || { wall: 'back', along: 0 };
    // Wysokość montażu: obrazy ~1500 mm, grzejniki mountBottom (dół nad podłogą), kratki mountTop (góra pod sufitem) — S132.
    const centerY = decorations.decorationMountCenterY(dec, store.room);
    // Miejsce poza otworami (okna/drzwi) i skosem — przesuwa wzdłuż ściany, w razie potrzeby na inną ścianę (S122).
    const slot = decorations.freeWallHangSlot(store.room, spot.wall, spot.along, { width: el.width, height: el.height, depth: el.depth, centerY, slope: store.slope || 0, slopeAngle: store.slopeAngle || 40 }, store.openings);
    const pose = decorations.paintingPoseOnWall(store.room, slot.wall, slot.along, { width: el.width, height: el.height, depth: el.depth, centerY, wallGap: el.wallGap });
    el.transform.x = pose.x; el.transform.y = pose.y; el.transform.z = pose.z; el.transform.ry = pose.ry;
    el.wallHung = pose.wall;
    el.hangCenterY = pose.centerY;
  }
  store.state.elements.push(el);
  store.setPickedGroup(false);
  afterStateChange();
  scene.setSelected(el.id);
}

function renderDecorations() {
  const grid = $('decorations-grid');
  if (!grid) return;
  const searchEl = $('decorations-search');
  const catEl = $('decorations-cat');
  const items = decorations.renderDecorationCards(document, grid, {
    query: searchEl ? searchEl.value : '',
    cat: catEl ? catEl.value : '',
    t: i18n.t,
    onPick: (id) => { applyDecoration(id); $('overlay-decorations').classList.add('hidden'); }
  });
  const empty = $('decorations-empty');
  if (empty) empty.classList.toggle('hidden', items.length > 0);
}

function addElement(type) {
  if (type === 'frame') { templates.addFrameGroup(); return; }
  store.pushUndo('Dodanie elementu');
  let el;
  if (type === 'confirmat' || type === 'eccentric' || type === 'through') {
    const sel = store.getEl(store.selectedId);
    const pos = sel ? { x: sel.transform.x, y: sel.transform.y, z: sel.transform.z } : { x: 0, y: 0, z: 0 };
    const opts = {};
    if (type === 'eccentric' && $('add-ecc-variant')) opts.variant = $('add-ecc-variant').value;
    el = store.newConnection(type, pos, opts);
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
      const cv = (type === 'eccentric' && $('add-ecc-variant')) ? $('add-ecc-variant').value : null;
      conns.push.apply(conns, connectionsBetween(ids[i], ids[j], type, n, cv));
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
function connectionsBetween(aId, bId, type, n, variant) {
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
    const c = store.newConnection(type, { x: p.x, y: p.y, z: p.z }, variant ? { variant } : undefined);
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

function collectSceneClone() {
  const group = new THREE.Group();
  scene.elementGroups.forEach((g) => { if (g) group.add(g.clone(true)); });
  return group;
}

// Eksport (GLB/FBX/OBJ/render Blender): tymczasowo przełącza dekoracje na warianty render
// (ładniejsze modele do zdjęć/Blendera), a po eksporcie wraca do wariantów live.
async function withRenderModels(fn) {
  const prev = scene.isRenderModels();
  if (!prev) { scene.setRenderModels(true); await scene.ensureRenderModels(); }
  try { return await fn(); } finally { if (!prev) scene.setRenderModels(false); }
}

async function exportFBX() {
  try {
    const { FBXExporter } = await import('three/addons/exporters/FBXExporter.js');
    const exporter = new FBXExporter();
    const result = await withRenderModels(() => exporter.parse(collectSceneClone(), { binary: true }));
    store.download('projekt.fbx', result, 'application/octet-stream');
  } catch (e) {
    alert('Eksport FBX nie powiódł się: ' + (e && e.message));
  }
}

async function exportGLB() {
  try {
    const gltf = await import('./js/gltf-export.js');
    const bytes = await withRenderModels(() => gltf.exportSceneGLBBytes(collectSceneClone()));
    store.download('projekt.glb', bytes, 'model/gltf-binary');
  } catch (e) {
    alert('Eksport GLB nie powiódł się: ' + (e && e.message));
  }
}

async function exportOBJ() {
  try {
    const mod = await import('./js/obj-export.js');
    const { obj, mtl } = await withRenderModels(() => { const root = collectSceneClone(); return { obj: mod.exportSceneOBJ(root, { mtl: 'projekt.mtl' }), mtl: mod.exportSceneMTL(root) }; });
    store.download('projekt.obj', obj, 'text/plain;charset=utf-8');
    setTimeout(() => store.download('projekt.mtl', mtl, 'text/plain;charset=utf-8'), 300);
  } catch (e) {
    alert(i18n.t('export.objErr') + (e && e.message));
  }
}


// Zamienia Uint8Array na base64 (chunkami — bez przepełnienia stosu przy dużych scenach).
function bytesToBase64(bytes) {
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

// Zapisuje PNG (z base64) jako plik.
function downloadPngBase64(b64, filename) {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const blob = new Blob([u8], { type: 'image/png' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 200);
}

// --- Render Blender: opcje post-processingu (DOF, tonemapping, kolor, winieta) ---
const RENDER_POST_KEY = 'stolarz_render_post';
const RENDER_POST_DEFAULTS = { dof: true, aperture: 4, tonemap: 'AgX', exposure: 0, contrast: 0, saturation: 1, vignette: 0.2 };
function clampRenderNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
function renderPostFields() {
  return {
    dof: $('render-dof'), aperture: $('render-aperture'), tonemap: $('render-tonemap'),
    exposure: $('render-exposure'), contrast: $('render-contrast'), saturation: $('render-saturation'), vignette: $('render-vignette')
  };
}
function updateRenderPostOutputs() {
  const f = renderPostFields();
  const exp = clampRenderNum(f.exposure && f.exposure.value, -2, 2, 0);
  const con = clampRenderNum(f.contrast && f.contrast.value, -1, 1, 0);
  const sat = clampRenderNum(f.saturation && f.saturation.value, 0, 2, 1);
  const vig = clampRenderNum(f.vignette && f.vignette.value, 0, 1, 0.2);
  const setTxt = (id, txt) => { const el = $(id); if (el) el.textContent = txt; };
  setTxt('render-exposure-val', (exp > 0 ? '+' : '') + exp.toFixed(1) + ' EV');
  setTxt('render-contrast-val', (con > 0 ? '+' : '') + Math.round(con * 100) + '%');
  setTxt('render-saturation-val', Math.round(sat * 100) + '%');
  setTxt('render-vignette-val', Math.round(vig * 100) + '%');
  if (f.aperture) f.aperture.disabled = !(f.dof && f.dof.checked);
}
function collectRenderPost() {
  const f = renderPostFields();
  const d = RENDER_POST_DEFAULTS;
  return {
    dof: { enabled: !!(f.dof && f.dof.checked), aperture: clampRenderNum(f.aperture && f.aperture.value, 0.7, 64, d.aperture) },
    tonemap: (f.tonemap && f.tonemap.value) || d.tonemap,
    exposure: clampRenderNum(f.exposure && f.exposure.value, -2, 2, d.exposure),
    contrast: clampRenderNum(f.contrast && f.contrast.value, -1, 1, d.contrast),
    saturation: clampRenderNum(f.saturation && f.saturation.value, 0, 2, d.saturation),
    vignette: clampRenderNum(f.vignette && f.vignette.value, 0, 1, d.vignette)
  };
}
function saveRenderPost() {
  try { localStorage.setItem(RENDER_POST_KEY, JSON.stringify(collectRenderPost())); } catch (e) {}
}
function applyRenderPost(p) {
  const f = renderPostFields();
  const d = RENDER_POST_DEFAULTS;
  const v = (p && typeof p === 'object') ? p : {};
  const dofObj = (v.dof && typeof v.dof === 'object') ? v.dof : {};
  if (f.dof) f.dof.checked = typeof v.dof === 'boolean' ? v.dof : (typeof dofObj.enabled === 'boolean' ? dofObj.enabled : d.dof);
  if (f.aperture) f.aperture.value = String(clampRenderNum(dofObj.aperture, 0.7, 64, d.aperture));
  if (f.tonemap) f.tonemap.value = ['AgX', 'Filmic', 'ACES'].includes(v.tonemap) ? v.tonemap : d.tonemap;
  if (f.exposure) f.exposure.value = String(clampRenderNum(v.exposure, -2, 2, d.exposure));
  if (f.contrast) f.contrast.value = String(clampRenderNum(v.contrast, -1, 1, d.contrast));
  if (f.saturation) f.saturation.value = String(clampRenderNum(v.saturation, 0, 2, d.saturation));
  if (f.vignette) f.vignette.value = String(clampRenderNum(v.vignette, 0, 1, d.vignette));
  updateRenderPostOutputs();
}
function initRenderPost() {
  if (!$('render-post')) return;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(RENDER_POST_KEY) || 'null'); } catch (e) {}
  applyRenderPost(saved || RENDER_POST_DEFAULTS);
  const f = renderPostFields();
  const onChange = () => { updateRenderPostOutputs(); saveRenderPost(); };
  Object.keys(f).forEach((k) => {
    if (!f[k]) return;
    f[k].addEventListener('input', onChange);
    f[k].addEventListener('change', onChange);
  });
  const reset = $('render-post-reset');
  if (reset) reset.addEventListener('click', () => { applyRenderPost(RENDER_POST_DEFAULTS); saveRenderPost(); });
}

let lastRenderPng = null;

// Render offline (fotorealizm): eksportuje scenę do GLB i wysyła base64 na POST /api/render.
async function renderBlender() {
  const overlay = $('overlay-render');
  const statusEl = $('render-status');
  const progressEl = $('render-progress');
  const resultEl = $('render-result');
  const startBtn = $('render-start');
  const dlBtn = $('render-download');
  if (!overlay) return;

  overlay.classList.remove('hidden');
  resultEl.classList.add('hidden');
  resultEl.innerHTML = '';
  dlBtn.classList.add('hidden');
  lastRenderPng = null;

  if (!store.token) {
    statusEl.textContent = i18n.t('render.blender.login');
    progressEl.classList.add('hidden');
    api.openAuth('login');
    return;
  }

  // Eksport sceny do GLB.
  let bytes;
  try {
    statusEl.textContent = i18n.t('render.blender.sending');
    const gltf = await import('./js/gltf-export.js');
    bytes = await withRenderModels(() => gltf.exportSceneGLBBytes(collectSceneClone()));
  } catch (e) {
    statusEl.textContent = i18n.t('render.blender.failed') + ' ' + (e && e.message);
    progressEl.classList.add('hidden');
    return;
  }
  if (!bytes || !bytes.length) {
    statusEl.textContent = i18n.t('render.blender.empty');
    progressEl.classList.add('hidden');
    return;
  }

  statusEl.textContent = i18n.t('render.blender.waiting');
  progressEl.classList.remove('hidden');
  startBtn.disabled = true;
  const glb = bytesToBase64(bytes);
  try {
    const res = await api.api('/api/render', { method: 'POST', body: { glb, width: 1600, height: 900, samples: 128, post: collectRenderPost(), timeoutMs: 900000 } });
    if (res && res.ok && res.png) {
      lastRenderPng = res.png;
      statusEl.textContent = i18n.t('render.blender.done');
      const img = document.createElement('img');
      img.src = 'data:image/png;base64,' + res.png;
      img.alt = i18n.t('render.blender.title');
      resultEl.appendChild(img);
      resultEl.classList.remove('hidden');
      dlBtn.classList.remove('hidden');
    } else {
      statusEl.textContent = i18n.t('render.blender.failed') + ' ' + (res && res.message ? res.message : '');
    }
  } catch (e) {
    statusEl.textContent = i18n.t('render.blender.failed') + ' ' + (e && e.message);
  } finally {
    progressEl.classList.add('hidden');
    startBtn.disabled = false;
  }
}

function deleteSelected() {
  const el = store.selectedId ? store.getEl(store.selectedId) : null;
  if (!el) return;
  const ids = selectionDelete.deleteTargetIds(store.state, store.selectedId, store.multiSelect, store.pickedGroup);
  if (!ids.length) return;
  store.pushUndo('Usunięcie');
  const idSet = new Set(ids);
  const before = store.state.elements;
  store.state.elements = before.filter((e) => !idSet.has(e.id));
  removeConnectionsFor(ids);
  // elementy usunięte także pośrednio (łączniki zależne od usuniętych płyt)
  const remainingIds = new Set(store.state.elements.map((e) => e.id));
  const removedIds = new Set(before.filter((e) => !remainingIds.has(e.id)).map((e) => e.id));
  store.state.groups.forEach((g) => {
    if (Array.isArray(g.memberIds)) g.memberIds = g.memberIds.filter((id) => !removedIds.has(id));
  });
  const droppedGids = new Set();
  store.state.groups = store.state.groups.filter((g) => {
    if (!Array.isArray(g.memberIds)) return store.state.elements.some((e) => e.groupId === g.id);
    if (g.memberIds.length < 2) { droppedGids.add(g.id); return false; }
    return true;
  });
  if (droppedGids.size) {
    store.state.elements.forEach((e) => { if (e.groupId && droppedGids.has(e.groupId)) delete e.groupId; });
  }
  store.setSelectedId(null);
  store.setMultiSelect([]);
  afterStateChange();
}

// Usuwa łączniki (konfirmaty/mimośrody) powiązane z usuniętymi płytami.
function removeConnectionsFor(panelIds) {
  const idSet = new Set(panelIds);
  store.state.elements = store.state.elements.filter((e) => {
    if (e.type !== 'confirmat' && e.type !== 'eccentric' && e.type !== 'through') return true;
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
    '<div class="help-row"><code>detail</code> — szczegóły mebla (podgląd 3D, rozkład, łączniki, x-ray, wymiary, wiercenia)</div>' +
    '<div class="help-row"><code>tool [move|resize|pencil|measure]</code> — active tool (pencil = draw panel on a face, measure = Metr)</div>' +
    '<div class="help-row"><code>nl &quot;przestaw szafkę pod okno&quot;</code>, <code>nl &quot;dodaj szafkę 80x220x60&quot;</code> — natural language (rules + AI assistant from menu)</div>' +
    '<div class="help-row"><code>turn [x|y|z] [deg]</code> — rotate selection/group by deg; <code>focus</code> — zoom to selected; <code>select &lt;mebel&gt;</code> — select furniture/group</div>' +
    '<div class="help-row"><code>llm</code> — status modelu językowego / asystenta AI</div>' +
    '<div class="help-row"><code>axis [free|x|y|z|auto]</code> — move direction lock</div>' +
    '<div class="help-row">Resize: type a number + <code>Enter</code> while dragging to set exact size (Esc cancels)</div>' +
    '<div class="help-row"><code>room [w] [h] [d]</code> — room size; <code>sun [hour] [day]</code>, <code>north &lt;deg&gt;</code></div>' +
    '<div class="help-row"><code>ceiling [on|off] [perimeter|line] [warm|white] [0-100]</code> — ceiling LED cove lighting</div>' +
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
  if (lb) { lb.textContent = i18n.t('view.' + m); lb.setAttribute('data-i18n', 'view.' + m); }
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

function tf(key, vars) {
  let s = i18n.t(key);
  Object.keys(vars || {}).forEach((k) => { s = s.split('{' + k + '}').join(String(vars[k])); });
  return s;
}

function stripQuotesLocal(s) {
  return String(s || '').trim().replace(/^["'„“”\s]+|["'„“”\s]+$/g, '');
}

// --- pomocnicze dla komend / asystenta AI ---
function selectionMoveIds() {
  const el = store.getEl(store.selectedId);
  if (!el) return [];
  if (el.groupId && store.pickedGroup) return store.state.elements.filter((x) => x.groupId === el.groupId).map((x) => x.id);
  return [el.id];
}

function translateSelection(dx, dy, dz) {
  const el = store.getEl(store.selectedId);
  if (!el) return 0;
  const ids = selectionMoveIds();
  ids.forEach((id) => {
    const e = store.getEl(id);
    if (!e) return;
    e.transform.x = store.round((e.transform.x || 0) + dx, 1);
    e.transform.y = store.round((e.transform.y || 0) + dy, 1);
    e.transform.z = store.round((e.transform.z || 0) + dz, 1);
  });
  if (el.groupId && store.pickedGroup) {
    const g = store.getGroup(el.groupId);
    if (g && g.assembly && g.assembly.origin) {
      g.assembly.origin.x = store.round((g.assembly.origin.x || 0) + dx, 1);
      g.assembly.origin.y = store.round((g.assembly.origin.y || 0) + dy, 1);
      g.assembly.origin.z = store.round((g.assembly.origin.z || 0) + dz, 1);
    }
  }
  store.hooks.afterStateChange();
  return ids.length;
}

function rotateSelectionBy(axis, deg) {
  const el = store.getEl(store.selectedId);
  if (!el || !isFinite(deg) || !deg) return false;
  const gid = (el.groupId && store.pickedGroup) ? el.groupId : null;
  const grp = gid ? store.getGroup(gid) : null;
  const ax = ['x', 'y', 'z'].indexOf(String(axis || 'y').toLowerCase()) >= 0 ? String(axis || 'y').toLowerCase() : 'y';
  // Parametryczny zestaw: obrót wokół Y przez assembly.rotation (konwencja rotateElements jest odwrotna do transform.ry).
  if (grp && grp.assembly && ax === 'y') {
    grp.assembly.rotation = nlpGeometry.normalizeDeg((Number(grp.assembly.rotation) || 0) - deg);
    templates.updateAssemblyParams(gid, {});
    return true;
  }
  const ids = gid ? store.state.elements.filter((x) => x.groupId === gid).map((x) => x.id) : [el.id];
  const members = ids.map((id) => store.getEl(id)).filter(Boolean);
  if (!members.length) return false;
  store.pushUndo('Obrót');
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  if (members.length === 1) {
    const t = members[0].transform;
    if (ax === 'x') t.rx = (t.rx || 0) + rad;
    else if (ax === 'z') t.rz = (t.rz || 0) + rad;
    else t.ry = (t.ry || 0) + rad;
  } else {
    let cx = 0, cy = 0, cz = 0;
    members.forEach((m) => { cx += m.transform.x || 0; cy += m.transform.y || 0; cz += m.transform.z || 0; });
    cx /= members.length; cy /= members.length; cz /= members.length;
    members.forEach((m) => {
      const t = m.transform;
      if (ax === 'x') {
        const dy = (t.y || 0) - cy, dz = (t.z || 0) - cz;
        t.y = cy + dy * cos - dz * sin;
        t.z = cz + dy * sin + dz * cos;
        t.rx = (t.rx || 0) + rad;
      } else if (ax === 'z') {
        const dx = (t.x || 0) - cx, dy = (t.y || 0) - cy;
        t.x = cx + dx * cos - dy * sin;
        t.y = cy + dx * sin + dy * cos;
        t.rz = (t.rz || 0) + rad;
      } else {
        const dx = (t.x || 0) - cx, dz = (t.z || 0) - cz;
        t.x = cx + dx * cos + dz * sin;
        t.z = cz - dx * sin + dz * cos;
        t.ry = (t.ry || 0) + rad;
      }
    });
  }
  store.hooks.afterStateChange();
  return true;
}

function elementBoxFor(el) {
  if (!el || !scene.elementGroups) return null;
  const g = scene.elementGroups.get(el.id);
  if (!g) return null;
  g.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g);
  if (b.isEmpty()) return null;
  return { min: { x: b.min.x, y: b.min.y, z: b.min.z }, max: { x: b.max.x, y: b.max.y, z: b.max.z } };
}

function boxForIds(ids) {
  let out = null;
  (ids || []).forEach((id) => {
    const el = store.getEl(id);
    if (!el) return;
    if (['confirmat', 'eccentric', 'through'].indexOf(el.type) >= 0) return;
    const b = elementBoxFor(el);
    if (!b) return;
    if (!out) out = { min: { x: b.min.x, y: b.min.y, z: b.min.z }, max: { x: b.max.x, y: b.max.y, z: b.max.z } };
    else {
      out.min.x = Math.min(out.min.x, b.min.x); out.min.y = Math.min(out.min.y, b.min.y); out.min.z = Math.min(out.min.z, b.min.z);
      out.max.x = Math.max(out.max.x, b.max.x); out.max.y = Math.max(out.max.y, b.max.y); out.max.z = Math.max(out.max.z, b.max.z);
    }
  });
  return out;
}

function collectSceneBoxes(excludeIds) {
  const exclude = new Set(excludeIds || []);
  const out = [];
  const seenGroup = new Set();
  (store.state.groups || []).forEach((g) => {
    const members = store.state.elements.filter((e) => e.groupId === g.id && ['confirmat', 'eccentric', 'through'].indexOf(e.type) < 0);
    if (!members.length) return;
    seenGroup.add(g.id);
    if (members.some((e) => exclude.has(e.id))) return;
    const box = boxForIds(members.map((e) => e.id));
    if (box) out.push({ id: g.id, groupId: g.id, min: box.min, max: box.max });
  });
  store.state.elements.forEach((e) => {
    if (e.groupId) return;
    if (exclude.has(e.id)) return;
    if (['confirmat', 'eccentric', 'through'].indexOf(e.type) >= 0) return;
    const box = elementBoxFor(e);
    if (box) out.push({ id: e.id, groupId: null, min: box.min, max: box.max });
  });
  return out;
}

function currentVisualFacingDeg(el) {
  if (!el) return 0;
  if (el.groupId && store.pickedGroup) {
    const g = store.getGroup(el.groupId);
    if (g && g.assembly && g.assembly.rotation != null) return nlpGeometry.normalizeDeg(-(Number(g.assembly.rotation) || 0));
    const members = store.state.elements.filter((x) => x.groupId === el.groupId && ['confirmat', 'eccentric', 'through'].indexOf(x.type) < 0);
    const m = members[0] || el;
    return nlpGeometry.normalizeDeg((((m.transform && m.transform.ry) || 0) * 180) / Math.PI);
  }
  return nlpGeometry.normalizeDeg((((el.transform && el.transform.ry) || 0) * 180) / Math.PI);
}

function selectTargetByQuery(query) {
  const res = nlpGeometry.resolveTarget({
    elements: store.state.elements,
    groups: store.state.groups,
    query,
    selectedId: store.selectedId
  });
  if (!res || !res.ok) return res || { ok: false, error: 'not_found' };
  store.setMultiSelect([]);
  store.setPickedGroup(!!res.groupId);
  scene.setSelected(res.elementId);
  return res;
}

function selectTargetByCommand(query) {
  const out = String(runCommand('select ' + String(query || '').trim()) || '');
  if (!/^wybrano/i.test(out)) return { ok: false };
  const el = store.getEl(store.selectedId);
  if (!el) return { ok: false };
  let name = el.name || el.type;
  const gid = (el.groupId && store.pickedGroup) ? el.groupId : null;
  if (gid) { const g = store.getGroup(gid); if (g && g.name) name = g.name; }
  return { ok: true, name, groupId: gid };
}

function runSetShelves(intent) {
  if (!store.selectedId) return i18n.t('ai.shelvesNone');
  const el = store.getEl(store.selectedId);
  if (!el) return i18n.t('ai.shelvesNone');
  const gid = el.groupId;
  const grp = gid ? store.getGroup(gid) : null;
  if (!grp || !grp.assembly) return i18n.t('ai.shelvesNone');
  const params = grp.assembly.params || {};
  const hasParam = Object.prototype.hasOwnProperty.call(params, 'shelfCount');
  if (!hasParam) {
    if (intent.delta > 0) {
      let count = 0;
      for (let i = 0; i < intent.delta; i++) {
        if (!templates.arrangementAdd(gid, 'shelf')) break;
        count++;
      }
      return count > 0 ? tf('ai.shelvesAdded', { count }) : i18n.t('ai.shelvesNone');
    }
    return i18n.t('ai.shelvesNone');
  }
  const cur = Number(params.shelfCount) || 0;
  let next = intent.count != null ? intent.count : cur + (intent.delta || 0);
  next = Math.max(0, Math.min(20, Math.round(next)));
  if (next === cur) return tf('ai.shelvesSet', { count: next });
  templates.updateAssemblyParams(gid, { shelfCount: next });
  return tf('ai.shelvesSet', { count: next });
}

function runOpenClose(action, target, opening) {
  const act = ['open', 'close', 'toggle'].indexOf(String(action || '').toLowerCase()) >= 0 ? String(action || '').toLowerCase() : 'toggle';
  const isOpenable = (el) => !!(el && (el.type === 'door' || el.type === 'drawer' || el.liftPart || (el.type === 'appliance' && (el.appliance === 'roller' || el.appliance === 'blinds'))));
  let candidates = [];
  let label = '';
  if (target) {
    const res = nlpGeometry.resolveTarget({ elements: store.state.elements, groups: store.state.groups, query: target, selectedId: store.selectedId });
    if (!res.ok) return tf('ai.targetNotFound', { q: target });
    res.ids.forEach((id) => { const el = store.getEl(id); if (el) candidates.push(el); });
    label = res.name || target;
  } else {
    const el = store.getEl(store.selectedId);
    if (el) {
      const ids = (el.groupId && store.pickedGroup) ? store.state.elements.filter((x) => x.groupId === el.groupId).map((x) => x.id) : [el.id];
      ids.forEach((id) => { const x = store.getEl(id); if (x) candidates.push(x); });
      if (el.groupId && store.pickedGroup) { const g = store.getGroup(el.groupId); if (g && g.name) label = g.name; }
      else label = el.name || el.type;
    }
    if (!opening && !candidates.some(isOpenable) && aiChat.lastTarget) {
      const res = nlpGeometry.resolveTarget({ elements: store.state.elements, groups: store.state.groups, query: aiChat.lastTarget, selectedId: store.selectedId });
      if (res.ok) {
        res.ids.forEach((id) => { const x = store.getEl(id); if (x) candidates.push(x); });
        if (!label) label = res.name || aiChat.lastTarget;
      }
    }
  }
  const targets = candidates.filter(isOpenable);
  if (targets.length) {
    const anyOpen = targets.some((el) => !!el.open);
    const desired = act === 'open' ? 1 : (act === 'close' ? 0 : (anyOpen ? 0 : 1));
    targets.forEach((el) => { el.open = desired; });
    if (store.hooks && typeof store.hooks.refreshProps === 'function') store.hooks.refreshProps();
    return tf(desired ? 'ai.open.opened' : 'ai.open.closed', { name: label || i18n.t('ai.open.elements'), count: targets.length });
  }
  if (target) return i18n.t('ai.open.none');
  const wantType = opening === 'window' ? 'window' : (opening === 'door' ? 'door' : null);
  const ops = (store.openings || []).filter((o) => (wantType ? o.type === wantType : (o.type === 'door' || o.type === 'window')));
  if (ops.length) {
    const anyOpen = ops.some((o) => !!o.open);
    const desired = act === 'open' ? 1 : (act === 'close' ? 0 : (anyOpen ? 0 : 1));
    ops.forEach((o) => { if ((!!o.open) !== (!!desired)) { if (typeof scene.toggleOpening === 'function') scene.toggleOpening(o.id); else o.open = desired; } });
    return tf(desired ? 'ai.open.openedOpening' : 'ai.open.closedOpening', { count: ops.length });
  }
  return i18n.t('ai.open.none');
}

function executeMoveTo(intent, debug) {
  let label = '';
  if (intent.target) {
    if (debug) debug.commands.push('select ' + intent.target);
    const sel = selectTargetByCommand(intent.target);
    if (!sel.ok) return tf('ai.targetNotFound', { q: intent.target });
    label = sel.name || intent.target;
  }
  const el = store.getEl(store.selectedId);
  if (!el) return i18n.t('cmd.nothing');
  if (!label) {
    if (el.groupId && store.pickedGroup) { const g = store.getGroup(el.groupId); label = (g && g.name) || el.name || el.type; }
    else label = el.name || el.type;
  }
  const curIds = () => selectionMoveIds();
  const box = boxForIds(curIds());
  if (!box) return i18n.t('ai.err.noGeometry');
  let anchorBox = null;
  if (intent.landmark === 'przy') {
    const ar = nlpGeometry.resolveTarget({ elements: store.state.elements, groups: store.state.groups, query: intent.anchor, selectedId: store.selectedId });
    if (!ar.ok) return tf('ai.anchorNotFound', { q: intent.anchor || '' });
    anchorBox = boxForIds(ar.ids);
    if (!anchorBox) return tf('ai.anchorNotFound', { q: intent.anchor || '' });
  }
  const curFace = currentVisualFacingDeg(store.getEl(store.selectedId));
  const boxesNow = collectSceneBoxes(curIds());
  const doResolve = (cornerOverride) => nlpGeometry.resolveMoveTo({
    intent: Object.assign({}, intent, cornerOverride ? { corner: cornerOverride, nextCorner: false } : {}),
    room: store.room,
    openings: store.openings,
    box,
    currentRotationDeg: curFace,
    boxes: boxesNow,
    anchorBox
  });
  let res;
  if (intent.landmark === 'rog' && intent.nextCorner) {
    const bcx = (box.min.x + box.max.x) / 2;
    const bcz = (box.min.z + box.max.z) / 2;
    const curCorner = (bcx >= 0 ? 'prawy' : 'lewy') + '_' + (bcz >= 0 ? 'przod' : 'tyl');
    const order = ['lewy_przod', 'prawy_przod', 'prawy_tyl', 'lewy_tyl'];
    const start = Math.max(0, order.indexOf(curCorner));
    res = null;
    for (let k = 1; k <= 3; k++) {
      const cand = order[(start + k) % 4];
      const r = doResolve(cand);
      if (r.ok) { res = r; break; }
    }
    if (!res) return i18n.t('ai.err.noSpace');
  } else {
    res = doResolve(null);
  }
  if (!res.ok) {
    const keyMap = {
      no_window: 'ai.err.noWindow', no_space: 'ai.err.noSpace', too_wide: 'ai.err.tooWide',
      no_room: 'ai.err.noRoom', invalid_landmark: 'ai.err.invalidLandmark',
      no_box: 'ai.err.noGeometry', anchor_not_found: 'ai.err.anchorNotFound'
    };
    return i18n.t(keyMap[res.error] || 'ai.err.generic');
  }
  if (debug) {
    debug.placement = { landmark: intent.landmark, wall: res.wall, corner: res.corner || null, x: Math.round(res.cx), z: Math.round(res.cz), ryDeg: res.ryDeg };
    (res.warnings || []).forEach((w) => {
      const msg = w === 'blocks_window' ? i18n.t('ai.warn.blocksWindow')
        : (w === 'avoided_collision' ? i18n.t('ai.warn.avoidedCollision')
          : (w === 'avoided_opening' ? i18n.t('ai.warn.avoidedOpening') : String(w)));
      debug.warnings.push({ code: w, message: msg });
    });
  }
  let delta = nlpGeometry.normalizeDeg(res.ryDeg - curFace);
  if (delta > 180) delta -= 360;
  if (Math.abs(delta) > 0.5) {
    const turnCmd = 'turn y ' + Math.round(delta);
    if (debug) debug.commands.push(turnCmd);
    runCommand(turnCmd);
  }
  const box2 = boxForIds(curIds());
  if (!box2) return i18n.t('ai.err.noGeometry');
  const cx = (box2.min.x + box2.max.x) / 2;
  const cy = (box2.min.y + box2.max.y) / 2;
  const cz = (box2.min.z + box2.max.z) / 2;
  const r1 = (v) => Math.round(v * 10) / 10;
  const dx = r1(res.cx - cx), dz = r1(res.cz - cz), dy = r1(res.h / 2 - cy);
  const moveCmd = 'move ' + dx + ' ' + dy + ' ' + dz;
  if (debug) debug.commands.push(moveCmd);
  runCommand(moveCmd);
  const where = i18n.t('ai.where.' + intent.landmark);
  let out = tf('ai.moved', { name: label, where, x: Math.round(res.cx), z: Math.round(res.cz) });
  if (res.warnings && res.warnings.indexOf('blocks_window') >= 0) out += ' ' + i18n.t('ai.warn.blocksWindow');
  return out;
}

function appendAiMessage(role, text, opts) {
  const entry = { role: role === 'assistant' ? 'assistant' : 'user', text: String(text == null ? '' : text), pending: !!(opts && opts.pending) };
  const wrap = $('ai-messages');
  if (wrap) {
    const empty = $('ai-empty');
    if (empty) empty.classList.add('hidden');
    const row = document.createElement('div');
    row.className = 'ai-msg ' + (entry.role === 'assistant' ? 'ai-msg-assistant' : 'ai-msg-user') + (entry.pending ? ' ai-msg-pending' : '');
    const bubble = document.createElement('div');
    bubble.className = 'ai-bubble';
    bubble.textContent = entry.text;
    row.appendChild(bubble);
    wrap.appendChild(row);
    entry.el = row;
    entry.bubble = bubble;
    wrap.scrollTop = wrap.scrollHeight;
  }
  aiChat.messages.push(entry);
  return entry;
}

function buildAiDebugEl(trace, entry) {
  const box = document.createElement('div');
  box.className = 'ai-debug';
  const addRow = (label, value, pre) => {
    const row = document.createElement('div');
    row.className = 'ai-debug-row';
    const lab = document.createElement('span');
    lab.className = 'ai-debug-label';
    lab.textContent = label;
    const val = document.createElement(pre ? 'pre' : 'div');
    val.className = pre ? 'ai-debug-pre' : 'ai-debug-val';
    val.textContent = value;
    row.appendChild(lab);
    row.appendChild(val);
    box.appendChild(row);
  };
  let sourceLabel = i18n.t('ai.debug.sourceNone');
  if (trace.source === 'rules') sourceLabel = i18n.t('ai.debug.sourceRules');
  else if (trace.reason === 'model_not_ready') sourceLabel = i18n.t('ai.debug.sourceNotReady');
  else if (trace.source && String(trace.source).indexOf('llm:') === 0) sourceLabel = tf('ai.debug.sourceModel', { name: trace.provider || String(trace.source).slice(4) });
  addRow(i18n.t('ai.debug.source'), sourceLabel);
  if (trace.model && trace.model.family) {
    const bits = [trace.model.family];
    if (trace.model.device) bits.push(trace.model.device);
    if (trace.model.dtype) bits.push(trace.model.dtype);
    addRow(i18n.t('ai.debug.model'), bits.join(' · '));
  }
  addRow(i18n.t('ai.debug.ms'), String(trace.ms != null ? trace.ms : 0) + ' ms');
  const rawText = trace.rawOutput != null && String(trace.rawOutput).trim() !== '' ? String(trace.rawOutput) : (trace.rawOutput != null ? i18n.t('ai.debug.emptyOutput') : '—');
  addRow(i18n.t('ai.debug.raw'), rawText, true);
  if (trace.error) {
    const errKey = trace.error === 'empty_output' ? 'ai.debug.err.emptyOutput'
      : (trace.error === 'parse_error' ? 'ai.debug.err.parseError'
        : (trace.error === 'invalid_intent' ? 'ai.debug.err.invalidIntent' : null));
    addRow(i18n.t('ai.debug.error'), errKey ? (i18n.t(errKey) + ' (' + trace.error + ')') : String(trace.error));
  }
  addRow(i18n.t('ai.debug.intent'), trace.intent ? JSON.stringify(trace.intent, null, 2) : '—', true);
  const cmds = Array.isArray(trace.commands) && trace.commands.length ? trace.commands.join('\n') : '—';
  addRow(i18n.t('ai.debug.commands'), cmds, true);
  const warns = Array.isArray(trace.warnings) && trace.warnings.length
    ? trace.warnings.map((w) => (w && w.code ? (w.code + (w.message ? ': ' + w.message : '')) : String(w))).join('\n')
    : '—';
  addRow(i18n.t('ai.debug.warnings'), warns, true);
  if (trace.placement) addRow(i18n.t('ai.debug.placement'), JSON.stringify(trace.placement), true);
  const actions = document.createElement('div');
  actions.className = 'ai-debug-actions';
  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'ai-debug-btn';
  saveBtn.textContent = i18n.t('ai.debug.saveEval');
  saveBtn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const key = 'stolarz_ai_eval_failures';
    let arr = [];
    try { arr = JSON.parse(localStorage.getItem(key) || '[]') || []; } catch (err) { arr = []; }
    arr.push({
      text: (entry && entry.userText) || '',
      context: (entry && entry.context) || undefined,
      expect: null,
      got: trace && trace.intent ? trace.intent : { error: trace && trace.error, reason: trace && trace.reason },
      source: trace && trace.source || null,
      error: trace && trace.error || null,
      ts: new Date().toISOString()
    });
    try { localStorage.setItem(key, JSON.stringify(arr)); } catch (err) {}
    saveBtn.textContent = tf('ai.debug.savedEval', { count: arr.length });
  };
  const dlBtn = document.createElement('button');
  dlBtn.type = 'button';
  dlBtn.className = 'ai-debug-btn';
  dlBtn.textContent = i18n.t('ai.debug.downloadEval');
  dlBtn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const key = 'stolarz_ai_eval_failures';
    let arr = [];
    try { arr = JSON.parse(localStorage.getItem(key) || '[]') || []; } catch (err) { arr = []; }
    const body = arr.map((r) => JSON.stringify(r)).join('\n') + (arr.length ? '\n' : '');
    const blob = new Blob([body], { type: 'application/x-ndjson;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'eval-failures.jsonl';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (err) {} }, 1000);
  };
  actions.appendChild(saveBtn);
  actions.appendChild(dlBtn);
  box.appendChild(actions);
  return box;
}

function renderAiDebug(entry) {
  if (!entry || !entry.el || entry.role !== 'assistant') return;
  const old = entry.el.querySelector('.ai-debug');
  if (old) old.remove();
  if (!entry.debug) return;
  entry.el.appendChild(buildAiDebugEl(entry.debug, entry));
}

function updateAiMessage(entry, text, opts) {
  if (!entry) return;
  entry.text = String(text == null ? '' : text);
  entry.pending = !!(opts && opts.pending);
  if (opts && opts.debug !== undefined) entry.debug = opts.debug;
  if (entry.bubble) entry.bubble.textContent = entry.text;
  if (entry.el) entry.el.classList.toggle('ai-msg-pending', entry.pending);
  renderAiDebug(entry);
  const wrap = $('ai-messages');
  if (wrap) wrap.scrollTop = wrap.scrollHeight;
  const res = $('ai-result');
  if (res) res.textContent = entry.pending ? '' : entry.text;
}

function aiHistoryForPrompt() {
  return aiChat.messages
    .filter((m) => !m.pending && m.text)
    .slice(-8)
    .map((m) => ({ role: m.role, content: m.text }));
}

function currentSelectionTargetQuery() {
  const el = store.getEl(store.selectedId);
  if (!el) return null;
  if (el.groupId && store.pickedGroup) {
    const g = store.getGroup(el.groupId);
    if (g && g.assembly && g.assembly.kind) return g.assembly.kind;
    if (g && g.name) return g.name;
  }
  return el.appliance || el.name || el.type || null;
}

function updateAiContextAfterIntent(intent) {
  if (!intent) return;
  if (intent.dir) aiChat.lastMoveDir = String(intent.dir);
  if (intent.intent === 'move') {
    const dx = Number(intent.dx) || 0, dy = Number(intent.dy) || 0, dz = Number(intent.dz) || 0;
    if (dx || dy || dz) {
      if (Math.abs(dx) >= Math.abs(dz) && Math.abs(dx) >= Math.abs(dy) && dx) aiChat.lastMoveDir = dx < 0 ? 'lewo' : 'prawo';
      else if (Math.abs(dy) >= Math.abs(dz) && dy) aiChat.lastMoveDir = dy < 0 ? 'dol' : 'gore';
      else if (dz) aiChat.lastMoveDir = dz < 0 ? 'tyl' : 'przod';
    }
  }
  if (intent.target) { aiChat.lastTarget = String(intent.target); return; }
  const cur = currentSelectionTargetQuery();
  if (cur) aiChat.lastTarget = cur;
  else if (intent.intent === 'delete') aiChat.lastTarget = null;
}

async function executeIntent(intent, debug) {
  if (!intent || !intent.intent) return '';
  const dbg = debug || null;
  if (dbg) {
    if (!Array.isArray(dbg.commands)) dbg.commands = [];
    if (!Array.isArray(dbg.warnings)) dbg.warnings = [];
    if (!dbg.intent) dbg.intent = Object.assign({}, intent);
  }
  if (intent.intent === 'answer') {
    if (intent.faq) return i18n.t('ai.faq.' + intent.faq);
    return String(intent.text || '').trim() || i18n.t('ai.unknown');
  }
  if (intent.intent === 'unknown') return i18n.t('ai.unknown');
  if (intent.intent === 'greeting') return i18n.t(intent.kind === 'thanks' ? 'ai.greet.thanks' : 'ai.greet.hello');
  if (intent.intent === 'toggle_open') {
    if (dbg) { const cmd = nlp.toCommands(intent)[0]; if (cmd) dbg.commands.push(cmd); }
    return runOpenClose(intent.action, intent.target, intent.opening);
  }
  if (intent.intent === 'set_shelves') {
    if (intent.target) {
      if (dbg) dbg.commands.push('select ' + intent.target);
      const r = selectTargetByCommand(intent.target);
      if (!r.ok) return tf('ai.targetNotFound', { q: intent.target });
    } else if (!store.selectedId && aiChat.lastTarget) {
      if (dbg) dbg.commands.push('select ' + aiChat.lastTarget);
      selectTargetByCommand(aiChat.lastTarget);
    }
    const noTarget = Object.assign({}, intent);
    delete noTarget.target;
    const cmds = nlp.toCommands(noTarget);
    if (dbg) cmds.forEach((c) => dbg.commands.push(c));
    return cmds.map((c) => String(runCommand(c) || '')).filter(Boolean).join('\n') || i18n.t('ai.shelvesNone');
  }
  if (intent.intent === 'add_template') {
    const cmds = nlp.toCommands(intent);
    if (dbg) cmds.forEach((c) => dbg.commands.push(c));
    let outp = cmds.map((c) => String(runCommand(c) || '')).filter(Boolean).join('\n');
    if (intent.place) {
      const moveIntent = Object.assign({ intent: 'move_to', target: intent.kind }, intent.place);
      const moved = executeMoveTo(moveIntent, dbg);
      outp = outp ? outp + '\n' + moved : moved;
    }
    return outp || i18n.t('cmd.nothing');
  }
  if (intent.intent === 'query') return intent.answer || i18n.t('ai.clarify');
  if (intent.intent === 'move_to') return executeMoveTo(intent, dbg);
  if (intent.intent === 'select') {
    if (!intent.target) return i18n.t('cmd.nothing');
    if (dbg) dbg.commands.push('select ' + intent.target);
    const r = selectTargetByCommand(intent.target);
    return r.ok ? tf('ai.selected', { name: r.name || intent.target }) : tf('ai.targetNotFound', { q: intent.target });
  }
  if (intent.intent === 'focus') {
    if (intent.target) {
      if (dbg) dbg.commands.push('select ' + intent.target);
      const r = selectTargetByCommand(intent.target);
      if (!r.ok) return tf('ai.targetNotFound', { q: intent.target });
    }
    if (dbg) dbg.commands.push('focus');
    return runCommand('focus');
  }
  if (intent.intent === 'rotate' || intent.intent === 'delete' || intent.intent === 'move') {
    if (intent.target) {
      if (dbg) dbg.commands.push('select ' + intent.target);
      const r = selectTargetByCommand(intent.target);
      if (!r.ok) return tf('ai.targetNotFound', { q: intent.target });
    } else if (intent.intent === 'delete' && !store.selectedId) {
      const q = aiChat.lastTarget || currentSelectionTargetQuery();
      if (q) {
        if (dbg) dbg.commands.push('select ' + q);
        const r = selectTargetByCommand(q);
        if (!r.ok) return i18n.t('ai.nothingToDelete');
      } else {
        return i18n.t('ai.nothingToDelete');
      }
    }
    if (intent.intent === 'delete' && !store.selectedId) return i18n.t('ai.nothingToDelete');
    const noTarget = Object.assign({}, intent);
    delete noTarget.target;
    const cmds = nlp.toCommands(noTarget);
    if (dbg) cmds.forEach((c) => dbg.commands.push(c));
    let outp = cmds.map((c) => String(runCommand(c) || '')).filter(Boolean).join('\n');
    if (intent.intent === 'move') {
      const box = boxForIds(selectionMoveIds());
      if (box && !nlpGeometry.insideRoom(box, store.room, 15)) {
        const warn = i18n.t('ai.warn.outOfRoom');
        outp = outp ? outp + '\n' + warn : warn;
        if (dbg) dbg.warnings.push({ code: 'out_of_room', message: warn });
      }
    }
    return outp || i18n.t('cmd.nothing');
  }
  const cmds = nlp.toCommands(intent);
  if (!cmds.length) return i18n.t('ai.noCommands');
  if (dbg) cmds.forEach((c) => dbg.commands.push(c));
  return cmds.map((c) => String(runCommand(c) || '')).filter(Boolean).join('\n');
}

async function runNlCommand(text, opts) {
  const raw = stripQuotesLocal(text);
  if (!raw) return i18n.t('cmd.nlNoMatch');
  const started = Date.now();
  const history = aiHistoryForPrompt();
  const lastTarget = currentSelectionTargetQuery() || aiChat.lastTarget;
  appendAiMessage('user', raw);
  const pending = appendAiMessage('assistant', i18n.t('ai.thinking'), { pending: true });
  pending.userText = raw;
  pending.context = { lastTarget, lastMoveDir: aiChat.lastMoveDir || null };
  let out = '';
  const st = llmBrowser.getState();
  const mInfo = llmBrowser.MODELS[st.modelKey] || llmBrowser.MODEL;
  const providerInfo = {
    family: mInfo.family,
    id: mInfo.id,
    device: st.device || st.preferredDevice || null,
    dtype: st.dtype || st.preferredDtype || null
  };
  const trace = {
    source: 'none', provider: null, model: providerInfo, rawOutput: null, attempts: [],
    intent: null, commands: [], warnings: [], placement: null, error: null, reason: null, ms: 0
  };
  try {
    const detail = await nlp.interpretDetailed(raw, { context: { lastTarget, lastMoveDir: aiChat.lastMoveDir }, history, providerInfo });
    if (detail.debug) Object.assign(trace, detail.debug);
    if (!Array.isArray(trace.commands)) trace.commands = [];
    if (!Array.isArray(trace.warnings)) trace.warnings = [];
    if (!Array.isArray(trace.attempts)) trace.attempts = [];
    if (detail.ok) {
      trace.intent = detail.debug && detail.debug.intent ? detail.debug.intent : detail.intent;
      out = await executeIntent(detail.intent, trace);
      if (!out) out = i18n.t('cmd.nlNoMatch');
      updateAiContextAfterIntent(detail.intent);
    } else {
      trace.reason = detail.reason || null;
      trace.error = detail.error || detail.reason || null;
      if (detail.reason === 'no_provider') out = i18n.t('ai.needEnable');
      else if (detail.reason === 'model_not_ready') out = i18n.t('ai.notReady');
      else if (detail.reason === 'invalid_response') out = i18n.t('ai.invalidResponse');
      else if (detail.reason === 'provider_error') out = tf('ai.providerError', { msg: detail.error || '' });
      else out = i18n.t('cmd.nlNoMatch');
    }
  } catch (err) {
    trace.error = (err && err.message) || String(err);
    out = tf('ai.providerError', { msg: trace.error });
  }
  trace.ms = Date.now() - started;
  updateAiMessage(pending, out || i18n.t('cmd.nlNoMatch'), { debug: trace });
  if (opts && opts.source === 'cmd') { try { console.log('[AI] ' + raw, trace); } catch (e) {} }
  return out;
}

async function runCommandAsync(text) {
  const t = String(text || '').trim();
  if (!t) return '';
  const parts = t.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const args = parts.slice(1);
  if (cmd === 'nl' || cmd === 'powiedz') return await runNlCommand(args.join(' '), { source: 'cmd' });
  return runCommand(t);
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
    const res = nlp.run(stripQuotesLocal(args.join(' ')), runCommand);
    return res || i18n.t('cmd.nlNoMatch');
  }
  if (cmd === 'llm') {
    const names = nlp.providerNames();
    const st = llmBrowser.getState();
    let ai;
    if (st.ready) ai = i18n.t('ai.status.shortReady') + ' (' + st.device + ')';
    else if (st.loading) ai = i18n.t('ai.status.loading') + ' ' + (st.progress || 0) + '%';
    else ai = i18n.t('ai.status.notReady');
    const base = names.length ? ('LLM: ' + names.join(', ') + (nlp.getProvider() ? ' (aktywny: ' + nlp.getProvider() + ')' : '')) : i18n.t('cmd.llmNone');
    return base + ' | AI: ' + ai;
  }

  const elMap = { panel: 'panel', door: 'door', drawer: 'drawer', frame: 'frame', confirmat: 'confirmat', eccentric: 'eccentric', through: 'through' };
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
    store.pushUndo('Przesunięcie');
    translateSelection(dx, dy, dz);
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

  if (cmd === 'turn') {
    if (!store.selectedId) return i18n.t('cmd.nothing');
    const axis = ['x', 'y', 'z'].indexOf((args[0] || 'y').toLowerCase()) >= 0 ? (args[0] || 'y').toLowerCase() : 'y';
    const deg = args.length > 1 ? parseFloat(args[1]) : 90;
    if (!isFinite(deg)) return 'turn <x|y|z> <stopnie>';
    const ok = rotateSelectionBy(axis, deg);
    return ok ? ('obrót ' + axis + ' o ' + deg + '°') : i18n.t('cmd.nothing');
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
    if (!el) {
      const q = args.join(' ').trim();
      if (q) {
        const res = selectTargetByQuery(q);
        if (res && res.ok) return 'wybrano: ' + (res.name || res.elementId) + (res.groupId ? ' [grupa]' : '');
      }
      return 'nie znaleziono: ' + args.join(' ');
    }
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
    store.pushUndo('Pozycja');
    const dx = !isNaN(x) ? x - (el.transform.x || 0) : 0;
    const dy = !isNaN(y) ? y - (el.transform.y || 0) : 0;
    const dz = !isNaN(z) ? z - (el.transform.z || 0) : 0;
    translateSelection(dx, dy, dz);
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

  if (cmd === 'undo') { appUndo(); return 'cofnięto'; }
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
    const res = templates.applyTemplate(kind, kv);
    if (res && res.gid) {
      const first = store.state.elements.find((e) => e.groupId === res.gid);
      if (first) {
        store.setMultiSelect([]);
        store.setPickedGroup(true);
        scene.setSelected(first.id);
      }
    }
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
  if (cmd === 'focus') {
    if (!store.selectedId) { applyViewUI('persp'); scene.frameRoom(); return 'kadr: pomieszczenie w widoku'; }
    if (scene.focusElement) scene.focusElement(store.selectedId);
    const el = store.getEl(store.selectedId);
    return 'kadr: ' + ((el && (el.name || el.type)) || 'element');
  }
  if (cmd === 'bom') { const b = document.getElementById('btn-bom'); if (b) b.click(); return 'lista elementów (BOM)'; }
  if (cmd === 'offer') { const b = document.getElementById('bom-offer'); if (b) b.click(); return 'oferta do druku'; }
  if (cmd === 'quote' || cmd === 'wycena') { const b = document.getElementById('btn-quote'); if (b) b.click(); return 'wycena projektu'; }
  if (cmd === 'cut') { const b = document.getElementById('btn-cut'); if (b) b.click(); return 'rozkrój płyt'; }
  if (cmd === 'drc') { const d = document.getElementById('btn-drc'); if (d) d.click(); return 'kontrola DRC'; }
  if (cmd === 'detail' || cmd === 'szczegoly' || cmd === 'szczegóły') {
    const el = store.getEl(store.selectedId);
    if (!el) return 'zaznacz mebel';
    const ok = furnitureDetail.open();
    const grp = el.groupId ? store.getGroup(el.groupId) : null;
    return ok ? ('szczegóły: ' + ((grp && grp.name) || el.name || el.type)) : 'nie udało się otworzyć szczegółów';
  }

  if (cmd === 'render') {
    const mode = (args[0] || '').toLowerCase();
    if (!mode) return 'tryby: ' + RENDER_MODES.join(', ');
    if (RENDER_MODES.indexOf(mode) < 0) return 'tryby: ' + RENDER_MODES.join(', ');
    applyRenderUI(mode);
    return 'render: ' + mode;
  }

  if (cmd === 'shelves') {
    const kv = parseKV(args);
    if (kv.target) {
      const r = selectTargetByCommand(String(kv.target));
      if (!r.ok) return tf('ai.targetNotFound', { q: kv.target });
    }
    return runSetShelves({ count: kv.count != null ? Number(kv.count) : undefined, delta: kv.delta != null ? Number(kv.delta) : undefined });
  }

  if (cmd === 'doors' || cmd === 'drzwi') {
    const action = (args[0] || 'toggle').toLowerCase();
    const kv = parseKV(args.slice(1));
    return runOpenClose(action, kv.target || null, kv.opening || null);
  }

  if (cmd === 'opening') {
    const kind = (args[0] || 'window').toLowerCase();
    if (['window', 'door', 'garage', 'roof'].indexOf(kind) < 0) return 'opening <window|door|garage|roof> [wall=front|back|left|right] [pos=0.5] [w=mm] [winType=...]';
    const kv = parseKV(args.slice(1));
    let wall = kind === 'roof' ? 'roof' : (kv.wall ? String(kv.wall).toLowerCase() : (kind === 'window' ? 'back' : 'front'));
    if (kind !== 'roof' && ['front', 'back', 'left', 'right'].indexOf(wall) < 0) return 'ściana: front, back, left, right';
    const openings = store.openings || [];
    let pos = kv.pos != null ? Number(kv.pos) : NaN;
    if (!isFinite(pos)) {
      const same = openings.filter((o) => o.wall === wall);
      const cands = [0.5, 0.25, 0.75, 0.35, 0.65, 0.15, 0.85];
      pos = cands.find((c) => !same.some((o) => Math.abs((o.pos || 0.5) - c) < 0.12));
      if (pos == null) pos = 0.5;
    } else if (pos > 1 && pos <= 100) pos = pos / 100;
    pos = Math.max(0.02, Math.min(0.98, pos));
    let w = kv.w != null ? Number(kv.w) : 0;
    if (!isFinite(w) || w < 0) w = 0;
    const opts = {};
    if (kind === 'window') opts.winType = kv.winType || windowTypes.DEFAULT_WINDOW_TYPE;
    store.addOpening(kind, wall, pos, w, opts);
    if (store.hooks && typeof store.hooks.afterOpeningChange === 'function') store.hooks.afterOpeningChange();
    else scene.updateRoom();
    const kindKey = kind === 'window' ? 'room.window' : (kind === 'door' ? 'room.door' : (kind === 'garage' ? 'room.garage' : 'room.roofWindow'));
    const wallLabel = wall === 'roof' ? i18n.t('room.roof') : i18n.t('room.wall.' + wall);
    return tf('ai.openingAdded', { kind: i18n.t(kindKey), wall: wallLabel, pos: Math.round(pos * 100) });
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

  if (cmd === 'ceiling') {
    const cl = Object.assign({ enabled: false, variant: 'perimeter', color: 'warm', brightness: 75 }, store.ceilingLight || {});
    if (!args.length) return 'oświetlenie sufitowe: ' + (cl.enabled ? 'wł.' : 'wył.') + ', ' + cl.variant + ', ' + cl.color + ', ' + cl.brightness + '% (ceiling on|off [perimeter|line] [warm|white] [0-100])';
    args.forEach((a) => {
      const v = String(a).toLowerCase();
      if (v === 'on' || v === 'włącz' || v === 'wlacz') cl.enabled = true;
      else if (v === 'off' || v === 'wyłącz' || v === 'wylacz') cl.enabled = false;
      else if (v === 'perimeter' || v === 'obwodowe' || v === 'obwod' || v === 'cove') cl.variant = 'perimeter';
      else if (v === 'line' || v === 'linia') cl.variant = 'line';
      else if (v === 'warm' || v === 'ciepłe' || v === 'cieple') cl.color = 'warm';
      else if (v === 'white' || v === 'białe' || v === 'biale') cl.color = 'white';
      else if (isFinite(Number(v))) cl.brightness = Math.max(0, Math.min(100, Number(v)));
    });
    store.setCeilingLight(cl);
    syncCeilingLightUI();
    scene.updateRoom();
    saveDraftSoon();
    return 'oświetlenie sufitowe: ' + (cl.enabled ? 'wł.' : 'wył.') + ', ' + cl.variant + ', ' + cl.color + ', ' + cl.brightness + '%';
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


async function renderTemplates() {
  const grid = $('templates-grid');
  grid.innerHTML = '';
  grid.className = 'tpl-cats';
  let libReady = false;
  try { await ensureUserLibrary(); libReady = true; } catch (err) {
    if ($('userlib-status')) $('userlib-status').textContent = i18n.t('userlib.loadError');
  }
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
  // Kolejność kategorii wg profilu odbiorcy (np. DIY zaczyna od szafek, Dom od łóżek/sypialni).
  const tplOrder = (profiles.currentProfile().tplOrder || []).slice();
  if (tplOrder.length) {
    const rank = (k) => { const i = tplOrder.indexOf(k); return i < 0 ? 999 : i; };
    groups.sort((a, b) => rank(a.key) - rank(b.key));
  }
  const userItems = libReady ? userLibrary.listUserTemplates().filter((it) => !q || norm(it.name).indexOf(q) >= 0 || norm(i18n.t('tpl.cat.user')).indexOf(q) >= 0) : [];
  if (userItems.length) {
    const sec = document.createElement('div');
    sec.className = 'tpl-cat tpl-cat-user';
    sec.dataset.cat = 'user';
    const h = document.createElement('div');
    h.className = 'tpl-cat-title';
    h.textContent = i18n.t('tpl.cat.user');
    const inner = document.createElement('div');
    inner.className = 'templates-grid';
    userItems.forEach((item) => {
      const wrap = document.createElement('div');
      wrap.className = 'tpl-user-item';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tpl-card';
      b.dataset.userTemplate = item.id;
      const icon = document.createElement('span'); icon.className = 'tpl-icon'; icon.textContent = item.icon || '🪑';
      const label = document.createElement('span'); label.textContent = item.name;
      const dims = document.createElement('span'); dims.className = 'lib-dims'; dims.textContent = item.dims.w + ' × ' + item.dims.h + ' × ' + item.dims.d + ' mm';
      const spec = document.createElement('span'); spec.className = 'lib-spec'; spec.textContent = i18n.t('userlib.spec');
      b.appendChild(icon); b.appendChild(label); b.appendChild(dims); b.appendChild(spec);
      b.onclick = () => {
        userLibrary.insertUserTemplate(item.id);
        $('overlay-templates').classList.add('hidden');
      };
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'tpl-user-del';
      del.textContent = '✕';
      del.title = i18n.t('userlib.delete');
      del.dataset.userDel = item.id;
      del.onclick = (ev) => {
        ev.stopPropagation();
        userLibrary.removeUserTemplate(item.id);
        if ($('userlib-status')) $('userlib-status').textContent = '';
        renderTemplates();
      };
      wrap.appendChild(b); wrap.appendChild(del); inner.appendChild(wrap);
    });
    sec.appendChild(h); sec.appendChild(inner); grid.appendChild(sec);
  }
  if (!groups.length && !userItems.length) {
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


let libraryCategory = moduleLibrary.LIBRARY_CATEGORIES[0].key;

function renderLibrary() {
  const catsEl = $('lib-cats');
  const gridEl = $('lib-grid');
  if (!catsEl || !gridEl) return;
  if (!moduleLibrary.LIBRARY_CATEGORIES.some((c) => c.key === libraryCategory)) {
    libraryCategory = moduleLibrary.LIBRARY_CATEGORIES[0].key;
  }
  catsEl.innerHTML = '';
  catsEl.setAttribute('aria-label', i18n.t('lib.cats'));
  moduleLibrary.LIBRARY_CATEGORIES.forEach((cat) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lib-cat' + (cat.key === libraryCategory ? ' active' : '');
    b.dataset.cat = cat.key;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', cat.key === libraryCategory ? 'true' : 'false');
    const ic = document.createElement('span');
    ic.className = 'lib-cat-icon';
    ic.textContent = cat.icon;
    const lab = document.createElement('span');
    lab.textContent = moduleLibrary.libraryCategoryLabel(cat);
    b.appendChild(ic);
    b.appendChild(lab);
    b.onclick = () => { libraryCategory = cat.key; renderLibrary(); };
    catsEl.appendChild(b);
  });
  gridEl.innerHTML = '';
  moduleLibrary.libraryModulesFor(libraryCategory).forEach((item) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lib-card';
    b.dataset.module = item.id;
    const icon = document.createElement('span');
    icon.className = 'lib-icon';
    const img = document.createElement('img');
    img.src = 'icons/' + (item.kind || (item.parts && item.parts[0] && item.parts[0].kind) || '') + '.png';
    img.alt = '';
    img.onerror = () => { img.remove(); icon.textContent = item.icon || '🪑'; };
    icon.appendChild(img);
    const name = document.createElement('span');
    name.className = 'lib-name';
    name.textContent = moduleLibrary.libraryModuleLabel(item);
    const dims = moduleLibrary.libraryModuleDims(item);
    const dimEl = document.createElement('span');
    dimEl.className = 'lib-dims';
    dimEl.textContent = dims.w + ' × ' + dims.h + ' × ' + dims.d + ' mm';
    const spec = document.createElement('span');
    spec.className = 'lib-spec';
    spec.textContent = moduleLibrary.libraryModuleSpec(item);
    b.appendChild(icon);
    b.appendChild(name);
    b.appendChild(dimEl);
    b.appendChild(spec);
    b.onclick = () => {
      moduleLibrary.insertLibraryModule(item.id);
      $('overlay-library').classList.add('hidden');
    };
    gridEl.appendChild(b);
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
  const creatorItem = ctxMenu.ctxCreatorMenuItem(el, grp, i18n.t);
  let html = (grp && grp.assembly)
    ? item('↻ Obróć Y (cały zestaw)', 'rot:y')
    : item('↻ Obróć X', 'rot:x') + item('↻ Obróć Y', 'rot:y') + item('↻ Obróć Z', 'rot:z');
  html += '<div class="ctx-sep"></div>' + item('⧉ Duplikuj', 'dup');
  if (grp) {
    html += '<div class="ctx-sep"></div>';
    if (creatorItem) html += item(creatorItem.label, creatorItem.act);
    html += item('🔍 Szczegóły mebla', 'detail');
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
    if (act === 'delete') { store.setPickedGroup(false); store.setMultiSelect([elId]); store.setSelectedId(elId); store.hooks.deleteSelected(); }
    else if (act === 'delgroup') { if (el && el.groupId) deleteGroupAll(el.groupId); }
    else if (act === 'dup') { store.setSelectedId(elId); store.setPickedGroup(!!(el && el.groupId)); duplicateSelected(); }
    else if (act === 'detail') { store.setSelectedId(elId); store.setPickedGroup(!!(el && el.groupId)); scene.setSelected(elId); furnitureDetail.open(); }
    else if (act === 'detach') { if (el && el.groupId) store.hooks.detachAssembly(el.groupId); }
    else if (act === 'ungroup') { if (el && el.groupId) store.hooks.ungroup(el.groupId); }
    else if (act.indexOf('edit:') === 0) { const cgrp = (el && el.groupId) ? store.getGroup(el.groupId) : null; ctxMenu.runCtxCreatorAction(el, cgrp, act, store.hooks); }
    else if (act.indexOf('rot:') === 0) ctxRotate(elId, act.slice(4));
  });
  document.addEventListener('click', (e) => { if (!menu.classList.contains('hidden') && !menu.contains(e.target)) hideCtxMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideCtxMenu(); });
}

// Kafelki (S133): zsynchronizuj kontrolki pasa płytek (panel Pomieszczenie) z store.wallBand.
function syncBandControls() {
  const wb = store.wallBand || {};
  const nb = normalizeTileBand(wb);
  if ($('band-enabled')) $('band-enabled').checked = !!wb.enabled;
  if ($('band-height')) $('band-height').value = wb.height || 1200;
  if ($('band-color')) $('band-color').value = wb.color || tileStyleById(nb.style).color;
  if ($('tile-style')) $('tile-style').value = nb.style;
  if ($('tile-format')) $('tile-format').value = nb.format;
  if ($('tile-orient')) $('tile-orient').value = nb.orient;
  if ($('tile-grout')) $('tile-grout').value = nb.grout;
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
  const btnLibrary = $('btn-library');
  if (btnLibrary) btnLibrary.onclick = () => {
    renderLibrary();
    $('overlay-library').classList.remove('hidden');
  };
  const tplSearch = $('templates-search');
  if (tplSearch) tplSearch.oninput = () => renderTemplates();
  const setUserLibStatus = (msg) => { if ($('userlib-status')) $('userlib-status').textContent = msg || ''; };
  if ($('userlib-save-btn')) $('userlib-save-btn').onclick = async () => {
    try { await ensureUserLibrary(); } catch (err) { setUserLibStatus(i18n.t('userlib.loadError')); return; }
    const saved = userLibrary.saveSelection();
    if (saved) {
      setUserLibStatus(i18n.t('userlib.saved') + ' ' + saved.name);
      renderTemplates();
    } else {
      setUserLibStatus(i18n.t('userlib.noSel'));
    }
  };
  if ($('userlib-export-btn')) $('userlib-export-btn').onclick = async () => {
    try { await ensureUserLibrary(); } catch (err) { setUserLibStatus(i18n.t('userlib.loadError')); return; }
    store.download('biblioteka-uzytkownika.json', userLibrary.exportUserLibrary(), 'application/json;charset=utf-8');
  };
  if ($('userlib-import-input')) $('userlib-import-input').onchange = (ev) => {
    const input = ev.target;
    const file = input.files && input.files[0];
    if (!file) return;
    const finish = async (txt) => {
      try { await ensureUserLibrary(); } catch (err) { setUserLibStatus(i18n.t('userlib.loadError')); input.value = ''; return; }
      const res = userLibrary.importUserLibrary(txt);
      if (res && res.ok) { setUserLibStatus(i18n.t('userlib.imported') + ' ' + res.imported); renderTemplates(); }
      else setUserLibStatus(i18n.t('userlib.importErr'));
      input.value = '';
    };
    const fail = () => { setUserLibStatus(i18n.t('userlib.importErr')); input.value = ''; };
    if (typeof file.text === 'function') file.text().then(finish).catch(fail);
    else { const fr = new FileReader(); fr.onload = () => finish(String(fr.result || '')); fr.onerror = fail; fr.readAsText(file); }
  };
  initWardrobeWizard();
  $('btn-decorations').onclick = () => {
    const dse = $('decorations-search');
    if (dse) dse.value = '';
    const dce = $('decorations-cat');
    if (dce) dce.value = '';
    renderDecorations();
    $('overlay-decorations').classList.remove('hidden');
    if (dse) setTimeout(() => dse.focus(), 30);
  };
  const decSearch = $('decorations-search');
  if (decSearch) decSearch.oninput = () => renderDecorations();
  const decCat = $('decorations-cat');
  if (decCat) decCat.onchange = () => renderDecorations();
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

  // Telefon: pasek w 2 liniach, mniej ważne narzędzia w arkuszu "Więcej narzędzi" (⋯).
  const mobileMore = $('mobile-more');
  const mobileMoreBody = $('mobile-more-body');
  const moreNodes = ['tool-group', 'assist-wrap', 'grid-wrap', 'layer-wrap', 'render-wrap', 'btn-daynight', 'btn-cinema', 'btn-shot-png']
    .map((id) => $(id)).filter(Boolean);
  const moreSlots = new Map();
  const isPhoneLayout = () => window.matchMedia('(max-width: 820px)').matches;
  const syncMobileMore = () => {
    if (!mobileMoreBody) return;
    const m = isPhoneLayout();
    moreNodes.forEach((el) => {
      if (m) {
        if (!moreSlots.has(el)) {
          const slot = document.createComment('mobile-more-slot');
          el.parentNode.insertBefore(slot, el);
          moreSlots.set(el, slot);
        }
        if (el.parentNode !== mobileMoreBody) mobileMoreBody.appendChild(el);
      } else {
        const slot = moreSlots.get(el);
        if (slot && slot.parentNode && el.parentNode !== slot.parentNode) slot.parentNode.insertBefore(el, slot);
      }
    });
  };
  const closeMobileMore = () => {
    if (!mobileMore) return;
    mobileMore.classList.add('hidden');
    mobileMore.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('more-open');
    if (mobileMoreBody) mobileMoreBody.querySelectorAll('.file-menu-items').forEach((m) => m.classList.add('hidden'));
  };
  const openMobileMore = () => {
    if (!mobileMore) return;
    syncMobileMore();
    mobileMore.classList.remove('hidden');
    mobileMore.setAttribute('aria-hidden', 'false');
    document.body.classList.add('more-open');
  };
  if ($('btn-more')) $('btn-more').onclick = () => { if (mobileMore && !mobileMore.classList.contains('hidden')) closeMobileMore(); else openMobileMore(); };
  if ($('mobile-more-backdrop')) $('mobile-more-backdrop').onclick = closeMobileMore;
  if ($('mobile-more-close')) $('mobile-more-close').onclick = closeMobileMore;
  if (mobileMoreBody) mobileMoreBody.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('button');
    if (!b) return;
    if (b.closest('.file-menu-items')) setTimeout(closeMobileMore, 80);
  });
  syncMobileMore();
  window.addEventListener('resize', syncMobileMore);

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
      closeFileMenu();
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
    closeFileMenu();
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
  if ($('btn-gltf')) $('btn-gltf').onclick = exportGLB;
  if ($('btn-obj')) $('btn-obj').onclick = exportOBJ;
  if ($('btn-render')) $('btn-render').onclick = renderBlender;
  if ($('render-start')) $('render-start').onclick = renderBlender;
  initRenderPost();
  if ($('render-download')) $('render-download').onclick = () => { if (lastRenderPng) downloadPngBase64(lastRenderPng, 'render.png'); };
  $('file-import').onchange = (e) => { if (e.target.files[0]) api.importProject(e.target.files[0]); e.target.value = ''; };
  // Hamburger — drill-down (root -> podmenu), Wstecz, Esc, klik poza menu.
  const fileMenuEl = $('file-menu');
  const btnFileEl = $('btn-file');
  if (btnFileEl && fileMenuEl) {
    btnFileEl.setAttribute('aria-haspopup', 'true');
    btnFileEl.setAttribute('aria-expanded', 'false');
    btnFileEl.onclick = (e) => {
      e.stopPropagation();
      if (fileMenuEl.classList.contains('hidden')) openFileMenu(); else closeFileMenu();
    };
    fileMenuEl.addEventListener('click', (e) => {
      const back = e.target.closest && e.target.closest('[data-fm-back]');
      if (back) { e.preventDefault(); fmShowView('root'); return; }
      const gb = e.target.closest && e.target.closest('.fm-group-btn');
      if (gb) { e.preventDefault(); if (gb.classList.contains('profile-hidden')) return; fmShowView(gb.dataset.fmGroup); return; }
      const item = e.target.closest && e.target.closest('.file-menu-group button, .file-menu-group .file-item');
      if (item) { closeFileMenu(); return; }
    });
    document.addEventListener('click', (e) => {
      if (fileMenuEl.classList.contains('hidden')) return;
      if (fileMenuEl.contains(e.target) || btnFileEl.contains(e.target)) return;
      closeFileMenu();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || fileMenuEl.classList.contains('hidden')) return;
      e.preventDefault();
      e.stopPropagation();
      if ((fileMenuEl.dataset.view || 'root') !== 'root') fmShowView('root'); else closeFileMenu();
    }, true);
  }
  $('btn-cmd').onclick = () => {
    const c = $('cmd-bar');
    c.classList.toggle('hidden');
    if (!c.classList.contains('hidden')) $('cmd-input').focus();
  };
  $('btn-undo').onclick = appUndo;
  $('btn-redo').onclick = store.redo;
  try { const ps = JSON.parse(localStorage.getItem('stolarz_pricing') || 'null'); if (ps) bom.setPricingSettings(ps.marginPct, ps.vatPct, ps.discountPct != null ? ps.discountPct : 0); } catch (e) {}
  try {
    const co = JSON.parse(localStorage.getItem('stolarz_offer_party') || 'null');
    if (co && $('offer-client')) $('offer-client').value = co.client || '';
    if (co && $('offer-contractor')) $('offer-contractor').value = co.contractor || '';
  } catch (e) {}
  // Zakres eksportu: wszystko albo tylko zaznaczenie (z całymi meblami — groupId)
  const bomScope = () => ($('bom-selection') && $('bom-selection').checked) ? 'selection' : null;
  const updateBomScrollHint = () => {
    const el = $('bom-content');
    const hint = $('bom-scroll-hint');
    if (!el || !hint) return;
    const canScroll = el.scrollWidth > el.clientWidth + 4;
    const atEnd = canScroll && el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
    hint.classList.toggle('show', canScroll && !atEnd);
  };
  const renderBOM = () => {
    const ps = bom.getPricingSettings();
    if ($('price-margin')) $('price-margin').value = ps.marginPct;
    if ($('price-discount')) $('price-discount').value = ps.discountPct;
    if ($('price-vat')) $('price-vat').value = ps.vatPct;
    const scope = bomScope();
    if (scope) {
      const ids = store.scopeIds(scope);
      if (!ids || !ids.size) { $('bom-content').innerHTML = '<p class="hint">' + i18n.t('bom.noSel') + '</p>'; updateBomScrollHint(); return; }
    }
    $('bom-content').innerHTML = bom.bomHTML($('bom-group').checked, scope) + bom.pricingHTML(scope);
    updateBomScrollHint();
  };
  if ($('bom-content')) $('bom-content').onscroll = updateBomScrollHint;
  window.addEventListener('resize', updateBomScrollHint);
  $('btn-bom').onclick = () => { renderBOM(); $('overlay-bom').classList.remove('hidden'); updateBomScrollHint(); };
  $('cmd-input').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const inp = $('cmd-input');
    const val = inp.value;
    inp.value = '';
    if (/^(nl|powiedz)(\s|$)/i.test(String(val).trim())) {
      const outEl = $('cmd-output');
      (async () => { const out = await runCommandAsync(val); if (outEl) outEl.textContent = out || ''; })();
      return;
    }
    const out = runCommand(val);
    $('cmd-output').textContent = out || '';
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
  $('lang-select').onchange = (e) => {
    i18n.setLang(e.target.value);
    i18n.applyI18n();
    renderDecorations();
    if ($('overlay-library') && !$('overlay-library').classList.contains('hidden')) renderLibrary();
    if ($('overlay-prices') && !$('overlay-prices').classList.contains('hidden')) { renderPriceSections(); fillPriceList(); }
    renderOpenings();
    afterStateChange();
    syncLangCards();
  };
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
  // Produkcja: raport produkcyjny i etykiety płyt (druk / PDF / CSV)
  const bomSheetMap = (scope) => {
    // mapa nr elementu -> arkusz i pozycja z rozkroju (cut.computeCutPlan)
    const sheetMap = {};
    try {
      const plan = cut.computeCutPlan(cut.DEFAULT_BOARD_W, cut.DEFAULT_BOARD_H, cut.DEFAULT_KERF, scope);
      let sn = 0;
      plan.forEach((g) => {
        g.boards.forEach((bd) => {
          sn++;
          bd.placed.forEach((p) => { sheetMap[p.nr] = { sheet: sn, mat: g.mat, t: g.t, x: Math.round(p.x), y: Math.round(p.y), rotated: !!p.rotated }; });
        });
      });
      (plan.oversize || []).forEach((p) => { sheetMap[p.nr] = { custom: true, mat: p.mat, t: p.t }; });
    } catch (e) {}
    return sheetMap;
  };
  const openLabelsWindow = () => {
    const scope = bomScope();
    const b = bom.computeBOM(scope);
    const rows = b.rows || [];
    const html = production.panelLabelsHTMLFromRows(rows, {
      project: (store.state && store.state.name) || '',
      sheetMap: bomSheetMap(scope)
    });
    const w = window.open('', '_blank');
    if (!w) { alert(i18n.t('prod.popupBlocked')); return; }
    w.document.open(); w.document.write(html); w.document.close();
  };
  if ($('btn-bom-labels')) $('btn-bom-labels').onclick = openLabelsWindow;
  const renderProduction = () => {
    const scope = bomScope();
    if (scope) {
      const ids = store.scopeIds(scope);
      if (!ids || !ids.size) { $('prod-content').innerHTML = '<p class="hint">' + i18n.t('bom.noSel') + '</p>'; return; }
    }
    $('prod-content').innerHTML = production.productionReportHTML(scope, {
      project: (store.state && store.state.name) || '',
      sheetMap: bomSheetMap(scope)
    });
  };
  const openProduction = () => {
    if ($('overlay-bom')) $('overlay-bom').classList.add('hidden');
    if ($('file-menu')) closeFileMenu();
    renderProduction();
    $('overlay-production').classList.remove('hidden');
  };
  if ($('btn-production')) $('btn-production').onclick = openProduction;
  if ($('prod-print')) $('prod-print').onclick = () => window.print();
  if ($('prod-labels')) $('prod-labels').onclick = openLabelsWindow;
  if ($('prod-csv')) $('prod-csv').onclick = () => {
    const scope = bomScope();
    store.download('raport_produkcyjny.csv', production.productionReportCSV(scope, {
      project: (store.state && store.state.name) || '',
      sheetMap: bomSheetMap(scope)
    }), 'text/csv;charset=utf-8');
  };
  const savePricing = () => { try { localStorage.setItem('stolarz_pricing', JSON.stringify(bom.getPricingSettings())); } catch (e) {} };
  const applyBomPricing = () => {
    bom.setPricingSettings($('price-margin') ? $('price-margin').value : undefined, $('price-vat') ? $('price-vat').value : undefined, $('price-discount') ? $('price-discount').value : undefined);
    savePricing();
    renderBOM();
  };
  if ($('price-margin')) $('price-margin').onchange = applyBomPricing;
  if ($('price-discount')) $('price-discount').onchange = applyBomPricing;
  if ($('price-vat')) $('price-vat').onchange = applyBomPricing;
  if ($('bom-offer')) $('bom-offer').onclick = () => {
    const party = { client: $('offer-client') ? $('offer-client').value.trim() : '', contractor: $('offer-contractor') ? $('offer-contractor').value.trim() : '' };
    try { localStorage.setItem('stolarz_offer_party', JSON.stringify(party)); } catch (e) {}
    const html = bom.offerHTML({ client: party.client, contractor: party.contractor, scope: bomScope() });
    const w = window.open('', '_blank');
    if (!w) { store.download('oferta.html', html, 'text/html;charset=utf-8'); return; }
    w.document.open(); w.document.write(html); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 350);
  };
  const openCutPage = () => {
    if ($('overlay-bom')) $('overlay-bom').classList.add('hidden');
    if ($('file-menu')) closeFileMenu();
    const panels = cut.collectPanels(bomScope());
    localStorage.setItem('stolarz_cut_data', JSON.stringify({ panels }));
    window.open('cut.html', '_blank');
  };
  $('btn-cut').onclick = openCutPage;
  if ($('btn-cut-menu')) $('btn-cut-menu').onclick = openCutPage;
  const renderShop = () => {
    const mode = $('shop-board-mode') ? $('shop-board-mode').value : 'sheets';
    $('shop-content').innerHTML = shopping.shopHTML(bomScope(), { boardMode: mode });
  };
  const openShop = () => {
    if ($('overlay-bom')) $('overlay-bom').classList.add('hidden');
    if ($('file-menu')) closeFileMenu();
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
  // Cennik warsztatu (localStorage: stolarz_prices) — robocizna, materiały, okucia, lista zakupów
  const priceFieldIds = ['edgePerM', 'cutPerSheet', 'drillPerHole', 'assemblyPerItem', 'laborRate', 'sheet18'];
  const priceEsc = (s) => store.escapeHtml(String(s == null ? '' : s));
  const priceRound = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const priceInputHtml = (pg, pk, value, attrs) => '<input type="number" class="price-input" min="0" step="0.01" data-pg="' + priceEsc(pg) + '" data-pk="' + priceEsc(pk) + '" value="' + priceRound(value) + '"' + (attrs || '') + '>';
  const priceFieldHtml = (label, pg, pk, value, attrs) => '<div class="price-item"><label>' + priceEsc(label) + '</label>' + priceInputHtml(pg, pk, value, attrs) + '</div>';
  const rerenderPrices = () => {
    if ($('overlay-bom') && !$('overlay-bom').classList.contains('hidden')) renderBOM();
    if ($('overlay-shop') && !$('overlay-shop').classList.contains('hidden')) renderShop();
    if ($('overlay-quote') && !$('overlay-quote').classList.contains('hidden')) renderQuote();
  };
  let priceRunnerSys = null;
  const bindPriceInputs = (root) => {
    if (!root) return;
    root.querySelectorAll('.price-input').forEach((el) => {
      if (el.dataset.plBound === '1') return;
      el.dataset.plBound = '1';
      el.onchange = () => savePriceInput(el);
      if (el.dataset.pg === 'materials') {
        el.oninput = () => {
          const row = el.closest('.price-mat-row');
          const sheetEl = row ? row.querySelector('.price-mat-sheet') : null;
          if (sheetEl) { const x = Number(el.value); sheetEl.textContent = isFinite(x) && x >= 0 ? priceRound(x * pricing.SHEET_AREA_M2).toFixed(2) : '—'; }
        };
      }
    });
  };
  const renderPriceMaterials = () => {
    const host = $('price-materials');
    if (!host) return;
    const filterEl = $('price-mat-filter');
    if (filterEl) filterEl.placeholder = i18n.t('prices.materials.filter');
    const q = ((filterEl && filterEl.value) || '').trim().toLowerCase();
    const mats = (store.state && store.state.materials) || [];
    const rows = mats.filter((m) => !q || (String(m.name || '') + ' ' + String(m.id || '')).toLowerCase().indexOf(q) >= 0);
    if (!rows.length) { host.innerHTML = '<div class="price-empty">' + priceEsc(i18n.t('bom.none')) + '</div>'; return; }
    let html = '';
    rows.forEach((md) => {
      const eff = pricing.boardPriceM2(md);
      const sheet = priceRound(eff * pricing.SHEET_AREA_M2);
      html += '<div class="price-mat-row" data-mat-id="' + priceEsc(md.id) + '">' +
        '<span class="price-mat-name" title="' + priceEsc(md.id) + '">' + priceEsc(md.name) + '</span>' +
        '<span class="price-mat-th">' + priceEsc(md.thickness) + ' mm</span>' +
        priceInputHtml('materials', md.id, eff) +
        '<span class="price-mat-sheet">' + sheet.toFixed(2) + '</span></div>';
    });
    host.innerHTML = html;
    bindPriceInputs(host);
  };
  const renderPriceRunnerEditor = () => {
    const host = $('price-runner-editor');
    if (!host) return;
    const meta = pricing.priceListMeta();
    const sys = meta.runners.find((r) => r.id === priceRunnerSys) || meta.runners[0];
    if (!sys) { host.innerHTML = ''; return; }
    priceRunnerSys = sys.id;
    let html = '<div class="price-runner-head">' + priceFieldHtml(i18n.t('prices.runner.base'), 'runners', sys.id, sys.base) + '</div><div class="price-grid">';
    sys.lengths.forEach((x) => { html += priceFieldHtml(x.length + ' mm', 'runnerLengths', sys.id + '|' + x.length, x.price); });
    html += '</div>';
    host.innerHTML = html;
    bindPriceInputs(host);
  };
  const renderPriceHardware = () => {
    const host = $('price-hardware');
    if (!host) return;
    const meta = pricing.priceListMeta();
    let html = '<div class="price-subhead">' + priceEsc(i18n.t('prices.sec.hardware.basic')) + '</div><div class="price-grid">';
    meta.hardware.forEach((x) => { html += priceFieldHtml(i18n.t('prices.hw.' + x.key), 'hardware', x.key, x.price); });
    html += '</div><div class="price-subhead">' + priceEsc(i18n.t('prices.sec.eccentric')) + '</div><div class="price-grid">';
    meta.eccentric.forEach((x) => { html += priceFieldHtml(x.label, 'eccentric', x.id, x.price); });
    html += '</div><div class="price-subhead">' + priceEsc(i18n.t('prices.sec.through')) + '</div><div class="price-grid">';
    meta.through.forEach((x) => { html += priceFieldHtml(x.label, 'through', x.id, x.price); });
    html += '</div><div class="price-subhead">' + priceEsc(i18n.t('prices.sec.hinges')) + '</div><div class="price-grid">';
    meta.hinges.forEach((x) => { html += priceFieldHtml(x.name, 'hinges', x.id, x.price); });
    html += '</div><div class="price-subhead">' + priceEsc(i18n.t('prices.sec.handles')) + '</div><div class="price-grid">';
    meta.handles.forEach((x) => { html += priceFieldHtml(x.name, 'handles', x.id, x.price); });
    html += '</div><div class="price-subhead">' + priceEsc(i18n.t('prices.sec.sliding')) + '</div><div class="price-grid">';
    meta.sliding.forEach((x) => { html += priceFieldHtml(x.name, 'sliding', x.id, x.price); });
    html += '</div>';
    if (!priceRunnerSys || !meta.runners.some((r) => r.id === priceRunnerSys)) priceRunnerSys = meta.runners[0] ? meta.runners[0].id : null;
    html += '<div class="price-subhead">' + priceEsc(i18n.t('prices.sec.runners')) + '</div>';
    html += '<div class="price-runner-head"><div class="price-item"><label>' + priceEsc(i18n.t('prices.runner.system')) + '</label><select id="price-runner-system">' +
      meta.runners.map((r) => '<option value="' + priceEsc(r.id) + '"' + (r.id === priceRunnerSys ? ' selected' : '') + '>' + priceEsc(r.name) + '</option>').join('') +
      '</select></div></div><div id="price-runner-editor"></div>';
    host.innerHTML = html;
    const sel = $('price-runner-system');
    if (sel) sel.onchange = () => { priceRunnerSys = sel.value; renderPriceRunnerEditor(); };
    bindPriceInputs(host);
    renderPriceRunnerEditor();
  };
  const renderPriceShop = () => {
    const host = $('price-shop');
    if (!host) return;
    const meta = pricing.priceListMeta();
    let html = '<div class="price-grid">';
    meta.shop.forEach((x) => { html += priceFieldHtml(i18n.t('prices.shop.' + x.key), 'shop', x.key, x.price); });
    html += '</div>';
    host.innerHTML = html;
    bindPriceInputs(host);
  };
  const renderPriceSections = () => {
    renderPriceMaterials();
    renderPriceHardware();
    renderPriceShop();
  };
  const fillPriceList = () => {
    const v = pricing.effectivePriceList();
    priceFieldIds.forEach((k) => {
      const el = $('pl-' + k);
      if (!el) return;
      el.value = v[k];
      el.dataset.base = String(el.value);
    });
    const eff = pricing.effectivePrices();
    document.querySelectorAll('#overlay-prices .price-input[data-pg]').forEach((el) => {
      const pg = el.dataset.pg;
      const pk = el.dataset.pk || '';
      let val = null;
      if (pg === 'materials') {
        const md = ((store.state && store.state.materials) || []).find((m) => m.id === pk);
        val = md ? pricing.boardPriceM2(md) : null;
      } else if (pg === 'runnerLengths') {
        const parts = pk.split('|');
        const r = eff.runners[parts[0]];
        val = r && r.lengths[parts[1]] != null ? r.lengths[parts[1]] : null;
      } else if (eff[pg] && eff[pg][pk] && typeof eff[pg][pk] === 'object') {
        val = eff[pg][pk].base != null ? eff[pg][pk].base : null;
      } else if (eff[pg]) {
        val = eff[pg][pk];
      }
      if (val != null && isFinite(val)) {
        el.value = priceRound(val);
        el.dataset.base = String(el.value);
      }
      if (pg === 'materials') {
        const row = el.closest('.price-mat-row');
        const sheetEl = row ? row.querySelector('.price-mat-sheet') : null;
        if (sheetEl && val != null) sheetEl.textContent = priceRound(val * pricing.SHEET_AREA_M2).toFixed(2);
      }
    });
  };
  const prunePriceOverrides = (out) => {
    ['materials', 'hardware', 'eccentric', 'through', 'hinges', 'handles', 'runners', 'runnerLengths', 'sliding', 'shop'].forEach((k) => {
      if (out[k] && typeof out[k] === 'object' && !Object.keys(out[k]).length) delete out[k];
    });
    return out;
  };
  const savePriceInput = (el, opts) => {
    const o = opts || {};
    const v = Number(el.value);
    if (!isFinite(v) || v < 0) { if (!o.silent) fillPriceList(); return; }
    if (el.dataset.base != null && el.dataset.base !== '' && Math.abs(v - Number(el.dataset.base)) < 1e-9) return;
    const out = pricing.getPriceOverrides();
    const pg = el.dataset.pg;
    if (!pg) {
      const key = String(el.id || '').indexOf('pl-') === 0 ? el.id.slice(3) : '';
      if (!key) return;
      const def = pricing.defaultPriceList()[key];
      if (Math.abs(v - def) < 1e-9) delete out[key]; else out[key] = v;
    } else if (pg === 'materials') {
      const id = el.dataset.pk;
      const md = ((store.state && store.state.materials) || []).find((m) => m.id === id);
      const def = md ? Number(md.price) || 0 : 0;
      out.materials = out.materials || {};
      if (Math.abs(v - def) < 0.005) delete out.materials[id]; else out.materials[id] = v;
    } else if (pg === 'runnerLengths') {
      const key = el.dataset.pk || '';
      const parts = key.split('|');
      const suggested = pricing.runnerSuggestedPrice(parts[0], parts[1]);
      out.runnerLengths = out.runnerLengths || {};
      if (Math.abs(v - suggested) < 0.005) delete out.runnerLengths[key]; else out.runnerLengths[key] = v;
    } else {
      const key = el.dataset.pk;
      const def = pricing.defaultPriceFor(pg, key);
      if (pg === 'hinges' && key === 'blum-clip') delete out.hinge;
      if (pg === 'handles' && key === 'bar-128-black') delete out.handle;
      if (pg === 'runners' && key === 'lm-rolkowa') delete out.runner;
      if (pg === 'shop' && key === 'edgeTapePerM') delete out.edgeTapePerM;
      out[pg] = out[pg] || {};
      if (Math.abs(v - def) < 0.005) delete out[pg][key]; else out[pg][key] = v;
    }
    pricing.savePriceOverrides(prunePriceOverrides(out));
    if (o.silent) return;
    fillPriceList();
    rerenderPrices();
  };
  const openPriceList = () => {
    renderPriceSections();
    fillPriceList();
    $('overlay-prices').classList.remove('hidden');
  };
  priceFieldIds.forEach((k) => { const el = $('pl-' + k); if (el) el.onchange = () => savePriceInput(el); });
  if ($('price-mat-filter')) $('price-mat-filter').oninput = () => renderPriceMaterials();
  if ($('pl-save')) $('pl-save').onclick = () => {
    document.querySelectorAll('#overlay-prices .price-input').forEach((el) => savePriceInput(el, { silent: true }));
    priceFieldIds.forEach((k) => { const el = $('pl-' + k); if (el) savePriceInput(el, { silent: true }); });
    fillPriceList();
    rerenderPrices();
  };
  if ($('pl-reset')) $('pl-reset').onclick = () => { pricing.resetPriceOverrides(); fillPriceList(); rerenderPrices(); };
  if ($('btn-price-list')) $('btn-price-list').onclick = openPriceList;
  if ($('btn-price-list-menu')) $('btn-price-list-menu').onclick = openPriceList;
  // Wycena projektu (materiały + okucia + robocizna, marża / rabat / VAT)
  let quoteBarObserver = null;
  const bindVariantEvents = () => {
    const box = $('quote-variants');
    if (!box) return;
    box.querySelectorAll('.variant-select').forEach((sel) => {
      sel.onchange = () => {
        const a = box.querySelector('.variant-a-select');
        const b = box.querySelector('.variant-b-select');
        renderVariants(a ? a.value : null, b ? b.value : null);
      };
    });
    box.querySelectorAll('.variant-del').forEach((btn) => {
      btn.onclick = async () => {
        try { await ensureQuoteVariants(); } catch (err) {
          if ($('quote-variant-status')) $('quote-variant-status').textContent = i18n.t('variants.loadError');
          return;
        }
        quoteVariants.removeVariant(btn.dataset.id);
        renderVariants();
        if ($('quote-variant-status')) $('quote-variant-status').textContent = '';
      };
    });
  };
  const renderVariants = async (aId, bId) => {
    const box = $('quote-variants');
    if (!box) return;
    try { await ensureQuoteVariants(); } catch (err) {
      box.innerHTML = '';
      const p = document.createElement('p');
      p.className = 'hint';
      p.textContent = i18n.t('variants.loadError');
      box.appendChild(p);
      return;
    }
    box.innerHTML = quoteVariants.variantsHTML(aId, bId);
    bindVariantEvents();
  };
  const renderQuote = () => {
    const ps = bom.getPricingSettings();
    if ($('quote-margin')) $('quote-margin').value = ps.marginPct;
    if ($('quote-discount')) $('quote-discount').value = ps.discountPct;
    if ($('quote-vat')) $('quote-vat').value = ps.vatPct;
    if (quoteBarObserver) { quoteBarObserver.disconnect(); quoteBarObserver = null; }
    const scope = bomScope();
    if (scope) {
      const ids = store.scopeIds(scope);
      if (!ids || !ids.size) { $('quote-content').innerHTML = '<p class="hint">' + i18n.t('bom.noSel') + '</p>'; return; }
    }
    $('quote-content').innerHTML = quote.quoteHTML(scope);
    // Pasek z sumą brutto chowamy, gdy duża karta sumy jest już widoczna (bez zdublowanej sumy).
    const totalEl = $('quote-content').querySelector('.quote-total');
    const barEl = $('quote-content').querySelector('.quote-bar');
    const scroller = document.querySelector('#overlay-quote .dialog-body');
    if (totalEl && barEl && scroller && typeof IntersectionObserver !== 'undefined') {
      quoteBarObserver = new IntersectionObserver((entries2) => {
        entries2.forEach((en) => barEl.classList.toggle('quote-bar-hidden', en.isIntersecting));
      }, { root: scroller });
      quoteBarObserver.observe(totalEl);
    }
  };
  const openQuote = () => {
    if ($('overlay-bom')) $('overlay-bom').classList.add('hidden');
    if ($('file-menu')) closeFileMenu();
    if ($('quote-variants')) $('quote-variants').classList.add('hidden');
    if ($('quote-variant-status')) $('quote-variant-status').textContent = '';
    renderQuote();
    $('overlay-quote').classList.remove('hidden');
  };
  const applyQuotePricing = () => {
    bom.setPricingSettings($('quote-margin') ? $('quote-margin').value : undefined, $('quote-vat') ? $('quote-vat').value : undefined, $('quote-discount') ? $('quote-discount').value : undefined);
    savePricing();
    renderQuote();
  };
  ['quote-margin', 'quote-discount', 'quote-vat'].forEach((id) => { if ($(id)) $(id).onchange = applyQuotePricing; });
  if ($('quote-csv')) $('quote-csv').onclick = () => store.download('wycena.csv', quote.quoteCSV(bomScope()), 'text/csv;charset=utf-8');
  if ($('quote-print')) $('quote-print').onclick = () => window.print();
  if ($('quote-save-variant')) $('quote-save-variant').onclick = async () => {
    try { await ensureQuoteVariants(); } catch (err) {
      if ($('quote-variant-status')) $('quote-variant-status').textContent = i18n.t('variants.loadError');
      return;
    }
    const scope = bomScope();
    if (scope) {
      const ids = store.scopeIds(scope);
      if (!ids || !ids.size) { if ($('quote-variant-status')) $('quote-variant-status').textContent = i18n.t('bom.noSel'); return; }
    }
    const v = quoteVariants.saveVariant(null, scope);
    const saved = quoteVariants.listVariants().some((x) => x.id === v.id);
    if ($('quote-variant-status')) $('quote-variant-status').textContent = saved ? (i18n.t('variants.saved') + ' ' + v.name) : i18n.t('variants.savedErr');
    if ($('quote-variants')) { $('quote-variants').classList.remove('hidden'); renderVariants(); }
  };
  if ($('quote-compare')) $('quote-compare').onclick = () => {
    if ($('quote-variants')) {
      $('quote-variants').classList.remove('hidden');
      renderVariants();
      if ($('quote-variants').scrollIntoView) $('quote-variants').scrollIntoView({ block: 'nearest' });
    }
  };
  if ($('btn-quote')) $('btn-quote').onclick = openQuote;
  if ($('btn-quote-menu')) $('btn-quote-menu').onclick = openQuote;
  const openAssemblyPage = () => {
    if ($('overlay-bom')) $('overlay-bom').classList.add('hidden');
    if ($('file-menu')) closeFileMenu();
    const b = bom.computeBOM(bomScope());
    localStorage.setItem('stolarz_assembly_data', JSON.stringify({ name: store.state.name || '', rows: b.rows, hardware: b.hardware, materials: b.materials || [] }));
    window.open('assembly.html', '_blank');
  };
  if ($('btn-assembly')) $('btn-assembly').onclick = openAssemblyPage;
  if ($('btn-assembly-menu')) $('btn-assembly-menu').onclick = openAssemblyPage;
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
  const syncAutoQualityUI = () => {
    const on = scene.getAutoQuality ? scene.getAutoQuality() : true;
    const lb = $('auto-quality-label');
    if (lb) lb.textContent = i18n.t(on ? 'render.autoOn' : 'render.autoOff');
    const b = $('btn-auto-quality');
    if (b) b.classList.toggle('active', on);
  };
  if ($('btn-auto-quality')) $('btn-auto-quality').onclick = () => {
    scene.setAutoQuality(!scene.getAutoQuality());
    syncAutoQualityUI();
  };
  syncAutoQualityUI();
  // Jakość obrazu (prezentacja/kinowy): Auto (adaptacyjna) / Wysoka / Niska (localStorage stolarz_quality)
  const syncQualityUI = () => {
    const cur = scene.getQualityProfile ? scene.getQualityProfile() : 'auto';
    document.querySelectorAll('#render-menu button[data-quality]').forEach((b) => {
      b.classList.toggle('active', b.dataset.quality === cur);
    });
  };
  document.querySelectorAll('#render-menu button[data-quality]').forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      scene.setQualityProfile(b.dataset.quality);
      syncQualityUI();
      const rm = $('render-menu');
      if (rm) rm.classList.add('hidden');
    };
  });
  syncQualityUI();
  window.addEventListener('stolarz-quality', syncQualityUI);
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
  // Duże przyciski ↺ / ↻: tapnięcie = obrót o 15°, przytrzymanie = dalszy płynny obrót.
  const bindViewRotateButton = (btn, dir) => {
    if (!btn) return;
    let holdTimer = null, raf = null, lastT = 0, active = false;
    const stop = () => {
      if (!active) return;
      active = false;
      clearTimeout(holdTimer); holdTimer = null;
      if (raf != null) { cancelAnimationFrame(raf); raf = null; }
      btn.classList.remove('rotating');
    };
    const tick = (t) => {
      if (!active) return;
      const dt = Math.min(64, Math.max(0, t - lastT));
      lastT = t;
      if (dt > 0) scene.rotateView(dir * 90 * (dt / 1000));
      raf = requestAnimationFrame(tick);
    };
    btn.addEventListener('pointerdown', (e) => {
      if (e.button != null && e.button !== 0) return;
      e.preventDefault();
      stop();
      active = true;
      btn.classList.add('rotating');
      scene.rotateView(dir * 15);
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
      holdTimer = setTimeout(() => {
        if (!active) return;
        lastT = performance.now();
        raf = requestAnimationFrame(tick);
      }, 380);
    });
    btn.addEventListener('pointerup', stop);
    btn.addEventListener('pointercancel', stop);
    btn.addEventListener('lostpointercapture', stop);
    window.addEventListener('blur', stop);
    btn.addEventListener('click', (e) => {
      // Aktywacja z klawiatury (Enter/Spacja) nie wysyła pointerdown.
      if (e.detail === 0) scene.rotateView(dir * 15);
    });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  bindViewRotateButton($('view-rot-left'), -1);
  bindViewRotateButton($('view-rot-right'), 1);
  const viewBtnEl = $('view-btn');
  if (viewBtnEl) viewBtnEl.onclick = (e) => {
    e.stopPropagation();
    const vm = $('view-select-menu');
    if (vm) vm.classList.toggle('hidden');
  };
  const viewMenuEl = $('view-select-menu');
  if (viewMenuEl) {
    viewMenuEl.addEventListener('click', (e) => {
      // Przełącznik X-ray: tylko zamyka menu, nie zmienia widoku.
      if (e.target.closest('#btn-xray')) { viewMenuEl.classList.add('hidden'); return; }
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
  const drawPlanFull = planUI.drawPlanFull;
  const planSetToolUI = planUI.planSetToolUI;
  const applyWorkMode = (mode) => {
    const prof = profiles.currentProfile();
    if (prof.modes && prof.modes.indexOf(mode) < 0) mode = prof.startMode || prof.modes[0] || 'construction';
    store.setWorkMode(mode);
    if (mode === 'presentation') { store.setSelectedId(null); store.setMultiSelect([]); scene.setSelected(null); }
    // w trybie prezentacji i ustawiania mebli tylko narzędzie Przesuń (budowa płyt tylko w trybie konstrukcji)
    if (mode !== 'construction') setToolUI('move');
    const sections = ['sec-elements', 'sec-hardware', 'sec-materials', 'sec-templates', 'sec-decorations', 'sec-room', 'sec-sun', 'sec-shots', 'sec-controls'];
    const visible = (prof.sections && prof.sections[mode]) || MODE_SECTIONS[mode] || MODE_SECTIONS.construction;
    sections.forEach((id) => { const el = $(id); if (el) el.style.display = visible.indexOf(id) >= 0 ? '' : 'none'; });
    ['tool-group', 'tool-move', 'tool-resize', 'tool-pencil', 'tool-measure', 'collision-label', 'snap-label', 'dims-label', 'axis-lock', 'grid-wrap', 'layer-wrap', 'render-wrap', 'btn-xray', 'btn-edges', 'btn-bw', 'view-btn', 'assist-wrap', 'btn-daynight', 'btn-cinema', 'btn-shot-png', 'undo-group', 'btn-cmd'].forEach((id) => { const el = $(id); if (el) el.style.display = ''; });
    (MODE_TOOLBAR_HIDE[mode] || []).forEach((id) => { const el = $(id); if (el) el.style.display = 'none'; });
    const pToolHide = (prof.toolbarHide || []).concat((prof.modeToolbarHide && prof.modeToolbarHide[mode]) || []);
    pToolHide.forEach((id) => { const el = $(id); if (el) el.style.display = 'none'; });
    ((prof.modeToolbarShow && prof.modeToolbarShow[mode]) || []).forEach((id) => { if (pToolHide.indexOf(id) < 0) { const el = $(id); if (el) el.style.display = ''; } });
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
    if (cmdBar) cmdBar.style.display = (mode === 'presentation' || prof.commandLine === false) ? 'none' : '';
    const vmenu = $('view-select-menu');
    if (vmenu && mode === 'presentation') vmenu.classList.add('hidden');
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
    // wyjdź z trybu kinowego przy zmianie trybu; wyczyść podświetlenie hover
    if (mode !== 'presentation' && document.body.classList.contains('cinema')) { document.body.classList.remove('cinema'); window.dispatchEvent(new Event('resize')); }
    if (scene.setHoverElement) scene.setHoverElement(null);
    // odśwież oświetlenie: w prezentacji nocą włączają się lampy + minimalny ambient
    scene.updateSun();
    if (scene.onWorkModeChange) scene.onWorkModeChange();
    // wymiary mebli zależą od trybu (tylko Ustawianie)
    scene.updateDimensions();
    syncModeSelect();
  };
  function syncModeSelect() {
    const sel = $('mode-select-mobile');
    if (!sel) return;
    const prof = profiles.currentProfile();
    sel.innerHTML = '';
    document.querySelectorAll('.mode-btn').forEach((b) => {
      if ((prof.modes || []).indexOf(b.dataset.mode) < 0) return;
      const o = document.createElement('option');
      o.value = b.dataset.mode;
      const key = b.getAttribute('data-i18n') || ('mode.' + b.dataset.mode);
      o.setAttribute('data-i18n', key);
      o.textContent = i18n.t(key);
      sel.appendChild(o);
    });
    sel.value = store.workMode || 'construction';
  }
  const requestWorkMode = (mode) => { const p = profiles.currentProfile(); if ((p.modes || []).indexOf(mode) < 0) return; applyWorkMode(mode); };
  document.querySelectorAll('.mode-btn').forEach((b) => { b.onclick = () => requestWorkMode(b.dataset.mode); });
  if ($('mode-select-mobile')) $('mode-select-mobile').onchange = (e) => { requestWorkMode(e.target.value); syncModeSelect(); };
  applyWorkMode(store.workMode || 'construction');
  const PROFILE_MENU_IDS = ['btn-new', 'btn-open', 'btn-save', 'btn-restore-draft', 'btn-draft-history', 'btn-download', 'btn-fbx', 'file-import-label', 'btn-cmd', 'btn-bom', 'btn-quote-menu', 'btn-cut-menu', 'btn-assembly-menu', 'btn-shop', 'btn-drc', 'btn-price-list-menu', 'btn-photo-quote', 'btn-ai-designer', 'btn-room-presets', 'btn-lang-menu', 'btn-profile-menu', 'btn-learn-menu', 'btn-vr', 'btn-help'];
  // Grupy root widoczne tylko gdy maja choc jedna widoczna pozycje (profil / logowanie / PWA / szkic).
  let fmObserver = null;
  const syncRootGroups = () => {
    const menu = $('file-menu');
    if (!menu) return;
    if (fmObserver) fmObserver.disconnect();
    menu.querySelectorAll('.fm-view-sub').forEach((view) => {
      const items = view.querySelectorAll('.file-menu-group button, .file-menu-group .file-item');
      const any = Array.prototype.some.call(items, (it) => !it.classList.contains('profile-hidden') && !it.classList.contains('hidden'));
      const gb = menu.querySelector('.fm-group-btn[data-fm-group="' + view.getAttribute('data-fm-view') + '"]');
      if (gb) gb.classList.toggle('profile-hidden', !any);
      view.classList.toggle('profile-hidden', !any);
    });
    menu.querySelectorAll('.fm-view-root .file-sep').forEach((sep) => {
      const next = sep.nextElementSibling;
      sep.classList.toggle('profile-hidden', !next || next.classList.contains('profile-hidden'));
    });
    if (fmObserver) fmObserver.observe(menu, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  };
  const syncProfileMenu = (cfg) => {
    PROFILE_MENU_IDS.forEach((id) => { const el = $(id); if (el) el.classList.toggle('profile-hidden', (cfg.menuHidden || []).indexOf(id) >= 0); });
    document.querySelectorAll('#file-menu .file-menu-group').forEach((g) => {
      const items = g.querySelectorAll('button, .file-item');
      const any = Array.prototype.some.call(items, (it) => !it.classList.contains('profile-hidden') && !it.classList.contains('hidden'));
      g.classList.toggle('profile-hidden', !any);
    });
    syncRootGroups();
  };
  if ($('file-menu') && typeof MutationObserver !== 'undefined') {
    fmObserver = new MutationObserver(() => { syncRootGroups(); });
    fmObserver.observe($('file-menu'), { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  }
  const applyProfile = (id, opts) => {
    opts = opts || {};
    const cfg = profiles.getProfile(id);
    profiles.saveProfile(cfg.id);
    document.body.dataset.profile = cfg.id;
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('profile-hidden', (cfg.modes || []).indexOf(b.dataset.mode) < 0));
    syncProfileMenu(cfg);
    ['btn-group', 'btn-connect'].forEach((elId) => {
      const el = $(elId);
      if (el) el.classList.toggle('profile-hidden', (cfg.hideEls || []).indexOf(elId) >= 0);
    });
    document.querySelectorAll('.profile-card').forEach((b) => {
      const on = b.dataset.profile === cfg.id;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const kc = $('btn-start-kuchnia'); if (kc) kc.classList.toggle('hidden', cfg.kitchenCard === false);
    const wc = $('btn-start-szafa'); if (wc) wc.classList.toggle('hidden', cfg.wardrobeCard === false);
    // Kreatory w oknie Szablonów - te same reguły co kafelki startowe (kuchnia/szafa).
    const creators = $('tpl-creators');
    if (creators) creators.classList.toggle('profile-hidden', cfg.kitchenCard === false && cfg.wardrobeCard === false);
    [['btn-kitchen', cfg.kitchenCard], ['btn-kitchen-resume', cfg.kitchenCard], ['btn-wardrobe-2d', cfg.wardrobeCard], ['btn-wardrobe-wizard', cfg.wardrobeCard], ['btn-cabinet', cfg.kitchenCard !== false || cfg.wardrobeCard !== false]].forEach((pair) => {
      const el = $(pair[0]);
      if (el) el.classList.toggle('profile-hidden', pair[1] === false);
    });
    if (opts.setMode) applyWorkMode(cfg.startMode); else applyWorkMode(store.workMode || cfg.startMode);
    if (store.hooks.refreshProps) { try { store.hooks.refreshProps(); } catch (e) {} }
    if ($('overlay-templates') && !$('overlay-templates').classList.contains('hidden')) renderTemplates();
  };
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
  // Zachowaj dodatkowe pola pasa (bottom / walls / spans - np. kafelki nad blatem tylko na ścianie ciągu).
  const applyBand = () => {
    const wb = store.wallBand || {};
    store.setWallBand(Object.assign({}, wb, {
      enabled: $('band-enabled').checked,
      height: Number($('band-height').value) || 0,
      color: $('band-color').value,
      style: $('tile-style') ? $('tile-style').value : wb.style,
      format: $('tile-format') ? $('tile-format').value : wb.format,
      orient: $('tile-orient') ? $('tile-orient').value : wb.orient,
      grout: $('tile-grout') ? $('tile-grout').value : wb.grout
    }));
    scene.updateRoom();
  };
  $('band-enabled').onchange = applyBand;
  $('band-height').oninput = applyBand;
  $('band-color').oninput = applyBand;
  // Kafelki z katalogu (S133): wzór/kolor ustawia też kolor bazowy; format, ułożenie i fuga odświeżają ściany.
  if ($('tile-style')) $('tile-style').onchange = () => {
    const wb = store.wallBand || {};
    const st = tileStyleById($('tile-style').value);
    store.setWallBand(Object.assign({}, wb, { style: st.id, color: st.color }));
    if ($('band-color')) $('band-color').value = st.color;
    scene.updateRoom();
  };
  if ($('tile-format')) $('tile-format').onchange = applyBand;
  if ($('tile-orient')) $('tile-orient').onchange = applyBand;
  if ($('tile-grout')) $('tile-grout').onchange = applyBand;
  const applyBaseboard = () => { store.setBaseboard({ enabled: $('baseboard-enabled').checked, height: Number($('baseboard-height').value) || 0, color: $('baseboard-color').value }); scene.updateRoom(); };
  $('baseboard-enabled').onchange = applyBaseboard;
  $('baseboard-height').oninput = applyBaseboard;
  $('baseboard-color').oninput = applyBaseboard;
  const applyCeilingLight = (opts) => {
    const bEl = $('ceiling-light-brightness');
    const cl = {
      enabled: !!$('ceiling-light-enabled').checked,
      variant: $('ceiling-light-variant').value === 'line' ? 'line' : 'perimeter',
      color: $('ceiling-light-color').value === 'white' ? 'white' : 'warm',
      brightness: Math.max(0, Math.min(100, Number(bEl && bEl.value) || 0))
    };
    store.setCeilingLight(cl);
    const lv = $('ceiling-light-brightness-val');
    if (lv) lv.textContent = Math.round(cl.brightness) + '%';
    if (opts && opts.glow && scene.applyCeilingLight) scene.applyCeilingLight();
    else scene.updateRoom();
    saveDraftSoon();
  };
  $('ceiling-light-enabled').onchange = () => applyCeilingLight();
  $('ceiling-light-variant').onchange = () => applyCeilingLight();
  $('ceiling-light-color').onchange = () => applyCeilingLight();
  $('ceiling-light-brightness').oninput = () => applyCeilingLight({ glow: true });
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
  const applyLampBrightness = () => {
    const maxPct = store.LAMP_BRIGHTNESS_MAX * 100;
    const raw = Number($('lamp-brightness').value);
    // 0 to poprawna wartosc (swiatla wylaczone) — nie podmieniamy jej na 100 jak przy pustym polu
    const pct = Math.max(0, Math.min(maxPct, isFinite(raw) ? raw : 100));
    const factor = pct / 100;
    store.setLampBrightness(factor);
    scene.setLampBrightness(factor);
    const lv = $('lamp-brightness-val');
    if (lv) lv.textContent = pct > 0 ? pct + '%' : '0% (' + i18n.t('lamp.off') + ')';
    saveDraftSoon();
  };
  $('lamp-brightness').oninput = applyLampBrightness;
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
  $('btn-room-door').onclick = () => { store.pushUndo(i18n.t('opening.undoAdd')); store.addOpening('door', 'front', nextPos()); scene.updateRoom(); renderOpenings(); saveDraftSoon(); };
  $('btn-room-window').onclick = () => { const wt = $('room-window-type') ? ($('room-window-type').value || windowTypes.DEFAULT_WINDOW_TYPE) : windowTypes.DEFAULT_WINDOW_TYPE; store.pushUndo(i18n.t('opening.undoAdd')); store.addOpening('window', 'back', nextPos(), 0, { winType: wt }); scene.updateRoom(); renderOpenings(); saveDraftSoon(); };
  $('btn-room-roof').onclick = () => { store.pushUndo(i18n.t('opening.undoAdd')); store.addOpening('roof', 'roof', nextPos()); scene.updateRoom(); renderOpenings(); saveDraftSoon(); };
  $('btn-room-clear').onclick = () => { store.pushUndo(i18n.t('opening.undoDelete')); store.clearOpenings(); scene.updateRoom(); renderOpenings(); saveDraftSoon(); };
  // Tryb Rzut 2D: obsługa UI (pasek, tło rysunku, eksporty, cofanie) w wydzielonym module plan-ui.js.
  planUI.initPlanUI({
    applyWorkMode,
    onRoomDirty: () => { scene.updateRoom(); renderOpenings(); saveDraftSoon(); },
    onRoomUpdate: () => { scene.updateRoom(); },
    saveDraftSoon
  });
  store.hooks.afterProjectLoad = () => {
    $('room-w').value = (store.room && store.room.width) || '';
    $('room-h').value = (store.room && store.room.height) || '';
    $('room-d').value = (store.room && store.room.depth) || '';
    if ($('room-show')) $('room-show').checked = !!store.showRoom;
    if ($('wall-color')) $('wall-color').value = store.wallColor || '#e9e3d6';
    if ($('floor-color')) $('floor-color').value = store.floorColor || '#b07a45';
    if ($('floor-type')) $('floor-type').value = store.floorType || 'planks';
    syncBandControls();
    const bb = store.baseboard || {};
    if ($('baseboard-enabled')) $('baseboard-enabled').checked = !!bb.enabled;
    if ($('baseboard-height')) $('baseboard-height').value = bb.height || 80;
    if ($('baseboard-color')) $('baseboard-color').value = bb.color || '#e8e2d6';
    syncCeilingLightUI();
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
    planUI.refreshPlanAfterLoad();
  };
  store.hooks.afterOpeningChange = () => {
    scene.updateRoom();
    renderOpenings();
    if (store.workMode === 'plan') { try { planUI.refreshPlanAfterLoad(); } catch (e) {} }
    saveDraftSoon();
  };
  function populateWindowTypeOptions(sel, current) {
    if (!sel) return;
    sel.innerHTML = windowTypes.WINDOW_TYPES.map((wt) => '<option value="' + wt.id + '"' + (wt.id === current ? ' selected' : '') + '>' + i18n.t(wt.labelKey) + '</option>').join('');
  }
  let openingsMsg = '';
  const openingErrText = (res) => {
    const code = (res && res.errors && res.errors[0]) || 'num';
    return i18n.t(planOpenings.OPENING_ERROR_KEYS[code] || 'opening.err.num');
  };
  const openingChanged = () => {
    if (store.hooks && typeof store.hooks.afterOpeningChange === 'function') store.hooks.afterOpeningChange();
    else { scene.updateRoom(); renderOpenings(); if (store.workMode === 'plan') drawPlanFull(); saveDraftSoon(); }
  };
  const applyOpeningSize = (o, patch) => {
    const res = planOpenings.validateOpeningSize(o, patch, store.room, store.openings);
    if (!res.ok) { openingsMsg = openingErrText(res); renderOpenings(); return false; }
    const curCenter = planOpenings.openingCenterMm(o, store.room);
    const nextPatch = {};
    if (o.type === 'window') { nextPatch.w = res.values.w; nextPatch.h = res.values.h; nextPatch.sill = res.values.sill; }
    else nextPatch.w = res.values.w;
    if (res.center != null && Math.abs(res.center - curCenter) > 0.01) nextPatch.pos = planOpenings.posFromCenter(res.center, o.wall, store.room);
    store.pushUndo(i18n.t('opening.undoSize'));
    store.updateOpening(o.id, nextPatch);
    openingsMsg = '';
    openingChanged();
    return true;
  };
  const applyOpeningCenter = (o, raw, opts) => {
    if (raw === '' || raw == null || (typeof raw === 'number' && !isFinite(raw))) { openingsMsg = i18n.t('opening.err.num'); renderOpenings(); return false; }
    const res = planOpenings.resolveOpeningCenter(o, raw, store.room, store.openings, opts || {});
    if (!res.ok) {
      const k = res.reason === 'overlap' || res.reason === 'width' ? 'opening.err.wOverlap' : 'opening.err.num';
      openingsMsg = i18n.t(k); renderOpenings(); return false;
    }
    const cur = planOpenings.openingCenterMm(o, store.room);
    if (Math.abs(res.center - cur) > 0.01) {
      store.pushUndo(i18n.t('opening.undoMove'));
      store.updateOpening(o.id, { pos: res.pos });
      openingsMsg = res.clamped ? tf('opening.posClamped', { mm: Math.round(res.center) }) : '';
      openingChanged();
    } else {
      openingsMsg = res.clamped ? tf('opening.posClamped', { mm: Math.round(res.center) }) : '';
      renderOpenings();
    }
    return true;
  };
  function renderOpenings() {
    const wrap = $('room-openings');
    if (!wrap) return;
    const list = store.openings || [];
    const addSel = $('room-window-type');
    if (addSel) populateWindowTypeOptions(addSel, addSel.value || windowTypes.DEFAULT_WINDOW_TYPE);
    if (!list.length) { openingsMsg = ''; wrap.innerHTML = ''; if (store.workMode === 'plan') drawPlanFull(); return; }
    const walls = ['front', 'back', 'left', 'right'];
    const wallLabel = (w) => i18n.t('room.wall.' + w);
    const numCtrl = (cls, val, title, min) => '<span class="opening-num"><input type="number" class="' + cls + '" step="10"' + (min != null ? ' min="' + min + '"' : '') + ' value="' + Math.round(val) + '" title="' + title + '"> mm</span>';
    wrap.innerHTML = '<div class="hint" style="margin-top:6px;font-weight:600">' + i18n.t('room.openings') + '</div>' +
      (openingsMsg ? '<div class="opening-msg">' + store.escapeHtml(openingsMsg) + '</div>' : '') +
      list.map((o, i) => {
        const isRoof = o.type === 'roof';
        const isWin = o.type === 'window';
        const wallSel = walls.map((w) => '<option value="' + w + '"' + (o.wall === w ? ' selected' : '') + '>' + wallLabel(w) + '</option>').join('');
        const label = o.type === 'door' ? i18n.t('room.door') : (o.type === 'garage' ? i18n.t('room.garage') : (isRoof ? i18n.t('room.roofWindow') : i18n.t('room.window')));
        const curWt = isWin ? windowTypes.windowTypeById(o.winType).id : '';
        const winTypeCtrl = isWin
          ? '<select class="opening-wintype" title="' + i18n.t('room.windowType') + '">' + windowTypes.WINDOW_TYPES.map((wt) => '<option value="' + wt.id + '"' + (wt.id === curWt ? ' selected' : '') + '>' + i18n.t(wt.labelKey) + '</option>').join('') + '</select>'
          : '';
        const wallCtrl = isRoof ? '<span class="opening-wall-label">' + i18n.t('room.roof') + '</span>' : '<select class="opening-wall">' + wallSel + '</select>';
        const L = isRoof ? 0 : planOpenings.wallLen(o.wall, store.room);
        const width = planOpenings.openingWidth(o);
        const center = isRoof ? 0 : planOpenings.openingCenterMm(o, store.room);
        const dims = isWin ? windowTypes.windowDims(o) : null;
        const sliderMin = L > 0 ? Math.max(0, width / (2 * L)) : 0.02;
        const sliderMax = L > 0 ? Math.min(1, 1 - width / (2 * L)) : 0.98;
        const sliderVal = Math.max(sliderMin, Math.min(sliderMax, Number(o.pos) || 0.5));
        return '<div class="opening-row" data-oi="' + i + '" data-oid="' + store.escapeHtml(o.id || '') + '">' +
          '<span class="opening-label">' + label + '</span>' +
          winTypeCtrl +
          wallCtrl +
          (isRoof ? '' :
            '<input type="range" class="opening-pos" min="' + sliderMin.toFixed(4) + '" max="' + sliderMax.toFixed(4) + '" step="0.005" value="' + sliderVal.toFixed(4) + '" title="' + i18n.t('room.position') + '">' +
            numCtrl('opening-posmm', center, i18n.t('opening.posCenter')) +
            numCtrl('opening-w', width, i18n.t('opening.width'), 200) +
            (isWin ? numCtrl('opening-h', dims.h, i18n.t('opening.height'), 200) + numCtrl('opening-sill', dims.sill, i18n.t('opening.sill'), 0) : '')) +
          '<button class="opening-del" title="' + i18n.t('p.delete') + '">✕</button></div>';
      }).join('');
    wrap.querySelectorAll('.opening-row').forEach((row) => {
      const i = Number(row.dataset.oi);
      const getO = () => store.getOpening(row.dataset.oid) || store.openings[i] || null;
      const wtSelEl = row.querySelector('.opening-wintype');
      if (wtSelEl) wtSelEl.onchange = (e) => {
        const o = getO();
        if (!o) return;
        const wt = windowTypes.windowTypeById(e.target.value);
        const res = planOpenings.validateOpeningSize(o, { winType: wt.id, w: wt.w, h: wt.h, sill: wt.sill }, store.room, store.openings);
        if (!res.ok) { openingsMsg = openingErrText(res); renderOpenings(); return; }
        const curCenter = planOpenings.openingCenterMm(o, store.room);
        const patch = { winType: wt.id, w: undefined, h: undefined, sill: undefined };
        if (res.center != null && Math.abs(res.center - curCenter) > 0.01) patch.pos = planOpenings.posFromCenter(res.center, o.wall, store.room);
        store.pushUndo(i18n.t('opening.undoType'));
        store.updateOpening(o.id, patch);
        openingsMsg = '';
        openingChanged();
      };
      const wallSelEl = row.querySelector('.opening-wall');
      if (wallSelEl) wallSelEl.onchange = (e) => {
        const o = getO();
        if (!o) return;
        const newWall = e.target.value;
        const L = planOpenings.wallLen(newWall, store.room);
        const width = planOpenings.openingWidth(o);
        const center = (Number(o.pos) || 0.5) * L;
        const probe = Object.assign({}, o, { wall: newWall });
        const res = planOpenings.resolveOpeningCenter(probe, center, store.room, store.openings, { snap: false, width });
        if (!res.ok) { openingsMsg = i18n.t('opening.err.wOverlap'); renderOpenings(); return; }
        store.pushUndo(i18n.t('opening.undoMove'));
        store.updateOpening(o.id, { wall: newWall, pos: res.pos });
        openingsMsg = res.clamped ? tf('opening.posClamped', { mm: Math.round(res.center) }) : '';
        openingChanged();
      };
      const posRange = row.querySelector('.opening-pos');
      if (posRange) {
        posRange.oninput = (e) => {
          const o = getO();
          if (!o) return;
          const rawPos = Number(e.target.value);
          const L = planOpenings.wallLen(o.wall, store.room);
          const res = planOpenings.resolveOpeningCenter(o, rawPos * L, store.room, store.openings, { snap: false });
          if (!res.ok) return;
          store.updateOpening(o.id, { pos: res.pos });
          if (Math.abs(res.pos - rawPos) > 0.002) e.target.value = res.pos.toFixed(4);
          const pm = row.querySelector('.opening-posmm');
          if (pm) pm.value = String(Math.round(res.center));
          openingsMsg = '';
          scene.updateRoom();
          if (store.workMode === 'plan') drawPlanFull();
        };
        posRange.onchange = () => { saveDraftSoon(); };
      }
      const posmmEl = row.querySelector('.opening-posmm');
      if (posmmEl) {
        posmmEl.onchange = (e) => { const o = getO(); if (o) applyOpeningCenter(o, e.target.value, { snap: false }); };
        posmmEl.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); posmmEl.blur(); } };
      }
      const onSizeChange = () => {
        const o = getO();
        if (!o) return;
        const getNum = (cls) => { const el = row.querySelector(cls); return el && el.value !== '' ? Number(el.value) : NaN; };
        const patch = { w: getNum('.opening-w') };
        if (o.type === 'window') { patch.h = getNum('.opening-h'); patch.sill = getNum('.opening-sill'); }
        applyOpeningSize(o, patch);
      };
      ['.opening-w', '.opening-h', '.opening-sill'].forEach((cls) => {
        const el = row.querySelector(cls);
        if (!el) return;
        el.onchange = onSizeChange;
        el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } };
      });
      row.querySelector('.opening-del').onclick = () => {
        const o = getO();
        if (!o) return;
        store.pushUndo(i18n.t('opening.undoDelete'));
        store.removeOpening(o.id);
        openingsMsg = '';
        openingChanged();
      };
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

  const setSampleBand = (name) => {
    const stl = (name && typeof name === 'object') ? name : (SAMPLE_STYLE[name] || { wall: '#e9e3d6', floor: '#b07a45', type: 'planks' });
    const bandStyle = stl.band || { enabled: false, height: 1200, color: '#a8c8d8' };
    store.setWallBand(bandStyle);
    syncBandControls();
    store.setWallColor(stl.wall);
    if ($('wall-color')) $('wall-color').value = stl.wall;
    store.setFloorColor(stl.floor);
    if ($('floor-color')) $('floor-color').value = stl.floor;
    store.setFloorType(stl.type);
    if ($('floor-type')) $('floor-type').value = stl.type;
    // Oświetlenie sufitowe: tylko wybrane pokoje przykładowe (SAMPLE_STYLE[...].ceilingLight), pozostałe — wyłączone.
    store.setCeilingLight(stl.ceilingLight || null);
    syncCeilingLightUI();
  };
  const loadRoomPreset = (p, opts) => {
    if (!p) return;
    activeDemoSlug = demoSlugForName(p.name);
    $('room-w').value = p.w; $('room-h').value = p.h; $('room-d').value = p.d;
    const slopeVal = p.slope || 0;
    $('slope').value = slopeVal;
    store.setSlope(slopeVal);
    const slopeAngleVal = p.slopeAngle || 40;
    $('slope-angle').value = slopeAngleVal;
    store.setSlopeAngle(slopeAngleVal);
    resetBaseboardForSample();
    setSampleBand(p.name);
    applyRoom();
    if (opts && opts.empty) {
      // Pusty układ przykładu (np. pod „Zaprojektuj wnętrze AI”) — bez wbudowanych mebli.
      store.state.elements = [];
      store.state.groups = [];
      store.state.hardware = [];
      store.clearOpenings();
      store.clearPlanWalls();
      store.setPlanStairs([]);
      store.setPlanLabels([{ x: 0, z: 0, name: p.name }]);
      kitchen.setKitchenRun(null);
      (ROOM_OPENINGS[p.name] || []).forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w));
      store.setSelectedId(null);
      store.setMultiSelect([]);
      afterStateChange();
      scene.updateRoom();
      applyViewUI('persp');
      scene.frameRoom();
    } else {
      furnishRoom(p.name);
    }
    renderOpenings();
    applyWorkMode('furniture');
  };
  designerPresetLoader = (name) => loadRoomPreset(ROOM_PRESETS.find((x) => x.name === name), { empty: true });
  // Przywrócenie pól UI pokoju po cofnięciu operacji AI, która wczytała pusty przykład.
  designerRestoreUi = () => {
    if ($('room-w')) $('room-w').value = store.room.width;
    if ($('room-h')) $('room-h').value = store.room.height;
    if ($('room-d')) $('room-d').value = store.room.depth;
    if ($('room-show')) $('room-show').checked = !!store.showRoom;
    if ($('slope')) $('slope').value = store.slope || 0;
    if ($('slope-angle')) $('slope-angle').value = store.slopeAngle || 40;
    if ($('wall-color')) $('wall-color').value = store.wallColor;
    if ($('floor-color')) $('floor-color').value = store.floorColor;
    if ($('floor-type')) $('floor-type').value = store.floorType;
    const b = store.baseboard || {};
    if ($('baseboard-enabled')) $('baseboard-enabled').checked = !!b.enabled;
    if ($('baseboard-height')) $('baseboard-height').value = b.height || 80;
    if ($('baseboard-color')) $('baseboard-color').value = b.color || '#e8e2d6';
    syncBandControls();
    syncCeilingLightUI();
    if (typeof renderOpenings === 'function') renderOpenings();
    scene.updateRoom();
    if (scene.updateGrid) scene.updateGrid();
  };
  const loadSampleRoom = (name) => loadRoomPreset(ROOM_PRESETS.find((x) => x.name === name));
  const be = $('btn-intro-blank'); if (be) be.onclick = introDismiss;
  const bs = $('btn-intro-sample'); if (bs) bs.onclick = () => { introDismiss(); withBusySync(i18n.t('busy.kitchen.add'), () => loadSampleRoom('Kuchnia')); };
  const bm = $('btn-start-mebel'); if (bm) bm.onclick = () => { introDismiss(); applyWorkMode('construction'); const bt = $('btn-templates'); if (bt) bt.click(); };
  const bp = $('btn-start-pokoj'); if (bp) bp.onclick = () => { introDismiss(); applyWorkMode('furniture'); const ov = $('overlay-rooms'); if (ov) ov.classList.remove('hidden'); };
  const br = $('btn-start-rzut'); if (br) br.onclick = () => { introDismiss(); applyWorkMode('plan'); };
  const bc = $('btn-intro-close'); if (bc) bc.onclick = introDismiss;
  let introDone = false;
  try { introDone = localStorage.getItem('stolarz-intro-done') === '1'; } catch (e) {}
  if (!introDone) { const o = $('overlay-intro'); if (o) o.classList.remove('hidden'); }

  // --- Profile odbiorców (intended audience): wybór na starcie i w hamburgerze ---
  const selectProfile = (pid, keepOpen) => {
    applyProfile(pid, { setMode: true });
    if (!keepOpen) { const ov = $('overlay-profile'); if (ov) ov.classList.add('hidden'); }
  };
  const buildProfileCards = () => {
    ['intro-profiles', 'profile-grid'].forEach((cid) => {
      const wrap = $(cid);
      if (!wrap) return;
      wrap.innerHTML = '';
      profiles.ORDER.forEach((pid) => {
        const p = profiles.getProfile(pid);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'profile-card';
        b.dataset.profile = pid;
        b.setAttribute('aria-pressed', 'false');
        const ico = document.createElement('span'); ico.className = 'profile-ico'; ico.textContent = p.icon;
        const nm = document.createElement('b'); nm.setAttribute('data-i18n', p.nameKey); nm.textContent = i18n.t(p.nameKey);
        const ds = document.createElement('span'); ds.className = 'profile-desc'; ds.setAttribute('data-i18n', p.descKey); ds.textContent = i18n.t(p.descKey);
        b.appendChild(ico); b.appendChild(nm); b.appendChild(ds);
        b.onclick = () => selectProfile(pid, cid === 'intro-profiles');
        wrap.appendChild(b);
      });
    });
  };
  buildProfileCards();
  if ($('btn-profile-menu')) $('btn-profile-menu').onclick = () => {
    document.querySelectorAll('.profile-card').forEach((b) => {
      const on = b.dataset.profile === profiles.currentProfileId();
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const ov = $('overlay-profile'); if (ov) ov.classList.remove('hidden');
  };
  applyProfile(profiles.loadProfile(), { initial: true, setMode: true });

  const loadParterSample = () => {
    introDismiss();
    activeDemoSlug = 'parter';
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
  const roomThumb = (name) => ROOM_IMAGES[name] ? '<img class="room-thumb" src="icons/rooms/' + ROOM_IMAGES[name] + '.png" alt="" loading="lazy">' : '';
  if ($('btn-room-presets')) $('btn-room-presets').onclick = () => $('overlay-rooms').classList.remove('hidden');
  // Kreator "Nowe pomieszczenie": wymiary → pusty pokój o zadanych wymiarach (bez mebli i otworów).
  const openRoomNew = () => {
    $('overlay-rooms').classList.add('hidden');
    const err = $('rn-err'); if (err) { err.style.display = 'none'; err.textContent = ''; }
    const ovn = $('overlay-room-new'); if (ovn) ovn.classList.remove('hidden');
    const wEl = $('rn-w'); if (wEl) setTimeout(() => { try { wEl.focus(); wEl.select(); } catch (e) {} }, 30);
  };
  const createEmptyRoom = (wv, dv, hv) => {
    introDismiss();
    store.pushUndo();
    store.state.name = 'Nowy projekt';
    if ($('project-name')) $('project-name').value = store.state.name;
    store.state.elements = [];
    store.state.groups = [];
    store.state.hardware = [];
    delete store.state._serverId;
    store.clearOpenings();
    store.clearPlanWalls();
    store.setPlanStairs([]);
    store.setPlanLabels([]);
    store.setSlope(0);
    store.setSlopeAngle(40);
    store.setShowRoom(true);
    if ($('room-show')) $('room-show').checked = true;
    resetBaseboardForSample();
    store.setWallBand({ enabled: false, height: 1200, color: '#a8c8d8' });
    syncBandControls();
    store.setCeilingLight(null);
    syncCeilingLightUI();
    store.setWallColor('#e9e3d6'); if ($('wall-color')) $('wall-color').value = '#e9e3d6';
    store.setFloorColor('#b07a45'); if ($('floor-color')) $('floor-color').value = '#b07a45';
    store.setFloorType('planks'); if ($('floor-type')) $('floor-type').value = 'planks';
    $('room-w').value = wv; $('room-h').value = hv; $('room-d').value = dv;
    $('slope').value = 0; $('slope-angle').value = 40;
    store.setSelectedId(null); store.setMultiSelect([]);
    applyRoom();
    renderOpenings();
    applyWorkMode('furniture');
    applyViewUI('persp');
    scene.frameRoom();
    if (store.workMode === 'plan') drawPlanFull();
    saveDraftSoon();
  };
  rp.innerHTML = '<button class="tpl-card room-card" id="btn-room-new">' + roomThumb('Nowe pomieszczenie') + '<b>' + i18n.t('room.new') + '</b><span class="tpl-sub">' + i18n.t('room.new.sub') + '</span></button>' +
    ROOM_PRESETS.map((p, i) => '<button class="tpl-card room-card" data-room="' + i + '">' + roomThumb(p.name) + '<b>' + p.name + '</b><span class="tpl-sub">' + (p.w / 1000) + ' × ' + (p.d / 1000) + ' m</span></button>').join('');
  if ($('btn-room-new')) $('btn-room-new').onclick = openRoomNew;
  if ($('rn-cancel')) $('rn-cancel').onclick = () => { $('overlay-room-new').classList.add('hidden'); $('overlay-rooms').classList.remove('hidden'); };
  if ($('rn-create')) $('rn-create').onclick = () => {
    const wv = Number($('rn-w').value), dv = Number($('rn-d').value), hv = Number($('rn-h').value);
    const err = $('rn-err');
    const showErr = (msg) => { if (err) { err.textContent = msg; err.style.display = ''; } };
    if (!isFinite(wv) || !isFinite(dv) || !isFinite(hv) || wv <= 0 || dv <= 0 || hv <= 0) { showErr(i18n.t('room.new.errNum')); return; }
    if (wv < 1500 || wv > 12000 || dv < 1500 || dv > 12000 || hv < 2000 || hv > 4500) { showErr(i18n.t('room.new.err')); return; }
    $('overlay-room-new').classList.add('hidden');
    createEmptyRoom(Math.round(wv), Math.round(dv), Math.round(hv));
  };
  [['rn-w'], ['rn-d'], ['rn-h']].forEach(([id]) => { const el = $(id); if (el) el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && $('rn-create')) $('rn-create').click(); }); });
  rp.querySelectorAll('button[data-room]').forEach((b) => {
    b.onclick = () => {
      const p = ROOM_PRESETS[Number(b.dataset.room)];
      $('overlay-rooms').classList.add('hidden');
      withBusySync(i18n.t(p && /^Kuchnia/.test(p.name) ? 'busy.kitchen.add' : 'busy.room.loading'), () => loadRoomPreset(p));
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
    activeDemoSlug = 'mieszkanie-blok';
    $('room-w').value = MIESZKANIE.w; $('room-h').value = MIESZKANIE.h; $('room-d').value = MIESZKANIE.d;
    $('slope').value = 0; store.setSlope(0);
    $('slope-angle').value = 40; store.setSlopeAngle(40);
    resetBaseboardForSample();
    setSampleBand(MIESZKANIE_STYLE);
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
      else if (f.cabinet) cabinet.placeCabinetConfig(f.cabinet, { x: f.x, z: f.z, y: f.y || 0, ry: f.ry || 0, material: f.material, openDoors: f.openDoors });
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
  // Ładowanie przykładu/pokoju: overlay postępu (ciężka synchronizacja sceny) po oddaniu klatki na overlay.
  const withBusySync = (text, fn) => {
    showBusy(text, { delay: 0 });
    const raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame : (f) => setTimeout(f, 16);
    raf(() => setTimeout(() => { try { fn(); } finally { raf(() => setTimeout(hideBusy, 0)); } }, 0));
  };
  // Sekcja "Przykłady" w menu hamburgera — skróty do popularnych pomieszczeń (pełna galeria w "Wszystkie przykłady…").
  const examplesMenuGroup = $('examples-menu-group');
  if (examplesMenuGroup) {
    const menuThumb = (name) => ROOM_IMAGES[name] ? '<img class="fm-example-thumb" src="icons/rooms/' + ROOM_IMAGES[name] + '.png" alt="" loading="lazy">' : '';
    [0, 8, 1, 2, 4, 9, 10].forEach((i) => {
      const p = ROOM_PRESETS[i];
      if (!p) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fm-example';
      b.innerHTML = menuThumb(p.name) + '<span class="fm-example-body"><b>' + p.name + '</b><span class="tpl-sub">' + (p.w / 1000) + ' × ' + (p.d / 1000) + ' m</span></span>';
      b.onclick = () => { introDismiss(); withBusySync(i18n.t(/^Kuchnia/.test(p.name) ? 'busy.kitchen.add' : 'busy.room.loading'), () => loadRoomPreset(p)); };
      examplesMenuGroup.appendChild(b);
    });
    examplesMenuGroup.classList.remove('profile-hidden');
  }
  $('btn-xray').onclick = () => {
    store.setXray(!store.xray);
    $('btn-xray').classList.toggle('active', store.xray);
    scene.buildScene();
  };
  $('btn-edges').onclick = () => {
    store.setEdgeHighlight(!store.edgeHighlight);
    $('btn-edges').classList.toggle('active', store.edgeHighlight);
    scene.buildScene();
    const rm = $('render-menu'); if (rm) rm.classList.add('hidden');
  };
  if ($('btn-bw')) $('btn-bw').onclick = () => {
    store.setBwMode(!store.bwMode);
    $('btn-bw').classList.toggle('active', store.bwMode);
    const rm = $('render-menu'); if (rm) rm.classList.add('hidden');
  };
  function rtCompiledFlag() {
    try { return localStorage.getItem('stolarz_rt_compiled') === '1'; } catch (e) { return false; }
  }
  let renderModeSeq = 0;
  async function setRenderMode(mode) {
    const seq = ++renderModeSeq;
    if (mode && mode.indexOf('ray') === 0 && IS_ANDROID) { alert('Ray tracing nie jest dostępny w wersji Android — używam trybu Normalny.'); applyRenderUI('normal'); return; }
    if (mode === 'normal') {
      scene.stopRaytrace();
      scene.setRenderModels(false);
      scene.setPhotoreal(false);
    } else if (mode === 'photo') {
      scene.stopRaytrace();
      scene.setRenderModels(true);
      scene.setPhotoreal(true);
    } else {
      // raytrace: 3 poziomy jakości 'ray-fast' | 'ray-smooth' | 'ray-best' (zawsze z odszumianiem)
      const base = mode.endsWith('-denoise') ? mode.slice(0, -8) : mode; // '-denoise'.length === 8
      scene.setDenoise(true);
      const spp = base === 'ray-fast' ? 1 : (base === 'ray-smooth' ? 3 : 6);
      scene.setRayQuality(spp);
      if (scene.isPhotoreal()) scene.setPhotoreal(false);
      if (!scene.isRaytracing()) {
        if (!scene.raytraceSupported()) { alert(i18n.t('raytrace.unsupported')); applyRenderUI('normal'); return; }
        // Wyrazny baner NATYCHMIAST: pierwsze uruchomienie na danej karcie kompiluje shadery pathtracera
        // (na Intel UHD/D3D11 nawet ~40 s). Po pierwszym sukcesie flaga w localStorage skraca komunikat.
        const status = $('raytrace-status');
        const firstRun = !rtCompiledFlag();
        if (status) {
          status.classList.remove('hidden');
          status.classList.remove('rt-badge');
          status.classList.add('rt-warm');
          status.textContent = i18n.t(firstRun ? 'raytrace.compiling' : 'raytrace.generating');
        }
        // Wymus pomalowanie banera przed ciezszymi krokami (import/init/generowanie sceny).
        await new Promise((resolve) => {
          if (typeof requestAnimationFrame !== 'function') { setTimeout(resolve, 0); return; }
          requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)));
        });
        if (seq !== renderModeSeq) return;
        // Raytrace liczy na siatkach sceny: wczytaj warianty render dekoracji przed startem.
        scene.setRenderModels(true);
        await scene.ensureRenderModels();
        if (seq !== renderModeSeq) return;
        const r = await scene.startRaytrace();
        if (seq !== renderModeSeq) return; // uzytkownik przelaczyl tryb w trakcie rozgrzewki
        if (!r || !r.ok) {
          if (r && r.reason === 'cancelled') return;
          if (r && r.reason === 'error') console.error('Raytrace start error:', r.error);
          alert(i18n.t('raytrace.unsupported'));
          applyRenderUI('normal');
          return;
        }
      }
    }
  }

  renderModeApply = setRenderMode;

  materialPicker.initMaterialPicker();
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
    else if (act === 'detail') furnitureDetail.open();
    else if (act === 'del') deleteSelected();
  });

  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const inField = tag === 'input' || tag === 'textarea' || tag === 'select';
    // Ctrl+K — linia komend
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); if (profiles.currentProfile().commandLine === false) return; const cb = $('cmd-bar'); if (cb) cb.classList.remove('hidden'); const ci = $('cmd-input'); if (ci) ci.focus(); return; }
    if (e.key === 'Escape') {
      if (document.body.classList.contains('cinema') && window.__toggleCinema) { window.__toggleCinema(false); return; }
      if (document.querySelector('#left.open, #right.open')) { closePanels(); return; }
      const ov = Array.prototype.slice.call(document.querySelectorAll('.overlay')).filter((o) => !o.classList.contains('hidden'));
      if (ov.length) { ov[ov.length - 1].classList.add('hidden'); return; }
    }
    if (inField) return;
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      const modeByKey = { Digit1: 'plan', Digit2: 'construction', Digit3: 'furniture', Digit4: 'presentation' };
      if (modeByKey[e.code]) { e.preventDefault(); const m = modeByKey[e.code]; if ((profiles.currentProfile().modes || []).indexOf(m) < 0) return; applyWorkMode(m); return; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (store.workMode === 'plan') return;
        if (document.querySelector('.overlay:not(.hidden)')) return;
        const coach = $('coach'); if (coach && !coach.classList.contains('hidden')) return;
        e.preventDefault();
        scene.rotateViewStep(e.key === 'ArrowLeft' ? -1 : 1);
        return;
      }
      if (e.code === 'KeyK') { e.preventDefault(); const b = $('btn-edges'); if (b) b.click(); return; }
      if (e.code === 'KeyB') { e.preventDefault(); const b = $('btn-bw'); if (b) b.click(); return; }
      if (e.code === 'KeyC') { e.preventDefault(); const b = $('collision-label'); if (b) b.click(); return; }
      if (e.code === 'KeyG') { e.preventDefault(); const order = ['1', '10', '100', '0']; const cur = String(store.gridSize); const i = order.indexOf(cur); applyGridUI(order[(i + 1) % order.length]); return; }
      if (e.code === 'KeyF') { e.preventDefault(); scene.frameRoom(); return; }
      if (e.code === 'KeyH' && store.workMode === 'presentation') { e.preventDefault(); if (window.__toggleCinema) window.__toggleCinema(); return; }
    }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].includes(e.code)) { scene.setKey(e.code, true); }
    if (e.code === 'Space') { e.preventDefault(); scene.jump(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); appUndo(); }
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
  initAiAssistant();
  bindPhotoQuote();
  bindAiDesigner();
  window.__runCommandAsync = runCommandAsync;
  const showToast = (msg) => {
    const t = $('toast'); if (!t) return;
    t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(showToast._t); showToast._t = setTimeout(() => t.classList.add('hidden'), 2400);
  };
  const copyToClipboard = async (text) => {
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; } } catch (e) {}
    try {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e) { return false; }
  };
  if ($('btn-demo-link')) $('btn-demo-link').onclick = async () => {
    if (!activeDemoSlug) { showToast(i18n.t('demo.noExample')); return; }
    const url = buildDemoUrl(location.origin + location.pathname, activeDemoSlug, store.workMode);
    const ok = await copyToClipboard(url);
    showToast(i18n.t(ok ? 'demo.copied' : 'demo.copyFailed'));
  };
  // Deep link: ?demo=<slug>&mode=<prezentacja|konstrukcja|ustawianie|rzut>&view=<persp|iso|quad|top|front|side>
  const applyDemoRequest = (req) => {
    if (!req || !req.target) return false;
    const target = req.target;
    if (target.kind === 'preset') loadSampleRoom(target.name);
    else if (target.kind === 'parter') loadParterSample();
    else if (target.kind === 'mieszkanie' && typeof loadMieszkanieSample === 'function') loadMieszkanieSample();
    applyWorkMode(req.mode);
    if (req.view) applyViewUI(req.view);
    scene.frameRoom();
    document.querySelectorAll('.overlay').forEach((o) => o.classList.add('hidden'));
    if (req.mode === 'presentation' && window.__toggleCinema) window.__toggleCinema(true);
    return true;
  };
  const demoReq = parseDemoParams(location.search, ROOM_PRESETS);
  if (demoReq && demoReq.target) applyDemoRequest(demoReq);
  // Link ?share=<id> oraz menu „Prezentacje (HDRI)”: offline HDRI + zdjęcia — patrz js/share-view.js
  const SHARE_MENU_IDS = ['kuchnia', 'biuro', 'kuchnia-z-wyspa'];
  const shareCallbacks = {
    applyDemo: (slug) => {
      const req = parseDemoParams('?demo=' + encodeURIComponent(slug) + '&mode=prezentacja', ROOM_PRESETS);
      return applyDemoRequest(req);
    },
    onPhotoMode: () => { applyRenderUI('photo'); },
    onNight: () => {
      const cur = store.sun || {};
      store.setSun({ ...cur, enabled: true, hour: 22 }); // noc: słońce za horyzontem, wnętrze oświetlają lampy
      if (scene.updateSun) scene.updateSun();
    }
  };
  const openShare = async (id, opts) => {
    const o = opts || {};
    // Z menu prezentacji: jakość obrazu = Wysoka (zapis w stolarz_quality + odświeżenie UI)
    if (o.highQuality && typeof scene.setQualityProfile === 'function') {
      scene.setQualityProfile('high');
      try { syncQualityUI(); } catch (e) {}
    }
    if (o.history !== false) {
      try {
        const u = new URL(location.href);
        history.replaceState(null, '', u.pathname + '?share=' + encodeURIComponent(id) + u.hash);
      } catch (e) {}
    }
    try {
      const sv = await import('./js/share-view.js');
      return await sv.initShare(Object.assign({ id }, shareCallbacks));
    } catch (e) {
      console.warn('[share]', e && e.message);
      return null;
    }
  };
  const buildShareMenu = async () => {
    const group = $('share-menu-group');
    const section = $('share-menu-section');
    if (!group || !section) return;
    const manifests = await Promise.all(SHARE_MENU_IDS.map(async (id) => {
      const url = shareManifestUrl(id);
      if (!url) return null;
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (!res || !res.ok) return null;
        const m = parseShareManifest(await res.json());
        return m && m.id === id ? m : null;
      } catch (e) { return null; }
    }));
    const items = manifests.filter(Boolean);
    group.innerHTML = '';
    items.forEach((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fm-example fm-share-item';
      b.id = 'btn-share-' + m.id;
      b.dataset.shareId = m.id;
      const img = document.createElement('img');
      img.className = 'fm-example-thumb';
      img.alt = '';
      img.loading = 'lazy';
      img.src = (m.photos.length && shareAssetUrl(m.id, m.photos[0])) || 'icons/app-192.png';
      const body = document.createElement('span');
      body.className = 'fm-example-body';
      const title = document.createElement('b');
      title.textContent = m.title + (m.night ? ' (' + i18n.t('share.night') + ')' : '');
      const sub = document.createElement('span');
      sub.className = 'tpl-sub';
      sub.textContent = i18n.t(m.night ? 'share.menu.nightSub' : 'share.menu.sub');
      body.appendChild(title);
      body.appendChild(sub);
      b.appendChild(img);
      b.appendChild(body);
      b.onclick = () => { closeFileMenu(); openShare(m.id, { highQuality: true, history: true }); };
      group.appendChild(b);
    });
    section.classList.remove('profile-hidden');
    group.classList.remove('profile-hidden');
    section.classList.toggle('hidden', items.length === 0);
    try { if (typeof syncRootGroups === 'function') syncRootGroups(); } catch (e) {}
    window.__shareMenu = items.map((m) => ({ id: m.id, title: m.title, night: m.night }));
  };
  buildShareMenu();
  const shareId = parseShareId(location.search);
  if (shareId && !(demoReq && demoReq.target)) {
    openShare(shareId, { highQuality: false, history: false });
  }
}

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
    photoQuotePromise = Promise.all([import('./js/photo-quote.js'), import('./js/photo-quote-ui.js')])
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
    aiDesignerPromise = Promise.all([import('./js/ai-designer.js'), import('./js/ai-designer-ui.js')])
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
      if (typeof designerRestoreUi === 'function') designerRestoreUi();
      afterStateChange();
      scene.updateRoom();
      if (scene.frameRoom) scene.frameRoom();
      if (store.redoStack) store.redoStack.length = 0;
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
    if (targetId.indexOf('preset:') === 0 && typeof designerPresetLoader === 'function') {
      designerPresetLoader(targetId.slice(7));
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

let aiPanelBound = false;
function initAiAssistant() {
  if (aiPanelBound) return;
  aiPanelBound = true;
  const toggleBtn = $('btn-ai-toggle');
  const overlay = $('overlay-ai');
  const form = $('ai-form');
  const input = $('ai-input');
  const statusEl = $('ai-status');
  const resultEl = $('ai-result');
  const progWrap = $('ai-progress-wrap');
  const progBar = $('ai-progress-bar');
  const dlBtn = $('ai-download');
  const sendBtn = $('ai-send');
  const messagesEl = $('ai-messages');
  const head = $('ai-head') || (overlay && overlay.querySelector('.ai-head'));
  const minBtn = $('ai-min');
  const debugBtn = $('ai-debug-toggle');
  const modelSel = $('ai-model');
  const AI_POS_KEY = 'stolarz_ai_pos';
  const AI_DEBUG_KEY = 'stolarz_ai_debug';
  let submitting = false;
  let drag = null;
  let minimized = false;
  let showDebug = false;

  const applyDebug = (on, save) => {
    showDebug = !!on;
    if (overlay) overlay.classList.toggle('show-debug', showDebug);
    if (debugBtn) {
      debugBtn.classList.toggle('active', showDebug);
      debugBtn.setAttribute('aria-pressed', showDebug ? 'true' : 'false');
    }
    if (save) { try { if (typeof localStorage !== 'undefined') localStorage.setItem(AI_DEBUG_KEY, showDebug ? '1' : '0'); } catch (e) {} }
  };
  if (debugBtn) {
    debugBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      applyDebug(!showDebug, true);
    };
  }
  try { applyDebug(typeof localStorage !== 'undefined' && localStorage.getItem(AI_DEBUG_KEY) === '1', false); } catch (e) { applyDebug(false, false); }

  const clampPos = (left, top) => {
    const margin = 8;
    const w = (overlay && overlay.offsetWidth) || 360;
    const h = (overlay && overlay.offsetHeight) || 520;
    const maxLeft = Math.max(margin, (window.innerWidth || 1024) - w - margin);
    const maxTop = Math.max(margin, (window.innerHeight || 768) - h - margin);
    return { left: Math.round(Math.max(margin, Math.min(left, maxLeft))), top: Math.round(Math.max(margin, Math.min(top, maxTop))) };
  };
  const savePos = (left, top) => {
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(AI_POS_KEY, JSON.stringify({ left: Math.round(left), top: Math.round(top) })); } catch (e) {}
  };
  const applyPos = (left, top, save) => {
    if (!overlay) return null;
    const p = clampPos(left, top);
    overlay.style.left = p.left + 'px';
    overlay.style.top = p.top + 'px';
    overlay.style.right = 'auto';
    overlay.style.bottom = 'auto';
    if (save) savePos(p.left, p.top);
    return p;
  };
  const defaultPos = () => {
    const w = (overlay && overlay.offsetWidth) || 380;
    const h = (overlay && overlay.offsetHeight) || 520;
    return { left: (window.innerWidth || 1024) - w - 16, top: (window.innerHeight || 768) - h - 16 };
  };
  const ensurePanelVisible = () => {
    if (!overlay || overlay.classList.contains('hidden')) return;
    const posAttr = overlay.dataset.positioned;
    if (!posAttr) {
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(AI_POS_KEY) || 'null'); } catch (e) {}
      if (saved && isFinite(saved.left) && isFinite(saved.top)) applyPos(Number(saved.left), Number(saved.top), false);
      else { const d = defaultPos(); applyPos(d.left, d.top, false); }
      overlay.dataset.positioned = '1';
    } else {
      const left = parseFloat(overlay.style.left);
      const top = parseFloat(overlay.style.top);
      if (isFinite(left) && isFinite(top)) applyPos(left, top, false);
      else { const d = defaultPos(); applyPos(d.left, d.top, false); }
    }
  };
  const setMinimized = (v) => {
    minimized = !!v;
    if (!overlay) return;
    overlay.classList.toggle('minimized', minimized);
    if (minBtn) {
      minBtn.textContent = minimized ? '▢' : '–';
      minBtn.title = i18n.t(minimized ? 'ai.restore' : 'ai.minimize');
      minBtn.setAttribute('aria-label', minBtn.title);
      minBtn.setAttribute('aria-expanded', minimized ? 'false' : 'true');
    }
    if (!overlay.classList.contains('hidden')) {
      const left = parseFloat(overlay.style.left);
      const top = parseFloat(overlay.style.top);
      applyPos(isFinite(left) ? left : overlay.offsetLeft, isFinite(top) ? top : overlay.offsetTop, true);
    }
  };
  const onDragMove = (e) => {
    if (!drag || !overlay || (e.pointerId !== undefined && e.pointerId !== drag.id)) return;
    const p = clampPos(drag.left + (e.clientX - drag.x), drag.top + (e.clientY - drag.y));
    overlay.style.left = p.left + 'px';
    overlay.style.top = p.top + 'px';
    overlay.style.right = 'auto';
    overlay.style.bottom = 'auto';
  };
  const onDragEnd = (e) => {
    if (!drag) return;
    if (e && e.pointerId !== undefined && e.pointerId !== drag.id) return;
    drag = null;
    if (overlay) {
      overlay.classList.remove('dragging');
      savePos(overlay.offsetLeft, overlay.offsetTop);
    }
  };
  if (head) {
    head.addEventListener('pointerdown', (e) => {
      if (e.target && e.target.closest && e.target.closest('button')) return;
      if (e.button != null && e.button !== 0) return;
      if (!overlay) return;
      const r = overlay.getBoundingClientRect();
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: r.left, top: r.top };
      overlay.classList.add('dragging');
      try { head.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragEnd);
    window.addEventListener('pointercancel', onDragEnd);
  }
  if (minBtn) {
    minBtn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); setMinimized(!minimized); };
  }
  window.addEventListener('resize', () => {
    if (overlay && !overlay.classList.contains('hidden')) {
      const left = parseFloat(overlay.style.left), top = parseFloat(overlay.style.top);
      if (isFinite(left) && isFinite(top)) applyPos(left, top, false);
    }
  });

  const populateModelSelect = () => {
    if (!modelSel) return;
    const models = llmBrowser.getModels();
    modelSel.innerHTML = '';
    models.forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m.key;
      opt.textContent = i18n.t(m.labelKey);
      modelSel.appendChild(opt);
    });
  };
  const syncModelSelect = (st) => {
    if (!modelSel) return;
    const models = llmBrowser.getModels();
    if (modelSel.options.length !== models.length) populateModelSelect();
    const noWebgpu = st.preferredDevice === 'wasm';
    models.forEach((m) => {
      const opt = modelSel.querySelector('option[value="' + m.key + '"]');
      if (!opt) return;
      opt.disabled = noWebgpu && !m.allowWasm;
      opt.textContent = i18n.t(m.labelKey) + (opt.disabled ? ' — ' + i18n.t('ai.model.requiresWebGPU') : '');
    });
    if (st.modelKey && modelSel.value !== st.modelKey) modelSel.value = st.modelKey;
  };
  if (modelSel) {
    modelSel.onchange = () => {
      const resolved = llmBrowser.setModel(modelSel.value);
      if (resolved) { modelSel.value = resolved; renderState(); }
    };
  }

  const renderState = (st) => {
    st = st || llmBrowser.getState();
    syncModelSelect(st);
    const mi = llmBrowser.modelInfo(st.modelKey, { device: st.device || st.preferredDevice, dtype: st.dtype || st.preferredDtype });
    const modelName = mi.family;
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-checked', st.enabled ? 'true' : 'false');
      toggleBtn.classList.toggle('active', !!st.enabled);
    }
    if (statusEl) {
      let line = '';
      if (st.ready) {
        line = tf(st.device === 'webgpu' ? 'ai.status.ready' : 'ai.status.readyWasm', {
          model: modelName, device: st.device || mi.device || '?', dtype: st.dtype || mi.dtype || '?'
        });
      } else if (st.loading) {
        const pct = Math.max(0, Math.min(100, Number(st.progress) || 0));
        const mb = Math.round((st.loadedBytes || 0) / 1048576);
        const total = Math.round((st.totalBytes || 0) / 1048576);
        line = total > 0
          ? tf('ai.status.loadingPct', { model: modelName, pct, mb, total })
          : tf('ai.status.loadingSimple', { model: modelName, pct });
      } else if (st.error) {
        line = tf('ai.status.error', { model: modelName, msg: st.error });
      } else if (st.switched) {
        line = tf('ai.status.switched', { model: modelName, sizeMb: mi.sizeMb });
      } else {
        const pref = st.preferredDevice === 'wasm' ? (' ' + i18n.t('ai.status.noWebGPU')) : '';
        line = tf('ai.status.notReady', { model: modelName, sizeMb: mi.sizeMb }) + pref;
      }
      if (st.hasCache === false) line += (line ? ' ' : '') + i18n.t('ai.status.noCache');
      statusEl.textContent = line;
    }
    if (progWrap) progWrap.classList.toggle('hidden', !st.loading);
    if (progBar) progBar.style.width = Math.max(2, Math.min(100, Number(st.progress) || 0)) + '%';
    if (dlBtn) {
      dlBtn.classList.toggle('hidden', !!st.ready || !!st.loading);
      dlBtn.disabled = !!st.loading || !st.enabled;
    }
    if (sendBtn) sendBtn.disabled = !!st.busy || submitting;
  };

  const setAiEnabled = (on) => {
    const st = llmBrowser.setEnabled(on);
    nlp.setProvider(on ? 'browser' : null);
    renderState(st);
    if (on) {
      if (overlay) {
        overlay.classList.remove('hidden');
        if (minimized) setMinimized(false);
        ensurePanelVisible();
      }
      llmBrowser.probe().then(() => renderState()).catch(() => {});
      if (input) setTimeout(() => { try { input.focus(); } catch (e) {} }, 30);
    } else {
      if (overlay) overlay.classList.add('hidden');
    }
  };

  const startOn = llmBrowser.restoreEnabled();
  nlp.setProvider(startOn ? 'browser' : null);
  if (toggleBtn) {
    toggleBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!llmBrowser.isEnabled()) {
        setAiEnabled(true);
      } else if (overlay && (overlay.classList.contains('hidden') || overlay.classList.contains('minimized'))) {
        if (overlay.classList.contains('minimized')) setMinimized(false);
        overlay.classList.remove('hidden');
        ensurePanelVisible();
        renderState();
        if (input) setTimeout(() => { try { input.focus(); } catch (err) {} }, 30);
      } else {
        setAiEnabled(false);
      }
      if (typeof closeFileMenu === 'function') closeFileMenu();
    };
  }

  const downloadModel = async () => {
    if (llmBrowser.isReady() || llmBrowser.getState().loading) return;
    if (resultEl) resultEl.textContent = '';
    try { await llmBrowser.load(); } catch (e) {}
    renderState();
  };
  if (dlBtn) dlBtn.onclick = downloadModel;

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (submitting) return;
      const text = input ? input.value.trim() : '';
      if (!text) return;
      if (!llmBrowser.isEnabled()) setAiEnabled(true);
      submitting = true;
      if (sendBtn) sendBtn.disabled = true;
      if (resultEl) resultEl.textContent = '';
      try {
        const ruleIntent = nlp.parse(stripQuotesLocal(text));
        if (!ruleIntent && !llmBrowser.isReady()) {
          try { await llmBrowser.load(); } catch (err) {}
        }
        if (input) input.value = '';
        let out = '';
        try { out = await runNlCommand(text, { source: 'panel' }); }
        catch (err) { out = tf('ai.providerError', { msg: (err && err.message) || String(err) }); }
        if (resultEl) resultEl.textContent = out || '';
      } finally {
        submitting = false;
        renderState();
        if (input) { try { input.focus(); } catch (err) {} }
      }
    });
  }

  llmBrowser.subscribe((st) => renderState(st));
  renderState();
  if (startOn) llmBrowser.probe().then(() => renderState()).catch(() => {});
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
  if (!ok || document.querySelector('.overlay:not(.hidden)')) { bar.classList.add('hidden'); return; }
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
  const dbtn = $('btn-furniture-detail');
  if (dbtn) dbtn.classList.toggle('hidden', !el.groupId);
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

// Miniatury pomieszczeń przykładowych (?room-icon=<slug>): czysty widok 3/4, ściana i drzwi od strony kamery ukryte.
function bootRoomIcon(slug) {
  document.body.classList.add('icon-mode', 'room-icon-mode');
  window.__stolarzCleanRender = true; // bez czerwonych oznaczeń kolizji na miniaturach
  store.setState(store.emptyState('icon'));
  scene.setIconMode(false);
  scene.setRoomIconMode(true);
  scene.initThree();
  scene.setPhotoreal(true);
  scene.loadModels(decorations.modelFilenames());
  store.setShowRoom(true);
  store.setBaseboard({ enabled: true, height: 80, color: '#e8e2d6' });
  const name = Object.keys(ROOM_IMAGES).find((k) => ROOM_IMAGES[k] === slug);
  const preset = name ? ROOM_PRESETS.find((x) => x.name === name) : null;
  if (slug === 'mieszkanie') {
    store.setRoom({ width: MIESZKANIE.w, height: MIESZKANIE.h, depth: MIESZKANIE.d });
    store.setSlope(0);
    store.setSlopeAngle(40);
    store.setWallBand(MIESZKANIE_STYLE.band || { enabled: false, height: 1200, color: '#a8c8d8' });
    store.setWallColor(MIESZKANIE_STYLE.wall);
    store.setFloorColor(MIESZKANIE_STYLE.floor);
    store.setFloorType(MIESZKANIE_STYLE.type);
    store.state.elements = [];
    store.state.groups = [];
    store.state.hardware = [];
    store.clearOpenings();
    store.clearPlanWalls();
    store.setPlanStairs([]);
    store.setPlanLabels(MIESZKANIE_LABELS);
    kitchen.setKitchenRun(null);
    MIESZKANIE_OPENINGS.forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w));
    mieszkanieWallSegments().forEach((w) => store.addPlanWall(Object.assign({ t: 120, h: 0 }, w)));
    MIESZKANIE_DOORS.forEach((d) => {
      const door = store.newDoor({ name: 'Drzwi', width: d.w, height: 2050, thickness: 40, hingeCount: 0, materialId: d.mat || 'm-white18', grain: 0, edgeBanding: { top: true, bottom: true, left: true, right: true } });
      door.transform = { x: d.x, y: 1025, z: d.z, rx: 0, ry: d.ry || 0, rz: 0 };
      store.state.elements.push(door);
    });
    MIESZKANIE_FURNISH.forEach((f) => {
      if (f.dec) placeDecoration(f.dec, f.x, f.z, f.ry || 0, f.y || 0, f);
      else if (f.cabinet) cabinet.placeCabinetConfig(f.cabinet, { x: f.x, z: f.z, y: f.y || 0, ry: f.ry || 0, material: f.material, openDoors: f.openDoors });
      else placeFurniture(f.kind, f.x, f.z, f.ry || 0, f.material, f.y, f.overrides);
    });
    store.setSelectedId(null);
    store.setMultiSelect([]);
  } else if (preset) {
    store.setRoom({ width: preset.w, height: preset.h, depth: preset.d });
    store.setSlope(preset.slope || 0);
    store.setSlopeAngle(preset.slopeAngle || 40);
    const stl = SAMPLE_STYLE[preset.name] || { wall: '#e9e3d6', floor: '#b07a45', type: 'planks' };
    store.setWallBand(stl.band || { enabled: false, height: 1200, color: '#a8c8d8' });
    store.setWallColor(stl.wall);
    store.setFloorColor(stl.floor);
    store.setFloorType(stl.type);
    store.state.elements = [];
    store.state.groups = [];
    store.state.hardware = [];
    store.clearOpenings();
    store.clearPlanWalls();
    store.setPlanStairs([]);
    store.setPlanLabels([{ x: 0, z: 0, name: preset.name }]);
    kitchen.setKitchenRun(ROOM_KITCHEN_RUN[preset.name] || null);
    (ROOM_OPENINGS[preset.name] || []).forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w));
    (ROOM_FURNISH[preset.name] || []).forEach((f) => {
      if (f.kitchenRun) kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
      else if (f.dec) placeDecoration(f.dec, f.x, f.z, f.ry || 0, f.y || 0, f);
      else if (f.cabinet) cabinet.placeCabinetConfig(f.cabinet, { x: f.x, z: f.z, y: f.y || 0, ry: f.ry || 0, material: f.material, openDoors: f.openDoors });
      else placeFurniture(f.kind, f.x, f.z, f.ry || 0, f.material, f.y, f.overrides);
    });
    store.setSelectedId(null);
    store.setMultiSelect([]);
  }
  scene.updateGrid();
  scene.updateRoom();
  scene.buildScene();
  scene.applyHighlight();
  scene.frameRoom({ zoom: 0.84 });
  let frames = 0, idle = 0;
  const t0 = performance.now();
  function loop() {
    requestAnimationFrame(loop);
    scene.controls.update();
    scene.updateRoomVisibility();
    scene.renderFrame();
    frames++;
    window.__roomIconFrames = frames;
    if (scene.modelsLoading()) idle = 0; else idle++;
    if (frames > 5 && (idle > 10 || performance.now() - t0 > 25000)) window.__roomIconReady = true;
  }
  loop();
}

function hideSplash() {
  if (typeof window.__hideSplash === 'function') { try { window.__hideSplash(); } catch (e) {} }
}
function scheduleHideSplash() {
  const raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame : (f) => setTimeout(f, 16);
  raf(() => raf(() => setTimeout(hideSplash, 60)));
}
function boot() {
  const params = new URLSearchParams(location.search);
  const roomIconSlug = params.get('room-icon');
  if (roomIconSlug && (roomIconSlug === 'mieszkanie' || Object.keys(ROOM_IMAGES).some((k) => ROOM_IMAGES[k] === roomIconSlug))) { bootRoomIcon(roomIconSlug); scheduleHideSplash(); return; }
  const iconKind = params.get('icon');
  if (iconKind && (templates.PARAM_DEFS[iconKind] || decorations.decorationById(iconKind))) { bootIcon(iconKind); scheduleHideSplash(); return; }
  store.setState(store.emptyState(i18n.t('project.name')));
  scene.initThree();
  // ?render=1 — warianty render dekoracji od razu (eksport do Blendera: export-room.mjs).
  const renderModelsUrl = params.get('render') === '1';
  if (renderModelsUrl) scene.setRenderModels(true);
  scene.loadModels(decorations.modelFilenames(renderModelsUrl));
  renderDecorations();
  bindEvents();
  kitchen.initKitchen();
  wardrobe.initWardrobe();
  cabinet.initCabinet();
  elevations.initElevations();
  bindVRButton();
  bindARButton();
  $('lang-select').value = i18n.getLang();
  i18n.applyI18n();
  analytics.initAnalytics();
  $('room-w').value = store.room.width || '';
  $('room-h').value = store.room.height || '';
  $('room-d').value = store.room.depth || '';
  $('room-show').checked = !!store.showRoom;
  $('baseboard-enabled').checked = !!store.baseboard.enabled;
  $('baseboard-height').value = store.baseboard.height || 80;
  $('baseboard-color').value = store.baseboard.color || '#e8e2d6';
  syncCeilingLightUI();
  scene.updateRoom();
  scene.frameRoom();
  $('sun-enabled').checked = store.sun.enabled !== false;
  $('sun-north').value = store.sun.north || 0;
  $('sun-hour').value = store.sun.hour != null ? store.sun.hour : 12;
  populateSunDate(store.sun.day || 172);
  scene.updateSun();
  syncLampBrightnessUI();
  afterStateChange();
  preloadHingeModels().then(() => afterStateChange()).catch(() => {});
  store.setUser(store.token, store.username);
  if (!store.DEMO && store.token) { api.api('/api/me').then((r) => store.setUser(store.token, r.username)).catch(() => store.setUser(null, null)); }
  function loop() { requestAnimationFrame(loop); if ((vr && vr.isActive()) || (ar && ar.isActive())) return; scene.controls.update(); scene.updateAnimations(); scene.updateRoomVisibility(); updateSelToolbar(); statsTick(); scene.renderFrame(); }
  loop();
  scheduleHideSplash();
}

store.hooks.afterStateChange = afterStateChange;
store.hooks.refreshProps = props.refreshProps;
store.hooks.draftSoon = saveDraftSoon;
store.hooks.deleteSelected = deleteSelected;
store.hooks.ungroup = ungroup;
store.hooks.deleteAssembly = deleteAssembly;
store.hooks.detachAssembly = detachAssembly;
store.hooks.openKitchen = () => kitchen.openKitchen();
store.hooks.openWardrobeGroup = (gid) => wardrobe.openWardrobeForGroup(gid);
store.hooks.openCabinetGroup = (gid) => cabinet.openCabinetForGroup(gid);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
boot();
hints.initHints();
