// S109: AR na telefonie (WebXR immersive-ar) — mock WebXR w Node (fake navigator.xr, hit-test, select):
// sesja, reticle na podłodze, postawienie pokoju 1:1, wyjście przywracające stan, brak AR → komunikat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as sc from './stubs/scene-ar-stub.mjs';
import * as store from '../../public/js/store.js';

const INDEX_SRC = readFileSync(new URL('../../public/index.html', import.meta.url), 'utf8');
const APP_SRC = readFileSync(new URL('../../public/app.js', import.meta.url), 'utf8');
const I18N_SRC = readFileSync(new URL('../../public/js/i18n.js', import.meta.url), 'utf8');
const AR_SRC = readFileSync(new URL('../../public/js/ar.js', import.meta.url), 'utf8');
const VR_SRC = readFileSync(new URL('../../public/js/vr.js', import.meta.url), 'utf8');
const SCENE_SRC = readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const PROFILES_SRC = readFileSync(new URL('../../public/js/profiles.js', import.meta.url), 'utf8');

// Minimalny DOM dla overlaya AR i przycisku w menu.
function makeEl(tag) {
  const el = {
    tagName: String(tag).toUpperCase(), children: [], style: {}, className: '', id: '', title: '', textContent: '', type: '',
    _attrs: {}, _classes: new Set(), dataset: {},
    classList: {
      add: (...c) => c.forEach((x) => el._classes.add(x)),
      remove: (...c) => c.forEach((x) => el._classes.delete(x)),
      toggle: (c, force) => { const on = force === undefined ? !el._classes.has(c) : !!force; if (on) el._classes.add(c); else el._classes.delete(c); return on; },
      contains: (c) => el._classes.has(c)
    },
    appendChild(ch) { this.children.push(ch); ch.parent = this; return ch; },
    removeChild(ch) { const i = this.children.indexOf(ch); if (i >= 0) this.children.splice(i, 1); return ch; },
    setAttribute(k, v) { this._attrs[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this._attrs, k) ? this._attrs[k] : null; }
  };
  return el;
}
function findById(root, id) {
  if (!root) return null;
  if (root.id === id) return root;
  for (const c of root.children || []) { const r = findById(c, id); if (r) return r; }
  return null;
}
// S272: segment VR/AR w pasku trybow (.mode-xr-btn) + minimalny dokument dla querySelectorAll.
function makeXrSegment(kind) {
  const btn = makeEl('button');
  btn.className = 'mode-xr-btn';
  btn.dataset.xr = kind;
  btn.setAttribute('data-xr', kind);
  return btn;
}
function makeXrDoc(segments) {
  return { querySelectorAll(sel) { return sel === '.mode-xr-btn' ? segments : []; } };
}
const dom = { created: [], byId: new Map() };
globalThis.document = {
  documentElement: { lang: 'pl' },
  body: makeEl('body'),
  createElement(tag) { const el = makeEl(tag); dom.created.push(el); return el; },
  getElementById(id) { return dom.byId.get(id) || dom.created.find((e) => e.id === id) || null; },
  querySelectorAll() { return []; }
};
if (typeof globalThis.window.dispatchEvent !== 'function') globalThis.window.dispatchEvent = () => {};
const alerts = [];
globalThis.alert = (m) => { alerts.push(String(m)); };

// Fake navigator.xr: immersive-ar + sesja z requestHitTestSource i zdarzeniem select.
let XR = null;
try {
  Object.defineProperty(globalThis.navigator, 'xr', { configurable: true, get() { return XR; } });
} catch (e) {
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { get xr() { return XR; } } });
}
function makeXR(supported) {
  const state = {
    supported, sessions: [], opts: [], hit: null,
    viewer: { pos: { x: 0, y: 1.6, z: 0.2 }, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }
  };
  class FakeSession extends EventTarget {
    constructor() {
      super();
      this.renderState = {}; this.inputSources = []; this.ended = false;
      this.refSpaces = []; this.hitOpts = null; this.hitSources = [];
    }
    async requestReferenceSpace(type) { const sp = { type }; this.refSpaces.push(sp); return sp; }
    async requestHitTestSource(opts) {
      this.hitOpts = opts;
      if (state.failHitTest) throw new Error('hit-test unavailable');
      const src = { opts, cancelled: false, cancel() { this.cancelled = true; } };
      this.hitSources.push(src);
      return src;
    }
    async end() {
      if (this.ended) return;
      this.ended = true;
      this.dispatchEvent(new Event('end'));
    }
  }
  state.FakeSession = FakeSession;
  state.xr = {
    isSessionSupported: async (mode) => (mode === 'immersive-ar' ? state.supported : false),
    requestSession: async (mode, opts) => {
      state.opts.push({ mode, opts });
      if (!state.supported) throw new Error('NotSupportedError');
      const s = new FakeSession();
      state.sessions.push(s);
      return s;
    }
  };
  return state;
}
function makeFrame(state) {
  return {
    getViewerPose() {
      const v = state.viewer;
      return v ? { transform: { position: { x: v.pos.x, y: v.pos.y, z: v.pos.z }, matrix: v.matrix } } : null;
    },
    getHitTestResults() {
      const h = state.hit;
      return h ? [{ getPose() { return { transform: { position: { x: h.x, y: h.y, z: h.z } } }; } }] : [];
    }
  };
}
const tick = (state, time) => { sc.renderer._loop(time, makeFrame(state)); };

test('AR: brak wsparcia — segment AR niedostępny w pasku, komunikat PL/EN, brak sesji', async () => {
  const i18n = await import('../../public/js/i18n.js');
  i18n.setLang('pl');
  sc.resetStub();
  XR = makeXR(false).xr;
  const xrModeBar = await import('../../public/js/xr-mode-bar.js');
  const segVr = makeXrSegment('vr');
  const segAr = makeXrSegment('ar');
  const barDoc = makeXrDoc([segVr, segAr]);
  // S272: widoczność segmentu AR zależy od navigator.xr.isSessionSupported('immersive-ar')
  const support = await xrModeBar.detectXrSupport(globalThis.navigator);
  assert.deepEqual(support, { vr: false, ar: false });
  xrModeBar.applyXrSupport(barDoc, support);
  assert.equal(segAr.classList.contains('xr-supported'), false);
  assert.equal(segAr.getAttribute('aria-hidden'), 'true');
  assert.equal(segAr.getAttribute('tabindex'), '-1');
  assert.equal(segVr.classList.contains('xr-supported'), false);
  const ar = await import('../../public/js/ar.js');
  assert.equal(ar.initAR, undefined, 'S272: initAR usunięte');
  assert.equal(await ar.isARSupported(), false);
  alerts.length = 0;
  assert.equal(await ar.enterAR(), false);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0], i18n.t('ar.unsupported'));
  assert.match(alerts[0], /Chrome/);
  assert.match(alerts[0], /Android/);
  assert.equal(ar.isActive(), false);
  assert.equal(sc.scene.background.getHex(), 0x17181c);
  assert.equal(sc.renderer._clearAlpha, 1);
  // wsparcie AR → segment staje się dostępny; VR nadal nie (tylko gogle)
  XR = makeXR(true).xr;
  const supportYes = await xrModeBar.detectXrSupport(globalThis.navigator);
  assert.deepEqual(supportYes, { vr: false, ar: true });
  xrModeBar.applyXrSupport(barDoc, supportYes);
  assert.equal(segAr.classList.contains('xr-supported'), true);
  assert.equal(segAr.getAttribute('aria-hidden'), 'false');
  assert.equal(segAr.getAttribute('tabindex'), '0');
  assert.equal(segVr.classList.contains('xr-supported'), false);
  i18n.setLang('en');
  assert.match(i18n.t('ar.unsupported'), /Chrome/);
  assert.match(i18n.t('ar.unsupported'), /Android/);
  assert.match(i18n.t('ar.place'), /Place/);
  i18n.setLang('pl');
});

test('AR: sesja immersive-ar, hit-test, reticle, postawienie 1:1 i wyjście przywraca stan', async () => {
  const i18n = await import('../../public/js/i18n.js');
  i18n.setLang('pl');
  sc.resetStub();
  sc.scene.background = new THREE.Color(0x123456);
  sc.renderer._clearColor = 0x445566; sc.renderer._clearAlpha = 1;
  const state = makeXR(true); XR = state.xr;
  const ar = await import('../../public/js/ar.js');
  assert.equal(await ar.isARSupported(), true);

  state.viewer.pos = { x: 0, y: 1.6, z: 0.2 };
  state.hit = null;
  const ok = await ar.enterAR();
  assert.equal(ok, true);
  assert.equal(ar.isActive(), true);
  assert.equal(state.sessions.length, 1);
  const sess = state.sessions[0];
  const call = state.opts[0];
  assert.equal(call.mode, 'immersive-ar');
  assert.deepEqual(call.opts.requiredFeatures, ['hit-test']);
  assert.deepEqual(call.opts.optionalFeatures, ['dom-overlay', 'light-estimation']);
  assert.ok(call.opts.domOverlay && call.opts.domOverlay.root);
  const ov = call.opts.domOverlay.root;
  assert.equal(ov.id, 'ar-overlay');
  assert.equal(ov.style.display, 'block');
  assert.equal(ov.style.pointerEvents, 'none');
  const placeBtn = findById(ov, 'ar-place');
  const exitBtn = findById(ov, 'ar-exit');
  const statusEl = findById(ov, 'ar-status');
  assert.ok(placeBtn && exitBtn && statusEl);
  assert.equal(placeBtn.textContent, i18n.t('ar.place'));
  assert.match(placeBtn.textContent, /Postaw tutaj/);
  assert.equal(exitBtn.textContent, i18n.t('ar.exit'));
  assert.deepEqual(sess.refSpaces.map((s) => s.type), ['viewer', 'local']);
  assert.equal(sess.hitOpts.space, sess.refSpaces[0], 'hit-test z viewer space');
  assert.equal(sc.xr.refType, 'local');
  assert.equal(sc.xr.isPresenting, true);
  assert.equal(sc.xr.enabled, true);
  assert.equal(sc.xr.cameraAutoUpdate, false);
  assert.equal(sc.renderer._pixelRatio, 1);
  assert.equal(sc.scene.background, null, 'passthrough: brak tła sceny');
  assert.equal(sc.renderer._clearAlpha, 0, 'passthrough: przezroczysty clear');
  assert.equal(sc.renderer._clearColor, 0x000000);
  assert.equal(globalThis.document.body.classList.contains('ar-active'), true);
  assert.ok(sc.calls.setVrMode.includes(true), 'AR włącza tryb VR (czyste materiały + AgX)');
  assert.ok(sc.calls.setPhotoreal.includes(true));
  assert.ok(sc.calls.buildScene >= 1, 'materiały przebudowane w czystym PBR');
  assert.ok(sc.calls.setVrMode.indexOf(true) >= 0);
  // rig (skala 1000 = 1:1 mm) i reticle na warstwie 1
  const rig = sc.scene.getObjectByName('ar-rig');
  const ret = sc.scene.getObjectByName('ar-reticle');
  assert.ok(rig && ret);
  assert.equal(rig.scale.x, 1000); assert.equal(rig.scale.y, 1000); assert.equal(rig.scale.z, 1000);
  const cam = rig.children.find((c) => c.isCamera);
  assert.ok(cam);
  assert.equal(cam.position.y, 1.6);
  assert.equal(ret.visible, false);
  assert.equal(ret.layers.mask, 1 << 1);

  // klatka bez trafienia: reticle ukryty, pokój nadal ukryty (kamera widzi tylko warstwę reticle)
  tick(state, 1000);
  assert.equal(ret.visible, false);
  assert.equal(ar.isPlaced(), false);
  assert.equal(statusEl.textContent, i18n.t('ar.status.search'));
  assert.equal(ar.placeAtReticle(), false);
  assert.equal(sc.renderer.lastRender.background, null);
  assert.equal(sc.renderer.lastRender.clearAlpha, 0);
  assert.equal(sc.renderer.lastRender.camLayers, 1 << 1);
  assert.ok(sc.renderer.lastRender.camXRFar > 100000, 'kamera XR w mm (wspólny helper): ' + sc.renderer.lastRender.camXRFar);

  // trafienie na podłodze przed telefonem: reticle widoczny, podgląd pokoju jeszcze ukryty
  state.hit = { x: 0, y: 0, z: -2 };
  tick(state, 1016);
  assert.equal(ret.visible, true);
  assert.equal(ar.isPlaced(), false);
  assert.ok(rig.position.z > 1900 && rig.position.z < 2100, 'rig podąża za trafieniem (podgląd): ' + rig.position.toArray());
  assert.equal(sc.renderer.lastRender.camLayers, 1 << 1);
  assert.ok(Math.abs(ret.position.x) < 1e-6 && Math.abs(ret.position.z) < 1e-6 && Math.abs(ret.position.y - 4) < 1e-6, 'reticle w punkcie trafienia: ' + ret.position.toArray());
  assert.equal(statusEl.textContent, i18n.t('ar.status.aim'));

  // stuknięcie w ekran (select) ustawia pokój na trafionym punkcie (metry → mm)
  state.hit = { x: 0.5, y: 0, z: -2.5 };
  state.viewer.pos = { x: 0.5, y: 1.6, z: 0 };
  tick(state, 1017); // nowe trafienie z klatki XR
  sess.dispatchEvent(new Event('select'));
  assert.equal(ar.isPlaced(), true);
  const a = ar.getAnchor();
  const exp = ar.computePlacement(state.hit, state.viewer.pos, { x: 0, z: 1 });
  assert.equal(a.x, exp.x); assert.equal(a.z, exp.z); assert.equal(a.yaw, exp.yaw);
  assert.ok(Math.abs(rig.position.x - exp.rig.x) < 1e-6 && Math.abs(rig.position.z - exp.rig.z) < 1e-6);
  assert.ok(Math.abs(rig.position.x + 500) < 1e-6 && Math.abs(rig.position.z - 2500) < 1e-6, 'rig: ' + rig.position.toArray());
  assert.ok(Math.abs(rig.rotation.y) < 1e-9, 'przód pokoju (+Z) w stronę gracza');
  tick(state, 1032);
  assert.equal(sc.renderer.lastRender.camLayers, (1 << 0) | (1 << 1), 'po postawieniu pokój + reticle widoczne');
  assert.equal(sc.renderer.lastRender.background, null);
  assert.ok(sc.calls.updateAnimations >= 1);
  assert.ok(sc.calls.updateRoomVisibility >= 1);
  // 1:1: kamera w mm w odległości 2,5 m od środka pokoju (scena mm)
  rig.updateMatrixWorld(true);
  const camWorld = cam.getWorldPosition(new THREE.Vector3());
  assert.ok(Math.abs(camWorld.x - 0) < 1e-3 && Math.abs(camWorld.y - 1600) < 1e-3 && Math.abs(camWorld.z - 2500) < 1e-3, 'kamera w mm: ' + camWorld.toArray());

  // po postawieniu pokój stoi (rig się nie rusza), a reticle jedzie za nowym trafieniem
  state.hit = { x: 0.8, y: 0, z: -3.0 };
  tick(state, 1048);
  assert.ok(Math.abs(rig.position.x + 500) < 1e-6 && Math.abs(rig.position.z - 2500) < 1e-6);
  const rp = ar.reticleScenePosition(state.hit, a);
  assert.ok(Math.abs(ret.position.x - rp.x) < 1e-6 && Math.abs(ret.position.z - rp.z) < 1e-6 && Math.abs(ret.position.y - (rp.y + 4)) < 1e-6, JSON.stringify(ret.position.toArray()));
  // dx = 0.8 - 0.5 = 0.3 m, dz = -3.0 - (-2.5) = -0.5 m → scena mm: (300, 0, -500)
  assert.ok(Math.abs(ret.position.x - 300) < 1e-6 && Math.abs(ret.position.z + 500) < 1e-6, 'reticle w mm: ' + ret.position.toArray());
  assert.equal(statusEl.textContent, i18n.t('ar.status.placed'));

  // „Postaw tutaj” przenosi pokój na nowe trafienie
  placeBtn.onclick({ preventDefault() {} });
  const a2 = ar.getAnchor();
  assert.equal(a2.x, 0.8); assert.equal(a2.z, -3.0);
  tick(state, 1064);
  assert.ok(Math.abs(rig.position.x - a2.rig.x) < 1e-6 && Math.abs(rig.position.z - a2.rig.z) < 1e-6);
  assert.equal(sc.renderer.lastRender.clearAlpha, 0);

  // wyjście przyciskiem: pełne przywrócenie stanu
  await ar.exitAR();
  assert.equal(ar.isActive(), false);
  assert.equal(ar.isPlaced(), false);
  assert.equal(sess.ended, true);
  assert.equal(sess.hitSources[0].cancelled, true);
  assert.equal(ov.style.display, 'none');
  assert.equal(globalThis.document.body.classList.contains('ar-active'), false);
  assert.equal(sc.renderer._loop, null);
  assert.equal(sc.scene.getObjectByName('ar-rig'), undefined);
  assert.equal(sc.scene.getObjectByName('ar-reticle'), undefined);
  assert.equal(sc.xr.isPresenting, false);
  assert.equal(sc.xr.cameraAutoUpdate, true);
  assert.equal(sc.xr.enabled, false);
  assert.equal(sc.renderer._pixelRatio, 2);
  assert.equal(sc.scene.background.getHex(), 0x123456);
  assert.equal(sc.renderer._clearColor, 0x445566);
  assert.equal(sc.renderer._clearAlpha, 1);
  assert.equal(sc.controls.enabled, true);
  assert.deepEqual(sc.calls.camStateSet, { pos: [123, 456, 789], target: [0, 0, 0] });
  assert.equal(sc.sunLight.shadow.mapSize.x, 2048);
  assert.equal(sc.calls.setVrMode[0], true);
  assert.equal(sc.calls.setVrMode[sc.calls.setVrMode.length - 1], false);
  assert.equal(sc.calls.setPhotoreal[sc.calls.setPhotoreal.length - 1], true);

  // ponowne wejście działa, a wyjście przez „end” sesji (gest wstecz) też sprząta
  state.hit = { x: 0, y: 0, z: -1.5 }; state.viewer.pos = { x: 0, y: 1.6, z: 0.2 };
  assert.equal(await ar.enterAR(), true);
  const sess2 = state.sessions[1];
  await sess2.end();
  assert.equal(ar.isActive(), false);
  assert.equal(sc.scene.getObjectByName('ar-rig'), undefined);
  assert.equal(sc.scene.background.getHex(), 0x123456);
  assert.equal(sc.renderer._clearAlpha, 1);
});

test('AR: odmowa sesji i brak hit-testu → komunikat błędu i przywrócony stan', async () => {
  const i18n = await import('../../public/js/i18n.js');
  i18n.setLang('pl');
  const ar = await import('../../public/js/ar.js');
  sc.resetStub();
  const state = makeXR(true); XR = state.xr;
  state.xr.requestSession = async () => { throw new Error('NotAllowedError'); };
  alerts.length = 0;
  assert.equal(await ar.enterAR(), false);
  assert.equal(ar.isActive(), false);
  assert.equal(alerts[0], i18n.t('ar.sessionError'));
  assert.equal(sc.scene.background.getHex(), 0x17181c);
  assert.equal(sc.renderer._clearAlpha, 1);
  assert.equal(sc.xr.cameraAutoUpdate, true);
  assert.equal(sc.scene.getObjectByName('ar-rig'), undefined);

  const state2 = makeXR(true); XR = state2.xr;
  state2.failHitTest = true;
  alerts.length = 0;
  assert.equal(await ar.enterAR(), false);
  assert.equal(ar.isActive(), false);
  assert.equal(alerts[0], i18n.t('ar.hitError'));
  assert.equal(state2.sessions[0].ended, true);
  assert.equal(sc.scene.background.getHex(), 0x17181c);
  assert.equal(sc.renderer._clearAlpha, 1);
});

test('AR: czyste funkcje — orientacja z pozy trafienia, skala 1:1 mm, reticle', async () => {
  const ar = await import('../../public/js/ar.js');
  // gracz za punktem trafienia (+Z) → yaw 0, przód pokoju (+Z) w stronę gracza
  const p0 = ar.computePlacement({ x: 0, y: 0, z: 0 }, { x: 0, y: 1.6, z: 1.5 });
  assert.ok(Math.abs(p0.yaw) < 1e-9);
  assert.ok(Math.abs(p0.rig.x) < 1e-9 && Math.abs(p0.rig.z) < 1e-9);
  // gracz z boku (+X) → yaw 90 stopni: R_y(90)*(0,0,1) = (1,0,0) w stronę gracza
  const p1 = ar.computePlacement({ x: 0, y: 0, z: 0 }, { x: 2, y: 1.6, z: 0 });
  assert.ok(Math.abs(p1.yaw - Math.PI / 2) < 1e-9);
  // przesunięty punkt trafienia (1,0,-2), yaw 90: rig = -1000 * R_y(yaw) * hit
  const p2 = ar.computePlacement({ x: 1, y: 0, z: -2 }, { x: 2, y: 1.6, z: -2 });
  assert.ok(Math.abs(p2.yaw - Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(p2.rig.x - 2000) < 1e-6 && Math.abs(p2.rig.z - 1000) < 1e-6, JSON.stringify(p2.rig));
  // reticle względem postawionego pokoju (obrót o 90°)
  const rp = ar.reticleScenePosition({ x: 1, y: 0.5, z: 0 }, { x: 0, y: 0, z: 0, yaw: Math.PI / 2 });
  assert.ok(Math.abs(rp.x) < 1e-6 && Math.abs(rp.z + 1000) < 1e-6 && Math.abs(rp.y - 500) < 1e-6, JSON.stringify(rp));
  // gracz nad trafieniem → kierunek z wektora "do tyłu" telefonu
  const p3 = ar.computePlacement({ x: 0, y: 0, z: 0 }, { x: 0, y: 1.6, z: 0 }, { x: 1, z: 0 });
  assert.ok(Math.abs(p3.yaw - Math.PI / 2) < 1e-9);
});

test('AR: passthrough, czyste materiały, hit-test i wspólna kamera XR w źródle', () => {
  assert.match(AR_SRC, /requestSession\('immersive-ar', \{/);
  assert.match(AR_SRC, /requiredFeatures: \['hit-test'\]/);
  assert.match(AR_SRC, /optionalFeatures: \['dom-overlay', 'light-estimation'\]/);
  assert.match(AR_SRC, /domOverlay: \{ root: ov \}/);
  assert.match(AR_SRC, /requestHitTestSource\(\{ space: viewerSpace \}\)/);
  assert.match(AR_SRC, /scene\.scene\.background = null;/);
  assert.match(AR_SRC, /R\.setClearAlpha\(0\)/);
  assert.match(AR_SRC, /R\.setClearColor\(0x000000, 0\)/);
  assert.match(AR_SRC, /scene\.setVrMode\(true\)/);
  assert.match(AR_SRC, /scene\.setPhotoreal\(true\)/);
  assert.match(AR_SRC, /from '\.\/xr-camera\.js'/);
  const iUnion = AR_SRC.indexOf('updateXrCameraUnion(R, arCam)');
  const iRender = AR_SRC.indexOf('R.render(scene.scene, arCam)');
  assert.ok(iUnion > 0 && iRender > iUnion, 'AR liczy union-kamerę XR w mm przed renderem');
  // Czyste materiały PBR (S106): AR korzysta z tej samej gałęzi co VR (setVrMode → setCleanMaterials)
  assert.match(SCENE_SRC, /export function setVrMode\(v\) \{[\s\S]*?setCleanMaterials\(vrMode\)/);
  // VR nie zepsuty: wspólny helper + blokada drugiej sesji XR
  assert.match(VR_SRC, /updateXrCameraUnionShared\(scene\.renderer, vrCam\)/);
  assert.match(VR_SRC, /if \(R\.xr && R\.xr\.isPresenting\) return false;/);
  // polskie i angielskie komunikaty o braku AR
  assert.match(AR_SRC, /showUnsupported/);
  // S113: stuknięcie w AR = wspólny raycast/akcja z VR (drzwi/szuflady, lampa, zasłona) + podłoga
  assert.match(AR_SRC, /scene\.vrPickInteractive\(arRaycaster\)/);
  assert.match(AR_SRC, /scene\.vrApplyInteractive\(target\)/);
  assert.match(AR_SRC, /scene\.setFloorVisible\(floorVisible\)/);
  assert.match(AR_SRC, /updateAim\(time\)/);
  assert.match(SCENE_SRC, /export function setFloorVisible\(v\)/);
  assert.match(SCENE_SRC, /floor\.userData\.isGround = true/);
  // S113: przełącznik ścian (ściany + sufit w wallMeshes)
  assert.match(AR_SRC, /scene\.setWallsVisible\(wallsVisible\)/);
  assert.match(AR_SRC, /toggleWalls\(\)/);
  assert.match(SCENE_SRC, /export function setWallsVisible\(v\)/);
  assert.match(SCENE_SRC, /if \(wallsHidden\) \{ setVis\(m, false\); return; \}/);
});

test('AR: tryb AR w pasku trybów (xr-mode-bar), i18n PL/EN, profile i pętla aplikacji', async () => {
  // S272: przyciski VR/AR/Montuj w AR zniknęły z menu Pomoc — zostały tylko segmenty paska trybów.
  assert.ok(!INDEX_SRC.includes('id="btn-vr"'), 'brak #btn-vr w index.html');
  assert.ok(!INDEX_SRC.includes('id="btn-ar"'), 'brak #btn-ar w index.html');
  assert.ok(!INDEX_SRC.includes('id="btn-ar-assembly"'), 'brak #btn-ar-assembly w index.html');
  const helpStart = INDEX_SRC.indexOf('data-fm-view="help"');
  const helpGroupStart = INDEX_SRC.indexOf('data-menu-group="help"', helpStart);
  const helpHtml = helpStart >= 0 && helpGroupStart >= 0 ? INDEX_SRC.slice(helpGroupStart, INDEX_SRC.indexOf('</div>', helpGroupStart)) : '';
  assert.ok(helpHtml.length > 50, 'widok Pomoc w menu');
  assert.ok(!/btn-(vr|ar|ar-assembly)/.test(helpHtml), 'brak VR/AR w Pomocy');
  for (const kind of ['vr', 'ar']) {
    assert.ok(INDEX_SRC.includes('class="mode-xr-btn" type="button" data-xr="' + kind + '"'), 'segment paska trybów: ' + kind);
  }
  assert.ok(INDEX_SRC.includes('data-i18n-title="ar.enterTitle"'), 'i18n tooltip AR');
  assert.ok(INDEX_SRC.includes('data-i18n-title="vr.enter"'), 'i18n tooltip VR');
  const used = [...new Set([...AR_SRC.matchAll(/'ar\.[a-zA-Z0-9.]+'/g)].map((m) => m[0]))];
  assert.ok(used.length >= 10, 'klucze ar.* w ar.js: ' + used.length);
  for (const k of used) {
    const n = I18N_SRC.split(k + ':').length - 1;
    assert.equal(n, 2, 'i18n: klucz ' + k + ' w PL i EN (jest ' + n + ')');
  }
  const i18n = await import('../../public/js/i18n.js');
  i18n.setLang('en'); assert.match(i18n.t('ar.unsupported'), /Chrome/); assert.match(i18n.t('ar.place'), /Place/);
  i18n.setLang('pl'); assert.match(i18n.t('ar.unsupported'), /Chrome/); assert.match(i18n.t('ar.place'), /Postaw/);
  assert.match(APP_SRC, /import\('\.\/js\/ar\.js'\)/);
  assert.match(APP_SRC, /alert\(i18n\.t\('ar\.loadError'\)\)/);
  assert.ok(!APP_SRC.includes('bindARButton'), 'S272: brak bindARButton');
  assert.ok(!APP_SRC.includes('bindVRButton'), 'S272: brak bindVRButton');
  assert.ok(!APP_SRC.includes('initAR({})') && !APP_SRC.includes('initVR({})'), 'S272: bez initAR/initVR');
  assert.match(APP_SRC, /async function enterVrMode\(\)/);
  assert.match(APP_SRC, /async function enterArMode\(\)/);
  assert.match(APP_SRC, /function arWantsAssembly\(\) \{ return xrModeBar\.arEntryMode\(\{ workMode: store\.workMode, selectedId: store\.selectedId \}\) === 'assembly'; \}/);
  assert.match(APP_SRC, /arWantsAssembly\(\) \? await ar\.enterAssemblyAR\(\) : await ar\.enterAR\(\)/);
  assert.match(APP_SRC, /xrModeBar\.initXrModeBar\(/);
  assert.match(APP_SRC, /\(ar && ar\.isActive\(\)\)/);
  assert.ok(!PROFILES_SRC.includes('btn-vr') && !PROFILES_SRC.includes('btn-ar') && !PROFILES_SRC.includes('btn-ar-assembly'), 'profile bez ukrywania usuniętych przycisków');
});


// ===== S111: montaż w AR (krok po kroku, 1:1) =====

function addSceneGroup(id, el) {
  const g = new THREE.Group();
  g.position.set(el.transform.x || 0, el.transform.y || 0, el.transform.z || 0);
  g.rotation.set(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0);
  const mat = new THREE.MeshStandardMaterial({ color: 0xb08a5a });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(el.width || 100, el.height || 100, el.thickness || 18), mat);
  g.add(mesh);
  g.userData = { origMat: mat, mesh };
  sc.elementGroups.set(id, g);
  return g;
}

function makeDrawerFurnitureState() {
  const st = store.emptyState('S114 Szuflady');
  const m = st.materials[0].id;
  const T = (x, y, z) => ({ x, y, z, rx: 0, ry: 0, rz: 0 });
  st.groups = [{ id: 'g1', name: 'Szafka' }];
  st.elements = [
    { id: 'e1', type: 'panel', name: 'Bok lewy', groupId: 'g1', width: 500, height: 700, thickness: 18, materialId: m, transform: T(-250, 350, 0), edgeBanding: {} },
    { id: 'e2', type: 'panel', name: 'Bok prawy', groupId: 'g1', width: 500, height: 700, thickness: 18, materialId: m, transform: T(250, 350, 0), edgeBanding: {} },
    { id: 'e3', type: 'panel', name: 'Dno', groupId: 'g1', width: 482, height: 500, thickness: 18, materialId: m, transform: { x: 0, y: 9, z: 0, rx: Math.PI / 2, ry: 0, rz: 0 }, edgeBanding: {} },
    { id: 'e4', type: 'panel', name: 'Półka 1', groupId: 'g1', width: 482, height: 460, thickness: 18, materialId: m, transform: { x: 0, y: 350, z: 0, rx: Math.PI / 2, ry: 0, rz: 0 }, edgeBanding: {} },
    { id: 'e5', type: 'panel', name: 'Tył', groupId: 'g1', width: 500, height: 700, thickness: 3, materialId: m, transform: T(0, 350, -250), edgeBanding: {} },
    { id: 'e6', type: 'door', name: 'Drzwi', groupId: 'g1', width: 480, height: 700, thickness: 18, materialId: m, hingeCount: 2, hingeSide: 'left', transform: T(0, 350, 260), edgeBanding: {} },
    { id: 'd1', type: 'drawer', name: 'Szuflada 1', groupId: 'g1', width: 460, height: 150, depth: 500, runner: 'lm-kulkowa', runnerLength: 500, openingWidth: 500, dimsV: 2, materialId: m, transform: T(0, 200, 0) },
    { id: 'd2', type: 'drawer', name: 'Szuflada 2', groupId: 'g1', width: 460, height: 150, depth: 500, runner: 'lm-kulkowa', runnerLength: 500, openingWidth: 500, dimsV: 2, materialId: m, transform: T(0, 80, 0) }
  ];
  return st;
}

function makeFurnitureState() {
  const st = store.emptyState('S111 AR');
  const m = st.materials[0].id;
  const T = (x, y, z) => ({ x, y, z, rx: 0, ry: 0, rz: 0 });
  st.groups = [{ id: 'g1', name: 'Szafka' }, { id: 'g2', name: 'Inny' }];
  st.elements = [
    { id: 'e1', type: 'panel', name: 'Bok lewy', groupId: 'g1', width: 500, height: 700, thickness: 18, materialId: m, transform: T(-250, 350, 0), edgeBanding: {} },
    { id: 'e2', type: 'panel', name: 'Bok prawy', groupId: 'g1', width: 500, height: 700, thickness: 18, materialId: m, transform: T(250, 350, 0), edgeBanding: {} },
    { id: 'e3', type: 'panel', name: 'Dno', groupId: 'g1', width: 482, height: 500, thickness: 18, materialId: m, transform: { x: 0, y: 9, z: 0, rx: Math.PI / 2, ry: 0, rz: 0 }, edgeBanding: {} },
    { id: 'e4', type: 'panel', name: 'Półka 1', groupId: 'g1', width: 482, height: 460, thickness: 18, materialId: m, transform: { x: 0, y: 350, z: 0, rx: Math.PI / 2, ry: 0, rz: 0 }, edgeBanding: {} },
    { id: 'e5', type: 'panel', name: 'Tył', groupId: 'g1', width: 500, height: 700, thickness: 3, materialId: m, transform: T(0, 350, -250), edgeBanding: {} },
    { id: 'e6', type: 'door', name: 'Drzwi', groupId: 'g1', width: 480, height: 700, thickness: 18, materialId: m, hingeCount: 2, hingeSide: 'left', transform: T(0, 350, 260), edgeBanding: {} },
    { id: 'e7', type: 'panel', name: 'Inny mebel', groupId: 'g2', width: 400, height: 400, thickness: 18, materialId: m, transform: T(2000, 200, 0), edgeBanding: {} }
  ];
  return st;
}

test('assembly-steps: wspólne kroki (2D i AR) z częściami, elIds i tytułem AR PL/EN', async () => {
  const stepsMod = await import('../../public/js/assembly-steps.js');
  const i18n = await import('../../public/js/i18n.js');
  const b = await import('../../public/js/bom.js');
  i18n.setLang('pl');
  const st = makeFurnitureState();
  store.setState(st);
  const res = b.computeBOM(new Set(['e1', 'e2', 'e3', 'e4', 'e5', 'e6']));
  const all = stepsMod.buildAssemblySteps(res.rows, { hardware: res.hardware });
  assert.equal(all[0].key, 'prep');
  assert.equal(all[all.length - 1].key, 'finish');
  const arSteps = stepsMod.assemblyStepsForAR(res.rows, { hardware: res.hardware });
  assert.deepEqual(arSteps.map((s) => s.key), ['carcass', 'shelves', 'back', 'fronts', 'handles']);
  assert.deepEqual(arSteps[0].elIds.slice().sort(), ['e1', 'e2', 'e3']);
  assert.deepEqual(arSteps[1].elIds, ['e4']);
  assert.equal(arSteps[0].hl.length, 3);
  assert.equal(arSteps[0].title, i18n.t('asm.step.carcass.title').replace('{g}', 'Szafka'));
  const headPl = stepsMod.arStepHeadline(arSteps[0]);
  assert.match(headPl, /^Połącz: /);
  assert.ok(headPl.includes('Bok lewy') && headPl.includes('Bok prawy') && headPl.includes('Dno'), headPl);
  assert.equal(stepsMod.arStepHeadline({ key: 'shelves', partNames: ['Półka 1'] }), 'Wstaw: Półka 1');
  assert.deepEqual(arSteps[4].elIds, ['e6']);
  assert.equal(stepsMod.arStepHeadline(arSteps[4]), 'Zamontuj: Drzwi');
  i18n.setLang('en');
  assert.match(stepsMod.arStepHeadline(arSteps[0]), /^Join: /);
  assert.equal(stepsMod.arStepHeadline({ key: 'shelves', partNames: ['Shelf 1'] }), 'Insert: Shelf 1');
  i18n.setLang('pl');
});

test('S114: kolejność kroków z szufladami — prowadnice → korpus → szuflady → drzwi → włożenie szuflad → uchwyty', async () => {
  const stepsMod = await import('../../public/js/assembly-steps.js');
  const i18n = await import('../../public/js/i18n.js');
  const b = await import('../../public/js/bom.js');
  i18n.setLang('pl');
  const st = makeDrawerFurnitureState();
  store.setState(st);
  const res = b.computeBOM(new Set(st.elements.map((e) => e.id)));
  const all = stepsMod.buildAssemblySteps(res.rows, { hardware: res.hardware });
  assert.deepEqual(all.map((s) => s.key), ['prep', 'guides', 'carcass', 'shelves', 'back', 'drawers', 'drawer', 'drawer', 'fronts', 'insertDrawers', 'handles', 'finish']);
  const byKey = (k) => all.find((s) => s.key === k);
  const guides = byKey('guides');
  assert.equal(guides.title, 'Prowadnice — Szafka');
  assert.match(guides.text, /Prowadnica kulkowa pełny wysuw \(Leroy Merlin\) 500 mm × 2/);
  assert.deepEqual(guides.elIds.slice().sort(), ['e1', 'e2'], 'prowadnice montowane na bokach korpusu');
  assert.equal(stepsMod.arStepHeadline(guides), 'Zamontuj: Bok lewy + Bok prawy');
  const fronts = byKey('fronts');
  assert.deepEqual(fronts.elIds, ['e6']);
  assert.ok(!/uchwyt/i.test(fronts.text), 'uchwyty w osobnym kroku: ' + fronts.text);
  assert.ok(!/uchwyt/i.test(byKey('drawers').text), 'uchwyty w osobnym kroku (szuflady)');
  const ins = byKey('insertDrawers');
  assert.equal(ins.title, 'Włożenie szuflad — Szafka');
  assert.match(ins.text, /Szuflada 1, Szuflada 2/);
  assert.deepEqual(ins.elIds.slice().sort(), ['d1', 'd2']);
  assert.equal(stepsMod.arStepHeadline(ins), 'Wstaw: Szuflada 1 + Szuflada 2');
  const handles = byKey('handles');
  assert.equal(handles.title, 'Uchwyty — Szafka');
  assert.deepEqual(handles.elIds.slice().sort(), ['d1', 'd2', 'e6']);
  assert.equal(stepsMod.arStepHeadline(handles), 'Zamontuj: Drzwi + Szuflada 1 + Szuflada 2');
  const ar = stepsMod.assemblyStepsForAR(res.rows, { hardware: res.hardware });
  assert.deepEqual(ar.map((s) => s.key), ['guides', 'carcass', 'shelves', 'back', 'drawer', 'drawer', 'fronts', 'insertDrawers', 'handles']);
  i18n.setLang('en');
  assert.match(stepsMod.arStepHeadline(ar.find((s) => s.key === 'guides')), /^Fit: /);
  assert.match(stepsMod.arStepHeadline(ar.find((s) => s.key === 'insertDrawers')), /^Insert: /);
  assert.match(stepsMod.arStepHeadline(ar.find((s) => s.key === 'handles')), /^Fit: /);
  i18n.setLang('pl');
});

test('AR montaż: zaznaczony mebel → sesja, postawienie 1:1, kroki (Dalej/Wstecz), podświetlenie/duchy, Gotowe i wyjście', async () => {
  const i18n = await import('../../public/js/i18n.js');
  const ar = await import('../../public/js/ar.js');
  i18n.setLang('pl');
  sc.resetStub();
  const st = makeFurnitureState();
  store.setState(st);
  store.setSelectedId('e1');
  store.setPickedGroup(true);
  store.setMultiSelect([]);
  ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7'].forEach((id) => addSceneGroup(id, st.elements.find((e) => e.id === id)));
  assert.equal(sc.elementGroups.get('e7').visible, true);
  const state = makeXR(true); XR = state.xr;
  state.viewer.pos = { x: 0.5, y: 1.6, z: 0 };
  state.hit = null;
  alerts.length = 0;
  const ok = await ar.enterAR({ mode: 'assembly' });
  assert.equal(ok, true);
  assert.equal(ar.isActive(), true);
  assert.equal(ar.getMode(), 'assembly');
  assert.equal(state.sessions.length, 1);
  const sess = state.sessions[0];
  const ov = state.opts[0].opts.domOverlay.root;
  assert.equal(state.opts[0].mode, 'immersive-ar');
  // izolacja: mebel widoczny, reszta (inny mebel) ukryta
  for (const id of ['e1', 'e2', 'e3', 'e4', 'e5', 'e6']) assert.equal(sc.elementGroups.get(id).visible, true, id);
  assert.equal(sc.elementGroups.get('e7').visible, false, 'inny mebel ukryty');
  assert.deepEqual(sc.calls.isolate.slice().sort(), ['e1', 'e2', 'e3', 'e4', 'e5', 'e6']);
  // overlay montażu
  const statusEl = findById(ov, 'ar-status');
  const placeBtn = findById(ov, 'ar-place');
  const stepCard = findById(ov, 'ar-step-card');
  const stepNo = findById(ov, 'ar-step-no');
  const stepTitle = findById(ov, 'ar-step-title');
  const prevBtn = findById(ov, 'ar-step-prev');
  const nextBtn = findById(ov, 'ar-step-next');
  const stepExit = findById(ov, 'ar-step-exit');
  const floorBtnAsm = findById(ov, 'ar-floor');
  const wallsBtnAsm = findById(ov, 'ar-walls');
  assert.ok(statusEl && placeBtn && stepCard && stepNo && stepTitle && prevBtn && nextBtn && stepExit && floorBtnAsm && wallsBtnAsm);
  assert.equal(floorBtnAsm.style.display, 'none', 'S113: w montażu AR przełącznik podłogi ukryty');
  assert.equal(wallsBtnAsm.style.display, 'none', 'S113: w montażu AR przełącznik ścian ukryty');
  assert.equal(stepCard.style.display, 'none');
  assert.equal(placeBtn.textContent, i18n.t('ar.place'));
  assert.equal(prevBtn.textContent, i18n.t('ar.assembly.prev'));
  assert.equal(nextBtn.textContent, i18n.t('ar.assembly.next'));
  assert.equal(stepExit.textContent, i18n.t('ar.exit'));
  // stan kroków: 5 kroków (korpus, półka, tył, drzwi, uchwyty), start na 1
  let as = ar.getAssemblyState();
  assert.equal(as.total, 5);
  assert.equal(as.stepIndex, 0);
  assert.deepEqual(as.current.slice().sort(), ['e1', 'e2', 'e3']);
  assert.deepEqual(as.future.slice().sort(), ['e4', 'e5', 'e6']);
  const ghostMat = sc.elementGroups.get('e4').userData.mesh.material;
  assert.notEqual(ghostMat, sc.elementGroups.get('e4').userData.origMat, 'materiał sklonowany per część');
  assert.equal(ghostMat.transparent, true);
  assert.ok(Math.abs(ghostMat.opacity - 0.18) < 1e-6, 'duch opacity: ' + ghostMat.opacity);
  const hlMat = sc.elementGroups.get('e1').userData.mesh.material;
  assert.equal(hlMat.emissive.getHex(), 0xf2a93b, 'bursztyn bieżącego kroku');
  assert.ok(hlMat.emissiveIntensity > 0);
  assert.equal(sc.elementGroups.get('e5').userData.mesh.material.opacity, 0.18);
  // klatka bez trafienia: reticle ukryty, status szukania (montaż)
  const ret = sc.scene.getObjectByName('ar-reticle');
  tick(state, 2000);
  assert.equal(ret.visible, false);
  assert.equal(ar.isPlaced(), false);
  assert.equal(statusEl.textContent, i18n.t('ar.assembly.status.search'));
  // trafienie na podłodze: reticle w podstawie mebla (focus), mebel jeszcze ukryty
  const focus = as.focus;
  assert.ok(Math.abs(focus.x) < 1e-6 && Math.abs(focus.y) < 1e-6, 'focus mebla: ' + JSON.stringify(focus));
  state.hit = { x: 0.5, y: 0, z: -2.5 };
  tick(state, 2016);
  assert.equal(ret.visible, true);
  assert.ok(Math.abs(ret.position.x - focus.x) < 1e-6 && Math.abs(ret.position.y - (focus.y + 4)) < 1e-6 && Math.abs(ret.position.z - focus.z) < 1e-6, 'reticle w podstawie mebla: ' + JSON.stringify(ret.position.toArray()));
  assert.equal(sc.renderer.lastRender.camLayers, 1 << 1, 'przed postawieniem widoczny tylko reticle');
  assert.equal(statusEl.textContent, i18n.t('ar.assembly.status.aim'));
  // select = postawienie mebla 1:1 (anchor + focus)
  sess.dispatchEvent(new Event('select'));
  assert.equal(ar.isPlaced(), true);
  const a = ar.getAnchor();
  const rig = sc.scene.getObjectByName('ar-rig');
  const exp = ar.computePlacement({ x: 0.5, y: 0, z: -2.5 }, state.viewer.pos, { x: 0, z: 1 });
  assert.ok(Math.abs(rig.position.x - (exp.rig.x + focus.x)) < 1e-6 && Math.abs(rig.position.z - (exp.rig.z + focus.z)) < 1e-6, 'rig = anchor + podstawa mebla: ' + JSON.stringify(rig.position.toArray()));
  assert.equal(rig.rotation.y, a.yaw);
  tick(state, 2032);
  assert.equal(stepCard.style.display, 'flex', 'po postawieniu karta kroku widoczna');
  assert.equal(stepNo.textContent, 'Krok 1/5');
  assert.match(stepTitle.textContent, /^Połącz: /);
  assert.ok(stepTitle.textContent.includes('Bok lewy'));
  assert.equal(ret.visible, false, 'po postawieniu pierścień ukryty w montażu');
  assert.equal(statusEl.textContent, i18n.t('ar.assembly.status.placed'));
  // pulsowanie: emissiveIntensity zmienia się między klatkami
  const i1 = hlMat.emissiveIntensity;
  tick(state, 2032 + 260);
  assert.notEqual(hlMat.emissiveIntensity, i1, 'pulsowanie podświetlenia');
  // Dalej (przycisk): krok 2 — półka bursztynowa, korpus normalny (zmontowany), tył/drzwi duchy
  nextBtn.onclick({ preventDefault() {} });
  assert.equal(ar.getAssemblyState().stepIndex, 1);
  assert.equal(stepNo.textContent, 'Krok 2/5');
  assert.equal(stepTitle.textContent, 'Wstaw: Półka 1');
  const shelfMat = sc.elementGroups.get('e4').userData.mesh.material;
  assert.equal(shelfMat.emissive.getHex(), 0xf2a93b);
  assert.equal(shelfMat.opacity, 1);
  assert.equal(shelfMat.transparent, false);
  const sideMat = sc.elementGroups.get('e1').userData.mesh.material;
  assert.equal(sideMat.emissive.getHex(), 0x000000, 'zrobione części bez bursztynu');
  assert.equal(sideMat.emissiveIntensity, 1, 'emisja wraca do stanu bazowego');
  assert.equal(sideMat.opacity, 1);
  assert.equal(sideMat.transparent, false);
  assert.equal(sc.elementGroups.get('e5').userData.mesh.material.opacity, 0.18, 'przyszłe części nadal duchy');
  // Wstecz (przycisk): powrót do kroku 1 — korpus znów bursztynowy, półka znów duchem
  prevBtn.onclick({ preventDefault() {} });
  assert.equal(ar.getAssemblyState().stepIndex, 0);
  assert.equal(stepNo.textContent, 'Krok 1/5');
  assert.equal(sideMat.emissive.getHex(), 0xf2a93b);
  assert.equal(shelfMat.opacity, 0.18);
  assert.equal(shelfMat.emissive.getHex(), 0x000000);
  assert.equal(ar.prevStep(), false, 'Wstecz na pierwszym kroku nic nie robi');
  // stuknięcie ekranu (select) po postawieniu = Dalej (po chwili od dotknięcia przycisku — guard 450 ms)
  sess.dispatchEvent(new Event('select'));
  assert.equal(ar.getAssemblyState().stepIndex, 0, 'select zaraz po kliknięciu przycisku ignorowany');
  tick(state, 2800);
  sess.dispatchEvent(new Event('select'));
  assert.equal(ar.getAssemblyState().stepIndex, 1);
  assert.equal(ar.isActive(), true, 'zmiana kroku nie kończy sesji XR');
  // do końca: krok 4 (drzwi), krok 5 (uchwyty), potem Gotowe
  assert.equal(ar.nextStep(), true);
  assert.equal(ar.nextStep(), true);
  assert.equal(stepNo.textContent, 'Krok 4/5');
  assert.equal(stepTitle.textContent, 'Zawieś: Drzwi');
  assert.equal(sc.elementGroups.get('e6').userData.mesh.material.emissive.getHex(), 0xf2a93b);
  assert.equal(ar.nextStep(), true);
  assert.equal(stepNo.textContent, 'Krok 5/5');
  assert.equal(stepTitle.textContent, 'Zamontuj: Drzwi');
  assert.equal(sc.elementGroups.get('e6').userData.mesh.material.emissive.getHex(), 0xf2a93b);
  assert.equal(ar.nextStep(), true);
  as = ar.getAssemblyState();
  assert.equal(as.done, true);
  assert.equal(as.stepIndex, 5);
  assert.equal(stepNo.textContent, 'Gotowe ✅');
  assert.ok(stepTitle.textContent.includes('Montaż zakończony'));
  assert.equal(nextBtn.style.display, 'none', 'na końcu Dalej ukryte');
  assert.equal(ar.nextStep(), false, 'po Gotowe Dalej nic nie robi');
  for (const id of ['e1', 'e2', 'e3', 'e4', 'e5', 'e6']) {
    const mm = sc.elementGroups.get(id).userData.mesh.material;
    assert.equal(mm.opacity, 1, 'Gotowe: ' + id + ' widoczny normalnie');
    assert.equal(mm.transparent, false);
    assert.equal(mm.emissive.getHex(), 0x000000);
  }
  // Wstecz z Gotowe wraca do ostatniego kroku
  assert.equal(ar.prevStep(), true);
  assert.equal(ar.getAssemblyState().stepIndex, 4);
  assert.equal(nextBtn.style.display, 'flex');
  assert.equal(ar.nextStep(), true);
  // Wyjście przyciskiem w karcie: przywraca scenę, materiały i widoczność
  stepExit.onclick({ preventDefault() {} });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(ar.isActive(), false);
  assert.equal(ar.getMode(), 'room');
  assert.equal(ar.getAssemblyState(), null);
  assert.equal(sess.ended, true);
  assert.equal(ov.style.display, 'none');
  assert.equal(sc.renderer._loop, null);
  assert.equal(sc.scene.getObjectByName('ar-rig'), undefined);
  assert.equal(sc.scene.background.getHex(), 0x17181c);
  assert.equal(sc.calls.isolateActive, false);
  assert.ok(sc.calls.clearIsolation >= 1);
  assert.equal(sc.elementGroups.get('e7').visible, true, 'inny mebel znowu widoczny');
  for (const id of ['e1', 'e2', 'e3', 'e4', 'e5', 'e6']) {
    const g = sc.elementGroups.get(id);
    assert.equal(g.userData.mesh.material, g.userData.origMat, 'przywrócony oryginalny materiał: ' + id);
  }
});

test('AR montaż: bez zaznaczenia (lub bez części) nie wchodzi w sesję; pokój AR działa dalej', async () => {
  const i18n = await import('../../public/js/i18n.js');
  const ar = await import('../../public/js/ar.js');
  i18n.setLang('pl');
  sc.resetStub();
  store.setState(makeFurnitureState());
  store.setSelectedId(null);
  store.setMultiSelect([]);
  const state = makeXR(true); XR = state.xr;
  alerts.length = 0;
  assert.equal(await ar.enterAR({ mode: 'assembly' }), false);
  assert.equal(alerts[0], i18n.t('ar.assembly.noSelection'));
  assert.equal(state.sessions.length, 0, 'brak sesji XR');
  assert.equal(ar.isActive(), false);
  assert.equal(ar.getAssemblyState(), null);
  assert.equal(sc.scene.background.getHex(), 0x17181c);
  assert.equal(sc.scene.getObjectByName('ar-rig'), undefined);
  // zaznaczony łącznik (bez części w BOM) → komunikat, brak sesji
  const st2 = store.emptyState('Łącznik');
  st2.elements = [{ id: 'c1', type: 'confirmat', name: 'Konfirmat', transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } }];
  store.setState(st2);
  store.setSelectedId('c1');
  sc.resetStub();
  alerts.length = 0;
  assert.equal(await ar.enterAR({ mode: 'assembly' }), false);
  assert.equal(alerts[0], i18n.t('ar.assembly.noParts'));
  assert.equal(state.sessions.length, 0);
  // tryb pokoju nadal działa bez zaznaczenia (nie psujemy „Zobacz w AR”)
  store.setState(makeFurnitureState());
  store.setSelectedId(null);
  sc.resetStub();
  state.hit = { x: 0, y: 0, z: -1.5 }; state.viewer.pos = { x: 0, y: 1.6, z: 0.2 };
  assert.equal(await ar.enterAR(), true);
  assert.equal(ar.getMode(), 'room');
  assert.equal(state.sessions.length, 1);
  tick(state, 3000);
  tick(state, 3016);
  state.sessions[0].dispatchEvent(new Event('select'));
  tick(state, 3032);
  assert.ok(sc.calls.updateRoomVisibility >= 1, 'pokój AR bez zmian');
  await ar.exitAR();
  assert.equal(ar.isActive(), false);
});

test('AR montaż: wejście z paska trybów (Pokój + zaznaczony mebel), i18n PL/EN w assembly-steps.js, brak przycisku w Pomocy', async () => {
  const STEPS_SRC = readFileSync(new URL('../../public/js/assembly-steps.js', import.meta.url), 'utf8');
  const i18n = await import('../../public/js/i18n.js');
  const ar = await import('../../public/js/ar.js');
  const xrModeBar = await import('../../public/js/xr-mode-bar.js');
  assert.ok(!INDEX_SRC.includes('id="btn-ar-assembly"'), 'S272: brak #btn-ar-assembly w index.html');
  assert.ok(!APP_SRC.includes("'btn-ar-assembly'") && !APP_SRC.includes("'btn-ar'"), 'S272: brak przycisków AR w app.js');
  assert.ok(!PROFILES_SRC.includes('btn-ar-assembly'), 'profile bez ukrywania przycisku montażu');
  const used = [...new Set([...AR_SRC.matchAll(/'ar\.[a-zA-Z0-9.]+'/g), ...STEPS_SRC.matchAll(/'ar\.[a-zA-Z0-9.]+'/g)].map((m) => m[0]))];
  assert.ok(used.length >= 15, 'klucze ar.* (AR + montaż): ' + used.length);
  for (const k of used) {
    const n = I18N_SRC.split(k + ':').length - 1;
    assert.equal(n, 2, 'i18n: klucz ' + k + ' w PL i EN (jest ' + n + ')');
  }
  // S272: „Montuj w AR” = tryb Pokój + zaznaczony mebel → montaż (arEntryMode / arLabelKeys)
  assert.equal(xrModeBar.arEntryMode({ workMode: 'furniture', selectedId: 'e1' }), 'assembly');
  assert.equal(xrModeBar.arEntryMode({ workMode: 'furniture', selectedId: null }), 'room');
  assert.equal(xrModeBar.arEntryMode({ workMode: 'construction', selectedId: 'e1' }), 'room');
  assert.deepEqual(xrModeBar.arLabelKeys(true), { label: 'ar.menuAssembly', title: 'ar.assembly.enterTitle' });
  assert.deepEqual(xrModeBar.arLabelKeys(false), { label: 'ar.enter', title: 'ar.enterTitle' });
  assert.match(AR_SRC, /export async function enterAssemblyAR\(\)/);
  // bez wsparcia immersive-ar segment AR zostaje niedostępny (bez xr-supported), a wejście w montaż zwraca false
  XR = makeXR(false).xr;
  const segAr = makeXrSegment('ar');
  const support = await xrModeBar.detectXrSupport(globalThis.navigator);
  assert.equal(support.ar, false);
  xrModeBar.applyXrSupport(makeXrDoc([segAr]), support);
  assert.equal(segAr.classList.contains('xr-supported'), false);
  assert.equal(segAr.getAttribute('aria-hidden'), 'true');
  alerts.length = 0;
  assert.equal(await ar.enterAssemblyAR(), false);
  assert.equal(alerts[alerts.length - 1], i18n.t('ar.unsupported'));
});

// ===== S112: AR na telefonie ma JEDEN widok XR (mono) — view-space w mm (koniec przepalonej bieli) =====

test('AR: telefon = 1 widok XR (mono) — kamera XR w mm (fix działa), panel diagnostyczny i przywracanie wyglądu', async () => {
  const i18n = await import('../../public/js/i18n.js');
  const ar = await import('../../public/js/ar.js');
  i18n.setLang('pl');
  sc.resetStub();
  sc.scene.environment = new THREE.Texture();
  sc.scene.overrideMaterial = null;
  sc.renderer.toneMapping = THREE.AgXToneMapping;
  sc.renderer.toneMappingExposure = 1.24;
  sc.renderer.outputColorSpace = THREE.SRGBColorSpace;
  const state = makeXR(true); XR = state.xr;
  sc.xr.views = 1; // prawdziwe immersive-ar na telefonie: jeden widok (mono)
  const win = new THREE.SpotLight(0xffffff, 2400000, 0, 1.12, 0.9, 2);
  win.userData.isDaylight = true;
  win.position.set(0, 1000, 400);
  sc.scene.add(win);
  const sunI = sc.sunLight.intensity;
  state.viewer.pos = { x: 0, y: 1.6, z: 0.2 };
  state.hit = { x: 0, y: 0, z: -2 };
  const ok = await ar.enterAR();
  assert.equal(ok, true);
  const ov = state.opts[0].opts.domOverlay.root;

  tick(state, 1000);
  const lr = sc.renderer.lastRender;
  assert.ok(Math.abs(lr.eyeScale - 1) < 1e-6, 'kamera XR w mm bez skali riga 1000 (fix dla 1 widoku): ' + lr.eyeScale);
  assert.ok(Math.abs(lr.viewScale - 1) < 1e-5, 'macierz widoku w mm (skala 1, nie 1/1000 — światła w mm poprawne): ' + lr.viewScale);
  assert.ok(lr.camXRFar > 100000, 'daleka płaszczyzna ~200 m w mm, nie 232 mm: ' + lr.camXRFar);

  // panel diagnostyczny: przycisk + info + przełączniki wyglądu
  const toggle = findById(ov, 'ar-diag-toggle');
  const panel = findById(ov, 'ar-diag');
  const info = findById(ov, 'ar-diag-info');
  const db = (m) => findById(ov, 'ar-diag-' + m);
  assert.ok(toggle && panel && info && db('full') && db('noenv') && db('nosun') && db('nowin') && db('notone') && db('unlit'));
  assert.equal(panel.style.display, 'none');
  assert.equal(toggle.textContent, i18n.t('ar.diag.toggle'));
  toggle.onclick({ preventDefault() {} });
  assert.equal(panel.style.display, 'flex');
  let txt = info.textContent;
  assert.match(txt, /tone: AgX/);
  assert.match(txt, /exp: 1\.24/);
  assert.match(txt, /out: srgb/);
  assert.match(txt, /env: TAK/);
  assert.match(txt, /rig: 1000/);
  assert.match(txt, /xr: 1 widok, kamera x1\.00 OK/);
  assert.match(txt, /okna: 1 max 2400000/);

  db('noenv').onclick({ preventDefault() {} });
  assert.equal(sc.scene.environment, null, 'bez env');
  assert.match(info.textContent, /env: brak/);
  db('nosun').onclick({ preventDefault() {} });
  assert.equal(sc.sunLight.intensity, 0, 'bez słońca');
  assert.equal(win.intensity, 2400000, 'okna nadal świecą');
  db('nowin').onclick({ preventDefault() {} });
  assert.equal(sc.sunLight.intensity, sunI, 'słońce wraca');
  assert.equal(win.intensity, 0, 'bez okien');
  assert.match(info.textContent, /max 0/);
  db('notone').onclick({ preventDefault() {} });
  assert.equal(sc.renderer.toneMapping, THREE.NoToneMapping, 'NoToneMapping');
  assert.equal(sc.renderer.toneMappingExposure, 1.24);
  assert.match(info.textContent, /tone: None/);
  db('unlit').onclick({ preventDefault() {} });
  assert.ok(sc.scene.overrideMaterial && sc.scene.overrideMaterial.isMeshNormalMaterial, 'unlit: overrideMaterial');
  assert.equal(sc.renderer.toneMapping, THREE.NoToneMapping);
  db('full').onclick({ preventDefault() {} });
  assert.equal(sc.scene.overrideMaterial, null);
  assert.ok(sc.scene.environment, 'pełny: env wraca');
  assert.equal(sc.renderer.toneMapping, THREE.AgXToneMapping);
  assert.equal(win.intensity, 2400000);
  assert.equal(sc.sunLight.intensity, sunI);

  // wyjście z AR w trybie diagnostycznym przywraca wygląd
  db('noenv').onclick({ preventDefault() {} });
  assert.equal(sc.scene.environment, null);
  await ar.exitAR();
  assert.equal(ar.isActive(), false);
  assert.equal(sc.scene.overrideMaterial, null);
  assert.ok(sc.scene.environment, 'po wyjściu z AR środowisko wraca');
  assert.equal(sc.renderer.toneMapping, THREE.AgXToneMapping);
  assert.equal(win.intensity, 2400000);
  assert.equal(panel.style.display, 'none');
  sc.scene.remove(win);
  sc.scene.environment = null;
});

test('AR: updateXrCameraUnion dla 1 widoku (mono) — view-space w mm i projekcja przeskalowana', async () => {
  const { updateXrCameraUnion } = await import('../../public/js/xr-camera.js');
  const rig = new THREE.Group();
  rig.scale.setScalar(1000);
  rig.position.set(287, 0, 693);
  rig.updateMatrixWorld(true);
  const arCam = new THREE.PerspectiveCamera(70, 1, 0.05, 200);
  arCam.position.set(0.1, 1.6, -0.2);
  rig.add(arCam);
  const eyeProj = new THREE.PerspectiveCamera(60, 1, 0.05, 200);
  const eye = new THREE.PerspectiveCamera();
  eye.matrix.makeTranslation(0.1, 1.6, -0.2);
  const camXR = new THREE.PerspectiveCamera();
  camXR.cameras = [eye];
  const xr = {
    isPresenting: true,
    getCamera: () => camXR,
    // odwzorowanie three r160 WebXRManager.updateCamera dla jednego widoku: matrixWorld = rig.matrixWorld * view (metry)
    updateCamera() {
      eye.matrixWorld.multiplyMatrices(rig.matrixWorld, eye.matrix);
      eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
      eye.projectionMatrix.copy(eyeProj.projectionMatrix);
      eye.projectionMatrixInverse.copy(eyeProj.projectionMatrixInverse);
      camXR.matrixWorld.copy(eye.matrixWorld);
      camXR.matrixWorldInverse.copy(eye.matrixWorldInverse);
      camXR.projectionMatrix.copy(eye.projectionMatrix);
      camXR.projectionMatrixInverse.copy(camXR.projectionMatrix).invert();
    }
  };
  const worldPt = new THREE.Vector3(387, 1600, 493 - 1000); // 1 m przed telefonem (mm)
  xr.updateCamera();
  const before = worldPt.clone().applyMatrix4(eye.matrixWorldInverse);
  assert.ok(Math.abs(before.z + 1) < 1e-4, 'przed fixem: view-space w metrach (1 m = -1): ' + before.z);
  const diag = updateXrCameraUnion({ xr }, arCam);
  assert.equal(diag.views, 1);
  assert.equal(diag.applied, true);
  assert.ok(Math.abs(diag.eyeScale - 1) < 1e-6, 'kamera XR bez skali 1000: ' + diag.eyeScale);
  const after = worldPt.clone().applyMatrix4(eye.matrixWorldInverse);
  assert.ok(Math.abs(after.z + 1000) < 1e-3, 'po fixie 1 m przed telefonem = -1000 mm w view-space: ' + after.z);
  const p = camXR.projectionMatrix.elements;
  const far = p[14] / (p[10] - p[11]);
  const near = p[14] / (p[10] + p[11]);
  assert.ok(far > 190000 && far < 210000, 'far ~200 m w mm: ' + far);
  assert.ok(near > 40 && near < 60, 'near ~50 mm: ' + near);
  const ndc = after.clone().applyMatrix4(camXR.projectionMatrix);
  assert.ok(Math.abs(ndc.x) < 0.05 && Math.abs(ndc.y) < 0.05 && ndc.z > -1 && ndc.z < 1, 'punkt 1 m przed telefonem w środku klatki: ' + ndc.toArray());
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camXR.projectionMatrix, camXR.matrixWorldInverse));
  assert.equal(frustum.containsPoint(new THREE.Vector3(387, 1600, 493 - 2000)), true, 'pokój 2 m przed telefonem w frustum');
  assert.equal(frustum.containsPoint(new THREE.Vector3(387, 1600, 493 + 4000)), false, 'punkt za graczem poza frustum');
  assert.equal(camXR.cameras.length, 1);
});

// ===== S113: interakcje w AR (tap = promień ze środka ekranu) + celownik + przełącznik podłogi =====

test('AR: stuknięcie po postawieniu otwiera drzwi, włącza lampę i zasłonę (wspólne funkcje z VR); celownik, podłoga i ściany ON/OFF', async () => {
  const i18n = await import('../../public/js/i18n.js');
  const ar = await import('../../public/js/ar.js');
  i18n.setLang('pl');
  sc.resetStub();
  sc.xr.views = 1; // AR na telefonie = 1 widok XR (mono)
  const st = store.emptyState('S113 AR interakcje');
  const m = st.materials[0].id;
  const T = (x, y, z) => ({ x, y, z, rx: 0, ry: 0, rz: 0 });
  st.groups = [{ id: 'g1', name: 'Szafka' }];
  st.elements = [
    { id: 'd1', type: 'door', name: 'Drzwi', groupId: 'g1', width: 480, height: 700, thickness: 18, materialId: m, open: 0, transform: T(0, 1600, 1500), edgeBanding: {} },
    { id: 'l1', type: 'lamp', name: 'Lampa', width: 300, height: 300, thickness: 300, materialId: m, lightOn: true, transform: T(0, 1600, 1000), edgeBanding: {} },
    { id: 'c1', type: 'curtain', name: 'Zasłona', width: 1000, height: 2000, thickness: 40, materialId: m, curtainOpen: false, transform: T(0, 1600, 500), edgeBanding: {} },
    { id: 'p1', type: 'panel', name: 'Płyta', width: 600, height: 600, thickness: 18, materialId: m, transform: T(0, 1600, 2000), edgeBanding: {} }
  ];
  store.setState(st);
  store.setSelectedId(null);
  store.setMultiSelect([]);
  ['d1', 'l1', 'c1', 'p1'].forEach((id) => addSceneGroup(id, st.elements.find((e) => e.id === id)));
  const state = makeXR(true); XR = state.xr;
  state.viewer.pos = { x: 0, y: 1.6, z: 0 };
  state.hit = { x: 0, y: 0, z: -2.5 };
  assert.equal(await ar.enterAR(), true);
  const sess = state.sessions[0];
  const ov = state.opts[0].opts.domOverlay.root;
  const floorBtn = findById(ov, 'ar-floor');
  const wallsBtn = findById(ov, 'ar-walls');
  const aimEl = findById(ov, 'ar-aim');
  assert.ok(floorBtn && wallsBtn && aimEl);
  assert.equal(aimEl.style.display, 'none', 'celownik ukryty przed postawieniem');
  assert.equal(floorBtn.textContent, i18n.t('ar.floor') + ': ' + i18n.t('ar.floorOn'));
  assert.ok(floorBtn.textContent.includes('Podłoga'));
  assert.notEqual(floorBtn.style.display, 'none', 'przełącznik podłogi widoczny w trybie pokoju');
  assert.equal(sc.floorMeshRef.visible, true, 'domyślnie podłoga widoczna');
  // S113: przełącznik ścian obok podłogi (ściany + sufit domyślnie widoczne)
  assert.equal(wallsBtn.textContent, i18n.t('ar.walls') + ': ' + i18n.t('ar.wallsOn'));
  assert.ok(wallsBtn.textContent.includes('Ściany'));
  assert.notEqual(wallsBtn.style.display, 'none', 'przełącznik ścian widoczny w trybie pokoju');
  assert.equal(sc.wallMeshRef.visible, true, 'domyślnie ściany widoczne');
  assert.equal(sc.ceilingMeshRef.visible, true, 'domyślnie sufit widoczny');

  // przed postawieniem: select nadal stawia pokój (bez interakcji)
  tick(state, 1000);
  sess.dispatchEvent(new Event('select'));
  assert.equal(ar.isPlaced(), true);
  assert.equal(sc.calls.applied.length, 0, 'postawienie nie jest interakcją');
  // celownik: płyta (nieinteraktywna) jest pierwsza na promieniu ze środka ekranu — nie podświetla się
  tick(state, 1120);
  assert.equal(aimEl.style.display, 'block', 'celownik widoczny po postawieniu');
  assert.notEqual(aimEl.style.borderColor, '#44ff88', 'nieinteraktywna płyta nie podświetla celownika');
  sess.dispatchEvent(new Event('select'));
  assert.equal(store.getEl('d1').open, 0, 'płyta zasłania drzwi — tap nic nie otwiera');

  // chowamy płytę: promień trafia w drzwi → celownik zielony; raycast z kamery XR (mm) wzdłuż -Z
  sc.elementGroups.get('p1').visible = false;
  tick(state, 1240);
  assert.equal(aimEl.style.borderColor, '#44ff88', 'drzwi w celowniku → zielony celownik');
  assert.equal(aimEl.classList.contains('ar-aim-hit'), true);
  const pick = sc.calls.picks[sc.calls.picks.length - 1];
  assert.ok(pick);
  assert.ok(Math.abs(pick.origin[0]) < 1e-6 && Math.abs(pick.origin[1] - 1600) < 1e-6 && Math.abs(pick.origin[2] - 2500) < 1e-6, 'origin z kamery XR: ' + pick.origin);
  assert.ok(Math.abs(pick.dir[0]) < 1e-6 && Math.abs(pick.dir[1]) < 1e-6 && Math.abs(pick.dir[2] + 1) < 1e-6, 'kierunek -Z kamery: ' + pick.dir);
  assert.equal(pick.far, 8000);
  sess.dispatchEvent(new Event('select'));
  assert.equal(store.getEl('d1').open, 1, 'tap w drzwi otwiera');
  tick(state, 1400);
  sess.dispatchEvent(new Event('select'));
  assert.equal(store.getEl('d1').open, 0, 'drugi tap zamyka');

  // lampa: chowamy drzwi → promień trafia w lampę, tap gasi/zapala światło
  sc.elementGroups.get('d1').visible = false;
  tick(state, 1560);
  assert.equal(aimEl.style.borderColor, '#44ff88');
  sess.dispatchEvent(new Event('select'));
  assert.equal(store.getEl('l1').lightOn, false, 'tap w lampę gasi światło');
  tick(state, 1720);
  sess.dispatchEvent(new Event('select'));
  assert.equal(store.getEl('l1').lightOn, true, 'drugi tap zapala światło');

  // zasłona: chowamy lampę → tap rozsuwa zasłonę
  sc.elementGroups.get('l1').visible = false;
  tick(state, 1880);
  assert.equal(aimEl.style.borderColor, '#44ff88');
  sess.dispatchEvent(new Event('select'));
  assert.equal(store.getEl('c1').curtainOpen, true, 'tap w zasłonę rozsuwa');

  // pusto: chowamy zasłonę — celownik bez zieleni, tap nic nie robi i nie przenosi pokoju
  sc.elementGroups.get('c1').visible = false;
  tick(state, 2040);
  assert.notEqual(aimEl.style.borderColor, '#44ff88', 'pustka → celownik neutralny');
  assert.equal(aimEl.classList.contains('ar-aim-hit'), false);
  const anchorBefore = ar.getAnchor();
  const appliedBefore = sc.calls.applied.length;
  state.hit = { x: 0.7, y: 0, z: -1.5 };
  tick(state, 2160);
  sess.dispatchEvent(new Event('select'));
  assert.deepEqual(ar.getAnchor(), anchorBefore, 'tap w pustkę nie przenosi pokoju');
  assert.equal(ar.isPlaced(), true);
  assert.equal(sc.calls.applied.length, appliedBefore, 'brak akcji w pustkę');

  // przełącznik podłogi: ON → OFF (mesh podłogi schowany, pokój stoi), OFF → ON
  floorBtn.onclick({ preventDefault() {} });
  assert.equal(sc.floorMeshRef.visible, false, 'podłoga schowana');
  assert.equal(ar.isFloorVisible(), false);
  assert.equal(floorBtn.textContent, i18n.t('ar.floor') + ': ' + i18n.t('ar.floorOff'));
  assert.equal(floorBtn.style.background, 'rgba(20,24,33,0.8)');
  assert.equal(floorBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(ar.isPlaced(), true, 'pokój nadal stoi po schowaniu podłogi');
  tick(state, 2800); // po guardzie 450 ms od dotknięcia przycisku
  floorBtn.onclick({ preventDefault() {} });
  assert.equal(sc.floorMeshRef.visible, true);
  assert.equal(floorBtn.textContent, i18n.t('ar.floor') + ': ' + i18n.t('ar.floorOn'));
  assert.equal(floorBtn.getAttribute('aria-pressed'), 'true');
  floorBtn.onclick({ preventDefault() {} });
  assert.equal(sc.floorMeshRef.visible, false);

  // przełącznik ścian: ON → OFF (ściany + sufit schowane, podłoga nadal wg swojego stanu, pokój stoi)
  assert.equal(sc.wallMeshRef.visible, true);
  wallsBtn.onclick({ preventDefault() {} });
  assert.equal(sc.wallMeshRef.visible, false, 'ściany schowane');
  assert.equal(sc.ceilingMeshRef.visible, false, 'sufit schowany razem ze ścianami');
  assert.equal(sc.floorMeshRef.visible, false, 'podłoga niezależna od ścian');
  assert.equal(ar.isWallsVisible(), false);
  assert.equal(wallsBtn.textContent, i18n.t('ar.walls') + ': ' + i18n.t('ar.wallsOff'));
  assert.equal(wallsBtn.style.background, 'rgba(20,24,33,0.8)');
  assert.equal(wallsBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(ar.isPlaced(), true, 'pokój nadal stoi po schowaniu ścian');
  // OFF → ON: ściany i sufit wracają, podłoga bez zmian
  wallsBtn.onclick({ preventDefault() {} });
  assert.equal(sc.wallMeshRef.visible, true);
  assert.equal(sc.ceilingMeshRef.visible, true);
  assert.equal(sc.floorMeshRef.visible, false);
  assert.equal(wallsBtn.textContent, i18n.t('ar.walls') + ': ' + i18n.t('ar.wallsOn'));
  assert.equal(wallsBtn.getAttribute('aria-pressed'), 'true');
  // zostaw ściany schowane przed wyjściem — wyjście ma je przywrócić
  wallsBtn.onclick({ preventDefault() {} });
  assert.equal(sc.wallMeshRef.visible, false);

  // wyjście z AR przywraca podłogę i ściany
  await ar.exitAR();
  assert.equal(ar.isActive(), false);
  assert.equal(sc.floorMeshRef.visible, true, 'po wyjściu z AR podłoga wraca');
  assert.equal(ar.isFloorVisible(), true);
  assert.equal(sc.calls.floorVisible[sc.calls.floorVisible.length - 1], true);
  assert.equal(sc.wallMeshRef.visible, true, 'po wyjściu z AR ściany wracają');
  assert.equal(sc.ceilingMeshRef.visible, true, 'po wyjściu z AR sufit wraca');
  assert.equal(ar.isWallsVisible(), true);
  assert.equal(sc.calls.wallsVisible[sc.calls.wallsVisible.length - 1], true);

  // EN: etykieta podłogi po angielsku, domyślnie ON po ponownym wejściu
  i18n.setLang('en');
  assert.equal(await ar.enterAR(), true);
  const ovEn = state.opts[state.opts.length - 1].opts.domOverlay.root;
  const floorBtnEn = findById(ovEn, 'ar-floor');
  const wallsBtnEn = findById(ovEn, 'ar-walls');
  assert.equal(floorBtnEn.textContent, 'Floor: ON');
  assert.equal(wallsBtnEn.textContent, 'Walls: ON');
  assert.equal(sc.floorMeshRef.visible, true);
  assert.equal(sc.wallMeshRef.visible, true);
  await ar.exitAR();
  i18n.setLang('pl');
});
