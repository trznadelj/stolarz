// S457: materiał frontów szuflad w Kreatorze mebla (cb-mat-front) — fronty szuflad w materiale frontów,
// korpus/skrzynia w materiale korpusu; BOM, rozkrój i 3D; także szafa przesuwna i wstawianie do projektu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as model from '../../public/js/cabinet-model.js';
import * as presets from '../../public/js/cabinet-presets.js';
import * as cabinet from '../../public/js/cabinet.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as scene from '../../public/js/scene.js';
import * as i18n from '../../public/js/i18n.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const BODY = 'm-white18';
const FRONT = 'm-sonoma18';

function setup(kind, bodyMat, frontMat) {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  const tpl = templates.getTemplate(kind || 'komoda');
  const params = Object.assign({}, tpl.defaults, { materialId: bodyMat || BODY });
  const cfg = model.normalizeCabinetConfig(presets.getCabinetPreset(kind || 'komoda').build(params));
  cfg.materialId = bodyMat || BODY;
  cfg.doorMaterialId = frontMat === undefined ? FRONT : frontMat;
  const grp = cabinet.placeCabinetConfig(cfg, { x: 0, z: 0, ry: 0 });
  return { grp, cfg, els: store.state.elements.filter((e) => e.groupId === grp.id) };
}

test('S457: komoda (same szuflady, 0 drzwi) — fronty szuflad dostają materiał frontów, korpus zostaje na materiale korpusu', () => {
  const { grp, els } = setup('komoda', BODY, FRONT);
  assert.ok(grp && grp.id, 'mebel wstawiony do projektu');
  const drawers = els.filter((e) => e.type === 'drawer');
  const doors = els.filter((e) => e.type === 'door');
  assert.equal(doors.length, 0, 'komoda: 0 drzwi');
  assert.equal(drawers.length, 4, 'komoda: 4 szuflady');
  for (const d of drawers) {
    assert.equal(d.materialId, BODY, 'skrzynia szuflady w materiale korpusu');
    assert.equal(d.frontMaterial, FRONT, 'front szuflady w materiale frontów');
  }
  // płyty korpusu bez zmian
  assert.equal(els.filter((e) => e.type === 'panel').every((p) => p.materialId === BODY), true, 'korpus w materiale korpusu');

  // BOM: wiersze frontów w materiale frontów, boki/tył/dno w materiale korpusu; podsumowanie materiałów ma oba
  const b = bom.computeBOM();
  const frontRows = b.rows.filter((r) => r.elType === 'drawer' && r.part === 'front');
  const otherRows = b.rows.filter((r) => r.elType === 'drawer' && r.part !== 'front');
  assert.equal(frontRows.length, 4, 'BOM: 4 fronty szuflad');
  assert.equal(frontRows.every((r) => r.matId === FRONT), true, 'BOM: fronty w materiale frontów (' + [...new Set(frontRows.map((r) => r.matId))].join(',') + ')');
  assert.equal(frontRows.every((r) => /Light Vintage Oak|Sonoma|Dąb/i.test(r.mat || '')), true, 'BOM: nazwa materiału frontu');
  assert.equal(otherRows.length > 0 && otherRows.every((r) => r.matId === BODY), true, 'BOM: reszta szuflad w materiale korpusu');
  const mats = b.materials.map((m) => m.name).join(',');
  assert.ok(/Light Vintage Oak/.test(mats), 'BOM materiały: jest materiał frontów (' + mats + ')');
  assert.ok(/Biała/.test(mats), 'BOM materiały: jest materiał korpusu');
  const matFrontSum = b.materials.find((m) => m.name === 'Light Vintage Oak');
  assert.ok(matFrontSum && matFrontSum.count >= 4, 'BOM: materiał frontów liczy fronty (' + (matFrontSum && matFrontSum.count) + ')');

  // rozkrój: formatki frontów w materiale frontów; reszta w korpusie; materiał z usłojeniem nie może się obracać
  const panels = cut.collectPanels();
  const cutFronts = panels.filter((p) => /front/i.test(p.name));
  const cutOthers = panels.filter((p) => /front/i.test(p.name) === false);
  assert.equal(cutFronts.length, 4, 'cut: 4 formatki frontów');
  assert.equal(cutFronts.every((p) => p.matId === FRONT), true, 'cut: fronty w materiale frontów');
  assert.equal(cutOthers.some((p) => /bok|tył|dno/i.test(p.name)), true, 'cut: są części skrzyni');
  assert.equal(cutOthers.filter((p) => /bok|tył|dno/i.test(p.name)).every((p) => p.matId === BODY), true, 'cut: skrzynia w materiale korpusu');
  assert.equal(cutFronts.every((p) => p.rotatable === false), true, 'cut: front z usłojeniem nieobracalny');
});

test('S457: 3D — front szuflady w materiale frontów, skrzynia w materiale korpusu', () => {
  const { els } = setup('komoda', BODY, FRONT);
  const d = els.find((e) => e.type === 'drawer');
  assert.ok(d, 'jest szuflada');
  const g = scene.elementGroup(d);
  const names = [];
  g.traverse((o) => { if (o.isMesh && o.material && o.material.name) names.push(o.material.name); });
  assert.ok(names.some((n) => String(n).split(':')[0] === FRONT), '3D: mesh frontu ma materiał frontów (' + [...new Set(names)].join(',') + ')');
  assert.ok(names.some((n) => String(n).split(':')[0] === BODY), '3D: skrzynia ma materiał korpusu');
  const frontNames = names.filter((n) => String(n).split(':')[0] === FRONT);
  assert.ok(frontNames.length >= 1 && frontNames.length < names.length, '3D: tylko front ma materiał frontów');
});

test('S457: szafa przesuwna (kreator) — drzwi przesuwne i szuflady wewnętrzne w materiale frontów, korpus osobno', () => {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  const cfg = model.normalizeCabinetConfig(model.sampleConfig('przesuwna'));
  cfg.materialId = BODY; cfg.doorMaterialId = FRONT;
  const grp = cabinet.placeCabinetConfig(cfg, { x: 0, z: 0, ry: 0 });
  const els = store.state.elements.filter((e) => e.groupId === grp.id);
  const doors = els.filter((e) => e.type === 'door');
  assert.ok(doors.length >= 2 && doors.every((d) => d.doorType === 'sliding'), 'drzwi przesuwne wygenerowane');
  assert.equal(doors.every((d) => d.materialId === FRONT), true, 'drzwi przesuwne w materiale frontów');
  const inner = els.filter((e) => e.type === 'drawer');
  assert.ok(inner.length >= 1, 'są szuflady wewnętrzne');
  assert.equal(inner.every((d) => d.materialId === BODY && d.frontMaterial === FRONT), true, 'szuflady wewn.: skrzynia korpus, front materiał frontów');
  assert.equal(els.filter((e) => e.type === 'panel').every((p) => p.materialId === BODY || p.materialId === 'm-mdf3' || p.materialId === 'm-hdf3'), true, 'korpus szafy w materiale korpusu (plecy MDF osobno)');
  assert.ok(els.filter((e) => e.type === 'panel' && e.materialId === BODY).length >= 4, 'korpus szafy: płyty w materiale korpusu');
  const b = bom.computeBOM();
  assert.equal(b.rows.filter((r) => r.elType === 'door' && r.part === 'panel').every((r) => r.matId === FRONT), true, 'BOM: skrzydła przesuwne w materiale frontów');
  assert.equal(b.rows.filter((r) => r.elType === 'drawer' && r.part === 'front').every((r) => r.matId === FRONT), true, 'BOM: fronty szuflad wewn. w materiale frontów');
});

test('S457: fallback — gdy materiał frontów = materiał korpusu, nie ma zbędnego frontMaterial (zgodność starych szablonów)', () => {
  const { els } = setup('komoda', BODY, BODY);
  const drawers = els.filter((e) => e.type === 'drawer');
  assert.equal(drawers.length, 4);
  assert.equal(drawers.every((d) => d.frontMaterial === undefined), true, 'brak frontMaterial gdy taki sam jak korpus');
  const b = bom.computeBOM();
  assert.equal(b.rows.filter((r) => r.elType === 'drawer').every((r) => r.matId === BODY), true, 'BOM: wszystko w materiale korpusu');
  const panels = cut.collectPanels();
  assert.equal(panels.every((p) => p.matId === BODY), true, 'cut: wszystko w materiale korpusu');

  // źródła: kreator ustawia doorMaterialId, generator przekazuje frontMaterial, BOM/cut/scena go używają
  const CAB = read('public/js/cabinet.js');
  assert.ok(CAB.includes("if (id === 'cb-mat-front') { cfg.doorMaterialId = el.value; renderAll(); return; }"), 'cb-mat-front → doorMaterialId');
  const T = read('public/js/templates.js');
  assert.ok(T.includes('frontMaterial: doorMat'), 'generator przekazuje doorMat do szuflad');
  const B = read('public/js/bom.js');
  assert.ok(B.includes('const frontMatId = el.frontMaterial || el.materialId;'), 'BOM: frontMaterial dla frontu szuflady');
  const C = read('public/js/cut.js');
  assert.ok(C.includes('const frontMatId = el.frontMaterial || el.materialId;'), 'cut.js: frontMaterial dla frontu szuflady');
  const S = read('public/js/scene.js');
  assert.ok(S.includes('el.frontMaterial ? Object.assign({}, el, { materialId: el.frontMaterial }) : el'), 'scene.js: materiał frontu szuflady');
  const CORE = read('public/js/cabinet-core.js');
  assert.ok(CORE.includes('if (o.frontMaterial && o.frontMaterial !== o.materialId) el.frontMaterial = o.frontMaterial;'), 'makeDrawerEl zapisuje frontMaterial');
});
