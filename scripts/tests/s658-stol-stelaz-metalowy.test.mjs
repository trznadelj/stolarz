// S658/S683: stół na stelażu metalowym — prosta spawana rama z profilu kwadratowego (40×40/50×50):
// 4 nogi licowane z górą ramy + 2 długie + 2 krótkie belki, 4 stopki, 4 wkręty blatu; bez węzłówek/kostek/M6/stężeń/pająka.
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
import * as cut from '../../public/js/cut.js';
import * as drc from '../../public/js/drc.js';
import * as pricing from '../../public/js/pricing.js';
import * as shopping from '../../public/js/shopping.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { hardwareSku } from '../../public/js/fitting-skus.js';
import { metalFramePlan, metalFrameHardware, normalizeMetalFrameParams, METAL_FRAME_PROFILES, METAL_FRAME_COLORS, METAL_FRAME_VARIANTS } from '../../public/js/metal-frame.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const BANNED_HW = ['metalGusset', 'metalCornerCube', 'metalBrace', 'metalScrew', 'metalAngle'];

function setup(params) {
  resetStorage(); resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2800, depth: 3500 });
  store.state.name = 'S658';
  const p = Object.assign({ materialId: 'm-oak-natural18' }, params || {});
  const els = templates.generateFor('stol-stelaz', p);
  const gid = store.newId('g');
  els.forEach((e) => { e.groupId = gid; });
  store.state.elements = els;
  store.state.groups = [{ id: gid, name: 'Stół na stelażu', memberIds: els.map((e) => e.id), assembly: { kind: 'stol-stelaz', params: p, origin: { x: 0, y: 0, z: 0 }, rotation: 0 } }];
  return { els, gid, b: bom.computeBOM(), frame: els.find((e) => e.appliance === 'metal-frame') };
}
function meshStats(frame) {
  const g = new THREE.Group();
  applianceGroup(frame, g);
  g.updateMatrixWorld(true);
  const out = { meshes: 0, legs: 0, rails: 0, feet: 0, footParts: 0, topScrews: 0, spider: 0, gussets: 0, cubes: 0, braces: 0, m6: 0, maxLeg: 0, maxRail: 0 };
  g.traverse((o) => {
    if (!o.isMesh) return;
    out.meshes++;
    o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
    const u = o.userData || {};
    if (u.metalProfile === 'leg') { out.legs++; out.maxLeg = Math.max(out.maxLeg, bb.max.y); }
    else if (u.metalProfile === 'railLong' || u.metalProfile === 'railShort') { out.rails++; out.maxRail = Math.max(out.maxRail, bb.max.y); }
    else if (u.metalProfile === 'spiderX' || u.metalProfile === 'spiderZ' || u.metalSpiderPlate) out.spider++;
    if (u.metalFoot) out.feet++;
    if (u.metalFootPart) out.footParts++;
    if (u.metalTopScrew) out.topScrews++;
    if (u.metalGusset) out.gussets++;
    if (u.metalCornerCube) out.cubes++;
    if (u.metalBrace) out.braces++;
    if (u.metalScrew) out.m6++;
  });
  return out;
}

test('S658-1: szablon + plan prostej spawanej ramy (wymiary, mb, kg, tylko stopki i 4 wkręty blatu)', () => {
  const tpl = templates.getTemplate('stol-stelaz');
  assert.ok(tpl);
  assert.equal(tpl.kind, 'stol-stelaz');
  assert.equal(templates.templateCategory('stol-stelaz'), 'desk');
  assert.match(tpl.label(), /Stół na stelażu metalowym/);
  assert.equal(tpl.defaults.width, 1600); assert.equal(tpl.defaults.depth, 850); assert.equal(tpl.defaults.height, 750);
  assert.ok(tpl.defaults.topThickness >= 30 && tpl.defaults.topThickness <= 40);
  assert.equal(tpl.defaults.variant, 'weld');
  assert.equal(tpl.defaults.color, 'black');
  assert.equal(tpl.defaults.profile, '40');
  assert.deepEqual(METAL_FRAME_COLORS, ['black', 'white', 'brass']);
  assert.deepEqual([...METAL_FRAME_VARIANTS], ['weld'], 'S683: tylko wariant spawany');
  assert.deepEqual(Object.keys(METAL_FRAME_PROFILES).sort(), ['40', '50', 'L40']);
  // normalizacja: zakresy + wymuszenie spawanego
  const n1 = normalizeMetalFrameParams({ width: 100, depth: 9999, height: 9999, topThickness: 5, profile: '99', color: 'pink', variant: 'bolt' });
  assert.equal(n1.width, 600); assert.equal(n1.depth, 1400); assert.equal(n1.height, 1100); assert.equal(n1.topThickness, 30);
  assert.equal(n1.profile, '40'); assert.equal(n1.color, 'black'); assert.equal(n1.variant, 'weld', 'S683: bolt → spawany');
  assert.equal(normalizeMetalFrameParams({ topThickness: 99 }).topThickness, 40);

  const w = metalFramePlan({ width: 1600, depth: 850, height: 750, topThickness: 38, profile: '40', color: 'black', variant: 'weld' });
  assert.equal(w.variant, 'weld'); assert.equal(w.size, 40); assert.equal(w.kgPerM, 2.33);
  assert.equal(w.frameHeight, 712); assert.equal(w.inset, 48);
  assert.equal(w.legLen, 672, 'S725: noga pod ramą = frameHeight - s');
  assert.equal(w.railLong, 1504, 'belka długa = W - 2·inset');
  assert.equal(w.railShort, 674, 'belka krótka = D - 2·inset - 2·s');
  assert.deepEqual(w.sections.map((x) => [x.kind, x.qty, x.angle]), [['railLong', 2, 90], ['railShort', 2, 90], ['leg', 4, 90]], 'pierścień 2 długie + 2 krótkie na styk, 4 nogi pod ramą, wszystko 90°');
  assert.equal(w.meters, 7.04, '7,04 mb: 2×1504 + 2×674 + 4×672');
  assert.equal(w.kg, 16.4, '16,4 kg (7,04 × 2,33)');
  assert.deepEqual(w.hardware, { metalProfile40: 7.04, metalFoot: 4, metalTopScrew: 6 }, 'BOM: profil mb + 4 stopki + 6 wkrętów blatu (1600)');
  assert.equal(w.angles, undefined); assert.equal(w.screws, undefined); assert.equal(w.gussets, undefined); assert.equal(w.cornerCubes, undefined); assert.equal(w.braces, undefined);
  assert.equal(w.topScrews, 6);
  assert.equal(metalFramePlan({ width: 1400 }).topScrews, 4, 'S725: <1600 mm — 4 wkręty blatu');
  assert.equal(w.sku, 'metal-profile-40x40x2');
  // 50×50 mosiądz 1800×900×760 blat 40 — wariant bolt nadal spawany, bez M6
  const b = metalFramePlan({ width: 1800, depth: 900, height: 760, topThickness: 40, profile: '50', color: 'brass', variant: 'bolt' });
  assert.equal(b.variant, 'weld'); assert.equal(b.size, 50); assert.equal(b.frameHeight, 720);
  assert.equal(b.legLen, 670); assert.equal(b.railLong, 1680); assert.equal(b.railShort, 680);
  assert.equal(b.meters, 7.4); assert.equal(b.kg, 21.68);
  assert.deepEqual(b.hardware, { metalProfile50: 7.4, metalFoot: 4, metalTopScrew: 6 });
  assert.equal(b.hardware.metalScrew, undefined, 'brak śrub M6');
  assert.equal(b.sku, 'metal-profile-50x50x2');
  assert.deepEqual(metalFrameHardware({ profile: '50' }), metalFramePlan({ profile: '50' }).hardware);
});

test('S658-2: generator — blat 30–40 mm + stelaż spawany (profil, kolor, wymiary)', () => {
  const { els } = setup({ color: 'black', profile: '40' });
  assert.equal(els.length, 2);
  const top = els.find((e) => e.type === 'panel');
  const frame = els.find((e) => e.appliance === 'metal-frame');
  assert.equal(top.name, 'Blat stołu'); assert.equal(top.width, 1600); assert.equal(top.height, 850); assert.equal(top.thickness, 38);
  assert.equal(top.tableTop, true); assert.equal(top.edgeRadius, 6);
  assert.deepEqual(top.edgeBanding, { top: true, bottom: true, left: true, right: true });
  assert.ok(Math.abs(top.transform.rx + Math.PI / 2) < 1e-6);
  assert.equal(top.transform.y, 750 - 19);
  assert.equal(frame.variant, 'weld'); assert.equal(frame.color, 'black'); assert.equal(frame.profile, '40');
  assert.equal(frame.frameHeight, 712); assert.equal(frame.frameSku, 'metal-profile-40x40x2'); assert.equal(frame.frameMeters, 7.04);
  // próba wariantu bolt → i tak spawany (S683)
  const s2 = setup({ variant: 'bolt', color: 'brass', profile: '50', topThickness: 34, width: 1900, depth: 950, height: 770 });
  const fb = s2.els.find((e) => e.appliance === 'metal-frame');
  const tb = s2.els.find((e) => e.type === 'panel');
  assert.equal(fb.variant, 'weld'); assert.equal(fb.color, 'brass'); assert.equal(fb.profile, '50');
  assert.equal(fb.frameSku, 'metal-profile-50x50x2');
  assert.equal(tb.thickness, 34); assert.equal(tb.width, 1900); assert.equal(tb.height, 950);
  assert.equal(tb.transform.y, 770 - 17);
  const panels = cut.collectPanels();
  assert.equal(panels.length, 1); assert.equal(panels[0].w, 1900); assert.equal(panels[0].h, 950); assert.equal(panels[0].t, 34);
});

test('S658-3: BOM/okucia/wycena/lista zakupów — tylko profile mb, stopki, 4 wkręty blatu (bez węzłówek/kostek/M6/stężeń)', () => {
  let s = setup();
  let b = s.b;
  const metalRow = b.rows.find((r) => r.mechanism === 'metal-frame');
  assert.ok(metalRow, 'pierwszy wiersz listy cięć niesie plan ramy');
  const cutRows = b.rows.filter((r) => r.mechanism === 'metal-frame' || r.mechanism === 'metal-frame-cut');
  assert.equal(cutRows.length, 3, 'BOM: 3 pozycje cięcia (belka długa, krótka, noga)');
  assert.ok(cutRows.some((r) => /1504 mm/.test(r.name) && /90°/.test(r.name) && /40×40×2/.test(r.name)), 'belka długa 1504');
  assert.ok(cutRows.some((r) => /674 mm/.test(r.name)), 'belka krótka 674');
  assert.ok(cutRows.some((r) => /672 mm/.test(r.name)), 'noga 672');
  assert.ok(!cutRows.some((r) => /mb/.test(r.name)), 'bez zbiorczego „stelaż X mb” w BOM');
  assert.equal(b.hardware.metalProfile40, 7.04);
  assert.equal(b.hardware.metalFoot, 4);
  assert.equal(b.hardware.metalTopScrew, 6);
  for (const k of BANNED_HW) assert.ok(!(b.hardware[k] > 0), 'BOM bez ' + k + ' (S683)');
  assert.equal(b.hardware.confirmat || 0, 0); assert.equal(b.hardware.eccentric || 0, 0); assert.equal(b.hardware.hinge || 0, 0);
  const mat38 = b.materials.find((m) => m.thickness === 38);
  assert.ok(mat38 && mat38.name === 'Fine Oak' && mat38.count === 1 && Math.abs(mat38.area - 1.36) < 0.01);
  const html = bom.bomHTML(false);
  assert.ok(html.includes('[SKU: metal-profile-40x40x2]') && html.includes('[SKU: metal-foot-adjustable]') && html.includes('[SKU: metal-top-screw-5x40]'));
  assert.ok(!/metal-gusset|metal-corner-cube|metal-brace|metal-screw-m6/i.test(html), 'BOM HTML bez usuniętych pozycji S674');
  const fits = bom.fittingsList();
  const pf = fits.find((x) => x.key === 'metalProfile40');
  assert.ok(pf && pf.sku === 'metal-profile-40x40x2' && pf.qty === 7.04 && pf.unit === 'mb' && pf.unitPrice === pricing.PRICES.hardware.metalProfile40);
  assert.ok(Math.abs(pf.amount - 7.04 * 32) < 0.02);
  const ts = fits.find((x) => x.key === 'metalTopScrew');
  assert.ok(ts && ts.qty === 6 && ts.sku === 'metal-top-screw-5x40' && ts.unitPrice === pricing.PRICES.hardware.metalTopScrew);
  assert.ok(fits.find((x) => x.key === 'metalFoot').qty === 4);
  assert.equal(fits.length, 3, 'okucia: tylko profil, stopki, wkręty blatu (3 pozycje)');
  for (const k of BANNED_HW) assert.ok(!fits.some((x) => x.key === k), 'okucia bez ' + k);
  assert.equal(hardwareSku('metalTopScrew'), 'metal-top-screw-5x40');
  assert.ok(pricing.PRICES.hardware.metalTopScrew > 0 && pricing.PRICES.hardware.metalProfile40 > 0);
  assert.equal(pricing.PRICES.hardware.metalScrew, undefined, 'brak ceny M6 (S683)');
  assert.equal(pricing.PRICES.hardware.metalGusset, undefined);
  assert.equal(hardwareSku('metalScrew'), 'metalScrew', 'brak SKU M6');
  const pt = bom.pricingTotals();
  const expected = 7.04 * 32 + 4 * 12 + 6 * pricing.PRICES.hardware.metalTopScrew;
  assert.ok(pt.fittingCost >= expected - 0.02, 'wycena: fittingCost ' + pt.fittingCost + ' >= ' + expected);
  assert.ok(pt.fitItems.some((x) => x.key === 'metalProfile40' && x.qty === 7.04 && x.unit === 'mb'));
  assert.ok(pt.fitItems.some((x) => x.key === 'metalTopScrew' && x.qty === 6));
  assert.ok(!pt.fitItems.some((x) => BANNED_HW.includes(x.key)), 'wycena bez usuniętych pozycji');
  const shop = shopping.computeShopping().groups.map((g) => g.items.map((x) => (x.name || '') + ' ' + (x.sku || '') + ' ' + x.qty).join(' | ')).join(' | ');
  assert.ok(shop.includes('metal-profile-40x40x2') && shop.includes('metal-top-screw-5x40') && shop.includes('metal-foot-adjustable'));
  assert.match(shop, /7\.04/);
  assert.ok(!/metal-gusset|metal-corner-cube|metal-brace|metal-screw-m6/i.test(shop), 'lista zakupów bez usuniętych pozycji');
  // wariant z profilem 50 i mosiądzem (bolt→spawany)
  s = setup({ variant: 'bolt', color: 'brass', profile: '50', width: 1800, depth: 900, height: 760, topThickness: 40 });
  b = s.b;
  assert.equal(b.hardware.metalProfile50, 7.4);
  assert.equal(b.hardware.metalProfile40 || 0, 0);
  assert.equal(b.hardware.metalTopScrew, 6); assert.equal(b.hardware.metalFoot, 4);
  for (const k of BANNED_HW) assert.ok(!(b.hardware[k] > 0), 'BOM 50 bez ' + k);
  assert.ok(b.rows.filter((r) => r.mechanism === 'metal-frame' || r.mechanism === 'metal-frame-cut').some((r) => /50×50×2/.test(r.name)));
  const fits2 = bom.fittingsList();
  assert.equal(fits2.length, 3);
  assert.ok(fits2.some((x) => x.key === 'metalProfile50' && x.qty === 7.4 && x.unit === 'mb'));
  const html2 = bom.bomHTML(false);
  assert.ok(html2.includes('[SKU: metal-profile-50x50x2]') && html2.includes('[SKU: metal-top-screw-5x40]'));
  assert.ok(!/metal-gusset|metal-corner-cube|metal-brace|metal-screw-m6/i.test(html2));
  const errs = drc.runDRC().filter((x) => x.kind === 'error' || x.severity === 'error');
  assert.equal(errs.length, 0, 'DRC 0: ' + errs.slice(0, 2).map((x) => x.text).join(' | '));
});

test('S658-4: 3D prostej ramy — 4 nogi + 4 belki licowane u góry, stopki, 4 wkręty blatu; bez węzłówek/kostek/M6/stężeń/pająka', () => {
  for (const profile of ['40', '50']) {
    const { frame } = setup({ profile, color: profile === '50' ? 'brass' : 'black' });
    const plan = metalFramePlan({ profile });
    const st = meshStats(frame);
    assert.equal(st.legs, 4, '4 nogi');
    assert.equal(st.rails, 4, 'górna rama: 2 długie + 2 krótkie');
    assert.equal(st.feet, 4, '4 stopki');
    assert.equal(st.footParts, 8, 'regulacja stopek: nakrętka + trzpień');
    assert.equal(st.topScrews, plan.topScrews, 'wkręty blatu: 6 dla >=1600 / 4 dla mniejszych');
    assert.equal(st.spider, 0, 'bez pająka');
    assert.equal(st.gussets, 0, 'bez węzłówek');
    assert.equal(st.cubes, 0, 'bez kostek narożnych');
    assert.equal(st.braces, 0, 'bez stężeń');
    assert.equal(st.m6, 0, 'bez śrub M6');
    assert.ok(Math.abs(st.maxLeg - (plan.frameHeight - plan.size)) < 0.01, 'S725: góra nogi = spód belki (' + st.maxLeg + ' = ' + (plan.frameHeight - plan.size) + ')');
    assert.ok(Math.abs(st.maxRail - plan.frameHeight) < 0.01, 'góra belek = rama: ' + st.maxRail);
    assert.ok(st.maxLeg <= plan.height - plan.topThickness + 0.01, 'rama nie wchodzi w blat');
    assert.ok(st.meshes >= 22, 'geometria: 8 profili + stopki + 4 wkręty: ' + st.meshes);
    // sprawdź numery profili w userData
    const profs = [];
    const g = new THREE.Group(); applianceGroup(frame, g); g.traverse((o) => { if (o.isMesh && o.userData && o.userData.metalProfile) profs.push(o.userData.metalProfile); });
    assert.equal(profs.filter((x) => x === 'leg').length, 4);
    assert.equal(profs.filter((x) => x === 'railLong').length, 2);
    assert.equal(profs.filter((x) => x === 'railShort').length, 2);
  }
  const scene = read('public/js/scene.js');
  assert.ok(scene.includes('el.tableTop ? roundedBoxGeometry('), 'blat R6 w scenie');
  const mf3d = read('public/js/metal-frame-3d.js');
  assert.ok(!mf3d.includes('metalGusset') && !mf3d.includes('metalCornerCube') && !mf3d.includes('metalBrace') && !mf3d.includes('metalScrew') && !mf3d.includes('spider'), '3D bez usuniętych elementów');
  const app = read('public/js/appliances.js');
  assert.ok(app.includes("el.appliance === 'metal-frame'") && app.includes('buildMetalFrame3D(el)'));
});

test('S658: props (profil/kolor/grubość blatu, bez wariantu bolt) + i18n PL/EN', () => {
  const props = read('public/js/props.js');
  for (const id of ['as-frame-color', 'as-frame-profile', 'as-top-thickness']) assert.ok(props.includes(id), 'pole props: ' + id);
  assert.ok(!props.includes('as-frame-variant'), 'S683: brak wyboru wariantu (tylko spawany)');
  assert.ok(props.includes("kind === 'stol-stelaz'") && props.includes('a.frameColor') && props.includes('a.frameProfile') && props.includes('a.topThickness'));
  assert.ok(props.includes("color: $('as-frame-color')") && props.includes("profile: $('as-frame-profile')") && props.includes("variant: 'weld'"));
  assert.ok(props.includes("'as-frame-color', 'as-frame-profile', 'as-top-thickness'"));
  const { gid } = setup();
  templates.updateAssemblyParams(gid, { color: 'brass', profile: '50', topThickness: 34 }, { noUndo: true });
  const els2 = store.state.elements.filter((e) => e.groupId === gid);
  const f2 = els2.find((e) => e.appliance === 'metal-frame');
  const t2 = els2.find((e) => e.type === 'panel');
  assert.equal(f2.color, 'brass'); assert.equal(f2.profile, '50'); assert.equal(f2.variant, 'weld'); assert.equal(t2.thickness, 34);
  const b2 = bom.computeBOM();
  assert.equal(b2.hardware.metalProfile50, metalFramePlan(f2).meters, 'profil 50 z aktualnymi parametrami (t=34)');
  for (const k of BANNED_HW) assert.ok(!(b2.hardware[k] > 0), 'po zmianie BOM bez ' + k);
  const dr = drc.runDRC().filter((x) => x.kind === 'error' || x.severity === 'error');
  assert.equal(dr.length, 0, 'DRC 0 po zmianie');
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  for (const k of ['tpl.tableFrame', 'tpl.tableFrameTop', 'metal.variant.weld', 'metal.color.black', 'metal.color.white', 'metal.color.brass',
    'a.frameColor', 'a.frameProfile', 'a.topThickness', 'hw.metalProfile40', 'hw.metalProfile50', 'hw.metalFoot', 'hw.metalTopScrew', 'bom.unit.mb']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'klucz PL/EN: ' + k);
  }
  assert.ok(read('public/js/appliances.js').split('\n').length < 3150, 'appliances.js < 3150');
  assert.ok(read('public/js/templates.js').split('\n').length < 2400, 'templates.js < 2400');
});
