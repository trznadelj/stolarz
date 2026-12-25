// S183: Kot-chodzik (dekoracja „kot", model kot.glb) — czysta logika bez THREE:
// trasa po wolnej przestrzeni (waypointy omijające meble), leniwy chód z pauzami,
// reakcja na klik (miau / mruczenie) i cichy dźwięk syntezowany w WebAudio.
// scene.js nakłada wynik na grupę elementu w updateAnimations (bez przebudowy sceny,
// bez zmian el.transform — animacja to tylko wizualny offset grupy).

export const CAT_MODEL = 'kot.glb';
// S191: model ragdoll-pet jest zwrócony pyskiem w +Z (stara figurka w +X) — obrót wizualny w scenie.
export const CAT_MODEL_YAW = Math.PI / 2;
// S191: kot ragdoll ma realistyczne proporcje — wizualnie skalujemy go do ~0.7 wysokości dekoracji
// (420 mm → ~294 mm), żeby nie był za duży względem mebli. Zapisane projekty bez zmian danych.
export const CAT_VISUAL_SCALE = 0.7;

export function catVisualHeight(el) {
  const h = Number(el && el.height) || 420;
  return isCatElement(el) ? h * CAT_VISUAL_SCALE : h;
}

export const CAT_DEFAULTS = {
  speed: 190,          // mm/s (~19 cm/s) — wolno, leniwie
  stride: 150,         // mm na jeden krok (do fazy nóg)
  clearance: 230,      // mm odstępu od mebli
  cell: 220,           // mm siatki wolnych punktów
  wallMargin: 310,     // mm od ścian
  pauseMin: 3.5,
  pauseMax: 9.5,
  pauseDurMin: 1.2,
  pauseDurMax: 3.4,
  bobAmp: 13,
  turnRate: 3.4,        // rad/s (~195°/s) — płynny obrót w stronę kierunku
  reactTurnRate: 5.2,   // rad/s (~300°/s) — szybszy obrót do klikającego
  jumpHeight: 120,
  reactDur: 1.15,
  purrDur: 1.7
};

export function isCatElement(el) {
  return !!(el && el.type === 'model' && el.model === CAT_MODEL);
}

// Kot chodzi wyłącznie w Prezentacji i tylko gdy włączono el.catWalk (domyślnie OFF).
export function catWalkActive(el, workMode) {
  return !!(isCatElement(el) && el.catWalk === true && workMode === 'presentation');
}

export function catArea(el) {
  const a = el && el.catWalkArea;
  return (a === 'room' || a === 'counter') ? a : 'floor';
}

export function catMessageKey(kind) {
  return kind === 'purr' ? 'cat.purr' : 'cat.meow';
}

// Pierwszy klik — miau, drugi — mruczenie, potem naprzemiennie.
export function catReactionKind(count) {
  return (Math.max(1, count | 0) % 2 === 1) ? 'meow' : 'purr';
}

// S191: klipy animacji z modelu ragdoll-pet (walk / idle / sit / groom / paw).
export const CAT_PAUSE_CLIPS = ['idle', 'sit', 'groom'];

export function catPauseClip(rand) {
  const r = typeof rand === 'function' ? rand() : Math.random();
  const i = Math.floor(Math.max(0, Math.min(0.9999, r)) * CAT_PAUSE_CLIPS.length);
  return CAT_PAUSE_CLIPS[i];
}

// Który klip szkieletu odtworzyć w danej chwili: chód → walk, pauza → idle/sit/groom,
// klik → paw (miau) lub idle (mruczenie).
export function catClipFor(state) {
  if (!state) return 'idle';
  if (state.react) return state.react.kind === 'purr' ? 'idle' : 'paw';
  if (state.moving) return 'walk';
  if (!state.walking) return state.pauseClip || 'idle';
  return 'idle';
}

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(a, b, t) {
  const d = normAngle(b - a);
  const k = Math.max(0, Math.min(1, t));
  return a + d * k;
}

// S191: obrót z ograniczoną prędkością kątową (najkrótszą drogą) — kot skręca płynnie,
// a nie skokowo o 90° na zakręcie trasy. maxDelta w radianach na krok.
export function turnTowardAngle(a, b, maxDelta) {
  const d = normAngle(b - a);
  const lim = Math.max(0, Number(maxDelta) || 0);
  if (Math.abs(d) <= lim) return a + d;
  return a + Math.sign(d) * lim;
}

// ───────────────────────── Trasa: siatka wolnych punktów + pętla wokół przeszkód ─────────────────────────
function inflatedHit(px, pz, obstacles, pad) {
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (px > o.x1 - pad && px < o.x2 + pad && pz > o.z1 - pad && pz < o.z2 + pad) return true;
  }
  return false;
}

// Buduje zamkniętą pętlę waypointów po podłodze, omijającą meble (bboxy przeszkód).
// Zwraca { pts: [{x,z}], loop: true, y: 0 } albo pustą trasę, gdy brak wolnego miejsca.
export function buildCatPath(room, obstacles, opts) {
  const o = opts || {};
  const W = Math.max(800, Number(room && room.width) || 3000);
  const D = Math.max(800, Number(room && room.depth) || 4000);
  const area = o.area === 'room' ? 'room' : 'floor';
  const clearance = o.clearance != null ? Number(o.clearance) : (area === 'room' ? CAT_DEFAULTS.clearance * 0.5 : CAT_DEFAULTS.clearance);
  const wallMargin = o.wallMargin != null ? Number(o.wallMargin) : (area === 'room' ? 240 : CAT_DEFAULTS.wallMargin);
  const cell = Math.max(80, Number(o.cell) || CAT_DEFAULTS.cell);
  const obs = Array.isArray(obstacles) ? obstacles : [];
  const empty = { pts: [], loop: true, y: 0 };
  const minX = -W / 2 + wallMargin, maxX = W / 2 - wallMargin;
  const minZ = -D / 2 + wallMargin, maxZ = D / 2 - wallMargin;
  if (maxX <= minX || maxZ <= minZ) return empty;
  const cols = Math.floor((maxX - minX) / cell) + 1;
  const rows = Math.floor((maxZ - minZ) / cell) + 1;
  if (cols < 2 || rows < 2) return empty;
  const stepX = cols > 1 ? (maxX - minX) / (cols - 1) : 0;
  const stepZ = rows > 1 ? (maxZ - minZ) / (rows - 1) : 0;
  const cx = (c) => minX + c * stepX;
  const cz = (r) => minZ + r * stepZ;
  const idx = (c, r) => r * cols + c;
  const free = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    free[idx(c, r)] = inflatedHit(cx(c), cz(r), obs, clearance) ? 0 : 1;
  }

  // Największa spójna składowa wolnych punktów.
  const comp = new Int32Array(cols * rows).fill(-1);
  const sizes = [];
  const queue = new Int32Array(cols * rows);
  for (let i = 0; i < free.length; i++) {
    if (!free[i] || comp[i] >= 0) continue;
    const id = sizes.length;
    let head = 0, tail = 0, size = 0;
    queue[tail++] = i; comp[i] = id;
    while (head < tail) {
      const cur = queue[head++]; size++;
      const c = cur % cols, r = (cur - c) / cols;
      const nb = [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]];
      for (let k = 0; k < 4; k++) {
        const nc = nb[k][0], nr = nb[k][1];
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        const ni = idx(nc, nr);
        if (!free[ni] || comp[ni] >= 0) continue;
        comp[ni] = id; queue[tail++] = ni;
      }
    }
    sizes.push(size);
  }
  if (!sizes.length) return empty;
  let best = 0;
  for (let i = 1; i < sizes.length; i++) if (sizes[i] > sizes[best]) best = i;
  if (sizes[best] < 6) return empty;

  // Centroid i powłoka promieniowa (najdalszy wolny punkt w każdym sektorze) — pętla po obwodzie.
  let sumX = 0, sumZ = 0, cnt = 0;
  for (let i = 0; i < comp.length; i++) if (comp[i] === best) { const c = i % cols, r = (i - c) / cols; sumX += cx(c); sumZ += cz(r); cnt++; }
  const ccx = sumX / cnt, ccz = sumZ / cnt;
  const sectors = Math.max(10, Number(o.sectors) || 16);
  const ring = new Array(sectors).fill(-1);
  const ringDist = new Array(sectors).fill(-1);
  for (let i = 0; i < comp.length; i++) {
    if (comp[i] !== best) continue;
    const c = i % cols, r = (i - c) / cols;
    const x = cx(c), z = cz(r);
    const ang = Math.atan2(z - ccz, x - ccx);
    const s = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * sectors) % sectors;
    const d = (x - ccx) * (x - ccx) + (z - ccz) * (z - ccz);
    if (d > ringDist[s]) { ringDist[s] = d; ring[s] = i; }
  }
  const hull = ring.filter((v) => v >= 0).sort((a, b) => {
    const ca = a % cols, ra = (a - ca) / cols, cb = b % cols, rb = (b - cb) / cols;
    return Math.atan2(cz(ra) - ccz, cx(ca) - ccx) - Math.atan2(cz(rb) - ccz, cx(cb) - ccx);
  });
  if (hull.length < 3) return empty;

  // Ścieżka BFS po wolnych polach między kolejnymi punktami obwodu (omija przeszkody).
  const bfs = (from, to) => {
    const prev = new Int32Array(cols * rows).fill(-2);
    let head = 0, tail = 0;
    queue[tail++] = from; prev[from] = -1;
    while (head < tail) {
      const cur = queue[head++];
      if (cur === to) break;
      const c = cur % cols, r = (cur - c) / cols;
      const nb = [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]];
      for (let k = 0; k < 4; k++) {
        const nc = nb[k][0], nr = nb[k][1];
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        const ni = idx(nc, nr);
        if (!free[ni] || prev[ni] !== -2) continue;
        prev[ni] = cur; queue[tail++] = ni;
      }
    }
    if (prev[to] === -2) return null;
    const out = [];
    for (let cur = to; cur >= 0; cur = prev[cur]) out.push(cur);
    out.reverse();
    return out;
  };

  const cells = [];
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    const seg = a === b ? [a] : bfs(a, b);
    if (!seg) continue;
    for (let k = (i === 0 ? 0 : 1); k < seg.length; k++) cells.push(seg[k]);
  }
  if (cells.length < 4) return empty;

  // Łączenie prostych odcinków (zostają tylko zakręty).
  const pts = [];
  for (let i = 0; i < cells.length; i++) {
    const prev = cells[(i - 1 + cells.length) % cells.length];
    const cur = cells[i];
    const next = cells[(i + 1) % cells.length];
    const pc = prev % cols, pr = (prev - pc) / cols;
    const cc = cur % cols, cr = (cur - cc) / cols;
    const nc = next % cols, nr = (next - nc) / cols;
    const d1x = cc - pc, d1z = cr - pr, d2x = nc - cc, d2z = nr - cr;
    if (d1x === d2x && d1z === d2z) continue;
    pts.push({ x: cx(cc), z: cz(cr) });
  }
  if (pts.length < 3) return empty;
  return { pts, loop: true, y: 0 };
}

// Trasa po blacie kuchennym: szuka blatów / szafek kuchennych na wysokości ~85–95 cm
// i prowadzi kota tam i z powrotem wzdłuż dłuższej krawędzi. Gdy brak blatu — null (fallback: podłoga).
export function buildCatCounterPath(elements, opts) {
  const o = opts || {};
  const list = Array.isArray(elements) ? elements : [];
  const re = /blat|kuchni|szafk|szuflad|wysp|komin|counter|kitchen|cabinet|worktop|island/i;
  let x1 = Infinity, x2 = -Infinity, z1 = Infinity, z2 = -Infinity, top = 0;
  for (const e of list) {
    if (!e || !e.transform) continue;
    const h = Number(e.height) || 0, w = Number(e.width) || 0;
    if (w < 450 || h < 600 || h > 1080) continue;
    if ((Number(e.transform.y) || 0) > 180) continue;
    if (!re.test(String(e.name || ''))) continue;
    const d = Number(e.depth) || 300;
    const ry = Number(e.transform.ry) || 0;
    const rr = Math.abs(Math.sin(ry)), rc = Math.abs(Math.cos(ry));
    const hx = (w / 2) * rc + (d / 2) * rr, hz = (w / 2) * rr + (d / 2) * rc;
    x1 = Math.min(x1, e.transform.x - hx); x2 = Math.max(x2, e.transform.x + hx);
    z1 = Math.min(z1, e.transform.z - hz); z2 = Math.max(z2, e.transform.z + hz);
    top = Math.max(top, (Number(e.transform.y) || 0) + h);
  }
  if (!isFinite(x1) || top <= 0) return null;
  const margin = o.margin != null ? Number(o.margin) : 260;
  const alongX = (x2 - x1) >= (z2 - z1);
  const len = alongX ? (x2 - x1) : (z2 - z1);
  if (len < margin * 2 + 300) return null;
  const midZ = (z1 + z2) / 2, midX = (x1 + x2) / 2;
  const y = top + 4;
  const pts = alongX
    ? [{ x: x1 + margin, z: midZ }, { x: x2 - margin, z: midZ }]
    : [{ x: midX, z: z1 + margin }, { x: midX, z: z2 - margin }];
  return { pts, loop: false, y };
}

export function createCatState(seed) {
  const r = typeof seed === 'number' ? seed : Math.random();
  return {
    x: 0, z: 0, heading: 0, rotY: 0, t: 0,
    phase: 0, walking: true, pauseLeft: 0, nextPause: 2.5 + r * 4,
    bob: 0, jump: 0, roll: 0, pitch: 0,
    react: null, reactCount: 0, msgKey: null, msgTime: 0, tailLift: 0,
    pauseClip: 'idle', clip: 'idle',
    seg: 0, dir: 1, pathRef: null, inited: false, moving: false
  };
}

// Klik w kota: odwraca głowę w stronę klikającego/kamery, podskakuje (miau)
// albo mruczy i merda (drugi klik). Ustawia komunikat nad kotem.
export function reactCatState(state, viewerYaw) {
  if (!state) return null;
  state.reactCount = (state.reactCount || 0) + 1;
  const kind = catReactionKind(state.reactCount);
  const dur = kind === 'purr' ? CAT_DEFAULTS.purrDur : CAT_DEFAULTS.reactDur;
  state.react = {
    kind, t: 0, dur,
    viewerYaw: (typeof viewerYaw === 'number' && isFinite(viewerYaw)) ? viewerYaw : null
  };
  state.msgKey = catMessageKey(kind);
  state.msgTime = 2.2;
  state.tailLift = kind === 'purr' ? 1 : 0;
  state.walking = true;
  return { kind, msgKey: state.msgKey, dur };
}

// Krok symulacji chodu (dt w sekundach). Nie dotyka el.transform — zwraca czysty stan wizualny.
// path: { pts, loop, y } z buildCatPath / buildCatCounterPath (może być null — kot stoi i reaguje).
export function stepCatWalk(state, dt, path, opts) {
  const o = opts || {};
  const D = CAT_DEFAULTS;
  const speed = o.speed != null ? Number(o.speed) : D.speed;
  const rand = typeof o.rand === 'function' ? o.rand : Math.random;
  const step = Math.max(0, Math.min(0.12, Number(dt) || 0));
  state.t = (state.t || 0) + step;
  if (state.msgTime > 0) state.msgTime = Math.max(0, state.msgTime - step);
  if (state.tailLift > 0) state.tailLift = Math.max(0, state.tailLift - step * 0.9);
  if (state.react) {
    state.react.t += step;
    if (state.react.t >= state.react.dur) state.react = null;
  }
  const react = state.react;
  const pts = path && Array.isArray(path.pts) ? path.pts : [];
  const hasPath = pts.length >= 2;

  if (hasPath) {
    if (state.pathRef !== path || !state.inited) {
      state.pathRef = path;
      state.inited = true;
      // Jeśli kot stoi blisko trasy i nie wpadł w przeszkodę — kontynuuj; inaczej na start pętli.
      let bestI = 0, bestD = Infinity;
      for (let i = 0; i < pts.length; i++) {
        const dd = (pts[i].x - state.x) ** 2 + (pts[i].z - state.z) ** 2;
        if (dd < bestD) { bestD = dd; bestI = i; }
      }
      if (!(bestD < 350 * 350)) { state.x = pts[0].x; state.z = pts[0].z; bestI = 0; }
      state.seg = path.loop ? (bestI + 1) % pts.length : Math.min(pts.length - 1, bestI + 1);
      state.dir = 1;
    }
  }

  // Pauzy: co kilka–kilkanaście sekund kot siada/ogląda się.
  const pauses = o.pauses !== false && hasPath;
  if (pauses && state.walking && !react) {
    state.nextPause -= step;
    if (state.nextPause <= 0) {
      state.walking = false;
      state.pauseClip = catPauseClip(rand);
      state.pauseLeft = D.pauseDurMin + rand() * (D.pauseDurMax - D.pauseDurMin);
      state.nextPause = D.pauseMin + rand() * (D.pauseMax - D.pauseMin);
    }
  }
  if (!state.walking) {
    state.pauseLeft -= step;
    if (state.pauseLeft <= 0) state.walking = true;
  }

  const canWalk = hasPath && state.walking && !react;
  if (canWalk) {
    let remaining = speed * step;
    let guard = 0;
    while (remaining > 0.001 && guard++ < 12) {
      const target = pts[state.seg] || pts[0];
      const dx = target.x - state.x, dz = target.z - state.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.5) {
        // Kolejny waypoint.
        if (path.loop) state.seg = (state.seg + 1) % pts.length;
        else {
          if (state.seg <= 0) state.dir = 1;
          else if (state.seg >= pts.length - 1) state.dir = -1;
          state.seg = Math.max(0, Math.min(pts.length - 1, state.seg + state.dir));
          if (pts.length === 2) { state.seg = state.seg === 0 ? 1 : 0; }
        }
        if (!(remaining > 0.001)) break;
        continue;
      }
      const wantHeading = Math.atan2(dz, dx);
      // Lekkie wygładzenie kierunku (obrót w stronę kierunku ruchu).
      state.heading = turnTowardAngle(state.heading, wantHeading, (o.turnRate != null ? Number(o.turnRate) : D.turnRate) * step);
      if (dist <= remaining) { state.x = target.x; state.z = target.z; remaining -= dist; }
      else { state.x += (dx / dist) * remaining; state.z += (dz / dist) * remaining; remaining = 0; }
    }
    state.phase += step * Math.PI * 2 * (speed / D.stride);
  } else {
    state.phase += step * 0.9;
  }

  // Proceduralna animacja: nogi (bob), kołysanie, podskok, merdanie.
  const amp = o.bobAmp != null ? Number(o.bobAmp) : D.bobAmp;
  if (canWalk) {
    state.bob = Math.abs(Math.sin(state.phase)) * amp;
    state.roll = Math.sin(state.phase) * 0.055;
    state.pitch = Math.sin(state.phase * 2) * 0.02;
  } else {
    state.bob = (Math.sin(state.phase) * 0.5 + 0.5) * Math.min(2.5, amp * 0.2);
    state.roll = Math.sin(state.phase * 0.5) * 0.012;
    state.pitch = 0;
  }
  if (react) {
    const k = Math.min(1, react.t / react.dur);
    const jumpH = react.kind === 'purr' ? 42 : D.jumpHeight;
    state.jump = Math.sin(k * Math.PI) * jumpH;
    if (react.kind === 'purr') {
      state.roll += Math.sin(react.t * 16) * 0.05;
      state.jump += Math.max(0, Math.sin(react.t * 9)) * 6;
    }
  } else {
    state.jump = 0;
  }

  // Obrót w stronę kierunku ruchu; przy reakcji — w stronę klikającego/kamery. W pauzie — rozglądanie się.
  let targetRot = -state.heading;
  if (react && react.viewerYaw != null) targetRot = -react.viewerYaw;
  else if (!canWalk && !react && hasPath) targetRot = -state.heading + Math.sin(state.t * 0.9) * 0.55;
  const turnRate = react
    ? (o.reactTurnRate != null ? Number(o.reactTurnRate) : D.reactTurnRate)
    : (o.turnRate != null ? Number(o.turnRate) : D.turnRate);
  state.rotY = turnTowardAngle(state.rotY || 0, targetRot, turnRate * step);

  state.moving = !!(canWalk || react);
  state.clip = catClipFor(state);
  return state;
}

// Wizualny offset względem el.transform (baza zostaje nietknięta).
export function catVisualPose(state) {
  return {
    dx: state.x,
    dz: state.z,
    dy: state.bob + state.jump,
    rotY: state.rotY,
    roll: state.roll,
    pitch: state.pitch,
    tailLift: state.tailLift,
    clip: state.clip || catClipFor(state),
    msgKey: state.msgKey,
    msgTime: state.msgTime
  };
}

// S210: prawdziwe sample kota (CC0, Freesound) zamiast samej syntezy.
// Pliki leżą w public/sounds/ (patrz THIRD_PARTY_NOTICES.md). Odtwarzanie idzie przez
// HTMLAudio (jeden element na dźwięk, tworzony leniwie); gdy plik się nie wczyta albo
// przeglądarka odmówi odtwarzania, wraca dotychczasowa synteza WebAudio.
export const CAT_SOUND_FILES = {
  meow: 'sounds/kot-miauczy.mp3',
  purr: 'sounds/kot-mruczy.mp3'
};
// Minimalny odstęp między dźwiękami (ms) - szybkie kliknięcia się nie nakładają.
export const CAT_SOUND_MIN_GAP_MS = 350;
let catSoundLastAt = -1e9;
const catSampleEls = new Map();
const catSampleFailed = new Set();

// Cichy, syntezowany dźwięk WebAudio (bez plików): miau albo mruczenie. Fallback dla sampli.
// Jeden współdzielony AudioContext (kolejne kliknięcia nie tworzą nowych kontekstów).
let sharedCatAudio = null;
function playSynthCatSound(kind, W) {
  const AC = W && (W.AudioContext || W.webkitAudioContext);
  if (!AC) return false;
  try {
    let ctx = sharedCatAudio;
    if (!ctx || ctx.state === 'closed') { ctx = new AC(); sharedCatAudio = ctx; }
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') { try { ctx.resume(); } catch (e) {} }
    const now = Number(ctx.currentTime) || 0;
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    if (kind === 'purr') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(58, now);
      osc.frequency.linearRampToValueAtTime(44, now + 0.55);
      gain.gain.setValueAtTime(0.0001, now);
      for (let i = 0; i < 9; i++) {
        gain.gain.linearRampToValueAtTime(0.045, now + i * 0.065);
        gain.gain.linearRampToValueAtTime(0.012, now + i * 0.065 + 0.032);
      }
      gain.gain.linearRampToValueAtTime(0.0001, now + 0.62);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.66);
    } else {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(1080, now + 0.12);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.24);
      osc.frequency.exponentialRampToValueAtTime(560, now + 0.4);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.45);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.5);
    }
    return true;
  } catch (e) {
    return false;
  }
}

// Czyści cache elementów audio i znacznik czasu (tylko do testów).
export function resetCatSoundState() {
  catSoundLastAt = -1e9;
  catSampleEls.clear();
  catSampleFailed.clear();
}

// Wywoływany tylko z gestu użytkownika (klik w kota), więc autoplay nie blokuje odtwarzania.
export function playCatSound(kind, win) {
  const W = win || (typeof window !== 'undefined' ? window : null);
  if (!W) return false;
  const k = kind === 'purr' ? 'purr' : 'meow';
  const now = Date.now();
  if (now - catSoundLastAt < CAT_SOUND_MIN_GAP_MS) return false;
  catSoundLastAt = now;
  const A = typeof W.Audio === 'function' ? W.Audio : null;
  if (A && !catSampleFailed.has(k)) {
    const fail = () => {
      if (catSampleFailed.has(k)) return false;
      catSampleFailed.add(k);
      return playSynthCatSound(k, W);
    };
    try {
      let el = catSampleEls.get(k);
      if (!el) {
        el = new A(CAT_SOUND_FILES[k]);
        try { el.preload = 'auto'; el.volume = k === 'purr' ? 0.55 : 0.7; } catch (e) {}
        if (typeof el.addEventListener === 'function') el.addEventListener('error', fail);
        else el.onerror = fail;
        catSampleEls.set(k, el);
      }
      try { el.currentTime = 0; } catch (e) {}
      const p = typeof el.play === 'function' ? el.play() : null;
      if (p && typeof p.then === 'function') {
        p.catch((err) => {
          // NotAllowedError = brak gestu/autoplay - plik nie jest zepsuty, nie oznaczaj go.
          if (err && err.name === 'NotAllowedError') return;
          fail();
        });
      }
      return true;
    } catch (e) {
      return fail();
    }
  }
  return playSynthCatSound(k, W);
}
