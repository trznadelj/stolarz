// S346: ikony przykladow - kamera WEWNATRZ pomieszczenia (wysokosc oczu, per pokoj) + rendery offline w UI.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { ROOM_ICON_CAM, ROOM_ICON_CAM_DEFAULT, resolveRoomIconCam } from '../../public/js/room-icon-cam-data.js';
import { EXAMPLE_RENDER_SHARE, EXAMPLE_RENDER_PHOTOS, exampleRender, exampleRenderPhoto } from '../../public/js/example-renders.js';
import { TV_EXAMPLES } from '../../public/js/tv-mode.js';
import { ROOM_PRESETS, MIESZKANIE } from '../../public/js/rooms-data.js';
import { parseShareManifest } from '../../public/js/share-manifest.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const exists = (p) => fs.existsSync(new URL('../../' + p, import.meta.url));
const APP = readAppSrc();
const TVJS = read('public/js/tv-mode.js');
const CAM = read('public/js/room-icon-camera.js');
const CSS = read('public/style.css');

function roomImages() {
  const m = APP.match(/const ROOM_IMAGES = {([^}]*)}/);
  assert.ok(m, 'ROOM_IMAGES w app.js');
  const map = {};
  for (const x of m[1].matchAll(/'([^']+)'\s*:\s*'([^']+)'/g)) map[x[1]] = x[2];
  return map;
}

// slug -> wymiary pokoju (z ROOM_PRESETS przez ROOM_IMAGES + mieszkanie/kuchnia-u/szawlowa)
function roomDims() {
  const imgs = roomImages();
  const bySlug = {};
  for (const p of ROOM_PRESETS) {
    const slug = imgs[p.name];
    if (slug) bySlug[slug] = { width: p.w, height: p.h, depth: p.d };
  }
  bySlug['mieszkanie'] = { width: MIESZKANIE.w, height: MIESZKANIE.h, depth: MIESZKANIE.d };
  bySlug['nowe'] = { width: 3000, height: 2500, depth: 4000 }; // domyslny pokoj (store.emptyState)
  const ks = read('public/js/demo-kuchnia-szawlowa.js').match(/KUCHNIA_SZAWLOWA_ROOM = \{ width: (\d+), depth: (\d+), height: (\d+) \}/);
  assert.ok(ks, 'KUCHNIA_SZAWLOWA_ROOM');
  bySlug['kuchnia-szawlowa'] = { width: Number(ks[1]), height: Number(ks[3]), depth: Number(ks[2]) };
  return bySlug;
}

test('S346: kamera ikon pokoi jest WEWNATRZ - wysokosc oczu, szeroki kat, cel w glab pokoju', () => {
  assert.ok(CAM.includes("from './room-icon-cam-data.js'"), 'room-icon-camera.js korzysta z czystych danych kamery');
  assert.ok(CAM.includes('scene.camera.fov = res.fov'), 'applyRoomIconCamera ustawia FOV kamery wewnetrznej');
  assert.ok(APP.includes('applyRoomIconCamera(scene, store.room, slug)'), 'bootRoomIcon uzywa kamery per slug');
  assert.ok(ROOM_ICON_CAM_DEFAULT.eye >= 1400 && ROOM_ICON_CAM_DEFAULT.eye <= 1500, 'domyslna wysokosc oczu 1400-1500 mm');
  assert.ok(ROOM_ICON_CAM_DEFAULT.fov >= 65 && ROOM_ICON_CAM_DEFAULT.fov <= 75, 'domyslny FOV 65-75 st.');
  const dims = roomDims();
  const slugs = Object.keys(dims);
  assert.ok(slugs.length >= 21, 'komplet pokoi (' + slugs.length + '; S549: bez kuchnia-u)');
  for (const slug of slugs) {
    assert.ok(ROOM_ICON_CAM[slug], 'brak wpisu kamery per pokoj: ' + slug);
    const room = dims[slug];
    const res = resolveRoomIconCam(slug, room);
    assert.equal(res.mode, 'int', slug + ': tryb wewnatrz (nie przekroj z zewnatrz)');
    assert.ok(res.fov >= 65 && res.fov <= 77, slug + ': FOV ' + res.fov + ' poza 65-77');
    const hw = room.width / 2, hd = room.depth / 2;
    assert.ok(Math.abs(res.pos.x) < hw - 100, slug + ': kamera w granicach pokoju (x=' + res.pos.x + ')');
    assert.ok(res.pos.z < hd - 80 && res.pos.z > -hd, slug + ': kamera w granicach pokoju (z=' + res.pos.z + ')');
    assert.ok(res.pos.y > 1200 && res.pos.y < room.height - 200, slug + ': kamera na wysokosci czlowieka');
    assert.ok(Math.abs(res.aim.x) < hw && Math.abs(res.aim.z) < hd, slug + ': cel w granicach pokoju');
    assert.ok(Math.hypot(res.aim.x - res.pos.x, res.aim.z - res.pos.z) > room.depth * 0.25, slug + ': kamera patrzy w glab wnetrza (cel oddalony)');
    if (slug !== 'kuchnia-szawlowa') {
      assert.ok(res.pos.y >= 1400 && res.pos.y <= 1505, slug + ': wysokosc oczu 1400-1505 mm (jest ' + res.pos.y + ')');
    }
  }
});

test('S346: kuchnia szawlowa - wzorzec bez zmian (kamera i konfiguracja)', () => {
  assert.deepEqual(ROOM_ICON_CAM['kuchnia-szawlowa'], { int: 1, fov: 75, py: 0.76, pz: 0.43, ty: 0.45, tz: -0.25 });
  const res = resolveRoomIconCam('kuchnia-szawlowa', { width: 2440, height: 2500, depth: 3800 });
  assert.equal(res.mode, 'int');
  assert.equal(res.pos.y, 1900);
  assert.ok(exists('public/icons/rooms/kuchnia-szawlowa.png'), 'ikona kuchni szawlowej istnieje');
});

test('S346: wszystkie ikony pokoi istnieja i sa PNG 900x625', () => {
  const dims = roomDims();
  for (const slug of Object.keys(dims)) {
    const p = 'public/icons/rooms/' + slug + '.png';
    assert.ok(exists(p), 'brak ikony ' + slug);
    const buf = fs.readFileSync(new URL('../../' + p, import.meta.url));
    assert.equal(buf.readUInt32BE(16), 900, slug + ': szerokosc 900');
    const hh = buf.readUInt32BE(20); assert.ok(hh === 600 || hh === 625, slug + ': wysokosc 600/625 (jest ' + hh + ')'); // S727: nowe ikony z Blendera 900x600
    assert.ok(buf.length > 20000, slug + ': rozmiar pliku');
  }
});

test('S346: rendery offline - mapa slug->share, manifesty i pliki photo-1..3', () => {
  assert.ok(Object.keys(EXAMPLE_RENDER_SHARE).length >= 3, 'co najmniej 3 przyklady z renderami');
  for (const [slug, id] of Object.entries(EXAMPLE_RENDER_SHARE)) {
    assert.equal(exampleRenderPhoto(slug), 'share/' + id + '/photo-1.jpg', slug + ': photo-1 jako miniatura');
    const r = exampleRender(slug);
    assert.ok(r && r.photos.length === EXAMPLE_RENDER_PHOTOS.length, slug + ': komplet fotek');
    const m = parseShareManifest(read('public/share/' + id + '/manifest.json'));
    assert.ok(m, id + ': manifest');
    assert.equal(m.demo, slug, id + ': manifest.demo = slug przykladu');
    for (const f of r.photos) {
      assert.ok(exists('public/' + f), 'brak pliku renderu ' + f);
      assert.ok(fs.statSync(new URL('../../public/' + f, import.meta.url)).size > 50000, f + ': rozmiar');
    }
    assert.ok(m.photos.includes('photo-1.jpg'), id + ': manifest zawiera photo-1');
  }
  assert.equal(exampleRender('salon'), null, 'brak renderu -> null (fallback ikona)');
  assert.equal(exampleRenderPhoto('lazienka'), null);
});

test('S346: galeria TV - duzy podglad z renderu offline, ikona 3D jako fallback', () => {
  let withRender = 0;
  for (const ex of TV_EXAMPLES) {
    assert.ok(ex.image.startsWith('icons/rooms/'), ex.slug + ': ikona 3D zostaje fallbackiem');
    assert.ok(exists('public/' + ex.image), ex.slug + ': ikona istnieje');
    const want = exampleRenderPhoto(ex.slug);
    if (want) {
      assert.equal(ex.render, want, ex.slug + ': render offline w galerii');
      assert.ok(exists('public/' + ex.render), ex.slug + ': plik renderu istnieje');
      withRender++;
    } else {
      assert.ok(!ex.render, ex.slug + ': brak renderu -> fallback ikona');
    }
  }
  assert.ok(withRender >= 3, 'TV_EXAMPLES z renderami');
  assert.ok(TVJS.includes("import { exampleRenderPhoto } from './example-renders.js'"), 'tv-mode importuje helper renderow');
  assert.ok(TVJS.includes('id="tv-gallery-badge"'), 'plakietka Render 3D w galerii TV');
  assert.ok(TVJS.includes('galleryImg.src = ex.render || ex.image'), 'galeria: render z fallbackiem na ikone');
  assert.ok(/galleryBadge\.classList\.toggle\('hidden', !ex\.render\)/.test(TVJS), 'plakietka tylko gdy render');
});

test('S346: kafle przykladow (Wszystkie przyklady + menu) - render offline z fallbackiem na ikone', () => {
  assert.ok(APP.includes("import { exampleRenderPhoto } from './js/example-renders.js'"), 'app.js importuje helper renderow');
  const roomThumb = APP.slice(APP.indexOf('const roomThumb = (name) =>'), APP.indexOf('const roomThumb = (name) =>') + 700);
  assert.ok(roomThumb.includes('exampleRenderPhoto(slug)'), 'kafel: render offline dla przykladu');
  assert.ok(roomThumb.includes("render || icon"), 'kafel: fallback na ikone 3D');
  assert.ok(roomThumb.includes("data-fallback=") && roomThumb.includes('onerror='), 'kafel: fallback przy bledzie ladowania');
  assert.ok(roomThumb.includes('room-render-badge') && roomThumb.includes('room.renderBadge') && roomThumb.includes('Prezentacja'), 'kafel: plakietka Prezentacja (S564)');
  assert.ok(!roomThumb.includes('loading="lazy"'), 'S564: miniatury przykladow bez lazy (od razu gotowe, bez czarnego placeholdera)');
  const menuThumb = APP.slice(APP.indexOf('const menuThumb = (name) =>'), APP.indexOf('const menuThumb = (name) =>') + 700);
  assert.ok(menuThumb.includes('exampleRenderPhoto(slug)'), 'menu Przyklady: render offline');
  assert.ok(menuThumb.includes("render || icon") && menuThumb.includes('onerror='), 'menu Przyklady: fallback ikona');
  assert.ok(CSS.includes('.room-render-badge {'), 'CSS plakietki kafla');
  assert.ok(CSS.includes('.tv-render-badge {'), 'CSS plakietki TV');
  // ikony przykladow bez renderow nadal wskazywane przez ROOM_IMAGES
  for (const slug of ['kuchnia', 'biuro', 'kuchnia-z-wyspa']) {
    assert.ok(roomDims()[slug], 'przyklad istnieje: ' + slug);
  }
});
