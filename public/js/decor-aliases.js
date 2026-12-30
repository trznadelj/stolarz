// S712: aliasy nazw dekoracji PL (odmiana) -> id z decorations.js. Moduł bez zależności (importowany przez nlp.js, także w Node/eval-ai bez three).
export const DECOR_ALIASES = {
  kot: 'kot', kota: 'kot', kotu: 'kot', kotem: 'kot', koty: 'kot', kociak: 'kot', kociaka: 'kot', kotek: 'kot',
  kwiatek: 'kwiatek', kwiatka: 'kwiatek', kwiatkiem: 'kwiatek', kwiatki: 'kwiatek', kwiatkow: 'kwiatek', kwiat: 'kwiatek',
  donica: 'donica', donice: 'donica', donicy: 'donica', donice2: 'donica', doniczka: 'donica', doniczke: 'donica', doniczki: 'donica', doniczek: 'donica',
  monstera: 'monstera-srednia', monstery: 'monstera-srednia', monstere: 'monstera-srednia', monsterze: 'monstera-srednia', 'monstera-srednia': 'monstera-srednia', 'monstera-duza': 'monstera-duza', 'monstera-mala': 'monstera-mala',
  lampa: 'lampa-podlogowa', lampy: 'lampa-podlogowa', lampe: 'lampa-podlogowa', lampie: 'lampa-podlogowa', lampek: 'lampa-podlogowa', 'lampa-podlogowa': 'lampa-podlogowa',
  lampka: 'lampka', lampki: 'lampka', lampke: 'lampka', lampce: 'lampka',
  kinkiet: 'kinkiet', kinkieta: 'kinkiet', kinkiety: 'kinkiet',
  plafon: 'plafon-ring', plafonu: 'plafon-ring', plafony: 'plafon-ring', 'plafon-ring': 'plafon-ring',
  wazon: 'wazon', wazonu: 'wazon', wazony: 'wazon', wazonie: 'wazon',
  poduszka: 'poduszki', poduszki: 'poduszki', poduszek: 'poduszki', poduszke: 'poduszki',
  dywan: 'dywan', dywanu: 'dywan', dywany: 'dywan', dywanem: 'dywan',
  swiece: 'swiece', swieca: 'swiece', swiecy: 'swiece', swieczki: 'swiece', swieczka: 'swiece',
  krzeslo: 'krzeslo-drewniane', krzesla: 'krzeslo-drewniane', krzesle: 'krzeslo-drewniane', krzesel: 'krzeslo-drewniane', 'krzeslo-drewniane': 'krzeslo-drewniane',
  fotel: 'fotel-nowoczesny', fotela: 'fotel-nowoczesny', fotele: 'fotel-nowoczesny', fotelu: 'fotel-nowoczesny', 'fotel-nowoczesny': 'fotel-nowoczesny',
  wachlarz: 'wachlarz', wachlarza: 'wachlarz'
};

export function normalizeDecorQuery(query) {
  return String(query == null ? '' : query)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0142/g, 'l')
    .replace(/\.glb$/i, '')
    .replace(/[^a-z0-9\s-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveDecorAlias(query) {
  const norm = normalizeDecorQuery(query);
  if (!norm) return null;
  if (DECOR_ALIASES[norm]) return DECOR_ALIASES[norm];
  const toks = norm.split(' ');
  for (let i = toks.length - 1; i >= 0; i--) {
    if (DECOR_ALIASES[toks[i]]) return DECOR_ALIASES[toks[i]];
  }
  return null;
}
