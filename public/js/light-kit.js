// S160: oswietlenie meblowe (Belmeb) - profile LED OPAL, tasmy COB, zasilacze, czujniki (PIR/dotyk/IR), sciemniacze.
// Czysty modul (bez DOM i three.js) - wspolny dla templates.js, props.js, bom.js, shopping.js i scene.js.

export const UNDER_LIGHT_TYPES = [
  { id: 'none', labelKey: 'light.type.none' },
  { id: 'led', labelKey: 'light.type.led' },
  { id: 'alu', labelKey: 'light.type.alu' },
  { id: 'cob', labelKey: 'light.type.cob' }
];

export const LIGHT_SENSORS = [
  { id: 'none', labelKey: 'light.sensor.none' },
  { id: 'pir', labelKey: 'light.sensor.pir' },
  { id: 'touch', labelKey: 'light.sensor.touch' },
  { id: 'ir', labelKey: 'light.sensor.ir' }
];

export const LIGHT_PSUS = [
  { id: 'none', labelKey: 'light.psu.none' },
  { id: '30', labelKey: 'light.psu.30' },
  { id: '60', labelKey: 'light.psu.60' },
  { id: '100', labelKey: 'light.psu.100' }
];

const TYPE_IDS = UNDER_LIGHT_TYPES.map((x) => x.id);
const SENSOR_IDS = LIGHT_SENSORS.map((x) => x.id);
const PSU_IDS = LIGHT_PSUS.map((x) => x.id);

// Domyślnie (stare projekty, brak parametru): taśma LED jak dotychczas.
export function normalizeUnderLightType(v) {
  return TYPE_IDS.indexOf(v) >= 0 ? v : 'led';
}
export function normalizeLightSensor(v) {
  return SENSOR_IDS.indexOf(v) >= 0 ? v : 'none';
}
export function normalizeLightPsu(v) {
  const s = v == null ? '' : String(v);
  return PSU_IDS.indexOf(s) >= 0 ? s : 'none';
}
export function normalizeLightDimmer(v) {
  return !!v;
}

// Z parametrów szafki wiszącej (assembly.params) -> komplet ustawień oświetlenia.
// underLight === false (stary checkbox / brak listwy) gasi i usuwa oświetlenie.
// S206: szafka pod okapem (typ szafka-pod-okap / params.hood) nie ma tasmy LED pod szafka.
export const NO_UNDER_LIGHT_KINDS = ['szafka-pod-okap'];
export function underLightAllowed(kind, p) {
  if (NO_UNDER_LIGHT_KINDS.indexOf(kind) >= 0) return false;
  const src = p || {};
  return src.hood !== true;
}

export function lightKitFromParams(p) {
  const src = p || {};
  const off = src.hood === true || src.underLight === false || src.underLightType === 'none';
  return {
    type: off ? 'none' : normalizeUnderLightType(src.underLightType),
    sensor: normalizeLightSensor(src.lightSensor),
    psu: normalizeLightPsu(src.lightPsu),
    dimmer: normalizeLightDimmer(src.lightDimmer)
  };
}

// Z elementu-listwy (panel z flagą light: true) wygenerowanego przez szablon.
export function lightKitFromElement(el) {
  if (!el || !el.light) return null;
  return {
    type: normalizeUnderLightType(el.lightKind),
    sensor: normalizeLightSensor(el.lightSensor),
    psu: normalizeLightPsu(el.lightPsu),
    dimmer: normalizeLightDimmer(el.lightDimmer)
  };
}

// Profil światła dla sceny 3D: COB cieplejsza i jaśniejsza taśma, OPAL mleczny dyfuzor.
// S276b: stan swiecenia lampy/listwy LED mebla. W nocy domyslnie ON (chyba ze lightOn === false),
// w dzien domyslnie OFF (ON tylko po jawnym kliknieciu: lightOn === true).
export function lampEffectiveOn(el, night) {
  if (!el) return !!night;
  return night ? el.lightOn !== false : el.lightOn === true;
}

// S286: telewizor „pracuje do 24” — w nocy ekran TV świeci jak włączony, po północy gaśnie (słońce włączone, godzina 0..12).
// Ręczny przełącznik Dzien/Noc (sun.enabled === false) = wieczór, TV gra. Monitory i inne ekrany bez zmian.
export function screenNightOn(el, sun) {
  if (el && el.tvStandby === true) return false; // S519: TV w trybie czuwania (hotel) — ekran ciemny także nocą (bez poświaty i światła)
  if (!el || !el.model || String(el.model).indexOf('telewizor') !== 0) return true;
  const s = sun || {};
  if (s.enabled === false) return true;
  const h = Number(s.hour);
  return !Number.isFinite(h) || h >= 12;
}

export function lightSourceProfile(kit) {
  const type = (kit && kit.type) || 'led';
  if (type === 'cob') return { type: 'cob', light: 0xffcf8a, emissive: 0xffc97c, intensityMul: 1.6, emissiveMul: 1.5, warmer: true };
  if (type === 'alu') return { type: 'alu', light: 0xfff0d2, emissive: 0xfff3dc, intensityMul: 1.1, emissiveMul: 1.15, warmer: false };
  return { type: 'led', light: 0xffe6a8, emissive: 0xffe6a8, intensityMul: 1, emissiveMul: 1, warmer: false };
}

// Pozycje BOM/cennika oświetlenia (klucze w PRICES.hardware i SKU w fitting-skus.js).
export const LIGHT_BOM_ITEMS = [
  { key: 'lightAluMb', nameKey: 'shop.item.aluProfile', unit: 'mb' },
  { key: 'lightLedMb', nameKey: 'shop.item.ledStrip', unit: 'mb' },
  { key: 'lightCobMb', nameKey: 'shop.item.cobStrip', unit: 'mb' },
  { key: 'lightPsu30', nameKey: 'shop.item.psu30', unit: 'pcs' },
  { key: 'lightPsu60', nameKey: 'shop.item.psu60', unit: 'pcs' },
  { key: 'lightPsu100', nameKey: 'shop.item.psu100', unit: 'pcs' },
  { key: 'lightSensorPir', nameKey: 'shop.item.sensorPir', unit: 'pcs' },
  { key: 'lightSensorTouch', nameKey: 'shop.item.sensorTouch', unit: 'pcs' },
  { key: 'lightSensorIr', nameKey: 'shop.item.sensorIr', unit: 'pcs' },
  { key: 'lightDimmer', nameKey: 'shop.item.dimmer', unit: 'pcs' }
];

const PSU_KEY = { '30': 'lightPsu30', '60': 'lightPsu60', '100': 'lightPsu100' };
const SENSOR_KEY = { pir: 'lightSensorPir', touch: 'lightSensorTouch', ir: 'lightSensorIr' };

export function emptyLightingCounts() {
  const o = {};
  LIGHT_BOM_ITEMS.forEach((it) => { o[it.key] = 0; });
  return o;
}

// Liczy pozycje oświetlenia z elementów (listwy light: true). Zasilacz/czujnik/ściemniacz raz na mebel (grupa).
export function lightingCounts(elements, scopeSet) {
  const c = emptyLightingCounts();
  const seen = new Set();
  (elements || []).forEach((el) => {
    if (!el || !el.light) return;
    if (scopeSet && !scopeSet.has(el.id)) return;
    const kit = lightKitFromElement(el);
    if (!kit || kit.type === 'none') return;
    const mb = Math.max(0, (Number(el.width) || 0) / 1000);
    if (kit.type === 'alu') { c.lightAluMb += mb; c.lightLedMb += mb; }
    else if (kit.type === 'cob') c.lightCobMb += mb;
    else c.lightLedMb += mb;
    const gk = el.groupId ? ('g:' + el.groupId) : ('e:' + el.id);
    if (seen.has(gk)) return;
    seen.add(gk);
    if (PSU_KEY[kit.psu]) c[PSU_KEY[kit.psu]] += 1;
    if (SENSOR_KEY[kit.sensor]) c[SENSOR_KEY[kit.sensor]] += 1;
    if (kit.dimmer) c.lightDimmer += 1;
  });
  ['lightAluMb', 'lightLedMb', 'lightCobMb'].forEach((k) => { c[k] = Math.round(c[k] * 100) / 100; });
  return c;
}

export function lightKitSummaryKey(type) {
  return 'light.type.' + normalizeUnderLightType(type);
}
