// S418: linia pomocnicza jak w SketchUpie — axis-lock strzalkami (-> X, <- Z, gora Y/pion, dol auto),
// pion z dowolnej plaszczyzny (takze blat/podloga), tryb klik-ruch-klik, offset z krawedzi, HUD PL/EN.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as guides from '../../public/js/guides.js';
import * as i18n from '../../public/js/i18n.js';
import { resetGuidesScene, syncGuides, getGuidesGroup } from '../../public/js/guides-scene.js';
import { readInteractionSrc } from './interaction-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const INTERACTION = readInteractionSrc();
const SCENE_GUIDES = read('public/js/guides-scene.js');

test('S418 (1): i18n PL/EN — HUD osi i podpowiedz strzalek', () => {
  assert.equal(i18n.tIn('guide.hud.axisLock', 'pl'), 'Oś: {a}');
  assert.equal(i18n.tIn('guide.hud.axisLock', 'en'), 'Axis: {a}');
  assert.equal(i18n.tIn('guide.hud.axisLockHint', 'pl'), '←/→/↑ zmienia oś · kliknij, aby wstawić');
  assert.equal(i18n.tIn('guide.hud.axisLockHint', 'en'), '←/→/↑ changes axis · click to place');
  assert.ok(i18n.tIn('guide.hud.axisKeys', 'pl').includes('↑ pion (Y)'));
  assert.ok(i18n.tIn('guide.hud.axisKeys', 'pl').includes('↓ auto'));
  assert.ok(i18n.tIn('guide.hud.axisKeys', 'en').includes('vertical (Y)'));
  assert.equal(i18n.checkI18nParity().ok, true);
});

test('S418 (2): tworzenie prowadnicy pionowej Y z dowolnego punktu', () => {
  const g = guides.createGuide({ type: 'axis', origin: { x: 200, y: 900, z: 50 }, axis: 'y' });
  assert.ok(g);
  assert.equal(g.axis, 'y');
  assert.deepEqual(g.dir, { x: 0, y: 1, z: 0 });
  assert.deepEqual(g.origin, { x: 200, y: 900, z: 50 });
  const ep = guides.guideEndpoints(g, 1000);
  assert.ok(Math.abs(ep.b.y - ep.a.y) > 1990, 'linia pionowa w Y');
});

test('S418 (3): interakcja — strzalki lockuja os, pion Y z dowolnej plaszczyzny, dol zdejmuje', () => {
  const keySrc = INTERACTION.slice(INTERACTION.indexOf('function handleGuideKey'), INTERACTION.indexOf('// ===== S359'));
  assert.match(keySrc, /k === 'ArrowRight'[^\n]*axisLock = 'x'/, '→ X');
  assert.match(keySrc, /k === 'ArrowLeft'[^\n]*axisLock = 'z'/, '← Z');
  assert.match(keySrc, /k === 'ArrowUp'[^\n]*axisLock = 'y'/, '↑ Y/pion');
  assert.match(keySrc, /k === 'ArrowDown'[^\n]*axisLock = null/, '↓ auto');
  assert.ok(INTERACTION.includes('axisLock: null'), 'sesja startuje bez blokady osi');
  const prev = INTERACTION.slice(INTERACTION.indexOf('function updateGuidePreview'), INTERACTION.indexOf('function startGuideSession'));
  assert.ok(prev.indexOf('if (s.axisLock)') > 0, 'podglad obsluguje blokade osi');
  assert.ok(prev.includes('axisDir(s.axisLock)'), 'kierunek z osi');
  assert.ok(prev.includes('s.origin = s.start.clone()'), 'linia wychodzi z punktu startu');
  assert.ok(prev.includes("guide.hud.axisLock"), 'HUD Oś: X/Y/Z');
  assert.ok(prev.includes('guide.hud.axisLockHint'), 'podpowiedz ←/→/↑ zmienia oś');
  assert.ok(prev.indexOf('if (s.axisLock)') < prev.indexOf('if (s.edgeDirs && s.edgeDirs.length)'), 'blokada osi ma pierwszenstwo nad offsetem z krawedzi');
  assert.ok(INTERACTION.includes('guide.hud.axisKeys'), 'HUD idle podpowiada strzalki');
});

test('S418 (4): tryb klik-ruch-klik i offset z krawedzi nadal dzialaja', () => {
  const down = INTERACTION.slice(INTERACTION.indexOf('if (store.tool === \'guide\') {', INTERACTION.indexOf('export function onPointerDown')));
  const guideDown = INTERACTION.slice(INTERACTION.indexOf('if (store.tool === \'guide\') {'), INTERACTION.indexOf('const handle = (v.view === \'persp\')'));
  assert.ok(guideDown.includes('if (guideSession) { commitGuide(); return; }') || down.includes('if (guideSession) { commitGuide(); return; }'), 'drugi klik zatwierdza (klik-ruch-klik)');
  assert.ok(INTERACTION.includes('startGuideSession(e, v);'), 'pierwszy klik startuje sesje');
  assert.ok(INTERACTION.includes('function updateGuidePointer(e)'), 'ruch myszy aktualizuje podglad');
  assert.ok(INTERACTION.includes('if (s.edgeDirs && s.edgeDirs.length)'), 'offset z krawedzi nadal obslugiwany');
  assert.ok(INTERACTION.includes("s.mode = 'offset';"), 'tryb offset');
});

test('S418 (5): pion z blatu/podlogi nie jest przyciety do cienkiej plyty', () => {
  resetStore(store);
  store.setWorkMode('construction');
  store.setRoom({ width: 4000, depth: 3000, height: 2500 });
  const counter = store.newPanel({ name: 'Blat', width: 600, height: 600, thickness: 18 });
  counter.transform = { x: 0, y: 900, z: 0, rx: -Math.PI / 2, ry: 0, rz: 0 };
  store.state.elements.push(counter);
  const g = guides.createGuide({ type: 'axis', origin: { x: 0, y: 900, z: 0 }, axis: 'y' });
  g.hostId = counter.id;
  store.state.guides = [g];
  resetGuidesScene();
  syncGuides(new THREE.Scene());
  const grp = getGuidesGroup();
  const line = grp.children[0].children.find((c) => c.isLine);
  const pos = line.geometry.attributes.position;
  const len = Math.hypot(pos.getX(0) - pos.getX(pos.count - 1), pos.getY(0) - pos.getY(pos.count - 1), pos.getZ(0) - pos.getZ(pos.count - 1));
  assert.ok(len > 2000 && len <= 2600, 'pion idzie przez pomieszczenie (dlugosc ' + Math.round(len) + ' mm)');
  resetGuidesScene();
  assert.ok(SCENE_GUIDES.includes('inHostPlane'), 'regula przycinania: pion poza plaszczyzna plyty');
});

test('S418 (6): os zgadywana z pozycji kursora (start -> kursor), blokada strzalek nadpisuje', () => {
  assert.equal(typeof guides.inferGuideAxisFromCursor, 'function');
  assert.equal(guides.inferGuideAxisFromCursor({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }), null, 'brak ruchu = brak wniosku');
  const ex = guides.inferGuideAxisFromCursor({ x: 100, y: 100, z: 100 }, { x: 480, y: 130, z: 90 });
  assert.equal(ex.axis, 'x', 'kursor w prawo -> X');
  const ez = guides.inferGuideAxisFromCursor({ x: 100, y: 100, z: 100 }, { x: 130, y: 110, z: 520 });
  assert.equal(ez.axis, 'z', 'kursor w glab -> Z');
  const ey = guides.inferGuideAxisFromCursor({ x: 100, y: 100, z: 100 }, { x: 120, y: 640, z: 110 });
  assert.equal(ey.axis, 'y', 'kursor w gore -> Y (pion)');
  assert.deepEqual(ey.dir, { x: 0, y: 1, z: 0 });
  const ax = guides.axisGuideFromDrag({ x: 0, y: 0, z: 0 }, { x: 20, y: 0, z: 300 });
  assert.equal(ax.axis, 'z');
  assert.ok(INTERACTION.includes('inferGuideAxisFromCursor(toPlainV(s.start), toPlainV(s.target))'), 'interaction inferuje os z kursora');
  const prev = INTERACTION.slice(INTERACTION.indexOf('function updateGuidePreview'), INTERACTION.indexOf('function startGuideSession'));
  assert.ok(prev.indexOf('if (s.axisLock)') < prev.indexOf('inferGuideAxisFromCursor'), 'blokada strzalek nadpisuje inferencje z kursora');
  assert.ok(INTERACTION.includes('function updateGuidePointer(e)'), 'ruch myszy po pierwszym kliknieciu aktualizuje kursor');
});
