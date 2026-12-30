#!/usr/bin/env node
// S370: ewaluacja silnika AI mebla (S368) na 20 briefach (bez DOM, bez sieci).
// Dla kazdego briefu: normalize -> build -> validate -> repair (max 2, jak planFromBrief) -> final validate.
// Uruchomienie: node scripts/ai-furniture-eval.mjs [--json]
// Eksport: EVAL_BRIEFS, planFromBriefLoop, evalBrief, runEval, formatEvalTable.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import {
  normalizeFurnitureBrief, buildFurniturePlan, validateFurniturePlan,
  repairFurniturePlan, decideNextStep
} from '../public/js/ai-furniture.js';

export const MAX_REPAIR_LOOPS = 2;

// 20 briefow pokrywajacych typowe meble + przypadki graniczne/naprawialne.
// unsupported: true = funkcja nieobslugiwana przez silnik (nie liczy sie jako blad).
export const EVAL_BRIEFS = Object.freeze([
  {
    id: 'base-600', name: 'Szafka dolna 600x720x500, 2 drzwi, 1 polka',
    brief: { kind: 'cabinet', width: 600, height: 720, depth: 500, shelves: 1, doors: 2 }
  },
  {
    id: 'wall-800', name: 'Szafka wiszaca 800x720x350, 2 drzwi, 1 polka',
    brief: { kind: 'cabinet', width: 800, height: 720, depth: 350, shelves: 1, doors: 2, notes: 'szafka wiszaca' }
  },
  {
    id: 'wardrobe-2000', name: 'Szafa 2000x2200x600, 2 drzwi, 5 polek',
    brief: { kind: 'wardrobe', width: 2000, height: 2200, depth: 600, shelves: 5, doors: 2 }
  },
  {
    id: 'sliding-wardrobe', name: 'Szafa przesuwna 2000x2200x600, 2 drzwi, 5 polek',
    unsupported: true,
    reason: 'Drzwi przesuwne nie sa obslugiwane przez silnik S368 (brak torow i skrzydel przesuwnych w buildFurniturePlan).',
    brief: { kind: 'wardrobe', width: 2000, height: 2200, depth: 600, shelves: 5, doors: 2, notes: 'szafa przesuwna' }
  },
  {
    id: 'chest-1000', name: 'Komoda 1000x800x450, 4 szuflady',
    brief: { kind: 'drawer-unit', width: 1000, height: 800, depth: 450, drawers: 4, shelves: 0, doors: 0 }
  },
  {
    id: 'drawers-and-doors', name: 'Szafka z 2 szufladami i 2 drzwiami 800x900x450, 1 polka',
    brief: { kind: 'cabinet', width: 800, height: 900, depth: 450, doors: 2, drawers: 2, shelves: 1 }
  },
  {
    id: 'shelf-800', name: 'Regal 800x1800x300, 5 polek',
    brief: { kind: 'shelf', width: 800, height: 1800, depth: 300, shelves: 5, doors: 0, drawers: 0 }
  },
  {
    id: 'bench-1000', name: 'Lawka 1000x450x350',
    brief: { kind: 'bench', width: 1000, height: 450, depth: 350 }
  },
  {
    id: 'wardrobe-rod', name: 'Szafa z drazkiem 1000x2200x600, 2 drzwi, 2 polki (drazek w gornej strefie)',
    brief: { kind: 'wardrobe', width: 1000, height: 2200, depth: 600, shelves: 2, doors: 2, rod: true }
  },
  {
    id: 'bench-legs', name: 'Lawka z nozkami 1200x480x380, 4 nozki 120 mm',
    brief: { kind: 'bench', width: 1200, height: 480, depth: 380, legs: 4, legsHeight: 120 }
  },
  {
    id: 'shelf-positions', name: 'Szafka 800x2000x500 z polkami na 400/900/1400 mm',
    brief: { kind: 'cabinet', width: 800, height: 2000, depth: 500, doors: 2, shelfPositions: [400, 900, 1400] }
  },
  {
    id: 'cabinet-no-handles', name: 'Szafka 800x720x500 bez uchwytow (handle: none)',
    brief: { kind: 'cabinet', width: 800, height: 720, depth: 500, shelves: 1, doors: 2, handle: 'none' }
  },
  {
    id: 'slope-35', name: 'Szafka pod skos 800x1800x500, wneka 1000x2200x560, skos 35 st.',
    brief: { kind: 'cabinet', width: 800, height: 1800, depth: 500, shelves: 3, doors: 2, alcove: { width: 1000, height: 2200, depth: 560, slopeDeg: 35 } }
  },
  {
    id: 'alcove-narrow-790', name: 'Waska wneka 790 mm (brief 800) -> naprawa do 780',
    brief: { kind: 'cabinet', width: 800, height: 720, depth: 500, shelves: 1, doors: 2, alcove: { width: 790, height: 800, depth: 600 } }
  },
  {
    id: 'alcove-deep', name: 'Szafka za gleboka do wneki: 500 mm we wnece 480 mm',
    brief: { kind: 'cabinet', width: 800, height: 720, depth: 500, shelves: 1, doors: 2, alcove: { width: 900, height: 900, depth: 480 } }
  },
  {
    id: 'tall-2200', name: 'Szafka wysoka 800x2200x500, 4 polki, 2 drzwi',
    brief: { kind: 'cabinet', width: 800, height: 2200, depth: 500, shelves: 4, doors: 2 }
  },
  {
    id: 'doors2-drawer1', name: 'Szafka 1200x850x450, 2 drzwi + 1 szuflada, 2 polki',
    brief: { kind: 'cabinet', width: 1200, height: 850, depth: 450, doors: 2, drawers: 1, shelves: 2 }
  },
  {
    id: 'door-1', name: 'Szafka z 1 drzwiami 600x720x500, 2 polki',
    brief: { kind: 'cabinet', width: 600, height: 720, depth: 500, doors: 1, shelves: 2, doorsOpenSide: 'left' }
  },
  {
    id: 'no-back', name: 'Szafka bez plecow 800x720x300, 2 drzwi, 1 polka',
    brief: { kind: 'cabinet', width: 800, height: 720, depth: 300, shelves: 1, doors: 2, hasBack: false }
  },
  {
    id: 'plinth-100', name: 'Szafka z cokolem 100: 600x850x500, 2 drzwi, 1 polka',
    brief: { kind: 'cabinet', width: 600, height: 850, depth: 500, plinth: 100, shelves: 1, doors: 2 }
  },
  {
    id: 'drawers-3', name: 'Szafka z 3 szufladami 600x800x450 (bez shelves -> domyslna polka pominieta)',
    brief: { kind: 'cabinet', width: 600, height: 800, depth: 450, doors: 0, drawers: 3 }
  },
  {
    id: 'low-350', name: 'Bardzo niska szafka 600x350x400, 2 drzwi',
    brief: { kind: 'cabinet', width: 600, height: 350, depth: 400, doors: 2, shelves: 0 }
  },
  {
    id: 'wide-1800', name: 'Bardzo szeroka szafka 1800x720x500, 2 drzwi, 1 polka',
    brief: { kind: 'cabinet', width: 1800, height: 720, depth: 500, doors: 2, shelves: 1 }
  },
  {
    id: 'slope-40', name: 'Szafka 900x1600x450 pod skos 40 st., wneka 1100x2300',
    brief: { kind: 'cabinet', width: 900, height: 1600, depth: 450, shelves: 2, doors: 2, alcove: { width: 1100, height: 2300, depth: 520, slopeDeg: 40 } }
  }
]);

// Petla jak w planFromBrief (app-ai-furniture.js): normalize -> build -> validate -> repair max N razy.
export function planFromBriefLoop(rawBrief, opts) {
  const o = opts || {};
  const maxLoops = Math.max(1, Math.min(3, Math.round(o.maxRepair != null ? o.maxRepair : MAX_REPAIR_LOOPS)));
  const norm = normalizeFurnitureBrief(rawBrief);
  const base = { brief: null, plan: null, errors: [], warnings: [], initialErrors: [], initialWarnings: [], fixes: [], loops: 0, stage: 'normalize', decision: null };
  if (!norm.ok) return Object.assign(base, { ok: false, errors: norm.errors, initialErrors: norm.errors, warnings: norm.warnings });
  const decision = decideNextStep({ ok: true, brief: norm.brief });
  if (!decision || decision.action !== 'build') return Object.assign(base, { ok: false, stage: 'decide', errors: [{ code: 'decide_' + (decision && decision.action), msg: 'decideNextStep nie zwrocil akcji build.' }] });
  let brief = norm.brief;
  let plan;
  try {
    plan = buildFurniturePlan(brief);
  } catch (e) {
    const errs = (e && e.errors) || [{ code: 'build_failed', msg: String((e && e.message) || e) }];
    return Object.assign(base, { ok: false, brief, errors: errs, initialErrors: errs, stage: 'build' });
  }
  let val = validateFurniturePlan(plan, brief);
  const initialErrors = val.errors.slice();
  const initialWarnings = val.warnings.slice();
  const fixes = [];
  let loops = 0;
  while (!val.ok && loops < maxLoops) {
    loops++;
    const rep = repairFurniturePlan(plan, brief);
    if (rep.brief) brief = rep.brief;
    if (rep.plan) plan = rep.plan;
    if (Array.isArray(rep.fixes)) rep.fixes.forEach((f) => fixes.push(f));
    val = { ok: !!rep.ok, errors: rep.errors || [], warnings: rep.warnings || [] };
    if (!rep.fixes || !rep.fixes.length) break;
  }
  return {
    ok: !!val.ok, brief, plan, errors: val.errors || [], warnings: val.warnings || [],
    initialErrors, initialWarnings, fixes, loops,
    stage: val.ok ? 'done' : 'validate', decision: decision.action
  };
}

export function evalBrief(def, opts) {
  const o = opts || {};
  const t0 = performance.now();
  const run = planFromBriefLoop(def.brief, { maxRepair: o.maxRepair != null ? o.maxRepair : MAX_REPAIR_LOOPS });
  const ms = Math.round((performance.now() - t0) * 1000) / 1000;
  const unsupported = !!def.unsupported;
  const errors = unsupported ? [] : run.errors;
  const status = unsupported ? 'unsupported' : (run.ok ? 'ok' : 'fail');
  return {
    id: def.id, name: def.name, status, unsupported,
    reason: unsupported ? (def.reason || '') : null,
    ok: !unsupported && run.ok,
    loops: run.loops, ms,
    errors: errors.map((e) => ({ code: e.code, msg: e.msg })),
    errorCodes: errors.map((e) => e.code),
    initialErrorCodes: run.initialErrors.map((e) => e.code),
    warnings: run.warnings || [],
    fixes: (run.fixes || []).map((f) => ({ code: f.code, from: f.from, to: f.to, msg: f.msg })),
    stage: run.stage,
    brief: run.brief,
    params: run.plan && run.plan.params ? run.plan.params : null,
    elements: run.plan && Array.isArray(run.plan.elements) ? run.plan.elements.length : 0,
    notes: run.plan && Array.isArray(run.plan.notes) ? run.plan.notes.slice() : []
  };
}

export function evaluateAll(list) {
  const items = Array.isArray(list) && list.length ? list : EVAL_BRIEFS;
  const results = items.map((d) => evalBrief(d));
  return results;
}

export function runEval(list) {
  const results = Array.isArray(list) && list.length ? evaluateAll(list) : evaluateAll(EVAL_BRIEFS);
  const supported = results.filter((r) => !r.unsupported);
  const unsupported = results.filter((r) => r.unsupported);
  const ok = supported.filter((r) => r.ok);
  const failed = supported.filter((r) => !r.ok);
  return {
    total: results.length,
    supported: supported.length,
    ok: ok.length,
    failed: failed.length,
    unsupported: unsupported.length,
    pct: supported.length ? Math.round((ok.length / supported.length) * 1000) / 10 : 0,
    failures: failed.map((r) => ({ id: r.id, name: r.name, errorCodes: r.errorCodes, errors: r.errors, stage: r.stage })),
    unsupportedList: unsupported.map((r) => ({ id: r.id, name: r.name, reason: r.reason })),
    results
  };
}

export function formatEvalTable(summary) {
  const L = [];
  L.push('AI mebel — ewaluacja briefow (S370): ' + summary.ok + '/' + summary.supported + ' zdatnych do budowy (' + summary.pct + '%), unsupported: ' + summary.unsupported + ', bledy: ' + summary.failed);
  L.push('id                  | status      | petle | ms     | poprawki | bledy po walidacji');
  L.push('--------------------+-------------+-------+--------+----------+---------------------');
  summary.results.forEach((r) => {
    const fixes = r.fixes.length ? r.fixes.map((f) => f.code).join(',') : '-';
    const errs = r.unsupported ? 'unsupported' : (r.errorCodes.length ? r.errorCodes.join(',') : '-');
    L.push(r.id.padEnd(19) + ' | ' + r.status.padEnd(11) + ' | ' + String(r.loops).padEnd(5) + ' | ' + String(r.ms).padEnd(6) + ' | ' + fixes.slice(0, 40).padEnd(8) + ' | ' + errs);
  });
  if (summary.failures.length) {
    L.push('');
    L.push('NIEUDANE:');
    summary.failures.forEach((f) => {
      L.push('- ' + f.id + ': ' + f.errorCodes.join(', '));
      f.errors.forEach((e) => L.push('    ' + e.code + ': ' + e.msg));
    });
  }
  if (summary.unsupportedList.length) {
    L.push('');
    L.push('UNSUPPORTED (poza ocena):');
    summary.unsupportedList.forEach((u) => L.push('- ' + u.id + ': ' + u.reason));
  }
  return L.join('\n');
}

function main() {
  const args = process.argv.slice(2);
  const summary = runEval();
  if (args.indexOf('--json') >= 0) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(formatEvalTable(summary));
  }
  return summary.failed ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
