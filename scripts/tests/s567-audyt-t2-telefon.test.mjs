// S567: poprawki po audycie T2 (telefon) — kadr hero na portret + kadr roboczy po wyjsciu z Prezentacji,
// wejscie do Swiatla/Lawek/Ujec z arkusza Wiecej, kuchnia krok 2, Orbita/Chodzenie 44px, hint Rzutu nad FAB,
// Esc zamyka Wiecej/hub, Linia komend w Wiecej, BOM/Templates mobile, opisy Pelny ekran vs Tryb kinowy, Welcome.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { visibleSections } from '../../public/js/mode-panels.js';
import { sampleShotsFor, applySampleShot, fovForFocal, projectNdc, SHOT_ASPECT } from '../../public/js/shot-library.js';
import { sampleCameraFor } from '../../public/js/sample-camera.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = readAppSrc();
const APP_JS = read('public/app.js');
const RT = read('public/js/app-runtime.js');
const S567 = CSS.slice(CSS.lastIndexOf('/* === S567:'));
const S567B = CSS.slice(CSS.lastIndexOf('/* === S567b:'));

test('S567 (1): kadr hero na portret — hero FOV wg realnego aspect (0,46), desktop/ikony bez zmian', () => {
  const dims = { w: 5000, d: 4000, h: 2600 };
  const name = 'Biały minimalizm z wyspą';
  const def = sampleShotsFor(name, dims);
  const por = sampleShotsFor(name, dims, 0.462);
  assert.ok(def && por, 'kadry dla sceny');
  assert.ok(por.hero.fov > def.hero.fov + 20, 'portret: szerszy pionowy FOV (' + por.hero.fov.toFixed(1) + ' vs ' + def.hero.fov.toFixed(1) + ')');
  assert.ok(Math.abs(por.hero.fov - fovForFocal(por.hero.focal, 0.462)) < 1e-6, 'FOV z ogniskowej i aspectu 0,462');
  assert.ok(por.hero.focal >= 28 && por.hero.focal <= 35, 'hero 28-35 mm');
  const base = sampleCameraFor(name);
  const ndc = projectNdc(por.hero, base.target, 0.462);
  assert.ok(Math.abs(Math.abs(ndc.x) - 1 / 3) < 0.03, 'bohater w 1/3 kadru portret (' + ndc.x.toFixed(3) + ')');
  // domyslnie (desktop) nadal SHOT_ASPECT
  assert.ok(Math.abs(def.hero.fov - fovForFocal(def.hero.focal, SHOT_ASPECT)) < 1e-6, 'domyslny FOV = 16:9');
  // applySampleShot: automatycznie wykrywa portret z scene.camera.aspect (< 0.95), a >= 1 zostawia SHOT_ASPECT
  let fov = 0;
  const mk = (aspect) => ({ camera: { aspect, fov: 50, updateProjectionMatrix() {} }, setCamState() {}, updateRoomVisibility() {} });
  let sc = mk(0.462);
  assert.equal(applySampleShot(sc, name, 'hero', dims), true);
  fov = sc.camera.fov;
  assert.ok(Math.abs(fov - por.hero.fov) < 1e-6, 'applySampleShot na portrecie ustawia portretowy FOV');
  sc = mk(undefined);
  applySampleShot(sc, name, 'hero', dims);
  assert.ok(Math.abs(sc.camera.fov - def.hero.fov) < 1e-6, 'brak aspect (mock/ikony) = domyslny SHOT_ASPECT');
  sc = mk(16 / 9);
  applySampleShot(sc, name, 'hero', dims);
  assert.ok(Math.abs(sc.camera.fov - def.hero.fov) < 1e-6, 'desktop 16:9 bez zmian');
});

test('S567 (1b): wyjscie z Prezentacji/Rzutu do Mebla/Pokoju ustawia kadr roboczy (frameRoom)', () => {
  assert.match(APP, /const leavePresOrPlan = \(prevWorkMode === 'presentation' \|\| prevWorkMode === 'plan'\) && \(mode === 'construction' \|\| mode === 'furniture'\)/, 'warunek wyjscia z Prezentacji/Rzutu');
  assert.match(APP, /if \(leavePresOrPlan\) \{ try \{ scene\.frameRoom\(\); \} catch \(e\) \{\} \}/, 'frameRoom po zmianie trybu');
  const iResize = APP.indexOf("window.dispatchEvent(new Event('resize'));\n    // S567: wyjscie");
  assert.ok(iResize > 0, 'frameRoom po przeliczeniu resize (poprawny aspect)');
  assert.match(APP, /import \{ applySampleShot, iconSceneName \} from '\.\/js\/shot-library\.js'/, 'import bez zmian (ikony 16:9)');
});

test('S567 (2): Prezentacja na telefonie — „Swiatlo i ujecia” w arkuszach Wiecej otwiera panel (Lampki/Slonce/Ujecia)', () => {
  const more = HTML.slice(HTML.indexOf('id="mobile-more"'), HTML.indexOf('id="add-hub"'));
  assert.match(more, /id="mm-pres-light"[^>]*>[\s\S]{0,140}data-i18n="more\.presLight"/, 'przycisk Swiatlo i ujecia w Wiecej');
  assert.ok(more.includes('data-i18n="more.presLightDesc"'), 'opis przycisku');
  assert.ok(APP.includes("if ($('mm-pres-light')) $('mm-pres-light').onclick = () => { closeMobileMore(); const lp = $('left'); if (lp) lp.scrollTop = 0; togglePanel('left'); };"), 'klik otwiera lewy panel (Slońce/Lampki/Ujęcia)');
  assert.ok(S567B && /body\.mode-presentation #mobile-more-body > #mm-pres-light \{[^}]*display:\s*inline-flex !important;[^}]*grid-column:\s*1 \/ -1/.test(S567B), 'widoczny tylko w Prezentacji na telefonie');
  assert.match(S567B, /#mm-pres-light \{ display:\s*none !important; \}/, 'domyslnie ukryty');
  const secs = visibleSections('presentation', null);
  assert.ok(secs.includes('sec-sun') && secs.includes('sec-lamps') && secs.includes('sec-shots'), 'S667: sekcje swiatla (Slonce/Lampki/Ujecia) dostepne w Prezentacji');
  assert.equal(i18n.tIn('more.presLight', 'pl'), 'Światło i ujęcia');
  assert.equal(i18n.tIn('more.presLight', 'en'), 'Light & shots');
});

test('S567 (3): Kreator kuchni krok 2 — tytul sie nie ucina, empty-state po mobilnemu, etykiety elewacji czytelne', () => {
  assert.match(S567, /\.kd-mflow-ttl b \{[^}]*white-space:\s*normal;[^}]*overflow:\s*visible/, 'tytul kroku zawija zamiast ellipsis');
  assert.ok(!/po lewej/.test(i18n.tIn('kt.empty', 'pl')) && !/on the left/.test(i18n.tIn('kt.empty', 'en')), 'empty-state bez „po lewej”');
  assert.ok(i18n.tIn('kt.empty', 'pl').includes('krok 1') && i18n.tIn('kt.empty', 'pl').includes('Dodaj'));
  assert.ok(i18n.tIn('kt.empty', 'en').includes('step 1'));
  assert.match(S567, /\.kd-canvas \{[^}]*overflow:\s*auto !important/, 'rysunek przewijany (do zoomu etykiet)');
  assert.match(S567, /\.kd-canvas svg \{[^}]*min-width:\s*980px/, 'SVG min. 980 px → etykiety ~4x wieksze na 390 px');
});

test('S567 (4): Orbita / Chodzenie maja >= 44 px wysokosci', () => {
  assert.match(S567, /\.pres-nav-btn \{[^}]*height:\s*44px !important;[^}]*min-height:\s*44px;[^}]*min-width:\s*44px/, 'pill Orbita/Chodzenie 44 px');
});

test('S567 (5): Rzut — podpowiedz nad FAB-ami (nie nachodzi na Cofnij ani + Dodaj)', () => {
  assert.match(S567, /#plan-full \.plan-hint \{[^}]*left:\s*10px;[^}]*right:\s*10px;[^}]*bottom:\s*calc\(80px \+ env\(safe-area-inset-bottom\)\)/, 'hint nad FAB (80 px)');
  const hint = CSS.match(/#plan-full \.plan-hint \{([^}]*)\}/g) || [];
  assert.ok(hint.length >= 1, 'regula plan-hint istnieje');
});

test('S567 (6/7): Esc zamyka arkusz Wiecej i hub „Co dodajemy?”; Linia komend dostepna w Wiecej (wg profilu)', () => {
  assert.match(RT, /const mmSheet = ctx\.\$\('mobile-more'\); if \(mmSheet && !mmSheet\.classList\.contains\('hidden'\)\) \{ mmSheet\.classList\.add\('hidden'\); mmSheet\.setAttribute\('aria-hidden', 'true'\); document\.body\.classList\.remove\('more-open'\); return; \}/, 'Esc zamyka Wiecej + more-open');
  assert.match(RT, /const ahSheet = ctx\.\$\('add-hub'\); if \(ahSheet && !ahSheet\.classList\.contains\('hidden'\)\) \{ ahSheet\.classList\.add\('hidden'\); ahSheet\.setAttribute\('aria-hidden', 'true'\); document\.body\.classList\.remove\('add-hub-open'\); return; \}/, 'Esc zamyka hub Dodaj');
  const more = HTML.slice(HTML.indexOf('id="mobile-more"'), HTML.indexOf('id="add-hub"'));
  assert.match(more, /id="mm-cmd"[^>]*>[\s\S]{0,120}data-i18n="more\.cmd"/, 'przycisk Linia komend w Wiecej');
  assert.ok(APP.includes("if ($('mm-cmd')) $('mm-cmd').onclick = () => { closeMobileMore(); const c = $('cmd-bar'); if (!c) return; c.style.display = ''; c.classList.remove('hidden');"), 'klik pokazuje pasek komend');
  assert.match(APP, /const mmCmdBtn = \$\('mm-cmd'\); if \(mmCmdBtn\) mmCmdBtn\.classList\.toggle\('hidden', cfg\.commandLine === false\);/, 'profil commandLine=false ukrywa mm-cmd');
  assert.equal(i18n.tIn('more.cmd', 'pl'), 'Linia komend');
});

test('S567 (8): BOM mobile — X >= 44 px, pasek akcji nie zaslania ostatniego wiersza', () => {
  assert.match(S567, /#overlay-bom \.dialog-head \.close \{[^}]*width:\s*44px !important;[^}]*min-width:\s*44px !important;[^}]*height:\s*44px !important;[^}]*min-height:\s*44px !important/, 'X 44x44');
  assert.match(S567, /#overlay-bom \.bom-actions-s189 \{[^}]*position:\s*static !important;[^}]*padding:\s*10px 0 calc\(6px \+ env\(safe-area-inset-bottom\)\) !important/, 'pasek akcji w przeplywie (bez zaslaniania)');
  assert.match(S567, /#overlay-bom \.dialog-body \{[^}]*padding-bottom:\s*calc\(18px \+ env\(safe-area-inset-bottom\)\) !important/, 'odstep na dole tabeli');
});

test('S567 (9): Szablony mobile — Zapisz/Eksport/Import biblioteki widoczne', () => {
  assert.match(S567, /\.tpl-user-tools > button, \.tpl-user-tools > \.tpl-user-import \{[^}]*display:\s*inline-flex !important/, 'wszystkie 3 przyciski biblioteki widoczne na telefonie');
  const tools = HTML.slice(HTML.indexOf('class="tpl-user-tools"'), HTML.indexOf('id="tpl-creators"'));
  for (const id of ['userlib-save-btn', 'userlib-export-btn', 'userlib-import-input']) assert.ok(tools.includes(id), 'element ' + id + ' w narzedziach biblioteki');
});

test('S567 (10): „Wiecej” — opisy rozrozniaja Pelny ekran i Tryb kinowy', () => {
  const more = HTML.slice(HTML.indexOf('id="mobile-more"'), HTML.indexOf('id="add-hub"'));
  assert.ok(more.includes('data-i18n="more.fsDesc"'), 'opis Pelnego ekranu');
  assert.ok(HTML.includes('data-i18n="more.cinemaDesc"'), 'opis Trybu kinowego');
  assert.ok(i18n.tIn('more.fsDesc', 'pl').includes('paski przeglądarki'));
  assert.ok(i18n.tIn('more.cinemaDesc', 'pl').includes('interfejs aplikacji'));
  assert.ok(i18n.tIn('more.fsDesc', 'en') && i18n.tIn('more.cinemaDesc', 'en'));
  assert.match(S567, /#mobile-more-body \.mm-desc \{[^}]*display:\s*block;[^}]*flex-basis:\s*100%/, 'opis jako druga linia przycisku');
  assert.match(S567, /#mobile-more-body > \.mm-extra-btn, #mobile-more-body > button\.tb-toggle \{[^}]*flex-wrap:\s*wrap/, 'przyciski zawijaja opis');
});

test('S567 (11): Welcome na telefonie — tresc wysrodkowana w pionie (bez ~370 px pustki)', () => {
  assert.match(S567, /#overlay-intro \{ align-items:\s*center !important; \}/, 'intro wysrodkowane w pionie');
  assert.match(S567, /#overlay-intro \.dialog \{ margin:\s*auto 0; \}/, 'dialog na srodku');
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet PL/EN: ' + JSON.stringify({ pl: par.missingInPl, en: par.missingInEn }));
});
