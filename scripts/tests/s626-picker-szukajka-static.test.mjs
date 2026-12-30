// S626 (P0 z Krytyka S625): statyczny overlay-material-picker w index.html nie miał pola #mp-search —
// ensureDom() zwracał istniejący DOM i nie wstrzykiwał wyszukiwarki. Teraz: pole w index.html + ensureSearchBox()
// (wstrzyknięcie także gdy DOM jest statyczny / z cache), filtrowanie po nazwie/kodzie/producencie/legacyName, badge .mp-code.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { ensureSearchBox } from '../../public/js/material-picker.js';
import { filterMaterialsByQuery, materialTag } from '../../public/js/decor-catalog.js';
import * as store from '../../public/js/store.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const PICKER = read('public/js/material-picker.js');
const CSS = read('public/style.css');

i18n.setLang('pl');

test('S626 (1): statyczny overlay-material-picker w index.html ma #mp-search (wrapper, placeholder i18n, aria) przed #mp-cats', () => {
  const start = HTML.indexOf('id="overlay-material-picker"');
  const end = HTML.indexOf('id="ctx-menu"', start);
  const ov = HTML.slice(start, end);
  assert.ok(ov.includes('id="mp-search-wrap" class="mp-search-wrap"'), 'wrapper szukajki w statycznym pickerze');
  assert.ok(ov.includes('id="mp-search" type="search"'), 'pole #mp-search');
  assert.ok(ov.includes('data-i18n-ph="mp.searchPh"'), 'placeholder i18n');
  assert.ok(ov.includes('data-i18n-aria-label="mp.searchLabel"'), 'aria-label i18n');
  assert.ok(ov.includes('class="mp-search-ico"'), 'ikona lupy');
  assert.ok(ov.indexOf('id="mp-hint"') < ov.indexOf('id="mp-search-wrap"'), 'szukajka po #mp-hint');
  assert.ok(ov.indexOf('id="mp-search-wrap"') < ov.indexOf('id="mp-cats"'), 'szukajka przed kategoriami');
  assert.ok(ov.includes('id="mp-grid"') && ov.includes('id="mp-empty"') && ov.includes('id="mp-pager"'), 'reszta statycznego DOM bez zmian');
  // i18n klucze istotne
  assert.ok(i18n.tIn('mp.searchPh', 'pl').includes('U702') && i18n.t('mp.searchPh').includes('U702'));
  assert.ok(i18n.tIn('mp.searchLabel', 'en') && i18n.t('mp.emptySearch').includes('{q}'));
});

test('S626 (2): ensureSearchBox — wstrzykuje szukajkę do statycznego pickera (gdy brak #mp-search), idempotentnie', () => {
  // minimalny fake DOM (statyczny overlay bez #mp-search)
  const mkEl = (tag, id, cls) => {
    const el = { tagName: tag.toUpperCase(), id: id || '', className: cls || '', children: [], attrs: {}, listeners: {}, parentNode: null,
      classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
      setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] || null; },
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
      insertBefore(c, ref) { c.parentNode = this; const i = ref ? this.children.indexOf(ref) : -1; if (i >= 0) this.children.splice(i, 0, c); else this.children.push(c); return c; },
      addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
      querySelector(sel) { return find(this, sel); },
      get nextSibling() { const p = this.parentNode; if (!p) return null; const i = p.children.indexOf(this); return p.children[i + 1] || null; }
    };
    return el;
  };
  const find = (root, sel) => {
    const all = []; const walk = (n) => { (n.children || []).forEach((c) => { all.push(c); walk(c); }); }; walk(root);
    if (sel.startsWith('#')) return all.find((c) => c.id === sel.slice(1)) || null;
    if (sel.startsWith('.')) return all.find((c) => String(c.className).split(/\s+/).includes(sel.slice(1))) || null;
    return null;
  };
  const prevDoc = globalThis.document;
  const fakeDoc = { createElement: (tag) => mkEl(tag) };
  globalThis.document = fakeDoc;
  try {
    const ov = mkEl('div', 'overlay-material-picker');
    const body = mkEl('div', '', 'dialog-body mp-body');
    const hint = mkEl('div', 'mp-hint', 'mp-hint hidden');
    const cats = mkEl('div', 'mp-cats');
    body.appendChild(hint); body.appendChild(cats); ov.appendChild(body);
    assert.equal(ov.querySelector('#mp-search'), null, 'statyczny DOM startowo bez szukajki');
    const inp = ensureSearchBox(ov);
    assert.ok(inp && inp.id === 'mp-search', 'ensureSearchBox tworzy #mp-search');
    assert.equal(inp.type, 'search');
    assert.equal(inp.attrs.autocomplete, 'off');
    const wrap = ov.querySelector('#mp-search-wrap');
    assert.ok(wrap && wrap.className === 'mp-search-wrap', 'wrapper mp-search-wrap');
    assert.equal(body.children[1], wrap, 'wstawiony zaraz po #mp-hint (przed kategoriami)');
    assert.ok(wrap.children.some((c) => c.className === 'mp-search-ico'), 'ikona lupy w wrapperze');
    assert.ok(Array.isArray(inp.listeners.input) && inp.listeners.input.length === 1, 'listener input podpięty');
    // idempotencja: drugie wywołanie nic nie dokłada
    assert.equal(ensureSearchBox(ov), null, 'drugie wywołanie zwraca null (już jest)');
    assert.equal(body.children.filter((c) => c.id === 'mp-search-wrap').length, 1, 'jeden wrapper');
  } finally { globalThis.document = prevDoc; }
});

test('S626 (3): działanie filtra w pickerze — U702 / H1714 / 3025 / producent / legacyName (statyczny i dynamiczny DOM)', () => {
  // materiał z katalogu (S617) dostępny w stanie i w filtrach pickera
  const mats = store.DEFAULT_MATERIALS;
  assert.equal(filterMaterialsByQuery(mats, 'U702').length, 1);
  assert.equal(filterMaterialsByQuery(mats, 'U702')[0].id, 'm-egger-u702');
  assert.equal(filterMaterialsByQuery(mats, 'H1714')[0].id, 'm-egger-h1714');
  assert.equal(filterMaterialsByQuery(mats, '3025')[0].id, 'm-sonoma18');
  assert.ok(filterMaterialsByQuery(mats, 'Dąb Sonoma')[0].id === 'm-sonoma18', 'legacyName działa');
  assert.equal(materialTag(store.DEFAULT_MATERIALS.find((m) => m.id === 'm-egger-u702')), 'Egger U702');
  // źródła: ensureDom (istniejący DOM) i bindOverlay wołają ensureSearchBox; listener filtruje i przerenderowuje
  assert.ok(PICKER.includes("export function ensureSearchBox(ov) {"), 'eksport ensureSearchBox');
  assert.ok(PICKER.includes("let ov = $('overlay-material-picker');\n  if (ov) { ensureSearchBox(ov); return ov; }"), 'ensureDom: istniejący (statyczny) overlay dostaje szukajkę');
  assert.ok(PICKER.includes("ov.dataset.mpBound = '1';\n  ensureSearchBox(ov); // S626: staticzny DOM pickera też dostaje #mp-search"), 'bindOverlay też zapewnia #mp-search');
  assert.ok(PICKER.includes("inp.addEventListener('input', () => { searchQuery = inp.value || ''; page = 0; render(ov); }); // S626:"), 'input filtruje i renderuje (statyczny wariant)');
  assert.ok(PICKER.includes("if (!ignoreSearch && String(searchQuery || '').trim()) return filterMaterialsByQuery(mats, searchQuery);"), 'szukajka po wszystkich kategoriach (S617)');
  assert.ok(PICKER.includes("searchEl.placeholder = t('mp.searchPh');"), 'placeholder ustawiany w render (także statyczny DOM)');
  assert.ok(PICKER.includes("searchEl.setAttribute('aria-label', t('mp.searchLabel'));"), 'aria-label w render');
  assert.ok(PICKER.includes("t('mp.emptySearch').replace('{q}', q)"), 'komunikat pustego wyszukiwania');
  assert.ok(PICKER.includes("const searchEl0 = ov.querySelector('#mp-search'); if (searchEl0) searchEl0.value = '';"), 'otwarcie pickera czyści szukajkę');
  // badge .mp-code (S617) renderowany w cardHtml — wspólny dla statycznego i dynamicznego DOM
  assert.ok(PICKER.includes("const catTag = materialTag(m);"), 'cardHtml liczy tag producenta/kodu');
  assert.ok(PICKER.includes("'<span class=\"mp-code\">' + store.escapeHtml(catTag) + '</span>'"), 'badge .mp-code w karcie');
  assert.ok(CSS.includes('.mp-code {') && CSS.includes('#mp-search {'), 'CSS S617 dla .mp-code i #mp-search obecny');
  const mob = CSS.slice(CSS.indexOf('/* === S617:'));
  assert.match(mob, /@media \(max-width: 820px\) \{\s*#mp-search \{[^}]*min-height:\s*var\(--tap\);/, '44 px na telefonie (CSS S617)');
});
