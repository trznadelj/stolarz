// S691/S703: UI dyktowania w linii komend — wspólny helper voice-mic.js (silnik/model ładowany raz, leniwie po kliknięciu).
import { bindVoiceMic } from './voice-mic.js';

export function initVoiceUi(doc, win) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d) return { supported: false, reason: 'dom' };
  const btn = d.getElementById('cmd-mic');
  const note = d.getElementById('cmd-voice-note');
  const input = d.getElementById('cmd-input');
  if (!btn) return { supported: false, reason: 'button' };
  return bindVoiceMic({ doc: d, win: win || (typeof window !== 'undefined' ? window : null), button: btn, input, note, wrapCommand: true, autoSubmit: true, continuous: true, resumeMs: 1000 }); // S705: tryb ciągły
}

if (typeof document !== 'undefined') {
  const boot = () => { try { initVoiceUi(); } catch (e) {} };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
}
