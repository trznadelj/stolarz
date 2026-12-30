// S413: import CSV/TSV listy cięcia (wzór: CutList Optimizer / OptiCut / OpenCutList / cutlist-mcp „csv_generico”).
// Nagłówki z aliasami PL/EN/ES (bez akcentów/wielkości liter), auto-detekcja separatora (; , tab |),
// BOM UTF-8, przecinek dziesiętny. Każdy wiersz → płyta (type panel) W×H×grubość; qty → kopie;
// materiał po nazwie (fallback: pierwszy); okleina z kolumn canto_*/okleina_*/edge_* lub kolumny okleina/canto.
import * as store from './store.js';
import * as i18n from './i18n.js';

const DEFAULT_THICKNESS = 18;

export function normalizeText(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\u0142/g, 'l');
}
export function normKey(s) {
  return normalizeText(s).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

export const CUTLIST_HEADERS = {
  name: ['nazwa', 'name', 'nome', 'nombre', 'pieza', 'part', 'designation', 'element', 'denominacion', 'descripcion', 'description', 'opis'],
  length: ['dlugosc', 'length', 'largo', 'dl', 'len', 'longitud', 'largo_mm', 'dlugosc_mm'],
  width: ['szerokosc', 'width', 'ancho', 'szer', 'ancho_mm', 'szerokosc_mm', 'wide'],
  qty: ['ilosc', 'quantity', 'cantidad', 'qty', 'szt', 'sztuk', 'cant', 'count', 'pcs', 'unidades'],
  thickness: ['grubosc', 'thickness', 'espesor', 'thk', 'gr', 'grosor'],
  material: ['material', 'material_id', 'materialname', 'material_nombre'],
  group: ['grupa', 'group', 'grupo'],
  notes: ['notatki', 'notes', 'nota', 'notas', 'note', 'komentarz', 'comment', 'uwagi'],
  label: ['etiqueta', 'label', 'etykieta', 'tag'],
  grain: ['veta', 'grain', 'sloj', 'uslojenie', 'grain_direction', 'kierunek', 'kierunek_slajsu']
};
const EDGE_GENERIC = ['okleina', 'canto', 'edge', 'krawedz', 'krawedzie', 'edge_banding', 'edgebanding', 'canteado', 'tapeta'];
const EDGE_PREFIX = /^(?:canto|okleina|edge)_(.+)$/;

// Separator: najczęściej występujący w pierwszym niepustym wierszu (poza cudzysłowami).
export function detectDelimiter(text) {
  const clean = String(text == null ? '' : text).replace(/^\uFEFF/, '');
  const first = clean.split(/\r?\n/).find((l) => l.trim() !== '') || '';
  const counts = { ';': 0, ',': 0, '\t': 0, '|': 0 };
  let inQ = false;
  for (let i = 0; i < first.length; i++) {
    const ch = first[i];
    if (ch === '"') { inQ = !inQ; continue; }
    if (inQ) continue;
    if (counts[ch] != null) counts[ch]++;
  }
  let best = '', bestN = 0;
  [';', '\t', '|', ','].forEach((d) => { if (counts[d] > bestN) { best = d; bestN = counts[d]; } });
  return best || ';';
}

// Tabela z tekstu (obsługa cudzysłowów "..." z separatorami i znakami nowej linii w środku).
export function parseTable(text, delim) {
  const s = String(text == null ? '' : text).replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], cell = '', inQ = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQ) {
      if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else inQ = false; }
      else cell += ch;
    } else if (ch === '"' && cell === '') inQ = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// Liczba z przecinkiem dziesiętnym („98,5”), spacjami i jednostkami („732 mm”).
export function parseNumber(v) {
  let s = String(v == null ? '' : v).trim();
  if (!s) return NaN;
  s = s.replace(/\u00a0/g, ' ').replace(/\s*(mm|cm|m)\s*$/i, '').replace(/\s+/g, '');
  if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(',', '.');
  return Number(s);
}

export function parseTruthy(v) {
  const s = normalizeText(v);
  if (!s) return false;
  if (['0', 'no', 'nie', 'non', 'false', 'n', '-'].indexOf(s) >= 0) return false;
  return true;
}

// Nagłówki → indeksy kolumn + kolumny okleiny (canto_l1/l2 → długie: top/bottom; canto_c1/c2 → krótkie: left/right).
export function mapHeaders(headerCells) {
  const map = { name: -1, length: -1, width: -1, qty: -1, thickness: -1, material: -1, group: -1, notes: -1, label: -1, grain: -1, edgeGen: -1 };
  const edgeRaw = [];
  (headerCells || []).forEach((cell, idx) => {
    const k = normKey(cell);
    if (!k) return;
    let done = false;
    for (const field of Object.keys(CUTLIST_HEADERS)) {
      if (map[field] < 0 && CUTLIST_HEADERS[field].indexOf(k) >= 0) { map[field] = idx; done = true; break; }
    }
    if (done) return;
    if (EDGE_GENERIC.indexOf(k) >= 0) { if (map.edgeGen < 0) map.edgeGen = idx; return; }
    if (EDGE_PREFIX.test(k)) edgeRaw.push({ idx, key: k });
  });
  const edges = {};
  const letters = edgeRaw.map((r) => ({ idx: r.idx, s: r.key.replace(EDGE_PREFIX, '$1') }));
  const hasLong = letters.some((x) => x.s === 'l1' || x.s === 'l2' || x.s === 'top' || x.s === 'bottom');
  const setE = (target, idx) => { if (edges[target] == null) edges[target] = idx; };
  letters.forEach(({ idx, s }) => {
    if (s === 'l1' || s === 'top') setE('top', idx);
    else if (s === 'l2' || s === 'bottom') setE('bottom', idx);
    else if (s === 'c1' || s === 'left') setE('left', idx);
    else if (s === 'c2' || s === 'right') setE('right', idx);
    else if (s === 'c3') setE(hasLong ? 'left' : 'top', idx);
    else if (s === 'c4') setE(hasLong ? 'right' : 'bottom', idx);
    else if (s === 'all') setE('all', idx);
  });
  map.edges = edges;
  return map;
}

function edgesFor(row, hm) {
  const cell = (i) => (i >= 0 && i < row.length ? String(row[i]).trim() : '');
  const targets = hm.edges || {};
  const any = Object.keys(targets).length > 0;
  const gen = cell(hm.edgeGen);
  if (!any) {
    if (hm.edgeGen >= 0 && parseTruthy(gen)) return { top: true, bottom: true, left: true, right: true };
    return { top: false, bottom: false, left: false, right: false };
  }
  const out = { top: false, bottom: false, left: false, right: false };
  if (targets.all != null && parseTruthy(cell(targets.all))) { out.top = out.bottom = out.left = out.right = true; }
  ['top', 'bottom', 'left', 'right'].forEach((e) => { if (targets[e] != null && parseTruthy(cell(targets[e]))) out[e] = true; });
  if (hm.edgeGen >= 0 && parseTruthy(gen)) out.top = out.bottom = out.left = out.right = true;
  return out;
}

// Parsuje tekst listy cięcia. Zwraca { delimiter, headers, items, errors }.
// items: { name, length, width, thickness, qty, material, edges, group, label, notes, grain, row }
export function parseCutlist(text, opts) {
  const o = opts || {};
  const clean = String(text == null ? '' : text).replace(/^\uFEFF/, '');
  const delimiter = o.delimiter || detectDelimiter(clean);
  const errors = [];
  const rows = parseTable(clean, delimiter).filter((r) => r.some((c) => String(c).trim() !== ''));
  const empty = () => ({ delimiter, headers: [], items: [], errors });
  if (!rows.length) { errors.push({ row: 0, message: i18n.t('cutlistImport.err.empty') }); return empty(); }
  const hm = mapHeaders(rows[0]);
  if (hm.length < 0 || hm.width < 0) { errors.push({ row: 1, message: i18n.t('cutlistImport.err.noColumns') }); return Object.assign(empty(), { headers: rows[0].map((c) => String(c).trim()) }); }
  const items = [];
  let fallbackNo = 0;
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const lineNo = r + 1;
    const cell = (i) => (i >= 0 && i < row.length ? String(row[i]).trim() : '');
    const length = parseNumber(cell(hm.length));
    const width = parseNumber(cell(hm.width));
    let bad = '';
    if (!(length > 0)) bad = i18n.t('cutlistImport.err.length');
    else if (!(width > 0)) bad = i18n.t('cutlistImport.err.width');
    const qtyRaw = cell(hm.qty);
    const qty = qtyRaw === '' ? 1 : Math.round(parseNumber(qtyRaw));
    if (!bad && !(qty >= 1)) bad = i18n.t('cutlistImport.err.qty');
    const thkRaw = cell(hm.thickness);
    const thickness = thkRaw === '' ? DEFAULT_THICKNESS : parseNumber(thkRaw);
    if (!bad && !(thickness > 0)) bad = i18n.t('cutlistImport.err.thickness');
    if (bad) { errors.push({ row: lineNo, message: bad }); continue; }
    fallbackNo++;
    let name = cell(hm.name);
    if (!name) name = i18n.t('cutlistImport.fallbackName') + ' ' + fallbackNo;
    const grainRaw = normalizeText(cell(hm.grain));
    const grain = grainRaw === '' ? null : (['si', 'sí', '1', 'yes', 'tak', 'true', 'y', 't'].indexOf(grainRaw) >= 0);
    items.push({
      row: lineNo, name, length, width, thickness, qty,
      material: cell(hm.material), edges: edgesFor(row, hm),
      group: cell(hm.group), label: cell(hm.label), notes: cell(hm.notes), grain
    });
  }
  if (!items.length && !errors.length) errors.push({ row: 0, message: i18n.t('cutlistImport.err.empty') });
  return { delimiter, headers: rows[0].map((c) => String(c).trim()), items, errors };
}

function normMaterial(s) {
  return normalizeText(s).replace(/[^a-z0-9]+/g, ' ').trim();
}

// Dopasowanie materiału po nazwie/id do istniejących materiałów; fallback: pierwszy materiał.
export function matchMaterialName(value, materials) {
  const list = Array.isArray(materials) && materials.length ? materials : [];
  if (!list.length) return null;
  const raw = String(value == null ? '' : value).trim();
  if (!raw) return list[0].id;
  const nv = normMaterial(raw);
  if (nv) {
    // S617: dopasowanie takze po starej nazwie (legacyName), kodzie producenta (U702/3025) i etykiecie „Producent Kod”
    for (const m of list) {
      const names = [m.id, m.name, m.legacyName].concat(Array.isArray(m.aliases) ? m.aliases : []);
      if (names.some((nm) => nm && normMaterial(nm) === nv)) return m.id;
      if (m.code && normMaterial(m.code) === nv) return m.id;
      if (m.producer && m.code && normMaterial(m.producer + ' ' + m.code) === nv) return m.id;
    }
    const cands = [];
    list.forEach((m) => {
      [m.name, m.legacyName].concat(Array.isArray(m.aliases) ? m.aliases : []).forEach((nm) => { const n = normMaterial(nm); if (n.length >= 4) cands.push({ id: m.id, n }); });
      if (m.producer && m.code) { const n = normMaterial(m.producer + ' ' + m.code); if (n.length >= 4) cands.push({ id: m.id, n }); }
    });
    const hit = cands.find((x) => nv.indexOf(x.n) >= 0 || x.n.indexOf(nv) >= 0)
      || cands.find((x) => { const w = x.n.split(' ')[0]; return w.length >= 5 && nv.indexOf(w) >= 0; });
    if (hit) return hit.id;
  }
  return list[0].id;
}

// Parsuje + dopasowuje materiały (do zastosowania przez applyCutlistImport albo dla podglądu).
export function prepareCutlist(text, opts) {
  const parsed = parseCutlist(text, opts);
  const mats = (store.state && store.state.materials) || [];
  parsed.items.forEach((it) => { it.materialId = matchMaterialName(it.material, mats); });
  return parsed;
}

// Dodaje płyty do projektu (jedna grupa „Import listy cięcia”, płyty leżą płasko w siatce 6 kolumn).
export function applyCutlistImport(parsed, opts) {
  const o = opts || {};
  const st = store.state;
  if (!st.elements) st.elements = [];
  if (!st.groups) st.groups = [];
  const gname = o.groupName || i18n.t('cutlistImport.group');
  const gid = store.newId('g');
  const COLS = 6, DX = 700, DZ = 700;
  const defEdge = { top: false, bottom: false, left: false, right: false };
  let n = 0;
  (parsed.items || []).forEach((it) => {
    for (let k = 0; k < it.qty; k++) {
      const col = n % COLS, rowIdx = Math.floor(n / COLS);
      const el = store.newPanel({
        id: store.newId(), name: it.name, width: it.length, height: it.width, thickness: it.thickness,
        materialId: it.materialId || undefined, grain: it.grain ? 90 : 0,
        edgeBanding: Object.assign({}, it.edges || defEdge),
        transform: { x: (col - (COLS - 1) / 2) * DX, y: Math.round((it.thickness || DEFAULT_THICKNESS) / 2 * 10) / 10, z: -rowIdx * DZ, rx: -Math.PI / 2, ry: 0, rz: 0 },
        groupId: gid
      });
      el.importSrc = 'cutlist';
      if (it.notes) el.notes = it.notes;
      if (it.label) el.label = it.label;
      if (it.group) el.cutlistGroup = it.group;
      st.elements.push(el);
      n++;
    }
  });
  st.groups.push({ id: gid, name: gname, memberIds: st.elements.filter((e) => e && e.groupId === gid).map((e) => e.id), importCutlist: true });
  return { elements: n, groupId: gid, groupName: gname };
}

// Pełny import z tekstu (parse + materiały + dodanie do projektu). Bez pushUndo — to robi UI.
export function importCutlistText(text, opts) {
  const prepared = prepareCutlist(text, opts);
  if (!prepared.items.length) return { ok: false, imported: 0, items: 0, elements: 0, errors: prepared.errors, delimiter: prepared.delimiter, groupId: null };
  const res = applyCutlistImport(prepared, opts);
  return { ok: true, imported: res.elements, items: prepared.items.length, elements: res.elements, errors: prepared.errors, delimiter: prepared.delimiter, groupId: res.groupId, groupName: res.groupName };
}
