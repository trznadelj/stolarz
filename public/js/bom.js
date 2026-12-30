import * as store from './store.js';
import * as pricing from './pricing.js';
import { t, getLang } from './i18n.js';
import { drawerSystemFor, drawerDims, runnerSpec } from './drawer-systems.js';
import { slidingSystemById } from './sliding-systems.js';
import { handleById, handleEntryFor, handleCutLength } from './handles.js';
import { normalizeGrille, grilleTypeById, normalizeDoorLock, lockTypeById, BUMPER_PER_DOOR } from './hardware-small.js';
import { computeDrilling, isShelfPanel } from './drilling.js';
import { isConnType, eccentricVariant, throughVariant, throughLabel } from './connectors.js';
import { confirmatSku, eccentricSku, throughSku, hingeSku, runnerSku, handleSku, slidingSku, hardwareSku } from './fitting-skus.js';
import { metalFramePlan } from './metal-frame.js';
const isMetalMbKey = (k) => /^metal(Profile|AngleL|Flat)/.test(String(k));
import * as cut from './cut.js';
import { normalizeLift, liftPriceKey, liftStrutCount } from './aventos.js';
import { LIGHT_BOM_ITEMS, lightingCounts } from './light-kit.js';
import { normalizeFrontStyle, normalizeFrontProfile, normalizeFrontEdge, SHAKER_FRAME, SHAKER_RECESS, RAMIAK_FRAME, RAMIAK_PANEL_T, RAMIAK_PANEL_MAT, ramiakParts } from './front-style.js';
import { panelCode } from './panel-ids.js';
import { resolveEdgeColor, resolveEdgeWidth, hasEdgeText } from './edge-banding.js';
import { drillAudit, drillAuditSummary, throughClippedFor, throughSummaryText } from './drill-audit.js';
import { furnitureCards } from './furniture-card.js';
import { isDecorFurniture } from './decor-furniture.js';
// S493 (C9): wspólny nagłówek dokumentów eksportowych — firma (z danych oferty), data, wersja,
// „Dokument informacyjny — lista elementów do wyceny” i przeznaczenie (klient/warsztat; klient = terminy tłumaczone, bez marży).
export const DOC_MODES = Object.freeze(['client', 'workshop']);
export const DOC_VERSION_DEFAULT = '1';
function docSavedParty() {
  try { return (typeof localStorage !== 'undefined' && localStorage.getItem('stolarz_offer_party')) ? (JSON.parse(localStorage.getItem('stolarz_offer_party')) || {}) : {}; } catch (e) { return {}; }
}
export function documentMeta(scope, opts) {
  const o = opts || {};
  const party = Object.assign({}, docSavedParty(), o.party || {});
  const d = offerParseDate(o.date) || new Date();
  const company = String(o.company || o.contractor || party.company || party.contractor || '').trim();
  const client = String(o.client || party.client || '').trim();
  const rawMode = o.mode || o.audience || party.mode || party.audience || 'client';
  const mode = rawMode === 'workshop' ? 'workshop' : 'client';
  const version = String(o.version != null ? o.version : (party.version != null ? party.version : DOC_VERSION_DEFAULT)).trim() || DOC_VERSION_DEFAULT;
  const number = String(o.number != null ? o.number : (party.number || '')).trim();
  const project = String(o.project != null ? o.project : ((store.state && store.state.name) || 'Projekt')).trim() || 'Projekt';
  return { company, client, date: offerDateDisplay(d), dateIso: offerIso(d), version, mode, number, project, note: t('doc.infoNote') };
}
export function docHeaderCSV(scope, opts) {
  const m = documentMeta(scope, opts);
  const c = (v) => String(v == null ? '' : v).replace(/;/g, ',');
  const out = [];
  out.push([t('doc.document'), m.note].map(c).join(';'));
  if (m.company) out.push([t('doc.company'), m.company].map(c).join(';'));
  if (m.number) out.push([t('offer.number'), m.number].map(c).join(';'));
  out.push([t('doc.date'), m.date].map(c).join(';'));
  out.push([t('doc.version'), m.version].map(c).join(';'));
  out.push([t('doc.audience'), t(m.mode === 'workshop' ? 'doc.mode.workshop' : 'doc.mode.client')].map(c).join(';'));
  out.push([t('doc.project'), m.project].map(c).join(';'));
  return out;
}
export function docHeaderHTML(scope, opts) {
  const m = documentMeta(scope, opts);
  const esc = store.escapeHtml;
  let h = '<div class="doc-head" data-doc-mode="' + esc(m.mode) + '" data-doc-version="' + esc(m.version) + '" style="border-bottom:2px solid #222;padding-bottom:8px;margin:0 0 14px;font-size:12px;color:#444">';
  h += '<div class="doc-company" style="font-size:14px;color:#222">' + esc(t('doc.company')) + ': <b>' + esc(m.company || t('doc.noCompany')) + '</b></div>';
  h += '<div class="doc-note" style="margin:2px 0">' + esc(m.note) + '</div>';
  h += '<div class="doc-meta">' + esc(t('doc.date')) + ': <b>' + esc(m.date) + '</b> &nbsp;|&nbsp; ' + esc(t('doc.version')) + ': <b>' + esc(m.version) + '</b> &nbsp;|&nbsp; ' + esc(t('doc.audience')) + ': <b>' + esc(t(m.mode === 'workshop' ? 'doc.mode.workshop' : 'doc.mode.client')) + '</b>';
  if (m.number) h += ' &nbsp;|&nbsp; ' + esc(t('offer.number')) + ': <b>' + esc(m.number) + '</b>';
  h += ' &nbsp;|&nbsp; ' + esc(t('doc.project')) + ': <b>' + esc(m.project) + '</b></div></div>';
  return h;
}
function boardCsvHeader(grp, meta) {
  const legacy = 'Ilosc;Element;Nazwa;Mebel;Szerokosc;Wysokosc;Grubosc;Material;Uslojenie;Okleina;Wielokat;Wierzcholki;Pole_m2;Masa_kg;Kod;Okleina_kolor;Okleina_szerokosc_mm' + (grp ? ';ElIds;Nr_pozycji;Kody' : '');
  if (!meta || meta.mode === 'workshop') return legacy;
  const cols = ['qty', 'element', 'name', 'furniture', 'width', 'height', 'thickness', 'material', 'grain', 'edges', 'poly', 'polyVerts', 'area', 'mass', 'code', 'edgeColor', 'edgeWidth'];
  if (grp) cols.push('elIds', 'itemNos', 'codes');
  return cols.map((k) => t('doc.col.' + k)).join(';');
}


function cutoutDesc(cut) {
  if (!cut) return '';
  const list = Array.isArray(cut) ? cut : [cut];
  return list.filter(Boolean).map((c) => t(c.type === 'sink' ? 'bom.cutSink' : (c.type === 'hob' ? 'bom.cutHob' : 'bom.cutCustom'))).join(', ');
}

// S427: płyty poly — pole rzeczywistego obrysu (nie obwiednia), masa wg pola x grubości, liczba wierzchołków.
export const BOARD_DENSITY_KG_M3 = 680; // orientacyjna gęstość płyty meblowej (kg/m³)
export function polyOutline(el) { return (el && Array.isArray(el.poly) && el.poly.length >= 3) ? el.poly : null; }
export function polyAreaMm2(poly) {
  let a = 0; const pts = Array.isArray(poly) ? poly : [];
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += (Number(p[0]) || 0) * (Number(q[1]) || 0) - (Number(q[0]) || 0) * (Number(p[1]) || 0); }
  return Math.abs(a) / 2;
}
export function elAreaMm2(el) { const poly = polyOutline(el); if (poly) return polyAreaMm2(poly); return Math.max(0, Number(el && el.width) || 0) * Math.max(0, Number(el && el.height) || 0); }
export function elAreaM2(el) { return elAreaMm2(el) / 1000000; }
export function elMassKg(el) { const t = Number(el && (el.thickness != null ? el.thickness : el.depth)) || 0; return elAreaM2(el) * (t / 1000) * BOARD_DENSITY_KG_M3; }
function polyInfoText(r) { return t('bom.polyInfo').replace('{n}', String(r.polyVerts || 0)).replace('{a}', String(store.round(Number(r.area) || 0, 3))).replace('{m}', String(store.round(Number(r.massKg) || 0, 2))); }

function runnerLabel(r) {
  return drawerSystemFor({ runner: r.id }).name + ' ' + r.length + ' mm';
}

function sortRunners(list) {
  return list.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) || (a.length - b.length));
}

function furnitureLabel(el) {
  if (!el.groupId) return '—';
  const g = store.getGroup(el.groupId);
  return g ? g.name : '—';
}

// S157: klasyfikacja grup koszy kuchennych (cargo wg szerokości / Maxima, segregacja odpadów 2×15 / 3×15).
const CARGO_HW_WIDTHS = [150, 200, 250, 300, 400, 500, 600];
function cargoHardwareKey(gid, info) {
  const inf = (info && info.get(gid)) || {};
  if (inf.tall) return 'cargoTall'; // S671: cargo pełnej wysokości (mebel pod schody)
  if (inf.maxima) return 'cargoMaxima';
  let w = Math.round(Number(inf.width) || 0);
  if (!w) {
    const d = ((store.state && store.state.elements) || []).find((e) => e && e.groupId === gid && e.type === 'door' && e.doorType === 'pullout');
    if (d) w = Math.round(Number(d.width) + 6);
  }
  return CARGO_HW_WIDTHS.indexOf(w) >= 0 ? 'cargo' + w : 'cargo';
}
function wasteHardwareKey(gid, info) {
  const inf = (info && info.get(gid)) || {};
  const c = inf.config || '2x30';
  return c === '2x15' ? 'waste2x15' : (c === '3x15' ? 'waste3x15' : 'waste');
}
function hwVars(key, vars) {
  let s = t(key);
  Object.keys(vars || {}).forEach((k) => { s = s.split('{' + k + '}').join(String(vars[k])); });
  return s;
}
// S237: wykończenie lakierem (mat/połysk) w nazwie pozycji frontu.
function finishSuffix(el) {
  if (!el || el.glassFront) return '';
  if (el.finish === 'mat' || el.finish === 'gloss') return ' — ' + t(el.finish === 'gloss' ? 'front.finish.gloss' : 'front.finish.mat');
  return '';
}
// S237: opis stylu frontu — shaker (rama + płyta wpuszczona) / MDF frezowany (profil) + wykończenie.
function frontSuffix(el) {
  if (!el || el.glassFront) return '';
  const parts = [];
  const st = normalizeFrontStyle(el.frontStyle);
  if (st === 'shaker') parts.push(hwVars('front.bom.shaker', { frame: SHAKER_FRAME, recess: SHAKER_RECESS }));
  else if (st === 'milled') parts.push(hwVars('front.bom.milled', { profile: t('front.profile.' + normalizeFrontProfile(el.frontProfile)) }));
  else if (st === 'ramiak') parts.push(hwVars('front.bom.ramiak', { frame: RAMIAK_FRAME, panel: RAMIAK_PANEL_T }));
  const edge = normalizeFrontEdge(el.frontEdge);
  if (edge !== 'straight') parts.push(hwVars('front.bom.machine', { edge: t('front.edge.' + edge) }));
  if (el.finish === 'mat' || el.finish === 'gloss') parts.push(t(el.finish === 'gloss' ? 'front.finish.gloss' : 'front.finish.mat'));
  return parts.length ? ' — ' + parts.join(', ') : '';
}
// S620: orientacyjny koszt obróbki frontu (frezowanie krawędzi 45°/R2/R5, pole MDF, rama ramiaka).
function frontMachiningCost(el) {
  if (!el || el.glassFront) return 0;
  if (el.type !== 'door' && el.type !== 'panel' && el.type !== 'drawer') return 0;
  const st = normalizeFrontStyle(el.frontStyle), edge = normalizeFrontEdge(el.frontEdge);
  const w = Number(el.width) || 0, h = Number(el.height) || 0;
  const perimM = (2 * (w + h)) / 1000, areaM2 = (w * h) / 1e6;
  let c = 0;
  if (edge === 'chamfer45') c += perimM * 24;
  else if (edge === 'round2') c += perimM * 18;
  else if (edge === 'round5') c += perimM * 32;
  if (st === 'milled') c += areaM2 * 140 + perimM * 10;
  else if (st === 'ramiak') c += areaM2 * 90;
  else if (st === 'shaker') c += areaM2 * 70;
  return Math.round(c * 100) / 100;
}

export function computeBOM(scope) {
  const scopeSet = store.scopeIds ? store.scopeIds(scope) : null;
  const handleMode = store.getEffectiveHandleMode ? store.getEffectiveHandleMode() : (store.state && store.state.handleMode); // S387 + S603
  const rows = [];
  const hardware = { confirmat: 0, eccentric: 0, through: 0, hinge: 0, flapHinge: 0, suspension: 0, suspensionRail: 0, wallPlug: 0, wallScrew: 0, legs: 0, gasLift: 0, liftStrut: 0, aventosHk: 0, aventosHl: 0, aventosHf: 0, ociekacz: 0, reling: 0, grilleK1: 0, grilleK2: 0, grilleK3: 0, lockSiso: 0, lockGtv: 0, lockMaster: 0, latch: 0, bumper: 0, runnerScrew: 0, dowel: 0, shelfPin: 0 };
  const liftGroups = new Set();
  const eccVariants = new Map();
  const addEccVariant = (vid, cnt) => { const id = eccentricVariant(vid).id; eccVariants.set(id, (eccVariants.get(id) || 0) + cnt); };
  const throughVariants = new Map();
  const addThroughVariant = (vid, cnt) => { const id = throughVariant(vid).id; throughVariants.set(id, (throughVariants.get(id) || 0) + cnt); };
  const matMap = new Map();
  const runnerMap = new Map();
  const slidingMap = new Map();
  const cargoGroups = new Set();
  const wasteGroups = new Set();
  // S233: mechanizmy narożne — karuzela 3/4, LeMans, Magic corner (1 kpl. na grupę szafki)
  const carouselGroups = new Set();
  const lemansGroups = new Set();
  const magicGroups = new Set();
  const cargoInfo = new Map();
  const wasteInfo = new Map();
  const handleMap = new Map();
  const handleCutMap = new Map(); // S561: suma długości odcinków UKW-5 (rozliczenie wg mb)
  const hingeMap = new Map();
  let nr = 0;
  let nAgd = 0;
  let nInst = 0;
  const mechRowGroups = new Set(); const MECH_APP = { carousel: 'karuzela34', lemans: 'lemans', lemans2: 'lemans', 'magic-corner': 'magicCorner', 'magic2-rear': 'magicCorner', 'magic-front': 'magicCorner', 'magic2-front': 'magicCorner' };
  // S582 (K-12): osobne SKU/ceny mechanizmow 128x60 zamiast mylacego '900'
  const mechSizeMap = new Map();
  const mechSizeForGroup = (gid, el) => {
    if (mechSizeMap.has(gid)) return mechSizeMap.get(gid);
    const g = (store.state.groups || []).find((x) => x && x.id === gid);
    const kind = g ? ((g.assembly && g.assembly.kind) || g.kitchenKind || '') : '';
    let sz;
    if (/^szafka-narozna-128/.test(kind)) sz = '128';
    else if (/^szafka-narozna$/.test(kind)) sz = '900';
    else sz = (el && Math.max(Number(el.width) || 0, Number(el.depth) || 0) <= 600) ? '128' : '900';
    mechSizeMap.set(gid, sz);
    return sz;
  };
  store.state.elements.forEach((el) => {
    if (scopeSet && !scopeSet.has(el.id)) return;
    if (isDecorFurniture(el)) return; // S599: stół/krzesła/dekoracje ruchome — bez BOM, okuć i wyceny materiału
    const md = store.materialDef(el.materialId);
    const matName = md ? md.name : '?';
    const furn = furnitureLabel(el);
    if ((el.type === 'panel' || el.type === 'door') && !el.light && !el.softPanel) { // S416: tkaniny (materac/kołdra/poduszka) poza listą cięcia
      // S178: półka na bolcach podpółkowych — 4 szt. (2 na każdy bok) na półkę
      if (isShelfPanel(el)) hardware.shelfPin += 4;
      const edges = [];
      // S566 (K-13): blat z profilem kamienia/faza/R (noEdgeBands) — bez okleiny w BOM i wycenie.
      const eb = el.noEdgeBands ? {} : (el.edgeBanding || {});
      if (eb.top) edges.push(t('p.edge.top'));
      if (eb.bottom) edges.push(t('p.edge.bottom'));
      if (eb.left) edges.push(t('p.edge.left'));
      if (eb.right) edges.push(t('p.edge.right'));
      const grain = store.materialHasGrain(md) ? ((el.grain === 90) ? t('p.grain.v') : t('p.grain.h')) : '—';
      const cutSrc = (Array.isArray(el.cutouts) && el.cutouts.length) ? el.cutouts : el.cutout;
      const cutSuffix = cutSrc ? ' (' + cutoutDesc(cutSrc) + ')' : '';
      // S234/S234c: blat L/U jako komplet — łączenia proste 90° (A-B, B-C…) i profil krawędzi w BOM.
      const mono = !!(el.isCountertop && el.monolith);
      const monojoints = mono && Array.isArray(el.joints) ? el.joints.map((j) => j.id) : [];
      const allMiter = mono && Array.isArray(el.joints) && el.joints.length > 0 && el.joints.every((j) => j.kind === 'miter');
      const section = mono ? (el.sectionLabel || null) : null;
      let monoName = '';
      if (mono) {
        if (!monojoints.length && section) {
          monoName = ' (' + t('bom.countertopSection').split('{section}').join(section) + ')';
        } else {
          const jtxt = monojoints.length ? monojoints.join(', ') : '—';
          monoName = ' (' + t(allMiter ? 'bom.countertopMonolithMiter' : 'bom.countertopMonolith').split('{shape}').join(String(el.countertopShape || '')).split('{joints}').join(jtxt) + ')';
        }
      }
      const edgeProfile = el.edgeProfile || null;
      // S469: Nr/Kod spójne z etykietą i DXF (panelCode) + kolor i szerokość taśmy okleiny.
      const rowNr = 'P' + (++nr);
      const ebColor = resolveEdgeColor(eb, matName);
      const ebWidth = resolveEdgeWidth(eb, el.thickness);
      const rowCode = panelCode({ nr: rowNr, w: store.round(el.width, 1), h: store.round(el.height, 1), t: store.round(el.thickness, 1) }, { project: store.state && store.state.name });
      // S620: ramiak = 4 listwy ramy (18 mm) + płycina MDF 6 mm — osobne pozycje BOM/rozkroju zamiast pełnej płyty.
      const fStyleB = normalizeFrontStyle(el.frontStyle);
      const fEdgeB = normalizeFrontEdge(el.frontEdge);
      const machLabel = fEdgeB !== 'straight' ? t('front.edge.' + fEdgeB) : '';
      const isRamiakFront = (el.type === 'door' || el.type === 'panel') && fStyleB === 'ramiak' && !el.glassFront;
      if (isRamiakFront) {
        const sp = ramiakParts(el.width, el.height, el.thickness || 18);
        const barKeys = { left: 'front.part.frame.left', right: 'front.part.frame.right', top: 'front.part.frame.top', bottom: 'front.part.frame.bottom' };
        const barEdges = edges.length ? edges.join(', ') : '—';
        let firstBar = true;
        sp.bars.forEach((b, bi) => {
          const bNr = firstBar ? rowNr : 'P' + (++nr); firstBar = false;
          const bCode = panelCode({ nr: bNr, w: store.round(b.w, 1), h: store.round(b.h, 1), t: store.round(el.thickness || 18, 1) }, { project: store.state && store.state.name });
          rows.push({ nr: bNr, code: bCode, edgeColor: '', edgeWidth: '', kind: t('n.panel'), name: el.name + ' — ' + t(barKeys[b.id] || 'front.part.frame.left') + (machLabel ? ' — ' + hwVars('front.bom.machine', { edge: machLabel }) : '') + finishSuffix(el), w: store.round(b.w, 1), h: store.round(b.h, 1), t: store.round(el.thickness || 18, 1), hingeType: null, mat: matName, matId: el.materialId, grain, edges: barEdges, furniture: furn, elType: el.type, transform: el.transform, elId: el.id, part: 'frame', partIndex: bi, grainDir: null, edgeBanding: eb, machining: machLabel, frontEdge: fEdgeB });
        });
        const mdfMd = store.materialDef(RAMIAK_PANEL_MAT) || { name: 'MDF 6 mm' };
        const pNr = 'P' + (++nr);
        const pCode = panelCode({ nr: pNr, w: store.round(sp.panel.w, 1), h: store.round(sp.panel.h, 1), t: sp.panel.t }, { project: store.state && store.state.name });
        rows.push({ nr: pNr, code: pCode, edgeColor: '', edgeWidth: '', kind: t('n.panel'), name: el.name + ' — ' + hwVars('front.part.mdfPanel', { t: sp.panel.t }) + finishSuffix(el), w: store.round(sp.panel.w, 1), h: store.round(sp.panel.h, 1), t: sp.panel.t, hingeType: null, mat: mdfMd.name, matId: RAMIAK_PANEL_MAT, grain: '—', edges: '—', furniture: furn, elType: el.type, transform: el.transform, elId: el.id, part: 'panel', partIndex: 0, grainDir: null, edgeBanding: {}, machining: machLabel, frontEdge: fEdgeB });
        if (md) {
          let barArea = 0; sp.bars.forEach((b) => { barArea += (b.w * b.h) / 1e6; });
          const bKey = md.id + '|' + (Number(el.thickness) || md.thickness);
          if (!matMap.has(bKey)) matMap.set(bKey, { name: md.name, thickness: Number(el.thickness) || md.thickness, kind: md.kind, count: 0, area: 0, mass: 0 });
          const bm = matMap.get(bKey); bm.count += 4; bm.area += barArea;
          const pKey = (mdfMd.id || RAMIAK_PANEL_MAT) + '|' + sp.panel.t;
          if (!matMap.has(pKey)) matMap.set(pKey, { name: mdfMd.name, thickness: sp.panel.t, kind: 'plain', count: 0, area: 0, mass: 0 });
          const pm = matMap.get(pKey); pm.count += 1; pm.area += (sp.panel.w * sp.panel.h) / 1e6;
        }
      }
      if (!isRamiakFront) rows.push({ nr: rowNr, code: rowCode, edgeColor: edges.length ? ebColor : '', edgeWidth: edges.length ? ebWidth : '', kind: el.type === 'door' ? (t('n.door') + ' (' + t('n.panel') + ')') : t('n.panel'), name: el.name + cutSuffix + monoName + frontSuffix(el), w: store.round(el.width, 1), h: store.round(el.height, 1), t: store.round(el.thickness, 1), hingeType: el.type === 'door' ? (el.hingeType || null) : null, mat: matName, matId: el.materialId, grain, edges: edges.length ? edges.join(', ') : '—', furniture: furn, elType: el.type, transform: el.transform, elId: el.id, part: 'panel', partIndex: 0, grainDir: store.materialHasGrain(md) ? (el.grain === 90 ? 90 : 0) : null, edgeBanding: el.edgeBanding || {}, monolith: mono, shape: mono ? (el.countertopShape || null) : null, section, joints: monojoints, jointCount: monojoints.length, edgeProfile, edgeProfileLabel: edgeProfile ? t('kt.blat.edge.' + edgeProfile) : null, frontEdge: fEdgeB, frontMachining: machLabel, backGroove: !!el.backGroove, poly: !!el.poly, polyVerts: (el.poly && el.poly.length >= 3 ? el.poly.length : 0), polyKey: (Array.isArray(el.poly) && el.poly.length >= 3) ? el.poly.map((p) => Math.round((Number(p[0]) || 0) * 10) + ',' + Math.round((Number(p[1]) || 0) * 10)).join(';') : '', area: store.round(elAreaM2(el), 4), massKg: store.round(elMassKg(el), 2) });
      if (el.type === 'door') {
        const isFlap = el.doorType === 'flap' || el.hingeType === 'flap';
        if (isFlap) {
          // S158: front uchylny (klapa) - zawiasy klapowe, nie zwykle zawiasy 35 mm.
          hardware.flapHinge += el.hingeCount || 0;
          const liftT = normalizeLift(el.liftType);
          if (liftT) {
            const gk = el.groupId ? ('g:' + el.groupId) : ('e:' + el.id);
            if (!liftGroups.has(gk)) {
              liftGroups.add(gk);
              hardware[liftPriceKey(liftT)] += 1;
              hardware.liftStrut += liftStrutCount(liftT, el.width);
            }
          } else {
            hardware.gasLift += 2; // 2 silowniki gazowe na front uchylny (bez podnosnika Aventos)
          }
        } else {
          hardware.hinge += el.hingeCount || 0;
          if (el.hingeCount > 0) {
            const hm = pricing.hingeModel(el.hingeModel);
            hingeMap.set(hm.id, (hingeMap.get(hm.id) || 0) + (el.hingeCount || 0));
          }
        }
      }
      if (el.type === 'door' && el.doorType === 'sliding') { const ss = slidingSystemById(el.slideSystem); slidingMap.set(ss.id, (slidingMap.get(ss.id) || 0) + 1); }
      if (el.type === 'door') {
        const gId = normalizeGrille(el.ventGrille);
        if (gId) { const g = grilleTypeById(gId); hardware[g.priceKey] = (hardware[g.priceKey] || 0) + 1; }
        const lId = normalizeDoorLock(el.doorLock);
        if (lId) { const lk = lockTypeById(lId); hardware[lk.priceKey] = (hardware[lk.priceKey] || 0) + 1; }
        if (el.bumpers) hardware.bumper = (hardware.bumper || 0) + BUMPER_PER_DOOR;
        if (el.latch) hardware.latch = (hardware.latch || 0) + 1;
      }
      if (md && !isRamiakFront) {
        // S427: grubość z elementu także dla płyt poly (np. 300 mm) — materiał 'Biała (300 mm)', nie z definicji materiału (18 mm).
        const elT = Number(el.thickness) > 0 ? Number(el.thickness) : md.thickness;
        const customT = (el.isCountertop || el.tableTop || !!polyOutline(el)) && elT !== Number(md.thickness);
        const mKey = customT ? (md.id + '|' + elT) : md.id;
        const mTh = customT ? elT : md.thickness;
        if (!matMap.has(mKey)) matMap.set(mKey, { name: md.name, thickness: mTh, kind: md.kind, count: 0, area: 0, mass: 0 });
        const m = matMap.get(mKey);
        m.count++;
        m.area += elAreaM2(el); // S427: pole rzeczywistego obrysu (poly), nie obwiedni
        m.mass = (Number(m.mass) || 0) + elMassKg(el);
      }
    } else if (el.type === 'drawer') {
      const spec = runnerSpec(el);
      const dsys = spec.sys;
      const rLen = spec.length;
      const rKey = dsys.id + '|' + rLen;
      const rEntry = runnerMap.get(rKey);
      if (rEntry) rEntry.count++;
      else runnerMap.set(rKey, { id: dsys.id, length: rLen, count: 1 });
      if (el.dimsV === 2 && !dsys.metal) { const ck = el.connector === 'eccentric' ? 'eccentric' : 'confirmat'; hardware[ck] = (hardware[ck] || 0) + 12; if (ck === 'eccentric') addEccVariant(el.connectorVariant, 12); }
      if (el.dimsV === 2) {
        const dv = drawerDims(el);
        let sideIdx = 0;
        // S457: front szuflady może mieć materiał frontów (frontMaterial), a skrzynia zostaje na materiale korpusu.
        const frontMatId = el.frontMaterial || el.materialId;
        const frontMd = frontMatId !== el.materialId ? store.materialDef(frontMatId) : md;
        const pushPart = (kind, suffix, w, h, th, edges, part, partIndex, grainDir) => {
          const isFront = part === 'front';
          const partMd = isFront ? frontMd : md;
          const partMatId = partMd ? partMd.id : (isFront ? frontMatId : el.materialId);
          const partMatName = partMd ? partMd.name : matName;
          const partGrainDir = isFront ? (store.materialHasGrain(partMd) ? store.drawerFrontGrain(el) : null) : grainDir;
          const gd = (partGrainDir === 0 || partGrainDir === 90) ? partGrainDir : null;
          const grainLabel = gd == null ? '' : (gd === 90 ? t('p.grain.v') : t('p.grain.h'));
          const rowNr = 'P' + (++nr);
          const pCode = panelCode({ nr: rowNr, w: store.round(w, 1), h: store.round(h, 1), t: th }, { project: store.state && store.state.name });
          const hasEb = hasEdgeText(edges);
          rows.push({ nr: rowNr, code: pCode, edgeColor: hasEb ? resolveEdgeColor(el.edgeBanding || {}, partMatName) : '', edgeWidth: hasEb ? resolveEdgeWidth(el.edgeBanding || {}, th) : '', kind, name: el.name + ' — ' + suffix + (suffix === 'front' ? finishSuffix(el) : ''), w: store.round(w, 1), h: store.round(h, 1), t: th, mat: partMatName, matId: partMatId, grain: grainLabel, edges, runner: dsys.id, runnerLength: rLen, furniture: furn, elType: 'drawer', transform: el.transform, elId: el.id, part: part || suffix, partIndex: partIndex || 0, grainDir: gd });
          if (partMd) {
            const key = partMd.id + '|' + th;
            if (!matMap.has(key)) matMap.set(key, { name: partMd.name, thickness: th, kind: partMd.kind, count: 0, area: 0 });
            const m = matMap.get(key);
            m.count++; m.area += (w * h) / 1000000;
          }
        };
        pushPart(t('n.drawerFront'), 'front', dv.frontW, dv.frontH, dv.frontT, '4 krawędzie', 'front', 0, store.materialHasGrain(md) ? store.drawerFrontGrain(el) : null);
        if (!dv.metal) {
          pushPart(t('n.drawerSide'), 'bok', dv.boxDepth, dv.sideH, dv.sideT, 'góra + przód', 'bok', sideIdx++);
          pushPart(t('n.drawerSide'), 'bok', dv.boxDepth, dv.sideH, dv.sideT, 'góra + przód', 'bok', sideIdx++);
          if (dv.backH > 0) pushPart(t('n.drawerBack'), 'tył', dv.backW, dv.backH, dv.sideT, 'góra', 'tył', 0);
        }
        pushPart(t('n.drawerBottom'), 'dno', dv.bottomW, dv.bottomD, dv.bottomT, '—', 'dno', 0);
      } else {
        const rowNr = 'P' + (++nr);
        rows.push({ nr: rowNr, code: panelCode({ nr: rowNr, w: store.round(el.width, 1), h: store.round(el.height, 1), t: el.depth }, { project: store.state && store.state.name }), edgeColor: resolveEdgeColor(el.edgeBanding || {}, matName), edgeWidth: resolveEdgeWidth(el.edgeBanding || {}, el.frontThickness || 18), kind: t('n.drawer'), name: el.name, w: store.round(el.width, 1), h: store.round(el.height, 1), t: el.depth, mat: (el.frontMaterial && store.materialDef(el.frontMaterial) ? store.materialDef(el.frontMaterial).name : matName), matId: (el.frontMaterial || el.materialId), grain: '', edges: 'korpus + front · ' + dsys.name, runner: dsys.id, runnerLength: rLen, furniture: furn, elType: el.type, transform: el.transform, elId: el.id, part: 'whole', partIndex: 0, grainDir: null });
      }
    } else if (el.type === 'frame') {
      const rowNr = 'P' + (++nr);
      rows.push({ nr: rowNr, code: panelCode({ nr: rowNr, w: store.round(el.width, 1), h: store.round(el.height, 1), t: el.depth }, { project: store.state && store.state.name }), edgeColor: '', edgeWidth: '', kind: t('n.frame'), name: el.name, w: store.round(el.width, 1), h: store.round(el.height, 1), t: el.depth, mat: matName, matId: el.materialId, grain: '', edges: '', furniture: furn, elType: el.type, transform: el.transform, elId: el.id, part: 'frame', partIndex: 0, grainDir: null });
    } else if (isConnType(el.type)) {
      hardware[el.type] += 1;
      if (el.type === 'eccentric') addEccVariant(el.variant, 1);
      if (el.type === 'through') addThroughVariant(el.variant, 1);
    } else if (el.type === 'leg') {
      hardware.legs += 1;
    }
    if (el.type === 'appliance' && el.appliance === 'hanger') {
      // S458: wieszaki szafy (akcesoria w 3D) trafiają do BOM i instrukcji — wcześniej ich tam nie było.
      rows.push({ nr: 'I' + (++nInst), kind: t('n.hanger'), name: el.name, w: el.width, h: el.height, t: el.depth, mat: '—', matId: el.materialId, grain: '—', edges: '—', furniture: furn, elType: el.type, transform: el.transform, elId: el.id, part: 'install', partIndex: 0, grainDir: null });
    } else if (el.type === 'appliance' && el.appliance === 'metal-frame') {
      const mf = metalFramePlan(el);
      const metalMeta = { variant: mf.variant, color: mf.color, profile: mf.profile, profileLabel: mf.profileLabel, profileKind: mf.profileKind, width: mf.width, depth: mf.depth, height: mf.height, size: mf.size, wall: mf.wall, meters: mf.meters, kg: mf.kg, sku: mf.sku, topThickness: mf.topThickness, frameHeight: mf.frameHeight, inset: mf.inset, railLong: mf.railLong, railShort: mf.railShort, legLen: mf.legLen, topScrews: mf.topScrews, cuts: mf.cuts, sections: mf.sections };
      // S725: BOM jako lista cięć (90°) — belka długa / krótka / noga + przekrój; bez zbiorczego „stelaż X mb”. Punkt 0 (pierwsza pozycja) niesie plan ramy dla rysunku/instrukcji.
      mf.cuts.forEach((cutIt, ci) => {
        rows.push({ nr: 'I' + (++nInst), kind: t('bom.fittings'), name: t('metal.cut.' + cutIt.kind) + ' — ' + cutIt.len + ' mm (' + cutIt.angle + '°), ' + cutIt.qty + ' ' + t('bom.pieces') + ' — ' + mf.profileLabel, w: cutIt.len, h: mf.size, t: mf.size, depth: mf.size, mat: '—', matId: el.materialId, grain: '—', edges: '—', furniture: furn, elType: 'metalCut', transform: el.transform, elId: el.id, part: 'metal', partIndex: ci, grainDir: null, mechanism: ci === 0 ? 'metal-frame' : 'metal-frame-cut', metal: ci === 0 ? metalMeta : undefined, metalCut: { kind: cutIt.kind, len: cutIt.len, qty: cutIt.qty, angle: cutIt.angle } });
      });
      Object.keys(mf.hardware).forEach((k) => { hardware[k] = (hardware[k] || 0) + mf.hardware[k]; });
    } else if (el.type === 'appliance' && el.appliance === 'sink-pipes') {
      rows.push({ nr: 'I' + (++nInst), kind: t('bom.install'), name: t('kt.pipesBom'), w: el.width, h: el.height, t: el.depth, mat: '—', matId: el.materialId, grain: '—', edges: '—', furniture: furn, elType: el.type, transform: el.transform, elId: el.id, part: 'install', partIndex: 0, grainDir: null, install: 'sink-pipes' });
    } else if (el.type === 'appliance' && MECH_APP[el.appliance]) {
      // S569: mechanizmy narozne (karuzela/LeMans/Magic) jako pozycja BOM - dawniej tylko w okuciach.
      const mgk = el.groupId || ('el:' + el.id);
      if (!mechRowGroups.has(mgk)) {
        mechRowGroups.add(mgk);
        rows.push({ nr: 'I' + (++nInst), kind: t('bom.fittings'), name: el.name, w: el.width, h: el.height, t: 0, depth: el.depth, mat: '—', matId: el.materialId, grain: '—', edges: '—', furniture: furn, elType: el.type, transform: el.transform, elId: el.id, part: 'install', partIndex: 0, grainDir: null, mechanism: el.appliance });
      }
    } else if ((el.type === 'appliance' || el.type === 'model') && (el.kitchenRun || el.appliance === 'fridge-vent') && el.appliance !== 'hoker') {
      rows.push({ nr: 'A' + (++nAgd), kind: t('bom.agd'), name: el.name, w: el.width, h: el.height, t: 0, depth: el.depth, mat: '—', matId: el.materialId, grain: '—', edges: '—', furniture: furn, elType: el.type, transform: el.transform, elId: el.id, part: 'agd', partIndex: 0, grainDir: null });
    }
    if (el.type === 'appliance' && el.appliance === 'cargo-basket' && el.groupId) {
      const ck = el.cargoUnit ? (el.groupId + '#' + el.cargoUnit) : el.groupId; // S671: osobny komplet cargo na każdą szafkę
      cargoGroups.add(ck);
      const ci = cargoInfo.get(ck) || {};
      if (el.cargoMaxima) ci.maxima = true;
      if (el.cargoTall) ci.tall = true;
      if (Number(el.cargoWidth) > 0) ci.width = Number(el.cargoWidth);
      cargoInfo.set(ck, ci);
    }
    if (el.type === 'appliance' && el.appliance === 'waste-bin' && el.groupId) {
      wasteGroups.add(el.groupId);
      const wi = wasteInfo.get(el.groupId) || { config: '2x30' };
      if (el.wasteConfig === '2x15' || el.wasteConfig === '3x15') wi.config = el.wasteConfig;
      wasteInfo.set(el.groupId, wi);
    }
    if (el.type === 'appliance') {
      const mgid = el.groupId || ('el:' + el.id);
      if (el.appliance === 'carousel' || el.appliance === 'lemans' || el.appliance === 'lemans2' || el.appliance === 'magic-corner' || el.appliance === 'magic2-rear') mechSizeForGroup(mgid, el);
      if (el.appliance === 'carousel') carouselGroups.add(mgid);
      else if (el.appliance === 'lemans' || el.appliance === 'lemans2') lemansGroups.add(mgid);
      else if (el.appliance === 'magic-corner' || el.appliance === 'magic2-rear') magicGroups.add(mgid);
    }
    if (el.type === 'appliance' && el.appliance === 'dish-drainer') hardware.ociekacz += 1;
    if (el.type === 'appliance' && el.appliance === 'reling') hardware.reling += 1;
    if (el.type === 'appliance' && el.appliance === 'hoker') hardware.hoker = (hardware.hoker || 0) + 1; // S236: hokery barowe (akcesoria)
    if (el.type === 'appliance' && el.appliance === 'gas-lift') hardware.gasLift += 1; // siłownik gazowy stelaża podnoszonego (łóżko)
    if (el.handle !== false && ((el.type === 'door' && el.doorType !== 'sliding') || el.type === 'drawer')) {
      const hs = handleEntryFor(el, handleMode);
      if (hs.type !== 'none') {
        handleMap.set(hs.id, (handleMap.get(hs.id) || 0) + 1);
        if (hs.precise && hs.precise.cut) handleCutMap.set(hs.id, (handleCutMap.get(hs.id) || 0) + handleCutLength(hs, el));
      }
    }
  });
  if (cargoGroups.size) cargoGroups.forEach((gid) => { const key = cargoHardwareKey(gid, cargoInfo); hardware[key] = (hardware[key] || 0) + 1; });
  if (wasteGroups.size) wasteGroups.forEach((gid) => { const key = wasteHardwareKey(gid, wasteInfo); hardware[key] = (hardware[key] || 0) + 1; });
  // S233/S582 (K-12): mechanizmy narożne — 900x900 i osobno 128x60 (wlasne SKU i ceny)
  if (carouselGroups.size) carouselGroups.forEach((gid) => { const k = mechSizeMap.get(gid) === '128' ? 'karuzela34_128' : 'karuzela34'; hardware[k] = (hardware[k] || 0) + 1; });
  if (lemansGroups.size) lemansGroups.forEach((gid) => { const k = mechSizeMap.get(gid) === '128' ? 'lemans_128' : 'lemans'; hardware[k] = (hardware[k] || 0) + 1; });
  if (magicGroups.size) magicGroups.forEach((gid) => { const k = mechSizeMap.get(gid) === '128' ? 'magicCorner_128' : 'magicCorner'; hardware[k] = (hardware[k] || 0) + 1; });
  Object.assign(hardware, lightingCounts(store.state.elements, scopeSet));
  if (!scopeSet) store.state.hardware.forEach((h) => { hardware[h.type] = (hardware[h.type] || 0) + h.count; });
  // S169: 2 kołki meblowe Ø8×30 do każdego mimośrodu (do pary z mimośrodem)
  hardware.dowel = 2 * (Number(hardware.eccentric) || 0) + (Number(hardware.dowel) || 0);
  // mapy wierceń per płyta (te same pozycje co otwory CSG w scenie 3D)
  let drillMap = {};
  try { drillMap = computeDrilling(store.state.elements, scopeSet, { groups: store.state.groups, handleMode }); } catch (e) { console.warn('drilling:', e); }
  // S162: wkręty do prowadnic 4×16 — liczba 1:1 z otworami typu runner (Ø5)
  hardware.runnerScrew = countRunnerHoles(drillMap);
  rows.forEach((r) => {
    r.holes = [];
    const d = r.elId ? drillMap[r.elId] : null;
    if (!d) return;
    if (d.drawer) {
      if (r.part === 'front') r.holes = d.drawer.front || [];
      else if (r.part === 'bok') r.holes = (r.partIndex === 1 ? d.drawer.side2 : d.drawer.side1) || [];
      else if (r.part === 'tył') r.holes = d.drawer.back || [];
      else if (r.part === 'dno') r.holes = d.drawer.bottom || [];
      else r.holes = d.whole || [];
    } else r.holes = d.whole || [];
  });
  return { rows, hardware, eccentricVariants: Array.from(eccVariants.entries()), throughVariants: Array.from(throughVariants.entries()), materials: Array.from(matMap.values()), runners: sortRunners(Array.from(runnerMap.values())), sliding: Array.from(slidingMap.entries()), handles: Array.from(handleMap.entries()), handleCuts: Array.from(handleCutMap.entries()), hinges: Array.from(hingeMap.entries()) };
}

// S431/S480: grupuje identyczne formatki (wymiary + materiał + okleina + usłojenie + kształt/łączenia) w wiersz ×N.
// S480: scala również jednakowe formatki z różnych mebli (bez nazwy mebla w kluczu), ale zachowuje listę elIds
// i pełne rozwinięcie pozycji (Nr + Kod z panel-ids) — spójne z rozkrojem i etykietami cięcia.
export function groupRows(rows) {
  const map = new Map();
  rows.forEach((r) => {
    const key = [
      r.w, r.h, r.t, r.mat, r.matId || '', r.grain, r.grainDir == null ? '' : r.grainDir,
      r.edges || '', r.edgeColor || '', r.edgeWidth || '', r.edgeProfile || '', r.backGroove ? 1 : 0,
      r.elType || '', r.part || '', r.shape || '', r.section || '', (r.joints || []).join(','), r.jointCount || 0,
      r.polyKey || '', r.monolith ? 1 : 0
    ].join('|');
    const piece = { nr: r.nr || '', code: r.code || '', elId: r.elId || '', name: r.name || '' };
    const hit = map.get(key);
    if (hit) {
      hit.qty++;
      if (hit.names.indexOf(r.name) < 0) { hit.names.push(r.name); hit.name = hit.names.join(' / '); }
      if (r.code && hit.codes.indexOf(r.code) < 0) hit.codes.push(r.code);
      if (r.nr) hit.nrs.push(r.nr);
      if (r.elId && hit.elIds.indexOf(r.elId) < 0) hit.elIds.push(r.elId);
      hit.items.push(piece);
    } else {
      map.set(key, Object.assign({}, r, {
        qty: 1, names: [r.name],
        codes: r.code ? [r.code] : [],
        nrs: r.nr ? [r.nr] : [],
        elIds: r.elId ? [r.elId] : [],
        items: [piece]
      }));
    }
  });
  return Array.from(map.values()).map((r) => {
    delete r.names;
    if (r.codes && r.codes.length) r.code = r.codes.length > 1 ? (r.codes[0] + ' …') : r.codes[0];
    return r;
  });
}
// S431: domyślnie grupuj identyczne płyty (×N) w liście/HTML/tekście/CSV; false = widok per-sztuka.
function rowsGrouped(r, grouped) { return grouped === false ? r.rows : groupRows(r.rows); }

// S467: audyt wierceń dla zakresu BOM (wszystko albo zaznaczenie).
function drillAuditForScope(scope) {
  const scopeSet = store.scopeIds ? store.scopeIds(scope) : null;
  const els = (store.state.elements || []).filter((e) => e && (!scopeSet || scopeSet.has(e.id)));
  try { return drillAudit(els); } catch (e) { return { issues: [], holes: 0, warnings: 0, counts: { holes: 0, warnings: 0, dowelMissing: 0, dowelConnectors: 0, throughClipped: 0, nearEdge: 0 } }; }
}

export function bomHTML(grouped, scope, opts) {
  const grp = grouped !== false;
  const r = computeBOM(scope);
  const rows = rowsGrouped(r, grouped);
  if (!rows.length) return '<p>' + t('bom.empty') + '</p>';
  let html = docHeaderHTML(scope, opts) + '<p class="bom-audit" style="margin:0 0 8px;opacity:.85">🔎 ' + store.escapeHtml(drillAuditSummary(drillAuditForScope(scope))) + '</p>';
  html += '<table class="bom"><thead><tr><th>Nr</th>';
  if (grp) html += '<th>' + t('bom.qty') + '</th>';
  html += '<th>' + t('bom.element') + '</th><th>' + t('bom.name') + '</th><th>' + t('bom.furniture') + '</th><th>' + t('bom.width') + '</th><th>' + t('bom.height') + '</th><th>' + t('bom.thickness') + '</th><th>' + t('bom.material') + '</th><th>' + t('bom.grain') + '</th><th>' + t('bom.edges') + '</th></tr></thead><tbody>';
  rows.forEach((x) => {
    const gi = (grp && (x.qty || 1) > 1 && Array.isArray(x.items)) ? x.items : [];
    const eids = Array.isArray(x.elIds) ? x.elIds : (x.elId ? [x.elId] : []);
    const mtxt = gi.map((it) => (it.nr || '') + ' · ' + (it.elId || '') + (it.code ? ' · ' + it.code : '')).join(' | ');
    html += '<tr' + (eids.length > 1 ? ' data-el-ids="' + store.escapeHtml(eids.join(',')) + '" title="' + store.escapeHtml(mtxt) + '"' : '') + '><td>' + (x.nr || '—') + (x.code ? ' <small class="bom-code">' + store.escapeHtml(x.code) + '</small>' : '') + '</td>';
    if (grp) html += '<td>' + (x.qty || 1) + '</td>';
    html += '<td>' + store.escapeHtml(x.kind) + '</td><td>' + store.escapeHtml(x.name) + (gi.length ? ' <small class="bom-elids">' + store.escapeHtml(gi.map((it) => (it.nr || '') + ':' + (it.elId || '') + (it.code ? ':' + it.code : '')).join(', ')) + '</small>' : '') + (x.poly ? ' <small>' + store.escapeHtml(polyInfoText(x)) + '</small>' : '') + '</td><td>' + store.escapeHtml(x.furniture) + '</td><td>' + x.w + '</td><td>' + x.h + '</td><td>' + rowDimT(x) + '</td><td>' + store.escapeHtml(x.mat) + '</td><td>' + (x.grain || '—') + '</td><td>' + store.escapeHtml(x.edges || '') + (x.edgeColor ? ' · ' + store.escapeHtml(x.edgeColor) + ' ' + x.edgeWidth + ' mm' : '') + '</td></tr>';
  });
  html += '</tbody></table>';

  const hw = [];
  const skuTag = (sku) => (sku ? ' [SKU: ' + store.escapeHtml(sku) + ']' : '');
  Object.keys(r.hardware).forEach((k) => {
    if (!(r.hardware[k] > 0)) return;
    const sku = hardwareSku(k);
    hw.push(t('hw.' + k) + ': ' + r.hardware[k] + ' ' + t(isMetalMbKey(k) ? 'bom.unit.mb' : 'bom.pieces') + skuTag(sku));
  });
  if (r.eccentricVariants && r.eccentricVariants.length) hw.push(t('bom.eccVariants') + ': ' + r.eccentricVariants.map(([id, cnt]) => { const v = eccentricVariant(id); return 'Ø' + v.camDia + '×' + v.boltLen + ' mm: ' + cnt + ' ' + t('bom.pieces') + skuTag(eccentricSku(id)); }).join(', '));
  if (r.throughVariants && r.throughVariants.length) hw.push(t('bom.throughVariants') + ': ' + r.throughVariants.map(([id, cnt]) => { const v = throughVariant(id); return 'M' + v.boltDia + '×' + v.length + ' mm: ' + cnt + ' ' + t('bom.pieces') + skuTag(throughSku(id)); }).join(', '));
  if (r.hinges && r.hinges.length) hw.push(t('bom.hinges') + ': ' + r.hinges.map(([id, cnt]) => { const m = pricing.hingeModel(id); return cnt + ' ' + t('bom.pieces') + ' ' + store.escapeHtml(m.name) + skuTag(hingeSku(m)); }).join(', '));
  if (r.runners && r.runners.length) hw.push(t('bom.runners') + ': ' + r.runners.map((x) => x.count + ' ' + t('bom.pairs') + ' ' + store.escapeHtml(runnerLabel(x)) + skuTag(runnerSku(x.id, x.length))).join(', '));
  if (r.sliding && r.sliding.length) hw.push(t('bom.sliding') + ': ' + r.sliding.map(([id, cnt]) => cnt + ' ' + t('bom.leaves') + ' ' + store.escapeHtml(slidingSystemById(id).name) + skuTag(slidingSku(id))).join(', '));
  if (r.handles && r.handles.length) hw.push(t('bom.handles') + ': ' + r.handles.map(([id, cnt]) => cnt + ' ' + t('bom.pieces') + ' ' + store.escapeHtml(handleById(id).name) + skuTag(handleSku(id))).join(', '));
  html += '<h3 style="margin-top:16px">' + t('bom.fittings') + '</h3><p>' + (hw.length ? hw.join(' &nbsp;•&nbsp; ') : t('bom.none')) + '</p>';

  if (r.materials.length) {
    html += '<h3>' + t('bom.materials') + '</h3><table class="bom"><thead><tr><th>' + t('bom.material') + '</th><th>' + t('bom.type') + '</th><th>' + t('bom.thickness') + '</th><th>' + t('bom.boardCount') + '</th><th>' + t('bom.area') + '</th><th>' + t('bom.mass') + '</th></tr></thead><tbody>';
    r.materials.forEach((m) => {
      html += '<tr><td>' + store.escapeHtml(m.name) + '</td><td>' + (m.kind === 'wood' ? t('bom.wood') : t('bom.plain')) + '</td><td>' + m.thickness + '</td><td>' + m.count + '</td><td>' + store.round(m.area, 3) + '</td><td>' + store.round(m.mass || 0, 2) + '</td></tr>';
    });
    html += '</tbody></table>';
  }
  return html;
}

export function bomText(grouped, scope, opts) {
  const grp = grouped !== false;
  const r = computeBOM(scope);
  const rows = rowsGrouped(r, grouped);
  const dm = documentMeta(scope, opts);
  const L = [t('doc.document') + ': ' + dm.note, (dm.company ? t('doc.company') + ': ' + dm.company : ''), t('doc.date') + ': ' + dm.date + ' | ' + t('doc.version') + ': ' + dm.version + ' | ' + t('doc.audience') + ': ' + t(dm.mode === 'workshop' ? 'doc.mode.workshop' : 'doc.mode.client'), t('bom.titleText') + store.state.name, drillAuditSummary(drillAuditForScope(scope)), ''];
  rows.forEach((x) => {
    const q = grp && (x.qty || 1) > 1 ? ' ×' + x.qty : '';
    const xInfo = grp && (x.qty || 1) > 1 && Array.isArray(x.items) && x.items.length ? ' | ' + t('bom.elIds') + ': ' + x.items.map((it) => (it.nr || '') + '=' + (it.elId || '') + (it.code ? ' (' + it.code + ')' : '')).join(', ') : '';
    L.push(x.kind + ': ' + x.name + q + ' — ' + x.w + ' x ' + x.h + ' x ' + rowDimT(x) + ' mm | ' + x.mat + ' | ' + x.furniture + ' | ' + t('bom.grainLabel') + ': ' + (x.grain || '—') + ' | ' + t('bom.edgesLabel') + ': ' + (x.edges || '—') + (x.edgeColor ? ' (' + x.edgeColor + ' ' + x.edgeWidth + ' mm)' : '') + (x.code ? ' | ' + t('bom.code') + ': ' + x.code : '') + (x.poly ? ' | ' + polyInfoText(x) : '') + xInfo);
  });
  L.push('');
  L.push(t('bom.fittings') + ':');
  const skuTxt = (sku) => (sku ? ' [SKU: ' + sku + ']' : '');
  Object.keys(r.hardware).forEach((k) => { if (r.hardware[k] > 0) L.push('  ' + t('hw.' + k) + ': ' + r.hardware[k] + ' ' + t(isMetalMbKey(k) ? 'bom.unit.mb' : 'bom.pieces') + skuTxt(hardwareSku(k))); });
  if (r.eccentricVariants && r.eccentricVariants.length) L.push('  ' + t('bom.eccVariants') + ': ' + r.eccentricVariants.map(([id, cnt]) => { const v = eccentricVariant(id); return 'Ø' + v.camDia + '×' + v.boltLen + ' mm: ' + cnt + skuTxt(eccentricSku(id)); }).join(', '));
  if (r.throughVariants && r.throughVariants.length) L.push('  ' + t('bom.throughVariants') + ': ' + r.throughVariants.map(([id, cnt]) => { const v = throughVariant(id); return 'M' + v.boltDia + '×' + v.length + ' mm: ' + cnt + skuTxt(throughSku(id)); }).join(', '));
  if (r.hinges && r.hinges.length) (r.hinges).forEach(([id, cnt]) => { const m = pricing.hingeModel(id); L.push('  ' + t('bom.hinges') + ': ' + cnt + ' ' + t('bom.pieces') + ' ' + m.name + skuTxt(hingeSku(m))); });
  (r.runners || []).forEach((x) => L.push('  ' + t('bom.runners') + ': ' + x.count + ' ' + t('bom.pairs') + ' ' + runnerLabel(x) + skuTxt(runnerSku(x.id, x.length))));
  (r.sliding || []).forEach(([id, cnt]) => L.push('  ' + t('bom.sliding') + ': ' + cnt + ' ' + t('bom.leaves') + ' ' + slidingSystemById(id).name + skuTxt(slidingSku(id))));
  (r.handles || []).forEach(([id, cnt]) => L.push('  ' + t('bom.handles') + ': ' + cnt + ' ' + t('bom.pieces') + ' ' + handleById(id).name + skuTxt(handleSku(id))));
  if (r.materials.length) {
    L.push('');
    L.push(t('bom.materials') + ':');
    r.materials.forEach((m) => L.push('  ' + m.name + ' (' + m.thickness + ' mm): ' + m.count + ' ' + t('bom.boardCount').toLowerCase() + ', ' + store.round(m.area, 3) + ' m², ' + store.round(m.mass || 0, 2) + ' kg'));
  }
  return L.join('\n');
}

export function bomCSV(grouped, scope, opts) {
  const grp = grouped !== false;
  const r = computeBOM(scope);
  const rows = rowsGrouped(r, grouped);
  const dm = documentMeta(scope, opts);
  const L = docHeaderCSV(scope, opts).concat(['', boardCsvHeader(grp, dm)]);
  rows.forEach((x) => {
    const ids = Array.isArray(x.elIds) ? x.elIds : (x.elId ? [x.elId] : []);
    const nrs = Array.isArray(x.nrs) ? x.nrs : (x.nr ? [x.nr] : []);
    const codes = Array.isArray(x.codes) ? x.codes : (x.code ? [x.code] : []);
    L.push([grp ? (x.qty || 1) : 1, x.kind, x.name, x.furniture, x.w, x.h, rowDimT(x), x.mat, x.grain, x.edges, x.poly ? 'tak' : '', x.poly ? x.polyVerts : '', x.poly ? store.round(x.area, 4) : '', x.poly ? store.round(x.massKg, 2) : '', x.code || '', x.edgeColor || '', x.edgeWidth || ''].concat(grp ? [ids.join(', '), nrs.join(', '), codes.join(', ')] : []).join(';'));
  });
  L.push('');
  L.push(dm.mode === 'client' ? t('doc.csv.fittings') : 'Okucia;Ilosc;SKU');
  Object.keys(r.hardware).forEach((k) => { if (r.hardware[k] > 0) L.push(store.HW_NAMES[k] + ';' + r.hardware[k] + ';' + hardwareSku(k)); });
  (r.eccentricVariants || []).forEach(([id, cnt]) => { const v = eccentricVariant(id); L.push(t('bom.eccVariants') + ' Ø' + v.camDia + '×' + v.boltLen + ' mm;' + cnt + ';' + eccentricSku(id)); });
  (r.throughVariants || []).forEach(([id, cnt]) => { const v = throughVariant(id); L.push(t('bom.throughVariants') + ' M' + v.boltDia + '×' + v.length + ' mm;' + cnt + ';' + throughSku(id)); });
  (r.hinges || []).forEach(([id, cnt]) => { const m = pricing.hingeModel(id); L.push(m.name + ';' + cnt + ';' + hingeSku(m)); });
  (r.runners || []).forEach((x) => L.push(runnerLabel(x) + ';' + x.count + ';' + runnerSku(x.id, x.length)));
  (r.sliding || []).forEach(([id, cnt]) => L.push(slidingSystemById(id).name + ';' + cnt + ';' + slidingSku(id)));
  (r.handles || []).forEach(([id, cnt]) => L.push(handleById(id).name + ';' + cnt + ';' + handleSku(id)));
  // S467: nagłówek + wiersz audytu wierceń (licznik otworów i ostrzeżeń: kołki / przelotowe / krawędź).
  const da = drillAuditForScope(scope);
  const dc = da.counts || {};
  L.push('');
  L.push(dm.mode === 'client' ? t('doc.csv.audit') : 'Audyt wiercen;Otwory;Ostrzezenia;Kolek mimosrodu;Przelotowe przyciete;Otwory przy krawedzi');
  L.push(['', da.holes || 0, da.warnings || 0, dc.dowelMissing || 0, dc.throughClipped || 0, dc.nearEdge || 0].join(';'));
  return L.join('\n');
}

function rowDimT(x) { return x && x.depth != null ? x.depth : x.t; }
function edgeLenMm(el) {
  if (el.noEdgeBands) return 0;
  if ((el.type === 'panel' || el.type === 'door') && !el.light) {
    const eb = el.edgeBanding || {};
    const w = Number(el.width) || 0, h = Number(el.height) || 0;
    let len = 0;
    if (eb.top) len += w;
    if (eb.bottom) len += w;
    if (eb.left) len += h;
    if (eb.right) len += h;
    return len;
  }
  if (el.type === 'drawer') {
    if (el.dimsV === 2) {
      const dv = drawerDims(el);
      let len = 2 * (dv.frontW + dv.frontH);
      if (!dv.metal) { len += 2 * 2 * (dv.boxDepth + dv.sideH); if (dv.backH > 0) len += 2 * dv.backW; }
      return len;
    }
    const w = Number(el.width) || 0, h = Number(el.height) || 0;
    return 2 * (w + h);
  }
  return 0;
}

function countDrillHoles(drillMap) {
  let n = 0;
  Object.keys(drillMap || {}).forEach((k) => {
    const d = drillMap[k];
    if (!d) return;
    if (d.drawer) {
      ['front', 'side1', 'side2', 'back', 'bottom'].forEach((key) => { if (Array.isArray(d.drawer[key])) n += d.drawer[key].length; });
    } else if (Array.isArray(d.whole)) n += d.whole.length;
  });
  return n;
}

// S162: liczba otworów prowadnic (typ 'runner') w mapie wierceń jednego elementu / całego projektu.
function countRunnerHolesEntry(d) {
  if (!d) return 0;
  let n = 0;
  const add = (arr) => { (arr || []).forEach((h) => { if (h && h.type === 'runner') n++; }); };
  if (d.drawer) ['front', 'side1', 'side2', 'back', 'bottom'].forEach((key) => add(d.drawer[key]));
  else add(d.whole);
  return n;
}
function countRunnerHoles(drillMap) {
  let n = 0;
  Object.keys(drillMap || {}).forEach((k) => { n += countRunnerHolesEntry(drillMap[k]); });
  return n;
}

// S349: opts.labor === false liczy wycenę bez robocizny (DIY) — domyślnie robocizna włączona.
export function pricingTotals(scope, opts) {
  const o = opts || {};
  const laborOff = o.labor === false;
  const scopeSet = store.scopeIds ? store.scopeIds(scope) : null;
  const handleMode = store.getEffectiveHandleMode ? store.getEffectiveHandleMode() : (store.state && store.state.handleMode); // S387 + S603
  let matCost = 0;
  let hingeCost = 0;
  let runnerCost = 0;
  let slidingCost = 0;
  let handleCost = 0;
  let machiningCost = 0; // S620: obróbka frontów (fazowanie/zaokrąglenie krawędzi, frezowanie pola, rama ramiaka)
  const hw = { confirmat: 0, eccentric: 0, through: 0, flapHinge: 0, suspension: 0, suspensionRail: 0, wallPlug: 0, wallScrew: 0, legs: 0, gasLift: 0, liftStrut: 0, aventosHk: 0, aventosHl: 0, aventosHf: 0, ociekacz: 0, reling: 0, grilleK1: 0, grilleK2: 0, grilleK3: 0, lockSiso: 0, lockGtv: 0, lockMaster: 0, latch: 0, bumper: 0, runnerScrew: 0, dowel: 0, shelfPin: 0 };
  const liftGroupsP = new Set();
  const lightCountsP = lightingCounts(store.state.elements, scopeSet);
  Object.assign(hw, lightCountsP);
  let eccentricCost = 0;
  let throughCost = 0;
  let throughElCount = 0;
  const matItemsMap = new Map();
  const addMatItem = (md, th, area) => {
    if (!md || !(area > 0)) return;
    const t2 = Math.round(Number(th) || md.thickness || 18);
    const key = md.id + '|' + t2;
    const priceM2 = pricing.boardPriceM2(md);
    let it = matItemsMap.get(key);
    if (!it) { it = { key, name: md.name, thickness: t2, qty: 0, unit: t('shop.unit.m2'), unitPrice: Math.round(priceM2 * 100) / 100, amount: 0 }; matItemsMap.set(key, it); }
    it.qty += area;
    it.amount += area * priceM2;
  };
  const eccCnt = new Map();
  const addEcc = (cnt, vid, gid) => {
    const v = eccentricVariant(vid);
    hw.eccentric += cnt;
    const amt = cnt * pricing.eccentricPrice(v.id);
    eccentricCost += amt;
    addGroupCost(gid, amt);
    eccCnt.set(v.id, (eccCnt.get(v.id) || 0) + cnt);
  };
  const throughCnt = new Map();
  const addThrough = (cnt, vid, gid) => {
    const v = throughVariant(vid);
    hw.through += cnt;
    throughElCount += cnt;
    const amt = cnt * pricing.throughPrice(v.id);
    throughCost += amt;
    addGroupCost(gid, amt);
    throughCnt.set(v.id, (throughCnt.get(v.id) || 0) + cnt);
  };
  const hingeCnt = new Map();
  const runnerCnt = new Map();
  const slidingCnt = new Map();
  const handleCnt = new Map();
  const handleCutCnt = new Map();
  const runnerMapP = new Map();
  const cargoGroupsP = new Set();
  const wasteGroupsP = new Set();
  const carouselGroupsP = new Set();
  const lemansGroupsP = new Set();
  const magicGroupsP = new Set();
  const mechSizeMapP = new Map();
  const mechSizeForGroupP = (gid, el) => {
    if (mechSizeMapP.has(gid)) return mechSizeMapP.get(gid);
    const g = (store.state.groups || []).find((x) => x && x.id === gid);
    const kind = g ? ((g.assembly && g.assembly.kind) || g.kitchenKind || '') : '';
    let sz;
    if (/^szafka-narozna-128/.test(kind)) sz = '128';
    else if (/^szafka-narozna$/.test(kind)) sz = '900';
    else sz = (el && Math.max(Number(el.width) || 0, Number(el.depth) || 0) <= 600) ? '128' : '900';
    mechSizeMapP.set(gid, sz);
    return sz;
  };
  const cargoInfoP = new Map();
  const wasteInfoP = new Map();
  // Koszt bezpośredni per mebel (klucz: groupId; '' = luźne elementy/wspólne).
  const groupCost = new Map();
  const addGroupCost = (gid, amount) => {
    const v = Number(amount) || 0;
    if (!v) return;
    const key = gid || '';
    groupCost.set(key, (groupCost.get(key) || 0) + v);
  };
  const panelByGroup = new Map();
  const addPanel = (gid, n) => {
    const key = gid || '';
    panelByGroup.set(key, (panelByGroup.get(key) || 0) + (Number(n) || 0));
  };
  const edgeByGroup = new Map();
  const addEdge = (gid, mm) => {
    const v = Number(mm) || 0;
    if (!v) return;
    const key = gid || '';
    edgeByGroup.set(key, (edgeByGroup.get(key) || 0) + v);
  };
  let panelCount = 0;
  let edgeMm = 0;
  store.state.elements.forEach((el) => {
    if (scopeSet && !scopeSet.has(el.id)) return;
    if (isDecorFurniture(el)) return; // S599: dekoracje ruchome poza wyceną materiału/okuć
    const md = store.materialDef(el.materialId);
    if (md && ['panel', 'door', 'drawer', 'frame'].indexOf(el.type) >= 0 && !el.light) {
      const isRamiakP = (el.type === 'door' || el.type === 'panel') && normalizeFrontStyle(el.frontStyle) === 'ramiak' && !el.glassFront;
      if (isRamiakP) {
        // S620: ramiak — materiał ramy (4 listwy z płyty frontu) + płycina MDF 6 mm osobno.
        const sp = ramiakParts(el.width, el.height, el.thickness || 18);
        let barArea = 0; sp.bars.forEach((b) => { barArea += (b.w * b.h) / 1e6; });
        const paneArea = (sp.panel.w * sp.panel.h) / 1e6;
        const barAmt = barArea * pricing.boardPriceM2(md);
        const mdfMd = store.materialDef(RAMIAK_PANEL_MAT);
        const panAmt = mdfMd ? paneArea * pricing.boardPriceM2(mdfMd) : 0;
        matCost += barAmt + panAmt;
        addGroupCost(el.groupId, barAmt + panAmt);
        addMatItem(md, el.thickness || md.thickness, barArea);
        if (mdfMd) addMatItem(mdfMd, sp.panel.t, paneArea);
        panelCount += 5;
        addPanel(el.groupId, 5);
        const elEdge = edgeLenMm(el);
        edgeMm += elEdge;
        addEdge(el.groupId, elEdge);
      } else {
        const area = elAreaM2(el); // S427: poly liczy pole obrysu, nie obwiedni
        const matAmt = area * pricing.boardPriceM2(md);
        matCost += matAmt;
        addGroupCost(el.groupId, matAmt);
        addMatItem(md, el.type === 'drawer' ? (el.frontThickness || md.thickness) : (el.thickness || md.thickness), area);
        panelCount++;
        addPanel(el.groupId, 1);
        const elEdge = edgeLenMm(el);
        edgeMm += elEdge;
        addEdge(el.groupId, elEdge);
        // S178: 4 bolce podpółkowe na półkę (koszt w cenie okuć)
        if (isShelfPanel(el)) {
          hw.shelfPin += 4;
          addGroupCost(el.groupId, 4 * (pricing.PRICES.hardware.shelfPin || 0));
        }
      }
    }
    {
      const machAmt = frontMachiningCost(el);
      if (machAmt > 0) { machiningCost += machAmt; addGroupCost(el.groupId, machAmt); }
    }
    if (el.type === 'appliance' && el.appliance === 'cargo-basket' && el.groupId) {
      const ckP = el.cargoUnit ? (el.groupId + '#' + el.cargoUnit) : el.groupId; // S671
      cargoGroupsP.add(ckP);
      const ci = cargoInfoP.get(ckP) || {};
      if (el.cargoMaxima) ci.maxima = true;
      if (el.cargoTall) ci.tall = true;
      if (Number(el.cargoWidth) > 0) ci.width = Number(el.cargoWidth);
      cargoInfoP.set(ckP, ci);
    }
    if (el.type === 'appliance' && el.appliance === 'waste-bin' && el.groupId) {
      wasteGroupsP.add(el.groupId);
      const wi = wasteInfoP.get(el.groupId) || { config: '2x30' };
      if (el.wasteConfig === '2x15' || el.wasteConfig === '3x15') wi.config = el.wasteConfig;
      wasteInfoP.set(el.groupId, wi);
    }
    if (el.type === 'appliance' && el.appliance === 'metal-frame') {
      const mfP = metalFramePlan(el);
      Object.keys(mfP.hardware).forEach((k) => { const qty = mfP.hardware[k]; hw[k] = (hw[k] || 0) + qty; addGroupCost(el.groupId, qty * (pricing.PRICES.hardware[k] || 0)); });
    }
    if (el.type === 'appliance') {
      const mgid = el.groupId || ('el:' + el.id);
      if (el.appliance === 'carousel' || el.appliance === 'lemans' || el.appliance === 'lemans2' || el.appliance === 'magic-corner' || el.appliance === 'magic2-rear') mechSizeForGroupP(mgid, el);
      if (el.appliance === 'carousel') carouselGroupsP.add(mgid);
      else if (el.appliance === 'lemans' || el.appliance === 'lemans2') lemansGroupsP.add(mgid);
      else if (el.appliance === 'magic-corner' || el.appliance === 'magic2-rear') magicGroupsP.add(mgid);
    }
    if (el.type === 'appliance' && el.appliance === 'dish-drainer') { hw.ociekacz += 1; addGroupCost(el.groupId, pricing.PRICES.hardware.ociekacz || 0); }
    if (el.type === 'appliance' && el.appliance === 'reling') { hw.reling += 1; addGroupCost(el.groupId, pricing.PRICES.hardware.reling || 0); }
    if (el.type === 'appliance' && el.appliance === 'hoker') { hw.hoker = (hw.hoker || 0) + 1; addGroupCost(el.groupId, pricing.PRICES.hardware.hoker || 0); } // S236: hokery barowe
    if (el.type === 'appliance' && el.appliance === 'gas-lift') { hw.gasLift += 1; addGroupCost(el.groupId, pricing.PRICES.hardware.gasLift || 0); } // siłownik gazowy stelaża podnoszonego (łóżko)
    if (el.handle !== false && ((el.type === 'door' && el.doorType !== 'sliding') || el.type === 'drawer')) {
      const hs = handleEntryFor(el, handleMode);
      if (hs.type !== 'none') {
        const handleAmt = pricing.handlePrice(hs, el) || 0;
        handleCost += handleAmt;
        addGroupCost(el.groupId, handleAmt);
        handleCnt.set(hs.id, (handleCnt.get(hs.id) || 0) + 1);
        if (hs.precise && hs.precise.cut) handleCutCnt.set(hs.id, (handleCutCnt.get(hs.id) || 0) + handleCutLength(hs, el));
      }
    }
    if (el.type === 'confirmat') { hw.confirmat++; addGroupCost(el.groupId, pricing.PRICES.hardware.confirmat || 0); }
    else if (el.type === 'eccentric') addEcc(1, el.variant, el.groupId);
    else if (el.type === 'through') addThrough(1, el.variant, el.groupId);
    else if (el.type === 'leg') { hw.legs++; addGroupCost(el.groupId, pricing.PRICES.hardware.legs || 0); }
    else if (el.type === 'drawer') {
      const specP = runnerSpec(el);
      const dsysP = specP.sys;
      const rPriceP = pricing.runnerPrice(dsysP, specP.length) || 0;
      runnerCost += rPriceP;
      addGroupCost(el.groupId, rPriceP);
      const rKeyP = dsysP.id + '|' + specP.length;
      const rEntryP = runnerMapP.get(rKeyP);
      if (rEntryP) rEntryP.count++;
      else runnerMapP.set(rKeyP, { id: dsysP.id, length: specP.length, count: 1, unitPrice: rPriceP });
      runnerCnt.set(dsysP.id, (runnerCnt.get(dsysP.id) || 0) + 1);
      if (el.dimsV === 2 && !dsysP.metal) { const ck = el.connector === 'eccentric' ? 'eccentric' : 'confirmat'; if (ck === 'eccentric') addEcc(12, el.connectorVariant, el.groupId); else { hw.confirmat += 12; addGroupCost(el.groupId, 12 * (pricing.PRICES.hardware.confirmat || 0)); } }
      if (el.dimsV === 2) {
        const dv = drawerDims(el);
        let extraArea = 0, extraCount = 0;
        if (!dv.metal) {
          const sideArea = 2 * dv.boxDepth * dv.sideH + dv.backW * dv.backH;
          extraArea += sideArea; extraCount += 3;
          if (md) addMatItem(md, dv.sideT, sideArea / 1e6);
        }
        const bottomArea = dv.bottomW * dv.bottomD;
        extraArea += bottomArea; extraCount += 1;
        if (md) {
          const extraAmt = (extraArea / 1e6) * pricing.boardPriceM2(md);
          matCost += extraAmt;
          addGroupCost(el.groupId, extraAmt);
          addMatItem(md, dv.bottomT, bottomArea / 1e6);
        }
        panelCount += extraCount;
        addPanel(el.groupId, extraCount);
      }
    }
    else if (el.type === 'door') {
      const isFlap = el.doorType === 'flap' || el.hingeType === 'flap';
      const hcnt = Number(el.hingeCount) || 0;
      if (isFlap) {
        // S158: zawiasy klapowe (nie zwykle 35 mm) + podnosnik Aventos / silowniki.
        hw.flapHinge += hcnt;
        addGroupCost(el.groupId, hcnt * (pricing.PRICES.hardware.flapHinge || 0));
        const liftT = normalizeLift(el.liftType);
        if (liftT) {
          const gk = el.groupId ? ('g:' + el.groupId) : ('e:' + el.id);
          if (!liftGroupsP.has(gk)) {
            liftGroupsP.add(gk);
            const pk = liftPriceKey(liftT);
            const sc = liftStrutCount(liftT, el.width);
            hw[pk] += 1;
            hw.liftStrut += sc;
            addGroupCost(el.groupId, (pricing.PRICES.hardware[pk] || 0) + sc * (pricing.PRICES.hardware.liftStrut || 0));
          }
        } else {
          hw.gasLift += 2;
          addGroupCost(el.groupId, 2 * (pricing.PRICES.hardware.gasLift || 0));
        }
      } else {
        const model = pricing.hingeModel(el.hingeModel);
        const hingeAmt = hcnt * pricing.hingePrice(model);
        hingeCost += hingeAmt;
        addGroupCost(el.groupId, hingeAmt);
        if (hcnt > 0) hingeCnt.set(model.id, (hingeCnt.get(model.id) || 0) + hcnt);
      }
      if (el.doorType === 'sliding') {
        const ss = slidingSystemById(el.slideSystem);
        const slAmt = pricing.slidingPrice(ss) || 0;
        slidingCost += slAmt;
        addGroupCost(el.groupId, slAmt);
        slidingCnt.set(ss.id, (slidingCnt.get(ss.id) || 0) + 1);
      }
      if (el.doorType !== 'sliding') {
        const gIdP = normalizeGrille(el.ventGrille);
        if (gIdP) { const g = grilleTypeById(gIdP); hw[g.priceKey] = (hw[g.priceKey] || 0) + 1; addGroupCost(el.groupId, pricing.PRICES.hardware[g.priceKey] || 0); }
        const lIdP = normalizeDoorLock(el.doorLock);
        if (lIdP) { const lk = lockTypeById(lIdP); hw[lk.priceKey] = (hw[lk.priceKey] || 0) + 1; addGroupCost(el.groupId, pricing.PRICES.hardware[lk.priceKey] || 0); }
        if (el.bumpers) { hw.bumper += BUMPER_PER_DOOR; addGroupCost(el.groupId, BUMPER_PER_DOOR * (pricing.PRICES.hardware.bumper || 0)); }
        if (el.latch) { hw.latch += 1; addGroupCost(el.groupId, pricing.PRICES.hardware.latch || 0); }
      }
    }
  });
  if (!scopeSet) store.state.hardware.forEach((h) => { if (h.type === 'eccentric') addEcc(h.count, null); else hw[h.type] = (hw[h.type] || 0) + h.count; });
  // S169: 2 kołki Ø8×30 do każdego mimośrodu
  hw.dowel = 2 * (Number(hw.eccentric) || 0);
  if (cargoGroupsP.size) {
    cargoGroupsP.forEach((gid) => {
      const key = cargoHardwareKey(gid, cargoInfoP);
      hw[key] = (hw[key] || 0) + 1;
      addGroupCost(gid, pricing.PRICES.hardware[key] || pricing.PRICES.hardware.cargo || 0);
    });
  }
  if (wasteGroupsP.size) {
    wasteGroupsP.forEach((gid) => {
      const key = wasteHardwareKey(gid, wasteInfoP);
      hw[key] = (hw[key] || 0) + 1;
      addGroupCost(gid, pricing.PRICES.hardware[key] || pricing.PRICES.hardware.waste || 0);
    });
  }
  // S233: mechanizmy narożne — 1 kpl. na grupę
  [[carouselGroupsP, 'karuzela34'], [lemansGroupsP, 'lemans'], [magicGroupsP, 'magicCorner']].forEach(([grp, key]) => {
    if (!grp.size) return;
    grp.forEach((gid) => {
      const k = mechSizeMapP.get(gid) === '128' ? key + '_128' : key;
      hw[k] = (hw[k] || 0) + 1;
      addGroupCost(gid, pricing.PRICES.hardware[k] || 0);
    });
  });
  // S162: wkręty do prowadnic — 1:1 z otworami typu runner (Ø5), koszt wg PRICES.hardware.runnerScrew
  let drillMapP = null;
  try { drillMapP = computeDrilling(store.state.elements, scopeSet, { groups: store.state.groups, handleMode }); } catch (e) {}
  hw.runnerScrew = countRunnerHoles(drillMapP);
  const runnerScrewPrice = Number(pricing.PRICES.hardware.runnerScrew) || 0;
  if (hw.runnerScrew > 0 && runnerScrewPrice > 0) {
    Object.keys(drillMapP || {}).forEach((id) => {
      const n = countRunnerHolesEntry(drillMapP[id]);
      if (!n) return;
      const e = store.getEl ? store.getEl(id) : null;
      addGroupCost(e && e.groupId, n * runnerScrewPrice);
    });
  }
  const legacyThrough = Math.max(0, hw.through - throughElCount);
  let fittingCost = hingeCost + runnerCost + slidingCost + handleCost + throughCost;
  Object.keys(hw).forEach((k) => { if (k === 'eccentric' || k === 'through') return; fittingCost += hw[k] * ((pricing.PRICES.hardware[k]) || 0); });
  fittingCost += eccentricCost;
  fittingCost += legacyThrough * ((pricing.PRICES.hardware.through) || 0);

  // Pozycje wyceny: okucia z nazwami i cenami jednostkowymi (suma = fittingCost).
  const fitItems = [];
  const addFit = (key, name, qty, unit, unitPrice) => {
    const q = Number(qty) || 0, up = Number(unitPrice) || 0;
    if (q <= 0) return;
    fitItems.push({ key, name, qty: Math.round(q * 100) / 100, unit, unitPrice: Math.round(up * 100) / 100, amount: Math.round(q * up * 100) / 100 });
  };
  if (hw.confirmat > 0) addFit('confirmat', t('shop.item.confirmat'), hw.confirmat, t('shop.unit.pcs'), pricing.PRICES.hardware.confirmat);
  if (hw.dowel > 0) addFit('dowel', t('hw.dowel'), hw.dowel, t('shop.unit.pcs'), pricing.PRICES.hardware.dowel);
  if (hw.shelfPin > 0) addFit('shelfPin', t('hw.shelfPin'), hw.shelfPin, t('shop.unit.pcs'), pricing.PRICES.hardware.shelfPin);
  eccCnt.forEach((cnt, id) => {
    const v = eccentricVariant(id);
    addFit('eccentric', t('shop.item.eccentric') + ' Ø' + v.camDia + ' × ' + v.boltLen + ' mm', cnt, t('shop.unit.pcs'), pricing.eccentricPrice(v.id));
  });
  throughCnt.forEach((cnt, id) => {
    const v = throughVariant(id);
    addFit('through', t('shop.item.through') + ' M' + v.boltDia + ' × ' + v.length + ' mm', cnt, t('shop.unit.pcs'), pricing.throughPrice(v.id));
  });
  if (legacyThrough > 0) addFit('through', t('shop.item.through'), legacyThrough, t('shop.unit.pcs'), pricing.PRICES.hardware.through);
  hingeCnt.forEach((cnt, id) => {
    const model = pricing.hingeModel(id);
    addFit('hinge', t('shop.item.hinge') + ': ' + model.name, cnt, t('shop.unit.pcs'), pricing.hingePrice(model));
  });
  runnerMapP.forEach((x) => {
    const sys = drawerSystemFor({ runner: x.id });
    addFit('runner', t('shop.item.runner') + ': ' + sys.name + ' ' + x.length + ' mm', x.count, t('shop.unit.set'), x.unitPrice);
  });
  if (hw.runnerScrew > 0) addFit('runnerScrew', t('shop.item.runnerScrew'), hw.runnerScrew, t('shop.unit.pcs'), runnerScrewPrice);
  slidingCnt.forEach((cnt, id) => {
    const sys = slidingSystemById(id);
    addFit('sliding', t('shop.item.sliding') + ': ' + sys.name, cnt, t('shop.unit.set'), pricing.slidingPrice(sys) || 0);
  });
  handleCnt.forEach((cnt, id) => {
    const hs = handleById(id);
    let unit = pricing.handlePrice(hs);
    if (hs.precise && hs.precise.cut) { const sum = handleCutCnt.get(id) || 0; if (sum > 0 && cnt > 0) unit = Math.round(unit * (sum / cnt) / (hs.precise.total || 3500) * 100) / 100; }
    addFit('handle', t('shop.item.handle') + ': ' + hs.name, cnt, t('shop.unit.pcs'), unit);
  });
  if (hw.aventosHk > 0) addFit('aventosHk', t('shop.item.aventosHk'), hw.aventosHk, t('shop.unit.set'), pricing.PRICES.hardware.aventosHk);
  if (hw.aventosHl > 0) addFit('aventosHl', t('shop.item.aventosHl'), hw.aventosHl, t('shop.unit.set'), pricing.PRICES.hardware.aventosHl);
  if (hw.aventosHf > 0) addFit('aventosHf', t('shop.item.aventosHf'), hw.aventosHf, t('shop.unit.set'), pricing.PRICES.hardware.aventosHf);
  if (hw.liftStrut > 0) addFit('liftStrut', t('shop.item.liftStrut'), hw.liftStrut, t('shop.unit.pcs'), pricing.PRICES.hardware.liftStrut);
  if (hw.flapHinge > 0) addFit('flapHinge', t('shop.item.flapHinge'), hw.flapHinge, t('shop.unit.pcs'), pricing.PRICES.hardware.flapHinge);
  // S160: oswietlenie meblowe (profile LED, COB, zasilacze, czujniki, sciemniacz)
  LIGHT_BOM_ITEMS.forEach((it) => {
    const q = hw[it.key];
    if (q > 0) addFit(it.key, t(it.nameKey), q, t(it.unit === 'mb' ? 'shop.unit.mb' : 'shop.unit.pcs'), pricing.PRICES.hardware[it.key]);
  });
  if (hw.suspension > 0) addFit('suspension', t('shop.item.suspension'), hw.suspension, t('shop.unit.pcs'), pricing.PRICES.hardware.suspension);
  // S471: komplet zawieszenia szafki wiszącej — szyna montażowa, kołki rozporowe, wkręty do ściany
  if (hw.suspensionRail > 0) addFit('suspensionRail', t('shop.item.suspensionRail'), hw.suspensionRail, t('shop.unit.pcs'), pricing.PRICES.hardware.suspensionRail);
  if (hw.wallPlug > 0) addFit('wallPlug', t('shop.item.wallPlug'), hw.wallPlug, t('shop.unit.pcs'), pricing.PRICES.hardware.wallPlug);
  if (hw.wallScrew > 0) addFit('wallScrew', t('shop.item.wallScrew'), hw.wallScrew, t('shop.unit.pcs'), pricing.PRICES.hardware.wallScrew);
  CARGO_HW_WIDTHS.forEach((w) => {
    const key = 'cargo' + w;
    if (hw[key] > 0) addFit(key, hwVars('shop.item.cargoW', { w: w }), hw[key], t('shop.unit.set'), pricing.PRICES.hardware[key]);
  });
  if (hw.cargoMaxima > 0) addFit('cargoMaxima', t('shop.item.cargoMaxima'), hw.cargoMaxima, t('shop.unit.set'), pricing.PRICES.hardware.cargoMaxima);
  if (hw.cargoTall > 0) addFit('cargoTall', t('shop.item.cargoTall'), hw.cargoTall, t('shop.unit.set'), pricing.PRICES.hardware.cargoTall);
  if (hw.cargo > 0) addFit('cargo', t('shop.item.cargo'), hw.cargo, t('shop.unit.set'), pricing.PRICES.hardware.cargo);
  if (hw.waste > 0) addFit('waste', t('shop.item.waste'), hw.waste, t('shop.unit.set'), pricing.PRICES.hardware.waste);
  if (hw.waste2x15 > 0) addFit('waste2x15', t('shop.item.waste2x15'), hw.waste2x15, t('shop.unit.set'), pricing.PRICES.hardware.waste2x15);
  if (hw.waste3x15 > 0) addFit('waste3x15', t('shop.item.waste3x15'), hw.waste3x15, t('shop.unit.set'), pricing.PRICES.hardware.waste3x15);
  if (hw.ociekacz > 0) addFit('ociekacz', t('shop.item.ociekacz'), hw.ociekacz, t('shop.unit.set'), pricing.PRICES.hardware.ociekacz);
  if (hw.reling > 0) addFit('reling', t('shop.item.reling'), hw.reling, t('shop.unit.pcs'), pricing.PRICES.hardware.reling);
  // S233/S582: mechanizmy narożne — 900 i 128×60 (osobne SKU/ceny)
  [['karuzela34', 'shop.item.karuzela34'], ['karuzela34_128', 'shop.item.karuzela34_128'], ['lemans', 'shop.item.lemans'], ['lemans_128', 'shop.item.lemans_128'], ['magicCorner', 'shop.item.magicCorner'], ['magicCorner_128', 'shop.item.magicCorner_128']].forEach(([k, labelKey]) => {
    if (hw[k] > 0) addFit(k, t(labelKey), hw[k], t('shop.unit.set'), pricing.PRICES.hardware[k]);
  });
  if (hw.gasLift > 0) addFit('gasLift', t('shop.item.gasLift'), hw.gasLift, t('shop.unit.pcs'), pricing.PRICES.hardware.gasLift);
  if (hw.legs > 0) addFit('legs', t('shop.item.adjustableLeg'), hw.legs, t('shop.unit.pcs'), pricing.PRICES.hardware.legs);
  [['metalProfile40', 'shop.item.metalProfile40', 'mb'], ['metalProfile50', 'shop.item.metalProfile50', 'mb'], ['metalAngleL40', 'shop.item.metalAngleL40', 'mb'], ['metalFlat30x5', 'shop.item.metalFlat30x5', 'mb'], ['metalFoot', 'shop.item.metalFoot', 'pcs'], ['metalTopScrew', 'shop.item.metalTopScrew', 'pcs']].forEach(([key, labelKey, unit]) => {
    if (hw[key] > 0) addFit(key, t(labelKey), hw[key], t(unit === 'mb' ? 'shop.unit.mb' : 'shop.unit.pcs'), pricing.PRICES.hardware[key] || 0);
  });

  [['grilleK1', 'shop.item.grilleK1'], ['grilleK2', 'shop.item.grilleK2'], ['grilleK3', 'shop.item.grilleK3'], ['lockSiso', 'shop.item.lockSiso'], ['lockGtv', 'shop.item.lockGtv'], ['lockMaster', 'shop.item.lockMaster'], ['latch', 'shop.item.latch'], ['bumper', 'shop.item.bumper']].forEach(([key, labelKey]) => {
    if (hw[key] > 0) addFit(key, t(labelKey), hw[key], t('shop.unit.pcs'), pricing.PRICES.hardware[key]);
  });

  // --- Robocizna pozycyjna (oklejanie / cięcie / wiercenie / montaż) ---
  let sheets = 0;
  try {
    // S166: rozkrój auto — połówka 1400×2070 liczona jako 0,5 arkusza (2 połówki = 1 płyta).
    const auto = cut.computeCutPlanAuto(cut.DEFAULT_KERF, scope);
    sheets += auto.sheets || 0;
    if (auto.plan && auto.plan.oversize) sheets += auto.plan.oversize.length;
  } catch (e) {}
  if (!sheets && panelCount) {
    const areaM2 = store.state.elements.reduce((s, el) => {
      if (scopeSet && !scopeSet.has(el.id)) return s;
      return s + elAreaM2(el); // S427: poly wg obrysu
    }, 0);
    sheets = Math.max(1, Math.ceil(areaM2 / ((cut.DEFAULT_BOARD_W * cut.DEFAULT_BOARD_H) / 1e6)));
  }
  let holes = countDrillHoles(drillMapP);
  const holesByGroup = new Map();
  if (drillMapP) {
    Object.keys(drillMapP).forEach((id) => {
      const d = drillMapP[id];
      if (!d) return;
      let n = 0;
      if (d.drawer) ['front', 'side1', 'side2', 'back', 'bottom'].forEach((k) => { if (Array.isArray(d.drawer[k])) n += d.drawer[k].length; });
      else if (Array.isArray(d.whole)) n += d.whole.length;
      if (!n) return;
      const e = store.getEl ? store.getEl(id) : null;
      const key = (e && e.groupId) || '';
      holesByGroup.set(key, (holesByGroup.get(key) || 0) + n);
    });
  }
  const allocate = (weights, totalAmt) => {
    const amt = Number(totalAmt) || 0;
    if (!(amt > 0) || !weights || !weights.size) return;
    let sum = 0;
    weights.forEach((w) => { if (w > 0) sum += w; });
    if (!(sum > 0)) return;
    weights.forEach((w, key) => { if (w > 0) addGroupCost(key, amt * w / sum); });
  };
  const edgeM = edgeMm / 1000;
  const lab = pricing.PRICES.labor;
  const laborItems = [];
  let hours = 0.5;
  let laborCost = 0;
  if (laborOff) {
    // S349: wycena bez robocizny (roboty własne) — brak godzin, pozycji i kosztu robocizny.
    hours = 0;
  } else if (lab && pricing.PRICES.laborEnabled !== false) {
    const addItem = (key, qty, unit, rate, hPerUnit) => {
      const amount = Math.round(qty * rate * 100) / 100;
      const hh = qty * hPerUnit;
      laborItems.push({ key, qty: Math.round(qty * 100) / 100, unit, rate, amount, hours: Math.round(hh * 100) / 100 });
      hours += hh;
      laborCost += amount;
    };
    addItem('edge', edgeM, 'mb', Number(lab.edgePerM) || 0, Number(lab.edgeHoursPerM) || 0);
    addItem('cut', sheets, 'szt.', Number(lab.cutPerSheet) || 0, Number(lab.cutHoursPerSheet) || 0);
    addItem('drill', holes, 'szt.', Number(lab.drillPerHole) || 0, Number(lab.drillHoursPerHole) || 0);
    addItem('assembly', panelCount, 'szt.', Number(lab.assemblyPerItem) || 0, Number(lab.assemblyHoursPerItem) || 0);
    hours = Math.max(0.1, Math.round(hours * 10) / 10);
    laborCost = Math.round(laborCost * 100) / 100;
    const itemAmt = (key) => { const it = laborItems.find((x) => x.key === key); return it ? it.amount : 0; };
    allocate(edgeByGroup, itemAmt('edge'));
    allocate(panelByGroup, itemAmt('cut'));
    allocate(holesByGroup, itemAmt('drill'));
    allocate(panelByGroup, itemAmt('assembly'));
  } else {
    // tryb wsteczny: jedna stawka godzinowa × czas na element
    hours = Math.max(0.5, Math.round(panelCount * pricing.PRICES.laborPerPanel * 10) / 10);
    laborCost = hours * pricing.PRICES.laborRate;
    allocate(panelByGroup, laborCost);
  }
  const direct = matCost + fittingCost + laborCost + machiningCost;
  const marginPct = Number(pricing.PRICES.marginPct) || 0;
  const discountPct = Math.max(0, Math.min(100, Number(pricing.PRICES.discountPct) || 0));
  const vatPct = Number(pricing.PRICES.vatPct) || 0;
  const margin = direct * marginPct / 100;
  const netBeforeDiscount = direct + margin;
  const discount = netBeforeDiscount * discountPct / 100;
  const net = netBeforeDiscount - discount;
  const vat = net * vatPct / 100;
  const gross = net + vat;
  const matItems = Array.from(matItemsMap.values()).map((it) => ({ key: it.key, name: it.name, thickness: it.thickness, qty: it.qty, unit: it.unit, unitPrice: it.unitPrice, amount: Math.round(it.amount * 100) / 100 }));
  const runners = sortRunners(Array.from(runnerMapP.values())).map((x) => Object.assign({}, x, { total: Math.round(x.count * x.unitPrice * 100) / 100 }));
  return { matCost, fittingCost, laborCost, machiningCost, hours, direct, marginPct, discountPct, vatPct, margin, netBeforeDiscount, discount, net, vat, gross, panelCount, laborItems, matItems, fitItems, runners, edgeM, sheets, holes, laborRate: pricing.PRICES.laborRate, laborPerPanel: pricing.PRICES.laborPerPanel, byGroup: groupCost };
}

// Koszt bezpośredni per mebel/grupa (bez marży, rabatu i VAT).
// Zwraca wiersze w kolejności grup projektu + wspólne (luźne elementy, okucia globalne, reszta zaokrągleń).
// Suma direct wierszy + common === totals.direct (z pricingTotals).
export function furnitureBreakdown(scope, totals) {
  const p = totals || pricingTotals(scope);
  const scopeSet = store.scopeIds ? store.scopeIds(scope) : null;
  const tracked = (p && p.byGroup) || new Map();
  const getDirect = (gid) => Number(tracked.get(gid) || 0) || 0;
  const groups = (store.state && Array.isArray(store.state.groups)) ? store.state.groups : [];
  const elements = (store.state && Array.isArray(store.state.elements)) ? store.state.elements : [];
  const groupEls = new Set();
  elements.forEach((el) => {
    if (scopeSet && !scopeSet.has(el.id)) return;
    if (el && el.groupId) groupEls.add(el.groupId);
  });
  const rows = [];
  const seen = new Set();
  const unnamed = t('quote.perFurniture.unnamed');
  groups.forEach((g) => {
    if (!g || !g.id) return;
    if (scopeSet && !groupEls.has(g.id)) return;
    seen.add(g.id);
    rows.push({ id: g.id, name: g.name || unnamed, direct: getDirect(g.id) });
  });
  groupEls.forEach((gid) => {
    if (seen.has(gid)) return;
    seen.add(gid);
    rows.push({ id: gid, name: unnamed, direct: getDirect(gid) });
  });
  const sumRows = rows.reduce((s, r) => s + r.direct, 0);
  let common = (Number(p.direct) || 0) - sumRows;
  if (Math.abs(common) < 1e-6) common = 0;
  return { rows, common };
}
export function getPricingSettings() { return { marginPct: pricing.PRICES.marginPct, discountPct: pricing.PRICES.discountPct, vatPct: pricing.PRICES.vatPct }; }
export function setPricingSettings(marginPct, vatPct, discountPct) {
  if (marginPct !== undefined) pricing.PRICES.marginPct = Math.max(0, Math.min(300, Number(marginPct) || 0));
  if (vatPct !== undefined) pricing.PRICES.vatPct = Math.max(0, Math.min(100, Number(vatPct) || 0));
  if (discountPct !== undefined) pricing.PRICES.discountPct = Math.max(0, Math.min(100, Number(discountPct) || 0));
}
function laborBreakdownRows(p, cellAttr, zl) {
  if (!p.laborItems || !p.laborItems.length) return '';
  const zl2 = zl || ((n) => Math.round(n) + ' zł');
  return p.laborItems.map((it) => '<tr><td style="padding-left:18px">' + t('price.labor.' + it.key) + ' — ' + it.qty + ' ' + store.escapeHtml(it.unit) + ' × ' + it.rate + ' zł</td><td' + (cellAttr || ' style="text-align:right"') + '>' + zl2(it.amount) + '</td></tr>').join('');
}

function runnerBreakdownRows(p, cellAttr, zl) {
  if (!p.runners || !p.runners.length) return '';
  return p.runners.map((x) => '<tr><td style="padding-left:18px">' + t('bom.runners') + ' — ' + x.count + ' ' + t('bom.pairs') + ' ' + store.escapeHtml(runnerLabel(x)) + ' × ' + zl(x.unitPrice) + '</td><td' + (cellAttr || ' style="text-align:right"') + '>' + zl(x.total) + '</td></tr>').join('');
}

export function pricingHTML(scope) {
  const p = pricingTotals(scope);
  const zl = (n) => Math.round(n).toLocaleString('pl-PL') + ' zł';
  return '<h3 style="margin-top:16px">' + t('price.title') + '</h3><table class="bom"><tbody>' +
    '<tr><td>' + t('price.materials') + '</td><td style="text-align:right">' + zl(p.matCost) + '</td></tr>' +
    '<tr><td>' + t('price.fittings') + '</td><td style="text-align:right">' + zl(p.fittingCost) + '</td></tr>' +
    runnerBreakdownRows(p, ' style="text-align:right"', zl) +
    '<tr><td>' + t('price.labor') + ' (' + p.hours + ' h)</td><td style="text-align:right">' + zl(p.laborCost) + '</td></tr>' +
    laborBreakdownRows(p, ' style="text-align:right"', zl) +
    '<tr><td>' + t('price.direct') + '</td><td style="text-align:right">' + zl(p.direct) + '</td></tr>' +
    '<tr><td>' + t('price.margin') + ' (' + p.marginPct + '%)</td><td style="text-align:right">' + zl(p.margin) + '</td></tr>' +
    (p.discount > 0 ? '<tr><td>' + t('price.discount') + ' (' + p.discountPct + '%)</td><td style="text-align:right">−' + zl(p.discount) + '</td></tr>' : '') +
    '<tr><td>' + t('price.net') + '</td><td style="text-align:right">' + zl(p.net) + '</td></tr>' +
    '<tr><td>' + t('price.vat') + ' (' + p.vatPct + '%)</td><td style="text-align:right">' + zl(p.vat) + '</td></tr>' +
    '<tr><td><b>' + t('price.gross') + '</b></td><td style="text-align:right"><b>' + zl(p.gross) + '</b></td></tr>' +
    '</tbody></table>';
}
// S477: kompletna oferta do druku — domyślnie TRYB KLIENTA (bez marży, stawki h i rozbicia kosztów),
// pełna struktura tylko z opcją mode:'workshop' (przełącznik „Dla warsztatu”).
export const OFFER_VALID_DAYS = 14;
export const OFFER_DEFAULT_DEPOSIT = 30;
const OFFER_SLUG_RE = /[^0-9A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż]+/g;

function offerParseDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  const s = String(v).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function offerIso(d) {
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function offerAddDays(d, n) {
  const x = new Date(d.getTime());
  x.setDate(x.getDate() + n);
  return x;
}

function offerDateDisplay(d) {
  if (!d) return '';
  return d.toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'pl-PL');
}

// S477: numer oferty = projekt + data (np. OF-20261228-Zabudowa-kuchenna).
export function offerNumber(projectName, date) {
  const d = offerParseDate(date) || new Date();
  const slug = String(projectName || '').trim().replace(OFFER_SLUG_RE, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'Projekt';
  return 'OF-' + offerIso(d).replace(/-/g, '') + '-' + slug;
}

// S477: zakres oferty — czy obejmuje cały projekt i ile mebli (unikalne nazwy z BOM).
export function offerScopeInfo(scope, opts) {
  const o = opts || {};
  const laborOn = o.labor !== false;
  const r = computeBOM(scope);
  const furn = [];
  const seen = new Set();
  (r.rows || []).forEach((x) => {
    if (x.furniture && x.furniture !== '-' && !seen.has(x.furniture)) { seen.add(x.furniture); furn.push(x.furniture); }
  });
  const ids = store.scopeIds ? store.scopeIds(scope) : null;
  let whole = true;
  if (ids) {
    const all = (store.state && Array.isArray(store.state.elements)) ? store.state.elements : [];
    whole = all.length ? all.every((e) => ids.has(e.id)) : ids.size > 0;
  }
  return { whole, furniture: furn, furnitureCount: furn.length, laborOn };
}

function offerFurnitureWord(n) {
  if (getLang() === 'en') return t(n === 1 ? 'offer.furnOne' : 'offer.furnMany');
  if (n === 1) return t('offer.furnOne');
  const d = n % 10, h = n % 100;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return t('offer.furnTwo');
  return t('offer.furnMany');
}

// S477: „Zakres: cały projekt — N mebli” / „Zakres: zaznaczenie — N mebli” (+ „Bez robocizny (DIY)”).
export function offerScopeText(info) {
  const i = info || {};
  const n = Number(i.furnitureCount) || 0;
  const base = t(i.whole === false ? 'offer.scopeSelection' : 'offer.scopeWhole')
    .split('{n}').join(String(n)).split('{furn}').join(offerFurnitureWord(n));
  return i.laborOn === false ? (base + ' · ' + t('offer.scopeNoLabor')) : base;
}

// S477: pozycje oferty per mebel: „Nazwa — 1 kpl — cena brutto” (podział brutto wg udziału kosztu bezpośredniego).
export function offerItems(scope, totals) {
  const p = totals || pricingTotals(scope);
  const gross = Number(p && p.gross) || 0;
  const direct = Number(p && p.direct) || 0;
  const factor = direct > 0 ? gross / direct : 0;
  let fb;
  try { fb = furnitureBreakdown(scope, p); } catch (e) { fb = { rows: [], common: 0 }; }
  const cents = (v) => Math.round((Number(v) || 0) * 100);
  const rows = (fb.rows || []).map((r) => ({ name: r.name, cents: cents((Number(r.direct) || 0) * factor), common: false }));
  const commonCents = cents((Number(fb.common) || 0) * factor);
  if (commonCents !== 0) rows.push({ name: t('offer.common'), cents: commonCents, common: true });
  if (!rows.length) rows.push({ name: t('offer.general'), cents: cents(gross), common: true });
  const totalCents = cents(gross);
  const sum = rows.reduce((s, r) => s + r.cents, 0);
  const delta = totalCents - sum;
  if (delta && rows.length) {
    let idx = 0;
    for (let i = 1; i < rows.length; i++) if (rows[i].cents > rows[idx].cents) idx = i;
    rows[idx].cents += delta;
  }
  return rows.map((r) => ({ name: r.name, qty: 1, unit: t('offer.unitSet'), amount: r.cents / 100, common: !!r.common }));
}

export function offerHTML(opts) {
  const o = opts || {};
  const scope = o.scope || null;
  const laborOn = o.labor !== false;
  const workshop = o.mode === 'workshop';
  const p = pricingTotals(scope, { labor: laborOn });
  const r = computeBOM(scope);
  const furn = [];
  const seen = new Set();
  r.rows.forEach((x) => { if (x.furniture && x.furniture !== '-' && !seen.has(x.furniture)) { seen.add(x.furniture); furn.push(x.furniture); } });
  const zl = (n) => (Math.round(n * 100) / 100).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' zł';
  const esc = store.escapeHtml;
  const pname = (store.state && store.state.name) || 'Projekt';
  const offerDate = offerParseDate(o.date) || new Date();
  const validUntil = offerParseDate(o.validUntil) || offerAddDays(offerDate, OFFER_VALID_DAYS);
  const deliveryDate = offerParseDate(o.deliveryDate);
  const number = (o.number != null && String(o.number).trim()) ? String(o.number).trim() : offerNumber(pname, offerDate);
  const depositPct = Math.max(0, Math.min(100, Number(o.depositPct != null ? o.depositPct : OFFER_DEFAULT_DEPOSIT) || 0));
  const depositAmt = Math.round(p.gross * depositPct / 100 * 100) / 100;
  const withInstall = !!o.withInstall;
  const contractor = o.contractor || o.company || '';
  const info = offerScopeInfo(scope, { labor: laborOn });
  const cards = furnitureCards(scope, o);
  // S493 (C9): nagłówek eksportu — firma z danych oferty, data/wersja, „Dokument informacyjny…”, przeznaczenie klient/warsztat.
  const dm = documentMeta(scope, Object.assign({}, o, { company: contractor, mode: workshop ? 'workshop' : 'client' }));
  let html = '<!DOCTYPE html><html lang="' + (getLang() === 'en' ? 'en' : 'pl') + '"><head><meta charset="utf-8"><title>Oferta — ' + esc(pname) + '</title>';
  html += '<style>body{font-family:Arial,Helvetica,sans-serif;color:#222;margin:36px;max-width:820px}h1{font-size:22px;margin:0 0 4px}.meta{color:#666;font-size:12px;margin-bottom:8px}.meta b{color:#222}h2{font-size:15px;margin:22px 0 8px;border-bottom:1px solid #ccc;padding-bottom:4px}.fcards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:8px 0 14px}.fcard{border:1px solid #ddd;border-radius:8px;padding:10px;display:flex;gap:10px;break-inside:avoid}.fcard-img{width:120px;height:92px;flex:0 0 120px;border:1px solid #e3e3e3;border-radius:6px;background:#f6f7f9;display:flex;align-items:center;justify-content:center;overflow:hidden}.fcard-img img{max-width:100%;max-height:100%;object-fit:contain}.fcard-ph{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:4px;text-align:center;color:#777;font-size:9px;line-height:1.2}.fcard-ico{font-size:26px;line-height:1}.fcard-body{font-size:12px;min-width:0}.fcard-title{font-weight:bold;font-size:13px;margin-bottom:2px}.fcard-desc{color:#333;margin-bottom:3px}.fcard-dims,.fcard-decor{color:#555;font-size:11px;margin-top:2px}table{width:100%;border-collapse:collapse;font-size:13px}td{padding:4px 6px;border-bottom:1px solid #eee}.r{text-align:right}.tot td{font-weight:bold;border-top:2px solid #333;border-bottom:none}.foot{margin-top:28px;color:#666;font-size:11px}.scope-line{font-size:13px;margin:4px 0 12px}.accept{margin-top:36px;font-size:12px;display:flex;gap:24px;align-items:flex-end}.sig{display:inline-block;border-top:1px solid #333;min-width:170px;margin-left:8px;padding-top:2px;color:#666;font-size:11px;text-align:center}.sig-l{display:inline-block;min-width:170px;margin-left:8px}.block{font-size:13px;margin:2px 0}</style></head><body>';
  html += '<h1>' + t('offer.title') + '</h1>';
  html += '<div class="doc-head" data-doc-mode="' + esc(dm.mode) + '" data-doc-version="' + esc(dm.version) + '" style="border-bottom:1px solid #ccc;padding-bottom:6px;margin:0 0 10px;font-size:12px;color:#555">' +
    '<div class="doc-company" style="font-size:13px;color:#222">' + esc(t('doc.company')) + ': <b>' + esc(dm.company || t('doc.noCompany')) + '</b></div>' +
    '<div class="doc-note">' + esc(dm.note) + '</div>' +
    '<div class="doc-meta">' + esc(t('doc.date')) + ': <b>' + esc(dm.date) + '</b> &nbsp;|&nbsp; ' + esc(t('doc.version')) + ': <b>' + esc(dm.version) + '</b> &nbsp;|&nbsp; ' + esc(t('doc.audience')) + ': <b>' + esc(t(dm.mode === 'workshop' ? 'doc.mode.workshop' : 'doc.mode.client')) + '</b></div></div>';
  html += '<div class="meta">' + t('offer.number') + ': <b>' + esc(number) + '</b> &nbsp;|&nbsp; ' + t('offer.date') + ': <b>' + esc(offerDateDisplay(offerDate)) + '</b> &nbsp;|&nbsp; ' + t('offer.validUntil') + ': <b>' + esc(offerDateDisplay(validUntil)) + '</b></div>';
  html += '<div class="meta">' + t('offer.project') + ': <b>' + esc(pname) + '</b></div>';
  if (contractor || o.client || o.nip || o.phone) {
    html += '<div class="block">';
    if (contractor) html += t('offer.contractor') + ': <b>' + esc(contractor) + '</b>';
    if (o.nip) html += (contractor ? ' &nbsp;|&nbsp; ' : '') + t('offer.nip') + ': <b>' + esc(o.nip) + '</b>';
    if (o.phone) html += ((contractor || o.nip) ? ' &nbsp;|&nbsp; ' : '') + t('offer.phone') + ': <b>' + esc(o.phone) + '</b>';
    if (o.client) html += '<br>' + t('offer.client') + ': <b>' + esc(o.client) + '</b>';
    html += '</div>';
  }
  html += '<h2>' + t('offer.scope') + '</h2>';
  html += '<p class="scope-line">' + esc(offerScopeText(info)) + '</p>';
  html += '<div class="block">' + t('offer.delivery') + ': <b>' + esc(deliveryDate ? offerDateDisplay(deliveryDate) : t('offer.toAgree')) + '</b> &nbsp;|&nbsp; ' + t('offer.withInstall') + ': <b>' + esc(t(withInstall ? 'offer.installYes' : 'offer.installNo')) + '</b></div>';
  // S489 (C5+C7): karty mebli — miniatura/placeholder, wymiary W×H×G, dekor frontu/blatu i zdanie „co zamawiam”.
  if (cards.length) {
    html += '<h2>' + t('offer.cardsTitle') + '</h2><div class="fcards">';
    cards.forEach((c) => {
      const imgHtml = c.imageUrl
        ? '<img src="' + esc(c.imageUrl) + '" alt="' + esc(c.name) + '">'
        : '<div class="fcard-ph" title="' + esc(t('offer.noImage')) + '"><span class="fcard-ico" aria-hidden="true">' + esc(c.icon || '🛋') + '</span><span class="fcard-ph-tx">' + esc(t('offer.noImage')) + '</span></div>';
      html += '<div class="fcard" data-furniture-id="' + esc(c.id || '') + '" data-furniture-name="' + esc(c.name) + '" data-dims="' + c.w + 'x' + c.h + 'x' + c.d + '">' +
        '<div class="fcard-img' + (c.imageUrl ? ' has-img' : '') + '">' + imgHtml + '</div>' +
        '<div class="fcard-body"><div class="fcard-title">' + esc(c.name) + '</div>' +
        '<div class="fcard-desc" data-card-desc="1">' + esc(c.description) + '</div>' +
        '<div class="fcard-dims">' + esc(t('offer.dims')) + ': <b>' + c.w + ' × ' + c.h + ' × ' + c.d + ' mm</b></div>' +
        '<div class="fcard-decor"><span data-front-decor="1">' + esc(t('offer.frontDecor')) + ': <b>' + esc(c.frontDecor || '—') + '</b></span> · <span data-top-decor="1">' + esc(t('offer.topDecor')) + ': <b>' + esc(c.topDecor || '—') + (c.topThickness ? ' ' + c.topThickness + ' mm' : '') + '</b></span></div>' +
        '</div></div>';
    });
    html += '</div>';
  }
  if (!workshop) {
    // TRYB KLIENTA: pozycje jako „Nazwa — 1 kpl — cena” (brutto), bez marży, stawki h i rozbicia kosztów.
    const items = offerItems(scope, p);
    html += '<h2>' + t('offer.items') + '</h2><table><thead><tr><th style="text-align:left">' + t('quote.col.item') + '</th><th>' + t('quote.col.qty') + '</th><th>' + t('quote.col.unit') + '</th><th style="text-align:right">' + t('quote.col.amount') + '</th></tr></thead><tbody>';
    items.forEach((it) => {
      html += '<tr><td>' + esc(it.name) + '</td><td style="text-align:center">' + it.qty + '</td><td style="text-align:center">' + esc(it.unit) + '</td><td class="r">' + zl(it.amount) + '</td></tr>';
    });
    html += '</tbody></table>';
    html += '<h2>' + t('offer.costs') + '</h2><table><tbody>';
    if (p.discount > 0) html += '<tr><td>' + t('offer.discount') + ' (' + p.discountPct + '%)</td><td class="r">−' + zl(p.discount) + '</td></tr>';
    html += '<tr><td>' + t('offer.net') + '</td><td class="r">' + zl(p.net) + '</td></tr>';
    html += '<tr><td>' + t('offer.vat') + ' (' + p.vatPct + '%)</td><td class="r">' + zl(p.vat) + '</td></tr>';
    html += '<tr class="tot"><td>' + t('offer.gross') + '</td><td class="r">' + zl(p.gross) + '</td></tr>';
    if (depositPct > 0) html += '<tr><td>' + t('offer.deposit') + ' (' + depositPct + '%)</td><td class="r">' + zl(depositAmt) + '</td></tr>';
    html += '</tbody></table>';
  } else {
    // TRYB WARSZTATU (przełącznik „Dla warsztatu”): pełna struktura kosztów + pozycje.
    html += '<h2>' + t('offer.items') + '</h2>';
    html += furn.length ? '<ul>' + furn.map((f) => '<li>' + esc(f) + '</li>').join('') + '</ul>' : '<p>—</p>';
    html += '<h2>' + t('offer.costs') + '</h2><table><tbody>';
    html += '<tr><td>' + t('offer.materials') + '</td><td class="r">' + zl(p.matCost) + '</td></tr>';
    html += '<tr><td>' + t('offer.fittings') + '</td><td class="r">' + zl(p.fittingCost) + '</td></tr>';
    if (laborOn) {
      html += '<tr><td>' + t('offer.labor') + ' (' + p.hours + ' h)</td><td class="r">' + zl(p.laborCost) + '</td></tr>';
      html += laborBreakdownRows(p, ' class="r"', zl);
    }
    if (p.discount > 0) html += '<tr><td>' + t('offer.discount') + ' (' + p.discountPct + '%)</td><td class="r">−' + zl(p.discount) + '</td></tr>';
    html += '<tr><td>' + t('price.margin') + ' (' + p.marginPct + '%)</td><td class="r">' + zl(p.margin) + '</td></tr>';
    html += '<tr><td>' + t('offer.net') + '</td><td class="r">' + zl(p.net) + '</td></tr>';
    html += '<tr><td>' + t('offer.vat') + ' (' + p.vatPct + '%)</td><td class="r">' + zl(p.vat) + '</td></tr>';
    html += '<tr class="tot"><td>' + t('offer.gross') + '</td><td class="r">' + zl(p.gross) + '</td></tr>';
    if (depositPct > 0) html += '<tr><td>' + t('offer.deposit') + ' (' + depositPct + '%)</td><td class="r">' + zl(depositAmt) + '</td></tr>';
    html += '</tbody></table>';
  }
  html += '<div class="accept"><span>' + t('offer.accept') + ':</span><span class="sig">' + t('offer.acceptDate') + '</span><span class="sig">' + t('offer.acceptSign') + '</span></div>';
  html += '<div class="foot">' + t('offer.foot') + '</div></body></html>';
  return html;
}

// S189: redesign paneli „Lista części" — KPI, zakładki, płyty/okucia/łączenia/wycena.
// ---------------------------------------------------------------------------
const escS = (v) => store.escapeHtml(String(v == null ? '' : v));
const zlS = (n) => (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' zł';
const zl0 = (n) => (Math.round(Number(n) || 0)).toLocaleString('pl-PL') + ' zł';

function fmtArea(a) {
  return (Number(a) || 0).toLocaleString('pl-PL', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
}

function elHalfExtents(el) {
  const tr = el.transform || {};
  const w = (Number(el.width) || 0) / 2, h = (Number(el.height) || 0) / 2, th = (Number(el.thickness || el.depth) || 0) / 2;
  const rx = tr.rx || 0, ry = tr.ry || 0, rz = tr.rz || 0;
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  const r00 = cy * cz, r01 = -cy * sz, r02 = sy;
  const r10 = sx * sy * cz + cx * sz, r11 = -sx * sy * sz + cx * cz, r12 = -sx * cy;
  const r20 = -cx * sy * cz + sx * sz, r21 = cx * sy * sz + sx * cz, r22 = cx * cy;
  return [
    Math.abs(r00) * w + Math.abs(r01) * h + Math.abs(r02) * th,
    Math.abs(r10) * w + Math.abs(r11) * h + Math.abs(r12) * th,
    Math.abs(r20) * w + Math.abs(r21) * h + Math.abs(r22) * th
  ];
}

function distToEl(p, el, he) {
  const tr = el.transform || {};
  const dx = Math.max(0, Math.abs(p.x - (tr.x || 0)) - he[0]);
  const dy = Math.max(0, Math.abs(p.y - (tr.y || 0)) - he[1]);
  const dz = Math.max(0, Math.abs(p.z - (tr.z || 0)) - he[2]);
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const cd = Math.sqrt((p.x - (tr.x || 0)) ** 2 + (p.y - (tr.y || 0)) ** 2 + (p.z - (tr.z || 0)) ** 2);
  return d * 1000 + cd * 0.001;
}

function nearestParts(el, parts) {
  const tr = el.transform || {};
  const p = { x: tr.x || 0, y: tr.y || 0, z: tr.z || 0 };
  const scored = [];
  parts.forEach((part) => {
    if (part.id === el.id) return;
    if (part.groupId && el.groupId && part.groupId !== el.groupId) return;
    scored.push({ part, d: distToEl(p, part, elHalfExtents(part)) });
  });
  scored.sort((a, b) => a.d - b.d);
  return scored.slice(0, 2).map((x) => x.part);
}

function connectorMeta(el) {
  if (el.type === 'eccentric') {
    const v = eccentricVariant(el.variant);
    return { key: 'eccentric', cls: 'ecc', icon: '◎', name: t('hw.eccentric') + ' Ø' + v.camDia + ' × ' + v.boltLen + ' mm', sku: eccentricSku(v.id), unitPrice: pricing.eccentricPrice(v.id) };
  }
  if (el.type === 'through') {
    const v = throughVariant(el.variant);
    return { key: 'through', cls: 'thr', icon: '⌾', name: throughLabel(el), sku: throughSku(v.id), unitPrice: pricing.throughPrice(v.id) };
  }
  return { key: 'confirmat', cls: 'conf', icon: '✚', name: t('hw.confirmat'), sku: confirmatSku(), unitPrice: pricing.PRICES.hardware.confirmat || 0 };
}

// Pary „kto z kim": łączniki (konfirmaty/mimośrody/przeloty) -> 2 najbliższe płyty; zawiasy -> drzwi + najbliższa płyta.
export function connectionPairs(scope) {
  const scopeSet = store.scopeIds ? store.scopeIds(scope) : null;
  const all = (store.state && store.state.elements) || [];
  const inScope = (el) => !scopeSet || scopeSet.has(el.id);
  const parts = all.filter((el) => inScope(el) && ['panel', 'door', 'drawer', 'frame'].indexOf(el.type) >= 0);
  // S487: przycięte przeloty — nota z typem, przeliczeniem śruba vs płyta i najkrótszą poprawną opcją.
  const tInfoByConn = new Map();
  if (all.some((el) => el && el.type === 'through')) {
    throughClippedFor(all).forEach((inf) => { const arr = tInfoByConn.get(inf.connectorId) || []; arr.push(throughSummaryText(inf)); tInfoByConn.set(inf.connectorId, arr); });
  }
  const map = new Map();
  const addPair = (a, b, meta, el, qty) => {
    const key = [a ? a.id : '?', b ? b.id : '?', meta.name, meta.sku].join('|');
    if (!map.has(key)) {
      map.set(key, {
        a: a ? (a.name || '—') : '—', b: b ? (b.name || '—') : '—',
        name: meta.name, sku: meta.sku, key: meta.key, cls: meta.cls || '', icon: meta.icon || '✚',
        qty: 0, unitPrice: meta.unitPrice || 0, total: 0, elId: el.id, notes: meta.notes ? meta.notes.slice() : []
      });
    }
    const row = map.get(key);
    row.qty += qty;
    if (meta.notes && meta.notes.length) { if (!Array.isArray(row.notes)) row.notes = []; meta.notes.forEach((n) => { if (row.notes.indexOf(n) < 0) row.notes.push(n); }); }
    row.total = Math.round(row.qty * row.unitPrice * 100) / 100;
  };
  all.forEach((el) => {
    if (!inScope(el)) return;
    if (isConnType(el.type)) {
      const near = nearestParts(el, parts);
      const meta = connectorMeta(el);
      if (el.type === 'through') { const ns = tInfoByConn.get(el.id); if (ns && ns.length) meta.notes = ns; }
      addPair(near[0], near[1], meta, el, 1);
    } else if (el.type === 'door' && el.doorType !== 'slide' && el.doorType !== 'sliding' && (el.hingeCount || 0) > 0) {
      const near = nearestParts(el, parts.filter((p) => p.id !== el.id && !isShelfPanel(p)));
      const model = pricing.hingeModel(el.hingeModel);
      addPair(el, near[0], { key: 'hinge', cls: 'hinge', icon: '⌐', name: t('hw.hinge') + ' ' + model.name, sku: hingeSku(model), unitPrice: pricing.hingePrice(model) }, el, el.hingeCount || 0);
    }
  });
  const pairs = Array.from(map.values()).sort((x, y) => (x.a + x.b).localeCompare(y.a + y.b));
  return { pairs, qty: pairs.reduce((s, p) => s + p.qty, 0), cost: Math.round(pairs.reduce((s, p) => s + p.total, 0) * 100) / 100 };
}

export function bomSummary(scope) {
  const b = computeBOM(scope);
  const p = pricingTotals(scope);
  const area = (b.materials || []).reduce((s, m) => s + (Number(m.area) || 0), 0);
  const fitQty = (p.fitItems || []).reduce((s, it) => s + (Number(it.qty) || 0), 0);
  const conn = connectionPairs(scope);
  const hingePairs = conn.pairs.filter((x) => x.key === 'hinge').length;
  const connectorPairs = conn.pairs.length - hingePairs;
  const drillAuditRes = drillAuditForScope(scope);
  return { parts: b.rows.length, area, fitQty, fitCost: p.fittingCost, pairs: conn.pairs.length, connectorPairs, hingePairs, jointQty: conn.qty, gross: p.gross, net: p.net, drillHoles: drillAuditRes.holes, drillWarnings: drillAuditRes.warnings, drillAudit: drillAuditRes };
}

export function bomKpisHTML(scope) {
  const s = bomSummary(scope);
  const breakTxt = s.hingePairs > 0 ? t('bom.kpi.pairsBreak').replace('{conn}', String(s.connectorPairs)).replace('{hinge}', String(s.hingePairs)) : '';
  // S467: licznik audytu wierceń (otwory + ostrzeżenia) w panelu BOM.
  const da = s.drillAudit || { holes: 0, warnings: 0, counts: {} };
  const drillKpi = (da.holes > 0 || da.warnings > 0)
    ? '<div class="bom-kpi bom-kpi-drill"><div class="bom-kpi-k">' + t('bom.kpi.drillAudit') + '</div><div class="bom-kpi-v" title="' + escS(drillAuditSummary(da)) + '">' + (da.holes || 0) + ' <small>' + t('bom.kpi.holes') + '</small> · ' + (da.warnings || 0) + ' <small>' + t('bom.kpi.warn') + '</small></div></div>'
    : '';
  return '<div class="bom-kpi"><div class="bom-kpi-k">' + t('bom.kpi.parts') + '</div><div class="bom-kpi-v" title="' + escS(t('bom.kpi.partsTitle')) + '">' + s.parts + ' <small>· ' + fmtArea(s.area) + ' ' + t('bom.kpi.m2') + '</small></div></div>' +
    '<div class="bom-kpi"><div class="bom-kpi-k">' + t('bom.kpi.fittings') + '</div><div class="bom-kpi-v" title="' + escS(t('bom.kpi.fittingsTitle')) + '">' + Math.round(s.fitQty) + ' <small>' + t('bom.kpi.pcs') + '</small></div></div>' +
    '<div class="bom-kpi"><div class="bom-kpi-k">' + t('bom.kpi.joints') + '</div><div class="bom-kpi-v" title="' + escS(t('bom.kpi.jointsTitle') + (breakTxt ? ' — ' + breakTxt : '')) + '">' + s.pairs + ' <small>' + t('bom.kpi.pairs') + '</small>' + (breakTxt ? ' <small class="bom-kpi-break">(' + escS(breakTxt) + ')</small>' : '') + '</div></div>' +
    drillKpi +
    '<div class="bom-kpi bom-kpi-total"><div class="bom-kpi-k">' + t('bom.kpi.gross') + '</div><div class="bom-kpi-v">' + zl0(s.gross) + '</div></div>';
}

export function bomPartsTableHTML(grouped, scope) {
  const grp = grouped !== false;
  const b = computeBOM(scope);
  const rows = rowsGrouped(b, grouped);
  if (!rows.length) return '<p class="bom-empty">' + escS(t('bom.empty')) + '</p>';
  let html = '<div class="bom-audit-line" style="margin:0 0 6px;opacity:.85;font-size:12px">🔎 ' + escS(drillAuditSummary(drillAuditForScope(scope))) + '</div>';
  html += '<table class="bom bom-redesign"><thead><tr><th>' + t('bom.nr') + '</th><th>' + t('bom.element') + '</th><th>' + t('bom.dims') + '</th><th>' + t('bom.material') + '</th><th>' + t('bom.edges') + '</th><th>' + t('bom.grain') + '</th></tr></thead><tbody>';
  rows.forEach((r) => {
    const md = store.materialDef ? store.materialDef(r.matId) : null;
    const col = (md && md.color) || '#8a8f9a';
    const edgeBits = [];
    const eb = r.edgeBanding || {};
    [['top', 'p.edge.top'], ['bottom', 'p.edge.bottom'], ['left', 'p.edge.left'], ['right', 'p.edge.right']].forEach(([k, lk]) => { if (eb[k]) edgeBits.push('<span class="bom-edge">' + escS(t(lk)) + '</span>'); });
    const edgesHtml = (edgeBits.length ? edgeBits.join('') : escS(r.edges || '—')) + (r.edgeColor ? '<span class="bom-tape">' + escS(r.edgeColor) + ' · ' + escS(String(r.edgeWidth)) + ' mm</span>' : '');
    const qty = grp && r.qty > 1 ? ' <span class="bom-qty">×' + r.qty + '</span>' : '';
    const grpItems = (grp && r.qty > 1 && Array.isArray(r.items)) ? r.items : [];
    const grpElIds = Array.isArray(r.elIds) ? r.elIds : (r.elId ? [r.elId] : []);
    const grpTitle = grpItems.map((it) => (it.nr || '') + ' · ' + (it.elId || '') + (it.code ? ' · ' + it.code : '')).join(' | ');
    const grpDetails = grpItems.length ? ' <details class="bom-grp-details"><summary>' + escS(t('bom.groupDetails').split('{n}').join(String(r.qty))) + '</summary><ul class="bom-grp-list">' + grpItems.map((it) => '<li data-el-id="' + escS(it.elId || '') + '" data-nr="' + escS(it.nr || '') + '">' + escS((it.nr || '—') + ' · ' + (it.elId || '—') + (it.code ? ' · ' + it.code : '')) + '</li>').join('') + '</ul></details>' : '';
    html += '<tr class="bom-row" data-bom-row="' + escS(r.elId || '') + '"' + (r.elId ? ' data-el-id="' + escS(r.elId) + '"' : '') + (grpElIds.length > 1 ? ' data-el-ids="' + escS(grpElIds.join(',')) + '" title="' + escS(grpTitle) + '"' : '') + '>' +
      '<td data-label="' + escS(t('bom.nr')) + '"><span class="bom-nr">' + escS(r.nr || '—') + '</span>' + (r.code ? '<small class="bom-code" style="display:block;font-size:10px;opacity:.65">' + escS(r.code) + '</small>' : '') + '</td>' +
      '<td data-label="' + escS(t('bom.element')) + '"><b>' + escS(r.name) + '</b>' + qty + grpDetails + '<span class="bom-kind">' + escS(r.kind) + '</span></td>' +
      '<td data-label="' + escS(t('bom.dims')) + '" class="bom-dims">' + r.w + ' × ' + r.h + ' <small>× ' + rowDimT(r) + '</small>' + (r.poly ? '<span class="bom-poly"> ' + escS(polyInfoText(r)) + '</span>' : '') + '</td>' +
      '<td data-label="' + escS(t('bom.material')) + '"><span class="bom-mat"><span class="bom-sw" style="background:' + escS(col) + '"></span>' + escS(r.mat) + '</span></td>' +
      '<td data-label="' + escS(t('bom.edges')) + '">' + edgesHtml + '</td>' +
      '<td data-label="' + escS(t('bom.grain')) + '">' + escS(r.grain || '—') + '</td></tr>';
  });
  return html + '</tbody></table>';
}

const FIT_ICON = { confirmat: '✚', eccentric: '◎', through: '⌾', dowel: '⬡', shelfPin: '⇕', hinge: '⌐', flapHinge: '⌐', suspension: '⌂', suspensionRail: '═', wallPlug: '⚓', wallScrew: '⌁', handle: '⊂', runner: '⇉', sliding: '▥', legs: 'ㅗ', gasLift: '⇡', cargo: '▦' };

export function fittingsList(scope) {
  const b = computeBOM(scope);
  const out = [];
  const push = (key, name, sku, qty, unitKey, unitPrice) => {
    if (!(qty > 0)) return;
    const up = Math.round((Number(unitPrice) || 0) * 100) / 100;
    out.push({ key, cat: ['confirmat', 'eccentric', 'through', 'dowel', 'shelfPin'].indexOf(key) >= 0 ? 'laczniki' : 'reszta', icon: FIT_ICON[key] || '✦', name, sku, qty: Math.round(qty * 100) / 100, unit: t(unitKey || 'bom.fitGroup.unit'), unitPrice: up, amount: Math.round(qty * up * 100) / 100 });
  };
  Object.keys(b.hardware || {}).forEach((k) => {
    if (!(b.hardware[k] > 0)) return;
    if (k === 'eccentric' || k === 'through' || k === 'hinge') return;
    push(k, t('hw.' + k), hardwareSku(k), b.hardware[k], (isMetalMbKey(k) ? 'bom.unit.mb' : 'bom.fitGroup.unit'), (pricing.PRICES.hardware[k]) || 0);
  });
  (b.eccentricVariants || []).forEach(([id, cnt]) => { const v = eccentricVariant(id); push('eccentric', t('hw.eccentric') + ' Ø' + v.camDia + ' × ' + v.boltLen + ' mm', eccentricSku(v.id), cnt, 'bom.fitGroup.unit', pricing.eccentricPrice(v.id)); });
  (b.throughVariants || []).forEach(([id, cnt]) => { const v = throughVariant(id); push('through', t('hw.through') + ' M' + v.boltDia + ' × ' + v.length + ' mm', throughSku(v.id), cnt, 'bom.fitGroup.unit', pricing.throughPrice(v.id)); });
  (b.hinges || []).forEach(([id, cnt]) => { const m = pricing.hingeModel(id); push('hinge', t('hw.hinge') + ' ' + m.name, hingeSku(m), cnt, 'bom.fitGroup.unit', pricing.hingePrice(m)); });
  (b.handles || []).forEach(([id, cnt]) => { const hs = handleById(id); let unit = pricing.handlePrice(hs); if (hs.precise && hs.precise.cut) { const hc = (b.handleCuts || []).find((x) => x[0] === id); const avg = hc && cnt ? hc[1] / cnt : 0; if (avg > 0) unit = Math.round(unit * avg / (hs.precise.total || 3500) * 100) / 100; } push('handle', hs.name, handleSku(id), cnt, 'bom.fitGroup.unit', unit); });
  (b.runners || []).forEach((x) => { const sys = drawerSystemFor({ runner: x.id }); push('runner', runnerLabel(x), runnerSku(x.id, x.length), x.count, 'bom.fitGroup.unitSet', pricing.runnerPrice(sys, x.length)); });
  (b.sliding || []).forEach(([id, cnt]) => { const sys = slidingSystemById(id); push('sliding', sys.name, slidingSku(id), cnt, 'bom.fitGroup.unitSet', pricing.slidingPrice(sys) || 0); });
  return out;
}

export function bomFittingsHTML(scope) {
  const items = fittingsList(scope);
  if (!items.length) return '<p class="bom-empty">' + escS(t('bom.none')) + '</p>';
  const p = pricingTotals(scope);
  let html = '';
  ['laczniki', 'reszta'].forEach((cat) => {
    const list = items.filter((it) => it.cat === cat);
    if (!list.length) return;
    html += '<div class="bom-fit-group"><div class="bom-fit-group-title">' + escS(t('bom.fitGroup.' + cat)) + '</div><div class="bom-fit-list">';
    list.forEach((it) => {
      html += '<div class="bom-fit-row"><span class="bom-fit-ico" aria-hidden="true">' + it.icon + '</span>' +
        '<span class="bom-fit-name">' + escS(it.name) + (it.sku ? '<small>' + escS(it.sku) + '</small>' : '') + '</span>' +
        '<span class="bom-fit-qty">' + it.qty + ' <small>' + escS(it.unit) + '</small></span>' +
        '<span class="bom-fit-price">' + (it.unitPrice > 0 ? zlS(it.unitPrice) + '/' + escS(it.unit) + ' · ' + zlS(it.amount) : '—') + '</span></div>';
    });
    html += '</div></div>';
  });
  html += '<div class="bom-fit-total"><span>' + escS(t('bom.fitGroup.total')) + '</span><b>' + zl0(p.fittingCost) + '</b></div>';
  return html;
}

export function bomConnectionFilters(scope) {
  const c = connectionPairs(scope);
  const seen = [];
  c.pairs.forEach((p) => { if (seen.indexOf(p.key) < 0) seen.push(p.key); });
  const labels = { confirmat: 'hw.confirmat', eccentric: 'hw.eccentric', through: 'hw.through', hinge: 'hw.hinge' };
  return { keys: seen, labels, total: c.pairs.length, qty: c.qty };
}

export function bomConnectionsHTML(scope, filter) {
  const c = connectionPairs(scope);
  const f = filter || 'all';
  const list = f === 'all' ? c.pairs : c.pairs.filter((p) => p.key === f);
  if (!list.length) return '<p class="bom-empty">' + escS(t('bom.joint.empty')) + '</p>';
  return '<div class="bom-joint-list">' + list.map((p) => {
    const price = p.unitPrice > 0 ? zlS(p.total) : '—';
    const sub = p.unitPrice > 0 ? p.qty + ' × ' + zlS(p.unitPrice) : p.qty + ' ' + t('bom.joint.pairPcs');
    return '<div class="bom-joint">' +
      '<div class="bom-joint-head"><div class="bom-joint-pair">' + escS(p.a) + ' <span class="bom-joint-arrow">↔</span> ' + escS(p.b) + '</div>' +
      '<div class="bom-joint-price">' + price + '<small>' + escS(sub) + '</small></div></div>' +
      '<div class="bom-joint-meta"><span class="bom-chip bom-chip-' + escS(p.cls || 'conf') + '">' + p.icon + ' ' + escS(p.name) + '</span>' +
      '<span class="bom-joint-qty">' + p.qty + ' ' + escS(t('bom.joint.pairPcs')) + '</span>' +
      '<button type="button" class="bom-joint-3d" data-joint-el="' + escS(p.elId || '') + '">' + escS(t('bom.joint.show3d')) + '</button></div>' + ((p.notes && p.notes.length) ? '<div class="bom-joint-notes">' + p.notes.map((n) => '<div class="bom-joint-note" data-through-note="1">⌾ ' + escS(n) + '</div>').join('') + '</div>' : '') + '</div>';
  }).join('') + '</div>';
}

export function bomJointCountHTML(scope, filter) {
  const c = connectionPairs(scope);
  const f = filter || 'all';
  const list = f === 'all' ? c.pairs : c.pairs.filter((p) => p.key === f);
  const qty = list.reduce((s, p) => s + p.qty, 0);
  return list.length + ' ' + t('bom.kpi.pairs') + ' · ' + qty + ' ' + t('bom.joint.pairPcs');
}

export function bomPricingCardHTML(scope) {
  const p = pricingTotals(scope);
  const row = (label, value, cls) => '<div class="bom-price-row' + (cls ? ' ' + cls : '') + '"><span>' + label + '</span><b>' + zl0(value) + '</b></div>';
  let html = '';
  html += row(t('price.materials'), p.matCost);
  html += row(t('price.fittings'), p.fittingCost);
  html += '<div class="bom-price-row"><span>' + t('price.labor') + ' <small>' + p.hours + ' h</small></span><b>' + zl0(p.laborCost) + '</b></div>';
  (p.laborItems || []).forEach((it) => {
    html += '<div class="bom-price-row bom-price-sub"><span>' + escS(t('price.labor.' + it.key)) + ' — ' + it.qty + ' ' + escS(it.unit) + ' × ' + it.rate + ' zł</span><span>' + zl0(it.amount) + '</span></div>';
  });
  html += row(t('price.direct'), p.direct, 'bom-price-strong');
  html += '<div class="bom-price-row"><span>' + t('price.margin') + ' <small>' + p.marginPct + '%</small></span><b>' + zl0(p.margin) + '</b></div>';
  if (p.discount > 0) html += '<div class="bom-price-row"><span>' + t('price.discount') + ' <small>' + p.discountPct + '%</small></span><span>−' + zl0(p.discount) + '</span></div>';
  html += row(t('price.net'), p.net);
  html += '<div class="bom-price-row"><span>' + t('price.vat') + ' <small>' + p.vatPct + '%</small></span><span>' + zl0(p.vat) + '</span></div>';
  html += row(t('price.gross'), p.gross, 'bom-price-grand');
  return html;
}
