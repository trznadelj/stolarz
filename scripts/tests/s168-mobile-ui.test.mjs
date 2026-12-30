// S168: dopracowanie interfejsu pod telefon — testy statyczne (bez przeglądarki).
import test from 'node:test';
import { kitchenSource } from './kitchen-src.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAppSrc } from './app-src.mjs';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const INDEX = read('public/index.html');
const CSS = read('public/style.css');
const APP = readAppSrc();
const PROPS = read('public/js/props.js');
const KITCHEN = kitchenSource();

const MOBILE_MQ = 'max-width: 820px';
const COARSE_LAND = '(pointer: coarse) and (max-width: 960px) and (max-height: 500px)';
const s168Start = CSS.indexOf('S168: dopracowanie interfejsu pod telefon');
const s171Start = CSS.indexOf('/* === S171: skladanie kuchni', s168Start);
const S168 = s168Start >= 0 ? CSS.slice(s168Start, s171Start > s168Start ? s171Start : CSS.length) : '';

test('S168: viewport mobilny ma viewport-fit=cover i nie blokuje zoomu', () => {
  const meta = INDEX.match(/<meta name="viewport"[^>]*>/);
  assert.ok(meta, 'brak meta viewport');
  assert.match(meta[0], /width=device-width/);
  assert.match(meta[0], /viewport-fit=cover/);
  assert.doesNotMatch(meta[0], /user-scalable=no/, 'nie blokujemy zoomu użytkownikowi');
  assert.doesNotMatch(meta[0], /maximum-scale=1\b/, 'nie blokujemy zoomu użytkownikowi');
});

test('S168: style.css ma media queries telefonu (portrait + landscape dotykowy) i safe-area', () => {
  assert.ok(CSS.includes('@media (max-width: 820px), ' + COARSE_LAND), 'główne reguły mobilne obejmują landscape dotykowy');
  assert.ok(CSS.includes('@media (max-width: 860px), ' + COARSE_LAND), 'edytory 2D (kuchnia/szafa/mebel) obejmują landscape dotykowy');
  assert.ok(CSS.includes('@media (pointer: coarse)'), 'reguły dla pointer: coarse');
  for (const side of ['top', 'right', 'bottom', 'left']) {
    assert.ok(CSS.includes(`env(safe-area-inset-${side})`), 'safe-area-inset-' + side);
  }
  assert.ok(S168.length > 1000, 'blok S168 w style.css');
});

test('S168: --tap ma co najmniej 44 px', () => {
  const m = CSS.match(/--tap:\s*(\d+)px/);
  assert.ok(m, 'brak --tap');
  assert.ok(Number(m[1]) >= 44, '--tap >= 44 px, jest ' + m[1]);
  assert.ok(APP.includes("root.style.setProperty('--tap'"), 'applyUiScale ustawia --tap dynamicznie');
});

test('S168: kluczowe panele na telefonie nie mają stałej szerokości > 360 px', () => {
  // wyciągnij linie definiujące szerokość paneli mobilnych
  const panelLines = CSS.split('\n').filter((l) => /#left, #right\s*\{/.test(l) && /width:/.test(l));
  assert.ok(panelLines.length >= 2, 'reguły szerokości paneli mobilnych');
  for (const l of panelLines) {
    const w = l.match(/(?<!max-)width:\s*([^;!]+)/);
    if (w) {
      const v = w[1].trim();
      assert.ok(/(vw|%|100%)/.test(v) || parseInt(v, 10) <= 360, 'szerokość panelu nie może być stała > 360 px: ' + l.trim());
    }
    const mw = l.match(/max-width:\s*(\d+)px/);
    if (mw) assert.ok(Number(mw[1]) <= 400, 'max-width panelu <= 400 px: ' + l.trim());
  }
  // S168 nie wprowadza sztywnych szerokości paneli > 360 px
  const s168Panel = S168.split('\n').filter((l) => /(#left|#right|#file-menu|\.dialog|\.kd-actions)[^{]*\{/.test(l) && /(?<!max-)width:\s*\d{3,}px/.test(l));
  assert.deepEqual(s168Panel, [], 'brak stałych szerokości > 360 px w panelach S168');
});

test('S168: stopka serwisu nie zabiera miejsca aplikacji na telefonie, a Prezentacja jest czysta', () => {
  assert.match(S168, /#site-footer\s*\{\s*display:\s*none\s*!important/);
  for (const sel of ['body.mode-presentation #project-name', 'body.mode-presentation #undo-group']) {
    assert.ok(S168.includes(sel), 'Prezentacja na telefonie ukrywa: ' + sel);
  }
  // S192 (P0): ☰ i panele (Ujęcia/Słońce/Lampki) są dostępne w Prezentacji na telefonie.
  assert.ok(!/body\.mode-presentation #btn-panel-left[^{]*\{[^}]*display:\s*none/.test(S168), 'Prezentacja zostawia przycisk lewego panelu');
  assert.ok(!/body\.mode-presentation #btn-panel-right[^{]*\{[^}]*display:\s*none/.test(S168), 'Prezentacja zostawia przycisk prawego panelu');
  assert.ok(!/body\.mode-presentation #left[^{]*\{[^}]*display:\s*none/.test(S168), 'Prezentacja zostawia lewy panel');
  assert.ok(!/body\.mode-presentation #topbar > \.file-menu[^{]*\{[^}]*display:\s*none/.test(S168), 'Prezentacja zostawia ☰');
  assert.match(CSS, /#mode-seg-mobile \{ display: grid !important/);
  assert.ok(!S168.includes('body.mode-presentation #mode-select-mobile'), 'brak martwej reguly selecta w Prezentacji');
});

test('S168: pole liczbowe ma inputmode=decimal i enterkeyhint (statycznie i dynamicznie)', () => {
  const inputs = INDEX.match(/<input\b[^>]*type="number"[^>]*>/g) || [];
  assert.ok(inputs.length >= 30, 'index.html ma pola liczbowe');
  for (const tag of inputs) {
    assert.match(tag, /inputmode="decimal"/, 'inputmode w: ' + tag.slice(0, 80));
    assert.match(tag, /enterkeyhint="done"/, 'enterkeyhint w: ' + tag.slice(0, 80));
  }
  for (const [name, src] of [['props.js', PROPS], ['kitchen.js', KITCHEN], ['app.js', APP]]) {
    const num = (src.match(/<input\b[^>]*type="number"/g) || []).length;
    const im = (src.match(/inputmode="decimal"/g) || []).length;
    if (num > 0) assert.ok(im >= num, `${name}: każde type="number" ma inputmode (${im}/${num})`);
  }
  assert.ok(APP.includes('ensureNumericInputs'), 'dynamiczne pola dostają inputmode przez obserwator');
  assert.ok(APP.includes("setAttribute('inputmode', 'decimal')"));
});

test('S168: przyciski pomocnicze i sekcje na telefonie mają >= 44 px', () => {
  assert.match(S168, /#right details > summary, #left details > summary \{[^}]*min-height:\s*var\(--tap\)/);
  assert.match(S168, /#quote-save-variant, #quote-compare[^{]*\{[^}]*min-height:\s*var\(--tap\)/);
  assert.match(S168, /\.kd-added-banner button \{ min-height: var\(--tap\)/);
  assert.match(S168, /\.plan-toolbar button, \.plan-toolbar select, \.plan-toolbar \.plan-thick \{ min-height: var\(--tap\)/);
  assert.match(CSS, /\.kd-tabs button \{[^}]*min-height:\s*(4[4-9]|[5-9]\d)px/);
});

test('S168: kreator 2D na telefonie — „Wstaw do projektu” nie jest ucięte', () => {
  assert.match(S168, /\.kd-actions #kt-png, \.kd-actions #wd-png, \.kd-actions #cb-png \{ display: none !important; \}/);
  assert.match(S168, /\.kd-actions #kt-insert, \.kd-actions #wd-insert, \.kd-actions #cb-insert \{[^}]*min-width:\s*72px;[^}]*white-space:\s*normal/);
  assert.match(CSS, /\.kd-actions #kt-insert, \.kd-actions #wd-insert, \.kd-actions #cb-insert \{ flex: 1 1 auto; min-width: 0;/);
});

test('S168: fonty treści pomocniczej na telefonie >= 13 px, a ikony mają etykiety', () => {
  assert.match(S168, /\.axis-lock, \.axis-lock > span, \.side-sec summary \{ font-size: 13px; \}/);
  assert.match(S168, /\.props-field label, #right label, #left label[^{]*\{ font-size: 13px; \}/);
  assert.match(S168, /\.kd-sec-title, \.kt-pal-head \{ font-size: 13px; \}/);
  assert.match(S168, /\.fd-hint \{ font-size: 13px; \}/);
  for (const id of ['btn-toggle-left', 'btn-toggle-right', 'btn-file', 'btn-panel-left', 'btn-panel-right', 'btn-more']) {
    const tag = (INDEX.match(new RegExp('<button[^>]*id="' + id + '"[^>]*>')) || [''])[0];
    assert.match(tag, /aria-label="/, '#' + id + ' ma aria-label');
  }
});

test('S168: lewy panel na telefonie — wiersze materiałów i otworów się zawijają', () => {
  assert.match(S168, /\.material-row \{ flex-wrap: wrap/);
  assert.match(S168, /\.material-row \.name \{ flex: 1 1 110px; min-width: 0; \}/);
  assert.match(S168, /\.material-row input\[type="number"\] \{ width: 84px !important/);
  assert.match(S168, /\.opening-row select \{ flex: 1 1 96px; \}/);
  assert.match(S168, /\.opening-row \.opening-num input \{ width: 64px !important/);
});

test('S168: aplikacja rozpoznaje telefon także w landscape (is-mobile/is-touch)', () => {
  assert.ok(APP.includes('w <= 960 && h <= 500'), 'applyUiScale uwzględnia landscape dotykowy');
  assert.ok(APP.includes("classList.toggle('is-mobile', mobile)"));
  assert.ok(APP.includes("classList.toggle('is-touch', touch)"));
});

test('S168: brak regresji desktopu — zmiany S168 są w media queries mobilnych', () => {
  // blok S168 zaczyna się od media query, żadna reguła nie wycieka poza @media
  const firstBrace = S168.indexOf('{');
  assert.match(S168.slice(0, firstBrace), /@media/);
  assert.match(S168.slice(0, firstBrace), /max-width: 820px|pointer: coarse/);
  let depth = 0; let topLevel = 0;
  for (let i = 0; i < S168.length; i++) {
    if (S168[i] === '{') { if (depth === 0) topLevel++; depth++; }
    else if (S168[i] === '}') depth--;
  }
  assert.equal(depth, 0, 'zbalansowane nawiasy w S168');
  // na najwyższym poziomie bloku S168 są wyłącznie @media
  const tops = S168.split('\n').filter((l) => /^[^ @/].*\{/.test(l));
  assert.deepEqual(tops.filter((l) => !/^@media/.test(l)), [], 'tylko @media na najwyższym poziomie S168');
});
