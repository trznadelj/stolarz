// S195: karta pomiaru pomieszczenia — model, formularz, wydruk i CSV.
// Dane zapisują się w projekcie (store.state.measurement), bez backendu.
import { t, getLang } from './i18n.js';
import { escXml } from './format.js';

export function emptyMeasurement() {
  return {
    measuredBy: '',
    date: '',
    signature: '',
    width: ['', '', ''],
    depth: ['', '', ''],
    height: ['', '', ''],
    diagonals: ['', ''],
    plumb: '',
    slopes: '',
    columns: '',
    openings: [],
    water: '',
    power: '',
    otherInst: '',
    notes: ''
  };
}

function str(v) { return v == null ? '' : String(v); }
function arr(v, n) {
  const a = Array.isArray(v) ? v.slice(0, n) : [];
  while (a.length < n) a.push('');
  return a.map(str);
}

export function normalizeMeasurement(m) {
  const o = (m && typeof m === 'object') ? m : {};
  const out = emptyMeasurement();
  out.measuredBy = str(o.measuredBy);
  out.date = str(o.date);
  out.signature = str(o.signature);
  out.width = arr(o.width, 3);
  out.depth = arr(o.depth, 3);
  out.height = arr(o.height, 3);
  out.diagonals = arr(o.diagonals, 2);
  out.plumb = str(o.plumb);
  out.slopes = str(o.slopes);
  out.columns = str(o.columns);
  out.water = str(o.water);
  out.power = str(o.power);
  out.otherInst = str(o.otherInst);
  out.notes = str(o.notes);
  out.openings = (Array.isArray(o.openings) ? o.openings : []).filter((x) => x && typeof x === 'object').map((op) => ({
    type: ['window', 'door', 'other'].indexOf(op.type) >= 0 ? op.type : 'window',
    width: str(op.width),
    height: str(op.height),
    sill: str(op.sill),
    note: str(op.note)
  }));
  return out;
}

export function setField(m, path, value) {
  const data = normalizeMeasurement(m);
  const p = String(path || '').split('.');
  if (!p.length) return data;
  if (p[0] === 'openings' && p.length >= 3) {
    const i = parseInt(p[1], 10);
    if (Number.isInteger(i) && data.openings[i]) data.openings[i][p[2]] = str(value);
  } else if ((p[0] === 'width' || p[0] === 'depth' || p[0] === 'height' || p[0] === 'diagonals') && p.length === 2) {
    const i = parseInt(p[1], 10);
    if (Number.isInteger(i) && i >= 0 && i < data[p[0]].length) data[p[0]][i] = str(value);
  } else if (p.length === 1 && Object.prototype.hasOwnProperty.call(data, p[0])) {
    data[p[0]] = str(value);
  }
  return data;
}

export function addOpening(m) {
  const data = normalizeMeasurement(m);
  data.openings.push({ type: 'window', width: '', height: '', sill: '', note: '' });
  return data;
}

export function removeOpening(m, index) {
  const data = normalizeMeasurement(m);
  const i = parseInt(index, 10);
  if (Number.isInteger(i) && i >= 0 && i < data.openings.length) data.openings.splice(i, 1);
  return data;
}

export function measurementHasData(m) {
  const d = normalizeMeasurement(m);
  if (d.measuredBy || d.date || d.signature || d.plumb || d.slopes || d.columns || d.water || d.power || d.otherInst || d.notes) return true;
  if (d.openings.length) return true;
  return ['width', 'depth', 'height', 'diagonals'].some((k) => d[k].some((v) => String(v).trim() !== ''));
}

function inputField(labelKey, path, value, opts) {
  const ro = opts && opts.readonly ? ' disabled' : '';
  return '<label class="meas-field"><span>' + escXml(t(labelKey)) + '</span><input type="text" inputmode="decimal" enterkeyhint="done" data-mfield="' + path + '" value="' + escXml(value) + '"' + ro + '></label>';
}

function textField(labelKey, path, value, opts) {
  const ro = opts && opts.readonly ? ' disabled' : '';
  return '<label class="meas-field meas-field-wide"><span>' + escXml(t(labelKey)) + '</span><textarea rows="2" data-mfield="' + path + '"' + ro + '>' + escXml(value) + '</textarea></label>';
}

function dimRow(labelKey, pathBase, values, opts) {
  let html = '<div class="meas-dim-row"><span class="meas-dim-label">' + escXml(t(labelKey)) + '</span>';
  values.forEach((v, i) => {
    const ro = opts && opts.readonly ? ' disabled' : '';
    html += '<label class="meas-num"><span>' + (i + 1) + '</span><input type="text" inputmode="decimal" enterkeyhint="done" data-mfield="' + pathBase + '.' + i + '" value="' + escXml(v) + '"' + ro + '></label>';
  });
  return html + '</div>';
}

export function measurementFormHTML(m, opts) {
  const o = opts || {};
  const d = normalizeMeasurement(m);
  const ro = !!o.readonly;
  let html = '<div class="meas-form" data-meas-form' + (ro ? ' data-readonly="1"' : '') + '>';
  html += '<div class="meas-meta">' + inputField('meas.by', 'measuredBy', d.measuredBy, o) +
    '<label class="meas-field"><span>' + escXml(t('meas.date')) + '</span><input type="date" data-mfield="date" value="' + escXml(d.date) + '"' + (ro ? ' disabled' : '') + '></label>' +
    '</div>';
  html += '<h3>' + escXml(t('meas.sec.dims')) + '</h3>';
  html += '<p class="hint">' + escXml(t('meas.dimsHint')) + '</p>';
  html += '<div class="meas-dims">' +
    dimRow('meas.width', 'width', d.width, o) +
    dimRow('meas.depth', 'depth', d.depth, o) +
    dimRow('meas.height', 'height', d.height, o) +
    dimRow('meas.diagonals', 'diagonals', d.diagonals.map((v, i) => v), o) +
    '</div>';
  html += '<div class="meas-grid2">' +
    inputField('meas.plumb', 'plumb', d.plumb, o) +
    textField('meas.slopes', 'slopes', d.slopes, o) +
    textField('meas.columns', 'columns', d.columns, o) +
    '</div>';
  html += '<h3>' + escXml(t('meas.sec.openings')) + '</h3>';
  html += '<p class="hint">' + escXml(t('meas.openingsHint')) + '</p>';
  html += '<div class="meas-openings">';
  d.openings.forEach((op, i) => {
    const dis = ro ? ' disabled' : '';
    html += '<div class="meas-opening">';
    html += '<label class="meas-field"><span>' + escXml(t('meas.opening.type')) + '</span><select data-mfield="openings.' + i + '.type"' + dis + '>' +
      ['window', 'door', 'other'].map((tp) => '<option value="' + tp + '"' + (op.type === tp ? ' selected' : '') + '>' + escXml(t('meas.opening.' + tp)) + '</option>').join('') +
      '</select></label>';
    html += '<label class="meas-field"><span>' + escXml(t('meas.opening.width')) + '</span><input type="text" inputmode="decimal" data-mfield="openings.' + i + '.width" value="' + escXml(op.width) + '"' + dis + '></label>';
    html += '<label class="meas-field"><span>' + escXml(t('meas.opening.height')) + '</span><input type="text" inputmode="decimal" data-mfield="openings.' + i + '.height" value="' + escXml(op.height) + '"' + dis + '></label>';
    html += '<label class="meas-field"><span>' + escXml(t('meas.opening.sill')) + '</span><input type="text" inputmode="decimal" data-mfield="openings.' + i + '.sill" value="' + escXml(op.sill) + '"' + dis + '></label>';
    html += '<label class="meas-field meas-opening-note"><span>' + escXml(t('meas.opening.note')) + '</span><input type="text" data-mfield="openings.' + i + '.note" value="' + escXml(op.note) + '"' + dis + '></label>';
    if (!ro) html += '<button type="button" class="meas-del" data-meas-del="' + i + '" title="' + escXml(t('meas.remove')) + '">✕</button>';
    html += '</div>';
  });
  html += '</div>';
  if (!ro) html += '<button type="button" class="meas-add" data-meas-add="opening">+ ' + escXml(t('meas.addOpening')) + '</button>';
  html += '<h3>' + escXml(t('meas.sec.installs')) + '</h3>';
  html += '<div class="meas-grid2">' +
    textField('meas.water', 'water', d.water, o) +
    textField('meas.power', 'power', d.power, o) +
    textField('meas.otherInst', 'otherInst', d.otherInst, o) +
    '</div>';
  html += '<h3>' + escXml(t('meas.sec.notes')) + '</h3>';
  html += textField('meas.notes', 'notes', d.notes, o);
  html += '<div class="meas-sign">' + inputField('meas.signature', 'signature', d.signature, o) + '</div>';
  html += '</div>';
  return html;
}

function val(v) { return String(v == null ? '' : v).trim() || '—'; }
function esc(s) { return escXml(s); }

export function measurementPrintHTML(m, opts) {
  const o = opts || {};
  const d = normalizeMeasurement(m);
  const lang = getLang() === 'en' ? 'en' : 'pl';
  const project = o.project || '';
  const date = d.date || o.date || '';
  const title = t('meas.title');
  const rows = (labelKey, arrV) => arrV.map((v, i) => '<td>' + esc(val(v)) + '</td>').join('');
  const emptyTds = (n) => new Array(n).fill('<td>&nbsp;</td>').join('');
  let html = '<!doctype html><html lang="' + lang + '"><head><meta charset="utf-8"><title>' + esc(title) + (project ? ' — ' + esc(project) : '') + '</title><style>' +
    '@page{size:A4;margin:10mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#111;background:#fff;margin:0;padding:0;font-size:11pt}' +
    '.no-print{display:flex;gap:12px;align-items:center;padding:6mm 8mm}.no-print button{font-size:16px;font-weight:700;padding:10px 18px;cursor:pointer}' +
    '.sheet{padding:0 8mm 8mm}h1{font-size:18pt;margin:0 0 2mm}h2{font-size:12pt;margin:6mm 0 2mm;border-bottom:1.5px solid #111;padding-bottom:1mm}' +
    'table{width:100%;border-collapse:collapse}th,td{border:1px solid #111;padding:2mm;text-align:left;vertical-align:top}th{background:#eee;font-size:9.5pt}' +
    '.dim th{width:26%}.open td,.open th{font-size:10pt}.field{margin:0 0 3mm}.label{font-weight:700;font-size:9.5pt}.box{border:1px solid #111;min-height:9mm;padding:2mm;white-space:pre-wrap}' +
    '.sign{display:grid;grid-template-columns:1.2fr 0.7fr 1.1fr;gap:8mm;margin-top:10mm}.sign .line{border-bottom:1px solid #111;height:10mm}' +
    '@media print{.no-print{display:none!important}}' +
    '</style></head><body><div class="no-print"><button type="button" onclick="window.print()">🖨 ' + esc(t('meas.print')) + '</button><span>' + esc(title) + (project ? ' — ' + esc(project) : '') + '</span></div>';
  html += '<div class="sheet"><h1>' + esc(title) + '</h1>';
  html += '<p><b>' + esc(t('meas.project')) + ':</b> ' + esc(val(project)) + ' &nbsp;·&nbsp; <b>' + esc(t('meas.date')) + ':</b> ' + esc(val(date)) + ' &nbsp;·&nbsp; <b>' + esc(t('meas.by')) + ':</b> ' + esc(val(d.measuredBy)) + '</p>';
  html += '<h2>' + esc(t('meas.sec.dims')) + ' <span style="font-weight:400">(' + esc(t('meas.mm')) + ')</span></h2>';
  html += '<table class="dim"><thead><tr><th></th><th>1</th><th>2</th><th>3</th><th>' + esc(t('meas.avg')) + '</th></tr></thead><tbody>';
  const avg = (a) => {
    const nums = a.map((x) => parseFloat(String(x).replace(',', '.'))).filter((n) => Number.isFinite(n));
    return nums.length ? String(Math.round((nums.reduce((s, n) => s + n, 0) / nums.length) * 10) / 10) : '—';
  };
  html += '<tr><th>' + esc(t('meas.width')) + '</th>' + rows('meas.width', d.width) + '<td>' + avg(d.width) + '</td></tr>';
  html += '<tr><th>' + esc(t('meas.depth')) + '</th>' + rows('meas.depth', d.depth) + '<td>' + avg(d.depth) + '</td></tr>';
  html += '<tr><th>' + esc(t('meas.height')) + '</th>' + rows('meas.height', d.height) + '<td>' + avg(d.height) + '</td></tr>';
  html += '<tr><th>' + esc(t('meas.diagonals')) + '</th>' + rows('meas.diagonals', d.diagonals) + '<td>&nbsp;</td></tr>';
  html += '</tbody></table>';
  html += '<table style="margin-top:4mm"><tbody>';
  html += '<tr><th style="width:26%">' + esc(t('meas.plumb')) + '</th><td>' + esc(val(d.plumb)) + '</td></tr>';
  html += '<tr><th>' + esc(t('meas.slopes')) + '</th><td>' + esc(val(d.slopes)) + '</td></tr>';
  html += '<tr><th>' + esc(t('meas.columns')) + '</th><td>' + esc(val(d.columns)) + '</td></tr>';
  html += '</tbody></table>';
  html += '<h2>' + esc(t('meas.sec.openings')) + '</h2>';
  if (d.openings.length) {
    html += '<table class="open"><thead><tr><th>#</th><th>' + esc(t('meas.opening.type')) + '</th><th>' + esc(t('meas.opening.width')) + '</th><th>' + esc(t('meas.opening.height')) + '</th><th>' + esc(t('meas.opening.sill')) + '</th><th>' + esc(t('meas.opening.note')) + '</th></tr></thead><tbody>';
    d.openings.forEach((op, i) => {
      html += '<tr><td>' + (i + 1) + '</td><td>' + esc(t('meas.opening.' + op.type)) + '</td><td>' + esc(val(op.width)) + '</td><td>' + esc(val(op.height)) + '</td><td>' + esc(val(op.sill)) + '</td><td>' + esc(val(op.note)) + '</td></tr>';
    });
    html += '</tbody></table>';
  } else {
    html += '<table class="open"><thead><tr><th>#</th><th>' + esc(t('meas.opening.type')) + '</th><th>' + esc(t('meas.opening.width')) + '</th><th>' + esc(t('meas.opening.height')) + '</th><th>' + esc(t('meas.opening.sill')) + '</th><th>' + esc(t('meas.opening.note')) + '</th></tr></thead><tbody>';
    for (let i = 0; i < 3; i++) html += '<tr><td>' + (i + 1) + '</td>' + emptyTds(5) + '</tr>';
    html += '</tbody></table>';
  }
  html += '<h2>' + esc(t('meas.sec.installs')) + '</h2><table><tbody>';
  html += '<tr><th style="width:26%">' + esc(t('meas.water')) + '</th><td>' + esc(val(d.water)) + '</td></tr>';
  html += '<tr><th>' + esc(t('meas.power')) + '</th><td>' + esc(val(d.power)) + '</td></tr>';
  html += '<tr><th>' + esc(t('meas.otherInst')) + '</th><td>' + esc(val(d.otherInst)) + '</td></tr>';
  html += '</tbody></table>';
  html += '<h2>' + esc(t('meas.sec.notes')) + '</h2><div class="box">' + esc(d.notes || '—') + '</div>';
  html += '<div class="sign"><div><div class="label">' + esc(t('meas.signature')) + ' / ' + esc(t('meas.by')) + '</div><div class="line"></div></div><div><div class="label">' + esc(t('meas.date')) + '</div><div class="line"></div></div><div><div class="label">' + esc(t('meas.sign')) + '</div><div class="line"></div></div></div>';
  html += '</div></body></html>';
  return html;
}

function csvCell(v) {
  const s = String(v == null ? '' : v);
  if (/[";\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function measurementCSV(m, opts) {
  const o = opts || {};
  const d = normalizeMeasurement(m);
  const L = ['Pole;Wartosc'];
  const add = (k, v) => L.push(csvCell(k) + ';' + csvCell(v));
  add(t('meas.project'), o.project || '');
  add(t('meas.by'), d.measuredBy);
  add(t('meas.date'), d.date || o.date || '');
  ['width', 'depth', 'height', 'diagonals'].forEach((key) => {
    d[key].forEach((v, i) => add(t('meas.' + key) + ' ' + (i + 1), v));
  });
  add(t('meas.plumb'), d.plumb);
  add(t('meas.slopes'), d.slopes);
  add(t('meas.columns'), d.columns);
  add(t('meas.water'), d.water);
  add(t('meas.power'), d.power);
  add(t('meas.otherInst'), d.otherInst);
  add(t('meas.notes'), d.notes);
  add(t('meas.signature'), d.signature);
  if (d.openings.length) {
    add(t('meas.sec.openings'), '');
    d.openings.forEach((op, i) => {
      add(t('meas.opening.nr') + ' ' + (i + 1), [t('meas.opening.' + op.type), op.width, op.height, op.sill, op.note].join(' | '));
    });
  }
  return L.join('\n');
}
