// S338: kreator „Szybka szafka z płyt” — z wymiarów zewnętrznych W/H/D/T generuje luźne płyty
// (boki, dół, góra, półki, plecy, drzwi, cokół) + automatyczne łączniki w narożnikach i plecach.
// Bryła jest zwykłą grupą edytowalnych płyt (bez assembly) — użytkownik może poprawiać każdą płytę.
import * as THREE from 'three';
import * as store from './store.js';
import { t as tr } from './i18n.js';
import { normalizeConnType, connectorSpec, DOWEL_SPEC } from './connectors.js';
import { tplPanel, tplDoor, connectionEuler, makeShelfEl } from './cabinet-core.js';
import { hingeCountForHeight } from './hinge.js';
import { handleEntryFor } from './handles.js';
import * as pricing from './pricing.js';

export const QUICK_CABINET_DEFAULTS = Object.freeze({
  width: 600, height: 720, depth: 500, thickness: 18,
  shelves: 1, doors: 2, openSide: 'left',
  back: 'board', connTop: 'eccentric', connBottom: 'eccentric', plinth: 0
});

export const HDF4_MATERIAL = Object.freeze({ id: 'm-hdf4', name: 'HDF 4 mm', thickness: 4, kind: 'plain', color: '#c9c1b2', price: 12, category: 'thin' });

function clampNum(v, def, min, max) {
  const n = Number(v);
  const x = Number.isFinite(n) ? n : def;
  return Math.round(Math.max(min, Math.min(max, x)) * 10) / 10;
}
function clampInt(v, def, min, max) {
  const n = Number(v);
  const x = Number.isFinite(n) ? Math.round(n) : def;
  return Math.max(min, Math.min(max, x));
}

// Normalizacja parametrów z formularza (stringi z inputów albo liczby).
export function normalizeQuickCabinet(input) {
  const src = input && typeof input === 'object' ? input : {};
  const d = QUICK_CABINET_DEFAULTS;
  const doorsRaw = src.doors != null ? Number(src.doors) : d.doors;
  const doors = doorsRaw === 1 ? 1 : (doorsRaw === 0 ? 0 : (doorsRaw === 2 ? 2 : d.doors));
  const back = ['none', 'board', 'hdf'].indexOf(src.back) >= 0 ? src.back : d.back;
  const openSide = src.openSide === 'right' ? 'right' : (src.openSide === 'left' ? 'left' : d.openSide);
  return {
    width: clampNum(src.width, d.width, 200, 3000),
    height: clampNum(src.height, d.height, 200, 3000),
    depth: clampNum(src.depth, d.depth, 200, 1200),
    thickness: clampNum(src.thickness, d.thickness, 12, 25),
    shelves: clampInt(src.shelves, d.shelves, 0, 10),
    doors,
    openSide,
    back,
    connTop: src.connTop != null ? normalizeConnType(src.connTop) : d.connTop,
    connBottom: src.connBottom != null ? normalizeConnType(src.connBottom) : d.connBottom,
    plinth: clampInt(src.plinth, d.plinth, 0, 300)
  };
}

// Układ i wymiary wszystkich elementów (mm). W/H to wymiary zewnętrzne korpusu (drzwi w świetle W i H, luz 2 mm).
export function quickCabinetLayout(input) {
  const p = normalizeQuickCabinet(input);
  const W = p.width, H = p.height, D = p.depth, T = p.thickness, plinth = p.plinth;
  const innerW = Math.max(10, W - 2 * T);
  const innerH = Math.max(10, H - plinth - 2 * T);
  const yBot = plinth + T;      // górna płaszczyzna dna (początek wnętrza)
  const yTop = H - T;           // dolna płaszczyzna wierzchu (koniec wnętrza)
  const innerD = Math.max(10, D - 2 * T);
  // Głębokość półki zależy od pleców: płyta T (tył = lico pleców), HDF 4 (wpuszczone 12 mm), brak (między bokami).
  const boardBack = p.back === 'board';
  const hdfBack = p.back === 'hdf';
  const shelfDepth = boardBack ? Math.max(10, D - T) : (hdfBack ? Math.max(10, D - 14) : innerD);
  const shelfZ = boardBack ? T / 2 : (hdfBack ? 7 : 0);
  const shelfYs = [];
  for (let i = 0; i < p.shelves; i++) shelfYs.push(store.round(yBot + ((i + 1) * innerH) / (p.shelves + 1), 1));
  // Drzwi nakładane na front korpusu: 2 mm luzu na stronę (między skrzydłami 2×2 = 4 mm).
  const gap = 2;
  const doorBottom = plinth + gap;
  const doorTop = H - gap;
  const doorH = Math.max(20, doorTop - doorBottom);
  const doorY = (doorBottom + doorTop) / 2;
  const doors = [];
  if (p.doors === 1) {
    doors.push({ x: 0, y: doorY, w: Math.max(40, W - 2 * gap), h: doorH, side: p.openSide === 'left' ? 'right' : 'left', name: tr('n.door') });
  } else if (p.doors === 2) {
    const dw = Math.max(40, (W - 4 * gap) / 2);
    doors.push({ x: -(dw / 2 + gap), y: doorY, w: dw, h: doorH, side: 'left', name: tr('n.doorLeft') });
    doors.push({ x: dw / 2 + gap, y: doorY, w: dw, h: doorH, side: 'right', name: tr('n.doorRight') });
  }
  const backZ = boardBack ? -D / 2 + T / 2 : (hdfBack ? -D / 2 + 12 : null);
  return {
    params: p, W, H, D, T, plinth, innerW, innerH, innerD, yBot, yTop, shelfDepth, shelfZ, shelfYs, doors,
    yBottomPanel: plinth + T / 2, yTopPanel: H - T / 2, yBackCenter: (plinth + H) / 2, backZ,
    doorZ: D / 2 + T / 2
  };
}

export function ensureHdf4Material() {
  if (!store.state || !Array.isArray(store.state.materials)) return;
  if (store.state.materials.some((m) => m && m.id === HDF4_MATERIAL.id)) return;
  store.state.materials.push(Object.assign({}, HDF4_MATERIAL));
}

function cornerConnections(lay, leftId, rightId, bottomId, topId) {
  const { W, H, D, T, plinth, params } = lay;
  const out = [];
  const zoff = Math.max(20, D / 2 - 60);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const type = sy > 0 ? params.connTop : params.connBottom;
      const flatId = sy > 0 ? topId : bottomId;
      const sideId = sx < 0 ? leftId : rightId;
      for (const sz of [-1, 1]) {
        const z = sz * zoff;
        let c;
        if (type === 'eccentric') {
          // S173/S338: jak makeCornerConnections dla topOverlap='sides' — płyta A = bok (lico wewnętrzne), płyta B = dno/wierzch (krawędź).
          c = store.newConnection(type, { x: sx * (W / 2 - T), y: sy > 0 ? lay.yTopPanel : lay.yBottomPanel, z });
          const e = connectionEuler(new THREE.Vector3(sx, 0, 0), new THREE.Vector3(0, -sy, 0));
          c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
        } else {
          // Konfirmat: leb przy zewnętrznej płaszczyźnie boku/dna (20 mm od krawędzi), jak w szablonach.
          c = store.newConnection(type, { x: sx * (W / 2 - 20), y: sy > 0 ? H - 20 : plinth + 20, z });
          c.transform.ry = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        }
        c.panelIds = [sideId, flatId];
        out.push(c);
      }
    }
  }
  return out;
}

function backConnections(lay, backId, leftId, rightId) {
  const { W, D, T, plinth, innerH } = lay;
  const out = [];
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      const by = plinth + T + ((k + 1) * innerH) / 3;
      const c = store.newConnection('confirmat', { x: sx * (W / 2 - 20), y: store.round(by, 1), z: -D / 2 + T / 2 });
      c.transform.ry = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      c.backFix = true;
      c.panelIds = [backId, sx < 0 ? leftId : rightId];
      out.push(c);
    }
  }
  return out;
}

// Buduje elementy szafki (bez dodawania do store): płyty, drzwi i łączniki. Zwraca też układ i listy id.
export function buildQuickCabinet(input, opts) {
  const o = opts || {};
  const lay = quickCabinetLayout(input);
  const { W, H, D, T, plinth, innerW, innerH } = lay;
  const p = lay.params;
  const matId = o.materialId || (store.state.materials[0] && store.state.materials[0].id) || null;
  const doorMat = o.doorMaterialId || matId;
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebSide = { top: true, bottom: true, left: true, right: false };
  const ebFlat = { top: true, bottom: true, left: false, right: false };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const elements = [];
  const panels = [];
  const doors = [];
  const connections = [];
  // Boki pełne H, obrócone o 90° (szerokość = głębokość D).
  const left = tplPanel(tr('n.leftSide'), D, H, T, matId, -W / 2 + T / 2, H / 2, 0, 0, Math.PI / 2, 0, ebSide);
  const right = tplPanel(tr('n.rightSide'), D, H, T, matId, W / 2 - T / 2, H / 2, 0, 0, Math.PI / 2, 0, ebSide);
  // Dno i wierzch między bokami (W − 2T).
  const bottom = tplPanel(tr('n.bottom'), innerW, D, T, matId, 0, lay.yBottomPanel, 0, -Math.PI / 2, 0, 0, ebFlat);
  const top = tplPanel(tr('n.top'), innerW, D, T, matId, 0, lay.yTopPanel, 0, Math.PI / 2, 0, 0, ebFlat);
  panels.push(left, right, bottom, top);
  // Plecy wpuszczone z tyłu: płyta T na konfirmaty albo HDF 4 w rowku.
  let back = null;
  if (p.back === 'board') {
    back = tplPanel(tr('n.back'), innerW, innerH, T, matId, 0, lay.yBackCenter, lay.backZ, 0, 0, 0, ebAll);
    back.backBoard = true;
    panels.push(back);
  } else if (p.back === 'hdf') {
    ensureHdf4Material();
    back = tplPanel(tr('n.backHDF'), innerW, innerH, 4, HDF4_MATERIAL.id, 0, lay.yBackCenter, lay.backZ, 0, 0, 0, ebNone);
    back.backGroove = true;
    panels.push(back);
  }
  // Półki między bokami (na bolcach podpółkowych — rozpoznawane po nazwie „Półka”).
  const shelves = [];
  lay.shelfYs.forEach((sy) => {
    const sh = makeShelfEl(0, sy, innerW, lay.shelfDepth, T, matId, lay.shelfZ);
    shelves.push(sh);
    panels.push(sh);
  });
  // Cokół (płyta między bokami przy froncie, cofnięta 10 mm).
  let plinthEl = null;
  if (plinth > 0) {
    plinthEl = tplPanel(tr('n.plinth'), innerW, plinth, T, matId, 0, plinth / 2, D / 2 - 10 - T / 2, 0, 0, 0, ebAll);
    panels.push(plinthEl);
  }
  // Drzwi nakładane na front.
  lay.doors.forEach((d) => {
    const hc = Math.max(hingeCountForHeight(d.h, d.w), d.w > 650 ? 3 : 0);
    const dr = tplDoor(d.name, store.round(d.w, 1), store.round(d.h, 1), T, doorMat, store.round(d.x, 1), store.round(d.y, 1), lay.doorZ, hc, d.side);
    doors.push(dr);
  });
  connections.push.apply(connections, cornerConnections(lay, left.id, right.id, bottom.id, top.id));
  if (back && p.back === 'board') connections.push.apply(connections, backConnections(lay, back.id, left.id, right.id));
  elements.push.apply(elements, panels.concat(doors, connections));
  return { elements, panels, doors, connections, shelves, layout: lay, groupName: tr('qc.group') };
}

// Pozycja X nowej szafki: obok istniejących brył (żeby nie nakładać się na meble), inaczej 0.
function spawnXFor(W) {
  let maxX = null;
  (store.state.elements || []).forEach((el) => {
    if (!el || ['panel', 'door', 'drawer', 'frame'].indexOf(el.type) < 0) return;
    const t = el.transform || {};
    const w = Number(el.width) || 0, h = Number(el.height) || 0;
    const th = Number(el.thickness != null ? el.thickness : (el.depth || el.frontThickness)) || 18;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx || 0, t.ry || 0, t.rz || 0, 'XYZ'));
    const m = new THREE.Matrix4().makeRotationFromQuaternion(q).elements;
    const ex = Math.abs(m[0]) * w / 2 + Math.abs(m[4]) * h / 2 + Math.abs(m[8]) * th / 2;
    const mx = (Number(t.x) || 0) + ex;
    if (maxX == null || mx > maxX) maxX = mx;
  });
  return maxX == null ? 0 : store.round(maxX + 100 + W / 2, 1);
}

// Dodaje szafkę do projektu jako grupę luźnych płyt, zaznacza całą bryłę i ustawia kamerę (fit).
export function addQuickCabinet(input, ctx) {
  const c = ctx || {};
  const built = buildQuickCabinet(input, { materialId: c.materialId, doorMaterialId: c.doorMaterialId });
  const lay = built.layout;
  const gid = store.newId('g');
  const spawnX = c.atX != null ? Number(c.atX) : spawnXFor(lay.W);
  const spawnZ = c.atZ != null ? Number(c.atZ) : 0;
  built.elements.forEach((e) => {
    e.groupId = gid;
    e.transform.x = store.round(e.transform.x + spawnX, 1);
    e.transform.z = store.round(e.transform.z + spawnZ, 1);
  });
  store.pushUndo(tr('qc.undo'));
  store.state.elements = store.state.elements.concat(built.elements);
  store.state.groups.push({ id: gid, name: built.groupName, memberIds: built.elements.map((e) => e.id) });
  store.setMultiSelect([]);
  store.setPickedGroup(true);
  store.setSelectedId(built.panels[0].id);
  if (typeof c.afterStateChange === 'function') c.afterStateChange();
  else if (store.hooks && typeof store.hooks.afterStateChange === 'function') store.hooks.afterStateChange();
  if (typeof c.setSelected === 'function') c.setSelected(built.panels[0].id);
  if (typeof c.frameElements === 'function') c.frameElements(built.elements.map((e) => e.id));
  if (typeof c.afterBuild === 'function') c.afterBuild({ gid, elements: built.elements, panels: built.panels }); // S470: pasek „Co dalej?” (Warsztat)
  return { gid, elements: built.elements, panels: built.panels, connections: built.connections, layout: lay, spawnX, spawnZ };
}

// S468: pełny BOM okuć dla podglądu kreatora (te same pozycje co w BOM po zbudowaniu: typy, rozmiary, ilości).
export function quickCabinetFittingRows(built) {
  const rows = [];
  const conns = (built && built.connections) || [];
  const cnt = (type) => conns.filter((c) => c && c.type === type).length;
  const nConf = cnt('confirmat');
  if (nConf) rows.push({ key: 'confirmat', qty: nConf, text: tr('qc.hw.confirmat').replace('{n}', String(nConf)) });
  const eccs = conns.filter((c) => c && c.type === 'eccentric');
  if (eccs.length) {
    const sp = connectorSpec(eccs[0]);
    const size = 'Ø' + sp.camDia + '×' + sp.boltLen;
    rows.push({ key: 'eccentric', qty: eccs.length, size, text: tr('qc.hw.eccentric').replace('{size}', size).replace('{n}', String(eccs.length)) });
  }
  const thr = conns.filter((c) => c && c.type === 'through');
  if (thr.length) {
    const sp = connectorSpec(thr[0]);
    const size = 'M' + sp.boltDia + '×' + sp.length;
    rows.push({ key: 'through', qty: thr.length, size, text: tr('qc.hw.through').replace('{size}', size).replace('{n}', String(thr.length)) });
  }
  const nDowel = eccs.length * ((DOWEL_SPEC && DOWEL_SPEC.count) || 2);
  if (nDowel) rows.push({ key: 'dowel', qty: nDowel, text: tr('qc.hw.dowel').replace('{n}', String(nDowel)) });
  const nShelfPin = ((built && built.shelves) || []).length * 4;
  if (nShelfPin) rows.push({ key: 'shelfPin', qty: nShelfPin, text: tr('qc.hw.shelfPin').replace('{n}', String(nShelfPin)) });
  const doors = (built && built.doors) || [];
  const hingeTotal = doors.reduce((sum, d) => sum + (d.hingeCount || 0), 0);
  if (hingeTotal > 0) {
    let hmName = tr('hw.hinge');
    try { const m = pricing.hingeModel(doors[0].hingeModel || 'blum-clip'); if (m && m.name) hmName = m.name; } catch (e) {}
    const counts = doors.map((d) => d.hingeCount || 0);
    const uniform = counts.length > 0 && counts.every((c) => c === counts[0]);
    let br = counts.join(' + ');
    if (uniform) br += ' — ' + tr('qc.hw.hingePerDoor').replace('{n}', String(counts[0]));
    rows.push({ key: 'hinge', qty: hingeTotal, text: tr('qc.hw.hinge').replace('{model}', hmName).replace('{n}', String(hingeTotal)).replace('{breakdown}', br) });
  }
  const hmap = new Map();
  doors.forEach((d) => {
    if (!d || d.handle === false) return;
    let hs = null;
    try { hs = handleEntryFor(d, (store.getEffectiveHandleMode ? store.getEffectiveHandleMode() : (store.state && store.state.handleMode))); } catch (e) { hs = null; }
    if (!hs || hs.type === 'none' || hs.id === 'none') return;
    const key = hs.id || hs.name;
    const cur = hmap.get(key) || { name: hs.name, count: 0 };
    cur.count += 1; hmap.set(key, cur);
  });
  hmap.forEach((h) => rows.push({ key: 'handle', qty: h.count, name: h.name, text: tr('qc.hw.handle').replace('{name}', h.name).replace('{n}', String(h.count)) }));
  return rows;
}

// Podgląd w dialogu: wymiary i liczba elementów (+ S468: pełny BOM okuć z typem/rozmiarem).
export function quickCabinetPreview(input) {
  const lay = quickCabinetLayout(input);
  const p = lay.params;
  const built = buildQuickCabinet(p);
  const connTxt = String(built.connections.length);
  const hinges = built.doors.reduce((s, d) => s + (d.hingeCount || 0), 0);
  const panelCount = built.panels.length;
  const main = tr('qc.prevMain')
    .replace('{w}', String(p.width)).replace('{h}', String(p.height)).replace('{d}', String(p.depth))
    .replace('{panels}', String(panelCount)).replace('{doors}', String(built.doors.length)).replace('{total}', String(panelCount + built.doors.length))
    .replace('{conn}', connTxt).replace('{hinges}', String(hinges));
  const parts = tr('qc.prevParts')
    .replace('{side}', p.height + ' × ' + p.depth)
    .replace('{flat}', lay.innerW + ' × ' + p.depth)
    .replace('{shelf}', p.shelves ? (p.shelves + ' × ' + lay.innerW + ' × ' + lay.shelfDepth) : '—')
    .replace('{door}', lay.doors.length ? (lay.doors.length + ' × ' + store.round(lay.doors[0].w, 1) + ' × ' + store.round(lay.doors[0].h, 1)) : '—')
    .replace('{plinth}', p.plinth > 0 ? (lay.innerW + ' × ' + p.plinth + ' × ' + p.thickness) : '—')
    .replace('{back}', p.back === 'none' ? '—' : (p.back === 'hdf' ? 'HDF 4 mm' : 'płyta T'));
  const fittings = quickCabinetFittingRows(built);
  const fittingsText = fittings.map((r) => r.text).join(' · ');
  const hwTitle = tr('qc.hw.listTitle');
  const note = tr('qc.prevNote');
  return { main, parts, fittings, fittingsText, hwTitle, note, layout: lay, panelCount, connectionCount: built.connections.length, hingeCount: hinges };
}

// Dialog „Szybka szafka z płyt” (#overlay-quick-cabinet) — w stylu dialogu nowej płyty.
export function openQuickCabinetDialog(ctx) {
  const c = ctx || {};
  const $ = store.$;
  const ov = $('overlay-quick-cabinet');
  const ids = ['qc-w', 'qc-h', 'qc-d', 'qc-t', 'qc-shelves', 'qc-doors', 'qc-open', 'qc-back', 'qc-conn-top', 'qc-conn-bottom', 'qc-plinth'];
  if (!ov || ids.some((id) => !$(id))) { addQuickCabinet(QUICK_CABINET_DEFAULTS, c); return null; }
  const d = QUICK_CABINET_DEFAULTS;
  $('qc-w').value = d.width; $('qc-h').value = d.height; $('qc-d').value = d.depth; $('qc-t').value = d.thickness;
  $('qc-shelves').value = d.shelves; $('qc-doors').value = String(d.doors); $('qc-open').value = d.openSide;
  $('qc-back').value = d.back; $('qc-conn-top').value = d.connTop; $('qc-conn-bottom').value = d.connBottom; $('qc-plinth').value = d.plinth;
  const read = () => ({
    width: $('qc-w').value, height: $('qc-h').value, depth: $('qc-d').value, thickness: $('qc-t').value,
    shelves: $('qc-shelves').value, doors: $('qc-doors').value, openSide: $('qc-open').value, back: $('qc-back').value,
    connTop: $('qc-conn-top').value, connBottom: $('qc-conn-bottom').value, plinth: $('qc-plinth').value
  });
  const preview = $('qc-preview');
  const drawPreview = () => {
    if (!preview) return;
    const pv = quickCabinetPreview(read());
    let h = '<div>' + store.escapeHtml(pv.main) + '</div><div class="hint">' + store.escapeHtml(pv.parts) + '</div>';
    if (pv.fittingsText) h += '<div class="hint qc-prev-fit" style="margin-top:4px"><b>' + store.escapeHtml(pv.hwTitle) + '</b> ' + store.escapeHtml(pv.fittingsText) + '</div>';
    if (pv.note) h += '<div class="hint">' + store.escapeHtml(pv.note) + '</div>';
    preview.innerHTML = h;
  };
  ids.forEach((id) => {
    const inp = $(id);
    inp.oninput = drawPreview;
    inp.onchange = drawPreview;
  });
  $('qc-doors').onchange = () => { const one = Number($('qc-doors').value) === 1; if ($('qc-open')) $('qc-open').disabled = !one; drawPreview(); };
  drawPreview();
  ov.classList.remove('hidden');
  if ($('qc-w').focus) $('qc-w').focus();
  if ($('qc-w').select) $('qc-w').select();
  const doBuild = () => {
    const params = read();
    ov.classList.add('hidden');
    addQuickCabinet(params, c);
  };
  if ($('btn-qc-build')) $('btn-qc-build').onclick = doBuild;
  if ($('btn-qc-cancel')) $('btn-qc-cancel').onclick = () => ov.classList.add('hidden');
  ids.forEach((id) => { $(id).onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); doBuild(); } }; });
  const doorsSel = $('qc-doors');
  if (doorsSel && $('qc-open')) $('qc-open').disabled = Number(doorsSel.value) !== 1;
  return ov;
}


