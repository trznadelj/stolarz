// wardrobe-wizard.js — kreator szafy przesuwnej: wymiary, system prowadnic, wnętrze (sekcje) i skos.
// Dialog otwierany z okna Szablony (#btn-wardrobe-wizard); tworzy szablon szafa-przesuwna z parametrami.
import * as store from './store.js';
import * as templates from './templates.js';
import * as i18n from './i18n.js';
import { SLIDING_SYSTEMS } from './sliding-systems.js';

const $ = (id) => document.getElementById(id);

// ── Kreator szafy przesuwnej: wymiary, system, wnętrze (sekcje), skos ──
const WIZ_SECTIONS = [
  ['hanging', 'wiz.type.hanging'],
  ['shelves', 'wiz.type.shelves'],
  ['mixed', 'wiz.type.mixed'],
  ['drawers', 'wiz.type.drawers']
];
function wizRenderSections() {
  const box = $('wiz-sections-box');
  if (!box) return;
  const n = Math.max(1, Math.min(4, Number($('wiz-sections') ? $('wiz-sections').value : 2)));
  const prev = [...box.querySelectorAll('select')].map((s) => s.value);
  box.innerHTML = '';
  for (let i = 0; i < n; i++) {
    const f = document.createElement('div');
    f.className = 'props-field';
    const lab = document.createElement('label');
    lab.textContent = i18n.t('wiz.section') + ' ' + (i + 1);
    const sel = document.createElement('select');
    sel.dataset.sec = String(i);
    WIZ_SECTIONS.forEach(([v, k]) => { const o = document.createElement('option'); o.value = v; o.textContent = i18n.t(k); sel.appendChild(o); });
    sel.value = prev[i] || (i === 0 ? 'hanging' : 'shelves');
    f.appendChild(lab); f.appendChild(sel); box.appendChild(f);
  }
}
export function initWardrobeWizard() {
  const sysSel = $('wiz-system');
  if (sysSel) sysSel.innerHTML = SLIDING_SYSTEMS.map((s) => '<option value="' + s.id + '">' + store.escapeHtml(s.name) + '</option>').join('');
  const open = () => {
    $('overlay-templates').classList.add('hidden');
    wizRenderSections();
    $('overlay-wizard').classList.remove('hidden');
  };
  const b = $('btn-wardrobe-wizard');
  if (b) b.onclick = open;
  const sec = $('wiz-sections');
  if (sec) sec.onchange = wizRenderSections;
  const cancel = $('wiz-cancel');
  if (cancel) cancel.onclick = () => $('overlay-wizard').classList.add('hidden');
  const create = $('wiz-create');
  if (create) create.onclick = () => {
    const W = Math.max(600, Number($('wiz-w').value) || 2400);
    const H = Math.max(800, Number($('wiz-h').value) || 2200);
    const D = Math.max(350, Number($('wiz-d').value) || 600);
    const interior = [...document.querySelectorAll('#wiz-sections-box select')].map((s) => s.value);
    const overrides = {
      width: W, height: H, depth: D,
      doors: Number($('wiz-doors').value) || 2,
      slideSystem: $('wiz-system') ? $('wiz-system').value : undefined,
      mirrorLeaf: Math.max(0, Math.min(4, Number($('wiz-mirror') ? $('wiz-mirror').value : 0) || 0)),
      interior,
      hangers: Math.max(2, Math.min(12, Math.round(W / 350))),
      shelfCount: 0, interiorShelfCount: 4, interiorDrawerCount: 3
    };
    if ($('wiz-skos') && $('wiz-skos').checked) {
      const low = Math.max(600, Number($('wiz-skos-low').value) || 1500);
      const high = Math.max(low + 50, Number($('wiz-skos-high').value) || 2200);
      overrides.slopedTop = { low, high, side: $('wiz-skos-side') ? $('wiz-skos-side').value : 'left' };
      overrides.builtIn = true;
      overrides.height = high;
    }
    templates.applyTemplate('szafa-przesuwna', overrides);
    $('overlay-wizard').classList.add('hidden');
  };
}

