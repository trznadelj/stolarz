// S275: szafki w mieszkaniu w Prezentacji (photo) byly polprzezroczyste - X-ray (podglad edycji)
// zostal wlaczony w trybie ogladania. Prezentacja zawsze wylacza X-ray.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

test('S275: X-ray jest niewidoczny w Prezentacji, ale dziala w edycji (Pokoj/Mebel)', () => {
  store.resetDisplaySettings();
  store.setWorkMode('furniture');
  store.loadDisplaySettings('furniture');
  store.setXray(true);
  assert.equal(store.xray, true);
  assert.equal(store.xrayVisible(), true, 'w Pokoju X-ray dziala');
  store.rememberDisplaySettings('furniture');
  store.setWorkMode('presentation');
  const next = store.loadDisplaySettings('presentation');
  assert.equal(next.xray, false, 'Prezentacja startuje bez X-ray');
  assert.equal(store.xray, false);
  assert.equal(store.xrayVisible(), false);
  store.setXray(true); // nawet gdy flaga zostala wlaczona (np. ze starego stanu / skrotu)
  assert.equal(store.xrayVisible(), false, 'xrayVisible() blokuje X-ray w Prezentacji');
  store.setWorkMode('furniture');
  assert.equal(store.xrayVisible(), true, 'po powrocie do edycji X-ray znow widoczny');
  store.setWorkMode('construction');
  assert.equal(store.xrayVisible(), true, 'Mebel: X-ray widoczny');
  store.resetDisplaySettings();
});

test('S275: scene/app/materials wymuszaja brak X-ray w Prezentacji', () => {
  const sc = read('public/js/scene.js');
  assert.match(sc, /if \(store\.workMode === 'presentation' && store\.xray\) store\.setXray\(false\);/, 'buildSceneSteps wylacza X-ray w Prezentacji');
  const app = read('public/app.js');
  assert.match(app, /if \(mode === 'presentation' && store\.xray\) \{ store\.setXray\(false\); nextDisplay\.xray = false; \}/, 'applyWorkMode wylacza X-ray w Prezentacji');
  const mat = read('public/js/materials.js');
  assert.match(mat, /if \(store\.xray && !cleanMaterials\) \{/, 'zachowany guard VR/cleanMaterials');
  assert.match(mat, /store\.workMode !== 'presentation'/, 'materialy w Prezentacji nie sa przezroczyste');
});

