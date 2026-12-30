// S716: dopasowanie nazwy materiału z nl (odmiany, bez ogonków, pomyłki STT) -> materiał z listy projektu.
export function normalizeMaterialQuery(s) {
  return String(s == null ? '' : s).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0142/g, 'l')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

const compact = (s) => s.replace(/\s+/g, '');

function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = new Array(n + 1);
  let cur = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev; prev = cur; cur = tmp;
  }
  return prev[n];
}

// Aliasy nazw potocznych / skrótów (po normalizacji bez ogonków).
export const MATERIAL_ALIASES = {
  'dab sonoma': 'm-sonoma18', 'dabsonoma': 'm-sonoma18', 'sonoma': 'm-sonoma18',
  'bialy mat': 'm-white18', 'biala mat': 'm-white18', 'bialy': 'm-white18', 'biala': 'm-white18',
  'czarny mat': 'm-black18', 'czarny': 'm-black18',
  'dab naturalny': 'm-oak-natural18', 'orzech': 'm-walnut18', 'wenge': 'm-wenge18',
  'sosna': 'm-sosna18', 'brzoza': 'm-brzoza18', 'klon': 'm-klon18', 'bambus': 'm-bambus18',
  'marmur': 'm-marble18', 'beton': 'm-concrete18', 'szklo': 'm-glass4', 'lustro': 'm-mirror'
};

export function resolveMaterial(query, mats) {
  const qn = normalizeMaterialQuery(query);
  if (!qn) return null;
  const list = Array.isArray(mats) ? mats : [];
  if (!list.length) return null;
  const qc = compact(qn);
  const aliasId = MATERIAL_ALIASES[qn] || MATERIAL_ALIASES[qc];
  if (aliasId) {
    const hit = list.find((m) => m && m.id === aliasId);
    if (hit) return hit;
  }
  // S716: dopasowanie aliasu odporne na pomyłki STT (np. „dom pssonoma”, „dąb, co noma” -> dąb sonoma)
  const qt = qn.split(' ').filter((t) => t.length >= 3);
  for (const [key, id] of Object.entries(MATERIAL_ALIASES)) {
    const kn = normalizeMaterialQuery(key);
    const kc = compact(kn);
    if (qn === kn || qc === kc) { const hit = list.find((m) => m && m.id === id); if (hit) return hit; }
    const kt = kn.split(' ').filter((t) => t.length >= 3);
    let hits = 0;
    for (const ktok of kt) {
      for (const t of qt) {
        const tol = Math.max(1, Math.floor(Math.max(ktok.length, t.length) * (kt.length <= 1 ? 0.25 : 0.3)));
        if (ktok === t || ktok.includes(t) || t.includes(ktok) || lev(ktok, t) <= tol) { hits++; break; }
      }
    }
    const need = kt.length <= 1 ? 1 : Math.max(1, Math.ceil(kt.length / 2));
    const compactClose = qc.length >= 5 && lev(qc, kc) <= Math.max(1, Math.floor(Math.max(qc.length, kc.length) * (kt.length <= 1 ? 0.25 : 0.3)));
    if ((kt.length && hits >= need) || compactClose) { const hit = list.find((m) => m && m.id === id); if (hit) return hit; }
  }
  let best = null, bestScore = 0;
  for (const m of list) {
    if (!m) continue;
    const idn = normalizeMaterialQuery(m.id);
    const nameN = normalizeMaterialQuery(m.name || '');
    const idc = compact(idn), nameC = compact(nameN);
    let score = 0;
    if (qn === idn || qn === nameN || qc === idc || qc === nameC) score = 100;
    else if (nameN && ((' ' + nameN + ' ').includes(' ' + qn + ' ') || (' ' + qn + ' ').includes(' ' + nameN + ' '))) score = 85;
    else if (qc.length >= 3 && (nameC.includes(qc) || qc.includes(nameC))) score = 80;
    else {
      const nt = nameN.split(' ').filter(Boolean);
      const qt = qn.split(' ').filter((t) => t.length >= 3);
      let tokHit = 0;
      for (const t of qt) {
        for (const n of nt) {
          const tol = Math.max(1, Math.floor(Math.max(t.length, n.length) * 0.3));
          if (n.includes(t) || t.includes(n) || lev(t, n) <= tol) { tokHit++; break; }
        }
      }
      if (qt.length && tokHit === qt.length) score = 72 + tokHit;
      else if (tokHit) score = 56 + tokHit * 3;
      const d = lev(qc, nameC);
      const tolC = Math.max(2, Math.floor(Math.max(qc.length, nameC.length) * 0.3));
      if (d <= tolC) score = Math.max(score, 62);
    }
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return bestScore >= 60 ? best : null;
}
