// S407: pakiet uwag 27.12 — lampy w dzień OFF / noc ON (także LED i WOW), szafa pod skos bez wchodzenia w ścianę,
// lustro planarne (skala odbicia z odległością), kadr startowy Poddasza, obrazy do góry nogami (flipY=true).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as i18n from '../../public/js/i18n.js';
import * as paintings from '../../public/js/paintings.js';
import * as printArt from '../../public/js/print-art.js';
import { ROOM_FURNISH } from '../../public/js/rooms-data.js';
import { lampEffectiveOn } from '../../public/js/light-kit.js';
import { slopeSafeSlidingTravel, slidingDims, slidingLeafTravel } from '../../public/js/sliding-systems.js';
import { mirrorVirtualPose } from '../../public/js/mirror-planar.js';
import { sampleCameraFor, applySampleCamera } from '../../public/js/sample-camera.js';
import { buildKuchniaWow, kuchniaWowStyle, kuchniaWowWindow } from '../../public/js/demo-kuchnia-wow.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP = readAppSrc();
const SCENE = read('public/js/scene.js');
const CSS = read('public/style.css');
const DEMO_WOW = read('public/js/demo-kuchnia-wow.js');
const INTERACTION = readInteractionSrc();
const MIRROR = read('public/js/mirror-planar.js');
const PAINT = read('public/js/paintings.js');
const PRINT = read('public/js/print-art.js');

test('S407: lampy w pokojach przykładowych — domyślnie dzień OFF, noc ON (bez wymuszania lightOn)', () => {
  assert.equal(lampEffectiveOn({}, false), false, 'dzień: brak lightOn → OFF');
  assert.equal(lampEffectiveOn({}, true), true, 'noc: brak lightOn → ON');
  assert.equal(lampEffectiveOn({ lightOn: true }, false), true, 'dzień: jawne włączenie (klik) → ON');
  assert.equal(lampEffectiveOn({ lightOn: false }, true), false, 'noc: jawne wyłączenie (klik) → OFF');
  assert.ok(!/isLampElement\(pel\)\) pel\.lightOn = true/.test(APP), 'app.js nie wymusza już lightOn=true w placeDecoration');
  assert.ok(APP.includes('S407: lampy w pokojach przykładowych domyślnie wg pory dnia'), 'komentarz S407 w placeDecoration');
  // listwy LED (light:true) też bez wymuszonego ON — dzień OFF, noc ON
  assert.equal(lampEffectiveOn({ light: true }, false), false);
  assert.equal(lampEffectiveOn({ light: true }, true), true);
  // Poddasze — szafa pod skos: lampy (kinkiety + żyrandol) istnieją, bez wpisanego lightOn=true
  const pod = ROOM_FURNISH['Poddasze — szafa pod skos'];
  const lampDecs = pod.filter((f) => f.dec === 'kinkiet' || f.dec === 'zyrandol');
  assert.ok(lampDecs.length >= 3, '3 oprawy w Poddaszu');
  assert.ok(lampDecs.every((d) => d.lightOn === undefined), 'przykład nie wymusza lightOn=true');
  // symulacja kliknięcia w lampę (ta sama logika co scene.toggleLamp: el.lightOn = el.lightOn === false)
  const lamp = { appliance: 'wall-lamp' };
  lamp.lightOn = lamp.lightOn === false; // 1. klik (noc, domyślnie ON) → OFF
  assert.equal(lamp.lightOn, false);
  assert.equal(lampEffectiveOn(lamp, true), false, 'noc po kliknięciu → lampa gaśnie');
  lamp.lightOn = lamp.lightOn === false; // 2. klik → ON
  assert.equal(lampEffectiveOn(lamp, true), true, 'drugi klik → zapala');
});

test('S407: włącznik na ścianie w Poddaszu gasi wszystkie lampy (także kinkiety) — promień 4 m', () => {
  const pod = ROOM_FURNISH['Poddasze — szafa pod skos'];
  const sw = pod.find((f) => f.dec === 'przelacznik');
  assert.ok(sw, 'przełącznik przy drzwiach');
  const lamps = pod.filter((f) => f.dec === 'kinkiet' || f.dec === 'zyrandol');
  for (const l of lamps) {
    const d = Math.hypot((l.x || 0) - (sw.x || 0), (l.z || 0) - (sw.z || 0));
    assert.ok(d <= 4000, 'lampa w zasięgu 4 m przełącznika (' + Math.round(d) + ' mm)');
  }
  assert.ok(INTERACTION.includes('toggleLightsNearSwitch(lel.id, (lel.appliance === \'wall-switch\' || lel.appliance === \'socket-switch\') ? 3000 : 4000)'), 'interakcja: pojedynczy włącznik używa promienia 4 m');
  assert.ok(INTERACTION.includes('toggleLightsNearSwitch(lampEl.id, (lampEl.appliance === \'wall-switch\' || lampEl.appliance === \'socket-switch\') ? 3000 : 4000)'), 'klik w edycji: to samo');
  // noc: wszystkie lampy w zasięgu → off; emissive i PointLight korzystają z lampEffectiveOn/lightOn !== false
  const near = lamps.map((l) => ({ appliance: l.dec === 'kinkiet' ? 'wall-lamp' : 'ceiling-chandelier', transform: { x: l.x || 0, z: l.z || 0 }, lightOn: undefined }));
  const someOn = near.some((el) => el.lightOn !== false);
  assert.equal(someOn, true, 'nocą lampy domyślnie świecą');
  near.forEach((el) => { el.lightOn = !someOn; });
  assert.ok(near.every((el) => lampEffectiveOn(el, true) === false), 'po wciśnięciu włącznika wszystkie zgaszone');
  assert.ok(SCENE.includes('lampEffectiveOn(el, isNightNow())') && SCENE.includes('const litLamp = night ? el.lightOn !== false'), 'emissive + PointLight respektują lightOn');
});

test('S407: Kuchnia WOW — dzień i noc różnią się (LED-y i oprawy domyślnie wg pory dnia)', () => {
  resetStore(store);
  i18n.setLang('pl');
  store.setRoom({ width: 4200, height: 2600, depth: 4000 });
  store.setWallBand(kuchniaWowStyle().band);
  buildKuchniaWow();
  const els = store.state.elements || [];
  const lights = els.filter((e) => e && (e.light === true || e.appliance === 'wow-pendant' || e.appliance === 'wow-sconce'));
  assert.ok(lights.length >= 8, 'LED-y + pendanty + kinkiet (' + lights.length + ')');
  const led = lights.filter((e) => e.light === true);
  assert.ok(led.length >= 5, 'taśmy LED w WOW');
  for (const el of lights) {
    assert.notEqual(el.lightOn, true, 'S407: WOW nie wymusza świecenia w dzień: ' + (el.name || el.appliance));
    assert.equal(lampEffectiveOn(el, false), false, 'dzień OFF: ' + (el.name || el.appliance));
    assert.equal(lampEffectiveOn(el, true), true, 'noc ON: ' + (el.name || el.appliance));
  }
  assert.ok(!/lightOn: true/.test(DEMO_WOW), 'demo-kuchnia-wow.js bez lightOn: true');
  assert.ok(!/el\.lightOn = true/.test(DEMO_WOW), 'demo-kuchnia-wow.js bez el.lightOn = true');
  assert.ok(!/e\.lightOn = true/.test(DEMO_WOW), 'styleWowFronts bez e.lightOn = true');
  assert.equal(kuchniaWowStyle().ceilingLight, null, 'WOW bez wymuszonego sufitu LED');
  assert.ok(kuchniaWowWindow().w > 0, 'okno WOW istnieje (światło dzienne ma czym różnić dzień od nocy)');
});

test('S407: szafa przesuwna pod skosem — skrzydła ścięte nie wjeżdżają w skos/ścianę', () => {
  assert.equal(slopeSafeSlidingTravel({ cutDoor: true, slideDir: 1, slideTravel: 900 }, false), 0, 'skos opada w prawo: skrzydło ścięte nie jedzie w prawo');
  assert.equal(slopeSafeSlidingTravel({ cutDoor: true, slideDir: -1, slideTravel: 900 }, false), 900, 'w lewo (wyższy sufit) może jechać');
  assert.equal(slopeSafeSlidingTravel({ cutDoor: true, slideDir: -1, slideTravel: 700 }, true), 0, 'skos opada w lewo: w lewo nie');
  assert.equal(slopeSafeSlidingTravel({ cutDoor: true, slideDir: 1, slideTravel: 700 }, true), 700);
  assert.equal(slopeSafeSlidingTravel({ cutDoor: false, slideDir: 1, slideTravel: 800 }, false), 800, 'zwykłe skrzydło bez zmian');
  resetStore(store);
  store.setRoom({ width: 4000, height: 2500, depth: 4200 });
  store.setSlope(1600); store.setSlopeAngle(40);
  const f = ROOM_FURNISH['Poddasze — szafa pod skos'].find((x) => x.kind === 'szafa-przesuwna');
  const tpl = templates.getTemplate('szafa-przesuwna');
  const els = templates.generateFor('szafa-przesuwna', Object.assign({}, tpl.defaults, f.overrides || {}));
  const doors = els.filter((e) => e.type === 'door' && e.doorType === 'sliding');
  assert.equal(doors.length, 4, '4 skrzydła');
  const wallHalf = 4000 / 2 - 10; // lico ściany (grubość 20 mm)
  for (const d of doors) {
    const openC = (f.x || 0) + d.transform.x + (d.slideDir || 1) * (d.slideTravel || 0);
    assert.ok(openC - d.width / 2 >= -wallHalf + 1 && openC + d.width / 2 <= wallHalf - 1, 'otwarte skrzydło w ścianach pokoju: ' + d.name);
    if (d.cutDoor) {
      const towardLow = (f.overrides.slopedTop.side === 'right') ? d.slideDir > 0 : d.slideDir < 0;
      if (towardLow) assert.equal(d.slideTravel, 0, 'skrzydło ścięte nie przesuwa się w stronę niskiego sufitu: ' + d.name);
    }
  }
  assert.ok(doors.some((d) => d.slideTravel > 0), 'pozostałe skrzydła nadal się otwierają');
  // zwykła szafa (bez skosu) — suw nadal działa w obie strony na parach torów
  const sdim = slidingDims({ width: 2000, height: 2400, depth: 600, thickness: 18, doors: 2 });
  const lv = slidingLeafTravel(-sdim.doorW / 2 + sdim.overlap / 2, sdim.doorW, true, 1, 2000 - 36, [{ xL: -sdim.doorW / 2 + sdim.overlap / 2, front: true }, { xL: sdim.doorW / 2 - sdim.overlap / 2, front: false }]);
  assert.ok(lv.slideTravel > 500, 'zwykła szafa przesuwna otwiera się');
});

test('S407: lustro — odbicie skaluje się z odległością (kamera odbita, nie tylko envMap CubeCamera)', () => {
  const mirrorPos = new THREE.Vector3(0, 0, 0);
  const normal = new THREE.Vector3(0, 0, 1);
  const q = new THREE.Quaternion();
  const pFar = mirrorVirtualPose(new THREE.Vector3(0, 0, 2500), q, mirrorPos, normal);
  const pNear = mirrorVirtualPose(new THREE.Vector3(0, 0, 800), q, mirrorPos, normal);
  assert.ok(pFar && pNear);
  assert.equal(Math.round(pFar.position.z), -2500, 'kamera wirtualna odbita za lustro');
  assert.equal(Math.round(pNear.position.z), -800, 'bliżej lustra → kamera wirtualna bliżej');
  assert.equal(mirrorVirtualPose(new THREE.Vector3(0, 0, -500), q, mirrorPos, normal), null, 'kamera za lustrem → brak odbicia');
  // pozorny rozmiar odbicia obiektu (lustrzany obraz punktu y=300, z=-500) rośnie, gdy podejdziemy do lustra
  const ndcY = (pose) => {
    const cam = new THREE.PerspectiveCamera(50, 1, 1, 10000);
    cam.position.copy(pose.position); cam.up.copy(pose.up); cam.lookAt(pose.target); cam.updateMatrixWorld(true);
    return Math.abs(new THREE.Vector3(0, 300, -500).project(cam).y);
  };
  const nearY = ndcY(pNear), farY = ndcY(pFar);
  assert.ok(nearY > farY * 1.8, 'bliżej lustra = większe odbicie (' + nearY.toFixed(3) + ' vs ' + farY.toFixed(3) + ')');
  // integracja: planar reflection zamiast CubeCamera
  assert.ok(SCENE.includes("from './mirror-planar.js'") && SCENE.includes('createMirrorSystem'), 'scene.js używa mirror-planar');
  assert.ok(SCENE.includes('mirrorSystem.register(root)') && SCENE.includes('mirrorSystem.update()'), 'rejestracja + aktualizacja co klatkę');
  assert.ok(!SCENE.includes('new THREE.CubeCamera'), 'CubeCamera usunięta z lustra');
  assert.ok(MIRROR.includes('new THREE.WebGLRenderTarget') && MIRROR.includes('texture2DProj'), 'render target + próbkowanie projekcyjne');
  assert.ok(MIRROR.includes('e.mesh.visible = false'), 'lustra ukryte na czas renderu odbicia');
  // gazeta w lustrze pozostaje odbiciem lustrzanym (nie odwracamy tekstu w shaderze)
  assert.ok(!/flipX|mirrorX|scale\(-1/i.test(MIRROR), 'brak sztucznego odbicia lustrzanego w shaderze');
});

test('S407: kadr startowy Poddasza (szafa pod skos) — kamera w pokoju, patrzy na szafę', () => {
  const c = sampleCameraFor('Poddasze — szafa pod skos');
  assert.ok(c, 'jest dedykowany kadr');
  assert.ok(c.pos[0] > -1990 && c.pos[0] < 1990 && c.pos[2] > -2090 && c.pos[2] < 2090, 'kamera wewnątrz pokoju');
  assert.ok(c.pos[1] > 1200 && c.pos[1] < 2200, 'wysokość oczu');
  assert.ok(c.target[2] < -1400 && Math.abs(c.target[0]) < 500, 'cel: szafa na tylnej ścianie');
  assert.ok(c.target[2] < c.pos[2], 'patrzy w głąb pokoju na szafę');
  assert.ok(c.pos[0] < 0, 'start od strony drzwi (lewa strona frontu)');
  assert.equal(sampleCameraFor('Biuro'), null, 'inne przykłady bez nadpisania');
  let applied = null;
  const ok = applySampleCamera({ setCamState: (st) => { applied = st; } }, 'Poddasze — szafa pod skos');
  assert.equal(ok, true);
  assert.deepEqual(applied, { pos: c.pos.slice(), target: c.target.slice() });
  assert.equal(applySampleCamera({ setCamState: (st) => { applied = st; } }, 'Biuro'), false);
  assert.ok(APP.includes("import { applySampleCamera } from './js/sample-camera.js'"), 'app.js importuje kadry przykładów');
  assert.ok(APP.includes('applySampleCamera(scene, p.name)'), 'loadRoomPreset stosuje kadr');
  assert.ok(APP.includes('applySampleCamera(scene, store.state.name)'), 'applyDemoRequest nie nadpisuje kadru');
});

test('S407: obrazy na ścianie nie do góry nogami — flipY=true (S401 błędnie ustawił false), gazeta w lustrze bez zmian', () => {
  const p = paintings.paintingTexture('botanical');
  assert.equal(p.flipY, true, 'obraz: flipY=true (CanvasTexture domyślnie)');
  assert.equal(printArt.printTexture('poster-film#0').flipY, true, 'plakat: flipY=true');
  assert.ok(!/flipY = false/.test(PAINT) && !/flipY = false/.test(PRINT), 'nigdzie flipY=false');
  assert.ok((PAINT.match(/flipY = true/g) || []).length >= 4, 'wszystkie ścieżki obrazów (w tym własne zdjęcie)');
  // geometria płaszczyzny: v=1 u góry → z flipY=true góra canvasu trafia u góry ściany
  const geo = new THREE.PlaneGeometry(600, 780);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) assert.equal(uv.getY(i), pos.getY(i) > 0 ? 1 : 0);
});
