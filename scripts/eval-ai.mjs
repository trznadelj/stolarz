#!/usr/bin/env node
// Ewaluacja warstwy NL→intencja. Domyślnie: tylko reguły (offline, szybko).
// Opcjonalnie: --model (transformers.js w Node, Qwen3-0.6B q8 WASM), --limit N, --file <jsonl>,
// --add "tekst" --expect '{"intent":...}', --promote-failures <failures.jsonl>.
// Nieudane zdania zapisuje do scripts/eval/failures.jsonl (JSONL).
// Użycie: npm run eval  /  npm run eval -- --model --limit 20

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import * as nlp from '../public/js/nlp.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_FILE = path.join(ROOT, 'scripts/eval/commands.jsonl');
const FAIL_FILE = path.join(ROOT, 'scripts/eval/failures.jsonl');

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--model') out.model = true;
    else if (a === '--json') out.json = true;
    else if (a === '--limit') out.limit = Number(argv[++i]);
    else if (a === '--file') out.file = argv[++i];
    else if (a === '--save-failures') out.saveFailures = argv[++i] || FAIL_FILE;
    else if (a === '--no-save') out.noSave = true;
    else if (a === '--promote-failures') out.promote = argv[++i];
    else if (a === '--add') out.add = argv[++i];
    else if (a === '--expect') out.expect = argv[++i];
    else out._.push(a);
  }
  return out;
}

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l, i) => {
    try { return JSON.parse(l); } catch (e) { throw new Error('JSONL parse error in ' + file + ' line ' + (i + 1) + ': ' + e.message); }
  });
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a == null || b == null) return false;
  if (typeof a !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((x, i) => deepEqual(x, b[i]));
  }
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => deepEqual(a[k], b[k]));
}

function checkField(key, expected, got) {
  if (key === 'hasText') return !!(got && typeof got.text === 'string' && got.text.trim().length > 0);
  const actual = got ? got[key] : undefined;
  if (expected && typeof expected === 'object') return deepEqual(expected, actual);
  return deepEqual(expected, actual);
}

function evaluateOne(expect, got) {
  const intentOk = !!(got && expect && got.intent === expect.intent);
  const keys = Object.keys(expect || {}).filter((k) => k !== 'intent');
  let paramTotal = 0, paramOk = 0;
  const bad = [];
  for (const k of keys) {
    paramTotal++;
    const ok = checkField(k, expect[k], got);
    if (ok) paramOk++; else bad.push(k);
  }
  return { intentOk, paramTotal, paramOk, exact: intentOk && paramOk === paramTotal, bad };
}

function fmtPct(a, b) { return b ? ((100 * a) / b).toFixed(1) + '%' : 'n/a'; }

async function loadModelProvider() {
  const src = path.join(ROOT, 'public/vendor/transformers/transformers.min.js');
  if (!fs.existsSync(src)) throw new Error('brak public/vendor/transformers/transformers.min.js');
  const tmp = path.join(os.tmpdir(), 'stolarz-eval-transformers-' + process.pid + '.mjs');
  fs.copyFileSync(src, tmp);
  const mod = await import(pathToFileURL(tmp).href);
  const env = mod.env;
  try {
    env.backends.onnx.wasm.wasmPaths = pathToFileURL(path.join(ROOT, 'public/vendor/transformers/')).href;
    env.backends.onnx.wasm.numThreads = 1;
    env.allowLocalModels = false;
    env.allowRemoteModels = true;
    env.useBrowserCache = false;
  } catch (e) {}
  console.log('Ładowanie modelu Qwen3-0.6B (q8, WASM) — pierwsze pobranie może potrwać...');
  const gen = await mod.pipeline('text-generation', 'onnx-community/Qwen3-0.6B-ONNX', { dtype: 'q8', device: 'wasm' });
  return async (system, user) => {
    const out = await gen([
      { role: 'system', content: system },
      { role: 'user', content: String(user || '') + '\n/no_think' }
    ], { max_new_tokens: 96, do_sample: false, repetition_penalty: 1.05 });
    const first = Array.isArray(out) ? out[0] : out;
    const gt = first && first.generated_text;
    let text = '';
    if (Array.isArray(gt)) { const last = gt[gt.length - 1]; text = typeof last === 'string' ? last : ((last && last.content) || ''); }
    else if (typeof gt === 'string') text = gt;
    else if (first && typeof first.content === 'string') text = first.content;
    return String(text || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<think>[\s\S]*$/gi, '').trim();
  };
}

async function run() {
  const args = parseArgs(process.argv.slice(2));
  const dataFile = args.file ? path.resolve(args.file) : DATA_FILE;
  if (args.add) {
    if (!args.expect) throw new Error('--add wymaga --expect \'{"intent":...}\'');
    const expect = JSON.parse(args.expect);
    const rows = readJsonl(DATA_FILE);
    if (rows.some((r) => r.text === args.add)) { console.log('Już istnieje w zbiorze: ' + args.add); return; }
    const id = 'a' + String(rows.length + 1).padStart(3, '0');
    const rec = { id, text: args.add, expect };
    fs.appendFileSync(DATA_FILE, JSON.stringify(rec) + '\n');
    console.log('Dodano do ' + path.relative(ROOT, DATA_FILE) + ': ' + id + ' ' + JSON.stringify(rec));
    return;
  }
  if (args.promote) {
    const rows = readJsonl(DATA_FILE);
    const fails = readJsonl(path.resolve(args.promote));
    const existing = new Set(rows.map((r) => r.text));
    let added = 0, skipped = 0;
    for (const f of fails) {
      if (!f || !f.text) continue;
      const expect = f.expect || f.expected || f.suggestedExpect;
      if (!expect || !expect.intent) { skipped++; continue; }
      if (existing.has(f.text)) { skipped++; continue; }
      const id = 'p' + String(rows.length + added + 1).padStart(3, '0');
      fs.appendFileSync(DATA_FILE, JSON.stringify({ id, text: f.text, expect, context: f.context || undefined }) + '\n');
      existing.add(f.text);
      added++;
    }
    console.log('Dopisano do zbioru: ' + added + ', pominięto (brak expect/duplikat): ' + skipped);
    return;
  }

  let rows = readJsonl(dataFile);
  if (args.limit && args.limit > 0) rows = rows.slice(0, args.limit);
  const mode = args.model ? 'model' : 'rules';
  let providerInfo = null;
  let providerAvailable = false;
  if (args.model) {
    try {
      const provider = await loadModelProvider();
      nlp.registerProvider('eval-model', provider);
      nlp.setProvider('eval-model');
      providerInfo = { family: 'Qwen3-0.6B', id: 'onnx-community/Qwen3-0.6B-ONNX', device: 'wasm', dtype: 'q8' };
      providerAvailable = true;
    } catch (e) {
      console.error('Nie udało się uruchomić modelu w Node: ' + ((e && e.message) || e));
      console.error('Tryb --model jest opcjonalny. Użyj w przeglądarce (okienko AI + podgląd) albo uruchom ponownie po naprawie środowiska.');
      process.exitCode = 2;
      return;
    }
  }

  let total = 0, evaluated = 0, skipped = 0;
  let intentOk = 0, paramTotal = 0, paramOk = 0, exact = 0;
  const failures = [];
  let tSum = 0;
  for (const entry of rows) {
    if (entry.requiresModel && !args.model) { skipped++; continue; }
    total++;
    evaluated++;
    const started = performance.now();
    let res;
    try {
      res = await nlp.interpretDetailed(entry.text, {
        context: entry.context || {},
        history: entry.history || [],
        providerInfo,
        provider: args.model ? 'eval-model' : undefined
      });
    } catch (e) {
      res = { ok: false, reason: 'exception', error: String((e && e.message) || e) };
    }
    const ms = performance.now() - started;
    tSum += ms;
    const got = res.ok ? res.intent : null;
    const ev = evaluateOne(entry.expect, got);
    if (ev.intentOk) intentOk++;
    paramTotal += ev.paramTotal;
    paramOk += ev.paramOk;
    if (ev.exact) exact++;
    else failures.push({
      id: entry.id, text: entry.text, context: entry.context || undefined,
      expected: entry.expect, got: got || { ok: false, reason: res.reason || null, error: res.error || null },
      source: res.source || null, reason: res.reason || null, ms: Math.round(ms * 100) / 100
    });
  }

  if (!args.noSave) {
    const saveFile = args.saveFailures ? path.resolve(args.saveFailures) : FAIL_FILE;
    fs.mkdirSync(path.dirname(saveFile), { recursive: true });
    fs.writeFileSync(saveFile, failures.map((f) => JSON.stringify(Object.assign({ mode }, f))).join('\n') + (failures.length ? '\n' : ''));
    args._savedFailures = saveFile;
  }

  const report = {
    mode, file: dataFile, total: rows.length, evaluated, skipped,
    intentAccuracy: evaluated ? intentOk / evaluated : 0,
    paramAccuracy: paramTotal ? paramOk / paramTotal : 0,
    exactAccuracy: evaluated ? exact / evaluated : 0,
    avgMs: evaluated ? tSum / evaluated : 0,
    failures: failures.length,
    failureList: failures.slice(0, 60),
    savedFailures: args._savedFailures || null
  };
  if (args.json) { console.log(JSON.stringify(report, null, 2)); return; }
  console.log('Eval AI — tryb: ' + (args.model ? 'model (transformers.js Node)' : 'reguły (offline)'));
  console.log('Plik: ' + path.relative(ROOT, dataFile));
  console.log('Przypadki: ' + rows.length + ' | oceniane: ' + evaluated + (skipped ? ' | pominięte model-only: ' + skipped : ''));
  console.log('Trafność intencji: ' + fmtPct(intentOk, evaluated) + ' (' + intentOk + '/' + evaluated + ')');
  console.log('Trafność parametrów: ' + fmtPct(paramOk, paramTotal) + ' (' + paramOk + '/' + paramTotal + ' pól)');
  console.log('Dokładne trafienia: ' + fmtPct(exact, evaluated) + ' (' + exact + '/' + evaluated + ')');
  console.log('Średni czas: ' + (evaluated ? (tSum / evaluated).toFixed(2) : '0') + ' ms/zdanie');
  if (args.model && providerInfo) console.log('Model: ' + providerInfo.family + ' (' + providerInfo.device + ', ' + providerInfo.dtype + ')');
  console.log('Błędy: ' + failures.length);
  failures.slice(0, 40).forEach((f) => {
    console.log('  [' + f.id + '] "' + f.text + '" — oczekiwano ' + JSON.stringify(f.expected) + ', otrzymano ' + JSON.stringify(f.got));
  });
  if (failures.length > 40) console.log('  ... oraz ' + (failures.length - 40) + ' więcej (plik failures)');
  if (report.savedFailures) console.log('Nieudane zapisane: ' + path.relative(ROOT, report.savedFailures));
}

run().catch((e) => {
  console.error('Eval error: ' + ((e && e.stack) || e));
  process.exitCode = 1;
});
