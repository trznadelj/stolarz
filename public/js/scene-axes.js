import * as THREE from 'three';

// S284: osie XYZ i siatka podłogi (konstrukcja) — wycięte z scene.js.
export function makeAxesGroup(makeTextSprite) {
  const axesGroup = new THREE.Group();
  const L = 300;
  const mkArrow = (dir, color) => {
    const a = new THREE.ArrowHelper(new THREE.Vector3(dir[0], dir[1], dir[2]).normalize(), new THREE.Vector3(0, 0, 0), L, color, 32, 16);
    a.renderOrder = 999;
    a.traverse((o) => { if ((o.isLine || o.isMesh) && o.material) { o.material.depthTest = false; o.material.depthWrite = false; } });
    axesGroup.add(a);
  };
  mkArrow([1, 0, 0], 0xff5555);
  mkArrow([0, 1, 0], 0x55cc55);
  mkArrow([0, 0, 1], 0x5588ff);
  const lbl = (txt, color, x, y, z) => {
    const s = makeTextSprite(txt, color);
    s.position.set(x, y, z);
    s.scale.set(130, 33, 1);
    axesGroup.add(s);
  };
  lbl('X', 0xff5555, L + 55, 0, 0);
  lbl('Y', 0x55cc55, 0, L + 55, 0);
  lbl('Z', 0x5588ff, 0, 0, L + 55);
  return axesGroup;
}

export function positionAxesGroup(axesGroup, room) {
  if (!axesGroup) return;
  const w = (room && room.width) || 3000;
  const d = (room && room.depth) || 4000;
  axesGroup.position.set(-w / 2, 0, -d / 2);
}

export function makeGridHelper(room) {
  const w = (room && room.width) || 3000;
  const d = (room && room.depth) || 4000;
  const size = Math.max(w, d, 1);
  const divs = Math.max(10, Math.round(size / 20));
  const gridHelper = new THREE.GridHelper(size, divs, 0x3a3d47, 0x23252b);
  if (w !== d) gridHelper.scale.set(w / size, 1, d / size);
  return gridHelper;
}
