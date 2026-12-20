import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import { liftPose } from '../../public/js/lift-pose.js';
import { resetStore } from './helpers.mjs';

// To samo przeksztalcenie co placeFurniture() w app.js dla mebli z przykladowych pomieszczen.
function place(els, x, z, ry) {
  const rad = (ry * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const yRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -rad);
  els.forEach((e) => {
    const cx = e.transform.x, cz = e.transform.z;
    e.transform.x = cx * cos - cz * sin + x;
    e.transform.z = cx * sin + cz * cos + z;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(e.transform.rx || 0, e.transform.ry || 0, e.transform.rz || 0, 'XYZ'));
    q.premultiply(yRot);
    const ne = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    e.transform.rx = ne.x; e.transform.ry = ne.y; e.transform.rz = ne.z;
  });
}

function bedAt(x, z, ry) {
  resetStore(store);
  const tpl = templates.getTemplate('lozko');
  const els = templates.generateFor('lozko', Object.assign({}, tpl.defaults, { materialId: 'm-oak-natural18' }));
  place(els, x, z, ry);
  const gid = store.newId('g');
  els.forEach((e) => { e.groupId = gid; });
  const grp = { id: gid, name: 'Lozko', memberIds: els.map((e) => e.id), assembly: { kind: 'lozko', params: {}, origin: { x, y: 0, z }, rotation: ry } };
  return { els, grp, lift: els.filter((e) => e.liftPart) };
}

test('lift-pose: lozko w Przykladzie Poddasze obraca sie wokol wlasciwego zawiasu (z uwzglednieniem origin)', () => {
  const { grp, lift } = bedAt(125, -750, 0);
  assert.ok(lift.length > 0, 'brak czesci podnoszonych');
  lift.forEach((e) => { e._liftOpen = 1; });
  const sorted = lift.slice().sort((a, b) => a.transform.z - b.transform.z);
  const head = sorted[0], foot = sorted[sorted.length - 1];
  const ph = liftPose(head, grp);
  const pf = liftPose(foot, grp);
  // najblizsza zaglowkowi lista lezy na osi zawiasu - nie rusza sie
  assert.ok(ph.position.distanceTo(new THREE.Vector3(head.transform.x, head.transform.y, head.transform.z)) < 1e-6, 'lista przy zawiasie nie powinna sie przesuwac: ' + JSON.stringify(ph.position));
  // koniec przy stopach unosi sie w gore i przybliza do zaglowka, bez ruchu w X
  assert.ok(pf.position.y > foot.transform.y + 500, 'stopa nie uniesiona: ' + pf.position.y + ' vs ' + foot.transform.y);
  assert.ok(pf.position.z < foot.transform.z - 100, 'stopa nie przybliza sie do zaglowka');
  assert.ok(Math.abs(pf.position.x - foot.transform.x) < 1e-6, 'lozko nie powinno odjezdzac na bok w X');
  // otwarte 0 = pozycja spoczynkowa
  head._liftOpen = 0;
  const p0 = liftPose(head, grp);
  assert.ok(p0.position.distanceTo(new THREE.Vector3(head.transform.x, head.transform.y, head.transform.z)) < 1e-9);
});

test('lift-pose: obrocone lozko na poddaszu (ry=-90) unosi sie w gore, a nie na bok', () => {
  const { grp, lift } = bedAt(-980, 500, -90);
  lift.forEach((e) => { e._liftOpen = 1; });
  // przy ry=-90 stopa jest po stronie +X; wybierz liste najdalej od zaglowka (najwieksze X)
  const byX = lift.slice().sort((a, b) => b.transform.x - a.transform.x);
  const footSlat = byX.find((e) => (e.name || '').match(/lista|slat/i)) || byX[0];
  const pose = liftPose(footSlat, grp);
  assert.ok(pose.position.y > footSlat.transform.y + 200, 'stopa nie unosi sie w gore: ' + pose.position.y + ' vs ' + footSlat.transform.y);
  // os zawiasu po obrocie -90 to Z: wspolrzedna Z powinna pozostac bez zmian
  assert.ok(Math.abs(pose.position.z - footSlat.transform.z) < 1e-6, 'obrot na bok (dryf w Z): ' + pose.position.z + ' vs ' + footSlat.transform.z);
  assert.ok(pose.position.x < footSlat.transform.x - 100, 'stopa powinna isc w strone zaglowka (-X)');
});

