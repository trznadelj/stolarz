import * as store from './store.js';
import { buildScene, setSelected, elementAnchor } from './scene.js';
import { rotateSelected } from './interaction.js';
import * as templates from './templates.js';
import * as pricing from './pricing.js';
import { HINGE_TYPES } from './hinge.js';
import { DRAWER_SYSTEMS, drawerSystemFor, drawerDims } from './drawer-systems.js';
import { SLIDING_SYSTEMS } from './sliding-systems.js';
import { HANDLES } from './handles.js';
import { t, getLang } from './i18n.js';
import { pricingTotals } from './bom.js';

const $ = store.$;
const LEG_KINDS = ['szafka', 'komoda', 'komoda-d', 'komoda-mix', 'rtv', 'nocna']; // szablony z opcją nóżek
let elemParamsOpen = true;
let advParamsOpen = false;
let copiedStyle = null;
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

export function refreshProps() {
  const wrap = $('props');
  const empty = $('props-empty');
  if (!store.selectedId) { wrap.classList.add('hidden'); empty.classList.remove('hidden'); const has = store.state && store.state.elements && store.state.elements.length; empty.innerHTML = '<div>' + t('props.empty') + '</div>' + (has ? summaryHtml(null) : ''); return; }
  const el = store.getEl(store.selectedId);
  if (!el) { wrap.classList.add('hidden'); empty.classList.remove('hidden'); return; }
  if (el.type === 'confirmat' || el.type === 'eccentric') { renderConnectionProps(wrap, el); return; }
  empty.classList.add('hidden');
  wrap.classList.remove('hidden');

  const groupScope = !!(store.pickedGroup && el.groupId);
  const selKey = (el.groupId || 'none') + ':' + (groupScope ? 'g' : 'e');
  if (selKey !== lastSelectionKey) {
    lastSelectionKey = selKey;
    assemblyOpen = groupScope;
    elemParamsOpen = !groupScope;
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
    const rlenOpts = (dsys.lengths || [500]).map((L) => '<option value="' + L + '"' + (Math.abs(L - rlen) < 0.6 ? ' selected' : '') + '>' + L + ' mm</option>').join('');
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
  }

  let hingeHtml = '';
  if (el.type === 'door' && el.doorType !== 'sliding') {
    hingeHtml = '<div class="props-row"><div class="props-field"><label>' + t('p.hinges') + '</label><input type="number" id="p-hinges" min="0"></div><div class="props-field"><label>' + t('p.hside') + '</label><select id="p-hside"><option value="left"' + (el.hingeSide === 'right' ? '' : ' selected') + '>' + t('p.left') + '</option><option value="right"' + (el.hingeSide === 'right' ? ' selected' : '') + '>' + t('p.right') + '</option></select></div></div>' +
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
      const isPlain = ['lozko', 'stol', 'krzeslo', 'kwiatek', 'polka-wiszaca', 'lamele', 'szafka-przedpokoj'].indexOf(kind) >= 0;
      const isCabinet = !isDesk && !isSliding && !isWitryna && !isPlain;
      const hasShelf = isCabinet || isSliding || isWitryna;
      const hasDrawers = isCabinet || kind === 'biurko-sz';
      const hasDrawerTh = isCabinet;
      const hasOverlap = isCabinet || isSliding || isWitryna;
      const hasBack = isCabinet || isSliding || isWitryna || kind === 'biurko-sz';
      const hasDoors = (isCabinet && kind !== 'regal') || isSliding;
      const hasDoorMount = isCabinet && kind !== 'regal';
      const asmMatOptions = store.state.materials.map((m) => '<option value="' + m.id + '"' + ((p.materialId || store.state.materials[0].id) === m.id ? ' selected' : '') + '>' + store.escapeHtml(m.name) + ' (' + m.thickness + ' mm)</option>').join('');
      const connField = (sid, labelKey, val) => '<div class="props-field"><label>' + t(labelKey) + '</label><select id="as-connection-' + sid + '"><option value="confirmat"' + (val === 'eccentric' ? '' : ' selected') + '>' + t('hw.confirmat') + '</option><option value="eccentric"' + (val === 'eccentric' ? ' selected' : '') + '>' + t('hw.eccentric') + '</option></select></div>';
      assemblyHtml = '<details class="asm-details" id="asm-params-details"' + (assemblyOpen ? ' open' : '') + '><summary>' + t('p.assembly') + ': ' + store.escapeHtml(grp.name) + '</summary><div style="padding:6px;border:1px solid var(--accent);border-radius:6px">' +
        '<div class="props-field"><label>' + t('p.material') + '</label><select id="as-material">' + asmMatOptions + '</select></div>' +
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
        (LEG_KINDS.indexOf(kind) >= 0 ? '<div class="props-field"><label>' + t('a.legs') + '</label><input type="number" id="as-legs" value="' + (p.legs || 0) + '" min="0" max="400" step="10"></div>' : '') +
        '<div class="props-row"><div class="props-field"><label>' + t('p.posX') + '</label><input type="number" id="as-ox" value="' + o.x + '"></div><div class="props-field"><label>' + t('p.posY') + '</label><input type="number" id="as-oy" value="' + o.y + '"></div><div class="props-field"><label>' + t('p.posZ') + '</label><input type="number" id="as-oz" value="' + o.z + '"></div></div>' +
        (hasShelf ? '<div class="props-field"><label>' + t('a.shelves') + '</label><input type="number" id="as-shelfcount" value="' + (p.shelfCount || 0) + '" min="0"></div>' : '') +
        (hasDrawers ? '<div class="props-field"><label>' + t('a.drawers') + '</label><input type="number" id="as-drawers" value="' + (p.drawers || 0) + '" min="0"></div>' : '') +
        (((p.drawers || 0) > 0 && (p.doors || 0) > 0 && templates.supportsDrawersBottom(kind)) ? '<div class="props-field"><label>' + t('a.drawersPos') + '</label><select id="as-drawerspos"><option value="top"' + (p.drawersBottom ? '' : ' selected') + '>' + t('a.drawersTop') + '</option><option value="bottom"' + (p.drawersBottom ? ' selected' : '') + '>' + t('a.drawersBottom') + '</option></select></div>' : '') +
        ((isSliding || kind === 'szafa') ? '<div class="props-row"><div class="props-field"><label>' + t('a.hangingRail') + '</label><input type="checkbox" id="as-hangingrail"' + (p.hangingRail !== false ? ' checked' : '') + '></div>' + (isSliding ? '<div class="props-field"><label>' + t('a.interiorDrawers') + '</label><input type="number" id="as-interiordrawers" value="' + (p.interiorDrawers || 0) + '" min="0"></div>' : '') + '<div class="props-field"><label>' + t('a.hangers') + '</label><input type="number" id="as-hangers" value="' + (p.hangers != null ? p.hangers : 6) + '" min="0" max="12"></div></div>' + (isSliding ? '<div class="props-field"><label>' + t('a.topLight') + '</label><input type="checkbox" id="as-toplight"' + (p.topLight ? ' checked' : '') + '></div>' : '') : '') +
        (hasDrawerTh ? '<div class="props-field"><label>' + t('a.drawerThickness') + '</label><select id="as-drawerthickness"><option value="14"' + ((p.drawerThickness || 18) === 14 ? ' selected' : '') + '>14 mm</option><option value="18"' + ((p.drawerThickness || 18) === 18 ? ' selected' : '') + '>18 mm</option></select></div>' : '') +
        (hasDrawers ? '<div class="props-field"><label>' + t('p.runner') + '</label><select id="as-runner">' + DRAWER_SYSTEMS.map((s) => '<option value="' + s.id + '"' + ((p.runner || 'lm-rolkowa') === s.id ? ' selected' : '') + '>' + store.escapeHtml(s.name) + '</option>').join('') + '</select></div>' : '') +
        (hasDrawerTh ? '<div class="props-field"><label>' + t('a.drawerConnector') + '</label><select id="as-drawerconn"><option value="confirmat"' + ((p.drawerConnector || 'confirmat') === 'eccentric' ? '' : ' selected') + '>' + t('hw.confirmat') + '</option><option value="eccentric"' + ((p.drawerConnector || 'confirmat') === 'eccentric' ? ' selected' : '') + '>' + t('hw.eccentric') + '</option></select></div>' : '') +
        (isSliding ? '<div class="props-field"><label>' + t('a.slideSystem') + '</label><select id="as-slidesys">' + SLIDING_SYSTEMS.map((s) => '<option value="' + s.id + '"' + ((p.slideSystem || 'sevroll-frame-line') === s.id ? ' selected' : '') + '>' + store.escapeHtml(s.name) + '</option>').join('') + '</select></div>' : '') +
        ((hasDrawers || hasDoors || isSliding) ? '<div class="props-field"><label>' + t('a.handleModel') + '</label><select id="as-handlemodel">' + HANDLES.map((h) => '<option value="' + h.id + '"' + ((p.handleModel || 'bar-128-black') === h.id ? ' selected' : '') + '>' + store.escapeHtml(h.name) + '</option>').join('') + '</select></div>' : '') +
        (isDesk
          ? '<div class="props-row">' + connField('top', 'a.connTop', p.connectionTop) + connField('rail', 'a.connRail', p.connectionRail) + (kind === 'biurko-sz' ? connField('bottom', 'a.connBottom', p.connectionBottom) : '') + '</div>'
          : ((isCabinet || isSliding || isWitryna) ? '<div class="props-row">' + connField('top', 'a.connTop', p.connectionTop) + connField('bottom', 'a.connBottom', p.connectionBottom) + '</div>' : '')) +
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
  let handleHtml = '';
  if (el.type === 'drawer' || (el.type === 'door' && el.doorType !== 'sliding')) {
    const curH = el.handle === false ? 'none' : (el.handleModel || 'bar-128-black');
    handleHtml = '<div class="props-field"><label>' + t('p.handleType') + '</label><select id="p-handlemodel">' + HANDLES.map((h) => '<option value="' + h.id + '"' + (curH === h.id ? ' selected' : '') + '>' + store.escapeHtml(h.name) + '</option>').join('') + '</select></div>';
  }

  const scopeHint = el.groupId ? ('<div class="hint" style="margin:0 0 6px;border-left:3px solid var(--accent);padding-left:6px">' + t('p.scopeLabel') + ': <b>' + (store.pickedGroup ? t('p.scope.group') : t('p.scope.element')) + '</b> <span style="opacity:.6">' + t('p.scope.hint') + '</span></div>') : '';
  const scopeIds = groupScope ? store.state.elements.filter((x) => x.groupId === el.groupId).map((x) => x.id) : [el.id];
  const selSummary = summaryHtml(scopeIds);
  wrap.innerHTML =
    '<div class="props-title"><span>' + store.escapeHtml(el.name) + '</span><span style="display:flex;gap:4px;align-items:center"><button id="btn-style-copy" title="Kopiuj materiał i wykończenie">' + t('p.styleCopy') + '</button><button id="btn-style-paste" title="Zastosuj skopiowany styl">' + t('p.stylePaste') + '</button><button id="btn-del">' + t('p.delete') + '</button></span></div>' +
    selSummary +
    scopeHint +
    assemblyHtml +
    groupHtml +
    '<details class="asm-details" id="elem-params-details"' + (elemParamsOpen ? ' open' : '') + '><summary>' + t('p.elementParams') + '</summary><div style="padding:2px">' +
    '<div class="props-field"><label>' + t('p.name') + '</label><input type="text" id="p-name"></div>' +
    dims +
    '<div class="props-field"><label>' + t('p.material') + '</label><select id="p-mat">' + matOptions + '</select></div>' +
    handleHtml +
    '</div></details>' +
    '<details class="asm-details" id="adv-params-details"' + (advParamsOpen ? ' open' : '') + '><summary>' + t('p.advanced') + '</summary><div style="padding:2px">' +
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
    copiedStyle = { materialId: src.materialId, grain: src.grain || 0, edgeBanding: src.edgeBanding ? Object.assign({}, src.edgeBanding) : null, handleModel: src.handleModel || null, hingeModel: src.hingeModel || null, runner: src.runner || null, connector: src.connector || null };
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
  if ($('p-w')) { $('p-w').oninput = resizeAnchored('width'); $('p-h').oninput = resizeAnchored('height'); }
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
  if (el.type === 'door' && el.doorType !== 'sliding') {
    $('p-hinges').oninput = (e) => { el.hingeCount = Math.max(0, Number(e.target.value) || 0); buildScene(); };
    $('p-hside').onchange = (e) => { el.hingeSide = e.target.value; buildScene(); };
    $('p-hmodel').onchange = (e) => { el.hingeModel = e.target.value; refreshProps(); };
    $('p-htype').onchange = (e) => { el.hingeType = e.target.value; buildScene(); };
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
    wrap.querySelectorAll('.member-btn').forEach((b) => { b.onclick = () => { store.setPickedGroup(false); setSelected(b.dataset.mid); }; });
    const ug = $('btn-ungroup');
    if (ug) ug.onclick = () => store.hooks.ungroup(grpId);
    const grp = store.getGroup(el.groupId);
    if (grp && grp.assembly) {
      const applyParams = () => {
        templates.updateAssemblyParams(el.groupId, {
          width: Number($('as-width').value) || 0,
          height: Number($('as-height').value) || 0,
          depth: Number($('as-depth').value) || 0,
          thickness: Number($('as-thickness').value) || 18,
          shelfCount: $('as-shelfcount') ? Math.max(0, Number($('as-shelfcount').value) || 0) : grp.assembly.params.shelfCount,
          drawers: $('as-drawers') ? Math.max(0, Number($('as-drawers').value) || 0) : grp.assembly.params.drawers,
          drawersBottom: $('as-drawerspos') ? $('as-drawerspos').value === 'bottom' : !!grp.assembly.params.drawersBottom,
          drawerThickness: $('as-drawerthickness') ? Number($('as-drawerthickness').value) : (grp.assembly.params.drawerThickness || 18),
          runner: $('as-runner') ? $('as-runner').value : grp.assembly.params.runner,
          drawerConnector: $('as-drawerconn') ? $('as-drawerconn').value : grp.assembly.params.drawerConnector,
          slideSystem: $('as-slidesys') ? $('as-slidesys').value : grp.assembly.params.slideSystem,
          hangers: $('as-hangers') ? Math.max(0, Math.min(12, Number($('as-hangers').value) || 0)) : grp.assembly.params.hangers,
          handleModel: $('as-handlemodel') ? $('as-handlemodel').value : grp.assembly.params.handleModel,
          doors: $('as-doors') ? Number($('as-doors').value) : grp.assembly.params.doors,
          connectionTop: $('as-connection-top') ? $('as-connection-top').value : grp.assembly.params.connectionTop,
          connectionBottom: $('as-connection-bottom') ? $('as-connection-bottom').value : grp.assembly.params.connectionBottom,
          connectionRail: $('as-connection-rail') ? $('as-connection-rail').value : grp.assembly.params.connectionRail,
          topOverlap: $('as-topoverlap') ? $('as-topoverlap').value : grp.assembly.params.topOverlap,
          backType: $('as-backtype') ? $('as-backtype').value : grp.assembly.params.backType,
          backMount: $('as-backmount') ? $('as-backmount').value : grp.assembly.params.backMount,
          materialId: $('as-material').value,
          doorMount: $('as-doormount') ? $('as-doormount').value : grp.assembly.params.doorMount,
          doorOpenDir: $('as-dooropen') ? $('as-dooropen').value : grp.assembly.params.doorOpenDir,
          hangingRail: $('as-hangingrail') ? $('as-hangingrail').checked : grp.assembly.params.hangingRail,
          interiorDrawers: $('as-interiordrawers') ? Math.max(0, Number($('as-interiordrawers').value) || 0) : grp.assembly.params.interiorDrawers,
          topLight: $('as-toplight') ? $('as-toplight').checked : grp.assembly.params.topLight,
          legs: $('as-legs') ? Math.max(0, Math.min(400, Number($('as-legs').value) || 0)) : grp.assembly.params.legs
        });
      };
      $('as-width').onchange = applyParams;
      $('as-height').onchange = applyParams;
      $('as-depth').onchange = applyParams;
      $('as-thickness').onchange = applyParams;
      $('as-material').onchange = applyParams;
      if ($('as-shelfcount')) $('as-shelfcount').onchange = applyParams;
      if ($('as-drawers')) $('as-drawers').onchange = applyParams;
      if ($('as-drawerspos')) $('as-drawerspos').onchange = applyParams;
      if ($('as-drawerthickness')) $('as-drawerthickness').onchange = applyParams;
      if ($('as-runner')) $('as-runner').onchange = applyParams;
      if ($('as-drawerconn')) $('as-drawerconn').onchange = applyParams;
      if ($('as-slidesys')) $('as-slidesys').onchange = applyParams;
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
      if ($('as-legs')) $('as-legs').onchange = applyParams;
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
  $('rot-x').onclick = () => rotateSelected('x');
  $('rot-y').onclick = () => rotateSelected('y');
  $('rot-z').onclick = () => rotateSelected('z');
  $('p-x').oninput = (e) => { const a = elementAnchor(el.id); el.transform.x = (Number(e.target.value) || 0) + (a ? a.offset.x : 0); buildScene(); };
  $('p-y').oninput = (e) => { const a = elementAnchor(el.id); el.transform.y = (Number(e.target.value) || 0) + (a ? a.offset.y : 0); buildScene(); };
  $('p-z').oninput = (e) => { const a = elementAnchor(el.id); el.transform.z = (Number(e.target.value) || 0) + (a ? a.offset.z : 0); buildScene(); };
}

function renderConnectionProps(wrap, el) {
  $('props-empty').classList.add('hidden');
  wrap.classList.remove('hidden');
  wrap.innerHTML =
    '<div class="props-title"><span>' + store.escapeHtml(el.name) + '</span><button id="btn-del">' + t('p.delete') + '</button></div>' +
    '<div class="props-field"><label>' + t('c.type') + '</label><div>' + (el.type === 'confirmat' ? t('c.confirmat') : t('c.eccentric')) + '</div></div>' +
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
}
