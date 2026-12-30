// S473: num-sheet — wspólny bottom-sheet do wpisywania liczb (minus / duże pole / plus / chipy, 44+ px),
// wzorowany na mobilnym bottom-sheetcie kuchni; używany w panelu właściwości szafki i mebla (wymiary + grubość).
// Poza telefonem / przy braku modułu zostaje dotychczasowe pole input (fallback).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as ns from '../../public/js/num-sheet.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const PROPS = read('public/js/props.js');
const SRC = read('public/js/num-sheet.js');
const CSS = read('public/style.css');
const S473 = CSS.slice(CSS.indexOf('/* === S473:'));

// --- minimalny stub DOM (bez przeglądarki) ---
function makeEl(tag) {
  const el = {
    tagName: String(tag).toUpperCase(), _cls: new Set(), _attrs: {}, children: [], style: {}, value: '', id: '', _text: '',
    setAttribute(k, v) { this._attrs[k] = String(v); },
    getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; },
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
    addEventListener(type, fn) { (this._handlers = this._handlers || {})[type] = fn; },
    dispatchEvent(ev) { (this._events = this._events || []).push(ev.type); const fn = this['on' + ev.type]; if (typeof fn === 'function') fn({ target: this, type: ev.type }); return true; },
    focus() { this.focused = true; }, blur() { this.blurred = true; }, select() { this.selected = true; },
    closest() { return null; }, querySelector() { return null; }
  };
  el.classList = { add: (c) => el._cls.add(c), remove: (c) => el._cls.delete(c), contains: (c) => el._cls.has(c), toggle: (c, on) => { if (on) el._cls.add(c); else el._cls.delete(c); } };
  Object.defineProperty(el, 'className', { get() { return [...el._cls].join(' '); }, set(v) { el._cls = new Set(String(v).split(/\s+/).filter(Boolean)); } });
  Object.defineProperty(el, 'textContent', { get() { return el._text; }, set(v) { el._text = String(v); el.children.length = 0; } });
  return el;
}
function makeEnv() {
  const body = makeEl('body');
  const doc = { body, createElement: (t) => makeEl(t), addEventListener(type, fn) { (this._handlers = this._handlers || {})[type] = fn; }, getElementById: () => null };
  return { doc, body };
}
function makeInput(id, value, attrs, label) {
  const lab = { textContent: label || 'Szerokość' };
  const field = { querySelector: (sel) => (sel === 'label' ? lab : null) };
  return {
    id, value: String(value), _attrs: Object.assign({}, attrs || {}), _events: [],
    getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; },
    closest(sel) { return sel === '.props-field' ? field : null; },
    dispatchEvent(ev) { this._events.push(ev.type); const fn = this['on' + ev.type]; if (typeof fn === 'function') fn({ target: this, type: ev.type }); return true; },
    focus() {}, blur() { this.blurred = true; }
  };
}
const win = (narrow) => ({ matchMedia: (q) => ({ matches: !!narrow && /max-width:\s*820px/.test(String(q)) }) });

test('S473 (1): lista pól wymiarów szafki i mebla + chipy/ krok/ zakres', () => {
  for (const id of ['p-w', 'p-h', 'p-t', 'p-th', 'p-ft', 'as-width', 'as-height', 'as-depth', 'as-thickness']) {
    assert.ok(ns.NUM_SHEET_FIELDS.includes(id), 'pole z num-sheet: ' + id);
  }
  assert.deepEqual(ns.chipsForField('p-w', 100, 2400), [300, 400, 600, 800, 900]);
  assert.deepEqual(ns.chipsForField('p-w', 700, 800), [800], 'chipy tylko z zakresu min..max');
  assert.deepEqual(ns.chipsForField('as-thickness', 5, 40), [12, 15, 18, 20, 25]);
  assert.deepEqual(ns.chipsForField('nieznane', 0, 100), []);
  assert.equal(ns.clampStep(1234, 100, 1200, 10), 1200, 'clamp do max');
  assert.equal(ns.clampStep(55, 100, 2400, 10), 100, 'clamp do min');
  assert.equal(ns.clampStep(604, 100, 2400, 10), 600, 'zaokrąglenie do kroku 10');
  assert.equal(ns.clampStep('abc', 100, 2400, 10), 100, 'NaN → min');
  assert.equal(ns.stepValue(600, 1, 10, 100, 2400), 610, 'plus = +krok');
  assert.equal(ns.stepValue(600, -1, 10, 100, 2400), 590, 'minus = −krok');
  assert.equal(ns.stepValue(100, -1, 10, 100, 2400), 100, 'minus nie schodzi pod min');
  assert.equal(ns.stepValue(2395, 1, 10, 100, 2400), 2400, 'plus nie wychodzi nad max');
  assert.equal(ns.stepValue(600, 1, 5, 100, 2400), 605, 'własny krok pola');
});

test('S473 (2): sheet tylko na telefonie (<= 820 px); na desktopie pole działa jak dotąd', () => {
  assert.equal(ns.isNumSheetEnabled(win(true)), true, 'telefon: włączony');
  assert.equal(ns.isNumSheetEnabled(win(false)), false, 'desktop: wyłączony');
  assert.equal(ns.isNumSheetEnabled(null), false, 'brak window → wyłączony');
  assert.equal(ns.isNumSheetEnabled({}), false, 'brak matchMedia → wyłączony');
  assert.equal(ns.numFieldTarget({ id: 'as-width' }), true);
  assert.equal(ns.numFieldTarget({ id: 'p-w' }), true);
  assert.equal(ns.numFieldTarget({ id: 'p-name' }), false, 'inne pola (tekst) bez sheeta');
  assert.equal(ns.numFieldTarget(null), false);
});

test('S473 (3): bottom-sheet — minus / pole / plus / chipy, OK zapisuje i wysyła input+change', () => {
  const { doc, body } = makeEnv();
  const sheet = ns.createNumSheet({ doc, win: win(true), t: (k) => i18n.t(k) });
  assert.ok(sheet && sheet.el, 'sheet utworzony');
  assert.ok(body.children.includes(sheet.el), 'sheet dopięty do body');
  assert.equal(sheet.isOpen(), false, 'start: ukryty');
  const target = makeInput('as-width', 720, {}, 'Szerokość');
  let gotInput = null, gotChange = null;
  target.oninput = (e) => { gotInput = e.target.value; };
  target.onchange = (e) => { gotChange = e.target.value; };
  assert.equal(sheet.open(target), true);
  assert.equal(sheet.isOpen(), true, 'otwarty');
  assert.equal(sheet.title.textContent, 'Szerokość', 'tytuł = etykieta pola');
  assert.equal(sheet.input.value, '720', 'pole = aktualna wartość');
  assert.deepEqual(sheet.chips.children.map((b) => b.textContent), ['400', '600', '800', '1000', '1200'], 'chipy szerokości mebla');
  assert.equal(sheet.plus.textContent, '+');
  assert.equal(sheet.minus.textContent, '−');
  sheet.plus.onclick(); assert.equal(sheet.input.value, '730', 'plus: 720 → 730');
  sheet.minus.onclick(); sheet.minus.onclick(); assert.equal(sheet.input.value, '710', 'minus: 730 → 710');
  sheet.chips.children[0].onclick(); assert.equal(sheet.input.value, '400', 'chip 400 ustawia pole');
  sheet.chips.children[2].onclick(); assert.equal(sheet.input.value, '800', 'chip 800 ustawia pole');
  sheet.okBtn.onclick();
  assert.equal(sheet.isOpen(), false, 'OK zamyka sheet');
  assert.equal(target.value, '800', 'wartość zapisana do pola');
  assert.equal(gotInput, '800', 'event input → dotychczasowy handler oninput');
  assert.equal(gotChange, '800', 'event change → dotychczasowy handler onchange');
  assert.deepEqual(target._events, ['input', 'change'], 'kolejność zdarzeń jak przy ręcznym wpisaniu');
  // wartość poza zakresem → clamp przy OK
  const t2 = makeInput('as-width', 720, { min: '100', max: '2400' }, 'Szerokość');
  sheet.open(t2); sheet.input.value = '5000'; sheet.okBtn.onclick();
  assert.equal(t2.value, '2400', 'OK dociąga do max');
  sheet.open(t2); sheet.input.value = '50'; sheet.okBtn.onclick();
  assert.equal(t2.value, '100', 'OK dociąga do min');
});

test('S473 (4): Anuluj / X / backdrop / Esc zamykają bez zmiany wartości', () => {
  const { doc } = makeEnv();
  const sheet = ns.createNumSheet({ doc, win: win(true), t: (k) => i18n.t(k) });
  const target = makeInput('p-t', 500, { min: '100', max: '900', step: '5' }, 'Głębokość');
  for (const closeBy of ['cancelBtn', 'closeBtn', 'backdrop']) {
    sheet.open(target);
    sheet.input.value = '555';
    sheet[closeBy].onclick();
    assert.equal(sheet.isOpen(), false, closeBy + ' zamyka');
    assert.equal(target.value, '500', closeBy + ': wartość pola bez zmian');
    assert.equal(target._events.length, 0, closeBy + ': bez zdarzeń');
    assert.deepEqual(sheet.chips.children.map((b) => b.textContent), ['300', '400', '500', '560'], 'chipy głębokości w zakresie 100..900');
  }
  sheet.open(target);
  sheet.el.onkeydown({ key: 'Escape', preventDefault() {} });
  assert.equal(sheet.isOpen(), false, 'Esc zamyka');
  assert.equal(target.value, '500');
});

test('S473 (5): bindNumSheetFields — focus na polu wymiaru (telefon) otwiera sheet, na desktopie nie', () => {
  const { doc } = makeEnv();
  const root = { addEventListener(type, fn) { (this._h = this._h || {})[type] = fn; } };
  const ctrl = ns.bindNumSheetFields(root, { doc, win: win(true) });
  assert.equal(ctrl.enabled, true);
  assert.equal(typeof root._h.focusin, 'function', 'delegacja focusin na #props');
  const w = makeInput('as-width', 600, {}, 'Szerokość');
  root._h.focusin({ target: w });
  assert.equal(ctrl.sheet().isOpen(), true, 'focus na as-width → sheet otwarty');
  assert.equal(w.blurred, true, 'stare pole traci focus (klawiatura idzie do sheeta)');
  ctrl.close();
  const other = makeInput('p-name', 'Szafka', {}, 'Nazwa');
  root._h.focusin({ target: other });
  assert.equal(ctrl.sheet().isOpen(), false, 'pole tekstowe bez sheeta');
  // desktop: focus nic nie otwiera
  const root2 = { addEventListener(type, fn) { (this._h = this._h || {})[type] = fn; } };
  const ctrl2 = ns.bindNumSheetFields(root2, { doc, win: win(false) });
  root2._h.focusin({ target: makeInput('p-w', 600) });
  assert.equal(ctrl2.sheet(), null, 'desktop: sheet nie jest nawet tworzony (zwykłe pole)');
});

test('S473 (6): fallback — brak DOM / błąd tworzenia sheeta nie psuje dotychczasowego pola', () => {
  const none = ns.bindNumSheetFields(null, {});
  assert.equal(none.enabled, false);
  assert.equal(none.open({ id: 'as-width' }), false);
  const { doc } = makeEnv();
  const brokenDoc = { body: doc.body, createElement: () => { throw new Error('boom'); }, addEventListener() {}, getElementById: () => null };
  const root = { addEventListener(type, fn) { (this._h = this._h || {})[type] = fn; } };
  const ctrl = ns.bindNumSheetFields(root, { doc: brokenDoc, win: win(true) });
  const inp = makeInput('as-width', 700);
  assert.equal(ctrl.open(inp), false, 'błąd sheeta → false (zostaje zwykłe pole)');
  assert.equal(inp.blurred, undefined, 'stare pole nie traci focusu przy błędzie');
  assert.equal(ns.createNumSheet({ doc: {}, win: {} }), null, 'dokument bez createElement → null (fallback)');
});

test('S473 (7): integracja w props.js — panel właściwości szafki i mebla używa num-sheet', () => {
  assert.ok(PROPS.includes("import * as numSheet from './num-sheet.js'"), 'import w props.js');
  const iBind = PROPS.indexOf('numSheet.bindNumSheetFields(wrap)');
  const iRefresh = PROPS.indexOf('export function refreshProps()');
  assert.ok(iRefresh > 0 && iBind > iRefresh && iBind < iRefresh + 900, 'bind w refreshProps (na kontenerze #props)');
  for (const id of ['p-w', 'p-h', 'p-t', 'p-th', 'p-ft', 'as-width', 'as-height', 'as-depth', 'as-thickness']) {
    assert.ok(PROPS.includes('id="' + id + '"'), 'pole w props.js: ' + id);
  }
  // kolejność w panelu mebla: szerokość → wysokość → głębokość → grubość
  const iW = PROPS.indexOf('id="as-width"'), iH = PROPS.indexOf('id="as-height"'), iD = PROPS.indexOf('id="as-depth"'), iT = PROPS.indexOf('id="as-thickness"');
  assert.ok(iW > 0 && iH > iW && iD > iH && iT > iD, 'kolejność pól mebla W/H/D/T');
});

test('S473 (8): i18n PL/EN kluczy num-sheet + parytet', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  i18n.setLang('pl');
  assert.equal(i18n.t('ns.ok'), 'Gotowe');
  assert.equal(i18n.t('ns.cancel'), 'Anuluj');
  assert.equal(i18n.t('ns.minus'), 'Zmniejsz');
  assert.equal(i18n.t('ns.plus'), 'Zwiększ');
  assert.equal(i18n.t('ns.unit'), 'mm');
  i18n.setLang('en');
  assert.equal(i18n.t('ns.ok'), 'Done');
  assert.equal(i18n.t('ns.cancel'), 'Cancel');
  assert.equal(i18n.t('ns.minus'), 'Decrease');
  assert.equal(i18n.t('ns.plus'), 'Increase');
  assert.equal(i18n.t('ns.unit'), 'mm');
  i18n.setLang('pl');
  assert.ok(SRC.includes("t('ns.close')") && SRC.includes("t('ns.quick')"), 'etykiety aria z i18n');
});

test('S473 (9): CSS num-sheet — bottom-sheet, 44+ px, nad overlayami, tylko @media na najwyższym poziomie', () => {
  assert.ok(S473.length > 300, 'blok S473 w style.css');
  assert.match(S473, /\.num-sheet \{[^}]*position:\s*fixed/);
  assert.match(S473, /\.num-sheet\.hidden \{ display:\s*none; \}/);
  const zm = S473.match(/\.num-sheet \{[^}]*z-index:\s*(\d+)/);
  assert.ok(zm && Number(zm[1]) > 50, 'z-index nad overlayami (50), jest ' + (zm && zm[1]));
  assert.match(S473, /\.ns-step \{[^}]*min-height:\s*54px/, '−/+ 54 px');
  assert.match(S473, /\.ns-chip \{[^}]*min-height:\s*44px/, 'chipy 44 px');
  assert.match(S473, /\.ns-close \{[^}]*min-width:\s*44px[^}]*min-height:\s*44px/, 'X 44 px');
  assert.match(S473, /\.ns-ok \{[^}]*min-height:\s*52px/, 'OK 52 px');
  assert.match(S473, /\.ns-input \{[^}]*font-size:\s*22px/, 'duże pole 22 px');
  const noBraces = S473.replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
  const top = noBraces.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('/*') && !l.startsWith('@media') && l !== '{}');
  assert.deepEqual(top, [], 'tylko @media na najwyższym poziomie S473');
});
