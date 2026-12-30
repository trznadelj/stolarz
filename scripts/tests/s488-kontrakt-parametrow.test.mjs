// S488: KONTRAKT „KAŻDY PARAMETR DZIAŁA” — parametry szafki/płyty/mebla z templates.js + props.js.
// (1) zbiera listę kluczy parametrów (defaults szablonów + p.*/params.*/cfg.* z templates + p./el./eb. z props),
// (2) dla każdego klucza sprawdza konsumenta (BOM/3D/props/generatory) — zglasza martwe klucze,
// (3) sprawdza pola nadpisywane: readonly musi mieć aria-readonly + plakietkę/notkę; blat preset i override frontu
//     muszą mieć jawne znaczniki nadpisania (jeśli można wykryć w kodzie).
// Test stabilny i szybki (statyczny, bez Chrome). Martwe klucze są długiem znanym (do zlecenia) —
// test pilnuje, żeby nie doszły NOWE; lista w workspace/stolarz-martwe-parametry-v3.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import * as templates from '../../public/js/templates.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

// S491: dług z raportu stolarz-martwe-parametry-v3.md usunięty (hoodFull, seatHeight) — lista znanych martwych kluczy pusta.
// Nowe martwe klucze zawsze failują; nie dodawać tu wpisów bez zlecenia.
const KNOWN_DEAD = Object.freeze({});

function posix(p) { return p.split(path.sep).join('/'); }

function stripJs(s) {
  // usuwa komentarze i literały tekstowe — szukamy rzeczywistych odwołań w kodzie (nie i18n/stringów)
  return String(s)
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/'(?:\\.|[^'\\])*'/g, "''")
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/`(?:\\.|[^`\\])*`/g, '``');
}

function walkJs(dir, out) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name === 'vendor') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkJs(full, out);
    else if (/\.(js|mjs)$/.test(e.name)) out.push(full);
  }
}

function addMemberKeys(keys, text, vars) {
  const st = stripJs(text);
  for (const v of vars) {
    const re = new RegExp('\\b' + v + '\\s*\\.\\s*([A-Za-z_$][A-Za-z0-9_$]*)', 'g');
    let m;
    while ((m = re.exec(st))) keys.add(m[1]);
  }
}

function collectParameterKeys() {
  const keys = new Set();
  // 1) defaults szablonów (templates.js -> TEMPLATES; w tym zagnieżdżone obiekty: plinth/back/doors/sliding)
  const walkObj = (o, d) => {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return;
    for (const [k, v] of Object.entries(o)) {
      keys.add(k);
      if (d < 2 && v && typeof v === 'object' && !Array.isArray(v)) walkObj(v, d + 1);
    }
  };
  for (const t of templates.TEMPLATES) walkObj(t.defaults || {}, 0);
  // 2) templates.js + templates/*.js: p.* / params.* / cfg.*
  const tplFiles = ['public/js/templates.js'].concat(
    fs.readdirSync(path.join(ROOT, 'public/js/templates')).filter((f) => f.endsWith('.js')).map((f) => 'public/js/templates/' + f)
  );
  for (const f of tplFiles) addMemberKeys(keys, fs.readFileSync(path.join(ROOT, f), 'utf8'), ['p', 'params', 'cfg']);
  // 3) props.js: p.* (assembly), el.*, eb.* + klucze obiektu updateAssemblyParams
  const propsSrc = fs.readFileSync(path.join(ROOT, 'public/js/props.js'), 'utf8');
  addMemberKeys(keys, propsSrc, ['p', 'el', 'eb']);
  const a = propsSrc.indexOf('templates.updateAssemblyParams(el.groupId, {');
  const b = propsSrc.indexOf('});', a);
  assert.ok(a > 0 && b > a, 'props.js: blok updateAssemblyParams');
  for (const m of propsSrc.slice(a, b).matchAll(/^\s{4,}([A-Za-z_$][A-Za-z0-9_$]*)\s*:/gm)) keys.add(m[1]);
  return keys;
}

function buildConsumerCorpus() {
  const files = [];
  walkJs(path.join(ROOT, 'public/js'), files);
  files.push(path.join(ROOT, 'public/app.js'));
  return files.map((f) => ({ rel: posix(path.relative(ROOT, f)), txt: stripJs(fs.readFileSync(f, 'utf8')) }));
}

function hasConsumer(key, corpus) {
  const re = new RegExp('\\.' + key.replace(/[$]/g, '\\$&') + '\\b', 'g');
  for (const f of corpus) if (re.test(f.txt)) return true;
  return false;
}

test('S488 (1): zbiera parametry szafki/płyty/mebla z templates.js + props.js (pola i klucze)', () => {
  assert.ok(templates.TEMPLATES.length >= 40, 'szablony w TEMPLATES: ' + templates.TEMPLATES.length);
  const keys = collectParameterKeys();
  assert.ok(keys.size >= 150, 'kluczy parametrów: ' + keys.size);
  // pola formularza w props.js (input/select/textarea) — każda kontrolka ma odpowiednik w kodzie ($('id'))
  const propsSrc = fs.readFileSync(path.join(ROOT, 'public/js/props.js'), 'utf8');
  const controls = new Set();
  for (const m of propsSrc.matchAll(/<(?:input|select|textarea)[^>]*?id="((?:p|as|eb)-[a-zA-Z0-9-]+)"/g)) controls.add(m[1]);
  assert.ok(controls.size >= 100, 'kontrolek props.js: ' + controls.size);
  const missing = [...controls].filter((id) => !propsSrc.includes("'" + id + "'"));
  assert.deepEqual(missing, [], 'kontrolki props.js bez odczytu/handlera: ' + missing.join(', '));
  const asControls = [...controls].filter((id) => id.startsWith('as-'));
  assert.ok(asControls.length >= 50, 'kontrolek as-* (parametry mebla): ' + asControls.length);
  // klucze defaults + props są rozłączne z nazwami pól (p-*, as-*, eb-*) — nie mylimy id z kluczem
  assert.ok([...keys].every((k) => !/^(p|as|eb)-/.test(k)), 'klucze parametrów nie są id-kami formularza');
});

test('S488 (2): każdy klucz ma konsumenta w kodzie (BOM/3D/props/generatory); martwe klucze tylko znane', (t) => {
  const keys = collectParameterKeys();
  const corpus = buildConsumerCorpus();
  assert.ok(corpus.length > 150, 'plików w korpusie: ' + corpus.length);
  const dead = [...keys].filter((k) => !hasConsumer(k, corpus)).sort();
  const unknown = dead.filter((k) => !(k in KNOWN_DEAD));
  assert.deepEqual(unknown, [], 'NOWE martwe klucze parametrów (bez konsumenta .klucz w BOM/3D/props/generatorach): ' + unknown.join(', '));
  const expectedKnown = Object.keys(KNOWN_DEAD).sort();
  if (dead.length) console.log('S488 martwe klucze: ' + dead.join(', '));
  assert.ok(dead.every((k) => expectedKnown.includes(k)), 'martwe klucze muszą być na liście KNOWN_DEAD');
  assert.deepEqual(dead, [], 'S491: brak martwych kluczy parametrów (dług hoodFull/seatHeight usunięty)');
  t.diagnostic('martwe klucze: ' + (dead.join(', ') || '(brak)'));
  // sprawdź też, że klucze z props (p./el./eb.) są w zbiorze (nie zostały pominięte)
  assert.ok(keys.has('width') && keys.has('materialId') && keys.has('handleModel') && keys.has('edgeBanding'), 'klucze bazowe w zbiorze');
});

test('S488 (3): pola nadpisywane — readonly ma aria-readonly + plakietkę/notkę; blat preset i override frontu mają jawne znaczniki (statycznie)', (t) => {
  const ui = fs.readFileSync(path.join(ROOT, 'public/js/kitchen/kitchen-ui.js'), 'utf8');
  const ed = fs.readFileSync(path.join(ROOT, 'public/js/kitchen/kitchen-editor.js'), 'utf8');
  const props = fs.readFileSync(path.join(ROOT, 'public/js/props.js'), 'utf8');
  // 1) każde readonly w kodzie UI (atrybut w renderze HTML) musi mieć aria-readonly i plakietkę/notkę blokady
  const readOnlyHits = [];
  for (const [name, src] of [['kitchen-ui.js', ui], ['kitchen-editor.js', ed], ['props.js', props]]) {
    const re = /(?:^|['"\s])readonly(?:[='"\s]|$)/g;
    let m;
    while ((m = re.exec(src))) {
      const ctx = src.slice(Math.max(0, m.index - 700), m.index + 1400);
      const line = src.slice(src.lastIndexOf('\n', m.index) + 1, src.indexOf('\n', m.index) === -1 ? src.length : src.indexOf('\n', m.index));
      if (!/aria-readonly/.test(ctx) || !/(?:kt-[a-z-]*(?:locked|badge)|readonly-badge|plakiet)/.test(ctx)) {
        readOnlyHits.push(name + '@' + (src.slice(0, m.index).split('\n').length) + ': ' + line.trim().slice(0, 120));
      }
    }
  }
  assert.deepEqual(readOnlyHits, [], 'readonly bez aria-readonly/plakietki: ' + readOnlyHits.join(' | '));
  assert.ok(/kt-height-locked/.test(ui) && /readonly aria-readonly="true"/.test(ui), 'kitchen-ui: pole readonly (wysokość) ma aria-readonly + notkę kt-height-locked');

  // 2) blat: preset + grubość (nadpisywanie presetu ręcznym wpisem) — jawne znaczniki w kodzie
  for (const s of ['kt-blat-preset', 'kt-blat-thickness', 'kt-blat-free', 'blatThicknessCustom', 'kt.blatThicknessFree']) {
    assert.ok(ui.includes(s) || ed.includes(s), 'blat preset/override: brak ' + s);
  }
  assert.ok(/sidebarInput\(host, 'kt-blat-preset'/.test(ed) && /sidebarInput\(host, 'kt-blat-thickness'/.test(ed), 'edytor: obsługa presetu i ręcznej grubości blatu');

  // 3) override frontu zaznaczonej szafki: pola + jawne znaczniki (Jak w ciągu / notka nadpisania)
  for (const s of ['kt-sel-frontstyle', 'kt-sel-frontprofile', 'kt-sel-finish']) assert.ok(ui.includes(s), 'override frontu: brak pola ' + s);
  for (const s of ['kt-override', 'kt.sel.overrides', 'kt.inherit']) assert.ok(ui.includes(s), 'override frontu: brak znacznika ' + s);
  assert.ok(/if \(!raw\) delete it\.frontStyle; else it\.frontStyle = raw/.test(ed), 'override frontu: czyszczenie = powrót do ciągu');

  // 4) raport: czy pola nadpisywane są readonly? (obecnie blat/front są edytowalne z notką, nie readonly)
  const blatReadonly = /kt-blat-thickness[^\n]{0,300}readonly/.test(ui) || /kt-blat-preset[^\n]{0,300}readonly/.test(ui);
  const frontReadonly = /kt-sel-frontstyle[^\n]{0,300}readonly/.test(ui);
  t.diagnostic('readonly pól nadpisywanych: blat=' + blatReadonly + ', front=' + frontReadonly + ' (obecnie edytowalne z notką; readonly+plakietka tylko kt-sel-h)');
});
