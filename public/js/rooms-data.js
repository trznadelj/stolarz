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
  { name: 'Salon — wariant 2', w: 5000, h: 2500, d: 4000 }
];

// Zapisane ciagi kuchenne (kreator 2D: public/js/kitchen.js) dla przykladowych pomieszczen.
// Uklad: szafka wysoka 650, zlew, szuflady, piekarnik, szuflady, cargo 300 (dol, od lewej)
// oraz szafki wiszace 560 / 600 / waska 300 (gora). Pozycje w mm wzgledem wewnetrznej krawedzi sciany.
export const ROOM_KITCHEN_RUN = {
  'Kuchnia': {
    wall: 'back',
    wallLength: 3960,
    offset: 0,
    upperOffset: 1870,
    ceilingHeight: 2500,
    bodyMaterial: 'm-white18',
    topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: [
      { id: 'k-ex-tall', type: 'tall', width: 650, height: 2500, depth: 560, doors: 2, drawers: 2, drawersBottom: true, shelfCount: 4 },
      { id: 'k-ex-sink', type: 'sink', width: 600, height: 720, depth: 560, doors: 2, sinkDecor: true },
      { id: 'k-ex-drawers-1', type: 'drawers', width: 600, height: 720, depth: 560, doors: 0, drawers: 4 },
      { id: 'k-ex-oven', type: 'oven', width: 600, height: 720, depth: 560, agd: true },
      { id: 'k-ex-drawers-2', type: 'drawers', width: 600, height: 720, depth: 560, doors: 0, drawers: 4 },
      { id: 'k-ex-cargo', type: 'cargo', width: 300, height: 720, depth: 560, doors: 1 },
      { id: 'k-ex-wall-560', type: 'wall-door', width: 560, height: 1050, depth: 320, doors: 2, shelfCount: 1 },
      { id: 'k-ex-wall-600', type: 'wall-door', width: 600, height: 1050, depth: 320, doors: 2, shelfCount: 1 },
      { id: 'k-ex-wall-300', type: 'wall-narrow-300', width: 300, height: 1050, depth: 320, doors: 1, shelfCount: 2, doorOpenDir: 'right' }
    ]
  }
};

// Umeblowanie przykładowych pomieszczeń (kind, x, z, obrót Y w stopniach).
export const ROOM_FURNISH = {
  'Salon': [
    { kind: 'rtv', x: 2290, z: -650, ry: 90, material: 'm-walnut18', overrides: { legs: 80 } },
    { kind: 'regal', x: -2080, z: -1830, ry: 0, material: 'm-walnut18' },
    { kind: 'witryna', x: 2080, z: -1780, ry: 0, material: 'm-walnut18' },
    { kind: 'komoda', x: 0, z: 1770, ry: 180, material: 'm-walnut18', overrides: { legs: 80 } },
    { kind: 'stol', x: 1700, z: 800, ry: 0, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 600, z: 980, ry: -90, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 1700, z: 1600, ry: 180, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 1700, z: 0, ry: 0, material: 'm-walnut18' },
    { dec: 'telewizor', x: 2290, z: -650, y: 530, ry: -90 },
    { dec: 'dywan', x: 300, z: -650 },
    { dec: 'roleta', x: -2457, z: -800, y: 1400, ry: 90, w: 1300 },
    { dec: 'zaluzje', x: 2457, z: 800, y: 1400, ry: -90, w: 1300 },
    { dec: 'wazon-kwiaty', x: 0, z: 1770, y: 880 },
    { dec: 'lampka', x: -300, z: 1770, y: 880 },
    { dec: 'lampa-sufitowa', x: 0, z: -400 },
    { dec: 'sofa-3', x: -1500, z: -400, ry: 90 },
    { dec: 'kot', x: -150, z: -650, y: 25, ry: 90 },
    // książki na półkach regału (półki 800×1800: górne powierzchnie 927 i 1377 mm)
    { dec: 'ksiazki', x: -2250, z: -1830, y: 927 },
    { dec: 'ksiazki', x: -1930, z: -1830, y: 1377 },
    { dec: 'gniazdko-podwojne', x: -900, z: -1984, y: 300 },
    { dec: 'gniazdko-podwojne', x: 900, z: -1984, y: 300 },
    { dec: 'gniazdko', x: -2484, z: 1200, y: 300, ry: 90 },
    { dec: 'przelacznik', x: 1200, z: 1984, y: 1050, ry: 180 }
  ],
  'Pralnia': [
    { dec: 'pralka', x: -560, z: -820, ry: 0 },
    // szafki wiszące na wymiar: ciągły rząd od strony lewej ściany po prawy narożnik (dół 1200 mm)
    // nad pralką — 1 skrzydło z zawiasami po prawej, żeby drzwi otwierały się w głąb pokoju, a nie na lewą ścianę
    { kind: 'szafka-wiszaca', x: -560, z: -990, y: 1450, ry: 0, material: 'm-whitegloss18', overrides: { width: 600, height: 500, depth: 320, doors: 1, doorOpenDir: 'right', shelfCount: 2 } },
    // wąska otwarta wnęka między szafkami (środki piorące) — 230 mm na wymiar
    { kind: 'szafka-wiszaca', x: -145, z: -1000, y: 1550, ry: 0, material: 'm-whitegloss18', overrides: { width: 230, height: 700, depth: 300, doors: 0, shelfCount: 2 } },
    { kind: 'szafka', x: 320, z: -820, ry: 0, material: 'm-whitegloss18', overrides: { width: 700, height: 850, depth: 520, doors: 2, shelfCount: 2 } },
    { kind: 'szafka-wiszaca', x: 320, z: -990, y: 1450, ry: 0, material: 'm-whitegloss18', overrides: { width: 700, height: 500, depth: 320, doors: 2, shelfCount: 2 } },
    // szafka w prawym narożniku (300 mm na wymiar)
    { kind: 'szafka-wiszaca', x: 825, z: -990, y: 1450, ry: 0, material: 'm-whitegloss18', overrides: { width: 300, height: 500, depth: 320, doors: 1, shelfCount: 1 } },
    // szafka wisząca na lewej ścianie nad strefą prasowania (600 × 700 × 300)
    { kind: 'szafka-wiszaca', x: -850, z: 150, y: 1550, ry: -90, material: 'm-whitegloss18', overrides: { width: 600, height: 700, depth: 300, doors: 2, shelfCount: 2 } },
    { kind: 'szafka', x: 805, z: 250, ry: 90, material: 'm-whitegloss18', overrides: { width: 500, height: 1900, depth: 350, doors: 1, shelfCount: 4 } },
    // suszarka przy prawej ścianie pod oknem — dostęp do drzwi pralki (front pralki na z=-520) wolny
    { dec: 'suszarka-bebnowa', x: 680, z: 815, ry: 90 },
    { dec: 'dywanik', x: -400, z: 900 },
    { dec: 'wazon-kwiaty', x: 320, z: -820, y: 850 },
    { dec: 'gniazdko', x: 320, z: -1116, y: 1100 },
    { dec: 'przelacznik', x: 600, z: 1116, y: 1050, ry: 180 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 }
  ],
  'Pokój nastolatka': [
    { kind: 'lozko', x: -1000, z: -450, ry: 0, material: 'm-oak-natural18' },
    { kind: 'nocna', x: 75, z: -1350, ry: 0, material: 'm-oak-natural18' },
    { kind: 'biurko', x: 950, z: -1250, ry: 0, material: 'm-white18', overrides: { width: 1000 } },
    // szafa z kreatora mebla (mebel-generyczny): 1200×2000×600 przy prawej ścianie —
    // lewy pion: drążek na ubrania + półka u góry, prawy pion: 3 półki + 2 szuflady wewnętrzne
    {
      kind: 'mebel-generyczny', x: 1480, z: 350, ry: 90,
      cabinet: {
        type: 'skrzydlowa', width: 1200, height: 2000, depth: 600, thickness: 18,
        materialId: 'm-white18', plinth: { enabled: true, height: 80, type: 'board' },
        back: { type: 'mdf' }, hangers: 4,
        sections: [
          { width: 520, modules: [{ type: 'space', height: 380 }, { type: 'shelf' }, { type: 'rod', height: 60 }, { type: 'space' }] },
          { width: 644, modules: [{ type: 'space' }, { type: 'shelf' }, { type: 'space' }, { type: 'shelf' }, { type: 'space' }, { type: 'shelf' }, { type: 'drawer-inner', height: 160 }, { type: 'drawer-inner', height: 160 }] }
        ],
        doors: { perSection: [{ count: 1, rows: 1, splitH: 0 }, { count: 1, rows: 1, splitH: 0, openDir: 'right' }] }
      }
    },
    { kind: 'regal-schodkowy', x: 1280, z: 1430, ry: 180, material: 'm-white18', overrides: { width: 1000, height: 1500, depth: 300 } },
    { dec: 'fotel-biurowy', x: 950, z: -650, ry: 180 },
    { dec: 'monitor', x: 950, z: -1330, y: 750 },
    { dec: 'klawiatura', x: 950, z: -1180, y: 750 },
    { dec: 'myszka', x: 1200, z: -1185, y: 750 },
    { dec: 'lampka', x: 1420, z: -1250, y: 750 },
    { dec: 'dywan', x: -300, z: 650 },
    { dec: 'obraz', x: -1300, z: -1584, y: 1500 },
    { dec: 'gniazdko-podwojne', x: 950, z: -1584, y: 300 },
    { dec: 'gniazdko', x: 1784, z: 1100, y: 300, ry: -90 },
    { dec: 'przelacznik', x: 600, z: 1584, y: 1050, ry: 180 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 }
  ],
  'Salon — wariant 2': [
    { kind: 'rtv', x: 0, z: -1780, ry: 0, material: 'm-oak-natural18', overrides: { legs: 80 } },
    { kind: 'regal', x: -2080, z: -1830, ry: 0, material: 'm-oak-natural18' },
    { kind: 'witryna', x: 2080, z: -1780, ry: 0, material: 'm-oak-natural18' },
    { dec: 'telewizor', x: 0, z: -1780, y: 530 },
    { dec: 'sofa-3', x: 0, z: 1050, ry: 180 },
    { dec: 'fotel', x: -1550, z: 400, ry: 100 },
    { dec: 'fotel', x: 1550, z: 400, ry: -100 },
    { dec: 'dywan', x: 0, z: 100 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 },
    { dec: 'roleta', x: -2457, z: -800, y: 1400, ry: 90, w: 1300 },
    { dec: 'zaluzje', x: 2457, z: 800, y: 1400, ry: -90, w: 1300 },
    { dec: 'wazon-kwiaty', x: 600, z: -1750, y: 530 },
    { dec: 'gniazdko-podwojne', x: -900, z: -1984, y: 300 },
    { dec: 'gniazdko-podwojne', x: 900, z: -1984, y: 300 },
    { dec: 'gniazdko', x: -2484, z: 1200, y: 300, ry: 90 },
    { dec: 'przelacznik', x: 1200, z: 1984, y: 1050, ry: 180 }
  ],
  'Sypialnia': [
    { kind: 'lozko', x: 0, z: -980, ry: 0, material: 'm-oak-natural18' },
    { kind: 'szafa-przesuwna', x: 1420, z: 1150, ry: 90, material: 'm-whitegloss18', overrides: { width: 1700 } },
    { kind: 'komoda', x: -1520, z: 0, ry: -90, material: 'm-sonoma18' },
    { kind: 'nocna', x: -1025, z: -1500, ry: 0, material: 'm-oak-natural18' },
    { kind: 'nocna', x: 1025, z: -1500, ry: 0, material: 'm-oak-natural18' },
    { dec: 'dywan', x: 0, z: -980 },
    { dec: 'roleta', x: -1707, z: 0, y: 1400, ry: 90, w: 1300 },
    { dec: 'lampka', x: -1025, z: -1500, y: 500 },
    { dec: 'lampka', x: 1025, z: -1500, y: 500 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 },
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
    { kind: 'szafka', x: 1050, z: -1290, ry: 0, material: 'm-oak-rustic18', overrides: { width: 800, height: 740, depth: 420, doors: 1, shelfCount: 1 } },
    { kind: 'szafka-wiszaca', x: 0, z: 1330, ry: 180, material: 'm-oak-rustic18', y: 1600, overrides: { width: 900, height: 480, depth: 320, doors: 2, shelfCount: 1 } },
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
    // szafa przesuwna na wymiar — cała szerokość ściany tylnej (1900)
    { kind: 'szafa-przesuwna', x: 0, z: -1670, ry: 0, material: 'm-cream18', overrides: { width: 1900, height: 2100, depth: 600 } },
    // szafka z siedziskiem i wieszakami na lewej ścianie (przy wejściu)
    { kind: 'szafka-przedpokoj', x: -745, z: 200, ry: -90, material: 'm-cream18', overrides: { width: 1200, height: 2100, depth: 500, hangers: 4 } },
    // szafka na buty + lustro nad nią (na prawej ścianie, w miejscu użytecznym — vis-à-vis wejścia)
    { kind: 'szafka', x: 830, z: 900, ry: 90, material: 'm-cream18', overrides: { width: 800, height: 500, depth: 320, doors: 2, shelfCount: 1 } },
    { dec: 'lustro', x: 984, z: 900, y: 800, ry: -90, w: 700, h: 1100 },
    { dec: 'wazon-kwiaty', x: 830, z: 900, y: 500 },
    { dec: 'dywanik', x: -600, z: 1680 },
    { dec: 'dywanik', x: 760, z: 0, ry: 90 },
    { dec: 'gniazdko', x: -984, z: 1500, y: 300, ry: 90 },
    { dec: 'gniazdko', x: 984, z: 1500, y: 300, ry: -90 },
    { dec: 'przelacznik-podwojny', x: 150, z: 1984, y: 1050, ry: 180 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 }
  ],
  'Łazienka': [
    // szafka podblatowa wisząca (podwieszana na ścianie, bez nóżek — 480 mm prześwitu pod spodem)
    { kind: 'szafka', x: -700, z: -1240, y: 480, ry: 0, material: 'm-whitegloss18', overrides: { width: 800, height: 520, depth: 480, doors: 2, shelfCount: 1 } },
    { dec: 'zlew', x: -700, z: -1240, y: 1000 },
    { kind: 'szafka-lustro', x: -700, z: -1400, y: 1300, ry: 0, material: 'm-whitegloss18', overrides: { width: 600, height: 700, depth: 170, doors: 2, shelfCount: 1 } },
    { dec: 'roleta', x: -1207, z: -450, y: 1400, ry: 90, w: 780 },
    { dec: 'prysznic', x: 800, z: -1050, ry: 0 },
    { kind: 'szafka', x: 1065, z: 1325, ry: 90, material: 'm-whitegloss18', overrides: { width: 350, height: 2100, depth: 350, doors: 1, shelfCount: 5 } },
    { dec: 'pralka', x: -950, z: 650, ry: 90 },
    { dec: 'wc', x: 915, z: 700, ry: -90 },
    { dec: 'szczotka-wc', x: 560, z: 960 },
    { dec: 'kosz-na-pranie', x: -350, z: 900, ry: 0 },
    // wieszak z ręcznikami nad WC (prawa ściana) + kosz na śmieci przy wysokiej szafce
    { dec: 'wieszak-reczniki', x: 1195, z: 700, y: 950, ry: -90, w: 600 },
    { dec: 'kosz-na-smieci', x: 690, z: 1310 },
    // mata łazienkowa przed szafką pod zlewem
    { dec: 'dywanik', x: -700, z: -760 },
    { dec: 'gniazdko-podwojne', x: 50, z: -1484, y: 1100 },
    { dec: 'gniazdko', x: 1234, z: 300, y: 300, ry: -90 },
    { dec: 'przelacznik', x: 650, z: 1484, y: 1050, ry: 180 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 }
  ],
  'Garaż': [
    { kind: 'regal', x: 2050, z: -2710, ry: 0, material: 'm-grey18', overrides: { width: 800, height: 1800, depth: 500 } },
    { kind: 'stol', x: -600, z: -2660, ry: 0, material: 'm-oak-rustic18', overrides: { width: 2400, height: 900, depth: 650 } },
    { kind: 'szafka-wiszaca', x: -2340, z: -2200, ry: -90, material: 'm-anthracite18', y: 1700 },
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
    // szafa przesuwna na ścianie z drzwiami (lewa strona drzwi, poza skosem — pełna wysokość sufitu)
    // wnętrze: lewy pion — podwójny drążek (góra: koszule, dół: spodnie) + półka pod sufitem;
    // prawy pion — 3 szuflady u dołu + 4 półki na stosy i kosze
    { kind: 'szafa-przesuwna', x: -1215, z: 1430, ry: 180, material: 'm-white18', overrides: {
      width: 1050, height: 2560, depth: 600, doors: 2, slideSystem: 'sevroll-frame-line',
      interior: ['hanging', 'shelves'], hangingRail: true, trackShelf: false,
      interiorModules: [
        [{ type: 'rail', height: 570 }, { type: 'rail', height: 515 }, { type: 'shelf' }],
        [{ type: 'drawer', count: 3, height: 450 }, { type: 'shelf' }, { type: 'shelf' }, { type: 'shelf' }, { type: 'shelf' }]
      ]
    } },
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
    { kind: 'szafa-przesuwna', x: -525, z: -1790, ry: 0, material: 'm-whitegloss18', overrides: { width: 2900, height: 2488, depth: 600, thickness: 18, doors: 3, slideSystem: 'sevroll-frame-line', interior: ['hanging', 'shelves', 'hanging'], hangers: 10, interiorShelfCount: 3, interiorDrawerCount: 3, shelfCount: 0, builtIn: true, trackShelf: true, slopedTop: { low: 1780, high: 2488, side: 'right', cutDoors: 1 } } },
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
    { dec: 'zaluzje', x: -740, z: -1707, y: 1400, w: 1200 },
    { dec: 'obraz', x: -1912, z: 900, y: 1500, ry: 90 },
    { dec: 'okap-podszafkowy', x: 170, z: -1500, y: 1280, w: 560 },
    { dec: 'lodowka', x: 1700, z: -1390, ry: 0 },
    { dec: 'gniazdko-podwojne', x: 1200, z: -1734, y: 1100 },
    { dec: 'gniazdko', x: -680, z: -1734, y: 1100 },
    { dec: 'gniazdko', x: -1984, z: 400, y: 300, ry: 90 },
    { dec: 'przelacznik', x: -350, z: 1734, y: 1050, ry: 180 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 }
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
    { type: 'window', wall: 'left', pos: 0.3 },
    { type: 'roof', wall: 'roof', pos: 0.5 }
  ],
  'Poddasze — szafa pod skos': [
    { type: 'door', wall: 'front', pos: 0.25 },
    { type: 'roof', wall: 'roof', pos: 0.5 }
  ],
  'Kuchnia': [
    { type: 'door', wall: 'front', pos: 0.25 },
    { type: 'window', wall: 'back', pos: 0.315, w: 1200 }
  ],
  'Pralnia': [
    { type: 'door', wall: 'front', pos: 0.35 },
    { type: 'window', wall: 'right', pos: 0.85, w: 600 }
  ],
  'Pokój nastolatka': [
    { type: 'door', wall: 'front', pos: 0.25 },
    { type: 'window', wall: 'back', pos: 0.55, w: 1200 }
  ],
  'Salon — wariant 2': [
    { type: 'door', wall: 'front', pos: 0.15 },
    { type: 'window', wall: 'left', pos: 0.3 },
    { type: 'window', wall: 'right', pos: 0.7 }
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
  { kind: 'szafka-przedpokoj', x: 615, z: 1700, ry: 90, material: 'm-cream18', overrides: { width: 800, height: 2100, depth: 450, hangers: 2 } },
  { kind: 'szafka', x: -1475, z: 960, ry: -90, material: 'm-cream18', overrides: { width: 600, height: 500, depth: 320, doors: 2, shelfCount: 1 } },
  { dec: 'lustro', x: -1626, z: 960, y: 800, ry: 90, w: 700, h: 1100 },
  { dec: 'dywanik', x: -400, z: 2600, w: 650, d: 420 },
  { dec: 'przelacznik', x: 150, z: 2834, y: 1050, ry: 180 },
  { dec: 'lampa-sufitowa', x: -400, z: 1700 },

  // ── Łazienka (x -3840..-1760, z 560..2840) ──
  { kind: 'szafka', x: -3400, z: 795, ry: 0, material: 'm-whitegloss18', overrides: { width: 600, height: 850, depth: 470, doors: 2, shelfCount: 1 } },
  { dec: 'zlew', x: -3400, z: 795, y: 850 },
  { kind: 'szafka-lustro', x: -3400, z: 645, y: 1150, ry: 0, material: 'm-whitegloss18', overrides: { width: 600, height: 700, depth: 170, doors: 2, shelfCount: 1 } },
  { dec: 'prysznic', x: -2210, z: 1010, ry: 0 },
  { dec: 'wc', x: -3515, z: 1500, ry: 90 },
  { dec: 'szczotka-wc', x: -3040, z: 1750 },
  { dec: 'pralka', x: -3540, z: 2400, ry: 90 },
  { dec: 'roleta', x: -2800, z: 2795, y: 1400, ry: 180, w: 780 },
  { dec: 'gniazdko-podwojne', x: -3400, z: 566, y: 1900 },
  { dec: 'gniazdko', x: -3834, z: 2400, y: 1150, ry: 90 },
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
  { dec: 'monstera', x: 2400, z: -2560 },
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
  { kind: 'szafka-wiszaca', x: 3680, z: 2240, ry: 90, material: 'm-white18', y: 1500, overrides: { width: 600, height: 1100 } },
  { dec: 'zlew', x: 3560, z: 2240, y: 859, ry: -90 },
  { dec: 'kuchenka-indukcyjna', x: 3560, z: 1640, y: 859, ry: -90 },
  { dec: 'piekarnik', x: 3275, z: 1640, y: 225, ry: -90 },
  { kind: 'szafka-wiszaca', x: 3680, z: 1640, ry: 90, material: 'm-white18', y: 1500, overrides: { width: 560, height: 1100 } },
  { dec: 'okap-podszafkowy', x: 3560, z: 1640, y: 1330, ry: -90, w: 560 },
  { kind: 'szafka-wiszaca', x: 3680, z: 1040, ry: 90, material: 'm-white18', y: 1500, overrides: { width: 600, height: 1100 } },
  { dec: 'lodowka', x: 3505, z: 430, ry: -90 },
  { dec: 'talerze', x: 2550, z: 2050, y: 750 },
  { dec: 'stojak-noze', x: 3590, z: 820, y: 859 },
  { dec: 'zaluzje', x: 2340, z: 2795, y: 1400, ry: 180, w: 1300 },
  { kind: 'stol', x: 2350, z: 2000, ry: 0, material: 'm-oak-natural18', overrides: { width: 1000, depth: 600 } },
  { kind: 'krzeslo', x: 2350, z: 1450, ry: 0, material: 'm-oak-natural18' },
  { kind: 'krzeslo', x: 2350, z: 2550, ry: 180, material: 'm-oak-natural18' },
  { dec: 'gniazdko', x: 3834, z: 1900, y: 1200, ry: -90 },

  // ── Sypialnia (mniejsza; x -3840..-460, z -2840..440) ──
  { kind: 'lozko', x: -2150, z: -1880, ry: 0, material: 'm-oak-natural18' },
  // obraz nad łóżkiem na ścianie tylnej (lico ściany z=-2880 — jak obraz w „Pokoju nastolatka”)
  { dec: 'obraz', x: -2150, z: -2884, y: 1500 },
  { kind: 'szafa-przesuwna', x: -3020, z: 130, ry: 180, material: 'm-whitegloss18', overrides: { width: 1640, height: 2400, doors: 3, drawers: 2 } },
  { dec: 'dywan', x: -2200, z: -1100 },
  { dec: 'roleta', x: -3797, z: -1160, y: 1400, ry: 90, w: 1500 },
  { dec: 'lampa-sufitowa', x: -2200, z: -1300 },
  { dec: 'gniazdko-podwojne', x: -466, z: -2200, y: 560, ry: -90 },
  { dec: 'gniazdko', x: -466, z: -600, y: 300, ry: -90 },
  { dec: 'przelacznik', x: -1200, z: 434, y: 1050, ry: 180 }
];
