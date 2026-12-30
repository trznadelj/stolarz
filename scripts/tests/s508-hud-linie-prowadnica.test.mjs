// S508: (1) HUD Linii i Prowadnicy pokazuje na biezaco dlugosc + wspolrzedne X/Y/Z konca;
// (2) Prowadnica daje sie rysowac na pustej scenie (podloga XZ / sciana wg kamery, siatka 10 mm).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const guide = await import('../../public/js/interaction-guide.js');
const lines = await import('../../public/js/interaction-lines.js');
const core = await import('../../public/js/interaction-core.js');

const GUIDE_SRC = read('public/js/interaction-guide.js');
const LINES_SRC = read('public/js/interaction-lines.js');

test('S508: HUD Linii — dlugosc mm + wspolrzedne X/Y/Z konca (na zywo i po odcinku)', () => {
  resetStore(store); i18n.setLang('pl');
  assert.equal(lines.linePointText({ x: 100, y: 0, z: -20.04 }), 'X 100 · Y 0 · Z -20', 'format X/Y/Z (1 miejsce, bez -0)');
  assert.equal(lines.linePointText({ x: -0, y: 12.36, z: 5 }), 'X 0 · Y 12.4 · Z 5');
  core.S.lineChain = { last: new THREE.Vector3(0, 0, 0), hover: new THREE.Vector3(100, 50, -20), count: 0, axis: null };
  const hud = lines.lineHudText(110);
  assert.match(hud, /Linia: 110 mm/, 'dlugosc w mm');
  assert.match(hud, /X 100 · Y 50 · Z -20/, 'wspolrzedne konca w HUD');
  core.S.lineChain.count = 2; core.S.lineChain.axis = 'x';
  const hud2 = lines.lineHudText(90);
  assert.match(hud2, /Linia: 90 mm · X/, 'os w HUD');
  assert.match(hud2, /X 100 · Y 50 · Z -20/, 'wspolrzedne nadal widoczne');
  assert.match(hud2, /domknij pętlę/, 'podpowiedz domykania nadal dziala');
  core.S.lineChain = null;
  assert.ok(LINES_SRC.includes('export function linePointText(pt)') && LINES_SRC.includes("const coordTxt = pt ? (' · ' + linePointText(pt)) : '';"), 'lineHudText doklada wspolrzedne');
  // updateLineToolMove ustawia hover (cel) przed lineHudText; refreshLineTypedPreview tak samo
  assert.ok(LINES_SRC.includes("S.lineChain.hover = aim.target.clone();") && LINES_SRC.includes('const len = aim.typedLen > 0 ? Math.round(aim.typedLen) : (S.lineChain.last ? Math.round(S.lineChain.last.distanceTo(aim.target)) : 0);'), 'HUD na zywo z celu (takze wpisana dlugosc)');
});

test('S508: Prowadnica na pustej scenie — start z podlogi XZ / sciany wg kamery, siatka 10 mm', () => {
  resetStore(store); i18n.setLang('pl');
  assert.equal(store.state.elements.length, 0, 'pusta scena');
  assert.equal(guide.guidePointText({ x: 10, y: 20.04, z: -30 }), 'X 10 · Y 20 · Z -30', 'format wspolrzednych Prowadnicy');
  // snapGuideToGrid: podloga XZ (normalna Y) -> x/z wielokrotnosci 10, y bez zmian
  const f = guide.snapGuideToGrid(new THREE.Vector3(123, 0, 47), new THREE.Vector3(0, 1, 0), 10);
  assert.ok(f, 'snap na podlodze');
  assert.equal(Math.round(f.x) % 10, 0, 'x do siatki 10: ' + f.x);
  assert.equal(Math.round(f.z) % 10, 0, 'z do siatki 10: ' + f.z);
  assert.ok(Math.abs(f.y) < 1e-9, 'podloga y=0');
  // sciana pionowa (normalna Z) -> x/y do siatki 10, z=0
  const w = guide.snapGuideToGrid(new THREE.Vector3(123, 47, 0), new THREE.Vector3(0, 0, 1), 10);
  assert.ok(w && Math.round(w.x) % 10 === 0 && Math.round(w.y) % 10 === 0 && Math.abs(w.z) < 1e-9, 'sciana: x/y do siatki, z=0');
  // zrodla: fallback pustej sceny w guideStartFromEvent (resolveEmptyStart + snap 10 mm) i snap celu w updateGuidePointer
  const iG = GUIDE_SRC.indexOf('export function guideStartFromEvent');
  const start = GUIDE_SRC.slice(iG, iG + 5200);
  assert.ok(start.includes('resolveEmptyStart('), 'guideStartFromEvent: resolveEmptyStart w pustce');
  assert.ok(start.includes('emptyGrid = true') && start.includes('snapGuideToGrid('), 'guideStartFromEvent: siatka 10 mm na pustej scenie');
  assert.ok(start.includes('emp') || start.includes('emptyGrid'), 'flaga pustej sceny');
  assert.ok(GUIDE_SRC.includes('gridStep: res.emptyGrid ? GRID_STEP : 0'), 'sesja: krok siatki 10 mm dla pustej sceny');
  assert.ok(GUIDE_SRC.includes('if (S.guideSession.gridStep > 0) { const gp = snapGuideToGrid(p, S.guideSession.normal, S.guideSession.gridStep);'), 'ruch kursora: snap konca do siatki 10 mm');
  // HUD Prowadnicy z wspolrzednymi (offset/axisLock/axisPrompt/offsetPrompt)
  assert.ok(GUIDE_SRC.includes('guidePointText(off.origin)') && GUIDE_SRC.includes('guidePointText(s.start)'), 'HUD Prowadnicy: wspolrzedne konca/startu');
  // nie wymaga zadnej plyty: fallback dziala nawet gdy panelMeshes puste (resolveEmptyStart nie uzywa paneli)
  assert.equal(store.state.elements.length, 0, 'nadal pusta scena');
});
