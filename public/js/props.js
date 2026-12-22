import * as store from './store.js';
import { buildScene, setSelected, elementAnchor, toggleLamp, toggleCurtain } from './scene.js';
import { isLampElement, isCurtainElement, paintingPoseOnWall, nearestWallForPoint, freeWallHangSlot } from './decorations.js';
import { PAINTING_STYLES, PAINTING_FRAMES, fileToPaintingDataURL } from './paintings.js';
import { CURTAIN_COLORS } from './appliances.js';
import { SINK_TYPES, SINK_COLORS, normalizeSinkType, normalizeSinkColor, normalizeSinkDrainSide } from './sink-types.js';
import { FAUCET_COLORS, faucetTypeById, normalizeFaucetColor, faucetTypesForMount } from './element-catalog.js';
import { rotateSelected } from './interaction.js';
import * as templates from './templates.js';
import * as blatTpl from './templates/blat.js';
import { panelCutouts, setPanelCutouts, normalizeCutout, minCutoutMargin } from './panel-cutouts.js';
import * as pricing from './pricing.js';
import { HINGE_TYPES, hingeCountForHeight } from './hinge.js';
import { DRAWER_SYSTEMS, drawerSystemFor, drawerDims, isStandardRunnerLength } from './drawer-systems.js';
import { SYSTEM32_KINDS } from './drilling.js';
import { SLIDING_SYSTEMS } from './sliding-systems.js';
import { HANDLES } from './handles.js';
import { t, getLang } from './i18n.js';
import { pricingTotals } from './bom.js';
import * as profiles from './profiles.js';
import { ECCENTRIC_VARIANTS, THROUGH_VARIANTS, eccentricVariant, throughVariant, connectionName, isConnType, normalizeConnType, DEFAULT_ECCENTRIC_VARIANT, DEFAULT_THROUGH_VARIANT } from './connectors.js';

const $ = store.$;
const handleLabel = (h) => store.escapeHtml(h.labelKey ? t(h.labelKey) : h.name);
const LEG_KINDS = ['szafka', 'komoda', 'komoda-d', 'komoda-mix', 'rtv', 'nocna']; // szablony z opcją nóżek
const KITCHEN_LEG_KINDS = templates.KITCHEN_LEG_KINDS || ['szafka-kuchenna', 'szafka-pod-zlew', 'szuflady-kuchnia', 'szafka-pod-piekarnik', 'szafka-cargo']; // dolne szafki kuchenne - regulowane nóżki
let elemParamsOpen = true;
let advParamsOpen = false;
const lastSlopedByGroup = {}; // ostatnie ustawienia skosu (low/high/side/cut) — przywracane po włączeniu "Pod skos"
let copiedStyle = null;
const cutBlanks = {}; // puste wiersze edytora wycięć (klucz = id edytora)
let assemblyOpen = false;
let lastSelectionKey = null;

function massKg(ids) {
  let kg = 0;
  const den = 720; // kg/m3 płyta meblowa
  if (!store.state || !store.state.elements) return 0;
  const set = ids ? new Set(ids) : null;
  store.state.elements.forEach((p) => {
    if (set && !set.has(p.id)) return;
    if (['panel', 'door', 'drawer', 'frame'].indexOf(p.type) < 0 || p.light) return;
    const th = (p.type === 'drawer' ? (p.frontThickness || 18) : (p.thickness || 18));
    kg += ((p.width || 0) * (p.height || 0) / 1e6) * (th / 1000) * den;
  });
  return kg;
}

function summaryHtml(ids) {
  try {
    const tot = pricingTotals(ids || undefined);
    const zl = Math.round(tot.gross).toLocaleString('pl-PL') + ' zł';
    return '<div class="props-summary"><span>' + t('p.value') + ': <b>' + zl + '</b> <small>brutto</small></span><span>' + t('p.mass') + ': <b>≈ ' + Math.round(massKg(ids)) + ' kg</b></span></div>';
  } catch (e) { return ''; }
}

const CUT_TYPE_OPTS = [['custom', 'a.cutCustom'], ['sink', 'a.cutSink'], ['hob', 'a.cutHob']];

function cutoutInputHtml(field, value, labelKey, min, placeholder) {
  const v = (value === null || value === undefined) ? '' : String(value);
  return '<label class="cutout-f"><span>' + t(labelKey) + '</span><input type="number" data-f="' + field + '" value="' + v + '"' +
    (min != null ? ' min="' + min + '"' : '') + (placeholder ? ' placeholder="' + placeholder + '"' : '') + ' step="1"></label>';
}

function cutoutRowHtml(c, i) {
  const type = CUT_TYPE_OPTS.some(([v]) => v === (c.type || 'custom')) ? (c.type || 'custom') : 'custom';
  return '<div class="cutout-row" data-ci="' + i + '">' +
    '<div class="cutout-row-head"><span class="cutout-nr">' + t('a.cutouts') + ' ' + (i + 1) + '</span>' +
    '<select data-f="type" title="' + t('a.cutType') + '">' + CUT_TYPE_OPTS.map(([v, k]) => '<option value="' + v + '"' + (type === v ? ' selected' : '') + '>' + t(k) + '</option>').join('') + '</select>' +
    '<button type="button" class="cut-del" title="' + t('a.cutRemove') + '">×</button></div>' +
    '<div class="cutout-grid">' +
    cutoutInputHtml('x', c.x != null ? c.x : (c.x === 0 ? 0 : ''), 'a.cutXlbl', null, 'auto') +
    cutoutInputHtml('front', c.front != null ? c.front : '', 'a.cutYlbl', 0, '60') +
    cutoutInputHtml('w', c.w != null ? c.w : '', 'a.cutWlbl', 20, '500') +
    cutoutInputHtml('d', c.d != null ? c.d : '', 'a.cutDlbl', 20, '400') +
    cutoutInputHtml('r', c.r != null ? c.r : '', 'a.cutRlbl', 0, '10') +
    '</div></div>';
}

function blankCutoutRowHtml() {
  return '<div class="cutout-row cutout-blank">' +
    '<div class="cutout-row-head"><span class="cutout-nr">' + t('a.cutoutNew') + '</span>' +
    '<button type="button" class="cut-del" title="' + t('a.cutRemove') + '">×</button></div>' +
    '<div class="cutout-grid">' +
    cutoutInputHtml('x', '', 'a.cutXlbl', null, 'auto') +
    cutoutInputHtml('front', '', 'a.cutYlbl', 0, '60') +
    cutoutInputHtml('w', '', 'a.cutWlbl', 20, '500') +
    cutoutInputHtml('d', '', 'a.cutDlbl', 20, '400') +
    cutoutInputHtml('r', '', 'a.cutRlbl', 0, '10') +
    '</div></div>';
}

// Edytor listy wycięć: wiersze istniejących wycięć + puste wiersze (domyślnie 1, gdy brak wycięć).
function cutoutsEditorHtml(id, cuts, W, D, blanks) {
  const list = Array.isArray(cuts) ? cuts : [];
  const nBlanks = blanks != null ? Math.max(0, Number(blanks) || 0) : (list.length ? 0 : 1);
  let rows = '';
  list.forEach((c, i) => { rows += cutoutRowHtml(c, i); });
  for (let b = 0; b < nBlanks; b++) rows += blankCutoutRowHtml();
  let minM = null;
  list.forEach((c) => { const m = minCutoutMargin(c, Number(W) || 0, Number(D) || 0); if (m != null) minM = minM == null ? m : Math.min(minM, m); });
  const errHtml = (minM != null && minM < 40 - 0.01)
    ? '<div class="hint cut-err-hint">' + t('a.cutMarginHint') + ': ' + Math.round(minM) + ' mm (min. 40 mm)</div>' : '';
  return '<div class="cutouts-editor" id="' + id + '" data-w="' + (Number(W) || 0) + '" data-d="' + (Number(D) || 0) + '">' +
    '<div class="cutouts-head"><b>' + t('a.cutouts') + '</b></div>' +
    '<div class="hint cutouts-hint">' + t('a.cutoutsHint') + '</div>' +
    '<div class="cutouts-list">' + rows + '</div>' + errHtml +
    '<button type="button" class="wide cut-add">+ ' + t('a.cutAdd') + '</button>' +
    '</div>';
}

function readCutoutsFromEditor(editor, skipRow) {
  const W = Number(editor.dataset.w) || 0, D = Number(editor.dataset.d) || 0;
  const cuts = [];
  editor.querySelectorAll('.cutout-row').forEach((row) => {
    if (row === skipRow) return;
    const fv = (f) => row.querySelector('[data-f="' + f + '"]');
    const wEl = fv('w'), dEl = fv('d');
    if (!wEl || !dEl) return;
    const w = Number(wEl.value), d = Number(dEl.value);
    if (!(w >= 20 && d >= 20)) return;
    const xv = fv('x') ? fv('x').value : '';
    const fv2 = fv('front') ? fv('front').value : '';
    const rv = fv('r') ? fv('r').value : '';
    const c = {
      type: fv('type') ? fv('type').value : 'custom',
      w, d,
      r: rv === '' ? 10 : Math.max(0, Number(rv) || 0),
      x: xv === '' ? null : Number(xv),
      front: fv2 === '' ? 60 : Math.max(0, Number(fv2) || 0)
    };
    const n = normalizeCutout(c, W, D);
    if (n) cuts.push(n);
  });
  return cuts;
}

function cutoutsEditorValid(editor) {
  let ok = true;
  editor.querySelectorAll('.cutout-row').forEach((row) => {
    const w = Number((row.querySelector('[data-f="w"]') || {}).value) || 0;
    const d = Number((row.querySelector('[data-f="d"]') || {}).value) || 0;
    const existing = !row.classList.contains('cutout-blank');
    if (existing) { if (!(w >= 20 && d >= 20)) ok = false; }
    else if (w > 0 || d > 0) { if (!(w >= 20 && d >= 20)) ok = false; }
  });
  return ok;
}

// Podpina zdarzenia edytora: zmiana dowolnego pola / usunięcie / dodanie pustego wiersza.
function bindCutoutsEditor(editor, save) {
  if (!editor) return;
  const id = editor.id;
  editor.querySelectorAll('.cut-del').forEach((btn) => {
    btn.onclick = () => {
      const row = btn.closest('.cutout-row');
      if (!row) return;
      if (row.classList.contains('cutout-blank')) {
        const current = editor.querySelectorAll('.cutout-blank').length;
        cutBlanks[id] = Math.max(0, current - 1);
        refreshProps();
        return;
      }
      save(readCutoutsFromEditor(editor, row));
    };
  });
  const addBtn = editor.querySelector('.cut-add');
  if (addBtn) addBtn.onclick = () => {
    const current = editor.querySelectorAll('.cutout-blank').length;
    cutBlanks[id] = current + 1;
    refreshProps();
  };
  const onChange = () => {
    if (!cutoutsEditorValid(editor)) return; // czekamy, aż wiersz będzie kompletny
    save(readCutoutsFromEditor(editor));
  };
  editor.querySelectorAll('input, select').forEach((inp) => { inp.onchange = onChange; });
}

export function refreshProps() {
  const wrap = $('props');
  const empty = $('props-empty');
  if (!store.selectedId) { wrap.classList.add('hidden'); empty.classList.remove('hidden'); const has = store.state && store.state.elements && store.state.elements.length; empty.innerHTML = '<div>' + t('props.empty') + '</div>' + (has ? summaryHtml(null) : ''); return; }
  const el = store.getEl(store.selectedId);
  if (!el) { wrap.classList.add('hidden'); empty.classList.remove('hidden'); return; }
  if (isConnType(el.type)) { renderConnectionProps(wrap, el); return; }
  empty.classList.add('hidden');
  wrap.classList.remove('hidden');

  const groupScope = !!(store.pickedGroup && el.groupId);
  const selKey = (el.groupId || 'none') + ':' + (groupScope ? 'g' : 'e');
  if (selKey !== lastSelectionKey) {
    lastSelectionKey = selKey;
    assemblyOpen = groupScope;
    elemParamsOpen = !groupScope;
    Object.keys(cutBlanks).forEach((k) => { delete cutBlanks[k]; });
  }

  const md = store.materialDef(el.materialId);
  const isWood = store.materialHasGrain(md);
  const matOptions = store.state.materials.map((m) => '<option value="' + m.id + '"' + (m.id === el.materialId ? ' selected' : '') + '>' + store.escapeHtml(m.name) + ' (' + m.thickness + ' mm)</option>').join('');

  let dims = '';
  if (el.type === 'panel' || el.type === 'door') {
    dims = '<div class="props-row"><div class="props-field"><label>' + t('p.width') + '</label><input type="number" id="p-w" step="1"></div><div class="props-field"><label>' + t('p.height') + '</label><input type="number" id="p-h" step="1"></div><div class="props-field"><label>' + t('p.thickness') + '</label><input type="number" id="p-t" step="1"></div></div>';
  } else if (el.type === 'drawer') {
    const dsys = drawerSystemFor(el);
    const lang = getLang() === 'en' ? 'en' : 'pl';
    const runnerOpts = DRAWER_SYSTEMS.map((s) => '<option value="' + s.id + '"' + (dsys.id === s.id ? ' selected' : '') + '>' + store.escapeHtml(s.name) + '</option>').join('');
    const rlen = Math.round(el.runnerLength || el.depth || 500);
    let rlenOpts = (dsys.lengths || [500]).map((L) => '<option value="' + L + '"' + (Math.abs(L - rlen) < 0.6 ? ' selected' : '') + '>' + L + ' mm</option>').join('');
    if (!isStandardRunnerLength(dsys, rlen)) rlenOpts = '<option value="' + rlen + '" selected>' + rlen + ' mm (' + t('p.runnerLenNonStd') + ')</option>' + rlenOpts;
    const dv = drawerDims(el);
    const dsum = dv.metal
      ? (dv.boxOuterW.toFixed(1) + ' × ' + dv.boxDepth + ' mm, bok ' + dv.sideH + ' mm (system)') 
      : (dv.boxOuterW.toFixed(1) + ' × ' + dv.boxDepth + ' mm, boki ' + dv.sideT + ' mm × ' + dv.sideH + ' mm, dno ' + dv.bottomT + ' mm');
    dims = '<div class="props-row"><div class="props-field"><label>' + t('p.width') + '</label><input type="number" id="p-w"></div><div class="props-field"><label>' + t('p.height') + '</label><input type="number" id="p-h"></div></div><div class="props-row"><div class="props-field"><label>' + t('p.depth') + '</label><input type="number" id="p-t"></div><div class="props-field"><label>' + t('p.front') + '</label><input type="number" id="p-ft"></div></div><div class="props-field"><label>' + t('p.board') + '</label><select id="p-bt"><option value="14">14 mm</option><option value="18">18 mm</option></select></div>' +
      '<div class="props-field"><label>' + t('a.drawerConnector') + '</label><select id="p-conn"><option value="confirmat"' + ((el.connector || 'confirmat') === 'eccentric' ? '' : ' selected') + '>' + t('hw.confirmat') + '</option><option value="eccentric"' + ((el.connector || 'confirmat') === 'eccentric' ? ' selected' : '') + '>' + t('hw.eccentric') + '</option></select></div>' +
      '<div class="props-row"><div class="props-field"><label>' + t('p.runner') + '</label><select id="p-runner">' + runnerOpts + '</select></div><div class="props-field"><label>' + t('p.runnerLen') + '</label><select id="p-rlen">' + rlenOpts + '</select></div></div>' +
      '<div class="hint" id="p-runner-info">' + store.escapeHtml(dsys.brand + ' • ' + dsys.loadKg + ' kg • ' + dsum + ' • ' + (dsys.note[lang] || '')) + '</div>';
  } else if (el.type === 'frame') {
    dims = '<div class="props-row"><div class="props-field"><label>' + t('p.width') + '</label><input type="number" id="p-w"></div><div class="props-field"><label>' + t('p.height') + '</label><input type="number" id="p-h"></div></div><div class="props-row"><div class="props-field"><label>' + t('p.depth') + '</label><input type="number" id="p-t"></div><div class="props-field"><label>' + t('p.profile') + '</label><input type="number" id="p-th"></div></div>';
  }

  let grainHtml = '';
  if (isWood && (el.type === 'panel' || el.type === 'door')) {
    grainHtml = '<div class="props-field"><label>' + t('p.grain') + '</label><select id="p-grain"><option value="0"' + ((el.grain || 0) === 0 ? ' selected' : '') + '>' + t('p.grain.h') + '</option><option value="90"' + ((el.grain || 0) === 90 ? ' selected' : '') + '>' + t('p.grain.v') + '</option></select></div>';
  } else if (isWood && el.type === 'drawer') {
    const fg = store.drawerFrontGrain(el);
    grainHtml = '<div class="props-field"><label>' + t('p.frontGrain') + '</label><select id="p-grain"><option value="0"' + (fg === 0 ? ' selected' : '') + '>' + t('p.grain.h') + '</option><option value="90"' + (fg === 90 ? ' selected' : '') + '>' + t('p.grain.v') + '</option></select></div>';
  }

  let hingeHtml = '';
  if (el.type === 'door' && el.doorType !== 'sliding' && el.doorType !== 'pullout') {
    const needH = hingeCountForHeight(el.height || 0);
    hingeHtml = '<div class="props-field"><label>' + t('p.doorType') + '</label><select id="p-doortype"><option value="normal"' + (el.doorType === 'flap' ? '' : ' selected') + '>' + t('p.doorType.normal') + '</option><option value="flap"' + (el.doorType === 'flap' ? ' selected' : '') + '>' + t('p.doorType.flap') + '</option></select></div>' +
      '<div class="props-row"><div class="props-field"><label>' + t('p.hinges') + '</label><input type="number" id="p-hinges" min="0"></div><div class="props-field"><label>' + t('p.hside') + '</label><select id="p-hside"><option value="left"' + (el.hingeSide === 'right' ? '' : ' selected') + '>' + t('p.left') + '</option><option value="right"' + (el.hingeSide === 'right' ? ' selected' : '') + '>' + t('p.right') + '</option></select></div></div>' +
      '<div class="hint" id="p-hinges-hint">' + t('p.hingesHint') + ': <b>' + needH + '</b> (' + Math.round(el.height || 0) + ' mm) <button id="p-hinges-auto" type="button">' + t('p.hingesAuto') + ' (' + needH + ')</button></div>' +
      '<div class="props-field"><label>' + t('p.hmodel') + '</label><select id="p-hmodel">' + pricing.PRICES.hinges.map((m) => '<option value="' + m.id + '"' + ((el.hingeModel || 'blum-clip') === m.id ? ' selected' : '') + '>' + store.escapeHtml(m.name) + '</option>').join('') + '</select></div>' +
      '<div class="props-field"><label>' + t('p.htype') + '</label><select id="p-htype">' + HINGE_TYPES.map((h) => '<option value="' + h.id + '"' + ((el.hingeType || 'cup') === h.id ? ' selected' : '') + '>' + store.escapeHtml(h.labelKey ? t(h.labelKey) : h.label) + '</option>').join('') + '</select></div>' +
      '<div class="props-field"><label><input type="checkbox" id="p-handle"' + (el.handle ? ' checked' : '') + '> ' + t('p.handle') + '</label></div>';
  }

  let ebHtml = '';
  if (el.type === 'panel' || el.type === 'door') {
    ebHtml = '<div class="props-field"><label>' + t('p.edge') + '</label><div class="checkbox-row">' +
      '<label><input type="checkbox" id="eb-top"> ' + t('p.edge.top') + '</label>' +
      '<label><input type="checkbox" id="eb-bottom"> ' + t('p.edge.bottom') + '</label>' +
      '<label><input type="checkbox" id="eb-left"> ' + t('p.edge.left') + '</label>' +
      '<label><input type="checkbox" id="eb-right"> ' + t('p.edge.right') + '</label></div></div>';
  }

  let groupHtml = '';
  if (el.groupId) {
    const grp = store.state.groups.find((x) => x.id === el.groupId);
    const members = store.state.elements.filter((x) => x.groupId === el.groupId);
    groupHtml = '<details class="asm-details"><summary>' + t('p.elements') + ': ' + store.escapeHtml(grp ? grp.name : '') + ' (' + members.length + ')</summary>' +
      '<div style="display:flex;flex-direction:column;gap:4px;padding:4px">' +
      members.map((m) => '<button class="member-btn" data-mid="' + m.id + '">' + (m.id === el.id ? '▶ ' : '') + store.escapeHtml(m.name) + '</button>').join('') +
      '<button id="btn-ungroup" class="danger">' + t('p.ungroup') + '</button></div></details>';
  }

  let assemblyHtml = '';
  if (el.groupId) {
    const grp = store.getGroup(el.groupId);
    if (grp && grp.assembly) {
      const p = grp.assembly.params;
      const o = grp.assembly.origin || { x: 0, y: 0, z: 0 };
      const kind = grp.assembly.kind;
      const isDesk = kind === 'biurko' || kind === 'biurko-sz';
      const isSliding = kind === 'szafa-przesuwna';
      const isWitryna = kind === 'witryna';
      const isPlain = ['lozko', 'lozko-pojemnik', 'stol', 'krzeslo', 'kwiatek', 'polka-wiszaca', 'lamele', 'panel-tv', 'szafka-przedpokoj', 'cokol', 'blat', 'blenda', 'szafka-narozna', 'blat-narozny', 'szafka-kosz', 'obudowa-lodowki', 'garderoba', 'szafka-pod-skos', 'mebel-generyczny'].indexOf(kind) >= 0;
      const isCabinet = !isDesk && !isSliding && !isWitryna && !isPlain;
      const hasShelf = isCabinet || isSliding || isWitryna;
      const hasDrawers = isCabinet || kind === 'biurko-sz';
      const hasDrawerTh = isCabinet;
      const hasOverlap = isCabinet || isSliding || isWitryna;
      const hasBack = isCabinet || isSliding || isWitryna || kind === 'biurko-sz';
      const hasDoors = (isCabinet && kind !== 'regal') || isSliding;
      const hasDoorMount = isCabinet && kind !== 'regal';
      const asmMatOptions = store.state.materials.map((m) => '<option value="' + m.id + '"' + ((p.materialId || store.state.materials[0].id) === m.id ? ' selected' : '') + '>' + store.escapeHtml(m.name) + ' (' + m.thickness + ' mm)</option>').join('');
      const connField = (sid, labelKey, val) => { const cur = (val === 'eccentric' || val === 'through') ? val : 'confirmat'; return '<div class="props-field"><label>' + t(labelKey) + '</label><select id="as-connection-' + sid + '">' + [['confirmat', 'hw.confirmat'], ['eccentric', 'hw.eccentric'], ['through', 'hw.through']].map(([v, k]) => '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + t(k) + '</option>').join('') + '</select></div>'; };
      const isBlat = kind === 'blat';
      const blatCuts = isBlat ? blatTpl.resolveCutouts(p) : [];
      const blatBlanks = isBlat ? (cutBlanks['as-cutouts'] != null ? cutBlanks['as-cutouts'] : (blatCuts.length ? 0 : 1)) : 0;
      assemblyHtml = '<details class="asm-details" id="asm-params-details"' + (assemblyOpen ? ' open' : '') + '><summary>' + t('p.assembly') + ': ' + store.escapeHtml(grp.name) + '</summary><div style="padding:6px;border:1px solid var(--accent);border-radius:6px">' +
        '<div class="props-field"><label>' + t('p.material') + '</label><select id="as-material">' + asmMatOptions + '</select><button type="button" id="as-mat-pick" class="mat-pick-btn" data-mat-pick="as-material">❤ ' + t('mp.pick') + '</button></div>' +
        '<div class="props-field"><button id="btn-rot-asm" class="wide">↻ ' + t('p.rotate') + '</button></div>' +
        '<div class="props-row">' +
          (hasShelf ? '<div class="props-field"><button id="btn-add-shelf" class="wide">＋ ' + t('a.addShelf') + '</button></div>' : '') +
          (hasDrawers ? '<div class="props-field"><button id="btn-add-drawer" class="wide">＋ ' + t('a.addDrawer') + '</button></div>' : '') +
        '</div>' +
        '<div class="props-row">' +
          (hasDoors ? '<div class="props-field"><button id="btn-add-door" class="wide">＋ ' + t('a.addDoor') + '</button></div>' : '') +
          '<div class="props-field"><button id="btn-add-divider" class="wide">＋ ' + t('a.addDivider') + '</button></div>' +
        '</div>' +
        '<div class="props-row"><div class="props-field"><label>' + t('p.width') + '</label><input type="number" id="as-width" value="' + p.width + '"></div><div class="props-field"><label>' + t('p.height') + '</label><input type="number" id="as-height" value="' + p.height + '"></div></div>' +
        '<div class="props-row"><div class="props-field"><label>' + t('p.depth') + '</label><input type="number" id="as-depth" value="' + p.depth + '"></div><div class="props-field"><label>' + t('p.thickness') + '</label><input type="number" id="as-thickness" value="' + p.thickness + '"></div></div>' +
        (kind === 'lozko-pojemnik' ? '<div class="props-row"><div class="props-field"><label>' + t('a.bedHeadboard') + '</label><input type="number" id="as-bed-headboard" value="' + (p.headboardHeight != null ? p.headboardHeight : 900) + '" min="400" step="10"></div><div class="props-field"><label>' + t('a.bedDrawers') + '</label><select id="as-bed-drawers">' + [0, 2].map((v) => '<option value="' + v + '"' + ((Number(p.drawers || 0) === v) ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></div></div><div class="props-row"><div class="props-field"><label><input type="checkbox" id="as-bed-lift"' + (p.liftUp !== false ? ' checked' : '') + '> ' + t('a.bedLift') + '</label></div><div class="props-field"><label>' + t('a.bedLegs') + '</label><input type="number" id="as-bed-legs" value="' + (p.legs != null ? p.legs : 60) + '" min="0" max="200" step="10"></div></div>' : '') +
        (kind === 'panel-tv' ? '<div class="props-row"><div class="props-field"><label><input type="checkbox" id="as-tv-shelf"' + (p.shelf !== false ? ' checked' : '') + '> ' + t('a.tvShelf') + '</label></div><div class="props-field"><label><input type="checkbox" id="as-tv-led"' + (p.led !== false ? ' checked' : '') + '> ' + t('a.tvLed') + '</label></div><div class="props-field"><label><input type="checkbox" id="as-tv-mount"' + (p.wallMount !== false ? ' checked' : '') + '> ' + t('a.tvWallMount') + '</label></div></div>' : '') +
        (kind === 'szafka-wiszaca' ? '<div class="props-field"><label><input type="checkbox" id="as-underlight"' + (p.underLight !== false ? ' checked' : '') + '> ' + t('a.underLight') + '</label></div>' : '') +
        (kind === 'garderoba' ? '<div class="props-row"><div class="props-field"><label>' + t('a.sections') + '</label><input type="number" id="as-g-sections" value="' + (p.sections != null ? p.sections : 3) + '" min="2" max="5" step="1"></div><div class="props-field"><label>' + t('a.walkShelves') + '</label><input type="number" id="as-g-shelves" value="' + (p.shelfCount != null ? p.shelfCount : 4) + '" min="0" max="10" step="1"></div><div class="props-field"><label>' + t('a.walkDrawers') + '</label><input type="number" id="as-g-drawers" value="' + (p.drawerCount != null ? p.drawerCount : 3) + '" min="1" max="8" step="1"></div></div><div class="props-row"><div class="props-field"><label><input type="checkbox" id="as-g-doublerail"' + (p.doubleRail !== false ? ' checked' : '') + '> ' + t('a.doubleRail') + '</label></div><div class="props-field"><label><input type="checkbox" id="as-g-mirror"' + (p.mirror ? ' checked' : '') + '> ' + t('a.mirror') + '</label></div><div class="props-field"><label><input type="checkbox" id="as-g-doors"' + (Number(p.doors) ? ' checked' : '') + '> ' + t('a.withDoors') + '</label></div></div><div class="props-field"><label>' + t('a.hangers') + '</label><input type="number" id="as-g-hangers" value="' + (p.hangers != null ? p.hangers : 4) + '" min="0" max="10" step="1"></div>' : '') +
        (kind === 'szafka-pod-skos' ? '<div class="props-row"><div class="props-field"><label>' + t('a.skLow') + '</label><input type="number" id="as-sk-low" value="' + (p.heightLow != null ? p.heightLow : 1400) + '" min="500" step="10"></div><div class="props-field"><label>' + t('a.skHigh') + '</label><input type="number" id="as-sk-high" value="' + (p.heightHigh != null ? p.heightHigh : 2200) + '" min="500" step="10"></div></div><div class="props-row"><div class="props-field"><label>' + t('a.skSide') + '</label><select id="as-sk-side"><option value="left"' + ((p.slopeSide || 'left') !== 'right' ? ' selected' : '') + '>' + t('a.skLeft') + '</option><option value="right"' + (p.slopeSide === 'right' ? ' selected' : '') + '>' + t('a.skRight') + '</option></select></div><div class="props-field"><label>' + t('a.doors') + '</label><select id="as-sk-doors">' + [0, 1, 2].map((v) => '<option value="' + v + '"' + ((Number(p.doors != null ? p.doors : 2) === v) ? ' selected' : '') + '>' + (v === 0 ? t('a.noDoors') : v) + '</option>').join('') + '</select></div></div><div class="props-row"><div class="props-field"><label>' + t('a.legs') + '</label><input type="number" id="as-sk-legs" value="' + (p.legs != null ? p.legs : 100) + '" min="0" max="300" step="10"></div><div class="props-field"><label>' + t('a.walkShelves') + '</label><input type="number" id="as-sk-shelves" value="' + (p.shelfCount != null ? p.shelfCount : 2) + '" min="0" max="10" step="1"></div><div class="props-field"><label><input type="checkbox" id="as-sk-rail"' + (p.hangingRail !== false ? ' checked' : '') + '> ' + t('a.hangingRail') + '</label></div></div>' : '') +
        (kind === 'cokol' ? '<div class="props-field"><label>' + t('a.recess') + '</label><input type="number" id="as-recess" value="' + (p.recess != null ? p.recess : 50) + '" min="0" max="300" step="5"></div>' : '') +
        ((kind === 'szafka-narozna' || kind === 'blat-narozny') ? '<div class="props-row"><div class="props-field"><label>' + t('a.armA') + '</label><input type="number" id="as-armA" value="' + (p.armA != null ? p.armA : (kind === 'blat-narozny' ? 2400 : 900)) + '" min="300" step="50"></div><div class="props-field"><label>' + t('a.armB') + '</label><input type="number" id="as-armB" value="' + (p.armB != null ? p.armB : (kind === 'blat-narozny' ? 1800 : 900)) + '" min="300" step="50"></div></div>' : '') +
        (kind === 'szafka-pod-okap' ? '<div class="props-field"><label><input type="checkbox" id="as-hood"' + (p.hood === false ? '' : ' checked') + '> ' + t('a.hoodBuiltIn') + '</label></div>' : '') +
        (kind === 'obudowa-lodowki' ? '<div class="props-row"><div class="props-field"><label>' + t('a.nicheHeight') + '</label><input type="number" id="as-nicheh" value="' + (p.nicheHeight != null ? p.nicheHeight : 1780) + '" min="1000" step="10"></div><div class="props-field"><label>' + t('a.nicheBottom') + '</label><input type="number" id="as-nicheb" value="' + (p.nicheBottom != null ? p.nicheBottom : 100) + '" min="0" max="300" step="10"></div></div>' : '') +
        (isBlat
          ? cutoutsEditorHtml('as-cutouts', blatCuts, p.width, p.depth, blatBlanks) +
            '<div class="props-row"><div class="props-field"><label><input type="checkbox" id="as-fartuch"' + (p.fartuch ? ' checked' : '') + '> ' + t('a.fartuch') + '</label></div><div class="props-field"><label>' + t('a.fartuchH') + '</label><input type="number" id="as-fartuchh" value="' + (p.fartuchH != null ? p.fartuchH : 80) + '" min="20" max="600" step="10"></div><div class="props-field"><label>' + t('a.fartuchT') + '</label><input type="number" id="as-fartucht" value="' + (p.fartuchT != null ? p.fartuchT : 18) + '" min="8" max="40" step="1"></div></div>'
          : '') +
        (KITCHEN_LEG_KINDS.indexOf(kind) >= 0
          ? '<div class="props-row"><div class="props-field"><label><input type="checkbox" id="as-legson"' + (p.legsOn === false ? '' : ' checked') + '> ' + t('a.legsOn') + '</label></div><div class="props-field"><label>' + t('a.legHeight') + '</label><input type="number" id="as-legs" value="' + templates.kitchenLegHeight(p) + '" min="80" max="150" step="5"></div></div>'
          : (LEG_KINDS.indexOf(kind) >= 0 ? '<div class="props-field"><label>' + t('a.legs') + '</label><input type="number" id="as-legs" value="' + (p.legs || 0) + '" min="0" max="400" step="10"></div>' : '')) +
        '<div class="props-row"><div class="props-field"><label>' + t('p.posX') + '</label><input type="number" id="as-ox" value="' + o.x + '"></div><div class="props-field"><label>' + t('p.posY') + '</label><input type="number" id="as-oy" value="' + o.y + '"></div><div class="props-field"><label>' + t('p.posZ') + '</label><input type="number" id="as-oz" value="' + o.z + '"></div></div>' +
        (hasShelf ? '<div class="props-field"><label>' + t('a.shelves') + '</label><input type="number" id="as-shelfcount" value="' + (p.shelfCount || 0) + '" min="0"></div>' : '') +
        (SYSTEM32_KINDS.indexOf(kind) >= 0 ? '<div class="props-field"><label><input type="checkbox" id="as-system32"' + (p.system32 === false ? '' : ' checked') + '> ' + t('a.system32') + '</label></div>' : '') +
        (hasDrawers ? '<div class="props-field"><label>' + t('a.drawers') + '</label><input type="number" id="as-drawers" value="' + (p.drawers || 0) + '" min="0"></div>' : '') +
        (((p.drawers || 0) > 0 && (p.doors || 0) > 0 && templates.supportsDrawersBottom(kind)) ? '<div class="props-field"><label>' + t('a.drawersPos') + '</label><select id="as-drawerspos"><option value="top"' + (p.drawersBottom ? '' : ' selected') + '>' + t('a.drawersTop') + '</option><option value="bottom"' + (p.drawersBottom ? ' selected' : '') + '>' + t('a.drawersBottom') + '</option></select></div>' : '') +
        ((isSliding || kind === 'szafa') ? '<div class="props-row"><div class="props-field"><label>' + t('a.hangingRail') + '</label><input type="checkbox" id="as-hangingrail"' + (p.hangingRail !== false ? ' checked' : '') + '></div>' + (isSliding ? '<div class="props-field"><label>' + t('a.interiorDrawers') + '</label><input type="number" id="as-interiordrawers" value="' + (p.interiorDrawers || 0) + '" min="0"></div>' : '') + '<div class="props-field"><label>' + t('a.hangers') + '</label><input type="number" id="as-hangers" value="' + (p.hangers != null ? p.hangers : 6) + '" min="0" max="12"></div></div>' + (isSliding ? '<div class="props-row"><div class="props-field"><label>' + t('a.topLight') + '</label><input type="checkbox" id="as-toplight"' + (p.topLight ? ' checked' : '') + '></div><div class="props-field"><label>' + t('a.trackShelf') + '</label><input type="checkbox" id="as-trackshelf"' + (p.trackShelf !== false ? ' checked' : '') + '></div></div>' : '') : '') +
        (isSliding ? (() => {
          const sl = p.slopedTop && Number(p.slopedTop.high) - Number(p.slopedTop.low) > 1 ? p.slopedTop : null;
          const slSaved = (!sl && el.groupId && lastSlopedByGroup[el.groupId]) ? lastSlopedByGroup[el.groupId] : null;
          const slLow = sl ? Number(sl.low) : (slSaved ? slSaved.low : Math.max(300, Math.round((p.height || 2200) * 0.7)));
          const slHigh = sl ? Number(sl.high) : (slSaved ? slSaved.high : (p.height || 2200));
          const slSide = sl ? (sl.side === 'right' ? 'right' : 'left') : (slSaved ? slSaved.side : 'left');
          const slCut = sl ? (Number(sl.cutDoors) > 0 ? '1' : '0') : (slSaved ? (slSaved.cutDoors ? '1' : '0') : '0');
          const slStart = sl ? Math.max(0, Number(sl.start || sl.slopeStart) || 0) : (slSaved ? Math.max(0, Number(slSaved.start) || 0) : 0);
          const slRun = sl ? (Number(sl.slopeRun) > 0 ? Number(sl.slopeRun) : 0) : (slSaved ? Math.max(0, Number(slSaved.slopeRun) || 0) : 0);
          if (sl && el.groupId) lastSlopedByGroup[el.groupId] = { low: slLow, high: slHigh, side: slSide, cutDoors: slCut === '1' ? 1 : 0, start: slStart, slopeRun: slRun };
          return '<div class="props-row"><div class="props-field"><label><input type="checkbox" id="as-sloped"' + (sl ? ' checked' : '') + '> ' + t('a.underSlope') + '</label></div><div class="props-field"><label><input type="checkbox" id="as-builtin"' + (p.builtIn !== false ? ' checked' : '') + '> ' + t('a.builtIn') + '</label></div></div>' +
            '<div class="props-row"><div class="props-field"><label>' + t('a.slopeLow') + '</label><input type="number" id="as-slopelow" value="' + slLow + '" min="100" step="10"></div><div class="props-field"><label>' + t('a.slopeHigh') + '</label><input type="number" id="as-slopehigh" value="' + slHigh + '" min="100" step="10"></div></div>' +
            '<div class="props-row"><div class="props-field"><label>' + t('a.slopeStart') + '</label><input type="number" id="as-slopestart" value="' + slStart + '" min="0" step="10"></div><div class="props-field"><label>' + t('a.slopeRun') + '</label><input type="number" id="as-slopelen" value="' + slRun + '" min="0" step="10"></div></div>' +
            '<div class="props-field"><label>' + t('a.slopeSide') + '</label><select id="as-slopeside"><option value="left"' + (slSide === 'left' ? ' selected' : '') + '>' + t('a.slopeLeft') + '</option><option value="right"' + (slSide === 'right' ? ' selected' : '') + '>' + t('a.slopeRight') + '</option></select></div>' +
            '<div class="props-field"><label>' + t('a.cutDoor') + '</label><select id="as-slopedcut"><option value="0"' + (slCut === '0' ? ' selected' : '') + '>' + t('a.cutDoor.none') + '</option><option value="1"' + (slCut === '1' ? ' selected' : '') + '>' + t('a.cutDoor.low') + '</option></select></div>' +
            '<div class="hint">' + t('a.doorsCount') + ': <b>' + (p.doors || 2) + '</b>' + (sl ? ' · ' + t('a.slopeLow') + ': ' + slLow + ' mm · ' + t('a.slopeHigh') + ': ' + slHigh + ' mm' : '') + '</div>';
        })() : '') +
        (hasDrawerTh ? '<div class="props-field"><label>' + t('a.drawerThickness') + '</label><select id="as-drawerthickness"><option value="14"' + ((p.drawerThickness || 18) === 14 ? ' selected' : '') + '>14 mm</option><option value="18"' + ((p.drawerThickness || 18) === 18 ? ' selected' : '') + '>18 mm</option></select></div>' : '') +
        (hasDrawers ? '<div class="props-field"><label>' + t('p.runner') + '</label><select id="as-runner">' + DRAWER_SYSTEMS.map((s) => '<option value="' + s.id + '"' + ((p.runner || 'lm-rolkowa') === s.id ? ' selected' : '') + '>' + store.escapeHtml(s.name) + '</option>').join('') + '</select></div>' : '') +
        (hasDrawerTh ? '<div class="props-field"><label>' + t('a.drawerConnector') + '</label><select id="as-drawerconn"><option value="confirmat"' + ((p.drawerConnector || 'confirmat') === 'eccentric' ? '' : ' selected') + '>' + t('hw.confirmat') + '</option><option value="eccentric"' + ((p.drawerConnector || 'confirmat') === 'eccentric' ? ' selected' : '') + '>' + t('hw.eccentric') + '</option></select></div>' : '') +
        (isSliding ? '<div class="props-field"><label>' + t('a.slideSystem') + '</label><select id="as-slidesys">' + SLIDING_SYSTEMS.map((s) => '<option value="' + s.id + '"' + ((p.slideSystem || 'sevroll-frame-line') === s.id ? ' selected' : '') + '>' + store.escapeHtml(s.name) + '</option>').join('') + '</select></div>' : '') +
        (isSliding ? '<div class="props-field"><label>' + t('a.mirrorLeaf') + '</label><select id="as-mirrorleaf">' + [0, 1, 2, 3, 4].map((n) => '<option value="' + n + '"' + ((Number(p.mirrorLeaf) || 0) === n ? ' selected' : '') + '>' + (n === 0 ? t('cb.slidingMirrorNone') : t('cb.mirrorLeafN').replace('{n}', String(n))) + '</option>').join('') + '</select></div>' : '') +
        ((hasDrawers || hasDoors || isSliding) ? '<div class="props-field"><label>' + t('a.handleModel') + '</label><select id="as-handlemodel">' + HANDLES.map((h) => '<option value="' + h.id + '"' + ((p.handleModel || 'bar-128-black') === h.id ? ' selected' : '') + '>' + handleLabel(h) + '</option>').join('') + '</select></div>' : '') +
        (isDesk
          ? '<div class="props-row">' + connField('top', 'a.connTop', p.connectionTop) + connField('rail', 'a.connRail', p.connectionRail) + (kind === 'biurko-sz' ? connField('bottom', 'a.connBottom', p.connectionBottom) : '') + '</div>'
          : ((isCabinet || isSliding || isWitryna) ? '<div class="props-row">' + connField('top', 'a.connTop', p.connectionTop) + connField('bottom', 'a.connBottom', p.connectionBottom) + '</div>' : '')) +
        ((isDesk || isCabinet || isSliding || isWitryna) ? '<div class="props-field"><label>' + t('c.variant') + '</label><select id="as-connvariant">' + ECCENTRIC_VARIANTS.map((v) => '<option value="' + v.id + '"' + (eccentricVariant(p.connectionVariant).id === v.id ? ' selected' : '') + '>' + t('hw.eccentric') + ' Ø' + v.camDia + ' × ' + v.boltLen + ' mm</option>').join('') + '</select></div>' : '') +
        (hasOverlap ? '<div class="props-field"><label>' + t('a.construction') + '</label><select id="as-topoverlap"><option value="sides"' + (p.topOverlap === 'top' ? '' : ' selected') + '>' + t('a.sidesCover') + '</option><option value="top"' + (p.topOverlap === 'top' ? ' selected' : '') + '>' + t('a.topCovers') + '</option></select></div>' : '') +
        (hasBack ? '<div class="props-field"><label>' + t('a.backType') + '</label><select id="as-backtype"><option value="board"' + (p.backType === 'mdf' ? '' : ' selected') + '>' + t('a.back.board') + '</option><option value="mdf"' + (p.backType === 'mdf' ? ' selected' : '') + '>' + t('a.back.mdf') + '</option></select></div>' : '') +
        (hasBack ? '<div class="props-field"><label>' + t('a.backMount') + '</label><select id="as-backmount"><option value="rear"' + (p.backMount === 'groove' ? '' : ' selected') + '>' + t('a.back.rear') + '</option><option value="groove"' + (p.backMount === 'groove' ? ' selected' : '') + '>' + t('a.back.groove') + '</option></select></div>' : '') +
        (hasDoors
          ? (isSliding
            ? '<div class="props-field"><label>' + t('a.doors') + '</label><select id="as-doors"><option value="2"' + (p.doors === 2 ? ' selected' : '') + '>2</option><option value="3"' + (p.doors === 3 ? ' selected' : '') + '>3</option><option value="4"' + (p.doors === 4 ? ' selected' : '') + '>4</option></select></div>'
            : '<div class="props-field"><label>' + t('a.doors') + '</label><select id="as-doors"><option value="0"' + (p.doors === 0 ? ' selected' : '') + '>' + t('a.noDoors') + '</option><option value="1"' + (p.doors === 1 ? ' selected' : '') + '>1</option><option value="2"' + (p.doors === 2 ? ' selected' : '') + '>2</option></select></div>') +
            (hasDoorMount
              ? '<div class="props-field"><label>' + t('a.doorMount') + '</label><select id="as-doormount"><option value="external"' + (p.doorMount === 'internal' ? '' : ' selected') + '>' + t('a.door.external') + '</option><option value="internal"' + (p.doorMount === 'internal' ? ' selected' : '') + '>' + t('a.door.internal') + '</option></select></div>' + '<div class="props-field"><label>' + t('a.doorOpen') + '</label><select id="as-dooropen"><option value="left"' + (p.doorOpenDir === 'right' ? '' : ' selected') + '>' + t('a.doorOpen.left') + '</option><option value="right"' + (p.doorOpenDir === 'right' ? ' selected' : '') + '>' + t('a.doorOpen.right') + '</option></select></div>'
              : '')
          : '') +
        '<button id="btn-detach-asm" class="wide" style="margin-top:8px;width:100%">' + t('a.detachAssembly') + '</button>' +
        '<button id="btn-del-asm" class="danger" style="margin-top:8px;width:100%">' + t('a.deleteAssembly') + '</button>' +
        '</div></details>';
    }
  }

  const rotHtml = '<div class="props-field"><label>' + t('p.rotate') + '</label><div class="props-row">' +
    '<button id="rot-x" title="Obróć wokół osi X">↻ X</button><button id="rot-y" title="Obróć wokół osi Y">↻ Y</button><button id="rot-z" title="Obróć wokół osi Z">↻ Z</button></div></div>';
  const posHtml = '<div class="props-row"><div class="props-field"><label title="' + t('p.posX') + '">X</label><input type="number" id="p-x" step="1"></div><div class="props-field"><label title="' + t('p.posY') + '">Y</label><input type="number" id="p-y" step="1"></div><div class="props-field"><label title="' + t('p.posZ') + '">Z</label><input type="number" id="p-z" step="1"></div></div>';

  let doorOpenHtml = '';
  if (el.type === 'door' || el.type === 'drawer') {
    doorOpenHtml = '<div class="props-field"><button id="btn-door-open" class="wide">' + (el.open ? t('p.closeDoor') : t('p.openDoor')) + '</button></div>';
  }
  // Rolety / żaluzje: stopień otwarcia 0..100% (0 = zamknięte/opuszczone, 100 = podniesione).
  let coverHtml = '';
  const isBlindCover = el.type === 'appliance' && (el.appliance === 'roller' || el.appliance === 'blinds');
  if (isBlindCover) {
    const pct = Math.round(Math.max(0, Math.min(1, Number(el.open) || 0)) * 100);
    coverHtml = '<div class="props-field cover-ctrl">' +
      '<label>' + t('p.coverLevel') + ': <b id="p-cover-val">' + pct + '%</b></label>' +
      '<div class="props-row"><button id="btn-cover-down" class="wide">⬇ ' + t('p.coverDown') + '</button><button id="btn-cover-up" class="wide">⬆ ' + t('p.coverUp') + '</button></div>' +
      '<input type="range" id="p-cover-range" min="0" max="100" step="5" value="' + pct + '">' +
      '</div>';
  }
  // Dekoracje: obraz (wariant / własne zdjęcie / ramka / passe-partout), zasłony (kolor), lampa (włącznik światła)
  let decorHtml = '';
  if (el.type === 'appliance' && el.appliance === 'painting') {
    const curStyle = el.image ? 'custom' : (PAINTING_STYLES.indexOf(el.art) >= 0 ? el.art : 'abstract');
    const curFrame = PAINTING_FRAMES.indexOf(el.frame) >= 0 ? el.frame : 'wood';
    const hangMid = Math.round((Number(el.transform.y) || 0) + (Number(el.height) || 0) / 2);
    const styleOpts = PAINTING_STYLES.map((s) => '<option value="' + s + '"' + (curStyle === s ? ' selected' : '') + '>' + t('art.' + s) + '</option>').join('') + (el.image ? '<option value="custom"' + (curStyle === 'custom' ? ' selected' : '') + '>' + t('art.custom') + '</option>' : '');
    const frameOpts = PAINTING_FRAMES.map((f) => '<option value="' + f + '"' + (curFrame === f ? ' selected' : '') + '>' + t('frame.' + f) + '</option>').join('');
    decorHtml = '<div class="props-field"><label>' + t('p.paintingStyle') + '</label><select id="p-art">' + styleOpts + '</select></div>' +
      '<div class="props-field"><label>' + t('p.frame') + '</label><select id="p-frame">' + frameOpts + '</select></div>' +
      '<div class="props-field"><label><input type="checkbox" id="p-matte"' + (el.matte !== false ? ' checked' : '') + '> ' + t('p.matte') + '</label></div>' +
      '<div class="props-field"><label>' + t('p.paintHeight') + '</label><input type="number" id="p-paint-height" step="10" value="' + hangMid + '"></div>' +
      '<div class="props-field"><button type="button" id="btn-paint-hang" class="wide">' + t('p.paintHang') + '</button></div>' +
      '<div class="props-field"><button type="button" id="btn-art-upload" class="wide">🖼️ ' + t('p.changeImage') + '</button>' +
      (el.image ? '<button type="button" id="btn-art-clear" class="wide">🗑 ' + t('p.removeImage') + '</button>' : '') +
      '<input type="file" id="p-art-file" accept="image/jpeg,image/png,image/webp" class="hidden"></div>' +
      (el.image ? '<div class="hint" style="margin:2px 0 6px">' + t('p.imageInfo') + '</div>' : '');
  } else if (el.type === 'appliance' && el.appliance === 'curtains') {
    const curCol = CURTAIN_COLORS[el.color] != null ? el.color : 'linen';
    const colOpts = Object.keys(CURTAIN_COLORS).map((c) => '<option value="' + c + '"' + (curCol === c ? ' selected' : '') + '>' + t('col.' + c) + '</option>').join('');
    decorHtml = '<div class="props-field"><label>' + t('p.curtainColor') + '</label><select id="p-curtain-color">' + colOpts + '</select></div>' +
      '<div class="props-field"><button type="button" id="btn-curtain-toggle" class="wide">' + (el.curtainOpen ? '↔ ' + t('p.curtainClose') : '↔ ' + t('p.curtainOpen')) + '</button></div>';
  } else if (el.type === 'appliance' && el.appliance === 'sink') {
    // Biblioteka zlewów: typ (1-/1,5-/2-komorowy, z ociekaczem, podblatowy, ceramiczny) + kolor/ociekacz
    const curSink = normalizeSinkType(el.sinkType);
    const sinkOpts = SINK_TYPES.map((st) => '<option value="' + st.id + '"' + (curSink === st.id ? ' selected' : '') + '>' + t(st.labelKey) + '</option>').join('');
    decorHtml = '<div class="props-field"><label>' + t('p.sinkType') + '</label><select id="p-sink-type">' + sinkOpts + '</select></div>';
    if (curSink === 'ceramic') {
      const curCol = normalizeSinkColor(el.sinkColor);
      decorHtml += '<div class="props-field"><label>' + t('p.sinkColor') + '</label><select id="p-sink-color">' + Object.keys(SINK_COLORS).map((c) => '<option value="' + c + '"' + (curCol === c ? ' selected' : '') + '>' + t('sink.color.' + c) + '</option>').join('') + '</select></div>';
    }
    if (curSink === 'drainer') {
      const curSide = normalizeSinkDrainSide(el.sinkDrainSide);
      decorHtml += '<div class="props-field"><label>' + t('p.sinkDrainSide') + '</label><select id="p-sink-drain-side">' + ['right', 'left'].map((sd) => '<option value="' + sd + '"' + (curSide === sd ? ' selected' : '') + '>' + t('sink.side.' + sd) + '</option>').join('') + '</select></div>';
    }
  } else if (el.type === 'appliance' && el.appliance === 'faucet') {
    // Baterie (S133): typ z katalogu (stojące albo ścienne) + kolor (chrom / czarny mat / mosiądz / stal).
    const curFaucet = faucetTypeById(el.faucetType);
    const mount = el.faucetMount === 'wall' || curFaucet.mount === 'wall' ? 'wall' : 'deck';
    const typeOpts = faucetTypesForMount(mount).map((ft) => '<option value="' + ft.id + '"' + (curFaucet.id === ft.id ? ' selected' : '') + '>' + t(ft.labelKey) + '</option>').join('');
    const curFaucetColor = normalizeFaucetColor(el.faucetColor);
    const colorOpts = Object.keys(FAUCET_COLORS).map((c) => '<option value="' + c + '"' + (curFaucetColor === c ? ' selected' : '') + '>' + t(FAUCET_COLORS[c].labelKey) + '</option>').join('');
    decorHtml = '<div class="props-field"><label>' + t('p.faucetType') + '</label><select id="p-faucet-type">' + typeOpts + '</select></div>' +
      '<div class="props-field"><label>' + t('p.faucetColor') + '</label><select id="p-faucet-color">' + colorOpts + '</select></div>' +
      (mount === 'wall' ? '<div class="hint">' + t('p.faucetWallHint') + '</div>' : '');
  }
  if (isLampElement(el)) {
    decorHtml += '<div class="props-field"><button type="button" id="btn-lamp-toggle" class="wide">' + (el.lightOn === false ? '💡 ' + t('p.lampOn') : '🌙 ' + t('p.lampOff')) + '</button></div>';
  }
  let handleHtml = '';
  if (el.type === 'drawer' || (el.type === 'door' && el.doorType !== 'sliding')) {
    const curH = el.handle === false ? 'none' : (el.handleModel || 'bar-128-black');
    handleHtml = '<div class="props-field"><label>' + t('p.handleType') + '</label><select id="p-handlemodel">' + HANDLES.map((h) => '<option value="' + h.id + '"' + (curH === h.id ? ' selected' : '') + '>' + handleLabel(h) + '</option>').join('') + '</select></div>';
  }

  const scopeHint = el.groupId ? ('<div class="hint" style="margin:0 0 6px;border-left:3px solid var(--accent);padding-left:6px">' + t('p.scopeLabel') + ': <b>' + (store.pickedGroup ? t('p.scope.group') : t('p.scope.element')) + '</b> <span style="opacity:.6">' + t('p.scope.hint') + '</span></div>') : '';
  const kGrpBtn = el.groupId ? store.getGroup(el.groupId) : null;
  const kitchenEditBtn = (kGrpBtn && kGrpBtn.kitchenRun) ? '<button id="btn-edit-kitchen" class="wide" style="width:100%;margin:0 0 8px">🍳 ' + t('btn.kitchenResume') + '</button>' : '';
  const wardrobeEditBtn = (kGrpBtn && kGrpBtn.assembly && kGrpBtn.assembly.kind === 'szafa-przesuwna') ? '<button id="btn-edit-wardrobe-2d" class="wide" style="width:100%;margin:0 0 8px">👔 ' + t('btn.wardrobeEdit') + '</button>' : '';
  const cabinetEditBtn = (kGrpBtn && kGrpBtn.assembly && kGrpBtn.assembly.kind === 'mebel-generyczny') ? '<button id="btn-edit-cabinet" class="wide" style="width:100%;margin:0 0 8px">🗄️ ' + t('btn.cabinetEdit') + '</button>' : '';
  const elGrp = el.groupId ? store.getGroup(el.groupId) : null;
  const panelCutHtml = (el.type === 'panel' && !(elGrp && elGrp.assembly))
    ? cutoutsEditorHtml('p-cutouts', panelCutouts(el), el.width || 0, el.height || 0, cutBlanks['p-cutouts'] != null ? cutBlanks['p-cutouts'] : ((el.cutout || (el.cutouts && el.cutouts.length)) ? 0 : 1))
    : '';
  const scopeIds = groupScope ? store.state.elements.filter((x) => x.groupId === el.groupId).map((x) => x.id) : [el.id];
  const selSummary = summaryHtml(scopeIds);
  const showAdv = profiles.currentProfile().advanced !== false;
  wrap.innerHTML =
    '<div class="props-title"><span>' + store.escapeHtml(el.name) + '</span><span style="display:flex;gap:4px;align-items:center"><button id="btn-style-copy" title="Kopiuj materiał i wykończenie">' + t('p.styleCopy') + '</button><button id="btn-style-paste" title="Zastosuj skopiowany styl">' + t('p.stylePaste') + '</button><button id="btn-del">' + t('p.delete') + '</button></span></div>' +
    selSummary +
    scopeHint +
    kitchenEditBtn +
    wardrobeEditBtn +
    cabinetEditBtn +
    assemblyHtml +
    groupHtml +
    '<details class="asm-details" id="elem-params-details"' + (elemParamsOpen ? ' open' : '') + '><summary>' + t('p.elementParams') + '</summary><div style="padding:2px">' +
    '<div class="props-field"><label>' + t('p.name') + '</label><input type="text" id="p-name"></div>' +
    dims +
    panelCutHtml +
    '<div class="props-field"><label>' + t('p.material') + '</label><select id="p-mat">' + matOptions + '</select><button type="button" id="p-mat-pick" class="mat-pick-btn" data-mat-pick="p-mat">❤ ' + t('mp.pick') + '</button></div>' +
    coverHtml +
    decorHtml +
    handleHtml +
    '</div></details>' +
    '<details class="asm-details' + (showAdv ? '' : ' profile-hidden') + '" id="adv-params-details"' + (advParamsOpen ? ' open' : '') + '><summary>' + t('p.advanced') + '</summary><div style="padding:2px">' +
    posHtml + rotHtml + grainHtml + ebHtml + hingeHtml + doorOpenHtml +
    '</div></details>';

  $('p-name').value = el.name;
  if ($('p-w')) { $('p-w').value = el.width; $('p-h').value = el.height; }
  if (el.type === 'panel' || el.type === 'door') { $('p-t').value = el.thickness; }
  else if (el.type === 'drawer') { $('p-t').value = el.depth; $('p-ft').value = el.frontThickness; $('p-bt').value = el.boardThickness || 18; }
  else if (el.type === 'frame') { $('p-t').value = el.depth; $('p-th').value = el.thickness; }
  if (el.type === 'door' && el.doorType !== 'sliding') { $('p-hinges').value = el.hingeCount; }
  if ($('p-handlemodel')) $('p-handlemodel').value = el.handle === false ? 'none' : (el.handleModel || 'bar-128-black');
  if (el.type === 'panel' || el.type === 'door') {
    $('eb-top').checked = el.edgeBanding.top;
    $('eb-bottom').checked = el.edgeBanding.bottom;
    $('eb-left').checked = el.edgeBanding.left;
    $('eb-right').checked = el.edgeBanding.right;
  }
  const anch = elementAnchor(el.id);
  $('p-x').value = anch ? store.round(anch.corner.x, 1) : el.transform.x;
  $('p-y').value = anch ? store.round(anch.corner.y, 1) : el.transform.y;
  $('p-z').value = anch ? store.round(anch.corner.z, 1) : el.transform.z;

  $('btn-del').onclick = () => store.hooks.deleteSelected();
  const styleCopyBtn = $('btn-style-copy'), stylePasteBtn = $('btn-style-paste');
  if (styleCopyBtn) styleCopyBtn.onclick = () => {
    const isSolid = (x) => ['panel', 'door', 'drawer', 'frame'].indexOf(x.type) >= 0;
    const src = isSolid(el) ? el : (groupScope ? store.state.elements.find((x) => x.groupId === el.groupId && isSolid(x)) : null);
    if (!src) return;
    copiedStyle = { materialId: src.materialId, grain: src.grain || 0, frontGrain: src.type === 'drawer' ? store.drawerFrontGrain(src) : null, edgeBanding: src.edgeBanding ? Object.assign({}, src.edgeBanding) : null, handleModel: src.handleModel || null, hingeModel: src.hingeModel || null, runner: src.runner || null, connector: src.connector || null };
    styleCopyBtn.textContent = '✓';
    setTimeout(() => { const b = $('btn-style-copy'); if (b) b.textContent = t('p.styleCopy'); }, 900);
  };
  if (stylePasteBtn) stylePasteBtn.onclick = () => {
    if (!copiedStyle) return;
    const ids = (el.groupId && groupScope) ? store.state.elements.filter((x) => x.groupId === el.groupId).map((x) => x.id) : [el.id];
    const set = new Set(ids);
    store.pushUndo('Styl');
    store.state.elements.forEach((x) => {
      if (!set.has(x.id)) return;
      if (['panel', 'door', 'drawer', 'frame'].indexOf(x.type) < 0) return;
      if (copiedStyle.materialId && store.materialDef(copiedStyle.materialId)) x.materialId = copiedStyle.materialId;
      if (copiedStyle.grain != null) x.grain = copiedStyle.grain;
      if (copiedStyle.frontGrain != null && x.type === 'drawer') x.frontGrain = copiedStyle.frontGrain;
      if (copiedStyle.edgeBanding && x.edgeBanding) x.edgeBanding = Object.assign({}, copiedStyle.edgeBanding);
      if (copiedStyle.handleModel && (x.type === 'door' || x.type === 'drawer')) x.handleModel = copiedStyle.handleModel;
      if (copiedStyle.hingeModel && x.type === 'door') x.hingeModel = copiedStyle.hingeModel;
      if (copiedStyle.runner && x.type === 'drawer') x.runner = copiedStyle.runner;
      if (copiedStyle.connector && x.type === 'drawer') x.connector = copiedStyle.connector;
    });
    store.hooks.afterStateChange();
  };
  const epd = $('elem-params-details');
  if (epd) epd.addEventListener('toggle', () => { elemParamsOpen = epd.open; });
  const advd = $('adv-params-details');
  if (advd) advd.addEventListener('toggle', () => { advParamsOpen = advd.open; });
  const asmDetails = $('asm-params-details');
  if (asmDetails) asmDetails.addEventListener('toggle', () => { assemblyOpen = asmDetails.open; });
  $('p-name').oninput = (e) => { el.name = e.target.value; $('props').querySelector('.props-title span').textContent = el.name; };
  const resizeAnchored = (field) => (e) => {
    const a = elementAnchor(el.id);
    const corner = a ? a.corner : null;
    el[field] = Number(e.target.value) || 0;
    buildScene();
    if (corner) {
      const a2 = elementAnchor(el.id);
      if (a2) { el.transform.x = corner.x + a2.offset.x; el.transform.y = corner.y + a2.offset.y; el.transform.z = corner.z + a2.offset.z; buildScene(); }
    }
  };
  if ($('p-w')) { $('p-w').oninput = resizeAnchored('width'); }
  if ($('p-h')) {
    const resizeH = resizeAnchored('height');
    $('p-h').oninput = (e) => {
      resizeH(e);
      if (el.type === 'door' && el.doorType !== 'sliding' && el.doorType !== 'pullout' && (el.hingeCount || 0) > 0) {
        const need = hingeCountForHeight(el.height || 0);
        if (el.hingeCount !== need) { el.hingeCount = need; const hi = $('p-hinges'); if (hi) hi.value = need; const hh = $('p-hinges-hint'); if (hh) { hh.innerHTML = t('p.hingesHint') + ': <b>' + need + '</b> (' + Math.round(el.height || 0) + ' mm) <button id="p-hinges-auto" type="button">' + t('p.hingesAuto') + ' (' + need + ')</button>'; const ab = $('p-hinges-auto'); if (ab) ab.onclick = () => { el.hingeCount = hingeCountForHeight(el.height || 0); buildScene(); refreshProps(); }; } }
      }
    };
  }
  if (el.type === 'panel' || el.type === 'door') { $('p-t').oninput = resizeAnchored('thickness'); }
  else if (el.type === 'drawer') {
    $('p-t').oninput = resizeAnchored('depth');
    $('p-ft').oninput = resizeAnchored('frontThickness');
    $('p-bt').onchange = (e) => { el.boardThickness = Number(e.target.value) || 18; buildScene(); };
    if ($('p-conn')) $('p-conn').onchange = (e) => { el.connector = e.target.value; buildScene(); };
    if ($('p-runner')) $('p-runner').onchange = (e) => { const sys = drawerSystemFor({ runner: e.target.value }); el.runner = sys.id; el.bottomThickness = sys.bottomThickness; if (el.dimsV === 2) { const maxD = Math.max(50, (el.depth || 500) + 0); } buildScene(); refreshProps(); };
    if ($('p-rlen')) $('p-rlen').onchange = (e) => { const L = Number(e.target.value) || 500; el.runnerLength = L; el.depth = L; buildScene(); refreshProps(); };
  } else if (el.type === 'frame') {
    $('p-t').oninput = resizeAnchored('depth');
    $('p-th').oninput = resizeAnchored('thickness');
  }
  $('p-mat').onchange = (e) => {
    const ids = (store.multiSelect && store.multiSelect.length > 1) ? store.multiSelect : [el.id];
    ids.forEach((id) => {
      const target = store.getEl(id);
      if (!target) return;
      target.materialId = e.target.value;
    });
    refreshProps();
    buildScene();
  };
  if (isWood && (el.type === 'panel' || el.type === 'door')) { $('p-grain').onchange = (e) => { el.grain = Number(e.target.value); buildScene(); }; }
  else if (isWood && el.type === 'drawer') { $('p-grain').onchange = (e) => { el.frontGrain = Number(e.target.value) === 90 ? 90 : 0; buildScene(); }; }
  if (el.type === 'door' && el.doorType !== 'sliding' && el.doorType !== 'pullout') {
    $('p-hinges').oninput = (e) => { el.hingeCount = Math.max(0, Number(e.target.value) || 0); buildScene(); };
    if ($('p-hinges-auto')) $('p-hinges-auto').onclick = () => { el.hingeCount = hingeCountForHeight(el.height || 0); buildScene(); refreshProps(); };
    $('p-hside').onchange = (e) => { el.hingeSide = e.target.value; buildScene(); };
    $('p-hmodel').onchange = (e) => { el.hingeModel = e.target.value; refreshProps(); };
    $('p-htype').onchange = (e) => { el.hingeType = e.target.value; buildScene(); };
    if ($('p-doortype')) $('p-doortype').onchange = (e) => { if (e.target.value === 'flap') { el.doorType = 'flap'; if ((el.hingeCount || 0) < 2) el.hingeCount = Math.max(2, hingeCountForHeight(el.height || 0)); } else { delete el.doorType; } buildScene(); refreshProps(); };
    $('p-handle').onchange = (e) => { el.handle = e.target.checked; buildScene(); };
  }
  if ($('p-handlemodel')) $('p-handlemodel').onchange = (e) => { el.handleModel = e.target.value; el.handle = e.target.value !== 'none'; buildScene(); refreshProps(); };
  if (el.type === 'panel' || el.type === 'door') {
    const eb = el.edgeBanding;
    $('eb-top').onchange = (e) => { eb.top = e.target.checked; buildScene(); };
    $('eb-bottom').onchange = (e) => { eb.bottom = e.target.checked; buildScene(); };
    $('eb-left').onchange = (e) => { eb.left = e.target.checked; buildScene(); };
    $('eb-right').onchange = (e) => { eb.right = e.target.checked; buildScene(); };
  }
  if (el.groupId) {
    const grpId = el.groupId;
    const bek = $('btn-edit-kitchen');
    if (bek) bek.onclick = () => { if (store.hooks && store.hooks.openKitchen) store.hooks.openKitchen(); };
    const bwe = $('btn-edit-wardrobe-2d');
    if (bwe) bwe.onclick = () => { if (store.hooks && store.hooks.openWardrobeGroup) store.hooks.openWardrobeGroup(grpId); };
    const bce = $('btn-edit-cabinet');
    if (bce) bce.onclick = () => { if (store.hooks && store.hooks.openCabinetGroup) store.hooks.openCabinetGroup(grpId); };
    wrap.querySelectorAll('.member-btn').forEach((b) => { b.onclick = () => { store.setPickedGroup(false); setSelected(b.dataset.mid); }; });
    const ug = $('btn-ungroup');
    if (ug) ug.onclick = () => store.hooks.ungroup(grpId);
    const grp = store.getGroup(el.groupId);
    if (grp && grp.assembly) {
      const applyParams = () => {
        const prevP = grp.assembly.params || {};
        const newW = Number($('as-width').value) || 0;
        const cutXField = $('as-cutx');
        let cutXval = cutXField ? Number(cutXField.value) : prevP.cutX;
        if (cutXField && grp.assembly.kind === 'blat' && (prevP.cutX === null || prevP.cutX === undefined || prevP.cutX === '')) cutXval = newW / 2;
        const slopedOn = $('as-sloped') ? $('as-sloped').checked : !!prevP.slopedTop;
        let slopedTopNew = null;
        if (slopedOn) {
          const slLowPrev = prevP.slopedTop && Number(prevP.slopedTop.low) > 0 ? Number(prevP.slopedTop.low) : 1500;
          const slHighPrev = prevP.slopedTop && Number(prevP.slopedTop.high) > 0 ? Number(prevP.slopedTop.high) : (Number(prevP.height) || 2200);
          const slLowV = Math.max(100, Number($('as-slopelow') ? $('as-slopelow').value : slLowPrev) || slLowPrev);
          const slHighV = Math.max(slLowV + 50, Number($('as-slopehigh') ? $('as-slopehigh').value : slHighPrev) || slHighPrev);
          const slCutPrev = prevP.slopedTop && Number(prevP.slopedTop.cutDoors) > 0 ? 1 : 0;
          const slCutV = $('as-slopedcut') ? (Number($('as-slopedcut').value) || 0) : slCutPrev;
          const slStartPrev = prevP.slopedTop ? Math.max(0, Number(prevP.slopedTop.start || prevP.slopedTop.slopeStart) || 0) : 0;
          const slStartV = $('as-slopestart') ? Math.max(0, Number($('as-slopestart').value) || 0) : slStartPrev;
          const slRunPrev = prevP.slopedTop && Number(prevP.slopedTop.slopeRun) > 0 ? Number(prevP.slopedTop.slopeRun) : 0;
          const slRunV = $('as-slopelen') ? Math.max(0, Number($('as-slopelen').value) || 0) : slRunPrev;
          slopedTopNew = Object.assign({}, prevP.slopedTop || {}, { low: slLowV, high: slHighV, side: $('as-slopeside') ? $('as-slopeside').value : ((prevP.slopedTop && prevP.slopedTop.side) || 'left'), cutDoors: slCutV, start: slStartV, slopeRun: slRunV });
          if (el.groupId) lastSlopedByGroup[el.groupId] = { low: slLowV, high: slHighV, side: slopedTopNew.side, cutDoors: slCutV, start: slStartV, slopeRun: slRunV };
        }
        templates.updateAssemblyParams(el.groupId, {
          width: newW,
          height: grp.assembly.kind === 'szafka-pod-skos' ? Math.max($('as-sk-low') ? Math.max(500, Number($('as-sk-low').value) || 1400) : (prevP.heightLow || 1400), $('as-sk-high') ? Math.max(500, Number($('as-sk-high').value) || 2200) : (prevP.heightHigh || 2200)) : (slopedOn ? Math.max(slopedTopNew.low, slopedTopNew.high) : (Number($('as-height').value) || 0)),
          slopedTop: slopedTopNew,
          builtIn: $('as-builtin') ? $('as-builtin').checked : (prevP.builtIn !== false),
          depth: Number($('as-depth').value) || 0,
          thickness: Number($('as-thickness').value) || 18,
          shelfCount: $('as-shelfcount') ? Math.max(0, Number($('as-shelfcount').value) || 0) : ($('as-g-shelves') ? Math.max(0, Math.min(10, Number($('as-g-shelves').value) || 0)) : ($('as-sk-shelves') ? Math.max(0, Math.min(10, Number($('as-sk-shelves').value) || 0)) : grp.assembly.params.shelfCount)),
          system32: $('as-system32') ? $('as-system32').checked : (grp.assembly.params.system32 !== false),
          drawers: $('as-drawers') ? Math.max(0, Number($('as-drawers').value) || 0) : ($('as-bed-drawers') ? (Number($('as-bed-drawers').value) || 0) : grp.assembly.params.drawers),
          drawersBottom: $('as-drawerspos') ? $('as-drawerspos').value === 'bottom' : !!grp.assembly.params.drawersBottom,
          drawerThickness: $('as-drawerthickness') ? Number($('as-drawerthickness').value) : (grp.assembly.params.drawerThickness || 18),
          runner: $('as-runner') ? $('as-runner').value : grp.assembly.params.runner,
          drawerConnector: $('as-drawerconn') ? $('as-drawerconn').value : grp.assembly.params.drawerConnector,
          slideSystem: $('as-slidesys') ? $('as-slidesys').value : grp.assembly.params.slideSystem,
          hangers: $('as-hangers') ? Math.max(0, Math.min(12, Number($('as-hangers').value) || 0)) : ($('as-g-hangers') ? Math.max(0, Math.min(10, Number($('as-g-hangers').value) || 0)) : grp.assembly.params.hangers),
          handleModel: $('as-handlemodel') ? $('as-handlemodel').value : grp.assembly.params.handleModel,
          doors: $('as-doors') ? Number($('as-doors').value) : ($('as-g-doors') ? ($('as-g-doors').checked ? 2 : 0) : ($('as-sk-doors') ? Number($('as-sk-doors').value) : grp.assembly.params.doors)),
          connectionTop: $('as-connection-top') ? $('as-connection-top').value : grp.assembly.params.connectionTop,
          connectionBottom: $('as-connection-bottom') ? $('as-connection-bottom').value : grp.assembly.params.connectionBottom,
          connectionRail: $('as-connection-rail') ? $('as-connection-rail').value : grp.assembly.params.connectionRail,
          connectionVariant: $('as-connvariant') ? $('as-connvariant').value : grp.assembly.params.connectionVariant,
          topOverlap: $('as-topoverlap') ? $('as-topoverlap').value : grp.assembly.params.topOverlap,
          backType: $('as-backtype') ? $('as-backtype').value : grp.assembly.params.backType,
          backMount: $('as-backmount') ? $('as-backmount').value : grp.assembly.params.backMount,
          materialId: $('as-material').value,
          doorMount: $('as-doormount') ? $('as-doormount').value : grp.assembly.params.doorMount,
          doorOpenDir: $('as-dooropen') ? $('as-dooropen').value : grp.assembly.params.doorOpenDir,
          hangingRail: $('as-hangingrail') ? $('as-hangingrail').checked : ($('as-sk-rail') ? $('as-sk-rail').checked : grp.assembly.params.hangingRail),
          interiorDrawers: $('as-interiordrawers') ? Math.max(0, Number($('as-interiordrawers').value) || 0) : grp.assembly.params.interiorDrawers,
          topLight: $('as-toplight') ? $('as-toplight').checked : grp.assembly.params.topLight,
          underLight: $('as-underlight') ? $('as-underlight').checked : (grp.assembly.params.underLight !== false),
        trackShelf: $('as-trackshelf') ? $('as-trackshelf').checked : (grp.assembly.params.trackShelf !== false),
        mirrorLeaf: $('as-mirrorleaf') ? Math.max(0, Math.min(4, Number($('as-mirrorleaf').value) || 0)) : (Number(grp.assembly.params.mirrorLeaf) || 0),
          legsOn: $('as-legson') ? $('as-legson').checked : (grp.assembly.params.legsOn !== false),
          legs: $('as-legs') ? (KITCHEN_LEG_KINDS.indexOf(grp.assembly.kind) >= 0 ? Math.max(80, Math.min(150, Number($('as-legs').value) || 100)) : Math.max(0, Math.min(400, Number($('as-legs').value) || 0))) : ($('as-bed-legs') ? Math.max(0, Math.min(200, Number($('as-bed-legs').value) || 0)) : ($('as-sk-legs') ? Math.max(0, Math.min(300, Number($('as-sk-legs').value) || 0)) : grp.assembly.params.legs)),
          recess: $('as-recess') ? Math.max(0, Math.min(300, Number($('as-recess').value) || 0)) : grp.assembly.params.recess,
          cutType: $('as-cuttype') ? $('as-cuttype').value : grp.assembly.params.cutType,
          cutW: $('as-cutw') ? Math.max(20, Number($('as-cutw').value) || 0) : grp.assembly.params.cutW,
          cutD: $('as-cutd') ? Math.max(20, Number($('as-cutd').value) || 0) : grp.assembly.params.cutD,
          cutR: $('as-cutr') ? Math.max(0, Number($('as-cutr').value) || 0) : grp.assembly.params.cutR,
          cutX: cutXval,
          cutFront: $('as-cutfront') ? Math.max(0, Number($('as-cutfront').value) || 0) : grp.assembly.params.cutFront,
          fartuch: $('as-fartuch') ? $('as-fartuch').checked : !!grp.assembly.params.fartuch,
          fartuchH: $('as-fartuchh') ? Math.max(20, Number($('as-fartuchh').value) || 80) : grp.assembly.params.fartuchH,
          fartuchT: $('as-fartucht') ? Math.max(8, Number($('as-fartucht').value) || 18) : grp.assembly.params.fartuchT,
          armA: $('as-armA') ? Math.max(300, Number($('as-armA').value) || 0) : grp.assembly.params.armA,
          armB: $('as-armB') ? Math.max(300, Number($('as-armB').value) || 0) : grp.assembly.params.armB,
          hood: $('as-hood') ? $('as-hood').checked : (grp.assembly.params.hood !== false),
          nicheHeight: $('as-nicheh') ? Math.max(1000, Number($('as-nicheh').value) || 1780) : grp.assembly.params.nicheHeight,
          nicheBottom: $('as-nicheb') ? Math.max(0, Math.min(300, Number($('as-nicheb').value) || 0)) : grp.assembly.params.nicheBottom,
          headboardHeight: $('as-bed-headboard') ? Math.max(400, Number($('as-bed-headboard').value) || 900) : grp.assembly.params.headboardHeight,
          liftUp: $('as-bed-lift') ? $('as-bed-lift').checked : (grp.assembly.params.liftUp !== false),
          shelf: $('as-tv-shelf') ? $('as-tv-shelf').checked : (grp.assembly.params.shelf !== false),
          led: $('as-tv-led') ? $('as-tv-led').checked : (grp.assembly.params.led !== false),
          wallMount: $('as-tv-mount') ? $('as-tv-mount').checked : (grp.assembly.params.wallMount !== false),
          sections: $('as-g-sections') ? Math.max(2, Math.min(5, Number($('as-g-sections').value) || 3)) : grp.assembly.params.sections,
          drawerCount: $('as-g-drawers') ? Math.max(1, Math.min(8, Number($('as-g-drawers').value) || 3)) : grp.assembly.params.drawerCount,
          doubleRail: $('as-g-doublerail') ? $('as-g-doublerail').checked : (grp.assembly.params.doubleRail !== false),
          mirror: $('as-g-mirror') ? $('as-g-mirror').checked : !!grp.assembly.params.mirror,
          heightLow: $('as-sk-low') ? Math.max(500, Number($('as-sk-low').value) || 1400) : grp.assembly.params.heightLow,
          heightHigh: $('as-sk-high') ? Math.max(500, Number($('as-sk-high').value) || 2200) : grp.assembly.params.heightHigh,
          slopeSide: $('as-sk-side') ? $('as-sk-side').value : (grp.assembly.params.slopeSide || 'left')
        });
      };
      $('as-width').onchange = applyParams;
      $('as-height').onchange = applyParams;
      $('as-depth').onchange = applyParams;
      $('as-thickness').onchange = applyParams;
      $('as-material').onchange = applyParams;
      if ($('as-shelfcount')) $('as-shelfcount').onchange = applyParams;
      if ($('as-system32')) $('as-system32').onchange = applyParams;
      if ($('as-drawers')) $('as-drawers').onchange = applyParams;
      if ($('as-drawerspos')) $('as-drawerspos').onchange = applyParams;
      if ($('as-drawerthickness')) $('as-drawerthickness').onchange = applyParams;
      if ($('as-runner')) $('as-runner').onchange = applyParams;
      if ($('as-drawerconn')) $('as-drawerconn').onchange = applyParams;
      if ($('as-slidesys')) $('as-slidesys').onchange = applyParams;
      if ($('as-mirrorleaf')) $('as-mirrorleaf').onchange = applyParams;
      if ($('as-hangers')) $('as-hangers').onchange = applyParams;
      if ($('as-handlemodel')) $('as-handlemodel').onchange = applyParams;
      if ($('as-connection-top')) $('as-connection-top').onchange = applyParams;
      if ($('as-connection-bottom')) $('as-connection-bottom').onchange = applyParams;
      if ($('as-connection-rail')) $('as-connection-rail').onchange = applyParams;
      if ($('as-topoverlap')) $('as-topoverlap').onchange = applyParams;
      if ($('as-backtype')) $('as-backtype').onchange = applyParams;
      if ($('as-backmount')) $('as-backmount').onchange = applyParams;
      if ($('as-doors')) $('as-doors').onchange = applyParams;
      if ($('as-doormount')) $('as-doormount').onchange = applyParams;
      if ($('as-dooropen')) $('as-dooropen').onchange = applyParams;
      if ($('as-hangingrail')) $('as-hangingrail').onchange = applyParams;
      if ($('as-interiordrawers')) $('as-interiordrawers').onchange = applyParams;
      if ($('as-toplight')) $('as-toplight').onchange = applyParams;
      if ($('as-underlight')) $('as-underlight').onchange = applyParams;
    if ($('as-trackshelf')) $('as-trackshelf').onchange = applyParams;
      if ($('as-sloped')) $('as-sloped').onchange = applyParams;
      if ($('as-slopelow')) $('as-slopelow').onchange = applyParams;
      if ($('as-slopehigh')) $('as-slopehigh').onchange = applyParams;
      if ($('as-slopestart')) $('as-slopestart').onchange = applyParams;
      if ($('as-slopelen')) $('as-slopelen').onchange = applyParams;
      if ($('as-slopeside')) $('as-slopeside').onchange = applyParams;
      if ($('as-slopedcut')) $('as-slopedcut').onchange = applyParams;
      if ($('as-builtin')) $('as-builtin').onchange = applyParams;
      if ($('as-legs')) $('as-legs').onchange = applyParams;
      if ($('as-legson')) $('as-legson').onchange = applyParams;
      if ($('as-recess')) $('as-recess').onchange = applyParams;
      if ($('as-cutouts')) bindCutoutsEditor($('as-cutouts'), (cuts) => {
        delete cutBlanks['as-cutouts'];
        templates.updateAssemblyParams(el.groupId, { cutouts: cuts, cutType: 'none', cutW: null, cutD: null, cutR: null, cutX: null, cutFront: null });
      });
      ['as-fartuchh', 'as-fartucht'].forEach((id) => { if ($(id)) $(id).onchange = applyParams; });
      if ($('as-fartuch')) $('as-fartuch').onchange = applyParams;
      ['as-armA', 'as-armB', 'as-hood', 'as-nicheh', 'as-nicheb', 'as-bed-headboard', 'as-bed-drawers', 'as-bed-lift', 'as-bed-legs', 'as-tv-shelf', 'as-tv-led', 'as-tv-mount', 'as-g-sections', 'as-g-shelves', 'as-g-drawers', 'as-g-doublerail', 'as-g-mirror', 'as-g-doors', 'as-g-hangers', 'as-sk-low', 'as-sk-high', 'as-sk-side', 'as-sk-doors', 'as-sk-legs', 'as-sk-shelves', 'as-sk-rail'].forEach((id) => { if ($(id)) $(id).onchange = applyParams; });
      const applyPos = () => {
        const nx = Number($('as-ox').value) || 0;
        const ny = Number($('as-oy').value) || 0;
        const nz = Number($('as-oz').value) || 0;
        const oo = grp.assembly.origin || { x: 0, y: 0, z: 0 };
        const dx = nx - oo.x, dy = ny - oo.y, dz = nz - oo.z;
        if (!dx && !dy && !dz) return;
        store.pushUndo();
        store.state.elements.filter((e) => e.groupId === el.groupId).forEach((e) => {
          e.transform.x += dx; e.transform.y += dy; e.transform.z += dz;
        });
        oo.x = nx; oo.y = ny; oo.z = nz;
        store.hooks.afterStateChange();
      };
      $('as-ox').onchange = applyPos;
      $('as-oy').onchange = applyPos;
      $('as-oz').onchange = applyPos;
      const rotAsm = $('btn-rot-asm');
      if (rotAsm) rotAsm.onclick = () => templates.rotateAssembly(el.groupId);
      const addShelfBtn = $('btn-add-shelf');
      if (addShelfBtn) addShelfBtn.onclick = () => templates.arrangementAdd(el.groupId, 'shelf');
      const addDrawerBtn = $('btn-add-drawer');
      if (addDrawerBtn) addDrawerBtn.onclick = () => templates.arrangementAdd(el.groupId, 'drawers');
      const addDoorBtn = $('btn-add-door');
      if (addDoorBtn) addDoorBtn.onclick = () => templates.arrangementAdd(el.groupId, 'door');
      const addDividerBtn = $('btn-add-divider');
      if (addDividerBtn) addDividerBtn.onclick = () => templates.arrangementAdd(el.groupId, 'divider');
      const detachAsm = $('btn-detach-asm');
      if (detachAsm) detachAsm.onclick = () => store.hooks.detachAssembly(el.groupId);
      const delAsm = $('btn-del-asm');
      if (delAsm) delAsm.onclick = () => store.hooks.deleteAssembly(el.groupId);
    }
  }
  if (el.type === 'door' || el.type === 'drawer') { $('btn-door-open').onclick = () => { el.open = el.open ? 0 : 1; refreshProps(); }; }
  if (isBlindCover) {
    const setCover = (v) => {
      el.open = Math.max(0, Math.min(1, Number(v) || 0));
      const pct = Math.round(el.open * 100);
      const val = $('p-cover-val'); if (val) val.textContent = pct + '%';
      const rng = $('p-cover-range'); if (rng && Number(rng.value) !== pct) rng.value = String(pct);
    };
    if ($('p-cover-range')) $('p-cover-range').oninput = (e) => setCover((Number(e.target.value) || 0) / 100);
    if ($('btn-cover-up')) $('btn-cover-up').onclick = () => setCover(1);
    if ($('btn-cover-down')) $('btn-cover-down').onclick = () => setCover(0);
  }
  if ($('p-art')) {
    $('p-art').onchange = (e) => {
      store.pushUndo('Obraz');
      const val = e.target.value;
      if (val === 'custom' && el.image) el.art = 'custom';
      else if (val !== 'custom') { el.art = val; el.image = null; }
      buildScene();
      refreshProps();
    };
    $('p-frame').onchange = (e) => { el.frame = e.target.value; buildScene(); };
    $('p-matte').onchange = (e) => { el.matte = !!e.target.checked; buildScene(); };
    $('btn-art-upload').onclick = () => { const f = $('p-art-file'); if (f) f.click(); };
    $('p-art-file').onchange = (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      fileToPaintingDataURL(file, (dataUrl, err, aspect) => {
        if (!dataUrl || err) return;
        store.pushUndo('Zdjęcie obrazu');
        el.image = dataUrl;
        el.art = 'custom';
        el.imageAspect = aspect || 0.8;
        buildScene();
        refreshProps();
        try { if (store.hooks.afterStateChange) store.hooks.afterStateChange(); } catch (err2) {}
      });
    };
    if ($('btn-art-clear')) $('btn-art-clear').onclick = () => { store.pushUndo('Usunięcie zdjęcia'); el.image = null; el.imageAspect = null; el.art = PAINTING_STYLES.indexOf(el.art) >= 0 ? el.art : 'abstract'; buildScene(); refreshProps(); };
  }
  if ($('p-paint-height')) {
    $('p-paint-height').oninput = (e) => {
      const cy = Math.max(0, Number(e.target.value) || 0);
      el.transform.y = store.round(cy - (Number(el.height) || 0) / 2, 1);
      el.hangCenterY = cy;
      buildScene();
    };
  }
  if ($('btn-paint-hang')) {
    $('btn-paint-hang').onclick = () => {
      store.pushUndo('Powieś obraz');
      const r = store.room || {};
      const mid = (Number(el.transform.y) || 0) + (Number(el.height) || 0) / 2;
      const centerY = mid > 1000 ? Math.max(1000, Math.min(2200, mid)) : 1500;
      const nw = nearestWallForPoint(r, Number(el.transform.x) || 0, Number(el.transform.z) || 0);
      // Wolne pole na ścianie: poza oknami/drzwiami i skosem; gdy brak miejsca — najbliższa inna ściana (S122).
      const slot = freeWallHangSlot(r, nw.wall, nw.along, { width: el.width, height: el.height, depth: el.depth, centerY, slope: store.slope || 0, slopeAngle: store.slopeAngle || 40 }, store.openings);
      const pose = paintingPoseOnWall(r, slot.wall, slot.along, { width: el.width, height: el.height, depth: el.depth, centerY });
      el.wallHung = pose.wall;
      el.hangCenterY = centerY;
      el.transform.x = pose.x; el.transform.y = pose.y; el.transform.z = pose.z;
      el.transform.rx = 0; el.transform.ry = pose.ry; el.transform.rz = 0;
      buildScene();
      refreshProps();
      try { if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange(); } catch (e) {}
    };
  }
  if ($('p-curtain-color')) {
    $('p-curtain-color').onchange = (e) => { el.color = e.target.value; buildScene(); };
  }
  if ($('p-sink-type')) {
    $('p-sink-type').onchange = (e) => {
      store.pushUndo('Typ zlewu');
      el.sinkType = normalizeSinkType(e.target.value);
      if (el.sinkType === 'ceramic' && !el.sinkColor) el.sinkColor = 'white';
      buildScene();
      refreshProps();
    };
  }
  if ($('p-sink-color')) {
    $('p-sink-color').onchange = (e) => { el.sinkColor = normalizeSinkColor(e.target.value); buildScene(); };
  }
  if ($('p-sink-drain-side')) {
    $('p-sink-drain-side').onchange = (e) => { el.sinkDrainSide = normalizeSinkDrainSide(e.target.value); buildScene(); };
  }
  if ($('p-faucet-type')) {
    $('p-faucet-type').onchange = (e) => {
      store.pushUndo('Typ baterii');
      const nt = faucetTypeById(e.target.value);
      el.faucetType = nt.id;
      el.faucetMount = nt.mount;
      el.width = nt.width; el.height = nt.height; el.depth = nt.depth;
      if (!el.faucetColor) el.faucetColor = nt.defaultColor;
      if (el.wallHung && nt.mount === 'wall') {
        // Zmiana typu na ścianie (bateria ↔ deszczownica): zachowaj dół montażu z katalogu.
        const bottom = nt.mountBottom != null ? nt.mountBottom : 1000;
        el.hangCenterY = bottom + nt.height / 2;
        el.transform.y = bottom;
      }
      buildScene();
      refreshProps();
    };
  }
  if ($('p-faucet-color')) {
    $('p-faucet-color').onchange = (e) => { store.pushUndo('Kolor baterii'); el.faucetColor = normalizeFaucetColor(e.target.value); buildScene(); };
  }
  if ($('btn-lamp-toggle')) {
    $('btn-lamp-toggle').onclick = () => { toggleLamp(el.id); };
  }
  if ($('btn-curtain-toggle')) {
    $('btn-curtain-toggle').onclick = () => { toggleCurtain(el.id); };
  }
  if ($('p-cutouts')) bindCutoutsEditor($('p-cutouts'), (cuts) => {
    delete cutBlanks['p-cutouts'];
    store.pushUndo('Wycięcia');
    setPanelCutouts(el, cuts);
    buildScene();
    refreshProps();
  });
  $('rot-x').onclick = () => rotateSelected('x');
  $('rot-y').onclick = () => rotateSelected('y');
  $('rot-z').onclick = () => rotateSelected('z');
  $('p-x').oninput = (e) => { const a = elementAnchor(el.id); el.transform.x = (Number(e.target.value) || 0) + (a ? a.offset.x : 0); buildScene(); };
  $('p-y').oninput = (e) => { const a = elementAnchor(el.id); const ny = (Number(e.target.value) || 0) + (a ? a.offset.y : 0); el.transform.y = ny; if (el.wallHung) el.hangCenterY = ny + (Number(el.height) || 0) / 2; buildScene(); };
  $('p-z').oninput = (e) => { const a = elementAnchor(el.id); el.transform.z = (Number(e.target.value) || 0) + (a ? a.offset.z : 0); buildScene(); };
}

function renderConnectionProps(wrap, el) {
  $('props-empty').classList.add('hidden');
  wrap.classList.remove('hidden');
  const typeOpts = [['confirmat', 'hw.confirmat'], ['eccentric', 'hw.eccentric'], ['through', 'hw.through']]
    .map(([v, k]) => '<option value="' + v + '"' + (el.type === v ? ' selected' : '') + '>' + t(k) + '</option>').join('');
  let variantHtml = '';
  if (el.type === 'eccentric') {
    const cur = eccentricVariant(el.variant).id;
    variantHtml = '<div class="props-field"><label>' + t('c.variant') + '</label><select id="c-variant">' +
      ECCENTRIC_VARIANTS.map((v) => '<option value="' + v.id + '"' + (cur === v.id ? ' selected' : '') + '>Ø' + v.camDia + ' × ' + v.boltLen + ' mm</option>').join('') +
      '</select></div>';
  } else if (el.type === 'through') {
    const cur = throughVariant(el.variant).id;
    variantHtml = '<div class="props-field"><label>' + t('c.variant') + '</label><select id="c-variant">' +
      THROUGH_VARIANTS.map((v) => '<option value="' + v.id + '"' + (cur === v.id ? ' selected' : '') + '>M' + v.boltDia + ' × ' + v.length + ' mm</option>').join('') +
      '</select></div>';
  }
  wrap.innerHTML =
    '<div class="props-title"><span>' + store.escapeHtml(el.name) + '</span><button id="btn-del">' + t('p.delete') + '</button></div>' +
    '<div class="props-field"><label>' + t('c.type') + '</label><select id="c-type">' + typeOpts + '</select></div>' +
    variantHtml +
    '<div class="props-field"><label>' + t('p.rotate') + '</label><div class="props-row"><button id="rot-x">↻ X</button><button id="rot-y">↻ Y</button><button id="rot-z">↻ Z</button></div></div>' +
    '<div class="props-field"><label>' + t('p.posX') + '</label><input type="number" id="p-x" step="1"></div>' +
    '<div class="props-field"><label>' + t('p.posY') + '</label><input type="number" id="p-y" step="1"></div>' +
    '<div class="props-field"><label>' + t('p.posZ') + '</label><input type="number" id="p-z" step="1"></div>' +
    '<div class="hint" style="margin-top:10px"><p>' + t('c.hint') + '</p></div>';
  $('p-x').value = el.transform.x;
  $('p-y').value = el.transform.y;
  $('p-z').value = el.transform.z;
  $('btn-del').onclick = () => store.hooks.deleteSelected();
  $('rot-x').onclick = () => rotateSelected('x');
  $('rot-y').onclick = () => rotateSelected('y');
  $('rot-z').onclick = () => rotateSelected('z');
  $('p-x').oninput = (e) => { el.transform.x = Number(e.target.value) || 0; buildScene(); };
  $('p-y').oninput = (e) => { el.transform.y = Number(e.target.value) || 0; buildScene(); };
  $('p-z').oninput = (e) => { el.transform.z = Number(e.target.value) || 0; buildScene(); };
  $('c-type').onchange = (e) => {
    const nt = normalizeConnType(e.target.value);
    store.pushUndo('Zmiana typu połączenia');
    el.type = nt;
    if (nt === 'eccentric') el.variant = (el.variant && ECCENTRIC_VARIANTS.some((v) => v.id === el.variant)) ? el.variant : DEFAULT_ECCENTRIC_VARIANT;
    else if (nt === 'through') el.variant = (el.variant && THROUGH_VARIANTS.some((v) => v.id === el.variant)) ? el.variant : DEFAULT_THROUGH_VARIANT;
    else delete el.variant;
    el.name = connectionName(nt, el.variant);
    buildScene();
    refreshProps();
  };
  if ($('c-variant')) $('c-variant').onchange = (e) => {
    store.pushUndo('Zmiana rozmiaru połączenia');
    el.variant = e.target.value;
    el.name = connectionName(el.type, el.variant);
    buildScene();
    refreshProps();
  };
}
