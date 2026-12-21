// photo-quote-ui.js — okno „Wycena ze zdjęcia (eksperymentalne)”.
// Warstwa DOM: wybór zdjęcia, ustawienia AI (BYOK w localStorage), analiza, edytowalna tabela
// modułów, dopasowanie do ściany, prowizoryczna wycena i opcjonalne wstawienie kuchni do projektu.
// Logika (prompt, walidacja, wycena) jest w photo-quote.js — testowalna bez DOM i sieci.
import * as pq from './photo-quote.js';
import * as i18n from './i18n.js';
import { showBusy, hideBusy } from './busy.js';

const $ = (id) => document.getElementById(id);

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function t(key, vars) {
  let s = i18n.t(key);
  if (vars) {
    Object.keys(vars).forEach((k) => { s = s.split('{' + k + '}').join(String(vars[k])); });
  }
  return s;
}

function fmtNum(n, digits) {
  const d = digits == null ? 1 : digits;
  const v = Number(n);
  if (!Number.isFinite(v)) return '';
  const loc = i18n.getLang() === 'en' ? 'en-GB' : 'pl-PL';
  return v.toLocaleString(loc, { minimumFractionDigits: 0, maximumFractionDigits: d });
}

function money(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  const loc = i18n.getLang() === 'en' ? 'en-GB' : 'pl-PL';
  return v.toLocaleString(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + i18n.t('quote.currency');
}

function fmtCmVal(mm) {
  const cm = Math.round((Number(mm) || 0) / 10 * 10) / 10;
  return String(cm);
}

function cmFromMm(mm) { return Math.round((Number(mm) || 0) / 10 * 10) / 10; }

const state = {
  bound: false,
  initing: false,
  modules: [],
  meta: { assumptions: [], issues: [], needs_better_photo: false, warnings: [] },
  modelWallMm: null,
  wallWidthMm: null,
  photoDataUrl: '',
  photoName: '',
  showTable: false,
  quote: null,
  quoteVisible: false,
  analyzing: false,
  materialId: null,
  callbacks: {}
};

function getMaterials() {
  try {
    const fn = state.callbacks.getMaterials;
    const list = typeof fn === 'function' ? fn() : [];
    return Array.isArray(list) && list.length ? list : [pq.DEFAULT_MATERIAL];
  } catch (e) { return [pq.DEFAULT_MATERIAL]; }
}

function currentMaterial() {
  const list = getMaterials();
  return list.find((m) => m && m.id === state.materialId) || list.find((m) => m && m.id === 'm-white18') || pq.DEFAULT_MATERIAL;
}

function setStatus(msg, kind) {
  const el = $('pq-status');
  if (!el) return;
  el.textContent = msg || '';
  el.className = 'pq-status' + (kind ? ' pq-status-' + kind : '');
}

function setQuoteStatus(msg, kind) {
  const el = $('pq-insert-status');
  if (!el) return;
  el.textContent = msg || '';
  el.className = 'pq-insert-status' + (kind ? ' pq-status-' + kind : '');
}

function setAnalyzeBusy(busy) {
  const btn = $('pq-analyze');
  if (!btn) return;
  btn.disabled = !!busy;
  btn.textContent = busy ? t('pq.analyzing') : t('pq.analyze');
}

// ── Ustawienia AI (BYOK) ──────────────────────────────────────────────
function populateModelList(presetId) {
  const dl = $('pq-model-list');
  if (!dl) return;
  const preset = presetId ? pq.presetById(presetId) : null;
  const seen = new Set();
  const names = [];
  (preset ? preset.models : []).concat(pq.MODEL_SUGGESTIONS).forEach((m) => {
    if (m && !seen.has(m)) { seen.add(m); names.push(m); }
  });
  dl.innerHTML = names.map((m) => '<option value="' + esc(m) + '"></option>').join('');
}

function fillSettingsInputs(settings) {
  const s = settings || pq.DEFAULT_SETTINGS;
  const base = $('pq-api-base');
  const model = $('pq-api-model');
  const key = $('pq-api-key');
  const presetSel = $('pq-api-preset');
  if (base) base.value = s.baseUrl || pq.DEFAULT_SETTINGS.baseUrl;
  if (model) model.value = s.model || pq.DEFAULT_SETTINGS.model;
  if (key) key.value = s.apiKey || '';
  const preset = pq.findPresetByBaseUrl(base ? base.value : s.baseUrl);
  if (presetSel) presetSel.value = preset ? preset.id : 'custom';
  populateModelList(preset ? preset.id : null);
}

function readSettingsInputs() {
  const base = $('pq-api-base');
  const model = $('pq-api-model');
  const key = $('pq-api-key');
  return {
    baseUrl: base ? String(base.value || '').trim() : '',
    model: model ? String(model.value || '').trim() : '',
    apiKey: key ? String(key.value || '').trim() : ''
  };
}

function onPresetChange() {
  const sel = $('pq-api-preset');
  if (!sel) return;
  const preset = pq.presetById(sel.value);
  if (!preset) { populateModelList(null); return; }
  const base = $('pq-api-base');
  const model = $('pq-api-model');
  if (base) base.value = preset.baseUrl;
  if (model && (!model.value || pq.MODEL_SUGGESTIONS.indexOf(model.value) >= 0 || (pq.presetById('deepseek').models.indexOf(model.value) >= 0) || (pq.presetById('openrouter').models.indexOf(model.value) >= 0))) {
    model.value = preset.models[0] || model.value;
  }
  populateModelList(preset.id);
}

function onBaseInput() {
  const base = $('pq-api-base');
  const sel = $('pq-api-preset');
  if (!base || !sel) return;
  const preset = pq.findPresetByBaseUrl(base.value);
  sel.value = preset ? preset.id : 'custom';
  populateModelList(preset ? preset.id : null);
}

function onSaveSettings() {
  const saved = pq.saveSettings(readSettingsInputs());
  fillSettingsInputs(saved);
  const st = $('pq-api-status');
  if (st) st.textContent = t('pq.apiSaved');
  setStatus('', '');
}

function onClearKey() {
  pq.clearApiKey();
  const key = $('pq-api-key');
  if (key) key.value = '';
  const st = $('pq-api-status');
  if (st) st.textContent = t('pq.apiCleared');
}

// ── Zdjęcie ───────────────────────────────────────────────────────────
function shrinkDataUrl(dataUrl, maxDim) {
  return new Promise((resolve) => {
    try {
      if (typeof Image === 'undefined') { resolve(dataUrl); return; }
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width || 0;
          const h = img.naturalHeight || img.height || 0;
          const limit = maxDim || 1600;
          if (!w || !h || Math.max(w, h) <= limit) { resolve(dataUrl); return; }
          const scale = limit / Math.max(w, h);
          const cw = Math.max(1, Math.round(w * scale));
          const ch = Math.max(1, Math.round(h * scale));
          const canvas = document.createElement('canvas');
          canvas.width = cw; canvas.height = ch;
          const ctx = canvas.getContext('2d');
          if (!ctx) { resolve(dataUrl); return; }
          ctx.drawImage(img, 0, 0, cw, ch);
          const out = canvas.toDataURL('image/jpeg', 0.85);
          resolve(out && out.indexOf('data:image/') === 0 ? out : dataUrl);
        } catch (e) { resolve(dataUrl); }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    } catch (e) { resolve(dataUrl); }
  });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    try {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ''));
      r.onerror = () => reject(new Error('read_error'));
      r.readAsDataURL(file);
    } catch (e) { reject(e); }
  });
}

function onFileChange(e) {
  const input = e && e.target;
  const file = input && input.files && input.files[0];
  if (!file) return;
  if (file.type && !/^image\//i.test(file.type)) {
    setStatus(t('pq.errImage'), 'error');
    return;
  }
  state.photoName = file.name || 'photo';
  const nameEl = $('pq-file-name');
  if (nameEl) { nameEl.textContent = state.photoName; nameEl.removeAttribute('data-i18n'); }
  setStatus('', '');
  readFileAsDataUrl(file).then((url) => shrinkDataUrl(url, 1600)).then((url) => {
    if (!url || url.indexOf('data:image/') !== 0) { setStatus(t('pq.errImage'), 'error'); return; }
    state.photoDataUrl = url;
    const img = $('pq-preview');
    const wrap = $('pq-preview-wrap');
    if (img) img.src = url;
    if (wrap) wrap.classList.remove('hidden');
    setStatus('', '');
  }).catch(() => { setStatus(t('pq.errImage'), 'error'); });
}

function selectedCondition() {
  const r = document.querySelector('input[name="pq-condition"]:checked');
  return r && r.value === 'renovation' ? 'renovation' : 'ready';
}

function parseWallInput() {
  const el = $('pq-wall');
  if (!el) return null;
  const raw = String(el.value || '').trim().replace(',', '.');
  if (!raw) return null;
  const cm = Number(raw);
  if (!Number.isFinite(cm) || cm <= 0) return null;
  return Math.round(cm * 10);
}

function syncWallFromInput() {
  const inputWall = parseWallInput();
  state.wallWidthMm = inputWall || state.modelWallMm || null;
  updateDerivedViews();
}

// ── Analiza ───────────────────────────────────────────────────────────
function errorMessage(res) {
  if (!res) return t('pq.errParse');
  const err = String(res.error || '');
  if (err === 'http_401' || err === 'http_403') return t('pq.errAuth', { status: res.status || err.split('_')[1] });
  if (err === 'network') return t('pq.errNetwork');
  if (err.indexOf('http_') === 0) return t('pq.errApi', { msg: res.message || err });
  if (err === 'parse_error' || err === 'invalid_schema' || err === 'empty_response' || err === 'bad_api_json') return t('pq.errParse');
  return t('pq.errApi', { msg: res.message || err || '' });
}

async function onAnalyze() {
  if (state.analyzing) return;
  if (!state.photoDataUrl) { setStatus(t('pq.needPhoto'), 'error'); return; }
  const settings = pq.saveSettings(readSettingsInputs());
  fillSettingsInputs(settings);
  if (!settings.apiKey) {
    setStatus(t('pq.needKey'), 'error');
    const adv = $('pq-advanced');
    if (adv) adv.open = true;
    const keyEl = $('pq-api-key');
    if (keyEl && keyEl.focus) keyEl.focus();
    state.showTable = true;
    renderAll();
    return;
  }
  const inputWall = parseWallInput();
  state.analyzing = true;
  setAnalyzeBusy(true);
  setStatus(t('pq.analyzing'), 'info');
  showBusy(t('pq.analyzing'), { percent: null });
  try {
    const res = await pq.requestPhotoQuote({
      photoDataUrl: state.photoDataUrl,
      widthMm: inputWall || undefined,
      condition: selectedCondition(),
      baseUrl: settings.baseUrl,
      model: settings.model,
      apiKey: settings.apiKey,
      lang: i18n.getLang()
    });
    if (!res || !res.ok) {
      setStatus(errorMessage(res), 'error');
      if (res && res.error === 'no_api_key') {
        const adv = $('pq-advanced');
        if (adv) adv.open = true;
        state.showTable = true;
        renderAll();
      }
      return;
    }
    showBusy(t('busy.quote.reading'), { percent: 90 });
    const data = res.data || {};
    state.modules = Array.isArray(data.modules) ? data.modules.map((m) => Object.assign({}, m)) : [];
    state.meta = {
      assumptions: data.assumptions || [],
      issues: data.issues || [],
      needs_better_photo: !!data.needs_better_photo,
      warnings: data.warnings || []
    };
    state.modelWallMm = data.wall_width_mm || null;
    state.wallWidthMm = inputWall || state.modelWallMm || null;
    state.showTable = true;
    state.quoteVisible = false;
    state.quote = null;
    setQuoteStatus('', '');
    renderAll();
    setStatus(t('pq.done', { n: state.modules.length }), 'ok');
  } catch (e) {
    setStatus(t('pq.errApi', { msg: String((e && e.message) || e) }), 'error');
  } finally {
    hideBusy();
    state.analyzing = false;
    setAnalyzeBusy(false);
  }
}

// ── Tabela modułów ────────────────────────────────────────────────────
function nextModuleId() {
  const used = new Set(state.modules.map((m) => m && m.id));
  let i = state.modules.length + 1;
  while (used.has('m' + i)) i++;
  return 'm' + i;
}

function addModuleRow() {
  state.modules.push({
    id: nextModuleId(), type: 'base_door', width_mm: 600, height_mm: 720,
    doors: 1, drawers: 0, front_style: 'unknown', material_guess: '', confidence: 0.5, notes: ''
  });
  state.showTable = true;
  renderAll();
  const wrap = $('pq-table-wrap');
  if (wrap && wrap.scrollIntoView) { try { wrap.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
}

function deleteModuleRow(index) {
  if (!(index >= 0 && index < state.modules.length)) return;
  state.modules.splice(index, 1);
  renderAll();
}

function optionsHtml(values, selected, labelKeyPrefix) {
  return values.map((v) => {
    const label = t(labelKeyPrefix + v);
    return '<option value="' + esc(v) + '"' + (v === selected ? ' selected' : '') + '>' + esc(label) + '</option>';
  }).join('');
}

function confidenceBadgeHtml(m) {
  const ok = pq.confidenceIsOk(m);
  return '<span class="pq-badge ' + (ok ? 'ok' : 'check') + '">' + (ok ? '✓' : '⚠') + ' ' + esc(t(ok ? 'pq.confident' : 'pq.check')) + '</span>';
}

function renderTable() {
  const wrap = $('pq-table-wrap');
  const empty = $('pq-result-empty');
  const hasTable = state.showTable || state.modules.length > 0;
  if (empty) empty.classList.toggle('hidden', hasTable || hasMeta());
  if (wrap) wrap.classList.toggle('hidden', !hasTable);
  if (!hasTable) return;
  const tbody = $('pq-modules');
  if (!tbody) return;
  if (!state.modules.length) {
    tbody.innerHTML = '<tr class="pq-empty-row"><td colspan="8">' + esc(t('pq.noModules')) + '</td></tr>';
    return;
  }
  tbody.innerHTML = state.modules.map((m, i) => {
    const ok = pq.confidenceIsOk(m);
    const confPct = Math.round((Number(m.confidence) || 0) * 100);
    return '<tr data-index="' + i + '" class="' + (ok ? 'pq-row' : 'pq-row pq-row-check') + '">' +
      '<td><select data-field="type" data-index="' + i + '" aria-label="' + esc(t('pq.col.type')) + '">' + optionsHtml(pq.MODULE_TYPES, m.type, 'pq.type.') + '</select></td>' +
      '<td><input type="number" data-field="width" data-index="' + i + '" min="10" max="400" step="0.5" inputmode="decimal" value="' + esc(fmtCmVal(m.width_mm)) + '" aria-label="' + esc(t('pq.col.width')) + '"></td>' +
      '<td><input type="number" data-field="doors" data-index="' + i + '" min="0" max="4" step="1" inputmode="numeric" value="' + esc(String(m.doors)) + '" aria-label="' + esc(t('pq.col.doors')) + '"></td>' +
      '<td><input type="number" data-field="drawers" data-index="' + i + '" min="0" max="8" step="1" inputmode="numeric" value="' + esc(String(m.drawers)) + '" aria-label="' + esc(t('pq.col.drawers')) + '"></td>' +
      '<td><select data-field="front_style" data-index="' + i + '" aria-label="' + esc(t('pq.col.style')) + '">' + optionsHtml(pq.FRONT_STYLES, m.front_style, 'pq.style.') + '</select></td>' +
      '<td><div class="pq-conf-wrap"><input type="number" data-field="confidence" data-index="' + i + '" min="0" max="100" step="5" inputmode="numeric" value="' + confPct + '" aria-label="' + esc(t('pq.col.confidence')) + '">' + confidenceBadgeHtml(m) + '</div></td>' +
      '<td><input type="text" data-field="notes" data-index="' + i + '" value="' + esc(m.notes || m.material_guess || '') + '" placeholder="' + esc(t('pq.notesPh')) + '" maxlength="240" aria-label="' + esc(t('pq.col.notes')) + '"></td>' +
      '<td><button type="button" class="pq-del" data-action="del" data-index="' + i + '" title="' + esc(t('pq.removeRow')) + '" aria-label="' + esc(t('pq.removeRow')) + '">🗑</button></td>' +
      '</tr>';
  }).join('');
}

function updateModuleFromField(i, field, value) {
  const m = state.modules[i];
  if (!m) return false;
  if (field === 'type') {
    if (pq.MODULE_TYPES.indexOf(value) >= 0) m.type = value; else return false;
  } else if (field === 'width') {
    const cm = Number(String(value).replace(',', '.'));
    if (!Number.isFinite(cm) || cm <= 0) return false;
    m.width_mm = Math.max(100, Math.min(40000, Math.round(cm * 10)));
  } else if (field === 'doors') {
    const n = Number(value);
    if (!Number.isFinite(n)) return false;
    m.doors = Math.max(0, Math.min(4, Math.round(n)));
  } else if (field === 'drawers') {
    const n = Number(value);
    if (!Number.isFinite(n)) return false;
    m.drawers = Math.max(0, Math.min(8, Math.round(n)));
  } else if (field === 'front_style') {
    if (pq.FRONT_STYLES.indexOf(value) >= 0) m.front_style = value; else return false;
  } else if (field === 'confidence') {
    const n = Number(value);
    if (!Number.isFinite(n)) return false;
    m.confidence = Math.max(0, Math.min(1, Math.round(n) / 100));
  } else if (field === 'notes') {
    m.notes = String(value == null ? '' : value).slice(0, 240);
  } else return false;
  return true;
}

function updateBadgeInRow(row, m) {
  if (!row) return;
  const badge = row.querySelector('.pq-badge');
  if (!badge) return;
  const ok = pq.confidenceIsOk(m);
  badge.className = 'pq-badge ' + (ok ? 'ok' : 'check');
  badge.textContent = (ok ? '✓ ' : '⚠ ') + t(ok ? 'pq.confident' : 'pq.check');
  row.classList.toggle('pq-row-check', !ok);
}

function onTableInput(e) {
  const target = e && e.target;
  const field = target && target.dataset && target.dataset.field;
  if (!field || field === 'type' || field === 'front_style') return;
  const i = Number(target.dataset.index);
  const m = state.modules[i];
  if (!m) return;
  if (updateModuleFromField(i, field, target.value)) {
    if (field === 'confidence') updateBadgeInRow(target.closest ? target.closest('tr') : null, m);
    if (field !== 'notes') updateDerivedViews();
  }
}

function onTableChange(e) {
  const target = e && e.target;
  const field = target && target.dataset && target.dataset.field;
  if (!field) return;
  const i = Number(target.dataset.index);
  const m = state.modules[i];
  if (!m) return;
  updateModuleFromField(i, field, target.value);
  if (field === 'width') target.value = fmtCmVal(m.width_mm);
  else if (field === 'doors') target.value = String(m.doors);
  else if (field === 'drawers') target.value = String(m.drawers);
  else if (field === 'confidence') {
    target.value = String(Math.round((Number(m.confidence) || 0) * 100));
    updateBadgeInRow(target.closest ? target.closest('tr') : null, m);
  }
  updateDerivedViews();
}

function onTableClick(e) {
  const btn = e && e.target && e.target.closest ? e.target.closest('button[data-action="del"]') : null;
  if (!btn) return;
  deleteModuleRow(Number(btn.dataset.index));
}

// ── Podsumowanie szerokości i dopasowanie do ściany ───────────────────
function renderSummary() {
  const el = $('pq-sum');
  if (!el) return;
  const sum = pq.runWidthMm(state.modules);
  const wall = state.wallWidthMm;
  const delta = pq.widthDelta(state.modules, wall);
  const parts = [];
  parts.push('<span class="pq-sum-item">' + esc(t('pq.sumModules', { cm: fmtNum(cmFromMm(sum), 1), n: state.modules.length })) + '</span>');
  if (wall) {
    const wallText = state.modelWallMm && !parseWallInput()
      ? t('pq.sumWallEst', { cm: fmtNum(cmFromMm(wall), 1) })
      : t('pq.sumWall', { cm: fmtNum(cmFromMm(wall), 1) });
    parts.push('<span class="pq-sum-item">' + esc(wallText) + '</span>');
    if (state.modules.length) {
      const sign = delta.diffPct > 0 ? '+' : '';
      const pct = sign + fmtNum(delta.diffPct, 1) + '%';
      parts.push('<span class="pq-sum-diff ' + (delta.exceeds ? 'warn' : 'ok') + '">' + esc(t('pq.sumDiff', { pct })) + '</span>');
    }
  } else {
    parts.push('<span class="pq-sum-note">' + esc(t('pq.sumNoWall')) + '</span>');
  }
  el.innerHTML = parts.join(' ');
}

function renderWallHint() {
  const hint = $('pq-wall-hint');
  const text = $('pq-wall-hint-text');
  if (!hint) return;
  const wall = state.wallWidthMm;
  const delta = pq.widthDelta(state.modules, wall);
  const show = !!wall && state.modules.length > 0 && delta.exceeds;
  hint.classList.toggle('hidden', !show);
  if (show && text) {
    text.textContent = t('pq.wallHint', { pct: fmtNum(Math.abs(delta.diffPct), 1) });
  }
}

function onFitWall() {
  if (!state.wallWidthMm || !state.modules.length) return;
  const res = pq.scaleModulesToWall(state.modules, state.wallWidthMm);
  state.modules = res.modules;
  state.showTable = true;
  renderAll();
  setStatus(t('pq.fitDone'), 'ok');
}

// ── Meta (założenia / uwagi) ──────────────────────────────────────────
function listHtml(titleKey, items) {
  if (!items || !items.length) return '';
  return '<div class="pq-meta-block"><div class="pq-meta-title">' + esc(t(titleKey)) + '</div><ul>' +
    items.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>';
}

function hasMeta() {
  const m = state.meta;
  return !!(m.needs_better_photo || (m.assumptions && m.assumptions.length) || (m.issues && m.issues.length));
}

function renderMeta() {
  const box = $('pq-meta');
  if (!box) return;
  let html = '';
  if (state.meta.needs_better_photo) {
    html += '<div class="pq-warning">⚠ ' + esc(t('pq.betterPhoto')) + '</div>';
  }
  html += listHtml('pq.assumptions', state.meta.assumptions);
  html += listHtml('pq.issues', state.meta.issues);
  box.innerHTML = html;
  box.classList.toggle('hidden', !html);
}

// ── Wycena ────────────────────────────────────────────────────────────
function populateMaterialSelect() {
  const sel = $('pq-material');
  if (!sel) return;
  const list = getMaterials();
  const boards = list.filter((m) => m && Math.abs(Number(m.thickness || 18) - 18) < 0.01);
  const opts = boards.length ? boards : list;
  const ids = opts.map((m) => m.id);
  if (!state.materialId || ids.indexOf(state.materialId) < 0) {
    state.materialId = ids.indexOf('m-white18') >= 0 ? 'm-white18' : (ids[0] || null);
  }
  sel.innerHTML = opts.map((m) => '<option value="' + esc(m.id) + '"' + (m.id === state.materialId ? ' selected' : '') + '>' +
    esc(m.name || m.id) + ' · ' + esc(String(m.thickness || 18)) + ' mm</option>').join('');
  if (state.materialId) sel.value = state.materialId;
}

function renderQuoteSection() {
  const sec = $('pq-quote-section');
  if (!sec) return;
  sec.classList.toggle('hidden', !(state.showTable || state.modules.length > 0));
  const btn = $('pq-insert');
  if (btn) btn.disabled = !state.modules.length || typeof state.callbacks.onInsertProject !== 'function';
}

function renderQuote() {
  const box = $('pq-quote');
  if (!box) return;
  if (!state.quoteVisible) { box.innerHTML = ''; return; }
  if (!state.modules.length) { box.innerHTML = '<p class="pq-empty">' + esc(t('pq.quoteEmpty')) + '</p>'; state.quote = null; return; }
  const q = pq.computePhotoQuote(state.modules, { material: currentMaterial() });
  state.quote = q;
  box.innerHTML = quoteHtml(q);
}

function unitLabel(unit) {
  if (unit === 'm2') return t('pq.unit.m2');
  if (unit === 'pcs') return t('pq.unit.pcs');
  if (unit === 'set') return t('pq.unit.set');
  if (unit === 'h') return t('pq.unit.h');
  return unit;
}

function quoteSectionHtml(sectionId, labelKey) {
  const q = state.quote;
  const items = q.items.filter((it) => it.section === sectionId);
  const total = q.sections[sectionId] || 0;
  if (!items.length) return '';
  return '<div class="pq-qgroup" data-section="' + esc(sectionId) + '">' +
    '<div class="pq-qhead"><span>' + esc(t(labelKey)) + '</span><b>' + esc(money(total)) + '</b></div>' +
    '<table class="pq-qtable"><thead><tr>' +
    '<th>' + esc(t('quote.col.item')) + '</th><th class="pq-num">' + esc(t('quote.col.qty')) + '</th>' +
    '<th class="pq-num">' + esc(t('quote.col.price')) + '</th><th class="pq-num">' + esc(t('quote.col.amount')) + '</th>' +
    '</tr></thead><tbody>' +
    items.map((it) => {
      const qty = it.qty > 0 ? fmtNum(it.qty, 2) + ' ' + unitLabel(it.unit) : '—';
      return '<tr><td>' + esc(t('pq.quote.' + it.key)) + '</td>' +
        '<td class="pq-num">' + esc(qty) + '</td>' +
        '<td class="pq-num">' + esc(money(it.unitPrice)) + '</td>' +
        '<td class="pq-num"><b>' + esc(money(it.amount)) + '</b></td></tr>';
    }).join('') +
    '</tbody></table></div>';
}

function quoteHtml(q) {
  const tt = q.totals;
  let html = '<div class="pq-quote-head">' +
    '<h3>' + esc(t('pq.quoteTitle')) + '</h3>' +
    '<p class="pq-disclaimer">⚠ ' + esc(t('pq.quoteDisclaimer')) + '</p>' +
    '<p class="pq-quote-assume">' + esc(t('pq.quoteAssumptions')) + '</p>' +
    '</div>';
  html += '<div class="pq-qgroups">' +
    quoteSectionHtml('materials', 'quote.group.materials') +
    quoteSectionHtml('fittings', 'quote.group.fittings') +
    quoteSectionHtml('labor', 'quote.group.labor') +
    '</div>';
  html += '<div class="pq-totals">';
  html += '<div class="pq-total-card"><span>' + esc(t('price.direct')) + '</span><b>' + esc(money(tt.direct)) + '</b></div>';
  html += '<div class="pq-total-card"><span>' + esc(t('price.margin')) + ' (' + esc(String(tt.marginPct)) + '%)</span><b>+' + esc(money(tt.margin)) + '</b></div>';
  if (tt.discountPct > 0) {
    html += '<div class="pq-total-card"><span>' + esc(t('quote.sum.netBeforeDiscount')) + '</span><b>' + esc(money(tt.netBeforeDiscount)) + '</b></div>';
    html += '<div class="pq-total-card"><span>' + esc(t('price.discount')) + ' (' + esc(String(tt.discountPct)) + '%)</span><b>−' + esc(money(tt.discount)) + '</b></div>';
  }
  html += '<div class="pq-total-card"><span>' + esc(t('price.net')) + '</span><b>' + esc(money(tt.net)) + '</b></div>';
  html += '<div class="pq-total-card"><span>' + esc(t('price.vat')) + ' (' + esc(String(tt.vatPct)) + '%)</span><b>' + esc(money(tt.vat)) + '</b></div>';
  html += '<div class="pq-total-card pq-total-main"><span>' + esc(t('price.gross')) + '</span><b>' + esc(money(tt.gross)) + '</b></div>';
  html += '</div>';
  return html;
}

function onMaterialChange() {
  const sel = $('pq-material');
  if (!sel) return;
  state.materialId = sel.value;
  if (state.quoteVisible) renderQuote();
}

function onRecalc() {
  state.quoteVisible = true;
  renderQuote();
  const box = $('pq-quote');
  if (box && box.scrollIntoView) { try { box.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
}

function updateDerivedViews() {
  renderSummary();
  renderWallHint();
  syncInsertButton();
  if (state.quoteVisible) renderQuote();
}

function syncInsertButton() {
  const btn = $('pq-insert');
  if (btn) btn.disabled = !state.modules.length || typeof state.callbacks.onInsertProject !== 'function';
}

function onInsert() {
  if (!state.modules.length || typeof state.callbacks.onInsertProject !== 'function') return;
  try {
    const res = state.callbacks.onInsertProject(state.modules.map((m) => Object.assign({}, m)), {
      materialId: state.materialId,
      wallWidthMm: state.wallWidthMm
    });
    const groups = res && res.groups != null ? res.groups : 0;
    const elements = res && res.elements != null ? res.elements : 0;
    const skipped = res && res.skipped != null ? res.skipped : 0;
    let msg = t('pq.inserted', { groups, elements });
    if (skipped > 0) msg += ' ' + t('pq.insertSkipped', { n: skipped });
    setQuoteStatus(msg, 'ok');
    setStatus(msg, 'ok');
  } catch (e) {
    setQuoteStatus(t('pq.insertErr'), 'error');
    setStatus(t('pq.insertErr'), 'error');
  }
}

// ── Render całości ────────────────────────────────────────────────────
function renderEmpty() {
  const el = $('pq-result-empty');
  if (!el) return;
  el.classList.toggle('hidden', (state.showTable || state.modules.length > 0) || hasMeta());
}

function renderAll() {
  renderEmpty();
  renderMeta();
  renderTable();
  updateDerivedViews();
  renderQuoteSection();
}

export function open() {
  const ov = $('overlay-photo-quote');
  if (!ov) return;
  ov.classList.remove('hidden');
  fillSettingsInputs(pq.loadSettings());
  populateMaterialSelect();
  renderAll();
}

export function close() {
  const ov = $('overlay-photo-quote');
  if (ov) ov.classList.add('hidden');
}

function bindEvents() {
  const file = $('pq-file');
  if (file) file.addEventListener('change', onFileChange);
  const wall = $('pq-wall');
  if (wall) wall.addEventListener('input', syncWallFromInput);
  const analyze = $('pq-analyze');
  if (analyze) analyze.onclick = onAnalyze;
  const preset = $('pq-api-preset');
  if (preset) preset.onchange = onPresetChange;
  const base = $('pq-api-base');
  if (base) base.addEventListener('input', onBaseInput);
  const save = $('pq-api-save');
  if (save) save.onclick = onSaveSettings;
  const clear = $('pq-api-clear');
  if (clear) clear.onclick = onClearKey;
  const add = $('pq-add-row');
  if (add) add.onclick = addModuleRow;
  const addManual = $('pq-add-manual');
  if (addManual) addManual.onclick = addModuleRow;
  const tbody = $('pq-modules');
  if (tbody) {
    tbody.addEventListener('input', onTableInput);
    tbody.addEventListener('change', onTableChange);
    tbody.addEventListener('click', onTableClick);
  }
  const fit = $('pq-fit-wall');
  if (fit) fit.onclick = onFitWall;
  const material = $('pq-material');
  if (material) material.onchange = onMaterialChange;
  const recalc = $('pq-recalc');
  if (recalc) recalc.onclick = onRecalc;
  const insert = $('pq-insert');
  if (insert) insert.onclick = onInsert;
  const langSel = $('lang-select');
  if (langSel) langSel.addEventListener('change', () => {
    populateModelList(($('pq-api-preset') && $('pq-api-preset').value) || null);
    populateMaterialSelect();
    setAnalyzeBusy(state.analyzing);
    const apiSt = $('pq-api-status');
    if (apiSt) apiSt.textContent = '';
    setQuoteStatus('', '');
    setStatus(state.analyzing ? t('pq.analyzing') : '', state.analyzing ? 'info' : '');
    renderAll();
  });
}

export function init(opts) {
  state.callbacks = opts || {};
  if (state.bound) return api;
  if (!$('overlay-photo-quote')) return api;
  state.bound = true;
  bindEvents();
  fillSettingsInputs(pq.loadSettings());
  populateModelList(null);
  return api;
}

export const api = {
  open,
  close,
  _state: state,
  getModules: () => state.modules.map((m) => Object.assign({}, m))
};
