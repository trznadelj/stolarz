// S556: przycisk „dodaj kolejną” w kreatorze kuchni — sam plus (ikona), aria-label/title z i18n.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const UI = read('public/js/kitchen/kitchen-ui.js');
const ED = read('public/js/kitchen/kitchen-editor.js');
const CSS = read('public/style.css');

test('S556: #kt-add-another ma tylko ikone plus, bez tekstu etykiety', () => {
  const tag = UI.split('\n').find((l) => l.includes('id="kt-add-another"')) || '';
  assert.ok(tag, 'przycisk #kt-add-another w addBannerHTML');
  assert.match(tag, /aria-label="' \+ esc\(T\('kt\.addAnother'\)\) \+ '"/, 'aria-label z i18n kt.addAnother');
  assert.match(tag, /title="' \+ esc\(T\('kt\.addAnother'\)\) \+ '"/, 'title z i18n kt.addAnother');
  assert.ok(tag.includes('">＋</button>'), 'widoczna tresc przycisku to sam plus');
  assert.ok(!UI.includes(">＋ ' + esc(T('kt.addAnother'))"), 'stara etykieta „＋ Dodaj kolejną” usunieta');
  assert.ok(!/esc\(T\('kt\.addAnother'\)\) \+ '<\/button>/.test(tag), 'brak tekstu etykiety w srodku przycisku');
});

test('S556: i18n kt.addAnother PL/EN zostaje (pelna nazwa dla aria-label/title)', () => {
  assert.equal(i18n.tIn('kt.addAnother', 'pl'), 'Dodaj kolejną');
  assert.equal(i18n.tIn('kt.addAnother', 'en'), 'Add another');
});

test('S556: handler #kt-add-another bez zmian + czytelny tap (>= 44 px, ikona >= 20 px)', () => {
  assert.match(ED, /host\.querySelector\('#kt-add-another'\)/, 'handler w kitchen-editor.js');
  assert.match(ED, /addAnotherBtn\.onclick = \(\) => \{ kState\.mobileAddInfo = null; kState\.mobileTab = 'items'; kState\.sheetOpen = false; renderAll\(\); \}/, 'klik dodaje kolejna (powrot do palety)');
  const m = CSS.match(/\/\* === S556:[\s\S]*?#kt-add-another \{([^}]*)\}/);
  assert.ok(m, 'blok S556 w style.css');
  const body = m[1];
  assert.ok(Number((body.match(/min-width:\s*(\d+)px/) || [])[1]) >= 44, 'min-width >= 44 px');
  assert.ok(Number((body.match(/min-height:\s*(\d+)px/) || [])[1]) >= 44, 'min-height >= 44 px');
  assert.ok(Number((body.match(/font-size:\s*(\d+)px/) || [])[1]) >= 20, 'ikona plus >= 20 px');
});
