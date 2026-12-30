// S712: rozpoznawanie nazw dekoracji (PL, odmiana) -> id z decorations.js + komenda `decor <nazwa>`.
import * as decorations from './decorations.js';
import { normalizeDecorQuery, resolveDecorAlias } from './decor-aliases.js';

export function resolveDecorationByName(query) {
  const raw = String(query == null ? '' : query).replace(/^["'\s]+|["'\s]+$/g, '').trim();
  if (!raw) return null;
  const norm = normalizeDecorQuery(raw);
  if (!norm) return null;
  const direct = decorations.decorationById(raw) || decorations.decorationById(norm);
  if (direct) return direct.id;
  const alias = resolveDecorAlias(raw);
  if (alias && decorations.decorationById(alias)) return alias;
  // fallback: wyszukiwarka dekoracji (id, keywords, nazwa PL/EN)
  const hits = decorations.filterDecorations(norm);
  if (hits && hits.length) return hits[0].id;
  // prosta stemizacja polskich końcówek (kota -> kot, donice -> donic...)
  const stems = [norm.replace(/[aeiouy]$/, ''), norm.replace(/(ie|y|e|a|u|em|om)$/, '')].filter((s) => s && s.length >= 3);
  for (const s of stems) {
    const h2 = decorations.filterDecorations(s);
    if (h2 && h2.length) return h2[0].id;
  }
  return null;
}

export function runDecorCommand(api, args) {
  const a = api || {};
  const list = Array.isArray(args) ? args : String(args == null ? '' : args).split(/\s+/);
  const q = list.join(' ').trim();
  const i18n = a.i18n || null;
  const tt = (key, fallback) => (i18n && typeof i18n.t === 'function' ? i18n.t(key) : fallback);
  if (!q) return tt('cmd.decorUsage', 'decor <nazwa> (np. kot, kwiatek, donica, monstera, lampa)');
  const id = resolveDecorationByName(q);
  const dec = id ? decorations.decorationById(id) : null;
  if (!dec) return tt('cmd.decorNotFound', 'Nie znam dekoracji: {q}').replace('{q}', q);
  if (typeof a.applyDecoration === 'function') a.applyDecoration(id);
  const name = dec.labelKey && i18n && typeof i18n.t === 'function' ? i18n.t(dec.labelKey) : id;
  return tt('cmd.decorAdded', 'Dodano dekorację: {name}').replace('{name}', name);
}
