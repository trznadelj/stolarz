// S275: drzwiczki szafki w Biurze otwieraly sie na biurko/sciane (probki limitu za rzadkie + 0 marginesu),
// swiatlo wpadalo przez sufit/sciany (brak castShadow), za oknem byla pustka (brak gruntu/nieba),
// oraz nie dalo sie otworzyc okna w Prezentacji w trybie chodzenia (tapniecie).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as cabinet from '../../public/js/cabinet.js';
import { ROOM_FURNISH } from '../../public/js/rooms-data.js';
import { doorSwingLimit, doorSwingObstacles } from '../../public/js/door-swing.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

test('S275: skrzydla szafki w Biurze zatrzymuja sie przed biurkiem i sciana (limit z marginesem)', () => {
  store.setState(store.emptyState());
  store.setRoom({ width: 3000, height: 2500, depth: 3000 });
  store.setOpenings([]);
  const f = ROOM_FURNISH['Biuro'].find((x) => x.cabinet);
  assert.ok(f, 'szafka w Biurze');
  const grp = cabinet.placeCabinetConfig(f.cabinet, { x: f.x, z: f.z, ry: f.ry, material: f.material });
  const doors = store.state.elements.filter((e) => e.groupId === grp.id && e.type === 'door');
  assert.equal(doors.length, 2);
  const deskBox = { el: { id: 'desk', groupId: 'gdesk', name: 'Biurko' }, b: { min: { x: -600, y: 0, z: -1480 }, max: { x: 600, y: 750, z: -880 } } };
  const cabBox = { el: { id: 'cab', groupId: grp.id, name: 'Szafka' }, b: { min: { x: 650, y: 0, z: -1500 }, max: { x: 1450, y: 740, z: -1080 } } };
  for (const d of doors) {
    const t = d.transform;
    const obs = doorSwingObstacles(d, { room: store.room, boxes: [deskBox, cabBox] });
    const base = { x: t.x, z: t.z, width: d.width, thickness: d.thickness, rx: t.rx, ry: t.ry, rz: t.rz, hingeSide: d.hingeSide, pivotZ: -(d.thickness || 18) / 2 };
    const res = doorSwingLimit(base, obs, { maxAngle: 110, step: 1, hingeOut: d.thickness || 18, clearance: 60 });
    assert.equal(res.blocked, true, 'skrzydlo ' + d.hingeSide + ' trafia w przeszkode przed 110 st.');
    assert.ok(res.angle <= 96, 'limit ~90 st. (nie na biurko/sciane): ' + res.angle + ' (' + d.hingeSide + ')');
    if (d.hingeSide === 'right') assert.ok(res.angle <= 92, 'prawe skrzydlo nie wchodzi w sciane: ' + res.angle);
    const safe = Math.max(0, res.angle - 1);
    const at = doorSwingLimit(base, obs, { maxAngle: safe, step: 1, hingeOut: d.thickness || 18, clearance: 60 });
    assert.equal(at.blocked, false, 'do maxOpen bez przenikania');
  }
  // gestosc probek: skrzydlo nie przeskakuje przez naroznik miedzy probkami
  const sw = read('public/js/door-swing.js');
  assert.match(sw, /Math\.ceil\(w \/ 40\)/, 'probki co max 40 mm');
  assert.match(sw, /opts && opts\.clearance/, 'margines czystosci w doorSwingLimit');
  assert.match(read('public/js/scene.js'), /clearance: 60/, 'maxOpenAngleFor uzywa marginesu 60 mm');
});

test('S275: sciany i sufit rzucaja cien (slonce nie wpada przez sufit), za oknem grunt + niebo, tap otwiera okno', () => {
  const sc = read('public/js/scene.js');
  assert.ok((sc.match(/castShadow = true; \/\/ S275/g) || []).length >= 4, 'sciany/sufit/skos rzucaja cien');
  assert.match(sc, /ceil\.castShadow = true; \/\/ S275/);
  assert.match(sc, /function ensureExterior\(\)/);
  assert.match(read('public/js/scene-exterior.js'), /PlaneGeometry\(60000, 60000\)/, 'grunt za oknem w module scene-exterior.js (S399)');
  assert.match(sc, /ensureExterior\(\); \/\/ S275/);
  assert.match(sc, /bg: 0xb8bdc2/, 'S422b: neutralne tło w Prezentacji — świat tylko przez okna (nie błękit 0x9fc6ea)');
  assert.ok(!/bg: 0x8f8c87/.test(sc), 'stare szare tlo usuniete');
  // otwieranie okna tapnieciem w trybie chodzenia (wczesniej pointerdown byl blokowany przez isWalking)
  assert.match(sc, /function pickOpeningAtClient\(clientX, clientY\)/);
  assert.match(sc, /const opHit = pickOpeningAtClient\(e\.clientX, e\.clientY\);/);
  assert.match(sc, /if \(opHit\) toggleOpening\(opHit\);/);
  assert.match(sc, /e\.type === 'pointerup' && walkLookPointer/);
  assert.match(sc, /walkLookPointer\.moved = true/, 'przeciaganie nie jest tapnieciem');
});

