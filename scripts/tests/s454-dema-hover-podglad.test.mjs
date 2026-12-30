// S454: podgląd demo na hover w oknie „Przykłady” — duże okno (400 px, obraz 900×625 / render 1600×900) + opis PL/EN,
// timer 350 ms, pozycja obok kafla bez wychodzenia za ekran, pointer-events: none, tylko (hover: hover) i (pointer: fine).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as pv from '../../public/js/demo-preview.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const DEMOS = read('public/js/app-demos.js');
const APP = read('public/app.js');
const CSS = read('public/style.css');
const PV_SRC = read('public/js/demo-preview.js');
const S454 = CSS.slice(CSS.indexOf('/* === S454:'));
const SW = read('public/sw.js');

test('S454 (1): stałe podglądu — 350 ms, szerokość 360–420 px, obraz 16:10 (900×625)', () => {
  assert.equal(pv.HOVER_DELAY_MS, 350, 'opóźnienie 350 ms');
  assert.ok(pv.PREVIEW_WIDTH >= 360 && pv.PREVIEW_WIDTH <= 420, 'szerokość popupu 360–420 px: ' + pv.PREVIEW_WIDTH);
  assert.ok(Math.abs(pv.PREVIEW_IMG_RATIO - 900 / 625) < 1e-9, 'proporcje obrazu 900×625');
  assert.ok(pv.PV_SLUGS.length >= 30, 'sluga wszystkich przykładów: ' + pv.PV_SLUGS.length);
});

test('S454 (2): obraz podglądu — najlepszy dostępny (render offline 1600×900, inaczej ikona 900×625)', () => {
  assert.equal(pv.previewImageFor('kuchnia'), 'share/kuchnia/photo-1.jpg', 'kuchnia: render offline');
  assert.equal(pv.previewImageFor('biuro'), 'share/biuro/photo-1.jpg', 'biuro: render offline');
  assert.equal(pv.previewImageFor('kuchnia-z-wyspa'), 'share/kuchnia-z-wyspa/photo-1.jpg', 'kuchnia z wyspą: render offline');
  assert.equal(pv.previewImageFor('salon'), 'icons/rooms/salon.png', 'salon: ikona 900×625');
  assert.equal(pv.previewImageFor('kuchnia-ref-07'), 'icons/rooms/kuchnia-ref-07.png');
  assert.equal(pv.previewImageFor(''), '');
});

test('S454 (3): podpis z wymiarami — nadpisanie dla Parteru i Mieszkania, reszta z kafla', () => {
  assert.equal(pv.previewSubFor('parter', 'szkic z rzutu'), '11,5 × 9,0 m');
  assert.equal(pv.previewSubFor('mieszkanie', '2 pokoje, ~45 m²'), '7,8 × 5,8 m');
  assert.equal(pv.previewSubFor('salon', '5 × 4 m'), '5 × 4 m');
  assert.equal(pv.previewSubFor('kuchnia-ref-01', '5 × 4 m'), '5 × 4 m');
});

test('S454 (4): pozycja popupu obok kafla — prawo, potem lewo, zawsze w oknie', () => {
  const vp = { width: 1280, height: 720 };
  const size = { width: 400, height: 360 };
  const mid = pv.computePreviewPosition({ left: 200, top: 200, right: 380, bottom: 330, width: 180, height: 130 }, size, vp);
  assert.equal(mid.left, 392, 'środek ekranu: popup po prawej stronie kafla (380 + 12)');
  assert.ok(mid.top >= 8 && mid.top + size.height <= vp.height - 8, 'pion w oknie');
  const nearRight = pv.computePreviewPosition({ left: 1060, top: 200, right: 1240, bottom: 330, width: 180, height: 130 }, size, vp);
  assert.equal(nearRight.left, 1060 - 12 - 400, 'przy prawej krawędzi: popup po lewej stronie kafla');
  const nearBottom = pv.computePreviewPosition({ left: 200, top: 620, right: 380, bottom: 750, width: 180, height: 130 }, size, vp);
  assert.equal(nearBottom.top, 720 - 360 - 8, 'przy dole: popup dociągnięty do marginesu 8 px');
  const nearTop = pv.computePreviewPosition({ left: 200, top: 0, right: 380, bottom: 40, width: 180, height: 40 }, size, vp);
  assert.equal(nearTop.top, 8, 'przy górze: margines 8 px');
  // własność: dla siatki różnych kafli i rozmiarów okna popup nigdy nie wychodzi za ekran
  for (const vpw of [375, 768, 1280, 1920]) {
    for (const x of [0, 40, 120, 250, 500, 900, 1300, vpw - 180]) {
      for (const y of [0, 30, 200, 500, 760]) {
        const p = pv.computePreviewPosition({ left: x, top: y, right: x + 180, bottom: y + 130, width: 180, height: 130 }, { width: Math.min(400, vpw - 16), height: 380 }, { width: vpw, height: 812 });
        assert.ok(p.left >= 8 && p.left + Math.min(400, vpw - 16) <= vpw - 8 + 1, 'poziomo w oknie ' + vpw + ' x=' + x + ' -> ' + p.left);
        assert.ok(p.top >= 8 && p.top + 380 <= 812 - 8 + 1, 'pionowo w oknie y=' + y + ' -> ' + p.top);
      }
    }
  }
});

test('S454 (5): opisy PL/EN dla wszystkich przykładów + parytet i18n', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet PL/EN: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  for (const slug of pv.PV_SLUGS) {
    const k = 'pv.' + slug + '.desc';
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k, 'PL opis: ' + k);
    assert.ok(en && en !== k, 'EN opis: ' + k);
    assert.ok(pl.length >= 25 && pl.length <= 220, 'PL opis sensownej długości: ' + k + ' (' + pl.length + ')');
    assert.ok(en.length >= 25 && en.length <= 220, 'EN opis sensownej długości: ' + k + ' (' + en.length + ')');
    assert.notEqual(pl, en, 'opis przetłumaczony: ' + k);
  }
  i18n.setLang('pl');
  assert.equal(pv.previewDescFor('kuchnia', i18n.t), i18n.t('pv.kuchnia.desc'));
  assert.equal(pv.previewDescFor('brak-sluga', i18n.t), '', 'brak klucza = pusty opis');
});

test('S454 (6): każdy kafelek w oknie Przykłady ma data-pv-slug, a slugi pokrywają pokoje, kuchnie i kuchnie referencyjne', () => {
  // pokoje z ROOM_IMAGES (app.js)
  const m = APP.match(/const ROOM_IMAGES = \{([^}]+)\};/);
  assert.ok(m, 'mapa ROOM_IMAGES w app.js');
  const roomSlugs = [...m[1].matchAll(/: '([a-z0-9-]+)'/g)].map((x) => x[1]);
  assert.ok(roomSlugs.length >= 10, 'sluga pokoi: ' + roomSlugs.length);
  for (const s of roomSlugs) assert.ok(pv.PV_SLUGS.includes(s), 'opis dla pokoju: ' + s);
  // kuchnie referencyjne
  const refSrc = read('public/js/demo-kuchnie-ref.js');
  const refSlugs = [...refSrc.matchAll(/slug: '(kuchnia-ref-[0-9]+)'/g)].map((x) => x[1]);
  assert.ok(refSlugs.length >= 8, 'kuchnie referencyjne: ' + refSlugs.length);
  for (const s of refSlugs) assert.ok(pv.PV_SLUGS.includes(s), 'opis dla kuchni ref: ' + s);
  for (const s of ['parter', 'mieszkanie', 'kuchnia-szawlowa', 'kuchnia-wow']) assert.ok(pv.PV_SLUGS.includes(s), 'opis dla karty specjalnej: ' + s);
  // karty w app-demos.js
  assert.ok(DEMOS.includes('data-pv-slug=\"nowe\"'), 'karta Nowe pomieszczenie');
  assert.ok(DEMOS.includes("ctx.ROOM_IMAGES[it.name] ? ' data-pv-slug=\"' + ctx.ROOM_IMAGES[it.name] + '\"'"), 'karty pokoi: data-pv-slug ze sluga');
  for (const line of ["dataset.pvSlug = 'parter'", "dataset.pvSlug = 'mieszkanie'", "dataset.pvSlug = 'kuchnia-szawlowa'", "dataset.pvSlug = 'kuchnia-wow'", 'b.dataset.pvSlug = r.slug']) {
    assert.ok(DEMOS.includes(line), 'karta ' + line);
  }
  assert.ok(DEMOS.includes('bindRoomsHoverPreview(ctx)'), 'podpięcie podglądu w bindDemos');
});

test('S454 (7): hover tylko z myszką, opóźnienie 350 ms, znika po zjechaniu/kliknie/scrollu/Esc, pointer-events: none', () => {
  assert.ok(PV_SRC.includes("matchMedia('(hover: hover)')"), 'hover tylko dla myszki (na dotyku nie przeszkadza)');
  assert.ok(PV_SRC.includes('setTimeout(') && PV_SRC.includes('HOVER_DELAY_MS'), 'timer 350 ms');
  assert.ok(PV_SRC.includes("'mouseleave'") && PV_SRC.includes("'mouseout'"), 'znika po zjechaniu');
  assert.ok(PV_SRC.includes("'click'") && PV_SRC.includes("'mousedown'"), 'znika po kliknięciu (klik przechodzi na kafelek)');
  assert.ok(PV_SRC.includes("'keydown'") && PV_SRC.includes("'Escape'"), 'Esc zamyka');
  assert.ok(PV_SRC.includes("closest('button.room-card[data-pv-slug]')"), 'delegacja na kafelkach examples');
  assert.ok(PV_SRC.includes('MutationObserver') && PV_SRC.includes("ov.classList.contains('hidden')"), 'znika gdy okno Przykładów się chowa');
  assert.ok(PV_SRC.includes("el.id = 'demo-preview'"), 'popup #demo-preview');
});

test('S454 (8): CSS popupu — 400 px, fixed, pointer-events: none, obraz 900/625, z-index nad oknem Przykładów', () => {
  assert.ok(S454.length > 200, 'blok S454 w style.css');
  assert.ok(S454.includes('@media all {'), 'blok w @media all (testy skanujące ogon pliku)');
  const base = S454.slice(S454.indexOf('#demo-preview {'), S454.indexOf('#demo-preview.show'));
  assert.match(base, /position:\s*fixed/);
  const wm = base.match(/width:\s*(\d+)px/);
  assert.ok(wm && Number(wm[1]) >= 360 && Number(wm[1]) <= 420, 'szerokość popupu 360–420 px');
  assert.match(base, /max-width:\s*calc\(100vw - 16px\)/, 'nie szerszy niż ekran');
  assert.match(base, /pointer-events:\s*none/, 'klik przechodzi na kafelek');
  assert.match(base, /z-index:\s*\d+/, 'nad overlayem okna Przykładów (z-index 80+)');
  const z = Number(base.match(/z-index:\s*(\d+)/)[1]);
  assert.ok(z >= 90, 'z-index >= 90, jest ' + z);
  assert.match(S454, /\.pv-imgwrap \{[^}]*aspect-ratio:\s*900 \/ 625/, 'obraz 16:10 (900×625)');
  assert.match(S454, /\.pv-img \{[^}]*object-fit:\s*cover/, 'obraz wypełnia ramkę');
  assert.match(S454, /#demo-preview\.show \{[^}]*visibility:\s*visible/, 'klasa .show pokazuje popup');
});

test('S454 (9): service worker zawiera nowy moduł podglądu', () => {
  assert.ok(SW.includes('./js/demo-preview.js'), 'sw.js: precache demo-preview.js');
});
