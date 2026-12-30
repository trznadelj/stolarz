// S646: regresja wydajności Foto — w trybie renderModels (Foto) ładowany jest tylko wariant render modelu obecnego w scenie
// (bez podwójnego live+render i bez ładowania całego katalogu renderModelFilenames), a scena przebudowuje się raz po wczytaniu paczki.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as decorations from '../../public/js/decorations.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SCENE = read('public/js/scene.js');
const RUNTIME = read('public/js/app-runtime.js');

test('S646: Foto (renderModels) — tylko wariant render dla modeli w scenie, bez ładowania całego katalogu', () => {
  const sr = SCENE.slice(SCENE.indexOf('export function setRenderModels(v) {'), SCENE.indexOf('// Włącza warianty render'));
  assert.ok(sr.includes("const mf = (el && el.type === 'model' && el.model) ? renderModelFor(el.model) : null;"), 'setRenderModels: wybiera wariant render tylko dla elementów sceny');
  assert.ok(sr.includes('if (needed.length) loadModels(needed);'), 'setRenderModels: ładuje wyłącznie potrzebne warianty render');
  assert.ok(!sr.includes('loadModels(renderModelFilenames())'), 'S646: brak ładowania wszystkich wariantów render przy wejściu w Foto');
  assert.ok(SCENE.includes('export function ensureRenderModels()'), 'ensureRenderModels nadal dostępne (raytrace/eksport)');
  // elementGroup: pojedynczy wybrany plik (modelFile = render w Foto, live w Normalny) — bez el.model jako drugiego pliku
  const eg = SCENE.slice(SCENE.indexOf('} else if (el.type === \'model\') {'), SCENE.indexOf('} else if (el.type === \'csg\') {'));
  assert.ok(eg.includes("const modelFile = renderModels ? (renderModelFor(el.model) || el.model) : el.model;"), 'wybór wariantu render/live');
  assert.ok(eg.includes('if (!modelCache.has(modelFile) && !modelLoading.has(modelFile)) loadModels([modelFile]);'), 'lazy-load tylko jednego pliku modelFile');
  assert.ok(!eg.includes('wf.push(el.model)') && !eg.includes('loadModels(wf)'), 'brak podwójnego ładowania el.model + modelFile w Foto');
});

test('S646: jedna przebudowa sceny po wczytaniu paczki modeli (bez churnu buildScene na każdy GLB)', () => {
  const lm = SCENE.slice(SCENE.indexOf('export function loadModels(filenames) {'), SCENE.indexOf('export function modelsLoading()'));
  assert.ok(lm.includes('modelLoading.delete(filename); if (!modelLoading.size) scheduleModelsRefresh();'), 'scheduleModelsRefresh dopiero gdy modelLoading puste');
  assert.ok(!/modelLoading\.delete\(filename\);\s*scheduleModelsRefresh\(\);/.test(lm), 'brak przebudowy po każdym pojedynczym modelu');
  assert.ok(SCENE.includes('function scheduleModelsRefresh() {'), 'zbiorczy refresh nadal jeden na klatkę');
  // app-runtime Foto nadal włącza warianty render + photoreal w withLightBusy
  assert.ok(RUNTIME.includes('ctx.scene.setRenderModels(true); ctx.scene.setPhotoreal(true);'), 'Foto: setRenderModels + setPhotoreal');
  // katalog: tylko 2 warianty render (kwiatek, wazon-kwiaty); kuchnia-ref-01 ich nie używa → Foto bez dodatkowych ładowań
  const renders = decorations.renderModelFilenames();
  assert.equal(renders.length, 2, '2 warianty render w katalogu: ' + renders.join(','));
  assert.equal(decorations.renderModelFor('wazon-kwiaty.glb'), 'wazon-kwiaty-render.glb');
  assert.equal(decorations.renderModelFor('dzbanek.glb'), null, 'modele bez wariantu render → live');
  assert.ok(SCENE.split('\n').length <= 5085, 'scene.js <= 5085 linii (jest ' + SCENE.split('\n').length + ')');
});
