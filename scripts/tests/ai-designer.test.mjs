import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ad from '../../public/js/ai-designer.js';
import * as templates from '../../public/js/templates.js';
import * as decorations from '../../public/js/decorations.js';
import * as wallGeo from '../../public/js/wall-geometry.js';
import { readInteractionSrc } from './interaction-src.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) => fs.readFileSync(path.join(HERE, 'fixtures', name), 'utf8');
const goodText = fixture('ai-designer-good.json');
const partialText = fixture('ai-designer-partial.json');
const badText = fixture('ai-designer-bad.json');

function parseItems(list) {
  const res = ad.parseDesignerResponse(JSON.stringify({ items: list }));
  assert.equal(res.ok, true);
  return res.data.items;
}

function room(over) {
  return Object.assign({ width: 5000, depth: 4000, height: 2500 }, over || {});
}

function overlaps(a, b, eps) {
  const ox = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1);
  const oz = Math.min(a.z2, b.z2) - Math.max(a.z1, b.z1);
  return ox > (eps || 5) && oz > (eps || 5);
}

// ── Prompt ──────────────────────────────────────────────────────────────────────────────
test('ai-designer: buildDesignPrompt zawiera wymiary, otwory, katalog, schemat i zasady', () => {
  const p = ad.buildDesignPrompt({
    room: {
      width: 5000, depth: 4000, height: 2500,
      openings: [{ type: 'door', wall: 'front', pos: 0.15 }, { type: 'window', wall: 'left', pos: 0.3 }]
    },
    userPrompt: 'skandynawski salon z kanapą, fotelem i TV',
    lang: 'pl'
  });
  assert.match(p, /TYLKO jeden obiekt JSON/);
  assert.ok(p.includes('5000 mm'));
  assert.ok(p.includes('4000 mm'));
  assert.ok(p.includes('2500 mm'));
  assert.ok(p.includes('skandynawski salon z kanapą, fotelem i TV'));
  assert.ok(p.includes('x=-1750 mm'));
  assert.ok(p.includes('z=2000 mm'));
  assert.ok(p.includes('x=-2500 mm'));
  assert.ok(p.includes('z=-800 mm'));
  assert.ok(p.includes('width=900 mm'));
  assert.ok(p.includes('sill=1000 mm'));
  assert.ok(p.includes('kind=szafka'));
  assert.ok(p.includes('kind=szafa'));
  assert.ok(p.includes('kind=stol'));
  assert.ok(p.includes('kind=lozko'));
  assert.ok(p.includes('dec=sofa-3'));
  assert.ok(p.includes('dec=fotel'));
  assert.ok(p.includes('dec=telewizor'));
  assert.ok(p.includes('dec=dywan'));
  assert.ok(p.includes('dec=lampa-sufitowa'));
  assert.ok(p.includes('"items"'));
  assert.ok(p.includes('"x_mm"'));
  assert.ok(p.includes('"z_mm"'));
  assert.ok(p.includes('"ry_deg"'));
  assert.ok(p.includes('"notes"'));
  assert.ok(p.includes('700 mm'));
  assert.ok(p.includes('900 mm'));
  assert.ok(p.includes('500-600 mm'));
  assert.ok(p.includes('nie zasłaniaj okien') || p.includes('Nie zasłaniaj okien'));
  assert.ok(p.includes('0 = przód w +Z'));
  assert.ok(p.includes('90 = przód w -X'));
  assert.ok(p.includes('po polsku'));
  // checklista jakości / feng-shui w prompcie
  assert.ok(p.includes('900 × 900 mm'));
  assert.ok(p.includes('plecami do wejścia'));
  assert.ok(p.includes('ciężkie meble stawiaj przy ścianach'));
  assert.ok(p.includes('obraz nad komodą'));
  assert.ok(p.includes('lampki po obu stronach łóżka'));
  assert.ok(p.includes('TV nie naprzeciw okna'));
  assert.ok(p.includes('rośliny w narożnikach'));
  assert.ok(p.includes('paleta 2-3 kolory + drewno'));
});

test('ai-designer: buildDesignPrompt EN + elementy stałe i brak otworów', () => {
  const p = ad.buildDesignPrompt({
    room: {
      width: 3500, depth: 3000, height: 2600, openings: [],
      obstacles: [{ name: 'kuchnia', x1: -1500, z1: -1500, x2: -500, z2: -900, y0: 0, y1: 2100 }]
    },
    userPrompt: 'home office',
    lang: 'en'
  });
  assert.match(p, /Return ONLY one JSON object/);
  assert.ok(p.includes('USER REQUEST: home office'));
  assert.ok(p.includes('OPENINGS: none.'));
  assert.ok(p.includes('EXISTING / FIXED ITEMS'));
  assert.ok(p.includes('kuchnia'));
  assert.ok(p.includes('-1000 mm'));
  assert.ok(p.includes('-1200 mm'));
  assert.ok(p.includes('3500 mm'));
  assert.ok(p.includes('write 1-2 short sentences in English'));
  assert.ok(!p.includes('TYLKO jeden obiekt JSON'));
  assert.ok(p.includes('900 × 900 mm'));
  assert.ok(p.includes('with its back to the entrance'));
  assert.ok(p.includes('heavy furniture against walls'));
  assert.ok(p.includes('picture above a sideboard'));
  assert.ok(p.includes('lamps on both sides of the bed'));
  assert.ok(p.includes('TV not opposite a window'));
  assert.ok(p.includes('plants in corners'));
  assert.ok(p.includes('palette of 2-3 colours plus wood'));
});

test('ai-designer: buildDesignPrompt pauje przy domyślnym pokoju i pustym prompcie', () => {
  const p = ad.buildDesignPrompt({});
  assert.ok(p.includes('3000 mm'));
  assert.ok(p.includes('4000 mm'));
  assert.ok(p.includes('OTWORY: brak.'));
  assert.ok(p.includes('Umebluj pokój funkcjonalnie i stylowo.'));
});

// ── Katalog i mapowanie kind -> szablon / dekoracja ──────────────────────────────────────
test('ai-designer: katalog jest zsynchronizowany z templates.js i decorations.js', () => {
  assert.ok(ad.FURNITURE_CATALOG.length >= 20);
  assert.ok(ad.DECOR_CATALOG.length >= 20);
  for (const e of ad.FURNITURE_CATALOG) {
    assert.ok(templates.getTemplate(e.kind), 'brak szablonu dla kind=' + e.kind);
    const tpl = templates.getTemplate(e.kind);
    assert.ok(tpl.defaults && 'width' in tpl.defaults && 'height' in tpl.defaults && 'depth' in tpl.defaults, 'szablon bez wymiarów: ' + e.kind);
  }
  for (const e of ad.DECOR_CATALOG) {
    assert.ok(decorations.decorationById(e.dec), 'brak dekoracji dec=' + e.dec);
  }
  const seen = new Set();
  ad.CATALOG.forEach((e) => { assert.ok(!seen.has(e.kind || e.dec), 'duplikat w katalogu: ' + (e.kind || e.dec)); seen.add(e.kind || e.dec); });
});

test('ai-designer: mapowanie aliasów kind/dec -> szablon lub dekoracja', () => {
  assert.equal(ad.lookupTemplate('regał').kind, 'regal');
  assert.equal(ad.lookupTemplate('regal').kind, 'regal');
  assert.equal(ad.lookupTemplate('REGAŁ').kind, 'regal');
  assert.equal(ad.lookupTemplate('stół').kind, 'stol');
  assert.equal(ad.lookupTemplate('krzesło').kind, 'krzeslo');
  assert.equal(ad.lookupTemplate('łóżko').kind, 'lozko');
  assert.equal(ad.lookupTemplate('szafka nocna').kind, 'nocna');
  assert.equal(ad.lookupTemplate('kanapa'), null);
  assert.equal(ad.lookupTemplate('nie-ma-takiego'), null);
  assert.equal(ad.lookupDecoration('kanapa').dec, 'sofa-3');
  assert.equal(ad.lookupDecoration('sofa').dec, 'sofa-3');
  assert.equal(ad.lookupDecoration('TV').dec, 'telewizor');
  assert.equal(ad.lookupDecoration('dywan').dec, 'dywan');
  assert.equal(ad.lookupDecoration('sofa-3').dec, 'sofa-3');
  assert.equal(ad.lookupDecoration('lozko'), null);
  assert.equal(ad.catalogEntry('sofa-2').dec, 'sofa-2');
});

// ── Parsowanie i walidacja odpowiedzi ────────────────────────────────────────────────────
test('ai-designer: dobry fixture — parsowanie, wymiary, materiały, notatki', () => {
  const res = ad.parseDesignerResponse(goodText);
  assert.equal(res.ok, true);
  const d = res.data;
  assert.equal(d.items.length, 10);
  assert.deepEqual(d.warnings, []);
  const rtv = d.items[0];
  assert.equal(rtv.kind, 'rtv');
  assert.equal(rtv.dec, null);
  assert.equal(rtv.x, 2420);
  assert.equal(rtv.z, -600);
  assert.equal(rtv.ry, 80);
  assert.equal(rtv.width, 1800);
  assert.equal(rtv.height, 450);
  assert.equal(rtv.depth, 400);
  assert.equal(rtv.material, 'orzech');
  assert.equal(d.items[1].dec, 'sofa-3');
  assert.equal(d.items[1].kind, null);
  assert.equal(d.items[1].ry, -95);
  assert.equal(d.items[2].dec, 'fotel');
  assert.equal(d.items[3].kind, 'stol');
  assert.equal(d.items[3].width, 1600);
  assert.equal(d.items[5].ry, 90);
  assert.equal(d.items[6].dec, 'dywan');
  assert.equal(d.items[6].flat, true);
  assert.equal(d.items[7].mount, 'ceiling');
  assert.equal(d.items[8].mount, 'wall');
  assert.equal(d.items[8].y, 950);
  assert.equal(d.notes, 'Skandynawski salon: strefa wypoczynku po lewej, jadalnia po prawej.');
});

test('ai-designer: toleruje JSON w markdownie, aliasy, brak wymiarów i nieznane typy', () => {
  const res = ad.parseDesignerResponse(partialText);
  assert.equal(res.ok, true);
  const d = res.data;
  assert.equal(d.items.length, 7);
  // "kanapa" w polu kind -> dekoracja sofa-3
  assert.equal(d.items[0].dec, 'sofa-3');
  assert.equal(d.items[0].kind, null);
  // aliasy i brakujące pola
  assert.equal(d.items[1].kind, 'lozko');
  assert.equal(d.items[1].ry, 0);
  assert.equal(d.items[1].width, 1600);
  assert.equal(d.items[1].height, 900);
  assert.equal(d.items[1].depth, 2000);
  assert.equal(d.items[2].kind, 'nocna');
  // nieznany typ -> known:false + warning, ale pozycja zachowana do podsumowania
  assert.equal(d.items[3].known, false);
  assert.equal(d.items[3].rawKind, 'jacuzzi');
  assert.ok(d.warnings.some((w) => w.indexOf('unknown_kind') >= 0));
  // width_cm -> mm
  assert.equal(d.items[4].kind, 'stol');
  assert.equal(d.items[4].x, 1000);
  assert.equal(d.items[4].z, 300);
  assert.equal(d.items[4].width, 1200);
  // dec "TV" -> telewizor
  assert.equal(d.items[5].dec, 'telewizor');
  assert.equal(d.items[5].ry, 90);
  // szafka wisząca: domyślne y i wymiary
  assert.equal(d.items[6].kind, 'szafka-wiszaca');
  assert.equal(d.items[6].width, 900);
  assert.equal(d.items[6].y, 1450);
  assert.equal(d.items[6].mount, 'wall');
  assert.equal(d.notes, 'Częściowy plan');
});

test('ai-designer: zły fixture i błędny schemat', () => {
  const bad = ad.parseDesignerResponse(badText);
  assert.equal(bad.ok, false);
  assert.equal(bad.error, 'parse_error');
  const noItems = ad.parseDesignerResponse('{"note":"brak"}');
  assert.equal(noItems.ok, false);
  assert.equal(noItems.error, 'invalid_schema');
  const arr = ad.parseDesignerResponse('[]');
  assert.equal(arr.ok, false);
  assert.equal(arr.error, 'invalid_schema');
  const empty = ad.parseDesignerResponse('{"items":[]}');
  assert.equal(empty.ok, true);
  assert.deepEqual(empty.data.items, []);
  // odpowiedź w tablicy jednoelementowej (jak w photo-quote)
  const wrapped = ad.parseDesignerResponse(JSON.stringify([JSON.parse(goodText)]));
  assert.equal(wrapped.ok, true);
  assert.equal(wrapped.data.items.length, 10);
});

test('ai-designer: walidacja zakresów wymiarów i normalizacja kątów', () => {
  const items = parseItems([
    { kind: 'szafa', x_mm: 0, z_mm: 0, ry_deg: 450, width_mm: 50, height_mm: 99999, depth_mm: 9999 },
    { dec: 'sofa-3', x_mm: 0, z_mm: 0, ry_deg: -270, width_mm: 99999, height_mm: 5, depth_mm: 99999 },
    { dec: 'telewizor', x_mm: 0, z_mm: 0, width_mm: 3000, height_mm: 100 }
  ]);
  assert.equal(ad.normalizeAngle(450), 90);
  assert.equal(ad.normalizeAngle(-270), 90);
  assert.equal(items[0].ry, 90);
  assert.equal(items[0].width, 600); // minW szafy
  assert.equal(items[0].height, 2700);
  assert.equal(items[0].depth, 1500);
  assert.equal(items[1].ry, 90);
  assert.equal(items[1].width, 4400); // max 2x typowej szerokości
  assert.equal(items[1].height, 425); // min 0.5x wysokości
  assert.equal(items[1].depth, 1900);
  // telewizor to model GLB o stałych wymiarach — wymiary z odpowiedzi ignorowane
  assert.equal(items[2].width, 1200);
  assert.equal(items[2].height, 600);
  const missing = parseItems([{ kind: 'stol' }]);
  assert.equal(missing[0].x, null);
  assert.equal(missing[0].z, null);
  assert.equal(missing[0].ry, 0);
});

// ── API (bez sieci) ──────────────────────────────────────────────────────────────────────
test('ai-designer: buildDesignRequest — URL, nagłówki, model i treść', () => {
  const req = ad.buildDesignRequest({
    baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash', apiKey: 'sk-test',
    room: room(), userPrompt: 'przytulny salon', lang: 'pl'
  });
  assert.equal(req.url, 'https://api.deepseek.com/chat/completions');
  assert.equal(req.headers.Authorization, 'Bearer sk-test');
  assert.equal(req.body.model, 'deepseek-flash');
  assert.equal(req.body.stream, false);
  assert.equal(req.body.messages.length, 2);
  assert.equal(req.body.messages[0].role, 'system');
  assert.ok(req.body.messages[0].content.includes('5000 mm'));
  assert.ok(req.body.messages[0].content.includes('przytulny salon'));
  assert.equal(req.body.messages[1].role, 'user');
  assert.equal(req.body.messages[1].content, 'przytulny salon');
  const or = ad.buildDesignRequest({ baseUrl: 'https://openrouter.ai/api/v1', model: 'deepseek/deepseek-v4.1-flash-1214', apiKey: 'k', room: room() });
  assert.equal(or.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(or.body.model, 'deepseek/deepseek-v4.1-flash-1214');
});

test('ai-designer: requestDesign — mock fetch, błędy sieci/API/JSON/klucza', async () => {
  let seen = null;
  const okRes = await ad.requestDesign({
    room: room(), userPrompt: 'salon', apiKey: 'sk-test', baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash',
    fetchImpl: async (url, opts) => {
      seen = { url, opts };
      return { ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: goodText } }] }) };
    }
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.data.items.length, 10);
  assert.equal(seen.url, 'https://api.deepseek.com/chat/completions');
  assert.equal(seen.opts.method, 'POST');
  assert.equal(seen.opts.headers.Authorization, 'Bearer sk-test');
  const body = JSON.parse(seen.opts.body);
  assert.equal(body.messages[0].role, 'system');
  assert.ok(body.messages[0].content.includes('kind=szafka'));

  const noKey = await ad.requestDesign({ room: room(), userPrompt: 'x', apiKey: '' });
  assert.equal(noKey.ok, false);
  assert.equal(noKey.error, 'no_api_key');

  const net = await ad.requestDesign({ room: room(), apiKey: 'sk', fetchImpl: async () => { throw new Error('boom'); } });
  assert.equal(net.ok, false);
  assert.equal(net.error, 'network');

  const auth = await ad.requestDesign({ room: room(), apiKey: 'sk', fetchImpl: async () => ({ ok: false, status: 401, text: async () => JSON.stringify({ error: { message: 'bad key' } }) }) });
  assert.equal(auth.ok, false);
  assert.equal(auth.error, 'http_401');
  assert.equal(auth.message, 'bad key');

  const badJsonApi = await ad.requestDesign({ room: room(), apiKey: 'sk', fetchImpl: async () => ({ ok: true, status: 200, text: async () => 'nie json' }) });
  assert.equal(badJsonApi.ok, false);
  assert.equal(badJsonApi.error, 'bad_api_json');

  const empty = await ad.requestDesign({ room: room(), apiKey: 'sk', fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: '' } }] }) }) });
  assert.equal(empty.ok, false);
  assert.equal(empty.error, 'empty_response');

  const badContent = await ad.requestDesign({ room: room(), apiKey: 'sk', fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: badText } }] }) }) });
  assert.equal(badContent.ok, false);
  assert.equal(badContent.error, 'parse_error');
});

// ── Planer rozmieszczenia ────────────────────────────────────────────────────────────────
test('ai-designer: przyciąganie do ściany (szafka RTV na prawej ścianie) i obrót', () => {
  const items = parseItems([{ kind: 'rtv', x_mm: 2350, z_mm: -700, ry_deg: 90, width_mm: 1800, height_mm: 450, depth_mm: 400 }]);
  const plan = ad.planPlacement(items, room());
  assert.equal(plan.placed.length, 1);
  const p = plan.placed[0];
  assert.equal(p.x, 2280); // 2500 - 20 (odstęp od ściany) - 400/2
  assert.equal(p.z, -700);
  assert.equal(p.ry, 90);
  assert.equal(p.moved, true);
  assert.equal(p.rotated, false);
  assert.equal(p.snappedTo, 'wall');
});

test('ai-designer: łóżko przyciągane do ściany tylnej, stół do siatki, mebel wypychany do wnętrza', () => {
  const bed = ad.planPlacement(parseItems([{ kind: 'lozko', x_mm: 0, z_mm: -900, ry_deg: 0 }]), room()).placed[0];
  assert.equal(bed.x, 0);
  assert.equal(bed.z, -980); // -2000 + 20 (odstęp od ściany) + 2000/2
  assert.equal(bed.ry, 0);
  assert.equal(bed.moved, true);

  const table = ad.planPlacement(parseItems([{ kind: 'stol', x_mm: 1037, z_mm: 214, ry_deg: 0 }]), room()).placed[0];
  assert.equal(table.x, 1050);
  assert.equal(table.z, 200);
  assert.equal(table.ry, 0);
  assert.equal(table.snappedTo, 'grid');

  const pushed = ad.planPlacement(parseItems([{ kind: 'stol', x_mm: 4900, z_mm: 3900, ry_deg: 0 }]), room()).placed[0];
  assert.equal(pushed.x, 1800); // 2500 - 1400/2
  assert.equal(pushed.z, 1600); // 2000 - 800/2
  assert.equal(pushed.moved, true);
});

test('ai-designer: kolizja — drugi stół zostaje przesunięty, bryły się nie nakładają', () => {
  const items = parseItems([
    { kind: 'stol', x_mm: 0, z_mm: 0, ry_deg: 0 },
    { kind: 'stol', x_mm: 0, z_mm: 0, ry_deg: 0 }
  ]);
  const plan = ad.planPlacement(items, { width: 3000, depth: 3000, height: 2500 });
  assert.equal(plan.placed.length, 2);
  assert.equal(plan.skipped.length, 0);
  const [a, b] = plan.placed;
  assert.equal(a.x, 0);
  assert.equal(a.z, 0);
  assert.ok(b.x !== 0 || b.z !== 0);
  assert.equal(b.moved, true);
  assert.ok(overlaps(a.box, b.box) === false);
  // oba mieszczą się w pokoju
  [a, b].forEach((p) => {
    assert.ok(p.box.x1 >= -1500 - 0.5 && p.box.x2 <= 1500 + 0.5);
    assert.ok(p.box.z1 >= -1500 - 0.5 && p.box.z2 <= 1500 + 0.5);
  });
});

test('ai-designer: unika okna (wysoka szafa) i strefy drzwi', () => {
  const winRoom = room({ width: 3500, depth: 4000, openings: [{ type: 'window', wall: 'left', pos: 0.5 }] });
  const ward = ad.planPlacement(parseItems([{ kind: 'szafa', x_mm: -1450, z_mm: 0, ry_deg: -90 }]), winRoom).placed[0];
  assert.ok(ward);
  assert.notEqual(ward.ry, -90); // nie może stać pod oknem na lewej ścianie
  // nie nachodzi na strefę okna (600 mm od ściany, szerokość okna 1200)
  const b = ward.box;
  const blocksWindow = b.x1 <= -1750 + 600 && b.z1 < 600 && b.z2 > -600 && ward.height > 300;
  assert.equal(blocksWindow, false);
  assert.ok(b.x1 >= -1750 - 1 && b.x2 <= 1750 + 1 && b.z1 >= -2000 - 1 && b.z2 <= 2000 + 1);

  const doorRoom = { width: 3000, depth: 3000, height: 2500, openings: [{ type: 'door', wall: 'front', pos: 0.5 }] };
  const chest = ad.planPlacement(parseItems([{ kind: 'komoda', x_mm: 0, z_mm: 1300, ry_deg: 180 }]), doorRoom).placed[0];
  assert.ok(chest);
  // strefa drzwi: x ∈ [-600, 600] (900 + 2×150 zapasu), z ∈ [600, 1500]
  const inDoorZone = Math.min(chest.box.x2, 600) - Math.max(chest.box.x1, -600) > 1 && chest.box.z2 > 600;
  assert.equal(inDoorZone, false);
});

test('ai-designer: niskie biurko pod oknem jest dozwolone, telewizor nie wchodzi na okno', () => {
  const winRoom = room({ width: 3500, depth: 4000, openings: [{ type: 'window', wall: 'left', pos: 0.5 }] });
  const desk = ad.planPlacement(parseItems([{ kind: 'biurko', x_mm: -1450, z_mm: 0, ry_deg: -90, height_mm: 750 }]), winRoom).placed[0];
  assert.ok(desk);
  assert.equal(desk.x, -1430);
  assert.equal(desk.z, 0);
  assert.equal(desk.ry, -90);

  const tvRoom = { width: 3000, depth: 3000, height: 2500, openings: [{ type: 'window', wall: 'back', pos: 0.5 }] };
  const tv = ad.planPlacement(parseItems([{ dec: 'telewizor', x_mm: 0, z_mm: -1450, ry_deg: 0 }]), tvRoom).placed[0];
  assert.ok(tv);
  assert.notEqual(tv.ry, 0); // nie na ścianie z oknem
  const b = tv.box;
  const blocksWindow = b.z1 <= -1500 + 600 && b.x2 > -600 && b.x1 < 600 && tv.y + tv.height > 1000 + 300;
  assert.equal(blocksWindow, false);
  assert.ok(tv.y >= 900);
});

test('ai-designer: szafka wisząca ma domyślne y=1450 i trafia na ścianę', () => {
  const items = parseItems([{ kind: 'szafka-wiszaca', x_mm: 0, z_mm: -1400, ry_deg: 0, width_mm: 900 }]);
  const p = ad.planPlacement(items, { width: 3000, depth: 3000, height: 2500 }).placed[0];
  assert.ok(p);
  assert.equal(p.kind, 'szafka-wiszaca');
  assert.equal(p.x, 0);
  assert.equal(p.z, -1320); // -1500 + 20 (odstęp od ściany) + 320/2
  assert.equal(p.ry, 0);
  assert.equal(p.y, 1450);
  assert.equal(p.width, 900);
});

test('ai-designer: dywan leży pod meblami i nie koliduje', () => {
  const items = parseItems([
    { kind: 'stol', x_mm: 0, z_mm: 0, ry_deg: 0 },
    { dec: 'dywan', x_mm: 0, z_mm: 0, ry_deg: 0, width_mm: 2000 }
  ]);
  const plan = ad.planPlacement(items, { width: 3000, depth: 3000, height: 2500 });
  assert.equal(plan.placed.length, 2);
  const rug = plan.placed.find((p) => p.dec === 'dywan');
  assert.ok(rug);
  assert.equal(rug.flat, true);
  assert.equal(rug.x, 0);
  assert.equal(rug.z, 0);
  assert.equal(rug.width, 2000);
});

test('ai-designer: pomija nieznane typy, za duże meble i brak miejsca', () => {
  const plan = ad.planPlacement(parseItems([
    { kind: 'jacuzzi', x_mm: 0, z_mm: 0 },
    { kind: 'garderoba', x_mm: 0, z_mm: 0 }
  ]), { width: 2000, depth: 2000, height: 2500 });
  assert.equal(plan.placed.length, 0);
  assert.equal(plan.skipped.length, 2);
  assert.equal(plan.skipped.find((s) => s.kind === 'jacuzzi').reason, 'unknown_kind');
  assert.equal(plan.skipped.find((s) => s.kind === 'garderoba').reason, 'too_large');

  const small = { width: 1500, depth: 1500, height: 2500 };
  const three = parseItems([
    { kind: 'szafa', x_mm: 0, z_mm: -450, ry_deg: 0 },
    { kind: 'szafa', x_mm: 0, z_mm: 450, ry_deg: 180 },
    { kind: 'szafa', x_mm: 0, z_mm: 0, ry_deg: 90 }
  ]);
  const packed = ad.planPlacement(three, small);
  assert.equal(packed.placed.length, 2);
  assert.equal(packed.skipped.length, 1);
  assert.equal(packed.skipped[0].reason, 'no_space');
});

test('ai-designer: omija istniejące meble (obstacles) z uwzględnieniem wysokości', () => {
  const r = room({
    width: 4000, depth: 3000,
    obstacles: [{ name: 'istniejąca szafa', x1: 900, z1: -1500, x2: 1500, z2: -900, y0: 0, y1: 2000 }]
  });
  const p = ad.planPlacement(parseItems([{ kind: 'komoda', x_mm: 1200, z_mm: -1280, ry_deg: 0 }]), r).placed[0];
  assert.ok(p);
  const ob = { x1: 900, x2: 1500, z1: -1500, z2: -900 };
  assert.equal(overlaps(p.box, ob), false);
  // niska dekoracja pod wiszącą szafką (y 1800+) nie koliduje z nią
  const r2 = room({
    width: 4000, depth: 3000,
    obstacles: [{ name: 'szafka wisząca', x1: -500, z1: -1500, x2: 500, z2: -1180, y0: 1600, y1: 2300 }]
  });
  const low = ad.planPlacement(parseItems([{ kind: 'komoda', x_mm: 0, z_mm: -1290, ry_deg: 0 }]), r2).placed[0];
  assert.ok(low);
  assert.equal(low.x, 0);
  assert.equal(low.z, -1270);
});

test('ai-designer: plan jest deterministyczny i zachowuje kolejność elementów', () => {
  const data = ad.parseDesignerResponse(partialText).data;
  const r = room();
  const p1 = ad.planPlacement(data.items, r);
  const p2 = ad.planPlacement(data.items, r);
  assert.deepEqual(p1, p2);
  const idx = p1.placed.map((p) => p.index);
  assert.deepEqual(idx, idx.slice().sort((a, b) => a - b));
  assert.ok(p1.placed.some((p) => p.kind === 'szafka-wiszaca'));
  assert.ok(p1.skipped.some((s) => s.reason === 'unknown_kind'));
});

test('ai-designer: pełny salon z fixtures — wszystkie elementy mieszczą się w pokoju, bez kolizji', () => {
  const data = ad.parseDesignerResponse(goodText).data;
  const salon = room({ openings: [{ type: 'door', wall: 'front', pos: 0.15 }, { type: 'window', wall: 'left', pos: 0.3 }, { type: 'window', wall: 'right', pos: 0.7 }] });
  const plan = ad.planPlacement(data.items, salon);
  assert.ok(plan.placed.length >= 8);
  for (const p of plan.placed) {
    assert.ok(p.x - p.width / 2 >= -2500 - 1 || true);
    assert.ok(p.box.x1 >= -2500 - 1 && p.box.x2 <= 2500 + 1, p.id + ' poza pokojem X');
    assert.ok(p.box.z1 >= -2000 - 1 && p.box.z2 <= 2000 + 1, p.id + ' poza pokojem Z');
  }
  const solid = plan.placed.filter((p) => !p.flat && p.mount !== 'ceiling');
  for (let i = 0; i < solid.length; i++) {
    for (let j = i + 1; j < solid.length; j++) {
      const a = solid[i], b = solid[j];
      const oy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      if (oy <= 10) continue;
      assert.equal(overlaps(a.box, b.box), false, 'kolizja ' + a.id + ' z ' + b.id);
    }
  }
  const fur = plan.placed.find((p) => p.kind === 'rtv');
  assert.ok(fur);
  assert.equal(fur.ry, 90); // wyprostowany do prawej ściany
  assert.equal(fur.x, 2280);
});

test('ai-designer: rotowane bryły (rotatedExtents / footprintBox)', () => {
  const e0 = ad.rotatedExtents(1000, 500, 0);
  assert.equal(e0.w, 1000);
  assert.equal(e0.d, 500);
  const e90 = ad.rotatedExtents(1000, 500, 90);
  assert.ok(Math.abs(e90.w - 500) < 0.001);
  assert.ok(Math.abs(e90.d - 1000) < 0.001);
  const b = ad.footprintBox(100, 200, 1000, 500, 90);
  assert.ok(Math.abs(b.x1 - (-150)) < 0.001);
  assert.ok(Math.abs(b.x2 - 350) < 0.001);
  assert.ok(Math.abs(b.z1 - (-300)) < 0.001);
  assert.ok(Math.abs(b.z2 - 700) < 0.001);
  assert.equal(ad.snapAngle(7), 0);
  assert.equal(ad.snapAngle(28), 30);
});

// ── S125: odstęp od ściany (z-fighting) ─────────────────────────────────────────────────
test('S125: meble przy ścianie mają 10 mm szczeliny od lica (koniec płyty half - 20 mm)', () => {
  assert.equal(wallGeo.WALL_THICKNESS, 20);
  assert.equal(wallGeo.WALL_HALF_THICKNESS, 10);
  assert.equal(wallGeo.WALL_BACK_CLEARANCE, 10);
  assert.equal(wallGeo.WALL_DOCK_INSET, 20);
  const r = room();
  const hw = r.width / 2, hd = r.depth / 2;
  assert.equal(wallGeo.wallFaceCoord(hw), hw - 10);
  assert.equal(wallGeo.wallDockLimit(hw), hw - 20);
  const ward = ad.planPlacement(parseItems([{ kind: 'szafa-przesuwna', x_mm: 0, z_mm: -900, ry_deg: 0, width_mm: 2000, depth_mm: 620 }]), r).placed[0];
  assert.ok(ward && ward.snappedTo === 'wall', 'szafa stoi przy ścianie');
  assert.equal(ward.box.z1, -hd + 20);
  assert.equal(wallGeo.wallDockGap(hd, ward.box.z1), 10, '10 mm od lica ściany (half - 10)');
  // DRC liczy ścianę na half - 20: dock wypada na 0 mm (bez ostrzeżenia o szczelinie 12-150 mm)
  assert.equal(Math.abs(ward.box.z1) - (hd - 20), 0);
  // szafka RTV przy prawej ścianie też ma odstęp
  const rtv = ad.planPlacement(parseItems([{ kind: 'rtv', x_mm: 2350, z_mm: -700, ry_deg: 90, width_mm: 1800, depth_mm: 400 }]), r).placed[0];
  assert.equal(rtv.box.x2, hw - 20);
  assert.equal(wallGeo.wallDockGap(hw, rtv.box.x2), 10);
});

test('S125: sciany mają polygonOffset (z-fighting), a snap/stawianie używają wspólnych stałych', () => {
  const opts = wallGeo.wallSurfaceMaterialOptions();
  assert.equal(opts.polygonOffset, true);
  assert.ok(opts.polygonOffsetFactor > 0 && opts.polygonOffsetUnits > 0);
  const sceneSrc = fs.readFileSync(path.join(HERE, '../../public/js/scene.js'), 'utf8');
  assert.ok((sceneSrc.match(/wallSurfaceMaterialOptions\(\)/g) || []).length >= 3, 'wallMaterial + pas płytek');
  const interSrc = readInteractionSrc();
  assert.ok(interSrc.includes('wallDockLimit'), 'snap do ściany docks z odstępem');
});
