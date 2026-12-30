// S346: dane kamery miniaturek pokoi (czyste - bez three, testowalne w Node).
// Kamera stoi WEWNATRZ pomieszczenia (wysokosc oczu ~1450 mm, FOV ~65-77 st.), przy wejsciu / w narozniku,
// i celuje w glowny fragment wnetrza (meble, okno, sciana). Wzorzec: kuchnia szawlowa.
// Nadpisania per slug: eye (mm), px/py/pz (ulamek wymiarow; x/z od srodka, y od podlogi), tx/ty/tz (cel), fov.
// 'az'/'el'/'zoom' = stary tryb zewnetrzny 3/4 (tylko wsteczna zgodnosc).
export const ROOM_ICON_CAM_DEFAULT = Object.freeze({ fov: 72, eye: 1450, px: 0, pz: 0.40, tx: 0, ty: 0.42, tz: -0.24 });

export const ROOM_ICON_CAM = {
  // Kuchnie - kamera przy wejsciu, cel w ciag mebli / wyspe.
  'kuchnia': { fov: 72, px: -0.22, pz: 0.40, tx: 0.05, tz: -0.28 },
  'kuchnia-z-wyspa': { fov: 72, px: -0.20, pz: 0.40, tx: 0.04, tz: -0.10 },
  // Kuchnia szawlowa - wzorzec S311 (bez zmian; ikona nie jest regenerowana).
  'kuchnia-szawlowa': { int: 1, fov: 75, py: 0.76, pz: 0.43, ty: 0.45, tz: -0.25 },
  // S372: Kuchnia WOW - od drzwi (prawy przod) w strone sciany z ciagiem i jadalni.
  'kuchnia-wow': { fov: 48, eye: 1350, px: 0.345, pz: 0.470, tx: -0.143, ty: 0.462, tz: -0.250 },
  // S442: kuchnie referencyjne — od wejscia w strone ciagow/wyspy.
  'kuchnia-ref-01': { fov: 46, eye: 1500, px: 0.0, pz: 0.44, tx: 0.0, ty: 0.50, tz: -0.42 }, // S656: frontalnie jak inspiracja (08.01)
  'kuchnia-ref-03': { fov: 72, eye: 1500, px: 0.30, pz: 0.36, tx: -0.16, ty: 0.42, tz: -0.20 },
  'kuchnia-ref-07': { fov: 74, eye: 1450, px: 0.24, pz: 0.34, tx: -0.16, ty: 0.42, tz: -0.22 },
  'kuchnia-ref-09': { fov: 72, eye: 1500, px: 0.30, pz: 0.34, tx: -0.06, ty: 0.42, tz: -0.16 },
  'kuchnia-ref-02': { fov: 72, eye: 1500, px: 0.30, pz: 0.35, tx: -0.10, ty: 0.42, tz: -0.22 },
  'kuchnia-ref-04': { fov: 74, eye: 1450, px: 0.26, pz: 0.36, tx: -0.10, ty: 0.42, tz: -0.24 },
  'kuchnia-ref-05': { fov: 72, eye: 1500, px: 0.31, pz: 0.38, tx: -0.05, ty: 0.42, tz: -0.18 },
  'kuchnia-ref-06': { fov: 74, eye: 1500, px: 0.26, pz: 0.34, tx: 0.0, ty: 0.42, tz: -0.24 },
  'kuchnia-ref-08': { fov: 70, eye: 1550, px: 0.31, pz: 0.37, tx: -0.08, ty: 0.42, tz: -0.20 },
  'kuchnia-ref-10': { fov: 72, eye: 1500, px: 0.32, pz: 0.37, tx: -0.10, ty: 0.42, tz: -0.20 }, // S385: hero 1,35 m / ~28 mm — witryna w prawej 1/3, pełne klosze, okno w tle
  // Salon - od drzwi (lewy przod) na sofe, TV i stol.
  'salon': { fov: 72, px: -0.14, pz: 0.40, tx: 0.0, tz: -0.22 },
  'salon2': { fov: 72, px: 0.26, pz: 0.40, tx: -0.04, tz: -0.24 },
  'salon-boho': { fov: 72, px: -0.20, pz: 0.40, tx: 0.02, tz: -0.24 },
  // Sypialnie - od drzwi na lozko i szafe.
  'sypialnia': { fov: 72, px: -0.16, pz: 0.40, tx: 0.02, tz: -0.24 },
  'sypialnia-hotelowa': { fov: 72, px: -0.18, pz: 0.40, tx: 0.04, tz: -0.24 },
  // Biuro - od drzwi na scianie lewej na biurko z monitorem i regal.
  'biuro': { fov: 74, px: -0.28, pz: 0.16, tx: 0.02, tz: -0.30 },
  // Lazienki - od drzwi na umywalke, prysznic i WC.
  'lazienka': { fov: 74, px: 0.02, pz: 0.42, tx: 0.0, tz: -0.26 },
  'lazienka-z-wanna': { fov: 74, px: 0.04, pz: 0.42, tx: -0.03, tz: -0.30 },
  // Przedpokoj / pralnia - korytarz od wejscia w glab.
  'przedpokoj': { fov: 74, px: 0.06, pz: 0.42, tx: -0.02, tz: -0.32 },
  'pralnia': { fov: 74, px: -0.08, pz: 0.40, tx: 0.02, tz: -0.32 },
  // Garaz - od bramy na warsztat i regaly przy scianie tylnej.
  'garaz': { fov: 70, px: -0.12, pz: 0.40, tx: -0.04, tz: -0.40 },
  // Poddasza - od drzwi, z widokiem skosu i lozka.
  'poddasze': { fov: 72, px: -0.08, pz: 0.40, tx: 0.03, tz: -0.22 },
  'poddasze-szafa': { fov: 72, px: 0.16, pz: 0.40, tx: -0.10, tz: -0.30 },
  // Pokoje dzieciece / nastolatka - od drzwi na lozko, biurko, regal.
  'nastolatek': { fov: 72, px: -0.10, pz: 0.40, tx: 0.12, tz: -0.16 },
  'niemowlak': { fov: 72, px: 0.02, pz: 0.40, tx: 0.0, tz: -0.22 },
  'pieciolatek': { fov: 72, px: 0.04, pz: 0.40, tx: 0.0, tz: -0.22 },
  // Mieszkanie w bloku - z pokoju dziennego w strone otwartej kuchni i jadalni.
  'mieszkanie': { fov: 75, px: 0.04, pz: -0.44, tx: 0.36, tz: 0.14 },
  // Puste pomieszczenie - naroznik, zeby bylo widac glebie wnetrza.
  'nowe': { fov: 72, px: 0.14, pz: 0.38, tx: -0.18, tz: -0.30 }
};

// Rozwiazuje parametry kamery dla sluga (czyste - testowalne bez three).
export function resolveRoomIconCam(slug, room) {
  const w = (room && room.width) || 3000, h = (room && room.height) || 2500, d = (room && room.depth) || 3000;
  const p = ROOM_ICON_CAM[slug] || {};
  const base = ROOM_ICON_CAM_DEFAULT;
  const isInt = !!p.int || (p.az == null && p.el == null && p.zoom == null);
  if (!isInt) return { mode: 'orbit', p };
  const eye = p.eye != null ? p.eye : (p.py != null ? h * p.py : base.eye);
  return {
    mode: 'int',
    fov: p.fov != null ? p.fov : base.fov,
    pos: {
      x: w * (p.px != null ? p.px : base.px),
      y: Math.min(h - 120, eye),
      z: d * (p.pz != null ? p.pz : base.pz)
    },
    aim: {
      x: w * (p.tx != null ? p.tx : base.tx),
      y: h * (p.ty != null ? p.ty : base.ty),
      z: d * (p.tz != null ? p.tz : base.tz)
    }
  };
}
