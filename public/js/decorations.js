import * as store from './store.js';

// Dekoracje: modele GLB (public/models/*.glb) zamiast paneli.
// height — docelowa wysokość (oś Y) w mm; flat — płaski obiekt skalowany szerokością (oś X).
export const DECORATIONS = [
  { id: 'kwiatek', labelKey: 'dec.kwiatek', icon: '🪴', model: 'kwiatek.glb', height: 450 },
  { id: 'donica', labelKey: 'dec.donica', icon: '🏺', model: 'donica.glb', height: 500 },
  { id: 'telewizor', labelKey: 'dec.telewizor', icon: '📺', model: 'telewizor.glb', height: 600 },
  { id: 'mikrofalowka', labelKey: 'dec.mikrofalowka', icon: '♨️', model: 'mikrofalowka.glb', height: 300 },
  { id: 'obraz', labelKey: 'dec.obraz', icon: '🖼️', model: 'obraz.glb', height: 600, rot: { ry: 90 } },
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
  { id: 'zlew', labelKey: 'dec.zlew', icon: '🚰', model: 'zlew.glb', height: 400 },
  { id: 'lodowka', labelKey: 'dec.lodowka', icon: '🧊', proc: 'fridge', width: 600, height: 1800, depth: 650 },
  { id: 'okap', labelKey: 'dec.okap', icon: '💨', proc: 'hood', width: 600, height: 950, depth: 520 }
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
