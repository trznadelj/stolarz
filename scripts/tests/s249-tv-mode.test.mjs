// S249: tryb telewizora (Samsung Tizen, pilot D-pad) — test szybki (bez przegladarki).
// Czyste funkcje: detekcja UA/?tv=1, klawisze Tizen, nawigacja przestrzenna; statycznie CSS/JS integracja.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as tv from '../../public/js/tv-mode.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const CSS = read('public/style.css');
const APP = read('public/app.js');
const TVJS = read('public/js/tv-mode.js');
const s249Start = CSS.indexOf('S249: TRYB TELEWIZORA');
function balancedBlock(src, start) {
  if (start < 0) return '';
  const open = src.indexOf('{', start);
  if (open < 0) return '';
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) return src.slice(start, i + 1); }
  }
  return src.slice(start);
}
// Blok S249 wyodrebniony nawiasami — inne zadania moga dopisywac wlasny CSS za nim.
const S249 = balancedBlock(CSS, s249Start);

const rect = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height, width, height });

const TIZEN_UA = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) Version/6.0 TV Safari/537.36';
const SAMSUNG_DESKTOP_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/24.0 Chrome/117.0.0.0 Safari/537.36';
const SAMSUNG_MOBILE_UA = 'Mozilla/5.0 (Linux; Android 13; SM-S901B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36';
const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

test('S249: blok CSS TV — tylko @media na najwyzszym poziomie, zbalansowane nawiasy', () => {
  assert.ok(s249Start > CSS.indexOf('S246: male telefony'), 'S249 po S246');
  assert.ok(S249.length > 4000, 'blok S249 w style.css');
  let depth = 0;
  for (const ch of S249) { if (ch === '{') depth++; else if (ch === '}') depth--; }
  assert.equal(depth, 0, 'zbalansowane nawiasy');
  const tops = S249.split('\n').filter((l) => /^[^ @\/].*\{/.test(l));
  assert.deepEqual(tops.filter((l) => !/^@media/.test(l)), [], 'tylko @media na najwyzszym poziomie (S245/S246 skanuja ogon)');
  assert.match(S249.slice(0, S249.indexOf('{')), /@media/);
});

test('S249: detekcja TV — UA SmartTV/Tizen/SamsungBrowser + brak hover albo ?tv=1 / ?telewizor=1', () => {
  assert.equal(tv.detectTvMode({ search: '', userAgent: TIZEN_UA, hoverNone: true }), true, 'Tizen + hover none');
  assert.equal(tv.detectTvMode({ search: '', userAgent: TIZEN_UA, hoverNone: false }), true, 'Tizen (stary TV moze nie raportowac hover)');
  assert.equal(tv.detectTvMode({ search: '', userAgent: 'Mozilla/5.0 (SMART-TV; Linux) AppleWebKit/537.36', hoverNone: true }), true, 'SmartTV');
  assert.equal(tv.detectTvMode({ search: '', userAgent: SAMSUNG_DESKTOP_UA, hoverNone: true }), true, 'SamsungBrowser bez Mobile + brak hover');
  assert.equal(tv.detectTvMode({ search: '', userAgent: SAMSUNG_DESKTOP_UA, hoverNone: false }), false, 'SamsungBrowser z myszka to nie TV');
  assert.equal(tv.detectTvMode({ search: '', userAgent: SAMSUNG_MOBILE_UA, hoverNone: true }), false, 'telefon z SamsungBrowser to nie TV');
  assert.equal(tv.detectTvMode({ search: '', userAgent: CHROME_UA, hoverNone: true }), false, 'zwykly Chrome bez tokenu TV');
  assert.equal(tv.detectTvMode({ search: '?tv=1', userAgent: CHROME_UA, hoverNone: false }), true, '?tv=1 wymusza');
  assert.equal(tv.detectTvMode({ search: '?telewizor=1', userAgent: CHROME_UA, hoverNone: false }), true, '?telewizor=1 wymusza');
  assert.equal(tv.detectTvMode({ search: '?tv=0', userAgent: TIZEN_UA, hoverNone: true }), false, '?tv=0 wylacza');
});

test('S249: klawisze pilota — strzalki, OK/Enter, Powrot (Tizen 10009 / 461 / Escape)', () => {
  assert.equal(tv.keyAction({ key: 'ArrowLeft' }), 'left');
  assert.equal(tv.keyAction({ key: 'ArrowRight' }), 'right');
  assert.equal(tv.keyAction({ key: 'ArrowUp' }), 'up');
  assert.equal(tv.keyAction({ key: 'ArrowDown' }), 'down');
  assert.equal(tv.keyAction({ keyCode: 37 }), 'left');
  assert.equal(tv.keyAction({ keyCode: 39 }), 'right');
  assert.equal(tv.keyAction({ key: 'Enter', keyCode: 13 }), 'enter');
  assert.equal(tv.keyAction({ keyCode: 13 }), 'enter');
  assert.equal(tv.keyAction({ keyCode: 294, key: 'Unidentified' }), 'enter');
  assert.equal(tv.keyAction({ keyCode: 66, key: 'Unidentified' }), 'enter', 'Android ENTER / pilot TV');
  assert.equal(tv.keyAction({ keyCode: 23, key: 'Unidentified' }), 'enter', 'DPAD_CENTER');
  assert.equal(tv.keyAction({ key: 'OK' }), 'enter');
  assert.equal(tv.keyAction({ key: 'Select' }), 'enter');
  assert.equal(tv.keyAction({ key: 'Unidentified', code: 'Select' }), 'enter');
  for (const ev of [{ keyCode: 10009 }, { keyCode: 461 }, { key: 'Escape' }, { key: 'BrowserBack' }, { key: 'Back' }]) {
    assert.equal(tv.keyAction(ev), 'back', JSON.stringify(ev));
  }
  assert.equal(tv.keyAction({ key: 'KeyV', code: 'KeyV' }), null, 'V/X/P/M nie sa przechwytywane jako nawigacja TV');
  assert.equal(tv.keyAction({ key: 'F5' }), null);
  assert.equal(tv.isFieldTarget({ tagName: 'INPUT' }), true);
  assert.equal(tv.isFieldTarget({ tagName: 'TEXTAREA' }), true);
  assert.equal(tv.isFieldTarget({ tagName: 'SELECT' }), true);
  assert.equal(tv.isFieldTarget({ tagName: 'BUTTON' }), false);
  assert.equal(tv.isFieldTarget({ tagName: 'DIV', isContentEditable: true }), true);
});

test('S249: nawigacja przestrzenna — najblizszy element w kierunku, bez skokow w bok', () => {
  const tl = rect(0, 0, 200, 100), tm = rect(220, 0, 200, 100), tr = rect(440, 0, 200, 100);
  const bl = rect(0, 120, 200, 100), bm = rect(220, 120, 200, 100), br = rect(440, 120, 200, 100);
  const items = [{ el: 'tl', rect: tl }, { el: 'tm', rect: tm }, { el: 'tr', rect: tr }, { el: 'bl', rect: bl }, { el: 'bm', rect: bm }, { el: 'br', rect: br }];
  const pick = (from, dir) => { const c = tv.pickSpatialCandidate(from, items, dir); return c ? c.el : null; };
  assert.equal(pick(tl, 'right'), 'tm', 'w prawo: sasiad w tym samym rzedzie');
  assert.equal(pick(tm, 'right'), 'tr');
  assert.equal(pick(tm, 'left'), 'tl');
  assert.equal(pick(tl, 'left'), null, 'krawedz: zostaje fokus');
  assert.equal(pick(tl, 'up'), null, 'gorny rzad: zostaje fokus');
  assert.equal(pick(tl, 'down'), 'bl', 'w dol: ta sama kolumna');
  assert.equal(pick(tm, 'down'), 'bm');
  assert.equal(pick(tr, 'down'), 'br');
  assert.equal(pick(tl, 'right'), 'tm', 'kandydaci za aktualnym nie wygrywaja');
  // Pusta lista / brak kandydata
  assert.equal(tv.pickSpatialCandidate(tl, [], 'right'), null);
  assert.equal(tv.pickSpatialCandidate(tl, [{ el: 'x', rect: rect(0, 0, 0, 0) }], 'right'), null);
  // Lista pionowa: dol z pierwszego przechodzi na drugi, nie przeskakuje na trzeci.
  const list = [{ el: 'a', rect: rect(0, 0, 400, 80) }, { el: 'b', rect: rect(0, 100, 400, 80) }, { el: 'c', rect: rect(0, 200, 400, 80) }];
  assert.equal(tv.pickSpatialCandidate(list[0].rect, list, 'down').el, 'b');
  assert.equal(tv.pickSpatialCandidate(list[1].rect, list, 'up').el, 'a');
  assert.equal(tv.pickSpatialCandidate(list[2].rect, list, 'down'), null);
});

test('S249: przyklady TV — 8 przykladow z istniejacymi miniaturami i opisami', () => {
  assert.equal(tv.TV_EXAMPLES.length, 8);
  const slugs = new Set();
  for (const ex of tv.TV_EXAMPLES) {
    assert.ok(ex.slug && !slugs.has(ex.slug), 'unikalny slug: ' + ex.slug);
    slugs.add(ex.slug);
    assert.ok(ex.name && ex.name.length >= 3, 'nazwa');
    assert.ok(ex.desc && ex.desc.length >= 40, 'opis: ' + ex.slug);
    assert.ok(ex.meta && ex.meta.length >= 8, 'metryka: ' + ex.slug);
    assert.ok(ex.image.startsWith('icons/rooms/'), 'miniatura: ' + ex.slug);
    assert.ok(fs.existsSync(new URL('../../public/' + ex.image, import.meta.url)), 'plik miniatury istnieje: ' + ex.image);
  }
  for (const slug of ['kuchnia', 'kuchnia-z-wyspa', 'salon', 'mieszkanie-blok']) assert.ok(slugs.has(slug), 'przyklad ' + slug);
});

test('S249: ekran startowy TV — kafle 240x270 (Przyklady / Nowy projekt / Wczytaj), pierwszy fokus', () => {
  assert.ok(TVJS.includes('id="tv-home"'), 'sekcja ekranu startowego');
  assert.ok(TVJS.includes('data-tv-action="examples"') && TVJS.includes('data-tv-action="new"') && TVJS.includes('data-tv-action="load"'), '3 kafle');
  assert.ok(TVJS.includes('<b>Przykłady</b>') && TVJS.includes('<b>Nowy projekt</b>') && TVJS.includes('<b>Wczytaj</b>'), 'etykiety kafli');
  assert.ok(TVJS.includes('GALERIA 3D'), 'kafel Przyklady opisany');
  assert.ok(TVJS.includes('focusFirst(homeEl)'), 'pierwszy element dostaje fokus po starcie');
  assert.ok(TVJS.includes("if (action === 'examples') { showGallery(state.galleryIndex); return; }"), 'Przyklady otwieraja galerie');
  assert.ok(TVJS.includes("if (action === 'new')"), 'Nowy projekt');
  assert.ok(TVJS.includes("if (action === 'load')"), 'Wczytaj');
  // CSS: kafle wysokie, teksty duze, kontrast
  // Skala TV 1080p z 3 m: kafle 240 x 270, tytuly 28-32 px, opisy 16-18 px (nie 46/26 px jak w pierwszej wersji).
  assert.match(S249, /\.tv-home-tiles \{[^}]*justify-content: center;[^}]*gap: 24px;/);
  assert.match(S249, /\.tv-tile \{[^}]*flex: 0 0 240px;[^}]*width: 240px;[^}]*min-height: 270px;[^}]*padding: 22px;/);
  assert.match(S249, /\.tv-tile b \{[^}]*font-size: 30px;/);
  assert.match(S249, /\.tv-tile-desc \{[^}]*font-size: 17px;[^}]*color: #d5d8e0;/);
  assert.match(S249, /\.tv-home-title \{[^}]*font-size: 32px;/);
  assert.match(S249, /\.tv-home-sub \{[^}]*font-size: 18px;/);
  assert.match(S249, /\.tv-home-foot \{[^}]*font-size: 16px;/);
});

test('S249: focus ring 4 px + powiekszenie aktywnego elementu (kontrast na ciemnym tle)', () => {
  assert.match(S249, /body\.tv-mode button:focus,[\s\S]*?outline: 4px solid #ffd54a !important;/);
  assert.match(S249, /outline-offset: 4px !important;/);
  assert.match(S249, /box-shadow: 0 0 0 7px rgba\(8, 9, 12, \.95\), 0 0 34px 10px rgba\(255, 213, 74, \.55\) !important;/);
  assert.match(S249, /body\.tv-mode \.tv-nav-focus,\s*body\.tv-mode \.tv-tile:focus,\s*body\.tv-mode \.tv-thumb:focus,\s*body\.tv-mode \.tv-btn:focus \{ transform: scale\(1\.045\); \}/);
  assert.ok(TVJS.includes("el.classList.add('tv-nav-focus')"), 'klasa fokusu TV');
});

test('S249: galeria — duzy podglad, opis, lewo/prawo zmienia pokoj, OK otwiera podglad 3D', () => {
  assert.ok(TVJS.includes('id="tv-gallery"') && TVJS.includes('id="tv-gallery-img"') && TVJS.includes('id="tv-gallery-title"') && TVJS.includes('id="tv-gallery-desc"'), 'elementy galerii');
  assert.ok(TVJS.includes("if (action === 'left') { if (!e.repeat) cycleGallery(-1); return; }"), 'lewo w galerii');
  assert.ok(TVJS.includes("if (action === 'right') { if (!e.repeat) cycleGallery(1); return; }"), 'prawo w galerii');
  assert.ok(TVJS.includes("if (action === 'enter') { openPreview(state.galleryIndex); return; } // OK zawsze otwiera"), 'OK otwiera podglad 3D (takze gdy pilot ustawi repeat)');
  assert.ok(!TVJS.includes("if (!e.repeat) openPreview(state.galleryIndex)"), 'brak blokady repeat na OK w galerii');
  assert.ok(TVJS.includes("if (state.screen === 'gallery' && !state.busy) openPreview(i);"), 'klik w miniaturę (natywny Enter) tez otwiera podglad');
  assert.match(S249, /\.tv-gallery-main \{[^}]*grid-template-columns: minmax\(0, 1\.45fr\) minmax\(340px, \.9fr\);/);
  assert.match(S249, /\.tv-gallery-head h2 \{[^}]*font-size: 32px;/);
  assert.match(S249, /\.tv-gallery-info h3 \{[^}]*font-size: 30px;[^}]*text-transform: none;/);
  assert.match(S249, /\.tv-gallery-info p \{[^}]*font-size: 18px;/);
  assert.match(S249, /\.tv-thumb \{[^}]*min-height: 96px;/);
  assert.match(S249, /\.tv-thumb b \{[^}]*font-size: 14px;/);
});

test('S249: podglad 3D — karta <=28vw, lewo/prawo przelacza pokoje (nie obraca), OK wchodzi w Prezentacje', () => {
  assert.ok(TVJS.includes('id="tv-preview"') && TVJS.includes('id="tv-preview-enter"') && TVJS.includes('id="tv-preview-title"') && TVJS.includes('id="tv-preview-desc"'), 'karta podgladu');
  assert.ok(TVJS.includes("if (isShotFocused()) { if (!e.repeat) cycleShotBy(action === 'left' ? -1 : 1); }"), 'na przycisku Ujecia lewo/prawo zmienia ujecie');
  assert.ok(TVJS.includes("else if (!e.repeat) cyclePreview(action === 'left' ? -1 : 1);"), 'lewo/prawo w podgladzie zmienia pokoj');
  assert.ok(!TVJS.includes('onOrbit'), 'brak obrotu kamery strzalkami (onOrbit usuniete)');
  assert.ok(!TVJS.includes('onZoom'), 'brak zoomu strzalkami (onZoom usuniete)');
  assert.ok(TVJS.includes("if (action === 'back') { showGallery(state.previewIndex); return; }"), 'Powrot z podgladu -> galeria');
  assert.ok(TVJS.includes("if (action === 'back') { showHome(); return; }"), 'Powrot z Prezentacji -> menu TV');
  assert.ok(TVJS.includes('function enterPresentation()'), 'wejscie w Prezentacje');
  assert.ok(TVJS.includes("state.screen = 'presenting';"), 'stan Prezentacji');
  assert.ok(TVJS.includes("if (typeof o.onCinema === 'function') o.onCinema(true);"), 'tryb kinowy (czysty widok)');
  assert.match(S249, /\.tv-preview-card \{[^}]*left: 42px;[^}]*top: 42px;[^}]*width: clamp\(250px, 28vw, 360px\);/);
  assert.match(S249, /\.tv-preview-card p \{[^}]*font-size: 17px;/);
  assert.match(S249, /\.tv-preview-card h2 \{[^}]*font-size: 30px;/);
  assert.match(S249, /\.tv-btn \{[^}]*min-height: 56px;[^}]*font-size: 20px;/);
  assert.match(S249, /\.tv-preview-hints, \.tv-hud-hints \{ display: none !important; \}/, 'stary pasek podpowiedzi nie zaslania karty');
});

test('S249: Prezentacja TV — bez obrotu strzalkami, D-pad wybiera przyciski, lewo/prawo zmienia pokoj/ujecie', () => {
  assert.ok(TVJS.includes("if (action === 'up' || action === 'down') { if (!e.repeat) moveDockFocus(action === 'down' ? 1 : -1); return; }"), 'gora/dol wybiera przyciski doku');
  assert.ok(TVJS.includes("if (isShotFocused()) { if (!e.repeat) cycleShotBy(action === 'left' ? -1 : 1); }"), 'lewo/prawo na Ujeciach zmienia ujecie');
  assert.ok(TVJS.includes("else if (!e.repeat) cyclePreview(action === 'left' ? -1 : 1);"), 'lewo/prawo zmienia pokoj takze w Prezentacji');
  assert.ok(TVJS.includes("if (action === 'enter') {\n        const a = doc.activeElement;\n        if (a && a !== doc.body && typeof a.click === 'function') a.click(); else focusDock(0);\n        return;\n      }"), 'OK klika wybrany przycisk akcji');
  assert.ok(TVJS.includes("setTimeout(() => { if (state.screen === 'presenting') focusDock(0); }, 0);"), 'fokus startuje na docku w Prezentacji');
  assert.ok(!TVJS.includes('obrót kamery'), 'HUD nie obiecuje obrotu strzalkami');
  assert.ok(TVJS.includes('id="tv-hud"') && TVJS.includes('id="tv-dock"'), 'HUD + dock akcji');
  assert.match(S249, /\.tv-hud-title \{[^}]*font-size: 26px;/);
  // Przyciski trybu Prezentacja na TV (>=64 px): Noc/Dzien, Ujecia, Obroc, Pelny ekran, Menu
  for (const act of ['daynight', 'shot', 'rotate', 'fullscreen', 'menu']) assert.ok(TVJS.includes('data-tv-act="' + act + '"'), 'przycisk ' + act);
  assert.ok(TVJS.includes('☀ Dzień') && TVJS.includes('🌙 Noc'), 'Noc/Dzien');
  assert.ok(TVJS.includes('🎥 Ujęcia: ') && TVJS.includes('↻ Obróć') && TVJS.includes('⛶ Pełny ekran') && TVJS.includes('☰ Menu'), 'etykiety akcji');
  assert.ok(TVJS.includes("if (act === 'daynight')") && TVJS.includes("if (act === 'shot')") && TVJS.includes("if (act === 'rotate')") && TVJS.includes("if (act === 'fullscreen')") && TVJS.includes("if (act === 'menu')"), 'obsluga akcji');
  assert.match(S249, /\.tv-act \{[^}]*min-height: 64px;/);
  assert.match(S249, /\.tv-dock \{[^}]*position: fixed; right: 24px; bottom: 18px;/);
  assert.match(S249, /\.tv-dock-buttons \{[^}]*justify-content: flex-end;/);
  // app.js: obrot tylko przez przycisk (onRotate), Ujecia/Noc-Dzien/Pelny ekran przez callbacki
  assert.ok(APP.includes('onRotate: () => { try { scene.rotateView(15); tvPaintBackdrop(); } catch (err) {} },'), 'Obroc = scene.rotateView(15) tylko z przycisku');
  assert.ok(!APP.includes('onOrbit:') && !APP.includes('onZoom:'), 'brak obrotu/zoomu strzalkami w app.js');
  assert.ok(APP.includes('const TV_SHOTS = ['), 'presety Ujec');
  assert.ok(APP.includes("onShot: (dir) => tvApplyShot(tvShotIndex + (dir < 0 ? -1 : 1)"), 'Ujecia z pilotem');
  assert.ok(APP.includes('onDayNight: tvDayNight') && APP.includes('onFullscreen: tvToggleFullscreen'), 'Noc/Dzien i pelny ekran');
  assert.ok(APP.includes('const tvApplyShot = (idx, opts) => {'), 'kadrowanie presetow');
  assert.ok(APP.includes('tvShiftCam(compact ? 0.11 : 0.09)'), 'scena przesunieta w prawo obok karty w podgladzie');
  assert.ok(APP.includes('new THREE.CanvasTexture(c)'), 'spojne tlo sceny TV (gradient)');
});

test('S249: nawigacja pilotem — keydown na document, Enter klika, Back zamyka overlay, pola zostawione natywnie', () => {
  assert.ok(TVJS.includes("doc.addEventListener('keydown', handleKey, true);"), 'keydown capture na document');
  assert.ok(TVJS.includes("if (isFieldTarget(e.target)) return;"), 'pola (input/select/textarea) maja priorytet natywny');
  assert.ok(TVJS.includes('if (dialogWithFieldsOpen()) return;'), 'dialog z polami zostawia normalne klawisze');
  assert.ok(TVJS.includes("if (active && typeof active.click === 'function') active.click();"), 'Enter/OK klika aktywny element');
  assert.ok(TVJS.includes('if (e.stopImmediatePropagation) e.stopImmediatePropagation();'), 'priorytet nad skrotami V/X/P/M w tv-mode');
  assert.ok(TVJS.includes("if (action === 'back') { consume(e); overlay.classList.add('hidden'); restoreFocusSoon(); return; }"), 'Back zamyka overlay');
  assert.ok(TVJS.includes("const list = Array.prototype.slice.call(doc.querySelectorAll('.overlay:not(.hidden)')).filter(isVisible);"), 'widoczne overlaye');
  assert.ok(TVJS.includes("if (state.screen === 'home') focusFirst(homeEl);"), 'powrot fokusu do menu TV');
  assert.ok(TVJS.includes('const TIZEN_BACK_CODES = [10009, 461, 27];'), 'Back Tizen 10009/461 + Escape');
  assert.ok(TVJS.includes("if (state.busy) { consume(e); return; }"), 'podczas ladowania nie klika sie w tle');
});

test('S249: integracja app.js — ?tv=1 / UA, klasa na body, tryb Szybki (S211), ladowanie przykladow', () => {
  assert.ok(APP.includes("import * as tvMode from './js/tv-mode.js';"), 'import modulu');
  assert.ok(APP.includes('const TV_MODE = tvMode.detectTvMode({'), 'detekcja');
  assert.ok(APP.includes("if (TV_MODE && document.body) document.body.classList.add('tv-mode');"), 'klasa tv-mode na body');
  assert.ok(APP.includes('if (scene.setFastRender) scene.setFastRender(true);'), 'TV domyslnie tryb Szybki (bez swiatel)');
  assert.ok(APP.includes('if (scene.setPhotoreal) scene.setPhotoreal(false);'), 'TV bez ciezkiego fotorealizmu');
  assert.ok(APP.includes('introDismiss(); // ekran startowy TV zastepuje intro'), 'intro nie zaslania ekranu TV');
  assert.ok(APP.includes('window.__tvMode = tvMode.initTvMode({'), 'start UI TV');
  assert.ok(APP.includes("withBusySync('Wczytuję przykład…', run);"), 'ladowanie przykladu z overlayem postepu');
  assert.ok(APP.includes("else if (target.kind === 'kuchnia-szawlowa') loadKuchniaSzawlowaSample();"), 'obslugiwany przyklad kuchnia szawlowa');
  assert.ok(APP.includes("applyWorkMode('presentation');\n          applyViewUI('persp');"), 'przyklad w Prezentacji');
  assert.ok(APP.includes('onCinema: (on) => { try { toggleCinema(!!on); } catch (err) {} }'), 'czysty widok');
  assert.ok(APP.includes('onDayNight: tvDayNight') && APP.includes('onEnterPresentation: () => tvApplyShot(tvShotIndex, { presenting: true })'), 'akcje TV podpiete w app.js');
  assert.ok(APP.includes("onNew: () => {"), 'Nowy projekt');
  assert.ok(APP.includes('introDismiss();\n        store.pushUndo(\'Nowy projekt\');'), 'Nowy projekt bez confirm na TV');
  assert.ok(APP.includes('store.applyProjectData(store.emptyState());'), 'pusty projekt');
  // Domyslny TV nie pokazuje menu startowego, gdy przyszlismy z ?demo=... (od razu Prezentacja)
  assert.ok(APP.includes("const tvInitial = tvDemo && tvDemo.target ? (tvDemo.mode === 'presentation' ? 'presenting' : 'editor') : 'home';"), 'link ?demo+tv');
  assert.ok(APP.includes("if (TV_MODE && !new URLSearchParams(location.search).has('share')) {"), 'share-view nie jest przechwytywane');
});

test('S249: czysty widok TV — ukryte paski edycji/mobile w ekranach TV, bez regresji S245/S246', () => {
  assert.match(S249, /body\.tv-mode #mode-seg-mobile,\s*body\.tv-mode #mode-select-mobile,\s*body\.tv-mode #fab-add,\s*body\.tv-mode #btn-more,\s*body\.tv-mode #btn-panel-left,\s*body\.tv-mode #btn-panel-right,\s*body\.tv-mode #mobile-more \{ display: none !important; \}/);
  assert.match(S249, /body\.tv-mode\.tv-home-open #topbar,\s*body\.tv-mode\.tv-gallery-open #topbar,\s*body\.tv-mode\.tv-preview-open #topbar,\s*body\.tv-mode\.tv-presenting #topbar,/);
  assert.match(S249, /body\.tv-mode\.tv-preview-open #left,[\s\S]*?body\.tv-mode\.tv-presenting #right,/);
  assert.match(S249, /body\.tv-mode\.tv-home-open #layout,\s*body\.tv-mode\.tv-gallery-open #layout,\s*body\.tv-mode\.tv-preview-open #layout,\s*body\.tv-mode\.tv-presenting #layout \{ grid-template-columns: 1fr !important; \}/);
  assert.ok(S249.includes('body.tv-mode.tv-presenting #btn-cinema-exit'), 'wlasny HUD zamiast przycisku kinowego');
  // Plik testow nadal przestrzega konwencji @browser dla testu przegladarkowego
  const browserTest = read('scripts/tests/s249-tv-browser.test.mjs');
  assert.match(browserTest.slice(0, 400), /@browser/, 'test przegladarkowy oznaczony @browser');
  assert.ok(browserTest.includes("path.join(OUT, 's249-start.png')"), 'zrzut startu 1920x1080');
  assert.ok(browserTest.includes("path.join(OUT, 's249-presentation.png')"), 'zrzut Prezentacji');
  assert.ok(browserTest.includes("path.join(OUT, 's249-focus.png')"), 'zrzut focus ringu');
  assert.ok(browserTest.includes("path.join(OUT, 's249-start-960.png')"), 'zrzut startu 960x540');
  assert.ok(browserTest.includes("path.join(OUT, 's249-preview-960.png')"), 'zrzut podgladu 960x540');
  assert.ok(browserTest.includes("path.join(OUT, 's249-presentation-960.png')"), 'zrzut Prezentacji 960x540');
  assert.ok(browserTest.includes("const small = await browser.newPage();"), 'test viewportu 960x540');
  assert.ok(browserTest.includes("await small.setViewport({ width: 960, height: 540, deviceScaleFactor: 1 });"), 'viewport 960x540');
});
