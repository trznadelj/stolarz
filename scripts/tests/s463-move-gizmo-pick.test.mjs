// S463: priorytet resize-gizmo nad move-gizmo, adaptacyjny cel dotykowy ~44 px, czytelna os Z,
// HUD Linii po utworzeniu twarzy, cyfry po zaznaczeniu prowadnicy nie przelaczaja trybu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import * as moveGizmo from '../../public/js/move-gizmo.js';
import { pointSegmentDistPx } from '../../public/js/guide-picking.js';
import * as i18n from '../../public/js/i18n.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const CORE = read('public/js/interaction-core.js');
const POINTER = read('public/js/interaction-pointer.js');
const SCENE = read('public/js/scene.js');
const LINES = read('public/js/interaction-lines.js');
const GUIDE = read('public/js/interaction-guide.js');

function perspCam(dist, fov) {
  const cam = new THREE.PerspectiveCamera(fov || 45, 1, 1, 20000);
  cam.position.set(0, 0, dist);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

test('S463: resize-gizmo ma priorytet nad strzalkami przesuwania (uchwyt grubości Z dziala)', () => {
  const pd = POINTER.slice(POINTER.indexOf('export function onPointerDown(e)'), POINTER.indexOf('export function onPointerMove(e)'));
  const gz = pd.indexOf('pickGizmoHandle(e)');
  const mv = pd.indexOf('pickMoveHandle(e)');
  assert.ok(gz > 0 && mv > gz, 'onPointerDown: najpierw pickGizmoHandle (resize), potem pickMoveHandle');
  assert.ok(pd.includes('if (gz && startGizmoStretch(e, gz)) return;'), 'trafienie resize zaczyna rozciaganie (nie ruch)');
  assert.ok(pd.includes('if (mv && startMoveDrag(e, mv, v.cam)) return;'), 'move dopiero gdy resize nie trafiony');
  // hover: gdy resize podswietlony, strzalka ruchu nie przejmuje highlightu
  const hv = CORE.slice(CORE.indexOf('export function updateMoveHover'), CORE.indexOf('export function pickRotateHandle'));
  assert.ok(hv.indexOf('if (S.gizmoHover) { clearMoveHover(); return; }') > 0, 'updateMoveHover: oddaje priorytet S.gizmoHover');
  // staly raycast pick-cylinder zostal tylko fallbackiem (screen-space pick wygrywa)
  const pm = CORE.slice(CORE.indexOf('export function pickMoveHandle'), CORE.indexOf('export function clearMoveHover'));
  assert.ok(pm.includes('pointSegmentDistPx(px, py, a.x, a.y, b.x, b.y)'), 'pickMoveHandle: odleglosc w pikselach od rzutu osi');
  assert.ok(pm.indexOf('pointSegmentDistPx') < pm.indexOf('raycaster.intersectObjects(handleMeshes'), 'najpierw pick ekranowy, raycast tylko w fallbacku');
});

test('S463: cel dotykowy move-gizmo min. 44 px na ekranie (wg odleglosci/projekcji, nie stale mm)', () => {
  assert.equal(moveGizmo.MOVE_TOUCH_PX, 22, 'promien celu 22 px → srednica 44 px');
  const rect = { width: 1000, height: 1000 };
  [900, 1500, 3000, 6000].forEach((dist) => {
    const cam = perspCam(dist, 45);
    const anchor = new THREE.Vector3(0, 0, 0);
    const wpp = moveGizmo.moveWorldPerPixel(cam, anchor, rect.height);
    const r = moveGizmo.movePickRadius(cam, anchor, rect.height);
    const diamPx = (2 * r) / wpp;
    assert.ok(diamPx >= 44 - 0.001, 'odleglosc ' + dist + ': srednica picku ' + diamPx.toFixed(1) + ' px >= 44 px');
    assert.ok(r >= moveGizmo.MOVE_PICK_R, 'promien nie mniejszy od minimum mm');
  });
  // perspektywa blisko: minimum mm daje jeszcze wiekszy cel
  const near = perspCam(200, 45);
  const wppNear = moveGizmo.moveWorldPerPixel(near, new THREE.Vector3(), rect.height);
  assert.ok((2 * moveGizmo.movePickRadius(near, new THREE.Vector3(), rect.height)) / wppNear >= 44, 'bliski zoom: >= 44 px');
  // ortho: z zakresu i zoomu
  const oc = new THREE.OrthographicCamera(-500, 500, 500, -500, 0.1, 5000);
  oc.updateProjectionMatrix();
  const wppO = moveGizmo.moveWorldPerPixel(oc, new THREE.Vector3(), 1000);
  assert.ok(Math.abs(wppO - 1) < 1e-6, 'ortho 1000 mm / 1000 px = 1 mm/px');
  assert.ok((2 * moveGizmo.movePickRadius(oc, new THREE.Vector3(), 1000)) / wppO >= 44, 'ortho: >= 44 px');
  // createMoveGizmo z kamera: pick-cylinder dostaje adaptacyjny promien i dlugosc
  const specs = moveGizmo.moveHandleSpecs({ anchor: new THREE.Vector3() }, { cam: perspCam(6000, 45), rect });
  specs.forEach((s) => {
    assert.ok(s.pickR >= moveGizmo.MOVE_PICK_R, s.axis + ': pickR wg projekcji');
    assert.ok(s.len >= moveGizmo.MOVE_LEN, s.axis + ': dlugosc >= bazowa');
  });
  const g = moveGizmo.createMoveGizmo({ anchor: new THREE.Vector3() }, { elId: 'e1', cam: perspCam(6000, 45), rect });
  const pick = g.meshes.find((m) => m.userData.movePick && m.userData.moveAxis === 'z');
  const specZ = g.specs.find((s) => s.axis === 'z');
  assert.ok(pick && Math.abs(pick.geometry.parameters.radiusTop - specZ.pickR) < 1e-6, 'pick cylinder: promien z projekcji');
  assert.ok(Math.abs(pick.userData.movePickR - specZ.pickR) < 1e-6, 'userData.movePickR zapisany');
  // ekranowy pick: punkt 20 px od linii osi trafia, 25 px nie
  const cam = perspCam(3000, 45);
  const a = moveGizmo.projectMovePoint({ x: 0, y: 0, z: 0 }, cam, rect);
  const b = moveGizmo.projectMovePoint({ x: 0, y: 110, z: 0 }, cam, rect);
  assert.ok(a && b && Math.hypot(b.x - a.x, b.y - a.y) > 20, 'os Y rzutuje sie na ekran');
  assert.ok(pointSegmentDistPx(a.x + 20, a.y, a.x, a.y, b.x, b.y) <= moveGizmo.MOVE_TOUCH_PX, '20 px od osi = trafienie');
  assert.ok(pointSegmentDistPx(a.x + 25, a.y, a.x, a.y, b.x, b.y) > moveGizmo.MOVE_TOUCH_PX, '25 px od osi = pudlo');
});

test('S463: os Z czytelna w domyslnym widoku (wydluzenie rzutu) i scene przekazuje kamere', () => {
  const cam = new THREE.PerspectiveCamera(45, 1, 1, 20000);
  cam.position.set(0, 40, 1000); // widok prawie wzdluz osi Z (Z rzutuje sie bardzo krotko)
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  const rect = { width: 1000, height: 1000 };
  const anchor = new THREE.Vector3(0, 0, 0);
  const baseA = moveGizmo.projectMovePoint(anchor, cam, rect);
  const baseZ = moveGizmo.projectMovePoint(new THREE.Vector3(0, 0, moveGizmo.MOVE_LEN), cam, rect);
  const basePx = Math.hypot(baseZ.x - baseA.x, baseZ.y - baseA.y);
  const lenZ = moveGizmo.moveVisualLength(anchor, 'z', cam, rect);
  assert.ok(lenZ > moveGizmo.MOVE_LEN, 'Z wydluzona wzgledem bazowej: ' + lenZ);
  assert.ok(lenZ <= moveGizmo.MOVE_LEN * moveGizmo.MOVE_MAX_STRETCH + 1e-6, 'Z w granicach MOVE_MAX_STRETCH');
  const newZ = moveGizmo.projectMovePoint(new THREE.Vector3(0, 0, lenZ), cam, rect);
  const newPx = Math.hypot(newZ.x - baseA.x, newZ.y - baseA.y);
  assert.ok(newPx > basePx * 2, 'rzut Z na ekranie wyraznie dluzszy (' + basePx.toFixed(1) + ' → ' + newPx.toFixed(1) + ' px)');
  assert.equal(moveGizmo.moveVisualLength(anchor, 'x', cam, rect), moveGizmo.MOVE_LEN, 'X bez zmian, gdy rzut jest dlugi');
  const specs = moveGizmo.moveHandleSpecs({ anchor }, { cam, rect });
  assert.ok(specs.find((s) => s.axis === 'z').len > moveGizmo.MOVE_LEN, 'spec Z: wydluzona strzalka');
  const gz = moveGizmo.createMoveGizmo({ anchor }, { elId: 'e1', cam, rect });
  const coneZ = gz.meshes.find((m) => m.userData.moveAxis === 'z' && !m.userData.movePick && m.geometry && m.geometry.type === 'ConeGeometry');
  assert.ok(coneZ && coneZ.geometry.parameters.radius > moveGizmo.MOVE_CONE_R, 'Z: grot proporcjonalnie grubszy przy wydluzeniu');
  const shaftZ = gz.meshes.find((m) => m.userData.moveAxis === 'z' && !m.userData.movePick && m.geometry && m.geometry.type === 'CylinderGeometry');
  assert.ok(shaftZ && shaftZ.geometry.parameters.radiusTop > moveGizmo.MOVE_SHAFT_R, 'Z: trzon proporcjonalnie grubszy');
  // scene: przekazuje kamere i rect do createMoveGizmo
  const uh = SCENE.slice(SCENE.indexOf('export function updateHandles()'), SCENE.indexOf('// S212: generator'));
  assert.ok(uh.includes("store.$('canvas')") && uh.includes('getBoundingClientRect()') && uh.includes('cam: camera, rect'), 'scene: kamera + rect dla adaptacyjnych strzalek');
  assert.ok(uh.includes('createMoveGizmo(minfo, mvOpts)'), 'scene: mvOpts z kamera');
});

test('S463 P2: HUD Linii po utworzeniu twarzy — „twarz gotowa” zamiast „domknij petle”; i18n PL/EN', () => {
  assert.ok(LINES.includes('const madeFace = !!(ln && (linesMod.facesOf(store.state) || []).length > facesBefore);'), 'wykrycie nowo utworzonej twarzy');
  assert.ok(LINES.includes('c.count = madeFace ? 0 : ((c.count || 0) + 1);'), 'po twarzy licznik domykania resetowany');
  assert.ok(LINES.includes("if (madeFace) showTypedHint(i18nText('tool.lineHud').replace('{len}', String(Math.round(a.distanceTo(b)))) + ' · ' + i18nText('tool.lineFaceReady'));"), 'HUD: twarz gotowa — kliknij Wyciągnij (P)');
  i18n.setLang('pl');
  assert.match(i18n.t('tool.lineFaceReady'), /twarz gotowa.*Wyciągnij/i);
  i18n.setLang('en');
  assert.match(i18n.t('tool.lineFaceReady'), /face ready.*Push\/Pull/i);
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  i18n.setLang('pl');
});

test('S463 P2: cyfra po kliknieciu istniejacej prowadnicy nie przelacza na Rzut (Digit1..4)', () => {
  const gk = GUIDE.slice(GUIDE.indexOf('export function handleGuideKey'), GUIDE.indexOf('export function offsetErrKey'));
  assert.ok(gk.includes('if (!S.guideSession) {') && gk.includes("if (store.tool === 'guide' && !e.ctrlKey && !e.metaKey && !e.altKey)"), 'brak sesji w narzedziu Prowadnica');
  assert.ok(gk.includes('/^[0-9]$/.test(k0)') && gk.includes('/^(Digit|Numpad)[0-9]$/.test(c0)'), 'cyfry (key i code) przechwycone');
  assert.ok(gk.includes('return true;'), 'zwraca true → wrapper blokuje globalny skrot trybu');
});
