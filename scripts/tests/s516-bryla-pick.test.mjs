// S516: bryla po Wyciagnij/Follow Me (poly, extrudeFace) ma flage solid i jest zaznaczalna jako element —
// gdy w promieniu jest blizej niz pozostawione w 2D linie/twarz, pick wybiera bryle (nie stara twarz).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as linesMod from '../../public/js/lines.js';
import * as scene from '../../public/js/scene.js';
import * as interactionLines from '../../public/js/interaction-lines.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

test('S516: extrudeFace (poly) ma solid=true i userData.elId — zaznaczalny jak normalny element', () => {
  resetStore(store); i18n.setLang('pl');
  store.state.elements = []; store.state.lines = []; store.state.faces = [];
  const pts = [[0, 0, 0], [400, 0, 0], [400, 0, 300], [0, 0, 300]];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    linesMod.addLine({ x: a[0], y: a[1], z: a[2] }, { x: b[0], y: b[1], z: b[2] });
  }
  const faces = linesMod.rebuildFaces();
  assert.equal(faces.length, 1, 'profil 2D → twarz');
  const el = linesMod.extrudeFace(faces[0], 18);
  assert.ok(el, 'wyciagniecie tworzy plyte poly');
  assert.equal(el.solid, true, 'flaga solid=true (bryla wyciagnieta)');
  assert.equal(el.origin, 'extrude', 'origin extrude');
  assert.ok(Array.isArray(el.poly) && el.poly.length === 4, 'to plyta poly');
  // element jest w sklepie i renderuje sie z elId (raycast/pick)
  assert.ok(store.state.elements.some((e) => e.id === el.id), 'element w store.state.elements');
  const g = scene.elementGroup(el);
  let mesh = null;
  g.traverse((o) => { if (o.isMesh && o.userData && o.userData.elId === el.id && !mesh) mesh = o; });
  assert.ok(mesh, 'siatka bryly ma userData.elId = el.id');
  // promien z gory (od strony wyciagnietej bryly) trafia w siatke
  g.updateMatrixWorld(true);
  const rc = new THREE.Raycaster();
  rc.set(new THREE.Vector3(200, 300, 150), new THREE.Vector3(0, -1, 0));
  const hits = rc.intersectObjects([mesh], false);
  assert.ok(hits.length > 0 && Math.abs(hits[0].point.y - 18) < 0.5, 'raycast trafia w gorna powierzchnie bryly (y=18)');
});

test('S516: preferSolidHit — bryla wygrywa ze stara twarza/linia tylko gdy jest blizej w promieniu', () => {
  const solid = { id: 'e1', solid: true, origin: 'extrude' };
  const legacy = { id: 'e2', origin: 'extrude' };
  const plain = { id: 'e3', type: 'panel' };
  assert.equal(interactionLines.preferSolidHit(solid, 100, 118), true, 'bryla 18 mm przed twarza → bryla');
  assert.equal(interactionLines.preferSolidHit(solid, 118, 100), false, 'twarz blizej → twarz/linia');
  assert.equal(interactionLines.preferSolidHit(solid, 100, 100.2), false, 'w tolerancji 0.5 mm → stara twarz/linia');
  assert.equal(interactionLines.preferSolidHit(legacy, 100, 118), true, 'stare elementy z origin=extrude tez dzialaja');
  assert.equal(interactionLines.preferSolidHit({ id: 'f', origin: 'followme' }, 100, 118), true, 'Follow Me');
  assert.equal(interactionLines.preferSolidHit({ id: 'c', type: 'csg' }, 100, 118), true, 'CSG');
  assert.equal(interactionLines.preferSolidHit(plain, 100, 118), false, 'zwykla plyta bez solid nie przejmuje picku linii');
  assert.equal(interactionLines.preferSolidHit(null, 100, 118), false, 'brak elementu');
  assert.equal(interactionLines.preferSolidHit(solid, NaN, 118), false, 'brak odleglosci');
  // zrodla: pickLineOrFace zwraca dist; handleLineFaceClick porownuje z pickWithMeta i preferSolidHit
  const SRC = read('public/js/interaction-lines.js');
  assert.ok(SRC.includes("kind: 'face', id: m2[0].object.userData.faceId, dist: m2[0].distance") && SRC.includes("kind: 'line', id: m[0].object.userData.lineId, dist: m[0].distance"), 'pickLineOrFace: dystanse');
  assert.ok(SRC.includes('const meta = pickWithMeta(e);') && SRC.includes('preferSolidHit(store.getEl(eh.elId), solidDist, hit.dist)'), 'handleLineFaceClick: porownanie bryla vs twarz/linia');
  assert.ok(SRC.includes('if (store.tool !== \'followme\'') && SRC.includes('hit.kind === \'line\' || hit.kind === \'face\''), 'porownanie tylko dla linii/twarzy (Follow Me bez zmian)');
  assert.ok(read('public/js/lines.js').includes('el.solid = true; // S516'), 'extrudeFace ustawia solid');
});
