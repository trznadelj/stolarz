import { readAppSrc } from './app-src.mjs';
// S369: „AI mebel” — UI opisu (PL) -> brief z LLM (BYOK) -> plan z silnika S368 -> elementy projektu.
// Testy czystej logiki (bez DOM): request/parse/decideNextStep, plan z naprawa, mapowanie planu
// na elementy store, „Popraw” z undo, tryb bez sieci (formularz), i18n PL/EN, zrodla i limity.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as pq from '../../public/js/photo-quote.js';
import {
  createAiFurniture, requestFurniture, buildFurnitureRequest, buildBriefFromForm, planFromBrief,
  summarizePlan, mapPlanToElements, composeUserText, prefillAlcoveFromRoom, mergeAlcoveIntoBrief,
  nextSpawnX, suggestionsForErrors, suggestionKeyForError
} from '../../public/js/app-ai-furniture.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();
const SRC = read('public/js/app-ai-furniture.js');
const SW = read('public/sw.js');

const OK_BRIEF = { kind: 'cabinet', width: 800, height: 720, depth: 500, shelves: 2, doors: 2, drawers: 0 };
const okJson = JSON.stringify(OK_BRIEF);
const LLM_OPTS = { apiKey: 'test-key', baseUrl: 'https://api.example/v1', model: 'test-model' };

function fakeFetch(contentOrFn) {
  const calls = [];
  const fn = async (url, opts) => {
    const call = { url, opts, body: JSON.parse(opts.body) };
    calls.push(call);
    const content = typeof contentOrFn === 'function' ? contentOrFn(calls.length, call) : contentOrFn;
    return { ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content } }] }) };
  };
  fn.calls = calls;
  return fn;
}

function freshCtx(over) {
  resetStore(store);
  i18n.setLang('pl');
  const calls = { drc: 0, after: 0, selected: null, framed: null };
  const ctx = Object.assign({
    getRoom: () => ({ width: 3000, height: 2500, depth: 4000 }),
    getSlope: () => ({ drop: 0, angle: 30 }),
    runDRC: () => { calls.drc++; return [{ kind: 'warning', code: 'w1' }]; },
    afterStateChange: () => { calls.after++; },
    setSelected: (id) => { calls.selected = id; },
    frameElements: (ids) => { calls.framed = ids; }
  }, over || {});
  return { ctx, calls };
}

test('S369: requestFurniture — build/ask/error z decideNextStep i czystym promptem S368', async () => {
  const f1 = fakeFetch(okJson);
  const r1 = await requestFurniture(Object.assign({ userText: 'szafka 800x720x500, 2 półki, 2 drzwi', fetchImpl: f1 }, LLM_OPTS));
  assert.equal(r1.ok, true);
  assert.equal(r1.step.action, 'build');
  assert.equal(r1.step.brief.width, 800);
  assert.equal(r1.step.brief.shelves, 2);
  assert.equal(f1.calls.length, 1);
  assert.match(f1.calls[0].url, /\/chat\/completions$/);
  assert.equal(f1.calls[0].opts.headers.Authorization, 'Bearer test-key');
  assert.equal(f1.calls[0].body.model, 'test-model');
  assert.ok(f1.calls[0].body.messages[0].content.includes('szafka 800x720x500'), 'opis w prompcie systemowym');
  assert.ok(f1.calls[0].body.messages[0].content.includes('"questions"'), 'schemat briefu w prompcie');

  const askJson = JSON.stringify({ kind: 'cabinet', width: null, height: 720, depth: 500 });
  const r2 = await requestFurniture(Object.assign({ userText: 'szafka niska', fetchImpl: fakeFetch(askJson) }, LLM_OPTS));
  assert.equal(r2.ok, true);
  assert.equal(r2.step.action, 'ask');
  assert.ok(r2.step.questions.some((q) => /szeroko[śs][ćc]/i.test(q)), 'pytanie o szerokosc');

  const r3 = await requestFurniture(Object.assign({ userText: 'cokolwiek', fetchImpl: fakeFetch('to nie JSON') }, LLM_OPTS));
  assert.equal(r3.ok, true);
  assert.equal(r3.step.action, 'error');
  assert.equal(r3.step.error, 'parse_error');

  const noKey = await requestFurniture({ userText: 'x', apiKey: '' });
  assert.equal(noKey.ok, false); assert.equal(noKey.error, 'no_api_key');

  const req = buildFurnitureRequest({ userText: 'szafka', apiKey: 'k', baseUrl: 'https://api.deepseek.com/', model: '', alcove: { width: 900, height: 2400, depth: 600, slopeDeg: 20 } });
  assert.match(req.url, /^https:\/\/api\.deepseek\.com\/chat\/completions$/);
  assert.equal(req.body.model, 'deepseek-flash');
  assert.ok(req.body.messages[0].content.includes('ZNANA WNEKA'));
  const reqEn = buildFurnitureRequest({ userText: 'cabinet', apiKey: 'k', lang: 'en' });
  assert.ok(reqEn.body.messages[0].content.includes('JSON SCHEMA'));
});

test('S369: planFromBrief — budowa, naprawa do wnęki (petle) i podsumowanie podglądu', () => {
  const ok = planFromBrief(OK_BRIEF);
  assert.equal(ok.ok, true, ok.errors.map((e) => e.msg).join(' | '));
  assert.equal(ok.brief.width, 800);
  assert.equal(ok.fixes.length, 0);
  assert.ok(ok.plan.elements.length > 4);

  // Mebel 800 w wnece 700 -> naprawa zmniejsza szerokosc do 690 (luz 10 mm) i przebudowuje plan.
  const rep = planFromBrief({ width: 800, height: 720, depth: 500, shelves: 1, doors: 2, alcove: { width: 700, height: 1000, depth: 600 } });
  assert.equal(rep.ok, true, rep.errors.map((e) => e.msg).join(' | '));
  assert.equal(rep.brief.width, 690);
  assert.equal(rep.plan.params.width, 690);
  assert.ok(rep.fixes.some((f) => f.code === 'alcove_width'), 'fix alcove_width');
  assert.ok(rep.loops >= 1 && rep.loops <= 2);

  // Brak wymiarow -> bledy i pusty plan (bez wyjatku).
  const bad = planFromBrief({});
  assert.equal(bad.ok, false);
  assert.equal(bad.plan, null);
  assert.ok(bad.errors.some((e) => e.code === 'missing_width'));
  assert.ok(suggestionsForErrors(bad.errors).some((s) => s.key === 'aiF.suggest.missing'));

  const s = summarizePlan(ok.plan, ok.brief, 'pl');
  assert.equal(s.width, 800); assert.equal(s.height, 720); assert.equal(s.depth, 500);
  assert.equal(s.shelves, 2); assert.equal(s.doors, 2); assert.equal(s.drawers, 0);
  assert.equal(s.hinges, 4); assert.equal(s.slides, 0); assert.equal(s.shelfPins, 8);
  assert.equal(s.hasBack, true); assert.equal(s.backPanels, 1);
  assert.equal(s.minWidth, undefined);

  // Komoda: szuflady + prowadnice w podsumowaniu.
  const komoda = planFromBrief({ kind: 'drawer-unit', width: 600, height: 720, depth: 500 });
  assert.equal(komoda.ok, true, komoda.errors.map((e) => e.msg).join(' | '));
  const sk = summarizePlan(komoda.plan, komoda.brief, 'pl');
  assert.equal(sk.drawers, 3); assert.equal(sk.slides, 6); assert.equal(sk.doors, 0);
});

test('S369: mapPlanToElements — panele, drzwi, szuflady w formacie store (stub, bez DOM)', () => {
  resetStore(store); i18n.setLang('pl');
  const mat = store.state.materials[0].id;
  const plan = planFromBrief(OK_BRIEF).plan;
  const els = mapPlanToElements(plan, { lang: 'pl', materialId: mat });
  assert.equal(els.length, plan.elements.length, 'kazdy element planu ma odpowiednik w store');
  const byName = (n) => els.find((e) => e.name === n);
  const sideL = byName('Bok lewy');
  assert.ok(sideL && sideL.type === 'panel');
  assert.equal(sideL.width, 500); assert.equal(sideL.height, 720); assert.equal(sideL.thickness, 18);
  assert.equal(sideL.transform.ry, Math.PI / 2);
  assert.equal(sideL.materialId, mat);
  const shelf = byName('Półka 1');
  assert.ok(shelf && shelf.isShelf === true && shelf.width === 764);
  assert.equal(shelf.edgeBanding.left, false); assert.equal(shelf.edgeBanding.top, true);
  const back = byName('Plecy (HDF 4)');
  assert.ok(back && back.isBackHdf === true && back.thickness === 4 && back.materialId === 'm-hdf4');
  const doorL = byName('Drzwi lewe');
  assert.ok(doorL && doorL.type === 'door' && doorL.hingeSide === 'left');
  assert.equal(doorL.transform.z, 259);
  assert.equal(doorL.hingeCount, plan.elements.find((e) => e.key === 'door_left').hingeCount);
  assert.equal(doorL.handle, true);

  // Nazwy EN
  const ens = mapPlanToElements(plan, { lang: 'en', materialId: mat });
  assert.ok(ens.some((e) => e.name === 'Left side'));
  assert.ok(ens.some((e) => e.name === 'Shelf 1'));

  // Szuflady: z=0 w store to plaszczyzna frontu (D/2), openingWidth = swiatlo korpusu, dimsV=2.
  const dp = planFromBrief({ kind: 'drawer-unit', width: 600, height: 720, depth: 500 }).plan;
  const dels = mapPlanToElements(dp, { lang: 'pl', materialId: mat });
  const dr = dels.find((e) => e.type === 'drawer');
  assert.ok(dr, 'szuflada w mapowaniu');
  assert.equal(dr.dimsV, 2);
  assert.equal(dr.width, 596);
  assert.equal(dr.openingWidth, 564);
  assert.equal(dr.frontThickness, 18);
  assert.equal(dr.transform.z, 250);
  assert.equal(dr.runner, 'lm-rolkowa');
  assert.ok(dr.depth >= 50);
  // mapa nie dodaje elementow do store
  assert.equal(store.state.elements.length, 0);

  // Kolejne meble nie nakladaja sie: spawn X obok istniejacego.
  assert.equal(nextSpawnX([], 600), 0);
  const p = store.newPanel({ width: 800, height: 400, thickness: 18, transform: { x: 0, y: 200, z: 0, rx: 0, ry: 0, rz: 0 } });
  assert.equal(nextSpawnX([p], 600), 400 + 100 + 300);
});

test('S369: tryb bez sieci — brief z formularza, wnęka z pokoju, scalanie wnęki', () => {
  const raw = buildBriefFromForm({ kind: 'wardrobe', width: '1000', height: '2200', depth: '600', shelves: '4', doors: '2', drawers: '0', plinth: '80', hasBack: true, alcoveWidth: '1100', alcoveHeight: '2400', alcoveDepth: '650', slopeDeg: '15' });
  assert.equal(raw.kind, 'wardrobe'); assert.equal(raw.width, 1000); assert.equal(raw.height, 2200); assert.equal(raw.depth, 600);
  assert.equal(raw.shelves, 4); assert.equal(raw.doors, 2); assert.equal(raw.plinth, 80); assert.equal(raw.hasBack, true);
  assert.deepEqual(raw.alcove, { width: 1100, height: 2400, depth: 650, slopeDeg: 15 });
  const p = planFromBrief(raw);
  assert.equal(p.ok, true, p.errors.map((e) => e.msg).join(' | '));
  assert.equal(p.brief.kind, 'wardrobe');

  const empty = buildBriefFromForm({ width: '', height: '720', depth: '500' });
  assert.equal(empty.width, null);
  assert.equal(empty.shelves, null);
  assert.ok(!('alcove' in empty));

  const pv = prefillAlcoveFromRoom({ width: 3000, height: 2500, depth: 4000 }, { drop: 600, angle: 32 });
  assert.deepEqual(pv, { width: 3000, height: 2500, depth: null, slopeDeg: 32 });
  assert.deepEqual(prefillAlcoveFromRoom(null, null), { width: null, height: null, depth: null, slopeDeg: null });

  const merged = mergeAlcoveIntoBrief({ width: 800, height: 720, depth: 500 }, { width: '700', height: null, depth: null, slopeDeg: null });
  assert.deepEqual(merged.alcove, { width: '700', slopeDeg: 0 });
  const merged2 = mergeAlcoveIntoBrief({ width: 800, height: 720, depth: 500, alcove: { width: 900, height: 2000, depth: 600, slopeDeg: 10 } }, { width: null, height: null, depth: null, slopeDeg: null });
  assert.equal(merged2.alcove.width, 900);

  assert.equal(suggestionKeyForError({ code: 'missing_width' }), 'aiF.suggest.missing');
  assert.equal(suggestionKeyForError({ code: 'width_range' }), 'aiF.suggest.range');
  assert.equal(suggestionKeyForError({ code: 'door_hits_wall' }), 'aiF.suggest.doorWall');
  assert.equal(suggestionKeyForError({ code: 'cokolwiek' }), null);
});

test('S369: sesja LLM — ask -> odpowiedź, build -> Zbuduj (grupa, zaznaczenie, DRC)', async () => {
  const { ctx, calls } = freshCtx();
  const af = createAiFurniture(ctx);
  const askJson = JSON.stringify({ kind: 'cabinet', width: null, height: 720, depth: 500 });
  const fetchImpl = fakeFetch((n) => (n === 1 ? askJson : okJson));
  const opts = Object.assign({ fetchImpl }, LLM_OPTS);

  const r1 = await af.describe('szafka do przedpokoju', opts);
  assert.equal(r1.ok, true);
  assert.equal(r1.action, 'ask');
  assert.equal(af.getState().stage, 'ask');
  assert.ok(r1.questions.some((q) => /szeroko[śs][ćc]/i.test(q)));

  const r2 = await af.answer('800', opts);
  assert.equal(r2.ok, true);
  assert.equal(r2.action, 'build');
  assert.equal(af.getState().stage, 'preview');
  assert.equal(af.getState().brief.width, 800);
  const sys2 = fetchImpl.calls[1].body.messages[0].content;
  assert.ok(sys2.includes('szafka do przedpokoju'), 'kontekst oryginalnego opisu');
  assert.ok(sys2.includes('800'), 'odpowiedz uzytkownika w promptcie');
  assert.ok(sys2.includes('Odpowiedzi:'), 'sekcja odpowiedzi');

  const sum = af.summarize();
  assert.equal(sum.width, 800); assert.equal(sum.shelves, 2); assert.equal(sum.doors, 2); assert.equal(sum.hinges, 4);

  const built = af.applyPreview();
  assert.equal(built.ok, true);
  assert.equal(built.count, af.getState().plan.elements.length);
  assert.ok(built.gid);
  assert.equal(store.state.groups.length, 1);
  assert.equal(store.state.groups[0].id, built.gid);
  assert.equal(store.state.groups[0].memberIds.length, built.count);
  assert.equal(store.state.elements.length, built.count);
  assert.ok(store.state.elements.every((e) => e.groupId === built.gid));
  assert.equal(built.drc.warnings, 1); assert.equal(built.drc.errors, 0); assert.equal(built.drc.total, 1);
  assert.equal(calls.drc, 1); assert.equal(calls.after, 1);
  assert.ok(calls.selected); assert.equal(store.selectedId, calls.selected);
  assert.equal(calls.framed.length, built.count);
  assert.equal(af.getState().stage, 'built');
  assert.ok(store.state.elements.some((e) => e.name === 'Wierzch' && e.width === 764));
});

test('S369: „Popraw” — brief w kontekście, przebudowa z undo (pushUndo) i ta sama grupa', async () => {
  const { ctx, calls } = freshCtx({ runDRC: () => [] });
  const af = createAiFurniture(ctx);
  const f1 = fakeFetch(okJson);
  const opts1 = Object.assign({ fetchImpl: f1 }, LLM_OPTS);
  assert.equal((await af.describe('szafka 800x720x500 z 2 półkami i 2 drzwiami', opts1)).action, 'build');
  const first = af.applyPreview();
  assert.equal(first.ok, true);
  const gid = first.gid;
  const top1 = store.state.elements.find((e) => e.name === 'Wierzch');
  assert.equal(top1.width, 764);
  assert.equal(store.undoStack.length, 1);

  const fixBrief = Object.assign({}, OK_BRIEF, { width: 780 });
  const f2 = fakeFetch(JSON.stringify(fixBrief));
  const opts2 = Object.assign({ fetchImpl: f2 }, LLM_OPTS);
  const rf = await af.fix('zmniejsz szerokość do 780', opts2);
  assert.equal(rf.ok, true);
  assert.equal(rf.action, 'build');
  assert.equal(rf.applied, true, 'po zbudowanym meblu poprawa od razu przebudowuje');
  assert.equal(rf.result.replaced, true);
  assert.equal(rf.result.gid, gid, 'ta sama grupa');
  assert.equal(af.getState().brief.width, 780);

  const sysFix = f2.calls[0].body.messages[0].content;
  assert.ok(sysFix.includes('Aktualny brief (JSON):'), 'dotychczasowy brief w promptcie');
  assert.ok(sysFix.includes('"width":800'), 'poprzednia szerokosc w briefie');
  assert.ok(sysFix.includes('Poprawka: zmniejsz szerokość do 780'), 'tresc poprawki');

  assert.equal(store.state.groups.length, 1);
  assert.equal(store.state.groups[0].id, gid);
  assert.equal(store.state.elements.length, first.count, 'stare elementy zastapione nowymi');
  assert.equal(store.state.elements.filter((e) => e.groupId === gid).length, first.count);
  const top2 = store.state.elements.find((e) => e.name === 'Wierzch');
  assert.equal(top2.width, 744);
  assert.equal(calls.after, 2);
  assert.equal(store.undoStack.length, 2);

  // Cofnij przywraca poprzednia szerokosc 800.
  store.undo();
  assert.equal(store.state.groups.length, 1);
  assert.equal(store.state.elements.find((e) => e.name === 'Wierzch').width, 764);
});

test('S369: brak klucza -> czytelny blad i formularz bez sieci (deterministycznie)', async () => {
  const { ctx } = freshCtx();
  const af = createAiFurniture(ctx);
  let fetched = 0;
  const noFetch = async () => { fetched++; throw new Error('nie powinno byc sieci'); };
  const r = await af.describe('szafka', { apiKey: '', fetchImpl: noFetch });
  assert.equal(r.ok, false); assert.equal(r.error, 'no_api_key');
  assert.equal(af.getState().offline, true);
  assert.equal(fetched, 0, 'bez klucza nie ma wywolania sieci');

  // Formularz: szafka 800x720x500, 1 polka, 2 drzwi.
  const rb = af.buildFromForm({ kind: 'cabinet', width: '800', height: '720', depth: '500', shelves: '1', doors: '2', drawers: '0' });
  assert.equal(rb.ok, true); assert.equal(rb.action, 'build'); assert.equal(rb.applied, false);
  assert.equal(af.getState().stage, 'preview');
  assert.equal(af.getState().brief.width, 800);
  assert.equal(af.getState().plan.params.shelves, 1);
  const built = af.applyPreview();
  assert.equal(built.ok, true);
  assert.equal(store.state.groups.length, 1);
  assert.equal(store.state.elements.length, built.count);

  // Edycja formularza po zbudowaniu = przebudowa z undo (ta sama grupa).
  const rb2 = af.buildFromForm({ kind: 'cabinet', width: '800', height: '720', depth: '500', shelves: '1', doors: '2', drawers: '0' }, { alcove: { width: '790', height: '1000', depth: '600' } });
  // szerokosc 800 > wnęka 790 - 10 = 780 -> silnik naprawia do 780
  assert.equal(rb2.ok, true); assert.equal(rb2.applied, true);
  assert.equal(af.getState().brief.width, 780);
  assert.ok(rb2.fixes.some((f) => f.code === 'alcove_width'));
  assert.equal(store.state.groups.length, 1);
  assert.equal(store.undoStack.length, 2);

  // Blad formularza: brak wymiarow -> komunikaty + sugestie.
  af.reset();
  const bad = af.buildFromForm({ width: '', height: '720', depth: '500' });
  assert.equal(bad.ok, true); assert.equal(bad.action, 'error');
  assert.equal(af.getState().stage, 'error');
  assert.ok(bad.errors.some((e) => e.code === 'missing_width'));
  assert.ok(bad.suggestions.some((s) => s.key === 'aiF.suggest.missing'));
});

test('S369: composeUserText — kontekst rozmowy (brief, odpowiedzi, poprawka)', () => {
  const txt = composeUserText({ text: 'szafka', brief: OK_BRIEF, answers: [{ q: 'Jaka szerokość?', a: '800' }], fix: 'dodaj szufladę' });
  assert.ok(txt.includes('szafka'));
  assert.ok(txt.includes('Aktualny brief (JSON):'));
  assert.ok(txt.includes('"width":800'));
  assert.ok(txt.includes('Odpowiedzi:'));
  assert.ok(txt.includes('Pytanie: Jaka szerokość? — odpowiedź: 800'));
  assert.ok(txt.includes('Poprawka: dodaj szufladę'));
  const en = composeUserText({ text: 'cabinet', brief: OK_BRIEF, answers: [{ q: 'q', a: 'a' }], fix: 'add drawer', lang: 'en' });
  assert.ok(en.includes('Current brief (JSON):'));
  assert.ok(en.includes('Answers:'));
  assert.ok(en.includes('Correction: add drawer'));
});

test('S369: UI — dialog otwiera sie, prefill wnęki z pokoju, opis->podglad->Zbuduj, brak klucza->formularz', async () => {
  resetStore(store); i18n.setLang('pl');
  localStorage.clear();
  pq.clearApiKey();
  const prevDoc = globalThis.document;
  const ids = [
    'overlay-ai-furniture', 'aif-prompt', 'aif-alc-w', 'aif-alc-h', 'aif-alc-d', 'aif-alc-slope', 'aif-alcove-info',
    'aif-describe', 'aif-settings-link', 'aif-form-toggle', 'aif-status', 'aif-advanced',
    'aif-api-preset', 'aif-api-base', 'aif-api-model', 'aif-api-key', 'aif-api-save', 'aif-api-clear', 'aif-api-status', 'aif-model-list',
    'aif-form', 'aif-kind', 'aif-f-w', 'aif-f-h', 'aif-f-d', 'aif-f-shelves', 'aif-f-doors', 'aif-f-drawers', 'aif-f-plinth', 'aif-f-back', 'aif-form-build',
    'aif-questions', 'aif-questions-list', 'aif-answer', 'aif-answer-send',
    'aif-errors', 'aif-errors-list', 'aif-suggestions',
    'aif-preview', 'aif-preview-body', 'aif-build', 'aif-cancel-preview', 'aif-fix', 'aif-fix-send', 'aif-result'
  ];
  const mkEl = (id) => {
    const cls = new Set(id === 'overlay-ai-furniture' || id === 'aif-form' || id === 'aif-questions' || id === 'aif-errors' || id === 'aif-preview' || id === 'aif-build' || id === 'aif-cancel-preview' ? ['hidden'] : []);
    const listeners = {};
    return {
      id, value: '', innerHTML: '', textContent: '', disabled: false, checked: id === 'aif-f-back', open: false, className: '',
      classList: {
        add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c),
        toggle: (c, on) => { if (on === undefined) { if (cls.has(c)) cls.delete(c); else cls.add(c); } else if (on) cls.add(c); else cls.delete(c); }
      },
      addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
      focus() {}, select() {}, _listeners: listeners
    };
  };
  const els = {};
  ids.forEach((id) => { els[id] = mkEl(id); });
  const docStub = Object.assign({}, prevDoc, { getElementById: (id) => els[id] || null });
  globalThis.document = docStub;
  try {
    const fetchImpl = fakeFetch(okJson);
    const ctx = { getRoom: () => ({ width: 3000, height: 2500, depth: 4000 }), getSlope: () => ({ drop: 0, angle: 30 }), runDRC: () => [], fetchImpl };
    const af = createAiFurniture(ctx);
    const ov = af.open();
    assert.equal(ov, els['overlay-ai-furniture']);
    assert.equal(els['overlay-ai-furniture'].classList.contains('hidden'), false, 'dialog widoczny');
    assert.equal(els['aif-f-w'].value, '800', 'domyslna szerokosc formularza');
    assert.equal(els['aif-alc-w'].value, '3000', 'prefill wnęki z pokoju (szerokosc)');
    assert.equal(els['aif-alc-h'].value, '2500', 'prefill wnęki z pokoju (wysokosc)');
    assert.equal(els['aif-form'].classList.contains('hidden'), false, 'S404: formularz briefu widoczny na start');

    els['aif-api-key'].value = 'ui-key';
    els['aif-prompt'].value = 'szafka 800x720x500, 2 półki, 2 drzwi';
    await els['aif-describe'].onclick();
    assert.equal(af.getState().stage, 'preview');
    assert.equal(els['aif-preview'].classList.contains('hidden'), false, 'karta podgladu widoczna');
    assert.ok(els['aif-preview-body'].innerHTML.includes('800'), 'podglad ma wymiary');
    assert.ok(els['aif-preview-body'].innerHTML.includes('Półki: 2'), 'podglad ma polki');
    assert.equal(els['aif-status'].className.includes('pq-status-info'), true);

    els['aif-build'].onclick();
    assert.equal(store.state.groups.length, 1, 'mebel dodany jako grupa');
    assert.ok(els['aif-status'].textContent.includes('Dodano mebel'), 'status po dodaniu');
    assert.ok(els['aif-result'].innerHTML.includes('DRC: 0 błędów'), 'wynik DRC w podgladzie');
    assert.equal(els['aif-build'].classList.contains('hidden'), true, 'po zbudowanie przycisk Zbuduj ukryty');

    // Brak klucza -> komunikat + formularz bez sieci.
    localStorage.clear(); pq.clearApiKey();
    resetStore(store);
    const af2 = createAiFurniture({ getRoom: () => ({ width: 3000, height: 2500, depth: 4000 }), runDRC: () => [] });
    af2.open();
    els['aif-api-key'].value = '';
    els['aif-prompt'].value = 'szafka';
    assert.equal(els['aif-describe'].textContent, 'Zbuduj z formularza', 'S411: CTA bez klucza mówi Zbuduj z formularza');
    await els['aif-describe'].onclick();
    assert.equal(af2.getState().stage, 'preview', 'S411: bez klucza CTA od razu buduje z formularza');
    assert.equal(els['aif-form'].classList.contains('hidden'), false, 'formularz widoczny');

    els['aif-f-w'].value = '600'; els['aif-f-h'].value = '720'; els['aif-f-d'].value = '400';
    els['aif-f-shelves'].value = '0'; els['aif-f-doors'].value = '1'; els['aif-f-drawers'].value = '0';
    els['aif-form-build'].onclick();
    assert.equal(af2.getState().stage, 'preview');
    assert.equal(af2.getState().brief.width, 600);
    assert.equal(els['aif-preview'].classList.contains('hidden'), false);
    els['aif-build'].onclick();
    assert.equal(store.state.groups.length, 1, 'formularz bez sieci tez buduje mebel');
  } finally {
    globalThis.document = prevDoc;
    localStorage.clear();
  }
});

test('S369: i18n PL/EN parytet, wejscie w Szablonach/Kreatorach, zrodla, limity linii, sw.js', () => {
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  const keys = ['aiF.creator', 'aiF.creatorDesc', 'aiF.title', 'aiF.intro', 'aiF.describe', 'aiF.build', 'aiF.fixSend', 'aiF.formBuild', 'aiF.needKey', 'aiF.drcOk', 'aiF.suggest.missing', 'aiF.kind.cabinet'];
  keys.forEach((k) => {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k, 'PL: ' + k);
    assert.ok(en && en !== k, 'EN: ' + k);
    assert.notEqual(pl, en, 'PL/EN rozne: ' + k);
  });
  // Wszystkie klucze aiF.* uzyte w module i HTML istnieja w obu jezykach.
  const used = new Set();
  const scan = (txt) => { (txt.match(/['"]aiF\.[A-Za-z0-9_.-]+/g) || []).forEach((s) => used.add(s.slice(1))); };
  scan(SRC); scan(HTML);
  assert.ok(used.size > 40, 'klucze aiF w module/HTML (' + used.size + ')');
  used.forEach((k) => {
    if (/\.$/.test(k)) return;
    assert.ok(i18n.tIn(k, 'pl') !== k, 'brak PL dla ' + k);
    assert.ok(i18n.tIn(k, 'en') !== k, 'brak EN dla ' + k);
  });

  // „AI mebel” nie jest podstawowym komponentem w Dodaj — wejscie w Szablonach (Kreatory).
  const secStart = HTML.indexOf('id="sec-elements"');
  const secEnd = HTML.indexOf('id="sec-hardware"');
  assert.ok(secStart > 0 && secEnd > secStart);
  const dodaj = HTML.slice(secStart, secEnd);
  assert.doesNotMatch(dodaj, /ai-furniture/, 'Dodaj nie ma AI mebel');
  const ovStart = HTML.indexOf('id="overlay-templates"');
  const ovEnd = HTML.indexOf('id="overlay-library"');
  const tpl = HTML.slice(ovStart, ovEnd);
  const btnIdx = tpl.indexOf('id="btn-ai-furniture"');
  assert.ok(btnIdx > 0, 'przycisk btn-ai-furniture w Szablonach');
  assert.ok(btnIdx > tpl.indexOf('id="tpl-creators-title"') && btnIdx < tpl.indexOf('id="templates-grid"'), 'kafelek w sekcji Kreatory');
  const btn = tpl.slice(btnIdx - 60, tpl.indexOf('</button>', btnIdx) + 9);
  assert.match(btn, /creator-card/);
  assert.match(btn, /data-tpl-ai-furniture/);
  assert.match(btn, /data-i18n="aiF\.creator"/);
  assert.match(btn, /data-i18n="aiF\.creatorDesc"/);
  assert.ok(btn.includes('✨'));

  // Dialog i wymagane pola.
  assert.ok(HTML.includes('id="overlay-ai-furniture"'));
  for (const id of ['aif-prompt', 'aif-alc-w', 'aif-alc-h', 'aif-alc-d', 'aif-alc-slope', 'aif-describe', 'aif-form', 'aif-kind', 'aif-f-w', 'aif-f-h', 'aif-f-d', 'aif-f-shelves', 'aif-f-doors', 'aif-f-drawers', 'aif-form-build', 'aif-questions', 'aif-answer', 'aif-preview', 'aif-build', 'aif-cancel-preview', 'aif-fix', 'aif-fix-send', 'aif-status', 'aif-api-key', 'aif-advanced']) {
    assert.ok(HTML.includes('id="' + id + '"'), 'dialog: pole ' + id);
  }
  assert.ok(HTML.includes('data-close="overlay-ai-furniture"'), 'zamkniecie dialogu');

  // app.js — import, instancja, binding przycisku, limity linii.
  assert.match(APP, /import \{ createAiFurniture \} from '\.\/js\/app-ai-furniture\.js'/, 'import modulu');
  assert.match(APP, /const aiFurniture = createAiFurniture\(\{/, 'instancja fabryki');
  assert.match(APP, /const btnAiFurniture = \$\(\'btn-ai-furniture\'\)/, 'binding przycisku');
  assert.match(APP, /aiFurniture\.open\(\)/, 'otwiera dialog');
  assert.ok(APP.split(/\r?\n/).length < 5400, 'app.js < 5400 linii (jest ' + APP.split(/\r?\n/).length + ')');
  const sceneLines = read('public/js/scene.js').split(/\r?\n/).length;
  assert.ok(sceneLines < 5450, 'scene.js < 5450 linii (jest ' + sceneLines + ')');
  assert.ok(SW.includes('./js/app-ai-furniture.js') || SW.includes('js/app-ai-furniture.js'), 'sw.js precache modulu');
  assert.ok(SW.includes('js/ai-furniture.js'), 'sw.js ma tez silnik S368');

  // Czysty modul: reuse silnika S368 i klienta BYOK, bez three.js.
  assert.match(SRC, /from '\.\/ai-furniture\.js'/);
  assert.match(SRC, /from '\.\/ai-http\.js'/);
  assert.match(SRC, /from '\.\/photo-quote\.js'/);
  assert.match(SRC, /from '\.\/ai-settings-ui\.js'/);
  assert.doesNotMatch(SRC, /from 'three'/);
  ['decideNextStep', 'buildFurniturePrompt', 'parseFurnitureResponse', 'normalizeFurnitureBrief', 'buildFurniturePlan', 'validateFurniturePlan', 'repairFurniturePlan'].forEach((fn) => {
    assert.ok(SRC.includes(fn), 'uzywa ' + fn);
  });
  assert.match(SRC, /createAiFurniture/);
  // Ustawienia AI przez wspolny panel (te same storage keys co photo-quote).
  assert.match(SRC, /createAiSettingsUI/);
  assert.match(SRC, /pq\.saveSettings/);
});
