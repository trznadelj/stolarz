import * as store from './store.js';
import * as scene from './scene.js';
import * as templates from './templates.js'; import { runDecorCommand } from './decor-resolve.js'; // S712: dekoracje z linii komend
import { resolveMaterial } from './material-resolve.js'; // S716: fuzzy materiał z nl
import * as bom from './bom.js';
import * as api from './api.js';
import * as ui from './ui.js';
import * as i18n from './i18n.js';
import * as nlp from './nlp.js'; import { isNlFailure, recordNlFailure } from './nl-fails.js'; // S708: nieudane nl -> uwaga
import * as llmBrowser from './llm-browser.js';
import * as interaction from './interaction.js';
import * as followMe from './follow-me.js'; // S479: komenda Follow Me
import * as csgOps from './csg-ops.js'; // S512: bool union|diff|intersect
import * as windowTypes from './window-types.js';
import * as furnitureDetail from './furniture-detail.js';
import * as THREE from 'three';
const $ = store.$;

// S327: linia komend (runCommand) przeniesiona 1:1 z public/app.js (faza 3).
// Zaleznosci lokalne app.js (funkcje/stałe) przekazywane przez ctx bez zmiany zachowania.
export function createRunCommand(ctx) {
  const showHelp = ctx.showHelp;
  const stripQuotesLocal = ctx.stripQuotesLocal;
  const parseKV = ctx.parseKV;
  const AXIS_MODES = ctx.AXIS_MODES;
  const applyAxisLockUI = ctx.applyAxisLockUI;
  const applyViewUI = ctx.applyViewUI;
  const tf = ctx.tf;
  const addElement = ctx.addElement;
  const deleteSelected = ctx.deleteSelected;
  const translateSelection = ctx.translateSelection;
  const rotateSelectionBy = ctx.rotateSelectionBy;
  const selectTargetByQuery = ctx.selectTargetByQuery;
  const groupSelected = ctx.groupSelected;
  const cloneInPlace = ctx.cloneInPlace;
  const captureSelection = ctx.captureSelection;
  const copySelection = ctx.copySelection;
  const pasteSelectionAction = ctx.pasteSelectionAction;
  const toggleStats = ctx.toggleStats;
  const appUndo = ctx.appUndo;
  const ungroup = ctx.ungroup;
  const detachAssembly = ctx.detachAssembly;
  const selectTargetByCommand = ctx.selectTargetByCommand;
  const runSetShelves = ctx.runSetShelves;
  const runOpenClose = ctx.runOpenClose;
  const RENDER_MODES = ctx.RENDER_MODES;
  const applyRenderUI = ctx.applyRenderUI;
  const syncCeilingLightUI = ctx.syncCeilingLightUI;
  const saveDraftSoon = ctx.saveDraftSoon;
  const applyDecoration = ctx.applyDecoration; // S712: decor <nazwa>
  const applyWorkMode = ctx.applyWorkMode; // S716: mode <plan|construction|furniture|presentation>
  const openKitchen = ctx.openKitchen; // S716: kuchnia (kreator)
  const withLightBusy = ctx.withLightBusy;
  function runCommand(text) {
    const t = String(text).trim();
    if (!t) return '';
    const parts = t.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const args = parts.slice(1);

    if (cmd === 'help' || cmd === '?') { showHelp(); return i18n.t('cmd.help'); }

    // Język naturalny (parser regułowy; z podłączonym providerem LLM też model)
    if (cmd === 'nl' || cmd === 'powiedz') {
      const nlText = stripQuotesLocal(args.join(' ')); let res = null; try { res = nlp.run(nlText, runCommand); } catch (nlErr) { res = nlErr; } // S709: błąd komendy też jako porażka nl
      if (isNlFailure(res)) { try { recordNlFailure(nlText, res || '', { resultText: res || i18n.t('cmd.nlNoMatch') }); } catch (e) {} return i18n.t('nlFail.notUnderstood').replace('{text}', nlText); }
      return res || i18n.t('cmd.nlNoMatch');
    }
    if (cmd === 'llm') {
      const names = nlp.providerNames();
      const st = llmBrowser.getState();
      let ai;
      if (st.ready) ai = i18n.t('ai.status.shortReady') + ' (' + st.device + ')';
      else if (st.loading) ai = i18n.t('ai.status.loading') + ' ' + (st.progress || 0) + '%';
      else ai = i18n.t('ai.status.notReady');
      const base = names.length ? ('LLM: ' + names.join(', ') + (nlp.getProvider() ? ' (aktywny: ' + nlp.getProvider() + ')' : '')) : i18n.t('cmd.llmNone');
      return base + ' | AI: ' + ai;
    }

    const elMap = { panel: 'panel', door: 'door', drawer: 'drawer', frame: 'frame', confirmat: 'confirmat', eccentric: 'eccentric', through: 'through' };
    if (elMap[cmd] && args.length === 0) { addElement(elMap[cmd]); return i18n.t('cmd.added') + ': ' + elMap[cmd]; }

    const tplMap = { cabinet: 'szafka', wardrobe: 'szafa', shelf: 'regal', chest: 'komoda', chestdrawer: 'komoda-d', chestmix: 'komoda-mix', tv: 'rtv', nightstand: 'nocna' };
    if (tplMap[cmd] && args.length === 0) { templates.applyTemplate(tplMap[cmd]); return i18n.t('cmd.template') + ': ' + tplMap[cmd]; }

    // S479: Follow Me — profil (twarz z linii) + sciezka (prowadnica/linie) → płyta poly; opcjonalnie dlugosc w mm
    if (cmd === 'followme' || cmd === 'fm') {
      const lenArg = parseFloat(String(args[0] || '').replace(',', '.'));
      const res = followMe.runFollowMe({ length: Number.isFinite(lenArg) && lenArg > 0.5 ? lenArg : undefined, defaultLength: followMe.FOLLOWME_DEFAULT_LEN });
      if (!res.ok) return followMe.followMeResultText(res);
      store.setSelectedId(res.element.id); store.setMultiSelect([res.element.id]); store.setPickedGroup(false);
      try { if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange(); } catch (e) {}
      return followMe.followMeResultText(res);
    }

    // S512: operacje logiczne CSG na 2 zaznaczonych bryłach (kolejność A, B z multiSelect)
    if (cmd === 'bool' || cmd === 'boolean') {
      const res = csgOps.runBoolean(args[0]);
      if (!res.ok) return csgOps.boolResultText(res);
      try { if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange(); if (store.hooks && store.hooks.refreshProps) store.hooks.refreshProps(); } catch (e) {}
      return csgOps.boolResultText(res);
    }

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
      store.pushUndo('Przesunięcie');
      translateSelection(dx, dy, dz);
      return i18n.t('cmd.moved') + ' ' + dx + ', ' + dy + ', ' + dz;
    }

    if (cmd === 'size' || cmd === 'resize' || cmd === 'dim') {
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
      const deg = parseFloat(args[1]);
      if (!isNaN(deg)) {
        const el = store.getEl(store.selectedId);
        if (!el) return i18n.t('cmd.nothing');
        store.pushUndo();
        el.transform['r' + axis] = (deg * Math.PI) / 180;
        store.hooks.afterStateChange();
        return 'obrót ' + axis + ' = ' + deg + '°';
      }
      interaction.rotateSelected(axis);
      return i18n.t('cmd.rotated') + ' ' + axis;
    }

    if (cmd === 'turn') {
      if (!store.selectedId) return i18n.t('cmd.nothing');
      const axis = ['x', 'y', 'z'].indexOf((args[0] || 'y').toLowerCase()) >= 0 ? (args[0] || 'y').toLowerCase() : 'y';
      const deg = args.length > 1 ? parseFloat(args[1]) : 90;
      if (!isFinite(deg)) return 'turn <x|y|z> <stopnie>';
      const ok = rotateSelectionBy(axis, deg);
      return ok ? ('obrót ' + axis + ' o ' + deg + '°') : i18n.t('cmd.nothing');
    }

    if (cmd === 'group') { groupSelected(); return i18n.t('cmd.grouped'); }

    if (cmd === 'clone' || cmd === 'duplicate') {
      if (!store.selectedId) return i18n.t('cmd.nothing');
      const n = cloneInPlace();
      return n ? i18n.t('cmd.cloned') + ' ' + n : i18n.t('cmd.nothing');
    }

    if (cmd === 'floor') {
      const el = store.getEl(store.selectedId);
      if (!el) return i18n.t('cmd.nothing');
      const ids = (el.groupId && store.pickedGroup)
        ? store.state.elements.filter((x) => x.groupId === el.groupId).map((x) => x.id)
        : [el.id];
      let minY = Infinity;
      const anchors = [];
      for (const id of ids) {
        const a = scene.elementAnchor(id);
        if (a) { anchors.push({ id }); minY = Math.min(minY, a.corner.y); }
      }
      if (!anchors.length || minY === Infinity) return i18n.t('cmd.nothing');
      const shift = -minY;
      anchors.forEach(({ id }) => {
        const m = store.getEl(id);
        if (m) m.transform.y = store.round(m.transform.y + shift, 1);
      });
      store.hooks.afterStateChange();
      return i18n.t('cmd.floored') + ' ' + store.round(shift, 1);
    }

    // --- select / info / ls / pos / dim / material / edge / name ---
    if (cmd === 'select' || cmd === 'sel' || cmd === 'none' || cmd === 'deselect') {
      const list = store.state.elements || [];
      const a0 = (args[0] || '').toLowerCase();
      if (cmd === 'none' || cmd === 'deselect' || a0 === 'none' || a0 === 'clear') {
        store.setMultiSelect([]);
        store.setPickedGroup(true);
        scene.setSelected(null);
        return 'odznaczono';
      }
      if (!list.length) return 'brak elementów';
      let el = null;
      if (a0 === 'next' || a0 === 'prev') {
        const n = list.length;
        const cur = list.findIndex((x) => x.id === store.selectedId);
        const step = a0 === 'next' ? 1 : -1;
        const idx = cur < 0 ? (step > 0 ? 0 : n - 1) : (cur + step + n) % n;
        el = list[idx];
      } else if (a0) {
        const byType = list.filter((x) => String(x.type).toLowerCase() === a0);
        const num = args[1] ? Number(args[1]) : NaN;
        if (byType.length) el = (Number.isFinite(num) && num >= 1 ? byType[Math.floor(num) - 1] : byType[0]) || null;
        if (!el) el = list.find((x) => String(x.name || '').toLowerCase().includes(a0)) || null;
      } else {
        el = list[0];
      }
      if (!el) {
        const q = args.join(' ').trim();
        if (q) {
          const res = selectTargetByQuery(q);
          if (res && res.ok) return 'wybrano: ' + (res.name || res.elementId) + (res.groupId ? ' [grupa]' : '');
        }
        return 'nie znaleziono: ' + args.join(' ');
      }
      store.setMultiSelect([]);
      store.setPickedGroup(false);
      scene.setSelected(el.id);
      return 'wybrano: ' + (el.name || el.type) + ' [' + el.type + ']';
    }

    if (cmd === 'find' || cmd === 'szukaj') {
      const list = store.state.elements || [];
      const q = args.join(' ').toLowerCase().trim();
      if (!q) return 'find <tekst> | find type <typ>';
      let hits;
      if (args[0].toLowerCase() === 'type' && args[1]) {
        const tp = args[1].toLowerCase();
        hits = list.filter((x) => String(x.type).toLowerCase() === tp);
      } else {
        hits = list.filter((x) => {
          if (String(x.name || '').toLowerCase().indexOf(q) >= 0) return true;
          if (x.groupId) { const g = store.getGroup(x.groupId); if (g && String(g.name || '').toLowerCase().indexOf(q) >= 0) return true; }
          return false;
        });
      }
      if (!hits.length) return 'brak dopasowań: ' + q;
      const ids = hits.map((x) => x.id);
      store.setMultiSelect(ids);
      store.setPickedGroup(false);
      scene.setSelected(ids[0]);
      return i18n.t('cmd.found') + ' ' + ids.length + ': ' + (hits[0].name || hits[0].type);
    }

    if (cmd === 'stats') return toggleStats();

    if (cmd === 'info') {
      const el = store.getEl(store.selectedId);
      if (!el) return i18n.t('cmd.nothing');
      const tr = el.transform || {};
      const dims = [el.width, el.height, el.thickness != null ? el.thickness : el.depth].filter((v) => v != null).join('×');
      const md = store.materialDef(el.materialId);
      const rot = ['rx', 'ry', 'rz'].map((k) => Math.round(((tr[k] || 0) * 180) / Math.PI)).join('/');
      return (el.name || el.type) + ' [' + el.type + '] ' + dims + ' mm @ ' +
        Math.round(tr.x || 0) + ',' + Math.round(tr.y || 0) + ',' + Math.round(tr.z || 0) +
        ' rot ' + rot + '°' + (md ? ' ' + (md.name || md.id) : '') + (el.groupId ? ' (grupa)' : '');
    }

    if (cmd === 'ls' || cmd === 'list') {
      const list = store.state.elements || [];
      if (args[0]) {
        const f = args[0].toLowerCase();
        const m = list.filter((x) => String(x.type).toLowerCase() === f || String(x.name || '').toLowerCase().includes(f));
        if (!m.length) return 'brak';
        return m.map((x, i) => (i + 1) + '.' + (x.name || x.type) + ' @' + Math.round(x.transform.x || 0) + ',' + Math.round(x.transform.y || 0) + ',' + Math.round(x.transform.z || 0)).join(' | ');
      }
      if (!list.length) return 'brak elementów';
      const counts = {};
      list.forEach((x) => { counts[x.type] = (counts[x.type] || 0) + 1; });
      return list.length + ' elem.: ' + Object.keys(counts).map((k) => k + '×' + counts[k]).join(', ');
    }

    if (cmd === 'pos' || cmd === 'at') {
      const el = store.getEl(store.selectedId);
      if (!el) return i18n.t('cmd.nothing');
      const x = parseFloat(args[0]), y = parseFloat(args[1]), z = parseFloat(args[2]);
      store.pushUndo('Pozycja');
      const dx = !isNaN(x) ? x - (el.transform.x || 0) : 0;
      const dy = !isNaN(y) ? y - (el.transform.y || 0) : 0;
      const dz = !isNaN(z) ? z - (el.transform.z || 0) : 0;
      translateSelection(dx, dy, dz);
      return 'pozycja: ' + el.transform.x + ', ' + el.transform.y + ', ' + el.transform.z;
    }

    if (cmd === 'material' || cmd === 'mat' || cmd === 'mats' || cmd === 'materials') {
      const mats = store.state.materials || [];
      const el = store.getEl(store.selectedId);
      if (!args[0] || cmd === 'mats' || cmd === 'materials') {
        return 'materiały: ' + mats.map((m) => m.id).join(', ');
      }
      if (!el) return i18n.t('cmd.nothing');
      const q = args.join(' ').toLowerCase().trim(); // S716: wielowyrazowe nazwy (dąb sonoma, biały mat)
      const md = resolveMaterial(q, mats) || mats.find((m) => String(m.id).toLowerCase() === q);
      if (!md) return 'brak materiału: ' + args.join(' ');
      store.pushUndo();
      const ids = (store.multiSelect && store.multiSelect.length > 1) ? store.multiSelect : [el.id];
      ids.forEach((id) => { const e = store.getEl(id); if (e) e.materialId = md.id; });
      store.hooks.afterStateChange();
      return 'materiał: ' + (md.name || md.id);
    }

    if (cmd === 'edge') {
      const el = store.getEl(store.selectedId);
      if (!el) return i18n.t('cmd.nothing');
      const side = (args[0] || 'all').toLowerCase();
      const on = !(args[1] && ['off', '0', 'false', 'no', 'nie'].includes(args[1].toLowerCase()));
      store.pushUndo();
      if (!el.edgeBanding) el.edgeBanding = { top: false, bottom: false, left: false, right: false };
      const sides = side === 'all' ? ['top', 'bottom', 'left', 'right'] : [side];
      sides.forEach((s) => { if (s in el.edgeBanding) el.edgeBanding[s] = on; });
      store.hooks.afterStateChange();
      return 'okleina ' + side + ': ' + (on ? 'on' : 'off');
    }

    if (cmd === 'name') {
      const el = store.getEl(store.selectedId);
      if (!el) return i18n.t('cmd.nothing');
      if (!args.length) return 'nazwa: ' + (el.name || '');
      store.pushUndo();
      el.name = args.join(' ');
      store.hooks.afterStateChange();
      return 'nazwa: ' + el.name;
    }

    if (cmd === 'undo') { appUndo(); return 'cofnięto'; }
    if (cmd === 'redo') { store.redo(); return 'ponowiono'; }
    if (cmd === 'copy') { copySelection(); return clipboard ? 'skopiowano ' + clipboard.els.length : i18n.t('cmd.nothing'); }
    if (cmd === 'paste') { pasteSelectionAction(); return 'wklejono'; }

    if (cmd === 'array') {
      if (!store.selectedId) return i18n.t('cmd.nothing');
      const n = Math.max(2, Math.min(50, Math.round(parseFloat(args[0]) || 2)));
      const axis = ['x', 'y', 'z'].indexOf((args[1] || 'y').toLowerCase()) >= 0 ? args[1].toLowerCase() : 'y';
      const step = parseFloat(args[2]);
      if (isNaN(step)) return 'array <n> <oś> <odstęp mm>, np. array 4 y 180';
      const snap = captureSelection();
      if (!snap || !snap.els.length) return i18n.t('cmd.nothing');
      store.pushUndo();
      const off = { x: axis === 'x' ? step : 0, y: axis === 'y' ? step : 0, z: axis === 'z' ? step : 0 };
      const created = [];
      for (let i = 1; i < n; i++) {
        const newEls = snap.els.map((e) => {
          const c = store.clone(e);
          c.id = store.newId();
          c.transform = Object.assign({}, c.transform, {
            x: (c.transform.x || 0) + off.x * i,
            y: (c.transform.y || 0) + off.y * i,
            z: (c.transform.z || 0) + off.z * i
          });
          return c;
        });
        if (snap.isGroup && snap.group) {
          const gid = store.newId('g');
          newEls.forEach((e) => { e.groupId = gid; });
          const ng = store.clone(snap.group);
          ng.id = gid;
          ng.memberIds = newEls.map((e) => e.id);
          if (ng.assembly && ng.assembly.origin) {
            ng.assembly.origin = { x: (ng.assembly.origin.x || 0) + off.x * i, y: (ng.assembly.origin.y || 0) + off.y * i, z: (ng.assembly.origin.z || 0) + off.z * i };
          }
          store.state.groups.push(ng);
        }
        store.state.elements = store.state.elements.concat(newEls);
        created.push.apply(created, newEls);
      }
      store.setPickedGroup(!!snap.isGroup);
      store.setMultiSelect(created.map((e) => e.id));
      store.setSelectedId(created[created.length - 1].id);
      store.hooks.afterStateChange();
      return 'array: ' + n + ' × ' + axis + ' co ' + step + ' mm';
    }

    if (cmd === 'mirror') {
      const axis = (args[0] || 'x').toLowerCase() === 'z' ? 'z' : 'x';
      if (!store.selectedId) return i18n.t('cmd.nothing');
      const el0 = store.getEl(store.selectedId);
      if (!el0) return i18n.t('cmd.nothing');
      const snap = captureSelection();
      if (!snap || !snap.els.length) return i18n.t('cmd.nothing');
      const ids = (snap.isGroup && el0.groupId)
        ? store.state.elements.filter((x) => x.groupId === el0.groupId).map((x) => x.id)
        : [el0.id];
      const els = ids.map((id) => store.getEl(id)).filter(Boolean);
      const xs = els.map((e) => e.transform[axis] || 0);
      const c = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2;
      store.pushUndo();
      els.forEach((e) => {
        e.transform[axis] = store.round(2 * c - (e.transform[axis] || 0), 1);
        if (axis === 'x') {
          e.transform.ry = -(e.transform.ry || 0);
          e.transform.rz = -(e.transform.rz || 0);
        } else {
          e.transform.ry = -(e.transform.ry || 0);
          e.transform.rx = -(e.transform.rx || 0);
        }
      });
      store.hooks.afterStateChange();
      return 'odbicie względem osi ' + axis;
    }

    if (cmd === 'ungroup' || cmd === 'explode') {
      const el = store.getEl(store.selectedId);
      const gid = args[0] || (el && el.groupId);
      const grp = gid ? store.getGroup(gid) : null;
      if (!grp) return 'brak grupy';
      if (cmd === 'ungroup') { ungroup(gid); return 'rozgrupowano'; }
      detachAssembly(gid);
      return 'rozbito zestaw';
    }

    if (cmd === 'tpl' || cmd === 'template') {
      const a0 = (args[0] || '').toLowerCase();
      const map = { cabinet: 'szafka', wardrobe: 'szafa', shelf: 'regal', chest: 'komoda', chestdrawer: 'komoda-d', chestmix: 'komoda-mix', tv: 'rtv', nightstand: 'nocna' };
      const kind = map[a0] || (templates.getTemplate(a0) ? a0 : null);
      if (!kind) return 'znane szablony: ' + templates.TEMPLATES.map((x) => x.kind).join(', ');
      const kv = parseKV(args.slice(1));
      const res = templates.applyTemplate(kind, kv);
      if (res && res.gid) {
        const first = store.state.elements.find((e) => e.groupId === res.gid);
        if (first) {
          store.setMultiSelect([]);
          store.setPickedGroup(true);
          scene.setSelected(first.id);
        }
      }
      return 'szablon: ' + kind + (Object.keys(kv).length ? ' ' + JSON.stringify(kv) : '');
    }

    if (cmd === 'set') {
      const el = store.getEl(store.selectedId);
      if (!el) return i18n.t('cmd.nothing');
      const gid = el.groupId;
      const grp = gid ? store.getGroup(gid) : null;
      if (!grp || !grp.assembly) return 'zaznaczenie nie jest zestawem parametrycznym';
      const kv = parseKV(args);
      if (!Object.keys(kv).length) return 'parametry: ' + JSON.stringify(grp.assembly.params);
      templates.updateAssemblyParams(gid, kv);
      return 'zestaw: ' + JSON.stringify(kv);
    }

    if (cmd === 'axis') {
      let m = (args[0] || '').toLowerCase();
      if (m === 'auto') m = 'dominant';
      if (AXIS_MODES.indexOf(m) < 0) return 'kierunek ruchu: free, x, y, z, auto';
      applyAxisLockUI(m);
      return 'ruch: ' + m;
    }

    if (cmd === 'tool') {
      const t = (args[0] || '').toLowerCase();
      if (['move', 'resize', 'rotate', 'pencil', 'measure', 'guide'].indexOf(t) < 0 && t !== 'offset') return 'narzędzia: move, resize, rotate, pencil, measure, guide, offset';
      store.setTool(t);
      if (t !== 'measure' && interaction.clearMeasure) interaction.clearMeasure();
      if (t !== 'guide' && interaction.cancelGuide) interaction.cancelGuide();
      if (t !== 'offset' && interaction.cancelOffset) interaction.cancelOffset();
      if (t === 'measure' && interaction.showMeasureHud) interaction.showMeasureHud();
      if (t === 'offset' && interaction.startOffsetForSelection) interaction.startOffsetForSelection();
      ['tool-move', 'tool-resize', 'tool-rotate', 'tool-pencil', 'tool-measure', 'tool-guide', 'tool-offset'].forEach((id) => {
        const b = $(id);
        if (b) b.classList.toggle('active', id === 'tool-' + t);
      });
      if (t !== 'resize') scene.hideFaceHighlight();
      if (scene.updateHandles) scene.updateHandles(); // S356: pierścienie obrotu
      return 'narzędzie: ' + t;
    }

    if (cmd === 'decor' || cmd === 'dekoracja' || cmd === 'dekoracje') return runDecorCommand({ applyDecoration, i18n }, args); // S712: decor <nazwa> (kot, kwiatek, donica...)
    if (cmd === 'add') {
      const what = (args[0] || '').toLowerCase();
      const map = { shelf: 'shelf', polka: 'shelf', półka: 'shelf', drawer: 'drawers', drawers: 'drawers', szuflada: 'drawers', door: 'door', doors: 'door', drzwi: 'door', divider: 'divider', przegroda: 'divider' };
      if (!map[what]) return 'add: shelf, drawer, door, divider';
      const el = store.getEl(store.selectedId);
      if (!el || !el.groupId) return 'zaznacz element zestawu';
      const ok = templates.arrangementAdd(el.groupId, map[what]);
      return ok ? 'dodano: ' + map[what] : 'nie udało się dodać';
    }

    if (cmd === 'mode' || cmd === 'tryb') { // S716: tryby pracy
      const m0 = (args[0] || '').toLowerCase();
      const map = { plan: 'plan', rzut: 'plan', construction: 'construction', mebel: 'construction', meble: 'construction', furniture: 'furniture', pokoj: 'furniture', room: 'furniture', presentation: 'presentation', prezentacja: 'presentation' };
      const mode = map[m0];
      if (!mode) return 'tryb: plan, construction, furniture, presentation';
      if (typeof applyWorkMode === 'function') applyWorkMode(mode);
      return i18n.t('mode.' + mode) || mode;
    }

    if (cmd === 'kuchnia' || cmd === 'kitchen') { // S716: dodaj kuchnię -> kreator kuchni
      if (typeof openKitchen === 'function') { openKitchen(); return i18n.t('cmd.kitchenOpened'); }
      if (store.hooks && typeof store.hooks.openKitchen === 'function') { store.hooks.openKitchen(); return i18n.t('cmd.kitchenOpened'); }
      return i18n.t('cmd.kitchenUnavailable');
    }

    if (cmd === 'mikrofon' || cmd === 'mic' || cmd === 'dyktowanie') { // S716: wyłącz/stop mikrofon
      const act = (args[0] || 'stop').toLowerCase();
      if (act === 'stop' || act === 'wylacz' || act === 'off') {
        let stopped = false;
        try {
          const btn = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('cmd-mic') : null;
          const b = btn && btn.__voiceMicBound;
          if (b && typeof b.stop === 'function') { stopped = typeof b.isActive === 'function' ? !!b.isActive() : true; b.stop(); }
        } catch (e) {}
        return i18n.t(stopped ? 'cmd.micStopped' : 'cmd.micIdle');
      }
      return i18n.t('cmd.micUsage');
    }

    if (cmd === 'view') {
      const mode = (args[0] || '').toLowerCase();
      const valid = ['persp', 'top', 'left', 'front', 'side', 'iso', 'quad'];
      if (valid.indexOf(mode) < 0) return 'widoki: ' + valid.join(', ');
      const m = applyViewUI(mode);
      return 'widok: ' + m;
    }

    if (cmd === 'frame') {
      applyViewUI('persp');
      scene.frameRoom();
      return 'kadr: pomieszczenie w widoku';
    }
    if (cmd === 'focus') {
      if (!store.selectedId) { applyViewUI('persp'); scene.frameRoom(); return 'kadr: pomieszczenie w widoku'; }
      if (scene.focusElement) scene.focusElement(store.selectedId);
      const el = store.getEl(store.selectedId);
      return 'kadr: ' + ((el && (el.name || el.type)) || 'element');
    }
    if (cmd === 'bom') { const b = document.getElementById('btn-bom'); if (b) b.click(); return 'lista elementów (BOM)'; }
    if (cmd === 'offer') { const b = document.getElementById('bom-offer'); if (b) b.click(); return 'oferta do druku'; }
    if (cmd === 'quote' || cmd === 'wycena') { const b = document.getElementById('btn-quote'); if (b) b.click(); return 'wycena projektu'; }
    if (cmd === 'cut') { const b = document.getElementById('btn-cut'); if (b) b.click(); return 'rozkrój płyt'; }
    if (cmd === 'drc') { const d = document.getElementById('btn-drc'); if (d) d.click(); return 'kontrola DRC'; }
    if (cmd === 'detail' || cmd === 'szczegoly' || cmd === 'szczegóły') {
      const el = store.getEl(store.selectedId);
      if (!el) return 'zaznacz mebel';
      const ok = furnitureDetail.open();
      const grp = el.groupId ? store.getGroup(el.groupId) : null;
      return ok ? ('szczegóły: ' + ((grp && grp.name) || el.name || el.type)) : 'nie udało się otworzyć szczegółów';
    }

    if (cmd === 'render') {
      const mode = (args[0] || '').toLowerCase();
      if (!mode) return 'tryby: ' + RENDER_MODES.join(', ');
      if (RENDER_MODES.indexOf(mode) < 0) return 'tryby: ' + RENDER_MODES.join(', ');
      applyRenderUI(mode);
      return 'render: ' + mode;
    }

    if (cmd === 'shelves') {
      const kv = parseKV(args);
      if (kv.target) {
        const r = selectTargetByCommand(String(kv.target));
        if (!r.ok) return tf('ai.targetNotFound', { q: kv.target });
      }
      return runSetShelves({ count: kv.count != null ? Number(kv.count) : undefined, delta: kv.delta != null ? Number(kv.delta) : undefined });
    }

    if (cmd === 'doors' || cmd === 'drzwi') {
      const action = (args[0] || 'toggle').toLowerCase();
      const kv = parseKV(args.slice(1));
      return runOpenClose(action, kv.target || null, kv.opening || null);
    }

    if (cmd === 'opening') {
      const kind = (args[0] || 'window').toLowerCase();
      if (['window', 'door', 'garage', 'roof'].indexOf(kind) < 0) return 'opening <window|door|garage|roof> [wall=front|back|left|right] [pos=0.5] [w=mm] [winType=...]';
      const kv = parseKV(args.slice(1));
      let wall = kind === 'roof' ? 'roof' : (kv.wall ? String(kv.wall).toLowerCase() : (kind === 'window' ? 'back' : 'front'));
      if (kind !== 'roof' && ['front', 'back', 'left', 'right'].indexOf(wall) < 0) return 'ściana: front, back, left, right';
      const openings = store.openings || [];
      let pos = kv.pos != null ? Number(kv.pos) : NaN;
      if (!isFinite(pos)) {
        const same = openings.filter((o) => o.wall === wall);
        const cands = [0.5, 0.25, 0.75, 0.35, 0.65, 0.15, 0.85];
        pos = cands.find((c) => !same.some((o) => Math.abs((o.pos || 0.5) - c) < 0.12));
        if (pos == null) pos = 0.5;
      } else if (pos > 1 && pos <= 100) pos = pos / 100;
      pos = Math.max(0.02, Math.min(0.98, pos));
      let w = kv.w != null ? Number(kv.w) : 0;
      if (!isFinite(w) || w < 0) w = 0;
      const opts = {};
      if (kind === 'window') opts.winType = kv.winType || windowTypes.DEFAULT_WINDOW_TYPE;
      store.addOpening(kind, wall, pos, w, opts);
      if (store.hooks && typeof store.hooks.afterOpeningChange === 'function') store.hooks.afterOpeningChange();
      else scene.updateRoom();
      const kindKey = kind === 'window' ? 'room.window' : (kind === 'door' ? 'room.door' : (kind === 'garage' ? 'room.garage' : 'room.roofWindow'));
      const wallLabel = wall === 'roof' ? i18n.t('room.roof') : i18n.t('room.wall.' + wall);
      return tf('ai.openingAdded', { kind: i18n.t(kindKey), wall: wallLabel, pos: Math.round(pos * 100) });
    }

    if (cmd === 'room') {
      const r = Object.assign({}, store.room);
      const kv = parseKV(args);
      if (Object.keys(kv).length) {
        if (kv.w != null) r.width = kv.w;
        if (kv.h != null) r.height = kv.h;
        if (kv.d != null) r.depth = kv.d;
      } else {
        const w = parseFloat(args[0]), h = parseFloat(args[1]), d = parseFloat(args[2]);
        if (!isNaN(w)) r.width = w;
        if (!isNaN(h)) r.height = h;
        if (!isNaN(d)) r.depth = d;
        if (isNaN(w) && isNaN(h) && isNaN(d)) return 'pokój: ' + r.width + '×' + r.height + '×' + r.depth + ' mm (room <w> <h> <d>)';
      }
      store.setRoom(r);
      const rw = $('room-w'), rh = $('room-h'), rd = $('room-d');
      if (rw) rw.value = r.width || '';
      if (rh) rh.value = r.height || '';
      if (rd) rd.value = r.depth || '';
      scene.updateGrid();
      scene.updateRoom();
      scene.buildScene();
      scene.applyHighlight();
      return 'pokój: ' + r.width + '×' + r.height + '×' + r.depth + ' mm';
    }

    if (cmd === 'sun' || cmd === 'north') {
      const s = Object.assign({}, store.sun);
      if (cmd === 'north') {
        const n = parseFloat(args[0]);
        if (isNaN(n)) return 'north <stopnie> (0=N, 90=E)';
        s.north = n;
      } else {
        if (args[0] === 'on' || args[0] === 'off') s.enabled = args[0] === 'on';
        else {
          const hour = parseFloat(args[0]);
          if (!isNaN(hour)) s.hour = Math.max(0, Math.min(24, hour));
          const day = parseFloat(args[1]);
          if (!isNaN(day)) s.day = Math.max(1, Math.min(365, day));
        }
      }
      store.setSun(s);
      const eh = $('sun-hour'), en = $('sun-north'), ee = $('sun-enabled');
      if (eh) eh.value = s.hour;
      if (en) en.value = s.north;
      if (ee) ee.checked = !!s.enabled;
      const hv = $('sun-hour-val');
      if (hv) { const hh = Math.floor(s.hour), mm = Math.round((s.hour - hh) * 60); hv.textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'); }
      withLightBusy(() => scene.updateSunSteps(), { key: 'sun', heavy: true });
      return 'słońce: ' + s.hour + ':00, północ ' + s.north + '°' + (s.enabled ? '' : ' (wył.)');
    }

    if (cmd === 'ceiling') {
      const cl = Object.assign({ enabled: false, variant: 'perimeter', color: 'warm', brightness: 75 }, store.ceilingLight || {});
      if (!args.length) return 'oświetlenie sufitowe: ' + (cl.enabled ? 'wł.' : 'wył.') + ', ' + cl.variant + ', ' + cl.color + ', ' + cl.brightness + '% (ceiling on|off [cove] [warm|white] [0-100])';
      args.forEach((a) => {
        const v = String(a).toLowerCase();
        if (v === 'on' || v === 'włącz' || v === 'wlacz') cl.enabled = true;
        else if (v === 'off' || v === 'wyłącz' || v === 'wylacz') cl.enabled = false;
        else if (v === 'perimeter' || v === 'obwodowe' || v === 'obwod' || v === 'cove' || v === 'karnisz' || v === 'line' || v === 'linia') cl.variant = 'perimeter';
        else if (v === 'warm' || v === 'ciepłe' || v === 'cieple') cl.color = 'warm';
        else if (v === 'white' || v === 'białe' || v === 'biale') cl.color = 'white';
        else if (isFinite(Number(v))) cl.brightness = Math.max(0, Math.min(100, Number(v)));
      });
      store.setCeilingLight(cl);
      syncCeilingLightUI();
      withLightBusy(() => scene.updateRoomSteps(), { key: 'ceiling', heavy: true });
      saveDraftSoon();
      return 'oświetlenie sufitowe: ' + (cl.enabled ? 'wł.' : 'wył.') + ', ' + cl.variant + ', ' + cl.color + ', ' + cl.brightness + '%';
    }

    // ruch kamery: up/down/left/right/far/near (kierunki zależne od patrzenia kamery)
    if (['up', 'down', 'left', 'right', 'far', 'near'].indexOf(cmd) >= 0) {
      const d = parseFloat(args[0]) || 0;
      const cam = scene.camera, tgt = scene.controls.target;
      const fwd = new THREE.Vector3().subVectors(tgt, cam.position); fwd.y = 0; fwd.normalize();
      const useXForward = Math.abs(fwd.x) >= Math.abs(fwd.z);
      const fwdSign = (useXForward ? fwd.x : fwd.z) >= 0 ? 1 : -1;
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
      const sideSign = (useXForward ? right.z : right.x) >= 0 ? 1 : -1;
      // wektor ruchu wzdłuż osi głównych świata (kamera tylko wybiera, która oś to lewo/prawo i przód/tył)
      let vec;
      if (cmd === 'up') vec = new THREE.Vector3(0, d, 0);
      else if (cmd === 'down') vec = new THREE.Vector3(0, -d, 0);
      else if (cmd === 'left') vec = useXForward ? new THREE.Vector3(0, 0, -sideSign * d) : new THREE.Vector3(-sideSign * d, 0, 0);
      else if (cmd === 'right') vec = useXForward ? new THREE.Vector3(0, 0, sideSign * d) : new THREE.Vector3(sideSign * d, 0, 0);
      else if (cmd === 'far') vec = useXForward ? new THREE.Vector3(fwdSign * d, 0, 0) : new THREE.Vector3(0, 0, fwdSign * d);
      else vec = useXForward ? new THREE.Vector3(-fwdSign * d, 0, 0) : new THREE.Vector3(0, 0, -fwdSign * d); // near
      // zaznaczony obiekt ma pierwszeństwo; kamera tylko gdy nic nie jest zaznaczone
      const el = store.getEl(store.selectedId);
      if (el) {
        // S574: up/down/left/right/far/near przesuwaja cale zaznaczenie jak drag mebla (grupa / multiSelect / pojedynczy)
        store.pushUndo('Przesunięcie');
        translateSelection(vec.x, vec.y, vec.z);
        return i18n.t('cmd.moved') + ' ' + cmd + ' ' + d;
      }
      if (cmd === 'far' || cmd === 'near') vec.multiplyScalar(-1); // kamera: far/near działają odwrotnie
      cam.position.add(vec);
      tgt.add(vec);
      scene.controls.update();
      return 'kamera ' + cmd + ' ' + d;
    }

    try {
      const fn = new Function('store', 'scene', 'templates', 'bom', 'api', 'ui', 'addElement', 'return (' + t + ');');
      const r = fn(store, scene, templates, bom, api, ui, addElement);
      return r === undefined ? '✓ ok' : String(r);
    } catch (err) {
      return i18n.t('cmd.error') + ': ' + err.message + ' — ' + i18n.t('cmd.helpHint');
    }
  }

  return runCommand;
}
