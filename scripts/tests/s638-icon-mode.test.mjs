// S638: ?icon= — (1) miska-oliwki (wow-bowl, dekoracja proceduralna bez modelu GLB) nie może wywalać boot-error;
// (2) szafka-wiszaca-szklana w ikonie pokazuje szklane skrzydła (m-glass4), a nie domyślne drewno.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import { readAppSrc } from './app-src.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as decorations from '../../public/js/decorations.js';
import { buildWowAppliance } from '../../public/js/wow-ceramics.js';

const APP = readAppSrc();

test('S638 (1): miska-oliwki (?icon=) — dekoracja proceduralna wow-bowl bez modelu, ścieżka ikon bezpieczna', () => {
  const dec = decorations.decorationById('miska-oliwki');
  assert.ok(dec, 'dekoracja miska-oliwki w katalogu');
  assert.equal(dec.proc, 'wow-bowl', 'procedura wow-bowl');
  assert.ok(!dec.model || typeof dec.model !== 'string', 'brak modelu GLB w wpisie dekoracji');
  // bootIcon: ładuje model tylko dla niepustego stringa (brak modelu = bez loadModels / bez wyjątku)
  const boot = APP.slice(APP.indexOf('function bootIcon(kind)'), APP.indexOf('function bootRoomIcon(slug)'));
  assert.ok(boot.includes("const hasModel = typeof dec.model === 'string' && dec.model.length > 0;"), 'bootIcon: guard na brak modelu');
  assert.ok(boot.includes('if (hasModel) scene.loadModels([dec.model]);'), 'bootIcon: loadModels tylko dla istniejącego modelu');
  assert.ok(!boot.includes('scene.loadModels([dec.model]);') || !/if \(dec\.model\) scene\.loadModels/.test(boot), 'brak starego bezpośredniego wywołania');
  assert.ok(boot.includes('store.state.elements = [decorationElement(dec, 0, 0, 0, 0)];'), 'bootIcon: buduje element dekoracji (procedura wow-bowl)');
  // bezpieczny materiał w decorationElement (pusta lista materiałów nie rzuca wyjątku)
  assert.ok(APP.includes("(store.state.materials && store.state.materials[0] && store.state.materials[0].id) || 'm-white18'"), 'decorationElement: fallback materiału');
  // geometria wow-bowl buduje się w Node bez wyjątku i ma siatki (misa + oliwki)
  resetStore(store);
  const wg = buildWowAppliance(THREE, { appliance: 'wow-bowl', width: dec.width, height: dec.height, depth: dec.depth, color: dec.color, fill: dec.fill });
  assert.ok(wg && typeof wg.traverse === 'function', 'buildWowAppliance zwraca grupę dla wow-bowl');
  let meshes = 0; wg.traverse((o) => { if (o && o.isMesh) meshes++; });
  assert.ok(meshes >= 10, 'misa + oliwki (siatki: ' + meshes + ')');
  const box = new THREE.Box3().setFromObject(wg);
  const size = box.getSize(new THREE.Vector3());
  assert.ok(size.x > 100 && size.y > 40 && size.z > 100, 'miska ma sensowne wymiary (' + Math.round(size.x) + '×' + Math.round(size.y) + '×' + Math.round(size.z) + ')');
});

test('S638 (2): szafka-wiszaca-szklana (?icon=) — szklane skrzydła m-glass4, drewno tylko dla korpusu', () => {
  resetStore(store);
  const pd = templates.PARAM_DEFS['szafka-wiszaca-szklana'];
  assert.ok(pd, 'szablon w PARAM_DEFS');
  assert.equal(pd.params.doorMaterialId, 'm-glass4', 'szablon: szyby m-glass4');
  const els = templates.generateFor('szafka-wiszaca-szklana', Object.assign({}, pd.params));
  const doors = els.filter((e) => e.type === 'door');
  assert.equal(doors.length, 2, '2 szklane skrzydła');
  for (const d of doors) {
    assert.equal(d.materialId, 'm-glass4', 'skrzydło w szkle m-glass4');
    assert.equal(d.glassFront, true, 'flaga glassFront');
    assert.equal(d.hingeType, 'glass', 'zawiasy szklane');
  }
  const panels = els.filter((e) => e.type === 'panel');
  assert.ok(panels.length >= 6, 'korpus (panele)');
  // bootIcon: nadpisuje drewnem tylko elementy nie-szklane (szklane skrzydła zostają w m-glass4)
  const boot = APP.slice(APP.indexOf('function bootIcon(kind)'), APP.indexOf('function bootRoomIcon(slug)'));
  assert.ok(boot.includes("const isGlass = e.glassFront === true || e.glass === true || /glass/i.test(String(e.materialId || ''));"), 'bootIcon: rozpoznaje szklane elementy');
  assert.ok(boot.includes('if (!isGlass) e.materialId = wood.id;'), 'bootIcon: drewno tylko dla nie-szklanych');
  assert.ok(!boot.includes('els.forEach((e) => { e.materialId = wood.id; })'), 'brak starego nadpisywania wszystkich materiałów drewnem');
  // symulacja logiki bootIcon — skrzydła zostają szkłem, korpus dostaje drewno
  const wood = store.state.materials.find((m) => m.kind === 'wood');
  assert.ok(wood, 'materiał drewna w domyślnych');
  const out = els.map((e) => {
    const isGlass = e.glassFront === true || e.glass === true || /glass/i.test(String(e.materialId || ''));
    return isGlass ? e.materialId : wood.id;
  });
  assert.deepEqual(out.filter((m) => m === 'm-glass4').length, 2, 'ikona: 2 szklane skrzydła');
  assert.ok(out.filter((m) => m === wood.id).length >= 6, 'ikona: korpus drewniany');
  assert.ok(APP.split(/\r?\n/).length < 5400, 'app.js < 5400 linii');
});
