// S179: realistyczny model 3D konfirmatu 7×50 (NTP/Hex 4) wg rysunku technicznego.
// Łeb stożkowy Ø9,5 z gniazdem Hex 4 (w świetle 4 mm, gł. 4 mm) wpuszczony równo z licem (0,6 mm pod licem),
// szyjka i trzpień Ø7 (rdzeń Ø4,6), gruby gwint 9 zwojów (skok 4,6 mm), długość całkowita 50 mm,
// czubek w otworze Ø5×34 drugiej płyty; przekrój S164 z podpisami i notą o wymiarach (PL/EN).
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as connectors from '../../public/js/connectors.js';
import * as drilling from '../../public/js/drilling.js';
import * as i18n from '../../public/js/i18n.js';
import { jointCompareHTML } from '../../public/js/assembly-joints.js';
import { resetStore } from './helpers.mjs';

const METAL_KEYS = ['isConfirmatHead', 'isConfirmatHeadTop', 'isConfirmatNeck', 'isConfirmatThread', 'isConfirmatThreadRing', 'isConfirmatTip', 'isConfirmatSocket', 'isConfirmatSocketBottom'];

function cabinet(over) {
  resetStore(store);
  i18n.setLang('pl');
  templates.applyTemplate('szafka', Object.assign({ width: 600, height: 720, depth: 560, shelfCount: 0, doors: 0, drawers: 0, topOverlap: 'top' }, over || {}));
  return store.state.elements;
}
function boxOf(m) { m.geometry.computeBoundingBox(); return m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld); }
function isMetal(m) { return METAL_KEYS.some((k) => m.userData[k]); }

test('S179: wymiary konfirmatu 7×50 (NTP/Hex 4) w specyfikacji — łeb Ø9,5 Hex 4, trzpień Ø7, L=50, gwint 4,6', () => {
  const spec = connectors.connectorSpec({ type: 'confirmat' });
  assert.equal(spec.kind, 'confirmat');
  assert.equal(spec.headDia, 9.5, 'łeb Ø9,5');
  assert.ok(spec.headHeight >= 2.6 && spec.headHeight <= 3, 'wysokość łba 2,6–3 mm');
  assert.equal(spec.hexAF, 4, 'gniazdo Hex 4 (w świetle 4 mm)');
  assert.equal(spec.hexDepth, 4, 'gnębokość gniazda 4 mm');
  assert.equal(spec.shaftDia, 7, 'trzpień Ø7');
  assert.ok(Math.abs(spec.coreDia - 4.6) < 0.01, 'rdzeń gwintu Ø4,6');
  assert.equal(spec.length, 50, 'długość całkowita 50 mm');
  assert.ok(spec.threadPitch >= 4.5 && spec.threadPitch <= 5, 'skok gwintu 4,5–5 mm: ' + spec.threadPitch);
  assert.ok(spec.threadTurns >= 8 && spec.threadTurns <= 10, '8–10 zwojów: ' + spec.threadTurns);
  assert.ok(spec.headRecess >= 0.3 && spec.headRecess <= 0.6, 'łeb 0,3–0,6 mm pod licem');
  // wiercenia standardowe 7×50 bez zmian
  assert.equal(spec.faceDia, 8, 'otwór Ø8 w licu');
  assert.equal(spec.edgeDia, 5, 'otwór Ø5 w krawędzi');
  assert.equal(spec.edgeDepth, 34, 'głębokość otworu w krawędzi 34 mm');
  assert.ok(spec.edgeDepth >= 50 - 18, 'otwór w krawędzi mieści 32 mm trzpienia (50 − 18)');
});

test('S179: model 3D konfirmatu — łeb Ø9,5 z Hex 4, trzpień Ø7, gwint, długość 50 mm, wpuszczony w licu', async () => {
  const els = cabinet();
  const conf = els.find((e) => e.type === 'confirmat');
  assert.ok(conf, 'konfirmat w szafce');
  const sc = await import('../../public/js/scene.js');
  const g = sc.elementGroup(conf);
  // pomiar w układzie lokalnym modelu (oś Z = oś śruby, +Z = lico płyty z = 20)
  g.position.set(0, 0, 0);
  g.rotation.set(0, 0, 0);
  g.updateMatrixWorld(true);
  assert.ok(g.userData.isConfirmat, 'grupa konfirmatu');
  const meshes = [];
  g.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const metal = meshes.filter(isMetal);

  // łeb: ścięty stożek Ø9,5 przy licu → Ø7 przy szyjce, wys. 2,8
  const head = meshes.find((m) => m.userData.isConfirmatHead);
  assert.ok(head, 'łeb konfirmatu');
  const hp = head.geometry.parameters;
  assert.ok(Math.abs(hp.radiusTop - 4.75) < 0.01, 'średnica łba przy licu Ø9,5: ' + hp.radiusTop * 2);
  assert.ok(Math.abs(hp.radiusBottom - 3.5) < 0.01, 'łeb zwęża się do Ø7 przy szyjce: ' + hp.radiusBottom * 2);
  assert.ok(hp.height >= 2.6 && hp.height <= 3, 'wysokość łby 2,6–3 mm: ' + hp.height);
  assert.ok(hp.radialSegments >= 24, 'gładki stożek (dużo segmentów)');
  const headTopZ = head.position.z + hp.height / 2;
  assert.ok(headTopZ < 20, 'łeb nie wystaje poza płytę (lico z = 20): ' + headTopZ);
  assert.ok(headTopZ <= 19.7 && headTopZ >= 19.3, 'czoło łba 0,3–0,6 mm pod licem: ' + headTopZ);

  // czoło łba: prawdziwe wgłębienie Hex 4 (kształt z sześciokątnym otworem), 0,6 mm pod licem
  const headTop = meshes.find((m) => m.userData.isConfirmatHeadTop);
  assert.ok(headTop, 'czoło łba z otworem gniazda');
  assert.equal(headTop.geometry.type, 'ShapeGeometry', 'czoło z otworem (ShapeGeometry)');
  assert.ok(Math.abs(headTop.position.z - headTopZ) < 1e-6, 'czoło równo z górą łba');
  const shapes = headTop.geometry.parameters.shapes;
  const shapeObj = Array.isArray(shapes) ? shapes[0] : shapes;
  assert.ok(shapeObj && shapeObj.holes && shapeObj.holes.length === 1, 'sześciokątny otwór gniazda w czole łba');

  // gniazdo Hex 4: ciemny sześciokąt w świetle 4 mm, głębokość 4 mm
  const socket = meshes.find((m) => m.userData.isConfirmatSocket);
  assert.ok(socket, 'gniazdo Hex 4 w łbie');
  const sp = socket.geometry.parameters;
  assert.equal(sp.radialSegments, 6, 'gniazdo sześciokątne (Hex)');
  const af = sp.radiusTop * 2 * Math.cos(Math.PI / 6);
  assert.ok(Math.abs(af - 4) < 0.02, 'gniazdo Hex 4 w świetle: ' + af);
  assert.ok(Math.abs(sp.height - 4) < 0.01, 'głębokość gniazda 4 mm');
  assert.ok(Math.abs((socket.position.z + sp.height / 2) - headTopZ) < 0.01, 'gniazdo otwarte na czole łba');
  const socketBottom = meshes.find((m) => m.userData.isConfirmatSocketBottom);
  assert.ok(socketBottom, 'dno gniazda');
  assert.ok(Math.abs(socketBottom.position.z - (headTopZ - 4)) < 0.01, 'dno gniazda na głębokości 4 mm');
  const hl = {}; head.material.color.getHSL(hl);
  const sl = {}; socket.material.color.getHSL(sl);
  assert.ok(sl.l < hl.l, 'gniazdo ciemniejsze od stali');

  // stal ocynkowana — jasny metal
  assert.ok(Math.abs(head.material.metalness - 0.8) < 1e-6, 'metalness 0.8');
  assert.ok(Math.abs(head.material.roughness - 0.35) < 1e-6, 'roughness 0.35');

  // szyjka Ø7 + rdzeń Ø4,6
  const neck = meshes.find((m) => m.userData.isConfirmatNeck);
  assert.ok(neck, 'szyjka Ø7 pod łbem');
  assert.ok(Math.abs(neck.geometry.parameters.radiusTop - 3.5) < 0.01, 'szyjka Ø7');
  const core = meshes.find((m) => m.userData.isConfirmatCore);
  assert.ok(core, 'rdzeń gwintu');
  assert.ok(Math.abs(core.geometry.parameters.radiusTop - 2.3) < 0.01, 'rdzeń Ø4,6');

  // gwint: 8–10 zwojów, skok 4,5–5 mm, zwoje Ø7 → rdzeń Ø4,6 (widoczne nacięcie, nie gładki walec)
  const rings = meshes.filter((m) => m.userData.isConfirmatThreadRing).sort((a, b) => b.position.z - a.position.z);
  assert.ok(rings.length >= 8 && rings.length <= 10, 'liczba zwojów 8–10: ' + rings.length);
  const rp = rings[0].geometry.parameters;
  assert.ok(Math.abs(rp.radiusTop - 3.5) < 0.01, 'zewnętrzna Ø7 zwoju');
  assert.ok(Math.abs(rp.radiusBottom - 2.3) < 0.01, 'skos zwoju do rdzenia Ø4,6');
  assert.ok(rp.radiusTop > core.geometry.parameters.radiusTop, 'zwoje wystają ponad rdzeń');
  for (let i = 1; i < rings.length; i++) {
    const pitch = rings[i - 1].position.z - rings[i].position.z;
    assert.ok(Math.abs(pitch - 4.6) < 0.01, 'skok gwintu 4,6 mm: ' + pitch);
  }

  // długość całkowita 50 mm: czoło łba (z 19,4) → czubek (z −30,6)
  let zMin = Infinity, zMax = -Infinity;
  for (const m of metal) { const bb = boxOf(m); zMin = Math.min(zMin, bb.min.z); zMax = Math.max(zMax, bb.max.z); }
  assert.ok(Math.abs((zMax - zMin) - 50) < 0.02, 'długość całkowita 50 mm: ' + (zMax - zMin));
  assert.ok(Math.abs(zMax - headTopZ) < 0.02, 'najwyżej czoło łba (nic nie wystaje): ' + zMax);
  assert.ok(zMax < 20, 'cały konfirmat pod licem płyty (z = 20)');
  const spec = connectors.connectorSpec({ type: 'confirmat' });
  const holeBottom = 2 - spec.edgeDepth; // otwór Ø5×34 w krawędzi drugiej płyty: od z=2 (krawędź) w głąb
  assert.ok(zMin > holeBottom, 'czubek w otworze Ø5×34 z zapasem: czubek ' + zMin + ', dno ' + holeBottom);
  // w płycie 18 mm (z 20 → 2) i 32,6 mm w krawędzi drugiej płyty (otwór Ø5×34)
  assert.ok(2 - zMin <= spec.edgeDepth, 'część w krawędzi mieści się w otworze 34 mm: ' + (2 - zMin));
  assert.ok(2 - zMin > 30, 'trzpień wchodzi w krawędź na ~32 mm: ' + (2 - zMin));

  // czubek stożkowy
  const tip = meshes.find((m) => m.userData.isConfirmatTip);
  assert.ok(tip, 'czubek śruby');
  assert.ok(tip.geometry.parameters.radiusBottom < 0.6, 'czubek zaostrzony');
});

test('S179: przekrój S164 i nota o wymiarach konfirmatu 7×50 (PL/EN), wiercenia Ø8 / Ø5×34 bez zmian', () => {
  i18n.setLang('pl');
  const pl = jointCompareHTML({ mono: false });
  assert.ok(pl.includes('NA ZEWNĄTRZ — łeb Ø9,5 Hex 4 wpuszczony równo z licem (nie wystaje)'), 'PL: podpis łba Ø9,5 Hex 4');
  assert.ok(pl.includes('class="jc-hex"'), 'PL: gniazdo Hex 4 w przekroju');
  assert.ok(pl.includes('class="jc-thread"'), 'PL: zwoje gwintu w przekroju');
  assert.ok(pl.includes('class="jc-dims"'), 'PL: nota o wymiarach w legendzie');
  assert.ok(pl.includes('Konfirmat 7×50: łeb Ø9,5 Hex 4, trzpień Ø7, długość 50 mm (18 mm w licu + 32 mm w krawędzi).'), 'PL: nota 7×50');
  assert.ok(pl.includes('Otwór Ø5×34 w dolnej krawędzi boku (pod wkręt 7×50)'), 'PL: otwór Ø5×34 w krawędzi');
  assert.equal((pl.match(/class="jc-head"/g) || []).length, 1, 'jeden łeb konfirmatu w przekroju');
  const headRect = pl.match(/<rect[^>]*class="jc-head"[^>]*\/>/);
  assert.ok(headRect, 'łeb w przekroju SVG');
  const hy = Number((headRect[0].match(/ y="([^"]+)"/) || [])[1]);
  const hh = Number((headRect[0].match(/ height="([^"]+)"/) || [])[1]);
  assert.ok(hy > 202 && hy + hh <= 228, 'łeb w płycie dna (nie wystaje poza lico): y=' + hy + ' h=' + hh);

  i18n.setLang('en');
  const en = jointCompareHTML({ mono: false });
  assert.ok(en.includes('OUTSIDE — Ø9.5 Hex 4 head recessed flush with the face (does not protrude)'), 'EN: podpis łba Ø9.5 Hex 4');
  assert.ok(en.includes('Confirmat 7×50: Ø9.5 Hex 4 head, Ø7 shaft, 50 mm long (18 mm in the face panel + 32 mm in the edge).'), 'EN: nota 7×50');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  i18n.setLang('pl');

  // wiercenia standardowe 7×50 bez zmian: Ø8 w licu (gł. 13 mm w rysunku), Ø5×34 w krawędzi
  const els = cabinet();
  const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
  const all = [];
  Object.values(dm).forEach((d) => { (d.whole || []).forEach((h) => all.push(h)); });
  const faces = all.filter((h) => h.type === 'confirmat-face');
  const edges = all.filter((h) => h.type === 'confirmat-edge');
  assert.ok(faces.length >= 4 && faces.every((h) => h.dia === 8 && h.depth === 13), 'otwór Ø8 w licu: ' + faces.length);
  assert.ok(edges.length >= 4 && edges.every((h) => h.dia === 5 && h.depth === 34), 'otwór Ø5×34 w krawędzi: ' + edges.length);
});
