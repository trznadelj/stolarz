// sink-types.js — biblioteka zlewów (typy inspirowane ofertą sklepów branżowych: IKEA, OBI, Leroy Merlin, Deante, OLMet).
// Nazwy pospolite, wspólne parametry dla appliances.js (geometria), kitchen.js (kreator kuchni) i props.js (panel właściwości).

export const SINK_TYPES = [
  { id: 'bowl', labelKey: 'sink.type.bowl' },            // nablatowy 1-komorowy (stal)
  { id: 'bowl15', labelKey: 'sink.type.bowl15' },        // nablatowy 1,5-komorowy (duża + mała misa)
  { id: 'double', labelKey: 'sink.type.double' },        // nablatowy 2-komorowy (dwie równe misy)
  { id: 'drainer', labelKey: 'sink.type.drainer' },      // misa + żebrowany ociekacz (prawa/lewa)
  { id: 'undermount', labelKey: 'sink.type.undermount' },// podblatowy (bez ramki, krawędź blatu na równo)
  { id: 'ceramic', labelKey: 'sink.type.ceramic' }       // ceramiczny / granitowy (biały, beżowy, grafit)
];

export const DEFAULT_SINK_TYPE = 'bowl';
export const DEFAULT_SINK_COLOR = 'white';
export const DEFAULT_SINK_DRAIN_SIDE = 'right';

// Kolory zlewów ceramicznych/granitowych (id → hex).
export const SINK_COLORS = {
  white: 0xf1efe9,
  beige: 0xe2d4b8,
  graphite: 0x3b3c38 // S381: grafit zlewu wg palety WOW v2 (#3B3C38)
};

export function normalizeSinkType(v) {
  return SINK_TYPES.some((t) => t.id === v) ? v : DEFAULT_SINK_TYPE;
}
export function sinkTypeById(v) {
  const id = normalizeSinkType(v);
  return SINK_TYPES.find((t) => t.id === id) || SINK_TYPES[0];
}
export function normalizeSinkColor(v) {
  return Object.prototype.hasOwnProperty.call(SINK_COLORS, v) ? v : DEFAULT_SINK_COLOR;
}
export function normalizeSinkDrainSide(v) {
  return v === 'left' ? 'left' : DEFAULT_SINK_DRAIN_SIDE;
}

// Wymiary typowe (mm): zlew 560 × 460, ramka 46 mm, misa o głębokości 180 mm (ceramika 190 mm).
export const SINK_GEOM = {
  rimW: 46,
  rimWceramic: 56,
  rimH: 18,
  rimHceramic: 24,
  basinDepth: 180,
  basinDepthCeramic: 190,
  auxDepth: 125,
  counterThickness: 38,
  faucetBaseR: 15
};

// Kuchnia (kreator 2D → blat w projekcie): zlew 560 × 460 w blacie głębokim 620 mm,
// wysunięty do przodu (transform.z = +40 względem środka blatu = 370 mm od lica ściany),
// żeby bateria (i cały zlew) wypadały PRZED parapetem okna (parapet wystaje 70 mm od ściany).
export const KITCHEN_SINK = {
  width: 560,
  depth: 460,
  zOffset: 40
};

// Wycięcie w blacie pod zlew (S152): zawsze MNIEJSZE od zewnętrznych wymiarów zlewu.
// - zlew nablatowy: ramka (rimW 46 mm stal / 56 mm ceramika) zakrywa krawędź otworu — zakładka 20 mm na stronę;
// - undermount: bez ramki, otwór mniejszy od wanny o 6 mm (3 mm na stronę), żeby blat zakrył górną krawędź misy.
export const SINK_CUTOUT = {
  rimOverlap: 20,
  underGap: 6
};

// Zlew w kuchni (kreator 2D) dopasowany do szerokości szafki pod zlew: 560 max, 300 min, 20 mm zapasu z każdej strony.
// Ta sama formuła dla dekoracji zlewu (appliances.js) i wycięcia blatu (kitchen.js).
export function kitchenSinkSize(itemWidth) {
  const iw = Number(itemWidth) || 0;
  return {
    w: Math.min(KITCHEN_SINK.width, Math.max(300, iw - 40)),
    d: KITCHEN_SINK.depth
  };
}

// Prostokąt wanny zlewu w układzie lokalnym zlewu (x wzdłuż szerokości, z w głąb, +z = przód):
// dla nablatowych to światło ramki (wewnętrzne krawędzie), dla undermount — zewnętrzne krawędzie wanny pod blatem.
export function sinkTubRect(type, w, d) {
  const sType = normalizeSinkType(type);
  const ww = Number(w) || KITCHEN_SINK.width, dd = Number(d) || KITCHEN_SINK.depth;
  if (sType === 'undermount') return { x0: -ww / 2 + 2, x1: ww / 2 - 2, z0: -dd / 2 + 10, z1: dd / 2 - 10 };
  const rimW = sType === 'ceramic' ? SINK_GEOM.rimWceramic : SINK_GEOM.rimW;
  return { x0: -ww / 2 + rimW, x1: ww / 2 - rimW, z0: -dd / 2 + rimW, z1: dd / 2 - rimW };
}

// Wymiary wycięcia w blacie pod zlew danego typu i rozmiaru (sinkW × sinkD = zewnętrzne wymiary zlewu).
export function sinkCutoutFor(type, sinkW, sinkD) {
  const sType = normalizeSinkType(type);
  const ww = Number(sinkW) || KITCHEN_SINK.width, dd = Number(sinkD) || KITCHEN_SINK.depth;
  if (sType === 'undermount') {
    const t = sinkTubRect(sType, ww, dd);
    return {
      w: Math.max(20, Math.round(t.x1 - t.x0 - SINK_CUTOUT.underGap)),
      d: Math.max(20, Math.round(t.z1 - t.z0 - SINK_CUTOUT.underGap))
    };
  }
  const rimW = sType === 'ceramic' ? SINK_GEOM.rimWceramic : SINK_GEOM.rimW;
  // Nie schodzimy poniżej światła misy (w − 2*rimW): wycięcie musi być szersze niż wnętrze wanny,
  // a węższe niż zewnętrzna krawędź zlewu (ramka zakrywa krawędź otworu).
  const minW = ww - 2 * rimW + 2, minD = dd - 2 * rimW + 2;
  return {
    w: Math.round(Math.max(minW, ww - 2 * SINK_CUTOUT.rimOverlap)),
    d: Math.round(Math.max(minD, dd - 2 * SINK_CUTOUT.rimOverlap))
  };
}
