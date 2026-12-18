import * as THREE from 'three';
import * as store from './store.js';
import { elementGroups } from './scene.js';
import { t } from './i18n.js';
import { slidingSystemById } from './sliding-systems.js';
import { drawerSystemFor } from './drawer-systems.js';

function box(id) {
  const g = elementGroups.get(id);
  if (!g) return null;
  g.updateMatrixWorld(true);
  const b = new THREE.Box3();
  const tmp = new THREE.Box3();
  g.traverse((o) => {
    if (!o.isMesh || o.userData.isHardware || o.userData.isEdgeBand || o.userData.noCollide) return; // pomijamy zawiasy/okleinę i nakładki frontów (jak w detekcji kolizji)
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    b.union(tmp);
  });
  return b.isEmpty() ? null : b;
}

export function runDRC() {
  const issues = [];
  const solidTypes = ['panel', 'door', 'drawer', 'frame'];
  const solids = store.state.elements.filter((e) => solidTypes.indexOf(e.type) >= 0);
  const eps = 1;

  const boxes = solids.map((e) => ({ el: e, b: box(e.id) })).filter((x) => x.b);

  // 0) Drzwi przesuwne: limit szerokości i masy skrzydła wg systemu (Sevroll / Leroy Merlin)
  store.state.elements.forEach((el) => {
    if (el.type !== 'door' || el.doorType !== 'sliding') return;
    const sys = slidingSystemById(el.slideSystem);
    const wKg = Math.round((el.width * el.height / 1e6) * ((el.thickness || 18) / 1000) * 720 * 10) / 10;
    if (el.width > (sys.maxLeafW || 1100) + 1 || wKg > (sys.maxWeightKg || 40) + 0.5) {
      issues.push({ kind: 'warning', elId: el.id, text: t('drc.slideLimit') + ': „' + el.name + '" (' + Math.round(el.width) + ' mm, ' + wKg + ' kg; ' + sys.name + ' max ' + sys.maxLeafW + ' mm / ' + sys.maxWeightKg + ' kg)' });
    }
  });

  // 0b) Szuflady: długość prowadnicy musi istnieć w wybranym systemie
  store.state.elements.forEach((el) => {
    if (el.type !== 'drawer') return;
    const sys = drawerSystemFor(el);
    const rl = Math.round(el.runnerLength || el.depth || 0);
    if (rl && sys && Array.isArray(sys.lengths) && sys.lengths.indexOf(rl) < 0) {
      issues.push({ kind: 'warning', elId: el.id, text: t('drc.runnerLen') + ': „' + el.name + '” (' + rl + ' mm; ' + sys.name + ': ' + sys.lengths.join('/') + ')' });
    }
  });

  // 1) Nakładanie się płytek
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.el.noCollide || b.el.noCollide) continue; // płyty ścięte/skośne (szafa pod skosem) — obwiednie AABB kłamią
      const ox = Math.min(a.b.max.x, b.b.max.x) - Math.max(a.b.min.x, b.b.min.x);
      const oy = Math.min(a.b.max.y, b.b.max.y) - Math.max(a.b.min.y, b.b.min.y);
      const oz = Math.min(a.b.max.z, b.b.max.z) - Math.max(a.b.min.z, b.b.min.z);
      if (ox > eps && oy > eps && oz > eps) {
        issues.push({ kind: 'error', elId: a.el.id, text: t('drc.overlap') + ': „' + a.el.name + '" × „' + b.el.name + '"' });
      }
    }
  }

  // 1b) Plecy z płyty (nie MDF) muszą być zamocowane konfirmatami / mimośrodami
  store.state.elements.filter((e) => e.backBoard && !e.noCollide).forEach((bp) => {
    const bb = box(bp.id);
    if (!bb) return;
    const ex = bb.clone().expandByScalar(35);
    const cnt = store.state.elements.filter((c) => (c.type === 'confirmat' || c.type === 'eccentric') && ex.containsPoint(new THREE.Vector3(c.transform.x || 0, c.transform.y || 0, c.transform.z || 0))).length;
    if (cnt < 2) issues.push({ kind: 'warning', elId: bp.id, text: t('drc.backNoFixes') + ': „' + bp.name + '”' });
  });

  // 1c) elementy wchodzące w ściany działowe (planWalls)
  if ((store.planWalls || []).length) {
    solids.forEach((el) => {
      const bb = box(el.id);
      if (bb && store.wallHit(bb, 10)) issues.push({ kind: 'error', elId: el.id, text: t('drc.inWall') + ': „' + el.name + '”' });
    });
  }

  // 1d) Drzwi wewnętrzne (osobne skrzydła): przy otwieraniu nie mogą wchodzić w meble
  boxes.filter((x) => x.el.type === 'door' && !x.el.groupId && x.el.doorType !== 'sliding' && x.el.doorType !== 'pullout').forEach(({ el: d }) => {
    const w = d.width || 0, h = d.height || 0;
    if (!w || !h) return;
    const sign = d.hingeSide === 'right' ? 1 : -1;
    const ry = d.transform.ry || 0;
    const cs = Math.cos(ry), sn = Math.sin(ry);
    const cy = d.transform.y || 0;
    const names = [];
    for (const deg of [15, 35, 55, 75, 95, 110]) {
      const th = deg * Math.PI / 180, cosT = Math.cos(th), sinT = Math.sin(th);
      for (const fr of [0.3, 0.6, 0.85, 1.0]) {
        const dist = w * fr;
        const lx = sign * (w / 2 - dist * cosT), lz = dist * sinT;
        const wx = (d.transform.x || 0) + lx * cs + lz * sn;
        const wz = (d.transform.z || 0) - lx * sn + lz * cs;
        for (const ob of boxes) {
          if (ob.el.id === d.id || ob.el.type === 'door') continue;
          const b = ob.b;
          if (wx < b.min.x - 15 || wx > b.max.x + 15 || wz < b.min.z - 15 || wz > b.max.z + 15) continue;
          if (Math.min(cy + h / 2, b.max.y) - Math.max(cy - h / 2, b.min.y) <= 40) continue;
          if (names.indexOf(ob.el.name) < 0) names.push(ob.el.name);
        }
      }
    }
    if (names.length) issues.push({ kind: 'warning', elId: d.id, text: t('drc.doorHits') + ': „' + d.name + '” × „' + names.join('”, „') + '”' });
  });

  // 2) Łączenia poza płytą
  const conns = store.state.elements.filter((e) => e.type === 'confirmat' || e.type === 'eccentric');
  conns.forEach((c) => {
    const cb = box(c.id);
    if (!cb) return;
    let inside = false;
    for (const s of boxes) { if (s.b.intersectsBox(cb)) { inside = true; break; } }
    if (!inside) issues.push({ kind: 'warning', elId: c.id, text: t('drc.floating') + ': „' + c.name + '"' });
  });

  // 2b) Łączniki (konfirmat/mimośród): otwór pod śrubę w płycie i kieszeń pod tarczę mimośrodu od wewnętrznej strony
  const panelsAll = store.state.elements.filter((e) => e.type === 'panel');
  const wpos = (el) => new THREE.Vector3(el.transform.x || 0, el.transform.y || 0, el.transform.z || 0);
  const wq = (el) => new THREE.Quaternion().setFromEuler(new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ'));
  const panelInfo = panelsAll.map((p) => ({ el: p, pos: wpos(p), q: wq(p), invQ: wq(p).invert() }));
  const groupCenters = new Map();
  panelInfo.forEach(({ el: p, pos }) => {
    if (!p.groupId) return;
    const gc = groupCenters.get(p.groupId) || new THREE.Vector3();
    gc.add(pos);
    groupCenters.set(p.groupId, gc);
  });
  groupCenters.forEach((gc, gid) => {
    const n = panelInfo.filter((x) => x.el.groupId === gid).length || 1;
    gc.multiplyScalar(1 / n);
  });
  const connectorCheck = (c) => {
    const Cpos = wpos(c), Cq = wq(c);
    const screw = new THREE.Vector3(0, 0, 1).applyQuaternion(Cq);
    const drill = c.type === 'confirmat' ? screw.clone().negate() : screw;
    const res = { bolt: false, cam: false, camOuter: false, camThin: false, glass: false, edge: 999 };
    const camWorld = new THREE.Vector3(0, 0, -6).applyQuaternion(Cq).add(Cpos);
    const camAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(Cq);
    panelInfo.forEach(({ el: p, pos: Ppos, q: Pq, invQ }) => {
      const w = p.width || 0, h = p.height || 0, t = p.thickness || 18;
      if (!w || !h) return;
      const cLocal = Cpos.clone().sub(Ppos).applyQuaternion(invQ);
      const dLocal = drill.clone().applyQuaternion(invQ).normalize();
      if (Math.abs(dLocal.z) > 0.75) {
        const faceS = Math.sign(cLocal.z || 1);
        const inward = dLocal.z * (-faceS); // wiercenie w głąb płyty od strony łącznika
        const nearFace = Math.abs(cLocal.x) <= w / 2 - 1 && Math.abs(cLocal.y) <= h / 2 - 1 && Math.abs(Math.abs(cLocal.z) - t / 2) <= 10;
        if (nearFace && (c.type !== 'eccentric' || inward > 0.75)) {
          res.bolt = true; // mimośród: otwór ślepy wystarczy
          res.edge = Math.min(res.edge, w / 2 - Math.abs(cLocal.x), h / 2 - Math.abs(cLocal.y));
          if (p.materialId === 'm-glass4' || p.materialId === 'm-mirror' || t < 8) res.glass = true;
        }
      } else if (Math.abs(dLocal.x) > 0.75) {
        const edgeSx = Math.sign(cLocal.x || 1);
        const distEdge = Math.abs(cLocal.x) - w / 2;
        const into = dLocal.x * (-edgeSx);
        if (into > 0.75 && distEdge >= -10 && distEdge <= t + 12 && Math.abs(cLocal.y) <= h / 2 - 1 && Math.abs(cLocal.z) <= t / 2 + 1) {
          res.bolt = true;
          res.edge = Math.min(res.edge, h / 2 - Math.abs(cLocal.y), t / 2 - Math.abs(cLocal.z));
          if (p.materialId === 'm-glass4' || p.materialId === 'm-mirror' || t < 8) res.glass = true;
        }
      } else if (Math.abs(dLocal.y) > 0.75) {
        const edgeSy = Math.sign(cLocal.y || 1);
        const distEdge = Math.abs(cLocal.y) - h / 2;
        const into = dLocal.y * (-edgeSy);
        if (into > 0.75 && distEdge >= -10 && distEdge <= t + 12 && Math.abs(cLocal.x) <= w / 2 - 1 && Math.abs(cLocal.z) <= t / 2 + 1) {
          res.bolt = true;
          res.edge = Math.min(res.edge, w / 2 - Math.abs(cLocal.x), t / 2 - Math.abs(cLocal.z));
          if (p.materialId === 'm-glass4' || p.materialId === 'm-mirror' || t < 8) res.glass = true;
        }
      }
      if (c.type === 'eccentric') {
        const camLocal = camWorld.clone().sub(Ppos).applyQuaternion(invQ);
        const camDir = camAxis.clone().applyQuaternion(invQ).normalize();
        if (Math.abs(camDir.z) > 0.75 && Math.abs(camLocal.z) <= t / 2 + 14 && Math.abs(camLocal.x) <= w / 2 + 2 && Math.abs(camLocal.y) <= h / 2 + 2) {
          res.cam = true;
          if (t < 15) res.camThin = true;
          if (p.materialId === 'm-glass4' || p.materialId === 'm-mirror' || t < 8) res.glass = true;
          const faceSign = Math.sign(camLocal.z) || 1;
          const faceN = new THREE.Vector3(0, 0, faceSign).applyQuaternion(Pq);
          const gid = p.groupId;
          if (gid && groupCenters.has(gid)) {
            const toCenter = groupCenters.get(gid).clone().sub(Ppos);
            if (faceN.dot(toCenter) < 0) res.camOuter = true; // ścianka kieszeni skierowana na zewnątrz zestawu
          }
        }
      }
    });
    return res;
  };
  conns.forEach((c) => {
    const rep = connectorCheck(c);
    if (!rep.bolt) issues.push({ kind: 'warning', elId: c.id, text: t('drc.connNoHole') + ': „' + c.name + '”' });
    if (c.type === 'eccentric' && !rep.cam) issues.push({ kind: 'error', elId: c.id, text: t('drc.eccNoCam') + ': „' + c.name + '”' });
    if (c.type === 'eccentric' && rep.cam && rep.camOuter) issues.push({ kind: 'error', elId: c.id, text: t('drc.eccCamOuter') + ': „' + c.name + '”' });
    if (rep.glass) issues.push({ kind: 'error', elId: c.id, text: t('drc.connGlass') + ': „' + c.name + '”' });
    if (rep.camThin) issues.push({ kind: 'warning', elId: c.id, text: t('drc.camThinPanel') + ': „' + c.name + '”' });
    if (rep.bolt && rep.edge < 6) issues.push({ kind: 'warning', elId: c.id, text: t('drc.connNearEdge') + ': „' + c.name + '” (' + Math.round(rep.edge) + ' mm)' });
  });
  // 2c) Zdublowane łączniki (dwa w tym samym miejscu)
  for (let i = 0; i < conns.length; i++) {
    for (let j = i + 1; j < conns.length; j++) {
      const a = conns[i], b = conns[j];
      const dx = (a.transform.x || 0) - (b.transform.x || 0), dy = (a.transform.y || 0) - (b.transform.y || 0), dz = (a.transform.z || 0) - (b.transform.z || 0);
      if (Math.hypot(dx, dy, dz) < 12) issues.push({ kind: 'warning', elId: a.id, text: t('drc.connDuplicate') + ': „' + a.name + '”' });
    }
  }

  // 3) Małe szczeliny między płytami (prawie styk, ale nie dotyka)
  const gapMin = 0.1, gapMax = 3;
  const isCountertop = (e) => {
    const g = store.getGroup(e.groupId);
    const k = g && g.assembly && g.assembly.kind;
    return k === 'blat'; // blat kładziony na korpusie ma celowy 1 mm luzu montażowego
  };
  const isMoving = (e) => e.type === 'drawer' || (e.type === 'door' && e.doorType === 'sliding') || isCountertop(e);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (isMoving(a.el) || isMoving(b.el)) continue; // szuflady/drzwi przesuwne mają luz roboczy
      const g = [
        Math.max(a.b.min.x, b.b.min.x) - Math.min(a.b.max.x, b.b.max.x),
        Math.max(a.b.min.y, b.b.min.y) - Math.min(a.b.max.y, b.b.max.y),
        Math.max(a.b.min.z, b.b.min.z) - Math.min(a.b.max.z, b.b.max.z)
      ];
      const overlapCount = g.filter((v) => v < -eps).length;
      const gapCount = g.filter((v) => v >= gapMin && v <= gapMax).length;
      if (overlapCount >= 2 && gapCount >= 1) {
        issues.push({ kind: 'warning', elId: a.el.id, text: t('drc.gap') + ': „' + a.el.name + '" ↔ „' + b.el.name + '"' });
      }
    }
  }

  // 3b) Wąskie przejścia między meblami (ergonomia) — luka 20..600 mm między dwoma meblami
  const gBoxes = [];
  (store.state.groups || []).forEach((g) => {
    const b = new THREE.Box3();
    let any = false;
    store.state.elements.forEach((e) => {
      if (e.groupId !== g.id) return;
      if (['panel', 'door', 'drawer', 'frame'].indexOf(e.type) < 0) return;
      const bx = box(e.id);
      if (bx) { b.union(bx); any = true; }
    });
    if (!any || b.isEmpty()) return;
    const gw = b.max.x - b.min.x, gd = b.max.z - b.min.z, gh = b.max.y - b.min.y;
    if (gw < 500 && gd < 500) return; // małe sprzęty (krzesła, lampki) pomijamy
    if (gh < 500) return;
    gBoxes.push({ g, b });
  });
  for (let i = 0; i < gBoxes.length; i++) {
    for (let j = i + 1; j < gBoxes.length; j++) {
      const a = gBoxes[i].b, b = gBoxes[j].b;
      const ovx = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
      const ovz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
      let gap = null;
      if (ovz > 300) {
        const gx = Math.max(a.min.x, b.min.x) - Math.min(a.max.x, b.max.x);
        if (gx >= 20 && gx < 600) gap = gx;
      }
      if (gap == null && ovx > 300) {
        const gz = Math.max(a.min.z, b.min.z) - Math.min(a.max.z, b.max.z);
        if (gz >= 20 && gz < 600) gap = gz;
      }
      if (gap != null) {
        const nm = (x) => (x.g.name || (x.g.assembly && x.g.assembly.kind) || 'meble');
        issues.push({ kind: 'warning', groupId: gBoxes[i].g.id, text: t('drc.passage') + ': „' + nm(gBoxes[i]) + '” ↔ „' + nm(gBoxes[j]) + '” (' + Math.round(gap) + ' mm)' });
      }
    }
  }

  // 4) Drzwi otwierające się w stronę ściany (front skierowany do ściany, brak miejsca na otwarcie)
  if (store.room && store.room.width > 0 && store.room.depth > 0) {
    const hw = store.room.width / 2, hd = store.room.depth / 2;
    const margin = 80;
    store.state.elements.forEach((el) => {
      if (el.type !== 'door' || el.doorType === 'sliding') return;
      if ((el.hingeCount || 0) <= 0) return; // drzwi pomieszczenia (nie meblowe)
      const e = new THREE.Euler(el.transform.rx || 0, el.transform.ry || 0, el.transform.rz || 0, 'XYZ');
      const front = new THREE.Vector3(0, 0, 1).applyEuler(e);
      const px = el.transform.x || 0, pz = el.transform.z || 0;
      const clearance = (el.width || 600) + margin;
      let toWall = false;
      if (front.z > 0.5 && (hd - pz) < clearance) toWall = true;
      else if (front.z < -0.5 && (pz + hd) < clearance) toWall = true;
      else if (front.x > 0.5 && (hw - px) < clearance) toWall = true;
      else if (front.x < -0.5 && (px + hw) < clearance) toWall = true;
      if (toWall) issues.push({ kind: 'warning', elId: el.id, text: t('drc.doorToWall') + ': „' + el.name + '"' });
    });
  }

  // 5) Pływające płyty (na wysokości, bez podparcia — spadłyby)
  boxes.forEach((x) => {
    const el = x.el;
    if (el.type !== 'panel') return;
    if (el.groupId) {
      const g = store.getGroup(el.groupId);
      if (g && g.assembly) return; // parametryczne zestawy są poprawne konstrukcyjnie
    }
    if (x.b.min.y <= eps + 1) return; // leży na podłodze
    let supported = false;
    for (const s of boxes) {
      if (s === x) continue;
      const topNear = Math.abs(s.b.max.y - x.b.min.y) <= 2;
      const ox = Math.min(x.b.max.x, s.b.max.x) - Math.max(x.b.min.x, s.b.min.x);
      const oz = Math.min(x.b.max.z, s.b.max.z) - Math.max(x.b.min.z, s.b.min.z);
      if (topNear && ox > eps && oz > eps) { supported = true; break; }
    }
    if (!supported) issues.push({ kind: 'warning', elId: el.id, text: t('drc.unsupported') + ': „' + el.name + '"' });
  });

  // 5b) Meble/dekoracje zasłaniające otwory (okna/drzwi) w ścianach pomieszczenia
  if (store.room && store.room.width > 0 && store.room.depth > 0 && (store.openings || []).length) {
    const rw = store.room.width, rd = store.room.depth;
    const allBoxes = [];
    store.state.elements.forEach((el) => {
      if (el.type === 'confirmat' || el.type === 'eccentric') return;
      if (el.type === 'door') return; // skrzydła drzwi należą do otworu
      if (el.type === 'appliance' && (el.appliance === 'roller' || el.appliance === 'blinds')) return; // rolety/żaluzje mają zasłaniać okna
      const b = box(el.id);
      if (b) allBoxes.push({ el, b });
    });
    const near = (d) => d >= -25 && d <= 600; // odległość od płaszczyzny ściany w stronę wnętrza
    store.openings.forEach((o) => {
      if (o.type === 'roof') return;
      const alongX = o.wall === 'front' || o.wall === 'back';
      const len = alongX ? rw : rd;
      const c = ((o.pos || 0.5) - 0.5) * len;
      const oLen = o.w || (o.type === 'garage' ? 2600 : (o.type === 'window' ? 1200 : 900));
      const c0 = c - oLen / 2, c1 = c + oLen / 2;
      const y0 = o.type === 'window' ? 1000 : 0;
      const y1 = o.type === 'window' ? 2200 : (o.type === 'garage' ? 2200 : 2000);
      allBoxes.forEach(({ el, b }) => {
        const u0 = alongX ? b.min.x : b.min.z;
        const u1 = alongX ? b.max.x : b.max.z;
        const ovU = Math.min(u1, c1) - Math.max(u0, c0);
        const ovY = Math.min(b.max.y, y1) - Math.max(b.min.y, y0);
        const minOvY = o.type === 'window' ? 300 : 100; // parapet/nad blatem nie zasłania okna
        if (ovU <= 10 || ovY <= minOvY) return;
        let dist;
        if (o.wall === 'front') dist = rd / 2 - b.min.z;
        else if (o.wall === 'back') dist = b.max.z + rd / 2;
        else if (o.wall === 'left') dist = b.min.x + rw / 2;
        else dist = rw / 2 - b.max.x;
        if (!near(dist)) return;
        const label = o.type === 'window' ? t('room.window') : (o.type === 'garage' ? t('room.garage') : t('room.door'));
        issues.push({ kind: 'warning', elId: el.id, text: t('drc.blocksOpening') + ': „' + el.name + '” — ' + label });
      });
    });
  }

  // 5c) Gniazdka / przełączniki (dekoracje elektryczne) nie mogą być na drzwiach ani oknach
  if (store.room && store.room.width > 0 && store.room.depth > 0 && (store.openings || []).length) {
    const rwE = store.room.width, rdE = store.room.depth;
    const elec = [];
    store.state.elements.forEach((el) => {
      if (el.type === 'appliance' && ['socket', 'socket2', 'switch', 'switch2'].indexOf(el.appliance) >= 0) {
        const b = box(el.id);
        if (b) elec.push({ el, b });
      }
    });
    const nearPlane = (d) => d >= -40 && d <= 90;
    store.openings.forEach((o) => {
      if (o.type === 'roof') return;
      const alongX = o.wall === 'front' || o.wall === 'back';
      const len = alongX ? rwE : rdE;
      const c = ((o.pos || 0.5) - 0.5) * len;
      const oLen = o.w || (o.type === 'garage' ? 2600 : (o.type === 'window' ? 1200 : 900));
      const c0 = c - oLen / 2, c1 = c + oLen / 2;
      const y0 = o.type === 'window' ? 1000 : 0;
      const y1 = o.type === 'window' ? 2200 : (o.type === 'garage' ? 2200 : 2000);
      const label = o.type === 'window' ? t('room.window') : (o.type === 'garage' ? t('room.garage') : t('room.door'));
      elec.forEach(({ el, b }) => {
        const u0 = alongX ? b.min.x : b.min.z, u1 = alongX ? b.max.x : b.max.z;
        if (Math.min(u1, c1) - Math.max(u0, c0) <= 8) return;
        if (Math.min(b.max.y, y1) - Math.max(b.min.y, y0) <= 30) return;
        let dist;
        if (o.wall === 'front') dist = rdE / 2 - b.min.z;
        else if (o.wall === 'back') dist = b.max.z + rdE / 2;
        else if (o.wall === 'left') dist = b.min.x + rwE / 2;
        else dist = rwE / 2 - b.max.x;
        if (!nearPlane(dist)) return;
        issues.push({ kind: 'warning', elId: el.id, text: t('drc.socketOnOpening') + ': „' + el.name + '” — ' + label });
      });
    });
  }

  // 6) Szerokie drzwi (długie ramię — ryzyko zwisania, zalecane 3 zawiasy)
  store.state.elements.forEach((el) => {
    if (el.type !== 'door' || el.doorType === 'sliding') return;
    const hc = el.hingeCount || 0;
    if (hc <= 0) return; // drzwi pomieszczenia (bez zawiasów meblowych)
    if ((el.width || 0) > 650 && hc < 3) issues.push({ kind: 'warning', elId: el.id, text: t('drc.doorWide') + ': „' + el.name + '" (' + Math.round(el.width) + ' mm)' });
  });

  // 7) Poza pomieszczeniem / poniżej podłogi (wszystkie elementy poza łącznikami i skrzydłami drzwi)
  const roomBoxes = [];
  store.state.elements.forEach((el) => {
    if (el.type === 'confirmat' || el.type === 'eccentric' || el.type === 'door') return;
    const b = box(el.id);
    if (b) roomBoxes.push({ el, b });
  });
  if (store.room && store.room.width > 0 && store.room.depth > 0) {
    const hw = store.room.width / 2, hd = store.room.depth / 2;
    roomBoxes.forEach(({ el, b }) => {
      const isSolid = ['panel', 'door', 'drawer', 'frame'].indexOf(el.type) >= 0;
      const tol = isSolid ? 15 : 120; // dywany/obrazy mogą lekko wchodzić w ścianę
      if (b.max.x > hw + tol || b.min.x < -hw - tol || b.max.z > hd + tol || b.min.z < -hd - tol) {
        issues.push({ kind: 'warning', elId: el.id, text: t('drc.outOfRoom') + ': „' + el.name + '”' });
      }
    });
  }
  roomBoxes.forEach(({ el, b }) => {
    if (b.min.y < -2) issues.push({ kind: 'warning', elId: el.id, text: t('drc.belowFloor') + ': „' + el.name + '”' });
  });

  // 8) Wysokie i wąskie meble — ryzyko wywrócenia (mocowanie do ściany)
  const wallHung = ['szafka-wiszaca', 'polka-wiszaca', 'lamele', 'witryna'];
  (store.state.groups || []).forEach((g) => {
    const kind = g.assembly && g.assembly.kind;
    if (wallHung.indexOf(kind) >= 0) return;
    const gb = new THREE.Box3();
    let any = false;
    store.state.elements.forEach((el) => {
      if (el.groupId !== g.id) return;
      if (['confirmat', 'eccentric', 'model', 'appliance', 'decor', 'decoration'].indexOf(el.type) >= 0) return;
      const b = box(el.id);
      if (b) { gb.union(b); any = true; }
    });
    if (!any || gb.isEmpty()) return;
    const gh = gb.max.y - gb.min.y, gd = Math.min(gb.max.z - gb.min.z, gb.max.x - gb.min.x);
    if (gh >= 1200 && gd > 0 && gd < gh * 0.45) {
      const nm = g.name || kind || 'meble';
      issues.push({ kind: 'warning', groupId: g.id, text: t('drc.tipOver') + ': „' + nm + '” (' + Math.round(gh) + ' mm)' });
    }
  });

  // 9) Zbyt szerokie półki (ugięcie) — > 900 mm
  panelsAll.forEach((el) => {
    if (!/półk|shelf/i.test(el.name || '')) return;
    if ((el.width || 0) <= 900) return;
    const g = store.getGroup(el.groupId);
    const gname = g ? ((g.assembly && g.assembly.kind) || g.name || '') : '';
    issues.push({ kind: 'warning', elId: el.id, text: t('drc.shelfSpan') + ': „' + el.name + '” (' + Math.round(el.width) + ' mm)' + (gname ? ' — ' + gname : '') });
  });

  // 10) Za mało zawiasów (wysokie skrzydła)
  store.state.elements.forEach((el) => {
    if (el.type !== 'door' || el.doorType === 'sliding') return;
    const hc = el.hingeCount || 0;
    if (hc <= 0) return; // drzwi pomieszczenia (bez zawiasów meblowych)
    const need = (el.height || 0) >= 1900 ? 4 : ((el.height || 0) >= 1100 ? 3 : 2);
    if (hc < need) issues.push({ kind: 'warning', elId: el.id, text: t('drc.hingesNeeded') + ': „' + el.name + '” (' + hc + '/' + need + ')' });
  });

  return issues;
}

// Automatyczne poprawki typowych usterek: liczba zawiasów, brakujące konfirmaty pleców.
export function autoFix() {
  let fixed = 0;
  store.state.elements.forEach((el) => {
    if (el.type === 'door' && el.doorType !== 'sliding' && (el.hingeCount || 0) > 0) {
      const need = (el.height || 0) >= 1900 ? 4 : ((el.height || 0) >= 1100 ? 3 : 2);
      if ((el.hingeCount || 0) < need) { el.hingeCount = need; fixed++; }
    }
  });
  store.state.elements.filter((e) => e.backBoard && !e.noCollide).forEach((bp) => {
    const bb = box(bp.id);
    if (!bb) return;
    const w = bp.width || 500, h = bp.height || 400;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(bp.transform.rx || 0, bp.transform.ry || 0, bp.transform.rz || 0, 'XYZ'));
    const inv = q.clone().invert();
    const ex = bb.clone().expandByScalar(35);
    const near = store.state.elements.filter((c) => (c.type === 'confirmat' || c.type === 'eccentric') && ex.containsPoint(new THREE.Vector3(c.transform.x || 0, c.transform.y || 0, c.transform.z || 0)));
    const sideCnt = { '-1': 0, '1': 0 };
    near.forEach((c) => {
      const rel = new THREE.Vector3((c.transform.x || 0) - (bp.transform.x || 0), (c.transform.y || 0) - (bp.transform.y || 0), (c.transform.z || 0) - (bp.transform.z || 0)).applyQuaternion(inv);
      if (Math.abs(rel.x) > w * 0.3) sideCnt[rel.x >= 0 ? '1' : '-1']++;
    });
    [-1, 1].forEach((sx) => {
      const missing = Math.max(0, 2 - sideCnt[String(sx)]);
      if (!missing) return;
      const ys = missing === 1 ? [0] : [-h / 6, h / 6]; // 1/3 i 2/3 wysokości
      for (let k = 0; k < missing; k++) {
        const lx = sx * Math.max(20, w / 2 - 28);
        const lv = new THREE.Vector3(lx, ys[k], 0).applyQuaternion(q);
        const pos = new THREE.Vector3((bp.transform.x || 0) + lv.x, (bp.transform.y || 0) + lv.y, (bp.transform.z || 0) + lv.z);
        const c = store.newConnection('confirmat', pos);
        c.transform.ry = (bp.transform.ry || 0) + (sx > 0 ? Math.PI / 2 : -Math.PI / 2);
        c.backFix = true;
        store.state.elements.push(c);
        fixed++;
      }
    });
  });
  return fixed;
}

export function drcHTML() {
  const issues = runDRC();
  if (!issues.length) return '<div class="drc-ok">✔ ' + t('drc.ok') + '</div>';
  return issues
    .map((i) => {
      const ref = i.elId ? (' data-el="' + i.elId + '"') : (i.groupId ? (' data-group="' + i.groupId + '"') : '');
      const cls = 'drc-' + i.kind + (ref ? ' drc-clickable' : '');
      return '<div class="' + cls + '"' + ref + ' title="' + (ref ? store.escapeHtml(t('drc.clickHint')) : '') + '">' + (i.kind === 'error' ? '●' : '○') + ' ' + store.escapeHtml(i.text) + '</div>';
    })
    .join('');
}
