// S158: Podnosniki Blum Aventos (HK/HL/HF) do szafek wiszacych z frontem uchylnym (klapa).
// Wspolne definicje dla generatora szablonu, kreatora kuchni, BOM, wyceny i listy zakupow.

export const AVENTOS_TYPES = ['hk', 'hl', 'hf'];

export const AVENTOS_INFO = {
  hk: { id: 'hk', name: 'Blum Aventos HK', short: 'Aventos HK', priceKey: 'aventosHk', fronts: 1, labelKey: 'lift.hk' },
  hl: { id: 'hl', name: 'Blum Aventos HL', short: 'Aventos HL', priceKey: 'aventosHl', fronts: 1, labelKey: 'lift.hl' },
  hf: { id: 'hf', name: 'Blum Aventos HF', short: 'Aventos HF', priceKey: 'aventosHf', fronts: 2, labelKey: 'lift.hf' }
};

// '' = brak podnosnika (zwykle drzwi); akceptuje 'HK', 'hl', 'aventos-hf' itp.
export function normalizeLift(v) {
  const raw = String(v == null ? '' : v).trim().toLowerCase();
  const s = raw.replace(/^aventos[-_ ]?/, '');
  if (s === 'hk' || s === 'hl' || s === 'hf') return s;
  return '';
}

export function liftInfo(v) {
  const id = normalizeLift(v);
  return id ? AVENTOS_INFO[id] : null;
}

export function liftPriceKey(v) {
  const info = liftInfo(v);
  return info ? info.priceKey : '';
}

// Liczba frontow: HK/HL = 1 klapa uchylna, HF = 2 fronty (uchylno-skladany).
export function liftFrontCount(v) {
  const id = normalizeLift(v);
  if (!id) return 0;
  return id === 'hf' ? 2 : 1;
}

// Szt. silownikow na szafke: 2 szt. do 900 mm, 4 szt. dla szafek szerszych (> 900 mm).
export function liftStrutCount(v, width) {
  if (!normalizeLift(v)) return 0;
  return (Number(width) || 0) > 900 ? 4 : 2;
}

// Zawiasy klapowe na jeden front (gorna krawedz klapy).
export function liftHingesPerFront(v) {
  return normalizeLift(v) ? 2 : 0;
}
