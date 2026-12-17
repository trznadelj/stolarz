import * as store from './js/store.js';
import * as scene from './js/scene.js';
import * as interaction from './js/interaction.js';
import * as props from './js/props.js';
import * as templates from './js/templates.js';
import * as decorations from './js/decorations.js';
import * as plan from './js/plan.js';
import * as bom from './js/bom.js';
import * as cut from './js/cut.js';
import * as api from './js/api.js';
import * as ui from './js/ui.js';
import * as drc from './js/drc.js';
import * as i18n from './js/i18n.js';
import { preloadHingeModels } from './js/hinge.js';
import * as THREE from 'three';
import * as hints from './js/hints.js';

const $ = store.$;

// Data (miesiąc + dzień) <-> dzień roku (1..365) dla panelu Słońce.
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function dayOfYear(m, d) { let s = 0; for (let i = 0; i < m - 1; i++) s += DAYS_IN_MONTH[i]; return s + d; }
function monthDayFromDoY(doy) {
  doy = Math.max(1, Math.min(365, doy));
  let rem = doy, m = 1;
  for (let i = 0; i < 12; i++) { if (rem <= DAYS_IN_MONTH[i]) { m = i + 1; break; } rem -= DAYS_IN_MONTH[i]; }
  return { month: m, day: rem };
}
function fillSunDays(month, selDay) {
  const dSel = $('sun-day');
  const ndays = DAYS_IN_MONTH[month - 1];
  dSel.innerHTML = '';
  for (let i = 1; i <= ndays; i++) {
    const o = document.createElement('option'); o.value = i; o.textContent = i;
    if (i === selDay) o.selected = true;
    dSel.appendChild(o);
  }
}
function populateSunDate(doy) {
  const md = monthDayFromDoY(doy);
  const mSel = $('sun-month');
  mSel.innerHTML = '';
  for (let i = 1; i <= 12; i++) {
    const o = document.createElement('option'); o.value = i; o.textContent = i18n.t('mon.' + i);
    if (i === md.month) o.selected = true;
    mSel.appendChild(o);
  }
  fillSunDays(md.month, md.day);
}

// Wysokość sufitu (Y) w punkcie x — uwzględnia skos zwykły lub łamany (płaski sufit + skos pod kątem).
function ceilingYAt(x) {
  const room = store.room || {};
  const w = room.width || 0;
  const hh = room.height || 2500;
  const slopeDrop = Math.min(store.slope || 0, hh - 200);
  if (slopeDrop <= 0 || w <= 0) return hh;
  const slopeAngle = Math.max(5, Math.min(85, store.slopeAngle || 40)) * Math.PI / 180;
  const slopeRun = slopeDrop / Math.tan(slopeAngle);
  if (slopeRun >= w) return hh - (slopeDrop * (x + w / 2)) / w;
  if (x <= w / 2 - slopeRun) return hh;
  return hh - (slopeDrop * (x - (w / 2 - slopeRun))) / slopeRun;
}

const ROOM_PRESETS = [
  { name: 'Salon', w: 5000, h: 2500, d: 4000 },
  { name: 'Sypialnia', w: 3500, h: 2500, d: 4000 },
  { name: 'Biuro', w: 3000, h: 2500, d: 3000 },
  { name: 'Przedpokój', w: 2000, h: 2500, d: 4000 },
  { name: 'Garaż', w: 5000, h: 2600, d: 6000 },
  { name: 'Poddasze', w: 4000, h: 2600, d: 3500, slope: 900 },
  { name: 'Kuchnia', w: 4000, h: 2500, d: 3500 }
];

// Umeblowanie przykładowych pomieszczeń (kind, x, z, obrót Y w stopniach).
const ROOM_FURNISH = {
  'Salon': [
    { kind: 'rtv', x: 0, z: -1780, ry: 0, material: 'm-walnut18' },
    { kind: 'regal', x: -2080, z: -1830, ry: 0, material: 'm-walnut18' },
    { kind: 'witryna', x: 2080, z: -1780, ry: 0, material: 'm-walnut18' },
    { kind: 'komoda', x: 0, z: 1770, ry: 180, material: 'm-walnut18' },
    { kind: 'stol', x: 1700, z: 800, ry: 0, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 600, z: 800, ry: -90, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 1700, z: 1600, ry: 180, material: 'm-walnut18' },
    { kind: 'krzeslo', x: 1700, z: 0, ry: 0, material: 'm-walnut18' },
    { dec: 'telewizor', x: 0, z: -1780, y: 450 },
    { dec: 'dywan', x: 0, z: -300 },
    { dec: 'wazon-kwiaty', x: 0, z: 1770, y: 800 },
    { dec: 'lampka', x: -300, z: 1770, y: 800 },
    { dec: 'lampa-sufitowa', x: 0, z: -400 }
  ],
  'Sypialnia': [
    { kind: 'lozko', x: 0, z: -980, ry: 0, material: 'm-oak-natural18' },
    { kind: 'szafa-przesuwna', x: 1420, z: 0, ry: 90, material: 'm-whitegloss18' },
    { kind: 'komoda', x: -1520, z: 0, ry: -90, material: 'm-sonoma18' },
    { kind: 'nocna', x: -1025, z: -1500, ry: 0, material: 'm-oak-natural18' },
    { kind: 'nocna', x: 1025, z: -1500, ry: 0, material: 'm-oak-natural18' },
    { dec: 'dywan', x: 0, z: -980 },
    { dec: 'poduszki', x: 0, z: -980, y: 280 },
    { dec: 'lampka', x: -1025, z: -1500, y: 500 }
  ],
  'Biuro': [
    { kind: 'biurko', x: 0, z: -1180, ry: 0, material: 'm-oak-rustic18' },
    { kind: 'regal', x: -1080, z: -1330, ry: 0, material: 'm-sonoma18' },
    { kind: 'biurko-sz', x: 0, z: 1180, ry: 180, material: 'm-white18' },
    { dec: 'laptop', x: 0, z: -1180, y: 750 },
    { dec: 'lampka', x: 350, z: -1180, y: 750 },
    { dec: 'ksiazki', x: -1080, z: -1330, y: 900 },
    { dec: 'fotel-biurowy', x: 0, z: -500, ry: 180 }
  ],
  'Przedpokój': [
    { kind: 'szafka-przedpokoj', x: 0, z: -1680, ry: 0, material: 'm-cream18' },
    { kind: 'regal', x: -820, z: 0, ry: -90, material: 'm-walnut18' },
    { dec: 'dywan', x: 0, z: -800 }
  ],
  'Garaż': [
    { kind: 'regal', x: -2000, z: -2830, ry: 0, material: 'm-grey18' },
    { kind: 'regal', x: 0, z: -2830, ry: 0, material: 'm-grey18' },
    { kind: 'regal', x: 2000, z: -2830, ry: 0, material: 'm-grey18' },
    { kind: 'szafka-wiszaca', x: -2340, z: -2200, ry: -90, material: 'm-anthracite18', y: 1700 },
    { dec: 'ksiazki', x: -2000, z: -2830, y: 900 }
  ],
  'Poddasze': [
    { kind: 'szafa', x: -1700, z: 1100, ry: -90, material: 'm-white18' },
    { kind: 'lozko', x: 200, z: -750, ry: 0, material: 'm-oak-natural18' },
    { kind: 'nocna', x: -1050, z: -1400, ry: 0, material: 'm-oak-natural18' },
    { dec: 'dywan', x: 200, z: -750 },
    { dec: 'poduszki', x: 200, z: -1250, y: 280 },
    { dec: 'lampka', x: -1050, z: -1400, y: 500 },
    { dec: 'lampa-sufitowa', x: -300, z: -300 }
  ],
  'Kuchnia': [
    { kind: 'szafka-kuchenna', x: -1050, z: -1420, ry: 0, material: 'm-white18' },
    { kind: 'szuflady-kuchnia', x: -450, z: -1420, ry: 0, material: 'm-white18' },
    { kind: 'szafka-kuchenna', x: 150, z: -1420, ry: 0, material: 'm-white18' },
    { kind: 'szuflady-kuchnia', x: 750, z: -1420, ry: 0, material: 'm-white18' },
    { kind: 'szafka-cargo', x: 1200, z: -1420, ry: 0, material: 'm-white18' },
    { kind: 'blat', x: 0, z: -1420, ry: 0, material: 'm-sonoma18', overrides: { width: 2700 } },
    { kind: 'szafka-wiszaca', x: -450, z: -1420, ry: 0, material: 'm-white18', y: 1400, overrides: { height: 1100 } },
    { kind: 'szafka-wiszaca', x: 750, z: -1420, ry: 0, material: 'm-white18', y: 1400, overrides: { height: 1100 } },
    { kind: 'slupek', x: 1750, z: -1420, ry: 0, material: 'm-white18' },
    { kind: 'stol', x: -600, z: 200, ry: 0, material: 'm-oak-natural18' },
    { kind: 'krzeslo', x: -600, z: -400, ry: 0, material: 'm-oak-natural18' },
    { kind: 'krzeslo', x: -600, z: 800, ry: 180, material: 'm-oak-natural18' },
    { kind: 'krzeslo', x: -1200, z: 200, ry: -90, material: 'm-oak-natural18' },
    { kind: 'krzeslo', x: 0, z: 200, ry: 90, material: 'm-oak-natural18' },
    { dec: 'mikrofalowka', x: -450, z: -1420, y: 759 },
    { dec: 'wazon-kwiaty', x: 750, z: -1420, y: 759 },
    { dec: 'obraz', x: 1750, z: -1680, y: 1600 },
    { dec: 'kuchenka-indukcyjna', x: 150, z: -1420, y: 759 },
    { dec: 'okap', x: 150, z: -1420, y: 1400 },
    { dec: 'zlew', x: -1050, z: -1420, y: 759 },
    { dec: 'lodowka', x: -1700, z: -1390, ry: 0 }
  ]
};

// Parter domu wg rzutu (cm → mm): bryła główna 11450 × 8950, wys. 2700; z garażem (45°) całość 20780.
// Ściany działowe definiowane odcinkami; doors = przerwy [od, do] w mm liczone wzdłuż odcinka.
const PARTER_WALL_DEFS = [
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
  { x1: -1750, z1: 1525, x2: 5275, z2: 1525, doors: [[150, 1050], [3225, 5425]] },
  // garaż (obrócony 45°) + łącznik do bryły głównej
  ...(() => {
    const C = { x: -10764, z: 5800 };
    const u = { x: Math.SQRT1_2, z: -Math.SQRT1_2 };
    const v = { x: Math.SQRT1_2, z: Math.SQRT1_2 };
    const hu = 3250, hv = 2820;
    const p = (su, sv) => ({ x: C.x + u.x * su * hu + v.x * sv * hv, z: C.z + u.z * su * hu + v.z * sv * hv });
    const a = p(1, -1), b = p(1, 1), c = p(-1, 1), d = p(-1, -1);
    const farLen = 2 * hv;
    return [
      { x1: a.x, z1: a.z, x2: b.x, z2: b.z, doors: [[3371, 4870]] },
      { x1: b.x, z1: b.z, x2: c.x, z2: c.z, doors: [] },
      { x1: c.x, z1: c.z, x2: d.x, z2: d.z, doors: [[(farLen - 2500) / 2, (farLen + 2500) / 2]] },
      { x1: d.x, z1: d.z, x2: a.x, z2: a.z, doors: [] },
      { x1: -5725, z1: 1540, x2: -8077, z2: 3892, doors: [] },
      { x1: -5725, z1: 3660, x2: -7016, z2: 4951, doors: [] }
    ];
  })()
];
const PARTER_DOORS = [
  { x: -1750, z: -1000, w: 900, ry: Math.PI / 2 }, // pokój (jedyne drzwi, D1 90)
  { x: -1750, z: 500, w: 800, ry: Math.PI / 2 },   // łazienka
  { x: -2200, z: 3025, w: 900, ry: 0 },            // 1/9 Kotłownia (z wiatrołapu)
  { x: -1150, z: 1525, w: 900, ry: 0 },            // hol → wiatrołap (druga strona tej samej ściany)
  { x: -1100, z: 4450, w: 1000, ry: 0 },           // drzwi wejściowe (DW 100) — jedne
  { x: 1040, z: -4466, w: 880, ry: 0, mat: 'm-glass4', th: 8 }, // taras 1. skrzydło (szkło)
  { x: 1950, z: -4466, w: 880, ry: 0, mat: 'm-glass4', th: 8 }, // taras 2. skrzydło (szkło)
  { x: 2860, z: -4466, w: 880, ry: 0, mat: 'm-glass4', th: 8 }, // taras 3. skrzydło (szkło)
  { x: -5690, z: 2600, w: 1000, ry: Math.PI / 2 }  // dom → łącznik / garaż
];
// Klatka schodowa (U-kształtna, niesymetryczna) w rzucie.
const PARTER_STAIRS = [{ x1: -1600, x2: 250, z1: -4000, z2: -1150 }];
// Otwory (okna/drzwi) na ścianach zewnętrznych parteru wg rzutu.
const PARTER_OPENINGS = [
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
const PARTER_LABELS = [
  { x: -3500, z: -2300, name: 'Pokój' },
  { x: -3500, z: 350, name: 'Łazienka' },
  { x: -4450, z: 2300, name: 'Pom. gosp.' },
  { x: -2750, z: 2000, name: 'Kotłownia' },
  { x: -700, z: -2500, name: 'Schody' },
  { x: -700, z: 200, name: 'Hol' },
  { x: -700, z: 3400, name: 'Wiatrołap' },
  { x: -3500, z: 3500, name: 'Wiatrołap' },
  { x: 2700, z: -1200, name: 'Salon' },
  { x: 2900, z: 2700, name: 'Kuchnia' },
  { x: -10800, z: 5800, name: 'Garaż' }
];
// Łamie odcinek ściany na segmenty z przerwami na drzwi.
function parterWallSegments() {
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
const ROOM_OPENINGS = {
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
  'Garaż': [
    { type: 'garage', wall: 'front', pos: 0.5 },
    { type: 'window', wall: 'back', pos: 0.3 }
  ],
  'Poddasze': [
    { type: 'door', wall: 'front', pos: 0.5 },
    { type: 'window', wall: 'left', pos: 0.3 },
    { type: 'roof', wall: 'roof', pos: 0.5 }
  ],
  'Kuchnia': [
    { type: 'door', wall: 'front', pos: 0.25 },
    { type: 'window', wall: 'back', pos: 0.225, w: 700 }
  ]
};

function placeFurniture(kind, x, z, ry, material, y, overrides) {
  const tpl = templates.getTemplate(kind);
  if (!tpl) return;
  const params = Object.assign({}, tpl.defaults, overrides || {});
  if (material) params.materialId = material;
  const els = templates.generateFor(kind, params);
  const gid = store.newId('g');
  const rad = (ry * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const yRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -rad);
  els.forEach((e) => {
    e.groupId = gid;
    const cx = e.transform.x, cz = e.transform.z;
    e.transform.x = cx * cos - cz * sin + x;
    e.transform.z = cx * sin + cz * cos + z;
    if (y) e.transform.y += y;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(e.transform.rx || 0, e.transform.ry || 0, e.transform.rz || 0, 'XYZ'));
    q.premultiply(yRot);
    const ne = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    e.transform.rx = ne.x; e.transform.ry = ne.y; e.transform.rz = ne.z;
  });
  store.state.elements = store.state.elements.concat(els);
  store.state.groups.push({ id: gid, name: tpl.label(), memberIds: els.map((e) => e.id), assembly: { kind, params, origin: { x, y: y || 0, z }, rotation: ry || 0 } });
}

function placeDecoration(decId, x, z, ry, y) {
  const dec = decorations.decorationById(decId);
  if (!dec) return;
  const el = decorationElement(dec, x, z, ry, y);
  store.state.elements.push(el);
}

// Buduje element dekoracji: model GLB lub sprzęt proceduralny (AGD).
function decorationElement(dec, x, z, ry, y) {
  if (dec.proc) {
    return {
      id: store.newId(), type: 'appliance', appliance: dec.proc, name: i18n.t(dec.labelKey),
      materialId: store.state.materials[0].id, width: dec.width || 600, height: dec.height || 200, depth: dec.depth || 500, grain: 0,
      transform: { x, y: dec.hanging ? ceilingYAt(x) : (y || 0), z, rx: 0, ry: ((ry || 0) * Math.PI) / 180, rz: 0 }
    };
  }
  return {
    id: store.newId(), type: 'model', model: dec.model, name: i18n.t(dec.labelKey),
    materialId: store.state.materials[0].id, width: dec.width || 200, height: dec.height || 200, depth: 200, grain: 0, flat: !!dec.flat, hanging: !!dec.hanging,
    rot: dec.rot ? { rx: (dec.rot.rx || 0) * Math.PI / 180, ry: (dec.rot.ry || 0) * Math.PI / 180, rz: (dec.rot.rz || 0) * Math.PI / 180 } : null,
    transform: { x, y: dec.hanging ? ceilingYAt(x) : (y || 0), z, rx: 0, ry: ((ry || 0) * Math.PI) / 180, rz: 0 }
  };
}

function furnishRoom(name) {
  const furn = ROOM_FURNISH[name];
  if (!furn) return;
  store.pushUndo();
  store.state.elements = [];
  store.state.groups = [];
  store.state.hardware = [];
  store.clearOpenings();
  store.clearPlanWalls();
  store.setPlanStairs([]);
  store.setPlanLabels([{ x: 0, z: 0, name: name }]);
  (ROOM_OPENINGS[name] || []).forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w));
  furn.forEach((f) => {
    if (f.dec) placeDecoration(f.dec, f.x, f.z, f.ry || 0, f.y || 0);
    else placeFurniture(f.kind, f.x, f.z, f.ry || 0, f.material, f.y, f.overrides);
  });
  store.setSelectedId(null);
  store.setMultiSelect([]);
  afterStateChange();
  scene.updateRoom();
  // przykładowe pomieszczenia: ustaw kamerę tak, by całość była dobrze widoczna
  applyViewUI('persp');
  scene.frameRoom();
}

let draftTimer = null;
function refreshDraftButton() {
  try { const rb = $('btn-restore-draft'); if (rb) rb.classList.toggle('hidden', !localStorage.getItem('stolarz_draft')); } catch (e) {}
}
function saveDraftSoon() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    try {
      const s = store.state || {};
      const hasContent = !!((s.elements && s.elements.length) || (store.planWalls && store.planWalls.length) || (store.openings && store.openings.length));
      if (hasContent) localStorage.setItem('stolarz_draft', JSON.stringify(store.serializeProject()));
      // pusty projekt nie kasuje zapisanego szkicu — można go przywrócić z menu Plik
    } catch (e) {}
    refreshDraftButton();
  }, 500);
}
function afterStateChange() {
  saveDraftSoon();
  $('project-name').value = store.state.name;
  scene.buildScene();
  scene.applyHighlight();
  scene.updateDimensions();
  scene.updateHandles();
  ui.refreshMaterialsList();
  ui.refreshHardwareList();
  props.refreshProps();
  store.updateUndoButtons();
}

function applyDecoration(id) {
  const dec = decorations.decorationById(id);
  if (!dec) return;
  store.pushUndo();
  const sx = decorations.spawnX();
  const el = decorationElement(dec, sx, 0, 0, 0);
  store.state.elements.push(el);
  store.setPickedGroup(false);
  afterStateChange();
  scene.setSelected(el.id);
}

function renderDecorations() {
  const grid = $('decorations-grid');
  if (!grid) return;
  grid.innerHTML = '';
  decorations.DECORATIONS.forEach((dec) => {
    const b = document.createElement('button');
    b.className = 'tpl-card';
    const icon = document.createElement('span');
    icon.className = 'tpl-icon';
    const img = document.createElement('img');
    img.src = 'icons/' + dec.id + '.png';
    img.alt = '';
    img.onerror = () => { icon.textContent = dec.icon || '🪑'; img.remove(); };
    icon.appendChild(img);
    const label = document.createElement('span');
    label.textContent = i18n.t(dec.labelKey);
    b.appendChild(icon);
    b.appendChild(label);
    b.onclick = () => { applyDecoration(dec.id); $('overlay-decorations').classList.add('hidden'); };
    grid.appendChild(b);
  });
}

function addElement(type) {
  if (type === 'frame') { templates.addFrameGroup(); return; }
  store.pushUndo();
  let el;
  if (type === 'confirmat' || type === 'eccentric') {
    const sel = store.getEl(store.selectedId);
    const pos = sel ? { x: sel.transform.x, y: sel.transform.y, z: sel.transform.z } : { x: 0, y: 0, z: 0 };
    el = store.newConnection(type, pos);
    el.panelIds = sel ? [sel.id] : [];
    store.state.elements.push(el);
    afterStateChange();
    scene.setSelected(el.id);
    return;
  }
  if (type === 'panel') el = store.newPanel({ name: i18n.t('n.panel') + ' ' + (store.state.elements.length + 1) });
  else if (type === 'door') el = store.newDoor({ name: i18n.t('n.door') + ' ' + (store.state.elements.length + 1) });
  else el = store.newDrawer({ name: i18n.t('n.drawer') + ' ' + (store.state.elements.length + 1) });
  el.transform.x = (Math.random() * 400) - 200;
  el.transform.z = (Math.random() * 400) - 200;
  el.transform.y = (el.height || 100) / 2;
  store.state.elements.push(el);
  afterStateChange();
  scene.setSelected(el.id);
}

function groupSelected() {
  const ids = (store.multiSelect || []).filter((id) => store.getEl(id));
  if (ids.length < 2) { alert('Zaznacz co najmniej 2 elementy (Ctrl+klik), aby je zgrupować.'); return; }
  store.pushUndo();
  const gid = store.newId('g');
  ids.forEach((id) => {
    const el = store.getEl(id);
    const oldGid = el.groupId;
    el.groupId = gid;
    if (oldGid) {
      const og = store.state.groups.find((g) => g.id === oldGid);
      if (og) {
        og.memberIds = og.memberIds.filter((mid) => mid !== id);
        if (og.memberIds.length < 2) store.state.groups = store.state.groups.filter((g) => g.id !== oldGid);
      }
    }
  });
  store.state.groups.push({ id: gid, name: 'Grupa ' + (store.state.groups.length + 1), memberIds: ids.slice() });
  store.setMultiSelect(ids.slice());
  store.setSelectedId(ids[ids.length - 1]);
  afterStateChange();
}

// Połączenie sąsiadujących płyt: otwiera okno wyboru typu i liczby łączników.
function connectSelected() {
  const ids = (store.multiSelect || []).filter((id) => {
    const el = store.getEl(id);
    return el && el.type === 'panel';
  });
  if (ids.length < 2) { alert('Zaznacz co najmniej 2 płyty (Ctrl+klik), aby je połączyć.'); return; }
  let pairs = 0;
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (touching(ids[i], ids[j])) pairs++;
  const info = $('connect-info');
  if (info) info.textContent = pairs
    ? ('Zaznaczono ' + ids.length + ' płyt, wykryto ' + pairs + ' styków.')
    : ('Zaznaczono ' + ids.length + ' płyt, ale NIE wykryto stykających się płyt — płyty zostaną tylko zgrupowane (bez łączników).');
  $('overlay-connect').classList.remove('hidden');
}

function doConnect() {
  $('overlay-connect').classList.add('hidden');
  const ids = (store.multiSelect || []).filter((id) => {
    const el = store.getEl(id);
    return el && el.type === 'panel';
  });
  if (ids.length < 2) return;
  const type = ($('connect-type') && $('connect-type').value) || 'confirmat';
  const n = Math.max(1, Math.round(Number(($('connect-points') && $('connect-points').value) || 1)));
  const conns = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      conns.push.apply(conns, connectionsBetween(ids[i], ids[j], type, n));
    }
  }
  store.pushUndo();
  const gid = store.newId('g');
  ids.forEach((id) => {
    const el = store.getEl(id);
    const oldGid = el.groupId;
    el.groupId = gid;
    if (oldGid) {
      const og = store.state.groups.find((g) => g.id === oldGid);
      if (og) {
        og.memberIds = og.memberIds.filter((mid) => mid !== id);
        if (og.memberIds.length < 2) store.state.groups = store.state.groups.filter((g) => g.id !== oldGid);
      }
    }
  });
  const members = ids.slice();
  conns.forEach((c) => { c.groupId = gid; members.push(c.id); store.state.elements.push(c); });
  store.state.groups.push({ id: gid, name: 'Zestaw ' + (store.state.groups.length + 1), memberIds: members });
  store.setMultiSelect(ids.slice());
  store.setSelectedId(ids[ids.length - 1]);
  afterStateChange();
}

// Czy obwiednie dwóch płyt stykają się (odległość <= tol na każdej osi).
function touching(aId, bId) {
  const ga = scene.elementGroups.get(aId), gb = scene.elementGroups.get(bId);
  if (!ga || !gb) return false;
  const ba = new THREE.Box3().setFromObject(ga);
  const bb = new THREE.Box3().setFromObject(gb);
  const tol = 5;
  const gaps = [
    Math.max(ba.min.x, bb.min.x) - Math.min(ba.max.x, bb.max.x),
    Math.max(ba.min.y, bb.min.y) - Math.min(ba.max.y, bb.max.y),
    Math.max(ba.min.z, bb.min.z) - Math.min(ba.max.z, bb.max.z)
  ];
  return gaps.every((g) => g <= tol);
}

// Zwraca n łączników między dwiema stykającymi się płytami (rozłożonych wzdłuż linii styku).
function connectionsBetween(aId, bId, type, n) {
  const a = store.getEl(aId), b = store.getEl(bId);
  if (!a || !b) return [];
  const ga = scene.elementGroups.get(aId), gb = scene.elementGroups.get(bId);
  if (!ga || !gb) return [];
  const ba = new THREE.Box3().setFromObject(ga);
  const bb = new THREE.Box3().setFromObject(gb);
  const tol = 5;
  const gaps = ['x', 'y', 'z'].map((ax) => ({
    axis: ax,
    v: Math.max(ba.min[ax], bb.min[ax]) - Math.min(ba.max[ax], bb.max[ax]),
    min: Math.max(ba.min[ax], bb.min[ax]),
    max: Math.min(ba.max[ax], bb.max[ax])
  }));
  if (gaps.some((g) => g.v > tol)) return [];
  const joint = gaps.reduce((best, g) => (g.max - g.min) > (best.max - best.min) ? g : best, gaps[0]);
  const face = gaps.reduce((best, g) => (g.v > best.v ? g : best), gaps[0]);
  // Łeb konfirmatu / trzpień mimośrodu w stronę płyty cieńszej wzdłuż osi śruby (przewiercanej),
  // niezależnie od kolejności zaznaczania płyt.
  const ca = new THREE.Vector3(); ba.getCenter(ca);
  const cb = new THREE.Vector3(); bb.getCenter(cb);
  const axisVec = new THREE.Vector3(face.axis === 'x' ? 1 : 0, face.axis === 'y' ? 1 : 0, face.axis === 'z' ? 1 : 0);
  const aExt = ba.max[face.axis] - ba.min[face.axis];
  const bExt = bb.max[face.axis] - bb.min[face.axis];
  const towardA = aExt <= bExt;
  const delta = new THREE.Vector3().subVectors(towardA ? ca : cb, towardA ? cb : ca);
  const dir = axisVec.multiplyScalar(delta.dot(axisVec) >= 0 ? 1 : -1);
  const nPts = Math.max(1, Math.round(n || 1));
  const extent = joint.max - joint.min;
  // Łączniki bliżej końców (stały odsad), nie równo rozłożone — jak w prawdziwych meblach.
  const inset = Math.max(0, Math.min(60, extent / (nPts + 1)));
  const out = [];
  for (let k = 0; k < nPts; k++) {
    let t;
    if (nPts === 1 || extent < 1) t = 0.5;
    else t = (inset + k * (extent - 2 * inset) / (nPts - 1)) / extent;
    const p = {};
    gaps.forEach((g) => { p[g.axis] = (g.axis === joint.axis) ? (g.min + (g.max - g.min) * t) : ((g.min + g.max) / 2); });
    const c = store.newConnection(type, { x: p.x, y: p.y, z: p.z });
    c.panelIds = [aId, bId];
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
    out.push(c);
  }
  return out;
}

let clipboard = null;

function captureSelection() {
  if (!store.selectedId) return null;
  const el = store.getEl(store.selectedId);
  if (!el) return null;
  const isGroup = !!(store.pickedGroup && el.groupId);
  const ids = isGroup
    ? store.state.elements.filter((e) => e.groupId === el.groupId).map((e) => e.id)
    : [el.id];
  const els = ids.map((id) => store.clone(store.getEl(id))).filter(Boolean);
  let group = null;
  if (isGroup) {
    const g = store.getGroup(el.groupId);
    if (g) group = store.clone(g);
  }
  return { els, group, isGroup };
}

function pasteSelection(off) {
  if (!clipboard) return null;
  // Inteligentne przesunięcie: obok obrysu oryginału (po jego szerokości), żeby kopia nie nachodziła na niego
  // i nie zmieniała pozycji płyt względem siebie.
  let ox = off || 250, oz = 0;
  const box = new THREE.Box3();
  clipboard.els.forEach((e) => {
    const g = scene.elementGroups.get(e.id);
    if (g) { g.updateMatrixWorld(true); box.expandByObject(g); }
  });
  if (!box.isEmpty()) ox = (box.max.x - box.min.x) + 100;
  const newEls = clipboard.els.map((e) => {
    const c = store.clone(e);
    c.id = store.newId();
    c.transform = Object.assign({}, c.transform, { x: (c.transform.x || 0) + ox, z: (c.transform.z || 0) + oz });
    return c;
  });
  if (clipboard.isGroup && clipboard.group) {
    const gid = store.newId('g');
    newEls.forEach((e) => { e.groupId = gid; });
    const ng = store.clone(clipboard.group);
    ng.id = gid;
    ng.memberIds = newEls.map((e) => e.id);
    if (ng.assembly && ng.assembly.origin) {
      ng.assembly.origin = { x: (ng.assembly.origin.x || 0) + ox, y: ng.assembly.origin.y || 0, z: (ng.assembly.origin.z || 0) + oz };
    }
    store.state.groups.push(ng);
  }
  store.state.elements = store.state.elements.concat(newEls);
  return newEls;
}

function copySelection() { clipboard = captureSelection(); }

function pasteSelectionAction() {
  if (!clipboard) return;
  store.pushUndo();
  const newEls = pasteSelection(250);
  if (newEls && newEls.length) {
    store.setPickedGroup(!!clipboard.isGroup);
    store.setMultiSelect(newEls.map((e) => e.id));
    store.setSelectedId(newEls[newEls.length - 1].id);
  }
  afterStateChange();
}

function duplicateSelected() {
  if (!store.selectedId) return;
  clipboard = captureSelection();
  store.pushUndo();
  const newEls = pasteSelection(250);
  if (newEls && newEls.length) {
    store.setPickedGroup(!!(clipboard && clipboard.isGroup));
    store.setMultiSelect(newEls.map((e) => e.id));
    store.setSelectedId(newEls[newEls.length - 1].id);
  }
  afterStateChange();
}

// Duplikuje zaznaczenie dokładnie w tym samym miejscu (bez przesunięcia) — komenda `clone`.
function cloneInPlace() {
  if (!store.selectedId) return 0;
  const snap = captureSelection();
  if (!snap || !snap.els.length) return 0;
  store.pushUndo();
  const newEls = snap.els.map((e) => {
    const c = store.clone(e);
    c.id = store.newId();
    return c;
  });
  if (snap.isGroup && snap.group) {
    const gid = store.newId('g');
    newEls.forEach((e) => { e.groupId = gid; });
    const ng = store.clone(snap.group);
    ng.id = gid;
    ng.memberIds = newEls.map((e) => e.id);
    store.state.groups.push(ng);
  }
  store.state.elements = store.state.elements.concat(newEls);
  store.setPickedGroup(!!(snap && snap.isGroup));
  store.setMultiSelect(newEls.map((e) => e.id));
  store.setSelectedId(newEls[newEls.length - 1].id);
  afterStateChange();
  return newEls.length;
}

async function exportFBX() {
  try {
    const { FBXExporter } = await import('three/addons/exporters/FBXExporter.js');
    const group = new THREE.Group();
    scene.elementGroups.forEach((g) => { if (g) group.add(g.clone(true)); });
    const exporter = new FBXExporter();
    const result = exporter.parse(group, { binary: true });
    store.download('projekt.fbx', result, 'application/octet-stream');
  } catch (e) {
    alert('Eksport FBX nie powiódł się: ' + (e && e.message));
  }
}

function deleteSelected() {
  if (!store.selectedId) return;
  store.pushUndo();
  const el = store.getEl(store.selectedId);
  const gid = el && el.groupId;
  const removedId = store.selectedId;
  store.state.elements = store.state.elements.filter((e) => e.id !== removedId);
  removeConnectionsFor([removedId]);
  if (gid) {
    const g = store.state.groups.find((x) => x.id === gid);
    if (g) {
      g.memberIds = g.memberIds.filter((id) => id !== store.selectedId);
      if (g.memberIds.length < 2) store.state.groups = store.state.groups.filter((x) => x.id !== gid);
    }
  }
  store.setSelectedId(null);
  afterStateChange();
}

// Usuwa łączniki (konfirmaty/mimośrody) powiązane z usuniętymi płytami.
function removeConnectionsFor(panelIds) {
  const idSet = new Set(panelIds);
  store.state.elements = store.state.elements.filter((e) => {
    if (e.type !== 'confirmat' && e.type !== 'eccentric') return true;
    if (!e.panelIds || !e.panelIds.length) return true;
    return !e.panelIds.some((p) => idSet.has(p));
  });
}

function ungroup(groupId) {
  store.pushUndo();
  store.state.elements.forEach((e) => { if (e.groupId === groupId) delete e.groupId; });
  store.state.groups = store.state.groups.filter((g) => g.id !== groupId);
  afterStateChange();
}

function deleteAssembly(groupId) {
  const grp = store.getGroup(groupId);
  if (!grp) return;
  if (!confirm('Usunąć cały zestaw "' + grp.name + '"?')) return;
  store.pushUndo();
  const removedIds = store.state.elements.filter((e) => e.groupId === groupId).map((e) => e.id);
  store.state.elements = store.state.elements.filter((e) => e.groupId !== groupId);
  removeConnectionsFor(removedIds);
  store.state.groups = store.state.groups.filter((g) => g.id !== groupId);
  store.setSelectedId(null);
  store.setMultiSelect([]);
  afterStateChange();
}

// Rozgrupowuje wygenerowany zestaw: przestaje być generowany, elementy stają się ręczne (niezależne).
function detachAssembly(groupId) {
  const grp = store.getGroup(groupId);
  if (!grp || !grp.assembly) return;
  store.pushUndo();
  delete grp.assembly;
  store.state.elements.forEach((e) => { if (e.groupId === groupId) delete e.groupId; });
  store.state.groups = store.state.groups.filter((g) => g.id !== groupId);
  store.setSelectedId(null);
  store.setMultiSelect([]);
  afterStateChange();
}

function addHardware(type) {
  store.pushUndo();
  const existing = store.state.hardware.find((h) => h.type === type);
  if (existing) existing.count += 1;
  else store.state.hardware.push({ id: store.newId('h'), type, count: 1 });
  afterStateChange();
}

function showHelp() {
  $('help-content').innerHTML =
    hints.animationsHTML() +
    '<p><b>Tryby pracy (zakładki u góry):</b> Konstrukcja / Ustawianie / Prezentacja / Rzut — Rzut to pełnoekranowy plan 2D (ściany, drzwi, schody, nazwy pomieszczeń; kółko = zoom, środkowy przycisk = przesuń).</p>' +
    '<p><b>Plik → Lista elementów (BOM):</b> marża % i VAT %, przycisk Oferta (gotowa do druku wycena), Rozkrój płyt, CSV; w menu Plik „Przywróć szkic” odzyskuje ostatnią autozapisaną wersję.</p>' +
    '<p><b>Commands (English):</b></p>' +
    '<div class="help-row"><code>panel</code> <code>door</code> <code>drawer</code> <code>frame</code> — add element</div>' +
    '<div class="help-row"><code>confirmat</code> <code>eccentric</code> — add connector</div>' +
    '<div class="help-row"><code>cabinet</code> <code>wardrobe</code> <code>shelf</code> <code>chest</code> — add template</div>' +
    '<div class="help-row"><code>move [x] [y] [z]</code> — move selected (mm, relative)</div>' +
    '<div class="help-row"><code>pos [x] [y] [z]</code> — set absolute position (mm)</div>' +
    '<div class="help-row"><code>floor</code> — move selected (or group) down to the floor</div>' +
    '<div class="help-row"><code>size|dim [w] [h] [t]</code> — resize selected</div>' +
    '<div class="help-row"><code>rotate [x|y|z] [deg]</code> — rotate 90° or set absolute angle</div>' +
    '<div class="help-row"><code>material &lt;id&gt;</code> / <code>mats</code> — set / list materials</div>' +
    '<div class="help-row"><code>edge [top|bottom|left|right|all] [on|off]</code> — edge banding</div>' +
    '<div class="help-row"><code>name &lt;text&gt;</code> — rename selected</div>' +
    '<div class="help-row"><code>select [next|prev|&lt;typ&gt; [n]|&lt;nazwa&gt;]</code>, <code>none</code> — select element</div>' +
    '<div class="help-row"><code>info</code> — selected properties; <code>ls [typ]</code> — element list</div>' +
    '<div class="help-row"><code>array &lt;n&gt; &lt;x|y|z&gt; &lt;step&gt;</code> — repeat selection, e.g. <code>array 4 y 180</code></div>' +
    '<div class="help-row"><code>mirror [x|z]</code> — mirror selected/group</div>' +
    '<div class="help-row"><code>copy</code> / <code>paste</code> — clipboard; <code>undo</code> / <code>redo</code></div>' +
    '<div class="help-row"><code>tpl &lt;kind&gt; [key=value ...]</code> — add template with params, e.g. <code>tpl szafka width=900</code></div>' +
    '<div class="help-row"><code>set [key=value ...]</code> — change params of selected assembly live</div>' +
    '<div class="help-row"><code>ungroup</code> / <code>explode</code> — ungroup / detach assembly</div>' +
    '<div class="help-row"><code>add [shelf|drawer|door|divider]</code> — add part to selected assembly</div>' +
    '<div class="help-row"><code>view [persp|iso|top|left|front|side|quad]</code>, <code>render</code> — view / render mode</div>' +
    '<div class="help-row"><code>frame</code> — fit camera to room / scene</div>' +
    '<div class="help-row"><code>bom</code> <code>offer</code> <code>cut</code> <code>drc</code> — BOM / quotation / cut plan / DRC check</div>' +
    '<div class="help-row"><code>tool [move|resize|pencil]</code> — active tool (pencil = draw panel on a face)</div>' +
    '<div class="help-row"><code>axis [free|x|y|z|auto]</code> — move direction lock</div>' +
    '<div class="help-row">Resize: type a number + <code>Enter</code> while dragging to set exact size (Esc cancels)</div>' +
    '<div class="help-row"><code>room [w] [h] [d]</code> — room size; <code>sun [hour] [day]</code>, <code>north &lt;deg&gt;</code></div>' +
    '<div class="help-row"><code>up [h]</code> <code>down [h]</code> <code>left [d]</code> <code>right [d]</code> <code>far [d]</code> <code>near [d]</code> — move selected / camera (left/right/far/near względem kierunku patrzenia)</div>' +
    '<div class="help-row"><code>delete</code> / <code>del</code> — delete selected</div>' +
    '<div class="help-row"><code>clone</code> — duplicate selected in place</div>' +
    '<div class="help-row"><code>group</code> — group multi-selected (Ctrl+click)</div>' +
    '<div class="help-row"><code>help</code> — show this help</div>' +
    '<p style="margin-top:10px">Any other input runs as JavaScript. Available: <code>store</code>, <code>scene</code>, <code>templates</code>, <code>bom</code>, <code>api</code>, <code>ui</code>, <code>addElement</code>.</p>';
  $('overlay-help').classList.remove('hidden');
}

function parseKV(arr) {
  const out = {};
  arr.forEach((a) => {
    const i = a.indexOf('=');
    if (i <= 0) return;
    const k = a.slice(0, i), raw = a.slice(i + 1);
    let v = raw;
    if (/^-?\d+(\.\d+)?$/.test(raw)) v = Number(raw);
    else if (raw === 'true') v = true;
    else if (raw === 'false') v = false;
    out[k] = v;
  });
  return out;
}

const AXIS_MODES = ['free', 'x', 'y', 'z', 'dominant'];
const AXIS_ICONS = { free: '✥', dominant: '⇢', x: '↔', y: '↕', z: '⤢' };

// Ustawia kierunek przesuwania (przycisk „Ruch po” jak narzędzia) i podświetla ikonę kierunku.
function applyAxisLockUI(mode) {
  const m = AXIS_MODES.indexOf(mode) >= 0 ? mode : 'free';
  interaction.setAxisLock(m);
  const b = $('axis-lock');
  if (!b) return m;
  b.dataset.axis = m;
  b.classList.toggle('axis-locked', m !== 'free');
  const ic = $('axis-icon'), lb = $('axis-label');
  if (ic) ic.textContent = AXIS_ICONS[m] || '✥';
  if (lb) lb.textContent = (m === 'x' || m === 'y' || m === 'z') ? m.toUpperCase() : i18n.t('axis.' + m);
  b.title = i18n.t('axis') + ': ' + ((m === 'x' || m === 'y' || m === 'z') ? m.toUpperCase() : i18n.t('axis.' + m)) + ' (kliknij, aby zmienić)';
  const menu = $('axis-menu');
  if (menu) menu.querySelectorAll('button[data-axis]').forEach((x) => x.classList.toggle('active', x.dataset.axis === m));
  return m;
}

// Widok: przycisk z rozwijanym menu w dół (stała, kwadratowa szerokość przycisku).
const VIEW_ICONS = { persp: '◈', iso: '◩', quad: '⊞', top: '▣', front: '▤', side: '▥' };
function applyViewUI(mode) {
  const map = { left: 'side' };
  const valid = ['persp', 'iso', 'quad', 'top', 'front', 'side'];
  let m = map[mode] || mode;
  if (valid.indexOf(m) < 0) m = 'persp';
  scene.setView(m);
  const lb = $('view-label');
  if (lb) lb.textContent = i18n.t('view.' + m);
  const ic = $('view-icon');
  if (ic) ic.textContent = VIEW_ICONS[m] || '◈';
  const vb = $('view-btn');
  if (vb) vb.title = i18n.t('view') + ': ' + i18n.t('view.' + m) + ' (kliknij, aby zmienić)';
  const menu = $('view-select-menu');
  if (menu) menu.querySelectorAll('button[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === m));
  return m;
}

let renderModeApply = null;
const RENDER_LABEL_KEY = {
  'normal': 'render.normal', 'photo': 'render.photo',
  'ray-fast': 'render.rayFast', 'ray-fast-denoise': 'render.rayFastDenoise',
  'ray-smooth': 'render.raySmooth', 'ray-smooth-denoise': 'render.raySmoothDenoise',
  'ray-best': 'render.rayBest', 'ray-best-denoise': 'render.rayBestDenoise'
};
const RENDER_MODES = ['normal', 'photo', 'ray-fast', 'ray-fast-denoise', 'ray-smooth', 'ray-smooth-denoise', 'ray-best', 'ray-best-denoise'];

function applyRenderUI(mode) {
  const m = RENDER_MODES.indexOf(mode) >= 0 ? mode : 'normal';
  const lb = $('render-label');
  if (lb) lb.textContent = i18n.t(RENDER_LABEL_KEY[m] || 'render.normal');
  const ic = $('render-icon');
  if (ic) ic.textContent = m.indexOf('ray') === 0 ? '✦' : (m === 'photo' ? '◉' : '◐');
  const rb = $('render-btn');
  if (rb) rb.title = i18n.t('render.title') + ': ' + i18n.t(RENDER_LABEL_KEY[m] || 'render.normal');
  const menu = $('render-menu');
  if (menu) menu.querySelectorAll('button[data-render]').forEach((b) => b.classList.toggle('active', b.dataset.render === m));
  if (renderModeApply) renderModeApply(m);
  return m;
}

function applyGridUI(val) {
  const v = String(val);
  const ok = ['0', '0.1', '1', '10', '100'].indexOf(v) >= 0 ? v : '1';
  store.setGridSize(Number(ok) || 0);
  const lb = $('grid-label');
  if (lb) lb.textContent = ok === '0' ? i18n.t('grid.off') : (ok === '10' ? '1 cm' : (ok === '100' ? '10 cm' : ok + ' mm'));
  const menu = $('grid-menu');
  if (menu) menu.querySelectorAll('button[data-grid]').forEach((b) => b.classList.toggle('active', b.dataset.grid === ok));
  return ok;
}

function applyLayerUI(val) {
  const m = ['all', 'panels', 'joints'].indexOf(val) >= 0 ? val : 'all';
  store.setLayer(m);
  scene.updateConnectionVisibility();
  const lb = $('layer-label');
  if (lb) lb.textContent = i18n.t('layer.' + m);
  const menu = $('layer-menu');
  if (menu) menu.querySelectorAll('button[data-layer]').forEach((b) => b.classList.toggle('active', b.dataset.layer === m));
  return m;
}

function runCommand(text) {
  const t = String(text).trim();
  if (!t) return '';
  const parts = t.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const args = parts.slice(1);

  if (cmd === 'help' || cmd === '?') { showHelp(); return i18n.t('cmd.help'); }

  const elMap = { panel: 'panel', door: 'door', drawer: 'drawer', frame: 'frame', confirmat: 'confirmat', eccentric: 'eccentric' };
  if (elMap[cmd] && args.length === 0) { addElement(elMap[cmd]); return i18n.t('cmd.added') + ': ' + elMap[cmd]; }

  const tplMap = { cabinet: 'szafka', wardrobe: 'szafa', shelf: 'regal', chest: 'komoda', chestdrawer: 'komoda-d', chestmix: 'komoda-mix', tv: 'rtv', nightstand: 'nocna' };
  if (tplMap[cmd] && args.length === 0) { templates.applyTemplate(tplMap[cmd]); return i18n.t('cmd.template') + ': ' + tplMap[cmd]; }

  if (cmd === 'delete' || cmd === 'del') {
    if (!store.selectedId) return i18n.t('cmd.nothing');
    deleteSelected();
    return i18n.t('cmd.deleted');
  }

  if (cmd === 'move' || cmd === 'mv') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const dx = parseFloat(args[0]) || 0;
    const dy = args.length > 1 ? (parseFloat(args[1]) || 0) : 0;
    const dz = args.length > 2 ? (parseFloat(args[2]) || 0) : 0;
    el.transform.x = store.round(el.transform.x + dx, 1);
    el.transform.y = store.round(el.transform.y + dy, 1);
    el.transform.z = store.round(el.transform.z + dz, 1);
    store.hooks.afterStateChange();
    return i18n.t('cmd.moved') + ' ' + dx + ', ' + dy + ', ' + dz;
  }

  if (cmd === 'size' || cmd === 'resize' || cmd === 'dim') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const w = parseFloat(args[0]), h = parseFloat(args[1]), d = parseFloat(args[2]);
    if (!isNaN(w)) el.width = w;
    if (!isNaN(h)) el.height = h;
    if (!isNaN(d)) { if (el.type === 'panel' || el.type === 'door') el.thickness = d; else if (el.type === 'drawer' || el.type === 'frame') el.depth = d; }
    store.hooks.afterStateChange();
    return i18n.t('cmd.resized');
  }

  if (cmd === 'rotate' || cmd === 'rot') {
    if (!store.selectedId) return i18n.t('cmd.nothing');
    const axis = ['x', 'y', 'z'].indexOf((args[0] || 'y').toLowerCase()) >= 0 ? args[0].toLowerCase() : 'y';
    const deg = parseFloat(args[1]);
    if (!isNaN(deg)) {
      const el = store.getEl(store.selectedId);
      if (!el) return i18n.t('cmd.nothing');
      store.pushUndo();
      el.transform['r' + axis] = (deg * Math.PI) / 180;
      store.hooks.afterStateChange();
      return 'obrót ' + axis + ' = ' + deg + '°';
    }
    interaction.rotateSelected(axis);
    return i18n.t('cmd.rotated') + ' ' + axis;
  }

  if (cmd === 'group') { groupSelected(); return i18n.t('cmd.grouped'); }

  if (cmd === 'clone' || cmd === 'duplicate') {
    if (!store.selectedId) return i18n.t('cmd.nothing');
    const n = cloneInPlace();
    return n ? i18n.t('cmd.cloned') + ' ' + n : i18n.t('cmd.nothing');
  }

  if (cmd === 'floor') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const ids = (el.groupId && store.pickedGroup)
      ? store.state.elements.filter((x) => x.groupId === el.groupId).map((x) => x.id)
      : [el.id];
    let minY = Infinity;
    const anchors = [];
    for (const id of ids) {
      const a = scene.elementAnchor(id);
      if (a) { anchors.push({ id }); minY = Math.min(minY, a.corner.y); }
    }
    if (!anchors.length || minY === Infinity) return i18n.t('cmd.nothing');
    const shift = -minY;
    anchors.forEach(({ id }) => {
      const m = store.getEl(id);
      if (m) m.transform.y = store.round(m.transform.y + shift, 1);
    });
    store.hooks.afterStateChange();
    return i18n.t('cmd.floored') + ' ' + store.round(shift, 1);
  }

  // --- select / info / ls / pos / dim / material / edge / name ---
  if (cmd === 'select' || cmd === 'sel' || cmd === 'none' || cmd === 'deselect') {
    const list = store.state.elements || [];
    const a0 = (args[0] || '').toLowerCase();
    if (cmd === 'none' || cmd === 'deselect' || a0 === 'none' || a0 === 'clear') {
      store.setMultiSelect([]);
      store.setPickedGroup(true);
      scene.setSelected(null);
      return 'odznaczono';
    }
    if (!list.length) return 'brak elementów';
    let el = null;
    if (a0 === 'next' || a0 === 'prev') {
      const n = list.length;
      const cur = list.findIndex((x) => x.id === store.selectedId);
      const step = a0 === 'next' ? 1 : -1;
      const idx = cur < 0 ? (step > 0 ? 0 : n - 1) : (cur + step + n) % n;
      el = list[idx];
    } else if (a0) {
      const byType = list.filter((x) => String(x.type).toLowerCase() === a0);
      const num = args[1] ? Number(args[1]) : NaN;
      if (byType.length) el = (Number.isFinite(num) && num >= 1 ? byType[Math.floor(num) - 1] : byType[0]) || null;
      if (!el) el = list.find((x) => String(x.name || '').toLowerCase().includes(a0)) || null;
    } else {
      el = list[0];
    }
    if (!el) return 'nie znaleziono: ' + args.join(' ');
    store.setMultiSelect([]);
    store.setPickedGroup(false);
    scene.setSelected(el.id);
    return 'wybrano: ' + (el.name || el.type) + ' [' + el.type + ']';
  }

  if (cmd === 'info') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const tr = el.transform || {};
    const dims = [el.width, el.height, el.thickness != null ? el.thickness : el.depth].filter((v) => v != null).join('×');
    const md = store.materialDef(el.materialId);
    const rot = ['rx', 'ry', 'rz'].map((k) => Math.round(((tr[k] || 0) * 180) / Math.PI)).join('/');
    return (el.name || el.type) + ' [' + el.type + '] ' + dims + ' mm @ ' +
      Math.round(tr.x || 0) + ',' + Math.round(tr.y || 0) + ',' + Math.round(tr.z || 0) +
      ' rot ' + rot + '°' + (md ? ' ' + (md.name || md.id) : '') + (el.groupId ? ' (grupa)' : '');
  }

  if (cmd === 'ls' || cmd === 'list') {
    const list = store.state.elements || [];
    if (args[0]) {
      const f = args[0].toLowerCase();
      const m = list.filter((x) => String(x.type).toLowerCase() === f || String(x.name || '').toLowerCase().includes(f));
      if (!m.length) return 'brak';
      return m.map((x, i) => (i + 1) + '.' + (x.name || x.type) + ' @' + Math.round(x.transform.x || 0) + ',' + Math.round(x.transform.y || 0) + ',' + Math.round(x.transform.z || 0)).join(' | ');
    }
    if (!list.length) return 'brak elementów';
    const counts = {};
    list.forEach((x) => { counts[x.type] = (counts[x.type] || 0) + 1; });
    return list.length + ' elem.: ' + Object.keys(counts).map((k) => k + '×' + counts[k]).join(', ');
  }

  if (cmd === 'pos' || cmd === 'at') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const x = parseFloat(args[0]), y = parseFloat(args[1]), z = parseFloat(args[2]);
    store.pushUndo();
    if (!isNaN(x)) el.transform.x = store.round(x, 1);
    if (!isNaN(y)) el.transform.y = store.round(y, 1);
    if (!isNaN(z)) el.transform.z = store.round(z, 1);
    store.hooks.afterStateChange();
    return 'pozycja: ' + el.transform.x + ', ' + el.transform.y + ', ' + el.transform.z;
  }

  if (cmd === 'material' || cmd === 'mat' || cmd === 'mats' || cmd === 'materials') {
    const mats = store.state.materials || [];
    const el = store.getEl(store.selectedId);
    if (!args[0] || cmd === 'mats' || cmd === 'materials') {
      return 'materiały: ' + mats.map((m) => m.id).join(', ');
    }
    if (!el) return i18n.t('cmd.nothing');
    const q = args[0].toLowerCase();
    const md = mats.find((m) => String(m.id).toLowerCase() === q) || mats.find((m) => String(m.name || '').toLowerCase().includes(q));
    if (!md) return 'brak materiału: ' + args[0];
    store.pushUndo();
    const ids = (store.multiSelect && store.multiSelect.length > 1) ? store.multiSelect : [el.id];
    ids.forEach((id) => { const e = store.getEl(id); if (e) e.materialId = md.id; });
    store.hooks.afterStateChange();
    return 'materiał: ' + (md.name || md.id);
  }

  if (cmd === 'edge') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const side = (args[0] || 'all').toLowerCase();
    const on = !(args[1] && ['off', '0', 'false', 'no', 'nie'].includes(args[1].toLowerCase()));
    store.pushUndo();
    if (!el.edgeBanding) el.edgeBanding = { top: false, bottom: false, left: false, right: false };
    const sides = side === 'all' ? ['top', 'bottom', 'left', 'right'] : [side];
    sides.forEach((s) => { if (s in el.edgeBanding) el.edgeBanding[s] = on; });
    store.hooks.afterStateChange();
    return 'okleina ' + side + ': ' + (on ? 'on' : 'off');
  }

  if (cmd === 'name') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    if (!args.length) return 'nazwa: ' + (el.name || '');
    store.pushUndo();
    el.name = args.join(' ');
    store.hooks.afterStateChange();
    return 'nazwa: ' + el.name;
  }

  if (cmd === 'undo') { store.undo(); return 'cofnięto'; }
  if (cmd === 'redo') { store.redo(); return 'ponowiono'; }
  if (cmd === 'copy') { copySelection(); return clipboard ? 'skopiowano ' + clipboard.els.length : i18n.t('cmd.nothing'); }
  if (cmd === 'paste') { pasteSelectionAction(); return 'wklejono'; }

  if (cmd === 'array') {
    if (!store.selectedId) return i18n.t('cmd.nothing');
    const n = Math.max(2, Math.min(50, Math.round(parseFloat(args[0]) || 2)));
    const axis = ['x', 'y', 'z'].indexOf((args[1] || 'y').toLowerCase()) >= 0 ? args[1].toLowerCase() : 'y';
    const step = parseFloat(args[2]);
    if (isNaN(step)) return 'array <n> <oś> <odstęp mm>, np. array 4 y 180';
    const snap = captureSelection();
    if (!snap || !snap.els.length) return i18n.t('cmd.nothing');
    store.pushUndo();
    const off = { x: axis === 'x' ? step : 0, y: axis === 'y' ? step : 0, z: axis === 'z' ? step : 0 };
    const created = [];
    for (let i = 1; i < n; i++) {
      const newEls = snap.els.map((e) => {
        const c = store.clone(e);
        c.id = store.newId();
        c.transform = Object.assign({}, c.transform, {
          x: (c.transform.x || 0) + off.x * i,
          y: (c.transform.y || 0) + off.y * i,
          z: (c.transform.z || 0) + off.z * i
        });
        return c;
      });
      if (snap.isGroup && snap.group) {
        const gid = store.newId('g');
        newEls.forEach((e) => { e.groupId = gid; });
        const ng = store.clone(snap.group);
        ng.id = gid;
        ng.memberIds = newEls.map((e) => e.id);
        if (ng.assembly && ng.assembly.origin) {
          ng.assembly.origin = { x: (ng.assembly.origin.x || 0) + off.x * i, y: (ng.assembly.origin.y || 0) + off.y * i, z: (ng.assembly.origin.z || 0) + off.z * i };
        }
        store.state.groups.push(ng);
      }
      store.state.elements = store.state.elements.concat(newEls);
      created.push.apply(created, newEls);
    }
    store.setPickedGroup(!!snap.isGroup);
    store.setMultiSelect(created.map((e) => e.id));
    store.setSelectedId(created[created.length - 1].id);
    store.hooks.afterStateChange();
    return 'array: ' + n + ' × ' + axis + ' co ' + step + ' mm';
  }

  if (cmd === 'mirror') {
    const axis = (args[0] || 'x').toLowerCase() === 'z' ? 'z' : 'x';
    if (!store.selectedId) return i18n.t('cmd.nothing');
    const el0 = store.getEl(store.selectedId);
    if (!el0) return i18n.t('cmd.nothing');
    const snap = captureSelection();
    if (!snap || !snap.els.length) return i18n.t('cmd.nothing');
    const ids = (snap.isGroup && el0.groupId)
      ? store.state.elements.filter((x) => x.groupId === el0.groupId).map((x) => x.id)
      : [el0.id];
    const els = ids.map((id) => store.getEl(id)).filter(Boolean);
    const xs = els.map((e) => e.transform[axis] || 0);
    const c = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2;
    store.pushUndo();
    els.forEach((e) => {
      e.transform[axis] = store.round(2 * c - (e.transform[axis] || 0), 1);
      if (axis === 'x') {
        e.transform.ry = -(e.transform.ry || 0);
        e.transform.rz = -(e.transform.rz || 0);
      } else {
        e.transform.ry = -(e.transform.ry || 0);
        e.transform.rx = -(e.transform.rx || 0);
      }
    });
    store.hooks.afterStateChange();
    return 'odbicie względem osi ' + axis;
  }

  if (cmd === 'ungroup' || cmd === 'explode') {
    const el = store.getEl(store.selectedId);
    const gid = args[0] || (el && el.groupId);
    const grp = gid ? store.getGroup(gid) : null;
    if (!grp) return 'brak grupy';
    if (cmd === 'ungroup') { ungroup(gid); return 'rozgrupowano'; }
    detachAssembly(gid);
    return 'rozbito zestaw';
  }

  if (cmd === 'tpl' || cmd === 'template') {
    const a0 = (args[0] || '').toLowerCase();
    const map = { cabinet: 'szafka', wardrobe: 'szafa', shelf: 'regal', chest: 'komoda', chestdrawer: 'komoda-d', chestmix: 'komoda-mix', tv: 'rtv', nightstand: 'nocna' };
    const kind = map[a0] || (templates.getTemplate(a0) ? a0 : null);
    if (!kind) return 'znane szablony: ' + templates.TEMPLATES.map((x) => x.kind).join(', ');
    const kv = parseKV(args.slice(1));
    templates.applyTemplate(kind, kv);
    return 'szablon: ' + kind + (Object.keys(kv).length ? ' ' + JSON.stringify(kv) : '');
  }

  if (cmd === 'set') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const gid = el.groupId;
    const grp = gid ? store.getGroup(gid) : null;
    if (!grp || !grp.assembly) return 'zaznaczenie nie jest zestawem parametrycznym';
    const kv = parseKV(args);
    if (!Object.keys(kv).length) return 'parametry: ' + JSON.stringify(grp.assembly.params);
    templates.updateAssemblyParams(gid, kv);
    return 'zestaw: ' + JSON.stringify(kv);
  }

  if (cmd === 'axis') {
    let m = (args[0] || '').toLowerCase();
    if (m === 'auto') m = 'dominant';
    if (AXIS_MODES.indexOf(m) < 0) return 'kierunek ruchu: free, x, y, z, auto';
    applyAxisLockUI(m);
    return 'ruch: ' + m;
  }

  if (cmd === 'tool') {
    const t = (args[0] || '').toLowerCase();
    if (['move', 'resize', 'pencil'].indexOf(t) < 0) return 'narzędzia: move, resize, pencil';
    store.setTool(t);
    ['tool-move', 'tool-resize', 'tool-pencil'].forEach((id) => {
      const b = $(id);
      if (b) b.classList.toggle('active', id === 'tool-' + t);
    });
    if (t !== 'resize') scene.hideFaceHighlight();
    return 'narzędzie: ' + t;
  }

  if (cmd === 'add') {
    const what = (args[0] || '').toLowerCase();
    const map = { shelf: 'shelf', polka: 'shelf', półka: 'shelf', drawer: 'drawers', drawers: 'drawers', szuflada: 'drawers', door: 'door', doors: 'door', drzwi: 'door', divider: 'divider', przegroda: 'divider' };
    if (!map[what]) return 'add: shelf, drawer, door, divider';
    const el = store.getEl(store.selectedId);
    if (!el || !el.groupId) return 'zaznacz element zestawu';
    const ok = templates.arrangementAdd(el.groupId, map[what]);
    return ok ? 'dodano: ' + map[what] : 'nie udało się dodać';
  }

  if (cmd === 'view') {
    const mode = (args[0] || '').toLowerCase();
    const valid = ['persp', 'top', 'left', 'front', 'side', 'iso', 'quad'];
    if (valid.indexOf(mode) < 0) return 'widoki: ' + valid.join(', ');
    const m = applyViewUI(mode);
    return 'widok: ' + m;
  }

  if (cmd === 'frame') {
    applyViewUI('persp');
    scene.frameRoom();
    return 'kadr: pomieszczenie w widoku';
  }
  if (cmd === 'bom') { const b = document.getElementById('btn-bom'); if (b) b.click(); return 'lista elementów (BOM)'; }
  if (cmd === 'offer') { const b = document.getElementById('bom-offer'); if (b) b.click(); return 'oferta do druku'; }
  if (cmd === 'cut') { const b = document.getElementById('btn-cut'); if (b) b.click(); return 'rozkrój płyt'; }
  if (cmd === 'drc') { const d = document.getElementById('btn-drc'); if (d) d.click(); return 'kontrola DRC'; }

  if (cmd === 'render') {
    const mode = (args[0] || '').toLowerCase();
    if (!mode) return 'tryby: ' + RENDER_MODES.join(', ');
    if (RENDER_MODES.indexOf(mode) < 0) return 'tryby: ' + RENDER_MODES.join(', ');
    applyRenderUI(mode);
    return 'render: ' + mode;
  }

  if (cmd === 'room') {
    const r = Object.assign({}, store.room);
    const kv = parseKV(args);
    if (Object.keys(kv).length) {
      if (kv.w != null) r.width = kv.w;
      if (kv.h != null) r.height = kv.h;
      if (kv.d != null) r.depth = kv.d;
    } else {
      const w = parseFloat(args[0]), h = parseFloat(args[1]), d = parseFloat(args[2]);
      if (!isNaN(w)) r.width = w;
      if (!isNaN(h)) r.height = h;
      if (!isNaN(d)) r.depth = d;
      if (isNaN(w) && isNaN(h) && isNaN(d)) return 'pokój: ' + r.width + '×' + r.height + '×' + r.depth + ' mm (room <w> <h> <d>)';
    }
    store.setRoom(r);
    const rw = $('room-w'), rh = $('room-h'), rd = $('room-d');
    if (rw) rw.value = r.width || '';
    if (rh) rh.value = r.height || '';
    if (rd) rd.value = r.depth || '';
    scene.updateGrid();
    scene.updateRoom();
    scene.buildScene();
    scene.applyHighlight();
    return 'pokój: ' + r.width + '×' + r.height + '×' + r.depth + ' mm';
  }

  if (cmd === 'sun' || cmd === 'north') {
    const s = Object.assign({}, store.sun);
    if (cmd === 'north') {
      const n = parseFloat(args[0]);
      if (isNaN(n)) return 'north <stopnie> (0=N, 90=E)';
      s.north = n;
    } else {
      if (args[0] === 'on' || args[0] === 'off') s.enabled = args[0] === 'on';
      else {
        const hour = parseFloat(args[0]);
        if (!isNaN(hour)) s.hour = Math.max(0, Math.min(24, hour));
        const day = parseFloat(args[1]);
        if (!isNaN(day)) s.day = Math.max(1, Math.min(365, day));
      }
    }
    store.setSun(s);
    const eh = $('sun-hour'), en = $('sun-north'), ee = $('sun-enabled');
    if (eh) eh.value = s.hour;
    if (en) en.value = s.north;
    if (ee) ee.checked = !!s.enabled;
    const hv = $('sun-hour-val');
    if (hv) { const hh = Math.floor(s.hour), mm = Math.round((s.hour - hh) * 60); hv.textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'); }
    scene.updateSun();
    return 'słońce: ' + s.hour + ':00, północ ' + s.north + '°' + (s.enabled ? '' : ' (wył.)');
  }

  // ruch kamery: up/down/left/right/far/near (kierunki zależne od patrzenia kamery)
  if (['up', 'down', 'left', 'right', 'far', 'near'].indexOf(cmd) >= 0) {
    const d = parseFloat(args[0]) || 0;
    const cam = scene.camera, tgt = scene.controls.target;
    const fwd = new THREE.Vector3().subVectors(tgt, cam.position); fwd.y = 0; fwd.normalize();
    const useXForward = Math.abs(fwd.x) >= Math.abs(fwd.z);
    const fwdSign = (useXForward ? fwd.x : fwd.z) >= 0 ? 1 : -1;
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
    const sideSign = (useXForward ? right.z : right.x) >= 0 ? 1 : -1;
    // wektor ruchu wzdłuż osi głównych świata (kamera tylko wybiera, która oś to lewo/prawo i przód/tył)
    let vec;
    if (cmd === 'up') vec = new THREE.Vector3(0, d, 0);
    else if (cmd === 'down') vec = new THREE.Vector3(0, -d, 0);
    else if (cmd === 'left') vec = useXForward ? new THREE.Vector3(0, 0, -sideSign * d) : new THREE.Vector3(-sideSign * d, 0, 0);
    else if (cmd === 'right') vec = useXForward ? new THREE.Vector3(0, 0, sideSign * d) : new THREE.Vector3(sideSign * d, 0, 0);
    else if (cmd === 'far') vec = useXForward ? new THREE.Vector3(fwdSign * d, 0, 0) : new THREE.Vector3(0, 0, fwdSign * d);
    else vec = useXForward ? new THREE.Vector3(-fwdSign * d, 0, 0) : new THREE.Vector3(0, 0, -fwdSign * d); // near
    // zaznaczony obiekt ma pierwszeństwo; kamera tylko gdy nic nie jest zaznaczone
    const el = store.getEl(store.selectedId);
    if (el) {
      el.transform.x = store.round(el.transform.x + vec.x, 1);
      el.transform.y = store.round(el.transform.y + vec.y, 1);
      el.transform.z = store.round(el.transform.z + vec.z, 1);
      store.hooks.afterStateChange();
      return i18n.t('cmd.moved') + ' ' + cmd + ' ' + d;
    }
    if (cmd === 'far' || cmd === 'near') vec.multiplyScalar(-1); // kamera: far/near działają odwrotnie
    cam.position.add(vec);
    tgt.add(vec);
    scene.controls.update();
    return 'kamera ' + cmd + ' ' + d;
  }

  try {
    const fn = new Function('store', 'scene', 'templates', 'bom', 'api', 'ui', 'addElement', 'return (' + t + ');');
    const r = fn(store, scene, templates, bom, api, ui, addElement);
    return r === undefined ? '✓ ok' : String(r);
  } catch (err) {
    return i18n.t('cmd.error') + ': ' + err.message + ' — ' + i18n.t('cmd.helpHint');
  }
}

function renderTemplates() {
  const grid = $('templates-grid');
  grid.innerHTML = '';
  grid.className = 'tpl-cats';
  const makeCard = (t) => {
    const b = document.createElement('button');
    b.className = 'tpl-card';
    const icon = document.createElement('span');
    icon.className = 'tpl-icon';
    const img = document.createElement('img');
    img.src = 'icons/' + t.kind + '.png';
    img.alt = '';
    img.onerror = () => { icon.textContent = t.icon || '🪑'; img.remove(); };
    icon.appendChild(img);
    const label = document.createElement('span');
    label.textContent = t.label();
    b.appendChild(icon);
    b.appendChild(label);
    b.onclick = () => { templates.applyTemplate(t.kind); $('overlay-templates').classList.add('hidden'); };
    return b;
  };
  const searchEl = $('templates-search');
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
  const q = norm(searchEl ? searchEl.value.trim() : '');
  const matches = (t) => !q || norm(t.label()).indexOf(q) >= 0 || norm(t.kind).indexOf(q) >= 0;
  const groups = templates.TEMPLATE_CATEGORIES.map((c) => ({
    key: c.key,
    items: c.kinds.map((k) => templates.getTemplate(k)).filter((t) => t && matches(t))
  })).filter((g) => g.items.length);
  const known = new Set();
  groups.forEach((g) => g.items.forEach((t) => known.add(t.kind)));
  const rest = templates.TEMPLATES.filter((t) => !known.has(t.kind) && matches(t));
  if (rest.length) groups.push({ key: 'other', items: rest });
  if (!groups.length) {
    const empty = document.createElement('div');
    empty.className = 'hint tpl-empty';
    empty.textContent = i18n.t('tpl.noResults');
    grid.appendChild(empty);
    return;
  }
  groups.forEach((g) => {
    const sec = document.createElement('div');
    sec.className = 'tpl-cat';
    sec.dataset.cat = g.key;
    const h = document.createElement('div');
    h.className = 'tpl-cat-title';
    h.textContent = i18n.t('tpl.cat.' + g.key);
    const inner = document.createElement('div');
    inner.className = 'templates-grid';
    g.items.forEach((t) => inner.appendChild(makeCard(t)));
    sec.appendChild(h);
    sec.appendChild(inner);
    grid.appendChild(sec);
  });
}

function selectAll() {
  const ids = store.state.elements.filter((el) => ['panel', 'door', 'drawer', 'frame'].indexOf(el.type) >= 0).map((el) => el.id);
  if (!ids.length) return;
  store.setMultiSelect(ids.slice());
  store.setPickedGroup(false);
  scene.setSelected(ids[0]);
}

let ctxTargetId = null;
let ctxPending = null;
let savedMouseButtons = null;

function pauseRightOrbit() {
  if (!savedMouseButtons) savedMouseButtons = scene.controls.mouseButtons;
  scene.controls.mouseButtons = { LEFT: savedMouseButtons.LEFT, MIDDLE: savedMouseButtons.MIDDLE, RIGHT: null };
}
function resumeRightOrbit() {
  if (savedMouseButtons) { scene.controls.mouseButtons = savedMouseButtons; savedMouseButtons = null; }
}
function hideCtxMenu() {
  const m = $('ctx-menu');
  if (m) m.classList.add('hidden');
  ctxTargetId = null;
  resumeRightOrbit();
}
function showCtxMenu(e, elId) {
  const menu = $('ctx-menu');
  if (!menu) return;
  ctxTargetId = elId;
  const el = store.getEl(elId);
  const grp = (el && el.groupId) ? store.getGroup(el.groupId) : null;
  const item = (label, act, danger) => '<div class="ctx-item' + (danger ? ' danger' : '') + '" data-act="' + act + '">' + label + '</div>';
  let html = (grp && grp.assembly)
    ? item('↻ Obróć Y (cały zestaw)', 'rot:y')
    : item('↻ Obróć X', 'rot:x') + item('↻ Obróć Y', 'rot:y') + item('↻ Obróć Z', 'rot:z');
  html += '<div class="ctx-sep"></div>' + item('⧉ Duplikuj', 'dup');
  if (grp) {
    html += '<div class="ctx-sep"></div>';
    html += grp.assembly ? item('Rozgrupuj (ręczna edycja)', 'detach') : item('Rozgrupuj', 'ungroup');
  }
  html += '<div class="ctx-sep"></div>' + item('Usuń', 'delete', true);
  menu.innerHTML = html;
  menu.style.left = Math.min(e.clientX, window.innerWidth - 200) + 'px';
  menu.style.top = e.clientY + 'px';
  menu.classList.remove('hidden');
  resumeRightOrbit();
}
function ctxRotate(elId, axis) {
  const el = store.getEl(elId);
  if (!el) return;
  if (el.groupId) {
    const grp = store.getGroup(el.groupId);
    if (grp && grp.assembly) { if (axis === 'y') templates.rotateAssembly(el.groupId); return; }
    if (templates.rotateGroup(el.groupId, axis)) return;
  }
  store.pushUndo();
  const key = axis === 'x' ? 'rx' : (axis === 'y' ? 'ry' : 'rz');
  el.transform[key] = ((el.transform[key] || 0) + Math.PI / 2) % (Math.PI * 2);
  if (el.transform[key] < 0) el.transform[key] += Math.PI * 2;
  afterStateChange();
}
function initContextMenu() {
  const canvas = $('canvas');
  const menu = $('ctx-menu');
  if (!canvas || !menu) return;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 2) return;
    const hit = interaction.pick(e);
    if (hit && hit.elId && store.getEl(hit.elId)) {
      ctxPending = { elId: hit.elId, x: e.clientX, y: e.clientY };
      pauseRightOrbit();
    } else {
      ctxPending = null;
    }
  }, true);
  canvas.addEventListener('contextmenu', (e) => {
    if (ctxPending) {
      e.preventDefault();
      showCtxMenu(e, ctxPending.elId);
      ctxPending = null;
    }
  });
  canvas.addEventListener('pointerup', (e) => { if (e.button === 2) resumeRightOrbit(); });
  menu.addEventListener('click', (e) => {
    const it = e.target.closest('.ctx-item');
    if (!it) return;
    const act = it.dataset.act;
    const elId = ctxTargetId;
    hideCtxMenu();
    if (!elId) return;
    const el = store.getEl(elId);
    if (act === 'delete') { store.setSelectedId(elId); store.hooks.deleteSelected(); }
    else if (act === 'dup') { store.setSelectedId(elId); store.setPickedGroup(!!(el && el.groupId)); duplicateSelected(); }
    else if (act === 'detach') { if (el && el.groupId) store.hooks.detachAssembly(el.groupId); }
    else if (act === 'ungroup') { if (el && el.groupId) store.hooks.ungroup(el.groupId); }
    else if (act.indexOf('rot:') === 0) ctxRotate(elId, act.slice(4));
  });
  document.addEventListener('click', (e) => { if (!menu.classList.contains('hidden') && !menu.contains(e.target)) hideCtxMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideCtxMenu(); });
}

function bindEvents() {
  document.querySelectorAll('.elbtn[data-add]').forEach((b) => b.addEventListener('click', () => addElement(b.dataset.add)));
  document.querySelectorAll('.hwbtn').forEach((b) => b.addEventListener('click', () => addHardware(b.dataset.hw)));
  const btnTpl = $('btn-templates');
  if (btnTpl) btnTpl.onclick = () => {
    const se = $('templates-search');
    if (se) se.value = '';
    renderTemplates();
    $('overlay-templates').classList.remove('hidden');
    if (se) setTimeout(() => se.focus(), 30);
  };
  const tplSearch = $('templates-search');
  if (tplSearch) tplSearch.oninput = () => renderTemplates();
  $('btn-decorations').onclick = () => { renderDecorations(); $('overlay-decorations').classList.remove('hidden'); };
  $('btn-group').onclick = groupSelected;
  $('btn-select-all').onclick = selectAll;
  const btnConnect = $('btn-connect');
  if (btnConnect) btnConnect.onclick = connectSelected;
  const btnConnectDo = $('btn-connect-do');
  if (btnConnectDo) btnConnectDo.onclick = doConnect;
  const btnConnectCancel = $('btn-connect-cancel');
  if (btnConnectCancel) btnConnectCancel.onclick = () => $('overlay-connect').classList.add('hidden');
  initContextMenu();
  const togglePanel = (which) => {
    const el = $(which);
    const open = el.classList.contains('open');
    ['left', 'right'].forEach((p) => { const e = $(p); if (e) e.classList.remove('open'); });
    if (!open) el.classList.add('open');
  };
  $('btn-panel-left').onclick = () => togglePanel('left');
  $('btn-panel-right').onclick = () => togglePanel('right');

  $('btn-new').onclick = api.newProject;
  $('btn-save').onclick = api.saveProject;
  $('btn-open').onclick = api.openProjects;
  $('btn-download').onclick = api.downloadProject;
  refreshDraftButton();
  if ($('btn-restore-draft')) $('btn-restore-draft').onclick = () => {
    try {
      const d = JSON.parse(localStorage.getItem('stolarz_draft') || 'null');
      if (!d) return;
      store.applyProjectData(d);
      store.setSelectedId(null);
      store.clearHistory();
      store.hooks.afterStateChange();
      if (store.hooks.afterProjectLoad) store.hooks.afterProjectLoad();
      $('file-menu').classList.add('hidden');
    } catch (e) { alert('Nie udało się przywrócić szkicu: ' + e.message); }
  };
  $('btn-fbx').onclick = exportFBX;
  $('file-import').onchange = (e) => { if (e.target.files[0]) api.importProject(e.target.files[0]); e.target.value = ''; };
  $('btn-file').onclick = (e) => { e.stopPropagation(); $('file-menu').classList.toggle('hidden'); };
  $('file-menu').addEventListener('click', () => $('file-menu').classList.add('hidden'));
  document.addEventListener('click', () => $('file-menu').classList.add('hidden'));
  $('btn-view').onclick = (e) => { e.stopPropagation(); $('view-menu').classList.toggle('hidden'); };
  $('view-menu').addEventListener('click', (e) => {
    if (e.target.closest('select')) return;
    $('view-menu').classList.add('hidden');
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('#view-menu') || e.target.closest('#btn-view')) return;
    $('view-menu').classList.add('hidden');
  });
  $('btn-cmd').onclick = () => {
    const c = $('cmd-bar');
    c.classList.toggle('hidden');
    if (!c.classList.contains('hidden')) $('cmd-input').focus();
  };
  $('btn-undo').onclick = store.undo;
  $('btn-redo').onclick = store.redo;
  try { const ps = JSON.parse(localStorage.getItem('stolarz_pricing') || 'null'); if (ps) bom.setPricingSettings(ps.marginPct, ps.vatPct); } catch (e) {}
  try {
    const co = JSON.parse(localStorage.getItem('stolarz_offer_party') || 'null');
    if (co && $('offer-client')) $('offer-client').value = co.client || '';
    if (co && $('offer-contractor')) $('offer-contractor').value = co.contractor || '';
  } catch (e) {}
  const renderBOM = () => {
    const ps = bom.getPricingSettings();
    if ($('price-margin')) $('price-margin').value = ps.marginPct;
    if ($('price-vat')) $('price-vat').value = ps.vatPct;
    $('bom-content').innerHTML = bom.bomHTML($('bom-group').checked) + bom.pricingHTML();
  };
  $('btn-bom').onclick = () => { renderBOM(); $('overlay-bom').classList.remove('hidden'); };
  $('cmd-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const out = runCommand($('cmd-input').value);
      $('cmd-output').textContent = out || '';
      $('cmd-input').value = '';
      e.preventDefault();
    }
  });
  $('btn-drc').onclick = () => { $('drc-content').innerHTML = drc.drcHTML(); $('overlay-drc').classList.remove('hidden'); };
  $('btn-help').onclick = showHelp;
  $('lang-select').onchange = (e) => { i18n.setLang(e.target.value); i18n.applyI18n(); renderDecorations(); afterStateChange(); };
  $('bom-group').onchange = renderBOM;
  $('bom-copy').onclick = () => { navigator.clipboard.writeText(bom.bomText($('bom-group').checked)); alert('Skopiowano do schowka.'); };
  $('bom-csv').onclick = () => store.download('bom.csv', bom.bomCSV($('bom-group').checked), 'text/csv;charset=utf-8');
  $('bom-print').onclick = () => window.print();
  const savePricing = () => { try { localStorage.setItem('stolarz_pricing', JSON.stringify(bom.getPricingSettings())); } catch (e) {} };
  if ($('price-margin')) $('price-margin').onchange = () => { bom.setPricingSettings($('price-margin').value, $('price-vat').value); savePricing(); renderBOM(); };
  if ($('price-vat')) $('price-vat').onchange = () => { bom.setPricingSettings($('price-margin').value, $('price-vat').value); savePricing(); renderBOM(); };
  if ($('bom-offer')) $('bom-offer').onclick = () => {
    const party = { client: $('offer-client') ? $('offer-client').value.trim() : '', contractor: $('offer-contractor') ? $('offer-contractor').value.trim() : '' };
    try { localStorage.setItem('stolarz_offer_party', JSON.stringify(party)); } catch (e) {}
    const html = bom.offerHTML(party);
    const w = window.open('', '_blank');
    if (!w) { store.download('oferta.html', html, 'text/html;charset=utf-8'); return; }
    w.document.open(); w.document.write(html); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 350);
  };
  $('btn-cut').onclick = () => {
    $('overlay-bom').classList.add('hidden');
    const panels = cut.collectPanels();
    localStorage.setItem('stolarz_cut_data', JSON.stringify({ panels }));
    window.open('cut.html', '_blank');
  };
  if ($('btn-assembly')) $('btn-assembly').onclick = () => {
    $('overlay-bom').classList.add('hidden');
    const b = bom.computeBOM();
    localStorage.setItem('stolarz_assembly_data', JSON.stringify({ name: store.state.name || '', rows: b.rows, hardware: b.hardware, materials: b.materials || [] }));
    window.open('assembly.html', '_blank');
  };
  $('btn-login').onclick = () => api.openAuth('login');
  $('btn-register').onclick = () => api.openAuth('register');
  $('btn-logout').onclick = api.logout;
  $('auth-form').onsubmit = api.submitAuth;
  $('btn-add-material').onclick = () => {
    store.pushUndo();
    const id = store.newId('m');
    store.state.materials.push({ id, name: 'Nowy materiał', thickness: 18, kind: 'plain', color: '#cccccc' });
    afterStateChange();
  };
  $('axis-lock').onclick = (e) => {
    e.stopPropagation();
    const m = $('axis-menu');
    if (m) m.classList.toggle('hidden');
  };
  const axisMenuEl = $('axis-menu');
  if (axisMenuEl) {
    axisMenuEl.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-axis]');
      if (!b) return;
      applyAxisLockUI(b.dataset.axis);
      axisMenuEl.classList.add('hidden');
    });
  }
  applyAxisLockUI('free');
  const wireTbMenu = (btnId, menuId, attr, apply) => {
    const btn = $(btnId), menu = $(menuId);
    if (!btn || !menu) return;
    btn.onclick = (e) => { e.stopPropagation(); menu.classList.toggle('hidden'); };
    menu.addEventListener('click', (e) => {
      const b = e.target.closest('button[' + attr + ']');
      if (!b) return;
      apply(b.getAttribute(attr));
      menu.classList.add('hidden');
    });
  };
  wireTbMenu('grid-btn', 'grid-menu', 'data-grid', (v) => applyGridUI(v));
  wireTbMenu('layer-btn', 'layer-menu', 'data-layer', (v) => applyLayerUI(v));
  wireTbMenu('render-btn', 'render-menu', 'data-render', (v) => applyRenderUI(v));
  applyGridUI('1');
  const syncLayersUI = () => {
    store.LAYER_IDS.forEach((id) => {
      const vis = document.querySelector('[data-layer-vis="' + id + '"]');
      const sel = document.querySelector('[data-layer-sel="' + id + '"]');
      const cfg = store.layers[id] || {};
      if (vis) vis.checked = cfg.visible !== false;
      if (sel) sel.checked = cfg.selectable !== false;
    });
  };
  document.querySelectorAll('[data-layer-vis]').forEach((cb) => {
    cb.onchange = () => { store.setLayerProp(cb.dataset.layerVis, 'visible', cb.checked); scene.applyLayerVisibility(); saveDraftSoon(); };
  });
  document.querySelectorAll('[data-layer-sel]').forEach((cb) => {
    cb.onchange = () => { store.setLayerProp(cb.dataset.layerSel, 'selectable', cb.checked); saveDraftSoon(); };
  });
  syncLayersUI();
  scene.applyLayerVisibility();
  document.addEventListener('click', (e) => {
    [['grid-menu', 'grid-btn'], ['layer-menu', 'layer-btn'], ['render-menu', 'render-btn']].forEach(([mid, bid]) => {
      if (!e.target.closest('#' + mid) && !e.target.closest('#' + bid)) { const m = $(mid); if (m) m.classList.add('hidden'); }
    });
  });
  const viewBtnEl = $('view-btn');
  if (viewBtnEl) viewBtnEl.onclick = (e) => {
    e.stopPropagation();
    const vm = $('view-select-menu');
    if (vm) vm.classList.toggle('hidden');
  };
  const viewMenuEl = $('view-select-menu');
  if (viewMenuEl) {
    viewMenuEl.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-view]');
      if (!b) return;
      applyViewUI(b.dataset.view);
      viewMenuEl.classList.add('hidden');
    });
  }
  applyViewUI('persp');
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#axis-menu') && !e.target.closest('#axis-lock')) { const m = $('axis-menu'); if (m) m.classList.add('hidden'); }
    if (!e.target.closest('#view-select-menu') && !e.target.closest('#view-btn')) { const vm = $('view-select-menu'); if (vm) vm.classList.add('hidden'); }
  });
  const syncToggleBtn = (btn, on) => {
    if (!btn) return;
    btn.classList.toggle('on', !!on);
    const ic = btn.querySelector('.tb-ico');
    if (ic) ic.textContent = on ? '☑' : '☐';
  };
  const collBtn = $('collision-label');
  if (collBtn) collBtn.onclick = () => {
    const on = !store.collisionResist;
    store.setCollisionResist(on);
    syncToggleBtn(collBtn, on);
  };
  syncToggleBtn(collBtn, store.collisionResist);
  const snapBtn = $('snap-label');
  if (snapBtn) snapBtn.onclick = () => {
    const on = !store.snapEnabled;
    store.setSnapEnabled(on);
    syncToggleBtn(snapBtn, on);
  };
  syncToggleBtn(snapBtn, store.snapEnabled);
  const setToolUI = (t) => {
    store.setTool(t);
    ['tool-move', 'tool-resize', 'tool-pencil'].forEach((id) => {
      const b = $(id);
      if (b) b.classList.toggle('active', id === 'tool-' + t);
    });
    if (t !== 'resize') scene.hideFaceHighlight();
    const hint = $('cmd-output');
    if (hint && t === 'pencil') hint.textContent = i18n.t('tool.pencilHint');
  };
  $('tool-move').onclick = () => setToolUI('move');
  $('tool-resize').onclick = () => setToolUI('resize');
  if ($('tool-pencil')) $('tool-pencil').onclick = () => setToolUI('pencil');

  // Tryby pracy: prezentacja / ustawianie mebli / konstrukcja mebli.
  const MODE_SECTIONS = {
    presentation: ['sec-decorations', 'sec-sun'],
    furniture: ['sec-room', 'sec-templates', 'sec-decorations', 'sec-materials', 'sec-controls'],
    construction: ['sec-elements', 'sec-hardware', 'sec-templates', 'sec-materials', 'sec-controls'],
    plan: ['sec-room', 'sec-controls']
  };
  const MODE_TOOLBAR_HIDE = {
    presentation: ['tool-group', 'collision-label', 'snap-label', 'grid-wrap', 'layer-wrap', 'btn-xray', 'btn-edges'],
    furniture: ['layer-wrap', 'btn-xray', 'tool-resize', 'tool-pencil'],
    construction: [],
    plan: ['tool-group', 'collision-label', 'snap-label', 'grid-wrap', 'layer-wrap', 'btn-xray', 'btn-edges']
  };
  const drawPlanFull = () => {
    const wrap = $('plan-full'), cv = $('plan-full-canvas');
    if (!wrap || !cv) return;
    const w = Math.max(200, wrap.clientWidth), h = Math.max(150, wrap.clientHeight);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    plan.drawPlan(cv);
  };
  function planSetToolUI(t) {
    const m = (t === 'wall' || t === 'label') ? t : 'select';
    plan.setPlanTool(m);
    ['plan-tool-select', 'plan-tool-wall', 'plan-tool-label'].forEach((id) => {
      const b = $(id);
      if (b) b.classList.toggle('active', id === 'plan-tool-' + m);
    });
    drawPlanFull();
  }
  window.addEventListener('resize', () => { if (store.workMode === 'plan') drawPlanFull(); });
  const applyWorkMode = (mode) => {
    store.setWorkMode(mode);
    // w trybie prezentacji i ustawiania mebli tylko narzędzie Przesuń (budowa płyt tylko w trybie konstrukcji)
    if (mode !== 'construction') setToolUI('move');
    const sections = ['sec-elements', 'sec-hardware', 'sec-materials', 'sec-templates', 'sec-decorations', 'sec-room', 'sec-sun', 'sec-controls'];
    const visible = MODE_SECTIONS[mode] || MODE_SECTIONS.construction;
    sections.forEach((id) => { const el = $(id); if (el) el.style.display = visible.indexOf(id) >= 0 ? '' : 'none'; });
    ['tool-group', 'tool-resize', 'tool-pencil', 'collision-label', 'snap-label', 'axis-lock', 'grid-wrap', 'layer-wrap', 'btn-xray', 'btn-edges'].forEach((id) => { const el = $(id); if (el) el.style.display = ''; });
    (MODE_TOOLBAR_HIDE[mode] || []).forEach((id) => { const el = $(id); if (el) el.style.display = 'none'; });
    document.body.classList.toggle('mode-presentation', mode === 'presentation');
    document.body.classList.toggle('mode-plan', mode === 'plan');
    const pf = $('plan-full');
    if (pf) {
      if (mode === 'plan') { pf.classList.remove('hidden'); drawPlanFull(); }
      else { pf.classList.add('hidden'); planSetToolUI('select'); }
    }
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  };
  document.querySelectorAll('.mode-btn').forEach((b) => { b.onclick = () => applyWorkMode(b.dataset.mode); });
  applyWorkMode(store.workMode || 'construction');
  const applyRoom = () => {
    store.setRoom({ width: Number($('room-w').value) || 0, height: Number($('room-h').value) || 0, depth: Number($('room-d').value) || 0 });
    scene.updateGrid();
    scene.updateRoom();
    scene.buildScene();
    scene.applyHighlight();
    if (store.workMode === 'plan') drawPlanFull();
  };
  $('room-w').oninput = applyRoom;
  $('room-h').oninput = applyRoom;
  $('room-d').oninput = applyRoom;
  $('room-show').onchange = (e) => { store.setShowRoom(e.target.checked); scene.updateRoom(); };
  $('wall-color').oninput = (e) => { store.setWallColor(e.target.value); scene.updateRoom(); };
  const applyBand = () => { store.setWallBand({ enabled: $('band-enabled').checked, height: Number($('band-height').value) || 0, color: $('band-color').value }); scene.updateRoom(); };
  $('band-enabled').onchange = applyBand;
  $('band-height').oninput = applyBand;
  $('band-color').oninput = applyBand;
  const applyBaseboard = () => { store.setBaseboard({ enabled: $('baseboard-enabled').checked, height: Number($('baseboard-height').value) || 0, color: $('baseboard-color').value }); scene.updateRoom(); };
  $('baseboard-enabled').onchange = applyBaseboard;
  $('baseboard-height').oninput = applyBaseboard;
  $('baseboard-color').oninput = applyBaseboard;
  $('slope').oninput = (e) => { store.setSlope(Number(e.target.value) || 0); scene.updateRoom(); };
  $('slope-angle').oninput = (e) => { store.setSlopeAngle(Math.max(5, Math.min(85, Number(e.target.value) || 40))); scene.updateRoom(); };
  const applySun = () => {
    const month = Number($('sun-month').value) || 6;
    const day = Number($('sun-day').value) || 21;
    store.setSun({
      enabled: $('sun-enabled').checked,
      north: Number($('sun-north').value) || 0,
      hour: Number($('sun-hour').value) || 0,
      day: dayOfYear(month, day)
    });
    scene.updateSun();
    const h = Number($('sun-hour').value) || 0;
    const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    const hv = $('sun-hour-val');
    if (hv) hv.textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  };
  $('sun-enabled').onchange = applySun;
  $('sun-north').onchange = applySun;
  $('sun-hour').oninput = applySun;
  $('sun-month').onchange = () => { fillSunDays(Number($('sun-month').value), 1); applySun(); };
  $('sun-day').onchange = applySun;
  let openingPos = 0.25;
  const nextPos = () => { openingPos += 0.25; if (openingPos > 0.75) openingPos = 0.25; return openingPos; };
  $('btn-room-door').onclick = () => { store.addOpening('door', 'front', nextPos()); scene.updateRoom(); renderOpenings(); };
  $('btn-room-window').onclick = () => { store.addOpening('window', 'back', nextPos()); scene.updateRoom(); renderOpenings(); };
  $('btn-room-roof').onclick = () => { store.addOpening('roof', 'roof', nextPos()); scene.updateRoom(); renderOpenings(); };
  $('btn-room-clear').onclick = () => { store.clearOpenings(); scene.updateRoom(); renderOpenings(); };
  plan.initPlan($('plan-canvas'), () => { scene.updateRoom(); renderOpenings(); saveDraftSoon(); });
  plan.initPlan($('plan-full-canvas'), () => { scene.updateRoom(); renderOpenings(); saveDraftSoon(); });
  $('btn-plan').onclick = () => applyWorkMode('plan');
  if ($('plan-tool-select')) $('plan-tool-select').onclick = () => planSetToolUI('select');
  if ($('plan-tool-wall')) $('plan-tool-wall').onclick = () => planSetToolUI('wall');
  if ($('plan-tool-label')) $('plan-tool-label').onclick = () => planSetToolUI('label');
  if ($('plan-wall-thick')) $('plan-wall-thick').onchange = (e) => { plan.setWallThickness(e.target.value); };
  if ($('plan-dims-toggle')) $('plan-dims-toggle').onclick = () => { const b = $('plan-dims-toggle'); b.classList.toggle('active'); plan.setPlanDims(b.classList.contains('active')); };
  if ($('plan-walls-clear')) $('plan-walls-clear').onclick = () => {
    store.clearPlanWalls();
    scene.updateRoom();
    drawPlanFull();
    saveDraftSoon();
  };
  if ($('plan-wall-undo')) $('plan-wall-undo').onclick = () => {
    if (!store.removeLastPlanWall()) return;
    scene.updateRoom();
    drawPlanFull();
    saveDraftSoon();
  };
  if ($('plan-label-undo')) $('plan-label-undo').onclick = () => {
    if (!store.removeLastPlanLabel()) return;
    drawPlanFull();
    saveDraftSoon();
  };
  store.hooks.afterProjectLoad = () => {
    $('room-w').value = (store.room && store.room.width) || '';
    $('room-h').value = (store.room && store.room.height) || '';
    $('room-d').value = (store.room && store.room.depth) || '';
    if ($('room-show')) $('room-show').checked = !!store.showRoom;
    if ($('wall-color')) $('wall-color').value = store.wallColor || '#e9e3d6';
    const wb = store.wallBand || {};
    if ($('band-enabled')) $('band-enabled').checked = !!wb.enabled;
    if ($('band-height')) $('band-height').value = wb.height || 1200;
    if ($('band-color')) $('band-color').value = wb.color || '#a8c8d8';
    const bb = store.baseboard || {};
    if ($('baseboard-enabled')) $('baseboard-enabled').checked = !!bb.enabled;
    if ($('baseboard-height')) $('baseboard-height').value = bb.height || 80;
    if ($('baseboard-color')) $('baseboard-color').value = bb.color || '#e8e2d6';
    if ($('slope')) $('slope').value = store.slope || 0;
    if ($('slope-angle')) $('slope-angle').value = store.slopeAngle || 40;
    const sn = store.sun || {};
    if ($('sun-enabled')) $('sun-enabled').checked = sn.enabled !== false;
    if ($('sun-north')) $('sun-north').value = sn.north || 0;
    scene.updateGrid();
    scene.updateRoom();
    renderOpenings();
    syncLayersUI();
    scene.applyLayerVisibility();
    if (store.workMode === 'plan') { drawPlanFull(); planSetToolUI('select'); }
  };
  function renderOpenings() {
    const wrap = $('room-openings');
    const list = store.openings || [];
    if (!list.length) { wrap.innerHTML = ''; return; }
    const walls = ['front', 'back', 'left', 'right'];
    const wallLabel = (w) => i18n.t('room.wall.' + w);
    wrap.innerHTML = '<div class="hint" style="margin-top:6px;font-weight:600">' + i18n.t('room.openings') + '</div>' +
      list.map((o, i) => {
        const isRoof = o.type === 'roof';
        const wallSel = walls.map((w) => '<option value="' + w + '"' + (o.wall === w ? ' selected' : '') + '>' + wallLabel(w) + '</option>').join('');
        const label = o.type === 'door' ? i18n.t('room.door') : (o.type === 'garage' ? i18n.t('room.garage') : (isRoof ? i18n.t('room.roofWindow') : i18n.t('room.window')));
        const wallCtrl = isRoof ? '<span class="opening-wall-label">' + i18n.t('room.roof') + '</span>' : '<select class="opening-wall">' + wallSel + '</select>';
        return '<div class="opening-row" data-oi="' + i + '">' +
          '<span class="opening-label">' + label + '</span>' +
          wallCtrl +
          '<input type="range" class="opening-pos" min="0.05" max="0.95" step="0.01" value="' + (o.pos || 0.5) + '" title="' + i18n.t('room.position') + '">' +
          '<button class="opening-del" title="' + i18n.t('p.delete') + '">✕</button></div>';
      }).join('');
    wrap.querySelectorAll('.opening-row').forEach((row) => {
      const i = Number(row.dataset.oi);
      const wallSelEl = row.querySelector('.opening-wall');
      if (wallSelEl) wallSelEl.onchange = (e) => { store.openings[i].wall = e.target.value; scene.updateRoom(); };
      row.querySelector('.opening-pos').oninput = (e) => { store.openings[i].pos = Number(e.target.value); scene.updateRoom(); };
      row.querySelector('.opening-del').onclick = () => { store.openings.splice(i, 1); renderOpenings(); scene.updateRoom(); };
    });
  }
  const introDismiss = () => { const o = $('overlay-intro'); if (o) o.classList.add('hidden'); try { localStorage.setItem('stolarz-intro-done', '1'); } catch (e) {} };
  const resetBaseboardForSample = () => {
    store.setBaseboard({ enabled: true, height: 80, color: '#e8e2d6' });
    const bbe = $('baseboard-enabled'), bbh = $('baseboard-height'), bbc = $('baseboard-color');
    if (bbe) bbe.checked = true;
    if (bbh) bbh.value = 80;
    if (bbc) bbc.value = '#e8e2d6';
  };
  const loadSampleRoom = (name) => {
    const p = ROOM_PRESETS.find((x) => x.name === name);
    if (!p) return;
    $('room-w').value = p.w; $('room-h').value = p.h; $('room-d').value = p.d;
    const slopeVal = p.slope || 0;
    $('slope').value = slopeVal;
    store.setSlope(slopeVal);
    $('slope-angle').value = 40;
    store.setSlopeAngle(40);
    resetBaseboardForSample();
    applyRoom();
    furnishRoom(name);
    renderOpenings();
  };
  const be = $('btn-intro-blank'); if (be) be.onclick = introDismiss;
  const bs = $('btn-intro-sample'); if (bs) bs.onclick = () => { introDismiss(); loadSampleRoom('Kuchnia'); };
  const bc = $('btn-intro-close'); if (bc) bc.onclick = introDismiss;
  let introDone = false;
  try { introDone = localStorage.getItem('stolarz-intro-done') === '1'; } catch (e) {}
  if (!introDone) { const o = $('overlay-intro'); if (o) o.classList.remove('hidden'); }

  const loadParterSample = () => {
    introDismiss();
    $('room-w').value = 11450; $('room-h').value = 2700; $('room-d').value = 8950;
    $('slope').value = 0; store.setSlope(0);
    $('slope-angle').value = 40; store.setSlopeAngle(40);
    resetBaseboardForSample();
    store.setShowRoom(true);
    if ($('room-show')) $('room-show').checked = true;
    store.clearOpenings();
    PARTER_OPENINGS.forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w));
    store.setRoom({ width: 11450, height: 2700, depth: 8950 });
    store.clearPlanWalls();
    parterWallSegments().forEach((w) => store.addPlanWall(Object.assign({ t: 120, h: 0 }, w)));
    store.setPlanStairs(PARTER_STAIRS);
    store.setPlanLabels(PARTER_LABELS);
    store.state.elements = [];
    store.state.groups = [];
    store.state.hardware = [];
    PARTER_DOORS.forEach((d) => {
      const door = store.newDoor({
        name: d.mat === 'm-glass4' ? 'Drzwi tarasowe' : 'Drzwi', width: d.w, height: 2050, thickness: d.th || 40,
        hingeCount: 0, materialId: d.mat || 'm-white18', grain: 0,
        edgeBanding: { top: true, bottom: true, left: true, right: true }
      });
      door.transform = { x: d.x, y: 1025, z: d.z, rx: 0, ry: d.ry || 0, rz: 0 };
      store.state.elements.push(door);
    });
    store.setSelectedId(null);
    store.setMultiSelect([]);
    scene.updateGrid();
    scene.updateRoom();
    scene.buildScene();
    renderOpenings();
    applyViewUI('persp');
    scene.frameRoom();
    if (store.workMode === 'plan') drawPlanFull();
    saveDraftSoon();
  };
  const rp = $('file-room-presets');
  rp.innerHTML = ROOM_PRESETS.map((p, i) => '<button class="file-item" data-room="' + i + '">' + p.name + ' (' + (p.w / 1000) + ' × ' + (p.d / 1000) + ' m)</button>').join('');
  rp.querySelectorAll('button').forEach((b) => {
    b.onclick = () => {
      const p = ROOM_PRESETS[Number(b.dataset.room)];
      $('room-w').value = p.w; $('room-h').value = p.h; $('room-d').value = p.d;
      const slopeVal = p.slope || 0;
      $('slope').value = slopeVal;
      store.setSlope(slopeVal);
      $('slope-angle').value = 40;
      store.setSlopeAngle(40);
      resetBaseboardForSample();
      applyRoom();
      furnishRoom(p.name);
      renderOpenings();
    };
  });
  const parterBtn = document.createElement('button');
  parterBtn.className = 'file-item';
  parterBtn.textContent = 'Parter — dom (szkic z rzutu)';
  parterBtn.onclick = loadParterSample;
  rp.appendChild(parterBtn);
  $('btn-xray').onclick = () => {
    store.setXray(!store.xray);
    $('btn-xray').classList.toggle('active', store.xray);
    scene.buildScene();
  };
  $('btn-edges').onclick = () => {
    store.setEdgeHighlight(!store.edgeHighlight);
    $('btn-edges').classList.toggle('active', store.edgeHighlight);
    scene.buildScene();
  };
  async function setRenderMode(mode) {
    if (mode === 'normal') {
      scene.stopRaytrace();
      scene.setPhotoreal(false);
    } else if (mode === 'photo') {
      scene.stopRaytrace();
      scene.setPhotoreal(true);
    } else {
      // raytrace: 'ray-fast' | 'ray-smooth' | 'ray-best' (+ opcjonalny przyrostek '-denoise')
      const denoise = mode.endsWith('-denoise');
      const base = denoise ? mode.slice(0, -8) : mode; // '-denoise'.length === 8
      scene.setDenoise(denoise);
      const spp = base === 'ray-fast' ? 1 : (base === 'ray-smooth' ? 3 : 6);
      scene.setRayQuality(spp);
      if (scene.isPhotoreal()) scene.setPhotoreal(false);
      if (!scene.isRaytracing()) {
        if (!scene.raytraceSupported()) { alert(i18n.t('raytrace.unsupported')); applyRenderUI('normal'); return; }
        const r = await scene.startRaytrace();
        if (!r.ok) { alert(i18n.t('raytrace.unsupported')); applyRenderUI('normal'); return; }
      }
    }
  }

  renderModeApply = setRenderMode;

  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => $(b.dataset.close).classList.add('hidden')));
  document.querySelectorAll('.overlay').forEach((o) => o.addEventListener('mousedown', (e) => { if (e.target === o) o.classList.add('hidden'); }));

  const canvas = $('canvas');
  canvas.addEventListener('pointerdown', interaction.onPointerDown);
  window.addEventListener('pointermove', interaction.onPointerMove);
  window.addEventListener('pointerup', interaction.onPointerUp);
  canvas.addEventListener('dblclick', interaction.onDoubleClick);

  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].includes(e.code)) { scene.setKey(e.code, true); }
    if (e.code === 'Space') { e.preventDefault(); scene.jump(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); store.undo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); store.redo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); api.saveProject(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); selectAll(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') { e.preventDefault(); copySelection(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') { e.preventDefault(); pasteSelectionAction(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); }
    else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); interaction.rotateSelected(e.shiftKey ? 'y' : 'z'); }
  });
  window.addEventListener('keyup', (e) => {
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].includes(e.code)) { scene.setKey(e.code, false); }
  });

  $('project-name').oninput = (e) => { store.state.name = e.target.value; };
  window.addEventListener('resize', scene.updateSize);
}

function bootIcon(kind) {
  document.body.classList.add('icon-mode');
  store.setState(store.emptyState('icon'));
  scene.setIconMode(true);
  scene.initThree();
  scene.setPhotoreal(true);
  scene.hideHelpers();
  const dec = decorations.decorationById(kind);
  if (dec) {
    if (dec.model) scene.loadModels([dec.model]);
    store.state.elements = [decorationElement(dec, 0, 0, 0, 0)];
    scene.buildScene();
    let f = 0;
    function loop() { requestAnimationFrame(() => { scene.controls.update(); scene.renderFrame(); if (f < 90) { scene.frameIcon(); f++; } loop(); }); }
    loop();
    return;
  }
  const params = templates.PARAM_DEFS[kind] ? templates.PARAM_DEFS[kind].params : {};
  const els = templates.generateFor(kind, Object.assign({}, params));
  const wood = store.state.materials.find((m) => m.kind === 'wood');
  if (wood) els.forEach((e) => { e.materialId = wood.id; });
  store.state.elements = els;
  scene.buildScene();
  scene.frameIcon();
  function loop() { requestAnimationFrame(loop); scene.controls.update(); scene.renderFrame(); }
  loop();
}

function boot() {
  const iconKind = new URLSearchParams(location.search).get('icon');
  if (iconKind && (templates.PARAM_DEFS[iconKind] || decorations.decorationById(iconKind))) { bootIcon(iconKind); return; }
  store.setState(store.emptyState(i18n.t('project.name')));
  scene.initThree();
  scene.loadModels(decorations.modelFilenames());
  renderDecorations();
  bindEvents();
  $('lang-select').value = i18n.getLang();
  i18n.applyI18n();
  $('room-w').value = store.room.width || '';
  $('room-h').value = store.room.height || '';
  $('room-d').value = store.room.depth || '';
  $('room-show').checked = !!store.showRoom;
  $('baseboard-enabled').checked = !!store.baseboard.enabled;
  $('baseboard-height').value = store.baseboard.height || 80;
  $('baseboard-color').value = store.baseboard.color || '#e8e2d6';
  scene.updateRoom();
  $('sun-enabled').checked = store.sun.enabled !== false;
  $('sun-north').value = store.sun.north || 0;
  $('sun-hour').value = store.sun.hour != null ? store.sun.hour : 12;
  populateSunDate(store.sun.day || 172);
  scene.updateSun();
  afterStateChange();
  preloadHingeModels().then(() => afterStateChange()).catch(() => {});
  store.setUser(store.token, store.username);
  if (!store.DEMO && store.token) { api.api('/api/me').then((r) => store.setUser(store.token, r.username)).catch(() => store.setUser(null, null)); }
  function loop() { requestAnimationFrame(loop); scene.controls.update(); scene.updateAnimations(); scene.updateRoomVisibility(); scene.renderFrame(); }
  loop();
}

store.hooks.afterStateChange = afterStateChange;
store.hooks.refreshProps = props.refreshProps;
store.hooks.deleteSelected = deleteSelected;
store.hooks.ungroup = ungroup;
store.hooks.deleteAssembly = deleteAssembly;
store.hooks.detachAssembly = detachAssembly;

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
boot();
hints.initHints();
