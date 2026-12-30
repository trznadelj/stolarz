import * as THREE from 'three';
import * as store from './store.js';
import { elementGroups } from './scene.js';
import { t } from './i18n.js';
import { slidingSystemById } from './sliding-systems.js';
import { drawerSystemFor, runnerLengthOf, isStandardRunnerLength, normalizeRunnerLength } from './drawer-systems.js';
import { hingeCountForDoor } from './hinge.js';
import { runStandardsCheck } from './standards.js';
import { isConnType, connectorSpec, throughLabel } from './connectors.js';
import { eccentricCamLayout, isShelfPanel } from './drilling.js';
import { windowDims } from './window-types.js';
import { SILL_THICK, SILL_PROTRUSION } from './window-sill.js';
import { wallHangOpeningConflicts } from './decorations.js';
import { doorSwingLimit, doorSwingObstacles } from './door-swing.js';
import { drillAudit, drillAuditSummary } from './drill-audit.js';
import { bandRangeFor } from './element-catalog.js';
export { doorSwingLimit };

// S234b/S241: ten sam wyjątek co scene.collisionPairExempt — blat (monolit L/U i zwykłe płyty blatów)
// nie koliduje z korpusami kuchni pod sobą (AABB monolitu obejmuje wnękę U/słupek, choć geometria ma wycięcie).
function overlapExempt(a, b) {
  if (!a || !b) return false;
  const ga = a.groupId && store.getGroup ? store.getGroup(a.groupId) : null;
  const gb = b.groupId && store.getGroup ? store.getGroup(b.groupId) : null;
  const topA = !!(a.isCountertop || (ga && ga.kitchenPart === 'countertop'));
  const topB = !!(b.isCountertop || (gb && gb.kitchenPart === 'countertop'));
  if (topA && topB && ga && gb && ga.id === gb.id) return true; // pętle tego samego monolitu
  const cabA = !!(ga && ga.kitchenRun && ga.kitchenItemId && ga.kitchenPart !== 'countertop');
  const cabB = !!(gb && gb.kitchenRun && gb.kitchenItemId && gb.kitchenPart !== 'countertop');
  return (topA && cabB) || (topB && cabA);
}

function box(id) {
  const g = elementGroups.get(id);
  if (!g) return null;
  g.updateMatrixWorld(true);
  const b = new THREE.Box3();
  const tmp = new THREE.Box3();
  g.traverse((o) => {
    if (!o.isMesh || o.userData.isHardware || o.userData.isEdgeBand || o.userData.noCollide) return; // pomijamy zawiasy/okleinę i nakładki frontów (jak w detekcji kolizji)
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    b.union(tmp);
  });
  return b.isEmpty() ? null : b;
}

const DECOR_TYPES = ['model', 'decor', 'decoration'];
const WALL_ELECTRIC_APPLIANCES = ['socket', 'socket2', 'switch', 'switch2', 'wall-switch', 'socket-switch'];
const INTERNAL_APPLIANCES = ['hanger', 'hanger-rail', 'cargo-basket', 'waste-bin', 'dish-drainer', 'reling'];
// Minimalne przenikanie w każdej osi (mm): pomija styk, tolerancje montażowe i cienkie płyty (18 mm).
const DECOR_MIN_PEN = 20;

export function isDecorationElement(el) {
  if (!el) return false;
  if (DECOR_TYPES.indexOf(el.type) >= 0) return true;
  if (el.type !== 'appliance') return false;
  if (WALL_ELECTRIC_APPLIANCES.indexOf(el.appliance) >= 0) return false; // gniazdka/przełączniki na ścianie
  if (INTERNAL_APPLIANCES.indexOf(el.appliance) >= 0) return false; // elementy wnętrza zestawów meblowych
  return true;
}

// Kolizje dekoracji z meblami: rzeczywiste przenikanie brył AABB w trzech osiach (z uwzględnieniem Y).
// decorBoxes / furniBoxes: [{ el, b: { min: {x,y,z}, max: {x,y,z} } }].
export function decorFurnitureClashes(decorBoxes, furniBoxes) {
  const out = [];
  for (const d of decorBoxes) {
    const el = d.el, b = d.b;
    if (!el || !b || el.noCollide || !isDecorationElement(el)) continue;
    const h = b.max.y - b.min.y;
    // dywany / wycieraczki leżące na podłodze nie kolidują z meblami stojącymi na nich
    if (b.min.y <= 1 && h <= 40) continue;
    // Zlew wbudowany w wycięcie płyty mebla (np. blat szafki pod umywalkę): misa należy do tej szafki.
    // Grupy z takim wycięciem pod zlew są wyłączone z kolizji z tym zlewem (blat, szuflady, boki).
    let insetGroups = null;
    if (el.appliance === 'sink') {
      furniBoxes.forEach((f) => {
        const se = f.el, sb = f.b;
        if (!se || !sb || !se.groupId || se.type !== 'panel' || !Array.isArray(se.cutouts)) return;
        if (!se.cutouts.some((c) => c && c.type === 'sink')) return;
        const ox = Math.min(b.max.x, sb.max.x) - Math.max(b.min.x, sb.min.x);
        const oy = Math.min(b.max.y, sb.max.y) - Math.max(b.min.y, sb.min.y);
        const oz = Math.min(b.max.z, sb.max.z) - Math.max(b.min.z, sb.min.z);
        // Płyta (blat) ma tylko 18 mm grubości, więc w pionie wystarczy dodatnie nakładanie (misa dochodzi do blatu).
        if (ox > DECOR_MIN_PEN && oz > DECOR_MIN_PEN && oy > 0) {
          if (!insetGroups) insetGroups = new Set();
          insetGroups.add(se.groupId);
        }
      });
    }
    // Zlew stojący na szafce kuchennej (bezownicowej): misa wchodzi w korpus szafki — to nie kolizja.
    let sinkBaseGroups = null;
    if (el.appliance === 'sink') {
      furniBoxes.forEach((f) => {
        const se = f.el, sb = f.b;
        if (!se || !sb || !se.groupId) return;
        const g = store.getGroup ? store.getGroup(se.groupId) : null;
        const k = g && g.assembly && g.assembly.kind;
        if (k !== 'szafka-kuchenna' && k !== 'szafka-pod-zlew') return;
        const ox = Math.min(b.max.x, sb.max.x) - Math.max(b.min.x, sb.min.x);
        const oz = Math.min(b.max.z, sb.max.z) - Math.max(b.min.z, sb.min.z);
        if (ox > DECOR_MIN_PEN && oz > DECOR_MIN_PEN) {
          if (!sinkBaseGroups) sinkBaseGroups = new Set();
          sinkBaseGroups.add(se.groupId);
        }
      });
    }
    for (const f of furniBoxes) {
      const se = f.el, sb = f.b;
      if (!se || !sb || el.id === se.id) continue;
      if (se.noCollide) continue; // S244: elementy ścienne z noCollide (deska parapetu, półki) nie liczą się jako meble
      if (el.groupId && se.groupId && el.groupId === se.groupId) continue; // ta sama grupa meblowa
      if (insetGroups && se.groupId && insetGroups.has(se.groupId)) continue; // zlew wbudowany w grupę z wycięciem
      if (sinkBaseGroups && se.groupId && sinkBaseGroups.has(se.groupId)) continue; // zlew na szafce kuchennej
      if (se.type === 'door' && !se.groupId) continue; // skrzydło drzwi pomieszczenia (nie mebel)
      // Zlew i płyta indukcyjna są wbudowane w wycięcie blatu (misa / korpus wchodzą pod blat) — to nie kolizja.
      if (se.isCountertop && (el.appliance === 'sink' || el.appliance === 'cooktop')) continue;
      // Misa zlewu wchodzi w wycięcie płyty (np. blat szafki pod umywalkę) — to nie kolizja.
      if (el.appliance === 'sink' && se.type === 'panel' && Array.isArray(se.cutouts) && se.cutouts.some((c) => c && c.type === 'sink')) continue;
      const ox = Math.min(b.max.x, sb.max.x) - Math.max(b.min.x, sb.min.x);
      if (ox <= DECOR_MIN_PEN) continue;
      const oy = Math.min(b.max.y, sb.max.y) - Math.max(b.min.y, sb.min.y);
      if (oy <= DECOR_MIN_PEN) continue;
      const oz = Math.min(b.max.z, sb.max.z) - Math.max(b.min.z, sb.min.z);
      if (oz <= DECOR_MIN_PEN) continue;
      out.push({ decor: el, furniture: se });
    }
  }
  return out;
}

// S248: kran/bateria (także bateria wbudowana w zlew) vs parapet/okno.
// Grubość ściany pomieszczenia w scenie (scene.js: th = 20) — lico ściany jest 20 mm w głąb od krawędzi pokoju.
const ROOM_WALL_T = 20;

// Głębokość bryły od lica ściany (d > 0 w stronę wnętrza pokoju) dla danej ściany.
function wallDepthRange(b, wall, room) {
  const hw = room.width / 2 - ROOM_WALL_T, hd = room.depth / 2 - ROOM_WALL_T;
  if (wall === 'front') return [hd - b.max.z, hd - b.min.z];
  if (wall === 'back') return [b.min.z + hd, b.max.z + hd];
  if (wall === 'left') return [b.min.x + hw, b.max.x + hw];
  return [hw - b.max.x, hw - b.min.x]; // right
}

// Strefa okna: w świetle otworu (wzdłuż ściany), od spodu parapetu (sill - SILL_THICK; bez parapetu od 0)
// do góry okna (sill + h), na głębokości od lica ściany do zewnętrznej krawędzi parapetu (SILL_PROTRUSION = 70 mm).
export function faucetThroughWindow(b, o, room) {
  if (!b || !o || o.type !== 'window' || !room) return false;
  const rw = Number(room.width) || 0, rd = Number(room.depth) || 0;
  if (!(rw > 0) || !(rd > 0)) return false;
  const alongX = o.wall === 'front' || o.wall === 'back';
  const len = alongX ? rw : rd;
  const c = ((o.pos == null ? 0.5 : o.pos) - 0.5) * len;
  const wd = windowDims(o);
  const c0 = c - wd.w / 2, c1 = c + wd.w / 2;
  const s0 = alongX ? b.min.x : b.min.z, s1 = alongX ? b.max.x : b.max.z;
  if (Math.min(s1, c1) - Math.max(s0, c0) <= 0) return false;
  const sill = Math.max(0, wd.sill);
  const y0 = sill > 0 ? sill - SILL_THICK : 0;
  const y1 = sill + wd.h;
  if (Math.min(b.max.y, y1) - Math.max(b.min.y, y0) <= 0) return false;
  const dr = wallDepthRange(b, o.wall, { width: rw, depth: rd });
  return Math.min(dr[1], SILL_PROTRUSION) - Math.max(dr[0], 0) > 0;
}

// S248: deska parapetu (panel przy oknie, na wysokości parapetu, w świetle okna) — pełna bryła parapetu.
// Np. szersza dębowa deska parapetu w demie szałwiowym (200 mm od ściany, ponad standardowe 70 mm).
export function faucetHitsSillBoard(b, pb, o, room) {
  if (!b || !pb || !o || o.type !== 'window' || !room) return false;
  const rw = Number(room.width) || 0, rd = Number(room.depth) || 0;
  if (!(rw > 0) || !(rd > 0)) return false;
  const wd = windowDims(o);
  const sill = Math.max(0, wd.sill);
  if (!(sill > 0)) return false; // drzwi balkonowe bez parapetu — tylko strefa otworu (faucetThroughWindow)
  const alongX = o.wall === 'front' || o.wall === 'back';
  const len = alongX ? rw : rd;
  const c = ((o.pos == null ? 0.5 : o.pos) - 0.5) * len;
  const c0 = c - wd.w / 2, c1 = c + wd.w / 2;
  const p0 = alongX ? pb.min.x : pb.min.z, p1 = alongX ? pb.max.x : pb.max.z;
  if (Math.min(p1, c1) - Math.max(p0, c0) <= 0) return false;
  if (pb.max.y < sill - 120 || pb.min.y > sill + 40) return false; // deska leży tuż pod dolną krawędzią okna
  const ox = Math.min(b.max.x, pb.max.x) - Math.max(b.min.x, pb.min.x);
  const oy = Math.min(b.max.y, pb.max.y) - Math.max(b.min.y, pb.min.y);
  const oz = Math.min(b.max.z, pb.max.z) - Math.max(b.min.z, pb.min.z);
  return ox > 0 && oy > 0 && oz > 0;
}

// Bryła samej baterii/kranu: meshe oznaczone faucetPart (bateria) lub sinkPart === 'faucet' (bateria wbudowana w zlew).
function faucetPartBox(g) {
  if (!g) return null;
  g.updateMatrixWorld(true);
  const b = new THREE.Box3();
  const tmp = new THREE.Box3();
  g.traverse((o) => {
    if (!o.isMesh || o.userData.isHardware || o.userData.noCollide) return;
    if (!o.userData.faucetPart && o.userData.sinkPart !== 'faucet') return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    b.union(tmp);
  });
  return b.isEmpty() ? null : b;
}

// ── Pomocnicze funkcje reguł DRC (czyste — testowane jednostkowo) ──

// Szuflada przy drzwiach przesuwnych: zwraca, ile mm szerokości szuflady pozostaje zasłonięte
// przy najlepszym (niezależnym) ustawieniu każdego skrzydła w jego zakresie suwu.
// drawerRange: [x0, x1] wzdłuż kierunku suwu; leaves: [{ x0, x1, slideDir, slideTravel }].
export function slidingDrawerCovered(drawerRange, leaves) {
  const d0 = Math.min(drawerRange[0], drawerRange[1]), d1 = Math.max(drawerRange[0], drawerRange[1]);
  let covered = 0;
  (leaves || []).forEach((lf) => {
    const a = Math.min(lf.x0, lf.x1), b = Math.max(lf.x0, lf.x1);
    const shift = (lf.slideDir || 1) * (lf.slideTravel || 0);
    const inter = (sh) => Math.max(0, Math.min(b + sh, d1) - Math.max(a + sh, d0));
    covered += Math.min(inter(0), inter(shift));
  });
  return { covered, width: d1 - d0 };
}

// Czy w pionie (lista modułów od góry do dołu — bottomToTop=false, albo od dołu do góry — true)
// nad górną szufladą jest bezpośrednio półka. Brak szuflad = OK. Szuflady pod samym blatem (bez modułu nad nimi) = OK.
export function modulesHaveShelfAboveDrawers(mods, bottomToTop) {
  const list = Array.isArray(mods) ? mods : [];
  const isDrawer = (m) => m && (m.type === 'drawer' || m.type === 'drawer-inner');
  const isShelf = (m) => m && (m.type === 'shelf' || m.type === 'shelf-half');
  let top = -1;
  for (let i = 0; i < list.length; i++) {
    if (!isDrawer(list[i])) continue;
    if (bottomToTop) top = i; else if (top < 0) top = i;
  }
  if (top < 0) return true;
  const aboveIdx = bottomToTop ? top + 1 : top - 1;
  if (aboveIdx < 0 || aboveIdx >= list.length) return true; // nad szufladami nie ma już miejsca (sam blat)
  return isShelf(list[aboveIdx]);
}

// Geometria: górna szuflada w kolumnie musi mieć bezpośrednio nad sobą poziomy panel (blat/półkę).
// drawers: [{ id, groupId, b }], panels: [{ id, groupId, b }] — b = AABB { min:{x,y,z}, max:{x,y,z} }.
// Zwraca listę id szuflad (górnych w kolumnie), nad którymi brakuje płyty w odległości <= gapMax.
export function drawersWithoutTop(drawers, panels, opts) {
  const gapMax = (opts && opts.gapMax != null) ? opts.gapMax : 45;
  const covMin = (opts && opts.coverage != null) ? opts.coverage : 0.6;
  const overlaps = (a, b) => {
    const ox = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
    const oz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
    const hx = Math.min(a.max.x - a.min.x, b.max.x - b.min.x);
    const hz = Math.min(a.max.z - a.min.z, b.max.z - b.min.z);
    return hx > 1 && hz > 1 && ox >= covMin * hx && oz >= covMin * hz;
  };
  const out = [];
  const list = Array.isArray(drawers) ? drawers : [];
  const plist = Array.isArray(panels) ? panels : [];
  list.forEach((d) => {
    if (!d || !d.b) return;
    const cx = (d.b.min.x + d.b.max.x) / 2, cz = (d.b.min.z + d.b.max.z) / 2;
    const hasAbove = list.some((o) => {
      if (!o || o === d || !o.b) return false;
      if ((o.groupId || null) !== (d.groupId || null)) return false;
      const ocx = (o.b.min.x + o.b.max.x) / 2, ocz = (o.b.min.z + o.b.max.z) / 2;
      return Math.hypot(ocx - cx, ocz - cz) < 120 && o.b.min.y > d.b.min.y + 1 && overlaps(d.b, o.b);
    });
    if (hasAbove) return;
    const hasBoard = plist.some((p) => {
      if (!p || !p.b) return false;
      if ((p.groupId || null) !== (d.groupId || null)) return false;
      const th = p.b.max.y - p.b.min.y;
      if (th > 45) return false; // tylko pozioma płyta (blat/półka)
      const gap = p.b.min.y - d.b.max.y;
      if (gap < -2 || gap > gapMax) return false;
      return overlaps(d.b, p.b);
    });
    if (!hasBoard) out.push(d.id);
  });
  return out;
}

export function electricalBoxOnDoor(b, door) {
  if (!b || !door) return false;
  const w = door.width || 0, h = door.height || 0;
  if (!w || !h) return false;
  const ry = door.ry || 0;
  const alongX = Math.abs(Math.cos(ry)) >= 0.7; // ściana wzdłuż X (ry ~ 0 / 180)
  const dx = door.x || 0, dz = door.z || 0, dy = door.y || 0;
  const uC = alongX ? dx : dz, vC = alongX ? dz : dx;
  const u0 = uC - w / 2, u1 = uC + w / 2;
  const y0 = dy - h / 2, y1 = dy + h / 2;
  const th = door.thickness || 40;
  const bu0 = alongX ? b.min.x : b.min.z, bu1 = alongX ? b.max.x : b.max.z;
  const bv0 = alongX ? b.min.z : b.min.x, bv1 = alongX ? b.max.z : b.max.x;
  if (Math.min(bu1, u1) - Math.max(bu0, u0) <= 8) return false;
  const distV = Math.min(Math.abs(bv0 - vC), Math.abs(bv1 - vC), Math.abs((bv0 + bv1) / 2 - vC));
  if (distV > th / 2 + 100) return false;
  return Math.min(b.max.y, y1) - Math.max(b.min.y, y0) > 30;
}

// ── Dostęp od drzwi (plan 2D, siatka + BFS) ───────────────────────────────────────────────
// Sprawdza, czy z pól startowych (strefy wejścia przy drzwiach) da się dojść swobodnie
// (min. przejście ~passage mm) do strefy dostępu przed każdym dużym meblem.
// Wejście: { width, depth, obstacles:[{minX,maxX,minZ,maxZ}], targets:[{...,frontX,frontZ}],
//            entrances:[{minX,maxX,minZ,maxZ,along:'x'|'z'}], opts:{cell,passage,access,wall} }
// Zwraca { reachable:[], unreachable:[], starts, free }.
export function planReachability(input) {
  const o = input || {};
  const width = Number(o.width) || 0;
  const depth = Number(o.depth) || 0;
  const opts = o.opts || {};
  const cell = Math.max(20, Number(opts.cell) || 100);
  const passage = Math.max(cell, Number(opts.passage) || 700);
  const access = Math.max(0, opts.access == null ? 700 : Number(opts.access));
  const wall = Math.max(0, opts.wall == null ? 20 : Number(opts.wall));
  const targets = Array.isArray(o.targets) ? o.targets : [];
  const out = { reachable: [], unreachable: [], starts: 0, free: 0 };
  if (!(width > 0) || !(depth > 0)) {
    out.unreachable = targets.slice();
    return out;
  }
  // Zapas na siatkę: próg ~passage mm (dokładnie 2*clr + cell - 2).
  const clr = Math.max(0, passage / 2 - cell / 2 - 1);
  const xmin = -width / 2 + wall + clr;
  const xmax = width / 2 - wall - clr;
  const zmin = -depth / 2 + wall + clr;
  const zmax = depth / 2 - wall - clr;
  if (xmax < xmin || zmax < zmin) {
    out.unreachable = targets.slice();
    return out;
  }
  const nx = Math.floor((xmax - xmin) / cell) + 1;
  const nz = Math.floor((zmax - zmin) / cell) + 1;
  const xs = (i) => xmin + i * cell;
  const zs = (j) => zmin + j * cell;
  const blocked = new Uint8Array(nx * nz);
  const obs = Array.isArray(o.obstacles) ? o.obstacles : [];
  for (let q = 0; q < obs.length; q++) {
    const ob = obs[q];
    if (!ob) continue;
    const x0 = ob.minX - clr, x1 = ob.maxX + clr, z0 = ob.minZ - clr, z1 = ob.maxZ + clr;
    if (x1 < xmin || x0 > xmax || z1 < zmin || z0 > zmax) continue;
    const i0 = Math.max(0, Math.ceil((x0 - xmin) / cell - 1e-9));
    const i1 = Math.min(nx - 1, Math.floor((x1 - xmin) / cell + 1e-9));
    const j0 = Math.max(0, Math.ceil((z0 - zmin) / cell - 1e-9));
    const j1 = Math.min(nz - 1, Math.floor((z1 - zmin) / cell + 1e-9));
    for (let j = j0; j <= j1; j++) {
      const z = zs(j);
      if (!(z > z0 + 1e-6 && z < z1 - 1e-6)) continue;
      for (let i = i0; i <= i1; i++) {
        const x = xs(i);
        if (x > x0 + 1e-6 && x < x1 - 1e-6) blocked[j * nx + i] = 1;
      }
    }
  }
  const visited = new Uint8Array(nx * nz);
  const queue = new Int32Array(nx * nz);
  let qh = 0, qt = 0;
  const addStart = (rect, along) => {
    if (!rect) return;
    let rx0 = rect.minX, rx1 = rect.maxX, rz0 = rect.minZ, rz1 = rect.maxZ;
    if (along === 'x') { rx0 += clr; rx1 -= clr; }
    else if (along === 'z') { rz0 += clr; rz1 -= clr; }
    if (rx1 < rx0 || rz1 < rz0) return;
    if (rx1 < xmin || rx0 > xmax || rz1 < zmin || rz0 > zmax) return;
    const i0 = Math.max(0, Math.ceil((rx0 - xmin) / cell - 1e-9));
    const i1 = Math.min(nx - 1, Math.floor((rx1 - xmin) / cell + 1e-9));
    const j0 = Math.max(0, Math.ceil((rz0 - zmin) / cell - 1e-9));
    const j1 = Math.min(nz - 1, Math.floor((rz1 - zmin) / cell + 1e-9));
    for (let j = j0; j <= j1; j++) {
      const z = zs(j);
      if (z < rz0 - 1e-6 || z > rz1 + 1e-6) continue;
      for (let i = i0; i <= i1; i++) {
        const x = xs(i);
        if (x < rx0 - 1e-6 || x > rx1 + 1e-6) continue;
        const k = j * nx + i;
        if (blocked[k] || visited[k]) continue;
        visited[k] = 1;
        queue[qt++] = k;
      }
    }
  };
  (Array.isArray(o.entrances) ? o.entrances : []).forEach((e) => { if (e) addStart(e, e.along || 'x'); });
  out.starts = qt;
  while (qh < qt) {
    const k = queue[qh++];
    const i = k % nx, j = (k - i) / nx;
    if (i > 0 && !blocked[k - 1] && !visited[k - 1]) { visited[k - 1] = 1; queue[qt++] = k - 1; }
    if (i < nx - 1 && !blocked[k + 1] && !visited[k + 1]) { visited[k + 1] = 1; queue[qt++] = k + 1; }
    if (j > 0 && !blocked[k - nx] && !visited[k - nx]) { visited[k - nx] = 1; queue[qt++] = k - nx; }
    if (j < nz - 1 && !blocked[k + nx] && !visited[k + nx]) { visited[k + nx] = 1; queue[qt++] = k + nx; }
  }
  out.free = qt;
  const zoneReached = (x0, x1, z0, z1) => {
    const i0 = Math.max(0, Math.ceil((x0 - xmin) / cell - 1e-9));
    const i1 = Math.min(nx - 1, Math.floor((x1 - xmin) / cell + 1e-9));
    const j0 = Math.max(0, Math.ceil((z0 - zmin) / cell - 1e-9));
    const j1 = Math.min(nz - 1, Math.floor((z1 - zmin) / cell + 1e-9));
    for (let j = j0; j <= j1; j++) {
      const z = zs(j);
      if (z < z0 - 1e-6 || z > z1 + 1e-6) continue;
      for (let i = i0; i <= i1; i++) {
        const x = xs(i);
        if (x < x0 - 1e-6 || x > x1 + 1e-6) continue;
        if (visited[j * nx + i]) return true;
      }
    }
    return false;
  };
  targets.forEach((tg) => {
    if (!tg) return;
    const fx = Number(tg.frontX) || 0, fz = Number(tg.frontZ) || 0;
    const sideReached = (sx, sz) => {
      if (Math.abs(sx) >= Math.abs(sz)) {
        if (sx >= 0) return zoneReached(tg.maxX, tg.maxX + access, tg.minZ, tg.maxZ);
        return zoneReached(tg.minX - access, tg.minX, tg.minZ, tg.maxZ);
      }
      if (sz >= 0) return zoneReached(tg.minX, tg.maxX, tg.maxZ, tg.maxZ + access);
      return zoneReached(tg.minX, tg.maxX, tg.minZ - access, tg.minZ);
    };
    let ok = false;
    if (tg.anySide) ok = sideReached(1, 0) || sideReached(-1, 0) || sideReached(0, 1) || sideReached(0, -1);
    else ok = sideReached(fx, fz);
    if (ok) out.reachable.push(tg); else out.unreachable.push(tg);
  });
  return out;
}

// S628: gniazdka/przełączniki nachodzące na meble (pary socket × mebel).
export function socketFurnitureClashes(elecBoxes, furniBoxes) {
  const out = [];
  (elecBoxes || []).forEach(({ el, b }) => {
    if (!el || !b) return;
    (furniBoxes || []).forEach(({ el: fe, b: fb }) => {
      if (!fe || !fb || fe === el) return;
      const ox = Math.min(b.max.x, fb.max.x) - Math.max(b.min.x, fb.min.x);
      const oy = Math.min(b.max.y, fb.max.y) - Math.max(b.min.y, fb.min.y);
      const oz = Math.min(b.max.z, fb.max.z) - Math.max(b.min.z, fb.min.z);
      if (ox > 4 && oy > 4 && oz > 4) out.push({ socket: el, furniture: fe, ox, oy, oz });
    });
  });
  return out;
}

// S628: kafelki / pas płytek na ścianach bez zabudowy (lub poza zakresem zabudowy na ścianie).
export function tilesOutsideCabinets(band, room, furniBoxes) {
  const rng = bandRangeFor(band, room && room.height);
  if (!rng || !room || !(Number(room.width) > 0) || !(Number(room.depth) > 0)) return [];
  const rw = Number(room.width), rd = Number(room.depth);
  const walls = (Array.isArray(band.walls) && band.walls.length) ? band.walls.filter((w) => ['back', 'front', 'left', 'right'].indexOf(w) >= 0) : ['back', 'front', 'left', 'right'];
  const spans = (band.spans && typeof band.spans === 'object') ? band.spans : {};
  const out = [];
  walls.forEach((wall) => {
    const len = (wall === 'back' || wall === 'front') ? rw : rd;
    let r0 = -len / 2, r1 = len / 2;
    const sp = spans[wall];
    if (Array.isArray(sp) && sp.length >= 2 && Number.isFinite(Number(sp[0])) && Number.isFinite(Number(sp[1]))) {
      r0 = Math.min(Number(sp[0]), Number(sp[1]));
      r1 = Math.max(Number(sp[0]), Number(sp[1]));
    }
    let covered = false;
    (furniBoxes || []).forEach(({ el, b }) => {
      if (covered || !b || !el) return;
      if (el.light) return;
      if (el.type === 'door' && !el.groupId) return; // drzwi pomieszczenia to otwór, nie zabudowa
      let near = false, u0 = 0, u1 = 0;
      if (wall === 'back') { near = b.min.z <= -rd / 2 + 130; u0 = b.min.x; u1 = b.max.x; }
      else if (wall === 'front') { near = b.max.z >= rd / 2 - 130; u0 = b.min.x; u1 = b.max.x; }
      else if (wall === 'left') { near = b.min.x <= -rw / 2 + 130; u0 = b.min.z; u1 = b.max.z; }
      else { near = b.max.x >= rw / 2 - 130; u0 = b.min.z; u1 = b.max.z; }
      if (!near) return;
      if (b.max.y <= rng.bottom + 20 || b.min.y >= rng.top - 20) return;
      if (Math.min(u1, r1) - Math.max(u0, r0) > 60) covered = true;
    });
    if (!covered) out.push({ wall, r0, r1, range: rng });
  });
  return out;
}

// S628: dekoracje stojące na blacie — kolizje między sobą i ze zlewem/płytą.
export function decorCounterClashes(decorBoxes, counterBoxes, applianceBoxes) {
  const out = [];
  const onCounter = [];
  (decorBoxes || []).forEach(({ el, b }) => {
    if (!el || !b) return;
    if (el.appliance === 'sink' || el.appliance === 'cooktop' || el.appliance === 'hob') return;
    const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
    const hit = (counterBoxes || []).find((k) => k && k.b && cx >= k.b.min.x - 5 && cx <= k.b.max.x + 5 && cz >= k.b.min.z - 5 && cz <= k.b.max.z + 5 && Math.abs(b.min.y - k.b.max.y) <= 45);
    if (hit) onCounter.push({ el, b, counter: hit.el });
  });
  for (let i = 0; i < onCounter.length; i++) {
    for (let j = i + 1; j < onCounter.length; j++) {
      const a = onCounter[i], c = onCounter[j];
      if (a.counter !== c.counter) continue;
      const ox = Math.min(a.b.max.x, c.b.max.x) - Math.max(a.b.min.x, c.b.min.x);
      const oz = Math.min(a.b.max.z, c.b.max.z) - Math.max(a.b.min.z, c.b.min.z);
      const oy = Math.min(a.b.max.y, c.b.max.y) - Math.max(a.b.min.y, c.b.min.y);
      if (ox > 15 && oz > 15 && oy > 8) out.push({ kind: 'decor', a: a.el, b: c.el });
    }
  }
  (applianceBoxes || []).forEach(({ el: h, b: hb }) => {
    if (!h || !hb) return;
    onCounter.forEach(({ el, b }) => {
      if (h === el) return;
      const ox = Math.min(b.max.x, hb.max.x) - Math.max(b.min.x, hb.min.x);
      const oz = Math.min(b.max.z, hb.max.z) - Math.max(b.min.z, hb.min.z);
      const oy = Math.min(b.max.y, hb.max.y) - Math.max(b.min.y, hb.min.y);
      if (ox > 15 && oz > 15 && oy > 8) out.push({ kind: 'appliance', a: el, b: h });
    });
  });
  return out;
}

export function runDRC() {
  const issues = [];
  const solidTypes = ['panel', 'door', 'drawer', 'frame'];
  const solids = store.state.elements.filter((e) => solidTypes.indexOf(e.type) >= 0);
  const eps = 1;

  const boxes = solids.map((e) => ({ el: e, b: box(e.id) })).filter((x) => x.b);

  // S673: łącznik (konfirmat) musi realnie łączyć płyty — łeb w licu jednej płyty, czubek w krawędzi drugiej.
  {
    const boards = store.state.elements.filter((e) => ['panel', 'door', 'drawer', 'frame'].indexOf(e.type) >= 0 && !e.light && !e.softPanel && !e.decorFurniture);
    const inBoard = (pt, el, tol) => {
      const tr = el.transform || {};
      const m = new THREE.Matrix4().compose(new THREE.Vector3(tr.x || 0, tr.y || 0, tr.z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(tr.rx || 0, tr.ry || 0, tr.rz || 0, 'XYZ')), new THREE.Vector3(1, 1, 1)).invert();
      const p = pt.clone().applyMatrix4(m);
      const hw = (Number(el.width) || 0) / 2, hh = (Number(el.height) || 0) / 2;
      const th = (Number(el.thickness != null ? el.thickness : (el.frontThickness || el.depth || 18))) / 2;
      return Math.abs(p.x) <= hw + tol && Math.abs(p.y) <= hh + tol && Math.abs(p.z) <= th + tol;
    };
    store.state.elements.forEach((el) => {
      if (el.type !== 'confirmat' || !el.transform) return;
      const tr = el.transform;
      const origin = new THREE.Vector3(tr.x || 0, tr.y || 0, tr.z || 0);
      const axis = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(tr.rx || 0, tr.ry || 0, tr.rz || 0, 'XYZ'));
      const head = origin.clone().addScaledVector(axis, 19.4);
      const tip = origin.clone().addScaledVector(axis, -30.6);
      // S673: łącznik musi przechodzić przez co najmniej 2 różne płyty (próbkowanie osi na całej długości — działa też
      // dla płyt przyległych twarzą w twarz, gdzie 50 mm łącznik wystaje poza 2×18 mm).
      const hit = new Set();
      for (let s = 0; s <= 40 && hit.size < 2; s++) {
        const pt = head.clone().lerp(tip, s / 40);
        for (const b of boards) { if (!hit.has(b.id) && inBoard(pt, b, 3)) hit.add(b.id); }
      }
      if (hit.size < 2) {
        // S673: ostrzeżenie (nie blokuje); wiercenie/BOM i tak pokazują łącznik — łatwo poprawić w edytorze.
        issues.push({ kind: 'warning', elId: el.id, text: t('drc.connFloating') + ': ' + (el.name || 'confirmat') + ' (' + Math.round(tr.x || 0) + ', ' + Math.round(tr.y || 0) + ', ' + Math.round(tr.z || 0) + ')' });
      }
    });
  }

  // S673: płyty nie mogą się przenikać (OBB/SAT; próg 3 mm; pomija poly, noCollide i wyjątki blat/kuchnia).
  {
    const obbOf = (el) => {
      const tr = el.transform || {};
      const e = new THREE.Euler(tr.rx || 0, tr.ry || 0, tr.rz || 0, 'XYZ');
      const m = new THREE.Matrix4().makeRotationFromEuler(e);
      const ax = [new THREE.Vector3().setFromMatrixColumn(m, 0), new THREE.Vector3().setFromMatrixColumn(m, 1), new THREE.Vector3().setFromMatrixColumn(m, 2)];
      return { el, c: new THREE.Vector3(tr.x || 0, tr.y || 0, tr.z || 0), ax, h: [(Number(el.width) || 0) / 2, (Number(el.height) || 0) / 2, (Number(el.thickness != null ? el.thickness : (el.frontThickness || 18))) / 2] };
    };
    const pen = (A, B, tol) => {
      const d = B.c.clone().sub(A.c);
      const axes = A.ax.concat(B.ax);
      for (const a of A.ax) for (const b of B.ax) { const c = new THREE.Vector3().crossVectors(a, b); if (c.lengthSq() > 1e-6) axes.push(c.normalize()); }
      let minPen = Infinity;
      for (const ax of axes) {
        let ra = 0, rb = 0;
        for (let i = 0; i < 3; i++) { ra += Math.abs(ax.dot(A.ax[i])) * A.h[i]; rb += Math.abs(ax.dot(B.ax[i])) * B.h[i]; }
        const dist = Math.abs(ax.dot(d));
        const p = ra + rb - dist;
        if (p <= tol) return 0;
        if (p < minPen) minPen = p;
      }
      return minPen;
    };
    const boards = store.state.elements.filter((e) => (e.type === 'panel' || e.type === 'door') && !e.light && !e.softPanel && !e.decorFurniture && !e.noCollide && !e.poly);
    const obbs = boards.map(obbOf);
    for (let i = 0; i < obbs.length; i++) for (let j = i + 1; j < obbs.length; j++) {
      const A = obbs[i], B = obbs[j];
      if (overlapExempt(A.el, B.el)) continue;
      if (A.el.cut || B.el.cut) continue; // S673: płyty cięte pod skos (trapez) — OBB prostokąta zawyża kolizję
      const depth = pen(A, B, 3);
      if (depth > 3) {
        issues.push({ kind: 'warning', elId: A.el.id, text: t('drc.panelPenetration') + ': „' + (A.el.name || '') + '” / „' + (B.el.name || '') + '” (' + Math.round(depth) + ' mm)' });
      }
    }
  }

  // 0) Drzwi przesuwne: limit szerokości i masy skrzydła wg systemu (Sevroll / Leroy Merlin)
  store.state.elements.forEach((el) => {
    if (el.type !== 'door' || el.doorType !== 'sliding') return;
    const sys = slidingSystemById(el.slideSystem);
    const wKg = Math.round((el.width * el.height / 1e6) * ((el.thickness || 18) / 1000) * 720 * 10) / 10;
    if (el.width > (sys.maxLeafW || 1100) + 1 || wKg > (sys.maxWeightKg || 40) + 0.5) {
      issues.push({ kind: 'warning', elId: el.id, text: t('drc.slideLimit') + ': „' + el.name + '" (' + Math.round(el.width) + ' mm, ' + wKg + ' kg; ' + sys.name + ' max ' + sys.maxLeafW + ' mm / ' + sys.maxWeightKg + ' kg)' });
    }
  });

  // 0b) Szuflady: długość prowadnicy musi istnieć w wybranym systemie
  // (stare projekty z niestandardową długością są tylko ostrzegane; BOM/wycena normalizują do katalogu)
  store.state.elements.forEach((el) => {
    if (el.type !== 'drawer') return;
    const sys = drawerSystemFor(el);
    const rl = runnerLengthOf(el, 0);
    if (rl && !isStandardRunnerLength(sys, rl)) {
      const std = normalizeRunnerLength(sys, rl);
      issues.push({ kind: 'warning', elId: el.id, text: t('drc.runnerLen') + ': „' + el.name + '” (' + rl + ' mm; ' + sys.name + ': ' + sys.lengths.join('/') + ') — ' + t('drc.runnerLenStd') + ': ' + std + ' mm' });
    }
  });

  // 0c) Szuflady za skrzydłami drzwi przesuwnych: skrzydło musi dać się odsunąć poza szerokość szuflady
  {
    const doorsByGroup = new Map();
    store.state.elements.forEach((el) => {
      if (el.type !== 'door' || el.doorType !== 'sliding' || !el.groupId) return;
      if (!doorsByGroup.has(el.groupId)) doorsByGroup.set(el.groupId, []);
      doorsByGroup.get(el.groupId).push(el);
    });
    if (doorsByGroup.size) {
      store.state.elements.forEach((el) => {
        if (el.type !== 'drawer' || !el.groupId) return;
        const leaves = doorsByGroup.get(el.groupId);
        if (!leaves || !leaves.length) return;
        const d0 = leaves[0];
        // lokalna oś X zestawu w świecie (pełny obrót Euler — grupy obrócone o 180° mają rx/rz = pi)
        const axV = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(d0.transform.rx || 0, d0.transform.ry || 0, d0.transform.rz || 0, 'XYZ'));
        const ax = axV.x, az = axV.z;
        const along = (px, pz) => px * ax + pz * az;
        const dc = along(el.transform.x || 0, el.transform.z || 0);
        const dw = el.width || 0;
        if (!dw) return;
        const dRange = [dc - dw / 2, dc + dw / 2];
        const lvs = leaves.map((lt) => {
          const c = along(lt.transform.x || 0, lt.transform.z || 0);
          const lw = lt.width || 0;
          const travel = lt.slideTravel != null ? lt.slideTravel : lw * 0.75;
          return { x0: c - lw / 2, x1: c + lw / 2, slideDir: lt.slideDir || 1, slideTravel: travel };
        });
        const cov = slidingDrawerCovered(dRange, lvs);
        const tol = Math.max(30, cov.width * 0.05);
        if (cov.covered > tol) {
          issues.push({ kind: 'warning', elId: el.id, text: t('drc.slideDrawerBlocked') + ': „' + el.name + '” (' + Math.round(cov.covered) + ' mm)' });
        }
      });
    }
  }

  // 0d) Nad szufladami w szafach powinna być półka (standard wykonania)
  {
    (store.state.groups || []).forEach((g) => {
      const kind = g.assembly && g.assembly.kind;
      const p = g.assembly && g.assembly.params;
      if (!p) return;
      if (kind === 'mebel-generyczny') {
        (p.sections || []).forEach((sec, i) => {
          if (!modulesHaveShelfAboveDrawers(sec.modules, false)) {
            issues.push({ kind: 'warning', groupId: g.id, text: t('drc.shelfOverDrawers') + ': „' + (g.name || kind) + '” (' + t('drc.section') + ' ' + (i + 1) + ')' });
          }
        });
      } else if (kind === 'szafa-przesuwna') {
        if (Array.isArray(p.interiorModules) && p.interiorModules.length) {
          p.interiorModules.forEach((mods, i) => {
            if (!modulesHaveShelfAboveDrawers(mods, true)) {
              issues.push({ kind: 'warning', groupId: g.id, text: t('drc.shelfOverDrawers') + ': „' + (g.name || kind) + '” (' + t('drc.section') + ' ' + (i + 1) + ')' });
            }
          });
        } else if (Array.isArray(p.interior) && p.interior.length) {
          p.interior.forEach((tp, i) => {
            if (tp === 'drawers') issues.push({ kind: 'warning', groupId: g.id, text: t('drc.shelfOverDrawers') + ': „' + (g.name || kind) + '” (' + t('drc.section') + ' ' + (i + 1) + ')' });
          });
        }
      }
    });
    // 0d-geometria: niezależnie od listy modułów sprawdzamy wygenerowane płyty — nad górną szufladą
    // w kolumnie musi leżeć poziomy panel (blat/półka). Wykrywa np. szuflady bez blatu w szafie pod skosem.
    {
      const gk = new Map((store.state.groups || []).map((g) => [g.id, g.assembly && g.assembly.kind]));
      const isWard = (id) => id && (gk.get(id) === 'mebel-generyczny' || gk.get(id) === 'szafa-przesuwna');
      const drawers = boxes.filter((x) => x.el.type === 'drawer' && isWard(x.el.groupId)).map((x) => ({ id: x.el.id, groupId: x.el.groupId, b: x.b, el: x.el }));
      const panels = boxes.filter((x) => x.el.type === 'panel' && isWard(x.el.groupId)).map((x) => ({ id: x.el.id, groupId: x.el.groupId, b: x.b, el: x.el }));
      if (drawers.length) {
        const missing = new Set(drawersWithoutTop(drawers, panels));
        drawers.forEach((d) => {
          if (!missing.has(d.id)) return;
          const g = (store.state.groups || []).find((x) => x.id === d.groupId);
          issues.push({ kind: 'warning', elId: d.id, groupId: d.groupId, text: t('drc.shelfOverDrawers') + ': „' + ((g && g.name) || gk.get(d.groupId) || '') + '” — „' + (d.el.name || '') + '”' });
        });
      }
    }
  }

  // 1) Nakładanie się płytek
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.el.noCollide || b.el.noCollide) continue; // płyty ścięte/skośne (szafa pod skosem) — obwiednie AABB kłamią
      // S241/S234b: blat (monolit L/U i płyty blatów) nie koliduje z korpusami kuchni pod sobą — jak w detectCollisions (scene.js).
      if (overlapExempt(a.el, b.el)) continue;
      const ox = Math.min(a.b.max.x, b.b.max.x) - Math.max(a.b.min.x, b.b.min.x);
      const oy = Math.min(a.b.max.y, b.b.max.y) - Math.max(a.b.min.y, b.b.min.y);
      const oz = Math.min(a.b.max.z, b.b.max.z) - Math.max(a.b.min.z, b.b.min.z);
      if (ox > eps && oy > eps && oz > eps) {
        issues.push({ kind: 'error', elId: a.el.id, text: t('drc.overlap') + ': „' + a.el.name + '" × „' + b.el.name + '"' });
      }
    }
  }

  // 1b) Plecy z płyty (nie MDF) muszą być zamocowane konfirmatami / mimośrodami
  store.state.elements.filter((e) => e.backBoard && !e.noCollide).forEach((bp) => {
    const bb = box(bp.id);
    if (!bb) return;
    const ex = bb.clone().expandByScalar(35);
    const cnt = store.state.elements.filter((c) => isConnType(c.type) && ex.containsPoint(new THREE.Vector3(c.transform.x || 0, c.transform.y || 0, c.transform.z || 0))).length;
    if (cnt < 2) issues.push({ kind: 'warning', elId: bp.id, text: t('drc.backNoFixes') + ': „' + bp.name + '”' });
  });

  // 1c) elementy wchodzące w ściany działowe (planWalls)
  if ((store.planWalls || []).length) {
    solids.forEach((el) => {
      const bb = box(el.id);
      if (bb && store.wallHit(bb, 10)) issues.push({ kind: 'error', elId: el.id, text: t('drc.inWall') + ': „' + el.name + '”' });
    });
  }

  // 1d) Drzwi wewnętrzne (osobne skrzydła): przy otwieraniu nie mogą wchodzić w meble
  boxes.filter((x) => x.el.type === 'door' && !x.el.groupId && x.el.doorType !== 'sliding' && x.el.doorType !== 'pullout').forEach(({ el: d }) => {
    const w = d.width || 0, h = d.height || 0;
    if (!w || !h) return;
    const sign = d.hingeSide === 'right' ? 1 : -1;
    const ry = d.transform.ry || 0;
    const cs = Math.cos(ry), sn = Math.sin(ry);
    const cy = d.transform.y || 0;
    const names = [];
    for (const deg of [15, 35, 55, 75, 95, 110]) {
      const th = deg * Math.PI / 180, cosT = Math.cos(th), sinT = Math.sin(th);
      for (const fr of [0.3, 0.6, 0.85, 1.0]) {
        const dist = w * fr;
        const lx = sign * (w / 2 - dist * cosT), lz = dist * sinT;
        const wx = (d.transform.x || 0) + lx * cs + lz * sn;
        const wz = (d.transform.z || 0) - lx * sn + lz * cs;
        for (const ob of boxes) {
          if (ob.el.id === d.id || ob.el.type === 'door') continue;
          const b = ob.b;
          if (wx < b.min.x - 15 || wx > b.max.x + 15 || wz < b.min.z - 15 || wz > b.max.z + 15) continue;
          if (Math.min(cy + h / 2, b.max.y) - Math.max(cy - h / 2, b.min.y) <= 40) continue;
          if (names.indexOf(ob.el.name) < 0) names.push(ob.el.name);
        }
      }
    }
    if (names.length) issues.push({ kind: 'warning', elId: d.id, text: t('drc.doorHits') + ': „' + d.name + '” × „' + names.join('”, „') + '”' });
  });

  // 2) Łączenia poza płytą
  const conns = store.state.elements.filter((e) => isConnType(e.type));
  conns.forEach((c) => {
    const cb = box(c.id);
    if (!cb) return;
    let inside = false;
    for (const s of boxes) { if (s.b.intersectsBox(cb)) { inside = true; break; } }
    if (!inside) issues.push({ kind: 'warning', elId: c.id, text: t('drc.floating') + ': „' + c.name + '"' });
  });

  // 2b) Łączniki (konfirmat/mimośród): otwór pod śrubę w płycie i kieszeń pod tarczę mimośrodu od wewnętrznej strony
  const panelsAll = store.state.elements.filter((e) => e.type === 'panel');
  // 2a) Wycięcia w blacie: margines >= 40 mm od każdej krawędzi blatu
  panelsAll.forEach((p) => {
    const cuts = (Array.isArray(p.cutouts) && p.cutouts.length) ? p.cutouts : (p.cutout ? [p.cutout] : []);
    cuts.forEach((c) => {
      if (!c) return;
      const W = p.width || 0, D = p.height || 0;
      const left = c.x - c.w / 2, right = W - (c.x + c.w / 2), front = c.front, back = D - (c.front + c.d);
      const minM = Math.min(left, right, front, back);
      if (minM < 40 - 0.01) issues.push({ kind: 'error', elId: p.id, text: t('drc.cutoutMargin') + ': „' + p.name + '” (' + Math.round(minM) + ' mm, min 40)' });
    });
  });
  const wpos = (el) => new THREE.Vector3(el.transform.x || 0, el.transform.y || 0, el.transform.z || 0);
  const wq = (el) => new THREE.Quaternion().setFromEuler(new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ'));
  const panelInfo = panelsAll.map((p) => ({ el: p, pos: wpos(p), q: wq(p), invQ: wq(p).invert() }));
  const groupCenters = new Map();
  panelInfo.forEach(({ el: p, pos }) => {
    if (!p.groupId) return;
    const gc = groupCenters.get(p.groupId) || new THREE.Vector3();
    gc.add(pos);
    groupCenters.set(p.groupId, gc);
  });
  groupCenters.forEach((gc, gid) => {
    const n = panelInfo.filter((x) => x.el.groupId === gid).length || 1;
    gc.multiplyScalar(1 / n);
  });
  const connectorCheck = (c) => {
    const Cpos = wpos(c), Cq = wq(c);
    const screw = new THREE.Vector3(0, 0, 1).applyQuaternion(Cq);
    const drill = c.type === 'confirmat' ? screw.clone().negate() : screw;
    const spec = connectorSpec(c);
    const res = { bolt: false, cam: false, camOuter: false, camThin: false, glass: false, edge: 999, through: 0 };
    panelInfo.forEach(({ el: p, pos: Ppos, q: Pq, invQ }) => {
      const w = p.width || 0, h = p.height || 0, t = p.thickness || 18;
      if (!w || !h) return;
      const cLocal = Cpos.clone().sub(Ppos).applyQuaternion(invQ);
      const dLocal = drill.clone().applyQuaternion(invQ).normalize();
      if (c.type === 'through') {
        // połączenie przelotowe: śruba przechodzi na wylot przez każdą płytę, którą przecina
        let hit = false;
        if (Math.abs(dLocal.z) > 0.75) {
          if (Math.abs(cLocal.x) <= w / 2 - 1 && Math.abs(cLocal.y) <= h / 2 - 1 && Math.abs(cLocal.z) <= t / 2 + 12) {
            hit = true;
            res.edge = Math.min(res.edge, w / 2 - Math.abs(cLocal.x), h / 2 - Math.abs(cLocal.y));
          }
        } else if (Math.abs(dLocal.x) > 0.75) {
          if (Math.abs(cLocal.y) <= h / 2 - 1 && Math.abs(cLocal.z) <= t / 2 + 1 && Math.abs(cLocal.x) <= w / 2 + 24) {
            hit = true;
            res.edge = Math.min(res.edge, h / 2 - Math.abs(cLocal.y), t / 2 - Math.abs(cLocal.z));
          }
        } else if (Math.abs(dLocal.y) > 0.75) {
          if (Math.abs(cLocal.x) <= w / 2 - 1 && Math.abs(cLocal.z) <= t / 2 + 1 && Math.abs(cLocal.y) <= h / 2 + 24) {
            hit = true;
            res.edge = Math.min(res.edge, w / 2 - Math.abs(cLocal.x), t / 2 - Math.abs(cLocal.z));
          }
        }
        if (hit) {
          res.bolt = true;
          res.through += 1;
          if (p.materialId === 'm-glass4' || p.materialId === 'm-mirror' || t < 8) res.glass = true;
        }
        return;
      }
      if (c.type === 'eccentric') {
        // S173 (Minifix 15): płyta B (z krawędzią) ma tunel Ø8×34 w KRAWĘDZI i kieszeń Ø15×14 w LICU od wnętrza
        // (środek 34 mm od krawędzi, na osi tunelu); płyta A ma w LICU śrubę Ø5×12 + 2× Ø8 na kołki.
        const glassPanel = p.materialId === 'm-glass4' || p.materialId === 'm-mirror' || t < 8;
        const lay = eccentricCamLayout(p, c);
        if (lay) {
          res.bolt = true;
          res.edge = Math.min(res.edge, w / 2 - Math.abs(lay.pocket[0]) - spec.camDia / 2, h / 2 - Math.abs(lay.pocket[1]) - spec.camDia / 2);
          if (glassPanel) res.glass = true;
          if (lay.validPocket) {
            res.cam = true;
            if (t < spec.camDepth + 1) res.camThin = true;
            const faceN = new THREE.Vector3(0, 0, lay.faceSign).applyQuaternion(Pq);
            const gid = p.groupId;
            if (gid && groupCenters.has(gid)) {
              const toCenter = groupCenters.get(gid).clone().sub(Ppos);
              if (faceN.dot(toCenter) < 0) res.camOuter = true;
            }
          }
        } else if (Math.abs(dLocal.z) > 0.75) {
          // płyta A: śruba Ø5×12 w LICU (bez tunelu)
          const faceS = Math.sign(cLocal.z || 1);
          const inward = dLocal.z * (-faceS);
          const nearFace = Math.abs(cLocal.x) <= w / 2 - 1 && Math.abs(cLocal.y) <= h / 2 - 1 && Math.abs(Math.abs(cLocal.z) - t / 2) <= 10;
          if (nearFace && inward > 0.75) {
            res.bolt = true;
            res.edge = Math.min(res.edge, w / 2 - Math.abs(cLocal.x), h / 2 - Math.abs(cLocal.y));
            if (glassPanel) res.glass = true;
          }
        }
        return;
      }
      if (Math.abs(dLocal.z) > 0.75) {
        const faceS = Math.sign(cLocal.z || 1);
        const inward = dLocal.z * (-faceS); // wiercenie w głąb płyty od strony łącznika
        const nearFace = Math.abs(cLocal.x) <= w / 2 - 1 && Math.abs(cLocal.y) <= h / 2 - 1 && Math.abs(Math.abs(cLocal.z) - t / 2) <= 10;
        if (nearFace && (c.type !== 'eccentric' || inward > 0.75)) {
          res.bolt = true; // mimośród: otwór ślepy wystarczy
          res.edge = Math.min(res.edge, w / 2 - Math.abs(cLocal.x), h / 2 - Math.abs(cLocal.y));
          if (p.materialId === 'm-glass4' || p.materialId === 'm-mirror' || t < 8) res.glass = true;
        }
      } else if (Math.abs(dLocal.x) > 0.75) {
        const edgeSx = Math.sign(cLocal.x || 1);
        const distEdge = Math.abs(cLocal.x) - w / 2;
        const into = dLocal.x * (-edgeSx);
        if (into > 0.75 && distEdge >= -10 && distEdge <= t + 12 && Math.abs(cLocal.y) <= h / 2 - 1 && Math.abs(cLocal.z) <= t / 2 + 1) {
          res.bolt = true;
          res.edge = Math.min(res.edge, h / 2 - Math.abs(cLocal.y), t / 2 - Math.abs(cLocal.z));
          if (p.materialId === 'm-glass4' || p.materialId === 'm-mirror' || t < 8) res.glass = true;
        }
      } else if (Math.abs(dLocal.y) > 0.75) {
        const edgeSy = Math.sign(cLocal.y || 1);
        const distEdge = Math.abs(cLocal.y) - h / 2;
        const into = dLocal.y * (-edgeSy);
        if (into > 0.75 && distEdge >= -10 && distEdge <= t + 12 && Math.abs(cLocal.x) <= w / 2 - 1 && Math.abs(cLocal.z) <= t / 2 + 1) {
          res.bolt = true;
          res.edge = Math.min(res.edge, w / 2 - Math.abs(cLocal.x), t / 2 - Math.abs(cLocal.z));
          if (p.materialId === 'm-glass4' || p.materialId === 'm-mirror' || t < 8) res.glass = true;
        }
      }
    });
    return res;
  };
  conns.forEach((c) => {
    const rep = connectorCheck(c);
    if (!rep.bolt) issues.push({ kind: 'warning', elId: c.id, text: t('drc.connNoHole') + ': „' + c.name + '”' });
    if (c.type === 'through' && rep.bolt && rep.through < 2) {
      const oneCalc = t('drc.throughOneCalc').split('{n}').join(String(rep.through));
      const oneFix = t('drc.throughOneFix').split('{alt}').join(t('hw.confirmat'));
      issues.push({ kind: 'warning', elId: c.id, text: t('drc.throughOne') + ': „' + c.name + '” — ' + throughLabel(c) + ' (' + oneCalc + '; ' + oneFix + ')' });
    }
    if (c.type === 'eccentric' && !rep.cam) issues.push({ kind: 'error', elId: c.id, text: t('drc.eccNoCam') + ': „' + c.name + '”' });
    if (c.type === 'eccentric' && rep.cam && rep.camOuter) issues.push({ kind: 'error', elId: c.id, text: t('drc.eccCamOuter') + ': „' + c.name + '”' });
    if (rep.glass) issues.push({ kind: 'error', elId: c.id, text: t('drc.connGlass') + ': „' + c.name + '”' });
    if (rep.camThin) issues.push({ kind: 'warning', elId: c.id, text: t('drc.camThinPanel') + ': „' + c.name + '”' });
    if (rep.bolt && rep.edge < 6) issues.push({ kind: 'warning', elId: c.id, text: t('drc.connNearEdge') + ': „' + c.name + '” (' + Math.round(rep.edge) + ' mm)' });
  });
  // 2c) Zdublowane łączniki (dwa w tym samym miejscu)
  for (let i = 0; i < conns.length; i++) {
    for (let j = i + 1; j < conns.length; j++) {
      const a = conns[i], b = conns[j];
      const dx = (a.transform.x || 0) - (b.transform.x || 0), dy = (a.transform.y || 0) - (b.transform.y || 0), dz = (a.transform.z || 0) - (b.transform.z || 0);
      if (Math.hypot(dx, dy, dz) < 12) issues.push({ kind: 'warning', elId: a.id, text: t('drc.connDuplicate') + ': „' + a.name + '”' });
    }
  }

  // 3) Małe szczeliny między płytami (prawie styk, ale nie dotyka)
  const gapMin = 0.1, gapMax = 3;
  const isCountertop = (e) => {
    const g = store.getGroup(e.groupId);
    const k = g && g.assembly && g.assembly.kind;
    return k === 'blat' || k === 'blat-narozny'; // blat kładziony na korpusie ma celowy 1 mm luzu montażowego
  };
  const isMoving = (e) => e.type === 'drawer' || (e.type === 'door' && e.doorType === 'sliding') || isCountertop(e);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (isMoving(a.el) || isMoving(b.el)) continue; // szuflady/drzwi przesuwne mają luz roboczy
      const g = [
        Math.max(a.b.min.x, b.b.min.x) - Math.min(a.b.max.x, b.b.max.x),
        Math.max(a.b.min.y, b.b.min.y) - Math.min(a.b.max.y, b.b.max.y),
        Math.max(a.b.min.z, b.b.min.z) - Math.min(a.b.max.z, b.b.max.z)
      ];
      const overlapCount = g.filter((v) => v < -eps).length;
      const gapCount = g.filter((v) => v >= gapMin && v <= gapMax).length;
      if (overlapCount >= 2 && gapCount >= 1) {
        issues.push({ kind: 'warning', elId: a.el.id, text: t('drc.gap') + ': „' + a.el.name + '" ↔ „' + b.el.name + '"' });
      }
    }
  }

  // 3b) Wąskie przejścia między meblami (ergonomia) — luka 20..600 mm między dwoma meblami
  const gBoxes = [];
  (store.state.groups || []).forEach((g) => {
    const b = new THREE.Box3();
    let any = false;
    store.state.elements.forEach((e) => {
      if (e.groupId !== g.id) return;
      if (['panel', 'door', 'drawer', 'frame'].indexOf(e.type) < 0) return;
      const bx = box(e.id);
      if (bx) { b.union(bx); any = true; }
    });
    if (!any || b.isEmpty()) return;
    const gw = b.max.x - b.min.x, gd = b.max.z - b.min.z, gh = b.max.y - b.min.y;
    if (gw < 500 && gd < 500) return; // małe sprzęty (krzesła, lampki) pomijamy
    if (gh < 500) return;
    if (b.min.y > 1000) return; // szafki wiszące / dekoracje nad blatem nie zwężają przejścia w planie
    gBoxes.push({ g, b });
  });
  for (let i = 0; i < gBoxes.length; i++) {
    for (let j = i + 1; j < gBoxes.length; j++) {
      const a = gBoxes[i].b, b = gBoxes[j].b;
      const ovx = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
      const ovz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
      let gap = null;
      if (ovz > 300) {
        const gx = Math.max(a.min.x, b.min.x) - Math.min(a.max.x, b.max.x);
        if (gx >= 20 && gx < 600) gap = gx;
      }
      if (gap == null && ovx > 300) {
        const gz = Math.max(a.min.z, b.min.z) - Math.min(a.max.z, b.max.z);
        if (gz >= 20 && gz < 600) gap = gz;
      }
      if (gap != null) {
        const nm = (x) => (x.g.name || (x.g.assembly && x.g.assembly.kind) || 'meble');
        issues.push({ kind: 'warning', groupId: gBoxes[i].g.id, text: t('drc.passage') + ': „' + nm(gBoxes[i]) + '” ↔ „' + nm(gBoxes[j]) + '” (' + Math.round(gap) + ' mm)' });
      }
    }
  }

  // 3c) Droga od drzwi: czy z wejścia da się dojść do przodu każdego dużego mebla
  // (siatka 10 cm, BFS, przeszkody = bryły na podłodze, min. przejście ~70 cm).
  if (store.room && store.room.width > 0 && store.room.depth > 0) {
    const rwR = store.room.width, rdR = store.room.depth;
    const OPEN_ZONE = 900;
    const entrances = [];
    (store.openings || []).forEach((o) => {
      if (o.type !== 'door' && o.type !== 'garage') return;
      if (o.wall === 'roof') return;
      const pos = o.pos || 0.5;
      const alongX = o.wall === 'front' || o.wall === 'back';
      const len = alongX ? rwR : rdR;
      const c = (pos - 0.5) * len;
      const wDoor = Number(o.w) || (o.type === 'garage' ? 2600 : 900);
      if (o.wall === 'front') entrances.push({ minX: c - wDoor / 2, maxX: c + wDoor / 2, minZ: rdR / 2 - OPEN_ZONE, maxZ: rdR / 2, along: 'x' });
      else if (o.wall === 'back') entrances.push({ minX: c - wDoor / 2, maxX: c + wDoor / 2, minZ: -rdR / 2, maxZ: -rdR / 2 + OPEN_ZONE, along: 'x' });
      else if (o.wall === 'left') entrances.push({ minX: -rwR / 2, maxX: -rwR / 2 + OPEN_ZONE, minZ: c - wDoor / 2, maxZ: c + wDoor / 2, along: 'z' });
      else if (o.wall === 'right') entrances.push({ minX: rwR / 2 - OPEN_ZONE, maxX: rwR / 2, minZ: c - wDoor / 2, maxZ: c + wDoor / 2, along: 'z' });
    });
    // Drzwi pomieszczeń (skrzydła bez grupy) — strefa wejścia po obu stronach otworu.
    store.state.elements.forEach((el) => {
      if (el.type !== 'door' || el.groupId) return;
      const rx = (el.transform && el.transform.x) || 0, rz = (el.transform && el.transform.z) || 0;
      const ry = (el.transform && el.transform.ry) || 0;
      const w = Number(el.width) || 0;
      if (!w) return;
      if (Math.abs(Math.cos(ry)) >= 0.7) entrances.push({ minX: rx - w / 2, maxX: rx + w / 2, minZ: rz - 450, maxZ: rz + 450, along: 'x' });
      else entrances.push({ minX: rx - 450, maxX: rx + 450, minZ: rz - w / 2, maxZ: rz + w / 2, along: 'z' });
    });
    if (entrances.length) {
      const floorMap = new Map();
      const addFloor = (key, b, extra) => {
        const it = floorMap.get(key);
        if (!it) {
          floorMap.set(key, { minX: b.min.x, maxX: b.max.x, minY: b.min.y, maxY: b.max.y, minZ: b.min.z, maxZ: b.max.z, extra });
        } else {
          it.minX = Math.min(it.minX, b.min.x); it.maxX = Math.max(it.maxX, b.max.x);
          it.minY = Math.min(it.minY, b.min.y); it.maxY = Math.max(it.maxY, b.max.y);
          it.minZ = Math.min(it.minZ, b.min.z); it.maxZ = Math.max(it.maxZ, b.max.z);
        }
      };
      store.state.elements.forEach((el) => {
        if (isConnType(el.type)) return;
        if (el.type === 'door' && !el.groupId) return; // skrzydło drzwi pomieszczenia (nie mebel)
        if (el.flat || el.hanging || el.noCollide) return;
        if (el.type === 'appliance') {
          if (WALL_ELECTRIC_APPLIANCES.indexOf(el.appliance) >= 0) return;
          if (INTERNAL_APPLIANCES.indexOf(el.appliance) >= 0) return;
          if (el.appliance === 'roller' || el.appliance === 'blinds' || el.appliance === 'curtains') return;
        }
        const b = box(el.id);
        if (!b) return;
        const bh = b.max.y - b.min.y;
        if (b.min.y > 200 || bh < 200) return; // wiszące / na blacie / dywany nie blokują podłogi
        if (el.groupId) addFloor(el.groupId, b, null);
        else addFloor('e:' + el.id, b, el);
      });
      const reachObstacles = [];
      floorMap.forEach((b, key) => {
        const ow = b.maxX - b.minX, od = b.maxZ - b.minZ;
        // Małe meble (krzesła, szafki nocne) nie tworzą ścian — jak w regule drc.passage.
        if (key.indexOf('e:') !== 0 && ow < 500 && od < 500) return;
        if (ow < 300 && od < 300) return;
        if (key.indexOf('e:') === 0) {
          const el = b.extra;
          const nm = String((el && (el.name || el.model || el.appliance)) || '');
          // Ruchome krzesła/fotele (dekoracje) nie zamykają przejścia.
          if (/fotel|krzes|chair|seat|siedz/i.test(nm) && Math.max(ow, od) < 1200) return;
        }
        reachObstacles.push({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ });
      });
      (store.planWalls || []).forEach((pw) => {
        if (pw.lintel) return;
        const wt = (pw.t || 120) / 2;
        reachObstacles.push({
          minX: Math.min(pw.x1, pw.x2) - wt, maxX: Math.max(pw.x1, pw.x2) + wt,
          minZ: Math.min(pw.z1, pw.z2) - wt, maxZ: Math.max(pw.z1, pw.z2) + wt
        });
      });
      const gById = new Map();
      (store.state.groups || []).forEach((g) => gById.set(g.id, g));
      const NO_ACCESS_KINDS = ['lamele', 'panel-tv', 'blat', 'blat-narozny', 'polka-wiszaca', 'szafka-wiszaca'];
      const ANY_SIDE_KINDS = ['stol'];
      const targets = [];
      floorMap.forEach((b, key) => {
        const bw = b.maxX - b.minX, bd = b.maxZ - b.minZ, bhh = b.maxY - b.minY;
        if (key.indexOf('e:') === 0) {
          const el = b.extra;
          if (!el) return;
          if (Math.max(bw, bd) < 1200) return; // duże samodzielne dekoracje (np. kanapa, fotel XL)
          if (bhh < 400) return;
          const ry = (el.transform && el.transform.ry) || 0;
          targets.push({ key, label: el.name || el.model || el.appliance || 'dekoracja', elId: el.id, minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, frontX: Math.sin(ry), frontZ: Math.cos(ry) });
          return;
        }
        const g = gById.get(key);
        const kind = g && g.assembly && g.assembly.kind;
        if (NO_ACCESS_KINDS.indexOf(kind) >= 0) return;
        if (Math.max(bw, bd) < 600) return;
        if (bhh < 400) return;
        const rot = g && g.assembly && Number.isFinite(Number(g.assembly.rotation)) ? Number(g.assembly.rotation) : null;
        let fx, fz;
        if (rot != null) {
          const a = rot * Math.PI / 180;
          fx = -Math.sin(a); fz = Math.cos(a);
        } else {
          const dWalls = [
            { d: b.minX + rwR / 2, fx: 1, fz: 0 },
            { d: rwR / 2 - b.maxX, fx: -1, fz: 0 },
            { d: b.minZ + rdR / 2, fx: 0, fz: 1 },
            { d: rdR / 2 - b.maxZ, fx: 0, fz: -1 }
          ].sort((p, q) => p.d - q.d);
          fx = dWalls[0].fx; fz = dWalls[0].fz;
        }
        targets.push({ key, label: (g && g.name) || kind || 'meble', groupId: key, minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, frontX: fx, frontZ: fz, anySide: ANY_SIDE_KINDS.indexOf(kind) >= 0 });
      });
      if (targets.length) {
        const rr = planReachability({ width: rwR, depth: rdR, obstacles: reachObstacles, entrances, targets, opts: { cell: 100, passage: 700, access: 700, wall: 20 } });
        rr.unreachable.forEach((tg) => {
          const issue = { kind: 'warning', text: t('drc.noAccess') + ': „' + tg.label + '”' };
          if (tg.groupId) issue.groupId = tg.groupId; else if (tg.elId) issue.elId = tg.elId;
          issues.push(issue);
        });
      }
    }
  }

  // 4) Drzwi otwierające się w stronę ściany (front skierowany do ściany, brak miejsca na otwarcie)
  if (store.room && store.room.width > 0 && store.room.depth > 0) {
    const hw = store.room.width / 2, hd = store.room.depth / 2;
    const margin = 80;
    store.state.elements.forEach((el) => {
      if (el.type !== 'door' || el.doorType === 'sliding' || el.doorType === 'flap') return;
      if ((el.hingeCount || 0) <= 0) return; // drzwi pomieszczenia (nie meblowe)
      const e = new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ');
      const front = new THREE.Vector3(0, 0, 1).applyEuler(e);
      const px = el.transform.x || 0, pz = el.transform.z || 0;
      const clearance = (el.width || 600) + margin;
      let toWall = false;
      if (front.z > 0.5 && (hd - pz) < clearance) toWall = true;
      else if (front.z < -0.5 && (pz + hd) < clearance) toWall = true;
      else if (front.x > 0.5 && (hw - px) < clearance) toWall = true;
      else if (front.x < -0.5 && (px + hw) < clearance) toWall = true;
      if (toWall) issues.push({ kind: 'warning', elId: el.id, text: t('drc.doorToWall') + ': „' + el.name + '"' });
    });
  }

  // 5) Pływające płyty (na wysokości, bez podparcia — spadłyby)
  boxes.forEach((x) => {
    const el = x.el;
    if (el.type !== 'panel') return;
    if (el.groupId) {
      const g = store.getGroup(el.groupId);
      if (g && g.assembly) return; // parametryczne zestawy są poprawne konstrukcyjnie
    }
    if (x.b.min.y <= eps + 1) return; // leży na podłodze
    if (el.groupId && isShelfPanel(el)) return; // S338: półka w grupie korpusu (na bolcach podpółkowych w bokach) — podparta
    let supported = false;
    for (const s of boxes) {
      if (s === x) continue;
      const topNear = Math.abs(s.b.max.y - x.b.min.y) <= 2;
      const ox = Math.min(x.b.max.x, s.b.max.x) - Math.max(x.b.min.x, s.b.min.x);
      const oz = Math.min(x.b.max.z, s.b.max.z) - Math.max(x.b.min.z, s.b.min.z);
      if (topNear && ox > eps && oz > eps) { supported = true; break; }
      // S338: płyta wciśnięta między boki (styk na krawędzi X/Z) też jest podparta — np. wierzch szafki bez pleców.
      const oy = Math.min(x.b.max.y, s.b.max.y) - Math.max(x.b.min.y, s.b.min.y);
      const sideTouch = (Math.abs(ox) <= 2 && oz > eps) || (Math.abs(oz) <= 2 && ox > eps);
      if (sideTouch && oy > eps && s.b.min.y <= x.b.min.y + 2) { supported = true; break; }
    }
    if (!supported) issues.push({ kind: 'warning', elId: el.id, text: t('drc.unsupported') + ': „' + el.name + '"' });
  });

  // 5b) Meble/dekoracje zasłaniające otwory (okna/drzwi) w ścianach pomieszczenia
  if (store.room && store.room.width > 0 && store.room.depth > 0 && (store.openings || []).length) {
    const rw = store.room.width, rd = store.room.depth;
    const allBoxes = [];
    store.state.elements.forEach((el) => {
      if (isConnType(el.type)) return;
      if (el.type === 'door') return; // skrzydła drzwi należą do otworu
      if (el.wallHung) return; // dekoracje wiszące na ścianie — osobna reguła 5e (wallOnOpening, bez progu minOvY)
      if (el.type === 'appliance' && (el.appliance === 'roller' || el.appliance === 'blinds' || el.appliance === 'curtains')) return; // rolety/żaluzje/zasłony mają zasłaniać okna
      const b = box(el.id);
      if (b) allBoxes.push({ el, b });
    });
    const near = (d) => d >= -25 && d <= 600; // odległość od płaszczyzny ściany w stronę wnętrza
    store.openings.forEach((o) => {
      if (o.type === 'roof') return;
      const alongX = o.wall === 'front' || o.wall === 'back';
      const len = alongX ? rw : rd;
      const c = ((o.pos || 0.5) - 0.5) * len;
      const wdims = o.type === 'window' ? windowDims(o) : null;
      const oLen = o.w || (o.type === 'garage' ? 2600 : (wdims ? wdims.w : 900));
      const c0 = c - oLen / 2, c1 = c + oLen / 2;
      const y0 = wdims ? wdims.sill : 0;
      const y1 = wdims ? (wdims.sill + wdims.h) : (o.type === 'garage' ? 2200 : 2000);
      allBoxes.forEach(({ el, b }) => {
        const u0 = alongX ? b.min.x : b.min.z;
        const u1 = alongX ? b.max.x : b.max.z;
        const ovU = Math.min(u1, c1) - Math.max(u0, c0);
        const ovY = Math.min(b.max.y, y1) - Math.max(b.min.y, y0);
        const minOvY = o.type === 'window' ? 300 : 100; // parapet/nad blatem nie zasłania okna
        if (ovU <= 10 || ovY <= minOvY) return;
        let dist;
        if (o.wall === 'front') dist = rd / 2 - b.min.z;
        else if (o.wall === 'back') dist = b.max.z + rd / 2;
        else if (o.wall === 'left') dist = b.min.x + rw / 2;
        else dist = rw / 2 - b.max.x;
        if (!near(dist)) return;
        const label = o.type === 'window' ? t('room.window') : (o.type === 'garage' ? t('room.garage') : t('room.door'));
        issues.push({ kind: 'warning', elId: el.id, text: t('drc.blocksOpening') + ': „' + el.name + '” — ' + label });
      });
    });
  }

  // 5e) Dekoracje wiszące na ścianie (el.wallHung) nie mogą wisieć na otworze (okno/drzwi/garaz) w tej samej ścianie
  // ani wchodzić w skos dachu (okna dachowe leżą w połaci). Pełny obrys obrazu [x±w/2, y±h/2] vs otwór — bez progu 300 mm.
  if (store.room && store.room.width > 0 && store.room.depth > 0) {
    const opts = { slope: store.slope || 0, slopeAngle: store.slopeAngle || 40 };
    store.state.elements.forEach((el) => {
      if (!el.wallHung || !el.transform) return;
      const conflicts = wallHangOpeningConflicts(store.room, el, store.openings, opts);
      if (!conflicts.length) return;
      const labels = [];
      let slope = false;
      conflicts.forEach((c) => {
        if (c.type === 'slope') { slope = true; return; }
        const lab = c.type === 'window' ? t('room.window') : (c.type === 'garage' ? t('room.garage') : t('room.door'));
        if (labels.indexOf(lab) < 0) labels.push(lab);
      });
      if (labels.length) issues.push({ kind: 'error', elId: el.id, text: t('drc.wallOnOpening') + ': „' + el.name + '” — ' + labels.join(', ') });
      if (slope) issues.push({ kind: 'error', elId: el.id, text: t('drc.wallOnSlope') + ': „' + el.name + '”' });
    });
  }

  // 5c) Gniazdka / przełączniki (dekoracje elektryczne) nie mogą być na drzwiach ani oknach
  if (store.room && store.room.width > 0 && store.room.depth > 0 && (store.openings || []).length) {
    const rwE = store.room.width, rdE = store.room.depth;
    const elec = [];
    store.state.elements.forEach((el) => {
      if (el.type === 'appliance' && ['socket', 'socket2', 'switch', 'switch2', 'socket-switch'].indexOf(el.appliance) >= 0) {
        const b = box(el.id);
        if (b) elec.push({ el, b });
      }
    });
    const nearPlane = (d) => d >= -40 && d <= 90;
    store.openings.forEach((o) => {
      if (o.type === 'roof') return;
      const alongX = o.wall === 'front' || o.wall === 'back';
      const len = alongX ? rwE : rdE;
      const c = ((o.pos || 0.5) - 0.5) * len;
      const wdims = o.type === 'window' ? windowDims(o) : null;
      const oLen = o.w || (o.type === 'garage' ? 2600 : (wdims ? wdims.w : 900));
      const c0 = c - oLen / 2, c1 = c + oLen / 2;
      const y0 = wdims ? wdims.sill : 0;
      const y1 = wdims ? (wdims.sill + wdims.h) : (o.type === 'garage' ? 2200 : 2000);
      const label = o.type === 'window' ? t('room.window') : (o.type === 'garage' ? t('room.garage') : t('room.door'));
      elec.forEach(({ el, b }) => {
        const u0 = alongX ? b.min.x : b.min.z, u1 = alongX ? b.max.x : b.max.z;
        if (Math.min(u1, c1) - Math.max(u0, c0) <= 8) return;
        if (Math.min(b.max.y, y1) - Math.max(b.min.y, y0) <= 30) return;
        let dist;
        if (o.wall === 'front') dist = rdE / 2 - b.min.z;
        else if (o.wall === 'back') dist = b.max.z + rdE / 2;
        else if (o.wall === 'left') dist = b.min.x + rwE / 2;
        else dist = rwE / 2 - b.max.x;
        if (!nearPlane(dist)) return;
        issues.push({ kind: 'warning', code: 'socket_on_opening', elId: el.id, text: t('drc.socketOnOpening') + ': „' + el.name + '” — ' + label });
      });
    });
  }

  // 5d) Gniazdka / przełączniki nie mogą być na drzwiach pomieszczenia (skrzydło drzwi = otwór drzwiowy)
  {
    const elec2 = [];
    store.state.elements.forEach((el) => {
      if (el.type === 'appliance' && ['socket', 'socket2', 'switch', 'switch2', 'socket-switch'].indexOf(el.appliance) >= 0) {
        const b = box(el.id);
        if (b) elec2.push({ el, b });
      }
    });
    if (elec2.length) {
      store.state.elements.forEach((d) => {
        if (d.type !== 'door' || d.groupId) return; // drzwi pomieszczenia (nie meblowe)
        const doorObj = { x: d.transform.x || 0, z: d.transform.z || 0, y: d.transform.y || 0, width: d.width || 0, height: d.height || 0, thickness: d.thickness || 40, ry: d.transform.ry || 0 };
        elec2.forEach(({ el, b }) => {
          if (!electricalBoxOnDoor(b, doorObj)) return;
          issues.push({ kind: 'warning', code: 'socket_on_door', elId: el.id, text: t('drc.socketOnDoor') + ': „' + el.name + '” — ' + t('room.door') + ' „' + d.name + '”' });
        });
      });
    }
  }

  // 5d2) S628: gniazdka/przełączniki nachodzące na meble (korpusy, drzwi, szuflady, ramy)
  {
    const elec3 = [];
    store.state.elements.forEach((el) => {
      if (el.type === 'appliance' && WALL_ELECTRIC_APPLIANCES.indexOf(el.appliance) >= 0) {
        const b = box(el.id);
        if (b) elec3.push({ el, b });
      }
    });
    if (elec3.length && boxes.length) {
      const hitsBy = new Map();
      socketFurnitureClashes(elec3, boxes).forEach(({ socket, furniture: fe }) => {
        const g = fe.groupId ? store.getGroup(fe.groupId) : null;
        const nm = (g && g.name) || fe.name || 'mebel';
        const names = hitsBy.get(socket.id) || [];
        if (names.indexOf(nm) < 0) names.push(nm);
        hitsBy.set(socket.id, names);
      });
      elec3.forEach(({ el }) => {
        const names = hitsBy.get(el.id);
        if (names && names.length) issues.push({ kind: 'warning', code: 'socket_on_furniture', elId: el.id, text: t('drc.socketOnFurniture') + ': „' + el.name + '” × „' + names.join('”, „') + '”' });
      });
    }
  }

  // 5g) S628: kafelki / pas płytek poza zabudową (ściana bez szafek)
  {
    const wb = store.wallBand;
    if (wb && wb.enabled) {
      tilesOutsideCabinets(wb, store.room, boxes).forEach((it) => {
        issues.push({ kind: 'warning', code: 'tiles_outside_cabinets', text: t('drc.tilesOutside') + ' — ' + t('drc.wall.' + it.wall) });
      });
    }
  }

  // 5f) S248: kran/bateria (także bateria wbudowana w zlew) nie może przechodzić przez parapet ani otwór okna
  if (store.room && store.room.width > 0 && store.room.depth > 0 && (store.openings || []).length) {
    const wins = (store.openings || []).filter((o) => o && o.type === 'window');
    if (wins.length) {
      const sillBoards = [];
      store.state.elements.forEach((el) => {
        if (!el || el.type !== 'panel') return;
        const pb = box(el.id);
        if (pb) sillBoards.push(pb);
      });
      store.state.elements.forEach((el) => {
        if (!el || el.type !== 'appliance' || (el.appliance !== 'faucet' && el.appliance !== 'sink')) return;
        const g = elementGroups.get(el.id);
        if (!g) return;
        const fb = faucetPartBox(g);
        if (!fb) return;
        let hit = false;
        for (const o of wins) {
          if (faucetThroughWindow(fb, o, store.room)) { hit = true; break; }
          for (const pb of sillBoards) {
            if (faucetHitsSillBoard(fb, pb, o, store.room)) { hit = true; break; }
          }
          if (hit) break;
        }
        if (hit) issues.push({ kind: 'error', elId: el.id, text: t('drc.faucetSill') + ': „' + el.name + '” — ' + t('room.window') });
      });
    }
  }

  // 6) Szerokie drzwi (długie ramię — ryzyko zwisania, zalecane 3 zawiasy)
  store.state.elements.forEach((el) => {
    if (el.type !== 'door' || el.doorType === 'sliding' || el.doorType === 'flap') return;
    const hc = el.hingeCount || 0;
    if (hc <= 0) return; // drzwi pomieszczenia (bez zawiasów meblowych)
    if ((el.width || 0) > 650 && hc < 3) issues.push({ kind: 'warning', elId: el.id, text: t('drc.doorWide') + ': „' + el.name + '" (' + Math.round(el.width) + ' mm)' });
  });

  // 7) Poza pomieszczeniem / poniżej podłogi (wszystkie elementy poza łącznikami i skrzydłami drzwi)
  const roomBoxes = [];
  store.state.elements.forEach((el) => {
    if (isConnType(el.type) || el.type === 'door') return;
    const b = box(el.id);
    if (b) roomBoxes.push({ el, b });
  });
  if (store.room && store.room.width > 0 && store.room.depth > 0) {
    const hw = store.room.width / 2, hd = store.room.depth / 2;
    roomBoxes.forEach(({ el, b }) => {
      const isSolid = ['panel', 'door', 'drawer', 'frame'].indexOf(el.type) >= 0;
      const tol = isSolid ? 15 : 120; // dywany/obrazy mogą lekko wchodzić w ścianę
      if (b.max.x > hw + tol || b.min.x < -hw - tol || b.max.z > hd + tol || b.min.z < -hd - tol) {
        issues.push({ kind: 'warning', elId: el.id, text: t('drc.outOfRoom') + ': „' + el.name + '”' });
      }
    });
  }
  roomBoxes.forEach(({ el, b }) => {
    if (b.min.y < -2) issues.push({ kind: 'warning', elId: el.id, text: t('drc.belowFloor') + ': „' + el.name + '”' });
  });

  // 8) Wysokie i wąskie meble — ryzyko wywrócenia (mocowanie do ściany)
  const wallHung = ['szafka-wiszaca', 'polka-wiszaca', 'lamele', 'witryna'];
  (store.state.groups || []).forEach((g) => {
    const kind = g.assembly && g.assembly.kind;
    if (wallHung.indexOf(kind) >= 0) return;
    const gb = new THREE.Box3();
    let any = false;
    store.state.elements.forEach((el) => {
      if (el.groupId !== g.id) return;
      if (isConnType(el.type) || ['model', 'appliance', 'decor', 'decoration'].indexOf(el.type) >= 0) return;
      const b = box(el.id);
      if (b) { gb.union(b); any = true; }
    });
    if (!any || gb.isEmpty()) return;
    const gh = gb.max.y - gb.min.y, gd = Math.min(gb.max.z - gb.min.z, gb.max.x - gb.min.x);
    if (gh >= 1200 && gd > 0 && gd < gh * 0.45) {
      const nm = g.name || kind || 'meble';
      issues.push({ kind: 'warning', groupId: g.id, text: t('drc.tipOver') + ': „' + nm + '” (' + Math.round(gh) + ' mm)' });
    }
  });

  // 9) Zbyt szerokie półki (ugięcie) — > 900 mm
  panelsAll.forEach((el) => {
    if (!/półk|shelf/i.test(el.name || '')) return;
    if ((el.width || 0) <= 900) return;
    const g = store.getGroup(el.groupId);
    const gname = g ? ((g.assembly && g.assembly.kind) || g.name || '') : '';
    issues.push({ kind: 'warning', elId: el.id, text: t('drc.shelfSpan') + ': „' + el.name + '” (' + Math.round(el.width) + ' mm)' + (gname ? ' — ' + gname : '') });
  });

  // 10) Za mało zawiasów (wysokie skrzydła)
  store.state.elements.forEach((el) => {
    if (el.type !== 'door' || el.doorType === 'sliding' || el.doorType === 'flap') return;
    const hc = el.hingeCount || 0;
    if (hc <= 0) return; // drzwi pomieszczenia (bez zawiasów meblowych)
    const need = hingeCountForDoor(el); // S267: wg wysokości i szerokości skrzydła + 2 dla szafek wiszących
    if (hc < need) issues.push({ kind: 'warning', elId: el.id, text: t('drc.hingesNeeded') + ': „' + el.name + '” (' + hc + '/' + need + ')' });
  });

  // 11) Kolizje przy otwieraniu: szuflady i drzwi meblowe wchodzące w inne grupy mebli
  const elemLabelFor = (ob) => {
    const g = ob.el.groupId ? store.getGroup(ob.el.groupId) : null;
    return g && g.name ? g.name : (ob.el.name || 'mebel');
  };
  store.state.elements.forEach((el) => {
    if (el.type !== 'drawer') return;
    const w = el.width || 0, h = el.height || 0;
    if (!w || !h) return;
    const depth = el.depth || 300;
    const travel = depth * 0.6; // wysuw ~0.55-0.7 głębokości korpusu (długość prowadnicy)
    const ft = el.frontThickness || 18;
    // S276: szuflada wpuszczona (drawerMount 'inset') ma lico frontu cofniete o grubosc plyty (transform.z = D/2 - t),
    // wiec zakres wysuwu liczymy od wewnetrznej strony frontu (0), a nie od lica nakladanego (ft).
    const zFront = el.dimsV === 2 ? (el.drawerMount === 'inset' ? 0 : ft) : (depth / 2 + ft);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ'));
    const pos = new THREE.Vector3(el.transform.x || 0, el.transform.y || 0, el.transform.z || 0);
    const wb = new THREE.Box3();
    [-w / 2, w / 2].forEach((x) => [-h / 2, h / 2].forEach((y) => [zFront, zFront + travel].forEach((z) => {
      wb.expandByPoint(new THREE.Vector3(x, y, z).applyQuaternion(q).add(pos));
    })));
    const names = [];
    boxes.forEach((ob) => {
      if (ob.el.id === el.id) return;
      if (!ob.el.groupId) return; // tylko inne grupy mebli (pomijamy m.in. skrzydła drzwi pomieszczenia)
      if (el.groupId && ob.el.groupId === el.groupId) return;
      const ovx = Math.min(wb.max.x, ob.b.max.x) - Math.max(wb.min.x, ob.b.min.x);
      const ovy = Math.min(wb.max.y, ob.b.max.y) - Math.max(wb.min.y, ob.b.min.y);
      const ovz = Math.min(wb.max.z, ob.b.max.z) - Math.max(wb.min.z, ob.b.min.z);
      if (ovx > 10 && ovy > 10 && ovz > 10) {
        const nm = elemLabelFor(ob);
        if (names.indexOf(nm) < 0) names.push(nm);
      }
    });
    if (names.length) issues.push({ kind: 'warning', elId: el.id, text: t('drc.drawerHits') + ': „' + el.name + '” – „' + names.join('”, „') + '”' });
  });

  store.state.elements.forEach((el) => {
    if (el.type !== 'door' || el.doorType === 'sliding' || el.doorType === 'pullout' || el.doorType === 'flap') return;
    if ((el.hingeCount || 0) <= 0) return; // drzwi pomieszczenia (bez zawiasów meblowych)
    const w = el.width || 0, h = el.height || 0, th = el.thickness || 18;
    if (!w || !h) return;
    const sign = el.hingeSide === 'right' ? 1 : -1;
    const ang = sign * Math.PI / 2; // skrzydło otwarte o 90° (jak w animacji)
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const hx = sign * (w / 2), hz = 0;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ'));
    const pos = new THREE.Vector3(el.transform.x || 0, el.transform.y || 0, el.transform.z || 0);
    const wb = new THREE.Box3();
    [-w / 2, w / 2].forEach((x) => [-h / 2, h / 2].forEach((y) => [-th / 2, th / 2].forEach((z) => {
      const dx = x - hx, dz = z - hz;
      const rx = dx * ca + dz * sa + hx;
      const rz = -dx * sa + dz * ca + hz;
      wb.expandByPoint(new THREE.Vector3(rx, y, rz).applyQuaternion(q).add(pos));
    })));
    const names = [];
    boxes.forEach((ob) => {
      if (ob.el.id === el.id) return;
      if (!ob.el.groupId) return; // tylko inne grupy mebli (pomijamy m.in. skrzydła drzwi pomieszczenia)
      if (el.groupId && ob.el.groupId === el.groupId) return;
      const ovx = Math.min(wb.max.x, ob.b.max.x) - Math.max(wb.min.x, ob.b.min.x);
      const ovy = Math.min(wb.max.y, ob.b.max.y) - Math.max(wb.min.y, ob.b.min.y);
      const ovz = Math.min(wb.max.z, ob.b.max.z) - Math.max(wb.min.z, ob.b.min.z);
      if (ovx > 10 && ovy > 10 && ovz > 10) {
        const nm = elemLabelFor(ob);
        if (names.indexOf(nm) < 0) names.push(nm);
      }
    });
    if (names.length) issues.push({ kind: 'warning', elId: el.id, text: t('drc.doorOpenHits') + ': „' + el.name + '” – „' + names.join('”, „') + '”' });
  });

  // 11b) Kolizje dekoracji z meblami (np. kanapa nachodząca na szafkę)
  {
    const decorBoxes = store.state.elements.filter((e) => isDecorationElement(e)).map((e) => ({ el: e, b: box(e.id) })).filter((x) => x.b);
    if (decorBoxes.length) {
      const clashes = decorFurnitureClashes(decorBoxes, boxes);
      const namesByDecor = new Map();
      clashes.forEach(({ decor, furniture }) => {
        const g = furniture.groupId ? store.getGroup(furniture.groupId) : null;
        const nm = (g && g.name) || furniture.name || 'mebel';
        const names = namesByDecor.get(decor.id) || [];
        if (names.indexOf(nm) < 0) names.push(nm);
        namesByDecor.set(decor.id, names);
      });
      store.state.elements.forEach((el) => {
        const names = namesByDecor.get(el.id);
        if (names && names.length) {
          issues.push({ kind: 'error', elId: el.id, text: t('drc.decorHits') + ': „' + el.name + '” × „' + names.join('”, „') + '”' });
        }
      });
    }
  }

  // 11b2) S628: dekoracje na blacie — kolizje między sobą i ze zlewem/płytą
  {
    const decorAll = store.state.elements.filter((e) => isDecorationElement(e) && !e.noCollide)
      .map((e) => ({ el: e, b: box(e.id) })).filter((x) => x.b);
    const counters = boxes.filter((x) => x.el && x.el.type === 'panel' && !x.el.light && (x.el.isCountertop || /^(blat|countertop)/i.test(String(x.el.name || ''))));
    if (decorAll.length && counters.length) {
      const hobs = store.state.elements.filter((e) => e && e.type === 'appliance' && ['sink', 'cooktop', 'hob'].indexOf(e.appliance) >= 0)
        .map((e) => ({ el: e, b: box(e.id) })).filter((x) => x.b);
      decorCounterClashes(decorAll, counters, hobs).forEach((hit) => {
        if (hit.kind === 'decor') issues.push({ kind: 'warning', code: 'decor_counter_overlap', elId: hit.a.id, text: t('drc.decorCounterOverlap') + ': „' + hit.a.name + '” × „' + hit.b.name + '”' });
        else issues.push({ kind: 'error', code: 'decor_on_sink_hob', elId: hit.a.id, text: t('drc.decorOnSinkHob') + ': „' + hit.a.name + '” × „' + (hit.b.name || hit.b.appliance) + '”' });
      });
    }
  }

  // 11c) S306: Otwieranie drzwi szafek — skrzydło musi dać się otworzyć co najmniej do 80°.
  // Ta sama geometria i margines co w scene.maxOpenAngleFor (ruch skrzydła w planie, kolizja z meblem/ścianą/blatem).
  {
    const DOOR_MIN_OPEN = 80;
    const swingDoors = store.state.elements.filter((el) => el.type === 'door' && el.doorType !== 'sliding' && el.doorType !== 'pullout' && el.doorType !== 'flap' && (el.hingeCount || 0) > 0);
    if (swingDoors.length) {
      // Przeszkody ruchome z dekoracji/AGD (np. lodówka, kanapa, fotel, duża roślina) — bryły z rzeczywistą wysokością.
      const swingDecor = [];
      store.state.elements.forEach((e) => {
        if (!isDecorationElement(e) || e.noCollide) return;
        // Zlew wbudowany w blat/szafkę nie zasłania skrzydła — misa jest pod blatem, w korpusie szafki.
        if (e.appliance === 'sink') return;
        const b = box(e.id);
        if (!b) return;
        const bh = b.max.y - b.min.y;
        if (b.min.y <= 1 && bh <= 40) return; // dywan / wycieraczka
        swingDecor.push({ el: e, b });
      });
      swingDoors.forEach((el) => {
        const w = el.width || 0, h = el.height || 0;
        if (!w || !h) return;
        const cy = el.transform.y || 0;
        const yLo = cy - h / 2, yHi = cy + h / 2;
        // S244b/S306: blat (monolit U) nie jest przeszkodą dla skrzydeł szafek tego samego ciągu — jak w scene.maxOpenAngleFor.
        // Blaty innych ciągów (np. blat przy ścianie) nadal liczą się jako przeszkoda.
        const elGroup = el.groupId ? store.getGroup(el.groupId) : null;
        const elRunId = elGroup && elGroup.kitchenRunId ? elGroup.kitchenRunId : null;
        const swingBoxes = boxes.filter((bx) => {
          if (!bx.el) return false;
          if (bx.el.isCountertop) {
            const xg = bx.el.groupId ? store.getGroup(bx.el.groupId) : null;
            if (!elRunId || (xg && xg.kitchenRunId === elRunId)) return false;
          }
          return true;
        }).map((bx) => {
          const xg = bx.el.groupId ? store.getGroup(bx.el.groupId) : null;
          return { el: bx.el, b: bx.b, tight: !!(xg && xg.kitchenRunId) };
        });
        const obs = doorSwingObstacles(el, {
          room: store.room,
          planWalls: store.planWalls,
          boxes: swingBoxes,
          decorBoxes: swingDecor,
          wallLabels: { left: t('room.wall.left'), right: t('room.wall.right'), back: t('room.wall.back'), front: t('room.wall.front') },
          partitionLabel: t('drc.partition'),
          labelFor: (x) => elemLabelFor({ el: x })
        });
        const swingDoor = { x: el.transform.x || 0, z: el.transform.z || 0, width: w, thickness: el.thickness || 18, rx: el.transform.rx || 0, ry: el.transform.ry || 0, rz: el.transform.rz || 0, hingeSide: el.hingeSide, pivotZ: -(el.thickness || 18) / 2 };
        if (el.doorMount === 'internal') swingDoor.pivotZ = (el.thickness || 18) / 2; // S271: front wpuszczony - oś na licu
        const res = doorSwingLimit(swingDoor, obs, { maxAngle: 110, step: 5, hingeOut: (el.thickness || 18), clearance: 60 });
        const maxOpen = res.blocked ? Math.max(0, res.angle - 5) : 110;
        if (res.blocked && maxOpen < DOOR_MIN_OPEN) {
          issues.push({ kind: 'warning', elId: el.id, text: t('drc.doorSwingBlocked') + ': „' + el.name + '” (' + maxOpen + '° — ' + (res.obstacle && res.obstacle.label ? res.obstacle.label : '') + ')' });
        }
      });
    }
  }

  // 12) Wysokość blatu: górna płaszczyzna blatu poza 850-900 mm
  const countertops = [];
  store.state.elements.forEach((el) => {
    if (!el.isCountertop) return;
    const cb = box(el.id);
    if (!cb) return;
    countertops.push({ el, b: cb });
    if (cb.max.y < 850 - 0.5 || cb.max.y > 900 + 0.5) {
      issues.push({ kind: 'warning', elId: el.id, text: t('drc.counterHeight') + ': „' + el.name + '” (' + Math.round(cb.max.y) + ' mm)' });
    }
  });

  // 13) Odstęp blat - szafka wisząca: 450-650 mm (norma 450-600 + margines)
  if (countertops.length) {
    (store.state.groups || []).forEach((g) => {
      const kind = g.assembly && g.assembly.kind;
      if (kind !== 'szafka-wiszaca') return;
      const gb = new THREE.Box3();
      let any = false;
      store.state.elements.forEach((e) => {
        if (e.groupId !== g.id) return;
        if (['panel', 'door', 'drawer', 'frame'].indexOf(e.type) < 0) return;
        const bx2 = box(e.id);
        if (bx2) { gb.union(bx2); any = true; }
      });
      if (!any || gb.isEmpty()) return;
      let gap = null;
      countertops.forEach(({ b }) => {
        const ox = Math.min(b.max.x, gb.max.x) - Math.max(b.min.x, gb.min.x);
        const oz = Math.min(b.max.z, gb.max.z) - Math.max(b.min.z, gb.min.z);
        if (ox > 50 && oz > 50) {
          const gp = gb.min.y - b.max.y;
          if (gap == null || gp < gap) gap = gp;
        }
      });
      if (gap == null) return;
      if (gap < 450 || gap > 650) {
        issues.push({ kind: 'warning', groupId: g.id, text: t('drc.counterGap') + ': „' + (g.name || kind) + '” (' + Math.round(gap) + ' mm)' });
      }
    });
  }

  // 14) Szczelina korpusu stojącego do ściany: 12-150 mm -> dodaj blendę / listwę maskującą
  if (store.room && store.room.width > 0 && store.room.depth > 0) {
    const hw2 = store.room.width / 2, hd2 = store.room.depth / 2;
    const FLOOR_KINDS = ['szafka', 'szafka-pod-zlew', 'szafka-kuchenna', 'szuflady-kuchnia', 'szafka-pod-piekarnik', 'szafka-cargo', 'szafka-cargo-wysoka', 'szafa', 'szafa-przesuwna', 'witryna', 'komoda', 'komoda-d', 'komoda-mix', 'rtv', 'nocna', 'regal', 'slupek', 'szafka-przedpokoj'];
    (store.state.groups || []).forEach((g) => {
      const kind = g.assembly && g.assembly.kind;
      if (FLOOR_KINDS.indexOf(kind) < 0) return;
      const gb = new THREE.Box3();
      let any = false;
      store.state.elements.forEach((e) => {
        if (e.groupId !== g.id) return;
        if (['panel', 'door', 'drawer', 'frame'].indexOf(e.type) < 0) return;
        const bx2 = box(e.id);
        if (bx2) { gb.union(bx2); any = true; }
      });
      if (!any || gb.isEmpty()) return;
      const wt = 20; // grubość ściany pomieszczenia (scene.js: th = 20)
      const dists = [gb.min.z - (-hd2 + wt), (hd2 - wt) - gb.max.z, gb.min.x - (-hw2 + wt), (hw2 - wt) - gb.max.x];
      const minD = Math.min.apply(null, dists);
      if (minD < -5) return; // poza pomieszczeniem - inne reguły
      if (minD > 12 && minD <= 150) {
        issues.push({ kind: 'warning', groupId: g.id, text: t('drc.wallGap') + ': „' + (g.name || kind) + '” (' + Math.round(minD) + ' mm)' });
      }
    });
  }

  // 15) Okap nad płytą indukcyjną (dekoracje): okap powinien być nad płytą (X/Z)
  const cooktops = store.state.elements.filter((e) => e.type === 'appliance' && e.appliance === 'cooktop');
  const hoods = store.state.elements.filter((e) => e.type === 'appliance' && (e.appliance === 'hood' || e.appliance === 'hoodbuilt'));
  if (cooktops.length && hoods.length) {
    hoods.forEach((h) => {
      const hb = box(h.id);
      if (!hb) return;
      const ok = cooktops.some((c) => {
        const cb = box(c.id);
        if (!cb) return false;
        const ox = Math.min(hb.max.x, cb.max.x) - Math.max(hb.min.x, cb.min.x);
        const oz = Math.min(hb.max.z, cb.max.z) - Math.max(hb.min.z, cb.min.z);
        const above = hb.min.y >= cb.max.y - 80;
        return ox > 100 && oz > 100 && above;
      });
      if (!ok) issues.push({ kind: 'warning', elId: h.id, text: t('drc.hoodOff') + ': „' + h.name + '”' });
    });
  }

  // 16) Normy wymiarowe / bezpieczeństwa (PN-EN 1116 / 14749 / 527)
  try {
    const std = runStandardsCheck(store.state);
    (std.issues || []).forEach((i) => {
      issues.push({ kind: i.level === 'error' ? 'error' : 'warning', elId: i.elId, groupId: i.groupId, text: i.text });
    });
    (std.tipOver || []).forEach((tp) => {
      issues.push({ kind: 'warning', elId: tp.elId, groupId: tp.groupId, text: tp.text });
    });
  } catch (e) {}

  // 17) S467: audyt wierceń — pominięte kołki mimośrodu, przycięte przelotowe 60/70 mm, otwory za blisko krawędzi.
  try {
    const da = drillAudit(store.state.elements || []);
    (da.issues || []).forEach((i) => issues.push(i));
  } catch (e) {}

  return issues;
}

// Automatyczne poprawki typowych usterek: liczba zawiasów, brakujące konfirmaty pleców.
export function autoFix() {
  let fixed = 0;
  store.state.elements.forEach((el) => {
    if (el.type === 'door' && el.doorType !== 'sliding' && el.doorType !== 'flap' && (el.hingeCount || 0) > 0) {
      const need = hingeCountForDoor(el); // S267: ta sama reguła co przy tworzeniu frontów
      if ((el.hingeCount || 0) < need) { el.hingeCount = need; fixed++; }
    }
  });
  store.state.elements.filter((e) => e.backBoard && !e.noCollide).forEach((bp) => {
    const bb = box(bp.id);
    if (!bb) return;
    const w = bp.width || 500, h = bp.height || 400;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(bp.transform.rx || 0, bp.transform.ry || 0, bp.transform.rz || 0, 'XYZ'));
    const inv = q.clone().invert();
    const ex = bb.clone().expandByScalar(35);
    const near = store.state.elements.filter((c) => isConnType(c.type) && ex.containsPoint(new THREE.Vector3(c.transform.x || 0, c.transform.y || 0, c.transform.z || 0)));
    const sideCnt = { '-1': 0, '1': 0 };
    near.forEach((c) => {
      const rel = new THREE.Vector3((c.transform.x || 0) - (bp.transform.x || 0), (c.transform.y || 0) - (bp.transform.y || 0), (c.transform.z || 0) - (bp.transform.z || 0)).applyQuaternion(inv);
      if (Math.abs(rel.x) > w * 0.3) sideCnt[rel.x >= 0 ? '1' : '-1']++;
    });
    [-1, 1].forEach((sx) => {
      const missing = Math.max(0, 2 - sideCnt[String(sx)]);
      if (!missing) return;
      const ys = missing === 1 ? [0] : [-h / 6, h / 6]; // 1/3 i 2/3 wysokości
      for (let k = 0; k < missing; k++) {
        const lx = sx * Math.max(20, w / 2 - 28);
        const lv = new THREE.Vector3(lx, ys[k], 0).applyQuaternion(q);
        const pos = new THREE.Vector3((bp.transform.x || 0) + lv.x, (bp.transform.y || 0) + lv.y, (bp.transform.z || 0) + lv.z);
        const c = store.newConnection('confirmat', pos);
        c.transform.ry = (bp.transform.ry || 0) + (sx > 0 ? Math.PI / 2 : -Math.PI / 2);
        c.backFix = true;
        store.state.elements.push(c);
        fixed++;
      }
    });
  });
  return fixed;
}

export function drcHTML() {
  const issues = runDRC();
  // S467: licznik audytu wierceń w panelu Kontroli projektu (otwory + ostrzeżenia: kołki / przelotowe / krawędź).
  let auditLine = '';
  try { auditLine = '<div class="drc-audit" id="drc-audit-count" style="margin:0 0 8px;opacity:.85">🔎 ' + store.escapeHtml(drillAuditSummary(drillAudit(store.state.elements || []))) + '</div>'; } catch (e) {}
  if (!issues.length) return auditLine + '<div class="drc-ok">✔ ' + t('drc.ok') + '</div>';
  return auditLine + issues
    .map((i) => {
      const ref = i.elId ? (' data-el="' + i.elId + '"') : (i.groupId ? (' data-group="' + i.groupId + '"') : '');
      const cls = 'drc-' + i.kind + (ref ? ' drc-clickable' : '');
      return '<div class="' + cls + '"' + ref + ' title="' + (ref ? store.escapeHtml(t('drc.clickHint')) : '') + '">' + (i.kind === 'error' ? '●' : '○') + ' ' + store.escapeHtml(i.text) + '</div>';
    })
    .join('');
}
