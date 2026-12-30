import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('S529: gen-sw — minimalny precache (szkielet), bez modeli/hdri/vendor/js, paczki po 4', () => {
  const g = read('scripts/gen-sw.mjs');
  assert.match(g, /PRECACHE_ONLY/);
  const sw = read('public/sw.js');
  const i = sw.indexOf('const SHELL = [');
  const arr = sw.slice(i, sw.indexOf('];', i));
  const items = [...arr.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(items.length > 5 && items.length < 450, 'SHELL: szkielet + moduly JS, jest ' + items.length);
  let bytes = 0;
  for (const it of items) { const p = path.join(ROOT, 'public', it.replace(/^\.\//, '').replace(/\/$/, 'index.html')); try { bytes += fs.statSync(p).size; } catch (e) {} }
  assert.ok(bytes < 12 * 1024 * 1024, 'precache < 12 MB (jest ' + Math.round(bytes / 1024) + ' KB)');
  for (const need of ['./index.html', './app.js', './style.css', './manifest.json', './robots.txt', './sitemap.xml', './og-image.png', './kuchnia-na-wymiar.html', './szafka-do-wneki.html', './assembly.html']) {
    assert.ok(items.includes(need), 'SHELL bez ' + need);
  }
  for (const bad of ['./hdri/', './porownanie/', './share/']) {
    assert.ok(!items.some((it) => it.startsWith(bad)), 'SHELL nie powinien precache-owac ' + bad);
  }
  assert.ok(!items.includes('./vendor/three/three.module.js'), 'bez ciezugiego three.module.js w precache');
  assert.ok(items.includes('./js/scene.js') && items.includes('./js/store.js'), 'moduly JS w precache');
  assert.match(sw, /i \+= 4/, 'instalacja w paczkach po 4');
  assert.match(sw, /try \{ await c\.addAll\(SHELL\.slice\(i, i \+ 4\)\); \} catch/, 'addAll z try/catch (brak petli retry)');
});

test('S529: TV bez Service Workera — skip rejestracji, unregister + czyszczenie cache', () => {
  const app = read('public/app.js');
  assert.match(app, /if \('serviceWorker' in navigator && !TV_MODE\) navigator\.serviceWorker\.register/);
  assert.match(app, /TV_MODE && 'serviceWorker' in navigator/);
  assert.match(app, /r\.unregister\(\)/);
  assert.match(app, /caches\.keys\(\)/);
  assert.match(app, /caches\.delete\(k\)/);
});

test('S529: diagnostyka startu — liczniki boot/initThree/buildScene, fetch max 4, overlay ?debug', () => {
  const diag = read('public/js/tv-boot-diag.js');
  assert.match(diag, /__stolarzBootStats/);
  assert.match(diag, /const MAX = 4/);
  assert.match(diag, /tv-boot-diag/);
  assert.match(diag, /window\.fetch = function/);
  assert.match(diag, /tvdiag/);
  const app = read('public/app.js');
  assert.match(app, /installTvBootDiag\(\{ tvMode: TV_MODE/);
  assert.match(app, /__stolarzBootStarted/);
  const scene = read('public/js/scene.js');
  assert.match(scene, /__stolarzInitThreeDone/);
  assert.match(scene, /__lastBuildSceneAt/);
  assert.match(scene, /classList\.contains\('tv-mode'\)/);
});

test('S529: tv-mode — start z ekranu wyboru (bez auto-startu 3D) i blokada podwojnego ladowania', () => {
  const demos = read('public/js/app-demos.js');
  assert.match(demos, /const tvInitial = 'home';/);
  assert.match(demos, /tvLoadExample\._busyUntil/);
  const share = read('public/js/app-share.js');
  assert.match(share, /if \(ctx\.TV_MODE\) return false;/);
  assert.ok(read('public/js/scene.js').split('\n').length < 5100, 'scene.js < 5100 linii');
  assert.ok(read('public/app.js').split('\n').length < 5400, 'app.js < 5400 linii');
});
