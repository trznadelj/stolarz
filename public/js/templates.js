import * as THREE from 'three';
import * as store from './store.js';
import { setSelected, elementGroups } from './scene.js';
import { t as tr } from './i18n.js';
import * as templatePicker from './template-picker.js';
import { eccentricVariant, connectionName } from './connectors.js';
import { lightKitFromParams, underLightAllowed } from './light-kit.js';
import { normalizeGrille, normalizeDoorLock } from './hardware-small.js';
import * as tplSzafka from './templates/szafka.js';
import * as tplSzafa from './templates/szafa.js';
import * as tplRegal from './templates/regal.js';
import * as tplRegalSchodkowy from './templates/regal-schodkowy.js';
import * as tplSzafkaPodZlew from './templates/szafka-pod-zlew.js';
import * as tplKomoda from './templates/komoda.js';
import * as tplKomodaD from './templates/komoda-d.js';
import * as tplKomodaMix from './templates/komoda-mix.js';
import * as tplRtv from './templates/rtv.js';
import * as tplNocna from './templates/nocna.js';
import * as tplSzafkaWiszaca from './templates/szafka-wiszaca.js';
import * as tplWitryna from './templates/witryna.js';
import * as tplSlupek from './templates/slupek.js';
import * as tplSzafaPrzesuwna from './templates/szafa-przesuwna.js';
import * as tplBiurko from './templates/biurko.js';
import * as tplBiurkoSz from './templates/biurko-sz.js';
import * as tplBiurkoNarozne from './templates/biurko-narozne.js';
import * as tplLozko from './templates/lozko.js';
import * as tplLozeczko from './templates/lozeczko.js';
import * as tplStol from './templates/stol.js';
import * as tplKrzeslo from './templates/krzeslo.js';
import * as tplPolkaWiszaca from './templates/polka-wiszaca.js';
import * as tplSzafkaKuchenna from './templates/szafka-kuchenna.js';
import * as tplSzufladyKuchnia from './templates/szuflady-kuchnia.js';
import * as tplBlat from './templates/blat.js';
import * as tplLamele from './templates/lamele.js';
import * as tplSzafkaPrzedpokoj from './templates/szafka-przedpokoj.js';
import * as tplSzafkaCargo from './templates/szafka-cargo.js';
import * as tplSzafkaCargoWysoka from './templates/szafka-cargo-wysoka.js';
import * as tplSzafkaPodPiekarnik from './templates/szafka-pod-piekarnik.js';
import * as tplSzafkaLustro from './templates/szafka-lustro.js';
import * as tplSzafkaPodUmywalke from './templates/szafka-pod-umywalke.js';
import * as tplCokol from './templates/cokol.js';
import * as tplBlenda from './templates/blenda.js';
import * as tplSzafkaNarozna from './templates/szafka-narozna.js';
import * as tplSzafkaNarozna128 from './templates/szafka-narozna-128.js';
import * as tplSzafkaNarozna128Lemans from './templates/szafka-narozna-128-lemans.js';
import * as tplSzafkaNarozna128Magic from './templates/szafka-narozna-128-magic.js';
import * as tplSzafkaSlepy from './templates/szafka-slepy.js';
import * as tplBlatNarozny from './templates/blat-narozny.js';
import * as tplSzafkaPodOkap from './templates/szafka-pod-okap.js';
import * as tplSzafkaKosz from './templates/szafka-kosz.js';
import * as tplObudowaLodowki from './templates/obudowa-lodowki.js';
import * as tplSlupekPiekarnik from './templates/slupek-piekarnik.js';
import * as tplLozkoPojemnik from './templates/lozko-pojemnik.js';
import * as tplPanelTv from './templates/panel-tv.js';
import * as tplGarderoba from './templates/garderoba.js';
import * as tplSzafkaPodSkos from './templates/szafka-pod-skos.js';
import * as tplMebelGeneryczny from './templates/mebel-generyczny.js';
import { computeCabinetLayout, normalizeInteriorModule, legacyModulesForType, layoutInteriorModules } from './cabinet-model.js';
export { normalizeInteriorModule, legacyModulesForType, layoutInteriorModules };
import { tplPanel, tplDoor, boxCabinet, hangerRailZ, addWardrobeAccessories, makeCornerConnections, makeShelfEl, makeHangingRailEl, makeDrawerEl, makePlinthEl, adjustableLegPositions, makeAdjustableLegEl, panelLegPositions, makePanelLegEl, connectionEuler, GLASS_DOOR_T } from './cabinet-core.js';
export { tplPanel, tplDoor, boxCabinet, GLASS_DOOR_T };
import { drawerSystemFor, pickRunnerLength, DEFAULT_DRAWER_SYSTEM } from './drawer-systems.js';
import { slidingDims, slidingLeafTravel, DEFAULT_SLIDING_SYSTEM } from './sliding-systems.js';
import { DEFAULT_HANDLE } from './handles.js';
import { hingeCountForHeight, isWallCabinetKind } from './hinge.js';
import { getCabinetPreset, normalizeWasteConfig, HOOD_BUILT_H } from './cabinet-presets.js';
import { normalizeFrontStyle, normalizeFrontProfile, normalizeFinish, SHAKER_FRAME, SHAKER_RECESS, MILLED_DEPTH } from './front-style.js';
export { normalizeWasteConfig };

export function hingeCountFor(h, w) { return hingeCountForHeight(h, w); }
function generateDoors(w, h, d, t, matId, doors, doorMount, doorOpenDir, doorH, yCenter) {
  if (!doors) return [];
  const innerW = w - 2 * t, innerH = h - 2 * t;
  const external = doorMount === 'external';
  const z = external ? d / 2 + t / 2 : d / 2 - t / 2;
  const dw = external ? w - 6 : innerW - 6;
  const dh = doorH != null ? (doorH - 6) : (external ? h - 6 : innerH - 6);
  const yc = yCenter != null ? yCenter : 0;
  const els = [];
  // S271: drzwi wpuszczone - zapamiętaj montaż i odległość krawędzi skrzydła od ścianki boku
  // (płytka zawiasu siedzi na wewnętrznej ściance boku, a nie w powietrzu we wnęce).
  const withMount = (el) => {
    if (!external) {
      el.doorMount = 'internal';
      if (!el.hingeType) el.hingeType = 'cup-inset';
      const edge = Math.abs(el.transform.x) + el.width / 2;
      el.mountGap = Math.round((innerW / 2 - edge) * 10) / 10;
    }
    return el;
  };
  if (doors === 1) {
    const side = doorOpenDir === 'right' ? 'right' : 'left';
    els.push(withMount(tplDoor(tr('n.door'), dw, dh, t, matId, 0, yc, z, hingeCountFor(dh, dw), side)));
  } else if (doors >= 2) {
    const half = (dw - 12) / 2;
    els.push(withMount(tplDoor(tr('n.doorLeft'), half, dh, t, matId, -half / 2 - 3, yc, z, hingeCountFor(dh, half), 'left')));
    els.push(withMount(tplDoor(tr('n.doorRight'), half, dh, t, matId, half / 2 + 3, yc, z, hingeCountFor(dh, half), 'right')));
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

export const TEMPLATES = [tplMebelGeneryczny, tplSzafka, tplSzafkaPodZlew, tplSzafkaPodUmywalke, tplSzafa, tplRegal, tplRegalSchodkowy, tplKomoda, tplKomodaD, tplKomodaMix, tplRtv, tplNocna, tplSzafkaWiszaca, tplWitryna, tplSlupek, tplSzafaPrzesuwna, tplBiurko, tplBiurkoSz, tplBiurkoNarozne, tplLozko, tplLozeczko, tplLozkoPojemnik, tplStol, tplKrzeslo, tplPolkaWiszaca, tplSzafkaKuchenna, tplSzufladyKuchnia, tplBlat, tplLamele, tplSzafkaPrzedpokoj, tplSzafkaCargo, tplSzafkaCargoWysoka, tplSzafkaPodPiekarnik, tplSzafkaLustro, tplCokol, tplBlenda, tplSzafkaNarozna, tplSzafkaNarozna128, tplSzafkaNarozna128Lemans, tplSzafkaNarozna128Magic, tplSzafkaSlepy, tplBlatNarozny, tplSzafkaPodOkap, tplSzafkaKosz, tplObudowaLodowki, tplSlupekPiekarnik, tplPanelTv, tplGarderoba, tplSzafkaPodSkos];

// Kategorie szablonów w oknie wyboru (kolejność ma znaczenie).
export const TEMPLATE_CATEGORIES = [
  { key: 'kitchen', kinds: ['szafka-kuchenna', 'szafka-pod-zlew', 'szuflady-kuchnia', 'szafka-narozna', 'szafka-narozna-128', 'szafka-narozna-128-lemans', 'szafka-narozna-128-magic', 'szafka-slepy', 'blat', 'blat-narozny', 'blenda', 'cokol', 'szafka-cargo', 'szafka-cargo-wysoka', 'szafka-pod-piekarnik', 'szafka-pod-okap', 'szafka-kosz', 'obudowa-lodowki', 'slupek-piekarnik'] },
  { key: 'case', kinds: ['mebel-generyczny', 'szafka', 'szafka-wiszaca', 'szafka-lustro', 'szafka-pod-umywalke', 'szafka-przedpokoj', 'komoda', 'komoda-d', 'komoda-mix', 'nocna', 'rtv'] },
  { key: 'wardrobe', kinds: ['szafa', 'szafa-przesuwna', 'garderoba', 'szafka-pod-skos', 'witryna'] },
  { key: 'shelves', kinds: ['regal', 'regal-schodkowy', 'polka-wiszaca', 'slupek'] },
  { key: 'desk', kinds: ['biurko', 'biurko-sz', 'biurko-narozne', 'stol'] },
  { key: 'seating', kinds: ['krzeslo'] },
  { key: 'bedroom', kinds: ['lozko', 'lozeczko', 'lozko-pojemnik'] },
  { key: 'decor', kinds: ['kwiatek', 'lamele', 'panel-tv'] }
];

export function templateCategory(kind) {
  for (const c of TEMPLATE_CATEGORIES) if (c.kinds.indexOf(kind) >= 0) return c.key;
  return 'other';
}

export const PARAM_DEFS = {};
TEMPLATES.forEach((t) => { PARAM_DEFS[t.kind] = { label: t.label(), icon: t.icon, params: Object.assign({}, t.defaults) }; });

export function getTemplate(kind) {
  return TEMPLATES.find((x) => x.kind === kind) || null;
}

export function generateFor(kind, params) {
  const res = generateForRaw(kind, params);
  const p = params || {};
  const vid = p.connectionVariant;
  const dvid = p.drawerConnVariant || vid;
  (res || []).forEach((e) => {
    if (!e) return;
    if (e.type === 'eccentric' && vid) { e.variant = eccentricVariant(vid).id; e.name = connectionName('eccentric', e.variant); }
    if (e.type === 'drawer' && e.connector === 'eccentric' && dvid) e.connectorVariant = eccentricVariant(dvid).id;
    // S180: model zawiasu z zestawu parametrycznego dla wszystkich skrzydeł (drzwi uchylne)
    if (e.type === 'door' && p.hingeModel && e.doorType !== 'sliding' && e.doorType !== 'pullout') e.hingeModel = p.hingeModel;
  });
  return res;
}

// Listwa LED pod szafką wiszącą (pod dnem, przy froncie) - cienki panel z flagą light: true.
// W scenie świeci (emissive) i rzuca miękkie światło na blat; jasność steruje suwak lampek.
// lightScale < 1: domyślnie subtelna (scena skaluje tym zarówno emissive, jak i światło).
function addUnderCabinetLed(p, els, cfg) {
  if (p.underLight === false) return els;
  const kit = lightKitFromParams(p);
  if (kit.type === 'none') return els;
  const W = Number(cfg.width) || 600, D = Number(cfg.depth) || 320;
  const matId = cfg.materialId || (store.state.materials[0] && store.state.materials[0].id) || null;
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const nameKey = kit.type === 'alu' ? 'n.underLightAlu' : (kit.type === 'cob' ? 'n.underLightCob' : 'n.underLight');
  const strip = {
    id: store.newId(), type: 'panel', name: tr(nameKey),
    width: Math.max(120, W - 80), height: kit.type === 'alu' ? 18 : 16, thickness: kit.type === 'alu' ? 20 : 14, materialId: matId, grain: 0,
    light: true, lightScale: 0.35, lightKind: kit.type, lightSensor: kit.sensor, lightPsu: kit.psu, lightDimmer: kit.dimmer,
    edgeBanding: ebNone,
    transform: { x: 0, y: kit.type === 'alu' ? -12 : -9, z: D / 2 - 70, rx: 0, ry: 0, rz: 0 }
  };
  return (els || []).concat([strip]);
}

// S237: taśma LED WEWNĄTRZ szafki wiszącej ze szklanym frontem — pod górną płytą, przy froncie.
// Emissive + oszczędny punkt świetlny (scena: lightInside → 1 mały PointLight zamiast rzędu punktów).
function addInCabinetLed(p, els, cfg) {
  const kit = lightKitFromParams(Object.assign({}, p, { underLight: true, underLightType: p.lightInsideType || p.underLightType || 'led' }));
  const type = kit.type === 'none' ? 'led' : kit.type;
  const W = Number(cfg.width) || 600, D = Number(cfg.depth) || 320, t = Number(cfg.thickness) || 18, H = Number(cfg.height) || 700;
  const matId = cfg.materialId || (store.state.materials[0] && store.state.materials[0].id) || null;
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const nameKey = type === 'alu' ? 'n.underLightAlu' : (type === 'cob' ? 'n.underLightCob' : 'n.underLight');
  const strip = {
    id: store.newId(), type: 'panel', name: tr(nameKey) + ' (' + tr('n.lightInside') + ')',
    width: Math.max(120, W - 2 * t - 80), height: type === 'alu' ? 18 : 16, thickness: type === 'alu' ? 20 : 14, materialId: matId, grain: 0,
    light: true, lightInside: true, lightScale: 0.5, lightKind: type, lightSensor: kit.sensor, lightPsu: kit.psu, lightDimmer: kit.dimmer,
    edgeBanding: ebNone,
    transform: { x: 0, y: Math.max(t + 30, H - t - (type === 'alu' ? 12 : 9)), z: D / 2 - 70, rx: 0, ry: 0, rz: 0 }
  };
  return (els || []).concat([strip]);
}

function generateForRaw(kind, params) {
  const preset = getCabinetPreset(kind);
  if (preset) {
    const cfg = preset.build(params || {});
    if (cfg && !cfg.cabinetKind) cfg.cabinetKind = kind; // S267: rodzaj szafki (np. szafka-wiszaca) do reguły liczby zawiasów
    // S244: styl frontów i wykończenie z parametrów trafiają także do presetów (np. obudowa lodówki, szafka pod piekarnik).
    if (params) {
      if (params.frontStyle && !cfg.frontStyle) cfg.frontStyle = params.frontStyle;
      if (params.frontProfile && !cfg.frontProfile) cfg.frontProfile = params.frontProfile;
      if (params.finish && !cfg.finish) cfg.finish = params.finish;
    }
    let res = generateGenericCabinet(cfg);
    if (preset.post) res = preset.post(params || {}, res, cfg);
    if (kind === 'szafka-wiszaca' && underLightAllowed(kind, params || {})) res = addUnderCabinetLed(params || {}, res, cfg);
    // S237: szklany front szafki wiszącej — taśma LED w środku, pod górną płytą.
    if (kind === 'szafka-wiszaca' && params && params.lightInside) res = addInCabinetLed(params, res, cfg);
    const hm = (params && params.handleModel) || DEFAULT_HANDLE;
    (res || []).forEach((e) => { if ((e.type === 'door' || e.type === 'drawer') && e.handle !== false) e.handleModel = e.handleModel || hm; });
    const preFin = normalizeFinish(cfg.finish);
    if (preFin) (res || []).forEach((e) => { if (e && e.type === 'drawer' && !e.finish) e.finish = preFin; });
    applyDoorExtras(params, res);
    return res;
  }
  if (kind === 'mebel-generyczny') {
    const res = generateGenericCabinet(params);
    const hm = (params && params.handleModel) || DEFAULT_HANDLE;
    (res || []).forEach((e) => { if ((e.type === 'door' || e.type === 'drawer') && e.handle !== false) e.handleModel = e.handleModel || hm; });
    applyDoorExtras(params, res);
    return res;
  }
  if (kind === 'szafa-przesuwna') return generateSlidingWardrobe(params);
  if (kind === 'witryna') return generateWitryna(params);
  if (kind === 'biurko' || kind === 'biurko-sz') return generateDesk(params);
  if (kind === 'lozko') return generateBed(params);
  if (kind === 'lozeczko') return generateCrib(params);
  if (kind === 'stol') return generateTable(params);
  if (kind === 'krzeslo') return generateChair(params);
  if (kind === 'kwiatek') return generateFlower(params);
  if (kind === 'polka-wiszaca') return generateWallShelf(params);
  if (kind === 'szafka-przedpokoj') return generateHallwayUnit(params);
  if (kind === 'szafka-cargo' || kind === 'szafka-cargo-wysoka') { const r = generateCargo(params); applyLegs(kind, params, r); return r; }
  if (kind === 'szafka-pod-piekarnik') { const r = generateOvenCabinet(params); applyLegs(kind, params, r); return r; }
  if (kind === 'szafka-lustro') return generateMirrorCabinet(params);
  if (kind === 'szafka-pod-umywalke') return generateVanityCabinet(params);
  if (kind === 'szafka-narozna') { const r = generateCornerCabinet(params); applyLegs(kind, params, r); return r; }
  if (kind === 'szafka-narozna-128' || kind === 'szafka-narozna-128-lemans' || kind === 'szafka-narozna-128-magic') { const r = generateCornerCarousel(params); applyLegs(kind, params, r); return r; }
  if (kind === 'szafka-slepy') { const r = generateBlindCorner(params); applyLegs(kind, params, r); return r; }
  if (kind === 'szafka-pod-okap') return generateHoodCabinet(params);
  if (kind === 'szafka-kosz') { const r = generateWasteCabinet(params); applyLegs(kind, params, r); return r; }
  if (kind === 'obudowa-lodowki') return generateFridgeHousing(params);
  if (kind === 'lodowka-podblatowa') return generateUnderCounterFridge(params);
  if (kind === 'slupek-piekarnik') return generateTallOvenHousing(params);
  if (kind === 'slupek-cargo-agd') return generateTallOvenCargoHousing(params);
  if (kind === 'lozko-pojemnik' || kind === 'panel-tv' || kind === 'garderoba' || kind === 'szafka-pod-skos') {
    const fn = kind === 'lozko-pojemnik' ? generateStorageBed : (kind === 'panel-tv' ? generateTvPanel : (kind === 'garderoba' ? generateWalkInWardrobe : generateSlopedCabinet));
    return assignTemplateHandles(params, fn(params));
  }
  if (kind === 'regal-schodkowy') return generateStepShelf(params);
  if (kind === 'biurko-narozne') return generateCornerDesk(params);
  const tpl = getTemplate(kind);
  const gen = (tpl && tpl.generate) || generateAssemblyPanels;
  const res = gen(kind, params);
  if (kind === 'szafka-pod-zlew' && params && params.pipes && res) res.push(...generateSinkPipes(params));
  // model uchwytu dla drzwi i szuflad (katalog Leroy Merlin / handles.js)
  const hm = (params && params.handleModel) || DEFAULT_HANDLE;
  (res || []).forEach((e) => { if ((e.type === 'door' || e.type === 'drawer') && e.handle !== false) e.handleModel = e.handleModel || hm; });
  applyDoorExtras(params, res);
  applyLegs(kind, params, res);
  return res;
}

// Biurko narożne w kształcie L: blat główny wzdłuż ściany + blat powrotny wzdłuż boku, 3 płyty wsporcze.
export function generateCornerDesk(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = Math.max(900, Number(p.width) || 1600);
  const h = Math.max(500, Number(p.height) || 750);
  const d = Math.max(900, Number(p.depth) || 1400);
  const t = Math.max(14, Number(p.thickness) || 18);
  const tt = Math.max(18, Number(p.topThickness) || 28);
  const wing = Math.max(400, Number(p.wing) || 600);
  const eb = { top: true, bottom: true, left: true, right: true };
  const els = [];
  const topY = h - tt / 2;
  // blat główny (wzdłuż tylnej ściany)
  els.push(tplPanel(tr('n.top'), w, wing, tt, matId, 0, topY, -d / 2 + wing / 2, -Math.PI / 2, 0, 0, eb));
  // blat powrotny (wzdłuż prawej ściany)
  const retDep = d - wing;
  els.push(tplPanel(tr('n.top'), wing, retDep, tt, matId, w / 2 - wing / 2, topY, wing - d / 2 + retDep / 2, -Math.PI / 2, 0, 0, eb));
  // płyty wsporcze: lewa, prawa (pod blatem głównym) i czołowa powrotu
  const legH = h - tt;
  els.push(tplPanel(tr('n.side'), wing - 40, legH, t, matId, -w / 2 + t / 2, legH / 2, -d / 2 + wing / 2, 0, Math.PI / 2, 0, eb));
  els.push(tplPanel(tr('n.side'), wing - 80, legH, t, matId, w / 2 - wing + 40 - t / 2, legH / 2, -d / 2 + wing / 2, 0, Math.PI / 2, 0, eb));
  els.push(tplPanel(tr('n.side'), wing - 40, legH, t, matId, w / 2 - wing / 2, legH / 2, d / 2 - t / 2, 0, 0, 0, eb));
  return els;
}

// Regał schodkowy: kilka otwartych kolumn (boxCabinet) o rosnącej wysokości obok siebie.
export function generateStepShelf(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = Math.max(300, Number(p.width) || 1200);
  const h = Math.max(400, Number(p.height) || 1600);
  const d = Math.max(150, Number(p.depth) || 320);
  const t = Math.max(10, Number(p.thickness) || 18);
  const n = Math.max(2, Math.min(6, Math.round(p.steps || 4)));
  const colW = w / n;
  const els = [];
  for (let i = 0; i < n; i++) {
    const ch = Math.round((h * (i + 1)) / n);
    const cx = -w / 2 + colW * (i + 0.5);
    const parts = boxCabinet(colW, ch, d, t, matId, p.backType || 'board', p.backMount || 'rear', 'sides', undefined, false);
    parts.forEach((e) => {
      if (!e.transform) return;
      e.transform.x += cx;
      e.transform.y += ch / 2;
      els.push(e);
    });
    if (ch >= 700) {
      els.push(tplPanel(tr('n.shelf'), colW - 2 * t, d - 2 * t, t, matId, cx, (ch - t) / 2, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: false, right: false }));
    }
  }
  return els;
}

// Nóżki meblowe: korpus podniesiony o wysokość nóżek.
// LEG_KINDS - szablony z nóżkami z płyty (40 × legH × 40 mm, opcja "legs" w mm).
// KITCHEN_LEG_KINDS - dolne szafki kuchenne: regulowane nóżki (type "leg", widoczne w 3D, w BOM jako okucia).
const LEG_KINDS = ['szafka', 'komoda', 'komoda-d', 'komoda-mix', 'rtv', 'nocna'];
export const KITCHEN_LEG_KINDS = ['szafka-kuchenna', 'szafka-pod-zlew', 'szuflady-kuchnia', 'szafka-pod-piekarnik', 'szafka-cargo', 'szafka-narozna', 'szafka-narozna-128', 'szafka-narozna-128-lemans', 'szafka-narozna-128-magic', 'szafka-slepy', 'szafka-kosz'];
export const LEG_HEIGHT_DEFAULT = 100;
export const LEG_HEIGHT_MIN = 80;
export const LEG_HEIGHT_MAX = 150;
export function kitchenLegHeight(p) {
  const raw = Number(p && p.legs);
  const v = Number.isFinite(raw) && raw > 0 ? raw : LEG_HEIGHT_DEFAULT;
  return Math.round(Math.max(LEG_HEIGHT_MIN, Math.min(LEG_HEIGHT_MAX, v)));
}
function applyLegs(kind, p, els) {
  if (!els) return;
  const isKitchen = KITCHEN_LEG_KINDS.indexOf(kind) >= 0;
  const isPanelLegs = LEG_KINDS.indexOf(kind) >= 0;
  if (!isKitchen && !isPanelLegs) return;
  const legH = isKitchen ? ((p && p.legsOn === false) ? 0 : kitchenLegHeight(p)) : Math.round(Number(p && p.legs) || 0);
  if (legH <= 0) return;
  if (kind === 'szafka-narozna-128' || kind === 'szafka-narozna-128-lemans' || kind === 'szafka-narozna-128-magic' || kind === 'szafka-slepy') {
    // S233: prostokątny korpus narożny (128×68 albo ślepy 68×56) — nóżki w siatce 3×2 / 2×2
    const w = Number(p.width) || (kind === 'szafka-slepy' ? 680 : 1280);
    const d = Number(p.depth) || (kind === 'szafka-slepy' ? 560 : 600);
    const ins = 70;
    const cols = w >= 1000 ? 3 : 2;
    els.forEach((e) => { if (e.transform) e.transform.y += legH; });
    for (let i = 0; i < cols; i++) {
      const lx = cols === 2 ? (i === 0 ? -w / 2 + ins : w / 2 - ins) : (-w / 2 + ins + (i * (w - 2 * ins)) / (cols - 1));
      for (const lz of [-d / 2 + ins, d / 2 - ins]) {
        els.push({ id: store.newId(), type: 'leg', name: tr('n.adjustableLeg'), height: legH, diameter: 50, materialId: null, transform: { x: lx, y: legH / 2, z: lz, rx: 0, ry: 0, rz: 0 } });
      }
    }
    return;
  }
  if (kind === 'szafka-narozna') {
    // narożnik: 4 nóżki w narożach obrysu L (przy ścianach i przy froncie po skosie)
    const A = Math.max(600, Number(p.armA) || Number(p.width) || 900);
    const B = Math.max(600, Number(p.armB) || 900);
    const dep = Math.max(300, Number(p.depth) || 560);
    const cx = A / 2, cz = B / 2, ins = 70;
    const pts = [[ins, ins], [A - ins, ins], [ins, B - ins], [(A + dep) / 2 - 90, (dep + B) / 2 - 90]];
    els.forEach((e) => { if (e.transform) e.transform.y += legH; });
    pts.forEach(([lx, lz]) => {
      els.push({ id: store.newId(), type: 'leg', name: tr('n.adjustableLeg'), height: legH, diameter: 50, materialId: null, transform: { x: lx - cx, y: legH / 2, z: lz - cz, rx: 0, ry: 0, rz: 0 } });
    });
    return;
  }
  const w = Number(p.width) || 600, d = Number(p.depth) || 400;
  if (isKitchen) {
    // regulowane nóżki: liczba wg szerokości korpusu (<=600: 4, 700-900: 6, >=1000: 8)
    const cols = w >= 1000 ? 4 : (w >= 700 ? 3 : 2);
    const insX = Math.min(60, w * 0.1), insZ = Math.min(90, d * 0.16);
    const xa = -w / 2 + insX, xb = w / 2 - insX;
    const xs = [];
    for (let i = 0; i < cols; i++) xs.push(cols === 1 ? 0 : xa + (i * (xb - xa)) / (cols - 1));
    const zs = [-d / 2 + insZ, d / 2 - insZ];
    els.forEach((e) => { if (e.transform) e.transform.y += legH; });
    xs.forEach((lx) => zs.forEach((lz) => {
      els.push({ id: store.newId(), type: 'leg', name: tr('n.adjustableLeg'), height: legH, diameter: 50, materialId: null, transform: { x: lx, y: legH / 2, z: lz, rx: 0, ry: 0, rz: 0 } });
    }));
    return;
  }
  const matId = p.materialId || store.state.materials[0].id;
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const insX = Math.min(80, w * 0.12), insZ = Math.min(70, d * 0.12);
  const xs = w >= 1500 ? [-w / 2 + insX, 0, w / 2 - insX] : [-w / 2 + insX, w / 2 - insX];
  const zs = [-d / 2 + insZ, d / 2 - insZ];
  els.forEach((e) => { if (e.transform) e.transform.y += legH; });
  xs.forEach((lx) => zs.forEach((lz) => {
    els.push(tplPanel(tr('n.leg'), 40, legH, 40, matId, lx, legH / 2, lz, 0, 0, 0, ebAll));
  }));
}

// Szafka cargo (wąska, wysuwana): korpus + pełny front z uchwytem + kosze druciane na prowadnicach pełny wysuw.
// Wariant niski (720, kosze na garnki) i wysoki (2100, spiżarka) — wg rzeczywistych rozwiązań cargo (Sevroll/Rejs/Leroy Merlin).
export function generateCargo(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const tall = h >= 1400;
  const maxima = p.cargoMaxima === true || p.maxima === true; // S157: Maxima - 2 kosze, 2 poziomy
  const cg = store.newId('cg'); // S263: wspolny identyfikator frontu i koszy cargo (animacja wysuwu)
  const els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides', undefined, !tall);
  const innerW = w - 2 * t, innerH = h - 2 * t, innerD = d - 2 * t;
  // front cargo — pełny, nakładany, z uchwytem (nie zawiasowy)
  els.push({ id: store.newId(), type: 'door', doorType: 'pullout', cargoGroup: cg, name: tr('n.cargoFront'), width: w - 6, height: h - 6, thickness: t, materialId: matId, grain: 0, hingeCount: 0, handle: true, cargoTravel: Math.max(100, Math.round(innerD * 0.85)), edgeBanding: { top: true, bottom: true, left: true, right: true }, transform: { x: 0, y: 0, z: d / 2 + t / 2, rx: 0, ry: 0, rz: 0 } });
  // kosze druciane (system cargo) — na prowadnicach pełny wysuw
  const n = Math.max(1, Math.round(p.shelfCount || (maxima ? 2 : (tall ? 5 : 3))));
  const bh = tall ? (maxima ? 200 : 160) : (maxima ? 176 : 120);
  const bw = innerW - 26;
  const bd = innerD - 50;
  const y0 = -h / 2 + t + 45 + bh / 2;
  const span = Math.max(0, innerH - 90 - bh);
  for (let i = 0; i < n; i++) {
    const y = n === 1 ? 0 : y0 + (i * span) / (n - 1);
    els.push({ id: store.newId(), type: 'appliance', appliance: 'cargo-basket', cargoGroup: cg, cargoTravel: Math.max(100, Math.round(innerD * 0.85)), name: tr('n.cargoBasket') + ' ' + (i + 1), width: bw, height: bh, depth: bd, materialId: matId, grain: 0, cargoWidth: Math.round(w), cargoTiers: maxima ? 2 : 1, ...(maxima ? { cargoMaxima: true } : {}), transform: { x: 0, y, z: d / 2 - t - 14 - bd / 2, rx: 0, ry: 0, rz: 0 } });
  }
  els.forEach((e) => { e.transform.y += h / 2; });
  return els;
}

// Szafka łazienkowa z lustrzanymi drzwiami: korpus (materiał szafki) + półki + drzwi na zawiasach z materiałem lustra.
// Drzwi są normalnymi drzwiami szafki — otwierają się (dwuklik / klik w trybie prezentacji).
export function generateMirrorCabinet(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides');
  const innerW = w - 2 * t, innerD = d - 2 * t, innerH = h - 2 * t;
  const shelfCount = p.shelfCount == null ? 1 : p.shelfCount;
  for (let i = 0; i < shelfCount; i++) {
    const y = -h / 2 + t + (i + 1) * (innerH / (shelfCount + 1));
    els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, y, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: false, right: false }));
  }
  const doors = generateDoors(w, h, d, t, matId, p.doors || 2, p.doorMount || 'external', p.doorOpenDir || 'left');
  doors.forEach((dr) => { dr.materialId = 'm-mirror'; dr.mirrorDoor = true; dr.edgeBanding = ebNone; });
  const conns = makeCornerConnections(p.connectionTop || 'confirmat', p.connectionBottom || 'confirmat', w, h, d, t, p.topOverlap);
  const all = els.concat(doors).concat(conns);
  all.forEach((e) => { e.transform.y += h / 2; });
  return all;
}

// Szafka pod umywalkę (łazienkowa, podwieszana): korpus + 2 szuflady z frontami zewnętrznymi.
// Górna szuflada ma wycięcie (siphonCutout) w dnie i tyle skrzyni pod syfon/odpływ — jak w rozwiązaniach IKEA.
export function generateVanityCabinet(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = Math.max(400, Number(p.width) || 800);
  const h = Math.max(300, Number(p.height) || 520);
  const d = Math.max(300, Number(p.depth) || 500);
  const t = Math.max(14, Number(p.thickness) || 18);
  const els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides');
  // Wycięcie w blacie szafki pod umywalkę (pod misę zlewu/umywalki) — bez niego blat zasłania misę i zlew wygląda płasko.
  if (p.sinkCutout !== false) {
    const top = els.find((e) => e && e.name === tr('n.top'));
    if (top && top.width > 160 && top.height > 160) {
      const cw = Math.max(80, Math.min(520, top.width - 40));
      const cd = Math.max(80, Math.min(420, top.height - 40));
      top.cutout = { type: 'sink', w: cw, d: cd, r: 10, x: top.width / 2, front: (top.height - cd) / 2 };
      top.cutouts = [top.cutout];
    }
  }
  const innerW = w - 2 * t;
  const innerD = d - 2 * t;
  const gap = 3;
  const cnt = Math.max(2, Math.min(3, Math.round(Number(p.drawers) || 2)));
  const dh = (h - (cnt + 1) * gap) / cnt;
  const sys = drawerSystemFor({ runner: p.runner || DEFAULT_DRAWER_SYSTEM });
  const boxDepth = Math.max(200, Math.min(innerD - 6, pickRunnerLength(sys, innerD - 6)));
  for (let k = 0; k < cnt; k++) {
    const cy = h / 2 - gap - dh / 2 - k * (dh + gap);
    const el = makeDrawerEl({
      name: tr('n.drawer') + ' ' + (cnt - k),
      width: store.round(w - 6, 1), height: store.round(dh, 1), depth: boxDepth,
      openingWidth: innerW, runner: sys.id, runnerLength: boxDepth, dimsV: 2,
      connector: p.drawerConnector || 'confirmat', frontThickness: t,
      boardThickness: Math.max(14, Number(p.drawerThickness) || 16),
      bottomThickness: sys.bottomThickness || 16,
      materialId: matId, x: 0, y: cy, z: d / 2, handle: true,
      organizer: !!(p.drawerOrganizer && k === cnt - 1) // S285: przegródki w dolnej szufladzie
    });
    // Górna szuflada pod umywalką: wycięcie (typu U) na całą misę zlewu w dnie i tyle skrzyni — misa wchodzi w szafkę.
    if (k === 0) el.siphonCutout = { w: Math.round(Math.min(620, Math.max(300, innerW - 140))), d: Math.round(Math.min(420, Math.max(240, boxDepth - 60))) };
    els.push(el);
  }
  const conns = makeCornerConnections(p.connectionTop || 'confirmat', p.connectionBottom || 'confirmat', w, h, d, t, p.topOverlap || 'sides');
  const all = els.concat(conns);
  all.forEach((e) => { e.transform.y += h / 2; });
  return all;
}

// Szafka pod piekarnik (60 cm): korpus (bez półek i drzwi) + niska szuflada pod piekarnikiem; piekarnik jako dekor 'piekarnik'.
export function generateOvenCabinet(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides', undefined, true);
  const innerW = w - 2 * t;
  const drH = Math.max(60, p.drawerHeight || 115);
  const gap = 3;
  const rLen = 350;
  els.push({ id: store.newId(), type: 'drawer', name: tr('n.drawer'), width: w - 6, height: drH, depth: rLen, openingWidth: innerW, runner: p.runner || 'lm-rolkowa', runnerLength: rLen, dimsV: 2, connector: 'confirmat', frontThickness: t, boardThickness: 16, bottomThickness: 16, handle: true, materialId: matId, grain: 0, transform: { x: 0, y: -h / 2 + gap + drH / 2, z: d / 2, rx: 0, ry: 0, rz: 0 } });
  els.forEach((e) => { e.transform.y += h / 2; });
  return els;
}

// Szafka narożna 90° (ślepy narożnik): obrys L o ramionach A (wzdłuż ściany tylnej) i B (wzdłuż ściany lewej),
// głębokość ramion depth, front po skosie 45° z pojedynczymi drzwiami (~480 mm dla 900x900). Nóżki regulowane.
// S233: mechanizm narożnej 900×900 — brak / karuzela 3/4 / LeMans / Magic corner.
export const CORNER_MECHANISMS = ['none', 'karuzela', 'lemans', 'magic'];
export function normalizeCornerMechanism(v) {
  const s = String(v == null ? '' : v).trim().toLowerCase();
  if (s === 'lemans' || s === 'le mans' || s === 'le-mans') return 'lemans';
  if (s === 'magic' || s === 'magic-corner' || s === 'magiccorner' || s === 'magic corner') return 'magic';
  if (s === 'karuzela' || s === 'carousel' || s === 'carousel34' || s === '3/4' || s === 'karuzela34') return 'karuzela';
  return 'none';
}

export function generateCornerCabinet(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const t = Math.max(14, Number(p.thickness) || 18);
  const A = Math.max(600, Number(p.armA) || Number(p.width) || 900);
  const B = Math.max(600, Number(p.armB) || 900);
  const h = Math.max(400, Number(p.height) || 720);
  const d = Math.min(Math.max(300, Number(p.depth) || 560), A - 60, B - 60);
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebShelf = { top: true, bottom: true, left: false, right: false };
  const cx = A / 2, cz = B / 2; // współrzędne narożnika (0..A, 0..B) -> lokalne wyśrodkowane
  const els = [];
  // Boki: lewy (przy ścianie) pełna długość B, prawy wzdłuż ściany tylnej do początku skosu (d)
  els.push(tplPanel(tr('n.leftSide'), B, h, t, matId, t / 2 - cx, h / 2, B / 2 - cz, 0, Math.PI / 2, 0, ebAll));
  els.push(tplPanel(tr('n.rightSide'), d, h, t, matId, A - t / 2 - cx, h / 2, d / 2 - cz, 0, Math.PI / 2, 0, ebAll));
  // Tył (płyta) między bokami + konfirmaty
  const back = tplPanel(tr('n.back'), A - 2 * t, h, t, matId, A / 2 - cx, h / 2, t / 2 - cz, 0, 0, 0, ebAll);
  back.backBoard = true;
  els.push(back);
  for (const [bx, ry] of [[t + 2 - cx, -Math.PI / 2], [A - t - 2 - cx, Math.PI / 2]]) {
    for (const fy of [0.25, 0.75]) {
      const c = store.newConnection('confirmat', { x: bx, y: h * fy, z: t / 2 - cz });
      c.transform.ry = ry;
      els.push(c);
    }
  }
  // Powrót frontowy (wzdłuż ściany lewej, przed skosem)
  els.push(tplPanel(tr('n.frontReturn'), Math.max(20, d - t), h, t, matId, (t + d) / 2 - cx, h / 2, B - t / 2 - cz, 0, 0, 0, ebAll));
  // Dno i półki: pięciokątny obrys (t, t) - (A-t, t) - (A-t, d) - (d, B-t) - (t, B-t) w układzie płyty (rx=-90°)
  const poly = [[t - cx, -(t - cz)], [A - t - cx, -(t - cz)], [A - t - cx, -(d - cz)], [d - cx, -(B - t - cz)], [t - cx, -(B - t - cz)]];
  const pw = A - 2 * t, ph = B - 2 * t;
  els.push({ id: store.newId(), type: 'panel', name: tr('n.bottom'), width: pw, height: ph, thickness: t, materialId: matId, grain: 0, edgeBanding: ebAll, poly, transform: { x: 0, y: t / 2, z: 0, rx: -Math.PI / 2, ry: 0, rz: 0 } });
  const shelfCount = Math.max(0, Math.min(4, Math.round(p.shelfCount != null ? Number(p.shelfCount) : 1)));
  for (let i = 0; i < shelfCount; i++) {
    const sy = t + ((i + 1) * (h - 2 * t)) / (shelfCount + 1);
    els.push({ id: store.newId(), type: 'panel', name: tr('n.shelf'), width: pw, height: ph, thickness: t, materialId: matId, grain: 0, edgeBanding: ebShelf, poly, transform: { x: 0, y: sy, z: 0, rx: -Math.PI / 2, ry: 0, rz: 0 } });
  }
  // Drzwi po skosie 45° między ramionami (od (A,d) do (d,B))
  const L = Math.hypot(A - d, B - d);
  const theta = Math.atan2(B - d, A - d);
  const nx = (B - d) / L, nz = (A - d) / L;
  const doorW = Math.max(220, L - 6), doorH = h - 6;
  const door = tplDoor(tr('n.cornerDoor'), doorW, doorH, t, matId, (A + d) / 2 - cx + nx * (t / 2 + 2), h / 2, (d + B) / 2 - cz + nz * (t / 2 + 2), hingeCountFor(doorH, doorW), 'left');
  door.transform.ry = theta;
  door.noCollide = true; // AABB skośnych drzwi nachodzi na korpus — jak płyty ścięte szafy pod skosem
  door.cornerSwing = true; // S233: skrzydło skośne otwiera się w pokój (limit kolizji nie modeluje frontu 45°)
  els.push(door);
  // S233: mechanizm wewnątrz narożnej 900×900 — widoczny po otwarciu drzwi skośnych 45°.
  // LeMans: 2 kosze łyżkowe na ramionach obracających się z drzwiami (~100°).
  // Magic corner: przedni kosz wysuwany + tylny kosz obracający się; karuzela 3/4: słupek + 2 półki.
  const mech = normalizeCornerMechanism(p.mech);
  if (mech !== 'none') {
    const dxc = (A + d) / 2 - cx + nx * (t / 2 + 2);
    const dzc = (d + B) / 2 - cz + nz * (t / 2 + 2);
    // oś zawiasu drzwi skośnych (hingeSide 'left' → lewy koniec skrzydła w układzie drzwi: x = -doorW/2)
    const hx = dxc - (doorW / 2) * Math.cos(theta) - (t / 2) * Math.sin(theta);
    const hz = dzc + (doorW / 2) * Math.sin(theta) - (t / 2) * Math.cos(theta);
    const mw = Math.max(180, Math.round(doorW * 0.82));
    const md = Math.max(200, Math.min(400, Math.round(B - 2 * t - 130)));
    const mh = Math.max(240, h - 2 * t - 150);
    if (mech === 'lemans') {
      els.push({ id: store.newId(), type: 'appliance', appliance: 'lemans', name: tr('n.lemans'), width: mw, height: mh, depth: md, materialId: matId, grain: 0, noCollide: true, mechAngle: 100, mechHingeSide: 'left', mechTravel: 420, transform: { x: hx, y: h / 2, z: hz, rx: 0, ry: theta, rz: 0 } });
    } else if (mech === 'magic') {
      els.push({ id: store.newId(), type: 'appliance', appliance: 'magic-corner', name: tr('n.magicCorner') + ' — ' + tr('n.magicRear'), width: mw, height: mh, depth: md, materialId: matId, grain: 0, noCollide: true, mechAngle: 90, mechHingeSide: 'left', mechTravel: 420, transform: { x: hx, y: h / 2, z: hz, rx: 0, ry: theta, rz: 0 } });
      els.push({ id: store.newId(), type: 'appliance', appliance: 'magic-front', name: tr('n.magicCorner') + ' — ' + tr('n.magicFront'), width: Math.max(160, Math.round(mw * 0.82)), height: Math.max(180, Math.round(mh * 0.55)), depth: md, materialId: matId, grain: 0, noCollide: true, cargoTravel: 420, transform: { x: dxc, y: h / 2, z: dzc, rx: 0, ry: theta, rz: 0 } });
    } else if (mech === 'karuzela') {
      const r = Math.max(180, Math.round(Math.min(A, B) / 2 - t - 70));
      els.push({ id: store.newId(), type: 'appliance', appliance: 'carousel', name: tr('n.karuzela34'), width: 2 * r, height: Math.max(220, h - 2 * t - 60), depth: 2 * r, materialId: matId, grain: 0, noCollide: true, mechAngle: 70, carouselRadius: r, transform: { x: r + 24 + t - cx, y: h / 2, z: r + 24 + t - cz, rx: 0, ry: 0, rz: 0 } });
    }
  }
  return els;
}

// S233/S233b/S233d: narożna 128×60 w stylu IKEA METOD — korpus 1280×600 (głębokość jak zwykłe korpusy, bez wystawania przed linię frontów),
// JEDNO skrzydło ~640 (drugi bok jest zawsze zasłonięty sąsiednim ciągiem → stały front bez zawiasów) i karuzela 3/4 (słupek + 2 półki obrotowe z koszami).
// Wpina się w róg: armA = 1280, armB = 600. p.doorSide: 'left' | 'right' — strona skrzydła (domyślnie strona oddalona od narożnika).
export function generateCornerCarousel(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const t = Math.max(14, Number(p.thickness) || 18);
  const A = Math.max(900, Number(p.armA) || Number(p.width) || 1280);
  const B = Math.max(480, Number(p.armB) || Number(p.depth) || 600); // gabaryt z frontem (600 = jak korpusy 60)
  const h = Math.max(400, Number(p.height) || 720);
  const Bb = Math.max(360, B - t); // korpus 582 = 600 - skrzydło 18 (płyta wpuszczona: front licuje z 600)
  const els = boxCabinet(A, h, Bb, t, matId, p.backType || 'board', p.backMount || 'rear', 'sides', undefined, true);
  const dh = h - 6, zf = Bb / 2 + t / 2, gap = 3;
  // S233d: JEDNO skrzydło (1 × ~640) — drugie skrzydło i tak nie otworzy się przy sąsiednim ciągu.
  // Druga połowa frontu to front stały (panel maskujący) — bez zawiasów, bez uchwytu.
  const dw = Math.round((A - 3 * gap) / 2); // nominalnie 640 (636 mm)
  const off = dw / 2 + gap / 2;
  const side = p.doorSide === 'left' ? 'left' : 'right';
  // S277: mechanizm narożnej 128×60 — karuzela 3/4 (domyślnie), LeMans II lub Magic Corner II (2 osie: obrót ~90° + wysuw).
  const rawMech = p.mech;
  const mech = (rawMech == null || rawMech === '') ? 'karuzela' : normalizeCornerMechanism(rawMech);
  const cDoor = tplDoor(tr('n.door'), dw, dh, t, matId, side === 'left' ? -off : off, 0, zf, hingeCountFor(dh, dw), side);
  // S244: skrzydło narożnej w stylu ciągu (shaker/milled + wykończenie) i z wybranym uchwytem.
  const cFS = normalizeFrontStyle(p.frontStyle);
  if (cFS !== 'flat') {
    cDoor.frontStyle = cFS;
    if (cFS === 'milled') cDoor.frontProfile = normalizeFrontProfile(p.frontProfile);
    const cFin = normalizeFinish(p.finish);
    if (cFin) cDoor.finish = cFin;
  }
  if (p.handleModel) cDoor.handleModel = p.handleModel;
  els.push(cDoor);
  els.push(tplPanel(tr('n.cornerFixedFront'), dw, dh, t, matId, side === 'left' ? off : -off, 0, zf, 0, 0, 0, { top: true, bottom: true, left: true, right: true }));
  // Karuzela 3/4: słupek + 2 półki obrotowe z koszami; oś = słupek w narożniku korpusu
  // S277: mechanizmy wieloosiowe (LeMans II / Magic Corner II) — własne elementy; karuzela 3/4 bez zmian (S233).
  const mh = Math.max(240, h - 2 * t - 60);
  const sx = side === 'left' ? 1 : -1;
  const mpx = -sx * 180, mpz = -120 + t / 2; // słupek obrotu (oś 1); oś 2 = wysuw w +z (mechTravel / cargoTravel)
  if (mech === 'lemans') {
    els.push({ id: store.newId(), type: 'appliance', appliance: 'lemans2', name: tr('n.lemans2'), width: 480, height: mh, depth: 380, materialId: matId, grain: 0, noCollide: true, mechAngle: 90, mechHingeSide: side, mechTravel: 480, transform: { x: mpx, y: 0, z: mpz, rx: 0, ry: 0, rz: 0 } });
  } else if (mech === 'magic') {
    els.push({ id: store.newId(), type: 'appliance', appliance: 'magic2-rear', name: tr('n.magic2Rear'), width: 460, height: mh, depth: 380, materialId: matId, grain: 0, noCollide: true, mechAngle: 90, mechHingeSide: side, mechTravel: 480, transform: { x: mpx, y: 0, z: mpz, rx: 0, ry: 0, rz: 0 } });
    els.push({ id: store.newId(), type: 'appliance', appliance: 'magic2-front', name: tr('n.magic2Front'), width: 560, height: mh, depth: 380, materialId: matId, grain: 0, noCollide: true, cargoTravel: 480, mechHingeSide: side, transform: { x: sx * -320, y: 0, z: 40 + t / 2, rx: 0, ry: 0, rz: 0 } });
  } else if (mech !== 'none') {
    const r = Math.max(180, Math.round(Math.min((Bb - 2 * t) / 2 - 24, (A - 2 * t) / 2 - 60)));
    const px = -A / 2 + t + r + 20;
    const pz = -Bb / 2 + t + r + 20;
    els.push({ id: store.newId(), type: 'appliance', appliance: 'carousel', name: tr('n.karuzela34'), width: 2 * r, height: Math.max(200, h - 2 * t - 40), depth: 2 * r, materialId: matId, grain: 0, noCollide: true, mechAngle: 70, carouselRadius: r, transform: { x: px, y: 0, z: pz, rx: 0, ry: 0, rz: 0 } });
  }
  // korpus cofnięty do ściany (tył w 0), front skrzydła licuje z gabarytem B (600)
  els.forEach((e) => { e.transform.y += h / 2; e.transform.z -= t / 2; });
  return els;
}

// S233: ślepy narożnik 68×56 — korpus 680×560 z drzwiami 680 (zawias od strony pokoju) albo panelem maskującym (p.mask),
// półka, nóżki. Wpina się w róg: armA = 680 wzdłuż ściany, armB = 560 wzdłuż sąsiedniej ściany.
export function generateBlindCorner(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const t = Math.max(14, Number(p.thickness) || 18);
  const A = Math.max(450, Number(p.armA) || Number(p.width) || 680);
  const B = Math.max(400, Number(p.armB) || Number(p.depth) || 560);
  const h = Math.max(400, Number(p.height) || 720);
  const els = boxCabinet(A, h, B, t, matId, p.backType || 'board', p.backMount || 'rear', 'sides', undefined, true);
  const innerW = A - 2 * t, innerD = B - 2 * t, innerH = h - 2 * t;
  const shelfCount = Math.max(0, Math.min(3, Math.round(p.shelfCount != null ? Number(p.shelfCount) : 1)));
  for (let i = 0; i < shelfCount; i++) {
    const sy = -h / 2 + t + ((i + 1) * innerH) / (shelfCount + 1);
    els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, sy, 0, -Math.PI / 2, 0, 0, { top: false, bottom: false, left: false, right: false }));
  }
  const dh = h - 6, dw = A - 6, zf = B / 2 + t / 2;
  if (p.mask === true || p.blindPanel === true) {
    // panel maskujący zamiast drzwi (martwy narożnik podciągnięty pod sąsiedni ciąg)
    els.push(tplPanel(tr('n.blindPanel'), dw, dh, t, matId, 0, 0, zf, 0, 0, 0, { top: true, bottom: true, left: true, right: true }));
  } else {
    els.push(tplDoor(tr('n.door'), dw, dh, t, matId, 0, 0, zf, hingeCountFor(dh, dw), p.doorOpenDir === 'left' ? 'left' : 'right'));
  }
  els.forEach((e) => { e.transform.y += h / 2; });
  return els;
}

// Szafka wisząca pod okap (np. 600 x 360 x 300) z wbudowanym okapem podszafkowym (dekor 'hoodbuilt' pod dnem).
export function generateHoodCabinet(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = Math.max(300, Number(p.width) || 600), h = Math.max(200, Number(p.height) || 360), d = Math.max(150, Number(p.depth) || 300), t = Number(p.thickness) || 18;
  const els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'top', undefined, false);
  const innerW = w - 2 * t, innerH = h - 2 * t, innerD = d - 2 * t;
  const shelfCount = Math.max(0, Number(p.shelfCount) || 0);
  for (let i = 0; i < shelfCount; i++) {
    const y = -h / 2 + t + ((i + 1) * innerH) / (shelfCount + 1);
    els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, y, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: false, right: false }));
  }
  const nd = p.doors != null ? Number(p.doors) : 2;
  let doors;
  if (p.hoodFull) {
    // S141: pełna wysokość (do sufitu) — front dolny 360 mm + front górny nad nim.
    const lowerH = Math.min(360, h / 2);
    const upperH = Math.max(0, h - lowerH);
    const lowerY = -h / 2 + lowerH / 2;
    const upperY = -h / 2 + lowerH + upperH / 2;
    doors = generateDoors(w, lowerH, d, t, matId, nd, p.doorMount || 'external', p.doorOpenDir || 'left', lowerH, lowerY);
    if (upperH > 60) doors = doors.concat(generateDoors(w, upperH, d, t, matId, nd, p.doorMount || 'external', p.doorOpenDir || 'left', upperH, upperY));
  } else {
    doors = generateDoors(w, h, d, t, matId, nd, p.doorMount || 'external', p.doorOpenDir || 'left');
  }
  const conns = makeCornerConnections(p.connectionTop || 'eccentric', p.connectionBottom || 'confirmat', w, h, d, t, p.topOverlap || 'top', false);
  const all = els.concat(doors).concat(conns);
  all.forEach((e) => { e.transform.y += h / 2; });
  if (p.hood !== false) {
    const hh = HOOD_BUILT_H, hw = Math.max(360, w - 40), hd = Math.max(220, d - 30); // S199/S206: smukły okap podszafkowy ~62 mm
    all.push({ id: store.newId(), type: 'appliance', appliance: 'hoodbuilt', name: tr('n.hoodBuilt'), width: hw, height: hh, depth: hd, materialId: matId, grain: 0, kitchenRun: true, transform: { x: 0, y: -hh, z: 15, rx: 0, ry: 0, rz: 0 } });
  }
  return all;
}

// S141: rury pod zlewem — element instalacji (nie płyta, nie AGD): 2 pionowe podejścia + syfon/odpływ.
// Geometria proceduralna w appliances.js (appliance 'sink-pipes'); w BOM osobna pozycja instalacyjna.
export function generateSinkPipes(p) {
  const w = Math.max(300, Number(p.width) || 800), h = Math.max(200, Number(p.height) || 720), d = Math.max(250, Number(p.depth) || 560);
  return [{
    id: store.newId(), type: 'appliance', appliance: 'sink-pipes', name: tr('n.sinkPipes'),
    width: w, height: h, depth: d, materialId: p.materialId || null, grain: 0,
    noCollide: true, kitchenRun: true, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
  }];
}

// Szafka-kosz: dolna szafka 400-500 mm z koszem na śmieci 2 x 30 l na wysuwnicy (front pullout + 2 kosze).
export function generateWasteCabinet(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = Math.max(350, Math.min(600, Number(p.width) || 450));
  const h = Math.max(400, Number(p.height) || 720), d = Math.max(400, Number(p.depth) || 560), t = Number(p.thickness) || 18;
  const els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides', undefined, true);
  const innerW = w - 2 * t, innerH = h - 2 * t, innerD = d - 2 * t;
  const shelfCount = Math.max(0, Number(p.shelfCount) || 0);
  for (let i = 0; i < shelfCount; i++) {
    const y = -h / 2 + t + ((i + 1) * innerH) / (shelfCount + 1);
    els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, y, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: false, right: false }));
  }
  const ebAll = { top: true, bottom: true, left: true, right: true };
  // front wysuwany (pullout — jak cargo)
  els.push({ id: store.newId(), type: 'door', doorType: 'pullout', name: tr('n.wasteFront'), width: w - 6, height: h - 6, thickness: t, materialId: matId, grain: 0, hingeCount: 0, handle: true, cargoTravel: Math.max(100, Math.round(innerD * 0.85)), edgeBanding: ebAll, transform: { x: 0, y: 0, z: d / 2 + t / 2, rx: 0, ry: 0, rz: 0 } });
  // S157: kosze na odpady — 2x30 l (standard) albo segregacja 2x15 / 3x15 l (kolorowe pojemniki).
  const cfg = normalizeWasteConfig(p.wasteConfig);
  const count = cfg === '3x15' ? 3 : 2;
  const gap = cfg === '3x15' ? 8 : 16;
  const binW = Math.max(80, count === 3 ? (innerW - gap * (count + 1)) / count : (innerW - 34) / 2);
  const binH = cfg === '2x30' ? Math.min(340, Math.max(200, h - 2 * t - 120)) : Math.min(280, Math.max(180, h - 2 * t - 200));
  const binD = Math.min(420, Math.max(200, innerD - 60));
  const by = -h / 2 + t + 35;
  const bz = d / 2 - t - 20 - binD / 2;
  const totalW = count * binW + (count - 1) * gap;
  const colors = cfg === '2x15' ? [0xd9a441, 0x3f8f5a] : (cfg === '3x15' ? [0xd9a441, 0x3f8f5a, 0x3b82c4] : []);
  for (let i = 0; i < count; i++) {
    const el = { id: store.newId(), type: 'appliance', appliance: 'waste-bin', name: (cfg === '2x30' ? tr('n.wasteBin') : tr('n.wasteBin15')) + ' ' + (i + 1), width: binW, height: binH, depth: binD, materialId: matId, grain: 0, wasteConfig: cfg, binSlot: i + 1, transform: { x: -totalW / 2 + binW / 2 + i * (binW + gap), y: by, z: bz, rx: 0, ry: 0, rz: 0 } };
    if (colors[i] != null) el.binColor = colors[i];
    els.push(el);
  }
  const conns = makeCornerConnections(p.connectionTop || 'confirmat', p.connectionBottom || 'confirmat', w, h, d, t, p.topOverlap || 'sides', true);
  const all = els.concat(conns);
  all.forEach((e) => { e.transform.y += h / 2; });
  return all;
}

// Obudowa lodówki do zabudowy: słupek 600 mm z niszą na lodówkę (front dolny i górny, półki niszy).
export function generateFridgeHousing(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = Math.max(500, Number(p.width) || 600), h = Math.max(1500, Number(p.height) || 2100), d = Math.max(400, Number(p.depth) || 560), t = Number(p.thickness) || 18;
  const els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides', undefined, false);
  const innerW = w - 2 * t, innerD = d - 2 * t;
  const nicheB = Math.max(0, Math.min(300, Number(p.nicheBottom != null ? p.nicheBottom : 100)));
  const nicheH = Math.max(1000, Math.min(h - 2 * t - nicheB - 80, Number(p.nicheHeight) || 1780));
  const ebShelf = { top: true, bottom: true, left: false, right: false };
  const yB = -h / 2 + nicheB + t / 2;
  const yT = -h / 2 + nicheB + nicheH - t / 2;
  els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, yB, 0, -Math.PI / 2, 0, 0, ebShelf));
  els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, yT, 0, -Math.PI / 2, 0, 0, ebShelf));
  const external = (p.doorMount || 'external') === 'external';
  const zDoor = external ? d / 2 + t / 2 : d / 2 - t / 2;
  const dw = w - 6;
  // S295: strona zawiasów obudowy (front nad lodówką i kratka) — jak skrzydła lodówki; domyślnie prawo.
  const hinge = p.hingeSide === 'left' ? 'left' : 'right';
  if (nicheB >= 60) {
    const dh = Math.max(40, nicheB - 6);
    // S295: dolny pas obudowy to kratka wentylacyjna (wlot powietrza pod lodówkę do zabudowy),
    // nie skrzydło z uchwytem — kolumna czyta się wtedy jak lodówka, a nie zwykła szafka.
    els.push({
      id: store.newId(), type: 'appliance', appliance: 'fridge-vent', name: tr('n.fridgeVent'), noCollide: true,
      width: dw, height: dh, depth: t, materialId: matId, grain: 0,
      transform: { x: 0, y: -h / 2 + nicheB / 2, z: zDoor, rx: 0, ry: 0, rz: 0 }
    });
  }
  const topZone = h - nicheB - nicheH;
  if (topZone >= 60) {
    const dh = Math.max(40, topZone - 6);
    els.push(tplDoor(tr('n.door') + ' (góra)', dw, dh, t, matId, 0, h / 2 - topZone / 2, zDoor, hingeCountFor(dh, dw), hinge));
  }
  // S244: fronty obudowy lodówki w stylu kuchni (shaker/milled + wykończenie mat/gloss) i model uchwytu.
  const frStyle = normalizeFrontStyle(p.frontStyle);
  const frFinish = normalizeFinish(p.finish);
  els.forEach((e) => {
    if (!e) return;
    if (e.type === 'door') {
      if (frStyle !== 'flat') e.frontStyle = frStyle;
      if (frFinish) e.finish = frFinish;
      if (p.handleModel) e.handleModel = p.handleModel;
    }
    e.transform.y += h / 2;
  });
  return els;
}

// S238: szafka pod lodówkę podblatową (600×820×560) — korpus bez nóg i bez frontów.
// Drzwi 600×714, kratka wentylacyjna 100 mm i korpus lodówki są w dekoracji lodowka-podblatowa (appliance fridge-under).
export function generateUnderCounterFridge(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = Math.max(500, Number(p.width) || 600);
  const h = Math.max(700, Number(p.height) || 820);
  const d = Math.max(400, Number(p.depth) || 560);
  const t = Math.max(12, Number(p.thickness) || 18);
  const els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides', undefined, false);
  els.forEach((e) => { e.transform.y += h / 2; });
  return els;
}

// Słupek (wysoka szafka 600×2100) z wbudowanym piekarnikiem / mikrofalą (S140).
// Konfiguracje AGD: 'oven' (piekarnik), 'oven+microwave' (piekarnik + mikrofala nad nim),
// 'oven+microwave+warmer' (piekarnik + mikrofala + podgrzewacz nad nią), 'microwave' (sama mikrofala).
export function normalizeTallOvenConfig(v) {
  return v === 'oven+microwave' || v === 'microwave' || v === 'oven+microwave+warmer' ? v : 'oven';
}
// Wysokości stref AGD (mm): podgrzewacz standardowy 141 mm (np. 600×141).
export const WARMER_H = 141;

// Wysokości stref AGD w słupku (mm, od podłogi, 0..h) — wspólne dla szablonu 3D i elewacji 2D.
// Piekarnik: dół 880, góra 1475 (środek 1177,5); mikrofala: dół 1485, góra 1873 (nad piekarnikiem).
export function tallOvenSlots(hArg, config) {
  const h = Math.max(600, Number(hArg) || 2100);
  const cfg = normalizeTallOvenConfig(config);
  const gap = 10, ovenH = 595, mwH = 388, warmerH = WARMER_H, minTop = 60, ovenBottomStd = 880, mwBottomStd = 1485;
  let ovenBottom = null, mwBottom = null, warmerBottom = null;
  if (cfg === 'microwave') {
    mwBottom = Math.max(120, Math.min(mwBottomStd, Math.round(h - mwH - gap - minTop)));
  } else {
    const hasMw = cfg === 'oven+microwave' || cfg === 'oven+microwave+warmer';
    const hasWarmer = cfg === 'oven+microwave+warmer';
    const reserve = ovenH + (hasMw ? mwH + gap : 0) + (hasWarmer ? warmerH + gap : 0) + gap + minTop;
    ovenBottom = Math.max(120, Math.min(ovenBottomStd, Math.round(h - reserve)));
    if (hasMw) {
      const mb = ovenBottom + ovenH + gap;
      if (mb + mwH + gap + minTop <= h) mwBottom = mb; // przy zbyt niskim słupku zostaje sam piekarnik
    }
    if (hasWarmer && mwBottom != null) {
      const wb = mwBottom + mwH + gap;
      if (wb + warmerH + gap + minTop <= h) warmerBottom = wb;
    }
  }
  const ovenTop = ovenBottom != null ? ovenBottom + ovenH : null;
  const mwTop = mwBottom != null ? mwBottom + mwH : null;
  const warmerTop = warmerBottom != null ? warmerBottom + warmerH : null;
  const firstBottom = ovenBottom != null ? ovenBottom : mwBottom;
  const lastTop = warmerTop != null ? warmerTop : (mwTop != null ? mwTop : ovenTop);
  const topZoneStart = lastTop + gap; // górna powierzchnia półki nad AGD
  return {
    h, config: cfg, gap, ovenH, mwH, warmerH,
    ovenBottom, ovenTop, mwBottom, mwTop, warmerBottom, warmerTop, topZoneStart,
    bottomFront: { y0: 3, y1: Math.max(4, firstBottom - 3) },
    topFront: { y0: topZoneStart + 3, y1: h - 3 }
  };
}

// Obudowa słupka AGD: korpus (bez nóżek) + półki tworzące nisze pod piekarnik/mikrofalę
// + fronty w materiale kuchni (dół pod AGD — szuflada, góra nad AGD), szczeliny 3 mm.
// Same urządzenia (piekarnik, mikrofala) to dekoracje wstawiane przez kitchen.js w niszach.
export function generateTallOvenHousing(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = Math.max(400, Number(p.width) || 600);
  const h = Math.max(600, Number(p.height) || 2100);
  const d = Math.max(300, Number(p.depth) || 560);
  const t = Math.max(12, Number(p.thickness) || 18);
  const s = tallOvenSlots(h, p.agdConfig);
  const els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides', undefined, false);
  const innerW = w - 2 * t, innerD = d - 2 * t;
  const ebShelf = { top: true, bottom: true, left: false, right: false };
  const addShelf = (surfaceY) => {
    els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, surfaceY - t / 2 - h / 2, 0, -Math.PI / 2, 0, 0, ebShelf));
  };
  // Półki: pod AGD, między piekarnikiem a mikrofalą (gdy 2 urządzenia) i nad AGD (pod frontem górnym)
  addShelf(s.ovenBottom != null ? s.ovenBottom : s.mwBottom);
  if (s.ovenBottom != null && s.mwBottom != null) addShelf(s.mwBottom);
  if (s.mwBottom != null && s.warmerBottom != null) addShelf(s.warmerBottom);
  addShelf(s.topZoneStart);
  // Półka w dolnej części (za frontem dolnym)
  const bottomDrawers = Math.max(0, Math.min(3, Math.round(Number(p.drawers) || 0)));
  const bottomH = s.bottomFront.y1 - s.bottomFront.y0;
  if (bottomH >= 420 && bottomDrawers < 1) addShelf(Math.round(s.bottomFront.y0 + bottomH / 2));
  // Fronty w materiale kuchni (styl jak 'tall'/'obudowa-lodowki'): szczeliny 3 mm wokół
  const external = (p.doorMount || 'external') === 'external';
  const zDoor = external ? d / 2 + t / 2 : d / 2 - t / 2;
  const dw = w - 6;
  const addFront = (y0, y1, name) => {
    const fh = Math.max(30, y1 - y0);
    els.push(tplDoor(name, dw, fh, t, matId, 0, (y0 + y1) / 2 - h / 2, zDoor, hingeCountFor(fh, dw), 'left'));
  };
  if (bottomDrawers >= 1) {
    // S288: szuflady u dołu słupka AGD (zamiast skrzydła/półki) — strefa od podłogi do półki pod piekarnikiem.
    const gap = 3;
    // dolna krawędź półki pod AGD (płyta 18 mm) jest nad szufladami — zostaw 3 mm szczeliny
    const z0 = s.bottomFront.y0, z1 = s.bottomFront.y1 - t;
    const dh = (z1 - z0 - (bottomDrawers + 1) * gap) / bottomDrawers;
    const runnerSys = drawerSystemFor({ runner: p.runner || DEFAULT_DRAWER_SYSTEM });
    const maxBox = Math.max(50, innerD - 4);
    const rLen = pickRunnerLength(runnerSys, maxBox);
    const boxDepth = Math.max(50, Math.min(rLen, innerD));
    const drawerThickness = p.drawerThickness || 16;
    for (let i = 0; i < bottomDrawers; i++) {
      els.push({
        id: store.newId(), type: 'drawer', name: tr('n.drawer') + ' ' + (i + 1),
        width: dw, height: dh, depth: boxDepth,
        openingWidth: innerW, runner: runnerSys.id, runnerLength: boxDepth, dimsV: 2, connector: (p.drawerConnector || 'confirmat'),
        frontThickness: t, boardThickness: drawerThickness, bottomThickness: runnerSys.bottomThickness || 16,
        materialId: matId, grain: 0, transform: { x: 0, y: z0 + gap + dh / 2 + i * (dh + gap) - h / 2, z: d / 2, rx: 0, ry: 0, rz: 0 }
      });
    }
  } else {
    addFront(s.bottomFront.y0, s.bottomFront.y1, tr('n.ovenTowerBottom'));
  }
  if (s.topFront.y1 - s.topFront.y0 >= 30) addFront(s.topFront.y0, s.topFront.y1, tr('n.ovenTowerTop'));
  els.forEach((e) => { e.transform.y += h / 2; });
  return els;
}

// S238: kombi cargo + AGD (słupek 600×2100): nisze AGD jak w słupku + front wysuwany z koszami cargo pod piekarnikiem.
export function generateTallOvenCargoHousing(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = Math.max(400, Number(p.width) || 600);
  const h = Math.max(600, Number(p.height) || 2100);
  const d = Math.max(300, Number(p.depth) || 560);
  const t = Math.max(12, Number(p.thickness) || 18);
  const s = tallOvenSlots(h, p.agdConfig);
  const els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides', undefined, false);
  const innerW = w - 2 * t, innerD = d - 2 * t;
  const ebShelf = { top: true, bottom: true, left: false, right: false };
  const addShelf = (surfaceY) => { els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, surfaceY - t / 2 - h / 2, 0, -Math.PI / 2, 0, 0, ebShelf)); };
  addShelf(s.ovenBottom != null ? s.ovenBottom : s.mwBottom);
  if (s.ovenBottom != null && s.mwBottom != null) addShelf(s.mwBottom);
  if (s.mwBottom != null && s.warmerBottom != null) addShelf(s.warmerBottom);
  addShelf(s.topZoneStart);
  const external = (p.doorMount || 'external') === 'external';
  const zDoor = external ? d / 2 + t / 2 : d / 2 - t / 2;
  const dw = w - 6;
  if (s.topFront.y1 - s.topFront.y0 >= 30) {
    const fh = Math.max(30, s.topFront.y1 - s.topFront.y0);
    els.push(tplDoor(tr('n.ovenTowerTop'), dw, fh, t, matId, 0, (s.topFront.y0 + s.topFront.y1) / 2 - h / 2, zDoor, hingeCountFor(fh, dw), 'left'));
  }
  const firstBottom = s.ovenBottom != null ? s.ovenBottom : s.mwBottom;
  const cargoTop = Math.max(40, firstBottom - s.gap);
  const cargoH = Math.max(40, cargoTop - 3);
  if (cargoH >= 240) {
    const ebAll = { top: true, bottom: true, left: true, right: true };
    const cg = store.newId('cg'); // S263
    els.push({ id: store.newId(), type: 'door', doorType: 'pullout', cargoGroup: cg, name: tr('n.cargoFront'), width: dw, height: cargoH, thickness: t, materialId: matId, grain: 0, hingeCount: 0, handle: true, cargoTravel: Math.max(100, Math.round(innerD * 0.85)), edgeBanding: ebAll, transform: { x: 0, y: 3 + cargoH / 2 - h / 2, z: d / 2 + t / 2, rx: 0, ry: 0, rz: 0 } });
    const nB = Math.max(2, Math.min(5, Math.round(Number(p.cargoBaskets) || 3)));
    const bh = Math.max(90, Math.min(160, (cargoH - 70) / nB - 22));
    const bw = innerW - 26, bd = innerD - 50;
    const y0 = 30 + bh / 2;
    const span = Math.max(0, cargoH - 60 - bh);
    for (let i = 0; i < nB; i++) {
      const y = y0 + (i * span) / Math.max(1, nB - 1);
      els.push({ id: store.newId(), type: 'appliance', appliance: 'cargo-basket', cargoGroup: cg, cargoTravel: Math.max(100, Math.round(innerD * 0.85)), name: tr('n.cargoBasket') + ' ' + (i + 1), width: bw, height: bh, depth: bd, materialId: matId, grain: 0, cargoWidth: Math.round(w), cargoTiers: 1, transform: { x: 0, y: y - h / 2, z: d / 2 - t - 14 - bd / 2, rx: 0, ry: 0, rz: 0 } });
    }
  } else {
    const fh = Math.max(30, s.bottomFront.y1 - s.bottomFront.y0);
    els.push(tplDoor(tr('n.ovenTowerBottom'), dw, fh, t, matId, 0, (s.bottomFront.y0 + s.bottomFront.y1) / 2 - h / 2, zDoor, hingeCountFor(fh, dw), 'left'));
  }
  els.forEach((e) => { e.transform.y += h / 2; });
  return els;
}

// Szafa przesuwna: korpus + wnętrze (sekcje / półki / drążek / szuflady) + drzwi przesuwne (płaskie płyty na froncie).
// Moduły wnętrza (lista od dołu do góry w każdej sekcji):
//   { type: 'rail' }                      — drążek na wieszaki (przestrzeń auto 900 mm)
//   { type: 'shelf' }                     — półka 18 mm (przestrzeń auto 320 mm)
//   { type: 'drawer', count: n }          — n szuflad (auto 150 mm każda)
// height > 0 nadpisuje automatyczną wysokość modułu. Stare p.interior (stringi) jest mapowane na listę modułów.
// p.interior = ['hanging' | 'shelves' | 'mixed' | 'drawers', ...] — wnętrze dzielone na sekcje przegrodami.
// p.slopedTop = { low, high, side: 'left' | 'right' } — szafa pod skosem (poddasze): boki różnej wysokości, ścięty tył, skośny blat.
export function generateSlidingWardrobe(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, d = p.depth, t = p.thickness;
  const st = p.slopedTop && Number(p.slopedTop.high) - Number(p.slopedTop.low) > 1 ? p.slopedTop : null;
  const okSkos = !!st && Number(st.low) > 100 && Number(st.high) > 100 && Math.abs(Number(st.high) - Number(st.low)) > 1;
  const h = okSkos ? Math.max(Number(st.low), Number(st.high)) : p.height;
  const loH = okSkos ? Math.min(Number(st.low), Number(st.high)) : h;
  const lowLeft = !okSkos || st.side !== 'right';
  // Ścięte skrzydła (skos łamany / częściowy): 1 = skrzydła w odcinku skosu ścięte po linii sufitu.
  // 0 = wariant klasyczny (wszystkie drzwi na wys. loH + wypełnienie nad nimi).
  const cutDoors = okSkos && Number(st.cutDoors) > 0 ? Math.min(Math.max(1, Math.round(Number(st.cutDoors))), Math.max(1, Number(p.doors) || 2)) : 0;
  const drop = h - loH;
  const roomSlopeAngle = Math.max(5, Math.min(85, Number(store.slopeAngle) || 40)) * Math.PI / 180;
  const brokenSlope = okSkos && (cutDoors > 0 || !!st.broken);
  const slopeStartOff = okSkos ? Math.max(0, Number(st.start != null ? st.start : st.slopeStart) || 0) : 0;
  let slopeRun = 0;
  if (okSkos) {
    const exRun = Number(st.slopeRun) > 0 ? Number(st.slopeRun) : 0;
    if (brokenSlope) slopeRun = exRun > 0 ? exRun : (drop / Math.tan(roomSlopeAngle));
    else slopeRun = exRun > 0 ? exRun : w; // 0 = cała szerokość
    slopeRun = Math.max(1, Math.min(w, slopeRun));
    if (slopeRun >= w - 0.5) slopeRun = w;
  }
  let slopeOff = 0;
  if (okSkos && slopeRun < w - 0.5) slopeOff = Math.max(0, Math.min(w - slopeRun, slopeStartOff));
  // Odcinek skosu w lokalnym x szafy (-w/2..w/2). Poza odcinkiem sufit płaski na wysokości h.
  const segA = lowLeft ? (-w / 2 + slopeOff) : (w / 2 - slopeOff - slopeRun);
  const segB = segA + slopeRun;
  const ceilAt = (x) => {
    if (!okSkos) return h;
    if (x >= segA - 1e-6 && x <= segB + 1e-6) {
      const u = (x - segA) / Math.max(1e-6, slopeRun);
      return lowLeft ? loH + u * drop : loH + (1 - u) * drop;
    }
    return h;
  };
  // Punkty górnego obrysu (sufit/skos) w zakresie xa..xb, z uwzględnieniem skoku na początku/końcu odcinka skosu.
  const topProfile = (xa, xb) => {
    const pts = [];
    const add = (x, y) => { const pr = pts[pts.length - 1]; if (pr && Math.abs(pr[0] - x) < 0.01 && Math.abs(pr[1] - y) < 0.01) return; pts.push([x, y]); };
    if (!okSkos) { add(xa, h); add(xb, h); return pts; }
    const regs = [];
    if (segA > -w / 2 + 0.5) regs.push({ a: -w / 2, b: segA, flat: true });
    regs.push({ a: segA, b: segB, flat: false });
    if (segB < w / 2 - 0.5) regs.push({ a: segB, b: w / 2, flat: true });
    regs.forEach((r) => {
      const a = Math.max(xa, r.a), b = Math.min(xb, r.b);
      if (b - a <= 0.01) return;
      if (r.flat) { add(a, h); add(b, h); } else { add(a, ceilAt(a)); add(b, ceilAt(b)); }
    });
    return pts;
  };
  const flatIntervals = () => {
    const L = -w / 2, R = w / 2;
    if (!okSkos) return [{ a: L, b: R }];
    const out = [];
    if (segA > L + 0.5) out.push({ a: L, b: segA });
    if (segB < R - 0.5) out.push({ a: segB, b: R });
    return out;
  };
  const builtIn = okSkos ? p.builtIn !== false : p.builtIn === true;
  const plinthH = builtIn ? Math.max(40, Math.min(120, Number(p.plinthHeight) || 80)) : 0;
  const fd = d + 40, fz = 20;
  const ebSide = { top: true, bottom: true, left: true, right: false };
  const ebFlat = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const ebShelf = { top: true, bottom: true, left: false, right: false };
  const ebPartition = { top: true, bottom: true, left: true, right: false }; // przednia krawedz przegrody (od strony drzwi) oklejona
  const doorCount = Math.max(2, p.doors || 2);
  const doorHFor = okSkos ? (cutDoors ? Math.max(150, h - plinthH) : Math.max(150, loH - plinthH)) : (builtIn ? Math.max(150, h - plinthH) : h);
  const sdim = slidingDims({ width: w, height: doorHFor, depth: d, thickness: t, doors: doorCount, system: p.slideSystem || DEFAULT_SLIDING_SYSTEM });
  let els;
  const yb = -h / 2;
  if (!okSkos) {
    els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides', fd);
    if (builtIn) {
      els.push(makePlinthEl({ w: w - 2 * t, h: plinthH, t, matId, x: 0, y: -h / 2 + plinthH / 2, z: d / 2 + 40 - t / 2 }));
    }
  } else {
    els = [];
    const hL = ceilAt(-w / 2), hR = ceilAt(w / 2);
    els.push(tplPanel(tr('n.leftSide'), fd, hL, t, matId, -w / 2 + t / 2, yb + hL / 2, fz, 0, Math.PI / 2, 0, ebSide));
    els.push(tplPanel(tr('n.rightSide'), fd, hR, t, matId, w / 2 - t / 2, yb + hR / 2, fz, 0, Math.PI / 2, 0, ebSide));
    // tył — obrys zgodny z sufitem (płaska część + skos, także częściowy)
    const back = tplPanel(tr('n.back'), w - 2 * t, h, t, matId, 0, 0, -d / 2 + t / 2, 0, 0, 0, ebNone);
    const bL = -(w / 2 - t), bR = w / 2 - t;
    const bPg = topProfile(bL, bR);
    const bPts = [[bL, -h / 2], [bR, -h / 2]];
    for (let k = bPg.length - 1; k >= 0; k--) bPts.push([bPg[k][0], Math.max(-h / 2 + 1, Math.min(h / 2 - 1, bPg[k][1] - h / 2))]);
    back.poly = bPts;
    back.backBoard = true;
    els.push(back);
    els.push(tplPanel(tr('n.bottom'), w - 2 * t, fd, t, matId, 0, yb + t / 2, fz, -Math.PI / 2, 0, 0, ebFlat));
    // wierzch: płaskie części pod sufitem + skośna część pod linią skosu
    flatIntervals().forEach((fi) => {
      const len = fi.b - fi.a;
      if (len <= 1) return;
      els.push(tplPanel(tr('n.top'), len, fd, t, matId, (fi.a + fi.b) / 2, yb + h, fz, Math.PI / 2, 0, 0, ebFlat));
    });
    const Ltop = Math.hypot(slopeRun, drop);
    const angSlope = Math.atan2(drop, slopeRun) * (lowLeft ? 1 : -1);
    const xSlopeMid = (segA + segB) / 2;
    els.push(tplPanel(tr('n.top'), Ltop, fd, t, matId, xSlopeMid, yb + (loH + h) / 2, fz, Math.PI / 2, angSlope, 0, ebFlat));
    // listwa / wypełnienie frontu nad drzwiami (kryje prowadnicę; górna krawędź zgodna z sufitem/skosem)
    const tc = sdim.sys.topClear || 40;
    if (!cutDoors || builtIn) {
      const tp = topProfile(-w / 2, w / 2);
      const fPts = [];
      tp.forEach((pt) => { fPts.push([pt[0], Math.max(-h / 2 + 1, Math.min(h / 2, pt[1] - h / 2))]); });
      for (let k = tp.length - 1; k >= 0; k--) {
        const ty = Math.max(-h / 2 + 1, Math.min(h / 2, tp[k][1] - h / 2));
        const by = cutDoors ? ty - tc : Math.min(ty, -h / 2 + loH - tc);
        fPts.push([tp[k][0], Math.max(-h / 2 + 1, by)]);
      }
      const fzPos = cutDoors ? (sdim.zFront + t + 2) : (d / 2 + t / 2 - 4);
      const fasc = tplPanel(tr('n.slopedFilling'), w, h, t, matId, 0, 0, fzPos, 0, 0, 0, ebNone);
      fasc.poly = fPts;
      els.push(fasc);
    }
    if (builtIn) {
      // szafa zabudowana: cokół maskujący przy podłodze (między bokami, na równi z frontem korpusu)
      els.push(makePlinthEl({ w: w - 2 * t, h: plinthH, t, matId, x: 0, y: yb + plinthH / 2, z: d / 2 + 40 - t / 2 }));
    }
  }
  const innerW = w - 2 * t;
  const innerD = d - 2 * t;
  const innerH = h - 2 * t;
  const yBot = -h / 2 + t;
  const yTop = (okSkos ? (-h / 2 + loH) : (h / 2)) - t;
  const innerH2 = Math.max(50, yTop - yBot);
  const hangingRail = p.hangingRail !== false;
  const interiorDrawers = p.interiorDrawers || 0;
  const railZ = hangerRailZ(d, t);
  const gapD = 3;
  const addDrawers = (cx, dw, y0, zoneH, count, namePrefix) => {
    if (count <= 0 || zoneH < 40) return;
    const dh = (zoneH - (count + 1) * gapD) / count;
    if (dh < 8) return;
    // S255: szuflady cofnięte w głąb korpusu (za strefę drzwi przesuwnych) — front nie leży na skrzydle;
    // tył skrzyni zostaje przy tylnej ściance korpusu (z = -innerD/2)
    const dd = Math.max(120, innerD - 80);
    const zc = -(innerD - dd) / 2;
    for (let i = 0; i < count; i++) {
      const y = y0 + gapD + dh / 2 + i * (dh + gapD);
      els.push(makeDrawerEl({ name: tr('n.drawer') + ' ' + (namePrefix ? (namePrefix + '.') : '') + (i + 1), width: store.round(dw, 1), height: store.round(dh, 1), depth: dd, frontThickness: t, boardThickness: t, materialId: matId, x: cx, y, z: zc }));
    }
  };
  const addShelfRow = (cx, sw, count, y0, height) => {
    if (count <= 0) return;
    for (let i = 0; i < count; i++) {
      const y = y0 + (i + 1) * (height / (count + 1));
      els.push(makeShelfEl(cx, y, sw, innerD, t, matId, 0, ebShelf));
    }
  };
  const explicitMods = Array.isArray(p.interiorModules) && p.interiorModules.length ? p.interiorModules : null;
  const secTypes = explicitMods
    ? explicitMods.map((m, i) => (Array.isArray(p.interior) && p.interior[i] ? String(p.interior[i]) : 'hanging'))
    : (Array.isArray(p.interior) && p.interior.length ? p.interior.map((s) => String(s || 'hanging')) : null);

  if (secTypes) {
    // wnętrze sekcyjne: każda sekcja ma własną uporządkowaną listę modułów (od dołu do góry)
    const n = secTypes.length;
    const secW = (innerW - (n - 1) * t) / n;
    let x0i = -innerW / 2;
    for (let i = 0; i < n; i++) {
      const cx = x0i + secW / 2;
      const type = secTypes[i];
      if (i < n - 1) {
        els.push(tplPanel(tr('n.partition'), innerD, innerH2, t, matId, x0i + secW + t / 2, yBot + innerH2 / 2, 0, 0, Math.PI / 2, 0, ebPartition));
      }
      const mods = explicitMods
        ? (Array.isArray(explicitMods[i]) ? explicitMods[i] : []).map((m) => normalizeInteriorModule(m)).filter(Boolean)
        : legacyModulesForType(type, p);
      const ml = layoutInteriorModules(mods, yBot, yTop, t);
      const railW = Math.max(100, secW - 30);
      ml.items.forEach((item) => {
        if (item.type === 'rail') {
          if (!hangingRail) return;
          els.push(makeHangingRailEl({ style: 'panel', cx, y: item.railY, w: railW, matId, z: railZ }));
          addWardrobeAccessories(els, Object.assign({}, p, { hangers: Math.max(1, Math.min(10, Math.round(railW / 150))) }), railW, d, t, h, matId, cx, railW, item.railY);
        } else if (item.type === 'shelf') {
          els.push(makeShelfEl(cx, item.shelfY, secW - 4, innerD, t, matId, 0, ebShelf));
        } else if (item.type === 'drawer') {
          addDrawers(cx, Math.max(120, secW - 4 - 2 * (sdim.overlap || 40)), item.y0, item.band, item.mod.count, '');
          // blat nad szufladami (panel poziomy bezpośrednio na górnej szufladzie)
          if (item.topShelfY != null) {
            const topEl = makeShelfEl(cx, item.topShelfY, secW - 4, innerD, t, matId, 0, ebShelf);
            topEl.name = tr('n.drawerTop');
            els.push(topEl);
          }
        }
      });
      x0i += secW + t;
    }
  } else {
    // dotychczasowe wnętrze (bez sekcji): dolna połowa to szuflady wewnętrzne albo półki
    if (interiorDrawers > 0) {
      addDrawers(0, innerW - 4, yBot, innerH2 * 0.5, interiorDrawers, '');
    } else {
      // szuflady wewnętrzne u dołu (parametr drawers — jak w szablonie szafy): strefa ~250 mm na szufladę
      const frontDrawers = Math.max(0, Math.round(Number(p.drawers) || 0));
      const zoneBottom = innerH2 * 0.5;
      const drawerZone = frontDrawers > 0
        ? Math.min(zoneBottom, Math.max(frontDrawers * 150 + (frontDrawers + 1) * gapD + 24, Number(p.drawerZoneH) || (frontDrawers * 250 + (frontDrawers + 1) * gapD + 24)))
        : 0;
      if (frontDrawers > 0) addDrawers(0, innerW - 4, yBot, drawerZone, frontDrawers, '');
      const shelfCount = p.shelfCount || 0;
      const shelfZone = zoneBottom - drawerZone;
      if (frontDrawers === 0 || shelfZone > 80) addShelfRow(0, innerW, shelfCount, yBot + drawerZone, shelfZone);
    }
    // drążek na ubrania (górna część, bliżej środka głębokości) + wieszaki prostopadłe do drążka
    if (hangingRail) {
      els.push(makeHangingRailEl({ style: 'panel', cx: 0, y: yTop - 70, w: innerW - 60, matId, z: railZ }));
      addWardrobeAccessories(els, p, innerW, d, t, h, matId, 0, innerW, yTop - 70);
    }
  }

  // oświetlenie góra (listwa LED pod sufitem szafy)
  if (p.topLight) {
    els.push({ id: store.newId(), type: 'panel', name: tr('n.topLight'), width: Math.max(40, innerW - 40), height: 30, thickness: 30, materialId: matId, grain: 0, light: true, edgeBanding: { top: false, bottom: false, left: false, right: false }, transform: { x: 0, y: yTop - 15, z: d / 2 - t - 80, rx: 0, ry: 0, rz: 0 } });
  }

  // drzwi przesuwne wg wybranego systemu (Sevroll DR FRAME LINE / DR / Drive, systemy Leroy Merlin)
  const topClearD = sdim.sys.topClear || 40;
  const yDoorLocal = (sdim.doorH / 2 + (sdim.sys.bottomClear || 0) + plinthH) - h / 2;
  const leafPositions = [];
  for (let i = 0; i < sdim.leafCount; i++) leafPositions.push({ xL: -innerW / 2 + sdim.doorW / 2 + i * (sdim.doorW - sdim.overlap), front: i % 2 === 0 });
  for (let i = 0; i < sdim.leafCount; i++) {
    const front = (i % 2 === 0);
    const x = leafPositions[i].xL;
    const z = front ? sdim.zFront : sdim.zBack;
    // Kierunek i zakres suwu: do granicy szafy i bez kolizji ze skrzydlem na tym samym torze.
    const lvT = slidingLeafTravel(x, sdim.doorW, front, front ? 1 : -1, innerW, leafPositions);
    const slideDir = lvT.slideDir;
    const slideTravel = lvT.slideTravel;
    const door = { id: store.newId(), type: 'door', doorType: 'sliding', slideSystem: sdim.sys.id, name: tr('n.slidingDoor') + ' ' + (i + 1), width: store.round(sdim.doorW, 1), height: store.round(sdim.doorH, 1), thickness: t, materialId: p.doorMaterialId || matId, grain: 0, hingeCount: 0, slideDir, slideTravel, edgeBanding: { top: true, bottom: true, left: true, right: true }, transform: { x, y: yDoorLocal, z, rx: 0, ry: 0, rz: 0 } };
    if (Number(p.mirrorLeaf) === i + 1) door.mirror = true; // lustrzana tafla na skrzydle (scene.js)
    if (okSkos && cutDoors > 0) {
      // Skrzydło ścięte tylko wtedy, gdy jest w odcinku skosu (sufit poniżej górnej krawędzi skrzydła).
      const wd = store.round(sdim.doorW, 1), hd = store.round(sdim.doorH, 1);
      const gx0 = x - sdim.doorW / 2, gx1 = x + sdim.doorW / 2;
      const relY = (gy) => Math.max(-hd / 2 + 1, Math.min(hd / 2, ((-h / 2 + Math.min(h, gy)) - topClearD) - yDoorLocal));
      const tp = topProfile(gx0, gx1);
      const clipped = tp.some((pt) => relY(pt[1]) < hd / 2 - 0.5);
      if (clipped) {
        const pts = [[-wd / 2, -hd / 2], [wd / 2, -hd / 2]];
        for (let k = tp.length - 1; k >= 0; k--) pts.push([tp[k][0] - x, relY(tp[k][1])]);
        door.poly = pts;
        door.cutDoor = true;
        door.name = tr('n.slidingDoor') + ' ' + (i + 1) + ' (' + tr('n.cutDoor') + ')';
      }
    }
    els.push(door);
  }

  // Polka pod stelaz (gorna, 18 mm) - tor/prowadnica gorna opiera sie na niej; dochodzi do bokow.
  // W wariancie skosnym (cutDoors) tylko pod plaskim sufitem - przy skosie ucieta; bez cutDoors nad drzwiami na wysokosci niskiej strony.
  if (p.trackShelf !== false) {
    const tc = sdim.sys.topClear || 40;
    const ebTrack = { top: true, bottom: true, left: false, right: false };
    if (!okSkos) {
      els.push(tplPanel(tr('n.trackShelf'), innerW, innerD, t, matId, 0, h / 2 - t * 1.5, 0, -Math.PI / 2, 0, 0, ebTrack));
    } else if (cutDoors) {
      flatIntervals().forEach((fi) => {
        const a = Math.max(-w / 2 + t, fi.a), b = Math.min(w / 2 - t, fi.b);
        if (b - a > 80) els.push(tplPanel(tr('n.trackShelf'), b - a, innerD, t, matId, (a + b) / 2, h / 2 - t, 0, -Math.PI / 2, 0, 0, ebTrack));
      });
    } else {
      const sy = loH - tc - h / 2 + t / 2; // tuż nad drzwiami (wysokość niskiej strony)
      els.push(tplPanel(tr('n.trackShelf'), innerW, innerD, t, matId, 0, sy, 0, -Math.PI / 2, 0, 0, ebTrack));
    }
  }

  const conns = makeCornerConnections(p.connectionTop || 'confirmat', p.connectionBottom || 'confirmat', w, h, d, t, p.topOverlap || 'sides', okSkos);
  const all = els.concat(conns);
  // szafa pod skosem: płyty ścięte i skośny blat mają poprawne bryły, ale ich prostokątne obwiednie (AABB)
  // kolidowałyby w DRC/kolizjach — wyłączamy je z tych kontroli.
  if (okSkos) all.forEach((e) => { e.noCollide = true; });
  all.forEach((e) => { e.transform.y += h / 2; });
  return all;
}

// Witryna: korpus + półki + szklane drzwi (prześwitujące).
export function generateWitryna(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides');
  const innerW = w - 2 * t;
  const innerH = h - 2 * t;
  const innerD = d - 2 * t;
  const ebNone = { top: false, bottom: false, left: false, right: false };

  // półki
  const shelfCount = p.shelfCount || 4;
  for (let i = 0; i < shelfCount; i++) {
    const y = -h / 2 + t + (i + 1) * (innerH / (shelfCount + 1));
    els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, y, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: false, right: false }));
  }

  // szklane drzwi (przezroczyste) — S229: szyba 5 mm + zawias szklany zaciskowy (bez miski Ø35 i otworów Ø13)
  const dw = w - 6;
  const dh = h - 6;
  const z = d / 2 + GLASS_DOOR_T / 2;
  const half = (dw - 12) / 2;
  const glassDoor = (name, hx, side) => ({
    id: store.newId(), type: 'door', name, width: half, height: dh, thickness: GLASS_DOOR_T, materialId: 'm-glass4', grain: 0,
    hingeCount: hingeCountFor(dh, half), hingeSide: side, hingeType: 'glass', hingeModel: 'glass', edgeBanding: ebNone,
    handle: false,
    transform: { x: hx, y: 0, z, rx: 0, ry: 0, rz: 0 }
  });
  els.push(glassDoor(tr('n.doorLeft'), -half / 2 - 3, 'left'));
  els.push(glassDoor(tr('n.doorRight'), half / 2 + 3, 'right'));

  const conns = makeCornerConnections(p.connectionTop || 'confirmat', p.connectionBottom || 'confirmat', w, h, d, t, p.topOverlap || 'sides');
  const all = els.concat(conns);
  all.forEach((e) => { e.transform.y += h / 2; });
  return all;
}

// Uniwersalny mebel na wymiar: korpus (boki, dno, wierzch, plecy, przegrody), wnętrze pionów wg listy modułów
// (przestrzeń, półka, półka-połówka, szuflada wewnętrzna, szuflada-front, drążek, cargo), cokół/nóżki i drzwi
// (0/1/2, podział pionowy, strefy, skrzydła przesuwne, front wysuwany). Model i układ: cabinet-model.js.
export function generateGenericCabinet(p) {
  const lay = computeCabinetLayout(p);
  const cfg = lay.cfg;
  const matId = cfg.materialId || (store.state.materials[0] && store.state.materials[0].id) || null;
  const doorMat = cfg.doorMaterialId || matId;
  // S229: front ze szkła = szyba (GLASS_DOOR_T mm) i zawiasy szklane (zacisk) — bez otworów Ø35/13.
  const doorMd = store.materialDef(doorMat);
  const glassFront = !!(doorMd && doorMd.kind === 'glass');
  const doorT = glassFront ? GLASS_DOOR_T : lay.t;
  const t = lay.t, W = lay.W, H = lay.H, D = lay.D;
  const bz = lay.bodyZ, bodyD = lay.bodyD;
  const plinthH = lay.plinthH, carcassH = lay.carcassH;
  const yc = plinthH + carcassH / 2;
  const innerW = lay.innerW, innerH = lay.innerH, innerD = lay.innerD;
  const yBot = lay.yBot, yTop = lay.yTop;
  const topCovers = cfg.topOverlap === 'top';
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebSide = topCovers ? { top: false, bottom: false, left: true, right: false } : { top: true, bottom: true, left: true, right: false };
  const ebFlat = topCovers ? { top: true, bottom: true, left: true, right: true } : { top: true, bottom: true, left: false, right: false };
  const ebShelf = { top: true, bottom: true, left: false, right: false };
  const ebPartition = { top: true, bottom: true, left: true, right: false }; // przednia krawedz przegrody (od strony drzwi) oklejona
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const els = [];
  // boki korpusu (przy wierzchu nakładanym krótsze o grubość płyt)
  const sideH = topCovers ? innerH : carcassH;
  els.push(tplPanel(tr('n.leftSide'), bodyD, sideH, t, matId, -W / 2 + t / 2, yc, bz, 0, Math.PI / 2, 0, ebSide));
  els.push(tplPanel(tr('n.rightSide'), bodyD, sideH, t, matId, W / 2 - t / 2, yc, bz, 0, Math.PI / 2, 0, ebSide));
  // plecy (MDF 3 mm albo płyta 18 mm na konfirmaty)
  if (cfg.back && cfg.back.type === 'board') {
    const backEl = tplPanel(tr('n.back'), innerW, innerH, t, matId, 0, yc, bz - bodyD / 2 + t / 2, 0, 0, 0, ebAll);
    backEl.backBoard = true;
    els.push(backEl);
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        const by = yBot + ((k + 1) * innerH) / 3;
        const c = store.newConnection('confirmat', { x: sx * (W / 2 - 20), y: by, z: bz - bodyD / 2 + t / 2 });
        c.transform.ry = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        c.backFix = true;
        els.push(c);
      }
    }
  } else if (cfg.back && cfg.back.mount === 'groove') {
    const gb = tplPanel(tr('n.backMDF'), innerW, innerH, 3, 'm-mdf3', 0, yc, bz - bodyD / 2 + 12, 0, 0, 0, ebNone);
    gb.backGroove = true;
    els.push(gb);
  } else {
    els.push(tplPanel(tr('n.backMDF'), W, carcassH, 3, 'm-mdf3', 0, yc, bz - bodyD / 2 - 1.5, 0, 0, 0, ebNone));
  }
  // dno i wierzch
  const flatW = topCovers ? W : innerW;
  els.push(tplPanel(tr('n.bottom'), flatW, bodyD, t, matId, 0, plinthH + t / 2, bz, -Math.PI / 2, 0, 0, ebFlat));
  if (!cfg.noTop) els.push(tplPanel(tr('n.top'), flatW, bodyD, t, (cfg.topMaterialId || matId), 0, plinthH + carcassH - t / 2, bz, Math.PI / 2, 0, 0, ebFlat));
  // przegrody między pionami
  for (let i = 0; i < lay.sections.length - 1; i++) {
    const sx = lay.sections[i].x1 + t / 2;
    els.push(tplPanel(tr('n.partition'), innerD, innerH, t, matId, sx, yc, bz, 0, Math.PI / 2, 0, ebPartition));
  }
  // wnętrze pionów (lista elementów od góry do dołu)
  const sysD = drawerSystemFor(null);
  let drawerNo = 0;
  let frontDrawerNo = 0;
  const secCargoGroup = new Map(); // S263: grupa cargo pionu -> front pullout
  lay.sections.forEach((sec) => {
    const cx = sec.cx;
    sec.items.forEach((item) => {
      const m = item.mod;
      const midY = (item.y0 + item.y1) / 2;
      if (m.type === 'shelf') {
        els.push(makeShelfEl(cx, midY, store.round(sec.w, 1), store.round(innerD, 1), t, matId, bz, ebShelf));
      } else if (m.type === 'shelf-half') {
        if (m.half === 'depth') {
          const pd = Math.max(40, innerD / 2);
          const pz = bz + (m.side === 'back' ? -1 : 1) * (innerD / 4);
          els.push(tplPanel(tr('n.shelfHalf'), store.round(sec.w, 1), store.round(pd, 1), t, matId, cx, midY, pz, -Math.PI / 2, 0, 0, ebShelf));
        } else {
          const pw = Math.max(40, sec.w / 2);
          const px = cx + (m.side === 'right' ? 1 : -1) * (sec.w / 4);
          els.push(tplPanel(tr('n.shelfHalf'), store.round(pw, 1), store.round(innerD, 1), t, matId, px, midY, bz, -Math.PI / 2, 0, 0, ebShelf));
        }
      } else if (m.type === 'drawer-inner') {
        const dh = Math.min(item.band - 8, 600);
        if (dh < 40) return;
        drawerNo += 1;
        const ovS = (cfg.type === 'przesuwna' && lay.doors && lay.doors[0] && lay.doors[0].overlap) || 0;
        const dw = Math.max(120, sec.w - 20 - 2 * ovS);
        const room = Math.max(120, innerD - 80);
        let dd = pickRunnerLength(sysD, room);
        dd = Math.max(120, Math.min(dd, innerD - 50));
        const ft = 16;
        const zc = bz - bodyD / 2 + t + 5 + dd / 2;
        els.push({
          id: store.newId(), type: 'drawer', name: tr('n.innerDrawer') + ' ' + drawerNo,
          width: store.round(dw, 1), height: store.round(dh, 1), depth: dd, frontThickness: ft, boardThickness: 16,
          materialId: matId, grain: 0, runner: sysD.id, handle: m.handle !== false, // S198: uchwyt na froncie szuflady wewnętrznej
          transform: { x: cx, y: midY, z: zc, rx: 0, ry: 0, rz: 0 }
        });
      } else if (m.type === 'drawer') {
        // szuflady z frontami zewnętrznymi (pelna szerokosc korpusu - jak w starych szablonach)
        const cnt = Math.max(1, Math.min(8, Math.round(Number(m.count) || 1)));
        const gapD = cfg.doors.drawerGap;
        const zoneH = item.y1 - item.y0;
        const dh = (zoneH - (cnt + 1) * gapD) / cnt;
        if (dh < 8) return;
        const runnerSys = drawerSystemFor({ runner: m.runner || cfg.runner || DEFAULT_DRAWER_SYSTEM });
        const room = Math.max(50, innerD - 4);
        let boxDepth = m.depth > 0 ? m.depth : Math.max(50, Math.min(pickRunnerLength(runnerSys, room), innerD));
        if (m.runnerLength > 0) boxDepth = m.runnerLength;
        const boardTh = m.boardThickness > 0 ? m.boardThickness : cfg.drawerThickness;
        const bottomTh = m.bottomThickness > 0 ? m.bottomThickness : (runnerSys.bottomThickness || 16);
        // S276: szuflady wpuszczone (inset) - fronty w swietle korpusu (szczelina 3 mm), lico na czole korpusu.
        const insetDr = m.mount === 'inset' || (m.mount == null && cfg.drawerMount === 'inset');
        const frontW = insetDr ? Math.max(60, (lay.sections.length === 1 ? innerW : sec.w) - 6) : W - 6;
        const frontX = insetDr ? cx : 0;
        const frontZ = insetDr ? (bz + bodyD / 2 - t) : D / 2;
        const frontOW = (insetDr && lay.sections.length > 1) ? sec.w : innerW;
        for (let k = 0; k < cnt; k++) {
          frontDrawerNo += 1;
          const ftop = item.y1 - gapD - k * (dh + gapD);
          const cy = ftop - dh / 2;
          const nm = m.name ? (cnt > 1 ? m.name + ' ' + (k + 1) : m.name) : (tr('n.drawer') + ' ' + frontDrawerNo);
          const drEl = makeDrawerEl({
            name: nm, width: frontW, height: dh, depth: boxDepth,
            openingWidth: frontOW, runner: runnerSys.id, runnerLength: boxDepth, dimsV: 2,
            connector: m.connector || cfg.drawerConnector, frontThickness: t, boardThickness: boardTh,
            bottomThickness: bottomTh, materialId: matId, x: frontX, y: cy, z: frontZ
          });
          if (insetDr) { drEl.drawerMount = 'inset'; drEl.mountGap = gapD; }
          els.push(drEl);
        }
      } else if (m.type === 'rod') {
        const rw = m.width > 0 ? m.width : Math.max(60, sec.w - cfg.railInset);
        els.push(makeHangingRailEl({ style: cfg.railStyle, cx, y: midY, w: rw, matId, z: bz + hangerRailZ(bodyD, t) }));
        if (cfg.hangers != null && cfg.hangers > 0) {
          addWardrobeAccessories(els, { hangers: cfg.hangers }, innerW, D, t, carcassH, matId, cx, sec.w, midY);
        }
      } else if (m.type === 'cargo') {
        const cnt = Math.max(1, Math.min(8, Math.round(Number(m.count) || 1)));
        // S263: w pionie ze skrzydlami na zawiasach kosze musza byc odsuniete od zawiasow
        // (ramie zawiasu siega ~24 mm w glab od boku szafki); front pullout/przesuwny nie ma zawiasow.
        const dsCargo = cfg.doors.perSection && cfg.doors.perSection[sec.index];
        const hingedCargo = cfg.type !== 'przesuwna' && !!dsCargo && !dsCargo.pullout &&
          ((Number(dsCargo.count) || 0) > 0 || (Array.isArray(dsCargo.zones) && dsCargo.zones.length > 0));
        const hingeInset = hingedCargo ? 72 : 26;
        const insetX = m.insetX != null ? Math.max(Number(m.insetX), hingedCargo ? 72 : 0) : hingeInset;
        const bw = Math.max(100, sec.w - insetX);
        const bd = Math.max(120, innerD - 50);
        const bh = m.basketH > 0 ? m.basketH : Math.min(120, Math.max(50, item.band / (cnt + 0.5)));
        const bz2 = bz + bodyD / 2 - t - 14 - bd / 2;
        const cargoMaxima = !!m.cargoMaxima;
        // S263: kosze cargo w meblu z kreatora (takze w szafie przesuwnej) ? wspolna grupa i pelny wysuw
        const cg = store.newId('cg');
        const cTravel = Math.max(100, Math.round(innerD * 0.85));
        if (!secCargoGroup.has(sec.index)) secCargoGroup.set(sec.index, cg);
        for (let k = 0; k < cnt; k++) {
          let cy;
          if (m.spread) {
            const lo = item.y0 + bh / 2, hi = item.y1 - bh / 2;
            cy = cnt === 1 ? (item.y0 + item.y1) / 2 : lo + (k * (hi - lo)) / (cnt - 1);
          } else {
            cy = item.y0 + item.band * ((k + 0.5) / cnt);
          }
          els.push({
            id: store.newId(), type: 'appliance', appliance: 'cargo-basket', cargoGroup: cg, cargoTravel: cTravel, name: tr('n.cargoBasket') + ' ' + (k + 1),
            width: store.round(bw, 1), height: store.round(bh, 1), depth: store.round(bd, 1), materialId: matId, grain: 0,
            cargoWidth: Math.round(W), cargoTiers: cargoMaxima ? 2 : 1, ...(cargoMaxima ? { cargoMaxima: true } : {}),
            transform: { x: cx, y: cy, z: bz2, rx: 0, ry: 0, rz: 0 }
          });
        }
      }
    });
  });
  // cokół / nóżki
  if (plinthH > 0) {
    if (cfg.plinth.type === 'legs') {
      adjustableLegPositions(W, D, null, null, null, bz - bodyD / 2 + Math.min(90, D * 0.16), bz + bodyD / 2 - Math.min(90, D * 0.16)).forEach((pos) => {
        els.push(makeAdjustableLegEl(pos.x, pos.z, Math.round(plinthH)));
      });
    } else if (cfg.plinth.type === 'panelLegs') {
      panelLegPositions(W, D).forEach((pos) => {
        els.push(makePanelLegEl(pos.x, pos.z, Math.round(plinthH), matId));
      });
    } else {
      els.push(makePlinthEl({ w: store.round(W - 2 * t, 1), h: Math.round(plinthH), t, matId, x: 0, y: plinthH / 2, z: bz + bodyD / 2 - t / 2 - 10 }));
    }
  }
  // drzwi: przesuwne (całe skrzydła) albo skrzydłowe 0/1/2 z podziałem pionowym / strefami / frontem wysuwanym
  if (cfg.type === 'przesuwna') {
    lay.doors.forEach((d, i) => {
      els.push({
        id: store.newId(), type: 'door', doorType: 'sliding', slideSystem: d.system,
        name: tr('n.slidingDoor') + ' ' + (i + 1),
        width: store.round(d.w, 1), height: store.round(d.h, 1), thickness: t,
        materialId: doorMat, grain: 0, hingeCount: 0, handle: false, ...(normalizeFinish(cfg.finish) ? { finish: normalizeFinish(cfg.finish) } : {}),
        slideDir: d.slideDir, slideTravel: store.round(d.slideTravel, 1),
        mirror: !!d.mirror, // skrzydło z lustrzaną taflą (cfg.sliding.mirrorLeaf / p.mirrorLeaf)
        edgeBanding: ebAll,
        transform: { x: store.round(d.x, 1), y: store.round(d.y, 1), z: store.round(d.z, 1), rx: 0, ry: 0, rz: 0 }
      });
    });
  } else {
    lay.doors.forEach((d) => {
      if (d.pullout) {
        els.push({
          id: store.newId(), type: 'door', doorType: 'pullout', ...(secCargoGroup.has(d.section) ? { cargoGroup: secCargoGroup.get(d.section) } : {}), name: d.name || tr('n.door'),
          width: store.round(d.w, 1), height: store.round(d.h, 1), thickness: t,
          materialId: doorMat, grain: 0, hingeCount: 0, handle: true, ...(normalizeFinish(cfg.finish) ? { finish: normalizeFinish(cfg.finish) } : {}),
          cargoTravel: Math.max(100, Math.round(innerD * 0.85)), edgeBanding: ebAll,
          transform: { x: store.round(d.x, 1), y: store.round(d.y, 1), z: store.round(d.z, 1), rx: 0, ry: 0, rz: 0 }
        });
        return;
      }
      let nm;
      if (d.name) nm = d.name;
      else if (d.rows === 2) nm = (d.row === 0 ? tr('n.doorUpper') : tr('n.doorLower')) + (d.count === 2 ? ' ' + (d.side === 'left' ? tr('n.doorLeft') : tr('n.doorRight')) : '');
      else nm = d.count === 2 ? (d.side === 'left' ? tr('n.doorLeft') : tr('n.doorRight')) : tr('n.door');
      // S267: reguła wg wysokości + szerokość skrzydła; szafki wiszące (górne) mają 2 zawiasy na skrzydło.
      const wallCab = isWallCabinetKind(cfg.cabinetKind);
      const hc = cfg.doors.overlay ? hingeCountForHeight(d.h, d.w, { wall: wallCab }) : Math.max(hingeCountForHeight(d.h, d.w, { wall: wallCab }), d.w > 650 ? 3 : 0);
      const dr = tplDoor(nm, store.round(d.w, 1), store.round(d.h, 1), doorT, doorMat, store.round(d.x, 1), store.round(d.y, 1), store.round(glassFront ? d.z - (t - doorT) / 2 : d.z, 1), hc, d.side === 'right' ? 'right' : 'left');
      if (wallCab && hc > 0) dr.wallFront = true; // S267: szafka wisząca (reguła 2 zawiasy, DRC/props liczą tak samo)
      if (d.mirror || cfg.doors.mirror) dr.mirrorDoor = true;
      // S271: drzwi wpuszczone (inset) - montaż + szczelina między krawędzią skrzydła a ścianką boku.
      if (cfg.doorMount === 'internal') {
        dr.doorMount = 'internal';
        if (!glassFront) dr.hingeType = 'cup-inset';
        const secD = lay.sections[d.section] || lay.sections[0];
        const leftH = d.side !== 'right';
        const face = secD ? (leftH ? secD.x0 : secD.x1) : 0;
        const edge = leftH ? (d.x - d.w / 2) : (d.x + d.w / 2);
        const mg = leftH ? (edge - face) : (face - edge);
        if (Number.isFinite(mg) && mg > 0) dr.mountGap = store.round(mg, 1);
      }
      // S237: styl frontu (shaker / MDF frezowany) + wykończenie lakier mat / połysk.
      if (!glassFront) {
        const fStyle = normalizeFrontStyle(cfg.frontStyle);
        if (fStyle !== 'flat') {
          dr.frontStyle = fStyle;
          if (fStyle === 'milled') dr.frontProfile = normalizeFrontProfile(cfg.frontProfile);
        }
        if (normalizeFinish(cfg.finish)) dr.finish = normalizeFinish(cfg.finish);
      }
      if (glassFront) {
        // szyba: szklane zawiasy zaciskowe (bez miseczki Ø35), bez okleiny i bez uchwytu wierconego w szkle
        dr.hingeType = 'glass';
        dr.hingeModel = 'glass';
        dr.edgeBanding = ebNone;
        dr.handle = false;
        dr.glassFront = true;
      }
      if (cfg.lift && !glassFront) {
        // S158: podnosnik Aventos - front uchylny (klapa) z zawiasami klapowymi, bez zwyklych zawiasow 35 mm.
        dr.doorType = 'flap';
        dr.hingeType = 'flap';
        dr.hingeSide = 'left';
        dr.hingeCount = 2;
        dr.liftType = cfg.lift;
        dr.handle = true;
      }
      els.push(dr);
    });
  }
  // S237: wykończenie lakier (mat/połysk) również na frontach szuflad.
  {
    const fFinish = normalizeFinish(cfg.finish);
    if (fFinish) els.forEach((e) => { if (e && e.type === 'drawer' && !e.finish) e.finish = fFinish; });
  }
  // łączniki korpusu (konfirmaty / mimośrody w narożnikach)
  let all = els;
  if (cfg.connections !== false) {
    const conns = makeCornerConnections(cfg.connectionTop, cfg.connectionBottom, W, carcassH, bodyD, t, cfg.topOverlap, cfg.noTop);
    conns.forEach((c) => { c.transform.y += yc; c.transform.z += bz; });
    all = els.concat(conns);
  }
  // szafka wisząca: dolna krawędź na wysokości montażu (parametr mountY)
  if (cfg.type === 'wiszaca' && cfg.mountY > 0) all.forEach((e) => { if (e.transform) e.transform.y += cfg.mountY; });
  return all;
}

// Biurko: blat + nogi/boki (+ opcjonalnie szafka podblatowa z szufladami) + wzmocnienia.
export function generateDesk(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const ebSide = { top: false, bottom: false, left: true, right: true };
  const els = [];
  const legH = h - t;
  const drawers = p.drawers || 0;
  const legXs = [];

  // blat
  els.push(tplPanel(tr('n.top'), w, d, t, matId, 0, h - t / 2, 0, Math.PI / 2, 0, 0, ebAll));

  if (drawers > 0) {
    // szafka podblatowa z szufladami (lewa część)
    const unitW = w * 0.42;
    const unitX = -w / 2 + unitW / 2;
    const ulx = unitX - unitW / 2 + t / 2;
    const urx = unitX + unitW / 2 - t / 2;
    els.push(tplPanel(tr('n.leftSide'), d, legH, t, matId, ulx, legH / 2, 0, 0, Math.PI / 2, 0, ebSide));
    els.push(tplPanel(tr('n.rightSide'), d, legH, t, matId, urx, legH / 2, 0, 0, Math.PI / 2, 0, ebSide));
    legXs.push(ulx, urx);
    els.push(tplPanel(tr('n.bottom'), unitW - 2 * t, d - 2 * t, t, matId, unitX, t / 2, 0, -Math.PI / 2, 0, 0, ebNone));
    // plecy szafki podblatowej (typ + sposób mocowania jak w korpusach)
    if ((p.backType || 'board') === 'mdf') {
      if (p.backMount === 'groove') {
        const gb2 = tplPanel(tr('n.backMDF'), unitW - 2 * t, legH - 2 * t, 3, 'm-mdf3', unitX, legH / 2, -d / 2 + 12, 0, 0, 0, ebNone);
        gb2.backGroove = true;
        els.push(gb2);
      } else {
        els.push(tplPanel(tr('n.backMDF'), unitW, legH, 3, 'm-mdf3', unitX, legH / 2, -d / 2 - 1.5, 0, 0, 0, ebNone));
      }
    } else {
      els.push(tplPanel(tr('n.back'), unitW - 2 * t, legH, t, matId, unitX, legH / 2, -d / 2 + t / 2, 0, 0, 0, ebAll));
    }
    // łączniki dno–boki (po 2 na bok: przód + tył); typ z parametru (domyślnie konfirmaty)
    for (const [px, sx] of [[ulx, -1], [urx, 1]]) {
      const bt = p.connectionBottom || 'confirmat';
      for (const cz of [-(d / 2 - 60), d / 2 - 60]) {
        const c = store.newConnection(bt, { x: px - sx * t / 2, y: t / 2, z: cz });
        if (bt === 'eccentric') {
          // płyta A = bok szafki (od wewnątrz), płyta B = dno (krawędź boczna); tarcza niżej od krawędzi dna
          const e = connectionEuler(new THREE.Vector3(sx, 0, 0), new THREE.Vector3(0, 1, 0));
          c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
        } else {
          c.transform.ry = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        }
        els.push(c);
      }
    }
    const innerH = legH - 2 * t;
    const gap = 3;
    const dh = (innerH - (drawers + 1) * gap) / drawers; // +1: przerwa góra/dół (tolerancja frontów)
    const dd = d - 2 * t - 4;
    for (let i = 0; i < drawers; i++) {
      const y = t + gap + dh / 2 + i * (dh + gap);
      els.push({ id: store.newId(), type: 'drawer', name: tr('n.drawer') + ' ' + (i + 1), width: unitW - 2 * t - 4, height: dh, depth: dd, frontThickness: t, boardThickness: t, materialId: matId, grain: 0, transform: { x: unitX, y, z: d / 2 - dd / 2 - t, rx: 0, ry: 0, rz: 0 } });
    }
    // noga prawa
    const rlx = w / 2 - t / 2;
    els.push(tplPanel(tr('n.rightSide'), d, legH, t, matId, rlx, legH / 2, 0, 0, Math.PI / 2, 0, ebSide));
    legXs.push(rlx);
    // belka tylna (wzmocnienie z tyłu) — łączy szafkę podblatową z prawą nogą + łączenie bok
    const beamW = rlx - urx - t;
    els.push(tplPanel(tr('n.backRail'), beamW, 80, t, matId, (urx + rlx) / 2, legH - 40, -d / 2 + t / 2, 0, 0, 0, ebNone));
    const railType = p.connectionRail || 'confirmat';
    for (const [px, sx] of [[urx, -1], [rlx, 1]]) {
      const c = store.newConnection(railType, { x: px - sx * t / 2, y: legH - 40, z: -d / 2 + t / 2 });
      if (railType === 'eccentric') {
        // płyta A = bok (od strony belki), płyta B = belka (krawędź); tarcza przesunięta w głąb boku (do przodu)
        const e = connectionEuler(new THREE.Vector3(sx, 0, 0), new THREE.Vector3(0, 0, 1));
        c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
      } else {
        c.transform.ry = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
      els.push(c);
    }
  } else {
    const lx = -w / 2 + t / 2;
    const rx = w / 2 - t / 2;
    els.push(tplPanel(tr('n.leftSide'), d, legH, t, matId, lx, legH / 2, 0, 0, Math.PI / 2, 0, ebSide));
    els.push(tplPanel(tr('n.rightSide'), d, legH, t, matId, rx, legH / 2, 0, 0, Math.PI / 2, 0, ebSide));
    legXs.push(lx, rx);
  }

  // belka tylna (łączy nogi, wzmocnienie pod blatem) — dla prostego biurka + 2 konfirmaty z każdej strony (razem 4)
  if (drawers === 0) {
    els.push(tplPanel(tr('n.backRail'), w - 2 * t, 160, t, matId, 0, legH - 80, -d / 2 + t / 2, 0, 0, 0, ebNone));
    for (const sx of [-1, 1]) {
      const type = p.connectionRail || 'confirmat';
      // 2 konfirmaty na stronę: góra + dół belki
      for (const cy of [legH - 45, legH - 115]) {
        const c = store.newConnection(type, { x: sx * (w / 2 - t / 2) - sx * t / 2, y: cy, z: -d / 2 + t / 2 });
        if (type === 'eccentric') {
          // płyta A = noga/bok (od wewnątrz), płyta B = belka tylna (krawędź)
          const e = connectionEuler(new THREE.Vector3(sx, 0, 0), new THREE.Vector3(0, 0, 1));
          c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
        } else {
          c.transform.ry = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        }
        els.push(c);
      }
    }
  }

  // łączniki blat–pionowe panele (po 2 na panel: przód + tył); typ z parametru (domyślnie mimośrody)
  for (const lx of legXs) {
    const sxLeg = Math.sign(lx) || -1;
    for (const cz of [-(d / 2 - 60), d / 2 - 60]) {
      const typ = p.connectionTop || 'eccentric';
      if (typ === 'eccentric') {
        // płyta A = blat (od spodu), płyta B = pionowy panel (krawędź górna); tarcza odsunięta od krawędzi blatu
        const c = store.newConnection(typ, { x: lx, y: h - t, z: cz });
        const e = connectionEuler(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-sxLeg, 0, 0));
        c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
        els.push(c);
      } else {
        const c = store.newConnection(typ, { x: lx, y: h - 20, z: cz });
        c.transform.rx = -Math.PI / 2;
        els.push(c);
      }
    }
  }

  return els;
}

// Łóżko: materac + zagłówek + podnóżek.
export function generateBed(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const els = [];
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const matIdOf = (id) => (store.state.materials.find((m) => m.id === id) ? id : matId);
  const fMat = matIdOf('m-fabric-beige');
  const fDuv = matIdOf('m-fabric-grey');
  const fPil = matIdOf('m-fabric-beige');
  const legH = 120;
  // zagłówek (za materacem; tapicerowany panel oparcia łóżka)
  els.push(tplPanel(tr('n.headboard'), w, h, t, matId, 0, h / 2, -d / 2 + t / 2, 0, 0, 0, ebAll));
  // nogi ramy
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    els.push(tplPanel(tr('n.bedLeg'), 90, legH, 90, matId, sx * (w / 2 - 80), legH / 2, sz * (d / 2 - t - 50), 0, 0, 0, ebAll));
  }
  // boki ramy (wzdłuż głębokości) + podnóżek
  const railH = 260;
  els.push(tplPanel(tr('n.bedSide'), d - 2 * t, railH, t, matId, -(w / 2 - t / 2), legH + railH / 2, 0, 0, Math.PI / 2, 0, ebAll));
  els.push(tplPanel(tr('n.bedSide'), d - 2 * t, railH, t, matId, (w / 2 - t / 2), legH + railH / 2, 0, 0, Math.PI / 2, 0, ebAll));
  els.push(tplPanel(tr('n.footboard'), w, 300, t, matId, 0, legH + 150, d / 2 - t / 2, 0, 0, 0, ebAll));
  // stelaż elastyczny (lamy) — 11 lamel nośnych między bokami ramy
  const slatW = w - 2 * t - 60;
  const slatCount = 11;
  const zHead = -d / 2 + t + 60;
  const zFoot = d / 2 - t - 60;
  const liftUp = p.liftUp !== false; // stelaż podnoszony (lift-up) z zawiasem przy zagłówku
  const liftHingeY = legH + railH + 8;
  const liftTag = (el) => { if (liftUp) { el.liftPart = true; el.liftHinge = { y: liftHingeY, z: zHead }; } return el; };
  // Stelaż podnoszony: widoczna metalowa rama pod lamelami (2 belki wzdłużne, 2 poprzeczki, żebro środkowe,
  // zawiasy przy zagłówku) + 2 siłowniki gazowe po bokach (typowo 300–500 N) między ramą łóżka a ruchomą ramą.
  if (liftUp) {
    const frameH = 40;
    const slatY = legH + railH + 8;
    const frameD = zFoot - zHead + 50;
    const frameW = slatW + 20;
    const frameY = slatY - 8 - frameH / 2;
    els.push(liftTag({ id: store.newId(), type: 'appliance', appliance: 'lift-frame', name: tr('n.liftFrame'), width: frameW, height: frameH, depth: frameD, materialId: matId, grain: 0, transform: { x: 0, y: frameY, z: (zHead + zFoot) / 2, rx: 0, ry: 0, rz: 0 } }));
    const zSpan = zFoot - zHead;
    const baseZ = zHead + zSpan * 0.58; // mocowanie siłownika przy stopie (na boku ramy łóżka)
    const armZ = zHead + zSpan * 0.20; // punkt na ramie stelaża bliżej zawiasu
    for (const sx of [-1, 1]) {
      const base = { x: sx * (w / 2 - t - 28), y: legH + Math.max(70, railH * 0.45), z: baseZ };
      const arm = { x: sx * (slatW / 2 - 5), y: frameY, z: armZ };
      els.push({ id: store.newId(), type: 'appliance', appliance: 'gas-lift', name: tr('n.gasLift'), width: 40, height: Math.round(Math.hypot(armZ - baseZ, arm.y - base.y)), depth: 40, materialId: matId, grain: 0, noCollide: true, liftHinge: { y: liftHingeY, z: zHead }, liftStrut: { base, arm }, transform: { x: base.x, y: base.y, z: base.z, rx: 0, ry: 0, rz: 0 } });
    }
  }
  // dno skrzyni (schowek pod podnoszonym stelażem)
  const baseEl = tplPanel(tr('n.storageBase'), w - 2 * t - 20, zFoot - zHead - 40, 18, matId, 0, legH + 9, (zHead + zFoot) / 2, -Math.PI / 2, 0, 0, ebNone);
  baseEl.edgeBanding = null;
  els.push(baseEl);
  for (let i = 0; i < slatCount; i++) {
    const z = zHead + (i * (zFoot - zHead)) / (slatCount - 1);
    els.push(liftTag(tplPanel(tr('n.slat'), slatW, 70, 16, matId, 0, legH + railH + 8, z, -Math.PI / 2, 0, 0, ebAll)));
  }
  const slatTop = legH + railH + 16;
  // materac (200 mm)
  const mw = w - 120;
  const ml = d - 440;
  const mz = zHead + 30 + ml / 2;
  const mEl = liftTag(tplPanel(tr('n.mattress'), mw, ml, 200, fMat, 0, slatTop + 100, mz, -Math.PI / 2, 0, 0, ebNone));
  mEl.edgeBanding = null;
  els.push(mEl);
  const mTop = slatTop + 200;
  // kołdra (wierzchnia warstwa, od połowy łóżka do stopy)
  const dLen = ml * 0.72;
  const dz = zHead + 30 + ml - dLen / 2 - 10;
  const dEl = liftTag(tplPanel(tr('n.duvet'), mw + 40, dLen, 70, fDuv, 0, mTop + 35, dz, -Math.PI / 2, 0, 0, ebNone));
  dEl.edgeBanding = null;
  els.push(dEl);
  // 2 poduszki przy zagłówku
  const pw = (mw - 80) / 2;
  for (const sx of [-1, 1]) {
    const pEl = liftTag(tplPanel(tr('n.pillow'), pw, 380, 130, fPil, sx * (pw / 2 + 20), mTop + 65, zHead + 240, -Math.PI / 2, 0, 0, ebNone));
    pEl.edgeBanding = null;
    pEl.soft = 'pillow'; // miekki profil zamiast pudelka (scene-geometry.js: pillowGeometry)
    els.push(pEl);
  }
  return els;
}

// Łóżeczko dziecięce: 4 słupki, dno + materac, barierki z listwami na wszystkich bokach.
export function generateCrib(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const matIdOf = (id) => (store.state.materials.find((m) => m.id === id) ? id : matId);
  const w = Math.max(800, Number(p.width) || 1200);
  const h = Math.max(600, Number(p.height) || 950);
  const d = Math.max(450, Number(p.depth) || 650);
  const t = Math.max(12, Number(p.thickness) || 18);
  const els = [];
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const post = 64;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    els.push(tplPanel(tr('n.cribPost'), post, h, post, matId, sx * (w / 2 - post / 2), h / 2, sz * (d / 2 - post / 2), 0, 0, 0, ebAll));
  }
  const baseY = Math.round(h * 0.42);
  els.push(tplPanel(tr('n.cribBase'), w - 2 * post, d - 2 * post, t, matId, 0, baseY, 0, -Math.PI / 2, 0, 0, ebNone));
  els.push(tplPanel(tr('n.mattress'), w - 2 * post - 20, d - 2 * post - 20, 70, matIdOf('m-fabric-beige'), 0, baseY + t / 2 + 35, 0, -Math.PI / 2, 0, 0, ebNone));
  const zRail = d / 2 - 14, xRail = w / 2 - 14;
  const railT = 24, railW = 50;
  for (const sz of [-1, 1]) {
    els.push(tplPanel(tr('n.cribRail'), w - 2 * post, railW, railT, matId, 0, h - 80, sz * zRail, 0, 0, 0, ebAll));
    els.push(tplPanel(tr('n.cribRail'), w - 2 * post, railW, railT, matId, 0, baseY + 80, sz * zRail, 0, 0, 0, ebAll));
  }
  for (const sx of [-1, 1]) {
    els.push(tplPanel(tr('n.cribRail'), d - 2 * post, railW, railT, matId, sx * xRail, h - 80, 0, 0, Math.PI / 2, 0, ebAll));
    els.push(tplPanel(tr('n.cribRail'), d - 2 * post, railW, railT, matId, sx * xRail, baseY + 80, 0, 0, Math.PI / 2, 0, ebAll));
  }
  const slatW = 34, slatT = 16;
  const slatLen = Math.max(80, h - baseY - 210);
  const slatY = (h + baseY) / 2;
  const nX = Math.max(3, Math.round((w - 2 * post) / 140));
  for (let i = 0; i < nX; i++) {
    const x = -w / 2 + post + (i + 0.5) * (w - 2 * post) / nX;
    for (const sz of [-1, 1]) els.push(tplPanel(tr('n.cribSlat'), slatW, slatLen, slatT, matId, x, slatY, sz * zRail, 0, 0, 0, ebAll));
  }
  const nZ = Math.max(2, Math.round((d - 2 * post) / 150));
  for (let i = 0; i < nZ; i++) {
    const z = -d / 2 + post + (i + 0.5) * (d - 2 * post) / nZ;
    for (const sx of [-1, 1]) els.push(tplPanel(tr('n.cribSlat'), slatW, slatLen, slatT, matId, sx * xRail, slatY, z, 0, Math.PI / 2, 0, ebAll));
  }
  return els;
}

// Stół: blat + 4 nogi.
export function generateTable(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const els = [];
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  // blat
  els.push(tplPanel(tr('n.top'), w, d, t, matId, 0, h - t / 2, 0, Math.PI / 2, 0, 0, ebAll));
  // 4 nogi
  const lx = w / 2 - 60, lz = d / 2 - 60;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      els.push(tplPanel(tr('n.leg'), 60, h - t, 60, matId, sx * lx, (h - t) / 2, sz * lz, 0, 0, 0, ebAll));
    }
  }
  return els;
}

// Krzesło (dekoracja): siedzisko + oparcie + 4 nogi.
export function generateChair(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const seatH = Math.round(h * 0.5);
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const els = [];
  els.push(tplPanel(tr('n.seat'), w, d - 2 * t, t, matId, 0, seatH, 0, -Math.PI / 2, 0, 0, ebAll));
  els.push(tplPanel(tr('n.backrest'), w, h - seatH, t, matId, 0, seatH + (h - seatH) / 2, -d / 2 + t / 2, 0, 0, 0, ebAll));
  const legH = seatH - t / 2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    els.push(tplPanel(tr('n.leg'), 40, legH, 40, matId, sx * (w / 2 - 30), legH / 2, sz * (d / 2 - 30), 0, 0, 0, ebAll));
  }
  return els;
}

// Kwiatek (dekoracja): model GLB (public/models/kwiatek.glb) zamiast prostych brył.
export function generateFlower(p) {
  const els = [];
  els.push({ id: store.newId(), type: 'model', model: 'kwiatek.glb', name: tr('n.flower'), materialId: p.materialId || store.state.materials[0].id, width: 180, height: 450, depth: 180, grain: 0, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } });
  return els;
}

// Szafka do przedpokoju (hall unit): na dole szafka na buty (drzwi), wyżej otwarte siedzisko z poduszką,
// w otwartej wnęce drążek z wieszakami na ubrania, u góry zamykana szafka (drzwi).
export function generateHallwayUnit(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const shoeH = Math.min(h * 0.45, p.shoeHeight || 450); // wysokość szafki na buty (siedzisko na niej)
  const topH = Math.min(h * 0.5, p.topHeight || 520);    // wysokość górnej zamykanej szafki
  const els = boxCabinet(w, h, d, t, matId, p.backType, p.backMount, p.topOverlap);
  const innerW = w - 2 * t;
  const innerD = d - 2 * t;
  const ebFlat = { top: true, bottom: true, left: false, right: false };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const yb = -h / 2;
  // blat siedziska (na szafce na buty) — na nim da się usiąść
  els.push(tplPanel(tr('n.seat'), innerW, innerD, t, matId, 0, yb + shoeH + t / 2, 0, -Math.PI / 2, 0, 0, ebFlat));
  // poduszka siedziska
  els.push(tplPanel(tr('n.cushion'), innerW - 40, innerD - 40, 50, matId, 0, yb + shoeH + t + 25, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: true, right: true }));
  // półka pod górną szafką (dolna płyta wnęki z wieszakami)
  const topBottom = h / 2 - topH;
  els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, topBottom - t / 2, 0, -Math.PI / 2, 0, 0, ebFlat));
  // drzwiczki szafki na buty (na dole)
  const shoeDoors = generateDoors(w, h, d, t, matId, p.doors || 2, p.doorMount || 'external', p.doorOpenDir || 'left', shoeH - 6, yb + shoeH / 2);
  // drzwiczki górnej szafki
  const topDoors = topH > 200 ? generateDoors(w, h, d, t, matId, p.topDoors || 2, p.doorMount || 'external', p.doorOpenDir || 'left', topH - 6, h / 2 - topH / 2) : [];
  if (p.hookRail) {
    // S286: rząd haczyków na kurtki zamiast drążka z wieszakami (uchwyt ścienny na plecach wnęki, pod górną szafką)
    const hookH = 110;
    const hookW = Math.max(300, Math.min(innerW - 60, 1100));
    const hookY = topBottom - t - hookH - 20;
    els.push({
      id: store.newId(), type: 'appliance', appliance: 'hookrail', name: tr('n.hook'),
      width: hookW, height: hookH, depth: 60, materialId: matId, grain: 0, noCollide: true,
      transform: { x: 0, y: hookY, z: -d / 2 + t + 5, rx: 0, ry: 0, rz: 0 }
    });
  } else {
    // drążek na ubrania w otwartej wnęce + wieszaki (prostopadłe do drążka)
    const railY = topBottom - t - 70;
    els.push(tplPanel(tr('n.hangingRail'), innerW - 60, 22, 22, matId, 0, railY, hangerRailZ(d, t), 0, 0, 0, ebNone));
    addWardrobeAccessories(els, p, innerW, d, t, h, matId, 0, innerW, railY);
  }
  const conns = makeCornerConnections(p.connectionTop || 'confirmat', p.connectionBottom || 'confirmat', w, h, d, t, p.topOverlap);
  const all = els.concat(shoeDoors).concat(topDoors).concat(conns);
  all.forEach((e) => { e.transform.y += h / 2; });
  return all;
}

// Półka wisząca: pozioma płyta + 2 wsporniki montowane do ściany.
export function generateWallShelf(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const bracketH = 200, bracketT = 30;
  const els = [];
  // płyta półki (pozioma), na wysokości h
  els.push(tplPanel(tr('n.shelf'), w, d, t, matId, 0, h, 0, -Math.PI / 2, 0, 0, ebAll));
  // 2 wsporniki pod półką, przy tylnej krawędzi (do ściany)
  const bracketY = h - t / 2 - bracketH / 2;
  for (const sx of [-1, 1]) {
    els.push(tplPanel(tr('n.bracket'), bracketT, bracketH, d - 40, matId, sx * (w / 4), bracketY, -20, 0, 0, 0, ebNone));
  }
  return els;
}

// Szablony budowane przez generateAssemblyPanels (obsługują drawersBottom).
const DRAWERS_BOTTOM_KINDS = ['szafka', 'szafka-pod-zlew', 'szafa', 'regal', 'komoda', 'komoda-d', 'komoda-mix', 'rtv', 'nocna', 'szafka-wiszaca', 'slupek', 'szafka-kuchenna', 'szuflady-kuchnia'];
export function supportsDrawersBottom(kind) { return DRAWERS_BOTTOM_KINDS.indexOf(kind) >= 0; }

export function generateAssemblyPanels(kind, p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = p.width, h = p.height, d = p.depth, t = p.thickness;
  const els = boxCabinet(w, h, d, t, matId, p.backType, p.backMount, p.topOverlap, undefined, p.noTop);
  const innerW = w - 2 * t;
  const innerD = d - 2 * t;
  const innerH = h - 2 * t;
  const drawerCount = p.drawers || 0;
  const doorCount = p.doors || 0;
  const shelfCount = p.shelfCount || 0;
  const mix = drawerCount > 0 && doorCount > 0;
  // Szuflady u góry, drzwi na dole (standardowa szafka kuchenna / komoda)
  // albo odwrotnie: drawersBottom — szuflady u dołu, drzwi u góry (szafa z szufladami, słupki kuchenne).
  const drawersBottom = !!p.drawersBottom && mix;
  const drawerZone = mix
    ? (drawersBottom ? Math.min(h * 0.5, p.drawerZoneH || (drawerCount * 250 + (drawerCount + 1) * 3 + 24)) : h * 0.4)
    : (p.topOverlap === 'top' ? h - t : h); // przy wierzchu nakładanym szuflady zaczynają się pod nim (bez kolizji)
  const doorZone = mix ? h - drawerZone : h;
  const doorZoneBottom = drawersBottom ? (-h / 2 + drawerZone) : (-h / 2);
  if (shelfCount > 0) {
    const usable = doorZone;
    const yBottom = doorZoneBottom + t;
    for (let i = 0; i < shelfCount; i++) {
      const y = yBottom + (i + 1) * (usable / (shelfCount + 1));
      els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, y, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: false, right: false }));
    }
  }
  if (mix) {
    // półka działowa na styku szuflad i drzwi
    const divY = drawersBottom ? (-h / 2 + drawerZone + t / 2) : (-h / 2 + doorZone - t / 2);
    els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, divY, 0, -Math.PI / 2, 0, 0, { top: true, bottom: true, left: false, right: false }));
  }
  const drawers = [];
  if (drawerCount > 0) {
    const gap = 3;
    const drawerThickness = p.drawerThickness || 16;
    const runnerSys = drawerSystemFor({ runner: p.runner || DEFAULT_DRAWER_SYSTEM });
    const maxBoxDepth = Math.max(50, innerD - 4);
    const rLen = pickRunnerLength(runnerSys, maxBoxDepth);
    const boxDepth = Math.max(50, Math.min(rLen, innerD));
    // fronty szuflad zewnętrzne (nakładane) — jak drzwi: szerokość modułu − 6 mm
    const frontW = w - 6;
    const dh = (drawerZone - (drawerCount + 1) * gap) / drawerCount; // wysokość frontu (3 mm przerwy)
    for (let i = 0; i < drawerCount; i++) {
      // szuflady od góry w dół
      const topBase = h / 2 - (!mix && p.topOverlap === 'top' ? t : 0);
      const y = drawersBottom ? (-h / 2 + gap + dh / 2 + i * (dh + gap)) : (topBase - gap - dh / 2 - i * (dh + gap));
      drawers.push({
        id: store.newId(), type: 'drawer', name: tr('n.drawer') + ' ' + (i + 1),
        width: frontW, height: dh, depth: boxDepth,
        openingWidth: innerW, runner: runnerSys.id, runnerLength: boxDepth, dimsV: 2, connector: (p.drawerConnector || 'confirmat'),
        frontThickness: t, boardThickness: drawerThickness, bottomThickness: runnerSys.bottomThickness || 16,
        materialId: matId, grain: 0, transform: { x: 0, y, z: d / 2, rx: 0, ry: 0, rz: 0 }
      });
    }
  }
  // szafa (nie przesuwna): drążek na ubrania + wieszaki w górnej części
  if (kind === 'szafa' && p.hangingRail !== false) {
    els.push(tplPanel(tr('n.hangingRail'), innerW - 60, 22, 22, matId, 0, h / 2 - t - 70, hangerRailZ(d, t), 0, 0, 0, { top: false, bottom: false, left: false, right: false }));
    addWardrobeAccessories(els, p, innerW, d, t, h, matId);
  }
  let doors;
  if (mix) {
    const yc = doorZoneBottom + doorZone / 2;
    doors = generateDoors(w, h, d, t, matId, doorCount, p.doorMount || 'external', p.doorOpenDir || 'left', doorZone, yc);
  } else {
    doors = generateDoors(w, h, d, t, matId, doorCount, p.doorMount || 'external', p.doorOpenDir || 'left');
  }
  const conns = makeCornerConnections(p.connectionTop || 'confirmat', p.connectionBottom || 'confirmat', w, h, d, t, p.topOverlap, p.noTop);
  const all = els.concat(doors).concat(drawers).concat(conns);
  all.forEach((e) => { e.transform.y += h / 2; });
  return all;
}

// Łóżko z pojemnikiem: rama-skrzynia na nóżkach, 2 szuflady z przodu (lub 0), podnoszony stelaż (lift-up), materac/pościel.
export function generateStorageBed(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = Math.max(1200, Number(p.width) || 1600);
  const d = Math.max(1800, Number(p.depth) || 2000);
  const t = Math.max(14, Number(p.thickness) || 18);
  const legH = Math.max(0, Math.min(200, Number(p.legs != null ? p.legs : 60)));
  const totalH = Math.max(legH + 180, Number(p.height) || 420);
  const bodyH = totalH - legH;
  const hbH = Math.max(400, Number(p.headboardHeight) || 900);
  const drawerCount = Number(p.drawers) === 0 ? 0 : 2;
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const ebSide = { top: true, bottom: false, left: true, right: true };
  const matIdOf = (id) => (store.state.materials.find((m) => m.id === id) ? id : matId);
  const fMat = matIdOf('m-fabric-beige');
  const fDuv = matIdOf('m-fabric-grey');
  const fPil = matIdOf('m-fabric-beige');
  const els = [];
  // zagłówek przy ścianie (z = -d/2 .. -d/2 + t)
  els.push(tplPanel(tr('n.headboard'), w, hbH, t, matId, 0, hbH / 2, -d / 2 + t / 2, 0, 0, 0, ebAll));
  const innerW = w - 2 * t;
  const sideD = d - t;
  const sideZ = t / 2;
  // boki ramy (od zagłówka do frontu) i dno skrzyni
  els.push(tplPanel(tr('n.bedSide'), sideD, bodyH, t, matId, -(w / 2 - t / 2), legH + bodyH / 2, sideZ, 0, Math.PI / 2, 0, ebSide));
  els.push(tplPanel(tr('n.bedSide'), sideD, bodyH, t, matId, (w / 2 - t / 2), legH + bodyH / 2, sideZ, 0, Math.PI / 2, 0, ebSide));
  els.push(tplPanel(tr('n.storageBase'), innerW, sideD, t, matId, 0, legH + t / 2, sideZ, -Math.PI / 2, 0, 0, ebAll));
  // szuflady z przodu (2 obok siebie) + przegroda między nimi
  if (drawerCount === 2) {
    const gap = 3;
    const frontW = (w - 3 * gap) / 2;
    const frontH = Math.max(120, bodyH - t - 2 * gap);
    const frontY = legH + t + gap + frontH / 2;
    const openingW = (innerW - t) / 2;
    const runnerSys = drawerSystemFor({ runner: p.runner || DEFAULT_DRAWER_SYSTEM });
    const boxDepth = pickRunnerLength(runnerSys, Math.max(250, Math.min(550, d / 2 - t - 40)));
    const divH = Math.max(80, bodyH - t - 30);
    els.push(tplPanel(tr('n.partition'), boxDepth, divH, t, matId, 0, legH + t + divH / 2, d / 2 - boxDepth / 2, 0, Math.PI / 2, 0, ebNone));
    const centers = [-(innerW + t) / 4, (innerW + t) / 4];
    for (let i = 0; i < 2; i++) {
      els.push({
        id: store.newId(), type: 'drawer', name: tr('n.drawer') + ' ' + (i + 1),
        width: frontW, height: frontH, depth: boxDepth, openingWidth: openingW,
        runner: runnerSys.id, runnerLength: boxDepth, dimsV: 2, connector: (p.drawerConnector || 'confirmat'),
        frontThickness: t, boardThickness: Math.max(14, Number(p.drawerThickness) || 16), bottomThickness: runnerSys.bottomThickness || 16,
        materialId: matId, grain: 0, transform: { x: centers[i], y: frontY, z: d / 2, rx: 0, ry: 0, rz: 0 }
      });
    }
  }
  // nóżki regulowane (okucia w BOM)
  if (legH > 0) {
    const xs = w >= 1400 ? [-w / 2 + 80, 0, w / 2 - 80] : [-w / 2 + 80, w / 2 - 80];
    const zs = [-d / 2 + 80, d / 2 - 80];
    xs.forEach((lx) => zs.forEach((lz) => {
      els.push({ id: store.newId(), type: 'leg', name: tr('n.adjustableLeg'), height: legH, diameter: 50, materialId: null, transform: { x: lx, y: legH / 2, z: lz, rx: 0, ry: 0, rz: 0 } });
    }));
  }
  // stelaż (lamy) + materac + pościel — opcjonalnie podnoszone (lift-up, jak w szablonie Łóżko)
  const liftUp = p.liftUp !== false;
  const zHead = -d / 2 + t + 60;
  const zFoot = d / 2 - 50;
  const liftHingeY = totalH + 8;
  const liftTag = (el) => { if (liftUp) { el.liftPart = true; el.liftHinge = { y: liftHingeY, z: zHead }; } return el; };
  const slatW = w - 2 * t - 60;
  const slatCount = 11;
  // Stelaż podnoszony: metalowa rama pod lamelami + 2 siłowniki gazowe (jak w szablonie Łóżko).
  if (liftUp) {
    const frameH = 40;
    const slatY = totalH + 8;
    const frameD = zFoot - zHead + 50;
    const frameW = slatW + 20;
    const frameY = slatY - 8 - frameH / 2;
    els.push(liftTag({ id: store.newId(), type: 'appliance', appliance: 'lift-frame', name: tr('n.liftFrame'), width: frameW, height: frameH, depth: frameD, materialId: matId, grain: 0, transform: { x: 0, y: frameY, z: (zHead + zFoot) / 2, rx: 0, ry: 0, rz: 0 } }));
    const zSpan = zFoot - zHead;
    const baseZ = zHead + zSpan * 0.58; // mocowanie siłownika przy stopie (na boku skrzyni)
    const armZ = zHead + zSpan * 0.20; // punkt na ramie stelaża bliżej zawiasu
    for (const sx of [-1, 1]) {
      const base = { x: sx * (w / 2 - t - 28), y: legH + Math.max(70, bodyH * 0.45), z: baseZ };
      const arm = { x: sx * (slatW / 2 - 5), y: frameY, z: armZ };
      els.push({ id: store.newId(), type: 'appliance', appliance: 'gas-lift', name: tr('n.gasLift'), width: 40, height: Math.round(Math.hypot(armZ - baseZ, arm.y - base.y)), depth: 40, materialId: matId, grain: 0, noCollide: true, liftHinge: { y: liftHingeY, z: zHead }, liftStrut: { base, arm }, transform: { x: base.x, y: base.y, z: base.z, rx: 0, ry: 0, rz: 0 } });
    }
  }
  for (let i = 0; i < slatCount; i++) {
    const z = zHead + (i * (zFoot - zHead)) / (slatCount - 1);
    els.push(liftTag(tplPanel(tr('n.slat'), slatW, 70, 16, matId, 0, totalH + 8, z, -Math.PI / 2, 0, 0, ebAll)));
  }
  const slatTop = totalH + 16;
  const mw = w - 120;
  const ml = d - 440;
  const mz = zHead + 30 + ml / 2;
  const mEl = liftTag(tplPanel(tr('n.mattress'), mw, ml, 200, fMat, 0, slatTop + 100, mz, -Math.PI / 2, 0, 0, ebNone));
  mEl.edgeBanding = null;
  els.push(mEl);
  const mTop = slatTop + 200;
  const dLen = ml * 0.72;
  const dz = zHead + 30 + ml - dLen / 2 - 10;
  const dEl = liftTag(tplPanel(tr('n.duvet'), mw + 40, dLen, 70, fDuv, 0, mTop + 35, dz, -Math.PI / 2, 0, 0, ebNone));
  dEl.edgeBanding = null;
  els.push(dEl);
  const pw = (mw - 80) / 2;
  for (const sx of [-1, 1]) {
    const pEl = liftTag(tplPanel(tr('n.pillow'), pw, 380, 130, fPil, sx * (pw / 2 + 20), mTop + 65, zHead + 240, -Math.PI / 2, 0, 0, ebNone));
    pEl.edgeBanding = null;
    pEl.soft = 'pillow'; // miekki profil zamiast pudelka (scene-geometry.js: pillowGeometry)
    els.push(pEl);
  }
  return els;
}

// Panel ścienny pod telewizor: płyta pleca + rama + poziome listwy pola + opcjonalna półka i taśma LED + listwy montażowe.
export function generateTvPanel(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = Math.max(800, Number(p.width) || 1800);
  const h = Math.max(500, Number(p.height) || 1200);
  const t = Math.max(12, Number(p.thickness) || 18);
  const shelfD = Math.max(120, Math.min(400, Number(p.depth) || 240));
  const border = Math.max(40, Math.min(120, Math.round(Math.min(w, h) * 0.06)));
  const frameT = 24;
  const fieldT = 14;
  const ebAll = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const els = [];
  els.push(tplPanel(tr('n.tvBack'), w, h, t, matId, 0, h / 2, 0, 0, 0, 0, ebAll));
  const fz = t / 2 + frameT / 2;
  const innerFW = w - 2 * border;
  const innerFH = h - 2 * border;
  els.push(tplPanel(tr('n.tvFrame'), border, h, frameT, matId, -w / 2 + border / 2, h / 2, fz, 0, 0, 0, ebAll));
  els.push(tplPanel(tr('n.tvFrame'), border, h, frameT, matId, w / 2 - border / 2, h / 2, fz, 0, 0, 0, ebAll));
  els.push(tplPanel(tr('n.tvFrame'), innerFW, border, frameT, matId, 0, h - border / 2, fz, 0, 0, 0, ebAll));
  els.push(tplPanel(tr('n.tvFrame'), innerFW, border, frameT, matId, 0, border / 2, fz, 0, 0, 0, ebAll));
  // pole z poziomych listew (z rowkami 10 mm), cofnięte względem ramy
  const nB = Math.max(3, Math.round(innerFH / 150));
  const bGap = 10;
  const bH = (innerFH - (nB - 1) * bGap) / nB;
  for (let i = 0; i < nB; i++) {
    const y = border + bH / 2 + i * (bH + bGap);
    els.push(tplPanel(tr('n.tvBatten'), innerFW, bH, fieldT, matId, 0, y, t / 2 + fieldT / 2, 0, 0, 0, ebAll));
  }
  const panelFront = t / 2 + frameT;
  let shelfY = 0;
  if (p.shelf !== false) {
    const shelfT = Math.max(16, t);
    shelfY = Math.max(120, Math.min(h - 350, Math.round(h * 0.26)));
    els.push(tplPanel(tr('n.tvShelf'), innerFW, shelfD, shelfT, matId, 0, shelfY, panelFront + shelfD / 2, -Math.PI / 2, 0, 0, ebAll));
  }
  if (p.led !== false) {
    const ledW = Math.max(200, innerFW - 160);
    const ledT = 14;
    const ledY = p.shelf !== false ? (shelfY - Math.max(16, t) / 2 - 16) : (h - border - 16);
    const ledZ = panelFront + 25;
    els.push({ id: store.newId(), type: 'panel', name: tr('n.tvLed'), width: ledW, height: 14, thickness: ledT, materialId: matId, grain: 0, light: true, edgeBanding: ebNone, transform: { x: 0, y: ledY, z: ledZ, rx: 0, ry: 0, rz: 0 } });
  }
  if (p.wallMount !== false) {
    const railH = Math.max(200, h - 2 * border - 100);
    for (const sx of [-1, 1]) {
      els.push(tplPanel(tr('n.tvMount'), 60, railH, 18, matId, sx * (w / 2 - border - 80), h / 2, -t / 2 - 9, 0, 0, 0, ebNone));
    }
  }
  return els;
}

// Garderoba otwarta (walk-in): korpus z przegrodami, sekcje z drążkami (metalowe walce), półkami i szufladami,
// opcjonalnie lustro na plecach i drzwi standardowe (po 2 skrzydła na sekcję).
export function generateWalkInWardrobe(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = Math.max(1200, Number(p.width) || 2400);
  const h = Math.max(1500, Number(p.height) || 2200);
  const d = Math.max(350, Number(p.depth) || 600);
  const t = Math.max(14, Number(p.thickness) || 18);
  const n = Math.max(2, Math.min(5, Math.round(Number(p.sections) || 3)));
  const shelfCount = Math.max(0, Math.min(10, Math.round(Number(p.shelfCount != null ? p.shelfCount : 4))));
  const drawerCount = Math.max(1, Math.min(8, Math.round(Number(p.drawerCount != null ? p.drawerCount : 3))));
  const hangersPerRail = Math.max(0, Math.min(10, Math.round(Number(p.hangers != null ? p.hangers : 4))));
  const doubleRail = p.doubleRail !== false;
  const withDoors = !!Number(p.doors);
  const withMirror = !!p.mirror;
  const els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides', undefined, false);
  const innerW = w - 2 * t, innerD = d - 2 * t, innerH = h - 2 * t;
  const yBot = -h / 2 + t;
  const yTop = h / 2 - t;
  const gapD = 3;
  const ebShelf = { top: true, bottom: true, left: false, right: false };
  const ebPartition = { top: true, bottom: true, left: true, right: false };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const secW = (innerW - (n - 1) * t) / n;
  const secTypes = [];
  for (let i = 0; i < n; i++) {
    if (i === 0 || i === n - 1) secTypes.push('hanging');
    else if ((n === 3 && i === 1) || (n >= 4 && i === 2)) secTypes.push('drawers');
    else if (i === 1) secTypes.push('shelves');
    else secTypes.push(i % 2 ? 'shelves' : 'hanging');
  }
  const railZ = hangerRailZ(d, t);
  const runnerSys = drawerSystemFor({ runner: p.runner || DEFAULT_DRAWER_SYSTEM });
  const boxDepth = pickRunnerLength(runnerSys, Math.max(200, innerD - (withDoors ? 40 : 6)));
  let x0 = -innerW / 2;
  for (let i = 0; i < n; i++) {
    const cx = x0 + secW / 2;
    if (i < n - 1) {
      els.push(tplPanel(tr('n.partition'), innerD, innerH, t, matId, x0 + secW + t / 2, 0, 0, 0, Math.PI / 2, 0, ebPartition));
    }
    const type = secTypes[i];
    if (type === 'hanging') {
      const railCount = (doubleRail && innerH > 1900) ? 2 : 1;
      for (let r = 0; r < railCount; r++) {
        const railY = r === 0 ? (yTop - 70) : (yTop - 70 - innerH * 0.46);
        const railW = Math.max(120, secW - 30);
        els.push({ id: store.newId(), type: 'appliance', appliance: 'hanger-rail', name: tr('n.hangingRail'), width: railW, height: 22, depth: 22, diameter: 22, materialId: matId, grain: 0, transform: { x: cx, y: railY, z: railZ, rx: 0, ry: 0, rz: 0 } });
        const hc = r === 0 ? hangersPerRail : Math.max(2, Math.round(hangersPerRail * 0.6));
        addWardrobeAccessories(els, Object.assign({}, p, { hangers: hc }), railW, d, t, h, matId, cx, railW, railY);
      }
    } else if (type === 'shelves') {
      for (let s = 0; s < shelfCount; s++) {
        const y = yBot + ((s + 1) * innerH) / (shelfCount + 1);
        els.push(tplPanel(tr('n.shelf'), secW, innerD, t, matId, cx, y, 0, -Math.PI / 2, 0, 0, ebShelf));
      }
    } else if (type === 'drawers') {
      const dn = drawerCount;
      const zoneH = Math.min(innerH * 0.62, dn * 220 + (dn + 1) * gapD + 30);
      els.push(tplPanel(tr('n.shelf'), secW, innerD, t, matId, cx, yBot + zoneH + t / 2, 0, -Math.PI / 2, 0, 0, ebShelf));
      const extra = Math.max(0, shelfCount - 1);
      const upperH = Math.max(0, innerH - zoneH - t - 60);
      for (let s = 0; s < extra; s++) {
        const y = yBot + zoneH + t + ((s + 1) * upperH) / (extra + 1);
        els.push(tplPanel(tr('n.shelf'), secW, innerD, t, matId, cx, y, 0, -Math.PI / 2, 0, 0, ebShelf));
      }
      const dh = Math.max(90, (zoneH - (dn + 1) * gapD) / dn);
      const frontW = Math.max(100, secW - 6);
      // przy drzwiach szuflady cofnięte za płaszczyznę skrzydeł (miejsca na uchwyty)
      const zPivot = withDoors ? d / 2 - t - 35 : d / 2;
      for (let k = 0; k < dn; k++) {
        const y = yBot + gapD + dh / 2 + k * (dh + gapD);
        els.push({
          id: store.newId(), type: 'drawer', name: tr('n.drawer') + ' ' + (k + 1),
          width: frontW, height: dh, depth: boxDepth, openingWidth: secW,
          runner: runnerSys.id, runnerLength: boxDepth, dimsV: 2, connector: (p.drawerConnector || 'confirmat'),
          frontThickness: t, boardThickness: Math.max(14, Number(p.drawerThickness) || 16), bottomThickness: runnerSys.bottomThickness || 16,
          materialId: matId, grain: 0, transform: { x: cx, y, z: zPivot, rx: 0, ry: 0, rz: 0 }
        });
      }
    }
    x0 += secW + t;
  }
  if (withMirror) {
    const lastCx = -innerW / 2 + (n - 1) * (secW + t) + secW / 2;
    const mW = Math.max(240, Math.min(650, secW - 100));
    const mH = Math.max(600, Math.min(innerH - 300, 1600));
    els.push({ id: store.newId(), type: 'appliance', appliance: 'mirror', name: tr('n.mirror'), width: mW, height: mH, depth: 10, materialId: matId, grain: 0, transform: { x: lastCx, y: yBot + 120, z: -d / 2 + t + 8, rx: 0, ry: 0, rz: 0 } });
  }
  if (withDoors) {
    const zDoor = d / 2 + t / 2;
    const leafCount = 2 * n;
    const leafGap = 3;
    const leafW = (w - leafGap * (leafCount + 1)) / leafCount;
    const leafH = h - 6;
    for (let k = 0; k < leafCount; k++) {
      const lx = -w / 2 + leafGap + leafW / 2 + k * (leafW + leafGap);
      const side = k % 2 === 0 ? 'left' : 'right';
      els.push(tplDoor(tr(side === 'left' ? 'n.doorLeft' : 'n.doorRight') + ' ' + (Math.floor(k / 2) + 1), leafW, leafH, t, matId, lx, 0, zDoor, hingeCountFor(leafH, leafW), side));
    }
  }
  els.forEach((e) => { e.transform.y += h / 2; });
  return els;
}

// Dolna szafka/garderoba pod skos dachu: boki różnej wysokości, ścięty tył, skośny wierzch, wypełnienie nad drzwiami,
// drzwi standardowe (skrzydła na zawiasach) do wysokości niskiej ściany, wnętrze (półki + drążek), nóżki.
export function generateSlopedCabinet(p) {
  const matId = p.materialId || store.state.materials[0].id;
  const w = Math.max(600, Number(p.width) || 1600);
  const d = Math.max(300, Number(p.depth) || 600);
  const t = Math.max(14, Number(p.thickness) || 18);
  const legH = Math.max(0, Math.min(300, Math.round(Number(p.legs != null ? p.legs : 100))));
  const hA = Math.max(500, Number(p.heightLow) || 1400);
  const hB = Math.max(500, Number(p.heightHigh) || 2200);
  const h = Math.max(hA, hB);
  const loH = Math.min(hA, hB);
  const lowLeft = (p.slopeSide || 'left') !== 'right';
  const okSkos = Math.abs(h - loH) > 1;
  const drop = h - loH;
  const doorCount = Math.max(0, Math.min(2, Math.round(Number(p.doors != null ? p.doors : 2))));
  const ebSide = { top: true, bottom: true, left: true, right: false };
  const ebFlat = { top: true, bottom: true, left: true, right: true };
  const ebNone = { top: false, bottom: false, left: false, right: false };
  const ebShelf = { top: true, bottom: true, left: false, right: false };
  const yb = -h / 2;
  let els;
  let doors;
  if (!okSkos) {
    els = boxCabinet(w, h, d, t, matId, p.backType || 'board', p.backMount || 'rear', p.topOverlap || 'sides', undefined, false);
    doors = generateDoors(w, h, d, t, matId, doorCount, p.doorMount || 'external', p.doorOpenDir || 'left');
  } else {
    els = [];
    const hL = lowLeft ? loH : h, hR = lowLeft ? h : loH;
    els.push(tplPanel(tr('n.leftSide'), d, hL, t, matId, -w / 2 + t / 2, yb + hL / 2, 0, 0, Math.PI / 2, 0, ebSide));
    els.push(tplPanel(tr('n.rightSide'), d, hR, t, matId, w / 2 - t / 2, yb + hR / 2, 0, 0, Math.PI / 2, 0, ebSide));
    const back = tplPanel(tr('n.back'), w - 2 * t, h, t, matId, 0, 0, -d / 2 + t / 2, 0, 0, 0, ebNone);
    back.cut = { left: lowLeft ? drop : 0, right: lowLeft ? 0 : drop };
    back.backBoard = true;
    back.noEdgeBands = true; // okleina prostokątna nie pasuje do ściętego obrysu
    els.push(back);
    els.push(tplPanel(tr('n.bottom'), w - 2 * t, d, t, matId, 0, yb + t / 2, 0, -Math.PI / 2, 0, 0, ebFlat));
    const Ltop = Math.hypot(w, drop);
    const ang = Math.atan2(drop, w) * (lowLeft ? 1 : -1);
    els.push(tplPanel(tr('n.top'), Ltop, d, t, matId, 0, yb + (loH + h) / 2, 0, Math.PI / 2, ang, 0, ebFlat));
    // wypełnienie frontu nad drzwiami (trójkąt/trapez od górnej krawędzi drzwi do skosu)
    const doorTop = yb + loH - 3;
    const fillH = drop + 3;
    const fill = tplPanel(tr('n.slopedFilling'), w, fillH, t, matId, 0, doorTop + fillH / 2, (p.doorMount === 'internal') ? d / 2 - t / 2 : d / 2 + t / 2, 0, 0, 0, ebNone);
    fill.cut = { left: lowLeft ? drop : 0, right: lowLeft ? 0 : drop };
    fill.noEdgeBands = true;
    els.push(fill);
    doors = generateDoors(w, h, d, t, matId, doorCount, p.doorMount || 'external', p.doorOpenDir || 'left', loH, yb + loH / 2);
  }
  const innerW = w - 2 * t, innerD = d - 2 * t;
  const yBot = yb + t;
  const yTopInner = yb + loH - t;
  const innerH2 = Math.max(50, yTopInner - yBot);
  const shelfCount = Math.max(0, Math.min(10, Math.round(Number(p.shelfCount != null ? p.shelfCount : 2))));
  for (let i = 0; i < shelfCount; i++) {
    const y = yBot + ((i + 1) * innerH2) / (shelfCount + 1);
    els.push(tplPanel(tr('n.shelf'), innerW, innerD, t, matId, 0, y, 0, -Math.PI / 2, 0, 0, ebShelf));
  }
  if (p.hangingRail !== false && loH >= 1200) {
    const railY = yTopInner - 70;
    const railW = Math.max(120, innerW - 40);
    els.push({ id: store.newId(), type: 'appliance', appliance: 'hanger-rail', name: tr('n.hangingRail'), width: railW, height: 22, depth: 22, diameter: 22, materialId: matId, grain: 0, transform: { x: 0, y: railY, z: hangerRailZ(d, t), rx: 0, ry: 0, rz: 0 } });
    const hc = Math.max(0, Math.min(10, Math.round(Number(p.hangers != null ? p.hangers : 4))));
    addWardrobeAccessories(els, Object.assign({}, p, { hangers: hc }), innerW, d, t, h, matId, 0, innerW, railY);
  }
  const conns = makeCornerConnections(p.connectionTop || 'confirmat', p.connectionBottom || 'confirmat', w, h, d, t, p.topOverlap || 'sides', okSkos);
  const all = els.concat(doors).concat(conns);
  if (okSkos) all.forEach((e) => { e.noCollide = true; });
  all.forEach((e) => { e.transform.y += h / 2 + legH; });
  if (legH > 0) {
    const xs = w >= 1600 ? [-w / 2 + 80, 0, w / 2 - 80] : [-w / 2 + 80, w / 2 - 80];
    const zs = [-d / 2 + 80, d / 2 - 80];
    xs.forEach((lx) => zs.forEach((lz) => {
      all.push({ id: store.newId(), type: 'leg', name: tr('n.adjustableLeg'), height: legH, diameter: 50, materialId: null, transform: { x: lx, y: legH / 2, z: lz, rx: 0, ry: 0, rz: 0 } });
    }));
  }
  return all;
}

// S161: drobne okucia drzwi z parametrów szafki (kratka meblowa, zamek, odbojniki, zatrzask).
function applyDoorExtras(params, res) {
  const p = params || {};
  const vg = normalizeGrille(p.ventGrille);
  const dl = normalizeDoorLock(p.doorLock);
  (res || []).forEach((e) => {
    if (!e || e.type !== 'door') return;
    if (vg) e.ventGrille = vg; else delete e.ventGrille;
    if (dl) e.doorLock = dl; else delete e.doorLock;
    if (p.bumpers) e.bumpers = true; else delete e.bumpers;
    if (p.latch) e.latch = true; else delete e.latch;
  });
  return res;
}

function assignTemplateHandles(params, res) {
  const hm = (params && params.handleModel) || DEFAULT_HANDLE;
  (res || []).forEach((e) => { if ((e.type === 'door' || e.type === 'drawer') && e.handle !== false) e.handleModel = e.handleModel || hm; });
  applyDoorExtras(params, res);
  return res;
}

// Obraca cały zestaw o ry stopni wokół osi Y (poprawnie — kwaternionowo, nie dodaje do ry).
export function rotateElements(els, ryDeg) {
  const rad = (ryDeg * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const yRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -rad);
  els.forEach((e) => {
    const cx = e.transform.x, cz = e.transform.z;
    e.transform.x = cx * cos - cz * sin;
    e.transform.z = cx * sin + cz * cos;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(e.transform.rx || 0, e.transform.ry || 0, e.transform.rz || 0, 'XYZ'));
    q.premultiply(yRot);
    const ne = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    e.transform.rx = ne.x; e.transform.ry = ne.y; e.transform.rz = ne.z;
  });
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

export function applyTemplate(kind, overrides, opts) {
  const o = opts || {};
  if (!o.noUndo) store.pushUndo();
  const tpl = getTemplate(kind);
  if (!tpl) return null;
  const params = Object.assign({}, tpl.defaults, overrides || {});
  const els = generateFor(kind, params);
  const gid = store.newId('g');
  const spawnX = o.atX != null ? o.atX : computeSpawnX() + (tpl.defaults.width || 300) / 2 + 150;
  const spawnZ = o.atZ || 0;
  if (o.ryDeg) rotateElements(els, o.ryDeg);
  els.forEach((e) => {
    e.groupId = gid;
    e.transform.x += spawnX;
    e.transform.z += spawnZ;
  });
  const label = o.label || tpl.label();
  if (!store.state.name || store.state.name === 'Nowy projekt') store.state.name = label;
  store.state.elements = store.state.elements.concat(els);
  store.state.groups.push({ id: gid, name: label, memberIds: els.map((e) => e.id), assembly: { kind, params, origin: { x: spawnX, y: 0, z: spawnZ }, rotation: o.ryDeg || 0 } });
  // S227: „Ostatnio używane” — LRU szablonów (np. 4× krzesło = szybkie ponowne dodanie).
  if (!o.noRecent) templatePicker.recordRecent(kind);
  if (kind === 'szafka') {
    const ex = store.state.hardware.find((h) => h.type === 'suspension');
    if (ex) ex.count += 1;
    else store.state.hardware.push({ id: store.newId('h'), type: 'suspension', count: 1 });
  }
  if (!o.noHook) {
    store.setSelectedId(null);
    store.setMultiSelect([]);
    store.hooks.afterStateChange();
  }
  return { gid, spawnX, spawnZ };
}

// Kreator wyposażenia korpusu: dodaje półkę / szufladę / drzwi / przegrodę do zaznaczonego zestawu.
// Najpierw próbuje zmienić parametry zestawu (zachowując charakter parametryczny),
// a gdy szablon nie ma takiego parametru — dodaje element ręcznie wewnątrz korpusu.
function assemblyInnerBox(groupId) {
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  let any = false;
  store.state.elements.forEach((e) => {
    if (e.groupId !== groupId) return;
    if (['panel', 'door', 'drawer', 'frame'].indexOf(e.type) < 0) return;
    const g = elementGroups.get(e.id);
    if (!g) return;
    g.updateMatrixWorld(true);
    tmp.setFromObject(g);
    if (tmp.isEmpty()) return;
    box.union(tmp);
    any = true;
  });
  return any ? box : null;
}

export function arrangementAdd(groupId, what) {
  const grp = store.getGroup(groupId);
  if (!grp) return false;
  const kind = grp.assembly && grp.assembly.kind;
  const params = (grp.assembly && grp.assembly.params) || {};
  const def = kind && PARAM_DEFS[kind] ? PARAM_DEFS[kind].params : {};
  if (grp.assembly && what === 'shelf' && def.shelfCount !== undefined) {
    updateAssemblyParams(groupId, { shelfCount: (params.shelfCount || 0) + 1 });
    return true;
  }
  if (grp.assembly && (what === 'drawer' || what === 'drawers') && def.drawers !== undefined) {
    updateAssemblyParams(groupId, { drawers: (params.drawers || 0) + 1 });
    return true;
  }
  if (grp.assembly && what === 'door' && def.doors !== undefined && kind !== 'regal') {
    const slide = kind === 'szafa-przesuwna';
    const maxD = slide ? 4 : 2;
    const cur = params.doors || 0;
    const next = cur >= maxD ? (slide ? 2 : 0) : cur + 1;
    updateAssemblyParams(groupId, { doors: next });
    return true;
  }
  const box = assemblyInnerBox(groupId);
  if (!box) return false;
  if (['shelf', 'divider', 'drawer', 'drawers'].indexOf(what) < 0) return false;
  const t = params.thickness || 18;
  const innerW = Math.max(20, (box.max.x - box.min.x) - 2 * t);
  const innerH = Math.max(20, (box.max.y - box.min.y) - 2 * t);
  const innerD = Math.max(20, (box.max.z - box.min.z) - 2 * t);
  const c = box.getCenter(new THREE.Vector3());
  const matId = params.materialId || (store.state.materials[0] && store.state.materials[0].id);
  store.pushUndo();
  if (what === 'shelf') {
    const el = store.newPanel({ name: tr('n.shelf'), width: store.round(innerW, 1), height: store.round(innerD, 1), thickness: t, materialId: matId, edgeBanding: { top: true, bottom: true, left: false, right: false } });
    el.transform = { x: store.round(c.x, 1), y: store.round(c.y, 1), z: store.round(c.z, 1), rx: -Math.PI / 2, ry: 0, rz: 0 };
    el.groupId = groupId;
    store.state.elements.push(el);
    if (grp.memberIds) grp.memberIds.push(el.id);
    setSelected(el.id);
    store.hooks.afterStateChange();
    return true;
  }
  if (what === 'divider') {
    const el = store.newPanel({ name: 'Przegroda', width: store.round(innerD, 1), height: store.round(innerH, 1), thickness: t, materialId: matId, edgeBanding: { top: true, bottom: true, left: false, right: false } });
    el.transform = { x: store.round(c.x, 1), y: store.round(c.y, 1), z: store.round(c.z, 1), rx: 0, ry: Math.PI / 2, rz: 0 };
    el.groupId = groupId;
    store.state.elements.push(el);
    if (grp.memberIds) grp.memberIds.push(el.id);
    setSelected(el.id);
    store.hooks.afterStateChange();
    return true;
  }
  if (what === 'drawer' || what === 'drawers') {
    const dh = Math.min(180, innerH * 0.25);
    const dd = Math.max(50, innerD - 4);
    const el = store.newDrawer({ name: tr('n.drawer'), width: store.round(innerW - 4, 1), height: store.round(dh, 1), depth: store.round(dd, 1), frontThickness: t, boardThickness: t, materialId: matId });
    el.transform = { x: store.round(c.x, 1), y: store.round(box.min.y + t + 3 + dh / 2, 1), z: store.round(box.max.z - t - dd / 2, 1), rx: 0, ry: 0, rz: 0 };
    el.groupId = groupId;
    store.state.elements.push(el);
    if (grp.memberIds) grp.memberIds.push(el.id);
    setSelected(el.id);
    store.hooks.afterStateChange();
    return true;
  }
  return false;
}

export function rotateAssembly(groupId) {
  const grp = store.getGroup(groupId);
  if (!grp || !grp.assembly) return;
  grp.assembly.rotation = ((grp.assembly.rotation || 0) + 90) % 360;
  updateAssemblyParams(groupId, {});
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
  const els = generateFor(kind, params);
  const rot = grp.assembly.rotation || 0;
  if (rot) rotateElements(els, rot);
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
