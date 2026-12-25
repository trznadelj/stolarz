#!/usr/bin/env node
// S201: Auto-discovery testów Node — nowy test to po prostu plik scripts/tests/*.test.mjs.
// Nie trzeba dopisywać go ręcznie do package.json.
//
// Użycie:
//   node scripts/run-tests.mjs --fast     # lekkie testy (czysta logika) — npm test
//   node scripts/run-tests.mjs --batch    # wszystkie pliki testów — npm run test:batch
//   node scripts/run-tests.mjs --list     # wypisz pliki, które zostałyby uruchomione
//
// Test wymagający przeglądarki (Chrome/puppeteer) oznacz w pierwszych linijkach komentarzem
//   // @browser
// a zostanie automatycznie pominięty w trybie --fast.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const TESTS_DIR = path.join(HERE, 'tests');

// Pliki wymagające Chrome/three.js/serwera/sieci lub zbyt wolne do trybu fast.
// Nowe testy NIE trafiają tutaj — są automatycznie wliczane do fast, chyba że mają znacznik @browser.
export const SKIP_FAST = Object.freeze([
  // przeglądarka / headless Chrome
  'vr-frame.test.mjs',
  // three.js / render / modele / serwer / sieć
  'ctx-menu.test.mjs', 'decorations.test.mjs', 'drag-height.test.mjs', 'drag-perf.test.mjs',
  'drc.test.mjs', 'eval.test.mjs', 'fitting-skus.test.mjs', 'geometry-sofa.test.mjs',
  'gltf-export.test.mjs', 'gltf.test.mjs', 'https.test.mjs', 'kitchen-undo.test.mjs',
  'lamp-brightness.test.mjs', 'lift-pose.test.mjs', 'llm-browser.test.mjs', 'mime.test.mjs',
  'module-library.test.mjs', 'obj-export.test.mjs', 'openings.test.mjs', 'pbr-textures.test.mjs',
  'render.test.mjs', 'rooms.test.mjs', 's118-kitchen.test.mjs', 's122-wall-hang-drc.test.mjs',
  's126-cutouts-drawing.test.mjs', 's129-sink-cutout.test.mjs', 's130-kitchen-fast.test.mjs',
  's131-fridge.test.mjs', 's132-install.test.mjs', 's133-catalog.test.mjs',
  's134-handles-catalog.test.mjs', 's139-kitchen-tall-skip.test.mjs', 's140-tall-oven.test.mjs',
  's141-hood-pipes.test.mjs', 's142-kitchen-mobile-preview.test.mjs', 'share-manifest.test.mjs',
  'sinks.test.mjs', 'user-library.test.mjs'
]);

// --browser: tylko pliki z markerem @browser (npm run test:browser).
export const BROWSER_MARK = '@browser';

export function hasBrowserMark(filePath) {
  try {
    const head = readFileSync(filePath, 'utf8').split(/\r?\n/).slice(0, 25).join('\n');
    return head.indexOf(BROWSER_MARK) >= 0;
  } catch (e) { return false; }
}

export function discoverTests(opts) {
  const o = opts || {};
  const dir = o.dir || TESTS_DIR;
  const mode = o.mode === 'batch' ? 'batch' : (o.mode === 'browser' ? 'browser' : 'fast');
  const skip = new Set(SKIP_FAST);
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.test.mjs'))
    .sort()
    .filter((f) => {
      const full = path.join(dir, f);
      if (mode === 'browser') return hasBrowserMark(full);
      if (hasBrowserMark(full)) return false;
      if (mode === 'fast' && skip.has(f)) return false;
      return true;
    });
  return files.map((f) => path.join(dir, f));
}

function main() {
  const args = process.argv.slice(2);
  const mode = args.indexOf('--batch') >= 0 ? 'batch' : (args.indexOf('--browser') >= 0 ? 'browser' : 'fast');
  const files = discoverTests({ mode });
  if (args.indexOf('--list') >= 0) {
    files.forEach((f) => console.log(path.relative(ROOT, f).replace(/\\/g, '/')));
    console.log('#' + files.length + ' (' + mode + ')');
    return 0;
  }
  if (!files.length) {
    console.error('run-tests: brak plików testów w scripts/tests/*.test.mjs');
    return 1;
  }
  const nodeArgs = ['--import', './scripts/tests/register-loader.mjs', '--test', '--test-concurrency=4']
    .concat(files.map((f) => path.relative(ROOT, f).replace(/\\/g, '/')));
  console.log('run-tests: ' + mode + ' — ' + files.length + ' plików testów');
  const res = spawnSync(process.execPath, nodeArgs, { cwd: ROOT, stdio: 'inherit' });
  if (res.error) { console.error(res.error.message); return 1; }
  return typeof res.status === 'number' ? res.status : 1;
}

const invokedDirectly = process.argv[1] && existsSync(process.argv[1]) &&
  pathToFileURL(process.argv[1]).href === import.meta.url;
if (invokedDirectly) process.exit(main());
