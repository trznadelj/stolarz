// S312: uwaga użytkownika (20261225-202717-2068, Biuro): "biurko na czerwono, jeden fotel w zla strone".
// Przyczyna: krzesło przy drugim biurku (z=1180, front -Z) stało na z=560 z ry=180 — przodem w drugą stronę,
// a jego bryła (głębokość 665 mm) wchodziła 12,5 mm w blat biurka (krawędź z=880), więc detectCollisions
// oznaczało blat kolizją (czerwony collisionMaterial). Test pilnuje orientacji i odstępu krzesła od blatu.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as decorations from '../../public/js/decorations.js';
import { ROOM_FURNISH } from '../../public/js/rooms-data.js';

const rad = (ry) => ((ry || 0) * Math.PI) / 180;
const normDeg = (ry) => ((ry % 360) + 360) % 360;

// Elementy szablonu w układzie świata tak jak placeFurniture (obrót -ry, przesunięcie x/z/y).
function worldTemplate(kind, f) {
  const tp = templates.getTemplate(kind);
  const params = Object.assign({}, tp.defaults, f.overrides || {});
  if (f.material) params.materialId = f.material;
  const els = templates.generateFor(kind, params);
  const r = rad(f.ry), cos = Math.cos(r), sin = Math.sin(r);
  const yRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -r);
  els.forEach((e) => {
    const cx = e.transform.x, cz = e.transform.z;
    e.transform.x = cx * cos - cz * sin + f.x;
    e.transform.z = cx * sin + cz * cos + f.z;
    if (f.y) e.transform.y += f.y;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(e.transform.rx || 0, e.transform.ry || 0, e.transform.rz || 0, 'XYZ'));
    q.premultiply(yRot);
    const ne = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    e.transform.rx = ne.x; e.transform.ry = ne.y; e.transform.rz = ne.z;
  });
  return els;
}

function worldBox(el) {
  store.setState(store.emptyState());
  const t = el.type === 'drawer' ? (el.frontThickness || el.thickness || 18) : (el.thickness || el.depth || 18);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(el.transform.x, el.transform.y, el.transform.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ')),
    new THREE.Vector3(1, 1, 1)
  );
  return new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(0, 0, 0), new THREE.Vector3(el.width, el.height, t)).applyMatrix4(m);
}

test('S312 Biuro: krzesło przy drugim biurku przodem do biurka (+Z) i poza bryłą blatu (bez czerwonej kolizji)', () => {
  const biuro = ROOM_FURNISH['Biuro'];
  const desks = biuro.filter((f) => f.kind === 'biurko');
  const desk = desks.find((f) => f.z > 0);
  assert.ok(desk, 'drugie biurko przy drzwiach (z > 0)');
  assert.equal(normDeg(desk.ry), 180, 'drugie biurko frontem do środka pokoju (-Z)');

  const chairs = biuro.filter((f) => f.dec === 'krzeslo-biurowe-ergonomiczne');
  assert.equal(chairs.length, 1, 'jedno ergonomiczne krzesło obrotowe');
  const chair = chairs[0];
  assert.equal(normDeg(chair.ry), 0, 'krzesło przodem do biurka (+Z, model domyślnie patrzy w +Z)');

  const dec = decorations.decorationById(chair.dec);
  const cw = chair.w || dec.width, cd = chair.d || dec.depth, ch = chair.h || dec.height;
  const r = rad(chair.ry);
  const hx = Math.abs(Math.cos(r)) * cw / 2 + Math.abs(Math.sin(r)) * cd / 2;
  const hz = Math.abs(Math.sin(r)) * cw / 2 + Math.abs(Math.cos(r)) * cd / 2;
  const chairBox = new THREE.Box3(
    new THREE.Vector3(chair.x - hx, chair.y || 0, chair.z - hz),
    new THREE.Vector3(chair.x + hx, (chair.y || 0) + ch, chair.z + hz)
  );

  // Bryły wszystkich płyt biurka (blat + boki + belka) — tak jak liczy detectCollisions (bez oklein/okuć).
  const boxes = worldTemplate('biurko', desk).filter((e) => ['panel', 'door', 'drawer', 'frame'].includes(e.type)).map(worldBox);
  assert.ok(boxes.length >= 4, 'blat + boki + belka');
  const top = boxes.find((b) => (b.max.y - b.min.y) < 30 && (b.max.x - b.min.x) > 1000);
  assert.ok(top, 'blat drugiego biurka');
  assert.ok(chairBox.max.z < top.min.z - 5, 'krzesło cofnięte od krawędzi blatu: ' + chairBox.max.z.toFixed(1) + ' vs ' + top.min.z.toFixed(1));

  const eps = 1;
  for (const b of boxes) {
    const ox = Math.min(chairBox.max.x, b.max.x) - Math.max(chairBox.min.x, b.min.x);
    const oy = Math.min(chairBox.max.y, b.max.y) - Math.max(chairBox.min.y, b.min.y);
    const oz = Math.min(chairBox.max.z, b.max.z) - Math.max(chairBox.min.z, b.min.z);
    assert.ok(!(ox > eps && oy > eps && oz > eps), 'brak kolizji krzesła z bryłą biurka (AABB)');
  }
});

test('S312 Biuro: pierwszy fotel (przy biurku z monitorem) nadal przodem do biurka (-Z)', () => {
  const biuro = ROOM_FURNISH['Biuro'];
  const desk = biuro.find((f) => f.kind === 'biurko' && f.z < 0);
  const chair = biuro.find((f) => f.dec === 'fotel-biurowy');
  assert.ok(desk && chair, 'biurko z monitorem i fotel biurowy');
  assert.equal(normDeg(desk.ry), 0, 'biurko z monitorem frontem do środka (+Z)');
  assert.equal(normDeg(chair.ry), 180, 'fotel przodem do biurka (-Z)');
  assert.ok(chair.z > desk.z, 'fotel przed biurkiem');
});
