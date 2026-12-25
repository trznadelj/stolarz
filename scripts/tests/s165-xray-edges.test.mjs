// S165: X-ray w „Szczegółach mebla" — czyste obrysy płyt z geometrii bazowej (przed CSG),
// bez triangulacji, bez oklein/okuć i bez duplikatów linii z głównego widoku.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as geom from '../../public/js/scene-geometry.js';
import {
  edgeGeometry, edgeSourceOf, xrayEdgeSourceOf, xrayEdgeGeometry, EDGE_THRESHOLD_DEG
} from '../../public/js/scene-edges.js';

function segments(edgeGeom) {
  const p = edgeGeom.attributes.position;
  const out = [];
  for (let i = 0; i < p.count; i += 2) {
    out.push({
      a: [p.getX(i), p.getY(i), p.getZ(i)],
      b: [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)]
    });
  }
  return out;
}
const count = (g) => (g && g.attributes && g.attributes.position ? g.attributes.position.count / 2 : 0);

function cabinetEls() {
  store.setState(store.emptyState('S165'));
  store.setRoom({ width: 3640, height: 2500, depth: 3640 });
  store.setOpenings([]);
  templates.applyTemplate('szafka', {
    width: 800, height: 720, depth: 560, shelfCount: 1, doors: 1, drawers: 0,
    topOverlap: 'top', connectionTop: 'eccentric', connectionBottom: 'confirmat'
  });
  return store.state.elements;
}

test('S165: płyta szafki po CSG — setki krawędzi-triangulacji vs 12 czystych krawędzi X-ray', () => {
  const els = cabinetEls();
  const panels = els.filter((e) => e.type === 'panel');
  assert.ok(panels.length >= 5, 'płyty szafki: ' + panels.length);
  let rawTotal = 0, cleanTotal = 0;
  for (const p of panels) {
    const pbase = new THREE.BoxGeometry(p.width, p.height, p.thickness);
    const csg = geom.panelHolesGeometry(p, pbase);
    const raw = count(edgeGeometry(csg));
    // mesh tak jak w scene.js: geometria CSG + źródło bazowe
    const mesh = { isMesh: true, geometry: csg, userData: { isPanelPlate: true, edgeSourceGeometry: pbase } };
    assert.equal(edgeSourceOf(mesh), pbase, 'źródło krawędzi = geometria bazowa');
    assert.equal(xrayEdgeSourceOf(mesh), pbase, 'X-ray korzysta z geometrii bazowej');
    const clean = count(xrayEdgeGeometry(mesh));
    assert.equal(clean, 12, p.name + ': obrys płyty = 12 krawędzi (było ' + raw + ')');
    rawTotal += raw;
    cleanTotal += clean;
    if (csg !== pbase) {
      const cg = xrayEdgeGeometry(mesh);
      for (const s of segments(cg)) {
        for (const pt of [s.a, s.b]) {
          const onEdge =
            Math.abs(Math.abs(pt[0]) - p.width / 2) < 0.01 ||
            Math.abs(Math.abs(pt[1]) - p.height / 2) < 0.01 ||
            Math.abs(Math.abs(pt[2]) - p.thickness / 2) < 0.01;
          assert.ok(onEdge, p.name + ': krawędź tylko na obrysie płyty, bez przekątnych');
        }
      }
    }
  }
  // sanity: CSG faktycznie sieka triangulację (przyczyna błędu)
  const side = panels.find((e) => e.name === 'Bok lewy');
  const sbase = new THREE.BoxGeometry(side.width, side.height, side.thickness);
  const scsg = geom.panelHolesGeometry(side, sbase);
  assert.ok(count(edgeGeometry(scsg)) > 500, 'surowa geometria CSG daje setki krawędzi: ' + count(edgeGeometry(scsg)));
  assert.ok(rawTotal > cleanTotal * 20, 'surowych segmentów wielokrotnie więcej niż czystych: ' + rawTotal + ' vs ' + cleanTotal);
});

test('S165: wycięcie i poduszka — czysty obrys z geometrii bazowej (bez siatki trójkątów)', () => {
  const top = {
    id: 'top-s165', type: 'panel', width: 2200, height: 600, thickness: 30, materialId: 'm-sonoma18',
    cutouts: [{ type: 'sink', w: 560, d: 460, r: 40, x: 500, front: 40 }]
  };
  const gbase = geom.cutoutPanelGeometry(top);
  const mesh = { isMesh: true, geometry: new THREE.BufferGeometry(), userData: { isPanelPlate: true, edgeSourceGeometry: gbase } };
  assert.equal(xrayEdgeSourceOf(mesh), gbase);
  assert.equal(count(xrayEdgeGeometry(mesh)), count(edgeGeometry(gbase)), 'X-ray = krawędzie geometrii bazowej wycięcia');
  assert.equal(count(xrayEdgeGeometry(mesh)), 68, 'obrys zewnętrzny + wycięcie (jak S149)');
  assert.equal(EDGE_THRESHOLD_DEG, 28);

  const pillow = geom.pillowGeometry({ width: 600, height: 380, thickness: 130 });
  const pm = { isMesh: true, geometry: pillow, userData: { isPanelPlate: true } };
  assert.equal(count(xrayEdgeGeometry(pm)), 16, 'poduszka: czytelny obrys 16 segmentów');
});

test('S165: okleiny, okucia, ikony i istniejące linie bez krawędzi X-ray; zwykłe płyty BoxGeometry zostają', () => {
  const box = () => new THREE.BoxGeometry(100, 600, 18);
  assert.equal(xrayEdgeSourceOf({ isMesh: true, geometry: box(), userData: { isEdgeBand: true, isHardware: true } }), null, 'okleina pomijana');
  assert.equal(xrayEdgeSourceOf({ isMesh: true, geometry: new THREE.CylinderGeometry(2.5, 2.5, 70, 10), userData: { isHardware: true } }), null, 'okucie pomijane');
  assert.equal(xrayEdgeSourceOf({ isMesh: true, geometry: box(), userData: { isEdgeLines: true } }), null, 'linia pomijana');
  assert.equal(xrayEdgeSourceOf({ isMesh: true, geometry: box(), userData: { iconHull: true } }), null, 'ikona pomijana');
  assert.equal(xrayEdgeSourceOf({ isMesh: false, geometry: box(), userData: {} }), null, 'nie-mesh pomijany');
  const door = { isMesh: true, geometry: box(), userData: {} };
  assert.equal(count(xrayEdgeGeometry(door)), 12, 'drzwi BoxGeometry: 12 krawędzi');
});

test('S165: źródła — Szczegóły mebla liczą X-ray ze wspólnego helpera i nie kopiują linii głównego widoku', () => {
  const fd = fs.readFileSync(new URL('../../public/js/furniture-detail.js', import.meta.url), 'utf8');
  const se = fs.readFileSync(new URL('../../public/js/scene-edges.js', import.meta.url), 'utf8');
  assert.match(se, /export function xrayEdgeSourceOf\(o\)/, 'scene-edges eksportuje xrayEdgeSourceOf');
  assert.match(se, /export function xrayEdgeGeometry\(o, threshold\)/, 'scene-edges eksportuje xrayEdgeGeometry');
  assert.match(se, /if \(ud\.isEdgeLines \|\| ud\.iconHull \|\| ud\.isEdgeBand \|\| ud\.isHardware\) return null;/, 'filtr oklein/okuć');
  assert.match(se, /return edgeSourceOf\(o\);/, 'geometria bazowa sprzed CSG');
  assert.match(fd, /import \{ xrayEdgeGeometry \} from '\.\/scene-edges\.js';/, 'furniture-detail importuje xrayEdgeGeometry');
  assert.match(fd, /const eg = xrayEdgeGeometry\(o\);/, 'ensureEdges korzysta z helpera');
  assert.doesNotMatch(fd, /new THREE\.EdgesGeometry\(o\.geometry, 28\)/, 'brak bezpośredniego EdgesGeometry(CSG)');
  assert.doesNotMatch(fd, /srcG\.clone\(true\)/, 'brak clone(true) z serializacją edgeSourceGeometry');
  assert.match(fd, /if \(src\.userData && src\.userData\.isEdgeLines\) return null;/, 'klon pomija linie krawędzi z głównego widoku');
  assert.match(fd, /c\.userData\.edgeSourceGeometry = edgeSrc;/, 'klon zachowuje referencję geometrii bazowej');
});
