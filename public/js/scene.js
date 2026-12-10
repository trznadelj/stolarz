import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as store from './store.js';
import { materialFor } from './materials.js';

export let renderer, scene, camera, controls, raycaster, pointer;
let perspCam = null;
let orthoCam = null;
let activeView = 'persp';
export const elementGroups = new Map();
export const raycasterMeshes = [];
export const connectionMeshes = [];
export const panelMeshes = [];
export const handleMeshes = [];
export const doorPivots = new Map();

export function initThree() {
  renderer = new THREE.WebGLRenderer({ canvas: store.$('canvas'), antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x17181c);
  scene.fog = new THREE.Fog(0x17181c, 4000, 12000);

  perspCam = new THREE.PerspectiveCamera(50, 1, 0.1, 30000);
  perspCam.position.set(1400, 1200, 1600);
  orthoCam = new THREE.OrthographicCamera(-1500, 1500, 1500, -1500, -10000, 10000);
  camera = perspCam;

  const hemi = new THREE.HemisphereLight(0xffffff, 0x33333a, 0.9);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xffffff, 1.6);
  dir.position.set(1200, 2200, 1400);
  dir.castShadow = true;
  dir.shadow.mapSize.set(2048, 2048);
  dir.shadow.camera.left = -3000; dir.shadow.camera.right = 3000;
  dir.shadow.camera.top = 3000; dir.shadow.camera.bottom = -3000;
  dir.shadow.camera.far = 8000;
  scene.add(dir);

  updateGrid();
  initAxes();

  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 400, 0);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.55;
  controls.minDistance = 200;
  controls.maxDistance = 12000;
  controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };

  raycaster = new THREE.Raycaster();
  pointer = new THREE.Vector2();
  updateSize();
}

export function updateSize() {
  const w = store.$('viewport-wrap').clientWidth;
  const h = store.$('viewport-wrap').clientHeight;
  renderer.setSize(w, h, false);
  if (activeView === 'persp') {
    perspCam.aspect = w / h;
    perspCam.updateProjectionMatrix();
  } else {
    fitOrtho();
  }
}

let photoreal = false;
let pmrem = null;
let envTexture = null;

export function isPhotoreal() { return photoreal; }

export function getView() { return activeView; }

export function setView(mode) {
  activeView = mode || 'persp';
  const room = store.room || { width: 3000, height: 2500, depth: 4000 };
  const midY = (room.height || 2500) / 2;
  if (activeView === 'persp') {
    camera = perspCam;
    controls.object = camera;
    controls.enableRotate = true;
    controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    controls.maxPolarAngle = Math.PI * 0.55;
    controls.target.set(0, 400, 0);
    controls.update();
    updateSize();
    return;
  }
  camera = orthoCam;
  controls.object = camera;
  controls.enableRotate = false;
  controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  controls.maxPolarAngle = Math.PI;
  controls.target.set(0, midY, 0);
  fitOrtho();
  controls.update();
}

function fitOrtho() {
  const room = store.room || { width: 3000, height: 2500, depth: 4000 };
  const hh = room.height || 2500;
  const m = 250;
  let w, h, pos, up;
  if (activeView === 'top') {
    w = room.width / 2 + m; h = room.depth / 2 + m;
    pos = new THREE.Vector3(0, hh + 5000, 0); up = new THREE.Vector3(0, 0, -1);
  } else if (activeView === 'front') {
    w = room.width / 2 + m; h = hh / 2 + m;
    pos = new THREE.Vector3(0, hh / 2, room.depth / 2 + 5000); up = new THREE.Vector3(0, 1, 0);
  } else {
    w = room.depth / 2 + m; h = hh / 2 + m;
    pos = new THREE.Vector3(room.width / 2 + 5000, hh / 2, 0); up = new THREE.Vector3(0, 1, 0);
  }
  const vw = store.$('viewport-wrap').clientWidth || 1;
  const vh = store.$('viewport-wrap').clientHeight || 1;
  const aspect = vw / vh;
  if (w / h > aspect) h = w / aspect; else w = h * aspect;
  orthoCam.left = -w; orthoCam.right = w; orthoCam.top = h; orthoCam.bottom = -h;
  orthoCam.up.copy(up);
  orthoCam.position.copy(pos);
  orthoCam.lookAt(0, hh / 2, 0);
  orthoCam.updateProjectionMatrix();
}

export function setPhotoreal(v) {
  photoreal = !!v;
  if (photoreal) {
    if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
    if (!envTexture) envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    scene.background = new THREE.Color(0xf2f2f5);
    scene.fog = null;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    if (gridHelper) gridHelper.visible = false;
  } else {
    scene.environment = null;
    scene.background = new THREE.Color(0x17181c);
    scene.fog = new THREE.Fog(0x17181c, 4000, 12000);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1.0;
    if (gridHelper) gridHelper.visible = true;
  }
}

function connMaterial(color) {
  return new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false, depthTest: false, roughness: 0.5 });
}

function collisionMaterial() {
  return new THREE.MeshStandardMaterial({ color: 0xff3333, roughness: 0.4, metalness: 0.0, emissive: 0x2a0000 });
}

function addEdgeBands(mesh, el) {
  if (!el.edgeBanding) return;
  const md = store.materialDef(el.materialId);
  const faceColor = md ? md.color : '#e9e7e2';
  const bandMat = new THREE.MeshStandardMaterial({ color: faceColor, roughness: 0.6, metalness: 0.0 });
  const rawMat = new THREE.MeshStandardMaterial({ color: 0xff3333, roughness: 0.5, metalness: 0.0 });
  const w = el.width, h = el.height, t = el.thickness || el.depth || 18;
  const edges = [
    ['top', w, 1.2, t + 0.8, 0, h / 2, 0],
    ['bottom', w, 1.2, t + 0.8, 0, -h / 2, 0],
    ['left', 1.2, h, t + 0.8, -w / 2, 0, 0],
    ['right', 1.2, h, t + 0.8, w / 2, 0, 0]
  ];
  edges.forEach((e) => {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(e[1], e[2], e[3]), el.edgeBanding[e[0]] ? bandMat : rawMat);
    strip.position.set(e[4], e[5], e[6]);
    mesh.add(strip);
  });
}

export function elementGroup(el) {
  const g = new THREE.Group();
  if (el.type === 'confirmat') {
    const m = connMaterial(0xe0a33b);
    const dark = connMaterial(0x444444);
    // trzpień gwintowany: 34 mm robocze + ~8 mm gwintu EURO ≈ 42 mm
    const body = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 42, 14), m);
    body.rotation.x = Math.PI / 2;
    // pogrubiony początek (szyjka pod łbem)
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 5, 14), m);
    neck.rotation.x = Math.PI / 2;
    neck.position.z = 23.5;
    // łeb
    const head = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.5, 4, 14), m);
    head.rotation.x = Math.PI / 2;
    head.position.z = 28;
    // gniazdo inbus na wierzchu łba
    const inbus = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 1.2, 6), dark);
    inbus.rotation.x = Math.PI / 2;
    inbus.position.z = 30.5;
    g.add(body, neck, head, inbus);
  } else if (el.type === 'eccentric') {
    const wood = connMaterial(0xc9a06a);
    const metal = connMaterial(0x9aa0ad);
    const camMat = connMaterial(0x4f8cff);
    // tarcza mimośrodu: ø13 mm, obrócona o 90° (powierzchnia okrągła do widza, nie "na sztorc")
    const cam = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 8, 32), camMat);
    cam.position.z = -22.5; // tarcza na drugim końcu śruby
    // bez rotacji: oś Y — powierzchnia okrągła skierowana do góry (nie "na sztorc")
    const slot = new THREE.Mesh(new THREE.BoxGeometry(12, 1, 2), camMat);
    slot.position.y = 4.5;
    slot.position.z = -22.5;
    // trzpień (śruba): 45 mm całkowitej (34 mm robocze), wzdłuż Z (w płytę)
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 45, 12), metal);
    bolt.rotation.x = Math.PI / 2;
    // 2 bolce: 34 mm, wzdłuż Z, po bokach trzpienia (góra/dół)
    const dowel1 = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 34, 12), wood);
    dowel1.rotation.x = Math.PI / 2;
    dowel1.position.x = -13;
    const dowel2 = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 34, 12), wood);
    dowel2.rotation.x = Math.PI / 2;
    dowel2.position.x = 13;
    g.add(cam, slot, bolt, dowel1, dowel2);
  } else {
    const mat = (el.colliding || el.outOfRoom) ? collisionMaterial() : materialFor(el);
    if (el.type === 'door') {
      const hingeSign = el.hingeSide === 'right' ? 1 : -1;
      const pivot = new THREE.Group();
      const panel = new THREE.Mesh(new THREE.BoxGeometry(el.width, el.height, el.thickness), mat);
      panel.position.x = -hingeSign * (el.width / 2);
      panel.castShadow = true; panel.receiveShadow = true;
      addEdgeBands(panel, el);
      pivot.add(panel);
      if (el.hingeCount > 0) {
        const hm = new THREE.MeshStandardMaterial({ color: 0x9aa0ad, metalness: 0.8, roughness: 0.35 });
        for (let i = 0; i < el.hingeCount; i++) {
          const span = Math.max(1, el.hingeCount - 1);
          const hy = (el.height / 2) - 70 - i * ((el.height - 140) / span);
          const hinge = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 14, 16), hm);
          hinge.rotation.z = Math.PI / 2;
          hinge.position.set(hingeSign * (el.width / 2 - 4), hy, el.thickness / 2 + 2);
          panel.add(hinge);
        }
      }
      pivot.position.set(hingeSign * (el.width / 2), 0, 0);
      g.add(pivot);
      doorPivots.set(el.id, pivot);
    } else if (el.type === 'panel') {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(el.width, el.height, el.thickness), mat);
      panel.castShadow = true; panel.receiveShadow = true;
      addEdgeBands(panel, el);
      g.add(panel);
    } else if (el.type === 'drawer') {
      const pivot = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(el.width, el.height, el.depth), mat);
      body.castShadow = true; body.receiveShadow = true;
      pivot.add(body);
      const frontMat = materialFor(el);
      const front = new THREE.Mesh(new THREE.BoxGeometry(el.width, el.height, el.frontThickness || el.thickness || 18), frontMat);
      front.position.z = (el.depth || 300) / 2 - (el.frontThickness || 18) / 2 + (el.frontThickness || 18);
      pivot.add(front);
      g.add(pivot);
      doorPivots.set(el.id, pivot);
    } else if (el.type === 'frame') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(el.width, el.height, el.depth || 18), mat);
      box.castShadow = true; box.receiveShadow = true;
      g.add(box);
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(el.width || 100, el.height || 100, el.thickness || 18), mat);
      box.castShadow = true; box.receiveShadow = true;
      g.add(box);
    }
  }

  if (store.edgeHighlight && el.type !== 'confirmat' && el.type !== 'eccentric') {
    g.traverse((o) => {
      if (o.isMesh && o.geometry && o.geometry.type === 'BoxGeometry') {
        o.add(new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry), new THREE.LineBasicMaterial({ color: 0x111111, depthTest: false })));
      }
    });
  }
  g.traverse((o) => { if (o.isMesh) o.userData.elId = el.id; });
  g.position.set(el.transform.x, el.transform.y, el.transform.z);
  g.rotation.set(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0);
  g.userData.elId = el.id;
  return g;
}

export function elementAnchor(id) {
  const g = elementGroups.get(id);
  const el = store.getEl(id);
  if (!g || !el) return null;
  const b = new THREE.Box3().setFromObject(g);
  return {
    corner: { x: b.min.x, y: b.min.y, z: b.min.z },
    offset: { x: el.transform.x - b.min.x, y: el.transform.y - b.min.y, z: el.transform.z - b.min.z }
  };
}

export function updateHandles() {
  if (handlesGroup) { scene.remove(handlesGroup); handlesGroup = null; }
  handleMeshes.length = 0;
  const el = store.getEl(store.selectedId);
  if (!el || store.pickedGroup) return;
  if (['panel', 'door', 'drawer', 'frame'].indexOf(el.type) < 0) return;
  if ((el.transform.rx || 0) || (el.transform.ry || 0) || (el.transform.rz || 0)) return;
  const g = elementGroups.get(el.id);
  if (!g) return;
  const b = new THREE.Box3().setFromObject(g);
  handlesGroup = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x4f8cff, depthTest: false });
  const s = 12;
  const cs = [
    [b.min.x, b.min.y, b.min.z], [b.max.x, b.min.y, b.min.z],
    [b.min.x, b.max.y, b.min.z], [b.max.x, b.max.y, b.min.z],
    [b.min.x, b.min.y, b.max.z], [b.max.x, b.min.y, b.max.z],
    [b.min.x, b.max.y, b.max.z], [b.max.x, b.max.y, b.max.z]
  ];
  cs.forEach((c) => {
    const h = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), mat);
    h.position.set(c[0], c[1], c[2]);
    h.userData.isHandle = true;
    h.userData.handleEl = el.id;
    h.userData.corner = { x: c[0], y: c[1], z: c[2] };
    handlesGroup.add(h);
    handleMeshes.push(h);
  });
  scene.add(handlesGroup);
}

export function buildScene() {
  const renderAll = () => {
    elementGroups.forEach((g) => scene.remove(g));
    elementGroups.clear();
    raycasterMeshes.length = 0;
    connectionMeshes.length = 0;
    panelMeshes.length = 0;
    doorPivots.clear();
    store.state.elements.forEach((el) => {
      const g = elementGroup(el);
      elementGroups.set(el.id, g);
      scene.add(g);
      g.traverse((o) => {
        if (o.isMesh) {
          raycasterMeshes.push(o);
          if (el.type === 'confirmat' || el.type === 'eccentric') connectionMeshes.push(o);
          else panelMeshes.push(o);
        }
      });
    });
  };
  renderAll();
  if (detectCollisions()) renderAll();
  store.$('empty-hint').style.display = store.state.elements.length ? 'none' : 'flex';
}

function detectCollisions() {
  let changed = false;
  const solidTypes = ['panel', 'door', 'drawer', 'frame'];
  const solids = store.state.elements.filter((e) => solidTypes.indexOf(e.type) >= 0);
  const eps = 1;
  const colliding = new Set();
  const outOfRoom = new Set();
  const boxes = solids.map((e) => ({ id: e.id, box: new THREE.Box3().setFromObject(elementGroups.get(e.id)) }));
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i].box, b = boxes[j].box;
      const ox = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
      const oy = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
      const oz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
      if (ox > eps && oy > eps && oz > eps) { colliding.add(boxes[i].id); colliding.add(boxes[j].id); }
    }
  }
  const room = store.room;
  if (room && room.width > 0 && room.depth > 0) {
    const hw = room.width / 2, hd = room.depth / 2, hh = room.height > 0 ? room.height : 2400;
    boxes.forEach((b) => {
      if (b.box.min.x < -hw - eps || b.box.max.x > hw + eps ||
          b.box.min.z < -hd - eps || b.box.max.z > hd + eps ||
          b.box.min.y < -eps || b.box.max.y > hh + eps) {
        outOfRoom.add(b.id);
      }
    });
  }
  solids.forEach((e) => {
    const v = colliding.has(e.id);
    if (e.colliding !== v) { e.colliding = v; changed = true; }
    const o = outOfRoom.has(e.id);
    if (e.outOfRoom !== o) { e.outOfRoom = o; changed = true; }
  });
  return changed;
}

export function updateAnimations() {
  store.state.elements.forEach((el) => {
    const pivot = doorPivots.get(el.id);
    if (!pivot) return;
    if (el._open === undefined) el._open = el.open || 0;
    el._open += ((el.open || 0) - el._open) * 0.15;
    if (el.type === 'door') {
      const hingeSign = el.hingeSide === 'right' ? 1 : -1;
      pivot.rotation.y = hingeSign * el._open * (Math.PI * 110 / 180);
    } else if (el.type === 'drawer') {
      pivot.position.z = el._open * ((el.depth || 300) * 0.7);
    }
  });
}

let dimensionGroup = null;

let roomGroup = null;
let wallMeshes = [];

let handlesGroup = null;

let axesGroup = null;

let gridHelper = null;
let groundPlane = null;

function initAxes() {
  axesGroup = new THREE.Group();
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
  scene.add(axesGroup);
}

function updateAxes() {
  if (!axesGroup) return;
  const w = (store.room && store.room.width) || 3000;
  const d = (store.room && store.room.depth) || 4000;
  axesGroup.position.set(-w / 2, 0, -d / 2);
}

export function updateGrid() {
  if (gridHelper) { scene.remove(gridHelper); gridHelper = null; }
  const w = (store.room && store.room.width) || 3000;
  const d = (store.room && store.room.depth) || 4000;
  const size = Math.max(w, d, 1);
  const divs = Math.max(10, Math.round(size / 20));
  gridHelper = new THREE.GridHelper(size, divs, 0x3a3d47, 0x23252b);
  if (w !== d) gridHelper.scale.set(w / size, 1, d / size);
  scene.add(gridHelper);
  updateAxes();
}

function floorMaterial(w, d) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 512;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#b5824d';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 128) { ctx.fillStyle = 'rgba(0,0,0,0.10)'; ctx.fillRect(0, y, 512, 3); }
  for (let r = 0; r < 4; r++) {
    const off = (r % 2) * 180;
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    for (let x = off; x < 512; x += 360) ctx.fillRect(x, r * 128, 3, 128);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.06)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 120; i++) {
    const y = Math.random() * 512;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y + (Math.random() * 30 - 15));
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(1, Math.round(w / 600)), Math.max(1, Math.round(d / 600)));
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, metalness: 0.0 });
}

function wallMaterial() {
  return new THREE.MeshStandardMaterial({ color: 0xe9e3d6, roughness: 0.95, metalness: 0.0 });
}

export function updateRoom() {
  if (roomGroup) { scene.remove(roomGroup); roomGroup = null; }
  wallMeshes = [];
  if (!store.showRoom || !store.room) return;
  const w = store.room.width || 0, h = store.room.height || 0, d = store.room.depth || 0;
  if (w <= 0 || d <= 0) return;
  const hh = h > 0 ? h : 2400;
  roomGroup = new THREE.Group();
  roomGroup.position.set(0, 0, 0);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMaterial(w, d));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.5;
  floor.receiveShadow = true;
  floor.userData.isGround = true;
  roomGroup.add(floor);

  const wallMat = wallMaterial();
  const th = 20;
  const mkWall = (w2, h2, d2, x, y, z, nx, ny, nz) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w2, h2, d2), wallMat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    mesh.userData.wallNormal = { x: nx, y: ny, z: nz };
    roomGroup.add(mesh);
    wallMeshes.push(mesh);
  };
  mkWall(w, hh, th, 0, hh / 2, d / 2, 0, 0, 1);
  mkWall(w, hh, th, 0, hh / 2, -d / 2, 0, 0, -1);
  mkWall(th, hh, d, -w / 2, hh / 2, 0, -1, 0, 0);
  mkWall(th, hh, d, w / 2, hh / 2, 0, 1, 0, 0);
  mkWall(w, th, d, 0, hh, 0, 0, 1, 0);

  scene.add(roomGroup);
  updateRoomVisibility();
}

export function updateRoomVisibility() {
  const room = store.room;
  if (!room || !room.width) return;
  const hw = room.width / 2, hd = room.depth / 2, hh = room.height || 2400;
  const cam = camera.position;
  wallMeshes.forEach((m) => {
    const n = m.userData.wallNormal;
    if (!n) { m.visible = true; return; }
    let outside = false;
    if (n.z === 1) outside = cam.z > hd + 40;
    else if (n.z === -1) outside = cam.z < -hd - 40;
    else if (n.x === 1) outside = cam.x > hw + 40;
    else if (n.x === -1) outside = cam.x < -hw - 40;
    else if (n.y === 1) outside = cam.y > hh + 40;
    m.visible = !outside;
  });
}

export function updateDimensions() {
  if (dimensionGroup) { scene.remove(dimensionGroup); dimensionGroup = null; }
  if (!store.selectedId) return;
  const el = store.getEl(store.selectedId);
  if (!el) return;
  const ids = (el.groupId && store.pickedGroup) ? store.state.elements.filter((x) => x.groupId === el.groupId).map((x) => x.id) : [store.selectedId];
  let box = null;
  ids.forEach((id) => {
    const mel = store.getEl(id);
    if (!mel) return;
    if (['panel', 'door', 'drawer', 'frame'].indexOf(mel.type) < 0) return; // wymiar liczy tylko bryły mebla (bez okuć)
    const g = elementGroups.get(id);
    if (!g) return;
    let b;
    if (mel && mel.type === 'door') {
      b = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(mel.transform.x, mel.transform.y, mel.transform.z), new THREE.Vector3(mel.width, mel.height, mel.thickness));
    } else {
      b = new THREE.Box3().setFromObject(g);
    }
    box = box ? box.union(b) : b;
  });
  if (!box) return;
  dimensionGroup = buildDimensionGroup(box);
  scene.add(dimensionGroup);
}

function makeTextSprite(text, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = (typeof color === 'number') ? ('#' + color.toString(16).padStart(6, '0')) : color;
  ctx.font = 'bold 40px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }));
  sprite.scale.set(180, 45, 1);
  return sprite;
}

function dimensionLine(p1, p2, label, labelPos) {
  const g = new THREE.Group();
  const color = 0xff4444;
  const dir = new THREE.Vector3().subVectors(p2, p1).normalize();
  const len = p1.distanceTo(p2);
  const head = Math.min(40, len * 0.4);
  const bodyStart = p1.clone().addScaledVector(dir, head);
  const bodyEnd = p2.clone().addScaledVector(dir, -head);
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([bodyStart, bodyEnd]), new THREE.LineBasicMaterial({ color })));
  g.add(new THREE.ArrowHelper(dir.clone().negate(), p1.clone().addScaledVector(dir, head), head, color, head, head * 0.5));
  g.add(new THREE.ArrowHelper(dir, p2.clone().addScaledVector(dir, -head), head, color, head, head * 0.5));
  const sprite = makeTextSprite(label, color);
  sprite.position.copy(labelPos);
  g.add(sprite);
  return g;
}

function buildDimensionGroup(box) {
  const g = new THREE.Group();
  const min = box.min, max = box.max;
  const cx = (min.x + max.x) / 2, cy = (min.y + max.y) / 2, cz = (min.z + max.z) / 2;
  const off = 70;
  g.add(dimensionLine(new THREE.Vector3(min.x, min.y - off, cz), new THREE.Vector3(max.x, min.y - off, cz), Math.round(max.x - min.x) + ' mm', new THREE.Vector3(cx, min.y - off - 45, cz)));
  g.add(dimensionLine(new THREE.Vector3(max.x + off, min.y, cz), new THREE.Vector3(max.x + off, max.y, cz), Math.round(max.y - min.y) + ' mm', new THREE.Vector3(max.x + off + 55, cy, cz)));
  g.add(dimensionLine(new THREE.Vector3(min.x - off, cy, min.z), new THREE.Vector3(min.x - off, cy, max.z), Math.round(max.z - min.z) + ' mm', new THREE.Vector3(min.x - off - 55, cy, cz)));
  return g;
}

export function applyHighlight() {
  elementGroups.forEach((g) => {
    g.traverse((o) => { if (o.isMesh && o.material && o.material.emissive) o.material.emissive.setHex(0x000000); });
  });
  const ids = new Set(store.multiSelect || []);
  if (store.selectedId) ids.add(store.selectedId);
  ids.forEach((mid) => {
    const el = store.getEl(mid);
    if (!el) return;
    const strong = mid === store.selectedId;
    const targets = (el.groupId && store.pickedGroup) ? store.state.elements.filter((x) => x.groupId === el.groupId).map((x) => x.id) : [mid];
    targets.forEach((tid) => {
      const g = elementGroups.get(tid);
      if (g) g.traverse((o) => { if (o.isMesh && o.material && o.material.emissive) o.material.emissive.setHex(strong ? 0x3b82f6 : 0x2563eb); });
    });
  });
}

export function setSelected(id) {
  store.setSelectedId(id);
  applyHighlight();
  updateDimensions();
  updateHandles();
  store.hooks.refreshProps();
}
