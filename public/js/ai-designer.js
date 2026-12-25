// ai-designer.js — Etap 1 „Zaprojektuj wnętrze (AI)”: prompt -> rozmieszczenie mebli w pokoju.
// Czyste funkcje bez DOM i sieci: katalog mebli/dekoracji, budowa promptu, parsowanie/walidacja JSON,
// planer rozmieszczenia (snap do ściany/osiatki, korekta kolizji, unikanie otworów) i klient API (BYOK).
// Warstwa UI: ai-designer-ui.js. Testy: scripts/tests/ai-designer.test.mjs.
import { parseJsonLoose } from './nlp.js';
import { chatCompletionsUrl, extractAssistantText } from './photo-quote.js';
import { windowDims } from './window-types.js';
import { wallDockLimit } from './wall-geometry.js';

export const DESIGNER_MAX_ITEMS = 40;
export const DEFAULT_GRID_MM = 50;
export const DEFAULT_WALL_SNAP_MM = 350;
export const DEFAULT_PASSAGE_MM = 700;
export const DEFAULT_DOOR_CLEAR_MM = 900;
export const DEFAULT_WINDOW_CLEAR_MM = 600;

// ── Katalog: typy szablonów (kind) i dekoracji (dec) z typowymi wymiarami [mm] ──────────────
// w = szerokość (X), h = wysokość (Y), d = głębokość (Z).
// mount: 'floor' | 'wall' | 'ceiling'; y = domyślna wysokość posadowienia (dla montowanych na ścianie).
// resize: czy wymiary z odpowiedzi modelu mogą nadpisywać wymiary (szablony i dekoracje proceduralne).
// flat: dywan — leży na podłodze, nie koliduje z meblami.
const RAW_CATALOG = [
  // ── Szafki i przechowywanie ──
  { kind: 'szafka', cat: 'storage', name: 'Szafka niska', nameEn: 'Low cabinet', w: 800, h: 850, d: 500, wallAffine: true, aliases: ['szafka-niska', 'low-cabinet', 'cabinet'] },
  { kind: 'komoda', cat: 'storage', name: 'Komoda', nameEn: 'Chest of drawers', w: 1200, h: 800, d: 420, wallAffine: true, aliases: ['dresser', 'chest-of-drawers', 'sideboard', 'konsola', 'console'] },
  { kind: 'komoda-d', cat: 'storage', name: 'Komoda z drzwiami', nameEn: 'Cabinet sideboard', w: 1000, h: 800, d: 420, wallAffine: true, aliases: ['komoda-z-drzwiami', 'sideboard-cabinet'] },
  { kind: 'komoda-mix', cat: 'storage', name: 'Komoda mix (drzwi + szuflady)', nameEn: 'Mixed sideboard', w: 1200, h: 850, d: 420, wallAffine: true, aliases: ['sideboard-mixed'] },
  { kind: 'rtv', cat: 'storage', name: 'Szafka RTV', nameEn: 'TV stand', w: 1600, h: 450, d: 400, wallAffine: true, aliases: ['szafka-rtv', 'tv-stand', 'tv-cabinet', 'szafka-pod-tv'] },
  { kind: 'nocna', cat: 'storage', name: 'Szafka nocna', nameEn: 'Nightstand', w: 450, h: 500, d: 400, wallAffine: true, aliases: ['szafka-nocna', 'nightstand', 'night-table', 'bedside-table'] },
  { kind: 'regal', cat: 'storage', name: 'Regał', nameEn: 'Bookcase', w: 800, h: 1800, d: 300, wallAffine: true, aliases: ['regal', 'bookshelf', 'bookcase', 'shelving', 'półka', 'polka', 'polki', 'shelf'] },
  { kind: 'regal-schodkowy', cat: 'storage', name: 'Regał schodkowy', nameEn: 'Step shelf', w: 1200, h: 1600, d: 320, wallAffine: true, aliases: ['regal-schodkowy', 'step-shelf', 'staircase-shelf', 'schodki'] },
  { kind: 'szafka-wiszaca', cat: 'storage', name: 'Szafka wisząca', nameEn: 'Wall cabinet', w: 600, h: 700, d: 320, mount: 'wall', y: 1450, wallAffine: true, aliases: ['wall-cabinet', 'upper-cabinet', 'hanging-cabinet'] },
  { kind: 'szafka-lustro', cat: 'storage', name: 'Szafka z lustrem', nameEn: 'Mirror cabinet', w: 700, h: 700, d: 170, mount: 'wall', y: 1000, wallAffine: true, aliases: ['mirror-cabinet'] },
  // ── Szafy i garderoby ──
  { kind: 'szafa', cat: 'wardrobe', name: 'Szafa', nameEn: 'Wardrobe', w: 1500, h: 2000, d: 600, wallAffine: true, minW: 600, minH: 1400, aliases: ['wardrobe', 'closet', 'armoire'] },
  { kind: 'szafa-przesuwna', cat: 'wardrobe', name: 'Szafa przesuwna', nameEn: 'Sliding wardrobe', w: 2000, h: 2200, d: 620, wallAffine: true, minW: 900, minH: 1600, aliases: ['sliding-wardrobe', 'sliding-door-wardrobe'] },
  { kind: 'garderoba', cat: 'wardrobe', name: 'Garderoba', nameEn: 'Walk-in closet', w: 2400, h: 2200, d: 600, wallAffine: true, minW: 1200, minH: 1600, aliases: ['walk-in-closet', 'closet-system'] },
  { kind: 'szafka-przedpokoj', cat: 'wardrobe', name: 'Szafka przedpokoju', nameEn: 'Hallway cabinet', w: 1000, h: 2200, d: 500, wallAffine: true, minH: 1400, aliases: ['szafka-przedpokoju', 'hallway-cabinet', 'entryway-cabinet', 'shoe-cabinet'] },
  { kind: 'witryna', cat: 'wardrobe', name: 'Witryna', nameEn: 'Display cabinet', w: 800, h: 1800, d: 400, wallAffine: true, aliases: ['display-cabinet', 'vitrine', 'china-cabinet'] },
  // ── Biurka i stoły ──
  { kind: 'biurko', cat: 'tables', name: 'Biurko', nameEn: 'Desk', w: 1400, h: 750, d: 600, wallAffine: true, minH: 650, maxH: 900, aliases: ['desk', 'writing-desk'] },
  { kind: 'biurko-sz', cat: 'tables', name: 'Biurko z szufladami', nameEn: 'Desk with drawers', w: 1400, h: 750, d: 600, wallAffine: true, minH: 650, maxH: 900, aliases: ['biurko-z-szufladami', 'desk-with-drawers'] },
  { kind: 'stol', cat: 'tables', name: 'Stół', nameEn: 'Table', w: 1400, h: 750, d: 800, minH: 350, maxH: 950, aliases: ['stol', 'stolik', 'table', 'dining-table', 'coffee-table'] },
  { kind: 'krzeslo', cat: 'tables', name: 'Krzesło', nameEn: 'Chair', w: 450, h: 900, d: 450, minW: 350, maxW: 650, aliases: ['krzeslo', 'chair', 'dining-chair'] },
  // ── Łóżka ──
  { kind: 'lozko', cat: 'beds', name: 'Łóżko', nameEn: 'Bed', w: 1600, h: 900, d: 2000, wallAffine: true, minW: 800, maxW: 2200, minD: 1800, maxD: 2300, aliases: ['lozko', 'bed', 'double-bed'] },
  { kind: 'lozko-pojemnik', cat: 'beds', name: 'Łóżko z pojemnikiem', nameEn: 'Storage bed', w: 1600, h: 420, d: 2000, wallAffine: true, minW: 800, maxW: 2200, minD: 1800, maxD: 2300, aliases: ['lozko-pojemnik', 'storage-bed', 'ottoman-bed'] },
  // ── Łazienka / kuchnia ──
  { kind: 'szafka-pod-umywalke', cat: 'bath', name: 'Szafka pod umywalkę', nameEn: 'Bathroom vanity', w: 800, h: 520, d: 500, wallAffine: true, aliases: ['szafka-pod-umywalke', 'bathroom-vanity', 'vanity'] },
  { kind: 'szafka-kuchenna', cat: 'kitchen', name: 'Szafka kuchenna dolna', nameEn: 'Kitchen base cabinet', w: 600, h: 720, d: 560, wallAffine: true, aliases: ['szafka-kuchenna-dolna', 'kitchen-base-cabinet', 'base-cabinet'] },
  { kind: 'szafka-pod-zlew', cat: 'kitchen', name: 'Szafka pod zlew', nameEn: 'Sink cabinet', w: 800, h: 720, d: 560, wallAffine: true, aliases: ['sink-cabinet', 'sink-base'] },
  { kind: 'szuflady-kuchnia', cat: 'kitchen', name: 'Szuflady kuchenne', nameEn: 'Kitchen drawers', w: 600, h: 720, d: 560, wallAffine: true, aliases: ['szuflady-kuchenne', 'kitchen-drawers', 'drawer-unit'] },
  // ── Panele ścienne ──
  { kind: 'lamele', cat: 'decor', name: 'Lamele ścienne', nameEn: 'Slat wall panel', w: 1200, h: 2400, d: 40, wallAffine: true, aliases: ['slat-wall', 'wood-slats', 'panel-lamele'] },
  // ── Dekoracje: tapicerowane ──
  { dec: 'sofa-3', cat: 'seating', name: 'Kanapa 3-osobowa', nameEn: '3-seat sofa', w: 2200, h: 850, d: 950, wallAffine: true, resize: true, aliases: ['sofa', 'kanapa', 'couch', '3-seat-sofa', 'kanapa-3-osobowa', 'sofa-trzyosobowa'] },
  { dec: 'sofa-2', cat: 'seating', name: 'Kanapa 2-osobowa', nameEn: '2-seat sofa', w: 1700, h: 850, d: 950, wallAffine: true, resize: true, aliases: ['kanapa-2', 'kanapa-dwuosobowa', 'sofa-dwuosobowa', 'loveseat'] },
  { dec: 'fotel', cat: 'seating', name: 'Fotel', nameEn: 'Armchair', w: 900, h: 850, d: 900, resize: true, aliases: ['armchair', 'club-chair'] },
  { dec: 'krzeslo-jadalniane', cat: 'seating', name: 'Krzesło jadalniane', nameEn: 'Dining chair (decor)', w: 460, h: 900, d: 520, resize: true, aliases: ['krzesło-jadalniane', 'dining-chair-decor'] },
  { dec: 'fotel-biurowy', cat: 'seating', name: 'Fotel biurowy', nameEn: 'Office chair', w: 650, h: 900, d: 650, resize: false, aliases: ['office-chair', 'desk-chair', 'krzeslo-birowe', 'krzesło-birowe'] },
  // ── Dekoracje: dywany ──
  { dec: 'dywan', cat: 'rugs', name: 'Dywan', nameEn: 'Rug', w: 2000, h: 20, d: 1500, flat: true, aliases: ['rug', 'carpet', 'area-rug', 'dywan-duzy'] },
  { dec: 'dywanik', cat: 'rugs', name: 'Dywanik', nameEn: 'Doormat', w: 700, h: 20, d: 450, flat: true, aliases: ['doormat', 'mat', 'wycieraczka'] },
  // ── Dekoracje: oświetlenie ──
  { dec: 'lampa-sufitowa', cat: 'lighting', name: 'Lampa sufitowa', nameEn: 'Ceiling lamp', w: 450, h: 450, d: 450, mount: 'ceiling', resize: false, aliases: ['lampa', 'lamp', 'ceiling-lamp', 'lighting', 'oswietlenie', 'lampa-gorna'] },
  { dec: 'plafon', cat: 'lighting', name: 'Plafon', nameEn: 'Flush ceiling light', w: 420, h: 130, d: 420, mount: 'ceiling', resize: true, aliases: ['ceiling-light', 'flush-light'] },
  { dec: 'zyrandol', cat: 'lighting', name: 'Żyrandol', nameEn: 'Chandelier', w: 640, h: 560, d: 640, mount: 'ceiling', resize: true, aliases: ['chandelier'] },
  { dec: 'zyrandol-papierowy', cat: 'lighting', name: 'Żyrandol papierowy', nameEn: 'Paper globe chandelier', w: 520, h: 620, d: 520, mount: 'ceiling', resize: true, aliases: ['paper-chandelier', 'paper-globe', 'zyrandol-papier', 'zyrandol-ikea', 'ikea-zyrandol', 'regolit', 'maskros', 'ps-2014'] },
  { dec: 'lampa-wiszaca', cat: 'lighting', name: 'Lampa wisząca', nameEn: 'Pendant lamp', w: 320, h: 700, d: 320, mount: 'ceiling', resize: true, aliases: ['pendant', 'pendant-lamp', 'hanging-lamp'] },
  { dec: 'lampka', cat: 'lighting', name: 'Lampka', nameEn: 'Table/floor lamp', w: 300, h: 450, d: 300, resize: false, aliases: ['table-lamp', 'floor-lamp', 'lampka-nocna', 'lampka-stojaca'] },
  // ── Dekoracje: media i ściana ──
  { dec: 'telewizor', cat: 'decor', name: 'Telewizor', nameEn: 'TV', w: 1200, h: 600, d: 100, mount: 'wall', y: 950, wallAffine: true, resize: false, aliases: ['tv', 'television', 'tv-55'] },
  { dec: 'telewizor-65', cat: 'decor', name: 'Telewizor 65"', nameEn: 'TV 65"', w: 1450, h: 860, d: 100, mount: 'wall', y: 900, wallAffine: true, resize: false, aliases: ['tv-65', 'telewizor-duzy'] },
  { dec: 'obraz', cat: 'decor', name: 'Obraz', nameEn: 'Picture', w: 900, h: 600, d: 40, mount: 'wall', y: 1400, wallAffine: true, resize: false, aliases: ['picture', 'painting', 'poster', 'plakat'] },
  { dec: 'lustro', cat: 'decor', name: 'Lustro', nameEn: 'Mirror', w: 600, h: 800, d: 24, mount: 'wall', y: 1000, wallAffine: true, resize: true, aliases: ['mirror', 'wall-mirror'] },
  { dec: 'roleta', cat: 'decor', name: 'Roleta', nameEn: 'Roller blind', w: 1200, h: 800, d: 70, mount: 'wall', y: 1400, wallAffine: true, resize: true, openingExempt: true, aliases: ['roller-blind', 'blind'] },
  { dec: 'zaluzje', cat: 'decor', name: 'Żaluzje', nameEn: 'Venetian blinds', w: 1200, h: 800, d: 60, mount: 'wall', y: 1400, wallAffine: true, resize: true, openingExempt: true, aliases: ['żaluzje', 'blinds', 'venetian-blinds'] },
  // ── Dekoracje: rośliny i drobne ──
  { dec: 'kwiatek', cat: 'decor', name: 'Kwiatek', nameEn: 'Plant', w: 350, h: 450, d: 350, resize: false, aliases: ['roślina', 'roslina', 'plant', 'roslinka', 'flowerpot'] },
  { dec: 'monstera-duza', cat: 'decor', name: 'Monstera duża', nameEn: 'Large monstera', w: 1050, h: 1500, d: 1140, resize: false, aliases: ['large-monstera', 'monstera-large'] },
  { dec: 'monstera-srednia', cat: 'decor', name: 'Monstera średnia', nameEn: 'Medium monstera', w: 1000, h: 1000, d: 1100, resize: false, aliases: ['monstera', 'medium-monstera'] },
  { dec: 'monstera-mala', cat: 'decor', name: 'Monstera mała', nameEn: 'Small monstera', w: 600, h: 600, d: 510, resize: false, aliases: ['small-monstera'] },
  { dec: 'wazon', cat: 'decor', name: 'Wazon', nameEn: 'Vase', w: 250, h: 300, d: 250, resize: false, aliases: ['vase'] },
  { dec: 'wazon-kwiaty', cat: 'decor', name: 'Wazon z kwiatami', nameEn: 'Vase with flowers', w: 350, h: 480, d: 350, resize: false, aliases: ['wazon-z-kwiatami', 'kwiaty', 'flowers', 'bouquet'] },
  { dec: 'poduszki', cat: 'decor', name: 'Poduszki', nameEn: 'Cushions', w: 500, h: 150, d: 500, resize: false, aliases: ['pillows', 'cushions'] },
  { dec: 'ksiazki', cat: 'decor', name: 'Książki', nameEn: 'Books', w: 300, h: 180, d: 250, resize: false, aliases: ['książki', 'books'] },
  { dec: 'kosz-na-smieci', cat: 'decor', name: 'Kosz na śmieci', nameEn: 'Waste bin', w: 320, h: 420, d: 320, resize: true, aliases: ['kosz', 'waste-bin', 'trash-can', 'bin'] },
  { dec: 'ociekacz', cat: 'decor', name: 'Ociekacz GTV', nameEn: 'GTV dish drainer', w: 460, h: 190, d: 380, resize: true, aliases: ['ociekacz', 'suszarka', 'drainer', 'dish rack', 'gtv'] },
  { dec: 'reling', cat: 'decor', name: 'Reling kuchenny', nameEn: 'Kitchen rail', w: 500, h: 80, d: 50, resize: true, aliases: ['reling', 'relingi', 'rail', 'hak'] },
  // ── Łazienka / pralnia ──
  { dec: 'wc', cat: 'bath', name: 'WC', nameEn: 'Toilet', w: 400, h: 800, d: 650, wallAffine: true, resize: true, aliases: ['toaleta', 'toilet'] },
  { dec: 'pralka', cat: 'bath', name: 'Pralka', nameEn: 'Washing machine', w: 600, h: 850, d: 600, wallAffine: true, resize: true, aliases: ['washing-machine', 'washer'] },
  { dec: 'prysznic', cat: 'bath', name: 'Prysznic', nameEn: 'Shower', w: 900, h: 2100, d: 900, wallAffine: true, resize: true, aliases: ['shower', 'kabina-prysznicowa'] }
];

export const CATALOG = RAW_CATALOG.map((e) => Object.assign({
  mount: 'floor', y: 0, wallAffine: false, resize: !!e.kind, flat: false, openingExempt: false, aliases: []
}, e));
export const FURNITURE_CATALOG = CATALOG.filter((e) => !!e.kind);
export const DECOR_CATALOG = CATALOG.filter((e) => !!e.dec);

export function normKey(s) {
  return String(s == null ? '' : s)
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[_\s]+/g, '-')
    .replace(/[^a-z0-9-]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const BY_KEY = new Map();
for (const e of CATALOG) {
  const id = e.kind || e.dec;
  BY_KEY.set(normKey(id), e);
  (e.aliases || []).forEach((a) => { const k = normKey(a); if (k && !BY_KEY.has(k)) BY_KEY.set(k, e); });
}
[['kanapa', 'sofa-3'], ['sofa', 'sofa-3'], ['fotel', 'fotel'], ['tv', 'telewizor'], ['lampa', 'lampa-sufitowa']].forEach(([alias, id]) => {
  const k = normKey(alias);
  if (!BY_KEY.has(k)) {
    const e = CATALOG.find((x) => (x.kind || x.dec) === id);
    if (e) BY_KEY.set(k, e);
  }
});

export function catalogEntry(id) {
  const e = BY_KEY.get(normKey(id));
  return e || null;
}

export function lookupTemplate(raw) {
  const e = BY_KEY.get(normKey(raw));
  return e && e.kind ? e : null;
}

export function lookupDecoration(raw) {
  const e = BY_KEY.get(normKey(raw));
  return e && e.dec ? e : null;
}

export function catalogId(e) { return e ? (e.kind || e.dec) : ''; }

function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
function positive(v) {
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? v : null;
  if (typeof v === 'string') {
    const s = v.trim().replace(',', '.');
    if (!s) return null;
    const n = Number(s);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  return null;
}
function toNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const s = v.trim().replace(',', '.');
    if (!s) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
function round(n, d) { const m = Math.pow(10, d == null ? 0 : d); const v = Math.round((Number(n) || 0) * m) / m; return Object.is(v, -0) ? 0 : v; }

export function normalizeAngle(deg) {
  let a = Number(deg) || 0;
  a = ((a + 180) % 360 + 360) % 360 - 180;
  if (Object.is(a, -180) && a < 0) a = 180;
  return a;
}

export function snapAngle(deg, stepDeg) {
  const step = stepDeg || 15;
  const a = normalizeAngle(deg);
  const n = normalizeAngle(Math.round(a / step) * step);
  const q = Math.round(a / 90) * 90;
  if (Math.abs(normalizeAngle(a - q)) <= 20) return normalizeAngle(q);
  return n;
}

export function angularDiff(a, b) {
  return Math.abs(normalizeAngle((Number(a) || 0) - (Number(b) || 0)));
}

// ── Pomieszczenie i otwory ────────────────────────────────────────────────────────────────
export function normalizeOpening(o, room) {
  if (!o || typeof o !== 'object') return null;
  const rawType = String(o.type || 'door').toLowerCase();
  const type = rawType === 'window' ? 'window' : (rawType === 'garage' ? 'garage' : (rawType === 'roof' ? 'roof' : 'door'));
  const wall = ['front', 'back', 'left', 'right'].indexOf(o.wall) >= 0 ? o.wall : 'back';
  let pos = toNum(o.pos);
  if (pos == null) pos = 0.5;
  pos = clamp(pos, 0, 1);
  let w, h, sill = 0;
  if (type === 'window') {
    const wd = windowDims(o);
    w = positive(o.w) || wd.w;
    h = positive(o.h) || wd.h;
    sill = o.sill != null && Number.isFinite(Number(o.sill)) ? Number(o.sill) : wd.sill;
  } else if (type === 'garage') {
    w = positive(o.w) || 2600; h = positive(o.h) || 2200;
  } else if (type === 'roof') {
    w = positive(o.w) || 900; h = positive(o.h) || 900;
  } else {
    w = positive(o.w) || 900; h = positive(o.h) || 2000;
  }
  const rw = room.width, rd = room.depth;
  const alongX = wall === 'front' || wall === 'back';
  const len = alongX ? rw : rd;
  const centerAlong = (pos - 0.5) * len;
  let x = 0, z = 0;
  if (wall === 'front') { x = centerAlong; z = rd / 2; }
  else if (wall === 'back') { x = centerAlong; z = -rd / 2; }
  else if (wall === 'left') { x = -rw / 2; z = centerAlong; }
  else { x = rw / 2; z = centerAlong; }
  return { type, wall, pos, w: Math.round(w), h: Math.round(h), sill: Math.round(sill), x: Math.round(x), z: Math.round(z) };
}

export function normalizeObstacle(ob) {
  if (!ob || typeof ob !== 'object') return null;
  let x1 = toNum(ob.x1), z1 = toNum(ob.z1), x2 = toNum(ob.x2), z2 = toNum(ob.z2);
  if (!(x1 != null && z1 != null && x2 != null && z2 != null)) {
    const x = toNum(ob.x), z = toNum(ob.z), w = positive(ob.width) || positive(ob.w), d = positive(ob.depth) || positive(ob.d);
    if (!(x != null && z != null && w && d)) return null;
    x1 = x - w / 2; x2 = x + w / 2; z1 = z - d / 2; z2 = z + d / 2;
  }
  if (x2 < x1) { const t = x1; x1 = x2; x2 = t; }
  if (z2 < z1) { const t = z1; z1 = z2; z2 = t; }
  const y0 = toNum(ob.y0) != null ? toNum(ob.y0) : 0;
  const y1 = toNum(ob.y1) != null ? toNum(ob.y1) : 99999;
  return { name: String(ob.name || '').slice(0, 80), x1, z1, x2, z2, y0, y1 };
}

export function normalizeRoom(room) {
  const r = room || {};
  const width = positive(r.width) || 3000;
  const depth = positive(r.depth) || 4000;
  const height = positive(r.height) || 2500;
  const out = { width, depth, height, slope: Number(r.slope) || 0, openings: [], obstacles: [] };
  (Array.isArray(r.openings) ? r.openings : []).forEach((o) => {
    const no = normalizeOpening(o, out);
    if (no) out.openings.push(no);
  });
  const obs = Array.isArray(r.obstacles) ? r.obstacles : (Array.isArray(r.existing) ? r.existing : []);
  obs.forEach((ob) => { const no = normalizeObstacle(ob); if (no) out.obstacles.push(no); });
  return out;
}

// ── Prompt ───────────────────────────────────────────────────────────────────────────────
const CAT_LABELS = {
  storage: { pl: 'Szafki i przechowywanie', en: 'Cabinets and storage' },
  wardrobe: { pl: 'Szafy i garderoby', en: 'Wardrobes' },
  tables: { pl: 'Biurka, stoły i krzesła', en: 'Desks, tables and chairs' },
  beds: { pl: 'Łóżka', en: 'Beds' },
  seating: { pl: 'Sofy, fotele, krzesła tapicerowane', en: 'Sofas and armchairs' },
  rugs: { pl: 'Dywany', en: 'Rugs' },
  lighting: { pl: 'Oświetlenie', en: 'Lighting' },
  decor: { pl: 'Dekoracje, media, rośliny', en: 'Decor, media, plants' },
  bath: { pl: 'Łazienka i pralnia', en: 'Bathroom and laundry' },
  kitchen: { pl: 'Kuchnia', en: 'Kitchen' }
};
const CAT_ORDER = ['storage', 'wardrobe', 'tables', 'beds', 'seating', 'rugs', 'lighting', 'decor', 'bath', 'kitchen'];

function catalogLines(lang) {
  const en = lang === 'en';
  const byCat = {};
  CATALOG.forEach((e) => { (byCat[e.cat] = byCat[e.cat] || []).push(e); });
  const out = [];
  CAT_ORDER.forEach((cat) => {
    const list = byCat[cat] || [];
    if (!list.length) return;
    const lbl = CAT_LABELS[cat] ? (en ? CAT_LABELS[cat].en : CAT_LABELS[cat].pl) : cat;
    out.push('  [' + lbl + ']');
    list.forEach((e) => {
      const tag = e.kind ? ('kind=' + catalogId(e)) : ('dec=' + catalogId(e));
      const notes = [];
      if (e.mount === 'wall') notes.push(en ? ('wall-mounted, base y~' + e.y + ' mm') : ('na ścianie, dół ~' + e.y + ' mm'));
      if (e.mount === 'ceiling') notes.push(en ? 'ceiling-mounted' : 'pod sufitem');
      if (e.flat) notes.push(en ? 'flat on floor (under furniture)' : 'płaski na podłodze (pod meblami)');
      if (e.wallAffine && e.mount === 'floor') notes.push(en ? 'stand against a wall' : 'stawiaj pod ścianą');
      out.push('  - ' + tag + ' — ' + (en ? e.nameEn : e.name) + ' — ' + e.w + '×' + e.h + '×' + e.d + ' mm' + (notes.length ? ' (' + notes.join(', ') + ')' : ''));
    });
  });
  return out.join('\n');
}

/** Buduje prompt systemowy: kontekst pokoju, otwory, elementy stałe, katalog i schemat JSON. */
export function buildDesignPrompt(opts) {
  const o = opts || {};
  const room = normalizeRoom(o.room);
  const lang = o.lang === 'en' ? 'en' : 'pl';
  const en = lang === 'en';
  const w = Math.round(room.width), d = Math.round(room.depth), h = Math.round(room.height);
  const userPrompt = String(o.userPrompt || '').trim();
  const L = [];
  L.push(en
    ? 'You are an interior designer and space planner for a furniture CAD application. Design a practical furniture layout for the room described by the user.'
    : 'Jesteś projektantem wnętrz i planistą przestrzeni w aplikacji CAD do mebli. Zaprojektuj praktyczny układ mebli w pokoju opisanym przez użytkownika.');
  L.push(en
    ? 'Return ONLY one JSON object. No markdown, no code fences, no comments, no text before or after the JSON.'
    : 'Zwróć TYLKO jeden obiekt JSON. Bez markdown, bez komentarzy, bez tekstu przed i po JSON.');
  L.push('');
  L.push((en ? 'USER REQUEST: ' : 'ŻYCZENIE UŻYTKOWNIKA: ') + (userPrompt || (en ? 'Furnish the room functionally and stylishly.' : 'Umebluj pokój funkcjonalnie i stylowo.')));
  L.push('');
  L.push(en ? 'ROOM (all dimensions in millimetres):' : 'POKÓJ (wszystkie wymiary w milimetrach):');
  L.push('- width X: ' + w + ' mm (' + (w / 1000) + ' m), depth Z: ' + d + ' mm (' + (d / 1000) + ' m), ceiling height Y: ' + h + ' mm (' + (h / 1000) + ' m)');
  L.push(en
    ? '- Coordinate system: origin (0, 0) is the room CENTRE; x_mm grows to the right, z_mm grows toward the FRONT wall. Interior: x from ' + (-w / 2) + ' to ' + (w / 2) + ', z from ' + (-d / 2) + ' to ' + (d / 2) + '; y=0 is the floor, y grows up.'
    : '- Układ współrzędnych: środek pokoju to (0, 0); x_mm rośnie w prawo, z_mm rośnie w stronę ściany PRZEDNIEJ. Wnętrze: x od ' + (-w / 2) + ' do ' + (w / 2) + ', z od ' + (-d / 2) + ' do ' + (d / 2) + '; y=0 to podłoga, y rośnie do góry.');
  L.push(en
    ? '- Walls: back wall z=' + (-d / 2) + ', front wall z=' + (d / 2) + ', left wall x=' + (-w / 2) + ', right wall x=' + (w / 2) + '.'
    : '- Ściany: tylna z=' + (-d / 2) + ', przednia z=' + (d / 2) + ', lewa x=' + (-w / 2) + ', prawa x=' + (w / 2) + '.');
  L.push(en
    ? '- Furniture orientation ry_deg (front of the furniture): 0 = front faces +Z (back against the back wall), 180 = front faces -Z (back against the front wall), 90 = front faces -X (back against the right wall), -90/270 = front faces +X (back against the left wall). Use multiples of 90 degrees for furniture standing against walls.'
    : '- Orientacja mebli ry_deg (przód mebla): 0 = przód w +Z (tył przy ścianie tylnej), 180 = przód w -Z (tył przy ścianie przedniej), 90 = przód w -X (tył przy ścianie prawej), -90/270 = przód w +X (tył przy ścianie lewej). Dla mebli pod ścianami używaj wielokrotności 90 stopni.');
  L.push('');
  if (room.openings.length) {
    L.push(en ? 'OPENINGS (windows, doors — DO NOT block them):' : 'OTWORY (okna, drzwi — NIE zasłaniaj ich):');
    room.openings.forEach((op) => {
      const kind = en ? op.type : (op.type === 'window' ? 'okno' : (op.type === 'garage' ? 'brama garażowa' : (op.type === 'roof' ? 'okno dachowe' : 'drzwi')));
      L.push('- ' + kind + ': wall=' + op.wall + ', center=(x=' + op.x + ' mm, z=' + op.z + ' mm), width=' + op.w + ' mm, height=' + op.h + ' mm, sill=' + op.sill + ' mm');
    });
  } else {
    L.push(en ? 'OPENINGS: none.' : 'OTWORY: brak.');
  }
  if (room.obstacles.length) {
    L.push('');
    L.push(en ? 'EXISTING / FIXED ITEMS (do not overlap, leave space around them):' : 'ELEMENTY STAŁE / ISTNIEJĄCE (nie nachodź na nie, zostaw wokół miejsce):');
    room.obstacles.slice(0, 12).forEach((ob) => {
      L.push('- ' + (ob.name || 'item') + ': centre=(x=' + Math.round((ob.x1 + ob.x2) / 2) + ' mm, z=' + Math.round((ob.z1 + ob.z2) / 2) + ' mm), footprint=' + Math.round(ob.x2 - ob.x1) + '×' + Math.round(ob.z2 - ob.z1) + ' mm');
    });
  }
  L.push('');
  L.push(en ? 'AVAILABLE LIBRARY (use only these kinds/decorations; typical W×H×D in mm):' : 'DOSTĘPNA BIBLIOTEKA (używaj tylko tych typów/dekoracji; typowe wymiary SZER×WYS×GŁĘB w mm):');
  L.push(catalogLines(lang));
  L.push('');
  L.push(en ? 'JSON SCHEMA (use exact keys):' : 'SCHEMAT JSON (używaj dokładnie tych kluczy):');
  L.push('{');
  L.push('  "items": [');
  L.push('    { "kind": "<template kind from the list>", "x_mm": number, "z_mm": number, "ry_deg": number, "width_mm": number, "height_mm": number, "depth_mm": number, "material": "optional short text" },');
  L.push('    { "dec": "<decoration id from the list>", "x_mm": number, "z_mm": number, "ry_deg": number }');
  L.push('  ],');
  L.push('  "notes": "short text"');
  L.push('}');
  L.push('');
  L.push(en ? 'RULES:' : 'ZASADY:');
  L.push(en
    ? '- Use EXACTLY one of "kind" (furniture template) or "dec" (decoration) per item. Never invent types outside the library. x_mm and z_mm are the item CENTRE relative to the room centre; ry_deg is the rotation described above.'
    : '- Użyj DOKŁADNIE jednego pola: "kind" (szablon mebla) albo "dec" (dekoracja) na element. Nie wymyślaj typów spoza biblioteki. x_mm i z_mm to ŚRODEK elementu względem środka pokoju; ry_deg to obrót opisany wyżej.');
  L.push(en
    ? '- width_mm/height_mm/depth_mm are optional overrides of typical dimensions (use for beds, sofas, wardrobes, tables when the room or request needs a different size).'
    : '- width_mm/height_mm/depth_mm to opcjonalne nadpisanie typowych wymiarów (użyj dla łóżek, kanap, szaf, stołów, gdy pokój lub życzenie wymaga innego rozmiaru).');
  L.push(en
    ? '- Furniture that stands against a wall (wardrobes, cabinets, bookcases, TV stands, chests, beds, desks, sofas, TVs, pictures) must have its back against a wall: centre = wall ± half depth, ry_deg matching that wall. Beds: headboard against a wall. Sofas: back against a wall, facing the TV/table.'
    : '- Meble stojące pod ścianą (szafy, szafki, regały, szafka RTV, komody, łóżka, biurka, kanapy, telewizor, obrazy) muszą mieć tył przy ścianie: środek = ściana ± połowa głębokości, ry_deg zgodny z tą ścianą. Łóżko: wezgłowie przy ścianie. Kanapa: tył przy ścianie, przodem do TV/stołu.');
  L.push(en
    ? '- Leave at least 700 mm wide clear walking passages between furniture and along the main route from the door. Leave a 900 × 900 mm clear entry zone in front of every door (door swing/entry zone). Never place anything in front of or over doors.'
    : '- Zostaw co najmniej 700 mm szerokości wolnych przejść między meblami i wzdłuż głównej drogi od drzwi. Zostaw strefę 900 × 900 mm wolnego przed każdymi drzwiami (strefa otwierania/wejścia). Nigdy nie stawiaj nic przed drzwiami ani na drzwiach.');
  L.push(en
    ? '- Do not block windows: no tall furniture (wardrobes, shelves, wall cabinets) in front of windows; low furniture below the sill (e.g. desk/chest up to sill height) is allowed.'
    : '- Nie zasłaniaj okien: żadnych wysokich mebli (szafy, regały, szafki wiszące) przed oknami; niskie meble poniżej parapetu (np. biurko/komoda do wysokości parapetu) są dozwolone.');
  L.push(en
    ? '- Leave at least 500-600 mm of free space in front of wardrobe/cabinet doors and drawers so they can open. Do not put furniture near walls if it would overlap an opening.'
    : '- Zostaw co najmniej 500-600 mm wolnej przestrzeni przed frontami szaf/szafek i szufladami, aby mogły się otworzyć. Nie stawiaj mebli tak, by nachodziły na otwory.');
  L.push(en
    ? '- Do not place large furniture (wardrobe, sofa) with its back to the entrance; keep heavy furniture against walls and leave the room centre for the living zone; put large pieces on different walls, with breathing space between them.'
    : '- Nie stawiaj dużych mebli (szafy, sofy) plecami do wejścia; ciężkie meble stawiaj przy ścianach, a środek pokoju zostaw na strefę dzienną; duże meble na różnych ścianach, z oddechem między nimi.');
  L.push(en
    ? '- Aesthetics / feng-shui: symmetry (a picture above a sideboard, matching lamps on both sides of the bed, TV on the sofa axis), a palette of 2-3 colours plus wood, plants in corners near windows (not at the entrance or on the passage route), a rug covering the seating zone, and the TV not opposite a window.'
    : '- Estetyka / feng-shui: symetria (obraz nad komodą, lampki po obu stronach łóżka, TV na osi kanapy), paleta 2-3 kolory + drewno, rośliny w narożnikach przy oknie (nie na wejściu ani na drodze), dywan obejmujący strefę wypoczynku, TV nie naprzeciw okna.');
  L.push(en
    ? '- Build a complete, coherent layout matching the user request: main pieces (sofa, armchair, TV, table with chairs, bed with nightstands, desk, wardrobe, etc.), plus rug under the seating/sleeping area, lighting and a few decorations (plants, pictures, cushions) as fits. Use 6-20 items, no duplicates stacked in the same place.'
    : '- Zbuduj kompletny, spójny układ zgodny z życzeniem: główne meble (kanapa, fotel, TV, stół z krzesłami, łóżko z szafkami nocnymi, biurko, szafa itd.) oraz dywan pod strefą wypoczynku/snu, oświetlenie i kilka dekoracji (rośliny, obrazy, poduszki) jeśli pasują. Użyj 6-20 elementów, bez nakładania na siebie.');
  L.push(en
    ? '- All items must fit INSIDE the room with their whole footprint (centre ± half width/depth) and not overlap each other or existing items. Rugs (dec=dywan) lie flat on the floor and may be under furniture.'
    : '- Wszystkie elementy muszą mieścić się CAŁE w pokoju (środek ± połowa szerokości/głębokości) i nie nakładać się na siebie ani na elementy stałe. Dywany (dec=dywan) leżą płasko na podłodze i mogą być pod meblami.');
  L.push(en
    ? '- notes: write 1-2 short sentences in ' + (en ? 'English' : 'Polish') + ' describing the layout concept and any assumptions.'
    : '- notes: napisz 1-2 krótkie zdania po polsku opisujące koncepcję układu i założenia.');
  L.push(en ? '- Do NOT output prices, costs, markdown or any text outside the JSON object. Return JSON only.' : '- Nie podawaj cen ani markdownu; poza obiektem JSON nie zwracaj żadnego tekstu. Zwróć tylko JSON.');
  return L.join('\n');
}

function readCoord(raw, keys, factorKeys) {
  for (const k of keys) {
    if (raw[k] != null) { const n = toNum(raw[k]); if (n != null) return n; }
  }
  if (factorKeys) for (const k of factorKeys) {
    if (raw[k] != null) { const n = toNum(raw[k]); if (n != null) return n * 10; }
  }
  return null;
}

function normalizeDesignerItem(raw, index, warnings) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    warnings.push('item_' + (index + 1) + ':not_object');
    return null;
  }
  const rawDec = raw.dec != null ? raw.dec : raw.decoration;
  const rawKind = raw.kind != null ? raw.kind : raw.type;
  let entry = null;
  let via = null;
  if (rawDec != null && String(rawDec).trim()) {
    entry = lookupDecoration(rawDec);
    if (entry) via = 'dec';
  }
  if (!entry && rawKind != null && String(rawKind).trim()) {
    entry = lookupTemplate(rawKind);
    if (entry) via = 'kind';
    else { entry = lookupDecoration(rawKind); if (entry) via = 'dec'; }
  }
  if (!entry && rawDec != null && String(rawDec).trim()) {
    entry = lookupTemplate(rawDec);
    if (entry) via = 'kind';
  }
  if (!entry) {
    warnings.push('item_' + (index + 1) + ':unknown_kind');
    return {
      index, known: false, rawKind: rawKind != null ? String(rawKind).slice(0, 60) : '', rawDec: rawDec != null ? String(rawDec).slice(0, 60) : '',
      namePl: String(rawKind != null ? rawKind : rawDec || '').slice(0, 60), nameEn: String(rawKind != null ? rawKind : rawDec || '').slice(0, 60)
    };
  }
  const xRaw = readCoord(raw, ['x_mm', 'x'], ['x_cm']);
  const zRaw = readCoord(raw, ['z_mm', 'z'], ['z_cm']);
  const ryRaw = raw.ry_deg != null ? toNum(raw.ry_deg) : (raw.ry != null ? toNum(raw.ry) : (raw.rotation_deg != null ? toNum(raw.rotation_deg) : (raw.rotation != null ? toNum(raw.rotation) : (raw.angle != null ? toNum(raw.angle) : null))));
  const wRaw = readCoord(raw, ['width_mm', 'width'], ['width_cm']);
  const hRaw = readCoord(raw, ['height_mm', 'height'], ['height_cm']);
  const dRaw = readCoord(raw, ['depth_mm', 'depth'], ['depth_cm']);

  let width = entry.w, height = entry.h, depth = entry.d;
  if (entry.kind) {
    if (wRaw != null && wRaw > 0) width = clamp(Math.round(wRaw), entry.minW || 300, entry.maxW || 3000);
    if (hRaw != null && hRaw > 0) height = clamp(Math.round(hRaw), entry.minH || 200, entry.maxH || 2700);
    if (dRaw != null && dRaw > 0) depth = clamp(Math.round(dRaw), entry.minD || 150, entry.maxD || 1500);
    if (width <= 0 || height <= 0 || depth <= 0) { width = entry.w; height = entry.h; depth = entry.d; }
  } else if (entry.resize) {
    if (wRaw != null && wRaw > 0) width = clamp(Math.round(wRaw), Math.max(100, Math.round(entry.w * 0.5)), Math.round(entry.w * 2));
    if (hRaw != null && hRaw > 0) height = clamp(Math.round(hRaw), Math.max(50, Math.round(entry.h * 0.5)), Math.round(entry.h * 1.5));
    if (dRaw != null && dRaw > 0) depth = clamp(Math.round(dRaw), Math.max(50, Math.round(entry.d * 0.5)), Math.round(entry.d * 2));
    if (entry.flat) { height = entry.h; depth = entry.d; }
  }
  const material = raw.material != null ? String(raw.material).trim().slice(0, 60) : '';
  return {
    index,
    known: true,
    kind: entry.kind || null,
    dec: entry.dec || null,
    id: catalogId(entry),
    via,
    namePl: entry.name,
    nameEn: entry.nameEn,
    cat: entry.cat,
    x: xRaw != null ? round(xRaw, 1) : null,
    z: zRaw != null ? round(zRaw, 1) : null,
    ry: ryRaw != null ? normalizeAngle(ryRaw) : 0,
    width, height, depth,
    y: entry.mount === 'wall' ? entry.y : 0,
    mount: entry.mount,
    flat: !!entry.flat,
    wallAffine: !!entry.wallAffine,
    resize: !!entry.resize,
    openingExempt: !!entry.openingExempt,
    material: material || null,
    notes: raw.notes != null ? String(raw.notes).trim().slice(0, 240) : ''
  };
}

/** Waliduje i normalizuje odpowiedź modelu. Zwraca null, gdy brak tablicy items. */
export function validateDesignerResponse(raw) {
  let obj = raw;
  if (typeof obj === 'string') obj = parseJsonLoose(obj);
  if (Array.isArray(obj) && obj.length === 1 && obj[0] && typeof obj[0] === 'object' && Array.isArray(obj[0].items)) obj = obj[0];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  let list = obj.items;
  if (!Array.isArray(list) && Array.isArray(obj.furniture)) list = obj.furniture;
  if (!Array.isArray(list)) return null;
  const warnings = [];
  const items = [];
  list.slice(0, DESIGNER_MAX_ITEMS).forEach((it, i) => {
    const norm = normalizeDesignerItem(it, i, warnings);
    if (norm) items.push(norm);
  });
  if (list.length > DESIGNER_MAX_ITEMS) warnings.push('items_truncated');
  return {
    items,
    notes: obj.notes != null ? String(obj.notes).trim().slice(0, 2000) : '',
    warnings
  };
}

/** Parsuje tekst (JSON, także w bloku markdown) i waliduje. Zwraca { ok, data } lub { ok:false, error }. */
export function parseDesignerResponse(text) {
  const obj = parseJsonLoose(text);
  if (obj == null) return { ok: false, error: 'parse_error' };
  const data = validateDesignerResponse(obj);
  if (!data) return { ok: false, error: 'invalid_schema' };
  return { ok: true, data };
}

// ── Zapytanie do API (BYOK, te same ustawienia co „Wycena ze zdjęcia”) ─────────────────────
export function buildDesignRequest(opts) {
  const o = opts || {};
  const baseUrl = o.baseUrl || 'https://api.deepseek.com';
  const model = String(o.model || '').trim() || 'deepseek-flash';
  const apiKey = String(o.apiKey || '').trim();
  const userPrompt = String(o.userPrompt || '').trim();
  const lang = o.lang === 'en' ? 'en' : 'pl';
  const system = buildDesignPrompt({ room: o.room, userPrompt, lang });
  const userText = userPrompt || (lang === 'en'
    ? 'Design a functional furniture layout for this room and return the JSON object only.'
    : 'Zaprojektuj funkcjonalny układ mebli w tym pokoju i zwróć tylko obiekt JSON.');
  const body = {
    model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: userText }
    ],
    temperature: o.temperature != null ? Number(o.temperature) : 0.35,
    max_tokens: o.maxTokens != null ? Number(o.maxTokens) : 3000,
    stream: false
  };
  return {
    url: chatCompletionsUrl(baseUrl),
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
    body
  };
}

/** Wysyła prompt do API zgodnego z OpenAI chat/completions (BYOK). Klucz tylko z argumentów. */
export async function requestDesign(opts) {
  const o = opts || {};
  if (!String(o.apiKey || '').trim()) return { ok: false, error: 'no_api_key' };
  const fetchImpl = o.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!fetchImpl) return { ok: false, error: 'no_fetch' };
  const req = buildDesignRequest(o);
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
  const parsed = parseDesignerResponse(content);
  if (!parsed.ok) return { ok: false, error: parsed.error, raw: content.slice(0, 2000) };
  return { ok: true, data: parsed.data, raw: content };
}

// ── Planer rozmieszczenia ────────────────────────────────────────────────────────────────
export function rotatedExtents(w, d, ryDeg) {
  const a = ((Number(ryDeg) || 0) * Math.PI) / 180;
  const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  return { w: w * c + d * s, d: w * s + d * c };
}

export function footprintBox(x, z, w, d, ryDeg) {
  const e = rotatedExtents(w, d, ryDeg);
  return { x1: x - e.w / 2, z1: z - e.d / 2, x2: x + e.w / 2, z2: z + e.d / 2 };
}

function boxOverlap(a, b, eps) {
  const e = eps == null ? 5 : eps;
  const ox = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1);
  const oz = Math.min(a.z2, b.z2) - Math.max(a.z1, b.z1);
  return ox > e && oz > e;
}

function yOverlap(y0, y1, ob) {
  const a = Math.min(y1, ob.y1) - Math.max(y0, ob.y0);
  return a > 10;
}

function collidesAny(box, y0, y1, occupied) {
  for (const ob of occupied) {
    if (!yOverlap(y0, y1, ob)) continue;
    if (boxOverlap(box, ob, 5)) return true;
  }
  return false;
}

function openingBlocked(box, y0, y1, r, item) {
  if (item.flat || item.openingExempt) return false;
  const hw = r.width / 2, hd = r.depth / 2;
  for (const op of r.openings) {
    if (op.type === 'roof') continue;
    const alongX = op.wall === 'front' || op.wall === 'back';
    const c = op.pos != null ? (op.pos - 0.5) * (alongX ? r.width : r.depth) : (alongX ? op.x : op.z);
    const pad = (op.type === 'window') ? 0 : 150;
    const c0 = c - op.w / 2 - pad, c1 = c + op.w / 2 + pad;
    const u0 = alongX ? box.x1 : box.z1;
    const u1 = alongX ? box.x2 : box.z2;
    if (Math.min(u1, c1) - Math.max(u0, c0) <= 1) continue;
    const oy = Math.min(y1, op.sill + op.h) - Math.max(y0, op.sill);
    const minOv = op.type === 'window' ? 300 : 100;
    if (oy <= minOv) continue;
    let depthIn = 0;
    if (op.wall === 'front') depthIn = hd - box.z2;
    else if (op.wall === 'back') depthIn = box.z1 + hd;
    else if (op.wall === 'left') depthIn = box.x1 + hw;
    else depthIn = hw - box.x2;
    const zone = op.type === 'window' ? DEFAULT_WINDOW_CLEAR_MM : DEFAULT_DOOR_CLEAR_MM;
    if (depthIn >= -25 && depthIn <= zone) return true;
  }
  return false;
}

function makeOffsets(maxR, step) {
  const n = Math.ceil(maxR / step);
  const arr = [];
  for (let ix = -n; ix <= n; ix++) {
    for (let iz = -n; iz <= n; iz++) {
      const dx = ix * step, dz = iz * step;
      const dist = Math.hypot(dx, dz);
      if (dist <= maxR + 0.01) arr.push({ dx, dz, dist });
    }
  }
  arr.sort((a, b) => a.dist - b.dist || a.dx - b.dx || a.dz - b.dz);
  return arr;
}
const OFFSETS_FINE = makeOffsets(1000, 100);
const OFFSETS_MID = makeOffsets(2400, 200);

function snapToGrid(v, grid) { return Math.round(v / grid) * grid; }

function wallDockCandidates(item, r, rawX, rawZ, grid) {
  const out = [];
  const hw = r.width / 2, hd = r.depth / 2;
  // Meble przy ścianie zostawiają 10 mm szczeliny od lica ściany (koniec płyty = half - 20).
  const lw = wallDockLimit(hw), ld = wallDockLimit(hd);
  const walls = [
    { wall: 'back', ry: 0 },
    { wall: 'front', ry: 180 },
    { wall: 'left', ry: -90 },
    { wall: 'right', ry: 90 }
  ];
  for (const wd of walls) {
    const ext = rotatedExtents(item.width, item.depth, wd.ry);
    if (ext.w > 2 * lw + 0.5 || ext.d > 2 * ld + 0.5) continue;
    let fixed, alongMin, alongMax, desiredAlong, alongIsX;
    if (wd.wall === 'back') { fixed = -ld + ext.d / 2; alongMin = -lw + ext.w / 2; alongMax = lw - ext.w / 2; desiredAlong = rawX; alongIsX = true; }
    else if (wd.wall === 'front') { fixed = ld - ext.d / 2; alongMin = -lw + ext.w / 2; alongMax = lw - ext.w / 2; desiredAlong = rawX; alongIsX = true; }
    else if (wd.wall === 'left') { fixed = -lw + ext.w / 2; alongMin = -ld + ext.d / 2; alongMax = ld - ext.d / 2; desiredAlong = rawZ; alongIsX = false; }
    else { fixed = lw - ext.w / 2; alongMin = -ld + ext.d / 2; alongMax = ld - ext.d / 2; desiredAlong = rawZ; alongIsX = false; }
    if (alongMin > alongMax + 0.01) continue;
    const base = clamp(snapToGrid(desiredAlong == null ? 0 : desiredAlong, grid), alongMin, alongMax);
    const positions = new Set([base, alongMin, alongMax]);
    for (let k = 1; k <= 400; k++) {
      const a = base + k * grid;
      if (a > alongMax + 0.01) break;
      positions.add(a);
      const b = base - k * grid;
      if (b < alongMin - 0.01) break;
      positions.add(b);
    }
    positions.forEach((along) => {
      const x = alongIsX ? along : fixed;
      const z = alongIsX ? fixed : along;
      out.push({ x, z, ry: wd.ry, source: 'wall', wall: wd.wall });
    });
  }
  return out;
}

function poseCandidates(item, r, grid) {
  const rawX = item.x, rawZ = item.z;
  const bx = rawX == null ? 0 : rawX;
  const bz = rawZ == null ? 0 : rawZ;
  const rawRy = item.ry || 0;
  const primaryRy = item.wallAffine ? rawRy : snapAngle(rawRy, 15);
  const list = [];
  const seen = new Set();
  const push = (x, z, ry, source) => {
    const key = Math.round(x) + '|' + Math.round(z) + '|' + Math.round(ry);
    if (seen.has(key)) return;
    seen.add(key);
    list.push({ x: Math.round(x), z: Math.round(z), ry: normalizeAngle(ry), source });
  };
  const hw = r.width / 2, hd = r.depth / 2;

  if (item.wallAffine) {
    const lw = wallDockLimit(hw), ld = wallDockLimit(hd);
    wallDockCandidates(item, r, rawX, rawZ, grid).forEach((c) => {
      const ext = rotatedExtents(item.width, item.depth, c.ry);
      c.x = clamp(c.x, -lw + ext.w / 2, lw - ext.w / 2);
      c.z = clamp(c.z, -ld + ext.d / 2, ld - ext.d / 2);
      push(c.x, c.z, c.ry, 'wall');
    });
    if (item.mount === 'wall') return list;
  }
  if (item.mount === 'ceiling') {
    const offs = makeOffsets(400, 50);
    for (const off of offs) {
      const x = clamp(snapToGrid(bx + off.dx, grid), -hw, hw);
      const z = clamp(snapToGrid(bz + off.dz, grid), -hd, hd);
      push(x, z, primaryRy, 'grid');
    }
    return list;
  }

  const orientations = [primaryRy];
  const extra = [normalizeAngle(primaryRy + 90), normalizeAngle(primaryRy - 90), normalizeAngle(primaryRy + 180)];
  extra.forEach((a) => { if (orientations.every((o) => angularDiff(o, a) > 1)) orientations.push(a); });
  const offsetSets = [OFFSETS_FINE, OFFSETS_MID];
  for (const ry of orientations) {
    const ext = rotatedExtents(item.width, item.depth, ry);
    if (ext.w > r.width + 0.5 || ext.d > r.depth + 0.5) continue;
    const xMin = -hw + ext.w / 2, xMax = hw - ext.w / 2;
    const zMin = -hd + ext.d / 2, zMax = hd - ext.d / 2;
    for (const offsets of offsetSets) {
      if (list.length > 2600) break;
      for (const off of offsets) {
        const x = clamp(snapToGrid(bx + off.dx, grid), xMin, xMax);
        const z = clamp(snapToGrid(bz + off.dz, grid), zMin, zMax);
        push(x, z, ry, 'grid');
      }
    }
  }
  return list;
}

function scoreCandidate(c, item, r) {
  const bx = item.x == null ? 0 : item.x;
  const bz = item.z == null ? 0 : item.z;
  const dist = Math.hypot(c.x - bx, c.z - bz);
  const ang = angularDiff(c.ry, item.ry || 0);
  let score = dist + ang * 1.5;
  if (c.source === 'wall' && item.wallAffine) score -= 120;
  return score;
}

function fitsSomeOrientation(item, r) {
  const a = item.width <= r.width + 0.5 && item.depth <= r.depth + 0.5;
  const b = item.depth <= r.width + 0.5 && item.width <= r.depth + 0.5;
  return a || b;
}

function placeOne(item, r, occupied, opts) {
  const grid = opts.grid;
  if (!fitsSomeOrientation(item, r)) return { ok: false, reason: 'too_large' };
  const hw = r.width / 2, hd = r.depth / 2;
  const y0 = item.mount === 'wall' ? Math.min(item.y, Math.max(0, r.height - item.height)) : 0;
  const y1 = item.mount === 'ceiling' ? Math.min(r.height, item.height) : (item.mount === 'wall' ? y0 + item.height : item.height);
  const rawCands = poseCandidates(item, r, grid);
  const scored = rawCands.map((c) => ({ c, score: scoreCandidate(c, item, r) }));
  scored.sort((a, b) => {
    if (item.wallAffine) {
      const aw = a.c.source === 'wall' ? 0 : 1, bw = b.c.source === 'wall' ? 0 : 1;
      if (aw !== bw) return aw - bw; // meble pod ścianą najpierw szukają miejsca przy dowolnej ścianie
    }
    return a.score - b.score || a.c.z - b.c.z || a.c.x - b.c.x;
  });
  const noCollide = item.flat || item.mount === 'ceiling';
  for (const s of scored) {
    const c = s.c;
    const box = footprintBox(c.x, c.z, item.width, item.depth, c.ry);
    if (box.x1 < -hw - 0.5 || box.x2 > hw + 0.5 || box.z1 < -hd - 0.5 || box.z2 > hd + 0.5) continue;
    if (!noCollide) {
      if (openingBlocked(box, y0, y1, r, item)) continue;
      if (collidesAny(box, y0, y1, occupied)) continue;
    }
    const rx = item.x == null ? null : item.x;
    const rz = item.z == null ? null : item.z;
    return {
      ok: true,
      x: c.x, z: c.z, ry: c.ry,
      moved: rx == null || rz == null || Math.abs(c.x - rx) > 1 || Math.abs(c.z - rz) > 1,
      rotated: angularDiff(c.ry, item.ry || 0) > 0.5,
      source: c.source,
      box, y0, y1
    };
  }
  return { ok: false, reason: 'no_space' };
}

function orderItems(items) {
  const prio = (it) => {
    if (it.flat) return 4;
    if (it.mount === 'ceiling') return 3;
    if (it.mount === 'wall') return 2;
    return 1;
  };
  return items.map((it, i) => ({ it, i }))
    .filter((x) => x.it && x.it.known)
    .sort((a, b) => {
      const pa = prio(a.it), pb = prio(b.it);
      if (pa !== pb) return pa - pb;
      const aa = a.it.width * a.it.depth, ab = b.it.width * b.it.depth;
      if (aa !== ab) return ab - aa;
      return a.i - b.i;
    });
}

/**
 * Planuje rozmieszczenie: przyciąga do ścian/osiatki, koryguje kolizje i pozycje poza pokojem,
 * unika otworów (drzwi 900 mm, okna 600 mm). Zwraca { placed, skipped, room }.
 */
export function planPlacement(items, room, opts) {
  const r = normalizeRoom(room);
  const o = opts || {};
  const grid = positive(o.gridMm) || DEFAULT_GRID_MM;
  const list = Array.isArray(items) ? items : [];
  const occupied = r.obstacles.map((ob) => Object.assign({}, ob));
  const placed = [];
  const skipped = [];

  list.forEach((it, i) => {
    if (!it) { skipped.push({ index: i, kind: null, dec: null, namePl: '', nameEn: '', reason: 'invalid' }); return; }
    if (!it.known) {
      skipped.push({ index: i, kind: it.rawKind || null, dec: it.rawDec || null, namePl: it.namePl || '', nameEn: it.nameEn || '', reason: 'unknown_kind' });
    }
  });

  const order = orderItems(list);
  for (const { it, i } of order) {
    const res = placeOne(it, r, occupied, { grid });
    if (!res.ok) {
      skipped.push({ index: i, kind: it.kind, dec: it.dec, id: it.id, namePl: it.namePl, nameEn: it.nameEn, reason: res.reason });
      continue;
    }
    const out = Object.assign({}, it, { x: res.x, z: res.z, ry: res.ry, y: res.y0, moved: res.moved, rotated: res.rotated, snappedTo: res.source, box: res.box });
    placed.push(out);
    if (!it.flat && it.mount !== 'ceiling') {
      occupied.push({ name: catalogId(it), x1: res.box.x1, z1: res.box.z1, x2: res.box.x2, z2: res.box.z2, y0: res.y0, y1: res.y1 });
    }
  }
  placed.sort((a, b) => a.index - b.index);
  skipped.sort((a, b) => a.index - b.index);
  return { placed, skipped, room: r };
}
