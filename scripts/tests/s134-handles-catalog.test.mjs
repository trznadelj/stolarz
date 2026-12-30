import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as catalog from '../../public/js/element-catalog.js';
import * as handles from '../../public/js/handles.js';
import { makeHandleGroup, handleMaterialFor } from '../../public/js/scene-handles.js';
import { tIn, checkI18nParity } from '../../public/js/i18n.js';

const ROOT = new URL('../../', import.meta.url);

function handleEl(extra) {
  return Object.assign({ type: 'drawer', width: 600, height: 160, handle: true }, extra || {});
}
function bboxOf(g) { return new THREE.Box3().setFromObject(g); }
function meshes(g) { const out = []; g.traverse((o) => { if (o.isMesh) out.push(o); }); return out; }

test('S134: katalog uchwytów i gałek - typy, rozstawy, średnice, kolory PBR, i18n', () => {
  assert.ok(catalog.ELEMENT_CATEGORIES.some((c) => c.id === 'handles'));
  assert.ok(catalog.ELEMENT_CATEGORIES.some((c) => c.id === 'knobs'));
  assert.deepEqual(catalog.HANDLE_TYPES.map((t) => t.id), ['bar', 'arc', 'square', 'edge', 'inset', 'hexa', 'flexa', 'rail', 'profil3d']);
  assert.deepEqual(catalog.KNOB_TYPES.map((t) => t.id), ['round', 'tbar', 'ceramic', 'crystal']);
  assert.deepEqual(catalog.HANDLE_SPACINGS, [96, 128, 160, 192, 256]);
  assert.deepEqual(catalog.KNOB_DIAMETERS, [30, 35]);
  assert.equal(catalog.DEFAULT_HANDLE_TYPE, 'bar');
  assert.equal(catalog.DEFAULT_KNOB_TYPE, 'round');
  assert.equal(catalog.DEFAULT_HANDLE_SPACING, 128);
  assert.equal(catalog.DEFAULT_KNOB_DIAMETER, 30);
  assert.equal(catalog.HANDLE_LENGTH_ALLOWANCE, 28);
  // długość = rozstaw + zapas
  assert.equal(catalog.handleLengthForSpacing(96), 124);
  assert.equal(catalog.handleLengthForSpacing(128), 156);
  assert.equal(catalog.handleLengthForSpacing(256), 284);
  assert.equal(catalog.handleLengthForSpacing('zle'), 156);
  // wykończenia PBR
  assert.deepEqual(catalog.HANDLE_FINISH_IDS, ['chrome', 'black', 'brushedSteel', 'brass', 'gold']);
  assert.ok(catalog.KNOB_FINISH_IDS.includes('ceramicWhite'), 'biała ceramika dla gałek');
  assert.ok(!catalog.HANDLE_FINISH_IDS.includes('ceramicWhite'), 'ceramika tylko dla gałek');
  const f = catalog.HANDLE_FINISHES;
  assert.ok(f.chrome.metalness >= 0.9 && f.chrome.roughness <= 0.2);
  assert.ok(f.black.roughness >= 0.5 && f.black.metalness <= 0.6);
  assert.ok(f.brushedSteel.roughness > f.chrome.roughness);
  assert.ok(f.brass.metalness >= 0.8);
  assert.ok(f.gold.metalness >= 0.9 && f.gold.hex !== f.brass.hex);
  assert.ok(f.ceramicWhite.metalness <= 0.1 && f.ceramicWhite.roughness <= 0.35);
  for (const id of Object.keys(catalog.HANDLE_FINISHES)) {
    assert.ok(tIn(f[id].labelKey, 'pl') !== f[id].labelKey && tIn(f[id].labelKey, 'en') !== f[id].labelKey, 'i18n: ' + id);
    assert.notEqual(tIn(f[id].labelKey, 'pl'), tIn(f[id].labelKey, 'en'), 'PL/EN różne: ' + id);
  }
  for (const t of catalog.ALL_HANDLE_TYPES) {
    assert.ok(t.width > 0 && t.height > 0 && t.depth > 0, t.id + ': wymiary dodatnie');
    assert.equal(t.proc, 'handle');
    assert.ok(t.colors.length >= 5 && t.colors.includes(t.defaultColor), t.id + ': kolory');
    assert.ok(tIn(t.labelKey, 'pl') !== t.labelKey && tIn(t.labelKey, 'en') !== t.labelKey, t.id + ': i18n');
    assert.notEqual(tIn(t.labelKey, 'pl'), tIn(t.labelKey, 'en'), t.id + ': PL/EN różne');
  }
  // uchwyty: 2 otwory (poza krawędziowym 0), gałki: 1 otwór
  for (const t of catalog.HANDLE_TYPES) {
    assert.ok(t.colors.every((c) => catalog.HANDLE_FINISHES[c]), t.id + ': kolory z HANDLE_FINISHES');
    const noHoles = ['edge', 'inset', 'hexa', 'profil3d'].includes(t.id);
    assert.equal(t.mountHoles, noHoles ? 0 : 2, t.id + ': liczba otworów');
    if (noHoles) {
      assert.deepEqual(t.spacings, [], t.id + ': bez rozstawu');
    } else {
      assert.ok(t.spacings.length > 0, t.id + ': ma rozstawy');
      assert.equal(t.width, t.defaultSpacing + catalog.HANDLE_LENGTH_ALLOWANCE, t.id + ': długość = rozstaw + zapas');
      if (t.id !== 'rail') assert.deepEqual(t.spacings, catalog.HANDLE_SPACINGS, t.id + ': standardowe rozstawy');
    }
  }
  for (const t of catalog.KNOB_TYPES) {
    assert.ok(t.colors.every((c) => catalog.KNOB_FINISH_IDS.includes(c)));
    if (t.id === 'ceramic') assert.ok(t.colors.includes('ceramicWhite') && t.defaultColor === 'ceramicWhite');
    assert.equal(t.mountHoles, 1);
    assert.deepEqual(t.diameters, [30, 35]);
    assert.ok(t.width >= 30 && t.width <= 40, t.id + ': gabaryt gałki');
  }
  assert.equal(catalog.handleTypeById('arc').category, 'handles');
  assert.equal(catalog.handleTypeById('ceramic').category, 'knobs');
  assert.equal(catalog.handleTypeById('nie-ma'), null);
  assert.equal(catalog.normalizeHandleType('nie-ma'), 'bar');
  assert.equal(catalog.normalizeHandleType('nie-ma', 'round'), 'round');
  assert.ok(catalog.isKnobType('tbar') && !catalog.isKnobType('square'));
  assert.equal(catalog.normalizeHandleSpacing('x'), 128);
  assert.equal(catalog.normalizeKnobDiameter(99), 30);
  assert.equal(catalog.normalizeHandleFinish('ceramicWhite', 'bar'), 'black', 'ceramika niedozwolona dla uchwytu');
  assert.equal(catalog.normalizeHandleFinish(undefined, 'ceramic'), 'ceramicWhite');
  assert.equal(catalog.normalizeHandleFinish('zle', 'round'), 'black');
  // wpisy wspólnego katalogu
  const hs = catalog.catalogByCategory('handles');
  const ks = catalog.catalogByCategory('knobs');
  assert.equal(hs.length, 9);
  assert.equal(ks.length, 4);
  assert.ok(catalog.catalogEntryById('handle-bar'));
  assert.ok(catalog.catalogEntryById('knob-ceramic'));
  const json = JSON.parse(JSON.stringify(catalog.ELEMENT_CATALOG));
  const ids = new Set();
  for (const e of json) {
    assert.ok(!ids.has(e.id), 'duplikat id: ' + e.id);
    ids.add(e.id);
    if (e.category !== 'handles' && e.category !== 'knobs') continue;
    assert.ok(e.name && e.name.pl && e.name.en, e.id + ': nazwa PL/EN');
    assert.equal(tIn(e.labelKey, 'pl'), e.name.pl, e.id + ': i18n PL');
    assert.equal(tIn(e.labelKey, 'en'), e.name.en, e.id + ': i18n EN');
    assert.equal(e.proc, 'handle');
    assert.equal(e.model, null);
    assert.ok(e.dimensions.width > 0 && e.dimensions.height > 0 && e.dimensions.depth > 0);
    assert.ok(e.colors.includes(e.defaultColor));
    assert.ok(!('price' in e) && !('cost' in e) && !('cena' in e), e.id + ': bez cen zakupu');
    if (e.category === 'handles') { assert.ok(Array.isArray(e.spacings) && typeof e.mountHoles === 'number'); }
    else { assert.ok(Array.isArray(e.diameters) && e.diameters.includes(e.defaultDiameter)); }
  }
});

test('S134: geometria uchwytów - pręt, łuk C, kwadrat 10x10, krawędziowy (bbox i rozstaw)', () => {
  for (const sp of catalog.HANDLE_SPACINGS) {
    const g = makeHandleGroup(handleEl({ handleType: 'bar', handleColor: 'chrome', handleLen: sp }), true, 400);
    const bb = bboxOf(g);
    assert.ok(Math.abs((bb.max.x - bb.min.x) - (sp + 28)) < 0.5, 'pręt ' + sp + ': długość = cc + 28 (' + (bb.max.x - bb.min.x).toFixed(1) + ')');
    assert.ok(bb.max.z > 20 && bb.max.z <= 32.5, 'pręt ' + sp + ': występ do przodu (' + bb.max.z.toFixed(1) + ')');
    assert.ok(Math.abs(bb.min.z) < 2, 'pręt ' + sp + ': licuje z frontem');
    const parts = meshes(g).map((m) => m.userData.handlePart);
    assert.ok(parts.filter((p) => p === 'post').length === 2 && parts.includes('grip'), 'pręt: 2 nóżki + drążek');
    assert.equal(g.userData.handleSpec.shape, 'bar');
  }
  // łuk / pałąk C: głębszy niż pręt, wygięta rurka
  const arc = makeHandleGroup(handleEl({ handleType: 'arc', handleLen: 128 }), true, 400);
  const ab = bboxOf(arc);
  assert.ok(ab.max.z > 34 && ab.max.z <= 44.5, 'łuk: głęboki (' + ab.max.z.toFixed(1) + ')');
  assert.ok(ab.max.x - ab.min.x >= 128 && ab.max.x - ab.min.x <= 128 + 28 + 1, 'łuk: szerokość w obrysie');
  assert.ok(meshes(arc).some((m) => m.geometry.type === 'TubeGeometry'), 'łuk: TubeGeometry');
  // kwadrat 10x10: prostokątny przekrój
  const sq = makeHandleGroup(handleEl({ handleType: 'square', handleLen: 160 }), true, 400);
  const sb = bboxOf(sq);
  assert.ok(Math.abs((sb.max.x - sb.min.x) - (160 + 28)) < 0.5, 'kwadrat: długość = cc + 28');
  assert.ok(meshes(sq).some((m) => m.geometry.type === 'BoxGeometry'), 'kwadrat: BoxGeometry 10x10');
  assert.ok(sb.max.z > 20 && sb.max.z <= 32.5);
  // krawędziowy: bez otworów, listwa przy krawędzi
  const edge = makeHandleGroup(handleEl({ handleType: 'edge', handleColor: 'brushedSteel' }), true, 400);
  const eb = bboxOf(edge);
  assert.ok(eb.max.x - eb.min.x <= 221 && eb.max.x - eb.min.x >= 60, 'krawędziowy: długość listwy (' + (eb.max.x - eb.min.x).toFixed(0) + ')');
  assert.ok(eb.max.z <= 15.5, 'krawędziowy: płytki (' + eb.max.z.toFixed(1) + ')');
  assert.equal(handles.handleHoleSpacing(handles.handleSpecFor({ handleType: 'edge' }), 400), 0);
  // ograniczenie szerokości frontu przycina rozstaw
  const short = makeHandleGroup(handleEl({ handleType: 'bar', handleLen: 256 }), true, 150);
  assert.ok(bboxOf(short).max.x - bboxOf(short).min.x <= 150 + 28 + 1, 'krótki front: rozstaw przycięty');
});

test('S134: geometria gałek - okrągła, T-bar, ceramiczna/muszla, kryształowa', () => {
  const dims = { round: 30, tbar: 40, ceramic: 35, crystal: 30 };
  for (const t of catalog.KNOB_TYPES) {
    const g = makeHandleGroup(handleEl({ handleType: t.id, handleDia: t.defaultDiameter }), true, 400);
    const bb = bboxOf(g);
    const dx = bb.max.x - bb.min.x, dy = bb.max.y - bb.min.y, dz = bb.max.z - bb.min.z;
    assert.ok(dx <= t.width + 0.5 && dy <= t.height + 0.5 && dz <= t.depth + 0.5, t.id + ': bbox w obrysie (' + [dx, dy, dz].map((v) => v.toFixed(1)).join('x') + ' vs ' + [t.width, t.height, t.depth].join('x') + ')');
    assert.ok(dz >= 24, t.id + ': wypukła gałka (' + dz.toFixed(1) + ' mm)');
    assert.ok(Math.abs(bb.min.z) < 1.5, t.id + ': podstawa przy froncie');
    assert.ok(meshes(g).length >= 2, t.id + ': szyjka + główka');
    assert.equal(g.userData.handleSpec.shape, t.id);
  }
  // średnica 30 vs 35 zmienia szerokość gałki okrągłej
  const k30 = bboxOf(makeHandleGroup(handleEl({ handleType: 'round', handleDia: 30 }), true, 400));
  const k35 = bboxOf(makeHandleGroup(handleEl({ handleType: 'round', handleDia: 35 }), true, 400));
  assert.ok(Math.abs((k35.max.x - k35.min.x) - 35) < 0.5 && Math.abs((k30.max.x - k30.min.x) - 30) < 0.5, 'gałka Ø 30/35');
  // T-bar: poprzeczka 40 mm
  const tb = bboxOf(makeHandleGroup(handleEl({ handleType: 'tbar' }), true, 400));
  assert.ok(Math.abs((tb.max.x - tb.min.x) - 40) < 0.5, 'T-bar: szerokość 40 mm');
  // ceramiczna: kula z szyjką
  const cer = makeHandleGroup(handleEl({ handleType: 'ceramic', handleColor: 'ceramicWhite', handleDia: 35 }), true, 400);
  assert.ok(meshes(cer).some((m) => m.geometry.type === 'SphereGeometry'), 'ceramiczna: kula');
  // kryształowa: przezroczysta główka
  const cry = makeHandleGroup(handleEl({ handleType: 'crystal', handleColor: 'chrome' }), true, 400);
  assert.ok(meshes(cry).some((m) => m.material && m.material.transparent === true && m.material.opacity < 1), 'kryształ: przezroczysty materiał');
  // otwory: gałka = 1 otwór w środku
  for (const id of catalog.KNOB_TYPE_IDS) {
    const spec = handles.handleSpecFor({ handleType: id });
    assert.equal(spec.type, 'knob');
    assert.deepEqual(handles.handleHoleOffsets(spec, true, 400), [{ x: 0, y: 0 }]);
  }
});

test('S134: kolory/wykończenia PBR zmieniają materiał geometrii', () => {
  for (const finId of catalog.HANDLE_FINISH_IDS) {
    const fin = catalog.HANDLE_FINISHES[finId];
    for (const shape of ['bar', 'arc', 'square', 'edge', 'round', 'tbar', 'ceramic', 'crystal']) {
      const g = makeHandleGroup(handleEl({ handleType: shape, handleColor: finId, handleLen: 128 }), true, 400);
      let found = null;
      g.traverse((o) => {
        if (!o.isMesh || found) return;
        const m = o.material;
        if (m && m.color && m.color.getHex() === fin.hex && Math.abs(m.metalness - fin.metalness) < 1e-6 && Math.abs(m.roughness - fin.roughness) < 1e-6) found = m;
      });
      assert.ok(found, shape + '/' + finId + ': materiał PBR wg wykończenia');
    }
  }
  // biała ceramika
  const cw = catalog.HANDLE_FINISHES.ceramicWhite;
  const cg = makeHandleGroup(handleEl({ handleType: 'ceramic', handleColor: 'ceramicWhite' }), true, 400);
  assert.ok(meshes(cg).some((m) => m.material.color.getHex() === cw.hex && m.material.metalness === cw.metalness), 'ceramika biała: materiał');
  // nieznany kolor → domyślny typu (czarny dla pręta)
  const bad = makeHandleGroup(handleEl({ handleType: 'bar', handleColor: 'nie-ma' }), true, 400);
  assert.equal(bad.userData.handleSpec.finishId, 'black');
});

test('S134: warianty wg rozstawu/typu - uchwyty pionowe i domyślne bez regresji', () => {
  // pionowy uchwyt obraca geometrię o 90° (rozstaw wzdłuż Y)
  const gv = makeHandleGroup(handleEl({ handleType: 'bar', handleLen: 192 }), false, 400);
  const bb = bboxOf(gv);
  assert.ok(Math.abs((bb.max.y - bb.min.y) - (192 + 28)) < 0.5, 'pionowy: rozstaw w Y');
  // stare modele bez nowych pól działają jak dotąd
  const legacy = handles.handleSpecFor({ handleModel: 'bar-128-black' });
  assert.ok(!legacy.config && legacy.type === 'bar' && legacy.len === 128);
  const lg = makeHandleGroup({ handleModel: 'bar-128-black' }, true, 400);
  const lb = bboxOf(lg);
  assert.ok(Math.abs((lb.max.x - lb.min.x) - 156) < 0.5, 'legacy bar-128: długość 156');
  assert.ok(!lg.userData.handleSpec.config, 'legacy: bez trybu katalogowego');
  const lk = makeHandleGroup({ handleModel: 'knob-black' }, true, 400);
  assert.ok(bboxOf(lk).max.x - bboxOf(lk).min.x <= 30.5, 'legacy gałka 30');
  assert.equal(handles.handleSpecFor({ handleModel: 'gola' }).type, 'gola');
  assert.equal(handles.handleSpecFor({ handle: false }).type, 'none');
  assert.equal(meshes(makeHandleGroup({ handle: false, handleType: 'bar' }, true, 400)).length, 0, 'handle:false → brak geometrii');
  // domyślny model bez pól = bar-128-black
  assert.equal(handles.handleSpecFor({}).id, 'bar-128-black');
  // nowe pole koloru na starym modelu: kształt z modelu, nowy kolor
  const mixed = handles.handleSpecFor({ handleModel: 'knob-black', handleColor: 'gold' });
  assert.ok(mixed.config && mixed.shape === 'round' && mixed.finishId === 'gold');
  const mixed2 = handles.handleSpecFor({ handleModel: 'profile-alu', handleLen: 160 });
  assert.ok(mixed2.config && mixed2.shape === 'edge' && mixed2.type === 'profile');
  // drilling: 2 otwory w rozstawie nowego uchwytu
  const spec = handles.handleSpecFor({ handleType: 'square', handleLen: 160 });
  assert.equal(handles.handleHoleSpacing(spec, 400), 160);
  const offs = handles.handleHoleOffsets(spec, true, 400);
  assert.deepEqual(offs, [{ x: -80, y: 0 }, { x: 80, y: 0 }]);
  const offsV = handles.handleHoleOffsets(spec, false, 400);
  assert.deepEqual(offsV, [{ x: 0, y: -80 }, { x: 0, y: 80 }]);
});

test('S134: panel właściwości i i18n - wybór typu, koloru, rozstawu i średnicy', () => {
  const propsSrc = fs.readFileSync(new URL('public/js/props.js', ROOT), 'utf8');
  for (const id of ['p-handle-type', 'p-handle-color', 'p-handle-len', 'p-handle-dia', 'p-handlemodel']) {
    assert.ok(propsSrc.includes("'" + id + "'"), 'props.js: ' + id);
  }
  assert.ok(/el\.handleType = v/.test(propsSrc), 'props.js: zapis el.handleType');
  assert.ok(/el\.handleColor = v/.test(propsSrc), 'props.js: zapis el.handleColor');
  assert.ok(/el\.handleLen = Number/.test(propsSrc), 'props.js: zapis el.handleLen');
  assert.ok(/el\.handleDia = Number/.test(propsSrc), 'props.js: zapis el.handleDia');
  assert.ok(/HANDLE_TYPES\.map/.test(propsSrc) && /KNOB_TYPES\.map/.test(propsSrc), 'props.js: lista typów z katalogu');
  assert.ok(/HANDLE_SPACINGS/.test(propsSrc) && /curType\.spacings/.test(propsSrc), 'props.js: rozstawy z katalogu (per typ)');
  // S462: copiedStyle ma teraz handleOverride między handleModel i handleType (S294: jawne nadpisanie uchwytu)
  assert.ok(/handleModel: src\.handleModel \|\| null/.test(propsSrc) && /handleOverride: src\.handleOverride === true/.test(propsSrc) && /handleType: src\.handleType \|\| null/.test(propsSrc), 'props.js: kopiowanie stylu obejmuje uchwyt (model, override, typ, kolor, rozstaw, średnica)');
  const p = checkI18nParity();
  assert.equal(p.ok, true);
  const keys = ['cat.handles', 'cat.knobs', 'p.handleShape', 'p.handleColor', 'p.handleSpacing', 'p.handleDia', 'p.handleDefault'];
  for (const t of catalog.ALL_HANDLE_TYPES) keys.push(t.labelKey);
  for (const f of Object.keys(catalog.HANDLE_FINISHES)) keys.push(catalog.HANDLE_FINISHES[f].labelKey);
  for (const k of keys) {
    assert.ok(tIn(k, 'pl') !== k && tIn(k, 'en') !== k, 'i18n: ' + k);
    assert.notEqual(tIn(k, 'pl'), tIn(k, 'en'), 'i18n PL/EN różne: ' + k);
  }
});
