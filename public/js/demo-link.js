// Deep linki do przykladowych pomieszczen: ?demo=<slug>&mode=<tryb>&view=<widok>
// Czyste funkcje (testowane jednostkowo w scripts/tests/demo-link.test.mjs).

const PL_MAP = { 'ą': 'a', 'ć': 'c', 'ę': 'e', 'ł': 'l', 'ń': 'n', 'ó': 'o', 'ś': 's', 'ź': 'z', 'ż': 'z', 'Ą': 'a', 'Ć': 'c', 'Ę': 'e', 'Ł': 'l', 'Ń': 'n', 'Ó': 'o', 'Ś': 's', 'Ź': 'z', 'Ż': 'z' };

export const DEMO_MODES = {
  prezentacja: 'presentation', presentation: 'presentation', present: 'presentation',
  konstrukcja: 'construction', construction: 'construction', mebel: 'construction',
  ustawianie: 'furniture', furniture: 'furniture', pokoj: 'furniture',
  rzut: 'plan', plan: 'plan'
};
export const DEMO_MODE_PARAM = { presentation: 'prezentacja', construction: 'konstrukcja', furniture: 'ustawianie', plan: 'rzut' };
export const DEMO_VIEWS = ['persp', 'iso', 'quad', 'top', 'front', 'side'];

const ALIASES = {
  mieszkanie: 'mieszkanie-blok', blok: 'mieszkanie-blok',
  nastolatek: 'pokoj-nastolatka',
  'poddasze-szafa': 'poddasze-szafa-pod-skos',
  salon2: 'salon-wariant-2',
  lazienka: 'lazienka', przedpokoj: 'przedpokoj',
  wow: 'kuchnia-wow', // S372: skrót do Kuchni WOW (2026)
  'kuchnia-u': 'kuchnia-szawlowa' // S549: usunięte tymczasowe demo S241 — stare linki ?demo=kuchnia-u idą do Kuchni szałwiowej (U)
};
const SPECIAL = {
  parter: { kind: 'parter', name: 'Parter' },
  'mieszkanie-blok': { kind: 'mieszkanie', name: 'Mieszkanie w bloku' },
  // S241 TYMCZASOWY PRZYKŁAD: kuchnia w U (3 ściany) — film 13 v4 (do usunięcia razem z demo w app.js).
  // S244: NOWY PRZYKŁAD: kuchnia szałwiowa w U (fronty shaker m-sage18, blat dąb 40 mm, podłoga marmur 60×120).
  'kuchnia-szawlowa': { kind: 'kuchnia-szawlowa', name: 'Kuchnia szałwiowa (U)' },
  // S372: NOWY PRZYKŁAD: kuchnia WOW (2026) — oliwka mat + dąb fluted + lastryko + zellige, fronty bezuchwytowe.
  'kuchnia-wow': { kind: 'kuchnia-wow', name: 'Kuchnia WOW (2026)' },
  // S442: kuchnie referencyjne — partia 1 (bialy minimalizm, oliwka z mosiadzem, mala kuchnia L, japandi).
  'kuchnia-ref-01': { kind: 'kuchnia-ref-01', name: 'Biały minimalizm z wyspą' },
  'kuchnia-ref-03': { kind: 'kuchnia-ref-03', name: 'Oliwka z mosiądzem' },
  'kuchnia-ref-07': { kind: 'kuchnia-ref-07', name: 'Mała kuchnia L' },
  'kuchnia-ref-09': { kind: 'kuchnia-ref-09', name: 'Japandi z trawertynem' },
  'kuchnia-ref-02': { kind: 'kuchnia-ref-02', name: 'Dąb skandynawski' },
  'kuchnia-ref-04': { kind: 'kuchnia-ref-04', name: 'Lastryko + fluted dąb' },
  'kuchnia-ref-05': { kind: 'kuchnia-ref-05', name: 'Shaker ecru' },
  'kuchnia-ref-06': { kind: 'kuchnia-ref-06', name: 'U z okapem' },
  'kuchnia-ref-08': { kind: 'kuchnia-ref-08', name: 'Industrialny grafit' },
  'kuchnia-ref-10': { kind: 'kuchnia-ref-10', name: 'Wyspa z jadalnią' }
};

export function slugifyDemo(name) {
  return String(name || '').trim().toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (ch) => PL_MAP[ch] || ch)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function demoSlugForName(name) {
  if (!name) return '';
  if (name === 'Parter' || name === 'Parter - dom') return 'parter';
  if (name === 'Mieszkanie w bloku') return 'mieszkanie-blok';
  if (name === 'Kuchnia szałwiowa (U)') return 'kuchnia-szawlowa'; // S244
  if (name === 'Kuchnia WOW (2026)') return 'kuchnia-wow'; // S372
  if (name === 'Biały minimalizm z wyspą' || name === 'White minimalism with island') return 'kuchnia-ref-01';
  if (name === 'Oliwka z mosiądzem' || name === 'Olive with brass') return 'kuchnia-ref-03';
  if (name === 'Mała kuchnia L' || name === 'Small L kitchen') return 'kuchnia-ref-07';
  if (name === 'Japandi z trawertynem' || name === 'Japandi with travertine') return 'kuchnia-ref-09';
  if (name === 'Dąb skandynawski' || name === 'Scandinavian oak') return 'kuchnia-ref-02';
  if (name === 'Lastryko + fluted dąb' || name === 'Terrazzo + fluted oak') return 'kuchnia-ref-04';
  if (name === 'Shaker ecru' || name === 'Ecru shaker') return 'kuchnia-ref-05';
  if (name === 'U z okapem' || name === 'U-shape with hood') return 'kuchnia-ref-06';
  if (name === 'Industrialny grafit' || name === 'Graphite industrial') return 'kuchnia-ref-08';
  if (name === 'Wyspa z jadalnią' || name === 'Island with dining area') return 'kuchnia-ref-10';
  return slugifyDemo(name);
}

export function resolveDemoTarget(slug, presets) {
  const raw = String(slug || '').trim().toLowerCase();
  if (!raw) return null;
  const s = ALIASES[raw] || raw;
  if (SPECIAL[s]) return Object.assign({}, SPECIAL[s]);
  const p = (presets || []).find((x) => slugifyDemo(x.name) === s);
  return p ? { kind: 'preset', name: p.name } : null;
}

export function normalizeDemoMode(mode, fallback) {
  if (mode == null || mode === '') return fallback || null;
  return DEMO_MODES[String(mode).trim().toLowerCase()] || fallback || null;
}

export function normalizeDemoView(view) {
  const v = String(view || '').trim().toLowerCase();
  if (v === 'left') return 'side';
  return DEMO_VIEWS.indexOf(v) >= 0 ? v : null;
}

// Zwraca null, gdy brak parametru demo. Mode domyslny dla linkow demo: presentation.
export function parseDemoParams(search, presets) {
  const q = new URLSearchParams(search || '');
  const rawSlug = q.get('demo');
  if (!rawSlug || !String(rawSlug).trim()) return null;
  const slug = String(rawSlug).trim().toLowerCase();
  const target = resolveDemoTarget(slug, presets);
  return {
    slug,
    target,
    mode: normalizeDemoMode(q.get('mode'), 'presentation'),
    view: normalizeDemoView(q.get('view'))
  };
}

export function buildDemoUrl(baseUrl, slug, mode, view) {
  const base = String(baseUrl || '').split('#')[0].split('?')[0];
  const p = new URLSearchParams();
  p.set('demo', slug || 'kuchnia');
  const canonical = normalizeDemoMode(mode, 'presentation') || 'presentation';
  p.set('mode', DEMO_MODE_PARAM[canonical] || canonical);
  const v = normalizeDemoView(view);
  if (v) p.set('view', v);
  return base + '?' + p.toString();
}
