// S381: PRZYKŁAD "Kuchnia WOW (2026)" v2 — Wariant 1 "Cicha oliwka + trawertyn" (warm minimal / quiet luxury).
// Ściana robocza (tył): 3 słupki dąb fluted #B58A5E (lodówka, piekarnik+mikrofala, spiżarka) + zabudowa dolna w głębokiej oliwce #4F5B45,
// blat ciemne lastryko #2E2D2A 20 mm (faza 45°), backslash: płyta trawertynu honowanego #D8C7AE 10 mm od blatu do sufitu,
// autorska witryna dębowa z ryflowanym szkłem, 2 półkami, LED 2700 K i ceramiką (ecru/terakota/grafit), wnęka ekspresu (fluted + LED),
// 3 opalowe pendanty Ø28 cm w mosiądzu 78 cm nad stołem, kinkiet nad dębową półką na ukrytych mosiężnych wspornikach.
import * as store from './store.js';
import * as kitchen from './kitchen.js';
import * as decorations from './decorations.js';
import * as i18n from './i18n.js';

export const KUCHNIA_WOW_NAME = 'Kuchnia WOW (2026)';
export const KUCHNIA_WOW_SLUG = 'kuchnia-wow';
export const KUCHNIA_WOW_ROOM = { width: 4200, depth: 4000, height: 2600 };
export const KUCHNIA_WOW_MATERIAL = 'm-olive18';          // głęboka oliwka #4F5B45 (mat)
export const KUCHNIA_WOW_FLUTED = 'm-oak-fluted18';        // dąb fluted #B58A5E — tylko słupki i wnęka
export const KUCHNIA_WOW_FRAME_MATERIAL = 'm-oak-honey18'; // dąb olejowany #B58A5E — witryna, półki, wsporniki
export const KUCHNIA_WOW_TOP_MATERIAL = 'm-terrazzo18';    // ciemne lastryko #2E2D2A (spokojne chipsy)
export const KUCHNIA_WOW_SLAB_MATERIAL = 'm-travertine-slab10'; // trawertyn honowany #D8C7AE, płyta 10 mm
export const KUCHNIA_WOW_GLASS_MATERIAL = 'm-glass-reeded';     // szkło ryflowane (reeded) do witryny
export const KUCHNIA_WOW_BRASS_MATERIAL = 'm-brass18';          // mosiądz szczotkowany #B08D57 (profil Gola 20 mm)
export const KUCHNIA_WOW_GOLA = { height: 20, thickness: 14 };  // S385: Gola 20 mm wpuszczona pod blat (zamiast 80 mm czarnej szpary)
export const KUCHNIA_WOW_FLOOR_PRESET = 'herringbone-calm';     // jodełka dębowa #A97C50 (mniej kontrastu)
export const KUCHNIA_WOW_HANDLE_BASE = 'gola-brass';       // mosiężny profil Gola (zlew + szuflady)
export const KUCHNIA_WOW_HANDLE_PUSH = 'push';             // push / tip-on (góra, słupki, pozostałe dolne)
export const KUCHNIA_WOW_BACKSPLASH = { material: KUCHNIA_WOW_SLAB_MATERIAL, color: '#d8c7ae', thickness: 10, top: 2600 };
export const KUCHNIA_WOW_PALETTE = {
  olive: '#4f5b45', walls: '#e9e2d4', ceiling: '#f1ece2', oak: '#b58a5e', terrazzo: '#2e2d2a', travertine: '#d8c7ae',
  floor: '#a97c50', brass: '#b08d57', black: '#1f1f1d', sink: '#3b3c38', linen: '#d9cebc',
  ecru: '#d8c7ae', terracotta: '#b5643c', graphite: '#3b3c38'
};
export const KUCHNIA_WOW_WINDOW = { wall: 'left', winType: 'double', w: 1600, h: 1500, sill: 850, centerZ: 300 };
export const KUCHNIA_WOW_DOOR = { wall: 'front', pos: 0.78, w: 900 };
export const KUCHNIA_WOW_COUNTER_Y = kitchen.TOP_BOTTOM + 20; // blat 20 mm: 821 + 20 = 841
export const KUCHNIA_WOW_TALL_WIDTHS = { fridge: 600, oven: 600, pantry: 550 };
export const KUCHNIA_WOW_VITRINE = { x0: -330, x1: 470, y0: 1450, depth: 350, frame: 25, shelf: 20, shelves: 2, glass: 2 };
export const KUCHNIA_WOW_PENDANT = { diameter: 270, aboveTable: 780, tableY: 760, count: 3 }; // S385: Ø27 cm, 78 cm nad blatem

const W = KUCHNIA_WOW_ROOM.width;
const D = KUCHNIA_WOW_ROOM.depth;
const H = KUCHNIA_WOW_ROOM.height;
const WALL_T = kitchen.WALL_T;
const Y = KUCHNIA_WOW_COUNTER_Y;
const WALL_X = W / 2 - WALL_T;       // lico ściany prawej (2080)
const WALL_BACK_Z = -D / 2 + WALL_T; // lico ściany tylnej (-1980)
const RUN_UPPER_OFFSET = 2550;       // S719: puste miejsce górne 2550 mm (górne szafki startują za witryną 1750..2550)
const EB_ALL = { top: true, bottom: true, left: true, right: true };
const EB_NONE = { top: false, bottom: false, left: false, right: false };

// Styl pomieszczenia (setSampleBand): ciepła kredowa biel #E9E2D4, jodełka #A97C50; backslash to płyta 3D (nie pas płytek).
export function kuchniaWowStyle() {
  return {
    wall: KUCHNIA_WOW_PALETTE.walls,
    floor: KUCHNIA_WOW_PALETTE.floor,
    type: 'planks',
    preset: KUCHNIA_WOW_FLOOR_PRESET,
    ceilingLight: null,
    band: { enabled: false, height: 1200, color: KUCHNIA_WOW_PALETTE.travertine }
  };
}

export function kuchniaWowWindow() {
  return {
    type: 'window', wall: KUCHNIA_WOW_WINDOW.wall,
    pos: (KUCHNIA_WOW_WINDOW.centerZ + D / 2) / D,
    w: KUCHNIA_WOW_WINDOW.w, h: KUCHNIA_WOW_WINDOW.h, sill: KUCHNIA_WOW_WINDOW.sill,
    winType: KUCHNIA_WOW_WINDOW.winType
  };
}
export function kuchniaWowDoor() {
  return { type: 'door', wall: KUCHNIA_WOW_DOOR.wall, pos: KUCHNIA_WOW_DOOR.pos, w: KUCHNIA_WOW_DOOR.w };
}

// Nowe materiały (S381) — gdy projekt wczytany z dysku ich nie ma, dokładamy z DEFAULT_MATERIALS.
export const WOW_MATERIAL_IDS = ['m-olive18', 'm-oak-fluted18', 'm-oak-honey18', 'm-terrazzo18', 'm-travertine-slab10', 'm-glass-reeded', 'm-brass18', 'm-microcement18', 'm-beige-mat18'];
export function ensureWowMaterials() {
  if (!Array.isArray(store.state.materials)) store.state.materials = [];
  WOW_MATERIAL_IDS.forEach((id) => {
    if (store.state.materials.some((m) => m.id === id)) return;
    const def = (store.DEFAULT_MATERIALS || []).find((m) => m.id === id);
    if (def) store.state.materials.push(Object.assign({}, def));
  });
}

function mkItem(type, width, extra) {
  const tp = kitchen.KITCHEN_TYPES.find((t) => t.key === type);
  if (!tp) return null;
  const it = { id: store.newId('k'), type, width: width || tp.w, height: tp.h, depth: tp.d };
  if (tp.params && tp.params.doors != null) it.doors = tp.params.doors;
  if (type === 'sink') it.sinkDecor = true;
  if (extra) Object.assign(it, extra);
  return it;
}

// Panel/półka: rx = -PI/2 → płyta pozioma (width = X, height = Z, thickness = Y); rx = 0 → płyta pionowa (width X, height Y, thickness Z).
function addBoard(name, x, yCenter, z, w, d, t, matId, rx, noCollide) {
  const el = {
    id: store.newId(), type: 'panel', name, width: w, height: d, thickness: t, materialId: matId || KUCHNIA_WOW_FRAME_MATERIAL,
    grain: 0, edgeBanding: EB_ALL, transform: { x, y: yCenter, z, rx: rx == null ? -Math.PI / 2 : rx, ry: 0, rz: 0 }
  };
  if (noCollide) el.noCollide = true;
  store.state.elements.push(el);
  return el;
}

// Taśma LED (panel z flagą light) — ciepły COB 2700 K, domyślnie wg pory dnia (S407: dzień OFF, noc ON).
function addLed(name, x, y, z, w, matId, scale, ledH, ledT) {
  const el = {
    id: store.newId(), type: 'panel', name, width: w, height: ledH || 16, thickness: ledT || 14, materialId: matId || KUCHNIA_WOW_FRAME_MATERIAL, grain: 0,
    light: true, lightKind: 'cob', lightScale: scale == null ? 0.4 : scale, lightSensor: 'none', lightPsu: 'none', lightDimmer: true,
    edgeBanding: EB_NONE, noCollide: true, transform: { x, y, z, rx: 0, ry: 0, rz: 0 }
  };
  store.state.elements.push(el);
  return el;
}

// Element dekoracji (GLB, sprzęt proceduralny lub autorska procedura 'wow-'). Obroty w radianach.
function addDecor(decId, x, y, z, ry, over) {
  const o = over || {};
  const rad = ry || 0;
  if (String(decId).indexOf('wow-') === 0) {
    const w = o.w || 240, h = o.h || 240, d = o.d || w;
    const el = {
      id: store.newId(), type: 'appliance', appliance: decId, name: o.name || decId, materialId: KUCHNIA_WOW_FRAME_MATERIAL,
      width: w, height: h, depth: d, grain: 0, noCollide: true,
      transform: { x, y: o.hanging ? H : (y || 0), z, rx: 0, ry: rad, rz: 0 }
    };
    ['color', 'fill', 'lightOn', 'lightTemp'].forEach((k) => { if (o[k] !== undefined) el[k] = o[k]; });
    store.state.elements.push(el);
    return el;
  }
  const dec = decorations.decorationById(decId);
  if (!dec) return null;
  let el;
  if (dec.proc) {
    el = {
      id: store.newId(), type: 'appliance', appliance: dec.proc, name: i18n.t(dec.labelKey),
      materialId: dec.materialId || KUCHNIA_WOW_MATERIAL,
      width: dec.width || 600, height: dec.height || 200, depth: dec.depth || 500, grain: 0,
      transform: { x, y: dec.hanging ? H : (y || 0), z, rx: 0, ry: rad, rz: 0 }
    };
    ['art', 'color', 'frame', 'matte', 'faucetType', 'faucetMount', 'faucetColor', 'sinkType', 'sinkColor', 'lightOn'].forEach((k) => {
      if (o[k] !== undefined) el[k] = o[k]; else if (dec[k] !== undefined) el[k] = dec[k];
    });
  } else {
    el = {
      id: store.newId(), type: 'model', model: dec.model, name: i18n.t(dec.labelKey),
      materialId: KUCHNIA_WOW_MATERIAL, width: dec.width || 200, height: dec.height || 200, depth: dec.depth || 200, grain: 0,
      flat: !!dec.flat, hanging: !!dec.hanging,
      transform: { x, y: dec.hanging ? H : (y || 0), z, rx: 0, ry: rad, rz: 0 }
    };
    if (dec.rot) el.rot = { rx: ((dec.rot.rx || 0) * Math.PI) / 180, ry: ((dec.rot.ry || 0) * Math.PI) / 180, rz: ((dec.rot.rz || 0) * Math.PI) / 180 };
  }
  if (o.w) el.width = o.w;
  if (o.h) el.height = o.h;
  if (o.d) el.depth = o.d;
  el.noCollide = true; // dekoracje poza kolizjami DRC — jak w kuchni szałwiowej
  store.state.elements.push(el);
  return el;
}

// Po wstawieniu kuchni: fronty słupków → dąb fluted + push; zmywarka → oliwka mat + push; LED szafek wg pory dnia (S407).
function styleWowFronts(itemIds) {
  const gById = new Map((store.state.groups || []).map((g) => [g.id, g]));
  (store.state.elements || []).forEach((e) => {
    if (!e) return;
    if (e.light === true) { // S385: LED pod szafką schowany za rancikiem (cofnięty 45 mm) i ×0.5 (0.18) — nie wypala backslashu
      e.lightKind = 'cob'; // S407: bez wymuszania lightOn — dzień OFF, noc ON
      const lg = e.groupId ? store.getGroup(e.groupId) : null;
      if (lg && lg.kitchenRun) { e.lightScale = 0.18; e.transform.z -= 45; }
      return;
    }
    if (!e.groupId) return;
    const g = gById.get(e.groupId);
    if (!g || !g.kitchenRun) return;
    if (itemIds.tall.has(g.kitchenItemId) && (e.type === 'door' || e.type === 'drawer')) {
      e.materialId = KUCHNIA_WOW_FLUTED;
      e.grain = 0;
      e.frontStyle = 'flat';
      if (!e.handleModel) e.handleModel = KUCHNIA_WOW_HANDLE_PUSH; // fronty słupka AGD — otwieranie push
    }
    if (g.kitchenPart === 'plinth' && e.type === 'panel') e.materialId = 'm-black18'; // S381: spójny czarny cokół (Gola) pod całą zabudową, jak cokół zmywarki
    if (g.kitchenItemId === itemIds.dw && e.appliance === 'dishwasher') {
      e.materialId = KUCHNIA_WOW_MATERIAL;
      e.finish = 'mat';
      e.handleModel = KUCHNIA_WOW_HANDLE_PUSH; // zmywarka bez widocznego uchwytu (push), Gola tylko zlew + szuflady
    }
  });
}

// ── Ciąg kuchenny: tył, od lewej 3 słupki fluted (600+600+550) + zabudowa dolna 2400; górne: szafka 600 + okap 600 ──
function buildWowRun() {
  const UP_H = H - kitchen.WALL_BASE_Y; // 1150 — do sufitu
  const PUSH = KUCHNIA_WOW_HANDLE_PUSH, GOLA = KUCHNIA_WOW_HANDLE_BASE;
  const tallFridge = mkItem('fridge', KUCHNIA_WOW_TALL_WIDTHS.fridge, { height: H, handleModel: PUSH });
  const tallOven = mkItem('tall-oven', KUCHNIA_WOW_TALL_WIDTHS.oven, { height: H, agdConfig: 'oven+microwave', handleModel: PUSH });
  const tallPantry = mkItem('tall', KUCHNIA_WOW_TALL_WIDTHS.pantry, { height: H, doors: 2, drawers: 0, shelfCount: 5, handleModel: PUSH });
  // S385: bez uchwytów na frontach — mosiężny profil Gola 20 mm montujemy osobno pod blatem (buildGola), reszta push
  const sink = mkItem('sink', 800, { sinkType: 'ceramic', sinkColor: 'graphite', handleModel: PUSH });
  const dw = mkItem('dishwasher', 600, { handleModel: PUSH });
  const drawers = mkItem('drawers', 600, { drawers: 4, handleModel: PUSH });
  const cargo = mkItem('cargo-400', 400, { handleModel: PUSH });
  const emptyTop = mkItem('empty-top', RUN_UPPER_OFFSET, { height: UP_H }); // S719: zamiast upperOffset
  const wallDoor = mkItem('wall-door', 600, { doors: 2, height: UP_H, handleModel: PUSH, underLightType: 'cob' });
  const hood = mkItem('hood', 600, { doors: 2, height: UP_H, handleModel: PUSH, hood: true, underLight: false });

  const run = {
    wall: 'back', offset: 0, upperOffset: 0, alignEnd: false,
    ceilingHeight: H,
    items: [tallFridge, tallOven, tallPantry, sink, dw, drawers, cargo, emptyTop, wallDoor, hood],
    material: KUCHNIA_WOW_MATERIAL, bodyMaterial: KUCHNIA_WOW_MATERIAL, topMaterial: KUCHNIA_WOW_TOP_MATERIAL,
    frontStyle: 'flat', frontProfile: 'rect', finish: 'mat',
    blatMode: 'monolith', blatPreset: 'kamien20', topThickness: 20, blatEdge: 'chamfer45', blatJoint: 'butt'
  };
  kitchen.setKitchenRun(run);
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  styleWowFronts({ tall: new Set([tallFridge.id, tallOven.id, tallPantry.id]), dw: dw.id });
  return { run, tallFridge, tallOven, tallPantry, dw };
}

// ── Profil Gola 20 mm (mosiądz #B08D57) pod blatem: strefa zlewu 800 i szuflady 600 — zamyka szczelinę nad frontami ──
function buildGola() {
  const G = KUCHNIA_WOW_GOLA;
  [[70, 800, 'Profil Gola 20 mm (mosiądz) — zlew'], [1370, 600, 'Profil Gola 20 mm (mosiądz) — szuflady']].forEach(([cx, w, nm]) => {
    store.state.elements.push({
      id: store.newId(), type: 'panel', name: nm, width: w, height: G.height, thickness: G.thickness, materialId: KUCHNIA_WOW_BRASS_MATERIAL,
      grain: 0, edgeBanding: EB_NONE, noCollide: true, transform: { x: cx, y: Y - 20 - G.height / 2, z: WALL_BACK_Z + 620 - G.thickness / 2, rx: 0, ry: 0, rz: 0 } // wpuszczony w krawędź blatu (lico -1360), 20 mm pod blatem
    });
  });
}

// ── Backslash: jedna płyta trawertynu honowanego #D8C7AE, 10 mm, od blatu (841) do sufitu (2600), szer. 2410 ──
function buildBackslashSlab() {
  const x0 = -330, x1 = WALL_X; // od końca słupków do prawej ściany
  const h = KUCHNIA_WOW_BACKSPLASH.top - Y;
  return addBoard('Backslash — trawertyn honowany (płyta 10 mm)', (x0 + x1) / 2, Y + h / 2, WALL_BACK_Z + 5, x1 - x0, h, KUCHNIA_WOW_BACKSPLASH.thickness, KUCHNIA_WOW_SLAB_MATERIAL, 0, true);
}

// ── Witryna dębowa (bohater): rama dąb #B58A5E 25 mm, szkło ryflowane, 2 półki dębowe, 3× LED 2700 K, ceramika ecru/terakota/grafit ──
function buildVitrine() {
  const V = KUCHNIA_WOW_VITRINE;
  const FR = KUCHNIA_WOW_FRAME_MATERIAL;
  const zf = WALL_BACK_Z, cx = (V.x0 + V.x1) / 2, d = V.depth, fr = V.frame;
  const yb = V.y0, yt = H, innerX0 = V.x0 + fr, innerX1 = V.x1 - fr; // wnętrze -305..445
  const inW = innerX1 - innerX0, inY0 = yb + fr, inY1 = yt - fr;      // 1475..2575
  // rama zewnętrzna
  addBoard('Witryna — bok lewy (dąb)', innerX0 - fr / 2, (yb + yt) / 2, zf + d / 2, fr, yt - yb, d, FR, 0, true);
  addBoard('Witryna — bok prawy (dąb)', innerX1 + fr / 2, (yb + yt) / 2, zf + d / 2, fr, yt - yb, d, FR, 0, true);
  addBoard('Witryna — góra (dąb)', cx, yt - fr / 2, zf + d / 2, V.x1 - V.x0, d, fr, FR, -Math.PI / 2, true);
  addBoard('Witryna — dół (dąb)', cx, yb + fr / 2, zf + d / 2, V.x1 - V.x0, d, fr, FR, -Math.PI / 2, true);
  addBoard('Witryna — tył (dąb)', cx, (inY0 + inY1) / 2, zf + 6, inW, inY1 - inY0, 10, FR, 0, true);
  // 2 półki dębowe 20 mm na 1/3 i 2/3 wysokości (górne płaszczyzny: 1837 i 2202)
  const s1 = 1837, s2 = 2202, shelfD = d - 24;
  addBoard('Witryna — półka dolna (dąb)', cx, s1 - V.shelf / 2, zf + 10 + shelfD / 2, inW, shelfD, V.shelf, FR, -Math.PI / 2, true);
  addBoard('Witryna — półka górna (dąb)', cx, s2 - V.shelf / 2, zf + 10 + shelfD / 2, inW, shelfD, V.shelf, FR, -Math.PI / 2, true);
  // szkło ryflowane: 2 skrzydła 372×1094 (5 mm), ukryte zawiasy (hingeCount 0), otwieranie push
  [[-116, 'lewe', 'left'], [256, 'prawe', 'right']].forEach(([dx, nm, hs]) => {
    store.state.elements.push({
      id: store.newId(), type: 'door', doorType: 'swing', name: 'Witryna — szkło ryflowane (' + nm + ')', width: 372, height: 1094, thickness: 5,
      materialId: KUCHNIA_WOW_GLASS_MATERIAL, grain: 0, hingeCount: 0, hingeSide: hs, handle: false, handleModel: KUCHNIA_WOW_HANDLE_PUSH, // ukryte zawiasy i brak klamki (scena nie rysuje dźwigni przy handle:false)
      edgeBanding: EB_NONE, noCollide: true, transform: { x: dx, y: (inY0 + inY1) / 2, z: zf + d + 2.5, rx: 0, ry: 0, rz: 0 }
    });
  });
  // S385: LED wpuszczone w półki — profil aluminiowy pod przednią krawędzią (cofnięty), emisja w dół, ×0.45, bez czarnych końcówek
  const frontEdge = zf + 10 + shelfD;
  vitrineLed('Witryna — LED 2700 K (góra)', cx, yt - fr, zf + d, inW, 0.22);
  vitrineLed('Witryna — LED 2700 K (półka dolna)', cx, s1 - V.shelf, frontEdge, inW, 0.15);
  vitrineLed('Witryna — LED 2700 K (półka górna)', cx, s2 - V.shelf, frontEdge, inW, 0.15);
  // ceramika 5–7 szt.: ecru / terakota #B5643C / grafit #3B3C38 (na 1/3 i 2/3 wysokości, nie w rzędzie)
  const EC = KUCHNIA_WOW_PALETTE.ecru, TE = KUCHNIA_WOW_PALETTE.terracotta, GR = KUCHNIA_WOW_PALETTE.graphite;
  const dz = zf + 185;
  addDecor('wow-jar', -170, inY0, dz, 0, { w: 200, h: 300, d: 200, color: GR, name: 'Słój grafit' });
  addDecor('wow-vase', 40, inY0, dz, 0.3, { w: 200, h: 315, d: 200, color: EC, name: 'Wazon ecru' });
  addDecor('wow-bowl', 240, inY0, dz - 20, 0, { w: 250, h: 125, d: 250, color: TE, name: 'Misa terakota' });
  addDecor('wow-bowl', -170, s1, dz, 0, { w: 230, h: 115, d: 230, color: TE, name: 'Misa terakota' });
  addDecor('wow-bottle', 10, s1, dz, 0, { w: 140, h: 310, d: 140, color: GR, name: 'Karafka grafit' });
  addDecor('wow-cup', 200, s1, dz, 0, { w: 120, h: 135, d: 110, color: EC, name: 'Kubek ecru' });
  addDecor('wow-bowl', -60, s2, dz, 0, { w: 220, h: 110, d: 220, color: TE, name: 'Misa terakota' });
}

// Profil LED witryny: aluminiowy profil 10 mm pod krawędzią + cienka taśma COB 2700 K emitująca w dół (×0.45 mocy).
function vitrineLed(nm, cx, yBottom, zEdge, innerW, scale) {
  const w = innerW - 30;
  // profil 14×18 mm przy przedniej krawędzi (wpuszczony w półkę), taśma 8 mm schowana za rancikiem — emisja tylko w dół
  addBoard(nm + ' — profil aluminiowy', cx, yBottom - 7, zEdge - 10, w, 18, 14, 'm-silver18', -Math.PI / 2, true);
  addLed(nm, cx, yBottom - 18, zEdge - 16, w - 24, KUCHNIA_WOW_FRAME_MATERIAL, scale, 8, 8);
}

// ── Wnęka na ekspres (prawy koniec blatu): boki + góra z dębu fluted, LED pod górą, ekspres równo z frontem ──
function buildCoffeeNiche() {
  const yC = Y + 285.5;
  addBoard('Nisza ekspresu — bok lewy (dąb fluted)', 1688, yC, WALL_BACK_Z + 175, 18, 571, 350, KUCHNIA_WOW_FLUTED, 0, true);
  addBoard('Nisza ekspresu — bok prawy (dąb fluted)', 2071, yC, WALL_BACK_Z + 175, 18, 571, 350, KUCHNIA_WOW_FLUTED, 0, true);
  addBoard('Nisza ekspresu — góra (dąb fluted)', 1888.5, 1412, WALL_BACK_Z + 175, 383, 350, 18, KUCHNIA_WOW_FLUTED, -Math.PI / 2, true);
  addLed('Nisza ekspresu — LED 2700 K', 1879, 1398, WALL_BACK_Z + 250, 340, KUCHNIA_WOW_FLUTED, 0.18, 8, 8); // S385: cienka, cofnięta taśma (×0.5), bez widocznego paska
  addDecor('ekspres-do-kawy', 1880, Y, -1775, 0, { w: 340, h: 320, d: 290 }); // przód równo z krawędzią wnęki
}

// ── Prawa ściana: gładka (bez lameli), jedna dębowa półka 2400×200×25 na 3 mosiężnych wspornikach + kinkiet ──
function buildOpenShelf() {
  const FR = KUCHNIA_WOW_FRAME_MATERIAL;
  const topY = 1420, thickness = 25, depth = 200, len = 2400, cz = 100;
  addBoard('Półka otwarta (dąb 2400)', WALL_X - depth / 2, topY - thickness / 2, cz, depth, len, thickness, FR, -Math.PI / 2, true);
  [-900, 100, 1100].forEach((z) => addDecor('wow-bracket', WALL_X - 90, topY - thickness - 150, z, 0, { w: 30, h: 150, d: 180, name: 'Wspornik mosiężny' }));
  addDecor('wow-sconce', WALL_X - 90, 1700, cz, -Math.PI / 2, { w: 150, h: 260, d: 180, name: 'Kinkiet mosiężny (opal 2700 K)' }); // S385: oprawa na wys. 1,7–1,96 m — plama światła ma źródło
  const SX = WALL_X - 130, SY = topY;
  const EC = KUCHNIA_WOW_PALETTE.ecru, TE = KUCHNIA_WOW_PALETTE.terracotta, GR = KUCHNIA_WOW_PALETTE.graphite;
  addDecor('wow-olive-branch', SX - 10, SY, -820, 0, { w: 360, h: 760, d: 320, color: EC, name: 'Gałąź oliwna (wazon ecru)' });
  addDecor('wow-vase', SX, SY, -480, 0.2, { w: 220, h: 370, d: 220, color: TE, name: 'Wazon terakota' });
  addDecor('wow-bowl', SX - 10, SY, -200, 0, { w: 280, h: 140, d: 280, color: GR, fill: 'olives', name: 'Misa grafit (oliwki)' });
  addDecor('dzbanek', SX - 20, SY, 90, -Math.PI / 2, { w: 200, h: 270, d: 170 });
  addDecor('wow-jar', SX, SY, 360, 0, { w: 170, h: 300, d: 170, color: EC, name: 'Słój ecru' });
  addDecor('wow-cup', SX, SY, 540, 0, { w: 120, h: 130, d: 110, color: GR, name: 'Kubek grafit' });
}

// ── Strefa jadalna: stół 1400×800, 4 krzesła, gładki len #D9CEBC, misa z oliwkami, świece, 3 opalowe pendanty ──
function buildDining() {
  const TX = -250, TZ = 1050;
  addDecor('stol-jadalniany', TX, 0, TZ, 0, { w: 1400, h: 760, d: 800 });
  addDecor('bieznik', TX, 760, TZ, 0, { w: 1100, h: 10, d: 360, color: KUCHNIA_WOW_PALETTE.linen });
  addDecor('krzeslo-jadalniane', TX - 380, 0, TZ - 520, 0, { w: 460, h: 860, d: 520 });
  addDecor('krzeslo-jadalniane', TX + 120, 0, TZ - 520, 0, { w: 460, h: 860, d: 520 });
  addDecor('krzeslo-jadalniane', TX - 380, 0, TZ + 520, 180, { w: 460, h: 860, d: 520 });
  addDecor('krzeslo-jadalniane', TX + 120, 0, TZ + 520, 180, { w: 460, h: 860, d: 520 });
  addDecor('wow-bowl', TX + 120, 768, TZ, 0, { w: 320, h: 130, d: 320, color: KUCHNIA_WOW_PALETTE.ecru, fill: 'olives', name: 'Misa ecru (oliwki)' });
  addDecor('swiece', TX - 250, 768, TZ - 20, 0, { w: 200, h: 150, d: 200 });
  // 3 identyczne opalowe pendanty Ø28 cm z mosiądzem — dół klosza 78 cm nad blatem stołu (760 + 780 = 1540)
  const pEnd = KUCHNIA_WOW_PENDANT.tableY + KUCHNIA_WOW_PENDANT.aboveTable;
  const pH = H - pEnd;
  [-500, -200, 100].forEach((x) => addDecor('wow-pendant', x, 0, TZ, 0, { w: KUCHNIA_WOW_PENDANT.diameter, h: pH, d: KUCHNIA_WOW_PENDANT.diameter, hanging: true, name: 'Lampa wisząca opal (mosiądz)' })); // jedna linia, pełne klosze w kadrze hero
}

// ── Stylizacja blatu, podłogi i ścian (bez kolorowych akcentów: oliwki, ceramika, len, dąb) ──
function buildStyling() {
  const CZ = WALL_BACK_Z + 310;
  // deska + chleb (strefa przygotowania, nad zmywarką)
  addDecor('deska-do-krojenia', 600, Y, WALL_BACK_Z + 150, 0, { w: 420, h: 34, d: 230 });
  addDecor('chleb', 600, Y + 34, WALL_BACK_Z + 150, 6, { w: 105, h: 95, d: 220 });
  // ceramiczny słój ecru na przybory + misa terakota przy zlewie
  addDecor('wow-jar', 940, Y, WALL_BACK_Z + 190, 0, { w: 170, h: 250, d: 170, color: KUCHNIA_WOW_PALETTE.ecru, name: 'Słój ecru (przybory)' });
  addDecor('wow-bowl', -190, Y, WALL_BACK_Z + 220, 0, { w: 240, h: 120, d: 240, color: KUCHNIA_WOW_PALETTE.terracotta, name: 'Misa terakota' });
  // ramka 4 mm wokół zlewu (#3B3C38) — czyta się na spokojniejszym lastryku
  addDecor('wow-sinkframe', 70, Y, -1630, 0, { w: 572, h: 6, d: 472, color: '#3b3c38', name: 'Ramka zlewu 4 mm (grafit)' });
  // bateria mosiężna high-arc przy zlewie; indukcja czarna pod okapem
  addDecor('bateria', 70, Y, WALL_BACK_Z + 130, 0, { faucetType: 'high-arc', faucetMount: 'deck', faucetColor: 'brass' });
  addDecor('kuchenka-indukcyjna', 1370, Y, CZ, 0);
  // obraz botaniczny na ścianie lewej (neutralny) + duży wazon ecru z gałęziami oliwnymi przy prawej ścianie
  addDecor('obraz-botanika', -WALL_X + 26, 1500, 1550, Math.PI / 2, { w: 600, h: 780, d: 42 });
  // S385: duży wazon podłogowy usunięty z kadru hero (gałąź oliwna zostaje w wazonie na półce)
}

// Buduje całą scenę kuchni WOW v2 (pokój + okno + drzwi + ciąg + witryna + dekoracje). Zwraca ciągi kuchni.
export function buildKuchniaWow() {
  ensureWowMaterials();
  store.setRoom({ width: W, height: H, depth: D });
  store.clearOpenings();
  const w = kuchniaWowWindow();
  store.addOpening(w.type, w.wall, w.pos, w.w, { w: w.w, h: w.h, sill: w.sill, winType: w.winType });
  const d = kuchniaWowDoor();
  store.addOpening(d.type, d.wall, d.pos, d.w);

  buildWowRun();
  buildGola();
  buildBackslashSlab();
  buildVitrine();
  buildCoffeeNiche();
  buildOpenShelf();
  buildDining();
  buildStyling();
  const runs = kitchen.getKitchenRuns();
  if (runs[0]) kitchen.setActiveKitchenRun(runs[0].id);
  return runs;
}
