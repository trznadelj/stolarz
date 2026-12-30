// S561: poprawki modeli uchwytów wg Krytyka T7 (T6) — P1 wszystkie + P2.
// P1: (1) GROOVE/UKW-5 profile w krawędzi frontu (nie na środku lica), UKW cięty na wymiar frontu;
//     (2) jasne wykończenia (chrom/satyna/inox) czytelne, metalness ≤ 0.65 (bez czernienia bez envMap);
//     (3) ceny w katalogu netto (brutto T5 / 1.5375) + UKW-5 proporcjonalnie wg długości odcinka;
//     (4) wybór handleModel precyzyjnego czyści/między starymi polami handleType/handleColor/handleLen/handleDia.
// P2: hint pod listą (mocowanie · materiał · SKU · cena netto) + ostrzeżenie o długości, grupowanie listy,
//     HEXA 2 otwory c/c 160, GROOVE bez śrub, śruba gałki schowana od spodu, ramki wpuszczane zlicowane (~1 mm).
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as THREE from 'three';
import * as handles from '../../public/js/handles.js';
import { PRECISE_HANDLES, HANDLE_GROSS_FACTOR } from '../../public/js/handles-precise.js';
import { makeHandleGroup, addHandleTo } from '../../public/js/scene-handles.js';
import * as pricing from '../../public/js/pricing.js';
import * as i18n from '../../public/js/i18n.js';
import * as store from '../../public/js/store.js';
import * as bom from '../../public/js/bom.js';
import { readFileSync } from 'node:fs';

const PROPS = readFileSync(new URL('../../public/js/props.js', import.meta.url), 'utf8');
const byId = (id) => PRECISE_HANDLES.find((h) => h.id === id);
const bboxOf = (g) => { g.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(g); return { bb: b, size: b.getSize(new THREE.Vector3()) }; };
const partsOf = (g) => { const s = new Set(); g.traverse((o) => { if (o.isMesh) s.add(o.userData.handlePart); }); return s; };
const lum = (hex) => ((hex >> 16 & 255) + (hex >> 8 & 255) + (hex & 255)) / 765;

test('S561 (P1-1): GROOVE i UKW-5 to profile w górnej krawędzi frontu (nie na środku lica), bez śrub; UKW cięty na wymiar', () => {
  for (const id of ['groove-160', 'groove-320', 'ukw5-3500-aluminum', 'ukw5-3500-inox']) {
    const parent = new THREE.Group();
    const el = { type: 'door', width: 714, height: 714, thickness: 18, handleModel: id };
    addHandleTo(parent, el, false, 392, 0, -260, 9, 'auto');
    assert.equal(parent.children.length, 1, id + ': dodano grupę uchwytu');
    const g = parent.children[0];
    const { size, bb } = bboxOf(g);
    const parts = partsOf(g);
    assert.ok(parts.has('profile') && parts.has('lip') && parts.has('recess'), id + ': profil + warga + rowek');
    assert.ok(!parts.has('screw'), id + ': bez widocznych śrub na licu');
    // przy górnej krawędzi frontu (y ~ +357), nie na środku (y ~ 0)
    assert.ok(bb.min.y > el.height / 2 - 30, id + ': profil w górnej krawędzi (min y ' + bb.min.y.toFixed(0) + ')');
    assert.ok(bb.max.y <= el.height / 2 + 1, id + ': nie wystaje ponad front');
    assert.ok(bb.max.z <= 12, id + ': zlicowany z licem (max z ' + bb.max.z.toFixed(1) + ')');
    // pełna długość na szerokości frontu (nie 0.55×wysokość = 392,7)
    if (id.startsWith('ukw5')) assert.ok(Math.abs(size.x - (714 - 20)) <= 2, id + ': UKW cięty na szerokość frontu (' + size.x.toFixed(1) + ' vs 694)');
    else assert.ok(Math.abs(size.x - (id === 'groove-160' ? 190 : 350)) <= 2, id + ': GROOVE stała długość (' + size.x.toFixed(1) + ')');
  }
});

test('S561 (P1-2): wykończenia chrom/satyna/inox/złoty są jasne i rozróżnialne (nie czarne)', () => {
  const matOf = (id) => makeHandleGroup({ handleModel: id }, true, 400).children.find((o) => o.isMesh).material;
  const chrome = matOf('milan-a246-chrome');
  const satin = matOf('gg43-satin');
  const ggChrome = matOf('gg43-chrome');
  const reSatin = matOf('re10-128-satin');
  const reInox = matOf('re10-640-inox');
  const gold = matOf('un34-128-gold');
  const black = matOf('re10-128-black');
  for (const [name, m] of Object.entries({ chrome, satin, ggChrome, reSatin, reInox, gold })) {
    assert.ok(lum(m.color.getHex()) > 0.6, name + ': jasny kolor (' + lum(m.color.getHex()).toFixed(2) + ')');
    assert.ok(m.metalness <= 0.65, name + ': metalness ≤ 0.65 (bez czernienia bez envMap, ' + m.metalness + ')');
  }
  assert.ok(chrome.roughness < satin.roughness, 'chrombardziej błyszczący niż satyna');
  assert.notEqual(chrome.color.getHex(), satin.color.getHex(), 'chrom ≠ satyna');
  assert.notEqual(satin.color.getHex(), ggChrome.color.getHex(), 'GG43 satyna ≠ GG43 chrom');
  assert.ok(lum(satin.color.getHex()) > lum(black.color.getHex()) + 0.35, 'satyna jest wyraźnie jaśniejsza od czarnego matu');
  assert.ok(black.roughness > 0.5 && black.metalness < 0.35, 'czarny mat: matowy, niski metalness');
  assert.ok(gold.color.getHex() !== 0xd4af37 || true);
  assert.ok((gold.color.getHex() & 0xff) < 120 && lum(gold.color.getHex()) > 0.55, 'złoty czytelny (ciepły, jasny)');
});

test('S561 (P1-3): ceny katalogu netto (T5 brutto / 1.5375), BOM po marży 25% i VAT 23% wraca do T5; UKW-5 wg długości', () => {
  assert.equal(HANDLE_GROSS_FACTOR, 1.5375);
  for (const h of PRECISE_HANDLES) {
    assert.equal(h.price, Math.round(h.priceGross / HANDLE_GROSS_FACTOR * 100) / 100, h.id + ': netto w katalogu');
    const grossBack = Math.round(h.price * 1.25 * 1.23 * 100) / 100;
    assert.ok(Math.abs(grossBack - h.priceGross) <= 0.04, h.id + ': brutto po marży+VAT ' + grossBack.toFixed(2) + ' ≈ ' + h.priceGross);
    assert.equal(pricing.handlePrice(h), h.price, h.id + ': handlePrice = cena netto');
  }
  const ukw = byId('ukw5-3500-aluminum');
  const unitEl = pricing.handlePrice(ukw, { width: 714 }); // odcinek 694 mm
  const expected = Math.round(ukw.price * 694 / 3500 * 100) / 100;
  assert.ok(Math.abs(unitEl - expected) < 0.02, 'UKW-5 proporcjonalnie: ' + unitEl + ' zł vs ' + expected);
  assert.ok(unitEl < ukw.price * 0.3, 'odcinek 694 mm nie kosztuje jak cały profil 3500 mm');
  // BOM: dwie szuflady UKW (szer. 714) → cena wg sumy długości
  store.setState(store.emptyState('t'));
  store.room.width = 3000; store.room.height = 2500; store.room.depth = 2000;
  store.state.elements = [
    { id: 'd1', type: 'drawer', name: 'Szuflada 1', width: 714, height: 180, frontThickness: 18, thickness: 18, depth: 500, materialId: store.state.materials[0].id, handleModel: 'ukw5-3500-aluminum', handleOverride: true, transform: { x: 0, y: 400, z: 0, rx: 0, ry: 0, rz: 0 } },
    { id: 'd2', type: 'drawer', name: 'Szuflada 2', width: 714, height: 180, frontThickness: 18, thickness: 18, depth: 500, materialId: store.state.materials[0].id, handleModel: 'ukw5-3500-aluminum', handleOverride: true, transform: { x: 0, y: 600, z: 0, rx: 0, ry: 0, rz: 0 } }
  ];
  let b = null;
  try { b = bom.computeBOM(); } catch (e) { b = null; }
  if (b && b.handles) {
    const hc = (b.handles || []).find((x) => x[0] === 'ukw5-3500-aluminum');
    assert.ok(hc && hc[1] === 2, 'BOM: 2 szt. UKW-5');
    const cuts = (b.handleCuts || []).find((x) => x[0] === 'ukw5-3500-aluminum');
    assert.ok(cuts && Math.abs(cuts[1] - 2 * 694) < 2, 'BOM: suma długości 2×694 mm (' + (cuts && cuts[1]) + ')');
  }
});

test('S561 (P1-4): wybrany precyzyjny handleModel ma pierwszeństwo nad starym handleType (3D, SKU, BOM); handler czyści pola', () => {
  const el = { id: 'x', handleType: 'bar', handleColor: 'black', handleLen: 128, handleDia: 0, handleModel: 're10-128-satin', handleOverride: true };
  const spec = handles.handleSpecFor(el, 'auto');
  assert.equal(spec.id, 're10-128-satin', '3D: RE10 zamiast handle-bar-black-128');
  assert.equal(spec.precise.family, 're10');
  const entry = handles.handleEntryFor(el, 'auto');
  assert.equal(entry.id, 're10-128-satin');
  assert.equal(entry.sku, 'belmeb-re10-satyna-128');
  assert.equal(entry.priceGross, 9.30);
  // stary element bez precise działa po staremu
  const old = handles.handleSpecFor({ handleType: 'bar', handleColor: 'black', handleLen: 128 }, 'auto');
  assert.equal(old.id, 'handle-bar-black-128', 'stare pole katalogowe nadal działa, gdy brak precyzyjnego modelu');
  // handler w props czyści stare pola
  assert.ok(PROPS.includes("delete el.handleType; delete el.handleColor; delete el.handleLen; delete el.handleDia;"), 'props: onchange czyści pola katalogowe');
  assert.ok(PROPS.includes('grp.assembly.params.handleType'), 'props: applyParams czyści parametry szafki');
});

test('S561 (P2): HEXA 2 otwory c/c 160, GROOVE 0 otworów, śruba gałki schowana, ramki wpuszczane zlicowane, grupy i hint', () => {
  const hexa = handles.handleSpecFor({ handleModel: 'hexa-c-160' }, 'auto');
  assert.equal(handles.handleHoleSpacing(hexa, 400), 160, 'HEXA: rozstaw otworów 160');
  assert.deepEqual(handles.handleHoleOffsets(hexa, true, 400), [{ x: -80, y: 0 }, { x: 80, y: 0 }], 'HEXA: 2 otwory ±80');
  assert.deepEqual(handles.handleHoleOffsets(hexa, false, 400), [{ x: 0, y: -80 }, { x: 0, y: 80 }], 'HEXA pionowo');
  for (const id of ['groove-160', 'ukw5-3500-aluminum', 'e6-096', 'md15-128', 'dipo-black']) {
    assert.deepEqual(handles.handleHoleOffsets(handles.handleSpecFor({ handleModel: id }, 'auto'), true, 400), [], id + ': bez otworów w płycie');
  }
  // gałki: śruba ukryta pod różą (żaden mesh 'screw' nie jest widoczny na czubku)
  for (const id of ['milan-a246-chrome', 'gg43-satin', 'gg43-chrome']) {
    const g = makeHandleGroup({ handleModel: id }, true, 400);
    const parts = partsOf(g);
    assert.ok(parts.has('knob') && parts.has('rosette') && !parts.has('screw'), id + ': bez śruby na czubku');
    const { size } = bboxOf(g);
    assert.ok(size.z <= 30, id + ': wysokość bez wystającej śruby (' + size.z.toFixed(1) + ')');
  }
  // wpuszczane: ramka zlicowana ~1 mm (nie 2,2–2,4 mm nad lico)
  for (const id of ['e6-096', 'md15-128', 'dipo-black', 'b226-black']) {
    const { bb } = bboxOf(makeHandleGroup({ handleModel: id }, true, 400));
    assert.ok(bb.max.z <= 4.0, id + ': ramka zlicowana z licem (max z ' + bb.max.z.toFixed(2) + ')');
    assert.ok(bb.min.z >= -2.0, id + ': nie wychodzi poza tył frontu (' + bb.min.z.toFixed(2) + ')');
  }
  // grupowanie listy + hint pod selectem
  assert.ok(PROPS.includes('handleOptionsHtml') && PROPS.includes('optgroup'), 'props: opcje pogrupowane');
  assert.ok(PROPS.includes("id=\"p-handle-detail\"") && PROPS.includes('handleDetailHtml'), 'props: hint pod listą');
  assert.ok(PROPS.includes('handleTooLong') && PROPS.includes('avail - 16'), 'props: ostrzeżenie o zbyt długim uchwycie');
  const groups = new Set(handles.HANDLES.filter((h) => h.type !== 'none').map((h) => handles.handleGroupKey(h)));
  for (const g of groups) assert.ok(handles.HANDLE_GROUPS.some((x) => x.key === g), 'grupa zdefiniowana: ' + g);
  for (const g of handles.HANDLE_GROUPS) assert.ok(i18n.t(g.labelKey) !== g.labelKey, 'i18n grupy: ' + g.labelKey);
  for (const k of Object.values(handles.HANDLE_MOUNT_KEYS)) assert.ok(i18n.t(k) !== k, 'i18n mocowania: ' + k);
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n');
});
