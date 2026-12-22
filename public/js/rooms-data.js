// rooms-data.js — dane pomieszczeń przykładowych: wymiary, umeblowanie, otwory, parter domu (rzut).
// Wydzielone z app.js, żeby dane były łatwe do edycji niezależnie od logiki UI.

export const ROOM_PRESETS = [
  { name: 'Salon', w: 5000, h: 2500, d: 4000 },
  { name: 'Sypialnia', w: 3500, h: 2500, d: 4000 },
  { name: 'Biuro', w: 3000, h: 2500, d: 3000 },
  { name: 'Przedpokój', w: 2000, h: 2500, d: 4000 },
  { name: 'Łazienka', w: 2500, h: 2500, d: 3000 },
  { name: 'Garaż', w: 5000, h: 2600, d: 6000 },
  { name: 'Poddasze', w: 4000, h: 2600, d: 3500, slope: 900 },
  { name: 'Poddasze — szafa pod skos', w: 4000, h: 2500, d: 4200, slope: 1600, slopeAngle: 40 },
  { name: 'Kuchnia', w: 4000, h: 2500, d: 3500 },
  { name: 'Pralnia', w: 2000, h: 2500, d: 2300 },
  { name: 'Pokój nastolatka', w: 3600, h: 2500, d: 3200 },
  { name: 'Salon — wariant 2', w: 5000, h: 2500, d: 4000 },
  { name: 'Salon boho', w: 4800, h: 2600, d: 4200 },
  { name: 'Sypialnia hotelowa', w: 4600, h: 2700, d: 4200 },
  { name: 'Kuchnia z wyspą', w: 5400, h: 2600, d: 4400 },
  { name: 'Pokój niemowlaka', w: 3200, h: 2500, d: 3400 },
  { name: 'Pokój 5-latka', w: 3400, h: 2500, d: 3600 },
  { name: 'Łazienka z wanną', w: 3600, h: 2500, d: 4200 }
];

// Styl kolorystyczny pomieszczeń przykładowych: kolor ścian, kolor i typ podłogi oraz pas płytek na ścianach (band).
// Łazienka: płytki na całej wysokości ścian (do sufitu 2500 mm); Pralnia: pas do 1400 mm.
// Kuchnie: kafelki (backsplash) nad blatem — od blatu (bottom 859) do szafek górnych (height 1450–1500),
// tylko na ścianie ciągu roboczego (walls) i na jego długości od słupka do końca blatu (spans, mm względem środka ściany).
// SAMPLE_STYLE nie zawiera „Mieszkania w bloku” — jego styl z kafelkami to MIESZKANIE_STYLE poniżej.
export const SAMPLE_STYLE = {
  'Salon': { wall: '#e8dfcf', floor: '#a9713f', type: 'planks' },
  'Sypialnia': { wall: '#e4dcd0', floor: '#c49a6c', type: 'planks' },
  'Biuro': { wall: '#e4e7e2', floor: '#8f6a45', type: 'planks' },
  'Przedpokój': { wall: '#eae5da', floor: '#9c7a52', type: 'planks' },
  'Łazienka': { wall: '#eef1f2', floor: '#b9c4c8', type: 'tiles', band: { enabled: true, height: 2500, color: '#cfe2e8' } },
  'Garaż': { wall: '#dcdcd8', floor: '#9a9c9e', type: 'tiles' },
  'Poddasze': { wall: '#ebe4d6', floor: '#b98b58', type: 'planks' },
  'Poddasze — szafa pod skos': { wall: '#ebe4d6', floor: '#b98b58', type: 'planks' },
  // kafelki nad blatem: ciąg roboczy na ścianie tylnej x -1530..1170 (słupki 450..3150 od lewej ściany), okno wycina dziurę w kafelkach
  'Kuchnia': { wall: '#e9ece9', floor: '#b9ad9c', type: 'tiles', band: { enabled: true, bottom: 859, height: 1450, color: '#d5e2dc', walls: ['back'], spans: { back: [-1530, 1170] } } },
  'Pralnia': { wall: '#eef1f2', floor: '#b9c4c8', type: 'tiles', band: { enabled: true, height: 1400, color: '#d7e2e6' } },
  'Pokój nastolatka': { wall: '#e6e3ee', floor: '#c49a6c', type: 'planks' },
  'Salon — wariant 2': { wall: '#e9e6e0', floor: '#b98b58', type: 'planks' },
  // oświetlenie sufitowe LED (cove) jako demo: obwodowe ciepłe w salonie boho, linia białe w kuchni z wyspą
  'Salon boho': { wall: '#efe4d2', floor: '#b07a45', type: 'planks', ceilingLight: { enabled: true, variant: 'perimeter', color: 'warm', brightness: 75 } },
  'Sypialnia hotelowa': { wall: '#e7dfd4', floor: '#a67c50', type: 'planks' },
  // kafelki nad blatem: cały ciąg roboczy na ścianie tylnej x -2230..470 (słupki 450..3150), bez okna (okno 654..2154)
  'Kuchnia z wyspą': { wall: '#eef0ec', floor: '#b9ad9c', type: 'tiles', band: { enabled: true, bottom: 859, height: 1450, color: '#d8e4de', walls: ['back'], spans: { back: [-2230, 470] } }, ceilingLight: { enabled: true, variant: 'line', color: 'white', brightness: 85 } },
  'Pokój niemowlaka': { wall: '#eee8f0', floor: '#c9a57a', type: 'planks' },
  'Pokój 5-latka': { wall: '#e7efe6', floor: '#c49a6c', type: 'planks' },
  // Łazienka z wanną: płytki na całej wysokości (do sufitu 2500), chłodny kamień + akcent mozaiki w strefie wanny
  'Łazienka z wanną': { wall: '#eef2f1', floor: '#aebbc0', type: 'tiles', band: { enabled: true, height: 2500, color: '#d5e3e3' } }
};

// Styl „Mieszkania w bloku” (pokój dzienny z otwartą kuchnią): kafelki nad blatem aneksu kuchennego
// na prawej ścianie (x = +W/2), wzdłuż ciągu roboczego z = 740..2840 (blat 2100 mm, szafki górne od 1500 mm).
export const MIESZKANIE_STYLE = {
  wall: '#e9e3d6', floor: '#b07a45', type: 'planks',
  band: { enabled: true, bottom: 859, height: 1500, color: '#dce4dd', walls: ['right'], spans: { right: [740, 2840] } }
};

// Zapisane ciagi kuchenne (kreator 2D: public/js/kitchen.js) dla przykladowych pomieszczen.
// Uklad: szafka wysoka 450 (1 drzwi), zlew, szuflady, piekarnik, szuflady, cargo 300 (dol, od lewej)
// oraz szafki wiszace 560 / 600 / waska 300 (gora). Pozycje w mm wzgledem wewnetrznej krawedzi sciany.
export const ROOM_KITCHEN_RUN = {
  'Kuchnia': {
    wall: 'back',
    wallLength: 3960,
    offset: 0,
    upperOffset: 1670,
    ceilingHeight: 2500,
    bodyMaterial: 'm-white18',
    topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: [
      // słupek: zawiasy po stronie ściany (lewej), żeby skrzydło nie haczyło o wystający blat po prawej
      { id: 'k-ex-tall', type: 'tall', width: 450, height: 2500, depth: 560, doors: 1, doorOpenDir: 'left', drawers: 2, drawersBottom: true, shelfCount: 6 },
      { id: 'k-ex-sink', type: 'sink', width: 600, height: 720, depth: 560, doors: 2, sinkDecor: true },
      { id: 'k-ex-drawers-1', type: 'drawers', width: 600, height: 720, depth: 560, doors: 0, drawers: 4 },
      { id: 'k-ex-oven', type: 'oven', width: 600, height: 720, depth: 560, agd: true },
      { id: 'k-ex-drawers-2', type: 'drawers', width: 600, height: 720, depth: 560, doors: 0, drawers: 4 },
      { id: 'k-ex-cargo', type: 'cargo', width: 300, height: 720, depth: 560, doors: 1 },
      { id: 'k-ex-wall-560', type: 'wall-door', width: 560, height: 1050, depth: 320, doors: 2, shelfCount: 2 },
      { id: 'k-ex-wall-600', type: 'wall-door', width: 600, height: 1050, depth: 320, doors: 2, shelfCount: 2 },
      { id: 'k-ex-wall-300', type: 'wall-narrow-300', width: 300, height: 1050, depth: 320, doors: 1, shelfCount: 2, doorOpenDir: 'right' }
    ]
  },
  'Kuchnia z wyspą': {
    wall: 'back',
    wallLength: 3200,
    offset: 0,
    upperOffset: 490,
    ceilingHeight: 2600,
    bodyMaterial: 'm-green18',
    topMaterial: 'm-oak-natural18',
    slope: { enabled: false, low: 1600, high: 2600, side: 'left', start: 0, len: 0 },
    items: [
      // słupek: zawiasy od strony ściany (lewej) — skrzydło nie wchodzi w blat ani w lodówkę
      { id: 'kw-tall', type: 'tall', width: 450, height: 2600, depth: 560, doors: 1, doorOpenDir: 'left', drawers: 2, drawersBottom: true, shelfCount: 7 },
      { id: 'kw-sink', type: 'sink', width: 600, height: 720, depth: 560, doors: 2, sinkDecor: true },
      { id: 'kw-drawers-1', type: 'drawers', width: 600, height: 720, depth: 560, doors: 0, drawers: 4 },
      { id: 'kw-oven', type: 'oven', width: 600, height: 720, depth: 560, agd: true },
      { id: 'kw-drawers-2', type: 'drawers', width: 600, height: 720, depth: 560, doors: 0, drawers: 4 },
      { id: 'kw-cargo', type: 'cargo', width: 300, height: 720, depth: 560, doors: 1 },
      // szafki górne nad całą strefą roboczą (od słupka do końca blatu): 5 szafek zamiast 3
      { id: 'kw-wall-600a', type: 'wall-door', width: 600, height: 1150, depth: 320, doors: 2, shelfCount: 2 },
      { id: 'kw-wall-600b', type: 'wall-door', width: 600, height: 1150, depth: 320, doors: 2, shelfCount: 2 },
      { id: 'kw-wall-560', type: 'wall-door', width: 560, height: 1150, depth: 320, doors: 2, shelfCount: 2 },
      { id: 'kw-wall-600', type: 'wall-door', width: 600, height: 1150, depth: 320, doors: 2, shelfCount: 2 },
      { id: 'kw-wall-300', type: 'wall-narrow-300', width: 300, height: 1150, depth: 320, doors: 1, shelfCount: 2, doorOpenDir: 'right' }
    ]
  }
};

// ── Szafy/szafki z kreatora mebla (mebel-generyczny) ──
// Moduły wnętrza w pionie podajemy od góry do dołu (jak w edytorze kreatora):
// space = wolna przestrzeń, shelf = półka, rod = drążek, drawer-inner = szuflada wewnętrzna, cargo = kosze.
const _sp = (h) => ({ type: 'space', height: h || 0 });
const _sh = () => ({ type: 'shelf' });
const _rod = (h) => ({ type: 'rod', height: h || 60 });
const _drw = (h) => ({ type: 'drawer-inner', height: h || 160 });
const _car = (count, h) => ({ type: 'cargo', count: count || 1, height: h || 320, spread: true });
function _mkCabinet(type, cfg) {
  const sections = cfg.sections;
  const sliding = type === 'przesuwna';
  const per = cfg.doors && cfg.doors.perSection
    ? cfg.doors.perSection
    : sections.map(() => ({ count: sliding ? 0 : 1, rows: 1, splitH: 0 }));
  const defPlinth = type === 'wiszaca'
    ? { enabled: false, height: 0, type: 'board' }
    : { enabled: true, height: 60, type: 'board' };
  return {
    type, width: cfg.width, height: cfg.height, depth: cfg.depth, thickness: 18,
    materialId: cfg.materialId || null, mountY: 0,
    plinth: cfg.plinth || defPlinth,
    back: { type: 'mdf' }, hangers: cfg.hangers != null ? cfg.hangers : 0,
    sections, doors: { perSection: per },
    sliding: sliding ? { leaves: cfg.leaves || Math.max(2, sections.length), system: cfg.slidingSystem || 'sevroll-frame-line', mirrorLeaf: cfg.mirrorLeaf || 0 } : undefined
  };
}

// Umeblowanie przykładowych pomieszczeń (kind, x, z, obrót Y w stopniach).
export const ROOM_FURNISH = {
  'Salon': [
    { kind: 'rtv', x: 2290, z: -720, ry: 90, material: 'm-walnut18', overrides: { legs: 80 } },
    // regał przeniesiony z narożnika za kanapą na tylną ścianę (między kanapą a witryną)
    { kind: 'regal', x: -400, z: -1830, ry: 0, material: 'm-walnut18' },
    { kind: 'witryna', x: 1500, z: -1780, ry: 0, material: 'm-walnut18' },
    { kind: 'komoda', x: 0, z: 1770, ry: 180, material: 'm-walnut18', overrides: { legs: 80 } },
    // stół jadalny odsunięty od RTV (przejście przy oknie) — nie tworzy wąskiego przesmyku 32 cm
    { kind: 'stol', x: 1500, z: 800, ry: 0, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 480, z: 980, ry: -90, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 1500, z: 1600, ry: 180, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 1500, z: 330, ry: 0, material: 'm-walnut18' },
    { dec: 'telewizor', x: 2290, z: -720, y: 530, ry: -90 },
    { dec: 'dywan', x: 300, z: -650 },
    // zasłony z karniszem, spięte w dolnej części + obrazy w ramie nad komodą (frontowa ściana)
    { dec: 'zaslony', x: -2410, z: -800, y: 0, ry: 90, w: 1900, h: 2360, color: 'sage' },
    { dec: 'zaluzje', x: 2457, z: 800, y: 1400, ry: -90, w: 1300 },
    { dec: 'obraz-botanika', x: -340, z: 1975, y: 1400, ry: 180, w: 520, h: 620, art: 'botanical', frame: 'wood' },
    { dec: 'obraz', x: 330, z: 1975, y: 1450, ry: 180, w: 440, h: 520, art: 'abstract', frame: 'black' },
    { dec: 'wazon-kwiaty', x: 0, z: 1770, y: 880 },
    // wystrój stołu: miska z owocami i butelka wina (nowe modele GLB)
    { dec: 'miska-z-owocami', x: 1450, z: 800, y: 750 },
    { dec: 'butelka-wina', x: 1680, z: 820, y: 750 },
    { dec: 'lampka', x: -300, z: 1770, y: 880 },
    // monstera doniczkowa (GLB) przy tylnej ścianie między regałem a witryną — nie zastawia wejścia
    { dec: 'monstera-duza', x: 550, z: -1400 },
    { dec: 'lampa-sufitowa', x: 0, z: -400 },
    // kanapa dosunięta plecami do lewej ściany (pod oknem), naprzeciw RTV
    { dec: 'sofa-3', x: -2000, z: -400, ry: 90 },
    { dec: 'kot', x: -150, z: -650, y: 25, ry: 90 },
    // książki na półkach regału (półki 800×1800: górne powierzchnie 927 i 1377 mm)
    { dec: 'ksiazki', x: -570, z: -1830, y: 927 },
    { dec: 'ksiazki', x: -250, z: -1830, y: 1377 },
    { dec: 'gniazdko-podwojne', x: -900, z: -1984, y: 300 },
    { dec: 'gniazdko-podwojne', x: 900, z: -1984, y: 300 },
    { dec: 'gniazdko', x: -2484, z: 1200, y: 300, ry: 90 },
    { dec: 'przelacznik', x: 1200, z: 1984, y: 1050, ry: 180 }
  ],
  'Pralnia': [
    // pralka i suszarka bębnowa obok siebie pod szafkami wiszącymi (tylna ściana)
    { dec: 'suszarka-bebnowa', x: -650, z: -850, ry: 0 },
    { dec: 'pralka', x: -60, z: -850, ry: 0 },
    // duży blat roboczy nad pralką i suszarką na całą szerokość ciągu (od ściany do ściany, 2000 mm)
    { kind: 'blat', x: 0, z: -840, ry: 0, material: 'm-white18', overrides: { width: 2000, height: 870, depth: 620, thickness: 38 } },
    // szeroka szafka wisząca 1200×500×320 nad suszarką i pralką (2 skrzydła, 2 półki) — od ściany lewej do wnęki
    { kind: 'szafka-wiszaca', x: -360, z: -990, y: 1450, ry: 0, material: 'm-whitegloss18', overrides: { width: 1200, height: 500, depth: 320, doors: 2, shelfCount: 2 } },
    // wąska otwarta wnęka między szafkami (środki piorące) — 230 mm na wymiar
    { kind: 'szafka-wiszaca', x: 355, z: -1000, y: 1450, ry: 0, material: 'm-whitegloss18', overrides: { width: 230, height: 500, depth: 300, doors: 0, shelfCount: 2 } },
    { kind: 'szafka', x: 630, z: -820, ry: 0, material: 'm-whitegloss18', overrides: { width: 700, height: 850, depth: 520, doors: 2, shelfCount: 2 } },
    // szafka wisząca nad szafką dolną (prawy koniec ciągu)
    { kind: 'szafka-wiszaca', x: 725, z: -990, y: 1450, ry: 0, material: 'm-whitegloss18', overrides: { width: 500, height: 500, depth: 320, doors: 1, doorOpenDir: 'right', shelfCount: 2 } },
    // szafka wisząca na lewej ścianie nad strefą prasowania (600 × 700 × 300)
    { kind: 'szafka-wiszaca', x: -850, z: 150, y: 1550, ry: -90, material: 'm-whitegloss18', overrides: { width: 600, height: 700, depth: 300, doors: 2, shelfCount: 2 } },
    // wysoka szafka z kreatora mebla: 4 półki + kosz na dole
    {
      kind: 'mebel-generyczny', x: 805, z: 420, ry: 90,
      cabinet: _mkCabinet('skrzydlowa', {
        width: 500, height: 1900, depth: 350, materialId: 'm-whitegloss18',
        plinth: { enabled: true, height: 80, type: 'board' },
        sections: [
          { width: 464, modules: [_sp(), _sh(), _sp(), _sh(), _sp(), _sh(), _sp(), _sh(), _sp(), _car(1, 180)] }
        ],
        doors: { perSection: [{ count: 1, rows: 1, splitH: 0 }] }
      })
    },
    // kosz na pranie pod oknem (prawy przedni narożnik, obok szafki wysokiej)
    { dec: 'kosz-na-pranie', x: 760, z: 895, ry: 0 },
    // deska do prasowania (złożona) bezpośrednio przy szafce wysokiej (prawa ściana, wnęka między blatem a szafką)
    { dec: 'deska-do-prasowania', x: 930, z: -20, ry: 90 },
    { dec: 'dywanik', x: -400, z: 900 },
    { dec: 'wazon-kwiaty', x: 630, z: -820, y: 889 },
    { dec: 'gniazdko', x: 630, z: -1116, y: 1100 },
    { dec: 'przelacznik', x: 600, z: 1116, y: 1050, ry: 180 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 }
  ],
  'Pokój nastolatka': [
    { kind: 'lozko', x: -1000, z: -450, ry: 0, material: 'm-oak-natural18' },
    { kind: 'nocna', x: 75, z: -1350, ry: 0, material: 'm-oak-natural18' },
    { kind: 'biurko', x: 950, z: -1250, ry: 0, material: 'm-white18', overrides: { width: 1000 } },
    // szafa przesuwna na wymiar (kreator mebla) w prawym przednim narożniku, pod sufit (2500):
    // 2 piony / 2 skrzydła — 1) drążek na długie ubrania + 2 szuflady u dołu, 2) drążek + półki na stosy + 2 kosze cargo.
    {
      kind: 'mebel-generyczny', x: 1455, z: 890, ry: 90, openDoors: [1, 0],
      cabinet: _mkCabinet('przesuwna', {
        width: 1400, height: 2500, depth: 620, materialId: 'm-white18', leaves: 2, hangers: 6,
        plinth: { enabled: true, height: 80, type: 'board' },
        sections: [
          { width: 673, modules: [_sp(220), _sh(), _sp(300), _sh(), _rod(), _sp(850), _sh(), _drw(160), _drw(160)] },
          { width: 673, modules: [_sp(180), _sh(), _rod(), _sp(700), _sh(), _sp(350), _sh(), _sp(300), _sh(), _sp(250), _sh(), _sp(200), _car(2, 380)] }
        ]
      })
    },
    // regał schodkowy przeniesiony na lewą ścianę (między łóżkiem a drzwiami) — nie zastawia narożnika z szafą
    { kind: 'regal-schodkowy', x: -1650, z: 1080, ry: -90, material: 'm-white18', overrides: { width: 1000, height: 1500, depth: 290 } },
    { dec: 'fotel-gamingowy', x: 950, z: -430, ry: 180 },
    { dec: 'monitor', x: 950, z: -1330, y: 750 },
    { dec: 'klawiatura', x: 950, z: -1180, y: 750 },
    { dec: 'myszka', x: 1200, z: -1185, y: 750 },
    { dec: 'lampka', x: 1420, z: -1250, y: 750 },
    { dec: 'obraz-geometryczny', x: -1250, z: -1576, y: 1480, w: 520, h: 520, art: 'geometric', frame: 'black' },
    { dec: 'gniazdko-podwojne', x: 950, z: -1584, y: 300 },
    { dec: 'gniazdko', x: 1784, z: -700, y: 300, ry: -90 },
    { dec: 'przelacznik', x: 600, z: 1584, y: 1050, ry: 180 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 }
  ],
  'Salon — wariant 2': [
    { kind: 'rtv', x: 0, z: -1780, ry: 0, material: 'm-oak-natural18', overrides: { legs: 80 } },
    { kind: 'regal', x: -2080, z: -1830, ry: 0, material: 'm-oak-natural18' },
    { kind: 'witryna', x: 2080, z: -1780, ry: 0, material: 'm-oak-natural18' },
    { dec: 'telewizor', x: 0, z: -1780, y: 530 },
    // kanapa dosunięta do ściany frontowej, twarzą do RTV
    { dec: 'sofa-3', x: 0, z: 1500, ry: 180 },
    { dec: 'fotel', x: -1400, z: 300, ry: 100 },
    { dec: 'fotel', x: 1550, z: 400, ry: -100 },
    { dec: 'dywan', x: 0, z: 100 },
    // stoliki: ława kawowa przed kanapą (na dywanie) + stolik pomocniczy przy prawej stronie kanapy
    { kind: 'stol', x: 0, z: 430, ry: 0, material: 'm-oak-natural18', overrides: { width: 1100, height: 420, depth: 550 } },
    { kind: 'stol', x: 1400, z: 1550, ry: 0, material: 'm-walnut18', overrides: { width: 450, height: 500, depth: 450 } },
    { dec: 'ksiazki', x: -200, z: 430, y: 420 },
    { dec: 'wazon', x: 220, z: 450, y: 420 },
    { dec: 'lampka', x: 1400, z: 1550, y: 500 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 },
    { dec: 'roleta', x: -2457, z: -800, y: 1400, ry: 90, w: 1300 },
    { dec: 'zaluzje', x: 2457, z: 800, y: 1400, ry: -90, w: 1300 },
    { dec: 'wazon-kwiaty', x: 600, z: -1750, y: 530 },
    // monstera doniczkowa (GLB) w lewym przednim narożniku — z dala od okien, kanapy i wejścia
    { dec: 'monstera-duza', x: -1950, z: 1400 },
    { dec: 'gniazdko-podwojne', x: -900, z: -1984, y: 300 },
    { dec: 'gniazdko-podwojne', x: 900, z: -1984, y: 300 },
    { dec: 'gniazdko', x: -2484, z: 1200, y: 300, ry: 90 },
    { dec: 'przelacznik', x: 1200, z: 1984, y: 1050, ry: 180 }
  ],
  'Sypialnia': [
    { kind: 'lozko', x: 0, z: -980, ry: 0, material: 'm-oak-natural18' },
    // szafa przesuwna z kreatora mebla (2 piony): lewy — 2 półki u góry, drążek i 2 szuflady u dołu;
    // prawy — 3 półki na stosy + 2 kosze na dole
    {
      kind: 'mebel-generyczny', x: 1420, z: 1150, ry: 90, openDoors: [1, 0, 0],
      cabinet: _mkCabinet('przesuwna', {
        width: 1700, height: 2200, depth: 620, materialId: 'm-whitegloss18', leaves: 3, hangers: 6,
        plinth: { enabled: true, height: 80, type: 'board' },
        sections: [
          { width: 544, modules: [_sp(300), _sh(), _sp(280), _sh(), _rod(), _sp()] },
          { width: 544, modules: [_sp(220), _sh(), _sp(360), _sh(), _sp(), _sh(), _drw(160), _drw(160)] },
          { width: 540, modules: [_sp(), _sh(), _sp(), _sh(), _sp(), _sh(), _sp(), _car(2, 380)] }
        ]
      })
    },
    { kind: 'komoda', x: -1520, z: 0, ry: -90, material: 'm-sonoma18' },
    { kind: 'nocna', x: -1025, z: -1500, ry: 0, material: 'm-oak-natural18' },
    { kind: 'nocna', x: 1025, z: -1500, ry: 0, material: 'm-oak-natural18' },
    { dec: 'dywan', x: 0, z: -980 },
    { dec: 'roleta', x: -1707, z: 0, y: 1400, ry: 90, w: 1300 },
    { dec: 'lampka', x: -1025, z: -1500, y: 500 },
    { dec: 'lampka', x: 1025, z: -1500, y: 500 },
    { dec: 'obraz-botanika', x: 0, z: -1976, y: 1450, w: 560, h: 680, art: 'botanical', frame: 'gold' },
    { dec: 'lampa-sufitowa', x: 0, z: 0 },
    { dec: 'monstera-mala', x: -1420, z: 1620 },
    { dec: 'gniazdko-podwojne', x: -1025, z: -1984, y: 560 },
    { dec: 'gniazdko-podwojne', x: 1025, z: -1984, y: 560 },
    { dec: 'gniazdko', x: -1734, z: 1500, y: 300, ry: 90 },
    { dec: 'przelacznik', x: 100, z: 1984, y: 1050, ry: 180 }
  ],
  'Biuro': [
    { kind: 'biurko', x: 0, z: -1180, ry: 0, material: 'm-oak-rustic18' },
    { kind: 'regal', x: -1080, z: -1330, ry: 0, material: 'm-sonoma18' },
    { kind: 'biurko', x: 0, z: 1180, ry: 180, material: 'm-oak-rustic18' },
    // drugie biurko: różowy bieżnik z frędzlami na blacie + wazon z kwiatami obok
    { dec: 'bieznik', x: -110, z: 1180, y: 750, w: 780, d: 420 },
    { dec: 'wazon-kwiaty', x: 460, z: 1180, y: 750 },
    {
      kind: 'mebel-generyczny', x: 1050, z: -1290, ry: 0,
      cabinet: _mkCabinet('dolna', {
        width: 800, height: 740, depth: 420, materialId: 'm-oak-rustic18',
        plinth: { enabled: true, height: 60, type: 'board' },
        sections: [
          // jedna komora: szuflada z frontem u góry (pod blatem), pod nią półki i 2 skrzydła (strefa drzwi pod szufladą)
          { width: 764, modules: [{ type: 'drawer', count: 1, height: 140 }, _sp(), _sh(), _sp(), _sh(), _sp()] }
        ],
        doors: { perSection: [{ count: 2, rows: 1, splitH: 0, zone: { y0: 63, y1: 580 } }] }
      })
    },
    {
      kind: 'mebel-generyczny', x: 0, z: 1330, ry: 180, y: 1600,
      cabinet: _mkCabinet('wiszaca', {
        width: 900, height: 480, depth: 320, materialId: 'm-oak-rustic18',
        sections: [
          { width: 430, modules: [_sp(), _sh(), _sp()] },
          { width: 416, modules: [_sp(), _sh(), _sp()] }
        ],
        doors: { perSection: [{ count: 1, rows: 1, splitH: 0 }, { count: 1, rows: 1, splitH: 0, openDir: 'right' }] }
      })
    },
    { dec: 'monitor', x: 0, z: -1250, y: 750 },
    { dec: 'klawiatura', x: 0, z: -1100, y: 750 },
    { dec: 'myszka', x: 300, z: -1105, y: 750 },
    { dec: 'zaluzje', x: 0, z: -1457, y: 1400, w: 1300 },
    { dec: 'lampka', x: 430, z: -1180, y: 750 },
    { dec: 'ksiazki', x: -1080, z: -1330, y: 927 },
    { dec: 'drukarka', x: 1050, z: -1290, y: 740, ry: 0 },
    { dec: 'fotel-biurowy', x: 0, z: -500, ry: 180 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 },
    { dec: 'gniazdko-podwojne', x: -500, z: -1484, y: 300 },
    { dec: 'gniazdko-podwojne', x: 500, z: -1484, y: 300 },
    { dec: 'gniazdko', x: 1484, z: 700, y: 300, ry: -90 },
    { dec: 'przelacznik', x: 800, z: 1484, y: 1050, ry: 180 }
  ],
  'Przedpokój': [
    // szafa przesuwna na wymiar pod sufit (2500, 3 piony / 3 skrzydła):
    // 1) drążek na długie płaszcze + półki pod buty u dołu, 2) drążek, 2 szuflady wewnętrzne + półki pod buty,
    // 3) 5 półek + 2 kosze cargo u dołu. Środkowe skrzydło (2.) jest lustrem.
    {
      kind: 'mebel-generyczny', x: 0, z: -1690, ry: 0,
      cabinet: _mkCabinet('przesuwna', {
        width: 1900, height: 2500, depth: 600, materialId: 'm-cream18', leaves: 3, hangers: 6, mirrorLeaf: 2,
        plinth: { enabled: true, height: 80, type: 'board' },
        sections: [
          { width: 610, modules: [_sp(240), _sh(), _rod(), _sp(1000), _sh(), _sp(160), _sh(), _sp(160), _sh(), _sp(160), _sh(), _sp(160), _sh(), _sp()] },
          { width: 610, modules: [_sp(140), _sh(), _rod(), _sp(800), _sh(), _drw(160), _drw(160), _sh(), _sp(160), _sh(), _sp(160), _sh(), _sp(160), _sh(), _sp(), _sh(), _sp()] },
          { width: 608, modules: [_sp(180), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(), _car(2, 340)] }
        ]
      })
    },
    // szafka z siedziskiem i wieszakami na lewej ścianie (przy wejściu)
    { kind: 'szafka-przedpokoj', x: -745, z: 200, ry: -90, material: 'm-cream18', overrides: { width: 1200, height: 2100, depth: 500, hangers: 4 } },
    // szafka na buty + lustro nad nią (na prawej ścianie, w miejscu użytecznym — vis-à-vis wejścia)
    {
      kind: 'mebel-generyczny', x: 830, z: 900, ry: 90,
      cabinet: _mkCabinet('skrzydlowa', {
        width: 800, height: 500, depth: 320, materialId: 'm-cream18',
        plinth: { enabled: false, height: 0, type: 'board' },
        sections: [
          { width: 380, modules: [_sp(), _sh(), _sp(), _car(1, 190)] },
          { width: 366, modules: [_sp(), _sh(), _sp(), _car(1, 190)] }
        ],
        doors: { perSection: [{ count: 1, rows: 1, splitH: 0 }, { count: 1, rows: 1, splitH: 0, openDir: 'right' }] }
      })
    },
    { dec: 'lustro', x: 984, z: 900, y: 800, ry: -90, w: 700, h: 1100 },
    { dec: 'wazon-kwiaty', x: 830, z: 900, y: 500 },
    { dec: 'dywanik', x: -600, z: 1680 },
    { dec: 'dywanik', x: 760, z: 0, ry: 90 },
    { dec: 'gniazdko', x: -984, z: 1500, y: 300, ry: 90 },
    { dec: 'gniazdko', x: 984, z: 1500, y: 300, ry: -90 },
    { dec: 'przelacznik-podwojny', x: 150, z: 1984, y: 1050, ry: 180 },
    { dec: 'lampa-sufitowa', x: 0, z: 1500 }
  ],
  'Łazienka': [
    // szafka podblatowa wisząca z 2 szufladami (górna z wycięciem pod syfon); 480 mm prześwitu pod spodem
    { kind: 'szafka-pod-umywalke', x: -700, z: -1240, y: 480, ry: 0, material: 'm-whitegloss18', overrides: { width: 800, height: 520, depth: 500 } },
    { dec: 'zlew', x: -700, z: -1240, y: 1000 },
    { kind: 'szafka-lustro', x: -700, z: -1400, y: 1300, ry: 0, material: 'm-whitegloss18', overrides: { width: 600, height: 700, depth: 170, doors: 2, shelfCount: 1 } },
    { dec: 'roleta', x: -1207, z: -450, y: 1400, ry: 90, w: 780 },
    { dec: 'prysznic', x: 800, z: -1050, ry: 0 },
    // wysoka szafka z kreatora: 5 półek + kosz na dole
    {
      kind: 'mebel-generyczny', x: 1065, z: 1325, ry: 90,
      cabinet: _mkCabinet('skrzydlowa', {
        width: 350, height: 2100, depth: 350, materialId: 'm-whitegloss18',
        plinth: { enabled: true, height: 80, type: 'board' },
        sections: [
          { width: 314, modules: [_sp(), _sh(), _sp(), _sh(), _sp(), _sh(), _sp(), _sh(), _sp(), _sh(), _sp(), _car(1, 180)] }
        ],
        doors: { perSection: [{ count: 1, rows: 1, splitH: 0 }] }
      })
    },
    // pralka w lewym przednim narożniku (przy ścianie), pod blatem na składanie prania
    { dec: 'pralka', x: -950, z: 1200, ry: 90 },
    // blat roboczy na 2 szerokości pralki (1200 mm) — połowa nad pralką, połowa na składanie prania
    { kind: 'blat', x: -940, z: 900, ry: 90, material: 'm-white18', overrides: { width: 1200, height: 870, depth: 620, thickness: 38 } },
    // szafka wisząca nad pralką — ten sam typ co w Pralni (600×500×320, 1 drzwi, 2 półki);
    // frontem do wnętrza (+X), przy ścianie lewej; zawias po lewej (strona ściany frontowej),
    // odsunięta 200 mm od narożnika, żeby otwarte skrzydło (110°) nie wchodziło w ścianę frontową
    { kind: 'szafka-wiszaca', x: -1090, z: 960, y: 1450, ry: -90, material: 'm-whitegloss18', overrides: { width: 600, height: 500, depth: 320, doors: 1, doorOpenDir: 'left', shelfCount: 2 } },
    // kosz na pranie pod blatem, obok pralki (przy lewej ścianie)
    { dec: 'kosz-na-pranie', x: -1040, z: 500, ry: 0 },
    // WC na prawej ścianie (bliżej prysznica), szczotka i kosz na śmieci tuż obok WC
    { dec: 'wc', x: 915, z: 300, ry: -90 },
    { dec: 'szczotka-wc', x: 560, z: 590 },
    { dec: 'kosz-na-smieci', x: 1080, z: 760 },
    // wieszak z ręcznikami nad WC (prawa ściana)
    { dec: 'wieszak-reczniki', x: 1195, z: 300, y: 950, ry: -90, w: 600 },
    // mata łazienkowa przed szafką pod zlewem
    { dec: 'dywanik', x: -700, z: -760 },
    { dec: 'gniazdko-podwojne', x: 50, z: -1484, y: 1100 },
    { dec: 'gniazdko', x: 1234, z: 980, y: 300, ry: -90 },
    { dec: 'przelacznik', x: 650, z: 1484, y: 1050, ry: 180 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 }
  ],
  'Garaż': [
    { kind: 'regal', x: 2050, z: -2710, ry: 0, material: 'm-grey18', overrides: { width: 800, height: 1800, depth: 500 } },
    // stojak na opony z 4 oponami — rama w kolorze regału (m-grey18), przy tylnej ścianie obok regału
    { dec: 'stojak-na-opony', x: 1150, z: -2700, ry: 0 },
    { kind: 'stol', x: -600, z: -2660, ry: 0, material: 'm-oak-rustic18', overrides: { width: 2400, height: 900, depth: 650 } },
    {
      kind: 'mebel-generyczny', x: -2340, z: -2200, ry: -90, y: 1700,
      cabinet: _mkCabinet('wiszaca', {
        width: 600, height: 700, depth: 320, materialId: 'm-anthracite18',
        sections: [
          { width: 280, modules: [_sp(), _sh(), _sp(), _sh(), _sp()] },
          { width: 266, modules: [_sp(), _sh(), _sp(), _sh(), _sp()] }
        ],
        doors: { perSection: [{ count: 1, rows: 1, splitH: 0 }, { count: 1, rows: 1, splitH: 0, openDir: 'right' }] }
      })
    },
    { kind: 'krzeslo', x: -300, z: -2200, ry: 180, material: 'm-oak-rustic18' },
    { dec: 'ksiazki', x: -1400, z: -2660, y: 900 },
    { dec: 'wiertarka', x: -350, z: -2650, y: 900 },
    { dec: 'skrzynka', x: 180, z: -2650, y: 900 },
    { dec: 'kontener', x: -1250, z: -2700 },
    { dec: 'kontener', x: -770, z: -2700 },
    { dec: 'tablica-narzedzi', x: 250, z: -2974, y: 1100 },
    { dec: 'gniazdko', x: -2484, z: 800, y: 300, ry: 90 },
    { dec: 'gniazdko', x: 2484, z: 800, y: 300, ry: -90 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 },
    { dec: 'gniazdko-podwojne', x: 1200, z: -2984, y: 300 },
    { dec: 'przelacznik', x: 1800, z: 2984, y: 1050, ry: 180 }
  ],
  'Poddasze': [
    // szafa przesuwna z kreatora mebla (2 piony, pełna wysokość sufitu):
    // lewy — podwójny drążek (góra: koszule, dół: spodnie) + półka; prawy — 3 szuflady u dołu + 4 półki
    {
      // szafa przesuwna dosunięta lewym bokiem do ściany (x = -1980), pod tylną ścianą frontową
      kind: 'mebel-generyczny', x: -1455, z: 1430, ry: 180, openDoors: [1, 0],
      cabinet: _mkCabinet('przesuwna', {
        width: 1050, height: 2560, depth: 600, materialId: 'm-white18', leaves: 2, hangers: 6,
        plinth: { enabled: true, height: 80, type: 'board' },
        sections: [
          { width: 510, modules: [_sp(120), _sh(), _rod(), _sp(), _rod(), _sp()] },
          { width: 486, modules: [_sp(), _sh(), _sp(), _sh(), _sp(), _sh(), _sp(), _sh(), _drw(150), _drw(150), _drw(150)] }
        ]
      })
    },
    { kind: 'lozko', x: 125, z: -750, ry: 0, material: 'm-oak-natural18' },
    { kind: 'nocna', x: -900, z: -1530, ry: 0, material: 'm-oak-natural18' },
    // stolik nocny w miejscu dawnej szafy (po prawej stronie łóżka, przy ścianie ze skosem)
    { kind: 'nocna', x: 1150, z: -1530, ry: 0, material: 'm-oak-natural18' },
    { dec: 'dywan', x: 125, z: -750 },
    { dec: 'lampka', x: -900, z: -1530, y: 500 },
    { dec: 'lampka', x: 1150, z: -1530, y: 500 },
    { dec: 'lampa-sufitowa', x: -400, z: -400 },
    { dec: 'gniazdko-podwojne', x: -900, z: -1734, y: 760 },
    { dec: 'gniazdko', x: -1984, z: 0, y: 300, ry: 90 },
    { dec: 'przelacznik', x: 700, z: 1734, y: 1050, ry: 180 }
  ],
  'Poddasze — szafa pod skos': [
    // szafa przesuwna 3-skrzydłowa zabudowana pod skosem łamanym: 2 skrzydła prostokątne do płaskiego sufitu,
    // 1 skrzydło (od niskiej ściany) ścięte po linii skosu (dochodzi do skosu).
    { kind: 'szafa-przesuwna', x: -530, z: -1790, ry: 0, material: 'm-whitegloss18', overrides: {
      width: 2900, height: 2488, depth: 600, thickness: 18, doors: 3, slideSystem: 'sevroll-frame-line',
      interior: ['hanging', 'shelves', 'hanging'], hangers: 10, shelfCount: 0, builtIn: true, trackShelf: true,
      interiorModules: [
        [{ type: 'rail', height: 1050 }, { type: 'shelf' }, { type: 'shelf' }],
        [{ type: 'drawer', count: 3, height: 450 }, { type: 'shelf' }, { type: 'shelf' }, { type: 'shelf' }],
        [{ type: 'rail', height: 900 }, { type: 'shelf' }]
      ],
      slopedTop: { low: 1780, high: 2488, side: 'right', cutDoors: 1 }
    } },
    { kind: 'lozko', x: -980, z: 500, ry: -90, material: 'm-oak-natural18' },
    { kind: 'nocna', x: -1780, z: -550, ry: -90, material: 'm-oak-natural18' },
    { kind: 'nocna', x: -1780, z: 1550, ry: -90, material: 'm-oak-natural18' },
    { dec: 'dywan', x: -350, z: 500 },
    { dec: 'lampka', x: -1780, z: -550, y: 500 },
    { dec: 'lampka', x: -1780, z: 1550, y: 500 },
    { dec: 'lampa-sufitowa', x: -1200, z: 200 },
    { dec: 'gniazdko-podwojne', x: -1984, z: -550, y: 300, ry: 90 },
    { dec: 'gniazdko-podwojne', x: -1984, z: 1550, y: 300, ry: 90 },
    { dec: 'gniazdko', x: -500, z: 2084, y: 300, ry: 180 },
    { dec: 'przelacznik', x: -350, z: 2084, y: 1050, ry: 180 }
  ],
  'Kuchnia': [
    // ciag kuchenny budowany kreatorem 2D na podstawie ROOM_KITCHEN_RUN['Kuchnia']
    { kitchenRun: true },
    { kind: 'stol', x: 1150, z: 1000, ry: 0, material: 'm-oak-natural18' },
    { kind: 'krzeslo', x: 1150, z: 420, ry: 0, material: 'm-oak-natural18' },
    { kind: 'krzeslo', x: 1150, z: 1500, ry: 180, material: 'm-oak-natural18' },
    { kind: 'krzeslo', x: 170, z: 1000, ry: -90, material: 'm-oak-natural18' },
    { dec: 'mikrofalowka', x: 950, z: -1420, y: 859 },
    { dec: 'wazon-kwiaty', x: 900, z: 980, y: 750 },
    { dec: 'talerze', x: 1400, z: 1000, y: 750 },
    { dec: 'stojak-noze', x: 530, z: -1440, y: 859 },
    { dec: 'zaluzje', x: -930, z: -1707, y: 1400, w: 1200 },
    { dec: 'obraz', x: -1912, z: 900, y: 1500, ry: 90 },
    { dec: 'okap-podszafkowy', x: -30, z: -1500, y: 1280, w: 560 },
    { dec: 'lodowka', x: 1700, z: -1390, ry: 0 },
    { dec: 'gniazdko-podwojne', x: 1200, z: -1734, y: 1100 },
    { dec: 'gniazdko', x: 320, z: -1734, y: 1100 },
    { dec: 'gniazdko', x: -1984, z: 400, y: 300, ry: 90 },
    { dec: 'przelacznik', x: -350, z: 1734, y: 1050, ry: 180 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 }
  ],
  'Salon boho': [
    // ściana TV: pionowe lamele dębowe od podłogi do sufitu + panel TV z półką i LED
    { kind: 'lamele', x: -100, z: -2071, ry: 0, material: 'm-oak-natural18', overrides: { width: 2200, height: 2600, depth: 40, thickness: 30 } },
    { kind: 'panel-tv', x: -100, z: -1985, y: 620, ry: 0, material: 'm-walnut18', overrides: { width: 1800, height: 1200, depth: 240, shelf: true, led: true } },
    { dec: 'telewizor', x: -100, z: -1830, y: 950 },
    { kind: 'rtv', x: -100, z: -1800, ry: 0, material: 'm-walnut18', overrides: { width: 1600, legs: 80 } },
    { dec: 'ksiazka', x: -480, z: -1800, y: 530 },
    { dec: 'ksiazki', x: 180, z: -1810, y: 530 },
    // regał na lewej ścianie (między tylnym narożnikiem a oknem)
    { kind: 'regal', x: -2230, z: -1660, ry: -90, material: 'm-walnut18' },
    { dec: 'ksiazki', x: -2200, z: -1880, y: 927, ry: -90 },
    { dec: 'ksiazki', x: -2200, z: -1440, y: 1377, ry: -90 },
    // komoda na lewej ścianie (przed oknem), z obrazami nad nią
    { kind: 'komoda', x: -2170, z: 1430, ry: -90, material: 'm-oak-natural18', overrides: { width: 1300, height: 760, depth: 420, legs: 80, topOverlap: 'top' } },
    { dec: 'lampka', x: -2150, z: 1000, y: 840 },
    { dec: 'wazon-kwiaty', x: -2150, z: 1500, y: 840 },
    { dec: 'ksiazki', x: -2150, z: 1840, y: 840 },
    { dec: 'obraz', x: -2377, z: 1250, y: 1680, ry: 90, w: 520, h: 560, art: 'abstract', frame: 'wood' },
    { dec: 'obraz-botanika', x: -2377, z: 1750, y: 1760, ry: 90, w: 400, h: 420, art: 'botanical', frame: 'black' },
    // strefa wypoczynkowa: kanapa naprzeciw TV, dywan, stolik kawowy, fotel
    { dec: 'sofa-2', x: 50, z: 950, ry: 180 },
    { dec: 'poduszki', x: -250, z: 900, y: 485, ry: 180 },
    { dec: 'poduszki', x: 350, z: 900, y: 485, ry: 180 },
    { dec: 'dywan', x: 50, z: 350, w: 2000 },
    { kind: 'stol', x: 50, z: 0, ry: 0, material: 'm-walnut18', overrides: { width: 900, height: 420, depth: 500 } },
    { dec: 'wazon-kwiaty', x: -120, z: 0, y: 420 },
    { dec: 'ksiazki', x: 260, z: 0, y: 420 },
    { dec: 'fotel', x: 1600, z: -300, ry: -135 },
    // rośliny (GLB): duża w prawym tylnym narożniku, średnia przy oknie, mała przy regale
    { dec: 'monstera-duza', x: 1800, z: -1500 },
    { dec: 'monstera-srednia', x: 1850, z: 1500 },
    { dec: 'monstera-mala', x: -1750, z: -600 },
    { dec: 'kot', x: 920, z: 160, ry: -60 },
    { dec: 'lampa-wiszaca', x: 50, z: 0 },
    { dec: 'lampa-sufitowa', x: 1300, z: 1300 },
    { dec: 'zaslony', x: -2310, z: -210, y: 0, ry: 90, w: 1600, h: 2460, color: 'terracotta' },
    { dec: 'zaluzje', x: 2357, z: 840, y: 1400, ry: -90, w: 1300 },
    { dec: 'gniazdko-podwojne', x: -1300, z: -2084, y: 300 },
    { dec: 'gniazdko-podwojne', x: 1140, z: -2084, y: 300 },
    { dec: 'gniazdko', x: -2384, z: 680, y: 300, ry: 90 },
    { dec: 'gniazdko', x: 2384, z: 1750, y: 300, ry: -90 },
    { dec: 'przelacznik', x: 300, z: 2084, y: 1050, ry: 180 }
  ],
  'Sypialnia hotelowa': [
    // łóżko z pojemnikiem (2 szuflady z przodu + podnoszony stelaż) na środku ściany tylnej
    { kind: 'lozko-pojemnik', x: 0, z: -1080, ry: 0, material: 'm-walnut18', overrides: { width: 1800, depth: 2000, height: 420, headboardHeight: 1200, legs: 60, drawers: 2 } },
    { kind: 'nocna', x: -1130, z: -1880, ry: 0, material: 'm-walnut18' },
    { kind: 'nocna', x: 1130, z: -1880, ry: 0, material: 'm-walnut18' },
    { dec: 'lampka', x: -1130, z: -1880, y: 500 },
    { dec: 'lampka', x: 1130, z: -1880, y: 500 },
    { dec: 'obraz-pejzaz', x: 0, z: -2077, y: 1450, w: 640, h: 620, art: 'landscape', frame: 'gold' },
    { dec: 'dywan', x: 0, z: -700, w: 2000 },
    // szafa przesuwna na wymiar na lewej ścianie (3 piony / 3 skrzydła, środkowe skrzydło lustrzane):
    // pion 1 — drążek + 2 szuflady (półka nad szufladami), piony 2 i 3 — półki, drążki i kosze
    {
      kind: 'mebel-generyczny', x: -1970, z: -450, ry: -90, openDoors: [1, 0, 0],
      cabinet: _mkCabinet('przesuwna', {
        width: 2200, height: 2600, depth: 620, materialId: 'm-cream18', leaves: 3, hangers: 6, mirrorLeaf: 2,
        plinth: { enabled: true, height: 80, type: 'board' },
        sections: [
          { width: 712, modules: [_sp(240), _sh(), _rod(), _sp(620), _sh(), _drw(170), _drw(170)] },
          { width: 712, modules: [_sp(220), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(260), _car(2, 360)] },
          { width: 704, modules: [_sp(220), _sh(), _rod(), _sp(600), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(260), _car(2, 360)] }
        ]
      })
    },
    // komoda na lewej ścianie (przed szafą, przy wejściu) z dekoracjami i obrazem
    { kind: 'komoda', x: -2070, z: 1400, ry: -90, material: 'm-walnut18', overrides: { width: 1000, height: 760, depth: 420, legs: 80, topOverlap: 'top' } },
    { dec: 'lampka', x: -2060, z: 1050, y: 840 },
    { dec: 'wazon-kwiaty', x: -2060, z: 1400, y: 840 },
    { dec: 'ksiazki', x: -2060, z: 1750, y: 840 },
    { dec: 'obraz-botanika', x: -2277, z: 1400, y: 1620, ry: 90, w: 480, h: 520, art: 'botanical', frame: 'wood' },
    { dec: 'monstera-srednia', x: 1250, z: 1300 },
    { dec: 'plafon', x: 0, z: -250 },
    { dec: 'lampa-sufitowa', x: 0, z: 1500 },
    { dec: 'zaslony', x: 2210, z: 0, y: 0, ry: -90, w: 2400, h: 2560, color: 'navy' },
    { dec: 'gniazdko-podwojne', x: -1130, z: -2084, y: 620 },
    { dec: 'gniazdko-podwojne', x: 1130, z: -2084, y: 620 },
    { dec: 'gniazdko', x: -2284, z: 1400, y: 1000, ry: 90 },
    { dec: 'gniazdko', x: 2284, z: -1500, y: 300, ry: -90 },
    { dec: 'gniazdko', x: 1000, z: 2084, y: 300, ry: 180 },
    { dec: 'przelacznik', x: -500, z: 2084, y: 1050, ry: 180 }
  ],
  'Kuchnia z wyspą': [
    // ciąg kuchenny budowany kreatorem 2D (zielone korpusy, dębowy blat, szafki górne do sufitu)
    { kitchenRun: true },
    // wyspa: szafka pod zlew (pod otworem w blacie, bez szuflad pod misą) + szafka z szufladami pod blatem 2000×900
    { kind: 'szafka-pod-zlew', x: -400, z: -420, ry: 0, material: 'm-green18', overrides: { width: 800, height: 720, depth: 560, doors: 2, shelfCount: 0 } },
    { kind: 'szuflady-kuchnia', x: 400, z: -420, ry: 0, material: 'm-green18', overrides: { width: 800, height: 720, depth: 560, drawers: 3 } },
    // blat z wycięciem pod zlew cofniętym od frontu (400 mm) — misa mieści się w szafce pod zlewem, nie w wystającym blacie
    { kind: 'blat', x: 0, z: -250, ry: 0, material: 'm-oak-natural18', overrides: { width: 2000, height: 840, depth: 900, thickness: 38, cutType: 'sink', cutW: 500, cutD: 430, cutX: 600, cutFront: 400 } },
    { kind: 'krzeslo', x: -350, z: 500, ry: 180, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 300, z: 500, ry: 180, material: 'm-walnut18' },
    { dec: 'zlew', x: -400, z: -415, y: 859, sinkType: 'bowl' },
    { dec: 'talerze', x: 250, z: -260, y: 859 },
    // deska do krojenia z chlebem na wyspie (nowe modele GLB)
    { dec: 'deska-do-krojenia', x: 80, z: -180, y: 859, ry: 0 },
    { dec: 'chleb', x: 80, z: -180, y: 893 },
    { dec: 'wazon-kwiaty', x: 720, z: -300, y: 859 },
    { dec: 'stojak-noze', x: 900, z: -520, y: 859 },
    // jadalnia: stół 1500×800 z 4 krzesłami i bieżnikiem
    { kind: 'stol', x: 1800, z: 1150, ry: 0, material: 'm-oak-natural18', overrides: { width: 1500, height: 750, depth: 800 } },
    { kind: 'krzeslo', x: 1450, z: 570, ry: 0, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 2150, z: 570, ry: 0, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 1450, z: 1730, ry: 180, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 2150, z: 1730, ry: 180, material: 'm-walnut18' },
    { dec: 'bieznik', x: 1800, z: 1150, y: 750, w: 1100, d: 420 },
    { dec: 'wazon-kwiaty', x: 1800, z: 1150, y: 758 },
    { dec: 'talerze', x: 1520, z: 1150, y: 758 },
    // kredens na lewej ścianie przy wejściu, z obrazami
    { kind: 'komoda', x: -2470, z: 1200, ry: -90, material: 'm-oak-natural18', overrides: { width: 1400, height: 780, depth: 420, legs: 80, topOverlap: 'top' } },
    { dec: 'lampka', x: -2460, z: 700, y: 860 },
    { dec: 'wazon-kwiaty', x: -2460, z: 1250, y: 860 },
    { dec: 'ksiazki', x: -2460, z: 1600, y: 860 },
    { dec: 'obraz-botanika', x: -2677, z: 980, y: 1650, ry: 90, w: 520, h: 560, art: 'botanical', frame: 'wood' },
    { dec: 'obraz', x: -2677, z: 1500, y: 1740, ry: 90, w: 400, h: 420, art: 'abstract', frame: 'black' },
    // lodówka na lewej ścianie między kredensem a ciągiem — odsunięta od słupka, żeby skrzydło miało pełny zasięg
    { dec: 'lodowka', x: -2355, z: -700, ry: 90 },
    // dekoracje na blacie ciągu kuchennego
    { dec: 'stojak-noze', x: -1350, z: -1950, y: 859 },
    { dec: 'czajnik', x: -120, z: -1980, y: 859 },
    // ekspres do kawy i ekspres przelewowy na blacie ciągu kuchennego (nowe modele GLB)
    { dec: 'ekspres-do-kawy', x: -348, z: -1985, y: 859 },
    { dec: 'ekspres-przelewowy', x: 1120, z: -1990, y: 859 },
    { dec: 'wazon-kwiaty', x: 420, z: -1980, y: 859 },
    { dec: 'okap-podszafkowy', x: -630, z: -1950, y: 1280, w: 560 },
    { dec: 'monstera-srednia', x: 2180, z: -1450 },
    { dec: 'lampa-wiszaca', x: 0, z: -250 },
    { dec: 'lampa-wiszaca', x: 1800, z: 1150 },
    { dec: 'plafon', x: -1700, z: 1200 },
    { dec: 'roleta', x: 1404, z: -2157, y: 1400, w: 1600 },
    { dec: 'zaluzje', x: 2657, z: 660, y: 1400, ry: -90, w: 1500 },
    { dec: 'gniazdko-podwojne', x: -630, z: -2184, y: 1100 },
    { dec: 'gniazdko', x: 1800, z: -2184, y: 300 },
    { dec: 'gniazdko', x: 2684, z: 1700, y: 300, ry: -90 },
    { dec: 'gniazdko', x: -2684, z: 350, y: 300, ry: 90 },
    { dec: 'przelacznik', x: -1050, z: 2184, y: 1050, ry: 180 }
  ],
  'Pokój niemowlaka': [
    // łóżeczko dziecięce 1200×650 z barierkami przy prawej ścianie (tylny narożnik), poza oknem
    { kind: 'lozeczko', x: 1255, z: -1070, ry: 90, material: 'm-white18', overrides: { width: 1200, height: 950, depth: 650 } },
    // komoda z przewijakiem na lewej ścianie (frontem do wnętrza)
    { kind: 'komoda', x: -1370, z: -900, ry: -90, material: 'm-white18', overrides: { width: 1100, height: 800, depth: 420, legs: 80 } },
    { dec: 'przewijak', x: -1370, z: -950, y: 880, ry: -90 },
    { dec: 'lampka', x: -1370, z: -460, y: 880 },
    { dec: 'obraz-botanika', x: -1576, z: -900, y: 1450, ry: 90, w: 460, h: 560, art: 'botanical', frame: 'wood' },
    // fotel do karmienia w prawym przednim narożniku
    { dec: 'fotel', x: 1050, z: 950, ry: 180 },
    { dec: 'dywan', x: -100, z: 100, w: 1600 },
    { dec: 'zabawki', x: 100, z: 100, ry: 25 },
    { dec: 'roleta', x: 0, z: -1657, y: 1400, w: 1400 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 },
    { dec: 'gniazdko-podwojne', x: -1000, z: -1684, y: 300 },
    { dec: 'gniazdko', x: -1584, z: 200, y: 300, ry: 90 },
    { dec: 'gniazdko', x: 1584, z: 600, y: 300, ry: -90 },
    { dec: 'przelacznik', x: -100, z: 1684, y: 1050, ry: 180 }
  ],
  'Pokój 5-latka': [
    // łóżko 1-osobowe 1000×2000 przy prawej ścianie, zagłówkiem do tylnej ściany (pod oknem)
    { kind: 'lozko', x: 1100, z: -600, ry: 0, material: 'm-oak-natural18', overrides: { width: 1000, depth: 2000, height: 850, liftUp: false } },
    // biurko przy tylnej ścianie (lewa strona, obok okna) + krzesło
    { kind: 'biurko', x: -1050, z: -1400, ry: 0, material: 'm-white18', overrides: { width: 1000, height: 750, depth: 600 } },
    { kind: 'krzeslo', x: -1050, z: -820, ry: 180, material: 'm-oak-natural18' },
    // regał z książkami i zabawkami na lewej ścianie (frontem do wnętrza)
    { kind: 'regal', x: -1530, z: 350, ry: -90, material: 'm-white18', overrides: { width: 900, height: 1200, depth: 300 } },
    { dec: 'ksiazki', x: -1530, z: 600, y: 1200 },
    { dec: 'dywan', x: -100, z: 350, w: 1600 },
    { dec: 'zabawki', x: -150, z: 250, ry: 15 },
    { dec: 'tablica-dziecieca', x: -1050, z: -1740, y: 1120 },
    { dec: 'lampka', x: -700, z: -1600, y: 750 },
    { dec: 'roleta', x: 170, z: -1757, y: 1400, w: 1400 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 },
    { dec: 'gniazdko-podwojne', x: -1200, z: -1764, y: 300 },
    { dec: 'gniazdko', x: -1684, z: -600, y: 300, ry: 90 },
    { dec: 'gniazdko', x: 1684, z: 900, y: 300, ry: -90 },
    { dec: 'przelacznik', x: -100, z: 1764, y: 1050, ry: 180 }
  ],
  'Łazienka z wanną': [
    // strefa wanny przy tylnej ścianie: wolnostojąca wanna, szklana mozaika za wanną, kosz na pranie obok
    { dec: 'wanna', x: -520, z: -1665, ry: 0 },
    { dec: 'mozaika', x: -520, z: -2072, y: 480, ry: 0, w: 1750, h: 1450, d: 16 },
    { dec: 'kosz-na-pranie', x: 600, z: -1800, ry: 0 },
    // strefa umywalki na lewej ścianie: szafka pod umywalkę (2 szuflady z wycięciem), zlew, duże lustro
    { kind: 'szafka-pod-umywalke', x: -1520, z: -350, y: 480, ry: -90, material: 'm-whitegloss18', overrides: { width: 1000, height: 520, depth: 500 } },
    { dec: 'zlew', x: -1520, z: -350, y: 1000, ry: 90, w: 600 },
    { dec: 'lustro', x: -1768, z: -350, y: 1120, ry: 90, w: 900, h: 1000 },
    { dec: 'kosmetyki', x: -1600, z: -755, y: 1000, ry: 90, w: 190, d: 105 },
    { dec: 'wazon-kwiaty', x: -1610, z: 50, y: 1000, ry: 90, w: 190 },
    { dec: 'wieszak-reczniki', x: -1725, z: 430, y: 1050, ry: 90, w: 450 },
    // kabina prysznicowa w prawym tylnym narożniku
    { dec: 'prysznic', x: 1330, z: -1630, ry: 0 },
    // WC, szczotka, kosz i wieszak na ręczniki na prawej ścianie
    { dec: 'wc', x: 1450, z: -350, ry: -90 },
    { dec: 'szczotka-wc', x: 1500, z: 45 },
    { dec: 'kosz-na-smieci', x: 1480, z: -770 },
    { dec: 'wieszak-reczniki', x: 1725, z: 380, y: 1050, ry: -90, w: 600 },
    { dec: 'uchwyt-scienny', x: 615, z: -2072, y: 1500, ry: 0, w: 450 },
    // szafka wisząca na ręczniki przy wejściu (lewa ściana, przy ścianie frontowej)
    { kind: 'szafka-wiszaca', x: -1620, z: 1580, y: 1400, ry: -90, material: 'm-whitegloss18', overrides: { width: 600, height: 600, depth: 320, doors: 2, shelfCount: 2, underLight: false } },
    // rośliny i akcenty: monstera pod oknem, dywaniki, obraz, roleta
    { dec: 'monstera-mala', x: 1450, z: 1280, ry: 0 },
    { dec: 'dywanik', x: -1010, z: -350, ry: 90, w: 900, d: 520 },
    { dec: 'dywanik', x: -520, z: -1070, w: 1100, d: 550 },
    { dec: 'obraz-botanika', x: -1759, z: 1000, y: 1350, ry: 90, w: 500, h: 620, art: 'botanical', frame: 'gold' },
    { dec: 'roleta', x: 1757, z: 1260, y: 1400, ry: -90, w: 950 },
    // oświetlenie: plafony + lampa wisząca nad strefą wanny
    { dec: 'plafon', x: -1300, z: -350 },
    { dec: 'plafon', x: 650, z: 550 },
    { dec: 'lampa-wiszaca', x: -520, z: -1080 },
    // elektryka
    { dec: 'gniazdko-podwojne', x: -1768, z: -1020, y: 1100, ry: 90 },
    { dec: 'gniazdko-podwojne', x: 700, z: -2074, y: 1100 },
    { dec: 'gniazdko', x: 1774, z: 700, y: 300, ry: -90 },
    { dec: 'przelacznik', x: 650, z: 2074, y: 1050, ry: 180 }
  ]
};

// Parter domu wg rzutu (cm → mm): bryła główna 11450 × 8950, wys. 2700 (bez garażu i skosów).
// Ściany działowe definiowane odcinkami; doors = przerwy [od, do] w mm liczone wzdłuż odcinka.
export const PARTER_WALL_DEFS = [
  // lewa kolumna (pokój / łazienka) | rdzeń: pion x=-1750
  // drzwi: pokój (jedne, D1 90), łazienka; na dole otwarte przejście wiatrołapu
  { x1: -1750, z1: -4475, x2: -1750, z2: 4475, doors: [[3025, 3925], [4575, 5375], [7375, 8950]] },
  // pokój (góra) | łazienka (dół)
  { x1: -5725, z1: -495, x2: -1750, z2: -495, doors: [] },
  // łazienka: dolna ściana przy kotłowni (na prawo od x=-3655)
  { x1: -3655, z1: 1005, x2: -1750, z2: 1005, doors: [] },
  // łazienka większa: prosta ściana Pom. gosp. cofnięta do z=1625 (od lewej ściany do x=-3655)
  { x1: -5725, z1: 1625, x2: -3655, z2: 1625, doors: [] },
  // podział 1/8 (Pom. gosp. 156) | 1/9 (Kotłownia 172) — pion x=-3655, do z=3025
  { x1: -3655, z1: 1005, x2: -3655, z2: 3025, doors: [] },
  // dolna ściana 1/8 i 1/9 — nad wiatrołapem (1/1, kształt L: pas przy oknach + część w rdzeniu)
  { x1: -5275, z1: 3025, x2: -1750, z2: 3025, doors: [[0, 1575], [2575, 3575]] },
  // rdzeń | salon/kuchnia: pion x=+400 — odcinek przy schodach (góra) i przy wiatrołapie (dół); między holem a salonem brak ściany
  { x1: 400, z1: -4475, x2: 400, z2: -1035, doors: [] },
  { x1: 400, z1: 1525, x2: 400, z2: 4475, doors: [] },
  // salon (głębokość 555 cm) | kuchnia (1/4) — otwór 220 cm (bliżej środka, dłuższa ścianka po prawej)
  { x1: -1750, z1: 1525, x2: 5275, z2: 1525, doors: [[150, 1050], [3225, 5425]] }
];
export const PARTER_DOORS = [
  { x: -1750, z: -1000, w: 900, ry: Math.PI / 2 }, // pokój (jedyne drzwi, D1 90)
  { x: -1750, z: 500, w: 800, ry: Math.PI / 2 },   // łazienka
  { x: -2200, z: 3025, w: 900, ry: 0 },            // 1/9 Kotłownia (z wiatrołapu)
  { x: -1150, z: 1525, w: 900, ry: 0 },            // hol → wiatrołap (druga strona tej samej ściany)
  { x: -1100, z: 4450, w: 1000, ry: 0 },           // drzwi wejściowe (DW 100) — jedne
  { x: 1040, z: -4466, w: 880, ry: 0, mat: 'm-glass4', th: 8 }, // taras 1. skrzydło (szkło)
  { x: 1950, z: -4466, w: 880, ry: 0, mat: 'm-glass4', th: 8 }, // taras 2. skrzydło (szkło)
  { x: 2860, z: -4466, w: 880, ry: 0, mat: 'm-glass4', th: 8 } // taras 3. skrzydło (szkło)
];
// Klatka schodowa (U-kształtna, niesymetryczna) w rzucie.
export const PARTER_STAIRS = [{ x1: -1600, x2: 250, z1: -4000, z2: -1150 }];
// Otwory (okna/drzwi) na ścianach zewnętrznych parteru wg rzutu.
export const PARTER_OPENINGS = [
  { type: 'window', wall: 'back', pos: 0.15 },          // pokój — okno od ogrodu (jedyne)
  { type: 'window', wall: 'left', pos: 0.53 },          // łazienka
  { type: 'window', wall: 'right', pos: 0.366 },        // salon — okno w prawej ścianie
  { type: 'door', wall: 'back', pos: 0.670, w: 2700 },   // szklane drzwi tarasowe 3-skrzydłowe (salon, przesunięte)
  { type: 'window', wall: 'front', pos: 0.15, w: 700 }, // wiatrołap — wąskie okno 1
  { type: 'window', wall: 'front', pos: 0.33, w: 700 }, // wiatrołap — wąskie okno 2
  { type: 'door', wall: 'front', pos: 0.404, w: 1000 }, // drzwi wejściowe (jedne)
  { type: 'window', wall: 'front', pos: 0.762 }         // kuchnia — okno
];
// Nazwy pomieszczeń na przykładowym rzucie parteru.
export const PARTER_LABELS = [
  { x: -3500, z: -2300, name: 'Pokój' },
  { x: -3500, z: 350, name: 'Łazienka' },
  { x: -4450, z: 2300, name: 'Pom. gosp.' },
  { x: -2750, z: 2000, name: 'Kotłownia' },
  { x: -700, z: -2500, name: 'Schody' },
  { x: -700, z: 200, name: 'Hol' },
  { x: -700, z: 3400, name: 'Wiatrołap' },
  { x: -3500, z: 3500, name: 'Wiatrołap' },
  { x: 2700, z: -1200, name: 'Salon' },
  { x: 2900, z: 2700, name: 'Kuchnia' }
];
// Łamie odcinek ściany na segmenty z przerwami na drzwi.
export function parterWallSegments() {
  const out = [];
  PARTER_WALL_DEFS.forEach((def) => {
    const dx = def.x2 - def.x1, dz = def.z2 - def.z1;
    const L = Math.hypot(dx, dz);
    if (L < 1) return;
    const ux = dx / L, uz = dz / L;
    const gaps = (def.doors || []).map(([a, b]) => [Math.max(0, Math.min(L, a)), Math.max(0, Math.min(L, b))]).sort((p, q) => p[0] - q[0]);
    let cur = 0;
    const make = (a, b, extra) => ({ x1: def.x1 + ux * a, z1: def.z1 + uz * a, x2: def.x1 + ux * b, z2: def.z1 + uz * b, ...(extra || {}) });
    const push = (a, b) => { if (b - a > 1) out.push(make(a, b)); };
    gaps.forEach(([a, b]) => {
      push(cur, a);
      // nad drzwiami (otwory do ~105 cm) — nadproże / ściana nad drzwiami
      if (b - a > 1 && b - a <= 1050) out.push(make(a, b, { lintel: true, y0: 2050 }));
      cur = Math.max(cur, b);
    });
    push(cur, L);
  });
  return out;
}

// Otwory (drzwi/okna) dla przykładowych pomieszczeń.
export const ROOM_OPENINGS = {
  'Salon': [
    { type: 'door', wall: 'front', pos: 0.15 },
    { type: 'window', wall: 'left', pos: 0.3 },
    { type: 'window', wall: 'right', pos: 0.7 }
  ],
  'Sypialnia': [
    { type: 'door', wall: 'front', pos: 0.25 },
    { type: 'window', wall: 'left', pos: 0.5 }
  ],
  'Biuro': [
    { type: 'door', wall: 'left', pos: 0.6 },
    { type: 'window', wall: 'back', pos: 0.5 }
  ],
  'Przedpokój': [
    { type: 'door', wall: 'front', pos: 0.2 },
    { type: 'door', wall: 'right', pos: 0.5 }
  ],
  'Łazienka': [
    { type: 'door', wall: 'front', pos: 0.5 },
    { type: 'window', wall: 'left', pos: 0.35, w: 700 }
  ],
  'Garaż': [
    { type: 'garage', wall: 'front', pos: 0.5 },
    { type: 'window', wall: 'back', pos: 0.3 },
    { type: 'door', wall: 'left', pos: 0.4 }
  ],
  'Poddasze': [
    { type: 'door', wall: 'front', pos: 0.5 },
    // sypialnia pod skosem: dwa okna dachowe w połaci (bez okna w ścianie po przeciwnej stronie)
    { type: 'roof', wall: 'roof', pos: 0.3 },
    { type: 'roof', wall: 'roof', pos: 0.7 }
  ],
  'Poddasze — szafa pod skos': [
    { type: 'door', wall: 'front', pos: 0.25 },
    { type: 'roof', wall: 'roof', pos: 0.25 },
    { type: 'roof', wall: 'roof', pos: 0.75 }
  ],
  'Kuchnia': [
    { type: 'door', wall: 'front', pos: 0.25 },
    { type: 'window', wall: 'back', pos: 0.2675, w: 1200 }
  ],
  'Pralnia': [
    { type: 'door', wall: 'front', pos: 0.35 },
    { type: 'window', wall: 'right', pos: 0.90, w: 440 }
  ],
  'Pokój nastolatka': [
    { type: 'door', wall: 'front', pos: 0.25 },
    { type: 'window', wall: 'back', pos: 0.55, w: 1200 }
  ],
  'Salon — wariant 2': [
    { type: 'door', wall: 'front', pos: 0.85 },
    { type: 'window', wall: 'left', pos: 0.3 },
    { type: 'window', wall: 'right', pos: 0.7 }
  ],
  'Salon boho': [
    { type: 'door', wall: 'front', pos: 0.22 },
    { type: 'window', wall: 'left', pos: 0.45, w: 1600 },
    { type: 'window', wall: 'right', pos: 0.7, w: 1200 }
  ],
  'Sypialnia hotelowa': [
    { type: 'door', wall: 'front', pos: 0.25 },
    { type: 'window', wall: 'right', pos: 0.5, w: 1800 }
  ],
  'Kuchnia z wyspą': [
    { type: 'door', wall: 'front', pos: 0.2 },
    { type: 'window', wall: 'back', pos: 0.76, w: 1500 },
    { type: 'window', wall: 'right', pos: 0.65, w: 1400 }
  ],
  'Pokój niemowlaka': [
    { type: 'door', wall: 'front', pos: 0.2 },
    { type: 'window', wall: 'back', pos: 0.5, w: 1400 }
  ],
  'Pokój 5-latka': [
    { type: 'door', wall: 'front', pos: 0.25 },
    { type: 'window', wall: 'back', pos: 0.55, w: 1400 }
  ],
  'Łazienka z wanną': [
    { type: 'door', wall: 'front', pos: 0.5 },
    { type: 'window', wall: 'right', pos: 0.8, w: 900 }
  ]
};


// ── Mieszkanie w bloku (2 pokoje, ~45 m²): pokój dzienny z OTWARTĄ kuchnią, mniejsza sypialnia, łazienka, przedpokój ──
// Wymiary zewnętrzne 7800 × 5800 mm (brutto ~45 m²), ściany działowe 120 mm.
export const MIESZKANIE = { w: 7800, h: 2600, d: 5800 };
// Ściany działowe: odcinki z przerwami (mm wzdłuż odcinka od x1/z1). Szerokie przerwy (>1050) = otwarte przejścia bez nadproża.
export const MIESZKANIE_WALL_DEFS = [
  // z=500: tył (sypialnia, pokój dzienny) | front (łazienka, przedpokój, otwarta kuchnia)
  // drzwi sypialni (x -1000..-200), drzwi pokoju (x 0..800), otwarta kuchnia na salon (x 900..3900, pełna wysokość)
  { x1: -3900, z1: 500, x2: 3900, z2: 500, doors: [[2450, 3250], [3900, 4700], [4800, 7800]] },
  // x=-400: sypialnia (mniejsza) | pokój dzienny z otwartą kuchnią
  { x1: -400, z1: -2900, x2: -400, z2: 500, doors: [] },
  // x=-1700: łazienka | przedpokój (drzwi z=1700..2500)
  { x1: -1700, z1: 500, x2: -1700, z2: 2900, doors: [[1200, 2000]] },
  // x=900: przedpokój | otwarta kuchnia — ściana pełna (wejście z przedpokoju tylko do pokoju dziennego, nie do kuchni)
  { x1: 900, z1: 500, x2: 900, z2: 2900, doors: [] }
];
// Otwory w ścianach zewnętrznych: wejście (x=-400), okno łazienki (x=-2800, w=700), okno kuchni (x=2340, w=1200),
// okno sypialni (lewa ściana, z=-1160, w=1400), duże okno pokoju dziennego (tylna ściana, x=2886, w=1600).
export const MIESZKANIE_OPENINGS = [
  { type: 'door', wall: 'front', pos: 0.4487, w: 900 },
  { type: 'window', wall: 'front', pos: 0.141, w: 700 },
  { type: 'window', wall: 'front', pos: 0.8, w: 1200 },
  { type: 'window', wall: 'left', pos: 0.3, w: 1400 },
  { type: 'window', wall: 'back', pos: 0.87, w: 1600 }
];
// Drzwi wewnętrzne (skrzydła w otworach ścian działowych). Kuchnia jest otwarta — bez drzwi.
export const MIESZKANIE_DOORS = [
  { x: -1050, z: 500, w: 800, ry: Math.PI },   // przedpokój → sypialnia (skrzydło otwiera się do sypialni)
  { x: 400, z: 500, w: 800, ry: Math.PI },     // przedpokój → pokój dzienny (skrzydło otwiera się do pokoju)
  { x: -1700, z: 2100, w: 800, ry: Math.PI / 2 } // przedpokój → łazienka
];
export const MIESZKANIE_LABELS = [
  { x: -2150, z: -1200, name: 'Sypialnia' },
  { x: 1400, z: -1500, name: 'Pokój dzienny' },
  { x: 2600, z: 1700, name: 'Kuchnia (otwarta)' },
  { x: -2800, z: 1700, name: 'Łazienka' },
  { x: -400, z: 1700, name: 'Przedpokój' }
];
export function mieszkanieWallSegments() {
  const out = [];
  MIESZKANIE_WALL_DEFS.forEach((def) => {
    const dx = def.x2 - def.x1, dz = def.z2 - def.z1;
    const L = Math.hypot(dx, dz);
    if (L < 1) return;
    const ux = dx / L, uz = dz / L;
    const gaps = (def.doors || []).map(([a, b]) => [Math.max(0, Math.min(L, a)), Math.max(0, Math.min(L, b))]).sort((p, q) => p[0] - q[0]);
    let cur = 0;
    const make = (a, b, extra) => ({ x1: def.x1 + ux * a, z1: def.z1 + uz * a, x2: def.x1 + ux * b, z2: def.z1 + uz * b, ...(extra || {}) });
    const push = (a, b) => { if (b - a > 1) out.push(make(a, b)); };
    gaps.forEach(([a, b]) => {
      push(cur, a);
      if (b - a > 1 && b - a <= 1050) out.push(make(a, b, { lintel: true, y0: 2050 }));
      cur = Math.max(cur, b);
    });
    push(cur, L);
  });
  return out;
}
// Umeblowanie mieszkania (współrzędne bezwzględne względem środka mieszkania).
export const MIESZKANIE_FURNISH = [
  // ── Przedpokój (x -1640..840, z 560..2840) ──
  {
    kind: 'mebel-generyczny', x: 615, z: 1700, ry: 90,
    cabinet: _mkCabinet('skrzydlowa', {
      width: 800, height: 2100, depth: 450, materialId: 'm-cream18', hangers: 3,
      plinth: { enabled: true, height: 80, type: 'board' },
      sections: [
        { width: 380, modules: [_sp(280), _sh(), _rod(), _sp(), _sh(), _drw(150), _drw(150)] },
        { width: 366, modules: [_sp(), _sh(), _sp(), _sh(), _sp(), _sh(), _sp(), _car(2, 360)] }
      ],
      doors: { perSection: [{ count: 1, rows: 1, splitH: 0 }, { count: 1, rows: 1, splitH: 0, openDir: 'right' }] }
    })
  },
  {
    kind: 'mebel-generyczny', x: -1475, z: 960, ry: -90,
    cabinet: _mkCabinet('skrzydlowa', {
      width: 600, height: 500, depth: 320, materialId: 'm-cream18',
      plinth: { enabled: false, height: 0, type: 'board' },
      sections: [
        { width: 280, modules: [_sp(), _sh(), _sp(), _car(1, 190)] },
        { width: 266, modules: [_sp(), _sh(), _sp(), _car(1, 190)] }
      ],
      doors: { perSection: [{ count: 1, rows: 1, splitH: 0 }, { count: 1, rows: 1, splitH: 0, openDir: 'right' }] }
    })
  },
  { dec: 'lustro', x: -1626, z: 960, y: 800, ry: 90, w: 700, h: 1100 },
  { dec: 'dywanik', x: -400, z: 2600, w: 650, d: 420 },
  { dec: 'przelacznik', x: 150, z: 2834, y: 1050, ry: 180 },
  { dec: 'lampa-sufitowa', x: -400, z: 1700 },

  // ── Łazienka (x -3840..-1760, z 560..2840) ──
  {
    kind: 'mebel-generyczny', x: -2120, z: 2605, ry: 180,
    cabinet: _mkCabinet('dolna', {
      width: 600, height: 850, depth: 470, materialId: 'm-whitegloss18',
      plinth: { enabled: true, height: 80, type: 'board' },
      sections: [
        { width: 280, modules: [_sp(), _sh(), _sp()] },
        { width: 266, modules: [_sp(), _sh(), _sp(), _sh(), _drw(140)] }
      ],
      doors: { perSection: [{ count: 1, rows: 1, splitH: 0 }, { count: 1, rows: 1, splitH: 0, openDir: 'right' }] }
    })
  },
  { dec: 'zlew', x: -2120, z: 2605, y: 850, ry: 180 },
  { kind: 'szafka-lustro', x: -2120, z: 2755, y: 1150, ry: 180, material: 'm-whitegloss18', overrides: { width: 600, height: 700, depth: 170, doors: 2, shelfCount: 1 } },
  { dec: 'prysznic', x: -2210, z: 1010, ry: 0 },
  { dec: 'wc', x: -3515, z: 1450, ry: 90 },
  { dec: 'szczotka-wc', x: -3040, z: 1720 },
  // kosz na śmieci obok WC (między WC a prysznicem), kosz na pranie obok pralki
  { dec: 'kosz-na-smieci', x: -2960, z: 1100 },
  { dec: 'pralka', x: -3540, z: 2450, ry: 90 },
  { dec: 'kosz-na-pranie', x: -3500, z: 1900, ry: 0 },
  { dec: 'roleta', x: -2800, z: 2795, y: 1400, ry: 180, w: 780 },
  { dec: 'gniazdko-podwojne', x: -2120, z: 2834, y: 1900, ry: 180 },
  { dec: 'gniazdko', x: -3834, z: 2450, y: 1150, ry: 90 },
  { dec: 'przelacznik', x: -1766, z: 1500, y: 1050, ry: -90 },
  { dec: 'lampa-sufitowa', x: -2800, z: 1700 },

  // ── Pokój dzienny z otwartą kuchnią (x -340..3840, z -2840..440) ──
  // część dzienna
  { kind: 'rtv', x: -126, z: -1400, ry: -90, material: 'm-walnut18' },
  { dec: 'telewizor-75', x: -250, z: -1400, y: 620, ry: 90 },
  { dec: 'sofa-3', x: 3355, z: -1300, ry: -90 },
  { dec: 'dywan', x: 2100, z: -1300 },
  { kind: 'regal', x: 1300, z: -2690, ry: 0, material: 'm-walnut18' },
  { kind: 'komoda', x: 300, z: -2630, ry: 0, material: 'm-walnut18' },
  { dec: 'lampka', x: 500, z: -2630, y: 800 },
  { dec: 'lampa-sufitowa', x: 1500, z: -1200 },
  { dec: 'lampa-sufitowa', x: 2700, z: 1900 },
  { dec: 'roleta', x: 2886, z: -2797, y: 1400, w: 1700 },
  { dec: 'gniazdko-podwojne', x: 900, z: -2834, y: 300 },
  { dec: 'monstera-srednia', x: 2330, z: -2300 },
  // mały stolik kawowy + fotele (część wypoczynkowa salonu)
  { kind: 'stol', x: 1500, z: -900, ry: 0, material: 'm-walnut18', overrides: { width: 800, height: 420, depth: 450 } },
  { dec: 'fotel', x: 1550, z: -2000, ry: 0, h: 700 },
  { dec: 'fotel', x: 1550, z: -180, ry: 180, h: 700 },
  { dec: 'gniazdko', x: -334, z: -1400, y: 300, ry: 90 },
  { dec: 'przelacznik', x: -100, z: 434, y: 1050, ry: 180 },
  // aneks kuchenny wzdłuż prawej ściany (x=3840), w części frontowej przy oknie — otwarty na pokój (bez ściany z=500 na x 900..3900)
  { kind: 'szafka-cargo', x: 3560, z: 2690, ry: 90, material: 'm-white18' },
  { kind: 'szafka-cargo-wysoka', x: 1240, z: 2600, ry: -90, material: 'm-white18' },
  { kind: 'szafka-kuchenna', x: 3560, z: 2240, ry: 90, material: 'm-white18' },
  { kind: 'szafka-pod-piekarnik', x: 3560, z: 1640, ry: 90, material: 'm-white18' },
  { kind: 'szuflady-kuchnia', x: 3560, z: 1040, ry: 90, material: 'm-white18' },
  { kind: 'blat', x: 3530, z: 1790, ry: 90, material: 'm-sonoma18', overrides: { width: 2100, height: 840 } },
  // szafki górne (720 mm, od 1500 do 2220) — nad nimi wąska szafka sufitowa 1800×350×360 (2240–2590, 10 mm pod sufitem 2600)
  { kind: 'szafka-wiszaca', x: 3660, z: 2240, ry: 90, material: 'm-white18', y: 1500, overrides: { width: 600, height: 720, depth: 340, shelfCount: 2 } },
  { dec: 'zlew', x: 3560, z: 2240, y: 859, ry: -90 },
  { dec: 'kuchenka-indukcyjna', x: 3560, z: 1640, y: 859, ry: -90 },
  { dec: 'piekarnik', x: 3275, z: 1640, y: 225, ry: -90 },
  { kind: 'szafka-wiszaca', x: 3660, z: 1640, ry: 90, material: 'm-white18', y: 1500, overrides: { width: 560, height: 720, depth: 340, shelfCount: 2 } },
  { dec: 'okap-podszafkowy', x: 3560, z: 1640, y: 1330, ry: -90, w: 560 },
  { kind: 'szafka-wiszaca', x: 3660, z: 1040, ry: 90, material: 'm-white18', y: 1500, overrides: { width: 600, height: 720, depth: 340, shelfCount: 2 } },
  // wąska szafka sufitowa nad ciągiem górnym (3 piony po 576 mm, po 1 półce; bez kolizji z oknem i okapem)
  {
    kind: 'mebel-generyczny', x: 3650, z: 1640, y: 2240, ry: 90,
    cabinet: _mkCabinet('wiszaca', {
      width: 1800, height: 350, depth: 360, materialId: 'm-white18',
      sections: [
        { width: 576, modules: [_sp(), _sh(), _sp()] },
        { width: 576, modules: [_sp(), _sh(), _sp()] },
        { width: 576, modules: [_sp(), _sh(), _sp()] }
      ],
      doors: { perSection: [{ count: 1, rows: 1, splitH: 0 }, { count: 1, rows: 1, splitH: 0 }, { count: 1, rows: 1, splitH: 0 }] }
    })
  },
  { dec: 'lodowka', x: 3505, z: 430, ry: -90 },
  { dec: 'talerze', x: 2000, z: 2050, y: 750 },
  { dec: 'stojak-noze', x: 3590, z: 820, y: 859 },
  { dec: 'zaluzje', x: 2340, z: 2795, y: 1400, ry: 180, w: 1300 },
  { kind: 'stol', x: 1800, z: 2000, ry: 0, material: 'm-oak-natural18', overrides: { width: 1000, depth: 600 } },
  { kind: 'krzeslo', x: 1800, z: 1450, ry: 0, material: 'm-oak-natural18' },
  { kind: 'krzeslo', x: 1800, z: 2550, ry: 180, material: 'm-oak-natural18' },
  { dec: 'gniazdko', x: 3834, z: 1900, y: 1200, ry: -90 },

  // ── Sypialnia (mniejsza; x -3840..-460, z -2840..440) ──
  { kind: 'lozko', x: -2150, z: -1880, ry: 0, material: 'm-oak-natural18' },
  // obraz nad łóżkiem na ścianie tylnej (lico ściany z=-2880 — jak obraz w „Pokoju nastolatka”)
  { dec: 'obraz', x: -2150, z: -2884, y: 1500 },
  // szafa przesuwna z kreatora mebla (3 piony, 3 skrzydła): drążek + 2 szuflady oraz 3 półki + 2 kosze;
  // prawe skrzydło (3.) z lustrzaną taflą (mirrorLeaf: 3)
  {
    kind: 'mebel-generyczny', x: -3020, z: 130, ry: 180, openDoors: [1, 0, 0],
    cabinet: _mkCabinet('przesuwna', {
      width: 1640, height: 2400, depth: 620, materialId: 'm-whitegloss18', leaves: 3, hangers: 6, mirrorLeaf: 3,
      plinth: { enabled: true, height: 80, type: 'board' },
      sections: [
        { width: 520, modules: [_sp(320), _sh(), _sp(300), _sh(), _rod(), _sp()] },
        { width: 520, modules: [_sp(240), _sh(), _sp(340), _sh(), _sp(), _sh(), _drw(170), _drw(170)] },
        { width: 516, modules: [_sp(), _sh(), _sp(), _sh(), _sp(), _sh(), _sp(), _car(2, 380)] }
      ]
    })
  },
  { dec: 'dywan', x: -2200, z: -1100 },
  { dec: 'roleta', x: -3797, z: -1160, y: 1400, ry: 90, w: 1500 },
  { dec: 'monstera-mala', x: -3400, z: -2500 },
  { dec: 'lampa-sufitowa', x: -2200, z: -1300 },
  { dec: 'gniazdko-podwojne', x: -466, z: -2200, y: 560, ry: -90 },
  { dec: 'gniazdko', x: -466, z: -600, y: 300, ry: -90 },
  { dec: 'przelacznik', x: -520, z: 434, y: 1050, ry: 180 }
];
