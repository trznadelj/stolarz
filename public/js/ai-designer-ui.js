// ai-designer-ui.js — okno „Zaprojektuj wnętrze (AI)” (Etap 1: prompt -> umeblowanie).
// Warstwa DOM: prompt, wybór docelowego pokoju, ustawienia AI BYOK (te same klucze co „Wycena ze zdjęcia”),
// wywołanie API, planowanie rozmieszczenia i wstawienie do projektu przez callbacki app.js.
import * as ad from './ai-designer.js';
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

const state = {
  bound: false,
  busy: false,
  callbacks: {},
  lastResult: null
};

function lang() { return i18n.getLang() === 'en' ? 'en' : 'pl'; }

function itemName(it) {
  if (!it) return '';
  return lang() === 'en' ? (it.nameEn || it.namePl || it.kind || it.dec || '') : (it.namePl || it.nameEn || it.kind || it.dec || '');
}

function setStatus(msg, kind) {
  const el = $('ad-status');
  if (!el) return;
  el.textContent = msg || '';
  el.className = 'pq-status' + (kind ? ' pq-status-' + kind : '');
}

function setBusy(busy) {
  state.busy = !!busy;
  const btn = $('ad-design');
  if (!btn) return;
  btn.disabled = !!busy;
  btn.textContent = busy ? t('ad.designing') : t('ad.design');
}

function openAdvanced(focusKey) {
  const adv = $('ad-advanced');
  if (adv) adv.open = true;
  if (focusKey) {
    const keyEl = $('ad-api-key');
    if (keyEl && keyEl.focus) { try { keyEl.focus(); } catch (e) {} }
  }
}

// ── Ustawienia AI (BYOK) — te same storage keys i funkcje co photo-quote.js ────────────────
function populateModelList(presetId) {
  const dl = $('ad-model-list');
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
  const base = $('ad-api-base');
  const model = $('ad-api-model');
  const key = $('ad-api-key');
  const presetSel = $('ad-api-preset');
  if (base) base.value = s.baseUrl || pq.DEFAULT_SETTINGS.baseUrl;
  if (model) model.value = s.model || pq.DEFAULT_SETTINGS.model;
  if (key) key.value = s.apiKey || '';
  const preset = pq.findPresetByBaseUrl(base ? base.value : s.baseUrl);
  if (presetSel) presetSel.value = preset ? preset.id : 'custom';
  populateModelList(preset ? preset.id : null);
}

function readSettingsInputs() {
  const base = $('ad-api-base');
  const model = $('ad-api-model');
  const key = $('ad-api-key');
  return {
    baseUrl: base ? String(base.value || '').trim() : '',
    model: model ? String(model.value || '').trim() : '',
    apiKey: key ? String(key.value || '').trim() : ''
  };
}

function onPresetChange() {
  const sel = $('ad-api-preset');
  if (!sel) return;
  const preset = pq.presetById(sel.value);
  if (!preset) { populateModelList(null); return; }
  const base = $('ad-api-base');
  const model = $('ad-api-model');
  if (base) base.value = preset.baseUrl;
  if (model) {
    const known = [].concat(
      pq.MODEL_SUGGESTIONS,
      (pq.presetById('deepseek') || { models: [] }).models,
      (pq.presetById('openrouter') || { models: [] }).models
    );
    if (!model.value || known.indexOf(model.value) >= 0) model.value = preset.models[0] || model.value;
  }
  populateModelList(preset.id);
}

function onBaseInput() {
  const base = $('ad-api-base');
  const sel = $('ad-api-preset');
  if (!base || !sel) return;
  const preset = pq.findPresetByBaseUrl(base.value);
  sel.value = preset ? preset.id : 'custom';
  populateModelList(preset ? preset.id : null);
}

function onSaveSettings() {
  const saved = pq.saveSettings(readSettingsInputs());
  fillSettingsInputs(saved);
  const st = $('ad-api-status');
  if (st) st.textContent = t('pq.apiSaved');
  setStatus('', '');
}

function onClearKey() {
  pq.clearApiKey();
  const key = $('ad-api-key');
  if (key) key.value = '';
  const st = $('ad-api-status');
  if (st) st.textContent = t('pq.apiCleared');
}

// ── Docelowy pokój ─────────────────────────────────────────────────────────────────────────
function getTargets() {
  try {
    const fn = state.callbacks.getTargets;
    const list = typeof fn === 'function' ? fn() : [];
    if (Array.isArray(list) && list.length) return list;
  } catch (e) {}
  return [{ id: 'current', label: t('ad.target.current') }];
}

function populateTargets() {
  const sel = $('ad-target');
  if (!sel) return;
  const prev = sel.value;
  const list = getTargets();
  sel.innerHTML = list.map((x) => '<option value="' + esc(x.id) + '">' + esc(x.label) + '</option>').join('');
  if (prev && list.some((x) => x.id === prev)) sel.value = prev;
  else sel.value = list[0] ? list[0].id : 'current';
}

function currentTargetId() {
  const sel = $('ad-target');
  return sel && sel.value ? sel.value : 'current';
}

function targetContext(targetId) {
  const fn = state.callbacks.getTargetContext;
  if (typeof fn !== 'function') return { room: { width: 3000, depth: 4000, height: 2500, openings: [] } };
  try { return fn(targetId); } catch (e) { return null; }
}

function renderRoomInfo() {
  const info = $('ad-room-info');
  const hint = $('ad-target-hint');
  const ctx = targetContext(currentTargetId());
  if (info) {
    if (ctx && ctx.room) {
      const r = ctx.room;
      const n = Array.isArray(r.openings) ? r.openings.length : 0;
      info.textContent = t('ad.roomInfo', {
        w: Math.round(Number(r.width) || 0), d: Math.round(Number(r.depth) || 0), h: Math.round(Number(r.height) || 0)
      }) + ' · ' + t('ad.openingsInfo', { n });
    } else {
      info.textContent = '';
    }
  }
  if (hint) hint.classList.toggle('hidden', currentTargetId() === 'current');
}

// ── Wynik / podsumowanie ───────────────────────────────────────────────────────────────────
function reasonText(reason) {
  const key = 'ad.reason.' + reason;
  const s = i18n.t(key);
  return s && s !== key ? s : String(reason || '');
}

function renderResult(result) {
  state.lastResult = result;
  const box = $('ad-result');
  if (!box) return;
  if (!result) { box.innerHTML = ''; box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  const placed = Array.isArray(result.placed) ? result.placed : [];
  const skipped = Array.isArray(result.skipped) ? result.skipped : [];
  const moved = placed.filter((p) => p.moved).length;
  const rotated = placed.filter((p) => p.rotated).length;
  let html = '<div class="ad-summary">';
  html += '<div class="ad-summary-main">' + esc(t('ad.summary', { n: result.inserted })) + '</div>';
  if (moved || rotated) {
    html += '<div class="ad-summary-sub">' + esc(t('ad.corrected', { moved, rotated })) + '</div>';
  }
  if (result.drc && result.drc.warnings > 0) {
    html += '<div class="ad-summary-sub">' + esc(t('ad.drc', { n: result.drc.warnings })) + '</div>';
  }
  html += '<div class="ad-summary-sub">' + esc(t('ad.manualCheck')) + '</div>';
  html += '</div>';
  if (skipped.length) {
    html += '<div class="pq-meta-block"><div class="pq-meta-title">' + esc(t('ad.skippedTitle', { n: skipped.length })) + '</div><ul>';
    skipped.forEach((s) => {
      const nm = itemName(s) || s.kind || s.dec || '?';
      const tag = (s.kind || s.dec) ? ' [' + (s.kind || s.dec) + ']' : '';
      html += '<li>' + esc(nm + tag + ' — ' + reasonText(s.reason)) + '</li>';
    });
    html += '</ul></div>';
  }
  if (result.notes) {
    html += '<div class="pq-meta-block"><div class="pq-meta-title">' + esc(t('ad.notesTitle')) + '</div><div>' + esc(result.notes) + '</div></div>';
  }
  if (placed.length) {
    html += '<div class="pq-meta-block"><div class="pq-meta-title">' + esc(t('ad.placedTitle')) + '</div><ul>';
    placed.forEach((p) => {
      const nm = itemName(p) || p.kind || p.dec || '?';
      const corr = [];
      if (p.moved) corr.push(t('ad.movedTag'));
      if (p.rotated) corr.push(t('ad.rotatedTag'));
      html += '<li>' + esc(nm + (corr.length ? ' (' + corr.join(', ') + ')' : '')) + '</li>';
    });
    html += '</ul></div>';
  }
  box.innerHTML = html;
}

function errorMessage(res) {
  if (!res) return t('ad.errParse');
  const err = String(res.error || '');
  if (err === 'http_401' || err === 'http_403') return t('ad.errAuth', { status: res.status || err.split('_')[1] });
  if (err === 'network') return t('ad.errNetwork');
  if (err.indexOf('http_') === 0) return t('ad.errApi', { msg: res.message || err });
  if (err === 'parse_error' || err === 'invalid_schema' || err === 'empty_response' || err === 'bad_api_json') return t('ad.errParse');
  if (err === 'no_api_key') return t('ad.needKey');
  return t('ad.errApi', { msg: res.message || err || '' });
}

// ── Główne działanie: prompt -> API -> plan -> wstawienie ──────────────────────────────────
async function onDesign() {
  if (state.busy) return;
  if (typeof state.callbacks.onApply !== 'function') return;
  const promptEl = $('ad-prompt');
  const userPrompt = promptEl ? String(promptEl.value || '').trim() : '';
  if (!userPrompt) {
    setStatus(t('ad.needPrompt'), 'error');
    if (promptEl && promptEl.focus) { try { promptEl.focus(); } catch (e) {} }
    return;
  }
  const settings = pq.saveSettings(readSettingsInputs());
  fillSettingsInputs(settings);
  if (!settings.apiKey) {
    setStatus(t('ad.needKey'), 'error');
    openAdvanced(true);
    return;
  }
  const targetId = currentTargetId();
  const ctx = targetContext(targetId);
  if (!ctx || !ctx.room) { setStatus(t('ad.errApi', { msg: 'no_room' }), 'error'); return; }
  setBusy(true);
  setStatus(t('ad.designing'), 'info');
  showBusy(t('busy.ai.writing'), { percent: null });
  try {
    const res = await ad.requestDesign({
      userPrompt,
      room: ctx.room,
      lang: lang(),
      baseUrl: settings.baseUrl,
      model: settings.model,
      apiKey: settings.apiKey
    });
    if (!res || !res.ok) {
      setStatus(errorMessage(res), 'error');
      if (res && res.error === 'no_api_key') openAdvanced(true);
      return;
    }
    const data = res.data || {};
    if (!Array.isArray(data.items) || !data.items.length) {
      renderResult(null);
      setStatus(t('ad.errNoItems'), 'error');
      return;
    }
    const plan = ad.planPlacement(data.items, ctx.room, {});
    if (!plan.placed.length) {
      renderResult({ inserted: 0, placed: [], skipped: plan.skipped, notes: data.notes });
      setStatus(t('ad.errNoItems'), 'error');
      return;
    }
    showBusy(t('busy.ai.placing'), { percent: 90 });
    let applied = null;
    try {
      applied = state.callbacks.onApply({
        targetId,
        prompt: userPrompt,
        placed: plan.placed,
        skipped: plan.skipped,
        notes: data.notes || ''
      });
    } catch (e) {
      applied = { error: String((e && e.message) || e) };
    }
    if (!applied || applied.error) {
      renderResult(null);
      setStatus(t('ad.insertError', { msg: (applied && applied.error) || '?' }), 'error');
      return;
    }
    const skipped = plan.skipped.concat(Array.isArray(applied.skipped) ? applied.skipped : []);
    const inserted = applied.inserted != null ? applied.inserted : plan.placed.length;
    const placedForUi = plan.placed.filter((p) => !applied.failedIds || !applied.failedIds.has(p.index));
    renderResult({ inserted, placed: placedForUi, skipped, notes: data.notes || '', drc: applied.drc || null });
    let msg = t('ad.summary', { n: inserted });
    if (skipped.length) msg += ' ' + t('ad.skippedCount', { n: skipped.length });
    setStatus(msg, 'ok');
    if (ctx && ctx.targetLabel) {
      const info = $('ad-room-info');
      // informacja o pokoju zostaje aktualna (może się zmienić po wczytaniu przykładu)
      renderRoomInfo();
    }
  } catch (e) {
    setStatus(t('ad.errApi', { msg: String((e && e.message) || e) }), 'error');
  } finally {
    hideBusy();
    setBusy(false);
  }
}

export function open() {
  const ov = $('overlay-ai-designer');
  if (!ov) return;
  ov.classList.remove('hidden');
  fillSettingsInputs(pq.loadSettings());
  populateTargets();
  renderRoomInfo();
  renderResult(null);
  setStatus('', '');
  setBusy(false);
  const promptEl = $('ad-prompt');
  if (promptEl && promptEl.focus) { try { promptEl.focus(); } catch (e) {} }
}

export function close() {
  const ov = $('overlay-ai-designer');
  if (ov) ov.classList.add('hidden');
}

function bindEvents() {
  const design = $('ad-design');
  if (design) design.onclick = onDesign;
  const target = $('ad-target');
  if (target) target.onchange = renderRoomInfo;
  const preset = $('ad-api-preset');
  if (preset) preset.onchange = onPresetChange;
  const base = $('ad-api-base');
  if (base) base.addEventListener('input', onBaseInput);
  const save = $('ad-api-save');
  if (save) save.onclick = onSaveSettings;
  const clear = $('ad-api-clear');
  if (clear) clear.onclick = onClearKey;
  const prompt = $('ad-prompt');
  if (prompt) {
    prompt.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); if (design) design.click(); }
    });
  }
  const langSel = $('lang-select');
  if (langSel) langSel.addEventListener('change', () => {
    populateModelList(($('ad-api-preset') && $('ad-api-preset').value) || null);
    populateTargets();
    renderRoomInfo();
    setBusy(state.busy);
    const apiSt = $('ad-api-status');
    if (apiSt) apiSt.textContent = '';
    if (state.lastResult) renderResult(state.lastResult);
    setStatus(state.busy ? t('ad.designing') : '', state.busy ? 'info' : '');
  });
}

export function init(opts) {
  state.callbacks = opts || {};
  if (state.bound) return api;
  if (!$('overlay-ai-designer')) return api;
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
  getLastResult: () => state.lastResult
};
