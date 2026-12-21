import * as store from './store.js';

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
  { id: 'obraz', labelKey: 'dec.obraz', icon: '🖼️', proc: 'painting', art: 'abstract', width: 600, height: 780, depth: 42 },
  { id: 'obraz-botanika', labelKey: 'dec.obrazBotanika', icon: '🖼️', proc: 'painting', art: 'botanical', width: 600, height: 780, depth: 42 },
  { id: 'obraz-geometryczny', labelKey: 'dec.obrazGeometryczny', icon: '🖼️', proc: 'painting', art: 'geometric', width: 600, height: 780, depth: 42 },
  { id: 'obraz-pejzaz', labelKey: 'dec.obrazPejzaz', icon: '🖼️', proc: 'painting', art: 'landscape', width: 600, height: 780, depth: 42 },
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
  { id: 'gniazdko', labelKey: 'dec.gniazdko', icon: '🔌', proc: 'socket', width: 80, height: 80, depth: 12 },
  { id: 'gniazdko-podwojne', labelKey: 'dec.gniazdko2', icon: '🔌', proc: 'socket2', width: 160, height: 80, depth: 12 },
  { id: 'przelacznik', labelKey: 'dec.przelacznik', icon: '💡', proc: 'switch', width: 80, height: 80, depth: 12 },
  { id: 'przelacznik-podwojny', labelKey: 'dec.przelacznik2', icon: '💡', proc: 'switch2', width: 160, height: 80, depth: 12 },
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
  { id: 'bateria', labelKey: 'dec.bateria', icon: '🚰', proc: 'faucet', width: 180, height: 320, depth: 220 },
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
