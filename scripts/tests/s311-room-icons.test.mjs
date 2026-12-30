// S311: miniatury pokoi - wspólny kadr kamery (S346: WEWNĄTRZ pomieszczenia, wzór: kuchnia szałwiowa), tryb Szybki, generator i pliki PNG.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { ROOM_ICON_CAM_DEFAULT, resolveRoomIconCam } from '../../public/js/room-icon-cam-data.js';
import { readAppSrc } from './app-src.mjs';

const APP = readAppSrc();
const SCENE = fs.readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const CAM = fs.readFileSync(new URL('../../public/js/room-icon-camera.js', import.meta.url), 'utf8');
const CAMDATA = fs.readFileSync(new URL('../../public/js/room-icon-cam-data.js', import.meta.url), 'utf8');
const RENDERER = fs.readFileSync(new URL('../../scripts/render-room-icons.mjs', import.meta.url), 'utf8');
const ROOMS_DIR = new URL('../../public/icons/rooms/', import.meta.url);

function expectedSlugs() {
  const m = APP.match(/const ROOM_IMAGES = \{([^}]*)\}/);
  assert.ok(m, 'ROOM_IMAGES w app.js');
  const slugs = Array.from(m[1].matchAll(/:\s*'([^']+)'/g)).map((x) => x[1]);
  for (const s of ['mieszkanie', 'kuchnia-szawlowa']) if (!slugs.includes(s)) slugs.push(s);
  return slugs;
}

test('S311/S346: wspólny kadr miniaturek - applyRoomIconCamera (S346: wnętrze pokoju, wysokość oczu) i tryb Szybki', () => {
  assert.ok(APP.includes("import { applyRoomIconCamera } from './js/room-icon-camera.js'"), 'app.js importuje moduł kamery miniaturek (limit 6000 linii app.js)');
  assert.ok(CAMDATA.includes('export const ROOM_ICON_CAM = {'), 'mapa ustawień kamery per slug (S346: room-icon-cam-data.js)');
  assert.ok(CAM.includes("export { ROOM_ICON_CAM, ROOM_ICON_CAM_DEFAULT, resolveRoomIconCam }"), 'room-icon-camera.js re-eksportuje dane kamery');
  assert.ok(CAM.includes('export function applyRoomIconCamera(scene, room, slug)'), 'helper kadru miniaturek');
  const bootStart = APP.indexOf('function bootRoomIcon(slug)');
  assert.ok(bootStart > 0, 'bootRoomIcon istnieje');
  const boot = APP.slice(bootStart, bootStart + 9000);
  assert.ok(boot.includes('applyRoomIconCamera(scene, store.room, slug)'), 'bootRoomIcon woła helper kadru');
  const helper = CAM;
  assert.ok(helper.includes('scene.camera.position.copy(pos)'), 'helper ustawia pozycję kamery');
  assert.ok(helper.includes('scene.controls.target.copy(target)'), 'helper ustawia cel kamery');
  assert.ok(helper.includes('scene.camera.fov = res.fov'), 'S346: kamera wewnętrzna ustawia FOV');
  assert.ok(CAM.includes('resolveRoomIconCam(slug, room)'), 'S346: parametry per slug z room-icon-cam-data.js');
  assert.ok(ROOM_ICON_CAM_DEFAULT.eye >= 1400 && ROOM_ICON_CAM_DEFAULT.eye <= 1500, 'S346: domyślna wysokość oczu 1400-1500 mm');
  assert.ok(ROOM_ICON_CAM_DEFAULT.fov >= 65 && ROOM_ICON_CAM_DEFAULT.fov <= 75, 'S346: domyślny FOV 65-75 st.');
  assert.equal(resolveRoomIconCam('sypialnia', { width: 3500, height: 2500, depth: 4000 }).mode, 'int', 'sypialnia: kamera wewnątrz');
  assert.equal(resolveRoomIconCam('nastolatek', { width: 3600, height: 2500, depth: 3200 }).mode, 'int', 'nastolatek: kamera wewnątrz');
  assert.ok(CAM.includes('(w / 2 + 80)'), 'stary tryb zewnętrzny zostaje tylko jako wsteczna zgodność (orbit)');
  assert.ok(boot.includes('scene.setFastRender(true)'), 'miniatury w trybie Szybkim (jak kuchnia szałwiowa)');
  assert.ok(boot.includes("e.appliance !== 'tire-rack-ceiling'"), 'garaż: sufitowy stojak na opony ukryty przy ukrytym suficie');
  assert.ok(!/scene\.camera\.position\.set\(1750, 3200, 4600\)/.test(boot), 'brak osobnej, ręcznej kamery szałwiowej (kąt wspólny, wzór)');
  assert.ok(boot.includes('window.__roomIconPause'), 'pętla miniaturek respektuje pauzę przed zrzutem');
  assert.ok(/window\.__roomIconReady = true; window\.__roomIconPause = true;/.test(boot), 'po gotowej klatce pętla się zatrzymuje');
});

test('S311: scene.js — ikony bez gruntu/mgły, oscieznica drzwi znika z ukrywaną ścianą', () => {
  assert.ok(SCENE.includes('exteriorGroup.visible = !!store.showRoom && !roomIconMode && !iconMode;'), 'grunt zewnętrzny ukryty w trybie ikon (S422b: maska okien zamiast przełącznika)');
  assert.ok(/scene\.fog = \(roomIconMode \|\| iconMode(?: \|\| nightFast)?\) \? null : new THREE\.Fog/.test(SCENE), 'applyFastLook bez mgły dla ikon'); // S600: takze noc
  assert.ok(/if \(roomIconMode && scene && !iconMode\) \{ scene\.background = skyGradientTexture\(\); scene\.fog = null; \}/.test(SCENE), 'setRoomIconMode czyści mgłę i ustawia tło (S383: gradient nieba)');
  assert.ok(SCENE.includes('m.userData.openingId = o.id; m.userData.wallNormal = wallN; wallMeshes.push(m);'), 'oscieznica drzwi ma wallNormal (znika razem ze ścianą)');
});

test('S311: render-room-icons — pauza pętli przed screenshotem i protocolTimeout', () => {
  assert.ok(RENDERER.includes('window.__roomIconPause = true'), 'skrypt zatrzymuje rAF przed zrzutem canvasu');
  assert.ok(RENDERER.includes('protocolTimeout'), 'podniesiony protocolTimeout dla wolnego screenshotu (SwiftShader)');
  for (const s of ['kuchnia-szawlowa', 'mieszkanie']) assert.ok(RENDERER.includes("'" + s + "'"), 'renderer zna slug ' + s);
});

test('S311: wszystkie miniatury pokoi istnieją, są PNG 900x600/625 i mają rozsądny rozmiar', () => {
  const slugs = expectedSlugs();
  assert.ok(slugs.length >= 20, 'komplet slugów (' + slugs.length + ')');
  for (const slug of slugs) {
    const fp = new URL(slug + '.png', ROOMS_DIR);
    assert.ok(fs.existsSync(fp), 'brak miniatury ' + slug + '.png');
    const buf = fs.readFileSync(fp);
    assert.ok(buf.length > 20000, 'miniatura ' + slug + ' zbyt mała (' + buf.length + ' B)');
    assert.equal(buf[0], 0x89); assert.equal(buf[1], 0x50); assert.equal(buf[2], 0x4e); assert.equal(buf[3], 0x47); // sygnatura PNG
    assert.equal(buf.readUInt32BE(16), 900, slug + ' szerokość 900');
    const h = buf.readUInt32BE(20);
    assert.ok(h === 600 || h === 625, slug + ' wysokość 600/625 (jest ' + h + ')'); // S727: nowe ikony z Blendera 900x600
  }
});
