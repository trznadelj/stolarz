// S212: przeliczanie świateł nie blokuje strony głównej — time-slicing (planer), kolejka map cieni, generatory.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import { runPlan, runGenerator, createPlan, LIGHT_SLICE_BUDGET } from '../../public/js/light-schedule.js';
import { withLightBusy, isLightBusyActive, __resetLightBusyForTests } from '../../public/js/light-busy.js';
import { hideBusy, isBusyVisible } from '../../public/js/busy.js';

const APP_SRC = await readFile(new URL('../../public/app.js', import.meta.url), 'utf8');
const SCENE_SRC = await readFile(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const LIGHT_SRC = await readFile(new URL('../../public/js/light-busy.js', import.meta.url), 'utf8');

// --- minimalny fake DOM dla busy.js ---
function makeStub(id) {
  const cls = new Set();
  const el = {
    id: id || '', textContent: '', style: {}, attrs: {}, children: [],
    setAttribute(k, v) { this.attrs[k] = String(v); },
    removeAttribute(k) { delete this.attrs[k]; },
    appendChild(c) { this.children.push(c); return c; },
    querySelector() { return null; }
  };
  el.classList = {
    add(...c) { c.forEach((x) => cls.add(x)); },
    remove(...c) { c.forEach((x) => cls.delete(x)); },
    toggle(c, on) { if (on === undefined) on = !cls.has(c); if (on) cls.add(c); else cls.delete(c); return on; },
    contains(c) { return cls.has(c); }
  };
  return el;
}
function installFakeDom() {
  const body = { children: [], appendChild(el) { this.children.push(el); if (el) el.parentNode = this; return el; }, removeChild() {}, contains(el) { return this.children.includes(el); } };
  globalThis.document.body = body;
  globalThis.document.createElement = () => {
    const el = makeStub('');
    let inner = '';
    Object.defineProperty(el, 'innerHTML', { get() { return inner; }, set(v) {
      inner = String(v);
      const map = {};
      for (const m of inner.matchAll(/id="([^"]+)"/g)) map['#' + m[1]] = makeStub(m[1]);
      el._q = map;
    } });
    el.querySelector = (sel) => (el._q && el._q[sel]) || makeStub('dummy');
    return el;
  };
  return body;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitUntil(cond, timeout = 2500) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > timeout) throw new Error('waitUntil timeout');
    await sleep(5);
  }
}

test('S212 planer: dzieli pracę na porcje wg budżetu (żadna porcja nie przekracza budżetu)', async () => {
  let clock = 1000;
  const now = () => clock;
  const slices = [];
  let cur = 0;
  const ran = [];
  const steps = [];
  for (let i = 0; i < 10; i++) {
    steps.push({ label: 's' + i, run() { clock += 5; cur++; ran.push(i); } });
  }
  const res = await runPlan(steps, {
    budget: 8, now,
    schedule: async () => { slices.push(cur); cur = 0; }
  });
  assert.equal(res.cancelled, false);
  assert.equal(res.completed, 10);
  assert.deepEqual(ran, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 'kolejność kroków zachowana');
  assert.ok(slices.length >= 4, 'kilka porcji (yield między nimi): ' + slices.length);
  for (const n of slices) assert.ok(n * 5 <= 8 + 5, 'porcja ~ budżet 8 ms, kroków: ' + n);
  assert.ok(LIGHT_SLICE_BUDGET >= 4 && LIGHT_SLICE_BUDGET <= 12, 'budżet 4–12 ms');
});

test('S212 planer: anulowanie zatrzymuje dalsze kroki (poprzednie zadanie przerwane)', async () => {
  let clock = 0, i = 0;
  const ran = [];
  const steps = [];
  for (let k = 0; k < 20; k++) steps.push(() => { ran.push(k); clock += 3; });
  const res = await runPlan(steps, {
    budget: 6, now: () => clock,
    schedule: async () => {},
    isCancelled: () => i++ >= 3
  });
  assert.equal(res.cancelled, true);
  assert.ok(ran.length < 20, 'przerwano przed końcem: ' + ran.length);
  assert.deepEqual(ran, ran.map((_, idx) => idx), 'wykonane kroki są spójnym prefiksem');
});

test('S212 generator: budżet między yieldami, anulowanie woła return()', async () => {
  let clock = 0, schedules = 0;
  let ret = false;
  function* gen() {
    try {
      for (let i = 0; i < 6; i++) { clock += 5; yield i; }
    } finally { ret = true; }
  }
  const res = await runGenerator(gen(), { budget: 8, now: () => clock, schedule: async () => { schedules++; } });
  assert.equal(res.cancelled, false);
  assert.equal(res.units, 6);
  assert.ok(schedules >= 2, 'yield między porcjami: ' + schedules);

  let clock2 = 0, allow = true;
  function* gen2() { try { for (let i = 0; i < 100; i++) { clock2 += 36; yield i; } } finally { ret = true; } }
  ret = false;
  const r2 = await runGenerator(gen2(), { budget: 8, now: () => clock2, schedule: async () => { allow = false; }, isCancelled: () => !allow });
  assert.equal(r2.cancelled, true);
  assert.ok(r2.units < 100, 'przerwano generator: ' + r2.units);
  assert.equal(ret, true, 'return() wywołane przy anulowaniu (finally)');
});

test('S212 withLightBusy: generator w porcjach — UI żyje (timer między porcjami), overlay znika na końcu', async () => {
  installFakeDom();
  __resetLightBusyForTests();
  hideBusy();
  let done = false, sawTickBeforeDone = false, chunks = 0;
  const t0 = Date.now();
  withLightBusy(() => (function* () {
    for (let i = 0; i < 8; i++) {
      const s = Date.now(); while (Date.now() - s < 4) { /* 4 ms pracy */ }
      chunks++;
      yield;
    }
    done = true;
  })(), { key: 'gen', heavy: true, budget: 8 });
  setTimeout(() => { if (!done) sawTickBeforeDone = true; }, 6);
  await waitUntil(() => done && !isLightBusyActive(), 3000);
  const total = Date.now() - t0;
  assert.equal(done, true);
  assert.equal(chunks, 8, 'wszystkie porcje wykonane');
  assert.ok(sawTickBeforeDone || total > 30, 'przeglądarka dostała sterowanie między porcjami');
  await sleep(20);
  assert.equal(isBusyVisible(), false, 'overlay ukryty po zakończeniu');
  assert.equal(globalThis.window.__busy.visible, false);
});

test('S212 withLightBusy: nowe zadanie anuluje poprzednie (stare nie dokańcza, overlay zostaje do końca nowego)', async () => {
  installFakeDom();
  __resetLightBusyForTests();
  hideBusy();
  let aRuns = 0, bDone = false, aFinished = false;
  withLightBusy(() => (function* () {
    try { for (let i = 0; i < 40; i++) { aRuns++; yield; } } finally { aFinished = true; }
  })(), { key: 'a', heavy: true, budget: 0 });
  await waitUntil(() => aRuns > 0, 2000); // pozwól A wystartować
  withLightBusy(() => (function* () {
    for (let i = 0; i < 4; i++) { yield; }
    bDone = true;
  })(), { key: 'b', heavy: true, budget: 1 });
  await waitUntil(() => bDone && !isLightBusyActive(), 3000);
  await sleep(30);
  assert.equal(bDone, true, 'nowe zadanie dokończone');
  assert.ok(aRuns < 40, 'poprzednie zadanie przerwane (porcje: ' + aRuns + ')');
  assert.equal(aFinished, true, 'generator poprzedniego zadania zamknięty (finally)');
  assert.equal(isBusyVisible(), false, 'overlay ukryty po nowym zadaniu');
});

test('S212 źródła: scene.js ma wersje generatorowe (porcje) i kolejkę map cieni per światło', () => {
  for (const name of ['updateSunSteps', 'updateDaylightSteps', 'updateNightLightsSteps', 'buildSceneSteps', 'applyLampBrightnessSteps', 'setLampBrightnessSteps', 'updateRoomSteps']) {
    assert.match(SCENE_SRC, new RegExp('function\\* ' + name + '\\([^)]*\\)'), 'generator ' + name);
  }
  assert.match(SCENE_SRC, /export function buildScene\(\) \{\n  for \(const _ of buildSceneSteps\(\)\)/, 'buildScene synchroniczny drainuje generator (zgodność)');
  assert.match(SCENE_SRC, /export function updateSun\(\) \{\n  for \(const _ of updateSunSteps\(\)\)/, 'updateSun drainuje generator');
  assert.match(SCENE_SRC, /export function updateNightLights\(\) \{\n  for \(const _ of updateNightLightsSteps\(\)\)/, 'updateNightLights drainuje generator');
  // kolejka cieni
  assert.match(SCENE_SRC, /export function pumpShadowQueue\(\)/);
  assert.match(SCENE_SRC, /function collectShadowLights\(\)/);
  assert.match(SCENE_SRC, /light\.shadow\.needsUpdate = true;\n    renderer\.shadowMap\.needsUpdate = true;\n    done\+\+;\n    break; \/\/ 1 światło na klatkę/);
  assert.match(SCENE_SRC, /o\.shadow\.autoUpdate !== false\) o\.shadow\.autoUpdate = false;/, 'per-light shadow.autoUpdate=false');
  assert.match(SCENE_SRC, /pumpShadowQueue\(\); \/\/ S212/, 'renderFrame woła pumpShadowQueue');
  const mark = SCENE_SRC.slice(SCENE_SRC.indexOf('export function markShadowsDirty()'), SCENE_SRC.indexOf('function collectShadowLights()'));
  assert.ok(mark.includes('fastRender') && mark.includes('shadowDirtyAll = true'), 'markShadowsDirty kolejkuje i respektuje tryb Szybki/HDRI');
  assert.ok(!/renderer\.shadowMap\.needsUpdate = true/.test(mark), 'markShadowsDirty nie zleca wszystkich map cieni naraz');
  // porcje: yield w pętlach
  assert.match(SCENE_SRC, /if \(\(i & 3\) === 3\) yield; \/\/ porcja: 4 elementy/);
  assert.match(SCENE_SRC, /g\.add\(pl\);\n    yield; \/\/ porcja: 1 lampa/);
  // tryb Szybki / raytrace / foto bez regresji
  assert.match(SCENE_SRC, /function\* updateNightLightsSteps\(\) \{\n  if \(typeof fastRender !== 'undefined' && fastRender\) \{/);
  assert.match(SCENE_SRC, /if \(raytrace\.isActive && raytrace\.isActive\(\)\) return 0;/, 'pumpShadowQueue pomija raytrace');
  assert.match(APP_SRC, /withLightBusy\(\(\) => scene\.updateSunSteps\(\), \{ key: 'sun', heavy: true, debounce: o\.debounce \|\| 0 \}\)/, 'applySun używa porcji');
  assert.match(APP_SRC, /scene\.setLampBrightnessSteps\(factor\)/, 'suwak lampek używa porcji');
  assert.match(LIGHT_SRC, /runGenerator\(ret, \{/, 'withLightBusy obsługuje generator');
  assert.match(LIGHT_SRC, /isCancelled: \(\) => my !== seq/, 'anulowanie przez seq');
});
