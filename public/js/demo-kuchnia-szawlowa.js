// S244: PRZYKŁAD — kuchnia szałwiowa w U (3 ściany) ze zdjęcia.
// Fronty shaker w szałwiowej zieleni (m-sage18) + czarne gałki (knob-black), blat dąb 40 mm monolit U (krawędź R10),
// podłoga marmur 60×120 (floor-library 'tile-marble'), lamele drewniane za blatem, szafki górne do sufitu z ciepłym LED (COB),
// okno nad zlewem (lewa ściana), ciemny zlew, 2 lampy wiszące, zegar ścienny + dekoracje (owoce, słoiki, deski, czajnik, zioła).
import * as store from './store.js';
import * as kitchen from './kitchen.js';
import * as decorations from './decorations.js';
import * as i18n from './i18n.js';

export const KUCHNIA_SZAWLOWA_NAME = 'Kuchnia szałwiowa (U)';
export const KUCHNIA_SZAWLOWA_SLUG = 'kuchnia-szawlowa';
export const KUCHNIA_SZAWLOWA_ROOM = { width: 2440, depth: 3800, height: 2500 }; // wąskie U (wejście 1200 mm między blatami)
export const KUCHNIA_SZAWLOWA_MATERIAL = 'm-sage18';
export const KUCHNIA_SZAWLOWA_TOP_MATERIAL = 'm-oak-natural18';
export const KUCHNIA_SZAWLOWA_FLOOR_PRESET = 'tile-marble';
export const KUCHNIA_SZAWLOWA_HANDLE = 'knob-black';
// Okno na ścianie lewej (nad zlewem): środek 1880 mm od narożnika tylnego wzdłuż ściany.
export const KUCHNIA_SZAWLOWA_WINDOW = { wall: 'left', winType: 'double', w: 1100, h: 1320, sill: 1010, center: 1880 };
// Wejście do kuchni: drzwi 900×2000 w środku ściany przedniej (skrzydło otwierane do wnętrza).
export const KUCHNIA_SZAWLOWA_DOOR = { wall: 'front', pos: 0.5, w: 900 };
export const KUCHNIA_SZAWLOWA_COUNTER_Y = kitchen.TOP_BOTTOM + 40; // 821 + blat 40 mm = 861

const WALL_T = kitchen.WALL_T;
const DEPTH = KUCHNIA_SZAWLOWA_ROOM.depth;
const WIDTH = KUCHNIA_SZAWLOWA_ROOM.width;
const WALL_LEFT_X = -WIDTH / 2 + WALL_T;   // lico ściany lewej (-1200)
const WALL_BACK_Z = -DEPTH / 2 + WALL_T;   // lico ściany tylnej (-1880)
const WIN_Z = WALL_BACK_Z + KUCHNIA_SZAWLOWA_WINDOW.center; // 0
const WIN_Z0 = WIN_Z - KUCHNIA_SZAWLOWA_WINDOW.w / 2;

// Styl pomieszczenia (do setSampleBand): ściany biel/ciepły beż, podłoga marmur, lamele za blatem (lewa/tył/prawa).
export function kuchniaSzawlowaStyle() {
  const halfD = DEPTH / 2;
  return {
    wall: '#efede6',
    floor: '#f1f0ec',
    type: 'tiles',
    preset: KUCHNIA_SZAWLOWA_FLOOR_PRESET,
    band: {
      enabled: true, bottom: KUCHNIA_SZAWLOWA_COUNTER_Y - 1, height: kitchen.WALL_BASE_Y, bandType: 'lamel', color: '#c9a67a',
      walls: ['left', 'back', 'right'],
      spans: {
        back: [-WIDTH / 2, WIDTH / 2],
        left: [-halfD, WIN_Z0 - 30],
        right: [-halfD, 650]
      }
    }
  };
}

// Drzwi wejściowe (do store.addOpening): ściana przednia, środek, szer. 900 (skrzydło + klamka + łuk otwarcia rysuje scena).
export function kuchniaSzawlowaDoor() {
  return { type: 'door', wall: KUCHNIA_SZAWLOWA_DOOR.wall, pos: KUCHNIA_SZAWLOWA_DOOR.pos, w: KUCHNIA_SZAWLOWA_DOOR.w };
}

// Okno (do store.addOpening): nad zlewem na ścianie lewej, parapet 1010 mm.
export function kuchniaSzawlowaWindow() {
  return {
    type: 'window', wall: KUCHNIA_SZAWLOWA_WINDOW.wall,
    pos: (WIN_Z + DEPTH / 2) / DEPTH,
    w: KUCHNIA_SZAWLOWA_WINDOW.w, h: KUCHNIA_SZAWLOWA_WINDOW.h, sill: KUCHNIA_SZAWLOWA_WINDOW.sill,
    winType: KUCHNIA_SZAWLOWA_WINDOW.winType
  };
}

function mkItem(type, width, extra) {
  const tp = kitchen.KITCHEN_TYPES.find((t) => t.key === type);
  if (!tp) return null;
  const it = { id: store.newId('k'), type, width: width || tp.w, height: tp.h, depth: tp.d };
  if (tp.params && tp.params.doors != null) it.doors = tp.params.doors;
  if (tp.key === 'sink') it.sinkDecor = true;
  if (extra) Object.assign(it, extra);
  return it;
}

// Element ciągu: czarne gałki (skrzydła i szuflady — jak na zdjęciu).
function kn(type, width, extra) {
  return mkItem(type, width, Object.assign({ handleModel: KUCHNIA_SZAWLOWA_HANDLE }, extra || {}));
}

// S719: puste miejsce górne (zamiast upperOffset) — odstępnik na początku rzędu górnego.
function emptyTop(width) {
  return mkItem('empty-top', width, { height: KUCHNIA_SZAWLOWA_ROOM.height - kitchen.WALL_BASE_Y });
}

// Szafka wisząca do sufitu (1450..2500 = 1050 mm) z ciepłą taśmą LED COB pod spodem.
function upper(type, width, extra) {
  return mkItem(type, width, Object.assign({
    height: KUCHNIA_SZAWLOWA_ROOM.height - kitchen.WALL_BASE_Y,
    handleModel: KUCHNIA_SZAWLOWA_HANDLE, underLightType: 'cob'
  }, extra || {}));
}

function mkRun(wall, items, extra) {
  const mat = KUCHNIA_SZAWLOWA_MATERIAL;
  const run = {
    wall, offset: 0, upperOffset: 0, alignEnd: false,
    ceilingHeight: KUCHNIA_SZAWLOWA_ROOM.height,
    items: items.filter(Boolean),
    material: mat, bodyMaterial: mat, topMaterial: KUCHNIA_SZAWLOWA_TOP_MATERIAL,
    frontStyle: 'shaker', frontProfile: 'rect', finish: 'mat',
    blatMode: 'monolith', blatPreset: 'drewno40', topThickness: 40, blatEdge: 'round10', blatJoint: 'butt'
  };
  if (extra) Object.assign(run, extra);
  return run;
}

// Element dekoracji (model GLB lub sprzęt proceduralny) w punkcie (x, y, z), obrót ry w stopniach.
function addDecor(decId, x, y, z, ry, over) {
  const dec = decorations.decorationById(decId);
  if (!dec) return null;
  const o = over || {};
  const rad = ((ry || 0) * Math.PI) / 180;
  let el;
  if (dec.proc) {
    el = {
      id: store.newId(), type: 'appliance', appliance: dec.proc, name: i18n.t(dec.labelKey),
      materialId: dec.materialId || KUCHNIA_SZAWLOWA_MATERIAL,
      width: dec.width || 600, height: dec.height || 200, depth: dec.depth || 500, grain: 0,
      transform: { x, y: dec.hanging ? KUCHNIA_SZAWLOWA_ROOM.height : (y || 0), z, rx: 0, ry: rad, rz: 0 }
    };
    ['art', 'color', 'fill', 'frame', 'matte', 'faucetType', 'faucetMount', 'faucetColor', 'sinkType', 'sinkColor', 'lightOn'].forEach((k) => {
      if (o[k] !== undefined) el[k] = o[k]; else if (dec[k] !== undefined) el[k] = dec[k];
    });
  } else {
    el = {
      id: store.newId(), type: 'model', model: dec.model, name: i18n.t(dec.labelKey),
      materialId: KUCHNIA_SZAWLOWA_MATERIAL, width: dec.width || 200, height: dec.height || 200, depth: dec.depth || 200, grain: 0,
      flat: !!dec.flat, hanging: !!dec.hanging,
      transform: { x, y: dec.hanging ? KUCHNIA_SZAWLOWA_ROOM.height : (y || 0), z, rx: 0, ry: rad, rz: 0 }
    };
    if (dec.rot) el.rot = { rx: ((dec.rot.rx || 0) * Math.PI) / 180, ry: ((dec.rot.ry || 0) * Math.PI) / 180, rz: ((dec.rot.rz || 0) * Math.PI) / 180 };
    // S268: dekoracja z presetu (np. kot) moze dostac flagi zachowania z over.
    ['catWalk', 'catWalkArea'].forEach((k) => { if (o[k] !== undefined) el[k] = o[k]; });
  }
  if (o.w) el.width = o.w;
  if (o.h) el.height = o.h;
  if (o.d) el.depth = o.d;
  el.noCollide = true; // S244: dekoracje na blacie/parapecie/ścianie - poza kolizjami (jak deko AGD w kuchni)
  store.state.elements.push(el);
  return el;
}

// Pozioma półka/deska (panel w materiale dębowym): yTop = górna płaszczyzna.
function addBoard(name, x, yTop, z, w, d, t, matId, noCollide) {
  const el = {
    id: store.newId(), type: 'panel', name, width: w, height: d, thickness: t, materialId: matId || KUCHNIA_SZAWLOWA_TOP_MATERIAL, grain: 0,
    edgeBanding: { top: true, bottom: true, left: true, right: true },
    transform: { x, y: yTop - t / 2, z, rx: -Math.PI / 2, ry: 0, rz: 0 }
  };
  if (noCollide) el.noCollide = true; // S244: parapet/półki wiszą na ścianie - nie liczymy ich w kolizjach DRC z blatem/zlewem
  store.state.elements.push(el);
  return el;
}

// Kolorystyka dekoracji: liście/owoce/słoiki wg katalogu dekorów (GLB); parapet i półki: dąb.
function buildDecor() {
  const Y = KUCHNIA_SZAWLOWA_COUNTER_Y;
  const L = WALL_LEFT_X;   // -1200 (ściana lewa)
  const B = WALL_BACK_Z;   // -1880 (ściana tylna)

  // --- Parapet okna: szersza dębowa deska (pod doniczki) w dwóch odcinkach — z przerwą na baterię zlewu ---
  // S248: przerwa obejmuje całą bryłę baterii (czarna bateria z lewej + wbudowana bateria zlewu w świetle okna),
  // żeby kran nie przechodził przez deskę parapetu (DRC: drc.faucetSill). Deska: z -610..-480 | przerwa -480..-160 | z -160..610.
  const sillY = KUCHNIA_SZAWLOWA_WINDOW.sill - 2;
  addBoard('Parapet (dąb) lewy', L + 100, sillY, WIN_Z - 545, 200, 130, 30, 'm-oak-natural18', true);
  addBoard('Parapet (dąb)', L + 100, sillY, WIN_Z + 225, 200, 770, 30, 'm-oak-natural18', true);
  // S302: trzy doniczki mieszczą się na prawym odcinku deski (z -160..610) z 10 mm odstępów i nie wchodzą w baterie.
  // Donica (GLB 1,238 × 0,865 × 0,45 m) jest szeroka: przy h 155 ma ~222 mm, wcześniej przy 270 aż 386 mm i sięgała do z -243
  // (wbudowana bateria zlewu -185, czarna bateria -257). Szerokości wg proporcji modeli (h × W/H), x wg głębokości.
  addDecor('donica', L + 105, sillY, WIN_Z - 39, 90, { w: 222, h: 155, d: 81 });
  addDecor('galaz-oliwna', L + 104, sillY, WIN_Z + 196, 90, { w: 228, h: 310, d: 183 }); // S421: gałąź oliwna zamiast kwiatów
  // S401: monstera mniejsza i cofnięta na deskę — wcześniej wystawała 56 mm poza krawędź parapetu („by spadła”)
  addDecor('galaz-oliwna', L + 101, sillY, WIN_Z + 460, 90, { w: 202, h: 210, d: 182 }); // S432: zieleń proceduralna (GLB renderowało się białe)

  // --- Lewy blat: miska z owocami (przód), stojak na noże (róg) ---
  addDecor('miska-oliwki', -880, Y, 470, 90, { w: 400, h: 240, d: 400 }); // S421: oliwki zamiast owoców RGB
  addDecor('stojak-noze', L + 110, Y, B + 210, 90, { w: 130, h: 240, d: 100 });

  // --- Zlew: czarna bateria wysoka (lewy róg zlewu) ---
  addDecor('bateria', L + 130, Y, -440, 0, { faucetType: 'high-arc', faucetColor: 'black', faucetMount: 'deck' });

  // --- Tylny blat: 3 słoiki, deska z chlebem, ekspres, czajnik na prawym blacie ---
  addDecor('sloik', -520, Y, B + 180, 0, { w: 108, h: 200, d: 108 });
  addDecor('sloik', -405, Y, B + 180, 0, { w: 108, h: 200, d: 108 });
  addDecor('sloik', -290, Y, B + 180, 0, { w: 108, h: 200, d: 108 });
  addDecor('deska-do-krojenia', -70, Y, B + 180, 4, { w: 480, h: 34, d: 255 });
  addDecor('chleb', -80, Y + 34, B + 170, 8, { w: 110, h: 100, d: 240 });
  addDecor('ekspres-przelewowy', 130, Y, B + 190, 0, { w: 190, h: 340, d: 300 });
  addDecor('czajnik', 1080, Y, 150, 90, { w: 200, h: 260, d: 200 });

  // --- Półki z przyprawami na ścianie tylnej (pod szafkami górnymi) + słoiczki ---
  addBoard('Półka przyprawy (dolna)', 330, 1255, B + 75, 560, 130, 18, 'm-oak-natural18', true);
  addBoard('Półka przyprawy (górna)', 330, 1335, B + 75, 560, 130, 18, 'm-oak-natural18', true);
  [150, 265, 380, 495].forEach((x) => {
    addDecor('sloik', x, 1255, B + 80, 0, { w: 74, h: 112, d: 74 });
    addDecor('sloik', x, 1335, B + 80, 0, { w: 70, h: 100, d: 70 });
  });

  // --- 2 lampy wiszące nad blatem przy oknie (czarne, industrialne) ---
  addDecor('lampa-wiszaca', -1010, KUCHNIA_SZAWLOWA_ROOM.height, -300, 0, { w: 250, h: 600, d: 250 });
  addDecor('lampa-wiszaca', -1010, KUCHNIA_SZAWLOWA_ROOM.height, 90, 0, { w: 250, h: 620, d: 250 });

  // --- Oświetlenie sufitowe (2 małe plafony wpuszczane) ---
  addDecor('plafon', -260, KUCHNIA_SZAWLOWA_ROOM.height, -1100, 0, { w: 170, h: 46, d: 170 });
  addDecor('plafon', 180, KUCHNIA_SZAWLOWA_ROOM.height, -420, 0, { w: 170, h: 46, d: 170 });

  // --- Zegar ścienny na ścianie lewej (przy wejściu) ---
  addDecor('zegar-scienny', L + 26, 1520, 760, 90, { w: 380, h: 380, d: 44, color: '#2b2d31' });

  // S268: kot-chodzik na srodku przejscia miedzy blatami (klik = miau + podskok; catWalk tylko w Prezentacji).
  addDecor('kot', 0, 0, 900, 180, { catWalk: true, catWalkArea: 'floor' });
}

// S244: komplet okleiny na płytach kuchni — po obrocie ciągu na prawej ścianie krawędzie z flagą "brak okleiny"
// wypadały od strony pokoju i renderowały się na czerwono (rawMat). Fronty (drzwi/szuflady) mają już okleinę wszędzie.
function normalizeEdgeBanding() {
  const ids = new Set((store.state.groups || []).filter((g) => g && g.kitchenRun).map((g) => g.id));
  (store.state.elements || []).forEach((e) => {
    if (!e || !e.groupId || !ids.has(e.groupId) || !e.edgeBanding) return;
    e.edgeBanding = { top: true, bottom: true, left: true, right: true };
  });
}

// Buduje całą scenę kuchni (pokój + okno + 3 ciągi + dekoracje). Zwraca ciągi kuchni.
export function buildKuchniaSzawlowa() {
  store.setRoom({ width: KUCHNIA_SZAWLOWA_ROOM.width, height: KUCHNIA_SZAWLOWA_ROOM.height, depth: KUCHNIA_SZAWLOWA_ROOM.depth });
  store.clearOpenings();
  const w = kuchniaSzawlowaWindow();
  store.addOpening(w.type, w.wall, w.pos, w.w, { w: w.w, h: w.h, sill: w.sill, winType: w.winType });
  const dr = kuchniaSzawlowaDoor();
  store.addOpening(dr.type, dr.wall, dr.pos, dr.w);

  // Ciąg 1 — ściana lewa (od tylnego narożnika do przodu): narożna 128×60 LeMans II (S306: zamiast karuzeli 3/4), zlew pod oknem, 2× szuflady, szafka.
  // S248: szafka górna 700 (zamiast 1270 w rogu) przesunięta o 600 — w rogu jej prawe skrzydło (zawias od tyłu)
  // było blokowane przez szafkę górną ciągu tył; teraz kończy się 30 mm przed oknem, a róg należy do ciągu tył.
  // S719: odsunięcie 600 realizuje puste miejsce górne na początku rzędu (upperOffset = 0).
  const r1 = mkRun('left', [
    kn('corner-128-lemans'),
    kn('sink', 800, { sinkType: 'ceramic', sinkColor: 'graphite' }),
    kn('drawers', 600, { drawers: 4 }),
    kn('drawers', 600, { drawers: 4 }),
    kn('base-door', 480, { doors: 1 }),
    emptyTop(600),
    upper('wall-door', 700, { doors: 2 })
  ], { upperOffset: 0 });
  kitchen.setKitchenRun(r1);
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });

  // Ciąg 2 — ściana tylna (oś 600 = drugie ramię narożnej): szuflady 600, szafka 600; 3 szafki górne 500/490/472 (od 600 do 2062 = 18 mm przed szafkami prawej ściany).
  const r2 = kitchen.addKitchenRun({ wall: 'back' });
  if (r2) {
    const mat = KUCHNIA_SZAWLOWA_MATERIAL;
    Object.assign(r2, {
      material: mat, bodyMaterial: mat, topMaterial: KUCHNIA_SZAWLOWA_TOP_MATERIAL,
      frontStyle: 'shaker', frontProfile: 'rect', finish: 'mat',
      blatMode: 'monolith', blatPreset: 'drewno40', topThickness: 40, blatEdge: 'round10', blatJoint: 'butt',
      upperOffset: 0
    });
    r2.items.push(
      kn('drawers', 600, { drawers: 3 }),
      kn('base-door', 600, { doors: 1 }),
      upper('wall-door', 500, { doors: 1 }),
      upper('wall-door', 490, { doors: 1 }),
      upper('wall-door', 472, { doors: 1 })
    );
    // S410 (uwaga 20261227-135815-ac6d): w rogu było niewykorzystane miejsce - dokańczamy rząd górny szafką BEZ DRZWI
    // (przedłużenie istniejącej zabudowy) aż do ściany prawej; szerokość z pozostałego odcinka ściany.
    // S413 (uwaga 20261227-170050-9428): ten róg to ślepy narożnik (przód zasłonięty szafką prawej ściany — nie da się
    // do niego dostać), więc zamiast otwartych półek szafka jest zamknięta stałym frontem (bez drzwi, bez półek w środku).
    const lay2 = kitchen.computeLayout(r2);
    const fillW = Math.round((Number(r2.wallLength) || 0) - (Number(r2.offset) || 0) - lay2.upperEnd - 2);
    if (fillW >= 120) {
      r2.items.push(upper('wall-door', fillW, { doors: 0, shelfCount: 0 }));
    }
    kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
    if (fillW >= 120) {
      // Stały front (panel w kolorze frontów) zamykający ślepy róg — płaszczyzna jak drzwi sąsiedniej szafki (z=-1551).
      const frontEl = {
        id: store.newId(), type: 'panel', name: 'Front rogu (ślepy)',
        width: fillW - 6, height: 1044, thickness: 18, materialId: KUCHNIA_SZAWLOWA_MATERIAL, grain: 0, noCollide: true,
        edgeBanding: { top: true, bottom: true, left: true, right: true },
        transform: {
          x: -WIDTH / 2 + WALL_T + (Number(r2.offset) || 0) + lay2.upperEnd + fillW / 2,
          y: (kitchen.WALL_BASE_Y + KUCHNIA_SZAWLOWA_ROOM.height) / 2,
          z: -DEPTH / 2 + WALL_T + 320 + 9,
          rx: 0, ry: 0, rz: 0
        }
      };
      store.state.elements.push(frontEl);
    }
  }

  // Ciąg 3 — ściana prawa (wyrównany do tyłu): lodówka w zabudowie, wysoka 2-skrzydłowa, szuflady, piekarnik pod blatem, narożna 128×60 Magic Corner II (S306: zamiast karuzeli 3/4).
  // Szafki górne od 1280 (za szafką wysoką) do narożnika: 4× ~600.
  const r3 = kitchen.addKitchenRun({ wall: 'right' });
  if (r3) {
    const mat = KUCHNIA_SZAWLOWA_MATERIAL;
    Object.assign(r3, {
      material: mat, bodyMaterial: mat, topMaterial: KUCHNIA_SZAWLOWA_TOP_MATERIAL,
      frontStyle: 'shaker', frontProfile: 'rect', finish: 'mat',
      blatMode: 'monolith', blatPreset: 'drewno40', topThickness: 40, blatEdge: 'round10', blatJoint: 'butt',
      // S248: 4×530 = 2120 (koniec 3400 mm = 31 mm przed frontem szafek ciągu tył) — ostatnie skrzydło przy narożniku
      // nie uderza już w szafkę górną ciągu tył (wcześniej 4×600/640 dochodziło do samego rogu).
      upperOffset: 0
    });
    r3.items.push(
      mkItem('fridge', 600, { height: KUCHNIA_SZAWLOWA_ROOM.height, handleModel: KUCHNIA_SZAWLOWA_HANDLE }),
      kn('tall', 680, { height: KUCHNIA_SZAWLOWA_ROOM.height, doors: 2 }),
      kn('drawers', 600, { drawers: 3 }),
      kn('oven', 600),
      kn('corner-128-magic'),
      emptyTop(1280), // S719: odsunięcie górnych 1280 mm (za szafką wysoką) bez upperOffset
      upper('wall-door', 530, { doors: 1 }),
      // S421: okap pełnej wysokości (szafka pod okapem jak pozostałe górne — 1450–2500) nad płytą indukcyjną
      upper('hood', 530, { doors: 2 }),
      upper('wall-door', 530, { doors: 1 }),
      upper('wall-door', 530, { doors: 1 })
    );
    kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  }

  kitchen.setActiveKitchenRun(r1.id);
  normalizeEdgeBanding();
  buildDecor();
  return kitchen.getKitchenRuns();
}
