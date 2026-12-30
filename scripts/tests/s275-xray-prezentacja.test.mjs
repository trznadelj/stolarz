// S275/S735: X-ray domyslnie wylaczony w Prezentacji (brak przypadkowego X-ray w ogladaniu), ale dostepny jako jawny
// przelacznik w menu Tryb renderowania (S735 — Prezentacja pokazuje teraz wiersz X-ray i pozwala go wlaczyc).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

test('S275/S735: X-ray domyslnie off w Prezentacji (per-mode), jawny przelacznik dziala w Prezentacji/Pokoju/Meblu', () => {
  store.resetDisplaySettings();
  store.setWorkMode('furniture');
  store.loadDisplaySettings('furniture');
  store.setXray(true);
  assert.equal(store.xray, true);
  assert.equal(store.xrayVisible(), true, 'w Pokoju X-ray dziala');
  store.rememberDisplaySettings('furniture');
  store.setWorkMode('presentation');
  const next = store.loadDisplaySettings('presentation');
  assert.equal(next.xray, false, 'Prezentacja domyslnie startuje bez X-ray (brak przypadkowego X-ray w ogladaniu)');
  assert.equal(store.xray, false);
  assert.equal(store.xrayVisible(), false);
  store.setXray(true); // S735: uzytkownik moze jawnie wlaczyc X-ray w Prezentacji (wiersz w Trybie renderowania)
  assert.equal(store.xrayVisible(), true, 'S735: xrayVisible() pozwala na jawny X-ray w Prezentacji');
  store.setXray(false);
  store.setWorkMode('furniture');
  assert.equal(store.xrayVisible(), false, 'powrot do Pokoju: pamietany stan per-mode (xray=false)');
  store.setXray(true);
  assert.equal(store.xrayVisible(), true);
  store.setWorkMode('construction');
  assert.equal(store.xrayVisible(), true, 'Mebel: X-ray widoczny');
  store.resetDisplaySettings();
});

test('S275/S735: scene/app/materials — brak wymuszania off w Prezentacji; default per-mode bez X-ray zostaje', () => {
  const sc = read('public/js/scene.js');
  assert.ok(!/if \(store\.workMode === 'presentation' && store\.xray\) store\.setXray\(false\);/.test(sc), 'S735: buildScene nie wymusza juz wylaczenia X-ray w Prezentacji');
  const app = readAppSrc();
  assert.ok(!/if \(mode === 'presentation' && store\.xray\) \{ store\.setXray\(false\); nextDisplay\.xray = false; \}/.test(app), 'S735: applyWorkMode nie wylacza X-ray w Prezentacji');
  assert.ok(!/presentation: \[[^\]]*'btn-xray'/.test(app), 'S735: Prezentacja nie ukrywa btn-xray w pasku/menu');
  const st = read('public/js/store.js');
  assert.match(st, /export function xrayVisible\(\) \{ return !!xray; \}/, 'S735: xrayVisible bez blokady Prezentacji');
  assert.match(st, /presentation: \{ edgeHighlight: false, xray: false,/, 'Prezentacja domyslnie bez X-ray');
  const mat = read('public/js/materials.js');
  assert.match(mat, /if \(store\.xray && !cleanMaterials\) \{/, 'zachowany guard VR/cleanMaterials');
  assert.ok(!/if \(store\.workMode !== 'presentation'\) \{ mat\.transparent/.test(mat), 'S735: materialy w Prezentacji moga byc przezroczyste przy jawnym X-ray');
});
