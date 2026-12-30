// S490: A11Y — minimalny pakiet: (1) aria-live/role toastu i błędów, (2) focus-trap + Escape w głównych modalach,
// (3) etykiety aria-label dla przycisków ikonowych (.close oraz przyciski z title). Reszta okien bez zmian (A11Y_MODALS_SKIPPED).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as a11y from '../../public/js/modal-a11y.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = read('public/app.js');
const CSS = read('public/style.css');
const S490 = CSS.slice(CSS.indexOf('/* === S490:'));
const SRC = read('public/js/modal-a11y.js');

test('S490 (1): toast i komunikaty błędów mają role/aria-live', () => {
  const toast = HTML.match(/<div id="toast"[^>]*>/);
  assert.ok(toast, '#toast w DOM');
  assert.match(toast[0], /role="status"/);
  assert.match(toast[0], /aria-live="polite"/);
  assert.match(toast[0], /aria-atomic="true"/, 'cały toast czytany w całości');
  assert.match(HTML, /<div id="auth-error"[^>]*role="alert"/, 'błąd logowania: alert');
  assert.match(HTML, /<div id="rn-err"[^>]*role="alert"/, 'błąd nowego pokoju: alert');
  assert.match(HTML, /<div id="order-error"[^>]*role="alert"/, 'błąd formularza zamówienia: alert');
  assert.ok(read('public/js/feedback.js').includes("role: 'alert'"), 'błąd feedbacku: alert');
  assert.ok(HTML.includes('id="save-status" class="save-status" role="status" aria-live="polite"'), 'status zapisu: live');
});

test('S490 (2): wszystkie przyciski zamknięcia .close mają aria-label', () => {
  const lines = HTML.split('\n').filter((l) => l.includes('<button class="close"'));
  assert.ok(lines.length >= 20, 'przyciski .close w HTML: ' + lines.length);
  const missing = lines.filter((l) => !/aria-label=/.test(l.slice(0, l.indexOf('>') + 1)));
  assert.deepEqual(missing.map((l) => l.trim().slice(0, 80)), [], 'brak aria-label w .close');
  const withKey = lines.filter((l) => /data-i18n-aria-label="a11y\.close"/.test(l));
  assert.ok(withKey.length >= 20, 'polskie/angielskie „Zamknij/Close” z i18n (a11y.close): ' + withKey.length);
});

test('S490 (3): lista głównych modali z focus-trapem i lista pominiętych', () => {
  for (const id of ['overlay-templates', 'overlay-rooms', 'overlay-workshop', 'overlay-bom', 'overlay-quick-cabinet', 'overlay-ai-furniture', 'overlay-help', 'overlay-intro']) {
    assert.ok(a11y.A11Y_MODALS.includes(id), 'focus-trap w modalu: ' + id);
  }
  for (const id of ['overlay-kitchen', 'overlay-wardrobe', 'overlay-cabinet', 'overlay-plan', 'overlay-auth', 'overlay-material-picker']) {
    assert.ok(a11y.A11Y_MODALS_SKIPPED.includes(id), 'świadomie pominięty w S490: ' + id);
    assert.ok(HTML.includes('id="' + id + '"'), 'okno istnieje: ' + id);
  }
  // brak duplikatów między listami
  for (const id of a11y.A11Y_MODALS) assert.ok(!a11y.A11Y_MODALS_SKIPPED.includes(id), 'bez nakładania list: ' + id);
  for (const id of a11y.A11Y_MODALS) assert.ok(HTML.includes('id="' + id + '"'), 'modal istnieje w DOM: ' + id);
});

test('S490 (4): trapTabIndex — Tab/Shift+Tab zawijają w kółko', () => {
  assert.equal(a11y.trapTabIndex(0, 3, false), 1);
  assert.equal(a11y.trapTabIndex(2, 3, false), 0, 'Tab z ostatniego → pierwszy');
  assert.equal(a11y.trapTabIndex(0, 3, true), 2, 'Shift+Tab z pierwszego → ostatni');
  assert.equal(a11y.trapTabIndex(1, 3, true), 0);
  assert.equal(a11y.trapTabIndex(-1, 4, false), 0, 'fokus poza modalem → pierwszy');
  assert.equal(a11y.trapTabIndex(-1, 4, true), 3, 'fokus poza modalem (Shift+Tab) → ostatni');
  assert.equal(a11y.trapTabIndex(0, 1, false), 0, 'jeden element: zostaje na nim');
  assert.equal(a11y.trapTabIndex(0, 0, false), -1, 'brak elementów → -1');
});

test('S490 (5): modalFocusables / topOpenModal / closeButtonIn — czyste helpery', () => {
  const vis = { disabled: false, getClientRects: () => [{ width: 10, height: 10 }], focus() {} };
  const hidden = { disabled: false, getClientRects: () => [], focus() {} };
  const dis = { disabled: true, getClientRects: () => [{ width: 10, height: 10 }], focus() {} };
  const modal = { querySelectorAll: () => [vis, hidden, dis] };
  assert.deepEqual(a11y.modalFocusables(modal), [vis], 'pomija ukryte (display:none) i disabled');
  assert.deepEqual(a11y.modalFocusables(null), []);
  const mk = (id, hiddenClass) => ({ id, classList: { contains: (c) => hiddenClass && c === 'hidden' } });
  const a = mk('a', false), b = mk('b', true), c = mk('c', false);
  const doc = { getElementById: (id) => ({ a, b, c }[id] || null) };
  assert.equal(a11y.topOpenModal(doc, ['a', 'b', 'c']), c, 'najwyżej w DOM otwarty modal');
  assert.equal(a11y.topOpenModal(doc, ['a', 'b']), a);
  assert.equal(a11y.topOpenModal(doc, ['b']), null, 'wszystkie zamknięte → null');
  const closeBtn = { click() {} };
  assert.equal(a11y.closeButtonIn({ querySelector: (sel) => (sel === 'button.close' ? closeBtn : null) }), closeBtn, 'szuka .close');
  assert.equal(a11y.closeButtonIn({ querySelector: () => null }), null);
});

test('S490 (6): authModalA11y — Tab nie wychodzi poza modal, Escape klika .close, fokus wraca po zamknięciu', () => {
  const mkFocusable = (id) => ({ id, disabled: false, getClientRects: () => [{ width: 10, height: 10 }], getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }), focus() { doc.activeElement = this; }, getAttribute: () => null, setAttribute() {}, className: '' });
  const f1 = mkFocusable('f1'), f2 = mkFocusable('f2'), f3 = mkFocusable('f3');
  let closeClicks = 0;
  const closeBtn = { id: 'close', className: 'close', click() { closeClicks++; }, getAttribute: () => null, setAttribute() {} };
  const modal = {
    id: 'overlay-templates', _hidden: false,
    classList: { contains: (c) => modal._hidden && c === 'hidden' },
    querySelectorAll: (sel) => [f1, f2, f3],
    querySelector: (sel) => (sel === 'button.close' ? closeBtn : null),
    contains: (el) => el === f1 || el === f2 || el === f3 || el === closeBtn,
    focus() { doc.activeElement = this; }
  };
  const other = { id: 'other' };
  let keyHandler = null;
  const doc = {
    activeElement: other, body: { contains: () => true },
    addEventListener: (type, fn, cap) => { if (type === 'keydown') keyHandler = fn; },
    getElementById: (id) => (id === 'overlay-templates' ? modal : null),
    querySelectorAll: () => [closeBtn],
  };
  const ctrl = a11y.authModalA11y({ doc, win: {}, t: (k) => (k === 'a11y.close' ? 'Zamknij' : k) });
  assert.ok(ctrl && typeof ctrl.onKeyDown === 'function');
  assert.equal(typeof keyHandler, 'function', 'nasłuch keydown (capture)');
  // Tab: fokus poza modalem → pierwszy element
  doc.activeElement = other;
  let prevented = 0;
  keyHandler({ key: 'Tab', shiftKey: false, preventDefault: () => { prevented++; } });
  assert.equal(doc.activeElement, f1, 'Tab z zewnątrz → pierwszy fokusowalny w modalu');
  assert.equal(prevented, 1);
  // Tab na ostatnim → zawija do pierwszego
  doc.activeElement = f3; prevented = 0;
  keyHandler({ key: 'Tab', shiftKey: false, preventDefault: () => { prevented++; } });
  assert.equal(doc.activeElement, f1, 'Tab z ostatniego → pierwszy (zawijanie)');
  assert.equal(prevented, 1);
  // Shift+Tab na pierwszym → ostatni
  doc.activeElement = f1; prevented = 0;
  keyHandler({ key: 'Tab', shiftKey: true, preventDefault: () => { prevented++; } });
  assert.equal(doc.activeElement, f3, 'Shift+Tab z pierwszego → ostatni');
  // Tab w środku → naturalny ruch (nie przechwytujemy)
  doc.activeElement = f2; prevented = 0;
  keyHandler({ key: 'Tab', shiftKey: false, preventDefault: () => { prevented++; } });
  assert.equal(prevented, 0, 'środek listy: przeglądarka sama przechodzi dalej');
  // Escape → klik zamknięcia
  let escPrevented = 0;
  keyHandler({ key: 'Escape', preventDefault: () => { escPrevented++; }, stopPropagation() {} });
  assert.equal(closeClicks, 1, 'Escape klika .close');
  assert.equal(escPrevented, 1);
  // Escape z defaultPrevented (obsłużony wyżej) → nie dublujemy
  keyHandler({ key: 'Escape', defaultPrevented: true, preventDefault() {}, stopPropagation() {} });
  assert.equal(closeClicks, 1, 'defaultPrevented: bez podwójnego zamykania');
  // syncFocus: otwarcie → pierwszy element, zamknięcie → powrót fokusu
  doc.activeElement = other;
  ctrl.syncFocus();
  assert.equal(doc.activeElement, f1, 'otwarcie modalu: fokus do środka');
  modal._hidden = true;
  doc.activeElement = other;
  ctrl.syncFocus();
  // brak modali → Escape nie robi nic
  let p2 = 0;
  keyHandler({ key: 'Escape', preventDefault: () => { p2++; } });
  assert.equal(p2, 0, 'brak otwartego modalu: Escape ignorowany');
});

test('S490 (7): labelIcons — .close → „Zamknij”, przycisk z title → aria-label, istniejące zostają', () => {
  const mk = (attrs, cls) => ({ className: cls || '', id: '', title: attrs.title || '', _a: Object.assign({}, attrs), getAttribute(k) { return k in this._a ? this._a[k] : null; }, setAttribute(k, v) { this._a[k] = String(v); } });
  const close = mk({}, 'close');
  const titled = mk({ title: 'Duplikuj' });
  const already = mk({ 'aria-label': 'Własna etykieta' });
  const doc = {
    addEventListener() {}, getElementById: () => null,
    querySelectorAll: (sel) => (sel === 'button' ? [close, titled, already] : [])
  };
  const ctrl = a11y.authModalA11y({ doc, win: {}, t: (k) => (k === 'a11y.close' ? 'Zamknij' : k) });
  assert.equal(close.getAttribute('aria-label'), 'Zamknij', '.close bez aria → „Zamknij”');
  assert.equal(titled.getAttribute('aria-label'), 'Duplikuj', 'przycisk ikonowy z title → aria-label z title');
  assert.equal(already.getAttribute('aria-label'), 'Własna etykieta', 'istniejący aria-label nietknięty');
  assert.equal(doc.__a11yBound, ctrl, 'idempotentne wiązanie');
  assert.equal(a11y.authModalA11y({ doc, win: {} }), ctrl, 'drugi raz ten sam kontroler');
});

test('S490 (8): integracja w app.js, i18n a11y.close PL/EN i CSS focus-visible', () => {
  assert.ok(APP.includes("import { authModalA11y } from './js/modal-a11y.js'"), 'import');
  assert.ok(APP.includes('const a11y = authModalA11y({ doc: document, win: window, t: (k) => i18n.t(k) })'), 'inicjalizacja w app.js');
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  i18n.setLang('pl'); assert.equal(i18n.t('a11y.close'), 'Zamknij');
  i18n.setLang('en'); assert.equal(i18n.t('a11y.close'), 'Close');
  i18n.setLang('pl');
  assert.ok(S490.includes(':focus-visible') && S490.includes('outline: 2px solid var(--accent)'), 'widoczny fokus klawiatury w oknach');
  const noBraces = S490.replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
  const top = noBraces.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('/*') && !l.startsWith('@media') && l !== '{}');
  assert.deepEqual(top, [], 'tylko @media na najwyższym poziomie S490');
});
