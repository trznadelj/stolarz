// S610: okapy do zabudowy (wpuszczane w szafkę nad blatem) — brak widocznego komina/tunelu; wariant kominkowy zostaje dla wyspowego/kominkowego.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as decorations from '../../public/js/decorations.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { buildRefKitchen, ensureRefMaterials } from '../../public/js/demo-kuchnie-ref.js';
import { MIESZKANIE_FURNISH } from '../../public/js/rooms-data.js';
import fs from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const boxOf = (g) => { const b = new THREE.Box3().setFromObject(g); return { minY: b.min.y, maxY: b.max.y, minZ: b.min.z, maxZ: b.max.z, minX: b.min.x, maxX: b.max.x }; };

test('S610: szablon szafka-pod-okap — okap wpuszczany w szafkę, bez komina-tunelu przed frontem', () => {
  resetStore(store);
  const tpl = templates.getTemplate('szafka-pod-okap');
  assert.ok(tpl, 'szablon szafka-pod-okap');
  const els = templates.generateFor('szafka-pod-okap', Object.assign({}, tpl.defaults, { width: 600, height: 700, depth: 320, shelfCount: 1, materialId: 'm-white18' }));
  assert.equal(els.filter((e) => e.appliance === 'hood').length, 0, 'brak appliance hood (widoczny komin/tunel)');
  const hb = els.find((e) => e.appliance === 'hoodbuilt');
  assert.ok(hb, 'jest okap podszafkowy (hoodbuilt)');
  assert.equal(hb.height, 62, 'smukły wkład 62 mm');
  assert.equal(hb.transform.y, -62, 'pod dnem szafki (y = -62)');
  const doors = els.filter((e) => e.type === 'door');
  assert.ok(doors.length >= 2, 'fronty szafki nad okapem zostają (zasłaniają korpus)');
  const doorFront = Math.max.apply(null, doors.map((d) => d.transform.z + d.thickness / 2));
  assert.ok(hb.transform.z + hb.depth / 2 < doorFront, 'korpus okapu schowany za płaszczyzną frontów szafki');
  const doorsLow = Math.min.apply(null, doors.map((d) => d.transform.y - d.height / 2));
  assert.ok(doorsLow <= 10, 'front szafki dochodzi do dołu szafki (zakrywa okap od przodu; luz ' + (Math.round(doorsLow * 10) / 10) + ' mm)');
  // hood:false nadal bez okapu
  const noHood = templates.generateFor('szafka-pod-okap', Object.assign({}, tpl.defaults, { width: 600, height: 700, hood: false }));
  assert.equal(noHood.filter((e) => e.appliance === 'hoodbuilt' || e.appliance === 'hood').length, 0, 'hood:false bez okapu');
});

test('S610: geometria wkładu okapu — tylko spód widoczny (filtry/lampki), korpus cofnięty; brak paska z przodu', () => {
  const g = new THREE.Group();
  applianceGroup({ appliance: 'hoodbuilt', width: 520, height: 62, depth: 290, materialId: 'm-white18' }, g);
  const b = boxOf(g);
  assert.ok(b.minY >= 0 && b.maxY <= 62.01, 'wkład w obrysie 62 mm (y ' + b.minY.toFixed(1) + '..' + b.maxY.toFixed(1) + ')');
  assert.ok(b.maxZ <= 290 / 2 - 10, 'przód korpusu cofnięty za lico szafki (maxZ=' + b.maxZ.toFixed(1) + ' < 145)');
  const meshes = [];
  g.traverse((o) => { if (o.isMesh) meshes.push(o); });
  assert.ok(meshes.length >= 10, 'korpus + rama + siatka filtrów + 2 lampki + pasek (jest ' + meshes.length + ' siatek)');
  // elementy od spodu: rama filtru i pręty siatki są nisko (y < 15)
  const low = meshes.filter((m) => m.position.y < 15);
  assert.ok(low.length >= 7, 'siatka filtrów i lampki pod szafką (jest ' + low.length + ' niskich siatek)');
  assert.ok(meshes.some((m) => m.material && m.material.emissiveIntensity > 0), 'lampki pod szafką (emisyjne)');
  // brak paska sterowania z przodu (stary: z = d/2 + 3 = 148)
  assert.ok(meshes.every((m) => m.position.z < 145), 'żaden element nie wystaje z przodu za lico (max z ' + Math.max(...meshes.map((m) => m.position.z)).toFixed(1) + ')');
  const src = read('public/js/appliances.js');
  assert.ok(!src.includes("d / 2 + 3)); // pasek sterowania z przodu"), 'usunięty pasek sterowania z przodu');
});

test('S610: kuchnie (ref, Mieszkanie w bloku) — okap do zabudowy zamiast tunelu; komin zostaje dla wyspowego/kominkowego', () => {
  // kuchnia-ref-03 (przykład z kreatora): bez widocznego komina, jest wkład pod szafką
  resetStore(store);
  store.setState(store.emptyState('t'));
  ensureRefMaterials();
  buildRefKitchen('kuchnia-ref-03');
  const els = store.state.elements || [];
  assert.equal(els.filter((e) => e.appliance === 'hood').length, 0, 'kuchnia-ref: bez widocznego komina-tunelu');
  assert.ok(els.some((e) => e.appliance === 'hoodbuilt'), 'kuchnia-ref: okap do zabudowy (hoodbuilt)');
  // Mieszkanie w bloku: szafka-pod-okap (1500–2600) generuje wkład, nie komin
  const okap = MIESZKANIE_FURNISH.find((f) => f.kind === 'szafka-pod-okap');
  assert.ok(okap, 'Mieszkanie: szafka-pod-okap');
  const tpl = templates.getTemplate('szafka-pod-okap');
  const mEls = templates.generateFor('szafka-pod-okap', Object.assign({}, tpl.defaults, okap.overrides || {}, { materialId: 'm-ash-white18' }));
  assert.equal(mEls.filter((e) => e.appliance === 'hood').length, 0, 'Mieszkanie: bez komina-tunelu');
  assert.ok(mEls.some((e) => e.appliance === 'hoodbuilt'), 'Mieszkanie: wkład okapu w szafce');
  // Źródło: postOkap nie dodaje już appliance 'hood' (komin przed frontami)
  const cp = read('public/js/cabinet-presets.js');
  assert.ok(!/postOkap[\s\S]*?appliance: 'hood'/.test(cp.slice(cp.indexOf('function postOkap'), cp.indexOf('function postWitryna'))), 'postOkap bez appliance hood');
  // Wariant kominkowy zostaje: dekoracja 'okap' (komin) i 'okap-wyspowy' (wyspa z kominem i linkami)
  const okapDec = decorations.decorationById('okap');
  const islDec = decorations.decorationById('okap-wyspowy');
  assert.equal(okapDec && okapDec.proc, 'hood', 'dekor okap kominkowy zostaje');
  assert.equal(islDec && islDec.proc, 'hood-island', 'dekor okap wyspowy zostaje');
  const gc = new THREE.Group();
  applianceGroup({ appliance: 'hood', width: 600, height: 950, depth: 520 }, gc);
  assert.ok(boxOf(gc).maxY >= 900, 'okap kominkowy ma komin do sufitu (wariant zostaje)');
  const gi = new THREE.Group();
  applianceGroup({ appliance: 'hood-island', width: 900, height: 900, depth: 500 }, gi);
  assert.ok(boxOf(gi).maxY >= 850, 'okap wyspowy ma komin do sufitu (wariant zostaje)');
});
