import * as THREE from 'three';
import * as store from './store.js';
import { setSelected, elementGroups } from './scene.js';
import { t as tr } from './i18n.js';
import * as tplSzafka from './templates/szafka.js';
import * as tplSzafa from './templates/szafa.js';
import * as tplRegal from './templates/regal.js';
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
    els.push(tplPanel(tr('n.back'), innerW, innerH, t, matId, 0, 0, -d / 2 + t / 2, 0, 0, 0, ebAll));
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

export const TEMPLATES = [tplSzafka, tplSzafa, tplRegal, tplKomoda, tplKomodaD, tplKomodaMix, tplRtv, tplNocna, tplSzafkaWiszaca, tplWitryna, tplSlupek, tplSzafaPrzesuwna, tplBiurko, tplBiurkoSz, tplLozko, tplStol, tplKrzeslo, tplPolkaWiszaca, tplSzafkaKuchenna, tplSzufladyKuchnia, tplBlat, tplLamele, tplSzafkaPrzedpokoj, tplSzafkaCargo];

// Kategorie szablonów w oknie wyboru (kolejność ma znaczenie).
export const TEMPLATE_CATEGORIES = [
  { key: 'kitchen', kinds: ['szafka-kuchenna', 'szuflady-kuchnia', 'blat', 'szafka-cargo'] },
  { key: 'case', kinds: ['szafka', 'szafka-wiszaca', 'szafka-przedpokoj', 'komoda', 'komoda-d', 'komoda-mix', 'nocna', 'rtv'] },
  { key: 'wardrobe', kinds: ['szafa', 'szafa-przesuwna', 'witryna'] },
  { key: 'shelves', kinds: ['regal', 'polka-wiszaca', 'slupek'] },
  { key: 'desk', kinds: ['biurko', 'biurko-sz', 'stol'] },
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
  const tpl = getTemplate(kind);
  const gen = (tpl && tpl.generate) || generateAssemblyPanels;
  return gen(kind, params);
}

// Szafa przesuwna: korpus + półki + drążek + drzwi przesuwne (płaskie płyty na froncie).
export function generateSlidingWardrobe(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides', d + 40);
  const innerW = w - 2 * t;
  const innerD = d - 2 * t;
  const innerH = h - 2 * t;
  const doorCount = Math.max(2, p.doors || 2);
  const hangingRail = p.hangingRail !== false;
  const interiorDrawers = p.interiorDrawers || 0;

  // dolna połowa: szuflady wewnętrzne albo półki
  if (interiorDrawers > 0) {
    const gap = 3;
    const dh = (innerH * 0.5 - (interiorDrawers + 1) * gap) / interiorDrawers;
    const dd = innerD - 4;
    const dw = innerW - 4;
    for (let i = 0; i < interiorDrawers; i++) {
      const y = -h / 2 + t + gap + dh / 2 + i * (dh + gap);
      els.push({ id: store.newId(), type: 'drawer', name: tr('n.drawer') + ' ' + (i + 1), width: dw, height: dh, depth: dd, frontThickness: t, boardThickness: t, materialId: matId, grain: 0, transform: { x: 0, y, z: 0, rx: 0, ry: 0, rz: 0 } });
    }
  } else {
    const shelfCount = p.shelfCount || 0;
    if (shelfCount > 0) {
      for (let i = 0; i < shelfCount; i++) {
        const y = -h / 2 + t + (i + 1) * ((innerH * 0.5) / (shelfCount + 1));
        els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, y, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: false, right: false }));
      }
    }
  }

  // drążek na ubrania (górna część, bliżej frontu)
  if (hangingRail) {
    els.push(tplPanel(tr('n.hangingRail'), innerW - 60, 22, 22, matId, 0, h / 2 - t - 70, d / 2 - t - 120, 0, 0, 0, { top: false, bottom: false, left: false, right: false }));
  }

  // oświetlenie góra (listwa LED pod sufitem szafy)
  if (p.topLight) {
    els.push({ id: store.newId(), type: 'panel', name: tr('n.topLight'), width: innerW - 40, height: 30, thickness: 30, materialId: matId, grain: 0, light: true, edgeBanding: { top: false, bottom: false, left: false, right: false }, transform: { x: 0, y: h / 2 - t - 15, z: d / 2 - t - 80, rx: 0, ry: 0, rz: 0 } });
  }

  // drzwi przesuwne: dwa tory (przód/tył), zachodzące na siebie; w szerokości wewnętrznej (między bokami)
  const doorH = h - 2 * t - 6;
  const overlap = 80;
  const doorW = (innerW + overlap * (doorCount - 1)) / doorCount;
  const zFront = d / 2 + t * 1.5;
  const zBack = d / 2 + t * 0.5;
  for (let i = 0; i < doorCount; i++) {
    const x = -innerW / 2 + doorW / 2 + i * (doorW - overlap);
    const z = (i % 2 === 0) ? zFront : zBack;
    const slideDir = (i % 2 === 0) ? 1 : -1;
    els.push({ id: store.newId(), type: 'door', doorType: 'sliding', name: tr('n.slidingDoor') + ' ' + (i + 1), width: doorW, height: doorH, thickness: t, materialId: matId, grain: 0, hingeCount: 0, slideDir, edgeBanding: { top: true, bottom: true, left: true, right: true }, transform: { x, y: 0, z, rx: 0, ry: 0, rz: 0 } });
  }

  const conns = makeCornerConnections(p.connectionTop || 'confirmat', p.connectionBottom || 'confirmat', w, h, d, t, p.topOverlap || 'sides');
  const all = els.concat(conns);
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
  const mw = w - 120;
  const ml = d - 400;
  // materac
  els.push(tplPanel(tr('n.mattress'), mw, ml, 200, matId, 0, 280, 0, -Math.PI / 2, 0, 0, ebNone));
  // zagłówek (za materacem)
  els.push(tplPanel(tr('n.headboard'), w, h, t, matId, 0, h / 2, -d / 2 + t / 2, 0, 0, 0, ebAll));
  // podnóżek
  els.push(tplPanel(tr('n.footboard'), w, Math.round(h * 0.5), t, matId, 0, Math.round(h * 0.25), d / 2 - t / 2, 0, 0, 0, ebAll));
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

// Szafka do przedpokoju: na dole szafka na buty, pośrodku siedzisko, u góry szafka z wieszakami.
export function generateHallwayUnit(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const shoeH = p.shoeHeight || 450;
  const seatH = p.seatHeight || 420;
  const els = boxCabinet(w, h, d, t, matId, p.backType, p.backMount, p.topOverlap);
  const innerW = w - 2 * t;
  const innerD = d - 2 * t;
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebFlat = { top: true, bottom: true, left: false, right: false };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  // półka oddzielająca szafkę na buty od siedziska
  els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, -h / 2 + shoeH, 0, -Math.PI / 2, 0, 0, ebFlat));
  // siedzisko (blat + poduszka) na wysokości shoeH..shoeH+seatH
  const seatY = -h / 2 + shoeH + seatH / 2;
  els.push(tplPanel(tr('n.seat'), innerW, innerD, t, matId, 0, seatY, 0, -Math.PI / 2, 0, 0, ebFlat));
  els.push(tplPanel(tr('n.cushion'), innerW - 40, innerD - 40, 50, matId, 0, seatY + t / 2 + 25, 0, -Math.PI / 2, 0, 0, ebAll));
  // drzwiczki szafki na buty (na dole)
  const shoeDoors = generateDoors(w, h, d, t, matId, p.doors || 2, p.doorMount || 'external', p.doorOpenDir || 'left', shoeH - 6, -h / 2 + shoeH / 2);
  // drzwiczki górnej szafki
  const topH = h - shoeH - seatH;
  const topDoors = topH > 200 ? generateDoors(w, h, d, t, matId, p.topDoors || 2, p.doorMount || 'external', p.doorOpenDir || 'left', topH - 6, -h / 2 + shoeH + seatH + topH / 2) : [];
  // drążek na ubrania w górnej szafce
  els.push(tplPanel(tr('n.hangingRail'), innerW - 60, 22, 22, matId, 0, h / 2 - t - 70, d / 2 - t - 120, 0, 0, 0, ebNone));
  // haczyki na ubrania (małe kołki na tylnej ścianie górnej szafki)
  const hooks = p.hooks || 4;
  for (let i = 0; i < hooks; i++) {
    const hx = -innerW / 2 + 40 + (i * (innerW - 80)) / Math.max(1, hooks - 1);
    els.push(tplPanel(tr('n.hook'), 20, 20, 40, matId, hx, h / 2 - t - 260, -d / 2 + t + 20, 0, 0, 0, ebAll));
  }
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
  // Szuflady u góry, drzwi na dole (standardowa szafka kuchenna / komoda).
  const drawerZone = mix ? innerH * 0.4 : innerH;
  const doorZone = mix ? innerH - drawerZone : innerH;
  if (shelfCount > 0) {
    const usable = doorZone;
    const yBottom = -h / 2 + t;
    for (let i = 0; i < shelfCount; i++) {
      const y = yBottom + (i + 1) * (usable / (shelfCount + 1));
      els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, y, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: false, right: false }));
    }
  }
  if (mix) {
    // półka działowa pod szufladami (wierzch komory drzwi) — opuszczona o t/2, żeby nie wchodziła w szuflady
    els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, -h / 2 + t + doorZone - t / 2, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: false, right: false }));
  }
  const drawers = [];
  if (drawerCount > 0) {
    const gap = 3;
    const drawerThickness = p.drawerThickness || 18;
    const dw = innerW - 4;
    const dh = (drawerZone - (drawerCount + 1) * gap) / drawerCount; // +1: przerwa góra/dół (tolerancja frontów)
    const dd = innerD - 4;
    for (let i = 0; i < drawerCount; i++) {
      // szuflady od góry w dół
      const y = h / 2 - t - gap - dh / 2 - i * (dh + gap);
      drawers.push({ id: store.newId(), type: 'drawer', name: tr('n.drawer') + ' ' + (i + 1), width: dw, height: dh, depth: dd, frontThickness: t, boardThickness: drawerThickness, materialId: matId, grain: 0, transform: { x: 0, y, z: d / 2 - dd / 2 - t, rx: 0, ry: 0, rz: 0 } });
    }
  }
  let doors;
  if (mix) {
    const yc = -h / 2 + t + doorZone / 2;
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
