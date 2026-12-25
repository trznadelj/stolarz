// S269: Warsztat — jedno okno z zakładkami (Płyty i rozkrój, Zakupy i cena, Montaż, Kontrola).
// Test statyczny: HTML/CSS/JS/i18n. Stare przyciski zostają ukrytymi wyzwalaczami (te same handlery, brak regresji).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = read('public/app.js');

const wsOverlay = HTML.slice(HTML.indexOf('id="overlay-workshop"'), HTML.indexOf('<!-- DRC overlay -->'));
const fm = HTML.slice(HTML.indexOf('id="file-menu"'), HTML.indexOf('<div class="tb-group" id="undo-group">'));
const wsView = HTML.slice(HTML.indexOf('data-fm-view="workshop"'), HTML.indexOf('data-fm-view="help"'));
const helpView = HTML.slice(HTML.indexOf('data-fm-view="help"'), HTML.indexOf('data-fm-view="examples"'));
const panel = (name) => {
  const start = wsOverlay.indexOf('data-ws-panel="' + name + '"');
  const next = ['cut', 'buy', 'install', 'check'].map((n) => wsOverlay.indexOf('data-ws-panel="' + n + '"')).filter((p) => p > start).sort((a, b) => a - b)[0];
  return start >= 0 ? wsOverlay.slice(start, next || wsOverlay.length) : '';
};
const tileTargets = (src) => [...src.matchAll(/data-ws-open="([^"]+)"/g)].map((m) => m[1]);
const tabs = [...wsOverlay.matchAll(/data-ws-tab="([^"]+)"/g)].map((m) => m[1]);

test('S269: menu Warsztat ma jedną pozycję "Warsztat (wszystko)"; stare przyciski ukryte jako wyzwalacze', () => {
  assert.match(wsView, /id="btn-workshop"[^>]*data-icon="[^"]+"[^>]*data-i18n="ws\.open"/, 'widoczna pozycja btn-workshop z ikoną i i18n');
  assert.match(wsView, /<div class="ws-legacy hidden"[^>]*>/, 'stare przyciski w ukrytym kontenerze');
  const legacy = ['btn-bom', 'btn-quote-menu', 'btn-cut-menu', 'btn-assembly-menu', 'btn-shop', 'btn-drc', 'btn-price-list-menu', 'btn-measure-menu', 'btn-package-menu'];
  for (const id of legacy) {
    assert.match(wsView, new RegExp('id="' + id + '"[^>]*data-icon='), 'wyzwalacz ' + id + ' z data-icon w menu Warsztat');
    assert.ok(HTML.includes('id="' + id + '"'), 'brak #' + id);
  }
  // widoczna jest tylko jedna pozycja w grupie Warsztat (poza ukrytym kontenerem)
  const visibleGroup = wsView.slice(0, wsView.indexOf('<div class="ws-legacy hidden"'));
  const visibleBtns = [...visibleGroup.matchAll(/<button[^>]*id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(visibleBtns, ['btn-workshop', 'btn-elevations', 'btn-order-quote'], 'widoczne pozycje w Warsztacie (S293: + Elewacje i Zamów wycenę)');
});

test('S269/S293: Linia komend zostaje w Pomocy; Elewacje i Zamów wycenę w Warsztacie', () => {
  assert.match(helpView, /id="btn-cmd"[^>]*data-icon="[^"]+"[^>]*data-i18n="cmd\.toggle"/, 'Linia komend w Pomocy');
  assert.ok(!/id="btn-cmd"/.test(wsView), 'Linii komend nie ma w Warsztacie');
  assert.ok(!/id="btn-elevations"/.test(helpView), 'Elewacji nie ma w Pomocy (S293)');
  assert.match(wsView, /id="btn-elevations"[^>]*data-icon="[^"]+"[^>]*data-i18n="elv\.open"/, 'Elewacje w Warsztacie');
  assert.match(wsView, /id="btn-order-quote"[^>]*data-icon="[^"]+"[^>]*data-i18n="order\.menu"/, 'Zamów wycenę w Warsztacie');
  // s185: wszystkie pozycje menu burgerowego nadal mają ikony data-icon w obrębie #file-menu
  for (const id of ['btn-elevations', 'btn-cmd', 'btn-bom']) {
    assert.match(fm, new RegExp('<(?:button|label)(?=[^>]*id="' + id + '")(?=[^>]*data-icon=)[^>]*>'), 'data-icon w #file-menu: ' + id);
  }
});

test('S269: okno Warsztat — 4 zakładki z ikonami i panelami; kafle wskazują dotychczasowe przyciski', () => {
  assert.match(wsOverlay, /id="overlay-workshop"[^>]*class="overlay hidden"|class="overlay hidden"[^>]*id="overlay-workshop"|id="overlay-workshop" class="overlay hidden"/, 'overlay z klasą overlay hidden');
  assert.match(wsOverlay, /class="dialog ws-dialog"/, 'duże okno dialog ws-dialog');
  assert.deepEqual(tabs, ['cut', 'buy', 'install', 'check'], 'kolejność zakładek');
  for (const t of tabs) {
    const re = new RegExp('data-ws-tab="' + t + '"[^>]*id="ws-tab-' + t + '"[^>]*>([\\s\\S]*?)</button>');
    const m = wsOverlay.match(re);
    assert.ok(m, 'zakładka ' + t + ' z id ws-tab-' + t);
    assert.match(m[1], /class="ws-ico"/, 'ikona na zakładce ' + t);
    assert.match(m[1], new RegExp('data-i18n="ws\\.tab\\.' + t + '"'), 'etykieta i18n zakładki ' + t);
    assert.match(wsOverlay, new RegExp('id="ws-panel-' + t + '"[^>]*data-ws-panel="' + t + '"'), 'panel ' + t);
  }
  assert.deepEqual(tileTargets(panel('cut')), ['btn-cut-menu', 'btn-bom', 'btn-package-menu'], 'Płyty i rozkrój');
  assert.deepEqual(tileTargets(panel('buy')), ['btn-shop', 'btn-quote-menu', 'btn-price-list-menu'], 'Zakupy i cena');
  assert.deepEqual(tileTargets(panel('install')), ['btn-assembly-menu', 'btn-measure-menu'], 'Montaż');
  assert.deepEqual(tileTargets(panel('check')), ['btn-drc'], 'Kontrola');
  // każdy kafel = przycisk z ikoną i nazwą (i18n) + opisem; cel istnieje jako przycisk-wyzwalacz
  for (const id of tileTargets(wsOverlay)) {
    assert.match(HTML, new RegExp('<button[^>]*id="' + id + '"'), 'cel kafla istnieje: ' + id);
    assert.match(wsOverlay, new RegExp('data-ws-open="' + id + '"[^>]*>[\\s\\S]{0,300}?data-i18n='), 'kafel ma etykietę i18n: ' + id);
  }
  // domyślnie widoczny tylko panel cut, pozostałe ukryte
  assert.match(wsOverlay, /id="ws-panel-cut" data-ws-panel="cut" role="tabpanel"/, 'panel cut widoczny domyślnie');
  for (const t of ['buy', 'install', 'check']) {
    assert.match(wsOverlay, new RegExp('class="ws-panel hidden" id="ws-panel-' + t + '"'), 'panel ' + t + ' ukryty domyślnie');
  }
  assert.match(wsOverlay, /id="ws-drc-badge" class="ws-badge"/, 'licznik DRC na zakładce Kontrola');
  assert.match(wsOverlay, /id="ws-drc-desc"/, 'opis licznika DRC na kaflu');
  assert.match(wsOverlay, /data-close="overlay-workshop"/, 'przycisk zamykania');
});

test('S269: logika okna — te same handlery (click wyzwalacza), zapamiętana zakładka, DRC, Esc/backdrop', () => {
  const start = APP.indexOf('S269:');
  const end = APP.indexOf('materialPicker.initMaterialPicker();', start);
  assert.ok(start > 0 && end > start, 'blok S269 w app.js');
  const js = APP.slice(start, end);
  assert.match(js, /if \(\$\(['"]btn-workshop['"]\)\) \$\(['"]btn-workshop['"]\)\.onclick = wsOpen;/, 'wejście btn-workshop');
  assert.match(js, /localStorage\.getItem\(['"]stolarz_workshop_tab['"]\)/, 'odczyt zapamiętanej zakładki');
  assert.match(js, /localStorage\.setItem\(['"]stolarz_workshop_tab['"], wsActiveTab\)/, 'zapis aktywnej zakładki');
  assert.match(js, /querySelectorAll\(['"]\[data-ws-tab\]['"]\)/, 'przełączanie zakładek');
  assert.match(js, /querySelectorAll\(['"]\[data-ws-panel\]['"]\)/, 'przełączanie paneli');
  assert.match(js, /wsOverlay\.classList\.add\(['"]hidden['"]\)[\s\S]*?const btn = \$\(targetId\)[\s\S]*?if \(btn\) btn\.click\(\);/, 'kafel wywołuje click() dotychczasowego przycisku');
  assert.match(js, /drc\.runDRC\(\)/, 'licznik DRC liczony z runDRC()');
  assert.match(js, /ws-drc-badge/, 'aktualizacja plakietki DRC');
  assert.match(js, /closeFileMenu\(\)/, 'zamknięcie menu po otwarciu okna');
  // Esc i backdrop: globalne handlery .overlay w app.js (bez nowej logiki)
  assert.match(APP, /document\.addEventListener\('keydown',[\s\S]*?Escape[\s\S]*?document\.querySelectorAll\('\.overlay'\)/, 'Esc zamyka najwyższy overlay');
  assert.match(APP, /querySelectorAll\('\.overlay'\)\.forEach\(\(o\) => o\.addEventListener\('pointerdown', \(e\) => \{ if \(e\.target === o\) o\.classList\.add\('hidden'\)/, 'klik w tło zamyka overlay');
  // brak duplikowania logiki: kafle tylko klikają istniejące przyciski (nie wołają openShop/openQuote itd.)
  for (const fn of ['openShop', 'openQuote', 'openCutPage', 'openAssemblyPage', 'openMeasure', 'openPriceList', 'buildPackageAction']) {
    assert.ok(!js.includes(fn + '('), 'blok S269 nie duplikuje ' + fn);
  }
  // stare handlery nadal podpięte
  assert.match(APP, /\$\(['"]btn-bom['"]\)\.onclick/, 'handler btn-bom bez zmian');
  assert.match(APP, /\$\(['"]btn-cut-menu['"]\)\.onclick = openCutPage/, 'handler btn-cut-menu bez zmian');
  assert.match(APP, /\$\(['"]btn-shop['"]\)\.onclick = openShop/, 'handler btn-shop bez zmian');
  assert.match(APP, /\$\(['"]btn-drc['"]\)\.onclick/, 'handler btn-drc bez zmian');
});

test('S269: styl okna — tapy 44px, przewijane zakładki, kafle siatka, pełny ekran na telefonie', () => {
  const start = CSS.indexOf('S269:');
  assert.ok(start > 0, 'blok S269 w style.css');
  const css = CSS.slice(start);
  assert.match(css, /\.ws-tab\s*\{[^}]*min-height:\s*44px/, 'zakładki min. 44 px');
  assert.match(css, /\.ws-tabs\s*\{[^}]*overflow-x:\s*auto/, 'zakładki przewijane w poziomie');
  assert.match(css, /\.ws-tab\s*\{[^}]*flex:\s*1 0 auto/, 'zakładki nie ściskają się poniżej treści');
  assert.match(css, /\.ws-panel\s*\{[^}]*display:\s*grid/, 'kafle w siatce');
  assert.match(css, /\.ws-panel\.hidden\s*\{[^}]*display:\s*none/, 'ukryty panel');
  assert.match(css, /\.ws-tile\s*\{[^}]*min-height:\s*76px/, 'duży kafel');
  assert.match(css, /\.dialog\.ws-dialog\s*\{[^}]*width:\s*min\(980px/, 'duże okno na desktopie');
  assert.match(css, /@media \(max-width: 820px\)[\s\S]*?\.dialog\.ws-dialog\s*\{[^}]*width:\s*100vw[^}]*height:\s*100dvh/, 'pełny ekran na telefonie');
});

test('S269: i18n PL/EN — parzystość kluczy i wszystkie etykiety okna', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'brakujące klucze: ' + JSON.stringify({ pl: par.missingInPl, en: par.missingInEn }));
  const used = [...wsOverlay.matchAll(/data-i18n(?:-aria-label)?="([^"]+)"/g)].map((m) => m[1]);
  const wsKeys = [...new Set(used.filter((k) => k.startsWith('ws.')))];
  assert.ok(wsKeys.length >= 20, 'klucze ws.* w oknie (' + wsKeys.length + ')');
  for (const k of wsKeys) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.notEqual(pl, k, 'PL: ' + k);
    assert.notEqual(en, k, 'EN: ' + k);
  }
  assert.match(i18n.tIn('ws.open', 'pl'), /Warsztat/, 'PL ws.open');
  assert.match(i18n.tIn('ws.tab.cut', 'pl'), /Płyty i rozkrój/, 'PL zakładka 1');
  assert.match(i18n.tIn('ws.tab.buy', 'pl'), /Zakupy i cena/, 'PL zakładka 2');
  assert.match(i18n.tIn('ws.tab.install', 'pl'), /Montaż/, 'PL zakładka 3');
  assert.match(i18n.tIn('ws.tab.check', 'pl'), /Kontrola/, 'PL zakładka 4');
  for (const k of ['ws.tab.cut', 'ws.tab.buy', 'ws.tab.install', 'ws.tab.check', 'ws.title', 'ws.drcIssues', 'ws.drcOk']) {
    assert.notEqual(i18n.tIn(k, 'en'), k, 'EN brak: ' + k);
  }
});
