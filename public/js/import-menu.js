// S413/S414: menu Plik → Eksport / import — import listy cięcia (CSV/TSV) i DXF płyt (2D).
// Handlery plików + toast/alert podsumowania; app.js tylko podpina inputy (limit linii app.js).
import * as store from './store.js';
import * as i18n from './i18n.js';
import * as importCutlist from './import-cutlist.js';
import * as dxfPanels from './dxf-panels.js';

export function readImportFile(file) {
  return (file && typeof file.text === 'function') ? file.text()
    : new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result || '')); fr.onerror = rej; fr.readAsText(file); });
}

export function importErrorsAlert(titleKey, errors, hooks) {
  if (!errors || !errors.length) return;
  const lines = errors.map((e) => i18n.t('cutlistImport.rowErr').split('{row}').join(String(e.row)).split('{msg}').join(e.message));
  const msg = i18n.t(titleKey) + '\n' + lines.slice(0, 14).join('\n');
  if (hooks && typeof hooks.alert === 'function') hooks.alert(msg);
  else if (typeof alert === 'function') alert(msg);
}

export function importCutlistFile(file, hooks) {
  const h = hooks || {};
  const toast = h.toast || (() => {});
  if (/\.(xlsx|xls)$/i.test(String((file && file.name) || ''))) { toast(i18n.t('cutlistImport.xlsx')); return Promise.resolve(null); }
  return readImportFile(file).then((txt) => {
    const prepared = importCutlist.prepareCutlist(txt);
    let res = null;
    if (prepared.items.length) {
      store.pushUndo(i18n.t('cutlistImport.undo'));
      res = importCutlist.applyCutlistImport(prepared);
      store.setSelectedId(null); store.setMultiSelect([]); store.setSelectedSegment(null);
      if (typeof h.afterStateChange === 'function') h.afterStateChange();
      toast(i18n.t('cutlistImport.toast').replace('{n}', String(res.elements)).replace('{m}', String(prepared.items.length)));
    } else {
      toast(i18n.t('cutlistImport.err.empty'));
    }
    importErrorsAlert('cutlistImport.errorsTitle', prepared.errors, h);
    return res;
  }).catch(() => { toast(i18n.t('cutlistImport.err.empty')); return null; });
}

export function importDxfPanelsFile(file, hooks) {
  const h = hooks || {};
  const toast = h.toast || (() => {});
  return readImportFile(file).then((txt) => {
    const parsed = dxfPanels.parseDxfPanels(txt);
    const cnt = parsed.counts || {};
    if (!parsed.panels.length) { toast(i18n.t('dxfPanels.err.empty')); return null; }
    store.pushUndo(i18n.t('dxfPanels.undo'));
    const res = dxfPanels.applyDxfPanels(parsed);
    store.setSelectedId(null); store.setMultiSelect([]); store.setSelectedSegment(null);
    if (typeof h.afterStateChange === 'function') h.afterStateChange();
    let msg = i18n.t('dxfPanels.toast').replace('{n}', String(res.elements));
    const skipA = (cnt.arcs || 0) + (cnt.circles || 0), skipL = (cnt.openLines || 0) + (cnt.openPolylines || 0), skipO = (cnt.ignored || 0) + (cnt.splines || 0);
    if (skipA + skipL + skipO > 0) msg += ' · ' + i18n.t('dxfPanels.skipped').replace('{a}', String(skipA)).replace('{l}', String(skipL)).replace('{o}', String(skipO));
    if (parsed.units && parsed.units !== 4 && parsed.scale !== 1) msg += ' · ' + i18n.t('dxfPanels.units').replace('{u}', String(parsed.units)).replace('{s}', String(parsed.scale));
    toast(msg);
    return res;
  }).catch(() => { toast(i18n.t('dxfPanels.err.empty')); return null; });
}

// Podpina inputy plików (menu Plik → Eksport / import). Zwraca liczbę podpiętych.
export function bindImportMenu(hooks) {
  const h = hooks || {};
  const bind = (id, fn) => {
    const inp = (typeof document !== 'undefined') ? document.getElementById(id) : null;
    if (!inp) return 0;
    inp.onchange = (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) fn(f, h); };
    return 1;
  };
  return bind('file-import-cutlist', importCutlistFile) + bind('file-import-dxf-panels', importDxfPanelsFile);
}
