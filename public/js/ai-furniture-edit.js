// S619: AI mebel krok 4 — edycja briefu (Popraw), odczyt briefu z istniejących elementów, briefy PL, układ narożny L.
// Moduł czysty (bez DOM/three.js) — współdzieli walidację i silnik z ai-furniture.js.
import { normalizeFurnitureBrief, buildFurniturePlan, elementAabb, LEG_HEIGHT_DEFAULT, FURNITURE_KINDS } from './ai-furniture.js';

function r1(n) { const v = Math.round(Number(n) * 10) / 10; return v === 0 ? 0 : v; }
function cloneBrief(b) { const out = Object.assign({}, b || {}); out.alcove = b && b.alcove ? Object.assign({}, b.alcove) : null; return out; }
function eulerMatrixLocal(rx, ry, rz) {
  const a = Math.cos(rx || 0), b = Math.sin(rx || 0);
  const c = Math.cos(ry || 0), d = Math.sin(ry || 0);
  const e = Math.cos(rz || 0), f = Math.sin(rz || 0);
  return [
    [c * e, -c * f, d],
    [a * f + b * e * d, a * e - b * f * d, -b * c],
    [b * f - a * e * d, b * e + a * f * d, a * c]
  ];
}
// S619: obrót elementu wokół światowej osi Y (R' = Ry(theta) * R) → kąty Eulera XYZ.
function rotYLeft(rx, ry, rz, theta) {
  const R = eulerMatrixLocal(rx, ry, rz);
  const ct = Math.cos(theta), st = Math.sin(theta);
  const M = [
    [ct * R[0][0] + st * R[2][0], ct * R[0][1] + st * R[2][1], ct * R[0][2] + st * R[2][2]],
    [R[1][0], R[1][1], R[1][2]],
    [-st * R[0][0] + ct * R[2][0], -st * R[0][1] + ct * R[2][1], -st * R[0][2] + ct * R[2][2]]
  ];
  return { rx: Math.atan2(-M[1][2], M[2][2]), ry: Math.asin(Math.max(-1, Math.min(1, M[0][2]))), rz: Math.atan2(-M[0][1], M[0][0]) };
}

// S619: mebel narożny L — korpus główny (szerszy bok) + ramię otwarte (półki, 90°) w narożniku.
export function buildCornerPlan(b, o) {
  const W = b.width, H = b.height, D = b.depth, T = b.thickness;
  const wingW = Math.max(200, r1(Number(b.wing) || 800));
  const mainW = Math.max(200, r1(W - D));
  const mainOpts = Object.assign({}, o || {});
  const mainPlan = buildFurniturePlan(Object.assign({}, b, { kind: 'cabinet', width: mainW, wing: 0, alcove: null }), mainOpts);
  const wingPlan = buildFurniturePlan(Object.assign({}, b, { kind: 'cabinet', width: wingW, doors: 0, drawers: 0, shelves: 2, shelfPositions: null, rod: false, hangers: 0, legs: 0, plinth: 0, hasBack: true, wing: 0, alcove: null, notes: '' }), mainOpts);
  const shiftX = -D / 2;
  const elements = [];
  (mainPlan.elements || []).forEach((el) => {
    const c = Object.assign({}, el);
    c.x = r1((Number(el.x) || 0) + shiftX);
    elements.push(c);
  });
  const cx = W / 2 - D / 2, cz = -D / 2 + wingW / 2;
  (wingPlan.elements || []).forEach((el) => {
    const c = Object.assign({}, el);
    const lx = Number(el.x) || 0, lz = Number(el.z) || 0;
    c.x = r1(-lz + cx);
    c.z = r1(lx + cz);
    const ro = rotYLeft(el.rx || 0, el.ry || 0, el.rz || 0, -Math.PI / 2);
    c.rx = ro.rx; c.ry = ro.ry; c.rz = ro.rz;
    c.key = 'wing_' + (el.key || 'el');
    c.name = 'Ramię: ' + (el.name || '');
    c.nameEn = 'Wing: ' + (el.nameEn || el.name || '');
    elements.push(c);
  });
  const hw = Object.assign({}, mainPlan.hardware || {});
  const whw = wingPlan.hardware || {};
  hw.confirmats = (Number(hw.confirmats) || 0) + (Number(whw.confirmats) || 0);
  hw.camLocks = (Number(hw.camLocks) || 0) + (Number(whw.camLocks) || 0);
  hw.shelfPins = (Number(hw.shelfPins) || 0) + (Number(whw.shelfPins) || 0);
  hw.backPanels = (Number(hw.backPanels) || 0) + (Number(whw.backPanels) || 0);
  const notes = (mainPlan.notes || []).concat(['Narożna (L): korpus ' + mainW + '×' + H + '×' + D + ' mm + ramię ' + wingW + '×' + H + '×' + D + ' mm (półki otwarte, bez drzwi).']);
  return {
    kind: 'corner', elements, hardware: hw, notes,
    params: Object.assign({}, mainPlan.params, { width: W, height: H, depth: D, wing: wingW, shelves: mainPlan.params.shelves, doors: mainPlan.params.doors, drawers: mainPlan.params.drawers, rod: mainPlan.params.rod, corner: true })
  };
}


// ===== S619: edycja istniejącego mebla (Popraw) i briefy PL =====
function stripPl(s) { return String(s || '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

// Parsuje polecenie edycji briefu (PL/EN) na listę operacji {field, delta|set}.
export function parseBriefEdit(text) {
  const raw = String(text == null ? '' : text);
  const t = stripPl(raw);
  const ops = [];
  const addDelta = (field, delta) => { if (delta) ops.push({ field, delta }); };
  const addSet = (field, value) => { ops.push({ field, set: value }); };
  let m;
  // drzwi
  if (/bez\s+drzwi|usun\s+drzwi/.test(t)) addSet('doors', 0);
  else if ((m = t.match(/(?:zmien\s+na|ustaw\s+na|na\s+)(\d)\s*drzwi|(\d)\s*drzwi|(?:set\s+doors?\s+to\s+|doors?\s*=?\s*)(\d)/))) addSet('doors', Number(m[1] || m[2] || m[3]));
  else if (/dodaj\s+drzwi|jedne\s+drzwi|extra\s+door/.test(t)) addDelta('doors', 1);
  // szuflady
  if (/bez\s+szuflad|usun\s+wszystkie\s+szuflad/.test(t)) addSet('drawers', 0);
  else if ((m = t.match(/(?:zmien\s+na|ustaw\s+na|na\s+)(\d+)\s*szuflad|(?:set\s+drawers?\s+to\s+|drawers?\s*=?\s*)(\d+)/))) addSet('drawers', Number(m[1] || m[2]));
  else if ((m = t.match(/(?:dodaj|dorzuc|dochodzi|add)\s*(\d+)?\s*(?:a\s+|an\s+)?(?:szuflad|drawer)/))) addDelta('drawers', Number(m[1] || 1));
  else if ((m = t.match(/(?:usun|odejmij|zmniejsz|remove)\s*(\d+)?\s*(?:a\s+|an\s+)?(?:szuflad|drawer)/))) addDelta('drawers', -Number(m[1] || 1));
  // półki
  if (/bez\s+pol|usun\s+wszystkie\s+pol/.test(t)) addSet('shelves', 0);
  else if ((m = t.match(/(?:zmien\s+na|ustaw\s+na|na\s+)(\d+)\s*pol(?:ek|ki|ka)?|(?:set\s+shelves?\s+to\s+|shelves?\s*=?\s*)(\d+)/))) addSet('shelves', Number(m[1] || m[2]));
  else if ((m = t.match(/(?:dodaj|add)\s*(\d+)?\s*(?:a\s+)?(?:pol(?:ke|ki|ek|ka)?|shelf)/))) addDelta('shelves', Number(m[1] || 1));
  else if ((m = t.match(/(?:usun|odejmij|remove)\s*(\d+)?\s*pol(?:ke|ki|ek|ka)?/))) addDelta('shelves', -Number(m[1] || 1));
  // wysokość
  if ((m = t.match(/(?:podnies|podniesc|zwieksz\s+wysokosc|podwyzsz|raise|increase\s+height)\b[^0-9]*?(\d+)/))) addDelta('height', Number(m[1]));
  else if ((m = t.match(/(?:obniz|zmniejsz\s+wysokosc|lower|decrease\s+height)\b[^0-9]*?(\d+)/))) addDelta('height', -Number(m[1]));
  else if ((m = t.match(/(?:zmien\s+wysokosc\s+na|wysokosc\s+na|set\s+height\s+to|height\s*=?\s*|wysokosc\s*=?\s*)\s*(\d{2,4})/))) addSet('height', Number(m[2] || m[1]));
  // szerokość
  if ((m = t.match(/(?:zwieksz\s+szerokosc|poszerz|rozszerz|widen|increase\s+width)\b[^0-9]*?(\d+)/))) addDelta('width', Number(m[1]));
  else if ((m = t.match(/(?:zmniejsz\s+szerokosc|zwez|zwiez|narrow|decrease\s+width)\b[^0-9]*?(\d+)/))) addDelta('width', -Number(m[1]));
  else if ((m = t.match(/(?:zmien\s+szerokosc\s+na|szerokosc\s+na|set\s+width\s+to|width\s*=?\s*|szerokosc\s*=?\s*)\s*(\d{2,4})/))) addSet('width', Number(m[1]));
  // głębokość
  if ((m = t.match(/(?:zwieksz\s+glebokosc|pogleb|glebiej|deepen|increase\s+depth)\b[^0-9]*?(\d+)/))) addDelta('depth', Number(m[1]));
  else if ((m = t.match(/(?:zmniejsz\s+glebokosc|splyc|plycej|decrease\s+depth)\b[^0-9]*?(\d+)/))) addDelta('depth', -Number(m[1]));
  else if ((m = t.match(/(?:zmien\s+glebokosc\s+na|glebokosc\s+na|set\s+depth\s+to|depth\s*=?\s*|glebokosc\s*=?\s*)\s*(\d{2,4})/))) addSet('depth', Number(m[1]));
  // drążek / nóżki / uchwyty
  if (/bez\s+drazka|usun\s+drazek/.test(t)) addSet('rod', false);
  else if (/dodaj\s+drazek|z\s+drazkiem|drazek/.test(t)) addSet('rod', true);
  if (/bez\s+nozek|usun\s+nozk/.test(t)) addSet('legs', 0);
  else if (/dodaj\s+nozk|na\s+nozk|nozk/.test(t)) { addSet('legs', 4); if ((m = t.match(/nozk[ai]?\s*(?:o\s*)?(\d+)/))) addSet('legsHeight', Number(m[1])); }
  if (/bez\s+uchwyt|fronty\s+bez\s+uchwyt|handleless|no\s+handles/.test(t)) addSet('handle', 'none');
  else if (/gola/.test(t)) addSet('handle', 'gola-brass');
  else if (/push|tip-on/.test(t)) addSet('handle', 'push');
  return { matched: ops.length > 0, ops, text: raw };
}

// Nakłada edycję z opisu na brief (PL/EN) i normalizuje wynik.
export function applyBriefEdit(brief, text, opts) {
  const parsed = parseBriefEdit(text);
  if (!parsed.matched) return { ok: false, error: 'edit_not_understood', changes: [], ops: [] };
  const out = cloneBrief(brief || {});
  const changes = [];
  parsed.ops.forEach((op) => {
    const from = out[op.field] != null ? out[op.field] : null;
    let to;
    if (op.set !== undefined) to = op.set;
    else to = (Number(from) || 0) + op.delta;
    if (typeof to === 'number') to = Math.round(to * 10) / 10;
    out[op.field] = to;
    if (from !== to) changes.push({ field: op.field, from, to });
  });
  const norm = normalizeFurnitureBrief(out);
  if (!norm.ok) return { ok: false, error: 'invalid_brief', brief: null, changes, errors: norm.errors, warnings: norm.warnings };
  return { ok: true, brief: norm.brief, changes, warnings: norm.warnings, errors: [] };
}

// Odtwarza brief z istniejących elementów mebla (store: panele, drzwi, szuflady, nóżki, drążek, wieszaki).
export function briefFromElements(elements, opts) {
  const o = opts || {};
  const list = Array.isArray(elements) ? elements.filter(Boolean) : [];
  const probe = (el) => {
    const tr = el.transform || {};
    const th = Number(el.thickness != null ? el.thickness : (el.frontThickness != null ? el.frontThickness : (el.depth != null ? el.depth : 18))) || 18;
    return { width: Number(el.width) || 0, height: Number(el.height) || 0, thickness: th, x: Number(tr.x) || 0, y: Number(tr.y) || 0, z: Number(tr.z) || 0, rx: Number(tr.rx) || 0, ry: Number(tr.ry) || 0, rz: Number(tr.rz) || 0 };
  };
  const panels = list.filter((e) => e.type === 'panel');
  const doors = list.filter((e) => e.type === 'door');
  const drawerEls = list.filter((e) => e.type === 'drawer');
  const legEls = list.filter((e) => e.type === 'leg');
  const hangersEls = list.filter((e) => e.type === 'appliance' && e.appliance === 'hanger');
  let minX = Infinity, maxX = -Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  panels.forEach((p) => {
    const b = elementAabb(probe(p));
    if (!b) return;
    minX = Math.min(minX, b.min.x); maxX = Math.max(maxX, b.max.x);
    maxY = Math.max(maxY, b.max.y);
    minZ = Math.min(minZ, b.min.z); maxZ = Math.max(maxZ, b.max.z);
  });
  const W = Number.isFinite(minX) ? Math.round(maxX - minX) : null;
  const H = Number.isFinite(maxY) ? Math.round(maxY) : null;
  const D = Number.isFinite(minZ) ? Math.round(maxZ - minZ) : null;
  const sidePanel = panels.find((p) => /^(Bok lewy|Left side)/i.test(String(p.name || ''))) || panels.find((p) => /Bok|side/i.test(String(p.name || '')));
  const thickness = sidePanel && Number(sidePanel.thickness) ? Number(sidePanel.thickness) : 18;
  const shelves = panels.filter((p) => p.isShelf || /^(Półka|Shelf)/i.test(String(p.name || ''))).length;
  const rod = panels.some((p) => p.isRod || /^(Drążek|Hanging rod|Rod)/i.test(String(p.name || ''))) || list.some((e) => e.type === 'appliance' && e.appliance === 'hanger-rail');
  const hasBack = panels.some((p) => p.isBackHdf || /^(Plecy|Back)/i.test(String(p.name || '')));
  const bottom = panels.find((p) => /^(Dno|Bottom)/i.test(String(p.name || '')));
  let plinth = 0, legs = legEls.length, legsHeight = LEG_HEIGHT_DEFAULT;
  if (legs > 0) { legsHeight = Math.round(Number(legEls[0].height) || LEG_HEIGHT_DEFAULT); plinth = 0; }
  else if (bottom) { const bb = elementAabb(probe(bottom)); plinth = bb ? Math.max(0, Math.round(bb.min.y)) : 0; }
  if (legs > 8) legs = 8;
  let handle = 'auto';
  const fronts = doors.concat(drawerEls);
  if (fronts.length && fronts.every((f) => f.handle === false)) handle = 'none';
  else if (fronts.some((f) => /push/.test(String(f.handleModel || '')))) handle = 'push';
  let doorsOpenSide = 'left';
  if (doors.length === 1) doorsOpenSide = doors[0].hingeSide === 'left' ? 'right' : 'left';
  let kind = o.kind && FURNITURE_KINDS.indexOf(o.kind) >= 0 ? o.kind : null;
  if (!kind) {
    if (list.some((e) => /^Ramię:/.test(String(e.name || '')))) kind = 'corner';
    else if (rod && doors.length > 0) kind = 'wardrobe';
    else if (!doors.length && !drawerEls.length && shelves > 0) kind = 'shelf';
    else if (!doors.length && drawerEls.length > 0 && shelves === 0) kind = 'drawer-unit';
    else if (!doors.length && !drawerEls.length && shelves === 0 && legs > 0) kind = 'bench';
    else kind = 'cabinet';
  }
  const raw = {
    kind, width: W, height: H, depth: D, thickness,
    shelves, doors: doors.length, doorsOpenSide, drawers: drawerEls.length,
    hasBack, plinth, legs, legsHeight, rod, hangers: hangersEls.length, handle,
    wing: kind === 'corner' ? (o.wing || 800) : 0,
    materialId: (panels[0] && panels[0].materialId) || null,
    notes: o.notes || ''
  };
  return normalizeFurnitureBrief(raw);
}

// Deterministyczny brief z opisu PL (kuchnia, szafa, komoda, biurko, łóżko, regał, wnękowa, pod skos, narożna).
export function briefFromText(text, opts) {
  const o = opts || {};
  const rawText = String(text == null ? '' : text);
  const t = stripPl(rawText);
  const raw = {};
  if (/szafa\s+wnekowa|garderoba|wnekowa|walk-?in/.test(t)) raw.kind = 'closet';
  else if (/pod\s+skos|poddasze|skos/.test(t)) raw.kind = 'sloped';
  else if (/narozn|corner|narożn/.test(t)) raw.kind = 'corner';
  else if (/szafa|wardrobe/.test(t)) raw.kind = 'wardrobe';
  else if (/komoda|chest/.test(t)) raw.kind = 'drawer-unit';
  else if (/regal|bookshelf|bookcase|polka/.test(t)) raw.kind = 'shelf';
  else if (/lawka|bench/.test(t)) raw.kind = 'bench';
  else if (/lozko|bed/.test(t)) raw.kind = 'bench';
  else if (/biurko|desk/.test(t)) raw.kind = 'cabinet';
  else if (/kuchnia|szafka|kuchenna|cabinet|slupek/.test(t)) raw.kind = 'cabinet';
  else raw.kind = o.kind || 'cabinet';
  let m = rawText.match(/(\d{2,4})\s*[x×*]\s*(\d{2,4})(?:\s*[x×*]\s*(\d{2,4}))?/);
  if (m) { raw.width = Number(m[1]); raw.height = Number(m[2]); if (m[3]) raw.depth = Number(m[3]); }
  const dimKey = [['szerokosc', 'width'], ['wysokosc', 'height'], ['glebokosc', 'depth']];
  dimKey.forEach(([k, f]) => {
    const mm = k === 'szerokosc' ? t.match(/(?:szerokosc|width)\s*(?:=|:)?\s*(\d{2,4})/) : (k === 'wysokosc' ? t.match(/(?:wysokosc|height)\s*(?:=|:)?\s*(\d{2,4})/) : t.match(/(?:glebokosc|depth)\s*(?:=|:)?\s*(\d{2,4})/));
    if (mm) raw[f] = Number(mm[1]);
  });
  if (/bez\s+drzwi/.test(t)) raw.doors = 0; else if ((m = t.match(/(\d+)\s*drzwi/))) raw.doors = Number(m[1]); else if (/jedne\s+drzwi|drzwi/.test(t)) raw.doors = 1;
  if ((m = t.match(/(\d+)\s*szuflad/))) raw.drawers = Number(m[1]); else if (/szuflad/.test(t)) raw.drawers = raw.kind === 'drawer-unit' ? 3 : 2;
  if ((m = t.match(/(\d+)\s*pol(?:ek|ki|ka)?/))) raw.shelves = Number(m[1]); else if (/pol(?:ek|ki|ka)/.test(t)) raw.shelves = 2;
  if (/bez\s+drazka/.test(t)) raw.rod = false; else if (/drazek|drazkiem|wieszak/.test(t)) raw.rod = true;
  if (/bez\s+nozek/.test(t)) raw.legs = 0; else if (/nozk/.test(t)) raw.legs = 4;
  if (/bez\s+uchwyt|handleless/.test(t)) raw.handle = 'none'; else if (/push/.test(t)) raw.handle = 'push'; else if (/gola/.test(t)) raw.handle = 'gola-brass';
  return normalizeFurnitureBrief(raw);
}

