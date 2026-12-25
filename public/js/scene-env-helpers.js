import * as THREE from 'three';

// S297: teren/otoczenie za oknem ma sens tylko wtedy, gdy pomieszczenie ma okna
// (zwykle lub dachowe). Swiezy projekt (brak okien) nie pokazuje pola wokol pomieszczenia.
export function openingsSeeOutside(openings) {
  if (!Array.isArray(openings)) return false;
  return openings.some((o) => o && (o.type === 'window' || o.type === 'roof'));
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
