import * as store from './js/store.js';
import * as scene from './js/scene.js';
import * as interaction from './js/interaction.js';
import * as props from './js/props.js';
import * as templates from './js/templates.js';
import * as templatePicker from './js/template-picker.js';
import * as moduleLibrary from './js/module-library.js';
import * as decorations from './js/decorations.js';
import * as windowTypes from './js/window-types.js';
import * as planOpenings from './js/plan-openings.js';
import * as planUI from './js/plan-ui.js';
import * as bom from './js/bom.js';
import * as pricing from './js/pricing.js';
import * as cut from './js/cut.js';
import * as shopping from './js/shopping.js';
import * as marketCard from './js/market-card.js';
import * as quote from './js/quote.js';
import * as production from './js/production.js';
import * as productionPackage from './js/production-package.js';
import * as measurement from './js/measurement.js';
import * as versioning from './js/versioning.js';
import * as api from './js/api.js';
import * as ui from './js/ui.js';
import * as floatMenu from './js/float-menu.js';
import * as materialPicker from './js/material-picker.js';
import * as modePanels from './js/mode-panels.js';
import * as drc from './js/drc.js';
import * as i18n from './js/i18n.js';
import * as floorLib from './js/floor-library.js';
import * as analytics from './js/analytics.js';
import * as xrModeBar from './js/xr-mode-bar.js';
import * as tvMode from './js/tv-mode.js';
import { walkEventCode } from './js/walk-mode.js';
import * as navBack from './js/nav-back.js';
import * as orderForm from './js/order-form.js';
import * as feedback from './js/feedback.js';
import * as perfAuto from './js/perf-auto.js';
import { parseDemoParams, demoSlugForName, buildDemoUrl } from './js/demo-link.js';
import { parseShareId, parseShareManifest, shareManifestUrl, shareAssetUrl } from './js/share-manifest.js';
import { showBusy, hideBusy } from './js/busy.js';
import { withLightBusy, LIGHT_BUSY_DEBOUNCE } from './js/light-busy.js';
import { preloadHingeModels } from './js/hinge.js';
import { applyRoomIconCamera } from './js/room-icon-camera.js'; // S311: wspólny kadr miniaturek pokoi
import { normalizeTileBand, tileStyleById, BAND_WALL_KEYS, bandWallSelection, bandBottomMm, applyBandForm, normalizeBandType, DEFAULT_LAMEL_COLOR } from './js/element-catalog.js';
import * as THREE from 'three';
import * as hints from './js/hints.js';
import { SLIDING_SYSTEMS } from './js/sliding-systems.js';
import * as nlp from './js/nlp.js';
import * as nlpGeometry from './js/nlp-geometry.js';
import * as llmBrowser from './js/llm-browser.js';
// photo-quote i ai-designer ladowane leniwie w ./js/ai-designer-glue.js.
let designerPresetLoader = null;
let designerRestoreUi = null;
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
// S272: VR/AR sa trybami w pasku trybow (segmenty .mode-xr-btn), bez pozycji w menu Pomoc.
async function enterVrMode() {
  try { await ensureVR(); } catch (err) { alert(i18n.t('vr.loadError')); return false; }
  try { return await vr.enterVR(); } catch (err) { console.warn('VR:', err); alert(i18n.t('vr.unsupported')); return false; }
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
// S272: "Montuj w AR" = tryb Pokoj w AR. Z zaznaczonym meblem AR startuje montaz krok po kroku
// (dawniej #btn-ar-assembly w menu Pomoc); bez zaznaczenia - widok pokoju w AR 1:1.
function arWantsAssembly() { return xrModeBar.arEntryMode({ workMode: store.workMode, selectedId: store.selectedId }) === 'assembly'; }
async function enterArMode() {
  try { await ensureAR(); } catch (err) { alert(i18n.t('ar.loadError')); return false; }
  try { return arWantsAssembly() ? await ar.enterAssemblyAR() : await ar.enterAR(); }
  catch (err) { console.warn('AR:', err); alert(i18n.t('ar.unsupported')); return false; }
}
// S272: podpowiedz segmentu AR zalezy od trybu - w Pokoju z zaznaczonym meblem to montaz (Montuj w AR).
function syncXrBarLabels() {
  const arKeys = xrModeBar.arLabelKeys(arWantsAssembly());
  document.querySelectorAll('.mode-xr-btn').forEach((b) => {
    const kind = b.dataset ? b.dataset.xr : '';
    if (kind !== 'vr' && kind !== 'ar') return;
    const labelKey = kind === 'vr' ? 'vr.enter' : arKeys.label;
    const titleKey = kind === 'vr' ? 'vr.enter' : arKeys.title;
    b.setAttribute('data-i18n-aria-label', labelKey);
    b.setAttribute('data-i18n-title', titleKey);
    b.setAttribute('aria-label', i18n.t(labelKey));
    b.title = i18n.t(titleKey);
  });
}
// S246/S272: segmenty VR/AR w pasku trybow — pokazujemy tylko, gdy urzadzenie wspiera WebXR.
// S246b: VR tylko na goglach, AR na telefonach. Klikniecie wola enterVrMode / enterArMode (lazy import vr.js/ar.js + sesja XR).
function initXrModeButtons() {
  const secure = typeof window !== 'undefined' && typeof window.isSecureContext !== 'undefined' ? !!window.isSecureContext : true;
  syncXrBarLabels();
  return xrModeBar.initXrModeBar({
    document,
    navigator: secure && typeof navigator !== 'undefined' ? navigator : null,
    secure,
    onEnter: (kind) => { if (kind === 'vr') enterVrMode(); else if (kind === 'ar') enterArMode(); },
  });
}
import { initWardrobeWizard } from './js/wardrobe-wizard.js';
import * as profiles from './js/profiles.js';
import * as kitchen from './js/kitchen.js';
import { bindLongPressCtxMenu } from './js/mobile-long-press.js';
import { buildKuchniaU } from './js/demo-kuchnia-u.js';
import { buildKuchniaSzawlowa, KUCHNIA_SZAWLOWA_ROOM, kuchniaSzawlowaStyle } from './js/demo-kuchnia-szawlowa.js'; // S244 // S241 TYMCZASOWY PRZYKŁAD (kuchnia w U — do usunięcia)
import * as wardrobe from './js/wardrobe.js';
import * as cabinet from './js/cabinet.js';
import * as ctxMenu from './js/ctx-menu.js';
import * as elevations from './js/plan-elevations.js';
import * as selectionDelete from './js/selection-delete.js';
import * as furnitureDetail from './js/furniture-detail.js';
import { createAiPanel } from './js/ai-panel.js';
import { createAiDesignerGlue } from './js/ai-designer-glue.js';
import { bytesToBase64, downloadPngBase64, openTechDraw, saveShotPNG, toggleStats, statsTick } from './js/capture-tools.js';
import { collectRenderPost, initRenderPost } from './js/render-post.js';
import { dayOfYear, fillSunDays, populateSunDate } from './js/sun-date.js';
import { showHelp, parseKV, AXIS_MODES, applyAxisLockUI, applyViewUI, applyGridUI, applyLayerUI, tf, stripQuotesLocal } from './js/ui-controls.js';
import { createClipboard } from './js/clipboard.js';
import { createConnections } from './js/connections.js';
import { createElementActions } from './js/element-actions.js';
import { createDraft } from './js/draft.js';
import { syncLampBrightnessUI, syncCeilingLightUI, updateSideBadges } from './js/status-ui.js';
import { updateSelToolbar } from './js/sel-toolbar.js';
import { selectionMoveIds, translateSelection, rotateSelectionBy, elementBoxFor, boxForIds, collectSceneBoxes, currentVisualFacingDeg, selectTargetByQuery } from './js/ai-selection.js';

const $ = store.$;
const aiChat = { messages: [], lastTarget: null, lastMoveDir: null };
const IS_ANDROID = /Android/i.test(navigator.userAgent || '');
// S249: tryb telewizora (Samsung Tizen) — UA SmartTV/Tizen/SamsungBrowser + brak hover albo ?tv=1 / ?telewizor=1.
const TV_MODE = tvMode.detectTvMode({
  search: (typeof location !== 'undefined' ? location.search : ''),
  userAgent: (typeof navigator !== 'undefined' ? navigator.userAgent : ''),
  hoverNone: (typeof window !== 'undefined' && typeof window.matchMedia === 'function') ? window.matchMedia('(hover: none)').matches : true
});
if (TV_MODE && document.body) document.body.classList.add('tv-mode');

// S145: tryb Mebel — izolacja zaznaczonego mebla (ten sam mechanizm scene.isolateElements co w AR).
let mebelHintTimer = null;
function showMebelHint() {
  const el = $('toast');
  if (!el) return;
  el.textContent = i18n.t('mebel.isolateHint');
  el.classList.remove('hidden');
  clearTimeout(mebelHintTimer);
  mebelHintTimer = setTimeout(() => el.classList.add('hidden'), 2800);
}
const mebelIsolation = modePanels.createMebelIsolation({
  scene,
  getSelection: () => ({ selectedId: store.selectedId, multiSelect: store.multiSelect, pickedGroup: store.pickedGroup }),
  getElements: () => (store.state && store.state.elements) || [],
  getMode: () => store.workMode,
  onNoSelection: showMebelHint
});
window.addEventListener('stolarz-xr-restored', () => {
  if (store.workMode === 'construction') mebelIsolation.reapply();
});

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
  const h = window.innerHeight || 800;
  const mobile = w <= 820 || (touch && /Android|iPhone|iPad|iPod|Mobile/i.test(ua)) || (touch && w <= 960 && h <= 500);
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

// S168: pola liczbowe na telefonie dostają klawiaturę numeryczną (decimal) także w treści generowanej dynamicznie.
function ensureNumericInputs(root) {
  const list = [];
  if (root && root.nodeType === 1 && root.matches && root.matches('input[type="number"]')) list.push(root);
  if (root && root.querySelectorAll) list.push(...root.querySelectorAll('input[type="number"]'));
  for (const el of list) {
    if (!el.hasAttribute('inputmode')) el.setAttribute('inputmode', 'decimal');
    if (!el.hasAttribute('enterkeyhint')) el.setAttribute('enterkeyhint', 'done');
  }
}
ensureNumericInputs(document);
if (typeof MutationObserver !== 'undefined' && document.body) {
  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1) ensureNumericInputs(n);
  }).observe(document.body, { childList: true, subtree: true });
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
import { groupRoomPresets, groupForExtra } from './js/room-groups.js'; // S260: pogrupowane przyklady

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
    ['art', 'frame', 'matte', 'color', 'image', 'imageAspect', 'lightOn', 'open', 'curtainOpen', 'sinkType', 'sinkColor', 'sinkDrainSide', 'faucetType', 'faucetColor', 'faucetMount', 'catWalk', 'catWalkArea', 'tvNews'].forEach((k) => { if (over[k] !== undefined) el[k] = over[k]; });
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
    if (dec.grilleType) pel.grilleType = dec.grilleType;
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
  (ROOM_OPENINGS[name] || []).forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w, o)); // S198: przekaż winType itd.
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
const draftOps = createDraft({ afterStateChange: () => afterStateChange(), closeFileMenu: () => closeFileMenu() });
const { refreshDraftButton, saveDraftSoon, renderDraftHistory } = draftOps;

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
  updateSideBadges();
  props.refreshProps();
  if ($('floor-lib')) syncFloorUI();
  const kbr = $('btn-kitchen-resume');
  if (kbr) kbr.classList.toggle('hidden', !(store.state && store.state.kitchenRun && Array.isArray(store.state.kitchenRun.items) && store.state.kitchenRun.items.length));
  store.updateUndoButtons();
  if (store.state && store.state.versioning && store.state.versioning.status === 'approved' && typeof store.hooks.checkVersionEdit === 'function') store.hooks.checkVersionEdit();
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
  // Rolety/żaluzje (S148): od razu dopasuj do okna na ścianie z widoku kamery (zamiast stawiać na podłodze).
  if (decorations.isCoverElement(el) && store.room && store.room.width > 0) {
    const spot = (scene.pickWallHangSpot ? scene.pickWallHangSpot() : null) || { wall: 'back', along: 0 };
    const room = store.room;
    const px = (spot.wall === 'left' || spot.wall === 'right') ? (spot.wall === 'left' ? -room.width / 2 : room.width / 2) : spot.along;
    const pz = (spot.wall === 'front' || spot.wall === 'back') ? (spot.wall === 'back' ? -room.depth / 2 : room.depth / 2) : spot.along;
    const cand = decorations.coverWindowForPoint(room, store.openings, px, pz, { wall: spot.wall }) || decorations.coverWindowForPoint(room, store.openings, px, pz, {});
    if (cand) {
      const fit = decorations.fitCoverToOpening(room, cand.opening, { depth: el.depth });
      if (fit) decorations.applyCoverFit(el, fit);
    }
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

const connectionOps = createConnections({ afterStateChange: () => afterStateChange() });
const { groupSelected, connectSelected, doConnect, touching, connectionsBetween } = connectionOps;

const clipboardOps = createClipboard({ afterStateChange: () => afterStateChange() });
const { captureSelection, pasteSelection, copySelection, pasteSelectionAction, duplicateSelected, cloneInPlace, collectSceneClone } = clipboardOps;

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

const elementActions = createElementActions({ afterStateChange: () => afterStateChange() });
const { deleteSelected, removeConnectionsFor, ungroup, deleteAssembly, deleteGroupAll, detachAssembly, addHardware } = elementActions;





let renderModeApply = null;
let renderAutoChoice = false; // S261: true gdy tryb wybrany automatycznie (Auto)
const RENDER_LABEL_KEY = {
  'normal': 'render.normal', 'fast': 'render.fast', 'hdri': 'render.hdri', 'photo': 'render.photo',
  'ray-fast': 'render.rayFast', 'ray-fast-denoise': 'render.rayFastDenoise',
  'ray-smooth': 'render.raySmooth', 'ray-smooth-denoise': 'render.raySmoothDenoise',
  'ray-best': 'render.rayBest', 'ray-best-denoise': 'render.rayBestDenoise'
};
const RENDER_MODES = ['normal', 'fast', 'photo', 'hdri', 'ray-fast', 'ray-fast-denoise', 'ray-smooth', 'ray-smooth-denoise', 'ray-best', 'ray-best-denoise'];

function applyRenderUI(mode, opts) {
  const m = RENDER_MODES.indexOf(mode) >= 0 ? mode : 'normal';
  const lb = $('render-label');
  if (lb) lb.textContent = i18n.t(RENDER_LABEL_KEY[m] || 'render.normal');
  const ic = $('render-icon');
  if (ic) ic.textContent = m === 'fast' ? '⚡' : (m.indexOf('ray') === 0 ? '✦' : (m === 'photo' ? '◉' : (m === 'hdri' ? '🌅' : '◐')));
  const rb = $('render-btn');
  if (rb) rb.title = i18n.t('render.title') + ': ' + i18n.t(RENDER_LABEL_KEY[m] || 'render.normal');
  const menu = $('render-menu');
  if (menu) menu.querySelectorAll('button[data-render]').forEach((b) => {
    if (b.dataset.render === 'auto') { b.classList.toggle('active', !!renderAutoChoice); return; }
    b.classList.toggle('active', !renderAutoChoice && b.dataset.render === m);
  });
  const rayItem = $('render-ray-item');
  if (rayItem) rayItem.classList.toggle('active', m.indexOf('ray') === 0);
  if (renderModeApply && !(opts && opts.skipApply)) renderModeApply(m);
  return m;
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
    withLightBusy(() => scene.updateSunSteps(), { key: 'sun', heavy: true });
    return 'słońce: ' + s.hour + ':00, północ ' + s.north + '°' + (s.enabled ? '' : ' (wył.)');
  }

  if (cmd === 'ceiling') {
    const cl = Object.assign({ enabled: false, variant: 'perimeter', color: 'warm', brightness: 75 }, store.ceilingLight || {});
    if (!args.length) return 'oświetlenie sufitowe: ' + (cl.enabled ? 'wł.' : 'wył.') + ', ' + cl.variant + ', ' + cl.color + ', ' + cl.brightness + '% (ceiling on|off [cove] [warm|white] [0-100])';
    args.forEach((a) => {
      const v = String(a).toLowerCase();
      if (v === 'on' || v === 'włącz' || v === 'wlacz') cl.enabled = true;
      else if (v === 'off' || v === 'wyłącz' || v === 'wylacz') cl.enabled = false;
      else if (v === 'perimeter' || v === 'obwodowe' || v === 'obwod' || v === 'cove' || v === 'karnisz' || v === 'line' || v === 'linia') cl.variant = 'perimeter';
      else if (v === 'warm' || v === 'ciepłe' || v === 'cieple') cl.color = 'warm';
      else if (v === 'white' || v === 'białe' || v === 'biale') cl.color = 'white';
      else if (isFinite(Number(v))) cl.brightness = Math.max(0, Math.min(100, Number(v)));
    });
    store.setCeilingLight(cl);
    syncCeilingLightUI();
    withLightBusy(() => scene.updateRoomSteps(), { key: 'ceiling', heavy: true });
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
    const wrap = document.createElement('div');
    wrap.className = 'tpl-card-wrap';
    const b = document.createElement('button');
    b.type = 'button';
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
    // S227: gwiazda ☆/★ — tylko ulubione, bez dodawania mebla.
    const fav = document.createElement('button');
    fav.type = 'button';
    fav.className = 'tpl-fav';
    const paintFav = () => {
      const on = templatePicker.isFavorite(t.kind);
      fav.innerHTML = on
        ? '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 2.4l2.95 6.05 6.65.93-4.82 4.67 1.15 6.6L12 17.5l-5.93 3.15 1.15-6.6L2.4 9.38l6.65-.93L12 2.4z" fill="currentColor"/></svg>'
        : '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 2.4l2.95 6.05 6.65.93-4.82 4.67 1.15 6.6L12 17.5l-5.93 3.15 1.15-6.6L2.4 9.38l6.65-.93L12 2.4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
      fav.classList.toggle('active', on);
      fav.setAttribute('aria-pressed', on ? 'true' : 'false');
      const tip = i18n.t(on ? 'tpl.fav.remove' : 'tpl.fav.add');
      fav.title = tip;
      fav.setAttribute('aria-label', tip);
    };
    paintFav();
    fav.onclick = (ev) => {
      if (ev) { ev.preventDefault(); ev.stopPropagation(); }
      templatePicker.toggleFavorite(t.kind);
      const body = grid.closest ? grid.closest('.dialog-body') : null;
      const top = body ? body.scrollTop : 0;
      renderTemplates().then(() => { if (body) body.scrollTop = top; });
    };
    wrap.appendChild(b);
    wrap.appendChild(fav);
    return wrap;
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
  // S227: sekcje „Ulubione” i „Ostatnio używane” na górze listy (z localStorage).
  const top = templatePicker.topSections({ allowed: (k) => { const t = templates.getTemplate(k); return !!t && matches(t); } });
  top.forEach((sec0) => {
    const sec = document.createElement('div');
    sec.className = 'tpl-cat tpl-cat-fav';
    sec.dataset.cat = sec0.key;
    const h = document.createElement('div');
    h.className = 'tpl-cat-title';
    h.textContent = i18n.t(sec0.key === 'favorites' ? 'tpl.favorites' : 'tpl.recents');
    const inner = document.createElement('div');
    inner.className = 'templates-grid';
    sec0.kinds.forEach((kind) => {
      const t = templates.getTemplate(kind);
      if (t) inner.appendChild(makeCard(t));
    });
    sec.appendChild(h);
    sec.appendChild(inner);
    grid.appendChild(sec);
  });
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
let ctxSwallowClick = false;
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
  menu.classList.remove('hidden');
  // S302: menu zawsze w calosci na ekranie (takze przy dlugim przytrzymaniu na dotyku przy krawedzi)
  const mw = menu.offsetWidth || 200, mh = menu.offsetHeight || 0;
  const mx = Math.max(8, Math.min(e.clientX, window.innerWidth - mw - 8));
  const my = Math.max(8, Math.min(e.clientY, window.innerHeight - mh - 8));
  menu.style.left = mx + 'px';
  menu.style.top = my + 'px';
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
  // S302/S304: telefon - dlugie przytrzymanie (0,5 s) mebla otwiera to samo menu kontekstowe co PPM.
  // S302: pierwszy klik po otwarciu (z puszczenia palca) jest zjadany w fazie przechwytywania,
  // zeby nie trafil w pozycje menu, ktora pojawila sie pod palcem.
  const swallowNextClick = () => {
    ctxSwallowClick = true;
    const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); document.removeEventListener('click', stop, true); ctxSwallowClick = false; };
    document.addEventListener('click', stop, true);
    setTimeout(() => { document.removeEventListener('click', stop, true); ctxSwallowClick = false; }, 1200);
  };
  bindLongPressCtxMenu(canvas, {
    isIgnored: () => scene.getView() === 'iso',
    pick: (e) => interaction.pick(e),
    hasEl: (id) => !!(store.getEl(id)),
    onLongPress: (x, y, elId) => {
      swallowNextClick();
      showCtxMenu({ clientX: x, clientY: y }, elId);
      try { if (navigator.vibrate) navigator.vibrate(15); } catch (er) {}
    }
  });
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
  document.addEventListener('click', (e) => {
    if (ctxSwallowClick && !menu.contains(e.target)) { ctxSwallowClick = false; return; } // S302: klik po dlugim przytrzymaniu
    if (!menu.classList.contains('hidden') && !menu.contains(e.target)) hideCtxMenu();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideCtxMenu(); });
}

// Kafelki (S133): zsynchronizuj kontrolki pasa płytek (panel Pomieszczenie) z store.wallBand.
function syncBandControls() {
  const wb = store.wallBand || {};
  const nb = normalizeTileBand(wb);
  if ($('band-enabled')) $('band-enabled').checked = !!wb.enabled;
  if ($('band-height')) $('band-height').value = wb.height || 1200;
  if ($('band-bottom')) $('band-bottom').value = bandBottomMm(wb);
  const wallsSel = bandWallSelection(wb);
  BAND_WALL_KEYS.forEach((k) => { const cb = $('band-wall-' + k); if (cb) cb.checked = wallsSel.indexOf(k) >= 0; });
  const bandOpts = $('band-options'); if (bandOpts) bandOpts.style.display = wb.enabled ? '' : 'none';
  if ($('band-color')) $('band-color').value = wb.color || tileStyleById(nb.style).color;
  if ($('band-type')) $('band-type').value = nb.bandType || 'tiles';
  if ($('tile-style')) $('tile-style').value = nb.style;
  if ($('tile-format')) $('tile-format').value = nb.format;
  if ($('tile-orient')) $('tile-orient').value = nb.orient;
  if ($('tile-bond')) $('tile-bond').value = nb.bond || 'stack';
  if ($('tile-grout')) $('tile-grout').value = nb.grout;
  // S239: przy lamelach ukryj/nadpisz ustawienia płytek (nie mają zastosowania).
  const isLamel = (nb.bandType || 'tiles') === 'lamel';
  ['tile-style', 'tile-format', 'tile-orient', 'tile-bond', 'tile-grout'].forEach((id) => { const el = $(id); if (el) el.disabled = isLamel; });
}

// --- S197: biblioteka podłóg (swatche w Pomieszczenie -> Wygląd) ---
let floorSwatchesBuilt = false;
function buildFloorSwatches() {
  const box = $('floor-lib');
  if (!box || floorSwatchesBuilt) return;
  const lang = i18n.getLang();
  let html = '';
  for (const grp of floorLib.GROUPS) {
    const list = floorLib.presetsInGroup(grp.id);
    if (!list.length) continue;
    html += '<div class="floor-group"><div class="floor-group-title">' + store.escapeHtml(i18n.t(grp.labelKey)) + '</div><div class="floor-grid">';
    for (const p of list) {
      const name = floorLib.presetName(p, lang);
      html += '<button type="button" class="floor-swatch" data-floor-preset="' + store.escapeHtml(p.id) + '" role="radio" aria-checked="false" title="' + store.escapeHtml(name) + '">' +
        '<span class="floor-swatch-thumb" data-floor-thumb="' + store.escapeHtml(p.id) + '"></span>' +
        '<span class="floor-swatch-name">' + store.escapeHtml(name) + '</span></button>';
    }
    html += '</div></div>';
  }
  html += '<div class="floor-group"><div class="floor-group-title">' + store.escapeHtml(i18n.t('floor.group.custom')) + '</div><div class="floor-grid">' +
    '<button type="button" class="floor-swatch floor-swatch-custom" data-floor-preset="custom" role="radio" aria-checked="false" title="' + store.escapeHtml(i18n.t('floor.custom')) + '">' +
    '<span class="floor-swatch-thumb" aria-hidden="true">🎨</span><span class="floor-swatch-name">' + store.escapeHtml(i18n.t('floor.custom')) + '</span></button></div></div>';
  box.innerHTML = html;
  box.querySelectorAll('[data-floor-thumb]').forEach((el) => {
    const p = floorLib.getPreset(el.getAttribute('data-floor-thumb'));
    if (!p) return;
    const cv = floorLib.swatchCanvas(p, 168);
    if (cv) { cv.style.width = '100%'; cv.style.height = '100%'; cv.style.display = 'block'; el.appendChild(cv); }
  });
  box.querySelectorAll('[data-floor-preset]').forEach((b) => {
    b.addEventListener('click', () => {
      const id = b.getAttribute('data-floor-preset');
      if (id === 'custom') {
        const wasCustom = store.floorPreset === 'custom';
        const cur = floorLib.resolvePreset({ preset: store.floorPreset, type: store.floorType, color: store.floorColor });
        store.setFloorCustomColor(wasCustom ? (store.floorColor || '#b07a45') : (cur.base || '#b07a45'));
        store.setFloorCustomType(wasCustom ? (store.floorType || 'planks') : floorLib.presetToFloorType(cur));
      } else {
        store.setFloorPreset(id);
      }
      scene.updateRoom();
      syncFloorUI();
      saveDraftSoon();
    });
  });
  floorSwatchesBuilt = true;
}
function refreshFloorLibraryLabels() {
  floorSwatchesBuilt = false;
  const box = $('floor-lib');
  if (box) box.innerHTML = '';
  buildFloorSwatches();
  syncFloorUI();
}
function syncFloorUI() {
  const box = $('floor-lib');
  if (!box) return;
  if (!floorSwatchesBuilt) buildFloorSwatches();
  const curPreset = floorLib.resolvePreset({ preset: store.floorPreset, type: store.floorType, color: store.floorColor });
  const isCustom = store.floorPreset === 'custom';
  const activeId = isCustom ? 'custom' : curPreset.id;
  box.querySelectorAll('[data-floor-preset]').forEach((b) => {
    const on = b.getAttribute('data-floor-preset') === activeId;
    b.classList.toggle('selected', on);
    b.setAttribute('aria-checked', on ? 'true' : 'false');
  });
  const nameEl = $('floor-current-name');
  if (nameEl) nameEl.textContent = floorLib.presetName(curPreset, i18n.getLang());
  const custom = $('floor-custom');
  if (custom) custom.classList.toggle('hidden', !isCustom);
  const fc = $('floor-color'); if (fc) fc.value = store.floorColor || '#b07a45';
  const ft = $('floor-type'); if (ft) ft.value = store.floorType || 'planks';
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
  // S185: jedna sekcja "Dodaj element" — szablony, biblioteka i dekoracje widoczne od razu (bez zakładek).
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
  // S254: tryb renderowania zostaje w pasku (obok Widoku) — nie przenosimy go do arkusza Wiecej.
  const moreNodes = ['tool-group', 'assist-wrap', 'grid-wrap', 'layer-wrap', 'btn-daynight', 'btn-cinema', 'btn-shot-png', 'plan-file-wrap', 'plan-opts-wrap']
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
  // S245: FAB "+ Dodaj" (mobile) i skroty w arkuszu "Wiecej narzedzi" (Elementy / Wlasciwosci / Zapisz).
  if ($('fab-add')) $('fab-add').onclick = () => { const lp = $('left'); if (lp) lp.scrollTop = 0; togglePanel('left'); };
  if ($('mm-panel-left')) $('mm-panel-left').onclick = () => { closeMobileMore(); const lp = $('left'); if (lp) lp.scrollTop = 0; togglePanel('left'); };
  if ($('mm-panel-right')) $('mm-panel-right').onclick = () => { closeMobileMore(); togglePanel('right'); };
  if ($('mm-save')) $('mm-save').onclick = () => { closeMobileMore(); if ($('btn-save')) $('btn-save').click(); };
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
      if (gb) { e.preventDefault(); if (gb.classList.contains('profile-hidden')) return; if (gb.dataset.fmGroup === 'workshop') { const wb = $('btn-workshop'); if (wb) { wb.click(); return; } } fmShowView(gb.dataset.fmGroup); return; }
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
  // S189: Lista części — KPI + zakładki Płyty / Okucia / Łączenia / Wycena.
  const BOM_TABS = ['plyty', 'okucia', 'laczenia', 'wycena'];
  let bomActiveTab = 'plyty';
  let bomJointFilter = 'all';
  try { const bt = localStorage.getItem('stolarz_bom_tab'); if (bt && BOM_TABS.indexOf(bt) >= 0) bomActiveTab = bt; } catch (e) {}
  const setBomTab = (tab) => {
    bomActiveTab = BOM_TABS.indexOf(tab) >= 0 ? tab : 'plyty';
    document.querySelectorAll('#bom-tabs [data-bom-tab]').forEach((b) => {
      const on = b.dataset.bomTab === bomActiveTab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('#overlay-bom [data-bom-panel]').forEach((p) => {
      p.classList.toggle('hidden', p.dataset.bomPanel !== bomActiveTab);
    });
    try { localStorage.setItem('stolarz_bom_tab', bomActiveTab); } catch (e) {}
  };
  const openBomRowEditor = (tr) => {
    if (!tr || tr.classList.contains('bom-row-edit')) return;
    const el = store.getEl ? store.getEl(tr.dataset.elId) : null;
    if (!el) return;
    const eb = el.edgeBanding || {};
    const mats = (store.state && store.state.materials) || [];
    const esc = store.escapeHtml;
    const mOpts = mats.map((m) => '<option value="' + esc(m.id) + '"' + (m.id === el.materialId ? ' selected' : '') + '>' + esc(m.name) + '</option>').join('');
    const edgeBox = [['top', 'p.edge.top'], ['bottom', 'p.edge.bottom'], ['left', 'p.edge.left'], ['right', 'p.edge.right']].map(([k, lk]) => '<label class="bom-edit-edge"><input type="checkbox" data-edit-edge="' + k + '"' + (eb[k] ? ' checked' : '') + '> ' + i18n.t(lk) + '</label>').join('');
    tr.classList.add('bom-row-edit');
    tr.innerHTML = '<td colspan="6"><div class="bom-edit-card"><b>' + i18n.t('bom.editTitle') + ' — ' + esc(el.name || '') + '</b>' +
      '<div class="bom-edit-fields">' +
      '<label>' + i18n.t('p.width') + '<input type="number" id="bom-edit-w" value="' + (el.width || 0) + '" min="1" inputmode="decimal" enterkeyhint="done"></label>' +
      '<label>' + i18n.t('p.height') + '<input type="number" id="bom-edit-h" value="' + (el.height || 0) + '" min="1" inputmode="decimal" enterkeyhint="done"></label>' +
      '<label>' + i18n.t('p.thickness') + '<input type="number" id="bom-edit-t" value="' + (el.thickness || 0) + '" min="1" inputmode="decimal" enterkeyhint="done"></label>' +
      '<label>' + i18n.t('p.material') + '<select id="bom-edit-mat">' + mOpts + '</select></label>' +
      '</div><div class="bom-edit-edges">' + edgeBox + '</div>' +
      '<div class="bom-edit-actions"><button type="button" class="bom-edit-save">' + i18n.t('bom.save') + '</button><button type="button" class="bom-edit-cancel">' + i18n.t('bom.cancel') + '</button></div></div></td>';
  };
  const renderBomJoints = () => {
    const scope = bomScope();
    const stats = bom.bomConnectionFilters(scope);
    const wrap = $('bom-joint-filters');
    if (wrap) {
      let h = '<button type="button" class="bom-chip-btn' + (bomJointFilter === 'all' ? ' active' : '') + '" data-joint-filter="all">' + i18n.t('bom.joint.all') + '</button>';
      stats.keys.forEach((k) => {
        h += '<button type="button" class="bom-chip-btn' + (bomJointFilter === k ? ' active' : '') + '" data-joint-filter="' + store.escapeHtml(k) + '">' + i18n.t(stats.labels[k] || ('hw.' + k)) + '</button>';
      });
      wrap.innerHTML = h;
    }
    if ($('bom-joints-content')) $('bom-joints-content').innerHTML = bom.bomConnectionsHTML(scope, bomJointFilter);
    if ($('bom-joint-count')) $('bom-joint-count').textContent = bom.bomJointCountHTML(scope, bomJointFilter);
  };
  const renderBOM = () => {
    const ps = bom.getPricingSettings();
    if ($('price-margin')) $('price-margin').value = ps.marginPct;
    if ($('price-discount')) $('price-discount').value = ps.discountPct;
    if ($('price-vat')) $('price-vat').value = ps.vatPct;
    const scope = bomScope();
    if (scope) {
      const ids = store.scopeIds(scope);
      if (!ids || !ids.size) {
        ['bom-kpis', 'bom-content', 'bom-fittings-content', 'bom-joints-content', 'bom-price-content'].forEach((id) => { if ($(id)) $(id).innerHTML = ''; });
        if ($('bom-content')) $('bom-content').innerHTML = '<p class="bom-empty">' + i18n.t('bom.noSel') + '</p>';
        return;
      }
    }
    if ($('bom-kpis')) $('bom-kpis').innerHTML = bom.bomKpisHTML(scope);
    if ($('bom-content')) $('bom-content').innerHTML = bom.bomPartsTableHTML($('bom-group') && $('bom-group').checked, scope);
    if ($('bom-fittings-content')) $('bom-fittings-content').innerHTML = bom.bomFittingsHTML(scope);
    renderBomJoints();
    if ($('bom-price-content')) $('bom-price-content').innerHTML = bom.bomPricingCardHTML(scope);
    const s = bom.bomSummary(scope);
    if ($('bom-cnt-parts')) $('bom-cnt-parts').textContent = String(s.parts);
    if ($('bom-cnt-fittings')) $('bom-cnt-fittings').textContent = String(Math.round(s.fitQty));
    if ($('bom-cnt-joints')) $('bom-cnt-joints').textContent = String(s.pairs);
    if ($('bom-cnt-price')) $('bom-cnt-price').textContent = (Math.round(s.gross) || 0).toLocaleString('pl-PL') + ' zł';
    if ($('bom-scope-pill')) $('bom-scope-pill').textContent = (scope === 'selection' ? i18n.t('bom.scopeSelection') : i18n.t('bom.scopeAll')) + ((store.state && store.state.name) ? ' · ' + store.state.name : '');
  };
  const bomBodyEl = document.querySelector('#overlay-bom .dialog-body');
  if (bomBodyEl) bomBodyEl.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('[data-bom-tab]');
    if (tabBtn) { setBomTab(tabBtn.dataset.bomTab); return; }
    const filterBtn = e.target.closest('[data-joint-filter]');
    if (filterBtn) { bomJointFilter = filterBtn.dataset.jointFilter || 'all'; renderBomJoints(); return; }
    const j3d = e.target.closest('[data-joint-el]');
    if (j3d) {
      const id = j3d.dataset.jointEl;
      if (id && store.getEl(id)) {
        $('overlay-bom').classList.add('hidden');
        store.setMultiSelect([]);
        store.setSelectedId(id);
        scene.setSelected(id);
        if (scene.focusElement) scene.focusElement(id);
      }
      return;
    }
    const cancel = e.target.closest('.bom-edit-cancel');
    if (cancel) { renderBOM(); return; }
    const save = e.target.closest('.bom-edit-save');
    if (save) {
      if (store.isReadOnly && store.isReadOnly()) return;
      const tr = save.closest('tr');
      const el = tr ? store.getEl(tr.dataset.elId) : null;
      if (el) {
        const w = Number(($('bom-edit-w') || {}).value), h = Number(($('bom-edit-h') || {}).value), t = Number(($('bom-edit-t') || {}).value);
        const matId = ($('bom-edit-mat') || {}).value;
        if (w > 0 && h > 0 && t > 0) {
          store.pushUndo('Edycja płyty');
          el.width = w; el.height = h; el.thickness = t;
          if (matId) el.materialId = matId;
          if (el.type === 'panel' || el.type === 'door') {
            const nb = {};
            tr.querySelectorAll('[data-edit-edge]').forEach((cb) => { if (cb.checked) nb[cb.dataset.editEdge] = true; });
            el.edgeBanding = nb;
          }
          afterStateChange();
        }
      }
      renderBOM();
      return;
    }
    const moreBtn = e.target.closest('#bom-more-btn');
    if (moreBtn) { const mm = $('bom-more-menu'); if (mm) mm.classList.toggle('hidden'); return; }
    const tr = e.target.closest('tr.bom-row[data-el-id]');
    if (tr && !e.target.closest('button, input, select')) {
      if (store.isReadOnly && store.isReadOnly()) return;
      if ($('bom-group') && $('bom-group').checked) return;
      openBomRowEditor(tr);
    }
  });
  document.addEventListener('click', (e) => {
    const mm = $('bom-more-menu');
    if (!mm || mm.classList.contains('hidden')) return;
    if (!e.target.closest('.bom-more')) mm.classList.add('hidden');
  });
  $('btn-bom').onclick = () => {
    if ($('bom-more-menu')) $('bom-more-menu').classList.add('hidden');
    renderBOM();
    setBomTab(bomActiveTab);
    $('overlay-bom').classList.remove('hidden');
  };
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
    refreshFloorLibraryLabels();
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
  // ---------- S195: paczka produkcyjna, karta pomiaru, wersjonowanie, read-only ----------
  const copyTextS195 = async (text) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch (e) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e) { return false; }
  };
  const toastS195 = (msg) => { const tEl = $('toast'); if (!tEl) return; tEl.textContent = msg; tEl.classList.remove('hidden'); clearTimeout(toastS195._t); toastS195._t = setTimeout(() => tEl.classList.add('hidden'), 2400); };
  const ensureVersioning = () => {
    if (!store.state) return null;
    return versioning.ensureMeta(store.state);
  };
  function updateVersionUI() {
    if (!store.state) return;
    const meta = versioning.ensureMeta(store.state);
    const esc = store.escapeHtml;
    // S257: badge usuniety z paska (wersja/status tylko w panelu „Wersja projektu” #overlay-version).
    const badge = $('version-badge');
    if (badge) {
      badge.textContent = versioning.versionLabel(meta);
      badge.className = 'version-badge ' + (meta.status === 'approved' ? 'approved' : 'draft');
      badge.title = i18n.t('ver.badgeTitle') + (meta.author ? ' · ' + meta.author : '') + (meta.hash ? ' · ' + meta.hash : '');
    }
    const metaEl = $('ver-meta');
    if (metaEl) {
      const row = (k, v, cls) => '<div class="ver-row"><span class="ver-k">' + esc(i18n.t(k)) + '</span><span class="ver-v ' + (cls || '') + '">' + esc(v == null || v === '' ? '—' : String(v)) + '</span></div>';
      let html = '';
      html += row('ver.version', 'v' + meta.version);
      html += row('ver.status', versioning.versionStatusLabel(meta), 'status-' + meta.status);
      html += row('ver.author', meta.author);
      html += row('ver.date', meta.updatedAt);
      html += row('ver.approvedAt', meta.approvedAt || '');
      html += row('ver.approvedBy', meta.approvedBy || '');
      html += row('ver.hash', meta.hash || '');
      metaEl.innerHTML = html;
    }
    const authorEl = $('ver-author');
    if (authorEl && document.activeElement !== authorEl) authorEl.value = meta.author || '';
    if (authorEl) authorEl.disabled = !!store.isReadOnly();
    if ($('ver-approve')) $('ver-approve').disabled = !!store.isReadOnly();
    const hist = $('ver-history');
    if (hist) {
      const hs = (meta.history || []).slice().reverse();
      if (!hs.length) hist.innerHTML = '<div class="ver-hist-empty">' + esc(i18n.t('ver.noHistory')) + '</div>';
      else hist.innerHTML = hs.map((h) => '<div class="ver-hist-row"><b>v' + esc(String(h.version)) + '</b><span>' + esc(h.author || '—') + ' · ' + esc(h.at || '') + (h.note ? ' · ' + esc(h.note) : '') + '</span><span class="vh-hash">' + esc(h.hash || '') + '</span></div>').join('');
    }
  }
  store.hooks.onEdit = (label) => {
    if (store.isReadOnly && store.isReadOnly()) return;
    if (!store.state) return;
    const res = versioning.noteEdit(store.state);
    if (res.changed) {
      if (typeof updateVersionUI === 'function') updateVersionUI();
      toastS195('v' + res.to + ' · ' + i18n.t('ver.statusDraft'));
    }
  };
  let versionCheckTimer = null;
  store.hooks.checkVersionEdit = () => {
    if (versionCheckTimer) clearTimeout(versionCheckTimer);
    versionCheckTimer = setTimeout(() => {
      versionCheckTimer = null;
      if (!store.state || (store.isReadOnly && store.isReadOnly())) return;
      const meta = store.state.versioning;
      if (!meta || meta.status !== 'approved') return;
      if (versioning.verifyVersion(store.state) === false) {
        const res = versioning.noteEdit(store.state);
        if (res.changed) {
          updateVersionUI();
          toastS195('v' + res.to + ' · ' + i18n.t('ver.statusDraft'));
        }
      }
    }, 250);
  };
  const openVersion = () => {
    if (!store.state) return;
    ensureVersioning();
    if ($('file-menu')) closeFileMenu();
    if ($('overlay-bom')) $('overlay-bom').classList.add('hidden');
    updateVersionUI();
    $('overlay-version').classList.remove('hidden');
  };
  const makeReadOnlyLink = async () => {
    if (!store.state) return;
    ensureVersioning();
    const data = store.serializeProject();
    const base = location.origin + location.pathname;
    const res = await versioning.buildReadOnlyUrl(base, data, { slug: versioning.projectSlug(store.state.name || 'projekt') });
    const out = $('ver-link-out');
    if (!res.ok) {
      const msg = i18n.t('ver.linkTooLong').replace('{len}', String(res.length)).replace('{max}', String(res.max));
      if (out) out.innerHTML = '<p class="hint">' + store.escapeHtml(msg) + '</p>';
      toastS195(msg);
      try { api.downloadProject(); } catch (e) {}
      return;
    }
    const copied = await copyTextS195(res.url);
    if (out) out.innerHTML = '<p class="hint">' + store.escapeHtml(copied ? i18n.t('ver.linkCopied') : i18n.t('demo.copyFailed')) + ' · ' + res.length + ' / ' + res.max + '</p><textarea readonly>' + store.escapeHtml(res.url) + '</textarea>';
    toastS195(i18n.t(copied ? 'ver.linkCopied' : 'demo.copyFailed'));
  };
  if ($('btn-version')) $('btn-version').onclick = openVersion;
  if ($('btn-readonly-link')) $('btn-readonly-link').onclick = async () => { openVersion(); await makeReadOnlyLink(); };
  if ($('ver-link')) $('ver-link').onclick = makeReadOnlyLink;
  if ($('ver-download')) $('ver-download').onclick = () => { if (store.isReadOnly && store.isReadOnly()) return; api.downloadProject(); };
  if ($('ver-author')) $('ver-author').onchange = () => {
    if (!store.state || (store.isReadOnly && store.isReadOnly())) return;
    const meta = ensureVersioning();
    meta.author = $('ver-author').value.trim();
    meta.updatedAt = new Date().toISOString();
    updateVersionUI();
    saveDraftSoon();
  };
  if ($('ver-approve')) $('ver-approve').onclick = () => {
    if (!store.state || (store.isReadOnly && store.isReadOnly())) return;
    const meta = ensureVersioning();
    const author = $('ver-author') ? $('ver-author').value.trim() : meta.author;
    meta.author = author;
    const res = versioning.approveVersion(store.state, { author });
    updateVersionUI();
    saveDraftSoon();
    toastS195(i18n.t(res.changed ? 'ver.approvedNow' : 'ver.statusApproved') + ' · v' + res.version);
  };

  // Paczka produkcyjna (ZIP)
  let packageBusy = false;
  const buildPackageAction = async () => {
    if (packageBusy) return;
    if (!store.state) return;
    const scope = bomScope();
    const b = bom.computeBOM(scope);
    if (!b.rows || !b.rows.length) { alert(i18n.t('pkg.empty')); return; }
    packageBusy = true;
    showBusy(i18n.t('pkg.building'), { delay: 0 });
    await new Promise((r) => setTimeout(r, 30));
    try {
      const res = await productionPackage.buildProductionPackage(scope, {
        project: store.state.name || '',
        date: new Date().toISOString().slice(0, 10),
        sheetMap: bomSheetMap(scope),
        bom: b,
        projectData: store.serializeProject(),
        measurement: store.state.measurement || null
      });
      store.download(res.fileName, res.bytes, 'application/zip');
      toastS195(i18n.t('pkg.done').replace('{n}', String(res.files.length)));
    } catch (err) {
      alert(i18n.t('pkg.error').replace('{msg}', (err && err.message) || String(err)));
    } finally {
      hideBusy();
      packageBusy = false;
    }
  };
  ['btn-package', 'btn-bom-package', 'btn-package-menu', 'prod-package'].forEach((id) => { const el = $(id); if (el) el.onclick = buildPackageAction; });

  // Karta pomiaru
  const getMeasurement = () => {
    if (!store.state) return measurement.emptyMeasurement();
    store.state.measurement = measurement.normalizeMeasurement(store.state.measurement);
    return store.state.measurement;
  };
  const renderMeasureForm = () => {
    const el = $('meas-content');
    if (!el) return;
    el.innerHTML = measurement.measurementFormHTML(getMeasurement(), { readonly: !!(store.isReadOnly && store.isReadOnly()) });
  };
  const openMeasure = () => {
    if (!store.state) return;
    if ($('overlay-bom')) $('overlay-bom').classList.add('hidden');
    if ($('file-menu')) closeFileMenu();
    renderMeasureForm();
    $('overlay-measure').classList.remove('hidden');
  };
  ['btn-measure', 'btn-bom-measure', 'btn-measure-menu'].forEach((id) => { const el = $(id); if (el) el.onclick = openMeasure; });
  if ($('meas-content')) {
    const applyMeas = (e) => {
      if (store.isReadOnly && store.isReadOnly()) return;
      const f = e.target && e.target.closest ? e.target.closest('[data-mfield]') : null;
      if (!f) return;
      store.state.measurement = measurement.setField(getMeasurement(), f.dataset.mfield, f.value);
      saveDraftSoon();
    };
    $('meas-content').addEventListener('input', applyMeas);
    $('meas-content').addEventListener('change', applyMeas);
    $('meas-content').addEventListener('click', (e) => {
      if (store.isReadOnly && store.isReadOnly()) return;
      const add = e.target.closest ? e.target.closest('[data-meas-add]') : null;
      if (add) {
        store.state.measurement = measurement.addOpening(getMeasurement());
        renderMeasureForm();
        saveDraftSoon();
        return;
      }
      const del = e.target.closest ? e.target.closest('[data-meas-del]') : null;
      if (del) {
        store.state.measurement = measurement.removeOpening(getMeasurement(), del.dataset.measDel);
        renderMeasureForm();
        saveDraftSoon();
      }
    });
  }
  if ($('meas-print')) $('meas-print').onclick = () => {
    const html = measurement.measurementPrintHTML(getMeasurement(), { project: (store.state && store.state.name) || '', date: new Date().toISOString().slice(0, 10) });
    const w = window.open('', '_blank');
    if (!w) { store.download('karta-pomiaru.html', html, 'text/html;charset=utf-8'); return; }
    w.document.open(); w.document.write(html); w.document.close();
  };
  if ($('meas-csv')) $('meas-csv').onclick = () => {
    store.download('karta-pomiaru.csv', measurement.measurementCSV(getMeasurement(), { project: (store.state && store.state.name) || '', date: new Date().toISOString().slice(0, 10) }), 'text/csv;charset=utf-8');
  };
  if ($('meas-clear')) $('meas-clear').onclick = () => {
    if (store.isReadOnly && store.isReadOnly()) return;
    if (!confirm(i18n.t('meas.clearConfirm'))) return;
    store.state.measurement = measurement.emptyMeasurement();
    renderMeasureForm();
    saveDraftSoon();
  };

  function enterReadOnlyMode() {
    document.body.classList.add('readonly-mode');
    const banner = $('readonly-banner');
    if (banner) banner.classList.remove('hidden');
    if ($('project-name')) { $('project-name').disabled = true; }
    ['btn-new', 'btn-open', 'btn-save', 'btn-restore-draft', 'btn-draft-history', 'file-import-label'].forEach((id) => {
      const el = $(id); if (el) { el.classList.add('profile-hidden'); el.setAttribute('aria-disabled', 'true'); }
    });
    if (typeof applyWorkMode === 'function') applyWorkMode('presentation');
    document.querySelectorAll('.overlay').forEach((o) => o.classList.add('hidden'));
    try { scene.frameRoom(); } catch (e) {}
    updateVersionUI();
  }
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
  // S216: Karta do marketu — podgląd A4 w oknie listy zakupów + wydruk/PDF w osobnym dokumencie.
  const renderMarketCard = () => {
    const host = $('market-content');
    if (!host) return;
    marketCard.ensureMarketCardStyle(document);
    host.innerHTML = marketCard.marketCardBodyHTML(bomScope(), { date: new Date().toISOString().slice(0, 10) });
  };
  const openMarketCard = () => {
    if ($('overlay-bom')) $('overlay-bom').classList.add('hidden');
    if ($('file-menu')) closeFileMenu();
    renderMarketCard();
    $('overlay-market').classList.remove('hidden');
  };
  if ($('shop-market')) $('shop-market').onclick = openMarketCard;
  if ($('market-print')) $('market-print').onclick = () => {
    const html = marketCard.marketCardHTML(bomScope(), { date: new Date().toISOString().slice(0, 10) });
    const w = window.open('', '_blank');
    if (w) {
      w.document.open(); w.document.write(html); w.document.close();
      setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 350);
      return;
    }
    // Telefon / blokada popupów: druk z ukrytej ramki, w ostateczności plik do zapisania.
    try {
      const fr = document.createElement('iframe');
      fr.style.position = 'fixed'; fr.style.right = '0'; fr.style.bottom = '0'; fr.style.width = '0'; fr.style.height = '0'; fr.style.border = '0';
      fr.setAttribute('aria-hidden', 'true');
      document.body.appendChild(fr);
      const fdoc = fr.contentWindow.document;
      fdoc.open(); fdoc.write(html); fdoc.close();
      setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {} setTimeout(() => { try { fr.remove(); } catch (e) {} }, 60000); }, 400);
    } catch (e) {
      store.download('karta-do-marketu.html', html, 'text/html;charset=utf-8');
    }
  };
  // Cennik warsztatu (localStorage: stolarz_prices) — robocizna, materiały, okucia, lista zakupów
  const priceFieldIds = ['edgePerM', 'cutPerSheet', 'drillPerHole', 'assemblyPerItem', 'laborRate', 'sheet18'];
  const priceEsc = (s) => store.escapeHtml(String(s == null ? '' : s));
  const priceRound = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const priceInputHtml = (pg, pk, value, attrs) => '<input type="number" class="price-input" min="0" step="0.01" data-pg="' + priceEsc(pg) + '" data-pk="' + priceEsc(pk) + '" value="' + priceRound(value) + '"' + (attrs || '') + ' inputmode="decimal" enterkeyhint="done">';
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
    localStorage.setItem('stolarz_assembly_data', JSON.stringify({ name: store.state.name || '', rows: b.rows, hardware: b.hardware, eccentricVariants: b.eccentricVariants, throughVariants: b.throughVariants, hinges: b.hinges, runners: b.runners, handles: b.handles, sliding: b.sliding, materials: b.materials || [] }));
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
  wireTbMenu('render-btn', 'render-menu', 'data-render', (v) => chooseRenderMode(v));
  // S185: Raytracing jako osobne podmenu w menu trybu renderowania.
  const renderRayItem = $('render-ray-item'), renderRaySub = $('render-ray-sub');
  if (renderRayItem && renderRaySub) {
    renderRayItem.onclick = (e) => {
      e.stopPropagation();
      const open = renderRaySub.classList.toggle('hidden') === false;
      renderRayItem.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    const renderBtnEl = $('render-btn');
    if (renderBtnEl) renderBtnEl.addEventListener('click', () => {
      renderRaySub.classList.add('hidden');
      renderRayItem.setAttribute('aria-expanded', 'false');
    });
  }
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
      withLightBusy(() => { scene.setQualityProfile(b.dataset.quality); syncQualityUI(); }, { key: 'quality', heavy: false });
      const rm = $('render-menu');
      if (rm) rm.classList.add('hidden');
    };
  });
  // S192 (G): rozwijane menu jako pływające dialogi (odczepienie, przesuwanie, X/Esc).
  [
    ['tool-menu', i18n.t('tool.menu'), 'tool-btn'],
    ['assist-menu', i18n.t('assist.label'), 'assist-btn'],
    ['view-select-menu', i18n.t('view'), 'view-btn'],
    ['plan-opts-menu', i18n.t('plan.view'), 'plan-opts-btn'],
    ['plan-file-menu', i18n.t('plan.file'), 'plan-file-btn'],
    ['render-menu', i18n.t('render.title'), 'render-btn'],
    ['render-ray-sub', i18n.t('render.raytracing'), 'render-ray-item']
  ].forEach(([id, title, trigger]) => {
    const m = $(id);
    if (m) floatMenu.enhanceFloatMenu(m, { title: title || '', trigger: trigger });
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
    if (assistMenuEl && !assistMenuEl.classList.contains('detached') && !e.target.closest('#assist-menu') && !e.target.closest('#assist-btn')) assistMenuEl.classList.add('hidden');
  });
  document.addEventListener('click', (e) => {
    [['grid-menu', 'grid-btn'], ['layer-menu', 'layer-btn'], ['render-menu', 'render-btn']].forEach(([mid, bid]) => {
      if (!e.target.closest('#' + mid) && !e.target.closest('#' + bid)) { const m = $(mid); if (m && !m.classList.contains('detached')) m.classList.add('hidden'); }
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
  // S264: paleta "Nawigacja" na belce - obrot widoku (tap = 15°; przytrzymanie = dalej) + tryb Orbita/Chodzenie (tylko Prezentacja).
  bindViewRotateButton($('nav-rot-left'), -1);
  bindViewRotateButton($('nav-rot-right'), 1);
  const navBtnEl = $('nav-btn'), navMenuEl = $('nav-menu');
  const closeNavMenu = () => { if (navMenuEl) navMenuEl.classList.add('hidden'); if (navBtnEl) navBtnEl.setAttribute('aria-expanded', 'false'); };
  if (navBtnEl && navMenuEl) {
    navBtnEl.onclick = (e) => {
      e.stopPropagation();
      const open = navMenuEl.classList.toggle('hidden') === false;
      navBtnEl.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#nav-menu') && !e.target.closest('#nav-btn')) closeNavMenu();
    });
  }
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
      if (e.target.closest('#btn-xray') || e.target.closest('#btn-edges')) { viewMenuEl.classList.add('hidden'); return; }
      const b = e.target.closest('button[data-view]');
      if (!b) return;
      applyViewUI(b.dataset.view);
      viewMenuEl.classList.add('hidden');
    });
  }
  applyViewUI('persp');
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#axis-menu') && !e.target.closest('#axis-lock')) { const m = $('axis-menu'); if (m) m.classList.add('hidden'); }
    if (!e.target.closest('#view-select-menu') && !e.target.closest('#view-btn')) { const vm = $('view-select-menu'); if (vm && !vm.classList.contains('detached')) vm.classList.add('hidden'); }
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
  // S192: Narzędzie jako jedno rozwijane menu (aktywna ikona + nazwa na przycisku).
  const TOOL_META = {
    move: { icon: '✥', key: 'tool.move' },
    resize: { icon: '⇔', key: 'tool.resize' },
    pencil: { icon: '✏️', key: 'tool.pencil' },
    measure: { icon: '📏', key: 'tool.measure' }
  };
  const syncToolChooser = (t) => {
    const meta = TOOL_META[t] || TOOL_META.move;
    const ic = $('tool-icon'); if (ic) ic.textContent = meta.icon;
    const lb = $('tool-label'); if (lb) { lb.textContent = i18n.t(meta.key); lb.setAttribute('data-i18n', meta.key); }
    const tb = $('tool-btn'); if (tb) tb.title = i18n.t('tool.menu') + ': ' + i18n.t(meta.key);
  };
  const setToolUI = (t) => {
    store.setTool(t);
    if (t !== 'measure' && interaction.clearMeasure) interaction.clearMeasure();
    const cv = $('canvas');
    if (cv && cv.style) cv.style.cursor = t === 'measure' ? 'crosshair' : '';
    ['tool-move', 'tool-resize', 'tool-pencil', 'tool-measure'].forEach((id) => {
      const b = $(id);
      if (b) b.classList.toggle('active', id === 'tool-' + t);
    });
    syncToolChooser(t);
    const tm = $('tool-menu'); if (tm) tm.classList.add('hidden');
    const tb = $('tool-btn'); if (tb) tb.setAttribute('aria-expanded', 'false');
    if (t !== 'resize') scene.hideFaceHighlight();
    const hint = $('cmd-output');
    if (hint && t === 'pencil') hint.textContent = i18n.t('tool.pencilHint');
  };
  const toolBtnEl = $('tool-btn'), toolMenuEl = $('tool-menu');
  if (toolBtnEl && toolMenuEl) {
    toolBtnEl.onclick = (e) => {
      e.stopPropagation();
      const open = toolMenuEl.classList.toggle('hidden') === false;
      toolBtnEl.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    toolMenuEl.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('button[id^="tool-"]');
      if (!b) return;
      setToolUI(b.id.slice(5));
    });
    document.addEventListener('click', (e) => {
      if (toolMenuEl.classList.contains('detached')) return;
      if (!e.target.closest('#tool-menu') && !e.target.closest('#tool-btn')) {
        toolMenuEl.classList.add('hidden');
        toolBtnEl.setAttribute('aria-expanded', 'false');
      }
    });
  }
  if ($('tool-move')) $('tool-move').onclick = () => setToolUI('move');
  if ($('tool-resize')) $('tool-resize').onclick = () => setToolUI('resize');
  if ($('tool-pencil')) $('tool-pencil').onclick = () => setToolUI('pencil');
  if ($('tool-measure')) $('tool-measure').onclick = () => setToolUI('measure');

  // S250: Prezentacja — tryb nawigacji Orbita | Chodzenie (pierwsza osoba) + joystick (lewy palec).
  // Przelacznik to maly floating pill (widoczny tylko w Prezentacji); wybor pamietany w localStorage.
  const presNav = $('pres-nav');
  const walkUi = $('walk-ui');
  const walkJoy = $('walk-joy');
  const walkKnob = $('walk-joy-knob');
  const walkCrouchBtn = $('walk-crouch');
  let syncWalkCrouchUi = () => {};
  const WALK_NAV_KEY = 'stolarz_pres_nav';
  const readPresNavPref = () => { try { return localStorage.getItem(WALK_NAV_KEY) === 'walk' ? 'walk' : 'orbit'; } catch (e) { return 'orbit'; } };
  const writePresNavPref = (m) => { try { localStorage.setItem(WALK_NAV_KEY, m === 'walk' ? 'walk' : 'orbit'); } catch (e) {} };
  let joyPointer = null;
  const positionPresNav = () => {
    if (!presNav) return;
    const tb = $('topbar');
    const cinema = document.body.classList.contains('cinema');
    let top = 12;
    if (!cinema && tb && getComputedStyle(tb).display !== 'none') top = Math.max(12, Math.round(tb.getBoundingClientRect().bottom) + 8);
    presNav.style.top = top + 'px';
  };
  const resetWalkJoy = () => {
    const pid = joyPointer;
    joyPointer = null;
    if (pid != null && walkJoy) { try { walkJoy.releasePointerCapture(pid); } catch (e) {} }
    if (walkJoy) walkJoy.classList.remove('active');
    if (walkKnob) walkKnob.style.transform = '';
    if (scene.walkSetJoy) scene.walkSetJoy(0, 0);
  };
  const applyPresNavUi = (walking) => {
    const inPres = store.workMode === 'presentation';
    const walk = !!walking && inPres;
    // S250b: start chodzenia zabiera fokus pol/panelowi (suwak slonca, select, przycisk) — inaczej WASD nie dociera.
    if (walk) { const ae = document.activeElement; const tn = ae && ae.tagName; if (ae && ae !== document.body && (tn === 'INPUT' || tn === 'SELECT' || tn === 'TEXTAREA' || tn === 'BUTTON') && typeof ae.blur === 'function') { try { ae.blur(); } catch (err) {} } }
    document.body.classList.toggle('walk-mode', walk);
    if (walkUi) { walkUi.classList.toggle('hidden', !walk); walkUi.setAttribute('aria-hidden', walk ? 'false' : 'true'); }
    if (presNav) {
      presNav.classList.toggle('hidden', !inPres || !!document.body.classList.contains('tv-mode'));
      presNav.querySelectorAll('[data-pres-nav]').forEach((b) => {
        const on = b.dataset.presNav === (walk ? 'walk' : 'orbit');
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      positionPresNav();
    }
    // S264: te same pozycje w palecie "Nawigacja" (widoczne tylko w Prezentacji).
    const nm = $('nav-menu');
    if (nm) {
      nm.querySelectorAll('.nav-pres-only').forEach((el) => el.classList.toggle('hidden', !inPres));
      nm.querySelectorAll('[data-nav-mode]').forEach((b) => {
        const on = b.dataset.navMode === (walk ? 'walk' : 'orbit');
        b.classList.toggle('active', on);
        b.setAttribute('aria-checked', on ? 'true' : 'false');
      });
    }
    if (!walk) resetWalkJoy();
    syncWalkCrouchUi(); // S250: kucanie — etykieta Kucnij/Wstanc zgodna ze stanem walkera
    // S301: przycisk "Chodz/Stop" w doku TV i HUD podpowiedzi zgodne z trybem chodzenia.
    if (window.__tvMode && typeof window.__tvMode.setWalking === 'function') { try { window.__tvMode.setWalking(walk); } catch (err) {} }
  };
  const setPresNavMode = (mode, opts) => {
    const m = mode === 'walk' ? 'walk' : 'orbit';
    if (!opts || opts.persist !== false) writePresNavPref(m);
    const inPres = store.workMode === 'presentation';
    if (m === 'walk' && inPres) scene.setWalkMode(true);
    else scene.setWalkMode(false);
    applyPresNavUi(scene.isWalking());
    return scene.isWalking();
  };
  // Po zmianie trybu pracy: wyjscie z chodzenia poza Prezentacja; w Prezentacji — wybor zapamietany.
  const syncPresNav = (mode) => {
    const inPres = mode === 'presentation';
    const tv = !!document.body.classList.contains('tv-mode');
    let walking = scene.isWalking();
    if (!inPres && walking) { scene.setWalkMode(false); walking = false; }
    if (inPres && !walking && !tv && readPresNavPref() === 'walk') {
      scene.setWalkMode(true);
      walking = scene.isWalking();
    }
    applyPresNavUi(walking);
  };
  window.__presNavSet = (m) => setPresNavMode(m);
  window.__presNavMode = () => (scene.isWalking() ? 'walk' : 'orbit');
  window.__walkState = () => (scene.getWalkInfo ? scene.getWalkInfo() : null);
  if (presNav) {
    presNav.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('[data-pres-nav]');
      if (!b) return;
      setPresNavMode(b.dataset.presNav);
    });
  }
  // S264: wybor trybu nawigacji z palety "Nawigacja" (to samo co pill #pres-nav).
  const navMenuModeEl = $('nav-menu');
  if (navMenuModeEl) {
    navMenuModeEl.addEventListener('click', (e) => {
      const m = e.target.closest && e.target.closest('[data-nav-mode]');
      if (!m) return;
      setPresNavMode(m.dataset.navMode);
      navMenuModeEl.classList.add('hidden');
      const nb = $('nav-btn'); if (nb) nb.setAttribute('aria-expanded', 'false');
    });
  }
  // Joystick: lewy palec — przod/tyl/boki (pochylenie krazka = kierunek i tempo).
  const JOY_RADIUS = 46;
  const updateWalkJoy = (e) => {
    if (joyPointer == null || !walkJoy) return;
    const r = walkJoy.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const len = Math.hypot(dx, dy) || 1;
    if (len > JOY_RADIUS) { dx = dx / len * JOY_RADIUS; dy = dy / len * JOY_RADIUS; }
    if (walkKnob) walkKnob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
    if (scene.walkSetJoy) scene.walkSetJoy(dx / JOY_RADIUS, -dy / JOY_RADIUS);
  };
  if (walkJoy) {
    walkJoy.addEventListener('pointerdown', (e) => {
      if (!scene.isWalking || !scene.isWalking()) return;
      e.preventDefault(); e.stopPropagation();
      joyPointer = e.pointerId;
      walkJoy.classList.add('active');
      try { walkJoy.setPointerCapture(e.pointerId); } catch (err) {}
      updateWalkJoy(e);
    });
    walkJoy.addEventListener('pointermove', (e) => { if (joyPointer === e.pointerId) { e.preventDefault(); updateWalkJoy(e); } });
    const endJoy = (e) => { if (joyPointer === e.pointerId) resetWalkJoy(); };
    walkJoy.addEventListener('pointerup', endJoy);
    walkJoy.addEventListener('pointercancel', endJoy);
    walkJoy.addEventListener('lostpointercapture', () => { if (joyPointer != null) resetWalkJoy(); });
  }
  // S250: kucanie na telefonie — przycisk obok joysticka ("⌄ Kucnij" / "⌃ Wstań").
  syncWalkCrouchUi = () => {
    const st = scene.getWalkInfo ? scene.getWalkInfo() : null;
    const crouch = !!(st && st.crouching);
    if (walkCrouchBtn) {
      walkCrouchBtn.classList.toggle('crouching', crouch);
      walkCrouchBtn.setAttribute('aria-pressed', crouch ? 'true' : 'false');
      const ico = $('walk-crouch-ico'), lbl = $('walk-crouch-lbl');
      if (ico) ico.textContent = crouch ? '⌃' : '⌄';
      if (lbl) lbl.textContent = i18n.t(crouch ? 'walk.stand' : 'walk.crouch');
    }
  };
  window.__syncWalkCrouch = () => syncWalkCrouchUi();
  if (walkCrouchBtn) {
    walkCrouchBtn.addEventListener('click', (e) => {
      e.preventDefault();
      if (!scene.isWalking || !scene.isWalking()) return;
      if (scene.walkToggleCrouch) scene.walkToggleCrouch();
      syncWalkCrouchUi();
    });
  }
  window.addEventListener('resize', () => { positionPresNav(); });
  window.__presNavReposition = positionPresNav;

  // Tryby pracy: prezentacja / ustawianie mebli / konstrukcja mebli.
  // S145: widoczność sekcji lewego panelu wg trybu i izolacja mebla w Meblu — patrz js/mode-panels.js.
  let prevWorkMode = null;
  const MODE_TOOLBAR_HIDE = {
    // S184: w Prezentacji bez przycisków obracania kamery (zostaje widok + tryb renderowania).
    presentation: ['tool-group', 'assist-wrap', 'grid-wrap', 'layer-wrap', 'btn-xray', 'undo-group', 'btn-cmd', 'view-rot-left', 'view-rot-right', 'plan-file-wrap', 'plan-opts-wrap'], // S192: Opcje ukryte w Prezentacji; krawędzie i widok dostępne
    furniture: ['layer-wrap', 'tool-group', 'btn-daynight', 'btn-cinema', 'btn-shot-png', 'plan-file-wrap', 'plan-opts-wrap'], // S192: w Pokoju bez narzędzi budowy (jest Dodaj + Widok + Siatka + lokalizacja)
    // S184: tryb renderowania jest zawsze obok widoku (Persp), także w Meblu.
    construction: ['dims-label', 'btn-daynight', 'btn-cinema', 'btn-shot-png', 'layer-wrap', 'plan-file-wrap', 'plan-opts-wrap'], // w Meblu: narzędzia, cofnij, widok, siatka, render
    // S184: w Rzucie bez obracania kamery, wyboru widoku i renderu (rzut 2D).
    // S185: w Rzucie u góry paska: menu Plik i Widok (siatka/wymiary/tło); bez obracania kamery i renderu.
    plan: ['tool-group', 'collision-label', 'snap-label', 'dims-label', 'grid-wrap', 'layer-wrap', 'btn-xray', 'btn-bw', 'assist-wrap', 'btn-daynight', 'btn-cinema', 'btn-shot-png', 'render-wrap', 'nav-wrap', 'view-wrap', 'view-rot-left', 'view-rot-right']
  };
  const drawPlanFull = planUI.drawPlanFull;
  const planSetToolUI = planUI.planSetToolUI;
  const applyWorkMode = (mode) => {
    if (store.isReadOnly && store.isReadOnly()) mode = 'presentation';
    const prof = profiles.currentProfile();
    if (prof.modes && prof.modes.indexOf(mode) < 0) mode = prof.startMode || prof.modes[0] || 'furniture';
    if (store.isReadOnly && store.isReadOnly()) mode = 'presentation';
    store.setWorkMode(mode);
    // S185: ustawienia wyświetlania (krawędzie, X-ray, czarno-biały, wymiary, siatka) są per tryb.
    const prevDisplay = { edgeHighlight: store.edgeHighlight, xray: store.xray, bwMode: store.bwMode, showFurnitureDims: store.showFurnitureDims, gridSize: store.gridSize };
    if (prevWorkMode && prevWorkMode !== mode) store.rememberDisplaySettings(prevWorkMode);
    const nextDisplay = store.loadDisplaySettings(mode);
    // S275: Prezentacja to tryb ogladania - X-ray (podglad edycji) nie moze byc w niej wlaczony.
    if (mode === 'presentation' && store.xray) { store.setXray(false); nextDisplay.xray = false; }
    const displayRebuild = prevDisplay.edgeHighlight !== nextDisplay.edgeHighlight || prevDisplay.xray !== nextDisplay.xray || prevDisplay.bwMode !== nextDisplay.bwMode;
    if (mode === 'presentation') { store.setSelectedId(null); store.setMultiSelect([]); scene.setSelected(null); }
    // w trybie prezentacji i ustawiania mebli tylko narzędzie Przesuń (budowa płyt tylko w trybie konstrukcji)
    if (mode !== 'construction') setToolUI('move');
    const sections = modePanels.PANEL_SECTIONS;
    const visible = modePanels.visibleSections(mode, prof);
    sections.forEach((id) => { const el = $(id); if (el) el.style.display = visible.indexOf(id) >= 0 ? '' : 'none'; });
    ['tool-group', 'tool-move', 'tool-resize', 'tool-pencil', 'tool-measure', 'collision-label', 'snap-label', 'dims-label', 'axis-lock', 'grid-wrap', 'layer-wrap', 'render-wrap', 'nav-wrap', 'btn-xray', 'btn-edges', 'btn-bw', 'view-wrap', 'view-btn', 'view-rot-left', 'view-rot-right', 'assist-wrap', 'btn-daynight', 'btn-cinema', 'btn-shot-png', 'undo-group', 'btn-cmd', 'plan-file-wrap', 'plan-opts-wrap'].forEach((id) => { const el = $(id); if (el) el.style.display = ''; });
    (MODE_TOOLBAR_HIDE[mode] || []).forEach((id) => { const el = $(id); if (el) el.style.display = 'none'; });
    const pToolHide = (prof.toolbarHide || []).concat((prof.modeToolbarHide && prof.modeToolbarHide[mode]) || []);
    pToolHide.forEach((id) => { const el = $(id); if (el) el.style.display = 'none'; });
    ((prof.modeToolbarShow && prof.modeToolbarShow[mode]) || []).forEach((id) => { if (pToolHide.indexOf(id) < 0) { const el = $(id); if (el) el.style.display = ''; } });
    document.body.classList.toggle('mode-presentation', mode === 'presentation');
    document.body.classList.toggle('mode-plan', mode === 'plan');
    document.body.dataset.mode = mode;
    // S192 (P0): w Rzucie Pomieszczenie jest zawsze otwarte i bez nagłówka-akordeonu.
    const roomSec = $('sec-room');
    if (roomSec && mode === 'plan') {
      roomSec.open = true;
      // S215: na starcie widoczne są tylko Wymiary; Otwory/Ściany/Wygląd i Zaawansowane zostają zwinięte.
      roomSec.querySelectorAll('details').forEach((d) => { d.open = false; });
    }
    const tmClose = $('tool-menu'); if (tmClose) tmClose.classList.add('hidden');
    // S185: odzwierciedl ustawienia wyświetlania aktywnego trybu w przyciskach i scenie.
    const bx = $('btn-xray'); if (bx) bx.classList.toggle('active', !!store.xray);
    const be = $('btn-edges'); if (be) be.classList.toggle('active', !!store.edgeHighlight);
    const bb = $('btn-bw'); if (bb) bb.classList.toggle('active', !!store.bwMode);
    const db = $('dims-label'); if (db) syncToggleBtn(db, store.showFurnitureDims);
    applyGridUI(String(store.gridSize));
    if (displayRebuild) scene.buildScene();
    // S145: tryb Mebel (construction) izoluje zaznaczony mebel; wyjście przywraca widoczność i kamerę.
    if (prevWorkMode === null) {
      if (mode === 'construction') mebelIsolation.enterMode(true);
    } else if (mode === 'construction') {
      if (prevWorkMode !== 'construction') mebelIsolation.enterMode();
      else mebelIsolation.syncSelection();
    } else if (prevWorkMode === 'construction') {
      mebelIsolation.leaveMode();
    }
    prevWorkMode = mode;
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
    document.querySelectorAll('.mode-btn, .mode-seg-btn').forEach((b) => { const on = b.dataset.mode === mode; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    // wyjdź z trybu kinowego przy zmianie trybu; wyczyść podświetlenie hover
    if (mode !== 'presentation' && document.body.classList.contains('cinema')) { document.body.classList.remove('cinema'); window.dispatchEvent(new Event('resize')); }
    if (scene.setHoverElement) scene.setHoverElement(null);
    // odśwież oświetlenie: w prezentacji nocą włączają się lampy + minimalny ambient
    scene.updateSun();
    if (scene.onWorkModeChange) scene.onWorkModeChange();
    // wymiary mebli zależą od trybu (tylko Ustawianie)
    scene.updateDimensions();
    syncPresNav(mode); // S250: Orbita/Chodzenie — wyjscie poza Prezentacje, zapamietany wybor w Prezentacji
    syncXrBarLabels(); // S272: podpowiedz AR zalezy od trybu (Pokoj + zaznaczony mebel = Montuj w AR)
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
    sel.value = store.workMode || 'furniture';
    document.querySelectorAll('.mode-seg-btn').forEach((b) => {
      const on = (prof.modes || []).indexOf(b.dataset.mode) >= 0;
      b.classList.toggle('profile-hidden', !on);
      const act = b.dataset.mode === (store.workMode || 'furniture');
      b.classList.toggle('active', act);
      b.setAttribute('aria-pressed', act ? 'true' : 'false');
    });
  }
  const requestWorkMode = (mode) => { const p = profiles.currentProfile(); if ((p.modes || []).indexOf(mode) < 0) return; applyWorkMode(mode); };
  document.querySelectorAll('.mode-btn, .mode-seg-btn').forEach((b) => { b.onclick = () => requestWorkMode(b.dataset.mode); });
  if ($('mode-select-mobile')) $('mode-select-mobile').onchange = (e) => { requestWorkMode(e.target.value); syncModeSelect(); };
  applyWorkMode(store.workMode || 'furniture');
  const PROFILE_MENU_IDS = ['btn-new', 'btn-open', 'btn-save', 'btn-restore-draft', 'btn-draft-history', 'btn-download', 'btn-fbx', 'file-import-label', 'btn-cmd', 'btn-bom', 'btn-quote-menu', 'btn-cut-menu', 'btn-assembly-menu', 'btn-shop', 'btn-drc', 'btn-price-list-menu', 'btn-photo-quote', 'btn-ai-designer', 'btn-room-presets', 'btn-lang-menu', 'btn-profile-menu', 'btn-learn-menu', 'btn-help'];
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
    document.querySelectorAll('.mode-btn, .mode-seg-btn').forEach((b) => b.classList.toggle('profile-hidden', (cfg.modes || []).indexOf(b.dataset.mode) < 0));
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
    if (opts.setMode) applyWorkMode(store.pickStartMode(cfg.startMode, store.state.elements.length > 0)); else applyWorkMode(store.workMode || cfg.startMode);
    if (store.hooks.refreshProps) { try { store.hooks.refreshProps(); } catch (e) {} }
    if ($('overlay-templates') && !$('overlay-templates').classList.contains('hidden')) renderTemplates();
  };
  // S215: czytelne wymiary z jednostką mm, sensowna walidacja i presety rozmiaru.
  const ROOM_DIM_RULES = {
    'room-w': { min: 1500, max: 12000, fallback: 3000 },
    'room-d': { min: 1500, max: 12000, fallback: 3500 },
    'room-h': { min: 2000, max: 4000, fallback: 2500 }
  };
  const readRoomDim = (id, normalize) => {
    const el = $(id); if (!el) return null;
    const rule = ROOM_DIM_RULES[id];
    let v = Number(el.value);
    if (!isFinite(v) || v <= 0) { if (!normalize) return null; v = rule.fallback; }
    v = Math.max(rule.min, Math.min(rule.max, v));
    if (normalize) el.value = String(Math.round(v));
    return v;
  };
  const applyRoom = (normalize) => {
    const w = readRoomDim('room-w', normalize), d = readRoomDim('room-d', normalize), h = readRoomDim('room-h', normalize);
    if (w == null || d == null || h == null) return;
    store.setRoom({ width: Math.round(w), height: Math.round(h), depth: Math.round(d) });
    scene.updateGrid();
    scene.updateRoom();
    scene.buildScene();
    scene.applyHighlight();
    if (store.workMode === 'plan') drawPlanFull();
  };
  ['room-w', 'room-d', 'room-h'].forEach((id) => {
    const el = $(id); if (!el) return;
    el.oninput = () => applyRoom(false);
    el.onchange = () => applyRoom(true);
    el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); applyRoom(true); el.blur(); } };
  });
  document.querySelectorAll('[data-room-dim-preset]').forEach((btn) => {
    btn.onclick = () => {
      const vals = String(btn.dataset.roomDimPreset || '').split(',').map(Number);
      if (vals.length !== 3 || vals.some((v) => !(v > 0))) return;
      if ($('room-w')) $('room-w').value = vals[0];
      if ($('room-d')) $('room-d').value = vals[1];
      if ($('room-h')) $('room-h').value = vals[2];
      applyRoom(true);
      saveDraftSoon();
    };
  });
  $('room-show').onchange = (e) => { store.setShowRoom(e.target.checked); scene.updateRoom(); };
  $('wall-color').oninput = (e) => { store.setWallColor(e.target.value); scene.updateRoom(); };
  if ($('floor-color')) $('floor-color').oninput = (e) => { store.setFloorCustomColor(e.target.value); syncFloorUI(); scene.updateRoom(); };
  if ($('floor-type')) $('floor-type').onchange = (e) => { store.setFloorCustomType(e.target.value); syncFloorUI(); scene.updateRoom(); };
  syncFloorUI();
  // Zachowaj dodatkowe pola pasa (bottom / walls / spans - np. kafelki nad blatem tylko na ścianie ciągu).
  const applyBand = (ev) => {
    const wb = store.wallBand || {};
    let walls = BAND_WALL_KEYS.filter((k) => { const cb = $('band-wall-' + k); return cb ? cb.checked : true; });
    // Zawsze co najmniej jedna ściana — odznaczenie ostatniej jest cofane.
    if (!walls.length && ev && ev.target && ev.target.id && ev.target.id.indexOf('band-wall-') === 0) {
      ev.target.checked = true;
      walls = BAND_WALL_KEYS.filter((k) => { const cb = $('band-wall-' + k); return cb ? cb.checked : true; });
    }
    if (!walls.length) walls = BAND_WALL_KEYS.slice();
    const next = applyBandForm(wb, {
      enabled: $('band-enabled').checked,
      height: Number($('band-height').value) || 0,
      bottom: Number($('band-bottom') ? $('band-bottom').value : 0) || 0,
      color: $('band-color').value,
      walls,
      bandType: $('band-type') ? $('band-type').value : wb.bandType,
      style: $('tile-style') ? $('tile-style').value : wb.style,
      format: $('tile-format') ? $('tile-format').value : wb.format,
      orient: $('tile-orient') ? $('tile-orient').value : wb.orient,
      bond: $('tile-bond') ? $('tile-bond').value : wb.bond,
      grout: $('tile-grout') ? $('tile-grout').value : wb.grout
    });
    store.setWallBand(next);
    const bandOpts = $('band-options'); if (bandOpts) bandOpts.style.display = next.enabled ? '' : 'none';
    const isLamel = normalizeBandType(next.bandType) === 'lamel';
    ['tile-style', 'tile-format', 'tile-orient', 'tile-bond', 'tile-grout'].forEach((id) => { const el = $(id); if (el) el.disabled = isLamel; });
    scene.updateRoom();
  };
  $('band-enabled').onchange = applyBand;
  $('band-height').oninput = applyBand;
  if ($('band-bottom')) $('band-bottom').oninput = applyBand;
  BAND_WALL_KEYS.forEach((k) => { const cb = $('band-wall-' + k); if (cb) cb.onchange = applyBand; });
  $('band-color').oninput = applyBand;
  // S239: rodzaj wykończenia pasa — płytki / lamele / kamień (kamień przełącza na trawertyn, lamele na ciepłe drewno).
  if ($('band-type')) $('band-type').onchange = () => {
    const wb0 = store.wallBand || {};
    const bt = normalizeBandType($('band-type').value);
    if (bt === 'lamel' && (!wb0.color || wb0.color === '#a8c8d8')) {
      if ($('band-color')) $('band-color').value = DEFAULT_LAMEL_COLOR;
      store.setWallBand(Object.assign({}, wb0, { color: DEFAULT_LAMEL_COLOR }));
    }
    if (bt === 'stone') {
      const st = tileStyleById($('tile-style') ? $('tile-style').value : wb0.style);
      if (st.pattern !== 'stone') {
        if ($('tile-style')) $('tile-style').value = 'travertine';
        if ($('tile-format')) $('tile-format').value = '60x120';
        if ($('band-color')) $('band-color').value = '#d2c4ab';
        store.setWallBand(Object.assign({}, wb0, { style: 'travertine', format: '60x120', color: '#d2c4ab' }));
      }
    }
    applyBand();
  };
  if ($('tile-bond')) $('tile-bond').onchange = applyBand;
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
    const o = opts || {};
    const bEl = $('ceiling-light-brightness');
    const cl = {
      enabled: !!$('ceiling-light-enabled').checked,
      variant: 'perimeter', // S223: jedyny wariant — karnisz (cove)
      color: $('ceiling-light-color').value === 'white' ? 'white' : 'warm',
      brightness: Math.max(0, Math.min(100, Number(bEl && bEl.value) || 0))
    };
    store.setCeilingLight(cl);
    const lv = $('ceiling-light-brightness-val');
    if (lv) lv.textContent = Math.round(cl.brightness) + '%';
    if (o.glow && scene.applyCeilingLight) {
      withLightBusy(() => scene.applyCeilingLight(), { key: 'ceiling-glow', heavy: false, debounce: o.debounce || 0 });
    } else {
      withLightBusy(() => scene.updateRoomSteps(), { key: 'ceiling', heavy: true, debounce: o.debounce || 0 });
    }
    saveDraftSoon();
  };
  $('ceiling-light-enabled').onchange = () => applyCeilingLight();
  $('ceiling-light-variant').onchange = () => applyCeilingLight();
  $('ceiling-light-color').onchange = () => applyCeilingLight();
  $('ceiling-light-brightness').oninput = () => applyCeilingLight({ glow: true, debounce: LIGHT_BUSY_DEBOUNCE });
  $('slope').oninput = (e) => { store.setSlope(Number(e.target.value) || 0); scene.updateRoom(); };
  $('slope-angle').oninput = (e) => { store.setSlopeAngle(Math.max(5, Math.min(85, Number(e.target.value) || 40))); scene.updateRoom(); };
  const applySun = (opts) => {
    const o = opts || {};
    const month = Number($('sun-month').value) || 6;
    const day = Number($('sun-day').value) || 21;
    store.setSun({
      enabled: $('sun-enabled').checked,
      north: Number($('sun-north').value) || 0,
      hour: Number($('sun-hour').value) || 0,
      day: dayOfYear(month, day)
    });
    withLightBusy(() => scene.updateSunSteps(), { key: 'sun', heavy: true, debounce: o.debounce || 0 });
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
  $('sun-hour').oninput = () => applySun({ debounce: LIGHT_BUSY_DEBOUNCE });
  $('sun-month').onchange = () => { fillSunDays(Number($('sun-month').value), 1); applySun(); };
  $('sun-day').onchange = applySun;
  const applyLampBrightness = () => {
    const maxPct = store.LAMP_BRIGHTNESS_MAX * 100;
    const raw = Number($('lamp-brightness').value);
    // 0 to poprawna wartosc (swiatla wylaczone) — nie podmieniamy jej na 100 jak przy pustym polu
    const pct = Math.max(0, Math.min(maxPct, isFinite(raw) ? raw : 100));
    const factor = pct / 100;
    store.setLampBrightness(factor);
    withLightBusy(() => scene.setLampBrightnessSteps(factor), { key: 'lamp', heavy: false, debounce: LIGHT_BUSY_DEBOUNCE });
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
  // S239: słup konstrukcyjny (obudowa) — element z kolizjami, od podłogi do sufitu, w kolorze ściany.
  if ($('btn-room-column')) $('btn-room-column').onclick = () => {
    const size = Math.max(100, Math.min(600, Number($('room-column-size') && $('room-column-size').value) || 300));
    const roomH = Math.max(200, Number(store.room && store.room.height) || 2500);
    store.pushUndo(i18n.t('room.columnUndo'));
    placeDecoration('slup', 0, 0, 0, 0, { w: size, h: roomH, d: size });
    const el = store.state.elements[store.state.elements.length - 1];
    if (el) { el.color = store.wallColor || '#e9e3d6'; el.column = true; el.name = i18n.t('dec.slup'); }
    afterStateChange();
    if (el) scene.setSelected(el.id);
    if (store.workMode === 'plan') { try { drawPlanFull(); } catch (e) {} }
    saveDraftSoon();
  };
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
    syncFloorUI();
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
    if (typeof updateVersionUI === 'function') updateVersionUI();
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
    const badge = $('room-openings-count');
    if (badge) { badge.textContent = String(list.length); badge.classList.toggle('hidden', !list.length); }
    if (!list.length) {
      openingsMsg = '';
      wrap.innerHTML = '<div class="hint room-openings-empty" style="margin-top:4px">' + store.escapeHtml(i18n.t('room.openings.empty')) + '</div>';
      if (store.workMode === 'plan') drawPlanFull();
      return;
    }
    const walls = ['front', 'back', 'left', 'right'];
    const wallLabel = (w) => i18n.t('room.wall.' + w);
    const numLabel = { 'opening-posmm': 'opening.posShort', 'opening-w': 'opening.wShort', 'opening-h': 'opening.hShort', 'opening-sill': 'opening.sillShort' };
    const numCtrl = (cls, val, title, min) => '<span class="opening-num">' + (numLabel[cls] ? '<span class="opening-num-label" aria-hidden="true">' + i18n.t(numLabel[cls]) + '</span>' : '') + '<input type="number" class="' + cls + '" step="10"' + (min != null ? ' min="' + min + '"' : '') + ' value="' + Math.round(val) + '" title="' + title + '" inputmode="decimal" enterkeyhint="done"> mm</span>';
    wrap.innerHTML = (openingsMsg ? '<div class="opening-msg">' + store.escapeHtml(openingsMsg) + '</div>' : '') +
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
        let posRangePushed = false;
        posRange.oninput = (e) => {
          const o = getO();
          if (!o) return;
          const rawPos = Number(e.target.value);
          const L = planOpenings.wallLen(o.wall, store.room);
          const res = planOpenings.resolveOpeningCenter(o, rawPos * L, store.room, store.openings, { snap: false });
          if (!res.ok) return;
          if (!posRangePushed) { store.pushUndo(i18n.t('opening.undoMove')); posRangePushed = true; }
          store.updateOpening(o.id, { pos: res.pos });
          if (Math.abs(res.pos - rawPos) > 0.002) e.target.value = res.pos.toFixed(4);
          const pm = row.querySelector('.opening-posmm');
          if (pm) pm.value = String(Math.round(res.center));
          openingsMsg = '';
          scene.updateRoom();
          if (store.workMode === 'plan') drawPlanFull();
        };
        posRange.onchange = () => { posRangePushed = false; saveDraftSoon(); };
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
  // S215: pierwsze wypełnienie listy otworów (podpowiedź „brak” + typ okna) już przy starcie.
  renderOpenings();
  const introDismiss = () => { const o = $('overlay-intro'); if (o) o.classList.add('hidden'); document.body.classList.add('app-mode'); try { localStorage.setItem('stolarz-intro-done', '1'); } catch (e) {} };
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
    // S204: styl pokoju przykładowego może wskazać preset podłogi (S197) — nadpisuje kolor/fitting po setFloorType.
    store.setFloorPreset(stl.preset || '');
    syncFloorUI();
    // Oświetlenie sufitowe: tylko wybrane pokoje przykładowe (SAMPLE_STYLE[...].ceilingLight), pozostałe — wyłączone.
    store.setCeilingLight(stl.ceilingLight || null);
    syncCeilingLightUI();
  };
  // S241b: po wczytaniu przykładu nazwa projektu = nazwa przykładu (pasek nazwy od razu pokazuje przykład).
  const setDemoProjectName = (name) => {
    if (!name) return;
    store.state.name = name;
    const pn = $('project-name');
    if (pn) pn.value = name;
    if (store.state.versioning) versioning.noteEdit(store.state);
  };
  const loadRoomPreset = (p, opts) => {
    if (!p) return;
    activeDemoSlug = demoSlugForName(p.name);
    setDemoProjectName(p.name);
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
      (ROOM_OPENINGS[p.name] || []).forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w, o)); // S198: przekaż winType itd.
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
    applyWorkMode('presentation'); // S241b: przykłady otwierają się od razu w Prezentacji (jawny mode= w URL nadpisuje w applyDemoRequest)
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
    syncFloorUI();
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
  // S257: glowny przycisk „Zobacz przykłady” na ekranie powitalnym — to samo co #btn-start-pokoj / #btn-room-presets.
  const bx = $('btn-intro-examples'); if (bx) bx.onclick = () => { introDismiss(); applyWorkMode('furniture'); const ov = $('overlay-rooms'); if (ov) ov.classList.remove('hidden'); };
  const br = $('btn-start-rzut'); if (br) br.onclick = () => { introDismiss(); applyWorkMode('plan'); };
  const bc = $('btn-intro-close'); if (bc) bc.onclick = introDismiss;
  let introDone = false;
  try { introDone = localStorage.getItem('stolarz-intro-done') === '1'; } catch (e) {}
  if (!introDone) { const o = $('overlay-intro'); if (o) o.classList.remove('hidden'); document.body.classList.remove('app-mode'); } else { document.body.classList.add('app-mode'); }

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
    setDemoProjectName('Parter');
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
    applyWorkMode('presentation'); // S241b: przykład -> Prezentacja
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
    store.setFloorPreset('');
    syncFloorUI();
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
  // S260: przyklady pogrupowane w kategorie — naglowek + siatka kafli w kazdej grupie.
  const roomGroups = groupRoomPresets(ROOM_PRESETS);
  rp.innerHTML = '<div class="rooms-new-row"><button class="tpl-card room-card" id="btn-room-new">' + roomThumb('Nowe pomieszczenie') + '<b>' + i18n.t('room.new') + '</b><span class="tpl-sub">' + i18n.t('room.new.sub') + '</span></button></div>' +
    roomGroups.map((g) => '<section class="rooms-group" data-room-group="' + g.id + '"><h3 class="rooms-group-title" data-i18n="' + g.titleKey + '">' + i18n.t(g.titleKey) + '</h3><div class="rooms-group-grid" data-rooms-group="' + g.id + '">' +
      g.items.map((it) => '<button class="tpl-card room-card" data-room="' + it.index + '">' + roomThumb(it.name) + '<b>' + it.name + '</b><span class="tpl-sub">' + (ROOM_PRESETS[it.index].w / 1000) + ' × ' + (ROOM_PRESETS[it.index].d / 1000) + ' m</span></button>').join('') +
      '</div></section>').join('');
  const roomsGroupGrids = {};
  rp.querySelectorAll('.rooms-group-grid').forEach((el) => { roomsGroupGrids[el.dataset.roomsGroup] = el; });
  const appendToRoomGroup = (groupId, node) => {
    const grid = roomsGroupGrids[groupId] || roomsGroupGrids.other || roomsGroupGrids.whole;
    if (grid) grid.appendChild(node); else rp.appendChild(node);
  };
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
  appendToRoomGroup(groupForExtra('parter'), parterBtn);
  // Mieszkanie w bloku (2 pokoje, ~45 m²): ściany z planu + umeblowanie jak w próbkach pomieszczeń
  const loadMieszkanieSample = () => {
    introDismiss();
    activeDemoSlug = 'mieszkanie-blok';
    setDemoProjectName('Mieszkanie w bloku');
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
    applyWorkMode('presentation'); // S241b: przykład -> Prezentacja
    applyViewUI('persp');
    scene.frameRoom();
    if (store.workMode === 'plan') drawPlanFull();
    saveDraftSoon();
  };
  const mieszkanieBtn = document.createElement('button');
  mieszkanieBtn.className = 'tpl-card room-card';
  mieszkanieBtn.innerHTML = '<img class="room-thumb" src="icons/rooms/mieszkanie.png" alt="" loading="lazy"><b>Mieszkanie w bloku</b><span class="tpl-sub">2 pokoje, ~45 m²</span>';
  mieszkanieBtn.onclick = () => { $('overlay-rooms').classList.add('hidden'); loadMieszkanieSample(); };
  appendToRoomGroup(groupForExtra('mieszkanie'), mieszkanieBtn);

  // S241 TYMCZASOWY PRZYKŁAD: kuchnia w U (3 ściany) — karta w Przykładach (ukryta pod i18n demo.kuchniaU).
  const kuchniaUBtn = document.createElement('button');
  kuchniaUBtn.className = 'tpl-card room-card';
  kuchniaUBtn.id = 'btn-room-kuchnia-u';
  kuchniaUBtn.innerHTML = '<img class="room-thumb" src="icons/rooms/kuchnia-u.png" alt="" loading="lazy"><b>' + i18n.t('demo.kuchniaU') + '</b><span class="tpl-sub">3 × 4 m · kuchnia w U</span>';
  kuchniaUBtn.onclick = () => { $('overlay-rooms').classList.add('hidden'); withBusySync(i18n.t('busy.kitchen.add'), () => loadKuchniaUSample()); };
  appendToRoomGroup(groupForExtra('kuchnia-u'), kuchniaUBtn);
  // S244: kuchnia szałwiowa w U — karta w Przykładach (nowy przykład ze zdjęcia).
  const kuchniaSzawlowaBtn = document.createElement('button');
  kuchniaSzawlowaBtn.className = 'tpl-card room-card';
  kuchniaSzawlowaBtn.id = 'btn-room-kuchnia-szawlowa';
  kuchniaSzawlowaBtn.innerHTML = '<img class="room-thumb" src="icons/rooms/kuchnia-szawlowa.png" alt="" loading="lazy"><b>' + i18n.t('demo.kuchniaSzawlowa') + '</b><span class="tpl-sub">2,4 × 3,8 m · kuchnia w U</span>';
  kuchniaSzawlowaBtn.onclick = () => { $('overlay-rooms').classList.add('hidden'); withBusySync(i18n.t('busy.kitchen.add'), () => loadKuchniaSzawlowaSample()); };
  appendToRoomGroup(groupForExtra('kuchnia-szawlowa'), kuchniaSzawlowaBtn);

  // S244: kuchnia szałwiowa w U — 3 ciągi (lewa: narożna 128×60 + zlew pod oknem + szuflady; tył: szuflady + szafka; prawa: lodówka w zabudowie + wysoka 2-skrzydłowa + szuflady + piekarnik pod blatem + narożna).
  // Blat U monolit (dąb 40 mm, R10), podłoga marmur 'tile-marble', lamele za blatem, szafki górne do sufitu z LED COB.

  // S244: PRZYKŁAD — kuchnia szałwiowa w U (ze zdjęcia): fronty shaker m-sage18 + czarne gałki, blat dąb 40 mm, marmur 60×120.
  const loadKuchniaSzawlowaSample = () => {
    introDismiss();
    activeDemoSlug = 'kuchnia-szawlowa';
    setDemoProjectName(i18n.t('demo.kuchniaSzawlowa'));
    const room = KUCHNIA_SZAWLOWA_ROOM;
    $('room-w').value = room.width; $('room-h').value = room.height; $('room-d').value = room.depth;
    $('slope').value = 0; store.setSlope(0);
    $('slope-angle').value = 40; store.setSlopeAngle(40);
    resetBaseboardForSample();
    setSampleBand(kuchniaSzawlowaStyle());
    store.setShowRoom(true);
    if ($('room-show')) $('room-show').checked = true;
    store.clearOpenings();
    store.clearPlanWalls();
    store.setPlanStairs([]);
    store.setPlanLabels([{ x: 0, z: 0, name: i18n.t('demo.kuchniaSzawlowa') }]);
    store.setRoom({ width: room.width, height: room.height, depth: room.depth });
    store.state.elements = [];
    store.state.groups = [];
    store.state.hardware = [];
    kitchen.setKitchenRun(null);
    buildKuchniaSzawlowa();
    store.setSelectedId(null);
    store.setMultiSelect([]);
    afterStateChange();
    scene.updateGrid();
    scene.updateRoom();
    scene.buildScene();
    renderOpenings();
    applyWorkMode('presentation'); // S241b: przykład -> Prezentacja
    applyViewUI('persp');
    scene.frameRoom();
    if (store.workMode === 'plan') drawPlanFull();
    saveDraftSoon();
  };

  // Ładowanie przykładu/pokoju: overlay postępu

  // S241 TYMCZASOWY PRZYKŁAD: kuchnia w U (3 ściany) — dokładnie jak w filmie 13 v4 (3 ciągi, 2× narożna 128×60, blat U monolit, słupek AGD piekarnik+mikrofala).
  // Do usunięcia w całości: ten blok + karta powyżej + wpis w applyDemoRequest + public/js/demo-kuchnia-u.js + demo-link.js (SPECIAL 'kuchnia-u') + i18n demo.kuchniaU.
  const loadKuchniaUSample = () => {
    introDismiss();
    activeDemoSlug = 'kuchnia-u';
    setDemoProjectName(i18n.t('demo.kuchniaU'));
    $('room-w').value = 3000; $('room-h').value = 2500; $('room-d').value = 4000;
    $('slope').value = 0; store.setSlope(0);
    $('slope-angle').value = 40; store.setSlopeAngle(40);
    resetBaseboardForSample();
    setSampleBand('Kuchnia');
    store.setShowRoom(true);
    if ($('room-show')) $('room-show').checked = true;
    store.clearOpenings();
    store.clearPlanWalls();
    store.setPlanStairs([]);
    store.setPlanLabels([{ x: 0, z: 0, name: i18n.t('demo.kuchniaU') }]);
    store.setRoom({ width: 3000, height: 2500, depth: 4000 });
    store.state.elements = [];
    store.state.groups = [];
    store.state.hardware = [];
    kitchen.setKitchenRun(null);
    buildKuchniaU();
    store.setSelectedId(null);
    store.setMultiSelect([]);
    afterStateChange();
    scene.updateGrid();
    scene.updateRoom();
    scene.buildScene();
    renderOpenings();
    applyWorkMode('presentation'); // S241b: przykład -> Prezentacja (zamiast Pokoju)
    applyViewUI('persp');
    scene.frameRoom();
    if (store.workMode === 'plan') drawPlanFull();
    saveDraftSoon();
  };

  // Ładowanie przykładu/pokoju: overlay postępu (ciężka synchronizacja sceny) po oddaniu klatki na overlay.
  const withBusySync = (text, fn) => {
    showBusy(text, { delay: 0 });
    const raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame : (f) => setTimeout(f, 16);
    raf(() => setTimeout(() => { try { fn(); } finally { raf(() => setTimeout(hideBusy, 0)); } }, 0));
  };

  // S249: tryb telewizora (Samsung Tizen / pilot). Ekran startowy TV, galeria przykladow z podgladem 3D
  // i czysta Prezentacja sterowana strzalkami. Domyslnie tryb Szybki (S211: bez swiatel, niski DPR).
  if (TV_MODE && !new URLSearchParams(location.search).has('share')) {
    const tvParams = new URLSearchParams(location.search);
    const tvDemo = parseDemoParams(location.search, ROOM_PRESETS);
    const tvInitial = tvDemo && tvDemo.target ? (tvDemo.mode === 'presentation' ? 'presenting' : 'editor') : 'home';
    if (scene.setFastRender) scene.setFastRender(true);
    if (scene.setPhotoreal) scene.setPhotoreal(false);
    introDismiss(); // ekran startowy TV zastepuje intro (takze po powrocie z Prezentacji)
    // S249: TV — tlo sceny spojne z ekranem TV (brak czarnych pasow) + kadrowanie modelu.
    let tvBackdropTex = null;
    const tvPaintBackdrop = () => {
      try {
        if (!scene.scene || !THREE) return;
        if (!tvBackdropTex) {
          const c = document.createElement('canvas'); c.width = 32; c.height = 256;
          const g = c.getContext && c.getContext('2d');
          if (!g) return;
          const grd = g.createLinearGradient(0, 0, 0, 256);
          grd.addColorStop(0, '#1b1f2a'); grd.addColorStop(0.55, '#11141a'); grd.addColorStop(1, '#1b1611');
          g.fillStyle = grd; g.fillRect(0, 0, 32, 256);
          tvBackdropTex = new THREE.CanvasTexture(c);
          if (THREE.SRGBColorSpace) tvBackdropTex.colorSpace = THREE.SRGBColorSpace;
          tvBackdropTex.needsUpdate = true;
        }
        scene.scene.background = tvBackdropTex;
      } catch (e) {}
    };
    const tvShiftCam = (frac) => {
      const st = scene.getCamState ? scene.getCamState() : null;
      if (!st || !Array.isArray(st.pos) || !Array.isArray(st.target)) return;
      const vw = window.innerWidth || 1920, vh = window.innerHeight || 1080;
      const aspect = Math.max(0.5, vw / Math.max(1, vh));
      const off = [st.pos[0] - st.target[0], st.pos[1] - st.target[1], st.pos[2] - st.target[2]];
      const dist = Math.hypot(off[0], off[1], off[2]);
      if (!dist) return;
      const fwd = [-off[0] / dist, -off[1] / dist, -off[2] / dist];
      let rx = -fwd[2], rz = fwd[0];
      const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
      const shift = dist * aspect * frac;
      scene.setCamState({ pos: [st.pos[0] - rx * shift, st.pos[1], st.pos[2] - rz * shift], target: [st.target[0] - rx * shift, st.target[1], st.target[2] - rz * shift] });
    };
    const TV_SHOTS = ['Całość', 'Przód', 'Bok', 'Z góry', 'Zbliżenie'];
    let tvShotIndex = 0;
    const tvApplyShot = (idx, opts) => {
      const o = opts || {};
      const n = TV_SHOTS.length;
      tvShotIndex = ((Math.round(idx) % n) + n) % n;
      const name = TV_SHOTS[tvShotIndex];
      const presenting = o.presenting === true || (window.__tvMode && window.__tvMode.getScreen && window.__tvMode.getScreen() === 'presenting');
      const compact = (window.innerWidth || 1920) <= 1100;
      try {
        if (name === 'Z góry') {
          scene.frameRoom({ zoom: 0.84 });
          const st = scene.getCamState ? scene.getCamState() : null;
          if (st && Array.isArray(st.pos)) {
            const off = [st.pos[0] - st.target[0], st.pos[1] - st.target[1], st.pos[2] - st.target[2]];
            const dist = Math.hypot(off[0], off[1], off[2]) || 5000;
            scene.setCamState({ pos: [st.target[0] + 0.012 * dist, st.target[1] + dist, st.target[2] + 0.012 * dist], target: st.target });
          }
        } else {
          let zoom = 0.86;
          if (name === 'Zbliżenie') zoom = compact ? 0.68 : 0.7;
          else if (name === 'Przód') zoom = 0.78;
          else if (name === 'Bok') zoom = 0.78;
          else if (name === 'Całość') zoom = compact ? 0.8 : 0.86;
          scene.frameRoom({ zoom });
          if (name === 'Przód') scene.rotateView(-23);
          else if (name === 'Bok') scene.rotateView(67);
          if (!presenting) tvShiftCam(compact ? 0.11 : 0.09);
        }
      } catch (e) {}
      tvPaintBackdrop();
      return name;
    };
    const tvDayNight = () => {
      const btn = $('btn-daynight');
      if (btn) btn.click();
      tvPaintBackdrop();
      setTimeout(tvPaintBackdrop, 80);
      const cb = $('sun-enabled');
      return cb && !cb.checked ? 'night' : 'day';
    };
    const tvGetDayNight = () => {
      const cb = $('sun-enabled');
      return cb && !cb.checked ? 'night' : 'day';
    };
    const tvToggleFullscreen = () => {
      try {
        if (document.fullscreenElement) { if (document.exitFullscreen) document.exitFullscreen(); return false; }
        const el = document.documentElement;
        if (el && el.requestFullscreen) { const p = el.requestFullscreen(); if (p && p.catch) p.catch(() => {}); }
      } catch (e) {}
      return true;
    };
    const tvLoadExample = (slug, extra) => new Promise((resolve) => {
      const req = parseDemoParams('?demo=' + encodeURIComponent(slug), ROOM_PRESETS);
      if (!req || !req.target) { resolve({ ok: false, shot: TV_SHOTS[tvShotIndex] }); return; }
      let ok = false;
      const mode = extra && extra.mode === 'presenting' ? 'presenting' : 'preview';
      const run = () => {
        try {
          const target = req.target;
          if (target.kind === 'preset') loadSampleRoom(target.name);
          else if (target.kind === 'parter') loadParterSample();
          else if (target.kind === 'mieszkanie') loadMieszkanieSample();
          else if (target.kind === 'kuchnia-u') loadKuchniaUSample();
          else if (target.kind === 'kuchnia-szawlowa') loadKuchniaSzawlowaSample();
          applyWorkMode('presentation');
          applyViewUI('persp');
          tvShotIndex = 0; // nowy pokoj startuje z domyslnego ujecia
          tvApplyShot(0, { presenting: mode === 'presenting' });
          ok = true;
        } catch (err) { console.warn('[tv] Nie udało się wczytać przykładu:', err); }
      };
      withBusySync('Wczytuję przykład…', run);
      setTimeout(() => resolve({ ok, shot: TV_SHOTS[tvShotIndex] }), 120);
    });
    const tvWalkPulse = {};
    window.__tvMode = tvMode.initTvMode({
      document, window,
      examples: tvMode.TV_EXAMPLES,
      initialScreen: tvInitial,
      slideParam: tvDemo && tvDemo.target ? tvDemo.slug : '',
      onExample: tvLoadExample,
      onDayNight: tvDayNight,
      getDayNight: tvGetDayNight,
      onShot: (dir) => tvApplyShot(tvShotIndex + (dir < 0 ? -1 : 1), { presenting: window.__tvMode && window.__tvMode.getScreen && window.__tvMode.getScreen() === 'presenting' }),
      onRotate: () => { try { scene.rotateView(15); tvPaintBackdrop(); } catch (err) {} },
      onFullscreen: tvToggleFullscreen,
      onEnterPresentation: () => tvApplyShot(tvShotIndex, { presenting: true }),
      onNew: () => {
        introDismiss();
        store.pushUndo('Nowy projekt');
        store.resetProjectDefaults();
        store.applyProjectData(store.emptyState());
        store.setSelectedId(null);
        store.setMultiSelect([]);
        store.hooks.afterStateChange();
        if (store.hooks.afterProjectLoad) store.hooks.afterProjectLoad();
        applyWorkMode('furniture');
        applyViewUI('persp');
        scene.frameRoom();
      },
      onLoad: () => { try { return api.openProjects(); } catch (err) { console.warn('[tv] openProjects:', err); return null; } },
      onCinema: (on) => { try { toggleCinema(!!on); } catch (err) {} },
      // S301: przycisk "Chodz/Stop" w doku TV + Play/Stop na pilocie + wskaznik myszy jako strzalki.
      t: (k) => { try { return i18n.t(k); } catch (err) { return k; } },
      onWalk: (want) => {
        try { return want ? setPresNavMode('walk', { persist: false }) : setPresNavMode('orbit', { persist: false }); }
        catch (err) { return false; }
      },
      onWalkKey: (action) => {
        const map = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', enter: 'Enter' };
        const code = map[action];
        if (!code || !scene.isWalking || !scene.isWalking()) return;
        if (code === 'Enter') { if (scene.walkInteract) scene.walkInteract(); return; }
        scene.setKey(code, true);
        clearTimeout(tvWalkPulse[code]);
        tvWalkPulse[code] = setTimeout(() => { try { scene.setKey(code, false); } catch (err) {} }, 180);
      },
      onPresent: () => { try { applyWorkMode('presentation'); } catch (err) {} }
    });
    tvPaintBackdrop();
  }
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
    const vm = $('view-select-menu'); if (vm) vm.classList.add('hidden');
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
    if (mode === 'fast') {
      // S211: tryb Szybki (bez swiatel) - natychmiastowy, bez withLightBusy i bez przebudowy sceny.
      scene.stopRaytrace();
      scene.setFastRender(true);
      scene.setHdriMode(false);
      scene.setPhotoreal(false);
    } else if (mode === 'normal') {
      scene.stopRaytrace();
      scene.setFastRender(false);
      withLightBusy(() => { scene.setRenderModels(false); scene.setHdriMode(false); scene.setPhotoreal(false); }, { key: 'render-mode', heavy: true });
    } else if (mode === 'photo') {
      scene.stopRaytrace();
      scene.setFastRender(false);
      withLightBusy(() => { scene.setRenderModels(true); scene.setHdriMode(false); scene.setPhotoreal(true); }, { key: 'render-mode', heavy: true });
    } else if (mode === 'hdri') {
      // S259: osobny tryb HDRI - PBR + mapa HDRI (srodowisko, odbicia, miekkie cienie), bez SSAO i pelnych modeli Foto.
      scene.stopRaytrace();
      scene.setFastRender(false);
      withLightBusy(() => { scene.setRenderModels(false); scene.setHdriMode(true); scene.setPhotoreal(true); }, { key: 'render-mode', heavy: true });
    } else {
      scene.setFastRender(false); // S211: powrot z trybu Szybkiego przed ray tracingiem
      // raytrace: 3 poziomy jakości 'ray-fast' | 'ray-smooth' | 'ray-best' (zawsze z odszumianiem)
      const base = mode.endsWith('-denoise') ? mode.slice(0, -8) : mode; // '-denoise'.length === 8
      scene.setDenoise(true);
      const spp = base === 'ray-fast' ? 1 : (base === 'ray-smooth' ? 3 : 6);
      scene.setRayQuality(spp);
      if (scene.isPhotoreal()) scene.setPhotoreal(false);
      scene.setHdriMode(false);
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

  // S261: reczny wybor trybu pamietany w localStorage (szanowany przy starcie, bez nadpisywania).
  function writeStoredRenderMode(v) { try { localStorage.setItem(perfAuto.RENDER_MODE_KEY, v); } catch (e) {} }
  function readStoredRenderMode() { try { return localStorage.getItem(perfAuto.RENDER_MODE_KEY) || ''; } catch (e) { return ''; } }
  function chooseRenderMode(mode) {
    if (mode === 'auto') {
      renderAutoChoice = true;
      writeStoredRenderMode('auto');
      const profile = perfAuto.detectPerfProfile(perfAuto.collectDeviceInfo(window));
      applyRenderUI(profile.weak ? 'fast' : 'normal');
      return;
    }
    renderAutoChoice = false;
    writeStoredRenderMode(mode);
    applyRenderUI(mode);
  }

  // S269: Warsztat — jedno okno z zakładkami; kafle wywołują dotychczasowe przyciski (te same handlery, bez duplikacji logiki).
  const WS_TABS = ['cut', 'buy', 'install', 'check'];
  let wsActiveTab = 'cut';
  try { const savedTab = localStorage.getItem('stolarz_workshop_tab'); if (WS_TABS.indexOf(savedTab) >= 0) wsActiveTab = savedTab; } catch (e) {}
  const wsSetTab = (tab) => {
    wsActiveTab = WS_TABS.indexOf(tab) >= 0 ? tab : 'cut';
    try { localStorage.setItem('stolarz_workshop_tab', wsActiveTab); } catch (e) {}
    const ov = $('overlay-workshop');
    if (!ov) return;
    ov.querySelectorAll('[data-ws-tab]').forEach((b) => {
      const on = b.dataset.wsTab === wsActiveTab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    ov.querySelectorAll('[data-ws-panel]').forEach((p) => p.classList.toggle('hidden', p.dataset.wsPanel !== wsActiveTab));
    const activeBtn = ov.querySelector('.ws-tab[data-ws-tab="' + wsActiveTab + '"]');
    if (activeBtn && activeBtn.scrollIntoView) {
      try { activeBtn.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) { activeBtn.scrollIntoView(false); }
    }
  };
  const wsRefreshDrc = () => {
    let errors = 0, warnings = 0;
    try {
      const issues = drc.runDRC();
      (issues || []).forEach((it) => { if (it && it.kind === 'error') errors++; else warnings++; });
    } catch (e) {}
    const total = errors + warnings;
    const info = total ? i18n.t('ws.drcIssues').replace('{e}', errors).replace('{w}', warnings) : i18n.t('ws.drcOk');
    const badge = $('ws-drc-badge');
    if (badge) {
      badge.textContent = total ? String(total) : '✓';
      badge.className = 'ws-badge' + (total ? (errors ? ' err' : ' warn') : ' ok');
      badge.title = info;
    }
    const desc = $('ws-drc-desc');
    if (desc) desc.textContent = info;
  };
  const wsOpen = () => {
    if ($('file-menu')) closeFileMenu();
    const ov = $('overlay-workshop');
    if (!ov) return;
    wsSetTab(wsActiveTab);
    wsRefreshDrc();
    ov.classList.remove('hidden');
  };
  if ($('btn-workshop')) $('btn-workshop').onclick = wsOpen;
  const wsOverlay = $('overlay-workshop');
  if (wsOverlay) {
    wsOverlay.addEventListener('click', (e) => {
      const tb = e.target.closest && e.target.closest('[data-ws-tab]');
      if (tb) { wsSetTab(tb.dataset.wsTab); return; }
      const tile = e.target.closest && e.target.closest('[data-ws-open]');
      if (!tile) return;
      const targetId = tile.dataset.wsOpen;
      wsOverlay.classList.add('hidden');
      const btn = $(targetId);
      if (btn) btn.click();
    });
  }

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
    else if (act === 'rot' || act === 'rotleft' || act === 'rotright') {
      const el0 = store.getEl(store.selectedId);
      if (el0) store.rotateYawByDeg(el0, act === 'rotleft' ? -90 : 90, { group: !!store.pickedGroup, label: i18n.t('p.rotUndo') });
    }
    else if (act === 'floor') { const r = runCommand('floor'); if (r) $('cmd-output').textContent = r; }
    else if (act === 'tech') openTechDraw();
    else if (act === 'detail') furnitureDetail.open();
    else if (act === 'del') deleteSelected();
  });

  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const inField = tag === 'input' || tag === 'textarea' || tag === 'select';
    const inputType = (e.target.type || '').toLowerCase();
    const textEntry = tag === 'textarea' || (tag === 'input' && ['checkbox', 'radio', 'range', 'color', 'file', 'button', 'submit', 'reset'].indexOf(inputType) < 0);
    // S250: tryb chodzenia w Prezentacji — W/S = przod/tyl, Q/E = krok w bok, A/D i strzalki lewo/prawo = obrot,
    // strzalki gora/dol = ruch, Shift = szybciej, C = kucnij/wstan, Esc/V = powrot do orbity.
    if (store.workMode === 'presentation' && scene.isWalking && scene.isWalking()) {
      // S250b: w chodzeniu klawisze ruchu dzialaja takze, gdy fokus zostal na suwaku/select z panelu swiatla
      // (wczesniej inField blokowalo WASD po przeliczeniu swiatla). Blokujemy tylko widoczne pola tekstowe;
      // ukryte pole (np. textarea zamknietego feedbacku) traktujemy jak brak fokusu.
      const tgt = e.target;
      const hiddenField = !!(tgt && tgt.closest && tgt.closest('.hidden, [aria-hidden="true"]'));
      if (textEntry && !hiddenField) return;
      if (hiddenField && tgt && typeof tgt.blur === 'function') { try { tgt.blur(); } catch (err) {} }
      // S301: Tizen daje strzalki z key="Unidentified" i keyCode 37..40 — normalizujemy do e.code.
      const wcode = walkEventCode(e);
      if (wcode === 'Escape' || wcode === 'KeyV') { e.preventDefault(); if (window.__presNavSet) window.__presNavSet('orbit'); return; }
      if (wcode === 'KeyC') {
        e.preventDefault();
        if (!e.repeat) { if (scene.walkToggleCrouch) scene.walkToggleCrouch(); if (window.__syncWalkCrouch) window.__syncWalkCrouch(); }
        return;
      }
      if (wcode === 'Enter') { e.preventDefault(); if (!e.repeat && scene.walkInteract) scene.walkInteract(); return; }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(wcode)) {
        e.preventDefault(); scene.setKey(wcode, true); return;
      }
      if (wcode === 'Space') { e.preventDefault(); return; }
    }
    // Ctrl+K — linia komend
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); if (profiles.currentProfile().commandLine === false) return; const cb = $('cmd-bar'); if (cb) cb.classList.remove('hidden'); const ci = $('cmd-input'); if (ci) ci.focus(); return; }
    if (e.key === 'Escape') {
      // S185: Esc kończy aktywne narzędzie (Metr/Ołówek) zanim odznaczy mebel.
      if (store.tool === 'measure' || store.tool === 'pencil') { interaction.clearMeasure(); setToolUI('move'); return; }
      if (document.body.classList.contains('cinema') && window.__toggleCinema) { window.__toggleCinema(false); return; }
      if (document.querySelector('#left.open, #right.open')) { closePanels(); return; }
      const ov = Array.prototype.slice.call(document.querySelectorAll('.overlay')).filter((o) => !o.classList.contains('hidden'));
      if (ov.length) { ov[ov.length - 1].classList.add('hidden'); return; }
      // S185: Esc w trybie Mebel odznacza mebel i przywraca widok wszystkich mebli (koniec izolacji S150).
      if (store.workMode === 'construction' && (store.selectedId || (store.multiSelect && store.multiSelect.length) || mebelIsolation.isActive())) {
        store.setSelectedId(null);
        store.setMultiSelect([]);
        store.setPickedGroup(false);
        scene.setSelected(null);
        mebelIsolation.leaveMode();
        if (store.hooks.refreshProps) store.hooks.refreshProps();
        return;
      }
    }
    // S250: V w Prezentacji przelacza Orbita <-> Chodzenie (skrot dla desktopu).
    if (!inField && store.workMode === 'presentation' && e.code === 'KeyV' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault(); if (window.__presNavSet) window.__presNavSet(scene.isWalking() ? 'orbit' : 'walk'); return;
    }
    // S195: read-only — tylko kamera i widok, bez edycji/skrotów.
    if (store.isReadOnly && store.isReadOnly()) {
      if (inField) return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].includes(e.code)) { scene.setKey(e.code, true); return; }
      if (e.code === 'Space') { e.preventDefault(); scene.jump(); return; }
      if (e.code === 'KeyF') { e.preventDefault(); scene.frameRoom(); return; }
      if (e.code === 'KeyH') { e.preventDefault(); if (window.__toggleCinema) window.__toggleCinema(); return; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { if (document.querySelector('.overlay:not(.hidden)')) return; e.preventDefault(); scene.rotateViewStep(e.key === 'ArrowLeft' ? -1 : 1); return; }
      return;
    }
    const keyLower = String(e.key || '').toLowerCase();
    const undoKey = (e.ctrlKey || e.metaKey) && !e.altKey && keyLower === 'z' && !e.shiftKey;
    const redoKey = (e.ctrlKey || e.metaKey) && !e.altKey && (keyLower === 'y' || (keyLower === 'z' && e.shiftKey));
    if (inField) {
      // W polach wyboru/suwakach zmiana jest zatwierdzana od razu, wiec cofnij/ponow dziala mimo fokusu.
      // W polach tekstowych/numerycznych oddajemy Ctrl+Z natywnemu cofaniu wpisywania.
      if (!textEntry && (undoKey || redoKey)) { e.preventDefault(); if (redoKey) store.redo(); else appUndo(); }
      return;
    }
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
      if (store.workMode === 'construction') {
        const toolByKey = { KeyV: 'move', KeyX: 'resize', KeyP: 'pencil', KeyM: 'measure' };
        if (toolByKey[e.code]) { e.preventDefault(); setToolUI(toolByKey[e.code]); return; }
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
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) store.redo(); else appUndo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); store.redo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); api.saveProject(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); selectAll(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') { e.preventDefault(); copySelection(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') { e.preventDefault(); pasteSelectionAction(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); }
    else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); interaction.rotateSelected(e.shiftKey ? 'y' : 'z'); }
  });
  window.addEventListener('keyup', (e) => {
    const wcode = walkEventCode(e);
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(wcode)) { scene.setKey(wcode, false); }
  });
  // S301: zgubiony focus (pilot/TV) nie zostawia wcisnietego klawisza ruchu.
  window.addEventListener('blur', () => {
    ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].forEach((c) => scene.setKey(c, false));
  });

  const pnEl = $('project-name');
  if (pnEl) {
    // S245: tapniecie nazwy projektu rozszerza pole do pelnej edycji (reszta paska chowa sie na czas pisania).
    pnEl.addEventListener('focus', () => { const tb = $('topbar'); if (tb) tb.classList.add('name-editing'); });
    pnEl.addEventListener('blur', () => { const tb = $('topbar'); if (tb) tb.classList.remove('name-editing'); });
  }
  $('project-name').oninput = (e) => {
    if (store.isReadOnly && store.isReadOnly()) return;
    store.state.name = e.target.value;
    if (store.state.versioning) versioning.noteEdit(store.state);
  };
  window.addEventListener('resize', scene.updateSize);
  initAiAssistant();
  bindPhotoQuote();
  bindAiDesigner();
  orderForm.initOrderForm({
    getProject: () => store.serializeProject(),
    getLang: () => i18n.getLang()
  });
  window.__runCommandAsync = runCommandAsync;
  const showToast = (msg) => {
    const t = $('toast'); if (!t) return;
    t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(showToast._t); showToast._t = setTimeout(() => t.classList.add('hidden'), 2400);
  };
  // S261: autodetekcja wydajnosci na starcie - slaby telefon od razu w trybie Szybkim (S211).
  // Reczny wybor z localStorage ma priorytet; mocne urzadzenie zostaje w domyslnym Normalnym.
  const applyAutoStartup = () => {
    const stored = readStoredRenderMode();
    const profile = perfAuto.detectPerfProfile(perfAuto.collectDeviceInfo(window));
    const pick = perfAuto.pickStartupRenderMode({ storedMode: stored, profile });
    if (pick.manual) {
      renderAutoChoice = false;
      applyRenderUI(pick.mode);
      return;
    }
    renderAutoChoice = true;
    if (pick.mode === 'fast') {
      applyRenderUI('fast');
      showToast(i18n.t('render.autoFastToast'));
      return;
    }
    applyRenderUI('normal', { skipApply: true }); // domyslny stan sceny to Normalny - bez zbednego withLightBusy
    // Krotki pomiar pierwszych klatek: wolne klatki (>~45 ms) -> automatycznie tryb Szybki.
    const raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame : null;
    if (!raf) return;
    perfAuto.measureFrameTime({ frames: perfAuto.MEASURE_FRAMES, raf }).then((avg) => {
      if (avg == null || !(avg > perfAuto.SLOW_FRAME_MS)) return;
      const cur = readStoredRenderMode();
      if (cur && cur !== 'auto') return; // uzytkownik wybral tryb recznie w trakcie pomiaru
      if (!renderAutoChoice) return;
      applyRenderUI('fast');
      showToast(i18n.t('render.autoFastToast'));
    }).catch(() => {});
  };
  applyAutoStartup();
  // S251: pelny ekran (mobile + desktop) i straznik przycisku Wstecz (Android/iOS PWA).
  const fsController = navBack.createFullscreenController({
    win: window,
    doc: document,
    el: document.documentElement,
    gestureTarget: $('canvas') || document,
    onHint: (msg) => showToast(msg),
    onState: (on) => {
      document.body.classList.toggle('fullscreen-active', !!on);
      const lbl = $('btn-fullscreen-lbl');
      if (lbl) lbl.textContent = i18n.t(on ? 'fs.exit' : 'fs.label');
      const lbl2 = $('btn-fullscreen-intro-lbl');
      if (lbl2) lbl2.textContent = i18n.t(on ? 'fs.exit' : 'fs.label');
      ['btn-fullscreen', 'btn-fullscreen-intro'].forEach((id) => { const b = $(id); if (b) b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    }
  });
  fsController.bind($('btn-fullscreen'));
  fsController.bind($('btn-fullscreen-intro'));
  if ($('btn-fullscreen')) $('btn-fullscreen').addEventListener('click', () => { try { closeMobileMore(); } catch (e) {} });
  fsController.restore();

  const backGuard = navBack.createBackGuard({
    win: window,
    history: window.history,
    location: window.location,
    onToast: (msg) => showToast(msg),
    toastMessage: i18n.t('fs.backHint')
  });
  // Rejestr warstw od najnizszej do najwyzszej — closeTopLayer zamyka od konca (gore stosu).
  backGuard.registerLayer({
    name: 'presentation-mode',
    open: () => store.workMode === 'presentation' && !(store.isReadOnly && store.isReadOnly()),
    close: () => { applyWorkMode('furniture'); return true; }
  });
  backGuard.registerLayer({
    name: 'cinema',
    open: () => document.body.classList.contains('cinema'),
    close: () => { if (window.__toggleCinema) window.__toggleCinema(false); else document.body.classList.remove('cinema'); return true; }
  });
  backGuard.registerLayer({
    name: 'side-panels',
    open: () => !!document.querySelector('#left.open, #right.open'),
    close: () => { closePanels(); return true; }
  });
  backGuard.registerLayer({
    name: 'ctx-menu',
    open: () => { const m = $('ctx-menu'); return !!m && !m.classList.contains('hidden'); },
    close: () => { hideCtxMenu(); return true; }
  });
  backGuard.registerLayer({
    name: 'file-menu',
    open: () => { const m = $('file-menu'); return !!m && !m.classList.contains('hidden'); },
    close: () => { closeFileMenu(); return true; }
  });
  backGuard.registerLayer({
    name: 'mobile-more',
    open: () => !!mobileMore && !mobileMore.classList.contains('hidden'),
    close: () => { closeMobileMore(); return true; }
  });
  backGuard.registerLayer({
    name: 'active-tool',
    open: () => store.tool === 'measure' || store.tool === 'pencil',
    close: () => { interaction.clearMeasure(); setToolUI('move'); return true; }
  });
  backGuard.registerLayer({
    name: 'overlays',
    open: () => Array.prototype.some.call(document.querySelectorAll('.overlay'), (o) => !o.classList.contains('hidden')),
    close: () => {
      const vis = Array.prototype.filter.call(document.querySelectorAll('.overlay'), (o) => !o.classList.contains('hidden'));
      if (!vis.length) return false;
      vis[vis.length - 1].classList.add('hidden');
      return true;
    }
  });
  backGuard.start();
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
    else if (target.kind === 'kuchnia-u' && typeof loadKuchniaUSample === 'function') loadKuchniaUSample();
    else if (target.kind === 'kuchnia-szawlowa' && typeof loadKuchniaSzawlowaSample === 'function') loadKuchniaSzawlowaSample(); // S244 // S241 TYMCZASOWY PRZYKŁAD
    applyWorkMode(req.mode);
    if (req.view) applyViewUI(req.view);
    scene.frameRoom();
    document.querySelectorAll('.overlay').forEach((o) => o.classList.add('hidden'));
    if (req.mode === 'presentation' && window.__toggleCinema) window.__toggleCinema(true);
    return true;
  };
  const demoReq = parseDemoParams(location.search, ROOM_PRESETS);
  if (demoReq && demoReq.target) applyDemoRequest(demoReq);
  // S300: API dla przycisku „Sprawdź” w „Moje uwagi” (js/feedback-view.js) — odtworzenie widoku z uwagi.
  window.__stolarzViewApi = {
    presets: ROOM_PRESETS,
    loadTarget: (target) => {
      if (!target || !target.kind) return false;
      if (target.kind === 'preset') {
        const p = ROOM_PRESETS.find((x) => x.name === target.name);
        if (!p) return false;
        loadRoomPreset(p);
        return true;
      }
      if (target.kind === 'parter') { loadParterSample(); return true; }
      if (target.kind === 'mieszkanie' && typeof loadMieszkanieSample === 'function') { loadMieszkanieSample(); return true; }
      if (target.kind === 'kuchnia-u' && typeof loadKuchniaUSample === 'function') { loadKuchniaUSample(); return true; }
      if (target.kind === 'kuchnia-szawlowa' && typeof loadKuchniaSzawlowaSample === 'function') { loadKuchniaSzawlowaSample(); return true; }
      return false;
    },
    applyWorkMode: (mode) => { applyWorkMode(mode); },
    applyViewUI: (view) => { applyViewUI(view); },
    setCamera: (cam) => {
      if (!cam || !Array.isArray(cam.pos)) return;
      scene.setCamState({ pos: cam.pos, target: Array.isArray(cam.target) ? cam.target : undefined });
    },
    setDayNight: (dn) => {
      const cb = $('sun-enabled');
      if (!cb) return;
      const want = dn !== 'night';
      if (cb.checked !== want) { cb.checked = want; cb.dispatchEvent(new Event('change')); }
      if (typeof syncDayNight === 'function') syncDayNight();
    },
    applyRenderUI: (mode) => { applyRenderUI(mode); },
    setWalk: (on) => { if (typeof window.__presNavSet === 'function') window.__presNavSet(on ? 'walk' : 'orbit', { persist: false }); }
  };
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
      withLightBusy(() => { if (scene.updateSunSteps) scene.updateSunSteps(); else if (scene.updateSun) scene.updateSun(); }, { key: 'sun', heavy: true });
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
  // S195: link read-only (?project=<slug>#p=<payload>) — wczytuje projekt i blokuje edycję.
  const roLink = versioning.parseReadOnlyLocation(location.search, location.hash);
  if (roLink) {
    if (!roLink.payload) {
      alert(i18n.t('readonly.badLink'));
    } else {
      (async () => {
        try {
          const data = await versioning.decodeProjectPayload(roLink.payload);
          if (!data || !Array.isArray(data.elements)) throw new Error('bad project');
          store.applyProjectData(data);
          store.setSelectedId(null);
          store.setMultiSelect([]);
          store.clearHistory();
          store.setReadOnly(true);
          if (store.hooks.afterStateChange) store.hooks.afterStateChange();
          if (store.hooks.afterProjectLoad) store.hooks.afterProjectLoad();
          enterReadOnlyMode();
          const verOk = versioning.verifyVersion(store.state);
          if (verOk === false) console.warn('[readonly] version hash mismatch');
          toastS195(i18n.t('readonly.loaded'));
        } catch (err) {
          console.warn('[readonly]', err);
          alert(i18n.t('readonly.badLink'));
        }
      })();
    }
  }
  if (typeof updateVersionUI === 'function') updateVersionUI();
}

const aiDesignerGlue = createAiDesignerGlue({
  closeFileMenu,
  afterStateChange,
  placeDecoration,
  placeFurniture,
  getDesignerPresetLoader: () => designerPresetLoader,
  getDesignerRestoreUi: () => designerRestoreUi
});
const { bindPhotoQuote, bindAiDesigner, appUndo } = aiDesignerGlue;
const aiPanel = createAiPanel({ closeFileMenu, tf, stripQuotesLocal, runNlCommand });
const initAiAssistant = aiPanel.initAiAssistant;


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
  // S241b: osobne miniatury dla przykładów kuchni (ikony kart Przykładów) — ?room-icon=kuchnia-u / ?room-icon=kuchnia-szawlowa.
  if (slug === 'kuchnia-u') {
    store.setRoom({ width: 3000, height: 2500, depth: 4000 });
    store.setSlope(0);
    store.setSlopeAngle(40);
    const stl = SAMPLE_STYLE['Kuchnia'] || { wall: '#e9e3d6', floor: '#b07a45', type: 'planks' };
    store.setWallBand(stl.band || { enabled: false, height: 1200, color: '#a8c8d8' });
    store.setWallColor(stl.wall);
    store.setFloorColor(stl.floor);
    store.setFloorType(stl.type);
    store.setFloorPreset(stl.preset || '');
    store.state.elements = [];
    store.state.groups = [];
    store.state.hardware = [];
    store.clearOpenings();
    store.clearPlanWalls();
    store.setPlanStairs([]);
    store.setPlanLabels([{ x: 0, z: 0, name: i18n.t('demo.kuchniaU') }]);
    kitchen.setKitchenRun(null);
    buildKuchniaU();
    store.setSelectedId(null);
    store.setMultiSelect([]);
  } else if (slug === 'kuchnia-szawlowa') {
    const stl = kuchniaSzawlowaStyle();
    store.setRoom({ width: KUCHNIA_SZAWLOWA_ROOM.width, height: KUCHNIA_SZAWLOWA_ROOM.height, depth: KUCHNIA_SZAWLOWA_ROOM.depth });
    store.setSlope(0);
    store.setSlopeAngle(40);
    store.setWallBand(stl.band || { enabled: false, height: 1200, color: '#a8c8d8' });
    store.setWallColor(stl.wall);
    store.setFloorColor(stl.floor);
    store.setFloorType(stl.type);
    store.setFloorPreset(stl.preset || '');
    store.state.elements = [];
    store.state.groups = [];
    store.state.hardware = [];
    store.clearOpenings();
    store.clearPlanWalls();
    store.setPlanStairs([]);
    store.setPlanLabels([{ x: 0, z: 0, name: i18n.t('demo.kuchniaSzawlowa') }]);
    kitchen.setKitchenRun(null);
    buildKuchniaSzawlowa();
    // S241b: miniatura bez lamp i bez photoreal — w SwiftShader pełny render szawlowej nie oddaje klatki (16 min); meble i dekoracje zostają.
    store.state.elements = store.state.elements.filter((e) => !decorations.isLampElement(e));
    scene.setPhotoreal(false); scene.setFastRender(true);
    store.setSelectedId(null);
    store.setMultiSelect([]);
  } else if (slug === 'mieszkanie') {
    store.setRoom({ width: MIESZKANIE.w, height: MIESZKANIE.h, depth: MIESZKANIE.d });
    store.setSlope(0);
    store.setSlopeAngle(40);
    store.setWallBand(MIESZKANIE_STYLE.band || { enabled: false, height: 1200, color: '#a8c8d8' });
    store.setWallColor(MIESZKANIE_STYLE.wall);
    store.setFloorColor(MIESZKANIE_STYLE.floor);
    store.setFloorType(MIESZKANIE_STYLE.type);
    store.setFloorPreset(MIESZKANIE_STYLE.preset || '');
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
  }
  if (preset) {
    store.setRoom({ width: preset.w, height: preset.h, depth: preset.d });
    store.setSlope(preset.slope || 0);
    store.setSlopeAngle(preset.slopeAngle || 40);
    const stl = SAMPLE_STYLE[preset.name] || { wall: '#e9e3d6', floor: '#b07a45', type: 'planks' };
    store.setWallBand(stl.band || { enabled: false, height: 1200, color: '#a8c8d8' });
    store.setWallColor(stl.wall);
    store.setFloorColor(stl.floor);
    store.setFloorType(stl.type);
    store.setFloorPreset(stl.preset || '');
    store.state.elements = [];
    store.state.groups = [];
    store.state.hardware = [];
    store.clearOpenings();
    store.clearPlanWalls();
    store.setPlanStairs([]);
    store.setPlanLabels([{ x: 0, z: 0, name: preset.name }]);
    kitchen.setKitchenRun(ROOM_KITCHEN_RUN[preset.name] || null);
    (ROOM_OPENINGS[preset.name] || []).forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w, o)); // S198: przekaż winType itd.
    (ROOM_FURNISH[preset.name] || []).forEach((f) => {
      if (f.kitchenRun) kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
      else if (f.dec) placeDecoration(f.dec, f.x, f.z, f.ry || 0, f.y || 0, f);
      else if (f.cabinet) cabinet.placeCabinetConfig(f.cabinet, { x: f.x, z: f.z, y: f.y || 0, ry: f.ry || 0, material: f.material, openDoors: f.openDoors });
      else placeFurniture(f.kind, f.x, f.z, f.ry || 0, f.material, f.y, f.overrides);
    });
    store.setSelectedId(null);
    store.setMultiSelect([]);
  }
  if (slug === 'garaz') store.state.elements = store.state.elements.filter((e) => e.appliance !== 'tire-rack-ceiling'); // S311: sufitowy stojak na opony nie wisi w powietrzu przy sufitem
  scene.updateGrid();
  scene.updateRoom();
  scene.buildScene();
  scene.applyHighlight();
  scene.frameRoom({ zoom: slug === 'kuchnia-szawlowa' ? 1.35 : 0.84 });
  scene.setFastRender(true); // S311: miniatury w trybie Szybkim (jak kuchnia szałwiowa) — jasne, spójne światło i szybki render w SwiftShader
  applyRoomIconCamera(scene, store.room, slug); // S311: wspólny kadr 3/4 z góry (wzór: kuchnia szałwiowa) — ściany bliższe kamerze ukryte
  scene.setRoomIconMode(true); // jasne tło ikony po frameRoom (updateSun ustawia ciemne w trybie Szybkim)
  let frames = 0, idle = 0;
  const t0 = performance.now();
  function loop() {
    if (window.__roomIconPause) return; // S311: pauza pętli przed zrzutem miniatury (screenshot nie konkuruje z rAF WebGL)
    requestAnimationFrame(loop);
    scene.controls.update();
    scene.updateRoomVisibility();
    scene.renderFrame();
    frames++;
    window.__roomIconFrames = frames;
    if (scene.modelsLoading()) idle = 0; else idle++;
    if (frames > 5 && (idle > 10 || performance.now() - t0 > 25000)) { window.__roomIconReady = true; window.__roomIconPause = true; } // S311: po gotowej klatce zatrzymaj pętlę (statyczna miniatura; screenshot nie czeka na kolejny ciężki frame)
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
  if (roomIconSlug && (roomIconSlug === 'mieszkanie' || roomIconSlug === 'kuchnia-u' || roomIconSlug === 'kuchnia-szawlowa' || Object.keys(ROOM_IMAGES).some((k) => ROOM_IMAGES[k] === roomIconSlug))) { bootRoomIcon(roomIconSlug); scheduleHideSplash(); return; }
  const iconKind = params.get('icon');
  if (iconKind && (templates.PARAM_DEFS[iconKind] || decorations.decorationById(iconKind) || kitchen.KITCHEN_TYPES.some((t) => t.kind === iconKind))) { bootIcon(iconKind); scheduleHideSplash(); return; }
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
  initXrModeButtons();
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
  let loopErrLogged = false;
  function loop() {
    requestAnimationFrame(loop);
    if ((vr && vr.isActive()) || (ar && ar.isActive())) return;
    // S250b: wyjatek w ktorejkolwiek z funkcji pomocniczych nie moze zatrzymac rysowania sceny
    // (kamera/animacje/UI) — inaczej Prezentacja wyglada jak „zamrozona”, a zrzut z feedbacku ja odblokowuje.
    try {
      if (!(scene.isWalking && scene.isWalking())) scene.controls.update();
      scene.updateAnimations();
      scene.updateRoomVisibility();
      updateSelToolbar();
      statsTick();
    } catch (err) {
      if (!loopErrLogged) { loopErrLogged = true; try { console.error('[loop]', err); } catch (e) {} }
    }
    try { scene.renderFrame(); } catch (err) {
      if (!loopErrLogged) { loopErrLogged = true; try { console.error('[loop] renderFrame:', err); } catch (e) {} }
    }
  }
  loop();
  scheduleHideSplash();
}

store.hooks.afterStateChange = afterStateChange;
store.hooks.syncCeilingLight = syncCeilingLightUI;
store.hooks.refreshProps = () => {
  props.refreshProps();
  updateSideBadges();
  // S145: w trybie Mebel zmiana zaznaczenia przełącza izolację na wybrany mebel (brak wyboru -> przywróć wszystko).
  if (store.workMode === 'construction') mebelIsolation.syncSelection();
  syncXrBarLabels(); // S272: Pokoj + zaznaczony mebel = Montuj w AR
};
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
