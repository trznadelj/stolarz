// S725: stół na stelażu metalowym wg opinii Stolarza — pierścień ramy na płask + nogi pod ramą (łączenia T):
// belka długa = W-2·inset, krótka = D-2·inset-2·s, noga = frameHeight-s; wszystkie cięcia 90°, BOM jako lista cięć,
// wkręty blatu na belkach długich (6 dla >=1600), instrukcja cięcie→sczepianie→spawanie→malowanie→stopki→blat.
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
import * as shopping from '../../public/js/shopping.js';
import * as drc from '../../public/js/drc.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { hardwareSku } from '../../public/js/fitting-skus.js';
import { buildAssemblySteps } from '../../public/js/assembly-steps.js';
import { buildDiagramParts, partsBounds } from '../../public/js/assembly-diagram.js';
import { buildInstructionHTML } from '../../public/js/production-package.js';
import { metalFramePlan, METAL_FRAME_PROFILES, METAL_FRAME_STOCK } from '../../public/js/metal-frame.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function setup(params) {
  resetStorage(); resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2800, depth: 3500 });
  store.state.name = 'S725';
  const p = Object.assign({ materialId: 'm-oak-natural18', width: 1600, depth: 850, height: 750, topThickness: 38, profile: '40', color: 'black', variant: 'weld' }, params || {});
  const els = templates.generateFor('stol-stelaz', p);
  const gid = store.newId('g');
  els.forEach((e) => { e.groupId = gid; });
  store.state.elements = els;
  store.state.groups = [{ id: gid, name: 'Stół na stelażu', memberIds: els.map((e) => e.id), assembly: { kind: 'stol-stelaz', params: p, origin: { x: 0, y: 0, z: 0 }, rotation: 0 } }];
  const b = bom.computeBOM();
  return { els, gid, b, frame: els.find((e) => e.appliance === 'metal-frame'), top: els.find((e) => e.type === 'panel') };
}

function meshBoxes(frame) {
  const g = new THREE.Group();
  applianceGroup(frame, g);
  g.updateMatrixWorld(true);
  const out = [];
  g.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
    out.push({ ud: o.userData || {}, min: bb.min.clone(), max: bb.max.clone() });
  });
  return out;
}

test('S725 (1): geometria pierścienia + nogi pod ramą — 1504/674/672, 7,04 mb, 16,4 kg', () => {
  const plan = metalFramePlan({ width: 1600, depth: 850, height: 750, topThickness: 38, profile: '40' });
  assert.equal(plan.frameHeight, 712);
  assert.equal(plan.inset, 48);
  assert.equal(plan.railLong, 1504, 'belka długa = 1600 - 2×48');
  assert.equal(plan.railShort, 674, 'belka krótka = 850 - 2×48 - 2×40');
  assert.equal(plan.legLen, 672, 'noga = 712 - 40');
  assert.deepEqual(plan.cuts, [
    { kind: 'railLong', len: 1504, qty: 2, angle: 90 },
    { kind: 'railShort', len: 674, qty: 2, angle: 90 },
    { kind: 'leg', len: 672, qty: 4, angle: 90 }
  ]);
  assert.deepEqual(plan.sections, plan.cuts);
  assert.equal(plan.meters, 7.04);
  assert.equal(plan.kg, 16.4);
  assert.equal(plan.topScrews, 6, '1600 mm → 6 wkrętów (3 na belkę długą)');
  assert.equal(metalFramePlan({ width: 1400 }).topScrews, 4, '<1600 → 4 wkręty');
  assert.deepEqual(plan.hardware, { metalProfile40: 7.04, metalFoot: 4, metalTopScrew: 6 });
  // 50×50×2: inset 60 → 1480 / 630 / 662, 6,87 mb, ~20,1 kg
  const p50 = metalFramePlan({ width: 1600, depth: 850, height: 750, topThickness: 38, profile: '50' });
  assert.equal(p50.inset, 60);
  assert.equal(p50.railLong, 1480); assert.equal(p50.railShort, 630); assert.equal(p50.legLen, 662);
  assert.equal(p50.meters, 6.87); assert.equal(p50.kg, 20.13);
  // L 40×40×4 (kątownik) jako przekrój alternatywny
  const pl = metalFramePlan({ profile: 'L40' });
  assert.equal(pl.railLong, 1504); assert.equal(pl.legLen, 672);
  assert.equal(pl.kgPerM, 2.42); assert.equal(pl.kg, 17.04);
  assert.deepEqual(pl.hardware, { metalAngleL40: 7.04, metalFoot: 4, metalTopScrew: 6 });
  assert.ok(METAL_FRAME_PROFILES.L40 && METAL_FRAME_STOCK.metalFlat30x5 && METAL_FRAME_STOCK.metalAngleL40);
  // wszystkie sprawdzenia przekroju
  setup({ profile: '40' });
  assert.equal(drc.runDRC().filter((x) => x.kind === 'error' || x.severity === 'error').length, 0);
});

test('S725 (2): 3D — belki i nogi bez przenikań; nogi 0..672 pod belkami; wkręty na belkach długich', () => {
  for (const profile of ['40', '50']) {
    const { frame } = setup({ profile });
    const plan = metalFramePlan({ profile });
    const ms = meshBoxes(frame);
    const profs = ms.filter((m) => m.ud.metalProfile);
    assert.equal(profs.length, 8, '8 odcinków ramy/nóg (' + profile + ')');
    assert.equal(profs.filter((m) => m.ud.metalProfile === 'leg').length, 4);
    assert.equal(profs.filter((m) => m.ud.metalProfile === 'railLong').length, 2);
    assert.equal(profs.filter((m) => m.ud.metalProfile === 'railShort').length, 2);
    // nogi: y 0..legLen (pod ramą), bez wchodzenia w belki
    for (const l of profs.filter((m) => m.ud.metalProfile === 'leg')) {
      assert.ok(Math.abs(l.min.y - 0) < 0.01 && Math.abs(l.max.y - plan.legLen) < 0.01, 'noga y 0..' + plan.legLen + ' (' + l.min.y + '..' + l.max.y + ')');
      assert.equal(l.ud.metalLen, plan.legLen);
    }
    for (const r of profs.filter((m) => m.ud.metalProfile === 'railLong' || m.ud.metalProfile === 'railShort')) {
      assert.ok(Math.abs(r.min.y - plan.legLen) < 0.01 && Math.abs(r.max.y - plan.frameHeight) < 0.01, 'belka y ' + plan.legLen + '..' + plan.frameHeight);
    }
    // brak przenikań między dowolnymi dwoma odcinkami profilu (AABB, próg 0.05 mm)
    for (let i = 0; i < profs.length; i++) for (let j = i + 1; j < profs.length; j++) {
      const a = profs[i], b = profs[j];
      const ox = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
      const oy = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
      const oz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
      assert.ok(!(ox > 0.05 && oy > 0.05 && oz > 0.05), 'przenikanie profili ' + a.ud.metalProfile + '/' + b.ud.metalProfile + ' ' + [ox, oy, oz].map((v) => v.toFixed(1)).join('/'));
    }
    // wkręty blatu: 6 dla 1600 (3 na belkę długą), w obrębie belek długich, nie w nogach
    const screws = ms.filter((m) => m.ud.metalTopScrew);
    assert.equal(screws.length, plan.topScrews, 'wkręty blatu: ' + plan.topScrews);
    const longRails = profs.filter((m) => m.ud.metalProfile === 'railLong');
    const legs = profs.filter((m) => m.ud.metalProfile === 'leg');
    for (const s of screws) {
      const cx = (s.min.x + s.max.x) / 2, cz = (s.min.z + s.max.z) / 2;
      assert.ok(longRails.some((r) => cx > r.min.x && cx < r.max.x && cz > r.min.z && cz < r.max.z), 'wkręt w belce długiej (' + cx.toFixed(1) + ',' + cz.toFixed(1) + ')');
      assert.ok(!legs.some((l) => cx > l.min.x && cx < l.max.x && cz > l.min.z && cz < l.max.z), 'wkręt nie w nodze');
      assert.equal(s.ud.metalRail, 'railLong');
    }
    const perRail = {};
    screws.forEach((s) => { const k = Math.round((s.min.z + s.max.z) / 2); perRail[k] = (perRail[k] || 0) + 1; });
    assert.deepEqual(Object.values(perRail).sort(), [3, 3], '3 wkręty na każdą belkę długą');
    assert.ok(ms.every((m) => m.max.y <= plan.frameHeight + 0.01), 'nic nie wchodzi w blat');
  }
  // mniejszy stół 1400: 4 wkręty (2 na belkę)
  const { frame: f14 } = setup({ width: 1400 });
  const ms14 = meshBoxes(f14);
  assert.equal(ms14.filter((m) => m.ud.metalTopScrew).length, 4);
});

test('S725 (3): BOM — lista cięć 1504/674/672 (90°) zamiast „stelaż X mb”; stopki 4, wkręty 6, blat osobno', () => {
  const { b, top } = setup();
  const cutRows = b.rows.filter((r) => r.mechanism === 'metal-frame' || r.mechanism === 'metal-frame-cut');
  assert.equal(cutRows.length, 3, '3 pozycje cięcia');
  assert.ok(cutRows.every((r) => r.metalCut && r.metalCut.angle === 90), 'wszystkie cięcia 90°');
  assert.ok(cutRows.some((r) => r.metalCut.kind === 'railLong' && r.metalCut.len === 1504 && r.metalCut.qty === 2 && /40×40×2/.test(r.name)), 'belka długa 1504×2');
  assert.ok(cutRows.some((r) => r.metalCut.kind === 'railShort' && r.metalCut.len === 674 && r.metalCut.qty === 2), 'belka krótka 674×2');
  assert.ok(cutRows.some((r) => r.metalCut.kind === 'leg' && r.metalCut.len === 672 && r.metalCut.qty === 4), 'noga 672×4');
  assert.ok(!b.rows.some((r) => r.mechanism === 'metal-frame' && /mb|7\.04|16\.4/.test(r.name)), 'brak zbiorczego „stelaż X mb”');
  assert.equal(b.hardware.metalProfile40, 7.04);
  assert.equal(b.hardware.metalFoot, 4);
  assert.equal(b.hardware.metalTopScrew, 6);
  for (const k of ['metalAngle', 'metalGusset', 'metalCornerCube', 'metalBrace', 'metalScrew', 'confirmat', 'dowel', 'eccentric']) assert.ok(!(b.hardware[k] > 0), 'BOM bez ' + k);
  const fits = bom.fittingsList();
  assert.deepEqual(fits.map((x) => x.key).sort(), ['metalFoot', 'metalProfile40', 'metalTopScrew']);
  assert.equal(fits.find((x) => x.key === 'metalProfile40').qty, 7.04);
  assert.equal(fits.find((x) => x.key === 'metalProfile40').unit, 'mb');
  assert.equal(fits.find((x) => x.key === 'metalTopScrew').qty, 6);
  assert.equal(fits.find((x) => x.key === 'metalFoot').qty, 4);
  // blat osobno (nie w BOM stelaża)
  assert.ok(b.rows.some((r) => r.elType === 'panel' && /Blat stołu/.test(r.name || '')), 'blat osobna pozycja');
  assert.ok(top && top.tableTop === true);
  // wycena
  const pt = b.pricingTotals ? b.pricingTotals() : null;
  assert.ok(!pt || pt.fittingCost >= 7.04 * 32 + 4 * 12 + 6 * pricing.PRICES.hardware.metalTopScrew - 0.02);
  // biblioteka: kątownik L 40×40×4 i płaskownik 30×5 + ceny + SKU + i18n + shopping
  assert.ok(pricing.PRICES.hardware.metalAngleL40 > 0 && pricing.PRICES.hardware.metalFlat30x5 > 0);
  assert.equal(hardwareSku('metalAngleL40'), 'metal-angle-l-40x40x4');
  assert.equal(hardwareSku('metalFlat30x5'), 'metal-flat-30x5');
  for (const k of ['hw.metalAngleL40', 'shop.item.metalAngleL40', 'hw.metalFlat30x5', 'shop.item.metalFlat30x5']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'i18n: ' + k);
  }
  const shopSrc = read('public/js/shopping.js');
  assert.ok(shopSrc.includes("addHwItem('metalAngleL40'") && shopSrc.includes("addHwItem('metalFlat30x5'"));
  // kątownik L w praktyce: stół z profile L40 → okucia/wycena z metalAngleL40
  setup({ profile: 'L40' });
  const bL = bom.computeBOM();
  assert.equal(bL.hardware.metalAngleL40, 7.04);
  assert.ok(bL.hardware.metalProfile40 === undefined || bL.hardware.metalProfile40 === 0);
  assert.ok(bom.fittingsList().some((x) => x.key === 'metalAngleL40' && x.sku === 'metal-angle-l-40x40x4'));
  // usunięte stare klucze z biblioteki
  for (const k of ['metalAngle', 'metalGusset', 'metalCornerCube', 'metalBrace', 'metalScrew']) {
    assert.equal(pricing.PRICES.hardware[k], undefined, 'brak ceny ' + k);
    assert.equal(hardwareSku(k), k, 'brak SKU ' + k);
  }
  const sh = shopping.computeShopping().groups.map((g) => g.items.map((x) => x.sku || x.name).join(' ')).join(' ');
  assert.ok(sh.includes('metal-angle-l-40x40x4'), 'lista zakupów: kątownik L 40×40×4');
});

test('S725 (4): instrukcja — cięcie → sczepianie → spawanie → malowanie → stopki → blat; tabele, 90°, 2,5/3,2 mm, czysty PL/EN', () => {
  const { b } = setup();
  for (const lang of ['pl', 'en']) {
    i18n.setLang(lang);
    const steps = buildAssemblySteps(b.rows, { hardware: b.hardware });
    assert.deepEqual(steps.map((s) => s.key), ['prep', 'metalCut', 'metalTack', 'metalWeld', 'metalPaint', 'feet', 'top', 'finish'], 'kolejność (' + lang + ')');
    const step = (k) => steps.find((s) => s.key === k);
    const cut = step('metalCut'), tack = step('metalTack'), weld = step('metalWeld'), paint = step('metalPaint'), feet = step('feet'), top = step('top');
    assert.ok(steps.every((s) => s.metalFrame === true), 'wszystkie kroki oznaczone metalFrame');
    // tabela cięć
    assert.match(cut.text, /1504/); assert.match(cut.text, /674/); assert.match(cut.text, /672/); assert.match(cut.text, /90°/);
    assert.ok(cut.extraHTML && /<table/.test(cut.extraHTML) && /1504 mm/.test(cut.extraHTML) && /674 mm/.test(cut.extraHTML) && /672 mm/.test(cut.extraHTML), 'tabela cięć w kroku');
    // sczepianie — przekątne, na krzyż
    assert.match(tack.text, lang === 'pl' ? /przekątne/i : /diagonal/i);
    assert.match(tack.text, lang === 'pl' ? /naprzemiennie|na krzyż/i : /alternately|opposite/i);
    // spawanie — kolejność, spoiny, elektrody
    assert.match(weld.text, /MIG\/MAG|MMA/i);
    assert.match(weld.text, /2[.,]5/, 'MMA 2,5 mm dla ścianki 2 mm');
    assert.match(weld.text, /3[.,]2/, 'MMA 3,2 mm tylko dla kątownika L 4 mm');
    assert.match(weld.text, /L 40×40×4/i);
    assert.match(weld.text, /pachwinowe|fillet/i);
    assert.match(weld.text, /25.?40/, 'krótkie odcinki 25–40 mm');
    assert.ok(!/45°|flanki|mitre|chamfer/i.test(cut.text + ' ' + weld.text), 'bez 45°/flanek');
    // malowanie/oczyszczenie — nie szlifować na zero
    assert.match(paint.text, /proszkowo|powder/i);
    assert.match(paint.text, /nie szlifuj|not grind/i);
    assert.ok(!/zeszlifuj spoiny|grind the welds/i.test(paint.text + ' ' + weld.text));
    // stopki → blat, blat 6 wkrętów (3 na belkę), Ø5 w stali, przez belkę
    assert.match(top.text, /6 (wkręt|wood screw|screw)/i);
    assert.match(top.text, /3 per|po 3 na belkę/i);
    assert.match(top.text, /Ø5/);
    assert.match(top.text, /przez belkę|through the beam/i);
    assert.ok(feet && top);
    // teksty narzędzi: trójkąt 90°/kątomierz, bez kątownika/magnesu i M6
    const tw = i18n.tIn('asm.metal.toolWeld', lang);
    assert.match(tw, /trójkąt 90°|90° triangle/i);
    assert.match(tw, /kątomierz|protractor/i);
    assert.ok(!/kątownik\/magnes|square\/magnet|imbus|M6/i.test(tw));
    // prepText w prawidłowym języku
    const prep = i18n.tIn('asm.metal.prepText', lang);
    if (lang === 'pl') assert.match(prep, /Sprawdź komplet/i); else assert.match(prep, /Check all parts/i);
    i18n.setLang('pl');
  }
  // instrukcja HTML zawiera tabelę cięć i kroki
  i18n.setLang('pl');
  const html = buildInstructionHTML(b.rows, { hardware: b.hardware, project: 'S725' });
  assert.ok(/1504 mm/.test(html) && /674 mm/.test(html) && /672 mm/.test(html), 'HTML: tabela cięć');
  assert.ok(/data-key="metalCut"/.test(html) && /data-key="metalWeld"/.test(html) && /data-key="metalPaint"/.test(html), 'HTML: karty cięcia/spawanie/malowanie');
  assert.ok(/Cięcie profili|Spawanie stelaża|Oczyszczenie i malowanie/.test(html), 'HTML: polskie tytuły kart');
  // sprzątnięte stare klucze (toolFrame/frameBolt/weldOpt/boltOpt/M6/pająk)
  const src = read('public/js/i18n.js');
  for (const k of ['asm.metal.toolFrame', 'asm.metal.frameBolt', 'metal.variant.weldOpt', 'metal.variant.boltOpt']) assert.ok(!src.includes(k), 'usunięty klucz ' + k);
  assert.ok(!/klucz imbusowy|lub 45°|pająk|spider/i.test(i18n.tIn('asm.metal.weldText', 'pl') + ' ' + i18n.tIn('asm.metal.prepText', 'pl')), 'brak M6/45°/pająka w tekstach PL');
});

test('S725 (5): rysunek ramy — pierścień 1504/674 + 4 nogi 672 pod ramą; nazwy z długościami; brak płyty stelaża', () => {
  const { b } = setup();
  const parts = buildDiagramParts(b.rows);
  const fp = parts.filter((p) => p.elType === 'metalFrame');
  assert.equal(fp.length, 8, '4 nogi + 2 belki długie + 2 krótkie');
  assert.equal(fp.filter((p) => p.name === 'Noga 672').length, 4);
  assert.equal(fp.filter((p) => p.name === 'Belka długa 1504').length, 2);
  assert.equal(fp.filter((p) => p.name === 'Belka krótka 674').length, 2);
  // nogi pod ramą (środek y = 336), belki u góry (środek 692)
  fp.filter((p) => p.name === 'Noga 672').forEach((p) => assert.ok(Math.abs(p.cy - 336) < 0.1 && Math.abs(p.h - 672) < 0.1, 'noga 672 pod ramą'));
  fp.filter((p) => p.name === 'Belka długa 1504').forEach((p) => assert.ok(Math.abs(p.w - 1504) < 0.1 && Math.abs(p.cy - 692) < 0.1, 'belka długa 1504 u góry'));
  fp.filter((p) => p.name === 'Belka krótka 674').forEach((p) => assert.ok(Math.abs(p.t - 674) < 0.1 && Math.abs(p.cy - 692) < 0.1, 'belka krótka 674 u góry'));
  assert.ok(!fp.some((p) => /Pająk|Płytka|Płyta stelaża/.test(p.name)), 'bez pająka/płyty stelaża');
  assert.ok(fp.every((p) => p.cy + p.h / 2 <= 712 + 0.1), 'części stelaża poniżej blatu');
  const bb = partsBounds(parts);
  assert.ok(bb.w >= 1590 && bb.h >= 740 && bb.h <= 760, 'gabaryty: ' + Math.round(bb.w) + '×' + Math.round(bb.h));
});
