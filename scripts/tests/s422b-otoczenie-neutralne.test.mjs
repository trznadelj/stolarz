// S422b: otoczenie BEZ przełącznika — zawsze włączone, renderowane wyłącznie przez okna (maska stencil),
// poza oknem tło neutralne (jednolity kolor) w trybach szybki/normalny/foto/HDRI; brak #chk-exterior i localStorage.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as ext from '../../public/js/scene-exterior.js';
import * as portal from '../../public/js/exterior-portal.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();
const SCENE = read('public/js/scene.js');
const I18N = read('public/js/i18n.js');
const EXT = read('public/js/scene-exterior.js');

test('S422b: brak przełącznika „Otoczenie za oknem” (HTML, app.js, i18n, localStorage, scene.js)', () => {
  assert.ok(!HTML.includes('chk-exterior'), 'index.html: brak checkboxa');
  assert.ok(!HTML.includes('view.exterior'), 'index.html: brak etykiety/tooltipa przełącznika');
  assert.ok(!APP.includes('chk-exterior') && !APP.includes('ExteriorEnabled'), 'app.js: brak obsługi przełącznika');
  assert.ok(!I18N.includes('view.exterior'), 'i18n: brak kluczy view.exterior / view.exteriorHint');
  assert.ok(!EXT.includes('EXTERIOR_STORAGE_KEY') && !EXT.includes('stolarz_exterior'), 'scene-exterior.js: brak localStorage');
  assert.equal(typeof ext.readExteriorPref, 'undefined');
  assert.equal(typeof ext.saveExteriorPref, 'undefined');
  assert.equal(typeof ext.normalizeExteriorPref, 'undefined');
  assert.ok(!SCENE.includes('exteriorEnabled') && !SCENE.includes('setExteriorEnabled') && !SCENE.includes('isExteriorEnabled'), 'scene.js: brak flagi/setterów przełącznika');
  i18n.setLang('pl');
  assert.equal(i18n.t('view.exterior'), 'view.exterior', 'klucz view.exterior nie istnieje (PL)');
  i18n.setLang('en');
  assert.equal(i18n.t('view.exteriorHint'), 'view.exteriorHint', 'klucz view.exteriorHint nie istnieje (EN)');
  i18n.setLang('pl');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
});

test('S422b: otoczenie zawsze włączone, ale widoczne tylko przez okna (maska stencil)', () => {
  assert.ok(SCENE.includes('exteriorGroup.visible = !!store.showRoom && !roomIconMode && !iconMode;'), 'otoczenie zawsze włączone w pokoju (poza ikonami/miniaturami)');
  assert.ok(!SCENE.includes('openingsSeeOutside(store.openings)'), 'bez warunku okien — widoczność ogranicza maska');
  assert.ok(SCENE.includes('applyExteriorStencil(exteriorGroup)'), 'stencil Equal 1 na materiałach otoczenia');
  assert.ok(SCENE.includes('syncExteriorPortal(scene, exteriorGroup)'), 'maska portali synchronizowana w pętli renderu');
  assert.ok(SCENE.includes('stencilBuffer: true'), 'render targety z buforem stencil (composer / BW / quad)');
  // okna na różnych ścianach + drzwi balkonowe/tarasowe (to okna z szybą) tworzą portale
  const room = { width: 4000, height: 2600, depth: 3000 };
  const openings = [
    { id: 'w1', type: 'window', wall: 'front', pos: 0.3, winType: 'double' },
    { id: 'w2', type: 'window', wall: 'left', pos: 0.5, winType: 'single' },
    { id: 'w3', type: 'window', wall: 'back', pos: 0.7, winType: 'fixed' },
    { id: 'b1', type: 'window', wall: 'right', pos: 0.5, winType: 'balcony' },
    { id: 't1', type: 'window', wall: 'front', pos: 0.8, winType: 'terrace' },
    { id: 'd1', type: 'door', wall: 'front', pos: 0.5 },
    { id: 'g1', type: 'garage', wall: 'left', pos: 0.2 }
  ];
  const q = portal.windowPortalQuads(openings, room);
  assert.equal(q.length, 5, '5 okien (w tym balkonowe i tarasowe) → 5 portali; drzwi/brama bez portalu');
  const bq = q.find((x) => x.id === 'b1');
  assert.ok(bq && bq.w > 0 && bq.h > 0, 'drzwi balkonowe (szyba) mają portal');
  assert.equal(bq.wall, 'right', 'portal na ścianie prawej');
  const mask = portal.buildPortalMask(openings, room, {});
  let meshes = 0;
  mask.traverse((o) => { if (o.isMesh && o.userData.isExteriorPortal) meshes++; });
  assert.equal(meshes, 5, 'maska ma 5 quadów stencil (colorWrite off, Always→Replace)');
  assert.ok(!SCENE.includes('exteriorGroup.visible = exteriorEnabled'), 'brak zależności od przełącznika');
});

test('S422b: poza oknem tło neutralne (jednolity kolor) we wszystkich trybach — bez panoramy equirect', () => {
  const bgEquirect = SCENE.split(/\r?\n/).filter((l) => /scene\.background\s*=\s*equirectTexture/.test(l));
  assert.equal(bgEquirect.length, 0, 'żaden kod nie ustawia tła equirectTexture (tylko environment do świateł)');
  assert.ok(SCENE.includes('scene.environment = hdrTexture || envTexture') && SCENE.includes('if (photoreal && !iconMode && !roomIconMode && !shareEnvTexture && !isNightNow() && !fastRender) scene.environment = hdrTexture;'), 'HDRI nadal oświetla (environment; S602: nie noca)');
  // Foto dzień
  assert.ok(/scene\.background = vrMode \? new THREE\.Color\(VR_BG\) : \(roomIconMode \? skyGradientTexture\(\) : new THREE\.Color\(0xb8bdc2\)\);/.test(SCENE), 'Foto: neutralne tło 0xb8bdc2');
  // S578: tryb HDRI (IBL) usuniety — nie ma juz applyHdriIblLook; tlo w prezentacji nadal neutralne
  assert.ok(!SCENE.includes('function applyHdriIblLook()'), 'tryb HDRI (IBL) usuniety');
  assert.ok(SCENE.includes('else scene.background.setHex(PRES_DAY.bg);'), 'prezentacja: neutralne tło');
  // Normalny: ciemne jednolite tło
  assert.ok(SCENE.includes('scene.background = night ? new THREE.Color(0x070b12) : new THREE.Color(0x17181c);'), 'Normalny: jednolite tło');
  // Szybki: jednolite tło
  const fast = SCENE.slice(SCENE.indexOf('function applyFastLook()'), SCENE.indexOf('function applyFastLook()') + 900);
  assert.ok(fast.includes('scene.background = (roomIconMode || iconMode) ? skyGradientTexture() : new THREE.Color(nightFast ? 0x070b12 : 0x17181c);'), 'Szybki: jednolite tło (S600: noc ciemne 0x070b12)');
  // updateSun: dzień/przestawienie = neutralny kolor (żaden błękit nieba wokół pokoju)
  assert.ok(!/setHSL\(0\.58/.test(SCENE), 'updateSun: brak błękitu nieba w tle');
  assert.ok(/PRES_DAY = \{[^}]*bg: 0xb8bdc2 \}/.test(SCENE), 'PRES_DAY.bg neutralne');
  assert.ok(SCENE.includes('else scene.background.setHex(PRES_DAY.bg);'), 'updateSun: neutralne tło dnia');
  // ikony/miniatury bez zmian (osobne tło prezentacji)
  assert.ok(SCENE.includes('if (roomIconMode && scene && !iconMode) { scene.background = skyGradientTexture(); scene.fog = null; }'), 'tło miniatur pokoi bez zmian');
});

test('S422b: otoczenie (niebo, drzewa, płot) nadal budowane i przycinane maską — funkcje S399/S422 bez regresji', () => {
  let added = null;
  const sc = { add(o) { added = o; } };
  const ex = ext.createExterior(sc, { room: { width: 3000, height: 2500, depth: 4000 }, skyTexture: new THREE.Texture() });
  assert.equal(added, ex.group, 'grupa otoczenia dodana do sceny');
  assert.ok(ex.group.children.some((c) => c.userData && c.userData.isExteriorSky), 'kopuła nieba');
  assert.ok(ex.group.children.some((c) => c.userData && c.userData.isExteriorGround), 'grunt');
  const n = portal.applyExteriorStencil(ex.group);
  assert.ok(n >= 3, 'stencil na materiałach otoczenia: ' + n);
  assert.equal(portal.exteriorStencilActive(ex.group), true);
  assert.equal(ext.GROUND_Y, -1, 'grunt za oknem na poziomie podłogi');
});
