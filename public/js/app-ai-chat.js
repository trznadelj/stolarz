import * as store from './store.js';
import * as i18n from './i18n.js';
import * as nlp from './nlp.js';
import * as nlpGeometry from './nlp-geometry.js';
import * as llmBrowser from './llm-browser.js';
import { selectionMoveIds, boxForIds } from './ai-selection.js';
const $ = store.$;

// S327: asystent AI czatu (wiadomosci, debug, intencje, runNlCommand) przeniesiony 1:1 z public/app.js (faza 3).
export function createAiChat(ctx) {
  const aiChat = ctx.aiChat;
  const runCommand = ctx.runCommand;
  const selectTargetByCommand = ctx.selectTargetByCommand;
  const executeMoveTo = ctx.executeMoveTo;
  const runOpenClose = ctx.runOpenClose;
  const tf = ctx.tf;
  const stripQuotesLocal = ctx.stripQuotesLocal;

  function appendAiMessage(role, text, opts) {
    const entry = { role: role === 'assistant' ? 'assistant' : 'user', text: String(text == null ? '' : text), pending: !!(opts && opts.pending) };
    const wrap = $('ai-messages');
    if (wrap) {
      const empty = $('ai-empty');
      if (empty) empty.classList.add('hidden');
      const row = document.createElement('div');
      row.className = 'ai-msg ' + (entry.role === 'assistant' ? 'ai-msg-assistant' : 'ai-msg-user') + (entry.pending ? ' ai-msg-pending' : '');
      const bubble = document.createElement('div');
      bubble.className = 'ai-bubble';
      bubble.textContent = entry.text;
      row.appendChild(bubble);
      wrap.appendChild(row);
      entry.el = row;
      entry.bubble = bubble;
      wrap.scrollTop = wrap.scrollHeight;
    }
    aiChat.messages.push(entry);
    return entry;
  }

  function buildAiDebugEl(trace, entry) {
    const box = document.createElement('div');
    box.className = 'ai-debug';
    const addRow = (label, value, pre) => {
      const row = document.createElement('div');
      row.className = 'ai-debug-row';
      const lab = document.createElement('span');
      lab.className = 'ai-debug-label';
      lab.textContent = label;
      const val = document.createElement(pre ? 'pre' : 'div');
      val.className = pre ? 'ai-debug-pre' : 'ai-debug-val';
      val.textContent = value;
      row.appendChild(lab);
      row.appendChild(val);
      box.appendChild(row);
    };
    let sourceLabel = i18n.t('ai.debug.sourceNone');
    if (trace.source === 'rules') sourceLabel = i18n.t('ai.debug.sourceRules');
    else if (trace.reason === 'model_not_ready') sourceLabel = i18n.t('ai.debug.sourceNotReady');
    else if (trace.source && String(trace.source).indexOf('llm:') === 0) sourceLabel = tf('ai.debug.sourceModel', { name: trace.provider || String(trace.source).slice(4) });
    addRow(i18n.t('ai.debug.source'), sourceLabel);
    if (trace.model && trace.model.family) {
      const bits = [trace.model.family];
      if (trace.model.device) bits.push(trace.model.device);
      if (trace.model.dtype) bits.push(trace.model.dtype);
      addRow(i18n.t('ai.debug.model'), bits.join(' · '));
    }
    addRow(i18n.t('ai.debug.ms'), String(trace.ms != null ? trace.ms : 0) + ' ms');
    const rawText = trace.rawOutput != null && String(trace.rawOutput).trim() !== '' ? String(trace.rawOutput) : (trace.rawOutput != null ? i18n.t('ai.debug.emptyOutput') : '—');
    addRow(i18n.t('ai.debug.raw'), rawText, true);
    if (trace.error) {
      const errKey = trace.error === 'empty_output' ? 'ai.debug.err.emptyOutput'
        : (trace.error === 'parse_error' ? 'ai.debug.err.parseError'
          : (trace.error === 'invalid_intent' ? 'ai.debug.err.invalidIntent' : null));
      addRow(i18n.t('ai.debug.error'), errKey ? (i18n.t(errKey) + ' (' + trace.error + ')') : String(trace.error));
    }
    addRow(i18n.t('ai.debug.intent'), trace.intent ? JSON.stringify(trace.intent, null, 2) : '—', true);
    const cmds = Array.isArray(trace.commands) && trace.commands.length ? trace.commands.join('\n') : '—';
    addRow(i18n.t('ai.debug.commands'), cmds, true);
    const warns = Array.isArray(trace.warnings) && trace.warnings.length
      ? trace.warnings.map((w) => (w && w.code ? (w.code + (w.message ? ': ' + w.message : '')) : String(w))).join('\n')
      : '—';
    addRow(i18n.t('ai.debug.warnings'), warns, true);
    if (trace.placement) addRow(i18n.t('ai.debug.placement'), JSON.stringify(trace.placement), true);
    const actions = document.createElement('div');
    actions.className = 'ai-debug-actions';
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'ai-debug-btn';
    saveBtn.textContent = i18n.t('ai.debug.saveEval');
    saveBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const key = 'stolarz_ai_eval_failures';
      let arr = [];
      try { arr = JSON.parse(localStorage.getItem(key) || '[]') || []; } catch (err) { arr = []; }
      arr.push({
        text: (entry && entry.userText) || '',
        context: (entry && entry.context) || undefined,
        expect: null,
        got: trace && trace.intent ? trace.intent : { error: trace && trace.error, reason: trace && trace.reason },
        source: trace && trace.source || null,
        error: trace && trace.error || null,
        ts: new Date().toISOString()
      });
      try { localStorage.setItem(key, JSON.stringify(arr)); } catch (err) {}
      saveBtn.textContent = tf('ai.debug.savedEval', { count: arr.length });
    };
    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'ai-debug-btn';
    dlBtn.textContent = i18n.t('ai.debug.downloadEval');
    dlBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const key = 'stolarz_ai_eval_failures';
      let arr = [];
      try { arr = JSON.parse(localStorage.getItem(key) || '[]') || []; } catch (err) { arr = []; }
      const body = arr.map((r) => JSON.stringify(r)).join('\n') + (arr.length ? '\n' : '');
      const blob = new Blob([body], { type: 'application/x-ndjson;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'eval-failures.jsonl';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (err) {} }, 1000);
    };
    actions.appendChild(saveBtn);
    actions.appendChild(dlBtn);
    box.appendChild(actions);
    return box;
  }

  function renderAiDebug(entry) {
    if (!entry || !entry.el || entry.role !== 'assistant') return;
    const old = entry.el.querySelector('.ai-debug');
    if (old) old.remove();
    if (!entry.debug) return;
    entry.el.appendChild(buildAiDebugEl(entry.debug, entry));
  }

  function updateAiMessage(entry, text, opts) {
    if (!entry) return;
    entry.text = String(text == null ? '' : text);
    entry.pending = !!(opts && opts.pending);
    if (opts && opts.debug !== undefined) entry.debug = opts.debug;
    if (entry.bubble) entry.bubble.textContent = entry.text;
    if (entry.el) entry.el.classList.toggle('ai-msg-pending', entry.pending);
    renderAiDebug(entry);
    const wrap = $('ai-messages');
    if (wrap) wrap.scrollTop = wrap.scrollHeight;
    const res = $('ai-result');
    if (res) res.textContent = entry.pending ? '' : entry.text;
  }

  function aiHistoryForPrompt() {
    return aiChat.messages
      .filter((m) => !m.pending && m.text)
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.text }));
  }

  function currentSelectionTargetQuery() {
    const el = store.getEl(store.selectedId);
    if (!el) return null;
    if (el.groupId && store.pickedGroup) {
      const g = store.getGroup(el.groupId);
      if (g && g.assembly && g.assembly.kind) return g.assembly.kind;
      if (g && g.name) return g.name;
    }
    return el.appliance || el.name || el.type || null;
  }

  function updateAiContextAfterIntent(intent) {
    if (!intent) return;
    if (intent.dir) aiChat.lastMoveDir = String(intent.dir);
    if (intent.intent === 'move') {
      const dx = Number(intent.dx) || 0, dy = Number(intent.dy) || 0, dz = Number(intent.dz) || 0;
      if (dx || dy || dz) {
        if (Math.abs(dx) >= Math.abs(dz) && Math.abs(dx) >= Math.abs(dy) && dx) aiChat.lastMoveDir = dx < 0 ? 'lewo' : 'prawo';
        else if (Math.abs(dy) >= Math.abs(dz) && dy) aiChat.lastMoveDir = dy < 0 ? 'dol' : 'gore';
        else if (dz) aiChat.lastMoveDir = dz < 0 ? 'tyl' : 'przod';
      }
    }
    if (intent.target) { aiChat.lastTarget = String(intent.target); return; }
    const cur = currentSelectionTargetQuery();
    if (cur) aiChat.lastTarget = cur;
    else if (intent.intent === 'delete') aiChat.lastTarget = null;
  }

  async function executeIntent(intent, debug) {
    if (!intent || !intent.intent) return '';
    const dbg = debug || null;
    if (dbg) {
      if (!Array.isArray(dbg.commands)) dbg.commands = [];
      if (!Array.isArray(dbg.warnings)) dbg.warnings = [];
      if (!dbg.intent) dbg.intent = Object.assign({}, intent);
    }
    if (intent.intent === 'answer') {
      if (intent.faq) return i18n.t('ai.faq.' + intent.faq);
      return String(intent.text || '').trim() || i18n.t('ai.unknown');
    }
    if (intent.intent === 'unknown') return i18n.t('ai.unknown');
    if (intent.intent === 'greeting') return i18n.t(intent.kind === 'thanks' ? 'ai.greet.thanks' : 'ai.greet.hello');
    if (intent.intent === 'toggle_open') {
      if (dbg) { const cmd = nlp.toCommands(intent)[0]; if (cmd) dbg.commands.push(cmd); }
      return runOpenClose(intent.action, intent.target, intent.opening);
    }
    if (intent.intent === 'set_shelves') {
      if (intent.target) {
        if (dbg) dbg.commands.push('select ' + intent.target);
        const r = selectTargetByCommand(intent.target);
        if (!r.ok) return tf('ai.targetNotFound', { q: intent.target });
      } else if (!store.selectedId && aiChat.lastTarget) {
        if (dbg) dbg.commands.push('select ' + aiChat.lastTarget);
        selectTargetByCommand(aiChat.lastTarget);
      }
      const noTarget = Object.assign({}, intent);
      delete noTarget.target;
      const cmds = nlp.toCommands(noTarget);
      if (dbg) cmds.forEach((c) => dbg.commands.push(c));
      return cmds.map((c) => String(runCommand(c) || '')).filter(Boolean).join('\n') || i18n.t('ai.shelvesNone');
    }
    if (intent.intent === 'add_template') {
      const cmds = nlp.toCommands(intent);
      if (dbg) cmds.forEach((c) => dbg.commands.push(c));
      let outp = cmds.map((c) => String(runCommand(c) || '')).filter(Boolean).join('\n');
      if (intent.place) {
        const moveIntent = Object.assign({ intent: 'move_to', target: intent.kind }, intent.place);
        const moved = executeMoveTo(moveIntent, dbg);
        outp = outp ? outp + '\n' + moved : moved;
      }
      return outp || i18n.t('cmd.nothing');
    }
    if (intent.intent === 'query') return intent.answer || i18n.t('ai.clarify');
    if (intent.intent === 'move_to') return executeMoveTo(intent, dbg);
    if (intent.intent === 'select') {
      if (!intent.target) return i18n.t('cmd.nothing');
      if (dbg) dbg.commands.push('select ' + intent.target);
      const r = selectTargetByCommand(intent.target);
      return r.ok ? tf('ai.selected', { name: r.name || intent.target }) : tf('ai.targetNotFound', { q: intent.target });
    }
    if (intent.intent === 'focus') {
      if (intent.target) {
        if (dbg) dbg.commands.push('select ' + intent.target);
        const r = selectTargetByCommand(intent.target);
        if (!r.ok) return tf('ai.targetNotFound', { q: intent.target });
      }
      if (dbg) dbg.commands.push('focus');
      return runCommand('focus');
    }
    if (intent.intent === 'rotate' || intent.intent === 'delete' || intent.intent === 'move') {
      if (intent.target) {
        if (dbg) dbg.commands.push('select ' + intent.target);
        const r = selectTargetByCommand(intent.target);
        if (!r.ok) return tf('ai.targetNotFound', { q: intent.target });
      } else if (intent.intent === 'delete' && !store.selectedId) {
        const q = aiChat.lastTarget || currentSelectionTargetQuery();
        if (q) {
          if (dbg) dbg.commands.push('select ' + q);
          const r = selectTargetByCommand(q);
          if (!r.ok) return i18n.t('ai.nothingToDelete');
        } else {
          return i18n.t('ai.nothingToDelete');
        }
      }
      if (intent.intent === 'delete' && !store.selectedId) return i18n.t('ai.nothingToDelete');
      const noTarget = Object.assign({}, intent);
      delete noTarget.target;
      const cmds = nlp.toCommands(noTarget);
      if (dbg) cmds.forEach((c) => dbg.commands.push(c));
      let outp = cmds.map((c) => String(runCommand(c) || '')).filter(Boolean).join('\n');
      if (intent.intent === 'move') {
        const box = boxForIds(selectionMoveIds());
        if (box && !nlpGeometry.insideRoom(box, store.room, 15)) {
          const warn = i18n.t('ai.warn.outOfRoom');
          outp = outp ? outp + '\n' + warn : warn;
          if (dbg) dbg.warnings.push({ code: 'out_of_room', message: warn });
        }
      }
      return outp || i18n.t('cmd.nothing');
    }
    const cmds = nlp.toCommands(intent);
    if (!cmds.length) return i18n.t('ai.noCommands');
    if (dbg) cmds.forEach((c) => dbg.commands.push(c));
    return cmds.map((c) => String(runCommand(c) || '')).filter(Boolean).join('\n');
  }

  async function runNlCommand(text, opts) {
    const raw = stripQuotesLocal(text);
    if (!raw) return i18n.t('cmd.nlNoMatch');
    const started = Date.now();
    const history = aiHistoryForPrompt();
    const lastTarget = currentSelectionTargetQuery() || aiChat.lastTarget;
    appendAiMessage('user', raw);
    const pending = appendAiMessage('assistant', i18n.t('ai.thinking'), { pending: true });
    pending.userText = raw;
    pending.context = { lastTarget, lastMoveDir: aiChat.lastMoveDir || null };
    let out = '';
    const st = llmBrowser.getState();
    const mInfo = llmBrowser.MODELS[st.modelKey] || llmBrowser.MODEL;
    const providerInfo = {
      family: mInfo.family,
      id: mInfo.id,
      device: st.device || st.preferredDevice || null,
      dtype: st.dtype || st.preferredDtype || null
    };
    const trace = {
      source: 'none', provider: null, model: providerInfo, rawOutput: null, attempts: [],
      intent: null, commands: [], warnings: [], placement: null, error: null, reason: null, ms: 0
    };
    try {
      const detail = await nlp.interpretDetailed(raw, { context: { lastTarget, lastMoveDir: aiChat.lastMoveDir }, history, providerInfo });
      if (detail.debug) Object.assign(trace, detail.debug);
      if (!Array.isArray(trace.commands)) trace.commands = [];
      if (!Array.isArray(trace.warnings)) trace.warnings = [];
      if (!Array.isArray(trace.attempts)) trace.attempts = [];
      if (detail.ok) {
        trace.intent = detail.debug && detail.debug.intent ? detail.debug.intent : detail.intent;
        out = await executeIntent(detail.intent, trace);
        if (!out) out = i18n.t('cmd.nlNoMatch');
        updateAiContextAfterIntent(detail.intent);
      } else {
        trace.reason = detail.reason || null;
        trace.error = detail.error || detail.reason || null;
        if (detail.reason === 'no_provider') out = i18n.t('ai.needEnable');
        else if (detail.reason === 'model_not_ready') out = i18n.t('ai.notReady');
        else if (detail.reason === 'invalid_response') out = i18n.t('ai.invalidResponse');
        else if (detail.reason === 'provider_error') out = tf('ai.providerError', { msg: detail.error || '' });
        else out = i18n.t('cmd.nlNoMatch');
      }
    } catch (err) {
      trace.error = (err && err.message) || String(err);
      out = tf('ai.providerError', { msg: trace.error });
    }
    trace.ms = Date.now() - started;
    updateAiMessage(pending, out || i18n.t('cmd.nlNoMatch'), { debug: trace });
    if (opts && opts.source === 'cmd') { try { console.log('[AI] ' + raw, trace); } catch (e) {} }
    return out;
  }

  return { appendAiMessage, buildAiDebugEl, renderAiDebug, updateAiMessage, aiHistoryForPrompt, currentSelectionTargetQuery, updateAiContextAfterIntent, executeIntent, runNlCommand };
}
