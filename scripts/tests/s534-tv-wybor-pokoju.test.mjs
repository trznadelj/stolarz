// S534: wybor pokoju na TV (np. Biuro) ladowal inna scene (mieszkanie) — zla mapa slugow/etykiet,
// ignorowany ?demo= w TV, stary draft przywracany zamiast wybranej sceny, blokada busy dla innego pokoju.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as tv from '../../public/js/tv-mode.js';
import { ROOM_PRESETS } from '../../public/js/rooms-data.js';
import { resolveDemoTarget, parseDemoParams } from '../../public/js/demo-link.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const TVJS = read('public/js/tv-mode.js');
const APP = read('public/app.js');
const DEMOS = read('public/js/app-demos.js');

test('S534: kazdy przyklad TV ma poprawny slug → wlasciwe demo (Biuro → preset Biuro, nie mieszkanie)', () => {
  const biuro = tv.TV_EXAMPLES.find((e) => e.name === 'Biuro');
  assert.ok(biuro, 'Biuro w TV_EXAMPLES');
  assert.equal(biuro.slug, 'biuro');
  const req = parseDemoParams('?demo=' + encodeURIComponent(biuro.slug), ROOM_PRESETS);
  assert.deepEqual(req.target, { kind: 'preset', name: 'Biuro' }, 'slug biuro → preset Biuro');
  for (const ex of tv.TV_EXAMPLES) {
    const r = parseDemoParams('?demo=' + encodeURIComponent(ex.slug), ROOM_PRESETS);
    assert.ok(r && r.target, 'slug ' + ex.slug + ' rozwiazuje sie');
    if (r.target.kind === 'preset') assert.equal(r.target.name, ex.name, 'slug ' + ex.slug + ' → ' + ex.name + ' (nie ' + r.target.name + ')');
  }
  assert.notEqual(resolveDemoTarget('biuro', ROOM_PRESETS).kind, 'mieszkanie', 'biuro nie moze byc mieszkaniem');
});

test('S534: ekran lekki — pozycje listy maja wlasny data-slug (nie przesuniete indeksy)', () => {
  assert.ok(TVJS.includes("data-tv-lite=\"room\" data-slug=\"' + escapeHtml(ex.slug || '') + '\""), 'przycisk pokoju z data-slug');
  assert.ok(TVJS.includes('data-tv-lite="room"'), 'akcja room');
  assert.ok(TVJS.includes("selectedSlug = String(b.getAttribute('data-slug') || '').trim();"), 'klik czyta data-slug');
  assert.ok(TVJS.includes('enable3d(selectedSlug);'), 'wybor pokoju wlacza 3D z tym slugiem');
  assert.ok(TVJS.includes('export function tvEnable3dUrl(href, slug)'), 'URL 3D przyjmuje slug');
  assert.ok(TVJS.includes("if (sl) u.searchParams.set('demo', sl);"), 'slug trafia do ?demo=');
  assert.ok(APP.includes('onEnable3D: (slug) => { try { location.replace(tvMode.tvEnable3dUrl(location.href, slug)); }'), 'app.js przekazuje slug z listy lekkiej');
  const u = tv.tvEnable3dUrl('http://127.0.0.1:8090/?tv=1', 'biuro');
  assert.ok(u.includes('tv3d=1') && u.includes('demo=biuro'), 'URL: ' + u);
  const u2 = tv.tvEnable3dUrl('http://127.0.0.1:8090/?tv=1', '');
  assert.ok(u2.includes('tv3d=1') && !u2.includes('demo='), 'bez wyboru pokoju: tylko tv3d=1');
});

test('S534: TV 3D z ?tv3d=1&demo=biuro otwiera Biuro; bez przywracania starego draftu', () => {
  assert.ok(APP.includes('if (TV_MODE) return false; // S534: TV nie przywraca starego szkicu'), 'autoRestoreDraft pomija TV');
  assert.ok(DEMOS.includes('ctx.tvMode.tv3dEnabled(location.search)'), 'TV 3D sprawdza jawne tv3d');
  assert.ok(DEMOS.includes('findIndex((ex) => ex.slug === tvDemo.slug)'), 'szuka pokoju po slugu (nie po indeksie)');
  assert.ok(DEMOS.includes('window.__tvMode.showGallery(tvIdx);'), 'pokazuje galerie na wybranym pokoju');
  assert.ok(DEMOS.includes('window.__tvMode.openPreview(tvIdx);'), 'otwiera podglad wybranego pokoju');
  // blokada busy tylko dla tego samego pokoju
  assert.ok(DEMOS.includes('tvLoadExample._busySlug === s0'), 'busy per slug');
  assert.ok(DEMOS.includes('tvLoadExample._busySlug = s0;'), 'zapis busy slug');
  assert.ok(!/if \(tvLoadExample\._busyUntil && now < tvLoadExample\._busyUntil\)/.test(DEMOS), 'brak globalnej blokady 900 ms dla innego pokoju');
  assert.ok(DEMOS.includes("const tvInitial = 'home';"), 'S529: TV startuje ekranem wyboru');
});
