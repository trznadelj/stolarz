import { readAppSrc } from './app-src.mjs';
// S368: AI od zera — silnik mebla z briefu (JSON): normalizacja briefu, deterministyczny plan
// (boki, dno, wierzch, plecy HDF 4, polki 32 mm, drzwi z zawiasami, szuflady z prowadnicami),
// walidacja wneki/luzow/kolizji, autonaprawa, prompt LLM + parser odpowiedzi.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import {
  FURNITURE_KINDS, FURNITURE_BRIEF_LIMITS, FURNITURE_CLEARANCE, SHELF_PITCH,
  normalizeFurnitureBrief, buildFurniturePlan, validateFurniturePlan, repairFurniturePlan,
  hingeCountForDoor, slopeCeilingMin, buildFurniturePrompt, parseFurnitureResponse, decideNextStep,
  elementAabb
} from '../../public/js/ai-furniture.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SRC = read('public/js/ai-furniture.js');
const APP = readAppSrc();
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= (eps == null ? 0.05 : eps), (msg || '') + ' (' + a + ' vs ' + b + ')');
const byKey = (plan, key) => plan.elements.find((e) => e.key === key);
const keysOf = (plan) => plan.elements.map((e) => e.key);
const validBrief = (over) => Object.assign({ width: 800, height: 2200, depth: 500, shelves: 3, doors: 2 }, over || {});

test('S368: brief — domyslne wartosci, aliasy i idempotencja normalizacji', () => {
  const n = normalizeFurnitureBrief({ width: '800', height: 2200, depth: 500, shelves: 3, doors: 2 });
  assert.equal(n.ok, true);
  assert.deepEqual(n.errors, []);
  const b = n.brief;
  assert.equal(b.kind, 'cabinet');
  assert.equal(b.width, 800); assert.equal(b.height, 2200); assert.equal(b.depth, 500);
  assert.equal(b.thickness, 18);
  assert.equal(b.shelves, 3); assert.equal(b.doors, 2); assert.equal(b.doorsOpenSide, 'left');
  assert.equal(b.drawers, 0); assert.equal(b.hasBack, true); assert.equal(b.plinth, 0);
  assert.equal(b.materialId, null); assert.equal(b.alcove, null); assert.equal(b.notes, '');
  // normalizacja jest idempotentna
  const n2 = normalizeFurnitureBrief(b);
  assert.equal(n2.ok, true);
  assert.deepEqual(n2.brief, b);
  // aliasy (szafa, w/h/d, przecinek)
  const w = normalizeFurnitureBrief({ kind: 'szafa', w: '1000', h: '2000', d: '600,5', doors: 2, shelves: 4 });
  assert.equal(w.ok, true);
  assert.equal(w.brief.kind, 'wardrobe'); assert.equal(w.brief.width, 1000); assert.equal(w.brief.height, 2000); assert.equal(w.brief.depth, 600.5);
  // domyslne wartosci wg rodzaju
  const du = normalizeFurnitureBrief({ kind: 'drawer-unit', width: 600, height: 720, depth: 500 });
  assert.equal(du.ok, true); assert.equal(du.brief.drawers, 3); assert.equal(du.brief.doors, 0); assert.equal(du.brief.shelves, 0);
  const bench = normalizeFurnitureBrief({ kind: 'bench', width: 1000, height: 450, depth: 380 });
  assert.equal(bench.ok, true); assert.equal(bench.brief.doors, 0); assert.equal(bench.brief.shelves, 0); assert.equal(bench.brief.drawers, 0);
  const shelf = normalizeFurnitureBrief({ kind: 'shelf', width: 800, height: 1800, depth: 300 });
  assert.equal(shelf.ok, true); assert.equal(shelf.brief.shelves, 3); assert.equal(shelf.brief.doors, 0);
  // back: none -> hasBack false, material/materialId
  const nb = normalizeFurnitureBrief({ width: 500, height: 800, depth: 300, back: 'none', materialId: 'm-oak' });
  assert.equal(nb.ok, true); assert.equal(nb.brief.hasBack, false); assert.equal(nb.brief.materialId, 'm-oak');
  // alcove normalizacja + skos
  const al = normalizeFurnitureBrief({ width: 800, height: 1800, depth: 500, alcove: { width: '1000', height: 2400, depth: 600, slope: '30' } });
  assert.equal(al.ok, true);
  assert.deepEqual(al.brief.alcove, { width: 1000, height: 2400, depth: 600, slopeDeg: 30 });
  assert.equal(FURNITURE_KINDS.length, 8); // S619: + closet/sloped/corner
  assert.equal(FURNITURE_CLEARANCE, 10);
});

test('S368: brief — brakujace wymiary daje czytelne bledy i pytania (AI nie wymysla)', () => {
  const n = normalizeFurnitureBrief({});
  assert.equal(n.ok, false); assert.equal(n.brief, null);
  const codes = n.errors.map((e) => e.code).sort();
  assert.deepEqual(codes, ['missing_depth', 'missing_height', 'missing_width']);
  assert.equal(n.questions.length, 3);
  assert.ok(n.questions.some((q) => /szeroko[śs][ćc]/i.test(q)), 'pytanie o szerokosc');
  assert.ok(n.errors.every((e) => e.msg && e.msg.length > 5), 'kazdy blad ma czytelny komunikat');
  // pytania z LLM zachowane razem z brakujacym wymiarem
  const q = normalizeFurnitureBrief({ width: 800, height: null, depth: 500, questions: ['Czy ma byc polka?'] });
  assert.equal(q.ok, false);
  assert.deepEqual(q.errors.map((e) => e.code), ['missing_height']);
  assert.ok(q.questions.includes('Czy ma byc polka?'));
  assert.ok(q.questions.some((s) => /wysoko[śs][ćc]/i.test(s)));
  // smieciowe wejscie
  const bad = normalizeFurnitureBrief('to nie brief');
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => e.code === 'brief_invalid'));
});

test('S368: brief — zakresy, typy i sprzecznosci odrzucane z czytelnymi bledami', () => {
  const t1 = normalizeFurnitureBrief({ width: 50, height: 5000, depth: 10 });
  assert.equal(t1.ok, false);
  const c1 = t1.errors.map((e) => e.code).sort();
  assert.deepEqual(c1, ['depth_range', 'height_range', 'width_range']);
  assert.ok(t1.errors.find((e) => e.code === 'width_range').msg.includes('100-4000'));

  const t2 = normalizeFurnitureBrief({ width: 'abc', height: 1000, depth: 500 });
  assert.equal(t2.ok, false);
  assert.deepEqual(t2.errors.map((e) => e.code), ['width_invalid']);

  const one = (over) => normalizeFurnitureBrief(Object.assign({ width: 600, height: 1000, depth: 400 }, over));
  assert.ok(one({ doors: 3 }).errors.some((e) => e.code === 'doors_invalid'));
  assert.ok(one({ kind: 'spaceship' }).errors.some((e) => e.code === 'kind_unknown'));
  assert.ok(one({ thickness: 5 }).errors.some((e) => e.code === 'thickness_range'));
  assert.ok(one({ shelves: -1 }).errors.some((e) => e.code === 'shelves_range'));
  assert.ok(one({ drawers: 99 }).errors.some((e) => e.code === 'drawers_range'));
  assert.ok(one({ doorsOpenSide: 'up' }).errors.some((e) => e.code === 'doorsOpenSide_invalid'));
  assert.ok(one({ plinth: 999 }).errors.some((e) => e.code === 'plinth_range'));
  assert.ok(one({ hasBack: 'moze' }).errors.some((e) => e.code === 'hasBack_invalid'));
  assert.ok(one({ materialId: 123 }).errors.some((e) => e.code === 'materialId_invalid'));
  assert.ok(one({ notes: { x: 1 } }).errors.some((e) => e.code === 'notes_invalid'));
  assert.ok(one({ alcove: 'x' }).errors.some((e) => e.code === 'alcove_invalid'));

  assert.ok(normalizeFurnitureBrief({ width: 800, height: 1800, depth: 500, alcove: { width: 1000, height: 2200, depth: 600, slopeDeg: 90 } }).errors.some((e) => e.code === 'alcove_slope_range'));
  assert.ok(normalizeFurnitureBrief({ width: 800, height: 1800, depth: 500, alcove: { width: 1000, depth: 600, slopeDeg: 30 } }).errors.some((e) => e.code === 'alcove_slope_needs_height'));

  // sprzecznosci wymiarowe
  assert.ok(normalizeFurnitureBrief({ width: 600, height: 1000, depth: 50 }).errors.some((e) => e.code === 'depth_too_shallow'), 'glebokosc < 2T+20');
  assert.ok(normalizeFurnitureBrief({ width: 600, height: 150, depth: 300, plinth: 100 }).errors.some((e) => e.code === 'plinth_too_high'), 'cokol zjada korpus');
  assert.ok(normalizeFurnitureBrief({ width: 500, height: 300, depth: 300, shelves: 12, doors: 0 }).errors.some((e) => e.code === 'shelves_too_many'), 'za duzo polek');
  assert.ok(normalizeFurnitureBrief({ width: 500, height: 1000, depth: 300, shelves: 1, doors: 0, drawers: 2 }).errors.some((e) => e.code === 'shelves_with_drawers'), 'polki przy szufladach na calym froncie');
});

test('S368: plan — szafka 800x2200x500, 3 polki, 2 drzwi, plecy HDF 4, system 32 mm', () => {
  const brief = normalizeFurnitureBrief(validBrief()).brief;
  const plan = buildFurniturePlan(brief);
  assert.deepEqual(keysOf(plan), ['side_left', 'side_right', 'bottom', 'top', 'back', 'shelf_1', 'shelf_2', 'shelf_3', 'door_left', 'door_right']);
  assert.equal(plan.elements.length, 10);
  assert.equal(plan.kind, 'cabinet');
  const L = byKey(plan, 'side_left'), R = byKey(plan, 'side_right');
  assert.equal(L.type, 'panel'); assert.equal(L.width, 500); assert.equal(L.height, 2200); assert.equal(L.thickness, 18);
  near(L.x, -391); near(L.y, 1100); near(L.y, 1100); near(L.ry, Math.PI / 2); near(R.x, 391);
  const B = byKey(plan, 'bottom'), Tp = byKey(plan, 'top');
  assert.equal(B.width, 764); assert.equal(B.height, 500); near(B.y, 9); near(B.rx, -Math.PI / 2);
  assert.equal(Tp.width, 764); near(Tp.y, 2191); near(Tp.rx, Math.PI / 2);
  const back = byKey(plan, 'back');
  assert.equal(back.width, 764); assert.equal(back.height, 2164); assert.equal(back.thickness, 4);
  assert.equal(back.materialId, 'm-hdf4'); assert.equal(back.isBack, true); near(back.z, -238);
  // polki na siatce 32 mm od yBot=18, rownomiernie
  const shelves = plan.elements.filter((e) => e.key && e.key.indexOf('shelf_') === 0);
  assert.deepEqual(shelves.map((s) => s.y), [562, 1106, 1650]);
  shelves.forEach((s) => {
    assert.equal(s.width, 764); assert.equal(s.height, 486); assert.equal(s.z, 7); near(s.rx, -Math.PI / 2);
    near((s.y - 18) / SHELF_PITCH, Math.round((s.y - 18) / SHELF_PITCH), 1e-9, 'siatka 32 mm');
  });
  // drzwi nakladane: 2 mm luzu na strone, 4 mm miedzy skrzydlami
  const dl = byKey(plan, 'door_left'), dr = byKey(plan, 'door_right');
  assert.equal(dl.type, 'door'); assert.equal(dl.width, 396); assert.equal(dl.height, 2196);
  near(dl.x, -200); near(dr.x, 200); near(dl.y, 1100); near(dl.z, 259);
  assert.equal(dl.hingeSide, 'left'); assert.equal(dr.hingeSide, 'right');
  assert.equal(dl.hingeCount, 3); assert.equal(dr.hingeCount, 3); // wysokie waskie skrzydlo: max 3 (hinge.js)
  // okucia
  assert.deepEqual(plan.hardware, Object.assign({}, plan.hardware, {
    confirmats: 4, camLocks: 4, hinges: 6, slides: 0, shelfPins: 12, backPanels: 1
  }));
  // walidacja czysta
  const v = validateFurniturePlan(plan, brief);
  assert.equal(v.ok, true, v.errors.map((e) => e.code + ': ' + e.msg).join(' | '));
  assert.deepEqual(v.errors, []);
  assert.deepEqual(v.warnings, []);
  // kazdy element ma komplet pol numerycznych i unikalny klucz
  const keys = plan.elements.map((e) => e.key);
  assert.equal(new Set(keys).size, keys.length);
  plan.elements.forEach((e) => {
    ['width', 'height', 'thickness', 'x', 'y', 'z', 'rx', 'ry', 'rz'].forEach((k) => assert.ok(Number.isFinite(e[k]), e.key + '.' + k));
    assert.ok(e.name && e.nameEn, e.key + ' ma nazwe PL/EN');
    assert.ok(elementAabb(e), e.key + ' ma AABB');
  });
});

test('S368: plan — niska szafka 600x720x400 (1 polka, 2 drzwi, 2 zawiasy na skrzydlo)', () => {
  const brief = normalizeFurnitureBrief({ width: 600, height: 720, depth: 400, shelves: 1, doors: 2 }).brief;
  const plan = buildFurniturePlan(brief);
  assert.deepEqual(keysOf(plan), ['side_left', 'side_right', 'bottom', 'top', 'back', 'shelf_1', 'door_left', 'door_right']);
  const sh = byKey(plan, 'shelf_1');
  assert.equal(sh.width, 564); assert.equal(sh.height, 386); assert.equal(sh.z, 7); assert.equal(sh.y, 370);
  near((sh.y - 18) / 32, Math.round((sh.y - 18) / 32), 1e-9);
  const dl = byKey(plan, 'door_left'), dr = byKey(plan, 'door_right');
  assert.equal(dl.width, 296); assert.equal(dl.height, 716); near(dl.x, -150); near(dr.x, 150); near(dl.z, 209);
  assert.equal(dl.hingeCount, 2); assert.equal(dr.hingeCount, 2);
  assert.equal(plan.hardware.hinges, 4); assert.equal(plan.hardware.shelfPins, 4);
  assert.equal(plan.hardware.slides, 0);
  const v = validateFurniturePlan(plan, brief);
  assert.equal(v.ok, true, v.errors.map((e) => e.msg).join(' | '));
  // wariant pojedynczych drzwi: strona otwierania okresla strone zawiasow (przeciwna)
  const one = normalizeFurnitureBrief({ width: 600, height: 720, depth: 400, shelves: 0, doors: 1, doorsOpenSide: 'right' }).brief;
  const p1 = buildFurniturePlan(one);
  const d = byKey(p1, 'door');
  assert.equal(d.hingeSide, 'left'); assert.equal(d.width, 596); assert.equal(d.height, 716);
  assert.equal(validateFurniturePlan(p1, one).ok, true);
});

test('S368: plan — szafka pod skos (wneka ze slopeDeg) + walidacja i naprawa wysokosci', () => {
  const alcove = { width: 1000, height: 2400, depth: 600, slopeDeg: 30 };
  const briefOk = normalizeFurnitureBrief({ width: 800, height: 1800, depth: 500, shelves: 2, doors: 2, alcove }).brief;
  const planOk = buildFurniturePlan(briefOk);
  assert.equal(planOk.params.height, 1800);
  assert.ok(planOk.notes.some((n) => /Skos/i.test(n)), 'notatka o skosie');
  assert.ok(planOk.notes.some((n) => /1880/.test(n)), 'najnizszy sufit okolo 1880 mm: ' + planOk.notes.join(' | '));
  const vOk = validateFurniturePlan(planOk, briefOk);
  assert.equal(vOk.ok, true, vOk.errors.map((e) => e.msg).join(' | '));
  // 2400 - ((1000+800)/2)*tan30 = 1880.4
  near(slopeCeilingMin(briefOk), 1880.4, 0.2);

  // za wysoka szafka pod skosem -> blad fixable, repair przycina do 1870 mm
  const briefTall = normalizeFurnitureBrief({ width: 800, height: 1900, depth: 500, shelves: 2, doors: 2, alcove }).brief;
  const planTall = buildFurniturePlan(briefTall);
  const vTall = validateFurniturePlan(planTall, briefTall);
  assert.equal(vTall.ok, false);
  const eSlope = vTall.errors.find((e) => e.code === 'alcove_slope');
  assert.ok(eSlope, 'blad alcove_slope: ' + vTall.errors.map((e) => e.code).join(','));
  assert.equal(eSlope.fixable, true);
  assert.ok(vTall.warnings.some((w) => /skos/i.test(w)));
  const rep = repairFurniturePlan(planTall, briefTall);
  assert.equal(rep.ok, true, rep.errors.map((e) => e.msg).join(' | '));
  assert.equal(rep.brief.height, 1870);
  assert.equal(rep.plan.params.height, 1870);
  assert.ok(rep.fixes.some((f) => f.code === 'alcove_slope' && f.from === 1900 && f.to === 1870));
  assert.equal(validateFurniturePlan(rep.plan, rep.brief).ok, true);
  // skrzydla drzwi tez krotsze
  const dr = byKey(rep.plan, 'door_left');
  near(dr.height, 1870 - 4);
});

test('S368: plan — wneka: bledy szerokosc/glebokosc/wysokosc i naprawa z luzem 10 mm', () => {
  const brief = normalizeFurnitureBrief({
    width: 1000, height: 2395, depth: 600, thickness: 18, shelves: 1, doors: 1,
    alcove: { width: 1000, height: 2400, depth: 600 }
  }).brief;
  const plan = buildFurniturePlan(brief);
  const v = validateFurniturePlan(plan, brief);
  assert.equal(v.ok, false);
  const codes = v.errors.map((e) => e.code).sort();
  assert.ok(codes.includes('alcove_width')); assert.ok(codes.includes('alcove_depth')); assert.ok(codes.includes('alcove_height'));
  assert.ok(v.errors.every((e) => e.fixable === true), 'wszystkie bledy wneki sa naprawialne');
  const rep = repairFurniturePlan(plan, brief);
  assert.equal(rep.ok, true, rep.errors.map((e) => e.msg).join(' | '));
  assert.equal(rep.brief.width, 990);
  assert.equal(rep.brief.height, 2390);
  assert.equal(rep.brief.depth, 572); // 600 - 10 - 18 (front)
  assert.equal(rep.plan.params.width, 990); assert.equal(rep.plan.params.height, 2390); assert.equal(rep.plan.params.depth, 572);
  const fc = rep.fixes.map((f) => f.code).sort();
  assert.ok(fc.includes('alcove_width') && fc.includes('alcove_depth') && fc.includes('alcove_height'));
  const v2 = validateFurniturePlan(rep.plan, rep.brief);
  assert.equal(v2.ok, true, v2.errors.map((e) => e.msg).join(' | '));
  // plan reprezentuje dokladnie limity: 10 mm luzu wzgledem wneki
  assert.equal(rep.plan.params.width, 1000 - FURNITURE_CLEARANCE);
  assert.equal(rep.plan.params.height, 2400 - FURNITURE_CLEARANCE);
  assert.equal(rep.plan.params.depth + 18, 600 - FURNITURE_CLEARANCE);
});

test('S368: plan — komoda (drawer-unit): 3 szuflady, skrzynie, prowadnice, brak drzwi', () => {
  const brief = normalizeFurnitureBrief({ kind: 'drawer-unit', width: 600, height: 720, depth: 500 }).brief;
  const plan = buildFurniturePlan(brief);
  assert.equal(plan.kind, 'drawer-unit');
  assert.deepEqual(keysOf(plan), ['side_left', 'side_right', 'bottom', 'top', 'back', 'drawer_1', 'drawer_2', 'drawer_3']);
  const d1 = byKey(plan, 'drawer_1'), d2 = byKey(plan, 'drawer_2'), d3 = byKey(plan, 'drawer_3');
  assert.equal(d1.type, 'drawer'); assert.equal(d1.width, 596); near(d1.height, 237.3); near(d1.z, 259);
  near(d1.y, 120.7); near(d2.y, 360); near(d3.y, 599.3);
  [d1, d2, d3].forEach((d) => {
    assert.equal(d.box.width, 538); // 564 - 2*13
    assert.equal(d.box.depth, 466); // 486 - 20
    assert.equal(d.box.height, 213.3);
    assert.deepEqual(d.slide, { count: 2, length: 450 });
  });
  assert.equal(plan.hardware.slides, 6);
  assert.equal(plan.hardware.hinges, 0);
  assert.equal(plan.hardware.shelfPins, 0);
  assert.ok(!plan.elements.some((e) => e.type === 'door'));
  const v = validateFurniturePlan(plan, brief);
  assert.equal(v.ok, true, v.errors.map((e) => e.msg).join(' | '));
  assert.deepEqual(v.warnings, []);
});

test('S368: plan — szafka z 2 szufladami + 1 drzwiami + 1 polka (polka nad szufladami)', () => {
  const brief = normalizeFurnitureBrief({ width: 800, height: 720, depth: 500, shelves: 1, doors: 1, drawers: 2 }).brief;
  const plan = buildFurniturePlan(brief);
  const d1 = byKey(plan, 'drawer_1'), d2 = byKey(plan, 'drawer_2'), door = byKey(plan, 'door'), sh = byKey(plan, 'shelf_1');
  assert.ok(d1 && d2 && door && sh);
  assert.equal(d1.height, 180); assert.equal(d2.height, 180);
  near(d2.y + d2.height / 2, 364); // gora szuflad
  near(door.y - door.height / 2, 366); // drzwi 2 mm nad szufladami
  assert.equal(door.width, 796); assert.equal(door.hingeCount, 3, 'szerokie skrzydlo 796 mm (>650) -> min. 3 zawiasy');
  assert.equal(door.hingeSide, 'right'); // doorsOpenSide=left -> zawiasy po prawej
  assert.equal(sh.y, 530);
  assert.ok(sh.y - 18 / 2 > d2.y + d2.height / 2, 'polka nad szufladami');
  assert.equal(plan.hardware.slides, 4); assert.equal(plan.hardware.hinges, 3); assert.equal(plan.hardware.shelfPins, 4);
  const v = validateFurniturePlan(plan, brief);
  assert.equal(v.ok, true, v.errors.map((e) => e.msg).join(' | '));

  // zepsuta polka (na wysokosci szuflad) -> blad shelf_over_drawer, repair przebudowuje plan
  const broken = { elements: plan.elements.map((e) => Object.assign({}, e)), hardware: plan.hardware, notes: [], params: plan.params };
  broken.elements.find((e) => e.key === 'shelf_1').y = 300;
  const vb = validateFurniturePlan(broken, brief);
  assert.equal(vb.ok, false);
  const sd = vb.errors.find((e) => e.code === 'shelf_over_drawer');
  assert.ok(sd, 'shelf_over_drawer: ' + vb.errors.map((e) => e.code).join(','));
  assert.equal(sd.fixable, true);
  const rep = repairFurniturePlan(broken, brief);
  assert.equal(rep.ok, true, rep.errors.map((e) => e.msg).join(' | '));
  assert.ok(rep.fixes.some((f) => f.code === 'rebuild'));
  assert.equal(byKey(rep.plan, 'shelf_1').y, 530);
});

test('S368: walidacja/repair — nakladanie, za malo zawiasow, zla liczba drzwi, uszkodzony plan', () => {
  const brief = normalizeFurnitureBrief(validBrief({ shelves: 1, doors: 1 })).brief;
  const plan = buildFurniturePlan(brief);
  assert.equal(validateFurniturePlan(plan, brief).ok, true);

  // nakladanie: duplikat boku w tym samym miejscu
  const dup = { elements: plan.elements.map((e) => Object.assign({}, e)), hardware: plan.hardware, notes: [], params: plan.params };
  dup.elements.push(Object.assign({}, byKey(plan, 'side_left'), { key: 'side_dup', name: 'Bok duplikat' }));
  const vd = validateFurniturePlan(dup, brief);
  assert.equal(vd.ok, false);
  assert.ok(vd.errors.some((e) => e.code === 'panel_overlap'));

  // za malo zawiasow
  const lowH = { elements: plan.elements.map((e) => Object.assign({}, e)), hardware: plan.hardware, notes: [], params: plan.params };
  lowH.elements.find((e) => e.type === 'door').hingeCount = 1;
  const vh = validateFurniturePlan(lowH, brief);
  assert.ok(vh.errors.some((e) => e.code === 'hinge_count' && e.fixable));
  const rh = repairFurniturePlan(lowH, brief);
  assert.equal(rh.ok, true);
  assert.ok(rh.fixes.some((f) => f.code === 'rebuild'));
  assert.equal(rh.plan.elements.find((e) => e.type === 'door').hingeCount, hingeCountForDoor(2196, 796));

  // zla liczba drzwi (usuniete drzwi z planu)
  const noDoor = { elements: plan.elements.filter((e) => e.type !== 'door').map((e) => Object.assign({}, e)), hardware: plan.hardware, notes: [], params: plan.params };
  const vn = validateFurniturePlan(noDoor, brief);
  assert.ok(vn.errors.some((e) => e.code === 'door_count' && e.fixable));
  const rn = repairFurniturePlan(noDoor, brief);
  assert.equal(rn.ok, true);
  assert.ok(rn.plan.elements.some((e) => e.type === 'door'));

  // uszkodzony plan (brak tablicy) / pusty brief
  assert.equal(validateFurniturePlan(null, brief).ok, false);
  assert.ok(validateFurniturePlan(null, brief).errors.some((e) => e.code === 'plan_invalid'));
  const vbad = validateFurniturePlan(plan, {});
  assert.equal(vbad.ok, false);
  assert.ok(vbad.errors.some((e) => e.code === 'missing_width'));
  const rbad = repairFurniturePlan(plan, {});
  assert.equal(rbad.ok, false);
  assert.equal(rbad.brief, null);

  // zdrowy plan -> repair nie zmienia nic
  const r0 = repairFurniturePlan(plan, brief);
  assert.equal(r0.ok, true); assert.equal(r0.fixes.length, 0); assert.equal(r0.plan, plan);

  // drzwi wchodzace w sciane wneki: wezsza wneka niz mebel + drzwi otwarte (symulacja zlej osi)
  const wn = normalizeFurnitureBrief({ width: 600, height: 720, depth: 400, shelves: 0, doors: 1, alcove: { width: 610, height: 800, depth: 440 } }).brief;
  const pw = buildFurniturePlan(wn);
  assert.equal(validateFurniturePlan(pw, wn).ok, true, 'meble 600 we wnece 610 (luz 10) OK');
  // zepsute drzwi: przesuniete w bok poza korpus -> out_of_envelope
  const shifted = { elements: pw.elements.map((e) => Object.assign({}, e)), hardware: pw.hardware, notes: [], params: pw.params };
  shifted.elements.find((e) => e.type === 'door').x = 300;
  const vs = validateFurniturePlan(shifted, wn);
  assert.equal(vs.ok, false);
  assert.ok(vs.errors.some((e) => e.code === 'out_of_envelope'));
});

test('S368: prompt — schemat JSON, zakaz wymyslania wymiarow, PL/EN + znana wneka', () => {
  const user = 'Szafka 800x2200x500 z 3 polkami i drzwiami';
  const pl = buildFurniturePrompt(user);
  assert.match(pl, /TYLKO jeden obiekt JSON/);
  assert.match(pl, /NIE WYMY[ŚS]LAJ/);
  assert.match(pl, /questions/);
  assert.ok(pl.includes(user), 'tresc uzytkownika w promptcie');
  ['"kind"', '"width"', '"height"', '"depth"', '"shelves"', '"doors"', '"doorsOpenSide"', '"drawers"', '"hasBack"', '"materialId"', '"thickness"', '"plinth"', '"alcove"', '"slopeDeg"', '"notes"', '"questions"'].forEach((k) => {
    assert.ok(pl.includes(k), 'schemat ma klucz ' + k);
  });
  const en = buildFurniturePrompt(user, { lang: 'en' });
  assert.match(en, /Return ONLY one JSON object/);
  assert.match(en, /Do NOT invent dimensions/);
  assert.match(en, /USER REQUEST:/);
  assert.ok(en.includes(user));
  const withAlcove = buildFurniturePrompt(user, { alcove: { width: 1000, height: 2400, depth: 600, slopeDeg: 30 } });
  assert.match(withAlcove, /ZNANA WNEKA/);
  assert.match(withAlcove, /width=1000 mm/);
  assert.match(withAlcove, /slopeDeg=30/);
  const enAlc = buildFurniturePrompt(user, { lang: 'en', alcove: { width: 900, height: 2500, depth: 550 } });
  assert.match(enAlc, /KNOWN ALCOVE/);
  assert.match(enAlc, /width=900 mm/);
  // prompt jest deterministyczny
  assert.equal(buildFurniturePrompt(user), pl);
  // oba jezyki maja te same klucze schematu
  ['"kind"', '"width"', '"alcove"', '"questions"'].forEach((k) => { assert.ok(en.includes(k), 'EN schemat: ' + k); });
});

test('S368: parseFurnitureResponse — JSON, markdown, braki=>pytania, smieci=>blad', () => {
  const okJson = JSON.stringify({ kind: 'cabinet', width: 800, height: 2200, depth: 500, shelves: 3, doors: 2 });
  const r = parseFurnitureResponse(okJson);
  assert.equal(r.ok, true); assert.equal(r.error, null);
  assert.equal(r.brief.width, 800); assert.equal(r.brief.height, 2200); assert.equal(r.brief.shelves, 3);
  assert.deepEqual(r.questions, []);
  assert.deepEqual(r.errors, []);

  const fenced = 'Oto brief:\n\`\`\`json\n' + okJson + '\n\`\`\`\nGotowe.';
  const rf = parseFurnitureResponse(fenced);
  assert.equal(rf.ok, true); assert.equal(rf.brief.depth, 500);

  const incomplete = JSON.stringify({ kind: 'cabinet', width: null, height: 2200, depth: 500, questions: ['Czy ma byc szafka wiszaca?'] });
  const ri = parseFurnitureResponse(incomplete);
  assert.equal(ri.ok, false); assert.equal(ri.error, null); assert.equal(ri.brief, null);
  assert.ok(ri.questions.includes('Czy ma byc szafka wiszaca?'));
  assert.ok(ri.questions.some((q) => /szeroko[śs][ćc]/i.test(q)), 'pytanie o brakujaca szerokosc');
  assert.deepEqual(ri.errors.map((e) => e.code), ['missing_width']);

  const garbage = parseFurnitureResponse('to nie jest JSON, tylko tekst');
  assert.equal(garbage.ok, false); assert.equal(garbage.error, 'parse_error');
  assert.deepEqual(garbage.questions, []);
  assert.equal(garbage.brief, null);

  const badRange = parseFurnitureResponse(JSON.stringify({ width: 99999, height: 1000, depth: 500, questions: [] }));
  assert.equal(badRange.ok, false); assert.equal(badRange.error, 'invalid_brief');
  assert.ok(badRange.errors.some((e) => e.code === 'width_range'));

  const badEnum = parseFurnitureResponse(JSON.stringify({ width: 600, height: 1000, depth: 400, doors: 5 }));
  assert.equal(badEnum.error, 'invalid_brief');
  assert.ok(badEnum.errors.some((e) => e.code === 'doors_invalid'));
});

test('S368: decideNextStep — build/ask/error jako petla decyzyjna AI', () => {
  const okJson = JSON.stringify({ width: 800, height: 2200, depth: 500, shelves: 3, doors: 2 });
  const s1 = decideNextStep(okJson);
  assert.equal(s1.action, 'build'); assert.equal(s1.brief.width, 800);

  const incomplete = JSON.stringify({ width: null, height: 2200, depth: 500 });
  const s2 = decideNextStep(incomplete);
  assert.equal(s2.action, 'ask');
  assert.ok(s2.questions.length >= 1 && s2.questions.some((q) => /szeroko[śs][ćc]/i.test(q)));

  const s3 = decideNextStep('brak jsona');
  assert.equal(s3.action, 'error'); assert.equal(s3.error, 'parse_error');

  // wejscie: wynik parseFurnitureResponse / normalizeFurnitureBrief / surowy brief
  const parsed = parseFurnitureResponse(okJson);
  assert.equal(decideNextStep(parsed).action, 'build');
  const parsedAsk = parseFurnitureResponse(incomplete);
  assert.equal(decideNextStep(parsedAsk).action, 'ask');
  const nb = normalizeFurnitureBrief({ width: 600, height: 720, depth: 400 });
  assert.equal(decideNextStep(nb).action, 'build');
  assert.equal(decideNextStep({ width: 600, height: 720, depth: 400 }).action, 'build');
  const nErr = normalizeFurnitureBrief({ width: 10, height: 720, depth: 400 });
  assert.equal(decideNextStep(nErr).action, 'error');
  // pelna petla: brief -> plan -> walidacja
  const step = decideNextStep(okJson);
  const plan = buildFurniturePlan(step.brief);
  assert.equal(validateFurniturePlan(plan, step.brief).ok, true);
});

test('S368: zrodla — czysta logika bez DOM/sieci, brak zmian UI, limity plikow, i18n PL/EN', () => {
  const exportsNeeded = [
    'export function normalizeFurnitureBrief', 'export function buildFurniturePlan',
    'export function validateFurniturePlan', 'export function repairFurniturePlan',
    'export function buildFurniturePrompt', 'export function parseFurnitureResponse', 'export function decideNextStep'
  ];
  exportsNeeded.forEach((s) => assert.ok(SRC.includes(s), 'eksport: ' + s));
  assert.match(SRC, /import \{ parseJsonLoose \} from '\.\/nlp\.js'/, 'reuse parseJsonLoose');
  // czystosc: bez DOM, bez sieci, bez three.js
  assert.doesNotMatch(SRC, /\bdocument\./, 'brak DOM');
  assert.doesNotMatch(SRC, /\blocalStorage\b/, 'brak localStorage');
  assert.doesNotMatch(SRC, /\bfetch\s*\(/, 'brak sieci');
  assert.doesNotMatch(SRC, /XMLHttpRequest/, 'brak XHR');
  assert.doesNotMatch(SRC, /from 'three'/, 'brak three.js');
  // S369: UI „AI mebel” jest podpiete przez osobny modul app-ai-furniture.js (silnik zostaje czysty)
  assert.match(APP, /from '\.\/js\/app-ai-furniture\.js'/, 'app.js importuje modul UI AI mebel');
  assert.doesNotMatch(SRC, /app-ai-furniture/, 'silnik ai-furniture.js nie zalezy od UI');
  const scene = read('public/js/scene.js');
  assert.ok(APP.split(/\r?\n/).length < 5400, 'app.js < 5400 linii');
  assert.ok(scene.split(/\r?\n/).length < 5450, 'scene.js < 5450 linii');
  // i18n PL/EN parytet bez zmian
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  for (const lang of ['pl', 'en']) {
    i18n.setLang(lang);
    assert.ok(i18n.tIn('tpl.quickCabinet', lang), 'istniejacy klucz i18n dziala w ' + lang);
  }
  i18n.setLang('pl');
  // zakresy i stale w jednym miejscu
  assert.deepEqual(FURNITURE_BRIEF_LIMITS.width, [100, 4000]);
  assert.equal(FURNITURE_BRIEF_LIMITS.height[1], 4000);
  assert.equal(SHELF_PITCH, 32);
});
