// S526: tryb TV (Samsung/Tizen, pilot D-pad) — karta „Zacznij od pierwszej rzeczy” (#empty-hint, nie-.overlay) nie atakuje ekranu TV,
// a jeśli się pojawi: D-pad ją obsługuje (fokus na przyciskach, OK klika, Powrót zamyka przez #btn-empty-close), góra/dół przewija treść.
// Okna na TV mają większe przyciski (X 56 px, przyciski 52 px). TV nadal pomija intro (introDismiss).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as tv from '../../public/js/tv-mode.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = read('public/app.js');
const DEMOS = read('public/js/app-demos.js');
const TVSRC = read('public/js/tv-mode.js');
const CSS = read('public/style.css');
const S526 = CSS.slice(CSS.indexOf('/* === S526:'));

test('S526 (1): na TV karta #empty-hint i dymek coacha nie atakują ekranu startowego (CSS body.tv-mode)', () => {
  assert.ok(HTML.includes('id="empty-hint"'), 'karta #empty-hint istnieje w DOM');
  assert.ok(HTML.includes('id="btn-empty-close"'), 'przycisk Zamknij karty (#btn-empty-close)');
  const ehTag = HTML.match(/<div id="empty-hint"[^>]*>/);
  assert.ok(ehTag && !/class="[^"]*\boverlay\b/.test(ehTag[0]), '#empty-hint nie jest .overlay (dlatego TV musi ją obsłużyć jawnie)');
  assert.ok(S526.length > 150, 'blok S526 w style.css');
  assert.match(S526, /body\.tv-mode #empty-hint \{ display:\s*none !important; \}/, 'karta pytań schowana w trybie TV (TV ma własny ekran startowy)');
  assert.match(S526, /body\.tv-mode #coach-bubble \{ display:\s*none !important; \}/, 'dymek coacha schowany w TV');
  const noBraces = S526.replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
  const top = noBraces.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('/*') && !l.startsWith('@media') && l !== '{}');
  assert.deepEqual(top, [], 'tylko @media na najwyższym poziomie S526');
});

test('S526 (2): TV pomija intro (nie ma karty z pytaniami przy starcie)', () => {
  const iTv = DEMOS.indexOf('if (ctx.TV_MODE && !new URLSearchParams(location.search).has(\'share\'))');
  assert.ok(iTv > 0, 'blok trybu TV w app-demos.js');
  const block = DEMOS.slice(iTv, iTv + 800);
  assert.ok(block.includes('introDismiss(); // ekran startowy TV zastepuje intro'), 'TV zamyka intro na starcie');
  assert.ok(DEMOS.indexOf('ctx.tvMode.initTvMode({') > iTv, 'initTvMode po introDismiss');
  assert.equal(tv.detectTvMode({ search: '?tv=1', userAgent: '', hoverNone: false }), true, '?tv=1 wymusza tryb TV');
  assert.equal(tv.detectTvMode({ search: '?telewizor=1', userAgent: '', hoverNone: false }), true, '?telewizor=1 wymusza tryb TV');
  assert.equal(tv.detectTvMode({ search: '', userAgent: 'Mozilla/5.0 (SMART-TV; Tizen 6.0)', hoverNone: false }), true, 'Tizen w UA → TV');
  assert.equal(tv.detectTvMode({ search: '', userAgent: 'Mozilla/5.0 (Windows NT 10.0)', hoverNone: false }), false, 'desktop → nie TV');
});

test('S526 (3): #empty-hint traktowana jak okno na TV — D-pad fokusuje, OK klika, Powrót zamyka', () => {
  assert.ok(TVSRC.includes('function topEmptyHint()'), 'helper topEmptyHint');
  assert.ok(TVSRC.includes('function topCard() { return topOverlay() || topEmptyHint(); }'), 'topCard = overlay albo karta #empty-hint');
  assert.ok(TVSRC.includes('const overlay = topCard();'), 'handleKey używa topCard() (D-pad/OK/Powrót na karcie)');
  const iCard = TVSRC.indexOf('const overlay = topCard();');
  const block = TVSRC.slice(iCard, iCard + 900);
  assert.ok(block.includes('if (action === \'back\') {'), 'Powrót obsłużony');
  assert.ok(block.includes("overlay.querySelector('#btn-empty-close, .empty-close')"), 'Powrót klika Zamknij karty (store.dismissEmptyHint)');
  assert.ok(block.includes("if (isDir(action)) { consume(e); moveFocus(action, overlay); return; }"), 'D-pad chodzi po przyciskach karty');
  assert.ok(block.includes("if (action === 'enter') { consume(e); activateFocused(overlay); return; }"), 'OK klika zaznaczony przycisk');
  assert.ok(TVSRC.includes('const ov = topCard();\n      if (ov) { focusFirst(ov); return; }'), 'po otwarciu karty fokus wchodzi na jej pierwszy przycisk');
  assert.ok(TVSRC.includes("if (state.screen === 'home' && !topCard()) focusFirst(homeEl);"), 'karta ma priorytet nad fokusem ekranu domowego TV');
  assert.ok(TVSRC.includes('.tv-nav-focus') || CSS.includes('.tv-nav-focus'), 'widoczny fokus D-pad (.tv-nav-focus)');
});

test('S526 (4): przewijanie D-pad góra/dół — gdy brak kolejnego elementu, treść okna przewija się o ~60%', () => {
  const iMove = TVSRC.indexOf('function moveFocus(dir, scopeArg)');
  const block = TVSRC.slice(iMove, iMove + 1400);
  assert.ok(block.includes('// S526: pilot góra/dół'), 'komentarz S526 w moveFocus');
  assert.ok(block.includes("if (dir === 'up' || dir === 'down') {"), 'tylko góra/dół przewija');
  assert.ok(block.includes("scope.querySelector('.dialog-body, .dialog, [data-tv-scroll]')"), 'przewijany kontener okna (dialog-body/dialog)');
  assert.ok(block.includes('Math.round((box.clientHeight || 120) * 0.6)'), 'stronicowanie ~60% wysokości');
  assert.ok(block.includes("box.scrollTop = Math.max(0, before + (dir === 'down' ? step : -step));"), 'przewinięcie w górę/dół z kontrolą zakresu');
  assert.ok(TVSRC.includes('el.scrollIntoView({ block: \'center\', inline: \'center\' })'), 'fokus przewija element do środka (focusEl)');
});

test('S526 (5): większe przyciski okien na TV (X 56 px, przyciski 52 px)', () => {
  assert.match(S526, /body\.tv-mode \.overlay \.dialog-head \.close, body\.tv-mode \.overlay \.close \{ min-width: 56px; min-height: 56px; font-size: 24px; \}/, 'duży X w oknach TV');
  assert.match(S526, /body\.tv-mode \.overlay button \{ min-height: 52px; \}/, 'przyciski okien >= 52 px');
  assert.match(S526, /body\.tv-mode #empty-hint button \{ min-height: 56px; \}/, 'przyciski karty >= 56 px (gdyby się pokazała)');
});
