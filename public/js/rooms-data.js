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
  // S204: jawne floorPreset (biblioteka podłóg S197) zamiast samego koloru — stare floorColor/#a9713f mapowało się na 'oak-rustic' (rażący pomarańcz).
  'Salon': { wall: '#e8dfcf', floor: '#cbb794', type: 'planks', preset: 'ash' },
  'Sypialnia': { wall: '#e4dcd0', floor: '#cbb794', type: 'planks', preset: 'ash' },
  'Biuro': { wall: '#e4e7e2', floor: '#9a9389', type: 'planks', preset: 'oak-grey' },
  'Przedpokój': { wall: '#f3efe6', floor: '#c69f6c', type: 'planks', preset: 'oak-natural', baseboard: '#d9c9b0' }, // S523: jaśniejsza ściana + ciemniejsza listwa — kontrast z szałwiowymi frontami // S373: podłoga, drzwi i listwa w ciepłej dębowej rodzinie (uwaga 20261227-074913-e32e)
  'Łazienka': { wall: '#e9e2d4', floor: '#cfc8bc', type: 'tiles', preset: 'tile-large', band: { enabled: true, height: 2500, color: '#d8c7ae' } }, // S421: ecru/trawertyn
  // S421: Parter (dom) — ciepłe wykończenia zamiast szarej bryły
  // S536: parter — włączone oświetlenie sufitowe (wieczorem 4 ujęcia były prawie czarne)
  'Parter': { wall: '#e9e2d4', floor: '#cbb794', type: 'planks', preset: 'ash', baseboard: '#e3d6c0', ceilingLight: { enabled: true, variant: 'perimeter', color: 'warm', brightness: 90 } },
  'Garaż': { wall: '#dcdcd8', floor: '#9a9c9e', type: 'tiles', preset: 'tile-concrete' },
  'Poddasze': { wall: '#ebe4d6', floor: '#cbb794', type: 'planks', preset: 'ash' },
  'Poddasze — szafa pod skos': { wall: '#ebe4d6', floor: '#cbb794', type: 'planks', preset: 'ash' },
  // S288: demo „Kuchnia” — biała kolorystyka + duże kwadratowe kafelki 30×30 (jak przed S230b/S239),
  // kafelki nad blatem: ciąg roboczy na ścianie tylnej x -1530..1170 (słupki 450..3150 od lewej ściany), okno wycina dziurę w kafelkach
  'Kuchnia': { wall: '#e9ece9', floor: '#b9ad9c', type: 'tiles', preset: 'tile-beige', band: { enabled: true, bottom: 859, height: 1450, bandType: 'tiles', format: '30x30', style: 'white', grout: 'light', color: '#d5e2dc', walls: ['back'], spans: { back: [-1530, 1170] } } },
  'Pralnia': { wall: '#e9e2d4', floor: '#dcd5c7', type: 'tiles', preset: 'tile-beige', band: { enabled: true, height: 1400, color: '#d8c7ae' } }, // S421: ecru
  'Pokój nastolatka': { wall: '#e9e2d4', floor: '#c69f6c', type: 'planks', preset: 'oak-natural' },
  'Salon — wariant 2': { wall: '#e9e6e0', floor: '#9a9389', type: 'planks', preset: 'oak-grey' },
  // oświetlenie sufitowe LED (cove) jako demo: obwodowe ciepłe w salonie boho, linia białe w kuchni z wyspą
  'Salon boho': { wall: '#efe4d2', floor: '#cbb794', type: 'planks', preset: 'ash', ceilingLight: { enabled: true, variant: 'perimeter', color: 'warm', brightness: 75 } },
  'Sypialnia hotelowa': { wall: '#e7dfd4', floor: '#9a9389', type: 'planks', preset: 'oak-grey' },
  // kafelki nad blatem: cały ciąg roboczy na ścianie tylnej x -1630..470 (za słupkiem 450 + obudową lodówki 600), bez okna (okno 654..2154)
  'Kuchnia z wyspą': { wall: '#eef0ec', floor: '#d8c8af', type: 'tiles', preset: 'tile-beige', band: { enabled: true, bottom: 859, height: 1450, color: '#b4cdc4', walls: ['back'], spans: { back: [-1630, 470] } }, ceilingLight: { enabled: true, variant: 'perimeter', color: 'white', brightness: 85 } },
  'Pokój niemowlaka': { wall: '#efe7dc', floor: '#cbb794', type: 'planks', preset: 'ash' },
  'Pokój 5-latka': { wall: '#e7efe6', floor: '#c69f6c', type: 'planks', preset: 'oak-natural' },
  // Łazienka z wanną: płytki na całej wysokości (do sufitu 2500), chłodny kamień + akcent mozaiki w strefie wanny
  'Łazienka z wanną': { wall: '#e9e2d4', floor: '#cfc8bc', type: 'tiles', preset: 'tile-concrete', band: { enabled: true, height: 2500, color: '#d8c7ae' } }
};

// Styl „Mieszkania w bloku” (pokój dzienny z otwartą kuchnią): kafelki nad blatem aneksu kuchennego
// na prawej ścianie (x = +W/2), wzdłuż ciągu roboczego z = 740..2840 (blat 2100 mm, szafki górne od 1500 mm).
export const MIESZKANIE_STYLE = {
  wall: '#e9e3d6', floor: '#c69f6c', type: 'planks', preset: 'oak-natural',
  band: { enabled: true, bottom: 859, height: 1500, color: '#b4cdc4', walls: ['right'], spans: { right: [790, 2890] } /* S460: blat i aneks pod ścianę frontową (z=2890) */ }
};

// Zapisane ciagi kuchenne (kreator 2D: public/js/kitchen.js) dla przykladowych pomieszczen.
// Uklad: szafka wysoka 450 (1 drzwi), zlew, szuflady, piekarnik, szuflady, cargo 300 (dol, od lewej)
// oraz szafki wiszace 560 / 600 / waska 300 (gora). Pozycje w mm wzgledem wewnetrznej krawedzi sciany.
export const ROOM_KITCHEN_RUN = {
  'Kuchnia': {
    wall: 'back',
    wallLength: 3960,
    offset: 0,
    upperOffset: 0, // S719: odsunięcie górnych 1670 mm realizuje puste miejsce górne poniżej
    ceilingHeight: 2500,
    // S288: powrót do białej wersji demo „Kuchnia” (fronty flat, białe korpusy, blat Dąb Sonoma);
    // szałwiowa zieleń + shaker zostaje w osobnym demie „Kuchnia szałwiowa (U)”.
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
      { id: 'k-ex-empty-top', type: 'empty-top', width: 1670, height: 1050, depth: 320 }, // S719: zamiast upperOffset 1670
      { id: 'k-ex-wall-560', type: 'hood', width: 560, height: 1050, depth: 320, doors: 2, shelfCount: 2 },
      { id: 'k-ex-wall-600', type: 'wall-door', width: 600, height: 1050, depth: 320, doors: 2, shelfCount: 2 },
      // S244d: zawias skrzydła po LEWEJ (uchwyt przy lodówce) - przy zawiasie po prawej otwarte skrzydło wychodziło w stronę lodówki
      { id: 'k-ex-wall-300', type: 'wall-narrow-300', width: 300, height: 1050, depth: 320, doors: 1, shelfCount: 2, doorOpenDir: 'left' },
      // S230: lodowka do zabudowy w ciagu (obudowa 600x2500 z nisza 1780 + fronty w materiale kuchni) zamiast samotnej deko-lodowki
      { id: 'k-ex-fridge', type: 'fridge', width: 600, height: 2500, depth: 560 }
    ]
  },
  'Kuchnia z wyspą': {
    wall: 'back',
    wallLength: 3200,
    offset: 0,
    // S258: szafki górne startują za obudową lodówki (450 słupek + 600 lodówka = 1050) + 20 mm luzu
    upperOffset: 0, // S719: odsunięcie 1070 mm realizuje puste miejsce górne poniżej
    ceilingHeight: 2600,
    bodyMaterial: 'm-green18',
    topMaterial: 'm-oak-natural18',
    slope: { enabled: false, low: 1600, high: 2600, side: 'left', start: 0, len: 0 },
    items: [
      // słupek: zawiasy od strony ściany (lewej) — skrzydło nie wchodzi w blat ani w lodówkę
      { id: 'kw-tall', type: 'tall', width: 450, height: 2600, depth: 560, doors: 1, doorOpenDir: 'left', drawers: 2, drawersBottom: true, shelfCount: 7 },
      // S258: lodówka do zabudowy w ciągu wysokich szafek (obudowa 600x2600 z niszą 1780 + fronty w materiale kuchni),
      // od razu za słupkiem, po lewej stronie zlewu — zamiast samotnej deko-lodówki na lewej ścianie przy kredensie
      { id: 'kw-fridge', type: 'fridge', width: 600, height: 2600, depth: 560 },
      { id: 'kw-sink', type: 'sink', width: 600, height: 720, depth: 560, doors: 2, sinkDecor: true },
      { id: 'kw-drawers-1', type: 'drawers', width: 600, height: 720, depth: 560, doors: 0, drawers: 4 },
      { id: 'kw-oven', type: 'oven', width: 600, height: 720, depth: 560, agd: true },
      { id: 'kw-cargo', type: 'cargo', width: 300, height: 720, depth: 560, doors: 1 },
      // szafki górne od 1070 (za obudową lodówki) do końca blatu: 450+450+300, okap 560 nad piekarnikiem, 320 na końcu
      { id: 'kw-empty-top', type: 'empty-top', width: 1070, height: 1150, depth: 320 }, // S719: zamiast upperOffset 1070
      { id: 'kw-wall-450a', type: 'wall-door', width: 450, height: 1150, depth: 320, doors: 2, shelfCount: 2 },
      { id: 'kw-wall-450b', type: 'wall-door', width: 450, height: 1150, depth: 320, doors: 2, shelfCount: 2 },
      { id: 'kw-wall-300', type: 'wall-narrow-300', width: 300, height: 1150, depth: 320, doors: 1, shelfCount: 2, doorOpenDir: 'right' },
      { id: 'kw-wall-560', type: 'hood', width: 560, height: 1150, depth: 320, doors: 2, shelfCount: 2 },
      { id: 'kw-wall-320', type: 'wall-door', width: 320, height: 1150, depth: 320, doors: 1, shelfCount: 2 }
    ]
  }
};

// ── Szafy/szafki z kreatora mebla (mebel-generyczny) ──
// Moduły wnętrza w pionie podajemy od góry do dołu (jak w edytorze kreatora):
// space = wolna przestrzeń, shelf = półka, rod = drążek, drawer-inner = szuflada wewnętrzna, cargo = kosze.
const _sp = (h) => ({ type: 'space', height: h || 0 });
const _sh = () => ({ type: 'shelf' });
const _rod = (h) => ({ type: 'rod', height: h || 60 });
const _drw = (h) => ({ type: 'drawer-inner', height: h || 160, handle: true });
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
    topOverlap: cfg.topOverlap || undefined,
    plinth: cfg.plinth || defPlinth,
    back: { type: 'mdf' }, hangers: cfg.hangers != null ? cfg.hangers : 0,
    sections, doors: { perSection: per, overlay: true }, // S373: fronty nakładane także w meblach wielopionowych (spotykają się nad słupkiem)
    sliding: sliding ? { leaves: cfg.leaves || Math.max(2, sections.length), system: cfg.slidingSystem || 'sevroll-frame-line', mirrorLeaf: cfg.mirrorLeaf || 0 } : undefined
  };
}

// Umeblowanie przykładowych pomieszczeń (kind, x, z, obrót Y w stopniach).
export const ROOM_FURNISH = {
  'Salon': [
    { kind: 'rtv', x: 2290, z: -720, ry: 90, material: 'm-walnut18', overrides: { legs: 80 } },
    // S198: regał i witryna zamienione miejscami — witryna ma teraz z obu stron pełny zasięg skrzydeł
    // (wcześniej prawy zawias był 90 mm od ściany i szklane drzwi nie dawały się otworzyć)
    { kind: 'regal', x: 1500, z: -1830, ry: 0, material: 'm-walnut18' },
    { kind: 'witryna', x: -500, z: -1780, ry: 0, material: 'm-walnut18' },
    { kind: 'komoda', x: 0, z: 1770, ry: 180, material: 'm-walnut18', overrides: { legs: 80 } },
    // stół jadalny odsunięty od RTV (przejście przy oknie) — nie tworzy wąskiego przesmyku 32 cm
    { kind: 'stol', x: 1500, z: 800, ry: 0, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 480, z: 980, ry: -90, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 1500, z: 1600, ry: 180, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 1500, z: 330, ry: 0, material: 'm-walnut18' },
    { dec: 'telewizor', x: 2290, z: -720, y: 530, ry: -90 }, // S331: ekranem do pokoju (model ma ekran na +Z; przy ry=90 stał tyłem do pokoju)
    { dec: 'dywan-kilim', x: 300, z: -650 }, // S438: wzorzysty kilim w salonie
    // zasłony z karniszem, spięte w dolnej części + obrazy w ramie nad komodą (frontowa ściana)
    { dec: 'zaslony', x: -2410, z: -800, y: 0, ry: 90, w: 1900, h: 2360, color: 'sage' },
    { dec: 'zaluzje', x: 2457, z: 800, y: 1400, ry: -90, w: 1300 },
    { dec: 'obraz-botanika', x: -340, z: 1975, y: 1400, ry: 180, w: 520, h: 620, art: 'botanical', frame: 'wood' },
    { dec: 'obraz', x: 330, z: 1975, y: 1450, ry: 180, w: 440, h: 520, art: 'abstract', frame: 'black' },
    // S328: plakaty 2D na ścianach (wystawa na tylnej, typografia na frontowej) + gazeta na stole jadalnianym
    { dec: 'obraz-botanika', x: -1700, z: -1974, y: 1200, ry: 0, w: 460, h: 644 },
    { dec: 'obraz', x: 980, z: 1974, y: 1120, ry: 180, w: 440, h: 616 },
    { dec: 'gazeta', x: 1080, z: 820, y: 750, ry: -8, w: 420, h: 12, d: 297 },
    { dec: 'galaz-oliwna', x: 0, z: 1770, y: 880 },
    // wystrój stołu: miska z owocami i butelka wina (nowe modele GLB)
    { dec: 'miska-oliwki', x: 1450, z: 800, y: 750 },
    { dec: 'butelka-wina', x: 1680, z: 820, y: 750 },
    // S198: zamiast technicznej lampki biurkowej — klasyczna lampka salonowa na komodzie (model S199)
    { dec: 'lampka-salonowa', x: -300, z: 1770, y: 880 },
    // monstera doniczkowa (GLB) przy tylnej ścianie między witryną a regałem — nie zastawia wejścia
    // S244f: monstera-duza ma 1200 mm (box), a luka miedzy witryna (prawa krawedz -100) i regalem (lewo 1100) to dokladnie 1200 mm —
    // x=500 centruje ja w luce (przy 550 wchodzila 50 mm w regal i 50 mm w witryne); S198 pilnuje pozycji witryny/regału.
    { dec: 'monstera-srednia', x: 500, z: -1400 },
    // S299: suchiatki (trawa pampasowa) przy RTV — między regałem a szafką RTV, z dala od stołu i przejścia
    { dec: 'galaz-oliwna', x: 1650, z: -1050 },
    // S198: nowa lampa sufitowa (plafon ring LED) + lampa podłogowa przy kanapie
    { dec: 'plafon-ring', x: 0, z: -400 },
    { dec: 'lampa-podlogowa', x: -2270, z: 950 },
    // kanapa dosunięta plecami do lewej ściany (pod oknem), naprzeciw RTV
    { dec: 'sofa-3', x: -2000, z: -400, ry: 90 },
    // S299 f2: fotel nowoczesny naprzeciw kanapy (między kanapą a stołem, wolne pole)
    { dec: 'fotel-nowoczesny', x: -1000, z: 300, ry: 90 },
    { dec: 'kot', x: -150, z: -650, ry: 90, catWalk: true },
    // książki na półkach regału (półki 800×1800: górne powierzchnie 927 i 1377 mm) — regał po prawej (S198)
    { dec: 'ksiazki', x: 1330, z: -1830, y: 927 },
    { dec: 'ksiazki', x: 1670, z: -1830, y: 1377 },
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
    // S285: słupek (wysoka szafka 500×1900×350) usunięty — zabierał całą przestrzeń przy wejściu (uwaga 153834-3501);
    // zostają szafki wiszące i blat nad pralką/suszarką, prawa strona pokoju jest wolna (przejście do okna).
    // kosz na pranie pod oknem (prawy przedni narożnik)
    { dec: 'kosz-na-pranie', x: 760, z: 895, ry: 0 },
    // deska do prasowania (złożona) pod prawą ścianą, między blatem a koszem
    { dec: 'deska-do-prasowania', x: 900, z: -340, ry: 90 },
    { dec: 'dywanik', x: -400, z: 900 },
    { dec: 'galaz-oliwna', x: 630, z: -820, y: 889 },
    { dec: 'gniazdko', x: 630, z: -1116, y: 1100 },
    { dec: 'przelacznik', x: 600, z: 1116, y: 1050, ry: 180 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 },
    { dec: 'dozownik-grafit', x: 560, z: -900, y: 889, ry: 0 },
    { dec: 'dozownik-ecru', x: 690, z: -900, y: 889, ry: 0 },
    { dec: 'kosz-wiklinowy', x: 300, z: 520, ry: 0 },
    // S421: zielona roślina podłogowa przy przejściu (poza blatem, pralkami, drzwiami i wolnym przejściem)
    { dec: 'galaz-oliwna', x: 420, z: -260 } // S609: poza strefą otwarcia drzwi pralki (było 280,-200 → skrzydło drzwi w roślinę)
  ],
  'Pokój nastolatka': [
    // S373 (uwaga 20261227-075045-aeb8): pojedyncze łóżko 900×2000 zamiast małżeńskiego 1600
    { kind: 'lozko', x: -1000, z: -450, ry: 0, material: 'm-oak-natural18', overrides: { width: 900, depth: 2000, height: 900 } },
    { kind: 'nocna', x: -310, z: -1378, ry: 0, material: 'm-oak-natural18' },
    // S255: biurko pod prawą ścianą (frontem do wnętrza) — droga do okna na ścianie tylnej jest wolna
    // S286: większe biurko dla nastolatka (1400×600) — uwaga 153909-f80f
    { kind: 'biurko', x: 1480, z: -580, ry: 90, material: 'm-white18', overrides: { width: 1400 } },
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
    // S255: fotel, monitor, klawiatura, myszka i lampka przestawione razem z biurkiem (biurko obrócone 90°)
    { dec: 'fotel-nowoczesny', x: 660, z: -650, ry: 90 },
    // S286: akcesoria wyśrodkowane na szerszym blacie (środek biurka z = -580, blat z -1280..120)
    { dec: 'monitor', x: 1560, z: -580, y: 750, ry: -90 },
    { dec: 'klawiatura', x: 1410, z: -580, y: 750, ry: -90 },
    { dec: 'myszka', x: 1415, z: -330, y: 750, ry: -90 },
    { dec: 'lampka', x: 1480, z: -260, y: 750 },
    // S198: inny obraz — pejzaż w drewnianej ramie zamiast geometrii
    { dec: 'obraz-pejzaz', x: -1250, z: -1576, y: 1480, w: 520, h: 520, art: 'landscape', frame: 'wood' },
    // S328: plakat koncertowy nad biurkiem (prawa ściana, przed szafą)
    { dec: 'obraz-botanika', x: 1774, z: -560, y: 1150, ry: -90, w: 420, h: 588 },
    { dec: 'gniazdko-podwojne', x: 950, z: -1584, y: 300 },
    { dec: 'gniazdko', x: 1784, z: -700, y: 300, ry: -90 },
    { dec: 'przelacznik', x: 600, z: 1584, y: 1050, ry: 180 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 }
  ],
  'Salon — wariant 2': [
    // S422 (uwaga 20261227-172913-53ed „blat powinien być nad bokami”): blat nakładany na boki (topOverlap: 'top').
    { kind: 'rtv', x: 0, z: -1780, ry: 0, material: 'm-oak-natural18', overrides: { legs: 80, topOverlap: 'top' } },
    { kind: 'regal', x: -2080, z: -1830, ry: 0, material: 'm-oak-natural18' },
    { kind: 'witryna', x: 2080, z: -1780, ry: 0, material: 'm-oak-natural18' },
    { dec: 'telewizor', x: 0, z: -1780, y: 530 },
    // kanapa dosunięta do ściany frontowej, twarzą do RTV
    { dec: 'sofa-3', x: 0, z: 1500, ry: 180 },
    // S255b: lewy fotel cofnięty pod okno; prawy fotel odsunięty od ściany — przy ścianie zostaje przejście >= 0,6 m do drzwi
    // S374 (uwaga 20261227-075935-02e3): fotele w tkaninie tej samej co sofa 3-osobowa (spójna kolorystyka)
    { dec: 'fotel', x: -1400, z: -300, ry: 100, color: '#8e939b' },
    { dec: 'fotel', x: 1200, z: 400, ry: -100, color: '#8e939b' },
    { dec: 'dywan', x: 0, z: 100 },
    // stoliki: ława kawowa przed kanapą (na dywanie) + stolik pomocniczy przy lewej stronie kanapy (przed lewym podłokietnikiem)
    // S255: stolik zdjęty sprzed drzwi wejściowych; S255b: odsunięty od monstery (brak kolizji = brak czerwonego podświetlenia)
    { kind: 'stol', x: 0, z: 360, ry: 0, material: 'm-oak-natural18', overrides: { width: 1100, height: 420, depth: 550 } },
    { kind: 'stol', x: -1880, z: 520, ry: 0, material: 'm-oak-natural18', overrides: { width: 450, height: 500, depth: 450 } },
    { dec: 'ksiazki', x: -200, z: 360, y: 420 },
    // S374 (uwaga 20261227-080005-c0f7): zamiast trzech wazonów na ławie pilot do TV
    { dec: 'pilot', x: 220, z: 380, y: 420, ry: 35 },
    { dec: 'lampka', x: -1880, z: 520, y: 500 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 },
    { dec: 'roleta', x: -2457, z: -800, y: 1400, ry: 90, w: 1300 },
    { dec: 'zaluzje', x: 2457, z: 800, y: 1400, ry: -90, w: 1300 },
    { dec: 'galaz-oliwna', x: 600, z: -1750, y: 530 },
    // monstera doniczkowa (GLB) w lewym przednim narożniku — w granicach pokoju, z dala od stolika, kanapy i wejścia
    { dec: 'monstera-srednia', x: -1860, z: 1360, ry: 180 },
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
      // S255: otwarte środkowe skrzydło — odsłania szuflady wewnątrz szafy (nie są zasłonięte skrzydłem)
      kind: 'mebel-generyczny', x: 1420, z: 1150, ry: 90, openDoors: [0, 1, 0],
      cabinet: _mkCabinet('przesuwna', {
        width: 1700, height: 2200, depth: 620, materialId: 'm-whitegloss18', leaves: 3, hangers: 6,
        plinth: { enabled: true, height: 80, type: 'board' },
        sections: [
          { width: 544, modules: [_sp(300), _sh(), _sp(280), _sh(), _rod(), _sp()] },
          // S286: 4 szuflady u dołu (uwaga 153221-476a: „przydałyby się 4 szuflady przynajmniej”)
          { width: 544, modules: [_sp(220), _sh(), _sp(300), _sh(), _sp(), _sh(), _drw(160), _drw(160), _drw(160), _drw(160)] },
          // S307: półka bezpośrednio nad koszami cargo (uwaga 20261225-192016-8a21: „Nad Cargo polka”)
          { width: 540, modules: [_sp(), _sh(), _sp(), _sh(), _sp(), _sh(), _sp(), _sh(), _car(2, 380)] }
        ]
      })
    },
    // S255c: komoda — blat ciągły na całej szerokości (topOverlap: 'top', zakryte boki), łączenie blatu na mimośród,
    // szuflady z frontami wpuszczonymi w korpus (drawerMount: 'inset')
    { kind: 'komoda', x: -1520, z: 0, ry: -90, material: 'm-sonoma18', overrides: { topOverlap: 'top', connectionTop: 'eccentric', drawerMount: 'inset', drawers: 4 } }, // S286: 4 szuflady
    { kind: 'nocna', x: -1025, z: -1500, ry: 0, material: 'm-oak-natural18' },
    { kind: 'nocna', x: 1025, z: -1500, ry: 0, material: 'm-oak-natural18' },
    { dec: 'dywan-oliwka', x: 0, z: -980 }, // S438: tkany dywan oliwkowy
    { dec: 'roleta', x: -1707, z: 0, y: 1400, ry: 90, w: 1300 },
    // S198: kinkiety na ścianie zamiast lampek stojących na szafkach nocnych (model S199)
    { dec: 'kinkiet', x: -1025, z: -1915, y: 1250 },
    { dec: 'kinkiet', x: 1025, z: -1915, y: 1250 },
    { dec: 'obraz-botanika', x: 0, z: -1976, y: 1450, w: 560, h: 680, art: 'botanical', frame: 'gold' },
    // S328: plakat filmowy na ścianie tylnej (między kinkiety a obrazem)
    { dec: 'obraz', x: -640, z: -1974, y: 1150, ry: 0, w: 420, h: 588 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 },
    // S286: kwiatek między komodą a drzwiami (z 800) — drzwi przy otwieraniu go nie uderzają (wcześniej stał w strefie skrzydła)
    { dec: 'galaz-oliwna', x: -1450, z: 800 },
    // S299: storczyk (Phalaenopsis) na komodzie — obok monstery, w środku blatu komody (x -1730..-1310, z -600..600)
    { dec: 'galaz-oliwna', x: -1520, z: 330, y: 800, ry: 90 },
    // S299 f2: świece zapachowe na komodzie (obok storczyka, drugi koniec blatu)
    { dec: 'swiece', x: -1520, z: -280, y: 800, ry: 20 },
    // S198: przyciski ścienne przy łóżku (włączniki światła — model S199)
    // S286: przyciski lampek nocnych przy łóżku (nad szafkami nocnymi, ±1025), a nie daleko na ścianie (±1450)
    // S307: wspólna podwójna ramka (moduł gniazdka + moduł włącznika) przy każdej szafce nocnej (uwaga 20261225-191853-98da)
    { dec: 'ramka-gniazdo-wlacznik', x: -1025, z: -1984, y: 700 },
    { dec: 'ramka-gniazdo-wlacznik', x: 1025, z: -1984, y: 700 },
    { dec: 'gniazdko', x: -1734, z: 1500, y: 300, ry: 90 },
    { dec: 'przelacznik', x: 100, z: 1984, y: 1050, ry: 180 }
  ],
  'Biuro': [
    { kind: 'biurko', x: 0, z: -1180, ry: 0, material: 'm-oak-rustic18' },
    { kind: 'regal', x: -1080, z: -1330, ry: 0, material: 'm-sonoma18' },
    { kind: 'biurko', x: 0, z: 1180, ry: 180, material: 'm-oak-rustic18' },
    // drugie biurko: różowy bieżnik z frędzlami na blacie + wazon z kwiatami obok
    { dec: 'bieznik', x: -110, z: 1180, y: 750, w: 780, d: 420, color: '#d9cfc0' }, // S532: lniany ecru zamiast jaskraworozowego (uwaga krytyka)
    { dec: 'galaz-oliwna', x: 460, z: 1180, y: 750 },
    // S421: duża zielona roślina w rogu biura (poza blatem i strefą drzwi)
    { dec: 'monstera-srednia', x: 1070, z: 1060 },
    {
      kind: 'mebel-generyczny', x: 1050, z: -1290, ry: 0,
      cabinet: _mkCabinet('dolna', {
        width: 800, height: 740, depth: 420, materialId: 'm-oak-rustic18', topOverlap: 'top',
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
    // S299 f2: ergonomiczne krzesło obrotowe przy drugim biurku (front biurka od strony -Z)
    // S312: krzesło przodem do biurka (+Z, model domyślnie patrzy w +Z) i cofnięte na z=500,
    // żeby jego bryła (głębokość 665 mm) nie wchodziła w blat drugiego biurka (krawędź z=880) — wcześniej kolizja 12,5 mm
    // powodowała czerwony blat w podświetleniu kolizji.
    { dec: 'krzeslo-biurowe-ergonomiczne', x: 0, z: 500, ry: 0 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 },
    { dec: 'gniazdko-podwojne', x: -500, z: -1484, y: 300 },
    { dec: 'gniazdko-podwojne', x: 500, z: -1484, y: 300 },
    { dec: 'gniazdko', x: 1484, z: 700, y: 300, ry: -90 },
    { dec: 'przelacznik', x: 800, z: 1484, y: 1050, ry: 180 },
    // S328: kalendarz ścienny na prawej ścianie, plakat typograficzny na lewej
    { dec: 'obraz', x: 1474, z: -550, y: 1050, ry: -90, w: 420, h: 600 },
    { dec: 'obraz-botanika', x: -1474, z: 1120, y: 1050, ry: 90, w: 420, h: 588 }
  ],
  'Przedpokój': [
    // szafa przesuwna na wymiar pod sufit (2500, 3 piony / 3 skrzydła):
    // 1) drążek na długie płaszcze + półki pod buty u dołu, 2) drążek, 2 szuflady wewnętrzne + półki pod buty,
    // 3) 5 półek + 2 kosze cargo u dołu. Środkowe skrzydło (2.) jest lustrem.
    {
      kind: 'mebel-generyczny', x: 0, z: -1690, ry: 0,
      cabinet: _mkCabinet('przesuwna', {
        width: 1900, height: 2500, depth: 600, materialId: 'm-sage18', leaves: 3, hangers: 6, mirrorLeaf: 0 /* S523: bez lustrzanego skrzydła — w tafli odbijało się okno z drzewem */,
        plinth: { enabled: true, height: 80, type: 'board' },
        sections: [
          { width: 610, modules: [_sp(240), _sh(), _rod(), _sp(1000), _sh(), _sp(160), _sh(), _sp(160), _sh(), _sp(160), _sh(), _sp(160), _sh(), _sp()] },
          // S286: 4 szuflady na DOLE (uwaga 154251-7190: „te szuflady są za wysoko”), nad nimi półki na buty; drążek zostaje u góry
          { width: 610, modules: [_sp(140), _sh(), _rod(), _sp(800), _sh(), _sp(160), _sh(), _sp(160), _sh(), _sp(160), _sh(), _drw(160), _drw(160), _drw(160), _drw(160)] },
          { width: 608, modules: [_sp(180), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(), _car(2, 340)] }
        ]
      })
    },
    // szafka z siedziskiem i wieszakami na lewej ścianie (przy wejściu)
    // S286: rząd haczyków na kurtki zamiast drążka z wieszakami (uwaga 154226-62cc)
    { kind: 'szafka-przedpokoj', x: -745, z: 200, ry: -90, material: 'm-sage18', overrides: { width: 1200, height: 2100, depth: 500, hangers: 0, hookRail: true, doors: 3, topDoors: 3 } }, // S720: szafa 3-drzwiowa (3 skrzydła górne i 3 dolne zamiast 2 dużych blokujących dostęp do środkowego)
    // szafka na buty + lustro nad nią (na prawej ścianie, w miejscu użytecznym — vis-à-vis wejścia)
    {
      kind: 'mebel-generyczny', x: 830, z: 900, ry: 90,
      cabinet: _mkCabinet('skrzydlowa', {
        width: 800, height: 500, depth: 320, materialId: 'm-sage18',
        plinth: { enabled: false, height: 0, type: 'board' },
        sections: [
          { width: 380, modules: [_sp(), _sh(), _sp(), _car(1, 190)] },
          { width: 366, modules: [_sp(), _sh(), _sp(), _car(1, 190)] }
        ],
        doors: { perSection: [{ count: 1, rows: 1, splitH: 0 }, { count: 1, rows: 1, splitH: 0, openDir: 'right' }] }
      })
    },
    { dec: 'lustro', x: 984, z: 900, y: 800, ry: -90, w: 700, h: 1100 },
    { dec: 'dywanik', x: -600, z: 1680 },
    { dec: 'dywanik', x: 760, z: 0, ry: 90 },
    { dec: 'gniazdko', x: -984, z: 1500, y: 300, ry: 90 },
    { dec: 'gniazdko', x: 984, z: 1500, y: 300, ry: -90 },
    // S373 (uwaga 20261227-075018-ad07): wylacznik przeniesiony zza skrzydlo drzwi wejsciowych na druga sciane przy wejsciu
    { dec: 'przelacznik-podwojny', x: 984, z: 1720, y: 1050, ry: -90 },
    { dec: 'lampa-sufitowa', x: 0, z: 1500 }
  ],
  'Łazienka': [
    // szafka podblatowa wisząca z 2 szufladami; 480 mm prześwitu pod spodem
    // S285 (uwaga 153628-2d5b): dolna szuflada z wkładką-przegródkami (drawerOrganizer)
    // S422 (uwaga 20261227-172713-68e3 „ta szafka nie powinna tak wyglądać, zobacz jak to robią np. IKEA”):
    // pełne fronty 2 szuflad bez odkrytej misy (basinClearance 0), płytka ceramiczna umywalka 480×400 (misa 120 mm)
    // i niska skrzynia górnej szuflady (110 mm) pod misą — bez wycięcia/dziury w dnie szuflady.
    // S422 (uwaga 20261227-172724-9248 „ten dzbanek jakoś dziwnie stoi”): dozownik przeniesiony z misy na blat obok umywalki.
    { kind: 'szafka-pod-umywalke', x: -700, z: -1240, y: 480, ry: 0, material: 'm-whitegloss18', overrides: { width: 800, height: 520, depth: 500, drawerOrganizer: true, basinClearance: 0, siphonCutout: false, topDrawerBoxH: 110, sinkCutoutW: 440, sinkCutoutD: 360 } },
    { dec: 'zlew', x: -700, z: -1240, y: 1000, w: 480, d: 400, sinkType: 'ceramic', sinkColor: 'white', basinDepth: 120 },
    { kind: 'szafka-lustro', x: -700, z: -1400, y: 1300, ry: 0, material: 'm-whitegloss18', overrides: { width: 600, height: 700, depth: 170, doors: 2, shelfCount: 1 } },
    { dec: 'roleta', x: -1207, z: -450, y: 1400, ry: 90, w: 780 },
    { dec: 'prysznic', x: 800, z: -1050, ry: 0 },
    // wysoka szafka z kreatora: 3 półki + kosz na dole (S408: usunięta dolna półka — wystarczą 3)
    // S422 (uwaga 20261227-172748-7a23 „tej szafki nie da się otworzyć”): odsunięta 20 mm od ściany frontowej
    // (z 1325 na 1305) — skrzydło przy krawędzi ściany miało zerowy luz i limit otwarcia wychodził 0°.
    {
      kind: 'mebel-generyczny', x: 1065, z: 1305, ry: 90,
      cabinet: _mkCabinet('skrzydlowa', {
        width: 350, height: 2100, depth: 350, materialId: 'm-whitegloss18',
        plinth: { enabled: true, height: 80, type: 'board' },
        sections: [
          { width: 314, modules: [_sp(), _sh(), _sp(), _sh(), _sp(), _sh(), _sp(), _car(1, 180)] }
        ],
        doors: { perSection: [{ count: 1, rows: 1, splitH: 0 }] }
      })
    },
    // pralka w lewym przednim narożniku (przy ścianie), pod blatem na składanie prania
    { dec: 'pralka', x: -950, z: 1200, ry: 90 },
    // blat roboczy na 2 szerokości pralki (1200 mm) — połowa nad pralką, połowa na składanie prania
    { kind: 'blat', x: -940, z: 900, ry: 90, material: 'm-white18', overrides: { width: 1200, height: 870, depth: 620, thickness: 38 } },
    // S285 (uwaga 153505-561c): szafka wisząca na całą szerokość blatu (1180 ≈ 1200 blatu, do lica ściany frontowej),
    // 2 skrzydła, frontem do wnętrza (+X), przy ścianie lewej; szerokość 1180 mieści się w świetle pokoju (z 300..1480)
    // S321 (uwaga 20261225-204236-8004 „ta szafka mogłaby być wyższa w górę”): podniesiona w górę z 500 do 800 mm —
    // dół bez zmian na 1450 (nad blatem), góra 2250 (250 mm zapasu do sufitu 2500); fronty nadal 2 pełne skrzydła
    // S410 (uwaga 20261227-134218-5fcb "tu wystarcza 3 polki - usun ta dolna"): 2 półki => 3 przegrody (usunięta najniższa półka)
    { kind: 'szafka-wiszaca', x: -1090, z: 890, y: 1450, ry: -90, material: 'm-whitegloss18', overrides: { width: 1180, height: 800, depth: 320, doors: 2, shelfCount: 2 } },
    // kosz na pranie pod blatem, obok pralki (przy lewej ścianie)
    { dec: 'kosz-na-pranie', x: -1040, z: 500, ry: 0 },
    // WC na prawej ścianie (bliżej prysznica); S255: szczotka przy muszli (przy ścianie, ~5 cm od WC), kosz między prysznicem a WC
    { dec: 'wc', x: 915, z: 300, ry: -90 },
    { dec: 'szczotka-wc', x: 1160, z: -20 },
    { dec: 'kosz-na-smieci', x: 1065, z: -350 },
    // S285 (uwaga 153715-8630): wieszak z ręcznikami na ścianie tylnej między umywalką (mirror x −1000..−400) a prysznicem (od x 350) —
    // blisko umywalki i zaraz obok kabiny; drążek ~1,57 m nad podłogą
    { dec: 'wieszak-reczniki', x: 70, z: -1425, y: 950, w: 450 },
    // S285 (uwaga 153556-0a38): nad lustrem zamiast kinkietu nowoczesny pasek LED (lampa liniowa, emisja + światło nocą)
    { dec: 'pasek-led', x: -700, z: -1455, y: 2060, w: 640, h: 60, d: 40 },
    // S373 (uwaga 20261227-074739-bd6e): wylacznik paska LED i gniazdko w jednej ramce przy umywalce — kontakty nie rozrzucone
    { dec: 'ramka-gniazdo-wlacznik', x: -1115, z: -1484, y: 1050 },
    // mata łazienkowa przed szafką pod zlewem
    { dec: 'dywanik', x: -700, z: -760 },
    { dec: 'gniazdko', x: 1234, z: 980, y: 300, ry: -90 },
    { dec: 'przelacznik', x: 650, z: 1484, y: 1050, ry: 180 },
    { dec: 'lampa-sufitowa', x: 0, z: 0 },
    { dec: 'dozownik-grafit', x: -370, z: -1300, y: 1000, ry: 0 }
  ],
  'Garaż': [
    // S409: regał w tym samym antracycie co szafa (jednolita kolorystyka mebli w Garażu)
    { kind: 'regal', x: 2050, z: -2730, ry: 0, material: 'm-anthracite18', overrides: { width: 800, height: 1800, depth: 500 } },
    // S532: usunięty stojak z oponami pod sufitem (5 czarnych opon na belce = 'opony w powietrzu' w ocenie 28.12);
    // w jednym rzędzie, 180 mm) i wisi nad bramą garażową przy ścianie frontowej (x = 0, z = 2650) — poza strefą
    // otwarcia bramy (spód 2420 mm > 2200 mm) i ponad panelami otwartej bramy segmentowej (leżą na 2347–2393 mm).
        { kind: 'stol', x: -600, z: -2660, ry: 0, material: 'm-oak-rustic18', overrides: { width: 2400, height: 900, depth: 650 } },
    // S290 (uwaga 20261225-160401-b029): bez stojaka na opony na podłodze — opony są już pod sufitem (nad bramą).
    // S290 (uwagi 20261225-160319-21e9 + 160401-b029): czarna szafka (antracyt) przy lewej ścianie (front +X) na całą
    // wysokość — 2580 mm (20 mm pod sufitem, 2 rzędy skrzydeł), zamiast niskiej szafki 800×850.
    // S316 (uwaga 20251225-203425-0b23): bez cokołu/blendy przy podłodze — ciemna listwa wyglądała źle i nie pasowała kolorystycznie.
    // Przesunięta na z = -1750 (była -2200): skrzydła otwierają się w pełni (nie haczą o stół warsztatowy), 300 mm od drzwi.
    // Kontakt z lewej ściany (x -2484) przeniesiony z z = -1500 na z = -2500 — nie jest już za szafką.
    {
      kind: 'mebel-generyczny', x: -2230, z: -1750, ry: -90,
      cabinet: _mkCabinet('skrzydlowa', {
        width: 800, height: 2580, depth: 500, materialId: 'm-anthracite18',
        // S316 (uwaga 20251225-203425-0b23): bez cokołu/blendy — ciemna listwa przy podłodze nie pasowała kolorystycznie;
        // szafa stoi na podłodze, skrzydła schodzą do 3 mm nad podłogą.
        plinth: { enabled: false, height: 0, type: 'board' },
        sections: [
          { width: 382, modules: [_sp(), _sh(), _sp(), _sh(), _sp(), _sh(), _sp(620)] },
          { width: 364, modules: [_sp(), _sh(), _sp(), _sh(), _sp(), _sh(), _sp(620)] }
        ],
        doors: { perSection: [{ count: 1, rows: 2, splitH: 1250 }, { count: 1, rows: 2, splitH: 1250, openDir: 'right' }] }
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
    // S276: kontakty przy stanowisku pracy/narzedziach
    { dec: 'gniazdko-podwojne', x: -1850, z: -2984, y: 1050 },
    { dec: 'gniazdko-podwojne', x: 1500, z: -2984, y: 1050 },
    { dec: 'gniazdko-podwojne', x: -2484, z: -2500, y: 1050, ry: 90 },
    { dec: 'gniazdko-podwojne', x: 2484, z: -1500, y: 1050, ry: -90 },
    { dec: 'przelacznik', x: 1800, z: 2984, y: 1050, ry: 180 }
  ],
  'Poddasze': [
    // szafa przesuwna z kreatora mebla (2 piony, pełna wysokość sufitu):
    // lewy — podwójny drążek (góra: koszule, dół: spodnie) + półka; prawy — 3 szuflady u dołu + 4 półki
    {
      // szafa przesuwna dosunięta lewym bokiem do ściany (x = -1980), pod tylną ścianą frontową
      // S255: otwarte skrzydło od strony szuflad — szuflady widać wewnątrz szafy (za frontem), a nie na skrzydle
      kind: 'mebel-generyczny', x: -1455, z: 1430, ry: 180, openDoors: [0, 1],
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
    // S276: kinkiety na scianie zamiast lampek stojacych na szafkach nocnych
    { dec: 'kinkiet', x: -900, z: -1665, y: 1250 },
    { dec: 'kinkiet', x: 1150, z: -1665, y: 1250 },
    { dec: 'lampa-sufitowa', x: -400, z: -400 },
    // S315: kontakt + wlacznik kinkietu w jednej ramce przy kazdej szafce nocnej (20261225-203322-0dfa:
    // "kontakty po obu stronach lozka, z wlacznikami do swiatelek") — symetrycznie po obu stronach lozka (bed x=125)
    { dec: 'ramka-gniazdo-wlacznik', x: -900, z: -1734, y: 760 },
    // S373 (uwaga 20261227-075243-2dd4): po stronie lozka (prawej) pstryczek blizej lozka, kontakt dalej
    { dec: 'ramka-gniazdo-wlacznik', x: 1150, z: -1734, y: 760, flipX: true },
    { dec: 'gniazdko', x: -1984, z: 0, y: 300, ry: 90 },
    { dec: 'przelacznik', x: 700, z: 1734, y: 1050, ry: 180 }
  ],
  'Poddasze — szafa pod skos': [
    // szafa przesuwna 3-skrzydłowa zabudowana pod skosem łamanym: 2 skrzydła prostokątne do płaskiego sufitu,
    // 1 skrzydło (od niskiej ściany) ścięte po linii skosu (dochodzi do skosu).
    // S374 (uwaga 20261227-075509-66cf): szafa na całą szerokość ściany (4 skrzydła, 4 piony; prawy niski pod skosem)
    { kind: 'szafa-przesuwna', x: 0, z: -1790, ry: 0, material: 'm-whitegloss18', overrides: {
      width: 3960, height: 2488, depth: 600, thickness: 18, doors: 4, slideSystem: 'sevroll-frame-line',
      interior: ['hanging', 'shelves', 'hanging', 'shelves'], hangers: 10, shelfCount: 0, builtIn: true, trackShelf: true,
      interiorModules: [
        [{ type: 'rail', height: 1050 }, { type: 'shelf' }, { type: 'shelf' }],
        [{ type: 'drawer', count: 3, height: 450 }, { type: 'shelf' }, { type: 'shelf' }, { type: 'shelf' }],
        [{ type: 'rail', height: 900 }, { type: 'shelf' }, { type: 'shelf' }],
        [{ type: 'shelf' }, { type: 'shelf' }]
      ],
      slopedTop: { low: 910, high: 2488, side: 'right', cutDoors: 1 }
    } },
    // S291: lozko z szafkami przesuniete 250 mm w glab (z 500->250) — skrzydlo drzwi frontowych (z 1200..2100)
    // otwiera sie swobodnie; wczesniej stopa lozka (z do 1300) blokowala je w rzucie
    { kind: 'lozko', x: -980, z: 250, ry: -90, material: 'm-oak-natural18' },
    { kind: 'nocna', x: -1780, z: -800, ry: -90, material: 'm-oak-natural18' },
    { kind: 'nocna', x: -1780, z: 1300, ry: -90, material: 'm-oak-natural18' },
    { dec: 'dywan-oliwka', x: -350, z: 250 }, // S438: tkany dywan oliwkowy
    // S374 (uwaga 20261227-075540-b53d): duża monstera w wolnym narożniku pod oknami dachowymi
    { dec: 'monstera-srednia', x: 1350, z: 1450 },
    // S276: kinkiety na scianie (zamiast lampek stojacych) + inny zyrandol
    { dec: 'kinkiet', x: -1915, z: -800, y: 1250, ry: 90 },
    { dec: 'kinkiet', x: -1915, z: 1300, y: 1250, ry: 90 },
    { dec: 'zyrandol', x: -1200, z: 200 },
    // S291: kontakty nad szafkami nocnymi (y 560 — jak w Sypialni, wczesniej 300 za szafkami) + przyciski scienne lampek
    // S374 (uwaga 20261227-075523-7695): gniazdo i włącznik kinkietu w jednej ramce na jednym poziomie
    { dec: 'ramka-gniazdo-wlacznik', x: -1984, z: -800, y: 760, ry: 90 },
    { dec: 'ramka-gniazdo-wlacznik', x: -1984, z: 1300, y: 760, ry: 90 },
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
    { dec: 'mikrofalowka', x: 900, z: -1420, y: 859 },
    // S720: talerze i miska z oliwkami rozsunięte na stole (wcześniej nachodziły na siebie), kubek i gałąź też bez kolizji
    { dec: 'galaz-oliwna', x: 800, z: 900, y: 750 },
    { dec: 'kubek', x: 1420, z: 1120, y: 750, ry: 30 },
    { dec: 'talerze', x: 1480, z: 880, y: 750 },
    { dec: 'stojak-noze', x: 530, z: -1440, y: 859, ry: 180 },
    // S299 f2: mikser planetarny na blacie (między gniazdem blatowym a mikrofalówką)
    // S313: toster zdjęty z blatu — odciążenie ekspozycji (uwaga: „za dużo rzeczy na półce”)
    { dec: 'mikser', x: -700, z: -1430, y: 859 },
    // S645: żaluzje na prawej ścianie, dopasowane do okna (wys. 1200: 1000–2200, szer. 1240 = okno + 2×20 mm, przy ścianie 10 mm).
    { dec: 'zaluzje', x: 1940, z: 0, y: 1000, ry: -90, w: 1240, h: 1200, d: 60 },
    { dec: 'obraz', x: -1912, z: 900, y: 1500, ry: 90 },
    // S328: kalendarz ścienny na lewej ścianie (przed obrazem i ciągiem kuchennym)
    { dec: 'obraz', x: -1974, z: -100, y: 1050, ry: 90, w: 420, h: 600 },
    // S230: lodowka jest teraz obudowa do zabudowy w ciagu (k-ex-fridge, x 1170..1770) - samotna deko-lodowka usunieta;
    // S244e: gniazdka nad blatem ułożone sensownie — 1 pod okapem (lewo od mikrofali), 1 podwójne między oknem a mikrofalą,
    // 1 na lewej ścianie przy oknie (na lewo od okna); nic za mikrofalą, nic na oknie
    { dec: 'gniazdko', x: -120, z: -1734, y: 1100 },
    { dec: 'gniazdko-podwojne', x: 420, z: -1734, y: 1100 },
    { dec: 'gniazdko', x: -1984, z: -900, y: 1100, ry: 90 },
    { dec: 'gniazdo-blatowe', x: -950, z: -1400, y: 859 },
    { dec: 'gniazdko', x: -1984, z: 400, y: 300, ry: 90 },
    { dec: 'przelacznik', x: -350, z: 1734, y: 1050, ry: 180 },
    // S303: żyrandol w stylu IKEA (papierowa kula) zamiast lampy sufitowej - uwaga 20261225-175800-10cf
    { dec: 'zyrandol-papierowy', x: 0, z: 0 },
    { dec: 'kot', x: -1100, z: 300, catWalk: true },
    { dec: 'miska-oliwki', x: 1180, z: 1210, y: 750, ry: 0 } // S720: miska z oliwkami z dala od talerzy (było x1320,z1040 — nachodziły)
  ],
  'Salon boho': [
    // ściana TV: pionowe lamele dębowe od podłogi do sufitu + panel TV z półką i LED
    { kind: 'lamele', x: -100, z: -2071, ry: 0, material: 'm-oak-natural18', overrides: { width: 2200, height: 2600, depth: 40, thickness: 30 } },
    { kind: 'panel-tv', x: -100, z: -1985, y: 620, ry: 0, material: 'm-walnut18', overrides: { width: 1800, height: 1200, depth: 240, shelf: true, led: true } },
    { dec: 'telewizor', x: -100, z: -1830, y: 950 },
    { kind: 'rtv', x: -100, z: -1800, ry: 0, material: 'm-walnut18', overrides: { width: 1600, legs: 80 } },
    { dec: 'ksiazki', x: -480, z: -1800, y: 530 }, // S421: stos w monochromie zamiast kolorowej książki
    { dec: 'ksiazki', x: 180, z: -1810, y: 530 },
    // regał na lewej ścianie (między tylnym narożnikiem a oknem)
    { kind: 'regal', x: -2230, z: -1660, ry: -90, material: 'm-walnut18' },
    { dec: 'ksiazki', x: -2200, z: -1880, y: 927, ry: -90 },
    { dec: 'ksiazki', x: -2200, z: -1440, y: 1377, ry: -90 },
    // komoda na lewej ścianie (przed oknem), z obrazami nad nią
    { kind: 'komoda', x: -2170, z: 1430, ry: -90, material: 'm-oak-natural18', overrides: { width: 1300, height: 760, depth: 420, legs: 80, topOverlap: 'top' } },
    { dec: 'lampka', x: -2150, z: 1000, y: 840 },
    { dec: 'galaz-oliwna', x: -2150, z: 1500, y: 840 },
    { dec: 'ksiazki', x: -2150, z: 1840, y: 840 },
    { dec: 'obraz', x: -2377, z: 1250, y: 1680, ry: 90, w: 520, h: 560, art: 'abstract', frame: 'wood' },
    // S328: plakat wystawowy na ścianie frontowej (nad sofą)
    { dec: 'obraz-botanika', x: -500, z: 2074, y: 1150, ry: 180, w: 440, h: 616 },
    { dec: 'obraz-botanika', x: -2377, z: 1750, y: 1760, ry: 90, w: 400, h: 420, art: 'botanical', frame: 'black' },
    // strefa wypoczynkowa: kanapa naprzeciw TV, dywan, stolik kawowy, fotel
    { dec: 'sofa-2', x: 50, z: 1200, ry: 180 },
    { dec: 'poduszki', x: -250, z: 1150, y: 485, ry: 180 },
    { dec: 'poduszki', x: 350, z: 1150, y: 485, ry: 180 },
    { dec: 'dywan', x: 50, z: 350, w: 2000 },
    { kind: 'stol', x: 50, z: 0, ry: 0, material: 'm-walnut18', overrides: { width: 900, height: 420, depth: 500 } },
    { dec: 'galaz-oliwna', x: -120, z: 0, y: 420 },
    { dec: 'ksiazki', x: 260, z: 0, y: 420 },
    { dec: 'fotel', x: 1600, z: -300, ry: -135 },
    // S299 f2: krzesło rattanowe przy prawej ścianie (boho, z dala od fotela i monstery)
    { dec: 'krzeslo-rattan', x: 1980, z: 640, ry: -70 },
    // rośliny (GLB): duża w prawym tylnym narożniku, średnia przy oknie, mała przy regale
    { dec: 'monstera-srednia', x: 1800, z: -1500 },
    { dec: 'monstera-srednia', x: 1850, z: 1500 },
    { dec: 'galaz-oliwna', x: -1750, z: -600 },
    { dec: 'kot', x: 920, z: 160, ry: -60, catWalk: true },
    { dec: 'lampa-wiszaca', x: 50, z: 0 },
    { dec: 'lampa-sufitowa', x: 1300, z: 1300 },
    { dec: 'zaslony', x: -2310, z: -210, y: 0, ry: 90, w: 1600, h: 2460, color: 'terracotta' },
    { dec: 'zaluzje', x: 2357, z: 840, y: 1400, ry: -90, w: 1600 },
    { dec: 'gniazdko-podwojne', x: -1300, z: -2084, y: 300 },
    { dec: 'gniazdko-podwojne', x: 1140, z: -2084, y: 300 },
    { dec: 'gniazdko', x: -2384, z: 680, y: 300, ry: 90 },
    { dec: 'gniazdko', x: 2384, z: 1750, y: 300, ry: -90 },
    { dec: 'przelacznik', x: 300, z: 2084, y: 1050, ry: 180 }
  ],
  'Sypialnia hotelowa': [
    // łóżko z pojemnikiem (2 szuflady z przodu + podnoszony stelaż) na środku ściany tylnej
    // S374 (uwaga 20261227-075657-60d0): w łóżku hotelowym bez szuflad — pełny bok zamyka skrzynię
    { kind: 'lozko-pojemnik', x: 0, z: -1080, ry: 0, material: 'm-walnut18', overrides: { width: 1800, depth: 2000, height: 420, headboardHeight: 1200, legs: 60, drawers: 0 } },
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
        width: 2200, height: 2600, depth: 620, materialId: 'm-walnut18', leaves: 3, hangers: 6, mirrorLeaf: 2, // S374: wspólny orzech z resztą mebli (uwaga 20261227-075718-0f60)
        plinth: { enabled: true, height: 80, type: 'board' },
        sections: [
          { width: 712, modules: [_sp(240), _sh(), _rod(), _sp(620), _sh(), _drw(170), _drw(170)] },
          { width: 712, modules: [_sp(220), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(260), _car(2, 360)] },
          { width: 704, modules: [_sp(220), _sh(), _rod(), _sp(600), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(300), _sh(), _sp(260), _car(2, 360)] }
        ]
      })
    },
    // S289: sejf w otwartym pionie szafy (półka nad szufladami, y=456) — uwaga 20261225-160057-d5bd
    { dec: 'sejf', x: -2090, z: 276, y: 456, ry: 90 },
    // S314: komoda przeniesiona z lewej ściany na ścianę frontową, tuż po prawej stronie drzwi
    // (na miejscu mebla wejściowego) — uwaga 20261225-203214-a962; dekoracje i obraz jadą z komodą
    { kind: 'komoda', x: -110, z: 1870, ry: 180, material: 'm-walnut18', overrides: { width: 1000, height: 760, depth: 420, legs: 80, topOverlap: 'top' } },
    { dec: 'lampka', x: -460, z: 1860, y: 840 },
    { dec: 'galaz-oliwna', x: -110, z: 1860, y: 840 },
    // S374 (uwaga 20261227-075831-9a07): oferta hotelowa zamiast książek na komodzie
    { dec: 'oferta-hotelowa', x: 240, z: 1860, y: 840, ry: -8 },
    { dec: 'obraz-botanika', x: -110, z: 2077, y: 1620, ry: 180, w: 480, h: 520, art: 'botanical', frame: 'wood' },
    // S289: biurko z krzesłem i telewizor na ścianie frontowej — uwaga 20261225-160115-4ac1
    // S314: cały zestaw przesunięty o 220 mm w prawo (x=900→1120), żeby zmieścić komodę przy drzwiach
    { kind: 'biurko', x: 1120, z: 1780, ry: 180, material: 'm-walnut18', overrides: { width: 1400, height: 750, depth: 600 } },
    { kind: 'krzeslo', x: 1120, z: 1350, ry: 0, material: 'm-walnut18' },
    { dec: 'telewizor', x: 1120, z: 1980, y: 1000, ry: 180, tvStandby: true }, // S519: w hotelu nocą TV wyłączony (ciemny ekran, bez emisji i światła)
    // S289: mebel wejściowy — haczyki, siedzisko z poduszką, szafka na buty — uwaga 20261225-160153-0ac5
    // S308: stał na prawej ścianie (2050, 1750) daleko od wejścia; uwaga 20261225-191745-3c6a → tuż obok drzwi,
    // po ich prawej stronie przy ścianie frontowej (bez blokowania otworu, skrzydła i przejścia)
    // S314: zamiana miejscami z komodą — mebel wejściowy stoi na lewej ścianie (dawna komoda, przed szafą)
    // S374 (uwaga 20261227-075757-db41): szafka na całą szerokość wnęki (od szafy do ściany frontowej), w orzechu
    { kind: 'szafka-przedpokoj', x: -2050, z: 1370, ry: -90, material: 'm-walnut18', overrides: { width: 1420, height: 2100, depth: 460, hookRail: true, doors: 2 } },
    // S289: monstera przesunięta (było 1250, 1300) — przed biurkiem/wejściem wg uwag 25.12
    { dec: 'monstera-srednia', x: 1600, z: 800 },
    // S299: fikus (guma) w prawym tylnym narożniku (między szafką nocną a ścianą/zasłoną) + storczyk na biurku
    { dec: 'monstera-srednia', x: 1820, z: -1450 },
    { dec: 'galaz-oliwna', x: 640, z: 1780, y: 750, ry: 180 },
    // S299 f2: suszarka do włosów na biurku (prawy koniec blatu, z dala od storczyka)
    // S374 (uwaga 20261227-075831-9a07): pilot do TV zamiast suszarki na biurku
    { dec: 'pilot', x: 1480, z: 1730, y: 750, ry: 25 },
    { dec: 'plafon', x: 0, z: -250 },
    { dec: 'lampa-sufitowa', x: 0, z: 1500 },
    { dec: 'zaslony', x: 2210, z: 0, y: 0, ry: -90, w: 2400, h: 2560, color: 'navy' },
    { dec: 'gniazdko-podwojne', x: -1130, z: -2084, y: 620 },
    { dec: 'gniazdko-podwojne', x: 1130, z: -2084, y: 620 },
    { dec: 'gniazdko', x: -110, z: 2084, y: 1000, ry: 180 },
    { dec: 'gniazdko', x: 2284, z: -1500, y: 300, ry: -90 },
    { dec: 'gniazdko', x: 1220, z: 2084, y: 300, ry: 180 },
    // S308: przełącznik zdjęty z prawej strony drzwi (był pod szafką wejściową) — po lewej stronie ościeżnicy
    // S374: przełącznik bliżej ościeżnicy — szersza szafka dochodzi do ściany frontowej
    { dec: 'przelacznik', x: -1740, z: 2084, y: 1050, ry: 180 }
  ],
  'Kuchnia z wyspą': [
    // ciąg kuchenny budowany kreatorem 2D (zielone korpusy, dębowy blat, szafki górne do sufitu)
    { kitchenRun: true },
    // S198: wyspa BEZ zlewu — zlew został tylko na ścianie (ciąg kuchenny); blat pełny, bez wycięcia
    { kind: 'szafka-kuchenna', x: -400, z: -420, ry: 0, material: 'm-green18', overrides: { width: 800, height: 720, depth: 560, doors: 2, shelfCount: 2 } },
    { kind: 'szuflady-kuchnia', x: 400, z: -420, ry: 0, material: 'm-green18', overrides: { width: 800, height: 720, depth: 560, drawers: 3 } },
    { kind: 'blat', x: 0, z: -250, ry: 0, material: 'm-oak-natural18', overrides: { width: 2000, height: 840, depth: 900, thickness: 38 } },
    // S258: przy wyspie HOKERY barowe (inny model niż krzesła przy stole): tapicerowane siedzisko, metalowe nogi, podnóżek, niskie oparcie
    { dec: 'hoker', x: -350, z: 500, ry: 180 },
    { dec: 'hoker', x: 300, z: 500, ry: 180 },
    // S299 f2: drewniany stołek barowy przy wyspie (obok hokerów)
    { dec: 'stolek-barkowy', x: 700, z: 520, ry: 180 },
    // S409: talerze zdjęte z deski do krojenia (leżały na niej) — wolne pole na wyspie obok airfryera
    { dec: 'talerze', x: 560, z: 40, y: 859 },
    // deska do krojenia z chlebem na wyspie (nowe modele GLB)
    { dec: 'deska-do-krojenia', x: 80, z: -180, y: 859, ry: 0 },
    { dec: 'chleb', x: 80, z: -180, y: 893 },
    { dec: 'galaz-oliwna', x: 720, z: -300, y: 859 },
    // S258: drugi wazon przeniesiony z blatu ciągu na lewą stronę wyspy (zwolnił blat pod ekspresy)
    { dec: 'galaz-oliwna', x: -700, z: -300, y: 859 },
    { dec: 'stojak-noze', x: 900, z: -520, y: 859, ry: 180 },
    // S299 f2: robot kuchenny (lewa strona wyspy) i airfryer (prawy przód wyspy, wolne pole przy krawędzi)
    // S409: zamiast robota kuchennego (czytał się jak garnek na czarnej płycie) — garnek 24 cm z pokrywką
    { dec: 'garnek', x: -350, z: -340, y: 859, ry: 0 },
    { dec: 'airfryer', x: 840, z: 0, y: 859, ry: 180 },
    // S299 f2: dzbanek ceramiczny na wyspie (wolne pole przy środku blatu)
    { dec: 'dzbanek', x: 500, z: -500, y: 859, ry: 200 },
    // S328: karta dań (menu) na wyspie kuchennej
    { dec: 'menu-kawiarnia', x: -600, z: 70, y: 859, ry: 15, w: 150, h: 205, d: 90 },
    // jadalnia: stół 1500×800 z 4 krzesłami i bieżnikiem
    { kind: 'stol', x: 1800, z: 1150, ry: 0, material: 'm-oak-natural18', overrides: { width: 1500, height: 750, depth: 800 } },
    { kind: 'krzeslo', x: 1450, z: 570, ry: 0, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 2150, z: 570, ry: 0, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 1450, z: 1730, ry: 180, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 2150, z: 1730, ry: 180, material: 'm-walnut18' },
    { dec: 'bieznik', x: 1800, z: 1150, y: 750, w: 1100, d: 420 },
    { dec: 'galaz-oliwna', x: 1800, z: 1150, y: 758 },
    { dec: 'talerze', x: 1520, z: 1150, y: 758 },
    // kredens na lewej ścianie przy wejściu, z obrazami
    { kind: 'komoda', x: -2470, z: 1200, ry: -90, material: 'm-oak-natural18', overrides: { width: 1400, height: 780, depth: 420, legs: 80, topOverlap: 'top' } },
    { dec: 'lampka', x: -2460, z: 700, y: 860 },
    { dec: 'galaz-oliwna', x: -2460, z: 1250, y: 860 },
    { dec: 'ksiazki', x: -2460, z: 1600, y: 860 },
    { dec: 'obraz-botanika', x: -2677, z: 980, y: 1650, ry: 90, w: 520, h: 560, art: 'botanical', frame: 'wood' },
    { dec: 'obraz', x: -2677, z: 1500, y: 1740, ry: 90, w: 400, h: 420, art: 'abstract', frame: 'black' },
    // S258: lodówka jest teraz zabudowana w ciągu (kw-fridge) — samotna deko-lodówka przy kredensie usunięta
    // dekoracje na blacie ciągu kuchennego (S180: wszystkie na blacie — bez płyty indukcyjnej i poza końcem blatu)
    // ciąg: słupek 450 | lodówka 600 | zlew 600 | szuflady 600 | piekarnik+płyta 600 | cargo 300 (x -2680..470); płyta ok. x -410..150
    { dec: 'czajnik', x: -560, z: -1985, y: 859 },
    // ekspres do kawy (szafka szuflad) i ekspres przelewowy (cargo) — na blacie, z dala od płyty indukcyjnej
    { dec: 'ekspres-do-kawy', x: -850, z: -1995, y: 859 },
    { dec: 'ekspres-przelewowy', x: 320, z: -1995, y: 859 },
    { dec: 'monstera-srednia', x: 2180, z: -1450 },
    // S299: skrzydłokwiat w lewym tylnym narożniku (wolny pas między końcem ciągu kuchennego a kredensem)
    // S409: przesunięty z x=-2250,z=-1250 przed słupkiem (blokował skrzydło drzwi wysokiej szafki)
    { dec: 'galaz-oliwna', x: -2330, z: -1000 },
    // S299: palma areka po lewej stronie wyspy (między skrzydłokwiatem a kredensem; wolny pas x -2610..-1590, z -560..460)
    { dec: 'monstera-srednia', x: -2100, z: -50 },
    { dec: 'lampa-wiszaca', x: 0, z: -250 },
    { dec: 'lampa-wiszaca', x: 1800, z: 1150 },
    { dec: 'plafon', x: -1700, z: 1200 },
    { dec: 'roleta', x: 1404, z: -2157, y: 1400, w: 1600 },
    { dec: 'zaluzje', x: 2657, z: 660, y: 1400, ry: -90, w: 1500 },
    { dec: 'gniazdko-podwojne', x: -630, z: -2184, y: 1100 },
    // S198: dodatkowe gniazdka nad blatem — przy zlewie i przy ekspresie (S258: poza obudową lodówki i poza płytą)
    { dec: 'gniazdko-podwojne', x: -950, z: -2184, y: 1100 },
    { dec: 'gniazdko-podwojne', x: 370, z: -2184, y: 1100 },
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
    // S432: drugi obraz na prawej ścianie (pusta ściana w niemowlaku)
    { dec: 'obraz-botanika', x: 1576, z: -500, y: 1450, ry: -90, w: 420, h: 520, art: 'botanical', frame: 'wood' },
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
    // strefa wanny przy tylnej ścianie: wolnostojąca wanna, pas trawertynu do sufitu (bez mozaiki — S432)
    // S285 (uwaga 154044-e5f2): kosz na pranie usunięty (nie pasował obok wanny/prysznicu)
    { dec: 'wanna', x: -520, z: -1665, ry: 0 },
    // strefa umywalki na lewej ścianie: szafka pod umywalkę (2 szuflady z wycięciem), zlew, duże lustro
    { kind: 'szafka-pod-umywalke', x: -1520, z: -350, y: 480, ry: -90, material: 'm-whitegloss18', overrides: { width: 1000, height: 520, depth: 500 } },
    { dec: 'zlew', x: -1520, z: -350, y: 1000, ry: 90, w: 600 },
    { dec: 'lustro', x: -1768, z: -350, y: 1120, ry: 90, w: 900, h: 1000 },
    { dec: 'kosmetyki', x: -1600, z: -755, y: 1000, ry: 90, w: 190, d: 105 },
    // S374 (uwaga 20261227-075429-dddf): mniejszy bukiet — wazon nie zasłania lustra
    { dec: 'galaz-oliwna', x: -1610, z: 50, y: 1000, ry: 90, h: 300 },
    // kabina prysznicowa w prawym tylnym narożniku
    { dec: 'prysznic', x: 1330, z: -1630, ry: 0 },
    // S255: ręczniki po prawej stronie, bliżej kabiny (wieszak tuż przed kabiną, na prawej ścianie)
    { dec: 'wieszak-reczniki', x: 1725, z: -900, y: 1050, ry: -90, w: 450 },
    // WC, szczotka, kosz i drugi wieszak na ręczniki na prawej ścianie
    { dec: 'wc', x: 1450, z: -350, ry: -90 },
    { dec: 'szczotka-wc', x: 1500, z: 45 },
    { dec: 'kosz-na-smieci', x: 1480, z: -770 },
    { dec: 'wieszak-reczniki', x: 1725, z: 380, y: 1050, ry: -90, w: 600 },
    { dec: 'uchwyt-scienny', x: 615, z: -2072, y: 1500, ry: 0, w: 450 },
    // szafka wisząca na ręczniki przy wejściu (lewa ściana, przy ścianie frontowej)
    // S276: caly slupek zamiast pojedynczej szafeczki wiszacej przy wejsciu
    // S285 (154016-dc0b): dosuniety do sciany frontowej (z 1580 → 1770; bok przy licu 2080 z 10 mm luzem)
    // S285 (154005-b2c2): kolejnosc odwrocona — szuflady u dolu (drawersBottom), skrzydla u gory
    { kind: 'slupek', x: -1620, z: 1770, ry: -90, material: 'm-whitegloss18', overrides: { width: 600, height: 2100, depth: 320, doors: 2, shelfCount: 4, drawersBottom: true } },
    // S285 (uwaga 154102-7a97): wieszak z recznikami przy umywalce (lewa sciana, miedzy szafka pod umywalka a slupkiem)
    { dec: 'wieszak-reczniki', x: -1725, z: 400, y: 1050, ry: 90, w: 450 },
    // rośliny i akcenty: monstera pod oknem, dywaniki, obraz, roleta
    { dec: 'monstera-srednia', x: 1450, z: 1280, ry: 0 },
    { dec: 'dywanik', x: -520, z: -1070, w: 1100, d: 550 },
    { dec: 'obraz-botanika', x: -1759, z: 1000, y: 1350, ry: 90, w: 500, h: 620, art: 'botanical', frame: 'gold' },
    { dec: 'roleta', x: 1757, z: 1260, y: 1400, ry: -90, w: 950 },
    // oświetlenie: plafony + lampa wisząca nad strefą wanny
    { dec: 'plafon', x: -1300, z: -350 },
    { dec: 'plafon', x: 650, z: 550 },
    { dec: 'lampa-wiszaca', x: -520, z: -1080 },
    // elektryka (S285 154044-e5f2: gniazdka przy wannie/prysznicy usunięte — zostaje tylko przelacznik przy wejsciu)
    { dec: 'przelacznik', x: 650, z: 2074, y: 1050, ry: 180 },
    { dec: 'dozownik-ecru', x: -1420, z: -660, y: 1000, ry: 0 }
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
    // S276: drzwi wejsciowe na srodku sciany + waskie wysokie okno obok do podgladu kto wchodzi
    { type: 'door', wall: 'front', pos: 0.5 },
    // S286: okno-witraż 300×2000 od podłogi (jak drzwi: h 2000, parapet 0), stałe (fixed) z ciemną stalową ramą — spójne z drzwiami
    { type: 'window', wall: 'front', pos: 0.84, w: 300, h: 2000, sill: 0, winType: 'fixed', winFrame: 'steel' },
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
    // S667: okno wróciło na tylną ścianę (pos 0.2675, 1200 mm — nad blatem, poza górnymi szafkami 1670..3130; zero konfliktów). Prawe okno (S645) zostaje.
    { type: 'window', wall: 'back', pos: 0.2675, w: 1200 },
    { type: 'window', wall: 'right', pos: 0.5, w: 1200 }
  ],
  'Pralnia': [
    { type: 'door', wall: 'front', pos: 0.35 },
    { type: 'window', wall: 'right', pos: 0.90, w: 440 }
  ],
  'Pokój nastolatka': [
    { type: 'door', wall: 'front', pos: 0.25 },
    // S198: okno jednoskrzydłowe (uchylne) w pokoju nastolatka
    { type: 'window', wall: 'back', pos: 0.55, w: 800, winType: 'single' }
  ],
  'Salon — wariant 2': [
    { type: 'door', wall: 'front', pos: 0.85 },
    { type: 'window', wall: 'left', pos: 0.3 },
    { type: 'window', wall: 'right', pos: 0.7 }
  ],
  'Salon boho': [
    { type: 'door', wall: 'front', pos: 0.22 },
    // S255: oba okna jednolicie — dwudzielne (double), 1600 x 1200, sill 1000
    { type: 'window', wall: 'left', pos: 0.45, w: 1600, winType: 'double' },
    { type: 'window', wall: 'right', pos: 0.7, w: 1600, winType: 'double' }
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
// Otwory w ścianach zewnętrznych (S665 — realia bloku: typowe okna 600/1100/1300/1400 zamiast 700/1200/1400/1600):
// wejście (x=-400), okno łazienki (x=-2800, w=600), okno kuchni (x=2340, w=1100),
// okno sypialni (lewa ściana, z=-1160, w=1300), okno pokoju dziennego (tylna ściana, x=2886, w=1400).
export const MIESZKANIE_OPENINGS = [
  { type: 'door', wall: 'front', pos: 0.4487, w: 900 },
  { type: 'window', wall: 'front', pos: 0.141, w: 600 },
  { type: 'window', wall: 'front', pos: 0.8, w: 1100 },
  { type: 'window', wall: 'left', pos: 0.3, w: 1300 },
  { type: 'window', wall: 'back', pos: 0.87, w: 1400 }
];
// Drzwi wewnętrzne (skrzydła w otworach ścian działowych). Kuchnia jest otwarta — bez drzwi.
// S318: skrzydlo 780 mm w otworze 800 mm (2x10 mm luzu na oscieznicy) — skrzydlo rowne otworowi
// blokowalo sie o oscieznice przy obrocie (limit 1 deg).
export const MIESZKANIE_DOORS = [
  { x: -1050, z: 500, w: 780, ry: Math.PI },   // przedpokój → sypialnia (skrzydło otwiera się do sypialni)
  { x: 400, z: 500, w: 780, ry: Math.PI, hingeSide: 'right' }, // S460: przedpokój → pokój dzienny — skrzydło otwiera się do pokoju (zawias x=10)
  { x: -1700, z: 2100, w: 780, ry: -Math.PI / 2 } // S460: przedpokój → łazienka — skrzydło otwiera się do łazienki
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
  // S255: umywalka przeniesiona z prawego narożnika ściany frontowej (zachodziła na drzwi) na lewą ścianę;
  // pralka pod oknem na ścianie frontowej (sill 1000 > 850), lustro i szafka nad umywalką na lewej ścianie
  {
    kind: 'mebel-generyczny', x: -3600, z: 2450, ry: -90,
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
  { dec: 'zlew', x: -3600, z: 2450, y: 850, ry: 90 },
  { kind: 'szafka-lustro', x: -3755, z: 2450, y: 1150, ry: -90, material: 'm-whitegloss18', overrides: { width: 600, height: 700, depth: 170, doors: 2, shelfCount: 1 } },
  { dec: 'prysznic', x: -2210, z: 1010, ry: 0 },
  { dec: 'wc', x: -3515, z: 1450, ry: 90 },
  { dec: 'szczotka-wc', x: -3040, z: 1720 },
  // kosz na śmieci obok WC (między WC a prysznicem), kosz na pranie obok pralki (nie zastawia wejścia)
  { dec: 'kosz-na-smieci', x: -2840, z: 1420 }, // S609: poza strefą otwarcia drzwi pralki i poza prysznicem
  // S609 (uwaga 29.12 10:30 „jak otworzyć pralkę jak tak stoi ubikacja?"): pralka obrócona frontem do wnętrza (+X),
  // drzwi otwierają się w wolną strefę 540×500 mm przed nią (WC z boku, nie przed drzwiami); kosz przeniesiony pod okno.
  { dec: 'pralka', x: -3540, z: 860, ry: 90 },
  { dec: 'kosz-na-pranie', x: -2960, z: 2560, ry: 0 },
  { dec: 'roleta', x: -2800, z: 2795, y: 1400, ry: 180, w: 680 },
  // S255: wieszaki na ręczniki przy umywalce (lewa ściana) i przy kabinie (ściana tylna, tuż obok prysznica)
  { dec: 'wieszak-reczniki', x: -3785, z: 1900, y: 1050, ry: 90, w: 450 },
  { dec: 'wieszak-reczniki', x: -2950, z: 620, y: 1050, w: 450 },
  { dec: 'gniazdko-podwojne', x: -2120, z: 2834, y: 1900, ry: 180 },
  { dec: 'gniazdko', x: -3834, z: 2050, y: 300, ry: 90 },
  { dec: 'przelacznik', x: -1766, z: 1500, y: 1050, ry: -90 },
  { dec: 'lampa-sufitowa', x: -2800, z: 1700 },

  // ── Pokój dzienny z otwartą kuchnią (x -340..3840, z -2840..440) ──
  // część dzienna
  // S198: meble salonu w ciemnym wenge (inny kolor drewna niż poprzedni orzech)
  // S317: szafka RTV — korpus wenge (spójny z resztą salonu), ale gładki blat nakrywający boki i gładkie fronty
  // z jednolitego grafitu (bez struktury drewna); nóżki 80 mm jak w Salonie. Telewizor ma news na ekranie (tvNews).
  { kind: 'rtv', x: -126, z: -1400, ry: -90, material: 'm-grafit18', overrides: { legs: 80, topOverlap: 'top' } }, // S523: jednolity grafit (korpus+blat+fronty) — koniec z mieszaniem wenge z grafikiem
  { dec: 'telewizor-75', x: -250, z: -1400, y: 620, ry: 90, tvNews: true },
  { dec: 'sofa-3', x: 3355, z: -1300, ry: -90 },
  { dec: 'dywan', x: 2100, z: -1300 },
  { kind: 'regal', x: 1300, z: -2690, ry: 0, material: 'm-wenge18' },
  { kind: 'komoda', x: 300, z: -2630, ry: 0, material: 'm-wenge18' },
  { dec: 'lampka', x: 500, z: -2630, y: 800 },
  { dec: 'lampa-sufitowa', x: 1500, z: -1200 },
  { dec: 'lampa-sufitowa', x: 2700, z: 1900 },
  { dec: 'roleta', x: 2886, z: -2797, y: 1400, w: 1500 },
  { dec: 'gniazdko-podwojne', x: 900, z: -2834, y: 300 },
  { dec: 'monstera-srednia', x: 2330, z: -2300 },
  // S198: obraz na prawej ścianie nad kanapą
  { dec: 'obraz', x: 3877, z: -1300, y: 1500, ry: -90, w: 560, h: 640, art: 'landscape', frame: 'wood' },
  // S328: plakat filmowy nad kanapą (prawa ściana) + plakat koncertowy na ścianie tylnej
  { dec: 'obraz', x: 3874, z: -500, y: 1250, ry: -90, w: 460, h: 644 },
  { dec: 'obraz-botanika', x: -60, z: -2874, y: 1250, ry: 0, w: 440, h: 616 },
  // mały stolik kawowy + fotele (część wypoczynkowa salonu)
  { kind: 'stol', x: 1500, z: -900, ry: 0, material: 'm-wenge18', overrides: { width: 800, height: 420, depth: 450 } },
  // S328: magazyn na stoliku kawowym
  { dec: 'magazyn', x: 1580, z: -930, y: 420, ry: 25, w: 210, h: 12, d: 280 },
  { dec: 'fotel', x: 1550, z: -2000, ry: 0, h: 700 },
  { dec: 'fotel', x: 1550, z: 50, ry: 180, h: 700 },
  { dec: 'gniazdko', x: -334, z: -1400, y: 300, ry: 90 },
  { dec: 'przelacznik', x: -100, z: 434, y: 1050, ry: 180 },
  // aneks kuchenny wzdłuż prawej ściany (x=3840), w części frontowej przy oknie — otwarty na pokój (bez ściany z=500 na x 900..3900)
  // S198: kuchnia w jasnym drewnie (Jesion Bielony) + blat Dąb Bielony — bez Sonomy
  { kind: 'szafka-cargo', x: 3610, z: 2740, ry: 90, material: 'm-ash-white18' },
  { kind: 'szafka-cargo-wysoka', x: 1110, z: 2610, ry: 180, material: 'm-ash-white18' }, // S460: w narożniku przy ścianie x=900, frontem do wnętrza (wysuw w wolną przestrzeń, nie w krzesła)
  { kind: 'szafka-kosz', x: 3610, z: 2290, ry: 90, material: 'm-ash-white18', overrides: { width: 600, height: 720, depth: 560, wasteConfig: '2x30' } }, // S460: szafka pod zlewem WYSUWANA z koszami (zamiast drzwi)
  { kind: 'szafka-pod-piekarnik', x: 3610, z: 1690, ry: 90, material: 'm-ash-white18' },
  { kind: 'szuflady-kuchnia', x: 3610, z: 1090, ry: 90, material: 'm-ash-white18' },
  // S609 (uwaga 29.12 10:31 „zlew wygląda źle"): osadzenie w wycięciu bez zmian (x=1500, front=120 → środek otworu = zlew 3610, 2290);
  // zlew zmieniony na ceramiczny biały — stalowy „bowl" w trybie Szybki (bez HDRI) wyglądał jak płaska płyta (ciemny metal bez odbić).
  { kind: 'blat', x: 3580, z: 1840, ry: 90, material: 'm-oak-white18', overrides: { width: 2100, height: 840, cutouts: [{ type: 'sink', w: 520, d: 440, r: 10, x: 1500, front: 120 }] } },
  // szafki górne (720 mm, od 1500 do 2220) — nad nimi szafka sufitowa 2×600×350×360 (2240–2590, 10 mm pod sufitem 2600)
  { kind: 'szafka-wiszaca', x: 3730, z: 2290, ry: 90, material: 'm-ash-white18', y: 1500, overrides: { width: 600, height: 720, depth: 320, shelfCount: 2 } }, // S460: plecami do ściany (x=3890), głębokość 320 jak inne pokoje
  { dec: 'zlew', x: 3610, z: 2290, y: 859, ry: -90, sinkType: 'ceramic', sinkColor: 'white' }, // S609: ceramiczny biały pod jasną kuchnią; misa widoczna w wycięciu
  { dec: 'kuchenka-indukcyjna', x: 3610, z: 1690, y: 859, ry: -90 },
  { dec: 'piekarnik', x: 3325, z: 1690, y: 225, ry: -90 },
  { kind: 'szafka-pod-okap', x: 3730, z: 1690, ry: 90, material: 'm-ash-white18', y: 1500, overrides: { width: 560, height: 1100, depth: 320, shelfCount: 2 } },
    { kind: 'szafka-wiszaca', x: 3730, z: 1090, ry: 90, material: 'm-ash-white18', y: 1500, overrides: { width: 600, height: 720, depth: 320, shelfCount: 2 } },
  // wąska szafka sufitowa nad ciągiem górnym (3 piony po 576 mm, po 1 półce; bez kolizji z oknem i okapem)
  // S421: szafka sufitowa tylko nad szafkami górnymi (dwa odcinki 600 mm); w środku słup okapu pełnej wysokości (1500–2600).
  ...[2290, 1090].map((cz) => ({
    kind: 'mebel-generyczny', x: 3730, z: cz, y: 2240, ry: 90,
    cabinet: _mkCabinet('wiszaca', {
      width: 600, height: 350, depth: 320, materialId: 'm-ash-white18',
      sections: [{ width: 576, modules: [_sp(), _sh(), _sp()] }],
      doors: { perSection: [{ count: 1, rows: 1, splitH: 0 }] }
    })
  })),
  { dec: 'lodowka', x: 3505, z: 430, ry: -90, hingeSide: 'left' },
  { dec: 'talerze', x: 2000, z: 2050, y: 750 },
  { dec: 'stojak-noze', x: 3640, z: 870, y: 859 },
  { dec: 'zaluzje', x: 2340, z: 2795, y: 1400, ry: 180, w: 1200 },
  // S286: większy stół (1400×750) + 4 wąskie krzesła (380×380), po dwa na dłuższym boku (uwaga 154455-46df);
  // stół przesunięty w bok (x 2100, z 1950), żeby krzesła nie zawadzały o wysoką szafkę cargo (x 960..1520, z 2360..2840)
  { kind: 'stol', x: 2100, z: 1950, ry: 0, material: 'm-oak-natural18', overrides: { width: 1400, depth: 750 } },
  // S328: gazeta na stole jadalnianym (obok kwiatka i talerzy)
  { dec: 'gazeta', x: 2550, z: 1950, y: 750, ry: -10, w: 420, h: 12, d: 297 },
  // S198: kwiatek na stole
  { dec: 'galaz-oliwna', x: 2100, z: 1950, y: 750 },
  { kind: 'krzeslo', x: 1750, z: 1345, ry: 0, material: 'm-oak-natural18', overrides: { width: 380, depth: 380 } },
  { kind: 'krzeslo', x: 2450, z: 1345, ry: 0, material: 'm-oak-natural18', overrides: { width: 380, depth: 380 } },
  { kind: 'krzeslo', x: 1750, z: 2555, ry: 180, material: 'm-oak-natural18', overrides: { width: 380, depth: 380 } },
  { kind: 'krzeslo', x: 2450, z: 2555, ry: 180, material: 'm-oak-natural18', overrides: { width: 380, depth: 380 } },
  { dec: 'gniazdko', x: 3834, z: 1900, y: 1200, ry: -90 },

  // ── Sypialnia (mniejsza; x -3840..-460, z -2840..440) ──
  { kind: 'lozko', x: -2150, z: -1880, ry: 0, material: 'm-oak-natural18' },
  // S286: małe szafki nocne z lampkami i gniazdkami po obu stronach łóżka (uwaga 154635-ff8a)
  { kind: 'nocna', x: -3175, z: -2640, ry: 0, material: 'm-oak-natural18' },
  { kind: 'nocna', x: -1125, z: -2640, ry: 0, material: 'm-oak-natural18' },
  { dec: 'lampka', x: -3175, z: -2640, y: 500 },
  { dec: 'lampka', x: -1125, z: -2640, y: 500 },
  { dec: 'gniazdko-podwojne', x: -3175, z: -2824, y: 560 },
  { dec: 'gniazdko-podwojne', x: -1125, z: -2824, y: 560 },
  // obraz nad łóżkiem na ścianie tylnej (lico ściany z=-2880 — jak obraz w „Pokoju nastolatka”)
  { dec: 'obraz', x: -2150, z: -2884, y: 1500 },
  // S328: tablica ogłoszeń w przedpokoju (ściana frontowa, między ścianą a drzwiami)
  { dec: 'tablica-ogloszen', x: -1250, z: 2874, y: 1100, ry: 180, w: 760, h: 570 },
  // szafa przesuwna z kreatora mebla (3 piony, 3 skrzydła): drążek + 2 szuflady oraz 3 półki + 2 kosze;
  // prawe skrzydło (3.) z lustrzaną taflą (mirrorLeaf: 3)
  {
    kind: 'mebel-generyczny', x: -3020, z: 130, ry: 180, openDoors: [1, 0, 0],
    cabinet: _mkCabinet('przesuwna', {
      width: 1640, height: 2400, depth: 620, materialId: 'm-whitegloss18', leaves: 3, hangers: 6, mirrorLeaf: 3,
      plinth: { enabled: true, height: 80, type: 'board' },
      sections: [
        { width: 520, modules: [_sp(320), _sh(), _sp(300), _sh(), _rod(), _sp()] },
        // S286: 4 szuflady (uwaga 154613-eec3: „tu by się przydały 4 szuflady”)
        { width: 520, modules: [_sp(240), _sh(), _sp(340), _sh(), _sp(), _sh(), _drw(170), _drw(170), _drw(170), _drw(170)] },
        { width: 516, modules: [_sp(), _sh(), _sp(), _sh(), _sp(), _sh(), _sp(), _car(2, 380)] }
      ]
    })
  },
  { dec: 'dywan', x: -2200, z: -1100 },
  { dec: 'roleta', x: -3797, z: -1160, y: 1400, ry: 90, w: 1500 },
  // S286: monstera między łóżkiem a szafą (z -550) — lewy narożnik przy łóżku zajął stolik nocny
  { dec: 'galaz-oliwna', x: -3520, z: -550 },
  { dec: 'lampa-sufitowa', x: -2200, z: -1300 },
  { dec: 'gniazdko-podwojne', x: -466, z: -2200, y: 560, ry: -90 },
  { dec: 'gniazdko', x: -466, z: -600, y: 300, ry: -90 },
  { dec: 'przelacznik', x: -520, z: 434, y: 1050, ry: 180 }
];
