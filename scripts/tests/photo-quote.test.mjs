import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resetStorage } from './helpers.mjs';
import * as pq from '../../public/js/photo-quote.js';
import * as pricing from '../../public/js/pricing.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) => fs.readFileSync(path.join(HERE, 'fixtures', name), 'utf8');
const goodText = fixture('photo-quote-good.json');
const partialText = fixture('photo-quote-partial.json');
const badText = fixture('photo-quote-bad.json');
const goodObj = JSON.parse(goodText);

test('pq: buildPrompt zawiera schemat, typy, style i skalę ściany', () => {
  const p = pq.buildPrompt({ widthMm: 3000, condition: 'ready', lang: 'pl' });
  assert.match(p, /ONLY one JSON object/i);
  assert.ok(p.includes('base_door|base_drawers|base_corner|sink|hob|oven|dishwasher|fridge'));
  assert.ok(p.includes('tall|wall_door|wall_open|wall_glass|hood|shelf|other'));
  assert.ok(p.includes('flat|framed|glass|none|unknown'));
  assert.ok(p.includes('3000 mm'));
  assert.ok(p.includes('"wall_width_mm": 3000'));
  assert.ok(p.includes('FINISHED KITCHEN'));
  assert.ok(!p.includes('RENOVATION.'));
  assert.ok(p.includes('Write notes, assumptions and issues in Polish.'));
  assert.ok(p.includes('needs_better_photo'));
  assert.ok(p.includes('Do NOT output prices'));
});

test('pq: buildPrompt rozróżnia remont, brak ściany i język EN', () => {
  const ren = pq.buildPrompt({ condition: 'renovation', lang: 'en' });
  assert.ok(ren.includes('RENOVATION'));
  assert.ok(!ren.includes('FINISHED KITCHEN'));
  assert.ok(ren.includes('Write notes, assumptions and issues in English.'));
  assert.ok(!ren.includes('The user states the wall width'));
  const ready = pq.buildPrompt({ widthMm: 2500, condition: 'ready' });
  assert.ok(ready.includes('"wall_width_mm": 2500'));
  assert.ok(ready.includes('2500 mm'));
});

test('pq: dobry fixture — parsowanie, walidacja i pewność', () => {
  const res = pq.parsePhotoQuoteResponse(goodText);
  assert.equal(res.ok, true);
  const d = res.data;
  assert.equal(d.wall_width_mm, 3500);
  assert.equal(d.wall_width_source, 'model');
  assert.equal(d.modules.length, 8);
  assert.equal(d.modules[0].type, 'base_door');
  assert.equal(d.modules[0].width_mm, 600);
  assert.equal(d.modules[0].front_style, 'framed');
  assert.equal(d.modules[0].confidence, 0.9);
  assert.equal(pq.confidenceIsOk(d.modules[0]), true);
  assert.equal(d.modules[3].type, 'base_drawers');
  assert.equal(d.modules[3].drawers, 4);
  assert.equal(pq.confidenceIsOk(d.modules[6]), false); // hood 0.65
  assert.deepEqual(d.assumptions, ['głębokość korpusów 60 cm', 'wysokość blatu 88 cm', 'płyta 18 mm']);
  assert.equal(d.issues.length, 1);
  assert.equal(d.needs_better_photo, false);
  assert.deepEqual(d.warnings, []);
  // sum ciągu (max z dolnych i górnych) = 3500 = ściana
  const delta = pq.widthDelta(d.modules, 3500);
  assert.equal(delta.sumMm, 3500);
  assert.equal(delta.totalAllMm, 5300);
  assert.equal(delta.exceeds, false);
});

test('pq: toleruje JSON w bloku markdown i z komentarzem wokół', () => {
  const wrapped = 'Oto wynik:\n```json\n' + goodText + '\n```\nKoniec.';
  const res = pq.parsePhotoQuoteResponse(wrapped);
  assert.equal(res.ok, true);
  assert.equal(res.data.modules.length, 8);
});

test('pq: częściowy fixture — aliasy, domyślne wartości, ostrzeżenia', () => {
  const res = pq.parsePhotoQuoteResponse(partialText);
  assert.equal(res.ok, true);
  const d = res.data;
  assert.equal(d.modules.length, 3);
  assert.deepEqual(d.modules.map((m) => m.type), ['base_door', 'wall_door', 'other']);
  assert.deepEqual(d.modules.map((m) => m.width_mm), [600, 800, 450]);
  assert.equal(d.modules[0].doors, 1);
  assert.equal(d.modules[0].drawers, 0);
  assert.equal(d.modules[0].front_style, 'unknown');
  assert.equal(d.modules[0].confidence, 0.5);
  assert.equal(d.modules[1].confidence, 0.85);
  assert.equal(d.modules[1].front_style, 'framed');
  assert.equal(d.modules[1].doors, 2);
  assert.equal(d.modules[2].doors, 1);
  assert.equal(d.modules[2].front_style, 'unknown');
  assert.equal(d.needs_better_photo, true);
  assert.deepEqual(d.issues, ['kadr wycinkowy, część modułów zasłonięta']);
  assert.ok(d.warnings.some((w) => w.includes('unknown_type')));
  assert.ok(d.warnings.some((w) => w.includes('confidence_default')));
  assert.ok(d.warnings.some((w) => w.includes('unknown_front_style')));
  assert.equal(d.wall_width_mm, null);
});

test('pq: zły fixture i śmieci — odrzucane', () => {
  const bad = pq.parsePhotoQuoteResponse(badText);
  assert.equal(bad.ok, false);
  assert.equal(bad.error, 'invalid_schema');
  const junk = pq.parsePhotoQuoteResponse('to nie jest JSON');
  assert.equal(junk.ok, false);
  assert.equal(junk.error, 'parse_error');
  const arr = pq.parsePhotoQuoteResponse('[]');
  assert.equal(arr.ok, false);
  assert.equal(arr.error, 'invalid_schema');
  const empty = pq.parsePhotoQuoteResponse('{"modules": []}');
  assert.equal(empty.ok, true);
  assert.equal(empty.data.modules.length, 0);
});

test('pq: normalizacja jednostek, ID, zakresów i wejściowej szerokości ściany', () => {
  const raw = {
    wall_width_mm: 3000,
    modules: [
      { id: 'a', type: 'base_door', width_mm: 60, confidence: 150 },
      { id: 'a', type: 'wall-cabinet', width_cm: 80, confidence: -2, doors: 9 },
      { id: 'c', type: 'base_drawers', width_mm: 99999, drawers: -3 }
    ]
  };
  const v = pq.validatePhotoQuote(raw, { wallWidthMm: 4000 });
  assert.ok(v);
  assert.equal(v.wall_width_mm, 4000);
  assert.equal(v.wall_width_source, 'input');
  assert.ok(v.warnings.includes('wall_width_mismatch'));
  assert.equal(v.modules[0].width_mm, 600); // 60 potraktowane jako cm
  assert.equal(v.modules[0].confidence, 1);
  assert.equal(v.modules[1].width_mm, 800);
  assert.equal(v.modules[1].confidence, 0);
  assert.equal(v.modules[1].doors, 4);
  assert.notEqual(v.modules[0].id, v.modules[1].id); // unikalne ID
  assert.equal(v.modules[2].width_mm, 600); // poza zakresem -> domyślna szerokość
  assert.equal(v.modules[2].drawers, 0);
});

test('pq: widthDelta i próg 5%', () => {
  const mods = [
    { type: 'base_door', width_mm: 600 },
    { type: 'base_drawers', width_mm: 600 },
    { type: 'sink', width_mm: 800 }
  ];
  assert.equal(pq.runWidthMm(mods), 2000);
  const near = pq.widthDelta(mods, 2100); // -4.76%
  assert.equal(near.exceeds, false);
  const edge = pq.widthDelta(mods, 2000);
  assert.equal(edge.exceeds, false);
  const over = pq.widthDelta(mods, 1890); // +5.8%
  assert.equal(over.exceeds, true);
  const noWall = pq.widthDelta(mods, null);
  assert.equal(noWall.exceeds, false);
  assert.equal(noWall.diffPct, 0);
  // ciąg mieszany: górne nie są dodawane do dolnych
  const mixed = [
    { type: 'base_door', width_mm: 600 },
    { type: 'base_door', width_mm: 600 },
    { type: 'wall_door', width_mm: 600 }
  ];
  assert.equal(pq.runWidthMm(mixed), 1200);
  assert.equal(pq.widthDelta(mixed, 1200).exceeds, false);
});

test('pq: scaleModulesToWall skaluje proporcjonalnie (także ciąg mieszany)', () => {
  const mods = [
    { id: 'a', type: 'base_door', width_mm: 600, doors: 1, drawers: 0 },
    { id: 'b', type: 'base_drawers', width_mm: 800, doors: 0, drawers: 3 }
  ];
  const res = pq.scaleModulesToWall(mods, 2800);
  assert.equal(res.factor, 2);
  assert.equal(res.beforeMm, 1400);
  assert.equal(res.afterMm, 2800);
  assert.deepEqual(res.modules.map((m) => m.width_mm), [1200, 1600]);
  assert.equal(mods[0].width_mm, 600); // nie modyfikuje oryginału

  const mixed = [
    { id: 'b1', type: 'base_door', width_mm: 600 },
    { id: 'b2', type: 'base_door', width_mm: 600 },
    { id: 'w1', type: 'wall_door', width_mm: 600 }
  ];
  const r2 = pq.scaleModulesToWall(mixed, 2400);
  assert.equal(r2.factor, 2);
  assert.equal(pq.runWidthMm(r2.modules), 2400);
  assert.deepEqual(r2.modules.map((m) => m.width_mm), [1200, 1200, 1200]);

  const noWall = pq.scaleModulesToWall(mods, null);
  assert.equal(noWall.factor, 1);
  assert.deepEqual(noWall.modules.map((m) => m.width_mm), [600, 800]);
  const empty = pq.scaleModulesToWall([], 2000);
  assert.equal(empty.afterMm, 0);
});

test('pq: computePhotoQuote — liczniki, materiał, okucia i robocizna', () => {
  pricing.resetPriceOverrides();
  const d = pq.parsePhotoQuoteResponse(goodText).data;
  const q = pq.computePhotoQuote(d.modules);
  assert.equal(q.counts.modules, 8);
  assert.equal(q.counts.doors, 8);
  assert.equal(q.counts.drawers, 4);
  assert.equal(q.counts.hinges, 16);
  assert.equal(q.counts.runners, 4);
  assert.equal(q.counts.handles, 12); // bez frontów dla zmywarki i lodówki
  assert.ok(q.counts.carcassAreaM2 > q.counts.frontAreaM2);
  assert.ok(q.totals.materials > 0 && q.totals.fittings > 0 && q.totals.labor > 0);
  assert.equal(q.totals.marginPct, 25);
  assert.equal(q.totals.vatPct, 23);
  assert.equal(q.totals.direct, Math.round((q.totals.materials + q.totals.fittings + q.totals.labor) * 100) / 100);
  assert.equal(q.totals.net, q.totals.netBeforeDiscount);
  assert.equal(q.totals.vat, Math.round(q.totals.net * 0.23 * 100) / 100);
  assert.equal(q.totals.gross, Math.round((q.totals.net + q.totals.vat) * 100) / 100);
  assert.equal(q.disclaimer, true);
  // droższy materiał = droższe płyty
  const dear = pq.computePhotoQuote(d.modules, { material: { id: 'x', name: 'X', thickness: 18, price: 100 }, pricePerM2: 100 });
  assert.ok(dear.totals.materials > q.totals.materials);
  assert.equal(Math.round(dear.totals.materials / q.totals.materials * 100) / 100, Math.round(100 / 36 * 100) / 100);
});

test('pq: computePhotoQuote — dokładna arytmetyka, rabat, brak frontów', () => {
  pricing.resetPriceOverrides();
  const mods = [{ type: 'base_door', width_mm: 600, doors: 1, drawers: 0, front_style: 'flat' }];
  const q = pq.computePhotoQuote(mods, {
    pricePerM2: 50, hingeUnit: 10, runnerUnit: 20, handleUnit: 5, laborRate: 100,
    marginPct: 10, discountPct: 5, vatPct: 8
  });
  // korpus: 2*0.6*0.72 + 2*0.6*0.6 + 0.6*0.72 = 2.016 m2; front: 0.6*0.72 = 0.432 m2
  assert.equal(q.counts.carcassAreaM2, 2.02);
  assert.equal(q.counts.frontAreaM2, 0.43);
  assert.equal(q.totals.materials, 122.4);
  assert.equal(q.counts.hinges, 2);
  assert.equal(q.counts.handles, 1);
  assert.equal(q.totals.fittings, 25);
  assert.equal(q.counts.hours, 1.35);
  assert.equal(q.totals.labor, 135);
  assert.equal(q.totals.direct, 282.4);
  assert.equal(q.totals.margin, 28.24);
  assert.equal(q.totals.netBeforeDiscount, 310.64);
  assert.equal(q.totals.discount, 15.53);
  assert.equal(q.totals.net, 295.11);
  assert.equal(q.totals.vat, 23.61);
  assert.equal(q.totals.gross, 318.72);
  // brak frontu (fridge) -> brak powierzchni frontów, uchwytów i zawiasów
  const noFront = pq.computePhotoQuote([
    { type: 'fridge', width_mm: 900, doors: 0, drawers: 0, front_style: 'flat' },
    { type: 'base_door', width_mm: 600, doors: 1, drawers: 0, front_style: 'none' }
  ], { pricePerM2: 50, hingeUnit: 10, runnerUnit: 20, handleUnit: 5, laborRate: 100, marginPct: 0, vatPct: 23 });
  assert.equal(noFront.counts.frontAreaM2, 0);
  assert.equal(noFront.counts.handles, 0);
  assert.equal(noFront.totals.fittings, 20); // tylko 2 zawiasy z base_door
  // szerszy moduł = większa powierzchnia i wyższa wycena
  const wide = pq.computePhotoQuote([{ type: 'base_door', width_mm: 1200, doors: 2, drawers: 0 }], { marginPct: 0 });
  const narrow = pq.computePhotoQuote([{ type: 'base_door', width_mm: 600, doors: 1, drawers: 0 }], { marginPct: 0 });
  assert.ok(wide.totals.materials > narrow.totals.materials);
});

test('pq: ustawienia BYOK w localStorage (zapis/odczyt/usunięcie klucza)', () => {
  resetStorage();
  const saved = pq.saveSettings({ baseUrl: 'https://openrouter.ai/api/v1', model: 'deepseek/deepseek-v4.1-flash-1214', apiKey: 'sk-test-not-real' });
  assert.equal(saved.apiKey, 'sk-test-not-real');
  let loaded = pq.loadSettings();
  assert.equal(loaded.baseUrl, 'https://openrouter.ai/api/v1');
  assert.equal(loaded.model, 'deepseek/deepseek-v4.1-flash-1214');
  assert.equal(loaded.apiKey, 'sk-test-not-real');
  assert.equal(localStorage.getItem(pq.STORAGE_KEYS.apiKey), 'sk-test-not-real');
  assert.equal(pq.findPresetByBaseUrl(loaded.baseUrl).id, 'openrouter');
  assert.equal(pq.findPresetByBaseUrl('https://api.deepseek.com/').id, 'deepseek');
  pq.clearApiKey();
  loaded = pq.loadSettings();
  assert.equal(loaded.apiKey, '');
  assert.equal(loaded.baseUrl, 'https://openrouter.ai/api/v1');
  // pusty klucz przy zapisie usuwa stary
  pq.saveSettings({ baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash', apiKey: 'x' });
  pq.saveSettings({ baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash', apiKey: '' });
  assert.equal(pq.loadSettings().apiKey, '');
  assert.equal(pq.loadSettings().model, 'deepseek-flash');
  resetStorage();
});

test('pq: buildApiRequest — URL, nagłówki i obraz w messages (bez sieci)', () => {
  assert.equal(pq.chatCompletionsUrl('https://api.deepseek.com'), 'https://api.deepseek.com/chat/completions');
  assert.equal(pq.chatCompletionsUrl('https://api.deepseek.com/'), 'https://api.deepseek.com/chat/completions');
  assert.equal(pq.chatCompletionsUrl('https://openrouter.ai/api/v1'), 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(pq.chatCompletionsUrl('https://x.test/v1/chat/completions'), 'https://x.test/v1/chat/completions');
  const req = pq.buildApiRequest({
    baseUrl: 'https://openrouter.ai/api/v1', model: 'gpt-4o-mini', apiKey: 'sk-secret-test',
    photoDataUrl: 'data:image/jpeg;base64,AAAA', widthMm: 3200, condition: 'renovation'
  });
  assert.equal(req.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(req.headers.Authorization, 'Bearer sk-secret-test');
  assert.equal(req.headers['Content-Type'], 'application/json');
  assert.equal(req.body.model, 'gpt-4o-mini');
  assert.equal(req.body.stream, false);
  assert.equal(req.body.messages[0].role, 'system');
  assert.ok(req.body.messages[0].content.includes('"wall_width_mm": 3200'));
  assert.ok(req.body.messages[0].content.includes('RENOVATION'));
  const parts = req.body.messages[1].content;
  assert.equal(parts[0].type, 'text');
  assert.equal(parts[1].type, 'image_url');
  assert.equal(parts[1].image_url.url, 'data:image/jpeg;base64,AAAA');
  assert.ok(!JSON.stringify(req.body).includes('sk-secret-test'));
});

test('pq: requestPhotoQuote z mockiem fetch (sukces, 401, brak klucza, sieć)', async () => {
  const calls = [];
  const okFetch = async (url, init) => {
    calls.push({ url, init });
    return { ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: goodText } }] }) };
  };
  const okRes = await pq.requestPhotoQuote({
    baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash', apiKey: 'sk-test',
    photoDataUrl: 'data:image/png;base64,AAAA', widthMm: 3500, fetchImpl: okFetch
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.data.modules.length, 8);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.deepseek.com/chat/completions');

  const authFetch = async () => ({ ok: false, status: 401, text: async () => JSON.stringify({ error: { message: 'Invalid key' } }) });
  const authRes = await pq.requestPhotoQuote({
    baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash', apiKey: 'bad', photoDataUrl: 'data:image/png;base64,AAAA', fetchImpl: authFetch
  });
  assert.equal(authRes.ok, false);
  assert.equal(authRes.error, 'http_401');
  assert.equal(authRes.status, 401);
  assert.equal(authRes.message, 'Invalid key');

  const probeCalls = [];
  const spy = async (url, init) => { probeCalls.push({ url, method: init && init.method }); return { ok: true, status: 200, text: async () => '{}' }; };
  const noKey = await pq.requestPhotoQuote({ photoDataUrl: 'data:image/png;base64,AAAA', fetchImpl: spy });
  assert.equal(noKey.ok, false);
  assert.equal(noKey.error, 'no_api_key');
  assert.equal(probeCalls.length, 1, 'S650: tylko sonda GET /api/ai, bez POST');
  assert.equal(probeCalls[0].url, '/api/ai'); assert.equal(probeCalls[0].method, 'GET');

  const netRes = await pq.requestPhotoQuote({
    apiKey: 'sk', photoDataUrl: 'data:image/png;base64,AAAA',
    fetchImpl: async () => { throw new Error('boom'); }
  });
  assert.equal(netRes.ok, false);
  assert.equal(netRes.error, 'network');

  const badJson = await pq.requestPhotoQuote({
    apiKey: 'sk', photoDataUrl: 'data:image/png;base64,AAAA',
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: 'nie json' } }] }) })
  });
  assert.equal(badJson.ok, false);
  assert.equal(badJson.error, 'parse_error');
});

test('pq: modulesToKitchenRun mapuje typy i pomija nieobsługiwane', () => {
  const d = pq.parsePhotoQuoteResponse(goodText).data;
  const built = pq.modulesToKitchenRun(d.modules, { wallWidthMm: 3500, ceilingHeight: 2500 });
  assert.equal(built.skipped, 0);
  assert.equal(built.run.items.length, 8);
  assert.equal(built.wallLength, 3500);
  assert.equal(built.run.items[0].type, 'base-door');
  assert.equal(built.run.items[2].type, 'dishwasher');
  assert.equal(built.run.items[3].type, 'drawers');
  assert.equal(built.run.items[3].drawers, 4);
  assert.equal(built.run.items[4].type, 'tall'); // fridge -> słupek
  assert.equal(built.run.items[5].type, 'wall-door');
  assert.equal(built.run.items[6].type, 'hood');
  assert.equal(built.run.wall, 'back');
  assert.equal(built.run.slope.enabled, false);

  const withShelf = pq.modulesToKitchenRun([
    { type: 'shelf', width_mm: 600 },
    { type: 'base_door', width_mm: 600, doors: 2 },
    { type: 'wall_door', width_mm: 600, doors: 2 }
  ], {});
  assert.equal(withShelf.skipped, 1);
  assert.equal(withShelf.run.items.length, 2);
  assert.equal(withShelf.run.items[0].doors, 2);
  assert.equal(withShelf.wallLength, 600);
});
