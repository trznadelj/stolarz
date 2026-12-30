// S703/S705: wspólny helper mikrofonu (linia komend + uwagi) — jedno ładowanie silnika/modelu przez getSharedDictation.
// S705: tryb ciągły w linii komend — auto-koniec → drugi przebieg → tekst \n"…" + Enter (komenda) → ~1 s pauzy → nasłuch znowu.
import { t } from '../i18n.js';
import { voiceSupport, composeVoiceFieldText, formatVoiceTranscript } from './tinyasr-core.js';

let sharedDictationPromise = null;
export function loadSharedDictation(listeners) {
  if (!sharedDictationPromise) {
    sharedDictationPromise = import('./tinyasr-voice.js').then((mod) => {
      if (typeof mod.getSharedDictation === 'function') return mod.getSharedDictation(listeners);
      return mod.createDictation(listeners);
    }).catch((err) => { sharedDictationPromise = null; throw err; });
  }
  return sharedDictationPromise.then((ctrl) => {
    if (ctrl && typeof ctrl.setListeners === 'function') ctrl.setListeners(listeners);
    return ctrl;
  });
}

export function bindVoiceMic(opts) {
  const o = opts || {};
  const d = o.doc || (typeof document !== 'undefined' ? document : null);
  const w = o.win || (typeof window !== 'undefined' ? window : null);
  const btn = o.button || (d && d.getElementById ? d.getElementById(o.buttonId || '') : null);
  const input = o.input || (d && d.getElementById && o.inputId ? d.getElementById(o.inputId) : null);
  const note = o.note || (d && d.getElementById && o.noteId ? d.getElementById(o.noteId) : null);
  if (!btn || !btn.classList) return { supported: false, reason: 'button' };
  if (btn.__voiceMicBound) return btn.__voiceMicBound;
  const nav = (w && w.navigator) || (d && d.defaultView && d.defaultView.navigator) || (typeof navigator !== 'undefined' ? navigator : null);
  const env = o.env || {
    navigator: nav,
    window: w,
    WebAssembly: (w && w.WebAssembly) || (typeof WebAssembly !== 'undefined' ? WebAssembly : null),
    Worker: (w && w.Worker) || (typeof Worker !== 'undefined' ? Worker : null),
    AudioContext: (w && (w.AudioContext || w.webkitAudioContext)) || (typeof AudioContext !== 'undefined' ? AudioContext : null),
    AudioWorkletNode: (w && w.AudioWorkletNode) || (typeof AudioWorkletNode !== 'undefined' ? AudioWorkletNode : null)
  };
  const support = voiceSupport(env);
  if (!support.ok) {
    btn.classList.add('hidden');
    if (btn.setAttribute) btn.setAttribute('aria-hidden', 'true');
    if (note && note.classList) {
      if (note.setAttribute) note.setAttribute('data-i18n', 'voice.unavailable');
      note.textContent = t('voice.unavailable');
      note.classList.remove('hidden');
    }
    return { supported: false, support };
  }
  btn.classList.remove('hidden');
  if (btn.removeAttribute) btn.removeAttribute('aria-hidden');
  if (note && note.classList) note.classList.add('hidden');
  btn.__voiceMicBound = { supported: true, support, button: btn };

  let controller = null;
  let modeOn = false;
  let engaged = false;
  let baseText = '';
  let pendingStart = false;
  let autoPending = false;
  let finalSubmitted = false;
  let resumeTimer = null;
  let autoCycles = 0;
  let consecutiveErrors = 0;
  let errorStop = false;
  const wrapCommand = !!o.wrapCommand;
  const autoSubmit = o.autoSubmit !== undefined ? !!o.autoSubmit : false;
  const continuous = !!o.continuous;
  const resumeMs = o.resumeMs != null ? Number(o.resumeMs) : 1000;
  const maxConsecutiveErrors = o.maxConsecutiveErrors != null ? Number(o.maxConsecutiveErrors) : 3;
  const maxAutoCycles = o.maxAutoCycles != null ? Number(o.maxAutoCycles) : 20;
  const setT = typeof o.setTimeout === 'function' ? o.setTimeout : (typeof setTimeout === 'function' ? setTimeout : null);
  const clearT = typeof o.clearTimeout === 'function' ? o.clearTimeout : (typeof clearTimeout === 'function' ? clearTimeout : null);
  const loadCtrl = typeof o.loadController === 'function' ? o.loadController : loadSharedDictation;

  const showNote = (key, vars) => {
    if (!note || !note.classList) return;
    let txt = key ? t(key) : '';
    if (vars && vars.msg) txt = txt.replace('{msg}', vars.msg);
    if (vars && vars.mb) txt = txt.replace('{mb}', vars.mb);
    note.textContent = txt;
    note.classList.toggle('hidden', !txt);
  };
  const setListening = (on) => {
    btn.classList.toggle('listening', !!on);
    if (btn.setAttribute) {
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.setAttribute('aria-label', t(on ? 'voice.stop' : (o.ariaKey || 'voice.micAria')));
    }
    btn.title = t(on ? 'voice.stop' : (o.titleKey || 'voice.mic'));
  };
  const clearResume = () => {
    if (resumeTimer != null && clearT) { try { clearT(resumeTimer); } catch (e) {} }
    resumeTimer = null;
  };
  const isCommandError = () => {
    if (typeof o.isCommandError === 'function') return !!o.isCommandError();
    const outEl = o.outputEl || (d && d.getElementById ? d.getElementById('outputId' in o ? o.outputId : 'cmd-output') : null);
    const txt = outEl && outEl.textContent ? String(outEl.textContent).trim() : '';
    if (!txt) return false;
    return /^(błąd|blad|error|nieznana|nieznane|nie mogę|brak|unknown)/i.test(txt);
  };
  const stopManual = () => {
    if (!modeOn && !engaged && !pendingStart) return;
    modeOn = false; engaged = false; autoPending = false; pendingStart = false;
    clearResume();
    if (btn) btn.disabled = false;
    setListening(false);
    if (controller && typeof controller.stop === 'function') { try { controller.stop(); } catch (e) {} }
  };
  // S716: komenda „wyłącz mikrofon” / „stop mikrofon” w linii komend
  btn.__voiceMicBound.stop = stopManual;
  btn.__voiceMicBound.isActive = () => !!(modeOn || engaged || pendingStart);

  const onStatus = (st) => {
    if (!st || !st.state) return;
    if (st.state === 'loading' || st.state === 'unpacking') { btn.disabled = true; showNote('voice.loading'); }
    else if (st.state === 'downloading') {
      const totalMb = st.total ? (st.total / 1048576).toFixed(1) : '34';
      const gotMb = st.loaded ? (st.loaded / 1048576).toFixed(1) : '0';
      btn.disabled = true;
      showNote('voice.downloading', { mb: gotMb + ' / ' + totalMb });
    } else if (st.state === 'listening') {
      btn.disabled = false; autoPending = false; finalSubmitted = false;
      setListening(modeOn || true); showNote('voice.listening');
    } else if (st.state === 'processing') {
      if (st.auto) autoPending = true;
      btn.disabled = !modeOn; // w trybie ciągłym można przerwać Stopem także podczas przetwarzania
      setListening(modeOn);
      showNote(st.auto ? 'voice.processingAuto' : 'voice.processing'); // S702
    } else if (st.state === 'done') {
      showNote('voice.done');
    } else if (st.state === 'idle') {
      pendingStart = false; btn.disabled = false;
      if (errorStop) {
        errorStop = false; modeOn = false; engaged = false; autoPending = false;
        setListening(false);
        showNote('voice.stoppedOnError');
        return;
      }
      if (modeOn && autoPending && continuous) {
        autoPending = false;
        autoCycles++;
        if (autoCycles > maxAutoCycles) {
          modeOn = false; engaged = false; clearResume(); setListening(false);
          showNote('voice.stoppedLimit');
          return;
        }
        setListening(true);
        showNote('voice.resuming');
        clearResume();
        if (setT) {
          resumeTimer = setT(() => {
            resumeTimer = null;
            if (!modeOn || !controller || typeof controller.start !== 'function') return;
            baseText = input ? String(input.value == null ? '' : input.value) : '';
            finalSubmitted = false;
            btn.disabled = false;
            let p = null;
            try { p = controller.start(); } catch (e) { p = Promise.resolve(false); }
            Promise.resolve(p).then((ok) => {
              if (!ok && modeOn) { modeOn = false; engaged = false; setListening(false); btn.disabled = false; }
            }).catch(() => {});
          }, resumeMs);
        }
        return;
      }
      modeOn = false; engaged = false; autoPending = false;
      setListening(false); showNote('');
    } else if (st.state === 'error') {
      modeOn = false; engaged = false; pendingStart = false; autoPending = false;
      clearResume();
      btn.disabled = false; setListening(false);
      showNote('voice.error', { msg: st.message || '' });
    }
  };

  const onTranscript = (text, info) => {
    // S702/S703: linia komend — po zakończeniu opakowanie; uwagi — zwykły tekst do textarea
    const clean = formatVoiceTranscript(text, info, wrapCommand);
    const final = !!(info && info.final);
    if (!input) return;
    const next = composeVoiceFieldText(baseText, clean);
    if (final && autoSubmit && modeOn && clean) {
      if (finalSubmitted) return; // S705: nigdy podwójny Enter dla tej samej wypowiedzi
      finalSubmitted = true;
      autoPending = true; // S705: po skończonej wypowiedzi wrócimy do słuchania
      input.value = next;
      baseText = ''; // kolejna komenda zaczyna czystą linię
      // ten sam handler co Enter na #cmd-input
      const KE = (w && w.KeyboardEvent) || (typeof KeyboardEvent !== 'undefined' ? KeyboardEvent : null);
      let ev = null;
      try {
        ev = KE ? new KE('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true })
          : { type: 'keydown', key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
      } catch (e) { ev = { type: 'keydown', key: 'Enter', code: 'Enter', keyCode: 13, which: 13 }; }
      if (typeof input.dispatchEvent === 'function') input.dispatchEvent(ev);
      else if (typeof o.onAutoSubmit === 'function') o.onAutoSubmit(next);
      // S705: linia komend czysta po komendzie (handler zwykle ją czyści; to zabezpieczenie gdyby nie)
      if (input.value === next) input.value = '';
      let err = false;
      try { err = isCommandError(); } catch (e) { err = false; }
      if (err) {
        consecutiveErrors++;
        if (continuous && consecutiveErrors >= maxConsecutiveErrors && modeOn) {
          modeOn = false; engaged = false; autoPending = false;
          clearResume(); setListening(false);
          errorStop = true;
          showNote('voice.stoppedOnError');
        }
      } else {
        consecutiveErrors = 0;
      }
      return;
    }
    if (input.value !== next) input.value = next;
  };
  const onError = (msg) => { if (note) showNote('voice.error', { msg: msg || '' }); };
  const listeners = { onStatus, onTranscript, onError };

  btn.addEventListener('click', async () => {
    if (pendingStart) return;
    if (modeOn || engaged) { stopManual(); return; } // S705: ręczny Stop nie wznawia nasłuchu
    if (!controller) {
      pendingStart = true; btn.disabled = true; showNote('voice.loading');
      try {
        const mod = await import('./tinyasr-voice.js');
        controller = o.loadController
          ? await loadCtrl(listeners)
          : (typeof mod.getSharedDictation === 'function' ? mod.getSharedDictation(listeners) : mod.createDictation(listeners));
      } catch (err) {
        pendingStart = false; btn.disabled = false;
        showNote('voice.error', { msg: err && err.message ? err.message : String(err) });
        return;
      }
      pendingStart = false; btn.disabled = false;
    } else if (typeof controller.setListeners === 'function') {
      controller.setListeners(listeners);
    }
    modeOn = true; engaged = true; autoPending = false; errorStop = false;
    autoCycles = 0; consecutiveErrors = 0; finalSubmitted = false;
    clearResume();
    baseText = input ? input.value : '';
    const ok = await controller.start();
    if (!ok) { modeOn = false; engaged = false; btn.disabled = false; setListening(false); }
  });

  if (d && typeof d.addEventListener === 'function') {
    d.addEventListener('keydown', (e) => {
      if (e && e.key === 'Escape' && (modeOn || engaged)) stopManual(); // S705: Esc zatrzymuje tryb ciągły
    });
  }

  const handle = { supported: true, support, button: btn, getController: () => controller };
  btn.__voiceMicBound = handle;
  return handle;
}
