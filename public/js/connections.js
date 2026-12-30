import * as store from './store.js';
import * as scene from './scene.js';
import * as THREE from 'three';
const $ = store.$;

// S283: grupowanie i laczenie stykajacych sie plyt (laczniki) przeniesione 1:1 z public/app.js.
export function createConnections(ctx) {
  const afterStateChange = ctx.afterStateChange;
  function groupSelected() {
    const ids = (store.multiSelect || []).filter((id) => store.getEl(id));
    if (ids.length < 2) { alert('Zaznacz co najmniej 2 elementy (Ctrl+klik), aby je zgrupować.'); return; }
    store.pushUndo();
    const gid = store.newId('g');
    ids.forEach((id) => {
      const el = store.getEl(id);
      const oldGid = el.groupId;
      el.groupId = gid;
      if (oldGid) {
        const og = store.state.groups.find((g) => g.id === oldGid);
        if (og) {
          og.memberIds = og.memberIds.filter((mid) => mid !== id);
          if (og.memberIds.length < 2) store.state.groups = store.state.groups.filter((g) => g.id !== oldGid);
        }
      }
    });
    store.state.groups.push({ id: gid, name: 'Grupa ' + (store.state.groups.length + 1), memberIds: ids.slice() });
    store.setMultiSelect(ids.slice());
    store.setSelectedId(ids[ids.length - 1]);
    afterStateChange();
  }

  // Połączenie sąsiadujących płyt: otwiera okno wyboru typu i liczby łączników.
  function connectSelected() {
    const ids = (store.multiSelect || []).filter((id) => {
      const el = store.getEl(id);
      return el && el.type === 'panel';
    });
    if (ids.length < 2) { alert('Zaznacz co najmniej 2 płyty (Ctrl+klik), aby je połączyć.'); return; }
    let pairs = 0;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (touching(ids[i], ids[j])) pairs++;
    const info = $('connect-info');
    if (info) info.textContent = pairs
      ? ('Zaznaczono ' + ids.length + ' płyt, wykryto ' + pairs + ' styków (par płyt do połączenia).')
      : ('Zaznaczono ' + ids.length + ' płyt, ale NIE wykryto stykających się płyt — płyty zostaną tylko zgrupowane (bez łączników).');
    $('overlay-connect').classList.remove('hidden');
  }

  function doConnect() {
    $('overlay-connect').classList.add('hidden');
    const ids = (store.multiSelect || []).filter((id) => {
      const el = store.getEl(id);
      return el && el.type === 'panel';
    });
    if (ids.length < 2) return;
    const type = ($('connect-type') && $('connect-type').value) || 'confirmat';
    const n = Math.max(1, Math.round(Number(($('connect-points') && $('connect-points').value) || 1)));
    const conns = [];
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const cv = (type === 'eccentric' && $('add-ecc-variant')) ? $('add-ecc-variant').value : null;
        conns.push.apply(conns, connectionsBetween(ids[i], ids[j], type, n, cv));
      }
    }
    store.pushUndo();
    const gid = store.newId('g');
    ids.forEach((id) => {
      const el = store.getEl(id);
      const oldGid = el.groupId;
      el.groupId = gid;
      if (oldGid) {
        const og = store.state.groups.find((g) => g.id === oldGid);
        if (og) {
          og.memberIds = og.memberIds.filter((mid) => mid !== id);
          if (og.memberIds.length < 2) store.state.groups = store.state.groups.filter((g) => g.id !== oldGid);
        }
      }
    });
    const members = ids.slice();
    conns.forEach((c) => { c.groupId = gid; members.push(c.id); store.state.elements.push(c); });
    store.state.groups.push({ id: gid, name: 'Zestaw ' + (store.state.groups.length + 1), memberIds: members });
    // S336: po „Połącz” czyścimy multi-selekcję (zostaje zaznaczony ostatni element),
    // żeby zmiana materiału nie zmieniała wcześniej zaznaczonych płyt.
    store.setMultiSelect([]);
    store.setSelectedId(ids[ids.length - 1]);
    afterStateChange();
  }

  // Czy obwiednie dwóch płyt stykają się (odległość <= tol na każdej osi).
  function touching(aId, bId) {
    const ga = scene.elementGroups.get(aId), gb = scene.elementGroups.get(bId);
    if (!ga || !gb) return false;
    const ba = new THREE.Box3().setFromObject(ga);
    const bb = new THREE.Box3().setFromObject(gb);
    const tol = 5;
    const gaps = [
      Math.max(ba.min.x, bb.min.x) - Math.min(ba.max.x, bb.max.x),
      Math.max(ba.min.y, bb.min.y) - Math.min(ba.max.y, bb.max.y),
      Math.max(ba.min.z, bb.min.z) - Math.min(ba.max.z, bb.max.z)
    ];
    return gaps.every((g) => g <= tol);
  }

  // Zwraca n łączników między dwiema stykającymi się płytami (rozłożonych wzdłuż linii styku).
  function connectionsBetween(aId, bId, type, n, variant) {
    const a = store.getEl(aId), b = store.getEl(bId);
    if (!a || !b) return [];
    const ga = scene.elementGroups.get(aId), gb = scene.elementGroups.get(bId);
    if (!ga || !gb) return [];
    const ba = new THREE.Box3().setFromObject(ga);
    const bb = new THREE.Box3().setFromObject(gb);
    const tol = 5;
    const gaps = ['x', 'y', 'z'].map((ax) => ({
      axis: ax,
      v: Math.max(ba.min[ax], bb.min[ax]) - Math.min(ba.max[ax], bb.max[ax]),
      min: Math.max(ba.min[ax], bb.min[ax]),
      max: Math.min(ba.max[ax], bb.max[ax])
    }));
    if (gaps.some((g) => g.v > tol)) return [];
    const joint = gaps.reduce((best, g) => (g.max - g.min) > (best.max - best.min) ? g : best, gaps[0]);
    const face = gaps.reduce((best, g) => (g.v > best.v ? g : best), gaps[0]);
    // Łeb konfirmatu / trzpień mimośrodu w stronę płyty cieńszej wzdłuż osi śruby (przewiercanej),
    // niezależnie od kolejności zaznaczania płyt.
    const ca = new THREE.Vector3(); ba.getCenter(ca);
    const cb = new THREE.Vector3(); bb.getCenter(cb);
    const axisVec = new THREE.Vector3(face.axis === 'x' ? 1 : 0, face.axis === 'y' ? 1 : 0, face.axis === 'z' ? 1 : 0);
    const aExt = ba.max[face.axis] - ba.min[face.axis];
    const bExt = bb.max[face.axis] - bb.min[face.axis];
    const towardA = aExt <= bExt;
    const delta = new THREE.Vector3().subVectors(towardA ? ca : cb, towardA ? cb : ca);
    const dir = axisVec.multiplyScalar(delta.dot(axisVec) >= 0 ? 1 : -1);
    const nPts = Math.max(1, Math.round(n || 1));
    const extent = joint.max - joint.min;
    // Łączniki bliżej końców (stały odsad), nie równo rozłożone — jak w prawdziwych meblach.
    const inset = Math.max(0, Math.min(60, extent / (nPts + 1)));
    const out = [];
    for (let k = 0; k < nPts; k++) {
      let t;
      if (nPts === 1 || extent < 1) t = 0.5;
      else t = (inset + k * (extent - 2 * inset) / (nPts - 1)) / extent;
      const p = {};
      gaps.forEach((g) => { p[g.axis] = (g.axis === joint.axis) ? (g.min + (g.max - g.min) * t) : ((g.min + g.max) / 2); });
      const c = store.newConnection(type, { x: p.x, y: p.y, z: p.z }, variant ? { variant } : undefined);
      c.panelIds = [aId, bId];
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
      c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
      out.push(c);
    }
    return out;
  }
  return { groupSelected, connectSelected, doConnect, touching, connectionsBetween };
}
