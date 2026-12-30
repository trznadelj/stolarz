import { t, getLang } from './i18n.js';
import { drillMapSVG, buildPanelDXF, dxfFileName, holeTypeLabel, panelNrPadded, HOLE_TYPE_COLORS, holeTypeMonoColor } from './drilling.js';
import { buildBTL, buildWoodWop, buildTCN, buildGCode, buildHPGL, cncSimulationHTML, cncFileName } from './cnc.js';
import { edgeBandHTMLFromRows, hardwareCatalogByTypeFromRows, runnerListHTMLFromRows, assemblyExplodedSVGFromRows, panelLabelsHTMLFromRows } from './production.js';
import { panelWorkingDrawingSVG } from './working-drawing.js';
import { buildDiagramParts, renderAssemblySVG, partsBounds, partJoinPoints } from './assembly-diagram.js';
import { buildAssemblySteps, hardwareSummary } from './assembly-steps.js';
import { jointCompareHTML } from './assembly-joints.js';
import { buildLetters, toolsHTML, fittingsHTML, drillNoteHTML, boardListHTML, ikeaStepCardHTML, ruleIconSVG, goodPracticeHTML, stepTipsHTML } from './assembly-ikea.js';
import { tfRe as tf, escLite as esc } from './util.js';
// S427: odświeżanie starej karty instrukcji — listener rejestrowany od razu (zanim cokolwiek narysujemy),
// żeby stara karta zawsze dogoniła nowy eksport z edytora (także po localStorage.clear()).
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('storage', function (ev) {
    if (!ev) return;
    if (ev.key === 'stolarz_assembly_data' || ev.key === null) { try { window.location.reload(); } catch (e) {} }
  });
}

(function () {
  // Tryb druku (?print=1): dokument A4 czarno-biały (okładka, BOM, kroki, mapy wierceń, lista kontrolna).
  var QS = new URLSearchParams(location.search || '');
  var PRINT = QS.get('print') === '1' || location.hash === '#print';
  var PRINT_REV = (QS.get('rev') || 'A').slice(0, 12);
  if (PRINT) document.body.classList.add('print-doc');
  var raw = localStorage.getItem('stolarz_assembly_data');
  var data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch (e) {}
  var content = document.getElementById('content');
  var metaEl = document.getElementById('meta');
  var lang = getLang();
  function stripEmoji(s) { return String(s == null ? '' : s).replace(/[\u{1F000}-\u{1FAFF}\u{2190}-\u{21FF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ''); }
  document.documentElement.lang = getLang() === 'en' ? 'en' : 'pl';
  document.title = t('asm.title');
  var h1El = document.querySelector('header h1');
  if (h1El) h1El.textContent = '📘 ' + t('asm.title');
  var printBtn = document.getElementById('print');
  if (printBtn) printBtn.textContent = '🖨 ' + t('asm.print');
  if (printBtn) printBtn.onclick = function () {
    if (PRINT) { window.print(); return; }
    // S220: druk zawsze czarno-biały (dokument A4 bez ciemnych teł)
    location.href = location.pathname + '?print=1&rev=' + encodeURIComponent(PRINT_REV);
  };
  if (!data || !Array.isArray(data.rows) || !data.rows.length) {
    metaEl.textContent = t('asm.noData');
    return;
  }
  var rows = data.rows, hw = data.hardware || {};
  var isMetalFrame = rows.some(function (r) { return r && r.mechanism === 'metal-frame'; });
  rows.forEach(function (r, i) { if (!r.nr) r.nr = 'P' + (i + 1); });
  var hwText = hardwareSummary(hw);
  metaEl.textContent = (data.name ? tf('asm.metaProject', { name: data.name }) + ' • ' : '') + tf('asm.metaParts', { n: rows.length }) + (hwText ? ' • ' + hwText : '');

  // ---- części z geometrią (do rysowania) — z realnym położeniem części skrzyń szuflad ----
  var parts = buildDiagramParts(rows);
  // S226: na okładce i rysunku „Gotowe” przy zamkniętych frontach nie rysujemy wewnętrznych półek/drążka
  // (malowanie ścianek bez bufora głębi potrafi „przebić” je przez duże skrzydła drzwi).
  var hasDoors = rows.some(function (r) { return r.elType === 'door' || /^drzwi|^door/i.test(r.name || ''); });
  var coverParts = hasDoors ? parts.filter(function (p) { return !/^półka|^shelf|^drążek|^hanging rail/i.test(p.name || ''); }) : parts;
  // S170: litery płyt (A, B, C… wg kolejności P01..Pxx z BOM) — używane w krokach i wierceniu
  var letters = buildLetters(rows);

  function furnOf(r) { var f = r && r.furniture != null ? String(r.furniture).trim() : ''; return (f && !/^[-–—\s]+$/.test(f)) ? f : t('asm.step.looseGroup'); }
  var steps = buildAssemblySteps(rows, { hardware: hw });
  var rememberHtml = isMetalFrame ? '' : goodPracticeHTML({ rows: rows, hardware: hw });

  // ---- tryb druku (B&W): narzędzia/okucia na krok, okładka, lista kontrolna ----
  var TOOL_BY_HOLE = {
    'confirmat-face': 'wiertło Ø8 mm (lico)',
    'confirmat-edge': 'wiertło Ø5 mm (krawędź)',
    'dowel': 'wiertło Ø8 mm, kołki',
    'eccentric-cam': 'frez Ø15 mm (lico, gł. 14 mm)',
    'eccentric-face': 'wiertło Ø5 mm (lico, gł. 12 mm)',
    'eccentric-tunnel': 'wiertło Ø8 mm (krawędź, gł. 34 mm)',
    'through-face': 'wiertło Ø4 mm',
    'through-edge': 'wiertło Ø4 mm',
    'hinge-cup': 'średnik Ø35 mm (zawias puszkowy)',
    'hinge-screw': 'wkrętak PZ2',
    'hinge-plate': 'wiertło Ø10 mm',
    'hinge-plate-10': 'wiertło Ø10 mm',
    'hinge-clamp': 'wkrętak PZ2',
    'runner': 'wiertło Ø5 mm (gł. 12 mm)',
    'handle': 'wiertło Ø5 mm',
    'groove': 'piła rowkująca / frez Ø4 mm',
    'system32': 'bolce podpółkowe Ø5 mm (system 32)'
  };
  var TOOL_BY_STEP = {
    prep: 'wkrętarka (wiertarko-wkrętarka), kątownik, młotek gumowy, ściski stolarskie, poziomica',
    guides: 'wiertarka, wkrętarka, wiertło Ø5 mm, wkręty 4×16, poziomica (prowadnice równolegle do krawędzi)',
    carcass: 'młotek gumowy, kątownik, ściski stolarskie',
    shelves: 'bolce podpółkowe (4 szt. na półkę)',
    back: 'młotek gumowy lub wkrętarka (konfirmaty)',
    drawers: 'wkrętarka, kątownik, ściski',
    drawer: 'wkrętarka, kątownik, ściski',
    fronts: 'wkrętak, poziomica, regulacja zawiasów',
    insertDrawers: 'wkrętak, prowadnice',
    handles: 'szablon rozstawu uchwytów, wkrętak',
    legs: 'klucz imbusowy lub wkrętarka, poziomica',
    finish: 'poziomica, klucz do regulacji nóżek, ściereczka'
  };
  function stepExtraHtml(s) {
    var cnt = {}, order = [];
    (s.rows || []).forEach(function (r) {
      (r.holes || []).forEach(function (h) {
        if (h.type === 'system32' || h.type === 'cutout' || h.type === 'groove') return;
        if (!cnt[h.type]) { cnt[h.type] = 0; order.push(h.type); }
        cnt[h.type]++;
      });
    });
    var tools = [], seen = {};
    order.forEach(function (tp) { var tx = TOOL_BY_HOLE[tp]; if (tx && !seen[tx]) { seen[tx] = true; tools.push(tx); } });
    var metalTool = isMetalFrame ? { prep: 'asm.metal.toolPrep', metalCut: 'asm.metal.toolCut', metalTack: 'asm.metal.toolTack', metalWeld: 'asm.metal.toolWeld', metalPaint: 'asm.metal.toolPaint', top: 'asm.metal.toolTop', feet: 'asm.metal.toolFeet', finish: 'asm.metal.toolFinish' }[s.key] : '';
    if (metalTool) tools.push(t(metalTool)); else if (TOOL_BY_STEP[s.key]) tools.push(TOOL_BY_STEP[s.key]);
    var hwList = order.map(function (tp) { return holeTypeLabel(tp, lang) + ' ×' + cnt[tp]; }).join(', ');
    if (!tools.length && !hwList) return '';
    var out = '<div class="pr-step-extra">';
    if (tools.length) out += '<div class="pr-tools"><b>Narzędzia:</b> ' + esc(tools.join(', ')) + '</div>';
    if (hwList) out += '<div class="pr-hw"><b>Okucia (otwory) w kroku:</b> ' + esc(hwList) + '</div>';
    out += '</div>';
    return out;
  }
  function coverHtml() {
    var bb = partsBounds(parts);
    var dims = data.dims || (Math.round(bb.w) + ' × ' + Math.round(bb.h) + ' × ' + Math.round(bb.d) + ' mm');
    var dateStr = '';
    try { dateStr = new Date().toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'pl-PL'); } catch (e) { dateStr = new Date().toISOString().slice(0, 10); }
    var figs = coverParts.length ? renderAssemblySVG({ parts: coverParts, highlight: [], mode: 'assembled', mono: true, labels: false, showDims: false }) : '';
    var cover = '<section class="pr-cover">'
      + '<div class="pr-cover-top"><span class="pr-kicker">' + esc(String(t('asm.title')).toUpperCase()) + '</span><span class="pr-rev">rev. ' + esc(PRINT_REV) + '</span></div>'
      + '<h1 class="pr-cover-title">' + esc(data.name || 'Mebel') + '</h1>'
      + (data.subtitle ? '<p class="pr-cover-sub">' + esc(data.subtitle) + '</p>' : '')
      + (figs ? '<div class="pr-cover-fig">' + figs + '</div>' : '')
      + '<div class="pr-cover-meta">' + esc(dims) + ' &nbsp;·&nbsp; ' + esc(tf('asm.metaParts', { n: rows.length })) + ' &nbsp;·&nbsp; ' + esc(dateStr) + ' &nbsp;·&nbsp; rev. ' + esc(PRINT_REV) + '</div>'
      + '</section>';
    return cover;
  }
  function checklistHtml() {
    var out = '<section class="pr-section pr-checklist">';
    out += '<h2><span class="pr-num">6.</span> ' + esc(t('asm.s170.doneTitle')) + '</h2>';
    var fig = coverParts.length ? renderAssemblySVG({ parts: coverParts, highlight: [], mode: 'assembled', mono: true, labels: false, showDims: false }) : '';
    if (fig) out += '<div class="pr-done-fig">' + fig + '</div>';
    out += '<h3>' + esc(t('asm.s170.checkTitle')) + '</h3><div class="pr-check-grid">';
    (isMetalFrame ? ['joints', 'square', 'level'] : ['joints', 'square', 'back', 'moving', 'handles', 'level']).forEach(function (k) {
      out += '<div class="pr-check-item"><span class="pr-cb"></span>' + esc(t('asm.s170.chk.' + k)) + '</div>';
    });
    out += '</div>';
    out += '<div class="pr-safety">' + ruleIconSVG('wall').replace('class="rule-icon rule-wall"', 'class="safety-icon"') + '<div class="pr-safety-txt"><b>' + esc(t('asm.s170.safetyTitle')) + '</b><div>' + esc(t('asm.s170.safetyWall')) + '</div></div></div>';
    out += '</section>';
    return out;
  }

  // ---- mapy wierceń (sekcja przed krokami montażu) ----
  var lang = getLang();
  function grainOf(r) {
    if (r.grainDir === 0 || r.grainDir === 90) return r.grainDir;
    var g = String(r.grain || '');
    if (/poziom|horiz/i.test(g)) return 0;
    if (/pion|vert/i.test(g)) return 90;
    return null;
  }
  var drillPlates = [];
  var holeTotal = 0;
  rows.forEach(function (r) {
    var holes = Array.isArray(r.holes) ? r.holes : [];
    if (!holes.length) return;
    holeTotal += holes.length;
    drillPlates.push({ nr: r.nr, letter: letters[r.nr] || '', name: r.name, w: r.w, h: r.h, t: r.t, grain: grainOf(r), holes: holes, edges: r.edgeBanding, edgesText: r.edges });
  });
  var drillHtml = '<div class="card" id="drill-section"><h2>🔩 ' + esc(t('drill.title')) + '</h2><p class="muted">' + esc(t('drill.intro')) + '</p>';
  if (!drillPlates.length) {
    drillHtml += '<p class="muted">' + esc(t('drill.noPanels')) + '</p></div>';
  } else {
    var order = ['confirmat-face', 'confirmat-edge', 'eccentric-cam', 'eccentric-face', 'eccentric-tunnel', 'through-face', 'through-edge', 'hinge-cup', 'hinge-screw', 'hinge-plate', 'hinge-plate-10', 'hinge-clamp', 'handle', 'runner', 'dowel', 'groove', 'system32'];
    var present = {};
    drillPlates.forEach(function (p) { p.holes.forEach(function (h) { present[h.type] = (present[h.type] || 0) + 1; }); });
    drillHtml += '<p class="muted">' + esc(t('drill.summary').replace('{n}', drillPlates.length).replace('{h}', holeTotal)) + '</p>';
    drillHtml += '<div class="chips drill-legend">';
    order.forEach(function (tp) {
      if (!present[tp]) return;
      drillHtml += '<span class="chip"><span class="dot" style="background:' + (PRINT ? holeTypeMonoColor(tp) : (HOLE_TYPE_COLORS[tp] || '#999')) + '"></span>' + esc(holeTypeLabel(tp, lang)) + ' <b>' + present[tp] + '</b></span>';
    });
    // Tabela wierteł (zbiorczo, wyliczona z danych drilling)
    var bitsMap = {};
    drillPlates.forEach(function (p) {
      p.holes.forEach(function (h) {
        if (!h.dia || h.type === 'cutout' || h.type === 'groove') return;
        var k = h.dia + '|' + (h.depth || 0);
        if (!bitsMap[k]) bitsMap[k] = { dia: h.dia, depth: h.depth || 0, count: 0, types: {} };
        bitsMap[k].count++;
        bitsMap[k].types[h.type] = (bitsMap[k].types[h.type] || 0) + 1;
      });
    });
    var bits = Object.keys(bitsMap).map(function (k) { return bitsMap[k]; }).sort(function (a, b) { return (a.dia - b.dia) || (b.depth - a.depth); });
    if (bits.length) {
      drillHtml += '<div class="bits-card"><h3>🪛 ' + esc(t('drill.bitsTitle')) + '</h3>';
      drillHtml += '<table class="bits-table"><thead><tr><th>' + esc(t('drill.bits.bit')) + '</th><th class="r">' + esc(t('drill.bits.depth')) + '</th><th class="r">' + esc(t('drill.bits.count')) + '</th><th>' + esc(t('drill.bits.use')) + '</th></tr></thead><tbody>';
      bits.forEach(function (b) {
        var uses = Object.keys(b.types).map(function (tp) { return holeTypeLabel(tp, lang) + ' (' + b.types[tp] + ')'; }).join(', ');
        var bitLabel = b.dia === 35 ? esc(t('drill.bits.forstner35')) : ('Ø' + b.dia);
        drillHtml += '<tr><td><b>' + bitLabel + '</b></td><td class="r">' + b.depth + ' ' + esc(t('drill.mm')) + '</td><td class="r">' + b.count + '</td><td>' + esc(uses) + '</td></tr>';
      });
      drillHtml += '</tbody></table></div>';
    }
    drillHtml += '</div>';
    drillHtml += '<div class="drill-tools"><span class="muted">' + esc(t('drill.dxfHint')) + '</span><button id="dxf-all">⬇ ' + esc(t('drill.dxf')) + '</button></div>';
    drillHtml += '</div>';
    drillPlates.forEach(function (p, pi) {
      drillHtml += '<div class="card drill-plate">';
      drillHtml += '<div class="drill-head"><h3><span class="plate-nr">' + esc(panelNrPadded(p.nr)) + '</span> ' + esc(p.name) + '</h3>';
      drillHtml += '<div class="drill-meta muted">' + esc(t('drill.dims')) + ': ' + Math.round(p.w) + ' × ' + Math.round(p.h) + ' × ' + Math.round(p.t) + ' ' + esc(t('drill.mm')) + (p.grain === 0 || p.grain === 90 ? ' · ' + esc(t('drill.grain')) + ': ' + esc(t(p.grain === 0 ? 'drill.grainH' : 'drill.grainV')) : '') + '</div>';
      drillHtml += '<button class="drill-dxf-one" data-pi="' + pi + '">' + esc(t('drill.dxfOne')) + '</button></div>';
      drillHtml += '<div class="pr-drill-head"><span class="pr-letter">' + esc(p.letter) + '</span><span class="pr-drill-title">' + esc(t('n.panel')) + ' ' + esc(p.letter) + '</span></div>';
      drillHtml += drillMapSVG(p, t, lang, { mono: PRINT });
      drillHtml += '</div>';
    });
  }
  function dxfDownload(panel) {
    var text = buildPanelDXF(panel);
    var blob = new Blob([text], { type: 'application/dxf' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = dxfFileName(panel);
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
  }

  // ---- widok diagramów: złożony / rozstrzelony (zapamiętany wybór) ----
  var viewMode = 'assembled';
  if (!PRINT) { try { var savedView = localStorage.getItem('stolarz_assembly_view'); if (savedView === 'assembled' || savedView === 'exploded') viewMode = savedView; } catch (e) {} }
  var diagViews = []; // per krok: gotowe SVG w obu widokach + legenda
  function dimsTextOf(groupParts) {
    var b = partsBounds(groupParts);
    return Math.round(b.w) + ' × ' + Math.round(b.h) + ' × ' + Math.round(b.d) + ' mm';
  }
  function stepLegendHtml(hlRows) {
    if (!hlRows.length) return '';
    var out = '<div class="diag-legend"><span class="muted">' + esc(t('asm.legend')) + ':</span>';
    hlRows.forEach(function (r) {
      out += '<span class="dleg"><b class="dleg-nr">' + esc(r.nr) + '</b> ' + esc(r.name) + ' <i>' + Math.round(r.w || 0) + ' × ' + Math.round(r.h || 0) + ' × ' + Math.round(r.t || 0) + ' mm</i></span>';
    });
    out += '</div>';
    return out;
  }
  function stepJoinHtml(groupParts, hlSet) {
    var counts = {}, order = [];
    groupParts.forEach(function (p) {
      if (!hlSet[p.nr]) return;
      partJoinPoints(p).forEach(function (jp) {
        if (!counts[jp.type]) { counts[jp.type] = 0; order.push(jp.type); }
        counts[jp.type]++;
      });
    });
    if (!order.length) return '';
    var out = '<div class="diag-legend diag-joins"><span class="muted">' + esc(t('asm.joinPoints')) + ':</span>';
    order.forEach(function (tp) {
      out += '<span class="dleg dleg-join"><span class="dot" style="background:' + (PRINT ? holeTypeMonoColor(tp) : (HOLE_TYPE_COLORS[tp] || '#999')) + '"></span>' + esc(holeTypeLabel(tp, lang)) + ' <b>' + counts[tp] + '</b></span>';
    });
    out += '</div>';
    return out;
  }

  var stepsCards = '';
  var hasCarcassStep = steps.some(function (s) { return s.key === 'carcass'; });
  var jointCardDone = false;
  var ikeaStepNo = 0;
  steps.forEach(function (s, i) {
    var view = null;
    if (s.group) {
      var hlSet = {};
      s.hl.forEach(function (n) { hlSet[n] = true; });
      var groupParts = parts.filter(function (p) { return furnOf(p) === s.group; });
      if (groupParts.length) {
        var hlRows = rows.filter(function (r) { return hlSet[r.nr] && r.w && r.h; });
        view = {
          assembled: renderAssemblySVG({ parts: groupParts, highlight: s.hl, mode: 'assembled', stepNo: i + 1, mono: PRINT }),
          exploded: renderAssemblySVG({ parts: groupParts, highlight: s.hl, mode: 'exploded', stepNo: i + 1, mono: PRINT }),
          dims: dimsTextOf(groupParts),
          legend: stepLegendHtml(hlRows),
          joins: stepJoinHtml(groupParts, hlSet)
        };
        diagViews[i] = view;
      }
    }
    if (PRINT) {
      // S170: karta kroku w stylu IKEA — wielki numer, krótki tytuł, duży rysunek izo z literami płyt,
      // strzałki ruchu, łuk obrotu, kółko-zoom z okuciem i liczbą, linie wyrównania. Bez akapitów.
      if (view) {
        ikeaStepNo++;
        stepsCards += ikeaStepCardHTML(s, ikeaStepNo, { parts: parts, letters: letters, index: i });
      }
    } else {
      stepsCards += '<div class="card step-card" data-step="' + i + '"><div><span class="step-no">' + (i + 1) + '</span><span class="step-title">' + esc(s.title) + '</span></div><p>' + esc(s.text) + (s.jig ? ' <a class="hinge-jig-dl" href="' + esc(s.jig) + '" download>' + esc(t('asm.hingeJig.link')) + '</a>' : '') + '</p>';
      stepsCards += stepTipsHTML(s);
      if (view) {
        stepsCards += '<div class="diag-tools">'
          + '<div class="diag-view" role="group" aria-label="' + esc(t('asm.view.label')) + '">'
          + '<button type="button" class="diag-view-btn" data-view="assembled">' + esc(t('asm.view.assembled')) + '</button>'
          + '<button type="button" class="diag-view-btn" data-view="exploded">' + esc(t('asm.view.exploded')) + '</button>'
          + '</div>'
          + '<span class="muted diag-dims">' + esc(t('asm.overall')) + ': ' + esc(view.dims) + '</span>'
          + '</div>'
          + '<div class="diag-host" data-step="' + i + '">' + view[viewMode] + '</div>'
          + view.legend + view.joins;
      }
      stepsCards += '</div>';
    }
    // S164: przekrój „Mimośród czy konfirmat?” tuż po kroku „Korpus” (HTML i PDF — wspólny stepsCards).
    if (!isMetalFrame && !jointCardDone && (s.key === 'carcass' || (!hasCarcassStep && i === 0))) {
      stepsCards += jointCompareHTML({ mono: PRINT });
      jointCardDone = true;
    }
  });
  var partsTableHtml = '<table><thead><tr><th>' + esc(t('asm.col.nr')) + '</th><th>' + esc(t('asm.col.name')) + '</th><th>' + esc(t('asm.col.furniture')) + '</th><th class="r">' + esc(t('asm.col.width')) + '</th><th class="r">' + esc(t('asm.col.height')) + '</th><th class="r">' + esc(t('asm.col.thickness')) + '</th><th>' + esc(t('asm.col.material')) + '</th><th>' + esc(t('asm.col.edges')) + '</th></tr></thead><tbody>';
  rows.forEach(function (r) {
    partsTableHtml += '<tr><td>' + esc(r.nr) + '</td><td>' + esc(r.name) + '</td><td>' + esc(r.furniture || '-') + '</td><td class="r">' + r.w + '</td><td class="r">' + r.h + '</td><td class="r">' + r.t + '</td><td>' + esc(r.mat) + '</td><td>' + esc(r.edges || '-') + '</td></tr>';
  });
  partsTableHtml += '</tbody></table>';
  var html = '<div class="card"><h2>' + esc(t('asm.stepsTitle')) + '</h2>' + stepsCards + '</div>'
    + '<div class="card"><h2>' + esc(t('asm.partsTitle')) + '</h2>' + partsTableHtml + '</div>';
  // ---- dokumenty produkcyjne (okleiny / okucia / rysunek złożeniowy) ----
  var prodHtml = '<div class="card" id="prod-section"><h2>📄 ' + esc(t('prod.docsTitle')) + '</h2>';
  prodHtml += '<h3>' + esc(t('prod.edgeTitle')) + '</h3>' + edgeBandHTMLFromRows(rows);
  var runnerHtml = runnerListHTMLFromRows(rows);
  if (runnerHtml) prodHtml += '<h3>' + esc(t('bom.runners')) + '</h3>' + runnerHtml;
  var hwCat = hardwareCatalogByTypeFromRows(rows);
  if (hwCat.length) {
    prodHtml += '<h3>' + esc(t('prod.hardwareTitle')) + '</h3>';
    hwCat.forEach(function (g) {
      prodHtml += '<div class="hw-group"><b>' + esc(holeTypeLabel(g.type, lang)) + '</b> — ' + g.count + ' ' + esc(t('prod.hwCount').toLowerCase());
      prodHtml += '<div class="hw-pos muted">' + g.items.slice(0, 12).map(function (it) { return esc(it.nr) + ': ' + (Math.round(it.x * 10) / 10) + ', ' + (Math.round(it.y * 10) / 10); }).join(' · ') + (g.items.length > 12 ? ' …' : '') + '</div></div>';
    });
  }
  if (!isMetalFrame) prodHtml += '<p class="muted jc-hw-link"><a href="#joint-compare">' + esc(t('asm.jc.hwLink')) + '</a></p>';
  prodHtml += '<h3>' + esc(t('prod.assemblyTitle')) + '</h3>' + assemblyExplodedSVGFromRows(rows, { offset: 60 });
  prodHtml += '<h3>' + esc(t('prod.labelsTitle')) + '</h3><p class="muted">' + esc(t('prod.labelsHint')) + '</p><button id="labels-open">' + esc(t('prod.labelsBtn')) + '</button>';
  prodHtml += '</div>';

  // ---- CNC / pliki maszynowe ----
  var cncPanels = rows.filter(function (r) { return r.w && r.h; }).map(function (r) {
    return { nr: r.nr, name: r.name, w: r.w, h: r.h, t: r.t, grain: grainOf(r) == null ? 0 : grainOf(r), holes: Array.isArray(r.holes) ? r.holes : [] };
  });
  var cncHtml = '<div class="card" id="cnc-section"><h2>🔩 ' + esc(t('cnc.title')) + '</h2><p class="muted">' + esc(t('cnc.hint')) + '</p><div class="drill-tools">';
  cncHtml += '<button class="cnc-all" data-fmt="btl">⬇ BTL (Biesse)</button>';
  cncHtml += '<button class="cnc-all" data-fmt="woodwop">⬇ WoodWop MPR</button>';
  cncHtml += '<button class="cnc-all" data-fmt="tcn">⬇ TCN</button>';
  cncHtml += '<button class="cnc-all" data-fmt="gcode">⬇ G-code</button>';
  cncHtml += '<button class="cnc-all" data-fmt="hpgl">⬇ HPGL (ploter)</button>';
  cncHtml += '</div><div class="drill-tools"><select id="cnc-board">';
  cncPanels.forEach(function (p, i) { cncHtml += '<option value="' + i + '">' + esc(panelNrPadded(p.nr) + ' ' + p.name) + '</option>'; });
  cncHtml += '</select><select id="cnc-fmt"><option value="btl">BTL</option><option value="woodwop">WoodWop</option><option value="tcn">TCN</option><option value="gcode">G-code</option><option value="hpgl">HPGL</option><option value="svg">Rys. wykon. (SVG)</option></select><button id="cnc-one">⬇ ' + esc(t('cnc.download')) + '</button></div></div>';
  cncHtml += '<h3>' + esc(t('cnc.simTitle')) + '</h3><p class="muted">' + esc(t('cnc.simHint')) + '</p><div id="cnc-sim">' + cncSimulationHTML(cncPanels) + '</div>';

  if (PRINT) {
    var drillPrint = drillHtml.replace(/<h2>[^<]*<\/h2>/, '<h2><span class="pr-num">4.</span> ' + esc(t('asm.s170.drillTitle')) + '</h2>' + drillNoteHTML());
    var bomParts = '<table class="pr-parts"><thead><tr><th>' + esc(t('asm.s170.boardLetter')) + '</th><th>Nr</th><th>Nazwa</th><th class="r">Szer. (mm)</th><th class="r">Wys. (mm)</th><th class="r">Grub. (mm)</th><th>Materiał</th><th>Okleina (krawędzie)</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      bomParts += '<tr><td><b class="pr-letter">' + esc(letters[r.nr] || '') + '</b></td><td>' + esc(r.nr) + '</td><td>' + esc(r.name) + '</td><td class="r">' + r.w + '</td><td class="r">' + r.h + '</td><td class="r">' + r.t + '</td><td>' + esc(r.mat) + '</td><td>' + esc(r.edges || '—') + '</td></tr>';
    });
    bomParts += '</tbody></table>';
    var bom = '<section class="pr-section pr-bom"><h2><span class="pr-num">3.</span> ' + esc(t('asm.s170.boardsTitle')) + '</h2>' + boardListHTML(rows, letters) + bomParts;
    bom += '<h3>Oklejanie krawędzi</h3>' + edgeBandHTMLFromRows(rows);
    var runnerHtmlP = runnerListHTMLFromRows(rows);
    if (runnerHtmlP) bom += '<h3>Prowadnice szuflad</h3>' + runnerHtmlP;
    var hwCatP = hardwareCatalogByTypeFromRows(rows);
    if (hwCatP.length) {
      bom += '<h3>Okucia i otwory montażowe (wg typów)</h3><table class="pr-hw-table"><thead><tr><th>Typ</th><th class="r">Ilość</th><th>Pozycje (nr: X, Y mm)</th></tr></thead><tbody>';
      hwCatP.forEach(function (g) {
        var pos = g.items.slice(0, 10).map(function (it) { return esc(it.nr) + ': ' + (Math.round(it.x * 10) / 10) + ', ' + (Math.round(it.y * 10) / 10); }).join(' · ') + (g.items.length > 10 ? ' · …' : '');
        bom += '<tr><td>' + esc(holeTypeLabel(g.type, lang)) + '</td><td class="r">' + g.count + '</td><td>' + pos + '</td></tr>';
      });
      bom += '</tbody></table>';
    }
    bom += '<p class="pr-note">Okucia wg podsumowania: ' + esc(hwText || '—') + '. Oznaczenia P1–P' + rows.length + ' odpowiadają tabeli płyt.</p></section>';
    var drillSecHtml = drillPlates.length ? '<section class="pr-section pr-drill">' + drillPrint + '</section>' : '';
    // S170: kolejność jak w instrukcji IKEA — okładka → narzędzia/zasady → części (okucia) → płyty (litery) → wiercenie → kroki → gotowe.
    bom = toolsHTML({ metalFrame: isMetalFrame })
      + fittingsHTML({ rows: rows, hardware: hw, eccentricVariants: data.eccentricVariants, throughVariants: data.throughVariants, hinges: data.hinges, runners: data.runners, handles: data.handles, sliding: data.sliding })
      + bom + drillSecHtml;
    // S235: karta „Pamiętaj” tuż po okładce (pierwsza strona instrukcji)
    bom = (isMetalFrame ? '' : goodPracticeHTML({ rows: rows, hardware: hw })) + bom;
    var stepsSecP = '<section class="pr-section pr-steps"><h2><span class="pr-num">5.</span> %%STEPS%%</h2>' + stepsCards + '</section>';
    stepsSecP = stepsSecP.replace('%%STEPS%%', esc(t('asm.stepsTitle')));
    var drillSecP = '';
    content.innerHTML = stripEmoji(coverHtml() + bom + stepsSecP + drillSecP + checklistHtml());
  } else {
    drillHtml = rememberHtml + drillHtml;
    content.innerHTML = drillHtml + prodHtml + cncHtml + html;
  }
  // przełącznik widoku (złożony / rozstrzelony) dla każdego kroku
  function setCardView(host, mode) {
    var idx = +host.getAttribute('data-step');
    var v = diagViews[idx];
    if (!v || !v[mode]) return;
    host.innerHTML = v[mode];
    var card = host.parentNode;
    if (card && card.querySelectorAll) card.querySelectorAll('.diag-view-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-view') === mode); });
  }
  document.querySelectorAll('.step-card').forEach(function (card) {
    var host = card.querySelector('.diag-host');
    if (!host) return;
    var v = diagViews[+host.getAttribute('data-step')];
    if (v) setCardView(host, viewMode);
    card.querySelectorAll('.diag-view-btn').forEach(function (b) {
      b.onclick = function () {
        viewMode = b.getAttribute('data-view');
        try { localStorage.setItem('stolarz_assembly_view', viewMode); } catch (e) {}
        document.querySelectorAll('.step-card .diag-host').forEach(function (h) { setCardView(h, viewMode); });
      };
    });
  });
  var allBtn = document.getElementById('dxf-all');
  if (allBtn && drillPlates.length) {
    allBtn.onclick = function () {
      drillPlates.forEach(function (p, i) { setTimeout(function () { dxfDownload(p); }, i * 300); });
    };
  }
  document.querySelectorAll('.drill-dxf-one').forEach(function (b) {
    b.onclick = function () { var p = drillPlates[+b.getAttribute('data-pi')]; if (p) dxfDownload(p); };
  });
  var labelsBtn = document.getElementById('labels-open');
  if (labelsBtn) labelsBtn.onclick = function () {
    var w = window.open('', '_blank');
    if (!w) { alert(t('prod.popupBlocked')); return; }
    w.document.open();
    w.document.write(panelLabelsHTMLFromRows(rows, { project: data.name || '' }));
    w.document.close();
  };

  // ---- CNC / pliki maszynowe ----
  function downloadText(filename, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
  }
  var projectSlug = String(data.name || 'projekt').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'projekt';
  var CNC_FORMATS = [
    { id: 'btl', label: 'BTL (Biesse)', ext: 'btl', fn: buildBTL, mime: 'text/plain;charset=utf-8' },
    { id: 'woodwop', label: 'WoodWop MPR (Homag)', ext: 'mpr', fn: buildWoodWop, mime: 'application/xml;charset=utf-8' },
    { id: 'tcn', label: 'TCN', ext: 'tcn', fn: buildTCN, mime: 'text/plain;charset=utf-8' },
    { id: 'gcode', label: 'G-code', ext: 'nc', fn: buildGCode, mime: 'text/plain;charset=utf-8' },
    { id: 'hpgl', label: 'HPGL (ploter)', ext: 'plt', fn: buildHPGL, mime: 'text/plain;charset=utf-8' }
  ];
  function downloadCnc(fmt, panel) {
    if (fmt === 'svg') {
      downloadText(cncFileName(panel, 'svg'), panelWorkingDrawingSVG(panel, { format: 'A3' }), 'image/svg+xml');
      return;
    }
    var f = null;
    for (var i = 0; i < CNC_FORMATS.length; i++) if (CNC_FORMATS[i].id === fmt) { f = CNC_FORMATS[i]; break; }
    if (!f) return;
    var list = panel ? [panel] : cncPanels;
    downloadText((panel ? cncFileName(panel, f.ext) : projectSlug + '_cnc.' + f.ext), f.fn(list), f.mime);
  }
  document.querySelectorAll('.cnc-all').forEach(function (b) {
    b.onclick = function () { downloadCnc(b.getAttribute('data-fmt')); };
  });
  var cncBoardSel = document.getElementById('cnc-board');
  var cncFmtSel = document.getElementById('cnc-fmt');
  var cncOneBtn = document.getElementById('cnc-one');
  if (cncOneBtn) cncOneBtn.onclick = function () {
    var bi = cncBoardSel ? +cncBoardSel.value : 0;
    var p = cncPanels[bi];
    if (!p) return;
    downloadCnc(cncFmtSel ? cncFmtSel.value : 'btl', p);
  };
})();

