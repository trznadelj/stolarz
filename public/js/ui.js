import * as store from './store.js';
import { buildScene } from './scene.js';
import { t } from './i18n.js';
import { materialTag, materialLabel } from './decor-catalog.js'; // S617: producent + kod przy nazwie
const $ = store.$;

function materialGroup(m) {
  return store.materialCategory ? store.materialCategory(m) : 'uni';
}
const MATERIAL_GROUPS = store.MATERIAL_CATEGORIES || ['uni'];
// Miniatury są tylko dla dekorów, które mają plik w icons/ (reszta korzysta z próbki koloru).
const MAT_ICONS = { 'm-sonoma18': 1, 'm-oak-natural18': 1, 'm-oak-rustic18': 1, 'm-oak-sherwood18': 1, 'm-buk18': 1, 'm-ash18': 1, 'm-walnut18': 1, 'm-wenge18': 1 };

function materialRow(m) {
  const row = document.createElement('div');
  row.className = 'material-row';
  const sw = document.createElement('input');
  sw.type = 'color'; sw.value = m.color; sw.className = 'swatch'; sw.title = t('mat.color');
  const nm = document.createElement('input');
  nm.type = 'text'; nm.value = m.name; nm.className = 'name';
  nm.title = materialLabel(m);
  const catTag = document.createElement('span');
  catTag.className = 'mat-tag'; catTag.textContent = materialTag(m);
  if (!catTag.textContent) catTag.style.display = 'none';
  const kd = document.createElement('select');
  const o1 = document.createElement('option'); o1.value = 'plain'; o1.textContent = t('mat.plain');
  const o2 = document.createElement('option'); o2.value = 'wood'; o2.textContent = t('mat.wood');
  kd.append(o1, o2); kd.value = m.kind;
  const th = document.createElement('input');
  th.type = 'number'; th.value = m.thickness; th.min = 1; th.style.width = '56px'; th.title = t('mat.thickness');
  const del = document.createElement('button'); del.textContent = '✕'; del.title = t('mat.delete');
  row.append(sw, nm, catTag, kd, th, del);
  if (m.kind === 'wood' && MAT_ICONS[m.id]) {
    const ic = document.createElement('img');
    ic.className = 'mat-icon';
    ic.alt = '';
    ic.src = 'icons/mat-' + m.id + '.png';
    ic.onerror = () => { ic.remove(); };
    row.insertBefore(ic, sw);
  }
  sw.oninput = (e) => { m.color = e.target.value; buildScene(); };
  nm.oninput = (e) => { m.name = e.target.value; };
  kd.onchange = (e) => { m.kind = e.target.value; buildScene(); store.hooks.afterStateChange(); };
  th.oninput = (e) => { m.thickness = Number(e.target.value) || 1; buildScene(); };
  del.onclick = () => {
    if (store.state.materials.length <= 1) { alert(t('mat.minOne')); return; }
    store.pushUndo();
    store.state.materials = store.state.materials.filter((x) => x.id !== m.id);
    store.state.elements.forEach((el) => { if (el.materialId === m.id) el.materialId = store.state.materials[0].id; });
    store.hooks.afterStateChange();
  };
  return row;
}

export function refreshMaterialsList() {
  const c = $('materials-list');
  c.innerHTML = '';
  const byGroup = {};
  store.state.materials.forEach((m) => {
    const g = materialGroup(m);
    (byGroup[g] = byGroup[g] || []).push(m);
  });
  MATERIAL_GROUPS.forEach((g) => {
    const list = byGroup[g];
    if (!list || !list.length) return;
    const det = document.createElement('details');
    det.className = 'mat-group';
    det.open = g === 'uni';
    const sum = document.createElement('summary');
    sum.textContent = t('mp.cat.' + g) + ' (' + list.length + ')';
    det.appendChild(sum);
    list.forEach((m) => det.appendChild(materialRow(m)));
    c.appendChild(det);
  });
}

export function refreshHardwareList() {
  const c = $('hardware-list');
  c.innerHTML = '';
  const label = $('hardware-added-label');
  if (label) label.classList.toggle('hidden', !store.state.hardware.length);
  store.state.hardware.forEach((h) => {
    const row = document.createElement('div');
    row.className = 'hw-added-row';
    const nm = document.createElement('span');
    nm.className = 'name';
    nm.textContent = t('hw.' + h.type) || h.type;
    const sub = document.createElement('small'); sub.textContent = t('hw.inProject');
    nm.appendChild(sub);
    const step = document.createElement('div'); step.className = 'hw-stepper';
    const minus = document.createElement('button'); minus.type = 'button'; minus.textContent = '−'; minus.setAttribute('aria-label', '−');
    const cnt = document.createElement('span'); cnt.textContent = String(h.count);
    const plus = document.createElement('button'); plus.type = 'button'; plus.textContent = '+'; plus.setAttribute('aria-label', '+');
    const setCount = (v) => { h.count = Math.max(0, Math.round(v)); cnt.textContent = String(h.count); store.hooks.afterStateChange(); };
    minus.onclick = () => { store.pushUndo(); setCount((Number(h.count) || 0) - 1); };
    plus.onclick = () => { store.pushUndo(); setCount((Number(h.count) || 0) + 1); };
    step.append(minus, cnt, plus);
    const del = document.createElement('button'); del.type = 'button'; del.className = 'icon-btn'; del.textContent = '✕'; del.title = t('mat.delete');
    del.onclick = () => { store.pushUndo(); store.state.hardware = store.state.hardware.filter((x) => x.id !== h.id); store.hooks.afterStateChange(); };
    row.append(nm, step, del);
    c.appendChild(row);
  });
}
