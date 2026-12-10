import * as store from './store.js';
import { setSelected } from './scene.js';
import { t as tr } from './i18n.js';

export function tplPanel(name, w, h, t, matId, x, y, z, rx, ry, rz, eb) {
  return { id: store.newId(), type: 'panel', name, width: w, height: h, thickness: t, materialId: matId, grain: 0, edgeBanding: eb ? { top: eb.top, bottom: eb.bottom, left: eb.left, right: eb.right } : { top: true, bottom: true, left: true, right: true }, transform: { x, y, z, rx: rx || 0, ry: ry || 0, rz: rz || 0 } };
}
export function tplDoor(name, w, h, t, matId, x, y, z, hinges, side) {
  return { id: store.newId(), type: 'door', name, width: w, height: h, thickness: t, materialId: matId, grain: 0, hingeCount: hinges, hingeSide: side, edgeBanding: { top: true, bottom: true, left: true, right: true }, transform: { x, y, z, rx: 0, ry: 0, rz: 0 } };
}

// Skrzynia bez drzwi i bez kolizji: boki pełne, tył/dno/wierzch między bokami.
export function boxCabinet(w, h, d, t, matId, backType, backMount, topOverlap) {
  const els = [];
  const innerW = w - 2 * t;
  const innerH = h - 2 * t;
  const topCovers = topOverlap === 'top';
  // W zależności od konstrukcji zmieniają się krawędzie widoczne, więc i okleina
  const ebSide = topCovers
    ? { top: false, bottom: false, left: true, right: false }
    : { top: true, bottom: true, left: true, right: false };
  const ebFlat = topCovers
    ? { top: true, bottom: true, left: true, right: true }
    : { top: true, bottom: true, left: false, right: false };
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const sideH = topCovers ? innerH : h;
  const flatW = topCovers ? w : innerW;
  els.push(tplPanel(tr('n.leftSide'), d, sideH, t, matId, -w / 2 + t / 2, 0, 0, 0, Math.PI / 2, 0, ebSide));
  els.push(tplPanel(tr('n.rightSide'), d, sideH, t, matId, w / 2 - t / 2, 0, 0, 0, Math.PI / 2, 0, ebSide));
  if (backType === 'mdf') {
    if (backMount === 'groove') {
      els.push(tplPanel(tr('n.backMDF'), innerW, innerH, 3, 'm-mdf3', 0, 0, -d / 2 + 12, 0, 0, 0, ebNone));
    } else {
      els.push(tplPanel(tr('n.backMDF'), w, h, 3, 'm-mdf3', 0, 0, -d / 2 - 1.5, 0, 0, 0, ebNone));
    }
  } else {
    els.push(tplPanel(tr('n.back'), innerW, innerH, t, matId, 0, 0, -d / 2 + t / 2, 0, 0, 0, ebAll));
  }
  els.push(tplPanel(tr('n.bottom'), flatW, d, t, matId, 0, -h / 2 + t / 2, 0, -Math.PI / 2, 0, 0, ebFlat));
  els.push(tplPanel(tr('n.top'), flatW, d, t, matId, 0, h / 2 - t / 2, 0, Math.PI / 2, 0, 0, ebFlat));
  return els;
}

function generateDoors(w, h, d, t, matId, doors, doorMount, doorOpenDir) {
  if (!doors) return [];
  const innerW = w - 2 * t, innerH = h - 2 * t;
  const external = doorMount === 'external';
  const z = external ? d / 2 + t / 2 : d / 2 - t / 2;
  const dw = external ? w - 6 : innerW - 6;
  const dh = external ? h - 6 : innerH - 6;
  const els = [];
  if (doors === 1) {
    const side = doorOpenDir === 'right' ? 'right' : 'left';
    els.push(tplDoor(tr('n.door'), dw, dh, t, matId, 0, 0, z, 2, side));
  } else if (doors >= 2) {
    const half = (dw - 12) / 2;
    els.push(tplDoor(tr('n.doorLeft'), half, dh, t, matId, -half / 2 - 3, 0, z, 2, 'left'));
    els.push(tplDoor(tr('n.doorRight'), half, dh, t, matId, half / 2 + 3, 0, z, 2, 'right'));
  }
  return els;
}

export function addFrameGroup() {
  store.pushUndo();
  const W = 500, H = 500, bar = 60, d = 18;
  const matId = store.state.materials[0] ? store.state.materials[0].id : null;
  const gid = store.newId('g');
  const x0 = (Math.random() * 400) - 200;
  const z0 = (Math.random() * 400) - 200;
  const y0 = H / 2;
  const eb = { top: true, bottom: true, left: true, right: true };
  function barPanel(name, w, h, x, y) {
    return { id: store.newId(), type: 'panel', name, width: w, height: h, thickness: d, materialId: matId, grain: 0, edgeBanding: Object.assign({}, eb), transform: { x, y, z: z0, rx: 0, ry: 0, rz: 0 }, groupId: gid };
  }
  const els = [
    barPanel(tr('n.leftSide'), bar, H, x0 - W / 2 + bar / 2, y0),
    barPanel(tr('n.rightSide'), bar, H, x0 + W / 2 - bar / 2, y0),
    barPanel(tr('n.beamTop'), W, bar, x0, y0 + H / 2 - bar / 2),
    barPanel(tr('n.beamBottom'), W, bar, x0, y0 - H / 2 + bar / 2)
  ];
  els.forEach((e) => store.state.elements.push(e));
  store.state.groups = store.state.groups || [];
  store.state.groups.push({ id: gid, name: tr('n.frame') + ' ' + (store.state.groups.length + 1), memberIds: els.map((e) => e.id) });
  store.state.hardware.push({ id: store.newId('h'), type: 'confirmat', count: 8 });
  store.hooks.afterStateChange();
  setSelected(els[0].id);
}

export const PARAM_DEFS = {
  szafka: { label: tr('tpl.cabinet'), params: { materialId: null, width: 600, height: 720, depth: 300, thickness: 18, shelfCount: 1, doors: 1, drawers: 0, connectionTop: 'eccentric', connectionBottom: 'confirmat', doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'sides' } },
  szafa: { label: tr('tpl.wardrobe'), params: { materialId: null, width: 1200, height: 2000, depth: 600, thickness: 18, shelfCount: 1, doors: 2, drawers: 0, connectionTop: 'confirmat', connectionBottom: 'confirmat', doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'sides' } },
  regal: { label: tr('tpl.shelf'), params: { materialId: null, width: 800, height: 1800, depth: 300, thickness: 18, shelfCount: 3, doors: 0, connectionTop: 'confirmat', connectionBottom: 'confirmat', doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'sides' } },
  komoda: { label: tr('tpl.chest'), params: { materialId: null, width: 1000, height: 800, depth: 420, thickness: 18, shelfCount: 0, doors: 0, drawers: 4, connectionTop: 'confirmat', connectionBottom: 'confirmat', doorMount: 'external', doorOpenDir: 'left', backType: 'board', backMount: 'rear', topOverlap: 'sides' } }
};

function makeCornerConnections(connTop, connBottom, w, h, d, t, topOverlap) {
  const conns = [];
  const zoff = d / 2 - 60;
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  corners.forEach((pair) => {
    const sx = pair[0], sy = pair[1];
    const type = sy > 0 ? connTop : connBottom;
    [-1, 1].forEach((sz) => {
      let c;
      if (topOverlap === 'top') {
        c = store.newConnection(type, { x: sx * (w / 2 - t / 2), y: sy * (h / 2 - 20), z: sz * zoff });
        c.transform.rx = sy > 0 ? -Math.PI / 2 : Math.PI / 2;
      } else {
        c = store.newConnection(type, { x: sx * (w / 2 - 20), y: sy * (h / 2 - t / 2), z: sz * zoff });
        c.transform.ry = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
      conns.push(c);
    });
  });
  return conns;
}

export function generateAssemblyPanels(kind, p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const els = boxCabinet(w, h, d, t, matId, p.backType, p.backMount, p.topOverlap);
  const innerW = w - 2 * t;
  const innerD = d - 2 * t;
  const shelfCount = p.shelfCount || 0;
  if (shelfCount > 0) {
    const usable = h - 2 * t;
    for (let i = 0; i < shelfCount; i++) {
      const y = -h / 2 + t + (i + 1) * (usable / (shelfCount + 1));
      els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, y, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: false, right: false }));
    }
  }
  const drawers = [];
  const drawerCount = p.drawers || 0;
  if (drawerCount > 0) {
    const gap = 3;
    const dw = innerW - 4;
    const dh = (h - 2 * t - (drawerCount - 1) * gap) / drawerCount;
    const dd = innerD - 4;
    for (let i = 0; i < drawerCount; i++) {
      const y = -h / 2 + t + dh / 2 + i * (dh + gap);
      drawers.push({ id: store.newId(), type: 'drawer', name: tr('n.drawer') + ' ' + (i + 1), width: dw, height: dh, depth: dd, frontThickness: t, materialId: matId, grain: 0, transform: { x: 0, y, z: d / 2 - dd / 2 - t, rx: 0, ry: 0, rz: 0 } });
    }
  }
  const doors = generateDoors(w, h, d, t, matId, p.doors || 0, p.doorMount || 'external', p.doorOpenDir || 'left');
  const conns = makeCornerConnections(p.connectionTop || 'confirmat', p.connectionBottom || 'confirmat', w, h, d, t, p.topOverlap);
  const all = els.concat(doors).concat(drawers).concat(conns);
  all.forEach((e) => { e.transform.y += h / 2; });
  const rot = p.rotation || 0;
  if (rot) {
    const rad = (rot * Math.PI) / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    all.forEach((e) => {
      const x = e.transform.x, z = e.transform.z;
      e.transform.x = x * cos - z * sin;
      e.transform.z = x * sin + z * cos;
      e.transform.ry = ((e.transform.ry || 0) + rad) % (Math.PI * 2);
    });
  }
  return all;
}

function elementHalfX(e) {
  const ry = Math.abs(((e.transform && e.transform.ry) || 0) % (Math.PI * 2));
  if (Math.abs(ry - Math.PI / 2) < 0.01 || Math.abs(ry - (3 * Math.PI) / 2) < 0.01) {
    return (e.thickness || 0) / 2;
  }
  return (e.width || 0) / 2;
}

function computeSpawnX() {
  let maxX = 0;
  store.state.elements.forEach((e) => {
    if (!e.transform) return;
    const x = (e.transform.x || 0) + Math.max(elementHalfX(e), 0);
    if (x > maxX) maxX = x;
  });
  return maxX;
}

export function applyTemplate(kind) {
  store.pushUndo();
  const def = PARAM_DEFS[kind];
  const params = Object.assign({}, def.params);
  const els = generateAssemblyPanels(kind, params);
  const gid = store.newId('g');
  const spawnX = computeSpawnX() + 150;
  els.forEach((e) => {
    e.groupId = gid;
    e.transform.x += spawnX;
  });
  if (!store.state.name || store.state.name === 'Nowy projekt') store.state.name = def.label;
  store.state.elements = store.state.elements.concat(els);
  store.state.groups.push({ id: gid, name: def.label, memberIds: els.map((e) => e.id), assembly: { kind, params, origin: { x: spawnX, y: 0, z: 0 } } });
  if (kind === 'szafka') {
    const ex = store.state.hardware.find((h) => h.type === 'suspension');
    if (ex) ex.count += 1;
    else store.state.hardware.push({ id: store.newId('h'), type: 'suspension', count: 1 });
  }
  store.setSelectedId(null);
  store.setMultiSelect([]);
  store.hooks.afterStateChange();
}

export function rotateAssembly(groupId) {
  const grp = store.getGroup(groupId);
  if (!grp || !grp.assembly) return;
  updateAssemblyParams(groupId, { rotation: ((grp.assembly.params.rotation || 0) + 90) % 360 });
}

export function rotateGroup(groupId, axis) {
  const members = store.state.elements.filter((e) => e.groupId === groupId);
  if (!members.length) return false;
  store.pushUndo();
  let cx = 0, cy = 0, cz = 0;
  members.forEach((m) => { cx += m.transform.x; cy += m.transform.y; cz += m.transform.z; });
  cx /= members.length; cy /= members.length; cz /= members.length;
  const rad = Math.PI / 2;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  members.forEach((m) => {
    const t = m.transform;
    if (axis === 'x') {
      const dy = t.y - cy, dz = t.z - cz;
      t.y = cy + dy * cos - dz * sin;
      t.z = cz + dy * sin + dz * cos;
      t.rx = ((t.rx || 0) + rad) % (Math.PI * 2);
    } else if (axis === 'z') {
      const dx = t.x - cx, dy = t.y - cy;
      t.x = cx + dx * cos - dy * sin;
      t.y = cy + dx * sin + dy * cos;
      t.rz = ((t.rz || 0) + rad) % (Math.PI * 2);
    } else {
      const dx = t.x - cx, dz = t.z - cz;
      t.x = cx + dx * cos - dz * sin;
      t.z = cz + dx * sin + dz * cos;
      t.ry = ((t.ry || 0) + rad) % (Math.PI * 2);
    }
  });
  store.hooks.afterStateChange();
  return true;
}

export function updateAssemblyParams(groupId, newParams) {
  const grp = store.getGroup(groupId);
  if (!grp || !grp.assembly) return;
  store.pushUndo();
  const kind = grp.assembly.kind;
  const params = Object.assign({}, grp.assembly.params, newParams);
  const origin = grp.assembly.origin || { x: 0, y: 0, z: 0 };
  const doorStates = store.state.elements.filter((e) => e.groupId === groupId && e.type === 'door').map((d) => d.open || 0);
  const drawerStates = store.state.elements.filter((e) => e.groupId === groupId && e.type === 'drawer').map((d) => d.open || 0);
  store.state.elements = store.state.elements.filter((e) => e.groupId !== groupId);
  const els = generateAssemblyPanels(kind, params);
  let di = 0;
  let ddi = 0;
  els.forEach((e) => {
    e.groupId = groupId;
    e.transform.x += origin.x;
    e.transform.y += origin.y;
    e.transform.z += origin.z;
    if (e.type === 'door' && di < doorStates.length) { const st = doorStates[di++]; e.open = st; e._open = st; }
    if (e.type === 'drawer' && ddi < drawerStates.length) { const st = drawerStates[ddi++]; e.open = st; e._open = st; }
  });
  store.state.elements = store.state.elements.concat(els);
  grp.memberIds = els.map((e) => e.id);
  grp.assembly.params = params;
  store.setSelectedId(els[0].id);
  store.setMultiSelect([]);
  store.hooks.afterStateChange();
}
