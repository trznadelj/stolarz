// ai-settings-ui.js — wspólny panel ustawień AI (BYOK) dla ai-designer-ui.js i photo-quote-ui.js.
// Preselekcja modeli, pola ustawień, zapis/czyszczenie klucza i komunikaty błędów (1:1, te same storage keys).

export function createAiSettingsUI(opts) {
  const o = opts || {};
  const prefix = o.prefix || 'pq';
  const pq = o.pq;
  const t = o.t;
  const esc = o.esc;
  const setStatus = typeof o.setStatus === 'function' ? o.setStatus : () => {};
  const noApiKeyKey = o.noApiKeyKey || null;
  const $ = (elId) => document.getElementById(elId);
  const id = (suffix) => prefix + '-' + suffix;

  function populateModelList(presetId) {
    const dl = $(id('model-list'));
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
    const base = $(id('api-base'));
    const model = $(id('api-model'));
    const key = $(id('api-key'));
    const presetSel = $(id('api-preset'));
    if (base) base.value = s.baseUrl || pq.DEFAULT_SETTINGS.baseUrl;
    if (model) model.value = s.model || pq.DEFAULT_SETTINGS.model;
    if (key) key.value = s.apiKey || '';
    const preset = pq.findPresetByBaseUrl(base ? base.value : s.baseUrl);
    if (presetSel) presetSel.value = preset ? preset.id : 'custom';
    populateModelList(preset ? preset.id : null);
  }

  function readSettingsInputs() {
    const base = $(id('api-base'));
    const model = $(id('api-model'));
    const key = $(id('api-key'));
    return {
      baseUrl: base ? String(base.value || '').trim() : '',
      model: model ? String(model.value || '').trim() : '',
      apiKey: key ? String(key.value || '').trim() : ''
    };
  }

  function onPresetChange() {
    const sel = $(id('api-preset'));
    if (!sel) return;
    const preset = pq.presetById(sel.value);
    if (!preset) { populateModelList(null); return; }
    const base = $(id('api-base'));
    const model = $(id('api-model'));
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
    const base = $(id('api-base'));
    const sel = $(id('api-preset'));
    if (!base || !sel) return;
    const preset = pq.findPresetByBaseUrl(base.value);
    sel.value = preset ? preset.id : 'custom';
    populateModelList(preset ? preset.id : null);
  }

  function onSaveSettings() {
    const saved = pq.saveSettings(readSettingsInputs());
    fillSettingsInputs(saved);
    const st = $(id('api-status'));
    if (st) st.textContent = t('pq.apiSaved');
    setStatus('', '');
  }

  function onClearKey() {
    pq.clearApiKey();
    const key = $(id('api-key'));
    if (key) key.value = '';
    const st = $(id('api-status'));
    if (st) st.textContent = t('pq.apiCleared');
  }

  function errorMessage(res) {
    if (!res) return t(prefix + '.errParse');
    const err = String(res.error || '');
    if (err === 'http_401' || err === 'http_403') return t(prefix + '.errAuth', { status: res.status || err.split('_')[1] });
    if (err === 'network') return t(prefix + '.errNetwork');
    if (err.indexOf('http_') === 0) return t(prefix + '.errApi', { msg: res.message || err });
    if (err === 'parse_error' || err === 'invalid_schema' || err === 'empty_response' || err === 'bad_api_json') return t(prefix + '.errParse');
    if (noApiKeyKey && err === 'no_api_key') return t(noApiKeyKey);
    return t(prefix + '.errApi', { msg: res.message || err || '' });
  }

  function bindSettingsEvents() {
    const preset = $(id('api-preset'));
    if (preset) preset.onchange = onPresetChange;
    const base = $(id('api-base'));
    if (base) base.addEventListener('input', onBaseInput);
    const save = $(id('api-save'));
    if (save) save.onclick = onSaveSettings;
    const clear = $(id('api-clear'));
    if (clear) clear.onclick = onClearKey;
  }

  function refreshModels() {
    const sel = $(id('api-preset'));
    populateModelList((sel && sel.value) || null);
  }

  function clearStatusText() {
    const st = $(id('api-status'));
    if (st) st.textContent = '';
  }

  return {
    populateModelList,
    fillSettingsInputs,
    readSettingsInputs,
    onPresetChange,
    onBaseInput,
    onSaveSettings,
    onClearKey,
    errorMessage,
    bindSettingsEvents,
    refreshModels,
    clearStatusText
  };
}

export function initAiSettingsPanel(opts) {
  const o = opts || {};
  if (o.state.bound) return o.api;
  if (!document.getElementById(o.overlayId)) return o.api;
  o.state.bound = true;
  o.bindEvents();
  o.panel.fillSettingsInputs(o.loadSettings());
  o.panel.populateModelList(null);
  return o.api;
}
