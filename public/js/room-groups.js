// S260: grupy przykladowych pomieszczen (kolejnosc sekcji w oknie "Wszystkie przykłady…").
// Czyste dane + funkcje (bez DOM), dzieki czemu latwo je testowac.

export const ROOM_GROUPS = Object.freeze([
  { id: 'kitchen', titleKey: 'rooms.group.kitchen', match: /^Kuchnia/ },
  { id: 'living', titleKey: 'rooms.group.living', match: /^Salon/ },
  { id: 'bedroom', titleKey: 'rooms.group.bedroom', match: /^(Sypialnia|Poddasze)/, order: ['Sypialnia', 'Sypialnia hotelowa', 'Poddasze', 'Poddasze — szafa pod skos'] },
  { id: 'kids', titleKey: 'rooms.group.kids', match: /^Pokój/, order: ['Pokój niemowlaka', 'Pokój 5-latka', 'Pokój nastolatka'] },
  { id: 'bath', titleKey: 'rooms.group.bath', match: /^Łazienka/ },
  { id: 'utility', titleKey: 'rooms.group.utility', match: /^(Biuro|Przedpokój|Pralnia|Garaż)/ },
  { id: 'whole', titleKey: 'rooms.group.whole', match: null }, // Parter / Mieszkanie — karty specjalne, nie presety
  { id: 'other', titleKey: 'rooms.group.other', match: null, fallback: true }
]);

// Karty specjalne dodawane w app.js poza ROOM_PRESETS — kazda trafia do swojej grupy.
export const SPECIAL_ROOM_GROUPS = Object.freeze({
  'kuchnia-szawlowa': 'kitchen',
  'kuchnia-wow': 'kitchen',
  'kuchnia-ref-01': 'kitchen',
  'kuchnia-ref-03': 'kitchen',
  'kuchnia-ref-07': 'kitchen',
  'kuchnia-ref-09': 'kitchen',
  'kuchnia-ref-02': 'kitchen',
  'kuchnia-ref-04': 'kitchen',
  'kuchnia-ref-05': 'kitchen',
  'kuchnia-ref-06': 'kitchen',
  'kuchnia-ref-08': 'kitchen',
  'kuchnia-ref-10': 'kitchen',
  'parter': 'whole',
  'mieszkanie': 'whole'
});

export function presetGroupId(name) {
  for (const g of ROOM_GROUPS) {
    if (g.match && g.match.test(String(name || ''))) return g.id;
  }
  return 'other';
}

export function groupForExtra(key) {
  return SPECIAL_ROOM_GROUPS[key] || 'other';
}

// Zwraca liste grup w kolejnosci ROOM_GROUPS. Kazdy preset trafia do dokladnie jednej grupy.
// 'whole' zostaje zawsze (czeka na karty specjalne); 'other' tylko gdy sa nieprzypisane presety.
export function groupRoomPresets(presets) {
  const list = Array.isArray(presets) ? presets : [];
  const groups = ROOM_GROUPS.map((g) => ({ id: g.id, titleKey: g.titleKey, fallback: !!g.fallback, order: g.order || null, items: [] }));
  const byId = new Map(groups.map((g) => [g.id, g]));
  list.forEach((p, index) => {
    const gid = presetGroupId(p && p.name);
    const g = byId.get(gid) || byId.get('other');
    g.items.push({ index, name: p && p.name });
  });
  for (const g of groups) {
    if (!g.order) continue;
    const rank = (it) => { const k = g.order.indexOf(it.name); return k < 0 ? g.order.length : k; };
    g.items.sort((a, b) => rank(a) - rank(b) || a.index - b.index);
  }
  return groups.filter((g) => g.items.length > 0 || g.id === 'whole');
}
