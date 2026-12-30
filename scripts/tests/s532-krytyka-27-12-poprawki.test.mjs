// S532: poprawki z oceny Krytyka (68 zrzutów, 28.12.2026) — część uwag ze starego stagingu.
// (1) Czerwone fronty/krawędzie szaf: plecy MDF nabijane z tyłu (z = -d/2 - 1.5) przy szafce dosuniętej do ściany
//     były outOfRoom → collisionMaterial (czerwony) na całej szafce. Teraz plecy mają noCollide (3 mm nie liczy się do kolizji).
// (2) Sypialnia: umywalka z baterią na komodzie — sprawdzone, nie ma w obecnych danych (usunięta wcześniej).
// (3) Kolory: wazony z czerwono-turkusowego GLB (ref-01/04) → ceramiczny dzbanek; różowy bieżnik biurka → lniany ecru.
// (4) Patelnie ref-03: S506 (uchwyt-scienny + RW3) — nadal na miejscu.
// (5) Garaż: stojak z oponami pod sufitem usunięty.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import { ROOM_FURNISH, ROOM_PRESETS } from '../../public/js/rooms-data.js';
import { readFileSync } from 'node:fs';

const SCENE = readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const ROOMS = readFileSync(new URL('../../public/js/rooms-data.js', import.meta.url), 'utf8');
const REF = readFileSync(new URL('../../public/js/demo-kuchnie-ref.js', import.meta.url), 'utf8');

test('S532 (1): plecy MDF z tyłu nie wchodzą do kolizji (noCollide) — szafka przy ścianie nie robi się czerwona', () => {
  store.setState(store.emptyState());
  const els = templates.generateFor('szafka-wiszaca', { width: 600, height: 700, depth: 320, doors: 2, backType: 'mdf', backMount: 'rear' });
  const back = els.find((e) => e.type === 'panel' && /Tył/.test(e.name));
  assert.ok(back, 'plecy MDF istnieją');
  assert.equal(back.thickness, 3, 'plecy MDF 3 mm');
  assert.equal(back.materialId, 'm-mdf3', 'materiał m-mdf3');
  assert.ok(SCENE.includes("e.materialId === 'm-mdf3' && Number(e.thickness) <= 3"), 'źródło: detectCollisions pomija plecy MDF 3 mm');
});

test('S532 (1b): szafki wiszące w Pralni przy ścianie — żaden solid nie wystaje poza pokój', () => {
  store.setState(store.emptyState());
  const room = ROOM_PRESETS.find((r) => r.name === 'Pralnia');
  const hw = room.w / 2, hd = room.d / 2, hh = room.h;
  const items = ROOM_FURNISH['Pralnia'].filter((f) => f.kind === 'szafka-wiszaca');
  assert.ok(items.length >= 3, 'szafki wiszące w Pralni: ' + items.length);
  let checked = 0;
  for (const f of items) {
    const tp = templates.getTemplate(f.kind);
    const els = templates.generateFor(f.kind, Object.assign({}, tp.defaults, f.overrides || {}, { materialId: f.material }));
    for (const e of els) {
      if (['panel', 'door', 'drawer', 'frame'].indexOf(e.type) < 0 || e.noCollide) continue;
      if (e.type === 'panel' && e.materialId === 'm-mdf3' && Number(e.thickness) <= 3) continue; // S532: plecy 3 mm poza kolizjami
      const t = e.thickness || e.depth || 18;
      const m = new THREE.Matrix4().compose(new THREE.Vector3(e.transform.x, (e.transform.y || 0) + (f.y || 0), e.transform.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, e.transform.ry || 0, 0, 'XYZ')), new THREE.Vector3(1, 1, 1));
      const bb = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(0, 0, 0), new THREE.Vector3(e.width, e.height, t)).applyMatrix4(m);
      const wx = f.x, wz = f.z;
      assert.ok(bb.min.z + wz >= -hd - 1 && bb.max.z + wz <= hd + 1, 'z w pokoju: ' + e.name + ' ' + (bb.min.z + wz).toFixed(1));
      assert.ok(bb.min.x + wx >= -hw - 1 && bb.max.x + wx <= hw + 1, 'x w pokoju: ' + e.name);
      assert.ok(bb.max.y <= hh + 1, 'y w pokoju: ' + e.name);
      checked++;
    }
  }
  assert.ok(checked > 20, 'sprawdzono solidy: ' + checked);
});

test('S532 (2): Sypialnia bez umywalki/zlewu na komodzie', () => {
  const syp = ROOM_FURNISH['Sypialnia'];
  assert.ok(syp && syp.length > 10, 'Sypialnia ma meble');
  assert.equal(syp.filter((f) => f.dec === 'zlew' || f.kind === 'szafka-pod-umywalke' || f.dec === 'bateria').length, 0, 'brak zlewu/umywalki/baterii w Sypialni');
});

test('S532 (3): stonowane kolory — wazony ref-01/04 → dzbanek, bieżnik biurka ecru', () => {
  const fn = (n) => { const a = REF.indexOf('function ' + n + '(def)'); const b = REF.indexOf('\nfunction ', a + 1); return a < 0 ? '' : REF.slice(a, b < 0 ? REF.length : b); };
  const b1 = fn('build01');
  const b4 = fn('build04');
  assert.ok(!/addDecor\(def, 'wazon'/.test(b1), 'ref-01: bez czerwono-turkusowego wazonu');
  assert.ok(!/addDecor\(def, 'wazon'/.test(b4), 'ref-04: bez czerwono-turkusowego wazonu');
  // S656: ref-01 ma suszone trawy (suchiatki) zamiast dzbanka; ref-04 nadal ceramiczny dzbanek
  assert.ok(/'suchiatki'/.test(b1) && /'dzbanek'/.test(b4), 'ref-01: suszone trawy, ref-04: ceramiczny dzbanek zamiast wazonu');
  const biuro = ROOM_FURNISH['Biuro'];
  const biez = biuro.find((f) => f.dec === 'bieznik');
  assert.ok(biez, 'bieżnik na biurku');
  assert.equal(biez.color, '#d9cfc0', 'bieżnik lniany ecru zamiast różowego');
  assert.ok(ROOMS.includes("color: '#d9cfc0'"), 'kolor w danych');
});

test('S532 (4): patelnie ref-03 nadal na listwie ściennej (S506)', () => {
  const b3 = (() => { const a = REF.indexOf('function build03(def)'); const b = REF.indexOf('\nfunction ', a + 1); return REF.slice(a, b < 0 ? REF.length : b); })();
  assert.ok(b3.includes("'uchwyt-scienny'"), 'listwa z hakami');
  assert.ok(b3.includes('const RW3'), 'odstęp od ściany RW3');
  assert.ok((b3.match(/'patelnia'/g) || []).length >= 3, '3 patelnie na ścianie');
});

test('S532 (5): Garaż bez stojaka z oponami pod sufitem', () => {
  assert.ok(!ROOMS.includes("dec: 'stojak-opony-sufit'"), 'stojak opony usunięty z danych');
  const gar = ROOM_FURNISH['Garaż'] || [];
  assert.equal(gar.filter((f) => f.dec === 'stojak-opony-sufit').length, 0, 'brak opon w Garażu');
  assert.ok(gar.length >= 5, 'Garaż nadal umeblowany: ' + gar.length);
});
