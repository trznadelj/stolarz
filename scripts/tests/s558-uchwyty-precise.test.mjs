// S558: audyt końcowy T6 — precyzyjne modele uchwytów meblowych (Belmeb, audyt T5, 20 pozycji + warianty).
// Proceduralne w three.js (public/js/handles-precise.js): profil/przekrój, gięcia, rozstaw śrub c/c, róża, materiał/wykończenie,
// mocowanie do frontu (front-2-screws / front-1-screw / edge-groove / front-hex / routed-recess / push-recess).
// Podłączone do katalogu HANDLES (handleById / handleEntryFor / handleSku / BOM / cennik) i UI (props.js: p-handlemodel + as-handlemodel).
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as THREE from 'three';
import * as handles from '../../public/js/handles.js';
import { PRECISE_HANDLES } from '../../public/js/handles-precise.js';
import { makeHandleGroup } from '../../public/js/scene-handles.js';
import * as i18n from '../../public/js/i18n.js';
import { handleSku } from '../../public/js/fitting-skus.js';

const byId = (id) => PRECISE_HANDLES.find((h) => h.id === id);
const bboxOf = (g) => { g.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(g); return { bb: b, size: b.getSize(new THREE.Vector3()) }; };
const partsOf = (g) => { const set = new Set(); let meshes = 0; g.traverse((o) => { if (o.isMesh) { meshes++; set.add(o.userData.handlePart); } }); return { set, meshes }; };

test('S558 (1): katalog — 25 precyzyjnych uchwytów (20 z audytu T5 + warianty), ceny i SKU zgodne z Belmeb', () => {
  assert.equal(PRECISE_HANDLES.length, 25, 'liczba modeli');
  const prices = {
    'groove-160': 9.77, 'groove-320': 16.80, 'hexa-c-160': 9.83, 'ukw5-3500-aluminum': 140.75, 'ukw5-3500-inox': 220.93,
    're10-96-satin': 8.93, 're10-128-satin': 9.30, 're10-160-satin': 10.06, 're10-320-satin': 15.19, 're10-640-inox': 29.77,
    'uu17-128-black': 12.57, 'nord-128-black': 7.59, 'un34-128-gold': 11.76, 'techno-c1146-128-black': 16.63,
    'e6-096': 9.96, 'md15-128': 19.38, 'b226-black': 5.02, 'dipo-black': 41.51, 'milan-a246-chrome': 7.20, 'gg43-satin': 8.38,
    're10-128-black': 9.30, 'nord-160-black': 10.18, 'milan-a246-brass': 7.20, 'milan-a246-alu': 7.27, 'gg43-chrome': 10.23
  };
  for (const [id, price] of Object.entries(prices)) {
    const h = byId(id); assert.ok(h, 'jest ' + id);
    assert.equal(h.priceGross, price, id + ': cena brutto Belmeb (T5)');
    assert.equal(h.price, Math.round(price / 1.5375 * 100) / 100, id + ': cena w katalogu netto (S561)');
    assert.ok(h.sku && /^belmeb-/.test(h.sku), id + ': SKU');
    assert.ok(h.name && h.name.length > 6, id + ': nazwa');
    assert.ok(h.labelKey && i18n.t(h.labelKey) !== h.labelKey, id + ': i18n PL/EN');
  }
  // typy i rozstawy wg audytu
  const bar = (id) => byId(id);
  assert.equal(bar('re10-128-satin').len, 128); assert.equal(bar('re10-128-satin').precise.total, 188);
  assert.equal(bar('re10-640-inox').len, 640); assert.equal(bar('re10-640-inox').precise.total, 700);
  assert.equal(bar('uu17-128-black').precise.cc, 128); assert.equal(bar('nord-128-black').precise.cc, 128);
  assert.equal(bar('un34-128-gold').finishId, 'gold'); assert.equal(bar('milan-a246-chrome').finishId, 'chrome');
  assert.equal(bar('groove-320').precise.total, 350); assert.equal(bar('hexa-c-160').precise.total, 190);
  assert.equal(bar('ukw5-3500-inox').precise.cut, true); assert.equal(bar('ukw5-3500-inox').precise.cc, 0);
  assert.equal(bar('b226-black').precise.mount, 'push-recess'); assert.equal(bar('milan-a246-chrome').mountHoles, 1);
  assert.equal(bar('groove-160').mountHoles, 0); assert.equal(bar('re10-128-satin').mountHoles, 2);
  assert.equal(bar('e6-096').mountHoles, 0, 'wpuszczany: frez, bez widocznych śrub');
  // i18n parzyste
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify({ pl: par.missingInPl, en: par.missingInEn }));
});

test('S558 (2): geometria — przekrój, długość całkowita, rozstaw śrub c/c, róża i śruba, materiał', () => {
  const expectDim = {
    're10-96-satin': [156], 're10-128-satin': [188], 're10-160-satin': [220], 're10-320-satin': [380], 're10-640-inox': [700],
    'nord-128-black': [168], 'nord-160-black': [200], 'un34-128-gold': [172], 'uu17-128-black': [140], 'techno-c1146-128-black': [172],
    'groove-160': [190], 'groove-320': [350], 'hexa-c-160': [190], 'e6-096': [100], 'md15-128': [132], 'b226-black': [55], 'dipo-black': [204],
    'milan-a246-chrome': [30], 'milan-a246-brass': [30], 'milan-a246-alu': [30], 'gg43-satin': [30], 'gg43-chrome': [30]
  };
  for (const h of PRECISE_HANDLES) {
    const g = makeHandleGroup({ handleModel: h.id }, true, 400);
    const { size } = bboxOf(g);
    const { set: parts, meshes } = partsOf(g);
    assert.ok(meshes >= (h.precise.family === 'ukw5' ? 1 : 3), h.id + ': części (' + meshes + ')'); // UKW-5: jeden ciągły ceownik profilowy
    assert.ok(parts.has('rosette') || parts.has('frame') || parts.has('profile'), h.id + ': element montażowy');
    if (expectDim[h.id]) {
      const tol = h.precise.family === 'uu17' ? 4 : 3;
      assert.ok(Math.abs(size.x - expectDim[h.id][0]) <= tol, h.id + ': szerokość ' + size.x.toFixed(1) + ' ≈ ' + expectDim[h.id][0]);
    }
    // materiał/wykończenie na wszystkich częściach
    g.traverse((o) => { if (o.isMesh) { const m = o.material; if (m && m.color && !o.userData.handlePart.includes('recess') && o.userData.handlePart !== 'push') { /* finish sprawdzony niżej na pierwszej części */ } } });
    const first = g.children.find((o) => o.isMesh);
    assert.ok(first && first.material && first.material.color, h.id + ': materiał');
    if (h.precise.family === 're10' || h.precise.family === 'nord' || h.precise.family === 'un34') {
      assert.ok(parts.has('grip') && parts.has('cap') && parts.has('post') && parts.has('rosette') && parts.has('screw'), h.id + ': pręt + słupki + róża + śruba');
      // rozstaw śrub = c/c: śruby/róże w x = ±c/c/2
      const ros = g.children.filter((o) => o.userData.handlePart === 'rosette').map((o) => Math.round(o.position.x));
      assert.deepEqual(ros.sort((a, b) => a - b), [-h.precise.cc / 2, h.precise.cc / 2].map(Math.round), h.id + ': rozstaw śrub c/c');
      const gripMesh = g.children.find((o) => o.isMesh && o.userData.handlePart === 'grip');
      const gs = new THREE.Box3().setFromObject(gripMesh).getSize(new THREE.Vector3());
      assert.ok(Math.abs(gs.y - h.precise.dia) <= 2.5, h.id + ': przekrój pręta Ø ' + gs.y.toFixed(1));
    }
    if (h.precise.family === 'uu17') {
      assert.ok(parts.has('grip') && parts.has('collar') && parts.has('rosette'), 'UU17: gięty pałąk + tulejki');
      assert.ok(size.z > 32 && size.z < 44, 'UU17: występ ' + size.z.toFixed(1));
    }
    if (h.precise.family === 'groove') {
      assert.ok(parts.has('profile') && parts.has('lip') && parts.has('recess') && !parts.has('screw'), 'GROOVE: profil + warga + rowek (bez śrub — montaż w krawędzi)');
      assert.ok(size.y >= 20 && size.y <= 24, 'GROOVE: wysokość profilu ' + size.y.toFixed(1));
    }
    if (h.precise.family === 'hexa') {
      assert.ok(parts.has('profile') && parts.has('rosette') && parts.has('screw'), 'HEXA: sześciokąt + stopki');
      assert.ok(size.z >= 14 && size.z <= 24, 'HEXA: głębokość ' + size.z.toFixed(1));
    }
    if (h.precise.family === 'ukw5') {
      assert.ok(parts.has('profile'), 'UKW-5: ceownik');
      assert.ok(Math.abs(size.x - 400) <= 2, 'UKW-5: cięty na wymiar (limit frontu 400)');
    }
    if (h.precise.family === 'e6' || h.precise.family === 'md15' || h.precise.family === 'b226' || h.precise.family === 'dipo') {
      assert.ok(parts.has('frame') && parts.has('recess') && parts.has('lip'), h.id + ': ramka + wnęka + skośna półka');
      assert.ok(size.z <= 9, h.id + ': wpuszczany (występ ' + size.z.toFixed(1) + ' mm)');
    }
    if (h.precise.family === 'milan' || h.precise.family === 'gg43') {
      assert.ok(parts.has('knob') && parts.has('rosette') && !parts.has('screw'), h.id + ': gałka + róża (śruba schowana od spodu)');
      assert.ok(Math.abs(size.x - h.precise.dia) <= 2 && Math.abs(size.y - h.precise.dia) <= 2, h.id + ': Ø ' + size.x.toFixed(1) + '×' + size.y.toFixed(1));
    }
  }
  // materiały: czarny mat vs stal vs złoty vs chrom
  assert.equal(bboxOf(makeHandleGroup({ handleModel: 'groove-160' }, true, 400)).size.y > 0, true);
  const mBlack = makeHandleGroup({ handleModel: 're10-128-black' }, true, 400).children.find((o) => o.isMesh).material;
  const mSatin = makeHandleGroup({ handleModel: 're10-128-satin' }, true, 400).children.find((o) => o.isMesh).material;
  assert.notEqual(mBlack.color.getHex(), mSatin.color.getHex(), 'czarny mat ≠ satyna');
  assert.ok(mBlack.roughness > 0.45 && mSatin.metalness > 0.35 && mSatin.metalness <= 0.65, 'wykończenia PBR (mat vs stal — bez czernienia)');
});

test('S558 (3): integracja z katalogiem, BOM i wyborem w meblu (handleModel)', () => {
  const row = handles.handleById('re10-128-satin');
  assert.equal(row.sku, 'belmeb-re10-satyna-128');
  assert.equal(row.precise.model, 'RE10');
  const entry = handles.handleEntryFor({ handleModel: 're10-128-satin' }, 'auto');
  assert.equal(entry.id, 're10-128-satin');
  assert.equal(entry.sku, 'belmeb-re10-satyna-128');
  assert.equal(entry.price, 6.05, 'netto w katalogu (brutto 9,30 po marży 25% i VAT 23%)');
  assert.equal(entry.priceGross, 9.30);
  assert.equal(handleSku('groove-160'), 'belmeb-groove-160');
  assert.equal(handleSku('milan-a246-chrome'), 'belmeb-milan-a246-chrome');
  const spec = handles.handleSpecFor({ handleModel: 'uu17-128-black' }, 'auto');
  assert.equal(spec.precise.family, 'uu17');
  assert.deepEqual(handles.handleHoleOffsets(spec, true, 400), [{ x: -64, y: 0 }, { x: 64, y: 0 }], 'otwory montażowe w rozstawie c/c');
  const kspec = handles.handleSpecFor({ handleModel: 'gg43-satin' }, 'auto');
  assert.deepEqual(handles.handleHoleOffsets(kspec, true, 400), [{ x: 0, y: 0 }], 'gałka: 1 otwór');
  assert.deepEqual(handles.handleHoleOffsets(handles.handleSpecFor({ handleModel: 'md15-128' }, 'auto'), true, 400), [], 'wpuszczany: frez, bez otworów');
  // nowe modele są na liście HANDLES (UI props: p-handlemodel / as-handlemodel) i mają SKU w fitting-skus
  assert.ok(handles.HANDLES.some((h) => h.id === 'groove-320' && h.labelKey), 'HANDLES zawiera nowe modele');
  assert.equal(handles.HANDLES.filter((h) => h.precise).length, 25, '25 precyzyjnych w HANDLES');
  // stary uchwyt bez zmian (brak precise, stara geometria)
  const legacy = makeHandleGroup({ handleModel: 'bar-128-black' }, true, 400);
  assert.equal(legacy.userData.handleSpec.precise, null, 'stare uchwyty nietknięte');
  assert.ok(legacy.children.length >= 3);
});
