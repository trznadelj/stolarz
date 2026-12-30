// S401: fix widoku za oknem (S399) — obrazy/plakaty na ścianie nie do góry nogami (flipY), grunt za oknem na poziomie podłogi,
// roślinki na parapecie (kuchnia szałwiowa) mieszczą się na desce.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as paintings from '../../public/js/paintings.js';
import * as printArt from '../../public/js/print-art.js';
import * as ext from '../../public/js/scene-exterior.js';
import { buildKuchniaSzawlowa, KUCHNIA_SZAWLOWA_ROOM, KUCHNIA_SZAWLOWA_WINDOW } from '../../public/js/demo-kuchnia-szawlowa.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const PAINT = read('public/js/paintings.js');
const PRINT = read('public/js/print-art.js');
const WOW = read('public/js/demo-kuchnia-wow.js');
const SZAW = read('public/js/demo-kuchnia-szawlowa.js');

test('S401/S407: obrazy i plakaty na ścianie — tekstury nie do góry nogami (flipY = true, domyślne Three)', () => {
  i18n.setLang('pl');
  const p1 = paintings.paintingTexture('botanical');
  const p2 = paintings.paintingTexture('botanical');
  assert.ok(p1 && p1.isTexture && p2 && p2.isTexture);
  assert.notEqual(p1, p2, 'każde wywołanie zwraca kopię (można zmieniać repeat)');
  assert.equal(p1.flipY, true, 'S407: góra canvasu = góra ściany (flipY=true)');
  assert.equal(p2.flipY, true);
  ['abstract', 'geometric', 'landscape'].forEach((st) => { assert.equal(paintings.paintingTexture(st).flipY, true, 'styl ' + st); });
  const pr = printArt.printTexture('poster-film#0');
  assert.ok(pr && pr.isTexture);
  assert.equal(pr.flipY, true, 'plakat na ścianie: góra canvasu = góra ściany');
  assert.equal(printArt.printTexture('calendar#0').flipY, true, 'kalendarz też');
  assert.ok(/TextureLoader\(\)\.load\(dataURL\)[\s\S]{0,260}t\.flipY = true/.test(PAINT), 'customImageTexture: flipY=true na bazie');
  assert.ok(/const c = t\.clone\(\)[\s\S]{0,160}c\.flipY = true/.test(PAINT), 'customImageTexture: flipY=true na kopii');
  assert.ok((PAINT.match(/flipY = true/g) || []).length >= 4, 'wszystkie ścieżki tekstur obrazów: ' + (PAINT.match(/flipY = true/g) || []).length);
  assert.ok(/t\.flipY = true/.test(PRINT), 'printTexture: flipY=true');
  assert.ok(!/flipY = false/.test(PAINT) && !/flipY = false/.test(PRINT), 'S407: nigdzie flipY=false (to odwracało obrazy)');

  // Geometria płaszczyzny obrazu: UV v rośnie w górę (góra v=1), normalna +Z (przód do pokoju).
  const geo = new THREE.PlaneGeometry(600, 780);
  const pos = geo.attributes.position, uv = geo.attributes.uv, nor = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    assert.equal(uv.getY(i), y > 0 ? 1 : 0, 'v=1 u góry płaszczyzny, v=0 u dołu');
    assert.equal(nor.getZ(i), 1, 'normalna +Z');
  }
  const top = [...Array(pos.count).keys()].find((i) => pos.getY(i) > 0);
  assert.ok(top != null && uv.getY(top) === 1, 'górny wierzchołek ma v=1');
  assert.ok(PAINT.includes('drawBotanical') && /h \* 0\.92/.test(PAINT), 'rysunek botaniczny: doniczka u dołu (h*0.92)');
});

test('S401: grunt za oknem na poziomie podłogi (y=-1) — drzewa, krzewy, płot i budynki wyrównane', () => {
  assert.equal(ext.GROUND_Y, -1, 'grunt ~ podłoga pokoju (podłoga y=-0.5), nie -4');
  const room = { width: 3000, height: 2500, depth: 4000 };
  const L = ext.exteriorLayout(room);
  let added = null;
  const ex = ext.createExterior({ add(o) { added = o; } }, { room, skyTexture: new THREE.Texture() });
  assert.equal(added, ex.group);
  const ground = ex.group.children.find((c) => c.userData && c.userData.isExteriorGround);
  assert.equal(ground.position.y, ext.GROUND_Y, 'płaszczyzna gruntu na poziomie podłogi');
  assert.ok(ground.position.y > -2, 'bez dziury/przepaści za oknem');
  const env = ext.buildExteriorEnv(room);
  env.updateMatrixWorld(true);
  let minBottom = Infinity, trunkY = null, bldgBottom = null;
  for (const m of env.children) {
    if (!m.isMesh) continue;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const box = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
    if (box.min.y < minBottom) minBottom = box.min.y;
    if (m.geometry.type === 'CylinderGeometry' && trunkY == null) trunkY = m.position.y;
    if (m.geometry.type === 'BoxGeometry' && m.geometry.parameters.width > 5000) bldgBottom = box.min.y;
  }
  assert.equal(trunkY, ext.GROUND_Y, 'drzewa posadzone na gruncie');
  assert.ok(Math.abs(bldgBottom - ext.GROUND_Y) < 0.01, 'budynki stoją na gruncie (dół = y gruntu): ' + bldgBottom);
  assert.ok(minBottom >= ext.GROUND_Y - 70, 'nic nie wisi w powietrzu / nie nurkuje głęboko: ' + minBottom);
  // najniższa poprzeczka płotu nad gruntem, najwyższa nadal w powietrzu (płot)
  const rails = env.children.filter((m) => m.isMesh && m.geometry.type === 'BoxGeometry' && m.geometry.parameters.width < 10000 && m.geometry.parameters.width > 1000);
  assert.ok(rails.length >= 4, 'poprzeczki płotu');
  assert.ok(rails.some((r) => Math.abs(r.position.y - (ext.GROUND_Y + L.fence.rails[0])) < 0.01), 'poprzeczki płotu liczone od gruntu');
  assert.ok(ex.group.children.some((c) => c.userData && c.userData.isExteriorSky), 'kopuła nieba bez zmian (nie odwracamy)');
});

test('S401: parapet — roślinki w kuchni szałwiowej mieszczą się na desce (nie wystają)', () => {
  resetStore(store);
  i18n.setLang('pl');
  store.setRoom({ width: KUCHNIA_SZAWLOWA_ROOM.width, height: KUCHNIA_SZAWLOWA_ROOM.height, depth: KUCHNIA_SZAWLOWA_ROOM.depth });
  buildKuchniaSzawlowa();
  const els = store.state.elements || [];
  const pots = els.filter((e) => ['donica.glb', 'monstera-mala.glb'].indexOf(e.model) >= 0 || (e.appliance === 'wow-olive-branch' && e.transform && e.transform.y === KUCHNIA_SZAWLOWA_WINDOW.sill - 2)); // S421: gałąź oliwna zamiast kwiatka
  assert.equal(pots.length, 3);
  const L = -1200; // lico ściany lewej w kuchni szałwiowej (WALL_LEFT_X)
  const sillTop = KUCHNIA_SZAWLOWA_WINDOW.sill - 2;
  pots.forEach((el) => {
    const t = el.transform;
    assert.equal(t.y, sillTop, el.name + ': stoi na desce parapetu');
    // po obrocie ry=90: X zajmuje głębokość (d), Z szerokość (w)
    const hx = el.depth / 2, hz = el.width / 2;
    const minX = t.x - hx, maxX = t.x + hx;
    const minZ = t.z - hz, maxZ = t.z + hz;
    assert.ok(minX >= L - 0.5, el.name + ': nie wchodzi w ścianę (' + minX + ' >= ' + L + ')');
    assert.ok(maxX <= L + 200 + 0.5, el.name + ': cała na desce parapetu — nie wystaje poza krawędź (' + maxX + ' <= ' + (L + 200) + ')');
    assert.ok(minZ >= -160 - 1 && maxZ <= 610 + 1, el.name + ': w odcinku deski przy oknie (' + minZ + '..' + maxZ + ')');
  });
  // Kuchnia WOW: brak doniczek na parapecie (usunięte w S385) — nic nie może „spadać z parapetu”
  assert.ok(!/addDecor\('donica'/.test(WOW) && !/addDecor\('kwiatek'/.test(WOW), 'Kuchnia WOW: bez doniczek na parapecie');
  assert.ok(SZAW.includes("addDecor('galaz-oliwna', L + 101"), 'gałąź oliwna na desce parapetu (S432 zamiast GLB)');
});
