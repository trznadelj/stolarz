import * as store from './store.js';
import * as i18n from './i18n.js';
import { refreshSaveStatus } from './save-status.js';
const $ = store.$;
// S553: po Nowym/Otworz/Import czysc prezentacje HDRI (?share=) — inaczej zostaje srodowisko HDRI i tryb photo/noc.
function resetSharePresentation() { try { if (store.hooks && typeof store.hooks.resetSharePresentation === 'function') store.hooks.resetSharePresentation(); } catch (e) { console.warn('[share] reset:', e && e.message); } }

export async function api(path, opts) {
  opts = opts || {};
  const headers = { 'Content-Type': 'application/json' };
  if (store.token) headers['Authorization'] = 'Bearer ' + store.token;
  const res = await fetch(path, { method: opts.method || 'GET', headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
  let data = {};
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
  return data;
}

export function openAuth(mode) {
  const title = $('auth-title'), submit = $('auth-submit');
  title.textContent = i18n.t(mode === 'register' ? 'auth.register' : 'auth.login');
  title.dataset.i18n = mode === 'register' ? 'auth.register' : 'auth.login';
  submit.textContent = i18n.t(mode === 'register' ? 'auth.createAccount' : 'auth.login');
  submit.dataset.i18n = mode === 'register' ? 'auth.createAccount' : 'auth.login';
  $('auth-form').dataset.mode = mode;
  $('auth-error').classList.add('hidden');
  $('auth-user').value = ''; $('auth-pass').value = '';
  $('overlay-auth').classList.remove('hidden');
  $('auth-user').focus();
}

export async function submitAuth(e) {
  e.preventDefault();
  const mode = $('auth-form').dataset.mode;
  const u = $('auth-user').value.trim();
  const p = $('auth-pass').value;
  const err = $('auth-error');
  err.classList.add('hidden');
  try {
    if (mode === 'register') { await api('/api/register', { method: 'POST', body: { username: u, password: p } }); }
    const r = await api('/api/login', { method: 'POST', body: { username: u, password: p } });
    store.setUser(r.token, r.username);
    $('overlay-auth').classList.add('hidden');
  } catch (err2) {
    err.textContent = err2.message;
    err.classList.remove('hidden');
  }
}

export async function logout() {
  try { await api('/api/logout', { method: 'POST' }); } catch (e) {}
  store.setUser(null, null);
}

export async function saveProject() {
  const name = $('project-name').value.trim() || 'Bez nazwy';
  store.state.name = name;
  if (store.DEMO) { downloadProject(); return; }
  if (!store.token) { openAuth('login'); alert(i18n.t('auth.needLogin')); return; }
  try {
    const body = { name, data: store.serializeProject() };
    if (store.state._serverId) await api('/api/project/' + store.state._serverId, { method: 'PUT', body });
    else { const r = await api('/api/project', { method: 'POST', body }); store.state._serverId = r.id; }
    try { refreshSaveStatus(); } catch (e) {}
    alert('Zapisano projekt.');
  } catch (err2) { alert('Błąd zapisu: ' + err2.message); }
}

export async function openProjects() {
  $('overlay-projects').classList.remove('hidden');
  const c = $('projects-content');
  if (store.DEMO) { c.innerHTML = '<p>Tryb demo: zapisuj i wczytuj projekty jako pliki JSON (Pobierz / Wgraj).</p>'; return; }
  if (!store.token) { c.innerHTML = '<p>Zaloguj się, aby zobaczyć projekty na serwerze.</p>'; return; }
  c.innerHTML = '<p>Ładowanie…</p>';
  try {
    const list = await api('/api/projects');
    if (!list.length) { c.innerHTML = '<p>Brak zapisanych projektów.</p>'; return; }
    c.innerHTML = '';
    list.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'project-row';
      const nm = document.createElement('span'); nm.className = 'pname'; nm.textContent = p.name;
      const dt = document.createElement('span'); dt.className = 'pdate'; dt.textContent = new Date(p.updatedAt * 1000).toLocaleString();
      const open = document.createElement('button'); open.textContent = 'Otwórz';
      const del = document.createElement('button'); del.textContent = 'Usuń';
      open.onclick = async () => {
        const r = await api('/api/project/' + p.id);
        store.applyProjectData(r.data); store.state._serverId = p.id; store.setSelectedId(null);
        resetSharePresentation(); // S553: otwarcie projektu = zwykle oswietlenie (bez HDRI z ?share=)
        store.clearHistory();
        $('overlay-projects').classList.add('hidden');
        store.hooks.afterStateChange();
        store.hooks.afterProjectLoad();
        try { refreshSaveStatus(); } catch (e) {}
      };
      del.onclick = async () => {
        if (!confirm('Usunąć projekt "' + p.name + '"?')) return;
        await api('/api/project/' + p.id, { method: 'DELETE' });
        openProjects();
      };
      row.append(nm, dt, open, del);
      c.appendChild(row);
    });
  } catch (err2) { c.innerHTML = '<p class="error">' + store.escapeHtml(err2.message) + '</p>'; }
}

export function newProject() {
  if (store.state && store.state.elements.length && !confirm('Rozpocząć nowy projekt? Niezapisane zmiany zostaną utracone.')) return;
  store.pushUndo();
  store.resetProjectDefaults();
  store.applyProjectData(store.emptyState());
  resetSharePresentation(); // S553: Nowy projekt = zwykle oswietlenie (bez HDRI z ?share=)
  store.setSelectedId(null);
  store.hooks.afterStateChange();
  store.hooks.afterProjectLoad();
}

export function downloadProject() {
  const data = store.serializeProject();
  store.download((store.state.name || 'projekt').replace(/[^a-z0-9_ąęółśćńżź-]+/gi, '_') + '.stolarz.json', JSON.stringify(data, null, 2), 'application/json');
}

export function importProject(file) {
  const fr = new FileReader();
  fr.onload = () => {
    try {
      const data = JSON.parse(fr.result);
      if (!data || !Array.isArray(data.elements)) throw new Error('Nieprawidłowy format pliku');
      store.pushUndo();
      data.elements = data.elements || [];
      data.hardware = data.hardware || [];
      data.materials = data.materials || store.clone(store.DEFAULT_MATERIALS);
      data.groups = data.groups || [];
      delete data._serverId;
      store.applyProjectData(data); store.setSelectedId(null);
      resetSharePresentation(); // S553: import projektu = zwykle oswietlenie (bez HDRI z ?share=)
      store.hooks.afterStateChange();
      store.hooks.afterProjectLoad();
    } catch (e) { alert('Nie udało się wczytać pliku: ' + e.message); }
  };
  fr.readAsText(file);
}
