// S172/S173: mimośród Minifix 15 — geometria osi (twarde wymagania po korekcie S173).
// (1) oś śruby == oś kołków == oś tunelu (wektorowo, tolerancja 0°); oś kieszeni ⊥ oś śruby;
// (2) płyta A (lico bez tunelu): wszystkie otwory w LICU (Ø5×12 + 2× Ø8 na kołki);
//     płyta B (krawędź): tunel Ø8×34 + 2× Ø8 w KRAWĘDZI, kieszeń Ø15×14 w LICU (34 mm od krawędzi, na osi tunelu);
// (3) brak starych otworów (Ø8 w licu A przy śrubie, tunel w krawędzi A, typy eccentric-clear/eccentric-bolt);
// (4) kieszeń Ø15 w licu B po stronie wewnętrznej (faceSign wskazuje wnętrze), tarcza od wnętrza;
// (5) kołki 2× na mimośród w BOM.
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

function qOf(el) {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ'));
}
function pOf(el) { return new THREE.Vector3(el.transform.x || 0, el.transform.y || 0, el.transform.z || 0); }
function v3(a) { return new THREE.Vector3(a[0], a[1], a[2]); }
function interiorCenter(els, p) {
  const same = els.filter((e) => e.type === 'panel' && e.groupId && p.groupId && e.groupId === p.groupId);
  const list = same.length ? same : els.filter((e) => e.type === 'panel');
  const c = new THREE.Vector3();
  list.forEach((e) => c.add(pOf(e)));
  return c.multiplyScalar(1 / Math.max(1, list.length));
}
function parallel(a, b) { return a.clone().cross(b).length() < 1e-5; }

for (const cfg of CONFIGS) {
  test(`S172/S173: ${cfg.name} — osie, lico A vs krawędź/tico B, kieszeń od wnętrza, 2 kołki w BOM`, () => {
    resetStore(store);
    templates.applyTemplate(cfg.tpl, Object.assign({ shelfCount: 0, doors: 0, drawers: 0 }, cfg.params));
    const els = store.state.elements;
    const eccs = els.filter((e) => e.type === 'eccentric');
    assert.ok(eccs.length >= 2, 'mimośrody w narożnikach: ' + eccs.length);
    const panels = els.filter((e) => e.type === 'panel');
    const spec = connectors.connectorSpec({ type: 'eccentric', variant: 'ecc-15-34' });
    const holesByPanel = new Map();
    panels.forEach((p) => holesByPanel.set(p.id, drilling.connectorHolesForPanel(p, els).filter((h) => h.connId)));

    for (const c of eccs) {
      const Cpos = pOf(c), Cq = qOf(c);
      const screw = new THREE.Vector3(0, 0, 1).applyQuaternion(Cq).normalize();
      const groups = [];
      for (const p of panels) {
        const hs = (holesByPanel.get(p.id) || []).filter((h) => h.connId === c.id);
        if (!hs.length) continue;
        const Pq = qOf(p), Ppos = pOf(p);
        const list = hs.map((h) => {
          const dirW = v3(h.dir).applyQuaternion(Pq).normalize();
          const cw = v3(h.center).applyQuaternion(Pq).add(Ppos);
          return { p, h, dirW, cw, Pq, Ppos };
        });
        groups.push(list);
      }
      assert.equal(groups.length, 2, 'dokładnie 2 płyty na łącznik (A i B)');
      const gA = groups.find((g) => g.some((x) => x.h.type === 'eccentric' && x.h.kind === 'face'));
      const gB = groups.find((g) => g.some((x) => x.h.kind === 'tunnel' || x.h.kind === 'cam'));
      assert.ok(gA, 'płyta A: Ø5×12 w licu');
      assert.ok(gB, 'płyta B: tunel w krawędzi + kieszeń w licu');
      assert.notEqual(gA[0].p.id, gB[0].p.id, 'A i B to różne płyty');

      // (1) wszystkie osie równoległe do osi śruby (śruba, kołki, tunel) — kieszeń prostopadła
      for (const x of gA) {
        assert.ok(parallel(x.dirW, screw), 'oś otworu A równoległa do śruby');
        assert.ok(x.h.kind === 'face', 'płyta A: tylko otwory w licu');
      }
      for (const x of gB) {
        if (x.h.kind === 'cam') {
          assert.equal(Math.abs(x.dirW.dot(screw)) < 1e-6, true, 'oś kieszeni ⊥ oś śruby');
        } else {
          assert.ok(parallel(x.dirW, screw), `oś ${x.h.type}/${x.h.kind} równoległa do śruby`);
          assert.ok(x.h.kind === 'tunnel' || x.h.kind === 'edge', 'płyta B: tunel/kołki w krawędzi');
          assert.ok(x.h.edge, 'płyta B: otwór w krawędzi ma nazwaną krawędź');
        }
      }

      // płyta A: Ø5×12 + 2× Ø8×12,5 w licu (i nic więcej; S176)
      const aScrew = gA.filter((x) => x.h.type === 'eccentric');
      const aDowels = gA.filter((x) => x.h.type === 'dowel');
      assert.equal(aScrew.length, 1); assert.equal(aDowels.length, 2);
      assert.equal(aScrew[0].h.dia, 5); assert.equal(aScrew[0].h.depth, 12);
      for (const d of aDowels) { assert.equal(d.h.dia, 8); assert.equal(d.h.depth, 12.5); }
      assert.ok(gA.every((x) => x.h.kind === 'face'), 'płyta A: brak otworu Ø8 w licu przy śrubie');
      assert.ok(!gA.some((x) => x.h.kind === 'edge'), 'płyta A: brak tunelu w krawędzi');
      // (3) brak Ø8×34 w krawędzi A
      assert.ok(!gA.some((x) => x.h.dia === 8 && x.h.depth === 34));

      // płyta B: tunel Ø8×34 + kieszeń Ø15×14 + 2× Ø8×12,5 w krawędzi
      const bTunnel = gB.filter((x) => x.h.type === 'eccentric' && x.h.kind === 'tunnel');
      const bCam = gB.filter((x) => x.h.kind === 'cam');
      const bDowels = gB.filter((x) => x.h.type === 'dowel');
      assert.equal(bTunnel.length, 1, 'tunel Ø8×34 w krawędzi B');
      assert.equal(bCam.length, 1, 'kieszeń Ø15 w licu B');
      assert.equal(bDowels.length, 2, '2 kołki Ø8 w krawędzi B');
      assert.equal(bTunnel[0].h.dia, 8); assert.equal(bTunnel[0].h.depth, 34);
      assert.equal(bCam[0].h.dia, 15); assert.equal(bCam[0].h.depth, 14);
      for (const d of bDowels) { assert.equal(d.h.kind, 'edge'); assert.equal(d.h.dia, 8); assert.equal(d.h.depth, 12.5); }
      assert.ok(!gB.some((x) => x.h.kind === 'clear'), 'brak typu clear');
      assert.ok(!gB.some((x) => x.h.type === 'eccentric' && x.h.kind === 'face'), 'brak Ø8 w licu B przy śrubie');
      assert.ok(!gB.some((x) => x.h.kind === 'face' && x.h.type === 'dowel'), 'kołki B w krawędzi, nie w licu');

      // tunel: początek na krawędzi płyty B; koniec (34 mm) = oś kieszeni (środek kieszeni w xy)
      const pB = gB[0].p;
      const tH = bTunnel[0].h;
      const start = [tH.center[0] - tH.dir[0] * tH.depth / 2, tH.center[1] - tH.dir[1] * tH.depth / 2];
      const w = pB.width, h = pB.height;
      const onEdge = (tH.edge === 'top' && Math.abs(start[1] - h / 2) < 0.01)
        || (tH.edge === 'bottom' && Math.abs(start[1] + h / 2) < 0.01)
        || (tH.edge === 'left' && Math.abs(start[0] + w / 2) < 0.01)
        || (tH.edge === 'right' && Math.abs(start[0] - w / 2) < 0.01);
      assert.ok(onEdge, 'tunel zaczyna się na krawędzi płyty B: ' + JSON.stringify(tH));
      const end = [start[0] + tH.dir[0] * tH.depth, start[1] + tH.dir[1] * tH.depth];
      assert.ok(Math.hypot(end[0] - bCam[0].h.center[0], end[1] - bCam[0].h.center[1]) < 1e-6, 'kieszeń dokładnie na końcu tunelu (34 mm od krawędzi, bez przesunięcia bocznego)');
      // (4) kieszeń w licu B od wnętrza
      const faceN = new THREE.Vector3(0, 0, bCam[0].h.face).applyQuaternion(gB[0].Pq).normalize();
      const toCenter = interiorCenter(els, pB).sub(gB[0].Ppos);
      assert.ok(faceN.dot(toCenter) > 0, 'kieszeń Ø15 w licu B od strony wewnętrznej');
      // kołki B na jednej osi z kołkami A (wektor środków równoległy do osi śruby)
      for (const db of bDowels) {
        const best = aDowels.map((x) => { const d = x.cw.clone().sub(db.cw); return d.sub(screw.clone().multiplyScalar(d.dot(screw))).length(); }).sort((u, v) => u - v)[0];
        assert.ok(best < 0.05, 'kołek krawędzi B współosiowy z kołkiem lica A (odchyłka ' + best.toFixed(3) + ' mm)');
      }
      // mapa wierceń płyty B: brak starych typów
      const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
      const bMap = dm[pB.id].whole.filter((h) => /^eccentric/.test(h.type));
      assert.ok(bMap.every((h) => h.type !== 'eccentric-clear' && h.type !== 'eccentric-bolt'), 'brak starych typów');
      assert.ok(bMap.some((h) => h.type === 'eccentric-tunnel' && h.side === 'edge' && h.dia === 8 && h.depth === 34));
      assert.ok(bMap.some((h) => h.type === 'eccentric-cam' && h.side === 'face' && h.dia === 15 && h.depth === 14));
      const aMap = dm[gA[0].p.id].whole.filter((h) => /^eccentric/.test(h.type));
      assert.ok(aMap.every((h) => h.type === 'eccentric-face'), 'płyta A: tylko eccentric-face (Ø5×12 w licu)');
    }

    assert.equal(drilling.holeTypeLabel('eccentric-clear', 'pl'), 'eccentric-clear', 'brak etykiety typu eccentric-clear');
    assert.equal(drilling.holeTypeLabel('eccentric-bolt', 'pl'), 'eccentric-bolt', 'brak etykiety typu eccentric-bolt');
    assert.ok(drilling.holeTypeLabel('eccentric-tunnel', 'pl').includes('Ø8×34'));
    assert.ok(drilling.holeTypeLabel('eccentric-face', 'pl').includes('Ø5×12'));

    // (5) kołki 2× na mimośród w BOM
    const b = bom.computeBOM();
    assert.equal(b.hardware.eccentric, eccs.length);
    assert.equal(b.hardware.dowel, 2 * eccs.length, '2 kołki na każdy mimośród w BOM');
  });
}

test('S172/S173: model 3D — śruba i kołki w tej samej osi Z, tarcza ⊥ śruba w licu B 34 mm od krawędzi (oba warianty topOverlap)', async () => {
  const sc = await import('../../public/js/scene.js');
  for (const cfg of CONFIGS.slice(0, 2)) {
    resetStore(store);
    templates.applyTemplate(cfg.tpl, Object.assign({ shelfCount: 0, doors: 0, drawers: 0 }, cfg.params));
    const els = store.state.elements;
    const eccs = els.filter((e) => e.type === 'eccentric');
    for (const ecc of eccs) {
      const g = sc.elementGroup(ecc);
      g.updateMatrixWorld(true);
      const meshes = [];
      g.traverse((o) => { if (o.isMesh) meshes.push(o); });
      const axisOf = (m) => new THREE.Vector3(0, 1, 0).applyQuaternion(m.quaternion).normalize();
      const cyl = meshes.filter((m) => m.geometry.type === 'CylinderGeometry');
      const cam = cyl.find((m) => Math.abs((m.geometry.parameters.radiusTop || 0) - 7.35) < 0.05);
      const thread = cyl.find((m) => Math.abs((m.geometry.parameters.radiusTop || 0) - 2.5) < 0.05);
      const dowels = meshes.filter((m) => m.userData.isDowel);
      assert.ok(cam && thread, 'tarcza i śruba w 3D');
      assert.equal(dowels.length, 2, '2 kołki w 3D');
      const aS = axisOf(thread), aC = axisOf(cam);
      assert.ok(Math.abs(aS.z) > 0.999, 'śruba w osi Z (w licu A)');
      assert.ok(Math.abs(aC.x) > 0.999, 'tarcza w osi X (prostopadła do śruby)');
      assert.ok(Math.abs(aS.dot(aC)) < 1e-6, 'oś tarczy ⊥ oś śruby');
      for (const d of dowels) {
        const aD = axisOf(d);
        assert.ok(aS.clone().cross(aD).length() < 1e-6, 'oś kołka == oś śruby');
        assert.ok(Math.abs(Math.abs(d.position.y) - 30) < 0.01, 'kołki ±30 mm wzdłuż linii złącza');
        assert.ok(Math.abs(d.position.x) < 1e-6, 'kołki w osi śruby (x=0)');
      }
      assert.ok(Math.abs(cam.position.z + 34) < 0.01, 'tarcza 34 mm od krawędzi (pod śrubą, z=-34)');
      assert.ok(Math.abs(cam.position.y) < 1e-6, 'tarcza bez przesunięcia bocznego (y=0)');
      assert.ok(thread.position.z > 0, 'gwint śruby w licu płyty A (z>0)');
    }
  }
});
