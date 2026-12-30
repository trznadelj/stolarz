import * as THREE from 'three';
import { t } from './i18n.js';

// S330: wspolny szkielet sesji XR (AR w ar.js i VR w vr.js) - wydzielony refaktor 1:1.
// Scena jest w milimetrach, rig XR ma skale 1000 (1 m XR = 1000 mm), a kamera XR jest dzieckiem riga.
// Roznice AR/VR (reticle/panel/kontrolery, tlo passthrough, przywracanie stanu) przekazujemy przez konfiguracje.

export async function isXrSupported(mode) {
  try {
    if (!navigator.xr || !navigator.xr.isSessionSupported) return false;
    return await navigator.xr.isSessionSupported(mode);
  } catch (e) { return false; }
}

export function showUnsupported(key) {
  try { alert(t(key)); } catch (e) {}
}

// Tworzy rig (skala 1000 = 1:1 mm) i kamere XR (metry, dziecko riga); onSetup dodaje elementy trybu (reticle/panel/kontrolery).
export function setupXrRig(sceneApi, name, onSetup) {
  const rig = new THREE.Group();
  rig.name = name;
  rig.scale.setScalar(1000); // 1 m XR = 1000 mm sceny (skala 1:1)
  sceneApi.scene.add(rig);

  const cam = new THREE.PerspectiveCamera(70, 1, 0.05, 200);
  cam.position.set(0, 1.6, 0);
  rig.add(cam);

  if (onSetup) onSetup(rig, cam);
  return { rig, cam };
}

// Sprzata rig XR: onBeforeRemove (hit-test/kontrolery), usuniecie riga ze sceny, onAfterRemove (dispose).
export function cleanupXrRig(rig, onBeforeRemove, onAfterRemove) {
  if (onBeforeRemove) onBeforeRemove();
  if (rig && rig.parent) rig.parent.remove(rig);
  if (onAfterRemove) onAfterRemove(rig);
}

// Wspolne przywracanie stanu po sesji XR (kolejnosc i try/catch 1:1 jak w ar.js/vr.js).
// hooks: before(s, R, C), restoreLook(s, R, C), after(s, R, C).
export function restoreXrSaved(s, sceneApi, hooks) {
  if (!s) return;
  hooks = hooks || {};
  const R = sceneApi.renderer;
  const C = sceneApi.controls;
  if (hooks.before) hooks.before(s, R, C);
  try { R.shadowMap.type = s.shadowType; } catch (e) {}
  for (const sh of s.shadows) {
    try {
      sh.light.shadow.mapSize.set(sh.w, sh.h);
      if (sh.light.shadow.map) { sh.light.shadow.map.dispose(); sh.light.shadow.map = null; }
    } catch (e) {}
  }
  if (hooks.restoreLook) hooks.restoreLook(s, R, C);
  try { R.setPixelRatio(s.pixelRatio); } catch (e) {}
  try { if (C) C.enabled = s.controlsEnabled; } catch (e) {}
  try { if (s.camState && sceneApi.setCamState) sceneApi.setCamState(s.camState); } catch (e) {}
  if (hooks.restoreFlags) {
    hooks.restoreFlags(s, R, C);
  } else {
    try { R.xr.cameraAutoUpdate = true; } catch (e) {}
    try { R.xr.enabled = s.xrEnabled; } catch (e) {}
  }
  if (hooks.after) hooks.after(s, R, C);
  try { window.dispatchEvent(new Event(hooks.restoredEvent || 'stolarz-xr-restored')); } catch (e) {}
}

// Wspolna koncowka sesji XR: reset stanu trybu -> stop petli -> cleanupRig -> sprzatanie trybu -> restoreSaved
// -> odpiecie sesji -> klasa body -> resize (kolejnosc 1:1 jak w ar.js/vr.js).
export function finishXrSession(cfg) {
  if (!cfg.isActive && !cfg.session && !cfg.saved) return;
  cfg.reset();
  try { cfg.scene.renderer.setAnimationLoop(null); } catch (e) {}
  cfg.cleanupRig();
  if (cfg.beforeRestore) cfg.beforeRestore();
  cfg.restoreSaved();
  if (cfg.afterRestore) cfg.afterRestore();
  document.body.classList.remove(cfg.bodyClass);
  try { cfg.scene.updateSize(); } catch (e) {}
  try { window.dispatchEvent(new Event('resize')); } catch (e) {}
}
