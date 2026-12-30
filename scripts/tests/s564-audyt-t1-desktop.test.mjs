// S564: poprawki po audycie T1 (desktop) — miniatury przykladow i nazwa Prezentacja, okno Jezyk,
// paleta kuchni 2D, jeden modal startowy, linia komend (X/Esc/placeholder), empty-state Elewacji,
// tooltip Asyst, etykiety BOM, toast paczki ZIP, AI mebel (jedno CTA), EN (file input/title).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = readAppSrc();
const APP_JS = read('public/app.js');
const RT = read('public/js/app-runtime.js');
const DEMOS = read('public/js/app-demos.js');
const AI = read('public/js/app-ai-furniture.js');
const ELEV = read('public/js/plan-elevations.js');
const S564 = CSS.slice(CSS.lastIndexOf('/* === S564:'));

test('S564 (1): przyklady — miniatury bez lazy + plakietka „Prezentacja” zamiast „Render 3D”; nazwa menu bez HDRI', () => {
  const roomThumb = DEMOS.slice(DEMOS.indexOf('const roomThumb = (name) =>'), DEMOS.indexOf('const roomThumb = (name) =>') + 700);
  const menuThumb = DEMOS.slice(DEMOS.indexOf('const menuThumb = (name) =>'), DEMOS.indexOf('const menuThumb = (name) =>') + 700);
  assert.ok(roomThumb && menuThumb, 'funkcje miniatur w app-demos.js');
  assert.ok(!roomThumb.includes('loading="lazy"'), 'roomThumb: bez lazy (od razu dekodowane po otwarciu okna)');
  assert.ok(!menuThumb.includes('loading="lazy"'), 'menuThumb: bez lazy');
  assert.ok(roomThumb.includes('room-render-badge') && roomThumb.includes('data-i18n="room.renderBadge"') && roomThumb.includes('Prezentacja'), 'plakietka Prezentacja na kaflu');
  assert.ok(!roomThumb.includes('Render 3D'), 'stara nazwa Render 3D usunieta z kafli');
  assert.equal(i18n.tIn('room.renderBadge', 'pl'), 'Prezentacja');
  assert.equal(i18n.tIn('room.renderBadge', 'en'), 'Presentation');
  assert.equal(i18n.tIn('share.menu.sub', 'pl'), 'Prezentacja');
  assert.equal(i18n.tIn('share.menu.sub', 'en'), 'Presentation');
  assert.ok(!HTML.includes('menu.share.title') && !HTML.includes('id="share-menu-section"'), 'S675: brak osobnej etykiety/grupy Prezentacje w menu Plik');
});

test('S564 (2): okno Jezyk — aktywne „Polski” czytelne (etykiety PL/GB zamiast emoji flag, ciemny tekst na zlotym tle)', () => {
  assert.ok(!HTML.includes('🇵🇱') && !HTML.includes('🇬🇧'), 'bez emoji flag (nie renderuja sie na Windows)');
  assert.match(HTML, /<button class="lang-card" data-lang="pl"><span class="lang-flag"[^>]*>PL<\/span><b>Polski<\/b><\/button>/, 'kafel PL z czytelna etykieta');
  assert.match(HTML, /<button class="lang-card" data-lang="en"><span class="lang-flag"[^>]*>GB<\/span><b>English<\/b><\/button>/, 'kafel GB');
  assert.match(S564, /\.lang-card \.lang-flag \{[^}]*font-size:\s*18px;[^}]*font-weight:\s*800/, 'etykieta jezyka PL/GB jako wyrazny badge');
  assert.match(S564, /\.lang-card\.active \{[^}]*background:\s*var\(--accent\);[^}]*color:\s*#1e1f24/, 'aktywny kafel: ciemny tekst na zlotym tle (kontrast)');
  assert.match(S564, /\.lang-card\.active \.lang-flag \{[^}]*color:\s*#1e1f24/, 'aktywny badge czytelny');
});

test('S564 (3): Kreator kuchni 2D — paleta nie ucina nazw (zawijanie, minmax(0,1fr), search w panelu)', () => {
  assert.match(S564, /\.kd-palette \{[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/, 'kolumny palety moga sie zwezac');
  assert.match(S564, /\.kt-pal-btn \{[^}]*min-width:\s*0;[^}]*max-width:\s*100%;[^}]*white-space:\s*normal/, 'kafel palety zawija zamiast ucinac');
  assert.match(S564, /\.kt-pal-btn b \{[^}]*white-space:\s*normal;[^}]*overflow-wrap:\s*anywhere/, 'nazwa szafki zawijana');
  assert.match(S564, /\.kt-pal-search \{[^}]*width:\s*100%;[^}]*box-sizing:\s*border-box/, 'search nie wystaje z panelu');
  assert.match(S564, /\.kd-left \{[^}]*overflow-x:\s*hidden/, 'brak poziomego wystawania palety');
});

test('S564 (4): start — jeden modal na raz (intro ukrywa hub pustego pokoju)', () => {
  assert.match(S564, /body:has\(#overlay-intro:not\(\.hidden\)\) #empty-hint \{[^}]*display:\s*none !important/, 'intro chowa #empty-hint');
  assert.match(HTML, /id="overlay-intro"/, 'intro zostaje');
  assert.match(HTML, /id="empty-hint"/, 'hub pustego pokoju zostaje (po zamknieciu intro)');
});

test('S564 (5): Linia komend — widoczny X, Esc zamyka, placeholder bez wewnetrznego API', () => {
  const bar = HTML.slice(HTML.indexOf('id="cmd-bar"'), HTML.indexOf('id="cmd-bar"') + 1400); // S706: SVG mikrofonu wydłużył pasek
  assert.ok(bar.includes('id="cmd-close"'), 'przycisk X w #cmd-bar');
  assert.match(bar, /id="cmd-close"[^>]*aria-label="Zamknij"|id="cmd-close"[^>]*data-i18n-aria-label="a11y\.close"/, 'X ma aria-label');
  assert.ok(APP.includes("$('cmd-close').onclick = closeCmdBar"), 'X zamyka pasek');
  assert.match(APP, /const closeCmdBar = \(\) => \{ const c = \$\('cmd-bar'\); if \(c\) c\.classList\.add\('hidden'\); \};/, 'closeCmdBar');
  assert.match(RT, /const cmdBarEl = ctx\.\$\('cmd-bar'\); if \(cmdBarEl && !cmdBarEl\.classList\.contains\('hidden'\)\) \{ cmdBarEl\.classList\.add\('hidden'\); return; \}/, 'Esc zamyka linie komend');
  assert.ok(!i18n.tIn('cmd.placeholder', 'pl').includes('store.state') && !i18n.tIn('cmd.placeholder', 'en').includes('store.state'), 'placeholder bez store.state');
  assert.ok(!bar.includes('store.state'), 'placeholder w HTML bez store.state');
  assert.ok(i18n.tIn('cmd.placeholder', 'pl').indexOf('Komenda / JS') === 0 && i18n.tIn('cmd.placeholder', 'pl').includes('nl'), 'placeholder PL zawiera podpowiedz dyktowania nl');
  assert.ok(i18n.tIn('cmd.placeholder', 'en').indexOf('Command / JS') === 0 && i18n.tIn('cmd.placeholder', 'en').includes('nl'), 'placeholder EN zawiera podpowiedz dyktowania nl');
  assert.match(S564, /#cmd-bar \.cmd-close \{[^}]*width:\s*36px;/, 'czytelny X (desktop)');
});

test('S564 (6): Elewacje — empty-state gdy mebel stoi w srodku pokoju (brak obiektow przy scianach)', () => {
  assert.ok(HTML.includes('id="elev-empty"'), 'kontener komunikatu w overlay-elevations');
  assert.match(ELEV, /const note = document\.getElementById\('elev-empty'\)/, 'renderElevations aktualizuje note');
  assert.match(ELEV, /const any = model\.walls\.some\(\(w\) => w\.items && w\.items\.length\)/, 'wykrywa brak mebli na wszystkich scianach');
  assert.match(ELEV, /note\.textContent = any \? '' : T\('elv\.empty'\)/, 'komunikat z i18n');
  assert.ok(i18n.tIn('elv.empty', 'pl').includes('Brak mebli przy ścianach'));
  assert.ok(i18n.tIn('elv.empty', 'en').includes('No furniture at the walls'));
  assert.match(S564, /\.elev-empty \{[^}]*border-radius:\s*8px/, 'styl komunikatu');
});

test('S564 (7): Asyst — aktualny tooltip/aria (kolizje, przyciaganie, wymiary mebli)', () => {
  const pl = i18n.tIn('assist.title', 'pl'), en = i18n.tIn('assist.title', 'en');
  assert.ok(!/X-ray|krawędzie/i.test(pl), 'PL bez nieaktualnych X-ray/krawedzie: ' + pl);
  assert.ok(pl.includes('kolizje') && pl.includes('przyciąganie') && pl.includes('wymiary mebli'), 'PL zgodny z popupem');
  assert.ok(!/X-ray|edges/i.test(en), 'EN bez X-ray/edges: ' + en);
  assert.ok(en.includes('collisions') && en.includes('snapping') && en.includes('furniture dimensions'), 'EN zgodny z popupem');
});

test('S564 (8): BOM — przyciski Kopiuj/CSV maja widoczne etykiety (nie tylko znak ⧉/⇩)', () => {
  const bar = HTML.slice(HTML.indexOf('class="bom-actions bom-actions-s189"'), HTML.indexOf('class="bom-actions bom-actions-s189"') + 900);
  assert.match(bar, /id="bom-copy"[^>]*>📋 <span data-i18n="bom\.copyShort">Kopiuj<\/span><\/button>/, 'Kopiuj z etykieta');
  assert.match(bar, /id="bom-csv"[^>]*>⬇ <span data-i18n="bom\.csvShort">CSV<\/span><\/button>/, 'CSV z etykieta');
  assert.ok(!bar.includes('⧉') && !bar.includes('⇩'), 'brak znakow bez pokrycia w fontach');
  assert.equal(i18n.tIn('bom.copyShort', 'pl'), 'Kopiuj');
  assert.equal(i18n.tIn('bom.copyShort', 'en'), 'Copy');
  assert.equal(i18n.tIn('bom.csvShort', 'pl'), 'CSV');
  assert.equal(i18n.tIn('bom.csvShort', 'en'), 'CSV');
  assert.match(bar, /id="bom-copy"[^>]*title="Kopiuj tekst"[^>]*aria-label="Kopiuj tekst"/, 'title/aria zostaja');
  assert.match(S564, /\.bom-icon-btn \{[^}]*display:\s*inline-flex;[^}]*gap:\s*5px/, 'przycisk miesci ikone i tekst');
});

test('S564 (9): Paczka ZIP — toast potwierdzenia widoczny takze nad otwartym oknem', () => {
  assert.match(APP, /toastS195\(i18n\.t\('pkg\.done'\)\.replace\('\{n\}', String\(res\.files\.length\)\)\)/, 'toast pkg.done po pobraniu');
  assert.match(APP, /document\.body\.classList\.add\('pkg-toast'\)/, 'klasa pkg-toast na czas komunikatu');
  assert.match(APP, /setTimeout\(\(\) => document\.body\.classList\.remove\('pkg-toast'\), 2800\)/, 'klasa schodzi po 2,8 s');
  assert.match(S564, /body\.pkg-toast #toast:not\(\.hidden\) \{[^}]*display:\s*block !important;[^}]*z-index:\s*4000/, 'toast nad overlayem');
  assert.ok(i18n.tIn('pkg.done', 'pl').includes('{n}') && i18n.tIn('pkg.done', 'en').includes('{n}'), 'pkg.done z liczba plikow');
});

test('S564 (10): AI mebel — jedno CTA na sciezke bez klucza, bez duplikatu naglowka, przewijany modal', () => {
  const toggle = HTML.match(/<button[^>]*id="aif-form-toggle"[^>]*>/);
  assert.ok(toggle && /\bhidden\b/.test(toggle[0]), 'przelacznik „Formularz bez klucza API” ukryty (id zostaje dla S369)');
  assert.match(AI, /const fb = \$\('aif-form-build'\);\s*\n\s*if \(fb\) fb\.classList\.toggle\('hidden', !uiHasKey\(\)\);/, 'bez klucza tylko gorny CTA „Zbuduj z formularza”');
  assert.equal(i18n.tIn('aiF.formTitle', 'pl'), 'Brief mebla — wpisz wymiary');
  assert.equal(i18n.tIn('aiF.formTitle', 'en'), 'Furniture brief — enter dimensions');
  assert.ok(HTML.includes('id="aif-form-build"') && HTML.includes('id="aif-form-toggle"'), 'idki zostaja (S369/S404)');
  assert.match(S564, /#overlay-ai-furniture \.dialog \{[^}]*max-height:\s*calc\(100vh - 24px\);[^}]*flex-direction:\s*column/, 'dialog nie wychodzi za ekran 900 px');
  assert.match(S564, /#overlay-ai-furniture \.dialog-body \{[^}]*overflow-y:\s*auto/, 'tresc modala przewijana');
});

test('S564 (11): EN — natywny file input ukryty (label otwiera wybor), document.title po zmianie jezyka', () => {
  assert.match(HTML, /id="userlib-import-input"[^>]*data-i18n-aria-label="userlib\.import"/, 'input ma tlumaczony aria-label');
  assert.match(S564, /\.tpl-user-import input\[type="file"\] \{[^}]*position:\s*absolute !important;[^}]*opacity:\s*0 !important;/, 'natywny input wizualnie ukryty takze na desktopie');
  assert.match(S564, /\.tpl-user-import \{[^}]*position:\s*relative/, 'label pozycjonuje input');
  assert.equal(i18n.tIn('userlib.import', 'en'), '⬆ Import library (JSON)');
  const I18N = read('public/js/i18n.js');
  assert.match(I18N, /export function setLang\(l\) \{[^}]*document\.title = t\('app\.title'\)/, 'setLang ustawia document.title');
  assert.notEqual(i18n.tIn('app.title', 'pl'), i18n.tIn('app.title', 'en'), 'app.title PL/EN rozne');
  const prevDoc = globalThis.document;
  const docStub = { title: '', documentElement: {} };
  globalThis.document = docStub;
  try {
    i18n.setLang('en');
    assert.equal(docStub.title, i18n.tIn('app.title', 'en'), 'tytul karty po EN');
    i18n.setLang('pl');
    assert.equal(docStub.title, i18n.tIn('app.title', 'pl'), 'tytul karty po PL');
  } finally {
    globalThis.document = prevDoc;
  }
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet PL/EN: ' + JSON.stringify({ pl: par.missingInPl, en: par.missingInEn }));
});
