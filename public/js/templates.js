import * as THREE from 'three';
import * as store from './store.js';
import { setSelected, elementGroups } from './scene.js';
import { t as tr } from './i18n.js';
import * as tplSzafka from './templates/szafka.js';
import * as tplSzafa from './templates/szafa.js';
import * as tplRegal from './templates/regal.js';
import * as tplRegalSchodkowy from './templates/regal-schodkowy.js';
import * as tplSzafkaPodZlew from './templates/szafka-pod-zlew.js';
import * as tplKomoda from './templates/komoda.js';
import * as tplKomodaD from './templates/komoda-d.js';
import * as tplKomodaMix from './templates/komoda-mix.js';
import * as tplRtv from './templates/rtv.js';
import * as tplNocna from './templates/nocna.js';
import * as tplSzafkaWiszaca from './templates/szafka-wiszaca.js';
import * as tplWitryna from './templates/witryna.js';
import * as tplSlupek from './templates/slupek.js';
import * as tplSzafaPrzesuwna from './templates/szafa-przesuwna.js';
import * as tplBiurko from './templates/biurko.js';
import * as tplBiurkoSz from './templates/biurko-sz.js';
import * as tplBiurkoNarozne from './templates/biurko-narozne.js';
import * as tplLozko from './templates/lozko.js';
import * as tplStol from './templates/stol.js';
import * as tplKrzeslo from './templates/krzeslo.js';
import * as tplPolkaWiszaca from './templates/polka-wiszaca.js';
import * as tplSzafkaKuchenna from './templates/szafka-kuchenna.js';
import * as tplSzufladyKuchnia from './templates/szuflady-kuchnia.js';
import * as tplBlat from './templates/blat.js';
import * as tplLamele from './templates/lamele.js';
import * as tplSzafkaPrzedpokoj from './templates/szafka-przedpokoj.js';
import * as tplSzafkaCargo from './templates/szafka-cargo.js';
import * as tplSzafkaCargoWysoka from './templates/szafka-cargo-wysoka.js';
import * as tplSzafkaPodPiekarnik from './templates/szafka-pod-piekarnik.js';
import * as tplSzafkaLustro from './templates/szafka-lustro.js';
import { drawerSystemFor, pickRunnerLength, DEFAULT_DRAWER_SYSTEM } from './drawer-systems.js';
import { slidingDims, DEFAULT_SLIDING_SYSTEM } from './sliding-systems.js';
import { DEFAULT_HANDLE } from './handles.js';

export function tplPanel(name, w, h, t, matId, x, y, z, rx, ry, rz, eb) {
  return { id: store.newId(), type: 'panel', name, width: w, height: h, thickness: t, materialId: matId, grain: 0, edgeBanding: eb ? { top: eb.top, bottom: eb.bottom, left: eb.left, right: eb.right } : { top: true, bottom: true, left: true, right: true }, transform: { x, y, z, rx: rx || 0, ry: ry || 0, rz: rz || 0 } };
}
export function hingeCountFor(h, w) { return h >= 1900 ? 4 : ((h >= 1100 || (w || 0) > 650) ? 3 : 2); }
export function tplDoor(name, w, h, t, matId, x, y, z, hinges, side) {
  return { id: store.newId(), type: 'door', name, width: w, height: h, thickness: t, materialId: matId, grain: 0, hingeCount: hinges, hingeSide: side, hingeModel: 'blum-clip', handle: true, edgeBanding: { top: true, bottom: true, left: true, right: true }, transform: { x, y, z, rx: 0, ry: 0, rz: 0 } };
}

// Skrzynia bez drzwi i bez kolizji: boki pełne, tył/dno/wierzch między bokami.
export function boxCabinet(w, h, d, t, matId, backType, backMount, topOverlap, flatDepth, noTop) {
  const els = [];
  const innerW = w - 2 * t;
  const innerH = h - 2 * t;
  const topCovers = topOverlap === 'top';
  // W zależności od konstrukcji zmieniają się krawędzie widoczne, więc i okleina
  const ebSide = topCovers
    ? { top: false, bottom: false, left: true, right: false }
    : { top: true, bottom: true, left: true, right: false };
  const ebFlat = topCovers
    ? { top: true, bottom: true, left: true, right: true }
    : { top: true, bottom: true, left: false, right: false };
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const sideH = topCovers ? innerH : h;
  const flatW = topCovers ? w : innerW;
  const fd = flatDepth || d;
  const fz = (fd - d) / 2; // wysunięcie do przodu (np. szafa przesuwna — prowadnice drzwi)
  els.push(tplPanel(tr('n.leftSide'), fd, sideH, t, matId, -w / 2 + t / 2, 0, fz, 0, Math.PI / 2, 0, ebSide));
  els.push(tplPanel(tr('n.rightSide'), fd, sideH, t, matId, w / 2 - t / 2, 0, fz, 0, Math.PI / 2, 0, ebSide));
  if (backType === 'mdf') {
    if (backMount === 'groove') {
      els.push(tplPanel(tr('n.backMDF'), innerW, innerH, 3, 'm-mdf3', 0, 0, -d / 2 + 12, 0, 0, 0, ebNone));
    } else {
      els.push(tplPanel(tr('n.backMDF'), w, h, 3, 'm-mdf3', 0, 0, -d / 2 - 1.5, 0, 0, 0, ebNone));
    }
  } else {
    // plecy z płyty: montowane konfirmatami do boków (2–3 na bok)
    const backEl = tplPanel(tr('n.back'), innerW, innerH, t, matId, 0, 0, -d / 2 + t / 2, 0, 0, 0, ebAll);
    backEl.backBoard = true;
    els.push(backEl);
    const bn = 2; // 2 konfirmaty na każdym boku pleców: w 1/3 i 2/3 wysokości
    for (const sx of [-1, 1]) {
      for (let k = 0; k < bn; k++) {
        const by = -innerH / 2 + ((k + 1) * innerH) / 3;
        const c = store.newConnection('confirmat', { x: sx * (w / 2 - 20), y: by, z: -d / 2 + t / 2 });
        c.transform.ry = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        c.backFix = true;
        els.push(c);
      }
    }
  }
  els.push(tplPanel(tr('n.bottom'), flatW, fd, t, matId, 0, -h / 2 + t / 2, fz, -Math.PI / 2, 0, 0, ebFlat));
  if (!noTop) els.push(tplPanel(tr('n.top'), flatW, fd, t, matId, 0, h / 2 - t / 2, fz, Math.PI / 2, 0, 0, ebFlat));
  return els;
}

function generateDoors(w, h, d, t, matId, doors, doorMount, doorOpenDir, doorH, yCenter) {
  if (!doors) return [];
  const innerW = w - 2 * t, innerH = h - 2 * t;
  const external = doorMount === 'external';
  const z = external ? d / 2 + t / 2 : d / 2 - t / 2;
  const dw = external ? w - 6 : innerW - 6;
  const dh = doorH != null ? (doorH - 6) : (external ? h - 6 : innerH - 6);
  const yc = yCenter != null ? yCenter : 0;
  const els = [];
  if (doors === 1) {
    const side = doorOpenDir === 'right' ? 'right' : 'left';
    els.push(tplDoor(tr('n.door'), dw, dh, t, matId, 0, yc, z, hingeCountFor(dh, dw), side));
  } else if (doors >= 2) {
    const half = (dw - 12) / 2;
    els.push(tplDoor(tr('n.doorLeft'), half, dh, t, matId, -half / 2 - 3, yc, z, hingeCountFor(dh, half), 'left'));
    els.push(tplDoor(tr('n.doorRight'), half, dh, t, matId, half / 2 + 3, yc, z, hingeCountFor(dh, half), 'right'));
  }
  return els;
}

export function addFrameGroup() {
  store.pushUndo();
  const W = 500, H = 500, bar = 60, d = 18;
  const matId = store.state.materials[0] ? store.state.materials[0].id : null;
  const gid = store.newId('g');
  const x0 = (Math.random() * 400) - 200;
  const z0 = (Math.random() * 400) - 200;
  const y0 = H / 2;
  const eb = { top: true, bottom: true, left: true, right: true };
  function barPanel(name, w, h, x, y) {
    return { id: store.newId(), type: 'panel', name, width: w, height: h, thickness: d, materialId: matId, grain: 0, edgeBanding: Object.assign({}, eb), transform: { x, y, z: z0, rx: 0, ry: 0, rz: 0 }, groupId: gid };
  }
  const els = [
    barPanel(tr('n.leftSide'), bar, H, x0 - W / 2 + bar / 2, y0),
    barPanel(tr('n.rightSide'), bar, H, x0 + W / 2 - bar / 2, y0),
    barPanel(tr('n.beamTop'), W, bar, x0, y0 + H / 2 - bar / 2),
    barPanel(tr('n.beamBottom'), W, bar, x0, y0 - H / 2 + bar / 2)
  ];
  els.forEach((e) => store.state.elements.push(e));
  store.state.groups = store.state.groups || [];
  store.state.groups.push({ id: gid, name: tr('n.frame') + ' ' + (store.state.groups.length + 1), memberIds: els.map((e) => e.id) });
  store.state.hardware.push({ id: store.newId('h'), type: 'confirmat', count: 8 });
  store.hooks.afterStateChange();
  setSelected(els[0].id);
}

export const TEMPLATES = [tplSzafka, tplSzafkaPodZlew, tplSzafa, tplRegal, tplRegalSchodkowy, tplKomoda, tplKomodaD, tplKomodaMix, tplRtv, tplNocna, tplSzafkaWiszaca, tplWitryna, tplSlupek, tplSzafaPrzesuwna, tplBiurko, tplBiurkoSz, tplBiurkoNarozne, tplLozko, tplStol, tplKrzeslo, tplPolkaWiszaca, tplSzafkaKuchenna, tplSzufladyKuchnia, tplBlat, tplLamele, tplSzafkaPrzedpokoj, tplSzafkaCargo, tplSzafkaCargoWysoka, tplSzafkaPodPiekarnik, tplSzafkaLustro];

// Kategorie szablonów w oknie wyboru (kolejność ma znaczenie).
export const TEMPLATE_CATEGORIES = [
  { key: 'kitchen', kinds: ['szafka-kuchenna', 'szafka-pod-zlew', 'szuflady-kuchnia', 'blat', 'szafka-cargo', 'szafka-cargo-wysoka', 'szafka-pod-piekarnik'] },
  { key: 'case', kinds: ['szafka', 'szafka-wiszaca', 'szafka-lustro', 'szafka-przedpokoj', 'komoda', 'komoda-d', 'komoda-mix', 'nocna', 'rtv'] },
  { key: 'wardrobe', kinds: ['szafa', 'szafa-przesuwna', 'witryna'] },
  { key: 'shelves', kinds: ['regal', 'regal-schodkowy', 'polka-wiszaca', 'slupek'] },
  { key: 'desk', kinds: ['biurko', 'biurko-sz', 'biurko-narozne', 'stol'] },
  { key: 'seating', kinds: ['krzeslo'] },
  { key: 'bedroom', kinds: ['lozko'] },
  { key: 'decor', kinds: ['kwiatek', 'lamele'] }
];

export function templateCategory(kind) {
  for (const c of TEMPLATE_CATEGORIES) if (c.kinds.indexOf(kind) >= 0) return c.key;
  return 'other';
}

export const PARAM_DEFS = {};
TEMPLATES.forEach((t) => { PARAM_DEFS[t.kind] = { label: t.label(), icon: t.icon, params: Object.assign({}, t.defaults) }; });

export function getTemplate(kind) {
  return TEMPLATES.find((x) => x.kind === kind) || null;
}

export function generateFor(kind, params) {
  if (kind === 'szafa-przesuwna') return generateSlidingWardrobe(params);
  if (kind === 'witryna') return generateWitryna(params);
  if (kind === 'biurko' || kind === 'biurko-sz') return generateDesk(params);
  if (kind === 'lozko') return generateBed(params);
  if (kind === 'stol') return generateTable(params);
  if (kind === 'krzeslo') return generateChair(params);
  if (kind === 'kwiatek') return generateFlower(params);
  if (kind === 'polka-wiszaca') return generateWallShelf(params);
  if (kind === 'szafka-przedpokoj') return generateHallwayUnit(params);
  if (kind === 'szafka-cargo' || kind === 'szafka-cargo-wysoka') return generateCargo(params);
  if (kind === 'szafka-pod-piekarnik') return generateOvenCabinet(params);
  if (kind === 'szafka-lustro') return generateMirrorCabinet(params);
  if (kind === 'regal-schodkowy') return generateStepShelf(params);
  if (kind === 'biurko-narozne') return generateCornerDesk(params);
  const tpl = getTemplate(kind);
  const gen = (tpl && tpl.generate) || generateAssemblyPanels;
  const res = gen(kind, params);
  // model uchwytu dla drzwi i szuflad (katalog Leroy Merlin / handles.js)
  const hm = (params && params.handleModel) || DEFAULT_HANDLE;
  (res || []).forEach((e) => { if ((e.type === 'door' || e.type === 'drawer') && e.handle !== false) e.handleModel = e.handleModel || hm; });
  applyLegs(kind, params, res);
  return res;
}

// Biurko narożne w kształcie L: blat główny wzdłuż ściany + blat powrotny wzdłuż boku, 3 płyty wsporcze.
export function generateCornerDesk(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = Math.max(900, Number(p.width) || 1600);
  const h = Math.max(500, Number(p.height) || 750);
  const d = Math.max(900, Number(p.depth) || 1400);
  const t = Math.max(14, Number(p.thickness) || 18);
  const tt = Math.max(18, Number(p.topThickness) || 28);
  const wing = Math.max(400, Number(p.wing) || 600);
  const eb = { top: true, bottom: true, left: true, right: true };
  const els = [];
  const topY = h - tt / 2;
  // blat główny (wzdłuż tylnej ściany)
  els.push(tplPanel(tr('n.top'), w, wing, tt, matId, 0, topY, -d / 2 + wing / 2, -Math.PI / 2, 0, 0, eb));
  // blat powrotny (wzdłuż prawej ściany)
  const retDep = d - wing;
  els.push(tplPanel(tr('n.top'), wing, retDep, tt, matId, w / 2 - wing / 2, topY, wing - d / 2 + retDep / 2, -Math.PI / 2, 0, 0, eb));
  // płyty wsporcze: lewa, prawa (pod blatem głównym) i czołowa powrotu
  const legH = h - tt;
  els.push(tplPanel(tr('n.side'), wing - 40, legH, t, matId, -w / 2 + t / 2, legH / 2, -d / 2 + wing / 2, 0, Math.PI / 2, 0, eb));
  els.push(tplPanel(tr('n.side'), wing - 80, legH, t, matId, w / 2 - wing + 40 - t / 2, legH / 2, -d / 2 + wing / 2, 0, Math.PI / 2, 0, eb));
  els.push(tplPanel(tr('n.side'), wing - 40, legH, t, matId, w / 2 - wing / 2, legH / 2, d / 2 - t / 2, 0, 0, 0, eb));
  return els;
}

// Regał schodkowy: kilka otwartych kolumn (boxCabinet) o rosnącej wysokości obok siebie.
export function generateStepShelf(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = Math.max(300, Number(p.width) || 1200);
  const h = Math.max(400, Number(p.height) || 1600);
  const d = Math.max(150, Number(p.depth) || 320);
  const t = Math.max(10, Number(p.thickness) || 18);
  const n = Math.max(2, Math.min(6, Math.round(p.steps || 4)));
  const colW = w / n;
  const els = [];
  for (let i = 0; i < n; i++) {
    const ch = Math.round((h * (i + 1)) / n);
    const cx = -w / 2 + colW * (i + 0.5);
    const parts = boxCabinet(colW, ch, d, t, matId, p.backType || 'board', p.backMount || 'rear', 'sides', undefined, false);
    parts.forEach((e) => {
      if (!e.transform) return;
      e.transform.x += cx;
      e.transform.y += ch / 2;
      els.push(e);
    });
    if (ch >= 700) {
      els.push(tplPanel(tr('n.shelf'), colW - 2 * t, d - 2 * t, t, matId, cx, (ch - t) / 2, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: false, right: false }));
    }
  }
  return els;
}

// Nóżki meblowe (opcja "legs" w mm): 4–6 nóżek pod korpusem, korpus podniesiony o wysokość nóżek.
const LEG_KINDS = ['szafka', 'komoda', 'komoda-d', 'komoda-mix', 'rtv', 'nocna'];
function applyLegs(kind, p, els) {
  const legH = Math.round(Number(p && p.legs) || 0);
  if (legH <= 0 || !els || LEG_KINDS.indexOf(kind) < 0) return;
  const w = Number(p.width) || 600, d = Number(p.depth) || 400;
  const matId = p.materialId || store.state.materials[0].id;
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const insX = Math.min(80, w * 0.12), insZ = Math.min(70, d * 0.12);
  const xs = w >= 1500 ? [-w / 2 + insX, 0, w / 2 - insX] : [-w / 2 + insX, w / 2 - insX];
  const zs = [-d / 2 + insZ, d / 2 - insZ];
  els.forEach((e) => { if (e.transform) e.transform.y += legH; });
  xs.forEach((lx) => zs.forEach((lz) => {
    els.push(tplPanel(tr('n.leg'), 40, legH, 40, matId, lx, legH / 2, lz, 0, 0, 0, ebAll));
  }));
}

// Z (głębokość) drążka: tyle od frontu, żeby wieszak (prostopadły do drążka, ramiona 420 mm) zmieścił się w szafie.
function hangerRailZ(d, t) { return Math.max(-d / 2 + t + 235, d / 2 - t - 280); }

// Akcesoria szafy: wieszaki na drążku (elementy dekoracyjne — nie wchodzą do BOM płyt).
// Wieszaki wiszą prostopadle do drążka (z lekkim odchyleniem), jak w prawdziwej szafie.
function addWardrobeAccessories(els, p, innerW, d, t, h, matId, cx, spanW, railY) {
  const n = Math.max(0, Math.min(12, Math.round(p.hangers != null ? Number(p.hangers) : 6)));
  if (!n) return;
  const yRail = railY != null ? railY : (h / 2 - t - 70);
  const railZ = hangerRailZ(d, t);
  const c = cx || 0;
  const span = Math.max(0, (spanW != null ? spanW : innerW) - 140);
  for (let i = 0; i < n; i++) {
    const x = c + (n === 1 ? 0 : -span / 2 + (i * span) / (n - 1));
    els.push({ id: store.newId(), type: 'appliance', appliance: 'hanger', name: tr('n.hanger'), width: 420, height: 210, depth: 40, materialId: matId, grain: 0, transform: { x, y: yRail - 12, z: railZ, rx: 0, ry: Math.PI / 2 + ((i % 3) - 1) * 0.07, rz: 0 } });
  }
}

// Szafka cargo (wąska, wysuwana): korpus + pełny front z uchwytem + kosze druciane na prowadnicach pełny wysuw.
// Wariant niski (720, kosze na garnki) i wysoki (2100, spiżarka) — wg rzeczywistych rozwiązań cargo (Sevroll/Rejs/Leroy Merlin).
export function generateCargo(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const tall = h >= 1400;
  const els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides', undefined, !tall);
  const innerW = w - 2 * t, innerH = h - 2 * t, innerD = d - 2 * t;
  // front cargo — pełny, nakładany, z uchwytem (nie zawiasowy)
  els.push({ id: store.newId(), type: 'door', doorType: 'pullout', name: tr('n.cargoFront'), width: w - 6, height: h - 6, thickness: t, materialId: matId, grain: 0, hingeCount: 0, handle: true, cargoTravel: Math.max(100, Math.round(innerD * 0.85)), edgeBanding: { top: true, bottom: true, left: true, right: true }, transform: { x: 0, y: 0, z: d / 2 + t / 2, rx: 0, ry: 0, rz: 0 } });
  // kosze druciane (system cargo) — na prowadnicach pełny wysuw
  const n = Math.max(1, Math.round(p.shelfCount || (tall ? 5 : 3)));
  const bh = tall ? 160 : 120;
  const bw = innerW - 26;
  const bd = innerD - 50;
  const y0 = -h / 2 + t + 45 + bh / 2;
  const span = Math.max(0, innerH - 90 - bh);
  for (let i = 0; i < n; i++) {
    const y = n === 1 ? 0 : y0 + (i * span) / (n - 1);
    els.push({ id: store.newId(), type: 'appliance', appliance: 'cargo-basket', name: 'Kosz cargo ' + (i + 1), width: bw, height: bh, depth: bd, materialId: matId, grain: 0, transform: { x: 0, y, z: d / 2 - t - 14 - bd / 2, rx: 0, ry: 0, rz: 0 } });
  }
  els.forEach((e) => { e.transform.y += h / 2; });
  return els;
}

// Szafka łazienkowa z lustrzanymi drzwiami: korpus (materiał szafki) + półki + drzwi na zawiasach z materiałem lustra.
// Drzwi są normalnymi drzwiami szafki — otwierają się (dwuklik / klik w trybie prezentacji).
export function generateMirrorCabinet(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides');
  const innerW = w - 2 * t, innerD = d - 2 * t, innerH = h - 2 * t;
  const shelfCount = p.shelfCount == null ? 1 : p.shelfCount;
  for (let i = 0; i < shelfCount; i++) {
    const y = -h / 2 + t + (i + 1) * (innerH / (shelfCount + 1));
    els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, y, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: false, right: false }));
  }
  const doors = generateDoors(w, h, d, t, matId, p.doors || 2, p.doorMount || 'external', p.doorOpenDir || 'left');
  doors.forEach((dr) => { dr.materialId = 'm-mirror'; dr.mirrorDoor = true; });
  const conns = makeCornerConnections(p.connectionTop || 'confirmat', p.connectionBottom || 'confirmat', w, h, d, t, p.topOverlap);
  const all = els.concat(doors).concat(conns);
  all.forEach((e) => { e.transform.y += h / 2; });
  return all;
}

// Szafka pod piekarnik (60 cm): korpus (bez półek i drzwi) + niska szuflada pod piekarnikiem; piekarnik jako dekor 'piekarnik'.
export function generateOvenCabinet(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides', undefined, true);
  const innerW = w - 2 * t;
  const drH = Math.max(60, p.drawerHeight || 115);
  const gap = 3;
  const rLen = 350;
  els.push({ id: store.newId(), type: 'drawer', name: tr('n.drawer'), width: w - 6, height: drH, depth: rLen, openingWidth: innerW, runner: p.runner || 'lm-rolkowa', runnerLength: rLen, dimsV: 2, connector: 'confirmat', frontThickness: t, boardThickness: 16, bottomThickness: 16, handle: true, materialId: matId, grain: 0, transform: { x: 0, y: -h / 2 + gap + drH / 2, z: d / 2, rx: 0, ry: 0, rz: 0 } });
  els.forEach((e) => { e.transform.y += h / 2; });
  return els;
}

// Szafa przesuwna: korpus + wnętrze (sekcje / półki / drążek / szuflady) + drzwi przesuwne (płaskie płyty na froncie).
// p.interior = ['hanging' | 'shelves' | 'mixed' | 'drawers', ...] — wnętrze dzielone na sekcje przegrodami.
// p.slopedTop = { low, high, side: 'left' | 'right' } — szafa pod skosem (poddasze): boki różnej wysokości, ścięty tył, skośny blat.
export function generateSlidingWardrobe(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, d = p.depth, t = p.thickness;
  const st = p.slopedTop && Number(p.slopedTop.high) - Number(p.slopedTop.low) > 1 ? p.slopedTop : null;
  const okSkos = !!st && Number(st.low) > 100 && Number(st.high) > 100 && Math.abs(Number(st.high) - Number(st.low)) > 1;
  const h = okSkos ? Math.max(Number(st.low), Number(st.high)) : p.height;
  const loH = okSkos ? Math.min(Number(st.low), Number(st.high)) : h;
  const lowLeft = !okSkos || st.side !== 'right';
  const fd = d + 40, fz = 20;
  const ebSide = { top: true, bottom: true, left: true, right: false };
  const ebFlat = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const ebShelf = { top: true, bottom: true, left: false, right: false };
  const doorCount = Math.max(2, p.doors || 2);
  const doorHFor = okSkos ? loH : h;
  const sdim = slidingDims({ width: w, height: doorHFor, depth: d, thickness: t, doors: doorCount, system: p.slideSystem || DEFAULT_SLIDING_SYSTEM });
  let els;
  if (!okSkos) {
    els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides', fd);
  } else {
    els = [];
    const hL = lowLeft ? loH : h, hR = lowLeft ? h : loH;
    const yb = -h / 2;
    els.push(tplPanel(tr('n.leftSide'), fd, hL, t, matId, -w / 2 + t / 2, yb + hL / 2, fz, 0, Math.PI / 2, 0, ebSide));
    els.push(tplPanel(tr('n.rightSide'), fd, hR, t, matId, w / 2 - t / 2, yb + hR / 2, fz, 0, Math.PI / 2, 0, ebSide));
    // tył — płyta ścięta pod kątem skosu
    const back = tplPanel(tr('n.back'), w - 2 * t, h, t, matId, 0, 0, -d / 2 + t / 2, 0, 0, 0, ebNone);
    back.cut = { left: lowLeft ? (h - loH) : 0, right: lowLeft ? 0 : (h - loH) };
    back.backBoard = true;
    els.push(back);
    els.push(tplPanel(tr('n.bottom'), w - 2 * t, fd, t, matId, 0, yb + t / 2, fz, -Math.PI / 2, 0, 0, ebFlat));
    // skośny wierzch
    const dl = h - loH;
    const Ltop = Math.hypot(w, dl);
    const ang = Math.atan2(dl, w) * (lowLeft ? -1 : 1);
    els.push(tplPanel(tr('n.top'), Ltop, fd, t, matId, 0, yb + (loH + h) / 2, fz, Math.PI / 2, ang, 0, ebFlat));
    // trójkątne wypełnienie frontu nad drzwiami (od wysokości drzwi do skosu)
    if (dl > 40) {
      // wypełnienie frontu od górnej krawędzi drzwi (z zapasem na prowadnicę) do skosu
      const tc = sdim.sys.topClear || 40;
      const Hf = dl + tc;
      const fill = tplPanel(tr('n.slopedFilling'), w, Hf, t, matId, 0, yb + loH - tc + Hf / 2, d / 2 + t / 2 - 4, 0, 0, 0, ebNone);
      fill.cut = { left: lowLeft ? dl : 0, right: lowLeft ? 0 : dl };
      els.push(fill);
    }
  }
  const innerW = w - 2 * t;
  const innerD = d - 2 * t;
  const innerH = h - 2 * t;
  const yBot = -h / 2 + t;
  const yTop = (okSkos ? (-h / 2 + loH) : (h / 2)) - t;
  const innerH2 = Math.max(50, yTop - yBot);
  const hangingRail = p.hangingRail !== false;
  const interiorDrawers = p.interiorDrawers || 0;
  const railZ = hangerRailZ(d, t);
  const gapD = 3;
  const addDrawers = (cx, dw, y0, zoneH, count, namePrefix) => {
    if (count <= 0 || zoneH < 60) return;
    const dh = (zoneH - (count + 1) * gapD) / count;
    const dd = innerD - 4;
    for (let i = 0; i < count; i++) {
      const y = y0 + gapD + dh / 2 + i * (dh + gapD);
      els.push({ id: store.newId(), type: 'drawer', name: tr('n.drawer') + ' ' + (namePrefix ? (namePrefix + '.') : '') + (i + 1), width: store.round(dw, 1), height: store.round(dh, 1), depth: dd, frontThickness: t, boardThickness: t, materialId: matId, grain: 0, transform: { x: cx, y, z: 0, rx: 0, ry: 0, rz: 0 } });
    }
  };
  const addShelfRow = (cx, sw, count, y0, height) => {
    if (count <= 0) return;
    for (let i = 0; i < count; i++) {
      const y = y0 + (i + 1) * (height / (count + 1));
      els.push(tplPanel(tr('n.shelf'), sw, innerD, t, matId, cx, y, 0, -Math.PI / 2, 0, 0, ebShelf));
    }
  };
  const secTypes = Array.isArray(p.interior) && p.interior.length ? p.interior.map((s) => String(s || 'hanging')) : null;

  if (secTypes) {
    // wnętrze sekcyjne: każda sekcja ma własny układ (wieszaki / półki / szuflady / mieszany)
    const n = secTypes.length;
    const secW = (innerW - (n - 1) * t) / n;
    let x0i = -innerW / 2;
    for (let i = 0; i < n; i++) {
      const cx = x0i + secW / 2;
      const type = secTypes[i];
      if (i < n - 1) {
        els.push(tplPanel(tr('n.partition'), innerD, innerH2, t, matId, x0i + secW + t / 2, yBot + innerH2 / 2, 0, 0, Math.PI / 2, 0, ebShelf));
      }
      const railW = Math.max(100, secW - 30);
      const railY = yTop - 70;
      if (type === 'hanging' || type === 'mixed') {
        if (hangingRail) {
          els.push(tplPanel(tr('n.hangingRail'), railW, 22, 22, matId, cx, railY, railZ, 0, 0, 0, ebNone));
          addWardrobeAccessories(els, Object.assign({}, p, { hangers: Math.max(1, Math.min(10, Math.round(railW / 150))) }), railW, d, t, h, matId, cx, railW, railY);
        }
      }
      if (type === 'mixed') {
        // drążek u góry + szuflady u dołu
        const dn = Math.max(1, Math.min(5, Number(p.interiorDrawerCount) || 3));
        const zone = Math.min(innerH2 * 0.5, dn * 180 + (dn + 1) * gapD + 30);
        addDrawers(cx, secW - 4, yBot, zone, dn, '');
        // półka nad szufladami
        els.push(tplPanel(tr('n.shelf'), secW - 4, innerD, t, matId, cx, yBot + zone + t / 2, 0, -Math.PI / 2, 0, 0, ebShelf));
      } else if (type === 'shelves') {
        const cnt = Math.max(1, Math.min(10, Number(p.interiorShelfCount) || 4));
        addShelfRow(cx, secW - 4, cnt, yBot, innerH2);
      } else if (type === 'drawers') {
        const dn = Math.max(1, Math.min(8, Number(p.interiorDrawerCount) || 4));
        addDrawers(cx, secW - 4, yBot, innerH2, dn, '');
      }
      x0i += secW + t;
    }
  } else {
    // dotychczasowe wnętrze: dolna połowa to szuflady wewnętrzne albo półki
    if (interiorDrawers > 0) {
      const dh = (innerH2 * 0.5 - (interiorDrawers + 1) * gapD) / interiorDrawers;
      addDrawers(0, innerW - 4, yBot, innerH2 * 0.5, interiorDrawers, '');
    } else {
      const shelfCount = p.shelfCount || 0;
      addShelfRow(0, innerW, shelfCount, yBot, innerH2 * 0.5);
    }
    // drążek na ubrania (górna część, bliżej środka głębokości) + wieszaki prostopadłe do drążka
    if (hangingRail) {
      els.push(tplPanel(tr('n.hangingRail'), innerW - 60, 22, 22, matId, 0, yTop - 70, railZ, 0, 0, 0, ebNone));
      addWardrobeAccessories(els, p, innerW, d, t, h, matId, 0, innerW, yTop - 70);
    }
  }

  // oświetlenie góra (listwa LED pod sufitem szafy)
  if (p.topLight) {
    els.push({ id: store.newId(), type: 'panel', name: tr('n.topLight'), width: innerW - 40, height: 30, thickness: 30, materialId: matId, grain: 0, light: true, edgeBanding: { top: false, bottom: false, left: false, right: false }, transform: { x: 0, y: yTop - 15, z: d / 2 - t - 80, rx: 0, ry: 0, rz: 0 } });
  }

  // drzwi przesuwne wg wybranego systemu (Sevroll DR FRAME LINE / DR / Drive, systemy Leroy Merlin)
  const yDoorLocal = (sdim.doorH / 2 + (sdim.sys.bottomClear || 0)) - h / 2;
  for (let i = 0; i < sdim.leafCount; i++) {
    const front = (i % 2 === 0);
    const x = -innerW / 2 + sdim.doorW / 2 + i * (sdim.doorW - sdim.overlap);
    const z = front ? sdim.zFront : sdim.zBack;
    const slideDir = front ? 1 : -1;
    els.push({ id: store.newId(), type: 'door', doorType: 'sliding', slideSystem: sdim.sys.id, name: tr('n.slidingDoor') + ' ' + (i + 1), width: store.round(sdim.doorW, 1), height: store.round(sdim.doorH, 1), thickness: t, materialId: matId, grain: 0, hingeCount: 0, slideDir, edgeBanding: { top: true, bottom: true, left: true, right: true }, transform: { x, y: yDoorLocal, z, rx: 0, ry: 0, rz: 0 } });
  }

  const conns = makeCornerConnections(p.connectionTop || 'confirmat', p.connectionBottom || 'confirmat', w, h, d, t, p.topOverlap || 'sides', okSkos);
  const all = els.concat(conns);
  // szafa pod skosem: płyty ścięte i skośny blat mają poprawne bryły, ale ich prostokątne obwiednie (AABB)
  // kolidowałyby w DRC/kolizjach — wyłączamy je z tych kontroli.
  if (okSkos) all.forEach((e) => { e.noCollide = true; });
  all.forEach((e) => { e.transform.y += h / 2; });
  return all;
}

// Witryna: korpus + półki + szklane drzwi (prześwitujące).
export function generateWitryna(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides');
  const innerW = w - 2 * t;
  const innerH = h - 2 * t;
  const innerD = d - 2 * t;
  const ebNone = { top: false, bottom: false, left: false, right: false };

  // półki
  const shelfCount = p.shelfCount || 4;
  for (let i = 0; i < shelfCount; i++) {
    const y = -h / 2 + t + (i + 1) * (innerH / (shelfCount + 1));
    els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, y, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: false, right: false }));
  }

  // szklane drzwi (przezroczyste)
  const dw = w - 6;
  const dh = h - 6;
  const z = d / 2 + t / 2;
  const half = (dw - 12) / 2;
  const glassDoor = (name, hx, side) => ({
    id: store.newId(), type: 'door', name, width: half, height: dh, thickness: t, materialId: 'm-glass4', grain: 0,
    hingeCount: hingeCountFor(dh, half), hingeSide: side, hingeModel: 'blum-clip', edgeBanding: ebNone,
    transform: { x: hx, y: 0, z, rx: 0, ry: 0, rz: 0 }
  });
  els.push(glassDoor(tr('n.doorLeft'), -half / 2 - 3, 'left'));
  els.push(glassDoor(tr('n.doorRight'), half / 2 + 3, 'right'));

  const conns = makeCornerConnections(p.connectionTop || 'confirmat', p.connectionBottom || 'confirmat', w, h, d, t, p.topOverlap || 'sides');
  const all = els.concat(conns);
  all.forEach((e) => { e.transform.y += h / 2; });
  return all;
}

// Biurko: blat + nogi/boki (+ opcjonalnie szafka podblatowa z szufladami) + wzmocnienia.
export function generateDesk(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const ebSide = { top: false, bottom: false, left: true, right: true };
  const els = [];
  const legH = h - t;
  const drawers = p.drawers || 0;
  const legXs = [];

  // blat
  els.push(tplPanel(tr('n.top'), w, d, t, matId, 0, h - t / 2, 0, Math.PI / 2, 0, 0, ebAll));

  if (drawers > 0) {
    // szafka podblatowa z szufladami (lewa część)
    const unitW = w * 0.42;
    const unitX = -w / 2 + unitW / 2;
    const ulx = unitX - unitW / 2 + t / 2;
    const urx = unitX + unitW / 2 - t / 2;
    els.push(tplPanel(tr('n.leftSide'), d, legH, t, matId, ulx, legH / 2, 0, 0, Math.PI / 2, 0, ebSide));
    els.push(tplPanel(tr('n.rightSide'), d, legH, t, matId, urx, legH / 2, 0, 0, Math.PI / 2, 0, ebSide));
    legXs.push(ulx, urx);
    els.push(tplPanel(tr('n.bottom'), unitW - 2 * t, d - 2 * t, t, matId, unitX, t / 2, 0, -Math.PI / 2, 0, 0, ebNone));
    // plecy szafki podblatowej (typ + sposób mocowania jak w korpusach)
    if ((p.backType || 'board') === 'mdf') {
      if (p.backMount === 'groove') {
        els.push(tplPanel(tr('n.backMDF'), unitW - 2 * t, legH - 2 * t, 3, 'm-mdf3', unitX, legH / 2, -d / 2 + 12, 0, 0, 0, ebNone));
      } else {
        els.push(tplPanel(tr('n.backMDF'), unitW, legH, 3, 'm-mdf3', unitX, legH / 2, -d / 2 - 1.5, 0, 0, 0, ebNone));
      }
    } else {
      els.push(tplPanel(tr('n.back'), unitW - 2 * t, legH, t, matId, unitX, legH / 2, -d / 2 + t / 2, 0, 0, 0, ebAll));
    }
    // łączniki dno–boki (po 2 na bok: przód + tył); typ z parametru (domyślnie konfirmaty)
    for (const [px, sx] of [[ulx, -1], [urx, 1]]) {
      const bt = p.connectionBottom || 'confirmat';
      for (const cz of [-(d / 2 - 60), d / 2 - 60]) {
        const c = store.newConnection(bt, { x: px, y: t / 2, z: cz });
        if (bt === 'eccentric') {
          const e = connectionEuler(new THREE.Vector3(-sx, 0, 0), new THREE.Vector3(0, 1, 0));
          c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
        } else {
          c.transform.ry = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        }
        els.push(c);
      }
    }
    const innerH = legH - 2 * t;
    const gap = 3;
    const dh = (innerH - (drawers + 1) * gap) / drawers; // +1: przerwa góra/dół (tolerancja frontów)
    const dd = d - 2 * t - 4;
    for (let i = 0; i < drawers; i++) {
      const y = t + gap + dh / 2 + i * (dh + gap);
      els.push({ id: store.newId(), type: 'drawer', name: tr('n.drawer') + ' ' + (i + 1), width: unitW - 2 * t - 4, height: dh, depth: dd, frontThickness: t, boardThickness: t, materialId: matId, grain: 0, transform: { x: unitX, y, z: d / 2 - dd / 2 - t, rx: 0, ry: 0, rz: 0 } });
    }
    // noga prawa
    const rlx = w / 2 - t / 2;
    els.push(tplPanel(tr('n.rightSide'), d, legH, t, matId, rlx, legH / 2, 0, 0, Math.PI / 2, 0, ebSide));
    legXs.push(rlx);
    // belka tylna (wzmocnienie z tyłu) — łączy szafkę podblatową z prawą nogą + łączenie bok
    const beamW = rlx - urx - t;
    els.push(tplPanel(tr('n.backRail'), beamW, 80, t, matId, (urx + rlx) / 2, legH - 40, -d / 2 + t / 2, 0, 0, 0, ebNone));
    const railType = p.connectionRail || 'confirmat';
    for (const [px, sx] of [[urx, -1], [rlx, 1]]) {
      const c = store.newConnection(railType, { x: px, y: legH - 40, z: -d / 2 + t / 2 });
      if (railType === 'eccentric') {
        const e = connectionEuler(new THREE.Vector3(-sx, 0, 0), new THREE.Vector3(0, 0, -1));
        c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
      } else {
        c.transform.ry = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
      els.push(c);
    }
  } else {
    const lx = -w / 2 + t / 2;
    const rx = w / 2 - t / 2;
    els.push(tplPanel(tr('n.leftSide'), d, legH, t, matId, lx, legH / 2, 0, 0, Math.PI / 2, 0, ebSide));
    els.push(tplPanel(tr('n.rightSide'), d, legH, t, matId, rx, legH / 2, 0, 0, Math.PI / 2, 0, ebSide));
    legXs.push(lx, rx);
  }

  // belka tylna (łączy nogi, wzmocnienie pod blatem) — dla prostego biurka + 2 konfirmaty z każdej strony (razem 4)
  if (drawers === 0) {
    els.push(tplPanel(tr('n.backRail'), w - 2 * t, 160, t, matId, 0, legH - 80, -d / 2 + t / 2, 0, 0, 0, ebNone));
    for (const sx of [-1, 1]) {
      const type = p.connectionRail || 'confirmat';
      // 2 konfirmaty na stronę: góra + dół belki
      for (const cy of [legH - 45, legH - 115]) {
        const c = store.newConnection(type, { x: sx * (w / 2 - t / 2), y: cy, z: -d / 2 + t / 2 });
        if (type === 'eccentric') {
          const e = connectionEuler(new THREE.Vector3(-sx, 0, 0), new THREE.Vector3(0, 0, -1));
          c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
        } else {
          c.transform.ry = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        }
        els.push(c);
      }
    }
  }

  // łączniki blat–pionowe panele (po 2 na panel: przód + tył); typ z parametru (domyślnie mimośrody)
  for (const lx of legXs) {
    const sxLeg = Math.sign(lx) || -1;
    for (const cz of [-(d / 2 - 60), d / 2 - 60]) {
      const typ = p.connectionTop || 'eccentric';
      if (typ === 'eccentric') {
        // tarcza w pionowym panelu od wewnętrznej strony, trzpień w blat od spodu
        const c = store.newConnection(typ, { x: lx - sxLeg * (t / 2 - 5), y: h - t + 2, z: cz });
        const e = connectionEuler(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-sxLeg, 0, 0));
        c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
        els.push(c);
      } else {
        const c = store.newConnection(typ, { x: lx, y: h - 20, z: cz });
        c.transform.rx = -Math.PI / 2;
        els.push(c);
      }
    }
  }

  return els;
}

// Łóżko: materac + zagłówek + podnóżek.
export function generateBed(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const els = [];
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const matIdOf = (id) => (store.state.materials.find((m) => m.id === id) ? id : matId);
  const fMat = matIdOf('m-fabric-beige');
  const fDuv = matIdOf('m-fabric-grey');
  const fPil = matIdOf('m-fabric-beige');
  const legH = 120;
  // zagłówek (za materacem; tapicerowany panel oparcia łóżka)
  els.push(tplPanel(tr('n.headboard'), w, h, t, matId, 0, h / 2, -d / 2 + t / 2, 0, 0, 0, ebAll));
  // nogi ramy
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    els.push(tplPanel(tr('n.bedLeg'), 90, legH, 90, matId, sx * (w / 2 - 80), legH / 2, sz * (d / 2 - t - 50), 0, 0, 0, ebAll));
  }
  // boki ramy (wzdłuż głębokości) + podnóżek
  const railH = 260;
  els.push(tplPanel(tr('n.bedSide'), d - 2 * t, railH, t, matId, -(w / 2 - t / 2), legH + railH / 2, 0, 0, Math.PI / 2, 0, ebAll));
  els.push(tplPanel(tr('n.bedSide'), d - 2 * t, railH, t, matId, (w / 2 - t / 2), legH + railH / 2, 0, 0, Math.PI / 2, 0, ebAll));
  els.push(tplPanel(tr('n.footboard'), w, 300, t, matId, 0, legH + 150, d / 2 - t / 2, 0, 0, 0, ebAll));
  // stelaż elastyczny (lamy) — 11 lamel nośnych między bokami ramy
  const slatW = w - 2 * t - 60;
  const slatCount = 11;
  const zHead = -d / 2 + t + 60;
  const zFoot = d / 2 - t - 60;
  const liftUp = p.liftUp !== false; // stelaż podnoszony (lift-up) z zawiasem przy zagłówku
  const liftTag = (el) => { if (liftUp) { el.liftPart = true; el.liftHinge = { y: legH + railH + 8, z: zHead }; } return el; };
  // dno skrzyni (schowek pod podnoszonym stelażem)
  const baseEl = tplPanel(tr('n.storageBase'), w - 2 * t - 20, zFoot - zHead - 40, 18, matId, 0, legH + 9, (zHead + zFoot) / 2, -Math.PI / 2, 0, 0, ebNone);
  baseEl.edgeBanding = null;
  els.push(baseEl);
  for (let i = 0; i < slatCount; i++) {
    const z = zHead + (i * (zFoot - zHead)) / (slatCount - 1);
    els.push(liftTag(tplPanel(tr('n.slat'), slatW, 70, 16, matId, 0, legH + railH + 8, z, -Math.PI / 2, 0, 0, ebAll)));
  }
  const slatTop = legH + railH + 16;
  // materac (200 mm)
  const mw = w - 120;
  const ml = d - 440;
  const mz = zHead + 30 + ml / 2;
  const mEl = liftTag(tplPanel(tr('n.mattress'), mw, ml, 200, fMat, 0, slatTop + 100, mz, -Math.PI / 2, 0, 0, ebNone));
  mEl.edgeBanding = null;
  els.push(mEl);
  const mTop = slatTop + 200;
  // kołdra (wierzchnia warstwa, od połowy łóżka do stopy)
  const dLen = ml * 0.72;
  const dz = zHead + 30 + ml - dLen / 2 - 10;
  const dEl = liftTag(tplPanel(tr('n.duvet'), mw + 40, dLen, 70, fDuv, 0, mTop + 35, dz, -Math.PI / 2, 0, 0, ebNone));
  dEl.edgeBanding = null;
  els.push(dEl);
  // 2 poduszki przy zagłówku
  const pw = (mw - 80) / 2;
  for (const sx of [-1, 1]) {
    const pEl = liftTag(tplPanel(tr('n.pillow'), pw, 380, 130, fPil, sx * (pw / 2 + 20), mTop + 65, zHead + 240, -Math.PI / 2, 0, 0, ebNone));
    pEl.edgeBanding = null;
    els.push(pEl);
  }
  return els;
}

// Stół: blat + 4 nogi.
export function generateTable(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const els = [];
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  // blat
  els.push(tplPanel(tr('n.top'), w, d, t, matId, 0, h - t / 2, 0, Math.PI / 2, 0, 0, ebAll));
  // 4 nogi
  const lx = w / 2 - 60, lz = d / 2 - 60;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      els.push(tplPanel(tr('n.leg'), 60, h - t, 60, matId, sx * lx, (h - t) / 2, sz * lz, 0, 0, 0, ebAll));
    }
  }
  return els;
}

// Krzesło (dekoracja): siedzisko + oparcie + 4 nogi.
export function generateChair(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const seatH = Math.round(h * 0.5);
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const els = [];
  els.push(tplPanel(tr('n.seat'), w, d - 2 * t, t, matId, 0, seatH, 0, -Math.PI / 2, 0, 0, ebAll));
  els.push(tplPanel(tr('n.backrest'), w, h - seatH, t, matId, 0, seatH + (h - seatH) / 2, -d / 2 + t / 2, 0, 0, 0, ebAll));
  const legH = seatH - t / 2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    els.push(tplPanel(tr('n.leg'), 40, legH, 40, matId, sx * (w / 2 - 30), legH / 2, sz * (d / 2 - 30), 0, 0, 0, ebAll));
  }
  return els;
}

// Kwiatek (dekoracja): model GLB (public/models/kwiatek.glb) zamiast prostych brył.
export function generateFlower(p) {
  const els = [];
  els.push({ id: store.newId(), type: 'model', model: 'kwiatek.glb', name: tr('n.flower'), materialId: p.materialId || store.state.materials[0].id, width: 180, height: 450, depth: 180, grain: 0, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } });
  return els;
}

// Szafka do przedpokoju (hall unit): na dole szafka na buty (drzwi), wyżej otwarte siedzisko z poduszką,
// w otwartej wnęce drążek z wieszakami na ubrania, u góry zamykana szafka (drzwi).
export function generateHallwayUnit(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const shoeH = Math.min(h * 0.45, p.shoeHeight || 450); // wysokość szafki na buty (siedzisko na niej)
  const topH = Math.min(h * 0.5, p.topHeight || 520);    // wysokość górnej zamykanej szafki
  const els = boxCabinet(w, h, d, t, matId, p.backType, p.backMount, p.topOverlap);
  const innerW = w - 2 * t;
  const innerD = d - 2 * t;
  const ebFlat = { top: true, bottom: true, left: false, right: false };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const yb = -h / 2;
  // blat siedziska (na szafce na buty) — na nim da się usiąść
  els.push(tplPanel(tr('n.seat'), innerW, innerD, t, matId, 0, yb + shoeH + t / 2, 0, -Math.PI / 2, 0, 0, ebFlat));
  // poduszka siedziska
  els.push(tplPanel(tr('n.cushion'), innerW - 40, innerD - 40, 50, matId, 0, yb + shoeH + t + 25, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: true, right: true }));
  // półka pod górną szafką (dolna płyta wnęki z wieszakami)
  const topBottom = h / 2 - topH;
  els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, topBottom - t / 2, 0, -Math.PI / 2, 0, 0, ebFlat));
  // drzwiczki szafki na buty (na dole)
  const shoeDoors = generateDoors(w, h, d, t, matId, p.doors || 2, p.doorMount || 'external', p.doorOpenDir || 'left', shoeH - 6, yb + shoeH / 2);
  // drzwiczki górnej szafki
  const topDoors = topH > 200 ? generateDoors(w, h, d, t, matId, p.topDoors || 2, p.doorMount || 'external', p.doorOpenDir || 'left', topH - 6, h / 2 - topH / 2) : [];
  // drążek na ubrania w otwartej wnęce + wieszaki (prostopadłe do drążka)
  const railY = topBottom - t - 70;
  els.push(tplPanel(tr('n.hangingRail'), innerW - 60, 22, 22, matId, 0, railY, hangerRailZ(d, t), 0, 0, 0, ebNone));
  addWardrobeAccessories(els, p, innerW, d, t, h, matId, 0, innerW, railY);
  const conns = makeCornerConnections(p.connectionTop || 'confirmat', p.connectionBottom || 'confirmat', w, h, d, t, p.topOverlap);
  const all = els.concat(shoeDoors).concat(topDoors).concat(conns);
  all.forEach((e) => { e.transform.y += h / 2; });
  return all;
}

// Półka wisząca: pozioma płyta + 2 wsporniki montowane do ściany.
export function generateWallShelf(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const bracketH = 200, bracketT = 30;
  const els = [];
  // płyta półki (pozioma), na wysokości h
  els.push(tplPanel(tr('n.shelf'), w, d, t, matId, 0, h, 0, -Math.PI / 2, 0, 0, ebAll));
  // 2 wsporniki pod półką, przy tylnej krawędzi (do ściany)
  const bracketY = h - t / 2 - bracketH / 2;
  for (const sx of [-1, 1]) {
    els.push(tplPanel(tr('n.bracket'), bracketT, bracketH, d - 40, matId, sx * (w / 4), bracketY, -20, 0, 0, 0, ebNone));
  }
  return els;
}

// Rotacja (Euler XYZ) ustawiająca lokalne +Z wzdłuż boltDir i lokalne +X wzdłuż camDir (prostopadle).
function connectionEuler(boltDir, camDir) {
  const z = boltDir.clone().normalize();
  const x = camDir.clone().normalize();
  const y = new THREE.Vector3().crossVectors(z, x).normalize();
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  // mimośród po właściwej stronie: całość obrócona o 180° wokół osi Y
  q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
  return new THREE.Euler().setFromQuaternion(q, 'XYZ');
}

function makeCornerConnections(connTop, connBottom, w, h, d, t, topOverlap, noTop) {
  const conns = [];
  const zoff = d / 2 - 60;
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  corners.forEach((pair) => {
    const sx = pair[0], sy = pair[1];
    if (noTop && sy > 0) return; // brak wierzchu — blat kładziony na korpusie
    const type = sy > 0 ? connTop : connBottom;
    [-1, 1].forEach((sz) => {
      let c;
      if (type === 'eccentric') {
        // mimośród: tarcza w boku (przy wewnętrznej stronie), śruba w płytę poziomą (wierzch/dno)
        // przy wierzchu nachodzącym (topOverlap='top') tarcza w środku kieszeni boku; przy 'sides' bliżej krawędzi
        const eccX = topOverlap === 'top' ? sx * (w / 2 - t + 5) : sx * (w / 2 - t - 1);
        c = store.newConnection(type, { x: eccX, y: sy * (h / 2 - t + 2), z: sz * zoff });
        const boltDir = new THREE.Vector3(0, sy, 0);
        const camDir = new THREE.Vector3(-sx, 0, 0);
        const e = connectionEuler(boltDir, camDir);
        c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
      } else if (topOverlap === 'top') {
        c = store.newConnection(type, { x: sx * (w / 2 - t / 2), y: sy * (h / 2 - 20), z: sz * zoff });
        // konfirmat: łeb na zewnątrz (lico na powierzchni płyty)
        c.transform.rx = sy > 0 ? -Math.PI / 2 : Math.PI / 2;
      } else {
        c = store.newConnection(type, { x: sx * (w / 2 - 20), y: sy * (h / 2 - t / 2), z: sz * zoff });
        // konfirmat: łeb na zewnątrz
        c.transform.ry = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
      conns.push(c);
    });
  });
  return conns;
}

// Szablony budowane przez generateAssemblyPanels (obsługują drawersBottom).
const DRAWERS_BOTTOM_KINDS = ['szafka', 'szafka-pod-zlew', 'szafa', 'regal', 'komoda', 'komoda-d', 'komoda-mix', 'rtv', 'nocna', 'szafka-wiszaca', 'slupek', 'szafka-kuchenna', 'szuflady-kuchnia'];
export function supportsDrawersBottom(kind) { return DRAWERS_BOTTOM_KINDS.indexOf(kind) >= 0; }

export function generateAssemblyPanels(kind, p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const els = boxCabinet(w, h, d, t, matId, p.backType, p.backMount, p.topOverlap, undefined, p.noTop);
  const innerW = w - 2 * t;
  const innerD = d - 2 * t;
  const innerH = h - 2 * t;
  const drawerCount = p.drawers || 0;
  const doorCount = p.doors || 0;
  const shelfCount = p.shelfCount || 0;
  const mix = drawerCount > 0 && doorCount > 0;
  // Szuflady u góry, drzwi na dole (standardowa szafka kuchenna / komoda)
  // albo odwrotnie: drawersBottom — szuflady u dołu, drzwi u góry (szafa z szufladami, słupki kuchenne).
  const drawersBottom = !!p.drawersBottom && mix;
  const drawerZone = mix
    ? (drawersBottom ? Math.min(h * 0.5, p.drawerZoneH || (drawerCount * 250 + (drawerCount + 1) * 3 + 24)) : h * 0.4)
    : (p.topOverlap === 'top' ? h - t : h); // przy wierzchu nakładanym szuflady zaczynają się pod nim (bez kolizji)
  const doorZone = mix ? h - drawerZone : h;
  const doorZoneBottom = drawersBottom ? (-h / 2 + drawerZone) : (-h / 2);
  if (shelfCount > 0) {
    const usable = doorZone;
    const yBottom = doorZoneBottom + t;
    for (let i = 0; i < shelfCount; i++) {
      const y = yBottom + (i + 1) * (usable / (shelfCount + 1));
      els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, y, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: false, right: false }));
    }
  }
  if (mix) {
    // półka działowa na styku szuflad i drzwi
    const divY = drawersBottom ? (-h / 2 + drawerZone + t / 2) : (-h / 2 + doorZone - t / 2);
    els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, divY, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: false, right: false }));
  }
  const drawers = [];
  if (drawerCount > 0) {
    const gap = 3;
    const drawerThickness = p.drawerThickness || 16;
    const runnerSys = drawerSystemFor({ runner: p.runner || DEFAULT_DRAWER_SYSTEM });
    const maxBoxDepth = Math.max(50, innerD - 4);
    const rLen = pickRunnerLength(runnerSys, maxBoxDepth);
    const boxDepth = Math.max(50, Math.min(rLen, innerD));
    // fronty szuflad zewnętrzne (nakładane) — jak drzwi: szerokość modułu − 6 mm
    const frontW = w - 6;
    const dh = (drawerZone - (drawerCount + 1) * gap) / drawerCount; // wysokość frontu (3 mm przerwy)
    for (let i = 0; i < drawerCount; i++) {
      // szuflady od góry w dół
      const topBase = h / 2 - (!mix && p.topOverlap === 'top' ? t : 0);
      const y = drawersBottom ? (-h / 2 + gap + dh / 2 + i * (dh + gap)) : (topBase - gap - dh / 2 - i * (dh + gap));
      drawers.push({
        id: store.newId(), type: 'drawer', name: tr('n.drawer') + ' ' + (i + 1),
        width: frontW, height: dh, depth: boxDepth,
        openingWidth: innerW, runner: runnerSys.id, runnerLength: boxDepth, dimsV: 2, connector: (p.drawerConnector || 'confirmat'),
        frontThickness: t, boardThickness: drawerThickness, bottomThickness: runnerSys.bottomThickness || 16,
        materialId: matId, grain: 0, transform: { x: 0, y, z: d / 2, rx: 0, ry: 0, rz: 0 }
      });
    }
  }
  // szafa (nie przesuwna): drążek na ubrania + wieszaki w górnej części
  if (kind === 'szafa' && p.hangingRail !== false) {
    els.push(tplPanel(tr('n.hangingRail'), innerW - 60, 22, 22, matId, 0, h / 2 - t - 70, hangerRailZ(d, t), 0, 0, 0, { top: false, bottom: false, left: false, right: false }));
    addWardrobeAccessories(els, p, innerW, d, t, h, matId);
  }
  let doors;
  if (mix) {
    const yc = doorZoneBottom + doorZone / 2;
    doors = generateDoors(w, h, d, t, matId, doorCount, p.doorMount || 'external', p.doorOpenDir || 'left', doorZone, yc);
  } else {
    doors = generateDoors(w, h, d, t, matId, doorCount, p.doorMount || 'external', p.doorOpenDir || 'left');
  }
  const conns = makeCornerConnections(p.connectionTop || 'confirmat', p.connectionBottom || 'confirmat', w, h, d, t, p.topOverlap, p.noTop);
  const all = els.concat(doors).concat(drawers).concat(conns);
  all.forEach((e) => { e.transform.y += h / 2; });
  return all;
}

// Obraca cały zestaw o ry stopni wokół osi Y (poprawnie — kwaternionowo, nie dodaje do ry).
export function rotateElements(els, ryDeg) {
  const rad = (ryDeg * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const yRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -rad);
  els.forEach((e) => {
    const cx = e.transform.x, cz = e.transform.z;
    e.transform.x = cx * cos - cz * sin;
    e.transform.z = cx * sin + cz * cos;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(e.transform.rx || 0, e.transform.ry || 0, e.transform.rz || 0, 'XYZ'));
    q.premultiply(yRot);
    const ne = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    e.transform.rx = ne.x; e.transform.ry = ne.y; e.transform.rz = ne.z;
  });
}

function elementHalfX(e) {
  const ry = Math.abs(((e.transform && e.transform.ry) || 0) % (Math.PI * 2));
  if (Math.abs(ry - Math.PI / 2) < 0.01 || Math.abs(ry - (3 * Math.PI) / 2) < 0.01) {
    return (e.thickness || 0) / 2;
  }
  return (e.width || 0) / 2;
}

function computeSpawnX() {
  let maxX = 0;
  store.state.elements.forEach((e) => {
    if (!e.transform) return;
    const x = (e.transform.x || 0) + Math.max(elementHalfX(e), 0);
    if (x > maxX) maxX = x;
  });
  return maxX;
}

export function applyTemplate(kind, overrides) {
  store.pushUndo();
  const tpl = getTemplate(kind);
  if (!tpl) return;
  const params = Object.assign({}, tpl.defaults, overrides || {});
  const els = generateFor(kind, params);
  const gid = store.newId('g');
  const spawnX = computeSpawnX() + (tpl.defaults.width || 300) / 2 + 150;
  els.forEach((e) => {
    e.groupId = gid;
    e.transform.x += spawnX;
  });
  const label = tpl.label();
  if (!store.state.name || store.state.name === 'Nowy projekt') store.state.name = label;
  store.state.elements = store.state.elements.concat(els);
  store.state.groups.push({ id: gid, name: label, memberIds: els.map((e) => e.id), assembly: { kind, params, origin: { x: spawnX, y: 0, z: 0 } } });
  if (kind === 'szafka') {
    const ex = store.state.hardware.find((h) => h.type === 'suspension');
    if (ex) ex.count += 1;
    else store.state.hardware.push({ id: store.newId('h'), type: 'suspension', count: 1 });
  }
  store.setSelectedId(null);
  store.setMultiSelect([]);
  store.hooks.afterStateChange();
}

// Kreator wyposażenia korpusu: dodaje półkę / szufladę / drzwi / przegrodę do zaznaczonego zestawu.
// Najpierw próbuje zmienić parametry zestawu (zachowując charakter parametryczny),
// a gdy szablon nie ma takiego parametru — dodaje element ręcznie wewnątrz korpusu.
function assemblyInnerBox(groupId) {
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  let any = false;
  store.state.elements.forEach((e) => {
    if (e.groupId !== groupId) return;
    if (['panel', 'door', 'drawer', 'frame'].indexOf(e.type) < 0) return;
    const g = elementGroups.get(e.id);
    if (!g) return;
    g.updateMatrixWorld(true);
    tmp.setFromObject(g);
    if (tmp.isEmpty()) return;
    box.union(tmp);
    any = true;
  });
  return any ? box : null;
}

export function arrangementAdd(groupId, what) {
  const grp = store.getGroup(groupId);
  if (!grp) return false;
  const kind = grp.assembly && grp.assembly.kind;
  const params = (grp.assembly && grp.assembly.params) || {};
  const def = kind && PARAM_DEFS[kind] ? PARAM_DEFS[kind].params : {};
  if (grp.assembly && what === 'shelf' && def.shelfCount !== undefined) {
    updateAssemblyParams(groupId, { shelfCount: (params.shelfCount || 0) + 1 });
    return true;
  }
  if (grp.assembly && (what === 'drawer' || what === 'drawers') && def.drawers !== undefined) {
    updateAssemblyParams(groupId, { drawers: (params.drawers || 0) + 1 });
    return true;
  }
  if (grp.assembly && what === 'door' && def.doors !== undefined && kind !== 'regal') {
    const slide = kind === 'szafa-przesuwna';
    const maxD = slide ? 4 : 2;
    const cur = params.doors || 0;
    const next = cur >= maxD ? (slide ? 2 : 0) : cur + 1;
    updateAssemblyParams(groupId, { doors: next });
    return true;
  }
  const box = assemblyInnerBox(groupId);
  if (!box) return false;
  if (['shelf', 'divider', 'drawer', 'drawers'].indexOf(what) < 0) return false;
  const t = params.thickness || 18;
  const innerW = Math.max(20, (box.max.x - box.min.x) - 2 * t);
  const innerH = Math.max(20, (box.max.y - box.min.y) - 2 * t);
  const innerD = Math.max(20, (box.max.z - box.min.z) - 2 * t);
  const c = box.getCenter(new THREE.Vector3());
  const matId = params.materialId || (store.state.materials[0] && store.state.materials[0].id);
  store.pushUndo();
  if (what === 'shelf') {
    const el = store.newPanel({ name: tr('n.shelf'), width: store.round(innerW, 1), height: store.round(innerD, 1), thickness: t, materialId: matId, edgeBanding: { top: true, bottom: true, left: false, right: false } });
    el.transform = { x: store.round(c.x, 1), y: store.round(c.y, 1), z: store.round(c.z, 1), rx: -Math.PI / 2, ry: 0, rz: 0 };
    el.groupId = groupId;
    store.state.elements.push(el);
    if (grp.memberIds) grp.memberIds.push(el.id);
    setSelected(el.id);
    store.hooks.afterStateChange();
    return true;
  }
  if (what === 'divider') {
    const el = store.newPanel({ name: 'Przegroda', width: store.round(innerD, 1), height: store.round(innerH, 1), thickness: t, materialId: matId, edgeBanding: { top: true, bottom: true, left: false, right: false } });
    el.transform = { x: store.round(c.x, 1), y: store.round(c.y, 1), z: store.round(c.z, 1), rx: 0, ry: Math.PI / 2, rz: 0 };
    el.groupId = groupId;
    store.state.elements.push(el);
    if (grp.memberIds) grp.memberIds.push(el.id);
    setSelected(el.id);
    store.hooks.afterStateChange();
    return true;
  }
  if (what === 'drawer' || what === 'drawers') {
    const dh = Math.min(180, innerH * 0.25);
    const dd = Math.max(50, innerD - 4);
    const el = store.newDrawer({ name: tr('n.drawer'), width: store.round(innerW - 4, 1), height: store.round(dh, 1), depth: store.round(dd, 1), frontThickness: t, boardThickness: t, materialId: matId });
    el.transform = { x: store.round(c.x, 1), y: store.round(box.min.y + t + 3 + dh / 2, 1), z: store.round(box.max.z - t - dd / 2, 1), rx: 0, ry: 0, rz: 0 };
    el.groupId = groupId;
    store.state.elements.push(el);
    if (grp.memberIds) grp.memberIds.push(el.id);
    setSelected(el.id);
    store.hooks.afterStateChange();
    return true;
  }
  return false;
}

export function rotateAssembly(groupId) {
  const grp = store.getGroup(groupId);
  if (!grp || !grp.assembly) return;
  grp.assembly.rotation = ((grp.assembly.rotation || 0) + 90) % 360;
  updateAssemblyParams(groupId, {});
}

export function rotateGroup(groupId, axis) {
  const members = store.state.elements.filter((e) => e.groupId === groupId);
  if (!members.length) return false;
  store.pushUndo();
  let cx = 0, cy = 0, cz = 0;
  members.forEach((m) => { cx += m.transform.x; cy += m.transform.y; cz += m.transform.z; });
  cx /= members.length; cy /= members.length; cz /= members.length;
  const rad = Math.PI / 2;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  members.forEach((m) => {
    const t = m.transform;
    if (axis === 'x') {
      const dy = t.y - cy, dz = t.z - cz;
      t.y = cy + dy * cos - dz * sin;
      t.z = cz + dy * sin + dz * cos;
      t.rx = ((t.rx || 0) + rad) % (Math.PI * 2);
    } else if (axis === 'z') {
      const dx = t.x - cx, dy = t.y - cy;
      t.x = cx + dx * cos - dy * sin;
      t.y = cy + dx * sin + dy * cos;
      t.rz = ((t.rz || 0) + rad) % (Math.PI * 2);
    } else {
      const dx = t.x - cx, dz = t.z - cz;
      t.x = cx + dx * cos - dz * sin;
      t.z = cz + dx * sin + dz * cos;
      t.ry = ((t.ry || 0) + rad) % (Math.PI * 2);
    }
  });
  store.hooks.afterStateChange();
  return true;
}

export function updateAssemblyParams(groupId, newParams) {
  const grp = store.getGroup(groupId);
  if (!grp || !grp.assembly) return;
  store.pushUndo();
  const kind = grp.assembly.kind;
  const params = Object.assign({}, grp.assembly.params, newParams);
  const origin = grp.assembly.origin || { x: 0, y: 0, z: 0 };
  const doorStates = store.state.elements.filter((e) => e.groupId === groupId && e.type === 'door').map((d) => d.open || 0);
  const drawerStates = store.state.elements.filter((e) => e.groupId === groupId && e.type === 'drawer').map((d) => d.open || 0);
  store.state.elements = store.state.elements.filter((e) => e.groupId !== groupId);
  const els = generateFor(kind, params);
  const rot = grp.assembly.rotation || 0;
  if (rot) rotateElements(els, rot);
  let di = 0;
  let ddi = 0;
  els.forEach((e) => {
    e.groupId = groupId;
    e.transform.x += origin.x;
    e.transform.y += origin.y;
    e.transform.z += origin.z;
    if (e.type === 'door' && di < doorStates.length) { const st = doorStates[di++]; e.open = st; e._open = st; }
    if (e.type === 'drawer' && ddi < drawerStates.length) { const st = drawerStates[ddi++]; e.open = st; e._open = st; }
  });
  store.state.elements = store.state.elements.concat(els);
  grp.memberIds = els.map((e) => e.id);
  grp.assembly.params = params;
  store.setSelectedId(els[0].id);
  store.setMultiSelect([]);
  store.hooks.afterStateChange();
}
