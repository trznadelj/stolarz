// Mapy wierceń (drilling maps) — czysta matematyka (bez three.js), wspólna dla sceny 3D,
// instrukcji składania i eksportu DXF/CNC.
// Układ płyty: X od lewej, Y od dołu, mm; lico to strona +Z płyty (faceSign +1 = lico, -1 = tył).
import { handleSpecFor, handleHoleOffsets, HANDLE_HOLE_DIA, HANDLE_HOLE_DEPTH } from './handles.js';
import { drawerDims } from './drawer-systems.js';
import { asciiFold, escXml as escSvg } from './format.js';
import { isConnType, connectorSpec, eccentricVariant } from './connectors.js';

// ---------- wektory / kwaterniony (zgodne z THREE.Euler 'XYZ' / applyQuaternion) ----------
function eulerQuat(rx, ry, rz) {
  const c1 = Math.cos(rx / 2), c2 = Math.cos(ry / 2), c3 = Math.cos(rz / 2);
  const s1 = Math.sin(rx / 2), s2 = Math.sin(ry / 2), s3 = Math.sin(rz / 2);
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
}
function qInv(q) { return [-q[0], -q[1], -q[2], q[3]]; }
function qRot(q, v) {
  const qx = q[0], qy = q[1], qz = q[2], qw = q[3];
  const vx = v[0], vy = v[1], vz = v[2];
  const ix = qw * vx + qy * vz - qz * vy;
  const iy = qw * vy + qz * vx - qx * vz;
  const iz = qw * vz + qx * vy - qy * vx;
  const iw = -qx * vx - qy * vy - qz * vz;
  return [
    ix * qw + iw * -qx + iy * -qz - iz * -qy,
    iy * qw + iw * -qy + iz * -qx - ix * -qz,
    iz * qw + iw * -qz + ix * -qy - iy * -qx
  ];
}
function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vNorm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
function trOf(el) { const t = (el && el.transform) || {}; return { x: t.x || 0, y: t.y || 0, z: t.z || 0, rx: t.rx || 0, ry: t.ry || 0, rz: t.rz || 0 }; }
function r1(v) { return Math.round(v * 10) / 10; }
function r2(v) { return Math.round(v * 100) / 100; }

// ---------- otwory łączników (konfirmat / mimośród) w układzie płyty ----------
// Ta sama matematyka, której używa scena 3D (panelHolesGeometry w scene.js) — jedno źródło prawdy.
// Zwraca listę otworów CSG: { type, kind: 'face'|'edge'|'cam', face, edge, r, depth, center:[x,y,z], dir:[x,y,z] }
export function connectorHolesForPanel(panelEl, elements) {
  const w = panelEl.width || 0, h = panelEl.height || 0, t = panelEl.thickness || 18;
  if (!w || !h) return [];
  const tp = trOf(panelEl);
  const Ppos = [tp.x, tp.y, tp.z];
  const Pq = eulerQuat(tp.rx, tp.ry, tp.rz);
  const PinvQ = qInv(Pq);
  const holes = [];
  for (const c of elements) {
    if (!c || !isConnType(c.type)) continue;
    const tc = trOf(c);
    const Cpos = [tc.x, tc.y, tc.z];
    const Cq = eulerQuat(tc.rx, tc.ry, tc.rz);
    const screw = qRot(Cq, [0, 0, 1]);
    const drill = c.type === 'confirmat' ? vScale(screw, -1) : screw;
    const cLocal = qRot(PinvQ, vSub(Cpos, Ppos));
    const dLocal = vNorm(qRot(PinvQ, drill));
    const spec = connectorSpec(c);
    // 0) połączenie przelotowe (na wylot): otwór na wskroś płyty wzdłuż osi śruby
    if (c.type === 'through') {
      const rr = spec.holeDia / 2;
      const dia = spec.holeDia;
      if (Math.abs(dLocal[2]) > 0.75) {
        if (Math.abs(cLocal[0]) <= w / 2 - 1 && Math.abs(cLocal[1]) <= h / 2 - 1 && Math.abs(cLocal[2]) <= t / 2 + 12) {
          holes.push({ type: 'through', kind: 'face', face: 0, edge: null, r: rr, dia, depth: t + 6, center: [cLocal[0], cLocal[1], 0], dir: [0, 0, 1] });
        }
      } else if (Math.abs(dLocal[0]) > 0.75) {
        if (Math.abs(cLocal[1]) <= h / 2 - 1 && Math.abs(cLocal[2]) <= t / 2 + 1 && Math.abs(cLocal[0]) <= w / 2 + 24) {
          const nearEdge = Math.abs(cLocal[0]) > w / 2 - t - 12;
          const edge = nearEdge ? (cLocal[0] < 0 ? 'left' : 'right') : (dLocal[0] > 0 ? 'left' : 'right');
          holes.push({ type: 'through', kind: 'edge', face: 0, edge, r: rr, dia, depth: w + 6, center: [0, cLocal[1], cLocal[2]], dir: dLocal.slice() });
        }
      } else if (Math.abs(dLocal[1]) > 0.75) {
        if (Math.abs(cLocal[0]) <= w / 2 - 1 && Math.abs(cLocal[2]) <= t / 2 + 1 && Math.abs(cLocal[1]) <= h / 2 + 24) {
          const nearEdge = Math.abs(cLocal[1]) > h / 2 - t - 12;
          const edge = nearEdge ? (cLocal[1] < 0 ? 'bottom' : 'top') : (dLocal[1] > 0 ? 'bottom' : 'top');
          holes.push({ type: 'through', kind: 'edge', face: 0, edge, r: rr, dia, depth: h + 6, center: [cLocal[0], 0, cLocal[2]], dir: dLocal.slice() });
        }
      }
      continue;
    }
    if (c.type === 'eccentric') {
      // Mimośród (Minifix): płyta A dostaje w licu otwór pod łeb trzpienia (Ø8×12) i kieszeń pod tarczę
      // (Ø camDia × camDepth) przesuniętą o camOffset; płyta B dostaje otwór pod trzpień w krawędzi
      // (Ø boltDia × boltLen), wiercony od krawędzi w głąb płyty B (przeciwnie do osi wchodzącej w A).
      const boltWorld = screw; // lokalne +Z: oś trzpienia wchodząca w licowo wierconą płytę A
      const camOffWorld = qRot(Cq, [1, 0, 0]); // lokalne +X: przesunięcie kieszeni tarczy w licu A
      const bLocal = vNorm(qRot(PinvQ, boltWorld));
      const offLocal = qRot(PinvQ, camOffWorld);
      if (Math.abs(bLocal[2]) > 0.75) {
        const faceSign = Math.sign(cLocal[2] || 1);
        const inward = bLocal[2] * (-faceSign);
        if (inward > 0.75 && Math.abs(Math.abs(cLocal[2]) - t / 2) <= 10) {
          // otwór przelotowy pod łeb trzpienia
          if (Math.abs(cLocal[0]) <= w / 2 - 1 && Math.abs(cLocal[1]) <= h / 2 - 1) {
            const depth = spec.faceDepth;
            holes.push({ type: 'eccentric', kind: 'face', face: faceSign, edge: null, r: spec.faceDia / 2, dia: spec.faceDia, depth, center: [cLocal[0], cLocal[1], faceSign * (t / 2 - depth / 2)], dir: [0, 0, 1] });
          }
          // kieszeń pod tarczę mimośrodu — przesunięta względem osi trzpienia
          const cx = cLocal[0] + spec.camOffset * offLocal[0];
          const cy = cLocal[1] + spec.camOffset * offLocal[1];
          if (Math.abs(cx) <= w / 2 + 2 && Math.abs(cy) <= h / 2 + 2) {
            const depth = spec.camDepth;
            holes.push({ type: 'eccentric', kind: 'cam', face: faceSign, edge: null, r: spec.camR, dia: spec.camDia, depth, center: [cx, cy, faceSign * (t / 2 - depth / 2)], dir: [0, 0, 1] });
          }
        }
      } else {
        // otwór w krawędzi płyty B — trzpień wkręca się w głąb płyty B, czyli w stronę -boltDir
        const eLocal = [-bLocal[0], -bLocal[1], -bLocal[2]];
        if (Math.abs(eLocal[0]) > 0.75) {
          const edgeSx = Math.sign(cLocal[0] || 1);
          const distEdge = Math.abs(cLocal[0]) - w / 2;
          const into = eLocal[0] * (-edgeSx);
          if (into > 0.75 && distEdge >= -10 && distEdge <= t + 12 && Math.abs(cLocal[1]) <= h / 2 - 1 && Math.abs(cLocal[2]) <= t / 2 + 1) {
            const len = spec.edgeDepth;
            const edgeX = edgeSx * w / 2;
            holes.push({ type: 'eccentric', kind: 'edge', face: 0, edge: edgeSx < 0 ? 'left' : 'right', r: spec.edgeDia / 2, dia: spec.edgeDia, depth: len, center: [edgeX + eLocal[0] * len / 2, cLocal[1], cLocal[2]], dir: eLocal.slice() });
          }
        } else if (Math.abs(eLocal[1]) > 0.75) {
          const edgeSy = Math.sign(cLocal[1] || 1);
          const distEdge = Math.abs(cLocal[1]) - h / 2;
          const into = eLocal[1] * (-edgeSy);
          if (into > 0.75 && distEdge >= -10 && distEdge <= t + 12 && Math.abs(cLocal[0]) <= w / 2 - 1 && Math.abs(cLocal[2]) <= t / 2 + 1) {
            const len = spec.edgeDepth;
            const edgeY = edgeSy * h / 2;
            holes.push({ type: 'eccentric', kind: 'edge', face: 0, edge: edgeSy < 0 ? 'bottom' : 'top', r: spec.edgeDia / 2, dia: spec.edgeDia, depth: len, center: [cLocal[0], edgeY + eLocal[1] * len / 2, cLocal[2]], dir: eLocal.slice() });
          }
        }
      }
      continue;
    }
    const r = 3.2;
    const rEdge = 3.2;
    // 1) otwór pod śrubę: na wylot w płycie przewiercanej albo ślepy z krawędzi
    if (Math.abs(dLocal[2]) > 0.75) {
      if (Math.abs(cLocal[0]) <= w / 2 - 1 && Math.abs(cLocal[1]) <= h / 2 - 1 && Math.abs(Math.abs(cLocal[2]) - t / 2) <= 10) {
        const headSide = -Math.sign(dLocal[2]) || 1;
        holes.push({ type: 'confirmat', kind: 'face', face: headSide, edge: null, r, depth: t + 6, center: [cLocal[0], cLocal[1], 0], dir: [0, 0, 1] });
      }
    }
    if (Math.abs(dLocal[0]) > 0.75) {
      const edgeSx = Math.sign(cLocal[0] || 1);
      const distEdge = Math.abs(cLocal[0]) - w / 2;
      const into = dLocal[0] * (-edgeSx);
      if (into > 0.75 && distEdge >= -10 && distEdge <= t + 12 && Math.abs(cLocal[1]) <= h / 2 - 1 && Math.abs(cLocal[2]) <= t / 2 + 1) {
        const len = 34;
        const edgeX = edgeSx * w / 2;
        holes.push({ type: 'confirmat', kind: 'edge', face: 0, edge: edgeSx < 0 ? 'left' : 'right', r: rEdge, dia: 5, depth: len, center: [edgeX + dLocal[0] * len / 2, cLocal[1], cLocal[2]], dir: dLocal.slice() });
      }
    } else if (Math.abs(dLocal[1]) > 0.75) {
      const edgeSy = Math.sign(cLocal[1] || 1);
      const distEdge = Math.abs(cLocal[1]) - h / 2;
      const into = dLocal[1] * (-edgeSy);
      if (into > 0.75 && distEdge >= -10 && distEdge <= t + 12 && Math.abs(cLocal[0]) <= w / 2 - 1 && Math.abs(cLocal[2]) <= t / 2 + 1) {
        const len = 34;
        const edgeY = edgeSy * h / 2;
        holes.push({ type: 'confirmat', kind: 'edge', face: 0, edge: edgeSy < 0 ? 'bottom' : 'top', r: rEdge, dia: 5, depth: len, center: [cLocal[0], edgeY + dLocal[1] * len / 2, cLocal[2]], dir: dLocal.slice() });
      }
    }
  }
  return holes;
}

// Zamienia otwór CSG na wpis mapy wierceń (2D: X od lewej, Y od dołu, mm; średnice wg normy okuć).
function csgToDrill(el, ch) {
  const w = el.width || 0, h = el.height || 0, t = el.thickness || 18;
  if (ch.kind === 'cam') {
    return { type: 'eccentric-cam', side: 'face', faceSign: ch.face || 1, dia: ch.dia || 15, depth: ch.depth || 14, x: r1(ch.center[0] + w / 2), y: r1(ch.center[1] + h / 2), z: r1(ch.center[2]) };
  }
  if (ch.type === 'through') {
    if (ch.kind === 'face') {
      return { type: 'through-face', side: 'face', faceSign: 1, dia: ch.dia || 6.5, depth: t, x: r1(ch.center[0] + w / 2), y: r1(ch.center[1] + h / 2), z: 0 };
    }
    const op = vSub(ch.center, vScale(ch.dir, ch.depth / 2));
    if (ch.edge === 'left' || ch.edge === 'right') {
      return { type: 'through-edge', side: 'edge', edge: ch.edge, faceSign: Math.sign(op[2]) || 1, dia: ch.dia || 6.5, depth: r1(w), x: ch.edge === 'left' ? 0 : r1(w), y: r1(ch.center[1] + h / 2), z: r1(op[2]) };
    }
    return { type: 'through-edge', side: 'edge', edge: ch.edge, faceSign: Math.sign(op[2]) || 1, dia: ch.dia || 6.5, depth: r1(h), x: r1(ch.center[0] + w / 2), y: ch.edge === 'bottom' ? 0 : r1(h), z: r1(op[2]) };
  }
  if (ch.type === 'confirmat') {
    if (ch.kind === 'face') {
      return { type: 'confirmat-face', side: 'face', faceSign: ch.face || 1, dia: 8, depth: 13, x: r1(ch.center[0] + w / 2), y: r1(ch.center[1] + h / 2), z: 0 };
    }
    const op = vSub(ch.center, vScale(ch.dir, ch.depth / 2));
    if (ch.edge === 'left' || ch.edge === 'right') {
      return { type: 'confirmat-edge', side: 'edge', edge: ch.edge, faceSign: Math.sign(op[2]) || 1, dia: 5, depth: 34, x: ch.edge === 'left' ? 0 : r1(w), y: r1(ch.center[1] + h / 2), z: r1(op[2]) };
    }
    return { type: 'confirmat-edge', side: 'edge', edge: ch.edge, faceSign: Math.sign(op[2]) || 1, dia: 5, depth: 34, x: r1(ch.center[0] + w / 2), y: ch.edge === 'bottom' ? 0 : r1(h), z: r1(op[2]) };
  }
  // mimośród
  if (ch.kind === 'face') {
    return { type: 'eccentric-bolt', side: 'face', faceSign: ch.face || 1, dia: ch.dia || 8, depth: ch.depth || 12, x: r1(ch.center[0] + w / 2), y: r1(ch.center[1] + h / 2), z: 0 };
  }
  const op = vSub(ch.center, vScale(ch.dir, ch.depth / 2));
  if (ch.edge === 'left' || ch.edge === 'right') {
    return { type: 'eccentric-bolt', side: 'edge', edge: ch.edge, faceSign: Math.sign(op[2]) || 1, dia: ch.dia || 5, depth: ch.depth || 34, x: ch.edge === 'left' ? 0 : r1(w), y: r1(ch.center[1] + h / 2), z: r1(op[2]) };
  }
  return { type: 'eccentric-bolt', side: 'edge', edge: ch.edge, faceSign: Math.sign(op[2]) || 1, dia: ch.dia || 5, depth: ch.depth || 34, x: r1(ch.center[0] + w / 2), y: ch.edge === 'bottom' ? 0 : r1(h), z: r1(op[2]) };
}

// Punkt świata -> lokalny układ płyty (do znalezienia płyty pod płytką zawiasu / prowadnicą).
function worldToPanelLocal(panelEl, worldPoint) {
  const tp = trOf(panelEl);
  const inv = qInv(eulerQuat(tp.rx, tp.ry, tp.rz));
  return qRot(inv, vSub(worldPoint, [tp.x, tp.y, tp.z]));
}
function pointOnPanel(panelEl, worldPoint, tol) {
  if (!panelEl || panelEl.type !== 'panel' || panelEl.light) return null;
  const w = panelEl.width || 0, h = panelEl.height || 0, t = panelEl.thickness || 18;
  const l = worldToPanelLocal(panelEl, worldPoint);
  if (Math.abs(l[0]) > w / 2 + 1 || Math.abs(l[1]) > h / 2 + 1) return null;
  const over = Math.abs(l[2]) - t / 2;
  if (over > tol) return null;
  return { panel: panelEl, l, faceSign: Math.sign(l[2]) || 1, over: Math.max(0, over) };
}
function findPanelForPoint(elements, worldPoint, tol, skipId) {
  let best = null;
  for (const p of elements) {
    if (!p || p.id === skipId || p.type !== 'panel' || p.light) continue;
    const hit = pointOnPanel(p, worldPoint, tol);
    if (hit && (!best || hit.over < best.over)) best = hit;
  }
  return best;
}
function pushIfValid(holes, w, h, hole) {
  if (!Number.isFinite(hole.x) || !Number.isFinite(hole.y)) return;
  // dopuszczalny 0.5 mm poza krawędź (otwory krawędziowe leżą na obrysie)
  if (hole.x < -0.6 || hole.y < -0.6 || hole.x > w + 0.6 || hole.y > h + 0.6) return;
  hole.x = Math.max(0, Math.min(w, hole.x));
  hole.y = Math.max(0, Math.min(h, hole.y));
  holes.push(hole);
}

function addHandleHoles(el, holes, cx, cy, horizontal, spanLimit) {
  const spec = handleSpecFor(el);
  if (!spec || spec.type === 'none') return;
  const w = el.width || 0, h = el.height || 0;
  const add = (hx, hy) => pushIfValid(holes, w, h, { type: 'handle', side: 'face', faceSign: 1, dia: HANDLE_HOLE_DIA, depth: HANDLE_HOLE_DEPTH, x: r1(hx + w / 2), y: r1(hy + h / 2) });
  // gałka: 1 otwór, uchwyt łukowy: 2 otwory w rozstawie wg katalogu (handles.js); profil/Gola: bez wiercenia
  handleHoleOffsets(spec, horizontal, spanLimit).forEach((o) => add(cx + o.x, cy + o.y));
}

// Szablony z korpusami szafek (boki z systemem 32).
export const SYSTEM32_KINDS = ['szafka', 'szafka-pod-zlew', 'szafka-kuchenna', 'szuflady-kuchnia', 'szafka-cargo', 'szafka-cargo-wysoka', 'szafka-pod-piekarnik', 'szafka-lustro', 'szafka-wiszaca', 'szafa', 'szafa-przesuwna', 'witryna', 'komoda', 'komoda-d', 'komoda-mix', 'rtv', 'regal', 'regal-schodkowy', 'slupek', 'nocna'];

// ---------- główna funkcja: wiercenia per element ----------
export function computeDrilling(elements, scopeSet, opts) {
  const els = (elements || []).filter((e) => e && (!scopeSet || scopeSet.has(e.id)));
  const hingeBaseMap = new Map(); // panelId -> [wysokości zawiasów w układzie mapy płyty]
  const result = {};
  const whole = {}; // elId -> holes[]
  const drawerHoles = {};
  const ensure = (id) => { if (!whole[id]) whole[id] = []; return whole[id]; };

  // 1) płyty: otwory z łączników (konfirmat / mimośród)
  for (const el of els) {
    if (el.type !== 'panel' || el.light) continue;
    const arr = ensure(el.id);
    const w = el.width || 0, h = el.height || 0;
    const csg = connectorHolesForPanel(el, els);
    for (const ch of csg) pushIfValid(arr, w, h, csgToDrill(el, ch));
    const cutList = (Array.isArray(el.cutouts) && el.cutouts.length) ? el.cutouts : (el.cutout ? [el.cutout] : []);
    cutList.forEach((c) => {
      if (!c) return;
      const x0 = c.x - c.w / 2, y0 = c.front;
      if (x0 >= -0.5 && y0 >= -0.5 && x0 + c.w <= w + 0.5 && y0 + c.d <= h + 0.5) {
        arr.push({ type: 'cutout', side: 'face', faceSign: 1, dia: 0, depth: el.thickness || 18, x: r1(x0 + c.w / 2), y: r1(y0 + c.d / 2), x0: r1(x0), y0: r1(y0), w: r1(c.w), h: r1(c.d), r: r1(c.r || 0) });
      }
    });
  }

  // 2) drzwi: miski zawiasów, wkręty koszyka, uchwyt, płytki zawiasów na boku korpusu
  for (const el of els) {
    if (el.type !== 'door') continue;
    if (el.doorType === 'sliding') continue;
    const arr = ensure(el.id);
    const w = el.width || 0, h = el.height || 0, t = el.thickness || 18;
    if (el.doorType === 'pullout') {
      // front wysuwany (cargo/kosz): uchwyt jak w scene.js — poziomo, na środku, 5% wysokości nad środkiem
      if (el.handle !== false) addHandleHoles(el, arr, 0, h * 0.05, true, Math.min(260, w * 0.5));
      continue;
    }
    const hingeCount = el.hingeCount || 0;
    const hingeSign = el.hingeSide === 'right' ? 1 : -1;
    const isFlap = el.doorType === 'flap' || el.hingeType === 'flap';
    const tp = trOf(el);
    const Pq = eulerQuat(tp.rx, tp.ry, tp.rz);
    const Ppos = [tp.x, tp.y, tp.z];
    const hType = el.hingeType || 'cup';
    const isGlassHinge = hType === 'glass';
    const isCornerHinge = hType === 'cup-corner';
    const isHalfHinge = hType === 'cup-half';
    const armLen = isCornerHinge ? 24 : (hType === 'cup-inset' ? 46 : 34);
    const plateXLocal = hingeSign * (w / 2 - 15 - (isHalfHinge ? 9.5 : 0) + (isCornerHinge ? 5 : 0));
    const plateZLocal = -t / 2 - armLen - 4;
    if (hingeCount > 0) {
      const span = Math.max(1, hingeCount - 1);
      for (let i = 0; i < hingeCount; i++) {
        const hy = (h / 2) - 80 - i * ((h - 160) / span);
        if (isGlassHinge) {
          // zawias szklany: zacisk na szybie — 4 wkręty (bez miski Ø35)
          const cxg = hingeSign * (w / 2 - 22);
          for (const dx of [-13, 13]) for (const dy of [-14, 14]) {
            pushIfValid(arr, w, h, { type: 'hinge-clamp', side: 'face', faceSign: 1, dia: 5, depth: 10, x: r1(cxg + dx + w / 2), y: r1(hy + dy + h / 2) });
          }
        } else {
          const cupDist = isCornerHinge ? 19 : 21.5;
          const ex = hingeSign * (w / 2 - cupDist); // środek miski (jak w hinge-shapes.js / hinge.js)
          pushIfValid(arr, w, h, { type: 'hinge-cup', side: 'face', faceSign: -1, dia: 35, depth: 13, x: r1(ex + w / 2), y: r1(hy + h / 2) });
          for (const dy of [-21.5, 21.5]) {
            pushIfValid(arr, w, h, { type: 'hinge-screw', side: 'face', faceSign: -1, dia: 5, depth: 13, x: r1(ex + w / 2), y: r1(hy + dy + h / 2) });
          }
        }
        // płytka montażowa na wewnętrznej ściance boku korpusu (world -> lokalny układ płyty)
        for (const dy of [-13, 13]) {
          const localPt = [plateXLocal, hy + dy, plateZLocal];
          const world = vAdd(Ppos, qRot(Pq, localPt));
          const hit = findPanelForPoint(els, world, 22, el.id);
          if (!hit) continue;
          const p = hit.panel, pw = p.width || 0, ph = p.height || 0;
          pushIfValid(ensure(p.id), pw, ph, { type: 'hinge-plate', side: 'face', faceSign: hit.faceSign, dia: 5, depth: 13, x: r1(hit.l[0] + pw / 2), y: r1(hit.l[1] + ph / 2) });
          const hyMap = r1(hit.l[1] + ph / 2 - dy);
          if (!hingeBaseMap.has(p.id)) hingeBaseMap.set(p.id, []);
          const hlist = hingeBaseMap.get(p.id);
          if (!hlist.some((v) => Math.abs(v - hyMap) < 0.5)) hlist.push(hyMap);
        }
      }
    }
    if (el.handle !== false) {
      // uchwyt pionowy przy krawędzi otwierania (front uchylny — niżej, jak w scene.js)
      const cy = isFlap ? -h * 0.36 : -h * 0.05;
      addHandleHoles(el, arr, -hingeSign * (w / 2 - 30), cy, false, Math.min(240, h * 0.55));
    }
  }

  // 3) plecy z MDF w rowku — rowek w bokach, wierzchu i dnie
  const byGroup = new Map();
  for (const el of els) {
    if (!el.groupId) continue;
    if (!byGroup.has(el.groupId)) byGroup.set(el.groupId, []);
    byGroup.get(el.groupId).push(el);
  }
  byGroup.forEach((list) => {
    const backs = list.filter((e) => e.type === 'panel' && (e.thickness || 0) <= 4 && !e.light);
    for (const back of backs) {
      const bz = trOf(back).z;
      for (const p of list) {
        if (p.id === back.id || p.type !== 'panel' || p.light) continue;
        const pw = p.width || 0, ph = p.height || 0;
        if (pw <= 0 || ph <= 0) continue;
        const tp = trOf(p);
        const inv = qInv(eulerQuat(tp.rx, tp.ry, tp.rz));
        const dl = qRot(inv, [0, 0, bz - tp.z]);
        const alongX = Math.abs(dl[0]) > Math.abs(dl[1]);
        const coord = alongX ? dl[0] : dl[1];
        const lim = (alongX ? pw : ph) / 2 - 1;
        if (Math.abs(coord) > lim) continue;
        const arr = ensure(p.id);
        if (alongX) {
          const mx = coord + pw / 2;
          pushIfValid(arr, pw, ph, { type: 'groove', side: 'face', faceSign: 1, dia: 0, depth: 8, width: 4, x: r1(mx), y: r1(ph / 2), x1: r1(mx), y1: 0, x2: r1(mx), y2: r1(ph) });
        } else {
          const my = coord + ph / 2;
          pushIfValid(arr, pw, ph, { type: 'groove', side: 'face', faceSign: 1, dia: 0, depth: 8, width: 4, x: r1(pw / 2), y: r1(my), x1: 0, y1: r1(my), x2: r1(pw), y2: r1(my) });
        }
      }
    }
  });

  // 4) szuflady: front/boki/tył/dno + prowadnice (Ø5 wg drawer-systems) + uchwyt frontu
  for (const el of els) {
    if (el.type !== 'drawer') continue;
    if (el.dimsV !== 2) {
      // stare szuflady (jedna bryła + front): uchwyt poziomo na środku frontu
      const arr = ensure(el.id);
      if (el.handle !== false) addHandleHoles(el, arr, 0, 0, true, Math.min(220, (el.width || 500) * 0.5));
      continue;
    }
    const dv = drawerDims(el);
    const connType = el.connector === 'eccentric' ? 'eccentric' : 'confirmat';
    const connVariant = connType === 'eccentric' ? eccentricVariant(el.connectorVariant) : null;
    const faceType = connType === 'eccentric' ? 'eccentric-cam' : 'confirmat-face';
    const faceDia = connType === 'eccentric' ? connVariant.camDia : 8;
    const faceDepth = connType === 'eccentric' ? connVariant.camDepth : 13;
    const camOffset = connType === 'eccentric' ? (connVariant.camOffset != null ? connVariant.camOffset : 6) : 0;
    const boltClearDia = 8, boltClearDepth = 12;
    const edgeType = connType === 'eccentric' ? 'eccentric-bolt' : 'confirmat-edge';
    const edgeDia = connType === 'eccentric' ? (connVariant.boltDia || 5) : 5;
    const edgeDepth = connType === 'eccentric' ? connVariant.boltLen : 34;
    const fW = dv.frontW, fH = dv.frontH, sT = dv.sideT, sH = dv.sideH, sD = dv.boxDepth;
    const yB = -fH / 2 + 22; // jak w scene.js (dół skrzyni 22 mm nad dolną krawędzią frontu)
    const sideX = dv.boxOuterW / 2 - sT / 2;
    const sideYs = [yB + sH * 0.3, yB + sH * 0.7];
    // front
    const front = [];
    if (!dv.metal) {
      for (const sx of [-1, 1]) for (const yy of sideYs) {
        const boltX = fW / 2 + sx * sideX;
        if (connType === 'eccentric') {
          // płyta A = front (od tyłu): otwór Ø8 na łeb trzpienia + kieszeń tarczy przesunięta do środka frontu
          pushIfValid(front, fW, fH, { type: 'eccentric-bolt', side: 'face', faceSign: -1, dia: boltClearDia, depth: boltClearDepth, x: r1(boltX), y: r1(yy + fH / 2), z: 0 });
          pushIfValid(front, fW, fH, { type: faceType, side: 'face', faceSign: -1, dia: faceDia, depth: faceDepth, x: r1(boltX - sx * camOffset), y: r1(yy + fH / 2), z: 0 });
        } else {
          pushIfValid(front, fW, fH, { type: faceType, side: 'face', faceSign: -1, dia: faceDia, depth: faceDepth, x: r1(boltX), y: r1(yy + fH / 2) });
        }
      }
    }
    if (el.handle !== false) addHandleHoles({ ...el, width: fW, height: fH }, front, 0, 0, true, Math.min(220, fW * 0.5));
    // boki: prowadnica (2 x Ø5 na boku skrzyni) + łączniki do frontu (krawędź) i tyłu (lico)
    const sideBase = [];
    const back = [];
    const bottom = [];
    if (!dv.metal) {
      for (const yy of sideYs) {
        // otwór pod trzpień w krawędzi przedniej boku skrzyni (płyta B)
        pushIfValid(sideBase, sD, sH, { type: edgeType, side: 'edge', edge: 'left', faceSign: 0, dia: edgeDia, depth: edgeDepth, x: 0, y: r1(yy - yB), z: 0 });
      }
      if (connType === 'eccentric') {
        // łączniki tył–boki: płyta A = bok (od wewnątrz), płyta B = tył (krawędź)
        const backY = (dv.backH > 0) ? [0.3, 0.7].map((ey) => dv.bottomT + dv.backH * ey) : [];
        const backBoltX = sD - dv.sideT / 2;
        for (const yy of backY) {
          pushIfValid(sideBase, sD, sH, { type: 'eccentric-bolt', side: 'face', faceSign: 1, dia: boltClearDia, depth: boltClearDepth, x: r1(backBoltX), y: r1(yy), z: 0 });
          pushIfValid(sideBase, sD, sH, { type: faceType, side: 'face', faceSign: 1, dia: faceDia, depth: faceDepth, x: r1(backBoltX - camOffset), y: r1(yy), z: 0 });
        }
      } else {
        for (const yy of sideYs) {
          pushIfValid(sideBase, sD, sH, { type: faceType, side: 'face', faceSign: 1, dia: faceDia, depth: faceDepth, x: r1(sD - 10), y: r1(yy - yB), z: 0 });
        }
      }
      const runY = Math.max(10, Math.min(sH - 10, 36));
      pushIfValid(sideBase, sD, sH, { type: 'runner', side: 'face', faceSign: 1, dia: 5, depth: 12, x: 37, y: r1(runY) });
      pushIfValid(sideBase, sD, sH, { type: 'runner', side: 'face', faceSign: 1, dia: 5, depth: 12, x: r1(sD - 37), y: r1(runY) });
      // tył: krawędzie do boków
      if (dv.backH > 0) {
        for (const ey of [0.3, 0.7]) {
          const by = r1(dv.backH * ey);
          pushIfValid(back, dv.backW, dv.backH, { type: edgeType, side: 'edge', edge: 'left', faceSign: 0, dia: edgeDia, depth: edgeDepth, x: 0, y: by, z: 0 });
          pushIfValid(back, dv.backW, dv.backH, { type: edgeType, side: 'edge', edge: 'right', faceSign: 0, dia: edgeDia, depth: edgeDepth, x: r1(dv.backW), y: by, z: 0 });
        }
      }
      // dno: 4 wkręty w narożnikach
      const bW = dv.bottomW, bD = dv.bottomD;
      if (bW > 60 && bD > 60) {
        for (const [bx, by] of [[20, 20], [bW - 20, 20], [20, bD - 20], [bW - 20, bD - 20]]) {
          pushIfValid(bottom, bW, bD, { type: faceType, side: 'face', faceSign: -1, dia: faceDia, depth: faceDepth, x: r1(bx), y: r1(by), z: 0 });
        }
      }
    }
    drawerHoles[el.id] = { front, side1: sideBase.slice(), side2: sideBase.slice(), back, bottom };
    whole[el.id] = front; // awaryjnie (stary odczyt)

    // prowadnice na bokach korpusu (płyty boków szafki) — world -> lokalny układ płyty
    const tp = trOf(el);
    const Pq = eulerQuat(tp.rx, tp.ry, tp.rz);
    const Ppos = [tp.x, tp.y, tp.z];
    const openingW = dv.openingW;
    const railY = dv.metal ? yB + 46 : (dv.sys.kind === 'undermount' ? yB - 12 : yB + 36);
    const zs = [-37, -(sD - 37)];
    for (const sx of [-1, 1]) {
      for (const zz of zs) {
        const localPt = [sx * (openingW / 2 + 6), railY, zz];
        const world = vAdd(Ppos, qRot(Pq, localPt));
        const hit = findPanelForPoint(els, world, 28, el.id);
        if (!hit) continue;
        const p = hit.panel, pw = p.width || 0, ph = p.height || 0;
        pushIfValid(ensure(p.id), pw, ph, { type: 'runner', side: 'face', faceSign: hit.faceSign, dia: 5, depth: 12, x: r1(hit.l[0] + pw / 2), y: r1(hit.l[1] + ph / 2) });
      }
    }
  }

  // 5) system 32: rzędy Ø5 co 32 mm (37 mm od przedniej i tylnej krawędzi) + bazy płytek zawiasów Ø10
  const groupById = new Map();
  ((opts && opts.groups) || []).forEach((g) => { if (g && g.id) groupById.set(g.id, g); });
  const sideNameRe = /^(bok lewy|bok prawy|left side|right side)$/i;
  const hasCollision = (arr, x, y, dia) => {
    const rr = dia / 2;
    for (const h of arr) {
      if (h.type === 'groove' || h.type === 'cutout') continue;
      if (!Number.isFinite(h.x) || !Number.isFinite(h.y)) continue;
      const d = Math.hypot(h.x - x, h.y - y);
      if (d < rr + (h.dia || 0) / 2 + 2.5) return true;
    }
    return false;
  };
  for (const el of els) {
    if (el.type !== 'panel' || el.light) continue;
    if (!el.groupId || !sideNameRe.test(String(el.name || '').trim())) continue;
    const grp = groupById.get(el.groupId);
    if (!grp || !grp.assembly) continue;
    if (SYSTEM32_KINDS.indexOf(grp.assembly.kind) < 0) continue;
    const prm = grp.assembly.params || {};
    if (prm.system32 === false) continue;
    const w = el.width || 0, h = el.height || 0;
    if (w < 80 || h < 80) continue;
    const arr = ensure(el.id);
    const isLeft = /lewy|left/i.test(el.name);
    const faceSign = isLeft ? 1 : -1;
    // bazy pod płytki zawiasów (Euro 32): 2 x Ø10, rozstaw 32 mm, pierwszy 37 mm od przedniej krawędzi
    const baseHeights = hingeBaseMap.get(el.id) || [];
    baseHeights.forEach((hy) => {
      [37, 69].forEach((hx) => {
        if (hx > w - 5) return;
        if (hasCollision(arr, hx, hy, 10)) return;
        pushIfValid(arr, w, h, { type: 'hinge-plate-10', side: 'face', faceSign, dia: 10, depth: 12, x: r1(hx), y: r1(hy) });
      });
    });
    // rzędy systemu 32: Ø5 co 32 mm, od 32 mm od dołu do 32 mm od góry, 37 mm od obu krawędzi
    [37, w - 37].forEach((hx) => {
      if (hx < 5 || hx > w - 5) return;
      for (let hy = 32; hy <= h - 32 + 0.001; hy += 32) {
        if (hasCollision(arr, hx, hy, 5)) continue;
        pushIfValid(arr, w, h, { type: 'system32', side: 'face', faceSign, dia: 5, depth: 12, x: r1(hx), y: r1(hy) });
      }
    });
  }

  for (const id of Object.keys(whole)) {
    result[id] = { whole: whole[id] };
    if (drawerHoles[id]) result[id].drawer = drawerHoles[id];
  }
  for (const id of Object.keys(drawerHoles)) if (!result[id]) result[id] = { whole: whole[id] || [], drawer: drawerHoles[id] };
  return result;
}

// ---------- etykiety typów otworów (PL/EN) ----------
export const HOLE_TYPE_LABELS = {
  'confirmat-face': { pl: 'Konfirmat — łeb (lico)', en: 'Confirmat — head (face)' },
  'confirmat-edge': { pl: 'Konfirmat — krawędź', en: 'Confirmat — edge' },
  'eccentric-cam': { pl: 'Mimośród — tarcza (kieszeń)', en: 'Eccentric — cam (pocket)' },
  'eccentric-bolt': { pl: 'Mimośród — trzpień', en: 'Eccentric — bolt' },
  'through-face': { pl: 'Przelot — otwór na wylot (lico)', en: 'Through — through hole (face)' },
  'through-edge': { pl: 'Przelot — otwór na wylot (krawędź)', en: 'Through — through hole (edge)' },
  'hinge-cup': { pl: 'Zawias — miska Ø35', en: 'Hinge — cup Ø35' },
  'hinge-screw': { pl: 'Zawias — wkręt koszyka', en: 'Hinge — cup screw' },
  'hinge-plate': { pl: 'Zawias — płytka montażowa', en: 'Hinge — mounting plate' },
  'hinge-plate-10': { pl: 'Płytka zawiasu Ø10', en: 'Hinge plate Ø10' },
  'system32': { pl: 'System 32 — rząd Ø5', en: 'System 32 — row Ø5' },
  'hinge-clamp': { pl: 'Zawias szklany — zacisk', en: 'Glass hinge — clamp' },
  'handle': { pl: 'Uchwyt', en: 'Handle' },
  'runner': { pl: 'Prowadnica szuflady', en: 'Drawer runner' },
  'dowel': { pl: 'Kołek', en: 'Dowel' },
  'groove': { pl: 'Rowek pleców', en: 'Back groove' },
  'cutout': { pl: 'Wycięcie w blacie', en: 'Countertop cutout' }
};

export const HOLE_TYPE_COLORS = {
  'confirmat-face': '#f2b84b',
  'confirmat-edge': '#f7d488',
  'eccentric-cam': '#7fb3ff',
  'eccentric-bolt': '#b8d4ff',
  'through-face': '#ff9f43',
  'through-edge': '#ffc078',
  'hinge-cup': '#ff7a7a',
  'hinge-screw': '#ffb0b0',
  'hinge-plate': '#ff9ad6',
  'hinge-plate-10': '#ff5cc8',
  'system32': '#8fd3ff',
  'hinge-clamp': '#ff9ad6',
  'handle': '#7fe0a0',
  'runner': '#5fd0d8',
  'dowel': '#d6b26a',
  'groove': '#c79cff',
  'cutout': '#ff9f43'
};

export function holeTypeLabel(type, lang) {
  const l = HOLE_TYPE_LABELS[type];
  if (!l) return type;
  return lang === 'en' ? l.en : l.pl;
}
export function holeDia(h) {
  if (h.type === 'groove' || h.type === 'cutout') return null;
  return h.dia || 0;
}
export function holeSizeText(h) {
  if (h.type === 'groove') return '4 × ' + (h.depth || 8);
  if (h.type === 'cutout') return Math.round(h.w) + ' × ' + Math.round(h.h) + ' mm';
  return 'Ø' + h.dia + ' × ' + (h.depth || 0);
}

// ---------- DXF wierceń jednej płyty (warstwy: OUTLINE, DRILL_5, DRILL_8, DRILL_35, GROOVE, GRAIN, LABEL) ----------
export function panelNrPadded(nr) {
  return String(nr || '').replace(/^P(\d+)$/i, (m, d) => 'P' + String(d).padStart(2, '0'));
}
export function dxfFileName(panel) {
  const nr = panelNrPadded(panel.nr || 'P00');
  const slug = asciiFold(panel.name || 'plyta').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 28) || 'plyta';
  return nr + '_' + slug + '_' + Math.round(panel.w) + 'x' + Math.round(panel.h) + '.dxf';
}
const DXF_LAYERS = [
  ['OUTLINE', 7], ['DRILL_5', 1], ['DRILL_8', 3], ['DRILL_10', 5], ['DRILL_15', 4], ['DRILL_35', 6], ['GROOVE', 2], ['CUTOUT', 5], ['GRAIN', 8], ['LABEL', 7]
];
// Zamknięty kontur zaokrąglonego prostokąta (LWPOLYLINE z bulges) na warstwie CUTOUT.
function dxfRoundedRect(x, y, w, h, r, layer) {
  const rr = Math.max(0, Math.min(r || 0, w / 2 - 0.01, h / 2 - 0.01));
  let s = '0\nLWPOLYLINE\n8\n' + layer + '\n90\n' + (rr > 0.01 ? 8 : 4) + '\n70\n1\n43\n0\n';
  if (rr <= 0.01) {
    s += '10\n' + r2(x) + '\n20\n' + r2(y) + '\n' + '10\n' + r2(x + w) + '\n20\n' + r2(y) + '\n' + '10\n' + r2(x + w) + '\n20\n' + r2(y + h) + '\n' + '10\n' + r2(x) + '\n20\n' + r2(y + h) + '\n';
    return s;
  }
  const b = 0.4142135623730951; // tan(22.5°) - łuk 90° (bulge)
  const x0 = x, x1 = x + w, y0 = y, y1 = y + h;
  const verts = [
    [x0 + rr, y0, 0],
    [x1 - rr, y0, b],
    [x1, y0 + rr, 0],
    [x1, y1 - rr, b],
    [x1 - rr, y1, 0],
    [x0 + rr, y1, b],
    [x0, y1 - rr, 0],
    [x0, y0 + rr, b]
  ];
  verts.forEach((v) => { s += '10\n' + r2(v[0]) + '\n20\n' + r2(v[1]) + '\n'; if (v[2]) s += '42\n' + v[2] + '\n'; });
  return s;
}
function dxfLayerTable() {
  let s = '0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n' + DXF_LAYERS.length + '\n';
  for (const [name, color] of DXF_LAYERS) {
    s += '0\nLAYER\n2\n' + name + '\n70\n0\n62\n' + color + '\n6\nCONTINUOUS\n';
  }
  s += '0\nENDTAB\n0\nENDSEC\n';
  return s;
}
export function layerForHole(h) {
  if (h.type === 'groove') return 'GROOVE';
  const d = Math.round(h.dia || 0);
  if (d >= 30) return 'DRILL_35';
  if (d >= 12) return 'DRILL_15';
  if (d >= 9) return 'DRILL_10';
  if (d >= 7) return 'DRILL_8';
  return 'DRILL_5';
}
export function buildPanelDXF(panel) {
  const w = Number(panel.w) || 0, h = Number(panel.h) || 0, t = Number(panel.t) || 18;
  const holes = panel.holes || [];
  let out = '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n0\nENDSEC\n';
  out += dxfLayerTable();
  out += '0\nSECTION\n2\nENTITIES\n';
  // obrys zamknięty
  out += '0\nLWPOLYLINE\n8\nOUTLINE\n90\n4\n70\n1\n43\n0\n' +
    '10\n0\n20\n0\n10\n' + w + '\n20\n0\n10\n' + w + '\n20\n' + h + '\n10\n0\n20\n' + h + '\n';
  let circCount = 0;
  for (const hole of holes) {
    if (hole.type === 'cutout') {
      out += dxfRoundedRect(hole.x0, hole.y0, hole.w, hole.h, hole.r || 0, 'CUTOUT');
      continue;
    }
    if (hole.type === 'groove') {
      const hw = (hole.width || 4) / 2;
      let x1 = Number(hole.x1), y1 = Number(hole.y1), x2 = Number(hole.x2), y2 = Number(hole.y2);
      const vertical = Math.abs(x2 - x1) < 0.01;
      if (vertical) { x1 -= hw; x2 -= hw; } else { y1 -= hw; y2 -= hw; }
      out += '0\nLINE\n8\nGROOVE\n10\n' + r2(x1) + '\n20\n' + r2(y1) + '\n11\n' + r2(x2) + '\n21\n' + r2(y2) + '\n';
      if (vertical) { x1 += hw * 2; x2 += hw * 2; } else { y1 += hw * 2; y2 += hw * 2; }
      out += '0\nLINE\n8\nGROOVE\n10\n' + r2(x1) + '\n20\n' + r2(y1) + '\n11\n' + r2(x2) + '\n21\n' + r2(y2) + '\n';
      continue;
    }
    const layer = layerForHole(hole);
    out += '0\nCIRCLE\n8\n' + layer + '\n10\n' + r2(hole.x) + '\n20\n' + r2(hole.y) + '\n40\n' + r2((hole.dia || 5) / 2) + '\n';
    circCount++;
  }
  // kierunek słojów
  const grain = panel.grain;
  if (grain === 0 || grain === 90) {
    const cxy = [w / 2, h / 2];
    const dx = grain === 0 ? w * 0.18 : 0, dy = grain === 0 ? 0 : h * 0.18;
    const ex = w * (grain === 0 ? 0.14 : 0.07);
    const ey = h * (grain === 0 ? 0.07 : 0.14);
    const ax = grain === 0 ? cxy[0] - w * 0.3 : cxy[0], ay = grain === 0 ? cxy[1] : cxy[1] - h * 0.3;
    const bx = ax + dx * 2, by = ay + dy * 2;
    out += '0\nLINE\n8\nGRAIN\n10\n' + r2(ax) + '\n20\n' + r2(ay) + '\n11\n' + r2(bx) + '\n21\n' + r2(by) + '\n';
    // groty strzałki
    out += '0\nLINE\n8\nGRAIN\n10\n' + r2(bx) + '\n20\n' + r2(by) + '\n11\n' + r2(bx - ex * (grain === 0 ? 1 : 0) - ey * (grain === 0 ? 0 : 1)) + '\n21\n' + r2(by - ey * (grain === 0 ? 0 : 1) * 1) + '\n';
  }
  // etykieta
  const label = asciiFold(panelNrPadded(panel.nr || '') + ' ' + (panel.name || '') + ' ' + Math.round(w) + 'x' + Math.round(h) + 'x' + t);
  out += '0\nTEXT\n8\nLABEL\n10\n0\n20\n' + r2(-35) + '\n40\n18\n1\n' + label + '\n';
  out += '0\nENDSEC\n0\nEOF\n';
  return out;
}

// ---------- schematyczna mapa SVG płyty ----------
// panel: { nr, name, w, h, t, grain, holes }, tFun: (key)=>string, lang: 'pl'|'en'
export function drillMapSVG(panel, tFun, lang) {
  const w = Number(panel.w) || 0, h = Number(panel.h) || 0;
  const holes = panel.holes || [];
  const maxD = Math.max(w, h, 1);
  const pad = Math.max(34, maxD * 0.07);
  const VW = w + pad * 2, VH = h + pad * 2;
  const fs = Math.max(9, maxD * 0.028);
  const sw = Math.max(1, maxD * 0.004);
  const cr = (dia) => Math.max(dia / 2, maxD * 0.009);
  let svg = '<svg class="drill-map" viewBox="0 0 ' + r1(VW) + ' ' + r1(VH) + '" xmlns="http://www.w3.org/2000/svg">';
  // obrys + wymiary
  svg += '<rect x="' + pad + '" y="' + pad + '" width="' + w + '" height="' + h + '" fill="#23252d" stroke="#6f7686" stroke-width="' + r2(sw * 1.5) + '"/>';
  // słój
  if (panel.grain === 0 || panel.grain === 90) {
    const cx = pad + w / 2, cy = pad + h / 2;
    let x1, y1, x2, y2;
    if (panel.grain === 0) { x1 = pad + w * 0.08; x2 = pad + w * 0.92; y1 = y2 = cy; }
    else { y1 = pad + h * 0.08; y2 = pad + h * 0.92; x1 = x2 = cx; }
    svg += '<line x1="' + r1(x1) + '" y1="' + r1(y1) + '" x2="' + r1(x2) + '" y2="' + r1(y2) + '" stroke="#5b6273" stroke-width="' + r2(sw) + '" stroke-dasharray="' + r1(fs * 1.2) + ' ' + r1(fs * 0.8) + '" opacity="0.7"/>';
    const ax = panel.grain === 0 ? x2 : x1, ay = panel.grain === 0 ? y2 : y1;
    const s = fs * 1.3;
    svg += '<polyline points="' + [r1(ax - (panel.grain === 0 ? s : 0)), r1(ay - (panel.grain === 0 ? 0 : 0)), r1(ax), r1(ay), r1(ax - (panel.grain === 0 ? 0 : s)), r1(ay - (panel.grain === 0 ? 0 : -s))].join(' ') + '" fill="none" stroke="#5b6273" stroke-width="' + r2(sw) + '"/>';
  }
  // otwory
  let n = 0;
  holes.forEach((hole) => {
    const col = HOLE_TYPE_COLORS[hole.type] || '#cccccc';
    const x = pad + hole.x, y = pad + (h - hole.y); // SVG: y w dół, mapa: Y od dołu
    if (hole.type === 'system32') {
      // rzędy systemu 32: setki otworów — bez numerów, mniejsze kropki
      const rs = Math.min(cr(hole.dia || 5) * 0.55, Math.max(1.4, maxD * 0.0035));
      svg += '<circle cx="' + r1(x) + '" cy="' + r1(y) + '" r="' + r1(rs) + '" fill="' + col + '" fill-opacity="0.8"/>';
      return;
    }
    n++;
    if (hole.type === 'cutout') {
      const rx0 = pad + (hole.x0 != null ? hole.x0 : hole.x - hole.w / 2);
      const ry0 = pad + (h - ((hole.y0 != null ? hole.y0 : hole.y - hole.h / 2) + hole.h));
      svg += '<rect x="' + r1(rx0) + '" y="' + r1(ry0) + '" width="' + r1(hole.w) + '" height="' + r1(hole.h) + '" rx="' + r1(hole.r || 0) + '" fill="none" stroke="' + col + '" stroke-width="' + r2(sw * 1.6) + '" stroke-dasharray="' + r1(fs * 0.8) + ' ' + r1(fs * 0.4) + '"/>';
      return;
    }
    if (hole.type === 'groove') {
      const x1 = pad + hole.x1, y1 = pad + (h - hole.y1), x2 = pad + hole.x2, y2 = pad + (h - hole.y2);
      svg += '<line x1="' + r1(x1) + '" y1="' + r1(y1) + '" x2="' + r1(x2) + '" y2="' + r1(y2) + '" stroke="' + col + '" stroke-width="' + r1(Math.max(2, (hole.width || 4) * 0.6)) + '" stroke-dasharray="' + r1(fs * 0.9) + ' ' + r1(fs * 0.5) + '"/>';
      svg += '<text x="' + r1(x1) + '" y="' + r1(y1 - fs * 0.5) + '" font-size="' + r1(fs * 0.85) + '" fill="' + col + '" text-anchor="start">' + n + '</text>';
      return;
    }
    const rr = cr(hole.dia || 5);
    const cy = y;
    if (hole.side === 'edge') {
      // otwór krawędziowy — romb na obrysie
      const d = rr * 1.25;
      svg += '<polygon points="' + [r1(x), r1(cy - d), r1(x + d), r1(cy), r1(x), r1(cy + d), r1(x - d), r1(cy)].join(' ') + '" fill="none" stroke="' + col + '" stroke-width="' + r2(sw * 1.4) + '"/>';
      svg += '<circle cx="' + r1(x) + '" cy="' + r1(cy) + '" r="' + r1(d * 0.35) + '" fill="' + col + '"/>';
    } else {
      svg += '<circle cx="' + r1(x) + '" cy="' + r1(cy) + '" r="' + r1(rr) + '" fill="' + (hole.dia >= 15 ? 'none' : col) + '" fill-opacity="0.35" stroke="' + col + '" stroke-width="' + r2(sw * 1.35) + '"/>';
      if (hole.dia >= 15) svg += '<circle cx="' + r1(x) + '" cy="' + r1(cy) + '" r="' + r1(rr * 0.28) + '" fill="' + col + '"/>';
    }
    const off = rr + fs * 0.35;
    svg += '<text x="' + r1(x + off) + '" y="' + r1(cy - off * 0.4) + '" font-size="' + r1(fs * 0.85) + '" fill="#e8e9ec" font-weight="700">' + n + '</text>';
  });
  // opisy wymiarów
  svg += '<text x="' + r1(pad + w / 2) + '" y="' + r1(pad - fs * 0.55) + '" font-size="' + r1(fs * 0.95) + '" fill="#c7ccd6" text-anchor="middle">' + Math.round(w) + ' mm</text>';
  svg += '<text x="' + r1(pad - fs * 0.45) + '" y="' + r1(pad + h / 2) + '" font-size="' + r1(fs * 0.95) + '" fill="#c7ccd6" text-anchor="middle" transform="rotate(-90 ' + r1(pad - fs * 0.45) + ' ' + r1(pad + h / 2) + ')">' + Math.round(h) + ' mm</text>';
  svg += '</svg>';
  return svg;
}
