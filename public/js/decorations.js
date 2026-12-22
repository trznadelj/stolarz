import * as store from './store.js';
import { windowDims } from './window-types.js';
import { tIn } from './i18n.js';

// Dekoracje: modele GLB (public/models/*.glb) zamiast paneli.
// height — docelowa wysokość (oś Y) w mm; flat — płaski obiekt skalowany szerokością (oś X).
export const DECORATIONS = [
  // Kwiatek: wariant live (lekki) i wariant render (storczyk w doniczce, ładniejszy — tryb Foto/raytrace i eksport GLB).
  { id: 'kwiatek', labelKey: 'dec.kwiatek', icon: '🪴', model: 'kwiatek.glb', renderModel: 'kwiatek-render.glb', height: 450 },
  { id: 'donica', labelKey: 'dec.donica', icon: '🏺', model: 'donica.glb', height: 500 },
  // Monstery doniczkowe (GLB, Isa Lousberg / Poly Pizza, CC0 1.0) — trzy wielkości
  { id: 'monstera-duza', labelKey: 'dec.monsteraDuza', icon: '🪴', model: 'monstera-duza.glb', height: 1500, width: 1050, depth: 1140 },
  { id: 'monstera-srednia', labelKey: 'dec.monsteraSrednia', icon: '🪴', model: 'monstera-srednia.glb', height: 1000, width: 1000, depth: 1100 },
  { id: 'monstera-mala', labelKey: 'dec.monsteraMala', icon: '🪴', model: 'monstera-mala.glb', height: 600, width: 600, depth: 510 },
  { id: 'telewizor', labelKey: 'dec.telewizor', icon: '📺', model: 'telewizor.glb', height: 600 },
  { id: 'telewizor-32', labelKey: 'dec.telewizor32', icon: '📺', model: 'telewizor.glb', height: 440 },
  { id: 'telewizor-65', labelKey: 'dec.telewizor65', icon: '📺', model: 'telewizor.glb', height: 860 },
  { id: 'telewizor-75', labelKey: 'dec.telewizor75', icon: '📺', model: 'telewizor.glb', height: 960 },
  { id: 'mikrofalowka', labelKey: 'dec.mikrofalowka', icon: '♨️', model: 'mikrofalowka.glb', height: 300 },
  // Obrazy w ramie z passe-partout: 4 domyślne warianty graficzne + własne zdjęcie (panel właściwości).
  { id: 'obraz', labelKey: 'dec.obraz', icon: '🖼️', proc: 'painting', art: 'abstract', width: 600, height: 780, depth: 42, wallMount: true },
  { id: 'obraz-botanika', labelKey: 'dec.obrazBotanika', icon: '🖼️', proc: 'painting', art: 'botanical', width: 600, height: 780, depth: 42, wallMount: true },
  { id: 'obraz-geometryczny', labelKey: 'dec.obrazGeometryczny', icon: '🖼️', proc: 'painting', art: 'geometric', width: 600, height: 780, depth: 42, wallMount: true },
  { id: 'obraz-pejzaz', labelKey: 'dec.obrazPejzaz', icon: '🖼️', proc: 'painting', art: 'landscape', width: 600, height: 780, depth: 42, wallMount: true },
  { id: 'wazon', labelKey: 'dec.wazon', icon: '🏺', model: 'wazon.glb', height: 300, rot: { ry: 90 } },
  // Wazon z kwiatami: live = dotychczasowy model, render = bukiet w wazonie (Poly Pizza, CC-BY 3.0, Glen Faught).
  { id: 'wazon-kwiaty', labelKey: 'dec.wazonKwiaty', icon: '💐', model: 'wazon-kwiaty.glb', renderModel: 'wazon-kwiaty-render.glb', height: 480 },
  // Wystrój kuchni/salonu (GLB, Poly Pizza) — deska, pieczywo, ekspresy, kwiaty, owoce, butelka, czajnik, talerze, pieprz, słoik.
  { id: 'deska-do-krojenia', labelKey: 'dec.deskaDoKrojenia', icon: '🪵', model: 'deska-do-krojenia.glb', height: 34, width: 480, depth: 255 },
  { id: 'chleb', labelKey: 'dec.chleb', icon: '🍞', model: 'chleb.glb', height: 100, width: 110, depth: 240 },
  { id: 'ekspres-do-kawy', labelKey: 'dec.ekspresDoKawy', icon: '☕', model: 'ekspres-do-kawy.glb', height: 320, width: 340, depth: 290 },
  { id: 'ekspres-przelewowy', labelKey: 'dec.ekspresPrzelewowy', icon: '☕', model: 'ekspres-przelewowy.glb', height: 360, width: 190, depth: 320 },
  { id: 'kwiaty-w-wazonie', labelKey: 'dec.kwiatyWWazonie', icon: '💐', model: 'kwiaty-w-wazonie.glb', height: 420, width: 300, depth: 160 },
  { id: 'miska-z-owocami', labelKey: 'dec.miskaZOwocami', icon: '🍎', model: 'miska-z-owocami.glb', height: 180, width: 190, depth: 180 },
  { id: 'butelka-wina', labelKey: 'dec.butelkaWina', icon: '🍷', model: 'butelka-wina.glb', height: 310, width: 85, depth: 85 },
  { id: 'czajnik-tradycyjny', labelKey: 'dec.czajnikTradycyjny', icon: '🫖', model: 'czajnik-tradycyjny.glb', height: 230, width: 220, depth: 175 },
  { id: 'stos-talerzy', labelKey: 'dec.stosTalerzy', icon: '🍽️', model: 'stos-talerzy.glb', height: 100, width: 200, depth: 200 },
  { id: 'mlynek-do-pieprzu', labelKey: 'dec.mlynekDoPieprzu', icon: '🧂', model: 'mlynek-do-pieprzu.glb', height: 200, width: 60, depth: 60 },
  { id: 'sloik', labelKey: 'dec.sloik', icon: '🫙', model: 'sloik.glb', height: 160, width: 100, depth: 100 },
  { id: 'poduszki', labelKey: 'dec.poduszki', icon: '🛋️', model: 'poduszki.glb', height: 150 },
  { id: 'dywan', labelKey: 'dec.dywan', icon: '🧶', model: 'dywan.glb', flat: true, width: 1500 },
  { id: 'laptop', labelKey: 'dec.laptop', icon: '💻', model: 'laptop.glb', height: 200 },
  { id: 'ksiazka', labelKey: 'dec.ksiazka', icon: '📕', model: 'ksiazka.glb', height: 250 },
  { id: 'ksiazki', labelKey: 'dec.ksiazki', icon: '📚', model: 'ksiazki.glb', height: 180 },
  { id: 'lampka', labelKey: 'dec.lampka', icon: '💡', model: 'lampka.glb', height: 450 },
  { id: 'krzeslo-model', labelKey: 'dec.krzeslo', icon: '🪑', model: 'krzeslo-model.glb', height: 900 },
  { id: 'fotel-biurowy', labelKey: 'dec.fotelBiurowy', icon: '🪑', model: 'fotel-biurowy.glb', height: 900 },
  { id: 'lampa-sufitowa', labelKey: 'dec.lampaSufitowa', icon: '💡', model: 'lampa-sufitowa.glb', hanging: true, height: 450 },
  { id: 'kuchenka-indukcyjna', labelKey: 'dec.kuchenkaIndukcyjna', icon: '🍳', proc: 'cooktop', width: 600, height: 40, depth: 520 },
  { id: 'zlew', labelKey: 'dec.zlew', icon: '🚰', proc: 'sink', width: 560, height: 200, depth: 480 },
  { id: 'lodowka', labelKey: 'dec.lodowka', icon: '🧊', proc: 'fridge', width: 600, height: 1800, depth: 650 },
  { id: 'okap', labelKey: 'dec.okap', icon: '💨', proc: 'hood', width: 600, height: 950, depth: 520 },
  { id: 'okap-podszafkowy', labelKey: 'dec.okapPodszafkowy', icon: '💨', proc: 'hoodbuilt', width: 600, height: 160, depth: 460 },
  // Elektryka: gniazda i przełączniki (proceduralne, na ścianę)
  { id: 'gniazdko', labelKey: 'dec.gniazdko', icon: '🔌', proc: 'socket', cat: 'install', width: 80, height: 80, depth: 12 },
  { id: 'gniazdko-podwojne', labelKey: 'dec.gniazdko2', icon: '🔌', proc: 'socket2', cat: 'install', width: 160, height: 80, depth: 12 },
  { id: 'przelacznik', labelKey: 'dec.przelacznik', icon: '💡', proc: 'switch', cat: 'install', width: 80, height: 80, depth: 12 },
  { id: 'przelacznik-podwojny', labelKey: 'dec.przelacznik2', icon: '💡', proc: 'switch2', cat: 'install', width: 160, height: 80, depth: 12 },
  // Instalacje (S132): grzejniki płytowe i drabinkowy, rury grzewcze, kratki wentylacyjne.
  // Grzejniki i kratki montowane na ścianie (wallMount): wysokość z mountBottom (dół nad podłogą) / mountTop (góra pod sufitem).
  { id: 'grzejnik-600x1000', labelKey: 'dec.grzejnik600x1000', icon: '🌡️', proc: 'radiator', cat: 'install', keywords: 'kaloryfer grzejnik radiator', width: 1000, height: 600, depth: 100, wallMount: true, mountBottom: 150 },
  { id: 'grzejnik-500x800', labelKey: 'dec.grzejnik500x800', icon: '🌡️', proc: 'radiator', cat: 'install', keywords: 'kaloryfer grzejnik radiator', width: 800, height: 500, depth: 100, wallMount: true, mountBottom: 150 },
  { id: 'grzejnik-300x600', labelKey: 'dec.grzejnik300x600', icon: '🌡️', proc: 'radiator', cat: 'install', keywords: 'kaloryfer grzejnik radiator', width: 600, height: 300, depth: 100, wallMount: true, mountBottom: 150 },
  { id: 'grzejnik-600x1200', labelKey: 'dec.grzejnik600x1200', icon: '🌡️', proc: 'radiator', cat: 'install', keywords: 'kaloryfer grzejnik radiator', width: 1200, height: 600, depth: 100, wallMount: true, mountBottom: 150 },
  { id: 'grzejnik-drabinkowy', labelKey: 'dec.grzejnikDrabinkowy', icon: '🌡️', proc: 'radiator-ladder', cat: 'install', keywords: 'kaloryfer drabinkowy lazienkowy towel radiator ladder', width: 500, height: 1200, depth: 60, wallMount: true, mountBottom: 150 },
  { id: 'rury-grzejnik', labelKey: 'dec.ruryGrzejnik', icon: '🚰', proc: 'heating-pipes', cat: 'install', keywords: 'rury rura grzewcza heating pipe radiator pipes', width: 120, height: 300, depth: 70, wallMount: true, mountBottom: 0, wallGap: 4 },
  { id: 'rury-pion', labelKey: 'dec.ruryPion', icon: '🚰', proc: 'heating-riser', cat: 'install', keywords: 'rury rura grzewcza pion riser heating pipe pipes', width: 100, height: 2000, depth: 40, wallMount: true, mountBottom: 0, wallGap: 2 },
  { id: 'rury-poziom', labelKey: 'dec.ruryPoziom', icon: '🚰', proc: 'heating-pipes-horizontal', cat: 'install', keywords: 'rury rura grzewcza pozioma heating pipe pipes horizontal', width: 1000, height: 36, depth: 70 },
  { id: 'kratka-wentylacyjna', labelKey: 'dec.kratkaWentylacyjna', icon: '💨', proc: 'vent-grille', cat: 'install', keywords: 'kratka wentylacyjna wentylacja grille vent ventilation', width: 140, height: 200, depth: 24, wallMount: true, mountTop: 200, wallGap: -8 },
  { id: 'kratka-sufitowa', labelKey: 'dec.kratkaSufitowa', icon: '💨', proc: 'vent-ceiling', cat: 'install', keywords: 'kratka wentylacyjna sufitowa okragla wentylacja vent ceiling grille', width: 150, height: 34, depth: 150, hanging: true },
  // Tapicerowane: sofy i fotele
  { id: 'sofa-3', labelKey: 'dec.sofa3', icon: '🛋️', proc: 'sofa3', width: 2200, height: 850, depth: 950 },
  { id: 'sofa-2', labelKey: 'dec.sofa2', icon: '🛋️', proc: 'sofa2', width: 1700, height: 850, depth: 950 },
  { id: 'fotel', labelKey: 'dec.fotel', icon: '🛋️', proc: 'armchair', width: 900, height: 850, depth: 900 },
  // Kot siedzący (GLB, elkiotbear / Poly Pizza, CC-BY 3.0) — zamiast poprzedniej proceduralnej figurki.
  { id: 'kot', labelKey: 'dec.kot', icon: '🐈', model: 'kot.glb', height: 420, width: 560, depth: 340 },
  // Fotel gamingowy (GLB, Vladimir Ilic „That Expensive Chair” / Poly Pizza, CC-BY 3.0)
  { id: 'fotel-gamingowy', labelKey: 'dec.fotelGamingowy', icon: '🎮', model: 'fotel-gamingowy.glb', height: 1000, width: 700, depth: 920, rot: { ry: 180 } },
  { id: 'drukarka', labelKey: 'dec.drukarka', icon: '🖨️', proc: 'printer', width: 420, height: 280, depth: 380 },
  { id: 'piekarnik', labelKey: 'dec.piekarnik', icon: '🔥', proc: 'oven', width: 595, height: 595, depth: 560 },
  { id: 'zmywarka', labelKey: 'dec.dishwasher', icon: '🍽️', proc: 'dishwasher', width: 600, height: 820, depth: 560 },
  { id: 'mikrofala', labelKey: 'dec.microwave', icon: '♨️', proc: 'microwave', width: 490, height: 290, depth: 380 },
  { id: 'lodowka-do-zabudowy', labelKey: 'dec.fridgebuilt', icon: '🧊', proc: 'fridgebuilt', width: 540, height: 1770, depth: 560 },
  // Detale kuchni i łazienki: bateria, czajnik, toster, fartuch / płytki ścienne, uchwyt ścienny (hak)
  // Baterie (S133): typ i kolor wybierane w panelu właściwości (katalog: element-catalog.js).
  { id: 'bateria', labelKey: 'dec.bateria', icon: '🚰', proc: 'faucet', faucetType: 'high-arc', faucetMount: 'deck', keywords: 'kran bateria kuchenna zlew faucet tap mixer', width: 180, height: 360, depth: 220 },
  // Bateria ścienna (podtynkowa) + deszczownica — montaż na ścianie (wallMount), typ z katalogu.
  { id: 'bateria-scienna', labelKey: 'dec.bateriaScienna', icon: '🚿', proc: 'faucet', faucetType: 'wall-mounted', faucetMount: 'wall', keywords: 'kran bateria scienna podtynkowa deszczownica prysznic wall mounted faucet tap mixer shower', width: 220, height: 160, depth: 200, wallMount: true, mountBottom: 1000, wallGap: 0 },
  { id: 'czajnik', labelKey: 'dec.czajnik', icon: '🫖', proc: 'kettle', width: 200, height: 260, depth: 200 },
  { id: 'toster', labelKey: 'dec.toster', icon: '🍞', proc: 'toaster', width: 280, height: 190, depth: 170 },
  { id: 'fartuch', labelKey: 'dec.fartuch', icon: '🧱', proc: 'backsplash', width: 600, height: 600, depth: 20 },
  { id: 'uchwyt-scienny', labelKey: 'dec.uchwytScienny', icon: '🪝', proc: 'hookrail', width: 450, height: 110, depth: 60 },
  // Łazienka
  { id: 'wc', labelKey: 'dec.wc', icon: '🚽', proc: 'toilet', width: 400, height: 800, depth: 650 },
  { id: 'pralka', labelKey: 'dec.pralka', icon: '🧺', proc: 'washer', width: 600, height: 850, depth: 600 },
  { id: 'lustro', labelKey: 'dec.lustro', icon: '🪞', proc: 'mirror', width: 600, height: 800, depth: 24 },
  { id: 'prysznic', labelKey: 'dec.prysznic', icon: '🚿', proc: 'shower', width: 900, height: 2100, depth: 900 },
  // Wolnostojąca wanna owalna (akryl) z baterią podłogową i deszczownicą; wanna 1700×750, krawędź na 580 mm.
  { id: 'wanna', labelKey: 'dec.wanna', icon: '🛁', proc: 'bathtub', width: 1700, height: 580, depth: 750 },
  // Mozaika szklana na ścianę (panel z drobnych płytek, akcent w strefie wanny).
  { id: 'mozaika', labelKey: 'dec.mozaika', icon: '🔷', proc: 'mosaic', width: 1200, height: 1200, depth: 16 },
  // Kosmetyki łazienkowe na blat: mydło na mydelniczce, butelki, dozownik z pompką, słoiczek.
  { id: 'kosmetyki', labelKey: 'dec.kosmetyki', icon: '🧴', proc: 'cosmetics', width: 260, height: 200, depth: 120 },
  // Garaż / warsztat
  { id: 'wiertarka', labelKey: 'dec.wiertarka', icon: '🛠️', proc: 'drill', width: 260, height: 240, depth: 90 },
  { id: 'skrzynka', labelKey: 'dec.skrzynka', icon: '🧰', proc: 'toolbox', width: 500, height: 260, depth: 240 },
  { id: 'kontener', labelKey: 'dec.kontener', icon: '🛠️', proc: 'toolcart', width: 430, height: 760, depth: 520 },
  { id: 'tablica-narzedzi', labelKey: 'dec.tablica', icon: '🔧', proc: 'toolboard', width: 1200, height: 800, depth: 30 },
  // Stojak na opony z 4 oponami — rama w kolorze mebla (m-grey18, jak regał w garażu)
  { id: 'stojak-na-opony', labelKey: 'dec.tireRack', icon: '🛞', proc: 'tire-rack', width: 700, height: 950, depth: 600, materialId: 'm-grey18' },
  // Podłoga / elektronika
  { id: 'dywanik', labelKey: 'dec.dywanik', icon: '🚪', proc: 'doormat', width: 700, height: 20, depth: 450 },
  // Bieżnik / obrusik na blat (różowa tkanina z frędzlami na krótszych krawędziach)
  { id: 'bieznik', labelKey: 'dec.bieznik', icon: '🧵', proc: 'runner', width: 1200, height: 8, depth: 600 },
  { id: 'monitor', labelKey: 'dec.monitor', icon: '🖥️', proc: 'monitor', width: 800, height: 520, depth: 230 },
  { id: 'klawiatura', labelKey: 'dec.klawiatura', icon: '⌨️', proc: 'keyboard', width: 440, height: 22, depth: 140 },
  { id: 'myszka', labelKey: 'dec.myszka', icon: '🖱️', proc: 'mouse', width: 70, height: 32, depth: 105 },
  // Okna: osłony wewnętrzne
  { id: 'roleta', labelKey: 'dec.roleta', icon: '🪟', proc: 'roller', width: 1200, height: 800, depth: 70 },
  { id: 'zaluzje', labelKey: 'dec.zaluzje', icon: '🪟', proc: 'blinds', width: 1200, height: 800, depth: 60 },
  // Zasłony: dwie połówki z fałdami, spięte w dolnej części (tieback), karnisz + kółka; kolory w panelu właściwości.
  { id: 'zaslony', labelKey: 'dec.zaslony', icon: '🪟', proc: 'curtains', color: 'linen', width: 2000, height: 2400, depth: 160 },
  { id: 'szczotka-wc', labelKey: 'dec.szczotkaWc', icon: '🧹', proc: 'wcbrush', width: 130, height: 420, depth: 130 },
  { id: 'wieszak-reczniki', labelKey: 'dec.wieszakReczniki', icon: '🛁', proc: 'towel-rail', width: 600, height: 650, depth: 110 },
  { id: 'kosz-na-smieci', labelKey: 'dec.koszSmieci', icon: '🗑️', proc: 'waste-bin', width: 320, height: 420, depth: 320 },
  // Łazienka / kuchnia
  { id: 'talerze', labelKey: 'dec.talerze', icon: '🍽️', proc: 'plates', width: 260, height: 110, depth: 260 },
  { id: 'stojak-noze', labelKey: 'dec.stojakNoze', icon: '🔪', proc: 'knifeblock', width: 130, height: 240, depth: 100 },
  // Meble / pranie
  { id: 'krzeslo-jadalniane', labelKey: 'dec.krzesloJadalniane', icon: '🪑', proc: 'chair', width: 460, height: 900, depth: 520 },
  // Stół jadalniany (proceduralny: blat 38 mm, rama, 4 nogi; ciepły dąb) — 1400 × 760 × 800 mm
  { id: 'stol-jadalniany', labelKey: 'dec.stolJadalniany', icon: '🍽️', proc: 'table', width: 1400, height: 760, depth: 800 },
  { id: 'kosz-na-pranie', labelKey: 'dec.koszPranie', icon: '🧺', proc: 'laundry-basket', width: 420, height: 600, depth: 420 },
  { id: 'suszarka', labelKey: 'dec.suszarka', icon: '👕', proc: 'drying-rack', width: 1000, height: 1100, depth: 620 },
  { id: 'suszarka-bebnowa', labelKey: 'dec.suszarkaBebnowa', icon: '🌀', proc: 'dryer', width: 600, height: 850, depth: 600 },
  // Deska do prasowania (złożona, stoi pod ścianą)
  { id: 'deska-do-prasowania', labelKey: 'dec.ironingBoard', icon: '🧺', proc: 'ironing-board', width: 360, height: 1450, depth: 140 },
  // Pokój dziecięcy: zabawki na podłodze, tablica dla dzieci na ścianie, przewijak na komodzie
  { id: 'zabawki', labelKey: 'dec.zabawki', icon: '🧸', proc: 'toys', width: 700, height: 320, depth: 500 },
  { id: 'tablica-dziecieca', labelKey: 'dec.tablicaDziecieca', icon: '🪧', proc: 'kidsboard', width: 900, height: 700, depth: 80 },
  { id: 'przewijak', labelKey: 'dec.przewijak', icon: '🧷', proc: 'changingpad', width: 700, height: 80, depth: 420 },
  // Lampy sufitowe (proceduralne, wiszące — montaż pod sufitem)
  { id: 'plafon', labelKey: 'dec.plafon', icon: '💡', proc: 'ceiling-plafond', hanging: true, width: 420, height: 130, depth: 420 },
  { id: 'zyrandol', labelKey: 'dec.zyrandol', icon: '🕯️', proc: 'ceiling-chandelier', hanging: true, width: 640, height: 560, depth: 640 },
  { id: 'lampa-wiszaca', labelKey: 'dec.lampaWiszaca', icon: '💡', proc: 'ceiling-pendant', hanging: true, width: 320, height: 700, depth: 320 }
];

// Lampy (dekoracje świateł): kliknięcie włącza/wyłącza światło (el.lightOn === false → zgaszone).
export const LAMP_MODELS = ['lampka.glb', 'lampa-sufitowa.glb'];
export const LAMP_PROCS = ['ceiling-plafond', 'ceiling-chandelier', 'ceiling-pendant'];
export function isLampElement(el) {
  if (!el) return false;
  if (el.type === 'model' && LAMP_MODELS.indexOf(el.model) >= 0) return true;
  if (el.type === 'appliance' && LAMP_PROCS.indexOf(el.appliance) >= 0) return true;
  return false;
}

// Zasłony (dekoracja świetlna? nie — tekstylna): kliknięcie rozsuwa/zasuwa połówki (el.curtainOpen).
export function isCurtainElement(el) {
  return !!(el && el.type === 'appliance' && el.appliance === 'curtains');
}

export function decorationById(id) { return DECORATIONS.find((d) => d.id === id) || null; }

// ───────────────────────── Wyszukiwanie dekoracji (S125) ─────────────────────────
// Normalizacja: małe litery, bez polskich znaków diakrytycznych (ł -> l), trim.
export function normalizeDecorationSearch(s) {
  return String(s == null ? '' : s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0142/g, 'l')
    .trim();
}

// Tekst do wyszukiwania: nazwa PL, nazwa EN i id dekoracji.
export function decorationSearchText(dec) {
  if (!dec) return '';
  return normalizeDecorationSearch([dec.id, dec.keywords, tIn(dec.labelKey, 'pl'), tIn(dec.labelKey, 'en')].filter(Boolean).join(' '));
}

// Filtruje listę dekoracji po nazwie (PL/EN) i id; puste zapytanie = wszystkie.
export function filterDecorations(query, list) {
  const items = Array.isArray(list) ? list : DECORATIONS;
  const q = normalizeDecorationSearch(query);
  if (!q) return items.slice();
  const tokens = q.split(/\s+/).filter(Boolean);
  return items.filter((dec) => {
    const hay = decorationSearchText(dec);
    return tokens.every((tok) => hay.indexOf(tok) >= 0);
  });
}

// Kategorie dekoracji (S132): 'install' = instalacje (elektryka, grzejniki, rury grzewcze, kratki wentylacyjne).
export const DECORATION_CATS = ['install'];
export function decorationCategory(dec) { return (dec && dec.cat) || ''; }
export function categoryDecorationList(cat) {
  if (!cat) return null;
  return DECORATIONS.filter((d) => d.cat === cat);
}

// Renderowanie kafli dekoracji w podany grid (DOM wstrzykiwany — testowalne bez przeglądarki).
export function renderDecorationCards(doc, grid, opts) {
  const o = opts || {};
  if (!doc || !grid) return [];
  const t = o.t || ((key) => tIn(key, 'pl'));
  const base = o.cat ? categoryDecorationList(o.cat) : o.list;
  const items = filterDecorations(o.query, base);
  grid.innerHTML = '';
  items.forEach((dec) => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'tpl-card';
    if (!b.dataset) b.dataset = {};
    b.dataset.decoration = dec.id;
    const icon = doc.createElement('span');
    icon.className = 'tpl-icon';
    const img = doc.createElement('img');
    img.src = 'icons/' + dec.id + '.png';
    img.alt = '';
    img.onerror = () => { icon.textContent = dec.icon || '🪑'; img.remove(); };
    icon.appendChild(img);
    const label = doc.createElement('span');
    label.textContent = t(dec.labelKey);
    b.appendChild(icon);
    b.appendChild(label);
    b.onclick = () => { if (o.onPick) o.onPick(dec.id); };
    grid.appendChild(b);
  });
  return items;
}
// Modele GLB do wczytania: wariant live zawsze; z includeRender także warianty render (do trybu Foto/raytrace/eksportu).
export function modelFilenames(includeRender) {
  const out = [];
  DECORATIONS.forEach((d) => {
    if (d.proc || !d.model) return;
    if (out.indexOf(d.model) < 0) out.push(d.model);
    if (includeRender && d.renderModel && out.indexOf(d.renderModel) < 0) out.push(d.renderModel);
  });
  return out;
}
// Wszystkie pliki wariantów render (do wczytania przy wejściu w tryb Foto/raytrace lub eksport).
export function renderModelFilenames() {
  const out = [];
  DECORATIONS.forEach((d) => { if (!d.proc && d.renderModel && out.indexOf(d.renderModel) < 0) out.push(d.renderModel); });
  return out;
}
// Wariant render dla pliku modelu live (np. 'kwiatek.glb' -> 'kwiatek-render.glb'); null gdy brak.
export function renderModelFor(modelFilename) {
  const d = DECORATIONS.find((x) => !x.proc && x.model === modelFilename && x.renderModel);
  return d ? d.renderModel : null;
}
// Wybór pliku modelu dekoracji: wantRender && renderModel ? renderModel : model.
export function resolveModel(decOrId, wantRender) {
  const d = typeof decOrId === 'string' ? decorationById(decOrId) : decOrId;
  if (!d || !d.model) return null;
  return (wantRender && d.renderModel) ? d.renderModel : d.model;
}

export function spawnX() {
  let maxX = 0;
  store.state.elements.forEach((e) => {
    if (!e.transform) return;
    const hw = (e.width || 200) / 2;
    if ((e.transform.x || 0) + hw > maxX) maxX = (e.transform.x || 0) + hw;
  });
  return maxX + 150;
}

// ───────────────────────── Obrazy na ścianie (wieszanie) ─────────────────────────
// Grubość ściany pokoju w scene.js (th = 20 mm). Obraz wisi przodem do pomieszczenia,
// tyłem ~12 mm od lica ściany, środek na wysokości ~1500 mm (typowy poziom oczu).
export const WALL_T = 20;
export const PAINTING_WALL_GAP = 12;
export const PAINTING_HANG_CENTER_Y = 1500;
export const WALL_KEYS = ['back', 'front', 'left', 'right'];
// Marginesy przy wieszaniu: od krawędzi ściany (narożnika) i od otworu (okna/drzwi) — min. 100 mm.
export const WALL_HANG_EDGE_MARGIN = 100;
export const WALL_HANG_OPENING_MARGIN = 100;

// Domyślna wysokość środka dekoracji wiszącej na ścianie (S132):
// mountBottom = dół nad podłogą, mountTop = góra pod sufitem; bez nich 1500 mm jak obrazy.
export function decorationMountCenterY(dec, room) {
  const h = Math.max(0, Number(dec && dec.height) || 0);
  const rh = Math.max(400, Number(room && room.height) || 2500);
  if (dec && dec.mountTop != null) return Math.max(h / 2, rh - Math.max(0, Number(dec.mountTop) || 0) - h / 2);
  if (dec && dec.mountBottom != null) return Math.max(0, Number(dec.mountBottom) || 0) + h / 2;
  return PAINTING_HANG_CENTER_Y;
}

function validWall(wall) { return WALL_KEYS.indexOf(wall) >= 0 ? wall : 'back'; }
function roomDims(room) {
  const r = room || {};
  return { W: Math.max(400, Number(r.width) || 3000), D: Math.max(400, Number(r.depth) || 4000) };
}

// Poza obrazu na ścianie: `along` = odległość środka od środka ściany (mm, wzdłuż ściany).
// Zwraca pozycję originu elementu (dół obrazu na y; obraz ma geometrię 0..H) i obrót ry.
export function paintingPoseOnWall(room, wall, along, opts) {
  const o = opts || {};
  const { W, D } = roomDims(room);
  const th = WALL_T;
  const pw = Math.max(100, Number(o.width) || 600);
  const ph = Math.max(100, Number(o.height) || 780);
  const pd = Math.max(24, Number(o.depth) || 42);
  const centerY = Number(o.centerY) > 0 ? Number(o.centerY) : PAINTING_HANG_CENTER_Y;
  const rawGap = o.gap != null ? Number(o.gap) : (o.wallGap != null ? Number(o.wallGap) : PAINTING_WALL_GAP);
  const gap = Number.isFinite(rawGap) ? Math.max(-30, Math.min(60, rawGap)) : PAINTING_WALL_GAP;
  const key = validWall(wall);
  const alongLen = (key === 'left' || key === 'right') ? D : W;
  const maxU = Math.max(0, alongLen / 2 - th - pw / 2 - WALL_HANG_EDGE_MARGIN);
  const u = Math.max(-maxU, Math.min(maxU, Number(along) || 0));
  const faceZ = D / 2 - th, faceX = W / 2 - th;
  let x, z, ry;
  if (key === 'back') { x = u; z = -faceZ + gap + pd / 2; ry = 0; }
  else if (key === 'front') { x = u; z = faceZ - gap - pd / 2; ry = Math.PI; }
  else if (key === 'left') { x = -faceX + gap + pd / 2; z = u; ry = Math.PI / 2; }
  else { x = faceX - gap - pd / 2; z = u; ry = -Math.PI / 2; }
  return { x, y: centerY - ph / 2, z, ry, centerY, wall: key, along: u, gap };
}

// Pozycja renderowania elementu wiszącego na ścianie (el.wallHung = 'back'|'front'|'left'|'right').
// Współrzędna wzdłuż ściany i wysokość pochodzą z el.transform (można je przeciągać / wpisać),
// odległość od ściany i obrót są zawsze wyrównane do ściany — obraz nie odjeżdża w głąb pokoju.
export function snapWallHang(el, room) {
  if (!el || !el.wallHung || !el.transform) return null;
  const { W, D } = roomDims(room);
  const th = WALL_T;
  const key = validWall(el.wallHung);
  const pw = Math.max(100, Number(el.width) || 600);
  const ph = Math.max(100, Number(el.height) || 780);
  const pd = Math.max(24, Number(el.depth) || 42);
  const rawGap = el.wallGap != null ? Number(el.wallGap) : PAINTING_WALL_GAP;
  const gap = Number.isFinite(rawGap) ? Math.max(-30, Math.min(60, rawGap)) : PAINTING_WALL_GAP;
  const faceZ = D / 2 - th, faceX = W / 2 - th;
  let x = Number(el.transform.x) || 0, z = Number(el.transform.z) || 0;
  // Wysokość zawieszenia (środek) trzymana osobno — auto-wysokość przy przeciąganiu w XZ (S117)
  // nie ściąga obrazu z wysokości; transform.y jest z nią synchronizowane w scene.js.
  const y = Number(el.hangCenterY) > 0 ? Number(el.hangCenterY) - ph / 2 : (Number(el.transform.y) || 0);
  let ry;
  if (key === 'back' || key === 'front') {
    const maxU = Math.max(0, W / 2 - th - pw / 2 - WALL_HANG_EDGE_MARGIN);
    x = Math.max(-maxU, Math.min(maxU, x));
    z = key === 'back' ? -faceZ + gap + pd / 2 : faceZ - gap - pd / 2;
    ry = key === 'back' ? 0 : Math.PI;
  } else {
    const maxU = Math.max(0, D / 2 - th - pw / 2 - WALL_HANG_EDGE_MARGIN);
    z = Math.max(-maxU, Math.min(maxU, z));
    x = key === 'left' ? -faceX + gap + pd / 2 : faceX - gap - pd / 2;
    ry = key === 'left' ? Math.PI / 2 : -Math.PI / 2;
  }
  return { x, y, z, ry, wall: key };
}

// Najbliższa ściana dla punktu (x, z) — do przycisku „Powieś na ścianie”.
export function nearestWallForPoint(room, x, z) {
  const { W, D } = roomDims(room);
  const th = WALL_T;
  const px = Number(x) || 0, pz = Number(z) || 0;
  const cands = [
    { wall: 'back', d: Math.abs(pz - (-(D / 2 - th))), along: px },
    { wall: 'front', d: Math.abs(pz - (D / 2 - th)), along: px },
    { wall: 'left', d: Math.abs(px - (-(W / 2 - th))), along: pz },
    { wall: 'right', d: Math.abs(px - (W / 2 - th)), along: pz }
  ].sort((a, b) => a.d - b.d);
  return { wall: cands[0].wall, along: cands[0].along };
}

// ───────────────────────── Otwory na ścianach a dekoracje wiszące ─────────────────────────
// Wymiary otworu w układzie ściany: c = środek wzdłuż ściany (0 = środek ściany), halfW = połowa szerokości,
// y0..y1 = zakres wysokości. Okno bierze wymiary z windowDims (z nadpisaniami o.w/o.h/o.sill), jak w DRC.
const DOOR_W = 900, DOOR_H = 2000, GARAGE_W = 2600, GARAGE_H = 2200;

function wallAlongLen(room, wall) {
  const { W, D } = roomDims(room);
  return (wall === 'left' || wall === 'right') ? D : W;
}

export function wallOpeningRect(room, o) {
  if (!o || o.type === 'roof') return null;
  const wall = validWall(o.wall);
  const len = wallAlongLen(room, wall);
  const wd = o.type === 'window' ? windowDims(o) : null;
  const width = Number(o.w) > 0 ? Number(o.w) : (o.type === 'garage' ? GARAGE_W : (wd ? wd.w : DOOR_W));
  const c = ((Number(o.pos) > 0 ? Number(o.pos) : 0.5) - 0.5) * len;
  const y0 = wd ? wd.sill : 0;
  const y1 = wd ? (wd.sill + wd.h) : (o.type === 'garage' ? GARAGE_H : DOOR_H);
  return { wall, c, halfW: Math.max(0, width) / 2, y0, y1, type: o.type, opening: o };
}

// Prostokąt dekoracji wiszącej na ścianie (el.wallHung) w układzie ściany: środek wzdłuż ściany, połowa szerokości, y0..y1.
export function wallHangRect(el, room) {
  const s = snapWallHang(el, room);
  if (!s) return null;
  const pw = Math.max(100, Number(el.width) || 600);
  const ph = Math.max(100, Number(el.height) || 780);
  const along = (s.wall === 'left' || s.wall === 'right') ? s.z : s.x;
  return { wall: s.wall, c: along, halfW: pw / 2, y0: s.y, y1: s.y + ph };
}

// Wysokość sufitu (Y) w punkcie x (środek pokoju = 0) przy skosie — jak ceilTop w scene.js.
export function wallCeilingAt(room, x, slope, slopeAngle) {
  const { W } = roomDims(room);
  const hh = Math.max(400, Number(room && room.height) || 2500);
  const drop = Math.min(Number(slope) || 0, hh - 200);
  if (drop <= 0) return hh;
  const ang = Math.max(5, Math.min(85, Number(slopeAngle) || 40)) * Math.PI / 180;
  const run = drop / Math.tan(ang);
  if (run >= W) return hh - (drop * (x + W / 2)) / W;
  if (x <= W / 2 - run) return hh;
  return hh - (drop * (x - (W / 2 - run))) / run;
}

// Kolizje dekoracji wiszącej (el.wallHung) z otworami w tej samej ścianie oraz ze skosem dachu
// (okna dachowe leżą w połaci — obraz nie może wyjść ponad linię ściany/skosu).
// Zwraca listę: { type: 'window'|'door'|'garage'|'slope', opening, overlapU, overlapY }.
export function wallHangOpeningConflicts(room, el, openings, opts) {
  const r = wallHangRect(el, room);
  if (!r) return [];
  const o = opts || {};
  const out = [];
  (openings || []).forEach((op) => {
    const or = wallOpeningRect(room, op);
    if (!or || or.wall !== r.wall) return;
    const ovU = Math.min(r.c + r.halfW, or.c + or.halfW) - Math.max(r.c - r.halfW, or.c - or.halfW);
    const ovY = Math.min(r.y1, or.y1) - Math.max(r.y0, or.y0);
    if (ovU > 2 && ovY > 2) out.push({ type: op.type, opening: op, overlapU: ovU, overlapY: ovY });
  });
  const { W } = roomDims(room);
  const hh = Math.max(400, Number(room && room.height) || 2500);
  const drop = Math.min(Number(o.slope) || 0, hh - 200);
  if (drop > 0) {
    let topMin;
    if (r.wall === 'left' || r.wall === 'right') {
      const fx = r.wall === 'left' ? -(W / 2 - WALL_T) : (W / 2 - WALL_T);
      topMin = wallCeilingAt(room, fx, o.slope, o.slopeAngle);
    } else {
      const xmin = Math.max(-W / 2, r.c - r.halfW);
      const xmax = Math.min(W / 2, r.c + r.halfW);
      if (xmax < xmin) return out;
      topMin = Math.min(wallCeilingAt(room, xmax, o.slope, o.slopeAngle), wallCeilingAt(room, xmin, o.slope, o.slopeAngle));
    }
    if (r.y1 > topMin + 1) out.push({ type: 'slope', opening: null, overlapU: 0, overlapY: r.y1 - topMin });
  }
  return out;
}

// Zablokowany przedział środków (wzdłuż ściany) przez skos: [lo, hi] albo null.
function slopeBlockedInterval(room, wall, halfW, y1, slope, slopeAngle) {
  const { W } = roomDims(room);
  const hh = Math.max(400, Number(room && room.height) || 2500);
  const drop = Math.min(Number(slope) || 0, hh - 200);
  if (drop <= 0) return null;
  if (y1 >= hh - 1) return [-Infinity, Infinity];
  const ang = Math.max(5, Math.min(85, Number(slopeAngle) || 40)) * Math.PI / 180;
  const run = drop / Math.tan(ang);
  if (wall === 'right') {
    const top = wallCeilingAt(room, W / 2 - WALL_T, slope, slopeAngle);
    return y1 > top + 1 ? [-Infinity, Infinity] : null;
  }
  if (wall !== 'front' && wall !== 'back') return null;
  const xt = run >= W ? (-W / 2 + (W * (hh - y1)) / drop) : ((W / 2 - run) + (run * (hh - y1)) / drop);
  if (xt >= W / 2) return null;
  return [xt - halfW, Infinity];
}

// Najbliższy wolny środek wzdłuż ściany w [lo, hi] poza zablokowanymi przedziałami (null gdy brak miejsca).
function nearestFreeAlong(desired, lo, hi, blocked) {
  if (hi < lo - 0.01) return null;
  const iv = [];
  (blocked || []).forEach((b) => {
    const a = Math.min(b[0], b[1]), c = Math.max(b[0], b[1]);
    const A = Math.max(lo, a), B = Math.min(hi, c);
    if (B > A) iv.push([A, B]);
  });
  iv.sort((p, q) => p[0] - q[0]);
  const merged = [];
  iv.forEach(([a, b]) => {
    if (merged.length && a <= merged[merged.length - 1][1] + 0.01) merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], b);
    else merged.push([a, b]);
  });
  const gaps = [];
  let cur = lo;
  merged.forEach(([a, b]) => { if (a > cur + 0.01) gaps.push([cur, a]); cur = Math.max(cur, b); });
  if (cur < hi - 0.01) gaps.push([cur, hi]);
  if (!merged.length) gaps.push([lo, hi]);
  if (!gaps.length) return null;
  const d = Math.max(lo, Math.min(hi, desired));
  let best = null;
  gaps.forEach(([a, b]) => {
    const v = Math.max(a, Math.min(b, d));
    if (best == null || Math.abs(v - d) < Math.abs(best - d) - 1e-9) best = v;
  });
  return best;
}

function wallDistance(room, wall, x, z) {
  const { W, D } = roomDims(room);
  const faceZ = D / 2 - WALL_T, faceX = W / 2 - WALL_T;
  if (wall === 'back') return Math.abs(z + faceZ);
  if (wall === 'front') return Math.abs(z - faceZ);
  if (wall === 'left') return Math.abs(x + faceX);
  return Math.abs(x - faceX);
}

// Najlepsze miejsce na obraz: żądana ściana i pozycja, a gdy tam stoi (lub wisi) okno/drzwi — przesunięcie
// wzdłuż ściany na najbliższe wolne pole (margines od otworu i krawędzi ≥ 100 mm); gdy na tej ścianie
// nie ma miejsca, najbliższa inna ściana z wolnym polem. Wysokość pozostaje centerY (domyślnie 1500).
export function freeWallHangSlot(room, wall, along, opts, openings) {
  const o = opts || {};
  const pw = Math.max(100, Number(o.width) || 600);
  const ph = Math.max(100, Number(o.height) || 780);
  const centerY = Number(o.centerY) > 0 ? Number(o.centerY) : PAINTING_HANG_CENTER_Y;
  const marginU = o.openingMargin != null ? Math.max(0, Number(o.openingMargin)) : WALL_HANG_OPENING_MARGIN;
  const edge = o.edgeMargin != null ? Math.max(0, Number(o.edgeMargin)) : WALL_HANG_EDGE_MARGIN;
  const startWall = validWall(wall);
  const startAlong = Number(along) || 0;
  const ref = paintingPoseOnWall(room, startWall, startAlong, { width: pw, height: ph, depth: o.depth, centerY });
  const y0 = centerY - ph / 2, y1 = centerY + ph / 2;
  const startLen = wallAlongLen(room, startWall);
  const startMax = Math.max(0, startLen / 2 - WALL_T - pw / 2 - edge);
  const fallback = { wall: startWall, along: Math.max(-startMax, Math.min(startMax, startAlong)), moved: false };
  const others = WALL_KEYS.filter((k) => k !== startWall)
    .sort((a, b) => wallDistance(room, a, ref.x, ref.z) - wallDistance(room, b, ref.x, ref.z));
  for (const wk of [startWall].concat(others)) {
    const len = wallAlongLen(room, wk);
    const maxU = Math.max(0, len / 2 - WALL_T - pw / 2 - edge);
    const desired = wk === startWall ? startAlong : ((wk === 'left' || wk === 'right') ? ref.z : ref.x);
    const blocked = [];
    (openings || []).forEach((op) => {
      const or = wallOpeningRect(room, op);
      if (!or || or.wall !== wk) return;
      if (Math.min(y1, or.y1) - Math.max(y0, or.y0) <= 1) return; // otwór nie koliduje w pionie z obrazem
      blocked.push([or.c - or.halfW - pw / 2 - marginU, or.c + or.halfW + pw / 2 + marginU]);
    });
    const sl = slopeBlockedInterval(room, wk, pw / 2, y1, o.slope, o.slopeAngle);
    if (sl) blocked.push(sl);
    const free = nearestFreeAlong(desired, -maxU, maxU, blocked);
    if (free != null) return { wall: wk, along: free, moved: wk !== startWall || Math.abs(free - startAlong) > 0.5 };
  }
  return fallback;
}
