// kitchen-overview.js — podglad calego U/L w 2D (plan z gory): ciagi, otwory, monolit blatu.
// Wydzielone z kitchen.js (S331); fabryka ze wstrzyknietymi zaleznosciami.
export function createKitchenOverview(deps) {
  const {
    esc, T, store, openingGeom, r2, fmt, clampNum,
    ensureKitchenRuns, computeLayout, isFreeRun, runGeom, islandTopDepth, planOffsetOf,
    normalizeIslandDepth, ISLAND_DEFAULT_DEPTH, normalizeIslandCornerRadius, isIslandRun, ISLAND_HOKER_MAX,
    normalizeIslandOverhang, normalizeIslandRotation, buildCountertopPlan, normalizeBlatMode, WALL_T
  } = deps;

  function buildRunsOverviewSVG(runsArg, activeId, roomArg) {
    const runs = Array.isArray(runsArg) ? runsArg : ensureKitchenRuns();
    const room = roomArg || store.room || {};
    const W = Math.max(1200, Number(room.width) || 3000);
    const D = Math.max(1200, Number(room.depth) || 4000);
    const P = 240;
    const vbW = W + P * 2, vbH = D + P * 2;
    const X = (x) => P + x, Z = (z) => P + z;
    const out = [];
    out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + vbW + ' ' + vbH + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + esc(T('kt.overviewTitle')) + '">');
    out.push('<rect x="' + P + '" y="' + P + '" width="' + W + '" height="' + D + '" fill="#1b1e25" stroke="#6b7280" stroke-width="24"/>');
    (store.openings || []).forEach((o) => {
      if (!o || o.type === 'roof' || openingGeom.WALL_KEYS.indexOf(o.wall) < 0) return;
      const L = openingGeom.wallLen(o.wall, room);
      if (!(L > 0)) return;
      const b = openingGeom.openingBounds(o, room);
      if (o.wall === 'back') out.push('<line x1="' + r2(X(b.start)) + '" y1="' + P + '" x2="' + r2(X(b.end)) + '" y2="' + P + '" stroke="#93c5fd" stroke-width="30"/>');
      else if (o.wall === 'front') out.push('<line x1="' + r2(X(b.start)) + '" y1="' + (P + D) + '" x2="' + r2(X(b.end)) + '" y2="' + (P + D) + '" stroke="#93c5fd" stroke-width="30"/>');
      else if (o.wall === 'left') out.push('<line x1="' + P + '" y1="' + r2(Z(b.start)) + '" x2="' + P + '" y2="' + r2(Z(b.end)) + '" stroke="#93c5fd" stroke-width="30"/>');
      else out.push('<line x1="' + (P + W) + '" y1="' + r2(Z(b.start)) + '" x2="' + (P + W) + '" y2="' + r2(Z(b.end)) + '" stroke="#93c5fd" stroke-width="30"/>');
    });
    const fs = Math.round(Math.min(W, D) * 0.052);
    // S239: obrys blatu wyspy z zaokrąglonymi narożnikami (promień w mm, w układzie lokalnym wyspy).
    const roundedTopPath = (w2p, len, depth, rad) => {
      const rr = Math.max(0, Math.min(rad, len / 2, depth / 2));
      const pt = (s, d) => { const p = w2p(s, d); return r2(p.x) + ',' + r2(p.y); };
      if (rr < 0.5) return 'M ' + pt(0, 0) + ' L ' + pt(len, 0) + ' L ' + pt(len, depth) + ' L ' + pt(0, depth) + ' Z';
      return 'M ' + pt(rr, 0) + ' L ' + pt(len - rr, 0) + ' Q ' + pt(len, 0) + ' ' + pt(len, rr) +
        ' L ' + pt(len, depth - rr) + ' Q ' + pt(len, depth) + ' ' + pt(len - rr, depth) +
        ' L ' + pt(rr, depth) + ' Q ' + pt(0, depth) + ' ' + pt(0, depth - rr) +
        ' L ' + pt(0, rr) + ' Q ' + pt(0, 0) + ' ' + pt(rr, 0) + ' Z';
    };
    runs.forEach((r, idx) => {
      const lay = computeLayout(r);
      if (isFreeRun(r)) {
        // S236: wyspa / półwysep na planie 2D — osobny blok (blat z przedłużeniem + korpusy + moduły + hokery).
        const g = runGeom(r, W, D, lay);
        const len = Math.max(0, lay.lowerLen);
        const topD = islandTopDepth(r);
        const off = planOffsetOf(r, lay);
        const w2p = (s, d) => ({ x: X(g.ox + g.ux * (off + s) + g.nx * d + W / 2), y: Z(g.oz + g.uz * (off + s) + g.nz * d + D / 2) });
        const poly = (s0, s1, d0, d1) => [[s0, d0], [s1, d0], [s1, d1], [s0, d1]].map(([s, d]) => { const p = w2p(s, d); return r2(p.x) + ',' + r2(p.y); }).join(' ');
        const col = r.id === activeId ? '#e0a33b' : '#94a3b8';
        const count = (r.items || []).length;
        const center = w2p(len / 2, topD / 2);
        const bodyD = normalizeIslandDepth(r.islandDepth, ISLAND_DEFAULT_DEPTH);
        const cornerR = normalizeIslandCornerRadius(r.cornerRadius);
        out.push('<g class="kt-ov-run kt-ov-free ' + (isIslandRun(r) ? 'kt-ov-island' : 'kt-ov-peninsula') + (r.id === activeId ? ' kt-ov-active' : '') + '" data-kt-run="' + esc(r.id) + '" data-wall="' + esc(r.wall) + '" data-len="' + Math.round(len) + '" data-count="' + count + '" data-depth="' + Math.round(topD) + '" data-corner-radius="' + cornerR + '" data-rotation="' + (isIslandRun(r) ? normalizeIslandRotation(r.rotation) : 0) + '">');
        out.push('<title>' + esc((idx + 1) + '. ' + T(isIslandRun(r) ? 'kt.runIsland' : 'kt.runPeninsula') + ' — ' + fmt(len) + '×' + fmt(topD) + ' mm, ' + count) + '</title>');
        if (cornerR > 0) out.push('<path class="kt-ov-top" d="' + roundedTopPath(w2p, len, topD, cornerR) + '" fill="' + col + '" fill-opacity="0.30" stroke="' + col + '" stroke-width="14" stroke-linejoin="round" data-corner-radius="' + cornerR + '"/>');
        else out.push('<polygon class="kt-ov-top" points="' + poly(0, len, 0, topD) + '" fill="' + col + '" fill-opacity="0.30" stroke="' + col + '" stroke-width="14" stroke-linejoin="round"/>');
        out.push('<polygon class="kt-ov-body" points="' + poly(0, len, 0, bodyD) + '" fill="' + col + '" fill-opacity="0.55" stroke="' + col + '" stroke-width="10"/>');
        lay.baseItems.forEach((b) => {
          const p1 = w2p(b.x0, 0), p2 = w2p(b.x0, bodyD);
          out.push('<line x1="' + r2(p1.x) + '" y1="' + r2(p1.y) + '" x2="' + r2(p2.x) + '" y2="' + r2(p2.y) + '" stroke="#1b1e25" stroke-width="6" stroke-opacity="0.55"/>');
        });
        const nh = clampNum(r.islandHokers, 0, 0, ISLAND_HOKER_MAX);
        const ov = normalizeIslandOverhang(r.islandOverhang);
        for (let i = 0; i < nh; i++) {
          const s = (len * (i + 0.5)) / nh;
          const hp = w2p(s, ov >= 300 ? topD - Math.min(200, ov / 2) : bodyD + 200);
          out.push('<circle class="kt-ov-hoker" cx="' + r2(hp.x) + '" cy="' + r2(hp.y) + '" r="' + r2(Math.max(40, fs * 0.5)) + '" fill="none" stroke="' + col + '" stroke-width="10"/>');
        }
        out.push('<text x="' + r2(center.x) + '" y="' + r2(center.y + fs * 0.35) + '" font-size="' + fs + '" font-family="' + "'Segoe UI', Arial, sans-serif" + '" font-weight="' + (r.id === activeId ? 700 : 500) + '" fill="' + col + '" text-anchor="middle">' + esc((idx + 1) + '. ' + fmt(len) + '×' + fmt(topD)) + '</text>');
        out.push('</g>');
        return;
      }
      const len = Math.max(0, lay.totalRun);
      const WL = openingGeom.wallLen(r.wall, room);
      const wallLen = WL > 0 ? WL : (Number(r.wallLength) || (r.wall === 'left' || r.wall === 'right' ? D : W));
      const offRaw = Math.max(0, Number(r.offset) || 0);
      const off = r.alignEnd ? Math.max(0, wallLen - len - offRaw) : offRaw;
      const col = r.id === activeId ? '#e0a33b' : '#94a3b8';
      let x1, y1, x2, y2, lx, ly;
      if (r.wall === 'back') { x1 = X(off); y1 = P; x2 = X(off + len); y2 = P; lx = (x1 + x2) / 2; ly = P + 170; }
      else if (r.wall === 'front') { x1 = X(off); y1 = P + D; x2 = X(off + len); y2 = P + D; lx = (x1 + x2) / 2; ly = P + D - 110; }
      else if (r.wall === 'left') { x1 = P; y1 = Z(off); x2 = P; y2 = Z(off + len); lx = P + 190; ly = (y1 + y2) / 2; }
      else { x1 = P + W; y1 = Z(off); x2 = P + W; y2 = Z(off + len); lx = P + W - 190; ly = (y1 + y2) / 2; }
      const count = (r.items || []).length;
      out.push('<g class="kt-ov-run' + (r.id === activeId ? ' kt-ov-active' : '') + '" data-kt-run="' + esc(r.id) + '" data-wall="' + esc(r.wall) + '" data-len="' + Math.round(len) + '" data-count="' + count + '">');
      out.push('<title>' + esc((idx + 1) + '. ' + T('room.wall.' + r.wall) + ' — ' + fmt(len) + ' mm, ' + count) + '</title>');
      if (len > 0) out.push('<line x1="' + r2(x1) + '" y1="' + r2(y1) + '" x2="' + r2(x2) + '" y2="' + r2(y2) + '" stroke="' + col + '" stroke-width="120" stroke-linecap="butt"/>');
      out.push('<text x="' + r2(lx) + '" y="' + r2(ly + 28) + '" font-size="' + fs + '" font-family="\'Segoe UI\', Arial, sans-serif" font-weight="' + (r.id === activeId ? 700 : 500) + '" fill="' + col + '" text-anchor="middle">' + esc((idx + 1) + '. ' + (len > 0 ? fmt(len) + ' mm' : '—')) + '</text>');
      out.push('</g>');
    });
    // S234/S234c: blat L/U jako komplet — obrys monolitu i proste łączenia 90° na planie (A-B, B-C…).
    try {
      const activeRun = runs.find((r) => r && r.id === activeId) || runs[0];
      if (activeRun && normalizeBlatMode(activeRun.blatMode) !== 'pieces') {
        const lay0 = computeLayout(activeRun);
        const plan0 = buildCountertopPlan(runs, activeRun, lay0);
        if (plan0 && (plan0.shape === 'L' || plan0.shape === 'U') && plan0.joints && plan0.joints.length) {
          const pX = (x) => X(x + W / 2 - WALL_T), pZ = (z) => Z(z + D / 2 - WALL_T);
          // S234b: wszystkie pętle monolitu (także odcinki odcięte słupkiem) — bez dziury w Rzucie.
          const loops0 = (plan0.loops && plan0.loops.length) ? plan0.loops : [{ polyWorld: plan0.polyWorld }];
          out.push('<g class="kt-ov-blat" data-monolith="1" data-shape="' + esc(plan0.shape) + '" data-joints="' + esc(plan0.joints.map((j) => j.id).join(',')) + '" data-loops="' + loops0.length + '">');
          loops0.forEach((lp, li) => {
            const pts = (lp.polyWorld || []).map((p) => r2(pX(p.x)) + ',' + r2(pZ(p.z))).join(' ');
            out.push('<polygon class="kt-ov-blat-loop" data-loop="' + li + '" points="' + pts + '" fill="rgba(224,163,59,0.22)" stroke="#e0a33b" stroke-width="14" stroke-linejoin="round"/>');
          });
          plan0.joints.forEach((j) => {
            const x1 = pX(j.x1), z1 = pZ(j.z1), x2 = pX(j.x2), z2 = pZ(j.z2);
            out.push('<line class="kt-ov-joint" data-joint="' + esc(j.id) + '" data-angle="' + j.angle + '" data-kind="' + esc(j.kind || 'butt') + '" x1="' + r2(x1) + '" y1="' + r2(z1) + '" x2="' + r2(x2) + '" y2="' + r2(z2) + '" stroke="#b45309" stroke-width="16" stroke-dasharray="34 18" stroke-linecap="round"/>');
            out.push('<text x="' + r2((x1 + x2) / 2) + '" y="' + r2((z1 + z2) / 2 - 26) + '" font-size="' + Math.round(fs * 0.8) + '" font-family="' + "'Segoe UI', Arial, sans-serif" + '" font-weight="700" fill="#7c4a03" text-anchor="middle">' + esc(j.id + ' ' + j.angle + '°') + '</text>');
          });
          out.push('</g>');
        }
      }
    } catch (e) {}
    out.push('</svg>');
    return out.join('');
  }

  return { buildRunsOverviewSVG };
}
