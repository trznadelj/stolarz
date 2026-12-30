// S658/S683/S725: 3D stelaża metalowego stołu — pierścień spawany na płask + 4 nogi pod ramą (łączenia T):
// 2 belki długie na całość (W - 2·inset) + 2 krótkie na styk między nimi (D - 2·inset - 2·s), nogi legLen = frameHeight - s.
// Bez węzłów 3-elementowych, węzłówek, kostek 3D, śrub M6, stężeń i pająka. Blat (R6) renderuje scena jako panel tableTop.
import * as THREE from 'three';
import { metalFramePlan } from './metal-frame.js';

const FRAME_COLORS = {
  black: { color: 0x1c1c1f, metalness: 0.55, roughness: 0.38 },
  white: { color: 0xece8e0, metalness: 0.3, roughness: 0.36 },
  brass: { color: 0xc9a24a, metalness: 0.85, roughness: 0.28 }
};

function frameBox(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

export function buildMetalFrame3D(el) {
  const plan = metalFramePlan(el || {});
  const col = FRAME_COLORS[plan.color] || FRAME_COLORS.black;
  const metal = new THREE.MeshStandardMaterial({ color: col.color, metalness: col.metalness, roughness: col.roughness });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.9, roughness: 0.3 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x15161a, metalness: 0.05, roughness: 0.85 });
  const g = new THREE.Group();
  g.userData.metalFrame = true;
  g.userData.metalPlan = { variant: 'weld', color: plan.color, profile: plan.profile, profileLabel: plan.profileLabel, meters: plan.meters, kg: plan.kg, topScrews: plan.topScrews, legLen: plan.legLen, railLong: plan.railLong, railShort: plan.railShort, cuts: plan.cuts };
  const s = plan.size;
  const hx = plan.width / 2 - plan.inset - s / 2;
  const hz = plan.depth / 2 - plan.inset - s / 2;
  const yRail = plan.frameHeight - s / 2;
  // 4 nogi pod ramą (łączenie T): y 0..legLen, góra nogi dotyka spodu belki długiej
  const leg = (x, z) => {
    const m = frameBox(s, plan.legLen, s, metal, x, plan.legLen / 2, z);
    m.userData.metalProfile = 'leg'; m.userData.metalLen = plan.legLen;
    g.add(m);
    // stopka regulowana: gumowa podstawa + nakrętka + trzpień
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.36, s * 0.4, 10, 16), rubber);
    foot.position.set(x, 5, z); foot.castShadow = true; foot.userData.metalFoot = true; g.add(foot);
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.27, s * 0.27, 8, 6), steel);
    nut.position.set(x, 14, z); nut.castShadow = true; nut.userData.metalFootPart = 'nut'; g.add(nut);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.13, s * 0.13, 22, 10), steel);
    stem.position.set(x, 27, z); stem.castShadow = true; stem.userData.metalFootPart = 'stem'; g.add(stem);
    return m;
  };
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => leg(sx * hx, sz * hz));
  // pierścień ramy na płask: 2 belki długie (wzdłuż X, na całość) + 2 krótkie na styk (w poprzek Z między nimi)
  for (const sz of [-1, 1]) {
    const m = frameBox(plan.railLong, s, s, metal, 0, yRail, sz * hz);
    m.userData.metalProfile = 'railLong'; m.userData.metalLen = plan.railLong; g.add(m);
  }
  for (const sx of [-1, 1]) {
    const m = frameBox(s, s, plan.railShort, metal, sx * hx, yRail, 0);
    m.userData.metalProfile = 'railShort'; m.userData.metalLen = plan.railShort; g.add(m);
  }
  // wkręty blatu od spodu — przez belki długie (nie przez nogi/narożniki): 3 na belkę (6) dla >=1600, 2 na belkę (4) mniej
  const perRail = Math.round(plan.topScrews / 2);
  const railEnd = plan.railLong / 2;
  const xs = perRail >= 3
    ? [-(railEnd - 160), 0, railEnd - 160]
    : [-(railEnd - 160), railEnd - 160];
  for (const sz of [-1, 1]) for (const tx of xs) {
    const ts = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 18, 10), steel);
    ts.position.set(tx, yRail, sz * hz);
    ts.castShadow = true; ts.userData.metalTopScrew = true; ts.userData.metalRail = 'railLong'; g.add(ts);
  }
  return g;
}
