// S509: pływający pasek narzędzi nad zaznaczonym obiektem (#sel-toolbar) da się zamknąć — X (44 px na telefonie) + Esc.
// Po zamknięciu pasek nie wraca dla tego samego zaznaczenia; wraca po zmianie zaznaczenia. Galeria narzędzi bez zmian.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as selBar from '../../public/js/sel-toolbar.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const RUNTIME = read('public/js/app-runtime.js');
const SRC = read('public/js/sel-toolbar.js');
const CSS = read('public/style.css');
const S509 = CSS.slice(CSS.indexOf('/* === S509:'));

test('S509 (1): X w #sel-toolbar (data-selact="dismiss", aria-label, i18n) obok istniejących narzędzi', () => {
  const bar = HTML.slice(HTML.indexOf('id="sel-toolbar"'), HTML.indexOf('id="btn-cinema-exit"'));
  assert.ok(bar.includes('id="btn-selbar-close"'), 'przycisk X w pasku');
  assert.ok(bar.includes('data-selact="dismiss"'), 'akcja dismiss');
  assert.ok(bar.includes('class="selbar-close"'));
  assert.ok(bar.includes('aria-label="Zamknij pasek"') && bar.includes('data-i18n-aria-label="selbar.close"'), 'dostępna nazwa');
  assert.ok(bar.includes('data-i18n-title="selbar.closeTitle"'), 'podpowiedź z Esc');
  // galeria narzędzi nietknięta
  for (const act of ['dup', 'rotleft', 'rotright', 'floor', 'tech', 'detail', 'del', 'saveuserlib', 'conntoggle']) {
    assert.ok(bar.includes('data-selact="' + act + '"'), 'istniejące narzędzie zostaje: ' + act);
  }
});

test('S509 (2): logika zamknięcia — pasek nie wraca dla tego zaznaczenia, wraca po zmianie', () => {
  assert.equal(selBar.selToolbarKey({ selectedId: 'e1', multiSelect: [], pickedGroup: false }), 'e1||e');
  assert.equal(selBar.selToolbarKey({ selectedId: 'e1', multiSelect: [], pickedGroup: true }), 'e1||g', 'grupa vs pojedynczy element');
  assert.equal(selBar.selToolbarKey({ selectedId: 'e1', multiSelect: ['a', 'b'], pickedGroup: false }), 'e1|a,b|e', 'multiselect w kluczu');
  assert.equal(selBar.selToolbarKey({ selectedId: null, multiSelect: [], pickedGroup: false }), '||e');
  assert.equal(selBar.selToolbarAllowed(null, 'e1||e'), true, 'brak zamknięcia → można pokazać');
  assert.equal(selBar.selToolbarAllowed('e1||e', 'e1||e'), false, 'zamknięty dla tego zaznaczenia → ukryty');
  assert.equal(selBar.selToolbarAllowed('e1||e', 'e2||e'), true, 'inne zaznaczenie → pasek wraca');
  assert.equal(selBar.selToolbarAllowed('e1||e', 'e1||g'), true, 'przełączenie element→grupa → pasek wraca');
  assert.ok(SRC.includes('if (!selToolbarAllowed(dismissedKey, selKey)) { bar.classList.add(\'hidden\'); return; }'), 'updateSelToolbar respektuje zamknięcie');
  assert.ok(SRC.includes('if (dismissedKey && dismissedKey !== selKey) dismissedKey = null;'), 'zmiana zaznaczenia resetuje zamknięcie');
  assert.ok(SRC.includes('export function dismissSelToolbar()') && SRC.includes("const bar = $('sel-toolbar'); if (bar) bar.classList.add('hidden');"), 'dismiss chowa pasek');
});

test('S509 (3): Esc zamyka pasek — bp, gdy brak otwartych okien/menu i fokus nie jest w polu', () => {
  const mkDoc = (opts) => {
    const bar = { classList: { _s: new Set(opts.barHidden ? ['hidden'] : []), contains(c) { return this._s.has(c); }, add(c) { this._s.add(c); } } };
    let handler = null;
    const doc = { __bound: false, activeElement: opts.active || { tagName: 'BODY' }, getElementById: (id) => (id === 'sel-toolbar' ? bar : null), querySelector: () => (opts.overlay ? {} : null), addEventListener: (t, fn) => { if (t === 'keydown') handler = fn; } };
    return { doc, bar, get: () => handler };
  };
  // widoczny pasek, brak okien → Esc woła dismiss
  const a = mkDoc({});
  let calls = 0;
  assert.equal(selBar.bindSelToolbarKeys(a.doc, () => { calls++; }), true);
  assert.equal(selBar.bindSelToolbarKeys(a.doc, () => { calls++; }), false, 'idempotentne wiązanie');
  a.get()({ key: 'Escape' });
  assert.equal(calls, 1, 'Esc → zamknięcie paska');
  // defaultPrevented (np. obsłużone przez modal) → nie ruszamy
  a.get()({ key: 'Escape', defaultPrevented: true });
  assert.equal(calls, 1);
  // inny klawisz → ignorowany
  a.get()({ key: 'Enter' });
  assert.equal(calls, 1);
  // fokus w polu tekstowym → Esc nie zamyka paska
  const b = mkDoc({ active: { tagName: 'INPUT' } });
  let c2 = 0; selBar.bindSelToolbarKeys(b.doc, () => { c2++; });
  b.get()({ key: 'Escape' });
  assert.equal(c2, 0, 'pole tekstowe: Esc zostawiamy polu');
  // otwarty overlay/menu → Esc należy do okna
  const c = mkDoc({ overlay: true });
  let c3 = 0; selBar.bindSelToolbarKeys(c.doc, () => { c3++; });
  c.get()({ key: 'Escape' });
  assert.equal(c3, 0, 'otwarte okno/menu: Esc nie zamyka paska');
  // pasek już ukryty → nic
  const d = mkDoc({ barHidden: true });
  let c4 = 0; selBar.bindSelToolbarKeys(d.doc, () => { c4++; });
  d.get()({ key: 'Escape' });
  assert.equal(c4, 0, 'ukryty pasek: no-op');
  assert.ok(SRC.includes('bindSelToolbarKeys(document)'), 'auto-podpięcie Esc w przeglądarce');
});

test('S509 (4): klik X obsłużony w app-runtime (przed pozostałymi akcjami), inne akcje bez zmian', () => {
  assert.ok(RUNTIME.includes("import { dismissSelToolbar } from './sel-toolbar.js'"), 'import w app-runtime');
  const iDismiss = RUNTIME.indexOf("if (act === 'dismiss') { dismissSelToolbar(); return; }");
  assert.ok(iDismiss > 0, 'gałąź dismiss');
  const iDup = RUNTIME.indexOf("if (act === 'dup') ctx.duplicateSelected();");
  assert.ok(iDup > iDismiss, 'dismiss przed dup');
  for (const s of ["act === 'rot' || act === 'rotleft' || act === 'rotright'", "act === 'floor'", "act === 'tech'", "act === 'detail'", "act === 'del'", "act === 'conntoggle'"]) {
    assert.ok(RUNTIME.includes(s), 'akcja paska zachowana: ' + s);
  }
});

test('S509 (5): i18n PL/EN + CSS — X ma 44 px na telefonie', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  i18n.setLang('pl');
  assert.equal(i18n.t('selbar.close'), 'Zamknij pasek');
  assert.equal(i18n.t('selbar.closeTitle'), 'Zamknij pasek (Esc)');
  i18n.setLang('en');
  assert.equal(i18n.t('selbar.close'), 'Close bar');
  assert.equal(i18n.t('selbar.closeTitle'), 'Close bar (Esc)');
  i18n.setLang('pl');
  assert.ok(S509.length > 150, 'blok S509 w style.css');
  assert.match(S509, /\.sel-toolbar \.selbar-close \{[^}]*color:\s*var\(--muted\)/, 'styl X (wyciszony, oddzielony kreską)');
  const mob = S509.slice(S509.indexOf('@media (max-width: 820px)'));
  assert.match(mob, /\.sel-toolbar \.selbar-close \{[^}]*min-width:\s*44px[^}]*min-height:\s*44px/, 'X 44 px na telefonie');
  const noBraces = S509.replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
  const top = noBraces.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('/*') && !l.startsWith('@media') && l !== '{}');
  assert.deepEqual(top, [], 'tylko @media na najwyższym poziomie S509');
});
