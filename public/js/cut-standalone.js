import { t, getLang } from './i18n.js';
import {
  packItems, planPanels, chooseCutMode, cutDXF, cutCSV, cutListCSV, placedGrainAngle,
  DEFAULT_BOARD_W, DEFAULT_BOARD_H, DEFAULT_KERF, DEFAULT_TRIM,
  BOARD_FORMATS, CUT_CRITERIA, DEFAULT_CRITERION
} from './cut.js';
import { tf, escLite as esc } from './util.js';
import { loadRemnants, saveRemnants, updateInventoryFromPlan, remnantsSummary, addRemnants, normalizeRemnant, REMNANT_MIN_W, REMNANT_MIN_H } from './remnants.js';
import { sawPlan, sawPlanHTML, sawPlanText, sawPlanCSV } from './cut-saw.js';

var canvas = document.getElementById('canvas');
var ctx = canvas.getContext('2d');
var summaryEl = document.getElementById('summary');
var modeNoteEl = document.getElementById('mode-note');
var bwEl = document.getElementById('bw'), bhEl = document.getElementById('bh'), kerfEl = document.getElementById('kerf'), trimEl = document.getElementById('trim');
var trimOnEl = document.getElementById('trimOn');
var rotEl = document.getElementById('rot');
var ignoreGrainEl = document.getElementById('ignoreGrain');
var criterionEl = document.getElementById('criterion');
var fmtEl = document.getElementById('fmt');
var useRemnantsEl = document.getElementById('useRemnants');
var remSummaryEl = document.getElementById('remnants-summary');
var remListEl = document.getElementById('remnants-list');
var sawModeEl = document.getElementById('sawMode');
var remMatEl = document.getElementById('rem-mat');
var remTEl = document.getElementById('rem-t');
var remWEl = document.getElementById('rem-w');
var remHEl = document.getElementById('rem-h');
var remAddBtn = document.getElementById('rem-add-btn');
var remAddMsgEl = document.getElementById('rem-add-msg');

var data = {};
try { data = JSON.parse(localStorage.getItem('stolarz_cut_data') || '{}'); } catch (e) {}
var saved = {};
try { saved = JSON.parse(localStorage.getItem('stolarz_cut_opts') || '{}'); } catch (e) {}
var panels = (data.panels || []).slice();

var boardW = Number(data.boardW) || Number(saved.boardW) || DEFAULT_BOARD_W;
var boardH = Number(data.boardH) || Number(saved.boardH) || DEFAULT_BOARD_H;
var kerf = Number(data.kerf) || Number(saved.kerf) || DEFAULT_KERF;
var trimOn = saved.trimOn !== false;
var trim = (data.trim != null && isFinite(Number(data.trim))) ? Math.max(0, Number(data.trim))
  : ((saved.trim != null && isFinite(Number(saved.trim))) ? Math.max(0, Number(saved.trim)) : DEFAULT_TRIM);
var criterion = CUT_CRITERIA.indexOf(saved.criterion) >= 0 ? saved.criterion : DEFAULT_CRITERION;
var ignoreGrain = !!saved.ignoreGrain;
var fmtMode = saved.fmtMode && (saved.fmtMode === 'auto' || saved.fmtMode === 'custom' || BOARD_FORMATS.some(function (f) { return f.id === saved.fmtMode; })) ? saved.fmtMode : 'auto';
var modeInfo = null;
var sawMode = saved.sawMode === true; // S639: tryb „sterowanie piłą” — lista kroków cięcia na arkuszu
var remnantMin = { minW: REMNANT_MIN_W, minH: REMNANT_MIN_H }; // S639: próg odpadku 300×200 mm
var remnantInv = loadRemnants(null, remnantMin);
var planAdded = [];
try { planAdded = JSON.parse(localStorage.getItem('stolarz_remnants_plan_added') || '[]'); } catch (e) { planAdded = []; }
var savings = { savedSheets: 0, remnantGroups: 0, remnantUsedArea: 0, remnantItems: 0 };

// Teksty interfejsu wg wybranego języka (PL/EN).
function applyTexts() {
  document.documentElement.lang = getLang();
  document.title = t('cut.title');
  document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
}

function fillFormatSelect() {
  if (!fmtEl) return;
  fmtEl.innerHTML = '';
  var a = document.createElement('option');
  a.value = 'auto';
  a.textContent = t('cut.format.auto');
  fmtEl.appendChild(a);
  BOARD_FORMATS.forEach(function (f) {
    var o = document.createElement('option');
    o.value = f.id;
    o.textContent = t(f.nameKey || 'cut.format.std');
    fmtEl.appendChild(o);
  });
  var c = document.createElement('option');
  c.value = 'custom';
  c.textContent = t('cut.format.custom');
  fmtEl.appendChild(c);
}
function syncFormat() {
  if (!fmtEl) return;
  if (fmtMode === 'auto') { fmtEl.value = 'auto'; return; }
  if (fmtMode === 'custom') { fmtEl.value = 'custom'; return; }
  var match = BOARD_FORMATS.find(function (f) { return f.w === boardW && f.h === boardH; });
  fmtEl.value = match ? match.id : 'custom';
}

function initControls() {
  fillFormatSelect();
  bwEl.value = boardW; bhEl.value = boardH; kerfEl.value = kerf;
  if (trimEl) { trimEl.value = trim; trimEl.disabled = !trimOn; }
  if (trimOnEl) trimOnEl.checked = trimOn;
  if (rotEl) rotEl.checked = saved.rot !== false;
  if (ignoreGrainEl) ignoreGrainEl.checked = ignoreGrain;
  if (useRemnantsEl) useRemnantsEl.checked = saved.useRemnants !== false;
  if (sawModeEl) sawModeEl.checked = sawMode;
  fillRemnantMats();
  if (criterionEl) {
    criterionEl.innerHTML = '';
    CUT_CRITERIA.forEach(function (c) {
      var o = document.createElement('option');
      o.value = c;
      o.textContent = t('cut.criterion.' + c);
      criterionEl.appendChild(o);
    });
    criterionEl.value = criterion;
  }
  syncFormat();
}

function saveOpts() {
  try {
    localStorage.setItem('stolarz_cut_opts', JSON.stringify({
      boardW: boardW, boardH: boardH, kerf: kerf, trim: trim, trimOn: trimOn, fmtMode: fmtMode,
      rot: rotEl ? rotEl.checked : true, ignoreGrain: ignoreGrain, criterion: criterion,
      useRemnants: useRemnantsEl ? !!useRemnantsEl.checked : true,
      sawMode: sawModeEl ? !!sawModeEl.checked : false
    }));
  } catch (e) {}
}

var groups = [];
var largeItems = [];
var layout = [];
var scale = 0.3;
var pad = 16;

function compute() {
  kerf = Number(kerfEl.value) || DEFAULT_KERF;
  trimOn = trimOnEl ? !!trimOnEl.checked : true;
  trim = trimOn ? Math.max(0, Number(trimEl.value) || 0) : 0;
  if (trimEl) trimEl.disabled = !trimOn;
  criterion = criterionEl && CUT_CRITERIA.indexOf(criterionEl.value) >= 0 ? criterionEl.value : DEFAULT_CRITERION;
  ignoreGrain = ignoreGrainEl ? !!ignoreGrainEl.checked : false;
  var allowRot = rotEl ? !!rotEl.checked : true;

  var plan;
  var useRem = useRemnantsEl ? !!useRemnantsEl.checked : true;
  var remOpt = useRem && remnantInv.length ? remnantInv : undefined;
  modeInfo = null;
  if (fmtMode === 'auto') {
    modeInfo = chooseCutMode(panels, { kerf: kerf, trim: trim, allowRot: allowRot, ignoreGrain: ignoreGrain, criterion: criterion, collectWaste: true, remnants: remOpt });
    boardW = modeInfo.boardW;
    boardH = modeInfo.boardH;
    if (bwEl) bwEl.value = boardW;
    if (bhEl) bhEl.value = boardH;
    plan = modeInfo.plan;
  } else {
    boardW = Number(bwEl.value) || DEFAULT_BOARD_W;
    boardH = Number(bhEl.value) || DEFAULT_BOARD_H;
    plan = planPanels(panels, boardW, boardH, kerf, trim, { allowRot: allowRot, criterion: criterion, ignoreGrain: ignoreGrain, collectWaste: true, remnants: remOpt });
  }
  largeItems = plan.oversize || [];
  groups = plan.map(function (g) {
    return { mat: g.mat, matId: g.matId, t: g.t, boards: g.boards, count: g.count, bw: g.bw, bh: g.bh, long: !!g.long, remnant: !!g.remnant, remnantId: g.remnantId || null };
  });
  // S611: oszczędność resztek i aktualizacja magazynu po wygenerowaniu rozkroju.
  var sheetCount = 0, remGroups = 0, remUsedArea = 0;
  groups.forEach(function (g) { if (g.remnant) { remGroups++; remUsedArea += g.usedArea || 0; } else if (!g.long) sheetCount += g.count; });
  var baseSheets = sheetCount;
  if (remGroups) {
    if (fmtMode === 'auto' && modeInfo && modeInfo.baselineSheets != null) baseSheets = modeInfo.baselineSheets;
    else if (fmtMode !== 'auto') {
      var basePlan = planPanels(panels, boardW, boardH, kerf, trim, { allowRot: allowRot, criterion: criterion, ignoreGrain: ignoreGrain, collectWaste: true });
      baseSheets = basePlan.reduce(function (s, g) { return s + (g.long || g.remnant ? 0 : g.count); }, 0);
    }
  }
  savings = {
    savedSheets: remGroups ? Math.max(0, Math.round((baseSheets - sheetCount) * 10) / 10) : 0,
    remnantGroups: remGroups,
    remnantUsedArea: Math.round(remUsedArea / 1e4) / 100,
    remnantItems: Array.isArray(plan.remnantUse) ? plan.remnantUse.length : 0
  };
  var upd = updateInventoryFromPlan(remnantInv, plan, planAdded, remnantMin);
  remnantInv = saveRemnants(upd.inventory, null, remnantMin);
  planAdded = upd.added;
  try { localStorage.setItem('stolarz_remnants_plan_added', JSON.stringify(planAdded)); } catch (e) {}
  syncFormat();
  saveOpts();
  render();
  renderCutList();
  renderModeNote();
  renderRemnants();
}

function fmtNum(n) {
  var lang = getLang();
  try { return Number(n).toLocaleString(lang === 'pl' ? 'pl-PL' : 'en-US', { maximumFractionDigits: 2 }); }
  catch (e) { return String(n).replace('.', ','); }
}

// Czytelny wynik trybu auto: połówka / N połówek = X płyty / pełna płyta.
function modeNoteText() {
  if (!modeInfo || (!groups.length && !largeItems.length)) return '';
  if (modeInfo.mode === 'half') {
    var n = modeInfo.halves || 0;
    if (n <= 1) return tf('cut.mode.half', { w: boardW, h: boardH });
    var key = n >= 5 ? 'cut.mode.halvesMany' : (n === 2 ? 'cut.mode.halvesOne' : 'cut.mode.halves');
    return tf(key, { n: n, eq: fmtNum(n / 2) });
  }
  var s = tf('cut.mode.full', { w: boardW, h: boardH });
  if (modeInfo.halfValid && modeInfo.halfHalves > 0) {
    s += ' · ' + tf('cut.mode.fullCompare', { n: modeInfo.halfHalves, eq: fmtNum(modeInfo.halfHalves / 2) });
  }
  return s;
}
function renderModeNote() {
  if (!modeNoteEl) return;
  var s = modeNoteText();
  modeNoteEl.textContent = s;
  modeNoteEl.style.display = s ? '' : 'none';
}

function summary() {
  var boards = 0, used = 0, total = 0, cuts = 0, parts = [];
  groups.forEach(function (g) {
    var gb = 0, gu = 0, gt = 0, gc = 0;
    g.boards.forEach(function (b) {
      gb++;
      gc += (b.cuts || []).length;
      b.placed.forEach(function (p) { gu += p.w * p.h; });
      gt += (g.bw || boardW) * (g.bh || boardH);
    });
    boards += gb; used += gu; total += gt; cuts += gc;
    if (gb) parts.push(tf('cut.summary.perMat', { mat: g.mat, t: g.t, n: gb, p: (Math.round((1 - gu / gt) * 1000) / 10) }));
  });
  var waste = total ? Math.round((1 - used / total) * 1000) / 10 : 0;
  var txt = boards
    ? [tf('cut.summary.boards', { n: boards }), tf('cut.summary.waste', { p: waste }), tf('cut.summary.cuts', { n: cuts }), tf('cut.summary.criterion', { c: t('cut.criterion.' + criterion) })].join(' · ') + (parts.length ? '  (' + parts.join(' | ') + ')' : '')
    : t('cut.summary.empty');
  if (largeItems.length) {
    txt += ' · ' + tf('cut.summary.large', { list: largeItems.map(function (p) { return p.name + ' (' + p.w + '×' + p.h + ')'; }).join(', ') });
  }
  if (savings.remnantGroups) txt += ' · ' + tf('cut.remnants.saved', { n: fmtNum(savings.savedSheets) }) + ' (' + tf('cut.remnants.usedOff', { n: savings.remnantItems, area: fmtNum(savings.remnantUsedArea) }) + ')';
  summaryEl.textContent = txt;
}

function cutListHtml() {
  // S639: tryb „sterowanie piłą” — dla każdego arkusza kroki cięcia (kierunek, linia, rzaz, części).
  if (sawMode) {
    var sp = sawPlan(groups, { kerf: kerf, trim: trim, ignoreGrain: ignoreGrain, boardW: boardW, boardH: boardH });
    return '<p><b>' + esc(t('cut.saw.title')) + '</b> — ' + esc(tf('cut.saw.steps', { n: sp.stepCount })) + ' · ' + esc(tf('cut.saw.grain', { g: t(sp.grainOk ? 'cut.saw.grainOk' : 'cut.saw.grainBad') })) + '</p>' +
      sawPlanHTML(groups, { kerf: kerf, trim: trim, ignoreGrain: ignoreGrain, boardW: boardW, boardH: boardH });
  }
  var h = '';
  // S593: ostrzeżenie o płytach wielokątnych (cięcie ręczne/CNC)
  var polyPanels = [];
  groups.forEach(function (g) { g.boards.forEach(function (b) { b.placed.forEach(function (p) { if (p.poly) polyPanels.push(p.name || p.nr); }); }); });
  if (polyPanels.length) h += '<p class="cut-poly-warn"><b>' + esc(t('cut.polyWarning')) + ': ' + esc(polyPanels.join(', ')) + '</b></p>';
  groups.forEach(function (g) {
    g.boards.forEach(function (b, bi) {
      h += '<h3>' + esc(g.mat) + ' ' + g.t + ' mm — ' + esc(t('cut.board').toLowerCase()) + ' ' + (bi + 1) + ' (' + (g.bw || boardW) + '×' + (g.bh || boardH) + ')</h3>';
      h += '<table class="cuts"><thead><tr><th>' + esc(t('cut.col.step')) + '</th><th>' + esc(t('cut.col.dir')) + '</th><th>' + esc(t('cut.col.line')) + '</th><th>' + esc(t('cut.col.desc')) + '</th></tr></thead><tbody>';
      (b.cuts || []).forEach(function (c) {
        h += '<tr><td>' + c.n + '</td><td>' + esc(c.axis === 'X' ? t('cut.axisX') : t('cut.axisY')) + '</td><td>' + c.cut + ' mm</td><td>' + esc(c.desc) + '</td></tr>';
      });
      h += '</tbody></table>';
    });
  });
  if (largeItems.length) {
    h += '<h3>' + esc(tf('cut.largeTitle', { w: boardW, h: boardH })) + '</h3><table class="cuts"><thead><tr><th>' + esc(t('cut.col.name')) + '</th><th>' + esc(t('cut.col.material')) + '</th><th>' + esc(t('cut.col.thick')) + '</th><th>' + esc(t('cut.col.dims')) + '</th></tr></thead><tbody>';
    largeItems.forEach(function (p) { h += '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.mat) + '</td><td>' + p.t + ' mm</td><td>' + p.w + ' × ' + p.h + ' mm</td></tr>'; });
    h += '</tbody></table>';
  }
  return h;
}
function renderCutList() {
  var sec = document.getElementById('cutlist-body');
  if (!sec) return;
  sec.innerHTML = cutListHtml();
}

function printPlan() {
  try {
    var img = canvas.toDataURL('image/png');
    var w = window.open('', '_blank');
    if (!w) { alert(t('cut.popupBlocked')); return; }
    var listStyle = 'h3{font-size:13px;margin:14px 0 4px}table{border-collapse:collapse;width:100%;margin-bottom:8px;font-size:11px}td,th{border:1px solid #999;padding:2px 5px;text-align:left}th{background:#eee}';
    w.document.open();
    var noteTxt = modeNoteEl && modeNoteEl.textContent ? '<p><b>' + esc(modeNoteEl.textContent) + '</b></p>' : '';
    w.document.write('<!doctype html><html lang="' + getLang() + '"><head><meta charset="utf-8"><title>' + esc(t('cut.title')) + '</title><style>body{font-family:Arial,Helvetica,sans-serif;margin:24px;color:#222}h1{font-size:18px;margin:0 0 6px}h2{font-size:15px;margin:16px 0 6px}p{font-size:13px;color:#333;margin:0 0 14px}img{max-width:100%;border:1px solid #bbb}' + listStyle + '</style></head><body><h1>' + esc(t('cut.title')) + '</h1><p>' + esc(summaryEl.textContent) + '</p>' + noteTxt + '<img src="' + img + '"><h2>' + esc(t('cut.cutList')) + '</h2>' + cutListHtml() + '</body></html>');
    w.document.close();
    setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 400);
  } catch (e) {}
}

function drawGrain(px, py, pw, ph, p) {
  var ga = placedGrainAngle(p);
  if (ga == null) return;
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 1;
  var cx = px + pw / 2, cy = py + ph / 2;
  var len = Math.min(pw, ph) * 0.28;
  var dx = ga === 0 ? len : 0, dy = ga === 90 ? len : 0;
  ctx.beginPath();
  ctx.moveTo(cx - dx, cy - dy);
  ctx.lineTo(cx + dx, cy + dy);
  ctx.stroke();
  var s = len * 0.25;
  ctx.beginPath();
  ctx.moveTo(cx + dx, cy + dy);
  ctx.lineTo(cx + dx - (ga === 0 ? s : s * 0.7), cy + dy - (ga === 0 ? s : s));
  ctx.moveTo(cx + dx, cy + dy);
  ctx.lineTo(cx + dx - (ga === 0 ? s : -s * 0.7), cy + dy - (ga === 0 ? -s : s));
  ctx.stroke();
}

function render() {
  var gap = 16, headerH = 24;
  var maxBw = boardW;
  var totalH = pad;
  groups.forEach(function (g) {
    var gw = Number(g.bw) || boardW, gh = Number(g.bh) || boardH;
    maxBw = Math.max(maxBw, gw);
    totalH += headerH + gap + g.boards.length * (gh * scale + gap);
  });
  canvas.width = Math.max(360, maxBw * scale + pad * 2);
  canvas.height = Math.max(160, totalH + pad);
  ctx.fillStyle = '#1b1c21';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  layout = [];
  var y = pad;
  groups.forEach(function (g) {
    var gw = Number(g.bw) || boardW, gh = Number(g.bh) || boardH;
    var bw = gw * scale, bh = gh * scale;
    ctx.fillStyle = '#e8e9ec';
    ctx.font = 'bold 13px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(g.mat + ' · ' + g.t + ' mm  —  ' + g.boards.length + ' × ' + gw + '×' + gh + (g.long ? ' (długi arkusz)' : '') + (g.remnant ? ' (resztka)' : ''), pad, y + 14);
    y += headerH + gap;
    g.boards.forEach(function (b) {
      var oy = y;
      ctx.fillStyle = '#fbfaf7';
      ctx.fillRect(pad, oy, bw, bh);
      ctx.strokeStyle = '#8891a0'; ctx.lineWidth = 2;
      if (!g.long) ctx.strokeRect(pad, oy, bw, bh);
      if (trim > 0 && !g.long && !g.remnant) {
        ctx.strokeStyle = 'rgba(180,180,180,0.35)'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
        ctx.strokeRect(pad + trim * scale, oy + trim * scale, (gw - 2 * trim) * scale, (gh - 2 * trim) * scale);
        ctx.setLineDash([]);
      }
      b.placed.forEach(function (p) {
        var px = pad + p.x * scale, py = oy + p.y * scale, pw = p.w * scale, ph = p.h * scale;
        var ga = placedGrainAngle(p);
        ctx.fillStyle = ga === 90 ? '#e6d8c0' : '#f1e9d7';
        ctx.strokeStyle = p.poly ? '#d35400' : '#a97b3f'; ctx.lineWidth = p.poly ? 2 : 1;
        if (p.poly && Array.isArray(p.polyContour) && p.polyContour.length >= 3) {
          // S593: płyta wielokątna — rysujemy rzeczywisty kontur (nie bounding box); cięcie ręczne/CNC
          ctx.beginPath();
          p.polyContour.forEach(function (pt, i) { var X = px + pw / 2 + pt[0] * scale, Y = py + ph / 2 - pt[1] * scale; if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y); });
          ctx.closePath(); ctx.fill(); ctx.stroke();
        } else { ctx.fillRect(px, py, pw, ph); ctx.strokeRect(px, py, pw, ph); }
        if (pw > 12 && ph > 12) drawGrain(px, py, pw, ph, p);
        if (pw > 30 && ph > 14) {
          ctx.fillStyle = '#3a2f28'; ctx.textAlign = 'center';
          ctx.font = 'bold 10px system-ui'; ctx.fillText(p.nr, px + pw / 2, py + ph / 2 - 1);
          if (pw > 60 && ph > 30) { ctx.font = '9px system-ui'; ctx.fillText(p.w + '×' + p.h, px + pw / 2, py + ph / 2 + 10); }
        }
      });
      layout.push({ board: b, ox: pad, oy: oy, bw: bw, bh: bh, w: gw, h: gh });
      y += bh + gap;
    });
    y += gap;
  });
  summary();
}

function findBoard(mx, my) {
  for (var i = layout.length - 1; i >= 0; i--) {
    var L = layout[i];
    if (mx >= L.ox && my >= L.oy && mx <= L.ox + L.bw && my <= L.oy + L.bh) return L;
  }
  return null;
}

function hitTest(mx, my) {
  for (var i = layout.length - 1; i >= 0; i--) {
    var L = layout[i];
    if (mx < L.ox || my < L.oy || mx > L.ox + L.bw || my > L.oy + L.bh) continue;
    for (var j = L.board.placed.length - 1; j >= 0; j--) {
      var p = L.board.placed[j];
      var px = L.ox + p.x * scale, py = L.oy + p.y * scale, pw = p.w * scale, ph = p.h * scale;
      if (mx >= px && my >= py && mx <= px + pw && my <= py + ph) return { p: p, L: L };
    }
    return null;
  }
  return null;
}

function overlaps(board, p, x, y) {
  var margin = 1;
  for (var i = 0; i < board.placed.length; i++) {
    var q = board.placed[i];
    if (q === p) continue;
    if (x < q.x + q.w + margin && x + p.w > q.x - margin && y < q.y + q.h + margin && y + p.h > q.y - margin) return true;
  }
  return false;
}

var drag = null;
function evPos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

canvas.addEventListener('mousedown', function (e) {
  var pos = evPos(e);
  var hit = hitTest(pos.x, pos.y);
  if (!hit) return;
  drag = { p: hit.p, board: hit.L.board, dx: pos.x - (hit.L.ox + hit.p.x * scale), dy: pos.y - (hit.L.oy + hit.p.y * scale), lx: hit.p.x, ly: hit.p.y };
});
window.addEventListener('mousemove', function (e) {
  if (!drag) return;
  // autoprzewijanie przy krawędzi okna — można przeciągnąć wykrój na płytę poza ekranem
  if (e.clientY > window.innerHeight - 60) window.scrollBy(0, 24);
  else if (e.clientY < 60) window.scrollBy(0, -24);
  if (e.clientX > window.innerWidth - 60) window.scrollBy(24, 0);
  else if (e.clientX < 60) window.scrollBy(-24, 0);
  var pos = evPos(e);
  var target = findBoard(pos.x, pos.y);
  if (!target) return;
  var nx = Math.max(0, Math.min((target.w || boardW) - drag.p.w, (pos.x - drag.dx - target.ox) / scale));
  var ny = Math.max(0, Math.min((target.h || boardH) - drag.p.h, (pos.y - drag.dy - target.oy) / scale));
  nx = Math.round(nx); ny = Math.round(ny);
  if (target.board === drag.board) {
    if (!overlaps(target.board, drag.p, nx, ny)) { drag.p.x = nx; drag.p.y = ny; drag.lx = nx; drag.ly = ny; }
    else { drag.p.x = drag.lx; drag.p.y = drag.ly; }
  } else {
    if (!overlaps(target.board, drag.p, nx, ny)) {
      drag.board.placed = drag.board.placed.filter(function (x) { return x !== drag.p; });
      target.board.placed.push(drag.p);
      drag.board = target.board;
      drag.p.x = nx; drag.p.y = ny; drag.lx = nx; drag.ly = ny;
    } else {
      drag.p.x = drag.lx; drag.p.y = drag.ly;
    }
  }
  render();
});
window.addEventListener('mouseup', function () { drag = null; });

function csv() { download('rozkroj.csv', cutCSV(groups), 'text/csv;charset=utf-8'); }
function csvList() { download('lista_ciecia.csv', cutListCSV(groups), 'text/csv;charset=utf-8'); }
function dxf() { download('rozkroj.dxf', cutDXF(groups, boardW, boardH), 'application/dxf'); }
function download(name, text, mime) {
  var blob = new Blob([text], { type: mime });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 200);
}

// S611: panel „Resztki” — lista magazynu, usuwanie, użycie w rozkroju + oszczędność arkuszy.
function fillRemnantMats() {
  if (!remMatEl) return;
  var seen = {};
  remMatEl.innerHTML = '';
  panels.forEach(function (p) {
    var key = p.matId || p.mat || '?';
    if (seen[key]) return;
    seen[key] = true;
    var o = document.createElement('option');
    o.value = key;
    o.textContent = (p.mat || '?') + ' · ' + (p.t || 18) + ' mm';
    o.setAttribute('data-mat-id', p.matId || '');
    o.setAttribute('data-mat', p.mat || '');
    o.setAttribute('data-grain', p.grainDir != null ? '1' : '0');
    remMatEl.appendChild(o);
  });
  if (!remMatEl.options.length) {
    var o2 = document.createElement('option');
    o2.value = 'm-white18'; o2.textContent = 'Biała · 18 mm';
    o2.setAttribute('data-mat-id', 'm-white18'); o2.setAttribute('data-mat', 'Biała'); o2.setAttribute('data-grain', '0');
    remMatEl.appendChild(o2);
  }
}

// S639: ręczne dodanie resztki (materiał + grubość + wymiary); próg 300×200 mm.
function addManualRemnant() {
  if (remAddMsgEl) remAddMsgEl.textContent = '';
  var opt = remMatEl && remMatEl.selectedOptions && remMatEl.selectedOptions[0];
  var matId = opt ? (opt.getAttribute('data-mat-id') || null) : null;
  var mat = opt ? (opt.getAttribute('data-mat') || opt.textContent || '—') : '—';
  var grain = opt ? opt.getAttribute('data-grain') === '1' : false;
  var t = Number(remTEl && remTEl.value) || 18;
  var w = Number(remWEl && remWEl.value) || 0;
  var h = Number(remHEl && remHEl.value) || 0;
  var rec = normalizeRemnant({ matId: matId, mat: mat, t: t, w: w, h: h, qty: 1, grain: grain }, remnantMin);
  if (!rec) {
    if (remAddMsgEl) remAddMsgEl.textContent = tf('cut.remnants.addInvalid', { w: REMNANT_MIN_W, h: REMNANT_MIN_H });
    return false;
  }
  remnantInv = saveRemnants(addRemnants(remnantInv, [rec], remnantMin), null, remnantMin);
  compute();
  return true;
}

function renderRemnants() {
  if (remSummaryEl) {
    var sum = remnantsSummary(remnantInv, remnantMin);
    var parts = [tf('cut.remnants.summary', { unique: sum.unique, qty: sum.qty, area: fmtNum(sum.areaM2) })];
    if (savings.remnantGroups) parts.push(tf('cut.remnants.saved', { n: fmtNum(savings.savedSheets) }));
    remSummaryEl.textContent = parts.join(' · ');
  }
  if (!remListEl) return;
  if (!remnantInv.length) { remListEl.innerHTML = '<div class="hint">' + esc(t('cut.remnants.empty')) + '</div>'; return; }
  var h = '';
  remnantInv.forEach(function (r, i) {
    var off = r.use === false;
    var itemTxt = tf('cut.remnants.item', { mat: r.mat, t: r.t, w: r.w, h: r.h, qty: r.qty });
    if (r.grain) itemTxt += ' · ' + t('cut.remnants.grain');
    h += '<div class="rem-row' + (off ? ' off' : '') + '" data-rem-idx="' + i + '">' +
      '<span>' + esc(itemTxt) + '</span>' +
      '<span><button type="button" class="rem-use" data-i="' + i + '">' + esc(t(off ? 'cut.remnants.useBtn' : 'cut.remnants.unuseBtn')) + '</button> ' +
      '<button type="button" class="rem-del" data-i="' + i + '">' + esc(t('cut.remnants.delBtn')) + '</button></span></div>';
  });
  remListEl.innerHTML = h;
  remListEl.querySelectorAll('.rem-use').forEach(function (btn) {
    btn.onclick = function () {
      var i = Number(btn.getAttribute('data-i'));
      if (!remnantInv[i]) return;
      if (remnantInv[i].use === false) delete remnantInv[i].use; else remnantInv[i].use = false;
      remnantInv = saveRemnants(remnantInv, null, remnantMin);
      compute();
    };
  });
  remListEl.querySelectorAll('.rem-del').forEach(function (btn) {
    btn.onclick = function () {
      var i = Number(btn.getAttribute('data-i'));
      if (i < 0 || i >= remnantInv.length) return;
      remnantInv.splice(i, 1);
      remnantInv = saveRemnants(remnantInv, null, remnantMin);
      compute();
    };
  });
}

initControls();
applyTexts();
if (fmtEl) fmtEl.onchange = function () {
  fmtMode = fmtEl.value;
  var f = BOARD_FORMATS.find(function (x) { return x.id === fmtMode; });
  if (f) { bwEl.value = f.w; bhEl.value = f.h; boardW = f.w; boardH = f.h; }
  compute();
};
[bwEl, bhEl].forEach(function (el) { el.onchange = function () { if (fmtMode === 'auto') fmtMode = 'custom'; compute(); }; });
if (trimOnEl) trimOnEl.onchange = compute;
if (trimEl) trimEl.onchange = compute;
kerfEl.onchange = compute;
if (criterionEl) criterionEl.onchange = compute;
if (rotEl) rotEl.onchange = compute;
if (ignoreGrainEl) ignoreGrainEl.onchange = compute;
if (useRemnantsEl) useRemnantsEl.onchange = compute;
if (sawModeEl) sawModeEl.onchange = function () {
  sawMode = !!sawModeEl.checked;
  saveOpts();
  renderCutList();
  if (sawMode) {
    var sec = document.getElementById('cutlistsec');
    if (sec && sec.classList.contains('hidden')) { sec.classList.remove('hidden'); sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  }
};
if (remAddBtn) remAddBtn.onclick = addManualRemnant;
if (document.getElementById('sawtxt')) document.getElementById('sawtxt').onclick = function () { download('sterowanie_pila.txt', sawPlanText(groups, { kerf: kerf, trim: trim, ignoreGrain: ignoreGrain, boardW: boardW, boardH: boardH }), 'text/plain;charset=utf-8'); };
if (document.getElementById('sawcsv')) document.getElementById('sawcsv').onclick = function () { download('sterowanie_pila.csv', sawPlanCSV(groups, { kerf: kerf, trim: trim, ignoreGrain: ignoreGrain, boardW: boardW, boardH: boardH }), 'text/csv;charset=utf-8'); };
document.getElementById('gen').onclick = compute;
document.getElementById('csv').onclick = csv;
if (document.getElementById('csvlist')) document.getElementById('csvlist').onclick = csvList;
document.getElementById('dxf').onclick = dxf;
var pr = document.getElementById('print');
if (pr) pr.onclick = printPlan;
var cl = document.getElementById('cutlist-btn');
if (cl) cl.onclick = function () {
  var sec = document.getElementById('cutlistsec');
  if (!sec) return;
  sec.classList.toggle('hidden');
  if (!sec.classList.contains('hidden')) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

window.__cutState = function () { return { groups: groups, layout: layout, scale: scale, boardW: boardW, boardH: boardH, pad: pad, criterion: criterion, trim: trim, ignoreGrain: ignoreGrain, fmtMode: fmtMode, remnants: remnantInv, savings: savings, mode: modeInfo ? modeInfo.mode : null, halves: modeInfo ? modeInfo.halves : 0, sheets: modeInfo ? modeInfo.sheets : null, modeNote: modeNoteEl ? modeNoteEl.textContent : '', sawMode: sawMode, saw: sawPlan(groups, { kerf: kerf, trim: trim, ignoreGrain: ignoreGrain, boardW: boardW, boardH: boardH }), remnantMin: remnantMin }; };
window.__cutDrag = function () { return drag ? { nr: drag.p.nr, x: drag.p.x, y: drag.p.y } : null; };
window.__cutFind = function (x, y) { var L = findBoard(x, y); return L ? layout.indexOf(L) : -1; };
compute();
