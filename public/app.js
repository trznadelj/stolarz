import { installTvBootDiag } from './js/tv-boot-diag.js'; // S529: licznik startu/limit fetch (tylko TV/?debug)
import * as store from './js/store.js';
import * as scene from './js/scene.js';
import * as interaction from './js/interaction.js';
import * as templates from './js/templates.js';
import * as templatePicker from './js/template-picker.js';
import * as moduleLibrary from './js/module-library.js';
import * as decorations from './js/decorations.js';
import * as windowTypes from './js/window-types.js';
import * as planOpenings from './js/plan-openings.js';
import * as planUI from './js/plan-ui.js'; import * as planDimEdit from './js/plan-dim-edit.js'; // S685: wymiar z rzutu
import * as bom from './js/bom.js';
import * as pricing from './js/pricing.js';
import * as cut from './js/cut.js';
import * as quote from './js/quote.js';
import * as production from './js/production.js';
import * as measurement from './js/measurement.js';
import * as versioning from './js/versioning.js';
import * as api from './js/api.js';
import * as ui from './js/ui.js';
import * as floatMenu from './js/float-menu.js';
import * as materialPicker from './js/material-picker.js';
import * as modePanels from './js/mode-panels.js';
import * as i18n from './js/i18n.js';
import * as floorLib from './js/floor-library.js';
import * as analytics from './js/analytics.js';
import * as xrModeBar from './js/xr-mode-bar.js';
import * as tvMode from './js/tv-mode.js';
import * as tvDiag from './js/tv-diag.js'; // S347: nakladka diagnostyczna pilota/zdarzen TV
import { walkEventCode } from './js/walk-mode.js';
import * as navBack from './js/nav-back.js';
import * as orderForm from './js/order-form.js';
import * as perfAuto from './js/perf-auto.js';
import { parseDemoParams, demoSlugForName, buildDemoUrl } from './js/demo-link.js';
import { parseShareId, parseShareManifest, shareManifestUrl, shareAssetUrl } from './js/share-manifest.js';
import { showBusy, hideBusy } from './js/busy.js';
import { withLightBusy, LIGHT_BUSY_DEBOUNCE } from './js/light-busy.js';
import { applyRoomIconCamera } from './js/room-icon-camera.js'; // S311: wspólny kadr miniaturek pokoi
import { exampleRenderPhoto } from './js/example-renders.js'; // S346: offline rendery 3D dla wybranych przykładów
import { parterPlanThumb } from './js/parter-plan-thumb.js'; // S421: miniatura planu parteru (SVG)
import { normalizeTileBand, tileStyleById, BAND_WALL_KEYS, bandWallSelection, bandBottomMm, applyBandForm, normalizeBandType, DEFAULT_LAMEL_COLOR } from './js/element-catalog.js';
import * as THREE from 'three';
import * as hints from './js/hints.js';
import { SLIDING_SYSTEMS } from './js/sliding-systems.js';
import * as nlp from './js/nlp.js';
import * as nlpGeometry from './js/nlp-geometry.js';
import { bindDemos } from './js/app-demos.js';
import { bindRuntime } from './js/app-runtime.js';
import { bindShare } from './js/app-share.js'; import * as bakedLight from './js/baked-light.js'; // S681: przełącznik oświetlenia wypieczonego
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
import { buildKuchniaSzawlowa, KUCHNIA_SZAWLOWA_ROOM, kuchniaSzawlowaStyle } from './js/demo-kuchnia-szawlowa.js'; // S244 // S241 TYMCZASOWY PRZYKŁAD (kuchnia w U — do usunięcia)
import { buildKuchniaWow, KUCHNIA_WOW_ROOM, kuchniaWowStyle } from './js/demo-kuchnia-wow.js'; // S372: Kuchnia WOW (2026)
import * as refKitchens from './js/demo-kuchnie-ref.js'; // S442/S444: kuchnie referencyjne: 'kuchnia-ref-01', 'kuchnia-ref-02', 'kuchnia-ref-03', 'kuchnia-ref-04', 'kuchnia-ref-05', 'kuchnia-ref-06', 'kuchnia-ref-07', 'kuchnia-ref-08', 'kuchnia-ref-09', 'kuchnia-ref-10'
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
import { openPanelAddDialog, addShelfNow } from './js/panel-add.js';
import { showUndoToast as showUndoToastBar } from './js/undo-bar.js'; // S483: toast z akcją „Cofnij”
import { initCoach } from './js/coach.js';
import { authModalA11y } from './js/modal-a11y.js'; // S490: focus-trap + Esc + aria-label w głównych modalach // S486: dymki-coach „Pierwszy projekt w 4 dotknięciach”
import { initBuildNext } from './js/build-next.js';
import { initAddHub } from './js/add-hub.js'; // S478: jeden hub „+ Dodaj” (FAB)
import { createAiFurniture } from './js/app-ai-furniture.js';
import { applySampleCamera } from './js/sample-camera.js';
import { applySampleShot, iconSceneName } from './js/shot-library.js'; // S476: kadry z biblioteki (hero 28–35 mm / detal / 3/4)
import { applyStartCamera, roomDims } from './js/shot-library.js'; // S501: ?demo= startuje z hero (kuchnie demo)
import { initS404UX } from './js/s404-ux.js';
import { addAdjacentPanel, ADJACENT_MENU } from './js/panel-adjacent.js';
import { createDraft } from './js/draft.js';
import { draftHasContent, shouldAutoRestoreDraft } from './js/draft.js';
import { bindImportMenu } from './js/import-menu.js'; // S413/S414: import CSV/DXF płyt
import { syncLampBrightnessUI, syncCeilingLightUI, updateSideBadges } from './js/status-ui.js';
import { updateSelToolbar } from './js/sel-toolbar.js';
import { updateBoolBar, addToBoolSelection } from './js/bool-bar.js'; // S573: pasek Suma / Odejmij (A−B) / Przecięcie przy >= 2 bryłach
import { showPkgToast } from './js/pkg-toast.js'; // S573: toast „Paczka ZIP pobrana” nad oknem
import { selectionMoveIds, translateSelection, rotateSelectionBy, elementBoxFor, boxForIds, collectSceneBoxes, currentVisualFacingDeg, selectTargetByQuery } from './js/ai-selection.js';
import { createRunCommand } from './js/app-command.js';
import { createAiChat } from './js/app-ai-chat.js';
import { createLibraryUI, selectAll } from './js/app-library.js';
import * as userlibActions from './js/userlib-actions.js'; import { applyLeftPanelMode } from './js/panel-mode-state.js'; // S740: lewy panel w Prezentacji/Pokoju domyślnie zwinięty (wybór per tryb)
import { initRenderXraySub } from './js/render-xray-sub.js'; import { installFpsCounter } from './js/fps-counter.js'; // S728 podmenu X-ray; S735 licznik FPS (#fps-toggle)
const $ = store.$;
initRenderXraySub(); installFpsCounter(); // S735: licznik FPS z localStorage (domyslnie OFF)
const aiChat = { messages: [], lastTarget: null, lastMoveDir: null };
const IS_ANDROID = /Android/i.test(navigator.userAgent || '');
// S573: czy opcje ray-* maja byc widoczne (Android / brak WebGL2 / slaby GPU -> ukryte, bez alertu).
function raytraceUiAvailable() { let w = false; try { w = !!(scene.raytraceSupported && scene.raytraceSupported()); } catch (e) {} let info = {}; try { info = perfAuto.collectDeviceInfo(typeof window !== 'undefined' ? window : null) || {}; } catch (e) {} return perfAuto.raytraceMenuAvailable({ android: IS_ANDROID, webgl2: w, userAgent: info.userAgent, gpuRenderer: info.gpuRenderer }); }
// S249: tryb telewizora (Samsung Tizen) — UA SmartTV/Tizen/SamsungBrowser + brak hover albo ?tv=1 / ?telewizor=1.
const TV_MODE = tvMode.detectTvMode({
  search: (typeof location !== 'undefined' ? location.search : ''),
  userAgent: (typeof navigator !== 'undefined' ? navigator.userAgent : ''),
  hoverNone: (typeof window !== 'undefined' && typeof window.matchMedia === 'function') ? window.matchMedia('(hover: none)').matches : true
});
if (TV_MODE && document.body) document.body.classList.add('tv-mode');

// S406: tryb Mebel izoluje zaznaczony mebel (cała grupa / luźne płyty); bez kadrowania kamery.
const mebelView = modePanels.createMebelView({
  scene,
  getElements: () => (store.state && store.state.elements) || [],
  getMode: () => store.workMode,
  getSelection: () => ({ selectedId: store.selectedId, multiSelect: store.multiSelect, pickedGroup: store.pickedGroup })
});
window.addEventListener('stolarz-xr-restored', () => {
  if (store.workMode === 'construction') mebelView.reapply();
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
    ['art', 'frame', 'matte', 'color', 'image', 'imageAspect', 'lightOn', 'open', 'flipX', 'curtainOpen', 'sinkType', 'sinkColor', 'sinkDrainSide', 'basinDepth', 'faucetType', 'faucetColor', 'faucetMount', 'hingeSide', 'catWalk', 'catWalkArea', 'tvNews'].forEach((k) => { if (over[k] !== undefined) el[k] = over[k]; });
    if (over.tvStandby !== undefined) el.tvStandby = over.tvStandby; // S519: TV w trybie czuwania (hotel) — nocą ekran ciemny
  }
  store.state.elements.push(el);
}

// Buduje element dekoracji: model GLB lub sprzęt proceduralny (AGD).
function decorationElement(dec, x, z, ry, y) {
  if (dec.proc) {
    const pel = {
      id: store.newId(), type: 'appliance', appliance: dec.proc, name: i18n.t(dec.labelKey),
      materialId: dec.materialId || (store.state.materials && store.state.materials[0] && store.state.materials[0].id) || 'm-white18', width: dec.width || 600, height: dec.height || 200, depth: dec.depth || 500, grain: 0, // S638: bezpieczny fallback materiału (ikony bez materiałów nie rzucają boot-error)
      transform: { x, y: dec.hanging ? ceilingYAt(x) : (y || 0), z, rx: 0, ry: ((ry || 0) * Math.PI) / 180, rz: 0 }
    };
    if (dec.art) pel.art = dec.art;
    if (dec.color) pel.color = dec.color;
    if (dec.fill) pel.fill = dec.fill; // S402: misa z oliwkami
    if (dec.faucetType) { pel.faucetType = dec.faucetType; pel.faucetMount = dec.faucetMount || 'deck'; if (dec.faucetColor) pel.faucetColor = dec.faucetColor; }
    if (dec.grilleType) pel.grilleType = dec.grilleType;
    if (dec.frame) pel.frame = dec.frame;
    if (dec.matte !== undefined) pel.matte = dec.matte;
    if (dec.wallGap != null) pel.wallGap = dec.wallGap;
    // S407: lampy w pokojach przykładowych domyślnie wg pory dnia (dzień OFF, noc ON) — bez wymuszania lightOn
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
const { refreshDraftButton, saveDraftSoon, renderDraftHistory, markRestored } = draftOps;
draftOps.setDemoCheck(() => !!activeDemoSlug); // S524: otwarty przykład/demo nie nadpisuje szkicu użytkownika (po F5 wraca szkic albo pusty pokój)

function afterStateChange() {
  if (furnitureDetail.isOpen()) furnitureDetail.close();
  saveDraftSoon();
  $('project-name').value = store.state.name;
  scene.buildScene(); if (interaction.refreshGuideHud) interaction.refreshGuideHud();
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
  const hasKitchenRun = !!(store.state && store.state.kitchenRun && Array.isArray(store.state.kitchenRun.items) && store.state.kitchenRun.items.length);
  const kbr = $('btn-kitchen-resume');
  if (kbr) kbr.classList.toggle('hidden', !hasKitchenRun);
  const kbrHub = $('ah-kitchen-resume'); // S559: kafel „Edytuj kuchnię (2D)" w hubie Dodaj (telefon)
  if (kbrHub) kbrHub.classList.toggle('hidden', !hasKitchenRun);
  store.updateUndoButtons();
  coach.projectChanged(store.state && store.state.elements ? store.state.elements.length : 0); // S486: pierwszy element → krok 2/4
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
  if (type === 'shelf') { addShelfNow({ afterStateChange, setSelected: scene.setSelected }); return; }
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
  if (type === 'panel') { openPanelAddDialog({ afterStateChange, setSelected: scene.setSelected }); return; }
  else if (type === 'door') el = store.newDoor({ name: i18n.t('n.door') + ' ' + (store.state.elements.length + 1) });
  else el = store.newDrawer({ name: i18n.t('n.drawer') + ' ' + (store.state.elements.length + 1) });
  el.transform.x = (Math.random() * 400) - 200;
  el.transform.z = (Math.random() * 400) - 200;
  el.transform.y = (el.height || 100) / 2;
  store.setMultiSelect([]);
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

let appToast = null;
// S543: leniwy import modulow potrzebnych dopiero po akcji uzytkownika (mniej JS na starcie, krotszy dlugi task).
const _lazyMods = new Map();
async function lazyLoad(rel, label) {
  if (_lazyMods.has(rel)) return _lazyMods.get(rel);
  let busyOn = false;
  try { showBusy(label || i18n.t('busy.loading'), { delay: 150 }); busyOn = true; } catch (e) {}
  try { const m = await import(rel); _lazyMods.set(rel, m); return m; }
  catch (e) { console.warn('[lazy] ' + rel, e); try { if (appToast) appToast(i18n.t('lazy.loadError')); } catch (x) {} return null; }
  finally { if (busyOn) { try { hideBusy(); } catch (e) {} } }
}
// props.js: synchroniczna nakladka — pierwsze uzycie laduje modul po pierwszej ramce (panel wypelnia sie chwile pozniej).
let _propsMod = null, _propsLoading = false;
function loadPropsMod() { if (_propsMod || _propsLoading) return; _propsLoading = true; import('./js/props.js').then((m) => { _propsMod = m; _propsLoading = false; try { m.refreshProps(); } catch (e) {} }).catch((e) => { _propsLoading = false; console.warn('[lazy] props.js', e); }); }
// S543: props.js laduje sie dopiero gdy jest co pokazac (zaznaczenie/linie/twarz) — na starcie wystarczy statyczny #props-empty
const props = { refreshProps() { if (_propsMod) { try { _propsMod.refreshProps(); } catch (e) {} return; } const hasSel = !!(store.selectedId || store.selectedFaceId || (store.selectedLineIds && store.selectedLineIds.length) || (store.selectedGuideIds && store.selectedGuideIds.length)); if (!hasSel) return; loadPropsMod(); } };
// drc.js: nakladka sync dla istniejacych wywolan (ctx.runDRC) — po zaladowaniu prawdziwe wyniki, wczesniej puste + dociagniecie w tle.
let _drcMod = null, _drcLoading = false;
function ensureDrc() { if (_drcMod) return Promise.resolve(_drcMod); if (_drcLoading) return Promise.resolve(null); _drcLoading = true; return import('./js/drc.js').then((m) => { _drcMod = m; _drcLoading = false; return m; }).catch((e) => { _drcLoading = false; console.warn('[lazy] drc.js', e); return null; }); }
const drc = { drcHTML() { return _drcMod ? _drcMod.drcHTML() : ''; }, autoFix() { return _drcMod ? _drcMod.autoFix() : 0; }, runDRC() { if (!_drcMod) { ensureDrc(); return []; } return _drcMod.runDRC(); } };
const elementActions = createElementActions({ afterStateChange: () => afterStateChange(), onToast: (msg) => { if (appToast) appToast(msg); }, onUndoToast: (msg) => { try { showUndoToastBar(document, { message: msg, undoLabel: i18n.t('undo.undo'), onUndo: () => { const ub = document.getElementById('btn-undo'); if (ub && !ub.disabled) ub.click(); } }); } catch (e) { if (appToast) appToast(msg); } } });
const { deleteSelected, removeConnectionsFor, ungroup, deleteAssembly, deleteGroupAll, detachAssembly, addHardware } = elementActions;
const coach = initCoach({ $, doc: document, win: window });
const a11y = authModalA11y({ doc: document, win: window, t: (k) => i18n.t(k) }); // S490: A11Y — focus-trap/Esc w głównych modalach, aria-label ikon // S486: dymki-coach po pierwszym dodaniu elementu (raz na przeglądarkę)





let renderModeApply = null;
let renderAutoChoice = false; // S261: true gdy tryb wybrany automatycznie (Auto)
const RENDER_LABEL_KEY = {
  'normal': 'render.normal', 'fast': 'render.fast', 'photo': 'render.photo',
  'ray-fast': 'render.rayFast', 'ray-fast-denoise': 'render.rayFastDenoise',
  'ray-smooth': 'render.raySmooth', 'ray-smooth-denoise': 'render.raySmoothDenoise',
  'ray-best': 'render.rayBest', 'ray-best-denoise': 'render.rayBestDenoise'
};
const RENDER_MODES = ['normal', 'fast', 'photo', 'ray-fast', 'ray-fast-denoise', 'ray-smooth', 'ray-smooth-denoise', 'ray-best', 'ray-best-denoise'];

function applyRenderUI(mode, opts) {
  const m = RENDER_MODES.indexOf(mode) >= 0 ? mode : 'normal';
  const lb = $('render-label');
  if (lb) { lb.textContent = i18n.t(RENDER_LABEL_KEY[m] || 'render.normal'); lb.dataset.renderMode = m; } // S602: bez data-i18n (applyI18n resetowal etykiete na Normalny)
  const ic = $('render-icon');
  if (ic) ic.textContent = m === 'fast' ? '⚡' : (m.indexOf('ray') === 0 ? '✦' : (m === 'photo' ? '◉' : '◐'));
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

const aiChatOps = createAiChat({ aiChat, runCommand: (t) => runCommand(t), selectTargetByCommand, executeMoveTo, runOpenClose, tf, stripQuotesLocal });
const { runNlCommand } = aiChatOps;

async function runCommandAsync(text) {
  const t = String(text || '').trim();
  if (!t) return '';
  // S709: nl/powiedz w linii komend idą do parsera nlp.run (app-command) — nie do asystenta AI
  return runCommand(t);
}

const runCommand = createRunCommand({
  showHelp, stripQuotesLocal, parseKV, AXIS_MODES, applyAxisLockUI, applyViewUI, tf, addElement, deleteSelected, translateSelection, rotateSelectionBy, selectTargetByQuery, groupSelected, cloneInPlace, captureSelection, copySelection, pasteSelectionAction, toggleStats, appUndo: () => appUndo(), ungroup, detachAssembly, selectTargetByCommand, runSetShelves, runOpenClose, RENDER_MODES, applyRenderUI, syncCeilingLightUI, saveDraftSoon, withLightBusy, applyDecoration, applyWorkMode: (m) => applyWorkMode(m), openKitchen: () => kitchen.openKitchen() // S716: mode/kuchnia
});

// S652: wspólne otwarcie kreatora szafy z presetem (alias szablonu „szafa przesuwna” → doorMode sliding)
const openClosetPreset = async (preset) => { const tp = $('overlay-templates'); if (tp) tp.classList.add('hidden'); const cl = await lazyLoad('./js/closet.js'); if (!cl) return; cl.openClosetDialog({ afterStateChange: () => afterStateChange(), setSelected: (id) => scene.setSelected(id), frameElements: (ids) => scene.frameElements(ids), afterBuild: () => buildNext.show() }, preset || null); };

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
    b.onclick = () => { if (t.kind === 'szafa-przesuwna') { openClosetPreset({ doorMode: 'sliding', slideLeaves: 2, width: 2000, height: 2200, depth: 620 }); return; } const res = templates.applyTemplate(t.kind); $('overlay-templates').classList.add('hidden'); if (res && scene.frameElements) { const ids = store.state.elements.filter((e) => e.groupId === res.gid).map((e) => e.id); if (ids.length) scene.frameElements(ids); } }; // S420/S652: auto-fit po szablonie; szafa przesuwna = alias kreatora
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
        $('overlay-templates').classList.add('hidden'); if (store.hooks && typeof store.hooks.setTool === 'function') store.hooks.setTool('move'); // S430: po szablonie Przesun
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

const { renderLibrary } = createLibraryUI();

// S343: wspólna akcja „Zapisz do moich szkiców…” — pasek zaznaczenia, menu PPM i okno Szablony.
async function saveSelectionToUserLibrary() {
  const setStatus = (msg) => { if ($('userlib-status')) $('userlib-status').textContent = msg || ''; };
  try { await ensureUserLibrary(); } catch (err) {
    if (appToast) appToast(i18n.t('userlib.loadError'));
    setStatus(i18n.t('userlib.loadError'));
    return null;
  }
  const res = userlibActions.runSaveAction({
    save: (name) => userLibrary.saveSelection(name),
    prompt: (msg, def) => window.prompt(msg, def)
  });
  if (res && res.saved) {
    if (appToast) appToast(i18n.t('userlib.savedToast').replace('{name}', res.saved.name));
    setStatus(i18n.t('userlib.saved') + ' ' + res.saved.name);
    renderTemplates();
    return res.saved;
  }
  if (res && res.error === 'noSel') { if (appToast) appToast(i18n.t('userlib.noSel')); setStatus(i18n.t('userlib.noSel')); }
  else if (res && res.error === 'save' && appToast) appToast(i18n.t('userlib.saveErr'));
  return null;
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
  // S350: szybkie otwórz/zamknij drzwi z menu kontekstowego (PPM / długie przytrzymanie).
  if (el && (el.type === 'door' || el.type === 'drawer')) html += item('🚪 ' + (el.open ? i18n.t('p.closeDoor') : i18n.t('p.openDoor')), 'doorToggle');
  // S573: dodaj do zaznaczenia (telefon: dlugie przytrzymanie / desktop: PPM) — potrzebne do Suma / Odejmij (A−B) / Przecięcie
  if (el && ['panel', 'door', 'drawer', 'frame', 'csg'].indexOf(el.type) >= 0) html += item('➕ ' + i18n.t('bool.ui.multiAdd'), 'multiadd');
  html += '<div class="ctx-sep"></div>' + item('⧉ Duplikuj', 'dup');
  // S343: zapisz zaznaczony mebel do biblioteki użytkownika („moje szkice").
  const saveItem = userlibActions.ctxSaveMenuItem(el, i18n.t);
  if (saveItem) html += item('💾 ' + saveItem.label, saveItem.act);
  if (grp) {
    html += '<div class="ctx-sep"></div>';
    if (creatorItem) html += item(creatorItem.label, creatorItem.act);
    html += item('🔍 Szczegóły mebla', 'detail');
    html += grp.assembly ? item('Rozgrupuj (ręczna edycja)', 'detach') : item('Rozgrupuj', 'ungroup');
    html += item('🗑 Usuń cały mebel', 'delgroup', true);
  } else if (el && ['panel', 'door', 'drawer', 'frame'].indexOf(el.type) >= 0) {
    // S337: pojedynczy element (bez grupy) też ma podgląd szczegółów.
    html += '<div class="ctx-sep"></div>' + item('🔍 ' + i18n.t('fd.btnElement'), 'detail');
  }
  // S338: płyta — dodaj płytę przyległą w każdą stronę (bez wpisywania wymiarów).
  if (el && el.type === 'panel') {
    html += '<div class="ctx-sep"></div>' + ADJACENT_MENU.map(([s, k]) => item('▭ ' + i18n.t(k), 'adj:' + s)).join('');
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
    isIgnored: () => scene.getView() === 'iso' || store.workMode === 'presentation' || (scene.isWalking && scene.isWalking()), // S541/S581: Prezentacja i chodzenie bez long-press picka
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
    else if (act === 'doorToggle') { if (el && (el.type === 'door' || el.type === 'drawer')) { el.open = el.open ? 0 : 1; store.hooks.refreshProps(); } }
    else if (act === 'multiadd') {
      // S573: dodaj do zaznaczenia z zachowaniem kolejnosci A, B (pierwszy zaznaczony = A, nowy = B)
      const base = store.pickedGroup ? [store.selectedId] : store.multiSelect;
      const cur = addToBoolSelection(base, store.selectedId, elId);
      store.setMultiSelect(cur);
      store.setPickedGroup(false);
      store.setSelectedId(elId);
      scene.setSelected(elId);
      try { if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps(); } catch (err) {}
    }
    else if (act.indexOf('adj:') === 0) { store.setMultiSelect([]); store.setSelectedId(elId); addAdjacentPanel(act.slice(4), { setSelected: (id) => scene.setSelected(id) }); }
    else if (act === userlibActions.SAVE_ACT) { store.setSelectedId(elId); store.setPickedGroup(!!(el && el.groupId)); saveSelectionToUserLibrary(); }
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

// S387: przełącznik uchwytów w całym projekcie (Pomieszczenie → Wygląd).
function syncHandleModeUI() { const sel = $('project-handle-mode'); if (sel) sel.value = store.getHandleMode ? store.getHandleMode() : 'auto'; const on = !!(store.getNoHandles && store.getNoHandles()); /* S603 */ const cb = $('project-no-handles'); if (cb) cb.checked = on; const mm = $('mm-no-handles'); if (mm) mm.setAttribute('aria-pressed', on ? 'true' : 'false'); }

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
  // S355: kreator „Szafka z płyt” — wejście w oknie Szablony (nie w panelu Dodaj).
  const buildNext = initBuildNext({ $ }); // S470: pasek „Co dalej?” po zbudowaniu mebla z kreatora (Lista części / Zakupy / Rozkrój / Instrukcja)
  const btnQuickCabinet = $('btn-quick-cabinet');
  if (btnQuickCabinet) btnQuickCabinet.onclick = async () => {
    const tp = $('overlay-templates'); if (tp) tp.classList.add('hidden');
    const qc = await lazyLoad('./js/quick-cabinet.js'); if (!qc) return; // S543: lazy kreator z plyt
    qc.openQuickCabinetDialog({ afterStateChange: () => afterStateChange(), setSelected: (id) => scene.setSelected(id), frameElements: (ids) => scene.frameElements(ids), afterBuild: () => buildNext.show() });
  };
  // S597: kreator szafy wnękowej / garderoby — wejście w oknie Szablony (Kreatory) i hubie Dodaj.
  const btnCloset = $('btn-closet');
  if (btnCloset) btnCloset.onclick = async () => {
    const tp = $('overlay-templates'); if (tp) tp.classList.add('hidden');
    const cl = await lazyLoad('./js/closet.js'); if (!cl) return;
    cl.openClosetDialog({ afterStateChange: () => afterStateChange(), setSelected: (id) => scene.setSelected(id), frameElements: (ids) => scene.frameElements(ids), afterBuild: () => buildNext.show() });
  };
  // S369: „AI mebel” — wejście w oknie Szablony (Kreatory), dialog BYOK + silnik S368.
  const btnAiFurniture = $('btn-ai-furniture');
  if (btnAiFurniture) btnAiFurniture.onclick = () => {
    const tp = $('overlay-templates'); if (tp) tp.classList.add('hidden');
    aiFurniture.open();
  };
  initS404UX({ aiFurniture });
  const btnLibrary = $('btn-library');
  if (btnLibrary) btnLibrary.onclick = () => {
    renderLibrary();
    $('overlay-library').classList.remove('hidden');
  };
  const tplSearch = $('templates-search');
  if (tplSearch) tplSearch.oninput = () => renderTemplates();
  const setUserLibStatus = (msg) => { if ($('userlib-status')) $('userlib-status').textContent = msg || ''; };
  if ($('userlib-save-btn')) $('userlib-save-btn').onclick = () => { saveSelectionToUserLibrary(); };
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
  const moreNodes = ['tool-group', 'assist-wrap', 'grid-wrap', 'layer-wrap', 'btn-daynight', 'btn-cinema', 'btn-shot-png', 'plan-file-wrap', 'plan-opts-wrap', 'plan-add-wrap'] // S713: +Dodaj w arkuszu Więcej na telefonie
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
    syncMobileMore(); { const mpn = $('mm-project-name'); if (mpn) mpn.textContent = ($('project-name') && $('project-name').value) || ''; }
    mobileMore.classList.remove('hidden');
    mobileMore.setAttribute('aria-hidden', 'false');
    document.body.classList.add('more-open');
  };
  if ($('btn-more')) $('btn-more').onclick = () => { if (mobileMore && !mobileMore.classList.contains('hidden')) closeMobileMore(); else openMobileMore(); };
  if ($('mobile-more-backdrop')) $('mobile-more-backdrop').onclick = closeMobileMore;
  if ($('mobile-more-close')) $('mobile-more-close').onclick = closeMobileMore;
  // S245: FAB "+ Dodaj" (mobile) i skroty w arkuszu "Wiecej narzedzi" (Elementy / Wlasciwosci / Zapisz).
  // S478: FAB „+ Dodaj” otwiera jeden hub (Szablon · Kreator · AI mebel · Przykłady · Import · Pusty pokój) zamiast panelu Dodaj.
  const addHub = initAddHub({ $ });
  if ($('fab-add')) $('fab-add').onclick = () => { addHub.toggle(); };
  // S649: ten sam hub na desktopie i telefonie — „Panel” w nagłówku huba wysuwa pełny panel boczny (Elementy, materiały, światło).
  if ($('ah-open-panel')) $('ah-open-panel').onclick = (e) => { try { e.preventDefault(); e.stopPropagation(); } catch (err) {} addHub.close(); const lp = $('left'); if (lp) lp.scrollTop = 0; togglePanel('left'); };
  if ($('mm-panel-left')) $('mm-panel-left').onclick = () => { closeMobileMore(); const lp = $('left'); if (lp) lp.scrollTop = 0; togglePanel('left'); };
  if ($('mm-panel-right')) $('mm-panel-right').onclick = () => { closeMobileMore(); togglePanel('right'); };
  if ($('mm-save')) $('mm-save').onclick = () => { closeMobileMore(); if ($('btn-save')) $('btn-save').click(); };
  // S567: Prezentacja na telefonie — wejscie do panelu Swiatlo i ujecia (Lampki / Slonce / Ujecia) z arkusza Wiecej
  if ($('mm-pres-light')) $('mm-pres-light').onclick = () => { closeMobileMore(); const lp = $('left'); if (lp) lp.scrollTop = 0; togglePanel('left'); };
  // S567: Linia komend dostepna na telefonie z arkusza Wiecej (respektuje profil commandLine)
  if ($('mm-cmd')) $('mm-cmd').onclick = () => { closeMobileMore(); const c = $('cmd-bar'); if (!c) return; c.style.display = ''; c.classList.remove('hidden'); const ci = $('cmd-input'); if (ci) { try { ci.focus(); } catch (e) {} } };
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
    try { if (store.workMode === 'presentation' || store.workMode === 'furniture') { if (side === 'left') localStorage.setItem('stolarz_left_open_' + store.workMode, on ? '0' : '1'); } else localStorage.setItem('stolarz_hide_' + side, on ? '1' : '0'); } catch (e) {} // S740: w Prezentacji/Pokoju wybór panelu per tryb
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
  // S649: panel boczny na desktopie jest szufladą (FAB + otwiera hub/panel) — krzyżyk zawsze zamyka.
  if ($('btn-toggle-left')) $('btn-toggle-left').onclick = () => { if (!isMobileLayout() && (store.workMode === 'presentation' || store.workMode === 'furniture')) toggleSide('left'); else closePanels(); }; // S740: zwinięcie statycznego panelu w Prezentacji/Pokoju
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

  $('btn-new').onclick = () => { activeDemoSlug = null; api.newProject(); }; // S524: nowy projekt użytkownika to nie przykład
  $('btn-save').onclick = api.saveProject;
  $('btn-open').onclick = () => { activeDemoSlug = null; api.openProjects(); }; // S524
  $('btn-download').onclick = api.downloadProject;
  refreshDraftButton();
  if ($('btn-restore-draft')) $('btn-restore-draft').onclick = () => {
    try {
      const d = JSON.parse(localStorage.getItem('stolarz_draft') || 'null');
      if (!d) return;
      store.applyProjectData(d);
      store.setSelectedId(null);
      store.clearHistory();
      activeDemoSlug = null; // S524: przywrócony szkic użytkownika to nie przykład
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
  bindImportMenu({ afterStateChange, toast: (m) => { if (appToast) appToast(m); } }); // S413/S414: import CSV/DXF płyt z menu Plik → Eksport / import
  import('./js/model-import.js').then((m) => { m.bindModelImport({ afterStateChange, toast: (msg) => { if (appToast) appToast(msg); }, alert: (msg) => { alert(msg); } }); if (m.restoreImportedModels) m.restoreImportedModels().catch(() => {}); }).catch(() => {}); // S623/S634: import OBJ/FBX/GLB/GLTF (menu + drag&drop) + restore modeli z projektu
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
      if (gb) { e.preventDefault(); if (gb.classList.contains('profile-hidden')) return; if (gb.id === 'btn-workshop-root') { closeFileMenu(); const wsB = $('btn-workshop'); if (wsB) wsB.click(); else { const wsO = $('overlay-workshop'); if (wsO) wsO.classList.remove('hidden'); } return; } if (gb.id === 'btn-examples-menu') { closeFileMenu(); const exB = $('btn-room-presets'); if (exB) exB.click(); else { const exOv = $('overlay-rooms'); if (exOv) exOv.classList.remove('hidden'); } return; } fmShowView(gb.dataset.fmGroup); return; } // S547/S679: Warsztat -> podmenu; Przykłady -> od razu galeria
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
  const closeCmdBar = () => { const c = $('cmd-bar'); if (c) c.classList.add('hidden'); };
  $('btn-cmd').onclick = () => {
    const c = $('cmd-bar');
    c.classList.toggle('hidden');
    if (!c.classList.contains('hidden')) $('cmd-input').focus();
  };
  if ($('cmd-close')) $('cmd-close').onclick = closeCmdBar; // S564: widoczny X zamyka linie komend
  $('btn-undo').onclick = appUndo;
  if ($('undo-fab')) $('undo-fab').onclick = appUndo; // S483: stały przycisk Cofnij na telefonie
  $('btn-redo').onclick = store.redo;
  try { const ps = JSON.parse(localStorage.getItem('stolarz_pricing') || 'null'); if (ps) bom.setPricingSettings(ps.marginPct, ps.vatPct, ps.discountPct != null ? ps.discountPct : 0); } catch (e) {}
  try {
    const co = JSON.parse(localStorage.getItem('stolarz_offer_party') || 'null');
    if (co) {
      const setV = (id, v) => { if ($(id) && v != null) $(id).value = v; };
      setV('offer-client', co.client || '');
      setV('offer-contractor', co.contractor || '');
      setV('offer-nip', co.nip || '');
      setV('offer-phone', co.phone || '');
      setV('offer-number', co.number || '');
      setV('offer-delivery', co.deliveryDate || '');
      setV('offer-valid', co.validUntil || '');
      if (co.depositPct != null && $('offer-deposit')) $('offer-deposit').value = co.depositPct;
      if ($('offer-install')) $('offer-install').checked = !!co.withInstall;
      if ($('offer-workshop')) $('offer-workshop').checked = co.mode === 'workshop';
      if ($('export-audience')) $('export-audience').value = ((co.audience || co.mode) === 'workshop') ? 'workshop' : 'client';
    }
  } catch (e) {}
  // Zakres eksportu: wszystko albo tylko zaznaczenie (z całymi meblami — groupId)
  const bomScope = () => ($('bom-selection') && $('bom-selection').checked) ? 'selection' : null;
  // S477: pola oferty do druku (tryb klient/warsztat, numer, termin, zadatek, ważność, dane firmy, montaż).
  const readOfferForm = () => {
    const val = (id) => ($(id) ? String($(id).value || '').trim() : '');
    const dep = $('offer-deposit') ? Number($('offer-deposit').value) : bom.OFFER_DEFAULT_DEPOSIT;
    return {
      client: val('offer-client'), contractor: val('offer-contractor'), nip: val('offer-nip'), phone: val('offer-phone'),
      number: val('offer-number'), deliveryDate: val('offer-delivery'), validUntil: val('offer-valid'),
      depositPct: Number.isFinite(dep) ? Math.max(0, Math.min(100, dep)) : bom.OFFER_DEFAULT_DEPOSIT,
      withInstall: !!($('offer-install') && $('offer-install').checked),
      mode: ($('offer-workshop') && $('offer-workshop').checked) ? 'workshop' : 'client',
      audience: ($('export-audience') && $('export-audience').value === 'workshop') ? 'workshop' : 'client'
    };
  };
  const updateOfferScopeInfo = () => {
    if (!bom.offerScopeInfo) return;
    const info = bom.offerScopeInfo(bomScope(), { labor: quote.isLaborOn() });
    const el = $('offer-scope-info');
    if (el) {
      el.textContent = bom.offerScopeText(info) + (info.whole ? '' : ' — ' + i18n.t('offer.scopeWarn'));
      el.classList.toggle('bom-offer-warn', !info.whole);
    }
    const modeEl = $('offer-mode-info');
    if (modeEl) modeEl.textContent = i18n.t(readOfferForm().mode === 'workshop' ? 'offer.modeWorkshop' : 'offer.modeClient');
    if ($('offer-number') && !$('offer-number').value) $('offer-number').placeholder = bom.offerNumber((store.state && store.state.name) || '', null);
  };
  // S493: jeden wybór „klient/warsztat” dla oferty i eksportów (select + checkbox zsynchronizowane).
  if ($('export-audience')) $('export-audience').onchange = () => { if ($('offer-workshop')) $('offer-workshop').checked = $('export-audience').value === 'workshop'; updateOfferScopeInfo(); };
  if ($('offer-workshop')) $('offer-workshop').onchange = () => { if ($('export-audience')) $('export-audience').value = $('offer-workshop').checked ? 'workshop' : 'client'; updateOfferScopeInfo(); };
  if ($('offer-install')) $('offer-install').onchange = updateOfferScopeInfo;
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
    updateOfferScopeInfo();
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
  $('btn-drc').onclick = async () => { const m = await lazyLoad('./js/drc.js'); if (!m) return; $('drc-content').innerHTML = m.drcHTML(); $('overlay-drc').classList.remove('hidden'); }; // S543: lazy drc.js
  if ($('drc-autofix')) $('drc-autofix').onclick = async () => {
    const m = await lazyLoad('./js/drc.js'); if (!m) return;
    store.pushUndo('Auto-naprawa DRC');
    const n = m.autoFix();
    if (n) afterStateChange();
    $('drc-content').innerHTML = m.drcHTML();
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
    { const rl = $('render-label'); if (rl && rl.dataset.renderMode) { rl.textContent = i18n.t(RENDER_LABEL_KEY[rl.dataset.renderMode] || 'render.normal'); const rbtn = $('render-btn'); if (rbtn) rbtn.title = i18n.t('render.title') + ': ' + rl.textContent; } } // S602: etykieta trybu po zmianie jezyka
    refreshFloorLibraryLabels();
    if ($('overlay-decorations') && !$('overlay-decorations').classList.contains('hidden')) renderDecorations();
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
  // S493 (C8): ostrzeżenie przed eksportem CSV/BOM, gdy zakres != cały projekt (ten sam komunikat co oferta).
  $('bom-copy').onclick = () => {
    const scope = bomScope();
    const info = bom.offerScopeInfo(scope, { labor: quote.isLaborOn() });
    if (!info.whole && typeof confirm === 'function' && !confirm(i18n.t('offer.scopeWarn'))) return;
    navigator.clipboard.writeText(bom.bomText($('bom-group').checked, scope, readOfferForm()));
    alert('Skopiowano do schowka.');
  };
  $('bom-csv').onclick = () => {
    const scope = bomScope();
    const info = bom.offerScopeInfo(scope, { labor: quote.isLaborOn() });
    if (!info.whole && typeof confirm === 'function' && !confirm(i18n.t('offer.scopeWarn'))) return;
    store.download('bom.csv', bom.bomCSV($('bom-group').checked, scope, readOfferForm()), 'text/csv;charset=utf-8');
  };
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
    try { renderDraftHistory(); } catch (e) {} // S630: snapshoty (lista + przywróć + usuń) w panelu wersji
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
      const hasModels = !!(store.state && store.state.importedModels && Object.keys(store.state.importedModels).length);
      const msg = i18n.t(hasModels ? 'ver.linkTooLongModels' : 'ver.linkTooLong').replace('{len}', String(res.length)).replace('{max}', String(res.max));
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
      const productionPackage = await lazyLoad('./js/production-package.js', i18n.t('pkg.building'));
      if (!productionPackage) return;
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
      // S564: potwierdzenie widoczne takze nad otwartym oknem (Warsztat/BOM zakrywaly toast regula CSS)
      try { document.body.classList.add('pkg-toast'); clearTimeout(buildPackageAction._toastT); buildPackageAction._toastT = setTimeout(() => document.body.classList.remove('pkg-toast'), 2800); } catch (e) {}
      // S573: „Paczka ZIP pobrana” — nad oknem, min. 4 s (retest T1 widzial stary tekst toastu ukrytego pod overlayem)
      clearTimeout(toastS195._t); try { showPkgToast(document, i18n.t('pkg.toast').replace('{n}', String(res.files.length))); } catch (e) {}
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
    ['btn-new', 'btn-open', 'btn-save', 'btn-restore-draft', 'btn-draft-history', 'file-import-label', 'file-import-cutlist-label', 'file-import-dxf-panels-label', 'file-import-model-label'].forEach((id) => {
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
  // S482: jedno „Zamówienie do hurtowni” — HTML do druku (płyty + okucia + lista zakupów, jeden nagłówek) i CSV.
  if ($('btn-supplier-order')) $('btn-supplier-order').onclick = async () => {
    const scope = bomScope();
    const info = bom.offerScopeInfo(scope, { labor: quote.isLaborOn() });
    if (!info.whole && typeof confirm === 'function' && !confirm(i18n.t('offer.scopeWarn'))) return;
    const supplierOrder = await lazyLoad('./js/supplier-order.js'); if (!supplierOrder) return; // S543
    const html = supplierOrder.supplierOrderHTML(scope, {});
    const w = window.open('', '_blank');
    if (!w) { store.download('zamowienie.html', html, 'text/html;charset=utf-8'); return; }
    w.document.open(); w.document.write(html); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 350);
  };
  if ($('btn-supplier-csv')) $('btn-supplier-csv').onclick = async () => {
    const scope = bomScope();
    const info = bom.offerScopeInfo(scope, { labor: quote.isLaborOn() });
    if (!info.whole && typeof confirm === 'function' && !confirm(i18n.t('offer.scopeWarn'))) return;
    const supplierOrder = await lazyLoad('./js/supplier-order.js'); if (!supplierOrder) return; // S543
    store.download('zamowienie.csv', supplierOrder.supplierOrderCSV(scope, {}), 'text/csv;charset=utf-8');
  };
  if ($('bom-offer')) $('bom-offer').onclick = () => {
    const form = readOfferForm();
    try { localStorage.setItem('stolarz_offer_party', JSON.stringify(form)); } catch (e) {}
    const scope = bomScope();
    // S477: ostrzeżenie przed eksportem, gdy zakres oferty nie obejmuje całego projektu.
    const info = bom.offerScopeInfo(scope, { labor: quote.isLaborOn() });
    if (!info.whole && typeof confirm === 'function' && !confirm(i18n.t('offer.scopeWarn'))) return;
    const html = bom.offerHTML(Object.assign({ scope: scope, labor: quote.isLaborOn() }, form));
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
  const renderShop = async () => {
    const mode = $('shop-board-mode') ? $('shop-board-mode').value : 'sheets';
    const shopping = await lazyLoad('./js/shopping.js'); if (!shopping) return; // S543
    $('shop-content').innerHTML = shopping.shopHTML(bomScope(), { boardMode: mode });
  };
  const openShop = async () => {
    if ($('overlay-bom')) $('overlay-bom').classList.add('hidden');
    if ($('file-menu')) closeFileMenu();
    await renderShop();
    $('overlay-shop').classList.remove('hidden');
  };
  if ($('btn-shop')) $('btn-shop').onclick = openShop;
  if ($('btn-shop-bom')) $('btn-shop-bom').onclick = openShop;
  if ($('shop-board-mode')) $('shop-board-mode').onchange = renderShop;
  if ($('shop-csv')) $('shop-csv').onclick = async () => {
    const scope = bomScope();
    const info = bom.offerScopeInfo(scope, { labor: quote.isLaborOn() });
    if (!info.whole && typeof confirm === 'function' && !confirm(i18n.t('offer.scopeWarn'))) return;
    const mode = $('shop-board-mode') ? $('shop-board-mode').value : 'sheets';
    const shopping = await lazyLoad('./js/shopping.js'); if (!shopping) return; // S543
    store.download('lista_zakupow.csv', shopping.shopCSV(scope, { boardMode: mode }), 'text/csv;charset=utf-8');
  };
  if ($('shop-print')) $('shop-print').onclick = () => window.print();
  // S216: Karta do marketu — podgląd A4 w oknie listy zakupów + wydruk/PDF w osobnym dokumencie.
  const renderMarketCard = async () => {
    const host = $('market-content');
    if (!host) return;
    const marketCard = await lazyLoad('./js/market-card.js'); if (!marketCard) return; // S543
    marketCard.ensureMarketCardStyle(document);
    host.innerHTML = marketCard.marketCardBodyHTML(bomScope(), { date: new Date().toISOString().slice(0, 10) });
  };
  const openMarketCard = async () => {
    if ($('overlay-bom')) $('overlay-bom').classList.add('hidden');
    if ($('file-menu')) closeFileMenu();
    await renderMarketCard();
    $('overlay-market').classList.remove('hidden');
  };
  if ($('shop-market')) $('shop-market').onclick = openMarketCard;
  if ($('market-print')) $('market-print').onclick = async () => {
    const marketCard = await lazyLoad('./js/market-card.js'); if (!marketCard) return; // S543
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
  // S349: stan „Doliczaj robociznę (roboty własne)” — przenoszony do wyceny, wariantów, CSV/PDF i oferty.
  const quoteLaborOpts = () => ({ labor: quote.isLaborOn() });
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
    if ($('quote-labor')) $('quote-labor').checked = quote.isLaborOn();
    if (quoteBarObserver) { quoteBarObserver.disconnect(); quoteBarObserver = null; }
    const scope = bomScope();
    if (scope) {
      const ids = store.scopeIds(scope);
      if (!ids || !ids.size) { $('quote-content').innerHTML = '<p class="hint">' + i18n.t('bom.noSel') + '</p>'; return; }
    }
    $('quote-content').innerHTML = quote.quoteHTML(scope, quoteLaborOpts());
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
  // Przełącznik robocizny: OFF = wycena DIY bez robocizny (zapamiętany w localStorage).
  if ($('quote-labor')) $('quote-labor').onchange = () => { quote.setLaborOn($('quote-labor').checked); renderQuote(); updateOfferScopeInfo(); };
  if ($('quote-csv')) $('quote-csv').onclick = () => {
    const scope = bomScope();
    const info = bom.offerScopeInfo(scope, { labor: quote.isLaborOn() });
    if (!info.whole && typeof confirm === 'function' && !confirm(i18n.t('offer.scopeWarn'))) return;
    store.download('wycena.csv', quote.quoteCSV(bomScope(), quoteLaborOpts()), 'text/csv;charset=utf-8');
  };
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
    const v = quoteVariants.saveVariant(null, scope, quoteLaborOpts());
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
    localStorage.setItem('stolarz_assembly_data', JSON.stringify({ name: store.state.name || '', rows: b.rows, hardware: b.hardware, eccentricVariants: b.eccentricVariants, throughVariants: b.throughVariants, hinges: b.hinges, runners: b.runners, handles: b.handles, sliding: b.sliding, materials: b.materials || [], savedAt: Date.now() }));
    window.open('assembly.html', '_blank'); // S424: instrukcja w nowej karcie - edytor zostaje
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
  // S520: jakość obrazu jako podmenu „Jakość obrazu” (jak Raytracing) — domyślnie zwinięte.
  const renderQualityItem = $('render-quality-item'), renderQualitySub = $('render-quality-sub');
  if (renderQualityItem && renderQualitySub) {
    renderQualityItem.onclick = (e) => {
      e.stopPropagation();
      const open = renderQualitySub.classList.toggle('hidden') === false;
      renderQualityItem.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    const renderBtnEl2 = $('render-btn');
    if (renderBtnEl2) renderBtnEl2.addEventListener('click', () => {
      renderQualitySub.classList.add('hidden');
      renderQualityItem.setAttribute('aria-expanded', 'false');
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
    const ql = $('quality-current-label'); if (ql) ql.textContent = i18n.t(cur === 'high' ? 'quality.high' : (cur === 'low' ? 'quality.low' : 'quality.auto')); // S520: aktualna jakość w podmenu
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
  // S573: bez wsparcia (Android / brak WebGL2 / slaby GPU) pozycje ray-* i podmenu Raytracing sa ukryte (zamiast alertu).
  const rayMenuOk = raytraceUiAvailable();
  perfAuto.applyRaytraceMenuVisibility(document, rayMenuOk);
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
    rotate: { icon: '🔄', key: 'tool.rotate' },
    pencil: { icon: '✏️', key: 'tool.pencil' },
    measure: { icon: '📏', key: 'tool.measure' },
    guide: { icon: '📐', key: 'tool.guide' },
    offset: { icon: '⤢', key: 'tool.offset' }, line: { icon: '╱', key: 'tool.line' }, pushpull: { icon: '⬆', key: 'tool.pushpull' },
    followme: { icon: '⟳', key: 'tool.followme' } // S479: profil z linii wzdłuż ścieżki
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
    if (t !== 'guide' && interaction.cancelGuide) interaction.cancelGuide();
    if (t !== 'offset' && interaction.cancelOffset) interaction.cancelOffset(); if (t !== 'line' && t !== 'pushpull' && interaction.cancelLine) interaction.cancelLine(); if (t === 'pushpull' && interaction.showPushPullStartHint) interaction.showPushPullStartHint(); if (scene.updateEmptyHintVisibility) scene.updateEmptyHintVisibility(); // S423: HUD start + chowanie empty-hint przy narzędziach
    if (t !== 'pencil') { if (interaction.cancelPencil) interaction.cancelPencil(); if (interaction.hidePencilHud) interaction.hidePencilHud(); } // S363: HUD Ołówka znika po zmianie narzędzia
    if (t === 'measure' && interaction.showMeasureHud) interaction.showMeasureHud();
    if (t === 'pencil' && interaction.showPencilHudIdle) interaction.showPencilHudIdle(); if (t === 'guide' && interaction.refreshGuideHud) interaction.refreshGuideHud(); // S357/S411
    if (t !== 'followme' && interaction.cancelFollowMe) interaction.cancelFollowMe(); // S479
    if (t === 'offset' && interaction.startOffsetForSelection) interaction.startOffsetForSelection(); // S359: Offset obrysu (F)
    const cv = $('canvas');
    if (cv && cv.style) cv.style.cursor = (t === 'measure' || t === 'guide' || t === 'offset') ? 'crosshair' : ''; if (cv && cv.style && (t === 'line' || t === 'pushpull' || t === 'followme')) cv.style.cursor = 'crosshair';
    ['tool-move', 'tool-resize', 'tool-rotate', 'tool-pencil', 'tool-measure', 'tool-guide', 'tool-offset'].forEach((id) => {
      const b = $(id);
      if (b) b.classList.toggle('active', id === 'tool-' + t);
    }); ['tool-line', 'tool-pushpull', 'tool-followme'].forEach((id) => { const b = $(id); if (b) b.classList.toggle('active', id === 'tool-' + t); });
    document.querySelectorAll('#tool-quick .tb-quick-btn').forEach((b) => { const on = b.dataset.tool === t; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    syncToolChooser(t);
    const tm = $('tool-menu'); if (tm) tm.classList.add('hidden');
    const tb = $('tool-btn'); if (tb) tb.setAttribute('aria-expanded', 'false');
    if (t !== 'resize') scene.hideFaceHighlight();
    if (scene.updateHandles) scene.updateHandles(); // S356: pierścienie obrotu ↔ strzałki rozciągania
    const hint = $('cmd-output');
    if (hint && t === 'pencil') hint.textContent = i18n.t('tool.pencilHint');
    else if (hint && t === 'guide') hint.textContent = i18n.t('tool.guideHint');
    else if (hint && t === 'rotate') hint.textContent = i18n.t('tool.rotateHint');
    else if (hint && t === 'offset') hint.textContent = i18n.t('tool.offsetHint'); else if (hint && t === 'line') hint.textContent = i18n.t('tool.lineHint'); else if (hint && t === 'pushpull') hint.textContent = i18n.t('tool.pushpullHint'); else if (hint && t === 'followme') hint.textContent = i18n.t('tool.followmeHint');
  };
  store.hooks.setTool = setToolUI; store.hooks.switchTool = setToolUI; // S430: oba hooki w zasiegu bindEvents (top-level nie widzi setToolUI)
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
  if ($('tool-rotate')) $('tool-rotate').onclick = () => setToolUI('rotate');
  if ($('tool-pencil')) $('tool-pencil').onclick = () => setToolUI('pencil');
  if ($('tool-measure')) $('tool-measure').onclick = () => setToolUI('measure');
  if ($('tool-guide')) $('tool-guide').onclick = () => setToolUI('guide');
  if ($('tool-offset')) $('tool-offset').onclick = () => setToolUI('offset');
    if ($('tool-followme')) $('tool-followme').onclick = () => setToolUI('followme'); // S479
  // S398: widoczne przyciski narzędzi w pasku (Ołówek, Linia pomocnicza, Metr, Przesuń, Rozciągnij, Obróć).
  document.querySelectorAll('#tool-quick .tb-quick-btn').forEach((b) => { b.onclick = () => setToolUI(b.dataset.tool); });
  if ($('btn-glossary')) $('btn-glossary').onclick = (e) => { e.preventDefault(); e.stopPropagation(); showHelp(); const g = $('help-glossary'); if (g && g.scrollIntoView) { try { g.scrollIntoView({ block: 'start' }); } catch (err) {} } };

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
    const inPres = store.workMode === 'presentation' || store.workMode === 'furniture'; // S581: Orbita/Chodzenie takze w Pokoju (edytor)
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
    const inPres = store.workMode === 'presentation' || store.workMode === 'furniture'; // S581
    if (m === 'walk' && inPres) scene.setWalkMode(true);
    else scene.setWalkMode(false);
    applyPresNavUi(scene.isWalking());
    return scene.isWalking();
  };
  // Po zmianie trybu pracy: wyjscie z chodzenia poza Prezentacja; w Prezentacji — wybor zapamietany.
  const syncPresNav = (mode) => {
    const inPres = mode === 'presentation' || mode === 'furniture'; // S581: w Pokoju tez mozna chodzic (wlacznik w pill/palecie/V)
    const tv = !!document.body.classList.contains('tv-mode');
    let walking = scene.isWalking();
    if (mode !== 'presentation' && mode !== 'furniture' && walking) { scene.setWalkMode(false); walking = false; } // S740: wyjscie do Rzutu/Mebla konczy chod (Pokoj/Prezentacja zostaja)
    if ((mode === 'furniture' || (mode === 'presentation' && readPresNavPref() === 'walk')) && !walking && !tv) { // S740: Pokoj domyslnie Chodzenie (walk); Prezentacja wg preferencji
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
  // S145/S342: widoczność sekcji lewego panelu wg trybu i widoczność płyt w Meblu — patrz js/mode-panels.js.
  let prevWorkMode = null;
  const MODE_TOOLBAR_HIDE = {
    // S184: w Prezentacji bez przycisków obracania kamery (zostaje widok + tryb renderowania).
    presentation: ['tool-group', 'assist-wrap', 'grid-wrap', 'layer-wrap', 'undo-group', 'btn-cmd', 'view-rot-left', 'view-rot-right', 'plan-file-wrap', 'plan-opts-wrap', 'plan-add-wrap'], // S192/S735: Opcje ukryte w Prezentacji; krawędzie, widok i X-ray (w Trybie renderowania) dostępne; S713: +Dodaj tylko w Rzucie
    furniture: ['layer-wrap', 'tool-group', 'btn-daynight', 'btn-cinema', 'btn-shot-png', 'plan-file-wrap', 'plan-opts-wrap', 'plan-add-wrap'], // S192: w Pokoju bez narzędzi budowy (jest Dodaj + Widok + Siatka + lokalizacja); S713: plan-add-wrap tylko w Rzucie
    // S184: tryb renderowania jest zawsze obok widoku (Persp), także w Meblu.
    construction: ['dims-label', 'btn-daynight', 'btn-cinema', 'btn-shot-png', 'layer-wrap', 'plan-file-wrap', 'plan-opts-wrap', 'plan-add-wrap'], // w Meblu: narzędzia, cofnij, widok, siatka, render; S713: plan-add-wrap tylko w Rzucie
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
    // S735: X-ray w Prezentacji dozwolony (jawny przelacznik; domyslny stan per-mode to false — brak przypadkowego X-ray w ogladaniu).
    const displayRebuild = prevDisplay.edgeHighlight !== nextDisplay.edgeHighlight || prevDisplay.xray !== nextDisplay.xray || prevDisplay.bwMode !== nextDisplay.bwMode;
    if (mode === 'presentation') { store.setSelectedId(null); store.setMultiSelect([]); scene.setSelected(null); }
    // w trybie prezentacji i ustawiania mebli tylko narzędzie Przesuń (budowa płyt tylko w trybie konstrukcji)
    if (mode !== 'construction') setToolUI('move');
    const sections = modePanels.PANEL_SECTIONS;
    const visible = modePanels.visibleSections(mode, prof);
    sections.forEach((id) => { const el = $(id); if (el) el.style.display = visible.indexOf(id) >= 0 ? '' : 'none'; });
    ['tool-group', 'tool-move', 'tool-resize', 'tool-rotate', 'tool-pencil', 'tool-measure', 'tool-offset', 'collision-label', 'snap-label', 'dims-label', 'axis-lock', 'grid-wrap', 'layer-wrap', 'render-wrap', 'nav-wrap', 'btn-xray', 'btn-edges', 'btn-bw', 'view-wrap', 'view-btn', 'view-rot-left', 'view-rot-right', 'assist-wrap', 'btn-daynight', 'btn-cinema', 'btn-shot-png', 'undo-group', 'btn-cmd', 'plan-file-wrap', 'plan-opts-wrap', 'plan-add-wrap'].forEach((id) => { const el = $(id); if (el) el.style.display = ''; }); // S713: +Dodaj w Rzucie
    (MODE_TOOLBAR_HIDE[mode] || []).forEach((id) => { const el = $(id); if (el) el.style.display = 'none'; });
    const pToolHide = (prof.toolbarHide || []).concat((prof.modeToolbarHide && prof.modeToolbarHide[mode]) || []);
    pToolHide.forEach((id) => { const el = $(id); if (el) el.style.display = 'none'; });
    document.querySelectorAll('#tool-quick .tb-quick-btn').forEach((b) => { b.style.display = pToolHide.indexOf('tool-' + b.dataset.tool) >= 0 ? 'none' : ''; });
    ((prof.modeToolbarShow && prof.modeToolbarShow[mode]) || []).forEach((id) => { if (pToolHide.indexOf(id) < 0) { const el = $(id); if (el) el.style.display = ''; } });
    document.body.classList.toggle('mode-presentation', mode === 'presentation');
    document.body.classList.toggle('mode-plan', mode === 'plan');
    document.body.dataset.mode = mode;
    try { if (coach && typeof coach.onModeChange === 'function') coach.onModeChange(mode, store.state && store.state.elements ? store.state.elements.length : 0); } catch (e) {} // S502: coach nie w trybie Prezentacji/przykładów
    // S192 (P0): w Rzucie Pomieszczenie jest zawsze otwarte i bez nagłówka-akordeonu.
    const roomSec = $('sec-room');
    if (roomSec && mode === 'plan') {
      roomSec.open = true;
      // S215: na starcie widoczne są tylko Wymiary; Otwory/Ściany/Wygląd i Zaawansowane zostają zwinięte.
      roomSec.querySelectorAll('details').forEach((d) => { d.open = false; });
    }
    if (mode === 'presentation') ['sec-sun', 'sec-lamps'].forEach((id) => { const sec = $(id); if (sec) sec.open = true; }); // S736: światło w Prezentacji
    const tmClose = $('tool-menu'); if (tmClose) tmClose.classList.add('hidden');
    // S185: odzwierciedl ustawienia wyświetlania aktywnego trybu w przyciskach i scenie.
    const bx = $('btn-xray'); if (bx) bx.classList.toggle('active', !!store.xray);
    const be = $('btn-edges'); if (be) be.classList.toggle('active', !!store.edgeHighlight);
    const bb = $('btn-bw'); if (bb) bb.classList.toggle('active', !!store.bwMode);
    const db = $('dims-label'); if (db) syncToggleBtn(db, store.showFurnitureDims);
    applyGridUI(String(store.gridSize));
    if (displayRebuild) scene.buildScene();
    // S342: tryb Mebel (construction) pokazuje cały mebel — bez izolowania zaznaczenia i bez kadrowania kamery.
    if (prevWorkMode === null) {
      if (mode === 'construction') mebelView.enterMode(true);
    } else if (mode === 'construction') {
      if (prevWorkMode !== 'construction') mebelView.enterMode();
      else mebelView.syncSelection();
    } else if (prevWorkMode === 'construction') {
      mebelView.leaveMode();
    }
    const leavePresOrPlan = (prevWorkMode === 'presentation' || prevWorkMode === 'plan') && (mode === 'construction' || mode === 'furniture'); // S567
    prevWorkMode = mode;
    const pf = $('plan-full');
    if (pf) {
      if (mode === 'plan') { pf.classList.remove('hidden'); drawPlanFull(); }
      else { pf.classList.add('hidden'); planSetToolUI('select'); }
    }
    // po zmianie trybu zmienia się szerokość/wysokość widoku (pasek, panele) — przelicz canvas
    window.dispatchEvent(new Event('resize'));
    // S567: wyjscie z Prezentacji/Rzutu do Mebla/Pokoju ustawia kadr roboczy (caly pokoj), zeby dalo sie edytowac
    if (leavePresOrPlan) { try { scene.frameRoom(); } catch (e) {} }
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
    if (scene.updateHandles) scene.updateHandles(); // S340: gizmo ukryte w Prezentacji/Rzucie/TV
    syncPresNav(mode); applyLeftPanelMode(mode); // S250: Orbita/Chodzenie - wyjscie poza Prezentacje, zapamietany wybor w Prezentacji; S740: panel domyslnie zwiniety w Prezentacji/Pokoju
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
  const PROFILE_MENU_IDS = ['btn-new', 'btn-open', 'btn-save', 'btn-restore-draft', 'btn-draft-history', 'btn-download', 'btn-fbx', 'file-import-label', 'file-import-cutlist-label', 'file-import-dxf-panels-label', 'file-import-model-label', 'btn-cmd', 'btn-bom', 'btn-quote-menu', 'btn-cut-menu', 'btn-assembly-menu', 'btn-shop', 'btn-drc', 'btn-price-list-menu', 'btn-photo-quote', 'btn-ai-designer', 'btn-room-presets', 'btn-lang-menu', 'btn-profile-menu', 'btn-learn-menu', 'btn-help'];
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
    const mmCmdBtn = $('mm-cmd'); if (mmCmdBtn) mmCmdBtn.classList.toggle('hidden', cfg.commandLine === false); // S567: linia komend w Wiecej tylko gdy profil pozwala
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
  if ($('project-handle-mode')) $('project-handle-mode').onchange = (e) => { store.pushUndo(i18n.t('handle.mode.undo')); store.setHandleMode(e.target.value); syncHandleModeUI(); scene.buildScene(); if (store.hooks.refreshProps) { try { store.hooks.refreshProps(); } catch (err) {} } saveDraftSoon(); };
  const applyNoHandles = (on) => { store.pushUndo(i18n.t('handle.noAll.undo')); store.setNoHandles(!!on); syncHandleModeUI(); scene.buildScene(); if (store.hooks.refreshProps) { try { store.hooks.refreshProps(); } catch (err) {} } saveDraftSoon(); };
  if ($('project-no-handles')) $('project-no-handles').onchange = (e) => applyNoHandles(e.target.checked);
  if ($('mm-no-handles')) $('mm-no-handles').onclick = () => applyNoHandles(!(store.getNoHandles && store.getNoHandles()));
  if ($('floor-color')) $('floor-color').oninput = (e) => { store.setFloorCustomColor(e.target.value); syncFloorUI(); scene.updateRoom(); };
  if ($('floor-type')) $('floor-type').onchange = (e) => { store.setFloorCustomType(e.target.value); syncFloorUI(); scene.updateRoom(); };
  syncFloorUI();
  syncHandleModeUI();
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
    onRoomUpdate: () => { scene.updateRoom(); }, onRoomDimChange: (axis, mm) => planDimEdit.applyRoomDimChange({ store, scene, i18n, $, renderOpenings, saveDraftSoon }, axis, mm), // S685
    saveDraftSoon
  });
  store.hooks.afterProjectLoad = () => {
    // S634: odtwórz osadzone modele użytkownika (base64 w projekcie) po wczytaniu projektu/szkicu.
    import('./js/model-import.js').then((m) => { if (m.restoreImportedModels) return m.restoreImportedModels(); }).catch(() => {});
    $('room-w').value = (store.room && store.room.width) || '';
    $('room-h').value = (store.room && store.room.height) || '';
    $('room-d').value = (store.room && store.room.depth) || '';
    if ($('room-show')) $('room-show').checked = !!store.showRoom;
    if ($('wall-color')) $('wall-color').value = store.wallColor || '#e9e3d6';
    if ($('floor-color')) $('floor-color').value = store.floorColor || '#b07a45';
    if ($('floor-type')) $('floor-type').value = store.floorType || 'planks';
    syncFloorUI();
    syncHandleModeUI();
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
  // S440: wyciete do public/js/app-demos.js (bindDemos) — bez zmian logiki.
  // S681: przełącznik oświetlenia wypieczonego (lightmap) — bind UI + stan z localStorage
  bakedLight.configureBakedLight({ scene, doc: document, t: i18n.t }); bakedLight.initBakedLightUi(document, i18n.t);
  const demosApi = bindDemos({
    get $() { return $; },
    get KUCHNIA_SZAWLOWA_ROOM() { return KUCHNIA_SZAWLOWA_ROOM; },
    get KUCHNIA_WOW_ROOM() { return KUCHNIA_WOW_ROOM; },
    get MIESZKANIE() { return MIESZKANIE; },
    get MIESZKANIE_DOORS() { return MIESZKANIE_DOORS; },
    get MIESZKANIE_FURNISH() { return MIESZKANIE_FURNISH; },
    get MIESZKANIE_LABELS() { return MIESZKANIE_LABELS; },
    get MIESZKANIE_OPENINGS() { return MIESZKANIE_OPENINGS; },
    get MIESZKANIE_STYLE() { return MIESZKANIE_STYLE; },
    get PARTER_DOORS() { return PARTER_DOORS; },
    get PARTER_LABELS() { return PARTER_LABELS; },
    get PARTER_OPENINGS() { return PARTER_OPENINGS; },
    get PARTER_STAIRS() { return PARTER_STAIRS; },
    get ROOM_IMAGES() { return ROOM_IMAGES; },
    get ROOM_OPENINGS() { return ROOM_OPENINGS; },
    get ROOM_PRESETS() { return ROOM_PRESETS; },
    get SAMPLE_STYLE() { return SAMPLE_STYLE; },
    get THREE() { return THREE; },
    get TV_MODE() { return TV_MODE; },
    get activeDemoSlug() { return activeDemoSlug; },
    set activeDemoSlug(v) { activeDemoSlug = v; if (typeof window !== 'undefined' && !window.__stolarzRoomIconMode) window.__stolarzCleanRender = !!v; }, // S536: przykłady bez czerwonych oznaczeń okleiny/kolizji (cleanRender)
    get afterStateChange() { return afterStateChange; },
    get api() { return api; },
    get applyProfile() { return applyProfile; },
    get applyRoom() { return applyRoom; },
    get applySampleCamera() { return applySampleCamera; },
    get applyViewUI() { return applyViewUI; },
    get applyWorkMode() { return applyWorkMode; },
    get buildKuchniaSzawlowa() { return buildKuchniaSzawlowa; },
      get buildKuchniaWow() { return buildKuchniaWow; },
    get cabinet() { return cabinet; },
    get demoSlugForName() { return demoSlugForName; },
    get designerPresetLoader() { return designerPresetLoader; },
    set designerPresetLoader(v) { designerPresetLoader = v; },
    get designerRestoreUi() { return designerRestoreUi; },
    set designerRestoreUi(v) { designerRestoreUi = v; },
    get drawPlanFull() { return drawPlanFull; },
    get exampleRenderPhoto() { return exampleRenderPhoto; },
    get furnishRoom() { return furnishRoom; },
    get groupForExtra() { return groupForExtra; },
    get groupRoomPresets() { return groupRoomPresets; },
    get hideBusy() { return hideBusy; },
    get i18n() { return i18n; },
    get kitchen() { return kitchen; },
    get kuchniaSzawlowaStyle() { return kuchniaSzawlowaStyle; },
    get kuchniaWowStyle() { return kuchniaWowStyle; },
    get mieszkanieWallSegments() { return mieszkanieWallSegments; },
    get parseDemoParams() { return parseDemoParams; },
    get parterPlanThumb() { return parterPlanThumb; },
    get parterWallSegments() { return parterWallSegments; },
    get placeDecoration() { return placeDecoration; },
    get placeFurniture() { return placeFurniture; },
    get profiles() { return profiles; },
    get refKitchens() { return refKitchens; },
    get saveDraftSoon() { return saveDraftSoon; },
    get renderOpenings() { return renderOpenings; },
    get scene() { return scene; },
    get setPresNavMode() { return setPresNavMode; },
    get showBusy() { return showBusy; },
    get store() { return store; },
    get syncBandControls() { return syncBandControls; },
    get syncCeilingLightUI() { return syncCeilingLightUI; },
    get syncFloorUI() { return syncFloorUI; },
    get syncHandleModeUI() { return syncHandleModeUI; },
    get toggleCinema() { return toggleCinema; },
    get tvDiag() { return tvDiag; },
    get tvMode() { return tvMode; },
    get versioning() { return versioning; },
  });
  const { introDismiss, resetBaseboardForSample, setSampleBand, setDemoProjectName, loadRoomPreset, loadSampleRoom, be, bs, bm, bp, bx, br, bc, introDone, selectProfile, buildProfileCards, loadParterSample, rp, roomThumb, openRoomNew, createEmptyRoom, roomGroups, roomsGroupGrids, appendToRoomGroup, parterBtn, loadMieszkanieSample, mieszkanieBtn, kuchniaSzawlowaBtn, kuchniaWowBtn, loadKuchniaSzawlowaSample, loadKuchniaWowSample, loadRefKitchenSample, withBusySync, examplesMenuGroup } = demosApi;
  // S440: wyciete do public/js/app-runtime.js (bindRuntime) — bez zmian logiki.
  const runtimeApi = bindRuntime({
    get $() { return $; },
    get IS_ANDROID() { return IS_ANDROID; },
    get raytraceMenuOk() { return raytraceUiAvailable(); }, // S573
    get api() { return api; },
    get appToast() { return appToast; },
    set appToast(v) { appToast = v; },
    get applyGridUI() { return applyGridUI; },
    get applyRenderUI() { return applyRenderUI; },
    get applyWorkMode() { return applyWorkMode; },
    get closeFileMenu() { return closeFileMenu; },
    get closeMobileMore() { return closeMobileMore; },
    get closePanels() { return closePanels; },
    get drc() { return drc; },
    get furnitureDetail() { return furnitureDetail; },
    get hideCtxMenu() { return hideCtxMenu; },
    get i18n() { return i18n; },
    get initAiAssistant() { return initAiAssistant; },
    get interaction() { return interaction; },
    get materialPicker() { return materialPicker; },
    get mebelView() { return mebelView; },
    get mobileMore() { return mobileMore; },
    get navBack() { return navBack; },
    get openTechDraw() { return openTechDraw; },
    get orderForm() { return orderForm; },
    get perfAuto() { return perfAuto; },
    get profiles() { return profiles; },
    get renderAutoChoice() { return renderAutoChoice; },
    set renderAutoChoice(v) { renderAutoChoice = v; },
    get renderModeApply() { return renderModeApply; },
    set renderModeApply(v) { renderModeApply = v; },
    get runCommand() { return runCommand; },
    get runCommandAsync() { return runCommandAsync; },
    get saveSelectionToUserLibrary() { return saveSelectionToUserLibrary; },
    get scene() { return scene; },
    get selectAll() { return selectAll; },
    get setToolUI() { return setToolUI; },
    get store() { return store; },
    get userlibActions() { return userlibActions; },
    get versioning() { return versioning; },
    get walkEventCode() { return walkEventCode; },
    get withLightBusy() { return withLightBusy; },
    get appUndo() { return appUndo; },
    get bindAiDesigner() { return bindAiDesigner; },
    get bindPhotoQuote() { return bindPhotoQuote; },
    get copySelection() { return copySelection; },
    get deleteSelected() { return deleteSelected; },
    get duplicateSelected() { return duplicateSelected; },
    get pasteSelectionAction() { return pasteSelectionAction; },
  });
  const { xrayConnSel, chkGuides, rtCompiledFlag, renderModeSeq, setRenderMode, writeStoredRenderMode, readStoredRenderMode, chooseRenderMode, WS_TABS, wsActiveTab, wsSetTab, wsRefreshDrc, wsOpen, wsOverlay, canvas, selBarEl0, pnEl, showToast, applyAutoStartup, fsController, backGuard } = runtimeApi;
  // S440: wyciete do public/js/app-share.js (bindShare) — bez zmian logiki.
  const shareApi = bindShare({
    get $() { return $; },
    get ROOM_PRESETS() { return ROOM_PRESETS; },
    get activeDemoSlug() { return activeDemoSlug; },
    get applyRenderUI() { return applyRenderUI; },
    get applySampleCamera() { return applySampleCamera; },
    get applyViewUI() { return applyViewUI; },
    get applyWorkMode() { return applyWorkMode; },
    get buildDemoUrl() { return buildDemoUrl; },
    get closeFileMenu() { return closeFileMenu; },
    get enterReadOnlyMode() { return enterReadOnlyMode; },
    get i18n() { return i18n; },
    get loadKuchniaSzawlowaSample() { return demosApi.loadKuchniaSzawlowaSample; },
    get loadKuchniaWowSample() { return demosApi.loadKuchniaWowSample; },
    get loadMieszkanieSample() { return demosApi.loadMieszkanieSample; },
    get loadParterSample() { return demosApi.loadParterSample; },
    get loadRefKitchenSample() { return demosApi.loadRefKitchenSample; },
    get loadRoomPreset() { return demosApi.loadRoomPreset; },
    get loadSampleRoom() { return demosApi.loadSampleRoom; },
    get parseDemoParams() { return parseDemoParams; },
    get parseShareId() { return parseShareId; },
    get parseShareManifest() { return parseShareManifest; },
    get refKitchens() { return refKitchens; },
    get scene() { return scene; },
    get shareAssetUrl() { return shareAssetUrl; },
    get shareManifestUrl() { return shareManifestUrl; },
    get showToast() { return runtimeApi.showToast; },
    get store() { return store; },
    get syncDayNight() { return syncDayNight; },
    get syncQualityUI() { return syncQualityUI; },
    get syncRootGroups() { return syncRootGroups; },
    get toastS195() { return toastS195; },
    get updateVersionUI() { return updateVersionUI; },
    get versioning() { return versioning; },
    get withLightBusy() { return withLightBusy; },
  });
  const { copyToClipboard, applyDemoRequest, demoReq, SHARE_MENU_IDS, shareCallbacks, openShare, buildShareMenu, shareId, roLink } = shareApi;
  // S553: powrot z prezentacji HDRI (?share= / menu Prezentacje) do zwyklego projektu — czysci srodowisko HDRI,
  // tryb foto/noc, HUD, flagi window.__share* i parametr ?share= w URL. Tylko na akcje uzytkownika (Nowy/Otworz/Import);
  // przy starcie z ?share= NIE jest wolane (tam ma byc HDRI).
  function resetSharePresentation() {
    let hadShare = false;
    try { hadShare = !!(window.__share || window.__shareEnv || window.__shareNight || (document.body && document.body.classList.contains('share-mode')) || (scene.hasShareEnvironment && scene.hasShareEnvironment())); } catch (e) {}
    if (!hadShare) return false;
    try { if (scene.resetShareEnvironment) scene.resetShareEnvironment(); } catch (e) { console.warn('[share] reset env:', e && e.message); }
    try { document.body.classList.remove('share-mode'); } catch (e) {}
    try { const hud = document.getElementById('share-hud'); if (hud) hud.remove(); } catch (e) {}
    try { const ov = document.getElementById('overlay-share-photos'); if (ov) ov.classList.add('hidden'); } catch (e) {}
    try { const w = window; delete w.__shareEnv; delete w.__shareNight; delete w.__share; w.__shareGalleryOpen = false; } catch (e) {}
    try { const u = new URL(location.href); if (u.searchParams.has('share')) { u.searchParams.delete('share'); history.replaceState(null, '', u.pathname + (u.search ? u.search : '') + u.hash); } } catch (e) {}
    try { chooseRenderMode('auto'); } catch (e) { try { writeStoredRenderMode('auto'); applyRenderUI('normal'); } catch (e2) {} }
    return true;
  }
  store.hooks.resetSharePresentation = resetSharePresentation;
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
const aiFurniture = createAiFurniture({
  getRoom: () => store.room,
  getSlope: () => ({ drop: store.slope, angle: store.slopeAngle }),
  runDRC: () => drc.runDRC(),
  afterStateChange: () => afterStateChange(),
  setSelected: (id) => scene.setSelected(id),
  frameElements: (ids) => scene.frameElements(ids)
});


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
    // S638: dekoracje proceduralne (wow-bowl) nie mają modelu GLB — loadModels tylko dla niepustego stringa (bez boot-error w ?icon=).
    const hasModel = typeof dec.model === 'string' && dec.model.length > 0; if (hasModel) scene.loadModels([dec.model]);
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
  // S638: szklane skrzydła (szafka-wiszaca-szklana) zostają w materiale szyby z szablonu (m-glass4), drewno tylko dla korpusu.
  if (wood) els.forEach((e) => { const isGlass = e.glassFront === true || e.glass === true || /glass/i.test(String(e.materialId || '')); if (!isGlass) e.materialId = wood.id; });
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
  // S549: miniatury przykładowych kuchni — ?room-icon=kuchnia-szawlowa (kuchnia-u usunięta).
  if (slug === 'kuchnia-szawlowa') {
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
  } else if (slug === 'kuchnia-wow') {
    const stl = kuchniaWowStyle();
    store.setRoom({ width: KUCHNIA_WOW_ROOM.width, height: KUCHNIA_WOW_ROOM.height, depth: KUCHNIA_WOW_ROOM.depth });
    store.setSlope(0); store.setSlopeAngle(40);
    store.setWallBand(stl.band || { enabled: false, height: 1200, color: '#a8c8d8' });
    store.setWallColor(stl.wall); store.setFloorColor(stl.floor); store.setFloorType(stl.type); store.setFloorPreset(stl.preset || '');
    store.state.elements = []; store.state.groups = []; store.state.hardware = [];
    store.clearOpenings(); store.clearPlanWalls(); store.setPlanStairs([]);
    store.setPlanLabels([{ x: 0, z: 0, name: i18n.t('demo.kuchniaWow') }]);
    kitchen.setKitchenRun(null);
    buildKuchniaWow();
    store.state.elements = store.state.elements.filter((e) => !decorations.isLampElement(e) || e.light === true || e.appliance === 'wow-pendant'); // S381/S385: taśmy LED witryny i opalowe pendanty zostają w miniaturze (jak w hero)
    scene.updateGridVisibility(); // S385: bez osi XYZ w miniaturze (clean render)
    scene.setPhotoreal(false); scene.setFastRender(true); // miniatura: tryb Szybki (jak kuchnia szałwiowa)
    store.setSelectedId(null); store.setMultiSelect([]);
  } else if (refKitchens.isRefKitchenSlug(slug)) { refKitchens.prepareRefKitchenIcon(slug); } else if (slug === 'mieszkanie') {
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
  const shotKind = new URLSearchParams(location.search).get('shot'); // S476: ?shot=detail|wide — dodatkowe kadry z biblioteki (render-room-icons.mjs)
  if (shotKind) applySampleShot(scene, iconSceneName(slug), shotKind, { w: store.room.width, d: store.room.depth, h: store.room.height });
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
function afterSplash(task) { const run = () => { try { task(); } catch (e) {} }; if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 1500 }); else setTimeout(run, 250); } // S437: prace po splashu (modele GLB, dekoracje, zawiasy)
function scheduleHideSplash() {
  const raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame : (f) => setTimeout(f, 16);
  raf(() => raf(() => setTimeout(hideSplash, 60)));
}
function boot() {
  const stats = window.__stolarzBootStats || (window.__stolarzBootStats = { boot: 0, initThree: 0, buildScene: 0, fetchInFlight: 0, fetchMax: 0, fetchTotal: 0 });
  if (window.__stolarzBootStarted) { console.warn('[boot] pominiety ponowny start (S529)'); return; } // S529: blokada podwojnego startu
  window.__stolarzBootStarted = true; stats.boot++;
  const params = new URLSearchParams(location.search);
  const roomIconSlug = params.get('room-icon');
  if (roomIconSlug && (roomIconSlug === 'mieszkanie' || roomIconSlug === 'kuchnia-szawlowa' || roomIconSlug === 'kuchnia-wow' || refKitchens.isRefKitchenSlug(roomIconSlug) || Object.keys(ROOM_IMAGES).some((k) => ROOM_IMAGES[k] === roomIconSlug))) { bootRoomIcon(roomIconSlug); scheduleHideSplash(); return; }
  const iconKind = params.get('icon');
  if (iconKind && (templates.PARAM_DEFS[iconKind] || decorations.decorationById(iconKind) || kitchen.KITCHEN_TYPES.some((t) => t.kind === iconKind))) { bootIcon(iconKind); scheduleHideSplash(); return; }
  // S528: TV — domyslnie lekki ekran "Stolarz TV" BEZ 3D/WebGL (Samsung TV zawieszal sie / wymagal power cycle).
  // 3D startuje dopiero po swiadomym kliknieciu (przeladowanie z ?tv3d=1) i dziala w trybie ultra-light.
  if (TV_MODE && tvMode.tvLiteRequired(location.search, { userAgent: navigator.userAgent, hoverNone: (typeof window !== 'undefined' && typeof window.matchMedia === 'function') ? window.matchMedia('(hover: none)').matches : true })) {
    let draftName = '';
    try { const raw = localStorage.getItem('stolarz_draft'); if (raw) { const d = JSON.parse(raw); draftName = d && d.name ? String(d.name) : ''; } } catch (e) {}
    document.body.classList.add('tv-mode', 'tv-lite-mode');
    try {
      window.__tvLite = tvMode.initTvLite({
        document, window,
        examples: tvMode.TV_EXAMPLES,
        draftName,
        onEnable3D: (slug) => { try { location.replace(tvMode.tvEnable3dUrl(location.href, slug)); } catch (e) { try { location.href = tvMode.tvEnable3dUrl(location.href, slug); } catch (e2) {} } }
      });
    } catch (e) { try { console.warn('[tv-lite]', e); } catch (e2) {} }
    scheduleHideSplash();
    return;
  }
  store.setState(store.emptyState(i18n.t('project.name')));
  scene.initThree();
  // ?render=1 — warianty render dekoracji od razu (eksport do Blendera: export-room.mjs).
  const renderModelsUrl = params.get('render') === '1';
  if (renderModelsUrl) { scene.setRenderModels(true); scene.loadModels(decorations.modelFilenames(true)); } // S621: modele dekoracji (54 GLB, kot 2,3 MB) ładowane na żądanie, gdy element jest w scenie; karty dekoracji przy pierwszym otwarciu okna
  bindEvents();
  // S538: na telefonie sekcja „Dodaj” z panelu Elementy jest zbędna — hub FAB S478 pokrywa Szablon/Kreator/AI/Przykłady/Import/Pusty pokój.
  try { if (window.matchMedia && window.matchMedia('(max-width: 820px)').matches) { const st = $("sec-templates"), lt = $("legacy-triggers"); if (st && lt && st.parentNode === $("left")) lt.appendChild(st); } } catch (e) {}
  // S452b: ?new=1 to jawny nowy projekt — kasujemy zapisany szkic (inaczej po wejsciu na / znow wracal).
  if (params.has('new')) {
    try { localStorage.removeItem('stolarz_draft'); localStorage.removeItem('stolarz_draft_hist'); localStorage.removeItem('stolarz_draft_at'); } catch (e) {}
  }
  // S539: na starcie NIC nie ladujemy automatycznie ("zaden model nie laduje sie magicznie") - startuje pusty pokoj.
  // Zapisany szkic z ostatniej sesji wraca tylko na wyrazna zgode: toast z przyciskiem "Przywroc" albo Plik -> Przywroc szkic.
  function restoreDraftFromStorage() {
    if (TV_MODE) return false; // S534: TV nie przywraca starego szkicu (np. mieszkanie) zamiast wybranej sceny
    if (store.isReadOnly && store.isReadOnly()) return false;
    try {
      const raw = localStorage.getItem('stolarz_draft');
      if (!raw) return false;
      const d = JSON.parse(raw);
      if (!draftHasContent(d)) return false;
      store.applyProjectData(d);
      store.setSelectedId(null);
      store.setMultiSelect([]);
      store.clearHistory();
      markRestored();
      activeDemoSlug = null; // S524: przywrocony szkic uzytkownika (nie przyklad)
      if (store.hooks.afterStateChange) store.hooks.afterStateChange();
      if (store.hooks.afterProjectLoad) store.hooks.afterProjectLoad();
      return true;
    } catch (e) { try { console.warn('[draft] restore:', e && e.message); } catch (e2) {} return false; }
  }
  function offerDraftRestore() {
    if (TV_MODE) return;
    if (!shouldAutoRestoreDraft(location.search)) return;
    if (store.isReadOnly && store.isReadOnly()) return;
    try {
      const raw = localStorage.getItem('stolarz_draft');
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!draftHasContent(d)) return;
      const nm = d && d.name ? String(d.name) : '';
      const msg = i18n.t('draft.offer') + (nm ? ': ' + nm : '');
      showUndoToastBar(document, { message: msg, undoLabel: i18n.t('draft.offerRestore'), timeoutMs: 9000, onUndo: () => { restoreDraftFromStorage(); } });
    } catch (e) {}
  }
  afterSplash(() => offerDraftRestore()); // S539: pytamy po splashu, nie przed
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
  // S501: frameRoom nadpisywał kadr ?demo= (cutaway z góry) — przywróć kadr startowy: kuchnie demo → hero 28–35 mm eye-level
  { const demoStart = parseDemoParams(location.search, ROOM_PRESETS); if (demoStart && demoStart.target) { try { applyStartCamera(scene, store.state.name, roomDims(store.room)); } catch (e) {} } }
  $('sun-enabled').checked = store.sun.enabled !== false;
  $('sun-north').value = store.sun.north || 0;
  $('sun-hour').value = store.sun.hour != null ? store.sun.hour : 12;
  populateSunDate(store.sun.day || 172);
  scene.updateSun();
  syncLampBrightnessUI();
  afterStateChange();
  store.setUser(store.token, store.username);
  if (!store.DEMO && store.token) { api.api('/api/me').then((r) => store.setUser(store.token, r.username)).catch(() => store.setUser(null, null)); }
  let loopErrLogged = false, movingAnim = false;
  function loop() {
    requestAnimationFrame(loop);
    if ((vr && vr.isActive()) || (ar && ar.isActive()) || (typeof document !== 'undefined' && document.hidden)) return; // S647: karta ukryta = pauza
    // S250b: wyjatek w ktorejkolwiek z funkcji pomocniczych nie moze zatrzymac rysowania sceny
    // (kamera/animacje/UI) — inaczej Prezentacja wyglada jak „zamrozona”, a zrzut z feedbacku ja odblokowuje.
    try {
      if (!(scene.isWalking && scene.isWalking())) scene.controls.update();
      movingAnim = scene.updateAnimations();
      scene.updateRoomVisibility();
      updateSelToolbar();
      updateBoolBar(); // S573: pasek CSG (Suma / A−B / Przecięcie) przy >= 2 zaznaczonych bryłach
      statsTick();
    } catch (err) {
      if (!loopErrLogged) { loopErrLogged = true; try { console.error('[loop]', err); } catch (e) {} }
    }
    try { if (!scene.shouldRenderFrame || scene.shouldRenderFrame(movingAnim)) scene.renderFrame(); } catch (err) {
      if (!loopErrLogged) { loopErrLogged = true; try { console.error('[loop] renderFrame:', err); } catch (e) {} }
    }
  }
  loop();
  afterSplash(() => { // S543: feedback dopiero po pierwszej interakcji lub 4 s (nie blokuje startu); drc/pozostale leniwie na akcje
    let fbLoaded = false;
    const loadFb = () => { if (fbLoaded) return; fbLoaded = true; import('./js/feedback.js').then((m) => _lazyMods.set('./js/feedback.js', m)).catch((e) => console.warn('[lazy] feedback.js', e)); };
    const arm = () => { try { ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => window.addEventListener(ev, loadFb, { once: true, passive: true })); } catch (e) {} setTimeout(loadFb, 3000); };
    if (document.readyState === 'complete') arm(); else { try { window.addEventListener('load', arm, { once: true }); } catch (e) { setTimeout(arm, 2000); } }
  });
  scheduleHideSplash();
}

store.hooks.afterStateChange = afterStateChange;
store.hooks.syncCeilingLight = syncCeilingLightUI;
store.hooks.refreshProps = () => {
  props.refreshProps();
  updateSideBadges();
  // S342: w trybie Mebel zmiana zaznaczenia tylko podświetla element — wszystkie płyty zostają widoczne.
  if (store.workMode === 'construction') mebelView.syncSelection();
  syncXrBarLabels(); // S272: Pokoj + zaznaczony mebel = Montuj w AR
};
store.hooks.draftSoon = saveDraftSoon; store.hooks.onUndo = (label) => { if (appToast) appToast(label ? i18n.t('undo.toast').replace('{label}', label) : i18n.t('undo.toastGeneric')); }; store.hooks.toast = (m) => { if (appToast) appToast(m); };
store.hooks.deleteSelected = deleteSelected;
store.hooks.ungroup = ungroup;
store.hooks.deleteAssembly = deleteAssembly;
store.hooks.detachAssembly = detachAssembly;
store.hooks.openKitchen = () => kitchen.openKitchen();
store.hooks.openWardrobeGroup = (gid) => wardrobe.openWardrobeForGroup(gid); store.hooks.openClosetGroup = async (gid) => { const cl = await lazyLoad('./js/closet.js'); if (!cl) return; cl.openClosetDialog({ afterStateChange: () => afterStateChange(), setSelected: (id) => scene.setSelected(id), frameElements: (ids) => scene.frameElements(ids), afterBuild: () => buildNext.show() }, null, gid); }; // S666: edycja wnętrza szafy z kreatora Szafa…
store.hooks.openCabinetGroup = (gid) => cabinet.openCabinetForGroup(gid);

installTvBootDiag({ tvMode: TV_MODE, search: location.search });
if ('serviceWorker' in navigator && !TV_MODE) navigator.serviceWorker.register('./sw.js').catch(() => {}); // S529: TV bez SW (precache 62 MB wieszal telewizor)
if (TV_MODE && 'serviceWorker' in navigator) { // S529: TV — wyrejestruj stary SW i wyczysc cache (wolna pamiec)
  try { navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => { try { r.unregister(); } catch (e) {} })).catch(() => {}); } catch (e) {}
  try { if (window.caches && caches.keys) caches.keys().then((ks) => ks.forEach((k) => { try { caches.delete(k); } catch (e) {} })).catch(() => {}); } catch (e) {}
}
try { boot(); hints.initHints(); window.__stolarzBooted = true; } catch (err) { if (typeof window !== 'undefined' && typeof window.__showEditorBootError === 'function') window.__showEditorBootError(err); else { try { console.error('[boot]', err); } catch (e) {} } } // S428: globalny straznik startu
