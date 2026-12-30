// S281: refaktor public/app.js — faza 1 (bezpieczne wycinanie modulow lisciowych).
// Straznik: nowe moduly istnieja i eksportuja przeniesione funkcje, app.js je importuje,
// a stare definicje zniknely z app.js. Dodatkowo app.js jest ponizej progu linii.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const exists = (p) => fs.existsSync(new URL('../../' + p, import.meta.url));
const APP = readAppSrc();

const MODULES = [
  {
    file: 'public/js/sun-date.js',
    exports: ['DAYS_IN_MONTH', 'dayOfYear', 'monthDayFromDoY', 'fillSunDays', 'populateSunDate'],
    imports: ["import { dayOfYear, fillSunDays, populateSunDate } from './js/sun-date.js';"]
  },
  {
    file: 'public/js/render-post.js',
    exports: ['RENDER_POST_KEY', 'RENDER_POST_DEFAULTS', 'clampRenderNum', 'renderPostFields', 'updateRenderPostOutputs', 'collectRenderPost', 'saveRenderPost', 'applyRenderPost', 'initRenderPost'],
    imports: ["import { collectRenderPost, initRenderPost } from './js/render-post.js';"]
  },
  {
    file: 'public/js/capture-tools.js',
    exports: ['bytesToBase64', 'downloadPngBase64', 'openTechDraw', 'saveShotPNG', 'toggleStats', 'statsTick'],
    imports: ["import { bytesToBase64, downloadPngBase64, openTechDraw, saveShotPNG, toggleStats, statsTick } from './js/capture-tools.js';"]
  },
  {
    file: 'public/js/ai-panel.js',
    exports: ['createAiPanel'],
    imports: ["import { createAiPanel } from './js/ai-panel.js';"]
  },
  {
    file: 'public/js/ai-designer-glue.js',
    exports: ['createAiDesignerGlue'],
    imports: ["import { createAiDesignerGlue } from './js/ai-designer-glue.js';"]
  }
];

test('S281: moduly wyciete z app.js istnieja i eksportuja przeniesione funkcje', () => {
  for (const m of MODULES) {
    assert.ok(exists(m.file), 'brak pliku ' + m.file);
    const src = read(m.file);
    for (const name of m.exports) {
      const re = new RegExp('export\\s+(?:async\\s+)?(?:function|const|let|class)\\s+' + name + '\\b|export\\s*\\{[^}]*\\b' + name + '\\b');
      assert.match(src, re, m.file + ': eksport ' + name);
    }
  }
});

test('S281: app.js importuje nowe moduly', () => {
  for (const m of MODULES) {
    for (const imp of m.imports) {
      assert.ok(APP.includes(imp), 'app.js: brak importu ' + imp);
    }
  }
});

test('S281: stare definicje zniknely z app.js (brak duplikatow)', () => {
  for (const fn of ['bytesToBase64', 'downloadPngBase64', 'openTechDraw', 'saveShotPNG', 'toggleStats', 'statsTick', 'initAiAssistant', 'dayOfYear', 'monthDayFromDoY', 'fillSunDays', 'populateSunDate', 'clampRenderNum', 'renderPostFields', 'collectRenderPost', 'applyRenderPost', 'initRenderPost', 'bindPhotoQuote', 'bindAiDesigner', 'applyAiDesign']) {
    assert.ok(!new RegExp('function\\s+' + fn + '\\s*\\(').test(APP), 'app.js nie definiuje juz function ' + fn + '()');
  }
  assert.ok(!APP.includes('let photoQuote ='), 'app.js nie trzyma juz stanu lazy photo-quote');
  assert.ok(!APP.includes('let aiDesigner ='), 'app.js nie trzyma juz stanu lazy ai-designer');
  assert.ok(!APP.includes('let aiPanelBound'), 'app.js nie trzyma juz aiPanelBound');
});

test('S281: app.js spadl ponizej progu linii po fazie 1', () => {
  const lines = APP.split(/\r?\n/).length;
  assert.ok(lines < 6800, 'app.js ma ' + lines + ' linii (prog < 6800)');
});
