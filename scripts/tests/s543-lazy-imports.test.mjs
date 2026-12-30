import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const APP = read('public/app.js');

test('S543: ciezkie moduly po akcji uzytkownika — dynamiczne importy zamiast statycznych', () => {
  for (const [ns, mod] of [['props', 'props'], ['drc', 'drc'], ['shopping', 'shopping'], ['supplierOrder', 'supplier-order'], ['marketCard', 'market-card'], ['productionPackage', 'production-package'], ['feedback', 'feedback']]) {
    assert.ok(!APP.includes("import * as " + ns + " from './js/" + mod + ".js'"), 'brak statycznego importu ' + mod);
  }
  for (const mod of ['props', 'drc', 'feedback']) assert.ok(APP.includes("import('./js/" + mod + ".js')"), 'dynamiczny import ' + mod);
  for (const mod of ['drc', 'shopping', 'supplier-order', 'market-card', 'production-package']) assert.ok(APP.includes("lazyLoad('./js/" + mod + ".js'"), 'lazyLoad ' + mod);
  assert.ok(!APP.includes("import * as llmBrowser from './js/llm-browser.js'"), 'usuniety nieuzywany import llm-browser');
  // helper: loader (showBusy/hideBusy) + toast bledu (i18n lazy.loadError) + cache
  assert.match(APP, /async function lazyLoad\(rel, label\)/);
  assert.match(APP, /showBusy\(label \|\| i18n\.t\('busy\.loading'\), \{ delay: 150 \}\)/);
  assert.match(APP, /i18n\.t\('lazy\.loadError'\)/);
  assert.match(APP, /hideBusy\(\)/);
  // nakladki sync (props.refreshProps / drc.runDRC) zachowane dla istniejacych wywolan
  assert.match(APP, /const props = \{ refreshProps\(\)/);
  assert.match(APP, /const drc = \{ drcHTML\(\)/);
});

test('S543: handlery leniwych modulow sa async i czekaja na modul', () => {
  assert.match(APP, /\$\('btn-drc'\)\.onclick = async \(\) => \{ const m = await lazyLoad\('\.\/js\/drc\.js'\)/);
  assert.match(APP, /\$\('btn-supplier-order'\)\.onclick = async \(\) =>/);
  assert.match(APP, /const supplierOrder = await lazyLoad\('\.\/js\/supplier-order\.js'\)/);
  assert.match(APP, /const renderShop = async \(\) =>/);
  assert.match(APP, /const shopping = await lazyLoad\('\.\/js\/shopping\.js'\)/);
  assert.match(APP, /const renderMarketCard = async \(\) =>/);
  assert.match(APP, /const marketCard = await lazyLoad\('\.\/js\/market-card\.js'\)/);
  assert.match(APP, /const productionPackage = await lazyLoad\('\.\/js\/production-package\.js'/);
  // feedback dopiero po pierwszej interakcji lub 4 s (afterSplash), drc tylko na zadanie (bez ensureDrc w boot)
  assert.match(APP, /afterSplash\(\(\) => \{[\s\S]{0,500}import\('\.\/js\/feedback\.js'\)/);
  assert.match(APP, /'pointerdown', 'keydown', 'touchstart'/);
  assert.match(APP, /setTimeout\(loadFb, 3000\)/);
  assert.match(APP, /window\.addEventListener\('load', arm, \{ once: true \}\)/);
  assert.ok(!/afterSplash\(\(\) => \{[\s\S]{0,600}ensureDrc\(\);\s*\}\);/.test(APP), 'drc nie laduje sie automatycznie w afterSplash');
  // props: laduje sie dopiero przy zaznaczeniu (statyczny #props-empty wystarcza na starcie)
  assert.match(APP, /const hasSel = !!\(store\.selectedId \|\| store\.selectedFaceId/);
  assert.match(APP, /if \(!hasSel\) return; loadPropsMod\(\);/);
  // quick-cabinet: leniwy w handlerze
  assert.ok(!APP.includes("import { openQuickCabinetDialog } from './js/quick-cabinet.js'"));
  assert.match(APP, /const qc = await lazyLoad\('\.\/js\/quick-cabinet\.js'\)/);
});

test('S543: i18n PL/EN paritet dla lazy.loadError + limity linii', () => {
  const i18n = read('public/js/i18n.js');
  const pl = i18n.includes("'lazy.loadError': 'Nie udało się wczytać modułu — spróbuj ponownie.'");
  const en = i18n.includes("'lazy.loadError': 'Could not load module — try again.'");
  assert.ok(pl && en, 'klucz lazy.loadError w PL i EN');
  assert.ok(APP.split('\n').length < 5400, 'app.js < 5400');
  assert.ok(read('public/js/scene.js').split('\n').length < 5100, 'scene.js < 5100');
  assert.ok(read('public/js/templates.js').split('\n').length < 2400, 'templates.js < 2400');
  assert.ok(read('public/js/appliances.js').split('\n').length < 3150, 'appliances.js < 3150');
  // bez buildu: brak skryptu build w package.json
  const pkg = JSON.parse(read('package.json'));
  assert.ok(!Object.keys(pkg.scripts || {}).some((k) => /build|bundle/.test(k)), 'PWA bez buildu');
});
