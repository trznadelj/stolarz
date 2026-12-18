import * as store from './store.js';

// Dekoracje: modele GLB (public/models/*.glb) zamiast paneli.
// height — docelowa wysokość (oś Y) w mm; flat — płaski obiekt skalowany szerokością (oś X).
export const DECORATIONS = [
  { id: 'kwiatek', labelKey: 'dec.kwiatek', icon: '🪴', model: 'kwiatek.glb', height: 450 },
  { id: 'donica', labelKey: 'dec.donica', icon: '🏺', model: 'donica.glb', height: 500 },
  { id: 'telewizor', labelKey: 'dec.telewizor', icon: '📺', model: 'telewizor.glb', height: 600 },
  { id: 'telewizor-32', labelKey: 'dec.telewizor32', icon: '📺', model: 'telewizor.glb', height: 440 },
  { id: 'telewizor-65', labelKey: 'dec.telewizor65', icon: '📺', model: 'telewizor.glb', height: 860 },
  { id: 'telewizor-75', labelKey: 'dec.telewizor75', icon: '📺', model: 'telewizor.glb', height: 960 },
  { id: 'mikrofalowka', labelKey: 'dec.mikrofalowka', icon: '♨️', model: 'mikrofalowka.glb', height: 300 },
  { id: 'obraz', labelKey: 'dec.obraz', icon: '🖼️', model: 'obraz.glb', height: 600, rot: { ry: -90 } },
  { id: 'wazon', labelKey: 'dec.wazon', icon: '🏺', model: 'wazon.glb', height: 300, rot: { ry: 90 } },
  { id: 'wazon-kwiaty', labelKey: 'dec.wazonKwiaty', icon: '💐', model: 'wazon-kwiaty.glb', height: 480 },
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
  { id: 'drukarka', labelKey: 'dec.drukarka', icon: '🖨️', proc: 'printer', width: 420, height: 280, depth: 380 },
  { id: 'piekarnik', labelKey: 'dec.piekarnik', icon: '🔥', proc: 'oven', width: 595, height: 595, depth: 560 },
  // Łazienka
  { id: 'wc', labelKey: 'dec.wc', icon: '🚽', proc: 'toilet', width: 400, height: 800, depth: 650 },
  { id: 'pralka', labelKey: 'dec.pralka', icon: '🧺', proc: 'washer', width: 600, height: 850, depth: 600 },
  { id: 'lustro', labelKey: 'dec.lustro', icon: '🪞', proc: 'mirror', width: 600, height: 800, depth: 24 },
  { id: 'prysznic', labelKey: 'dec.prysznic', icon: '🚿', proc: 'shower', width: 900, height: 2100, depth: 900 },
  // Garaż / warsztat
  { id: 'wiertarka', labelKey: 'dec.wiertarka', icon: '🛠️', proc: 'drill', width: 260, height: 240, depth: 90 },
  { id: 'skrzynka', labelKey: 'dec.skrzynka', icon: '🧰', proc: 'toolbox', width: 500, height: 260, depth: 240 },
  { id: 'kontener', labelKey: 'dec.kontener', icon: '🛠️', proc: 'toolcart', width: 430, height: 760, depth: 520 },
  { id: 'tablica-narzedzi', labelKey: 'dec.tablica', icon: '🔧', proc: 'toolboard', width: 1200, height: 800, depth: 30 },
  // Podłoga / elektronika
  { id: 'dywanik', labelKey: 'dec.dywanik', icon: '🚪', proc: 'doormat', width: 700, height: 20, depth: 450 },
  { id: 'monstera', labelKey: 'dec.monstera', icon: '🪴', proc: 'monstera', width: 650, height: 1400, depth: 650 },
  { id: 'monitor', labelKey: 'dec.monitor', icon: '🖥️', proc: 'monitor', width: 800, height: 520, depth: 230 },
  { id: 'klawiatura', labelKey: 'dec.klawiatura', icon: '⌨️', proc: 'keyboard', width: 440, height: 22, depth: 140 },
  { id: 'myszka', labelKey: 'dec.myszka', icon: '🖱️', proc: 'mouse', width: 70, height: 32, depth: 105 },
  // Okna: osłony wewnętrzne
  { id: 'roleta', labelKey: 'dec.roleta', icon: '🪟', proc: 'roller', width: 1200, height: 800, depth: 70 },
  { id: 'zaluzje', labelKey: 'dec.zaluzje', icon: '🪟', proc: 'blinds', width: 1200, height: 800, depth: 60 },
  { id: 'szczotka-wc', labelKey: 'dec.szczotkaWc', icon: '🧹', proc: 'wcbrush', width: 130, height: 420, depth: 130 },
  // Łazienka / kuchnia
  { id: 'talerze', labelKey: 'dec.talerze', icon: '🍽️', proc: 'plates', width: 260, height: 110, depth: 260 },
  { id: 'stojak-noze', labelKey: 'dec.stojakNoze', icon: '🔪', proc: 'knifeblock', width: 130, height: 240, depth: 100 }
];

export function decorationById(id) { return DECORATIONS.find((d) => d.id === id) || null; }
export function modelFilenames() { return DECORATIONS.filter((d) => !d.proc).map((d) => d.model); }

export function spawnX() {
  let maxX = 0;
  store.state.elements.forEach((e) => {
    if (!e.transform) return;
    const hw = (e.width || 200) / 2;
    if ((e.transform.x || 0) + hw > maxX) maxX = (e.transform.x || 0) + hw;
  });
  return maxX + 150;
}
