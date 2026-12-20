// photo-quote.js — logika prototypu „Wycena ze zdjęcia” (eksperymentalne), bez DOM.
// Czyste funkcje: prompt dla modelu vision, parsowanie/walidacja JSON (parseJsonLoose + walidator),
// normalizacja szerokości do ściany, prowizoryczna wycena (pricing.js) i mapowanie na moduły kuchni.
// Warstwa UI: photo-quote-ui.js. Testy: scripts/tests/photo-quote.test.mjs (bez sieci).
import { parseJsonLoose } from './nlp.js';
import * as pricing from './pricing.js';
import { HANDLES } from './handles.js';
import { DRAWER_SYSTEMS, drawerSystemById } from './drawer-systems.js';

export const MODULE_TYPES = [
  'base_door', 'base_drawers', 'base_corner', 'sink', 'hob', 'oven', 'dishwasher', 'fridge',
  'tall', 'wall_door', 'wall_open', 'wall_glass', 'hood', 'shelf', 'other'
];

export const FRONT_STYLES = ['flat', 'framed', 'glass', 'none', 'unknown'];

export const CONFIDENCE_THRESHOLD = 0.7;
export const DEFAULT_MODULE_WIDTH_MM = 600;
export const DEFAULT_MATERIAL = { id: 'm-white18', name: 'Biała', thickness: 18, price: 36 };

// Uproszczona geometria do wyceny wstępnej (zgodnie z wnioskami eksperymentu):
// korpus ~ szerokość × 72 cm wysokości, głębokość 60 cm; fronty ~ szerokość × 72 cm.
export const QUOTE_GEOM = {
  carcassHeightM: 0.72,
  carcassDepthM: 0.60,
  frontHeightM: 0.72,
  hingesPerDoor: 2,
  laborHoursPerModule: 1.0,
  laborHoursPerDoor: 0.35,
  laborHoursPerDrawer: 0.45
};

const TYPE_DEFAULTS = {
  base_door: { width_mm: 600, doors: 1, drawers: 0, height_mm: 720 },
  base_drawers: { width_mm: 600, doors: 0, drawers: 3, height_mm: 720 },
  base_corner: { width_mm: 900, doors: 0, drawers: 0, height_mm: 720 },
  sink: { width_mm: 800, doors: 2, drawers: 0, height_mm: 720 },
  hob: { width_mm: 600, doors: 1, drawers: 0, height_mm: 720 },
  oven: { width_mm: 600, doors: 0, drawers: 0, height_mm: 720 },
  dishwasher: { width_mm: 600, doors: 0, drawers: 0, height_mm: 820 },
  fridge: { width_mm: 900, doors: 0, drawers: 0, height_mm: 1800 },
  tall: { width_mm: 600, doors: 2, drawers: 0, height_mm: 2100 },
  wall_door: { width_mm: 600, doors: 2, drawers: 0, height_mm: 720 },
  wall_open: { width_mm: 600, doors: 0, drawers: 0, height_mm: 720 },
  wall_glass: { width_mm: 600, doors: 2, drawers: 0, height_mm: 720 },
  hood: { width_mm: 600, doors: 1, drawers: 0, height_mm: 360 },
  shelf: { width_mm: 600, doors: 0, drawers: 0, height_mm: 300 },
  other: { width_mm: 600, doors: 0, drawers: 0, height_mm: 720 }
};

const TYPE_ALIASES = {
  base: 'base_door',
  basecabinet: 'base_door',
  base_cabinet: 'base_door',
  drawers: 'base_drawers',
  base_drawer: 'base_drawers',
  corner: 'base_corner',
  sink_base: 'sink',
  sinkbase: 'sink',
  cooktop: 'hob',
  stove: 'hob',
  oven_cabinet: 'oven',
  dishwasher_space: 'dishwasher',
  fridge_housing: 'fridge',
  refrigerator: 'fridge',
  fridge_tall: 'fridge',
  tall_unit: 'tall',
  pantry: 'tall',
  wardrobe: 'tall',
  wall: 'wall_door',
  wall_cabinet: 'wall_door',
  wall_unit: 'wall_door',
  upper_cabinet: 'wall_door',
  upper: 'wall_door',
  wall_open_shelf: 'wall_open',
  open_shelf: 'wall_open',
  glass_cabinet: 'wall_glass',
  wall_glass_door: 'wall_glass',
  vitrine: 'wall_glass',
  extractor: 'hood',
  hood_cabinet: 'hood',
  shelves: 'shelf',
  shelf_unit: 'shelf'
};

const STYLE_ALIASES = {
  smooth: 'flat', plain: 'flat', slab: 'flat', handleless: 'flat', gladki: 'flat', gładki: 'flat',
  frame: 'framed', shaker: 'framed', ramowy: 'framed',
  szklany: 'glass', glass_front: 'glass',
  brak: 'none', open: 'none', bez_frontu: 'none'
};

const NO_FRONT_TYPES = new Set(['fridge', 'dishwasher', 'wall_open', 'shelf']);
const WALL_ZONE_TYPES = new Set(['wall_door', 'wall_open', 'wall_glass', 'hood', 'shelf']);
const BASE_ZONE_TYPES = new Set(['base_door', 'base_drawers', 'base_corner', 'sink', 'hob', 'oven', 'dishwasher', 'fridge', 'tall']);

export const API_PRESETS = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com',
    models: ['deepseek-flash', 'deepseek-chat', 'deepseek-reasoner']
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    models: ['deepseek/deepseek-v4.1-flash-1214', 'google/gemini-flash-1.5', 'openai/gpt-4o-mini']
  }
];

export const MODEL_SUGGESTIONS = [
  'deepseek-flash', 'deepseek-chat', 'deepseek/deepseek-v4.1-flash-1214',
  'gemini-flash', 'google/gemini-flash-1.5', 'gpt-4o-mini', 'openai/gpt-4o-mini'
];

export const DEFAULT_SETTINGS = {
  baseUrl: 'https://api.deepseek.com',
  model: 'deepseek-flash',
  apiKey: ''
};

export const STORAGE_KEYS = {
  baseUrl: 'stolarz_pq_api_base',
  model: 'stolarz_pq_api_model',
  apiKey: 'stolarz_pq_api_key'
};

export function presetById(id) {
  return API_PRESETS.find((p) => p.id === id) || null;
}

export function findPresetByBaseUrl(baseUrl) {
  const normalized = String(baseUrl || '').trim().replace(/\/+$/, '').toLowerCase();
  return API_PRESETS.find((p) => p.baseUrl.toLowerCase() === normalized) || null;
}

function getStorage(storage) {
  if (storage) return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
}

export function loadSettings(storage) {
  const s = getStorage(storage);
  const out = Object.assign({}, DEFAULT_SETTINGS);
  if (!s) return out;
  try {
    const base = s.getItem(STORAGE_KEYS.baseUrl);
    const model = s.getItem(STORAGE_KEYS.model);
    const key = s.getItem(STORAGE_KEYS.apiKey);
    if (base) out.baseUrl = base;
    if (model) out.model = model;
    if (key) out.apiKey = key;
  } catch (e) {}
  return out;
}

export function saveSettings(settings, storage) {
  const s = getStorage(storage);
  const src = settings || {};
  const next = {
    baseUrl: String(src.baseUrl || DEFAULT_SETTINGS.baseUrl).trim() || DEFAULT_SETTINGS.baseUrl,
    model: String(src.model || DEFAULT_SETTINGS.model).trim() || DEFAULT_SETTINGS.model,
    apiKey: String(src.apiKey || '').trim()
  };
  if (s) {
    try {
      s.setItem(STORAGE_KEYS.baseUrl, next.baseUrl);
      s.setItem(STORAGE_KEYS.model, next.model);
      if (next.apiKey) s.setItem(STORAGE_KEYS.apiKey, next.apiKey);
      else s.removeItem(STORAGE_KEYS.apiKey);
    } catch (e) {}
  }
  return next;
}

export function clearApiKey(storage) {
  const s = getStorage(storage);
  if (s) { try { s.removeItem(STORAGE_KEYS.apiKey); } catch (e) {} }
  return true;
}

function toNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const s = v.trim().replace(',', '.');
    if (!s) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function positive(v) {
  const n = toNumber(v);
  return n != null && n > 0 ? n : null;
}

function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
function round2(n) { const v = Math.round((Number(n) || 0) * 100) / 100; return Object.is(v, -0) ? 0 : v; }

function normalizeType(raw) {
  if (typeof raw !== 'string') return { type: 'other', unknown: true };
  const s = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (MODULE_TYPES.indexOf(s) >= 0) return { type: s, unknown: false };
  if (TYPE_ALIASES[s]) return { type: TYPE_ALIASES[s], unknown: false };
  return { type: 'other', unknown: true };
}

function normalizeStyle(raw) {
  if (typeof raw !== 'string') return 'unknown';
  const s = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (FRONT_STYLES.indexOf(s) >= 0) return s;
  if (STYLE_ALIASES[s]) return STYLE_ALIASES[s];
  return 'unknown';
}

function normalizeCount(v, def, max) {
  const n = toNumber(v);
  if (n == null) return def;
  return clamp(Math.round(n), 0, max);
}

function toStringArray(v, max) {
  const out = [];
  if (Array.isArray(v)) {
    v.forEach((x) => {
      if (x == null) return;
      const s = typeof x === 'string' ? x.trim() : String(x).trim();
      if (s) out.push(s.slice(0, 240));
    });
  } else if (typeof v === 'string' && v.trim()) {
    out.push(v.trim().slice(0, 240));
  }
  return out.slice(0, max || 12);
}

function defaultWidthFor(type) {
  const d = TYPE_DEFAULTS[type] || TYPE_DEFAULTS.other;
  return d.width_mm;
}

function normalizeModule(raw, index, warnings, usedIds) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    warnings.push('module_' + (index + 1) + ':not_object');
    return null;
  }
  const tinfo = normalizeType(raw.type);
  const type = tinfo.type;
  if (tinfo.unknown) warnings.push('module_' + (index + 1) + ':unknown_type');
  const def = TYPE_DEFAULTS[type] || TYPE_DEFAULTS.other;

  let width = positive(raw.width_mm);
  if (width != null && width < 100) width *= 10; // modele czasem podają cm w polu width_mm
  if (width == null) {
    const cm = positive(raw.width_est_cm) != null ? positive(raw.width_est_cm) : positive(raw.width_cm);
    if (cm != null) width = cm * 10;
  }
  if (width == null || !(width >= 100 && width <= 4000)) {
    width = defaultWidthFor(type);
    warnings.push('module_' + (index + 1) + ':width_default');
  }
  width = Math.round(width);

  let height = positive(raw.height_mm);
  if (height == null) height = positive(raw.height);
  if (height == null || height < 50 || height > 4500) height = def.height_mm;
  height = Math.round(height);

  const doors = normalizeCount(raw.doors, def.doors, 4);
  const drawers = normalizeCount(raw.drawers, def.drawers, 8);
  const front_style = normalizeStyle(raw.front_style);
  if (front_style === 'unknown' && raw.front_style != null && String(raw.front_style).trim() !== '') {
    warnings.push('module_' + (index + 1) + ':unknown_front_style');
  }

  let confidence = toNumber(raw.confidence);
  if (confidence == null) {
    confidence = 0.5;
    warnings.push('module_' + (index + 1) + ':confidence_default');
  } else {
    if (confidence > 1 && confidence <= 100) confidence /= 100;
    confidence = clamp(confidence, 0, 1);
  }

  const rawId = typeof raw.id === 'string' || typeof raw.id === 'number' ? String(raw.id).trim().slice(0, 40) : '';
  let id = rawId || ('m' + (index + 1));
  if (usedIds.has(id)) {
    let k = 2;
    while (usedIds.has(id + '_' + k)) k++;
    id = id + '_' + k;
  }
  usedIds.add(id);

  const material_guess = raw.material_guess != null ? String(raw.material_guess).trim().slice(0, 80) : '';
  const notes = raw.notes != null ? String(raw.notes).trim().slice(0, 240) : '';

  return {
    id, type, width_mm: width, height_mm: height, doors, drawers,
    front_style, material_guess, confidence: Math.round(confidence * 1000) / 1000, notes
  };
}

/** Waliduje i normalizuje odpowiedź modelu. Zwraca null, gdy brak tablicy modules. */
export function validatePhotoQuote(raw, opts) {
  let obj = raw;
  if (typeof obj === 'string') obj = parseJsonLoose(obj);
  if (Array.isArray(obj) && obj.length === 1 && obj[0] && typeof obj[0] === 'object') obj = obj[0];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  if (!Array.isArray(obj.modules)) return null;

  const warnings = [];
  const usedIds = new Set();
  const modules = [];
  obj.modules.forEach((m, i) => {
    const norm = normalizeModule(m, i, warnings, usedIds);
    if (norm) modules.push(norm);
  });

  const o = opts || {};
  const inputWall = positive(o.wallWidthMm);
  const modelWall = positive(obj.wall_width_mm);
  if (inputWall && modelWall && Math.abs(modelWall - inputWall) / inputWall > 0.05) {
    warnings.push('wall_width_mismatch');
  }
  const wall_width_mm = inputWall || modelWall || null;
  const wall_width_source = inputWall ? 'input' : (modelWall ? 'model' : null);

  return {
    wall_width_mm,
    wall_width_source,
    modules,
    assumptions: toStringArray(obj.assumptions, 12),
    issues: toStringArray(obj.issues, 12),
    needs_better_photo: obj.needs_better_photo === true || obj.needs_better_photo === 'true' || obj.needs_better_photo === 1,
    warnings
  };
}

/** Parsuje tekst (JSON, także w bloku markdown) i waliduje. Zwraca { ok, data } lub { ok:false, error }. */
export function parsePhotoQuoteResponse(text, opts) {
  const obj = parseJsonLoose(text);
  if (obj == null) return { ok: false, error: 'parse_error' };
  const data = validatePhotoQuote(obj, opts);
  if (!data) return { ok: false, error: 'invalid_schema' };
  return { ok: true, data };
}

/** Buduje prompt systemowy dla modelu vision. */
export function buildPrompt(opts) {
  const o = opts || {};
  const widthMm = positive(o.widthMm);
  const condition = o.condition === 'renovation' ? 'renovation' : 'ready';
  const langName = o.lang === 'en' ? 'English' : 'Polish';
  const lines = [];
  lines.push('You are a kitchen surveyor preparing a preliminary quote for a carpentry workshop.');
  lines.push('Analyse the attached kitchen photo and return ONLY one JSON object. No markdown, no comments, no text before or after the JSON.');
  lines.push('');
  lines.push('JSON schema (use exact keys and enum values):');
  lines.push('{');
  lines.push('  "wall_width_mm": number | null,');
  lines.push('  "modules": [');
  lines.push('    {');
  lines.push('      "id": "m1",');
  lines.push('      "type": "' + MODULE_TYPES.join('|') + '",');
  lines.push('      "width_mm": number,');
  lines.push('      "width_est_cm": number,');
  lines.push('      "height_mm": number | null,');
  lines.push('      "doors": number,');
  lines.push('      "drawers": number,');
  lines.push('      "front_style": "' + FRONT_STYLES.join('|') + '",');
  lines.push('      "material_guess": "short text or unknown",');
  lines.push('      "confidence": number,');
  lines.push('      "notes": "short text"');
  lines.push('    }');
  lines.push('  ],');
  lines.push('  "assumptions": ["short text"],');
  lines.push('  "needs_better_photo": boolean,');
  lines.push('  "issues": ["short text"]');
  lines.push('}');
  lines.push('');
  lines.push('Rules:');
  lines.push('- List modules from left to right along the visible wall run(s). One module = one cabinet or appliance space. Do not list countertop, plinth, handles or decorations as modules.');
  lines.push('- type meanings: base_door = base cabinet with hinged door(s); base_drawers = base cabinet with drawer fronts; base_corner = corner base unit; sink = base unit under sink; hob = base unit under cooktop; oven = oven housing; dishwasher = dishwasher space; fridge = fridge or fridge housing; tall = tall/pantry unit; wall_door = wall cabinet with doors; wall_open = open wall shelf unit; wall_glass = wall cabinet with glass front; hood = cabinet above extractor hood; shelf = single shelf; other = other/unknown module.');
  lines.push('- Provide width_mm (millimetres, preferred) and/or width_est_cm. Standard widths: 300, 450, 600, 800, 900 mm. Base cabinets are about 720 mm high and 560-600 mm deep; wall cabinets about 700-720 mm high and 300-350 mm deep; tall units 2000-2200 mm high; countertop height 850-900 mm and depth 600 mm.');
  if (widthMm) {
    lines.push('- The user states the wall width is ' + Math.round(widthMm) + ' mm (' + (Math.round(widthMm) / 10) + ' cm). Set "wall_width_mm": ' + Math.round(widthMm) + ' and make the sum of module widths close to it (use it as scale).');
  } else {
    lines.push('- No wall width was provided. Estimate scale from standard objects if visible (dishwasher 600 mm, oven 600 mm, sink 800 mm, fridge 900 mm); set "wall_width_mm" to your estimated total or null if unknown.');
  }
  lines.push('- doors = number of hinged door fronts (0-2 typical); drawers = number of drawer fronts (0-4 typical). For base_drawers use doors 0 and drawers >= 1. Built-in appliances (oven, dishwasher, fridge) usually have doors 0.');
  lines.push('- confidence: 0.8-1.0 = clearly visible and scale certain; 0.5-0.7 = probable; 0.1-0.4 = uncertain/guessed; 0 = not visible. Never invent a module that is not visible; if unsure, lower confidence and explain in notes/issues.');
  lines.push('- front_style must be one of: flat, framed, glass, none, unknown. material_guess is only a hint (wood/oak/white/laminate/unknown); lighting can mislead, so never claim certainty.');
  if (condition === 'renovation') {
    lines.push('- Condition: RENOVATION. Fronts or carcasses may be missing or exposed. List only visible units, describe open carcasses with front_style "none" or "unknown" and lower confidence. Do not invent missing fronts.');
  } else {
    lines.push('- Condition: FINISHED KITCHEN (fronts mounted). Describe visible fronts; use front_style none/unknown only when not visible.');
  }
  lines.push('- If the photo is not a kitchen, is a close-up/cut-off detail, or has no usable modules, return "modules": [] with "needs_better_photo": true and explain why in issues.');
  lines.push('- assumptions: list standard assumptions you used (e.g. depth 600 mm, countertop height 850-900 mm, 18 mm boards); issues: list doubts, occlusions, unclear appliances.');
  lines.push('- Write notes, assumptions and issues in ' + langName + '.');
  lines.push('- Do NOT output prices, costs, currency, totals or commentary. Return JSON only.');
  return lines.join('\n');
}

export function chatCompletionsUrl(baseUrl) {
  let b = String(baseUrl || '').trim() || DEFAULT_SETTINGS.baseUrl;
  b = b.replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(b)) return b;
  return b + '/chat/completions';
}

export function buildApiRequest(opts) {
  const o = opts || {};
  const baseUrl = o.baseUrl || DEFAULT_SETTINGS.baseUrl;
  const model = String(o.model || '').trim() || DEFAULT_SETTINGS.model;
  const apiKey = String(o.apiKey || '').trim();
  const prompt = buildPrompt({ widthMm: o.widthMm, condition: o.condition, lang: o.lang });
  const photo = String(o.photoDataUrl || '');
  const body = {
    model,
    messages: [
      { role: 'system', content: prompt },
      {
        role: 'user',
        content: [
          { type: 'text', text: o.userText || 'Analyse the kitchen photo and return the JSON object only.' },
          { type: 'image_url', image_url: { url: photo } }
        ]
      }
    ],
    temperature: o.temperature != null ? Number(o.temperature) : 0.1,
    max_tokens: o.maxTokens != null ? Number(o.maxTokens) : 2500,
    stream: false
  };
  return {
    url: chatCompletionsUrl(baseUrl),
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
    body
  };
}

export function extractAssistantText(json) {
  const msg = json && json.choices && json.choices[0] && json.choices[0].message;
  if (!msg) return '';
  const c = msg.content;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) {
    return c.map((p) => (typeof p === 'string' ? p : (p && typeof p.text === 'string' ? p.text : ''))).join('');
  }
  return '';
}

/** Wysyła zdjęcie do API zgodnego z OpenAI chat/completions (BYOK). Klucz tylko z argumentów. */
export async function requestPhotoQuote(opts) {
  const o = opts || {};
  if (!String(o.photoDataUrl || '').startsWith('data:image/')) return { ok: false, error: 'no_photo' };
  if (!String(o.apiKey || '').trim()) return { ok: false, error: 'no_api_key' };
  const fetchImpl = o.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!fetchImpl) return { ok: false, error: 'no_fetch' };
  const req = buildApiRequest(o);
  let res;
  try {
    res = await fetchImpl(req.url, { method: 'POST', headers: req.headers, body: JSON.stringify(req.body) });
  } catch (e) {
    return { ok: false, error: 'network', message: String((e && e.message) || e) };
  }
  let text = '';
  try {
    if (typeof res.text === 'function') text = await res.text();
    else if (typeof res.json === 'function') text = JSON.stringify(await res.json());
  } catch (e) { text = ''; }
  if (!res.ok) {
    let msg = '';
    try {
      const j = JSON.parse(text);
      msg = (j.error && (j.error.message || (typeof j.error === 'string' ? j.error : ''))) || j.message || '';
    } catch (e) { msg = text; }
    return { ok: false, error: 'http_' + res.status, status: res.status, message: String(msg || ('HTTP ' + res.status)).slice(0, 400) };
  }
  let json = null;
  try { json = JSON.parse(text); } catch (e) { return { ok: false, error: 'bad_api_json', message: text.slice(0, 200) }; }
  const content = extractAssistantText(json);
  if (!content || !content.trim()) return { ok: false, error: 'empty_response' };
  const parsed = parsePhotoQuoteResponse(content, { wallWidthMm: o.widthMm });
  if (!parsed.ok) return { ok: false, error: parsed.error, raw: content.slice(0, 2000) };
  return { ok: true, data: parsed.data, raw: content };
}

export function sumWidthsMm(modules) {
  return (Array.isArray(modules) ? modules : []).reduce((sum, m) => {
    const w = m && Number.isFinite(Number(m.width_mm)) && Number(m.width_mm) > 0 ? Number(m.width_mm) : 0;
    return sum + w;
  }, 0);
}

/**
 * Szerokość ciągu do porównania ze ścianą: dla kuchni z szafkami dolnymi i górnymi
 * liczymy dłuższy z ciągów (max z sumy dolnych i sumy górnych), nie sumę wszystkich modułów
 * (szafki górne stoją nad dolnymi, więc sumowanie ich podwójnie zawyżałoby wynik).
 */
export function runWidthMm(modules) {
  let base = 0, wall = 0, other = 0;
  (Array.isArray(modules) ? modules : []).forEach((m) => {
    if (!m) return;
    const w = Number.isFinite(Number(m.width_mm)) && Number(m.width_mm) > 0 ? Number(m.width_mm) : 0;
    if (WALL_ZONE_TYPES.has(m.type)) wall += w;
    else if (BASE_ZONE_TYPES.has(m.type)) base += w;
    else other += w;
  });
  if (base > 0 && wall > 0) return Math.max(base, wall);
  if (base > 0) return base;
  if (wall > 0) return wall;
  return other;
}

export function widthDelta(modules, wallWidthMm) {
  const sumMm = runWidthMm(modules);
  const totalAllMm = sumWidthsMm(modules);
  const wallMm = positive(wallWidthMm) || 0;
  const diffMm = wallMm > 0 ? sumMm - wallMm : 0;
  const diffPct = wallMm > 0 ? (diffMm / wallMm) * 100 : 0;
  return {
    sumMm,
    totalAllMm,
    wallMm,
    diffMm,
    diffPct: Math.round(diffPct * 10) / 10,
    exceeds: wallMm > 0 && Math.abs(diffPct) > 5
  };
}

/** Skaluje proporcjonalnie szerokości modułów do podanej szerokości ściany (mm). */
export function scaleModulesToWall(modules, wallWidthMm) {
  const list = (Array.isArray(modules) ? modules : []).map((m) => Object.assign({}, m));
  const wall = positive(wallWidthMm);
  const before = runWidthMm(list);
  if (!wall || !before || !list.length) {
    return { modules: list, factor: 1, beforeMm: before, afterMm: before };
  }
  const factor = wall / before;
  list.forEach((m) => {
    const w = Math.round((Number(m.width_mm) || 0) * factor);
    m.width_mm = Math.max(50, w);
  });
  // Korekta zaokrągleń na ostatnim module ciągu decydującego, aby suma ciągu = ściana.
  let baseSum = 0, wallSum = 0, lastBase = -1, lastWall = -1;
  list.forEach((m, i) => {
    const w = Number(m.width_mm) || 0;
    if (WALL_ZONE_TYPES.has(m.type)) { wallSum += w; lastWall = i; }
    else if (BASE_ZONE_TYPES.has(m.type)) { baseSum += w; lastBase = i; }
  });
  const decisive = (baseSum > 0 && wallSum > 0) ? (baseSum >= wallSum ? 'base' : 'wall') : (baseSum > 0 ? 'base' : (wallSum > 0 ? 'wall' : 'all'));
  const targetIdx = decisive === 'base' ? lastBase : (decisive === 'wall' ? lastWall : list.length - 1);
  if (targetIdx >= 0) {
    const diff = wall - runWidthMm(list);
    if (diff !== 0) list[targetIdx].width_mm = Math.max(50, (Number(list[targetIdx].width_mm) || 0) + diff);
  }
  return { modules: list, factor, beforeMm: before, afterMm: runWidthMm(list), totalAllMm: sumWidthsMm(list) };
}

export function confidenceIsOk(m) {
  return !!m && Number(m.confidence) >= CONFIDENCE_THRESHOLD;
}

/**
 * Prowizoryczna wycena z modułów (netto/VAT/brutto wg cen z cennika warsztatu).
 * opts: { material, pricePerM2, prices, hingeModelId, drawerSystemId, handleId, marginPct, discountPct, vatPct }
 */
export function computePhotoQuote(modules, opts) {
  const o = opts || {};
  const list = (Array.isArray(modules) ? modules : []).filter((m) => m && typeof m === 'object');
  const material = o.material || DEFAULT_MATERIAL;
  const pricePerM2 = o.pricePerM2 != null && Number.isFinite(Number(o.pricePerM2))
    ? Number(o.pricePerM2)
    : (pricing.boardPriceM2(material) || Number(material.price) || 0);
  const prices = o.prices || pricing.PRICES;
  const hinges = pricing.PRICES.hinges || [];
  const hingeModel = hinges.find((h) => h.id === (o.hingeModelId || 'blum-clip')) || hinges[0] || { price: 0 };
  const hingeUnit = o.hingeUnit != null ? Number(o.hingeUnit) : pricing.hingePrice(hingeModel);
  const runnerSys = drawerSystemById(o.drawerSystemId || 'lm-rolkowa') || DRAWER_SYSTEMS[0] || { price: 0 };
  const runnerUnit = o.runnerUnit != null ? Number(o.runnerUnit) : pricing.runnerPrice(runnerSys, 500);
  const handleSpec = HANDLES.find((h) => h.id === (o.handleId || 'bar-128-black')) || HANDLES.find((h) => h.id === 'bar-128-black') || HANDLES[0];
  const handleUnit = o.handleUnit != null ? Number(o.handleUnit) : pricing.handlePrice(handleSpec);
  const laborRate = o.laborRate != null ? Number(o.laborRate) : (Number(prices.laborRate) || 0);
  const marginPct = o.marginPct != null ? Number(o.marginPct) : (Number(prices.marginPct) || 0);
  const discountPct = o.discountPct != null ? Number(o.discountPct) : (Number(prices.discountPct) || 0);
  const vatPct = o.vatPct != null ? Number(o.vatPct) : (Number(prices.vatPct) || 0);

  let carcassArea = 0, frontArea = 0;
  let hingeCount = 0, runnerCount = 0, handleCount = 0;
  let doors = 0, drawers = 0, hours = 0;
  const h = QUOTE_GEOM.carcassHeightM;
  const d = QUOTE_GEOM.carcassDepthM;
  list.forEach((m) => {
    const w = Math.max(0, Number(m.width_mm) || 0) / 1000;
    if (!(w > 0)) return;
    // Korpus: boki (2 × gł. × wys.), góra/dół (2 × szer. × gł.) i plecy (szer. × wys.).
    carcassArea += 2 * d * h + 2 * w * d + w * h;
    const noFront = NO_FRONT_TYPES.has(m.type) || m.front_style === 'none';
    if (!noFront) frontArea += w * QUOTE_GEOM.frontHeightM;
    const dr = clamp(Math.round(Number(m.doors) || 0), 0, 4);
    const dw = clamp(Math.round(Number(m.drawers) || 0), 0, 8);
    doors += dr; drawers += dw;
    hingeCount += dr * QUOTE_GEOM.hingesPerDoor;
    runnerCount += dw;
    if (!noFront) handleCount += dr + dw;
    hours += QUOTE_GEOM.laborHoursPerModule + dr * QUOTE_GEOM.laborHoursPerDoor + dw * QUOTE_GEOM.laborHoursPerDrawer;
  });

  const carcassCost = round2(carcassArea * pricePerM2);
  const frontCost = round2(frontArea * pricePerM2);
  const materialsCost = round2(carcassCost + frontCost);
  const hingeCost = round2(hingeCount * hingeUnit);
  const runnerCost = round2(runnerCount * runnerUnit);
  const handleCost = round2(handleCount * handleUnit);
  const fittingsCost = round2(hingeCost + runnerCost + handleCost);
  const laborCost = round2(hours * laborRate);
  const direct = round2(materialsCost + fittingsCost + laborCost);
  const margin = round2(direct * marginPct / 100);
  const netBeforeDiscount = round2(direct + margin);
  const discount = round2(netBeforeDiscount * discountPct / 100);
  const net = round2(netBeforeDiscount - discount);
  const vat = round2(net * vatPct / 100);
  const gross = round2(net + vat);

  const items = [
    { section: 'materials', key: 'carcass', qty: round2(carcassArea), unit: 'm2', unitPrice: round2(pricePerM2), amount: carcassCost },
    { section: 'materials', key: 'fronts', qty: round2(frontArea), unit: 'm2', unitPrice: round2(pricePerM2), amount: frontCost },
    { section: 'fittings', key: 'hinges', qty: hingeCount, unit: 'pcs', unitPrice: round2(hingeUnit), amount: hingeCost },
    { section: 'fittings', key: 'runners', qty: runnerCount, unit: 'set', unitPrice: round2(runnerUnit), amount: runnerCost },
    { section: 'fittings', key: 'handles', qty: handleCount, unit: 'pcs', unitPrice: round2(handleUnit), amount: handleCost },
    { section: 'labor', key: 'labor', qty: round2(hours), unit: 'h', unitPrice: round2(laborRate), amount: laborCost, hours: round2(hours) }
  ];

  return {
    items,
    sections: { materials: materialsCost, fittings: fittingsCost, labor: laborCost },
    counts: {
      modules: list.length, doors, drawers, hinges: hingeCount, runners: runnerCount, handles: handleCount,
      hours: round2(hours), carcassAreaM2: round2(carcassArea), frontAreaM2: round2(frontArea),
      totalAreaM2: round2(carcassArea + frontArea)
    },
    totals: {
      materials: materialsCost, fittings: fittingsCost, labor: laborCost, direct,
      marginPct, margin, discountPct, discount, netBeforeDiscount, net, vatPct, vat, gross,
      hours: round2(hours), pricePerM2: round2(pricePerM2)
    },
    material: { id: material.id || '', name: material.name || '', thickness: material.thickness || 18 },
    geometry: {
      carcassHeightCm: Math.round(h * 100), carcassDepthCm: Math.round(d * 100),
      frontHeightCm: Math.round(QUOTE_GEOM.frontHeightM * 100), hingesPerDoor: QUOTE_GEOM.hingesPerDoor
    },
    disclaimer: true
  };
}

export const PHOTO_TO_KITCHEN_TYPE = {
  base_door: 'base-door',
  base_drawers: 'drawers',
  base_corner: 'corner',
  sink: 'sink',
  hob: 'base-door',
  oven: 'oven',
  dishwasher: 'dishwasher',
  fridge: 'tall',
  tall: 'tall',
  wall_door: 'wall-door',
  wall_open: 'wall-door',
  wall_glass: 'wall-door',
  hood: 'hood',
  shelf: null,
  other: 'base-door'
};

const KITCHEN_ITEM_DEFAULTS = {
  'base-door': { height: 720, depth: 560 },
  'drawers': { height: 720, depth: 560 },
  'corner': { height: 720, depth: 560 },
  'sink': { height: 720, depth: 560 },
  'oven': { height: 720, depth: 560 },
  'dishwasher': { height: 820, depth: 560 },
  'tall': { height: 2100, depth: 560 },
  'wall-door': { height: 720, depth: 320 },
  'hood': { height: 360, depth: 300 }
};

/** Zamienia moduły ze zdjęcia na ciąg kuchni (kitchen.js) — do opcjonalnego „Wstaw kuchnię do projektu”. */
export function modulesToKitchenRun(modules, opts) {
  const o = opts || {};
  const list = Array.isArray(modules) ? modules : [];
  const items = [];
  let skipped = 0;
  let sumW = 0;
  let baseW = 0;
  let wallW = 0;
  list.forEach((m, i) => {
    if (!m || typeof m !== 'object') { skipped++; return; }
    const kt = PHOTO_TO_KITCHEN_TYPE[m.type];
    if (!kt) { skipped++; return; }
    const def = KITCHEN_ITEM_DEFAULTS[kt] || { height: 720, depth: 560 };
    const w = clamp(Math.round(Number(m.width_mm) || 600), 100, 3000);
    const it = { id: 'pq' + (i + 1), type: kt, width: w, height: def.height, depth: def.depth };
    if (kt === 'drawers') it.drawers = clamp(Math.round(Number(m.drawers) || 3), 1, 6);
    else {
      const dr = clamp(Math.round(Number(m.doors) || 0), 0, 2);
      if (dr > 0) it.doors = dr;
    }
    items.push(it);
    sumW += w;
    if (kt === 'wall-door' || kt === 'hood') wallW += w; else baseW += w;
  });
  const wallWidth = positive(o.wallWidthMm) || positive(o.wallLength) || 0;
  const wallLength = Math.max(wallWidth, baseW, wallW, 600);
  const ceilingHeight = positive(o.ceilingHeight) || 2500;
  const run = {
    items,
    wall: 'back',
    wallLength,
    offset: 0,
    upperOffset: 0,
    slope: { enabled: false, low: Math.max(1200, ceilingHeight - 900), high: ceilingHeight, side: 'left', start: 0, len: 0 },
    ceilingHeight,
    bodyMaterial: o.bodyMaterial || null,
    topMaterial: o.topMaterial || null
  };
  return { run, skipped, wallLength, sumWidthMm: sumW };
}
