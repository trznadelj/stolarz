import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as catalog from '../../public/js/element-catalog.js';
import * as handles from '../../public/js/handles.js';
import { makeHandleGroup } from '../../public/js/scene-handles.js';
import * as store from '../../public/js/store.js';
import * as bom from '../../public/js/bom.js';
import * as pricing from '../../public/js/pricing.js';
import * as drilling from '../../public/js/drilling.js';
import { tIn, checkI18nParity } from '../../public/js/i18n.js';
import { resetStore, resetStorage } from './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);
const S156_TYPES = ['inset', 'hexa', 'flexa', 'rail', 'profil3d'];
const NO_HOLE_TYPES = ['inset', 'hexa', 'profil3d'];

function handleEl(extra) {
  return Object.assign({ type: 'drawer', width: 900, height: 2000, handle: true }, extra || {});
}
function bboxOf(g) { return new THREE.Box3().setFromObject(g); }
function meshes(g) { const out = []; g.traverse((o) => { if (o.isMesh) out.push(o); }); return out; }

test('S156: katalog Belmeb — nowe typy, rozstawy per typ, skórzane wykończenie, i18n PL/EN', () => {
  for (const id of S156_TYPES) assert.ok(catalog.handleTypeById(id), 'typ w katalogu: ' + id);
  assert.deepEqual(catalog.handleSpacingsForType('rail'), [128, 192, 256, 320, 384]);
  assert.deepEqual(catalog.handleSpacingsForType('bar'), [96, 128, 160, 192, 256]);
  assert.equal(catalog.handleTypeById('rail').defaultSpacing, 192);
  assert.equal(catalog.handleTypeById('flexa').defaultColor, 'leather');
  assert.ok(catalog.handleTypeById('flexa').colors.includes('leather'));
  assert.ok(catalog.HANDLE_FINISHES.leather, 'wykończenie skórzane');
  assert.equal(catalog.HANDLE_FINISHES.leather.metalness, 0);
  assert.ok(catalog.HANDLE_FINISHES.leather.roughness >= 0.7);
  assert.ok(!catalog.HANDLE_FINISH_IDS.includes('leather'), 'skóra nie trafia do metali');
  assert.equal(catalog.normalizeHandleSpacing(384, 'rail'), 384);
  assert.equal(catalog.normalizeHandleSpacing(300, 'rail'), 192);
  assert.equal(catalog.normalizeHandleSpacing(384), 128, 'bez typu: tylko standardowe rozstawy');
  assert.equal(catalog.normalizeHandleSpacing(160, 'rail'), 192, '160 spoza listy relingu → domyślny 192');
  assert.equal(catalog.normalizeHandleFinish('leather', 'flexa'), 'leather');
  assert.equal(catalog.normalizeHandleFinish(undefined, 'flexa'), 'leather');
  assert.equal(catalog.normalizeHandleFinish('leather', 'bar'), 'black', 'skóra niedozwolona dla pręta');
  for (const id of S156_TYPES) {
    const t = catalog.handleTypeById(id);
    assert.ok(tIn(t.labelKey, 'pl') !== t.labelKey && tIn(t.labelKey, 'en') !== t.labelKey, 'i18n: ' + id);
    assert.notEqual(tIn(t.labelKey, 'pl'), tIn(t.labelKey, 'en'), 'PL/EN różne: ' + id);
    assert.ok(catalog.catalogEntryById('handle-' + id), 'wpis katalogu: handle-' + id);
  }
  assert.ok(tIn('handle.finish.leather', 'pl') !== 'handle.finish.leather' && tIn('handle.finish.leather', 'en') !== 'handle.finish.leather');
  assert.notEqual(tIn('handle.finish.leather', 'pl'), tIn('handle.finish.leather', 'en'));
  assert.equal(checkI18nParity().ok, true, 'parytet i18n PL/EN');
  const propsSrc = fs.readFileSync(new URL('public/js/props.js', ROOT), 'utf8');
  assert.ok(/curType\.spacings/.test(propsSrc), 'props: rozstawy per typ');
  assert.ok(/normalizeHandleSpacing\(el\.handleLen, curType\.id\)/.test(propsSrc), 'props: walidacja rozstawu wg typu');
});

test('S156: specyfikacja i otwory montażowe — wpuszczany/Hexa/3D bez wiercenia, Flexa/Reling na 2 otwory', () => {
  for (const id of NO_HOLE_TYPES) {
    const spec = handles.handleSpecFor({ handleType: id, handleLen: 192 });
    assert.equal(spec.type, 'profile', id + ': typ bezuchwytowy');
    assert.equal(spec.shape, id);
    assert.equal(spec.spacing, 0);
    assert.equal(spec.mountHoles, 0);
    assert.deepEqual(handles.handleHoleOffsets(spec, true, 400), [], id + ': bez otworów');
  }
  const flexa = handles.handleSpecFor({ handleType: 'flexa', handleLen: 160 });
  assert.equal(flexa.type, 'bar');
  assert.equal(flexa.shape, 'flexa');
  assert.equal(flexa.len, 160);
  assert.equal(flexa.finishId, 'leather');
  assert.deepEqual(handles.handleHoleOffsets(flexa, true, 400), [{ x: -80, y: 0 }, { x: 80, y: 0 }]);
  assert.deepEqual(handles.handleHoleOffsets(flexa, false, 400), [{ x: 0, y: -80 }, { x: 0, y: 80 }]);
  const rail = handles.handleSpecFor({ handleType: 'rail', handleColor: 'brass' });
  assert.equal(rail.type, 'bar');
  assert.equal(rail.shape, 'rail');
  assert.equal(rail.len, 192, 'reling: domyślny rozstaw 192 mm');
  assert.equal(rail.finishId, 'brass');
  const rail384 = handles.handleSpecFor({ handleType: 'rail', handleLen: 384 });
  assert.equal(rail384.len, 384);
  assert.deepEqual(handles.handleHoleOffsets(rail384, true, 400), [{ x: -192, y: 0 }, { x: 192, y: 0 }]);
  assert.equal(handles.handleHoleSpacing(rail384, 300), 300, 'rozstaw przycięty do frontu');
  // BOM/cennik: wpis bazowy nowego typu z katalogu
  assert.equal(handles.handleEntryFor({ handleType: 'rail' }).id, 'handle-rail');
  assert.equal(handles.handleEntryFor({ handleType: 'inset' }).id, 'handle-inset');
  assert.equal(handles.handleEntryFor({ handleModel: 'bar-128-black' }).id, 'bar-128-black', 'legacy bez zmian');
});

test('S156: geometria 3D nowych uchwytów (bbox, części, materiał skórzany)', () => {
  // wpuszczany (profil Gola): płaski, prawie równo z frontem
  const inset = makeHandleGroup(handleEl({ handleType: 'inset', handleColor: 'black' }), true, 400);
  const ib = bboxOf(inset);
  assert.ok(ib.max.z <= 4.5, 'wpuszczany: płytki (' + ib.max.z.toFixed(1) + ')');
  assert.ok(ib.min.z >= -1.5 && ib.min.z <= 0.5, 'wpuszczany: licuje z frontem');
  assert.ok(ib.max.x - ib.min.x <= 220.5 && ib.max.x - ib.min.x >= 60);
  assert.ok(meshes(inset).some((m) => m.userData.handlePart === 'recess'), 'wpuszczany: wnęka');
  // Hexa: sześciokątny profil
  const hexa = makeHandleGroup(handleEl({ handleType: 'hexa', handleColor: 'brushedSteel' }), true, 400);
  const hb = bboxOf(hexa);
  assert.ok(meshes(hexa).some((m) => m.geometry.type === 'CylinderGeometry' && m.geometry.parameters.radialSegments === 6), 'Hexa: 6 boków');
  assert.ok(hb.max.z <= 14.5 && hb.max.z >= 10, 'Hexa: głębokość profilu (' + hb.max.z.toFixed(1) + ')');
  assert.ok(hb.max.x - hb.min.x <= 220.5);
  // Profilowy 3D: kwadratowy profil z rowkiem
  const p3 = makeHandleGroup(handleEl({ handleType: 'profil3d', handleColor: 'black' }), true, 400);
  const pb = bboxOf(p3);
  assert.ok(pb.max.z <= 20.5 && pb.max.z >= 15, '3D: głębokość profilu (' + pb.max.z.toFixed(1) + ')');
  assert.ok(meshes(p3).some((m) => m.geometry.type === 'BoxGeometry'));
  // Flexa: skórzany pasek + 2 końcówki montażowe
  const flexa = makeHandleGroup(handleEl({ handleType: 'flexa', handleColor: 'chrome', handleLen: 160 }), true, 400);
  const fb = bboxOf(flexa);
  assert.ok(fb.max.z > 20 && fb.max.z <= 27, 'Flexa: pętla z paska (' + fb.max.z.toFixed(1) + ')');
  assert.ok(fb.max.x - fb.min.x >= 160 && fb.max.x - fb.min.x <= 175, 'Flexa: obrys wg rozstawu');
  const fm = meshes(flexa);
  assert.ok(fm.some((m) => m.userData.handlePart === 'strap' && m.material.color.getHex() === 0x6b4423 && m.material.metalness < 0.2), 'Flexa: brązowy pasek skórzany');
  assert.equal(fm.filter((m) => m.userData.handlePart === 'mount').length, 2, 'Flexa: 2 końcówki');
  assert.ok(fm.some((m) => m.userData.handlePart === 'mount' && m.material.color.getHex() === catalog.HANDLE_FINISHES.chrome.hex), 'Flexa: końcówki wg wykończenia');
  // Reling: pręt na 2 słupkach z kołnierzami, długi rozstaw 384
  const rail = makeHandleGroup(handleEl({ handleType: 'rail', handleColor: 'black', handleLen: 384 }), true, 400);
  const rb = bboxOf(rail);
  assert.ok(Math.abs((rb.max.x - rb.min.x) - (384 + catalog.HANDLE_LENGTH_ALLOWANCE)) < 0.5, 'Reling: długość = cc + 28 (' + (rb.max.x - rb.min.x).toFixed(1) + ')');
  assert.ok(rb.max.z > 34 && rb.max.z <= 36.5, 'Reling: występ (' + rb.max.z.toFixed(1) + ')');
  const rm = meshes(rail).map((m) => m.userData.handlePart);
  assert.equal(rm.filter((p) => p === 'post').length, 2, 'Reling: 2 słupki');
  assert.equal(rm.filter((p) => p === 'flange').length, 2, 'Reling: 2 kołnierze');
  assert.ok(rm.includes('grip'), 'Reling: pręt');
  assert.equal(rail.userData.handleSpec.shape, 'rail');
  // Reling pionowy: rozstaw w Y
  const railV = makeHandleGroup(handleEl({ handleType: 'rail', handleLen: 256 }), false, 400);
  const rvb = bboxOf(railV);
  assert.ok(Math.abs((rvb.max.y - rvb.min.y) - (256 + catalog.HANDLE_LENGTH_ALLOWANCE)) < 0.5, 'Reling pionowy: rozstaw w Y');
});

test('S156: BOM i wycena — nowe typy liczone wg wpisu katalogowego (wspólna cena bazowa, nadpisywalna)', () => {
  resetStorage();
  pricing.resetPriceOverrides();
  resetStore(store);
  const dRail = store.newDoor({ name: 'Drzwi reling', width: 500, height: 2000, handle: true, handleType: 'rail', handleLen: 384, handleColor: 'black' });
  const dInset = store.newDoor({ name: 'Drzwi wpuszczane', width: 500, height: 700, handle: true, handleType: 'inset' });
  const dFlexa = store.newDoor({ name: 'Drzwi Flexa', width: 500, height: 700, handle: true, handleType: 'flexa', handleLen: 160 });
  const dHexa = store.newDoor({ name: 'Drzwi Hexa', width: 500, height: 700, handle: true, handleType: 'hexa' });
  const d3d = store.newDoor({ name: 'Drzwi 3D', width: 500, height: 700, handle: true, handleType: 'profil3d' });
  const dr = store.newDrawer({ name: 'Szuflada reling', width: 900, height: 200, depth: 500, handle: true, handleType: 'rail', handleLen: 256, handleColor: 'chrome' });
  store.state.elements = [dRail, dInset, dFlexa, dHexa, d3d, dr];
  const b = bom.computeBOM();
  const hmap = new Map(b.handles);
  assert.equal(hmap.get('handle-rail'), 2, 'reling: drzwi + szuflada');
  assert.equal(hmap.get('handle-inset'), 1);
  assert.equal(hmap.get('handle-flexa'), 1);
  assert.equal(hmap.get('handle-hexa'), 1);
  assert.equal(hmap.get('handle-profil3d'), 1);
  const bt = bom.bomText();
  assert.ok(bt.includes('Uchwyt relingowy UU59/BEN'), 'BOM: nazwa relingu');
  assert.ok(bt.includes('belmeb-rail-uu59'), 'BOM: SKU relingu');
  const totals = bom.pricingTotals();
  const fit = totals.fitItems.filter((x) => x.key === 'handle');
  const byName = (s) => fit.find((x) => x.name.includes(s));
  assert.equal(byName('relingowy').unitPrice, 39.9);
  assert.equal(byName('wpuszczany').unitPrice, 45);
  assert.equal(byName('skórzany').unitPrice, 34.9);
  assert.equal(byName('Hexa').unitPrice, 29.9);
  assert.equal(byName('3D').unitPrice, 32.9);
  assert.equal(byName('relingowy').qty, 2);
  const handleSum = fit.reduce((s, x) => s + x.amount, 0);
  assert.ok(Math.abs(handleSum - (2 * 39.9 + 45 + 34.9 + 29.9 + 32.9)) < 0.05, 'suma uchwytów: ' + handleSum);
  // nadpisanie ceny nowego typu w cenniku warsztatu (PRICES.overrides.handles)
  pricing.savePriceOverrides({ handles: { 'handle-rail': 55 } });
  assert.equal(pricing.handlePrice(handles.handleById('handle-rail')), 55);
  const totals2 = bom.pricingTotals();
  assert.ok(totals2.fitItems.some((x) => x.key === 'handle' && x.name.includes('relingowy') && x.unitPrice === 55));
  pricing.resetPriceOverrides();
  assert.equal(pricing.handlePrice(handles.handleById('handle-rail')), 39.9);
});

test('S156: wiercenia — reling 384 w rozstawie, Flexa 2 otwory, wpuszczany/Hexa/3D bez otworów', () => {
  resetStore(store);
  const dRail = store.newDoor({ name: 'Rail', width: 500, height: 2000, hingeCount: 2, hingeSide: 'left', handle: true, handleType: 'rail', handleLen: 384 });
  const dFlexa = store.newDoor({ name: 'Flexa', width: 500, height: 700, hingeCount: 2, hingeSide: 'left', handle: true, handleType: 'flexa', handleLen: 160 });
  const dInset = store.newDoor({ name: 'Inset', width: 500, height: 700, hingeCount: 2, hingeSide: 'left', handle: true, handleType: 'inset' });
  const dHexa = store.newDoor({ name: 'Hexa', width: 500, height: 700, hingeCount: 2, hingeSide: 'left', handle: true, handleType: 'hexa' });
  const d3d = store.newDoor({ name: '3D', width: 500, height: 700, hingeCount: 2, hingeSide: 'left', handle: true, handleType: 'profil3d' });
  store.state.elements = [dRail, dFlexa, dInset, dHexa, d3d];
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: [] });
  const hRail = dm[dRail.id].whole.filter((h) => h.type === 'handle');
  assert.equal(hRail.length, 2, 'Reling: 2 otwory');
  assert.ok(Math.abs(Math.abs(hRail[0].y - hRail[1].y) - 384) < 0.11, 'Reling: rozstaw 384 mm: ' + JSON.stringify(hRail));
  const hFlexa = dm[dFlexa.id].whole.filter((h) => h.type === 'handle');
  assert.equal(hFlexa.length, 2, 'Flexa: 2 otwory');
  assert.ok(Math.abs(Math.abs(hFlexa[0].y - hFlexa[1].y) - 160) < 0.11, 'Flexa: rozstaw 160 mm');
  for (const d of [dInset, dHexa, d3d]) {
    assert.equal(dm[d.id].whole.filter((h) => h.type === 'handle').length, 0, d.name + ': bez wierceń');
  }
});
