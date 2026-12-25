// Katalog stelaży szuflad (systemów prowadnic) — wg oferty Häfele.pl (BLUM, Hettich, Grass, Häfele)
// oraz prowadnic dostępnych w Leroy Merlin (rolkowe, kulkowe, ukryte).
// S159: systemy szuflad z oferty Belmeb — Blum MERIVOBOX, TIP-ON BLUMOTION, BLUMOTION,
// SERVO-DRIVE, Hettich Actro YOU, prowadnice dolnego montażu oraz Shelf Futura SMOVE.
// Ceny systemów: wyłącznie PRICES.runners w pricing.js (zł/para).
//
// kind:
//  'rail'      — prowadnica boczna (rolkowa/kulkowa) + skrzynia z płyty (boki z płyty, dno 16 mm)
//  'undermount'— prowadnica ukryta pod dnem (Blum TANDEM/MOVENTO) + skrzynia z płyty 16 mm
//  'box'       — gotowy metalowy box (Legrabox/Tandembox/AvanTech/Nova Pro/Drawer 6000):
//                boki i tył w zestawie systemu, wycinamy tylko front i dno.
//
// clearance — światło z każdej strony między wewnętrzną ścianą korpusu a zewnętrznym bokiem skrzynki [mm].
// lengths   — dostępne długości prowadnic / nominalne długości skrzynek [mm] (skrzynia depth = długość).
// sideThickness — grubość boku skrzynki (płyta lub bok metalowy) [mm].
// sideHeight — stała wysokość boku (systemy metalowe) [mm].
// sideDrop / sideMin / sideMax — wysokość boku skrzyni z płyty: front − sideDrop, ograniczona do [sideMin, sideMax].
export const DRAWER_SYSTEMS = [
  {
    id: 'lm-rolkowa', sku: 'lm-rolkowa', name: 'Prowadnica rolkowa (Leroy Merlin)', brand: 'Leroy Merlin', kind: 'rail',
    clearance: 12.5, lengths: [250, 300, 350, 400, 450, 500, 550, 600],
    sideThickness: 16, sideDrop: 25, sideMin: 70, sideMax: 160,
    bottomThickness: 16, loadKg: 20,
    note: { pl: 'Prowadnica boczna rolkowa. Szerokość skrzynki = światło korpusu − 25 mm; boki z płyty (wg „Płyta”), dno 16 mm.', en: 'Roller side runner. Box width = opening − 25 mm; board sides (Board field), 16 mm bottom.' }
  },
  {
    id: 'lm-kulkowa', sku: 'lm-kulkowa', name: 'Prowadnica kulkowa pełny wysuw (Leroy Merlin)', brand: 'Leroy Merlin', kind: 'rail',
    clearance: 12.7, lengths: [250, 300, 350, 400, 450, 500, 550, 600],
    sideThickness: 16, sideDrop: 25, sideMin: 70, sideMax: 160,
    bottomThickness: 16, loadKg: 35,
    note: { pl: 'Prowadnica kulkowa pełny wysuw (łożysko kulkowe). Szerokość skrzynki = światło korpusu − 25,4 mm; boki z płyty, dno 16 mm.', en: 'Full-extension ball-bearing runner. Box width = opening − 25.4 mm; board sides, 16 mm bottom.' }
  },
  {
    id: 'hafele-kulkowa', sku: 'hafele-kulkowa', name: 'Häfele prowadnica kulkowa pełny wysuw', brand: 'Häfele', kind: 'rail',
    clearance: 12.7, lengths: [250, 300, 350, 400, 450, 500, 550, 600],
    sideThickness: 16, sideDrop: 25, sideMin: 70, sideMax: 160,
    bottomThickness: 16, loadKg: 45,
    note: { pl: 'Prowadnica kulkowa pełny wysuw Häfele, boki z płyty, dno 16 mm; światło 12,7 mm na stronę.', en: 'Häfele full-extension ball-bearing runner, board sides, 16 mm bottom; 12.7 mm each side.' }
  },
  {
    id: 'blum-tandem-560h', sku: 'blum-tandem-560h', name: 'Blum TANDEM 560H (ukryta podszafkowa)', brand: 'Blum', kind: 'undermount',
    clearance: 5, lengths: [250, 300, 350, 400, 450, 500, 550, 600],
    sideThickness: 16, sideDrop: 25, sideMin: 70, sideMax: 160,
    bottomThickness: 16, loadKg: 30,
    note: { pl: 'Prowadnica ukryta pod dnem. Szerokość skrzynki = światło korpusu − 10 mm; boki z płyty, dno 16 mm.', en: 'Concealed undermount runner. Box width = opening − 10 mm; board sides, 16 mm bottom.' }
  },
  {
    id: 'blum-movento', sku: 'blum-movento', name: 'Blum MOVENTO 760H (ukryta podszafkowa)', brand: 'Blum', kind: 'undermount',
    clearance: 5, lengths: [250, 300, 350, 400, 450, 500, 550, 600],
    sideThickness: 16, sideDrop: 25, sideMin: 70, sideMax: 160,
    bottomThickness: 16, loadKg: 40,
    note: { pl: 'Prowadnica ukryta 4D pod dnem, boki z płyty, dno 16 mm, nośność 40 kg; światło 5 mm na stronę.', en: 'Concealed 4D undermount runner, board sides, 16 mm bottom, 40 kg; 5 mm each side.' }
  },
  {
    id: 'hafele-drawer-6000', sku: 'hafele-drawer-6000', name: 'Häfele Drawer 6000 (metalowy box)', brand: 'Häfele', kind: 'box',
    clearance: 21, lengths: [270, 300, 350, 400, 450, 500, 550, 650],
    sideThickness: 16, sideHeight: 83, bottomThickness: 16, loadKg: 30,
    note: { pl: 'Gotowy metalowy box: boki i tył w zestawie, wycinasz front i dno 16 mm. Szerokość skrzynki = światło korpusu − 42 mm.', en: 'Ready metal box: sides/back in the kit, cut front and 16 mm bottom. Box width = opening − 42 mm.' }
  },
  {
    id: 'blum-tandembox', sku: 'blum-tandembox', name: 'Blum TANDEMBOX antaro (metalowy box)', brand: 'Blum', kind: 'box',
    clearance: 21, lengths: [270, 300, 350, 400, 450, 500, 550, 650],
    sideThickness: 16, sideHeight: 83, bottomThickness: 16, loadKg: 30,
    note: { pl: 'Metalowy box z relingami, zestaw z prowadnicą ukrytą, dno 16 mm do wycięcia. Szerokość skrzynki = światło korpusu − 42 mm.', en: 'Metal box with rails and concealed runner, 16 mm bottom to cut. Box width = opening − 42 mm.' }
  },
  {
    id: 'blum-legrabox', sku: 'blum-legrabox', name: 'Blum LEGRABOX pure (metalowy box)', brand: 'Blum', kind: 'box',
    clearance: 21, lengths: [270, 300, 350, 400, 450, 500, 550, 650],
    sideThickness: 12.8, sideHeight: 89, bottomThickness: 16, loadKg: 40,
    note: { pl: 'Smukły metalowy box (bok 12,8 mm), pełny wysuw, dno 16 mm do wycięcia. Szerokość skrzynki = światło korpusu − 42 mm.', en: 'Slim metal box (12.8 mm side), full extension, 16 mm bottom to cut. Box width = opening − 42 mm.' }
  },
  {
    id: 'hettich-avantech', sku: 'hettich-avantech', name: 'Hettich AvanTech YOU (metalowy box)', brand: 'Hettich', kind: 'box',
    clearance: 21, lengths: [270, 300, 350, 400, 450, 500, 550, 650],
    sideThickness: 16, sideHeight: 88, bottomThickness: 16, loadKg: 40,
    note: { pl: 'Metalowy box AvanTech YOU, pełny wysuw, dno 16 mm do wycięcia. Szerokość skrzynki = światło korpusu − 42 mm.', en: 'AvanTech YOU metal box, full extension, 16 mm bottom to cut. Box width = opening − 42 mm.' }
  },
  {
    id: 'hettich-innotatira', sku: 'hettich-innotatira', name: 'Hettich InnoTech Atira (metalowy box)', brand: 'Hettich', kind: 'box',
    clearance: 21, lengths: [270, 300, 350, 400, 450, 500, 550, 650],
    sideThickness: 16, sideHeight: 86, bottomThickness: 16, loadKg: 25,
    note: { pl: 'Metalowy box InnoTech Atira, pełny wysuw, dno 16 mm do wycięcia. Szerokość skrzynki = światło korpusu − 42 mm.', en: 'InnoTech Atira metal box, full extension, 16 mm bottom to cut. Box width = opening − 42 mm.' }
  },
  {
    id: 'grass-novapro', sku: 'grass-novapro', name: 'Grass Nova Pro Scala (metalowy box)', brand: 'Grass', kind: 'box',
    clearance: 21, lengths: [270, 300, 350, 400, 450, 500, 550, 650],
    sideThickness: 16, sideHeight: 89, bottomThickness: 16, loadKg: 40,
    note: { pl: 'Metalowy box Nova Pro Scala, pełny wysuw, dno 16 mm do wycięcia. Szerokość skrzynki = światło korpusu − 42 mm.', en: 'Nova Pro Scala metal box, full extension, 16 mm bottom to cut. Box width = opening − 42 mm.' }
  },
  {
    id: 'lm-rolkowa-full', sku: 'lm-rolkowa-full', name: 'Prowadnica rolkowa pełny wysuw (Leroy Merlin)', brand: 'Leroy Merlin', kind: 'rail',
    clearance: 12.5, lengths: [250, 300, 350, 400, 450, 500, 550, 600],
    sideThickness: 16, sideDrop: 25, sideMin: 70, sideMax: 160,
    bottomThickness: 16, loadKg: 25,
    note: { pl: 'Prowadnica rolkowa 3-elementowa z pełnym wysuwem. Szerokość skrzynki = światło korpusu − 25 mm; boki z płyty, dno 16 mm.', en: 'Full-extension 3-member roller runner. Box width = opening − 25 mm; board sides, 16 mm bottom.' }
  },
  {
    id: 'hafele-matrixbox-p', sku: 'hafele-matrixbox-p', name: 'Häfele Matrix Box P (metalowy box)', brand: 'Häfele', kind: 'box',
    clearance: 21, lengths: [270, 300, 350, 400, 450, 500, 550, 650],
    sideThickness: 16, sideHeight: 90, bottomThickness: 16, loadKg: 40,
    note: { pl: 'Gotowy metalowy box Matrix Box P z ukrytą prowadnicą, dno 16 mm do wycięcia. Szerokość skrzynki = światło korpusu − 42 mm.', en: 'Matrix Box P metal box with concealed runner, 16 mm bottom to cut. Box width = opening − 42 mm.' }
  },
  // S159: systemy szuflad z oferty Belmeb (Blum / Hettich / Shelf).
  {
    id: 'merivobox', sku: 'belmeb-merivobox', name: 'Blum MERIVOBOX (metalowy box, pełny wysuw)', brand: 'Blum', kind: 'box', motion: 'manual', softClose: true,
    clearance: 21, lengths: [270, 300, 350, 400, 450, 500, 550, 600, 650],
    sideThickness: 16, sideHeight: 83, bottomThickness: 16, loadKg: 40,
    note: { pl: 'Blum MERIVOBOX: gotowy metalowy box z pełnym wysuwem, boki i tył w zestawie, wycinasz front i dno 16 mm. Szerokość skrzynki = światło korpusu − 42 mm.', en: 'Blum MERIVOBOX: ready metal box, full extension, sides and back in the kit, cut front and 16 mm bottom. Box width = opening − 42 mm.' }
  },
  {
    id: 'merivobox-tipon', sku: 'belmeb-merivobox-tipon', name: 'Blum MERIVOBOX TIP-ON BLUMOTION (push-to-open)', brand: 'Blum', kind: 'box', motion: 'tipon', softClose: true,
    clearance: 21, lengths: [270, 300, 350, 400, 450, 500, 550, 600, 650],
    sideThickness: 16, sideHeight: 83, bottomThickness: 16, loadKg: 40,
    note: { pl: 'MERIVOBOX z TIP-ON BLUMOTION: otwieranie przez naciśnięcie frontu (push-to-open) i cichy domyk. Bezuchwytowy montaż, dno 16 mm do wycięcia. Szerokość skrzynki = światło korpusu − 42 mm.', en: 'MERIVOBOX with TIP-ON BLUMOTION: push-to-open front and soft close, handle-less. 16 mm bottom to cut. Box width = opening − 42 mm.' }
  },
  {
    id: 'blumotion', sku: 'belmeb-blumotion', name: 'Blum TANDEM 560H BLUMOTION (cichy domyk)', brand: 'Blum', kind: 'undermount', motion: 'blumotion', softClose: true,
    clearance: 5, lengths: [250, 300, 350, 400, 450, 500, 550, 600],
    sideThickness: 16, sideDrop: 25, sideMin: 70, sideMax: 160,
    bottomThickness: 16, loadKg: 30,
    note: { pl: 'Prowadnica ukryta pod dnem z mechanizmem BLUMOTION (cichy, kontrolowany domyk). Szerokość skrzynki = światło korpusu − 10 mm; boki z płyty, dno 16 mm.', en: 'Concealed undermount runner with BLUMOTION soft-close. Box width = opening − 10 mm; board sides, 16 mm bottom.' }
  },
  {
    id: 'servo-drive', sku: 'belmeb-servo-drive', name: 'Blum SERVO-DRIVE (elektryczne otwieranie)', brand: 'Blum', kind: 'undermount', motion: 'servodrive', softClose: true,
    clearance: 5, lengths: [250, 300, 350, 400, 450, 500, 550, 600],
    sideThickness: 16, sideDrop: 25, sideMin: 70, sideMax: 160,
    bottomThickness: 16, loadKg: 40,
    note: { pl: 'SERVO-DRIVE: elektryczne wspomaganie otwierania szuflady (bezuchwytowe), prowadnica ukryta pod dnem, cichy domyk. Zestaw z napędem i modułem zasilania. Szerokość skrzynki = światło korpusu − 10 mm.', en: 'SERVO-DRIVE: electric drawer opening support (handle-less), concealed undermount runner, soft close. Kit with drive and power module. Box width = opening − 10 mm.' }
  },
  {
    id: 'actro-you', sku: 'belmeb-actro-you', name: 'Hettich Actro YOU (ukryta prowadnica do skrzyni z płyty)', brand: 'Hettich', kind: 'undermount', motion: 'manual', softClose: false,
    clearance: 5, lengths: [250, 300, 350, 400, 450, 500, 550, 600, 650, 700],
    sideThickness: 16, sideDrop: 25, sideMin: 70, sideMax: 160,
    bottomThickness: 16, loadKg: 40,
    note: { pl: 'Hettich Actro YOU: ukryta prowadnica dolnego montażu pod dnem szuflady z płyty, pełny wysuw. Szerokość skrzynki = światło korpusu − 10 mm; boki z płyty, dno 16 mm.', en: 'Hettich Actro YOU: concealed undermount runner for board drawers, full extension. Box width = opening − 10 mm; board sides, 16 mm bottom.' }
  },
  {
    id: 'undermount', sku: 'belmeb-undermount', name: 'Prowadnice dolnego montażu (ukryte pod dnem)', brand: 'Belmeb', kind: 'undermount', motion: 'manual', softClose: true,
    clearance: 5, lengths: [250, 300, 350, 400, 450, 500, 550, 600],
    sideThickness: 16, sideDrop: 25, sideMin: 70, sideMax: 160,
    bottomThickness: 16, loadKg: 35,
    note: { pl: 'Standardowe prowadnice dolnego montażu (ukryte pod dnem skrzyni z płyty), cichy domyk. Szerokość skrzynki = światło korpusu − 10 mm; boki z płyty, dno 16 mm.', en: 'Standard concealed undermount runners under a board drawer, soft close. Box width = opening − 10 mm; board sides, 16 mm bottom.' }
  },
  {
    id: 'smove', sku: 'belmeb-smove', name: 'Shelf Futura SMOVE (system szuflad)', brand: 'Shelf', kind: 'box', motion: 'manual', softClose: false,
    clearance: 21, lengths: [270, 300, 350, 400, 450, 500, 550, 600, 650],
    sideThickness: 16, sideHeight: 83, bottomThickness: 16, loadKg: 40,
    note: { pl: 'Shelf Futura SMOVE: system szuflad z metalowym boxem, pełny wysuw, boki i tył w zestawie; wycinasz front i dno 16 mm. Szerokość skrzynki = światło korpusu − 42 mm.', en: 'Shelf Futura SMOVE: drawer system with metal box, full extension, sides and back in the kit; cut front and 16 mm bottom. Box width = opening − 42 mm.' }
  },
  {
    id: 'custom', sku: 'custom', name: 'Własna skrzynia wg prowadnicy standardowej', brand: '—', kind: 'rail',
    clearance: 12.5, lengths: [250, 300, 350, 400, 450, 500, 550, 600],
    sideThickness: 16, sideDrop: 25, sideMin: 70, sideMax: 160,
    bottomThickness: 16, loadKg: 20,
    note: { pl: 'Skrzynia z płyty (grubość z pola „Płyta” 14/18 mm), prowadnica standardowa 12,5 mm na stronę, dno 16 mm.', en: 'Board box (thickness from Board field 14/18 mm), standard 12.5 mm runner each side, 16 mm bottom.' }
  }
];

export const DEFAULT_DRAWER_SYSTEM = 'lm-rolkowa';

export function drawerSystemById(id) {
  return DRAWER_SYSTEMS.find((s) => s.id === id) || DRAWER_SYSTEMS[DEFAULT_DRAWER_SYSTEM] || DRAWER_SYSTEMS[0];
}

export function drawerSystemFor(el) {
  return drawerSystemById(el && el.runner);
}

// Dobiera najdłuższą prowadnicę, która zmieści się w korpusie (z zapasem 4 mm z tyłu).
export function pickRunnerLength(sys, maxBoxDepth) {
  const lens = (sys && sys.lengths) || [500];
  let best = lens[0];
  for (const L of lens) if (L <= maxBoxDepth) best = L;
  return best;
}

// Długość prowadnicy elementu (mm): el.runnerLength, wstecznie el.depth; 0 gdy brak.
export function runnerLengthOf(el, fallback) {
  const raw = el ? (el.runnerLength != null && el.runnerLength !== '' ? el.runnerLength : el.depth) : null;
  const n = Number(raw);
  if (Number.isFinite(n) && n > 0) return Math.round(n);
  return fallback !== undefined ? fallback : 0;
}

// Czy długość jest standardową długością z katalogu systemu.
export function isStandardRunnerLength(sys, len) {
  const lens = (sys && Array.isArray(sys.lengths) && sys.lengths.length) ? sys.lengths : [];
  if (!lens.length) return true;
  return lens.indexOf(Math.round(Number(len) || 0)) >= 0;
}

// Normalizacja do standardowej długości z katalogu systemu: najdłuższa dostępna <= len
// (dla wartości poniżej najkrótszej — najkrótsza dostępna; dla braku — 500 mm lub pierwsza).
export function normalizeRunnerLength(sys, len) {
  const lens = (sys && Array.isArray(sys.lengths) && sys.lengths.length) ? sys.lengths : [500];
  const L = Math.round(Number(len) || 0);
  if (!(L > 0)) return lens.indexOf(500) >= 0 ? 500 : lens[0];
  let best = lens[0];
  for (const x of lens) if (x <= L) best = x;
  return best;
}

// System + długość prowadnicy do BOM/wyceny/listy zakupów (długość zawsze standardowa).
export function runnerSpec(el) {
  const sys = drawerSystemFor(el);
  const raw = runnerLengthOf(el, 500);
  const length = normalizeRunnerLength(sys, raw);
  return { sys, raw, length, standard: raw === length };
}

// Wymiarówka szuflady: front + skrzynia (boki, tył, dno) wg stelaża.
// el.width = szerokość frontu, el.height = wysokość frontu,
// el.openingWidth = światło korpusu (wewnętrzna szerokość między bokami),
// el.runnerLength = długość prowadnicy / nominalna długość skrzynki (skrzynia: el.depth).
export function drawerDims(el) {
  const sys = drawerSystemFor(el);
  const frontW = Math.max(10, el.width || 500);
  const frontH = Math.max(10, el.height || 150);
  const frontT = el.frontThickness || 18;
  const metal = sys.kind === 'box';
  const sideT = metal ? (sys.sideThickness || 16) : Math.max(10, el.boardThickness || sys.sideThickness || 16);
  const openingW = (el.openingWidth != null && el.openingWidth > 0) ? el.openingWidth : (frontW - 2 * (sys.clearance || 0));
  const boxDepth = Math.max(50, el.runnerLength || el.depth || 500);
  const sideH = metal
    ? Math.min(frontH, sys.sideHeight || frontH)
    : Math.max(sys.sideMin || 60, Math.min(sys.sideMax || 160, frontH - (sys.sideDrop != null ? sys.sideDrop : 25)));
  const bottomT = Math.max(3, (sys.bottomThickness || 16));
  const boxOuterW = Math.max(20, openingW - 2 * (sys.clearance || 0));
  const boxInnerW = Math.max(10, boxOuterW - 2 * sideT);
  const backH = metal ? 0 : Math.max(0, sideH - bottomT);
  const bottomW = metal ? Math.max(10, boxOuterW - 2 * sideT) : boxInnerW;
  const bottomD = metal ? Math.max(10, boxDepth - 2 * sideT) : boxDepth;
  return {
    sys, metal, clearance: sys.clearance || 0,
    frontW, frontH, frontT,
    openingW, boxOuterW, boxInnerW, boxDepth, sideT, sideH,
    bottomT, bottomW, bottomD, backH, backW: boxInnerW,
    runnerLength: boxDepth
  };
}
