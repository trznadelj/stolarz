// S250: tryb chodzenia (pierwsza osoba) w Prezentacji — czysta logika bez three.js
// (testowalna w Node). Scene.js doklada kamere/sterowanie, app.js — UI (przelacznik + joystick).
//
// Jednostki: mm sceny, sekundy. Kamera na wysokosci oczu ~1,6 m, FOV ~66 st.
// Sterowanie: joystick (lewy palec, x = prawo/lewo, f = przod/tyl), W/S = przod/tyl, Q/E = krok w bok,
// A/D = obrot (yaw) w lewo/prawo, strzalki: gora/dol = ruch, lewo/prawo = obrot, Shift = szybciej.
// Kolizje: prostokat pokoju z marginesem 0.3 m + AABB duzych elementow (z marginesem gracza ~0.25 m).

export const WALK_STORAGE_KEY = 'stolarz_pres_nav';
export const WALK_EYE_HEIGHT = 1600;   // mm nad podloga
export const WALK_FOV = 66;            // stopnie
export const WALK_SPEED = 1400;        // mm/s — spokojny ludzki chod (~1,4 m/s)
export const WALK_RUN_MULT = 1.8;      // Shift — szybszy chod
export const WALK_TURN_RATE = 2.0;      // rad/s (~115 st/s) — obrot klawiszami A/D lub strzalkami lewo/prawo
export const WALK_WHEEL_STEP = 250;     // mm — krok za jeden klik kolka myszy (w gore = do przodu)
export const WALK_WHEEL_DAMPING = 8;    // 1/s — plynne wygaszanie pedu po kolku (hamowanie)
export const WALK_WHEEL_MAX_SPEED = 4000; // mm/s — limit przy szybkim kreceniu (2 kliki naraz)
export const WALK_CROUCH_HEIGHT = 900;  // mm — wysokosc oczu w kucki (1,6 m -> 0,9 m)
export const WALK_CROUCH_TIME = 0.3;    // s — plynne przejscie miedzy 1,6 m a 0,9 m
export const WALK_MIN_FOV = 35;        // stopnie — lornetka/przyblizenie (pinch, Shift+kółko): 66 -> 35
export const WALK_FOV_LERP = 14;       // 1/s — plynne dojscie ogniskowej
export const WALK_PLAYER_RADIUS = 250; // mm — odstep od mebli (AABB + margines)
export const WALK_WALL_MARGIN = 300;   // mm — nie podchodzimy blizej niz 0.3 m do scian
export const WALK_PITCH_LIMIT_DEG = 75; // pitch w granicach -75..+75 st (gorna polka / szafki wiszace)
export const WALK_LOOK_MOUSE_SENS = 0.0026; // rad/px (mysz, LPM przeciagniecie)
export const WALK_LOOK_TOUCH_SENS = 0.0046; // rad/px (palec po prawej stronie)
export const WALK_ACCEL_RATE = 9;   // 1/s — miekkie przyspieszanie
export const WALK_BRAKE_RATE = 12;  // 1/s — miekkie hamowanie
export const WALK_MAX_DT = 0.05;    // s — po dluzszej przerwie (karta w tle) nie skaczemy

const clamp = (v, a, b) => (v < a ? a : (v > b ? b : v));

// S301: Tizen/Samsung potrafi wyslac strzalki z key="Unidentified", code="" i samym keyCode 37..40.
// Normalizujemy zdarzenie do nazwy kodu jak w DOM (e.code), zeby setKey/KeyW/strzalki dzialaly na pilocie.
const WALK_KEY_NAMES = {
  ArrowLeft: 'ArrowLeft', Left: 'ArrowLeft', ArrowRight: 'ArrowRight', Right: 'ArrowRight',
  ArrowUp: 'ArrowUp', Up: 'ArrowUp', ArrowDown: 'ArrowDown', Down: 'ArrowDown',
  Escape: 'Escape', Esc: 'Escape', Enter: 'Enter', ' ': 'Space', Spacebar: 'Space',
  Shift: 'ShiftLeft', Control: 'ControlLeft', Alt: 'AltLeft'
};
const WALK_KEY_CODES = {
  37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown',
  27: 'Escape', 13: 'Enter', 294: 'Enter', 32: 'Space', 16: 'ShiftLeft',
  87: 'KeyW', 65: 'KeyA', 83: 'KeyS', 68: 'KeyD', 81: 'KeyQ', 69: 'KeyE',
  67: 'KeyC', 86: 'KeyV'
};
export function walkEventCode(e) {
  if (!e) return '';
  const code = String(e.code || '');
  if (code && code !== 'Unidentified') return code;
  const key = String(e.key || '');
  if (key && key !== 'Unidentified') {
    if (/^(Key[A-Z]|Arrow(Left|Right|Up|Down)|Shift(Left|Right)|Space|Enter|Escape)$/.test(key)) return key;
    if (WALK_KEY_NAMES[key]) return WALK_KEY_NAMES[key];
  }
  const kc = Number(e.keyCode || e.which || 0);
  return WALK_KEY_CODES[kc] || '';
}

export function walkPitchLimitRad() {
  return (WALK_PITCH_LIMIT_DEG * Math.PI) / 180;
}

export function clampWalkPitch(pitch) {
  const lim = walkPitchLimitRad();
  return clamp(Number(pitch) || 0, -lim, lim);
}

export function normalizeWalkYaw(yaw) {
  let y = Number(yaw) || 0;
  while (y > Math.PI) y -= Math.PI * 2;
  while (y < -Math.PI) y += Math.PI * 2;
  return y;
}

// Granice chodzenia: prostokat pokoju (srodek w (0,0), osie X/Z) pomniejszony o margines od scian.
export function walkBounds(room, margin, openings) {
  const r = room || {};
  const w = Number(r.width) || 0, d = Number(r.depth) || 0;
  if (w <= 0 || d <= 0) return null;
  const want = margin == null ? WALK_WALL_MARGIN : Number(margin);
  // W bardzo malym pokoju margines sie kurczy, zeby zostalo miejsce na ruch (min. polowa - 100 mm).
  const m = Math.min(want, Math.max(50, Math.min(w, d) / 2 - 100));
  // S373: otwory (drzwi/brama) pozwalaja podejsc blizej sciany niz margin — mozna stanac pod brama/na progu,
  // zamiast zatrzymywac sie 30 cm przed nia (uwaga: „nie moge isc dalej — jakby to na suficie mnie blokowalo”).
  const withOpen = (openings || []).filter((o) => o && (o.type === 'door' || o.type === 'garage')).map((o) => ({
    type: o.type, wall: o.wall || 'front', pos: o.pos == null ? 0.5 : Number(o.pos), w: Number(o.w) || (o.type === 'garage' ? 2600 : 900)
  }));
  return { minX: -w / 2 + m, maxX: w / 2 - m, minZ: -d / 2 + m, maxZ: d / 2 - m, margin: m, w, d, openings: withOpen };
}

// S373: granice chodzenia w punkcie (x,z) — standardowe z marginesem, a w swietle otworu (drzwi/brama)
// mozna podejsc do sciany na 60 mm (prog). Zwraca prostokat {minX,maxX,minZ,maxZ}.
export function walkEdgeLimits(bounds, x, z, radius) {
  const out = { minX: bounds.minX, maxX: bounds.maxX, minZ: bounds.minZ, maxZ: bounds.maxZ };
  if (!bounds || !bounds.openings || !(bounds.w > 0) || !(bounds.d > 0)) return out;
  const r = radius == null ? WALK_PLAYER_RADIUS : Number(radius) || 0;
  const edge = 60;
  for (const o of bounds.openings) {
    const half = Math.max(0, o.w / 2 - Math.min(r * 0.6, o.w * 0.25));
    const pos = o.pos == null ? 0.5 : Number(o.pos);
    if (o.wall === 'front' || o.wall === 'back') {
      const cx = (pos - 0.5) * bounds.w;
      if (Math.abs(x - cx) > half) continue;
      if (o.wall === 'front') out.maxZ = Math.max(out.maxZ, bounds.d / 2 - edge);
      else out.minZ = Math.min(out.minZ, -bounds.d / 2 + edge);
    } else {
      const cz = (pos - 0.5) * bounds.d;
      if (Math.abs(z - cz) > half) continue;
      if (o.wall === 'right') out.maxX = Math.max(out.maxX, bounds.w / 2 - edge);
      else out.minX = Math.min(out.minX, -bounds.w / 2 + edge);
    }
  }
  return out;
}

// Kierunek patrzenia z yaw (kamera three: rotation.order YXZ, forward = (-sin yaw, 0, -cos yaw)).
export function walkForward(yaw) {
  return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
}
export function walkRight(yaw) {
  return { x: Math.cos(yaw), z: -Math.sin(yaw) };
}

// Yaw, przy ktorym kamera patrzy z punktu (x,z) w strone (tx,tz).
export function walkYawToward(x, z, tx, tz) {
  const dx = tx - x, dz = tz - z;
  if (!dx && !dz) return 0;
  return Math.atan2(-dx, -dz);
}

// Pozycja startowa trybu chodzenia:
//  - kamera Prezentacji wewnatrz pokoju -> start przy niej (x,z), patrzymy w glab pokoju (kierunek orbity),
//  - kamera poza pokojem -> rzutujemy ja na prostokat pokoju (przy scianie od strony widza) i patrzymy w strone srodka,
//  - brak kamery -> srodek przy drzwiach wejsciowych (albo przy scianie frontowej), patrzac w glab pokoju.
export function walkStartPose(env) {
  const e = env || {};
  const room = e.room || {};
  const w = Number(room.width) || 0, d = Number(room.depth) || 0;
  if (w <= 0 || d <= 0) return { x: 0, z: 0, yaw: 0, pitch: 0 };
  const b = walkBounds(room);
  const hw = w / 2, hd = d / 2;
  const cam = e.cam;
  if (cam && isFinite(cam.x) && isFinite(cam.z)) {
    const inside = cam.x >= b.minX && cam.x <= b.maxX && cam.z >= b.minZ && cam.z <= b.maxZ;
    const x = clamp(cam.x, b.minX, b.maxX);
    const z = clamp(cam.z, b.minZ, b.maxZ);
    if (inside && cam.dir && (Math.abs(cam.dir.x) > 1e-6 || Math.abs(cam.dir.z) > 1e-6)) {
      return { x, z, yaw: walkYawToward(0, 0, cam.dir.x, cam.dir.z), pitch: 0 };
    }
    // Patrzymy w glab pokoju: z pozycji startowej do srodka pokoju (a jesli stoi w srodku — w strone orbity).
    if (Math.abs(x) > 1 || Math.abs(z) > 1) return { x, z, yaw: walkYawToward(x, z, 0, 0), pitch: 0 };
    if (cam.dir && (Math.abs(cam.dir.x) > 1e-6 || Math.abs(cam.dir.z) > 1e-6)) {
      return { x, z, yaw: walkYawToward(0, 0, cam.dir.x, cam.dir.z), pitch: 0 };
    }
    return { x, z, yaw: 0, pitch: 0 };
  }
  // Brak kamery: drzwi jako wejscie.
  const doors = (e.openings || []).filter((o) => o && (o.type === 'door' || o.type === 'garage'));
  if (doors.length) {
    const o = doors[0];
    const pos = o.pos == null ? 0.5 : Number(o.pos);
    const off = 500; // mm odejscia od sciany w glab pokoju
    if (o.wall === 'back') return { x: (pos - 0.5) * w, z: -hd + off, yaw: Math.PI, pitch: 0 };
    if (o.wall === 'left') return { x: -hw + off, z: (pos - 0.5) * d, yaw: -Math.PI / 2, pitch: 0 };
    if (o.wall === 'right') return { x: hw - off, z: (pos - 0.5) * d, yaw: Math.PI / 2, pitch: 0 };
    return { x: (pos - 0.5) * w, z: hd - off, yaw: 0, pitch: 0 };
  }
  // Domyslnie: przy scianie frontowej (+z), patrzac w glab pokoju (-z).
  return { x: 0, z: Math.max(b.minZ, hd - 500), yaw: 0, pitch: 0 };
}

// S371: siedziska (krzesla, stolki, taborety, fotele, sofy) i drobne dekoracje do przestawienia
// nie blokuja chodzenia — mozna przejsc obok stolu, miedzy krzeslami i szafkami.
const WALK_SEATING_RE = /fotel|krzes|hoker|stolik|stolek|stołek|taboret|sofa|kanap|lawka|ławka|chair|stool|seat|armchair|siedz/i;
const WALK_DECOR_TYPES = ['model', 'decor', 'decoration'];
const WALK_STRUCT_TYPES = ['panel', 'door', 'drawer', 'frame']; // korpusy, szafki, drzwi, szafy, stoly
export const WALK_SMALL_MAX_H = 900;    // mm — maks. wysokosc drobnego modelu/dekoracji
export const WALK_SMALL_MAX_FOOT = 600; // mm — maks. wymiar w planie (brak metadanych) / modelu

// S371: bryla elementu z metadanymi (z scene.js: elementWorldBox + element + grupa) do collectWalkObstacles.
export function walkObstacleBox(b, el, group) {
  const box = b || {}, e = el || {}, g = group || {}, min = box.min || {}, max = box.max || {};
  const kind = String((g.assembly && g.assembly.kind) || '');
  const type = String(e.type || '');
  const name = String(e.name || '');
  const groupName = String(g.name || '');
  const model = String(e.model || '');
  const appliance = String(e.appliance || '');
  const meta = [kind, groupName, type, name, model, appliance].join(' ');
  return {
    minX: box.minX != null ? box.minX : min.x,
    maxX: box.maxX != null ? box.maxX : max.x,
    minY: box.minY != null ? box.minY : min.y,
    maxY: box.maxY != null ? box.maxY : max.y,
    minZ: box.minZ != null ? box.minZ : min.z,
    maxZ: box.maxZ != null ? box.maxZ : max.z,
    kind, groupName, type, name, model, appliance,
    isDecor: WALK_DECOR_TYPES.indexOf(type) >= 0,
    isSeating: WALK_SEATING_RE.test(meta)
  };
}

// Zbiera przeszkody (AABB w planie) z bryl elementow. Pomija to, co wisi nad glowa (szafki wiszace,
// lampy) i to, co jest plaskie (dywan, prog): liczy sie tylko bryla na wysokosci ciala (0..1,0 m).
// S371: metadane (kind/type/name/model/flags) pozwalaja pominac krzesla, stolki, taborety i drobne dekoracje.
export function collectWalkObstacles(boxes) {
  const out = [];
  for (const b of (boxes || [])) {
    if (!b) continue;
    const minX = b.minX != null ? b.minX : (b.min && b.min.x);
    const maxX = b.maxX != null ? b.maxX : (b.max && b.max.x);
    const minY = b.minY != null ? b.minY : (b.min && b.min.y);
    const maxY = b.maxY != null ? b.maxY : (b.max && b.max.y);
    const minZ = b.minZ != null ? b.minZ : (b.min && b.min.z);
    const maxZ = b.maxZ != null ? b.maxZ : (b.max && b.max.z);
    if (![minX, maxX, minY, maxY, minZ, maxZ].every((v) => typeof v === 'number' && isFinite(v))) continue;
    if (maxX <= minX || maxZ <= minZ) continue;
    if (minY >= 1000) continue;  // szafki wiszace, lampy, okap — nad glowa
    if (maxY <= 150) continue;   // dywan, listwa, prog — po ziemi
    if (maxX - minX < 80 || maxZ - minZ < 80) continue; // drobiazgi (nogi, uchwyty)
    const w = maxX - minX, d = maxZ - minZ, h = maxY - minY;
    const type = String(b.type || '');
    const meta = [b.kind, b.groupKind, b.groupName, b.type, b.name, b.model, b.appliance].filter(Boolean).join(' ');
    // S371: siedziska nie blokuja chodzenia (krzesla, stolki, taborety, fotele — mozna je przesunac).
    if (b.isSeating === true || WALK_SEATING_RE.test(meta)) continue;
    const isDecor = b.isDecor === true || WALK_DECOR_TYPES.indexOf(type) >= 0;
    // Drobne dekoracje/modele do przestawienia (niskie) nie blokuja przejscia.
    if (isDecor && h <= WALK_SMALL_MAX_H) continue;
    const small = h <= WALK_SMALL_MAX_H && Math.max(w, d) <= WALK_SMALL_MAX_FOOT;
    const structural = WALK_STRUCT_TYPES.indexOf(type) >= 0; // szafki, szafy, stoly, drzwi, lodowki (stelaż)
    // Brak metadanych albo male AGD/modele: fallback po wymiarach (h<=900 i max planu<=600).
    if (!structural && !isDecor && small) continue;
    out.push({ minX, maxX, minZ, maxZ });
  }
  return out;
}

// Czy kolo (x,z,r) wchodzi w AABB.
export function walkHitsBox(x, z, r, b) {
  return x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r;
}

// Rozwiazuje kolizje: wypycha gracza z AABB-ow (najkrotsza droga) i ogranicza do prostokata pokoju.
// Zwraca { x, z, blockedX, blockedZ } — blocked* mowi, czy os zostala zatrzymana (do wyzerowania predkosci).
export function resolveWalkPosition(x, z, radius, bounds, obstacles) {
  const r = radius == null ? WALK_PLAYER_RADIUS : radius;
  const startX = x, startZ = z;
  const list = obstacles || [];
  for (let iter = 0; iter < 4; iter++) {
    let moved = false;
    for (const b of list) {
      const minX = b.minX - r, maxX = b.maxX + r, minZ = b.minZ - r, maxZ = b.maxZ + r;
      if (x <= minX || x >= maxX || z <= minZ || z >= maxZ) continue;
      // Kandydaci wypchniecia na kazda strone; wybieramy najblizszego, ktory mieści sie w granicach pokoju
      // (np. szafki przy scianie: wypychamy do przodu, a nie za sciane, gdzie i tak bysmy wpisali sie w AABB).
      const cands = [
        { x: minX, z, d: x - minX },
        { x: maxX, z, d: maxX - x },
        { x, z: minZ, d: z - minZ },
        { x, z: maxZ, d: maxZ - z }
      ];
      let pick = null;
      for (const c of cands) {
        if (bounds && (c.x < bounds.minX - 1e-6 || c.x > bounds.maxX + 1e-6 || c.z < bounds.minZ - 1e-6 || c.z > bounds.maxZ + 1e-6)) continue;
        if (!pick || c.d < pick.d) pick = c;
      }
      if (!pick) { pick = cands.reduce((a, b) => (b.d < a.d ? b : a), cands[0]); }
      x = pick.x; z = pick.z;
      moved = true;
    }
    if (!moved) break;
  }
  let blockedX = false, blockedZ = false;
  if (bounds) {
    const lim = walkEdgeLimits(bounds, x, z, r);
    const cx = clamp(x, lim.minX, lim.maxX);
    const cz = clamp(z, lim.minZ, lim.maxZ);
    if (cx !== x) blockedX = true;
    if (cz !== z) blockedZ = true;
    x = cx; z = cz;
  }
  if (x === startX) blockedX = false;
  if (z === startZ) blockedZ = false;
  return { x, z, blockedX, blockedZ };
}

// Tworzy "chodzacego" — stan pozycji/kata, predkosc, wejscia i krok symulacji.
export function createWalker(opts) {
  const o = opts || {};
  const w = {
    x: Number(o.x) || 0,
    z: Number(o.z) || 0,
    yaw: normalizeWalkYaw(o.yaw || 0),
    pitch: clampWalkPitch(o.pitch || 0),
    vx: 0,
    vz: 0,
    wheelVx: 0,
    wheelVz: 0,
    joyX: 0,
    joyF: 0,
    eye: o.eye == null ? WALK_EYE_HEIGHT : Number(o.eye),
    eyeStand: o.eye == null ? WALK_EYE_HEIGHT : Number(o.eye),
    eyeTarget: o.eye == null ? WALK_EYE_HEIGHT : Number(o.eye),
    crouchHeight: Math.min(WALK_CROUCH_HEIGHT, o.eye == null ? WALK_EYE_HEIGHT : Number(o.eye)),
    crouching: false,
    fov: WALK_FOV,
    fovTarget: WALK_FOV,
    bounds: o.bounds || null,
    obstacles: o.obstacles || [],
    radius: o.radius == null ? WALK_PLAYER_RADIUS : Number(o.radius),
    keys: o.keys || new Set(),
    run: false,
    speed: o.speed == null ? WALK_SPEED : Number(o.speed),

    setJoy(mx, mf) {
      this.joyX = clamp(Number(mx) || 0, -1, 1);
      this.joyF = clamp(Number(mf) || 0, -1, 1);
    },

    // Kucanie: przelaczanie wysokosci oczu 1,6 m <-> 0,9 m (plynnie w step, ~0.3 s).
    setCrouch(on) {
      this.crouching = !!on;
      this.eyeTarget = this.crouching ? this.crouchHeight : this.eyeStand;
      return this.crouching;
    },
    toggleCrouch() { return this.setCrouch(!this.crouching); },

    // Lornetka: FOV 66 <-> 35 st (pinch dwoma palcami / Shift+kółko).
    setFov(v) {
      this.fovTarget = clamp(Number(v) || WALK_FOV, WALK_MIN_FOV, WALK_FOV);
      return this.fovTarget;
    },
    zoomByWheel(deltaY) {
      const d = Number(deltaY) || 0;
      if (!d) return this.fovTarget;
      return this.setFov(this.fovTarget + clamp(d, -300, 300) * 0.04);
    },

    // dx,dy w pikselach (ruch palca/myszy); touch = wieksza czulosc.
    // Przeciagniecie w prawo = obrot w prawo (yaw maleje), w dol = patrzymy w dol (pitch maleje).
    look(dx, dy, touch) {
      const sens = touch ? WALK_LOOK_TOUCH_SENS : WALK_LOOK_MOUSE_SENS;
      this.yaw = normalizeWalkYaw(this.yaw - (Number(dx) || 0) * sens);
      this.pitch = clampWalkPitch(this.pitch - (Number(dy) || 0) * sens);
      return this;
    },

    // Wejscie z klawiatury + joystick; zwraca [mx, mf] w zakresie -1..1.
    // W/S (i strzalki gora/dol) = przod/tyl; Q/E = krok w bok (E w prawo, Q w lewo).
    // A/D i strzalki lewo/prawo to obrot (turnInput) — jak w edytorze (A/D kreci kamera).
    inputVector() {
      let mx = this.joyX, mf = this.joyF;
      const k = this.keys;
      if (k) {
        if (k.has('KeyW') || k.has('ArrowUp')) mf += 1;
        if (k.has('KeyS') || k.has('ArrowDown')) mf -= 1;
        if (k.has('KeyE')) mx += 1;
        if (k.has('KeyQ')) mx -= 1;
      }
      const len = Math.hypot(mx, mf);
      if (len > 1) { mx /= len; mf /= len; }
      return [mx, mf];
    },

    // Kółko myszy: w górę (deltaY < 0) = krok do przodu, w dół = do tyłu; ~0.25 m na klik,
    // pęd wygasa plynnie (WALK_WHEEL_DAMPING) — bez zmiany zoomu/FOV.
    wheel(deltaY) {
      const d = Number(deltaY) || 0;
      if (!d) return this;
      const clicks = clamp(-d / 100, -3, 3);
      const f = walkForward(this.yaw);
      const impulse = WALK_WHEEL_STEP * WALK_WHEEL_DAMPING; // v0 daje dystans ~250 mm na klik
      let wx = this.wheelVx + f.x * clicks * impulse;
      let wz = this.wheelVz + f.z * clicks * impulse;
      const sp = Math.hypot(wx, wz);
      if (sp > WALK_WHEEL_MAX_SPEED) { wx = wx / sp * WALK_WHEEL_MAX_SPEED; wz = wz / sp * WALK_WHEEL_MAX_SPEED; }
      this.wheelVx = wx;
      this.wheelVz = wz;
      return this;
    },

    // Oborot klawiszami: +1 = w lewo (A / strzalka w lewo, yaw rosnie), -1 = w prawo (D / strzalka w prawo).
    turnInput() {
      const k = this.keys;
      if (!k) return 0;
      let t = 0;
      if (k.has('KeyA') || k.has('ArrowLeft')) t += 1;
      if (k.has('KeyD') || k.has('ArrowRight')) t -= 1;
      return t;
    },

    step(dtIn) {
      const dt = clamp(Number(dtIn) || 0, 0, WALK_MAX_DT);
      if (dt <= 0) return this;
      // Kucanie: plynna zmiana wysokosci oczu (~0.3 s z 1,6 m do 0,9 m).
      if (this.eye !== this.eyeTarget) {
        const rate = (this.eyeStand - this.crouchHeight) / WALK_CROUCH_TIME;
        const dEye = this.eyeTarget - this.eye;
        const step = rate * dt;
        this.eye += Math.abs(dEye) <= step ? dEye : Math.sign(dEye) * step;
      }
      // Lornetka (pinch / Shift+kółko): plynne dojscie ogniskowej do celu.
      if (Math.abs(this.fov - this.fovTarget) > 1e-3) {
        const kf = 1 - Math.exp(-WALK_FOV_LERP * dt);
        this.fov += (this.fovTarget - this.fov) * kf;
        if (Math.abs(this.fov - this.fovTarget) < 0.02) this.fov = this.fovTarget;
      }
      const k = this.keys;
      const running = this.run || !!(k && (k.has('ShiftLeft') || k.has('ShiftRight')));
      const turn = this.turnInput();
      if (turn) this.yaw = normalizeWalkYaw(this.yaw + turn * WALK_TURN_RATE * dt);
      const [mx, mf] = this.inputVector();
      const f = walkForward(this.yaw), r = walkRight(this.yaw);
      const speed = this.speed * (running ? WALK_RUN_MULT : 1);
      const tvx = (r.x * mx + f.x * mf) * speed;
      const tvz = (r.z * mx + f.z * mf) * speed;
      const moving = Math.hypot(mx, mf) > 0.001;
      const rate = moving ? WALK_ACCEL_RATE : WALK_BRAKE_RATE;
      const a = 1 - Math.exp(-rate * dt);
      this.vx += (tvx - this.vx) * a;
      this.vz += (tvz - this.vz) * a;
      if (!moving && Math.hypot(this.vx, this.vz) < 4) { this.vx = 0; this.vz = 0; }
      let nextX = this.x + (this.vx * dt);
      let nextZ = this.z + (this.vz * dt);
      // Pęd z kółka: dokładna całka wygaszania (dystans = v0 / damping = 250 mm na klik).
      if (this.wheelVx || this.wheelVz) {
        const decay = Math.exp(-WALK_WHEEL_DAMPING * dt);
        const span = (1 - decay) / WALK_WHEEL_DAMPING;
        nextX += this.wheelVx * span;
        nextZ += this.wheelVz * span;
        this.wheelVx *= decay; this.wheelVz *= decay;
        if (Math.hypot(this.wheelVx, this.wheelVz) < 4) { this.wheelVx = 0; this.wheelVz = 0; }
      }
      const res = resolveWalkPosition(nextX, nextZ, this.radius, this.bounds, this.obstacles);
      if (res.blockedX || res.x !== nextX) { this.vx = 0; this.wheelVx = 0; }
      if (res.blockedZ || res.z !== nextZ) { this.vz = 0; this.wheelVz = 0; }
      this.x = res.x;
      this.z = res.z;
      return this;
    },

    state() {
      return {
        x: this.x, z: this.z, y: this.eye, eyeHeight: this.eye,
        yaw: this.yaw, pitch: this.pitch, fov: this.fov, fovTarget: this.fovTarget,
        pitchLimitDeg: WALK_PITCH_LIMIT_DEG,
        crouching: this.crouching, eyeStand: this.eyeStand, eyeTarget: this.eyeTarget,
        vx: this.vx, vz: this.vz, wheelVx: this.wheelVx, wheelVz: this.wheelVz
      };
    }
  };
  return w;
}
