// S291: Poddasze — szafa pod skos (uwagi 20261225-160519-8aa2, 20261225-160900-039f).
// 1) Do lampek (kinkiety) sa kontakty i wlaczniki na scianie (nad szafkami nocnymi), jak w Sypialni.
// 2) Drzwi na scianie frontowej otwieraja sie swobodnie — skrzydlo nie uderza w lozko ani inne meble.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import { buildPlanPrimitives } from '../../public/js/plan-render.js';
import * as templates from '../../public/js/templates.js';
import * as decorations from '../../public/js/decorations.js';
import { ROOM_PRESETS, ROOM_FURNISH, ROOM_OPENINGS } from '../../public/js/rooms-data.js';

const ROOM = 'Poddasze — szafa pod skos';
const list = ROOM_FURNISH[ROOM];
const room = ROOM_PRESETS.find((p) => p.name === ROOM);
const dec = (id) => decorations.decorationById(id);
const byDec = (id) => list.filter((f) => f && f.dec === id);
const rad = (ry) => ((ry || 0) * Math.PI) / 180;

// AABB stopy mebla w planie (obrot -ry jak w placeFurniture).
function aabb(f, w, d) {
  const r = rad(f.ry);
  const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
  const hx = c * w / 2 + s * d / 2, hz = s * w / 2 + c * d / 2;
  return { x0: f.x - hx, x1: f.x + hx, z0: f.z - hz, z1: f.z + hz };
}
function overlap(a, b) { return Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.z1, b.z1) > Math.max(a.z0, b.z0); }
function segHitsBox(x1, z1, x2, z2, b) {
  // odcinkowe przecinanie z prostokatem (slab)
  const dx = x2 - x1, dz = z2 - z1;
  let t0 = 0, t1 = 1;
  const clip = (p, q) => {
    if (Math.abs(p) < 1e-9) return q >= 0;
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
    return true;
  };
  return clip(-dx, x1 - b.x0) && clip(dx, b.x1 - x1) && clip(-dz, z1 - b.z0) && clip(dz, b.z1 - z1) && t0 <= t1;
}

// Stopy mebli Stojacych (lozko, szafki nocne, szafa).
function furnitureFootprints() {
  const out = [];
  list.forEach((f) => {
    if (!f || !f.kind) return;
    if (f.kind === 'szafa-przesuwna') {
      const o = f.overrides || {};
      out.push({ name: 'szafa', b: aabb(f, o.width || 2900, o.depth || 600) });
      return;
    }
    const tp = templates.getTemplate(f.kind);
    if (!tp) return;
    const p = Object.assign({}, tp.defaults, f.overrides || {});
    out.push({ name: f.kind, b: aabb(f, p.width, p.depth) });
  });
  return out;
}

test('S291 Poddasze pod skosem (8aa2): kontakty i wlaczniki lampek przy szafkach nocnych', () => {
  const nightstands = list.filter((f) => f.kind === 'nocna');
  assert.equal(nightstands.length, 2, '2 szafki nocne');
  assert.equal(byDec('kinkiet').length, 2, '2 kinkiety');
  const sockets = byDec('gniazdko-podwojne');
  const switches = byDec('wlacznik-swiatla');
  assert.equal(sockets.length, 2, '2 podwojne gniazdka (po jednym na szafke)');
  assert.equal(switches.length, 2, '2 przyciski scienne lampek (po jednym na szafke)');
  assert.ok(switches.every((s) => dec('wlacznik-swiatla').proc === 'wall-switch'), 'wlacznik to wall-switch');
  nightstands.forEach((n) => {
    const sock = sockets.find((g) => Math.abs(g.z - n.z) <= 60);
    assert.ok(sock, 'gniazdko nad szafka nocna z=' + n.z);
    assert.ok(sock.y >= 500 && sock.y <= 900, 'gniazdko nad blatem szafki (nie za nia): ' + sock.y);
    assert.ok((sock.ry || 0) === 90, 'gniazdko na lewej scianie (ry 90)');
    const sw = switches.find((s) => Math.abs(s.z - n.z) <= 60);
    assert.ok(sw, 'wlacznik przy szafce nocnej z=' + n.z);
    assert.ok(sw.y >= 600 && sw.y <= 1100, 'wysokosc wlacznika: ' + sw.y);
    assert.ok((sw.ry || 0) === 90, 'wlacznik na lewej scianie (ry 90)');
    // jak w Sypialni/S286: przycisk nad gniazdkiem, bez nachodzenia (z uwzglednieniem wysokosci)
    const sb = { x0: sock.x - 80, x1: sock.x + 80, z0: sock.z - 8, z1: sock.z + 8 };
    const wb = { x0: sw.x - 43, x1: sw.x + 43, z0: sw.z - 8, z1: sw.z + 8 };
    const overlap3d = overlap(sb, wb) && (sw.y < sock.y + 80 + 40 && sock.y + 80 > sw.y - 40);
    assert.equal(overlap3d, false, 'wlacznik nie nachodzi na gniazdko');
    assert.ok(Math.abs(sock.x + room.w / 2) <= 30 && Math.abs(sw.x + room.w / 2) <= 30, 'na lewej scianie (x ~ -w/2)');
    assert.ok(sock.z >= -room.d / 2 && sock.z <= room.d / 2, 'gniazdko w scianie');
  });
  // kinkiety nad szafkami (x ~ -1915), a gniazdka/wlaczniki na tej samej wysokosci co para
  const kink = byDec('kinkiet');
  nightstands.forEach((n) => assert.ok(kink.some((k) => Math.abs(k.z - n.z) <= 60), 'kinkiet nad szafka z=' + n.z));
});

test('S291 Poddasze pod skosem (039f): skrzydlo drzwi frontowych otwiera sie swobodnie (brak kolizji w rzucie)', () => {
  const door = ROOM_OPENINGS[ROOM].find((o) => o.type === 'door' && o.wall === 'front');
  assert.ok(door, 'drzwi na scianie frontowej');
  const w = door.w || 900;
  const L = room.w;
  const cx = (door.pos - 0.5) * L;
  const hingeX = cx - w / 2, hingeZ = room.d / 2; // zawias w planie: lewy skraj otworu (plan-render)
  const fps = furnitureFootprints();
  // 1) skrzydlo w zakresie 0..90° (co 5°) nie przecina zadnego mebla (z 20 mm marginesem)
  for (let a = 0; a <= 90; a += 5) {
    const t = rad(a);
    const px = hingeX + Math.cos(t) * w, pz = hingeZ - Math.sin(t) * w;
    fps.forEach(({ name, b }) => {
      const eb = { x0: b.x0 - 20, x1: b.x1 + 20, z0: b.z0 - 20, z1: b.z1 + 20 };
      assert.equal(segHitsBox(hingeX, hingeZ, px, pz, eb), false, 'skrzydlo ' + a + '° uderza w ' + name + ' ' + JSON.stringify(b));
    });
  }
  // 2) cwiartka otwarcia (900 mm w glab) wolna od stop mebli
  const openZone = { x0: hingeX, x1: hingeX + w, z0: hingeZ - w, z1: hingeZ };
  fps.forEach(({ name, b }) => assert.equal(overlap(openZone, b), false, 'mebel w strefie otwarcia drzwi: ' + name + ' ' + JSON.stringify(b)));
  // 3) lozko nie wystaje w strefe otwarcia (z < d/2 - w) — regresja: bylo z do 1300 przy d/2=2100
  const bed = list.find((f) => f.kind === 'lozko');
  const bt = templates.getTemplate('lozko').defaults;
  const bb = aabb(bed, bt.width, bt.depth);
  assert.ok(bb.z1 <= room.d / 2 - w - 50, 'lozko poza strefa skrzydla: z1=' + bb.z1 + ' (granica ' + (room.d / 2 - w) + ')');
  const nights = list.filter((f) => f.kind === 'nocna');
  const nd = templates.getTemplate('nocna').defaults;
  nights.forEach((n) => {
    const nb = aabb(n, nd.width, nd.depth);
    assert.equal(overlap(nb, bb), false, 'szafka nocna nie wchodzi w lozko: ' + JSON.stringify(nb));
    assert.ok(nb.z0 >= -room.d / 2 + 20 && nb.z1 <= room.d / 2 - 20, 'szafka w pokoju');
  });
  const ward = list.find((f) => f.kind === 'szafa-przesuwna');
  const wo = ward.overrides;
  const wb = aabb(ward, wo.width, wo.depth);
  nights.forEach((n) => assert.equal(overlap(aabb(n, nd.width, nd.depth), wb), false, 'szafka nie wchodzi w szafe'));
  assert.ok(Math.abs(hingeX + 450 - cx) < 1, 'zawias = lewy skraj otworu');
});

test('S291 Poddasze pod skosem (039f): w rzucie 2D luk drzwi nie przecina mebli', () => {
  resetStore(store);
  store.setRoom({ width: room.w, height: room.h, depth: room.d });
  ROOM_OPENINGS[ROOM].forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w, o));
  const prims = buildPlanPrimitives({ dims: false, grid: false, title: false });
  const doorPrims = prims.filter((p) => p.g === 'plan-opening' && p.ga['data-type'] === 'door' && p.ga['data-wall'] === 'front');
  const arc = doorPrims.find((p) => p.t === 'poly');
  const leaf = doorPrims.find((p) => p.t === 'line');
  assert.ok(arc && leaf, 'rzut 2D rysuje skrzydlo i luk drzwi frontowych');
  const w = Number(arc.ga['data-w']);
  const door = ROOM_OPENINGS[ROOM].find((o) => o.type === 'door' && o.wall === 'front');
  const hx = (door.pos - 0.5) * room.w - w / 2, hz = room.d / 2;
  const fps = furnitureFootprints();
  // kazdy punkt luku lezy na okregu o promieniu = szerokosc skrzydla i poza meblami
  arc.pts.forEach(([x, z]) => {
    assert.ok(Math.abs(Math.hypot(x - hx, z - hz) - w) < 1, 'luk otwarcia o promieniu ' + w);
    fps.forEach(({ name, b }) => assert.equal(x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1, false, 'luk wchodzi w ' + name + ' w punkcie ' + Math.round(x) + ',' + Math.round(z)));
  });
  // skrzydlo (koniec luku) otwarte pod katem 90° wzdluz lewej sciany — nie w meblach
  const tip = arc.pts[arc.pts.length - 1];
  assert.ok(Math.abs(tip[0] - hx) < 1 && Math.abs(tip[1] - (hz - w)) < 1, 'skrzydlo otwarte na 90° (' + tip.map((v) => Math.round(v)) + ')');
  fps.forEach(({ name, b }) => assert.equal(segHitsBox(leaf.x1, leaf.y1, leaf.x2, leaf.y2, b), false, 'skrzydlo w rzucie przecina ' + name));
});
