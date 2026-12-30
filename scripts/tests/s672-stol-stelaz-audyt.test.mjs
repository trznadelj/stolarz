// S672/S683: stół na stelażu metalowym — instrukcja spawania (stelaż→blat 4 wkręty→stopki→wykończenie),
// karty mimośrodu/Pamiętaj/wzornika ukryte, BOM bez węzłówek/kostek/M6/stężeń (prosta spawana rama),
// 3D nogi licowane z ramą, rysunek ramy, narzędzia spawalnicze/metalowe.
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
import * as drc from '../../public/js/drc.js';
import * as pricing from '../../public/js/pricing.js';
import * as shopping from '../../public/js/shopping.js';
import { goodPracticeHTML, toolsHTML } from '../../public/js/assembly-ikea.js';
import { buildAssemblySteps, hardwareSummary, isMetalFrameRows } from '../../public/js/assembly-steps.js';
import { buildDiagramParts, partsBounds } from '../../public/js/assembly-diagram.js';
import { buildInstructionHTML } from '../../public/js/production-package.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { metalFramePlan } from '../../public/js/metal-frame.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const BANNED_HW = ['metalGusset', 'metalCornerCube', 'metalBrace', 'metalScrew', 'metalAngle'];

function setup(params) {
  resetStorage(); resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2800, depth: 3500 });
  store.state.name = 'S672';
  const p = Object.assign({ materialId: 'm-oak-natural18', width: 1600, depth: 850, height: 750, topThickness: 38, profile: '40', color: 'black', variant: 'weld' }, params || {});
  const els = templates.generateFor('stol-stelaz', p);
  const gid = store.newId('g');
  els.forEach((e) => { e.groupId = gid; });
  store.state.elements = els;
  store.state.groups = [{ id: gid, name: 'Stół na stelażu', memberIds: els.map((e) => e.id), assembly: { kind: 'stol-stelaz', params: p, origin: { x: 0, y: 0, z: 0 }, rotation: 0 } }];
  const b = bom.computeBOM();
  return { els, gid, b, frame: els.find((e) => e.appliance === 'metal-frame'), rows: b.rows, hw: b.hardware };
}
function meshList(frame) {
  const g = new THREE.Group();
  applianceGroup(frame, g);
  g.updateMatrixWorld(true);
  const out = [];
  g.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
    out.push({ ud: o.userData || {}, minY: bb.min.y, maxY: bb.max.y });
  });
  return out;
}

test('S672-1/S683: instrukcja — spawanie stelaża (PL/EN) → blat 4 wkręty → stopki → wykończenie; bez korpusu/AGD/zawiasów', () => {
  for (const lang of ['pl', 'en']) {
    i18n.setLang(lang);
    const { rows, hw } = setup();
    i18n.setLang(lang);
    assert.ok(isMetalFrameRows(rows));
    const steps = buildAssemblySteps(rows, { hardware: hw });
    assert.deepEqual(steps.map((s) => s.key), ['prep', 'metalCut', 'metalTack', 'metalWeld', 'metalPaint', 'feet', 'top', 'finish'], 'kolejność kroków S725 (' + lang + ')');
    assert.ok(!steps.some((s) => ['carcass', 'generic', 'appliances', 'fronts', 'drawers', 'guides', 'back'].indexOf(s.key) >= 0));
    const cut = steps.find((s) => s.key === 'metalCut');
    const tack = steps.find((s) => s.key === 'metalTack');
    const weld = steps.find((s) => s.key === 'metalWeld');
    const paint = steps.find((s) => s.key === 'metalPaint');
    const top = steps.find((s) => s.key === 'top');
    const feet = steps.find((s) => s.key === 'feet');
    const fin = steps.find((s) => s.key === 'finish');
    assert.match(weld.title, /spawanie stelaża|welding the frame/i, 'tytuł kroku spawania (' + lang + '): ' + weld.title);
    assert.match(cut.text, /90°/, 'cięcie 90° (' + lang + ')');
    assert.match(cut.text, /1504/, 'belka długa 1504 w tabeli cięć');
    assert.match(cut.text, /674/, 'belka krótka 674 w tabeli cięć');
    assert.match(cut.text, /672/, 'noga 672 w tabeli cięć');
    assert.match(cut.text, /deburr|burrs|zadziory/i, 'zdjęcie zadziorów');
    assert.match(cut.text, /degrease|odtłuść/i, 'odtłuszczenie');
    assert.ok(cut.extraHTML && /<table/.test(cut.extraHTML) && /1504 mm/.test(cut.extraHTML) && /674 mm/.test(cut.extraHTML) && /672 mm/.test(cut.extraHTML), 'tabela cięć w karcie');
    assert.ok(!/45°|flanki|mitre|chamfer/i.test(cut.text + ' ' + weld.text), 'bez 45°/flanek');
    assert.match(tack.text, /diagonal|przekątne/i, 'kontrola przekątnych pierścienia');
    assert.match(tack.text, /tack|punkt/i, 'punkty/ściegi naprzemiennie');
    assert.match(weld.text, /fillet|pachwinowe/i, 'spoiny pachwinowe');
    assert.match(weld.text, /MIG\/MAG|MMA/i, 'metoda MIG/MAG lub MMA');
    assert.match(weld.text, /2[.,]5/, 'elektroda MMA 2,5 mm dla ścianki 2 mm');
    assert.match(weld.text, /3[.,]2/, 'elektroda MMA 3,2 mm tylko dla kątownika 4 mm');
    assert.match(weld.text, /L 40×40×4|kątownik|angle L/i, 'rozróżnienie kątownika L 40×40×4');
    assert.match(paint.text, /powder|proszkowo/i, 'malowanie proszkowe');
    assert.match(paint.text, /paint|farb|malars|matte black|czarna mat/i, 'farba do metalu / czarna mat');
    assert.match(paint.text, /not grind|nie szlifuj/i, 'nie szlifować spoin na zero');
    assert.match(paint.text, /helmet|przyłbica/i, 'BHP: przyłbica');
    assert.match(paint.text, /ventilat|wentylac/i, 'BHP: wentylacja');
    assert.match(paint.text, /spark|iskr|iskier/i, 'BHP: iskry');
    assert.ok(!/gusset|węzłówk|kostk|stężeni|braces/i.test(weld.text), 'bez węzłówek/kostek/stężeń w kroku spawania');
    assert.ok(top.rows.length >= 1 && /Blat|Table top/i.test(top.rows[0].name));
    assert.match(top.text, /6 (wkręt|wood screw|screw)/i, 'blat 6 wkrętami: ' + top.text);
    assert.match(top.text, /3 per|po 3 na belkę/i, '3 wkręty na belkę długą');
    assert.match(top.text, /Ø5/, 'otwór Ø5 w belce');
    assert.ok(!/zawias|front|zawieszeni|AGD|hinge/i.test(fin.text), 'finish bez zawiasów/frontów/AGD');
    const summary = hardwareSummary(hw);
    assert.match(summary, /(Profil stalowy|Steel profile) 40×40×2 mm \((mb|per m)\): 7\.04 (mb|m)/, 'profil w mb: ' + summary);
    assert.match(summary, /(Wkręt do drewna 5×40|Wood screw 5×40)[^•]*: 6/, '6 wkrętów blatu w podsumowaniu');
    assert.ok(!/metalScrew|M6×20|węzłów|kostk|stężeni|gusset|cube|brace/i.test(summary), 'podsumowanie bez usuniętych pozycji');
    i18n.setLang('pl');
  }
});

test('S672-2/S683: karty Pamiętaj / Mimośród-konfirmat / wzornik ukryte dla stołu; filtrowane dla mebli', () => {
  const { rows, hw } = setup();
  assert.equal(goodPracticeHTML({ rows, hardware: hw }), '', 'brak karty Pamiętaj dla stołu metalowego');
  const plainRows = [{ name: 'Bok lewy', kind: 'Płyta' }, { name: 'Dno', kind: 'Płyta' }];
  const h1 = goodPracticeHTML({ rows: plainRows, hardware: { confirmat: 0, eccentric: 0, runner: 0 } });
  assert.ok(!h1.includes('data-tip="confirmat"') && !h1.includes('data-tip="eccentric"') && !h1.includes('data-tip="guides"'));
  assert.ok(h1.includes('data-tip="perp"') && h1.includes('data-tip="tight"'));
  const h2 = goodPracticeHTML({ rows: plainRows, hardware: { confirmat: 12, eccentric: 4 } });
  assert.ok(h2.includes('data-tip="confirmat"') && h2.includes('data-tip="eccentric"'));
  assert.ok(goodPracticeHTML().includes('data-tip="confirmat"'), 'bez opcji = pełna lista (zgodność wstecz)');
  const instr = buildInstructionHTML(rows, { hardware: hw, project: 'S683' });
  assert.ok(!instr.includes('id="pr-remember"') && !instr.includes('data-tip="confirmat"') && !instr.includes('data-tip="eccentric"'));
  assert.ok(!instr.includes('wzornik-zawias') && !instr.includes('hinge-jig'));
  assert.ok(!/Mimośród czy konfirmat|Eccentric or confirmat/i.test(instr));
  assert.ok(/Spawanie stelaża|Welding the frame/i.test(instr), 'paczka: krok spawania w instrukcji');
  const st = read('public/js/assembly-standalone.js');
  assert.ok(st.includes('isMetalFrame') && st.includes('!isMetalFrame && !jointCardDone'));
  assert.ok(st.includes("isMetalFrame ? '' : goodPracticeHTML({ rows: rows, hardware: hw })"));
  assert.ok(st.includes('toolsHTML({ metalFrame: isMetalFrame })'));
  const pkg = read('public/js/production-package.js');
  assert.ok(pkg.includes('isMetalFrame') && pkg.includes("hasHinges && !isMetalFrame ? hingeJigHTML() : ''"));
  const instrText = buildInstructionHTML(rows, { hardware: hw, project: 'S725' });
  assert.ok(/1504 mm/.test(instrText) && /674 mm/.test(instrText) && /672 mm/.test(instrText), 'paczka: tabela cięć w instrukcji');
});

test('S672-3/S683: BOM/okucia/wycena — prosta rama: 7,2 mb profilu, 4 stopki, 4 wkręty blatu; zero węzłówek/kostek/M6/stężeń', () => {
  const s = setup();
  assert.equal(s.b.hardware.metalProfile40, 7.04);
  assert.equal(s.b.hardware.metalFoot, 4);
  assert.equal(s.b.hardware.metalTopScrew, 6);
  for (const k of BANNED_HW) assert.ok(!(s.b.hardware[k] > 0), 'BOM bez ' + k);
  const metalRow = s.b.rows.find((r) => r.mechanism === 'metal-frame');
  const cutRows = s.b.rows.filter((r) => r.mechanism === 'metal-frame' || r.mechanism === 'metal-frame-cut');
  assert.equal(cutRows.length, 3, 'BOM: 3 pozycje cięcia');
  assert.ok(cutRows.some((r) => /Belka długa|Long beam/i.test(r.name) && /1504 mm/.test(r.name) && /90°/.test(r.name)), 'belka długa 1504');
  assert.ok(cutRows.some((r) => /Belka krótka|Short beam/i.test(r.name) && /674 mm/.test(r.name)), 'belka krótka 674');
  assert.ok(cutRows.some((r) => /Noga|Leg/i.test(r.name) && /672 mm/.test(r.name) && /4/.test(r.name)), 'noga 672 ×4');
  assert.ok(!cutRows.some((r) => /mb|Stół na stelażu metalowym/.test(r.name)), 'bez zbiorczego „stelaż X mb”');
  const fits = bom.fittingsList();
  assert.equal(fits.length, 3, 'okucia: profil mb + stopki + wkręty blatu');
  assert.deepEqual(fits.map((x) => x.key).sort(), ['metalFoot', 'metalProfile40', 'metalTopScrew']);
  assert.equal(fits.find((x) => x.key === 'metalProfile40').unit, 'mb');
  assert.equal(fits.find((x) => x.key === 'metalProfile40').qty, 7.04);
  assert.equal(fits.find((x) => x.key === 'metalTopScrew').qty, 6);
  assert.equal(fits.find((x) => x.key === 'metalFoot').qty, 4);
  for (const k of BANNED_HW) assert.ok(!fits.some((x) => x.key === k), 'okucia bez ' + k);
  const pt = bom.pricingTotals();
  assert.equal(pt.fitItems.length, 3);
  assert.ok(!pt.fitItems.some((x) => BANNED_HW.includes(x.key)));
  const expected = 7.04 * pricing.PRICES.hardware.metalProfile40 + 4 * pricing.PRICES.hardware.metalFoot + 6 * pricing.PRICES.hardware.metalTopScrew;
  assert.ok(pt.fittingCost >= expected - 0.02, 'wycena: ' + pt.fittingCost + ' >= ' + expected);
  const html = bom.bomHTML(false);
  assert.ok(html.includes('[SKU: metal-profile-40x40x2]') && html.includes('[SKU: metal-top-screw-5x40]') && html.includes('[SKU: metal-foot-adjustable]'));
  assert.ok(!/metal-gusset|metal-corner-cube|metal-brace|metal-screw-m6/i.test(html));
  const shop = shopping.computeShopping().groups.map((g) => g.items.map((x) => (x.name || '') + ' ' + (x.sku || '') + ' ' + x.qty).join(' | ')).join(' | ');
  assert.ok(shop.includes('metal-profile-40x40x2') && shop.includes('metal-top-screw-5x40'));
  assert.ok(!/metal-gusset|metal-corner-cube|metal-brace|metal-screw-m6/i.test(shop));
  // wariant bolt → i tak spawany (bez M6)
  const sb = setup({ variant: 'bolt' });
  assert.deepEqual(sb.b.hardware.metalProfile40, 7.04);
  for (const k of BANNED_HW) assert.ok(!(sb.b.hardware[k] > 0));
  const pw = metalFramePlan({ variant: 'weld' }), pb = metalFramePlan({ variant: 'bolt' });
  assert.equal(pw.variant, 'weld'); assert.equal(pb.variant, 'weld');
  assert.deepEqual(pw.hardware, { metalProfile40: 7.04, metalFoot: 4, metalTopScrew: 6 });
  assert.deepEqual(pb.hardware, pw.hardware);
  assert.equal(pw.screws, undefined); assert.equal(pb.screws, undefined);
  for (const v of ['weld', 'bolt']) {
    setup({ variant: v });
    const errs = drc.runDRC().filter((x) => x.kind === 'error' || x.severity === 'error');
    assert.equal(errs.length, 0, 'DRC 0 (' + v + ')');
  }
});

test('S672-4/S683: 3D — prosta rama spawana: nogi licowane z ramą, stopki, 4 wkręty; brak pająka/węzłówek/kostek/M6/stężeń', () => {
  for (const profile of ['40', '50']) {
    const { frame } = setup({ profile });
    const plan = metalFramePlan({ profile });
    const ms = meshList(frame);
    const topBottomY = plan.height - plan.topThickness;
    const legs = ms.filter((m) => m.ud.metalProfile === 'leg');
    const rails = ms.filter((m) => m.ud.metalProfile === 'railLong' || m.ud.metalProfile === 'railShort');
    assert.equal(legs.length, 4, '4 nogi (' + profile + ')');
    assert.equal(rails.length, 4, '4 belki ramy');
    assert.ok(legs.every((m) => Math.abs(m.maxY - (plan.frameHeight - plan.size)) < 0.01), 'S725: góra nogi = spód belki (' + (plan.frameHeight - plan.size) + ')');
    assert.ok(rails.every((m) => Math.abs(m.maxY - plan.frameHeight) < 0.01), 'góra belek = rama (spaw)');
    assert.ok(legs.every((m) => m.maxY <= topBottomY + 0.01), 'rama nie wchodzi w blat');
    assert.equal(ms.filter((m) => m.ud.metalTopScrew).length, plan.topScrews, '6 wkrętów blatu (1600) / 4 dla mniejszych');
    assert.equal(ms.filter((m) => m.ud.metalFoot).length, 4, '4 stopki');
    assert.equal(ms.filter((m) => m.ud.metalFootPart).length, 8, 'stopka regulowana: nakrętka + trzpień');
    for (const f of ['metalGusset', 'metalCornerCube', 'metalBrace', 'metalScrew', 'metalAngle', 'metalSpiderPlate']) assert.equal(ms.filter((m) => m.ud[f]).length, 0, '3D bez ' + f);
    assert.equal(ms.filter((m) => m.ud.metalProfile === 'spiderX' || m.ud.metalProfile === 'spiderZ').length, 0, '3D bez pająka');
    assert.ok(ms.every((m) => m.maxY <= topBottomY + 0.01), 'żaden element stelaża nie wchodzi w blat');
    assert.ok(ms.length >= 22, 'geometria: 8 profili + stopki (3 meshe/szt.) + 4 wkręty: ' + ms.length);
  }
});

test('S672-5/S683: rysunek — rama + 4 nogi (bez pająka), narzędzia spawalnicze/metalowe, props i i18n', () => {
  const { rows } = setup();
  const parts = buildDiagramParts(rows);
  const fp = parts.filter((p) => p.elType === 'metalFrame');
  assert.equal(fp.length, 8, '4 nogi + 2 długie + 2 krótkie');
  assert.equal(fp.filter((p) => p.name === 'Noga 672').length, 4);
  assert.equal(fp.filter((p) => p.name === 'Belka długa 1504').length, 2);
  assert.equal(fp.filter((p) => p.name === 'Belka krótka 674').length, 2);
  assert.ok(!fp.some((p) => /Pająk|Płytka/.test(p.name)), 'brak pająka na rysunku');
  assert.ok(!fp.some((p) => p.dx >= 1500 && p.dy >= 700), 'brak bryły-płyty stelaża');
  assert.ok(fp.every((p) => p.cy + p.dy / 2 <= 712 + 0.1), 'części ramy poniżej/na spodzie blatu');
  const bb = partsBounds(parts);
  assert.ok(bb.w >= 1590 && bb.h >= 740 && bb.h <= 760, 'gabaryty: ' + Math.round(bb.w) + '×' + Math.round(bb.h));
  const mt = toolsHTML({ metalFrame: true });
  for (const t of ['welder', 'helmet', 'wireBrush', 'grinder', 'clamp', 'drill', 'level']) assert.ok(mt.includes('data-tool="' + t + '"'), 'narzędzie metalowe/spawalnicze: ' + t);
  assert.ok(!mt.includes('data-tool="forstner15"') && !mt.includes('data-tool="forstner35"') && !mt.includes('data-tool="confirmatbit"'), 'bez stolarskich');
  const wt = toolsHTML();
  assert.ok(wt.includes('data-tool="forstner35"'), 'domyślne narzędzia stolarskie bez zmian');
  const st = read('public/js/assembly-standalone.js');
  assert.ok(st.includes("prep: 'asm.metal.toolPrep'") && st.includes("metalCut: 'asm.metal.toolCut'") && st.includes("metalWeld: 'asm.metal.toolWeld'") && st.includes("feet: 'asm.metal.toolFeet'"));
  const props = read('public/js/props.js');
  assert.ok(props.includes("kind === 'stol-stelaz'") && props.includes('as-frame-color') && props.includes('as-frame-profile') && props.includes('as-top-thickness'));
  assert.ok(!props.includes('as-frame-variant'), 'brak wyboru wariantu (tylko spawany)');
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  for (const k of ['asm.metal.cutTitle', 'asm.metal.cutText', 'asm.metal.tackTitle', 'asm.metal.tackText', 'asm.metal.weldTitle', 'asm.metal.weldText', 'asm.metal.paintTitle', 'asm.metal.paintText', 'asm.metal.toolWeld', 'asm.metal.toolCut', 'asm.metal.toolPrep', 'asm.s170.tool.welder', 'asm.s170.tool.helmet', 'asm.s170.tool.wireBrush', 'asm.s170.tool.grinder', 'asm.s170.tool.clamp']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'klucz PL/EN: ' + k);
  }
  assert.match(i18n.tIn('asm.metal.weldTitle', 'pl'), /Spawanie stelaża/);
  assert.match(i18n.tIn('asm.metal.weldTitle', 'en'), /Welding the frame/i);
  assert.match(i18n.tIn('asm.metal.prepText', 'pl'), /Sprawdź komplet/i, 'PL prepText po polsku');
  assert.match(i18n.tIn('asm.metal.prepText', 'en'), /Check all parts/i, 'EN prepText po angielsku');
  const enCut = i18n.tIn('asm.metal.cutText', 'en'), plCut = i18n.tIn('asm.metal.cutText', 'pl');
  const enTack = i18n.tIn('asm.metal.tackText', 'en'), plTack = i18n.tIn('asm.metal.tackText', 'pl');
  const enTxt = i18n.tIn('asm.metal.weldText', 'en'), plTxt = i18n.tIn('asm.metal.weldText', 'pl');
  const enPaint = i18n.tIn('asm.metal.paintText', 'en'), plPaint = i18n.tIn('asm.metal.paintText', 'pl');
  for (const [txt, lang] of [[plTxt, 'pl'], [enTxt, 'en']]) {
    assert.ok(!/45°|flanki|mitre|chamfer/i.test(txt), lang + ': bez 45°/flanek');
    assert.match(txt, /2[.,]5/, lang + ': elektroda 2,5 mm');
    assert.match(txt, /MIG\/MAG|MMA/i, lang + ': metoda spawania');
    assert.match(txt, /pachwinowe|fillet/i, lang + ': spoiny pachwinowe');
  }
  assert.match(plCut, /\{cuts\}/); assert.match(enCut, /\{cuts\}/); assert.match(plCut, /90°/); assert.match(enCut, /90°/);
  assert.match(plTack, /przekątne/i); assert.match(enTack, /diagonal/i);
  for (const [txt, lang] of [[plPaint, 'pl'], [enPaint, 'en']]) {
    assert.match(txt, /proszkowo|powder/i, lang + ': malowanie proszkowe');
    assert.match(txt, /przyłbica|helmet/i, lang + ': BHP');
    assert.match(txt, /wentylac|ventilat/i, lang + ': wentylacja');
    assert.match(txt, /iskr|iskier|spark/i, lang + ': iskry');
    assert.ok(/nie szlifuj|not grind/i.test(txt), lang + ': nie szlifować na zero');
  }
  assert.ok(!/toolFrame|frameBolt|weldOpt|boltOpt/i.test(read('public/js/i18n.js')), 'posprzątane klucze bolt/pająk/toolFrame');
});
