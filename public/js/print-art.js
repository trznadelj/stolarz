// print-art.js — S328: proceduralne grafiki 2D do dekoracji (plakaty, gazeta, magazyn, kalendarz, menu, tablica ogłoszeń).
// Rysowane na canvasie 2D (bez plików zewnętrznych i bez prawdziwych marek), teksty PL/EN wg getLang().
// Determinystyczna losowość: seed = art (rodzaj#wariant), więc dekoracje różnią się, ale są stabilne między odświeżeniami.
import * as THREE from 'three';
import { getLang } from './i18n.js';
import { rng } from './canvas-utils.js';

export const PRINT_KINDS = ['poster-film', 'poster-concert', 'poster-exhibition', 'poster-type', 'newspaper', 'magazine', 'calendar', 'menu', 'hotel-offer', 'noticeboard'];
export const PRINT_VARIANTS = { 'poster-film': 3, 'poster-concert': 3, 'poster-exhibition': 3, 'poster-type': 3, newspaper: 3, magazine: 3, calendar: 3, menu: 2, 'hotel-offer': 2, noticeboard: 2 };
// Rozmiary kanw (px) — proporcje zgodne z wymiarami dekoracji (mm).
export const PRINT_PIXELS = {
  'poster-film': [1000, 1400], 'poster-concert': [1000, 1400], 'poster-exhibition': [1000, 1400], 'poster-type': [1000, 1400],
  newspaper: [1260, 891], magazine: [900, 1200], calendar: [840, 1200], menu: [600, 820], 'hotel-offer': [600, 820], noticeboard: [1200, 900]
};

const F = {
  sans: '"Segoe UI", Arial, Helvetica, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  display: '"Arial Black", Impact, "Segoe UI", sans-serif',
  impact: 'Impact, "Arial Black", sans-serif',
  mono: 'Consolas, "Courier New", monospace'
};

export function parsePrintArt(art) {
  const raw = String(art == null ? '' : art);
  const parts = raw.split(/[#:]/);
  const kind = PRINT_KINDS.indexOf(parts[0]) >= 0 ? parts[0] : 'poster-type';
  const n = PRINT_VARIANTS[kind] || 1;
  let v = parseInt(parts[1], 10);
  if (!Number.isFinite(v)) v = 0;
  v = ((v % n) + n) % n;
  return { kind, variant: v, key: kind + '#' + v };
}

export function printArtKind(art) { return parsePrintArt(art).kind; }

function rrect(ctx, x, y, w, h, r) {
  const rr = Math.min(Math.abs(r), Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
function fillRR(ctx, x, y, w, h, r, color) { rrect(ctx, x, y, w, h, r); ctx.fillStyle = color; ctx.fill(); }
function strokeRR(ctx, x, y, w, h, r, color, lw) { rrect(ctx, x, y, w, h, r); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke(); }
function circle(ctx, x, y, r, color) { ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); }
function ring(ctx, x, y, r, color, lw) { ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke(); }
function line(ctx, x1, y1, x2, y2, color, lw) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke(); }
function poly(ctx, pts, color) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fillStyle = color; ctx.fill(); }
function setFont(ctx, size, weight, family) { ctx.font = weight + ' ' + size + 'px ' + family; }
function txt(ctx, s, x, y, size, weight, family, color, align, baseline) {
  setFont(ctx, size, weight, family);
  ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.textBaseline = baseline || 'alphabetic';
  ctx.fillText(String(s), x, y);
}
function fitText(ctx, s, x, y, maxW, size, weight, family, color, align, baseline) {
  const str = String(s);
  let fs = size;
  for (let i = 0; i < 14; i++) {
    setFont(ctx, fs, weight, family);
    const m = ctx.measureText(str);
    if (m && m.width > maxW && m.width > 0) fs *= Math.max(0.72, maxW / m.width); else break;
  }
  setFont(ctx, fs, weight, family);
  ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.textBaseline = baseline || 'alphabetic';
  ctx.fillText(str, x, y);
  return fs;
}
function trackedWidth(ctx, s, track) {
  const chars = Array.from(String(s));
  let w = 0;
  for (const ch of chars) w += ctx.measureText(ch).width + track;
  return Math.max(0, w - track);
}
function fitTracked(ctx, s, x, y, maxW, size, weight, family, color, align, track) {
  let fs = size;
  const tr = track || 0;
  for (let i = 0; i < 10; i++) {
    setFont(ctx, fs, weight, family);
    if (trackedWidth(ctx, s, tr) > maxW) fs *= 0.94; else break;
  }
  setFont(ctx, fs, weight, family);
  const chars = Array.from(String(s));
  const w = trackedWidth(ctx, s, tr);
  let cx = align === 'center' ? x - w / 2 : (align === 'right' ? x - w : x);
  ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  for (const ch of chars) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + tr; }
  return w;
}
function wrapLines(ctx, text, maxW, size, weight, family) {
  setFont(ctx, size, weight, family);
  const words = String(text).split(/\s+/).filter(Boolean);
  const out = []; let cur = '';
  for (const wd of words) {
    const test = cur ? cur + ' ' + wd : wd;
    if (cur && ctx.measureText(test).width > maxW) { out.push(cur); cur = wd; } else cur = test;
  }
  if (cur) out.push(cur);
  return out;
}
function paragraph(ctx, text, x, y, maxW, size, lineH, weight, family, color, maxLines) {
  const lines = wrapLines(ctx, text, maxW, size, weight, family);
  setFont(ctx, size, weight, family);
  ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  let yy = y; let n = 0;
  for (const ln of lines) {
    if (maxLines && n >= maxLines) break;
    let s = ln;
    if (maxLines && n === maxLines - 1 && lines.length > maxLines) {
      while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
      s += '…';
    }
    ctx.fillText(s, x, yy); yy += lineH; n++;
  }
  return yy;
}
function grain(ctx, w, h, alpha, seed) {
  const r = rng(seed || 5);
  ctx.save();
  const n = Math.min(4200, Math.round((w * h) / 300));
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, s = 1.2 + r() * 2.2;
    ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,' + alpha + ')' : 'rgba(30,20,10,' + alpha + ')';
    ctx.fillRect(x, y, s, s);
  }
  ctx.restore();
}
function star4(ctx, x, y, r, color) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI / 4) * i, rr = i % 2 === 0 ? r : r * 0.28;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}

// ---------------------------------------------------------------- treści PL/EN
function strings(lang) {
  const en = String(lang || getLang() || 'pl').toLowerCase().indexOf('en') === 0;
  if (en) return {
    en: true,
    filmTitles: ['THE LAST NAIL', 'SAWDUST', 'THE QUIET WORKSHOP'],
    filmTaglines: ['Every detail matters.', 'Not everything can be fixed.', 'Only one cut left.'],
    filmTop: 'WOOD STUDIO PRESENTS',
    filmFest: 'OFFICIAL SELECTION • CRAFT FILM FESTIVAL 2027',
    filmCast: 'ANNA KOWALSKA   •   PIOTR NOWAK   •   MARIA WIŚNIEWSKA',
    filmCredits: ['DIRECTED BY JAN DĘBSKI  •  CINEMATOGRAPHY MARTA LIS  •  MUSIC DUET DREWNO', 'A film for everyone who loves good measure', 'Poster no. 01  •  printed on recycled paper'],
    filmNow: 'IN CINEMAS FROM JANUARY 15',
    concertBands: ['NOCNA ZMIANA', 'KAPELA DĘBOWA', 'SOSNA I SYNOWIE'],
    concertSubs: ['WINTER TOUR 2027  •  LIVE', 'ACOUSTIC WOOD SESSION', 'NOISE FROM THE WORKSHOP'],
    concertVenues: ['CLUB PIWNICA, WARSAW', 'HOUSE OF CULTURE, KRAKÓW', 'THE BARN, POZNAŃ'],
    concertGuests: ['special guest: TARTY', 'with friends: BRZOZA', 'doors open: THE PLANERS'],
    concertDates: ['17.01', '24.01', '07.02'],
    concertTicket: 'TICKETS FROM 49 PLN  •  VENUE BOX OFFICE / ONLINE',
    concertDoors: 'DOORS 19:00  •  SHOW 20:00  •  18+',
    exTitles: ['FORM & GRAIN', 'SHAPE AND STRUCTURE', 'LINE, ARCH, TABLETOP'],
    exSubs: ['an exhibition of design and craft', '100 years of joinery precision', 'design  •  wood  •  detail'],
    exVenue: 'GALLERY WARSZTAT, 12 RZEMIEŚLNICZA ST.',
    exHours: 'Tue–Sun 10:00–18:00',
    exEntry: 'FREE ENTRY',
    exTopL: 'GALLERY WARSZTAT', exTopR: 'EXHIBITION',
    typeLines: ['CUSTOM FURNITURE', 'KITCHENS • WARDROBES • FITTED UNITS', '3D DESIGN IN ONE DAY', 'FROM SURVEY TO INSTALLATION'],
    typeFoot: 'SURVEY  •  DESIGN  •  FITTING',
    typeBadge: 'made to measure',
    newspaperName: 'THE CARPENTER GAZETTE',
    newspaperTag: 'Independent craft daily since 1998',
    newspaperDate: 'Friday, 26 December 2026',
    newspaperIssue: 'Holiday edition  •  No. 12/2026',
    newspaperPrice: 'PRICE: 0 zł (project edition)',
    newsKickers: ["TODAY'S STORY", 'NEIGHBOURHOOD', 'MASTER CLASS'],
    newsHeads: ['New worktop, new life. Kitchen finished in a weekend', 'Neighbours stunned: the TV unit is finally level', 'Master Stanisław: “Measure thrice, cut once”'],
    newsLeads: ['A family from the block have a brand-new U-shaped kitchen. The neighbours are already asking for the fitter’s number, and the worktop is smooth as a mirror.', 'After months of a wobbly shelf, the living room has a proper walnut unit. The cat has already claimed the warmest spot next to the new cabinet.', 'The legendary carpenter shared his three rules for a perfect fit: a sharp pencil, a steady hand and never trusting a folding ruler twice.'],
    newsBy: 'By our workshop correspondent',
    newsPhotoCaps: ['The new kitchen: one weekend, zero excuses.', 'A level at last: the walnut TV unit.', 'A ruler never lies. People sometimes do.'],
    newsCols: [
      { h: 'WORKSHOP', t: 'The cutting list was ready on Friday. The boards arrived on Saturday morning, and by Sunday evening the worktop sat perfectly level. The only thing missing was a proper cup of tea.' },
      { h: 'NEIGHBOURS', t: 'The family from the third floor came down twice to look at the drawers. They left with a detailed list of hinges, handles and a strong recommendation for oak boards.' },
      { h: 'TIP', t: 'Always mark the front edge before drilling. Keep a spare pencil behind your ear, and remember that a 1 mm gap is invisible until somebody opens the door.' }
    ],
    newsWeather: 'WEATHER', newsWeatherVal: 'Sunny, 12°C', newsWeatherTxt: 'Good light for sanding. Light wind from the workshop.',
    newsBriefs: 'IN BRIEF  •  New saw blade sharpened  •  Oak boards back in stock  •  Workshop open Saturday till noon  •  Free tea for anyone who brings biscuits  •  ',
    magTitle: 'HOME & GRAIN', magKicker: 'INTERIORS MONTHLY', magIssue: '12/2026',
    magLines: [['10 ideas for a U-shaped kitchen', 'A wardrobe that will not close', 'How to care for wood'], ['The warm light issue', 'Small hallway, big storage', 'Colours that stay forever'], ['Winter at home', 'A table for twelve', 'Details that make a room']],
    magSub: ['a magazine for good interiors and honest materials', 'slow living  •  wood  •  light', 'design, craft and everyday comfort'],
    magFoot: 'December  •  No. 12/2026  •  9.90 zł',
    calMonths: ['DECEMBER', 'JANUARY', 'FEBRUARY'], calYears: [2026, 2027, 2027],
    calWeekdays: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
    calTitle: 'CARPENTER CALENDAR', calQuote: 'Measure thrice, cut once.', calFoot: 'Wall calendar  •  12/2026',
    menuTitle: 'MENU', menuKicker: 'THE WORKSHOP CAFÉ',
    menuSecs: ['COFFEE', 'SWEET', 'SAVOURY'],
    menuItems: [
      [['Brewed coffee', '12'], ['Espresso', '9'], ['Flat white', '14'], ['Cocoa with cinnamon', '13']],
      [['Grandma’s cheesecake', '16'], ['Apple tart', '15'], ['Walnut brownie', '12'], ['Oat cookie', '7']],
      [['Cheese sandwich', '18'], ['Tomato soup', '14'], ['Hummus toast', '17'], ['Sourdough with butter', '10']]
    ],
    menuNote: 'Everything is made on site. Oat milk on request.', menuFoot: 'Have a lovely day!',
    hotelKicker: 'RESTAURANT & ROOMS', hotelTitle: 'HOTEL OFFER',
    hotelItems: ['Breakfast included', 'Free Wi-Fi', 'Late checkout until 13:00', 'Safe in the wardrobe', 'Daily housekeeping'],
    hotelNote: 'Reception open 24 hours a day', hotelFoot: 'Have a pleasant stay!',
    boardTitle: 'NOTICE BOARD', boardSub: 'what the neighbours write',
    boardNotes: [
      ['LOOKING FOR A CARPENTER', 'Can anyone recommend a reliable fitter? Kitchen in U, one weekend if possible.'],
      ['FOR SALE: OAK BOARDS', 'Six metres of air-dried oak, 40 mm thick. Slight saw marks, lots of character.'],
      ['LOST: FOLDING RULER', 'Last seen near the stairwell. Reward in freshly baked cake.'],
      ['COURSE: SAFE FINGERS', 'Saturday, 10:00. How to use a saw without losing a thumb. Two places left.'],
      ['BOOK CLUB', 'This month: “Measure Twice, Cut Once”. Tea and biscuits provided.'],
      ['STAIRWELL REPAINT', 'Saturday from 9:00 we paint the corridor. Bring a roller and a kind word.']
    ],
    boardFooter: 'Bring your news, pin it here.'
  };
  return {
    en: false,
    filmTitles: ['OSTATNI GWÓŹDŹ', 'DREWNO I POPIÓŁ', 'CISZA W WARSZTACIE'],
    filmTaglines: ['Każdy detal ma znaczenie.', 'Nie wszystko da się naprawić.', 'Zostało tylko jedno cięcie.'],
    filmTop: 'STUDIO DREWNA PRZEDSTAWIA',
    filmFest: 'OFICJALNA SELEKCJA • FESTIWAL FILMU O RZEMIOŚLE 2027',
    filmCast: 'ANNA KOWALSKA   •   PIOTR NOWAK   •   MARIA WIŚNIEWSKA',
    filmCredits: ['REŻYSERIA: JAN DĘBSKI  •  ZDJĘCIA: MARTA LIS  •  MUZYKA: DUET DREWNO', 'Film dla wszystkich, którzy kochają dobry wymiar', 'Plakat nr 01  •  druk na papierze z recyklingu'],
    filmNow: 'W KINACH OD 15 STYCZNIA',
    concertBands: ['NOCNA ZMIANA', 'KAPELA DĘBOWA', 'SOSNA I SYNOWIE'],
    concertSubs: ['TRASA ZIMOWA 2027  •  KONCERT', 'AKUSTYCZNA SESJA DREWNA', 'HAŁAS Z WARSZTATU'],
    concertVenues: ['KLUB PIWNICA, WARSZAWA', 'DOM KULTURY, KRAKÓW', 'STODOŁA, POZNAŃ'],
    concertGuests: ['gościnnie: TARTY', 'z przyjaciółmi: BRZOZA', 'otwiera: THE PLANERS'],
    concertDates: ['17.01', '24.01', '07.02'],
    concertTicket: 'BILETY OD 49 ZŁ  •  KASA KLUBU / ONLINE',
    concertDoors: 'WEJŚCIE 19:00  •  START 20:00  •  18+',
    exTitles: ['KSZTAŁT I STRUKTURA', 'FORMA I SŁOJE', 'LINIA, ŁUK, BLAT'],
    exSubs: ['wystawa wzornictwa i rzemiosła', '100 lat stolarskiej precyzji', 'design  •  drewno  •  detal'],
    exVenue: 'GALERIA WARSZTAT, UL. RZEMIEŚLNICZA 12',
    exHours: 'wt–nd 10:00–18:00',
    exEntry: 'WSTĘP WOLNY',
    exTopL: 'GALERIA WARSZTAT', exTopR: 'WYSTAWA',
    typeLines: ['MEBLE NA WYMIAR', 'KUCHNIE • SZAFY • ZABUDOWY', 'PROJEKT 3D W 1 DZIEŃ', 'OD POMIARU DO MONTAŻU'],
    typeFoot: 'POMIAR  •  PROJEKT  •  MONTAŻ',
    typeBadge: 'na wymiar',
    newspaperName: 'GAZETA STOLARSKA',
    newspaperTag: 'Niezależny dziennik rzemiosła od 1998 r.',
    newspaperDate: 'Piątek, 26 grudnia 2026',
    newspaperIssue: 'Wydanie świąteczne  •  nr 12/2026',
    newspaperPrice: 'CENA: 0 zł (w ramach projektu)',
    newsKickers: ['WYDARZENIE DNIA', 'OSIEDLE', 'MISTRZOWIE'],
    newsHeads: ['Nowy blat, nowe życie. Kuchnia gotowa w weekend', 'Sąsiedzi w szoku: szafka RTV wreszcie pozioma', 'Mistrz Stanisław: „Zmierz trzy razy, tnij raz”'],
    newsLeads: ['Rodzina z bloku ma nową kuchnię w U. Sąsiedzi już pytają o namiary na stolarza, a blat jest gładki jak lustro i mieści wszystkie świąteczne ciasta.', 'Po miesiącach chybotliwej półki salon wreszcie ma porządną szafkę RTV z orzecha. Kot zajął już najcieplejsze miejsce obok nowego mebla.', 'Legendarny stolarz zdradza trzy zasady idealnego pomiaru: ostry ołówek, pewna ręka i nigdy nie ufać składanej miarce dwa razy.'],
    newsBy: 'Relacja naszego korespondenta warsztatowego',
    newsPhotoCaps: ['Nowa kuchnia: jeden weekend, zero wymówek.', 'Wreszcie poziom: szafka RTV z orzecha.', 'Miarka nigdy nie kłamie. Ludzie czasem tak.'],
    newsCols: [
      { h: 'WARSZTAT', t: 'Lista cięć była gotowa w piątek. Deski przyjechały w sobotę rano, a w niedzielę wieczorem blat leżał już idealnie poziomo. Brakowało tylko porządnej herbaty.' },
      { h: 'SĄSIEDZI', t: 'Rodzina z trzeciego piętra zeszła dwa razy obejrzeć szuflady. Wyszli z listą zawiasów, uchwytów i szczerą rekomendacją dębowych desek.' },
      { h: 'PORADA', t: 'Zawsze zaznacz przednią krawędź przed wierceniem. Trzymaj zapasowy ołówek za uchem i pamiętaj, że 1 mm szczeliny jest niewidoczny, dopóki ktoś nie otworzy skrzydła.' }
    ],
    newsWeather: 'POGODA', newsWeatherVal: 'Słonecznie, 12°C', newsWeatherTxt: 'Dobre światło do szlifowania. Słaby wiatr od warsztatu.',
    newsBriefs: 'KRÓTKO  •  Nowy brzeszczot naostrzony  •  Dębowe deski wróciły do magazynu  •  Warsztat otwarty w sobotę do południa  •  Herbata gratis dla każdego z ciastkiem  •  ',
    magTitle: 'DOM & DREWNO', magKicker: 'MIESIĘCZNIK O WNĘTRZACH', magIssue: '12/2026',
    magLines: [['10 pomysłów na kuchnię w U', 'Szafa, która się nie zamyka', 'Jak dbać o drewno'], ['Numer o ciepłym świetle', 'Mały przedpokój, duża szafa', 'Kolory, które zostają'], ['Zima w domu', 'Stół na dwanaście osób', 'Detale, które tworzą wnętrze']],
    magSub: ['magazyn o dobrym wnętrzu i uczciwych materiałach', 'slow life  •  drewno  •  światło', 'design, rzemiosło i codzienna wygoda'],
    magFoot: 'Grudzień  •  nr 12/2026  •  9,90 zł',
    calMonths: ['GRUDZIEŃ', 'STYCZEŃ', 'LUTY'], calYears: [2026, 2027, 2027],
    calWeekdays: ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'],
    calTitle: 'KALENDARZ STOLARSKI', calQuote: 'Zmierz trzy razy, tnij raz.', calFoot: 'Kalendarz ścienny  •  12/2026',
    menuTitle: 'KARTA DAŃ', menuKicker: 'KAWIARNIA PRZY WARSZTACIE',
    menuSecs: ['KAWA', 'SŁODKOŚCI', 'NA SŁONO'],
    menuItems: [
      [['Kawa parzona', '12'], ['Espresso', '9'], ['Flat white', '14'], ['Kakao z cynamonem', '13']],
      [['Sernik babci', '16'], ['Tarta jabłkowa', '15'], ['Brownie z orzechem', '12'], ['Ciastko owsiane', '7']],
      [['Kanapka z serem', '18'], ['Zupa pomidorowa', '14'], ['Tost z hummusem', '17'], ['Chleb na zakwasie z masłem', '10']]
    ],
    menuNote: 'Wszystko robimy u siebie. Mleko roślinne na życzenie.', menuFoot: 'Miłego dnia!',
    hotelKicker: 'RESTAURACJA & POKOJE', hotelTitle: 'OFERTA HOTELOWA',
    hotelItems: ['Śniadanie w cenie', 'Bezpłatne Wi-Fi', 'Późne wymeldowanie do 13:00', 'Sejf w szafie', 'Codzienne sprzątanie'],
    hotelNote: 'Recepcja czynna całą dobę', hotelFoot: 'Miłego pobytu!',
    boardTitle: 'TABLICA OGŁOSZEŃ', boardSub: 'sąsiedzi piszą',
    boardNotes: [
      ['SZUKAM STOLARZA', 'Czy ktoś poleci dobrego fachowca? Kuchnia w U, najlepiej w jeden weekend.'],
      ['SPRZEDAM DĘBOWE DESKI', 'Sześć metrów dębu sezonowanego, grubość 40 mm. Drobne ślady piły, dużo charakteru.'],
      ['ZAGINĄŁ MIAREK', 'Ostatnio widziany przy klatce schodowej. Nagroda w postaci świeżego ciasta.'],
      ['KURS: BEZPIECZNE PALCE', 'Sobota, 10:00. Jak używać piły i nie stracić kciuka. Zostały dwa miejsca.'],
      ['KLUB KSIĄŻKI', 'W tym miesiącu: „Zmierz dwa razy, tnij raz”. Herbata i ciastka zapewnione.'],
      ['REMONT KLATKI', 'W sobotę od 9:00 malujemy korytarz. Kto może, niech przyniesie wałek i dobre słowo.']
    ],
    boardFooter: 'Przynieś swoją wiadomość i przypnij ją tutaj.'
  };
}

// ---------------------------------------------------------------- plakaty
const FILM_THEMES = [
  { bg: ['#0a0f1e', '#1d2c4f'], glow: '#f0a63a', ink: '#060a14', text: '#f5ead4', dim: '#a9b8dc', accent: '#d6402f', accentText: '#fff3e0' },
  { bg: ['#0c3437', '#16585b'], glow: '#f3c64f', ink: '#042426', text: '#f6efdc', dim: '#a9d5cf', accent: '#e8654f', accentText: '#fff6ea' },
  { bg: ['#eee3cc', '#e2d1b1'], glow: '#c9402f', ink: '#182235', text: '#182235', dim: '#655a45', accent: '#182235', accentText: '#f5ead4' }
];
function drawChair(ctx, cx, baseY, s, color) {
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  // przednie nogi (lekko rozstawione) + tylne nogi/słupki
  poly(ctx, [[-128, -215], [-98, -215], [-112, 0], [-136, 0]], color);
  poly(ctx, [[98, -215], [128, -215], [136, 0], [112, 0]], color);
  poly(ctx, [[-104, -250], [-86, -250], [-92, -560], [-108, -560]], color);
  poly(ctx, [[86, -250], [104, -250], [108, -560], [92, -560]], color);
  // siedzisko
  fillRR(ctx, -155, -262, 310, 48, 18, color);
  fillRR(ctx, -142, -222, 284, 14, 7, color);
  // oparcie: górna listwa + pionowe listewki
  fillRR(ctx, -140, -604, 280, 46, 23, color);
  for (let i = 0; i < 5; i++) {
    const x = -86 + i * 39;
    fillRR(ctx, x, -566, 14, 320, 7, color);
  }
  // poprzeczka między przednimi nogami
  fillRR(ctx, -118, -74, 236, 12, 6, color);
  ctx.restore();
}
function drawFilmPoster(ctx, w, h, S, art) {
  const C = S.en ? FILM_THEMES[art.variant % 3] : FILM_THEMES[art.variant % 3];
  const key = art.key;
  const T = strings(S.lang);
  const v = art.variant;
  const g = ctx.createLinearGradient(0, 0, 0, 1400);
  g.addColorStop(0, C.bg[0]); g.addColorStop(1, C.bg[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1000, 1400);
  // delikatne snopy światła
  ctx.save();
  ctx.globalAlpha = 0.10;
  poly(ctx, [[0, 0], [360, 0], [120, 980], [0, 980]], C.glow);
  poly(ctx, [[720, 0], [1000, 0], [1000, 700], [860, 700]], C.glow);
  ctx.restore();
  // gwiazdki / pyłki
  const r = rng(key + '|stars');
  for (let i = 0; i < 34; i++) {
    const x = r() * 1000, y = r() * 820, rad = 1.5 + r() * 3;
    ctx.globalAlpha = 0.25 + r() * 0.5;
    circle(ctx, x, y, rad, C.text);
  }
  ctx.globalAlpha = 1;
  // nagłówek
  fitTracked(ctx, T.filmTop, 500, 74, 820, 27, '600', F.sans, C.dim, 'center', 6);
  line(ctx, 90, 100, 420, 100, C.dim, 1.5); line(ctx, 580, 100, 910, 100, C.dim, 1.5);
  star4(ctx, 500, 100, 11, C.glow);
  // koło reflektora
  const cx = 500, cy = 560, R = 320;
  ctx.globalAlpha = 0.28; circle(ctx, cx, cy, R + 34, C.glow); ctx.globalAlpha = 1;
  circle(ctx, cx, cy, R, C.glow);
  circle(ctx, cx, cy, R - 16, C.bg[1]);
  ctx.save();
  ctx.globalAlpha = 0.22;
  circle(ctx, cx - 70, cy - 80, R * 0.62, C.glow);
  ctx.restore();
  // krzesło w świetle
  drawChair(ctx, cx - 6, cy + 258, 0.88, C.ink);
  // cień pod krzesłem
  ctx.save(); ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.ellipse(cx, cy + 262, 200, 22, 0, 0, Math.PI * 2); ctx.fillStyle = C.ink; ctx.fill(); ctx.restore();
  // laur / selekcja
  ctx.save();
  ctx.globalAlpha = 0.95;
  fitTracked(ctx, T.filmFest, 500, 944, 760, 19, '700', F.sans, C.dim, 'center', 4);
  ctx.restore();
  // tytuł
  const title = T.filmTitles[v % 3];
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  fitText(ctx, title, 500, 1088, 880, 150, '700', F.serif, C.text, 'center');
  ctx.restore();
  line(ctx, 430, 1118, 570, 1118, C.accent, 5);
  // tagline + obsada
  fitText(ctx, T.filmTaglines[v % 3], 500, 1168, 860, 38, 'italic 400', F.serif, C.glow, 'center');
  fitTracked(ctx, T.filmCast, 500, 1214, 800, 20, '700', F.sans, C.text, 'center', 3);
  // kredyty
  line(ctx, 120, 1244, 880, 1244, C.dim, 1);
  const cr = T.filmCredits;
  fitText(ctx, cr[0], 500, 1280, 860, 19, '600', F.sans, C.dim, 'center');
  fitText(ctx, cr[1], 500, 1310, 860, 18, '400', F.sans, C.dim, 'center');
  fitText(ctx, cr[2], 500, 1338, 860, 17, '400', F.sans, C.dim, 'center');
  // dolny pasek
  ctx.fillStyle = C.accent; ctx.fillRect(0, 1356, 1000, 44);
  fitTracked(ctx, T.filmNow, 500, 1385, 880, 25, '800', F.sans, C.accentText, 'center', 3);
  grain(ctx, 1000, 1400, 0.035, key + '|grain');
}

const CONCERT_THEMES = [
  { bg: '#241247', accent: '#ff4d8d', accent2: '#ffb03b', ink: '#120a2b', text: '#fff4e0', dim: '#c9b8ee', badgeText: '#1b0c36', bar: '#ffb03b', barText: '#241247' },
  { bg: '#f2c230', accent: '#141414', accent2: '#e23b2e', ink: '#141414', text: '#141414', dim: '#4a3c12', badgeText: '#f2c230', bar: '#141414', barText: '#f2c230' },
  { bg: '#e9e2d3', accent: '#e23b2e', accent2: '#1f4f8f', ink: '#151515', text: '#151515', dim: '#5b5347', badgeText: '#fff6e4', bar: '#1f4f8f', barText: '#fff6e4' }
];
function drawConcertPoster(ctx, w, h, S, art) {
  const T = strings(S.lang);
  const v = art.variant % 3;
  const C = CONCERT_THEMES[v];
  const key = art.key;
  const r = rng(key + '|dots');
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, 1000, 1400);
  // ukośne pasy w tle
  ctx.save();
  ctx.globalAlpha = 0.14;
  for (let i = -2; i < 7; i++) {
    ctx.save(); ctx.translate(500, 700); ctx.rotate(-0.42);
    ctx.fillStyle = i % 2 ? C.accent : C.accent2;
    ctx.fillRect(-900, -1100 + i * 330, 1800, 130);
    ctx.restore();
  }
  ctx.restore();
  // wielkie koło (winyl / słońce)
  const cx = 500, cy = 690, R = 292;
  ctx.save(); ctx.globalAlpha = 0.35; circle(ctx, cx, cy, R + 26, C.accent2); ctx.restore();
  circle(ctx, cx, cy, R, C.accent2);
  // połysk i rowki
  ring(ctx, cx, cy, R - 22, C.ink, 5);
  ring(ctx, cx, cy, R - 44, C.ink, 2.5);
  ring(ctx, cx, cy, R - 82, C.ink, 2.5);
  circle(ctx, cx, cy, 92, C.ink);
  circle(ctx, cx, cy, 26, C.accent);
  circle(ctx, cx, cy, 9, C.accent2);
  // półtony w kole
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R - 4, 0, Math.PI * 2); ctx.clip();
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2, d = 120 + r() * (R - 120);
    circle(ctx, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 3 + r() * 8, C.ink);
  }
  ctx.restore();
  // błyskawice / iskry
  for (let i = 0; i < 7; i++) {
    const a = r() * Math.PI * 2, d = 360 + r() * 110;
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
    if (y > 1020 || y < 310) continue;
    star4(ctx, x, y, 16 + r() * 16, i % 2 ? C.accent : C.text);
  }
  // nagłówek
  fitTracked(ctx, S.en ? 'STOLARZ SOUNDS  •  LIVE MUSIC' : 'STOLARZ SOUNDS  •  MUZYKA NA ŻYWO', 500, 78, 860, 26, '700', F.sans, C.text, 'center', 5);
  line(ctx, 80, 104, 920, 104, C.ink, 3);
  // nazwa zespołu
  const band = T.concertBands[v % 3];
  ctx.save();
  if (v === 1) { ctx.strokeStyle = C.accent2; ctx.lineWidth = 10; } else ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  const bsize = fitText(ctx, band, 500, 300, 870, 225, '400', F.impact, C.text, 'center');
  ctx.restore();
  // podtytuł
  fitTracked(ctx, T.concertSubs[v % 3], 500, 358, 820, 32, '800', F.sans, C.text, 'center', 6);
  fillRR(ctx, 360, 380, 280, 8, 4, C.accent);
  // plakietka LIVE (obrócona)
  ctx.save();
  ctx.translate(790, 470); ctx.rotate(-0.16);
  fillRR(ctx, -92, -44, 184, 88, 10, C.accent);
  fillRR(ctx, -84, -36, 168, 72, 6, 'rgba(0,0,0,0)');
  strokeRR(ctx, -80, -32, 160, 64, 6, C.badgeText, 2.5);
  txt(ctx, 'LIVE', 0, 14, 46, '800', F.sans, C.badgeText, 'center');
  ctx.restore();
  // data — wielka
  const date = T.concertDates[v % 3];
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5;
  fitText(ctx, date, 500, 1104, 620, 176, '400', F.impact, C.accent, 'center');
  ctx.restore();
  // miejsce i gość
  fitTracked(ctx, T.concertVenues[v % 3], 500, 1168, 860, 44, '800', F.sans, C.text, 'center', 2);
  fitTracked(ctx, T.concertGuests[v % 3], 500, 1218, 820, 27, '600', F.sans, C.dim, 'center', 3);
  // pasek biletów
  ctx.fillStyle = C.bar; ctx.fillRect(0, 1272, 1000, 128);
  fitTracked(ctx, T.concertTicket, 500, 1322, 880, 27, '800', F.sans, C.barText, 'center', 2);
  fitTracked(ctx, T.concertDoors, 500, 1364, 880, 22, '600', F.sans, C.barText, 'center', 2);
  // kropki perforacji na pasku
  for (let i = 0; i < 28; i++) { ctx.globalAlpha = 0.35; circle(ctx, 24 + i * 35.2, 1272, 5, C.bg); ctx.globalAlpha = 1; }
  grain(ctx, 1000, 1400, 0.035, key + '|grain');
}

const EX_THEMES = [
  { bg: '#f1eadb', ink: '#1d2a3a', a: '#c95b3c', b: '#e0a63a', c: '#6f8a72', dim: '#6b6253' },
  { bg: '#123b33', ink: '#f3ecdc', a: '#e56a4f', b: '#e8c16a', c: '#9db8a3', dim: '#b9d2c3' },
  { bg: '#f5f2ec', ink: '#161616', a: '#d43d2f', b: '#2a4d8f', c: '#e6c34a', dim: '#6a655c' }
];
function drawExhibitionPoster(ctx, w, h, S, art) {
  const T = strings(S.lang);
  const v = art.variant % 3;
  const C = EX_THEMES[v];
  const key = art.key;
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, 1000, 1400);
  // górna linia
  fitTracked(ctx, T.exTopL, 72, 86, 430, 24, '700', F.sans, C.ink, 'left', 5);
  fitTracked(ctx, T.exTopR, 928, 86, 430, 24, '700', F.sans, C.ink, 'right', 5);
  line(ctx, 72, 108, 928, 108, C.ink, 2.5);
  // geometryczna kompozycja
  ctx.save();
  // duży łuk
  ctx.beginPath(); ctx.moveTo(318, 800); ctx.lineTo(318, 560); ctx.arc(500, 560, 182, Math.PI, 0); ctx.lineTo(682, 800); ctx.closePath();
  ctx.fillStyle = C.a; ctx.fill();
  // wycięty mniejszy łuk (kolor tła)
  ctx.beginPath(); ctx.moveTo(392, 800); ctx.lineTo(392, 595); ctx.arc(500, 595, 108, Math.PI, 0); ctx.lineTo(608, 800); ctx.closePath();
  ctx.fillStyle = C.bg; ctx.fill();
  // pionowa deska
  fillRR(ctx, 560, 420, 96, 380, 8, C.ink);
  ctx.save(); ctx.globalAlpha = 0.25;
  for (let i = 0; i < 4; i++) line(ctx, 578 + i * 20, 446, 578 + i * 20, 782, C.bg, 3);
  ctx.restore();
  // koło
  circle(ctx, 340, 700, 96, C.b);
  circle(ctx, 340, 700, 44, C.bg);
  // ćwiartka koła
  ctx.beginPath(); ctx.moveTo(72, 800); ctx.lineTo(250, 800); ctx.arc(72, 800, 178, 0, -Math.PI / 2, true); ctx.closePath();
  ctx.fillStyle = C.c; ctx.fill();
  // trójkąt
  poly(ctx, [[770, 800], [880, 600], [928, 800]], C.b);
  // siatka cienkich linii po prawej
  ctx.save(); ctx.globalAlpha = 0.5;
  for (let i = 0; i < 5; i++) line(ctx, 820, 392 + i * 30, 928, 392 + i * 30, C.ink, 1.5);
  ctx.restore();
  // linia podłogi
  line(ctx, 72, 800, 928, 800, C.ink, 4);
  ctx.restore();
  // tytuł
  const title = T.exTitles[v % 3];
  const ts = fitText(ctx, title, 72, 962, 856, 104, '700', F.serif, C.ink, 'left');
  // podtytuł
  fitText(ctx, T.exSubs[v % 3], 74, 1012, 820, 34, 'italic 400', F.serif, C.a, 'left');
  line(ctx, 72, 1054, 928, 1054, C.ink, 2.5);
  // daty
  txt(ctx, S.en ? '12.12 — 28.02' : '12.12 — 28.02', 72, 1132, 66, '700', F.serif, C.ink, 'left');
  // miejsce / godziny
  fitTracked(ctx, T.exVenue, 72, 1184, 856, 25, '700', F.sans, C.ink, 'left', 3);
  fitTracked(ctx, T.exHours, 72, 1222, 500, 23, '600', F.sans, C.dim, 'left', 2);
  // numer wystawy w kole
  ctx.save(); ctx.translate(858, 1120); ctx.rotate(0.08);
  circle(ctx, 0, 0, 62, C.a);
  txt(ctx, '0' + (v + 1), 0, 17, 50, '800', F.sans, C.bg, 'center');
  ctx.restore();
  // stopka
  line(ctx, 72, 1290, 928, 1290, C.ink, 1.5);
  fitTracked(ctx, T.exEntry, 72, 1338, 500, 27, '800', F.sans, C.a, 'left', 5);
  fitTracked(ctx, S.en ? 'GALLERY WARSZTAT  •  ROOM 3' : 'GALERIA WARSZTAT  •  SALA 3', 928, 1338, 500, 24, '600', F.sans, C.dim, 'right', 3);
  grain(ctx, 1000, 1400, 0.03, key + '|grain');
}

const TYPE_THEMES = [
  { bg: '#f2e8d5', ink: '#2b2118', accent: '#d3522f', sub: '#6f5f4a', line: 'rgba(43,33,24,0.22)', box: '#2b2118', boxText: '#f2e8d5' },
  { bg: '#14213d', ink: '#f4ead4', accent: '#e9a23b', sub: '#a9b4cc', line: 'rgba(244,234,212,0.22)', box: '#e9a23b', boxText: '#14213d' },
  { bg: '#dd4a2c', ink: '#f8eedb', accent: '#1d2a3a', sub: '#fbe3c6', line: 'rgba(248,238,219,0.32)', box: '#f8eedb', boxText: '#dd4a2c' }
];
function drawTypePoster(ctx, w, h, S, art) {
  const T = strings(S.lang);
  const v = art.variant % 3;
  const C = TYPE_THEMES[v];
  const key = art.key;
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, 1000, 1400);
  // siatka
  ctx.save();
  for (let i = 1; i < 4; i++) line(ctx, i * 250, 64, i * 250, 1336, C.line, 1.5);
  for (let i = 1; i < 6; i++) line(ctx, 64, i * 222 + 40, 936, i * 222 + 40, C.line, 1.5);
  ctx.restore();
  const r = rng(key + '|type');
  if (v === 0) {
    fitTracked(ctx, S.en ? 'WORKSHOP  •  SINCE 1998' : 'PRACOWNIA  •  OD 1998', 70, 116, 520, 24, '700', F.sans, C.ink, 'left', 5);
    fitTracked(ctx, '01 / 03', 930, 116, 200, 24, '700', F.mono, C.sub, 'right', 2);
    // wielkie STOLARZ
    ctx.save(); ctx.fillStyle = C.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    fitText(ctx, 'STOLARZ', 62, 470, 880, 300, '900', F.display, C.ink, 'left');
    ctx.restore();
    // akcentowy pas
    ctx.fillStyle = C.accent; ctx.fillRect(64, 512, 880, 106);
    fitTracked(ctx, T.typeLines[0], 92, 584, 800, 58, '800', F.sans, S.en ? '#fff6e8' : '#fff3e2', 'left', 3);
    // lista
    const lines = [T.typeLines[1], T.typeLines[2], T.typeLines[3]];
    lines.forEach((ln, i) => {
      const yy = 716 + i * 104;
      txt(ctx, '0' + (i + 1), 70, yy, 34, '700', F.mono, C.accent, 'left');
      fitTracked(ctx, ln, 150, yy, 770, 36, '700', F.sans, C.ink, 'left', 2.5);
      line(ctx, 64, yy + 34, 936, yy + 34, C.line, 1.5);
    });
    // stopka w ramce
    strokeRR(ctx, 64, 1090, 872, 150, 14, C.ink, 3);
    fitTracked(ctx, T.typeLines[1], 500, 1150, 760, 34, '800', F.sans, C.ink, 'center', 3);
    fitTracked(ctx, T.typeFoot, 500, 1204, 780, 25, '600', F.sans, C.sub, 'center', 4);
    fitTracked(ctx, S.en ? 'TEL. 600 100 200  •  PROJECT  •  MEASURE' : 'TEL. 600 100 200  •  POMIAR  •  PROJEKT', 500, 1322, 820, 24, '700', F.sans, C.ink, 'center', 3);
  } else if (v === 1) {
    // wielkie S w tle
    ctx.save(); ctx.globalAlpha = 0.10; txt(ctx, 'S', 860, 760, 900, '900', F.display, C.ink, 'center'); ctx.restore();
    fitTracked(ctx, S.en ? 'WORKSHOP  •  SINCE 1998' : 'PRACOWNIA  •  OD 1998', 500, 118, 600, 25, '700', F.sans, C.sub, 'center', 5);
    fitText(ctx, 'STOLARZ', 500, 470, 880, 300, '900', F.display, C.ink, 'center');
    line(ctx, 250, 538, 750, 538, C.accent, 8);
    fitTracked(ctx, T.typeLines[0], 500, 622, 820, 58, '800', F.sans, C.accent, 'center', 5);
    // trzy kafle
    const items = [T.typeLines[1], T.typeLines[2], T.typeLines[3]];
    items.forEach((txtLine, i) => {
      const y0 = 716 + i * 128;
      if (i === 1) fillRR(ctx, 130, y0, 740, 96, 12, C.accent);
      strokeRR(ctx, 130, y0, 740, 96, 12, C.ink, 2.5);
      fitTracked(ctx, txtLine, 500, y0 + 62, 680, 34, '700', F.sans, i === 1 ? C.boxText : C.ink, 'center', 2.5);
    });
    // pieczątka
    ctx.save(); ctx.translate(850, 1170); ctx.rotate(-0.2);
    ring(ctx, 0, 0, 94, C.accent, 8); ring(ctx, 0, 0, 80, C.accent, 2.5);
    txt(ctx, T.typeBadge, 0, 10, 27, '800', F.sans, C.accent, 'center');
    txt(ctx, '★', 0, -36, 26, '400', F.sans, C.accent, 'center');
    ctx.restore();
    fitTracked(ctx, T.typeFoot, 130, 1210, 540, 27, '700', F.sans, C.ink, 'left', 5);
    ctx.fillStyle = C.box; ctx.fillRect(0, 1290, 1000, 110);
    fitTracked(ctx, S.en ? 'TEL. 600 100 200  •  FREE 3D DESIGN' : 'TEL. 600 100 200  •  PROJEKT 3D GRATIS', 500, 1358, 860, 30, '800', F.sans, C.boxText, 'center', 4);
  } else {
    fitTracked(ctx, S.en ? 'CUSTOM FURNITURE  •  EST. 1998' : 'MEBLE NA WYMIAR  •  OD 1998', 70, 116, 600, 24, '700', F.sans, C.ink, 'left', 5);
    fitTracked(ctx, '02 / 03', 930, 116, 200, 24, '700', F.mono, C.sub, 'right', 2);
    // dwie linie: STO / LARZ
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.18)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 6;
    fitText(ctx, 'STO', 62, 480, 640, 340, '900', F.display, C.ink, 'left');
    fitText(ctx, 'LARZ', 62, 800, 790, 340, '900', F.display, C.ink, 'left');
    ctx.restore();
    // pionowy napis po prawej
    ctx.save(); ctx.translate(948, 470); ctx.rotate(Math.PI / 2);
    fitTracked(ctx, T.typeLines[0], 0, 0, 520, 34, '800', F.sans, C.accent, 'left', 5);
    ctx.restore();
    // akcentowy blok
    fillRR(ctx, 64, 856, 620, 122, 12, C.accent);
    fitTracked(ctx, T.typeLines[1], 92, 934, 560, 40, '800', F.sans, '#fff6e8', 'left', 2);
    txt(ctx, '03', 900, 950, 96, '900', F.display, C.ink, 'right');
    line(ctx, 64, 1030, 936, 1030, C.line, 2.5);
    fitTracked(ctx, T.typeLines[2], 64, 1110, 860, 46, '800', F.sans, C.ink, 'left', 3);
    fitTracked(ctx, T.typeLines[3], 64, 1172, 860, 34, '600', F.sans, C.ink, 'left', 3);
    ctx.fillStyle = C.box; ctx.fillRect(0, 1276, 1000, 124);
    fitTracked(ctx, T.typeFoot, 500, 1330, 860, 30, '800', F.sans, C.boxText, 'center', 5);
    fitTracked(ctx, 'TEL. 600 100 200', 500, 1376, 860, 30, '800', F.sans, C.boxText, 'center', 4);
  }
  grain(ctx, 1000, 1400, 0.03, key + '|grain');
}

// ---------------------------------------------------------------- gazeta
function newsPhoto(ctx, x, y, w, h, C, variant) {
  // wektorowa "fotografia" do ramki: wnętrze kuchni / szafka RTV / warsztat
  ctx.save();
  rrect(ctx, x, y, w, h, 4); ctx.clip();
  ctx.fillStyle = C.photoBg; ctx.fillRect(x, y, w, h);
  if (variant === 0) {
    // kuchnia w U: okno, szafki, blat, kafelki
    ctx.fillStyle = '#cfe3e8'; ctx.fillRect(x + w * 0.08, y + h * 0.10, w * 0.36, h * 0.34);
    ctx.fillStyle = '#7fb0c0'; ctx.fillRect(x + w * 0.10, y + h * 0.12, w * 0.32, h * 0.30);
    line(ctx, x + w * 0.26, y + h * 0.12, x + w * 0.26, y + h * 0.42, '#f4f1e8', 4);
    line(ctx, x + w * 0.10, y + h * 0.27, x + w * 0.42, y + h * 0.27, '#f4f1e8', 4);
    ctx.fillStyle = '#4f7a5a'; ctx.fillRect(x + w * 0.52, y + h * 0.12, w * 0.40, h * 0.30);
    ctx.fillStyle = '#3e6349'; ctx.fillRect(x + w * 0.52, y + h * 0.40, w * 0.40, 6);
    ctx.fillStyle = '#e9e3d6'; ctx.fillRect(x, y + h * 0.52, w, 8);
    ctx.fillStyle = '#b9a17e'; ctx.fillRect(x, y + h * 0.56, w, h * 0.44);
    ctx.fillStyle = '#8d99a3'; ctx.fillRect(x + w * 0.08, y + h * 0.60, w * 0.84, h * 0.36);
    ctx.fillStyle = '#6f7c87'; ctx.fillRect(x + w * 0.08, y + h * 0.76, w * 0.84, 4);
    line(ctx, x + w * 0.36, y + h * 0.60, x + w * 0.36, y + h * 0.96, '#4f5a63', 4);
    line(ctx, x + w * 0.64, y + h * 0.60, x + w * 0.64, y + h * 0.96, '#4f5a63', 4);
    for (let i = 0; i < 3; i++) line(ctx, x + w * (0.12 + i * 0.08), y + h * (0.66 + i * 0.07), x + w * (0.28 - i * 0.02), y + h * (0.66 + i * 0.07), '#e7edf1', 3);
    ctx.fillStyle = '#d3522f'; ctx.beginPath(); ctx.arc(x + w * 0.80, y + h * 0.16, w * 0.055, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3e6349'; ctx.fillRect(x + w * 0.80, y + h * 0.20, 3, h * 0.14);
  } else if (variant === 1) {
    // szafka RTV + telewizor
    ctx.fillStyle = '#e6ddcd'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#2a2f3a'; ctx.fillRect(x + w * 0.16, y + h * 0.12, w * 0.68, h * 0.36);
    ctx.fillStyle = '#5f8db0'; ctx.fillRect(x + w * 0.19, y + h * 0.15, w * 0.62, h * 0.30);
    ctx.fillStyle = '#d3522f'; ctx.fillRect(x + w * 0.30, y + h * 0.22, w * 0.18, h * 0.10);
    ctx.fillStyle = '#f0c15a'; ctx.beginPath(); ctx.arc(x + w * 0.63, y + h * 0.26, w * 0.045, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4f2c'; ctx.fillRect(x + w * 0.06, y + h * 0.56, w * 0.88, h * 0.12);
    ctx.fillStyle = '#6a4325'; ctx.fillRect(x + w * 0.08, y + h * 0.68, w * 0.84, h * 0.24);
    line(ctx, x + w * 0.50, y + h * 0.68, x + w * 0.50, y + h * 0.92, '#4a2d16', 4);
    line(ctx, x + w * 0.16, y + h * 0.92, x + w * 0.16, y + h * 0.98, '#3a2412', 5);
    line(ctx, x + w * 0.84, y + h * 0.92, x + w * 0.84, y + h * 0.98, '#3a2412', 5);
    ctx.fillStyle = '#2f4058'; ctx.beginPath(); ctx.arc(x + w * 0.24, y + h * 0.50, w * 0.06, 0, Math.PI * 2); ctx.fill();
  } else {
    // warsztat: blat, deski, narzędzia
    ctx.fillStyle = '#d9c7a7'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#a97b47'; ctx.fillRect(x + w * 0.06, y + h * 0.30, w * 0.88, h * 0.14);
    ctx.fillStyle = '#8c6236'; ctx.fillRect(x + w * 0.06, y + h * 0.44, w * 0.88, h * 0.10);
    for (let i = 0; i < 4; i++) line(ctx, x + w * (0.10 + i * 0.02), y + h * 0.34, x + w * (0.86 - i * 0.05), y + h * 0.34, '#7a5027', 2);
    ctx.fillStyle = '#5d6a76'; ctx.fillRect(x + w * 0.12, y + h * 0.18, w * 0.58, h * 0.05);
    ctx.fillStyle = '#c9b18f'; ctx.fillRect(x + w * 0.22, y + h * 0.13, w * 0.10, h * 0.16);
    ctx.fillStyle = '#1f2a33'; ctx.fillRect(x + w * 0.34, y + h * 0.13, w * 0.12, h * 0.06);
    ctx.fillStyle = '#7a4f2c'; ctx.fillRect(x + w * 0.70, y + h * 0.62, w * 0.22, h * 0.24);
    ctx.fillStyle = '#2f4058'; ctx.fillRect(x, y + h * 0.86, w, h * 0.14);
    ctx.fillStyle = '#e0a63a'; ctx.beginPath(); ctx.arc(x + w * 0.20, y + h * 0.70, w * 0.05, 0, Math.PI * 2); ctx.fill();
  }
  // lekki winieta
  const vg = ctx.createLinearGradient(x, y, x, y + h);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = vg; ctx.fillRect(x, y, w, h);
  ctx.restore();
  ctx.strokeStyle = C.rule; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
}
function drawNewspaper(ctx, w, h, S, art) {
  const T = strings(S.lang);
  const v = art.variant % 3;
  const H = Math.round(1000 * h / w * 100) / 100;
  const C = { paper: '#f3eee1', ink: '#1b1b1b', accent: '#8a1c14', muted: '#5a554c', rule: '#2a2a2a', photoBg: '#e7e0d0' };
  const key = art.key;
  ctx.fillStyle = C.paper; ctx.fillRect(0, 0, 1000, H + 2);
  // pasek górny
  line(ctx, 40, 12, 960, 12, C.rule, 2.5);
  txt(ctx, T.newspaperIssue, 40, 31, 14.5, '600', F.sans, C.ink, 'left');
  txt(ctx, T.newspaperDate, 500, 31, 14.5, '700', F.sans, C.ink, 'center');
  txt(ctx, T.newspaperPrice, 960, 31, 14.5, '600', F.sans, C.ink, 'right');
  line(ctx, 40, 40, 960, 40, C.rule, 1.5);
  // winieta
  fitText(ctx, T.newspaperName, 500, 126, 880, 112, '700', F.serif, C.ink, 'center');
  line(ctx, 40, 142, 960, 142, C.rule, 3);
  line(ctx, 40, 148, 960, 148, C.rule, 1);
  txt(ctx, T.newspaperTag, 500, 166, 15.5, 'italic 400', F.serif, C.muted, 'center');
  line(ctx, 40, 176, 960, 176, C.rule, 1);
  // główny blok: lewa kolumna 620, prawa 280
  const leftX = 40, leftW = 612, rightX = 672, rightW = 288;
  // kicker
  const kw = fitTracked(ctx, T.newsKickers[v % 3], leftX, 204, 420, 16, '800', F.sans, C.accent, 'left', 3.5);
  line(ctx, leftX + kw + 16, 198, leftX + leftW, 198, C.accent, 1.5);
  // nagłówek
  const head = T.newsHeads[v % 3];
  const hl = wrapLines(ctx, head, leftW, 46, '700', F.serif);
  let hy = 252;
  const shown = hl.slice(0, 3);
  shown.forEach((ln, i) => { fitText(ctx, ln, leftX, hy, leftW, 46, '700', F.serif, C.ink, 'left'); hy += 50; });
  // lead
  const leadY = hy + 4;
  const leadEnd = paragraph(ctx, T.newsLeads[v % 3], leftX, leadY, leftW, 18.5, 23.5, '500', F.serif, C.ink, 3);
  // byline
  txt(ctx, T.newsBy, leftX, leadEnd + 4, 13.5, 'italic 600', F.sans, C.muted, 'left');
  // prawa kolumna: zdjęcie + opis + pogoda
  const ph = 170;
  newsPhoto(ctx, rightX, 190, rightW, ph, C, v);
  paragraph(ctx, T.newsPhotoCaps[v % 3], rightX, 190 + ph + 18, rightW, 12.5, 15.5, 'italic 400', F.serif, C.muted, 2);
  // pogoda
  const wy = 190 + ph + 54;
  line(ctx, rightX, wy, rightX + rightW, wy, C.rule, 1.5);
  fitTracked(ctx, T.newsWeather, rightX, wy + 24, rightW, 14, '800', F.sans, C.accent, 'left', 3);
  circle(ctx, rightX + 26, wy + 56, 16, '#e0a63a');
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; line(ctx, rightX + 26 + Math.cos(a) * 21, wy + 56 + Math.sin(a) * 21, rightX + 26 + Math.cos(a) * 28, wy + 56 + Math.sin(a) * 28, '#e0a63a', 2.5); }
  txt(ctx, T.newsWeatherVal, rightX + 58, wy + 62, 19, '700', F.serif, C.ink, 'left');
  paragraph(ctx, T.newsWeatherTxt, rightX, wy + 86, rightW, 12.5, 15.5, '400', F.serif, C.muted, 2);
  // linia oddzielająca dół
  const colTop = 556;
  line(ctx, 40, colTop, 960, colTop, C.rule, 2.5);
  // trzy kolumny tekstu
  const colW = 286, gap = 21;
  for (let i = 0; i < 3; i++) {
    const cx = 40 + i * (colW + gap);
    if (i > 0) line(ctx, cx - gap / 2, colTop + 10, cx - gap / 2, colTop + 112, 'rgba(27,27,27,0.3)', 1);
    fitTracked(ctx, T.newsCols[i].h, cx, colTop + 26, colW, 14.5, '800', F.sans, C.accent, 'left', 2.5);
    paragraph(ctx, T.newsCols[i].t, cx, colTop + 46, colW, 13.2, 16, '400', F.serif, C.ink, 5);
  }
  // dolny pasek
  ctx.fillStyle = C.ink; ctx.fillRect(0, H - 30, 1000, 30);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, H - 30, 1000, 30); ctx.clip();
  txt(ctx, T.newsBriefs + T.newsBriefs, 40, H - 11, 12.5, '600', F.sans, '#f3eee1', 'left');
  ctx.restore();
  grain(ctx, 1000, H, 0.035, key + '|grain');
}

// ---------------------------------------------------------------- magazyn
const MAG_THEMES = [
  { bg: ['#f0d8b4', '#d99f6c'], arch: '#1f5f5b', arch2: '#0f3d3a', accent: '#d94f30', text: '#2a1c12', sun: '#ffd27a', cream: '#fff3dd' },
  { bg: ['#e2ebe1', '#b3cbb9'], arch: '#24486b', arch2: '#16324d', accent: '#d3522f', text: '#16281f', sun: '#ffe2a0', cream: '#f8f4e8' },
  { bg: ['#f3e1cc', '#dfae8f'], arch: '#5a3a5e', arch2: '#3b2440', accent: '#c9822b', text: '#2b1c20', sun: '#ffe3b0', cream: '#fff5e6' }
];
function drawMagazine(ctx, w, h, S, art) {
  const T = strings(S.lang);
  const v = art.variant % 3;
  const C = MAG_THEMES[v];
  const key = art.key;
  const H = Math.round(1000 * h / w * 100) / 100;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, C.bg[0]); g.addColorStop(1, C.bg[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1000, H);
  const r = rng(key + '|mag');
  // tło: duże miękkie koło
  ctx.save(); ctx.globalAlpha = 0.16; circle(ctx, 780, 420, 260, C.cream); ctx.restore();
  // okładka: łuk / okno z widokiem
  const ax = 500, ay = 760, aw = 460, ah = 440;
  ctx.beginPath(); ctx.moveTo(ax - aw / 2, ay); ctx.lineTo(ax - aw / 2, ay - ah + aw / 2); ctx.arc(ax, ay - ah + aw / 2, aw / 2, Math.PI, 0); ctx.lineTo(ax + aw / 2, ay); ctx.closePath();
  ctx.fillStyle = C.arch; ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.moveTo(ax - aw / 2 + 34, ay); ctx.lineTo(ax - aw / 2 + 34, ay - ah + aw / 2); ctx.arc(ax, ay - ah + aw / 2, aw / 2 - 34, Math.PI, 0); ctx.lineTo(ax + aw / 2 - 34, ay); ctx.closePath(); ctx.clip();
  ctx.fillStyle = C.arch2; ctx.fillRect(ax - aw / 2, ay - ah, aw, ah);
  // widok w oknie: słońce + wzgórza + roślina
  circle(ctx, ax + 80, ay - 250, 78, C.sun);
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; circle(ctx, ax + 80, ay - 250, 110, 'rgba(255,255,255,0.12)');
  ctx.beginPath(); ctx.moveTo(ax - aw / 2, ay - 80); ctx.quadraticCurveTo(ax - 80, ay - 190, ax + 30, ay - 100); ctx.quadraticCurveTo(ax + 150, ay - 40, ax + aw / 2, ay - 120); ctx.lineTo(ax + aw / 2, ay); ctx.lineTo(ax - aw / 2, ay); ctx.closePath(); ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fill();
  // gałązki w wazonie na parapecie
  line(ctx, ax - 120, ay - 20, ax - 120, ay - 190, C.cream, 5);
  for (let i = 0; i < 6; i++) {
    const ly = ay - 80 - i * 24, dir = i % 2 ? 1 : -1;
    ctx.save(); ctx.translate(ax - 120, ly); ctx.rotate(dir * 0.9);
    ctx.beginPath(); ctx.ellipse(dir * 28, 0, 34, 13, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,243,221,0.9)'; ctx.fill(); ctx.restore();
  }
  ctx.restore();
  // parapet
  fillRR(ctx, ax - aw / 2 - 26, ay, aw + 52, 26, 6, C.cream);
  // podłoga / cień
  ctx.save(); ctx.globalAlpha = 0.2; ctx.beginPath(); ctx.ellipse(ax, ay + 60, 360, 34, 0, 0, Math.PI * 2); ctx.fillStyle = '#1a120c'; ctx.fill(); ctx.restore();
  // stolik + wazon po prawej
  fillRR(ctx, 760, ay - 96, 190, 18, 6, C.text);
  fillRR(ctx, 790, ay - 78, 14, 112, 4, C.text); fillRR(ctx, 908, ay - 78, 14, 112, 4, C.text);
  fillRR(ctx, 830, ay - 176, 50, 82, 14, C.accent);
  // krzesełko po lewej
  ctx.save(); ctx.translate(150, ay); ctx.fillStyle = C.text;
  fillRR(ctx, -62, -210, 124, 20, 10, C.text); fillRR(ctx, -68, -122, 136, 22, 9, C.text);
  fillRR(ctx, -58, -190, 12, 190, 5, C.text); fillRR(ctx, 46, -190, 12, 190, 5, C.text);
  fillRR(ctx, -60, -124, 11, 124, 5, C.text); fillRR(ctx, 49, -124, 11, 124, 5, C.text);
  fillRR(ctx, -56, -72, 112, 10, 5, C.text);
  ctx.restore();
  // winieta pod tekst
  const top = ctx.createLinearGradient(0, 0, 0, 330);
  top.addColorStop(0, 'rgba(0,0,0,0.20)'); top.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = top; ctx.fillRect(0, 0, 1000, 330);
  // nagłówek pisma
  fitTracked(ctx, T.magKicker, 56, 78, 520, 24, '800', F.sans, C.cream, 'left', 6);
  // plakietka numeru
  ctx.save(); ctx.translate(896, 86); ctx.rotate(0.1);
  circle(ctx, 0, 0, 58, C.accent);
  txt(ctx, T.magIssue, 0, 6, 24, '800', F.sans, C.cream, 'center');
  txt(ctx, S.en ? 'ISSUE' : 'NUMER', 0, 26, 11, '700', F.sans, C.cream, 'center');
  ctx.restore();
  // tytuł
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
  fitText(ctx, T.magTitle, 56, 222, 786, 168, '900', F.serif, C.cream, 'left');
  ctx.restore();
  // podtytuł
  fitText(ctx, T.magSub[v % 3], 60, 266, 640, 28, 'italic 400', F.serif, C.cream, 'left');
  // linia cover lines — prawy górny róg
  const lines = T.magLines[v % 3];
  const bx = 590;
  fillRR(ctx, bx, 318, 354, 178, 16, 'rgba(20,12,8,0.55)');
  lines.forEach((ln, i) => {
    txt(ctx, '0' + (i + 1), bx + 20, 358 + i * 46, 22, '800', F.mono, C.sun, 'left');
    fitText(ctx, ln, bx + 62, 358 + i * 46, 276, 21, '700', F.sans, C.cream, 'left');
  });
  // dolny blok cover lines
  fillRR(ctx, 48, 978, 520, 246, 18, 'rgba(20,12,8,0.55)');
  fitTracked(ctx, S.en ? 'IN THIS ISSUE' : 'W TYM NUMERZE', 74, 1018, 420, 20, '800', F.sans, C.sun, 'left', 4);
  fitText(ctx, lines[0], 74, 1072, 464, 36, '800', F.sans, C.cream, 'left');
  fitText(ctx, lines[1], 74, 1122, 464, 26, '700', F.serif, C.cream, 'left');
  fitText(ctx, lines[2], 74, 1162, 464, 26, '700', F.serif, C.cream, 'left');
  line(ctx, 74, 1184, 542, 1184, 'rgba(255,243,221,0.35)', 1.5);
  fitText(ctx, S.en ? 'plus: 24 pages of kitchen ideas' : 'oraz: 24 strony pomysłów do kuchni', 74, 1204, 464, 19, 'italic 400', F.sans, C.cream, 'left');
  // spinacz / kod paskowy
  fillRR(ctx, 798, 1024, 158, 200, 10, C.cream);
  ctx.fillStyle = C.text;
  const br = rng(key + '|bar');
  for (let i = 0; i < 26; i++) { const bw = 2 + Math.floor(br() * 4); ctx.fillRect(814 + i * 5.2, 1044, bw, 100); }
  txt(ctx, T.magFoot, 877, 1172, 12.5, '700', F.sans, C.text, 'center');
  txt(ctx, '9,90', 877, 1200, 24, '800', F.sans, C.text, 'center');
  // delikatne ślady papieru
  grain(ctx, 1000, H, 0.03, key + '|grain');
}

// ---------------------------------------------------------------- kalendarz ścienny
const CAL_THEMES = [
  { hero: ['#20365e', '#3b5c8a'], accent: '#b8402c', sun: '#f2c14e', hill: '#16233c', text: '#22252b', muted: '#6c675d', paper: '#f7f3ea', band: '#b8402c' },
  { hero: ['#153f3a', '#2b6e5f'], accent: '#c6602f', sun: '#f0d07a', hill: '#0e2a27', text: '#1f2420', muted: '#6a6a5e', paper: '#f5f2e8', band: '#153f3a' },
  { hero: ['#5b3a5e', '#8c5a86'], accent: '#c9822b', sun: '#ffd88a', hill: '#33203a', text: '#29222b', muted: '#6d626d', paper: '#f8f3ec', band: '#5b3a5e' }
];
function drawCalendar(ctx, w, h, S, art) {
  const T = strings(S.lang);
  const v = art.variant % 3;
  const C = CAL_THEMES[v];
  const H = Math.round(1000 * h / w * 100) / 100;
  const key = art.key;
  ctx.fillStyle = C.paper; ctx.fillRect(0, 0, 1000, H);
  // górny pas ilustracji
  const hg = ctx.createLinearGradient(0, 0, 0, 330);
  hg.addColorStop(0, C.hero[0]); hg.addColorStop(1, C.hero[1]);
  ctx.fillStyle = hg; ctx.fillRect(0, 0, 1000, 330);
  // słońce / tarcza piły
  const sx = 760, sy = 150, sr = 84;
  ctx.save(); ctx.translate(sx, sy);
  for (let i = 0; i < 18; i++) {
    ctx.save(); ctx.rotate((i / 18) * Math.PI * 2);
    poly(ctx, [[-14, sr + 22], [0, sr + 4], [14, sr + 22]], C.sun);
    ctx.restore();
  }
  circle(ctx, 0, 0, sr, C.sun);
  circle(ctx, 0, 0, 18, C.hero[0]);
  ctx.restore();
  // wzgórza / deski
  ctx.beginPath(); ctx.moveTo(0, 330); ctx.lineTo(0, 250); ctx.quadraticCurveTo(170, 180, 360, 250); ctx.quadraticCurveTo(610, 320, 1000, 210); ctx.lineTo(1000, 330); ctx.closePath(); ctx.fillStyle = C.hill; ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, 330); ctx.lineTo(0, 290); ctx.quadraticCurveTo(260, 246, 520, 300); ctx.quadraticCurveTo(760, 342, 1000, 282); ctx.lineTo(1000, 330); ctx.closePath(); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
  // mała chatka-warsztat
  fillRR(ctx, 120, 244, 118, 62, 3, C.hill);
  poly(ctx, [[104, 246], [179, 204], [254, 246]], C.hill);
  fillRR(ctx, 150, 266, 22, 26, 2, C.sun);
  fillRR(ctx, 186, 266, 22, 24, 2, C.sun);
  // napis na pasie
  fitTracked(ctx, T.calTitle, 46, 74, 520, 24, '800', F.sans, '#fff4e0', 'left', 5);
  fitTracked(ctx, S.en ? 'PLAN YOUR WORKSHOP YEAR' : 'ZAplanuj ROK W WARSZTACIE', 46, 104, 520, 16, '600', F.sans, 'rgba(255,244,224,0.8)', 'left', 2);
  // miesiąc + rok
  const mi = v % 3;
  const monthName = T.calMonths[mi];
  const year = T.calYears[mi];
  const ms = fitText(ctx, S.en ? monthName : monthName, 46, 470, 640, 126, '800', F.sans, C.text, 'left');
  fitText(ctx, String(year), 956, 470, 260, 126, '800', F.sans, C.accent, 'right');
  line(ctx, 46, 496, 956, 496, C.text, 3);
  // siatka
  const m0 = mi === 0 ? 11 : mi - 1; // 11=grudzień, 0=styczeń, 1=luty
  const yy0 = mi === 0 ? 2026 : 2027;
  const firstDow = new Date(Date.UTC(yy0, m0, 1)).getUTCDay(); // 0=nd
  const startCol = (firstDow + 6) % 7; // poniedziałek pierwszy
  const daysInMonth = new Date(Date.UTC(yy0, m0 + 1, 0)).getUTCDate();
  const gx = 46, gw = 908, colW = gw / 7;
  const hy = 542;
  T.calWeekdays.forEach((wd, i) => {
    const cx = gx + colW * (i + 0.5);
    txt(ctx, wd.toUpperCase(), cx, hy, 24, '800', F.sans, i >= 5 ? C.accent : C.muted, 'center');
  });
  line(ctx, gx, hy + 18, gx + gw, hy + 18, C.text, 2.5);
  const rowTop = hy + 22, rowH = 120;
  const rows = Math.ceil((startCol + daysInMonth) / 7);
  for (let rI = 0; rI < 6; rI++) {
    if (rI > 0) line(ctx, gx, rowTop + rI * rowH, gx + gw, rowTop + rI * rowH, 'rgba(34,37,43,0.16)', 1.5);
  }
  const today = (mi === 0 && yy0 === 2026) ? 26 : (mi === 1 ? 14 : 8);
  for (let d = 1; d <= daysInMonth; d++) {
    const idx = startCol + d - 1;
    const col = idx % 7, row = Math.floor(idx / 7);
    const cx = gx + colW * (col + 0.5), cy = rowTop + row * rowH + 70;
    const weekend = col >= 5;
    if (d === today) {
      circle(ctx, cx, cy - 15, 42, C.accent);
      txt(ctx, String(d), cx, cy, 46, '800', F.sans, '#fff6e8', 'center');
    } else {
      txt(ctx, String(d), cx, cy, 46, weekend ? '800' : '700', F.sans, weekend ? C.accent : C.text, 'center');
    }
    // mała kreska pod datą (notes)
    line(ctx, cx - 22, cy + 20, cx + 22, cy + 20, 'rgba(34,37,43,0.10)', 1);
  }
  // notatki w wolnym miejscu (miesiące 4-5 tygodniowe)
  const gridEnd = rowTop + rows * rowH;
  const bandY = H - 112;
  if (bandY - gridEnd > 110) {
    const labelY = Math.max(gridEnd + 40, bandY - 146);
    fitTracked(ctx, S.en ? 'NOTES' : 'NOTATKI', 46, labelY, 300, 19, '800', F.sans, C.muted, 'left', 4);
    for (let i = 0; i < 3; i++) line(ctx, 46, labelY + 28 + i * 28, 680, labelY + 28 + i * 28, 'rgba(34,37,43,0.18)', 1.5);
  }
  // przypomnienie w wolnym dniu / stopka
  ctx.fillStyle = C.band; ctx.fillRect(0, bandY, 1000, 112);
  fitText(ctx, '„' + T.calQuote + '”', 46, bandY + 46, 620, 28, 'italic 700', F.serif, '#fff4e0', 'left');
  fitTracked(ctx, T.calFoot, 46, bandY + 86, 640, 20, '700', F.sans, 'rgba(255,244,224,0.85)', 'left', 3);
  ctx.save(); ctx.translate(888, bandY + 56); ctx.rotate(-0.08);
  ring(ctx, 0, 0, 46, 'rgba(255,244,224,0.85)', 4); ring(ctx, 0, 0, 36, 'rgba(255,244,224,0.5)', 2);
  txt(ctx, String(year).slice(2), 0, 12, 34, '800', F.sans, '#fff4e0', 'center');
  ctx.restore();
  // otwory na wieszak
  circle(ctx, 500, 22, 9, 'rgba(20,16,12,0.55)');
  grain(ctx, 1000, H, 0.035, key + '|grain');
}

// ---------------------------------------------------------------- menu (karta na stół)
const MENU_THEMES = [
  { bg: '#f5eddc', ink: '#2f241b', accent: '#b5542e', panel: '#fffaf0', line: '#c9b89d', dim: '#7a6a58' },
  { bg: '#17332c', ink: '#f1e8d0', accent: '#e0b04a', panel: '#1e4038', line: 'rgba(241,232,208,0.32)', dim: '#bfd0bf' }
];
function drawMenu(ctx, w, h, S, art) {
  const T = strings(S.lang);
  const v = art.variant % 2;
  const C = MENU_THEMES[v];
  const key = art.key;
  const H = Math.round(1000 * h / w * 100) / 100;
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, 1000, H);
  // ozdobna ramka
  strokeRR(ctx, 34, 34, 932, H - 68, 26, C.accent, 5);
  strokeRR(ctx, 52, 52, 896, H - 104, 18, C.line, 2);
  // nagłówek
  fitTracked(ctx, T.menuKicker, 500, 128, 760, 25, '800', F.sans, C.accent, 'center', 6);
  fitText(ctx, T.menuTitle, 500, 268, 780, 120, '700', F.serif, C.ink, 'center');
  line(ctx, 300, 306, 440, 306, C.accent, 2.5); star4(ctx, 500, 306, 13, C.accent); line(ctx, 560, 306, 700, 306, C.accent, 2.5);
  // sekcje
  let y = 366;
  const itemsBySection = [0, 1, 2].map((i) => T.menuItems[i].slice(0, 3));
  for (let s = 0; s < 3; s++) {
    fitTracked(ctx, T.menuSecs[s], 500, y, 600, 30, '800', F.sans, C.accent, 'center', 7);
    line(ctx, 110, y + 16, 890, y + 16, C.line, 1.5);
    y += 54;
    const items = itemsBySection[s];
    for (const it of items) {
      const name = it[0], price = it[1];
      txt(ctx, name, 116, y, 31, '700', F.serif, C.ink, 'left');
      txt(ctx, price, 884, y, 31, '800', F.serif, C.accent, 'right');
      setFont(ctx, 27, '700', F.serif);
      const nw = ctx.measureText(name).width;
      setFont(ctx, 27, '800', F.serif);
      const pw = ctx.measureText(price).width;
      // kropki między nazwą a ceną
      ctx.fillStyle = C.dim;
      const x0 = 116 + nw + 16, x1 = 884 - pw - 16;
      for (let dx = x0; dx < x1; dx += 14) { ctx.globalAlpha = 0.5; circle(ctx, dx, y - 6, 2, C.dim); }
      ctx.globalAlpha = 1;
      y += 54;
    }
    y += 36;
  }
  // stopka + filiżanka
  const fy = H - 176;
  line(ctx, 110, fy - 36, 890, fy - 36, C.line, 1.5);
  fitText(ctx, T.menuNote, 500, fy, 760, 22, 'italic 400', F.serif, C.dim, 'center');
  // filiżanka
  const cx = 430, cy = fy + 56;
  fillRR(ctx, cx - 34, cy - 6, 68, 46, 10, C.accent);
  ctx.beginPath(); ctx.arc(cx + 40, cy + 16, 20, -Math.PI / 2, Math.PI / 2); ctx.strokeStyle = C.accent; ctx.lineWidth = 8; ctx.stroke();
  fillRR(ctx, cx - 50, cy + 44, 100, 10, 5, C.ink);
  ctx.strokeStyle = C.dim; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 16, cy - 18); ctx.quadraticCurveTo(cx + i * 16 + 10, cy - 30, cx + i * 16, cy - 42); ctx.stroke(); }
  txt(ctx, T.menuFoot, 566, fy + 58, 27, 'italic 700', F.serif, C.ink, 'left', 'middle');
  grain(ctx, 1000, H, 0.03, key + '|grain');
}

// ---------------------------------------------------------------- oferta hotelowa (karta stojąca)
function drawHotelOffer(ctx, w, h, S, art) {
  const T = strings(S.lang);
  const key = art.key;
  const H = Math.round(1000 * h / w * 100) / 100;
  const themes = [
    { bg: '#f7f1e5', ink: '#2f241b', gold: '#a07a3c', dim: '#7a6a58', border: 'rgba(160,122,60,0.45)', foot: 'rgba(160,122,60,0.5)' },
    { bg: '#17332c', ink: '#f1e8d0', gold: '#e0b04a', dim: '#bfd0bf', border: 'rgba(224,176,74,0.45)', foot: 'rgba(224,176,74,0.5)' }
  ];
  const C = themes[art.variant % 2];
  const ink = C.ink, gold = C.gold, dim = C.dim;
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, 1000, H);
  strokeRR(ctx, 34, 34, 932, H - 68, 24, gold, 5);
  strokeRR(ctx, 54, 54, 892, H - 108, 16, C.border, 2);
  // delikatny nagłówek i ozdobny monogram
  fitTracked(ctx, T.hotelKicker, 500, 130, 760, 24, '800', F.sans, gold, 'center', 7);
  fitText(ctx, T.hotelTitle, 500, 270, 780, 112, '700', F.serif, ink, 'center');
  line(ctx, 300, 312, 430, 312, gold, 2.5);
  const cx0 = 500, cy0 = 312;
  ctx.beginPath(); ctx.moveTo(cx0, cy0 - 14); ctx.lineTo(cx0 + 14, cy0); ctx.lineTo(cx0, cy0 + 14); ctx.lineTo(cx0 - 14, cy0); ctx.closePath(); ctx.fillStyle = gold; ctx.fill();
  line(ctx, 570, 312, 700, 312, gold, 2.5);
  // lista świadczeń
  let y = 420;
  const items = T.hotelItems || [];
  items.forEach((it) => {
    ctx.beginPath(); ctx.arc(150, y - 9, 7, 0, Math.PI * 2); ctx.fillStyle = gold; ctx.fill();
    fitText(ctx, it, 500, y, 640, 38, '600', F.serif, ink, 'center');
    y += 96;
  });
  // stopka
  const fy = H - 170;
  line(ctx, 130, fy - 40, 870, fy - 40, C.foot, 1.5);
  fitText(ctx, T.hotelNote, 500, fy, 720, 25, 'italic 400', F.serif, dim, 'center');
  fitText(ctx, T.hotelFoot, 500, fy + 58, 720, 30, 'italic 700', F.serif, ink, 'center');
  grain(ctx, 1000, H, 0.025, key + '|grain');
}

// ---------------------------------------------------------------- tablica ogłoszeń
const BOARD_PAPERS = ['#f6e27a', '#fbf7ec', '#f4c7c3', '#c5dceb', '#d5e4bd', '#f7d9a8'];
const BOARD_PINS = ['#c9402f', '#2a5f9e', '#3f7a4f', '#d99a2b', '#7a4f9e'];
function drawNoticeboard(ctx, w, h, S, art) {
  const T = strings(S.lang);
  const key = art.key + '|board';
  const r = rng(key);
  const H = Math.round(1000 * h / w * 100) / 100;
  // korek
  ctx.fillStyle = '#c39355'; ctx.fillRect(0, 0, 1000, H);
  for (let i = 0; i < 900; i++) {
    const x = r() * 1000, y = r() * H, s = 2 + r() * 5;
    ctx.fillStyle = r() > 0.5 ? 'rgba(120,80,35,0.35)' : 'rgba(230,190,120,0.35)';
    ctx.fillRect(x, y, s, s * (0.6 + r()));
  }
  // rama drewniana
  const fw = 34;
  const wood = '#7d4f25', woodL = '#9a6533', woodD = '#5c3818';
  ctx.fillStyle = wood; ctx.fillRect(0, 0, 1000, fw); ctx.fillRect(0, H - fw, 1000, fw); ctx.fillRect(0, 0, fw, H); ctx.fillRect(1000 - fw, 0, fw, H);
  line(ctx, fw, fw, 1000 - fw, fw, woodL, 4); line(ctx, fw, fw, fw, H - fw, woodL, 4);
  line(ctx, 1000 - fw, fw, 1000 - fw, H - fw, woodD, 4); line(ctx, fw, H - fw, 1000 - fw, H - fw, woodD, 4);
  // cień wewnątrz ramy
  ctx.save(); ctx.globalAlpha = 0.25; ctx.fillStyle = '#2a1a0c';
  ctx.fillRect(fw, fw, 12, H - 2 * fw); ctx.fillRect(fw, fw, 1000 - 2 * fw, 10);
  ctx.restore();
  // nagłówek – taśma papierowa
  ctx.save();
  ctx.translate(500, 104); ctx.rotate(-0.018);
  ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
  fillRR(ctx, -330, -56, 660, 112, 8, '#fbf5e7');
  ctx.shadowColor = 'transparent';
  fitTracked(ctx, T.boardTitle, 0, 2, 580, 52, '900', F.sans, '#2a2118', 'center', 3);
  fitText(ctx, T.boardSub, 0, 34, 480, 22, 'italic 600', F.serif, '#8a5a3a', 'center');
  ctx.restore();
  // pinezki w narożnikach taśmy
  circle(ctx, 190, 82, 9, '#c9402f'); circle(ctx, 810, 82, 9, '#2a5f9e');
  // notki
  const noteDefs = [
    { x: 202, y: 292, w: 238, h: 196, rot: -0.055 },
    { x: 498, y: 282, w: 244, h: 204, rot: 0.035 },
    { x: 792, y: 304, w: 252, h: 196, rot: -0.03 },
    { x: 258, y: 552, w: 270, h: 188, rot: 0.04 },
    { x: 566, y: 556, w: 252, h: 178, rot: -0.04 },
    { x: 838, y: 552, w: 208, h: 172, rot: 0.055 }
  ];
  const notes = T.boardNotes;
  noteDefs.forEach((nd, i) => {
    const data = notes[i % notes.length];
    const paper = BOARD_PAPERS[(i + (art.variant || 0)) % BOARD_PAPERS.length];
    const pin = BOARD_PINS[(i + art.variant) % BOARD_PINS.length];
    ctx.save();
    ctx.translate(nd.x + (r() - 0.5) * 14, nd.y + (r() - 0.5) * 10);
    ctx.rotate(nd.rot + (r() - 0.5) * 0.03);
    // cień
    ctx.save(); ctx.shadowColor = 'rgba(30,18,8,0.45)'; ctx.shadowBlur = 16; ctx.shadowOffsetX = 4; ctx.shadowOffsetY = 8;
    fillRR(ctx, -nd.w / 2, -nd.h / 2, nd.w, nd.h, 6, paper);
    ctx.restore();
    // zgięty róg
    ctx.save();
    ctx.beginPath(); ctx.moveTo(nd.w / 2 - 28, -nd.h / 2); ctx.lineTo(nd.w / 2, -nd.h / 2 + 28); ctx.lineTo(nd.w / 2, -nd.h / 2); ctx.closePath();
    ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fill(); ctx.restore();
    // linie zeszytu
    ctx.strokeStyle = 'rgba(60,45,25,0.12)'; ctx.lineWidth = 1.5;
    for (let ly = -nd.h / 2 + 64; ly < nd.h / 2 - 18; ly += 26) { ctx.beginPath(); ctx.moveTo(-nd.w / 2 + 18, ly); ctx.lineTo(nd.w / 2 - 18, ly); ctx.stroke(); }
    // nagłówek notki
    const hs = fitTracked(ctx, data[0], -nd.w / 2 + 18, -nd.h / 2 + 42, nd.w - 36, 24, '900', F.sans, '#2a2118', 'left', 1.2);
    line(ctx, -nd.w / 2 + 18, -nd.h / 2 + 52, -nd.w / 2 + 30 + Math.min(nd.w - 36, hs), -nd.h / 2 + 52, pin, 3.5);
    // treść
    paragraph(ctx, data[1], -nd.w / 2 + 18, -nd.h / 2 + 82, nd.w - 36, 19, 25, '500', F.serif, '#2f2920', 4);
    // pinezka
    circle(ctx, 0, -nd.h / 2 + 14, 12, '#3a2a1c');
    circle(ctx, 0, -nd.h / 2 + 13, 10, pin);
    circle(ctx, -3, -nd.h / 2 + 10, 3.5, 'rgba(255,255,255,0.55)');
    ctx.restore();
  });
  // dolna taśma z mottem
  ctx.save(); ctx.translate(500, H - 64); ctx.rotate(0.012);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
  fillRR(ctx, -270, -27, 540, 54, 6, '#2f4058'); ctx.restore();
  fitTracked(ctx, T.boardFooter, 0, 8, 480, 22, '700', F.sans, '#f4ecd9', 'center', 2);
  ctx.restore();
  // spinacze / sznurek między notkami
  ctx.strokeStyle = 'rgba(70,45,20,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(202, 210); ctx.quadraticCurveTo(480, 150, 792, 210); ctx.stroke();
  grain(ctx, 1000, H, 0.04, key + '|grain');
}

const DRAW = {
  'poster-film': drawFilmPoster, 'poster-concert': drawConcertPoster, 'poster-exhibition': drawExhibitionPoster, 'poster-type': drawTypePoster,
  newspaper: drawNewspaper, magazine: drawMagazine, calendar: drawCalendar, menu: drawMenu, 'hotel-offer': drawHotelOffer, noticeboard: drawNoticeboard
};

export function printStrings(lang) { return strings(lang); }
export function printAspect(art) {
  const a = parsePrintArt(art); const p = PRINT_PIXELS[a.kind];
  return p ? p[0] / p[1] : 0.714;
}

// Rysuje grafikę na podanym canvasie (ctx opcjonalnie — np. do testów).
export function drawPrintCanvas(art, canvas, opts) {
  const o = opts || {};
  const a = parsePrintArt(art);
  if (!canvas) return null;
  const px = PRINT_PIXELS[a.kind] || PRINT_PIXELS['poster-type'];
  if (!canvas.width) canvas.width = px[0];
  if (!canvas.height) canvas.height = px[1];
  const ctx = o.ctx || (canvas.getContext ? canvas.getContext('2d') : null);
  if (!ctx) return canvas;
  const w = Math.max(1, canvas.width), h = Math.max(1, canvas.height);
  const lang = String(o.lang || getLang() || 'pl').toLowerCase().indexOf('en') === 0 ? 'en' : 'pl';
  const S = { lang, en: lang === 'en' };
  ctx.save();
  ctx.scale(w / 1000, w / 1000);
  (DRAW[a.kind] || drawTypePoster)(ctx, w, h, S, a);
  ctx.restore();
  return canvas;
}

// Tworzy nowy canvas z grafiką (w przeglądarce; w testach stub document.createElement).
export function createPrintCanvas(art, opts) {
  const a = parsePrintArt(art);
  const px = PRINT_PIXELS[a.kind] || PRINT_PIXELS['poster-type'];
  const o = opts || {};
  const canvas = document.createElement('canvas');
  canvas.width = o.width || px[0]; canvas.height = o.height || px[1];
  const ctx = canvas.getContext ? canvas.getContext('2d') : null;
  if (ctx && o.ctx) return drawPrintCanvas(art, canvas, { ctx: o.ctx, lang: o.lang });
  return drawPrintCanvas(art, canvas, { lang: o.lang });
}

const texCache = new Map();
export function clearPrintTextures() { texCache.forEach((t) => { if (t && t.dispose) t.dispose(); }); texCache.clear(); }
// Tekstura CanvasTexture dla grafiki (cache wg art+lang); kopiuj przed zmianą repeat/offset.
export function printTexture(art, lang) {
  const a = parsePrintArt(art);
  const l = String(lang || getLang() || 'pl').toLowerCase().indexOf('en') === 0 ? 'en' : 'pl';
  const key = a.key + '|' + l;
  let t = texCache.get(key);
  if (!t) {
    const c = createPrintCanvas(a.key, { lang: l });
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.flipY = true; // S407: plakaty/grafiki na ścianie — góra canvasu = góra płaszczyzny (v=1)
    t.needsUpdate = true;
    texCache.set(key, t);
  }
  return t;
}
