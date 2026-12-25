// S307: Sypialnia - 2 uwagi z przycisku Uwaga (25.12 wieczorem):
// 1) 20261225-191853-98da: "Kontakty i pstryczki w jednej ramce" - wspolna podwojna ramka (gniazdo + wlacznik)
// 2) 20261225-192016-8a21: "Nad Cargo polka" - polka bezposrednio nad koszami cargo w szafie przesuwnej
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import './helpers.mjs';
import * as THREE from 'three';
import * as decorations from '../../public/js/decorations.js';
import * as i18n from '../../public/js/i18n.js';
import * as cm from '../../public/js/cabinet-model.js';
import * as templates from '../../public/js/templates.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { ROOM_FURNISH } from '../../public/js/rooms-data.js';

const dec = (id) => decorations.decorationById(id);
const byDec = (list, id) => (list || []).filter((f) => f && f.dec === id);
const SRC_APPLIANCES = await readFile(new URL('../../public/js/appliances.js', import.meta.url), 'utf8');
const SRC_DECOR = await readFile(new URL('../../public/js/decorations.js', import.meta.url), 'utf8');
const SRC_ROOMS = await readFile(new URL('../../public/js/rooms-data.js', import.meta.url), 'utf8');

test('S307 (20261225-191853-98da): dekoracja ramka-gniazdo-wlacznik - geometria, i18n PL/EN, ikona', async () => {
  const d = dec('ramka-gniazdo-wlacznik');
  assert.ok(d, 'dekoracja w katalogu');
  assert.equal(d.proc, 'socket-switch', 'proceduralna geometria socket-switch');
  assert.equal(d.cat, 'install', 'kategoria instalacje');
  assert.equal(d.wallMount, true, 'montaz na scianie');
  assert.ok(d.width >= 150 && d.width <= 190, 'szerokosc 2 modulow: ' + d.width);
  assert.ok(d.height >= 70 && d.height <= 100, 'wysokosc modulu: ' + d.height);

  // i18n PL/EN - oba klucze, rozne nazwy, zawieraja gniazdo i wlacznik
  const pl = i18n.tIn(d.labelKey, 'pl'), en = i18n.tIn(d.labelKey, 'en');
  assert.ok(pl && pl !== d.labelKey, 'PL label');
  assert.ok(en && en !== d.labelKey, 'EN label');
  assert.notEqual(pl, en, 'PL/EN rozne');
  assert.match(pl, /gniazdo/i, 'PL: gniazdo');
  assert.match(pl, /wlacznik|włącznik/i, 'PL: wlacznik');
  assert.match(en, /socket/i, 'EN: socket');
  assert.match(en, /switch/i, 'EN: switch');

  // wyszukiwanie po "ramka"
  assert.ok(decorations.filterDecorations('ramka').some((x) => x.id === 'ramka-gniazdo-wlacznik'), 'search: ramka');

  // ikona PNG + lista render-icons
  await access(new URL('../../public/icons/ramka-gniazdo-wlacznik.png', import.meta.url));
  const ICONS_SRC = await readFile(new URL('../../scripts/render-icons.mjs', import.meta.url), 'utf8');
  assert.ok(ICONS_SRC.includes("'ramka-gniazdo-wlacznik'"), 'ikona w render-icons');

  // geometria: wspolna ramka + modul gniazdka (lewa) + modul wlacznika (prawa)
  const g = new THREE.Group();
  applianceGroup({ type: 'appliance', appliance: 'socket-switch', width: d.width, height: d.height, depth: d.depth }, g);
  const parts = [];
  g.traverse((o) => { if (o.userData && o.userData.socketPart) parts.push(o); });
  const part = (p) => parts.filter((o) => o.userData.socketPart === p);
  assert.equal(part('frame').length, 1, 'jedna wspolna ramka');
  assert.equal(part('divider').length, 1, 'podzial na 2 moduly');
  assert.equal(part('well').length, 1, 'studzienka gniazdka');
  assert.equal(part('hole').length, 2, '2 otwory gniazdka');
  assert.ok(part('pin').length >= 1, 'bolec uziemienia');
  assert.equal(part('button').length, 1, 'klawisz/przycisk wlacznika');
  assert.ok(part('led').length >= 1, 'dioda wlacznika');
  // modul gniazdka po lewej, modul wlacznika po prawej (w lokalnym ukladzie ramki)
  assert.ok(part('well')[0].position.x < 0, 'gniazdko w lewym module');
  assert.ok(part('button')[0].position.x > 0, 'wlacznik w prawym module');

  // zachowanie: ramka to element wlacznika (klikniecie gasi/zapala lampy w poblizu)
  assert.equal(decorations.isSwitchElement({ type: 'appliance', appliance: 'socket-switch' }), true);
  assert.match(SRC_APPLIANCES, /el\.appliance === 'socket-switch'/);
  assert.match(SRC_DECOR, /'socket-switch'/);
});

test('S307 Sypialnia: przy kazdej szafce nocnej wspolna ramka zamiast osobnego gniazdka i wlacznika', () => {
  const list = ROOM_FURNISH['Sypialnia'];
  const nightstands = list.filter((f) => f.kind === 'nocna');
  assert.equal(nightstands.length, 2, '2 szafki nocne');
  assert.equal(byDec(list, 'gniazdko').filter((g) => g.z < -1900).length, 0, 'brak osobnych gniazdek przy lozku');
  assert.equal(byDec(list, 'wlacznik-swiatla').filter((g) => g.z < -1900).length, 0, 'brak osobnych wlacznikow przy lozku');
  const frames = byDec(list, 'ramka-gniazdo-wlacznik');
  assert.equal(frames.length, 2, '2 wspolne ramki');
  for (const n of nightstands) {
    const fs = frames.filter((f) => Math.abs(f.x - n.x) <= 250);
    assert.equal(fs.length, 1, 'ramka przy szafce x=' + n.x);
    assert.ok(fs[0].y >= 600 && fs[0].y <= 900, 'wysokosc ramki');
  }
});

test('S307 (20261225-192016-8a21): polka bezposrednio nad koszami cargo w szafie przesuwnej Sypialni', () => {
  const list = ROOM_FURNISH['Sypialnia'];
  const ward = list.find((f) => f.cabinet && f.cabinet.type === 'przesuwna');
  assert.ok(ward, 'szafa przesuwna w Sypialni');
  const cfg = cm.normalizeCabinetConfig(ward.cabinet);
  const lay = cm.computeCabinetLayout(cfg);
  assert.deepEqual(lay.warnings, [], 'bez ostrzezen ukladu');
  const sec3 = cfg.sections[2];
  const modules = sec3.modules;
  const iCargo = modules.findIndex((m) => m.type === 'cargo');
  assert.ok(iCargo >= 0, 'modul cargo w 3. pionie');
  assert.equal(modules[iCargo - 1] && modules[iCargo - 1].type, 'shelf', 'polka bezposrednio nad cargo (w danych)');
  assert.equal(modules.filter((m) => m.type === 'cargo').length, 1, 'jeden modul cargo');

  const els = templates.generateFor('mebel-generyczny', cfg);
  const baskets = els.filter((e) => e.appliance === 'cargo-basket');
  assert.equal(baskets.length, 2, '2 kosze cargo');
  const cargoTop = Math.max(...baskets.map((b) => b.transform.y + b.height / 2));
  const cargoBot = Math.min(...baskets.map((b) => b.transform.y - b.height / 2));
  assert.ok(cargoBot >= 0 && cargoTop < 600, 'cargo u dolu szafy (y ' + cargoBot.toFixed(0) + '..' + cargoTop.toFixed(0) + ')');

  // polki w tym samym pionie co cargo (x ~ srodek 3. pionu)
  const cx = baskets[0].transform.x;
  const shelves = els.filter((e) => e.type === 'panel' && /Półka|Polka|Shelf/i.test(e.name || '') && Math.abs(e.transform.x - cx) < 5);
  assert.ok(shelves.length >= 3, 'polki w pionie cargo: ' + shelves.length);
  const above = shelves.map((s) => ({ s, gap: (s.transform.y - (s.thickness || 18) / 2) - cargoTop }));
  const direct = above.filter((a) => a.gap >= -2 && a.gap <= 20);
  assert.equal(direct.length, 1, 'dokladnie jedna polka bezposrednio nad cargo (odstep ' + JSON.stringify(above.map((a) => Math.round(a.gap))) + ')');
  // polka nie nachodzi na kosze cargo
  for (const b of baskets) {
    const sb0 = direct[0].s.transform.y - (direct[0].s.thickness || 18) / 2;
    assert.ok(sb0 >= b.transform.y + b.height / 2 - 2, 'polka nad koszem ' + b.name);
  }
  // polka jest nad cargo, a nie pod nim
  assert.ok(direct[0].s.transform.y > cargoTop, 'polka powyzej koszy');
  // dane: komentarz o uwadze
  assert.ok(SRC_ROOMS.includes('20261225-192016-8a21'), 'komentarz uwagi w rooms-data');
  assert.ok(SRC_ROOMS.includes('ramka-gniazdo-wlacznik'), 'ramka w danych Sypialni');
});
