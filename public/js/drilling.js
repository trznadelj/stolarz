// Mapy wierceń (drilling maps) — czysta matematyka (bez three.js), wspólna dla sceny 3D,
// instrukcji składania i eksportu DXF/CNC.
// Układ płyty: X od lewej, Y od dołu, mm; lico to strona +Z płyty (faceSign +1 = lico, -1 = tył).
import { handleSpecFor, handleHoleOffsets, HANDLE_HOLE_DIA, HANDLE_HOLE_DEPTH } from './handles.js';
import { panelNrPadded } from './panel-ids.js';
import { drawerDims } from './drawer-systems.js';
import { asciiFold, escXml as escSvg } from './format.js';
import { isConnType, connectorSpec, eccentricVariant } from './connectors.js';
import { renderDrillMapSVG } from './drilling-drawing.js';
import { r1, r2Raw as r2 } from './util.js';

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

// S173: układ mimośrodu (Minifix 15) względem płyty B — płyty z KRAWĘDZIĄ przy złączu (tunel + kieszeń tarczy).
// Płyta B leży „na boku": jej krawędź dotyka LICA płyty A. Lokalny układ łącznika:
//  +Z = oś śruby wchodząca w LICO płyty A (prostopadła do lica A); -Z = tunel Ø8×34 wchodzący w KRAWĘDŹ płyty B,
//  +X = normalna wewnętrznego (dostępnego) lica płyty B (od krawędzi w stronę wnętrza szafki), +Y = linia złącza.
// Początek układu = punkt na krawędzi B (początek tunelu). Kieszeń Ø15×14 leży w LICU B od wnętrza,
// jej środek jest 34 mm od krawędzi B (koniec tunelu) — dokładnie na osi śruby/tunelu (bez przesunięcia bocznego).
export function eccentricCamLayout(panelEl, conn) {
  const w = panelEl.width || 0, h = panelEl.height || 0, t = panelEl.thickness || 18;
  if (!w || !h || !conn) return null;
  const tp = trOf(panelEl), tc = trOf(conn);
  const Ppos = [tp.x, tp.y, tp.z], Pq = eulerQuat(tp.rx, tp.ry, tp.rz);
  const PinvQ = qInv(Pq);
  const Cpos = [tc.x, tc.y, tc.z], Cq = eulerQuat(tc.rx, tc.ry, tc.rz);
  const cLocal = qRot(PinvQ, vSub(Cpos, Ppos));
  const bLocal = vNorm(qRot(PinvQ, qRot(Cq, [0, 0, 1])));
  if (Math.abs(bLocal[2]) > 0.75) return null;              // to płyta A (śruba wchodzi w jej lico), nie B
  if (Math.abs(cLocal[2]) > Math.min(3, t / 2)) return null; // punkt na krawędzi B = środek grubości B
  if (Math.abs(cLocal[0]) > w / 2 + 2 || Math.abs(cLocal[1]) > h / 2 + 2) return null;
  const offLocal = qRot(PinvQ, qRot(Cq, [1, 0, 0]));        // +X łącznika w układzie płyty B
  const faceSign = Math.sign(offLocal[2] || 1);             // lico B od strony wnętrza (kierunek camDir)
  if (!faceSign) return null;
  let td = [-bLocal[0], -bLocal[1], 0];                     // tunel: od krawędzi w głąb płyty B
  const tl = Math.hypot(td[0], td[1]);
  if (tl < 0.75) return null;
  td = [td[0] / tl, td[1] / tl, 0];
  const ox = cLocal[0], oy = cLocal[1];
  let od = [bLocal[0], bLocal[1], 0];               // kierunek na zewnątrz krawędzi B (przeciwny do tunelu)
  const ol = Math.hypot(od[0], od[1]) || 1;
  od = [od[0] / ol, od[1] / ol, 0];
  let distEdge = Infinity, edge = null;
  if (Math.abs(od[0]) > 1e-6) {
    const tx = ((od[0] > 0 ? w / 2 : -w / 2) - ox) / od[0];
    if (tx >= -0.5 && tx < distEdge && Math.abs(oy + od[1] * tx) <= h / 2 + 1.5) { distEdge = Math.max(0, tx); edge = od[0] > 0 ? 'right' : 'left'; }
  }
  if (Math.abs(od[1]) > 1e-6) {
    const ty = ((od[1] > 0 ? h / 2 : -h / 2) - oy) / od[1];
    if (ty >= -0.5 && ty < distEdge && Math.abs(ox + od[0] * ty) <= w / 2 + 1.5) { distEdge = Math.max(0, ty); edge = od[1] > 0 ? 'top' : 'bottom'; }
  }
  if (!Number.isFinite(distEdge) || !edge || distEdge > 4) return null;
  const spec = connectorSpec(conn);
  const camDist = spec.camDist != null ? spec.camDist : 34;   // tunel Ø8×34: od krawędzi do środka kieszeni
  const camR = spec.camR != null ? spec.camR : spec.camDia / 2;
  const tunnelDia = spec.tunnelDia != null ? spec.tunnelDia : 8;
  const edgePoint = [ox + td[0] * distEdge, oy + td[1] * distEdge];
  const pocket = [edgePoint[0] + td[0] * camDist, edgePoint[1] + td[1] * camDist];
  const tunnelCenter = [edgePoint[0] + td[0] * camDist / 2, edgePoint[1] + td[1] * camDist / 2, 0];
  const validPocket = Math.abs(pocket[0]) <= w / 2 - camR - 0.5 && Math.abs(pocket[1]) <= h / 2 - camR - 0.5;
  const ya = qRot(PinvQ, qRot(Cq, [0, 1, 0]));
  let yd = [ya[0], ya[1], 0];
  const yl = Math.hypot(yd[0], yd[1]) || 1;
  yd = [yd[0] / yl, yd[1] / yl, 0];
  return {
    faceSign, cLocal, tunnelDir: td, yDir: yd, thickness: t, distEdge, edge, edgePoint,
    tunnel: { center: tunnelCenter, dir: [td[0], td[1], 0], dia: tunnelDia, depth: camDist },
    pocket, camDist, camR, validPocket,
    camDia: spec.camDia, camDepth: spec.camDepth,
    faceDia: spec.faceDia || 5, faceDepth: spec.faceDepth || 12
  };
}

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
      // S458: w krawędzi „na wylot” tylko przez krótkie elementy (np. listwa); w długiej płycie głębokość
      // ograniczona do długości śruby (max 70 mm) — śruba M6×60 nie wierci 964 mm w poprzek płyty.
      const edgeMax = Math.min(Number(spec.length) || 60, 70);
      if (Math.abs(dLocal[2]) > 0.75) {
        if (Math.abs(cLocal[0]) <= w / 2 - 1 && Math.abs(cLocal[1]) <= h / 2 - 1 && Math.abs(cLocal[2]) <= t / 2 + 12) {
          holes.push({ type: 'through', kind: 'face', face: 0, edge: null, r: rr, dia, depth: t + 6, center: [cLocal[0], cLocal[1], 0], dir: [0, 0, 1] });
        }
      } else if (Math.abs(dLocal[0]) > 0.75) {
        if (Math.abs(cLocal[1]) <= h / 2 - 1 && Math.abs(cLocal[2]) <= t / 2 + 1 && Math.abs(cLocal[0]) <= w / 2 + 24) {
          const nearEdge = Math.abs(cLocal[0]) > w / 2 - t - 12;
          const edge = nearEdge ? (cLocal[0] < 0 ? 'left' : 'right') : (dLocal[0] > 0 ? 'left' : 'right');
          holes.push({ type: 'through', kind: 'edge', face: 0, edge, r: rr, dia, depth: Math.min(w + 6, edgeMax), center: [0, cLocal[1], cLocal[2]], dir: dLocal.slice() });
        }
      } else if (Math.abs(dLocal[1]) > 0.75) {
        if (Math.abs(cLocal[0]) <= w / 2 - 1 && Math.abs(cLocal[2]) <= t / 2 + 1 && Math.abs(cLocal[1]) <= h / 2 + 24) {
          const nearEdge = Math.abs(cLocal[1]) > h / 2 - t - 12;
          const edge = nearEdge ? (cLocal[1] < 0 ? 'bottom' : 'top') : (dLocal[1] > 0 ? 'bottom' : 'top');
          holes.push({ type: 'through', kind: 'edge', face: 0, edge, r: rr, dia, depth: Math.min(h + 6, edgeMax), center: [cLocal[0], 0, cLocal[2]], dir: dLocal.slice() });
        }
      }
      continue;
    }
    if (c.type === 'eccentric') {
      // S173 — Minifix 15: śruba w LICU płyty A (bez tunelu), tunel Ø8×34 w KRAWĘDZI płyty B,
      // kieszeń Ø15×14 w LICU płyty B 34 mm od krawędzi (na osi tunelu), kołki równolegle.
      //  płyta A (lico): Ø5×12 (gwint śruby) + 2× Ø8×12,5 (kołki) — wszystkie prostopadłe do lica A;
      //  płyta B (krawędź + lico): tunel Ø8×34 + 2× Ø8×12,5 w KRAWĘDZI, kieszeń Ø15×14 w LICU od wnętrza.
      //  S176: otwór kołka 12,5 mm (płyta 18 mm — kołek cofnięty, nie przebija płyty na wylot).
      const spec = connectorSpec(c);
      const dOff = spec.dowels ? spec.dowels.offset : 30;
      const dDepth = spec.dowels ? spec.dowels.holeDepth : 12.5;
      const dDia = spec.dowels ? spec.dowels.dia : 8;
      const bLocal = vNorm(qRot(PinvQ, screw));
      const lay = eccentricCamLayout(panelEl, c);
      if (lay) {
        // płyta B: tunel Ø8×34 w krawędzi (oś = oś śruby)
        const tn = lay.tunnel;
        holes.push({ type: 'eccentric', kind: 'tunnel', face: 0, edge: lay.edge, r: tn.dia / 2, dia: tn.dia, depth: tn.depth, center: tn.center.slice(), dir: tn.dir.slice(), connId: c.id });
        // kieszeń Ø15×14 w LICU B 34 mm od krawędzi, na osi tunelu, od wnętrza
        if (lay.validPocket) {
          const depth = spec.camDepth;
          holes.push({ type: 'eccentric', kind: 'cam', face: lay.faceSign, edge: null, r: spec.camR, dia: spec.camDia, depth, center: [lay.pocket[0], lay.pocket[1], lay.faceSign * (t / 2 - depth / 2)], dir: [0, 0, 1], connId: c.id });
        }
        // 2 kołki w krawędzi B (±30 mm wzdłuż linii złącza), ta sama oś co kołki w licu A
        for (const s of [-1, 1]) {
          const ex = lay.edgePoint[0] + s * dOff * lay.yDir[0];
          const ey = lay.edgePoint[1] + s * dOff * lay.yDir[1];
          const cx = ex + lay.tunnelDir[0] * dDepth / 2;
          const cy = ey + lay.tunnelDir[1] * dDepth / 2;
          if (Math.abs(cx) <= w / 2 - dDia / 2 - 0.5 && Math.abs(cy) <= h / 2 - dDia / 2 - 0.5) {
            holes.push({ type: 'dowel', kind: 'edge', face: 0, edge: lay.edge, r: dDia / 2, dia: dDia, depth: dDepth, center: [cx, cy, 0], dir: lay.tunnelDir.slice(), connId: c.id });
          }
        }
        continue;
      }
      // płyta A: Ø5×12 w LICU (gwint śruby) + 2× Ø8×12,5 w LICU (kołki) — prostopadłe do lica
      if (Math.abs(bLocal[2]) > 0.75) {
        const faceSign = Math.sign(cLocal[2] || 1);
        const inward = bLocal[2] * (-faceSign);
        if (inward > 0.75 && Math.abs(Math.abs(cLocal[2]) - t / 2) <= 10 && Math.abs(cLocal[0]) <= w / 2 - 1 && Math.abs(cLocal[1]) <= h / 2 - 1) {
          const fd = spec.faceDepth != null ? spec.faceDepth : 12;
          const fDia = spec.faceDia != null ? spec.faceDia : 5;
          holes.push({ type: 'eccentric', kind: 'face', face: faceSign, edge: null, r: fDia / 2, dia: fDia, depth: fd, center: [cLocal[0], cLocal[1], faceSign * (t / 2 - fd / 2)], dir: [0, 0, 1], connId: c.id });
          const ya = qRot(PinvQ, qRot(Cq, [0, 1, 0]));
          let ydA = [ya[0], ya[1], 0];
          const ylA = Math.hypot(ydA[0], ydA[1]) || 1;
          ydA = [ydA[0] / ylA, ydA[1] / ylA, 0];
          for (const s of [-1, 1]) {
            const dx = cLocal[0] + s * dOff * ydA[0];
            const dy = cLocal[1] + s * dOff * ydA[1];
            if (Math.abs(dx) <= w / 2 - dDia / 2 - 1 && Math.abs(dy) <= h / 2 - dDia / 2 - 1) {
              holes.push({ type: 'dowel', kind: 'face', face: faceSign, edge: null, r: dDia / 2, dia: dDia, depth: dDepth, center: [dx, dy, faceSign * (t / 2 - dDepth / 2)], dir: [0, 0, 1], connId: c.id });
            }
          }
        }
      }
      continue;
    }
    // S176: otwór pod łeb konfirmatu Ø8 (łeb wpuszczony równo z licem — nie wystaje).
    const r = 4;
    const rEdge = 3.2;
    // 1) otwór pod śrubę: na wylot w płycie przewiercanej albo ślepy z krawędzi
    if (Math.abs(dLocal[2]) > 0.75) {
      if (Math.abs(cLocal[0]) <= w / 2 - 1 && Math.abs(cLocal[1]) <= h / 2 - 1 + 0.02 && Math.abs(Math.abs(cLocal[2]) - t / 2) <= 10.02) { // S598: margines 0.02 mm (pozycje na granicy tolerancji)
        const headSide = -Math.sign(dLocal[2]) || 1;
        holes.push({ type: 'confirmat', kind: 'face', face: headSide, edge: null, r, depth: t + 6, center: [cLocal[0], cLocal[1], 0], dir: [0, 0, 1] });
      }
    }
    if (Math.abs(dLocal[0]) > 0.75) {
      const edgeSx = Math.sign(cLocal[0] || 1);
      const distEdge = Math.abs(cLocal[0]) - w / 2;
      const into = dLocal[0] * (-edgeSx);
      if (into > 0.75 && distEdge >= -10.02 && distEdge <= t + 12.02 && Math.abs(cLocal[1]) <= h / 2 - 1 + 0.02 && Math.abs(cLocal[2]) <= t / 2 + 1 + 0.02) { // S598: margines 0.02 mm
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
      return { type: 'through-edge', side: 'edge', edge: ch.edge, faceSign: Math.sign(op[2]) || 1, dia: ch.dia || 6.5, depth: r1(Math.min(w, ch.depth || w)), x: ch.edge === 'left' ? 0 : r1(w), y: r1(ch.center[1] + h / 2), z: r1(op[2]) };
    }
    return { type: 'through-edge', side: 'edge', edge: ch.edge, faceSign: Math.sign(op[2]) || 1, dia: ch.dia || 6.5, depth: r1(Math.min(h, ch.depth || h)), x: r1(ch.center[0] + w / 2), y: ch.edge === 'bottom' ? 0 : r1(h), z: r1(op[2]) };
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
  if (ch.type === 'dowel') {
    const op = vSub(ch.center, vScale(ch.dir, ch.depth / 2));
    if (ch.kind === 'face') {
      return { type: 'dowel', side: 'face', faceSign: ch.face || 1, dia: ch.dia || 8, depth: ch.depth || 12.5, x: r1(ch.center[0] + w / 2), y: r1(ch.center[1] + h / 2), z: 0 };
    }
    if (ch.edge === 'left' || ch.edge === 'right') {
      return { type: 'dowel', side: 'edge', edge: ch.edge, faceSign: Math.sign(op[2]) || 1, dia: ch.dia || 8, depth: ch.depth || 12.5, x: ch.edge === 'left' ? 0 : r1(w), y: r1(ch.center[1] + h / 2), z: r1(op[2]) };
    }
    return { type: 'dowel', side: 'edge', edge: ch.edge, faceSign: Math.sign(op[2]) || 1, dia: ch.dia || 8, depth: ch.depth || 12.5, x: r1(ch.center[0] + w / 2), y: ch.edge === 'bottom' ? 0 : r1(h), z: r1(op[2]) };
  }
  if (ch.type === 'eccentric' && ch.kind === 'face') {
    // S173: ślepy otwór Ø5×12 w LICU płyty A (gwint śruby MM11-34-EU)
    return { type: 'eccentric-face', side: 'face', faceSign: ch.face || 1, dia: ch.dia || 5, depth: ch.depth || 12, x: r1(ch.center[0] + w / 2), y: r1(ch.center[1] + h / 2), z: 0 };
  }
  // mimośród — tunel Ø8×34 w KRAWĘDZI płyty B (do kieszeni tarczy)
  const op = vSub(ch.center, vScale(ch.dir, ch.depth / 2));
  if (ch.edge === 'left' || ch.edge === 'right') {
    return { type: 'eccentric-tunnel', side: 'edge', edge: ch.edge, faceSign: Math.sign(op[2]) || 1, dia: ch.dia || 8, depth: ch.depth || 34, x: ch.edge === 'left' ? 0 : r1(w), y: r1(ch.center[1] + h / 2), z: r1(op[2]) };
  }
  return { type: 'eccentric-tunnel', side: 'edge', edge: ch.edge, faceSign: Math.sign(op[2]) || 1, dia: ch.dia || 8, depth: ch.depth || 34, x: r1(ch.center[0] + w / 2), y: ch.edge === 'bottom' ? 0 : r1(h), z: r1(op[2]) };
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

function addHandleHoles(el, holes, cx, cy, horizontal, spanLimit, projectMode) {
  const spec = handleSpecFor(el, projectMode);
  if (!spec || spec.type === 'none') return;
  const w = el.width || 0, h = el.height || 0;
  const add = (hx, hy) => pushIfValid(holes, w, h, { type: 'handle', side: 'face', faceSign: 1, dia: HANDLE_HOLE_DIA, depth: HANDLE_HOLE_DEPTH, x: r1(hx + w / 2), y: r1(hy + h / 2) });
  // gałka: 1 otwór, uchwyt łukowy: 2 otwory w rozstawie wg katalogu (handles.js); profil/Gola: bez wiercenia
  handleHoleOffsets(spec, horizontal, spanLimit).forEach((o) => add(cx + o.x, cy + o.y));
}

// S270: minimalny odstęp środka otworu pod półkę (Ø5) od otworu zawiasu (płytka Ø10/Ø5, miska Ø35).
export const SHELF_HINGE_MIN_GAP = 25;

// Szablony z korpusami szafek (boki z systemem 32).
export const SYSTEM32_KINDS = ['szafka', 'szafka-pod-zlew', 'szafka-kuchenna', 'szuflady-kuchnia', 'szafka-cargo', 'szafka-cargo-wysoka', 'szafka-pod-piekarnik', 'szafka-lustro', 'szafka-wiszaca', 'szafa', 'szafa-przesuwna', 'witryna', 'komoda', 'komoda-d', 'komoda-mix', 'rtv', 'regal', 'regal-schodkowy', 'slupek', 'nocna'];

// S178: półka (panel poziomy w korpusie) — montowana na bolcach podpółkowych, bez kołków i wkrętów.
export function isShelfPanel(el) {
  if (!el || el.type !== 'panel' || el.light) return false;
  if (el.ovenShelf === true) return true; // S582 (K-19): półka nośna pod piekarnikiem (AGD)
  const nm = String(el.name || '').trim();
  return /^(półka|shelf)(\s+\d+)?$/i.test(nm) || /^(półka-połówka|half shelf)$/i.test(nm);
}

// ---------- główna funkcja: wiercenia per element ----------
export function computeDrilling(elements, scopeSet, opts) {
  const els = (elements || []).filter((e) => e && (!scopeSet || scopeSet.has(e.id)));
  const handleMode = opts && opts.handleMode; // S387: tryb uchwytów projektu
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
      if (el.handle !== false) addHandleHoles(el, arr, 0, h * 0.05, true, Math.min(400, w * 0.5), handleMode);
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
    // S229: skrzydło szklane (witryna) — szyba bez otworów: żadnych miseczek Ø35/13, wkrętów ani uchwytu w szkle.
    const glassFront = el.glassFront === true || isGlassHinge || el.materialId === 'm-glass4';
    const isCornerHinge = hType === 'cup-corner';
    const isHalfHinge = hType === 'cup-half';
    // S271: drzwi wpuszczone (doorMount === 'internal') / zawias inset - płytka na wewnętrznej ściance boku
    // (x = krawędź frontu + szczelina), oś przegubu na licu frontu (z = +t/2), płytka ~38 mm od czoła korpusu.
    const insetMount = !isGlassHinge && !isFlap && !isCornerHinge
      && (el.doorMount === 'internal' || hType === 'cup-inset')
      && (hType === 'cup' || hType === 'cup-inset' || hType === 'cup-half' || hType === 'cup-push');
    const mountGap = insetMount ? (Number(el.mountGap) > 0 ? Number(el.mountGap) : 3) : 0;
    const armLen = isCornerHinge ? 24 : 34;
    const plateXLocal = insetMount
      ? hingeSign * (w / 2 + mountGap + 1 - (isHalfHinge ? 9.5 : 0))
      : hingeSign * (w / 2 - 15 - (isHalfHinge ? 9.5 : 0) + (isCornerHinge ? 5 : 0));
    const plateZLocal = insetMount ? (t / 2 - armLen - 4) : (-t / 2 - armLen - 4);
    if (hingeCount > 0) {
      const span = Math.max(1, hingeCount - 1);
      for (let i = 0; i < hingeCount; i++) {
        const hy = (h / 2) - 80 - i * ((h - 160) / span);
        if (!glassFront) {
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
    if (el.handle !== false && !glassFront) {
      // uchwyt pionowy przy krawędzi otwierania (front uchylny — niżej, jak w scene.js)
      const cy = el.handleY != null ? Number(el.handleY) || 0 : (isFlap ? -h * 0.36 : -h * 0.05); // S295: jak w scene.js
      addHandleHoles(el, arr, -hingeSign * (w / 2 - 30), cy, false, Math.min(400, h * 0.55), handleMode);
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
      if (el.handle !== false) addHandleHoles(el, arr, 0, 0, true, Math.min(400, (el.width || 500) * 0.5), handleMode);
      continue;
    }
    const dv = drawerDims(el);
    const connType = el.connector === 'eccentric' ? 'eccentric' : 'confirmat';
    const connSpec = connType === 'eccentric' ? connectorSpec({ type: 'eccentric', variant: el.connectorVariant }) : null;
    const faceType = connType === 'eccentric' ? 'eccentric-face' : 'confirmat-face';
    const faceDia = connType === 'eccentric' ? connSpec.camDia : 8;        // Ø kieszeni tarczy (mimośród) / łba (konfirmat)
    const faceDepth = connType === 'eccentric' ? connSpec.camDepth : 13;
    // S173: mimośród — płyta A (front od tyłu / bok od wewnątrz) ma w LICU śrubę Ø5×12 + 2× Ø8 na kołki;
    // płyta B (krawędź + lico) ma w KRAWĘDZI tunel Ø8×34 + 2× Ø8 na kołki, a w LICU kieszeń Ø15 34 mm od krawędzi (na osi tunelu).
    const camDist = connSpec ? connSpec.camDist : 34;
    const tunnelDia = connSpec ? connSpec.tunnelDia : 8, tunnelDepth = connSpec ? connSpec.tunnelDepth : 34;
    const screwDia = connSpec ? connSpec.screwDia : 5, screwDepth = connSpec ? connSpec.screwDepth : 12;
    const dowelDia = connSpec ? connSpec.dowels.dia : 8;
    const dowelDepth = connSpec ? connSpec.dowels.holeDepth : 12.5;
    const dowelOffNom = connSpec ? connSpec.dowels.offset : 30;
    const edgeType = connType === 'eccentric' ? 'eccentric-tunnel' : 'confirmat-edge';
    const edgeDia = connType === 'eccentric' ? tunnelDia : 5;
    const edgeDepth = connType === 'eccentric' ? tunnelDepth : 34;
    const fW = dv.frontW, fH = dv.frontH, sT = dv.sideT, sH = dv.sideH, sD = dv.boxDepth;
    const yB = -fH / 2 + 22; // jak w scene.js (dół skrzyni 22 mm nad dolną krawędzią frontu)
    const sideX = dv.boxOuterW / 2 - sT / 2;
    const sideYs = [yB + sH * 0.3, yB + sH * 0.7];
    const dowelOffYs = Math.max(12, Math.min(dowelOffNom, (sideYs[1] - sideYs[0]) / 2 - 8));
    // front
    const front = [];
    if (!dv.metal) {
      for (const sx of [-1, 1]) for (const yy of sideYs) {
        const boltX = fW / 2 + sx * sideX;
        const yF = yy + fH / 2;
        if (connType === 'eccentric') {
          // płyta A = front (od tyłu, faceSign -1): śruba Ø5×12 w licu + 2 kołki Ø8 w licu;
          // płyta B = bok szuflady: tunel Ø8×34 + 2× Ø8 w przedniej krawędzi, kieszeń Ø15 na boku 34 mm od krawędzi.
          pushIfValid(front, fW, fH, { type: 'eccentric-face', side: 'face', faceSign: -1, dia: screwDia, depth: screwDepth, x: r1(boltX), y: r1(yF), z: 0 });
          for (const ds of [-1, 1]) {
            pushIfValid(front, fW, fH, { type: 'dowel', side: 'face', faceSign: -1, dia: dowelDia, depth: dowelDepth, x: r1(boltX), y: r1(yF + ds * dowelOffYs), z: 0 });
          }
        } else {
          pushIfValid(front, fW, fH, { type: faceType, side: 'face', faceSign: -1, dia: faceDia, depth: faceDepth, x: r1(boltX), y: r1(yF) });
        }
      }
    }
    if (el.handle !== false) addHandleHoles({ ...el, width: fW, height: fH }, front, 0, 0, true, Math.min(400, fW * 0.5), handleMode);
    // boki: prowadnica (2 x Ø5 na boku skrzyni) + łączniki do frontu (krawędź) i tyłu (lico)
    const sideBase = [];
    const back = [];
    const bottom = [];
    if (!dv.metal) {
      for (const yy of sideYs) {
        // płyta B = bok szuflady (przednia krawędź): tunel Ø8×34 + 2× Ø8×12,5 na kołki; kieszeń Ø15 w licu boku 34 mm od krawędzi
        pushIfValid(sideBase, sD, sH, { type: edgeType, side: 'edge', edge: 'left', faceSign: 0, dia: edgeDia, depth: edgeDepth, x: 0, y: r1(yy - yB), z: 0 });
        if (connType === 'eccentric') {
          for (const ds of [-1, 1]) pushIfValid(sideBase, sD, sH, { type: 'dowel', side: 'edge', edge: 'left', faceSign: 0, dia: dowelDia, depth: dowelDepth, x: 0, y: r1(yy - yB + ds * dowelOffYs), z: 0 });
          pushIfValid(sideBase, sD, sH, { type: 'eccentric-cam', side: 'face', faceSign: 1, dia: faceDia, depth: faceDepth, x: camDist, y: r1(yy - yB), z: 0 });
        }
      }
      if (connType === 'eccentric') {
        // łączniki tył–boki: płyta A = bok (od wewnątrz, faceSign 1): Ø5×12 + 2× Ø8 w licu;
        // płyta B = tył: tunel Ø8×34 + 2× Ø8 w krawędziach bocznych, kieszeń Ø15 w licu tyłu 34 mm od krawędzi.
        const backY = (dv.backH > 0) ? [0.3, 0.7].map((ey) => dv.bottomT + dv.backH * ey) : [];
        const backBoltX = sD - dv.sideT / 2;
        const dowelOffYsB = Math.max(12, Math.min(dowelOffNom, (backY.length > 1 ? Math.abs(backY[1] - backY[0]) : 80) / 2 - 8));
        for (const yy of backY) {
          pushIfValid(sideBase, sD, sH, { type: 'eccentric-face', side: 'face', faceSign: 1, dia: screwDia, depth: screwDepth, x: r1(backBoltX), y: r1(yy), z: 0 });
          for (const ds of [-1, 1]) pushIfValid(sideBase, sD, sH, { type: 'dowel', side: 'face', faceSign: 1, dia: dowelDia, depth: dowelDepth, x: r1(backBoltX), y: r1(yy + ds * dowelOffYsB), z: 0 });
        }
        // dno: płyta A = dno (Ø5×12 + 2× Ø8 w licu); płyta B = boki (tunel Ø8×34 + 2× Ø8 w dolnej krawędzi, kieszeń Ø15 w licu)
        const bWx = dv.bottomW, bDx = dv.bottomD;
        if (bWx > 60 && bDx > 60) {
          for (const bxS of [22, sD - 22]) {
            pushIfValid(sideBase, sD, sH, { type: edgeType, side: 'edge', edge: 'bottom', faceSign: 0, dia: edgeDia, depth: edgeDepth, x: r1(bxS), y: 0, z: 0 });
            pushIfValid(sideBase, sD, sH, { type: 'eccentric-cam', side: 'face', faceSign: 1, dia: faceDia, depth: faceDepth, x: r1(bxS), y: camDist, z: 0 });
            for (const ds of [-1, 1]) {
              const dx = bxS + ds * 24;
              if (dx >= 0 && dx <= sD) pushIfValid(sideBase, sD, sH, { type: 'dowel', side: 'edge', edge: 'bottom', faceSign: 0, dia: dowelDia, depth: dowelDepth, x: r1(dx), y: 0, z: 0 });
            }
          }
        }
      } else {
        for (const yy of sideYs) {
          pushIfValid(sideBase, sD, sH, { type: faceType, side: 'face', faceSign: 1, dia: faceDia, depth: faceDepth, x: r1(sD - 10), y: r1(yy - yB), z: 0 });
        }
      }
      const runY = Math.max(10, Math.min(sH - 10, 36));
      pushIfValid(sideBase, sD, sH, { type: 'runner', side: 'face', faceSign: 1, dia: 5, depth: 12, x: 37, y: r1(runY) });
      pushIfValid(sideBase, sD, sH, { type: 'runner', side: 'face', faceSign: 1, dia: 5, depth: 12, x: r1(sD - 37), y: r1(runY) });
      // tył: płyta B — tunel Ø8×34 + 2× Ø8 w krawędziach bocznych, kieszeń Ø15 w licu 34 mm od krawędzi
      if (dv.backH > 0) {
        const backY2 = [0.3, 0.7].map((ey) => dv.bottomT + dv.backH * ey);
        const dOffBack = Math.max(12, Math.min(dowelOffNom, (backY2[1] - backY2[0]) / 2 - 8));
        for (const yy of backY2) {
          const by = r1(yy - dv.bottomT);
          pushIfValid(back, dv.backW, dv.backH, { type: edgeType, side: 'edge', edge: 'left', faceSign: 0, dia: edgeDia, depth: edgeDepth, x: 0, y: by, z: 0 });
          pushIfValid(back, dv.backW, dv.backH, { type: edgeType, side: 'edge', edge: 'right', faceSign: 0, dia: edgeDia, depth: edgeDepth, x: r1(dv.backW), y: by, z: 0 });
          if (connType === 'eccentric') {
            for (const ds of [-1, 1]) {
              pushIfValid(back, dv.backW, dv.backH, { type: 'dowel', side: 'edge', edge: 'left', faceSign: 0, dia: dowelDia, depth: dowelDepth, x: 0, y: r1(by + ds * dOffBack), z: 0 });
              pushIfValid(back, dv.backW, dv.backH, { type: 'dowel', side: 'edge', edge: 'right', faceSign: 0, dia: dowelDia, depth: dowelDepth, x: r1(dv.backW), y: r1(by + ds * dOffBack), z: 0 });
            }
            pushIfValid(back, dv.backW, dv.backH, { type: 'eccentric-cam', side: 'face', faceSign: 1, dia: faceDia, depth: faceDepth, x: camDist, y: by, z: 0 });
            pushIfValid(back, dv.backW, dv.backH, { type: 'eccentric-cam', side: 'face', faceSign: 1, dia: faceDia, depth: faceDepth, x: r1(dv.backW - camDist), y: by, z: 0 });
          }
        }
      }
      // dno: 4 narożniki — przy mimośrodzie płyta A = dno (Ø5×12 + 2× Ø8 w licu), płyta B = boki (tunel + kieszeń); inaczej wkręty Ø8
      const bW = dv.bottomW, bD = dv.bottomD;
      if (bW > 60 && bD > 60) {
        for (const [ex, ey] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const bx = ex ? bW - 22 : 22, by = ey ? bD - 22 : 22;
          if (connType === 'eccentric') {
            // płyta A = dno (faceSign -1): ślepy Ø5×12 na śrubę + 2× Ø8 na kołki w licu
            const px = ex ? bW - 22 : 22, py = ey ? bD - 22 : 22;
            pushIfValid(bottom, bW, bD, { type: 'eccentric-face', side: 'face', faceSign: -1, dia: screwDia, depth: screwDepth, x: r1(px), y: r1(py), z: 0 });
            for (const ds of [-1, 1]) pushIfValid(bottom, bW, bD, { type: 'dowel', side: 'face', faceSign: -1, dia: dowelDia, depth: dowelDepth, x: r1(px), y: r1(py + ds * 24), z: 0 });
          } else {
            pushIfValid(bottom, bW, bD, { type: faceType, side: 'face', faceSign: -1, dia: faceDia, depth: faceDepth, x: r1(bx), y: r1(by), z: 0 });
          }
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
    // Wzór otworów pod prowadnice (S162):
    //  - rail (boczna rolkowa/kulkowa): 4 otwory na stronę korpusu (37 i 69 mm od przodu oraz od tyłu);
    //  - box (metalowy box): jak rail, 4 otwory na stronę korpusu (bok szuflady jest metalowy — bez otworów);
    //  - undermount (ukryta pod dnem): własny wzór prowadnicy — 2 otwory na stronę korpusu (37 mm od przodu i tyłu).
    const sysKind = dv.sys && dv.sys.kind === 'undermount' ? 'undermount' : (dv.sys && dv.sys.kind === 'box' ? 'box' : 'rail');
    const railY = dv.metal ? yB + 46 : (sysKind === 'undermount' ? yB - 12 : yB + 36);
    const railOffsets = (sysKind === 'rail' || sysKind === 'box') ? [37, 69] : [37];
    const zs = [];
    const addZ = (zz) => {
      if (!(zz <= -10)) return;
      if (zs.some((v) => Math.abs(v - zz) < 20)) return;
      zs.push(zz);
    };
    railOffsets.forEach((off) => { addZ(-off); addZ(-(sD - off)); });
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
  // S270: otwory pod półki (Ø5, rząd systemu 32 + bolce podpółkowe) nie wchodzą w strefę zawiasu.
  // Minimalny odstęp środków od otworu zawiasu (płytka Ø10 / Ø5, miska Ø35): 25 mm.
  const nearHingeZone = (arr, x, y) => {
    for (const h of arr) {
      if (!/^hinge/i.test(h.type)) continue;
      if (!Number.isFinite(h.x) || !Number.isFinite(h.y)) continue;
      if (Math.hypot(h.x - x, h.y - y) < SHELF_HINGE_MIN_GAP) return true;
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
        if (nearHingeZone(arr, hx, hy)) continue; // S270: omiń strefę zawiasu
        pushIfValid(arr, w, h, { type: 'system32', side: 'face', faceSign, dia: 5, depth: 12, x: r1(hx), y: r1(hy) });
      }
    });
    // S178: otwory pod bolce podpółkowe na wysokości spodu półki (Ø5, system 32)
    const sideTr = el.transform || {};
    els.forEach((sh) => {
      if (!sh || sh.groupId !== el.groupId || !isShelfPanel(sh)) return;
      const shTr = sh.transform || {};
      if (Math.abs(Math.sin(shTr.rx || 0)) < 0.5) return; // tylko pozioma półka
      const underY = (Number(shTr.y) || 0) - (Number(sh.thickness) || 18) / 2;
      const sy = underY - (Number(sideTr.y) || 0) + h / 2;
      if (sy < 10 || sy > h - 10) return;
      [37, w - 37].forEach((hx) => {
        if (hx < 5 || hx > w - 5) return;
        if (hasCollision(arr, hx, sy, 5)) return;
        if (nearHingeZone(arr, hx, sy)) return; // S270: bolce podpółkowe >= 25 mm od otworu zawiasu
        pushIfValid(arr, w, h, { type: 'system32', side: 'face', faceSign, dia: 5, depth: 12, x: r1(hx), y: r1(sy) });
      });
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
  // S164/S173: nazwy wprost mówią, co gdzie jest (mimośród Minifix 15: Ø5×12 w licu płyty A, tunel Ø8×34 w krawędzi B, kieszeń Ø15 w licu B od wewnątrz).
  'confirmat-face': { pl: 'Konfirmat — otwór Ø8 pod łeb Ø9,5 Hex 4 wpuszczony równo z licem (nie wystaje; zakryty naklejką/zaślepką)', en: 'Confirmat — Ø8 hole for the Ø9.5 Hex 4 head recessed flush with the face (does not protrude; covered with a sticker/cap)' },
  'confirmat-edge': { pl: 'Konfirmat — otwór Ø5 w krawędzi', en: 'Confirmat — Ø5 edge hole' },
  'eccentric-cam': { pl: 'Mimośród — kieszeń Ø15 (lico płyty B, od wewnątrz)', en: 'Eccentric — Ø15 pocket (face of board B, inside)' },
  'eccentric-face': { pl: 'Mimośród — otwór Ø5×12 w licu (śruba)', en: 'Eccentric — Ø5×12 face hole (bolt)' },
  'eccentric-tunnel': { pl: 'Mimośród — tunel Ø8×34 w krawędzi (do tarczy)', en: 'Eccentric — Ø8×34 tunnel in edge (to cam)' },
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
  'dowel': { pl: 'Kołek Ø8×30', en: 'Dowel Ø8×30' },
  'groove': { pl: 'Rowek pleców', en: 'Back groove' },
  'cutout': { pl: 'Wycięcie w blacie', en: 'Countertop cutout' }
};

export const HOLE_TYPE_COLORS = {
  'confirmat-face': '#f2b84b',
  'confirmat-edge': '#f7d488',
  'eccentric-cam': '#7fb3ff',
  'eccentric-face': '#b8d4ff',
  'eccentric-tunnel': '#a8c8ff',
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

// Wersja czarno-biała (do druku): odcienie szarości zamiast kolorów akcentów.
const HOLE_TYPE_MONO = {
  'confirmat-face': '#000000',
  'confirmat-edge': '#555555',
  'eccentric-cam': '#222222',
  'eccentric-face': '#777777',
  'eccentric-tunnel': '#666666',
  'through-face': '#000000',
  'through-edge': '#555555',
  'hinge-cup': '#000000',
  'hinge-screw': '#888888',
  'hinge-plate': '#333333',
  'hinge-plate-10': '#000000',
  'system32': '#bbbbbb',
  'hinge-clamp': '#333333',
  'handle': '#222222',
  'runner': '#444444',
  'dowel': '#777777',
  'groove': '#000000',
  'cutout': '#000000'
};
export function holeTypeMonoColor(type) { return HOLE_TYPE_MONO[type] || '#555555'; }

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
export { panelNrPadded };
export function dxfFileName(panel) {
  const nr = panelNrPadded(panel.nr || 'P00');
  const slug = asciiFold(panel.name || 'plyta').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 28) || 'plyta';
  // S469: kod pozycji (ten sam co na etykiecie/BOM) w nazwie pliku DXF.
  const code = panel.code ? String(panel.code).replace(/[^A-Za-z0-9._-]+/g, '-') + '_' : '';
  return nr + '_' + code + slug + '_' + Math.round(panel.w) + 'x' + Math.round(panel.h) + '.dxf';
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
  const label = asciiFold(panelNrPadded(panel.nr || '') + ' ' + (panel.name || '') + ' ' + Math.round(w) + 'x' + Math.round(h) + 'x' + t + (panel.code ? ' | ' + panel.code : ''));
  out += '0\nTEXT\n8\nLABEL\n10\n0\n20\n' + r2(-35) + '\n40\n18\n1\n' + label + '\n';
  out += '0\nENDSEC\n0\nEOF\n';
  return out;
}

// ---------- rysunek warsztatowy płyty (S163) ----------
// panel: { nr, name, w, h, t, grain, holes, edges/edgeBanding }, tFun: (key)=>string, lang: 'pl'|'en'
// API bez zmian: zwraca SVG (przy otworach na obu stronach płyty — dwa SVG: lico + rewers).
export function drillMapSVG(panel, tFun, lang, opts) {
  return renderDrillMapSVG(panel, {
    colors: HOLE_TYPE_COLORS,
    monoColor: holeTypeMonoColor,
    labelFn: (type) => holeTypeLabel(type, lang),
    t: tFun
  }, lang, opts);
}
