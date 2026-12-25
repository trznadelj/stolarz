// S173: mimośród Minifix 15 — śruba w LICU A, tunel Ø8×34 w KRAWĘDZI B, kieszeń Ø15 w LICU B 34 mm od krawędzi.
// Układ „I S I / O": w licu płyty A trzy otwory w jednej linii — kołek (I), śruba (S), kołek (I), śruba pośrodku,
// kołki symetrycznie ±30 mm; tarcza (O) dokładnie pod środkowym S — na tej samej osi co śruba/tunel,
// 34 mm od krawędzi (koniec tunelu), w licu płyty B od wewnątrz szafki.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as drilling from '../../public/js/drilling.js';
import * as connectors from '../../public/js/connectors.js';
import * as bom from '../../public/js/bom.js';
import { resetStore } from './helpers.mjs';

const CONFIGS = [
  { name: 'szafka 600×720×560 topOverlap=top', tpl: 'szafka', params: { width: 600, height: 720, depth: 560, topOverlap: 'top' } },
  { name: 'szafka 600×720×560 topOverlap=sides', tpl: 'szafka', params: { width: 600, height: 720, depth: 560, topOverlap: 'sides' } },
  { name: 'komoda 1000×800×420 topOverlap=sides', tpl: 'komoda', params: { width: 1000, height: 800, depth: 420, connectionTop: 'eccentric', connectionBottom: 'eccentric' } },
  { name: 'komoda 1000×800×420 topOverlap=top', tpl: 'komoda', params: { width: 1000, height: 800, depth: 420, topOverlap: 'top', connectionTop: 'eccentric', connectionBottom: 'eccentric' } },
];

function qOf(el) { return new THREE.Quaternion().setFromEuler(new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ')); }
function pOf(el) { return new THREE.Vector3(el.transform.x || 0, el.transform.y || 0, el.transform.z || 0); }
function interiorCenter(els, p) {
  const same = els.filter((e) => e.type === 'panel' && e.groupId && p.groupId && e.groupId === p.groupId);
  const list = same.length ? same : els.filter((e) => e.type === 'panel');
  const c = new THREE.Vector3();
  list.forEach((e) => c.add(pOf(e)));
  return c.multiplyScalar(1 / Math.max(1, list.length));
}
function build(cfg) {
  resetStore(store);
  templates.applyTemplate(cfg.tpl, Object.assign({ shelfCount: 0, doors: 0, drawers: 0 }, cfg.params));
  return store.state.elements;
}

for (const cfg of CONFIGS) {
  test(`S173: ${cfg.name} — tunel Ø8×34 w krawędzi B, Ø5×12 w licu A (I S I), kieszeń Ø15 34 mm od krawędzi na osi tunelu (O pod S), od wnętrza`, () => {
    const els = build(cfg);
    const eccs = els.filter((e) => e.type === 'eccentric');
    assert.ok(eccs.length >= 2);
    const panels = els.filter((e) => e.type === 'panel');
    const spec = connectors.connectorSpec({ type: 'eccentric', variant: 'ecc-15-34' });
    assert.equal(spec.camDist, 34);
    assert.equal(spec.tunnelDia, 8);
    assert.equal(spec.tunnelDepth, 34);
    assert.equal(spec.faceDia, 5);
    assert.equal(spec.faceDepth, 12);

    for (const c of eccs) {
      const Cpos = pOf(c), Cq = qOf(c);
      const screw = new THREE.Vector3(0, 0, 1).applyQuaternion(Cq).normalize();
      let A = null, B = null;
      for (const p of panels) {
        const hs = drilling.connectorHolesForPanel(p, els).filter((h) => h.connId === c.id);
        if (!hs.length) continue;
        const Pq = qOf(p), Ppos = pOf(p);
        const faceN = (h) => new THREE.Vector3(0, 0, h.face || 1).applyQuaternion(Pq).normalize();
        if (hs.some((h) => h.type === 'eccentric' && h.kind === 'face')) A = { p, hs, Pq, Ppos, faceN };
        if (hs.some((h) => h.kind === 'tunnel')) B = { p, hs, Pq, Ppos, faceN };
      }
      assert.ok(A, 'płyta A (śruba w licu)');
      assert.ok(B, 'płyta B (tunel w krawędzi + kieszeń w licu)');
      assert.notEqual(A.p.id, B.p.id);

      // płyta A: I S I — Ø5×12 pośrodku + 2× Ø8×12,5 symetrycznie ±30 mm w jednej linii (S176)
      const aScrew = A.hs.filter((h) => h.type === 'eccentric');
      const aDowels = A.hs.filter((h) => h.type === 'dowel');
      assert.equal(aScrew.length, 1);
      assert.equal(aDowels.length, 2);
      assert.ok(A.hs.every((h) => h.kind === 'face'), 'płyta A: wszystkie otwory w licu');
      assert.ok(A.hs.every((h) => h.type !== 'eccentric' || h.kind === 'face'), 'płyta A: brak otworów w krawędzi');
      const s = aScrew[0];
      assert.equal(s.dia, 5); assert.equal(s.depth, 12);
      const d1 = aDowels[0].center, d2 = aDowels[1].center;
      const v1 = [d1[0] - s.center[0], d1[1] - s.center[1]];
      const v2 = [d2[0] - s.center[0], d2[1] - s.center[1]];
      assert.ok(Math.abs(v1[0] * v2[1] - v1[1] * v2[0]) < 1e-6, 'I S I: kołki i śruba w jednej linii');
      assert.ok(Math.abs(Math.hypot(v1[0], v1[1]) - 30) < 1e-6 && Math.abs(Math.hypot(v2[0], v2[1]) - 30) < 1e-6, 'kołki ±30 mm od śruby');
      assert.ok(v1[0] * v2[0] + v1[1] * v2[1] < 0, 'kołki po przeciwnych stronach śruby (śruba pośrodku)');
      for (const d of aDowels) { assert.equal(d.dia, 8); assert.equal(d.depth, 12.5); assert.equal(d.face, s.face); }

      // płyta B: tunel Ø8×34 w krawędzi + 2× Ø8 w krawędzi; kieszeń Ø15×14 w licu 34 mm od krawędzi na osi tunelu
      const tunnel = B.hs.filter((h) => h.kind === 'tunnel');
      const cam = B.hs.filter((h) => h.kind === 'cam');
      const bDowels = B.hs.filter((h) => h.type === 'dowel');
      assert.equal(tunnel.length, 1); assert.equal(cam.length, 1); assert.equal(bDowels.length, 2);
      const t = tunnel[0], k = cam[0];
      assert.equal(t.dia, 8); assert.equal(t.depth, 34);
      assert.equal(k.dia, 15); assert.equal(k.depth, 14);
      assert.ok(bDowels.every((h) => h.kind === 'edge' && h.dia === 8 && h.depth === 12.5));
      assert.ok(B.hs.every((h) => h.type !== 'eccentric' || h.kind === 'tunnel' || h.kind === 'cam'), 'brak Ø8 w licu B przy śrubie');
      // tunel w krawędzi
      const w = B.p.width, h = B.p.height;
      const t0 = [t.center[0] - t.dir[0] * t.depth / 2, t.center[1] - t.dir[1] * t.depth / 2, 0];
      const edgeDist = (pt, edge) => edge === 'top' ? h / 2 - pt[1] : edge === 'bottom' ? pt[1] + h / 2 : edge === 'left' ? pt[0] + w / 2 : w / 2 - pt[0];
      assert.ok(Math.abs(edgeDist(t0, t.edge)) < 0.01, 'tunel zaczyna się na krawędzi B (' + t.edge + ')');
      // 34 mm od krawędzi, na osi tunelu (koniec tunelu = środek kieszeni)
      assert.ok(Math.abs(edgeDist(k.center, t.edge) - 34) < 0.01, 'kieszeń 34 mm od krawędzi (koniec tunelu): ' + JSON.stringify(k));
      const tEnd = [t.center[0] + t.dir[0] * t.depth / 2, t.center[1] + t.dir[1] * t.depth / 2];
      assert.ok(Math.hypot(tEnd[0] - k.center[0], tEnd[1] - k.center[1]) < 1e-6, 'środek kieszeni dokładnie na osi tunelu (O pod S)');
      // oś kieszeni prostopadła do lica B = prostopadła do osi śruby
      const camAxisW = new THREE.Vector3(0, 0, 1).applyQuaternion(B.Pq).normalize();
      assert.ok(Math.abs(camAxisW.dot(screw)) < 1e-6, 'oś kieszeni ⊥ oś śruby');
      // kieszeń/tarcza od strony wnętrza
      const toCenter = interiorCenter(els, B.p).sub(B.Ppos);
      assert.ok(B.faceN(k).dot(toCenter) > 0, 'kieszeń Ø15 w licu B od strony wewnętrznej');
      // kołki B w krawędzi na tej samej osi co kołki A w licu (wskaźnik 3D: wektor między środkami ∥ osi śruby)
      const PqA = A.Pq, PposA = A.Ppos, PqB = B.Pq, PposB = B.Ppos;
      for (const db of bDowels) {
        const wb = new THREE.Vector3(db.center[0], db.center[1], db.center[2]).applyQuaternion(PqB).add(PposB);
        const best = aDowels.map((da) => {
          const wa = new THREE.Vector3(da.center[0], da.center[1], da.center[2]).applyQuaternion(PqA).add(PposA);
          const dd = wa.clone().sub(wb);
          return dd.sub(screw.clone().multiplyScalar(dd.dot(screw))).length();
        }).sort((u, v) => u - v)[0];
        assert.ok(best < 0.05, 'kołek krawędzi B na osi kołka lica A');
      }
      // brak starych otworów: Ø8 w licu B przy śrubie, tunel Ø8×34 w krawędzi A
      assert.ok(!A.hs.some((h) => h.type === 'eccentric' && h.dia === 8), 'brak Ø8 w licu A przy śrubie');
      assert.ok(!A.hs.some((h) => h.kind === 'edge' && h.dia === 8 && h.depth === 34), 'brak tunelu Ø8×34 w krawędzi A');
      assert.ok(!B.hs.some((h) => h.type === 'eccentric' && h.kind === 'face' && h.dia === 8), 'brak Ø8 w licu B przy śrubie');
    }
    // 2 kołki na mimośród w BOM
    const b = bom.computeBOM();
    assert.equal(b.hardware.dowel, 2 * b.hardware.eccentric);
  });
}

test('S173: mapa wierceń szafki — I S I w licu A (kołek-śruba-kołek w jednej linii) i O pod S 34 mm od krawędzi (PL/EN, stare typy usunięte)', () => {
  // topOverlap='top': A = wierzch (lico = spód), B = bok (krawędź górna + wewnętrzne lico)
  resetStore(store);
  templates.applyTemplate('szafka', { width: 600, height: 720, depth: 560, topOverlap: 'top', shelfCount: 0, doors: 0, drawers: 0 });
  const els = store.state.elements;
  const top = els.find((e) => e.type === 'panel' && /^Wierzch$/i.test(e.name));
  const side = els.find((e) => e.type === 'panel' && /^Bok lewy$/i.test(e.name));
  const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
  const topH = dm[top.id].whole;
  const faces = topH.filter((h) => h.type === 'eccentric-face');
  const dowels = topH.filter((h) => h.type === 'dowel');
  assert.equal(faces.length, 4);
  assert.equal(dowels.length, 8);
  for (const f of faces) {
    assert.equal(f.dia, 5); assert.equal(f.depth, 12); assert.equal(f.side, 'face');
    // w licu wierzchu śruba 9 mm od bocznej krawędzi (środek grubości boku)
    assert.ok(Math.abs(Math.min(f.x, top.width - f.x) - top.thickness / 2) < 0.11, 'śruba w licu A w osi złącza');
    const sameX = dowels.filter((d) => d.side === 'face' && Math.abs(d.x - f.x) < 0.01 && Math.abs(d.y - f.y) <= 30.5).sort((a, b) => a.y - b.y);
    assert.equal(sameX.length, 2, 'I S I: dokładnie 2 kołki przy śrubie w tej samej linii');
    assert.ok(Math.abs(sameX[0].y - (f.y - 30)) < 0.11 && Math.abs(sameX[1].y - (f.y + 30)) < 0.11, 'kołki symetrycznie ±30 mm: ' + JSON.stringify(sameX));
    assert.ok(sameX[0].y < f.y && f.y < sameX[1].y, 'śruba pośrodku (I S I)');
  }
  const sideH = dm[side.id].whole;
  const tunnels = sideH.filter((h) => h.type === 'eccentric-tunnel');
  const cams = sideH.filter((h) => h.type === 'eccentric-cam');
  assert.equal(tunnels.length, 2);
  assert.equal(cams.length, 2);
  for (const c of cams) {
    assert.equal(c.dia, 15); assert.equal(c.depth, 14); assert.equal(c.side, 'face');
    assert.ok(Math.abs(side.height - c.y - 34) < 0.11, 'kieszeń dokładnie 34 mm od górnej krawędzi boku');
    assert.ok(tunnels.some((t) => t.edge === 'top' && Math.abs(t.x - c.x) < 0.01 && t.dia === 8 && t.depth === 34), 'tunel Ø8×34 w krawędzi na osi kieszeni (O pod S)');
  }
  assert.ok(!sideH.some((h) => h.type === 'eccentric-clear' || h.type === 'eccentric-bolt'));
  assert.ok(!topH.some((h) => h.type === 'eccentric-cam' || h.type === 'eccentric-tunnel' || h.type === 'eccentric-clear' || h.type === 'eccentric-bolt'));
  // topOverlap='sides': A = bok (I S I w licu wewnętrznym), B = wierzch (tunel w bocznej krawędzi + kieszeń w spodzie 34 mm od krawędzi)
  resetStore(store);
  templates.applyTemplate('szafka', { width: 600, height: 720, depth: 560, topOverlap: 'sides', shelfCount: 0, doors: 0, drawers: 0 });
  const els2 = store.state.elements;
  const top2 = els2.find((e) => e.type === 'panel' && /^Wierzch$/i.test(e.name));
  const side2 = els2.find((e) => e.type === 'panel' && /^Bok lewy$/i.test(e.name));
  const dm2 = drilling.computeDrilling(els2, null, { groups: store.state.groups });
  const sH = dm2[side2.id].whole;
  const sFaces = sH.filter((h) => h.type === 'eccentric-face');
  const sDowels = sH.filter((h) => h.type === 'dowel');
  assert.equal(sFaces.length, 2);
  for (const f of sFaces) {
    assert.equal(f.dia, 5); assert.equal(f.depth, 12);
    assert.ok(Math.abs(Math.min(f.y, side2.height - f.y) - side2.thickness / 2) < 0.11, 'śruba 9 mm od górnej/dolnej krawędzi boku (środek grubości wierzchu)');
    const pair = sDowels.filter((d) => Math.abs(d.x - f.x) <= 30.5 && Math.abs(d.y - f.y) < 0.01).sort((a, b) => a.x - b.x);
    assert.equal(pair.length, 2, 'I S I: 2 kołki po bokach śruby w licu boku');
    assert.ok(Math.abs(pair[0].x - (f.x - 30)) < 0.11 && Math.abs(pair[1].x - (f.x + 30)) < 0.11, 'kołki ±30 mm');
  }
  const tH = dm2[top2.id].whole;
  const tTunnels = tH.filter((h) => h.type === 'eccentric-tunnel');
  const tCams = tH.filter((h) => h.type === 'eccentric-cam');
  assert.equal(tTunnels.length, 4);
  assert.equal(tCams.length, 4);
  for (const c of tCams) {
    assert.ok(Math.abs(Math.min(c.x, top2.width - c.x) - 34) < 0.11, 'kieszeń 34 mm od bocznej krawędzi wierzchu');
    assert.ok(tTunnels.some((t) => Math.abs(t.y - c.y) < 0.01 && (t.edge === 'left' || t.edge === 'right') && t.dia === 8 && t.depth === 34), 'tunel w bocznej krawędzi na osi kieszeni');
  }
  // etykiety i brak starych typów
  assert.ok(drilling.holeTypeLabel('eccentric-face', 'pl').includes('Ø5×12') && /licu/.test(drilling.holeTypeLabel('eccentric-face', 'pl')));
  assert.ok(drilling.holeTypeLabel('eccentric-tunnel', 'pl').includes('Ø8×34') && /krawędzi/.test(drilling.holeTypeLabel('eccentric-tunnel', 'pl')));
  assert.ok(drilling.holeTypeLabel('eccentric-cam', 'pl').includes('Ø15'));
  assert.ok(drilling.holeTypeLabel('eccentric-tunnel', 'en').includes('Ø8×34'));
  assert.equal(drilling.holeTypeLabel('eccentric-clear', 'pl'), 'eccentric-clear');
  assert.equal(drilling.holeTypeLabel('eccentric-bolt', 'pl'), 'eccentric-bolt');
});

test('S173: 3D — śruba w licu A (Z), tarcza płasko w kieszeni w licu B (oś X) 34 mm od krawędzi i dokładnie pod śrubą, krzyżak od wnętrza, 2 kołki w osi', async () => {
  const sc = await import('../../public/js/scene.js');
  for (const cfg of CONFIGS.slice(0, 2)) {
    resetStore(store);
    templates.applyTemplate(cfg.tpl, Object.assign({ shelfCount: 0, doors: 0, drawers: 0 }, cfg.params));
    const els = store.state.elements;
    for (const ecc of els.filter((e) => e.type === 'eccentric')) {
      const g = sc.elementGroup(ecc);
      g.updateMatrixWorld(true);
      const meshes = [];
      g.traverse((o) => { if (o.isMesh) meshes.push(o); });
      const axisOf = (m) => new THREE.Vector3(0, 1, 0).applyQuaternion(m.quaternion).normalize();
      const cyl = meshes.filter((m) => m.geometry.type === 'CylinderGeometry');
      const cam = cyl.find((m) => Math.abs((m.geometry.parameters.radiusTop || 0) - 7.35) < 0.05);
      const thread = cyl.find((m) => Math.abs((m.geometry.parameters.radiusTop || 0) - 2.5) < 0.05);
      const tunnel = cyl.find((m) => Math.abs((m.geometry.parameters.radiusTop || 0) - 4) < 0.05 && Math.abs((m.geometry.parameters.height || 0) - 34) < 0.05);
      const dowels = meshes.filter((m) => m.userData.isDowel);
      assert.ok(cam && thread && tunnel, 'tarcza, śruba i tunel w 3D');
      assert.equal(dowels.length, 2);
      assert.ok(Math.abs(axisOf(thread).z) > 0.99, 'śruba w osi Z');
      assert.ok(Math.abs(axisOf(tunnel).z) > 0.99, 'tunel w osi Z (ta sama co śruba)');
      assert.ok(Math.abs(axisOf(cam).x) > 0.99, 'tarcza w osi X (prostopadła do śruby)');
      assert.ok(Math.abs(cam.position.z + 34) < 0.01, 'tarcza 34 mm od krawędzi (pod śrubą)');
      assert.ok(Math.abs(cam.position.y) < 1e-6, 'tarcza bez przesunięcia bocznego');
      assert.ok(Math.abs(thread.position.z - 6) < 0.01, 'gwint śruby w licu A (z=+6)');
      assert.ok(Math.abs(tunnel.position.z + 17) < 0.01, 'tunel w krawędzi B (z=-17)');
      for (const d of dowels) {
        assert.ok(Math.abs(axisOf(d).z) > 0.99, 'kołek równoległy do śruby');
        assert.ok(Math.abs(Math.abs(d.position.y) - 30) < 0.01, 'kołki ±30 mm (I S I)');
        assert.ok(Math.abs(d.position.x) < 1e-6 && Math.abs(d.position.z) < 1e-6, 'kołki w osi śruby/tunelu');
      }
      const cross = meshes.filter((m) => m.geometry.type === 'BoxGeometry' && Math.abs(m.position.z + 34) < 0.01 && m.position.x > 9);
      assert.equal(cross.length, 2, 'krzyżak tarczy widoczny od wnętrza (na licu B, x>t/2)');
    }
  }
});
