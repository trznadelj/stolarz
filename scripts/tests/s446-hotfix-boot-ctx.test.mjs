// S446: hotfix po S440 — moduly wyciete z app.js musza wolac pomocnikow przez ctx.
// Krytyk zlapal P0: app-runtime.js wolalo bindPhotoQuote() bez ctx -> ReferenceError, boot padal.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
test('S446: app-runtime.js — brak wolnych wywolan pomocnikow z app.js (tylko przez ctx.)', () => {
  const RT = read('public/js/app-runtime.js');
  for (const name of ['bindPhotoQuote', 'bindAiDesigner', 'appUndo', 'copySelection', 'pasteSelectionAction', 'deleteSelected', 'duplicateSelected']) {
    const bare = new RegExp('(^|[^.\\w$])' + name + '\\s*\\(', 'm');
    assert.equal(bare.test(RT), false, 'app-runtime.js wola ' + name + ' bez ctx.');
  }
  assert.ok(RT.includes('ctx.bindPhotoQuote && ctx.bindPhotoQuote()'), 'bindPhotoQuote przez ctx z guardem');
  assert.ok(RT.includes('ctx.bindAiDesigner && ctx.bindAiDesigner()'), 'bindAiDesigner przez ctx z guardem');
});
test('S446: app-demos.js — saveDraftSoon przez ctx (takze w opcjach loadRefKitchen)', () => {
  const D = read('public/js/app-demos.js');
  assert.equal(/([^.\w$])saveDraftSoon\s*\(/.test(D), false, 'app-demos.js wola saveDraftSoon bez ctx.');
  assert.ok(D.includes('ctx.saveDraftSoon()'), 'app-demos.js uzywa ctx.saveDraftSoon()');
  assert.ok(D.includes('saveDraftSoon: ctx.saveDraftSoon'), 'opcje loadRefKitchen dostaja ctx.saveDraftSoon');
});
test('S446: app.js przekazuje gettery ctx do bindRuntime/bindDemos', () => {
  const A = read('public/app.js');
  for (const g of ['get appUndo()', 'get bindAiDesigner()', 'get bindPhotoQuote()', 'get copySelection()', 'get deleteSelected()', 'get duplicateSelected()', 'get pasteSelectionAction()', 'get saveDraftSoon()']) {
    assert.ok(A.includes(g + ' { return ' + g.slice(4, -2) + '; }'), 'brak gettera ' + g);
  }
});