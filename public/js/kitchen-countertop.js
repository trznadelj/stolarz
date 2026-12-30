// kitchen-countertop.js — blat L/U (plan monolitu, zlaczenia, wycinki) wydzielony z kitchen.js (S331).
// Fabryka ze wstrzyknietymi zaleznosciami (bez cyklicznego importu z kitchen.js).
export function createKitchenCountertop(deps) {
  const {
    computeLayout, ensureKitchenRuns, ensureKitchenRun, store, wallGeom, runWallGeom, isFreeRun, isCornerKind,
    cornerArmBOf, layoutOff, resolveBlatJoint, resolveBlatMode, counterCutoutsFor, CORNER_SIDES, CORNER_SIDES_LEGACY, TOP_DEPTH, WALL_T
  } = deps;
  // S694: strona narożnika zależy od orientacji ciągu (nowe ltr vs zapisane legacy).
  const cornerSideOf = (run, cid) => {
    const tbl = (run && run.wallOrder === 'ltr') ? CORNER_SIDES : CORNER_SIDES_LEGACY;
    const pair = tbl && tbl[cid] && tbl[cid].find(([w]) => w === run.wall);
    return pair ? pair[1] : null;
  };
  const cornerWalls = (cid) => (CORNER_SIDES[cid] || []).map(([w]) => w);

  // S228: blaty narożne L - na każdym narożniku, gdzie stykają się dwa ciągi.
  // Ciąg z szafką narożną (armB) dostaje blat o głębokości armB (przykrywa narożnik),
  // a sąsiedni ciąg zaczyna/kończy blat dokładnie na krawędzi tego blatu (bez zdublowania).
  function applyCornerCountertopPlan(runs, activeRun, activeLay) {
    const entries = (runs || []).map((r) => {
      const isActive = r === activeRun || (r && activeRun && r.id && r.id === activeRun.id);
      return { run: r, lay: isActive ? activeLay : computeLayout(r) };
    });
    activeLay.cornerTops = [];
    activeLay.cornerTopsAll = [];
    activeLay.counterRunsByRun = {};
    activeLay.baseItemsByRun = {};
    entries.forEach((e) => {
      if (e.lay !== activeLay) e.lay.cornerTops = e.lay.cornerTops || [];
      if (e.run && e.run.id) {
        activeLay.counterRunsByRun[e.run.id] = e.lay.counterRuns;
        activeLay.baseItemsByRun[e.run.id] = e.lay.baseItems;
      }
    });
    const byWall = new Map();
    entries.forEach((e) => { if (isFreeRun(e.run)) return; if (!byWall.has(e.run.wall)) byWall.set(e.run.wall, e); });
    const sideInfo = (wall, end) => {
      const e = byWall.get(wall);
      if (!e) return null;
      const lay = e.lay;
      const crs = lay.counterRuns;
      const bases = lay.baseItems;
      if (!bases || !bases.length) return null;
      const off = layoutOff(e.run);
      const wl = Number(e.run.wallLength) || 0;
      const b = end === 'start' ? bases[0] : bases[bases.length - 1];
      const isCorner = !!(b && b.type && isCornerKind(b.type.kind));
      const atCorner = isCorner && (end === 'start' ? (off + b.x0 <= 1) : (wl > 0 && off + b.x1 >= wl - 1));
      const cr = crs && crs.length ? (end === 'start' ? crs[0] : crs[crs.length - 1]) : null;
      const reaches = !!(cr && (end === 'start' ? (off + cr.x0 <= 1) : (wl > 0 && off + cr.x1 >= wl - 1)));
      return { entry: e, end, off, wl, b, isCorner, atCorner, cr, crs, reaches,
        armA: atCorner ? b.width : 0,
        armB: atCorner ? cornerArmBOf(b.item, b.type) : 0 };
    };
    Object.keys(CORNER_SIDES).forEach((cid) => {
      const infos = cornerWalls(cid).map((wall) => {
        const e = byWall.get(wall);
        const end = e ? cornerSideOf(e.run, cid) : null;
        return end ? sideInfo(wall, end) : null;
      }).filter(Boolean);
      if (!infos.length) return;
      const cabSides = infos.filter((x) => x.atCorner);
      if (cabSides.length) {
        const owner = cabSides[0];
        const armA = owner.armA, armB = owner.armB;
        const isActiveOwner = owner.entry.run === activeRun || (owner.entry.run.id && activeRun && owner.entry.run.id === activeRun.id);
        if (isActiveOwner) {
          activeLay.cornerTops.push({ sCenter: (owner.b.x0 + owner.b.x1) / 2, width: armA, depth: armB });
        }
        activeLay.cornerTopsAll.push({
          cornerId: cid, wall: owner.entry.run.wall, runId: owner.entry.run.id,
          sCenter: (owner.b.x0 + owner.b.x1) / 2, width: armA, depth: armB,
          armA: armA, armB: armB
        });
        // ciag wlasciciela: zwykly blat zaczyna sie za szafka narozna (bez zdublowania z blatem naroznym)
        if (owner.cr) {
          if (owner.end === 'start') owner.cr.x0 = Math.max(owner.cr.x0, owner.b.x1);
          else owner.cr.x1 = Math.min(owner.cr.x1, owner.b.x0);
          if (owner.cr.x1 <= owner.cr.x0) owner.cr.x0 = owner.cr.x1;
        }
        // sasiedni ciag: blat konczy sie na krawedzi blatu naroznego (armB wzdluz jego sciany)
        infos.forEach((x) => {
          if (x === owner || x.atCorner || !x.cr) return;
          if (x.end === 'start') {
            const lim = armB - x.off;
            if (x.cr.x0 < lim) x.cr.x0 = Math.min(x.cr.x1 - 10, lim);
          } else {
            const lim = x.wl - armB - x.off;
            if (x.cr.x1 > lim) x.cr.x1 = Math.max(x.cr.x0 + 10, lim);
          }
          if (x.cr.x1 <= x.cr.x0) x.cr.x0 = x.cr.x1;
        });
        return;
      }
      // brak szafki naroznej przy styku (nie powinno wystapic) - tylko przyciecie, bez 'Blatu L'
      const reaching = infos.filter((x) => x.reaches);
      if (!reaching.length) return;
      const owner = reaching[0];
      infos.forEach((x) => {
        if (x === owner || !x.cr) return;
        if (x.end === 'start') {
          const lim = TOP_DEPTH - x.off;
          if (x.cr.x0 < lim) x.cr.x0 = Math.min(x.cr.x1 - 10, lim);
        } else {
          const lim = x.wl - TOP_DEPTH - x.off;
          if (x.cr.x1 > lim) x.cr.x1 = Math.max(x.cr.x0 + 10, lim);
        }
        if (x.cr.x1 <= x.cr.x0) x.cr.x0 = x.cr.x1;
      });
    });
    return activeLay;
  }

  // ───────────────────────── S234/S234c: blat L/U jako komplet (łączenia proste 90°) ─────────────────────────
  // Obrys blatu L/U z prostokątów przebiegów (ściana × głębokość) + płyty narożne.
  // Zwraca wielokąt w układzie płyty (x = X pokoju, y = -Z pokoju, wyśrodkowany) oraz linie łączeń 90°.
  function wallStripRect(run, s0, s1, depth, W, D) {
    const gw = runWallGeom(run, W, D);
    const pts = [[s0, 0], [s1, 0], [s1, depth], [s0, depth]].map(([s, dd]) => ({
      x: gw.ox + gw.ux * s + gw.nx * dd,
      z: gw.oz + gw.uz * s + gw.nz * dd
    }));
    const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
    return { x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs), z0: Math.min.apply(null, zs), z1: Math.max.apply(null, zs) };
  }
  function rectUnionLoops(rects) {
    const good = (rects || []).filter((r) => r && r.x1 - r.x0 > 1 && r.z1 - r.z0 > 1);
    if (!good.length) return [];
    const xs = Array.from(new Set(good.flatMap((r) => [r.x0, r.x1]))).sort((a, b) => a - b);
    const zs = Array.from(new Set(good.flatMap((r) => [r.z0, r.z1]))).sort((a, b) => a - b);
    const nx = xs.length - 1, nz = zs.length - 1;
    if (nx < 1 || nz < 1) return [];
    const covered = (i, j) => {
      if (i < 0 || j < 0 || i >= nx || j >= nz) return false;
      const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
      return good.some((r) => cx > r.x0 && cx < r.x1 && cz > r.z0 && cz < r.z1);
    };
    const edges = new Map();
    const addEdge = (a, b) => {
      if (!edges.has(a)) edges.set(a, []);
      edges.get(a).push(b);
    };
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        if (!covered(i, j)) continue;
        const a = i + ',' + j, b = (i + 1) + ',' + j, c = (i + 1) + ',' + (j + 1), d = i + ',' + (j + 1);
        if (!covered(i, j - 1)) addEdge(a, b);
        if (!covered(i + 1, j)) addEdge(b, c);
        if (!covered(i, j + 1)) addEdge(c, d);
        if (!covered(i - 1, j)) addEdge(d, a);
      }
    }
    const loops = [];
    while (edges.size) {
      const start = edges.keys().next().value;
      const loop = [start];
      let cur = start;
      let guard = 0;
      while (guard++ < 100000) {
        const buf = edges.get(cur);
        if (!buf || !buf.length) break;
        const next = buf.pop();
        if (!buf.length) edges.delete(cur);
        if (next === start) break;
        loop.push(next);
        cur = next;
      }
      if (loop.length >= 4) loops.push(loop);
    }
    if (!loops.length) return [];
    const toPts = (loop) => loop.map((k) => { const [i, j] = k.split(',').map(Number); return { x: xs[i], z: zs[j] }; });
    const signedAreaOf = (pts) => {
      let a = 0;
      for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p.x * q.z - q.x * p.z; }
      return a / 2;
    };
    // S234b: zwracamy WSZYSTKIE zewnętrzne pętle (odcinki odcięte słupkiem/wysoką), nie tylko największą.
    // Pętle otworów (ujemna orientacja) pomijamy.
    const loopsPts = loops.map(toPts).map((pts) => ({ pts, signed: signedAreaOf(pts) }))
      .filter((o) => o.signed > 0.5)
      .sort((a, b) => b.signed - a.signed);
    return loopsPts.map(({ pts, signed }) => {
      // usuń zbędne punkty współliniowe (siatka union daje ich dużo)
      const simp = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[(i - 1 + pts.length) % pts.length], q = pts[i], r = pts[(i + 1) % pts.length];
        const cross = (q.x - p.x) * (r.z - q.z) - (q.z - p.z) * (r.x - q.x);
        if (Math.abs(cross) > 0.01) simp.push(q);
      }
      return { pts: simp.length >= 3 ? simp : pts, area: signed };
    });
  }

  const PLAN_WALL_ORDER = ['left', 'back', 'right', 'front'];
  const PLAN_RUN_LETTERS = 'ABCD';
  const ROOM_CORNERS = {
    'back-left': { x: 'L', z: 'B' }, 'back-right': { x: 'R', z: 'B' },
    'front-left': { x: 'L', z: 'F' }, 'front-right': { x: 'R', z: 'F' }
  };
  function cornerPtsFor(cid, W, D, rect) {
    const xL = -W / 2 + WALL_T, xR = W / 2 - WALL_T, zB = -D / 2 + WALL_T, zF = D / 2 - WALL_T;
    if (rect) {
      if (cid === 'back-left') return { c: { x: rect.x0, z: rect.z0 }, inner: { x: rect.x1, z: rect.z1 } };
      if (cid === 'back-right') return { c: { x: rect.x1, z: rect.z0 }, inner: { x: rect.x0, z: rect.z1 } };
      if (cid === 'front-left') return { c: { x: rect.x0, z: rect.z1 }, inner: { x: rect.x1, z: rect.z0 } };
      return { c: { x: rect.x1, z: rect.z1 }, inner: { x: rect.x0, z: rect.z0 } };
    }
    const d = TOP_DEPTH;
    if (cid === 'back-left') return { c: { x: xL, z: zB }, inner: { x: xL + d, z: zB + d } };
    if (cid === 'back-right') return { c: { x: xR, z: zB }, inner: { x: xR - d, z: zB + d } };
    if (cid === 'front-left') return { c: { x: xL, z: zF }, inner: { x: xL + d, z: zF - d } };
    return { c: { x: xR, z: zF }, inner: { x: xR - d, z: zF - d } };
  }

  // Zwraca plan blatu L/U (jeden obrys + łączenia proste 90°; mitra 45° tylko po wyborze). Nie zmienia stanu grupy.
  function buildCountertopPlan(runsArg, activeRunArg, activeLayArg) {
    const runs = Array.isArray(runsArg) ? runsArg : ensureKitchenRuns();
    const activeRun = activeRunArg || ensureKitchenRun();
    let lay = activeLayArg && activeLayArg.counterRunsByRun ? activeLayArg : computeLayout(activeRun);
    if (!lay.counterRunsByRun) applyCornerCountertopPlan(runs, activeRun, lay);
    const room = store.room || {};
    const W = Math.max(1200, Number(room.width) || 3000);
    const D = Math.max(1200, Number(room.depth) || 4000);
    const rects = [];
    const byWall = new Map();
    runs.forEach((r) => { if (r && r.wall && !isFreeRun(r) && !byWall.has(r.wall)) byWall.set(r.wall, r); });
    const runHasTop = new Map();
    runs.forEach((r) => {
      if (!r || isFreeRun(r)) return;
      const crs = lay.counterRunsByRun[r.id] || [];
      const off = layoutOff(r);
      let has = false;
      crs.forEach((cr) => {
        const w = cr.x1 - cr.x0;
        if (w < 10) return;
        has = true;
        rects.push(wallStripRect(r, off + cr.x0, off + cr.x1, TOP_DEPTH, W, D));
      });
      runHasTop.set(r.id, has);
    });
    (lay.cornerTopsAll || []).forEach((ct) => {
      const owner = runs.find((r) => r && r.id === ct.runId) || byWall.get(ct.wall);
      if (!owner) return;
      const off = layoutOff(owner);
      // S374 (uwaga 20261227-080232-ad3f): w monolicie blat narożny ma głębokość zwykłego blatu (bez uskoku 20 mm)
      const topDepth = Math.max(TOP_DEPTH, ct.depth);
      rects.push(wallStripRect(owner, off + ct.sCenter - ct.width / 2, off + ct.sCenter + ct.width / 2, topDepth, W, D));
    });
    const outlines = rectUnionLoops(rects);
    if (!outlines.length || outlines[0].pts.length < 3) return null;
    // S234b: każda zewnętrzna pętla = osobny element monolitu (główny L/U + odcinki odcięte słupkiem).
    const loops = outlines.map((o) => {
      const xs = o.pts.map((p) => p.x), zs = o.pts.map((p) => p.z);
      const x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
      const z0 = Math.min.apply(null, zs), z1 = Math.max.apply(null, zs);
      const lcx = (x0 + x1) / 2, lcz = (z0 + z1) / 2;
      const toLocal = (p) => ({ x: Math.round((p.x - lcx) * 10) / 10, y: Math.round(-(p.z - lcz) * 10) / 10 });
      return {
        area: Math.round(o.area), polyWorld: o.pts, poly: o.pts.map(toLocal),
        bbox: { x0, x1, z0, z1, width: x1 - x0, depth: z1 - z0, cx: lcx, cz: lcz }
      };
    });
    const main = loops[0];
    const bx0 = main.bbox.x0, bx1 = main.bbox.x1, bz0 = main.bbox.z0, bz1 = main.bbox.z1;
    const cx = main.bbox.cx, cz = main.bbox.cz;
    const local = (p) => ({ x: Math.round((p.x - cx) * 10) / 10, y: Math.round(-(p.z - cz) * 10) / 10 });
    const ordered = PLAN_WALL_ORDER.map((w) => byWall.get(w)).filter((r) => r && runHasTop.get(r.id));
    const letters = new Map();
    ordered.forEach((r, i) => letters.set(r.id, PLAN_RUN_LETTERS[i] || ('R' + i)));
    const joints = [];
    const jointMode = resolveBlatJoint(activeRun);
    Object.keys(CORNER_SIDES).forEach((cid) => {
      const wallsCid = cornerWalls(cid);
      const rA = byWall.get(wallsCid[0]), rB = byWall.get(wallsCid[1]);
      if (!rA || !rB || !runHasTop.get(rA.id) || !runHasTop.get(rB.id)) return;
      const ct = (lay.cornerTopsAll || []).find((x) => x.cornerId === cid);
      let owner = null, ctRect = null;
      if (ct) {
        owner = runs.find((r) => r && r.id === ct.runId) || byWall.get(ct.wall);
        if (owner) {
          const off = layoutOff(owner);
          ctRect = wallStripRect(owner, off + ct.sCenter - ct.width / 2, off + ct.sCenter + ct.width / 2, Math.max(TOP_DEPTH, ct.depth), W, D);
        }
      }
      const l1 = letters.get(rA.id), l2 = letters.get(rB.id);
      const id = [l1, l2].sort().join('-');
      if (jointMode === 'miter') {
        const cp = cornerPtsFor(cid, W, D, ctRect);
        const dx = cp.inner.x - cp.c.x, dz = cp.inner.z - cp.c.z;
        const ang = Math.round(Math.atan2(Math.abs(dz), Math.abs(dx)) * 180 / Math.PI);
        joints.push({
          id, cornerId: cid, kind: 'miter', angle: ang, is45: Math.abs(ang - 45) <= 1, is90: false,
          length: Math.round(Math.sqrt(dx * dx + dz * dz)),
          x1: cp.c.x, z1: cp.c.z, x2: cp.inner.x, z2: cp.inner.z,
          local: [local(cp.c), local(cp.inner)],
          runA: rA.id, runB: rB.id, letterA: l1, letterB: l2
        });
        return;
      }
      // S234c: łączenie proste 90° — linia prostopadła do ściany sąsiedniego ciągu na styku z narożnikiem.
      const ownerWall = owner ? owner.wall : wallsCid[0];
      const otherWall = wallsCid.find((w) => w !== ownerWall) || wallsCid[wallsCid.length - 1];
      const rO = byWall.get(otherWall);
      const crsO = rO ? (lay.counterRunsByRun[rO.id] || []) : [];
      const otherEnd = rO ? cornerSideOf(rO, cid) : null;
      const crO = otherEnd === 'start' ? crsO[0] : crsO[crsO.length - 1];
      if (!rO || !crO || !otherEnd) return;
      const sSeam = layoutOff(rO) + (otherEnd === 'start' ? crO.x0 : crO.x1);
      const gwO = runWallGeom(rO, W, D);
      const p1 = { x: gwO.ox + gwO.ux * sSeam, z: gwO.oz + gwO.uz * sSeam };
      const p2 = { x: p1.x + gwO.nx * TOP_DEPTH, z: p1.z + gwO.nz * TOP_DEPTH };
      joints.push({
        id, cornerId: cid, kind: 'butt', angle: 90, is45: false, is90: true,
        length: Math.round(TOP_DEPTH),
        x1: p1.x, z1: p1.z, x2: p2.x, z2: p2.z,
        local: [local(p1), local(p2)],
        runA: rA.id, runB: rB.id, letterA: l1, letterB: l2
      });
    });
    joints.sort((a, b) => a.id.localeCompare(b.id));
    const shape = ordered.length >= 4 ? 'O' : (ordered.length === 3 ? 'U' : 'L');
    return {
      shape, runIds: ordered.map((r) => r.id), walls: ordered.map((r) => r.wall),
      letters: Object.fromEntries(Array.from(letters.entries())),
      rects, poly: main.poly, polyWorld: main.polyWorld, loops,
      bbox: { x0: bx0, x1: bx1, z0: bz0, z1: bz1, width: bx1 - bx0, depth: bz1 - bz0, cx, cz },
      joints, jointKind: jointMode, joints45: joints.filter((j) => j.is45).length,
      joints90: joints.filter((j) => j.angle === 90).length, area: main.area,
      totalArea: loops.reduce((s, l) => s + l.area, 0)
    };
  }

  function shouldUseMonolith(allRuns, activeRun, plan) {
    if (resolveBlatMode(activeRun) !== 'monolith') return false;
    if (!plan || (plan.shape !== 'L' && plan.shape !== 'U')) return false;
    if (!plan.joints || plan.joints.length < 1) return false;
    if ((plan.runIds || []).length < 2) return false;
    return true;
  }

  // Wycięcia (zlew/płyta) ze wszystkich przebiegów blatu L/U w układzie świata.
  function monolithCutoutWorlds(plan, allRuns, lay, W, D) {
    const out = [];
    (plan.runIds || []).forEach((rid) => {
      const run = allRuns.find((r) => r && r.id === rid);
      if (!run) return;
      const crs = lay.counterRunsByRun[rid] || [];
      const bases = lay.baseItemsByRun[rid] || [];
      const off = layoutOff(run);
      const gw = runWallGeom(run, W, D);
      crs.forEach((cr) => {
        counterCutoutsFor(bases, cr).forEach((c) => {
          const s = off + cr.x0 + c.x;
          const dc = TOP_DEPTH - c.front - c.d / 2;
          const wx = gw.ox + gw.ux * s + gw.nx * dc;
          const wz = gw.oz + gw.uz * s + gw.nz * dc;
          const side = run.wall === 'left' || run.wall === 'right';
          out.push({ type: c.type, r: c.r, wx, wz, w: side ? c.d : c.w, d: side ? c.w : c.d });
        });
      });
    });
    return out;
  }
  function pointInPoly(x, z, pts) {
    let inside = false;
    for (let i = 0, j = (pts || []).length - 1; i < (pts || []).length; j = i++) {
      const a = pts[i], b = pts[j];
      const hit = ((a.z > z) !== (b.z > z)) && (x < (b.x - a.x) * (z - a.z) / ((b.z - a.z) || 1e-9) + a.x);
      if (hit) inside = !inside;
    }
    return inside;
  }
  // S234b: wycięcia przypisane do konkretnej pętli (głównej lub odciętego odcinka) w jej układzie płyty.
  function monolithCutoutHolesForLoop(loop, worlds) {
    const cx = loop.bbox.cx, cz = loop.bbox.cz;
    const polyW = loop.polyWorld || [];
    return (worlds || []).filter((h) => pointInPoly(h.wx, h.wz, polyW)).map((h) => ({
      type: h.type, r: h.r,
      x: Math.round((h.wx - cx) * 10) / 10,
      y: Math.round(-(h.wz - cz) * 10) / 10,
      w: h.w, d: h.d
    }));
  }

  return { applyCornerCountertopPlan, buildCountertopPlan, shouldUseMonolith, monolithCutoutWorlds, monolithCutoutHolesForLoop };
}
