import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as cm from '../../public/js/cabinet-model.js';
import * as decorations from '../../public/js/decorations.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as drc from '../../public/js/drc.js';
import * as windowTypes from '../../public/js/window-types.js';
import {
  ROOM_FURNISH, ROOM_OPENINGS, MIESZKANIE_FURNISH, MIESZKANIE_DOORS,
  ROOM_KITCHEN_RUN, SAMPLE_STYLE, MIESZKANIE_STYLE, ROOM_PRESETS
} from '../../public/js/rooms-data.js';

const decs = (list, id) => (list || []).filter((f) => f && f.dec === id);

test('S198 Salon: kot z nowego modelu, bez technicznej lampki, plafon ring + lampki dekoracyjne, witryna z miejscem na skrzydła', () => {
  const list = ROOM_FURNISH['Salon'];
  assert.ok(decs(list, 'kot').length >= 1, 'Salon: kot (nowy model kot.glb)');
  assert.equal(decs(list, 'lampka').length, 0, 'Salon: usunięta lampka techniczna z komody');
  assert.equal(decs(list, 'lampa-sufitowa').length, 0, 'Salon: brak starej lampy sufitowej');
  assert.ok(decs(list, 'plafon-ring').length === 1, 'Salon: nowa lampa sufitowa — plafon ring');
  assert.ok(decs(list, 'lampka-salonowa').length === 1, 'Salon: lampka salonowa na komodzie');
  assert.ok(decs(list, 'lampa-podlogowa').length === 1, 'Salon: lampa podłogowa przy kanapie');

  const witryna = list.find((f) => f.kind === 'witryna');
  const regal = list.find((f) => f.kind === 'regal');
  assert.ok(witryna && regal, 'witryna i regał w Salonie');
  assert.equal(witryna.x, -500, 'witryna przeniesiona na lewą część tylnej ściany');
  assert.equal(regal.x, 1500, 'regał na prawej części tylnej ściany');
  const wd = templates.getTemplate('witryna').defaults;
  const hxRight = witryna.x + wd.width / 2;
  const hxLeft = witryna.x - wd.width / 2;
  // ściana prawa lico x=2490, lewa x=-2490; skrzydło otwiera się w głąb pokoju i nie może w nie wejść
  assert.ok(2490 - hxRight > 400, 'zawias prawego skrzydła z zapasem od prawej ściany: ' + (2490 - hxRight));
  assert.ok(hxLeft - (-2490) > 400, 'zawias lewego skrzydła z zapasem od lewej ściany: ' + (hxLeft + 2490));

  // drzwi witryny są szklane i nie mają okleiny (szkło nie może mieć okleiny)
  resetStore(store);
  const els = templates.generateFor('witryna', Object.assign({}, wd, { materialId: 'm-walnut18' }));
  const glass = els.filter((e) => e.type === 'door' && e.materialId === 'm-glass4');
  assert.equal(glass.length, 2, '2 szklane skrzydła witryny');
  glass.forEach((e) => assert.ok(e.edgeBanding && !e.edgeBanding.top && !e.edgeBanding.bottom && !e.edgeBanding.left && !e.edgeBanding.right, 'szklane drzwi bez okleiny'));

  // DRC otwierania skrzydeł witryny w ścianach pokoju 5000×4000
  const walls = [
    { minX: -10000, maxX: -2490, minZ: -10000, maxZ: 10000, label: 'lewa' },
    { minX: 2490, maxX: 10000, minZ: -10000, maxZ: 10000, label: 'prawa' },
    { minX: -10000, maxX: 10000, minZ: -10000, maxZ: -1990, label: 'tył' },
    { minX: -10000, maxX: 10000, minZ: 1990, maxZ: 10000, label: 'przód' }
  ];
  glass.forEach((d, i) => {
    const res = drc.doorSwingLimit({
      x: witryna.x + d.transform.x, z: witryna.z + d.transform.z,
      width: d.width, thickness: d.thickness || 18, rx: 0, ry: 0, rz: 0, hingeSide: d.hingeSide
    }, walls, { maxAngle: 110, step: 5 });
    assert.equal(res.blocked, false, 'skrzydło witryny ' + (i + 1) + ' otwiera się do 110°: ' + JSON.stringify(res));
  });
});

test('S198 Sypialnia: półka nad szufladami i uchwyty na szufladach szafy + przyciski przy łóżku', () => {
  resetStore(store);
  const f = ROOM_FURNISH['Sypialnia'].find((x) => x.cabinet && x.cabinet.type === 'przesuwna');
  assert.ok(f, 'szafa przesuwna w Sypialni');
  const cfg = cm.normalizeCabinetConfig(f.cabinet);
  cfg.sections.forEach((sec, i) => assert.equal(drc.modulesHaveShelfAboveDrawers(sec.modules, false), true, 'półka nad szufladami, pion ' + (i + 1)));
  const els = templates.generateFor('mebel-generyczny', cfg);
  const drawers = els.filter((e) => e.type === 'drawer');
  assert.ok(drawers.length >= 2, 'są szuflady');
  drawers.forEach((d) => {
    assert.equal(d.handle, true, 'szuflada ma uchwyt: ' + d.name);
    assert.ok(d.handleModel, 'szuflada ma model uchwytu');
  });
  const shelves = els.filter((e) => e.type === 'panel' && /Półka|Shelf/i.test(e.name || ''));
  // nad górną szufladą w pionie z szufladami jest płyta półki (środek ~9 mm nad górą szuflady)
  const topDrawer = drawers.reduce((a, d) => (d.transform.y + d.height / 2 > a.transform.y + a.height / 2 ? d : a), drawers[0]);
  const drawerTop = topDrawer.transform.y + topDrawer.height / 2;
  const shelfAbove = shelves.find((s) => {
    const gap = (s.transform.y - (s.thickness || 18) / 2) - drawerTop;
    return gap >= -2 && gap <= 20;
  });
  assert.ok(shelfAbove, 'półka leży bezpośrednio nad szufladami (drawerTop=' + drawerTop + ')');

  const list = ROOM_FURNISH['Sypialnia'];
  assert.equal(decs(list, 'lampka').length, 0, 'Sypialnia: brak lampek stojących na szafkach nocnych');
  assert.equal(decs(list, 'kinkiet').length, 2, 'Sypialnia: 2 kinkiety na ścianie');
  const sw = decs(list, 'przelacznik');
  assert.ok(sw.length >= 1, 'Sypialnia: przełącznik przy drzwiach');
  // S307: przy łóżku zamiast osobnych przycisków i gniazdek - 2 wspólne ramki (gniazdo + wlacznik)
  const byBed = decs(list, 'ramka-gniazdo-wlacznik').filter((s) => s.z < -1900 && Math.abs(s.x) > 900);
  assert.equal(byBed.length, 2, '2 wspólne ramki gniazdo+wlacznik przy łóżku');
  assert.equal(decs(list, 'wlacznik-swiatla').filter((s) => s.z < -1900).length, 0, 'brak osobnych przycisków przy łóżku');
});

test('S198 Mieszkanie: obraz w salonie, kwiatek na stole, nowe kolory mebli i drzwi do salonu w drugą stronę', () => {
  const list = MIESZKANIE_FURNISH;
  const obraz = list.find((f) => typeof f.dec === 'string' && f.dec.indexOf('obraz') === 0 && f.x > 3000 && f.z < 0);
  assert.ok(obraz, 'obraz na ścianie w pokoju dziennym');
  // S286: stół w mieszkaniu przesunięty na (2100, 1950) — kwiatek jadzie razem ze stołem
  // S421: gałąź oliwna zamiast kwiatka
  const kwiatek = list.find((f) => f.dec === 'galaz-oliwna' && Math.abs(f.x - 2100) < 150 && Math.abs(f.z - 1950) < 150);
  assert.ok(kwiatek, 'gałąź oliwna na stole w jadalni');

  const living = list.filter((f) => f.kind && ['rtv', 'regal', 'komoda', 'stol'].includes(f.kind) && f.x < 3400 && f.z < 0);
  assert.ok(living.length >= 3, 'meble salonu w mieszkaniu: ' + living.length);
  living.forEach((f) => {
    assert.notEqual(f.material, 'm-walnut18', 'salon: inny kolor drewna niż orzech');
    // S523: szafka RTV jednolity grafit (korpus+blat+fronty), pozostałe meble salonu w ciemnym wenge
    assert.equal(f.material, f.kind === 'rtv' ? 'm-grafit18' : 'm-wenge18', 'salon: ' + (f.kind === 'rtv' ? 'RTV grafit' : 'meble w ciemnym wenge') + ': ' + f.kind);
  });

  const kitchenKinds = ['szafka-cargo', 'szafka-cargo-wysoka', 'szafka-kuchenna', 'szafka-pod-piekarnik', 'szuflady-kuchnia', 'szafka-wiszaca'];
  const kf = list.filter((f) => kitchenKinds.includes(f.kind));
  assert.ok(kf.length >= 6, 'meble kuchni w mieszkaniu');
  kf.forEach((f) => {
    assert.notEqual(f.material, 'm-sonoma18', 'kuchnia: nie Sonoma');
    assert.equal(f.material, 'm-ash-white18', 'kuchnia: jasne drewno (Jesion Bielony)');
  });
  const blat = list.find((f) => f.kind === 'blat');
  assert.ok(blat && blat.material === 'm-oak-white18', 'blat kuchni: Dąb Bielony');

  const salonDoor = MIESZKANIE_DOORS.find((d) => d.x === 400 && d.z === 500);
  assert.ok(salonDoor, 'drzwi przedpokój → pokój dzienny');
  assert.equal(salonDoor.ry, Math.PI, 'S460: skrzydło otwiera się do pokoju dziennego (ry=π)');
});

test('S198 Pokój nastolatka: inny obraz i okno jednoskrzydłowe', () => {
  const list = ROOM_FURNISH['Pokój nastolatka'];
  assert.equal(decs(list, 'obraz-geometryczny').length, 0, 'brak starego obrazu geometrycznego');
  const pic = list.find((f) => typeof f.dec === 'string' && f.dec.indexOf('obraz') === 0);
  assert.ok(pic && pic.art === 'landscape' && pic.frame === 'wood', 'nowy obraz — pejzaż w drewnianej ramie');
  const win = (ROOM_OPENINGS['Pokój nastolatka'] || []).find((o) => o.type === 'window');
  assert.ok(win && win.winType === 'single', 'okno jednoskrzydłowe (winType=single)');
  assert.equal(win.w, 800, 'szerokość okna jednoskrzydłowego 800');
  const dims = windowTypes.windowDims(win);
  assert.equal(dims.sashes, 1, 'okno ma 1 skrzydło');
  assert.equal(dims.openable, true, 'skrzydło uchylne');
});

test('S198/S230 Kuchnia i Kuchnia z wyspą: lodówka, stojak, gniazdka, kafelki i wyspa bez zlewu', () => {
  const k = ROOM_FURNISH['Kuchnia'];
  const krun = ROOM_KITCHEN_RUN['Kuchnia'];
  const fridgeItem = krun.items.find((i) => i.type === 'fridge');
  assert.ok(fridgeItem && fridgeItem.width === 600 && fridgeItem.height === 2500, 'Kuchnia: lodowka do zabudowy w ciagu (obudowa 600x2500)');
  assert.equal(decs(k, 'lodowka').length, 0, 'Kuchnia: brak samotnej deko-lodowki');
  const lay = kitchen.computeLayout(krun);
  const runEnd = -4000 / 2 + 20 + lay.lowerLen;

  const sockets = k.filter((f) => f.dec === 'gniazdko' || f.dec === 'gniazdko-podwojne');
  assert.ok(sockets.length >= 4, 'Kuchnia: więcej gniazdek na ścianie: ' + sockets.length);
  assert.ok(decs(k, 'gniazdo-blatowe').length === 1, 'Kuchnia: gniazdo blatowe przy zlewie');
  assert.equal(decs(k, 'stojak-noze')[0].ry, 180, 'Kuchnia: stojak na noże obrócony rączkami do użytkownika');

  const kw = ROOM_FURNISH['Kuchnia z wyspą'];
  assert.equal(decs(kw, 'stojak-noze')[0].ry, 180, 'Kuchnia z wyspą: stojak obrócony');
  assert.equal(kw.filter((f) => f.kind === 'szafka-pod-zlew').length, 0, 'wyspa bez szafki pod zlew');
  assert.equal(decs(kw, 'zlew').length, 0, 'wyspa bez zlewu');
  const blat = kw.find((f) => f.kind === 'blat');
  assert.ok(blat && !blat.overrides.cutType && blat.overrides.width === 2000 && blat.overrides.depth === 900, 'blat wyspy 2000×900 bez wycięcia');
  assert.equal(kw.filter((f) => f.kind === 'szafka-kuchenna').length, 1, 'szafka 800 w wyspie');
  assert.equal(kw.filter((f) => f.kind === 'szuflady-kuchnia').length, 1, 'szuflady 800 w wyspie');
  assert.ok(decs(kw, 'deska-do-krojenia').length && decs(kw, 'chleb').length && decs(kw, 'galaz-oliwna').length, 'dekoracje na wyspie zostają');
  const kws = kw.filter((f) => f.dec === 'gniazdko' || f.dec === 'gniazdko-podwojne');
  assert.ok(kws.length >= 4, 'Kuchnia z wyspą: więcej gniazdek: ' + kws.length);

  // kafelki: od blatu do dolnej krawędzi szafek górnych, wzdłuż ciągu (kończą się razem z meblami)
  const kb = SAMPLE_STYLE['Kuchnia'].band;
  assert.equal(kb.height, 1450, 'Kuchnia: kafelki do 1450 (dół szafek górnych)');
  assert.ok(Math.abs(kb.spans.back[1] - (runEnd - fridgeItem.width)) <= 1, 'Kuchnia: kafelki koncza sie z blatem (przed obudowa lodowki): ' + kb.spans.back[1] + ' vs ' + (runEnd - fridgeItem.width));
  assert.notEqual(kb.color.toLowerCase(), SAMPLE_STYLE['Kuchnia'].wall.toLowerCase(), 'Kuchnia: kolor płytek odcina się od ściany');
  const kwb = SAMPLE_STYLE['Kuchnia z wyspą'].band;
  const lay2 = kitchen.computeLayout(ROOM_KITCHEN_RUN['Kuchnia z wyspą']);
  const runEnd2 = -5400 / 2 + 20 + lay2.lowerLen;
  assert.ok(Math.abs(kwb.spans.back[1] - runEnd2) <= 1, 'Kuchnia z wyspą: kafelki kończą się z ciągiem: ' + kwb.spans.back[1] + ' vs ' + runEnd2);
  assert.equal(kwb.height, 1450, 'Kuchnia z wyspą: kafelki do 1450');
  assert.ok(MIESZKANIE_STYLE.band && MIESZKANIE_STYLE.band.height === 1500 && MIESZKANIE_STYLE.band.spans.right[0] === 790 && MIESZKANIE_STYLE.band.spans.right[1] === 2890, 'Mieszkanie: kafelki wzdłuż aneksu 740..2840 do 1500');
  assert.notEqual(MIESZKANIE_STYLE.band.color.toLowerCase(), MIESZKANIE_STYLE.wall.toLowerCase(), 'Mieszkanie: kolor płytek odcina się od ściany');
});
