import { readAppSrc } from './app-src.mjs';
// S370: ewaluacja 20 briefow AI mebla (S368) + regresje regul naprawy.
// Sprawdza: liste briefow (20, unsupported oznaczony), petle normalize->build->validate->repair max 2,
// raport (tabela + JSON CLI), naprawy (wneka 790->780, glebokosc, skos), reguly S370
// (domyslne polki przy szufladach, minimalna wysokosc korpusu 2T+80) i limity plikow.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import {
  normalizeFurnitureBrief, buildFurniturePlan, validateFurniturePlan, repairFurniturePlan,
  FURNITURE_KINDS, FURNITURE_CLEARANCE, elementAabb
} from '../../public/js/ai-furniture.js';
import { planFromBrief } from '../../public/js/app-ai-furniture.js';
import {
  EVAL_BRIEFS, MAX_REPAIR_LOOPS, planFromBriefLoop, evalBrief, evaluateAll, runEval, formatEvalTable
} from '../ai-furniture-eval.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const EVAL_FILE = fileURLToPath(new URL('scripts/ai-furniture-eval.mjs', ROOT));
const lines = (s) => s.split(/\r?\n/).length;

test('S370/S395: lista briefow — 24 pozycje, unikalne id, unsupported oznaczony z uzasadnieniem', () => {
  assert.equal(EVAL_BRIEFS.length, 24);
  const ids = EVAL_BRIEFS.map((d) => d.id);
  assert.equal(new Set(ids).size, 24, 'id sa unikalne');
  EVAL_BRIEFS.forEach((d) => {
    assert.ok(d.id && d.name && d.brief && typeof d.brief === 'object', 'kazdy brief ma id, nazwe i obiekt');
    assert.ok(FURNITURE_KINDS.indexOf(d.brief.kind) >= 0, d.id + ': kind z FURNITURE_KINDS');
    ['width', 'height', 'depth'].forEach((k) => assert.ok(Number.isFinite(d.brief[k]) && d.brief[k] > 0, d.id + ': ' + k));
  });
  const sliding = EVAL_BRIEFS.find((d) => d.id === 'sliding-wardrobe');
  assert.ok(sliding && sliding.unsupported === true, 'szafa przesuwna = unsupported');
  assert.ok(/przesuw|tor/i.test(sliding.reason || ''), 'uzasadnienie unsupported');
  assert.equal(EVAL_BRIEFS.filter((d) => d.unsupported).length, 1);
  // pokrycie wymaganych przypadkow
  const need = ['base-600', 'wall-800', 'wardrobe-2000', 'sliding-wardrobe', 'chest-1000', 'drawers-and-doors',
    'shelf-800', 'bench-1000', 'slope-35', 'alcove-narrow-790', 'alcove-deep', 'tall-2200',
    'doors2-drawer1', 'door-1', 'no-back', 'plinth-100', 'drawers-3', 'low-350', 'wide-1800'];
  need.forEach((id) => assert.ok(ids.indexOf(id) >= 0, 'brak briefu ' + id));
  assert.equal(MAX_REPAIR_LOOPS, 2);
});

test('S370: ewaluacja — >=18/20 zdatnych, wszystkie wspierane przechodza, unsupported nie jest bledem', () => {
  const s = runEval();
  assert.equal(s.total, 24);
  assert.equal(s.supported, 23);
  assert.equal(s.unsupported, 1);
  assert.equal(s.failed, 0, 'brak niepowodzen: ' + JSON.stringify(s.failures));
  assert.equal(s.ok, 23);
  assert.ok(s.ok >= 18, 'min. 18/24 (wymagane minimum testu: 6)');
  assert.ok(s.ok >= 6);
  assert.equal(s.pct, 100);
  assert.deepEqual(s.failures, []);
  assert.equal(s.unsupportedList.length, 1);
  assert.equal(s.unsupportedList[0].id, 'sliding-wardrobe');
  const un = s.results.find((r) => r.id === 'sliding-wardrobe');
  assert.equal(un.status, 'unsupported');
  assert.equal(un.ok, false, 'unsupported nie jest liczony jako zdatny');
  assert.deepEqual(un.errorCodes, [], 'unsupported nie ma kodow bledow');
  s.results.forEach((r) => {
    assert.ok(typeof r.ms === 'number' && r.ms >= 0, r.id + ': czas ms');
    assert.ok(Array.isArray(r.fixes) && Array.isArray(r.errorCodes) && Array.isArray(r.warnings));
    if (!r.unsupported) {
      assert.equal(r.status, 'ok', r.id + ' status');
      assert.deepEqual(r.errorCodes, [], r.id + ': bledy po walidacji');
      assert.ok(r.elements >= 4, r.id + ': plan ma elementy');
      assert.ok(r.params && r.params.width > 0, r.id + ': parametry planu');
    }
  });
  assert.equal(evaluateAll().length, 24);
});

test('S370: naprawy — waska wneka 790 -> 780, glebokosc do wneki, skos obniza wysokosc', () => {
  const narrow = evalBrief(EVAL_BRIEFS.find((d) => d.id === 'alcove-narrow-790'));
  assert.equal(narrow.ok, true);
  assert.equal(narrow.loops, 1);
  assert.equal(narrow.brief.width, 780);
  assert.equal(narrow.params.width, 780);
  assert.ok(narrow.initialErrorCodes.indexOf('alcove_width') >= 0);
  assert.ok(narrow.fixes.some((f) => f.code === 'alcove_width' && f.from === 800 && f.to === 780));

  const deep = evalBrief(EVAL_BRIEFS.find((d) => d.id === 'alcove-deep'));
  assert.equal(deep.ok, true);
  assert.equal(deep.brief.depth, 452, '480 - luz 10 - front 18');
  assert.ok(deep.fixes.some((f) => f.code === 'alcove_depth'));

  const slope = evalBrief(EVAL_BRIEFS.find((d) => d.id === 'slope-35'));
  assert.equal(slope.ok, true);
  assert.ok(slope.brief.height < 1800, 'wysokosc obnizona pod skos');
  assert.ok(slope.brief.height >= 1500 && slope.brief.height <= 1560, 'wysokosc wg skosu 35 st.: ' + slope.brief.height);
  assert.ok(slope.fixes.some((f) => f.code === 'alcove_slope'));
  assert.ok(slope.warnings.length >= 1, 'ostrzezenie o skosie dozwolone');

  const base = evalBrief(EVAL_BRIEFS[0]);
  assert.equal(base.ok, true);
  assert.equal(base.loops, 0);
  assert.deepEqual(base.fixes, []);
});

test('S370: petla repair — max 2 przebiegi, zgodnosc z planFromBrief, kontrolowany blad dla niemozliwego skosu', () => {
  const narrowBrief = EVAL_BRIEFS.find((d) => d.id === 'alcove-narrow-790').brief;
  const a = planFromBriefLoop(narrowBrief);
  const b = planFromBrief(narrowBrief);
  assert.equal(a.ok, b.ok);
  assert.equal(a.loops, b.loops);
  assert.equal(a.brief.width, b.brief.width);
  assert.equal(a.plan.params.width, b.plan.params.width);

  // Skos niemozliwy (sufit ponizej minimum korpusu): petla konczy sie bledem, ale bez plinth_too_high.
  const bad = { kind: 'cabinet', width: 800, height: 1800, depth: 500, shelves: 3, doors: 2, alcove: { width: 1000, height: 600, depth: 560, slopeDeg: 35 } };
  const r1 = planFromBriefLoop(bad, { maxRepair: 1 });
  const r2 = planFromBriefLoop(bad);
  assert.equal(r1.ok, false);
  assert.equal(r1.loops, 1, 'respektuje limit maxRepair=1');
  assert.equal(r2.loops, MAX_REPAIR_LOOPS, 'petla konczy sie po 2 przebiegach');
  const codes = r2.errors.map((e) => e.code);
  assert.ok(codes.indexOf('alcove_slope') >= 0, 'blad skosu zostaje zgloszony');
  assert.ok(codes.indexOf('plinth_too_high') < 0, 'brak plinth_too_high po skroceniu wysokosci');
  assert.ok(r2.fixes.some((f) => f.code === 'alcove_too_low'));
  // naprawa nie zapetla sie w nieskonczonosc
  assert.ok(r2.loops <= MAX_REPAIR_LOOPS);
});

test('S370: reguly — domyslne polki nie blokuja szuflad bez drzwi, jawna polka nadal bledem', () => {
  const def = normalizeFurnitureBrief({ kind: 'cabinet', width: 600, height: 800, depth: 450, doors: 0, drawers: 3 });
  assert.equal(def.ok, true, 'domyslne shelves z kind pomijane przy szufladach na calym froncie');
  assert.equal(def.brief.shelves, 0);
  assert.ok(def.warnings.some((w) => /Pominięto domyślne półki/.test(w)));
  const plan = buildFurniturePlan(def.brief);
  assert.equal(validateFurniturePlan(plan, def.brief).ok, true);
  const ev = evalBrief(EVAL_BRIEFS.find((d) => d.id === 'drawers-3'));
  assert.equal(ev.ok, true);
  assert.equal(ev.brief.shelves, 0);

  const explicit = normalizeFurnitureBrief({ width: 500, height: 1000, depth: 300, shelves: 1, doors: 0, drawers: 2 });
  assert.equal(explicit.ok, false, 'jawnie podane shelves>0 przy szufladach bez drzwi to blad');
  assert.ok(explicit.errors.some((e) => e.code === 'shelves_with_drawers'));

  // repair nie skraca wysokosci ponizej 2T+80 (inaczej normalize odrzuca plinth=0).
  const bad = { kind: 'cabinet', width: 800, height: 1800, depth: 500, shelves: 3, doors: 2, alcove: { width: 1000, height: 600, depth: 560, slopeDeg: 35 } };
  const rep = repairFurniturePlan(buildFurniturePlan(bad), bad);
  assert.equal(rep.ok, false);
  assert.ok(rep.fixes.some((f) => /min\. 116 mm/.test(f.msg || '')), 'komunikat minimum 2T+80=116 mm');
  assert.ok(rep.errors.every((e) => e.code !== 'plinth_too_high'));
});

test('S370: raport — tabela tekstowa i CLI --json', () => {
  const s = runEval();
  const table = formatEvalTable(s);
  assert.ok(/23\/23/.test(table), 'naglowek z liczba zdatnych');
  assert.ok(/100%/.test(table));
  EVAL_BRIEFS.forEach((d) => assert.ok(table.indexOf(d.id) >= 0, 'wiersz ' + d.id));
  assert.ok(/UNSUPPORTED/.test(table));
  assert.ok(table.indexOf('sliding-wardrobe') < table.indexOf('UNSUPPORTED'), 'unsupported wymieniony w tabeli');

  const cli = spawnSync(process.execPath, [EVAL_FILE, '--json'], { encoding: 'utf8', timeout: 30000 });
  assert.equal(cli.status, 0, 'CLI konczy sie kodem 0 gdy brak bledow: ' + (cli.stderr || ''));
  const out = JSON.parse(cli.stdout);
  assert.equal(out.total, 24);
  assert.equal(out.ok, 23);
  assert.equal(out.unsupported, 1);
  assert.equal(out.failed, 0);
  assert.equal(out.results.length, 24);
  assert.ok(out.results.every((r) => typeof r.ms === 'number'));
});

test('S370: zrodla — ewaluacja bez DOM/sieci, pliki w limitach', () => {
  const src = read('scripts/ai-furniture-eval.mjs');
  const codeOnly = src.split(/\r?\n/).filter((l) => !/^\s*\/\//.test(l)).join('\n');
  assert.ok(!/\bdocument\b/.test(codeOnly), 'brak document');
  assert.ok(!/\bwindow\b/.test(codeOnly), 'brak window');
  assert.ok(!/localStorage/.test(codeOnly), 'brak localStorage');
  assert.ok(!/\bfetch\s*\(/.test(codeOnly), 'brak sieci');
  assert.ok(!/three\.js|WebGL/.test(codeOnly), 'brak three.js');
  assert.ok(/from '\.\.\/public\/js\/ai-furniture\.js'/.test(src), 'uzywa silnika S368');
  assert.ok(/normalizeFurnitureBrief/.test(src) && /repairFurniturePlan/.test(src) && /validateFurniturePlan/.test(src));
  assert.ok(lines(read('public/js/ai-furniture.js')) < 1100, 'silnik bez rozrostu');
  const appJs = lines(readAppSrc());
  const sceneJs = lines(read('public/js/scene.js'));
  assert.ok(appJs < 5400, 'app.js < 5400 (jest ' + appJs + ')');
  assert.ok(sceneJs < 5450, 'scene.js < 5450 (jest ' + sceneJs + ')');
  // test jest w --fast (nie na liscie SKIP_FAST)
  assert.ok(read('scripts/run-tests.mjs').indexOf('s370-ai-eval.test.mjs') < 0);
  // sw nie wymaga zmian (brak nowych plikow frontendu)
  assert.ok(fs.existsSync(new URL('public/sw.js', ROOT)));
});
