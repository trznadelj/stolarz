// S519: „w hotelu w nocy telewizor jest wyłączony” — TV w Sypialni hotelowej ma tvStandby:
// nocą ekran ciemny (emissive 0, bez niebieskiej poświaty i bez PointLight przed ekranem); dzień też off.
// Pozostałe telewizory (Salon, Mieszkanie z newsem) bez zmian — „TV pracuje do 24”.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import { screenNightOn } from '../../public/js/light-kit.js';
import { ROOM_FURNISH, MIESZKANIE_FURNISH } from '../../public/js/rooms-data.js';
import * as dec from '../../public/js/decorations.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SCENE = read('public/js/scene.js');
const APP = read('public/app.js');
const LK = read('public/js/light-kit.js');

test('S519 (1): TV w Sypialni hotelowej ma tvStandby; pozostałe TV bez zmian', () => {
  const hotel = ROOM_FURNISH['Sypialnia hotelowa'] || [];
  const tv = hotel.find((f) => f && f.dec === 'telewizor');
  assert.ok(tv, 'telewizor w Sypialni hotelowej');
  assert.equal(tv.tvStandby, true, 'hotelowy TV: tryb czuwania (nocą wyłączony)');
  assert.equal(dec.decorationById('telewizor').model, 'telewizor.glb', 'to model GLB z ekranem (mat16) — objęty SCREEN_MODELS');
  // pozostałe telewizory w pokojach bez tvStandby (nadal „do 24” w nocy jak dotąd)
  const others = [];
  for (const [room, list] of Object.entries(ROOM_FURNISH)) {
    if (room === 'Sypialnia hotelowa') continue;
    for (const f of list || []) if (f && f.dec && String(f.dec).indexOf('telewizor') === 0) others.push([room, f]);
  }
  assert.ok(others.length >= 3, 'inne pokoje z TV: ' + others.map((x) => x[0]).join(', '));
  for (const [room, f] of others) assert.notEqual(f.tvStandby, true, room + ': bez tvStandby (TV świeci w nocy)');
  const mieszkanieTv = MIESZKANIE_FURNISH.find((f) => f && f.dec === 'telewizor-75');
  assert.equal(mieszkanieTv.tvNews, true, 'Mieszkanie: news bez zmian');
  assert.notEqual(mieszkanieTv.tvStandby, true);
});

test('S519 (2): screenNightOn — standby TV nigdy nie świeci nocą, zwykły TV „pracuje do 24”', () => {
  const standby = { id: 'tv-h', type: 'model', model: 'telewizor.glb', tvStandby: true };
  const normal = { id: 'tv-1', type: 'model', model: 'telewizor.glb' };
  const monitor = { id: 'm1', type: 'model', model: 'monitor.glb' };
  for (const sun of [{ enabled: false }, { enabled: true, hour: 23 }, { enabled: true, hour: 1 }, { enabled: true, hour: 12 }, undefined]) {
    assert.equal(screenNightOn(standby, sun), false, 'standby: ekran nie świeci (' + JSON.stringify(sun) + ')');
  }
  assert.equal(screenNightOn(normal, { enabled: false }), true, 'zwykły TV: wieczór (przełącznik Noc) gra');
  assert.equal(screenNightOn(normal, { enabled: true, hour: 23 }), true, 'zwykły TV 23:00 gra');
  assert.equal(screenNightOn(normal, { enabled: true, hour: 1 }), false, 'zwykły TV 01:00 zgaszony');
  assert.equal(screenNightOn(monitor, { enabled: true, hour: 1 }), true, 'monitor bez zmian');
  assert.match(LK, /if \(el && el\.tvStandby === true\) return false;/, 'light-kit: standby wyłącza ekran nocą');
});

test('S519 (3): scene.js — standby ma bazową emisję 0 (ekran ciemny) i nie dostaje światła ekranu', () => {
  // baza ekranu 0 dla tvStandby (dzień i noc ciemny); zwykłe TV bez zmian
  assert.match(SCENE, /o\.userData\.screenBaseEmissive = \(el\.tvStandby === true\) \? 0x000000 :/, 'scene: standby → bazowa emisja 0');
  assert.match(SCENE, /o\.userData\.screenBaseIntensity = \(el\.tvStandby === true\) \? 0 :/, 'scene: standby → bazowa intensywność 0');
  assert.ok(SCENE.includes('o.userData.screenElId = el.id;'), 'ekran zna element (tvStandby czytane z elementu)');
  // światło ekranu (PointLight) sterowane screenNightOn → dla standby 0; news/dzień bez zmian
  assert.match(SCENE, /screenNightOn\(typeof store\.getEl[\s\S]{0,160}?lampIntensity\(screenBase\) : 0\)/, 'PointLight ekranu respektuje screenNightOn');
  // app.js przekazuje tvStandby z dekoracji na element
  assert.ok(APP.includes('if (over.tvStandby !== undefined) el.tvStandby = over.tvStandby;'), 'app.js kopiuje tvStandby na element');
  const pdec = APP.slice(APP.indexOf('function placeDecoration('), APP.indexOf('function decorationElement('));
  assert.ok(pdec.includes('over.tvStandby !== undefined'), 'placeDecoration: kopiuje over.tvStandby na element');
});

test('S519 (4): symulacja updateScreenGlow — hotelowy TV w nocy ciemny (bez emisji, nie liczy się jako lampa)', () => {
  const a = SCENE.indexOf('function updateScreenGlow(night) {');
  const b = SCENE.indexOf('// Oświetlenie sufitowe LED: konfiguracja');
  assert.ok(a > 0 && b > a, 'wycinek updateScreenGlow w scene.js');
  const src = SCENE.slice(a, b);
  const mk = (el, sun, f, standbyBase) => {
    const scene = new THREE.Scene();
    const mat = new THREE.MeshStandardMaterial({ emissive: 0x000000, emissiveIntensity: 1 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    mesh.userData = { isScreenMesh: true, screenElId: el.id, screenBaseEmissive: standbyBase ? 0 : 0, screenBaseIntensity: standbyBase ? 0 : 1 };
    scene.add(mesh);
    const store = { state: { elements: [el] }, sun, getEl(id) { return id === el.id ? el : null; } };
    const fn = new Function('THREE', 'store', 'scene', 'lampFactor', 'screenNightOn', 'SCREEN_NIGHT_EMISSIVE', 'SCREEN_NIGHT_EMISSIVE_INTENSITY',
      src + '\nreturn { updateScreenGlow };')(THREE, store, scene, () => f, screenNightOn, 0x86b4e6, 1.5);
    return { fn, mat, mesh };
  };
  const hotelTv = { id: 'tv-h', type: 'model', model: 'telewizor.glb', tvStandby: true };
  // hotel: noc (przełącznik Noc = sun.enabled false, pełna jasność lampek) — ekran ciemny
  let h = mk(hotelTv, { enabled: false }, 1, true);
  h.fn.updateScreenGlow(true);
  assert.equal(h.mat.emissiveIntensity, 0, 'hotel, noc: emissiveIntensity 0 (brak poświaty)');
  assert.equal(h.mat.emissive.getHex(), 0x000000, 'hotel, noc: emissive czarny');
  assert.equal(h.mesh.userData.isLampMesh, false, 'hotel, noc: ekran nie jest lampą (bez światełka)');
  // hotel: noc fizyczna 23:00 (słońce włączone) — też ciemny
  h = mk(hotelTv, { enabled: true, hour: 23 }, 1, true);
  h.fn.updateScreenGlow(true);
  assert.equal(h.mat.emissiveIntensity, 0, 'hotel 23:00: ciemny');
  assert.equal(h.mesh.userData.isLampMesh, false);
  // hotel: suwak lampek 0.5 — nadal 0
  h = mk(hotelTv, { enabled: false }, 0.5, true);
  h.fn.updateScreenGlow(true);
  assert.equal(h.mat.emissiveIntensity, 0, 'hotel: suwak jasności nie zapala ekranu');
  // hotel: dzień — wyłączony (baza 0; dozwolone „lub też off”)
  h = mk(hotelTv, { enabled: true, hour: 12 }, 1, true);
  h.fn.updateScreenGlow(false);
  assert.equal(h.mat.emissiveIntensity, 0, 'hotel, dzień: ekran ciemny (baza 0)');
  // zwykły TV (Salon): bez zmian — noc gra pełną emisją
  const salonTv = { id: 'tv-1', type: 'model', model: 'telewizor.glb' };
  h = mk(salonTv, { enabled: false }, 1, false);
  h.fn.updateScreenGlow(true);
  assert.equal(h.mat.emissiveIntensity, 1.5, 'zwykły TV w nocy nadal świeci (bez zmian)');
  assert.equal(h.mat.emissive.getHex(), 0x86b4e6);
  // Mieszkanie: news zawsze na ekranie (noc)
  const newsTv = { id: 'tv-n', type: 'model', model: 'telewizor.glb', tvNews: true };
  h = mk(newsTv, { enabled: false }, 1, false);
  h.mesh.userData.tvNews = true;
  h.fn.updateScreenGlow(true);
  assert.ok(h.mat.emissiveIntensity >= 1.5, 'news w nocy nadal podświetlony (bez zmian)');
});
