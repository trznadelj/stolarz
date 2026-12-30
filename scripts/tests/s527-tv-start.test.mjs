import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('S527: TV ultra-light (DPR 1, bez AA/cieni) — S528 w scene.js, normalny tryb bez zmian', () => {
  const s = read('public/js/scene.js');
  assert.match(s, /export function isTvUltraLight\(\)/);
  assert.match(s, /if \(tvLight\) \{ q\.dpr = 1; q\.msaa = 0; q\.ssao = false; q\.fxaa = false; q\.shadowSize = 0; \}/);
  assert.ok(s.split('\n').length < 5100, 'scene.js < 5100 linii');
});

test('S527: index.html — modulepreload ciezkich modulow startowych', () => {
  const h = read('public/index.html');
  for (const f of ['app.js', 'vendor/three/three.module.js', 'js/scene.js', 'js/store.js', 'js/i18n.js', 'js/templates.js', 'js/materials.js', 'js/rooms-data.js', 'js/kitchen.js']) { // S543: props.js usuniety z modulepreload (lazy)
    assert.ok(h.includes('<link rel="modulepreload" href="' + f + '">'), 'brak modulepreload ' + f);
  }
  assert.ok(h.includes('<script type="module" src="app.js">'), 'entry module bez zmian');
});

test('S527: perf-probe --tv dopina tv=1 do URL (pomiar trybu TV)', () => {
  const p = read('scripts/perf-probe.mjs');
  assert.match(p, /--tv/);
  assert.match(p, /\+ 'tv=1'/);
});
