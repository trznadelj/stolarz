// S296 -> S307: Sypialnia - kontakty i wlaczniki w JEDNEJ podwojnej ramce przy kazdej szafce nocnej.
// S296 (25.12 18:48, 20261225-164856-f15e): pojedyncze gniazdko obok wlacznika.
// S307 (25.12 wieczorem, 20261225-191853-98da): "Kontakty i pstryczki w jednej ramce" - wspolna ramka
// z modulem gniazdka i modulem wlacznika (dekoracja 'ramka-gniazdo-wlacznik').
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as THREE from 'three';
import * as decorations from '../../public/js/decorations.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { ROOM_FURNISH, ROOM_PRESETS } from '../../public/js/rooms-data.js';

const dec = (id) => decorations.decorationById(id);
const byDec = (list, id) => (list || []).filter((f) => f && f.dec === id);
const room = ROOM_PRESETS.find((p) => p.name === 'Sypialnia');

function box(f, w, d) {
  return { x0: f.x - w / 2, x1: f.x + w / 2, z0: f.z - d / 2, z1: f.z + d / 2 };
}
function overlap(a, b) { return Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.z1, b.z1) > Math.max(a.z0, b.z0); }

test('S307 Sypialnia (20261225-191853-98da): przy kazdej szafce nocnej wspolna ramka gniazdo + wlacznik', () => {
  const list = ROOM_FURNISH['Sypialnia'];
  const nightstands = list.filter((f) => f.kind === 'nocna');
  assert.equal(nightstands.length, 2, '2 szafki nocne');

  // S307: brak osobnych gniazdek i wlacznikow przy lozku, zamiast nich 2 wspolne ramki
  assert.equal(byDec(list, 'gniazdko').filter((g) => g.z < -1900).length, 0, 'brak osobnych gniazdek przy lozku');
  assert.equal(byDec(list, 'wlacznik-swiatla').filter((g) => g.z < -1900).length, 0, 'brak osobnych wlacznikow przy lozku');
  assert.equal(byDec(list, 'gniazdko-podwojne').length, 0, 'w Sypialni zadnych gniazd podwojnych');

  const frames = byDec(list, 'ramka-gniazdo-wlacznik');
  assert.equal(frames.length, 2, '2 wspolne ramki (po jednej na szafke nocna)');
  const fd = dec('ramka-gniazdo-wlacznik');
  assert.ok(fd, 'dekoracja ramka-gniazdo-wlacznik w katalogu');
  assert.equal(fd.proc, 'socket-switch', 'proceduralna geometria socket-switch');
  assert.equal(fd.cat, 'install', 'kategoria instalacje');

  for (const n of nightstands) {
    const fs2 = frames.filter((g) => Math.abs(g.x - n.x) <= 250);
    assert.equal(fs2.length, 1, 'po jednej ramce przy szafce x=' + n.x);
    const g = fs2[0];

    // ramka nad szafka nocna, w granicach pokoju i na scianie tylnej
    assert.ok(g.x >= n.x - 225 + 40 && g.x <= n.x + 225 - 40, 'ramka nad szafka nocna: ' + g.x);
    assert.ok(g.z > -room.d / 2 && g.z < 0, 'ramka na scianie tylnej');
    assert.ok(g.y >= 600 && g.y <= 900, 'wysokosc ramki: ' + g.y);

    // ramka obejmuje oba moduly: szersza niz pojedyncze gniazdko (2 moduly w jednej ramce)
    assert.ok(fd.width >= 150 && fd.width <= 190, 'szerokosc podwojnej ramki: ' + fd.width);
    assert.ok(fd.height >= 70 && fd.height <= 100, 'wysokosc ramki: ' + fd.height);
    assert.ok(Math.abs(fd.width - 2 * dec('gniazdko').width) <= 20, 'ramka ~ 2 moduly gniazdka');

    // nad blatem szafki nocnej (height 500) i brak nachodzenia na szafke
    assert.ok(g.y - fd.height / 2 > 500 - 40, 'ramka nad blatem szafki');
    const gb = box(g, fd.width, fd.depth);
    const nb = box(n, 450, 400);
    assert.equal(overlap(gb, nb), false, 'ramka nie nachodzi na szafke nocna');
  }
  const xs = frames.map((g) => g.x).sort((a, b) => a - b);
  assert.deepEqual(xs, [-1025, 1025], 'ramki symetrycznie przy szafkach nocnych');
});

test('S307 ramka-gniazdo-wlacznik: geometria ma wspolna ramke, modul gniazdka i modul wlacznika', () => {
  const fd = dec('ramka-gniazdo-wlacznik');
  const g = new THREE.Group();
  applianceGroup({ type: 'appliance', appliance: 'socket-switch', width: fd.width, height: fd.height, depth: fd.depth }, g);
  const parts = [];
  g.traverse((o) => { if (o.userData && o.userData.socketPart) parts.push(o); });
  const count = (p) => parts.filter((o) => o.userData.socketPart === p).length;
  assert.equal(count('frame'), 1, 'jedna wspolna ramka');
  assert.ok(count('well') >= 1 && count('hole') === 2 && count('pin') >= 1, 'modul gniazdka (studzienka, 2 otwory, bolec)');
  assert.equal(count('button'), 1, 'modul wlacznika (klawisz/przycisk)');
  assert.ok(count('led') >= 1, 'dioda wlacznika');
  assert.equal(count('divider'), 1, 'podzial ramki na dwa moduly');
  // ramka jest szersza niz wysoka (2 moduly obok siebie)
  const frame = parts.find((o) => o.userData.socketPart === 'frame');
  assert.ok(frame && frame.geometry, 'ramka ma geometrie');
  assert.ok(fd.width > fd.height * 1.6, 'ramka pozioma');

  // zachowanie: nowa ramka to element wlacznika (klikniecie gasi/zapala lampy w poblizu)
  assert.equal(decorations.isSwitchElement({ type: 'appliance', appliance: 'socket-switch' }), true);
  assert.equal(decorations.isSwitchElement({ type: 'appliance', appliance: 'gniazdko' }), false);

  // i18n PL/EN
  assert.ok(decorations.decorationSearchText(fd).includes('ramka'), 'nazwa PL zawiera "ramka"');
});
