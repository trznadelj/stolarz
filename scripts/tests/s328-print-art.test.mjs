// S328: dekoracje graficzne 2D (plakaty, gazeta, magazyn, kalendarz, menu, tablica ogłoszeń) — generatory, rejestr, pokoje, ikony i i18n.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as decorations from '../../public/js/decorations.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { ROOM_FURNISH, MIESZKANIE_FURNISH, ROOM_PRESETS } from '../../public/js/rooms-data.js';
import {
  PRINT_KINDS, PRINT_VARIANTS, PRINT_PIXELS, parsePrintArt, printArtKind, printAspect, printStrings,
  drawPrintCanvas, createPrintCanvas, printTexture, clearPrintTextures
} from '../../public/js/print-art.js';

const PRINT_SRC = await readFile(new URL('../../public/js/print-art.js', import.meta.url), 'utf8');
const DEC_SRC = await readFile(new URL('../../public/js/decorations.js', import.meta.url), 'utf8');
const APPL_SRC = await readFile(new URL('../../public/js/appliances.js', import.meta.url), 'utf8');

const NEW_IDS = ['plakat-filmowy', 'plakat-filmowy-2', 'plakat-koncert', 'plakat-koncert-2', 'plakat-wystawa', 'plakat-wystawa-2',
  'plakat-typografia', 'plakat-typografia-2', 'gazeta', 'magazyn', 'kalendarz-scienny', 'tablica-ogloszen', 'menu-kawiarnia'];
const WALL_IDS = ['plakat-filmowy', 'plakat-filmowy-2', 'plakat-koncert', 'plakat-koncert-2', 'plakat-wystawa', 'plakat-wystawa-2',
  'plakat-typografia', 'plakat-typografia-2', 'kalendarz-scienny', 'tablica-ogloszen'];

// Kontekst 2D zapisujący wywołania (jak w S317): pozwala sprawdzić treści i kolory bez przeglądarki.
function recCtx() {
  const calls = { fillText: [], fillRect: [], strokes: [], strokesColors: [] };
  const grad = { addColorStop() {} };
  const noop = () => {};
  const target = {};
  const ctx = new Proxy(target, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === 'fillText') return (text, x, y) => { calls.fillText.push({ text: String(text), x: Number(x), y: Number(y), fill: t.fillStyle, font: t.font }); };
      if (p === 'fillRect') return (x, y, w, h) => { calls.fillRect.push({ x: Number(x), y: Number(y), w: Number(w), h: Number(h), fill: t.fillStyle }); };
      if (p === 'stroke') return () => { calls.strokes.push(1); calls.strokesColors.push(t.strokeStyle); };
      if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => grad;
      if (p === 'measureText') return (text) => ({ width: String(text).length * 10 });
      return noop;
    },
    set(t, p, v) { t[p] = v; return true; }
  });
  return { ctx, calls };
}
function draw(art, lang, auto) {
  const a = parsePrintArt(art);
  const px = PRINT_PIXELS[a.kind];
  const canvas = { width: px[0], height: px[1] };
  const { ctx, calls } = recCtx();
  drawPrintCanvas(art, canvas, auto ? { ctx } : { ctx, lang: lang || 'pl' });
  const allText = calls.fillText.map((c) => c.text).join('');
  return { canvas, calls, allText };
}
function sig(art) {
  const d = draw(art, 'pl');
  return JSON.stringify({
    t: d.calls.fillText.map((c) => c.text + '|' + c.y.toFixed(1)),
    f: d.calls.fillRect.map((c) => c.x.toFixed(1) + ',' + c.y.toFixed(1) + '|' + c.fill)
  });
}

test('S328 print-art: rejestr gatunków, warianty, proporcje i parsowanie art', () => {
  assert.deepEqual(PRINT_KINDS, ['poster-film', 'poster-concert', 'poster-exhibition', 'poster-type', 'newspaper', 'magazine', 'calendar', 'menu', 'hotel-offer', 'noticeboard']);
  for (const k of PRINT_KINDS) {
    assert.ok(PRINT_VARIANTS[k] >= 2, k + ': co najmniej 2 warianty');
    assert.ok(Array.isArray(PRINT_PIXELS[k]) && PRINT_PIXELS[k][0] > 300 && PRINT_PIXELS[k][1] > 300, k + ': wymiary kanwy');
  }
  assert.equal(parsePrintArt('poster-film#2').variant, 2);
  assert.equal(parsePrintArt('poster-film#7').variant, 7 % PRINT_VARIANTS['poster-film'], 'wariant modulo liczba wariantów');
  assert.equal(parsePrintArt('nieznany').kind, 'poster-type', 'nieznany art → bezpieczny fallback');
  assert.equal(parsePrintArt('').kind, 'poster-type');
  assert.equal(printArtKind('calendar#1'), 'calendar');
  assert.ok(Math.abs(printAspect('newspaper#0') - 1260 / 891) < 1e-9);
  assert.equal(typeof printStrings('pl').newspaperName, 'string');
  assert.equal(typeof printStrings('en').newspaperName, 'string');
  assert.notEqual(printStrings('pl').newspaperName, printStrings('en').newspaperName);
  // Nowe dekoracje: proporcje wymiarów (mm) muszą zgadzać się z kanwą (px).
  for (const id of NEW_IDS) {
    const d = decorations.decorationById(id);
    assert.ok(d, 'dekoracja ' + id + ' w rejestrze');
    const a = parsePrintArt(d.art);
    const px = PRINT_PIXELS[a.kind];
    const flat = a.kind === 'newspaper' || a.kind === 'magazine';
    const phys = d.width / (flat ? d.depth : d.height);
    assert.ok(Math.abs(phys - px[0] / px[1]) < 0.01, id + ': proporcje mm (' + phys.toFixed(3) + ') vs kanwa (' + (px[0] / px[1]).toFixed(3) + ')');
  }
});

test('S328 generatory: każdy gatunek i wariant rysuje niepustą, kompletną grafikę (PL)', () => {
  for (const k of PRINT_KINDS) {
    for (let v = 0; v < PRINT_VARIANTS[k]; v++) {
      const art = k + '#' + v;
      const d = draw(art, 'pl');
      assert.equal(d.canvas.width, PRINT_PIXELS[k][0]);
      assert.equal(d.canvas.height, PRINT_PIXELS[k][1]);
      assert.ok(d.calls.fillText.length > 20, art + ': teksty są rysowane (' + d.calls.fillText.length + ')');
      assert.ok(d.calls.fillRect.length > 3, art + ': tła/kształty są rysowane');
      if (k !== 'magazine') assert.ok(d.calls.strokes.length > 2, art + ': linie/ramki są rysowane');
      assert.ok(d.allText.length > 80, art + ': treść nie jest pusta');
      // brak znaczników "undefined"/"NaN" w tekstach
      assert.ok(!/undefined|NaN|\[object/.test(d.allText), art + ': brak śmieciowych tekstów');
    }
  }
});

test('S328 gazeta: winieta, data, nagłówek, lead, 3 kolumny, ramka na zdjęcie, pogoda', () => {
  const d = draw('newspaper#0', 'pl');
  assert.ok(d.allText.includes('GAZETA STOLARSKA'), 'winieta GAZETA STOLARSKA');
  assert.ok(d.allText.includes('Piątek, 26 grudnia 2026'), 'data wydania');
  assert.ok(d.allText.includes('Wydanie świąteczne'), 'numer wydania');
  assert.ok(d.allText.includes('Nowy blat, nowe życie.'), 'wielki nagłówek');
  assert.ok(d.allText.includes('WARSZTAT') && d.allText.includes('SĄSIEDZI') && d.allText.includes('PORADA'), '3 kolumny tematyczne');
  assert.ok(d.allText.includes('POGODA') && d.allText.includes('Słonecznie, 12°C'), 'box pogody');
  assert.ok(d.allText.includes('KRÓTKO'), 'pasek krótkich informacji');
  assert.ok(d.calls.strokes.length > 20, 'ramki i linie kolumn');
  // 3 warianty mają różne nagłówki
  assert.ok(draw('newspaper#1', 'pl').allText.includes('Sąsiedzi w szoku'));
  assert.ok(draw('newspaper#2', 'pl').allText.includes('Mistrz Stanisław'));
});

test('S328 kalendarz: miesiąc, dni tygodnia i pełna siatka dni (poprawne daty)', () => {
  const d0 = draw('calendar#0', 'pl');
  assert.ok(d0.allText.includes('GRUDZIEŃ') && d0.allText.includes('2026'), 'nagłówek miesiąca i roku');
  for (const wd of ['PN', 'WT', 'ŚR', 'CZ', 'PT', 'SO', 'ND']) assert.ok(d0.allText.includes(wd), 'dzień tygodnia ' + wd);
  // grudzień 2026: 31 dni, 1 grudnia we wtorek (kolumna WT), 26 w sobotę
  const dates0 = d0.calls.fillText.filter((c) => /^[0-9]{1,2}$/.test(c.text) && c.y > 600 && c.y < 1300);
  assert.equal(dates0.length, 31, '31 dni w grudniu 2026');
  const dec1 = dates0.find((c) => c.text === '1');
  assert.ok(dec1 && Math.abs(dec1.x - (46 + 908 / 7 * 1.5)) < 5, '1 grudnia w kolumnie WT');
  assert.ok(d0.allText.includes('NOTATKI'), 'linie na notatki w wolnym miejscu');
  const d1 = draw('calendar#1', 'pl');
  assert.ok(d1.allText.includes('STYCZEŃ'), 'wariant 2: styczeń');
  const j1 = dates0.length && d1.calls.fillText.filter((c) => c.text === '1' && c.y > 600 && c.y < 1300)[0];
  assert.ok(j1 && Math.abs(j1.x - (46 + 908 / 7 * 4.5)) < 5, '1 stycznia 2027 w kolumnie PT');
  assert.ok(draw('calendar#2', 'pl').allText.includes('LUTY'), 'wariant 3: luty');
});

test('S328 pozostałe generatory: plakaty (napisy), magazyn, menu, tablica ogłoszeń', () => {
  const film = draw('poster-film#0', 'pl');
  assert.ok(film.allText.includes('OSTATNI GWÓŹDŹ') && film.allText.includes('W KINACH OD 15 STYCZNIA'), 'plakat filmowy: tytuł i premiera');
  assert.ok(film.allText.includes('STUDIO DREWNA PRZEDSTAWIA'), 'plakat filmowy: wytwórnia (fikcyjna)');
  const con = draw('poster-concert#0', 'pl');
  assert.ok(con.allText.includes('NOCNA ZMIANA') && con.allText.includes('17.01') && con.allText.includes('BILETY OD 49 ZŁ'), 'plakat koncertowy: zespół, data, bilety');
  const ex = draw('poster-exhibition#0', 'pl');
  assert.ok(ex.allText.includes('KSZTAŁT I STRUKTURA') && ex.allText.includes('GALERIA WARSZTAT') && ex.allText.includes('WSTĘP WOLNY'), 'plakat wystawowy');
  const ty = draw('poster-type#0', 'pl');
  assert.ok(ty.allText.includes('STOLARZ') && ty.allText.includes('MEBLE NA WYMIAR'), 'plakat typograficzny STOLARZ');
  const mag = draw('magazine#0', 'pl');
  assert.ok(mag.allText.includes('DOM & DREWNO') && mag.allText.includes('W TYM NUMERZE') && mag.allText.includes('12/2026'), 'okładka magazynu');
  const menu = draw('menu#0', 'pl');
  assert.ok(menu.allText.includes('KARTA DAŃ') && menu.allText.includes('Kawa parzona') && menu.allText.includes('Sernik babci'), 'menu: nazwa i pozycje');
  assert.ok(menu.allText.includes('Miłego dnia!'), 'menu: stopka');
  const board = draw('noticeboard#0', 'pl');
  assert.ok(board.allText.includes('TABLICA OGŁOSZEŃ') && board.allText.includes('SZUKAM STOLARZA') && board.allText.includes('REMONT KLATKI'), 'tablica: nagłówek i ogłoszenia');
});

test('S328 i18n: wersje EN generowane wg lang (jawny parametr i getLang())', () => {
  const en = draw('newspaper#1', 'en');
  assert.ok(en.allText.includes('THE CARPENTER GAZETTE') && en.allText.includes('Friday, 26 December 2026'), 'gazeta EN');
  assert.ok(en.allText.includes('IN BRIEF'), 'pasek EN');
  assert.ok(draw('noticeboard#0', 'en').allText.includes('NOTICE BOARD'), 'tablica EN');
  assert.ok(draw('menu#0', 'en').allText.includes('MENU') && draw('menu#0', 'en').allText.includes('MENU') && draw('menu#0', 'en').allText.includes('Brewed coffee'), 'menu EN');
  assert.ok(draw('calendar#0', 'en').allText.includes('DECEMBER'), 'kalendarz EN');
  assert.ok(draw('poster-film#0', 'en').allText.includes('THE LAST NAIL'), 'plakat filmowy EN');
  // bez lang: bierze aktywny język z i18n
  i18n.setLang('en');
  const auto = draw('magazine#0', null, true);
  assert.ok(auto.allText.includes('HOME & GRAIN'), 'getLang() → EN');
  i18n.setLang('pl');
  const back = draw('magazine#0', null, true);
  assert.ok(back.allText.includes('DOM & DREWNO'), 'getLang() → PL');
});

test('S328 determinizm i warianty: ten sam art = identyczny rysunek; różne warianty się różnią', () => {
  for (const k of PRINT_KINDS) {
    const base = sig(k + '#0');
    assert.equal(sig(k + '#0'), base, k + ': deterministyczny (seed = art)');
    assert.notEqual(sig(k + '#1'), base, k + ': wariant #1 różni się od #0');
    if (PRINT_VARIANTS[k] > 2) assert.notEqual(sig(k + '#2'), base, k + ': wariant #2 różni się od #0');
  }
});

test('S328 rejestr dekoracji: wpisy, kategoria, ikony PNG, i18n PL/EN, słowa kluczowe', async () => {
  i18n.setLang('pl');
  for (const id of NEW_IDS) {
    const d = decorations.decorationById(id);
    assert.ok(d, id + ': wpis w DECORATIONS');
    assert.equal(d.proc, 'print', id + ': proc: print');
    assert.ok(d.cat === 'walldecor' || d.cat === 'decor', id + ': kategoria wall decor/decor');
    assert.ok(d.width > 0 && d.height > 0 && d.depth > 0, id + ': wymiary dodatnie');
    assert.ok(d.keywords && d.keywords.length > 5, id + ': słowa kluczowe');
    assert.ok(d.icon && d.icon.length > 0, id + ': ikona zapasowa');
    if (WALL_IDS.indexOf(id) >= 0) assert.equal(d.wallMount, true, id + ': wieszana na ścianie');
    else assert.ok(!d.wallMount, id + ': leżąca/stołowa (bez wallMount)');
    const a = parsePrintArt(d.art);
    assert.ok(PRINT_KINDS.indexOf(a.kind) >= 0, id + ': poprawny rodzaj grafiki');
    const pl = i18n.t(d.labelKey);
    assert.ok(pl && pl !== d.labelKey, id + ': etykieta PL');
    i18n.setLang('en');
    const en = i18n.t(d.labelKey);
    assert.ok(en && en !== d.labelKey, id + ': etykieta EN');
    i18n.setLang('pl');
    assert.notEqual(pl, en, id + ': etykieta PL ≠ EN');
    const iconPath = new URL('../../public/icons/' + id + '.png', import.meta.url);
    const st = await stat(iconPath);
    assert.ok(st.size > 2000, id + ': ikona PNG istnieje i nie jest pusta');
    const buf = await readFile(iconPath);
    assert.equal(buf[0], 0x89); assert.equal(buf[1], 0x50); assert.equal(buf[2], 0x4e); assert.equal(buf[3], 0x47, id + ': nagłówek PNG');
  }
  // generator ikon istnieje i jest opisany
  const gen = await readFile(new URL('../../scripts/render-print-icons.mjs', import.meta.url), 'utf8');
  assert.match(gen, /proc:'print'/, 'generator czyta dekoracje proc:print z decorations.js');
  assert.match(gen, /public|ICONS/, 'generator zapisuje ikony do public/icons');
});

test('S328 użycie w pokojach demo: plakaty na ścianach, gazeta/magazyn na stołach, kalendarz, menu, tablica', () => {
  const all = [];
  for (const p of ROOM_PRESETS) (ROOM_FURNISH[p.name] || []).forEach((f) => { if (f && f.dec) all.push({ room: p.name, ...f }); });
  MIESZKANIE_FURNISH.forEach((f) => { if (f && f.dec) all.push({ room: 'Mieszkanie w bloku', ...f }); });
  const newOnes = all.filter((f) => NEW_IDS.indexOf(f.dec) >= 0);
  const used = new Set(newOnes.map((f) => f.dec));
  // S421: ban na kolorowe plakaty i kalendarz ścienny w pokojach — zamiast nich neutralne obrazy (obraz / obraz-botanika)
  for (const id of ['plakat-filmowy', 'plakat-filmowy-2', 'plakat-koncert', 'plakat-koncert-2', 'plakat-wystawa', 'plakat-wystawa-2', 'plakat-typografia', 'plakat-typografia-2', 'kalendarz-scienny']) {
    assert.ok(!used.has(id), id + ': NIE używany w pokojach demo (S421 ban na RGB)');
  }
  // nadal używane printy: gazeta, magazyn, menu, tablica + nowe neutralne obrazy
  assert.ok(used.has('gazeta') && used.has('magazyn') && used.has('menu-kawiarnia') && used.has('tablica-ogloszen'), 'gazeta/magazyn/menu/tablica w pokojach');
  const inRoom = (room, id) => all.some((f) => f.room === room && f.dec === id); // S421: obraz/obraz-botanika nie należą do NEW_IDS
  const neutral = all.filter((f) => ['obraz', 'obraz-botanika'].indexOf(f.dec) >= 0);
  assert.ok(neutral.length >= 16, 'neutralne obrazy w pokojach: ' + neutral.length);
  assert.ok(inRoom('Salon', 'obraz') && inRoom('Salon', 'obraz-botanika') && inRoom('Salon', 'gazeta'), 'Salon: obrazy + gazeta');
  assert.ok(inRoom('Sypialnia', 'obraz') && inRoom('Sypialnia', 'obraz-botanika'), 'Sypialnia: neutralne obrazy');
  assert.ok(inRoom('Biuro', 'obraz') && inRoom('Biuro', 'obraz-botanika'), 'Biuro: neutralne obrazy');
  assert.ok(inRoom('Kuchnia z wyspą', 'menu-kawiarnia'), 'Kuchnia z wyspą: karta dań na wyspie');
  assert.ok(inRoom('Mieszkanie w bloku', 'gazeta') && inRoom('Mieszkanie w bloku', 'magazyn'), 'Mieszkanie: gazeta i magazyn na stołach');
  assert.ok(inRoom('Mieszkanie w bloku', 'tablica-ogloszen'), 'Mieszkanie: tablica ogłoszeń');
  // obrazy wiszące: wysokość zawieszenia; gazeta/magazyn/menu stoją na blacie (y > 0)
  for (const f of neutral) assert.ok(f.y >= 1000 && f.y <= 1900, f.dec + ' w ' + f.room + ': y zawieszenia');
  for (const f of newOnes) {
    if (WALL_IDS.indexOf(f.dec) >= 0) continue;
    assert.ok(f.y > 0, f.dec + ' w ' + f.room + ': y na blacie');
  }
});

test('S328 appliancGroup: geometria print (rama + grafika, leżące kartki, stojąca karta A-frame)', () => {
  resetStore(store);
  const hasMap = (g) => { let found = null; g.traverse((o) => { if (o.isMesh && o.material && o.material.map && o.material.map.isCanvasTexture) found = o; }); return found; };
  // plakat: cienka rama, plansza i płaszczyzna z teksturą canvas
  let g = new THREE.Group();
  applianceGroup({ appliance: 'print', art: 'poster-film#0', width: 500, height: 700, depth: 28 }, g);
  assert.ok(g.children.length >= 6, 'plakat: rama + podobrazie + grafika');
  let m = hasMap(g);
  assert.ok(m, 'plakat: tekstura CanvasTexture na płaszczyźnie');
  assert.equal(m.material.map.image.width, 1000);
  assert.equal(m.material.map.image.height, 1400);
  let bb = new THREE.Box3().setFromObject(g);
  assert.ok(bb.min.y >= -1 && bb.max.y <= 701, 'plakat: mieści się w 0..700 mm');
  // gazeta leżąca: płaszczyzna obrócona w poziom (-PI/2), stos kartek w gabarycie
  g = new THREE.Group();
  applianceGroup({ appliance: 'print', art: 'newspaper#0', width: 420, height: 12, depth: 297 }, g);
  m = hasMap(g);
  assert.ok(m, 'gazeta: tekstura na górnej stronie');
  assert.ok(Math.abs(m.rotation.x + Math.PI / 2) < 1e-6, 'gazeta: strona leży płasko (obrót -90° w X)');
  bb = new THREE.Box3().setFromObject(g);
  assert.ok(bb.max.y <= 13.5 && bb.max.y >= 11, 'gazeta: grubość ~12 mm');
  assert.ok(bb.max.x <= 222 && bb.min.x >= -222, 'gazeta: szerokość ~420 mm (z lekkim obrotem kartek)');
  // magazyn leżący
  g = new THREE.Group();
  applianceGroup({ appliance: 'print', art: 'magazine#0', width: 210, height: 12, depth: 280 }, g);
  assert.ok(hasMap(g), 'magazyn: okładka z teksturą');
  m = hasMap(g);
  assert.ok(Math.abs(m.rotation.x + Math.PI / 2) < 1e-6, 'magazyn: leży płasko');
  // menu A-frame: dwa panele + zagięcie + stopki
  g = new THREE.Group();
  applianceGroup({ appliance: 'print', art: 'menu#0', width: 150, height: 205, depth: 90 }, g);
  const planes = [];
  g.traverse((o) => { if (o.isMesh && o.material && o.material.map && o.material.map.isCanvasTexture) planes.push(o); });
  assert.equal(planes.length, 2, 'menu: dwa panele z kartą dań (przód i tył)');
  assert.ok(planes[0].rotation.x < 0 && planes[1].rotation.x > 0, 'menu: panele rozchylone w A-frame');
  bb = new THREE.Box3().setFromObject(g);
  assert.ok(bb.min.y >= -1 && bb.max.y <= 207, 'menu: wysokość do 205 mm');
  assert.ok(Math.abs(bb.max.z - bb.min.z) <= 92, 'menu: głębokość do 90 mm');
  // tablica ogłoszeń i kalendarz (wieszane) — rama + tekstura
  for (const item of [['noticeboard#0', 800, 600, 32], ['calendar#0', 420, 600, 26]]) {
    g = new THREE.Group();
    applianceGroup({ appliance: 'print', art: item[0], width: item[1], height: item[2], depth: item[3] }, g);
    const tex = hasMap(g);
    assert.ok(tex, item[0] + ': tekstura CanvasTexture');
    assert.ok(g.children.length >= 6, item[0] + ': rama + plansza + grafika');
  }
  // moduły podpięte w appliances.js
  assert.match(APPL_SRC, /import \{ printTexture, printArtKind \} from '\.\/print-art\.js'/, 'appliances.js importuje print-art');
  assert.match(APPL_SRC, /el\.appliance === 'print'/, 'appliances.js obsługuje appliance print');
  assert.match(APPL_SRC, /kind === 'newspaper' \|\| kind === 'magazine'/, 'appliances.js: leżące gazety/magazyny');
  assert.match(APPL_SRC, /kind === 'menu'/, 'appliances.js: karta A-frame');
  assert.match(DEC_SRC, /proc: 'print'/, 'decorations.js: dekoracje print');
});

test('S328 printTexture: cache wg art+lang i czyszczenie', () => {
  clearPrintTextures();
  const t1 = printTexture('poster-film#0');
  const t2 = printTexture('poster-film#0');
  assert.equal(t1, t2, 'ta sama tekstura z cache');
  assert.ok(t1.isCanvasTexture, 'CanvasTexture');
  assert.equal(t1.colorSpace, THREE.SRGBColorSpace);
  const t3 = printTexture('poster-film#0', 'en');
  assert.notEqual(t1, t3, 'inny język = inna tekstura');
  const t4 = printTexture('newspaper#0');
  assert.notEqual(t1, t4, 'inny art = inna tekstura');
  clearPrintTextures();
  const t5 = printTexture('poster-film#0');
  assert.notEqual(t1, t5, 'po wyczyszczeniu tworzona nowa tekstura');
  // createPrintCanvas zwraca canvas o wymiarach kanwy
  const c = createPrintCanvas('calendar#2');
  assert.equal(c.width, 840); assert.equal(c.height, 1200);
});

test('S328 brak prawdziwych marek/logotypów w grafikach i opisach', () => {
  const brands = ['ikea', 'regolit', 'maskros', 'samsung', 'sony', 'philips', 'bosch', 'siemens', 'electrolux', 'whirlpool', 'blum', 'hettich', 'festool', 'makita', 'dewalt', 'stanley', 'nike', 'adidas', 'puma', 'coca', 'pepsi', 'starbucks', 'mcdonald', 'netflix', 'disney', 'marvel', 'lego', 'toyota', 'volkswagen', 'mercedes', 'bmw', 'audi', 'gucci', 'chanel', 'dior', 'iphone', 'google', 'microsoft'];
  const low = PRINT_SRC.toLowerCase();
  for (const b of brands) assert.ok(low.indexOf(b) < 0, 'brak marki w print-art.js: ' + b);
  assert.ok(low.indexOf('http://') < 0 && low.indexOf('https://') < 0, 'brak linków zewnętrznych w grafikach');
  const decorLow = NEW_IDS.map((id) => { const d = decorations.decorationById(id); return (d.keywords + ' ' + d.labelKey).toLowerCase(); }).join(' ');
  for (const b of brands) assert.ok(decorLow.indexOf(b) < 0, 'brak marki w opisach dekoracji: ' + b);
  // nazwy fikcyjne / generyczne w treściach
  const pl = printStrings('pl');
  assert.equal(pl.newspaperName, 'GAZETA STOLARSKA');
  assert.ok(pl.filmTitles.every((t) => t.length > 3));
  assert.ok(pl.concertBands.indexOf('NOCNA ZMIANA') >= 0);
  assert.match(PRINT_SRC, /bez prawdziwych marek/, 'komentarz o braku marek');
});
