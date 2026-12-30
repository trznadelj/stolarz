// S680: atlas ścian 2×2 — poprawne mapowanie ściana↔kafel (wallNormal w scene.js to normalna zewnętrzna) i brak lustra.
// Układ zapisanego atlasu (zweryfikowany na public/share/kuchnia/lightmap-walls{,-night}.jpg):
//   górny rząd: back | right, dolny rząd: front | left  (Blender: atlas[th:] = back/right na górze, [0:th] = front/left na dole).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as lm from '../../public/js/lightmap.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SCENE = read('public/js/scene.js');
const room = { width: 4000, height: 2500, depth: 3500 };
const meta = { tileWidth: 640, tileHeight: 400, span: 4000 }; // span = h*tw/th = 2500*1.6 = 4000

test('S680: wallFromNormal — normalne zewnętrzne z wallDefs scene.js (front n.z=+1, back n.z=-1, right n.x=+1, left n.x=-1)', () => {
  // wartości z scene.js wallDefs (S680): front z=+d/2, nz=1; back z=-d/2, nz=-1; left x=-w/2, nx=-1; right x=+w/2, nx=1
  assert.ok(SCENE.includes("{ key: 'front', len: w, ox: 0, oz: d / 2, nx: 0, nz: 1, alongX: true"), 'scene wallDefs: front nz=+1');
  assert.ok(SCENE.includes("{ key: 'back', len: w, ox: 0, oz: -d / 2, nx: 0, nz: -1, alongX: true"), 'scene wallDefs: back nz=-1');
  assert.ok(SCENE.includes("{ key: 'left', len: d, ox: -w / 2, oz: 0, nx: -1, nz: 0, alongX: false"), 'scene wallDefs: left nx=-1');
  assert.ok(SCENE.includes("{ key: 'right', len: d, ox: w / 2, oz: 0, nx: 1, nz: 0, alongX: false"), 'scene wallDefs: right nx=+1');
  assert.equal(lm.wallFromNormal(0, 1), 'front', 'front: n.z=+1');
  assert.equal(lm.wallFromNormal(0, -1), 'back', 'back: n.z=-1');
  assert.equal(lm.wallFromNormal(1, 0), 'right', 'right: n.x=+1');
  assert.equal(lm.wallFromNormal(-1, 0), 'left', 'left: n.x=-1');
});

test('S680: kafel↔ściana — back=lewy górny, right=prawy górny, front=lewy dolny, left=prawy dolny (układ zapisanego atlasu)', () => {
  assert.deepEqual(lm.LIGHTMAP_WALLS, ['back', 'right', 'front', 'left']);
  assert.equal(lm.wallAtlasTile('back'), 0); assert.equal(lm.wallAtlasTile('right'), 1);
  assert.equal(lm.wallAtlasTile('front'), 2); assert.equal(lm.wallAtlasTile('left'), 3);
  // środki ścian (x/z = 0, y = h/2) trafiają w środek właściwego kafla
  const mid = { back: [0.25, 0.75], right: [0.75, 0.75], front: [0.25, 0.25], left: [0.75, 0.25] };
  for (const wall of ['back', 'right', 'front', 'left']) {
    const uv = lm.wallAtlasUv(wall, 0, 1250, 0, room, meta);
    assert.deepEqual(uv, mid[wall], wall + ': środek kafla (' + wall + '→' + (mid[wall][1] > 0.5 ? 'górny' : 'dolny') + ' ' + (mid[wall][0] < 0.5 ? 'lewy' : 'prawy') + ')');
  }
  // krawędzie pionowe: dół ściany (y=0) i góra (y=h) w obrębie kafla
  for (const wall of ['back', 'right', 'front', 'left']) {
    const lo = lm.wallAtlasUv(wall, 0, 0, 0, room, meta);
    const hi = lm.wallAtlasUv(wall, 0, 2500, 0, room, meta);
    const topHalf = (wall === 'back' || wall === 'right');
    const vMin = topHalf ? 0.5 : 0, vMax = topHalf ? 1 : 0.5;
    assert.ok(lo[1] >= vMin && lo[1] <= vMax, wall + ': dół w kaflu');
    assert.ok(hi[1] >= vMin && hi[1] <= vMax, wall + ': góra w kaflu');
    assert.ok(hi[1] > lo[1], wall + ': góra nad dołem');
  }
  // szew kafli: back prawa krawędź (x=+span/2) i right lewa krawędź (z=-span/2) NIE wychodzą poza kafel
  const be = lm.wallAtlasUv('back', 2000, 0, -1750, room, meta);
  const re = lm.wallAtlasUv('right', -2000, 0, -2000, room, meta);
  assert.deepEqual(be, [0.5, 0.5], 'back: prawy-dolny narożnik kafla (u=0.5, v=0.5)');
  assert.deepEqual(re, [0.5, 0.5], 'right: lewy-dolny narożnik kafla (u=0.5, v=0.5)');
  const fe = lm.wallAtlasUv('front', -2000, 0, 1750, room, meta);
  assert.deepEqual(fe, [0.5, 0], 'front: prawy-dolny narożnik kafla (u=0.5, v=0)');
  const le = lm.wallAtlasUv('left', -2000, 0, -2000, room, meta);
  assert.deepEqual(le, [1, 0], 'left: prawy-dolny narożnik kafla (u=1, v=0)');
});

test('S680: brak lustra — kierunki poziome zgodne z kamerami bake (back: prawo +X, front: prawo -X, right: prawo +Z, left: prawo -Z)', () => {
  // kamera back patrzy z frontu na -Z → obraz prawo = +X; front patrzy na +Z → obraz prawo = -X
  const bL = lm.wallAtlasUv('back', -1000, 1250, -1750, room, meta)[0];
  const bR = lm.wallAtlasUv('back', 1000, 1250, -1750, room, meta)[0];
  assert.ok(bL < bR && Math.abs((bL + (1 / 2 - bL)) - 0.25) < 0.3, 'back: x rośnie w prawo (u rośnie)');
  const fL = lm.wallAtlasUv('front', 1000, 1250, 1750, room, meta)[0];
  const fR = lm.wallAtlasUv('front', -1000, 1250, 1750, room, meta)[0];
  assert.ok(fL < fR, 'front: obraz prawo = -X (x dodatni → mniejsze u)');
  const rL = lm.wallAtlasUv('right', 2000, 1250, -1000, room, meta)[0];
  const rR = lm.wallAtlasUv('right', 2000, 1250, 1000, room, meta)[0];
  assert.ok(rL < rR, 'right: obraz prawo = +Z');
  const lL = lm.wallAtlasUv('left', -2000, 1250, 1000, room, meta)[0];
  const lR = lm.wallAtlasUv('left', -2000, 1250, -1000, room, meta)[0];
  assert.ok(lL < lR, 'left: obraz prawo = -Z');
  // brak wyjścia poza kafel przy skrajnych współrzędnych (clamp 0..1) — także poza ścianą
  for (const wall of ['back', 'right', 'front', 'left']) {
    for (const p of [[0, 0, 0], [0, 2500, 0], [-9999, 0, -9999], [9999, 9999, 9999]]) {
      const uv = lm.wallAtlasUv(wall, p[0], p[1], p[2], room, meta);
      assert.ok(uv[0] >= 0 && uv[0] <= 1 && uv[1] >= 0 && uv[1] <= 1, wall + ': UV w atlasie 0..1 ' + uv);
    }
  }
});

test('S680: atlas kuchni (dzień i noc) — pliki istnieją, ten sam układ 2×2 i mapowanie', () => {
  for (const f of ['lightmap-walls.jpg', 'lightmap-walls-night.jpg']) {
    const p = new URL('../../public/share/kuchnia/' + f, import.meta.url);
    assert.ok(fs.existsSync(p), 'public/share/kuchnia/' + f);
    const b = fs.readFileSync(p);
    assert.equal(b[0], 0xFF); assert.equal(b[1], 0xD8, f + ': JPEG');
    // 1280×800 (2×2 kafli 640×400)
    let i = 2, dims = null;
    while (i + 9 < b.length) { if (b[i] !== 0xFF) { i++; continue; } const m = b[i + 1]; if (m >= 0xC0 && m <= 0xC3) { dims = { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) }; break; } i += 2 + b.readUInt16BE(i + 2); }
    assert.deepEqual(dims, { w: 1280, h: 800 }, f + ': atlas 1280×800 (2×2)');
  }
  // noc i dzień: to samo mapowanie (jedna funkcja) — back zawsze górny lewy itd.
  assert.deepEqual(lm.wallAtlasUv('back', 0, 1250, 0, room, meta), [0.25, 0.75]);
  assert.deepEqual(lm.wallAtlasUv('front', 0, 1250, 0, room, meta), [0.25, 0.25]);
});

test('S680: NOC — ten sam układ atlasu i to samo mapowanie co dzień; meta ścian z manifest.lightmapNight.walls', async () => {
  const { parseShareManifest } = await import('../../public/js/share-manifest.js');
  const m = parseShareManifest(read('public/share/kuchnia/manifest.json'));
  assert.ok(m.lightmap.walls && m.lightmapNight.walls, 'manifest kuchni: ściany dzień i noc');
  assert.equal(m.lightmap.walls.file, 'lightmap-walls.jpg');
  assert.equal(m.lightmapNight.walls.file, 'lightmap-walls-night.jpg');
  // jednakowe meta kafli (dzielenie 2×2, span) — mapa UV identyczna dla dnia i nocy
  for (const k of ['tileWidth', 'tileHeight', 'span']) {
    assert.equal(m.lightmapNight.walls[k], m.lightmap.walls[k], 'walls.' + k + ' noc = dzień');
  }
  const metaDay = m.lightmap.walls, metaNight = m.lightmapNight.walls;
  for (const wall of ['back', 'right', 'front', 'left']) {
    for (const [x, y, z] of [[0, 1250, 0], [-1500, 300, -1750], [1500, 2200, 1750], [1750, 0, -1000]]) {
      assert.deepEqual(lm.wallAtlasUv(wall, x, y, z, room, metaNight), lm.wallAtlasUv(wall, x, y, z, room, metaDay), wall + ': UV noc = dzień dla (' + x + ',' + y + ',' + z + ')');
    }
  }
  // oba pliki atlasu: ten sam rozmiar 1280×800 (2×2 kafli 640×400)
  function dims(rel) {
    const b = fs.readFileSync(new URL(rel, ROOT));
    assert.equal(b[0], 0xFF); assert.equal(b[1], 0xD8, rel + ': JPEG');
    let i = 2;
    while (i + 9 < b.length) { if (b[i] !== 0xFF) { i++; continue; } const t = b[i + 1]; if (t >= 0xC0 && t <= 0xC3) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) }; i += 2 + b.readUInt16BE(i + 2); }
    return null;
  }
  assert.deepEqual(dims('public/share/kuchnia/lightmap-walls.jpg'), { w: 1280, h: 800 });
  assert.deepEqual(dims('public/share/kuchnia/lightmap-walls-night.jpg'), { w: 1280, h: 800 }, 'nocny atlas ten sam układ 2×2');
  // index.json — kuchnia night.walls (dla ?demo=kuchnia)
  const idx = JSON.parse(read('public/lightmaps/index.json'));
  assert.equal(idx.rooms.kuchnia.night.walls.file, 'share/kuchnia/lightmap-walls-night.jpg');
  assert.equal(idx.rooms.kuchnia.night.walls.tileWidth, 640);
  // scene.js: aktywny atlas ścian wg pory (noc → nocny), meta walls (zagnieżdżone) przekazane do wallAtlasUv
  assert.ok(SCENE.includes('function activeWallLm() { const n = isNightNow(); if (n && shareWallLightmapNightTexture) return { tex: shareWallLightmapNightTexture, meta: shareWallLightmapNightMeta || shareWallLightmapMeta || {} };'), 'activeWallLm: noc → nocny atlas ścian');
  assert.ok(SCENE.includes('const uv = wallAtlasUv(wall, v.x, v.y, v.z, room, (a.meta && a.meta.walls) ? a.meta.walls : a.meta); arr[i * 2] = uv[0]; arr[i * 2 + 1] = uv[1];'), 'meta ścian (walls) dla dnia i nocy');
  assert.ok(SCENE.includes('export function refreshShareLightmapForTime()') && SCENE.includes('applyShareLightmapToFloor(); applyShareWallLightmap(); return true;'), 'przełączenie dzień/noc odświeża też ściany');
  const SV = read('public/js/share-view.js');
  assert.ok(SV.includes('scene.setShareWallLightmapNight(tex, manifest.lightmapNight)'), '?share: nocny atlas ścian podłączony');
  const LD = read('public/js/lightmaps-loader.js');
  assert.ok(LD.includes('if (nightMeta && nightMeta.walls && nightMeta.walls.file) { const wn = await loadTexture(lightmapAssetUrl(nightMeta.walls.file)); if (wn) scene.setShareWallLightmapNight(wn, nightMeta); }'), '?demo: nocny atlas ścian z indexu');
});
