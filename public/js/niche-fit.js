// S374: „Rozszerz na szerokość wnęki” — czysta logika wyznaczania dostępnej szerokości mebla
// między ścianami a sąsiednimi meblami (bez three.js, testowalna w Node).
// selfBox / obstacles: { minX, maxX, minZ, maxZ }; room: { width, depth }.
// axis: 'x' (szerokość mebla wzdłuż X pokoju) albo 'z' (wzdłuż Z, mebel obrócony o 90/270°).
export function computeNicheFit(input) {
  const o = input || {};
  const selfBox = o.selfBox, room = o.room || {};
  const axis = o.axis === 'z' ? 'z' : 'x';
  const clearance = o.clearance != null ? Number(o.clearance) : 10;
  const wallGap = o.wallGap != null ? Number(o.wallGap) : 20;
  const minWidth = o.minWidth != null ? Number(o.minWidth) : 200;
  if (!selfBox || !(Number(room.width) > 0) || !(Number(room.depth) > 0)) return null;
  const k = axis === 'x' ? ['minX', 'maxX', 'minZ', 'maxZ'] : ['minZ', 'maxZ', 'minX', 'maxX'];
  const loK = k[0], hiK = k[1], dLoK = k[2], dHiK = k[3];
  const center = (selfBox[loK] + selfBox[hiK]) / 2;
  const bandLo = selfBox[dLoK], bandHi = selfBox[dHiK];
  const half = (axis === 'x' ? Number(room.width) : Number(room.depth)) / 2;
  let leftFace = -half, rightFace = half;
  let leftGap = wallGap, rightGap = wallGap;
  for (const ob of (o.obstacles || [])) {
    if (!ob) continue;
    const overlapD = Math.min(bandHi, ob[dHiK]) - Math.max(bandLo, ob[dLoK]);
    if (overlapD <= 20) continue;
    if (ob[hiK] <= center + 1 && ob[hiK] > leftFace) { leftFace = ob[hiK]; leftGap = clearance; }
    else if (ob[loK] >= center - 1 && ob[loK] < rightFace) { rightFace = ob[loK]; rightGap = clearance; }
  }
  const from = leftFace + leftGap;
  const to = rightFace - rightGap;
  const width = Math.floor(to - from);
  if (width < minWidth) return null;
  return {
    width, center: Math.round((from + to) / 2), from, to,
    leftFace, rightFace, axis
  };
}
