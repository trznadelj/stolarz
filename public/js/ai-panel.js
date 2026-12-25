import * as store from './store.js';
import * as nlp from './nlp.js';
import * as llmBrowser from './llm-browser.js';
import * as i18n from './i18n.js';

export function createAiPanel(ctx) {
  const $ = store.$;
  const closeFileMenu = ctx.closeFileMenu;
  const tf = ctx.tf;
  const stripQuotesLocal = ctx.stripQuotesLocal;
  const runNlCommand = ctx.runNlCommand;
  let aiPanelBound = false;
function initAiAssistant() {
  if (aiPanelBound) return;
  aiPanelBound = true;
  const toggleBtn = $('btn-ai-toggle');
  const overlay = $('overlay-ai');
  const form = $('ai-form');
  const input = $('ai-input');
  const statusEl = $('ai-status');
  const resultEl = $('ai-result');
  const progWrap = $('ai-progress-wrap');
  const progBar = $('ai-progress-bar');
  const dlBtn = $('ai-download');
  const sendBtn = $('ai-send');
  const messagesEl = $('ai-messages');
  const head = $('ai-head') || (overlay && overlay.querySelector('.ai-head'));
  const minBtn = $('ai-min');
  const debugBtn = $('ai-debug-toggle');
  const modelSel = $('ai-model');
  const AI_POS_KEY = 'stolarz_ai_pos';
  const AI_DEBUG_KEY = 'stolarz_ai_debug';
  let submitting = false;
  let drag = null;
  let minimized = false;
  let showDebug = false;

  const applyDebug = (on, save) => {
    showDebug = !!on;
    if (overlay) overlay.classList.toggle('show-debug', showDebug);
    if (debugBtn) {
      debugBtn.classList.toggle('active', showDebug);
      debugBtn.setAttribute('aria-pressed', showDebug ? 'true' : 'false');
    }
    if (save) { try { if (typeof localStorage !== 'undefined') localStorage.setItem(AI_DEBUG_KEY, showDebug ? '1' : '0'); } catch (e) {} }
  };
  if (debugBtn) {
    debugBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      applyDebug(!showDebug, true);
    };
  }
  try { applyDebug(typeof localStorage !== 'undefined' && localStorage.getItem(AI_DEBUG_KEY) === '1', false); } catch (e) { applyDebug(false, false); }

  const clampPos = (left, top) => {
    const margin = 8;
    const w = (overlay && overlay.offsetWidth) || 360;
    const h = (overlay && overlay.offsetHeight) || 520;
    const maxLeft = Math.max(margin, (window.innerWidth || 1024) - w - margin);
    const maxTop = Math.max(margin, (window.innerHeight || 768) - h - margin);
    return { left: Math.round(Math.max(margin, Math.min(left, maxLeft))), top: Math.round(Math.max(margin, Math.min(top, maxTop))) };
  };
  const savePos = (left, top) => {
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(AI_POS_KEY, JSON.stringify({ left: Math.round(left), top: Math.round(top) })); } catch (e) {}
  };
  const applyPos = (left, top, save) => {
    if (!overlay) return null;
    const p = clampPos(left, top);
    overlay.style.left = p.left + 'px';
    overlay.style.top = p.top + 'px';
    overlay.style.right = 'auto';
    overlay.style.bottom = 'auto';
    if (save) savePos(p.left, p.top);
    return p;
  };
  const defaultPos = () => {
    const w = (overlay && overlay.offsetWidth) || 380;
    const h = (overlay && overlay.offsetHeight) || 520;
    return { left: (window.innerWidth || 1024) - w - 16, top: (window.innerHeight || 768) - h - 16 };
  };
  const ensurePanelVisible = () => {
    if (!overlay || overlay.classList.contains('hidden')) return;
    const posAttr = overlay.dataset.positioned;
    if (!posAttr) {
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(AI_POS_KEY) || 'null'); } catch (e) {}
      if (saved && isFinite(saved.left) && isFinite(saved.top)) applyPos(Number(saved.left), Number(saved.top), false);
      else { const d = defaultPos(); applyPos(d.left, d.top, false); }
      overlay.dataset.positioned = '1';
    } else {
      const left = parseFloat(overlay.style.left);
      const top = parseFloat(overlay.style.top);
      if (isFinite(left) && isFinite(top)) applyPos(left, top, false);
      else { const d = defaultPos(); applyPos(d.left, d.top, false); }
    }
  };
  const setMinimized = (v) => {
    minimized = !!v;
    if (!overlay) return;
    overlay.classList.toggle('minimized', minimized);
    if (minBtn) {
      minBtn.textContent = minimized ? '▢' : '–';
      minBtn.title = i18n.t(minimized ? 'ai.restore' : 'ai.minimize');
      minBtn.setAttribute('aria-label', minBtn.title);
      minBtn.setAttribute('aria-expanded', minimized ? 'false' : 'true');
    }
    if (!overlay.classList.contains('hidden')) {
      const left = parseFloat(overlay.style.left);
      const top = parseFloat(overlay.style.top);
      applyPos(isFinite(left) ? left : overlay.offsetLeft, isFinite(top) ? top : overlay.offsetTop, true);
    }
  };
  const onDragMove = (e) => {
    if (!drag || !overlay || (e.pointerId !== undefined && e.pointerId !== drag.id)) return;
    const p = clampPos(drag.left + (e.clientX - drag.x), drag.top + (e.clientY - drag.y));
    overlay.style.left = p.left + 'px';
    overlay.style.top = p.top + 'px';
    overlay.style.right = 'auto';
    overlay.style.bottom = 'auto';
  };
  const onDragEnd = (e) => {
    if (!drag) return;
    if (e && e.pointerId !== undefined && e.pointerId !== drag.id) return;
    drag = null;
    if (overlay) {
      overlay.classList.remove('dragging');
      savePos(overlay.offsetLeft, overlay.offsetTop);
    }
  };
  if (head) {
    head.addEventListener('pointerdown', (e) => {
      if (e.target && e.target.closest && e.target.closest('button')) return;
      if (e.button != null && e.button !== 0) return;
      if (!overlay) return;
      const r = overlay.getBoundingClientRect();
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: r.left, top: r.top };
      overlay.classList.add('dragging');
      try { head.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragEnd);
    window.addEventListener('pointercancel', onDragEnd);
  }
  if (minBtn) {
    minBtn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); setMinimized(!minimized); };
  }
  window.addEventListener('resize', () => {
    if (overlay && !overlay.classList.contains('hidden')) {
      const left = parseFloat(overlay.style.left), top = parseFloat(overlay.style.top);
      if (isFinite(left) && isFinite(top)) applyPos(left, top, false);
    }
  });

  const populateModelSelect = () => {
    if (!modelSel) return;
    const models = llmBrowser.getModels();
    modelSel.innerHTML = '';
    models.forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m.key;
      opt.textContent = i18n.t(m.labelKey);
      modelSel.appendChild(opt);
    });
  };
  const syncModelSelect = (st) => {
    if (!modelSel) return;
    const models = llmBrowser.getModels();
    if (modelSel.options.length !== models.length) populateModelSelect();
    const noWebgpu = st.preferredDevice === 'wasm';
    models.forEach((m) => {
      const opt = modelSel.querySelector('option[value="' + m.key + '"]');
      if (!opt) return;
      opt.disabled = noWebgpu && !m.allowWasm;
      opt.textContent = i18n.t(m.labelKey) + (opt.disabled ? ' — ' + i18n.t('ai.model.requiresWebGPU') : '');
    });
    if (st.modelKey && modelSel.value !== st.modelKey) modelSel.value = st.modelKey;
  };
  if (modelSel) {
    modelSel.onchange = () => {
      const resolved = llmBrowser.setModel(modelSel.value);
      if (resolved) { modelSel.value = resolved; renderState(); }
    };
  }

  const renderState = (st) => {
    st = st || llmBrowser.getState();
    syncModelSelect(st);
    const mi = llmBrowser.modelInfo(st.modelKey, { device: st.device || st.preferredDevice, dtype: st.dtype || st.preferredDtype });
    const modelName = mi.family;
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-checked', st.enabled ? 'true' : 'false');
      toggleBtn.classList.toggle('active', !!st.enabled);
    }
    if (statusEl) {
      let line = '';
      if (st.ready) {
        line = tf(st.device === 'webgpu' ? 'ai.status.ready' : 'ai.status.readyWasm', {
          model: modelName, device: st.device || mi.device || '?', dtype: st.dtype || mi.dtype || '?'
        });
      } else if (st.loading) {
        const pct = Math.max(0, Math.min(100, Number(st.progress) || 0));
        const mb = Math.round((st.loadedBytes || 0) / 1048576);
        const total = Math.round((st.totalBytes || 0) / 1048576);
        line = total > 0
          ? tf('ai.status.loadingPct', { model: modelName, pct, mb, total })
          : tf('ai.status.loadingSimple', { model: modelName, pct });
      } else if (st.error) {
        line = tf('ai.status.error', { model: modelName, msg: st.error });
      } else if (st.switched) {
        line = tf('ai.status.switched', { model: modelName, sizeMb: mi.sizeMb });
      } else {
        const pref = st.preferredDevice === 'wasm' ? (' ' + i18n.t('ai.status.noWebGPU')) : '';
        line = tf('ai.status.notReady', { model: modelName, sizeMb: mi.sizeMb }) + pref;
      }
      if (st.hasCache === false) line += (line ? ' ' : '') + i18n.t('ai.status.noCache');
      statusEl.textContent = line;
    }
    if (progWrap) progWrap.classList.toggle('hidden', !st.loading);
    if (progBar) progBar.style.width = Math.max(2, Math.min(100, Number(st.progress) || 0)) + '%';
    if (dlBtn) {
      dlBtn.classList.toggle('hidden', !!st.ready || !!st.loading);
      dlBtn.disabled = !!st.loading || !st.enabled;
    }
    if (sendBtn) sendBtn.disabled = !!st.busy || submitting;
  };

  const setAiEnabled = (on) => {
    const st = llmBrowser.setEnabled(on);
    nlp.setProvider(on ? 'browser' : null);
    renderState(st);
    if (on) {
      if (overlay) {
        overlay.classList.remove('hidden');
        if (minimized) setMinimized(false);
        ensurePanelVisible();
      }
      llmBrowser.probe().then(() => renderState()).catch(() => {});
      if (input) setTimeout(() => { try { input.focus(); } catch (e) {} }, 30);
    } else {
      if (overlay) overlay.classList.add('hidden');
    }
  };

  const startOn = llmBrowser.restoreEnabled();
  nlp.setProvider(startOn ? 'browser' : null);
  if (toggleBtn) {
    toggleBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!llmBrowser.isEnabled()) {
        setAiEnabled(true);
      } else if (overlay && (overlay.classList.contains('hidden') || overlay.classList.contains('minimized'))) {
        if (overlay.classList.contains('minimized')) setMinimized(false);
        overlay.classList.remove('hidden');
        ensurePanelVisible();
        renderState();
        if (input) setTimeout(() => { try { input.focus(); } catch (err) {} }, 30);
      } else {
        setAiEnabled(false);
      }
      if (typeof closeFileMenu === 'function') closeFileMenu();
    };
  }

  const downloadModel = async () => {
    if (llmBrowser.isReady() || llmBrowser.getState().loading) return;
    if (resultEl) resultEl.textContent = '';
    try { await llmBrowser.load(); } catch (e) {}
    renderState();
  };
  if (dlBtn) dlBtn.onclick = downloadModel;

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (submitting) return;
      const text = input ? input.value.trim() : '';
      if (!text) return;
      if (!llmBrowser.isEnabled()) setAiEnabled(true);
      submitting = true;
      if (sendBtn) sendBtn.disabled = true;
      if (resultEl) resultEl.textContent = '';
      try {
        const ruleIntent = nlp.parse(stripQuotesLocal(text));
        if (!ruleIntent && !llmBrowser.isReady()) {
          try { await llmBrowser.load(); } catch (err) {}
        }
        if (input) input.value = '';
        let out = '';
        try { out = await runNlCommand(text, { source: 'panel' }); }
        catch (err) { out = tf('ai.providerError', { msg: (err && err.message) || String(err) }); }
        if (resultEl) resultEl.textContent = out || '';
      } finally {
        submitting = false;
        renderState();
        if (input) { try { input.focus(); } catch (err) {} }
      }
    });
  }

  llmBrowser.subscribe((st) => renderState(st));
  renderState();
  if (startOn) llmBrowser.probe().then(() => renderState()).catch(() => {});
}
  return { initAiAssistant };
}
