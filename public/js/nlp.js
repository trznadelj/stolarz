// nlp.js — język naturalny (PL) → intencja → istniejące komendy Stolarza.
// Warstwa przygotowana pod podłączenie modelu językowego (LLM) w przeglądarce lub przez API:
//   1) parser regułowy (parse) — działa zawsze, offline, bez modelu;
//   2) rejestr providerów LLM (registerProvider / setProvider / interpret) — model tłumaczy
//      swobodne zdanie na JSON intencji (patrz buildSystemPrompt + validateIntent).
// Model NIGDY nie liczy geometrii — zwraca intencję (target + landmark), a deterministyczny
// moduł nlp-geometry.js wylicza pozycję z geometrii pokoju i kolizji; potem idą komendy select/move/pos.
// Pliki modeli nie należą do repo (patrz .gitignore: *.gguf, *.onnx, public/models-llm/).

import { LANDMARKS, CORNERS, normalizeLandmark, normalizeCorner } from './nlp-geometry.js';
import * as i18n from './i18n.js';
import { resolveDecorAlias } from './decor-aliases.js'; // S712: dekoracje w nl (moduł bez three — działa też w eval-ai CLI) // S711: komunikat Dzień/Noc

const PROVIDERS = new Map();
let activeProvider = null;

/** Rejestruje providera LLM: fn(systemPrompt, userText) → string (JSON) | obiekt intencji. */
export function registerProvider(name, fn) {
  if (!name || typeof fn !== 'function') throw new Error('nlp.registerProvider(name, fn)');
  PROVIDERS.set(name, fn);
  if (!activeProvider) activeProvider = name;
  return name;
}
export function providerNames() { return Array.from(PROVIDERS.keys()); }
export function setProvider(name) {
  if (name && !PROVIDERS.has(name)) return false;
  activeProvider = name || null;
  return true;
}
export function getProvider() { return activeProvider; }
export { LANDMARKS, CORNERS, normalizeLandmark, normalizeCorner };

const norm = (s) => String(s || '').toLowerCase()
  .replace(/ą/g, 'a').replace(/ć/g, 'c').replace(/ę/g, 'e').replace(/ł/g, 'l').replace(/ń/g, 'n')
  .replace(/ó/g, 'o').replace(/ś/g, 's').replace(/ź/g, 'z').replace(/ż/g, 'z')
  .replace(/[,.](?=\d{1,2}\b)/g, '.');

// S715: normalizacja wejścia — ucinamy końcową interpunkcję i zbędne spacje (STT często dodaje kropkę).
function cleanNlInput(text) {
  return String(text || '').trim().replace(/[\s.,!?;:…]+$/u, '').replace(/\s+/g, ' ').trim();
}
// S715: typowe pomyłki STT w słowach komend (po norm — bez polskich znaków).
function fixNlSttWords(s) {
  return String(s || '')
    .replace(/\bnadaj\b/g, 'dodaj')
    .replace(/\bnadajcie\b/g, 'dodajcie')
    .replace(/\bdodac\b/g, 'dodaj')
    .replace(/\blacz\b/g, 'wlacz') // S716: STT „łącz” = „włącz”
    .replace(/^usun(?=[a-z])/, 'usun ') // S716: STT skleja „usuńczawkę”
    .replace(/\bczawk\w*/g, 'szafka') // S716: STT „czawka” = szafka
    .replace(/\boknu\b/g, 'okno')
    .replace(/\bokna\b/g, 'okno');
}

function stripQuotes(s) {
  return String(s || '').trim().replace(/^["'„“”\s]+|["'„“”\s]+$/g, '');
}

// Synonimy nazw szablonów (deterministyczne wzorce).
const TPL_SYNONYMS = [
  [/szaf[aey]?\s*przesuwn|przesuwn|szafa-przesuwna/, 'szafa-przesuwna'],
  [/piekarnik|szafk[aey]?\s*pod\s*piekarnik/, 'szafka-pod-piekarnik'],
  [/cargo|spizar/, 'szafka-cargo'],
  [/szafk[aey]?\s*kuchenn|kuchenn/, 'szafka-kuchenna'],
  [/szuflady\s*kuchenn|szuflad.*kuchni/, 'szuflady-kuchnia'],
  [/polk[aey]?\s*wiszac/, 'polka-wiszaca'],
  [/szafk[aey]?\s*wiszac|wiszac/, 'szafka-wiszaca'],
  [/nocn/, 'nocna'],
  [/przedpokoj/, 'szafka-przedpokoj'],
  [/slupk|slupek/, 'slupek'],
  [/blat/, 'blat'],
  [/komoda-mix/, 'komoda-mix'],
  [/komod/, 'komoda'],
  [/regal/, 'regal'],
  [/witryn/, 'witryna'],
  [/rtv|pod\s*tv|telewizor/, 'rtv'],
  [/biurk/, 'biurko'],
  [/lozk|loze/, 'lozko'],
  [/stol(?!.*krzes)/, 'stol'],
  [/krzesl/, 'krzeslo'],
  [/polk[aey]?\s*wiszac/, 'polka-wiszaca'],
  [/lamele/, 'lamele'],
  [/szaf(?:a|y|ie|e)?(?![a-z])/, 'szafa'],
  [/szafk\w*|szafc\w*|szafek/, 'szafka'],
  [/szaf[aey]|szafk/, 'szafka']
];

function toMm(v, unit) {
  const n = Number(String(v).replace(',', '.'));
  if (!isFinite(n) || n <= 0) return null;
  if (unit === 'cm') return Math.round(n * 10);
  if (unit === 'm') return Math.round(n * 1000);
  if (n <= 20) return Math.round(n * 1000);   // 2.4 → 2400 mm
  if (n <= 400) return Math.round(n * 10);    // 200×220×60 → cm
  return Math.round(n);                        // już mm
}

const DIR_VEC = { lewo: [-1, 0, 0], prawo: [1, 0, 0], przod: [0, 0, 1], tyl: [0, 0, -1], gore: [0, 1, 0], dol: [0, -1, 0] };
const NUM_WORDS = { pol: 0.5, poltora: 1.5, jeden: 1, jedna: 1, jedno: 1, dwa: 2, dwie: 2, trzy: 3, cztery: 4, piec: 5, szesc: 6, siedem: 7, osiem: 8, dziewiec: 9, dziesiec: 10 };

function unitFactor(u) {
  const s = norm(u);
  if (/^mm$|^milimetr/.test(s)) return 1;
  if (/^cm$|^centymetr/.test(s)) return 10;
  if (/^m$|^metr/.test(s)) return 1000;
  return null;
}

// Wyciąga odległość z tekstu: "20 cm", "1 m", "10 metrów", "metr", "pół metra", "półtora metra", "1,5 m".
function parseQuantityText(text) {
  const s = norm(text);
  let m = s.match(/\b(poltora|pol|jeden|jedna|jedno|dwa|dwie|trzy|cztery|piec|szesc|siedem|osiem|dziewiec|dziesiec|\d+(?:\.\d+)?)\s*(mm|milimetr\w*|cm|centymetr\w*|m|metr\w*)\b/);
  if (m) {
    const rawNum = m[1];
    const num = NUM_WORDS[rawNum] != null ? NUM_WORDS[rawNum] : Number(String(rawNum).replace(',', '.'));
    const factor = unitFactor(m[2]);
    if (factor && isFinite(num)) return { mm: Math.round(num * factor), index: m.index, length: m[0].length, explicitUnit: true, unit: m[2], raw: m[0] };
  }
  m = s.match(/\b(metr|metra|metry|metrow)\b/);
  if (m) return { mm: 1000, index: m.index, length: m[0].length, explicitUnit: true, unit: 'metr', raw: m[0] };
  m = s.match(/\b(\d+(?:\.\d+)?)\b/);
  if (m) { const val = toMm(m[1]); if (val != null) return { mm: val, index: m.index, length: m[0].length, explicitUnit: false, unit: null, raw: m[0] }; }
  return null;
}

function parseDirectionWord(s) {
  const m = norm(s).match(/\b(?:na\s+|w\s+|do\s+)?(lewo|prawo|przod|przodu|tyl|tylu|gore|gory|gora|dol|dolu)\b/);
  if (!m) return null;
  const map = { lewo: 'lewo', prawo: 'prawo', przod: 'przod', przodu: 'przod', tyl: 'tyl', tylu: 'tyl', gore: 'gore', gory: 'gore', gora: 'gore', dol: 'dol', dolu: 'dol' };
  return { dir: map[m[1]], index: m.index, length: m[0].length, raw: m[0] };
}

function stripMoveFillers(s) {
  return String(s || '').replace(/\b(o|na|w|we|do|za|prosze|mi|troche|troszke|czy|mozesz|mozna|dasz|rade|zrobisz|zrob|wykonaj|przesun|przenies|odsun|sie)\b/g, ' ')
    .replace(/[?.,!]/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseMoveCommand(s, ctx) {
  const m = s.match(/^(przesun|przenies|odsun)\s*(.*)$/);
  if (!m) return null;
  let rest = m[2].trim();
  const dirInfo = parseDirectionWord(rest);
  const dir = dirInfo ? dirInfo.dir : null;
  if (dirInfo) rest = (rest.slice(0, dirInfo.index) + ' ' + rest.slice(dirInfo.index + dirInfo.length)).replace(/\s+/g, ' ').trim();
  const q = parseQuantityText(rest);
  let targetText = rest;
  if (q) targetText = (rest.slice(0, q.index) + ' ' + rest.slice(q.index + q.length)).replace(/\s+/g, ' ').trim();
  targetText = stripMoveFillers(targetText);
  const target = targetText ? parseTarget(targetText, ctx) : undefined;
  if (q && dir) {
    const d = DIR_VEC[dir] || [0, 0, 0];
    const out = { intent: 'move', dx: d[0] * q.mm, dy: d[1] * q.mm, dz: d[2] * q.mm };
    if (target) out.target = target;
    return out;
  }
  if (q && !dir) return { intent: 'answer', faq: 'moveAskDirection' };
  if (!q && dir) { const out = { intent: 'answer', faq: 'moveAskDistance', dir }; if (target) out.target = target; return out; }
  return { intent: 'answer', faq: 'moveAsk' };
}

function parseVerticalMove(s, ctx) {
  const m = s.match(/^(podnies|unies|opusc|obniz)\s+(.+)$/);
  if (!m) return null;
  const rest = m[2].trim();
  const q = parseQuantityText(rest);
  if (!q) return { intent: 'answer', faq: 'moveAsk' };
  let targetText = (rest.slice(0, q.index) + ' ' + rest.slice(q.index + q.length)).replace(/\s+/g, ' ').trim();
  targetText = targetText.replace(/\b(w\s+gore|do\s+gory|na\s+gore|w\s+dol|do\s+dolu|na\s+dol)\b/g, ' ').replace(/\s+/g, ' ').trim();
  targetText = stripMoveFillers(targetText);
  const target = targetText ? parseTarget(targetText, ctx) : undefined;
  const up = /^(podnies|unies)$/.test(m[1]);
  const out = { intent: 'move', dx: 0, dy: up ? q.mm : -q.mm, dz: 0 };
  if (target) out.target = target;
  return out;
}

// „a o 5 metrów możesz?” po wcześniejszym ruchu w lewo → kontynuacja ruchu w tym samym kierunku.
function parseMoveContinuation(s, ctx) {
  if (!s || /^(przesun|przenies|odsun|podnies|unies|opusc|obniz|dodaj|wstaw|postaw|staw|poloz|umiesc|obroc|skrec|usun|skasuj|zaznacz|wybierz|pokaz|widok|pomieszczenie|pokoj|otworz|zamknij)\b/.test(s)) return null;
  const q = parseQuantityText(s);
  if (!q || !q.explicitUnit) return null;
  const dirInfo = parseDirectionWord(s);
  const dir = dirInfo ? dirInfo.dir : (ctx && ctx.lastMoveDir ? ctx.lastMoveDir : null);
  let rest = s;
  if (q.raw) rest = rest.replace(q.raw, ' ');
  if (dirInfo) rest = rest.replace(dirInfo.raw, ' ');
  rest = stripMoveFillers(rest).replace(/\b(a|i|to|no|ok|teraz|da|dziala|mozliwe)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (rest) return null;
  if (!dir) return { intent: 'answer', faq: 'moveAskDirection' };
  const d = DIR_VEC[dir] || [0, 0, 0];
  return { intent: 'move', dx: d[0] * q.mm, dy: d[1] * q.mm, dz: d[2] * q.mm };
}

function parseShelves(s, ctx) {
  const targetKind = matchTemplate(s);
  const mSet = s.match(/^(?:zmien|ustaw|zrob|daj)\b.*?(?:na\s+)?(\d+)\s*pol(?:ki|ek|ke)\b/);
  if (mSet) {
    const out = { intent: 'set_shelves', count: Number(mSet[1]) };
    if (targetKind) out.target = targetKind;
    return out;
  }
  const mAdd = s.match(/^(?:dodaj|dodajcie)\s+(?:(?:jedna|jedna|jedno)\s+)?(?:(\d+)\s*)?pol(?:ke|ki|ek)\b(?!\s*wisz)/);
  if (mAdd) {
    const out = { intent: 'set_shelves', delta: mAdd[1] ? Number(mAdd[1]) : 1 };
    if (targetKind) out.target = targetKind;
    return out;
  }
  const mDel = s.match(/^(?:usun|skasuj|wykasuj)\s+(?:(?:jedna|jedno)\s+)?(?:(\d+)\s*)?pol(?:ke|ki|ek)\b(?!\s*wisz)/);
  if (mDel) {
    const out = { intent: 'set_shelves', delta: -(mDel[1] ? Number(mDel[1]) : 1) };
    if (targetKind) out.target = targetKind;
    return out;
  }
  return null;
}

function detectCornerText(s) {
  const cm = s.match(/\b(lewy|lewym|prawy|prawym|left|right)\s+(przod|przednim|przedni|tyl|tylnym|tylni|front|back)\b|\b((?:lewy|prawy|left|right)[_-](?:przod|tyl|front|back))\b/);
  if (!cm) return null;
  const a = cm[1] || (cm[3] || '').split(/[_-]/)[0];
  const b = cm[2] || (cm[3] || '').split(/[_-]/)[1];
  return normalizeCorner(a + ' ' + b);
}

function detectWallLandmarkText(s) {
  const wallTests = [
    ['prawa_sciana', /\b(?:na\s+|przy\s+|do\s+)?(?:prawej|prawnej|prawa|prawą)\s+\w*scian\w*|\bprzy\s+prawej\b|\bprawa\s+sciana\b/],
    ['lewa_sciana', /\b(?:na\s+|przy\s+|do\s+)?(?:lewej|lewa|lewą)\s+\w*scian\w*|\bprzy\s+lewej\b|\blewa\s+sciana\b/],
    ['przednia_sciana', /\b(?:na\s+|przy\s+|do\s+)?(?:przedniej|przednia|przednią)\s+\w*scian\w*|\bprzednia\s+sciana\b/],
    ['tylna_sciana', /\b(?:na\s+|przy\s+|do\s+)?(?:tylnej|tylna|tylną)\s+\w*scian\w*|\btylna\s+sciana\b/]
  ];
  for (const [lm, re] of wallTests) if (re.test(s)) return lm;
  return null;
}

function parsePlacementPhrase(rest) {
  let mm = rest.match(/\b(?:pod\s+okn\w*|przy\s+oknie|oknem)\b/);
  if (mm) return { landmark: 'pod_oknem' };
  mm = rest.match(/\b(?:w\s+rogu|do\s+rogu|w\s+naro[zż]niku|w\s+kacie|rog\w*|naroznik\w*)\b/);
  if (mm) {
    const corner = detectCornerText(rest);
    const p = { landmark: 'rog' };
    if (corner) p.corner = corner;
    return p;
  }
  const wall = detectWallLandmarkText(rest);
  if (wall) return { landmark: wall };
  mm = rest.match(/\b(przy|obok|kolo)\s+(.+)$/);
  if (mm) {
    const anchorRaw = mm[2].replace(/\b(w|na|do|rogu|pokoju|pomieszczeniu)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (!anchorRaw) return null;
    return { landmark: 'przy', anchor: matchTemplateKind(anchorRaw) || anchorRaw };
  }
  return null;
}

function parseNextCorner(s, ctx) {
  const pat = /^(?:nie\s+ten\s+rog|inny\s+rog|drugi\s+rog|nastepny\s+rog|(?:zmien|przesun|przenies|ustaw)\s+(?:(?:na|w|do)\s+)?(?:inny|drugi|nastepny)?\s*rog|daj\s+(?:(?:na|w|do)\s+)?(?:inny|drugi|nastepny)\s+rog)\b/;
  if (!pat.test(s)) return null;
  const out = { intent: 'move_to', landmark: 'rog', nextCorner: true };
  if (ctx && ctx.lastTarget) out.target = String(ctx.lastTarget);
  return out;
}

function matchTemplate(text) {
  for (const [re, kind] of TPL_SYNONYMS) if (re.test(text)) return kind;
  return null;
}
export function matchTemplateKind(text) { return matchTemplate(norm(text)); }

const DIRS = { lewo: [-1, 0, 0], prawo: [1, 0, 0], przod: [0, 0, 1], tyl: [0, 0, -1], gora: [0, 1, 0], dol: [0, -1, 0], gore: [0, 1, 0] };
const VIEW_WORDS = [['z gory', 'top'], ['gory', 'top'], ['izometr', 'iso'], ['izo', 'iso'], ['perspektyw', 'persp'], ['cztery', 'quad'], ['4 widoki', 'quad'], ['przod', 'front'], ['bok', 'side'], ['lewo', 'side']];

function cleanTargetText(s) {
  const t = String(s || '').replace(/\b(na|do|w|we|pod|przy|obok|kolo|stojaca|stojacy|ten|ta|to)\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
  return t;
}

const PRONOUN_WORDS = ['ja', 'go', 'jej', 'je', 'nim', 'nia', 'niego', 'jego', 'niej', 'ten', 'ta', 'to', 'tamten', 'tamta', 'mebel', 'meble', 'przedmiot', 'obiekt'];
function isPronounText(s) {
  const t = norm(s).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  return !!t && PRONOUN_WORDS.indexOf(t) >= 0;
}

function stripConversationPrefix(s) {
  let out = String(s || '').trim();
  for (let i = 0; i < 6; i++) {
    const next = out.replace(/^(?:(?:a|i|no|ok|okay|to|teraz|potem|nastepnie|dalej|jeszcze|prosze|no\s+to|a\s+teraz|a\s+potem)\b[\s,]*)+/, '').trim();
    if (next === out) break;
    out = next;
  }
  return out;
}

export function looksLikeQuestion(text) {
  const raw = String(text || '').trim();
  if (!raw) return false;
  if (/\?\s*$/.test(raw)) return true;
  const s = norm(raw);
  return /^(co|jak|dlaczego|czy|ile|gdzie|kto|kiedy|jaki|jaka|jakie|czym|po co|w jaki sposob|wyjasnij|wytlumacz|opowiedz|powiedz mi|mozesz|czy mozesz|pomoz mi)\b/.test(s);
}

function parseFaq(s) {
  const mk = (faq) => ({ intent: 'answer', faq });
  if (/^(pomoc|help|co potrafisz|lista komend|czym jestes|kim jestes|do czego sluzysz|jak dzialasz)\b/.test(s) || /\bco potrafisz\b/.test(s)) return mk('help');
  if (/(?:jak|gdzie|czy mozna|w jaki sposob).{0,25}(?:dodac|dodaj|dodawac|wstawic|utworzyc).{0,25}(?:szaf|mebel|meble|szafk|komod|stol|biurk)/.test(s) || /^(?:gdzie|jak).{0,15}szablon/.test(s)) return mk('addFurniture');
  if (/(?:gdzie|jak|gdzie jest|gdzie znajde).{0,25}(?:lista czesci|liste czesci|lista elementow|liste elementow|listy elementow|\bbom\b|czesci)/.test(s)) return mk('listParts');
  if (/\bco to (?:jest )?(?:drc|kontrola)\b/.test(s) || /\bczym jest (?:drc|kontrola)\b/.test(s) || /^(?:drc|kontrola projektu)\b/.test(s)) return mk('drc');
  if (/(?:jak|gdzie).{0,25}(?:ustawic|zmienic|ustawiam|ustawie).{0,25}(?:pomieszczeni|pokoj|wymiary)/.test(s) || /\bwymiary (?:pokoju|pomieszczenia)\b/.test(s)) return mk('room');
  if (/(?:jak|gdzie).{0,25}(?:dodac|dodaj|dodawac|wstawic|sa).{0,20}(?:okno|okna|drzwi|otwor)/.test(s)) return mk('opening');
  if (/(?:jak|gdzie).{0,20}(?:zapisac|zapisz|zapis).{0,20}(?:projekt|plik)?/.test(s) && /(?:zapis|zapisz)/.test(s)) return mk('save');
  if (/(?:jak|gdzie|ile).{0,20}(?:wycen|wycena|rozkroj|ciecie plyt|kosztorys)/.test(s) || /^(?:wycena|rozkroj)\b/.test(s)) return mk('quote');
  return null;
}

// „otwórz szafkę” / „otwórz drzwi szafki” / „zamknij” → toggle_open (skrzydła/szuflady mebla lub otwory pokoju)
function parseOpenClose(s, ctx) {
  const m = s.match(/^(otworz|otwierz|otwieraj|zamknij|zamykaj|przymknij|open|close)\s*(.*)$/);
  if (!m) return null;
  const verb = m[1];
  const action = /^(otworz|otwierz|otwieraj|open)$/.test(verb) ? 'open' : 'close';
  let rest = String(m[2] || '').trim();
  rest = rest.replace(/^(?:mi\s+|prosze\s+|troche\s+)/, '').trim();
  const out = { intent: 'toggle_open', action };
  if (!rest) return out;
  if (isPronounText(rest)) {
    if (ctx && ctx.lastTarget) out.target = String(ctx.lastTarget);
    return out;
  }
  const kind = matchTemplate(rest);
  if (kind) { out.target = kind; return out; }
  if (/^(drzwi|drzwiczki|skrzydl)/.test(rest)) { out.opening = 'door'; return out; }
  if (/^(okno|okna|oknie|oknem)/.test(rest)) { out.opening = 'window'; return out; }
  if (/szufla/.test(rest)) {
    if (ctx && ctx.lastTarget) out.target = String(ctx.lastTarget);
    return out;
  }
  return out;
}

function parseTarget(s, ctx) {
  const raw = String(s || '').trim();
  if (!raw) return undefined;
  if (isPronounText(raw)) return ctx && ctx.lastTarget ? String(ctx.lastTarget) : undefined;
  const t = cleanTargetText(norm(raw));
  if (!t) return undefined;
  if (isPronounText(t)) return ctx && ctx.lastTarget ? String(ctx.lastTarget) : undefined;
  return matchTemplate(t) || t;
}

function detectOpeningWallText(s) {
  const t = norm(s);
  if (/\b(prawej|prawa|prawnej|right)\b/.test(t)) return 'right';
  if (/\b(lewej|lewa|lewej|left)\b/.test(t)) return 'left';
  if (/\b(przedniej|przednia|front)\b/.test(t)) return 'front';
  if (/\b(tylnej|tylna|back)\b/.test(t)) return 'back';
  return null;
}

// „dodaj okno do pomieszczenia” / „dodaj drzwi na prawej ścianie” / „wstaw bramę garażową”
function parseAddOpening(s) {
  const m = s.match(/^(dodaj|dodajcie|wstaw|postaw|ustaw|poloz|umiesc|add)\s+(.+)$/);
  if (!m) return null;
  const rest = m[2].trim();
  const om = rest.match(/^(?:(?:duze|male|nowe|drugie|jeszcze\s+jedno|jedno)\s+)?(okno|okna|oknie|oknem|drzwi|bram\w*|garaz\w*)\b/);
  if (!om) return null;
  const word = om[1];
  let kind = 'window';
  if (/dachow|roof/.test(rest)) kind = 'roof';
  else if (/bram|garaz/.test(word) || /bram\w*|garaz/.test(rest)) kind = 'garage';
  else if (/drzwi/.test(word)) kind = 'door';
  const intent = { intent: 'add_opening', kind };
  if (kind === 'roof') intent.wall = 'roof';
  else {
    const wall = detectOpeningWallText(rest);
    if (wall) intent.wall = wall;
  }
  // S715: „dodaj okno” / „dodaj drzwi” bez wskazania ściany -> domyślnie ściana tylna (back)
  if (!intent.wall && (kind === 'window' || kind === 'door')) intent.wall = 'back';
  const pm = rest.match(/(?:pozycja|pos)\s*(\d{1,3})\s*%?/);
  if (pm) { const p = Number(pm[1]); if (p >= 2 && p <= 98) intent.pos = Math.round(p) / 100; }
  const wm = rest.match(/(?:szerokosc|szerokosci|w)\s*(\d{2,4})/);
  if (wm) { const w = Number(wm[1]); if (w >= 100 && w <= 5000) intent.w = w; }
  return intent;
}

// „przestaw szafkę pod okno” / „ustaw szafkę przy prawej ścianie” / „przestaw stół w róg”
// / „postaw szafkę przy lodówce” → move_to (geometrię liczy nlp-geometry.js).
function parseMoveTo(s, ctx) {
  const m = s.match(/^(przestaw|przenies|przesun|ustaw|postaw|staw|poloz|umiesc|daj)\s+(.+)$/);
  if (!m) return null;
  const rest = m[2].trim();
  if (!rest) return null;
  const mk = (target, extra) => {
    const intent = { intent: 'move_to' };
    if (target) intent.target = target;
    Object.keys(extra || {}).forEach((k) => { if (extra[k] != null && extra[k] !== '') intent[k] = extra[k]; });
    return intent;
  };

  // pod oknem / pod okno / przy oknie
  let mm = rest.match(/\b(?:pod\s+okn\w*|przy\s+oknie|oknem)\b/);
  if (mm) {
    const target = parseTarget(rest.slice(0, mm.index), ctx);
    return mk(target, { landmark: 'pod_oknem' });
  }

  // ściany: prawa/lewa/przednia/tylna
  const wallTests = [
    ['prawa_sciana', /\b(?:przy\s+|na\s+|do\s+)?(?:prawej|prawnej|prawa|prawą)\s+\w*scian\w*|\bprzy\s+prawej\b|\bprawa\s+sciana\b/],
    ['lewa_sciana', /\b(?:przy\s+|na\s+|do\s+)?(?:lewej|lewa|lewą)\s+\w*scian\w*|\bprzy\s+lewej\b|\blewa\s+sciana\b/],
    ['przednia_sciana', /\b(?:przy\s+|na\s+|do\s+)?(?:przedniej|przednia|przednią)\s+\w*scian\w*|\bprzednia\s+sciana\b/],
    ['tylna_sciana', /\b(?:przy\s+|na\s+|do\s+)?(?:tylnej|tylna|tylną)\s+\w*scian\w*|\btylna\s+sciana\b/]
  ];
  for (const [lm, re] of wallTests) {
    mm = rest.match(re);
    if (mm) {
      const target = parseTarget(rest.slice(0, mm.index), ctx);
      return mk(target, { landmark: lm });
    }
  }

  // S715: „pod ścianę” / „przy ścianie” bez kierunku -> domyślnie tył (tylna_sciana)
  mm = rest.match(/\b(?:pod|przy|do|na)\s+scian\w*\b/);
  if (mm) {
    const target = parseTarget(rest.slice(0, mm.index), ctx);
    return mk(target, { landmark: 'tylna_sciana' });
  }

  // róg / narożnik
  mm = rest.match(/\b(?:w\s+rogu|do\s+rogu|w\s+naro[zż]niku|w\s+kacie|rog\w*|naroznik\w*)\b/);
  if (mm) {
    const before = rest.slice(0, mm.index);
    const tail = rest.slice(mm.index + mm[0].length);
    const all = (before + ' ' + tail).trim();
    let corner;
    const cm = all.match(/\b(lewy|lewym|prawy|prawym|left|right)\s+(przod|przednim|przedni|tyl|tylnym|tylni|front|back)\b|\b((?:lewy|prawy|left|right)[_-](?:przod|tyl|front|back))\b/);
    if (cm) {
      const a = cm[1] || (cm[3] || '').split(/[_-]/)[0];
      const b = cm[2] || (cm[3] || '').split(/[_-]/)[1];
      corner = normalizeCorner(a + ' ' + b);
    }
    const target = parseTarget(before.replace(/\b(lewy|lewym|prawy|prawym|przod|przednim|przedni|tyl|tylnym|tylni)\b/g, ' '), ctx);
    return mk(target, { landmark: 'rog', corner });
  }

  // przy / obok / koło <kotwica>
  mm = rest.match(/\b(przy|obok|kolo)\s+(.+)$/);
  if (mm) {
    const anchorRaw = mm[2].trim();
    const target = parseTarget(rest.slice(0, mm.index), ctx);
    if (!anchorRaw) return null;
    const anchor = matchTemplateKind(anchorRaw) || anchorRaw;
    return mk(target, { landmark: 'przy', anchor });
  }
  return null;
}

// S716: „zmień/ustaw materiał <element> na <materiał>” → set_material (fuzzy materiał w material-resolve.js).
function parseSetMaterial(s, ctx) {
  let mm = s.match(/^(?:zmien|ustaw|przestaw|daj|zmienic|ustawic)\s+(?:material|materialy)\s+(.+)$/);
  if (!mm) {
    const m2 = s.match(/^(?:material|materialy)\s+(.+)$/);
    if (m2 && /(?:^|\s)na\s+/.test(m2[1])) mm = m2;
  }
  if (!mm) return null;
  const rest = mm[1].trim();
  let targetText = '', matText = rest;
  const naIdx = rest.lastIndexOf(' na ');
  if (naIdx >= 0) { targetText = rest.slice(0, naIdx).trim(); matText = rest.slice(naIdx + 4).trim(); }
  else if (/^na\s+/.test(rest)) matText = rest.replace(/^na\s+/, '');
  matText = matText.replace(/[^a-z0-9\s-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!matText) return null;
  const out = { intent: 'set_material', material: matText };
  if (targetText && !/^(?:zaznacz\w*|wybran\w*|tego|tej|te|to|mebla|elementu|aktualn\w*)$/.test(targetText)) {
    const target = parseTarget(targetText, ctx);
    if (target) out.target = target;
  }
  return out;
}

// S716: tryby pracy — rzut/plan, mebel/konstrukcja, pokój/ustawianie, prezentacja.
function parseModeIntent(s) {
  const verbs = '(?:(?:wlacz|pokaz|przelacz|otworz|ustaw|wybierz)\\s+)?(?:tryb\\s+)?';
  if (new RegExp('^' + verbs + '(?:rzut|plan)(?:\\s+(?:pracy|widok))?$').test(s)) return { intent: 'mode', mode: 'plan' };
  if (new RegExp('^' + verbs + '(?:mebel|meble|mebla|konstrukcj\\w*)(?:\\s+(?:pracy|tryb))?$').test(s)) return { intent: 'mode', mode: 'construction' };
  if (new RegExp('^' + verbs + '(?:pokoj|pokoju|ustawianie|ustawiania)(?:\\s+(?:mebli|mebel))?$').test(s)) return { intent: 'mode', mode: 'furniture' };
  if (new RegExp('^' + verbs + 'prezentacj\\w*(?:\\s+(?:tryb|pracy))?$').test(s)) return { intent: 'mode', mode: 'presentation' };
  return null;
}

// S716: „izometria” / „tryb izometryczny” / „włącz tryb izometryczny” → widok iso.
function parseIsoView(s) {
  return /^(?:(?:wlacz|pokaz|przelacz|otworz|ustaw)\s+)?(?:tryb\s+|widok\s+)*(?:izometri\w*|izometryczn\w*|izo)(?:\s+(?:tryb|widok))?$/.test(s)
    ? { intent: 'view', mode: 'iso' } : null;
}

// S716: „wyłącz mikrofon” / „stop mikrofon” / „mikrofon stop”.
function parseMicIntent(s) {
  if (/^(?:wylacz|zatrzymaj|stop|wstrzymaj|zablokuj|koniec)\s+(?:mikrofon\w*|dyktowanie|dyktowania|nasluch\w*)$/.test(s)
    || /^(?:mikrofon\w*|dyktowanie)\s+(?:stop|wylacz|off)$/.test(s)) return { intent: 'mic', action: 'stop' };
  return null;
}

// S716: „dodaj kuchnię” → kreator kuchni.
function parseKitchenIntent(s) {
  return /^(?:dodaj|wstaw|otworz|uruchom|wlacz)\s+(?:(?:nowa|nowe)\s+)?(?:kreator\s+)?kuchni\w*$/.test(s)
    ? { intent: 'add_kitchen' } : null;
}

/** Regułowy parser języka naturalnego → intencja (lub null). */
export function parse(text, ctx) {
  const raw = cleanNlInput(stripQuotes(text)); // S715: bez końcowej kropki itp.
  let s = fixNlSttWords(norm(raw)); // S715: oknu->okno, nadaj->dodaj...
  if (!s) return null;
  s = stripConversationPrefix(s);
  if (!s) return null;

  // FAQ / małe rozmowy — krótka odpowiedź bez modelu
  const faq = parseFaq(s);
  if (faq) return faq;
  if (/^(czesc|czesc!|hej|hejka|witaj|dzien dobry|dobry wieczor|hello|hi)\b/.test(s)) return { intent: 'greeting', kind: 'hello' };
  if (/^(dziekuje|dzieki|dziekuje bardzo|thanks|thank you)\b/.test(s)) return { intent: 'greeting', kind: 'thanks' };
  // S711: światło / dzień-noc (norm: bez polskich znaków)
  if (/^(?:zgas|zgas swiatlo|wylacz swiatlo|zrob noc|noc|ciemno|zmierzch|dobranoc|tryb nocny)\b/.test(s)) return { intent: 'light', action: 'night' };
  if (/^(?:zrob dzien|dzien|zapal swiatlo|wlacz swiatlo|jasno|tryb dzienny|dzienny)\b/.test(s)) return { intent: 'light', action: 'day' };

  // S716: materiał, tryby pracy, izometria, mikrofon, kuchnia
  let m716 = parseSetMaterial(s, ctx);
  if (m716) return m716;
  m716 = parseModeIntent(s);
  if (m716) return m716;
  m716 = parseIsoView(s);
  if (m716) return m716;
  m716 = parseMicIntent(s);
  if (m716) return m716;
  m716 = parseKitchenIntent(s);
  if (m716) return m716;

  // otwórz / zamknij drzwi, szafkę, szufladę
  let m = parseOpenClose(s, ctx);
  if (m) return m;

  // „nie ten róg / inny róg / drugi róg” → kolejny róg
  m = parseNextCorner(s, ctx);
  if (m) return m;

  // nowe: przestaw/ustaw/przenieś ... pod okno / przy ścianie / w róg / przy meblu
  m = parseMoveTo(s, ctx);
  if (m) return m;

  // dodaj okno / drzwi / bramę do pomieszczenia (otwory ścian)
  m = parseAddOpening(s);
  if (m) return m;

  // zmień/ustaw/dodaj/usuń półki w zaznaczonym meblu
  m = parseShelves(s, ctx);
  if (m) return m;

  // zaznacz / wybierz mebel
  m = s.match(/^(zaznacz|wybierz|select)\s+(.+)$/);
  if (m) {
    const target = parseTarget(m[2], ctx);
    if (target) return { intent: 'select', target };
  }

  // pokaż / przybliż / skup kamerę
  m = s.match(/^(pokaz|przybliz|podejdz|skup|focus)(?:\s+(.+))?$/);
  if (m) {
    const target = m[2] ? parseTarget(m[2], ctx) : undefined;
    const out = { intent: 'focus' };
    if (target) out.target = target;
    return out;
  }

  // dodaj / wstaw / postaw [szablon] [wymiary]
  m = s.match(/^(dodaj|wstaw|postaw|staw|poloz|umiesc)\s+(.*)$/);
  if (m) {
    const rest = m[2];
    const params = {};
    const dim = rest.match(/(\d+(?:\.\d+)?)\s*(?:x|×|\*|na)\s*(\d+(?:\.\d+)?)(?:\s*(?:x|×|\*|na)\s*(\d+(?:\.\d+)?))?/);
    if (dim) {
      const w = toMm(dim[1]); const h = toMm(dim[2]); const d = dim[3] ? toMm(dim[3]) : null;
      if (w) params.width = w;
      if (h) params.height = h;
      if (d) params.depth = d;
    }
    const kind = matchTemplate(rest);
    if (kind) {
      const out = { intent: 'add_template', kind, params };
      const place = parsePlacementPhrase(rest);
      if (place) out.place = place;
      return out;
    }
    const decId = resolveDecorAlias(rest); // S712: dodaj kota / kwiatek / donice...
    if (decId) return { intent: 'add_decor', decor: decId, query: rest };
  }

  // podnieś / unieś / opuść / obniż [mebel] o N [cm] → pionowy move (dy)
  m = parseVerticalMove(s, ctx);
  if (m) return m;

  // przesuń [ją/mebel] o N [cm|m|metr...] w lewo/prawo/przód/tył/górę/dół
  m = parseMoveCommand(s, ctx);
  if (m) return m;

  // „a o 5 metrów możesz?” — kontynuacja poprzedniego kierunku
  m = parseMoveContinuation(s, ctx);
  if (m) return m;

  // obróć [szafkę] [o] [90] [stopni] [wokół x/y/z]
  m = s.match(/^(obroc|skrec)\s+(.*)$/);
  if (m) {
    let rest = m[2] || '';
    let axis = 'y';
    const axM = rest.match(/(?:wokol|wzgl|po)\s*(?:osi\s*)?([xyz])/);
    if (axM) { axis = axM[1]; rest = rest.replace(axM[0], ' '); }
    if (/wokol\s*x/.test(s)) axis = 'x';
    else if (/wokol\s*z/.test(s)) axis = 'z';
    const degM = rest.match(/(\d+)\s*(?:st\w*)?/);
    const deg = degM ? Number(degM[1]) : 90;
    if (degM) rest = rest.replace(degM[0], ' ');
    rest = rest.replace(/\b(o|stopni|stopnie|stopien|stopnia|wokol|osi|wzgl|po)\b/g, ' ').replace(/\s+/g, ' ').trim();
    const target = rest ? parseTarget(rest, ctx) : undefined;
    const out = { intent: 'rotate', axis, deg };
    if (target) out.target = target;
    return out;
  }
  // stara forma „obróć o 90” (bez spacji po obroc)
  m = s.match(/^(obroc|skrec)(?:o\s+)?(\d+)?\s*(?:st\w*)?/);
  if (m) {
    const deg = m[2] ? Number(m[2]) : 90;
    return { intent: 'rotate', axis: 'y', deg };
  }

  if (/^(usun|skasuj|wykasuj|delete)\b/.test(s)) {
    const rest = s.replace(/^(usun|skasuj|wykasuj|delete)\s*/, '');
    const target = rest ? parseTarget(rest, ctx) : undefined;
    const out = { intent: 'delete' };
    if (target) out.target = target;
    return out;
  }
  if (/^(cofnij|undo)\b/.test(s)) return { intent: 'undo' };
  if (/^(ponow|redo)\b/.test(s)) return { intent: 'redo' };

  // pomieszczenie 4 x 3.5 x 2.5 m
  m = s.match(/^(?:pomieszczenie|pokoj)\s+(\d+(?:\.\d+)?)\s*(?:x|×|na)\s*(\d+(?:\.\d+)?)(?:\s*(?:x|×|na)\s*(\d+(?:\.\d+)?))?/);
  if (m) {
    const w = toMm(m[1]), d = toMm(m[2]), h = m[3] ? toMm(m[3]) : 2500;
    return { intent: 'room', w, h, d };
  }

  // widok ...
  if (/^widok\b/.test(s)) {
    const v = VIEW_WORDS.find(([w]) => s.indexOf(w) >= 0);
    return { intent: 'view', mode: v ? v[1] : 'persp' };
  }

  return null;
}

/** Zamienia intencję na listę komend Stolarza (do wykonania przez runCommand). */
export function toCommands(intent, ctx) {
  if (!intent || !intent.intent) return [];
  switch (intent.intent) {
    case 'add_template': {
      const kv = Object.keys(intent.params || {}).map((k) => k + '=' + intent.params[k]);
      return ['tpl ' + intent.kind + (kv.length ? ' ' + kv.join(' ') : '')];
    }
    case 'move': {
      const mv = 'move ' + (Math.round(intent.dx) || 0) + ' ' + (Math.round(intent.dy) || 0) + ' ' + (Math.round(intent.dz) || 0);
      return intent.target ? ['select ' + intent.target, mv] : [mv];
    }
    case 'add_opening': {
      const kind = intent.kind || 'window';
      const parts = ['opening', kind];
      const wall = intent.wall || ((kind === 'window' || kind === 'door') ? 'back' : null); // S715: bez ściany -> back
      if (wall) parts.push('wall=' + wall);
      if (intent.pos != null) parts.push('pos=' + intent.pos);
      if (intent.w != null) parts.push('w=' + intent.w);
      if (intent.winType) parts.push('winType=' + intent.winType);
      return [parts.join(' ')];
    }
    case 'toggle_open': {
      const parts = ['doors', intent.action || 'toggle'];
      if (intent.target) parts.push('target=' + intent.target);
      if (intent.opening) parts.push('opening=' + intent.opening);
      return [parts.join(' ')];
    }
    case 'set_shelves': {
      const parts = ['shelves'];
      if (intent.count != null) parts.push('count=' + intent.count);
      if (intent.delta != null) parts.push('delta=' + intent.delta);
      if (intent.target) parts.push('target=' + intent.target);
      return [parts.join(' ')];
    }
    case 'rotate': {
      const turn = 'turn ' + (intent.axis || 'y') + ' ' + (Number(intent.deg) || 90);
      return intent.target ? ['select ' + intent.target, turn] : [turn];
    }
    case 'select': return intent.target ? ['select ' + intent.target] : [];
    case 'focus': return intent.target ? ['select ' + intent.target, 'focus'] : ['focus'];
    case 'move_to': {
      if (ctx && typeof ctx.resolveMoveTo === 'function') {
        const r = ctx.resolveMoveTo(intent);
        if (r && Array.isArray(r.commands)) return r.commands;
      }
      return [];
    }
    case 'delete': return intent.target ? ['select ' + intent.target, 'delete'] : ['delete'];
    case 'light': return intent.action === 'night' ? ['sun 22'] : ['sun on', 'sun 12']; // S711: noc = 22:00, dzień = słońce on + 12:00
    case 'add_decor': return ['decor ' + intent.decor]; // S712
    case 'set_material': { // S716: zmień materiał [element] na <materiał>
      const mc = 'material ' + intent.material;
      return intent.target ? ['select ' + intent.target, mc] : [mc];
    }
    case 'mode': return ['mode ' + intent.mode]; // S716: tryby pracy
    case 'mic': return ['mikrofon ' + (intent.action || 'stop')]; // S716: wyłącz/stop mikrofon
    case 'add_kitchen': return ['kuchnia']; // S716: dodaj kuchnię -> kreator
    case 'undo': return ['undo'];
    case 'redo': return ['redo'];
    case 'room': return ['room ' + intent.w + ' ' + (intent.h || 2500) + ' ' + intent.d];
    case 'view': return ['view ' + (intent.mode || 'persp')];
    case 'help': return ['help'];
    default: return [];
  }
}

/** Wykonuje zdanie przez parser regułowy. Zwraca komunikat wyniku albo null. */
export function run(text, runCommand, opts) {
  const intent = parse(text);
  if (!intent) return null;
  if (intent.intent === 'light') {
    const cmds = toCommands(intent, opts && opts.ctx);
    if (typeof runCommand === 'function') cmds.forEach((c) => runCommand(c));
    return i18n.t(intent.action === 'night' ? 'nl.night' : 'nl.day');
  }
  if (intent.intent === 'query') {
    return (opts && opts.onQuery) ? opts.onQuery(intent.text) : null;
  }
  const cmds = toCommands(intent, opts && opts.ctx);
  if (!cmds.length) return null;
  return cmds.map((c) => String(runCommand(c) || '')).filter(Boolean).join('\n');
}

function toNum(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const n = Number(v.replace(',', '.').replace(/[^0-9.+\-]/g, ''));
    return isFinite(n) ? n : null;
  }
  return null;
}
function cleanTarget(v) {
  if (v == null) return undefined;
  const s = String(v).trim();
  if (!s) return undefined;
  return s.slice(0, 80);
}

// Landmark z modelu musi wynikać z bieżącego zdania — historia nie może wstrzykiwać starych ścian/okien/kotwic.
function moveToAllowedByText(intent, text) {
  const s = norm(text);
  if (!s) return true;
  const lm = intent.landmark;
  if (lm === 'pod_oknem') return /okn/.test(s);
  if (lm === 'prawa_sciana') return /\bpraw/.test(s);
  if (lm === 'lewa_sciana') return /\blew/.test(s);
  if (lm === 'przednia_sciana') return /przedni|przod|front/.test(s);
  if (lm === 'tylna_sciana') return /tyln|back/.test(s);
  if (lm === 'rog') return /rog|naroz|corner|kacie/.test(s);
  if (lm === 'przy') {
    if (!/\b(przy|obok|kolo|next\s*to|adjacent)\b/.test(s)) return false;
    const a = norm(intent.anchor || '');
    if (!a) return false;
    const stem = a.slice(0, Math.min(4, a.length));
    return stem.length >= 3 && s.indexOf(stem) >= 0;
  }
  return false;
}

/** Walidacja i normalizacja intencji zwróconej przez model (kontrakt JSON). */
export function validateIntent(obj, opts) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  let name = String(obj.intent || '').trim().toLowerCase();
  if (name === 'moveto' || name === 'place' || name === 'move-to') name = 'move_to';
  if (name === 'turn') name = 'rotate';
  if (name === 'add' || name === 'addtemplate') name = 'add_template';
  if (name === 'addopening' || name === 'add-opening' || name === 'opening') name = 'add_opening';
  const allowed = ['add_template', 'add_opening', 'move', 'move_to', 'select', 'focus', 'rotate', 'delete', 'toggle_open', 'set_shelves', 'undo', 'redo', 'room', 'view', 'help', 'query', 'answer', 'unknown', 'greeting'];
  if (allowed.indexOf(name) < 0) return null;

  if (name === 'help' || name === 'undo' || name === 'redo') return { intent: name };
  if (name === 'unknown') return { intent: 'unknown' };
  if (name === 'greeting') {
    const kind = String(obj.kind || 'hello').toLowerCase();
    return { intent: 'greeting', kind: kind === 'thanks' ? 'thanks' : 'hello' };
  }
  if (name === 'answer') {
    const text = String(obj.text != null ? obj.text : '').trim();
    if (!text) return null;
    return { intent: 'answer', text: text.slice(0, 2000) };
  }
  if (name === 'toggle_open') {
    const action = ['open', 'close', 'toggle'].indexOf(String(obj.action || '').toLowerCase()) >= 0 ? String(obj.action).toLowerCase() : 'toggle';
    const out = { intent: 'toggle_open', action };
    const target = cleanTarget(obj.target);
    if (target) out.target = target;
    const opening = String(obj.opening || '').toLowerCase();
    if (opening === 'door' || opening === 'window') out.opening = opening;
    return out;
  }
  if (name === 'set_shelves') {
    const countRaw = obj.count != null ? toNum(obj.count) : null;
    const deltaRaw = obj.delta != null ? toNum(obj.delta) : null;
    if (countRaw == null && deltaRaw == null) return null;
    const out = { intent: 'set_shelves' };
    if (countRaw != null) {
      if (!isFinite(countRaw) || countRaw < 0 || countRaw > 30) return null;
      out.count = Math.round(countRaw);
    }
    if (deltaRaw != null) {
      if (!isFinite(deltaRaw) || deltaRaw === 0 || Math.abs(deltaRaw) > 30) return null;
      out.delta = Math.round(deltaRaw);
    }
    const target = cleanTarget(obj.target);
    if (target) out.target = target;
    return out;
  }

  if (name === 'add_template') {
    const kind = String(obj.kind || '').trim();
    if (!kind) return null;
    const params = {};
    const p = obj.params && typeof obj.params === 'object' ? obj.params : {};
    ['width', 'height', 'depth'].forEach((k) => {
      const n = toNum(p[k]);
      if (n != null && n > 0 && n <= 20000) params[k] = Math.round(n);
    });
    const out = { intent: 'add_template', kind: kind.slice(0, 60), params };
    if (obj.place && typeof obj.place === 'object') {
      const lm = normalizeLandmark(obj.place.landmark);
      if (lm) {
        const place = { landmark: lm };
        const pt = cleanTarget(obj.place.target);
        if (pt) place.target = pt;
        if (lm === 'przy') {
          const anchor = cleanTarget(obj.place.anchor);
          if (!anchor) return null;
          place.anchor = anchor;
        }
        if (lm === 'rog' && obj.place.corner != null && String(obj.place.corner).trim()) {
          const corner = normalizeCorner(obj.place.corner);
          if (!corner) return null;
          place.corner = corner;
        }
        if (opts && opts.text != null && !moveToAllowedByText(place, opts.text)) return null;
        out.place = place;
      }
    }
    return out;
  }

  if (name === 'add_opening') {
    const km = { okno: 'window', window: 'window', drzwi: 'door', door: 'door', brama: 'garage', bramagarazowa: 'garage', garage: 'garage', dachowe: 'roof', roof: 'roof' };
    const rawKind = String(obj.kind || '').trim().toLowerCase();
    const kind = km[rawKind] || rawKind;
    if (['window', 'door', 'garage', 'roof'].indexOf(kind) < 0) return null;
    const out = { intent: 'add_opening', kind };
    if (kind === 'roof') out.wall = 'roof';
    else if (obj.wall != null && String(obj.wall).trim()) {
      const wm = { przod: 'front', front: 'front', tyl: 'back', back: 'back', lewa: 'left', left: 'left', prawa: 'right', right: 'right' };
      const wall = wm[String(obj.wall).trim().toLowerCase()] || String(obj.wall).trim().toLowerCase();
      if (['front', 'back', 'left', 'right'].indexOf(wall) < 0) return null;
      out.wall = wall;
    }
    // S715: okno/drzwi bez ściany -> domyślnie back (to samo co parser regułowy)
    if (!out.wall && (kind === 'window' || kind === 'door')) out.wall = 'back';
    let pos = toNum(obj.pos);
    if (pos != null) {
      if (pos > 1 && pos <= 100) pos = pos / 100;
      if (pos < 0.02 || pos > 0.98) return null;
      out.pos = Math.round(pos * 1000) / 1000;
    }
    const w = toNum(obj.w);
    if (w != null && w >= 100 && w <= 5000) out.w = Math.round(w);
    if (kind === 'window' && obj.winType) out.winType = String(obj.winType).slice(0, 30);
    return out;
  }

  if (name === 'move') {
    const dx = toNum(obj.dx), dy = toNum(obj.dy), dz = toNum(obj.dz);
    if (dx == null && dy == null && dz == null) return null;
    const out = { intent: 'move', dx: dx || 0, dy: dy || 0, dz: dz || 0 };
    const target = cleanTarget(obj.target);
    if (target) out.target = target;
    return out;
  }

  if (name === 'rotate') {
    const axis = ['x', 'y', 'z'].includes(String(obj.axis || '').toLowerCase()) ? String(obj.axis).toLowerCase() : 'y';
    let deg = toNum(obj.deg);
    if (deg == null) deg = 90;
    if (Math.abs(deg) > 720) return null;
    const out = { intent: 'rotate', axis, deg };
    const target = cleanTarget(obj.target);
    if (target) out.target = target;
    return out;
  }

  if (name === 'select') {
    const target = cleanTarget(obj.target);
    if (!target) return null;
    return { intent: 'select', target };
  }

  if (name === 'focus') {
    const out = { intent: 'focus' };
    const target = cleanTarget(obj.target);
    if (target) out.target = target;
    return out;
  }

  if (name === 'delete') {
    const out = { intent: 'delete' };
    const target = cleanTarget(obj.target);
    if (target) out.target = target;
    return out;
  }

  if (name === 'move_to') {
    const landmark = normalizeLandmark(obj.landmark);
    if (!landmark) return null;
    const out = { intent: 'move_to', landmark };
    const target = cleanTarget(obj.target);
    if (target) out.target = target;
    if (landmark === 'przy') {
      const anchor = cleanTarget(obj.anchor);
      if (!anchor) return null;
      out.anchor = anchor;
    }
    if (landmark === 'rog') {
      if (obj.corner != null && String(obj.corner).trim()) {
        const corner = normalizeCorner(obj.corner);
        if (!corner) return null;
        out.corner = corner;
      }
      if (obj.nextCorner) out.nextCorner = true;
    }
    if (opts && opts.text != null && !moveToAllowedByText(out, opts.text)) return null;
    return out;
  }

  if (name === 'room') {
    const w = toNum(obj.w), d = toNum(obj.d);
    const h = obj.h != null ? toNum(obj.h) : 2500;
    if (w == null || d == null || w <= 0 || d <= 0 || w > 50000 || d > 50000) return null;
    if (h != null && (h <= 0 || h > 20000)) return null;
    return { intent: 'room', w, h: h || 2500, d };
  }

  if (name === 'view') {
    const mode = String(obj.mode || '').toLowerCase();
    if (['persp', 'iso', 'quad', 'top', 'front', 'side', 'left'].indexOf(mode) < 0) return null;
    return { intent: 'view', mode };
  }

  if (name === 'query') {
    const out = { intent: 'query', text: String(obj.text != null ? obj.text : '').slice(0, 500) };
    if (obj.answer != null) out.answer = String(obj.answer).slice(0, 500);
    return out;
  }
  return null;
}

/** Prompt systemowy dla modelu (EN/JSON — małe modele lepiej trzymają się schematu). */
export function buildAppContextPrompt() {
  return [
    'Stolarz app facts (answer ONLY from these facts; do not invent features; if unsure say "nie wiem"):',
    '- Stolarz is a 3D/2D furniture & room CAD, offline PWA. Modes: Rzut (2D plan, key 1), Konstrukcja (2), Ustawianie/Room (3), Prezentacja (4).',
    '- Furniture: left panel "Szablony" -> choose template; command tpl szafka width=800; or say "dodaj szafkę 80x220x60". Templates include cabinets, wardrobes, shelves, chests, desks, tables, beds, kitchen units.',
    '- Parts list / BOM: menu ☰ -> Warsztat -> Lista części (command bom) — boards, fittings, edge banding, pricing, offer, CSV, print, labels.',
    '- DRC / Kontrola projektu: menu ☰ -> Warsztat -> Kontrola (command drc) — checks collisions, blocked windows/doors, unsupported shelves, wrong hinges/runners, objects outside room.',
    '- Rozkrój płyt: menu ☰ -> Warsztat -> Rozkrój (command cut) — cut plan/optimization for boards, DXF. Shopping list: ☰ -> Warsztat -> Lista zakupów.',
    '- Render / export: view modes Photo/Raytrace (render menu) and ☰ -> Eksport (FBX, GLB, PNG, Blender render). Save: ☰ -> Projekt -> Zapisz.',
    '- Room: mode Ustawianie (key 3) -> panel Pokój, or command room 4000 2500 5000 (mm). Walls/openings/stairs: mode Rzut (key 1). Openings: panel Pokój or "dodaj okno do pomieszczenia" / command opening window wall=back.',
    '- Help: menu ☰ -> Pomoc -> Pomoc (command help) and Tryb nauki. The AI assistant is this floating chat: it understands Polish commands (move/rotate/open doors, templates, openings, shelves) and answers questions about Stolarz; model can be Qwen3 0.6B or 1.7B; preview button ⓘ shows details.',
    '- If asked about features not listed here, say you do not know and suggest checking Help (☰ -> Pomoc). Never invent menu paths, commands or prices.'
  ].join('\n');
}

/** Prompt systemowy (opts.compact = krótszy dla WASM; opts.qa = tryb pytań z kontekstem aplikacji). */
export function buildSystemPrompt(opts) {
  const o = opts || {};
  const compact = !!o.compact;
  const qa = !!o.qa;
  const schemas = compact ? [
    '{"intent":"move_to","target":"szafka","landmark":"pod_oknem|prawa_sciana|lewa_sciana|przednia_sciana|tylna_sciana|rog|przy","anchor":"lodowka (only przy)","corner":"lewy_przod|prawy_przod|lewy_tyl|prawy_tyl (rog)"}',
    '{"intent":"move","target":"szafka (opt)","dx":mm,"dy":mm,"dz":mm}',
    '{"intent":"rotate","target":"szafka (opt)","axis":"x|y|z","deg":90}',
    '{"intent":"select","target":"szafka"}', '{"intent":"focus","target":"szafka"}',
    '{"intent":"add_template","kind":"szafka|szafa|stol|krzeslo|regal|komoda|biurko|lozko|...","params":{"width":mm,"height":mm,"depth":mm}}',
    '{"intent":"add_opening","kind":"window|door|garage|roof","wall":"front|back|left|right (opt)"}',
    '{"intent":"toggle_open","action":"open|close|toggle","target":"szafka (opt)","opening":"door|window (opt)"}',
    '{"intent":"set_shelves","target":"szafka (opt)","count":3}',
    '{"intent":"add_template","kind":"szafa","params":{},"place":{"landmark":"rog|pod_oknem|prawa_sciana","corner":"lewy_przod|..."}}',
    '{"intent":"delete","target":"opt"}', '{"intent":"undo"}', '{"intent":"redo"}',
    '{"intent":"answer","text":"<Polish answer, natural tone, max 120 words>"}', '{"intent":"unknown"}',
    '{"intent":"query","text":"<original>","answer":"<short question in Polish>"}'
  ] : [
    '{"intent":"move_to","target":"szafka|szafa|stol|krzeslo|regal|komoda|biurko|lozko|...","landmark":"pod_oknem|prawa_sciana|lewa_sciana|przednia_sciana|tylna_sciana|rog|przy","anchor":"lodowka (only when landmark=przy)","corner":"lewy_przod|prawy_przod|lewy_tyl|prawy_tyl (optional for rog)"}',
    '{"intent":"select","target":"szafka"}',
    '{"intent":"focus","target":"szafka"}',
    '{"intent":"rotate","target":"szafka (optional)","axis":"x|y|z","deg":90}',
    '{"intent":"move","target":"szafka (optional)","dx":mm,"dy":mm,"dz":mm}',
    '{"intent":"add_template","kind":"szafka|szafa|szafa-przesuwna|regal|komoda|rtv|nocna|szafka-wiszaca|witryna|slupek|biurko|biurko-sz|lozko|stol|krzeslo|polka-wiszaca|szafka-kuchenna|szuflady-kuchnia|blat|lamele|szafka-przedpokoj|szafka-cargo|szafka-cargo-wysoka|szafka-pod-piekarnik","params":{"width":mm,"height":mm,"depth":mm}}',
    '{"intent":"add_opening","kind":"window|door|garage|roof","wall":"front|back|left|right (optional)","pos":0.5,"winType":"double (optional for window)"}',
    '{"intent":"toggle_open","action":"open|close|toggle","target":"szafka (optional)","opening":"door|window (optional)"}',
    '{"intent":"set_shelves","target":"szafka (optional)","count":3,"delta":1}',
    '{"intent":"add_template","kind":"szafa","params":{},"place":{"landmark":"rog|pod_oknem|prawa_sciana|przy","anchor":"lodowka (przy)","corner":"lewy_przod|..."}}',
    '{"intent":"delete","target":"optional"}', '{"intent":"undo"}', '{"intent":"redo"}',
    '{"intent":"room","w":mm,"h":mm,"d":mm}',
    '{"intent":"view","mode":"persp|iso|quad|top|front|side"}',
    '{"intent":"answer","text":"<Polish answer, natural tone, max 120 words>"}',
    '{"intent":"unknown"}',
    '{"intent":"query","text":"<original>","answer":"<short question in Polish>"}'
  ];
  const lines = [
    'You translate Polish furniture / room commands AND answer short questions for the Stolarz app.',
    'Reply with JSON only. No markdown, no commentary.',
    'Never calculate coordinates, distances or geometry. Only choose an intent, a target and a landmark. The app computes positions deterministically.',
    'Intents (use exact keys):'
  ].concat(schemas);
  if (qa) {
    lines.push('The user is asking a QUESTION. Do NOT return a command intent. Answer in Polish as {"intent":"answer","text":"<answer>"}: natural, friendly conversational tone, concise but informative (up to ~120 words when useful, shorter for simple questions). Use ONLY the Stolarz facts below; do not invent features, menu paths, commands or prices. If unsure, say "nie wiem" and suggest checking Help (☰ -> Pomoc).');
    lines.push(buildAppContextPrompt());
  }
  if (compact) {
    lines.push('History is ONLY for pronouns ("ją/jej/go/ten mebel") -> target/selection. NEVER copy landmarks, anchors or walls from history.');
  } else {
    lines.push('Conversation context: the prompt may include recent history and the last target/selection. Use history ONLY to resolve pronouns ("ją/jej/go/ten mebel") to a target or omitted target (current selection). NEVER copy a landmark, wall, corner or anchor from previous turns: use move_to/add landmark ONLY if the current user message explicitly mentions it (e.g. "pod oknem", "przy prawej ścianie", "w rogu", "przy lodówce").');
  }
  lines.push('For greetings, thanks, smalltalk, or unrelated/unknown input reply {"intent":"unknown"}. Never copy a few-shot example as an answer for unrelated text.');
  lines.push('Polish landmark mapping: "pod oknem"→pod_oknem; "przy prawej ścianie"→prawa_sciana; "przy lewej ścianie"→lewa_sciana; "przy przedniej ścianie"→przednia_sciana; "przy tylnej ścianie"→tylna_sciana; "w rogu"→rog; "przy lodówce / obok stołu"→przy + anchor.');
  lines.push('Examples:');
  const examples = compact ? [
    '"przestaw szafkę pod okno" → {"intent":"move_to","target":"szafka","landmark":"pod_oknem"}',
    '"obróć szafkę o 90 stopni" → {"intent":"rotate","target":"szafka","axis":"y","deg":90}',
    '"podnieś szafkę o 20 cm" → {"intent":"move","target":"szafka","dx":0,"dy":200,"dz":0}',
    '"dodaj okno do pomieszczenia" → {"intent":"add_opening","kind":"window","wall":"back"}',
    '"otwórz drzwi szafki" → {"intent":"toggle_open","action":"open","target":"szafka"}'
  ] : [
    '"przestaw szafkę pod okno" → {"intent":"move_to","target":"szafka","landmark":"pod_oknem"}',
    '"ustaw szafkę przy prawej ścianie" → {"intent":"move_to","target":"szafka","landmark":"prawa_sciana"}',
    '"przestaw stół pod okno" → {"intent":"move_to","target":"stol","landmark":"pod_oknem"}',
    '"obróć szafkę o 90 stopni" → {"intent":"rotate","target":"szafka","axis":"y","deg":90}',
    '"postaw szafkę przy lodówce" → {"intent":"move_to","target":"szafka","landmark":"przy","anchor":"lodowka"}',
    '"ustaw szafkę w lewym przednim rogu" → {"intent":"move_to","target":"szafka","landmark":"rog","corner":"lewy_przod"}',
    '"dodaj okno do pomieszczenia" → {"intent":"add_opening","kind":"window","wall":"back"}',
    '"dodaj drzwi na prawej ścianie" → {"intent":"add_opening","kind":"door","wall":"right"}',
    '"podnieś szafkę o 20 cm" → {"intent":"move","target":"szafka","dx":0,"dy":200,"dz":0}',
    '"otwórz drzwi szafki" → {"intent":"toggle_open","action":"open","target":"szafka"}'
  ];
  if (qa) examples.push('"co to DRC?" → {"intent":"answer","text":"DRC to kontrola projektu: menu ☰ → Warsztat → Kontrola (komenda drc)."}');
  lines.push.apply(lines, examples);
  lines.push('Axes: left=-X, right=+X, front=+Z, back=-Z, up=+Y, down=-Y. Units: millimetres. "obróć o N stopni" means relative rotation around Y by default. "podnieś/opuść o N cm" = move dy +N/-N mm.');
  lines.push('If the command is unclear or lacks a target/anchor, return {"intent":"query","text":"<original>","answer":"<short clarification question in Polish>"}.');
  return lines.join('\n');
}

export function parseJsonLoose(out) {
  if (out && typeof out === 'object') return out;
  let s = String(out == null ? '' : out).trim();
  if (!s) return null;
  s = s.replace(/^\`\`\`(?:json)?\s*/i, '').replace(/\`\`\`\s*$/i, '').trim();
  try { return JSON.parse(s); } catch (e) {}
  const first = s.indexOf('{');
  const last = s.lastIndexOf('}');
  if (first >= 0 && last > first) {
    try { return JSON.parse(s.slice(first, last + 1)); } catch (e) {}
  }
  return null;
}

/** Krótki kontekst rozmowy: ostatnie 4 tury (8 wiadomości; WASM max 2 tury = 4) + ostatni target. */
export function formatHistoryPrompt(history, ctx, opts) {
  const o = opts || {};
  const compact = !!o.compact;
  const maxMessages = o.maxMessages != null ? Number(o.maxMessages) : (compact ? 4 : 8);
  const maxLen = compact ? 160 : 300;
  const arr = (Array.isArray(history) ? history : [])
    .filter((m) => m && (m.content != null || m.text != null))
    .map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content != null ? m.content : m.text).replace(/\s+/g, ' ').trim().slice(0, maxLen)
    }))
    .filter((m) => m.content);
  const recent = arr.slice(-maxMessages);
  const lines = [];
  if (recent.length) {
    lines.push(compact
      ? 'Recent history (ONLY to resolve "ją/jej/go/ten mebel" → target; NEVER copy landmarks/anchors):'
      : 'Recent conversation (oldest first). Use history ONLY to resolve pronouns like "ją/jej/go/ten mebel" to a target; NEVER copy landmarks, walls, corners or anchors from previous turns — use a landmark/anchor ONLY if the current user message explicitly mentions it:');
    recent.forEach((m) => lines.push((m.role === 'user' ? 'User: ' : 'Assistant: ') + m.content));
  }
  const lastTarget = ctx && ctx.lastTarget ? String(ctx.lastTarget).slice(0, 80) : '';
  if (lastTarget) lines.push('Last target/selection: ' + lastTarget + '. If the user says "ją/jej/go/ten mebel", use that target or omit target to act on the current selection. Do not reuse old landmarks/anchors.');
  return lines.length ? '\n\n' + lines.join('\n') : '';
}

/** Pełna ścieżka z diagnostyką: reguły → (opcjonalnie) model + walidacja + 1 retry.
 *  Zwraca też debug: źródło, model/device/dtype (z opts.providerInfo), surowy output, próby, intencję, błędy, czas ms. */
export async function interpretDetailed(text, opts) {
  const t0 = Date.now();
  const ctx = (opts && opts.context) || {};
  const providerInfo = (opts && opts.providerInfo) || null;
  const rule = parse(text, ctx);
  if (rule) {
    return {
      ok: true, intent: Object.assign({ source: 'rules' }, rule), source: 'rules',
      debug: {
        source: 'rules', provider: null, model: providerInfo, rawOutput: null, attempts: [],
        intent: Object.assign({}, rule), error: null, reason: null, ms: Date.now() - t0
      }
    };
  }
  const name = (opts && opts.provider) || activeProvider;
  const fn = name && PROVIDERS.get(name);
  if (!fn) {
    return {
      ok: false, reason: 'no_provider',
      debug: { source: 'none', provider: null, model: providerInfo, rawOutput: null, attempts: [], intent: null, error: null, reason: 'no_provider', ms: Date.now() - t0 }
    };
  }
  const qa = looksLikeQuestion(text);
  const wasm = !!(providerInfo && providerInfo.device === 'wasm');
  const basePrompt = buildSystemPrompt({ compact: wasm, qa }) + formatHistoryPrompt(opts && opts.history, ctx, { compact: wasm });
  const retries = (opts && opts.retries != null) ? Math.max(0, Number(opts.retries) || 0) : 1;
  let lastError = null;
  let lastRaw = null;
  const attempts = [];
  for (let i = 0; i <= retries; i++) {
    let sys = basePrompt;
    if (i > 0) {
      sys += '\n\nIMPORTANT: Your previous reply was invalid (wrong JSON, invalid fields, or it used a landmark/anchor not present in the current user message). Reply with ONE valid JSON object matching the schema only. No markdown, no explanation.';
      if (qa) sys += ' The user is asking a QUESTION: reply only {"intent":"answer","text":"..."} or {"intent":"unknown"}; do not return a command.';
    }
    let out;
    try {
      out = await fn(sys, text);
    } catch (e) {
      const msg = String((e && e.message) || e);
      attempts.push({ attempt: i + 1, error: msg });
      if (/MODEL_NOT_READY|not[_ ]?ready|model.*not.*load/i.test(msg)) {
        return {
          ok: false, reason: 'model_not_ready', error: msg, provider: name,
          debug: { source: 'llm:' + name, provider: name, model: providerInfo, rawOutput: null, attempts, intent: null, error: msg, reason: 'model_not_ready', ms: Date.now() - t0 }
        };
      }
      lastError = msg;
      lastRaw = null;
      continue;
    }
    lastRaw = (typeof out === 'string') ? out : JSON.stringify(out);
    const rawTrim = String(lastRaw == null ? '' : lastRaw).trim();
    if (!rawTrim) {
      lastRaw = '';
      attempts.push({ attempt: i + 1, raw: '', valid: false, intent: null, error: 'empty_output' });
      lastError = 'empty_output';
      continue;
    }
    let obj = parseJsonLoose(out);
    if (Array.isArray(obj) && obj.length === 1) obj = obj[0];
    if (obj == null) {
      // W trybie Q&A zwykły tekst (bez JSON) też może być odpowiedzią — nie karzemy małego modelu.
      if (qa && !/^[\[{]/.test(rawTrim)) {
        const v = validateIntent({ intent: 'answer', text: rawTrim }, { text });
        if (v) {
          attempts.push({ attempt: i + 1, raw: lastRaw, valid: true, intent: v, error: null });
          return {
            ok: true, intent: Object.assign({ source: 'llm:' + name }, v), source: 'llm:' + name, provider: name, attempts: i + 1,
            debug: { source: 'llm:' + name, provider: name, model: providerInfo, rawOutput: lastRaw, attempts, intent: v, error: null, reason: null, ms: Date.now() - t0 }
          };
        }
      }
      attempts.push({ attempt: i + 1, raw: lastRaw, valid: false, intent: null, error: 'parse_error' });
      lastError = 'parse_error';
      continue;
    }
    let v = validateIntent(obj, { text });
    if (v && qa && ['answer', 'unknown', 'query'].indexOf(v.intent) < 0) v = null;
    attempts.push({ attempt: i + 1, raw: lastRaw, valid: !!v, intent: v || null, error: v ? null : 'invalid_intent' });
    if (v) {
      return {
        ok: true, intent: Object.assign({ source: 'llm:' + name }, v), source: 'llm:' + name, provider: name, attempts: i + 1,
        debug: {
          source: 'llm:' + name, provider: name, model: providerInfo, rawOutput: lastRaw, attempts,
          intent: v, error: null, reason: null, ms: Date.now() - t0
        }
      };
    }
    lastError = 'invalid_intent';
  }
  const reason = (lastError === 'invalid_intent' || lastError === 'empty_output' || lastError === 'parse_error') ? 'invalid_response' : 'provider_error';
  return {
    ok: false,
    reason,
    error: lastError,
    provider: name,
    debug: { source: 'llm:' + name, provider: name, model: providerInfo, rawOutput: lastRaw, attempts, intent: null, error: lastError, reason, ms: Date.now() - t0 }
  };
}

/** Pełna ścieżka: reguły → (opcjonalnie) model. Zwraca intencję lub null. */
export async function interpret(text, opts) {
  const r = await interpretDetailed(text, opts);
  return r.ok ? r.intent : null;
}
