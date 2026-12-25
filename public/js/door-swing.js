import * as THREE from 'three';

// Wspƈlna geometria otwierania drzwi/szuflad (S182): skrzyd�'o drzwi i wysuw szuflady
// zatrzymuj� si�t na kolizji ze �>cian� pomieszczenia, �>cian� dzia�'ow� lub innym meblem.

// K�t otwarcia skrzyd�'a drzwi szafki, przy ktƈrym skrzyd�'o dotyka przeszkody (w planie, AABB).
// door: { x, z, width, thickness, ry, hingeSide }; obstacles: [{ minX, maxX, minZ, maxZ, label }].
// Zwraca { blocked, angle, obstacle } �?" angle to pierwszy k�t (co 5��) z kolizj� lub maxAngle.
// S319: skrzydlo drzwi w planie jako obrocony prostokat (uklad swiata XZ) - do kolizji skrzydlo-skrzydlo.
// door: { x, z, width, thickness, rx, ry, rz, hingeSide, pivotZ, y, height }; openFrac: 0..1 (ulamek maxAngle);
// opts: { maxAngle (dom. 110), hingeOut }. Ta sama geometria obrotu co doorSwingLimit / animacja w scene.js.
export function doorLeafRect(door, openFrac, opts) {
  const w = Number(door && door.width) || 0;
  const thk = Number(door && door.thickness) || 18;
  const maxAngle = (opts && opts.maxAngle) || 110;
  const deg = Math.max(0, Math.min(1, Number(openFrac) || 0)) * maxAngle;
  const eul = new THREE.Euler(Number(door && door.rx) || 0, Number(door && door.ry) || 0, Number(door && door.rz) || 0, 'XYZ');
  const axV = new THREE.Vector3(1, 0, 0).applyEuler(eul);
  const azV = new THREE.Vector3(0, 0, 1).applyEuler(eul);
  const axx = axV.x, axz = axV.z, azx = azV.x, azz = azV.z;
  const sign = door && door.hingeSide === 'right' ? 1 : -1;
  const hx = sign * (w / 2);
  const pz = (Number(door && door.pivotZ) || 0) + (Number(opts && opts.hingeOut) || 0);
  const ang = sign * deg * Math.PI / 180;
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const dx0 = -hx, dz0 = -pz;
  const rx = dx0 * ca + dz0 * sa + hx;
  const rz = -dx0 * sa + dz0 * ca + pz;
  const cx = (Number(door && door.x) || 0) + rx * axx + rz * azx;
  const cz = (Number(door && door.z) || 0) + rx * axz + rz * azz;
  // osie skrzydla w planie po obrocie: u = kierunek szerokosci, v = kierunek grubosci
  const ux = ca * axx - sa * azx, uz = ca * axz - sa * azz;
  const vx = sa * axx + ca * azx, vz = sa * axz + ca * azz;
  const rect = { cx, cz, ux, uz, vx, vz, hw: w / 2, ht: thk / 2, deg };
  const y = door && door.y != null ? Number(door.y) : null;
  const h = door && door.height != null ? Number(door.height) : null;
  if (y != null && h != null && h > 0) { rect.yLo = y - h / 2; rect.yHi = y + h / 2; }
  return rect;
}

// S319: czy dwa prostokaty skrzydel (doorLeafRect) nachodza na siebie w planie (SAT, osie OBB); margin w mm.
export function doorLeafRectsOverlap(a, b, margin) {
  if (!a || !b) return false;
  if (a.yLo != null && b.yLo != null && Math.min(a.yHi, b.yHi) - Math.max(a.yLo, b.yLo) <= 1) return false;
  const m = Math.max(0, Number(margin) || 0);
  const axes = [[a.ux, a.uz], [a.vx, a.vz], [b.ux, b.uz], [b.vx, b.vz]];
  for (let i = 0; i < axes.length; i++) {
    const ax = axes[i][0], az = axes[i][1];
    const dx = b.cx - a.cx, dz = b.cz - a.cz;
    const dist = Math.abs(dx * ax + dz * az);
    const ra = a.hw * Math.abs(a.ux * ax + a.uz * az) + a.ht * Math.abs(a.vx * ax + a.vz * az);
    const rb = b.hw * Math.abs(b.ux * ax + b.uz * az) + b.ht * Math.abs(b.vx * ax + b.vz * az);
    if (dist > ra + rb + m) return false;
  }
  return true;
}

// S319: geometria skrzydla elementu (el.transform) dla doorLeafRect/doorSwingLimit (jak w scene.maxOpenAngleFor).
function doorSwingGeomOf(el) {
  const t = (el && el.transform) || {};
  const thk = Number(el && el.thickness) || 18;
  const sw = { x: t.x || 0, z: t.z || 0, width: Number(el && el.width) || 0, thickness: thk, rx: t.rx || 0, ry: t.ry || 0, rz: t.rz || 0, hingeSide: el && el.hingeSide, pivotZ: -thk / 2, y: Number(t.y) || 0, height: Number(el && el.height) || 0 };
  if (el && el.doorMount === 'internal') sw.pivotZ = thk / 2;
  return sw;
}

// S319: skrzydlo elementu w pozycji otwarcia (0..1) jako prostokat w planie.
export function doorElementLeafRect(el, openFrac, opts) {
  const thk = Number(el && el.thickness) || 18;
  return doorLeafRect(doorSwingGeomOf(el), openFrac, {
    maxAngle: (opts && opts.maxAngle) || 110,
    hingeOut: opts && opts.hingeOut != null ? opts.hingeOut : thk
  });
}

// S319: maksymalny kat otwarcia skrzydla el z uwzglednieniem AKTUALNIE otwartych skrzydel innych drzwi
// (dynamiczne przeszkody - skrzydlo zatrzymuje sie na kontakcie z otwartym skrzydlem; dziala w obie strony).
// openDoors: [{ el, open }] (open 0..1 = ulamek otwarcia z animacji _open);
// opts: { baseLimit, maxAngle (110), step (1), margin (1) }. Zwraca kat 0..baseLimit.
export function doorMaxOpenAngleWithOpenDoors(el, openDoors, opts) {
  const o = opts || {};
  const maxAngle = o.maxAngle || 110;
  const step = Math.max(1, Number(o.step) || 1);
  const baseLimit = o.baseLimit != null ? Math.min(maxAngle, Math.max(0, Number(o.baseLimit) || 0)) : maxAngle;
  if (!el || el.type !== 'door' || !(baseLimit > 0)) return baseLimit;
  if (el.doorType === 'pullout' || el.doorType === 'sliding' || el.doorType === 'flap') return baseLimit;
  if (!openDoors || !openDoors.length) return baseLimit;
  const leaves = [];
  for (let i = 0; i < openDoors.length; i++) {
    const od = openDoors[i];
    const oe = od && od.el ? od.el : null;
    const frac = Number(od && od.open) || 0;
    if (!oe || oe.id === el.id || frac <= 0.01) continue;
    if (oe.type !== 'door' || oe.noCollide) continue;
    if (oe.doorType === 'pullout' || oe.doorType === 'sliding' || oe.doorType === 'flap') continue;
    const leaf = doorElementLeafRect(oe, frac, { maxAngle: maxAngle, hingeOut: Number(oe.thickness) || 18 });
    leaf.label = oe.name || '';
    leaf.elId = oe.id;
    leaves.push(leaf);
  }
  if (!leaves.length) return baseLimit;
  const res = doorSwingLimit(doorSwingGeomOf(el), [], {
    maxAngle: baseLimit, step: step, hingeOut: Number(el.thickness) || 18,
    openLeaves: leaves, openLeafMargin: o.margin != null ? o.margin : 1
  });
  return res.blocked ? Math.max(0, res.angle - step) : baseLimit;
}

export function doorSwingLimit(door, obstacles, opts) {
  const w = Number(door && door.width) || 0;
  if (w <= 0) return { blocked: false, angle: 90, obstacle: null };
  const thk = Number(door.thickness) || 18;
  const eul = new THREE.Euler(Number(door.rx) || 0, Number(door.ry) || 0, Number(door.rz) || 0, 'XYZ');
  const axV = new THREE.Vector3(1, 0, 0).applyEuler(eul);
  const azV = new THREE.Vector3(0, 0, 1).applyEuler(eul);
  const axx = axV.x, axz = axV.z, azx = azV.x, azz = azV.z;
  const sign = door.hingeSide === 'right' ? 1 : -1;
  const hx = sign * (w / 2);
  const pz = Number(door.pivotZ) || 0; // oś obrotu przesunięta w głąb drzwi (przegub na wewnętrznej ściance)
  // S244b: hingeOut - przesunięcie osi na zewnątrz (przy otwieraniu skrzydło odjeżdża od sąsiada; zawiasy złożone mają taki off-set).
  const pzOut = pz + (Number(opts && opts.hingeOut) || 0);
  const maxAngle = (opts && opts.maxAngle) || 90;
  const step = (opts && opts.step) || 5;
  // S275: gestosc probek wzdluz skrzydla (max co ~40 mm) + margines czystosci - inaczej skrzydlo
  // przechodzilo przez naroznik biurka miedzy probkami (kilka mm zapasu).
  const nSamples = Math.max(4, Math.min(24, Math.ceil(w / 40)));
  const fxList = [];
  for (let si = 0; si <= nSamples; si++) fxList.push(-0.5 + si / nSamples);
  const fzList = [-0.5, 0.5];
  const clearance = Math.max(0, Number(opts && opts.clearance) || 0);
  // S275: margines czystosci per przeszkoda - nie wiekszy niz realny odstep skrzydla (w pozycji zamknietej)
  // od danej przeszkody; inaczej sasiad na styk (0 mm, np. szafki kuchenne) blokowalby drzwi od 1 stopnia.
  const obstacleClearance = (ob) => {
    // S306: sasiadujace szafki kuchenne (ob.tight) maja minimalny margines (2 mm) — w zabudowie kuchennej
    // skrzydla z natury mija sie kilka mm od siebie i od naroznikow; 60 mm marginesu blokowalo je od 1-2°.
    const cap = (ob && ob.tight) ? Math.min(clearance, 2) : clearance;
    if (!(cap > 0)) return 0;
    let minD = Infinity;
    for (let fi = 0; fi < fxList.length; fi++) {
      for (let zi = 0; zi < fzList.length; zi++) {
        const x = fxList[fi] * w, z = fzList[zi] * thk;
        const wx = (door.x || 0) + x * axx + z * azx;
        const wz = (door.z || 0) + x * axz + z * azz;
        const d = Math.max(ob.minX - wx, wx - ob.maxX, ob.minZ - wz, wz - ob.maxZ);
        if (d < minD) minD = d;
      }
    }
    // S244d: zostaw 2 mm zapasu - skrzydło przy obrocie wystaje bocznie o ~pół grubości (sqrt(w²+t²)/2 - w/2);
    // bez zapasu sąsiad od strony krawędzi swobodnej (np. obudowa lodówki 23 mm od skrzydła) blokował drzwi od 1°.
    return Math.min(cap, Math.max(0, minD - 2));
  };
  const clrList = (obstacles || []).map(obstacleClearance);
  // S319: otwarte skrzydla innych drzwi (dynamiczne przeszkody) - obrocone prostokaty w planie.
  const openLeaves = (opts && opts.openLeaves) || [];
  const leafMargin = Math.max(0, Number(opts && opts.openLeafMargin != null ? opts.openLeafMargin : 1) || 0);
  const leafDoor = { x: door.x || 0, z: door.z || 0, width: w, thickness: thk, rx: door.rx || 0, ry: door.ry || 0, rz: door.rz || 0, hingeSide: door.hingeSide, pivotZ: door.pivotZ || 0, y: door.y, height: door.height };
  for (let deg = step; deg <= maxAngle; deg += step) {
    if (openLeaves.length) {
      const mr = doorLeafRect(leafDoor, deg / maxAngle, { maxAngle: maxAngle, hingeOut: (opts && opts.hingeOut) || 0 });
      for (let li = 0; li < openLeaves.length; li++) {
        const lf = openLeaves[li];
        if (lf && doorLeafRectsOverlap(mr, lf, leafMargin)) {
          return { blocked: true, angle: deg, obstacle: lf.obstacle || { label: lf.label || '', openLeaf: true } };
        }
      }
    }
    const ang = sign * deg * Math.PI / 180;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    for (let fi = 0; fi < fxList.length; fi++) {
      for (let zi = 0; zi < fzList.length; zi++) {
        const x = fxList[fi] * w, z = fzList[zi] * thk;
        const dx = x - hx, dz = z - pzOut;
        const rx = dx * ca + dz * sa + hx;
        const rz = -dx * sa + dz * ca + pzOut;
        const wx = (door.x || 0) + rx * axx + rz * azx;
        const wz = (door.z || 0) + rx * axz + rz * azz;
        for (let oi = 0; oi < (obstacles || []).length; oi++) {
          const ob = obstacles[oi];
          const clr = clrList[oi] || 0;
          if (wx > ob.minX - clr && wx < ob.maxX + clr && wz > ob.minZ - clr && wz < ob.maxZ + clr) {
            return { blocked: true, angle: deg, obstacle: ob };
          }
        }
      }
    }
  }
  return { blocked: false, angle: maxAngle, obstacle: null };
}

// Przeszkody w planie dla skrzyd�'a drzwi/szuflady: �>ciany pomieszczenia (store.room), �>ciany dzia�'owe (planWalls),
// bry�'y innych grup mebli (boxes) i dekoracji/AGD (decorBoxes). Poziomy filtr po Y (przenikanie > 20 mm).
// boxes/decorBoxes: [{ el, b: THREE.Box3 }]. Zwraca list�t AABB { minX, maxX, minZ, maxZ, label }.
export function doorSwingObstacles(el, input) {
  const o = input || {};
  const obs = [];
  const room = o.room;
  const labels = o.wallLabels || {};
  if (room && room.width > 0 && room.depth > 0) {
    const hw = room.width / 2, hd = room.depth / 2, wt = 20;
    const OUT = 10000, WTOL = 8; // 8 mm tolerancji na monta�� przy licu �>ciany
    obs.push({ minX: -hw - OUT, maxX: -hw + wt - WTOL, minZ: -hd - OUT, maxZ: hd + OUT, label: labels.left || '' });
    obs.push({ minX: hw - wt + WTOL, maxX: hw + OUT, minZ: -hd - OUT, maxZ: hd + OUT, label: labels.right || '' });
    obs.push({ minX: -hw - OUT, maxX: hw + OUT, minZ: -hd - OUT, maxZ: -hd + wt - WTOL, label: labels.back || '' });
    obs.push({ minX: -hw - OUT, maxX: hw + OUT, minZ: hd - wt + WTOL, maxZ: hd + OUT, label: labels.front || '' });
  }
  (o.planWalls || []).forEach((pw) => {
    if (!pw || pw.lintel) return;
    const wt = (pw.t || 120) / 2;
    // S318: grubosc sciany tylko w poprzek (prostopadle do jej przebiegu) — wczesniej bryla byla
    // rozszerzana o wt rowniez wzdluz sciany, wiec kazdy koniec sciany wchodzil 60 mm w otwor drzwi
    // i blokowal skrzydlo (o szerokosci otworu) juz od 1 stopnia (drzwi w Mieszkaniu/Parterze staly).
    const dx = Math.abs((pw.x2 || 0) - (pw.x1 || 0));
    const dz = Math.abs((pw.z2 || 0) - (pw.z1 || 0));
    const minX = Math.min(pw.x1, pw.x2), maxX = Math.max(pw.x1, pw.x2);
    const minZ = Math.min(pw.z1, pw.z2), maxZ = Math.max(pw.z1, pw.z2);
    let box;
    if (dz <= 1 && dx > 1) box = { minX, maxX, minZ: minZ - wt, maxZ: maxZ + wt };
    else if (dx <= 1 && dz > 1) box = { minX: minX - wt, maxX: maxX + wt, minZ, maxZ };
    else box = { minX: minX - wt, maxX: maxX + wt, minZ: minZ - wt, maxZ: maxZ + wt };
    obs.push(Object.assign(box, { label: o.partitionLabel || '' }));
  });
  const transform = (el && el.transform) || {};
  const cy = Number(transform.y) || 0;
  const hh = Number(el && el.height) || 0;
  const yLo = cy - hh / 2, yHi = cy + hh / 2;
  const add = (ob, requireGroup) => {
    if (!ob || !ob.b || !ob.el) return;
    if (ob.el.id === (el && el.id)) return;
    if (ob.el.noCollide) return;
    if (requireGroup && !ob.el.groupId) return; // tylko inne grupy mebli (pomijamy m.in. skrzyd�'a drzwi pomieszczenia)
    if (el && el.groupId && ob.el.groupId === el.groupId) return;
    if (hh > 0 && Math.min(yHi, ob.b.max.y) - Math.max(yLo, ob.b.min.y) <= 20) return;
    obs.push({
      minX: ob.b.min.x, maxX: ob.b.max.x, minZ: ob.b.min.z, maxZ: ob.b.max.z,
      tight: !!(ob && ob.tight),
      label: o.labelFor ? o.labelFor(ob.el) : (ob.el.name || '')
    });
  };
  (o.boxes || []).forEach((ob) => add(ob, true));
  (o.decorBoxes || []).forEach((ob) => add(ob, false));
  return obs;
}

// Maksymalny k�t otwarcia skrzyd�'a (stopni) bez przenikania w przeszkod�t. Zwraca { angle, blocked, obstacle, collisionAngle }.
export function doorMaxOpenAngle(el, input, opts) {
  const maxAngle = (opts && opts.maxAngle) || 110;
  const step = (opts && opts.step) || 1;
  const w = Number(el && el.width) || 0;
  if (w <= 0) return { angle: maxAngle, blocked: false, obstacle: null, collisionAngle: null };
  const t = (el && el.transform) || {};
  const obs = doorSwingObstacles(el, input || {});
  const res = doorSwingLimit({
    x: t.x || 0, z: t.z || 0, width: w, thickness: el.thickness || 18,
    rx: t.rx || 0, ry: t.ry || 0, rz: t.rz || 0, hingeSide: el.hingeSide
  }, obs, { maxAngle, step });
  if (!res.blocked) return { angle: maxAngle, blocked: false, obstacle: null, collisionAngle: null };
  return { angle: Math.max(0, res.angle - step), blocked: true, obstacle: res.obstacle, collisionAngle: res.angle };
}

// Maksymalny wysuw szuflady (mm) bez kolizji: przesuwa bry�'t�t szuflady w kierunku wyci�gania (dir) i sprawdza AABB.
// box: THREE.Box3 w pozycji zamkni�ttej; dir: wektor jednostkowy w planie (x,z); obstacles: 2D AABB jak z doorSwingObstacles.
export function drawerSlideLimit(box, dir, obstacles, opts) {
  const maxTravel = Math.max(0, Number(opts && opts.maxTravel) || 0);
  const step = Math.max(1, Number(opts && opts.step) || 10);
  if (!box || maxTravel <= 0) return maxTravel;
  const eps = 1;
  const dx0 = Number(dir && dir.x) || 0, dz0 = Number(dir && dir.z) || 0;
  for (let t = step; t <= maxTravel + 0.001; t += step) {
    const minX = box.min.x + dx0 * t, maxX = box.max.x + dx0 * t;
    const minZ = box.min.z + dz0 * t, maxZ = box.max.z + dz0 * t;
    for (let i = 0; i < (obstacles || []).length; i++) {
      const ob = obstacles[i];
      const ox = Math.min(maxX, ob.maxX) - Math.max(minX, ob.minX);
      const oz = Math.min(maxZ, ob.maxZ) - Math.max(minZ, ob.minZ);
      if (ox > eps && oz > eps) return Math.max(0, t - step);
    }
  }
  return maxTravel;
}
