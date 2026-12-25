import * as store from './store.js';
const $ = store.$;

// --- Render Blender: opcje post-processingu (DOF, tonemapping, kolor, winieta) ---
const RENDER_POST_KEY = 'stolarz_render_post';
const RENDER_POST_DEFAULTS = { dof: true, aperture: 4, tonemap: 'AgX', exposure: 0, contrast: 0, saturation: 1, vignette: 0.2 };
function clampRenderNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
function renderPostFields() {
  return {
    dof: $('render-dof'), aperture: $('render-aperture'), tonemap: $('render-tonemap'),
    exposure: $('render-exposure'), contrast: $('render-contrast'), saturation: $('render-saturation'), vignette: $('render-vignette')
  };
}
function updateRenderPostOutputs() {
  const f = renderPostFields();
  const exp = clampRenderNum(f.exposure && f.exposure.value, -2, 2, 0);
  const con = clampRenderNum(f.contrast && f.contrast.value, -1, 1, 0);
  const sat = clampRenderNum(f.saturation && f.saturation.value, 0, 2, 1);
  const vig = clampRenderNum(f.vignette && f.vignette.value, 0, 1, 0.2);
  const setTxt = (id, txt) => { const el = $(id); if (el) el.textContent = txt; };
  setTxt('render-exposure-val', (exp > 0 ? '+' : '') + exp.toFixed(1) + ' EV');
  setTxt('render-contrast-val', (con > 0 ? '+' : '') + Math.round(con * 100) + '%');
  setTxt('render-saturation-val', Math.round(sat * 100) + '%');
  setTxt('render-vignette-val', Math.round(vig * 100) + '%');
  if (f.aperture) f.aperture.disabled = !(f.dof && f.dof.checked);
}
function collectRenderPost() {
  const f = renderPostFields();
  const d = RENDER_POST_DEFAULTS;
  return {
    dof: { enabled: !!(f.dof && f.dof.checked), aperture: clampRenderNum(f.aperture && f.aperture.value, 0.7, 64, d.aperture) },
    tonemap: (f.tonemap && f.tonemap.value) || d.tonemap,
    exposure: clampRenderNum(f.exposure && f.exposure.value, -2, 2, d.exposure),
    contrast: clampRenderNum(f.contrast && f.contrast.value, -1, 1, d.contrast),
    saturation: clampRenderNum(f.saturation && f.saturation.value, 0, 2, d.saturation),
    vignette: clampRenderNum(f.vignette && f.vignette.value, 0, 1, d.vignette)
  };
}
function saveRenderPost() {
  try { localStorage.setItem(RENDER_POST_KEY, JSON.stringify(collectRenderPost())); } catch (e) {}
}
function applyRenderPost(p) {
  const f = renderPostFields();
  const d = RENDER_POST_DEFAULTS;
  const v = (p && typeof p === 'object') ? p : {};
  const dofObj = (v.dof && typeof v.dof === 'object') ? v.dof : {};
  if (f.dof) f.dof.checked = typeof v.dof === 'boolean' ? v.dof : (typeof dofObj.enabled === 'boolean' ? dofObj.enabled : d.dof);
  if (f.aperture) f.aperture.value = String(clampRenderNum(dofObj.aperture, 0.7, 64, d.aperture));
  if (f.tonemap) f.tonemap.value = ['AgX', 'Filmic', 'ACES'].includes(v.tonemap) ? v.tonemap : d.tonemap;
  if (f.exposure) f.exposure.value = String(clampRenderNum(v.exposure, -2, 2, d.exposure));
  if (f.contrast) f.contrast.value = String(clampRenderNum(v.contrast, -1, 1, d.contrast));
  if (f.saturation) f.saturation.value = String(clampRenderNum(v.saturation, 0, 2, d.saturation));
  if (f.vignette) f.vignette.value = String(clampRenderNum(v.vignette, 0, 1, d.vignette));
  updateRenderPostOutputs();
}
function initRenderPost() {
  if (!$('render-post')) return;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(RENDER_POST_KEY) || 'null'); } catch (e) {}
  applyRenderPost(saved || RENDER_POST_DEFAULTS);
  const f = renderPostFields();
  const onChange = () => { updateRenderPostOutputs(); saveRenderPost(); };
  Object.keys(f).forEach((k) => {
    if (!f[k]) return;
    f[k].addEventListener('input', onChange);
    f[k].addEventListener('change', onChange);
  });
  const reset = $('render-post-reset');
  if (reset) reset.addEventListener('click', () => { applyRenderPost(RENDER_POST_DEFAULTS); saveRenderPost(); });
}

export { RENDER_POST_KEY, RENDER_POST_DEFAULTS, clampRenderNum, renderPostFields, updateRenderPostOutputs, collectRenderPost, saveRenderPost, applyRenderPost, initRenderPost };
