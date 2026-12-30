// S704: galeria Przykładów bez karty Kuchni WOW i wszystkich REF_KITCHENS (kuchnia-ref-01..10) — przyciski zostają w ukrytym #legacy-triggers.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { SHARE_GALLERY_IDS } from '../../public/js/share-gallery.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const DEMOS = read('public/js/app-demos.js');
const HTML = read('public/index.html');

test('S704 (1): Kuchnia WOW i REF_KITCHENS nie są dopisywane do galerii (room-group), tylko do ukrytych #legacy-triggers', () => {
  assert.ok(DEMOS.includes("const legacyDemoCards = ctx.$('legacy-triggers') || null;"), 'kontener legacy-triggers');
  assert.ok(DEMOS.includes('const appendHiddenDemoCard = (btn) => { if (legacyDemoCards && legacyDemoCards.appendChild && btn) legacyDemoCards.appendChild(btn); };'), 'helper dopisuje do legacy-triggers');
  assert.ok(DEMOS.includes('appendHiddenDemoCard(kuchniaWowBtn); // S704: poza galerią Przykładów'), 'karta WOW poza galerią');
  assert.ok(DEMOS.includes('appendHiddenDemoCard(b); }); // S704: REF_KITCHENS poza galerią Przykładów'), 'karty REF_KITCHENS poza galerią');
  assert.ok(!DEMOS.includes("appendToRoomGroup(ctx.groupForExtra('kuchnia-wow'), kuchniaWowBtn)"), 'brak append WOW do grupy galerii');
  assert.ok(!DEMOS.includes("appendToRoomGroup(ctx.groupForExtra(r.slug), b)"), 'brak append REF_KITCHENS do grup galerii');
  // nie tworzymy też pustych grup w galerii dla usuniętych kart
  assert.ok(!DEMOS.includes("groupForExtra('kuchnia-wow')"), 'brak groupForExtra(kuchnia-wow) w budowie galerii');
  assert.ok(!DEMOS.includes('groupForExtra(r.slug)'), 'brak groupForExtra(ref) w budowie galerii');
  assert.match(HTML, /<div id="legacy-triggers" class="hidden" aria-hidden="true">/, '#legacy-triggers ukryty');
});

test('S704 (2): kuchnia szałwiowa, Mieszkanie, Parter i pokoje zostają w galerii', () => {
  assert.ok(DEMOS.includes("appendToRoomGroup(ctx.groupForExtra('parter'), parterBtn);"), 'Parter zostaje');
  assert.ok(DEMOS.includes("appendToRoomGroup(ctx.groupForExtra('mieszkanie'), mieszkanieBtn);"), 'Mieszkanie zostaje');
  assert.ok(DEMOS.includes("appendToRoomGroup(ctx.groupForExtra('kuchnia-szawlowa'), kuchniaSzawlowaBtn);"), 'Kuchnia szałwiowa zostaje');
  assert.ok(!DEMOS.includes("appendToRoomGroup(ctx.groupForExtra('kuchnia-wow')"), 'tylko WOW usunięte z append');
  assert.ok(DEMOS.includes("const kuchniaSzawlowaBtn = document.createElement('button');") && DEMOS.includes("kuchniaSzawlowaBtn.id = 'btn-room-kuchnia-szawlowa';"), 'karta szałwiowa nadal tworzona');
});

test('S704 (3): przyciski i handlery zostały (idki, miniatury, onclick — deep-linki i testy działają)', () => {
  assert.ok(DEMOS.includes("const kuchniaWowBtn = document.createElement('button');"), 'WOW nadal tworzony');
  assert.ok(DEMOS.includes("kuchniaWowBtn.id = 'btn-room-kuchnia-wow'; kuchniaWowBtn.dataset.pvSlug = 'kuchnia-wow';"), 'id/slug WOW');
  assert.ok(DEMOS.includes('src="icons/rooms/kuchnia-wow.png"'), 'miniatura WOW');
  assert.ok(DEMOS.includes("kuchniaWowBtn.onclick = () => { ctx.$('overlay-rooms').classList.add('hidden'); withBusySync(ctx.i18n.t('busy.kitchen.add'), () => loadKuchniaWowSample()); };"), 'onclick WOW');
  assert.ok(DEMOS.includes("ctx.refKitchens.REF_KITCHENS.forEach((r) => {"), 'pętla REF_KITCHENS zostaje');
  assert.ok(DEMOS.includes("b.id = 'btn-room-' + r.slug;") && DEMOS.includes("b.onclick = () => { ctx.$('overlay-rooms').classList.add('hidden'); withBusySync(ctx.i18n.t('busy.kitchen.add'), () => loadRefKitchenSample(r.kind)); };"), 'id/onclick kart REF_KITCHENS');
  // deep-linki bez zmian
  assert.ok(DEMOS.includes("else if (target.kind === 'kuchnia-wow') loadKuchniaWowSample(); else if (ctx.refKitchens.isRefKitchenKind(target.kind)) loadRefKitchenSample(target.kind);"), 'deep-link WOW/ref bez zmian');
});

test('S704 (4): licznik pokazów share bez zmian (3) i filtry galerii działają na pozostałych kartach', () => {
  assert.deepEqual(SHARE_GALLERY_IDS, ['kuchnia', 'biuro', 'kuchnia-z-wyspa'], 'SHARE_GALLERY_IDS bez zmian');
  assert.ok(DEMOS.includes('initShareGallery({ ctx, roomsFilterUi })'), 'galeria share nadal podpięta');
});
