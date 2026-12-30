import * as THREE from 'three';

// S297: teren/otoczenie za oknem ma sens tylko wtedy, gdy pomieszczenie ma okna
// (zwykle lub dachowe). Swiezy projekt (brak okien) nie pokazuje pola wokol pomieszczenia.
export function openingsSeeOutside(openings) {
  if (!Array.isArray(openings)) return false;
  return openings.some((o) => o && (o.type === 'window' || o.type === 'roof'));
}

// S383: niebo za oknem zamiast płaskiego #6B8197 — pionowy gradient (lazur → błękit → jasny horyzont → zieleń).
// Używane jako scene.background w ikonach/prezentacji (tekstura rozciągana na ekran).
let skyTexCache = null;
export function skyGradientTexture() {
  if (skyTexCache) return skyTexCache;
  if (typeof document === 'undefined' || !document.createElement) return new THREE.Color(0xaecde5);
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 256;
  const ctx = cv.getContext ? cv.getContext('2d') : null;
  if (!ctx) return new THREE.Color(0xaecde5);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#7fb2e2');
  g.addColorStop(0.38, '#a9cdec');
  g.addColorStop(0.62, '#d9e8f2');
  g.addColorStop(0.74, '#eef0e2');
  g.addColorStop(0.86, '#cfdcc0');
  g.addColorStop(1.0, '#aebf9a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 256);
  // delikatne chmury (poziome smugi) — niebo żyje, nie jest jednolitą plamą
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (const c of [[70, 14, 44], [96, 9, 54], [54, 7, 30]]) { ctx.beginPath(); ctx.ellipse(32, c[0], c[2] * 0.5, c[1] * 0.5, 0, 0, Math.PI * 2); ctx.fill(); }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  skyTexCache = tex;
  return tex;
}

// S284: proceduralne studio (softboxy) — środowisko PMREM dla trybu Foto/ikon.
export function buildStudioEnv(scale) {
  const k = (typeof scale === 'number') ? scale : 1;
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x9fc4e0).multiplyScalar(k);
  const add = (color, w, h, x, y, z, intensity) => {
    const c = new THREE.Color(color).multiplyScalar((intensity || 1) * k);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  add(0xffffff, 7, 5, 0, 9, 0, 1.5);      // softbox z góry
  add(0xffe8cc, 5, 5, -8, 3, 2, 1.2);      // ciepłe boczne
  add(0xdfe8ff, 5, 5, 8, 3, -2, 1.1);      // chłodne boczne
  add(0xffffff, 6, 4, 0, 2.5, 8, 1.0);     // front
  add(0xf0ede6, 9, 9, 0, -4, 0, 0.45);     // podłoga (odbicie od dołu)
  add(0xf6f4ef, 9, 6, 0, 3, -7, 0.7);      // ściana tylna
  return s;
}
