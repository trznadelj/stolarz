// S314: uwaga 20261225-203214-a962 (Sypialnia hotelowa) — „zamień miejscami tę komodę z tym słupkiem, będzie lepiej”.
// Komoda (ciemne drewno, z książkami, kwiatami i lampką; dotąd na lewej ścianie przy wejściu) stoi teraz
// przy ścianie frontowej, tuż po prawej stronie drzwi; mebel wejściowy (szafka-przedpokoj z haczykami,
// "słupek") stoi na lewej ścianie na dawnym miejscu komody. Dekoracje komody i obraz botaniki przeniesione
// razem z nią, gniazdko zdjęte z lewej ściany (było za szafką) i przeniesione nad komodę. Biurko, krzesło,
// TV i akcesoria na blacie przesunięte o 220 mm w prawo, żeby komoda zmieściła się między ościeżnicą a biurkiem.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as THREE from 'three';
import * as cm from '../../public/js/cabinet-model.js';
import * as templates from '../../public/js/templates.js';
import * as decorations from '../../public/js/decorations.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { ROOM_PRESETS, ROOM_FURNISH, ROOM_OPENINGS } from '../../public/js/rooms-data.js';

resetStore(store);
const ROOM = 'Sypialnia hotelowa';
const room = ROOM_PRESETS.find((p) => p.name === ROOM);
const list = ROOM_FURNISH[ROOM];
const rad = (ry) => ((ry || 0) * Math.PI) / 180;
const byDec = (id) => list.filter((f) => f && f.dec === id);

function localMatrix(e) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(e.transform.x || 0, e.transform.y || 0, e.transform.z || 0),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(e.transform.rx || 0, e.transform.ry || 0, e.transform.rz || 0, 'XYZ')),
    new THREE.Vector3(1, 1, 1)
  );
}
function placementMatrix(f) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(f.x || 0, f.y || 0, f.z || 0),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -rad(f.ry)),
    new THREE.Vector3(1, 1, 1)
  );
}
function elSolidBox(e) {
  let w, h, d;
  if (e.type === 'panel' || e.type === 'frame') { w = e.width; h = e.height; d = e.thickness || e.depth || 18; }
  else if (e.type === 'door') { w = e.width; h = e.height; d = e.thickness || 18; }
  else if (e.type === 'drawer') { w = e.width; h = e.height; d = e.depth || 500; }
  else return null;
  const b = new THREE.Box3(new THREE.Vector3(-w / 2, -h / 2, -d / 2), new THREE.Vector3(w / 2, h / 2, d / 2));
  b.applyMatrix4(localMatrix(e));
  return b;
}
function furnitureBoxes(f) {
  let els;
  if (f.cabinet) {
    const cfg = cm.normalizeCabinetConfig(f.cabinet);
    cm.fitCabinetSections(cfg);
    els = templates.generateFor('mebel-generyczny', cfg);
  } else {
    const tp = templates.getTemplate(f.kind);
    const params = Object.assign({}, tp.defaults, f.overrides || {});
    if (f.material) params.materialId = f.material;
    els = templates.generateFor(f.kind, params);
  }
  const gm = placementMatrix(f);
  return els.map((e) => { const b = elSolidBox(e); if (!b) return null; b.applyMatrix4(gm); return { el: e, b }; }).filter(Boolean);
}
function unionBox(f) {
  const bb = new THREE.Box3();
  furnitureBoxes(f).forEach(({ b }) => bb.union(b));
  return bb;
}
function decBox(f) {
  const dec = decorations.decorationById(f.dec);
  if (!dec) return null;
  if (dec.proc) {
    const el = {
      id: 'd', type: 'appliance', appliance: dec.proc,
      width: f.w || dec.width || 600, height: f.h || dec.height || 200, depth: f.d || dec.depth || 500,
      transform: { x: f.x, y: f.y || 0, z: f.z, rx: 0, ry: rad(f.ry), rz: 0 }
    };
    if (f.color) el.color = f.color;
    const g = new THREE.Group();
    try { applianceGroup(el, g); } catch (e) { return null; }
    if (!g.children.length) return null;
    g.position.set(f.x || 0, f.y || 0, f.z || 0);
    g.rotation.set(0, rad(f.ry), 0);
    g.updateMatrixWorld(true);
    const b = new THREE.Box3();
    const tmp = new THREE.Box3();
    g.traverse((o) => {
      if (!o.isMesh) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      b.union(tmp);
    });
    return b.isEmpty() ? null : b;
  }
  const w = f.w || dec.width || 200, h = f.h || dec.height || 200, d = f.d || dec.depth || 200;
  const b = new THREE.Box3(new THREE.Vector3(-w / 2, 0, -d / 2), new THREE.Vector3(w / 2, h, d / 2));
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(f.x, f.y || 0, f.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rad(f.ry)),
    new THREE.Vector3(1, 1, 1)
  );
  b.applyMatrix4(m);
  return b;
}
function overlap3(a, b, min) {
  const ox = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
  const oy = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
  const oz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
  return ox > min && oy > min && oz > min;
}
function inside(b) {
  return b.min.x >= -room.w / 2 - 25 && b.max.x <= room.w / 2 + 25 && b.min.z >= -room.d / 2 - 25 && b.max.z <= room.d / 2 + 25;
}

const komoda = list.find((f) => f.kind === 'komoda');
const hall = list.find((f) => f.kind === 'szafka-przedpokoj');
const desk = list.find((f) => f.kind === 'biurko');
const chair = list.find((f) => f.kind === 'krzeslo');
const door = ROOM_OPENINGS[ROOM].find((o) => o.type === 'door');
const doorW = 900;
const doorX = (door.pos - 0.5) * room.w;
const doorL = doorX - doorW / 2, doorR = doorX + doorW / 2;
const hinge = { x: doorL };
const frameW = 60;

test('S314 Sypialnia hotelowa: komoda stoi przy drzwiach na ścianie frontowej, po prawej stronie ościeżnicy', () => {
  assert.ok(komoda, 'komoda w Sypialni hotelowej');
  assert.ok(hall, 'mebel wejściowy (dawny słupek) w Sypialni hotelowej');
  assert.ok(door && door.wall === 'front', 'drzwi na ścianie frontowej');
  const kb = unionBox(komoda);
  assert.equal(komoda.ry, 180, 'komoda frontem do pokoju (ry 180), tyłem do ściany frontowej');
  assert.ok(komoda.z > 1500, 'komoda przy ścianie frontowej: z=' + komoda.z);
  const wallGap = room.d / 2 - kb.max.z;
  assert.ok(wallGap >= 0 && wallGap <= 30, 'komoda przy ścianie frontowej (odstęp ' + Math.round(wallGap) + ' mm)');
  // po prawej stronie otworu drzwi, przy ościeżnicy (jak wcześniej mebel wejściowy)
  assert.ok(kb.min.x >= doorR + frameW + 30, 'komoda po prawej stronie ościeżnicy (min x ' + Math.round(kb.min.x) + ' >= ' + (doorR + frameW + 30) + ')');
  assert.ok(kb.min.x - (doorR + frameW) <= 200, 'komoda tuż przy drzwiach — nie dalej niż 200 mm od ościeżnicy (jest ' + Math.round(kb.min.x - doorR - frameW) + ' mm)');
  // nie wchodzi w otwór drzwi ani w zasięg otwartego skrzydła (900 mm od zawiasu)
  assert.ok(kb.min.x > doorR + 50, 'komoda poza otworem drzwi — przejście 900 mm wolne');
  assert.ok(kb.min.x - hinge.x > doorW, 'skrzydło drzwi (900 mm) nie dosięga komody: ' + Math.round(kb.min.x - hinge.x) + ' mm od zawiasu');
  assert.ok(kb.max.x <= room.w / 2 && kb.min.z >= -room.d / 2, 'komoda w granicach pokoju');
  // słupek (mebel wejściowy) na dawnym miejscu komody — lewa ściana, z=1400
  assert.equal(hall.ry, -90, 'mebel wejściowy frontem do pokoju (ry -90)');
  assert.equal(hall.x, -2050, 'mebel wejściowy na lewej ścianie: x=' + hall.x);
  assert.equal(hall.z, 1370, 'S374: mebel wejściowy na całą szerokość wnęki: z=' + hall.z);
  const hb = unionBox(hall);
  const hallGap = hb.min.x + room.w / 2;
  assert.ok(hallGap >= 0 && hallGap <= 30, 'mebel wejściowy przy ścianie lewej (odstęp ' + Math.round(hallGap) + ' mm)');
});

test('S314 Sypialnia hotelowa: dekoracje komody (książki, kwiaty, lampka, obraz) przeniesione razem z komodą', () => {
  const kb = unionBox(komoda);
  const topY = kb.max.y;
  for (const id of ['oferta-hotelowa', 'galaz-oliwna', 'lampka']) {
    const f = byDec(id).find((d) => d.z > 1500 && d.x > -700 && d.x < 500);
    assert.ok(f, id + ': dekoracja na komodzie przy drzwiach');
    assert.ok(Math.abs(f.y - topY) <= 5, id + ' stoi na blacie komody (y=' + f.y + ', blat=' + Math.round(topY) + ')');
    const b = decBox(f);
    assert.ok(b && !b.isEmpty(), id + ': geometria');
    assert.ok(f.x >= kb.min.x && f.x <= kb.max.x, id + ' w obrysie komody (x=' + f.x + ')');
    assert.ok(b.min.y >= topY - 5 && b.min.y <= topY + 10, id + ' na wysokości blatu');
  }
  // kolejność jak na zrzucie: od lewej (patrząc od pokoju) książki, środek kwiaty, z prawej lampka
  const ksi = byDec('oferta-hotelowa').find((d) => d.z > 1500 && d.x > -700 && d.x < 500);
  const kwi = byDec('galaz-oliwna').find((d) => d.z > 1500 && d.x > -700 && d.x < 500);
  const lam = byDec('lampka').find((d) => d.z > 1500 && d.x > -700 && d.x < 500);
  assert.ok(ksi && kwi && lam && ksi.x > kwi.x && kwi.x > lam.x, 'układ na komodzie: książki–kwiaty–lampka');
  assert.ok(ksi.x - lam.x >= 500, 'dekoracje rozłożone na całej szerokości blatu: ' + Math.round(ksi.x - lam.x) + ' mm');
  // obraz botaniki wisi nad komodą na ścianie frontowej
  const art = byDec('obraz-botanika')[0];
  assert.ok(art, 'obraz botaniki');
  assert.equal(art.ry, 180, 'obraz na ścianie frontowej (ekranem do pokoju)');
  assert.ok(art.z > room.d / 2 - 60, 'obraz na ścianie frontowej: z=' + art.z);
  assert.ok(art.x >= kb.min.x && art.x <= kb.max.x, 'obraz nad komodą (x=' + art.x + ')');
  assert.ok(art.y >= 1200, 'obraz wisi nad komodą: y=' + art.y);
  // gniazdko przeniesione z lewej ściany (było za szafką) nad komodę
  const sock = byDec('gniazdko').find((d) => d.z > room.d / 2 - 60 && d.x > -700 && d.x < 500);
  assert.ok(sock, 'gniazdko na ścianie frontowej nad komodą');
  assert.equal(sock.ry, 180, 'gniazdko na ścianie frontowej (ry 180)');
  assert.ok(sock.y >= 900 && sock.y <= 1100, 'gniazdko na wysokości blatu: y=' + sock.y);
  assert.ok(byDec('gniazdko').every((d) => !(Math.abs(d.x + 2284) < 60 && Math.abs(d.z - 1400) < 80)), 'lewa ściana bez gniazdka za szafką');
});

test('S314 Sypialnia hotelowa: po zamianie komoda i słupek nie kolidują z meblami, dekoracjami ani drzwiami', () => {
  const kb = unionBox(komoda);
  const hb = unionBox(hall);
  // komoda nie przenika biurka (przesuniętego o 220 mm w prawo) ani niczego innego
  const solids = [];
  list.forEach((f) => { if (!f.dec && !f.kitchenRun) furnitureBoxes(f).forEach(({ el, b }) => solids.push({ f, el, b })); });
  const hits = [];
  solids.forEach((a) => solids.forEach((b) => {
    if (a.f === b.f) return;
    if ((a.f === komoda || a.f === hall || b.f === komoda || b.f === hall) && overlap3(a.b, b.b, 1)) {
      hits.push((a.el.name || a.el.type) + ' × ' + (b.el.name || b.el.type));
    }
  }));
  assert.deepEqual([...new Set(hits)].slice(0, 6), [], 'kolizje komody/słupka z meblami: ' + hits.slice(0, 6).join(' | '));
  // dekoracje nie przenikają komody ani słupka (> 20 mm)
  const decHits = [];
  list.filter((f) => f.dec && f.y > 0).forEach((f) => {
    const b = decBox(f);
    if (!b) return;
    if (overlap3(b, kb, 20)) decHits.push(f.dec + ' × komoda');
    if (overlap3(b, hb, 20)) decHits.push(f.dec + ' × słupek');
  });
  assert.deepEqual(decHits, [], 'dekoracje w komodzie/słupku: ' + decHits.join(', '));
  // biurko, krzesło, TV i akcesoria na blacie nadal przy ścianie frontowej i w granicach pokoju
  assert.ok(desk && desk.ry === 180 && desk.x === 1120, 'biurko przesunięte o 220 mm w prawo (x=1120)');
  assert.ok(desk.x - (desk.overrides.width || 1400) / 2 - kb.max.x >= 20, 'komoda mieści się przed biurkiem: ' + Math.round(desk.x - (desk.overrides.width || 1400) / 2 - kb.max.x) + ' mm luzu');
  const db = furnitureBoxes(desk);
  assert.ok(db.length && db.every(({ b }) => inside(b)), 'biurko w pokoju');
  // akcesoria na blacie biurka w jego obrysie
  const deskMinX = desk.x - (desk.overrides.width || 1400) / 2, deskMaxX = desk.x + (desk.overrides.width || 1400) / 2;
  for (const id of ['galaz-oliwna', 'pilot']) {
    const f = id === 'galaz-oliwna' ? byDec(id).find((d) => Math.abs(d.x - 640) < 250) : byDec(id)[0];
    assert.ok(f && f.x > deskMinX + 20 && f.x < deskMaxX - 20, id + ' na blacie biurka (x=' + (f && f.x) + ')');
    assert.ok(f && f.y >= 750, id + ' na wysokości blatu');
  }
  const tv = byDec('telewizor')[0];
  assert.ok(tv && tv.x === desk.x && tv.y >= 900 && tv.ry === 180, 'TV nad biurkiem (x=' + (tv && tv.x) + ')');
  assert.ok(chair && chair.x === desk.x, 'krzesło przy biurku');
  // gniazdko pod biurkiem przesunięte razem z biurkiem
  const deskSock = byDec('gniazdko').find((d) => d.z > room.d / 2 - 60 && d.y < 400);
  assert.ok(deskSock && Math.abs(deskSock.x - desk.x) <= 100, 'gniazdko pod biurkiem (x=' + (deskSock && deskSock.x) + ')');
});
