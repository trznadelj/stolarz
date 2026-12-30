import test from 'node:test';
import assert from 'node:assert/strict';
import * as nlp from '../../public/js/nlp.js';

test('parse: polskie polecenia → intencje move_to/rotate/select/focus', () => {
  assert.deepEqual(nlp.parse('przestaw szafkę pod okno'), { intent: 'move_to', target: 'szafka', landmark: 'pod_oknem' });
  assert.deepEqual(nlp.parse('ustaw szafkę przy prawej ścianie'), { intent: 'move_to', target: 'szafka', landmark: 'prawa_sciana' });
  assert.deepEqual(nlp.parse('przestaw stół pod okno'), { intent: 'move_to', target: 'stol', landmark: 'pod_oknem' });
  assert.deepEqual(nlp.parse('obróć szafkę o 90 stopni'), { intent: 'rotate', axis: 'y', deg: 90, target: 'szafka' });
  const przy = nlp.parse('postaw szafkę przy lodówce');
  assert.equal(przy.intent, 'move_to');
  assert.equal(przy.landmark, 'przy');
  assert.equal(przy.target, 'szafka');
  assert.match(przy.anchor, /lodow/);
  const rog = nlp.parse('ustaw szafkę w lewym przednim rogu');
  assert.equal(rog.intent, 'move_to');
  assert.equal(rog.landmark, 'rog');
  assert.equal(rog.corner, 'lewy_przod');
  assert.deepEqual(nlp.parse('zaznacz szafkę'), { intent: 'select', target: 'szafka' });
  assert.deepEqual(nlp.parse('pokaż stół'), { intent: 'focus', target: 'stol' });
  assert.deepEqual(nlp.parse('przesuń o 20 cm w lewo'), { intent: 'move', dx: -200, dy: 0, dz: 0 });
  assert.deepEqual(nlp.parse('dodaj szafkę 80x220x60'), { intent: 'add_template', kind: 'szafka', params: { width: 800, height: 2200, depth: 600 } });
  assert.deepEqual(nlp.parse('obróć o 90'), { intent: 'rotate', axis: 'y', deg: 90 });
});

test('validateIntent: normalizuje i odrzuca błędne intencje', () => {
  assert.deepEqual(
    nlp.validateIntent({ intent: 'move_to', target: 'szafka', landmark: 'pod oknem' }),
    { intent: 'move_to', landmark: 'pod_oknem', target: 'szafka' }
  );
  assert.equal(nlp.validateIntent({ intent: 'move_to', landmark: 'przy' }), null);
  assert.deepEqual(
    nlp.validateIntent({ intent: 'move_to', target: 'szafka', landmark: 'przy', anchor: 'lodowka' }),
    { intent: 'move_to', landmark: 'przy', target: 'szafka', anchor: 'lodowka' }
  );
  assert.equal(nlp.validateIntent({ intent: 'move_to', landmark: 'gdzieś' }), null);
  assert.equal(nlp.validateIntent({ intent: 'move_to', landmark: 'rog', corner: 'narożnik' }), null);
  assert.deepEqual(
    nlp.validateIntent({ intent: 'move_to', landmark: 'rog', corner: 'prawy tyl' }),
    { intent: 'move_to', landmark: 'rog', corner: 'prawy_tyl' }
  );
  assert.deepEqual(nlp.validateIntent({ intent: 'rotate', target: 'szafka', axis: 'y', deg: '90' }), { intent: 'rotate', axis: 'y', deg: 90, target: 'szafka' });
  assert.deepEqual(nlp.validateIntent({ intent: 'rotate' }), { intent: 'rotate', axis: 'y', deg: 90 });
  assert.equal(nlp.validateIntent({ intent: 'select' }), null);
  assert.deepEqual(nlp.validateIntent({ intent: 'select', target: 'stol' }), { intent: 'select', target: 'stol' });
  assert.deepEqual(nlp.validateIntent({ intent: 'focus' }), { intent: 'focus' });
  assert.equal(nlp.validateIntent({ intent: 'move' }), null);
  assert.deepEqual(nlp.validateIntent({ intent: 'move', dx: '20', dz: -5 }), { intent: 'move', dx: 20, dy: 0, dz: -5 });
  assert.deepEqual(
    nlp.validateIntent({ intent: 'add_template', kind: 'szafka', params: { width: '800', height: 2200, depth: 600, junk: 'x' } }),
    { intent: 'add_template', kind: 'szafka', params: { width: 800, height: 2200, depth: 600 } }
  );
  assert.equal(nlp.validateIntent({ intent: 'add_template', kind: '' }), null);
  assert.deepEqual(nlp.validateIntent({ intent: 'room', w: 4000, d: 3000 }), { intent: 'room', w: 4000, h: 2500, d: 3000 });
  assert.deepEqual(nlp.validateIntent({ intent: 'unknown' }), { intent: 'unknown' });
  assert.equal(nlp.validateIntent(null), null);
  assert.equal(nlp.validateIntent('{"intent":"help"}'), null);
});

test('buildSystemPrompt zawiera nowy kontrakt i zakaz liczenia geometrii', () => {
  const p = nlp.buildSystemPrompt();
  assert.match(p, /JSON only/);
  assert.match(p, /Never calculate/);
  assert.match(p, /move_to/);
  assert.match(p, /pod_oknem/);
  assert.match(p, /przestaw szafkę pod okno/);
  assert.match(p, /rotate/);
  assert.match(p, /select/);
});

test('toCommands mapuje intencje na komendy (select/turn/focus/move_to z resolverem)', () => {
  assert.deepEqual(nlp.toCommands({ intent: 'select', target: 'szafka' }), ['select szafka']);
  assert.deepEqual(nlp.toCommands({ intent: 'rotate', target: 'szafka', axis: 'y', deg: 90 }), ['select szafka', 'turn y 90']);
  assert.deepEqual(nlp.toCommands({ intent: 'focus', target: 'stol' }), ['select stol', 'focus']);
  assert.deepEqual(nlp.toCommands({ intent: 'move_to', target: 'szafka', landmark: 'pod_oknem' }), []);
  assert.deepEqual(
    nlp.toCommands({ intent: 'move_to', target: 'szafka', landmark: 'pod_oknem' }, { resolveMoveTo: () => ({ commands: ['select szafka', 'move 0 0 100'] }) }),
    ['select szafka', 'move 0 0 100']
  );
});

test('interpretDetailed: reguły mają pierwszeństwo przed providerem', async () => {
  let called = 0;
  nlp.registerProvider('mock-rules', async () => { called++; return '{"intent":"help"}'; });
  const prev = nlp.getProvider();
  nlp.setProvider('mock-rules');
  try {
    const r = await nlp.interpretDetailed('dodaj szafkę 80x220x60');
    assert.equal(r.ok, true);
    assert.equal(r.source, 'rules');
    assert.equal(r.intent.intent, 'add_template');
    assert.equal(called, 0);
  } finally {
    nlp.setProvider(prev);
  }
});

test('interpretDetailed: waliduje JSON modelu, retry i błędy', async () => {
  const prev = nlp.getProvider();
  const text = 'szafka powinna byc pod oknem'; // reguły tego nie łapią
  assert.equal(nlp.parse(text), null);
  try {
    // poprawny JSON w markdownie + normalizacja landmarku
    let calls = 0;
    nlp.registerProvider('mock-ok', async () => {
      calls++;
      return '\u0060\u0060\u0060json\n{"intent":"move_to","target":"szafka","landmark":"pod oknem"}\n\u0060\u0060\u0060';
    });
    nlp.setProvider('mock-ok');
    let r = await nlp.interpretDetailed(text);
    assert.equal(r.ok, true);
    assert.equal(r.source, 'llm:mock-ok');
    assert.equal(r.intent.intent, 'move_to');
    assert.equal(r.intent.landmark, 'pod_oknem');
    assert.equal(r.attempts, 1);
    assert.equal(calls, 1);

    // pierwsza odpowiedź błędna → retry z przypomnieniem → druga poprawna
    let n = 0;
    const prompts = [];
    nlp.registerProvider('mock-retry', async (sys) => {
      n++; prompts.push(sys);
      if (n === 1) return '{"intent":"move_to","landmark":"gdzieś"}';
      return '{"intent":"select","target":"stol"}';
    });
    nlp.setProvider('mock-retry');
    r = await nlp.interpretDetailed(text);
    assert.equal(r.ok, true);
    assert.equal(r.intent.intent, 'select');
    assert.equal(r.attempts, 2);
    assert.equal(n, 2);
    assert.match(prompts[1], /previous reply was invalid/);

    // dwie błędne → invalid_response
    nlp.registerProvider('mock-bad', async () => 'to nie jest JSON');
    nlp.setProvider('mock-bad');
    r = await nlp.interpretDetailed(text);
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'invalid_response');

    // model nie pobrany → model_not_ready
    nlp.registerProvider('mock-notready', async () => { throw new Error('MODEL_NOT_READY'); });
    nlp.setProvider('mock-notready');
    r = await nlp.interpretDetailed(text);
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'model_not_ready');

    // inny błąd providera → provider_error
    nlp.registerProvider('mock-err', async () => { throw new Error('boom'); });
    nlp.setProvider('mock-err');
    r = await nlp.interpretDetailed(text);
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'provider_error');

    // brak providera → no_provider
    nlp.setProvider(null);
    r = await nlp.interpretDetailed(text);
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'no_provider');

    // interpret() zwraca intencję lub null
    nlp.setProvider('mock-ok');
    const intent = await nlp.interpret(text);
    assert.equal(intent.intent, 'move_to');
    nlp.setProvider(null);
    assert.equal(await nlp.interpret(text), null);
  } finally {
    nlp.setProvider(prev);
  }
});

test('parse: kontekst rozmowy — ją/jej/a teraz z ostatniego zaznaczenia', () => {
  assert.deepEqual(nlp.parse('a teraz obróć ją o 90 stopni', { lastTarget: 'szafka' }), { intent: 'rotate', axis: 'y', deg: 90, target: 'szafka' });
  assert.deepEqual(nlp.parse('obróć ją o 90 stopni'), { intent: 'rotate', axis: 'y', deg: 90 });
  assert.deepEqual(nlp.parse('przesuń ją o 20 cm w lewo', { lastTarget: 'szafka' }), { intent: 'move', dx: -200, dy: 0, dz: 0, target: 'szafka' });
  assert.deepEqual(nlp.parse('przesuń o 20 cm w lewo'), { intent: 'move', dx: -200, dy: 0, dz: 0 });
  assert.deepEqual(nlp.parse('a teraz przestaw ją pod okno', { lastTarget: 'szafka' }), { intent: 'move_to', target: 'szafka', landmark: 'pod_oknem' });
  assert.deepEqual(nlp.parse('przestaw ją pod okno'), { intent: 'move_to', landmark: 'pod_oknem' });
  assert.deepEqual(nlp.parse('usuń ją', { lastTarget: 'stol' }), { intent: 'delete', target: 'stol' });
  assert.deepEqual(nlp.parse('a teraz zaznacz ją', { lastTarget: 'szafka' }), { intent: 'select', target: 'szafka' });
  assert.deepEqual(nlp.parse('przesuń szafkę o 10 cm w prawo'), { intent: 'move', dx: 100, dy: 0, dz: 0, target: 'szafka' });
});

test('move z targetem: walidacja i komendy select+move', () => {
  assert.deepEqual(nlp.validateIntent({ intent: 'move', target: 'szafka', dx: '20' }), { intent: 'move', dx: 20, dy: 0, dz: 0, target: 'szafka' });
  assert.deepEqual(nlp.toCommands({ intent: 'move', target: 'szafka', dx: 20, dy: 0, dz: 0 }), ['select szafka', 'move 20 0 0']);
});

test('formatHistoryPrompt: ostatnie 4 tury + lastTarget; prompt modelu dostaje historię', async () => {
  const hist = Array.from({ length: 12 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'm' + i }));
  const p = nlp.formatHistoryPrompt(hist, { lastTarget: 'szafka' });
  assert.match(p, /Recent conversation/);
  assert.match(p, /User: m4/);
  assert.match(p, /Assistant: m11/);
  assert.ok(!/m3/.test(p));
  assert.match(p, /Last target\/selection: szafka/);
  assert.equal(nlp.formatHistoryPrompt([], {}), '');
  const prev = nlp.getProvider();
  let sysSeen = '';
  nlp.registerProvider('mock-history', async (sys) => {
    sysSeen = sys;
    return '{"intent":"rotate","target":"szafka","axis":"y","deg":90}';
  });
  nlp.setProvider('mock-history');
  try {
    const r = await nlp.interpretDetailed('szafka powinna byc obrocona o 90 stopni', {
      context: { lastTarget: 'szafka' },
      history: [
        { role: 'user', content: 'przestaw szafke pod okno' },
        { role: 'assistant', content: 'Przestawiono: Szafka' }
      ]
    });
    assert.equal(r.ok, true);
    assert.equal(r.intent.intent, 'rotate');
    assert.match(sysSeen, /Recent conversation/);
    assert.match(sysSeen, /przestaw szafke pod okno/);
    assert.match(sysSeen, /Last target\/selection: szafka/);
  } finally {
    nlp.setProvider(prev);
  }
});

test('parse: podnieś/opuść o cm → move dy; dodaj okno/drzwi/bramę → add_opening', () => {
  assert.deepEqual(nlp.parse('podnies szafke o 20 cm'), { intent: 'move', dx: 0, dy: 200, dz: 0, target: 'szafka' });
  assert.deepEqual(nlp.parse('podnieś szafkę o 20 cm'), { intent: 'move', dx: 0, dy: 200, dz: 0, target: 'szafka' });
  assert.deepEqual(nlp.parse('opuść szafkę o 10 cm'), { intent: 'move', dx: 0, dy: -100, dz: 0, target: 'szafka' });
  assert.deepEqual(nlp.parse('podnieś ją o 20 cm', { lastTarget: 'szafka' }), { intent: 'move', dx: 0, dy: 200, dz: 0, target: 'szafka' });
  assert.deepEqual(nlp.parse('podnieś o 20 cm'), { intent: 'move', dx: 0, dy: 200, dz: 0 });
  assert.deepEqual(nlp.parse('dodaj okno do pomieszczenia'), { intent: 'add_opening', kind: 'window', wall: 'back' }); // S715: domyślnie back
  assert.deepEqual(nlp.parse('dodaj okno na prawej ścianie'), { intent: 'add_opening', kind: 'window', wall: 'right' });
  assert.deepEqual(nlp.parse('dodaj drzwi do pomieszczenia'), { intent: 'add_opening', kind: 'door', wall: 'back' }); // S715: domyślnie back
  assert.deepEqual(nlp.parse('wstaw bramę garażową'), { intent: 'add_opening', kind: 'garage' });
  assert.deepEqual(nlp.parse('dodaj okno dachowe'), { intent: 'add_opening', kind: 'roof', wall: 'roof' });
  assert.deepEqual(nlp.validateIntent({ intent: 'add_opening', kind: 'okno', pos: 50 }), { intent: 'add_opening', kind: 'window', wall: 'back', pos: 0.5 }); // S715: domyślnie back
  assert.deepEqual(nlp.toCommands({ intent: 'add_opening', kind: 'window', wall: 'back' }), ['opening window wall=back']);
  assert.equal(nlp.validateIntent({ intent: 'add_opening', kind: 'bogus' }), null);
});

test('move_to: landmark/anchor tylko z bieżącego zdania — historia nie wycieka', async () => {
  assert.equal(nlp.validateIntent({ intent: 'move_to', target: 'szafka', landmark: 'przy', anchor: 'lodowka' }, { text: 'podnies szafke o 20 cm' }), null);
  assert.equal(nlp.validateIntent({ intent: 'move_to', target: 'szafka', landmark: 'pod_oknem' }, { text: 'podnies szafke o 20 cm' }), null);
  assert.ok(nlp.validateIntent({ intent: 'move_to', target: 'szafka', landmark: 'przy', anchor: 'lodowka' }, { text: 'ustaw szafkę przy lodówce' }));
  assert.ok(nlp.validateIntent({ intent: 'move_to', target: 'szafka', landmark: 'pod_oknem' }, { text: 'przestaw szafkę pod okno' }));
  const prev = nlp.getProvider();
  let n = 0;
  const systems = [];
  nlp.registerProvider('mock-stale', async (sys) => {
    n++; systems.push(sys);
    if (n === 1) return '{"intent":"move_to","target":"szafka","landmark":"przy","anchor":"lodowka"}';
    return '{"intent":"move","target":"szafka","dx":0,"dy":200,"dz":0}';
  });
  nlp.setProvider('mock-stale');
  try {
    const r = await nlp.interpretDetailed('szafka wyzej o 20 cm', {
      history: [{ role: 'user', content: 'ustaw szafke przy lodowce' }, { role: 'assistant', content: 'Przestawiono: Szafka' }],
      context: { lastTarget: 'szafka' }
    });
    assert.equal(r.ok, true);
    assert.equal(r.intent.intent, 'move');
    assert.equal(r.intent.dy, 200);
    assert.equal(r.attempts, 2);
    assert.equal(n, 2);
    assert.match(systems[1], /previous reply was invalid/);
    assert.match(systems[0], /NEVER copy landmarks/);
    nlp.registerProvider('mock-stale2', async () => '{"intent":"move_to","target":"szafka","landmark":"przy","anchor":"lodowka"}');
    nlp.setProvider('mock-stale2');
    const r2 = await nlp.interpretDetailed('szafka wyzej o 20 cm');
    assert.equal(r2.ok, false);
    assert.equal(r2.reason, 'invalid_response');
  } finally {
    nlp.setProvider(prev);
  }
});

test('interpretDetailed zwraca debug (reguły i model + device/dtype)', async () => {
  const r = await nlp.interpretDetailed('podnies szafke o 20 cm');
  assert.equal(r.ok, true);
  assert.equal(r.debug.source, 'rules');
  assert.equal(r.debug.intent.intent, 'move');
  assert.equal(r.debug.intent.dy, 200);
  assert.equal(Array.isArray(r.debug.attempts), true);
  assert.equal(typeof r.debug.ms, 'number');
  const prev = nlp.getProvider();
  nlp.registerProvider('mock-debug', async () => '{"intent":"move","dx":10}');
  nlp.setProvider('mock-debug');
  try {
    const r2 = await nlp.interpretDetailed('szafka wyzej o 20 cm', { providerInfo: { family: 'Qwen3-0.6B', device: 'webgpu', dtype: 'q4' } });
    assert.equal(r2.ok, true);
    assert.equal(r2.debug.source, 'llm:mock-debug');
    assert.equal(r2.debug.provider, 'mock-debug');
    assert.equal(r2.debug.model.device, 'webgpu');
    assert.equal(r2.debug.model.dtype, 'q4');
    assert.match(r2.debug.rawOutput, /"intent":"move"/);
    assert.equal(r2.debug.attempts.length, 1);
    assert.equal(r2.debug.intent.dx, 10);
  } finally {
    nlp.setProvider(prev);
  }
});

test('parse: FAQ i małe rozmowy bez modelu', () => {
  const hello = nlp.parse('cześć');
  assert.equal(hello.intent, 'greeting');
  assert.equal(hello.kind, 'hello');
  assert.equal(nlp.parse('dzięki').kind, 'thanks');
  assert.deepEqual(nlp.parse('pomoc'), { intent: 'answer', faq: 'help' });
  assert.deepEqual(nlp.parse('co potrafisz?'), { intent: 'answer', faq: 'help' });
  assert.equal(nlp.parse('jak dodać szafkę?').faq, 'addFurniture');
  assert.equal(nlp.parse('gdzie lista części?').faq, 'listParts');
  assert.equal(nlp.parse('co to DRC?').faq, 'drc');
  assert.equal(nlp.parse('jak ustawić pomieszczenie?').faq, 'room');
  assert.equal(nlp.parse('jak dodać okno?').faq, 'opening');
  assert.equal(nlp.looksLikeQuestion('co to DRC?'), true);
  assert.equal(nlp.looksLikeQuestion('dodaj szafkę'), false);
});

test('parse: otwórz/zamknij szafkę i drzwi', () => {
  assert.deepEqual(nlp.parse('otwórz szafkę'), { intent: 'toggle_open', action: 'open', target: 'szafka' });
  assert.deepEqual(nlp.parse('otwórz drzwi szafki'), { intent: 'toggle_open', action: 'open', target: 'szafka' });
  assert.deepEqual(nlp.parse('zamknij'), { intent: 'toggle_open', action: 'close' });
  assert.deepEqual(nlp.parse('otwórz drzwi'), { intent: 'toggle_open', action: 'open', opening: 'door' });
  assert.deepEqual(nlp.parse('otwórz ją', { lastTarget: 'szafka' }), { intent: 'toggle_open', action: 'open', target: 'szafka' });
  assert.deepEqual(nlp.validateIntent({ intent: 'toggle_open', action: 'open', target: 'szafka' }), { intent: 'toggle_open', action: 'open', target: 'szafka' });
  assert.deepEqual(nlp.toCommands({ intent: 'toggle_open', action: 'open', target: 'szafka' }), ['doors open target=szafka']);
});

test('Q&A: answer z kontekstem aplikacji, odrzucenie komendy przy pytaniu, fallback tekstu', async () => {
  const prev = nlp.getProvider();
  try {
    let sysSeen = '';
    nlp.registerProvider('mock-qa', async (sys) => {
      sysSeen = sys;
      return '{"intent":"answer","text":"Nowy mebel dodasz w lewym panelu Szablony."}';
    });
    nlp.setProvider('mock-qa');
    let r = await nlp.interpretDetailed('jak mogę zrobić nowy mebel?', { providerInfo: { device: 'webgpu', dtype: 'q4f16' } });
    assert.equal(r.ok, true);
    assert.equal(r.intent.intent, 'answer');
    assert.match(r.intent.text, /Szablony/);
    assert.match(sysSeen, /Stolarz app facts/);
    assert.match(sysSeen, /QUESTION/);

    // model zwraca komendę na pytanie → odrzucone, retry, potem answer
    let n = 0;
    nlp.registerProvider('mock-qa-command', async () => {
      n++;
      if (n === 1) return '{"intent":"move_to","target":"szafka","landmark":"pod_oknem"}';
      return '{"intent":"answer","text":"Użyj panelu Szablony."}';
    });
    nlp.setProvider('mock-qa-command');
    r = await nlp.interpretDetailed('jak mogę zrobić nowy mebel?', { providerInfo: { device: 'webgpu', dtype: 'q4f16' } });
    assert.equal(r.ok, true);
    assert.equal(r.intent.intent, 'answer');
    assert.equal(r.attempts, 2);
    assert.equal(n, 2);

    // zwykły tekst zamiast JSON przy pytaniu → answer
    nlp.registerProvider('mock-qa-text', async () => 'Możesz dodać szafkę w panelu Szablony.');
    nlp.setProvider('mock-qa-text');
    r = await nlp.interpretDetailed('jak mogę zrobić nowy mebel?', { providerInfo: { device: 'wasm', dtype: 'q8' } });
    assert.equal(r.ok, true);
    assert.equal(r.intent.intent, 'answer');
    assert.match(r.intent.text, /Szablony/);

    // unknown z modelu → sensowna intencja
    nlp.registerProvider('mock-unknown', async () => '{"intent":"unknown"}');
    nlp.setProvider('mock-unknown');
    r = await nlp.interpretDetailed('zrób coś zupełnie dziwnego', { providerInfo: { device: 'webgpu', dtype: 'q4f16' } });
    assert.equal(r.ok, true);
    assert.equal(r.intent.intent, 'unknown');
  } finally {
    nlp.setProvider(prev);
  }
});

test('prompt kompaktowy dla WASM + historia max 2 tury + kontekst Q&A', () => {
  const full = nlp.buildSystemPrompt({ compact: false, qa: false });
  const comp = nlp.buildSystemPrompt({ compact: true, qa: false });
  assert.ok(comp.length < full.length * 0.8, 'compact prompt should be shorter: ' + comp.length + ' vs ' + full.length);
  assert.match(comp, /move_to/);
  assert.match(comp, /unknown/);
  const qaPrompt = nlp.buildSystemPrompt({ compact: true, qa: true });
  assert.match(qaPrompt, /Stolarz app facts/);
  assert.match(qaPrompt, /intent.*answer/);
  assert.match(qaPrompt, /120 words/);
  assert.match(qaPrompt, /BOM/);
  assert.match(qaPrompt, /DRC/);
  assert.match(qaPrompt, /Rozkrój/);
  assert.match(qaPrompt, /Render/);
  assert.match(qaPrompt, /nie wiem/);
  const hist = Array.from({ length: 12 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'm' + i }));
  const hp = nlp.formatHistoryPrompt(hist, {}, { compact: true });
  assert.match(hp, /User: m8/);
  assert.match(hp, /Assistant: m11/);
  assert.ok(!/m7/.test(hp));
});

test('interpretDetailed debug: empty_output / parse_error / invalid_intent', async () => {
  const prev = nlp.getProvider();
  try {
    nlp.registerProvider('mock-empty', async () => '   ');
    nlp.setProvider('mock-empty');
    let r = await nlp.interpretDetailed('szafka wyzej o 20 cm');
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'invalid_response');
    assert.equal(r.debug.error, 'empty_output');
    assert.equal(r.debug.rawOutput, '');
    assert.equal(r.debug.attempts[0].error, 'empty_output');

    nlp.registerProvider('mock-parse', async () => 'to nie json');
    nlp.setProvider('mock-parse');
    r = await nlp.interpretDetailed('szafka wyzej o 20 cm');
    assert.equal(r.ok, false);
    assert.equal(r.debug.error, 'parse_error');
    assert.equal(r.debug.attempts[0].error, 'parse_error');

    nlp.registerProvider('mock-invalid', async () => '{"intent":"nie_ma"}');
    nlp.setProvider('mock-invalid');
    r = await nlp.interpretDetailed('szafka wyzej o 20 cm');
    assert.equal(r.ok, false);
    assert.equal(r.debug.error, 'invalid_intent');
    assert.equal(r.debug.attempts[0].error, 'invalid_intent');
  } finally {
    nlp.setProvider(prev);
  }
});

test('parse: jednostki ruchu (m/cm/mm, pół/półtora) i kierunek przed/po', () => {
  assert.deepEqual(nlp.parse('przesuń w lewo o metr'), { intent: 'move', dx: -1000, dy: 0, dz: 0 });
  assert.deepEqual(nlp.parse('przesuń w lewo o 10 metrów'), { intent: 'move', dx: -10000, dy: 0, dz: 0 });
  assert.deepEqual(nlp.parse('przesuń o 10 metrów w lewo'), { intent: 'move', dx: -10000, dy: 0, dz: 0 });
  assert.deepEqual(nlp.parse('przesuń w prawo o pół metra'), { intent: 'move', dx: 500, dy: 0, dz: 0 });
  assert.deepEqual(nlp.parse('przesuń w dół o półtora metra'), { intent: 'move', dx: 0, dy: -1500, dz: 0 });
  assert.deepEqual(nlp.parse('przesuń szafkę w lewo o metr'), { intent: 'move', dx: -1000, dy: 0, dz: 0, target: 'szafka' });
  assert.deepEqual(nlp.parse('przesuń o 20 cm w lewo'), { intent: 'move', dx: -200, dy: 0, dz: 0 });
  assert.deepEqual(nlp.parse('przesuń o 5 mm w prawo'), { intent: 'move', dx: 5, dy: 0, dz: 0 });
  assert.deepEqual(nlp.parse('podnieś szafkę o półtora metra'), { intent: 'move', dx: 0, dy: 1500, dz: 0, target: 'szafka' });
});

test('parse: dopytanie przy niepełnym ruchu i kontynuacja „a o 5 metrów możesz?”', () => {
  assert.deepEqual(nlp.parse('to przesuń'), { intent: 'answer', faq: 'moveAsk' });
  assert.deepEqual(nlp.parse('przesuń w lewo'), { intent: 'answer', faq: 'moveAskDistance', dir: 'lewo' });
  assert.deepEqual(nlp.parse('przesuń o 5 cm'), { intent: 'answer', faq: 'moveAskDirection' });
  assert.deepEqual(nlp.parse('a o 5 metrów możesz?', { lastMoveDir: 'lewo' }), { intent: 'move', dx: -5000, dy: 0, dz: 0 });
  assert.deepEqual(nlp.parse('o 5 metrów w prawo', { lastMoveDir: 'lewo' }), { intent: 'move', dx: 5000, dy: 0, dz: 0 });
  assert.deepEqual(nlp.parse('a o 5 metrów możesz?'), { intent: 'answer', faq: 'moveAskDirection' });
});

test('parse: półki, kolejny róg, dodawanie z pozycją, szafa vs szafka', () => {
  assert.deepEqual(nlp.parse('zmień na 3 półki'), { intent: 'set_shelves', count: 3 });
  assert.deepEqual(nlp.parse('ustaw 2 półki'), { intent: 'set_shelves', count: 2 });
  assert.deepEqual(nlp.parse('dodaj półkę'), { intent: 'set_shelves', delta: 1 });
  assert.deepEqual(nlp.parse('usuń 2 półki'), { intent: 'set_shelves', delta: -2 });
  assert.deepEqual(nlp.parse('nie ten róg', { lastTarget: 'szafka' }), { intent: 'move_to', landmark: 'rog', nextCorner: true, target: 'szafka' });
  assert.deepEqual(nlp.parse('inny róg'), { intent: 'move_to', landmark: 'rog', nextCorner: true });
  assert.deepEqual(nlp.parse('dodaj szafę'), { intent: 'add_template', kind: 'szafa', params: {} });
  assert.deepEqual(nlp.parse('dodaj szafkę'), { intent: 'add_template', kind: 'szafka', params: {} });
  assert.deepEqual(nlp.parse('dodaj szafę w rogu'), { intent: 'add_template', kind: 'szafa', params: {}, place: { landmark: 'rog' } });
  assert.deepEqual(nlp.parse('dodaj szafkę pod okno'), { intent: 'add_template', kind: 'szafka', params: {}, place: { landmark: 'pod_oknem' } });
  assert.deepEqual(nlp.parse('dodaj szafkę przy prawej ścianie'), { intent: 'add_template', kind: 'szafka', params: {}, place: { landmark: 'prawa_sciana' } });
  const p = nlp.parse('dodaj szafkę obok lodówki');
  assert.equal(p.kind, 'szafka');
  assert.equal(p.place.landmark, 'przy');
  assert.match(p.place.anchor, /lodow/);
  assert.deepEqual(nlp.validateIntent({ intent: 'set_shelves', count: 3 }), { intent: 'set_shelves', count: 3 });
  assert.deepEqual(nlp.toCommands({ intent: 'set_shelves', count: 3 }), ['shelves count=3']);
});
