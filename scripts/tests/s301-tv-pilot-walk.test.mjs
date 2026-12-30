// S301: TV pilot (Samsung Tizen) — strzalki po zlapaniu modelu (wskaznik myszy), Play/Stop/Pause = tryb chodzenia,
// przycisk "Chodz/Stop" w doku TV, wejscie/wyjscie z chodu na TV (D-pad, OK drzwi, Powrot = orbita).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as tv from '../../public/js/tv-mode.js';
import * as W from '../../public/js/walk-mode.js';
import { checkI18nParity, tIn } from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const CSS = read('public/style.css');
const APP = readAppSrc();
const TVJS = read('public/js/tv-mode.js');
const SCENE = read('public/js/scene.js');
const WALKJS = read('public/js/walk-mode.js');

test('S301: strzalki pilota Tizen — keyCode 37..40 i key="Unidentified" (po zlapaniu modelu tez)', () => {
  for (const [code, action] of [[37, 'left'], [38, 'up'], [39, 'right'], [40, 'down']]) {
    assert.equal(tv.keyAction({ key: 'Unidentified', keyCode: code }), action, 'keyCode ' + code);
    assert.equal(tv.keyAction({ key: 'Unidentified', code: 'Unidentified', keyCode: code, which: code }), action, 'which ' + code);
    assert.equal(tv.keyAction({ key: 'Unidentified', code: 'Arrow' + (code === 37 ? 'Left' : code === 38 ? 'Up' : code === 39 ? 'Right' : 'Down') }), action, 'e.code ' + code);
  }
  assert.equal(tv.keyAction({ key: 'Unidentified', keyCode: 10009 }), 'back', 'Tizen Back');
  assert.equal(tv.keyAction({ key: 'Unidentified', keyCode: 294 }), 'enter', 'Tizen OK');
  assert.equal(tv.keyAction({ key: 'Unidentified', keyCode: 415 }), null, 'Play nie jest nawigacja D-pad');
});

test('S301: klawisze multimedialne pilota — Play 415, Pause 19, Stop 413, PlayPause 10252 + nazwy key', () => {
  assert.equal(tv.mediaKeyAction({ keyCode: 415 }), 'play');
  assert.equal(tv.mediaKeyAction({ keyCode: 19 }), 'pause');
  assert.equal(tv.mediaKeyAction({ keyCode: 413 }), 'stop');
  assert.equal(tv.mediaKeyAction({ keyCode: 10252 }), 'playpause');
  assert.equal(tv.mediaKeyAction({ key: 'MediaPlay', keyCode: 0 }), 'play');
  assert.equal(tv.mediaKeyAction({ key: 'MediaPlayPause' }), 'playpause');
  assert.equal(tv.mediaKeyAction({ key: 'MediaPause' }), 'pause');
  assert.equal(tv.mediaKeyAction({ key: 'MediaStop' }), 'stop');
  assert.equal(tv.mediaKeyAction({ key: 'Play' }), 'play');
  assert.equal(tv.mediaKeyAction({ key: 'Stop' }), 'stop');
  assert.equal(tv.mediaKeyAction({ key: 'Pause' }), 'pause');
  assert.equal(tv.mediaKeyAction({ keyCode: 179 }), 'play', 'VK_MEDIA_PLAY_PAUSE');
  assert.equal(tv.mediaKeyAction({ keyCode: 178 }), 'stop', 'VK_MEDIA_STOP');
  assert.equal(tv.mediaKeyAction({ key: 'ArrowLeft', keyCode: 37 }), null, 'strzalki to nie media');
  assert.ok(TVJS.includes("if (media === 'play') { requestWalk(true); return; }"), 'Play wlacza chod');
  assert.ok(TVJS.includes("if (media === 'pause' || media === 'stop' || media === 'playpause') requestWalk(false);"), 'Stop/Pause wylacza chod');
  assert.ok(TVJS.includes("if (media === 'playpause') { toggleWalk(); return; }"), 'PlayPause przelacza');
  assert.ok(TVJS.includes("if (state.screen === 'preview') { enterPresentation(); return; }"), 'Play w Podgladzie wchodzi w Prezentacje');
  assert.ok(TVJS.includes("if (state.screen === 'gallery') { openPreview(state.galleryIndex); return; }"), 'Play w Galerii otwiera Podglad');
});

test('S301: wskaznik myszy (Samsung mouse) — ruch kursora na strzalke z progiem, dominujaca os', () => {
  assert.equal(tv.pointerNavAction(5, 3, 24), null, 'ponizej progu');
  assert.equal(tv.pointerNavAction(30, 2, 24).action, 'right');
  assert.equal(tv.pointerNavAction(-30, 2, 24).action, 'left');
  assert.equal(tv.pointerNavAction(2, 40, 24).action, 'down');
  assert.equal(tv.pointerNavAction(-2, -40, 24).action, 'up');
  assert.equal(tv.pointerNavAction(-40, 0).action, 'left', 'domyslny prog');
  assert.ok(TVJS.includes("doc.addEventListener('pointermove', onPointerNav, true);"), 'nasluch ruchu wskaznika');
  assert.ok(TVJS.includes("if (e.buttons) { resetPointerNav(); return; }"), 'przeciaganie myszy nie jest nawigacja');
  assert.ok(TVJS.includes("if (state.walking) {") && TVJS.includes("o.onWalkKey(nav.action)"), 'w chodzie ruch wskaznika = krok/obrot');
  assert.ok(TVJS.includes('now - pointerNav.last < 260'), 'cooldown = repeat');
});

test('S301: normalizacja klawiszy chodu (Tizen keyCode 37..40, key="Unidentified") + keyup/blur', () => {
  assert.equal(W.walkEventCode({ key: 'Unidentified', code: '', keyCode: 37 }), 'ArrowLeft');
  assert.equal(W.walkEventCode({ key: 'Unidentified', code: '', keyCode: 38 }), 'ArrowUp');
  assert.equal(W.walkEventCode({ key: 'Unidentified', code: '', keyCode: 39 }), 'ArrowRight');
  assert.equal(W.walkEventCode({ key: 'Unidentified', code: '', keyCode: 40 }), 'ArrowDown');
  assert.equal(W.walkEventCode({ key: 'Unidentified', code: '', keyCode: 87 }), 'KeyW');
  assert.equal(W.walkEventCode({ key: 'Unidentified', code: '', keyCode: 294 }), 'Enter');
  assert.equal(W.walkEventCode({ key: 'Unidentified', code: '', keyCode: 27 }), 'Escape');
  assert.equal(W.walkEventCode({ key: 'Unidentified', code: '', keyCode: 16 }), 'ShiftLeft');
  assert.equal(W.walkEventCode({ key: 'ArrowLeft', code: '' }), 'ArrowLeft');
  assert.equal(W.walkEventCode({ key: 'Unidentified', code: 'ArrowDown' }), 'ArrowDown');
  assert.equal(W.walkEventCode({ key: 'Unidentified', code: '', keyCode: 999 }), '');
  // silnik chodu reaguje na znormalizowane strzalki (gora/dol ruch, lewo/prawo obrot)
  const b = W.walkBounds({ width: 30000, depth: 30000 });
  const w = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b, keys: new Set(['ArrowUp']) });
  for (let i = 0; i < 60; i++) w.step(1 / 60);
  assert.ok(w.z < -300, 'strzalka w gore idzie do przodu');
  const r = W.createWalker({ x: 0, z: 0, yaw: 0, bounds: b, keys: new Set(['ArrowLeft']) });
  for (let i = 0; i < 30; i++) r.step(1 / 60);
  assert.ok(r.yaw > 0.5 && Math.hypot(r.x, r.z) < 1, 'strzalka w lewo obraca');
  assert.ok(WALKJS.includes('export function walkEventCode(e)'), 'eksport walkEventCode');
  assert.ok(APP.includes("import { walkEventCode } from './js/walk-mode.js';"), 'app.js uzywa normalizacji');
  assert.ok(APP.includes('const wcode = walkEventCode(e);'), 'keydown chodu po normalizacji');
  assert.ok(APP.includes('if (wcode === \'Enter\') { e.preventDefault(); if (!e.repeat && scene.walkInteract) scene.walkInteract(); return; }'), 'OK w chodzie otwiera drzwi');
  assert.ok(APP.includes("window.addEventListener('blur', () => {"), 'blur czysci wcisniete klawisze');
});

test('S301: TV dock — przycisk Chodz/Stop tylko w Prezentacji, fokus D-pada, HUD podpowiedz', () => {
  assert.ok(TVJS.includes('id="tv-act-walk" data-tv-act="walk"'), 'przycisk w doku TV');
  assert.ok(TVJS.includes("if (act === 'walk') { toggleWalk(); return; }"), 'akcja walk');
  assert.ok(TVJS.includes("actWalk.classList.toggle('hidden', sc !== 'presenting');"), 'widoczny tylko w Prezentacji');
  assert.ok(TVJS.includes("actWalk.textContent = state.walking ? tr('tv.walkOff', '■ Stop') : tr('tv.walkOn', '🚶 Chodź');"), 'etykieta Chodz/Stop');
  assert.ok(TVJS.includes("if (state.walking && sc !== 'presenting') requestWalk(false);"), 'wyjscie z Prezentacji konczy chod');
  assert.ok(TVJS.includes('setWalking,') && TVJS.includes('isWalking: () => state.walking'), 'API kontrolera TV');
  assert.ok(TVJS.includes('if (i < 0 && state.lastFocus) i = arr.indexOf(state.lastFocus);'), 'fokus wraca do ostatniego przycisku doku');
  assert.ok(TVJS.includes("if (state.screen === 'presenting' && state.walking) {"), 'HUD chodu');
  assert.ok(TVJS.includes("'<span><kbd>▲</kbd><kbd>▼</kbd> ' + escapeHtml(tr('tv.walkMove', 'idź przód/tył'))"), 'HUD: gora/dol ruch');
  assert.ok(TVJS.includes("'<span><kbd>◀</kbd><kbd>▶</kbd> ' + escapeHtml(tr('tv.walkTurn', 'obrót'))"), 'HUD: lewo/prawo obrot');
  assert.ok(TVJS.includes("'<span><kbd>OK</kbd> ' + escapeHtml(tr('tv.walkDoor', 'drzwi'))"), 'HUD: OK drzwi');
  assert.ok(TVJS.includes("'<span><kbd>Powrót</kbd> ' + escapeHtml(tr('tv.walkHint', 'orbita'))"), 'HUD: Powrot orbita');
  assert.ok(TVJS.includes("'<span><kbd>Play</kbd> ' + escapeHtml(tr('tv.walkStart', 'Chodź'))"), 'HUD: Play = chod');
  assert.match(CSS, /#tv-act-walk\.hidden \{ display: none !important; \}/);
  assert.match(CSS, /#tv-act-walk\.walking \{[^}]*linear-gradient/);
  // app.js: TV moze wejsc w chodzenie (przycisk/Play), preferencja nie wlacza go sama na TV
  assert.ok(APP.includes('if (m === \'walk\' && inPres) scene.setWalkMode(true);'), 'chodzenie dozwolone takze na TV');
  assert.ok(!APP.includes("if (m === 'walk' && inPres && !document.body.classList.contains('tv-mode')) scene.setWalkMode(true);"), 'brak blokady TV');
  assert.ok(!APP.includes("if (inPres && walking && tv) { scene.setWalkMode(false); walking = false; }"), 'TV nie wylacza chodu automatycznie');
  assert.ok(APP.includes('onWalk: (want) => {'), 'callback onWalk w app.js');
  assert.ok(APP.includes("setPresNavMode('walk', { persist: false })") && APP.includes("setPresNavMode('orbit', { persist: false })"), 'przelaczanie chodu z TV');
  assert.ok(APP.includes('onWalkKey: (action) => {'), 'impulsy chodu z ruchu wskaznika');
  assert.ok(APP.includes('onPresent: () => { try { applyWorkMode(\'presentation\'); } catch (err) {} }'), 'Play w edytorze = Prezentacja');
  assert.ok(APP.includes("if (window.__tvMode && typeof window.__tvMode.setWalking === 'function')"), 'synchronizacja doku TV');
});

test('S301: tryb chodzenia na TV — TV oddaje strzalki do chodu, Powrot wraca do orbity, OK/Back w scene', () => {
  assert.ok(TVJS.includes("if (state.walking) {"), 'galaz chodu w handleKey Prezentacji');
  assert.ok(TVJS.includes("if (action === 'back') { consume(e); requestWalk(false); return; }"), 'Powrot konczy chod');
  assert.ok(TVJS.includes("if (!actual && state.screen === 'presenting') focusEl(actWalk || dockFocusables()[0] || null);"), 'fokus wraca na przycisk Chodz');
  assert.ok(SCENE.includes('export function walkInteract()'), 'walkInteract w scene.js');
  assert.ok(SCENE.includes('const op = pickOpeningAtClient(r.left + r.width / 2, r.top + r.height / 2);'), 'OK = drzwi na wprost');
  assert.ok(SCENE.includes('pressedKeys.clear(); // S301'), 'wejscie w chod czysci wcisniete klawisze');
  assert.ok(SCENE.includes("walkCanvas.addEventListener('lostpointercapture'"), 'zgubiony pointerup nie blokuje rozgladania');
  assert.ok(SCENE.includes('renderer.domElement.releasePointerCapture(walkLookPointer.id)'), 'wyjscie z chodu zwalnia pointer capture');
});

test('S301: i18n PL/EN — parzystosc i teksty HUD TV chodu', () => {
  const par = checkI18nParity();
  assert.ok(par.ok, 'parzystosc i18n: ' + JSON.stringify(par));
  for (const k of ['tv.walkOn', 'tv.walkOff', 'tv.walkStart', 'tv.walkMove', 'tv.walkTurn', 'tv.walkDoor', 'tv.walkHint']) {
    assert.notEqual(tIn(k, 'pl'), k, 'PL: ' + k);
    assert.notEqual(tIn(k, 'en'), k, 'EN: ' + k);
  }
  assert.equal(tIn('tv.walkOn', 'pl'), '🚶 Chodź');
  assert.equal(tIn('tv.walkOff', 'pl'), '■ Stop');
  assert.equal(tIn('tv.walkOn', 'en'), '🚶 Walk');
  assert.equal(tIn('tv.walkHint', 'pl'), 'orbita');
  assert.equal(tIn('tv.walkHint', 'en'), 'orbit');
});
