import * as store from './store.js';
import * as scene from './scene.js';
import * as moduleLibrary from './module-library.js';
import * as i18n from './i18n.js';
const $ = store.$;

// S327: biblioteka modulow (renderLibrary) i zaznaczanie wszystkich (selectAll) przeniesione 1:1 z public/app.js (faza 3).
export function createLibraryUI() {
  let libraryCategory = moduleLibrary.LIBRARY_CATEGORIES[0].key;

  function renderLibrary() {
    const catsEl = $('lib-cats');
    const gridEl = $('lib-grid');
    if (!catsEl || !gridEl) return;
    if (!moduleLibrary.LIBRARY_CATEGORIES.some((c) => c.key === libraryCategory)) {
      libraryCategory = moduleLibrary.LIBRARY_CATEGORIES[0].key;
    }
    catsEl.innerHTML = '';
    catsEl.setAttribute('aria-label', i18n.t('lib.cats'));
    moduleLibrary.LIBRARY_CATEGORIES.forEach((cat) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lib-cat' + (cat.key === libraryCategory ? ' active' : '');
      b.dataset.cat = cat.key;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', cat.key === libraryCategory ? 'true' : 'false');
      const ic = document.createElement('span');
      ic.className = 'lib-cat-icon';
      ic.textContent = cat.icon;
      const lab = document.createElement('span');
      lab.textContent = moduleLibrary.libraryCategoryLabel(cat);
      b.appendChild(ic);
      b.appendChild(lab);
      b.onclick = () => { libraryCategory = cat.key; renderLibrary(); };
      catsEl.appendChild(b);
    });
    gridEl.innerHTML = '';
    moduleLibrary.libraryModulesFor(libraryCategory).forEach((item) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lib-card';
      b.dataset.module = item.id;
      const icon = document.createElement('span');
      icon.className = 'lib-icon';
      const img = document.createElement('img');
      img.src = 'icons/' + (item.kind || (item.parts && item.parts[0] && item.parts[0].kind) || '') + '.png';
      img.alt = '';
      img.onerror = () => { img.remove(); icon.textContent = item.icon || '🪑'; };
      icon.appendChild(img);
      const name = document.createElement('span');
      name.className = 'lib-name';
      name.textContent = moduleLibrary.libraryModuleLabel(item);
      const dims = moduleLibrary.libraryModuleDims(item);
      const dimEl = document.createElement('span');
      dimEl.className = 'lib-dims';
      dimEl.textContent = dims.w + ' × ' + dims.h + ' × ' + dims.d + ' mm';
      const spec = document.createElement('span');
      spec.className = 'lib-spec';
      spec.textContent = moduleLibrary.libraryModuleSpec(item);
      b.appendChild(icon);
      b.appendChild(name);
      b.appendChild(dimEl);
      b.appendChild(spec);
      b.onclick = () => {
        moduleLibrary.insertLibraryModule(item.id);
        $('overlay-library').classList.add('hidden');
      };
      gridEl.appendChild(b);
    });
  }

  return { renderLibrary };
}

export function selectAll() {
  const ids = store.state.elements.filter((el) => ['panel', 'door', 'drawer', 'frame'].indexOf(el.type) >= 0).map((el) => el.id);
  if (!ids.length) return;
  store.setMultiSelect(ids.slice());
  store.setPickedGroup(false);
  scene.setSelected(ids[0]);
  // S420: czytelne potwierdzenie, ze zaznaczono wszystkie elementy (nie tylko pierwszy).
  if (store.hooks && typeof store.hooks.toast === 'function') store.hooks.toast(i18n.t('sel.allToast').replace('{n}', String(ids.length)));
}
