// S315: Poddasze (20261225-203322-0dfa): "kontakty po obu stronach lozka, z wlacznikami do swiatelek".
// Po obu stronach lozka (przy kazdej szafce nocnej) wspolna ramka: modul gniazdka + modul wlacznika kinkietu
// (dekoracja ramka-gniazdo-wlacznik z S307, uzyta tak jak w Sypialni).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import * as THREE from 'three';
import * as decorations from '../../public/js/decorations.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { ROOM_FURNISH, ROOM_PRESETS } from '../../public/js/rooms-data.js';

const ROOM = 'Poddasze';
const list = ROOM_FURNISH[ROOM];
const room = ROOM_PRESETS.find((p) => p.name === ROOM);
const dec = (id) => decorations.decorationById(id);
const byDec = (id) => (list || []).filter((f) => f && f.dec === id);
const SRC_ROOMS = await readFile(new URL('../../public/js/rooms-data.js', import.meta.url), 'utf8');

// AABB 3D dekoracji/furniture w ukladzie sceny (x, y, z to srodki; ry ignorowane dla dekoracji na scianie).
function box3d(x, y, z, w, h, d) {
  return { x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2, z0: z - d / 2, z1: z + d / 2 };
}
function overlap3d(a, b) {
  return Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0)
    && Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0)
    && Math.min(a.z1, b.z1) > Math.max(a.z0, b.z0);
}

test('S315 Poddasze (20261225-203322-0dfa): ramka gniazdo + wlacznik kinkietu przy kazdej szafce nocnej, symetrycznie', () => {
  const nightstands = list.filter((f) => f.kind === 'nocna');
  assert.equal(nightstands.length, 2, '2 szafki nocne po obu stronach lozka');
  const bed = list.find((f) => f.kind === 'lozko');
  assert.ok(bed, 'lozko w Poddaszu');

  // pojedyncze gniazdko podwojne (bylo tylko po lewej) zastapione ramkami po obu stronach
  assert.equal(byDec('gniazdko-podwojne').length, 0, 'brak gniazdka podwojnego przy lozku (zastapione ramka)');
  assert.equal(byDec('gniazdko').filter((g) => g.z < -1600).length, 0, 'brak osobnych gniazdek przy lozku');
  assert.equal(byDec('wlacznik-swiatla').filter((w) => w.z < -1600).length, 0, 'wlacznik kinkietu jest w ramce');
  const frames = byDec('ramka-gniazdo-wlacznik');
  assert.equal(frames.length, 2, '2 ramki (gniazdo + wlacznik) — po jednej na szafke nocna');

  const fd = dec('ramka-gniazdo-wlacznik');
  assert.ok(fd, 'dekoracja ramka-gniazdo-wlacznik w katalogu');
  assert.equal(fd.proc, 'socket-switch', 'proceduralna geometria socket-switch');
  assert.equal(decorations.isSwitchElement({ type: 'appliance', appliance: 'socket-switch' }), true, 'ramka dziala jak wlacznik swiatla');

  const kink = byDec('kinkiet');
  assert.equal(kink.length, 2, '2 kinkiety (po jednym na szafke)');
  const nd = { width: 450, height: 500, depth: 400 };

  for (const n of nightstands) {
    const fs = frames.filter((f) => Math.abs((f.x || 0) - n.x) <= 225);
    assert.equal(fs.length, 1, 'dokladnie jedna ramka nad szafka x=' + n.x);
    const f = fs[0];

    // widocznosc: ramka na licu sciany tylnej (d=3500 -> lico z=-1734), nad blatem szafki (h=500), prosto
    assert.ok(Math.abs((f.z || 0) - (-room.d / 2 + 16)) <= 2, 'ramka na scianie tylnej: z=' + f.z);
    assert.ok((f.y || 0) >= 600 && (f.y || 0) <= 900, 'wysokosc ramki: ' + f.y);
    assert.ok((f.y || 0) > nd.height + 20, 'ramka nad blatem szafki nocnej');
    assert.ok(!f.ry, 'ramka nieobrocona (przodem do pokoju)');
    // nad ramka nie ma skosu (widoczna w calosci)
    const ceil = decorations.wallCeilingAt({ width: room.w, height: room.h, depth: room.d }, f.x, room.slope, room.slopeAngle);
    assert.ok(ceil > f.y + fd.height + 50, 'ramka pod linia skosu (sufit ' + Math.round(ceil) + ')');

    // brak kolizji ze szafka nocna (3D) i z kinkietem
    const nb = box3d(n.x, nd.height / 2, n.z, nd.width, nd.height, nd.depth);
    const fb = box3d(f.x, f.y + fd.height / 2, f.z, fd.width, fd.height, fd.depth);
    assert.equal(overlap3d(fb, nb), false, 'ramka nie wchodzi w szafke nocna x=' + n.x);
    const k = kink.find((kk) => Math.abs((kk.x || 0) - n.x) <= 60);
    assert.ok(k, 'kinkiet nad szafka nocna x=' + n.x);
    const kd = dec('kinkiet');
    const kb = box3d(k.x, k.y + kd.height / 2, k.z, kd.width, kd.height, kd.depth);
    assert.equal(overlap3d(fb, kb), false, 'ramka nie zaslania kinkietu x=' + n.x);
    // kinkiet jest w zasiegu wlacznika (toggleLightsNearSwitch: promien 3000)
    assert.ok(Math.hypot(k.x - f.x, (k.z || 0) - f.z) < 3000, 'kinkiet w zasiegu ramki-wlacznika');
  }

  // symetria wzgledem osi lozka
  const xs = frames.map((f) => f.x).sort((a, b) => a - b);
  assert.ok(Math.abs((xs[0] + xs[1]) / 2 - bed.x) <= 1, 'srodek ramek = os lozka: ' + xs.join(', ') + ' vs ' + bed.x);
  assert.ok(Math.abs((bed.x - xs[0]) - (xs[1] - bed.x)) <= 1, 'rowne odleglosci od osi lozka');
  assert.equal(frames[0].y, frames[1].y, 'ta sama wysokosc ramek po obu stronach');
  assert.equal(frames[0].z, frames[1].z, 'ta sama sciana ramek');

  // geometria ramki: wspolna ramka + modul gniazdka (lewy) + modul wlacznika (prawy)
  const g = new THREE.Group();
  applianceGroup({ type: 'appliance', appliance: 'socket-switch', width: fd.width, height: fd.height, depth: fd.depth }, g);
  const parts = [];
  g.traverse((o) => { if (o.userData && o.userData.socketPart) parts.push(o); });
  const part = (p) => parts.filter((o) => o.userData.socketPart === p);
  assert.equal(part('frame').length, 1, 'jedna wspolna ramka');
  assert.ok(part('well').length >= 1 && part('hole').length === 2 && part('pin').length >= 1, 'modul gniazdka');
  assert.equal(part('button').length, 1, 'modul wlacznika (klawisz)');
  assert.ok(part('led').length >= 1, 'dioda wlacznika');
  assert.ok(part('well')[0].position.x < 0 && part('button')[0].position.x > 0, 'gniazdo po lewej, wlacznik po prawej');

  // dane: komentarz z uwaga
  assert.ok(SRC_ROOMS.includes('20261225-203322-0dfa'), 'komentarz uwagi S315 w rooms-data');
});
