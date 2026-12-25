import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import { ROOM_KITCHEN_RUN } from '../../public/js/rooms-data.js';
import { windowDims } from '../../public/js/window-types.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { SINK_TYPES, SINK_COLORS, DEFAULT_SINK_TYPE, KITCHEN_SINK, normalizeSinkType, normalizeSinkColor, normalizeSinkDrainSide, sinkCutoutFor } from '../../public/js/sink-types.js';
import { SILL_DEPTH, SILL_OFFSET, SILL_THICK, SILL_PROTRUSION, sillClearanceFor, sillIntersectsBox } from '../../public/js/window-sill.js';

function buildSink(type, extra) {
  const g = new THREE.Group();
  applianceGroup(Object.assign({ appliance: 'sink', width: 560, height: 200, depth: 460, sinkType: type }, extra || {}), g);
  return g;
}
function partCount(g, part) {
  let n = 0;
  g.traverse((o) => { if (o.isMesh && o.userData.sinkPart === part) n++; });
  return n;
}
function partBox(g, part) {
  const box = new THREE.Box3();
  let n = 0;
  g.updateMatrixWorld(true);
  g.traverse((o) => { if (o.isMesh && o.userData.sinkPart === part) { box.expandByObject(o); n++; } });
  return n ? box : null;
}

test('S116: biblioteka zlewów — 6 typów z głęboką misą (≥150 mm), odpływem i przelewem', () => {
  assert.deepEqual(SINK_TYPES.map((t) => t.id), ['bowl', 'bowl15', 'double', 'drainer', 'undermount', 'ceramic']);
  assert.equal(DEFAULT_SINK_TYPE, 'bowl');
  assert.equal(normalizeSinkType('nie-ma'), 'bowl');
  assert.equal(normalizeSinkColor('nie-ma'), 'white');
  assert.equal(normalizeSinkDrainSide('nie-ma'), 'right');
  assert.equal(Object.keys(SINK_COLORS).length, 3);
  for (const t of SINK_TYPES) {
    const g = buildSink(t.id);
    const meta = g.userData.sink;
    assert.ok(meta && meta.type === t.id, t.id + ': metadane zlewu');
    const bb = new THREE.Box3().setFromObject(g);
    assert.ok(bb.min.x >= -280.5 && bb.max.x <= 280.5, t.id + ': szerokość w obrysie 560');
    assert.ok(bb.max.x - bb.min.x >= 540, t.id + ': zlew wykorzystuje szerokość modułu (' + (bb.max.x - bb.min.x).toFixed(0) + ')');
    const bas = partBox(g, 'basin');
    assert.ok(bas, t.id + ': misa');
    assert.ok(bas.min.y <= -150, t.id + ': misa ma głębokość ≥150 mm (dół ' + bas.min.y.toFixed(0) + ')');
    const depth = (t.id === 'undermount' ? 0 : meta.rimH) - bas.min.y;
    assert.ok(depth >= 150, t.id + ': widoczna głębokość misy ≥150 mm (' + depth.toFixed(0) + ')');
    assert.ok(partBox(g, 'faucet'), t.id + ': bateria');
    assert.ok(partBox(g, 'drain'), t.id + ': odpływ');
    assert.ok(partBox(g, 'overflow'), t.id + ': przelew');
    if (t.id === 'undermount') {
      assert.equal(partBox(g, 'rim'), null, 'undermount: bez ramki nablatowej');
      assert.ok(partBox(g, 'deck'), 'undermount: listwa montażowa baterii');
      assert.ok(bb.max.y <= 230, 'undermount: bateria nad blatem');
    } else {
      assert.ok(partBox(g, 'rim'), t.id + ': ramka na blacie');
      assert.ok(bb.max.y >= 200, t.id + ': bateria wystaje nad blat');
    }
    assert.ok(Math.abs(bb.min.z + 230) <= 8 && bb.max.z <= 230 + 1, t.id + ': głębokość w obrysie zlewu (z ' + bb.min.z.toFixed(0) + '..' + bb.max.z.toFixed(0) + ')');
    assert.ok(g.children.length >= 18, t.id + ': geometria (' + g.children.length + ' siatek)');
  }
});

test('S116: typy zlewów różnią się geometrią (1,5- i 2-komorowy, ociekacz, ceramika)', () => {
  const bowl = buildSink('bowl');
  const b15 = buildSink('bowl15');
  const dbl = buildSink('double');
  const dr = buildSink('drainer');
  const cer = buildSink('ceramic');
  // odpływy: 1-komorowy 1, 1,5-komorowy 2, 2-komorowy 2
  assert.equal(partCount(bowl, 'drain'), 2, '1-komorowy: 1 odpływ (pierścień + koszyk)');
  assert.equal(partCount(b15, 'drain'), 4, '1,5-komorowy: 2 odpływy');
  assert.equal(partCount(dbl, 'drain'), 4, '2-komorowy: 2 odpływy');
  assert.equal(partCount(b15, 'overflow'), 2, '1,5-komorowy: przelew w dużej misie');
  assert.equal(partCount(dbl, 'overflow'), 4, '2-komorowy: 2 przelewy');
  // misy: 1,5-komorowy ma drugą, płytszą misę (mniejsza wysokość ścian)
  const bas15 = partBox(b15, 'basin');
  assert.ok(bas15.min.y < -160, '1,5-komorowy: duża misa pełnej głębokości');
  // ociekacz: żebra po stronie el.sinkDrainSide
  const drR = buildSink('drainer', { sinkDrainSide: 'right' });
  const drL = buildSink('drainer', { sinkDrainSide: 'left' });
  const boxR = partBox(drR, 'drainer'), boxL = partBox(drL, 'drainer');
  assert.ok(boxR && boxL && partCount(drR, 'drainer') >= 8, 'ociekacz: taca + żebra');
  assert.ok(boxR.getCenter(new THREE.Vector3()).x > 100, 'ociekacz po prawej (x>100)');
  assert.ok(boxL.getCenter(new THREE.Vector3()).x < -100, 'ociekacz po lewej (x<-100)');
  assert.ok(partCount(drR, 'drainer') === partCount(drL, 'drainer'), 'ociekacz: ta sama liczba elementów po obu stronach');
  // ceramiczny: grubsza ramka, kolory biały/beżowy/grafit
  const white = new THREE.Color(SINK_COLORS.white).getHex();
  let rimHex = null;
  cer.traverse((o) => { if (o.isMesh && o.userData.sinkPart === 'rim' && rimHex == null) rimHex = o.material.color.getHex(); });
  assert.equal(rimHex, white, 'ceramiczny domyślnie biały');
  const cerG = buildSink('ceramic', { sinkColor: 'graphite' });
  let rimHexG = null;
  cerG.traverse((o) => { if (o.isMesh && o.userData.sinkPart === 'rim' && rimHexG == null) rimHexG = o.material.color.getHex(); });
  assert.equal(rimHexG, SINK_COLORS.graphite, 'ceramiczny grafit');
  assert.ok(partBox(cer, 'basin').min.y <= -180, 'ceramiczny: misa głęboka (190 mm)');
});

test('S116: parapet — wspólne stałe i strefa kolizji (sillClearanceFor / sillIntersectsBox)', () => {
  assert.equal(SILL_PROTRUSION, SILL_DEPTH + SILL_OFFSET);
  assert.ok(SILL_PROTRUSION > 0 && SILL_PROTRUSION <= 80, 'parapet wystaje najwyżej ~80 mm od ściany: ' + SILL_PROTRUSION);
  const cl = sillClearanceFor(1000, 859);
  assert.equal(cl.hasSill, true);
  assert.equal(cl.top, 1000);
  assert.equal(cl.bottom, 1000 - SILL_THICK);
  assert.equal(cl.protrusion, SILL_PROTRUSION);
  assert.equal(cl.gapAboveCounter, 1000 - SILL_THICK - 859);
  assert.equal(sillClearanceFor(0, 859).hasSill, false, 'drzwi balkonowe / okno do podłogi: bez parapetu');
  // scene.js korzysta ze wspólnych stałych (brak twardych 170 mm)
  const sceneSrc = fs.readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
  assert.ok(/from '\.\/window-sill\.js'/.test(sceneSrc), 'scene.js importuje window-sill.js');
  assert.ok(/SILL_DEPTH/.test(sceneSrc) && /SILL_OFFSET/.test(sceneSrc) && /SILL_THICK/.test(sceneSrc), 'scene.js używa stałych parapetu');
  assert.ok(!/sillDepth = 170/.test(sceneSrc), 'brak starej twardej głębokości parapetu 170 mm');
  // bryła w strefie parapetu (z 10..70 od ściany, y 972..1000) jest wykrywana; przed parapetem — nie
  const inSill = new THREE.Box3(new THREE.Vector3(-1250, 950, -1745), new THREE.Vector3(-1210, 1005, -1700));
  assert.equal(sillIntersectsBox(inSill, { wallAxis: 'back', wallPos: -1750, sillY: 1000 }), true);
  const inFront = new THREE.Box3(new THREE.Vector3(-1250, 950, -1670), new THREE.Vector3(-1210, 1005, -1600));
  assert.equal(sillIntersectsBox(inFront, { wallAxis: 'back', wallPos: -1750, sillY: 1000 }), false);
  const lowBox = new THREE.Box3(new THREE.Vector3(-1250, 860, -1745), new THREE.Vector3(-1210, 900, -1700));
  assert.equal(sillIntersectsBox(lowBox, { wallAxis: 'back', wallPos: -1750, sillY: 1000 }), false, 'poniżej parapetu brak kolizji');
});

test('S116: kuchnia z oknem nad zlewem — bateria i zlew przed parapetem (każdy typ zlewu)', () => {
  const W = 4000, D = 3500;
  const opening = { type: 'window', wall: 'back', pos: 0.315, w: 1200 }; // okno Kuchni; domyślny typ double → sill 1000
  const wd = windowDims(opening);
  const wallFaceZ = -D / 2; // lico tylnej ściany
  const winCx = (opening.pos - 0.5) * W;
  const winX0 = winCx - wd.w / 2, winX1 = winCx + wd.w / 2;
  const cl = sillClearanceFor(wd.sill, 859);
  for (const t of SINK_TYPES) {
    store.setState(store.emptyState('S116 ' + t.id));
    store.setRoom({ width: W, height: 2500, depth: D });
    store.setOpenings([Object.assign({}, opening)]);
    const run = JSON.parse(JSON.stringify(ROOM_KITCHEN_RUN['Kuchnia']));
    const item = run.items.find((i) => i.id === 'k-ex-sink');
    item.sinkType = t.id;
    item.sinkColor = 'white';
    kitchen.setKitchenRun(run);
    kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
    const grp = store.state.groups.find((g) => g.kitchenItemId === 'k-ex-sink' && g.kitchenPart === 'agd-sink');
    assert.ok(grp, t.id + ': grupa zlewu w projekcie');
    const el = store.state.elements.find((e) => e.groupId === grp.id && e.appliance === 'sink');
    assert.ok(el, t.id + ': element zlewu');
    assert.equal(el.sinkType, t.id, t.id + ': typ zlewu przeniesiony z kreatora');
    assert.equal(el.appliance, 'sink');
    assert.ok(Math.abs(el.width - KITCHEN_SINK.width) < 1, t.id + ': szerokość zlewu 560');
    assert.ok(Math.abs(el.depth - KITCHEN_SINK.depth) < 1, t.id + ': głębokość zlewu 460');
    // blat ma wycięcie pod zlew mniejsze od zlewu (ramka zakrywa krawędź, S152) i wyśrodkowane pod zlewem
    const top = store.state.elements.find((e) => e.isCountertop && Array.isArray(e.cutouts));
    assert.ok(top, t.id + ': blat z wycięciami');
    const cut = top.cutouts.find((c) => c.type === 'sink');
    assert.ok(cut, t.id + ': wycięcie pod zlew');
    const expCut = sinkCutoutFor(t.id, KITCHEN_SINK.width, KITCHEN_SINK.depth);
    assert.equal(cut.w, expCut.w);
    assert.equal(cut.d, expCut.d);
    assert.ok(cut.w < KITCHEN_SINK.width && cut.d < KITCHEN_SINK.depth, t.id + ': wycięcie mniejsze od zlewu');
    assert.equal(cut.front, kitchen.TOP_DEPTH / 2 - KITCHEN_SINK.zOffset - expCut.d / 2);
    // zlew w blacie w całości przed parapetem okna
    const sinkCenterFromWall = el.transform.z - wallFaceZ;
    assert.ok(sinkCenterFromWall > SILL_PROTRUSION + KITCHEN_SINK.depth / 2, t.id + ': zlew przed parapetem (' + sinkCenterFromWall.toFixed(0) + ' mm od ściany)');
    // geometria w układzie świata (tylna ściana → brak obrotu)
    const g = new THREE.Group();
    applianceGroup(el, g);
    g.position.set(el.transform.x, el.transform.y, el.transform.z);
    g.updateMatrixWorld(true);
    const worldOf = (part) => {
      const bb = new THREE.Box3();
      let n = 0;
      g.traverse((o) => { if (o.isMesh && o.userData.sinkPart === part) { bb.expandByObject(o); n++; } });
      return n ? bb : null;
    };
    const faucet = worldOf('faucet');
    assert.ok(faucet, t.id + ': bateria w geometrii');
    const faucetRel = faucet.clone().translate(new THREE.Vector3(0, 0, -wallFaceZ));
    // bateria faktycznie jest pod oknem (x w świetle okna) i na wysokości parapetu...
    assert.ok(faucet.max.x > winX0 && faucet.min.x < winX1, t.id + ': bateria w świetle okna (test ma sens)');
    assert.ok(faucet.max.y > cl.bottom && faucet.min.y < cl.top, t.id + ': bateria na wysokości parapetu (test ma sens)');
    // ...ale cała PRZED parapetem (z > SILL_PROTRUSION), więc nie przechodzi przez parapet
    assert.ok(faucetRel.min.z > SILL_PROTRUSION + 20, t.id + ': bateria przed parapetem (z=' + faucetRel.min.z.toFixed(0) + ' > ' + SILL_PROTRUSION + ')');
    assert.equal(sillIntersectsBox(faucetRel, { wallAxis: 'back', wallPos: 0, sillY: wd.sill, counterTop: 859, spanMin: winX0, spanMax: winX1 }), false, t.id + ': brak kolizji baterii z parapetem');
    const all = new THREE.Box3().setFromObject(g).translate(new THREE.Vector3(0, 0, -wallFaceZ));
    assert.equal(sillIntersectsBox(all, { wallAxis: 'back', wallPos: 0, sillY: wd.sill, counterTop: 859, spanMin: winX0, spanMax: winX1 }), false, t.id + ': cały zlew poza parapetem');
    // misa nadal głęboka (pod blatem)
    assert.ok(windowDims(opening).sill > 900);
  }
});
