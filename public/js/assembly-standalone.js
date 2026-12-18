import { t, getLang } from './i18n.js';
import { drillMapSVG, buildPanelDXF, dxfFileName, holeTypeLabel, holeSizeText, panelNrPadded, HOLE_TYPE_COLORS } from './drilling.js';

(function () {
  var raw = localStorage.getItem('stolarz_assembly_data');
  var data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch (e) {}
  var content = document.getElementById('content');
  var metaEl = document.getElementById('meta');
  document.getElementById('print').onclick = function () { window.print(); };
  if (!data || !Array.isArray(data.rows) || !data.rows.length) {
    metaEl.textContent = 'Brak danych — otwórz okno z listy elementów (BOM → Instrukcja składania).';
    return;
  }
  var rows = data.rows, hw = data.hardware || {};
  rows.forEach(function (r, i) { if (!r.nr) r.nr = 'P' + (i + 1); });
  var hwNames = { confirmat: 'Konfirmat', eccentric: 'Mimośród', hinge: 'Zawias', suspension: 'Zawieszenie' };
  var hwParts = Object.keys(hw).filter(function (k) { return hw[k] > 0; }).map(function (k) { return (hwNames[k] || k) + ': ' + hw[k] + ' szt.'; });
  var hwText = hwParts.join(' • ');
  metaEl.textContent = (data.name ? 'Projekt: ' + data.name + ' • ' : '') + 'Elementów: ' + rows.length + (hwText ? ' • ' + hwText : '');

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // ---- części z geometrią (do rysowania) ----
  var parts = rows.filter(function (r) { return r.transform && r.w && r.h; }).map(function (r) {
    return {
      nr: r.nr, name: r.name, furniture: r.furniture,
      w: r.w, h: r.h, t: r.t || 18,
      x: r.transform.x || 0, y: r.transform.y || 0, z: r.transform.z || 0,
      rx: r.transform.rx || 0, ry: r.transform.ry || 0, rz: r.transform.rz || 0
    };
  });

  // ---- rzut izometryczny (odtwarza kolejność obrotów Euler 'XYZ' z Three.js) ----
  function rotMatrix(rx, ry, rz) {
    var a = Math.cos(rx), b = Math.sin(rx);
    var c = Math.cos(ry), d = Math.sin(ry);
    var e = Math.cos(rz), f = Math.sin(rz);
    var ae = a * e, af = a * f, be = b * e, bf = b * f;
    return [c * e, -c * f, d, af + be * d, ae - bf * d, -b * c, bf - ae * d, be + af * d, a * c];
  }
  function xform(m, x, y, z) {
    return [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
  }
  function iso(v) {
    var c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6);
    return [(v[0] - v[2]) * c, (v[0] + v[2]) * s - v[1]];
  }

  var FACES = [[0, 1, 2, 3], [4, 5, 6, 7], [3, 2, 6, 7], [0, 1, 5, 4], [0, 3, 7, 4], [1, 2, 6, 5]];
  var NORMS = [[0, 0, -1], [0, 0, 1], [0, 1, 0], [0, -1, 0], [-1, 0, 0], [1, 0, 0]];

  function renderDiagram(groupParts, hlSet) {
    if (!groupParts.length) return '';
    var faces = [];
    groupParts.forEach(function (p) {
      var m = rotMatrix(p.rx, p.ry, p.rz);
      var hw = p.w / 2, hh = p.h / 2, ht = (p.t || 18) / 2;
      var L = [[-hw, -hh, -ht], [hw, -hh, -ht], [hw, hh, -ht], [-hw, hh, -ht], [-hw, -hh, ht], [hw, -hh, ht], [hw, hh, ht], [-hw, hh, ht]];
      var W = L.map(function (l) { var w = xform(m, l[0], l[1], l[2]); return iso([w[0] + p.x, w[1] + p.y, w[2] + p.z]); });
      var hi = !!hlSet[p.nr];
      for (var fi = 0; fi < 6; fi++) {
        var nw = xform(m, NORMS[fi][0], NORMS[fi][1], NORMS[fi][2]);
        if (nw[0] + nw[1] + nw[2] <= 0) continue; // ścianka niewidoczna (odwrócona od patrzącego)
        var idx = FACES[fi];
        var pts = idx.map(function (i) { return W[i]; });
        var depth = 0;
        idx.forEach(function (i) { var l = L[i]; var w = xform(m, l[0], l[1], l[2]); depth += (w[0] + p.x) + (w[1] + p.y) + (w[2] + p.z); });
        faces.push({ pts: pts, depth: depth / 4, hi: hi, isTop: fi === 2 });
      }
    });
    var minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
    faces.forEach(function (f) { f.pts.forEach(function (pt) { if (pt[0] < minx) minx = pt[0]; if (pt[0] > maxx) maxx = pt[0]; if (pt[1] < miny) miny = pt[1]; if (pt[1] > maxy) maxy = pt[1]; }); });
    var VW = 520, VH = 340;
    var W = Math.max(1, maxx - minx), H = Math.max(1, maxy - miny);
    var scale = Math.min(VW / W, VH / H) * 0.94;
    var ox = (VW - W * scale) / 2 - minx * scale;
    var oy = (VH - H * scale) / 2 - miny * scale;
    function T(pt) { return [pt[0] * scale + ox, pt[1] * scale + oy]; }
    faces.sort(function (a, b) { return a.depth - b.depth; });
    var svg = '<svg class="step-diagram" viewBox="0 0 ' + VW + ' ' + VH + '" xmlns="http://www.w3.org/2000/svg">';
    faces.forEach(function (f) {
      var pts = f.pts.map(T).map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
      var fill = f.hi ? (f.isTop ? '#f2c66d' : '#e0a33b') : (f.isTop ? '#6b7280' : '#565b66');
      svg += '<polygon points="' + pts + '" fill="' + fill + '" stroke="#25272e" stroke-width="1" stroke-linejoin="round"/>';
    });
    groupParts.forEach(function (p) {
      var m = rotMatrix(p.rx, p.ry, p.rz);
      var c = xform(m, 0, 0, 0);
      var pc = iso([c[0] + p.x, c[1] + p.y, c[2] + p.z]);
      var t = T(pc);
      var hi = !!hlSet[p.nr];
      svg += '<text x="' + t[0].toFixed(1) + '" y="' + (t[1] + 4).toFixed(1) + '" text-anchor="middle" font-size="12" font-weight="700" fill="' + (hi ? '#1c1d20' : '#f0f2f5') + '" paint-order="stroke" stroke="' + (hi ? '#f2c66d' : '#25272e') + '" stroke-width="3">' + esc(p.nr) + '</text>';
    });
    svg += '</svg>';
    return svg;
  }

  function furnOf(r) { return r.furniture && r.furniture !== '-' ? r.furniture : 'Meble / elementy'; }
  var groups = [], gmap = {};
  rows.forEach(function (r) {
    var f = furnOf(r);
    if (!gmap[f]) { gmap[f] = { name: f, rows: [] }; groups.push(gmap[f]); }
    gmap[f].rows.push(r);
  });
  function names(rs) { return rs.map(function (r) { return r.nr + ' ' + r.name; }).join(', '); }
  function byName(rs, re) { return rs.filter(function (r) { return re.test(r.name || '') || re.test(r.kind || ''); }); }

  var steps = [];
  steps.push({ title: 'Przygotowanie', text: 'Sprawdź kompletność elementów wg listy poniżej, oklej krawędzie zgodnie z kolumną „Okleina” i przygotuj okucia: ' + (hwText || 'brak') + '. Ułóż płyty na miękkim podłożu, aby nie porysować okleiny.', group: null, hl: [] });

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
      push('Korpus — ' + g.name, 'Połącz boki z dnem' + (top.length ? ' i wierzchem' : ' (wierzch/blat montowany na końcu)') + ' oraz wieńcami. Łączniki wkręcaj w wywiercone otwory, sprawdź kąty proste i przekątne korpusu. Elementy: ' + names(pp) + '.', pp);
    }
    if (shelves.length) push('Półki — ' + g.name, 'Wsuń i przymocuj półki (kołki / konfirmaty / podpórki) na przewidzianych wysokościach. Elementy: ' + names(shelves) + '.', shelves);
    if (backs.length) push('Tył / plecy — ' + g.name, 'Zamontuj płytę tylną w rowku lub przykręć/przybij do krawędzi korpusu, pilnując prostokątności. Elementy: ' + names(backs) + '.', backs);
    if (fronts.length) push('Drzwi / fronty — ' + g.name, 'Przykręć zawiasy do drzwi, przymocuj fronty do korpusu, wyreguluj szczeliny i równoległość; zamontuj uchwyty. Elementy: ' + names(fronts) + '.', fronts);
    if (drawerRows.length) {
      // zbierz szuflady po nazwie („Szuflada 1 — front", „Szuflada 1 — bok"...)
      var dmap = {}, dorder = [];
      drawerRows.forEach(function (r) {
        var nm = String(r.name || '').split(' — ')[0].trim() || 'Szuflada';
        if (!dmap[nm]) { dmap[nm] = []; dorder.push(nm); }
        dmap[nm].push(r);
      });
      var dlines = dorder.map(function (nm) {
        var prs = dmap[nm];
        var kinds = prs.map(function (r) { return (r.kind || r.name || '') + ' ' + r.w + '×' + r.h + '×' + r.t; });
        return nm + ': ' + kinds.join(', ');
      });
      var dtext = 'Szuflady to osobny, pracochłonny etap. Dla każdej szuflady: 1) złóż skrzynię — połącz boki z tyłem i dnem (konfirmaty lub mimośrody w przygotowane otwory: 12 szt. na szufladę wg BOM), wsuń dno w rowek; w systemach metalowych (box) boki i tył są w zestawie — przykręć tylko dno 16 mm; 2) przykręć prowadnice/stelaż do boków skrzyni i korpusu ściśle wg instrukcji systemu (zachowaj światła i długość prowadnicy); 3) przymocuj front do skrzyni od wewnątrz (konfirmaty/mimośrody przez boki skrzyni w płytę frontu) i założ uchwyt; 4) sprawdź wysunięcie, poziomość frontu i szczeliny. Części: ' + dlines.join(' | ') + '.';
      push('Szuflady — ' + g.name, dtext, drawerRows);
    }
    if (legs.length) push('Nogi / podstawa — ' + g.name, 'Zamontuj nogi lub cokół na spodzie korpusu. Elementy: ' + names(legs) + '.', legs);
    if (!sides.length && !bottom.length && !fronts.length && !shelves.length) {
      push('Montaż — ' + g.name, 'Połącz elementy w całość zgodnie z rysunkiem/DRC. Elementy: ' + names(rs) + '.', rs);
    }
  });
  steps.push({ title: 'Wykończenie i ustawienie', text: 'Zamontuj pozostałe okucia (zawiasy, prowadnice, zawieszenia), ustaw meble w poziomie i wypoziomuj fronty. Sprawdź całość narzędziem Kontrola (DRC) w Stolarzu.', group: null, hl: [] });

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
    var order = ['confirmat-face', 'confirmat-edge', 'eccentric-cam', 'eccentric-bolt', 'hinge-cup', 'hinge-screw', 'hinge-plate', 'hinge-clamp', 'handle', 'runner', 'dowel', 'groove'];
    var present = {};
    drillPlates.forEach(function (p) { p.holes.forEach(function (h) { present[h.type] = (present[h.type] || 0) + 1; }); });
    drillHtml += '<p class="muted">' + esc(t('drill.summary').replace('{n}', drillPlates.length).replace('{h}', holeTotal)) + '</p>';
    drillHtml += '<div class="chips drill-legend">';
    order.forEach(function (tp) {
      if (!present[tp]) return;
      drillHtml += '<span class="chip"><span class="dot" style="background:' + (HOLE_TYPE_COLORS[tp] || '#999') + '"></span>' + esc(holeTypeLabel(tp, lang)) + ' <b>' + present[tp] + '</b></span>';
    });
    drillHtml += '</div>';
    drillHtml += '<div class="drill-tools"><span class="muted">' + esc(t('drill.dxfHint')) + '</span><button id="dxf-all">⬇ ' + esc(t('drill.dxf')) + '</button></div>';
    drillHtml += '</div>';
    drillPlates.forEach(function (p, pi) {
      drillHtml += '<div class="card drill-plate">';
      drillHtml += '<div class="drill-head"><h3><span class="plate-nr">' + esc(panelNrPadded(p.nr)) + '</span> ' + esc(p.name) + '</h3>';
      drillHtml += '<div class="drill-meta muted">' + esc(t('drill.dims')) + ': ' + Math.round(p.w) + ' × ' + Math.round(p.h) + ' × ' + Math.round(p.t) + ' ' + esc(t('drill.mm')) + (p.grain === 0 || p.grain === 90 ? ' · ' + esc(t('drill.grain')) + ': ' + esc(t(p.grain === 0 ? 'drill.grainH' : 'drill.grainV')) : '') + '</div>';
      drillHtml += '<button class="drill-dxf-one" data-pi="' + pi + '">⬇ ' + esc(t('drill.dxfOne')) + '</button></div>';
      drillHtml += drillMapSVG(p, t, lang);
      drillHtml += '<table class="drill-table"><thead><tr><th>' + esc(t('drill.col.nr')) + '</th><th>' + esc(t('drill.col.type')) + '</th><th>' + esc(t('drill.col.size')) + '</th><th>' + esc(t('drill.col.side')) + '</th><th class="r">' + esc(t('drill.col.x')) + '</th><th class="r">' + esc(t('drill.col.y')) + '</th></tr></thead><tbody>';
      p.holes.forEach(function (h, hi) {
        drillHtml += '<tr><td>' + (hi + 1) + '</td><td>' + esc(holeTypeLabel(h.type, lang)) + '</td><td>' + esc(holeSizeText(h)) + '</td><td>' + esc(sideText(h)) + '</td><td class="r">' + (Math.round(h.x * 10) / 10) + '</td><td class="r">' + (Math.round(h.y * 10) / 10) + '</td></tr>';
      });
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

  var html = '<div class="card"><h2>Kroki składania</h2>';
  steps.forEach(function (s, i) {
    var diag = '';
    if (s.group) {
      var hlSet = {};
      s.hl.forEach(function (n) { hlSet[n] = true; });
      var groupParts = parts.filter(function (p) { return furnOf(p) === s.group; });
      diag = renderDiagram(groupParts, hlSet);
    }
    html += '<div class="card" style="margin-bottom:8px;background:#22242b"><div><span class="step-no">' + (i + 1) + '</span><span class="step-title">' + esc(s.title) + '</span></div><p>' + esc(s.text) + '</p>' + diag + '</div>';
  });
  html += '</div>';
  html += '<div class="card"><h2>Lista elementów</h2><table><thead><tr><th>Nr</th><th>Nazwa</th><th>Mebel</th><th class="r">Szer.</th><th class="r">Wys.</th><th class="r">Grub.</th><th>Materiał</th><th>Okleina</th></tr></thead><tbody>';
  rows.forEach(function (r) {
    html += '<tr><td>' + esc(r.nr) + '</td><td>' + esc(r.name) + '</td><td>' + esc(r.furniture || '-') + '</td><td class="r">' + r.w + '</td><td class="r">' + r.h + '</td><td class="r">' + r.t + '</td><td>' + esc(r.mat) + '</td><td>' + esc(r.edges || '-') + '</td></tr>';
  });
  html += '</tbody></table></div>';
  content.innerHTML = drillHtml + html;
  var allBtn = document.getElementById('dxf-all');
  if (allBtn && drillPlates.length) {
    allBtn.onclick = function () {
      drillPlates.forEach(function (p, i) { setTimeout(function () { dxfDownload(p); }, i * 300); });
    };
  }
  document.querySelectorAll('.drill-dxf-one').forEach(function (b) {
    b.onclick = function () { var p = drillPlates[+b.getAttribute('data-pi')]; if (p) dxfDownload(p); };
  });
})();
