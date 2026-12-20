// Kinematyka bramy segmentowej: panele tworzą łańcuch na wspólnej ścieżce
// (pion → łuk o promieniu R → poziom pod sufitem). Panele są odcinkami między
// punktami na linii zawiasów, więc końce stykają się także na zagięciu.
const PANEL_THICKNESS = 46;

function chainGeometry(cfg) {
  const TH = cfg.thickness || PANEL_THICKNESS;
  const ph = cfg.ph, H = cfg.doorH, inZ = cfg.inZ;
  const yTop = H + 170;                 // docelowa wysokość środków paneli poziomo pod sufitem
  const R = Math.min(360, ph * 0.8);    // promień łuku linii zawiasów
  const yHinge = yTop - TH / 2;
  const cornerY = yHinge - R;
  const z0 = inZ * (TH / 2);
  const vLen = cornerY;
  const arcLen = R * Math.PI / 2;
  return { TH, ph, H, inZ, yTop, R, yHinge, cornerY, z0, vLen, arcLen };
}

export function garageChainPoint(s, cfg) {
  const g = chainGeometry(cfg);
  const { yHinge, R, cornerY, z0, vLen, arcLen, inZ } = g;
  if (s <= vLen) return { y: s, z: z0 };
  if (s <= vLen + arcLen) {
    const th = (s - vLen) / R;
    return { y: cornerY + R * Math.sin(th), z: z0 + inZ * R * (1 - Math.cos(th)) };
  }
  return { y: yHinge, z: z0 + inZ * (R + (s - vLen - arcLen)) };
}

// Pozycja i obrót panelu j (0 = dolny) przy otwarciu 0..1.
// Zwraca środek (y, z), obrót rx wokół osi X oraz długość cięciwy (chord) między zawiasami.
export function garagePanelPose(j, open, cfg) {
  const g = chainGeometry(cfg);
  const { TH, ph, inZ, vLen, arcLen } = g;
  const t = Math.max(0, Math.min(1, Number(open) || 0));
  const u = t * (vLen + arcLen);
  const s0 = u + j * ph;
  const s1 = s0 + ph;
  const p0 = garageChainPoint(s0, cfg);
  const p1 = garageChainPoint(s1, cfg);
  const dy = p1.y - p0.y, dz = p1.z - p0.z;
  const chord = Math.hypot(dy, dz) || 1;
  const ty = dy / chord, tz = dz / chord;
  const ny = inZ * tz, nz = -inZ * ty; // normalna zewnętrzna względem linii zawiasów
  return {
    y: (p0.y + p1.y) / 2 + ny * TH / 2,
    z: (p0.z + p1.z) / 2 + nz * TH / 2,
    rx: Math.atan2(dz, dy),
    chord,
    start: p0,
    end: p1,
    tangent: { y: ty, z: tz }
  };
}
