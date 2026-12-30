// S407: kadry startowe wybranych przykladow (poza domyslnym scene.frameRoom).
// S426: takze karty specjalne — kamera wewnatrz pomieszczenia, mebel w kadrze, nie zza sciany.
const PODDASZE_SZAFY = Object.freeze({ pos: Object.freeze([-900, 1680, 1850]), target: Object.freeze([-200, 1000, -1550]) }); // S432: kadr z łóżkiem i szafą, mniej pustej ściany
const PODDASZE = Object.freeze({ pos: Object.freeze([-1000, 1700, 1500]), target: Object.freeze([150, 950, -1300]) }); // S432: łóżko + skos/świetliki
const SALON = Object.freeze({ pos: Object.freeze([600, 1750, 1900]), target: Object.freeze([-250, 850, -800]) }); // S432: kanapy + cały dywan w kadrze
const NIEMOWLAK = Object.freeze({ pos: Object.freeze([-50, 1650, 1500]), target: Object.freeze([100, 750, -800]) }); // S432: łóżeczko i komoda bez ściętych mebli
const MIESZKANIE_BLOK = Object.freeze({ pos: Object.freeze([100, 1650, -2200]), target: Object.freeze([2300, 950, 1400]) });
const PARTER_DOM = Object.freeze({ pos: Object.freeze([5000, 1650, 1100]), target: Object.freeze([1500, 1100, -2500]) });
const KUCHNIA_SZAWLOWA = Object.freeze({ pos: Object.freeze([300, 1550, 1300]), target: Object.freeze([-100, 1050, -950]) });
const KUCHNIA_WOW = Object.freeze({ pos: Object.freeze([1200, 1650, 1650]), target: Object.freeze([-150, 1100, -900]) });
const REF01 = Object.freeze({ pos: Object.freeze([250, 1500, 1850]), target: Object.freeze([-750, 1350, -1750]) }); // S656: frontalnie jak inspiracja (cel w lewej 1/3 → wyśrodkowany ciąg + wyspa w dole kadru)
const REF03 = Object.freeze({ pos: Object.freeze([1300, 1650, 1400]), target: Object.freeze([-800, 950, -900]) });
const REF07 = Object.freeze({ pos: Object.freeze([700, 1550, 900]), target: Object.freeze([-500, 950, -700]) });
const REF09 = Object.freeze({ pos: Object.freeze([550, 1200, 600]), target: Object.freeze([-350, 1000, -1100]) }); // S548: detal trawertynowej wyspy i półki
const REF02 = Object.freeze({ pos: Object.freeze([-1500, 1550, 1600]), target: Object.freeze([-100, 950, -700]) }); // S548: od lewej na okno i bark
const REF04 = Object.freeze({ pos: Object.freeze([350, 1420, 1250]), target: Object.freeze([-550, 1000, -1050]) }); // S548: front na okno/backslash (mniej pustej ściany z lewej)
const REF05 = Object.freeze({ pos: Object.freeze([-900, 1550, 1550]), target: Object.freeze([-500, 1000, -800]) }); // S548: lekko z lewej na U
const REF06 = Object.freeze({ pos: Object.freeze([600, 1550, 1450]), target: Object.freeze([-200, 1000, -800]) }); // S548: na U ze stołem
const REF08 = Object.freeze({ pos: Object.freeze([1900, 1700, 1650]), target: Object.freeze([-300, 1050, -900]) });
const REF10 = Object.freeze({ pos: Object.freeze([-1400, 1550, 1750]), target: Object.freeze([-100, 1000, -800]) }); // S548: od lewej na bar + okno

export const SAMPLE_CAMERAS = Object.freeze({
  'Poddasze — szafa pod skos': PODDASZE_SZAFY,
  'Poddasze - szafa pod skos': PODDASZE_SZAFY,
  'Poddasze': PODDASZE,
  'Salon': SALON,
  'Pokój niemowlaka': NIEMOWLAK,
  'Mieszkanie w bloku': MIESZKANIE_BLOK,
  'Parter': PARTER_DOM,
  'Kuchnia szałwiowa (U)': KUCHNIA_SZAWLOWA,
  'Sage U-kitchen': KUCHNIA_SZAWLOWA,
  'Kuchnia WOW (2026)': KUCHNIA_WOW,
  'WOW kitchen (2026)': KUCHNIA_WOW,
  'Biały minimalizm z wyspą': REF01, 'White minimalism with island': REF01,
  'Oliwka z mosiądzem': REF03, 'Olive with brass': REF03,
  'Mała kuchnia L': REF07, 'Small L kitchen': REF07,
  'Japandi z trawertynem': REF09, 'Japandi with travertine': REF09,
  'Dąb skandynawski': REF02, 'Scandinavian oak': REF02,
  'Lastryko + fluted dąb': REF04, 'Terrazzo + fluted oak': REF04,
  'Shaker ecru': REF05, 'Ecru shaker': REF05,
  'U z okapem': REF06, 'U-shape with hood': REF06,
  'Industrialny grafit': REF08, 'Graphite industrial': REF08,
  'Wyspa z jadalnią': REF10, 'Island with dining area': REF10
});

function normalizeName(name) {
  return String(name == null ? '' : name).replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim();
}

export function sampleCameraFor(name) {
  if (!name) return null;
  const direct = SAMPLE_CAMERAS[name];
  if (direct) return direct;
  const norm = normalizeName(name);
  for (const k of Object.keys(SAMPLE_CAMERAS)) {
    if (normalizeName(k) === norm) return SAMPLE_CAMERAS[k];
  }
  return null;
}

export function applySampleCamera(scene, name) {
  const c = sampleCameraFor(name);
  if (!c || !scene || typeof scene.setCamState !== 'function') return false;
  scene.setCamState({ pos: c.pos.slice(), target: c.target.slice() });
  // S426: widocznosc scian zalezy od pozycji kamery — przelicz po ustawieniu kadru.
  if (typeof scene.updateRoomVisibility === 'function') {
    try { scene.updateRoomVisibility({ x: c.pos[0], y: c.pos[1], z: c.pos[2] }); } catch (e) {}
  }
  return true;
}
