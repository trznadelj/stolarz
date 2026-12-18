// nlp.js — język naturalny (PL) → intencja → istniejące komendy Stolarza.
// Warstwa przygotowana pod podłączenie modelu językowego (LLM) w przeglądarce lub przez API:
//   1) parser regułowy (parse) — działa zawsze, offline, bez modelu;
//   2) rejestr providerów LLM (registerProvider / setProvider / interpret) — model tłumaczy
//      swobodne zdanie na JSON intencji (patrz buildSystemPrompt + validateIntent).
// Model NIGDY nie liczy geometrii — zwraca intencję, którą wykonują komendy (toCommands → runCommand).
// Pliki modeli nie należą do repo (patrz .gitignore: *.gguf, *.onnx, public/models-llm/).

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

const norm = (s) => String(s || '').toLowerCase()
  .replace(/ą/g, 'a').replace(/ć/g, 'c').replace(/ę/g, 'e').replace(/ł/g, 'l').replace(/ń/g, 'n')
  .replace(/ó/g, 'o').replace(/ś/g, 's').replace(/ź/g, 'z').replace(/ż/g, 'z')
  .replace(/[,.](?=\d{1,2}\b)/g, '.');

// Synonimy nazw szablonów (deterministyczne wzorce).
const TPL_SYNONYMS = [
  [/szaf[aey]?\s*przesuwn|przesuwn|szafa-przesuwna/, 'szafa-przesuwna'],
  [/piekarnik|szafk[aey]?\s*pod\s*piekarnik/, 'szafka-pod-piekarnik'],
  [/cargo|spizar/, 'szafka-cargo'],
  [/szafk[aey]?\s*kuchenn|kuchenn/, 'szafka-kuchenna'],
  [/szuflady\s*kuchenn|szuflad.*kuchni/, 'szuflady-kuchnia'],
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

function matchTemplate(text) {
  for (const [re, kind] of TPL_SYNONYMS) if (re.test(text)) return kind;
  return null;
}

const DIRS = { lewo: [-1, 0, 0], prawo: [1, 0, 0], przod: [0, 0, 1], tyl: [0, 0, -1], gora: [0, 1, 0], dol: [0, -1, 0], gore: [0, 1, 0] };
const VIEW_WORDS = [['z gory', 'top'], ['gory', 'top'], ['izometr', 'iso'], ['izo', 'iso'], ['perspektyw', 'persp'], ['cztery', 'quad'], ['4 widoki', 'quad'], ['przod', 'front'], ['bok', 'side'], ['lewo', 'side']];

/** Regułowy parser języka naturalnego → intencja (lub null). */
export function parse(text) {
  const raw = String(text || '').trim();
  const s = norm(raw);
  if (!s) return null;

  // pytania o poradę („gdzie ustawić szafkę?”) → obsługa przez LLM/podpowiedź
  if (/^(gdzie|jak|czy|co|pomoz|podpowiedz|doradz)\b/.test(s)) {
    if (/pomoc|co potrafisz|komendy/.test(s)) return { intent: 'help' };
    return { intent: 'query', text: raw };
  }
  if (/^(pomoc|help|co potrafisz|lista komend)/.test(s)) return { intent: 'help' };

  // dodaj / wstaw / postaw [szablon] [wymiary]
  let m = s.match(/^(dodaj|wstaw|postaw|staw|poloz|umiesc)\s+(.*)$/);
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
    if (kind) return { intent: 'add_template', kind, params };
  }

  // przesuń o N [cm] w lewo/prawo/przód/tył/górę/dół
  m = s.match(/^(przesun|przenies|odsun|przesun)\s+(?:o\s+)?(\d+(?:\.\d+)?)\s*(mm|cm|m)?\s*(?:w\s+)?(lewo|prawo|przod|tyl|gore|gora|dol)\b/);
  if (m) {
    const dist = Math.round(toMm(m[2], m[3]) || 0);
    const d = DIRS[m[4]] || [0, 0, 0];
    return { intent: 'move', dx: d[0] * dist, dy: d[1] * dist, dz: d[2] * dist };
  }

  // obróć [o] [90] [stopni] [wokół x/y/z]
  m = s.match(/^(obroc|skrec|obroc\s+o)\s*(?:o\s+)?(\d+)?\s*(?:st\w*)?(?:\s*(?:wokol|wzgl|po)\s*(?:osi\s*)?([xyz]))?/);
  if (m) {
    const deg = m[2] ? Number(m[2]) : 90;
    const axis = m[3] || (/wokol\s*x/.test(s) ? 'x' : (/wokol\s*z/.test(s) ? 'z' : 'y'));
    return { intent: 'rotate', axis, deg };
  }

  if (/^(usun|skasuj|wykasuj|delete)\b/.test(s)) return { intent: 'delete' };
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
export function toCommands(intent) {
  if (!intent || !intent.intent) return [];
  switch (intent.intent) {
    case 'add_template': {
      const kv = Object.keys(intent.params || {}).map((k) => k + '=' + intent.params[k]);
      return ['tpl ' + intent.kind + (kv.length ? ' ' + kv.join(' ') : '')];
    }
    case 'move': return ['move ' + (Math.round(intent.dx) || 0) + ' ' + (Math.round(intent.dy) || 0) + ' ' + (Math.round(intent.dz) || 0)];
    case 'rotate': return ['rotate ' + (intent.axis || 'y') + ' ' + (Number(intent.deg) || 90)];
    case 'delete': return ['delete'];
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
  if (intent.intent === 'query') {
    return (opts && opts.onQuery) ? opts.onQuery(intent.text) : null;
  }
  const cmds = toCommands(intent);
  if (!cmds.length) return null;
  return cmds.map((c) => String(runCommand(c) || '')).filter(Boolean).join('\n');
}

/** Walidacja intencji zwróconej przez model (minimalny kontrakt JSON). */
export function validateIntent(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const allowed = ['add_template', 'move', 'rotate', 'delete', 'undo', 'redo', 'room', 'view', 'help', 'query'];
  if (allowed.indexOf(obj.intent) < 0) return null;
  return obj;
}

/** Prompt systemowy dla modelu (EN/JSON — małe modele lepiej trzymają się schematu). */
export function buildSystemPrompt() {
  return [
    'You translate Polish interior-design / furniture commands into a single JSON intent for the Stolarz app.',
    'Reply with JSON only, no text. Available intents:',
    '{"intent":"add_template","kind":"szafka|szafa|szafa-przesuwna|regal|komoda|rtv|nocna|szafka-wiszaca|witryna|slupek|biurko|biurko-sz|lozko|stol|krzeslo|polka-wiszaca|szafka-kuchenna|szuflady-kuchnia|blat|lamele|szafka-przedpokoj|szafka-cargo|szafka-cargo-wysoka|szafka-pod-piekarnik","params":{"width":mm,"height":mm,"depth":mm}}',
    '{"intent":"move","dx":mm,"dy":mm,"dz":mm}',
    '{"intent":"rotate","axis":"x|y|z","deg":90}',
    '{"intent":"delete"}', '{"intent":"undo"}', '{"intent":"redo"}',
    '{"intent":"room","w":mm,"h":mm,"d":mm}',
    '{"intent":"view","mode":"persp|iso|quad|top|front|side"}',
    '{"intent":"query","text":"...", "answer":"krótka odpowiedź po polsku"}',
    'Axes: left = -X, right = +X, front = +Z, back = -Z, up = +Y, down = -Y. Units: millimetres.',
    'If unsure, return {"intent":"query","text":"<original>","answer":"<ask for clarification in Polish>"}.'
  ].join('\n');
}

/** Pełna ścieżka: reguły → (opcjonalnie) model. Zwraca intencję lub null. */
export async function interpret(text, opts) {
  const rule = parse(text);
  if (rule) return Object.assign({ source: 'rules' }, rule);
  const name = (opts && opts.provider) || activeProvider;
  const fn = name && PROVIDERS.get(name);
  if (!fn) return null;
  try {
    const out = await fn(buildSystemPrompt(), text);
    const obj = (typeof out === 'string') ? JSON.parse(out) : out;
    const v = validateIntent(obj);
    return v ? Object.assign({ source: 'llm:' + name }, v) : null;
  } catch (e) {
    return null;
  }
}
