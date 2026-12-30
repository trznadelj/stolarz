// S421: poprawki pokoi przykładowych wg krytyki v3 (pościel, zieleń zamiast kwiatów, ban RGB, dywany ecru,
// okapy pełnej wysokości, karty specjalne Parter/Nowe/Łazienka, Kuchnia WOW — stan źródeł i danych).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as dec from '../../public/js/decorations.js';
import { ROOM_PRESETS, ROOM_FURNISH, SAMPLE_STYLE, ROOM_KITCHEN_RUN, MIESZKANIE, MIESZKANIE_FURNISH } from '../../public/js/rooms-data.js';
import { buildKuchniaSzawlowa, KUCHNIA_SZAWLOWA_ROOM } from '../../public/js/demo-kuchnia-szawlowa.js';
import { buildKuchniaWow, KUCHNIA_WOW_BACKSPLASH, KUCHNIA_WOW_PALETTE, KUCHNIA_WOW_ROOM } from '../../public/js/demo-kuchnia-wow.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const APP = readAppSrc();
const APPL = read('public/js/appliances.js');
const TPL = read('public/js/templates.js');
const CSS = read('public/style.css');
const WOWCER = read('public/js/wow-ceramics.js');

const allDecor = () => {
  const out = [];
  for (const p of ROOM_PRESETS) (ROOM_FURNISH[p.name] || []).forEach((f) => { if (f && f.dec) out.push(Object.assign({ room: p.name }, f)); });
  MIESZKANIE_FURNISH.forEach((f) => { if (f && f.dec) out.push(Object.assign({ room: 'Mieszkanie w bloku' }, f)); });
  return out;
};
const countDec = (decs, id) => decs.filter((f) => f.dec === id).length;

test('S421: zielone rośliny zamiast białych kwiatów (bez kwiatków w pokojach, duże rośliny w salonie/biurze/pralni)', () => {
  const decs = allDecor();
  for (const id of ['kwiatek', 'storczyk', 'wazon-kwiaty', 'kwiaty-w-wazonie']) {
    assert.equal(countDec(decs, id), 0, id + ': brak w pokojach przykładowych (S421: zieleń zamiast kwiatów)');
  }
  assert.ok(countDec(decs, 'galaz-oliwna') >= 10, 'gałąź oliwna użyta w pokojach: ' + countDec(decs, 'galaz-oliwna'));
  const has = (room, id) => (ROOM_FURNISH[room] || []).some((f) => f && f.dec === id);
  assert.ok(has('Salon', 'monstera-srednia'), 'Salon: duża monstera');
  assert.ok(has('Biuro', 'monstera-srednia'), 'Biuro: duża monstera');
  assert.ok(has('Pralnia', 'galaz-oliwna') || has('Pralnia', 'monstera-srednia'), 'Pralnia: zielona roślina (poza przejściem)');
  // Przedpokój: kwiat z pierwszego planu przy wejściu usunięty/przesunięty
  const przed = (ROOM_FURNISH['Przedpokój'] || []).filter((f) => f && f.dec && (f.dec === 'galaz-oliwna' || f.dec === 'kwiatek'));
  assert.ok(!przed.some((f) => Math.abs(f.x - 830) < 250 && Math.abs(f.z - 900) < 250), 'Przedpokój: brak rośliny w pierwszym planie przy wejściu');
  // rośliny w pokojach mają swoje definicje w katalogu dekoracji
  for (const id of ['galaz-oliwna', 'monstera-srednia']) assert.ok(dec.decorationById(id), id + ': w katalogu dekoracji');
});

test('S421: pościel, poduszki i koc w sypialniach (koniec gołych materaców) + pled na kanapach', () => {
  resetStore(store);
  const mk = (width) => {
    const tpl = templates.getTemplate('lozko');
    return templates.generateFor('lozko', Object.assign({}, tpl.defaults, { width, depth: 2000, height: 900 }));
  };
  for (const width of [1600, 900]) {
    const els = mk(width);
    const names = els.map((e) => e.name);
    assert.ok(names.includes('Kołdra') || els.some((e) => e.name === 'Kołdra'), 'width ' + width + ': kołdra (duvet)');
    assert.ok(els.filter((e) => e.name === 'Poduszka').length >= 1, 'width ' + width + ': poduszka');
    assert.ok(els.some((e) => e.name === 'Koc'), 'width ' + width + ': koc (throw)');
  }
  // kołdra (ecru) i koc (oliwka) z materiałów S383
  assert.match(TPL, /m-knit-olive18/, 'koc oliwkowy m-knit-olive18');
  assert.match(TPL, /m-linen18/, 'pościel lniana m-linen18');
  const beds = ['Sypialnia', 'Sypialnia hotelowa', 'Poddasze', 'Poddasze — szafa pod skos', 'Pokój nastolatka', 'Pokój 5-latka'];
  for (const room of beds) {
    const hasBed = (ROOM_FURNISH[room] || []).some((f) => f && (f.kind === 'lozko' || f.kind === 'lozko-pojemnik'));
    assert.ok(hasBed, room + ': łóżko z pościelą (lozko/lozko-pojemnik)');
  }
  // pled oliwkowy na kanapach (sofa2/sofa3) — procedura w appliances.js
  assert.match(APPL, /pled oliwkowy/, 'komentarz S421: pled na kanapie');
  const sofaStart = APPL.indexOf("const col = el.appliance === 'sofa2'");
  const sofaBlock = APPL.slice(sofaStart, sofaStart + 6500);
  assert.match(sofaBlock, /throwMat/, 'sofa: pled (throwMat)');
  assert.match(sofaBlock, /0x4f5b45/, 'sofa: pled w oliwce #4f5b45');
});

test('S421: ban na RGB — książki mono, oliwki zamiast owoców, stonowane poduszki, klocki i wycieraczka w palecie', () => {
  const decs = allDecor();
  assert.equal(countDec(decs, 'miska-z-owocami'), 0, 'miska-z-owocami: brak (RGB owoce OUT)');
  assert.ok(countDec(decs, 'miska-oliwki') >= 2, 'miska-oliwki w pokojach');
  assert.equal(countDec(decs, 'ksiazka'), 0, 'ksiazka (kolorowy GLB): brak');
  assert.ok(countDec(decs, 'ksiazki') >= 8, 'ksiazki w monochromie: ' + countDec(decs, 'ksiazki'));
  assert.equal(dec.decorationById('ksiazki').proc, 'wow-books', 'ksiazki → proc wow-books');
  assert.equal(dec.decorationById('miska-oliwki').proc, 'wow-bowl', 'miska-oliwki → proc wow-bowl');
  // poduszki na kanapach: szałwiowa oliwka zamiast błękitu
  const sofaStart = APPL.indexOf("const col = el.appliance === 'sofa2'");
  const sofaBlock = APPL.slice(sofaStart, sofaStart + 6500);
  assert.match(sofaBlock, /0x7f8a6a/, 'poduszka kanapy: stonowana oliwka #7f8a6a');
  assert.ok(!sofaBlock.includes('0x5d6470'), 'poduszka kanapy: bez błękitu 0x5d6470');
  // klocki i wycieraczka w palecie ecru/oliwka/grafit/terakota
  const toysAt = APPL.indexOf("el.appliance === 'toys'");
  const toysBlock = APPL.slice(toysAt, toysAt + 700);
  assert.match(toysBlock, /0xd8c7ae/, 'klocki: ecru');
  assert.match(toysBlock, /0x4f5b45/, 'klocki: oliwka');
  assert.ok(!toysBlock.includes('0xd9534f') && !toysBlock.includes('0x3d7dd8'), 'klocki: bez czerwieni i błękitu RGB');
  const matAt = APPL.indexOf("el.appliance === 'doormat'");
  const matBlock = APPL.slice(matAt, matAt + 500);
  assert.match(matBlock, /0xd9cebc/, 'wycieraczka: len ecru');
  assert.ok(!matBlock.includes('0x4b4f56'), 'wycieraczka: bez grafitowo-niebieskiego');
});

test('S421: dywany ecru/oliwka zamiast bordowych (proc wow-rug, grubość/lamówka)', () => {
  const rug = dec.decorationById('dywan');
  assert.equal(rug.proc, 'wow-rug', 'dywan → proc wow-rug');
  assert.equal(String(rug.color).toLowerCase(), '#d9cebc', 'dywan: ecru #d9cebc');
  assert.equal(dec.decorationById('dywanik').proc, 'doormat', 'dywanik → proc doormat');
  assert.match(WOWCER, /'#d9cebc'/, 'wow-ceramics: domyślne ecru dywanu');
  const bordowe = allDecor().filter((f) => f.dec === 'dywan' && f.color);
  assert.equal(bordowe.length, 0, 'dywany w pokojach bez własnego (bordowego) koloru');
  assert.ok(allDecor().filter((f) => f.dec === 'dywan').length >= 5, 'dywany w pokojach (>=5)');
});

test('S421: okapy pełnej wysokości (Kuchnia, Kuchnia z wyspą, szałwiowa, WOW, Mieszkanie)', () => {
  const wallH = 2500 - kitchen.WALL_BASE_Y; // 1050
  const k = ROOM_KITCHEN_RUN['Kuchnia'];
  const hood = k.items.find((i) => i.type === 'hood');
  assert.ok(hood, 'Kuchnia: szafka z okapem');
  const wallItems = k.items.filter((i) => ['hood', 'wall-door', 'wall-narrow-300'].includes(i.type));
  for (const it of wallItems) assert.equal(it.height, wallH, 'Kuchnia: ' + it.type + ' ' + it.height + ' = pełna wysokość');
  assert.equal(kitchen.WALL_BASE_Y + hood.height, k.ceilingHeight, 'Kuchnia: okap do sufitu');

  const kw = ROOM_KITCHEN_RUN['Kuchnia z wyspą'];
  for (const it of kw.items.filter((i) => ['hood', 'wall-door', 'wall-narrow-300'].includes(i.type))) {
    assert.equal(kitchen.WALL_BASE_Y + it.height, kw.ceilingHeight, 'Kuchnia z wyspą: ' + it.type + ' do sufitu');
  }

  // szafirowa (U): okap na ścianie prawej (nad płytą indukcyjną), wszystkie górne do sufitu
  resetStore(store); kitchen.setKitchenRun(null); buildKuchniaSzawlowa();
  const szRuns = kitchen.getKitchenRuns();
  const szRight = szRuns.find((r) => r.wall === 'right');
  assert.ok(szRight.items.some((i) => i.type === 'hood'), 'szałwiowa: okap w ciągu (ściana prawa)');
  const szLay = kitchen.computeLayout(szRight);
  for (const w of szLay.wallItems) {
    assert.equal(w.effH, KUCHNIA_SZAWLOWA_ROOM.height - kitchen.WALL_BASE_Y, 'szałwiowa: ' + w.item.type + ' pełna wysokość');
    assert.equal(w.clipped, false, 'szałwiowa: bez przycięcia');
  }


  // Kuchnia WOW: okap w szafce 600 do sufitu
  resetStore(store);
  store.setRoom({ width: KUCHNIA_WOW_ROOM.width, height: KUCHNIA_WOW_ROOM.height, depth: KUCHNIA_WOW_ROOM.depth });
  kitchen.setKitchenRun(null);
  const wowRuns = buildKuchniaWow();
  const wowHood = wowRuns[0].items.find((i) => i.type === 'hood');
  assert.ok(wowHood, 'WOW: okap');
  assert.equal(kitchen.WALL_BASE_Y + wowHood.height, KUCHNIA_WOW_ROOM.height, 'WOW: okap do sufitu 2600');

  // Mieszkanie: szafka pod okapem 1500–2600, szafka sufitowa podzielona nad szafkami (nie koliduje z okapem)
  const okap = MIESZKANIE_FURNISH.find((f) => f.kind === 'szafka-pod-okap');
  assert.ok(okap, 'Mieszkanie: szafka pod okapem');
  assert.equal(okap.y, 1500, 'Mieszkanie: okap od 1500');
  assert.equal(okap.overrides.height, 1100, 'Mieszkanie: okap 1100 → do sufitu 2600');
  assert.equal(okap.y + okap.overrides.height, MIESZKANIE.h, 'Mieszkanie: okap do sufitu');
  const suf = MIESZKANIE_FURNISH.filter((f) => f.kind === 'mebel-generyczny' && f.y === 2240);
  assert.equal(suf.length, 2, 'Mieszkanie: 2 odcinki szafki sufitowej');
  for (const s of suf) {
    assert.equal(s.cabinet.width, 600, 'Mieszkanie: szafka sufitowa 600 (omija słupek okapu)');
    assert.equal(s.cabinet.height + s.y, 2590, 'Mieszkanie: sufitowa 2240–2590');
  }
});

test('S421: Kuchnia WOW — backslash z płyty trawertynu do sufitu, lastryko, ramka zlewu', () => {
  assert.equal(KUCHNIA_WOW_BACKSPLASH.material, 'm-travertine-slab10', 'backslash: płyta trawertynu 10 mm');
  assert.equal(KUCHNIA_WOW_BACKSPLASH.top, KUCHNIA_WOW_ROOM.height, 'backslash do sufitu');
  assert.equal(String(KUCHNIA_WOW_BACKSPLASH.color).toLowerCase(), '#d8c7ae', 'backslash: #D8C7AE');
  assert.equal(String(KUCHNIA_WOW_PALETTE.terrazzo).toLowerCase(), '#2e2d2a', 'lastryko baza #2E2D2A');
  const WOW = read('public/js/demo-kuchnia-wow.js');
  assert.match(WOW, /function buildBackslashSlab/, 'WOW: jednolita płyta backslashu (nie mozaika)');
  assert.match(WOW, /band: \{ enabled: false/, 'WOW: brak pasa płytek/mozaiki na ścianie');
  assert.match(WOW, /wow-sinkframe/, 'WOW: ramka zlewu grafit (czytelny zlew)');
  const PBR = read('public/js/pbr-textures.js');
  assert.match(PBR, /G = 96/, 'lastryko: gęsta siatka drobnych chipsów');
  assert.match(PBR, /kk = 0\.68/, 'lastryko: kontrast chipsów stonowany');
});

test('S421: karty specjalne — Parter z wykończeniami i planem SVG, Nowe jaśniejsze, Łazienka ecru z akcesoriami', () => {
  // Łazienka: ecru zamiast błękitu (ściana + pas), akcesoria (ręczniki, dozownik, kosz)
  const lazienka = SAMPLE_STYLE['Łazienka'];
  assert.equal(String(lazienka.wall).toLowerCase(), '#e9e2d4', 'Łazienka: ściana ecru');
  assert.equal(String(lazienka.band.color).toLowerCase(), '#d8c7ae', 'Łazienka: pas trawertyn #d8c7ae');
  assert.equal(String(SAMPLE_STYLE['Łazienka z wanną'].wall).toLowerCase(), '#e9e2d4', 'Łazienka z wanną: ecru');
  const laz = ROOM_FURNISH['Łazienka'];
  for (const id of ['dozownik-grafit', 'wieszak-reczniki', 'kosz-na-smieci']) assert.ok(laz.some((f) => f && f.dec === id), 'Łazienka: ' + id);
  // Parter: ciepłe wykończenia (nie szary box) + karta z planem SVG zamiast PNG gray box
  const parter = SAMPLE_STYLE['Parter'];
  assert.ok(parter, 'SAMPLE_STYLE: Parter');
  assert.equal(String(parter.wall).toLowerCase(), '#e9e2d4', 'Parter: ściana ecru');
  assert.ok(parter.preset && parter.preset !== 'oak-rustic', 'Parter: podłoga jesion (bez pomarańczu)');
  assert.match(APP, /setSampleBand\('Parter'\)/, 'app.js: styl parteru nakładany');
  assert.match(APP, /parterPlanThumb/, 'app.js: karta Parter ma plan SVG');
  assert.ok(!APP.includes('src=\"icons/rooms/parter.png\"'), 'app.js: karta Parter nie używa gray box parter.png');
  assert.match(CSS, /\.room-card \.room-thumb--plan/, 'style.css: miniatura planu');
  // Nowe pomieszczenie: jaśniejsze wykończenia domyślne
  assert.ok(APP.includes("store.setWallColor('#efe7dc')"), 'Nowe pomieszczenie: jaśniejsza ściana ecru');
  assert.ok(APP.includes("store.setFloorColor('#d6c3a3')"), 'Nowe pomieszczenie: jaśniejsza podłoga');
  assert.ok(!APP.includes("store.setFloorColor('#b07a45')"), 'Nowe pomieszczenie: bez pomarańczowej podłogi');
});
