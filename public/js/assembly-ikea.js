// S170: instrukcja montażu w stylu IKEA (czarno-biała, obrazkowa).
// Czyste funkcje (stringi SVG/HTML) — bez DOM i three.js, testowalne w Node.
// Zawiera: litery płyt (A, B, C…), ikony narzędzi i zasad, rysunki okuć (konfirmat,
// mimośród, kołki, zawias, prowadnica, uchwyt, nóżka, wkręt), stronę części (ilość „8×” + SKU),
// notę CNC do sekcji wiercenia oraz nakładki na krok: strzałki ruchu, łuki obrotu,
// kółko-zoom z okuciem i liczbą, linie przerywane wyrównania.
import { t } from './i18n.js';
import { escXml as esc } from './format.js';
import { renderAssemblySVG, partCenter, isoPoint, rotMatrix, explodeParts, partJoinPoints } from './assembly-diagram.js';
import { confirmatSku, eccentricSku, throughSku, hingeSku, runnerSku, handleSku, hardwareSku } from './fitting-skus.js';
import { eccentricVariant, throughVariant, DOWEL_SPEC } from './connectors.js';
import { drawerSystemById } from './drawer-systems.js';
import { slidingSystemById } from './sliding-systems.js';
import { handleById, DEFAULT_HANDLE } from './handles.js';
import { hingeModel } from './pricing.js';
import { r1, tf } from './util.js';

// ---------------------------------------------------------------------------
// Litery płyt: P1→A, P2→B, … P26→Z, P27→AA (wg kolejności/numerów BOM).
// ---------------------------------------------------------------------------
export function letterForIndex(i) {
  let n = Number(i) || 0, s = '';
  do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return s;
}

export function buildLetters(rows) {
  const map = {};
  (rows || []).forEach((r, i) => { if (r && r.nr) map[r.nr] = letterForIndex(i); });
  return map;
}

// ---------------------------------------------------------------------------
// Ikony (czarno-białe, proste rysunki liniowe) — wspólne dla narzędzi, zasad i okuć.
// ---------------------------------------------------------------------------
const ST = 'stroke="#000000" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"';
const ST14 = 'stroke="#000000" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"';

function toolIconInner(name) {
  switch (name) {
    case 'screwdriver':
      return '<g ' + ST + '>'
        + '<rect x="42" y="8" width="16" height="34" rx="7" fill="#dcdcdc"/>'
        + '<path d="M47 14 V36 M53 14 V36" ' + ST14 + '/>'
        + '<rect x="47" y="42" width="6" height="26" fill="#ffffff"/>'
        + '<path d="M47 68 V76 M53 68 V76 M45 72 H55" ' + ST14 + '/>'
        + '</g>';
    case 'drill':
      return '<g ' + ST + '>'
        + '<rect x="10" y="20" width="42" height="22" rx="7" fill="#e6e6e6"/>'
        + '<path d="M14 28 H24 M14 34 H24" ' + ST14 + '/>'
        + '<rect x="52" y="24" width="10" height="14" rx="1" fill="#dcdcdc"/>'
        + '<path d="M54 27 V35 M58 27 V35" ' + ST14 + '/>'
        + '<rect x="62" y="29" width="22" height="4" fill="#ffffff"/>'
        + '<path d="M84 29 L90 31 L84 33 Z" fill="#dcdcdc"/>'
        + '<path d="M30 42 L27 68 H41 L43 42" fill="#dcdcdc"/>'
        + '<rect x="23" y="68" width="22" height="6" rx="1" fill="#e6e6e6"/>'
        + '<path d="M44 44 V52 L48 50" ' + ST14 + '/>'
        + '</g>';
    case 'bits':
      // S225: dwa realistyczne wiertła kręte (ukośne rowki spiralne + stożek 118°): Ø8 i Ø5.
      return '<g ' + ST + '>'
        + '<rect x="4" y="22" width="22" height="16" rx="3" fill="#e6e6e6"/>'
        + '<rect x="24" y="19" width="46" height="20" fill="#ffffff"/>'
        + '<path d="M34 19 H38 L32 39 H28 Z" fill="#000000" stroke="none"/>'
        + '<path d="M45 19 H49 L43 39 H39 Z" fill="#000000" stroke="none"/>'
        + '<path d="M56 19 H60 L54 39 H50 Z" fill="#000000" stroke="none"/>'
        + '<path d="M66 19 H70 L64 39 H60 Z" fill="#000000" stroke="none"/>'
        + '<path d="M70 19 L76 29 L70 39 Z" fill="#dcdcdc"/>'
        + '<path d="M71 29 H75" ' + ST14 + '/>'
        + '<text x="80" y="26" font-size="10" font-weight="700" fill="#000000" stroke="none" font-family="Arial, sans-serif">Ø8</text>'
        + '<rect x="10" y="54" width="20" height="10" rx="2" fill="#e6e6e6"/>'
        + '<rect x="28" y="52" width="34" height="14" fill="#ffffff"/>'
        + '<path d="M34 52 H37 L33 66 H30 Z" fill="#000000" stroke="none"/>'
        + '<path d="M43 52 H46 L42 66 H39 Z" fill="#000000" stroke="none"/>'
        + '<path d="M52 52 H55 L51 66 H48 Z" fill="#000000" stroke="none"/>'
        + '<path d="M59 52 H62 L58 66 H55 Z" fill="#000000" stroke="none"/>'
        + '<path d="M62 52 L67 59 L62 66 Z" fill="#dcdcdc"/>'
        + '<path d="M63 59 H66" ' + ST14 + '/>'
        + '<text x="71" y="63" font-size="10" font-weight="700" fill="#000000" stroke="none" font-family="Arial, sans-serif">Ø5</text>'
        + '</g>';
    case 'forstner15':
      // S225b: frez puszkowy (Forstner, pot. „sernik”) Ø15 — kieszeń mimośrodu (Minifix).
      // Głowica walcowa z 2 nożami i łukowymi wcięciami, ząb centrujący, gładki wałek i chwyt.
      return '<g ' + ST + '>'
        + '<rect x="46" y="4" width="8" height="20" rx="1" fill="#e6e6e6"/>'
        + '<rect x="44" y="22" width="12" height="24" fill="#e6e6e6"/>'
        + '<rect x="42" y="45" width="16" height="4" fill="#dcdcdc"/>'
        + '<path d="M33 48 H67 V64 L65 68 H57 C54 68 53 62 50 62 C47 62 46 68 43 68 H35 L33 64 Z" fill="#e6e6e6"/>'
        + '<path d="M33 48 H41 C43 54 43 60 43 68 H35 L33 64 Z" fill="#dcdcdc"/>'
        + '<path d="M67 48 H59 C57 54 57 60 57 68 H65 L67 64 Z" fill="#dcdcdc"/>'
        + '<path d="M33 48 H67 V64 L65 68 H57 C54 68 53 62 50 62 C47 62 46 68 43 68 H35 L33 64 Z" fill="none"/>'
        + '<path d="M48 59 L50 75 L52 59 Z" fill="#dcdcdc"/>'
        + '<text x="3" y="14" font-size="11" font-weight="700" fill="#000000" stroke="none" font-family="Arial, sans-serif">Ø15</text>'
        + '</g>';
    case 'forstner35':
      // S225b: frez puszkowy (Forstner, pot. „sernik”) Ø35 — miska zawiasu.
      return '<g ' + ST + '>'
        + '<rect x="45" y="4" width="10" height="18" rx="1" fill="#e6e6e6"/>'
        + '<rect x="42" y="20" width="16" height="26" fill="#e6e6e6"/>'
        + '<rect x="40" y="45" width="20" height="4" fill="#dcdcdc"/>'
        + '<path d="M22 48 H78 V64 L76 68 H64 C58 68 57 61 50 61 C43 61 42 68 36 68 H24 L22 64 Z" fill="#e6e6e6"/>'
        + '<path d="M22 48 H34 C36 54 36 60 36 68 H24 L22 64 Z" fill="#dcdcdc"/>'
        + '<path d="M78 48 H66 C64 54 64 60 64 68 H76 L78 64 Z" fill="#dcdcdc"/>'
        + '<path d="M22 48 H78 V64 L76 68 H64 C58 68 57 61 50 61 C43 61 42 68 36 68 H24 L22 64 Z" fill="none"/>'
        + '<path d="M47 58 L50 76 L53 58 Z" fill="#dcdcdc"/>'
        + '<text x="3" y="14" font-size="11" font-weight="700" fill="#000000" stroke="none" font-family="Arial, sans-serif">Ø35</text>'
        + '</g>';
    case 'confirmatbit':
      // S225: wiertło stopniowe do konfirmatów (czop Ø5, stopień Ø8) + klucz Hex 4.
      return '<g ' + ST + '>'
        + '<path d="M12 28 H19 V64 H36 V71 H12 Z" fill="#dcdcdc"/>'
        + '<path d="M15.5 32 V67" ' + ST14 + '/>'
        + '<text x="2" y="20" font-size="9" font-weight="700" fill="#000000" stroke="none" font-family="Arial, sans-serif">Hex 4</text>'
        + '<rect x="48" y="5" width="12" height="19" rx="1" fill="#e6e6e6"/>'
        + '<path d="M52 8 V22 M56 8 V22" ' + ST14 + '/>'
        + '<rect x="41" y="24" width="26" height="17" rx="1" fill="#ffffff"/>'
        + '<path d="M45 24 H49 L45 41 H41 Z" fill="#000000" stroke="none"/>'
        + '<path d="M54 24 H58 L54 41 H50 Z" fill="#000000" stroke="none"/>'
        + '<path d="M63 24 H67 L63 41 H59 Z" fill="#000000" stroke="none"/>'
        + '<path d="M41 41 L46 47 H62 L67 41 Z" fill="#dcdcdc"/>'
        + '<rect x="49" y="47" width="10" height="24" fill="#ffffff"/>'
        + '<path d="M52 47 H54 L51 71 H49 Z" fill="#000000" stroke="none"/>'
        + '<path d="M57 47 H59 L56 71 H54 Z" fill="#000000" stroke="none"/>'
        + '<path d="M49 71 L54 77 L59 71 Z" fill="#dcdcdc"/>'
        + '<path d="M52 74 H56" ' + ST14 + '/>'
        + '<text x="72" y="36" font-size="10" font-weight="700" fill="#000000" stroke="none" font-family="Arial, sans-serif">Ø8</text>'
        + '<text x="67" y="61" font-size="10" font-weight="700" fill="#000000" stroke="none" font-family="Arial, sans-serif">Ø5</text>'
        + '</g>';
    case 'hammer':
      return '<g ' + ST + ' transform="rotate(-18 50 40)">'
        + '<rect x="46" y="16" width="8" height="56" rx="3" fill="#dcdcdc"/>'
        + '<rect x="24" y="8" width="44" height="14" rx="3" fill="#e6e6e6"/>'
        + '<path d="M68 8 L78 12 L68 22" fill="#e6e6e6"/>'
        + '</g>';
    case 'pencil':
      return '<g ' + ST + ' transform="rotate(-35 50 40)">'
        + '<rect x="44" y="8" width="12" height="46" rx="1" fill="#ffffff"/>'
        + '<path d="M44 54 L50 70 L56 54 Z" fill="#dcdcdc"/>'
        + '<path d="M50 64 V70" ' + ST14 + '/>'
        + '</g>';
    case 'tape':
      return '<g ' + ST + '>'
        + '<rect x="14" y="20" width="58" height="40" rx="8" fill="#e6e6e6"/>'
        + '<circle cx="42" cy="40" r="14" fill="#ffffff"/>'
        + '<circle cx="42" cy="40" r="4" fill="#dcdcdc"/>'
        + '<rect x="72" y="30" width="18" height="8" rx="2" fill="#ffffff"/>'
        + '<path d="M84 38 V52 H76" ' + ST14 + '/>'
        + '</g>';
    case 'level':
      return '<g ' + ST + '>'
        + '<rect x="8" y="30" width="84" height="16" rx="3" fill="#e6e6e6"/>'
        + '<rect x="36" y="33" width="28" height="10" rx="5" fill="#ffffff"/>'
        + '<circle cx="50" cy="38" r="2.4" fill="#000000" stroke="none"/>'
        + '</g>';
    case 'square':
      // S270: kątownik stolarski (kąt prosty) — do ustawiania i sprawdzania korpusu.
      return '<g ' + ST + '>'
        + '<rect x="16" y="10" width="14" height="60" fill="#e6e6e6"/>'
        + '<rect x="16" y="56" width="68" height="14" fill="#e6e6e6"/>'
        + '<path d="M23 16 V63 M30 63 H78" ' + ST14 + '/>'
        + '<path d="M36 45 V56 H47" ' + ST14 + '/>'
        + '<path d="M40 51 H43 V48" ' + ST14 + '/>'
        + '</g>';
    default:
      return '<circle cx="50" cy="40" r="20" ' + ST + '/>';
  }
}

function ruleIconInner(name) {
  switch (name) {
    case 'read':
      return '<g ' + ST + '>'
        + '<path d="M14 22 H48 V64 H14 Z" fill="#ffffff"/>'
        + '<path d="M48 22 H82 V64 H48 Z" fill="#ffffff"/>'
        + '<path d="M22 32 H40 M22 40 H40 M22 48 H36 M56 32 H74 M56 40 H74 M56 48 H70" ' + ST14 + '/>'
        + '<circle cx="66" cy="16" r="10" fill="#ffffff"/>'
        + '<path d="M66 10 V18" ' + ST14 + '/><circle cx="66" cy="22" r="1.4" fill="#000000" stroke="none"/>'
        + '</g>';
    case 'cardboard':
      return '<g ' + ST + '>'
        + '<path d="M10 58 Q24 52 38 58 T66 58 T92 58" ' + ST14 + '/>'
        + '<path d="M10 64 Q24 58 38 64 T66 64 T92 64" ' + ST14 + '/>'
        + '<rect x="22" y="26" width="56" height="14" rx="2" fill="#e6e6e6"/>'
        + '<path d="M20 40 L80 40 L86 52 L14 52 Z" fill="#ffffff"/>'
        + '<path d="M26 26 V40 M74 26 V40" ' + ST14 + '/>'
        + '</g>';
    case 'two':
      return '<g ' + ST + '>'
        + '<circle cx="28" cy="22" r="9" fill="#ffffff"/>'
        + '<path d="M12 66 V48 Q12 36 28 36 Q44 36 44 48 V66" fill="#e6e6e6"/>'
        + '<circle cx="72" cy="22" r="9" fill="#ffffff"/>'
        + '<path d="M56 66 V48 Q56 36 72 36 Q88 36 88 48 V66" fill="#e6e6e6"/>'
        + '<rect x="34" y="42" width="32" height="12" rx="1" fill="#ffffff"/>'
        + '</g>';
    case 'hingetpl':
      return '<g ' + ST + '>'
        + '<rect x="14" y="18" width="72" height="44" rx="4" fill="#ffffff"/>'
        + '<circle cx="34" cy="40" r="13" fill="#e6e6e6"/>'
        + '<circle cx="34" cy="40" r="4" fill="#ffffff"/>'
        + '<circle cx="66" cy="40" r="13" fill="#e6e6e6"/>'
        + '<circle cx="66" cy="40" r="4" fill="#ffffff"/>'
        + '<circle cx="50" cy="27" r="2" fill="#000000" stroke="none"/>'
        + '<circle cx="50" cy="53" r="2" fill="#000000" stroke="none"/>'
        + '<path d="M16 12 H84" ' + ST14 + '/>'
        + '</g>';
    case 'eccentrictpl':
      // S225b: szablon (wzornik) do mimośrodów Minifix — płytka z otworem Ø15 (kieszeń) i otworami Ø8/Ø5 (kołek).
      return '<g ' + ST + '>'
        + '<rect x="20" y="10" width="60" height="60" rx="4" fill="#ffffff"/>'
        + '<circle cx="40" cy="36" r="14" fill="#e6e6e6"/>'
        + '<circle cx="40" cy="36" r="3.5" fill="#ffffff"/>'
        + '<circle cx="67" cy="26" r="5" fill="#e6e6e6"/>'
        + '<circle cx="67" cy="46" r="3.5" fill="#e6e6e6"/>'
        + '<path d="M24 64 H76" ' + ST14 + '/>'
        + '<path d="M26 8 H74" ' + ST14 + '/>'
        + '</g>';
    case 'confirmatdepth':
      // S225b: prowadnik do konfirmatów / ogranicznik głębokości — płyta, prowadnik, wiertło ze stopem.
      return '<g ' + ST + '>'
        + '<rect x="12" y="46" width="76" height="20" rx="2" fill="#e6e6e6"/>'
        + '<path d="M18 56 H36 M64 56 H82" ' + ST14 + '/>'
        + '<rect x="40" y="16" width="20" height="28" rx="2" fill="#ffffff"/>'
        + '<path d="M44 20 H56" ' + ST14 + '/>'
        + '<rect x="47" y="6" width="6" height="46" fill="#e6e6e6"/>'
        + '<rect x="43" y="24" width="14" height="5" rx="1" fill="#dcdcdc"/>'
        + '<rect x="44" y="25.5" width="12" height="2" fill="#000000" stroke="none"/>'
        + '<path d="M47 52 L50 58 L53 52 Z" fill="#dcdcdc"/>'
        + '<path d="M50 30 V40" ' + ST14 + '/>'
        + '</g>';
    case 'wall':
    default:
      return '<g ' + ST + '>'
        + '<path d="M18 8 V72" stroke-width="2.4"/>'
        + '<path d="M18 16 L10 24 M18 32 L10 40 M18 48 L10 56 M18 64 L10 72" ' + ST14 + '/>'
        + '<rect x="34" y="24" width="42" height="48" rx="1" fill="#ffffff"/>'
        + '<path d="M34 40 H76 M34 54 H76" ' + ST14 + '/>'
        + '<path d="M76 34 H90 V46" stroke-width="2.4"/>'
        + '<circle cx="90" cy="34" r="2.4" fill="#000000" stroke="none"/>'
        + '<circle cx="90" cy="46" r="2.4" fill="#000000" stroke="none"/>'
        + '</g>';
  }
}

export function toolIconSVG(name) {
  return '<svg class="tool-icon tool-' + esc(name) + '" viewBox="0 0 100 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' + toolIconInner(name) + '</svg>';
}

export function ruleIconSVG(name) {
  return '<svg class="rule-icon rule-' + esc(name) + '" viewBox="0 0 100 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' + ruleIconInner(name) + '</svg>';
}

// S235: ikony dobrych praktyk (2D, czarno-białe) — prostopadłe wiercenie, ćwierć obrotu,
// przekątne, ściana, prowadnice, konfirmat, lekki ścisk.
function tipIconInner(name) {
  switch (name) {
    case 'confirmat':
      return '<g ' + ST + '>'
        + '<rect x="10" y="52" width="80" height="16" fill="#e6e6e6"/>'
        + '<rect x="44" y="12" width="12" height="16" rx="2" fill="#dcdcdc"/>'
        + '<path d="M48 28 V52 M50 28 V52 M52 28 V52" ' + ST14 + '/>'
        + '<path d="M28 30 L50 10 L72 30 Z" fill="#ffffff"/>'
        + '<path d="M50 15 V21" ' + ST14 + '/><circle cx="50" cy="25" r="1.4" fill="#000000" stroke="none"/>'
        + '</g>';
    case 'quarter':
      return '<g ' + ST + '>'
        + '<circle cx="48" cy="46" r="18" fill="#ffffff"/>'
        + '<rect x="45" y="34" width="6" height="24" rx="2" fill="#dcdcdc"/>'
        + '<path d="M48 18 A28 28 0 0 1 76 46" ' + ST + '/>'
        + '<path d="M68 40 L76 46 L68 52" ' + ST14 + '/>'
        + '<circle cx="48" cy="46" r="2" fill="#000000" stroke="none"/>'
        + '</g>';
    case 'guides':
      return '<g ' + ST + '>'
        + '<rect x="14" y="8" width="16" height="64" fill="#e6e6e6"/>'
        + '<rect x="34" y="22" width="52" height="7" fill="#dcdcdc"/>'
        + '<rect x="34" y="50" width="52" height="7" fill="#dcdcdc"/>'
        + '<path d="M36 33 H84 M36 61 H84" ' + ST14 + ' stroke-dasharray="4 3"/>'
        + '<path d="M42 11 H78" ' + ST14 + '/>'
        + '<circle cx="60" cy="11" r="3" fill="#ffffff"/>'
        + '</g>';
    case 'diagonal':
      return '<g ' + ST + '>'
        + '<rect x="14" y="14" width="72" height="52" fill="#ffffff"/>'
        + '<path d="M14 14 L86 66 M86 14 L14 66" ' + ST14 + ' stroke-dasharray="5 3"/>'
        + '<path d="M25 24 L31 21 M25 32 L29 30 M75 56 L69 59 M75 48 L71 50" ' + ST14 + '/>'
        + '</g>';
    case 'wall':
      return ruleIconInner('wall');
    case 'perp':
      return '<g ' + ST + '>'
        + '<rect x="8" y="54" width="84" height="14" fill="#e6e6e6"/>'
        + '<path d="M50 6 V46" ' + ST + '/>'
        + '<path d="M42 40 L50 48 L58 40" ' + ST + '/>'
        + '<path d="M60 54 V44 H70" ' + ST14 + '/>'
        + '<path d="M46 20 H54 M46 28 H54" ' + ST14 + '/>'
        + '</g>';
    case 'hinge':
      return '<g ' + ST + '>'
        + '<rect x="10" y="14" width="34" height="52" fill="#e6e6e6"/>'
        + '<rect x="56" y="14" width="34" height="52" fill="#ffffff"/>'
        + '<path d="M44 18 V62" ' + ST + '/>'
        + '<circle cx="44" cy="28" r="4" fill="#dcdcdc"/>'
        + '<circle cx="44" cy="52" r="4" fill="#dcdcdc"/>'
        + '<path d="M50 40 H68 M61 34 L68 40 L61 46" ' + ST14 + '/>'
        + '</g>';
    case 'square':
      return toolIconInner('square');
    case 'tight':
    default:
      return '<g ' + ST + '>'
        + '<rect x="10" y="54" width="80" height="14" fill="#e6e6e6"/>'
        + '<rect x="45" y="18" width="10" height="36" fill="#dcdcdc"/>'
        + '<path d="M46 24 H54 M46 32 H54 M46 40 H54" ' + ST14 + '/>'
        + '<path d="M26 36 H40 M31 31 L40 36 L31 41" ' + ST14 + '/>'
        + '<path d="M74 36 H60 M69 31 L60 36 L69 41" ' + ST14 + '/>'
        + '</g>';
  }
}

export function tipIconSVG(name) {
  return '<svg class="tip-icon tip-' + esc(name) + '" viewBox="0 0 100 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' + tipIconInner(name) + '</svg>';
}

// Rysunki okuć (wnętrze SVG w układzie 120×80; czarne linie, jasnoszare wypełnienia).
export function fittingIconInner(type) {
  switch (type) {
    case 'confirmat':
      return '<g ' + ST + '>'
        + '<rect x="8" y="28" width="16" height="24" rx="3" fill="#dcdcdc"/>'
        + '<path d="M13 34 L19 40 M19 34 L13 40" ' + ST14 + '/>'
        + '<rect x="24" y="34" width="78" height="12" rx="2" fill="#ffffff"/>'
        + '<path d="M34 34 L44 46 M44 34 L54 46 M54 34 L64 46 M64 34 L74 46 M74 34 L84 46 M84 34 L94 46" ' + ST14 + '/>'
        + '<path d="M102 34 L112 40 L102 46 Z" fill="#dcdcdc"/>'
        + '</g>';
    case 'eccentric':
      return '<g ' + ST + '>'
        + '<circle cx="36" cy="40" r="24" fill="#e6e6e6"/>'
        + '<circle cx="36" cy="40" r="13" fill="#ffffff"/>'
        + '<path d="M24 40 H48 M36 28 V52" ' + ST14 + '/>'
        + '<path d="M66 20 A 24 24 0 1 1 64 58" ' + ST14 + '/>'
        + '<path d="M64 58 L56 52 L66 50 Z" fill="#000000" stroke="none"/>'
        + '<circle cx="82" cy="40" r="9" fill="#dcdcdc"/>'
        + '<rect x="90" y="35" width="24" height="10" rx="2" fill="#ffffff"/>'
        + '<path d="M96 35 L102 45 M104 35 L110 45" ' + ST14 + '/>'
        + '</g>';
    case 'dowel':
      return '<g ' + ST + '>'
        + '<rect x="12" y="28" width="96" height="24" rx="9" fill="#e6e6e6"/>'
        + '<path d="M28 28 V52 M40 28 V52 M52 28 V52 M64 28 V52 M76 28 V52 M88 28 V52" ' + ST14 + '/>'
        + '<path d="M18 34 H102" ' + ST14 + '/>'
        + '</g>';
    case 'shelfPin':
      // S178: bolec podpółkowy (podpórka półki w otworze Ø5) — trzpień w płycie + kołnierz w korpusie
      return '<g ' + ST + '>'
        + '<rect x="8" y="30" width="26" height="20" fill="#dcdcdc"/>'
        + '<rect x="34" y="35" width="52" height="10" rx="2" fill="#e6e6e6"/>'
        + '<rect x="84" y="31" width="8" height="18" rx="2" fill="#ffffff"/>'
        + '<path d="M42 35 V45 M52 35 V45 M62 35 V45 M72 35 V45" ' + ST14 + '/>'
        + '<path d="M92 40 H112 M106 35 L112 40 L106 45" ' + ST14 + '/>'
        + '</g>';
    case 'hinge':
      return '<g ' + ST + '>'
        + '<circle cx="30" cy="46" r="21" fill="#e6e6e6"/>'
        + '<circle cx="30" cy="46" r="13" fill="#ffffff"/>'
        + '<rect x="46" y="38" width="44" height="14" rx="2" fill="#ffffff"/>'
        + '<rect x="86" y="18" width="22" height="46" rx="3" fill="#e6e6e6"/>'
        + '<circle cx="97" cy="28" r="3" fill="#ffffff"/>'
        + '<circle cx="97" cy="54" r="3" fill="#ffffff"/>'
        + '<path d="M56 42 H78" ' + ST14 + '/>'
        + '</g>';
    case 'runner':
      return '<g ' + ST + '>'
        + '<rect x="6" y="24" width="100" height="18" rx="2" fill="#ffffff"/>'
        + '<rect x="26" y="30" width="86" height="14" rx="2" fill="#e6e6e6"/>'
        + '<circle cx="16" cy="33" r="3" fill="#ffffff"/>'
        + '<circle cx="16" cy="42" r="2" fill="#ffffff"/>'
        + '<circle cx="44" cy="37" r="3" fill="#ffffff"/>'
        + '<circle cx="100" cy="37" r="3" fill="#ffffff"/>'
        + '<path d="M60 44 V56 H74" ' + ST14 + '/>'
        + '</g>';
    case 'handle':
      return '<g ' + ST + '>'
        + '<rect x="16" y="24" width="88" height="16" rx="7" fill="#e6e6e6"/>'
        + '<rect x="30" y="40" width="10" height="24" rx="2" fill="#ffffff"/>'
        + '<rect x="80" y="40" width="10" height="24" rx="2" fill="#ffffff"/>'
        + '<rect x="24" y="62" width="22" height="6" rx="2" fill="#dcdcdc"/>'
        + '<rect x="74" y="62" width="22" height="6" rx="2" fill="#dcdcdc"/>'
        + '</g>';
    case 'leg':
      return '<g ' + ST + '>'
        + '<rect x="36" y="6" width="48" height="8" rx="2" fill="#dcdcdc"/>'
        + '<rect x="44" y="14" width="32" height="46" rx="3" fill="#e6e6e6"/>'
        + '<path d="M44 22 H76 M44 30 H76 M44 38 H76 M44 46 H76" ' + ST14 + '/>'
        + '<rect x="34" y="60" width="52" height="12" rx="4" fill="#dcdcdc"/>'
        + '</g>';
    case 'screw':
      return '<g ' + ST + '>'
        + '<circle cx="22" cy="40" r="13" fill="#dcdcdc"/>'
        + '<path d="M16 40 H28 M22 34 V46" ' + ST14 + '/>'
        + '<rect x="35" y="35" width="76" height="10" rx="2" fill="#ffffff"/>'
        + '<path d="M46 35 L56 45 M56 35 L66 45 M66 35 L76 45 M76 35 L86 45 M86 35 L96 45 M96 35 L106 45" ' + ST14 + '/>'
        + '<path d="M111 35 L119 40 L111 45 Z" fill="#dcdcdc"/>'
        + '</g>';
    case 'through':
      return '<g ' + ST + '>'
        + '<path d="M12 30 L26 24 L40 30 L40 50 L26 56 L12 50 Z" fill="#dcdcdc"/>'
        + '<rect x="40" y="35" width="52" height="10" fill="#ffffff"/>'
        + '<path d="M92 28 L108 28 L114 40 L108 52 L92 52 L86 40 Z" fill="#e6e6e6"/>'
        + '<path d="M98 40 H106" ' + ST14 + '/>'
        + '</g>';
    case 'rail':
      return '<g ' + ST + '>'
        + '<rect x="12" y="36" width="96" height="8" rx="4" fill="#e6e6e6"/>'
        + '<rect x="8" y="24" width="10" height="32" rx="2" fill="#ffffff"/>'
        + '<rect x="102" y="24" width="10" height="32" rx="2" fill="#ffffff"/>'
        + '<path d="M30 36 V28 Q30 22 36 22 H44" ' + ST14 + '/>'
        + '<path d="M70 36 V28 Q70 22 76 22 H84" ' + ST14 + '/>'
        + '</g>';
    case 'sliding':
      return '<g ' + ST + '>'
        + '<rect x="8" y="10" width="104" height="8" rx="2" fill="#dcdcdc"/>'
        + '<rect x="10" y="66" width="100" height="6" rx="2" fill="#dcdcdc"/>'
        + '<rect x="18" y="16" width="42" height="50" fill="#ffffff"/>'
        + '<rect x="60" y="16" width="42" height="50" fill="#e6e6e6"/>'
        + '<circle cx="27" cy="18" r="4" fill="#ffffff"/>'
        + '<circle cx="51" cy="18" r="4" fill="#ffffff"/>'
        + '<circle cx="69" cy="68" r="4" fill="#ffffff"/>'
        + '<circle cx="93" cy="68" r="4" fill="#ffffff"/>'
        + '<path d="M30 28 H48 M30 36 H48 M72 28 H90 M72 36 H90" ' + ST14 + '/>'
        + '</g>';
    case 'panel':
    default:
      return '<g ' + ST + '>'
        + '<rect x="18" y="16" width="84" height="48" rx="1" fill="#ffffff"/>'
        + '<path d="M26 56 L62 24 M42 56 L78 24 M58 56 L94 24" ' + ST14 + '/>'
        + '<path d="M18 16 L26 22 M102 16 L94 22" ' + ST14 + '/>'
        + '</g>';
  }
}

// ---------------------------------------------------------------------------
// Lista części/okuć z BOM (hardware, eccentricVariants, hinges, runners, handles).
// Zwraca: [{ key, icon, qty, sku, name }]
// ---------------------------------------------------------------------------
export function buildFittings(data) {
  const d = data || {};
  const hw = d.hardware || {};
  const rows = Array.isArray(d.rows) ? d.rows : [];
  const out = [];
  const add = (it) => { if (it && it.qty > 0) out.push(it); };
  const holeCount = (types) => {
    let n = 0;
    rows.forEach((r) => (r.holes || []).forEach((h) => { if (types.indexOf(h.type) >= 0) n++; }));
    return n;
  };

  if (hw.confirmat > 0) add({ key: 'confirmat', icon: 'confirmat', qty: hw.confirmat, sku: confirmatSku(), name: t('hw.confirmat'), note: t('asm.s170.fit.confirmatDrill') });

  if (hw.eccentric > 0) {
    const vars = (d.eccentricVariants || []).filter((v) => v && v[1] > 0);
    if (vars.length) {
      vars.forEach(([id, cnt]) => {
        const v = eccentricVariant(id);
        const dims = v && v.camDia ? ' Ø' + v.camDia + '×' + v.boltLen : '';
        add({ key: 'eccentric-' + id, icon: 'eccentric', qty: cnt, sku: eccentricSku(id), name: t('hw.eccentric') + dims });
      });
    } else {
      add({ key: 'eccentric', icon: 'eccentric', qty: hw.eccentric, sku: eccentricSku(), name: t('hw.eccentric') });
    }
  }

  if (hw.through > 0) {
    const vars = (d.throughVariants || []).filter((v) => v && v[1] > 0);
    if (vars.length) {
      vars.forEach(([id, cnt]) => {
        const v = throughVariant(id);
        const dims = v && v.boltDia ? ' M' + v.boltDia + '×' + v.length : '';
        add({ key: 'through-' + id, icon: 'through', qty: cnt, sku: throughSku(id), name: t('hw.through') + dims });
      });
    } else {
      add({ key: 'through', icon: 'through', qty: hw.through, sku: throughSku(), name: t('hw.through') });
    }
  }

  if (hw.dowel > 0) add({ key: 'dowel', icon: 'dowel', qty: hw.dowel, sku: hardwareSku('dowel') || DOWEL_SPEC.sku, name: t('hw.dowel') });

  if (Number(hw.shelfPin) > 0) add({ key: 'shelfPin', icon: 'shelfPin', qty: Number(hw.shelfPin), sku: hardwareSku('shelfPin'), name: t('hw.shelfPin') });

  const hingeCups = holeCount(['hinge-cup']);
  const hingeQty = Number(hw.hinge) > 0 ? Number(hw.hinge) : hingeCups;
  if (hingeQty > 0) {
    const hList = (d.hinges || []).filter((h) => h && h[1] > 0);
    const sku = hList.length ? hingeSku(hList[0][0]) : hingeSku('generic');
    let name = t('hw.hinge');
    if (hList.length) { try { const hm = hingeModel(hList[0][0]); if (hm && hm.name) { const base = String(name).toLowerCase(); name = String(hm.name).toLowerCase().indexOf(base) === 0 ? hm.name : name + ' ' + hm.name; } } catch (e) {} } // S416: bez podwójnego wpisu („Zawias Zawias…”)
    add({ key: 'hinge', icon: 'hinge', qty: hingeQty, sku: sku, name: name });
  }

  // Prowadnice: pary z BOM albo wyliczone z wierszy szuflad (runner + runnerLength + elId).
  const runners = [];
  if (Array.isArray(d.runners) && d.runners.length) {
    d.runners.forEach((r) => { if (r && r.count > 0) runners.push(r); });
  } else {
    const seen = {}, order = [];
    rows.forEach((r) => {
      if (!r || !r.runner) return;
      const k = (r.elId || r.nr) + '|' + r.runner + '|' + (r.runnerLength || 0);
      if (!seen[k]) { seen[k] = true; order.push({ id: r.runner, length: Number(r.runnerLength) || 0, count: 0 }); }
    });
    order.forEach((x) => { x.count = 1; runners.push(x); });
  }
  runners.forEach((r) => {
    const sys = drawerSystemById(r.id);
    const len = Number(r.length) || 0;
    const name = ((sys && sys.name) ? sys.name : t('bom.runners')) + (len ? ' ' + len + ' mm' : '');
    add({ key: 'runner-' + r.id + (len ? '-' + len : ''), icon: 'runner', qty: (Number(r.count) || 1) * 2, sku: runnerSku(r.id, len), name: name });
  });

  // Wkręty do prowadnic 4×16 (liczba 1:1 z otworami runner).
  if (Number(hw.runnerScrew) > 0) add({ key: 'runnerScrew', icon: 'screw', qty: Number(hw.runnerScrew), sku: hardwareSku('runnerScrew'), name: tf('asm.s170.fit.runnerScrew') });

  // Systemy drzwi przesuwnych (BOM: sliding = [[id, liczba skrzydeł], ...]).
  if (Array.isArray(d.sliding)) {
    d.sliding.forEach((it) => {
      if (!it) return;
      const id = Array.isArray(it) ? it[0] : it.id;
      const cnt = Number(Array.isArray(it) ? it[1] : it.count) || 0;
      if (!(cnt > 0)) return;
      const sys = slidingSystemById(id);
      add({ key: 'sliding-' + id, icon: 'sliding', qty: cnt, sku: id, name: (sys && sys.name) ? sys.name : t('bom.sliding'), note: t('asm.s170.fit.slidingNote') });
    });
  }

  // Uchwyty: z BOM (handles) albo z otworów typu handle (2 otwory = 1 uchwyt).
  const hList = (d.handles || []).filter((h) => h && h[1] > 0);
  if (hList.length) {
    hList.forEach(([id, cnt]) => {
      const h = handleById(id);
      add({ key: 'handle-' + id, icon: 'handle', qty: cnt, sku: handleSku(id), name: (h && h.name) ? h.name : t('bom.handles') });
    });
  } else {
    const handleHoles = holeCount(['handle']);
    if (handleHoles > 0) add({ key: 'handle', icon: 'handle', qty: Math.max(1, Math.round(handleHoles / 2)), sku: handleSku(DEFAULT_HANDLE), name: t('bom.handles') });
  }

  if (Number(hw.legs) > 0) add({ key: 'legs', icon: 'leg', qty: Number(hw.legs), sku: hardwareSku('legs'), name: t('hw.legs') });

  return out;
}

export function fittingIconSVG(type, cls) {
  return '<svg class="' + (cls || 'fit-icon') + '" viewBox="0 0 120 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' + fittingIconInner(type) + '</svg>';
}

// ---------------------------------------------------------------------------
// Strona narzędzi i zasad (IKEA: ikonki + krótkie podpisy).
// ---------------------------------------------------------------------------
export function toolsHTML(opts) {
  const o = opts || {};
  if (o.metalFrame) {
    // S672: narzędzia metalowe (klucz, wiertarka, poziomica) zamiast stolarskich.
    const mtools = [
      { id: 'welder', label: t('asm.s170.tool.welder') },
      { id: 'helmet', label: t('asm.s170.tool.helmet') },
      { id: 'wireBrush', label: t('asm.s170.tool.wireBrush') },
      { id: 'grinder', label: t('asm.s170.tool.grinder') },
      { id: 'clamp', label: t('asm.s170.tool.clamp') },
      { id: 'drill', label: t('asm.s170.tool.drill') },
      { id: 'screwdriver', label: t('asm.s170.tool.screwdriver') },
      { id: 'level', label: t('asm.s170.tool.level') },
      { id: 'square', label: t('asm.s170.tool.square90') },
      { id: 'pencil', label: t('asm.s170.tool.pencil') },
      { id: 'tape', label: t('asm.s170.tool.tape') }
    ];
    const mrules = [
      { id: 'read', label: t('asm.s170.rule.read') },
      { id: 'two', label: t('asm.s170.rule.two') }
    ];
    let mh = '<section class="pr-section pr-tools">';
    mh += '<h2><span class="pr-num">1.</span> ' + esc(t('asm.s170.toolsTitle')) + '</h2>';
    mh += '<div class="pr-tools-grid">';
    mtools.forEach((it) => { mh += '<div class="tool-item" data-tool="' + esc(it.id) + '">' + toolIconSVG(it.id) + '<div class="tool-label">' + esc(it.label) + '</div></div>'; });
    mh += '</div>';
    mh += '<div class="pr-rules">';
    mrules.forEach((it) => { mh += '<div class="rule-item" data-rule="' + esc(it.id) + '">' + ruleIconSVG(it.id) + '<div class="rule-label">' + esc(it.label) + '</div></div>'; });
    mh += '</div></section>';
    return mh;
  }
  const tools = [
    { id: 'screwdriver', label: t('asm.s170.tool.screwdriver') },
    { id: 'drill', label: t('asm.s170.tool.drill') },
    { id: 'bits', label: t('asm.s170.tool.bits') },
    { id: 'confirmatbit', label: t('asm.s170.tool.confirmatBit') },
    { id: 'forstner15', label: t('asm.s170.tool.forstner15') },
    { id: 'forstner35', label: t('asm.s170.tool.forstner35') },
    { id: 'hammer', label: t('asm.s170.tool.hammer') },
    { id: 'pencil', label: t('asm.s170.tool.pencil') },
    { id: 'tape', label: t('asm.s170.tool.tape') },
    { id: 'level', label: t('asm.s170.tool.level') },
    { id: 'square', label: t('asm.s170.tool.square') }
  ];
  const rules = [
    { id: 'read', label: t('asm.s170.rule.read') },
    { id: 'cardboard', label: t('asm.s170.rule.cardboard') },
    { id: 'two', label: t('asm.s170.rule.two') },
    { id: 'wall', label: t('asm.s170.rule.wall') },
    { id: 'hingetpl', label: t('asm.s170.rule.hingetpl') },
    { id: 'eccentrictpl', label: t('asm.s170.rule.eccentrictpl') },
    { id: 'confirmatdepth', label: t('asm.s170.rule.confirmatdepth') }
  ];
  let h = '<section class="pr-section pr-tools">';
  h += '<h2><span class="pr-num">1.</span> ' + esc(t('asm.s170.toolsTitle')) + '</h2>';
  h += '<div class="pr-tools-grid">';
  tools.forEach((it) => {
    h += '<div class="tool-item" data-tool="' + esc(it.id) + '">' + toolIconSVG(it.id) + '<div class="tool-label">' + esc(it.label) + '</div></div>';
  });
  h += '</div>';
  h += '<div class="pr-tool-note">' + esc(t('asm.s170.tool.confirmatBitNote')) + '</div>';
  h += '<div class="pr-tool-note">' + esc(t('asm.s170.tool.forstnerNote')) + '</div>';
  h += '<div class="pr-tool-note">' + esc(t('asm.s170.tool.jigNote')) + '</div>';
  h += '<div class="pr-rules">';
  rules.forEach((it) => {
    h += '<div class="rule-item" data-rule="' + esc(it.id) + '">' + ruleIconSVG(it.id) + '<div class="rule-label">' + esc(it.label) + '</div></div>';
  });
  h += '</div></section>';
  return h;
}

// ---------------------------------------------------------------------------
// S235: karta „Pamiętaj” (dobre praktyki) — 7 ikon + krótkie zdania w tonie IKEA.
// ---------------------------------------------------------------------------
export const GOOD_PRACTICE_IDS = ['confirmat', 'eccentric', 'guides', 'back', 'wall', 'perp', 'tight'];
export function goodPracticeHTML(opts) {
  // S672: karta „Pamiętaj” filtrowana po faktycznych okuciach/konstrukcji;
  // dla stołu na stelażu metalowym (bez korpusu płytowego) w ogóle jej nie pokazujemy.
  const o = opts || null;
  const hw = (o && o.hardware) || {};
  const rows = (o && Array.isArray(o.rows)) ? o.rows : [];
  if (rows.some((r) => r && r.mechanism === 'metal-frame') || Number(hw.metalProfile40 || 0) > 0 || Number(hw.metalProfile50 || 0) > 0) return '';
  const base = [
    { id: 'confirmat', icon: 'confirmat' },
    { id: 'eccentric', icon: 'quarter' },
    { id: 'guides', icon: 'guides' },
    { id: 'back', icon: 'diagonal' },
    { id: 'wall', icon: 'wall' },
    { id: 'perp', icon: 'perp' },
    { id: 'tight', icon: 'tight' }
  ];
  const hasRow = (re) => rows.some((r) => r && (re.test(r.name || '') || re.test(r.kind || '')));
  const items = !o ? base : base.filter((it) => {
    if (it.id === 'confirmat') return Number(hw.confirmat || 0) > 0 || hasRow(/konfirmat|confirmat/i);
    if (it.id === 'eccentric') return Number(hw.eccentric || 0) > 0 || hasRow(/mimośród|eccentric/i);
    if (it.id === 'guides') return Number(hw.runner || 0) + Number(hw.cargo || 0) + Number(hw.cargoTall || 0) + Number(hw.cargoMaxima || 0) > 0 || hasRow(/prowadnic|runner|kosz cargo|cargo/i);
    if (it.id === 'back') return hasRow(/^tył|plecy|^back/i);
    if (it.id === 'wall') return Number(hw.suspension || 0) + Number(hw.suspensionRail || 0) + Number(hw.wallPlug || 0) + Number(hw.wallScrew || 0) > 0 || hasRow(/zawieszeni|szyna montażowa|wieszak/i);
    return true;
  });
  if (!items.length) return '';
  let h = '<section class="pr-section pr-remember" id="pr-remember">';
  h += '<h2>' + esc(t('asm.s235.rememberTitle')) + '</h2>';
  h += '<div class="remember-sub">' + esc(t('asm.s235.rememberSub')) + '</div>';
  h += '<div class="remember-grid">';
  items.forEach((it) => {
    h += '<div class="remember-item" data-tip="' + esc(it.id) + '">'
      + tipIconSVG(it.icon)
      + '<div class="remember-text">' + esc(t('asm.s235.card.' + it.id)) + '</div></div>';
  });
  h += '</div></section>';
  return h;
}

// S235: kontekstowe wskazówki przy krokach (bez akapitów — same krótkie zdania + ikona).
// Kolejność: korpus (konfirmat/mimośród) → prowadnice → plecy → drzwi → szuflady → ściana.
export function stepTipsHTML(step) {
  if (!step) return '';
  if (step.metalFrame) return ''; // S672: stół na stelażu metalowym — bez stolarskich wskazówek (mimośród/konfirmat/zawiasy)
  const key = typeof step === 'string' ? step : (step.key || '');
  const rows = (typeof step === 'object' && step.rows) || [];
  const types = {};
  rows.forEach((r) => (r.holes || []).forEach((hp) => { if (hp && hp.type) types[hp.type] = 1; }));
  const ids = [];
  const addTip = (id) => { if (ids.indexOf(id) < 0) ids.push(id); };
  if (key === 'carcass') {
    if (types['confirmat-face'] || types['confirmat-edge']) addTip('confirmat');
    if (types['eccentric-cam'] || types['eccentric-tunnel'] || types['eccentric-face']) addTip('eccentric');
    // S270: kątownik + przekątne — krok sklejania korpusu.
    addTip('square');
  } else if (key === 'guides') addTip('guides');
  else if (key === 'back') { if (step && step.grooveBack) addTip('backGroove'); else addTip('back'); }
  else if (key === 'fronts') { const doorRows = rows.filter((r) => r && r.elType === 'door'); addTip(doorRows.length && doorRows.every((r) => r.hingeType === 'glass') ? 'hingesGlass' : 'hinges'); } // S416: szklane skrzydła → zawiasy zaciskowe (bez Ø35)
  else if (key === 'insertDrawers') addTip('drawerFit');
  else if (key === 'finish') addTip('wall');
  if (!ids.length) return '';
  const iconFor = { confirmat: 'confirmat', eccentric: 'quarter', guides: 'guides', back: 'diagonal', backGroove: 'diagonal', wall: 'wall', hinges: 'hinge', hingesGlass: 'hinge', drawerFit: 'guides', square: 'square' };
  let h = '<div class="step-tips" data-tips="' + esc(ids.join(',')) + '">';
  ids.forEach((id) => {
    h += '<div class="step-tip" data-tip="' + esc(id) + '">' + tipIconSVG(iconFor[id] || 'tight') + '<span>' + esc(t('asm.s235.tip.' + id)) + '</span></div>';
  });
  h += '</div>';
  return h;
}

// ---------------------------------------------------------------------------
// Strona części (okucia): rysunek + duża ilość „8×” + kod SKU.
// ---------------------------------------------------------------------------
export function fittingsHTML(data) {
  const list = buildFittings(data);
  let h = '<section class="pr-section pr-fittings" id="pr-fittings">';
  h += '<h2><span class="pr-num">2.</span> ' + esc(t('asm.s170.fittingsTitle')) + '</h2>';
  if (!list.length) {
    h += '<p class="muted">' + esc(t('bom.none')) + '</p></section>';
    return h;
  }
  h += '<div class="pr-fit-grid">';
  list.forEach((it) => {
    h += '<div class="fit-card" data-fit="' + esc(it.key) + '">'
      + fittingIconSVG(it.icon)
      + '<div class="fit-qty">' + esc(it.qty) + '×</div>'
      + '<div class="fit-name">' + esc(it.name) + '</div>'
      + (it.note ? '<div class="fit-note">' + esc(it.note) + '</div>' : '')
      + (it.sku ? '<div class="fit-sku">' + esc(it.sku) + '</div>' : '')
      + '</div>';
  });
  h += '</div></section>';
  return h;
}

// ---------------------------------------------------------------------------
// Lista płyt z literami (A, B, C…) — mała mapa: litera + nazwa + wymiary.
// ---------------------------------------------------------------------------
export function boardListHTML(rows, letters) {
  let h = '<div class="pr-board-list">';
  (rows || []).forEach((r) => {
    const L = (letters && letters[r.nr]) || '';
    h += '<div class="pr-board-item" data-letter="' + esc(L) + '">'
      + '<span class="pr-letter">' + esc(L) + '</span>'
      + '<span class="pr-board-name">' + esc(r.name) + '</span>'
      + '<span class="pr-board-dims">' + Math.round(r.w) + '×' + Math.round(r.h) + '×' + Math.round(r.t) + ' mm</span>'
      + '</div>';
  });
  h += '</div>';
  return h;
}

// ---------------------------------------------------------------------------
// Nota CNC w sekcji wiercenia.
// ---------------------------------------------------------------------------
export function drillNoteHTML() {
  return '<div class="pr-cnc-note">'
    + '<div class="pr-cnc-row pr-cnc-skip"><b>' + esc(t('asm.s170.cncSkip')) + '</b></div>'
    + '<div class="pr-cnc-row pr-cnc-manual">' + esc(t('asm.s170.cncManual')) + '</div>'
    + '<div class="pr-cnc-row pr-cnc-confirmat"><b>' + esc(t('asm.s170.drill.confirmatBit')) + '</b></div>'
    + '</div>';
}

// ---------------------------------------------------------------------------
// Kroki: krótki tytuł, wybór okucia do kółka-zoom i liczba.
// ---------------------------------------------------------------------------
export function shortStepTitle(step) {
  if (step && step.key === 'drawers' && step.single) return t('asm.s170.step.drawer');
  const key = step && step.key ? 'asm.s170.step.' + step.key : '';
  const s = key ? t(key) : '';
  if (s && s !== key) return s;
  return String((step && step.title) || '').split(' — ')[0];
}

export function zoomForStep(step) {
  const rows = (step && step.rows) || [];
  const holes = [];
  rows.forEach((r) => (r.holes || []).forEach((h) => holes.push(h)));
  const cnt = (types) => holes.filter((h) => types.indexOf(h.type) >= 0).length;
  const uniq = (arr) => { const o = [], seen = {}; arr.forEach((v) => { if (v != null && !seen[v]) { seen[v] = 1; o.push(v); } }); return o; };
  const key = (step && step.key) || '';
  const ecc = cnt(['eccentric-cam']);
  const confFace = cnt(['confirmat-face']);
  switch (key) {
    case 'guides': {
      const runnerHoles = cnt(['runner']);
      return { icon: 'screw', count: Math.max(1, runnerHoles) };
    }
    case 'carcass':
      if (ecc > 0) return { icon: 'eccentric', count: ecc };
      return { icon: 'confirmat', count: Math.max(1, confFace || cnt(['confirmat-edge'])) };
    case 'shelves': {
      // S178: półki na bolcach podpółkowych — 4 bolce na półkę (bez kołków w półce)
      return { icon: 'shelfPin', count: Math.max(1, rows.length) * 4 };
    }
    case 'back':
      return { icon: 'panel', count: Math.max(1, rows.length) };
    case 'drawers':
    case 'drawer':
      if (ecc > 0) return { icon: 'eccentric', count: ecc };
      return { icon: 'confirmat', count: Math.max(1, confFace) };
    case 'fronts': {
      const cups = cnt(['hinge-cup']);
      return { icon: 'hinge', count: Math.max(1, cups) };
    }
    case 'insertDrawers': {
      const els = uniq(rows.map((r) => r.elId || r.name));
      return { icon: 'runner', count: Math.max(1, els.length) };
    }
    case 'handles': {
      const hh = cnt(['handle']);
      return { icon: 'handle', count: Math.max(1, Math.round(hh / 2) || uniq(rows.map((r) => r.name)).length) };
    }
    case 'rail':
      return { icon: 'rail', count: Math.max(1, rows.length) };
    case 'sliding':
      return { icon: 'sliding', count: Math.max(1, (step && step.count) || rows.length) };
    case 'legs':
      return { icon: 'leg', count: Math.max(1, rows.length || step.count || 0) };
    case 'pipes':
      return { icon: 'through', count: Math.max(1, rows.length) };
    default:
      if (ecc > 0) return { icon: 'eccentric', count: ecc };
      if (confFace > 0) return { icon: 'confirmat', count: confFace };
      return { icon: 'screw', count: Math.max(1, rows.length) };
  }
}

// ---- pomocnicze: rzut izometryczny (jak w assembly-diagram.js) ----
function xf3(m, v) {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2]
  ];
}
function partCorners(p) {
  const m = rotMatrix(p.rx, p.ry, p.rz);
  const hx = p.dx / 2, hy = p.dy / 2, hz = p.dz / 2;
  const ox = p.ox || 0, oy = p.oy || 0, oz = p.oz || 0;
  const out = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const v = xf3(m, [ox + sx * hx, oy + sy * hy, oz + sz * hz]);
    out.push([p.cx + v[0], p.cy + v[1], p.cz + v[2]]);
  }
  return out;
}
function projector(parts, VW) {
  const VHMAX = 440, padL = 46, padR = 46, padT = 34, padB = 46;
  const pts = [];
  parts.forEach((p) => partCorners(p).forEach((c) => pts.push(isoPoint(c))));
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  pts.forEach((pt) => { if (pt[0] < minx) minx = pt[0]; if (pt[0] > maxx) maxx = pt[0]; if (pt[1] < miny) miny = pt[1]; if (pt[1] > maxy) maxy = pt[1]; });
  const W = Math.max(1, maxx - minx), H = Math.max(1, maxy - miny);
  let scale = Math.min((VW - padL - padR) / W, (VHMAX - padT - padB) / H);
  if (!isFinite(scale) || scale <= 0) scale = 1;
  const VH = Math.max(200, Math.round(H * scale + padT + padB));
  const ox = padL + (VW - padL - padR - W * scale) / 2 - minx * scale;
  const oy = padT + (VH - padT - padB - H * scale) / 2 - miny * scale;
  const T = (pt) => [pt[0] * scale + ox, pt[1] * scale + oy];
  return { T, VW, VH, scale, ox, oy, minx, miny, maxx, maxy };
}

// ---- nakładki SVG na krok (strzałki, łuki obrotu, zoom, linie wyrównania) ----
function arrowHead(tip, from, size) {
  const dx = tip[0] - from[0], dy = tip[1] - from[1];
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  const ux = dx / len, uy = dy / len;
  const bx = tip[0] - ux * size, by = tip[1] - uy * size;
  const px = -uy * size * 0.42, py = ux * size * 0.42;
  return '<polygon points="' + r1(tip[0]) + ',' + r1(tip[1]) + ' ' + r1(bx + px) + ',' + r1(by + py) + ' ' + r1(bx - px) + ',' + r1(by - py) + '" fill="#000000"/>';
}

// Rysunek kroku: baza z renderAssemblySVG (izo, litery, tryb rozstrzelony) + nakładki IKEA.
export function renderIkeaStepSVG(step, opts) {
  const o = opts || {};
  const parts = o.parts || [];
  if (!parts.length) return '';
  const letters = o.letters || {};
  const hlNrs = (step && step.hl) || [];
  const hlLetters = hlNrs.map((nr) => letters[nr]).filter(Boolean);
  const noHl = !hlLetters.length;
  const lp = parts.map((p) => Object.assign({}, p, { nr: letters[p.nr] || p.nr }));
  // „Wsuń szuflady”: pokazujemy szufladę już w korpusie (złożenie), a strzałka wskazuje wsunięcie.
  const keepAssembled = !!(step && step.key === 'insertDrawers');
  const mode = (hlLetters.length && !keepAssembled) ? 'exploded' : 'assembled';
  const base = renderAssemblySVG({ parts: lp, highlight: hlLetters, mode: mode, mono: true, labels: !noHl, ghostLabels: false, ghostAll: noHl, showDims: false });
  if (!base) return '';
  const vm = base.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
  const VW = vm ? Math.round(+vm[1]) : 560;
  const VH = vm ? Math.round(+vm[2]) : 300;
  const hlSet = new Set(lp.filter((p) => hlLetters.indexOf(p.nr) >= 0).map((p) => p.nr));
  const drawn = mode === 'exploded' ? explodeParts(lp, hlSet) : lp;
  const proj = projector(drawn, VW);
  const T = proj.T;
  const EXTRA = 170;
  const newW = VW + EXTRA;
  const zoom = o.zoom || zoomForStep(step);

  let ov = '<g class="ikea-overlay">';

  // S178: inset „półka na bolcach” (krok Półki) — bolce w bokach, półka opuszczana między boki
  function shelfInset() {
    let g = '<g class="ikea-shelf-inset" transform="translate(' + (VW + 12) + ',6)">';
    g += '<rect x="0" y="0" width="146" height="96" rx="4" fill="#ffffff" stroke="#000000" stroke-width="1.2"/>';
    g += '<rect x="10" y="8" width="14" height="80" fill="#e6e6e6" stroke="#000000" stroke-width="1.2"/>';
    g += '<rect x="122" y="8" width="14" height="80" fill="#e6e6e6" stroke="#000000" stroke-width="1.2"/>';
    // bolce w bokach (po 2 na bok, otwory Ø5 w systemie 32)
    [30, 58].forEach((y) => {
      g += '<rect x="24" y="' + (y - 3) + '" width="12" height="6" rx="1" fill="#888888" stroke="#000000" stroke-width="1"/>';
      g += '<rect x="110" y="' + (y - 3) + '" width="12" height="6" rx="1" fill="#888888" stroke="#000000" stroke-width="1"/>';
    });
    // półka opuszczana między boki (strzałka w dół na bolce)
    g += '<rect x="32" y="12" width="82" height="8" fill="#dcdcdc" stroke="#000000" stroke-width="1.2"/>';
    g += '<line x1="73" y1="23" x2="73" y2="42" stroke="#000000" stroke-width="2.2"/>';
    g += '<polygon points="73,46 67,36 79,36" fill="#000000"/>';
    g += '<path d="M28 72 H118" stroke="#000000" stroke-width="1" stroke-dasharray="4 3"/>';
    g += '<text x="73" y="88" text-anchor="middle" font-size="9" font-weight="700" fill="#000000" font-family="Arial, sans-serif">4×</text>';
    g += '</g>';
    return g;
  }

  // S178: inset wiercenia pod zawias (krok Drzwi) — Ø35 w odległości 21,5 mm od krawędzi + 2 wkręty koszyka
  function hingeInset() {
    let g = '<g class="ikea-hinge-inset" transform="translate(' + (VW + 12) + ',6)">';
    g += '<rect x="0" y="0" width="150" height="96" rx="4" fill="#ffffff" stroke="#000000" stroke-width="1.2"/>';
    g += '<rect x="12" y="8" width="124" height="70" fill="#f4f4f4" stroke="#000000" stroke-width="1.2"/>';
    g += '<line x1="12" y1="8" x2="12" y2="78" stroke="#000000" stroke-width="2.4"/>';
    // miska Ø35: środek 21,5 mm od krawędzi (skala 1 mm = 1 px)
    g += '<circle cx="33.5" cy="43" r="17.5" fill="#dcdcdc" stroke="#000000" stroke-width="1.4"/>';
    g += '<circle cx="33.5" cy="43" r="8" fill="#ffffff" stroke="#000000" stroke-width="1"/>';
    // 2 wkręty koszyka: 21,5 mm w górę i w dół od środka miski
    g += '<circle cx="33.5" cy="21.5" r="2.6" fill="#ffffff" stroke="#000000" stroke-width="1"/>';
    g += '<circle cx="33.5" cy="64.5" r="2.6" fill="#ffffff" stroke="#000000" stroke-width="1"/>';
    // wymiar 21,5 mm od krawędzi drzwi do środka miski
    g += '<line x1="12" y1="86" x2="33.5" y2="86" stroke="#000000" stroke-width="1"/>';
    g += '<line x1="12" y1="82" x2="12" y2="90" stroke="#000000" stroke-width="1"/>';
    g += '<line x1="33.5" y1="82" x2="33.5" y2="90" stroke="#000000" stroke-width="1"/>';
    g += '<text x="38" y="90" font-size="8" font-weight="700" fill="#000000" font-family="Arial, sans-serif">21,5</text>';
    g += '<text x="58" y="42" font-size="10" font-weight="800" fill="#000000" font-family="Arial, sans-serif">Ø35</text>';
    g += '<text x="58" y="55" font-size="7.5" fill="#333333" font-family="Arial, sans-serif">2× Ø5 · 21,5</text>';
    g += '</g>';
    return g;
  }

  // S416: szklane skrzydła — zawias zaciskowy (bez wiercenia Ø35 w szkle)
  function glassHingeInset() {
    let g = '<g class="ikea-glass-hinge-inset" transform="translate(' + (VW + 12) + ',6)">';
    g += '<rect x="0" y="0" width="150" height="96" rx="4" fill="#ffffff" stroke="#000000" stroke-width="1.2"/>';
    g += '<rect x="12" y="8" width="124" height="70" fill="#e8f4fb" stroke="#000000" stroke-width="1.2"/>';
    g += '<text x="74" y="30" text-anchor="middle" font-size="10" font-weight="800" fill="#000000" font-family="Arial, sans-serif">' + esc(t('asm.frontsGlassInset')) + '</text>';
    g += '<path d="M30 58 H120" stroke="#000000" stroke-width="2"/>';
    g += '<rect x="46" y="46" width="50" height="24" fill="none" stroke="#000000" stroke-width="1.6"/>';
    g += '<text x="52" y="62" font-size="8" font-weight="700" fill="#000000" font-family="Arial, sans-serif">Ø35</text>';
    g += '<path d="M44 76 L98 40" stroke="#000000" stroke-width="2.4"/>';
    g += '</g>';
    return g;
  }

  // 1) linie przerywane wyrównania (przez środki pierwszych płyt kroku)
  const hlDrawn = drawn.filter((p) => hlSet.has(p.nr));
  const c0 = hlDrawn.length ? T(isoPoint(partCenter(hlDrawn[0]))) : [VW / 2, VH / 2];
  const c1 = hlDrawn.length > 1 ? T(isoPoint(partCenter(hlDrawn[1]))) : null;
  if (!noHl) {
    ov += '<line class="ikea-align" x1="' + r1(c0[0]) + '" y1="10" x2="' + r1(c0[0]) + '" y2="' + (VH - 10) + '" stroke="#333333" stroke-width="1" stroke-dasharray="6 4" stroke-opacity="0.75"/>';
    if (c1) ov += '<line class="ikea-align" x1="8" y1="' + r1(c1[1]) + '" x2="' + (VW - 8) + '" y2="' + r1(c1[1]) + '" stroke="#333333" stroke-width="1" stroke-dasharray="6 4" stroke-opacity="0.75"/>';
    else ov += '<line class="ikea-align" x1="8" y1="' + r1(c0[1]) + '" x2="' + (VW - 8) + '" y2="' + r1(c0[1]) + '" stroke="#333333" stroke-width="1" stroke-dasharray="6 4" stroke-opacity="0.75"/>';
  }

  // 2) strzałki ruchu (kierunek łączenia: od części rozstrzelonej do miejsca złożenia)
  const arrows = [];
  hlDrawn.forEach((p) => {
    if (!p.guideFrom) return;
    const from = T(isoPoint(partCenter(p)));
    const to = T(isoPoint(p.guideFrom));
    const dist = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (dist > 10) arrows.push({ from, to, dist });
  });
  arrows.sort((a, b) => b.dist - a.dist);
  const used = arrows.slice(0, 3);
  if (used.length) {
    used.forEach((a) => {
      const dx = a.to[0] - a.from[0], dy = a.to[1] - a.from[1];
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const ux = dx / len, uy = dy / len;
      const s = [a.from[0] + ux * len * 0.18, a.from[1] + uy * len * 0.18];
      const e = [a.from[0] + ux * len * 0.82, a.from[1] + uy * len * 0.82];
      ov += '<g class="ikea-arrow"><line x1="' + r1(s[0]) + '" y1="' + r1(s[1]) + '" x2="' + r1(e[0]) + '" y2="' + r1(e[1]) + '" stroke="#000000" stroke-width="2.4" stroke-linecap="round"/>' + arrowHead(e, s, 9) + '</g>';
    });
  } else if (hlDrawn.length) {
    // widok złożony: strzałka od części w stronę środka mebla (wsunięcie / zamocowanie)
    const allPts = [];
    lp.forEach((p) => partCorners(p).forEach((c) => allPts.push(isoPoint(c))));
    let amnx = Infinity, amny = Infinity, amxx = -Infinity, amxy = -Infinity;
    allPts.forEach((pt) => { if (pt[0] < amnx) amnx = pt[0]; if (pt[0] > amxx) amxx = pt[0]; if (pt[1] < amny) amny = pt[1]; if (pt[1] > amxy) amxy = pt[1]; });
    const center = T([(amnx + amxx) / 2, (amny + amxy) / 2]);
    const notCenter = Math.hypot(center[0] - c0[0], center[1] - c0[1]) < 12;
    const to = notCenter ? center : [c0[0] + 40, c0[1] - 40];
    const dx = to[0] - c0[0], dy = to[1] - c0[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const s = [c0[0] + ux * len * 0.25, c0[1] + uy * len * 0.25];
    const e = [c0[0] + ux * len * 0.78, c0[1] + uy * len * 0.78];
    ov += '<g class="ikea-arrow"><line x1="' + r1(s[0]) + '" y1="' + r1(s[1]) + '" x2="' + r1(e[0]) + '" y2="' + r1(e[1]) + '" stroke="#000000" stroke-width="2.4" stroke-linecap="round"/>' + arrowHead(e, s, 9) + '</g>';
  } else if (!noHl) {
    // awaryjnie: strzałka od góry w stronę środka rysunku
    const sx = VW / 2, sy = 24, ex = VW / 2, ey = Math.max(70, VH / 2 - 30);
    ov += '<g class="ikea-arrow"><line x1="' + r1(sx) + '" y1="' + r1(sy) + '" x2="' + r1(ex) + '" y2="' + r1(ey) + '" stroke="#000000" stroke-width="2.4" stroke-linecap="round"/>' + arrowHead([ex, ey], [sx, sy], 9) + '</g>';
  }

  // 3) kółko-zoom z okuciem i liczbą („4×”) + linia prowadząca
  const zx = VW + EXTRA / 2, zy = VH - 88, zr = 56;
  let anchor = noHl ? [VW / 2, VH - 34] : c0;
  try {
    const jp = [];
    hlDrawn.forEach((p) => partJoinPoints(p).forEach((j) => jp.push(T(isoPoint(j.p)))));
    if (jp.length) {
      let best = null, bd = Infinity;
      jp.forEach((q) => { const dd = Math.hypot(q[0] - zx, q[1] - zy); if (dd < bd) { bd = dd; best = q; } });
      if (best) anchor = best;
    }
  } catch (e) {}
  const ldx = zx - anchor[0], ldy = zy - anchor[1];
  const llen = Math.hypot(ldx, ldy) || 1;
  const edge = [zx - (ldx / llen) * zr, zy - (ldy / llen) * zr];
  ov += '<line class="ikea-zoom-leader" x1="' + r1(anchor[0]) + '" y1="' + r1(anchor[1]) + '" x2="' + r1(edge[0]) + '" y2="' + r1(edge[1]) + '" stroke="#000000" stroke-width="1" stroke-dasharray="4 3"/>';
  ov += '<circle cx="' + r1(anchor[0]) + '" cy="' + r1(anchor[1]) + '" r="4.5" fill="#ffffff" stroke="#000000" stroke-width="1.2"/>';
  ov += '<g class="ikea-zoom">'
    + '<circle cx="' + r1(zx) + '" cy="' + r1(zy) + '" r="' + zr + '" fill="#ffffff" stroke="#000000" stroke-width="2"/>'
    + '<g transform="translate(' + r1(zx - 29) + ',' + r1(zy - 46) + ') scale(0.48)">' + fittingIconInner(zoom.icon) + '</g>'
    + '<text class="ikea-count" x="' + r1(zx) + '" y="' + r1(zy + 38) + '" text-anchor="middle" font-size="25" font-weight="800" fill="#000000" font-family="Arial, sans-serif">' + esc(zoom.count) + '×</text>'
    + '</g>';

  // 4) łuk obrotu + symbol śrubokręta (wkręcanie) albo inset (półka na bolcach / wiercenie pod zawias)
  const rx = VW + EXTRA / 2, ry = 46;
  if (step && step.key === 'shelves') {
    ov += shelfInset();
  } else if (step && step.key === 'fronts') {
    const doorRows = ((step && step.rows) || []).filter((r) => r && r.elType === 'door');
    if (doorRows.length && doorRows.every((r) => r.hingeType === 'glass')) ov += glassHingeInset(); else ov += hingeInset(); // S416: szkło → zacisk, bez Ø35
  } else {
    ov += '<g class="ikea-rot" transform="translate(' + r1(rx) + ',' + ry + ')">'
      + '<path d="M0 -18 A18 18 0 1 1 -15.6 9" fill="none" stroke="#000000" stroke-width="2.2" stroke-linecap="round"/>'
      + '<polygon points="-15.6,9 -22,4 -11,1" fill="#000000"/>'
      + '<rect x="-3" y="-12" width="6" height="10" rx="2" fill="#dcdcdc" stroke="#000000" stroke-width="1.2"/>'
      + '<rect x="-1" y="-2" width="2" height="11" fill="#000000"/>'
      + '<path d="M-3 9 L-3 13 M3 9 L3 13 M-3 11 H3" stroke="#000000" stroke-width="1.2" fill="none"/>'
      + '</g>';
  }

  ov += '</g>';

  let out = base
    .replace(/viewBox="0 0 \d+(?:\.\d+)? \d+(?:\.\d+)?"/, 'viewBox="0 0 ' + newW + ' ' + VH + '"')
    .replace('class="step-diagram"', 'class="step-diagram ikea-step-svg"');
  out = out.replace(/<\/svg>\s*$/, ov + '</svg>');
  return out;
}

// Karta kroku w stylu IKEA: wielki numer + krótki tytuł + duży rysunek (bez akapitów).
export function ikeaStepCardHTML(step, num, opts) {
  const o = opts || {};
  const svg = renderIkeaStepSVG(step, o);
  return '<div class="card step-card ikea-step" data-step="' + (o.index != null ? o.index : '') + '" data-key="' + esc((step && step.key) || '') + '">'
    + '<div class="ikea-step-head"><span class="step-no ikea-step-no">' + esc(num) + '</span><span class="step-title">' + esc(shortStepTitle(step)) + '</span></div>'
    + (svg ? '<div class="ikea-fig">' + svg + '</div>' : '')
    + ((step && step.metalFrame && step.text) ? '<div class="step-text">' + esc(step.text) + '</div>' : '')
    + ((step && step.extraHTML) ? '<div class="step-extra">' + step.extraHTML + '</div>' : '')
    + stepTipsHTML(step)
    + '</div>';
}
