import * as THREE from 'three';

// S284: szkic pomieszczenia (tryb konstrukcji) — obrys, siatka 10 cm / 1 m, ściany działowe, otwory.
export function buildRoomSketch(room, planWalls, openings, windowDims) {
  const r = room || {};
  const w = r.width || 0, hh0 = r.height || 0, d = r.depth || 0;
  if (w <= 0 || d <= 0) return null;
  const h = hh0 > 0 ? hh0 : 2400;
  const g = new THREE.Group();
  // obrys bryły pomieszczenia (szkic — cienkie linie)
  const box = new THREE.BoxGeometry(w, h, d);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: 0x77828f, transparent: true, opacity: 0.7 }));
  edges.position.y = h / 2;
  g.add(edges);
  // siatka podłogi: 10 cm (minor) i 1 m (major)
  const minorPos = [], majorPos = [];
  const push = (arr, x1, z1, x2, z2) => arr.push(x1, 2, z1, x2, 2, z2);
  for (let x = -w / 2; x <= w / 2 + 0.5; x += 100) {
    const major = Math.abs((((x % 1000) + 1000) % 1000)) < 0.5;
    push(major ? majorPos : minorPos, x, -d / 2, x, d / 2);
  }
  for (let z = -d / 2; z <= d / 2 + 0.5; z += 100) {
    const major = Math.abs((((z % 1000) + 1000) % 1000)) < 0.5;
    push(major ? majorPos : minorPos, -w / 2, z, w / 2, z);
  }
  const mkLines = (arr, color, opacity) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  };
  g.add(mkLines(minorPos, 0x8a94a2, 0.22));
  g.add(mkLines(majorPos, 0xbac3cd, 0.6));
  // ściany działowe z planu (Parter / mieszkanie) — widoczne w szkicu trybu Konstrukcja
  const sketchWallMat = new THREE.MeshBasicMaterial({ color: 0xc6cdd6, transparent: true, opacity: 0.42, depthWrite: false });
  (planWalls || []).forEach((pw) => {
    const dx = pw.x2 - pw.x1, dz = pw.z2 - pw.z1;
    const len = Math.hypot(dx, dz);
    if (len < 1) return;
    const wallT = pw.t || 120;
    const wallHh = pw.h || h;
    const lintelY0 = pw.lintel ? Math.min(pw.y0 || 2050, wallHh - 10) : 0;
    const segH = Math.max(10, wallHh - lintelY0);
    const wm = new THREE.Mesh(new THREE.BoxGeometry(len, segH, wallT), sketchWallMat);
    wm.position.set((pw.x1 + pw.x2) / 2, lintelY0 + segH / 2, (pw.z1 + pw.z2) / 2);
    wm.rotation.y = -Math.atan2(dz, dx);
    g.add(wm);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(wm.geometry), new THREE.LineBasicMaterial({ color: 0x7c8794, transparent: true, opacity: 0.85 }));
    edge.position.copy(wm.position); edge.rotation.copy(wm.rotation);
    g.add(edge);
  });
  // otwory (okna/drzwi) — kolorowe znaczniki na krawędzi podłogi
  (openings || []).forEach((o) => {
    if (o.type === 'roof') return;
    const len = o.w || (o.type === 'garage' ? 2600 : (o.type === 'window' ? windowDims(o).w : 900));
    const c = ((o.pos || 0.5) - 0.5);
    const alongX = (o.wall === 'front' || o.wall === 'back');
    const col = o.type === 'window' ? 0x3f8fd0 : 0xb37333;
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 });
    const mesh = alongX ? new THREE.Mesh(new THREE.BoxGeometry(len, 24, 8), mat) : new THREE.Mesh(new THREE.BoxGeometry(8, 24, len), mat);
    if (alongX) mesh.position.set(c * w, 12, o.wall === 'front' ? d / 2 : -d / 2);
    else mesh.position.set(o.wall === 'left' ? -w / 2 : w / 2, 12, c * d);
    g.add(mesh);
  });
  return g;
}
