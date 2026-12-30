// Źródło cen — jeden obiekt ze wszystkimi cenami i stawkami.
// UWAGA: ceny domyślne są ORIENTACYJNE (netto, Polska 2026) — sprawdź aktualne w hurtowni/sklepie.
// Można je nadpisać w oknie „Cennik warsztatu” (localStorage: stolarz_prices).
import { ECCENTRIC_VARIANTS, THROUGH_VARIANTS, eccentricVariant, throughVariant } from './connectors.js';
import { HANDLES, handleCutLength } from './handles.js';
import { DRAWER_SYSTEMS, drawerSystemById } from './drawer-systems.js';
import { SLIDING_SYSTEMS } from './sliding-systems.js';
import { r2 } from './util.js';

export const PRICES = {
  laborRate: 90,       // zł/h — bazowa stawka robocizny (także wsteczny tryb laborPerPanel)
  laborPerPanel: 0.15, // h na element (tryb wsteczny, gdy brak PRICES.labor)
  laborEnabled: true,
  // Robocizna pozycyjna: stawka zł za jednostkę + norma czasu (h na jednostkę).
  labor: {
    edgePerM: 8,              // oklejanie krawędzi, zł/mb
    edgeHoursPerM: 0.03,      // h/mb
    cutPerSheet: 25,          // cięcie arkusza płyty, zł/arkusz
    cutHoursPerSheet: 0.12,   // h/arkusz
    drillPerHole: 0.5,        // wiercenie otworu, zł/otwór
    drillHoursPerHole: 0.008, // h/otwór
    assemblyPerItem: 22,      // montaż elementu, zł/element
    assemblyHoursPerItem: 0.12 // h/element
  },
  marginPct: 25,       // marża na ofercie (%)
  discountPct: 0,      // rabat na ofercie (%) — 0 = brak rabatu
  vatPct: 23,          // VAT (%)
  // Ceny okuć (netto, zł/szt. lub kpl.) — orientacyjne, PL 2026.
  // S158: podnosniki Blum Aventos (kpl.) + silowniki i zawiasy klapowe (szt.) - orientacyjne, PL 2026.
  hardware: {
    confirmat: 0.4, eccentric: 1.2, through: 0.8, suspension: 7.0, cargo: 210, legs: 13.0, gasLift: 35, waste: 240,
    // S471: akcesoria zawieszania szafek wiszących — cena orientacyjna netto PL 2026 (zł/szt.)
    suspensionRail: 18.0, wallPlug: 0.6, wallScrew: 0.35,
    // S162: wkręty do prowadnic szuflad 4×16 mm (płyta) — cena orientacyjna netto PL 2026, zł/szt.
    runnerScrew: 0.08,
    // S169: kołek meblowy Ø8×30 mm (2 szt. do każdego mimośrodu) — cena orientacyjna netto PL 2026, zł/szt.
    dowel: 0.15,
    // S178: bolec podpółkowy (podpórka półki w otworze Ø5, 4 szt. na półkę) — orientacyjna netto PL 2026, zł/szt.
    shelfPin: 0.25,
    aventosHk: 90,   // podnosnik Blum Aventos HK (kpl.) - mala klapa uchylna
    aventosHl: 120,  // podnosnik Blum Aventos HL (kpl.) - szeroka klapa uchylna
    aventosHf: 180,  // podnosnik Blum Aventos HF (kpl.) - uchylno-skladany
    liftStrut: 40,   // silownik Aventos (szt.)
    flapHinge: 15,   // zawias srodkowy/klapowy do frontu uchylnego (szt.)
    // S157: kosze kuchenne Belmeb (cargo 150-500 wg szerokosci, Maxima 2 kosze), segregacja odpadów 2x15/3x15, ociekacz GTV i reling (orientacyjne, netto PL 2026).
    cargo150: 160, cargo200: 172, cargo250: 186, cargo300: 200, cargo400: 232, cargo500: 262,
    cargo600: 300, // S238: cargo pełnowysuwane 600 mm (kombi cargo+AGD pod piekarnikiem)
    cargoMaxima: 430, // Maxima: 2 kosze, 2 poziomy
    cargoTall: 560, // S671: cargo pełnej wysokości (prowadnice pełnej wysokości + 2 kosze, mebel pod schody)
    waste2x15: 230,   // segregacja 2x15 l (2 pojemniki + prowadnica)
    waste3x15: 350,   // segregacja 3x15 l (3 pojemniki + prowadnica)
    ociekacz: 190,    // GTV Basic ociekacz/suszarka do szafki pod zlew
    reling: 65,       // reling kuchenny z haczykami
    // S233: mechanizmy narożne — karuzela 3/4 (narożna 128×68), Blum LeMans (900×900), Blum Magic corner (900×900), orientacyjne netto PL 2026
    karuzela34: 520,  // S641: karuzela 3/4 okrągła 900 (2 półki 3/4 koła Ø~810, kosze)
    lemans: 1890,     // S641: LeMans 900 (2 poziomy koszy, obrót ~100°, wysuw 420 mm)
    magicCorner: 2350, // S641: Magic Corner 900 (przedni wysuwany + tylny obracający, 420 mm)
    // S582 (K-12): osobne SKU/ceny mechanizmów do narożnej 128×60 (ceny orientacyjne netto PL 2026 — potwierdzić u dostawcy)
    karuzela34_128: 450, lemans_128: 1250, magicCorner_128: 1450,
    // S658/S683/S725: stół na stelażu metalowym — profile kwadratowe 40/50, kątownik L 40×40×4 i płaskownik 30×5 (cena za mb = kg/mb × ~14 zł/kg stali), stopki, wkręty blatu
    metalProfile40: 32, metalProfile50: 41, metalAngleL40: 34, metalFlat30x5: 17, metalFoot: 12, metalTopScrew: 1.8,
    hoker: 180,       // S236: hoker barowy (akcesorium do wyspy/półwyspu)
    // S161: drobne okucia Belmeb (kratki meblowe K-1/K-2/K-3, zamki Siso/GTV/Master, zatrzask, odbojniki) - orientacyjne, netto PL 2026.
    grilleK1: 9.9, grilleK2: 12.9, grilleK3: 14.9,
    lockSiso: 24.9, lockGtv: 19.9, lockMaster: 29.9,
    latch: 4.5, bumper: 1.2,
    // S160: oswietlenie meblowe Belmeb (ceny orientacyjne netto, PL 2026)
    lightLedMb: 12,       // tasma LED 24V (mb)
    lightAluMb: 24,       // profil LED OPAL alu + mleczny dyfuzor (mb)
    lightCobMb: 30,       // tasma COB 24V (mb)
    lightPsu30: 55,       // zasilacz LED 30 W (szt.)
    lightPsu60: 85,       // zasilacz LED 60 W (szt.)
    lightPsu100: 140,     // zasilacz LED 100 W (szt.)
    lightSensorPir: 35,   // czujnik ruchu PIR (szt.)
    lightSensorTouch: 45, // czujnik dotykowy (szt.)
    lightSensorIr: 30,    // czujnik IR (szt.)
    lightDimmer: 65       // sciemniacz dotykowy (szt.)
  },
  // Orientacyjne ceny materiałów i akcesoriów do listy zakupów (DIY), netto w zł.
  shop: {
    edgeTapePerM: 3.0,   // okleina PVC 0.8 mm, zł/mb
    glue: 24,            // klej do obrzeży 250 ml, zł/szt.
    dowel: 0.18,         // kołek drewniany 8×30 mm, zł/szt.
    leg: 13,             // nóżka meblowa regulowana, zł/szt.
    backPerM2: 20,       // plecy HDF/MDF 3 mm, zł/m²
    tapeRoll: 14,        // taśma montażowa dwustronna, rolka
    // AGD do zabudowy / akcesoria kuchenne (orientacyjne ceny netto, zł/szt.)
    ovenBuilt: 1800,     // piekarnik do zabudowy
    microwaveBuilt: 800, // mikrofala do zabudowy
    inductionHob: 900,   // płyta indukcyjna
    kitchenSink: 450,    // zlew nablatowy z baterią
    hoodBuilt: 600,      // okap podszafkowy
    hoodIsland: 1400,    // S236: okap wyspowy (sufitowy)
    hoker: 450,          // S236: hoker barowy
    dishwasher: 1600,    // zmywarka
    fridgeUnder: 2200    // S238: lodówka podblatowa do zabudowy (600×820)
  },
  // S159: systemy szuflad (prowadnice/boxy) — ceny netto, zł za parę/kpl. (orientacyjne, PL 2026).
  // Klucz = id systemu z drawer-systems.js. Ceny wyłącznie tutaj; nadpisania: PRICES.overrides.runners.
  runners: {
    'lm-rolkowa': 22,            // prowadnica rolkowa boczna (Leroy Merlin)
    'lm-kulkowa': 45,            // prowadnica kulkowa pełny wysuw
    'hafele-kulkowa': 65,        // Häfele prowadnica kulkowa
    'blum-tandem-560h': 175,     // Blum TANDEM 560H (ukryta)
    'blum-movento': 190,         // Blum MOVENTO 760H (ukryta 4D)
    'hafele-drawer-6000': 145,   // Häfele Drawer 6000 (box)
    'blum-tandembox': 245,       // Blum TANDEMBOX antaro (box)
    'blum-legrabox': 315,        // Blum LEGRABOX pure (box)
    'hettich-avantech': 255,     // Hettich AvanTech YOU (box)
    'hettich-innotatira': 155,   // Hettich InnoTech Atira (box)
    'grass-novapro': 235,        // Grass Nova Pro Scala (box)
    'lm-rolkowa-full': 32,       // prowadnica rolkowa pełny wysuw
    'hafele-matrixbox-p': 260,   // Häfele Matrix Box P (box)
    'custom': 22,                // własna skrzynia, prowadnica standardowa
    // Belmeb (S159):
    'merivobox': 285,            // Blum MERIVOBOX — metalowy box, pełny wysuw
    'merivobox-tipon': 345,      // Blum MERIVOBOX TIP-ON BLUMOTION — push-to-open + cichy domyk
    'blumotion': 195,            // Blum TANDEM 560H BLUMOTION — cichy domyk
    'servo-drive': 890,          // Blum SERVO-DRIVE — elektryczne otwieranie (zestaw z napędem)
    'actro-you': 155,            // Hettich Actro YOU — ukryta prowadnica do skrzyni z płyty
    'undermount': 165,           // prowadnice dolnego montażu (ukryte pod dnem)
    'smove': 240,                // Shelf Futura SMOVE — system szuflad
    // Belmeb (S570): nowe serie z audytu T4 — ceny orientacyjne (segment ekonomiczny).
    'axispro': 205,              // AXISPRO — metalowy box (biały/antracyt, szklane boki)
    'sevrollbox-slim': 165,      // SEVROLLBOX SLIM — smukły metalowy box
    'metalbox': 145              // MetalBox — metalowy box (H86/H150) dla DIY
  },
  // Zawiasy (netto, zł/szt.) — orientacyjne, PL 2026.
  hinges: [
    { id: 'blum-clip', sku: 'blum-clip', brand: 'Blum', name: 'Blum Clip top 110°', price: 11.0 },
    { id: 'hafele-110', sku: 'hafele-110', brand: 'Häfele', name: 'Häfele 110°', price: 7.0 },
    // S178: modele innych producentów z regulacją 3D (góra/dół, przód/tył, lewo/prawo)
    { id: 'gtv-3d-110', sku: 'gtv-3d-110', brand: 'GTV', name: 'GTV 110° z regulacją 3D (góra/dół, przód/tył, lewo/prawo)', price: 9.9, regulation: '3D' },
    { id: 'lm-softclose-3d', sku: 'lm-softclose-3d', brand: 'Leroy Merlin', name: 'Zawias puszkowy z cichym domykiem i regulacją 3D (Leroy Merlin)', price: 13.9, regulation: '3D' },
    { id: 'gtv-corner-165-3d', sku: 'gtv-corner-165-3d', brand: 'GTV', name: 'Zawias kątowy 165° z regulacją 3D (góra/dół, przód/tył, lewo/prawo)', price: 14.9, regulation: '3D' },
    // S229: zawias zaciskowy do szklanych drzwi (witryna) — bez miseczki Ø35
    { id: 'glass', sku: 'glass-clamp', brand: 'Blum', name: 'Zawias do drzwi szklanych (zacisk)', price: 16.0 },
    { id: 'generic', sku: 'hinge-standard', brand: '', name: 'Standardowy', price: 3.5 }
  ],
  // Arkusz płyty 18 mm 2800×2070 — cena orientacyjna (nadpisywana w cenniku warsztatu).
  sheet18: 210,
  // Aktywne nadpisania z cennika warsztatu (tylko zmienione pozycje).
  overrides: {}
};

const DEFAULT_PRICES = JSON.parse(JSON.stringify(PRICES));
export const SHEET_W = 2800;
export const SHEET_H = 2070;
// Połówka płyty: 1400×2070 mm (cięcie w poprzek szerokości arkusza).
export const SHEET_HALF_W = 1400;
export const SHEET_HALF_H = 2070;
export const SHEET_AREA_M2 = (SHEET_W * SHEET_H) / 1000000;
export const SHEET_HALF_AREA_M2 = (SHEET_HALF_W * SHEET_HALF_H) / 1000000;
const BOARD_AREA_M2 = SHEET_AREA_M2;

function num(v, fallback) { const n = Number(v); return isFinite(n) && n >= 0 ? n : fallback; }

function resetToDefaults() {
  PRICES.laborRate = DEFAULT_PRICES.laborRate;
  PRICES.laborPerPanel = DEFAULT_PRICES.laborPerPanel;
  PRICES.laborEnabled = DEFAULT_PRICES.laborEnabled;
  Object.keys(DEFAULT_PRICES.labor).forEach((k) => { PRICES.labor[k] = DEFAULT_PRICES.labor[k]; });
  Object.keys(DEFAULT_PRICES.shop).forEach((k) => { PRICES.shop[k] = DEFAULT_PRICES.shop[k]; });
  Object.keys(DEFAULT_PRICES.hardware).forEach((k) => { PRICES.hardware[k] = DEFAULT_PRICES.hardware[k]; });
  PRICES.runners = Object.assign({}, DEFAULT_PRICES.runners);
  PRICES.hinges.forEach((h, i) => {
    const d = DEFAULT_PRICES.hinges.find((x) => x.id === h.id) || DEFAULT_PRICES.hinges[i];
    h.price = d.price;
  });
  PRICES.sheet18 = DEFAULT_PRICES.sheet18;
  PRICES.overrides = {};
}

// Nadpisanie cen z cennika warsztatu. Obsługuje:
//  - pola wsteczne (laborRate, edgePerM, cutPerSheet, drillPerHole, assemblyPerItem, sheet18,
//    edgeTapePerM, hinge, runner, handle),
//  - materiały: materials: { [id]: zł/m² },
//  - okucia: hardware: { confirmat, eccentric, through, suspension, cargo, legs, gasLift, waste },
//    eccentric: { [wariant]: zł/szt. }, through: { [wariant]: zł/szt. },
//    hinges: { [model]: zł/szt. }, handles: { [uchwyt]: zł/szt. },
//    runners: { [system]: zł/kpl bazowo }, runnerLengths: { 'system|długość': zł/kpl },
//    sliding: { [system]: zł/kpl },
//  - lista zakupów: shop: { [klucz]: zł }.
export function applyPriceOverrides(o) {
  resetToDefaults();
  if (!o || typeof o !== 'object') return;
  const ov = {};
  if (o.laborRate != null) { PRICES.laborRate = num(o.laborRate, PRICES.laborRate); ov.laborRate = PRICES.laborRate; }
  if (o.edgePerM != null) { PRICES.labor.edgePerM = num(o.edgePerM, PRICES.labor.edgePerM); ov.edgePerM = PRICES.labor.edgePerM; }
  if (o.cutPerSheet != null) { PRICES.labor.cutPerSheet = num(o.cutPerSheet, PRICES.labor.cutPerSheet); ov.cutPerSheet = PRICES.labor.cutPerSheet; }
  if (o.drillPerHole != null) { PRICES.labor.drillPerHole = num(o.drillPerHole, PRICES.labor.drillPerHole); ov.drillPerHole = PRICES.labor.drillPerHole; }
  if (o.assemblyPerItem != null) { PRICES.labor.assemblyPerItem = num(o.assemblyPerItem, PRICES.labor.assemblyPerItem); ov.assemblyPerItem = PRICES.labor.assemblyPerItem; }
  if (o.sheet18 != null) { ov.sheet18 = num(o.sheet18, DEFAULT_PRICES.sheet18); PRICES.sheet18 = ov.sheet18; }
  if (o.edgeTapePerM != null) { PRICES.shop.edgeTapePerM = num(o.edgeTapePerM, PRICES.shop.edgeTapePerM); ov.edgeTapePerM = PRICES.shop.edgeTapePerM; }
  if (o.hinge != null) { PRICES.hinges[0].price = num(o.hinge, PRICES.hinges[0].price); ov.hinge = PRICES.hinges[0].price; }
  if (o.runner != null) { ov.runner = num(o.runner, 22); }
  if (o.handle != null) { ov.handle = num(o.handle, 14.9); }

  if (o.materials && typeof o.materials === 'object') {
    const m = {};
    Object.keys(o.materials).forEach((id) => {
      const raw = o.materials[id];
      if (raw == null || raw === '') return;
      const v = num(raw, NaN);
      if (isFinite(v)) m[id] = v;
    });
    if (Object.keys(m).length) ov.materials = m;
  }
  if (o.hardware && typeof o.hardware === 'object') {
    const h = {};
    Object.keys(DEFAULT_PRICES.hardware).forEach((k) => {
      const raw = o.hardware[k];
      if (raw == null || raw === '') return;
      const v = num(raw, PRICES.hardware[k]);
      PRICES.hardware[k] = v;
      h[k] = v;
    });
    if (Object.keys(h).length) ov.hardware = h;
  }
  if (o.eccentric && typeof o.eccentric === 'object') {
    const m = {};
    ECCENTRIC_VARIANTS.forEach((varDef) => {
      const raw = o.eccentric[varDef.id];
      if (raw == null || raw === '') return;
      const v = num(raw, NaN);
      if (isFinite(v)) m[varDef.id] = v;
    });
    if (Object.keys(m).length) ov.eccentric = m;
  }
  if (o.through && typeof o.through === 'object') {
    const m = {};
    THROUGH_VARIANTS.forEach((varDef) => {
      const raw = o.through[varDef.id];
      if (raw == null || raw === '') return;
      const v = num(raw, NaN);
      if (isFinite(v)) m[varDef.id] = v;
    });
    if (Object.keys(m).length) ov.through = m;
  }
  if (o.hinges && typeof o.hinges === 'object') {
    const m = {};
    PRICES.hinges.forEach((h) => {
      const raw = o.hinges[h.id];
      if (raw == null || raw === '') return;
      const v = num(raw, NaN);
      if (isFinite(v)) { h.price = v; m[h.id] = v; }
    });
    if (Object.keys(m).length) ov.hinges = m;
  }
  if (o.handles && typeof o.handles === 'object') {
    const m = {};
    HANDLES.forEach((h) => {
      if (h.id === 'none' || h.type === 'none') return;
      const raw = o.handles[h.id];
      if (raw == null || raw === '') return;
      const v = num(raw, NaN);
      if (isFinite(v)) m[h.id] = v;
    });
    if (Object.keys(m).length) ov.handles = m;
  }
  if (o.runners && typeof o.runners === 'object') {
    const m = {};
    DRAWER_SYSTEMS.forEach((s) => {
      const raw = o.runners[s.id];
      if (raw == null || raw === '') return;
      const v = num(raw, NaN);
      if (isFinite(v)) m[s.id] = v;
    });
    if (Object.keys(m).length) ov.runners = m;
  }
  if (o.runnerLengths && typeof o.runnerLengths === 'object') {
    const m = {};
    Object.keys(o.runnerLengths).forEach((key) => {
      const parts = String(key).split('|');
      if (parts.length !== 2) return;
      const sysId = parts[0];
      const len = Math.round(Number(parts[1]));
      if (!DRAWER_SYSTEMS.some((s) => s.id === sysId) || !(len > 0)) return;
      const raw = o.runnerLengths[key];
      if (raw == null || raw === '') return;
      const v = num(raw, NaN);
      if (isFinite(v)) m[sysId + '|' + len] = v;
    });
    if (Object.keys(m).length) ov.runnerLengths = m;
  }
  if (o.sliding && typeof o.sliding === 'object') {
    const m = {};
    SLIDING_SYSTEMS.forEach((s) => {
      const raw = o.sliding[s.id];
      if (raw == null || raw === '') return;
      const v = num(raw, NaN);
      if (isFinite(v)) m[s.id] = v;
    });
    if (Object.keys(m).length) ov.sliding = m;
  }
  if (o.shop && typeof o.shop === 'object') {
    const m = {};
    Object.keys(DEFAULT_PRICES.shop).forEach((k) => {
      const raw = o.shop[k];
      if (raw == null || raw === '') return;
      const v = num(raw, PRICES.shop[k]);
      PRICES.shop[k] = v;
      m[k] = v;
    });
    if (Object.keys(m).length) ov.shop = m;
  }
  PRICES.overrides = ov;
}

export function loadPriceOverrides() {
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem('stolarz_prices');
    if (raw) applyPriceOverrides(JSON.parse(raw));
  } catch (e) { /* ignore */ }
}

export function savePriceOverrides(values) {
  applyPriceOverrides(values);
  try { if (typeof localStorage !== 'undefined') localStorage.setItem('stolarz_prices', JSON.stringify(values)); } catch (e) {}
  return PRICES.overrides;
}

export function resetPriceOverrides(clearStorage) {
  applyPriceOverrides(null);
  try { if (clearStorage !== false && typeof localStorage !== 'undefined') localStorage.removeItem('stolarz_prices'); } catch (e) {}
  return PRICES.overrides;
}

export function getPriceOverrides() {
  return JSON.parse(JSON.stringify(PRICES.overrides || {}));
}

export function shopOverride(key) {
  const ov = PRICES.overrides || {};
  if (ov.shop && ov.shop[key] != null) return Number(ov.shop[key]);
  if (key === 'edgeTapePerM' && ov.edgeTapePerM != null) return Number(ov.edgeTapePerM);
  return null;
}

// Aktualne (efektywne) wartości pól podstawowych do formularza cennika (zgodność wsteczna).
export function effectivePriceList() {
  const lm = drawerSystemById('lm-rolkowa');
  const black = HANDLES.find((h) => h.id === 'bar-128-black');
  return {
    laborRate: PRICES.laborRate,
    edgePerM: PRICES.labor.edgePerM,
    cutPerSheet: PRICES.labor.cutPerSheet,
    drillPerHole: PRICES.labor.drillPerHole,
    assemblyPerItem: PRICES.labor.assemblyPerItem,
    sheet18: PRICES.sheet18,
    edgeTapePerM: PRICES.shop.edgeTapePerM,
    hinge: PRICES.hinges[0].price,
    runner: runnerBasePrice(lm),
    handle: black ? handlePrice(black) : 14.9
  };
}

export function defaultPriceList() {
  const lm = drawerSystemById('lm-rolkowa');
  const black = HANDLES.find((h) => h.id === 'bar-128-black');
  return {
    laborRate: DEFAULT_PRICES.laborRate,
    edgePerM: DEFAULT_PRICES.labor.edgePerM,
    cutPerSheet: DEFAULT_PRICES.labor.cutPerSheet,
    drillPerHole: DEFAULT_PRICES.labor.drillPerHole,
    assemblyPerItem: DEFAULT_PRICES.labor.assemblyPerItem,
    sheet18: DEFAULT_PRICES.sheet18,
    edgeTapePerM: DEFAULT_PRICES.shop.edgeTapePerM,
    hinge: DEFAULT_PRICES.hinges[0].price,
    runner: lm ? lm.price : 22,
    handle: black ? black.price : 14.9
  };
}

// Cena płyty za m² (nadpisanie materiału ma pierwszeństwo przed „ceną arkusza 18 mm”).
export function boardPriceM2(md) {
  if (!md) return 0;
  const ov = PRICES.overrides || {};
  if (ov.materials && ov.materials[md.id] != null) return Number(ov.materials[md.id]) || 0;
  if (Math.abs((md.thickness || 18) - 18) < 0.01 && ov.sheet18 != null) {
    return Number(ov.sheet18) / BOARD_AREA_M2;
  }
  return Number(md.price) || 0;
}

// Cena arkusza płyty (m² × powierzchnia arkusza); połówka 1400×2070 = 0,5 ceny arkusza.
export function sheetPrice(md) {
  return r2(SHEET_AREA_M2 * boardPriceM2(md));
}
export function halfSheetPrice(md) {
  return r2(sheetPrice(md) / 2);
}

export function hingePrice(model) {
  if (!model) return 0;
  const ov = PRICES.overrides || {};
  if (ov.hinges && ov.hinges[model.id] != null) return Number(ov.hinges[model.id]) || 0;
  if (model.id === 'blum-clip' && ov.hinge != null) return Number(ov.hinge) || 0;
  return Number(model.price) || 0;
}

export function eccentricPrice(variantId) {
  const v = eccentricVariant(variantId);
  const ov = PRICES.overrides || {};
  if (ov.eccentric && ov.eccentric[v.id] != null) return Number(ov.eccentric[v.id]) || 0;
  return Number(v.price) || 0;
}

export function throughPrice(variantId) {
  if (variantId == null || variantId === '') return Number(PRICES.hardware.through) || 0;
  const v = throughVariant(variantId);
  const ov = PRICES.overrides || {};
  if (ov.through && ov.through[v.id] != null) return Number(ov.through[v.id]) || 0;
  return Number(v.price) || 0;
}

// Współczynnik ceny prowadnicy wg długości (500 mm = 1.0; krótsze tańsze, dłuższe droższe).
export function runnerLengthFactor(length) {
  const L = Number(length) || 500;
  return Math.max(0.5, Math.min(1.5, 0.7 + 0.3 * (L / 500)));
}

export function runnerBasePrice(sys) {
  if (!sys) return 0;
  const ov = PRICES.overrides || {};
  if (ov.runners && ov.runners[sys.id] != null) return Number(ov.runners[sys.id]) || 0;
  if (sys.id === 'lm-rolkowa' && ov.runner != null) return Number(ov.runner) || 0;
  if (PRICES.runners && PRICES.runners[sys.id] != null) return Number(PRICES.runners[sys.id]) || 0;
  return Number(sys.price) || 0;
}

export function runnerPrice(sys, length) {
  if (!sys) return 0;
  const len = Math.round(Number(length) || 500);
  if (sys.priceByLength && sys.priceByLength[len] != null) return Number(sys.priceByLength[len]) || 0;
  const ov = PRICES.overrides || {};
  if (ov.runnerLengths && ov.runnerLengths[sys.id + '|' + len] != null) return Number(ov.runnerLengths[sys.id + '|' + len]) || 0;
  return Math.round(runnerBasePrice(sys) * runnerLengthFactor(len) * 100) / 100;
}

// Sugerowana cena prowadnicy dla długości bez nadpisania „per długość” (bazowa × współczynnik).
export function runnerSuggestedPrice(sysId, length) {
  const sys = drawerSystemById(sysId);
  if (!sys) return 0;
  const len = Math.round(Number(length) || 500);
  return Math.round(runnerBasePrice(sys) * runnerLengthFactor(len) * 100) / 100;
}

export function handlePrice(hs, el) {
  if (!hs) return 0;
  const ov = PRICES.overrides || {};
  let base;
  if (ov.handles && ov.handles[hs.id] != null) base = Number(ov.handles[hs.id]) || 0;
  else if (hs.id === 'bar-128-black' && ov.handle != null) base = Number(ov.handle) || 0;
  else base = Number(hs.price) || 0;
  // S561: UKW-5 (profil 3500 mm) — cena proporcjonalna do długości odcinka na froncie (wg mb)
  if (hs.precise && hs.precise.cut && el) {
    const cut = handleCutLength(hs, el);
    if (cut > 0) base = r2(base * cut / (hs.precise.total || 3500));
  }
  return base;
}

export function slidingPrice(sys) {
  if (!sys) return 0;
  const ov = PRICES.overrides || {};
  if (ov.sliding && ov.sliding[sys.id] != null) return Number(ov.sliding[sys.id]) || 0;
  return Number(sys.price) || 0;
}

export function hingeModel(id) {
  return PRICES.hinges.find((h) => h.id === id) || PRICES.hinges[0];
}

export function defaultPriceFor(group, key) {
  if (group === 'hardware') return Number(DEFAULT_PRICES.hardware[key]) || 0;
  if (group === 'shop') return Number(DEFAULT_PRICES.shop[key]) || 0;
  if (group === 'eccentric') { const v = ECCENTRIC_VARIANTS.find((x) => x.id === key) || eccentricVariant(key); return Number(v.price) || 0; }
  if (group === 'through') { const v = THROUGH_VARIANTS.find((x) => x.id === key) || throughVariant(key); return Number(v.price) || 0; }
  if (group === 'hinges') { const h = DEFAULT_PRICES.hinges.find((x) => x.id === key) || DEFAULT_PRICES.hinges[0]; return Number(h.price) || 0; }
  if (group === 'handles') { const h = HANDLES.find((x) => x.id === key); return h ? Number(h.price) || 0 : 0; }
  if (group === 'runners') { if (DEFAULT_PRICES.runners && DEFAULT_PRICES.runners[key] != null) return Number(DEFAULT_PRICES.runners[key]) || 0; const s = DRAWER_SYSTEMS.find((x) => x.id === key); return s ? Number(s.price) || 0 : 0; }
  if (group === 'sliding') { const s = SLIDING_SYSTEMS.find((x) => x.id === key); return s ? Number(s.price) || 0 : 0; }
  return 0;
}

// Wszystkie efektywne ceny (do formularza cennika i testów spójności).
export function effectivePrices() {
  const o = {
    labor: Object.assign({}, PRICES.labor),
    laborRate: PRICES.laborRate,
    laborPerPanel: PRICES.laborPerPanel,
    sheet18: PRICES.sheet18,
    hardware: Object.assign({}, PRICES.hardware),
    shop: Object.assign({}, PRICES.shop),
    eccentric: {}, through: {}, hinges: {}, handles: {}, runners: {}, sliding: {}
  };
  ECCENTRIC_VARIANTS.forEach((v) => { o.eccentric[v.id] = eccentricPrice(v.id); });
  THROUGH_VARIANTS.forEach((v) => { o.through[v.id] = throughPrice(v.id); });
  PRICES.hinges.forEach((h) => { o.hinges[h.id] = hingePrice(h); });
  HANDLES.forEach((h) => { if (h.id !== 'none' && h.type !== 'none') o.handles[h.id] = handlePrice(h); });
  DRAWER_SYSTEMS.forEach((s) => {
    const lengths = {};
    (s.lengths || []).forEach((L) => { lengths[L] = runnerPrice(s, L); });
    o.runners[s.id] = { base: runnerBasePrice(s), lengths };
  });
  SLIDING_SYSTEMS.forEach((s) => { o.sliding[s.id] = slidingPrice(s); });
  return o;
}

// Opisy pozycji cennika (nazwy z katalogów + ceny domyślne) do renderu UI.
export function priceListMeta() {
  const eff = effectivePrices();
  return {
    hardware: Object.keys(DEFAULT_PRICES.hardware).map((key) => ({ key, price: eff.hardware[key], defaultPrice: DEFAULT_PRICES.hardware[key] })),
    eccentric: ECCENTRIC_VARIANTS.map((v) => ({ id: v.id, label: 'Ø' + v.camDia + ' × ' + v.boltLen + ' mm', price: eff.eccentric[v.id], defaultPrice: v.price })),
    through: THROUGH_VARIANTS.map((v) => ({ id: v.id, label: 'M' + v.boltDia + ' × ' + v.length + ' mm', price: eff.through[v.id], defaultPrice: v.price })),
    hinges: PRICES.hinges.map((h) => ({ id: h.id, name: h.name, price: eff.hinges[h.id], defaultPrice: defaultPriceFor('hinges', h.id) })),
    handles: HANDLES.filter((h) => h.id !== 'none' && h.type !== 'none').map((h) => ({ id: h.id, name: h.name, price: eff.handles[h.id], defaultPrice: h.price })),
    runners: DRAWER_SYSTEMS.map((s) => ({
      id: s.id, name: s.name, base: eff.runners[s.id].base, defaultBase: defaultPriceFor('runners', s.id),
      lengths: (s.lengths || []).map((L) => ({ length: L, price: eff.runners[s.id].lengths[L] }))
    })),
    sliding: SLIDING_SYSTEMS.map((s) => ({ id: s.id, name: s.name, price: eff.sliding[s.id], defaultPrice: s.price })),
    shop: Object.keys(DEFAULT_PRICES.shop).map((key) => ({ key, price: eff.shop[key], defaultPrice: DEFAULT_PRICES.shop[key] }))
  };
}

// Automatyczne wczytanie cennika z localStorage przy starcie modułu.
loadPriceOverrides();
