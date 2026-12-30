import * as store from './store.js';
import { windowDims } from './window-types.js';
import { tIn } from './i18n.js';

// Dekoracje: modele GLB (public/models/*.glb) zamiast paneli.
// height — docelowa wysokość (oś Y) w mm; flat — płaski obiekt skalowany szerokością (oś X).
export const DECORATIONS = [
  // Kwiatek: S299 — live = kalanchoe (różowe kwiaty, 353 mm), render = różowy storczyk w doniczce (tryb Foto/raytrace i eksport GLB).
  { id: 'kwiatek', cat: 'plants', labelKey: 'dec.kwiatek', icon: '🪴', model: 'kwiatek.glb', renderModel: 'kwiatek-render.glb', height: 450 },
  { id: 'donica', cat: 'plants', labelKey: 'dec.donica', icon: '🏺', model: 'donica.glb', height: 500 },
  // Monstery doniczkowe. S299: monstera-duza i monstera-mala to własne modele proceduralne z Blendera (licencja projektu; liście z nacięciami
  // i dziurami, żyłki + normal mapy, ceramiczna doniczka) — zastąpiły modele Quaternius/Isa Lousberg z Poly Pizza.
  // Docelowa wysokość 1200 mm (regał ~1800, sofa ~800) — roślina nie dominuje salonu; scene.js ogranicza X/Z do 1000 mm.
  { id: 'monstera-duza', cat: 'plants', labelKey: 'dec.monsteraDuza', icon: '🪴', model: 'monstera-duza.glb', height: 1200, width: 1200, depth: 1200 },
  // S276: monstera srednia - proceduralna (lepsze liscie/kolor, uwaga 20261225-131510-515a) zamiast GLB
  { id: 'monstera-srednia', cat: 'plants', labelKey: 'dec.monsteraSrednia', icon: '🪴', proc: 'monstera', height: 1000, width: 900, depth: 900 },
  { id: 'monstera-mala', cat: 'plants', labelKey: 'dec.monsteraMala', icon: '🪴', model: 'monstera-mala.glb', height: 600, width: 600, depth: 510 },
  { id: 'telewizor', cat: 'electronics', labelKey: 'dec.telewizor', icon: '📺', model: 'telewizor.glb', height: 600 },
  { id: 'telewizor-32', cat: 'electronics', labelKey: 'dec.telewizor32', icon: '📺', model: 'telewizor.glb', height: 440 },
  { id: 'telewizor-65', cat: 'electronics', labelKey: 'dec.telewizor65', icon: '📺', model: 'telewizor.glb', height: 860 },
  { id: 'telewizor-75', cat: 'electronics', labelKey: 'dec.telewizor75', icon: '📺', model: 'telewizor.glb', height: 960 },
  { id: 'mikrofalowka', cat: 'appliances', labelKey: 'dec.mikrofalowka', icon: '♨️', model: 'mikrofalowka.glb', height: 300 },
  // Obrazy w ramie z passe-partout: 4 domyślne warianty graficzne + własne zdjęcie (panel właściwości).
  { id: 'obraz', cat: 'walldecor', labelKey: 'dec.obraz', icon: '🖼️', proc: 'painting', art: 'abstract', width: 600, height: 780, depth: 42, wallMount: true },
  { id: 'obraz-botanika', cat: 'walldecor', labelKey: 'dec.obrazBotanika', icon: '🖼️', proc: 'painting', art: 'botanical', width: 600, height: 780, depth: 42, wallMount: true },
  { id: 'obraz-geometryczny', cat: 'walldecor', labelKey: 'dec.obrazGeometryczny', icon: '🖼️', proc: 'painting', art: 'geometric', width: 600, height: 780, depth: 42, wallMount: true },
  { id: 'obraz-pejzaz', cat: 'walldecor', labelKey: 'dec.obrazPejzaz', icon: '🖼️', proc: 'painting', art: 'landscape', width: 600, height: 780, depth: 42, wallMount: true },
  // S328: grafiki 2D z print-art.js (canvas 2D → CanvasTexture) — plakaty, gazeta, magazyn, kalendarz, menu, tablica ogłoszeń.
  // Warianty: art = 'rodzaj#numer' (patrz PRINT_VARIANTS w print-art.js); bez prawdziwych marek/logotypów.
  { id: 'plakat-filmowy', cat: 'walldecor', labelKey: 'dec.plakatFilmowy', icon: '🎬', proc: 'print', art: 'poster-film#0', frame: 'black', width: 500, height: 700, depth: 28, wallMount: true, keywords: 'plakat filmowy kino poster film movie plakat' },
  { id: 'plakat-filmowy-2', cat: 'walldecor', labelKey: 'dec.plakatFilmowy2', icon: '🎬', proc: 'print', art: 'poster-film#1', frame: 'black', width: 500, height: 700, depth: 28, wallMount: true, keywords: 'plakat filmowy kino poster film movie plakat' },
  { id: 'plakat-koncert', cat: 'walldecor', labelKey: 'dec.plakatKoncert', icon: '🎸', proc: 'print', art: 'poster-concert#0', frame: 'black', width: 500, height: 700, depth: 28, wallMount: true, keywords: 'plakat koncertowy koncert muzyka gig poster live' },
  { id: 'plakat-koncert-2', cat: 'walldecor', labelKey: 'dec.plakatKoncert2', icon: '🎸', proc: 'print', art: 'poster-concert#1', frame: 'black', width: 500, height: 700, depth: 28, wallMount: true, keywords: 'plakat koncertowy koncert muzyka gig poster live' },
  { id: 'plakat-wystawa', cat: 'walldecor', labelKey: 'dec.plakatWystawa', icon: '🎨', proc: 'print', art: 'poster-exhibition#0', frame: 'wood', width: 500, height: 700, depth: 28, wallMount: true, keywords: 'plakat wystawa galeria sztuka exhibition art poster' },
  { id: 'plakat-wystawa-2', cat: 'walldecor', labelKey: 'dec.plakatWystawa2', icon: '🎨', proc: 'print', art: 'poster-exhibition#1', frame: 'wood', width: 500, height: 700, depth: 28, wallMount: true, keywords: 'plakat wystawa galeria sztuka exhibition art poster' },
  { id: 'plakat-typografia', cat: 'walldecor', labelKey: 'dec.plakatTypografia', icon: '🪚', proc: 'print', art: 'poster-type#0', frame: 'wood', width: 500, height: 700, depth: 28, wallMount: true, keywords: 'plakat typograficzny stolarz meble na wymiar typography poster' },
  { id: 'plakat-typografia-2', cat: 'walldecor', labelKey: 'dec.plakatTypografia2', icon: '🪚', proc: 'print', art: 'poster-type#1', frame: 'black', width: 500, height: 700, depth: 28, wallMount: true, keywords: 'plakat typograficzny stolarz meble na wymiar typography poster' },
  // S328: gazeta i magazyn leżące na blacie (stos kartek + okładka/pierwsza strona).
  { id: 'gazeta', cat: 'decor', labelKey: 'dec.gazeta', icon: '📰', proc: 'print', art: 'newspaper#0', width: 420, height: 12, depth: 297, keywords: 'gazeta dziennik newspaper prasa gazetka' },
  { id: 'magazyn', cat: 'decor', labelKey: 'dec.magazyn', icon: '📖', proc: 'print', art: 'magazine#0', width: 210, height: 12, depth: 280, keywords: 'magazyn czasopismo okładka magazine cover prasa' },
  // S328: kalendarz ścienny (miesiąc + siatka dni), tablica ogłoszeń i karta dań (stojąca A-frame).
  { id: 'kalendarz-scienny', cat: 'walldecor', labelKey: 'dec.kalendarzScienny', icon: '📅', proc: 'print', art: 'calendar#0', frame: 'wood', width: 420, height: 600, depth: 26, wallMount: true, keywords: 'kalendarz ścienny calendar miesiąc data' },
  { id: 'tablica-ogloszen', cat: 'walldecor', labelKey: 'dec.tablicaOgloszen', icon: '📌', proc: 'print', art: 'noticeboard#0', frame: 'wood', width: 800, height: 600, depth: 32, wallMount: true, keywords: 'tablica ogłoszeń korek cork notice board pinezki' },
  { id: 'menu-kawiarnia', cat: 'decor', labelKey: 'dec.menuKawiarnia', icon: '☕', proc: 'print', art: 'menu#0', width: 150, height: 205, depth: 90, keywords: 'menu karta dań kawiarnia restauracja cennik menu card' },
  // S374: karta oferty hotelowej (stojąca A-frame, jak menu) — uwaga 20261227-075831-9a07
  { id: 'oferta-hotelowa', cat: 'decor', labelKey: 'dec.ofertaHotelowa', icon: '🛎️', proc: 'print', art: 'hotel-offer#0', width: 210, height: 287, depth: 90, keywords: 'oferta hotelowa hotel cennik karta pobyt recepcja' },
  { id: 'wazon', cat: 'decor', labelKey: 'dec.wazon', icon: '🏺', model: 'wazon.glb', height: 300, rot: { ry: 90 } },
  // Wazon z kwiatami: S299 — własne bukiety róż w szklanym wazonie (Blender, proceduralne PBR): live = 9 róż, render = 13 róż (gęstszy, tryb Foto/raytrace/eksport).
  { id: 'wazon-kwiaty', cat: 'plants', labelKey: 'dec.wazonKwiaty', icon: '💐', model: 'wazon-kwiaty.glb', renderModel: 'wazon-kwiaty-render.glb', height: 480 },
  // S299: rośliny dekoracyjne premium — własne modele proceduralne z Blendera (liście z żyłkami + normal mapy, ceramika, szkło, PBR, tekstury w GLB).
  // Storczyk (Phalaenopsis) w ceramicznej doniczce — na komodę, stolik, parapet; wysokość 600 mm.
  { id: 'storczyk', cat: 'plants', labelKey: 'dec.storczyk', icon: '🌸', model: 'storczyk.glb', height: 600, width: 420, depth: 420, keywords: 'storczyk orchidea phalaenopsis orchid kwiat doniczka roslina' },
  // Skrzydłokwiat (Spathiphyllum) — białe spathe i ciemne, błyszczące liście; 800 mm.
  { id: 'skrzydlokwiat', cat: 'plants', labelKey: 'dec.skrzydlokwiat', icon: '🌿', model: 'skrzydlokwiat.glb', height: 800, width: 600, depth: 600, keywords: 'skrzydlokwiat peace lily spathiphyllum bialy kwiat roslina doniczkowa' },
  // Palma areka (Areca) — pierzaste liście, roślina podłogowa; 1050 mm (model 1,31 m; szerokość ~1,02 m).
  { id: 'palma', cat: 'plants', labelKey: 'dec.palma', icon: '🌴', model: 'palma.glb', height: 1050, width: 1020, depth: 1020, keywords: 'palma areka palm areca roslina podlogowa drzewko' },
  // Fikus (Ficus elastica, guma) — duże, skórzaste, błyszczące liście na zdrewniałym pniu; 1400 mm.
  { id: 'fikus', cat: 'plants', labelKey: 'dec.fikus', icon: '🌳', model: 'fikus.glb', height: 1400, width: 850, depth: 850, keywords: 'fikus guma elastica rubber plant drzewko roslina duza' },
  // Suchiatki (trawa pampasowa) w ceramicznym wazonie — suszone, puszyste pióropusze; 1300 mm.
  { id: 'suchiatki', cat: 'plants', labelKey: 'dec.suchiatki', icon: '🌾', model: 'suchiatki.glb', height: 1300, width: 650, depth: 650, keywords: 'suchiatki pampas trawa pampasowa dried plume wazon suszone' },
  // S299 f2: sprzęt kuchenny na blat (własne modele proceduralne z Blendera, PBR, tekstury w GLB, podstawa y=0) — nazwy generyczne, bez marek.
  // Robot kuchenny typu „wszystko w jednym” (miska stalowa, pokrywka z miarką, pochylony ekran dotykowy); 378 mm.
  { id: 'robot-kuchenny', cat: 'appliances', labelKey: 'dec.robotKuchenny', icon: '🍲', model: 'robot-kuchenny.glb', height: 380, width: 330, depth: 360, keywords: 'robot kuchenny termomix thermomix kuchnia gotowanie AGD miska' },
  // Mikser planetarny z misą stalową i trzepaczką; 352 mm.
  { id: 'mikser', cat: 'appliances', labelKey: 'dec.mikser', icon: '🥣', model: 'mikser.glb', height: 360, width: 270, depth: 335, keywords: 'mikser planetarny robot mieszadlo trzepaczka kuchnia AGD' },
  // Airfryer — frytkownica beztłuszczowa z koszykiem i panelem dotykowym; 310 mm.
  { id: 'airfryer', cat: 'appliances', labelKey: 'dec.airfryer', icon: '🍟', model: 'airfryer.glb', height: 310, width: 270, depth: 380, keywords: 'airfryer frytkownica beztluszczowa kuchnia AGD koszyk' },
  // Blender kielichowy — szklany dzban, czarna pokrywka, stalowe noże; 364 mm.
  { id: 'blender', cat: 'appliances', labelKey: 'dec.blender', icon: '🥤', model: 'blender.glb', height: 365, width: 195, depth: 180, keywords: 'blender kielichowy koktajl smoothie kuchnia AGD' },
  // Suszarka do włosów (różowo-miedziana) — 163 mm wysokości, 200 mm długości.
  { id: 'suszarka-do-wlosow', cat: 'bathroom', labelKey: 'dec.suszarkaDoWlosow', icon: '💨', model: 'suszarka-do-wlosow.glb', height: 165, width: 200, depth: 100, keywords: 'suszarka do wlosow fryzjer lazienka kosmetyki' },
  // Patelnia 26 cm z długim uchwytem (powłoka nieprzywierająca); 470 × 275 mm.
  { id: 'patelnia', cat: 'kitchenware', labelKey: 'dec.patelnia', icon: '🍳', model: 'patelnia.glb', height: 85, width: 475, depth: 275, keywords: 'patelnia kuchnia smazenie nieprzywierajaca' },
  // Garnek 24 cm z pokrywką (szkło + stal, czarny uchwyt); 195 mm.
  { id: 'garnek', cat: 'kitchenware', labelKey: 'dec.garnek', icon: '🥘', model: 'garnek.glb', height: 195, width: 315, depth: 250, keywords: 'garnek z pokrywka kuchnia gotowanie stalowy' },
  // S299 f2: siedziska — style generyczne (bez marek w id/etykietach): krzesła, stołek barowy, fotel.
  { id: 'krzeslo-tapicerowane', cat: 'furniture', labelKey: 'dec.krzesloTapicerowane', icon: '🪑', model: 'krzeslo-tapicerowane.glb', height: 870, width: 460, depth: 495, keywords: 'krzeslo tapicerowane jadalniane miekkie tkanina' },
  { id: 'krzeslo-rattan', cat: 'furniture', labelKey: 'dec.krzesloRattan', icon: '🪑', model: 'krzeslo-rattan.glb', height: 895, width: 460, depth: 515, keywords: 'krzeslo rattan plecionka wiklina boho jadalniane' },
  { id: 'krzeslo-drewniane', cat: 'furniture', labelKey: 'dec.krzesloDrewniane', icon: '🪑', model: 'krzeslo-drewniane.glb', height: 930, width: 440, depth: 470, keywords: 'krzeslo drewniane klasyczne jadalniane debowe' },
  { id: 'krzeslo-biurowe-ergonomiczne', cat: 'office', labelKey: 'dec.krzesloBiuroweErgonomiczne', icon: '💺', model: 'krzeslo-biurowe-ergonomiczne.glb', height: 1050, width: 720, depth: 665, keywords: 'krzeslo biurowe ergonomiczne obrotowe podlokietniki zaglowek biuro' },
  { id: 'stolek-barkowy', cat: 'furniture', labelKey: 'dec.stolekBarkowy', icon: '🪑', model: 'stolek-barkowy.glb', height: 750, width: 400, depth: 400, keywords: 'stolek barowy hoker wysoki drewniany podnozek' },
  { id: 'fotel-nowoczesny', cat: 'furniture', labelKey: 'dec.fotelNowoczesny', icon: '🛋️', model: 'fotel-nowoczesny.glb', height: 860, width: 910, depth: 820, keywords: 'fotel nowoczesny lounge uszatka boucle salon' },
  // S299 f2: drobne dekoracje — świece, dyfuzor, kosz, ceramika, tacka (własne modele GLB).
  { id: 'swiece', cat: 'decor', labelKey: 'dec.swiece', icon: '🕯️', model: 'swiece.glb', height: 160, width: 265, depth: 265, keywords: 'swiece swieczki zapachowe wosk kompozycja nastroj' },
  { id: 'dyfuzor-zapachowy', cat: 'decor', labelKey: 'dec.dyfuzorZapachowy', icon: '🧴', model: 'dyfuzor-zapachowy.glb', height: 340, width: 160, depth: 150, keywords: 'dyfuzor zapachowy patyczki olejek aromaterapia' },
  { id: 'kosz-wiklinowy', cat: 'decor', labelKey: 'dec.koszWiklinowy', icon: '🧺', model: 'kosz-wiklinowy.glb', height: 430, width: 530, depth: 420, keywords: 'kosz wiklinowy pleciony wiklina przechowywanie boho' },
  { id: 'kubek', cat: 'kitchenware', labelKey: 'dec.kubek', icon: '☕', model: 'kubek.glb', height: 100, width: 130, depth: 90, keywords: 'kubek filizanka ceramiczny herbata kawa' },
  { id: 'dzbanek', cat: 'kitchenware', labelKey: 'dec.dzbanek', icon: '🫖', model: 'dzbanek.glb', height: 260, width: 235, depth: 185, keywords: 'dzbanek ceramiczny woda lemonada stol' },
  { id: 'tacka', cat: 'kitchenware', labelKey: 'dec.tacka', icon: '🍽️', model: 'tacka.glb', height: 45, width: 545, depth: 300, keywords: 'tacka drewniana serwowanie sniadanie uchwyty' },
  // Wystrój kuchni/salonu (GLB, Poly Pizza) — deska, pieczywo, ekspresy, kwiaty, owoce, butelka, czajnik, talerze, pieprz, słoik.
  { id: 'deska-do-krojenia', cat: 'kitchenware', labelKey: 'dec.deskaDoKrojenia', icon: '🪵', model: 'deska-do-krojenia.glb', height: 34, width: 480, depth: 255 },
  { id: 'chleb', cat: 'kitchenware', labelKey: 'dec.chleb', icon: '🍞', model: 'chleb.glb', height: 100, width: 110, depth: 240 },
  { id: 'ekspres-do-kawy', cat: 'appliances', labelKey: 'dec.ekspresDoKawy', icon: '☕', model: 'ekspres-do-kawy.glb', height: 320, width: 340, depth: 290 },
  { id: 'ekspres-przelewowy', cat: 'appliances', labelKey: 'dec.ekspresPrzelewowy', icon: '☕', model: 'ekspres-przelewowy.glb', height: 360, width: 190, depth: 320 },
  { id: 'kwiaty-w-wazonie', cat: 'plants', labelKey: 'dec.kwiatyWWazonie', icon: '💐', model: 'kwiaty-w-wazonie.glb', height: 420, width: 300, depth: 160 },
  { id: 'miska-z-owocami', cat: 'kitchenware', labelKey: 'dec.miskaZOwocami', icon: '🍎', model: 'miska-z-owocami.glb', height: 180, width: 190, depth: 180 },
  { id: 'butelka-wina', cat: 'kitchenware', labelKey: 'dec.butelkaWina', icon: '🍷', model: 'butelka-wina.glb', height: 310, width: 85, depth: 85 },
  { id: 'czajnik-tradycyjny', cat: 'kitchenware', labelKey: 'dec.czajnikTradycyjny', icon: '🫖', model: 'czajnik-tradycyjny.glb', height: 230, width: 220, depth: 175 },
  { id: 'stos-talerzy', cat: 'kitchenware', labelKey: 'dec.stosTalerzy', icon: '🍽️', model: 'stos-talerzy.glb', height: 100, width: 200, depth: 200 },
  { id: 'mlynek-do-pieprzu', cat: 'kitchenware', labelKey: 'dec.mlynekDoPieprzu', icon: '🧂', model: 'mlynek-do-pieprzu.glb', height: 200, width: 60, depth: 60 },
  { id: 'sloik', cat: 'kitchenware', labelKey: 'dec.sloik', icon: '🫙', model: 'sloik.glb', height: 160, width: 100, depth: 100 },
  { id: 'poduszki', cat: 'textiles', labelKey: 'dec.poduszki', icon: '🛋️', model: 'poduszki.glb', height: 150 },
  { id: 'dywan', cat: 'textiles', labelKey: 'dec.dywan', icon: '🧶', proc: 'wow-rug', flat: true, width: 1600, height: 15, depth: 2200, color: '#d9cebc' }, // S438: tkany dywan z lnu (cień, splot, lamówka, frędzle)
    { id: 'dywan-oliwka', cat: 'textiles', labelKey: 'dec.dywanOliwka', icon: '🧶', proc: 'wow-rug', flat: true, width: 1600, height: 15, depth: 2200, color: '#6f7c4d', keywords: 'dywan oliwka tkany splot' }, // S438: wariant oliwkowy
    { id: 'dywan-kilim', cat: 'textiles', labelKey: 'dec.dywanKilim', icon: '🧶', proc: 'wow-kilim', flat: true, width: 1600, height: 15, depth: 2200, color: '#b5643c', keywords: 'dywan kilim wzorzysty geometryczny terakota oliwka' }, // S438: wzorzysty kilim
  { id: 'laptop', cat: 'electronics', labelKey: 'dec.laptop', icon: '💻', model: 'laptop.glb', height: 200 },
  // S374: pilot do TV (leżący na blacie) — uwagi 20261227-075831-9a07 i 20261227-080005-c0f7
  { id: 'pilot', cat: 'electronics', labelKey: 'dec.pilot', icon: '📱', proc: 'pilot', width: 55, height: 18, depth: 175, keywords: 'pilot do tv remote kontrolka sterowanie tv' },
  { id: 'ksiazka', cat: 'office', labelKey: 'dec.ksiazka', icon: '📕', model: 'ksiazka.glb', height: 250 },
  { id: 'ksiazki', cat: 'office', labelKey: 'dec.ksiazki', icon: '📚', proc: 'wow-books', height: 180, width: 230, depth: 170, keywords: 'ksiazki stos książki mono ecru oliwka grafit' }, // S402: monochromatyczny stos (koniec RGB)
  // S402: gałąź oliwna w wazonie ecru (zieleń zamiast białych storczyków/róż), misa z oliwkami i ceramiczne dozowniki.
  { id: 'galaz-oliwna', cat: 'plants', labelKey: 'dec.galazOliwna', icon: '🫒', proc: 'wow-olive-branch', color: '#d8c7ae', width: 300, height: 540, depth: 260, keywords: 'gałąź oliwna oliwka zieleń wazon ecru eukaliptus' },
  { id: 'miska-oliwki', cat: 'kitchenware', labelKey: 'dec.miskaOliwki', icon: '🫒', proc: 'wow-bowl', fill: 'olives', color: '#d8c7ae', width: 300, height: 130, depth: 300, keywords: 'misa oliwki owoce ecru ceramika' },
  { id: 'dozownik-grafit', cat: 'bathroom', labelKey: 'dec.dozownikGrafit', icon: '🧴', proc: 'wow-bottle', color: '#3b3c38', width: 110, height: 230, depth: 110, keywords: 'dozownik mydło grafit ceramika łazienka' },
  { id: 'dozownik-ecru', cat: 'bathroom', labelKey: 'dec.dozownikEcru', icon: '🧴', proc: 'wow-bottle', color: '#d8c7ae', width: 110, height: 230, depth: 110, keywords: 'dozownik mydło ecru ceramika łazienka' },
  // S739: krwisto-czerwone dekoracje (blood red #8B0000–#A31515) — wazon, misa, świece, kwiaty (proceduralne wow-*)
  { id: 'wazon-krwisty', cat: 'decor', labelKey: 'dec.wazonKrwisty', icon: '🏺', proc: 'wow-vase', color: '#8b0000', width: 220, height: 400, depth: 220, keywords: 'wazon krwisto-czerwony czerwony bordowy blood red crimson vase ceramika' },
  { id: 'misa-krwista', cat: 'kitchenware', labelKey: 'dec.misaKrwista', icon: '🥣', proc: 'wow-bowl', color: '#a31515', width: 300, height: 120, depth: 300, keywords: 'misa krwisto-czerwona czerwona bordowa blood red crimson bowl ceramika owoce' },
  { id: 'swiece-krwiste', cat: 'decor', labelKey: 'dec.swieceKrwiste', icon: '🕯️', proc: 'wow-candle', color: '#8b0000', width: 270, height: 170, depth: 190, keywords: 'swiece swieczki krwisto-czerwone czerwone blood red crimson candle wosk nastroj' },
  { id: 'kwiaty-krwiste', cat: 'plants', labelKey: 'dec.kwiatyKrwiste', icon: '💐', proc: 'wow-red-flowers', color: '#8b0000', width: 320, height: 560, depth: 280, keywords: 'kwiaty krwisto-czerwone czerwone roze bukiet wazon blood red crimson flowers roses' },
  // S199: lampka.glb - przycięty kabel poniżej podstawy (model stał w powietrzu o wysokość kabla).
  { id: 'lampka', cat: 'lighting', labelKey: 'dec.lampka', icon: '💡', model: 'lampka.glb', height: 450 },
  // S199: nowe lampy dekoracyjne (proceduralne) - kinkiet, lampa podłogowa, lampka salonowa, plafon ring.
  { id: 'kinkiet', cat: 'lighting', labelKey: 'dec.kinkiet', icon: '💡', proc: 'wall-lamp', keywords: 'kinkiet lampa scienna wall lamp sconce bedroom', width: 180, height: 300, depth: 150, wallMount: true, mountBottom: 1000 },
  { id: 'pasek-led', cat: 'lighting', labelKey: 'dec.pasekLed', icon: '💡', proc: 'led-strip', keywords: 'pasek led lampa nad lustrem podswietlenie led strip mirror light', width: 600, height: 60, depth: 40, wallMount: true, mountBottom: 2000 },
  { id: 'lampa-podlogowa', cat: 'lighting', labelKey: 'dec.lampaPodlogowa', icon: '💡', proc: 'floor-lamp', keywords: 'lampa podlogowa stojaca floor lamp salon', width: 420, height: 1650, depth: 420 },
  { id: 'lampka-salonowa', cat: 'lighting', labelKey: 'dec.lampkaSalonowa', icon: '💡', proc: 'table-lamp', keywords: 'lampka salonowa stolowa table lamp classic', width: 300, height: 500, depth: 300 },
  { id: 'plafon-ring', cat: 'lighting', labelKey: 'dec.plafonRing', icon: '💡', proc: 'ceiling-ring', keywords: 'plafon ring lampa sufitowa nowoczesna led ceiling lamp modern', hanging: true, width: 520, height: 320, depth: 520 },
  { id: 'krzeslo-model', cat: 'furniture', labelKey: 'dec.krzeslo', icon: '🪑', model: 'krzeslo-model.glb', height: 900 },
  { id: 'fotel-biurowy', cat: 'office', labelKey: 'dec.fotelBiurowy', icon: '🪑', model: 'fotel-biurowy.glb', height: 900 },
  { id: 'lampa-sufitowa', cat: 'lighting', labelKey: 'dec.lampaSufitowa', icon: '💡', model: 'lampa-sufitowa.glb', hanging: true, height: 450 },
  { id: 'kuchenka-indukcyjna', cat: 'appliances', labelKey: 'dec.kuchenkaIndukcyjna', icon: '🍳', proc: 'cooktop', width: 600, height: 40, depth: 520 },
  { id: 'zlew', cat: 'appliances', labelKey: 'dec.zlew', icon: '🚰', proc: 'sink', width: 560, height: 200, depth: 480 },
  { id: 'lodowka', cat: 'appliances', labelKey: 'dec.lodowka', icon: '🧊', proc: 'fridge', width: 600, height: 1800, depth: 650 },
  { id: 'okap', cat: 'appliances', labelKey: 'dec.okap', icon: '💨', proc: 'hood', keywords: 'okap komin kominowy kominkowy wolnostojacy chimney hood', width: 600, height: 950, depth: 520 },
  { id: 'okap-podszafkowy', cat: 'appliances', labelKey: 'dec.okapPodszafkowy', icon: '💨', proc: 'hoodbuilt', width: 600, height: 62, depth: 460 },
  // S236: okap wyspowy (sufitowy, komin + 4 linki) i hoker barowy do wyspy / półwyspu.
  { id: 'okap-wyspowy', cat: 'appliances', labelKey: 'dec.okapWyspowy', icon: '💨', proc: 'hood-island', keywords: 'okap wyspowy sufitowy wyspa island hood ceiling', width: 900, height: 900, depth: 500 },
// S496: okap downdraft (wysuwany z blatu) i zlew farmhouse (belfast, widoczny fartuch z przodu).
{ id: 'okap-downdraft', cat: 'appliances', labelKey: 'dec.okapDowndraft', icon: '⬆️', proc: 'hood-downdraft', keywords: 'okap downdraft wysuwany z blatu kuchenny downdraft hood retractable', width: 900, height: 850, depth: 140 },
{ id: 'zlew-farmhouse', cat: 'appliances', labelKey: 'dec.zlewFarmhouse', icon: '🚰', proc: 'sink-farmhouse', keywords: 'zlew farmhouse belfast ceramiczny fartuch belfast sink farmhouse apron', width: 600, height: 250, depth: 550 },
  // Elektryka: gniazda i przełączniki (proceduralne, na ścianę)
  { id: 'gniazdko', cat: 'install', labelKey: 'dec.gniazdko', icon: '🔌', proc: 'socket', width: 80, height: 80, depth: 12 },
  { id: 'gniazdko-podwojne', cat: 'install', labelKey: 'dec.gniazdko2', icon: '🔌', proc: 'socket2', width: 160, height: 80, depth: 12 },
  { id: 'przelacznik', cat: 'install', labelKey: 'dec.przelacznik', icon: '💡', proc: 'switch', width: 80, height: 80, depth: 12 },
  { id: 'przelacznik-podwojny', cat: 'install', labelKey: 'dec.przelacznik2', icon: '💡', proc: 'switch2', width: 160, height: 80, depth: 12 },
  // S199: przycisk ścienny włączający lampy w pobliżu (promień ~3 m), a gdy ich brak - światło sufitowe.
  { id: 'wlacznik-swiatla', cat: 'install', labelKey: 'dec.wlacznikSwiatla', icon: '💡', proc: 'wall-switch', keywords: 'wlacznik przycisk swiatla scienny switch wall light', width: 86, height: 86, depth: 14, wallMount: true, mountBottom: 1050 },
  // S307: podwójna ramka - moduł gniazdka i moduł włącznika światła w jednej wspólnej ramce.
  { id: 'ramka-gniazdo-wlacznik', cat: 'install', labelKey: 'dec.ramkaGniazdoWlacznik', icon: '🔌', proc: 'socket-switch', keywords: 'ramka podwojna gniazdo wlacznik socket switch combo plate wall', width: 168, height: 86, depth: 14, wallMount: true, mountBottom: 1050 },
  // Instalacje (S132): grzejniki płytowe i drabinkowy, rury grzewcze, kratki wentylacyjne.
  // Grzejniki i kratki montowane na ścianie (wallMount): wysokość z mountBottom (dół nad podłogą) / mountTop (góra pod sufitem).
  { id: 'grzejnik-600x1000', cat: 'install', labelKey: 'dec.grzejnik600x1000', icon: '🌡️', proc: 'radiator', keywords: 'kaloryfer grzejnik radiator', width: 1000, height: 600, depth: 100, wallMount: true, mountBottom: 150 },
  { id: 'grzejnik-500x800', cat: 'install', labelKey: 'dec.grzejnik500x800', icon: '🌡️', proc: 'radiator', keywords: 'kaloryfer grzejnik radiator', width: 800, height: 500, depth: 100, wallMount: true, mountBottom: 150 },
  { id: 'grzejnik-300x600', cat: 'install', labelKey: 'dec.grzejnik300x600', icon: '🌡️', proc: 'radiator', keywords: 'kaloryfer grzejnik radiator', width: 600, height: 300, depth: 100, wallMount: true, mountBottom: 150 },
  { id: 'grzejnik-600x1200', cat: 'install', labelKey: 'dec.grzejnik600x1200', icon: '🌡️', proc: 'radiator', keywords: 'kaloryfer grzejnik radiator', width: 1200, height: 600, depth: 100, wallMount: true, mountBottom: 150 },
  { id: 'grzejnik-drabinkowy', cat: 'install', labelKey: 'dec.grzejnikDrabinkowy', icon: '🌡️', proc: 'radiator-ladder', keywords: 'kaloryfer drabinkowy lazienkowy towel radiator ladder', width: 500, height: 1200, depth: 60, wallMount: true, mountBottom: 150 },
  { id: 'rury-grzejnik', cat: 'install', labelKey: 'dec.ruryGrzejnik', icon: '🚰', proc: 'heating-pipes', keywords: 'rury rura grzewcza heating pipe radiator pipes', width: 120, height: 300, depth: 70, wallMount: true, mountBottom: 0, wallGap: 4 },
  { id: 'rury-pion', cat: 'install', labelKey: 'dec.ruryPion', icon: '🚰', proc: 'heating-riser', keywords: 'rury rura grzewcza pion riser heating pipe pipes', width: 100, height: 2000, depth: 40, wallMount: true, mountBottom: 0, wallGap: 2 },
  { id: 'rury-poziom', cat: 'install', labelKey: 'dec.ruryPoziom', icon: '🚰', proc: 'heating-pipes-horizontal', keywords: 'rury rura grzewcza pozioma heating pipe pipes horizontal', width: 1000, height: 36, depth: 70 },
  { id: 'kratka-wentylacyjna', cat: 'install', labelKey: 'dec.kratkaWentylacyjna', icon: '💨', proc: 'vent-grille', keywords: 'kratka wentylacyjna wentylacja grille vent ventilation', width: 140, height: 200, depth: 24, wallMount: true, mountTop: 200, wallGap: -8 },
{ id: 'kratka-wentylacyjna-scienna', cat: 'install', labelKey: 'dec.kratkaWentylacyjnaScienna', icon: '💨', proc: 'vent-grille-wall', keywords: 'kratka wentylacyjna scienna kwadratowa wentylacja grille wall vent', width: 200, height: 150, depth: 24, wallMount: true, mountTop: 200, wallGap: -8 },
  // S629 (WOW pack): kratki wentylacyjne okrągłe i kwadratowe (ścienne) — uzupełnienie katalogu Dodaj.
  { id: 'kratka-wentylacyjna-okragla', cat: 'install', labelKey: 'dec.kratkaWentylacyjnaOkragla', icon: '💨', proc: 'vent-grille-round', keywords: 'kratka wentylacyjna okragla scienna rund okragla wentylacja round grille vent', width: 160, height: 160, depth: 24, wallMount: true, mountTop: 200, wallGap: -8 },
  { id: 'kratka-wentylacyjna-kwadratowa', cat: 'install', labelKey: 'dec.kratkaWentylacyjnaKwadratowa', icon: '💨', proc: 'vent-grille-square', keywords: 'kratka wentylacyjna kwadratowa scienna kwadrat wentylacja square grille vent', width: 160, height: 160, depth: 24, wallMount: true, mountTop: 200, wallGap: -8 },
  { id: 'kratka-sufitowa', cat: 'install', labelKey: 'dec.kratkaSufitowa', icon: '💨', proc: 'vent-ceiling', keywords: 'kratka wentylacyjna sufitowa okragla wentylacja vent ceiling grille', width: 150, height: 34, depth: 150, hanging: true },
  // S161: drobne okucia i akcesoria meblowe (Belmeb): kratka meblowa w drzwiach, gniazda blatowe/USB, żaluzja meblowa Rauvolet.
  { id: 'kratka-meblowa', cat: 'install', labelKey: 'dec.kratkaMeblowa', icon: '▦', proc: 'cabinet-grille', grilleType: 'k1', keywords: 'kratka meblowa wentylacyjna K-1 K-2 K-3 cabinet grille vent damper', width: 64, height: 64, depth: 12 },
  { id: 'gniazdo-blatowe', cat: 'install', labelKey: 'dec.gniazdoBlatowe', icon: '🔌', proc: 'desk-socket', keywords: 'gniazdo blatowe wpuszczane klapkowe pop-up socket countertop desk', width: 110, height: 26, depth: 110 },
  { id: 'gniazdo-usb', cat: 'install', labelKey: 'dec.gniazdoUsb', icon: '🔌', proc: 'desk-usb', keywords: 'gniazdo usb ładowarka blat wpuszczane usb charger desk socket', width: 150, height: 22, depth: 86 },
  { id: 'zaluzja-meblowa', cat: 'decor', labelKey: 'dec.zaluzjaMeblowa', icon: '▤', proc: 'rauvolet', keywords: 'zaluzja meblowa Rauvolet roletowa drzwi roletowe roller shutter cabinet', width: 450, height: 600, depth: 40 },
  // Tapicerowane: sofy i fotele
  { id: 'sofa-3', cat: 'furniture', labelKey: 'dec.sofa3', icon: '🛋️', proc: 'sofa3', width: 2200, height: 850, depth: 950 },
  { id: 'sofa-2', cat: 'furniture', labelKey: 'dec.sofa2', icon: '🛋️', proc: 'sofa2', width: 1700, height: 850, depth: 950 },
  { id: 'fotel', cat: 'furniture', labelKey: 'dec.fotel', icon: '🛋️', proc: 'armchair', width: 900, height: 850, depth: 900 },
  // S182: miska dla kota — ceramiczna/stalowa miseczka z wodą i karmą (proceduralna).
  { id: 'miska-dla-kota', cat: 'decor', labelKey: 'dec.miskaDlaKota', icon: '🐾', proc: 'cat-bowl', keywords: 'miska dla kota miseczka woda jedzenie karma kot zwierze zwierzak cat bowl pet water food', width: 140, height: 50, depth: 140 },
  // Kot (GLB, ragdoll-pet — lin-pycom, CC BY 4.0; S191: usunięty shape key blink, kompresja Draco).
  { id: 'kot', cat: 'decor', labelKey: 'dec.kot', icon: '🐈', model: 'kot.glb', height: 420, width: 260, depth: 650 },
  // Fotel gamingowy (GLB, Vladimir Ilic „That Expensive Chair” / Poly Pizza, CC-BY 3.0)
  { id: 'fotel-gamingowy', cat: 'furniture', labelKey: 'dec.fotelGamingowy', icon: '🎮', model: 'fotel-gamingowy.glb', height: 1000, width: 700, depth: 920, rot: { ry: 180 } },
  { id: 'drukarka', cat: 'electronics', labelKey: 'dec.drukarka', icon: '🖨️', proc: 'printer', width: 420, height: 280, depth: 380 },
  { id: 'piekarnik', cat: 'appliances', labelKey: 'dec.piekarnik', icon: '🔥', proc: 'oven', width: 595, height: 595, depth: 560 },
  // S238: piekarnik 450 (słupek AGD 450) — kompaktowe zabudowy 450 mm
  { id: 'piekarnik-450', cat: 'appliances', labelKey: 'dec.oven450', icon: '🔥', proc: 'oven', width: 446, height: 595, depth: 550 },
  { id: 'zmywarka', cat: 'appliances', labelKey: 'dec.dishwasher', icon: '🍽️', proc: 'dishwasher', width: 600, height: 820, depth: 560 },
  { id: 'mikrofala', cat: 'appliances', labelKey: 'dec.microwave', icon: '♨️', proc: 'microwave', width: 490, height: 290, depth: 380 },
  { id: 'mikrofala-do-zabudowy', cat: 'appliances', labelKey: 'dec.microwaveBuilt', icon: '♨️', proc: 'microwave', width: 595, height: 388, depth: 380 },
  // S229: podgrzewacz (warming drawer) do słupka AGD — jak mikrofala do zabudowy, wys. 141 mm
  { id: 'podgrzewacz-do-zabudowy', cat: 'appliances', labelKey: 'dec.warmerBuilt', icon: '♨️', proc: 'warmer', width: 595, height: 141, depth: 560 },
  { id: 'lodowka-do-zabudowy', cat: 'appliances', labelKey: 'dec.fridgebuilt', icon: '🧊', proc: 'fridgebuilt', width: 540, height: 1770, depth: 560 },
  // S238: lodówka podblatowa 600×820×560 (drzwi 600×714, kratka wentylacyjna 100 mm)
  { id: 'lodowka-podblatowa', cat: 'appliances', labelKey: 'dec.fridgeUnder', icon: '🧊', proc: 'fridge-under', width: 600, height: 820, depth: 560 },
  // Detale kuchni i łazienki: bateria, czajnik, toster, fartuch / płytki ścienne, uchwyt ścienny (hak)
  // Baterie (S133): typ i kolor wybierane w panelu właściwości (katalog: element-catalog.js).
  { id: 'bateria', cat: 'bathroom', labelKey: 'dec.bateria', icon: '🚰', proc: 'faucet', faucetType: 'high-arc', faucetMount: 'deck', keywords: 'kran bateria kuchenna zlew faucet tap mixer', width: 180, height: 360, depth: 220 },
  // Bateria ścienna (podtynkowa) + deszczownica — montaż na ścianie (wallMount), typ z katalogu.
  { id: 'bateria-scienna', cat: 'bathroom', labelKey: 'dec.bateriaScienna', icon: '🚿', proc: 'faucet', faucetType: 'wall-mounted', faucetMount: 'wall', keywords: 'kran bateria scienna podtynkowa deszczownica prysznic wall mounted faucet tap mixer shower', width: 220, height: 160, depth: 200, wallMount: true, mountBottom: 1000, wallGap: 0 },
  // S299 f2: czajnik i toster to teraz własne modele GLB (były proceduralne) — stal + czarny plastik, PBR.
  { id: 'czajnik', cat: 'appliances', labelKey: 'dec.czajnik', icon: '🫖', model: 'czajnik.glb', width: 310, height: 230, depth: 205, keywords: 'czajnik elektryczny woda kuchnia stalowy' },
  { id: 'toster', cat: 'appliances', labelKey: 'dec.toster', icon: '🍞', model: 'toster.glb', width: 320, height: 195, depth: 190, keywords: 'toster pieczywo sniadanie kuchnia chrom' },
  { id: 'fartuch', cat: 'walldecor', labelKey: 'dec.fartuch', icon: '🧱', proc: 'backsplash', width: 600, height: 600, depth: 20 },
  // S239: słup konstrukcyjny — obudowa pionowa od podłogi do sufitu (kolizje/DRC traktują jak przeszkodę).
  { id: 'slup', cat: 'install', labelKey: 'dec.slup', icon: '▮', proc: 'column', keywords: 'slup kolumna filar konstrukcyjny obudowa column pillar post', width: 300, height: 2500, depth: 300 },
  { id: 'uchwyt-scienny', cat: 'decor', labelKey: 'dec.uchwytScienny', icon: '🪝', proc: 'hookrail', width: 450, height: 110, depth: 60 },
  // S289: sejf hotelowy (proceduralny: korpus, drzwiczki, klawiatura i pokrętło) — w szafie w „Sypialni hotelowej”
  { id: 'sejf', cat: 'office', labelKey: 'dec.sejf', icon: '🔐', proc: 'safe', keywords: 'sejf safe kasa hotel schowek skarbiec', width: 400, height: 300, depth: 300 },
  // S157: akcesoria kuchenne Belmeb / GTV — ociekacz do szafki pod zlewem i reling kuchenny.
  { id: 'ociekacz', cat: 'kitchenware', labelKey: 'dec.ociekacz', icon: '🍽️', proc: 'dish-drainer', keywords: 'ociekacz suszarka naczynia drainer dish rack gtv', width: 460, height: 190, depth: 380 },
  { id: 'reling', cat: 'kitchenware', labelKey: 'dec.reling', icon: '🪝', proc: 'reling', keywords: 'reling relingi rail hak gtv belmeb', width: 500, height: 80, depth: 50 },
  // Łazienka
  { id: 'wc', cat: 'bathroom', labelKey: 'dec.wc', icon: '🚽', proc: 'toilet', width: 400, height: 800, depth: 650 },
  { id: 'pralka', cat: 'appliances', labelKey: 'dec.pralka', icon: '🧺', proc: 'washer', width: 600, height: 850, depth: 600 },
  { id: 'lustro', cat: 'walldecor', labelKey: 'dec.lustro', icon: '🪞', proc: 'mirror', width: 600, height: 800, depth: 24 },
  { id: 'prysznic', cat: 'bathroom', labelKey: 'dec.prysznic', icon: '🚿', proc: 'shower', width: 900, height: 2100, depth: 900 },
  // Wolnostojąca wanna owalna (akryl) z baterią podłogową i deszczownicą; wanna 1700×750, krawędź na 580 mm.
  { id: 'wanna', cat: 'bathroom', labelKey: 'dec.wanna', icon: '🛁', proc: 'bathtub', width: 1700, height: 580, depth: 750 },
  // Mozaika szklana na ścianę (panel z drobnych płytek, akcent w strefie wanny).
  { id: 'mozaika', cat: 'bathroom', labelKey: 'dec.mozaika', icon: '🔷', proc: 'mosaic', width: 1200, height: 1200, depth: 16 },
  // Kosmetyki łazienkowe na blat: mydło na mydelniczce, butelki, dozownik z pompką, słoiczek.
  { id: 'kosmetyki', cat: 'bathroom', labelKey: 'dec.kosmetyki', icon: '🧴', proc: 'cosmetics', width: 260, height: 200, depth: 120 },
  // Garaż / warsztat
  { id: 'wiertarka', cat: 'garage', labelKey: 'dec.wiertarka', icon: '🛠️', proc: 'drill', width: 260, height: 240, depth: 90 },
  { id: 'skrzynka', cat: 'garage', labelKey: 'dec.skrzynka', icon: '🧰', proc: 'toolbox', width: 500, height: 260, depth: 240 },
  { id: 'kontener', cat: 'garage', labelKey: 'dec.kontener', icon: '🛠️', proc: 'toolcart', width: 430, height: 760, depth: 520 },
  { id: 'tablica-narzedzi', cat: 'garage', labelKey: 'dec.tablica', icon: '🔧', proc: 'toolboard', width: 1200, height: 800, depth: 30 },
  // Stojak na opony z 4 oponami — rama w kolorze mebla (m-grey18, jak regał w garażu)
  { id: 'stojak-na-opony', cat: 'garage', labelKey: 'dec.tireRack', icon: '🛞', proc: 'tire-rack', width: 700, height: 950, depth: 600, materialId: 'm-grey18' },
  // S255c: stelaż metalowy pod sufitem z oponami — montaż do sufitu (hanging).
  // S290 (uwaga 20261225-160304-7c64): niski profil na 1 oponę (1 poziom, 4 opony w rzędzie, 2100×180×600) —
  // mieści się nad bramą garażową, ponad strefą otwarcia bramy.
  { id: 'stojak-opony-sufit', cat: 'garage', labelKey: 'dec.tireRackCeiling', icon: '🛞', proc: 'tire-rack-ceiling', keywords: 'opony stelaz sufitowy rack tire ceiling garage', hanging: true, width: 2100, height: 180, depth: 600 },
  // Podłoga / elektronika
  { id: 'dywanik', cat: 'textiles', labelKey: 'dec.dywanik', icon: '🚪', proc: 'doormat', width: 700, height: 20, depth: 450 },
  // Bieżnik / obrusik na blat (różowa tkanina z frędzlami na krótszych krawędziach)
  { id: 'bieznik', cat: 'textiles', labelKey: 'dec.bieznik', icon: '🧵', proc: 'runner', width: 1200, height: 8, depth: 600 },
  { id: 'monitor', cat: 'electronics', labelKey: 'dec.monitor', icon: '🖥️', proc: 'monitor', width: 800, height: 520, depth: 230 },
  { id: 'klawiatura', cat: 'electronics', labelKey: 'dec.klawiatura', icon: '⌨️', proc: 'keyboard', width: 440, height: 22, depth: 140 },
  { id: 'myszka', cat: 'electronics', labelKey: 'dec.myszka', icon: '🖱️', proc: 'mouse', width: 70, height: 32, depth: 105 },
  // Okna: osłony wewnętrzne
  { id: 'roleta', cat: 'textiles', labelKey: 'dec.roleta', icon: '🪟', proc: 'roller', width: 1200, height: 800, depth: 70 },
  { id: 'zaluzje', cat: 'textiles', labelKey: 'dec.zaluzje', icon: '🪟', proc: 'blinds', width: 1200, height: 800, depth: 60 },
  // Zasłony: dwie połówki z fałdami, spięte w dolnej części (tieback), karnisz + kółka; kolory w panelu właściwości.
  { id: 'zaslony', cat: 'textiles', labelKey: 'dec.zaslony', icon: '🪟', proc: 'curtains', color: 'linen', width: 2000, height: 2400, depth: 160 },
  { id: 'szczotka-wc', cat: 'bathroom', labelKey: 'dec.szczotkaWc', icon: '🧹', proc: 'wcbrush', width: 130, height: 420, depth: 130 },
  { id: 'wieszak-reczniki', cat: 'bathroom', labelKey: 'dec.wieszakReczniki', icon: '🛁', proc: 'towel-rail', width: 600, height: 650, depth: 110 },
  { id: 'kosz-na-smieci', cat: 'bathroom', labelKey: 'dec.koszSmieci', icon: '🗑️', proc: 'waste-bin', width: 320, height: 420, depth: 320 },
  { id: 'przegrodki', cat: 'kitchenware', labelKey: 'dec.przegrodki', icon: '🧰', proc: 'drawer-organizer', keywords: 'przegrodki wkladka organizer akcesorium szuflada drawer organizer insert', width: 700, height: 80, depth: 400 },
  // Łazienka / kuchnia
  { id: 'talerze', cat: 'kitchenware', labelKey: 'dec.talerze', icon: '🍽️', proc: 'plates', width: 260, height: 110, depth: 260 },
  { id: 'stojak-noze', cat: 'kitchenware', labelKey: 'dec.stojakNoze', icon: '🔪', proc: 'knifeblock', width: 130, height: 240, depth: 100 },
  // Meble / pranie
  { id: 'krzeslo-jadalniane', cat: 'furniture', labelKey: 'dec.krzesloJadalniane', icon: '🪑', proc: 'chair', width: 460, height: 900, depth: 520 },
  { id: 'hoker', cat: 'furniture', labelKey: 'dec.hoker', icon: '🪑', proc: 'hoker', keywords: 'hoker barowy stool bar island wyspa', width: 400, height: 900, depth: 400 },
  // Stół jadalniany (proceduralny: blat 38 mm, rama, 4 nogi; ciepły dąb) — 1400 × 760 × 800 mm
  { id: 'stol-jadalniany', cat: 'furniture', labelKey: 'dec.stolJadalniany', icon: '🍽️', proc: 'table', width: 1400, height: 760, depth: 800 },
  { id: 'kosz-na-pranie', cat: 'bathroom', labelKey: 'dec.koszPranie', icon: '🧺', proc: 'laundry-basket', width: 420, height: 600, depth: 420 },
  { id: 'suszarka', cat: 'bathroom', labelKey: 'dec.suszarka', icon: '👕', proc: 'drying-rack', width: 1000, height: 1100, depth: 620 },
  { id: 'suszarka-bebnowa', cat: 'appliances', labelKey: 'dec.suszarkaBebnowa', icon: '🌀', proc: 'dryer', width: 600, height: 850, depth: 600 },
  // Deska do prasowania (złożona, stoi pod ścianą)
  { id: 'deska-do-prasowania', cat: 'bathroom', labelKey: 'dec.ironingBoard', icon: '🧺', proc: 'ironing-board', width: 360, height: 1450, depth: 140 },
  // Pokój dziecięcy: zabawki na podłodze, tablica dla dzieci na ścianie, przewijak na komodzie
  { id: 'zabawki', cat: 'kids', labelKey: 'dec.zabawki', icon: '🧸', proc: 'toys', width: 700, height: 320, depth: 500 },
  { id: 'tablica-dziecieca', cat: 'kids', labelKey: 'dec.tablicaDziecieca', icon: '🪧', proc: 'kidsboard', width: 900, height: 700, depth: 80 },
  { id: 'przewijak', cat: 'kids', labelKey: 'dec.przewijak', icon: '🧷', proc: 'changingpad', width: 700, height: 80, depth: 420 },
  // Lampy sufitowe (proceduralne, wiszące — montaż pod sufitem)
  { id: 'plafon', cat: 'lighting', labelKey: 'dec.plafon', icon: '💡', proc: 'ceiling-plafond', hanging: true, width: 420, height: 130, depth: 420 },
  { id: 'zyrandol', cat: 'lighting', labelKey: 'dec.zyrandol', icon: '🕯️', proc: 'ceiling-chandelier', hanging: true, width: 640, height: 560, depth: 640 },
  { id: 'lampa-wiszaca', cat: 'lighting', labelKey: 'dec.lampaWiszaca', icon: '💡', proc: 'ceiling-pendant', hanging: true, width: 320, height: 700, depth: 320 },
  // S303: żyrandol papierowy w stylu skandynawskim (IKEA REGOLIT / MASKROS): biała kula z żeberkami na sznurze.
  { id: 'zyrandol-papierowy', cat: 'lighting', labelKey: 'dec.zyrandolPapierowy', icon: '💡', proc: 'ceiling-globe', keywords: 'zyrandol papierowy ikea regolit maskros ps 2014 papier sznur chandelier paper globe pendant skandynawski', hanging: true, width: 520, height: 620, depth: 520 },
  // S244: zegar ścienny okrągły (kuchnia szałwiowa) - ciemna tarcza, jasne znaczniki i wskazówki.
  { id: 'zegar-scienny', cat: 'walldecor', labelKey: 'dec.zegarScienny', icon: '🕒', proc: 'wall-clock', keywords: 'zegar ścienny clock wall', width: 360, height: 360, depth: 44, wallMount: true, mountBottom: 1550, color: '#2b2d31' }
];

// Lampy (dekoracje świateł): kliknięcie włącza/wyłącza światło (el.lightOn === false → zgaszone).
export const LAMP_MODELS = ['lampka.glb', 'lampa-sufitowa.glb'];
export const LAMP_PROCS = ['ceiling-plafond', 'ceiling-chandelier', 'ceiling-pendant', 'ceiling-ring', 'ceiling-globe', 'wall-lamp', 'floor-lamp', 'table-lamp', 'led-strip', 'wow-pendant', 'wow-sconce']; // S381: oprawy WOW v2
export const CEILING_LAMP_PROCS = ['ceiling-plafond', 'ceiling-chandelier', 'ceiling-pendant', 'ceiling-ring', 'ceiling-globe'];
export function isLampElement(el) {
  if (!el) return false;
  if (el.type === 'model' && LAMP_MODELS.indexOf(el.model) >= 0) return true;
  if (el.type === 'appliance' && LAMP_PROCS.indexOf(el.appliance) >= 0) return true;
  if (el.light === true) return true; // S276b: listwy LED mebli (podszafkowe/wewnetrzne) tez klikalne (lightOn)
  return false;
}

// Lampy sufitowe ("światło na górze"): plafon, żyrandol, lampa wisząca (proceduralne) oraz lampa-sufitowa.glb.
// Lampka (lampka.glb) to lampa stojąca/nocna - nie należy do świateł sufitowych.
export function isCeilingLampElement(el) {
  if (!el) return false;
  if (el.type === 'model' && el.model === 'lampa-sufitowa.glb') return true;
  if (el.type === 'appliance' && CEILING_LAMP_PROCS.indexOf(el.appliance) >= 0) return true;
  return false;
}

// Przełączniki światła (pojedynczy i podwójny) - w Prezentacji gaszą/zapalają światło na górze.
export function isSwitchElement(el) {
  return !!(el && el.type === 'appliance' && (el.appliance === 'switch' || el.appliance === 'switch2' || el.appliance === 'wall-switch' || el.appliance === 'socket-switch'));
}

// Zasłony (dekoracja świetlna? nie — tekstylna): kliknięcie rozsuwa/zasuwa połówki (el.curtainOpen).
export function isCurtainElement(el) {
  return !!(el && el.type === 'appliance' && el.appliance === 'curtains');
}

// Kot-chodzik (S183): dekoracja „kot" (model kot.glb) z animacją chodu w Prezentacji i reakcją na klik.
export function isCatElement(el) {
  return !!(el && el.type === 'model' && el.model === 'kot.glb');
}

export function decorationById(id) { return DECORATIONS.find((d) => d.id === id) || null; }

// ───────────────────────── Wyszukiwanie dekoracji (S125) ─────────────────────────
// Normalizacja: małe litery, bez polskich znaków diakrytycznych (ł -> l), trim.
export function normalizeDecorationSearch(s) {
  return String(s == null ? '' : s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0142/g, 'l')
    .trim();
}

// Tekst do wyszukiwania: nazwa PL, nazwa EN i id dekoracji.
export function decorationSearchText(dec) {
  if (!dec) return '';
  return normalizeDecorationSearch([dec.id, dec.keywords, tIn(dec.labelKey, 'pl'), tIn(dec.labelKey, 'en')].filter(Boolean).join(' '));
}

// Filtruje listę dekoracji po nazwie (PL/EN) i id; puste zapytanie = wszystkie.
export function filterDecorations(query, list) {
  const items = Array.isArray(list) ? list : DECORATIONS;
  const q = normalizeDecorationSearch(query);
  if (!q) return items.slice();
  const tokens = q.split(/\s+/).filter(Boolean);
  return items.filter((dec) => {
    const hay = decorationSearchText(dec);
    return tokens.every((tok) => hay.indexOf(tok) >= 0);
  });
}

// Kategorie dekoracji (S320): filtrowanie w oknie „Dekoracje” (select #decorations-cat).
// 'install' = instalacje (elektryka, grzejniki, rury grzewcze, kratki wentylacyjne).
export const DECORATION_CATS = [
  'lighting', 'appliances', 'kitchenware', 'furniture', 'textiles', 'plants', 'electronics',
  'walldecor', 'bathroom', 'office', 'kids', 'garage', 'decor', 'install'
];
export function decorationCategory(dec) { return (dec && dec.cat) || ''; }
// Kategorie dekoracji: pojedyncza `cat` + opcjonalna tablica `cats` (gdy pozycja pasuje do kilku kategorii).
export function decorationCategoriesOf(dec) {
  if (!dec) return [];
  const out = [];
  if (dec.cat) out.push(dec.cat);
  if (Array.isArray(dec.cats)) dec.cats.forEach((c) => { if (out.indexOf(c) < 0) out.push(c); });
  return out.filter((c) => DECORATION_CATS.indexOf(c) >= 0);
}
export function categoryDecorationList(cat) {
  if (!cat) return null;
  return DECORATIONS.filter((d) => decorationCategoriesOf(d).indexOf(cat) >= 0);
}
export function decorationCategoryCounts() {
  const counts = { '': DECORATIONS.length };
  DECORATION_CATS.forEach((c) => { counts[c] = 0; });
  DECORATIONS.forEach((d) => { decorationCategoriesOf(d).forEach((c) => { counts[c]++; }); });
  return counts;
}

// Renderowanie kafli dekoracji w podany grid (DOM wstrzykiwany — testowalne bez przeglądarki).
export function renderDecorationCards(doc, grid, opts) {
  const o = opts || {};
  if (!doc || !grid) return [];
  const t = o.t || ((key) => tIn(key, 'pl'));
  const base = o.cat ? categoryDecorationList(o.cat) : o.list;
  const items = filterDecorations(o.query, base);
  grid.innerHTML = '';
  items.forEach((dec) => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'tpl-card';
    if (!b.dataset) b.dataset = {};
    b.dataset.decoration = dec.id;
    const icon = doc.createElement('span');
    icon.className = 'tpl-icon';
    const img = doc.createElement('img');
    img.src = 'icons/' + dec.id + '.png';
    img.alt = '';
    img.onerror = () => { icon.textContent = dec.icon || '🪑'; img.remove(); };
    icon.appendChild(img);
    const label = doc.createElement('span');
    label.textContent = t(dec.labelKey);
    b.appendChild(icon);
    b.appendChild(label);
    b.onclick = () => { if (o.onPick) o.onPick(dec.id); };
    grid.appendChild(b);
  });
  return items;
}
// Modele GLB do wczytania: wariant live zawsze; z includeRender także warianty render (do trybu Foto/raytrace/eksportu).
export function modelFilenames(includeRender) {
  const out = [];
  DECORATIONS.forEach((d) => {
    if (d.proc || !d.model) return;
    if (out.indexOf(d.model) < 0) out.push(d.model);
    if (includeRender && d.renderModel && out.indexOf(d.renderModel) < 0) out.push(d.renderModel);
  });
  return out;
}
// Wszystkie pliki wariantów render (do wczytania przy wejściu w tryb Foto/raytrace lub eksport).
export function renderModelFilenames() {
  const out = [];
  DECORATIONS.forEach((d) => { if (!d.proc && d.renderModel && out.indexOf(d.renderModel) < 0) out.push(d.renderModel); });
  return out;
}
// Wariant render dla pliku modelu live (np. 'kwiatek.glb' -> 'kwiatek-render.glb'); null gdy brak.
export function renderModelFor(modelFilename) {
  const d = DECORATIONS.find((x) => !x.proc && x.model === modelFilename && x.renderModel);
  return d ? d.renderModel : null;
}
// Wybór pliku modelu dekoracji: wantRender && renderModel ? renderModel : model.
export function resolveModel(decOrId, wantRender) {
  const d = typeof decOrId === 'string' ? decorationById(decOrId) : decOrId;
  if (!d || !d.model) return null;
  return (wantRender && d.renderModel) ? d.renderModel : d.model;
}

export function spawnX() {
  let maxX = 0;
  store.state.elements.forEach((e) => {
    if (!e.transform) return;
    const hw = (e.width || 200) / 2;
    if ((e.transform.x || 0) + hw > maxX) maxX = (e.transform.x || 0) + hw;
  });
  return maxX + 150;
}

// ───────────────────────── Obrazy na ścianie (wieszanie) ─────────────────────────
// Grubość ściany pokoju w scene.js (th = 20 mm). Obraz wisi przodem do pomieszczenia,
// tyłem ~12 mm od lica ściany, środek na wysokości ~1500 mm (typowy poziom oczu).
export const WALL_T = 20;
export const PAINTING_WALL_GAP = 12;
export const PAINTING_HANG_CENTER_Y = 1500;
export const WALL_KEYS = ['back', 'front', 'left', 'right'];
// Marginesy przy wieszaniu: od krawędzi ściany (narożnika) i od otworu (okna/drzwi) — min. 100 mm.
export const WALL_HANG_EDGE_MARGIN = 100;
export const WALL_HANG_OPENING_MARGIN = 100;

// Domyślna wysokość środka dekoracji wiszącej na ścianie (S132):
// mountBottom = dół nad podłogą, mountTop = góra pod sufitem; bez nich 1500 mm jak obrazy.
export function decorationMountCenterY(dec, room) {
  const h = Math.max(0, Number(dec && dec.height) || 0);
  const rh = Math.max(400, Number(room && room.height) || 2500);
  if (dec && dec.mountTop != null) return Math.max(h / 2, rh - Math.max(0, Number(dec.mountTop) || 0) - h / 2);
  if (dec && dec.mountBottom != null) return Math.max(0, Number(dec.mountBottom) || 0) + h / 2;
  return PAINTING_HANG_CENTER_Y;
}

function validWall(wall) { return WALL_KEYS.indexOf(wall) >= 0 ? wall : 'back'; }
function roomDims(room) {
  const r = room || {};
  return { W: Math.max(400, Number(r.width) || 3000), D: Math.max(400, Number(r.depth) || 4000) };
}

// Poza obrazu na ścianie: `along` = odległość środka od środka ściany (mm, wzdłuż ściany).
// Zwraca pozycję originu elementu (dół obrazu na y; obraz ma geometrię 0..H) i obrót ry.
export function paintingPoseOnWall(room, wall, along, opts) {
  const o = opts || {};
  const { W, D } = roomDims(room);
  const th = WALL_T;
  const pw = Math.max(100, Number(o.width) || 600);
  const ph = Math.max(100, Number(o.height) || 780);
  const pd = Math.max(24, Number(o.depth) || 42);
  const centerY = Number(o.centerY) > 0 ? Number(o.centerY) : PAINTING_HANG_CENTER_Y;
  const rawGap = o.gap != null ? Number(o.gap) : (o.wallGap != null ? Number(o.wallGap) : PAINTING_WALL_GAP);
  const gap = Number.isFinite(rawGap) ? Math.max(-30, Math.min(60, rawGap)) : PAINTING_WALL_GAP;
  const key = validWall(wall);
  const alongLen = (key === 'left' || key === 'right') ? D : W;
  const edgeMargin = o.edgeMargin != null ? Math.max(0, Number(o.edgeMargin) || 0) : WALL_HANG_EDGE_MARGIN;
  const maxU = Math.max(0, alongLen / 2 - th - pw / 2 - edgeMargin);
  const u = Math.max(-maxU, Math.min(maxU, Number(along) || 0));
  const faceZ = D / 2 - th, faceX = W / 2 - th;
  let x, z, ry;
  if (key === 'back') { x = u; z = -faceZ + gap + pd / 2; ry = 0; }
  else if (key === 'front') { x = u; z = faceZ - gap - pd / 2; ry = Math.PI; }
  else if (key === 'left') { x = -faceX + gap + pd / 2; z = u; ry = Math.PI / 2; }
  else { x = faceX - gap - pd / 2; z = u; ry = -Math.PI / 2; }
  return { x, y: centerY - ph / 2, z, ry, centerY, wall: key, along: u, gap };
}

// Pozycja renderowania elementu wiszącego na ścianie (el.wallHung = 'back'|'front'|'left'|'right').
// Współrzędna wzdłuż ściany i wysokość pochodzą z el.transform (można je przeciągać / wpisać),
// odległość od ściany i obrót są zawsze wyrównane do ściany — obraz nie odjeżdża w głąb pokoju.
export function snapWallHang(el, room) {
  if (!el || !el.wallHung || !el.transform) return null;
  const { W, D } = roomDims(room);
  const th = WALL_T;
  const key = validWall(el.wallHung);
  const pw = Math.max(100, Number(el.width) || 600);
  const ph = Math.max(100, Number(el.height) || 780);
  const pd = Math.max(24, Number(el.depth) || 42);
  const rawGap = el.wallGap != null ? Number(el.wallGap) : PAINTING_WALL_GAP;
  const gap = Number.isFinite(rawGap) ? Math.max(-30, Math.min(60, rawGap)) : PAINTING_WALL_GAP;
  const faceZ = D / 2 - th, faceX = W / 2 - th;
  let x = Number(el.transform.x) || 0, z = Number(el.transform.z) || 0;
  // Wysokość zawieszenia (środek) trzymana osobno — auto-wysokość przy przeciąganiu w XZ (S117)
  // nie ściąga obrazu z wysokości; transform.y jest z nią synchronizowane w scene.js.
  const y = Number(el.hangCenterY) > 0 ? Number(el.hangCenterY) - ph / 2 : (Number(el.transform.y) || 0);
  let ry;
  if (key === 'back' || key === 'front') {
    const maxU = Math.max(0, W / 2 - th - pw / 2 - WALL_HANG_EDGE_MARGIN);
    x = Math.max(-maxU, Math.min(maxU, x));
    z = key === 'back' ? -faceZ + gap + pd / 2 : faceZ - gap - pd / 2;
    ry = key === 'back' ? 0 : Math.PI;
  } else {
    const maxU = Math.max(0, D / 2 - th - pw / 2 - WALL_HANG_EDGE_MARGIN);
    z = Math.max(-maxU, Math.min(maxU, z));
    x = key === 'left' ? -faceX + gap + pd / 2 : faceX - gap - pd / 2;
    ry = key === 'left' ? Math.PI / 2 : -Math.PI / 2;
  }
  return { x, y, z, ry, wall: key };
}

// Najbliższa ściana dla punktu (x, z) — do przycisku „Powieś na ścianie”.
export function nearestWallForPoint(room, x, z) {
  const { W, D } = roomDims(room);
  const th = WALL_T;
  const px = Number(x) || 0, pz = Number(z) || 0;
  const cands = [
    { wall: 'back', d: Math.abs(pz - (-(D / 2 - th))), along: px },
    { wall: 'front', d: Math.abs(pz - (D / 2 - th)), along: px },
    { wall: 'left', d: Math.abs(px - (-(W / 2 - th))), along: pz },
    { wall: 'right', d: Math.abs(px - (W / 2 - th)), along: pz }
  ].sort((a, b) => a.d - b.d);
  return { wall: cands[0].wall, along: cands[0].along };
}

// ───────────────────────── Otwory na ścianach a dekoracje wiszące ─────────────────────────
// Wymiary otworu w układzie ściany: c = środek wzdłuż ściany (0 = środek ściany), halfW = połowa szerokości,
// y0..y1 = zakres wysokości. Okno bierze wymiary z windowDims (z nadpisaniami o.w/o.h/o.sill), jak w DRC.
const DOOR_W = 900, DOOR_H = 2000, GARAGE_W = 2600, GARAGE_H = 2200;

function wallAlongLen(room, wall) {
  const { W, D } = roomDims(room);
  return (wall === 'left' || wall === 'right') ? D : W;
}

export function wallOpeningRect(room, o) {
  if (!o || o.type === 'roof') return null;
  const wall = validWall(o.wall);
  const len = wallAlongLen(room, wall);
  const wd = o.type === 'window' ? windowDims(o) : null;
  const width = Number(o.w) > 0 ? Number(o.w) : (o.type === 'garage' ? GARAGE_W : (wd ? wd.w : DOOR_W));
  const c = ((Number(o.pos) > 0 ? Number(o.pos) : 0.5) - 0.5) * len;
  const y0 = wd ? wd.sill : 0;
  const y1 = wd ? (wd.sill + wd.h) : (o.type === 'garage' ? GARAGE_H : DOOR_H);
  return { wall, c, halfW: Math.max(0, width) / 2, y0, y1, type: o.type, opening: o };
}

// ───────────────────────── Osłony okien: roleta / żaluzje (S148) ─────────────────────────
// Dopasowanie do okna: środek wzdłuż ściany = środek okna, szerokość = okno + mały zapas,
// góra = górna krawędź okna (dół = góra - wysokość; domyślnie wysokość okna).
export const COVER_KINDS = ['roller', 'blinds'];
export const COVER_FIT_WALL_GAP = 10; // mm od lica ściany do tyłu osłony (jak inne dekoracje ścienne)
export const COVER_FIT_OVERLAP = 20; // mm zapasu osłony z każdej strony okna
export const COVER_SNAP_THRESHOLD = 300; // mm — zasięg snapu przy przeciąganiu (od ściany i poza krawędź okna)

export function isCoverElement(el) {
  return !!(el && el.type === 'appliance' && COVER_KINDS.indexOf(el.appliance) >= 0);
}

// Najbliższe okno dla punktu (x, z) w mm: ściana, odległość od lica ściany, odległość wzdłuż ściany
// poza krawędź okna (0 = w obrysie okna) i łączny wynik. opts.wall ogranicza wybór do jednej ściany.
export function coverWindowForPoint(room, openings, x, z, opts) {
  const o = opts || {};
  const px = Number(x) || 0, pz = Number(z) || 0;
  let best = null;
  (openings || []).forEach((op) => {
    if (!op || op.type !== 'window') return;
    const r = wallOpeningRect(room, op);
    if (!r) return;
    if (o.wall && r.wall !== o.wall) return;
    const along = (r.wall === 'left' || r.wall === 'right') ? pz : px;
    const wallDist = wallDistance(room, r.wall, px, pz);
    const alongGap = Math.max(0, Math.abs(along - r.c) - r.halfW);
    const score = wallDist + alongGap;
    if (!best || score < best.score) best = { opening: op, rect: r, wall: r.wall, wallDist, alongGap, score };
  });
  return best;
}

// Prostokąt okna -> położenie osłony (x/y/z/ry + szerokość/wysokość/głębokość + wallGap).
// Zwraca null, gdy otwór nie jest oknem lub nie da się go umieścić.
export function fitCoverToOpening(room, opening, opts) {
  if (!opening || opening.type !== 'window') return null;
  const r = wallOpeningRect(room, opening);
  if (!r) return null;
  const o = opts || {};
  const overlap = o.overlap != null ? Math.max(0, Number(o.overlap) || 0) : COVER_FIT_OVERLAP;
  const width = Math.max(100, Math.round(Number(o.width) > 0 ? Number(o.width) : (r.halfW * 2 + 2 * overlap)));
  const height = Math.max(50, Math.round(Number(o.height) > 0 ? Number(o.height) : (r.y1 - r.y0)));
  const depth = Math.max(10, Number(o.depth) || 70);
  const gap = (o.gap != null && isFinite(Number(o.gap))) ? Math.max(-30, Math.min(60, Number(o.gap))) : COVER_FIT_WALL_GAP;
  const centerY = r.y1 - height / 2; // góra osłony = górna krawędź okna
  const pose = paintingPoseOnWall(room, r.wall, r.c, { width, height, depth, centerY, wallGap: gap, edgeMargin: 0 });
  return { x: pose.x, y: pose.y, z: pose.z, ry: pose.ry, width, height, depth, wall: r.wall, centerY, along: r.c, wallGap: gap, openingId: opening.id || null };
}

// Zapisz dopasowanie do elementu (roleta/żaluzje): wymiary + transform + wallGap.
export function applyCoverFit(el, fit) {
  if (!el || !fit || !el.transform) return null;
  el.width = fit.width;
  el.height = fit.height;
  if (fit.depth) el.depth = fit.depth;
  el.transform.x = fit.x;
  el.transform.y = fit.y;
  el.transform.z = fit.z;
  el.transform.rx = 0;
  el.transform.ry = fit.ry;
  el.transform.rz = 0;
  el.wallGap = fit.wallGap;
  return el;
}

// Snap przy przeciąganiu: gdy osłona jest blisko okna (przy ścianie i w zasięgu szerokości okna)
// zwraca dopasowanie do wstawienia; inaczej null. opts.threshold (mm, domyślnie 300) = czułość.
export function snapCoverToOpening(room, el, openings, opts) {
  if (!room || !isCoverElement(el) || !el.transform) return null;
  const o = opts || {};
  const thr = o.threshold != null ? Math.max(0, Number(o.threshold)) : COVER_SNAP_THRESHOLD;
  const cand = coverWindowForPoint(room, openings, el.transform.x, el.transform.z, o);
  if (!cand || cand.wallDist > thr || cand.alongGap > thr) return null;
  const fit = fitCoverToOpening(room, cand.opening, {
    depth: o.depth || el.depth,
    gap: o.gap != null ? o.gap : el.wallGap,
    overlap: o.overlap,
    height: o.height
  });
  if (!fit) return null;
  return Object.assign({ score: cand.score, wallDist: cand.wallDist, alongGap: cand.alongGap }, fit);
}

// Prostokąt dekoracji wiszącej na ścianie (el.wallHung) w układzie ściany: środek wzdłuż ściany, połowa szerokości, y0..y1.
export function wallHangRect(el, room) {
  const s = snapWallHang(el, room);
  if (!s) return null;
  const pw = Math.max(100, Number(el.width) || 600);
  const ph = Math.max(100, Number(el.height) || 780);
  const along = (s.wall === 'left' || s.wall === 'right') ? s.z : s.x;
  return { wall: s.wall, c: along, halfW: pw / 2, y0: s.y, y1: s.y + ph };
}

// Wysokość sufitu (Y) w punkcie x (środek pokoju = 0) przy skosie — jak ceilTop w scene.js.
export function wallCeilingAt(room, x, slope, slopeAngle) {
  const { W } = roomDims(room);
  const hh = Math.max(400, Number(room && room.height) || 2500);
  const drop = Math.min(Number(slope) || 0, hh - 200);
  if (drop <= 0) return hh;
  const ang = Math.max(5, Math.min(85, Number(slopeAngle) || 40)) * Math.PI / 180;
  const run = drop / Math.tan(ang);
  if (run >= W) return hh - (drop * (x + W / 2)) / W;
  if (x <= W / 2 - run) return hh;
  return hh - (drop * (x - (W / 2 - run))) / run;
}

// Kolizje dekoracji wiszącej (el.wallHung) z otworami w tej samej ścianie oraz ze skosem dachu
// (okna dachowe leżą w połaci — obraz nie może wyjść ponad linię ściany/skosu).
// Zwraca listę: { type: 'window'|'door'|'garage'|'slope', opening, overlapU, overlapY }.
export function wallHangOpeningConflicts(room, el, openings, opts) {
  const r = wallHangRect(el, room);
  if (!r) return [];
  const o = opts || {};
  const out = [];
  (openings || []).forEach((op) => {
    const or = wallOpeningRect(room, op);
    if (!or || or.wall !== r.wall) return;
    const ovU = Math.min(r.c + r.halfW, or.c + or.halfW) - Math.max(r.c - r.halfW, or.c - or.halfW);
    const ovY = Math.min(r.y1, or.y1) - Math.max(r.y0, or.y0);
    if (ovU > 2 && ovY > 2) out.push({ type: op.type, opening: op, overlapU: ovU, overlapY: ovY });
  });
  const { W } = roomDims(room);
  const hh = Math.max(400, Number(room && room.height) || 2500);
  const drop = Math.min(Number(o.slope) || 0, hh - 200);
  if (drop > 0) {
    let topMin;
    if (r.wall === 'left' || r.wall === 'right') {
      const fx = r.wall === 'left' ? -(W / 2 - WALL_T) : (W / 2 - WALL_T);
      topMin = wallCeilingAt(room, fx, o.slope, o.slopeAngle);
    } else {
      const xmin = Math.max(-W / 2, r.c - r.halfW);
      const xmax = Math.min(W / 2, r.c + r.halfW);
      if (xmax < xmin) return out;
      topMin = Math.min(wallCeilingAt(room, xmax, o.slope, o.slopeAngle), wallCeilingAt(room, xmin, o.slope, o.slopeAngle));
    }
    if (r.y1 > topMin + 1) out.push({ type: 'slope', opening: null, overlapU: 0, overlapY: r.y1 - topMin });
  }
  return out;
}

// Zablokowany przedział środków (wzdłuż ściany) przez skos: [lo, hi] albo null.
function slopeBlockedInterval(room, wall, halfW, y1, slope, slopeAngle) {
  const { W } = roomDims(room);
  const hh = Math.max(400, Number(room && room.height) || 2500);
  const drop = Math.min(Number(slope) || 0, hh - 200);
  if (drop <= 0) return null;
  if (y1 >= hh - 1) return [-Infinity, Infinity];
  const ang = Math.max(5, Math.min(85, Number(slopeAngle) || 40)) * Math.PI / 180;
  const run = drop / Math.tan(ang);
  if (wall === 'right') {
    const top = wallCeilingAt(room, W / 2 - WALL_T, slope, slopeAngle);
    return y1 > top + 1 ? [-Infinity, Infinity] : null;
  }
  if (wall !== 'front' && wall !== 'back') return null;
  const xt = run >= W ? (-W / 2 + (W * (hh - y1)) / drop) : ((W / 2 - run) + (run * (hh - y1)) / drop);
  if (xt >= W / 2) return null;
  return [xt - halfW, Infinity];
}

// Najbliższy wolny środek wzdłuż ściany w [lo, hi] poza zablokowanymi przedziałami (null gdy brak miejsca).
function nearestFreeAlong(desired, lo, hi, blocked) {
  if (hi < lo - 0.01) return null;
  const iv = [];
  (blocked || []).forEach((b) => {
    const a = Math.min(b[0], b[1]), c = Math.max(b[0], b[1]);
    const A = Math.max(lo, a), B = Math.min(hi, c);
    if (B > A) iv.push([A, B]);
  });
  iv.sort((p, q) => p[0] - q[0]);
  const merged = [];
  iv.forEach(([a, b]) => {
    if (merged.length && a <= merged[merged.length - 1][1] + 0.01) merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], b);
    else merged.push([a, b]);
  });
  const gaps = [];
  let cur = lo;
  merged.forEach(([a, b]) => { if (a > cur + 0.01) gaps.push([cur, a]); cur = Math.max(cur, b); });
  if (cur < hi - 0.01) gaps.push([cur, hi]);
  if (!merged.length) gaps.push([lo, hi]);
  if (!gaps.length) return null;
  const d = Math.max(lo, Math.min(hi, desired));
  let best = null;
  gaps.forEach(([a, b]) => {
    const v = Math.max(a, Math.min(b, d));
    if (best == null || Math.abs(v - d) < Math.abs(best - d) - 1e-9) best = v;
  });
  return best;
}

function wallDistance(room, wall, x, z) {
  const { W, D } = roomDims(room);
  const faceZ = D / 2 - WALL_T, faceX = W / 2 - WALL_T;
  if (wall === 'back') return Math.abs(z + faceZ);
  if (wall === 'front') return Math.abs(z - faceZ);
  if (wall === 'left') return Math.abs(x + faceX);
  return Math.abs(x - faceX);
}

// Najlepsze miejsce na obraz: żądana ściana i pozycja, a gdy tam stoi (lub wisi) okno/drzwi — przesunięcie
// wzdłuż ściany na najbliższe wolne pole (margines od otworu i krawędzi ≥ 100 mm); gdy na tej ścianie
// nie ma miejsca, najbliższa inna ściana z wolnym polem. Wysokość pozostaje centerY (domyślnie 1500).
export function freeWallHangSlot(room, wall, along, opts, openings) {
  const o = opts || {};
  const pw = Math.max(100, Number(o.width) || 600);
  const ph = Math.max(100, Number(o.height) || 780);
  const centerY = Number(o.centerY) > 0 ? Number(o.centerY) : PAINTING_HANG_CENTER_Y;
  const marginU = o.openingMargin != null ? Math.max(0, Number(o.openingMargin)) : WALL_HANG_OPENING_MARGIN;
  const edge = o.edgeMargin != null ? Math.max(0, Number(o.edgeMargin)) : WALL_HANG_EDGE_MARGIN;
  const startWall = validWall(wall);
  const startAlong = Number(along) || 0;
  const ref = paintingPoseOnWall(room, startWall, startAlong, { width: pw, height: ph, depth: o.depth, centerY });
  const y0 = centerY - ph / 2, y1 = centerY + ph / 2;
  const startLen = wallAlongLen(room, startWall);
  const startMax = Math.max(0, startLen / 2 - WALL_T - pw / 2 - edge);
  const fallback = { wall: startWall, along: Math.max(-startMax, Math.min(startMax, startAlong)), moved: false };
  const others = WALL_KEYS.filter((k) => k !== startWall)
    .sort((a, b) => wallDistance(room, a, ref.x, ref.z) - wallDistance(room, b, ref.x, ref.z));
  for (const wk of [startWall].concat(others)) {
    const len = wallAlongLen(room, wk);
    const maxU = Math.max(0, len / 2 - WALL_T - pw / 2 - edge);
    const desired = wk === startWall ? startAlong : ((wk === 'left' || wk === 'right') ? ref.z : ref.x);
    const blocked = [];
    (openings || []).forEach((op) => {
      const or = wallOpeningRect(room, op);
      if (!or || or.wall !== wk) return;
      if (Math.min(y1, or.y1) - Math.max(y0, or.y0) <= 1) return; // otwór nie koliduje w pionie z obrazem
      blocked.push([or.c - or.halfW - pw / 2 - marginU, or.c + or.halfW + pw / 2 + marginU]);
    });
    const sl = slopeBlockedInterval(room, wk, pw / 2, y1, o.slope, o.slopeAngle);
    if (sl) blocked.push(sl);
    const free = nearestFreeAlong(desired, -maxU, maxU, blocked);
    if (free != null) return { wall: wk, along: free, moved: wk !== startWall || Math.abs(free - startAlong) > 0.5 };
  }
  return fallback;
}
