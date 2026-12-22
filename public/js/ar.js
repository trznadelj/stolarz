import * as THREE from 'three';
import * as store from './store.js';
import * as scene from './scene.js';
import * as bom from './bom.js';
import { assemblyStepsForAR, arStepHeadline, tf } from './assembly-steps.js';
import { t } from './i18n.js';
import { updateXrCameraUnion } from './xr-camera.js';

// S109: AR na telefonie (WebXR immersive-ar) — podgląd pokoju 1:1 na podłodze rzeczywistego pomieszczenia.
// Scena jest w milimetrach; rig ma skalę 1000 (1 m XR = 1000 mm), a arCam jest dzieckiem riga (pozycja w metrach).
// Hit-test (viewer space) daje punkt na podłodze w metrach; rig jest tak ustawiony, by świat sceny (mm)
// pokrył się z rzeczywistym miejscem trafienia, a przód pokoju (+Z) był zwrócony do gracza.
// Render: renderer.xr + wspólna naprawa union-kamery XR (xr-camera.js, S105/S106) + przezroczyste tło (passthrough).
//
// S111: tryb montażu (arMode = 'assembly') — ten sam hit-test i rig, ale w scenie zostaje tylko zaznaczony
// mebel (1:1 na trafionej podłodze). Overlay prowadzi krok po kroku (kroki z assembly-steps.js):
// aktualne części bursztynowe i pulsujące, zrobione normalne, przyszłe „duchy” (opacity ~0.18).

const RING_IN = 75;   // mm promień wewnętrzny pierścienia na podłodze
const RING_OUT = 105; // mm promień zewnętrzny
const LAYER_RETICLE = 1; // warstwa reticle: przed postawieniem kamera XR widzi tylko ją (pokój/mebel ukryty)
const AMBER = 0xf2a93b; // kolor podświetlenia bieżącego kroku (jak bursztyn w diagramach 2D)
const GHOST_OPACITY = 0.18; // przezroczystość „duchów” przyszłych części
const SELECTION_BLUES = [0x3b82f6, 0x2563eb, 0x1f4f86]; // niebieskie podświetlenie edytora — czyścimy w AR
const AR_INTERACT_FAR = 8000; // S113: mm — zasięg „stuknięcia” w AR (promień ze środka ekranu)
const AIM_INTERVAL = 100; // S113: ms — odświeżanie celownika (raycast co ~100 ms, nie każdą klatkę)

let api = null;
let active = false;
let session = null;
let rig = null;
let arCam = null;
let reticle = null;
let saved = null;
let viewerSpace = null;
let localSpace = null;
let hitTestSource = null;
let currentHit = null; // {x,y,z} w metrach, przestrzeń referencyjna 'local'
let viewerPos = null;
let viewerBackward = null; // {x,z} — poziomy kierunek "do tyłu" telefonu (fallback orientacji)
let placed = false;
let anchor = null; // {x,y,z,yaw,rig:{x,y,z}} — punkt postawienia pokoju
let arMode = 'room'; // 'room' | 'assembly'
let assembly = null; // { steps, stepIndex, items, focus, highlightMats, curSet, doneSet, finished }
let overlay = null;
let overlayStatus = null;
let overlayPlace = null;
let overlayExit = null;
let overlayHint = null;
let overlayBar = null;
let overlayCard = null;
let overlayStepNo = null;
let overlayStepTitle = null;
let overlayPrev = null;
let overlayNext = null;
let overlayStepExit = null;
let lastStatus = '';
let lastTime = 0;
let frameCount = 0;
let uiGuardUntil = 0; // po dotknięciu przycisku DOM nie traktuj tego samego dotknięcia jako XR select
let diagOpen = false; // S112: panel diagnostyczny AR (overlay DOM)
let diagMode = 'full';
let diagSnap = null;
let diagUnlitMat = null;
let xrCamState = null;
let overlayDiagToggle = null;
let overlayDiagPanel = null;
let overlayDiagInfo = null;
let overlayDiagBtns = null;
let overlayAim = null; // S113: celownik AR (środek ekranu) — zielony, gdy celuje w coś interaktywnego
let overlayFloor = null; // S113: przycisk „Podłoga” (ON/OFF) w overlayu AR
let overlayWalls = null; // S113: przycisk „Ściany” (ON/OFF) w overlayu AR
let floorVisible = true; // S113: podłoga w AR — domyślnie widoczna, przywracana po wyjściu
let wallsVisible = true; // S113: ściany (z sufitem) w AR — domyślnie widoczne, przywracane po wyjściu
let aimTarget = null;
let lastAimTime = 0;

const tmpPos = new THREE.Vector3();
const arRaycaster = new THREE.Raycaster();

export function isActive() { return active; }
export function isPlaced() { return placed; }
export function getMode() { return arMode; }
export function getAnchor() { return anchor ? { x: anchor.x, y: anchor.y, z: anchor.z, yaw: anchor.yaw, rig: { x: anchor.rig.x, y: anchor.rig.y, z: anchor.rig.z } } : null; }

export async function isARSupported() {
  try {
    if (!navigator.xr || !navigator.xr.isSessionSupported) return false;
    return await navigator.xr.isSessionSupported('immersive-ar');
  } catch (e) { return false; }
}

function showUnsupported() { try { alert(t('ar.unsupported')); } catch (e) {} }
function showError(key) { try { alert(t(key)); } catch (e) {} }

export function initAR(options) {
  api = options || {};
  const wire = (id, handler, titleKey) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.onclick = handler;
    (async () => {
      const ok = await isARSupported();
      btn.dataset.xr = ok ? '1' : '0';
      btn.title = ok ? t(titleKey) : t('ar.unavailable');
      btn.classList.toggle('ar-ready', !!ok);
      btn.classList.toggle('ar-unavailable', !ok);
      if (btn.setAttribute) {
        btn.setAttribute('aria-disabled', ok ? 'false' : 'true');
        btn.setAttribute('data-xr', ok ? '1' : '0');
      }
    })();
  };
  wire('btn-ar', () => { enterAR().catch((err) => { console.warn('AR:', err); showUnsupported(); }); }, 'ar.enterTitle');
  wire('btn-ar-assembly', () => { enterAssemblyAR().catch((err) => { console.warn('AR:', err); showUnsupported(); }); }, 'ar.assembly.enterTitle');
}

function markUi() { uiGuardUntil = (lastTime || 0) + 450; }

function applyOverlayTexts() {
  if (!overlay) return;
  const asm = arMode === 'assembly';
  if (overlayPlace) overlayPlace.textContent = t('ar.place');
  if (overlayExit) overlayExit.textContent = t('ar.exit');
  if (overlayHint) overlayHint.textContent = asm ? t('ar.assembly.hint') : t('ar.hint');
  if (overlayStepExit) overlayStepExit.textContent = t('ar.exit');
  if (overlayPrev) overlayPrev.textContent = t('ar.assembly.prev');
  if (overlayNext) overlayNext.textContent = t('ar.assembly.next');
  if (overlayDiagToggle) overlayDiagToggle.textContent = t('ar.diag.toggle');
  if (overlayDiagBtns) DIAG_BTNS.forEach(([mode, key]) => { const b = overlayDiagBtns[mode]; if (b) b.textContent = t(key); });
  refreshFloorButton();
  refreshWallsButton();
}

// ---- S113: podłoga w AR + celownik (środek ekranu) ----
function floorLabel() {
  return t('ar.floor') + ': ' + (floorVisible ? t('ar.floorOn') : t('ar.floorOff'));
}

function refreshFloorButton() {
  if (!overlayFloor) return;
  overlayFloor.textContent = floorLabel();
  overlayFloor.style.background = floorVisible ? '#2563eb' : 'rgba(20,24,33,0.8)';
  overlayFloor.style.borderColor = floorVisible ? '#93c5fd' : '#8ab6ff';
  if (overlayFloor.setAttribute) overlayFloor.setAttribute('aria-pressed', floorVisible ? 'true' : 'false');
}

function applyFloorVisibility() {
  try { if (scene.setFloorVisible) scene.setFloorVisible(floorVisible); } catch (e) {}
  refreshFloorButton();
}

// Przełącznik podłogi (tylko tryb pokoju; w montażu podłogi nie ma). Podłoga chowa się tylko wizualnie —
// ściany/pokój stoją 1:1, a passthrough pokazuje prawdziwą podłogę pod meblami.
export function toggleFloor() {
  if (!active || arMode !== 'room') return false;
  floorVisible = !floorVisible;
  applyFloorVisibility();
  return floorVisible;
}

export function isFloorVisible() { return floorVisible; }

function wallsLabel() {
  return t('ar.walls') + ': ' + (wallsVisible ? t('ar.wallsOn') : t('ar.wallsOff'));
}

function refreshWallsButton() {
  if (!overlayWalls) return;
  overlayWalls.textContent = wallsLabel();
  overlayWalls.style.background = wallsVisible ? '#2563eb' : 'rgba(20,24,33,0.8)';
  overlayWalls.style.borderColor = wallsVisible ? '#93c5fd' : '#8ab6ff';
  if (overlayWalls.setAttribute) overlayWalls.setAttribute('aria-pressed', wallsVisible ? 'true' : 'false');
}

function applyWallsVisibility() {
  try { if (scene.setWallsVisible) scene.setWallsVisible(wallsVisible); } catch (e) {}
  refreshWallsButton();
}

// Przełącznik ścian (tylko tryb pokoju): ściany + sufit + okna w ścianach znikają (przekrój), meble stoją 1:1.
export function toggleWalls() {
  if (!active || arMode !== 'room') return false;
  wallsVisible = !wallsVisible;
  applyWallsVisibility();
  return wallsVisible;
}

export function isWallsVisible() { return wallsVisible; }

// Promień z kamery XR w mm (po naprawie union-kamery) wzdłuż środka ekranu (-Z).
function pickInteractiveAtCenter() {
  if (!placed || arMode !== 'room' || !scene.vrPickInteractive) return null;
  const R = scene.renderer;
  const cam = (R && R.xr && R.xr.getCamera) ? R.xr.getCamera() : null;
  if (!cam || !cam.matrixWorld) return null;
  const origin = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
  const dir = new THREE.Vector3(0, 0, -1).transformDirection(cam.matrixWorld);
  arRaycaster.set(origin, dir);
  arRaycaster.near = 0;
  arRaycaster.far = AR_INTERACT_FAR;
  return scene.vrPickInteractive(arRaycaster);
}

function refreshAimVisual() {
  if (!overlayAim) return;
  const show = active && placed && arMode === 'room';
  overlayAim.style.display = show ? 'block' : 'none';
  const hit = !!(show && aimTarget);
  if (overlayAim.classList && overlayAim.classList.toggle) overlayAim.classList.toggle('ar-aim-hit', hit);
  overlayAim.style.borderColor = hit ? '#44ff88' : 'rgba(255,255,255,0.9)';
  overlayAim.style.background = hit ? 'rgba(68,255,136,0.45)' : 'rgba(0,0,0,0.2)';
  overlayAim.style.boxShadow = hit ? '0 0 10px rgba(68,255,136,0.9)' : '0 0 4px rgba(0,0,0,0.7)';
}

function updateAim(time) {
  if (!placed || arMode !== 'room') {
    aimTarget = null;
    lastAimTime = 0;
    refreshAimVisual();
    return;
  }
  if (!lastAimTime || time - lastAimTime >= AIM_INTERVAL || time < lastAimTime) {
    lastAimTime = time;
    aimTarget = pickInteractiveAtCenter();
  }
  refreshAimVisual();
}

function ensureOverlay() {
  if (overlay) {
    applyOverlayTexts();
    lastStatus = '';
    updateAssemblyOverlay();
    return overlay;
  }
  const d = document;
  const root = d.createElement('div');
  root.id = 'ar-overlay';
  root.className = 'ar-overlay';
  root.style.position = 'fixed';
  root.style.left = '0'; root.style.top = '0'; root.style.right = '0'; root.style.bottom = '0';
  root.style.display = 'none';
  root.style.pointerEvents = 'none';
  root.style.zIndex = '10000';
  root.style.fontFamily = 'system-ui, sans-serif';

  const status = d.createElement('div');
  status.id = 'ar-status';
  status.className = 'ar-status';
  status.style.position = 'absolute';
  status.style.left = '50%'; status.style.top = '16px'; status.style.transform = 'translateX(-50%)';
  status.style.background = 'rgba(20,24,33,0.8)'; status.style.color = '#fff';
  status.style.padding = '10px 16px'; status.style.borderRadius = '999px';
  status.style.fontSize = '15px'; status.style.textAlign = 'center'; status.style.maxWidth = '90vw';

  const hint = d.createElement('div');
  hint.className = 'ar-hint';
  hint.style.position = 'absolute'; hint.style.left = '50%'; hint.style.bottom = '96px'; hint.style.transform = 'translateX(-50%)';
  hint.style.width = '90vw'; hint.style.textAlign = 'center'; hint.style.color = '#e6eefb';
  hint.style.fontSize = '13px'; hint.style.textShadow = '0 1px 4px rgba(0,0,0,0.9)';
  hint.textContent = t('ar.hint');

  const bar = d.createElement('div');
  bar.className = 'ar-bar';
  bar.style.position = 'absolute'; bar.style.left = '0'; bar.style.right = '0'; bar.style.bottom = '24px';
  bar.style.display = 'flex'; bar.style.gap = '12px'; bar.style.justifyContent = 'center'; bar.style.alignItems = 'center';
  bar.style.flexWrap = 'wrap'; bar.style.padding = '0 10px'; bar.style.boxSizing = 'border-box';

  const place = d.createElement('button');
  place.id = 'ar-place'; place.type = 'button'; place.className = 'ar-btn ar-place';
  place.textContent = t('ar.place');
  place.setAttribute('data-i18n', 'ar.place');
  place.style.pointerEvents = 'auto'; place.style.padding = '14px 22px'; place.style.borderRadius = '14px';
  place.style.border = '0'; place.style.background = '#2563eb'; place.style.color = '#fff';
  place.style.fontSize = '17px'; place.style.fontWeight = '700';
  place.onclick = (e) => { if (e && e.preventDefault) e.preventDefault(); markUi(); placeAtReticle(); };

  // S113: przełącznik podłogi (tryb pokoju) — duży przycisk dotykowy z etykietą i stanem ON/OFF.
  const floor = d.createElement('button');
  floor.id = 'ar-floor'; floor.type = 'button'; floor.className = 'ar-btn ar-floor';
  floor.textContent = floorLabel();
  floor.setAttribute('data-i18n', 'ar.floor');
  floor.style.pointerEvents = 'auto'; floor.style.padding = '14px 16px'; floor.style.borderRadius = '14px';
  floor.style.border = '1px solid #8ab6ff'; floor.style.background = '#2563eb'; floor.style.color = '#fff';
  floor.style.fontSize = '16px'; floor.style.fontWeight = '700';
  floor.onclick = (e) => { if (e && e.preventDefault) e.preventDefault(); markUi(); toggleFloor(); };

  const exit = d.createElement('button');
  exit.id = 'ar-exit'; exit.type = 'button'; exit.className = 'ar-btn ar-exit';
  exit.textContent = t('ar.exit');
  exit.setAttribute('data-i18n', 'ar.exit');
  exit.style.pointerEvents = 'auto'; exit.style.padding = '14px 20px'; exit.style.borderRadius = '14px';
  exit.style.border = '1px solid #8ab6ff'; exit.style.background = 'rgba(20,24,33,0.8)'; exit.style.color = '#fff';
  exit.style.fontSize = '17px'; exit.style.fontWeight = '700';
  exit.onclick = (e) => { if (e && e.preventDefault) e.preventDefault(); exitAR(); };

  // S113: przełącznik ścian (tryb pokoju) — obok podłogi, ten sam duży styl dotykowy.
  const walls = d.createElement('button');
  walls.id = 'ar-walls'; walls.type = 'button'; walls.className = 'ar-btn ar-walls';
  walls.textContent = wallsLabel();
  walls.setAttribute('data-i18n', 'ar.walls');
  walls.style.pointerEvents = 'auto'; walls.style.padding = '14px 16px'; walls.style.borderRadius = '14px';
  walls.style.border = '1px solid #8ab6ff'; walls.style.background = '#2563eb'; walls.style.color = '#fff';
  walls.style.fontSize = '16px'; walls.style.fontWeight = '700';
  walls.onclick = (e) => { if (e && e.preventDefault) e.preventDefault(); markUi(); toggleWalls(); };

  bar.appendChild(place); bar.appendChild(floor); bar.appendChild(walls); bar.appendChild(exit);
  root.appendChild(status); root.appendChild(hint); root.appendChild(bar);

  // S113: celownik AR — mały dysk na środku ekranu (zielony, gdy w zasięgu jest coś interaktywnego).
  const aim = d.createElement('div');
  aim.id = 'ar-aim'; aim.className = 'ar-aim';
  aim.style.position = 'absolute'; aim.style.left = '50%'; aim.style.top = '50%';
  aim.style.width = '14px'; aim.style.height = '14px'; aim.style.marginLeft = '-7px'; aim.style.marginTop = '-7px';
  aim.style.borderRadius = '50%'; aim.style.boxSizing = 'border-box';
  aim.style.border = '2px solid rgba(255,255,255,0.9)'; aim.style.background = 'rgba(0,0,0,0.2)';
  aim.style.boxShadow = '0 0 4px rgba(0,0,0,0.7)';
  aim.style.pointerEvents = 'none'; aim.style.display = 'none';
  root.appendChild(aim);

  // Karta kroku montażu (S111): „Krok N/M” + krótki tytuł + Wstecz/Dalej/Exit. Widoczna po postawieniu mebla.
  const card = d.createElement('div');
  card.id = 'ar-step-card'; card.className = 'ar-step-card';
  card.style.position = 'absolute'; card.style.left = '0'; card.style.right = '0'; card.style.bottom = '0';
  card.style.display = 'none'; card.style.flexDirection = 'column'; card.style.gap = '10px';
  card.style.padding = '16px 16px 22px'; card.style.background = 'rgba(15,20,30,0.9)';
  card.style.color = '#fff'; card.style.borderRadius = '20px 20px 0 0';
  card.style.pointerEvents = 'auto'; card.style.boxSizing = 'border-box';

  const head = d.createElement('div');
  head.style.display = 'flex'; head.style.alignItems = 'center'; head.style.justifyContent = 'space-between'; head.style.gap = '12px';

  const stepNo = d.createElement('div');
  stepNo.id = 'ar-step-no'; stepNo.className = 'ar-step-no';
  stepNo.style.fontSize = '20px'; stepNo.style.fontWeight = '800'; stepNo.style.color = '#f2c66d';

  const stepExit = d.createElement('button');
  stepExit.id = 'ar-step-exit'; stepExit.type = 'button'; stepExit.className = 'ar-btn ar-step-exit';
  stepExit.style.pointerEvents = 'auto'; stepExit.style.padding = '10px 16px'; stepExit.style.borderRadius = '12px';
  stepExit.style.border = '1px solid #8ab6ff'; stepExit.style.background = 'rgba(20,24,33,0.8)'; stepExit.style.color = '#fff';
  stepExit.style.fontSize = '15px'; stepExit.style.fontWeight = '700';
  stepExit.onclick = (e) => { if (e && e.preventDefault) e.preventDefault(); exitAR(); };
  head.appendChild(stepNo); head.appendChild(stepExit);

  const stepTitle = d.createElement('div');
  stepTitle.id = 'ar-step-title'; stepTitle.className = 'ar-step-title';
  stepTitle.style.fontSize = '19px'; stepTitle.style.fontWeight = '700'; stepTitle.style.lineHeight = '1.25';

  const nav = d.createElement('div');
  nav.style.display = 'flex'; nav.style.gap = '10px';

  const prev = d.createElement('button');
  prev.id = 'ar-step-prev'; prev.type = 'button'; prev.className = 'ar-btn ar-step-prev';
  prev.style.flex = '1'; prev.style.pointerEvents = 'auto'; prev.style.padding = '16px 12px'; prev.style.borderRadius = '14px';
  prev.style.border = '1px solid #8ab6ff'; prev.style.background = 'rgba(20,24,33,0.85)'; prev.style.color = '#fff';
  prev.style.fontSize = '18px'; prev.style.fontWeight = '700';
  prev.onclick = (e) => { if (e && e.preventDefault) e.preventDefault(); markUi(); prevStep(); };

  const next = d.createElement('button');
  next.id = 'ar-step-next'; next.type = 'button'; next.className = 'ar-btn ar-step-next';
  next.style.flex = '1'; next.style.pointerEvents = 'auto'; next.style.padding = '16px 12px'; next.style.borderRadius = '14px';
  next.style.border = '0'; next.style.background = '#f2a93b'; next.style.color = '#1b1d23';
  next.style.fontSize = '18px'; next.style.fontWeight = '800';
  next.onclick = (e) => { if (e && e.preventDefault) e.preventDefault(); markUi(); nextStep(); };

  nav.appendChild(prev); nav.appendChild(next);
  card.appendChild(head); card.appendChild(stepTitle); card.appendChild(nav);
  root.appendChild(card);

  // S112: tryb diagnostyczny — mały panel z info o wyglądzie i przyciski przełączające źródła światła/tonemap.
  const diagToggle = d.createElement('button');
  diagToggle.id = 'ar-diag-toggle'; diagToggle.type = 'button'; diagToggle.className = 'ar-btn ar-diag-toggle';
  diagToggle.style.position = 'absolute'; diagToggle.style.right = '10px'; diagToggle.style.top = '12px';
  diagToggle.style.pointerEvents = 'auto'; diagToggle.style.padding = '8px 12px'; diagToggle.style.borderRadius = '10px';
  diagToggle.style.border = '1px solid #8ab6ff'; diagToggle.style.background = 'rgba(20,24,33,0.85)'; diagToggle.style.color = '#fff';
  diagToggle.style.fontSize = '12px'; diagToggle.style.fontWeight = '700';
  diagToggle.textContent = t('ar.diag.toggle');
  diagToggle.onclick = (e) => { if (e && e.preventDefault) e.preventDefault(); markUi(); toggleDiag(); };

  const diagPanel = d.createElement('div');
  diagPanel.id = 'ar-diag'; diagPanel.className = 'ar-diag';
  diagPanel.style.position = 'absolute'; diagPanel.style.right = '10px'; diagPanel.style.top = '56px';
  diagPanel.style.display = 'none'; diagPanel.style.flexDirection = 'column'; diagPanel.style.gap = '6px';
  diagPanel.style.maxWidth = '54vw'; diagPanel.style.maxHeight = '62vh'; diagPanel.style.overflowY = 'auto';
  diagPanel.style.padding = '8px 10px'; diagPanel.style.borderRadius = '12px';
  diagPanel.style.background = 'rgba(10,14,22,0.92)'; diagPanel.style.color = '#e8eefc';
  diagPanel.style.border = '1px solid rgba(138,182,255,0.45)'; diagPanel.style.pointerEvents = 'auto';
  diagPanel.style.boxSizing = 'border-box';

  const diagInfo = d.createElement('div');
  diagInfo.id = 'ar-diag-info'; diagInfo.className = 'ar-diag-info';
  diagInfo.style.fontFamily = 'ui-monospace, monospace'; diagInfo.style.fontSize = '10px';
  diagInfo.style.lineHeight = '1.35'; diagInfo.style.whiteSpace = 'pre-wrap'; diagInfo.style.wordBreak = 'break-word';
  diagPanel.appendChild(diagInfo);

  const diagBtns = {};
  DIAG_BTNS.forEach(([mode, key]) => {
    const b = d.createElement('button');
    b.type = 'button'; b.id = 'ar-diag-' + mode; b.className = 'ar-btn ar-diag-btn';
    b.textContent = t(key); b.dataset.mode = mode;
    b.style.pointerEvents = 'auto'; b.style.padding = '7px 10px'; b.style.borderRadius = '9px';
    b.style.border = '1px solid #8ab6ff'; b.style.background = 'rgba(20,24,33,0.85)'; b.style.color = '#fff';
    b.style.fontSize = '11px'; b.style.fontWeight = '700'; b.style.textAlign = 'left';
    b.onclick = (e) => { if (e && e.preventDefault) e.preventDefault(); markUi(); applyLookDiag(mode); };
    diagBtns[mode] = b;
    diagPanel.appendChild(b);
  });
  root.appendChild(diagToggle); root.appendChild(diagPanel);

  d.body.appendChild(root);
  overlay = root; overlayStatus = status; overlayPlace = place; overlayExit = exit; overlayHint = hint;
  overlayBar = bar; overlayCard = card; overlayStepNo = stepNo; overlayStepTitle = stepTitle;
  overlayPrev = prev; overlayNext = next; overlayStepExit = stepExit;
  overlayDiagToggle = diagToggle; overlayDiagPanel = diagPanel; overlayDiagInfo = diagInfo; overlayDiagBtns = diagBtns;
  overlayAim = aim; overlayFloor = floor; overlayWalls = walls;
  applyOverlayTexts();
  updateAssemblyOverlay();
  lastStatus = '';
  return root;
}

function hideOverlay() {
  if (overlay) overlay.style.display = 'none';
}

// ---- S112: tryb diagnostyczny AR (overlay DOM) — info o wyglądzie + przełączanie źródeł światła/tonemap ----
// Pozwala na telefonie w jednej sesji sprawdzić, co świeci za mocno: pełny / bez env / bez słońca /
// bez okien / NoToneMapping / unlit (override MeshNormalMaterial). Stan wyjściowy zapamiętywany przy wejściu do AR.
const DIAG_BTNS = [
  ['full', 'ar.diag.full'], ['noenv', 'ar.diag.noEnv'], ['nosun', 'ar.diag.noSun'],
  ['nowin', 'ar.diag.noWin'], ['notone', 'ar.diag.noTone'], ['unlit', 'ar.diag.unlit']
];

function captureLookDiag() {
  const R = scene.renderer;
  const lights = [];
  scene.scene.traverse((o) => {
    if (!o || !o.isLight) return;
    lights.push({
      light: o, intensity: o.intensity, visible: o.visible,
      isDaylight: !!(o.userData && o.userData.isDaylight),
      isDirectional: !!o.isDirectionalLight
    });
  });
  return {
    toneMapping: R.toneMapping,
    exposure: R.toneMappingExposure,
    env: scene.scene.environment || null,
    envIntensity: scene.scene.environmentIntensity,
    lights
  };
}

function restoreLookBase() {
  const R = scene.renderer;
  const scn = scene.scene;
  if (!diagSnap) return;
  if (typeof diagSnap.toneMapping === 'number') R.toneMapping = diagSnap.toneMapping;
  if (typeof diagSnap.exposure === 'number') R.toneMappingExposure = diagSnap.exposure;
  if (scn) {
    scn.environment = diagSnap.env;
    if (diagSnap.envIntensity !== undefined) scn.environmentIntensity = diagSnap.envIntensity;
    scn.overrideMaterial = null;
  }
  diagSnap.lights.forEach((l) => { try { l.light.intensity = l.intensity; l.light.visible = l.visible; } catch (e) {} });
}

function refreshDiagButtons() {
  if (!overlayDiagBtns) return;
  Object.keys(overlayDiagBtns).forEach((k) => {
    const b = overlayDiagBtns[k];
    if (!b || !b.style) return;
    b.style.background = k === diagMode ? '#2563eb' : 'rgba(20,24,33,0.85)';
    b.style.borderColor = k === diagMode ? '#93c5fd' : '#8ab6ff';
  });
}

function applyLookDiag(mode) {
  if (!diagSnap) return;
  diagMode = mode || 'full';
  restoreLookBase();
  const R = scene.renderer;
  const scn = scene.scene;
  if (diagMode === 'noenv') {
    scn.environment = null;
  } else if (diagMode === 'nosun') {
    diagSnap.lights.forEach((l) => { if (l.isDirectional) l.light.intensity = 0; });
  } else if (diagMode === 'nowin') {
    diagSnap.lights.forEach((l) => { if (l.isDaylight) l.light.intensity = 0; });
  } else if (diagMode === 'notone') {
    R.toneMapping = THREE.NoToneMapping;
  } else if (diagMode === 'unlit') {
    R.toneMapping = THREE.NoToneMapping;
    if (!diagUnlitMat) diagUnlitMat = new THREE.MeshNormalMaterial();
    scn.overrideMaterial = diagUnlitMat;
  }
  refreshDiagButtons();
  updateDiagPanel();
}

function toggleDiag() {
  diagOpen = !diagOpen;
  if (overlayDiagPanel) overlayDiagPanel.style.display = diagOpen ? 'flex' : 'none';
  if (diagOpen) {
    if (!diagSnap) { try { diagSnap = captureLookDiag(); } catch (e) { diagSnap = null; } }
    updateDiagPanel();
  }
}

function toneName(n) {
  if (n === THREE.AgXToneMapping) return 'AgX';
  if (n === THREE.ACESFilmicToneMapping) return 'ACES';
  if (n === THREE.NoToneMapping) return 'None';
  if (n === THREE.LinearToneMapping) return 'Linear';
  if (n === THREE.ReinhardToneMapping) return 'Reinhard';
  if (n === THREE.CineonToneMapping) return 'Cineon';
  return String(n);
}

function updateDiagPanel() {
  if (!overlayDiagInfo) return;
  const R = scene.renderer;
  const scn = scene.scene;
  let sunI = 0, winCount = 0, winMax = 0;
  if (diagSnap) {
    diagSnap.lights.forEach((l) => {
      if (l.isDaylight) { winCount++; winMax = Math.max(winMax, l.light.intensity); }
      else if (l.isDirectional) sunI += l.light.intensity;
    });
  }
  const xs = xrCamState;
  const lines = [
    'tone: ' + toneName(R.toneMapping) + '  exp: ' + (typeof R.toneMappingExposure === 'number' ? R.toneMappingExposure.toFixed(2) : '?'),
    'out: ' + (R.outputColorSpace || '?'),
    'env: ' + (scn.environment ? 'TAK' : 'brak'),
    'rig: ' + (rig ? rig.scale.x.toFixed(0) : '?'),
    'xr: ' + (xs ? (xs.views + ' widok, kamera x' + Number(xs.eyeScale).toFixed(2) + (xs.applied ? ' OK' : ' BRAK FIX')) : 'brak'),
    'sun: ' + sunI.toFixed(2) + '  okna: ' + winCount + ' max ' + Math.round(winMax),
    'tryb: ' + diagMode
  ];
  overlayDiagInfo.textContent = lines.join('\n');
}

function resetDiag() {
  try { if (diagSnap) restoreLookBase(); } catch (e) {}
  diagSnap = null;
  diagMode = 'full';
  diagOpen = false;
  if (overlayDiagPanel) overlayDiagPanel.style.display = 'none';
  refreshDiagButtons();
}

function updateAssemblyOverlay() {
  if (!overlay) return;
  const asmActive = arMode === 'assembly' && !!assembly;
  if (overlayCard) overlayCard.style.display = (asmActive && placed) ? 'flex' : 'none';
  if (overlayBar) overlayBar.style.display = (asmActive && placed) ? 'none' : 'flex';
  if (overlayHint) overlayHint.style.display = (asmActive && placed) ? 'none' : 'block';
  if (overlayFloor) overlayFloor.style.display = asmActive ? 'none' : ''; // S113: w montażu podłogi nie ma
  if (overlayWalls) overlayWalls.style.display = asmActive ? 'none' : ''; // S113: w montażu ścian nie ma
  if (overlayAim && asmActive) overlayAim.style.display = 'none';
  if (!asmActive) return;
  const steps = assembly.steps;
  const total = steps.length;
  const idx = assembly.stepIndex;
  const finished = idx >= total;
  if (overlayStepNo) overlayStepNo.textContent = finished ? t('ar.assembly.done') : tf('ar.assembly.step', { n: idx + 1, m: total });
  if (overlayStepTitle) overlayStepTitle.textContent = finished ? t('ar.assembly.doneHint') : arStepHeadline(steps[idx]);
  if (overlayPrev) {
    if (overlayPrev.style) overlayPrev.style.opacity = idx <= 0 ? '0.45' : '1';
    if (overlayPrev.setAttribute) overlayPrev.setAttribute('aria-disabled', idx <= 0 ? 'true' : 'false');
  }
  if (overlayNext) {
    if (overlayNext.style) overlayNext.style.display = finished ? 'none' : 'flex';
    if (overlayNext.setAttribute) overlayNext.setAttribute('aria-disabled', finished ? 'true' : 'false');
  }
}

function setStatus(key) {
  if (!overlayStatus || key === lastStatus) return;
  lastStatus = key;
  overlayStatus.textContent = t(key);
}

// Czyste funkcje transformacji (testowalne bez WebXR).

// Ustawienie pokoju w rzeczywistym punkcie trafienia na podłodze (hit, metry).
// Przód pokoju to +Z sceny; obracamy go w stronę gracza (viewer). Zwraca też transformację riga:
// świat_mm = rigPos + 1000 * R_y(yaw) * (real_m), gdzie R_y(yaw) to obrót three wokół Y.
export function computePlacement(hit, viewer, backward) {
  const h = hit || { x: 0, y: 0, z: 0 };
  let yaw = 0;
  if (viewer) {
    const dx = viewer.x - h.x, dz = viewer.z - h.z;
    const len = Math.hypot(dx, dz);
    if (len > 0.05) yaw = Math.atan2(dx, dz);
    else if (backward) yaw = Math.atan2(backward.x, backward.z);
  } else if (backward) {
    yaw = Math.atan2(backward.x, backward.z);
  }
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return {
    x: h.x, y: h.y, z: h.z, yaw,
    rig: {
      x: -1000 * (c * h.x + s * h.z),
      y: -1000 * h.y,
      z: -1000 * (-s * h.x + c * h.z)
    }
  };
}

// Pozycja rzeczywistego trafienia (metry) w układzie sceny (mm) względem postawionego pokoju (anchor).
export function reticleScenePosition(hit, a) {
  const dx = hit.x - a.x, dy = hit.y - a.y, dz = hit.z - a.z;
  const c = Math.cos(a.yaw), s = Math.sin(a.yaw);
  return {
    x: 1000 * (c * dx + s * dz),
    y: 1000 * dy,
    z: 1000 * (-s * dx + c * dz)
  };
}

function applyAnchor(a) {
  if (!rig || !a) return;
  const f = assembly && assembly.focus ? assembly.focus : null;
  rig.position.set(a.rig.x + (f ? f.x : 0), a.rig.y + (f ? f.y : 0), a.rig.z + (f ? f.z : 0));
  rig.rotation.set(0, a.yaw, 0);
  rig.updateMatrixWorld(true);
}

function readFrame(frame) {
  currentHit = null; viewerPos = null; viewerBackward = null;
  if (!frame) return;
  try {
    if (localSpace && frame.getViewerPose) {
      const vp = frame.getViewerPose(localSpace);
      if (vp && vp.transform) {
        const p = vp.transform.position;
        if (p) viewerPos = { x: p.x, y: p.y, z: p.z };
        const m = vp.transform.matrix;
        if (m) viewerBackward = { x: m[8], z: m[10] };
      }
    }
  } catch (e) {}
  try {
    if (hitTestSource && localSpace && frame.getHitTestResults) {
      const results = frame.getHitTestResults(hitTestSource);
      if (results && results.length) {
        const pose = results[0].getPose(localSpace);
        if (pose && pose.transform && pose.transform.position) {
          const p = pose.transform.position;
          currentHit = { x: p.x, y: p.y, z: p.z };
        }
      }
    }
  } catch (e) {}
}

export function placeAtReticle() {
  if (!active || !currentHit) return false;
  anchor = computePlacement(currentHit, viewerPos, viewerBackward);
  placed = true;
  applyAnchor(anchor);
  lastStatus = '';
  updateAssemblyOverlay();
  return true;
}

// ---- S111: montaż w AR — kroki i podświetlanie części ----

function buildAssemblyPlan() {
  const selId = store.selectedId;
  const el = selId && store.getEl ? store.getEl(selId) : null;
  if (!el) return { error: 'ar.assembly.noSelection' };
  const elements = (store.state && store.state.elements) || [];
  const ids = [];
  if (el.groupId) elements.forEach((e) => { if (e.groupId === el.groupId) ids.push(e.id); });
  if (!ids.length) ids.push(el.id);
  let res = null;
  try { res = bom.computeBOM(new Set(ids)); } catch (e) { console.warn('AR BOM:', e); }
  const rows = (res && res.rows) || [];
  const steps = assemblyStepsForAR(rows, { hardware: (res && res.hardware) || {} });
  if (!rows.length || !steps.length) return { error: 'ar.assembly.noParts' };
  return { ids, rows, steps, name: el.name || '' };
}

function captureMatBase(m) {
  const base = {
    transparent: m.transparent !== undefined ? !!m.transparent : undefined,
    opacity: typeof m.opacity === 'number' ? m.opacity : undefined,
    depthWrite: m.depthWrite !== undefined ? m.depthWrite : undefined,
    emissive: m.emissive && m.emissive.getHex ? m.emissive.getHex() : null,
    emissiveIntensity: typeof m.emissiveIntensity === 'number' ? m.emissiveIntensity : undefined,
    color: m.color && m.color.getHex ? m.color.getHex() : null
  };
  if (base.emissive != null && SELECTION_BLUES.indexOf(base.emissive) >= 0) {
    base.emissive = 0x000000;
    if (base.emissiveIntensity !== undefined) base.emissiveIntensity = 0;
  }
  return base;
}

function applyMatState(m, base, state) {
  if (!m || !base) return;
  const prev = m.__arState;
  if (m.transparent !== undefined && base.transparent !== undefined) m.transparent = base.transparent;
  if (m.opacity !== undefined && base.opacity !== undefined) m.opacity = base.opacity;
  if (m.depthWrite !== undefined && base.depthWrite !== undefined) m.depthWrite = base.depthWrite;
  if (m.color && m.color.setHex && base.color != null) m.color.setHex(base.color);
  if (m.emissive && m.emissive.setHex && base.emissive != null) {
    m.emissive.setHex(base.emissive);
    if (m.emissiveIntensity !== undefined && base.emissiveIntensity !== undefined) m.emissiveIntensity = base.emissiveIntensity;
  }
  if (state === 'ghost') {
    if (m.transparent !== undefined) m.transparent = true;
    if (m.opacity !== undefined) m.opacity = GHOST_OPACITY;
    if (m.depthWrite !== undefined) m.depthWrite = false;
    if (m.emissive && m.emissive.setHex) {
      m.emissive.setHex(0x000000);
      if (m.emissiveIntensity !== undefined) m.emissiveIntensity = 0;
    }
  } else if (state === 'highlight') {
    if (m.emissive && m.emissive.setHex) {
      m.emissive.setHex(AMBER);
      if (m.emissiveIntensity !== undefined) m.emissiveIntensity = 0.8;
    } else if (m.color && m.color.setHex) {
      m.color.setHex(AMBER);
    }
  }
  if (prev !== state && (state === 'ghost' || prev === 'ghost')) m.needsUpdate = true;
  m.__arState = state;
}

function setupAssemblyMaterials(ids) {
  const items = [];
  (ids || []).forEach((id) => {
    const g = scene.elementGroups && scene.elementGroups.get ? scene.elementGroups.get(id) : null;
    if (!g) return;
    const records = [];
    g.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const orig = o.material;
      const list = Array.isArray(orig) ? orig : [orig];
      const cloned = list.map((m) => (m && m.clone ? m.clone() : m));
      const mats = cloned.map((m) => ({ m, base: captureMatBase(m) }));
      o.material = Array.isArray(orig) ? cloned : cloned[0];
      records.push({ mesh: o, orig, cloned, mats });
    });
    items.push({ id, group: g, records });
  });
  return items;
}

function applyPulse(time) {
  if (!assembly || !assembly.highlightMats || !assembly.highlightMats.length) return;
  const k = 0.65 + 0.35 * Math.sin((time || 0) * 0.006);
  const list = assembly.highlightMats;
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    if (m && m.emissive && typeof m.emissiveIntensity === 'number') m.emissiveIntensity = k;
  }
}

function applyAssemblyStep() {
  if (!assembly) return;
  const steps = assembly.steps;
  const idx = assembly.stepIndex;
  const finished = idx >= steps.length;
  const doneSet = new Set();
  for (let i = 0; i < Math.min(idx, steps.length); i++) steps[i].elIds.forEach((id) => doneSet.add(id));
  const curSet = finished ? new Set() : new Set(steps[idx].elIds);
  const highlightMats = [];
  assembly.items.forEach((it) => {
    const state = finished ? 'done' : (curSet.has(it.id) ? 'highlight' : (doneSet.has(it.id) ? 'done' : 'ghost'));
    it.records.forEach((rec) => rec.mats.forEach((mm) => {
      applyMatState(mm.m, mm.base, state);
      if (state === 'highlight' && mm.m) highlightMats.push(mm.m);
    }));
  });
  assembly.highlightMats = highlightMats;
  assembly.curSet = curSet;
  assembly.doneSet = doneSet;
  assembly.finished = finished;
  applyPulse(lastTime || 0);
  updateAssemblyOverlay();
  try { if (scene.markShadowsDirty) scene.markShadowsDirty(); } catch (e) {}
}

function cleanupAssembly() {
  if (!assembly) return;
  const a = assembly;
  assembly = null;
  a.items.forEach((it) => it.records.forEach((rec) => {
    try { rec.mesh.material = rec.orig; } catch (e) {}
    rec.cloned.forEach((m) => {
      if (m && m !== rec.orig && m.dispose) { try { m.dispose(); } catch (e) {} }
    });
  }));
  try { if (scene.clearIsolation) scene.clearIsolation(); } catch (e) {}
  updateAssemblyOverlay();
}

export function nextStep() {
  if (!active || arMode !== 'assembly' || !assembly) return false;
  if (assembly.stepIndex >= assembly.steps.length) return false;
  assembly.stepIndex++;
  applyAssemblyStep();
  return true;
}

export function prevStep() {
  if (!active || arMode !== 'assembly' || !assembly) return false;
  if (assembly.stepIndex <= 0) return false;
  assembly.stepIndex--;
  applyAssemblyStep();
  return true;
}

export function getAssemblyState() {
  if (arMode !== 'assembly' || !assembly) return null;
  const steps = assembly.steps;
  const idx = assembly.stepIndex;
  const finished = idx >= steps.length;
  const curSet = finished ? new Set() : new Set(steps[idx].elIds);
  const doneSet = new Set();
  for (let i = 0; i < Math.min(idx, steps.length); i++) steps[i].elIds.forEach((id) => doneSet.add(id));
  const ids = assembly.items.map((it) => it.id);
  return {
    stepIndex: idx,
    total: steps.length,
    done: finished,
    current: ids.filter((id) => curSet.has(id)),
    completed: ids.filter((id) => doneSet.has(id) && !curSet.has(id)),
    future: ids.filter((id) => !curSet.has(id) && !doneSet.has(id)),
    focus: assembly.focus ? { x: assembly.focus.x, y: assembly.focus.y, z: assembly.focus.z } : null
  };
}

function onSelect() {
  if (!active) return;
  if (lastTime < uiGuardUntil) return; // dotknięcie przycisku overlaya nie jest osobnym „select”
  if (!placed) {
    if (currentHit) placeAtReticle();
    return;
  }
  if (arMode === 'assembly') { nextStep(); return; }
  // S113: tryb pokoju po postawieniu — stuknięcie celuje w mebel (drzwi/szuflady, lampa, zasłona).
  // Nie trafiło / nieinteraktywne → nic (bez przenoszenia pokoju).
  const target = pickInteractiveAtCenter();
  if (target && scene.vrApplyInteractive) {
    try { scene.vrApplyInteractive(target); } catch (e) {}
    lastAimTime = 0; // odśwież celownik po zmianie stanu (np. otwarte drzwi)
  }
}

function setupRig() {
  rig = new THREE.Group();
  rig.name = 'ar-rig';
  rig.scale.setScalar(1000); // 1 m XR = 1000 mm sceny (skala 1:1)
  scene.scene.add(rig);

  arCam = new THREE.PerspectiveCamera(70, 1, 0.05, 200);
  arCam.position.set(0, 1.6, 0);
  rig.add(arCam);

  reticle = new THREE.Mesh(
    new THREE.RingGeometry(RING_IN, RING_OUT, 40),
    new THREE.MeshBasicMaterial({ color: 0x44ff88, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
  );
  reticle.name = 'ar-reticle';
  reticle.rotation.x = -Math.PI / 2;
  reticle.position.y = 4;
  reticle.visible = false;
  reticle.layers.set(LAYER_RETICLE);
  scene.scene.add(reticle);
}

function cleanupRig() {
  if (hitTestSource && hitTestSource.cancel) { try { hitTestSource.cancel(); } catch (e) {} }
  hitTestSource = null;
  if (rig && rig.parent) rig.parent.remove(rig);
  rig = null;
  arCam = null;
  if (reticle) {
    if (reticle.parent) reticle.parent.remove(reticle);
    if (reticle.geometry) reticle.geometry.dispose();
    if (reticle.material) reticle.material.dispose();
    reticle = null;
  }
}

function arFrame(time, frame) {
  if (!active || !rig || !arCam) return;
  lastTime = time;
  readFrame(frame);
  if (assembly) applyPulse(time);

  if (!placed) {
    if (currentHit && viewerPos) {
      anchor = computePlacement(currentHit, viewerPos, viewerBackward);
      applyAnchor(anchor);
    } else {
      anchor = null;
    }
  }

  const f = assembly && assembly.focus ? assembly.focus : null;
  const fx = f ? f.x : 0, fy = f ? f.y : 0, fz = f ? f.z : 0;
  if (reticle) {
    if (currentHit && anchor) {
      if (placed) {
        if (arMode === 'assembly') {
          reticle.visible = false; // mebel już stoi — pierścień zbędny
        } else {
          const rp = reticleScenePosition(currentHit, anchor);
          reticle.position.set(rp.x, rp.y + 4, rp.z);
          reticle.visible = true;
        }
      } else {
        reticle.position.set(fx, 4 + fy, fz); // podgląd: reticle = punkt trafienia = podstawa mebla/pokoju
        reticle.visible = true;
      }
    } else {
      reticle.visible = false;
    }
  }

  if (arMode === 'assembly') {
    setStatus(placed ? 'ar.assembly.status.placed' : (currentHit ? 'ar.assembly.status.aim' : 'ar.assembly.status.search'));
  } else {
    setStatus(placed ? 'ar.status.placed' : (currentHit ? 'ar.status.aim' : 'ar.status.search'));
  }

  scene.scene.updateMatrixWorld(true);
  const R = scene.renderer;
  // Przed postawieniem kamera XR widzi tylko warstwę reticle (pokój/mebel ukryty, passthrough).
  const mask = placed ? ((1 << 0) | (1 << LAYER_RETICLE)) : (1 << LAYER_RETICLE);
  if (arCam.layers) arCam.layers.mask = mask;

  // Pozycja telefonu w Układzie sceny (mm) do widoczności ścian: arCam local = pozycja z XR (m)
  if (viewerPos) arCam.position.set(viewerPos.x, viewerPos.y, viewerPos.z);
  if (placed) {
    try { scene.updateAnimations(); } catch (e) {}
    if (arMode !== 'assembly') {
      arCam.getWorldPosition(tmpPos);
      try { scene.updateRoomVisibility(tmpPos); } catch (e) {}
    }
  }

  xrCamState = updateXrCameraUnion(R, arCam); // naprawa union-kamery XR w mm (wspólna z vr.js; S112: także 1 widok AR)
  try {
    const camXR = R.xr.getCamera ? R.xr.getCamera() : null;
    if (camXR && camXR.layers) camXR.layers.mask = mask;
  } catch (e) {}
  updateAim(time); // S113: celownik AR (raycast co ~100 ms)
  R.render(scene.scene, arCam);
  frameCount++;
  if (diagOpen && frameCount % 10 === 0) updateDiagPanel();
}

function restoreSaved() {
  if (!saved) return;
  const R = scene.renderer;
  const C = scene.controls;
  const s = saved;
  saved = null;
  resetDiag(); // S112: przywróć wygląd po diagnostyce (env/światła/tonemap/overrideMaterial)
  cleanupAssembly();
  try { R.shadowMap.type = s.shadowType; } catch (e) {}
  for (const sh of s.shadows) {
    try {
      sh.light.shadow.mapSize.set(sh.w, sh.h);
      if (sh.light.shadow.map) { sh.light.shadow.map.dispose(); sh.light.shadow.map = null; }
    } catch (e) {}
  }
  try { if (scene.setVrMode) scene.setVrMode(false); } catch (e) {}
  try { if (scene.setPhotoreal) scene.setPhotoreal(s.photoreal); } catch (e) {}
  try { if (scene.buildScene) scene.buildScene(); } catch (e) {}
  try { R.setPixelRatio(s.pixelRatio); } catch (e) {}
  try { if (C) C.enabled = s.controlsEnabled; } catch (e) {}
  try { if (s.camState && scene.setCamState) scene.setCamState(s.camState); } catch (e) {}
  try { R.xr.cameraAutoUpdate = true; } catch (e) {}
  try { R.xr.enabled = s.xrEnabled; } catch (e) {}
  // AR: przywróć tło i przezroczystość bufora (passthrough)
  try {
    if (scene.scene) scene.scene.background = s.background;
  } catch (e) {}
  try {
    if (R.setClearColor) R.setClearColor(s.clearColor, s.clearAlpha);
    else if (R.setClearAlpha) R.setClearAlpha(s.clearAlpha);
  } catch (e) {}
  arMode = 'room';
}

function finishSession() {
  if (!active && !session && !saved) return;
  active = false;
  placed = false;
  anchor = null;
  currentHit = null;
  viewerPos = null;
  viewerBackward = null;
  lastTime = 0;
  frameCount = 0;
  lastStatus = '';
  uiGuardUntil = 0;
  arMode = 'room';
  xrCamState = null;
  aimTarget = null; lastAimTime = 0;
  floorVisible = true; // S113: po wyjściu z AR podłoga zawsze wraca
  wallsVisible = true; // S113: po wyjściu z AR ściany też wracają
  try { if (scene.setFloorVisible) scene.setFloorVisible(true); } catch (e) {}
  try { if (scene.setWallsVisible) scene.setWallsVisible(true); } catch (e) {}
  if (overlayAim) overlayAim.style.display = 'none';
  try { scene.renderer.setAnimationLoop(null); } catch (e) {}
  cleanupRig();
  try { cleanupAssembly(); } catch (e) {}
  try { resetDiag(); } catch (e) {}
  restoreSaved();
  if (session) {
    try { session.removeEventListener('end', onSessionEnd); } catch (e) {}
    try { session.removeEventListener('select', onSelect); } catch (e) {}
  }
  session = null;
  viewerSpace = null;
  localSpace = null;
  hideOverlay();
  document.body.classList.remove('ar-active');
  try { scene.updateSize(); } catch (e) {}
  try { window.dispatchEvent(new Event('resize')); } catch (e) {}
  if (api && api.onExit) { try { api.onExit(); } catch (e) {} }
}

function onSessionEnd() {
  finishSession();
}

export async function enterAR(options) {
  if (active) return true;
  const opts = (typeof options === 'string') ? { mode: options } : (options || {});
  const wantAssembly = opts.mode === 'assembly';
  if (!(await isARSupported())) { showUnsupported(); return false; }
  const R = scene.renderer;
  if (!R || !scene.scene || !R.xr) { showUnsupported(); return false; }
  if (R.xr.isPresenting) return false; // trwa już sesja XR (VR/AR)
  let plan = null;
  if (wantAssembly) {
    plan = buildAssemblyPlan();
    if (plan.error) { showError(plan.error); return false; }
  }
  if (scene.isRaytracing && scene.isRaytracing()) { try { scene.stopRaytrace(); } catch (e) {} }

  let clearColor = 0x000000, clearAlpha = 1;
  try { if (R.getClearColor) { const c = R.getClearColor(new THREE.Color()); if (c && c.getHex) clearColor = c.getHex(); } } catch (e) {}
  try { if (R.getClearAlpha) { const a = R.getClearAlpha(); if (typeof a === 'number') clearAlpha = a; } } catch (e) {}

  saved = {
    pixelRatio: R.getPixelRatio(),
    controlsEnabled: scene.controls ? scene.controls.enabled : true,
    camState: scene.getCamState ? scene.getCamState() : null,
    photoreal: scene.isPhotoreal ? scene.isPhotoreal() : false,
    shadowType: R.shadowMap.type,
    shadows: [],
    xrEnabled: R.xr.enabled,
    background: scene.scene.background,
    clearColor: clearColor,
    clearAlpha: clearAlpha
  };
  scene.scene.traverse((o) => {
    if (o.isDirectionalLight && o.castShadow && o.shadow) {
      saved.shadows.push({ light: o, w: o.shadow.mapSize.x, h: o.shadow.mapSize.y });
      o.shadow.mapSize.set(1024, 1024);
      if (o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
    }
  });
  R.shadowMap.type = THREE.PCFShadowMap;
  // Wygląd jak w prezentacji (AgX + studio env + czyste materiały PBR, bez czerwonych oznaczeń) — jak w VR.
  try { if (scene.setVrMode) scene.setVrMode(true); } catch (e) {}
  try { if (scene.setPhotoreal) scene.setPhotoreal(true); } catch (e) {}
  try { if (scene.buildScene) scene.buildScene(); } catch (e) {}
  // S112: zapamiętaj wygląd AR (AgX + studio env + światła w mm) do przełączania w trybie diagnostycznym.
  try { diagSnap = captureLookDiag(); } catch (e) { diagSnap = null; }
  diagMode = 'full';
  diagOpen = false;
  if (overlayDiagPanel) overlayDiagPanel.style.display = 'none';
  refreshDiagButtons();
  if (scene.controls) scene.controls.enabled = false;
  R.xr.enabled = true;
  R.xr.cameraAutoUpdate = false; // union-kamerę XR liczymy sami w mm (xr-camera.js)
  R.setPixelRatio(1);
  try { R.setScissorTest(false); } catch (e) {}

  // Passthrough: brak tła sceny i przezroczysty clear (kamera telefonu widoczna pod pokojem/meblami).
  scene.scene.background = null;
  try { R.setClearAlpha(0); } catch (e) {}
  try { R.setClearColor(0x000000, 0); } catch (e) {}

  arMode = wantAssembly ? 'assembly' : 'room';
  // S113: start AR z widoczną podłogą (stan z poprzedniej sesji nie wycieka).
  floorVisible = true; wallsVisible = true; aimTarget = null; lastAimTime = 0;
  try { if (scene.setFloorVisible) scene.setFloorVisible(true); } catch (e) {}
  try { if (scene.setWallsVisible) scene.setWallsVisible(true); } catch (e) {}

  if (plan) {
    // Izolacja mebla: ukryj pokój i pozostałe elementy, zostaw tylko zaznaczony mebel (1:1).
    try { if (scene.isolateElements) scene.isolateElements(plan.ids); } catch (e) {}
    const box = new THREE.Box3();
    plan.ids.forEach((id) => {
      const g = scene.elementGroups && scene.elementGroups.get ? scene.elementGroups.get(id) : null;
      if (!g) return;
      try { g.updateWorldMatrix(true, true); } catch (e) {}
      box.expandByObject(g);
    });
    let focus = { x: 0, y: 0, z: 0 };
    if (!box.isEmpty()) {
      const c = box.getCenter(new THREE.Vector3());
      focus = { x: c.x, y: box.min.y, z: c.z }; // podstawa mebla ląduje na trafionej podłodze
    }
    let items = [];
    try { items = setupAssemblyMaterials(plan.ids); } catch (e) {}
    assembly = {
      plan, steps: plan.steps, stepIndex: 0, items, focus,
      highlightMats: [], curSet: new Set(), doneSet: new Set(), finished: false
    };
    try { applyAssemblyStep(); } catch (e) { console.warn('AR assembly:', e); }
  }

  const ov = ensureOverlay();
  ov.style.display = 'block';
  updateAssemblyOverlay();

  let sess = null;
  try {
    sess = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['dom-overlay', 'light-estimation'],
      domOverlay: { root: ov }
    });
  } catch (e) {
    hideOverlay();
    cleanupAssembly();
    restoreSaved();
    showError('ar.sessionError');
    return false;
  }
  session = sess;
  try {
    viewerSpace = await sess.requestReferenceSpace('viewer');
    localSpace = await sess.requestReferenceSpace('local');
    hitTestSource = await sess.requestHitTestSource({ space: viewerSpace });
    if (!hitTestSource) throw new Error('hit-test');
  } catch (e) {
    hideOverlay();
    try { await sess.end(); } catch (_) {}
    session = null;
    cleanupRig();
    cleanupAssembly();
    restoreSaved();
    showError('ar.hitError');
    return false;
  }
  try { R.xr.setReferenceSpaceType('local'); } catch (e) {}

  setupRig();
  R.setAnimationLoop(arFrame);
  active = true;
  document.body.classList.add('ar-active');
  try {
    await R.xr.setSession(sess);
  } catch (e) {
    active = false;
    document.body.classList.remove('ar-active');
    hideOverlay();
    try { await sess.end(); } catch (_) {}
    cleanupRig();
    cleanupAssembly();
    restoreSaved();
    session = null;
    R.setAnimationLoop(null);
    arMode = 'room';
    showError('ar.sessionError');
    return false;
  }
  sess.addEventListener('end', onSessionEnd);
  sess.addEventListener('select', onSelect);
  return true;
}

// S111: wejście w tryb montażu zaznaczonego mebla (1:1, krok po kroku).
export async function enterAssemblyAR() {
  return enterAR({ mode: 'assembly' });
}

export async function exitAR() {
  if (session) {
    try { await session.end(); } catch (e) { finishSession(); }
    return;
  }
  finishSession();
}
