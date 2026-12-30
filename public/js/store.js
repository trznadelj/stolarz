import { t } from './i18n.js';
import { connectionName, isConnType, DEFAULT_ECCENTRIC_VARIANT, DEFAULT_THROUGH_VARIANT } from './connectors.js';
import { normalizeCeilingLight } from './ceiling-light.js';
import * as floorLib from './floor-library.js';
import { PROJECT_SCHEMA_VERSION, serializeProject as normalizeProjectData, normalizeProject } from './project-schema.js';
import { GUIDE_STORAGE_KEY } from './guides.js';
import { ELEMENT_TYPES } from './constants.js';
import { escXml } from './format.js';
import { normalizeHandleMode, NO_HANDLES_MODE } from './handles.js';
import { CATALOG_MATERIALS as DECOR_CATALOG_MATERIALS, CATALOG_OVERRIDES as DECOR_CATALOG_OVERRIDES } from './decor-catalog.js'; // S617: katalog dekorow Kronospan/Egger
// Wspólny stan, narzędzia, fabryki elementów, undo/redo.
export const UNITS = 'mm';
// Tryb demo: ustawiane na true przez workflow GitHub Pages (statyczna wersja).
export const DEMO = false;

export const HW_NAMES = {
  karuzela34_128: 'Karuzela 3/4 128×60',
  lemans_128: 'LeMans 128×60 (II)',
  magicCorner_128: 'Magic corner 128×60 (II)',
  confirmat: 'Konfirmat',
  runnerScrew: 'Wkręty do prowadnic 4×16 mm (płyta)',
  dowel: 'Kołek meblowy Ø8×30',
  shelfPin: 'Bolec podpółkowy (podpórka)',
  eccentric: 'Mimośród',
  through: 'Połączenie przelotowe',
  hinge: 'Zawias',
  flapHinge: 'Zawias klapowy',
  liftStrut: 'Siłownik Aventos',
  aventosHk: 'Podnośnik Blum Aventos HK (kpl.)',
  aventosHl: 'Podnośnik Blum Aventos HL (kpl.)',
  aventosHf: 'Podnośnik Blum Aventos HF (kpl.)',
  suspension: 'Zawieszenie',
  suspensionRail: 'Szyna montażowa do zawieszenia',
  wallPlug: 'Kołek rozporowy do ściany',
  wallScrew: 'Wkręt do zawieszenia (do ściany)',
  cargo: 'System cargo',
  legs: 'Nóżki regulowane',
  gasLift: 'Siłownik gazowy',
  waste: 'Kosz 2×30 l z prowadnicą',
  // S157: kosze kuchenne / segregacja / akcesoria
  cargo150: 'Cargo 150',
  cargo200: 'Cargo 200',
  cargo250: 'Cargo 250',
  cargo300: 'Cargo 300',
  cargo400: 'Cargo 400',
  cargo500: 'Cargo 500',
  cargoMaxima: 'Cargo Maxima (2 kosze)',
  waste2x15: 'Segregacja odpadów 2×15 l',
  waste3x15: 'Segregacja odpadów 3×15 l',
  ociekacz: 'Ociekacz GTV Basic',
  reling: 'Reling kuchenny',
  // S160: oswietlenie meblowe
  lightLedMb: 'Taśma LED (mb)',
  lightAluMb: 'Profil LED OPAL (mb)',
  lightCobMb: 'Taśma COB (mb)',
  lightPsu30: 'Zasilacz LED 30 W',
  lightPsu60: 'Zasilacz LED 60 W',
  lightPsu100: 'Zasilacz LED 100 W',
  lightSensorPir: 'Czujnik PIR',
  lightSensorTouch: 'Czujnik dotykowy',
  lightSensorIr: 'Czujnik IR',
  lightDimmer: 'Ściemniacz dotykowy',
  // S161: drobne okucia Belmeb
  grilleK1: 'Kratka meblowa K-1',
  grilleK2: 'Kratka meblowa K-2',
  grilleK3: 'Kratka meblowa K-3',
  lockSiso: 'Zamek meblowy Siso',
  lockGtv: 'Zamek meblowy GTV',
  lockMaster: 'Zamek meblowy Master',
  latch: 'Zatrzask magnetyczny/rolkowy',
  bumper: 'Odbojnik silikonowy',
  hoker: 'Hoker barowy'
};

// Kategorie dekorów (pogrupowane w oknie wyboru materiału i w panelu bocznym).
// Kolejność ma znaczenie — tak wyświetlane są kategorie.
export const MATERIAL_CATEGORIES = ['uni', 'oak', 'ash', 'beech', 'walnut', 'pine', 'exotic', 'stone', 'fabric', 'glass', 'thin'];

// Materiały płytowe (płyta laminowana 18 mm) i akcesoria.
// Dekory drewnopodobne wg oferty Kronospan / Kronodesign (nazwy handlowe dekorów).
// Ceny netto, zł/m² — ORIENTACYJNE (PL 2026): płyta 18 mm 2800×2070 ≈ 200–270 zł/arkusz
// (Biała ~210 zł, dekory drewnopodobne ~240–270 zł).
export const DEFAULT_MATERIALS = [
  // Uni / gładkie (płyta laminowana 18 mm)
  { id: 'm-white18', name: 'Biała', thickness: 18, kind: 'plain', color: '#f2f1ec', price: 36, category: 'uni' },
  { id: 'm-whitegloss18', name: 'Biały połysk', thickness: 18, kind: 'plain', color: '#f8f8f6', price: 48, category: 'uni' },
  { id: 'm-cream18', name: 'Kremowa', thickness: 18, kind: 'plain', color: '#e9ddc6', price: 36, category: 'uni' },
  { id: 'm-grey18', name: 'Szara', thickness: 18, kind: 'plain', color: '#b9b9b7', price: 39, category: 'uni' },
  { id: 'm-grafit18', name: 'Grafit', thickness: 18, kind: 'plain', color: '#5b5f66', price: 42, category: 'uni' },
  { id: 'm-anthracite18', name: 'Antracyt', thickness: 18, kind: 'plain', color: '#3a3d42', price: 42, category: 'uni' },
  { id: 'm-black18', name: 'Czarny mat', thickness: 18, kind: 'plain', color: '#1c1d20', price: 44, category: 'uni' },
  { id: 'm-beige18', name: 'Beż piaskowy', thickness: 18, kind: 'plain', color: '#d9c7ad', price: 36, category: 'uni' },
  { id: 'm-cappuccino18', name: 'Cappuccino', thickness: 18, kind: 'plain', color: '#b79b82', price: 38, category: 'uni' },
  { id: 'm-sand18', name: 'Piaskowy', thickness: 18, kind: 'plain', color: '#d8c9b0', price: 36, category: 'uni' },
  // S244: szałwiowa zieleń (fronty shaker kuchni szałwiowej) - matowy laminat 18 mm
  { id: 'm-sage18', name: 'Szałwiowa zieleń', thickness: 18, kind: 'plain', color: '#a9b9a5', price: 40, category: 'uni' },
  // S372: Kuchnia WOW — farba/olej matowy na fronty (bez połysku): oliwka i ciepły beż.
  { id: 'm-olive18', name: 'Głęboka oliwka (olejowosk mat)', thickness: 18, kind: 'plain', color: '#4f5b45', price: 62, category: 'uni' },
  { id: 'm-beige-mat18', name: 'Ciepły beż matowy', thickness: 18, kind: 'plain', color: '#c9b394', price: 52, category: 'uni' },
  { id: 'm-lightgrey18', name: 'Jasny szary', thickness: 18, kind: 'plain', color: '#d3d3d0', price: 39, category: 'uni' },
  { id: 'm-darkgrey18', name: 'Ciemny szary', thickness: 18, kind: 'plain', color: '#777b80', price: 40, category: 'uni' },
  { id: 'm-brown18', name: 'Brązowy', thickness: 18, kind: 'plain', color: '#6a4b34', price: 41, category: 'uni' },
  { id: 'm-blue18', name: 'Granatowy', thickness: 18, kind: 'plain', color: '#2f3f5c', price: 42, category: 'uni' },
  { id: 'm-green18', name: 'Zielony butelkowy', thickness: 18, kind: 'plain', color: '#2f4a3a', price: 42, category: 'uni' },
  { id: 'm-red18', name: 'Czerwony', thickness: 18, kind: 'plain', color: '#8f2f2a', price: 42, category: 'uni' },
  { id: 'm-yellow18', name: 'Żółty', thickness: 18, kind: 'plain', color: '#d9b23c', price: 42, category: 'uni' },
  { id: 'm-orange18', name: 'Pomarańczowy', thickness: 18, kind: 'plain', color: '#c96a2e', price: 42, category: 'uni' },
  { id: 'm-turquoise18', name: 'Turkusowy', thickness: 18, kind: 'plain', color: '#2f8a8a', price: 42, category: 'uni' },
  { id: 'm-silver18', name: 'Srebrny', thickness: 18, kind: 'plain', color: '#b8bcc0', price: 46, category: 'uni' },
  { id: 'm-gold18', name: 'Złoty', thickness: 18, kind: 'plain', color: '#c9a54a', price: 48, category: 'uni' },
  // Dekory drewna — dęby
  { id: 'm-sonoma18', name: 'Dąb Sonoma', thickness: 18, kind: 'wood', color: '#d9b98c', price: 43, category: 'oak' },
  { id: 'm-oak-natural18', name: 'Dąb Naturalny', thickness: 18, kind: 'wood', color: '#c9a06a', price: 42, category: 'oak' },
  { id: 'm-oak-rustic18', name: 'Dąb Rustykalny', thickness: 18, kind: 'wood', color: '#a67c50', price: 43, category: 'oak' },
  { id: 'm-oak-sherwood18', name: 'Dąb Sherwood', thickness: 18, kind: 'wood', color: '#8a6a48', price: 45, category: 'oak' },
  { id: 'm-oak-craft18', name: 'Dąb Craft', thickness: 18, kind: 'wood', color: '#c8a97e', price: 44, category: 'oak' },
  { id: 'm-oak-newport18', name: 'Dąb Newport', thickness: 18, kind: 'wood', color: '#b8956a', price: 44, category: 'oak' },
  { id: 'm-oak-gladstone18', name: 'Dąb Gladstone', thickness: 18, kind: 'wood', color: '#ab8258', price: 45, category: 'oak' },
  { id: 'm-oak-astoria18', name: 'Dąb Astoria', thickness: 18, kind: 'wood', color: '#c4a078', price: 44, category: 'oak' },
  { id: 'm-oak-bardolino18', name: 'Dąb Bardolino', thickness: 18, kind: 'wood', color: '#a9845c', price: 45, category: 'oak' },
  { id: 'm-oak-corbridge18', name: 'Dąb Corbridge', thickness: 18, kind: 'wood', color: '#b59470', price: 45, category: 'oak' },
  { id: 'm-oak-lincoln18', name: 'Dąb Lincoln', thickness: 18, kind: 'wood', color: '#8f6a47', price: 46, category: 'oak' },
  { id: 'm-oak-orleans18', name: 'Dąb Orleans', thickness: 18, kind: 'wood', color: '#7f5c3d', price: 47, category: 'oak' },
  { id: 'm-oak-tavolara18', name: 'Dąb Tavolara', thickness: 18, kind: 'wood', color: '#bfa27e', price: 45, category: 'oak' },
  { id: 'm-oak-rakvere18', name: 'Dąb Rakvere', thickness: 18, kind: 'wood', color: '#b68f61', price: 44, category: 'oak' },
  { id: 'm-oak-bari18', name: 'Dąb Bari', thickness: 18, kind: 'wood', color: '#9c7650', price: 45, category: 'oak' },
  { id: 'm-oak-marlow18', name: 'Dąb Marlow', thickness: 18, kind: 'wood', color: '#a58a6a', price: 45, category: 'oak' },
  { id: 'm-oak-wotan18', name: 'Dąb Wotan', thickness: 18, kind: 'wood', color: '#97714b', price: 45, category: 'oak' },
  { id: 'm-oak-kasai18', name: 'Dąb Kasai', thickness: 18, kind: 'wood', color: '#c9ae89', price: 44, category: 'oak' },
  { id: 'm-oak-white18', name: 'Dąb Bielony', thickness: 18, kind: 'wood', color: '#d8c7ae', price: 44, category: 'oak' },
  { id: 'm-oak-mocca18', name: 'Dąb Mocca', thickness: 18, kind: 'wood', color: '#7a5a3c', price: 48, category: 'oak' },
  { id: 'm-oak-sardinia18', name: 'Dąb Sardinia', thickness: 18, kind: 'wood', color: '#b9a07e', price: 45, category: 'oak' },
  { id: 'm-oak-torano18', name: 'Dąb Torano', thickness: 18, kind: 'wood', color: '#a17b55', price: 45, category: 'oak' },
  { id: 'm-oak-belluno18', name: 'Dąb Belluno', thickness: 18, kind: 'wood', color: '#b2916b', price: 45, category: 'oak' },
  { id: 'm-oak-graphite18', name: 'Dąb Grafitowy', thickness: 18, kind: 'wood', color: '#5c5753', price: 48, category: 'oak' },
  // S372: Kuchnia WOW — dąb naturalny fluted (żłobkowany, pionowe reedy).
  { id: 'm-oak-fluted18', name: 'Dąb fluted (żłobkowany)', thickness: 18, kind: 'wood', color: '#b58a5e', price: 78, category: 'oak', fluted: true },
  // S381: WOW v2 — jeden ton dębu #B58A5E na ramy witryny, półki i wsporniki.
  { id: 'm-oak-honey18', name: 'Dąb olejowany (rama/półki)', thickness: 18, kind: 'wood', color: '#b58a5e', price: 64, category: 'oak' },
  // S385: mosiądz szczotkowany #B08D57 (profil Gola 20 mm pod blatem, akcenty).
  { id: 'm-brass18', name: 'Mosiądz szczotkowany', thickness: 18, kind: 'plain', color: '#b08d57', price: 240, category: 'uni', brass: true },
  // Dekory drewna — jesiony
  { id: 'm-ash18', name: 'Jesion', thickness: 18, kind: 'wood', color: '#d6c4a4', price: 41, category: 'ash' },
  { id: 'm-ash-sycylia18', name: 'Jesion Sycylia', thickness: 18, kind: 'wood', color: '#d4bc9c', price: 43, category: 'ash' },
  { id: 'm-ash-dinant18', name: 'Jesion Dinant', thickness: 18, kind: 'wood', color: '#c8b192', price: 43, category: 'ash' },
  { id: 'm-ash-white18', name: 'Jesion Bielony', thickness: 18, kind: 'wood', color: '#dccdb6', price: 42, category: 'ash' },
  { id: 'm-ash-natural18', name: 'Jesion Naturalny', thickness: 18, kind: 'wood', color: '#cdb898', price: 42, category: 'ash' },
  { id: 'm-ash-grey18', name: 'Jesion Szary', thickness: 18, kind: 'wood', color: '#a9a39a', price: 44, category: 'ash' },
  { id: 'm-ash-rustic18', name: 'Jesion Rustykalny', thickness: 18, kind: 'wood', color: '#b99b78', price: 44, category: 'ash' },
  // Dekory drewna — buki
  { id: 'm-buk18', name: 'Buk Bawaria', thickness: 18, kind: 'wood', color: '#d2a268', price: 42, category: 'beech' },
  { id: 'm-buk-parzony18', name: 'Buk Parzony', thickness: 18, kind: 'wood', color: '#c98f5c', price: 42, category: 'beech' },
  { id: 'm-buk-naturalny18', name: 'Buk Naturalny', thickness: 18, kind: 'wood', color: '#d6ad7a', price: 42, category: 'beech' },
  { id: 'm-buk-bielony18', name: 'Buk Bielony', thickness: 18, kind: 'wood', color: '#e0cba8', price: 42, category: 'beech' },
  { id: 'm-buk-grafit18', name: 'Buk Grafitowy', thickness: 18, kind: 'wood', color: '#6b6560', price: 46, category: 'beech' },
  // Dekory drewna — orzechy i wenge
  { id: 'm-walnut18', name: 'Orzech', thickness: 18, kind: 'wood', color: '#6b4f36', price: 47, category: 'walnut' },
  { id: 'm-wenge18', name: 'Wenge', thickness: 18, kind: 'wood', color: '#4a3a30', price: 48, category: 'walnut' },
  { id: 'm-orzech-loft18', name: 'Orzech Loft', thickness: 18, kind: 'wood', color: '#6d513a', price: 48, category: 'walnut' },
  { id: 'm-orzech-marone18', name: 'Orzech Marone', thickness: 18, kind: 'wood', color: '#5e4330', price: 49, category: 'walnut' },
  { id: 'm-orzech-como18', name: 'Orzech Como', thickness: 18, kind: 'wood', color: '#75543a', price: 48, category: 'walnut' },
  { id: 'm-orzech-amerykanski18', name: 'Orzech Amerykański', thickness: 18, kind: 'wood', color: '#66452f', price: 50, category: 'walnut' },
  { id: 'm-orzech-bielony18', name: 'Orzech Bielony', thickness: 18, kind: 'wood', color: '#b79a7c', price: 47, category: 'walnut' },
  { id: 'm-wenge-grey18', name: 'Wenge Szary', thickness: 18, kind: 'wood', color: '#554c46', price: 48, category: 'walnut' },
  // Dekory drewna — sosny i świerki
  { id: 'm-sosna18', name: 'Sosna', thickness: 18, kind: 'wood', color: '#e0c088', price: 40, category: 'pine' },
  { id: 'm-sosna-bawaria18', name: 'Sosna Bawaria', thickness: 18, kind: 'wood', color: '#d9b478', price: 40, category: 'pine' },
  { id: 'm-sosna-bielona18', name: 'Sosna Bielona', thickness: 18, kind: 'wood', color: '#e6d5b4', price: 40, category: 'pine' },
  { id: 'm-sosna-rustykalna18', name: 'Sosna Rustykalna', thickness: 18, kind: 'wood', color: '#c99a5e', price: 41, category: 'pine' },
  { id: 'm-sosna-innsbruck18', name: 'Sosna Innsbruck', thickness: 18, kind: 'wood', color: '#d2ab70', price: 41, category: 'pine' },
  { id: 'm-swierk18', name: 'Świerk', thickness: 18, kind: 'wood', color: '#e3c893', price: 40, category: 'pine' },
  { id: 'm-modrzew18', name: 'Modrzew', thickness: 18, kind: 'wood', color: '#c58b55', price: 45, category: 'pine' },
  // Dekory drewna — egzotyczne i inne
  { id: 'm-zebrano18', name: 'Zebrano', thickness: 18, kind: 'wood', color: '#8a6843', price: 50, category: 'exotic' },
  { id: 'm-palisander18', name: 'Palisander', thickness: 18, kind: 'wood', color: '#5a3528', price: 52, category: 'exotic' },
  { id: 'm-makassar18', name: 'Makassar', thickness: 18, kind: 'wood', color: '#4e3a2c', price: 52, category: 'exotic' },
  { id: 'm-teak18', name: 'Teak', thickness: 18, kind: 'wood', color: '#9b7444', price: 50, category: 'exotic' },
  { id: 'm-merbau18', name: 'Merbau', thickness: 18, kind: 'wood', color: '#6d3f2c', price: 50, category: 'exotic' },
  { id: 'm-mahon18', name: 'Mahoń', thickness: 18, kind: 'wood', color: '#7a3f2a', price: 52, category: 'exotic' },
  { id: 'm-brzoza18', name: 'Brzoza', thickness: 18, kind: 'wood', color: '#dfcba6', price: 42, category: 'exotic' },
  { id: 'm-wisnia18', name: 'Wiśnia', thickness: 18, kind: 'wood', color: '#9e5a3a', price: 46, category: 'exotic' },
  { id: 'm-czeresnia18', name: 'Czereśnia', thickness: 18, kind: 'wood', color: '#8a4a30', price: 47, category: 'exotic' },
  { id: 'm-klon18', name: 'Klon', thickness: 18, kind: 'wood', color: '#d8bd90', price: 43, category: 'exotic' },
  { id: 'm-grab18', name: 'Grab', thickness: 18, kind: 'wood', color: '#cbb188', price: 43, category: 'exotic' },
  { id: 'm-akacja18', name: 'Akacja', thickness: 18, kind: 'wood', color: '#b58d5a', price: 46, category: 'exotic' },
  { id: 'm-bambus18', name: 'Bambus', thickness: 18, kind: 'wood', color: '#cdb377', price: 44, category: 'exotic' },
  // Kamień / beton
  { id: 'm-concrete18', name: 'Beton', thickness: 18, kind: 'plain', color: '#b0ada6', price: 44, category: 'stone' },
  { id: 'm-marble18', name: 'Marmur', thickness: 18, kind: 'plain', color: '#e8e6e0', price: 55, category: 'stone' },
  { id: 'm-concrete-dark18', name: 'Beton ciemny', thickness: 18, kind: 'plain', color: '#7f7d79', price: 46, category: 'stone' },
  { id: 'm-concrete-light18', name: 'Beton jasny', thickness: 18, kind: 'plain', color: '#c6c3bc', price: 44, category: 'stone' },
  { id: 'm-travertine18', name: 'Trawertyn', thickness: 18, kind: 'plain', color: '#d2c4ab', price: 52, category: 'stone' },
  { id: 'm-slate18', name: 'Łupek', thickness: 18, kind: 'plain', color: '#565a5e', price: 48, category: 'stone' },
  { id: 'm-onyx18', name: 'Onyks', thickness: 18, kind: 'plain', color: '#dcd6ca', price: 56, category: 'stone' },
  // S372: Kuchnia WOW — blat z ciemnego lastryka (terrazzo) i mikrocement.
  { id: 'm-terrazzo18', name: 'Lastryko ciemne (terrazzo)', thickness: 20, kind: 'plain', color: '#2e2d2a', price: 96, category: 'stone', terrazzo: true },
  { id: 'm-microcement18', name: 'Mikrocement ciepły', thickness: 18, kind: 'plain', color: '#b7ab9c', price: 70, category: 'stone' },
  // S381: WOW v2 — płyta backslashu: trawertyn honowany #D8C7AE, 10 mm (żyłki #C6B497, jaśniej #E3D5BF).
  { id: 'm-travertine-slab10', name: 'Trawertyn honowany (płyta 10 mm)', thickness: 10, kind: 'plain', color: '#d8c7ae', price: 180, category: 'stone', honed: true },
  // S443: proceduralne tekstury powierzchni — trawertyn honowany 18 mm, lastryko jasne, biała cegła, fluted inne niż dąb.
  { id: 'm-travertine-honed18', name: 'Trawertyn honowany', thickness: 18, kind: 'plain', color: '#d8c7ae', price: 120, category: 'stone', honed: true },
  { id: 'm-terrazzo-light18', name: 'Lastryko jasne (terrazzo)', thickness: 20, kind: 'plain', color: '#d9cebc', price: 96, category: 'stone', terrazzo: true },
  { id: 'm-brick-white18', name: 'Biała cegła malowana', thickness: 18, kind: 'plain', color: '#ece7dc', price: 88, category: 'stone', brick: true },
  { id: 'm-walnut-fluted18', name: 'Orzech fluted (żłobkowany)', thickness: 18, kind: 'wood', color: '#6b4f36', price: 82, category: 'walnut', fluted: true },
  { id: 'm-olive-fluted18', name: 'Oliwka fluted (żłobkowany)', thickness: 18, kind: 'plain', color: '#5c6b4a', price: 80, category: 'uni', fluted: true },
  // Tkaniny (tapicerka, materace, pościel)
  { id: 'm-fabric-grey', name: 'Tkanina szara', thickness: 18, kind: 'plain', color: '#8e939b', price: 70, category: 'fabric' },
  { id: 'm-fabric-beige', name: 'Tkanina beżowa', thickness: 18, kind: 'plain', color: '#cfc2ad', price: 70, category: 'fabric' },
  { id: 'm-fabric-dark', name: 'Tkanina grafitowa', thickness: 18, kind: 'plain', color: '#4a4e55', price: 75, category: 'fabric' },
  { id: 'm-fabric-navy', name: 'Tkanina granatowa', thickness: 18, kind: 'plain', color: '#33415c', price: 72, category: 'fabric' },
  { id: 'm-fabric-green', name: 'Tkanina butelkowa', thickness: 18, kind: 'plain', color: '#3f5a47', price: 72, category: 'fabric' },
  // S383: pościel i tekstylia — len naturalny #D9CEBC i koc oliwkowy #4F5B45.
  { id: 'm-linen18', name: 'Len naturalny (pościel)', thickness: 18, kind: 'plain', color: '#d9cebc', price: 68, category: 'fabric' },
  { id: 'm-knit-olive18', name: 'Koc oliwkowy', thickness: 18, kind: 'plain', color: '#4f5b45', price: 74, category: 'fabric' },
  // Szkło i lustro
  { id: 'm-glass4', name: 'Szkło 5 mm', thickness: 5, kind: 'glass', color: '#bcd4de', price: 90, category: 'glass' }, // S416: grubość szyby = GLASS_DOOR_T (5 mm) — spójnie z BOM
  // S381: WOW v2 — szkło ryflowane (reeded) do witryny: pionowe pręgi, mleczniejsze rowki.
  { id: 'm-glass-reeded', name: 'Szkło ryflowane (reeded)', thickness: 5, kind: 'glass', color: '#dfe7e8', price: 160, category: 'glass', reeded: true },
  { id: 'm-mirror', name: 'Lustro', thickness: 4, kind: 'mirror', color: '#c8ccd4', price: 120, category: 'glass' },
  // Płyty cienkie
  { id: 'm-mdf3', name: 'MDF 3 mm', thickness: 3, kind: 'plain', color: '#cdc5b6', price: 10, category: 'thin' },
  { id: 'm-hdf4', name: 'HDF 4 mm', thickness: 4, kind: 'plain', color: '#c9c1b2', price: 12, category: 'thin' },
  { id: 'm-hdf3', name: 'HDF 3 mm', thickness: 3, kind: 'plain', color: '#c9c1b2', price: 9, category: 'thin' },
  { id: 'm-mdf6', name: 'MDF 6 mm', thickness: 6, kind: 'plain', color: '#c7bfae', price: 14, category: 'thin' }
];

// S617: katalog dekorow (10 Kronospan + 15 Egger) — nowe materialy na koncu listy (cena = price_m2 z katalogu);
// istniejace materialy dostaja producer/code/catalogName/price_group, a 6 nazw jest poprawionych wg katalogu (stara nazwa w legacyName).
DECOR_CATALOG_MATERIALS.forEach((m) => { if (!DEFAULT_MATERIALS.some((x) => x.id === m.id)) DEFAULT_MATERIALS.push(m); });
DECOR_CATALOG_OVERRIDES.forEach((o) => {
  const m = DEFAULT_MATERIALS.find((x) => x.id === o.id);
  if (!m) return;
  if (o.rename) { if (!m.legacyName) m.legacyName = o.legacyName || m.name; m.name = o.name; }
  m.producer = o.producer; m.code = o.code; m.price_m2 = o.price_m2; m.price_group = o.price_group; m.price_source = o.price_source; m.format = o.format;
  if (o.structure) m.structure = o.structure;
  m.catalogName = o.catalogName || o.name;
});

export const $ = (id) => document.getElementById(id);

export function newId(prefix) { return (prefix || 'e') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
export function clone(o) { return JSON.parse(JSON.stringify(o)); }
export function round(n, d) { const m = Math.pow(10, d || 2); return Math.round(n * m) / m; }
// S190: swobodny obrót w stopniach (0-359) wokół osi pionowej Y.
export function normDeg(deg) { const d = Number(deg); if (!Number.isFinite(d)) return 0; const r = ((d % 360) + 360) % 360; return Math.abs(r - 360) < 1e-9 ? 0 : r; }
export function degToRad(deg) { return normDeg(deg) * Math.PI / 180; }
export function radToDeg(rad) { const r = Number(rad); if (!Number.isFinite(r)) return 0; return normDeg(r * 180 / Math.PI); }
export function roundDeg(deg) { const d = normDeg(deg); const r = Math.round(d); return r >= 360 ? 0 : r; }
export function normRad(rad) { const r = Number(rad) || 0; return ((r % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); }
// Obraca członki grupy o deltaRad wokół ich środka (X/Z); dodaje kąt do transform.ry (konwencja rotateGroup).
export function rotateElementsY(members, deltaRad, center) {
  if (!Array.isArray(members) || !members.length) return;
  const d = Number(deltaRad) || 0;
  if (!d) return;
  let cx = 0, cz = 0;
  if (center && Number.isFinite(Number(center.x)) && Number.isFinite(Number(center.z))) {
    cx = Number(center.x); cz = Number(center.z);
  } else {
    members.forEach((m) => {
      if (!m.transform) m.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
      cx += Number(m.transform.x) || 0; cz += Number(m.transform.z) || 0;
    });
    cx /= members.length; cz /= members.length;
  }
  const cos = Math.cos(d), sin = Math.sin(d);
  members.forEach((m) => {
    const t = m.transform;
    const dx = (Number(t.x) || 0) - cx, dz = (Number(t.z) || 0) - cz;
    t.x = cx + dx * cos - dz * sin;
    t.z = cz + dx * sin + dz * cos;
    t.ry = normRad((Number(t.ry) || 0) + d);
  });
}
// Ustawia kąt Y (stopnie): elementowi absolutnie (transform.ry), grupie obrotem o różnicę kątów.
// Zapisuje undo i woła afterStateChange (odświeżenie sceny/DRC). Zwraca true, gdy stan się zmienił.
export function applyYawDeg(el, deg, opts) {
  if (!el) return false;
  const o = opts || {};
  const target = normDeg(deg);
  if (o.group && el.groupId && state && state.elements) {
    const members = state.elements.filter((x) => x.groupId === el.groupId);
    if (!members.length) return false;
    const cur = radToDeg((el.transform && el.transform.ry) || 0);
    if (Math.abs(normDeg(target - cur)) < 1e-6) return false;
    const grp = state.groups ? state.groups.find((g) => g.id === el.groupId) : null;
    const asm = grp && grp.assembly ? grp.assembly : null;
    const origin = asm && asm.origin ? asm.origin : null;
    const delta = target - cur;
    pushUndo(o.label || t('p.rotUndo'));
    rotateElementsY(members, delta * Math.PI / 180, origin);
    // rotation zestawu ma odwrotny znak do transform.ry (rotateElements) - utrzymujemy spójność przy regeneracji.
    if (asm) asm.rotation = normDeg((Number(asm.rotation) || 0) - delta);
    if (typeof hooks.afterStateChange === 'function') hooks.afterStateChange();
    return true;
  }
  if (!el.transform) el.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  const cur = radToDeg(el.transform.ry || 0);
  if (Math.abs(normDeg(target - cur)) < 1e-6) return false;
  pushUndo(o.label || t('p.rotUndo'));
  el.transform.ry = degToRad(target);
  if (typeof hooks.afterStateChange === 'function') hooks.afterStateChange();
  return true;
}
// Obrót względny o deltaDeg (np. -90 / +90) - element lub cała grupa (opts.group).
export function rotateYawByDeg(el, deltaDeg, opts) {
  if (!el) return false;
  const cur = radToDeg((el.transform && el.transform.ry) || 0);
  return applyYawDeg(el, cur + (Number(deltaDeg) || 0), opts);
}
export function escapeHtml(s) { return escXml(String(s)); }

export let state = null;
export let selectedId = null;
export let selectedGuideId = null; // S424: zaznaczona linia pomocnicza
export let undoStack = [];
export let redoStack = [];
let undoLabels = [];
let redoLabels = [];
// Równoległe migawki otworów (pokój/okna/drzwi) dla undo/redo — stan mebli jest w undoStack/redoStack.
let undoOpenings = [];
let redoOpenings = [];
// Migawki danych rzutu 2D (sciany dzialowe, schody, nazwy pomieszczen) - wspolna historia z projektem.
let undoPlan = [];
let redoPlan = [];
export let multiSelect = [];
export let xray = false;
export let gridSize = 1;
export let layer = 'all'; // (legacy) filtr warstwy wyboru
export const LAYER_IDS = ['panels', 'doors', 'joints', 'decor'];
export let layers = {
  panels: { visible: true, selectable: true },
  doors: { visible: true, selectable: true },
  joints: { visible: false, selectable: true },
  decor: { visible: true, selectable: true }
};
export function layerOfElement(el) {
  const t = el && el.type;
  if (t === ELEMENT_TYPES.DOOR) return 'doors';
  if (isConnType(t)) return 'joints';
  if (t === ELEMENT_TYPES.MODEL || t === ELEMENT_TYPES.APPLIANCE || t === ELEMENT_TYPES.DECOR || t === ELEMENT_TYPES.DECORATION) return 'decor';
  return 'panels';
}
export function setLayerProp(id, prop, val) {
  if (!layers[id] || (prop !== 'visible' && prop !== 'selectable')) return;
  layers[id][prop] = !!val;
}
export function setLayers(next) {
  const base = { panels: true, doors: true, joints: false, decor: true };
  LAYER_IDS.forEach((id) => {
    const src = next && next[id] ? next[id] : {};
    layers[id] = {
      visible: src.visible !== undefined ? !!src.visible : base[id],
      selectable: src.selectable !== undefined ? !!src.selectable : true
    };
  });
}
export let collisionResist = true;
export let snapEnabled = true; // przyciąganie do krawędzi sąsiadów
export let workMode = 'furniture'; // S227: start w Pokoju (brak mebla) | 'construction' | 'furniture' | 'presentation'
export let tool = 'move'; // 'move' | 'resize' — narzędzie aktywne (przesuń / rozciągnij)
export let edgeHighlight = false;
export let bwMode = false; // tryb czarno-bialy (szkic techniczny) — pass w scene.js
export let showFurnitureDims = false; // wymiary mebli w rzutach (izo/góra/przód/bok) w trybie Ustawianie
// S185: ustawienia wyświetlania (krawędzie, X-ray, czarno-biały, wymiary, siatka) są per tryb pracy.
// Każdy tryb pamięta swoje ustawienia; Mebel startuje z krawędziami ON, Prezentacja z OFF.
export const DISPLAY_DEFAULTS = {
  plan: { edgeHighlight: false, xray: false, bwMode: false, showFurnitureDims: false, gridSize: 1 },
  construction: { edgeHighlight: true, xray: false, bwMode: false, showFurnitureDims: false, gridSize: 1 },
  furniture: { edgeHighlight: false, xray: false, bwMode: false, showFurnitureDims: false, gridSize: 1 },
  presentation: { edgeHighlight: false, xray: false, bwMode: false, showFurnitureDims: false, gridSize: 1 }
};
const displayByMode = {};
let displayMode = null;
function cloneDisplaySettings(s) {
  return {
    edgeHighlight: !!(s && s.edgeHighlight),
    xray: !!(s && s.xray),
    bwMode: !!(s && s.bwMode),
    showFurnitureDims: !!(s && s.showFurnitureDims),
    gridSize: s && s.gridSize != null ? s.gridSize : 1
  };
}
function touchDisplaySetting(key, val) { if (displayMode && displayByMode[displayMode]) displayByMode[displayMode][key] = val; }
// Zapisz bieżące ustawienia wyświetlania dla trybu, z którego wychodzimy.
export function rememberDisplaySettings(mode) {
  if (!mode) return;
  displayByMode[mode] = cloneDisplaySettings({ edgeHighlight, xray, bwMode, showFurnitureDims, gridSize });
}
// Wczytaj (lub ustaw domyślne) ustawienia wyświetlania dla trybu i zwróć je.
export function loadDisplaySettings(mode) {
  if (!displayByMode[mode]) displayByMode[mode] = cloneDisplaySettings(DISPLAY_DEFAULTS[mode] || DISPLAY_DEFAULTS.construction);
  const s = displayByMode[mode];
  edgeHighlight = !!s.edgeHighlight;
  xray = !!s.xray;
  bwMode = !!s.bwMode;
  showFurnitureDims = !!s.showFurnitureDims;
  gridSize = s.gridSize;
  displayMode = mode;
  return cloneDisplaySettings(s);
}
export function resetDisplaySettings() {
  displayMode = null;
  Object.keys(displayByMode).forEach((k) => { delete displayByMode[k]; });
  edgeHighlight = false; xray = false; bwMode = false; showFurnitureDims = false; gridSize = 1;
}
export let pickedGroup = true;
export let selectionScope = 'element'; // S693: poziom zaznaczenia hierarchicznego: element | group | kitchen
// S408: zaznaczony odcinek blatu monolitu L/U — { elId, index } albo null (cały blat / zwykły element).
export let selectedSegment = null;
export let room = { width: 3000, height: 2500, depth: 4000 };
export let showRoom = true;
export let wallColor = '#e9e3d6';
export let floorColor = '#b07a45'; // kolor podłogi (deski lub płytki)
export let floorType = 'planks'; // 'planks' | 'tiles' | 'microcement'
export let floorPreset = ''; // id presetu z biblioteki podłóg (S197): '' = brak (stary projekt), 'custom' = własny kolor
export let wallBand = { enabled: false, height: 1200, color: '#a8c8d8' };
export let baseboard = { enabled: true, height: 80, color: '#e8e2d6' }; // listwy przypodłogowe (domyślnie włączone)
export let ceilingLight = { enabled: false, variant: 'perimeter', color: 'warm', brightness: 75 }; // oświetlenie sufitowe LED (cove/halo) — domyślnie wyłączone
export let slope = 0; // skos sufitu (spadek w mm od jednej ściany do drugiej)
export let slopeAngle = 40; // kąt skosu (stopnie) — dla skosu łamanego (poddasze)
export let sun = { enabled: true, north: 0, hour: 12, day: 172 };
export const LAMP_BRIGHTNESS_MAX = 2; // maksymalny mnożnik jasności lampek (200% = 2x baza)
export let lampBrightness = 1; // globalna jasność lampek/źródeł światła (0..LAMP_BRIGHTNESS_MAX, 1 = baza)
export let token = (typeof localStorage !== 'undefined' && localStorage.getItem('stolarz_token')) || null;
export let username = (typeof localStorage !== 'undefined' && localStorage.getItem('stolarz_user')) || null;

export const hooks = { afterStateChange: () => {}, afterProjectLoad: () => {}, refreshProps: () => {}, draftSoon: () => {}, deleteSelected: () => {}, ungroup: () => {}, deleteAssembly: () => {}, onEdit: () => {} };

// S415: zamknięcie nakładki pustego stanu (#empty-hint) — ukryta do końca pustego projektu.
export let emptyHintDismissed = false;
export function dismissEmptyHint() { emptyHintDismissed = true; }
export function resetEmptyHint() { emptyHintDismissed = false; }

// S195: tryb podglądu (link read-only) — blokuje edycję i zapis szkicu.
export let readOnly = false;
export function setReadOnly(v) { readOnly = !!v; }
export function isReadOnly() { return readOnly; }

export function getEl(id) { return state && state.elements ? state.elements.find((e) => e.id === id) || null : null; }
export function getGroup(id) { return state && state.groups ? state.groups.find((g) => g.id === id) || null : null; }
export function materialDef(id) { return state && state.materials ? state.materials.find((m) => m.id === id) || state.materials[0] : null; }
// Materiały z rysunkiem drewna mają kierunek słojów; płyty jednolite (plain/glass/mirror) — nie.
export function materialHasGrain(md) { return !!(md && md.kind === 'wood'); }
// Kategoria dekoru do grupowania w oknie wyboru (dla starych projektów bez pola category — heurystyka).
export function materialCategory(m) {
  if (!m) return 'uni';
  if (m.category && MATERIAL_CATEGORIES.indexOf(m.category) >= 0) return m.category;
  if (m.kind === 'glass' || m.kind === 'mirror') return 'glass';
  if (/fabric|tkanin/i.test((m.id || '') + ' ' + (m.name || ''))) return 'fabric';
  if (/concrete|marble|travertine|slate|onyx|beton|marmur|trawertyn|łupek|onyks/i.test((m.id || '') + ' ' + (m.name || ''))) return 'stone';
  if (m.kind === 'plain' && (m.thickness || 18) < 10) return 'thin';
  if (m.kind !== 'wood') return 'uni';
  const s = (m.id || '') + ' ' + (m.name || '');
  if (/sonoma|oak|dąb/i.test(s)) return 'oak';
  if (/buk|beech/i.test(s)) return 'beech';
  if (/ash|jesion/i.test(s)) return 'ash';
  if (/walnut|wenge|orzech/i.test(s)) return 'walnut';
  if (/sosna|świerk|swierk|modrzew|pine/i.test(s)) return 'pine';
  return 'exotic';
}
// Kierunek usłojenia frontu szuflady (0 = poziomo, 90 = pionowo). Stare projekty bez pola = 0.
export function drawerFrontGrain(el) { return el && el.frontGrain === 90 ? 90 : 0; }

export function emptyState(name) {
  return {
    version: PROJECT_SCHEMA_VERSION,
    name: name || 'Nowy projekt',
    units: UNITS,
    materials: clone(DEFAULT_MATERIALS),
    elements: [],
    hardware: [],
    groups: [],
    guides: [],
    lines: [],
    faces: [],
    hiddenFaces: [], // S697: usunięte twarze (klucze pętli) — nie odtwarzają się w rebuildFaces
    importedModels: {},
    handleMode: 'auto',
    noHandles: false
  };
}

export function newPanel(over) {
  return Object.assign({
    id: newId(), type: 'panel', name: 'Płyta',
    width: 600, height: 400, thickness: 18,
    materialId: DEFAULT_MATERIALS[0].id, grain: 0,
    edgeBanding: { top: true, bottom: true, left: false, right: false },
    transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
  }, over || {});
}
export function newDoor(over) {
  return Object.assign({
    id: newId(), type: 'door', name: 'Drzwi',
    width: 500, height: 700, thickness: 18,
    materialId: DEFAULT_MATERIALS[0].id, grain: 0,
    hingeCount: 2, hingeSide: 'left', hingeModel: 'blum-clip', hingeType: 'cup', handle: true, handleModel: 'bar-128-black',
    edgeBanding: { top: false, bottom: false, left: false, right: true },
    transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
  }, over || {});
}
export function newDrawer(over) {
  return Object.assign({
    id: newId(), type: 'drawer', name: 'Szuflada',
    width: 500, height: 150, depth: 400, frontThickness: 18, boardThickness: 18, bottomThickness: 16, runner: 'lm-rolkowa', connector: 'confirmat', handle: true, handleModel: 'bar-128-black',
    materialId: DEFAULT_MATERIALS[0].id, grain: 0, frontGrain: 0,
    transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
  }, over || {});
}

export function newConnection(type, pos, opts) {
  const o = opts || {};
  let variant = o.variant;
  if (type === 'eccentric') variant = variant || DEFAULT_ECCENTRIC_VARIANT;
  if (type === 'through') variant = variant || DEFAULT_THROUGH_VARIANT;
  const el = {
    id: newId(), type, name: connectionName(type, variant),
    transform: { x: (pos && pos.x) || 0, y: (pos && pos.y) || 0, z: (pos && pos.z) || 0, rx: 0, ry: 0, rz: 0 }
  };
  if (variant) el.variant = variant;
  return el;
}

// Zbiór id elementów dla zakresu eksportu/BOM: null/'all' → null (wszystko), 'selection' → zaznaczone + całe ich meble (groupId).
export function scopeIds(scope) {
  if (!scope || scope === 'all') return null;
  if (scope instanceof Set) return scope;
  if (Array.isArray(scope)) return new Set(scope);
  if (scope === 'selection') {
    const ids = new Set();
    const sel = [selectedId].concat(multiSelect || []).filter(Boolean);
    const gids = new Set();
    sel.forEach((id) => { const e = getEl(id); if (e && e.groupId) gids.add(e.groupId); });
    state.elements.forEach((e) => { if (sel.indexOf(e.id) >= 0 || (e.groupId && gids.has(e.groupId))) ids.add(e.id); });
    return ids;
  }
  return null;
}

// Kolizja prostokąta (Box3-podobny {min:{x,y,z},max:{...}}) ze ścianami działowymi (planWalls).
// Zwraca true, gdy element realnie wchodzi w ścianę (penetracja > eps mm na wszystkich osiach; dotknięcie licem = 0 → brak kolizji).
export function wallHit(box, eps) {
  const e = eps == null ? 4 : eps;
  const walls = planWalls || [];
  if (!walls.length || !box) return false;
  const roomH = (state.room && state.room.height) || 2600;
  const A = { cx: (box.min.x + box.max.x) / 2, cz: (box.min.z + box.max.z) / 2, hx: Math.abs(box.max.x - box.min.x) / 2, hz: Math.abs(box.max.z - box.min.z) / 2 };
  for (const pw of walls) {
    const y0 = pw.lintel ? Math.min(pw.y0 || 2050, roomH - 10) : 0;
    const y1 = pw.h || roomH;
    if (Math.min(box.max.y, y1) - Math.max(box.min.y, y0) <= e) continue;
    const dx = pw.x2 - pw.x1, dz = pw.z2 - pw.z1;
    const L = Math.hypot(dx, dz);
    if (L < 1) continue;
    const ux = dx / L, uz = dz / L;
    const vx = -uz, vz = ux;
    const wt = (pw.t || 120) / 2;
    const W = { cx: (pw.x1 + pw.x2) / 2, cz: (pw.z1 + pw.z2) / 2, hx: L / 2, hz: wt };
    const projA = (ax, az) => { const c = A.cx * ax + A.cz * az; const ex = Math.abs(ax) * A.hx + Math.abs(az) * A.hz; return [c - ex, c + ex]; };
    const projW = (ax, az) => { const c = W.cx * ax + W.cz * az; const ex = Math.abs(ax * ux + az * uz) * W.hx + Math.abs(ax * vx + az * vz) * W.hz; return [c - ex, c + ex]; };
    const overlap = (ax, az) => { const a = projA(ax, az), b = projW(ax, az); return Math.min(a[1], b[1]) - Math.max(a[0], b[0]); };
    if (overlap(1, 0) > e && overlap(0, 1) > e && overlap(ux, uz) > e && overlap(vx, vz) > e) return true;
  }
  return false;
}

function planSnapshot() {
  return {
    planWalls: clone(planWalls),
    planStairs: clone(planStairs),
    planLabels: clone(planLabels)
  };
}
function restorePlanSnapshot(snap) {
  if (!snap) return;
  planWalls = clone(snap.planWalls || []);
  planStairs = clone(snap.planStairs || []);
  planLabels = clone(snap.planLabels || []);
}
export function pushUndo(label) {
  if (readOnly) return;
  if (typeof hooks.onEdit === 'function') { try { hooks.onEdit(label || ''); } catch (e) {} }
  undoStack.push(clone(state));
  undoOpenings.push(clone(openings));
  undoPlan.push(planSnapshot());
  undoLabels.push(label || '');
  if (undoStack.length > 120) { undoStack.shift(); undoOpenings.shift(); undoPlan.shift(); undoLabels.shift(); }
  redoStack = [];
  redoOpenings = [];
  redoPlan = [];
  redoLabels = [];
  updateUndoButtons();
}
// S340: anulowanie nieudanego/porzuconego ruchu (Esc w trakcie rozciągania) — zdejmuje pustą migawkę undo.
export function cancelLastUndo() {
  if (!undoStack.length) return;
  undoStack.pop();
  undoLabels.pop();
  undoOpenings.pop();
  undoPlan.pop();
  updateUndoButtons();
}
// S464: reprezentant zaznaczenia grupy/zestawu — pierwszy sensowny element (płyta/drzwi/szuflada), nie łącznik.
export function selectionRepresentativeId(els) {
  const list = (els || []).filter(Boolean);
  const isConn = (e) => e.type === 'confirmat' || e.type === 'eccentric' || e.type === 'through';
  const rep = list.find((e) => !isConn(e) && ['panel', 'door', 'drawer', 'frame'].indexOf(e.type) >= 0) || list.find((e) => !isConn(e)) || list[0] || null;
  return rep ? rep.id : null;
}
// S464: migawka zaznaczenia przed undo/redo — po cofnięciu/przywróceniu wracamy do zaznaczenia (element albo cały zestaw).
function historySelectionSnapshot() {
  const el = selectedId && state && Array.isArray(state.elements) ? state.elements.find((e) => e && e.id === selectedId) : null;
  return { selectedId, multiSelect: (multiSelect || []).slice(), pickedGroup, selectionScope, groupId: el && el.groupId ? el.groupId : null, guideId: selectedGuideId }; // S465/S693
}
function restoreSelectionAfterHistory(prev) {
  selectedGuideId = null;
  if (!prev) { selectedId = null; multiSelect = []; selectionScope = 'element'; return; }
  const els = (state && Array.isArray(state.elements)) ? state.elements : [];
  const byId = (id) => els.find((e) => e && e.id === id);
  if (prev.selectedId && byId(prev.selectedId)) {
    selectedId = prev.selectedId;
    const ms = (prev.multiSelect || []).filter((id) => !!byId(id));
    multiSelect = ms.length ? ms : [selectedId];
    pickedGroup = prev.pickedGroup; selectionScope = prev.selectionScope || (prev.pickedGroup ? 'group' : 'element');
    return;
  }
  // element mógł zostać przegenerowany (zmiana typu/parametrów) — wracamy do grupy/zestawu
  if (prev.groupId && state && Array.isArray(state.groups) && state.groups.some((g) => g && g.id === prev.groupId)) {
    const members = els.filter((e) => e && e.groupId === prev.groupId);
    const repId = selectionRepresentativeId(members);
    if (repId) {
      selectedId = repId;
      multiSelect = members.map((e) => e.id);
      pickedGroup = true; selectionScope = 'group';
      return;
    }
  }
  selectedId = null;
  multiSelect = [];
  selectionScope = 'element';
  // S465: jesli nie wracamy do elementu, przywroc zaznaczona prowadnice (jesli istnieje)
  if (prev && prev.guideId && state && Array.isArray(state.guides) && state.guides.some((g) => g && g.id === prev.guideId)) selectedGuideId = prev.guideId;
}
function afterUndoRedo() {
  hooks.afterStateChange();
  if (typeof hooks.afterOpeningChange === 'function') hooks.afterOpeningChange();
}
export function undo() {
  if (readOnly || !undoStack.length) return;
  const prevSel = historySelectionSnapshot();
  const undoneLabel = undoLabels.length ? undoLabels[undoLabels.length - 1] : '';
  redoStack.push(clone(state));
  redoOpenings.push(clone(openings));
  redoPlan.push(planSnapshot());
  redoLabels.push(undoLabels.length ? undoLabels[undoLabels.length - 1] : '');
  state = undoStack.pop();
  const opSnap = undoOpenings.pop();
  if (opSnap) openings = opSnap;
  restorePlanSnapshot(undoPlan.pop());
  if (undoLabels.length) undoLabels.pop();
  restoreSelectionAfterHistory(prevSel);
  afterUndoRedo();
  if (typeof hooks.onUndo === 'function') { try { hooks.onUndo(undoneLabel); } catch (e) {} }
}
export function redo() {
  if (readOnly || !redoStack.length) return;
  const prevSel = historySelectionSnapshot();
  undoStack.push(clone(state));
  undoOpenings.push(clone(openings));
  undoPlan.push(planSnapshot());
  undoLabels.push(redoLabels.length ? redoLabels[redoLabels.length - 1] : '');
  state = redoStack.pop();
  const opSnap = redoOpenings.pop();
  if (opSnap) openings = opSnap;
  restorePlanSnapshot(redoPlan.pop());
  if (redoLabels.length) redoLabels.pop();
  restoreSelectionAfterHistory(prevSel);
  afterUndoRedo();
}
export function updateUndoButtons() {
  const bu = $('btn-undo'), br = $('btn-redo');
  // S483: stały przycisk Cofnij na telefonie — ten sam stan co #btn-undo.
  const bf = $('undo-fab'); if (bf && bu) { bf.disabled = !!bu.disabled; if (bu.title) { bf.title = bu.title; if (bf.setAttribute) bf.setAttribute('aria-label', bu.title); } }
  if (bu) {
    bu.disabled = !undoStack.length;
    const lbl = undoLabels.length ? undoLabels[undoLabels.length - 1] : '';
    bu.title = lbl ? ('Cofnij: ' + lbl) : 'Cofnij ostatnią zmianę';
  }
  if (br) {
    br.disabled = !redoStack.length;
    const lbl = redoLabels.length ? redoLabels[redoLabels.length - 1] : '';
    br.title = lbl ? ('Ponów: ' + lbl) : 'Ponów cofniętą zmianę';
  }
}
export function setState(s) { state = s; }
export function setSelectedId(id) { selectedId = id; if (id) selectedGuideId = null; }
export function setSelectedGuideId(id) { selectedGuideId = id || null; } // S424
export function clearRedo() { redoStack = []; redoOpenings = []; redoPlan = []; redoLabels = []; updateUndoButtons(); }
export function clearHistory() { undoStack = []; redoStack = []; undoLabels = []; redoLabels = []; undoOpenings = []; redoOpenings = []; undoPlan = []; redoPlan = []; }
export function setMultiSelect(arr) { multiSelect = arr; }
export function setXray(v) { xray = !!v; touchDisplaySetting('xray', xray); }
// S275: X-ray to podglad edycji - w Prezentacji meble musza byc nieprzezroczyste.
export function xrayVisible() { return !!xray; } // S735: X-ray takze w Prezentacji (jawny przelacznik w Trybie renderowania)
export function setGridSize(v) { gridSize = v; touchDisplaySetting('gridSize', v); }
export function setLayer(v) { layer = v; }
export function setCollisionResist(v) { collisionResist = v; }
export function setSnapEnabled(v) { snapEnabled = v; }
// S352: widoczność linii pomocniczych (prowadnic) - domyślnie ON, zapamiętana w localStorage.
export let showGuides = (() => { try { return localStorage.getItem(GUIDE_STORAGE_KEY) !== '0'; } catch (e) { return true; } })();
export function setShowGuides(v) {
  showGuides = !!v;
  try { localStorage.setItem(GUIDE_STORAGE_KEY, showGuides ? '1' : '0'); } catch (e) {}
}
export function guidesVisible() { return !!(showGuides && (workMode === 'construction' || workMode === 'furniture')); }
export function setWorkMode(v) { workMode = v; }
// S227: przy starcie pustego projektu (brak mebla) domyślny tryb to Pokój (furniture);
// gdy projekt ma meble, zostaje preferencja profilu (np. Mebel = construction).
export function pickStartMode(preferred, hasFurniture) {
  const p = preferred || 'furniture';
  if (!hasFurniture && p === 'construction') return 'furniture';
  return p;
}
export function setTool(v) { tool = v; }
export function setEdgeHighlight(v) { edgeHighlight = !!v; touchDisplaySetting('edgeHighlight', edgeHighlight); }
export function setBwMode(v) { bwMode = !!v; touchDisplaySetting('bwMode', bwMode); }
export function setShowFurnitureDims(v) { showFurnitureDims = !!v; touchDisplaySetting('showFurnitureDims', showFurnitureDims); }
export function setPickedGroup(v) { pickedGroup = !!v; selectionScope = pickedGroup ? 'group' : 'element'; } // S693: pickedGroup resetuje poziom do group/element
export function setSelectionScope(v) { selectionScope = (v === 'group' || v === 'kitchen') ? v : 'element'; pickedGroup = selectionScope !== 'element'; } // S693: kuchnia (cała) | grupa | element
// S419: zaznaczenie linii (zwykłych krawędzi) i płaszczyzn (twarzy) — niezależne od selectedId (elementów).
export let selectedLineIds = [];
export let selectedFaceId = null;
// S422: zaznaczone linie pomocnicze (prowadnice) — id (jak selectedLineIds dla krawędzi).
export let selectedGuideIds = [];
export function setSelectedLineIds(ids) { selectedLineIds = Array.isArray(ids) ? ids.slice() : []; }
export function setSelectedGuideIds(ids) { selectedGuideIds = Array.isArray(ids) ? ids.slice() : []; }
export function setSelectedFaceId(id) { selectedFaceId = id || null; }
export function setSelectedSegment(v) { selectedSegment = v || null; }
export function setRoom(r) { room = r; }
export function setShowRoom(v) { showRoom = v; }
// S387: globalny tryb uchwytów w projekcie ('auto' | 'none' | 'push').
export function getHandleMode() { return normalizeHandleMode(state && state.handleMode); }
export function setHandleMode(mode) { if (state) state.handleMode = normalizeHandleMode(mode); }
// S603: fronty bez uchwytów — globalny przełącznik nadpisujący uchwyty ustawione w elementach.
export function getNoHandles() { return !!(state && state.noHandles === true); }
export function setNoHandles(on) { if (state) state.noHandles = !!on; }
export function getEffectiveHandleMode() { return getNoHandles() ? NO_HANDLES_MODE : getHandleMode(); }
export function setWallColor(v) { wallColor = v; }
export function setFloorColor(v) { floorColor = v; floorPreset = ''; }
export function setFloorType(v) { floorType = v === 'tiles' ? 'tiles' : (v === 'microcement' ? 'microcement' : 'planks'); floorPreset = ''; }
export function setFloorPreset(id) {
  if (id === 'custom') { floorPreset = 'custom'; return; }
  const p = floorLib.getPreset(id);
  if (!p) { floorPreset = ''; return; }
  floorPreset = p.id;
  floorColor = p.base;
  floorType = floorLib.presetToFloorType(p);
}
export function setFloorCustomColor(v) { floorColor = v; floorPreset = 'custom'; }
export function setFloorCustomType(v) { floorType = v === 'tiles' ? 'tiles' : (v === 'microcement' ? 'microcement' : 'planks'); floorPreset = 'custom'; }
export function setWallBand(v) { wallBand = v; }
export function setBaseboard(v) { baseboard = v; }
export function setCeilingLight(v) { ceilingLight = normalizeCeilingLight(v); }
// Ściany rysowane w rzucie (wielopokojowe mieszkanie): odcinki w mm [x1,z1,x2,z2,grubość, wysokość].
export let planWalls = [];
export function addPlanWall(w) { planWalls.push(w); }
export function updatePlanWall(wall, patch) {
  if (!wall || planWalls.indexOf(wall) < 0) return null;
  Object.assign(wall, patch || {});
  return wall;
}
export function removePlanWall(wall) {
  const i = wall ? planWalls.indexOf(wall) : -1;
  if (i < 0) return null;
  return planWalls.splice(i, 1)[0];
}
export function clearPlanWalls() { planWalls = []; }
export function removeLastPlanWall() { return planWalls.pop(); }
// Schody (klatka) rysowane w rzucie: { x1, z1, x2, z2 } — obrys klatki.
export let planStairs = [];
export function setPlanStairs(list) { planStairs = list || []; }
// Nazwy pomieszczeń na rzucie: { x, z, name }.
export let planLabels = [];
export function addPlanLabel(l) { planLabels.push(l); }
export function setPlanLabels(list) { planLabels = list || []; }
export function removeLastPlanLabel() { return planLabels.pop(); }
// Tło rysunku na rzucie (architekci): { image, w, h, scale (mm/px), cx, cz, rot (deg), opacity, visible, name }.
export let planBg = null;
export function setPlanBg(bg) { planBg = bg ? clone(bg) : null; }
export function patchPlanBg(patch) { if (!planBg) return null; planBg = Object.assign({}, planBg, patch || {}); return planBg; }
export function setSlope(v) { slope = v; }
export function setSlopeAngle(v) { slopeAngle = v; }
export function setSun(s) { sun = s; }
export function setLampBrightness(v) {
  const n = (typeof v === 'number' && isFinite(v)) ? v : 1;
  lampBrightness = Math.max(0, Math.min(LAMP_BRIGHTNESS_MAX, n));
}

export let openings = [];
export function addOpening(type, wall, pos, w, opts) { const o = { id: newId('o'), type, wall, pos: pos || 0.5, open: 0 }; if (w) o.w = w; if (opts) Object.keys(opts).forEach((k) => { if (opts[k] !== undefined && opts[k] !== null) o[k] = opts[k]; }); openings.push(o); return o; }
export function getOpening(id) { return (openings || []).find((o) => o && o.id === id) || null; }
// Aktualizacja otworu w stanie (pos, w, h, sill, winType, wall...). Wartość undefined usuwa pole (np. powrót do wymiarów typu okna).
export function updateOpening(id, patch) {
  const o = getOpening(id);
  if (!o) return null;
  Object.keys(patch || {}).forEach((k) => {
    if (k === 'id') return;
    if (patch[k] === undefined) delete o[k]; else o[k] = patch[k];
  });
  return o;
}
export function removeOpening(id) {
  const i = (openings || []).findIndex((o) => o && o.id === id);
  if (i < 0) return null;
  return openings.splice(i, 1)[0];
}
export function setOpenings(list) { openings = Array.isArray(list) ? list : []; }
export function clearOpenings() { openings = []; }

// Pełny zapis projektu: elementy + ustawienia pomieszczenia, otwory i dane rzutu 2D.
export function serializeProject() {
  const data = clone(state);
  delete data._serverId;
  data.room = clone(room);
  data.showRoom = showRoom;
  data.wallColor = wallColor;
  data.floorColor = floorColor;
  data.floorType = floorType;
  data.floorPreset = floorPreset;
  data.wallBand = clone(wallBand);
  data.baseboard = clone(baseboard);
  data.ceilingLight = clone(ceilingLight);
  data.slope = slope;
  data.slopeAngle = slopeAngle;
  data.sun = clone(sun);
  data.lampBrightness = lampBrightness;
  data.openings = clone(openings);
  data.planWalls = clone(planWalls);
  data.planStairs = clone(planStairs);
  data.planLabels = clone(planLabels);
  data.planBg = planBg ? clone(planBg) : null;
  data.layers = clone(layers);
  // S201: schemat projektu — walidacja, migracja starych pól, stempel wersji.
  return normalizeProjectData(data);
}
export function resetProjectDefaults() {
  room = { width: 3000, height: 2500, depth: 4000 };
  showRoom = true;
  wallColor = '#e9e3d6';
  floorColor = '#b07a45';
  floorType = 'planks';
  floorPreset = '';
  wallBand = { enabled: false, height: 1200, color: '#a8c8d8' };
  baseboard = { enabled: true, height: 80, color: '#e8e2d6' };
  ceilingLight = normalizeCeilingLight();
  slope = 0;
  slopeAngle = 40;
  sun = { enabled: true, north: 0, hour: 12, day: 172 };
  lampBrightness = 1;
  openings = [];
  planWalls = [];
  planStairs = [];
  planLabels = [];
  planBg = null;
  setLayers(null);
}
export function applyProjectData(data) {
  if (!data) return;
  // S201: normalizacja/migracja danych projektu (stare projekty, niebezpieczne pola).
  const normalized = normalizeProject(data, { defaultMaterials: DEFAULT_MATERIALS });
  if (!normalized) return;
  resetEmptyHint();
  data = normalized;
  selectedGuideId = null; // S424: nowy projekt/wczytanie czysci zaznaczona linie
  if (data.room && typeof data.room === 'object') room = clone(data.room);
  if (typeof data.showRoom === 'boolean') showRoom = data.showRoom;
  if (typeof data.wallColor === 'string') wallColor = data.wallColor;
  if (typeof data.floorColor === 'string') floorColor = data.floorColor;
  if (data.floorType === 'tiles' || data.floorType === 'planks' || data.floorType === 'microcement') floorType = data.floorType;
  if (typeof data.floorPreset === 'string' && (data.floorPreset === 'custom' || floorLib.getPreset(data.floorPreset))) floorPreset = data.floorPreset;
  else floorPreset = '';
  if (data.wallBand && typeof data.wallBand === 'object') wallBand = clone(data.wallBand);
  if (data.baseboard && typeof data.baseboard === 'object') baseboard = clone(data.baseboard);
  ceilingLight = normalizeCeilingLight(data.ceilingLight);
  if (typeof data.slope === 'number') slope = data.slope;
  if (typeof data.slopeAngle === 'number') slopeAngle = data.slopeAngle;
  if (data.sun && typeof data.sun === 'object') sun = clone(data.sun);
  if (typeof data.lampBrightness === 'number' && isFinite(data.lampBrightness)) setLampBrightness(data.lampBrightness);
  openings = Array.isArray(data.openings) ? clone(data.openings) : [];
  planWalls = Array.isArray(data.planWalls) ? clone(data.planWalls) : [];
  planStairs = Array.isArray(data.planStairs) ? clone(data.planStairs) : [];
  planLabels = Array.isArray(data.planLabels) ? clone(data.planLabels) : [];
  if ('planBg' in data) {
    const pb = data.planBg;
    if (pb && pb.image) planBg = clone(pb);
    else if (pb && typeof pb === 'object' && planBg) planBg = Object.assign({}, planBg, pb, { image: planBg.image });
    else planBg = null;
  } else {
    planBg = null;
  }
  setLayers(data.layers);
  setState(data);
}

export function download(filename, text, mime) {
  const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 200);
}

export function setUser(t, u) {
  token = t; username = u;
  try {
    if (t) { localStorage.setItem('stolarz_token', t); localStorage.setItem('stolarz_user', u); }
    else { localStorage.removeItem('stolarz_token'); localStorage.removeItem('stolarz_user'); }
  } catch (e) {}
  if (DEMO) {
    $('user-name').textContent = 'Tryb demo';
    $('btn-login').classList.add('hidden');
    $('btn-register').classList.add('hidden');
    $('btn-logout').classList.add('hidden');
    return;
  }
  $('user-name').textContent = u || 'niezalogowany';
  $('btn-login').classList.toggle('hidden', !!t);
  $('btn-register').classList.toggle('hidden', !!t);
  $('btn-logout').classList.toggle('hidden', !t);
}
