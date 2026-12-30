// S395: AI mebel krok 4 — drążek + wieszaki (wardrobe), nóżki (bench), półki na zadanych wysokościach, uchwyty z briefu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import {
  normalizeFurnitureBrief, buildFurniturePlan, validateFurniturePlan, repairFurniturePlan,
  buildFurniturePrompt, FURNITURE_BRIEF_LIMITS, ROD_HEIGHT_DEFAULT, ROD_DIAMETER, ROD_SHELF_GAP,
  LEG_HEIGHT_DEFAULT, SHELF_PITCH, carcassBase, rodCenterY, rodZFor, legPositions
} from '../../public/js/ai-furniture.js';
import { planFromBrief, mapPlanToElements, summarizePlan, composeUserText } from '../../public/js/app-ai-furniture.js';
import { EVAL_BRIEFS, runEval, evalBrief } from '../ai-furniture-eval.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const byKey = (plan, k) => plan.elements.find((e) => e.key === k);
const elsOf = (plan, t) => plan.elements.filter((e) => e.type === t);

test('S395: brief — rod (auto w szafie), hangers, legs (bench 4), shelfPositions, handle', () => {
  assert.equal(FURNITURE_BRIEF_LIMITS.hangers[1], 12);
  assert.equal(FURNITURE_BRIEF_LIMITS.legs[1], 8);
  const w = normalizeFurnitureBrief({ kind: 'wardrobe', width: 1000, height: 2200, depth: 600, shelves: 2, doors: 2 });
  assert.equal(w.ok, true);
  assert.equal(w.brief.rod, true, 'szafa domyślnie z drążkiem');
  assert.equal(w.brief.hangers, 6, 'auto wieszaki wg szerokości drążka (904/150)');
  const c = normalizeFurnitureBrief({ kind: 'cabinet', width: 800, height: 720, depth: 500, shelves: 1, doors: 2 });
  assert.equal(c.brief.rod, false, 'szafka bez drążka');
  assert.equal(c.brief.hangers, 0);
  assert.equal(c.brief.legs, 0);
  const nc = normalizeFurnitureBrief({ kind: 'cabinet', width: 800, height: 720, depth: 500, shelves: 1, doors: 2, rod: 'auto' });
  assert.equal(nc.brief.rod, false, 'rod auto = tylko wardrobe');
  const wNo = normalizeFurnitureBrief({ kind: 'wardrobe', width: 1000, height: 2200, depth: 600, shelves: 2, doors: 2, rod: false, hangers: 3 });
  assert.equal(wNo.ok, true);
  assert.equal(wNo.brief.rod, false);
  assert.equal(wNo.brief.hangers, 0, 'bez drążka brak wieszaków');
  assert.ok(wNo.warnings.some((x) => /Wieszaki wymagają drążka/.test(x)));
  const wH = normalizeFurnitureBrief({ kind: 'wardrobe', width: 1000, height: 2200, depth: 600, doors: 2, rod: true, hangers: 4 });
  assert.equal(wH.brief.hangers, 4);
  assert.ok(normalizeFurnitureBrief({ width: 600, height: 720, depth: 500, rod: 'może' }).errors.some((e) => e.code === 'rod_invalid'));
  assert.ok(normalizeFurnitureBrief({ width: 600, height: 720, depth: 500, hangers: 20 }).errors.some((e) => e.code === 'hangers_range'));

  const b0 = normalizeFurnitureBrief({ kind: 'bench', width: 1000, height: 450, depth: 350 });
  assert.equal(b0.ok, true);
  assert.equal(b0.brief.legs, 4, 'ławka domyślnie 4 nóżki');
  assert.equal(b0.brief.legsHeight, LEG_HEIGHT_DEFAULT);
  const b2 = normalizeFurnitureBrief({ kind: 'bench', width: 1000, height: 450, depth: 350, legs: 6, legsHeight: 120 });
  assert.equal(b2.brief.legs, 6);
  assert.equal(b2.brief.legsHeight, 120);
  assert.equal(normalizeFurnitureBrief({ kind: 'bench', width: 1000, height: 450, depth: 350, legs: 0 }).brief.legs, 0);
  assert.ok(normalizeFurnitureBrief({ width: 600, height: 720, depth: 500, legs: 9 }).errors.some((e) => e.code === 'legs_range'));
  assert.ok(normalizeFurnitureBrief({ width: 600, height: 720, depth: 500, legsHeight: 10 }).errors.some((e) => e.code === 'legsHeight_range'));
  const bp = normalizeFurnitureBrief({ kind: 'bench', width: 1000, height: 450, depth: 350, legs: 4, plinth: 80 });
  assert.equal(bp.brief.plinth, 0, 'nóżki wykluczają cokół');
  assert.ok(bp.warnings.some((x) => /Nóżki wykluczają cokół/.test(x)));

  const sp = normalizeFurnitureBrief({ kind: 'cabinet', width: 800, height: 2000, depth: 500, doors: 2, shelfPositions: [1400, 400, 900] });
  assert.equal(sp.ok, true);
  assert.deepEqual(sp.brief.shelfPositions, [400, 900, 1400], 'posortowane');
  assert.equal(sp.brief.shelves, 3, 'liczba półek = długość listy');
  assert.ok(normalizeFurnitureBrief({ width: 800, height: 2000, depth: 500, shelfPositions: 'x' }).errors.some((e) => e.code === 'shelfPositions_invalid'));
  assert.ok(normalizeFurnitureBrief({ width: 800, height: 2000, depth: 500, shelfPositions: [5000] }).errors.some((e) => e.code === 'shelfPositions_range'));
  assert.ok(normalizeFurnitureBrief({ width: 800, height: 2000, depth: 500, shelfPositions: [400, 401] }).errors.some((e) => e.code === 'shelfPositions_duplicate'));
  assert.ok(normalizeFurnitureBrief({ kind: 'wardrobe', width: 1000, height: 2200, depth: 600, doors: 2, shelfPositions: [1900] }).errors.some((e) => e.code === 'shelfPositions_range'), 'nad drążkiem poza zakresem');

  for (const h of ['auto', 'none', 'push', 'gola-brass']) {
    assert.equal(normalizeFurnitureBrief({ width: 600, height: 720, depth: 500, handle: h }).brief.handle, h);
  }
  assert.ok(normalizeFurnitureBrief({ width: 600, height: 720, depth: 500, handle: 'złote' }).errors.some((e) => e.code === 'handle_invalid'));
});

test('S395: plan — drążek w górnej strefie + wieszaki, półki niżej na siatce 32 mm', () => {
  const w = normalizeFurnitureBrief({ kind: 'wardrobe', width: 1000, height: 2200, depth: 600, shelves: 2, doors: 2 }).brief;
  const plan = buildFurniturePlan(w);
  const rod = byKey(plan, 'rod');
  assert.ok(rod && rod.type === 'panel' && rod.isRod === true, 'drążek w planie');
  assert.equal(rod.y, ROD_HEIGHT_DEFAULT, 'drążek ~1800 mm od dołu korpusu');
  assert.equal(rod.width, 904, 'szerokość drążka = światło - 60');
  assert.equal(rod.height, ROD_DIAMETER); assert.equal(rod.thickness, ROD_DIAMETER);
  assert.equal(rod.z, rodZFor(600, 18), 'z w środku głębokości');
  assert.ok(Math.abs(rod.z) < 100, 'drążek blisko środka głębokości: ' + rod.z);
  const hangers = elsOf(plan, 'appliance').filter((e) => e.appliance === 'hanger');
  assert.equal(hangers.length, w.hangers, 'wieszaki wg briefu');
  assert.equal(hangers.length, 6);
  hangers.forEach((h) => { assert.equal(h.y, rod.y - 12); assert.equal(h.z, rod.z); assert.equal(h.width, 420); assert.ok(Math.abs(h.ry - Math.PI / 2) < 0.2); });
  const shelves = plan.elements.filter((e) => e.key && e.key.startsWith('shelf_'));
  assert.equal(shelves.length, 2);
  shelves.forEach((s) => {
    assert.ok(s.y < rod.y - ROD_DIAMETER / 2 - ROD_SHELF_GAP, 'półka pod drążkiem: ' + s.y);
    assert.ok(s.y + s.thickness / 2 <= rod.y - ROD_DIAMETER / 2 - ROD_SHELF_GAP + 0.01);
    assert.ok(Math.abs(((s.y - 18) / SHELF_PITCH) - Math.round((s.y - 18) / SHELF_PITCH)) < 1e-9, 'siatka 32 mm');
  });
  const v = validateFurniturePlan(plan, w);
  assert.equal(v.ok, true, v.errors.map((e) => e.code + ': ' + e.msg).join(' | '));
  assert.equal(plan.params.rod, true); assert.equal(plan.params.rodY, 1800); assert.equal(plan.params.hangers, 6);
  assert.equal(plan.hardware.rod, 1); assert.equal(plan.hardware.hangers, 6);

  // rod:false → bez drążka i wieszaków
  const wNo = normalizeFurnitureBrief({ kind: 'wardrobe', width: 1000, height: 2200, depth: 600, shelves: 2, doors: 2, rod: false }).brief;
  const pNo = buildFurniturePlan(wNo);
  assert.equal(byKey(pNo, 'rod'), undefined);
  assert.equal(elsOf(pNo, 'appliance').length, 0);
  assert.equal(validateFurniturePlan(pNo, wNo).ok, true);

  // ręcznie zepsuty plan: drążek koliduje z półką → walidacja zgłasza
  const bad = JSON.parse(JSON.stringify(plan));
  const s1 = bad.elements.find((e) => e.key === 'shelf_1');
  const rEl = bad.elements.find((e) => e.key === 'rod');
  assert.ok(validateFurniturePlan(plan, w).ok);
  s1.y = rEl.y; // ta sama wysokość co drążek
  const vb = validateFurniturePlan(bad, w);
  assert.equal(vb.ok, false);
  assert.ok(vb.errors.some((e) => e.code === 'rod_hits_shelf'), 'kolizja drążek-półka: ' + vb.errors.map((e) => e.code).join(','));
  s1.y = rEl.y + 110; // nad drążkiem, bez nakładania
  const vb2 = validateFurniturePlan(bad, w);
  assert.ok(vb2.errors.some((e) => e.code === 'shelf_above_rod'), 'półka nad drążkiem: ' + vb2.errors.map((e) => e.code).join(','));
});

test('S395: nóżki — bench domyślnie 4 x 100 mm, korpus na nóżkach, walidacja', () => {
  const b = normalizeFurnitureBrief({ kind: 'bench', width: 1000, height: 450, depth: 350 }).brief;
  assert.equal(carcassBase(b), 100);
  const plan = buildFurniturePlan(b);
  const legs = elsOf(plan, 'leg');
  assert.equal(legs.length, 4);
  legs.forEach((lg, i) => {
    assert.equal(lg.key, 'leg_' + (i + 1));
    assert.equal(lg.height, 100); assert.equal(lg.y, 50); assert.equal(lg.diameter, 50);
    assert.ok(Math.abs(lg.x) <= 500 && Math.abs(lg.z) <= 175);
  });
  const bottom = byKey(plan, 'bottom');
  assert.equal(bottom.y, 109, 'dno korpusu nad nóżkami (100 + 9)');
  assert.equal(byKey(plan, 'side_left').height, 350, 'boki 450 - 100');
  const v = validateFurniturePlan(plan, b);
  assert.equal(v.ok, true, v.errors.map((e) => e.code).join(','));
  assert.equal(plan.params.legs, 4); assert.equal(plan.params.legsHeight, 100);
  assert.ok(elsOf(plan, 'leg').length === 4 && plan.elements.length >= 9);

  const b0 = normalizeFurnitureBrief({ kind: 'bench', width: 1000, height: 450, depth: 350, legs: 0 }).brief;
  const p0 = buildFurniturePlan(b0);
  assert.equal(elsOf(p0, 'leg').length, 0);
  assert.equal(byKey(p0, 'bottom').y, 9);
  assert.equal(validateFurniturePlan(p0, b0).ok, true);

  const b6 = normalizeFurnitureBrief({ kind: 'bench', width: 1200, height: 480, depth: 380, legs: 6, legsHeight: 120 }).brief;
  const p6 = buildFurniturePlan(b6);
  assert.equal(elsOf(p6, 'leg').length, 6);
  assert.equal(elsOf(p6, 'leg')[0].height, 120);
  assert.equal(validateFurniturePlan(p6, b6).ok, true);
  // nóżki: reprezentatywne pozycje w obrysie (kolumny x przód/tył)
  const pos = legPositions(1000, 350, 4, 60, 56);
  assert.equal(pos.length, 4);
  assert.equal(new Set(pos.map((p) => p.x + '|' + p.z)).size, 4);
});

test('S395: shelfPositions — plan na siatce 32 mm, naprawa po skróceniu wysokości (wnęka)', () => {
  const brief = normalizeFurnitureBrief({ kind: 'cabinet', width: 800, height: 2000, depth: 500, doors: 2, shelfPositions: [1400, 400, 900] }).brief;
  const plan = buildFurniturePlan(brief);
  const ys = plan.elements.filter((e) => e.key && e.key.startsWith('shelf_')).map((e) => e.y);
  assert.deepEqual(ys, [402, 914, 1394], 'przycięte do siatki 32 mm od yBot=18');
  ys.forEach((y) => assert.equal((y - 18) % SHELF_PITCH, 0));
  assert.equal(validateFurniturePlan(plan, brief).ok, true);
  assert.deepEqual(plan.params.shelfPositions, [402, 914, 1394]);

  // Wnęka obniża wysokość 2200 -> 1790; najwyższa półka (1700) musi zostać przycięta pod drążek (repair).
  const raw = { kind: 'wardrobe', width: 1000, height: 2200, depth: 600, doors: 2, shelfPositions: [400, 1000, 1700], rod: true, alcove: { width: 1100, height: 1800, depth: 650 } };
  const rep = planFromBrief(raw);
  assert.equal(rep.ok, true, (rep.errors || []).map((e) => e.code + ': ' + e.msg).join(' | '));
  assert.ok(rep.fixes.some((f) => f.code === 'alcove_height'));
  assert.ok(rep.fixes.some((f) => f.code === 'shelf_positions'), 'fix shelf_positions: ' + rep.fixes.map((f) => f.code).join(','));
  assert.equal(rep.brief.height, 1790);
  assert.equal(rep.plan.params.shelfPositions.length, 3);
  const rodY = rep.plan.params.rodY;
  rep.plan.params.shelfPositions.forEach((y) => assert.ok(y < rodY, 'półka pod drążkiem po naprawie'));
  assert.equal(validateFurniturePlan(rep.plan, rep.brief).ok, true);

  // ręczna naprawa: repairFurniturePlan przycina pozycje do siatki
  const b2 = normalizeFurnitureBrief({ kind: 'cabinet', width: 800, height: 2000, depth: 500, doors: 2, shelfPositions: [403, 905] }).brief;
  const p2 = buildFurniturePlan(b2);
  const r2 = repairFurniturePlan(p2, b2);
  assert.equal(r2.ok, true);
});

test('S395: uchwyty z briefu — handle: auto/none/push/gola-brass w planie i mapowaniu (S387)', () => {
  resetStore(store); i18n.setLang('pl');
  const mat = store.state.materials[0].id;
  const mk = (h) => planFromBrief({ kind: 'cabinet', width: 800, height: 720, depth: 500, shelves: 1, doors: 2, drawers: 1, handle: h });
  const pNone = mk('none');
  assert.equal(pNone.ok, true, pNone.errors.map((e) => e.msg).join('|'));
  const doorsN = elsOf(pNone.plan, 'door'), drN = elsOf(pNone.plan, 'drawer');
  doorsN.concat(drN).forEach((e) => { assert.equal(e.handle, false); assert.equal(e.handleModel, 'none'); assert.equal(e.handleOverride, true); });
  const mappedN = mapPlanToElements(pNone.plan, { lang: 'pl', materialId: mat });
  mappedN.filter((e) => e.type === 'door' || e.type === 'drawer').forEach((e) => { assert.equal(e.handle, false); assert.equal(e.handleOverride, true); });
  assert.equal(pNone.plan.params.handle, 'none');

  const pPush = mk('push');
  elsOf(pPush.plan, 'door').concat(elsOf(pPush.plan, 'drawer')).forEach((e) => { assert.equal(e.handle, true); assert.equal(e.handleModel, 'push'); assert.equal(e.handleOverride, true); });
  const mappedP = mapPlanToElements(pPush.plan, { lang: 'pl', materialId: mat });
  const mpDoor = mappedP.find((e) => e.type === 'door');
  assert.equal(mpDoor.handleModel, 'push'); assert.equal(mpDoor.handleOverride, true); assert.equal(mpDoor.handle, true);

  const pGola = mk('gola-brass');
  elsOf(pGola.plan, 'door').forEach((e) => { assert.equal(e.handleModel, 'gola-brass'); assert.equal(e.handleOverride, true); });
  const pAuto = mk('auto');
  elsOf(pAuto.plan, 'door').forEach((e) => { assert.equal(e.handle, true); assert.equal(e.handleOverride, undefined); });
  const mappedA = mapPlanToElements(pAuto.plan, { lang: 'pl', materialId: mat });
  const maDoor = mappedA.find((e) => e.type === 'door');
  assert.equal(maDoor.handleModel, 'bar-128-black'); assert.ok(!maDoor.handleOverride);
});

test('S395: mapowanie planu — drążek, wieszaki, nóżki + summarize/compose/prompt', () => {
  resetStore(store); i18n.setLang('pl');
  const mat = store.state.materials[0].id;
  const w = planFromBrief({ kind: 'wardrobe', width: 1000, height: 2200, depth: 600, shelves: 2, doors: 2, rod: true });
  assert.equal(w.ok, true);
  const mapped = mapPlanToElements(w.plan, { lang: 'pl', materialId: mat, groupId: 'g1' });
  assert.equal(mapped.length, w.plan.elements.length, 'kazdy element planu (drążek, wieszaki) ma odpowiednik w store');
  const rod = mapped.find((e) => e.isRod === true);
  assert.ok(rod && rod.type === 'panel' && rod.name === 'Drążek' && rod.groupId === 'g1');
  const hangers = mapped.filter((e) => e.type === 'appliance' && e.appliance === 'hanger');
  assert.equal(hangers.length, w.plan.params.hangers);
  assert.ok(hangers.every((h) => h.groupId === 'g1' && h.transform.y === w.plan.params.rodY - 12));
  const rodM = mapped.find((e) => e.isRod);
  assert.equal(rodM.transform.y, 1800);
  assert.equal(store.state.elements.length, 0, 'mapa nie dodaje elementow do store');

  const bench = planFromBrief({ kind: 'bench', width: 1000, height: 450, depth: 350 });
  const bm = mapPlanToElements(bench.plan, { lang: 'pl', materialId: mat, groupId: 'g2' });
  assert.equal(bm.length, bench.plan.elements.length);
  const legs = bm.filter((e) => e.type === 'leg');
  assert.equal(legs.length, 4);
  legs.forEach((lg) => { assert.equal(lg.height, 100); assert.equal(lg.transform.y, 50); assert.equal(lg.groupId, 'g2'); });

  const sum = summarizePlan(w.plan, w.brief, 'pl');
  assert.equal(sum.rod, true); assert.equal(sum.rodY, 1800); assert.equal(sum.hangers, 6); assert.equal(sum.handle, 'auto');
  const sumB = summarizePlan(bench.plan, bench.brief, 'pl');
  assert.equal(sumB.legs, 4); assert.equal(sumB.legsHeight, 100);

  const txt = composeUserText({ text: 'szafa z drążkiem', brief: w.brief });
  assert.ok(txt.includes('"rod":true') || txt.includes('"rod": true'), 'brief w kontekście ma rod: ' + txt);
  assert.ok(/"hangers":6/.test(txt) && /"legs":0/.test(txt) && /"handle":"auto"/.test(txt));

  const pl = buildFurniturePrompt('szafa z drążkiem i nóżkami', { lang: 'pl' });
  ['"shelfPositions"', '"rod"', '"hangers"', '"legs"', '"legsHeight"', '"handle"', 'gola-brass', 'tip-on'].forEach((k) => assert.ok(pl.includes(k), 'prompt PL ma ' + k));
  assert.ok(/GÓRNEJ strefie/.test(pl) && /NIŻEJ/.test(pl));
  const en = buildFurniturePrompt('wardrobe with rail and legs', { lang: 'en' });
  ['"shelfPositions"', '"rod"', '"hangers"', '"legs"', '"legsHeight"', '"handle"'].forEach((k) => assert.ok(en.includes(k), 'prompt EN ma ' + k));
  assert.ok(/TOP zone/.test(en) && /BELOW the rail/.test(en));
});

test('S395: eval — 4 nowe briefy (drążek, nóżki, shelfPositions, bez uchwytów) i dalej 100%', () => {
  const ids = EVAL_BRIEFS.map((d) => d.id);
  ['wardrobe-rod', 'bench-legs', 'shelf-positions', 'cabinet-no-handles'].forEach((id) => assert.ok(ids.indexOf(id) >= 0, 'brak briefu ' + id));
  assert.equal(EVAL_BRIEFS.length, 24);
  const s = runEval();
  assert.equal(s.failed, 0, JSON.stringify(s.failures));
  assert.equal(s.total, 24); assert.equal(s.supported, 23); assert.equal(s.unsupported, 1);
  assert.equal(s.pct, 100);
  const wr = evalBrief(EVAL_BRIEFS.find((d) => d.id === 'wardrobe-rod'));
  assert.equal(wr.ok, true); assert.equal(wr.params.rod, true); assert.ok(wr.params.hangers >= 1);
  const bl = evalBrief(EVAL_BRIEFS.find((d) => d.id === 'bench-legs'));
  assert.equal(bl.ok, true); assert.equal(bl.params.legs, 4); assert.equal(bl.params.legsHeight, 120);
  const sp = evalBrief(EVAL_BRIEFS.find((d) => d.id === 'shelf-positions'));
  assert.equal(sp.ok, true); assert.deepEqual(sp.params.shelfPositions, [402, 914, 1394]);
  const nh = evalBrief(EVAL_BRIEFS.find((d) => d.id === 'cabinet-no-handles'));
  assert.equal(nh.ok, true); assert.equal(nh.params.handle, 'none');
});

test('S395: zrodla i limity — silnik < 1100 linii, czysta logika, brak zmian UI', () => {
  const src = read('public/js/ai-furniture.js');
  const codeOnly = src.split(/\r?\n/).filter((l) => !/^\s*\/\//.test(l)).join('\n');
  assert.ok(!/\bdocument\b/.test(codeOnly) && !/\bwindow\b/.test(codeOnly) && !/three\.js/.test(codeOnly));
  assert.ok(src.split(/\r?\n/).length < 1100, 'silnik bez rozrostu: ' + src.split(/\r?\n/).length);
  const app = read('public/js/app-ai-furniture.js');
  assert.ok(/el\.type === 'leg'/.test(app) && /el\.type === 'appliance'/.test(app) && /el\.isRod/.test(app));
  assert.ok(read('scripts/ai-furniture-eval.mjs').includes('wardrobe-rod'));
});
