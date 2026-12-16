import * as store from './store.js';
import { buildScene, setSelected, elementAnchor } from './scene.js';
import { rotateSelected } from './interaction.js';
import * as templates from './templates.js';
import * as pricing from './pricing.js';
import { HINGE_TYPES } from './hinge.js';
import { t } from './i18n.js';

const $ = store.$;
let elemParamsOpen = true;
let assemblyOpen = false;
let lastSelectionKey = null;

export function refreshProps() {
  const wrap = $('props');
  const empty = $('props-empty');
  if (!store.selectedId) { wrap.classList.add('hidden'); empty.classList.remove('hidden'); return; }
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
  const isWood = md && md.kind === 'wood';
  const matOptions = store.state.materials.map((m) => '<option value="' + m.id + '"' + (m.id === el.materialId ? ' selected' : '') + '>' + store.escapeHtml(m.name) + ' (' + m.thickness + ' mm)</option>').join('');

  let dims = '';
  if (el.type === 'panel' || el.type === 'door') {
    dims = '<div class="props-row"><div class="props-field"><label>' + t('p.width') + '</label><input type="number" id="p-w" step="1"></div><div class="props-field"><label>' + t('p.height') + '</label><input type="number" id="p-h" step="1"></div><div class="props-field"><label>' + t('p.thickness') + '</label><input type="number" id="p-t" step="1"></div></div>';
  } else if (el.type === 'drawer') {
    dims = '<div class="props-row"><div class="props-field"><label>' + t('p.width') + '</label><input type="number" id="p-w"></div><div class="props-field"><label>' + t('p.height') + '</label><input type="number" id="p-h"></div></div><div class="props-row"><div class="props-field"><label>' + t('p.depth') + '</label><input type="number" id="p-t"></div><div class="props-field"><label>' + t('p.front') + '</label><input type="number" id="p-ft"></div></div><div class="props-field"><label>' + t('p.board') + '</label><select id="p-bt"><option value="14">14 mm</option><option value="18">18 mm</option></select></div>';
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
      '<div class="props-field"><label>' + t('p.htype') + '</label><select id="p-htype">' + HINGE_TYPES.map((h) => '<option value="' + h.id + '"' + ((el.hingeType || 'cup') === h.id ? ' selected' : '') + '>' + store.escapeHtml(h.label) + '</option>').join('') + '</select></div>' +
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
        '<div class="props-row"><div class="props-field"><label>' + t('p.posX') + '</label><input type="number" id="as-ox" value="' + o.x + '"></div><div class="props-field"><label>' + t('p.posY') + '</label><input type="number" id="as-oy" value="' + o.y + '"></div><div class="props-field"><label>' + t('p.posZ') + '</label><input type="number" id="as-oz" value="' + o.z + '"></div></div>' +
        (hasShelf ? '<div class="props-field"><label>' + t('a.shelves') + '</label><input type="number" id="as-shelfcount" value="' + (p.shelfCount || 0) + '" min="0"></div>' : '') +
        (hasDrawers ? '<div class="props-field"><label>' + t('a.drawers') + '</label><input type="number" id="as-drawers" value="' + (p.drawers || 0) + '" min="0"></div>' : '') +
        (isSliding ? '<div class="props-row"><div class="props-field"><label>' + t('a.hangingRail') + '</label><input type="checkbox" id="as-hangingrail"' + (p.hangingRail !== false ? ' checked' : '') + '></div>' + '<div class="props-field"><label>' + t('a.interiorDrawers') + '</label><input type="number" id="as-interiordrawers" value="' + (p.interiorDrawers || 0) + '" min="0"></div></div>' + '<div class="props-field"><label>' + t('a.topLight') + '</label><input type="checkbox" id="as-toplight"' + (p.topLight ? ' checked' : '') + '></div>' : '') +
        (hasDrawerTh ? '<div class="props-field"><label>' + t('a.drawerThickness') + '</label><select id="as-drawerthickness"><option value="14"' + ((p.drawerThickness || 18) === 14 ? ' selected' : '') + '>14 mm</option><option value="18"' + ((p.drawerThickness || 18) === 18 ? ' selected' : '') + '>18 mm</option></select></div>' : '') +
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

  const scopeHint = el.groupId ? ('<div class="hint" style="margin:0 0 6px;border-left:3px solid var(--accent);padding-left:6px">' + t('p.scopeLabel') + ': <b>' + (store.pickedGroup ? t('p.scope.group') : t('p.scope.element')) + '</b> <span style="opacity:.6">' + t('p.scope.hint') + '</span></div>') : '';
  wrap.innerHTML =
    '<div class="props-title"><span>' + store.escapeHtml(el.name) + '</span><button id="btn-del">' + t('p.delete') + '</button></div>' +
    scopeHint +
    assemblyHtml +
    groupHtml +
    '<details class="asm-details" id="elem-params-details"' + (elemParamsOpen ? ' open' : '') + '><summary>' + t('p.elementParams') + '</summary><div style="padding:2px">' +
    '<div class="props-field"><label>' + t('p.name') + '</label><input type="text" id="p-name"></div>' +
    dims +
    posHtml +
    rotHtml +
    '<div class="props-field"><label>' + t('p.material') + '</label><select id="p-mat">' + matOptions + '</select></div>' +
    grainHtml + ebHtml + hingeHtml + doorOpenHtml +
    '</div></details>';

  $('p-name').value = el.name;
  if ($('p-w')) { $('p-w').value = el.width; $('p-h').value = el.height; }
  if (el.type === 'panel' || el.type === 'door') { $('p-t').value = el.thickness; }
  else if (el.type === 'drawer') { $('p-t').value = el.depth; $('p-ft').value = el.frontThickness; $('p-bt').value = el.boardThickness || 18; }
  else if (el.type === 'frame') { $('p-t').value = el.depth; $('p-th').value = el.thickness; }
  if (el.type === 'door' && el.doorType !== 'sliding') { $('p-hinges').value = el.hingeCount; }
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
  const epd = $('elem-params-details');
  if (epd) epd.addEventListener('toggle', () => { elemParamsOpen = epd.open; });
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
          drawerThickness: $('as-drawerthickness') ? Number($('as-drawerthickness').value) : (grp.assembly.params.drawerThickness || 18),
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
          topLight: $('as-toplight') ? $('as-toplight').checked : grp.assembly.params.topLight
        });
      };
      $('as-width').onchange = applyParams;
      $('as-height').onchange = applyParams;
      $('as-depth').onchange = applyParams;
      $('as-thickness').onchange = applyParams;
      $('as-material').onchange = applyParams;
      if ($('as-shelfcount')) $('as-shelfcount').onchange = applyParams;
      if ($('as-drawers')) $('as-drawers').onchange = applyParams;
      if ($('as-drawerthickness')) $('as-drawerthickness').onchange = applyParams;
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
