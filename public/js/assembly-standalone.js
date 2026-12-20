import { t, getLang } from './i18n.js';
import { drillMapSVG, buildPanelDXF, dxfFileName, holeTypeLabel, holeSizeText, panelNrPadded, HOLE_TYPE_COLORS } from './drilling.js';
import { buildBTL, buildWoodWop, buildTCN, buildGCode, cncFileName } from './cnc.js';
import { edgeBandHTMLFromRows, hardwareCatalogByTypeFromRows, runnerListHTMLFromRows, assemblyExplodedSVGFromRows, panelLabelsHTMLFromRows } from './production.js';
import { panelWorkingDrawingSVG } from './working-drawing.js';
import { buildDiagramParts, renderAssemblySVG, partsBounds, partJoinPoints } from './assembly-diagram.js';

(function () {
  var raw = localStorage.getItem('stolarz_assembly_data');
  var data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch (e) {}
  var content = document.getElementById('content');
  var metaEl = document.getElementById('meta');
  function tf(key, vars) {
    var s = t(key);
    if (vars) Object.keys(vars).forEach(function (k) { s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k])); });
    return s;
  }
  document.documentElement.lang = getLang() === 'en' ? 'en' : 'pl';
  document.title = t('asm.title');
  var h1El = document.querySelector('header h1');
  if (h1El) h1El.textContent = '📘 ' + t('asm.title');
  var printBtn = document.getElementById('print');
  if (printBtn) printBtn.textContent = '🖨 ' + t('asm.print');
  if (printBtn) printBtn.onclick = function () { window.print(); };
  if (!data || !Array.isArray(data.rows) || !data.rows.length) {
    metaEl.textContent = t('asm.noData');
    return;
  }
  var rows = data.rows, hw = data.hardware || {};
  rows.forEach(function (r, i) { if (!r.nr) r.nr = 'P' + (i + 1); });
  function hwName(k) {
    var key = 'hw.' + k, nm = t(key);
    return (nm && nm !== key) ? nm : k;
  }
  var hwParts = Object.keys(hw).filter(function (k) { return hw[k] > 0; }).map(function (k) { return hwName(k) + ': ' + hw[k] + ' ' + t('bom.pieces'); });
  var hwText = hwParts.join(' • ');
  metaEl.textContent = (data.name ? tf('asm.metaProject', { name: data.name }) + ' • ' : '') + tf('asm.metaParts', { n: rows.length }) + (hwText ? ' • ' + hwText : '');

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // ---- części z geometrią (do rysowania) — z realnym położeniem części skrzyń szuflad ----
  var parts = buildDiagramParts(rows);

  function furnOf(r) { return r.furniture && r.furniture !== '-' ? r.furniture : t('asm.otherGroup'); }
  var groups = [], gmap = {};
  rows.forEach(function (r) {
    var f = furnOf(r);
    if (!gmap[f]) { gmap[f] = { name: f, rows: [] }; groups.push(gmap[f]); }
    gmap[f].rows.push(r);
  });
  function names(rs) { return rs.map(function (r) { return r.nr + ' ' + r.name; }).join(', '); }
  function byName(rs, re) { return rs.filter(function (r) { return re.test(r.name || '') || re.test(r.kind || ''); }); }

  var steps = [];
  steps.push({ title: t('asm.prep.title'), text: tf('asm.prep.text', { hw: hwText || t('asm.prep.noHw') }), group: null, hl: [] });

  groups.forEach(function (g) {
    var allRows = g.rows;
    // Szuflady (części skrzyń: front/bok/tył/dno szuflady) mają osobny, pracochłonny etap
    var drawerRows = allRows.filter(function (r) { return r.elType === 'drawer' || /szuflad|drawer/i.test(r.kind || ''); });
    var rs = allRows.filter(function (r) { return drawerRows.indexOf(r) < 0; });
    var sides = byName(rs, /^bok|side/i);
    var bottom = byName(rs, /^dno|bottom/i);
    var top = byName(rs, /^wierzch|top/i);
    var shelves = byName(rs, /^półka|shelf/i);
    var backs = byName(rs, /^tył|plecy|back|mdf/i);
    var fronts = byName(rs, /^drzwi|front|door/i);
    var rails = byName(rs, /^wieniec|rama|belka|rail|frame/i);
    var legs = byName(rs, /noga|leg/i);
    function push(title, text, hlRows) {
      steps.push({ title: title, text: text, group: g.name, hl: hlRows.map(function (r) { return r.nr; }) });
    }
    if (sides.length || bottom.length || top.length || rails.length) {
      var pp = [].concat(sides, bottom, top, rails);
      push(tf('asm.step.carcass.title', { g: g.name }), tf('asm.step.carcass.text', { top: top.length ? t('asm.step.carcass.top') : t('asm.step.carcass.noTop'), items: names(pp) }), pp);
    }
    if (shelves.length) push(tf('asm.step.shelves.title', { g: g.name }), tf('asm.step.shelves.text', { items: names(shelves) }), shelves);
    if (backs.length) push(tf('asm.step.back.title', { g: g.name }), tf('asm.step.back.text', { items: names(backs) }), backs);
    if (fronts.length) push(tf('asm.step.fronts.title', { g: g.name }), tf('asm.step.fronts.text', { items: names(fronts) }), fronts);
    if (drawerRows.length) {
      // zbierz szuflady po elemencie (elId) lub nazwie („Szuflada 1 — front", „Szuflada 1 — bok"...)
      var dmap = {}, dorder = [];
      drawerRows.forEach(function (r) {
        var nm = String(r.name || '').split(' — ')[0].trim() || t('n.drawer');
        var key = r.elId || nm;
        if (!dmap[key]) { dmap[key] = { name: nm, rows: [] }; dorder.push(key); }
        dmap[key].rows.push(r);
      });
      var dlines = dorder.map(function (k) {
        var dm = dmap[k];
        var kinds = dm.rows.map(function (r) { return (r.kind || r.name || '') + ' ' + r.w + '×' + r.h + '×' + r.t; });
        return dm.name + ': ' + kinds.join(', ');
      });
      var dtext = tf('asm.step.drawers.text', { parts: dlines.join(' | ') });
      if (dorder.length > 1) {
        // kilka szuflad w jednym meblu: krok zbiorczy (metoda) + osobny krok z rysunkiem dla każdej szuflady
        steps.push({ title: tf('asm.step.drawers.title', { g: g.name }), text: dtext, group: null, hl: [] });
        dorder.forEach(function (k, di) {
          var dm = dmap[k];
          push(tf('asm.step.drawer.title', { i: di + 1, n: dorder.length, g: g.name }), tf('asm.step.drawer.text', { items: names(dm.rows) }), dm.rows);
        });
      } else {
        push(tf('asm.step.drawers.title', { g: g.name }), dtext, drawerRows);
      }
    }
    if (legs.length) push(tf('asm.step.legs.title', { g: g.name }), tf('asm.step.legs.text', { items: names(legs) }), legs);
    if (!sides.length && !bottom.length && !fronts.length && !shelves.length) {
      push(tf('asm.step.generic.title', { g: g.name }), tf('asm.step.generic.text', { items: names(rs) }), rs);
    }
  });
  steps.push({ title: t('asm.finish.title'), text: t('asm.finish.text'), group: null, hl: [] });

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
    drillPlates.push({ nr: r.nr, name: r.name, w: r.w, h: r.h, t: r.t, grain: grainOf(r), holes: holes });
  });
  function sideText(h) {
    if (h.side === 'edge') {
      var d = { left: 'drill.side.left', right: 'drill.side.right', top: 'drill.side.top', bottom: 'drill.side.bottom' };
      return t('drill.side.edge') + ' ' + (d[h.edge] ? t(d[h.edge]) : (h.edge || ''));
    }
    return t('drill.side.face') + (h.faceSign < 0 ? ' (tył)' : '');
  }
  var drillHtml = '<div class="card" id="drill-section"><h2>🔩 ' + esc(t('drill.title')) + '</h2><p class="muted">' + esc(t('drill.intro')) + '</p>';
  if (!drillPlates.length) {
    drillHtml += '<p class="muted">' + esc(t('drill.noPanels')) + '</p></div>';
  } else {
    var order = ['confirmat-face', 'confirmat-edge', 'eccentric-cam', 'eccentric-bolt', 'through-face', 'through-edge', 'hinge-cup', 'hinge-screw', 'hinge-plate', 'hinge-plate-10', 'hinge-clamp', 'handle', 'runner', 'dowel', 'groove', 'system32'];
    var present = {};
    drillPlates.forEach(function (p) { p.holes.forEach(function (h) { present[h.type] = (present[h.type] || 0) + 1; }); });
    drillHtml += '<p class="muted">' + esc(t('drill.summary').replace('{n}', drillPlates.length).replace('{h}', holeTotal)) + '</p>';
    drillHtml += '<div class="chips drill-legend">';
    order.forEach(function (tp) {
      if (!present[tp]) return;
      drillHtml += '<span class="chip"><span class="dot" style="background:' + (HOLE_TYPE_COLORS[tp] || '#999') + '"></span>' + esc(holeTypeLabel(tp, lang)) + ' <b>' + present[tp] + '</b></span>';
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
        drillHtml += '<tr><td><b>Ø' + b.dia + '</b></td><td class="r">' + b.depth + ' ' + esc(t('drill.mm')) + '</td><td class="r">' + b.count + '</td><td>' + esc(uses) + '</td></tr>';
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
      drillHtml += '<button class="drill-dxf-one" data-pi="' + pi + '">⬇ ' + esc(t('drill.dxfOne')) + '</button></div>';
      drillHtml += '<div class="lico-info"><b>' + esc(t('drill.faceSide')) + '</b> — ' + esc(t('drill.faceNote')) + '</div>';
      drillHtml += drillMapSVG(p, t, lang);
      drillHtml += '<table class="drill-table"><thead><tr><th>' + esc(t('drill.col.nr')) + '</th><th>' + esc(t('drill.col.type')) + '</th><th>' + esc(t('drill.col.size')) + '</th><th>' + esc(t('drill.col.side')) + '</th><th class="r">' + esc(t('drill.col.x')) + '</th><th class="r">' + esc(t('drill.col.y')) + '</th></tr></thead><tbody>';
      var rowNo = 0, sysCount = 0, sysSide = '';
      p.holes.forEach(function (h) {
        if (h.type === 'system32') { sysCount++; if (!sysSide) sysSide = sideText(h); return; }
        rowNo++;
        drillHtml += '<tr><td>' + rowNo + '</td><td>' + esc(holeTypeLabel(h.type, lang)) + '</td><td>' + esc(holeSizeText(h)) + '</td><td>' + esc(sideText(h)) + '</td><td class="r">' + (Math.round(h.x * 10) / 10) + '</td><td class="r">' + (Math.round(h.y * 10) / 10) + '</td></tr>';
      });
      if (sysCount) {
        drillHtml += '<tr><td>Σ</td><td>' + esc(holeTypeLabel('system32', lang)) + ': ' + sysCount + ' ' + (lang === 'en' ? 'holes' : 'otworów') + '</td><td>Ø5 × 12</td><td>' + esc(sysSide) + '</td><td class="r">—</td><td class="r">—</td></tr>';
      }
      drillHtml += '</tbody></table></div>';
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
  try { var savedView = localStorage.getItem('stolarz_assembly_view'); if (savedView === 'assembled' || savedView === 'exploded') viewMode = savedView; } catch (e) {}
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
      out += '<span class="dleg dleg-join"><span class="dot" style="background:' + (HOLE_TYPE_COLORS[tp] || '#999') + '"></span>' + esc(holeTypeLabel(tp, lang)) + ' <b>' + counts[tp] + '</b></span>';
    });
    out += '</div>';
    return out;
  }

  var html = '<div class="card"><h2>' + esc(t('asm.stepsTitle')) + '</h2>';
  steps.forEach(function (s, i) {
    var view = null;
    if (s.group) {
      var hlSet = {};
      s.hl.forEach(function (n) { hlSet[n] = true; });
      var groupParts = parts.filter(function (p) { return furnOf(p) === s.group; });
      if (groupParts.length) {
        var hlRows = rows.filter(function (r) { return hlSet[r.nr] && r.w && r.h; });
        view = {
          assembled: renderAssemblySVG({ parts: groupParts, highlight: s.hl, mode: 'assembled', stepNo: i + 1 }),
          exploded: renderAssemblySVG({ parts: groupParts, highlight: s.hl, mode: 'exploded', stepNo: i + 1 }),
          dims: dimsTextOf(groupParts),
          legend: stepLegendHtml(hlRows),
          joins: stepJoinHtml(groupParts, hlSet)
        };
        diagViews[i] = view;
      }
    }
    html += '<div class="card step-card" data-step="' + i + '"><div><span class="step-no">' + (i + 1) + '</span><span class="step-title">' + esc(s.title) + '</span></div><p>' + esc(s.text) + '</p>';
    if (view) {
      html += '<div class="diag-tools">'
        + '<div class="diag-view" role="group" aria-label="' + esc(t('asm.view.label')) + '">'
        + '<button type="button" class="diag-view-btn" data-view="assembled">' + esc(t('asm.view.assembled')) + '</button>'
        + '<button type="button" class="diag-view-btn" data-view="exploded">' + esc(t('asm.view.exploded')) + '</button>'
        + '</div>'
        + '<span class="muted diag-dims">' + esc(t('asm.overall')) + ': ' + esc(view.dims) + '</span>'
        + '</div>'
        + '<div class="diag-host" data-step="' + i + '">' + view[viewMode] + '</div>'
        + view.legend + view.joins;
    }
    html += '</div>';
  });
  html += '</div>';
  html += '<div class="card"><h2>' + esc(t('asm.partsTitle')) + '</h2><table><thead><tr><th>' + esc(t('asm.col.nr')) + '</th><th>' + esc(t('asm.col.name')) + '</th><th>' + esc(t('asm.col.furniture')) + '</th><th class="r">' + esc(t('asm.col.width')) + '</th><th class="r">' + esc(t('asm.col.height')) + '</th><th class="r">' + esc(t('asm.col.thickness')) + '</th><th>' + esc(t('asm.col.material')) + '</th><th>' + esc(t('asm.col.edges')) + '</th></tr></thead><tbody>';
  rows.forEach(function (r) {
    html += '<tr><td>' + esc(r.nr) + '</td><td>' + esc(r.name) + '</td><td>' + esc(r.furniture || '-') + '</td><td class="r">' + r.w + '</td><td class="r">' + r.h + '</td><td class="r">' + r.t + '</td><td>' + esc(r.mat) + '</td><td>' + esc(r.edges || '-') + '</td></tr>';
  });
  html += '</tbody></table></div>';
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
  cncHtml += '</div><div class="drill-tools"><select id="cnc-board">';
  cncPanels.forEach(function (p, i) { cncHtml += '<option value="' + i + '">' + esc(panelNrPadded(p.nr) + ' ' + p.name) + '</option>'; });
  cncHtml += '</select><select id="cnc-fmt"><option value="btl">BTL</option><option value="woodwop">WoodWop</option><option value="tcn">TCN</option><option value="gcode">G-code</option><option value="svg">Rys. wykon. (SVG)</option></select><button id="cnc-one">⬇ ' + esc(t('cnc.download')) + '</button></div></div>';

  content.innerHTML = drillHtml + prodHtml + cncHtml + html;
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
    { id: 'gcode', label: 'G-code', ext: 'nc', fn: buildGCode, mime: 'text/plain;charset=utf-8' }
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
