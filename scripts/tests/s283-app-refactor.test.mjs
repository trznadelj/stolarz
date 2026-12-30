// S283: refaktor public/app.js — faza 2 (kolejne bezpieczne kawalki -> public/js/*.js, 1:1).
// Straznik: nowe moduly istnieja i eksportuja przeniesione funkcje, app.js je importuje,
// stare definicje zniknely z app.js, a app.js jest ponizej progu 6000 linii.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const exists = (p) => fs.existsSync(new URL('../../' + p, import.meta.url));
const APP = readAppSrc();

const MODULES = [
  {
    file: 'public/js/ui-controls.js',
    exports: ['showHelp', 'parseKV', 'AXIS_MODES', 'applyAxisLockUI', 'applyViewUI', 'applyGridUI', 'applyLayerUI', 'tf', 'stripQuotesLocal'],
    imports: ["import { showHelp, parseKV, AXIS_MODES, applyAxisLockUI, applyViewUI, applyGridUI, applyLayerUI, tf, stripQuotesLocal } from './js/ui-controls.js';"]
  },
  {
    file: 'public/js/clipboard.js',
    exports: ['createClipboard'],
    imports: ["import { createClipboard } from './js/clipboard.js';"]
  },
  {
    file: 'public/js/connections.js',
    exports: ['createConnections'],
    imports: ["import { createConnections } from './js/connections.js';"]
  },
  {
    file: 'public/js/element-actions.js',
    exports: ['createElementActions'],
    imports: ["import { createElementActions } from './js/element-actions.js';"]
  },
  {
    file: 'public/js/draft.js',
    exports: ['createDraft'],
    imports: ["import { createDraft } from './js/draft.js';"]
  },
  {
    file: 'public/js/status-ui.js',
    exports: ['syncLampBrightnessUI', 'syncCeilingLightUI', 'updateSideBadges'],
    imports: ["import { syncLampBrightnessUI, syncCeilingLightUI, updateSideBadges } from './js/status-ui.js';"]
  },
  {
    file: 'public/js/sel-toolbar.js',
    exports: ['updateSelToolbar'],
    imports: ["import { updateSelToolbar } from './js/sel-toolbar.js';"]
  },
  {
    file: 'public/js/ai-selection.js',
    exports: ['selectionMoveIds', 'translateSelection', 'rotateSelectionBy', 'elementBoxFor', 'boxForIds', 'collectSceneBoxes', 'currentVisualFacingDeg', 'selectTargetByQuery'],
    imports: ["import { selectionMoveIds, translateSelection, rotateSelectionBy, elementBoxFor, boxForIds, collectSceneBoxes, currentVisualFacingDeg, selectTargetByQuery } from './js/ai-selection.js';"]
  },
  // S327 (faza 3): linia komend, biblioteka/zaznaczanie i menu kontekstowe.
  {
    file: 'public/js/app-command.js',
    exports: ['createRunCommand'],
    imports: ["import { createRunCommand } from './js/app-command.js';"]
  },
  {
    file: 'public/js/app-library.js',
    exports: ['createLibraryUI', 'selectAll'],
    imports: ["import { createLibraryUI, selectAll } from './js/app-library.js';"]
  },
  {
    file: 'public/js/app-ai-chat.js',
    exports: ['createAiChat'],
    imports: ["import { createAiChat } from './js/app-ai-chat.js';"]
  }
];

test('S283: moduly wyciete z app.js istnieja i eksportuja przeniesione funkcje', () => {
  for (const m of MODULES) {
    assert.ok(exists(m.file), 'brak pliku ' + m.file);
    const src = read(m.file);
    for (const name of m.exports) {
      const re = new RegExp('export\\s+(?:async\\s+)?(?:function|const|let|class)\\s+' + name + '\\b|export\\s*\\{[^}]*\\b' + name + '\\b');
      assert.match(src, re, m.file + ': eksport ' + name);
    }
  }
});

test('S283: app.js importuje nowe moduly', () => {
  for (const m of MODULES) {
    for (const imp of m.imports) {
      assert.ok(APP.includes(imp), 'app.js: brak importu ' + imp);
    }
  }
});

test('S283: stare definicje zniknely z app.js (brak duplikatow)', () => {
  for (const fn of ['showHelp', 'parseKV', 'applyAxisLockUI', 'applyViewUI', 'applyGridUI', 'applyLayerUI', 'tf', 'stripQuotesLocal', 'captureSelection', 'pasteSelection', 'copySelection', 'pasteSelectionAction', 'duplicateSelected', 'cloneInPlace', 'collectSceneClone', 'groupSelected', 'connectSelected', 'doConnect', 'touching', 'connectionsBetween', 'deleteSelected', 'removeConnectionsFor', 'ungroup', 'deleteAssembly', 'deleteGroupAll', 'detachAssembly', 'addHardware', 'refreshDraftButton', 'saveDraftSoon', 'renderDraftHistory', 'syncLampBrightnessUI', 'syncCeilingLightUI', 'updateSideBadges', 'updateSelToolbar', 'selectionMoveIds', 'translateSelection', 'rotateSelectionBy', 'elementBoxFor', 'boxForIds', 'collectSceneBoxes', 'currentVisualFacingDeg', 'selectTargetByQuery']) {
    assert.ok(!new RegExp('function\\s+' + fn + '\\s*\\(').test(APP), 'app.js nie definiuje juz function ' + fn + '()');
  }
  assert.ok(!APP.includes('let clipboard ='), 'app.js nie trzyma juz stanu schowka');
  assert.ok(!APP.includes('let draftTimer ='), 'app.js nie trzyma juz timera szkicu');
  assert.ok(!APP.includes('const AXIS_MODES ='), 'app.js nie trzyma juz AXIS_MODES');
  assert.ok(!APP.includes('const VIEW_ICONS ='), 'app.js nie trzyma juz VIEW_ICONS');
});

test('S283: app.js spadl ponizej 6000 linii po fazie 2', () => {
  const lines = APP.split(/\r?\n/).length;
  assert.ok(lines < 6000, 'app.js ma ' + lines + ' linii (prog < 6000)');
});

// S327 (faza 3): runCommand, renderLibrary/selectAll i menu kontekstowe przeniesione do public/js/app-*.js.
test('S327: stare definicje z fazy 3 zniknely z app.js (brak duplikatow)', () => {
  for (const fn of ['runCommand', 'renderLibrary', 'selectAll', 'runNlCommand', 'executeIntent', 'appendAiMessage', 'updateAiMessage', 'buildAiDebugEl', 'renderAiDebug', 'aiHistoryForPrompt', 'currentSelectionTargetQuery', 'updateAiContextAfterIntent']) {
    assert.ok(!new RegExp('function\\s+' + fn + '\\s*\\(').test(APP), 'app.js nie definiuje juz function ' + fn + '()');
  }
  assert.ok(!APP.includes('let libraryCategory ='), 'app.js nie trzyma juz stanu biblioteki modulow');
});

test('S327: app.js spadl ponizej 5400 linii po fazie 3', () => {
  const lines = APP.split(/\r?\n/).length;
  assert.ok(lines < 5400, 'app.js ma ' + lines + ' linii (prog < 5400, faza 3)');
});
