// S612: filtry/tagi w galerii Przykladow (overlay-rooms) — czysta logika bez DOM.
// Kategorie: Kuchnie, Salony, Sypialnie, Lazienki, Pokoje dzieciece, Pokoj nastolatka, Biuro, Mieszkanie, Wneki.
// Wyszukiwarka: bez rozroznienia wielkosci liter i polskich znakow (lazienka = Łazienka), wszystkie slowa zapytania musza pasowac.

export const ROOM_TAG_DEFS = Object.freeze([
  Object.freeze({ id: 'all', labelKey: 'rooms.tag.all' }),
  Object.freeze({ id: 'kitchen', labelKey: 'rooms.tag.kitchen' }),
  Object.freeze({ id: 'living', labelKey: 'rooms.tag.living' }),
  Object.freeze({ id: 'bedroom', labelKey: 'rooms.tag.bedroom' }),
  Object.freeze({ id: 'bath', labelKey: 'rooms.tag.bath' }),
  Object.freeze({ id: 'kids', labelKey: 'rooms.tag.kids' }),
  Object.freeze({ id: 'teen', labelKey: 'rooms.tag.teen' }),
  Object.freeze({ id: 'office', labelKey: 'rooms.tag.office' }),
  Object.freeze({ id: 'service', labelKey: 'rooms.tag.service' }),
  Object.freeze({ id: 'whole', labelKey: 'rooms.tag.whole' }),
  Object.freeze({ id: 'niche', labelKey: 'rooms.tag.niche' })
]);

const DIACRITICS = { 'ą': 'a', 'ć': 'c', 'ę': 'e', 'ł': 'l', 'ń': 'n', 'ó': 'o', 'ś': 's', 'ż': 'z', 'ź': 'z', 'ß': 'ss', 'æ': 'ae', 'ø': 'o' };

// Male litery + brak polskich znakow (do porownan i wyszukiwania).
export function normalizeRoomText(s) {
  const raw = String(s == null ? '' : s).toLowerCase();
  let out = '';
  for (const ch of raw) out += (DIACRITICS[ch] || ch);
  try { out = out.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) {}
  return out;
}

// Tagi karty przykladu na podstawie nazwy, sluga, grupy i podpisu (czysta funkcja — testowalna).
export function roomCardTags(input) {
  const o = input || {};
  const name = normalizeRoomText(o.name);
  const slug = normalizeRoomText(o.slug);
  const subtitle = normalizeRoomText(o.subtitle);
  const group = String(o.groupId || '');
  const id = normalizeRoomText(o.id);
  const text = name + ' ' + slug + ' ' + subtitle + ' ' + id;
  const tags = [];
  const add = (t) => { if (t && tags.indexOf(t) < 0) tags.push(t); };
  if (/^kuchnia/.test(name) || /kuchnia/.test(slug) || group === 'kitchen') add('kitchen');
  if (/^salon/.test(name) || group === 'living') add('living');
  if (/^(sypialnia|poddasze)/.test(name) || group === 'bedroom') add('bedroom');
  if (/^lazienka/.test(name) || group === 'bath') add('bath');
  if (/^pokoj/.test(name) || group === 'kids') add('kids');
  if (/nastolatka/.test(text)) add('teen');
  if (/^biuro/.test(name)) add('office');
  if (/^(przedpokoj|pralnia|garaz)/.test(name)) add('service');
  if (/^(parter|mieszkanie)/.test(name) || group === 'whole' || slug === 'parter' || slug === 'mieszkanie') add('whole');
  if (/(wneka|pod skos|mala kuchnia)/.test(text)) add('niche');
  return tags;
}

// Czy karta pasuje do aktywnego tagu i zapytania? item = { tags: [...], text: '...' }.
export function matchRoomFilter(item, opts) {
  const it = item || {};
  const o = opts || {};
  const tag = o.tag || 'all';
  if (tag !== 'all') {
    const tags = Array.isArray(it.tags) ? it.tags : [];
    if (tags.indexOf(tag) < 0) return false;
  }
  const q = normalizeRoomText(o.query).trim();
  if (!q) return true;
  const hay = normalizeRoomText(it.text);
  const tokens = q.split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  return tokens.every((tok) => hay.indexOf(tok) >= 0);
}

// Liczba kart w kazdym tagu: { all: N, kitchen: n, ... }.
export function countByTag(items) {
  const list = Array.isArray(items) ? items : [];
  const out = { all: list.length };
  ROOM_TAG_DEFS.forEach((d) => { if (d.id !== 'all') out[d.id] = 0; });
  list.forEach((it) => {
    const tags = it && Array.isArray(it.tags) ? it.tags : [];
    ROOM_TAG_DEFS.forEach((d) => { if (d.id !== 'all' && tags.indexOf(d.id) >= 0) out[d.id] = (out[d.id] || 0) + 1; });
  });
  return out;
}

// Widoczne tagi: 'all' zawsze, pozostale tylko gdy maja co najmniej 1 przyklad.
export function visibleRoomTags(counts) {
  const c = counts || {};
  return ROOM_TAG_DEFS.filter((d) => d.id === 'all' || (Number(c[d.id]) || 0) > 0);
}

// Tekst licznika: "Pokazano {n} z {total} przykladow".
export function roomCountText(shown, total, t) {
  const tr = typeof t === 'function' ? t : (k) => k;
  return tr('rooms.count').replace('{n}', String(Number(shown) || 0)).replace('{total}', String(Number(total) || 0));
}

// Stan filtra (czysty): z normalizacja tagu do listy i przycieciem zapytania.
export function normalizeRoomFilterState(state, defs) {
  const s = state || {};
  const list = Array.isArray(defs) && defs.length ? defs : ROOM_TAG_DEFS;
  const ids = list.map((d) => d.id);
  const tag = ids.indexOf(s.tag) >= 0 ? s.tag : 'all';
  return { tag, query: String(s.query == null ? '' : s.query) };
}
