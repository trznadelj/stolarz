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
  graphite: 0x3f444b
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
  zOffset: 40,
  cutoutFront: 40
};
