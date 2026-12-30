// S683: stelaż pod stół wg koncepcji użytkownika — prosta spawana rama z profilu kwadratowego:
// 4 nogi licowane z górą ramy + 2 długie + 2 krótkie belki; bez węzłówek/kostek/M6/stężeń/pająka;
// 4 wkręty blatu + 4 stopki; instrukcja z krokiem spawania (PL/EN).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as i18n from '../../public/js/i18n.js';
import * as bom from '../../public/js/bom.js';
import * as pricing from '../../public/js/pricing.js';
import * as drc from '../../public/js/drc.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { buildAssemblySteps } from '../../public/js/assembly-steps.js';
import { buildDiagramParts } from '../../public/js/assembly-diagram.js';
import { metalFramePlan } from '../../public/js/metal-frame.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const BANNED = ['metalGusset', 'metalCornerCube', 'metalBrace', 'metalScrew', 'metalAngle'];

function setup(params) {
  resetStorage(); resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2800, depth: 3500 });
  store.state.name = 'S683';
  const p = Object.assign({ materialId: 'm-oak-natural18' }, params || {});
  const els = templates.generateFor('stol-stelaz', p);
  const gid = store.newId('g');
  els.forEach((e) => { e.groupId = gid; });
  store.state.elements = els;
  store.state.groups = [{ id: gid, name: 'Stół', memberIds: els.map((e) => e.id), assembly: { kind: 'stol-stelaz', params: p, origin: { x: 0, y: 0, z: 0 }, rotation: 0 } }];
  return { els, gid, b: bom.computeBOM(), frame: els.find((e) => e.appliance === 'metal-frame') };
}

test('S683-1: koncepcja ramy — 4 nogi + 2 długie + 2 krótkie belki, profile 7,2 mb, zero węzłówek/kostek/M6/stężeń/pająka', () => {
  const { b } = setup();
  assert.deepEqual(b.hardware.metalProfile40, 7.04, '7,04 mb profilu 40×40 (2×1504 + 2×674 + 4×672)');
  assert.equal(b.hardware.metalFoot, 4, '4 stopki');
  assert.equal(b.hardware.metalTopScrew, 6, '6 wkrętów blatu (3 na belkę długą)');
  for (const k of BANNED) assert.ok(!(b.hardware[k] > 0), 'BOM bez ' + k);
  const plan = metalFramePlan({});
  assert.deepEqual(plan.sections.map((x) => [x.kind, x.qty, x.angle]), [['railLong', 2, 90], ['railShort', 2, 90], ['leg', 4, 90]]);
  assert.equal(plan.meters, 7.04);
  assert.equal(plan.kg, 16.4);
  const cutRows = b.rows.filter((r) => r.mechanism === 'metal-frame' || r.mechanism === 'metal-frame-cut');
  assert.equal(cutRows.length, 3, 'BOM: 3 pozycje cięcia (1504/674/672)');
  assert.ok(cutRows.some((r) => /1504 mm/.test(r.name) && /90°/.test(r.name)));
  assert.ok(cutRows.some((r) => /674 mm/.test(r.name)));
  assert.ok(cutRows.some((r) => /672 mm/.test(r.name)));
  const fits = bom.fittingsList();
  assert.equal(fits.length, 3, 'tylko profil (mb), stopki i wkręty blatu');
  assert.deepEqual(fits.map((x) => x.key).sort(), ['metalFoot', 'metalProfile40', 'metalTopScrew']);
  const pt = bom.pricingTotals();
  assert.equal(pt.fitItems.length, 3);
  for (const k of BANNED) { assert.equal(pricing.PRICES.hardware[k], undefined, 'brak ceny ' + k); }
  // wariant skręcany (bolt) znika → zawsze spawany
  const s2 = setup({ variant: 'bolt', profile: '50', color: 'white', width: 1800, depth: 900, height: 760, topThickness: 40 });
  assert.equal(s2.frame.variant, 'weld', 'bolt → spawany');
  assert.deepEqual(s2.b.hardware.metalProfile50, 7.4);
  for (const k of BANNED) assert.ok(!(s2.b.hardware[k] > 0), 'BOM 50 bez ' + k);
  assert.equal(s2.b.hardware.metalTopScrew, 6);
  const errs = drc.runDRC().filter((x) => x.kind === 'error' || x.severity === 'error');
  assert.equal(errs.length, 0, 'DRC 0');
});

test('S683-2: 3D rama wg zdjęcia — nogi licowane z górą ramy, profil kwadratowy, czerń mat; bez dodatków', () => {
  const { frame } = setup({ color: 'black', profile: '40' });
  const plan = metalFramePlan({});
  const g = new THREE.Group();
  applianceGroup(frame, g);
  g.updateMatrixWorld(true);
  const list = [];
  g.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
    list.push({ ud: o.userData || {}, minY: bb.min.y, maxY: bb.max.y, sx: bb.max.x - bb.min.x, sy: bb.max.y - bb.min.y, sz: bb.max.z - bb.min.z });
  });
  const legs = list.filter((m) => m.ud.metalProfile === 'leg');
  const rails = list.filter((m) => m.ud.metalProfile === 'railLong' || m.ud.metalProfile === 'railShort');
  assert.equal(legs.length, 4); assert.equal(rails.length, 4);
  // profil kwadratowy 40×40: nogi 40×672×40 (pod ramą), belki 40×40×długość
  legs.forEach((l) => { assert.ok(Math.abs(l.sx - 40) < 0.01 && Math.abs(l.sz - 40) < 0.01, 'noga 40×40'); assert.ok(Math.abs(l.sy - plan.legLen) < 0.01, 'noga 672 pod ramą (legLen)'); });
  rails.forEach((r) => { assert.ok(Math.abs(r.sy - 40) < 0.01 && (Math.abs(r.sx - 40) < 0.01 || Math.abs(r.sz - 40) < 0.01), 'belka 40×40'); });
  // S725: góra nóg = spód belek (672), góra belek = spód blatu (712)
  assert.ok(legs.every((l) => Math.abs(l.maxY - (plan.frameHeight - plan.size)) < 0.01));
  assert.ok(rails.every((r) => Math.abs(r.maxY - plan.frameHeight) < 0.01));
  assert.ok(list.every((m) => m.maxY <= plan.frameHeight + 0.01), 'nic nie wchodzi w blat');
  assert.equal(list.filter((m) => m.ud.metalTopScrew).length, 6, '6 wkrętów blatu od spodu (3 na belkę długą)');
  assert.equal(list.filter((m) => m.ud.metalFoot).length, 4, '4 stopki na dole nóg');
  for (const f of ['metalGusset', 'metalCornerCube', 'metalBrace', 'metalScrew', 'metalAngle', 'metalSpiderPlate', 'spiderX', 'spiderZ']) {
    assert.equal(list.filter((m) => m.ud[f]).length, 0, '3D bez ' + f);
  }
  // kolor czarny mat (materiał z ciemną barwą)
  const code = read('public/js/metal-frame-3d.js');
  assert.ok(code.includes("black: { color: 0x1c1c1f") && code.includes("variant: 'weld'") && !code.includes('metalGusset') && !code.includes('metalCornerCube') && !code.includes('metalBrace') && !code.includes('metalScrew'));
});

test('S683-3: instrukcja/rysunek — krok spawania (PL/EN), potem blat 4 wkręty → stopki → wykończenie; rysunek rama+nogi', () => {
  const { b } = setup();
  for (const lang of ['pl', 'en']) {
    i18n.setLang(lang);
    const steps = buildAssemblySteps(b.rows, { hardware: b.hardware });
    assert.deepEqual(steps.map((s) => s.key), ['prep', 'metalCut', 'metalTack', 'metalWeld', 'metalPaint', 'feet', 'top', 'finish']);
    const weld = steps.find((s) => s.key === 'metalWeld');
    assert.match(weld.title, lang === 'pl' ? /Spawanie stelaża/ : /Welding the frame/i);
    const cut = steps.find((s) => s.key === 'metalCut');
    const tack = steps.find((s) => s.key === 'metalTack');
    const paint = steps.find((s) => s.key === 'metalPaint');
    assert.match(cut.text, /90°/); assert.match(cut.text, /1504/); assert.match(cut.text, /674/); assert.match(cut.text, /672/);
    assert.match(tack.text, lang === 'pl' ? /przekątne/i : /diagonal/i);
    const tx = weld.text;
    const req = lang === 'pl'
      ? [/pachwinowe/i, /MIG\/MAG|MMA/i, /2[.,]5/, /3[.,]2/, /L 40×40×4/i, /przekątne/i, /pion/i]
      : [/fillet/i, /MIG\/MAG|MMA/i, /2[.,]5/, /3[.,]2/, /L 40×40×4/i, /diagonal/i, /plumb/i];
    req.forEach((re, i) => assert.match(tx, re, (lang === 'pl' ? 'PL' : 'EN') + ' element spawania #' + (i + 1) + ': ' + re));
    assert.ok(!/45°|flanki|gusset|węzłówk|kostk|stężeni|M6|pająk|spider/i.test(cut.text + ' ' + weld.text), 'krok spawania bez elementów spoza koncepcji');
    const prep = steps.find((s) => s.key === 'prep');
    assert.match(prep.text, lang === 'pl' ? /Sprawdź komplet/i : /Check all parts/i, 'prepText w języku interfejsu');
    assert.match(paint.text, lang === 'pl' ? /nie szlifuj/i : /not grind/i);
    i18n.setLang('pl');
  }
  const fp = buildDiagramParts(b.rows).filter((p) => p.elType === 'metalFrame');
  assert.equal(fp.length, 8, 'rysunek: 4 nogi + 2 długie + 2 krótkie belki');
  assert.equal(fp.filter((p) => p.name === 'Noga 672').length, 4);
  assert.equal(fp.filter((p) => p.name === 'Belka długa 1504').length, 2);
  assert.equal(fp.filter((p) => p.name === 'Belka krótka 674').length, 2);
  assert.ok(!fp.some((p) => /Pająk|Płytka/.test(p.name)));
  const st = read('public/js/assembly-standalone.js');
  assert.ok(st.includes("metalWeld: 'asm.metal.toolWeld'"));
  const tools = read('public/js/assembly-ikea.js');
  assert.ok(tools.includes("id: 'welder'") && tools.includes("id: 'helmet'") && tools.includes("id: 'wireBrush'") && tools.includes("id: 'grinder'") && tools.includes("id: 'clamp'"), 'narzędzia spawalnicze w instrukcji');
});

test('S683-4: props — profil 40/50, kolor czarny/biały/mosiądz, wysokość, długość/szerokość ramy; i18n PL/EN', () => {
  const props = read('public/js/props.js');
  assert.ok(props.includes("kind === 'stol-stelaz'"));
  assert.ok(props.includes('as-frame-color') && props.includes('as-frame-profile') && props.includes('as-top-thickness'));
  assert.ok(!props.includes('as-frame-variant'), 'tylko wariant spawany (bez wyboru bolt)');
  assert.ok(props.includes("['black','white','brass']") && props.includes("['40','40×40×2 mm']") && props.includes("['L40','L 40×40×4 mm']"));
  assert.ok(props.includes('as-width') && props.includes('as-depth') && props.includes('as-height'), 'wymiary ramy/stolika w props');
  const { gid } = setup();
  templates.updateAssemblyParams(gid, { width: 1800, depth: 900, height: 760, profile: '50', color: 'brass', topThickness: 40 }, { noUndo: true });
  const f = store.state.elements.find((e) => e.groupId === gid && e.appliance === 'metal-frame');
  assert.equal(f.width, 1800); assert.equal(f.depth, 900); assert.equal(f.height, 760);
  assert.equal(f.profile, '50'); assert.equal(f.color, 'brass'); assert.equal(f.variant, 'weld');
  const p = metalFramePlan(f);
  assert.equal(p.variant, 'weld'); assert.equal(p.meters, 7.4);
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  for (const k of ['asm.metal.weldTitle', 'asm.metal.weldText', 'asm.metal.toolWeld', 'asm.s170.tool.welder', 'asm.s170.tool.helmet', 'a.frameColor', 'a.frameProfile', 'a.topThickness', 'metal.color.black', 'metal.color.white', 'metal.color.brass']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'klucz PL/EN: ' + k);
  }
});
