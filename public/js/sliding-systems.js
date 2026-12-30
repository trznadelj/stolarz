// Katalog systemów drzwi przesuwnych do szaf — Sevroll (DR FRAME LINE, DR, Drive) oraz systemy dostępne w Leroy Merlin.
// Parametry katalogowe (mm): światło u góry (pod prowadnicą/torem), światło u dołu (nad podłogą/rolkami),
// zakładka skrzydeł, max szerokość skrzydła, max masa skrzydła (kg), cena zestawu za skrzydło.
export const SLIDING_SYSTEMS = [
  {
    id: 'sevroll-frame-line', name: 'Sevroll DR FRAME LINE', brand: 'Sevroll',
    topClear: 40, bottomClear: 20, overlap: 40, leafT: 18, leafGap: 4,
    maxLeafW: 1100, maxLeafH: 2600, maxWeightKg: 40, price: 210,
    note: { pl: 'System ramowy Sevroll DR FRAME LINE: skrzydła z płyty 18 mm w obwodowej ramie aluminiowej, ciche łożyska, pełna regulacja. Maks. skrzydło 1100 mm / 40 kg.', en: 'Sevroll DR FRAME LINE frame system: 18 mm board leaves with aluminium perimeter frame, soft rollers, full adjustment. Max leaf 1100 mm / 40 kg.' }
  },
  {
    id: 'sevroll-dr', name: 'Sevroll DR (standard)', brand: 'Sevroll',
    topClear: 35, bottomClear: 18, overlap: 30, leafT: 18, leafGap: 4,
    maxLeafW: 1000, maxLeafH: 2500, maxWeightKg: 35, price: 135,
    note: { pl: 'System przesuwny Sevroll DR: dwa tory (przód/tył), rolki dolne i prowadnica górna; skrzydła z płyty 18 mm. Maks. skrzydło 1000 mm / 35 kg.', en: 'Sevroll DR sliding system: two tracks (front/rear), bottom rollers and top guide; 18 mm board leaves. Max leaf 1000 mm / 35 kg.' }
  },
  {
    id: 'sevroll-drive', name: 'Sevroll Drive DXP (cichy, miękki najazd)', brand: 'Sevroll',
    topClear: 30, bottomClear: 15, overlap: 30, leafT: 18, leafGap: 4,
    maxLeafW: 1200, maxLeafH: 2700, maxWeightKg: 60, price: 260,
    note: { pl: 'Sevroll Drive: wózki z łożyskami i miękkim domknięciem (soft-close), większa nośność. Maks. skrzydło 1200 mm / 60 kg.', en: 'Sevroll Drive: ball-bearing carriages with soft-close, higher load. Max leaf 1200 mm / 60 kg.' }
  },
  {
    id: 'lm-standard', name: 'System przesuwny standardowy (Leroy Merlin)', brand: 'Leroy Merlin',
    topClear: 40, bottomClear: 20, overlap: 25, leafT: 18, leafGap: 4,
    maxLeafW: 1000, maxLeafH: 2400, maxWeightKg: 30, price: 95,
    note: { pl: 'Podstawowy zestaw dostępny w Leroy Merlin: prowadnica górna + rolki dolne, skrzydła z płyty 18 mm. Maks. skrzydło 1000 mm / 30 kg.', en: 'Basic Leroy Merlin kit: top rail + bottom rollers, 18 mm board leaves. Max leaf 1000 mm / 30 kg.' }
  },
  {
    id: 'lm-alu', name: 'System przesuwny z profilem aluminiowym (Leroy Merlin)', brand: 'Leroy Merlin',
    topClear: 45, bottomClear: 22, overlap: 40, leafT: 18, leafGap: 4,
    maxLeafW: 1100, maxLeafH: 2600, maxWeightKg: 35, price: 185,
    note: { pl: 'Zestaw z profilami aluminiowymi (uchwyt zintegrowany z ramą), ciche wózki. Maks. skrzydło 1100 mm / 35 kg.', en: 'Kit with aluminium profiles (handle integrated in frame), quiet carriages. Max leaf 1100 mm / 35 kg.' }
  }
];

export const DEFAULT_SLIDING_SYSTEM = 'sevroll-frame-line';

export function slidingSystemById(id) {
  return SLIDING_SYSTEMS.find((s) => s.id === id) || SLIDING_SYSTEMS[0];
}

export function slidingSystemFor(p) {
  return slidingSystemById(p && (p.slideSystem || p.system || p));
}

// Wymiarówka drzwi przesuwnych.
// zwraca: system, leafCount (min. liczba skrzydeł wg limitu szerokości), doorW, doorH, overlap,
// zFront/zBack (płaszczyzny skrzydeł względem frontu korpusu), extraDepth (ile wystają przed korpus), leafWeightKg.

// Kierunek i zakres suwu skrzydła: do granicy szafy ORAZ bez kolizji z innym skrzydłem na tym samym torze.
// leaves: [{ xL, front }] dla wszystkich skrzydeł (xL = środek skrzydła w lokalnym X zestawu).
export function slidingLeafTravel(xL, doorW, front, wantDir, innerW, leaves) {
  const gap = 2;
  const minX = -innerW / 2, maxX = innerW / 2;
  const same = (leaves || []).filter((l) => l.front === front && Math.abs(l.xL - xL) > 1).sort((a, b) => a.xL - b.xL);
  const limitDir = (dir) => {
    let room = dir > 0 ? (maxX - (xL + doorW / 2)) : ((xL - doorW / 2) - minX);
    if (dir > 0) {
      const nr = same.find((l) => l.xL > xL);
      if (nr) room = Math.min(room, (nr.xL - doorW / 2) - (xL + doorW / 2) - gap);
    } else {
      const prev = same.filter((l) => l.xL < xL).pop();
      if (prev) room = Math.min(room, (xL - doorW / 2) - (prev.xL + doorW / 2) - gap);
    }
    return Math.max(0, room);
  };
  let dir = wantDir;
  let avail = limitDir(dir);
  const other = limitDir(-dir);
  if (avail < Math.min(doorW, 60) && other > avail) { dir = -dir; avail = other; }
  const travel = Math.max(0, Math.min(doorW, avail));
  return { slideDir: dir, slideTravel: Math.round(travel * 10) / 10 };
}

// S407: skrzydlo sciete pod skosem nie moze przesuwac sie w strone nizszego sufitu (wchodziloby w skos/sciane).
// lowLeft = nizsza strona po lewej; bezpieczny kierunek to w strone wyzszego sufitu.
export function slopeSafeSlidingTravel(door, lowLeft) {
  if (!door) return 0;
  const travel = Number(door.slideTravel) || 0;
  if (!door.cutDoor || travel <= 0) return travel;
  const towardLow = lowLeft ? (door.slideDir < 0) : (door.slideDir > 0);
  return towardLow ? 0 : travel;
}

export function slidingDims(p) {
  const sys = slidingSystemFor(p);
  const w = Number(p.width) || 2000, h = Number(p.height) || 2200, d = Number(p.depth) || 600;
  const t = Number(p.thickness) || sys.leafT || 18;
  const innerW = Math.max(100, w - 2 * t);
  const want = Math.max(2, Math.round(Number(p.doors) || 2));
  const overlap = sys.overlap || 30;
  // minimalna liczba skrzydeł, żeby spełnić limit szerokości
  let leafCount = want;
  const minForWidth = Math.max(2, Math.ceil((innerW - overlap) / Math.max(200, (sys.maxLeafW || 1100) - overlap)));
  if (leafCount < minForWidth) leafCount = minForWidth;
  const doorW = Math.max(100, (innerW + overlap * (leafCount - 1)) / leafCount);
  const doorH = Math.max(200, h - (sys.topClear || 35) - (sys.bottomClear || 18));
  const leafGap = sys.leafGap != null ? sys.leafGap : 4;
  const zBack = d / 2 + leafGap + t / 2;                 // tylny tor (bliżej korpusu)
  const zFront = d / 2 + leafGap + t + leafGap + t / 2;  // przedni tor
  const extraDepth = d / 2 + leafGap + 2 * t + leafGap;  // całkowita głębokość z drzwiami (od środka korpusu)
  const leafWeightKg = Math.round((doorW * doorH / 1e6) * (t / 1000) * 720 * 10) / 10;
  return { sys, leafCount, doorW, doorH, overlap, zFront, zBack, extraDepth, leafWeightKg, leafT: t, leafGap };
}
