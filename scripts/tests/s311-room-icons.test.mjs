// S311: miniatury pokoi — wspólny kadr kamery 3/4 (wzór: kuchnia szałwiowa), tryb Szybki, generator i pliki PNG.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';

const APP = fs.readFileSync(new URL('../../public/app.js', import.meta.url), 'utf8');
const SCENE = fs.readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const CAM = fs.readFileSync(new URL('../../public/js/room-icon-camera.js', import.meta.url), 'utf8');
const RENDERER = fs.readFileSync(new URL('../../scripts/render-room-icons.mjs', import.meta.url), 'utf8');
const ROOMS_DIR = new URL('../../public/icons/rooms/', import.meta.url);

function expectedSlugs() {
  const m = APP.match(/const ROOM_IMAGES = \{([^}]*)\}/);
  assert.ok(m, 'ROOM_IMAGES w app.js');
  const slugs = Array.from(m[1].matchAll(/:\s*'([^']+)'/g)).map((x) => x[1]);
  for (const s of ['mieszkanie', 'kuchnia-u', 'kuchnia-szawlowa']) if (!slugs.includes(s)) slugs.push(s);
  return slugs;
}

test('S311: wspólny kadr miniaturek — applyRoomIconCamera (3/4 z góry, ukryte ściany) i tryb Szybki', () => {
  assert.ok(APP.includes("import { applyRoomIconCamera } from './js/room-icon-camera.js'"), 'app.js importuje moduł kamery miniaturek (limit 6000 linii app.js)');
  assert.ok(CAM.includes('export const ROOM_ICON_CAM = {'), 'mapa ustawień kamery per slug');
  assert.ok(CAM.includes('export function applyRoomIconCamera(scene, room, slug)'), 'helper kadru miniaturek');
  const bootStart = APP.indexOf('function bootRoomIcon(slug)');
  assert.ok(bootStart > 0, 'bootRoomIcon istnieje');
  const boot = APP.slice(bootStart, bootStart + 9000);
  assert.ok(boot.includes('applyRoomIconCamera(scene, store.room, slug)'), 'bootRoomIcon woła helper kadru');
  const helper = CAM;
  assert.ok(helper.includes('scene.camera.position.copy(pos)'), 'helper ustawia pozycję kamery');
  assert.ok(helper.includes('scene.controls.target.copy(target)'), 'helper ustawia cel kamery');
  assert.ok(helper.includes('(w / 2 + 80)'), 'kamera wychodzi za ścianę prawą (+x), żeby ją ukryć');
  assert.ok(helper.includes('(p.el != null ? p.el : 12)') && helper.includes('(p.az != null ? p.az : 20)'), 'domyślny kąt 3/4 z góry (az 20, el 12 — sufit widoczny)');
  assert.ok(CAM.includes("'sypialnia': { az: -22 }") && CAM.includes("'nastolatek': { az: -22 }"), 'kamera per pokój (lustro dla sypialni/nastolatka)');
  assert.ok(boot.includes('scene.setFastRender(true)'), 'miniatury w trybie Szybkim (jak kuchnia szałwiowa)');
  assert.ok(boot.includes("e.appliance !== 'tire-rack-ceiling'"), 'garaż: sufitowy stojak na opony ukryty przy ukrytym suficie');
  assert.ok(!/scene\.camera\.position\.set\(1750, 3200, 4600\)/.test(boot), 'brak osobnej, ręcznej kamery szałwiowej (kąt wspólny, wzór)');
  assert.ok(boot.includes('window.__roomIconPause'), 'pętla miniaturek respektuje pauzę przed zrzutem');
  assert.ok(/window\.__roomIconReady = true; window\.__roomIconPause = true;/.test(boot), 'po gotowej klatce pętla się zatrzymuje');
});

test('S311: scene.js — ikony bez gruntu/mgły, oscieznica drzwi znika z ukrywaną ścianą', () => {
  assert.ok(SCENE.includes('!roomIconMode && !iconMode && openingsSeeOutside(store.openings)'), 'grunt zewnętrzny ukryty w trybie ikon');
  assert.ok(/scene\.fog = \(roomIconMode \|\| iconMode\) \? null : new THREE\.Fog/.test(SCENE), 'applyFastLook bez mgły dla ikon');
  assert.ok(/if \(roomIconMode && scene && !iconMode\) \{ scene\.background = new THREE\.Color\(0xaecde5\); scene\.fog = null; \}/.test(SCENE), 'setRoomIconMode czyści mgłę i ustawia tło');
  assert.ok(SCENE.includes('m.userData.openingId = o.id; m.userData.wallNormal = wallN; wallMeshes.push(m);'), 'oscieznica drzwi ma wallNormal (znika razem ze ścianą)');
});

test('S311: render-room-icons — pauza pętli przed screenshotem i protocolTimeout', () => {
  assert.ok(RENDERER.includes('window.__roomIconPause = true'), 'skrypt zatrzymuje rAF przed zrzutem canvasu');
  assert.ok(RENDERER.includes('protocolTimeout'), 'podniesiony protocolTimeout dla wolnego screenshotu (SwiftShader)');
  for (const s of ['kuchnia-u', 'kuchnia-szawlowa', 'mieszkanie']) assert.ok(RENDERER.includes("'" + s + "'"), 'renderer zna slug ' + s);
});

test('S311: wszystkie miniatury pokoi istnieją, są PNG 900x625 i mają rozsądny rozmiar', () => {
  const slugs = expectedSlugs();
  assert.ok(slugs.length >= 20, 'komplet slugów (' + slugs.length + ')');
  for (const slug of slugs) {
    const fp = new URL(slug + '.png', ROOMS_DIR);
    assert.ok(fs.existsSync(fp), 'brak miniatury ' + slug + '.png');
    const buf = fs.readFileSync(fp);
    assert.ok(buf.length > 20000, 'miniatura ' + slug + ' zbyt mała (' + buf.length + ' B)');
    assert.equal(buf[0], 0x89); assert.equal(buf[1], 0x50); assert.equal(buf[2], 0x4e); assert.equal(buf[3], 0x47); // sygnatura PNG
    assert.equal(buf.readUInt32BE(16), 900, slug + ' szerokość 900');
    assert.equal(buf.readUInt32BE(20), 625, slug + ' wysokość 625');
  }
});
