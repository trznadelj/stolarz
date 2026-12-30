// S255b: feedback do „Salon — wariant 2”: czerwony stolik (kolizja), brak uchwytów witryny,
// czarny kwiatek (kolory modelu GLB), przejście do drzwi wejściowych >= 0,6 m.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as decorations from '../../public/js/decorations.js';
import * as templates from '../../public/js/templates.js';
import { ROOM_FURNISH, ROOM_PRESETS } from '../../public/js/rooms-data.js';
import { WALK_PLAYER_RADIUS, WALK_WALL_MARGIN, walkBounds } from '../../public/js/walk-mode.js';

const ROOM_NAME = 'Salon — wariant 2';
const list = ROOM_FURNISH[ROOM_NAME];
const room = ROOM_PRESETS.find((p) => p.name === ROOM_NAME);

function decSize(id) {
  const d = decorations.decorationById(id) || {};
  return { w: d.width || (d.proc ? 600 : 200), h: d.height || 200, d: d.depth || (d.proc ? 500 : 200) };
}
function aabb(f, w, d) {
  const r = ((f.ry || 0) * Math.PI) / 180;
  const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
  const hx = c * w / 2 + s * d / 2, hz = s * w / 2 + c * d / 2;
  return { x0: f.x - hx, x1: f.x + hx, z0: f.z - hz, z1: f.z + hz };
}
function overlap(a, b) { return Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.z1, b.z1) > Math.max(a.z0, b.z0); }
function footprint(f) {
  if (f.dec) { const ds = decSize(f.dec); return aabb(f, f.w || ds.w, f.d || ds.d); }
  const tpl = templates.getTemplate(f.kind);
  const p = Object.assign({}, tpl.defaults, f.overrides || {});
  return aabb(f, p.width, p.depth);
}
const sideTable = list.find((f) => f.kind === 'stol' && f.overrides && f.overrides.height >= 480);
const coffeeTable = list.find((f) => f.kind === 'stol' && f !== sideTable);
const plant = list.find((f) => f.dec === 'monstera-srednia');
const sofa = list.find((f) => f.dec === 'sofa-3');

test('S255b Salon — wariant 2: stolik nie koliduje z żadnym meblem (brak czerwonego podświetlenia) i ma drewno', () => {
  assert.ok(sideTable && coffeeTable && plant && sofa, 'stoliki, monstera i kanapa');
  const sb = footprint(sideTable);
  for (const f of list) {
    if (f === sideTable) continue;
    if (f.dec === 'dywan' || f.dec === 'lampka' || f.dec === 'ksiazki' || f.dec === 'wazon' || f.dec === 'gniazdko' || f.dec === 'gniazdko-podwojne' || f.dec === 'przelacznik' || f.dec === 'roleta' || f.dec === 'zaluzje' || f.dec === 'telewizor') continue;
    const b = footprint(f);
    assert.equal(overlap(sb, b), false, 'stolik pomocniczy koliduje z: ' + (f.dec || f.kind));
  }
  assert.equal(sideTable.material, 'm-oak-natural18', 'stolik w tym samym drewnie co ława (Dąb Naturalny)');
  const els = templates.generateFor('stol', Object.assign({}, templates.getTemplate('stol').defaults, sideTable.overrides, { materialId: sideTable.material }));
  assert.ok(els.length > 0, 'elementy stolika');
  els.forEach((e) => { if (e.type === 'confirmat' || e.type === 'eccentric' || e.type === 'through') return; assert.equal(e.materialId, 'm-oak-natural18', 'każda płyta stolika w drewnie: ' + e.name); }); // S416: okucia (konfirmaty) osobno
  // monstera w granicach pokoju (wcześniej wychodziła za lewą ścianę)
  const pb = footprint(plant);
  assert.ok(pb.x0 >= -room.w / 2 && pb.x1 <= room.w / 2 && pb.z0 >= -room.d / 2 && pb.z1 <= room.d / 2, 'monstera w granicach pokoju');
  const sofaB = footprint(sofa);
  assert.equal(overlap(pb, sofaB), false, 'monstera nie zasłania kanapy');
});

test('S255b witryna: szklane skrzydła mają uchwyty', () => {
  const d = templates.getTemplate('witryna').defaults;
  const els = templates.generateFor('witryna', Object.assign({}, d, { materialId: 'm-oak-natural18' }));
  const doors = els.filter((e) => e.type === 'door');
  assert.equal(doors.length, 2, '2 skrzydła witryny');
  doors.forEach((e) => {
    assert.equal(e.materialId, 'm-glass4', 'skrzydło szklane');
    assert.notEqual(e.handle, false, 'skrzydło witryny ma uchwyt: ' + e.name);
    assert.equal(e.handle, true, 'handle=true: ' + e.name);
  });
});

test('S255b/S299 kwiatek (wazon-kwiaty.glb): jasne materiały PBR — nie jest czarny', () => {
  // S299: wazon-kwiaty.glb to własny bukiet róż w szklanym wazonie (Blender) — materiały teksturowane (baseColorTexture).
  const buf = fs.readFileSync(new URL('../../public/models/wazon-kwiaty.glb', import.meta.url));
  assert.equal(buf.toString('ascii', 0, 4), 'glTF', 'to plik GLB');
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  const mats = gltf.materials || [];
  assert.ok(mats.length >= 5, 'materiały modelu kwiatów: ' + mats.length);
  const byName = (n) => mats.find((m) => m.name === n);
  const petal = byName('Rose_Petal'), petal2 = byName('Rose_Petal_Cream'), leaf = byName('Rose_Leaf'), glass = byName('Glass_Vase');
  assert.ok(petal && petal2 && leaf && glass, 'materiały płatków, liści i szkła wazonu');
  const rgb = (m) => (m.pbrMetallicRoughness && m.pbrMetallicRoughness.baseColorFactor) || [1, 1, 1, 1];
  const lum = (m) => { const c = rgb(m); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const hasTex = (m) => !!(m.pbrMetallicRoughness && m.pbrMetallicRoughness.baseColorTexture);
  assert.ok(hasTex(petal) && hasTex(petal2) && hasTex(leaf), 'płatki i liście mają teksturę baseColor (PBR)');
  assert.ok(lum(petal) >= 0.5 && lum(leaf) >= 0.5 && lum(glass) >= 0.5, 'płatki, liście i szkło jasne (nie czarne)');
  mats.forEach((m) => {
    const c = rgb(m);
    assert.ok(Math.max(c[0], c[1], c[2]) >= 0.05, 'materiał ' + m.name + ' nie jest czarny: ' + JSON.stringify(c));
  });
});

test('S255b Salon — wariant 2: przejście z wnętrza do drzwi wejściowych >= 0,6 m (tryb chodzenia)', () => {
  const bounds = walkBounds({ width: room.w, depth: room.d }, WALK_WALL_MARGIN);
  const R = WALK_PLAYER_RADIUS;
  // przeszkody w planie: bryły na wysokości ciała (bez dywanu, lamp wiszących i drobiazgów na blatach)
  const skipDec = ['dywan', 'roleta', 'zaluzje', 'gniazdko', 'gniazdko-podwojne', 'przelacznik', 'telewizor', 'ksiazki', 'wazon', 'lampka', 'lampa-sufitowa', 'wazon-kwiaty'];
  const obs = [];
  for (const f of list) {
    if (f.dec) {
      if (skipDec.includes(f.dec)) continue;
      const b = footprint(f); obs.push(Object.assign({ name: f.dec }, b));
    } else if (f.kind) {
      const tpl = templates.getTemplate(f.kind);
      const p = Object.assign({}, tpl.defaults, f.overrides || {});
      if ((f.y || 0) + p.height < 150) continue;
      const b = footprint(f); obs.push(Object.assign({ name: f.kind }, b));
    }
  }
  const free = (x, z) => x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ &&
    !obs.some((b) => x > b.x0 - R && x < b.x1 + R && z > b.z0 - R && z < b.z1 + R);
  const step = 50;
  const nx = Math.round((bounds.maxX - bounds.minX) / step), nz = Math.round((bounds.maxZ - bounds.minZ) / step);
  const seen = new Uint8Array((nx + 1) * (nz + 1));
  const idOf = (ix, iz) => ix * (nz + 1) + iz;
  const q = [];
  const push = (x, z) => {
    const ix = Math.round((x - bounds.minX) / step), iz = Math.round((z - bounds.minZ) / step);
    if (ix < 0 || ix > nx || iz < 0 || iz > nz) return;
    const id = idOf(ix, iz); if (seen[id]) return;
    if (!free(bounds.minX + ix * step, bounds.minZ + iz * step)) return;
    seen[id] = 1; q.push([ix, iz]);
  };
  // start: środek pokoju / okolice środka (kamera Prezentacji)
  [[0, 0], [0, -500], [-500, -800], [500, -800], [900, -900], [-1000, 0]].forEach((s) => push(s[0], s[1]));
  // cel: strefa przed drzwiami wejściowymi (front, x 1350..2150)
  const targets = [[1750, 1700], [1700, 1600], [1900, 1600], [2000, 1600], [1500, 1600]];
  let hit = null, head = 0;
  while (head < q.length && !hit) {
    const cur = q[head++];
    const x = bounds.minX + cur[0] * step, z = bounds.minZ + cur[1] * step;
    if (targets.some((t) => Math.hypot(x - t[0], z - t[1]) <= 150)) { hit = [x, z]; break; }
    for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const jx = cur[0] + d[0], jz = cur[1] + d[1];
      if (jx < 0 || jx > nx || jz < 0 || jz > nz) continue;
      const id = idOf(jx, jz); if (seen[id]) continue;
      if (!free(bounds.minX + jx * step, bounds.minZ + jz * step)) continue;
      seen[id] = 1; q.push([jx, jz]);
    }
  }
  assert.ok(hit, 'da się dojść z wnętrza pokoju do drzwi wejściowych (brak zastawionej ścieżki)');
  // fizyczne przęsło po prawej stronie fotela (od fotela do ściany) >= 0,6 m
  const rightChair = list.find((f) => f.dec === 'fotel' && f.x > 0);
  const cb = footprint(rightChair);
  const wallFace = room.w / 2 - 20;
  assert.ok(wallFace - cb.x1 >= 600, 'przejście między fotelem a prawą ścianą >= 0,6 m: ' + Math.round(wallFace - cb.x1) + ' mm');
  // fotel nie nachodzi na stolik kawowy ani kanapę
  assert.equal(overlap(cb, footprint(coffeeTable)), false, 'fotel nie nachodzi na ławę');
  assert.equal(overlap(cb, footprint(sofa)), false, 'fotel nie nachodzi na kanapę');
});
