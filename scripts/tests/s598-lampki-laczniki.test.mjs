// S598: (1) klik/tap w lampkę w trybie chodzenia (także telefon, ?share=) przełącza światło;
// (2) dolne konfirmaty łączące płytę (topOverlap='top') od zewnątrz (przez zewnętrzne lico boku), nie od dołu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import { walkPickTap } from '../../public/js/walk-tap.js';
import { makeCornerConnections } from '../../public/js/cabinet-core.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

test('S598: walkPickTap — trafienie w lampkę (raycast), tolerancja tapnięcia 30 px, zasłonięta przez mebel', () => {
  resetStore(store); i18n.setLang('pl');
  const lamp = { id: 'lamp-1', type: 'model', model: 'lampka.glb', transform: { x: 0, y: 0, z: 0 }, lightOn: true };
  const wall = { id: 'pan-1', type: 'panel', name: 'Płyta', width: 300, height: 300, thickness: 18, transform: { x: 0, y: 0, z: 0 } };
  store.state.elements = [lamp, wall];
  const cam = new THREE.PerspectiveCamera(60, 1, 1, 10000);
  cam.position.set(0, 0, 500); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  const rect = { left: 0, top: 0, width: 100, height: 100 };
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(80, 80, 80), new THREE.MeshBasicMaterial());
  mesh.userData.elId = 'lamp-1'; mesh.updateMatrixWorld(true);
  const hit = walkPickTap({ clientX: 50, clientY: 50, rect, camera: cam, meshes: [mesh] });
  assert.deepEqual(hit, { kind: 'lamp', elId: 'lamp-1' }, 'środek ekranu w lampkę → lampa');
  // tolerancja dotykowa: mała lampka (10 mm) — tap 20 px obok nadal trafia w lampę
  const small = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial());
  small.userData.elId = 'lamp-1'; small.updateMatrixWorld(true);
  const near = walkPickTap({ clientX: 66, clientY: 50, rect, camera: cam, meshes: [small] });
  assert.deepEqual(near, { kind: 'lamp', elId: 'lamp-1' }, 'tap 16 px obok małej lampki → nadal lampa (30 px)');
  // zasłonięta przez płytę przed lampką → nie przełączaj przez przeszkodę
  const blocker = new THREE.Mesh(new THREE.BoxGeometry(80, 80, 10), new THREE.MeshBasicMaterial());
  blocker.position.set(0, 0, 200); blocker.userData.elId = 'pan-1'; blocker.updateMatrixWorld(true);
  const blocked = walkPickTap({ clientX: 50, clientY: 50, rect, camera: cam, meshes: [blocker, mesh] });
  assert.equal(blocked, null, 'płyta przed lampką zasłania (nie przełączaj przez ścianę)');
  // brak trafienia daleko od lampki
  assert.equal(walkPickTap({ clientX: 95, clientY: 5, rect, camera: cam, meshes: [] }), null);
});

test('S598: integracja scene.js — tap w chodzeniu i Enter/walkInteract przełączają lampkę (nie tylko drzwi/okna)', () => {
  const scene = read('public/js/scene.js');
  assert.ok(scene.includes("import { walkPickTap } from './walk-tap.js'"), 'scene importuje walk-tap');
  assert.ok(scene.includes('function applyWalkTap(t)') && scene.includes("if (t.kind === 'lamp') return toggleLamp(t.elId);"), 'applyWalkTap → toggleLamp');
  const wi = scene.slice(scene.indexOf('export function walkInteract()'), scene.indexOf('export function jump()'));
  assert.ok(wi.includes('walkPickTap({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2'), 'walkInteract (Enter/OK) sprawdza element pod celownikiem');
  assert.ok(wi.includes('applyWalkTap(wt)'), 'walkInteract przełącza lampkę/zasłonę/przełącznik');
  const endLook = scene.slice(scene.indexOf('const endWalkLook = (e) => {'), scene.indexOf("walkCanvas.addEventListener('pointerup', endWalkLook)"));
  assert.ok(endLook.includes('walkPickTap({ clientX: e.clientX, clientY: e.clientY') && endLook.includes('applyWalkTap(wt)'), 'tap (pointerup bez ruchu) w chodzeniu → lampka (także telefon)');
  const ip = read('public/js/interaction-pointer.js');
  assert.ok(ip.includes('if (lel && isLampElement(lel)) { pauseOrbit(); toggleLamp(lel.id); }'), 'Prezentacja (bez chodzenia / ?share=) nadal pojedynczym klikiem przełącza lampę');
  const wt = read('public/js/walk-tap.js');
  assert.ok(wt.includes('isLampElement(el)') && wt.includes('isCurtainElement(el)') && wt.includes('isSwitchElement(el)'), 'walk-tap: lampki/zasłony/przełączniki');
  assert.ok(wt.includes("const radius = Number(o.tolerancePx) > 0 ? Number(o.tolerancePx) : 30;"), 'tolerancja dotykowa 30 px');
  assert.ok(wt.includes('firstHitDist < lampDist - 160'), 'blokada przełączania lampki przez przeszkodę');
  assert.ok(scene.split('\n').length <= 5085, 'scene.js <= 5085 linii');
});

test('S598: łączniki — dolny konfirmat przy topOverlap=top od zewnątrz (zewnętrzne lico boku), nie od dołu', () => {
  resetStore(store); i18n.setLang('pl');
  const conns = makeCornerConnections('confirmat', 'confirmat', 600, 700, 500, 18, 'top');
  assert.equal(conns.length, 8, '4 narożniki × 2 (góra/dół)');
  const bottom = conns.filter((c) => c.transform.y < 0), top = conns.filter((c) => c.transform.y > 0);
  assert.equal(bottom.length, 4, '4 dolne konfirmaty');
  for (const c of bottom) {
    assert.ok(Math.abs(c.transform.rx - Math.PI / 2) < 1e-6, 'S673: dolny konfirmat pionowy od spodu (rx=+90°)');
    assert.equal(c.transform.ry, 0);
    assert.ok(Math.abs(Math.abs(c.transform.x) - (600 / 2 - 18 / 2)) < 1e-6, 'x = środek boku (w/2 - t/2)');
    assert.ok(Math.abs(c.transform.y - (-700 / 2 + 20)) < 1e-6, 'kotwica 20 mm nad spodem (łeb w dnie, czubek w krawędzi boku)');
    const dirZ = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(c.transform.rx || 0, c.transform.ry || 0, c.transform.rz || 0, 'XYZ'));
    assert.ok(dirZ.y < -0.99, 'łeb konfirmatu skierowany od spodu (w dół) — wkręcany od dołu w bok');
  }
  for (const c of top) {
    assert.ok(Math.abs(c.transform.rx - (-Math.PI / 2)) < 1e-6, 'górny konfirmat bez zmian (od góry, rx=-90°)');
    assert.equal(c.transform.ry, 0);
  }
  // topOverlap='sides' bez zmian: dolne i górne przez zewnętrzne lico boku
  const sides = makeCornerConnections('confirmat', 'confirmat', 600, 700, 500, 18, 'sides');
  for (const c of sides) assert.ok(Math.abs(Math.abs(c.transform.ry) - Math.PI / 2) < 1e-6, 'sides: oś X od zewnątrz');
  // mimośród bez zmian
  const ecc = makeCornerConnections('eccentric', 'eccentric', 600, 700, 500, 18, 'top');
  assert.ok(ecc.length === 8, 'mimośrody nadal generowane');
  const core = read('public/js/cabinet-core.js');
  assert.ok(core.includes("if (type === 'confirmat' && sy < 0) {") && core.includes('S673: dolny konfirmat w topOverlap'), 'S673: dolny konfirmat → przez dno w krawędź boku');
});
