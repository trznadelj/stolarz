import * as store from './store.js';
import * as bom from './bom.js';
import * as i18n from './i18n.js';
const $ = store.$;

// S283: odswiezanie wskaznikow UI (jasnosc lampy, oswietlenie sufitu, plakietki boczne) przeniesione 1:1 z public/app.js.

export function syncLampBrightnessUI() {
  const el = $('lamp-brightness');
  if (!el) return;
  const v = (typeof store.lampBrightness === 'number') ? store.lampBrightness : 1;
  const maxPct = store.LAMP_BRIGHTNESS_MAX * 100;
  const pct = Math.round(Math.max(0, Math.min(maxPct, v * 100)));
  if (String(el.value) !== String(pct)) el.value = String(pct);
  const lv = $('lamp-brightness-val');
  if (lv) lv.textContent = pct > 0 ? pct + '%' : '0% (' + i18n.t('lamp.off') + ')';
}
export function syncCeilingLightUI() {
  const cl = store.ceilingLight || {};
  const en = $('ceiling-light-enabled');
  if (en) en.checked = !!cl.enabled;
  const va = $('ceiling-light-variant');
  if (va) va.value = 'perimeter';
  const co = $('ceiling-light-color');
  if (co) co.value = cl.color === 'white' ? 'white' : 'warm';
  const b = (typeof cl.brightness === 'number' && isFinite(cl.brightness)) ? Math.max(0, Math.min(100, cl.brightness)) : 75;
  const br = $('ceiling-light-brightness');
  if (br) br.value = String(b);
  const lv = $('ceiling-light-brightness-val');
  if (lv) lv.textContent = Math.round(b) + '%';
}

export function updateSideBadges() {
  const be = document.getElementById('badge-elements');
  if (be) {
    const n = (store.state.elements || []).filter((e) => ['panel', 'door', 'drawer', 'frame'].indexOf(e.type) >= 0).length;
    be.textContent = String(n);
  }
  const bh = document.getElementById('badge-hardware');
  if (bh) {
    let n = 0;
    try {
      const b = bom.computeBOM(null);
      n = Object.keys(b.hardware || {}).reduce((s, k) => s + (Number(b.hardware[k]) || 0), 0);
      n += (b.handles || []).reduce((s, x) => s + (Number(x[1]) || 0), 0);
      n += (b.runners || []).reduce((s, x) => s + (Number(x.count) || 0), 0);
      n += (b.sliding || []).reduce((s, x) => s + (Number(x[1]) || 0), 0);
    } catch (e) {
      n = (store.state.hardware || []).reduce((s, h) => s + (Number(h.count) || 0), 0);
    }
    bh.textContent = String(n);
  }
  const hasSel = !!store.selectedId || !!(store.multiSelect && store.multiSelect.length);
  ['btn-group', 'btn-connect'].forEach((id) => {
    const b = document.getElementById(id);
    if (b) b.disabled = !hasSel;
  });
}
