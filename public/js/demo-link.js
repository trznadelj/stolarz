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
  lazienka: 'lazienka', przedpokoj: 'przedpokoj'
};
const SPECIAL = {
  parter: { kind: 'parter', name: 'Parter' },
  'mieszkanie-blok': { kind: 'mieszkanie', name: 'Mieszkanie w bloku' }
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
