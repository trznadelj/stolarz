// S442: kuchnie referencyjne — partia 1 (#01 biały minimalizm z wyspą, #03 oliwka z mosiądzem,
// #07 mała kuchnia L, #09 japandi z trawertynem). Dane wg stolarz-kuchnie-ref.md.
// Moduł buduje pokój + ciągi kuchenne (kitchen.js) + AGD + dekoracje/tekstylia; rejestrowany w app.js jak WOW.
import * as store from './store.js';
import * as kitchen from './kitchen.js';
import * as decorations from './decorations.js';
import * as i18n from './i18n.js';
import { applySampleShot } from './shot-library.js'; // S494: start eye-level z biblioteki kadrów (hero 28–35 mm)
import { getMicroSize, setMicroSize } from './materials.js'; // S503: lzejsze PBR (512 px) przy ladowaniu kuchni ref

const WALL_T = kitchen.WALL_T;

function mdef(id, name, color, price) {
  return { id, name, thickness: 18, kind: 'plain', color, price: price || 52, category: 'uni' };
}
export const REF_MATERIALS = [
  mdef('m-ref-01-front', 'Biel matowa (kuchnia #01)', '#F2EFE9', 58),
  mdef('m-ref-01-island', 'Biel wyspy (kuchnia #01)', '#ECE7DE', 58),
  mdef('m-ref-01-top', 'Trawertyn ciepły (kuchnia #01)', '#E4D7C3', 120),
  mdef('m-ref-03-front', 'Oliwka matowa (kuchnia #03)', '#5C6B4A', 62),
  mdef('m-ref-03-top', 'Kompozyt biały (kuchnia #03)', '#F1EFE8', 110),
  mdef('m-ref-03-brass', 'Mosiądz szczotkowany (kuchnia #03)', '#B08D57', 95),
  mdef('m-ref-07-front', 'Biel klasyczna (kuchnia #07)', '#F4F3EF', 48),
  mdef('m-ref-07-top', 'Lastryko jasne (kuchnia #07)', '#D9D7D0', 110),
  mdef('m-ref-09-front', 'Ecru matowe (kuchnia #09)', '#EFE9DD', 60),
  mdef('m-ref-09-top', 'Trawertyn (kuchnia #09)', '#D8C6AC', 120),
  mdef('m-ref-09-oak', 'Dąb jasny (kuchnia #09)', '#C9A574', 64),
  mdef('m-ref-02-front', 'Biel ramowa (kuchnia #02)', '#F2EFE8', 58),
  mdef('m-ref-02-oak', 'Dąb naturalny (kuchnia #02)', '#C8A574', 64),
  mdef('m-ref-02-top', 'Dąb olejowany blat (kuchnia #02)', '#C9A273', 80),
  mdef('m-ref-04-front', 'Biel matowa (kuchnia #04)', '#F2F0EC', 56),
  mdef('m-ref-04-top', 'Lastryko jasne (kuchnia #04)', '#E4E1DA', 120),
  { id: 'm-ref-04-fluted', name: 'Dąb fluted (kuchnia #04)', thickness: 18, kind: 'wood', fluted: true, color: '#C29A6B', price: 78, category: 'oak' },
  mdef('m-ref-05-front', 'Ecru ramowe (kuchnia #05)', '#EDE8DC', 60),
  mdef('m-ref-05-top', 'Dąb olejowany (kuchnia #05)', '#C89B63', 80),
  mdef('m-ref-06-front', 'Krem ramowy (kuchnia #06)', '#F1E9D6', 60),
  mdef('m-ref-06-top', 'Ciepły brąz kompozyt (kuchnia #06)', '#B9814F', 85),
  mdef('m-ref-08-front', 'Grafit matowy (kuchnia #08)', '#232323', 68),
  mdef('m-ref-08-top', 'Czarny kamień (kuchnia #08)', '#2A2A2A', 130),
  mdef('m-ref-08-shelf', 'Dąb czarny (kuchnia #08)', '#3A2E24', 70),
  mdef('m-ref-08-brass', 'Mosiądz (kuchnia #08)', '#A57B4A', 95),
  mdef('m-ref-10-front', 'Biel ramowa (kuchnia #10)', '#F3F1EC', 55),
  mdef('m-ref-10-top', 'Dąb olejowany (kuchnia #10)', '#C79A62', 80)
];
export const REF_MATERIAL_IDS = REF_MATERIALS.map((m) => m.id);

export function ensureRefMaterials() {
  if (!Array.isArray(store.state.materials)) store.state.materials = [];
  REF_MATERIALS.forEach((def) => {
    if (store.state.materials.some((m) => m && m.id === def.id)) return;
    store.state.materials.push(Object.assign({}, def));
  });
}

function item(def, key, width, extra) {
  const tp = kitchen.KITCHEN_TYPES.find((t) => t.key === key);
  if (!tp) return null;
  const it = { id: store.newId('k'), type: key, width: width || tp.w, height: tp.h, depth: tp.d };
  if (tp.params && tp.params.doors != null) it.doors = tp.params.doors;
  if (key === 'sink') it.sinkDecor = true;
  if (def.handle) it.handleModel = def.handle;
  if (extra) Object.assign(it, extra);
  return it;
}

function upper(def, key, width, extra) {
  const o = Object.assign({ height: def.upperH || 900, underLightType: 'cob' }, extra || {});
  if (def.handle && o.handleModel == null) o.handleModel = def.handle;
  return item(def, key, width, o);
}

// S719: dawne odsunięcie górnych (op.upperGap) zamieniamy na moduł „puste miejsce górne” o tej samej szerokości
// na początku rzędu górnego — układ/BOM/3D pozostają identyczne, a upperOffset w danych = 0.
function withUpperSlots(def, items, offset) {
  const list = items.filter(Boolean);
  const n = Number(offset) || 0;
  if (!(n > 0)) return list;
  const idx = list.findIndex((it) => {
    const t = kitchen.KITCHEN_TYPES.find((x) => x.key === (it && it.type));
    return t && t.zone === 'wall';
  });
  if (idx < 0) return list;
  list.splice(idx, 0, item(def, 'empty-top', n, { height: def.upperH || 900 }));
  return list;
}

function mkRun(def, wall, items, o) {
  const op = o || {};
  const mat = op.material || def.frontMat;
  return {
    wall, offset: op.offset || 0, upperOffset: 0, alignEnd: !!op.alignEnd,
    ceilingHeight: def.room.height,
    items: withUpperSlots(def, items, op.upperGap),
    material: mat, bodyMaterial: mat, topMaterial: op.topMat || def.topMat,
    frontStyle: op.frontStyle || def.frontStyle || 'flat', frontProfile: 'rect', finish: 'mat',
    blatMode: 'monolith', blatPreset: 'drewno40', topThickness: op.topThickness || def.topThickness || 40,
    blatEdge: op.blatEdge || 'round10', blatJoint: 'butt',
    plinthLed: !!def.plinthLed // S443: podświetlenie cokołu (element LED)
  };
}

function putRun(def, wall, items, o) {
  const r = kitchen.setKitchenRun(mkRun(def, wall, items, o));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  return r;
}

function addRun(def, opts, items, o) {
  const nr = kitchen.addKitchenRun(opts);
  if (!nr) return null;
  const base = mkRun(def, nr.wall, items, o);
  ['material', 'bodyMaterial', 'topMaterial', 'frontStyle', 'frontProfile', 'finish', 'blatMode', 'blatPreset', 'topThickness', 'blatEdge', 'blatJoint', 'ceilingHeight', 'upperOffset', 'plinthLed'].forEach((k) => { if (base[k] !== undefined) nr[k] = base[k]; });
  nr.items = withUpperSlots(def, items, o && o.upperGap);
  nr.upperOffset = 0;
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  return nr;
}

function addIsland(def, opts, items, o) {
  const nr = kitchen.addIslandRun(opts);
  if (!nr) return null;
  const op = o || {};
  nr.items = items.filter(Boolean);
  nr.material = op.material || def.islandMat || def.frontMat;
  nr.bodyMaterial = nr.material;
  nr.topMaterial = op.topMat || def.topMat;
  nr.frontStyle = op.frontStyle || def.frontStyle || 'flat';
  nr.frontProfile = 'rect';
  nr.finish = 'mat';
  nr.blatMode = 'monolith';
  nr.blatPreset = 'drewno40';
  nr.topThickness = op.topThickness || def.topThickness || 40;
  if (op.topThickness) nr.blatThicknessCustom = true; // S656: np. blat wyspy 60 mm (kamienny monolit)
  nr.blatEdge = op.blatEdge || 'round10';
  nr.ceilingHeight = def.room.height;
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  return nr;
}

function addDecor(def, decId, x, y, z, ry, over) {
  const dec = decorations.decorationById(decId);
  if (!dec) return null;
  const o = over || {};
  const rad = ((ry || 0) * Math.PI) / 180;
  let el;
  if (dec.proc) {
    el = {
      id: store.newId(), type: 'appliance', appliance: dec.proc, name: i18n.t(dec.labelKey),
      materialId: dec.materialId || def.shelfMat || def.frontMat,
      width: dec.width || 600, height: dec.height || 200, depth: dec.depth || 500, grain: 0,
      transform: { x, y: dec.hanging ? def.room.height : (y || 0), z, rx: 0, ry: rad, rz: 0 }
    };
    ['art', 'color', 'fill', 'frame', 'matte', 'faucetType', 'faucetMount', 'faucetColor', 'sinkType', 'sinkColor', 'lightOn', 'lightTemp'].forEach((k) => {
      if (o[k] !== undefined) el[k] = o[k]; else if (dec[k] !== undefined) el[k] = dec[k];
    });
  } else {
    el = {
      id: store.newId(), type: 'model', model: dec.model, name: i18n.t(dec.labelKey),
      materialId: dec.materialId || def.shelfMat || def.frontMat,
      width: dec.width || 200, height: dec.height || 200, depth: dec.depth || 200, grain: 0,
      flat: !!dec.flat, hanging: !!dec.hanging,
      transform: { x, y: dec.hanging ? def.room.height : (y || 0), z, rx: 0, ry: rad, rz: 0 }
    };
    if (dec.rot) el.rot = { rx: ((dec.rot.rx || 0) * Math.PI) / 180, ry: ((dec.rot.ry || 0) * Math.PI) / 180, rz: ((dec.rot.rz || 0) * Math.PI) / 180 };
  }
  if (o.w) el.width = o.w;
  if (o.h) el.height = o.h;
  if (o.d) el.depth = o.d;
  if (o.color && dec.proc && !o.fill) el.color = o.color;
  if (o.kitchenRun) el.kitchenRun = true; // S633: AGD w BOM/wycenie (np. okap wyspowy w ref-08)
  el.noCollide = true;
  store.state.elements.push(el);
  return el;
}

// Panel/deska: rx=-PI/2 => pozioma (width X, height Z = d, thickness Y); rx=0 => pionowa.
function addBoard(def, name, x, yCenter, z, w, d, t, matId, rx, noCollide) {
  const el = {
    id: store.newId(), type: 'panel', name, width: w, height: d, thickness: t, materialId: matId || def.shelfMat || def.topMat,
    grain: 0, edgeBanding: { top: true, bottom: true, left: true, right: true },
    transform: { x, y: yCenter, z, rx: rx == null ? -Math.PI / 2 : rx, ry: 0, rz: 0 }
  };
  if (noCollide) el.noCollide = true;
  store.state.elements.push(el);
  return el;
}

function addLed(def, name, x, y, z, w, matId, scale, ledH, ledT) {
  const el = {
    id: store.newId(), type: 'panel', name, width: w, height: ledH || 16, thickness: ledT || 14, materialId: matId || def.shelfMat || def.frontMat,
    grain: 0, light: true, lightKind: 'cob', lightScale: scale == null ? 0.35 : scale, lightSensor: 'none', lightPsu: 'none', lightDimmer: true,
    edgeBanding: { top: false, bottom: false, left: false, right: false }, noCollide: true,
    transform: { x, y, z, rx: 0, ry: 0, rz: 0 }
  };
  store.state.elements.push(el);
  return el;
}

function rug(def, w, d, x, z, color, ry) {
  return addDecor(def, 'dywan', x, 2, z, ry || 0, { w, h: 10, d, color });
}

function curtains(def, x, z, ry, w, h, color) {
  return addDecor(def, 'zaslony', x, 0, z, ry || 0, { w, h, d: 160, color: color || 'linen' });
}

function normalizeEdgeBanding() {
  const ids = new Set((store.state.groups || []).filter((g) => g && g.kitchenRun).map((g) => g.id));
  (store.state.elements || []).forEach((e) => {
    if (!e || !e.groupId || !ids.has(e.groupId) || !e.edgeBanding) return;
    e.edgeBanding = { top: true, bottom: true, left: true, right: true };
  });
}

function baseStyle(def) {
  return Object.assign({
    wall: '#e9e3d6', floor: '#b07a45', type: 'planks', preset: 'oak-natural',
    baseboard: '#e8e2d6', ceilingLight: null,
    band: { enabled: false, height: 1200, color: '#ece7dc' }
  }, def.style || {});
}

function build01(def) {
  const H = def.room.height, W = def.room.width, D = def.room.depth;
  const topT = def.topThickness || 40;
  const C = kitchen.TOP_BOTTOM + topT; // blat tylny (górna płaszczyzna)
  const B = -D / 2 + WALL_T;
  const S0 = -W / 2 + WALL_T;
  const upH = Math.max(900, H - kitchen.WALL_BASE_Y - 20); // S656: górne szafki prawie pod sufit (inspiracja)
  const TALL_W = 600, BASE_W = 600, LEFT_W = 2 * TALL_W;
  const baseStart = S0 + LEFT_W; // początek sekcji dolnej za słupkami
  const baseMid = baseStart + 2.5 * BASE_W; // środek 5 modułów 600
  // S656 (inspiracja 01-bialy-minimal-wyspa): ciąg tylny od lewej — słupek lodówki + słupek spiżarni (białe,
  // pionowe uchwyty inox), 5 modułów dolnych (szuflady/szafka/zlew/szafka/szuflady), słupek piekarnika+mikrofali
  // po prawej; górne szafki 5×600 (pojedyncze skrzydła, push) nad sekcją dolną, podświetlenie COB pod szafkami.
  putRun(def, 'back', [
    item(def, 'fridge', TALL_W, { height: 2300, handleModel: 'bar-160-steel' }),
    item(def, 'tall', TALL_W, { height: 2300, doors: 2, shelfCount: 4, handleModel: 'bar-160-steel' }),
    item(def, 'drawers', BASE_W, { drawers: 3 }),
    item(def, 'base-door', BASE_W, { doors: 2 }),
    item(def, 'sink', BASE_W, { sinkType: 'undermount', sinkDecor: true, doors: 2 }),
    item(def, 'base-door', BASE_W, { doors: 2 }),
    item(def, 'drawers', BASE_W, { drawers: 3 }),
    item(def, 'tall-oven', TALL_W, { height: 2300, agdConfig: 'oven+microwave' }),
    upper(def, 'wall-door', BASE_W, { doors: 1, height: upH }),
    upper(def, 'wall-door', BASE_W, { doors: 1, height: upH }),
    upper(def, 'wall-door', BASE_W, { doors: 1, height: upH }),
    upper(def, 'wall-door', BASE_W, { doors: 1, height: upH }),
    upper(def, 'wall-door', BASE_W, { doors: 1, height: upH })
  ], { upperGap: LEFT_W });
  // S656: wyspa — kamienny monolit (trawertyn honowany): blat 60 mm + fronty z kamienia + waterfall po bokach;
  // płyta indukcyjna na wyspie (flush, jak w inspiracji), zlew na blacie tylnym.
  const ISL_W = 3000, ISL_D = 1100, ISL_X = 80, ISL_Z = 420, ISL_TOP = 60;
  addIsland(def, { length: ISL_W, depth: ISL_D, overhang: 0, rotation: 0, x: ISL_X, z: ISL_Z, hokers: 0 }, [
    item(def, 'drawers', 600, { drawers: 3 }),
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'hob', 600, { doors: 0, drawers: 3, shelfCount: 0 }), // S633: płyta jako element kuchenny (wycięcie hob + BOM)
    item(def, 'drawers', 600, { drawers: 3 }),
    item(def, 'base-door', 600, { doors: 2 })
  ], { topThickness: ISL_TOP });
  const islTopY = kitchen.TOP_BOTTOM + ISL_TOP; // 880 — górna płaszczyzna blatu wyspy
  // waterfall: pionowe płyty kamienne (trawertyn) na obu końcach wyspy
  [-1, 1].forEach((sx) => {
    store.state.elements.push({
      id: store.newId(), type: 'panel', name: 'Waterfall trawertyn ' + (sx < 0 ? 'L' : 'P'),
      width: ISL_D, height: islTopY, thickness: 40, materialId: 'm-travertine-honed18', grain: 0,
      edgeBanding: { top: true, bottom: true, left: true, right: true }, noCollide: true,
      transform: { x: ISL_X + sx * (ISL_W / 2 - 20), y: islTopY / 2, z: ISL_Z, rx: 0, ry: Math.PI / 2, rz: 0 }
    });
  });
  // S548/S656: 4 czarne tubusowe pendanty nad wyspą (rząd jak w inspiracji: proste cylindry, nie stożki)
  [-710, -180, 340, 860].forEach((px) => {
    const p = addDecor(def, 'lampa-wiszaca', px, H, 360, 0, { w: 140, h: 770, d: 140, color: '#1c1c1c' });
    if (p) p.shape = 'cylinder'; // S656: tubus
  });
  // bateria na blacie tylnym (zlew w module 3)
  addDecor(def, 'bateria', baseMid, C, B + 250, 0, { faucetType: 'high-arc', faucetMount: 'deck', faucetColor: 'brushedSteel' });
  // nisza: backslash trawertyn od blatu do górnych szafek + cienka półka trawertynowa + LED pod półką
  const bsTop = kitchen.WALL_BASE_Y, bsH = bsTop - C, bsY = (bsTop + C) / 2;
  addBoard(def, 'Backslash trawertyn honowany', baseMid, bsY, B + 10, 3000, bsH, 18, 'm-travertine-honed18', 0, true);
  addBoard(def, 'Półka niszy trawertyn', baseMid, 1250, B + 120, 2900, 240, 18, 'm-travertine-honed18', -Math.PI / 2, true);
  addLed(def, 'LED półki niszy 4000 K', baseMid, 1232, B + 135, 2850, 'm-travertine-honed18', 0.3);
  // dekoracje jak w inspiracji: 4 szklane kubki na półce, 2 młynki (sól/pieprz), wazon z suszonymi trawami
  [-560, -400, -240, -80].forEach((dx) => addDecor(def, 'kubek', baseMid + dx, 1259, B + 130, 0, { w: 85, h: 85, d: 75 }));
  addDecor(def, 'mlynek-do-pieprzu', baseStart + 1220, C, B + 210, 0, { w: 70, h: 240, d: 70 });
  addDecor(def, 'mlynek-do-pieprzu', baseStart + 1320, C, B + 210, 0, { w: 70, h: 240, d: 70 });
  addDecor(def, 'suchiatki', baseStart + 2380, C, B + 200, 0, { w: 240, h: 520, d: 240 });
  rug(def, 2000, 2200, 80, 1000, '#D8CFC2');
  curtains(def, -W / 2 + WALL_T + 90, 200, 90, 1700, 2500, '#EFEAE0');
}
function build03(def) {
  const H = def.room.height, W = def.room.width, D = def.room.depth;
  const C = kitchen.TOP_BOTTOM + (def.topThickness || 30);
  const B = -D / 2 + WALL_T, L = -W / 2 + WALL_T;
  // L: tył 280 cm (zlew ceramiczny biały + szuflady) + lewa 210 cm (wysoki słupek z piekarnikiem, zmywarka, szuflady)
  putRun(def, 'back', [
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'sink', 800, { sinkType: 'ceramic', sinkColor: 'white', sinkDecor: true }),
    item(def, 'hob', 600, { doors: 0, drawers: 3, shelfCount: 0 }), // S633: płyta jako element kuchenny (wycięcie hob + BOM)
    item(def, 'base-door', 600, { doors: 2 }),
    upper(def, 'hood', 600, { height: 900, underLightType: 'cob' }),
    upper(def, 'wall-door', 600, { doors: 2 })
  ], { upperGap: 2680 }); // S506: okap nad płytą/szufladami (x 450..1050), szafka 1050..1650; okno x -1450..-350 wolne na zasłonę
  addRun(def, { wall: 'left' }, [
    item(def, 'drawers', 600, { drawers: 3 }),
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'dishwasher', 600, { handleModel: def.handle }),
    item(def, 'tall-oven', 600, { height: 2300, agdConfig: 'oven' }),
    item(def, 'fridge-under', 600, { height: 850 }),
    upper(def, 'wall-door', 600, { doors: 1, underLightType: 'cob' })
  ], { upperGap: 1300 });
  // blat roboczy / drewniany stół przy oknie + taboret
  addDecor(def, 'stol-jadalniany', 850, 0, 900, 0, { w: 1200, h: 760, d: 780 });
  addDecor(def, 'krzeslo-drewniane', 850, 0, 1500, 180, { w: 420, h: 850, d: 450 });
  // S449: lampa rattanowa nad stołem (2700 K) — brązowy klosz zamiast białej papierowej kuli
  addDecor(def, 'zyrandol-papierowy', 850, H, 900, 0, { w: 520, h: 540, d: 520, color: '#B8875A' });
  addDecor(def, 'plafon', -900, H, -800, 0, { w: 180, h: 46, d: 180 });
  addDecor(def, 'plafon', 900, H, -300, 0, { w: 180, h: 46, d: 180 });
  // S506: usunięta zbłąkana bateria-dekoracja (kran stał na blacie przy wazonie zamiast na zlewie; zlew ma własną baterię)
  // S449: rząd 3 patelni na ścianie (zamiast jednej), zioła, słoiki, ceramika
  // S449: rząd 3 patelni na wolnej prawej ścianie (przy cornerze płyty), nie na zabudowie lewej ściany
  // S506: patelnie wiszą na listwie z hakami (uchwyt-scienny) — wcześniej wisiały w powietrzu i wchodziły w ścianę
  const RW3 = W / 2 - WALL_T - 124; // ~12 mm przed ścianą (patelnia ma 200–240 mm głębokości)
  addDecor(def, 'uchwyt-scienny', W / 2 - WALL_T - 5, 1330, -860, -90, { w: 900, h: 140, d: 60 });
  addDecor(def, 'patelnia', RW3, 1370, -1100, -90, { w: 340, h: 70, d: 220 });
  addDecor(def, 'patelnia', RW3, 1376, -860, -90, { w: 300, h: 60, d: 200 });
  addDecor(def, 'patelnia', RW3, 1370, -620, -90, { w: 380, h: 70, d: 240 });
  addDecor(def, 'garnek', 760, C, B + 300, 0, { w: 280, h: 190, d: 230 }); // S506: garnek na płycie
  addDecor(def, 'donica', 1440, C, B + 220, 0, { w: 200, h: 260, d: 200 }); // S506: na blacie (x 1050..1650), nie w powietrzu za blatem (było 1850)
  addDecor(def, 'kwiaty-w-wazonie', 1440, C + 180, B + 220, 0, { w: 240, h: 380, d: 200 });
  addDecor(def, 'sloik', 1120, C, B + 180, 0, { w: 105, h: 170, d: 105 }); // S506: słoiki z płyty na szafkę K5
  addDecor(def, 'sloik', 1240, C, B + 180, 0, { w: 100, h: 150, d: 100 });
  addDecor(def, 'dzbanek', -1600, C, B + 230, 0, { w: 200, h: 250, d: 170 });
  addDecor(def, 'deska-do-krojenia', -1300, C, B + 220, 4, { w: 420, h: 34, d: 230 });
  // S506: dywan vintage kilim (S438) 160×220 w całości w pokoju (z 700 → -400..1800; poprzednio 2300 przy z=1050 wychodził 300 mm za ścianę)
  addDecor(def, 'dywan-kilim', 850, 2, 700, 0, { w: 1600, h: 10, d: 2200 });
  // S506: karnisz nad oknem (h 2500 → karnisz ~2486, okno do 2250), nie w połowie szyby (było 1800)
  curtains(def, -900, B + 120, 0, 1200, 2500, '#F1EFE8');
}
function build07(def) {
  const H = def.room.height, W = def.room.width, D = def.room.depth;
  const C = kitchen.TOP_BOTTOM + (def.topThickness || 30);
  const B = -D / 2 + WALL_T, R = W / 2 - WALL_T;
  // Mała L: tył 225 cm (zlew ceramiczny pod oknem, zmywarka 45, okap nad płytą po lewej) + prawa 165 cm (wysoki słupek z piekarnikiem, lodówka)
  putRun(def, 'back', [
    item(def, 'hob', 600, { doors: 2, drawers: 0, shelfCount: 0 }), // S633: płyta jako element kuchenny (wycięcie hob + BOM)
    item(def, 'sink', 600, { sinkType: 'ceramic', sinkColor: 'white', sinkDecor: true }),
    item(def, 'dishwasher-450', 450, { handleModel: def.handle }),
    item(def, 'base-door', 600, { doors: 2 }),
    upper(def, 'hood', 600, { height: 900, underLightType: 'cob' }),
    upper(def, 'wall-glass', 600, { doors: 1 })
  ], { upperOffset: 0 });
  addRun(def, { wall: 'right' }, [
    item(def, 'drawers', 450, { drawers: 3 }),
    item(def, 'tall-oven', 600, { height: 2300, agdConfig: 'oven' }),
    item(def, 'fridge', 600, { height: 2300 })
  ], { alignEnd: false });
  addDecor(def, 'bateria', -480, C, B + 260, 0, { faucetType: 'high-arc', faucetMount: 'deck', faucetColor: 'brushedSteel' });
  // mały stół + 1 pendant (2700 K) + światło pod szafkami
  addDecor(def, 'stol-jadalniany', -450, 0, 600, 0, { w: 800, h: 760, d: 600 });
  addDecor(def, 'krzeslo-drewniane', -450, 0, 1050, 180, { w: 380, h: 820, d: 420 });
  addDecor(def, 'lampa-wiszaca', -450, H, 600, 0, { w: 300, h: 700, d: 300, color: '#1c1c1c' });
  addDecor(def, 'plafon', 600, H, 200, 0, { w: 160, h: 44, d: 160 });
  // dekoracje: zioła, kubek, deska, koszyk, ceramika
  addDecor(def, 'donica', 1200, C, B + 220, 0, { w: 170, h: 210, d: 170 });
  addDecor(def, 'kwiaty-w-wazonie', 400, C, B + 220, 0, { w: 220, h: 330, d: 180 });
  addDecor(def, 'kubek', 350, C, B + 250, 0, { w: 110, h: 95, d: 90 });
  addDecor(def, 'deska-do-krojenia', 900, C, B + 240, 0, { w: 380, h: 30, d: 210 });
  addDecor(def, 'sloik', 700, C, B + 180, 0, { w: 95, h: 145, d: 95 });
  addDecor(def, 'kosz-wiklinowy', 700, 0, 650, 0, { w: 420, h: 360, d: 360 });
  rug(def, 1200, 1800, -350, 610, '#CFC6B8');
  curtains(def, 336, B + 120, 0, 900, 2300, '#F4F3EF'); // S633: okno przesunięte pod prawą część ściany (free od okapu)
  addDecor(def, 'swiece', -100, 760, 430, 0, { w: 220, h: 140, d: 220 });
}

function build09(def) {
  const H = def.room.height, W = def.room.width, D = def.room.depth;
  const C = kitchen.TOP_BOTTOM + (def.topThickness || 40);
  const B = -D / 2 + WALL_T;
  const S0 = -W / 2 + WALL_T;
  // L: tył 260 cm + słupek z piekarnikiem, wyspa 160x80 (zlew podwieszany stalowy), otwarta półka dębowa 150 cm
  putRun(def, 'back', [
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'hob', 600, { doors: 0, drawers: 3, shelfCount: 0 }), // S633: płyta jako element kuchenny (wycięcie hob + BOM)
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'tall-oven', 600, { height: 2300, agdConfig: 'oven' }),
    item(def, 'fridge', 600, { height: 2300 }),
    upper(def, 'wall-door', 600, { doors: 2 }),
    upper(def, 'hood', 600, { underLightType: 'cob' }) // S618: okap do zabudowy nad płytą (był tylko wpis o downdraft)
  ], { upperOffset: 0 });
  addIsland(def, { length: 1600, depth: 800, overhang: 0, rotation: 0, x: 0, z: 250, hokers: 0 }, [
    item(def, 'drawers', 600, { drawers: 3 }),
    item(def, 'sink', 800, { sinkType: 'undermount', sinkDecor: true }),
    item(def, 'base-door', 200, { doors: 1 })
  ]);
  // płyta na blacie tylnym pod okapem do zabudowy (moduł hob K2)
  addDecor(def, 'bateria', 200, C, 250, 0, { faucetType: 'high-arc', faucetMount: 'deck', faucetColor: 'brushedSteel' });
  // 2 opalowe pendanty nad wyspą (2700 K) + ukryte LED w półce
  [-450, 450].forEach((px) => addDecor(def, 'lampa-wiszaca', px, H, 250, 0, { w: 280, h: 650, d: 280, color: '#f2efe8' }));
  addDecor(def, 'plafon', 1200, H, -900, 0, { w: 170, h: 44, d: 170 });
  // otwarta półka dębowa 150 cm na ścianie tylnej (po prawej stronie ciągu) + LED pod nią
  addBoard(def, 'Półka dębowa 150 cm', 1200, 1640, B + 145, 1500, 280, 30, def.shelfMat, -Math.PI / 2, true);
  addLed(def, 'LED półka dębowa 2700 K', 1200, 1602, B + 150, 1400, def.shelfMat, 0.3);
  // dekoracje: ceramika, suszone trawy, oliwka, kamień, misa
  addDecor(def, 'dzbanek', -1750, C, B + 220, 0, { w: 200, h: 360, d: 200 }); // S548: ceramika zamiast czerwono-turkusowego wazonu
  addDecor(def, 'suchiatki', -1750, C + 200, B + 220, 0, { w: 420, h: 780, d: 420 });
  addDecor(def, 'galaz-oliwna', 1550, C, B + 220, 0, { w: 240, h: 520, d: 220 });
  addDecor(def, 'donica', 1700, 0, -500, 0, { w: 220, h: 420, d: 220 });
  addDecor(def, 'miska-oliwki', -700, C, 250, 0, { w: 300, h: 130, d: 300 });
  addDecor(def, 'tacka', 900, C, B + 230, 0, { w: 460, h: 40, d: 260 });
  addDecor(def, 'sloik', 1250, C, B + 190, 0, { w: 100, h: 160, d: 100 });
  addDecor(def, 'kubek', -200, C, 250, 0, { w: 110, h: 95, d: 90 });
  addDecor(def, 'dywan-oliwka', 0, 2, 850, 0, { w: 1600, h: 10, d: 2000 }); // S449: tkany dywan oliwkowy (S438) 160×200
  curtains(def, -W / 2 + WALL_T + 90, 160, 90, 1700, 2450, '#E8DFCF'); // S449: zasłona na oknie lewej ściany (pos 0.55 → z=160)
  // S548: ciemna dębowa półka na ścianie tylnej z białą ceramiką (inspiracja: rząd białych form na ciemnej półce)
  addBoard(def, 'Półka ciemny dąb', -500, 1760, B + 140, 1900, 260, 30, 'm-ref-08-shelf', -Math.PI / 2, true);
  addDecor(def, 'dzbanek', -1150, 1776, B + 150, 0, { w: 170, h: 300, d: 170 });
  addDecor(def, 'sloik', -850, 1776, B + 150, 0, { w: 120, h: 220, d: 120 });
  addDecor(def, 'dzbanek', -450, 1776, B + 150, 0, { w: 160, h: 260, d: 160 });
}


function recolorItem(itemId, matId) {
  const gids = new Set((store.state.groups || []).filter((g) => g && g.kitchenItemId === itemId).map((g) => g.id));
  if (!gids.size) return 0;
  let n = 0;
  (store.state.elements || []).forEach((e) => {
    if (!e || !e.groupId || !gids.has(e.groupId)) return;
    if (['panel', 'door', 'drawer', 'frame'].indexOf(e.type) < 0) return;
    e.materialId = matId;
    if (e.edgeBanding) e.edgeBanding = { top: true, bottom: true, left: true, right: true };
    n++;
  });
  return n;
}

function build02(def) {
  const H = def.room.height, W = def.room.width, D = def.room.depth;
  const C = kitchen.TOP_BOTTOM + (def.topThickness || 40);
  const B = -D / 2 + WALL_T;
  const S0 = -W / 2 + WALL_T;
  const upH = Math.max(760, H - 1490); // S548: górne szafki pod sufit (inspiracja: wysokie białe ramowce)
  putRun(def, 'back', [
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'sink', 800, { sinkType: 'ceramic', sinkColor: 'white', sinkDecor: true }),
    item(def, 'dishwasher', 600, { handleModel: def.handle }),
    item(def, 'hob', 600, { doors: 0, drawers: 3, shelfCount: 0 }), // S633: płyta nad szufladami (wycięcie hob + BOM)
    item(def, 'base-door', 400, { doors: 1 }),
    upper(def, 'wall-glass', 600, { doors: 2, height: upH }),
    upper(def, 'hood', 600, { height: upH, underLightType: 'cob' }), // S618: okap nad płytą (przesunięty z 2600-3200 na 2000-2600)
    upper(def, 'wall-door', 600, { doors: 2, height: upH }),
    upper(def, 'wall-glass', 600, { doors: 2, height: upH }),
    upper(def, 'wall-door', 600, { doors: 2, height: upH })
  ], { upperGap: 1400 }); // S633: okap dokładnie nad środkiem płyty/szuflad (płyta na 2300; wcześniej 2400 → 100 mm w bok)
  addRun(def, { wall: 'right' }, [
    item(def, 'drawers', 600, { drawers: 3 }),
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'tall-oven', 600, { height: 2300, agdConfig: 'oven' }),
    item(def, 'fridge', 600, { height: 2300 }),
    upper(def, 'wall-door', 600, { doors: 2 })
  ], { upperOffset: 0 });
  // płyta przy zlewie (prawa strona ciągu, moduł hob na szufladach), zlew pod oknem
  addDecor(def, 'bateria', S0 + 1000, C, B + 260, 0, { faucetType: 'high-arc', faucetMount: 'deck', faucetColor: 'brushedSteel' });
  addIsland(def, { length: 1800, depth: 800, overhang: 600, rotation: 0, x: 0, z: 150, hokers: 2, cornerRadius: 40 }, [
    item(def, 'drawers', 600, { drawers: 3 }),
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'base-door', 600, { doors: 2 })
  ], { material: def.islandMat || def.frontMat });
  // 2 czarne pendanty industrialne nad barkiem (inspiracja #02)
  [-400, 400].forEach((px) => addDecor(def, 'lampa-wiszaca', px, H, 150, 0, { w: 300, h: 750, d: 300, color: '#1E1E1E' }));
  addDecor(def, 'deska-do-krojenia', S0 + 800, C, B + 220, 0, { w: 420, h: 34, d: 230 });
  addDecor(def, 'chleb', S0 + 800, C + 34, B + 210, 0, { w: 105, h: 90, d: 220 });
  addDecor(def, 'donica', S0 + 2900, C, B + 220, 0, { w: 170, h: 220, d: 170 });
  addDecor(def, 'donica', -1550, 0, 700, 0, { w: 240, h: 320, d: 240 });
  addDecor(def, 'kwiaty-w-wazonie', S0 + 3100, C, B + 220, 0, { w: 220, h: 330, d: 180 });
  addDecor(def, 'tacka', 0, C, 150, 0, { w: 500, h: 40, d: 280 });
  addDecor(def, 'miska-oliwki', S0 + 1500, C, B + 240, 0, { w: 280, h: 120, d: 280 });
  addDecor(def, 'kosz-wiklinowy', 1200, 0, 900, 0, { w: 420, h: 360, d: 360 });
  // biała cegła (PBR) jako backslash po obu stronach okna nad zlewem
  const winX = (0.20 - 0.5) * W; // S633: okno przesunięte w lewo (górne szafki po przesunięciu okapu o 100 mm w lewo)
  const winL = winX - 500, winR = winX + 500;
  const runEnd = S0 + 3000;
  const bsTop = kitchen.WALL_BASE_Y, bsH = bsTop - C, bsY = (bsTop + C) / 2, bsZ = B + 10;
  addBoard(def, 'Backslash biała cegła (lewy)', (S0 + winL) / 2, bsY, bsZ, winL - S0, bsH, 18, 'm-brick-white18', 0, true);
  addBoard(def, 'Backslash biała cegła (prawy)', (winR + runEnd) / 2, bsY, bsZ, runEnd - winR, bsH, 18, 'm-brick-white18', 0, true);
  rug(def, 1600, 2300, 0, 900, '#E8E1D4');
  curtains(def, winX, B + 120, 0, 1000, 1700, '#7A6F66'); // S548: szaro-taupe zasłona jak na zdjęciu
}
function build04(def) {
  const H = def.room.height, W = def.room.width, D = def.room.depth;
  const C = kitchen.TOP_BOTTOM + (def.topThickness || 30);
  const B = -D / 2 + WALL_T;
  const S0 = -W / 2 + WALL_T;
  const upH = Math.max(900, H - 1490); // S548: białe fronty pod sufit (inspiracja #04)
  putRun(def, 'back', [
    item(def, 'hob', 600, { doors: 2, drawers: 0, shelfCount: 0 }), // S633: płyta jako element kuchenny (wycięcie hob + BOM)
    item(def, 'sink', 600, { sinkType: 'undermount', sinkDecor: true }),
    item(def, 'dishwasher-450', 450, { handleModel: def.handle }),
    item(def, 'base-door', 600, { doors: 2 }),
    upper(def, 'hood', 600, { height: upH, underLightType: 'cob' }), // S618: okap nad płytą na ścianie tylnej (był na prawej, bez płyty)
    upper(def, 'wall-door', 600, { doors: 2, height: upH }),
    upper(def, 'wall-door', 450, { doors: 1, height: upH }),
    upper(def, 'wall-door', 600, { doors: 2, height: upH })
  ], { upperOffset: 0 });
  const tall = item(def, 'tall-oven', 600, { height: 2300, agdConfig: 'oven' });
  addRun(def, { wall: 'right' }, [
    item(def, 'drawers', 600, { drawers: 3 }),
    item(def, 'base-door', 600, { doors: 2 }),
    tall,
    item(def, 'fridge', 600, { height: 2300 })
  ], { upperOffset: 0 });
  // S449: fluted orzech na słupku piekarnika (S548: zostaje — tytuł „lastryko + fluted dąb”)
  recolorItem(tall.id, 'm-walnut-fluted18');
  addDecor(def, 'bateria', S0 + 900, C, B + 260, 0, { faucetType: 'high-arc', faucetMount: 'deck', faucetColor: 'brushedSteel' });
  [-350, 350].forEach((px) => addDecor(def, 'lampa-wiszaca', px, H, 250, 0, { w: 240, h: 680, d: 240, color: '#f2f0ec' }));
  // S548: dekoracje jak w inspiracji — ceramika, deska, misa z owocami, kaktus w doniczce na parapecie
  addDecor(def, 'dzbanek', S0 + 1450, C, B + 220, 0, { w: 170, h: 300, d: 170 });
  addDecor(def, 'miska-z-owocami', S0 + 1650, C, B + 230, 0, { w: 300, h: 170, d: 300 });
  addDecor(def, 'deska-do-krojenia', S0 + 900, C, B + 230, 0, { w: 420, h: 32, d: 230 });
  addDecor(def, 'sloik', S0 + 1900, C, B + 190, 0, { w: 95, h: 150, d: 95 });
  addDecor(def, 'donica', (0.294 - 0.5) * W, 1000, B + 140, 0, { w: 190, h: 260, d: 190 });
  // S548: backslash z lastryko jasnego (jak w inspiracji — płyta kamienna, nie cegła) od blatu po górne szafki
  const bsTop = 1450, bsH = bsTop - C, bsY = (bsTop + C) / 2, bsZ = B + 10;
  addBoard(def, 'Backslash lastryko (płyta)', S0 + 1125, bsY, bsZ, 2250, bsH, 18, def.topMat, 0, true);
  rug(def, 1200, 1800, 0, 850, '#B9A58C');
}
function build05(def) {
  const H = def.room.height, W = def.room.width, D = def.room.depth;
  const C = kitchen.TOP_BOTTOM + (def.topThickness || 40);
  const B = -D / 2 + WALL_T;
  const S0 = -W / 2 + WALL_T;
  putRun(def, 'back', [
    item(def, 'hob', 600, { doors: 2, drawers: 0, shelfCount: 0 }), // S633: płyta jako element kuchenny (wycięcie hob + BOM)
    item(def, 'sink', 800, { sinkType: 'ceramic', sinkColor: 'white', sinkDecor: true }),
    item(def, 'dishwasher', 600, { handleModel: def.handle }),
    item(def, 'drawers', 600, { drawers: 3 }),
    item(def, 'base-door', 400, { doors: 1 }),
    upper(def, 'hood', 600, { height: 900, underLightType: 'cob' }),
    upper(def, 'wall-door', 600, { doors: 2 }),
    upper(def, 'wall-door', 600, { doors: 2 })
  ], { upperOffset: 0 }); // S633: okap nad szafką pod płytę (płyta na 300; koniec ze zlewem pod okapem)
  addRun(def, { wall: 'right' }, [
    item(def, 'drawers', 600, { drawers: 3 }),
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'tall-oven', 600, { height: 2400, agdConfig: 'oven' }),
    item(def, 'fridge', 600, { height: 2400 })
  ], { upperOffset: 0 });
  // S449: wyspa przesunięta w lewo (x=-1300), stół w prawo (x=850) — koniec kolizji stół/wyspa i stołu z prawym ciągiem
  addIsland(def, { length: 1800, depth: 900, overhang: 0, rotation: 0, x: -1300, z: 250, hokers: 0 }, [
    item(def, 'drawers', 600, { drawers: 3 }),
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'base-door', 600, { doors: 2 })
  ]);
  [-1900, -1300, -700].forEach((px) => addDecor(def, 'lampa-wiszaca', px, H, 250, 0, { w: 260, h: 760, d: 260, color: '#222222' }));
  addDecor(def, 'bateria', S0 + 1000, C, B + 260, 0, { faucetType: 'high-arc', faucetMount: 'deck', faucetColor: 'brushedSteel' });
  addDecor(def, 'stol-jadalniany', 850, 0, 1150, 0, { w: 1600, h: 760, d: 900 });
  [-450, 450].forEach((dx) => {
    addDecor(def, 'krzeslo-jadalniane', 850 + dx, 0, 600, 0, { w: 460, h: 900, d: 520 });
    addDecor(def, 'krzeslo-jadalniane', 850 + dx, 0, 1700, 180, { w: 460, h: 900, d: 520 });
  });
  addDecor(def, 'kwiaty-w-wazonie', 600, 760, 1150, 0, { w: 280, h: 420, d: 180 });
  addDecor(def, 'miska-z-owocami', 1120, 760, 1150, 0, { w: 260, h: 180, d: 260 });
  addDecor(def, 'stos-talerzy', -1500, C, 250, 0, { w: 200, h: 100, d: 200 });
  addBoard(def, 'Półka przyprawy (dąb)', 600, 1260, B + 75, 560, 130, 18, def.shelfMat, -Math.PI / 2, true);
  addDecor(def, 'sloik', 450, 1260, B + 80, 0, { w: 74, h: 112, d: 74 });
  addDecor(def, 'sloik', 600, 1260, B + 80, 0, { w: 70, h: 100, d: 70 });
  addDecor(def, 'deska-do-krojenia', S0 + 1900, C, B + 230, 4, { w: 440, h: 34, d: 240 });
  // S449: backslash z białej cegły (PBR m-brick-white18) na całej ścianie tylnej nad blatem
  const bsTop = kitchen.WALL_BASE_Y, bsH = bsTop - 861, bsY = (bsTop + 861) / 2, bsZ = B + 10;
  addBoard(def, 'Backslash biała cegła', S0 + 1500, bsY, bsZ, 3000, bsH, 18, 'm-brick-white18', 0, true);
  // S449: dywan pod stołem (240×170, środek 810/1120) + zasłona na oknie lewej ściany (pos 0.55 → z=200)
  rug(def, 2400, 1700, 810, 1120, '#D8C7A8');
  curtains(def, -W / 2 + WALL_T + 90, 200, 90, 1900, 2650, '#EFE9DC');
}
function build06(def) {
  const H = def.room.height, W = def.room.width, D = def.room.depth;
  const C = kitchen.TOP_BOTTOM + (def.topThickness || 40);
  const B = -D / 2 + WALL_T;
  const S0 = -W / 2 + WALL_T;
  const backOff = Math.round(((W - 2 * WALL_T) - 1800) / 2);
  const upH = Math.max(900, H - 1490); // S548: górne szafki pod sufit
  putRun(def, 'back', [
    item(def, 'hob', 600, { doors: 2, drawers: 0, shelfCount: 0 }), // S633: płyta jako element kuchenny (wycięcie hob + BOM)
    item(def, 'drawers', 600, { drawers: 3 }),
    item(def, 'base-door', 600, { doors: 2 }),
    upper(def, 'hood', 600, { height: upH, underLightType: 'cob' }),
    upper(def, 'wall-door', 600, { doors: 2, height: upH })
  ], { offset: backOff, upperOffset: 0 });
  addRun(def, { wall: 'left' }, [
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'sink', 800, { sinkType: 'ceramic', sinkColor: 'white', sinkDecor: true }),
    item(def, 'drawers', 600, { drawers: 3 }),
    item(def, 'base-door', 600, { doors: 2 }),
    upper(def, 'wall-door', 600, { doors: 2, height: upH, underLightType: 'cob' })
  ], { upperGap: 700 });
  addRun(def, { wall: 'right' }, [
    item(def, 'dishwasher', 600, { handleModel: def.handle }),
    item(def, 'drawers', 600, { drawers: 3 }),
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'tall-oven', 600, { height: 2300, agdConfig: 'oven' }),
    item(def, 'fridge-under', 600, { height: 850 })
  ], { upperOffset: 0 });
  // S548: zamiast wyspy — drewniany stół przed ciągiem (jak w inspiracji #06) + kwiaty
  addDecor(def, 'stol-jadalniany', -100, 0, 520, 0, { w: 1500, h: 760, d: 820 });
  addDecor(def, 'galaz-oliwna', -100, 760, 520, 0, { w: 260, h: 560, d: 240 });
  addDecor(def, 'miska-oliwki', 160, 760, 520, 0, { w: 280, h: 120, d: 280 });
  [-350, 350].forEach((px) => addDecor(def, 'lampa-wiszaca', px, H, 500, 0, { w: 280, h: 680, d: 280, color: '#f2efe8' }));
  addDecor(def, 'bateria', S0 + 1000, C, B + 260, 0, { faucetType: 'high-arc', faucetMount: 'deck', faucetColor: 'brass' });
  addDecor(def, 'kwiaty-w-wazonie', S0 + 2000, C, B + 240, 0, { w: 280, h: 420, d: 200 });
  addDecor(def, 'dzbanek', S0 + 1500, C, B + 220, 0, { w: 200, h: 260, d: 180 });
  addDecor(def, 'garnek', S0 + 900, C, B + 230, 0, { w: 280, h: 190, d: 230 });
  rug(def, 1700, 2400, -100, 950, '#B8A78C');
}
function build08(def) {
  const H = def.room.height, W = def.room.width, D = def.room.depth;
  const C = kitchen.TOP_BOTTOM + (def.topThickness || 40);
  const B = -D / 2 + WALL_T;
  const S0 = -W / 2 + WALL_T;
  const brassTall = item(def, 'tall', 600, { height: 2800, doors: 2, shelfCount: 5 }); // S548: mosiądz jak w inspiracji
  putRun(def, 'back', [
    item(def, 'fridge', 600, { height: 2800 }),
    item(def, 'tall-oven', 600, { height: 2800, agdConfig: 'oven' }),
    item(def, 'tall-oven', 600, { height: 2800, agdConfig: 'oven' }),
    item(def, 'tall', 600, { height: 2800, doors: 2, shelfCount: 5 }),
    brassTall,
    item(def, 'drawers', 600, { drawers: 3 })
  ], { offset: 1200, upperOffset: 0 });
  recolorItem(brassTall.id, 'm-ref-08-brass'); // S548: mosiężny słupek na końcu ciągu
  addBoard(def, 'Półka otwarta dąb 180 (dolna)', S0 + 900, 1100, B + 150, 1700, 280, 30, def.shelfMat, -Math.PI / 2, true);
  addBoard(def, 'Półka otwarta dąb 180 (górna)', S0 + 900, 1800, B + 150, 1700, 280, 30, def.shelfMat, -Math.PI / 2, true);
  addLed(def, 'LED półki otwarte 2700 K', S0 + 900, 1062, B + 150, 1600, def.shelfMat, 0.35);
  addDecor(def, 'dzbanek', S0 + 300, 1100, B + 170, 0, { w: 200, h: 360, d: 200 }); // S548: ceramika zamiast czerwono-turkusowego wazonu
  addDecor(def, 'suchiatki', S0 + 300, 1300, B + 170, 0, { w: 360, h: 700, d: 360 });
  addDecor(def, 'ksiazki', S0 + 1050, 1100, B + 170, 0, { w: 360, h: 230, d: 260 });
  addDecor(def, 'tacka', S0 + 1450, 1800, B + 170, 0, { w: 420, h: 40, d: 250 });
  addIsland(def, { length: 3000, depth: 1000, overhang: 0, rotation: 0, x: 0, z: 200, hokers: 0 }, [
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'hob', 600, { doors: 0, drawers: 3, shelfCount: 0 }), // S633: płyta na wyspie (wycięcie hob + BOM)
    item(def, 'sink', 800, { sinkType: 'undermount', sinkColor: 'graphite', sinkDecor: true }),
    item(def, 'drawers', 600, { drawers: 3 }),
    item(def, 'base-door', 400, { doors: 1 })
  ]);
  [-800, 800].forEach((px) => addDecor(def, 'lampa-wiszaca', px, H, 200, 0, { w: 650, h: 800, d: 180, color: '#A57B4A' }));
  // S618: wyspa — okap wyspowy (wariant kominkowy, sufitu) nad płytą; brak szafki górnej nad wyspą
  // S633: okap wyspowy z kitchenRun trafia do BOM/wyceny (AGD hood-island).
  addDecor(def, 'okap-wyspowy', -600, 1800, 15, 0, { w: 900, h: H - 1800, d: 500, kitchenRun: true }); // S633: z płyty (moduł hob na wyspie) — okap w osi płyty
  addDecor(def, 'bateria', 200, C, 200, 0, { faucetType: 'high-arc', faucetMount: 'deck', faucetColor: 'black' });
  addDecor(def, 'miska-oliwki', 900, C, 200, 0, { w: 300, h: 130, d: 300 });
  addDecor(def, 'kubek', -1200, C, 200, 0, { w: 110, h: 95, d: 90 });
  addDecor(def, 'swiece', 1300, 0, 950, 0, { w: 220, h: 150, d: 220 });
  rug(def, 1800, 2200, 0, 900, '#2B2B2B');
}
function build10(def) {
  const H = def.room.height, W = def.room.width, D = def.room.depth;
  const C = kitchen.TOP_BOTTOM + (def.topThickness || 40);
  const B = -D / 2 + WALL_T;
  const S0 = -W / 2 + WALL_T;
  const upH = Math.max(900, H - 1490); // S548: górne szafki pod sufit
  putRun(def, 'back', [
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'hob', 600, { doors: 0, drawers: 3, shelfCount: 0 }), // S633: płyta jako element kuchenny (wycięcie hob + BOM)
    item(def, 'dishwasher', 600, { handleModel: def.handle }),
    item(def, 'sink', 800, { sinkType: 'ceramic', sinkColor: 'white', sinkDecor: true }),
    item(def, 'base-door', 400, { doors: 1 }),
    upper(def, 'hood', 600, { height: upH, underLightType: 'cob' }),
    upper(def, 'wall-glass', 600, { doors: 2, height: upH })
  ], { upperGap: 600 }); // S633: usunięta górna szafka w oknie (było wall-door + wall-glass na 1200-2400; okno 2032-2932) // S618: górne przesunięte nad płytę (było 1400 — okap 800 mm od płyty)
  addRun(def, { wall: 'right' }, [
    item(def, 'drawers', 600, { drawers: 3 }),
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'tall-oven', 600, { height: 2300, agdConfig: 'oven' }),
    item(def, 'fridge', 600, { height: 2300 })
  ], { upperOffset: 0 });
  // S548: wyspa z drewnianym blatem + 3 hokery (inspiracja: bar śniadaniowy na pierwszym planie po prawej)
  addIsland(def, { length: 2200, depth: 1000, overhang: 300, rotation: 0, x: 250, z: 250, hokers: 3 }, [
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'drawers', 600, { drawers: 3 }),
    item(def, 'base-door', 600, { doors: 2 }),
    item(def, 'base-door', 400, { doors: 1 })
  ], { material: def.islandMat || def.topMat });
  [-550, 550].forEach((px) => addDecor(def, 'lampa-wiszaca', px, H, 250, 0, { w: 260, h: 760, d: 260, color: '#1B1B1B' }));
  addDecor(def, 'bateria', S0 + 1800, C, B + 260, 0, { faucetType: 'high-arc', faucetMount: 'deck', faucetColor: 'brushedSteel' });
  addDecor(def, 'stol-jadalniany', -1400, 0, 1200, 0, { w: 1800, h: 760, d: 900 });
  [-1700, -1100].forEach((x) => {
    addDecor(def, 'krzeslo-jadalniane', x, 0, 650, 0, { w: 460, h: 900, d: 520 });
    addDecor(def, 'krzeslo-jadalniane', x, 0, 1750, 180, { w: 460, h: 900, d: 520 });
  });
  addDecor(def, 'krzeslo-jadalniane', -2400, 0, 1200, 90, { w: 460, h: 900, d: 520 });
  addDecor(def, 'krzeslo-jadalniane', -400, 0, 1200, 270, { w: 460, h: 900, d: 520 });
  addDecor(def, 'zyrandol-papierowy', -1400, H, 1200, 0, { w: 500, h: 520, d: 500 });
  addDecor(def, 'miska-z-owocami', -1200, 760, 1200, 0, { w: 260, h: 180, d: 260 });
  addDecor(def, 'deska-do-krojenia', -1600, 760, 1200, 4, { w: 420, h: 34, d: 240 });
  addDecor(def, 'kwiaty-w-wazonie', S0 + 1700, C, B + 230, 0, { w: 260, h: 380, d: 180 });
  addDecor(def, 'monstera-srednia', 1900, 0, -400, 0, { w: 520, h: 1000, d: 520 });
  addDecor(def, 'dzbanek', S0 + 900, C, B + 230, 0, { w: 200, h: 360, d: 200 }); // S548: ceramika zamiast czerwono-turkusowego wazonu
  rug(def, 2000, 2600, -1300, 1150, '#D9C6AE');
  curtains(def, (0.455 - 0.5) * W, B + 120, 0, 1000, 1800, '#F4F2ED');
}
export const REF_KITCHENS = [
  {
    kind: 'kuchnia-ref-01', slug: 'kuchnia-ref-01', nameKey: 'demo.kuchniaRef01',
    room: { width: 5000, height: 2700, depth: 4000 },
    frontMat: 'm-ref-01-front', islandMat: 'm-travertine-honed18', topMat: 'm-travertine-honed18', shelfMat: 'm-travertine-honed18',
    handle: 'push', frontStyle: 'flat', topThickness: 40, upperH: 900,
    // S656: biel + kamień (trawertyn), jasna podłoga, neutralne światło dzienne (preset dayKitchen), cove białe 30%
    style: { wall: '#ECE9E3', floor: '#D8CBB8', type: 'planks', preset: 'oak-bleached', baseboard: '#ECE7DE', ceilingLight: { enabled: true, variant: 'perimeter', color: 'white', brightness: 30 }, band: { enabled: false, height: 1200, color: '#E4D7C3' } },
    openings: [
      { type: 'window', wall: 'left', pos: 0.55, w: 1500, h: 1400, sill: 950, winType: 'double' },
      { type: 'door', wall: 'front', pos: 0.14, w: 900 }
    ],
    build: build01
  },
  {
    kind: 'kuchnia-ref-03', slug: 'kuchnia-ref-03', nameKey: 'demo.kuchniaRef03', plinthLed: true,
    room: { width: 4500, height: 2700, depth: 3800 },
    frontMat: 'm-ref-03-front', topMat: 'm-ref-03-top', shelfMat: 'm-ref-03-brass',
    handle: 'bar-128-brass', frontStyle: 'shaker', topThickness: 30, upperH: 900,
    style: { wall: '#E8E3D8', floor: '#C9B79C', type: 'planks', preset: 'ash', baseboard: '#F1EFE8', ceilingLight: { enabled: true, variant: 'perimeter', color: 'warm', brightness: 90 }, band: { enabled: true, bottom: kitchen.TOP_BOTTOM + 30 - 1, height: kitchen.WALL_BASE_Y, color: '#F4F2EC', bandType: 'tiles', style: 'white', format: 'metro', bond: 'half', grout: 'light', walls: ['back', 'left'] } },
    openings: [
      { type: 'window', wall: 'back', pos: 0.30, w: 1100, h: 1300, sill: 950, winType: 'double' },
      { type: 'door', wall: 'front', pos: 0.39, w: 900 } /* S506: wejście na wolną ścianę (x -945..-45), nie w narożnik blokowany ciągiem L / słupkiem piekarnika */
    ],
    build: build03
  },
  {
    kind: 'kuchnia-ref-07', slug: 'kuchnia-ref-07', nameKey: 'demo.kuchniaRef07',
    room: { width: 2800, height: 2600, depth: 2400 },
    frontMat: 'm-ref-07-front', topMat: 'm-terrazzo-light18', shelfMat: 'm-ref-07-top',
    handle: 'knob-black', frontStyle: 'shaker', topThickness: 30, upperH: 900,
    style: { wall: '#E6E6E6', floor: '#C9A878', type: 'planks', preset: 'ash', baseboard: '#e8e2d6', ceilingLight: { enabled: true, variant: 'perimeter', color: 'warm', brightness: 80 }, band: { enabled: true, bottom: kitchen.TOP_BOTTOM + 30 - 1, height: kitchen.WALL_BASE_Y, color: '#F4F3EF', bandType: 'tiles', style: 'white', format: 'metro', bond: 'half', grout: 'light', walls: ['back'] } },
    openings: [
      { type: 'window', wall: 'back', pos: 0.62, w: 700, h: 1200, sill: 1000, winType: 'double' }, // S633: okno poza okapem/szafką szklaną
      { type: 'door', wall: 'front', pos: 0.18, w: 900 }
    ],
    build: build07
  },
  {
    kind: 'kuchnia-ref-09', slug: 'kuchnia-ref-09', nameKey: 'demo.kuchniaRef09', plinthLed: true,
    room: { width: 4000, height: 2600, depth: 3200 },
    frontMat: 'm-ref-09-front', islandMat: 'm-travertine-honed18', topMat: 'm-travertine-honed18', shelfMat: 'm-ref-09-oak',
    handle: 'push', frontStyle: 'flat', topThickness: 40, upperH: 900,
    style: { wall: '#93897A', floor: '#D6C3A5', type: 'planks', preset: 'ash', baseboard: '#E8DFCF', ceilingLight: { enabled: true, variant: 'perimeter', color: 'warm', brightness: 80 }, band: { enabled: true, bottom: kitchen.TOP_BOTTOM + 40 - 1, height: kitchen.WALL_BASE_Y, color: '#D8C6AC', bandType: 'stone', style: 'travertine', format: '60x120', grout: 'light', walls: ['back'] } },
    openings: [
      { type: 'window', wall: 'left', pos: 0.55, w: 1400, h: 1300, sill: 950, winType: 'double' },
      { type: 'door', wall: 'front', pos: 0.16, w: 900 }
    ],
    build: build09
  },
  {
    kind: 'kuchnia-ref-02', slug: 'kuchnia-ref-02', nameKey: 'demo.kuchniaRef02',
    room: { width: 4200, height: 2600, depth: 3600 },
    frontMat: 'm-ref-02-front', islandMat: 'm-ref-02-oak', topMat: 'm-ref-02-top', shelfMat: 'm-ref-02-top',
    handle: 'bar-128-black', frontStyle: 'shaker', topThickness: 40, upperH: 900,
    style: { wall: '#F4F1EA', floor: '#D9C4A7', type: 'planks', preset: 'oak-bleached', baseboard: '#F4F1EA', ceilingLight: { enabled: true, variant: 'perimeter', color: 'warm', brightness: 80 }, band: { enabled: false, height: 1200, color: '#EFE8DC' } },
    openings: [
      { type: 'window', wall: 'back', pos: 0.20, w: 1000, h: 1300, sill: 950, winType: 'double' }, // S633: 80 mm od szklanej górnej (po przesunięciu okapu)
      { type: 'door', wall: 'front', pos: 0.15, w: 900 }
    ],
    build: build02
  },
  {
    kind: 'kuchnia-ref-04', slug: 'kuchnia-ref-04', nameKey: 'demo.kuchniaRef04',
    room: { width: 3400, height: 2600, depth: 2800 },
    frontMat: 'm-ref-04-front', topMat: 'm-terrazzo-light18', shelfMat: 'm-ref-04-fluted',
    handle: 'push', frontStyle: 'flat', topThickness: 30, upperH: 900,
    style: { wall: '#F2F0EC', floor: '#D8C9B4', type: 'planks', preset: 'ash', baseboard: '#F2F0EC', ceilingLight: { enabled: true, variant: 'perimeter', color: 'warm', brightness: 80 }, band: { enabled: false, height: 1200, color: '#E4E1DA' } },
    openings: [
      { type: 'window', wall: 'back', pos: 0.83, w: 800, h: 1200, sill: 1000, winType: 'double' }, // S633: okno po prawej, wolne od górnych szafek
      { type: 'door', wall: 'front', pos: 0.20, w: 900 }
    ],
    build: build04
  },
  {
    kind: 'kuchnia-ref-05', slug: 'kuchnia-ref-05', nameKey: 'demo.kuchniaRef05',
    room: { width: 5200, height: 2800, depth: 4000 },
    frontMat: 'm-ref-05-front', topMat: 'm-ref-05-top', shelfMat: 'm-ref-05-top',
    handle: 'bar-128-black', frontStyle: 'shaker', topThickness: 40, upperH: 900,
    style: { wall: '#E4E4DF', floor: '#C7A97A', type: 'planks', preset: 'ash', baseboard: '#EDE8DC', ceilingLight: { enabled: true, variant: 'perimeter', color: 'warm', brightness: 80 }, band: { enabled: false, height: 1200, color: '#F3F1EB' } },
    openings: [
      { type: 'window', wall: 'left', pos: 0.55, w: 1600, h: 1400, sill: 950, winType: 'double' },
      { type: 'door', wall: 'front', pos: 0.14, w: 900 }
    ],
    build: build05
  },
  {
    kind: 'kuchnia-ref-06', slug: 'kuchnia-ref-06', nameKey: 'demo.kuchniaRef06',
    room: { width: 4000, height: 2700, depth: 3200 },
    frontMat: 'm-ref-06-front', topMat: 'm-ref-06-top', shelfMat: 'm-ref-06-top',
    handle: 'bar-128-brass', frontStyle: 'shaker', topThickness: 40, upperH: 900,
    style: { wall: '#F2EFE8', floor: '#D8CBB8', type: 'tiles', preset: 'tile-beige', baseboard: '#F1E9D6', ceilingLight: { enabled: true, variant: 'perimeter', color: 'warm', brightness: 80 }, band: { enabled: true, bottom: kitchen.TOP_BOTTOM + 40 - 1, height: kitchen.WALL_BASE_Y, color: '#F2EFE8', bandType: 'tiles', style: 'white', format: 'metro', bond: 'half', grout: 'light', walls: ['back', 'left'] } },
    openings: [
      { type: 'window', wall: 'left', pos: 0.75, w: 700, h: 1200, sill: 1000, winType: 'double' }, // S633: okno poza górną szafką
      { type: 'door', wall: 'front', pos: 0.15, w: 900 }
    ],
    build: build06
  },
  {
    kind: 'kuchnia-ref-08', slug: 'kuchnia-ref-08', nameKey: 'demo.kuchniaRef08',
    room: { width: 6000, height: 3000, depth: 4500 },
    frontMat: 'm-ref-08-front', topMat: 'm-ref-08-top', shelfMat: 'm-ref-08-shelf',
    handle: 'push', frontStyle: 'flat', topThickness: 40, upperH: 900,
    style: { wall: '#8D877E', floor: '#B9A58F', type: 'tiles', preset: 'tile-concrete', baseboard: '#111111', ceilingLight: { enabled: true, variant: 'perimeter', color: 'warm', brightness: 95 }, band: { enabled: true, bottom: kitchen.TOP_BOTTOM + 40 - 1, height: kitchen.WALL_BASE_Y, color: '#3A3A3A', bandType: 'tiles', style: 'white', format: '30x60', grout: 'dark', walls: ['back'] } }, // S536: jaśniejsze ściany (grafit na grafit był nieczytelny)
    openings: [
      { type: 'window', wall: 'back', pos: 0.08, w: 900, h: 1900, sill: 300, winType: 'double' },
      { type: 'window', wall: 'left', pos: 0.55, w: 1300, h: 1500, sill: 800, winType: 'double' },
      { type: 'door', wall: 'front', pos: 0.16, w: 900 }
    ],
    build: build08
  },
  {
    kind: 'kuchnia-ref-10', slug: 'kuchnia-ref-10', nameKey: 'demo.kuchniaRef10',
    room: { width: 5500, height: 2700, depth: 4200 },
    frontMat: 'm-ref-10-front', islandMat: 'm-ref-10-top', topMat: 'm-ref-10-top', shelfMat: 'm-ref-10-top',
    handle: 'bar-128-black', frontStyle: 'shaker', topThickness: 40, upperH: 900,
    style: { wall: '#F3F1EC', floor: '#E4D6BF', type: 'planks', preset: 'ash', baseboard: '#F3F1EC', ceilingLight: { enabled: true, variant: 'perimeter', color: 'warm', brightness: 80 }, band: { enabled: true, bottom: kitchen.TOP_BOTTOM + 40 - 1, height: kitchen.WALL_BASE_Y, color: '#F4F2ED', bandType: 'tiles', style: 'white', format: 'metro', bond: 'half', grout: 'light', walls: ['back'] } },
    openings: [
      { type: 'window', wall: 'back', pos: 0.455, w: 900, h: 1300, sill: 950, winType: 'double' },
      { type: 'door', wall: 'front', pos: 0.15, w: 900 }
    ],
    build: build10
  }
];

export function refKitchenDef(kind) { return REF_KITCHENS.find((k) => k.kind === kind) || null; }
export function isRefKitchenKind(kind) { return !!refKitchenDef(kind); }
export function isRefKitchenSlug(slug) { return !!REF_KITCHENS.find((k) => k.slug === slug); }
export function refKitchenBySlug(slug) { return REF_KITCHENS.find((k) => k.slug === slug) || null; }
export function refKitchenStyle(kind) { const d = refKitchenDef(kind); return d ? baseStyle(d) : null; }

export function buildRefKitchen(kind) {
  const def = refKitchenDef(kind);
  if (!def) return null;
  ensureRefMaterials();
  store.setRoom({ width: def.room.width, height: def.room.height, depth: def.room.depth });
  store.clearOpenings();
  store.clearPlanWalls();
  store.setPlanStairs([]);
  store.setPlanLabels([{ x: 0, z: 0, name: i18n.t(def.nameKey) }]);
  store.state.elements = [];
  store.state.groups = [];
  store.state.hardware = [];
  kitchen.setKitchenRun(null);
  (def.openings || []).forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w, o));
  def.build(def);
  normalizeEdgeBanding();
  return kitchen.getKitchenRuns();
}

// Tryb ?room-icon=<slug> (render-room-icons.mjs): przygotowanie sceny bez appkowego UI.
export function prepareRefKitchenIcon(slug) {
  const def = refKitchenBySlug(slug);
  if (!def) return false;
  const st = refKitchenStyle(def.kind);
  store.setSlope(0);
  store.setSlopeAngle(40);
  store.setWallBand(st.band || { enabled: false, height: 1200, color: '#a8c8d8' });
  store.setWallColor(st.wall);
  store.setFloorColor(st.floor);
  store.setFloorType(st.type);
  store.setFloorPreset(st.preset || '');
  store.setCeilingLight(st.ceilingLight || null);
  store.setBaseboard({ enabled: true, height: 80, color: st.baseboard || '#e8e2d6' });
  store.state.elements = [];
  store.state.groups = [];
  store.state.hardware = [];
  store.clearOpenings();
  store.clearPlanWalls();
  store.setPlanStairs([]);
  store.setPlanLabels([{ x: 0, z: 0, name: i18n.t(def.nameKey) }]);
  kitchen.setKitchenRun(null);
  buildRefKitchen(def.kind);
  store.state.elements = store.state.elements.filter((e) => !decorations.isLampElement(e) || e.light === true);
  return true;
}

export function loadRefKitchen(kind, ctx) {
  const def = refKitchenDef(kind);
  if (!def) return false;
  const c = ctx || {};
  const doc = (typeof document !== 'undefined') ? document : null;
  const $ = (id) => (doc && doc.getElementById ? doc.getElementById(id) : null);
  if (typeof c.introDismiss === 'function') c.introDismiss();
  if (typeof c.setActiveSlug === 'function') c.setActiveSlug(def.slug);
  if (typeof c.setDemoProjectName === 'function') c.setDemoProjectName(i18n.t(def.nameKey));
  const rw = $('room-w'), rh = $('room-h'), rd = $('room-d');
  if (rw) rw.value = def.room.width; if (rh) rh.value = def.room.height; if (rd) rd.value = def.room.depth;
  const sl = $('slope'), sa = $('slope-angle');
  if (sl) sl.value = 0; if (sa) sa.value = 40;
  const st = refKitchenStyle(kind);
  store.setSlope(0); store.setSlopeAngle(40);
  store.setBaseboard({ enabled: true, height: 80, color: st.baseboard || '#e8e2d6' });
  store.setWallBand(st.band || { enabled: false, height: 1200, color: '#a8c8d8' });
  store.setWallColor(st.wall); if ($('wall-color')) $('wall-color').value = st.wall;
  store.setFloorColor(st.floor); if ($('floor-color')) $('floor-color').value = st.floor;
  store.setFloorType(st.type); if ($('floor-type')) $('floor-type').value = st.type;
  store.setFloorPreset(st.preset || '');
  store.setCeilingLight(st.ceilingLight || null);
  store.setShowRoom(true); if ($('room-show')) $('room-show').checked = true;
  // S503: kuchnie ref maja wiele materialow z recepta mikrostrktury (lastryko/fluted/cegla/dab) — 1024 px generowane
  // synchronicznie blokowalo start >60 s i zwiekszalo pamiec (crash headless). W czasie ladowania demo 512 px, potem 1024.
  const prevMicro = getMicroSize();
  setMicroSize(512);
  buildRefKitchen(kind);
  store.setSelectedId(null);
  store.setMultiSelect([]);
  if (typeof c.afterStateChange === 'function') c.afterStateChange();
  if (typeof c.applyWorkMode === 'function') c.applyWorkMode('presentation');
  if (typeof c.applyViewUI === 'function') c.applyViewUI('persp');
  if (c.scene) {
    try { c.scene.updateGrid && c.scene.updateGrid(); c.scene.updateRoom && c.scene.updateRoom(); c.scene.buildScene && c.scene.buildScene(); c.scene.frameRoom && c.scene.frameRoom(); c.scene.updateGridVisibility && c.scene.updateGridVisibility(); } catch (e) {}
  }
  if (typeof c.renderOpenings === 'function') c.renderOpenings();
  if (typeof c.applySampleCamera === 'function' && c.scene) { try { c.applySampleCamera(c.scene, i18n.t(def.nameKey)); } catch (e) {} }
  // S494: start w eye-level z biblioteki kadrów (hero 28–35 mm, bohater w 1/3) zamiast kadru ramowego
  try { if (c.scene) applySampleShot(c.scene, i18n.t(def.nameKey), 'hero', { w: def.room.width, d: def.room.depth, h: def.room.height }); } catch (e) {}
  if (store.workMode === 'plan' && typeof c.drawPlanFull === 'function') c.drawPlanFull();
  if (typeof c.saveDraftSoon === 'function') c.saveDraftSoon();
  setMicroSize(prevMicro || 0); // S503: po zbudowaniu sceny wraca pelna jakosc PBR dla kolejnych elementow
  return true;
}
