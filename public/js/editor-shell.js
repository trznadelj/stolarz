// editor-shell.js — wspolny szkielet edytorow 2D (kreator mebla, kuchni i szafy przesuwnej).
// Wspoldzielone helpery UI (tt, fieldRow, optionsHTML, naglowek/ramka edytora), eksport elewacji
// SVG/PNG, geometria sciany, usuwanie grupy i renderowanie widoku edytora. Zachowanie 1:1.
import { createSvgExporter } from './svg-export.js';

const $ = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);

export function createEditorShell(deps) {
  const T = deps.T;
  const esc = deps.esc;
  const fmt = deps.fmt;
  const store = deps.store || null;

  function tt(key, vars) {
    let s = T(key);
    Object.keys(vars || {}).forEach((k) => { s = s.split('{' + k + '}').join(String(vars[k])); });
    return s;
  }

  function fieldRow(label, id, val, min, max, step, unit, extra) {
    return '<label class="kd-field"><span>' + esc(label) + (unit ? ' (' + esc(unit) + ')' : '') + '</span><input id="' + id + '" type="number" value="' + fmt(val) + '"' +
      (min != null ? ' min="' + min + '"' : '') + (max != null ? ' max="' + max + '"' : '') + ' step="' + (step || 10) + '"' + (extra || '') + ' inputmode="decimal" enterkeyhint="done"></label>';
  }

  function optionsHTMLImpl(list, selected, strict) {
    return list.map((o) => {
      const eq = strict ? (o.value === selected) : (String(o.value) === String(selected));
      return '<option value="' + esc(o.value) + '"' + (eq ? ' selected' : '') + '>' + esc(o.label) + '</option>';
    }).join('');
  }
  function optionsHTML(list, selected) { return optionsHTMLImpl(list, selected, false); }
  function optionsHTMLStrict(list, selected) { return optionsHTMLImpl(list, selected, true); }

  function tabBtn(mobileTab, key, labelKey) {
    return '<button type="button" class="kd-tab' + (mobileTab === key ? ' active' : '') + '" data-kdtab="' + key + '">' + esc(T(labelKey)) + '</button>';
  }
  function editorTabsHTML(mobileTab) {
    return '<div class="kd-tabs" role="tablist">' + tabBtn(mobileTab, 'draw', 'kd.draw') + tabBtn(mobileTab, 'items', 'kd.items') + tabBtn(mobileTab, 'settings', 'kd.settings') + '</div>';
  }

  // Naglowek edytora (tytul + pasek akcji). Roznice per edytor przez opcje (ikona, klucze, przyciski).
  function editorHeadHTML(o) {
    const editing = !!o.editing;
    let s = '<div class="kd-head">' +
      '<div class="kd-title"><b>' + o.icon + ' ' + esc(T(o.titleKey)) + '</b><span class="kd-sub">' + esc(T(o.subtitleKey)) + (editing ? ' · ' + esc(T(o.editingKey)) : '') + '</span></div>' +
      '<div class="kd-actions">' + (o.preActions || '') +
      '<button type="button" class="kd-more-btn" title="' + esc(T('kd.more')) + '" aria-label="' + esc(T('kd.more')) + '">⋯</button>' +
      '<span class="kd-extra">' + (o.extra || []).map((b) => '<button type="button" id="' + b.id + '"' + (b.cls ? ' class="' + b.cls + '"' : '') + (b.hidden ? ' hidden' : '') + (b.titleKey ? ' title="' + esc(T(b.titleKey)) + '"' : '') + '>' + esc(T(b.key)) + '</button>').join('') + '</span>';
    if (o.svg) s += '<button type="button" id="' + o.svg.id + '"' + (o.svg.titleKey ? ' title="' + esc(T(o.svg.titleKey)) + '"' : '') + '>SVG</button>';
    if (o.png) s += '<button type="button" id="' + o.png.id + '"' + (o.png.titleKey ? ' title="' + esc(T(o.png.titleKey)) + '"' : '') + '>PNG</button>';
    if (o.insertHTML) s += o.insertHTML;
    else {
      const ins = o.insert;
      s += '<button type="button" id="' + ins.id + '" class="primary"' + (ins.editingAttr && editing ? ' data-editing="1"' : '') + '>' + (ins.plusPrefix && !editing ? '+ ' : '') + esc(editing && ins.applyKey ? T(ins.applyKey) : T(ins.key)) + '</button>';
    }
    s += '<button type="button" id="' + o.close.id + '" class="kd-close" title="' + esc(T(o.close.key)) + '">✕</button>' +
      '</div></div>';
    return s;
  }

  // Wspolny eksport elewacji: SVG (Blob) + PNG (canvas) z svg-export.js.
  function createExporter(o) {
    return createSvgExporter(Object.assign({
      name: () => (store && store.state && store.state.name) || 'projekt',
      fallbackName: 'projekt'
    }, o));
  }

  function wallGeom(wall, W, D, t) {
    if (wall === 'front') return { ox: W / 2 - t, oz: D / 2 - t, ux: -1, uz: 0, nx: 0, nz: -1, ry: 180 };
    // S694: kierunek „od lewej do prawej” jak patrzy osoba stojąca w pokoju na ścianę.
    // Lewa ściana: widz patrzy w -X → jego lewo to +Z (przód pokoju), prawo to -Z (tył).
    if (wall === 'left') return { ox: -W / 2 + t, oz: D / 2 - t, ux: 0, uz: -1, nx: 1, nz: 0, ry: -90 };
    // Prawa ściana: widz patrzy w +X → jego lewo to -Z (tył), prawo to +Z (przód).
    if (wall === 'right') return { ox: W / 2 - t, oz: -D / 2 + t, ux: 0, uz: 1, nx: -1, nz: 0, ry: 90 };
    return { ox: -W / 2 + t, oz: -D / 2 + t, ux: 1, uz: 0, nx: 0, nz: 1, ry: 0 };
  }

  function removeGroupElements(gids) {
    if (!gids || !gids.size) return;
    const removedIds = (store.state.elements || []).filter((e) => e.groupId && gids.has(e.groupId)).map((e) => e.id);
    const removedSet = new Set(removedIds);
    store.state.elements = (store.state.elements || []).filter((e) => !(e.groupId && gids.has(e.groupId)));
    store.state.groups = (store.state.groups || []).filter((g) => !gids.has(g.id));
    store.state.elements = store.state.elements.filter((e) => {
      if (e.type !== 'confirmat' && e.type !== 'eccentric' && e.type !== 'through') return true;
      if (!e.panelIds || !e.panelIds.length) return true;
      return !e.panelIds.some((pid) => removedSet.has(pid));
    });
  }

  function insertIntoProject(target, insertFn, closeFn, logTag) {
    try { insertFn(target); } catch (e) { console.error(logTag, e); return; }
    closeFn();
  }

  // Wspolny przebieg przerysowania edytora: przygotuj stan -> zapamietaj przewiniecie -> HTML -> podepnij -> przywroc.
  function renderEditor(o) {
    const ov = $(o.overlayId);
    if (!ov) return;
    const ctx = o.prepare ? o.prepare(ov) : null;
    if (ctx === false) return;
    const host = ov.querySelector('#' + o.editorId) || ov;
    const saved = o.saveScroll ? o.saveScroll(host, ov, ctx) : null;
    const html = o.html(ctx, ov, host);
    if (o.beforeSwap) o.beforeSwap(ctx, ov, host);
    host.innerHTML = html;
    if (o.bind) o.bind(host, ctx);
    if (o.restoreScroll) o.restoreScroll(host, ov, ctx, saved);
    if (o.afterSwap) o.afterSwap(host, ov, ctx);
  }

  // Wariant wallGeom z ustalona gruboscia sciany (edytory maja rozne WALL_T).
  function wallGeomFor(t) {
    return function (wall, W, D) { return wallGeom(wall, W, D, t); };
  }

  // Pasek statusu edytora: wspolny szkielet <div class="kd-status">, tresc przez callback (lista fragmentow HTML).
  function createStatusHTML(rowsFn) {
    return function (lay) {
      return '<div class="kd-status">' + (rowsFn(lay) || []).join('') + '</div>';
    };
  }

  // Ramka edytora: naglowek + opcjonalne zakladki/pasek krokow + 3-kolumnowe body (lewo/centrum/prawo).
  function editorPageHTML(o) {
    let s = (o.head || '') + (o.tabs || '');
    s += '<div class="kd-body kd-mtab-' + o.mobileTab + '">' +
      '<aside class="' + o.leftClass + '"' + (o.leftId ? ' id="' + o.leftId + '"' : '') + '>' + (o.left || '') + '</aside>' +
      '<div class="' + o.centerClass + '">' + (o.center || '') + '</div>' +
      '<aside class="' + o.rightClass + '"' + (o.rightId ? ' id="' + o.rightId + '"' : '') + '>' + (o.right || '') + '</aside>' +
      '</div>';
    return s;
  }

  // Wstawianie do projektu z edytora: cel (np. edytowana grupa), funkcja wstawiajaca, zamkniecie okna, tag logu.
  function createInsertFromUI(o) {
    return function insertFromUI() {
      const target = o.target ? o.target() : null;
      insertIntoProject(target, o.insert, o.close, o.tag);
    };
  }

  // Przerysowanie edytora z ustalonymi raz opcjami (cienki wrapper na renderEditor).
  function createRenderAll(o) {
    return function renderAll() { renderEditor(o); };
  }

  // Wczytanie przykladu: upewnij sie, ze model istnieje -> wypelnij -> przerysuj.
  function createLoadExample(o) {
    return function loadExample() {
      const cur = o.ensure ? o.ensure() : null;
      if (o.ensure && !cur) return;
      o.apply(cur);
      o.render();
    };
  }

  return {
    tt, fieldRow, optionsHTML, optionsHTMLStrict,
    tabBtn, editorTabsHTML, editorHeadHTML,
    createExporter, wallGeom, wallGeomFor, removeGroupElements, insertIntoProject, renderEditor,
    createStatusHTML, editorPageHTML, createInsertFromUI, createRenderAll, createLoadExample
  };
}
