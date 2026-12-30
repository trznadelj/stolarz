// S621: wydajność startu — lazy-load kot/models GLB (54 pliki, 20,81 MB, kot 2,19 MB Draco), zawiasy (12 GLB, 3,17 MB),
// tekstury Kronospan (8 CDN), karty dekoracji, tekstura podłogi (canvas po idle); brak auto-loadu mieszkania na starcie.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { readAppSrc } from './app-src.mjs';
import * as decorations from '../../public/js/decorations.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const APP = readAppSrc();
const SCENE = read('public/js/scene.js');
const MATS = read('public/js/materials.js');
const HINGE = read('public/js/hinge.js');
const FLOORLIB = read('public/js/floor-library.js');

test('S621 (1): modele dekoracji (54 GLB / 20,81 MB, kot 2,19 MB) — bez preloadu na starcie, ładowane z buildScene na żądanie', () => {
  const app = APP;
  assert.ok(!app.includes('afterSplash(() => scene.loadModels(decorations.modelFilenames(false)))'), 'brak preloadu 54 GLB po splashu');
  assert.ok(!app.includes('afterSplash(renderDecorations);'), 'brak renderowania kart dekoracji na starcie');
  assert.ok(app.includes("if (renderModelsUrl) { scene.setRenderModels(true); scene.loadModels(decorations.modelFilenames(true)); }"), '?render=1 nadal ładuje wszystkie warianty (eksport)');
  assert.ok(SCENE.includes('if (!modelCache.has(modelFile) && !modelLoading.has(modelFile)) loadModels([modelFile]);'), 'buildScene: lazy load tylko wybranego modelu obecnego w scenie (S646)');
  assert.ok(!SCENE.includes('wf.push(el.model)'), 'S646: bez podwójnego ładowania live+render w Foto');
  assert.ok(SCENE.includes("scheduleModelsRefresh();"), 'po wczytaniu GLB zbiorcza odbudowa sceny');
  // realne liczby (do raportu)
  const files = decorations.modelFilenames(false);
  assert.equal(files.length, 54, '54 modele live');
  assert.ok(files.includes('kot.glb'), 'kot w liście (2,19 MB Draco)');
  const kotSize = fs.statSync(new URL('../../public/models/kot.glb', import.meta.url)).size;
  assert.ok(kotSize > 2 * 1024 * 1024, 'kot.glb > 2 MB (jest ' + (kotSize / 1024 / 1024).toFixed(2) + ' MB)');
  // start bez elementów w scenie → zero wywołań loadModels w boot (poza ?render=1)
  const bootSection = app.slice(app.indexOf('function boot()'), app.indexOf('function boot()') + 2500);
  assert.ok(!/loadModels\(decorations\.modelFilenames\(false\)\)/.test(bootSection), 'boot nie woła loadModels(all)');
  // karty dekoracji dopiero przy otwarciu okna
  assert.ok(app.includes("$('btn-decorations').onclick = () => {"), 'otwarcie ozdobników');
  assert.ok(app.includes("if ($('overlay-decorations') && !$('overlay-decorations').classList.contains('hidden')) renderDecorations();"), 'zmiana języka nie renderuje kart w tle');
});

test('S621 (2): zawiasy (12 GLB / 3,17 MB) — auto-load dopiero gdy buildHinge potrzebuje szablonu; fallback proceduralny od razu', () => {
  assert.ok(!APP.includes('preloadHingeModels'), 'app.js bez preloadu zawiasów na starcie');
  assert.ok(HINGE.includes('function autoLoadHingeModels() {'), 'auto-load w hinge.js');
  assert.ok(HINGE.includes("if (modelsLoaded || hingeAutoStarted) return;"), 'jednorazowo');
  assert.ok(HINGE.includes("preloadHingeModels().then(() => { try { if (store.hooks && typeof store.hooks.afterStateChange === 'function') store.hooks.afterStateChange(); } catch (e) {} }).catch(() => {});"), 'po wczytaniu odbudowa sceny');
  assert.ok(HINGE.includes("  } else {\n    autoLoadHingeModels();\n    if (type === 'butt')"), 'wywołanie w gałęzi fallbacku buildHinge (gdy brak szablonów)');
  assert.ok(HINGE.includes("const modelCache = new Map();") && HINGE.includes("modelCache.get(modelType + ':door')"), 'cache i użycie szablonów bez zmian');
  const dir = new URL('../../public/models/', import.meta.url);
  const hinges = fs.readdirSync(dir).filter((f) => /^hinge-.*\.glb$/.test(f));
  assert.equal(hinges.length, 12, '12 plików hinge-*.glb');
});

test('S621 (3): tekstury Kronospan — preloadKrono usunięte z initThree, pobieranie dopiero gdy dekor jest w scenie', () => {
  const initIdx = SCENE.indexOf('export function initThree()');
  const initBlock = SCENE.slice(initIdx, initIdx + 1200);
  assert.ok(!initBlock.includes('preloadKrono();'), 'initThree nie woła preloadKrono');
  assert.ok(MATS.includes('function loadKronoCode(code) {'), 'pojedyncze pobranie kodu');
  assert.ok(MATS.includes('const kronoFailed = new Set();'), 'brak pętli ponowień po błędzie');
  assert.ok(MATS.includes('export function preloadKrono(ids) {'), 'preloadKrono(ids) nadal dostępne (zgodność)');
  assert.ok(MATS.includes('const list = Array.isArray(ids) ? ids : Object.keys(KRONO_DECORS);'), 'bez argumentu = wszystkie (zgodność)');
  assert.ok(MATS.includes('if (allowKrono && kcode && !kronoMap(kcode.code)) loadKronoCode(kcode.code); // S621:'), 'materialFor pobiera teksturę tylko dla użytego dekoru (S730: allowKrono = brak/niedostepne lokalne PBR)');
  assert.equal((MATS.match(/'m-[a-z0-9-]+18': \{ code:/g) || []).length >= 8, true, 'KRONO_DECORS bez zmian (8 kodów)');
});

test('S621 (4): tekstura podłogi (canvas 1024+roughness) generowana po pierwszym renderze / w idle; HDRI nadal tylko Foto/raytrace', () => {
  assert.ok(SCENE.includes('floorLib.deferredFloorMaterial(w, d, floorLib.resolvePreset('), 'scene woła deferredFloorMaterial z floor-library');
  assert.ok(SCENE.includes('const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), fmDef || floorMaterial(w, d));'), 'pierwsza podłoga = lekki kolor');
  assert.ok(FLOORLIB.includes('export function deferredFloorMaterial(w, d, preset, fallbackColor, floorMaterial, getRoomGroup, allow) {'), 'funkcja odroczenia w floor-library');
  assert.ok(FLOORLIB.includes('if (floorDeferredUsed || !allow || !preset) return null;'), 'defer tylko pierwszy raz i gdy allow (ikony/render bez defer)');
  assert.ok(FLOORLIB.includes('requestIdleCallback(upgrade, { timeout: 900 }); else if (typeof setTimeout === \'function\') setTimeout(upgrade, 120);'), 'upgrade po idle (fallback setTimeout)');
  assert.ok(FLOORLIB.includes('if (!floor || !floor.material || !floor.material.userData || !floor.material.userData.floorPending) return;'), 'bezpieczna podmiana (tylko gdy nadal pending)');
  assert.ok(!SCENE.includes('floorDeferArmed'), 'scene.js bez dodatkowego stanu');
  // HDRI: brak bezwarunkowego ładowania w initThree; loadStudioHDR tylko w trybie Foto/raytrace
  const initBlock = SCENE.slice(SCENE.indexOf('export function initThree()'), SCENE.indexOf('export function initThree()') + 1500);
  assert.ok(!initBlock.includes('loadStudioHDR('), 'initThree bez HDRI');
  const hdrCalls = (SCENE.match(/loadStudioHDR\(\)/g) || []).length;
  assert.ok(hdrCalls >= 1 && SCENE.includes("// S211: HDRI ladujemy leniwie - dopiero w trybie Foto/raytrace"), 'HDRI nadal lazy (S211)');
});

test('S621 (5): brak auto-loadu mieszkania na starcie; limity plików', () => {
  const bootStart = APP.indexOf('function boot()');
  const boot = APP.slice(bootStart, bootStart + 5500);
  assert.ok(!/loadMieszkanieSample\(\)/.test(boot), 'boot nie ładuje mieszkania');
  assert.ok(!/loadRoomPreset\(/.test(boot), 'boot nie ładuje presetów pokoi');
  assert.ok(APP.includes('afterSplash(() => offerDraftRestore());'), 'S539: tylko oferta przywrócenia szkicu (toast)');
  assert.ok(APP.includes('function afterSplash(task)'), 'afterSplash nadal dla lekkich zadań (szkic, feedback, dekoracje na żądanie)');
  const appLines = APP.split('\n').length;
  assert.ok(appLines < 5400, 'readAppSrc < 5400 (' + appLines + ')');
  const sceneLines = SCENE.split('\n').length;
  assert.ok(sceneLines <= 5085, 'scene.js <= 5085 (' + sceneLines + ')');
});
