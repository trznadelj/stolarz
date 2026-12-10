import * as store from './js/store.js';
import * as scene from './js/scene.js';
import * as interaction from './js/interaction.js';
import * as props from './js/props.js';
import * as templates from './js/templates.js';
import * as bom from './js/bom.js';
import * as api from './js/api.js';
import * as ui from './js/ui.js';
import * as drc from './js/drc.js';
import * as i18n from './js/i18n.js';

const $ = store.$;

function afterStateChange() {
  $('project-name').value = store.state.name;
  scene.buildScene();
  scene.applyHighlight();
  scene.updateDimensions();
  scene.updateHandles();
  ui.refreshMaterialsList();
  ui.refreshHardwareList();
  props.refreshProps();
  store.updateUndoButtons();
}

function addElement(type) {
  if (type === 'frame') { templates.addFrameGroup(); return; }
  store.pushUndo();
  let el;
  if (type === 'confirmat' || type === 'eccentric') {
    const sel = store.getEl(store.selectedId);
    const pos = sel ? { x: sel.transform.x, y: sel.transform.y, z: sel.transform.z } : { x: 0, y: 0, z: 0 };
    el = store.newConnection(type, pos);
    store.state.elements.push(el);
    afterStateChange();
    scene.setSelected(el.id);
    return;
  }
  if (type === 'panel') el = store.newPanel({ name: i18n.t('n.panel') + ' ' + (store.state.elements.length + 1) });
  else if (type === 'door') el = store.newDoor({ name: i18n.t('n.door') + ' ' + (store.state.elements.length + 1) });
  else el = store.newDrawer({ name: i18n.t('n.drawer') + ' ' + (store.state.elements.length + 1) });
  el.transform.x = (Math.random() * 400) - 200;
  el.transform.z = (Math.random() * 400) - 200;
  el.transform.y = (el.height || 100) / 2;
  store.state.elements.push(el);
  afterStateChange();
  scene.setSelected(el.id);
}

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

function deleteSelected() {
  if (!store.selectedId) return;
  store.pushUndo();
  const el = store.getEl(store.selectedId);
  const gid = el && el.groupId;
  store.state.elements = store.state.elements.filter((e) => e.id !== store.selectedId);
  if (gid) {
    const g = store.state.groups.find((x) => x.id === gid);
    if (g) {
      g.memberIds = g.memberIds.filter((id) => id !== store.selectedId);
      if (g.memberIds.length < 2) store.state.groups = store.state.groups.filter((x) => x.id !== gid);
    }
  }
  store.setSelectedId(null);
  afterStateChange();
}

function ungroup(groupId) {
  store.pushUndo();
  store.state.elements.forEach((e) => { if (e.groupId === groupId) delete e.groupId; });
  store.state.groups = store.state.groups.filter((g) => g.id !== groupId);
  afterStateChange();
}

function deleteAssembly(groupId) {
  const grp = store.getGroup(groupId);
  if (!grp) return;
  if (!confirm('Usunąć cały zestaw "' + grp.name + '"?')) return;
  store.pushUndo();
  store.state.elements = store.state.elements.filter((e) => e.groupId !== groupId);
  store.state.groups = store.state.groups.filter((g) => g.id !== groupId);
  store.setSelectedId(null);
  store.setMultiSelect([]);
  afterStateChange();
}

function addHardware(type) {
  store.pushUndo();
  const existing = store.state.hardware.find((h) => h.type === type);
  if (existing) existing.count += 1;
  else store.state.hardware.push({ id: store.newId('h'), type, count: 1 });
  afterStateChange();
}

function showHelp() {
  $('help-content').innerHTML =
    '<p><b>Commands (English):</b></p>' +
    '<div class="help-row"><code>panel</code> <code>door</code> <code>drawer</code> <code>frame</code> — add element</div>' +
    '<div class="help-row"><code>confirmat</code> <code>eccentric</code> — add connector</div>' +
    '<div class="help-row"><code>cabinet</code> <code>wardrobe</code> <code>shelf</code> <code>chest</code> — add template</div>' +
    '<div class="help-row"><code>move [x] [y] [z]</code> — move selected (mm, relative)</div>' +
    '<div class="help-row"><code>size [w] [h] [d]</code> — resize selected</div>' +
    '<div class="help-row"><code>rotate [x|y|z]</code> — rotate selected 90°</div>' +
    '<div class="help-row"><code>delete</code> / <code>del</code> — delete selected</div>' +
    '<div class="help-row"><code>group</code> — group multi-selected (Ctrl+click)</div>' +
    '<div class="help-row"><code>help</code> — show this help</div>' +
    '<p style="margin-top:10px">Any other input runs as JavaScript. Available: <code>store</code>, <code>scene</code>, <code>templates</code>, <code>bom</code>, <code>api</code>, <code>ui</code>, <code>addElement</code>.</p>';
  $('overlay-help').classList.remove('hidden');
}

function runCommand(text) {
  const t = String(text).trim();
  if (!t) return '';
  const parts = t.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const args = parts.slice(1);

  if (cmd === 'help' || cmd === '?') { showHelp(); return i18n.t('cmd.help'); }

  const elMap = { panel: 'panel', door: 'door', drawer: 'drawer', frame: 'frame', confirmat: 'confirmat', eccentric: 'eccentric' };
  if (elMap[cmd] && args.length === 0) { addElement(elMap[cmd]); return i18n.t('cmd.added') + ': ' + elMap[cmd]; }

  const tplMap = { cabinet: 'szafka', wardrobe: 'szafa', shelf: 'regal', chest: 'komoda' };
  if (tplMap[cmd] && args.length === 0) { templates.applyTemplate(tplMap[cmd]); return i18n.t('cmd.template') + ': ' + tplMap[cmd]; }

  if (cmd === 'delete' || cmd === 'del') {
    if (!store.selectedId) return i18n.t('cmd.nothing');
    deleteSelected();
    return i18n.t('cmd.deleted');
  }

  if (cmd === 'move' || cmd === 'mv') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const dx = parseFloat(args[0]) || 0;
    const dy = args.length > 1 ? (parseFloat(args[1]) || 0) : 0;
    const dz = args.length > 2 ? (parseFloat(args[2]) || 0) : 0;
    el.transform.x = store.round(el.transform.x + dx, 1);
    el.transform.y = store.round(el.transform.y + dy, 1);
    el.transform.z = store.round(el.transform.z + dz, 1);
    store.hooks.afterStateChange();
    return i18n.t('cmd.moved') + ' ' + dx + ', ' + dy + ', ' + dz;
  }

  if (cmd === 'size' || cmd === 'resize') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const w = parseFloat(args[0]), h = parseFloat(args[1]), d = parseFloat(args[2]);
    if (!isNaN(w)) el.width = w;
    if (!isNaN(h)) el.height = h;
    if (!isNaN(d)) { if (el.type === 'panel' || el.type === 'door') el.thickness = d; else if (el.type === 'drawer' || el.type === 'frame') el.depth = d; }
    store.hooks.afterStateChange();
    return i18n.t('cmd.resized');
  }

  if (cmd === 'rotate' || cmd === 'rot') {
    if (!store.selectedId) return i18n.t('cmd.nothing');
    const axis = ['x', 'y', 'z'].indexOf((args[0] || 'y').toLowerCase()) >= 0 ? args[0].toLowerCase() : 'y';
    interaction.rotateSelected(axis);
    return i18n.t('cmd.rotated') + ' ' + axis;
  }

  if (cmd === 'group') { groupSelected(); return i18n.t('cmd.grouped'); }

  try {
    const fn = new Function('store', 'scene', 'templates', 'bom', 'api', 'ui', 'addElement', 'return (' + t + ');');
    const r = fn(store, scene, templates, bom, api, ui, addElement);
    return r === undefined ? '✓ ok' : String(r);
  } catch (err) {
    return i18n.t('cmd.error') + ': ' + err.message + ' — ' + i18n.t('cmd.helpHint');
  }
}

function bindEvents() {
  document.querySelectorAll('.elbtn').forEach((b) => b.addEventListener('click', () => addElement(b.dataset.add)));
  document.querySelectorAll('.hwbtn').forEach((b) => b.addEventListener('click', () => addHardware(b.dataset.hw)));
  document.querySelectorAll('.tplbtn').forEach((b) => b.addEventListener('click', () => templates.applyTemplate(b.dataset.tpl)));
  $('btn-group').onclick = groupSelected;

  $('btn-new').onclick = api.newProject;
  $('btn-save').onclick = api.saveProject;
  $('btn-open').onclick = api.openProjects;
  $('btn-download').onclick = api.downloadProject;
  $('file-import').onchange = (e) => { if (e.target.files[0]) api.importProject(e.target.files[0]); e.target.value = ''; };
  $('btn-file').onclick = (e) => { e.stopPropagation(); $('file-menu').classList.toggle('hidden'); };
  $('file-menu').addEventListener('click', () => $('file-menu').classList.add('hidden'));
  document.addEventListener('click', () => $('file-menu').classList.add('hidden'));
  $('btn-undo').onclick = store.undo;
  $('btn-redo').onclick = store.redo;
  const renderBOM = () => { $('bom-content').innerHTML = bom.bomHTML($('bom-group').checked); };
  $('btn-bom').onclick = () => { renderBOM(); $('overlay-bom').classList.remove('hidden'); };
  $('cmd-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const out = runCommand($('cmd-input').value);
      $('cmd-output').textContent = out || '';
      $('cmd-input').value = '';
      e.preventDefault();
    }
  });
  $('btn-drc').onclick = () => { $('drc-content').innerHTML = drc.drcHTML(); $('overlay-drc').classList.remove('hidden'); };
  $('btn-help').onclick = showHelp;
  $('lang-select').onchange = (e) => { i18n.setLang(e.target.value); i18n.applyI18n(); afterStateChange(); };
  $('bom-group').onchange = renderBOM;
  $('bom-copy').onclick = () => { navigator.clipboard.writeText(bom.bomText($('bom-group').checked)); alert('Skopiowano do schowka.'); };
  $('bom-csv').onclick = () => store.download('bom.csv', bom.bomCSV($('bom-group').checked), 'text/csv;charset=utf-8');
  $('bom-print').onclick = () => window.print();
  $('btn-login').onclick = () => api.openAuth('login');
  $('btn-register').onclick = () => api.openAuth('register');
  $('btn-logout').onclick = api.logout;
  $('auth-form').onsubmit = api.submitAuth;
  $('btn-add-material').onclick = () => {
    store.pushUndo();
    const id = store.newId('m');
    store.state.materials.push({ id, name: 'Nowy materiał', thickness: 18, kind: 'plain', color: '#cccccc' });
    afterStateChange();
  };
  $('axis-lock').onchange = (e) => interaction.setAxisLock(e.target.value);
  $('grid-size').onchange = (e) => store.setGridSize(Number(e.target.value) || 0);
  $('view-select').onchange = (e) => scene.setView(e.target.value);
  $('collision-resist').onchange = (e) => store.setCollisionResist(e.target.checked);
  const applyRoom = () => {
    store.setRoom({ width: Number($('room-w').value) || 0, height: Number($('room-h').value) || 0, depth: Number($('room-d').value) || 0 });
    scene.updateGrid();
    scene.updateRoom();
    scene.buildScene();
    scene.applyHighlight();
  };
  $('room-w').oninput = applyRoom;
  $('room-h').oninput = applyRoom;
  $('room-d').oninput = applyRoom;
  $('room-show').onchange = (e) => { store.setShowRoom(e.target.checked); scene.updateRoom(); };
  $('btn-xray').onclick = () => {
    store.setXray(!store.xray);
    $('btn-xray').classList.toggle('active', store.xray);
    scene.buildScene();
  };
  $('btn-edges').onclick = () => {
    store.setEdgeHighlight(!store.edgeHighlight);
    $('btn-edges').classList.toggle('active', store.edgeHighlight);
    scene.buildScene();
  };
  $('btn-photo').onclick = () => {
    const on = !scene.isPhotoreal();
    scene.setPhotoreal(on);
    $('btn-photo').classList.toggle('active', on);
  };

  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => $(b.dataset.close).classList.add('hidden')));
  document.querySelectorAll('.overlay').forEach((o) => o.addEventListener('mousedown', (e) => { if (e.target === o) o.classList.add('hidden'); }));

  const canvas = $('canvas');
  canvas.addEventListener('pointerdown', interaction.onPointerDown);
  window.addEventListener('pointermove', interaction.onPointerMove);
  window.addEventListener('pointerup', interaction.onPointerUp);
  canvas.addEventListener('dblclick', interaction.onDoubleClick);

  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); store.undo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); store.redo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); api.saveProject(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); }
    else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); interaction.rotateSelected(e.shiftKey ? 'y' : 'z'); }
  });

  $('project-name').oninput = (e) => { store.state.name = e.target.value; };
  window.addEventListener('resize', scene.updateSize);
}

function boot() {
  store.setState(store.emptyState(i18n.t('project.name')));
  scene.initThree();
  bindEvents();
  $('lang-select').value = i18n.getLang();
  i18n.applyI18n();
  $('room-w').value = store.room.width || '';
  $('room-h').value = store.room.height || '';
  $('room-d').value = store.room.depth || '';
  $('room-show').checked = !!store.showRoom;
  scene.updateRoom();
  afterStateChange();
  store.setUser(store.token, store.username);
  if (!store.DEMO && store.token) { api.api('/api/me').then((r) => store.setUser(store.token, r.username)).catch(() => store.setUser(null, null)); }
  function loop() { requestAnimationFrame(loop); scene.controls.update(); scene.updateAnimations(); scene.updateRoomVisibility(); scene.renderer.render(scene.scene, scene.camera); }
  loop();
}

store.hooks.afterStateChange = afterStateChange;
store.hooks.refreshProps = props.refreshProps;
store.hooks.deleteSelected = deleteSelected;
store.hooks.ungroup = ungroup;
store.hooks.deleteAssembly = deleteAssembly;

boot();
