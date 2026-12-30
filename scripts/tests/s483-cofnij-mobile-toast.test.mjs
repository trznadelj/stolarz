// S483: (1) stały przycisk „Cofnij” na telefonie (48 px, lewy dolny róg, sync z #btn-undo) + toast z akcją „Cofnij”
// zamiast okna confirm przy usuwaniu zestawu/mebla (bezpieczne — pushUndo przed usunięciem).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as undoBar from '../../public/js/undo-bar.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = read('public/app.js');
const STORE = read('public/js/store.js');
const EA = read('public/js/element-actions.js');
const CSS = read('public/style.css');
const S483 = CSS.slice(CSS.indexOf('/* === S483:'));

test('S483 (1): stały przycisk #undo-fab w index.html — telefon, 48 px, disabled na start, i18n', () => {
  const m = HTML.match(/<button id="undo-fab"[^>]*>/);
  assert.ok(m, 'przycisk w DOM');
  assert.match(m[0], /class="undo-fab mobile-only"/, 'tylko telefon');
  assert.match(m[0], /type="button"/);
  assert.match(m[0], /aria-label="Cofnij"/);
  assert.match(m[0], /data-i18n-aria-label="undo\.btn"/);
  assert.match(m[0], /disabled/, 'domyślnie nieaktywny (brak historii)');
  const html = HTML.slice(HTML.indexOf('id="undo-fab"'), HTML.indexOf('id="readonly-banner"'));
  assert.ok(html.includes('data-i18n="undo.short"'), 'etykieta Cofnij');
});

test('S483 (2): #undo-fab jest zsynchronizowany z #btn-undo (disabled/title) i cofa tak samo (appUndo)', () => {
  assert.ok(STORE.includes("const bf = $('undo-fab'); if (bf && bu) { bf.disabled = !!bu.disabled;"), 'store.js: sync disabled w updateUndoButtons');
  assert.ok(STORE.includes('bf.title = bu.title'), 'store.js: sync title/aria');
  assert.ok(APP.includes("$('undo-fab').onclick = appUndo"), 'app.js: klik = appUndo (ta sama funkcja co #btn-undo)');
  assert.ok(APP.includes("$('btn-undo').onclick = appUndo"), '#btn-undo bez zmian');
});

test('S483 (3): deleteAssembly / deleteGroupAll bez confirm() — usuwają od razu i pokazują toast z „Cofnij”', () => {
  assert.ok(!/if \(!confirm\(/.test(EA), 'brak confirm() w element-actions.js');
  for (const fn of ['deleteAssembly', 'deleteGroupAll']) {
    const i = EA.indexOf('function ' + fn + '(');
    assert.ok(i > 0, fn + ' istnieje');
    const block = EA.slice(i, EA.indexOf('\n  }', i) + 4);
    assert.ok(block.includes('store.pushUndo()'), fn + ': pushUndo przed usunięciem (można cofnąć)');
    assert.ok(block.includes("onUndoToast(i18n.t('undo.deleted')"), fn + ': toast z akcją Cofnij');
    assert.ok(block.indexOf('store.pushUndo()') < block.indexOf("onUndoToast("), fn + ': kolejność pushUndo → toast');
  }
  assert.ok(EA.includes('const onUndoToast = (ctx && ctx.onUndoToast) || onToast;'), 'ctx.onUndoToast z fallbackiem na onToast');
  assert.ok(APP.includes('onUndoToast: (msg) => {') && APP.includes("showUndoToastBar(document, { message: msg, undoLabel: i18n.t('undo.undo')"), 'app.js podaje onUndoToast (toast z Cofnij)');
  assert.ok(APP.includes("const ub = document.getElementById('btn-undo'); if (ub && !ub.disabled) ub.click();"), 'Cofnij w toaście woła undo');
});

test('S483 (4): logika bindUndoFab — disabled blokuje klik, sync ustawia stan i etykietę', () => {
  const el = { disabled: true, title: '', attrs: {}, _h: null, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, fn) { this._h = fn; } };
  let calls = 0;
  const ctrl = undoBar.bindUndoFab({ getElementById: (id) => (id === 'undo-fab' ? el : null) }, () => { calls++; });
  assert.equal(el.disabled, true);
  el._h();
  assert.equal(calls, 0, 'disabled → klik nic nie robi');
  ctrl.sync(true, 'Cofnij: Usunięcie');
  assert.equal(el.disabled, false, 'sync(true) włącza');
  assert.equal(el.title, 'Cofnij: Usunięcie');
  assert.equal(el.attrs['aria-label'], 'Cofnij: Usunięcie');
  el._h();
  assert.equal(calls, 1, 'klik woła onUndo (appUndo)');
  ctrl.sync(false);
  el._h();
  assert.equal(calls, 1, 'po sync(false) znów nieaktywny');
  const none = undoBar.bindUndoFab({ getElementById: () => null }, () => {});
  assert.equal(typeof none.sync, 'function');
});

test('S483 (5): showUndoToast — toast z tekstem i przyciskiem „Cofnij”, klik cofa i chowa, auto-hide', async () => {
  const mk = (id) => {
    const cls = new Set(id === 'toast' ? ['toast', 'hidden'] : []);
    const h = {};
    return {
      id, children: [], _text: '', _h: h,
      classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) },
      setAttribute() {},
      addEventListener(t, fn) { h[t] = fn; },
      appendChild(c) { this.children.push(c); return c; },
      get textContent() { return this._text; }, set textContent(v) { this._text = String(v); this.children.length = 0; }
    };
  };
  const toast = mk('toast');
  const doc = { getElementById: (id) => (id === 'toast' ? toast : null), createElement: (tag) => mk(tag) };
  let undone = 0;
  const ok = undoBar.showUndoToast(doc, { message: 'Usunięto: Zestaw 1', undoLabel: 'Cofnij', onUndo: () => { undone++; }, timeoutMs: 5000 });
  assert.equal(ok, true);
  assert.equal(toast.classList.contains('hidden'), false, 'toast widoczny');
  assert.ok(toast.classList.contains('toast-undo'), 'klasa toast-undo');
  const msg = toast.children.find((c) => c.className === 'toast-msg');
  const btn = toast.children.find((c) => c.id === 'toast-undo');
  assert.ok(msg && msg.textContent === 'Usunięto: Zestaw 1', 'treść komunikatu');
  assert.ok(btn && btn.textContent === 'Cofnij', 'przycisk Cofnij w toaście');
  btn._h.click();
  assert.equal(undone, 1, 'klik Cofnij woła onUndo (undo)');
  assert.equal(toast.classList.contains('hidden'), true, 'po kliku toast znika');
  // auto-hide po timeout
  const ok2 = undoBar.showUndoToast(doc, { message: 'x', undoLabel: 'Cofnij', onUndo: () => {}, timeoutMs: 15 });
  assert.equal(ok2, true);
  assert.equal(toast.classList.contains('hidden'), false);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(toast.classList.contains('hidden'), true, 'auto-hide po timeout');
  // brak #toast → false (bez wyjątku)
  assert.equal(undoBar.showUndoToast({ getElementById: () => null }, { message: 'x', undoLabel: 'Cofnij', onUndo: () => {} }), false);
});

test('S483 (6): i18n PL/EN nowych kluczy + parytet', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  i18n.setLang('pl');
  assert.equal(i18n.t('undo.undo'), 'Cofnij');
  assert.equal(i18n.t('undo.short'), 'Cofnij');
  assert.equal(i18n.t('undo.btn'), 'Cofnij');
  assert.equal(i18n.t('undo.deleted').replace('{name}', 'Zestaw 1'), 'Usunięto: Zestaw 1');
  i18n.setLang('en');
  assert.equal(i18n.t('undo.undo'), 'Undo');
  assert.equal(i18n.t('undo.btn'), 'Undo');
  assert.equal(i18n.t('undo.deleted').replace('{name}', 'Set 1'), 'Deleted: Set 1');
  i18n.setLang('pl');
});

test('S483 (7): CSS — #undo-fab 48 px w lewym dolnym rogu (telefon), toast z akcją 44+ px, tylko @media top-level', () => {
  assert.ok(S483.length > 300, 'blok S483 w style.css');
  const mob = S483.slice(S483.indexOf('@media (max-width: 820px)'));
  assert.match(mob, /\.undo-fab\.mobile-only \{[^}]*position:\s*fixed;[^}]*left:\s*calc\(16px/, 'lewy dolny róg');
  assert.match(mob, /\.undo-fab\.mobile-only \{[^}]*min-width:\s*48px;[^}]*height:\s*48px/, '48 px (>=42)');
  assert.match(mob, /body\.cinema \.undo-fab, body\.readonly-mode \.undo-fab/, 'ukryty w kinie/readonly');
  assert.match(S483, /\.toast\.toast-undo \{[^}]*display:\s*flex/, 'toast z akcją = flex');
  assert.match(S483, /\.toast \.toast-undo-btn \{[^}]*min-height:\s*44px/, 'przycisk Cofnij w toaście 44 px');
  assert.match(S483, /\.undo-fab:disabled \{ opacity:/, 'stan disabled');
  const noBraces = S483.replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
  const top = noBraces.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('/*') && !l.startsWith('@media') && l !== '{}');
  assert.deepEqual(top, [], 'tylko @media na najwyższym poziomie S483');
});
