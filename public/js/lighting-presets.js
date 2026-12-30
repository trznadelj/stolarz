// S476: presety świateł scen demo (lista-realizacji E1) — ciepły key z okna 3000–3200 K, fill 0.3,
// cień kontaktowy (plama AO) pod zabudową. Moduł czysty (bez three) — testowalny w Node;
// scene.js (updateSun/updateDaylight) i contact-shadow.js korzystają z tych wartości.
//
// Preset per scena: SCENE_LIGHTING_PRESET (nazwy PL i EN przykładów) → id presetu.
// Domyślnie warmDay (kuchnie), pokoje mieszkalne — warmSoft (odrobinę mniej kontrastu, cieplejszy akcent).

export const LIGHTING_KEY_RANGE_K = Object.freeze({ min: 3000, max: 3200 });

export const LIGHTING_PRESETS = Object.freeze({
  warmDay: Object.freeze({
    id: 'warmDay',
    keyKelvin: 3100,     // ciepły key z okna (światła dzienne z otworów) — w zakresie 3000–3200 K
    fill: 0.3,           // wypełnienie (dirLight) — mniej płasko, formy mebli czytelne
    hemi: 0.27, ambient: 0.05,
    hemiSkyHex: 0xfff2e2, hemiGroundHex: 0x453d34,
    fillHex: 0xffedd8,
    exposure: 1.22,
    contactShadow: Object.freeze({ strength: 0.55, spread: 70, minArea: 36000, minHeight: 240 })
  }),
  warmSoft: Object.freeze({
    id: 'warmSoft',
    keyKelvin: 3150,
    fill: 0.3,
    hemi: 0.25, ambient: 0.06,
    hemiSkyHex: 0xfff3e6, hemiGroundHex: 0x4a4136,
    fillHex: 0xfff0dc,
    exposure: 1.18,
    contactShadow: Object.freeze({ strength: 0.6, spread: 80, minArea: 36000, minHeight: 240 })
  }),
  // S656: neutralny dzień (kuchnia-ref-01) — chłodniejsza biel, mniej ciepłego fill, słabszy cień kontaktowy
  dayKitchen: Object.freeze({
    id: 'dayKitchen',
    keyKelvin: 3200,
    fill: 0.3,
    hemi: 0.36, ambient: 0.09,
    hemiSkyHex: 0xfff8f1, hemiGroundHex: 0x5e5a54,
    fillHex: 0xfff6ee,
    exposure: 1.10,
    contactShadow: Object.freeze({ strength: 0.4, spread: 70, minArea: 36000, minHeight: 240 })
  })
});

export const DEFAULT_LIGHTING_PRESET = 'warmDay';

// Kuchnie (WOW, 10 referencyjnych, U, szałwiowa, demo Kuchnia/Kuchnia z wyspą) → warmDay;
// pokoje i przestrzenie dzienne → warmSoft. Nazwy PL + EN (store.state.name jest zlokalizowane).
export const SCENE_LIGHTING_PRESET = Object.freeze({
  'Kuchnia WOW (2026)': 'warmDay', 'WOW kitchen (2026)': 'warmDay',
  'Kuchnia w U (3 ściany)': 'warmDay', 'U-shaped kitchen (3 walls)': 'warmDay',
  'Kuchnia szałwiowa (U)': 'warmDay', 'Sage U-kitchen': 'warmDay',
  'Biały minimalizm z wyspą': 'dayKitchen', 'White minimalism with island': 'dayKitchen',
  'Oliwka z mosiądzem': 'warmDay', 'Olive with brass': 'warmDay',
  'Mała kuchnia L': 'warmDay', 'Small L kitchen': 'warmDay',
  'Japandi z trawertynem': 'warmDay', 'Japandi with travertine': 'warmDay',
  'Dąb skandynawski': 'warmDay', 'Scandinavian oak': 'warmDay',
  'Lastryko + fluted dąb': 'warmDay', 'Terrazzo + fluted oak': 'warmDay',
  'Shaker ecru': 'warmDay', 'Ecru shaker': 'warmDay',
  'U z okapem': 'warmDay', 'U-shape with hood': 'warmDay',
  'Industrialny grafit': 'warmDay', 'Graphite industrial': 'warmDay',
  'Wyspa z jadalnią': 'warmDay', 'Island with dining area': 'warmDay',
  'Kuchnia': 'warmDay', 'Kuchnia z wyspą': 'warmDay',
  'Salon': 'warmSoft', 'Salon — wariant 2': 'warmSoft', 'Salon boho': 'warmSoft',
  'Sypialnia': 'warmSoft', 'Sypialnia hotelowa': 'warmSoft',
  'Pokój niemowlaka': 'warmSoft', 'Pokój nastolatka': 'warmSoft', 'Pokój 5-latka': 'warmSoft',
  'Poddasze': 'warmSoft', 'Poddasze — szafa pod skos': 'warmSoft', 'Poddasze - szafa pod skos': 'warmSoft',
  'Mieszkanie w bloku': 'warmSoft', 'Parter': 'warmSoft', 'Biuro': 'warmSoft',
  'Łazienka': 'warmSoft', 'Łazienka z wanną': 'warmSoft',
  'Przedpokój': 'warmSoft', 'Pralnia': 'warmSoft', 'Garaż': 'warmSoft'
});

function normalizeSceneName(name) {
  return String(name == null ? '' : name).replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim();
}

// Tanner Helland: temperatura barwowa (K) → RGB 0..255 (dla 3000–3200 K ciepły biel: R > G > B).
export function kelvinToRgb(kelvin) {
  const t = Math.max(1000, Math.min(40000, Number(kelvin) || 3100)) / 100;
  let r, g, b;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    b = 255;
  }
  return [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))));
}

export function kelvinHex(kelvin) {
  const c = kelvinToRgb(kelvin);
  return ((c[0] & 255) << 16) | ((c[1] & 255) << 8) | (c[2] & 255);
}

export function lightingPresetIdForScene(name) {
  const key = normalizeSceneName(name);
  if (key && SCENE_LIGHTING_PRESET[key]) return SCENE_LIGHTING_PRESET[key];
  // nazwy z myślnikiem zamiast em-dash (np. „Poddasze - szafa pod skos”)
  for (const k of Object.keys(SCENE_LIGHTING_PRESET)) {
    if (normalizeSceneName(k) === key) return SCENE_LIGHTING_PRESET[k];
  }
  return DEFAULT_LIGHTING_PRESET;
}

export function lightingPresetForScene(name) {
  const id = lightingPresetIdForScene(name);
  return LIGHTING_PRESETS[id] || LIGHTING_PRESETS[DEFAULT_LIGHTING_PRESET];
}

// Nakłada preset na światła prezentacji (dzień): wypełnienie 0.3, ciepły hemi/ambient.
// Wywoływane z updateSunSteps (gałąź presLook) zamiast stałych PRES_DAY.hemi/ambient/dir.
export function applyLightingPresetLook(preset, lights) {
  const p = preset || LIGHTING_PRESETS[DEFAULT_LIGHTING_PRESET];
  const l = lights || {};
  if (l.dirLight) { l.dirLight.intensity = p.fill; l.dirLight.color.setHex(p.fillHex); }
  if (l.hemiLight) { l.hemiLight.intensity = p.hemi; l.hemiLight.color.setHex(p.hemiSkyHex); l.hemiLight.groundColor.setHex(p.hemiGroundHex); }
  if (l.ambientLight) { l.ambientLight.intensity = p.ambient; l.ambientLight.color.setHex(p.hemiSkyHex); }
  if (l.renderer && typeof l.renderer.toneMappingExposure === 'number') l.renderer.toneMappingExposure = p.exposure;
  return p;
}
