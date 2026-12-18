(function () {
  var canvas = document.getElementById('canvas');
  var ctx = canvas.getContext('2d');
  var summaryEl = document.getElementById('summary');
  var bwEl = document.getElementById('bw'), bhEl = document.getElementById('bh'), kerfEl = document.getElementById('kerf');
  var rotEl = document.getElementById('rot');

  var data = {};
  try { data = JSON.parse(localStorage.getItem('stolarz_cut_data') || '{}'); } catch (e) {}
  var panels = (data.panels || []).slice();

  var boardW = Number(data.boardW) || 2800;
  var boardH = Number(data.boardH) || 2070;
  var kerf = Number(data.kerf) || 5;
  bwEl.value = boardW; bhEl.value = boardH; kerfEl.value = kerf;

  var groups = [];
  var layout = [];
  var scale = 0.3;
  var pad = 16;

  function pack(items) {
    var rot = rotEl.checked;
    var sorted = items.slice().sort(function (a, b) { return (Math.max(b.h, b.w) - Math.max(a.h, a.w)) || ((b.h * b.w) - (a.h * a.w)); });
    var boards = [];
    var board = { usedH: 0, shelves: [], placed: [] };
    boards.push(board);
    sorted.forEach(function (it) {
      var opts = [{ w: it.w, h: it.h }];
      if (rot && it.rotatable && it.w !== it.h) opts.push({ w: it.h, h: it.w });
      // szukaj pasującej półki w którejś orientacji (najmniejszy odpad wysokości)
      var shelf = null, pick = null, bestWaste = Infinity;
      for (var oi = 0; oi < opts.length; oi++) {
        var o = opts[oi], iw = o.w + kerf, ih = o.h + kerf;
        for (var si = 0; si < board.shelves.length; si++) {
          var s = board.shelves[si];
          if (s.usedW + iw <= boardW && s.height >= ih) {
            var waste = s.height - ih;
            if (waste < bestWaste) { bestWaste = waste; shelf = s; pick = o; }
          }
        }
      }
      if (shelf) {
        var placed = { nr: it.nr, name: it.name, w: pick.w, h: pick.h, grain: it.grain || 0, x: shelf.usedW, y: shelf.y };
        board.placed.push(placed);
        shelf.usedW += pick.w + kerf;
        return;
      }
      // nowa półka: orientacja o mniejszej wysokości
      pick = opts[0];
      for (var i = 1; i < opts.length; i++) if (opts[i].h < pick.h) pick = opts[i];
      var ih2 = pick.h + kerf;
      if (board.usedH + ih2 > boardH) { board = { usedH: 0, shelves: [], placed: [] }; boards.push(board); }
      shelf = { y: board.usedH, height: ih2, usedW: 0 };
      board.shelves.push(shelf);
      board.usedH += ih2;
      var placed2 = { nr: it.nr, name: it.name, w: pick.w, h: pick.h, grain: it.grain || 0, x: shelf.usedW, y: shelf.y };
      board.placed.push(placed2);
      shelf.usedW += pick.w + kerf;
    });
    return boards;
  }

  function compute() {
    var gm = new Map();
    panels.forEach(function (p) {
      var k = p.matId + '|' + p.t;
      if (!gm.has(k)) gm.set(k, { mat: p.mat, t: p.t, items: [] });
      gm.get(k).items.push(p);
    });
    groups = [];
    gm.forEach(function (g) { groups.push({ mat: g.mat, t: g.t, boards: pack(g.items) }); });
    render();
  }

  function summary() {
    var boards = 0, used = 0, total = 0, parts = [];
    groups.forEach(function (g) {
      var gb = 0, gu = 0, gt = 0;
      g.boards.forEach(function (b) { gb++; b.placed.forEach(function (p) { gu += p.w * p.h; }); gt += boardW * boardH; });
      boards += gb; used += gu; total += gt;
      if (gb) parts.push(g.mat + ' ' + g.t + ' mm: ' + gb + ' płyt, odpad ' + (Math.round((1 - gu / gt) * 1000) / 10) + '%');
    });
    var waste = total ? Math.round((1 - used / total) * 1000) / 10 : 0;
    summaryEl.textContent = boards ? ('Płyty: ' + boards + ' · odpad: ' + waste + '%' + (parts.length ? '  (' + parts.join(' | ') + ')' : '')) : 'Brak płyt.';
  }
  function printPlan() {
    try {
      var img = canvas.toDataURL('image/png');
      var w = window.open('', '_blank');
      if (!w) { alert('Zezwól na okna pop-up, aby wydrukować rozkrój.'); return; }
      w.document.open();
      w.document.write('<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>Rozkrój płyt</title><style>body{font-family:Arial,Helvetica,sans-serif;margin:24px;color:#222}h1{font-size:18px;margin:0 0 6px}p{font-size:13px;color:#333;margin:0 0 14px}img{max-width:100%;border:1px solid #bbb}</style></head><body><h1>Rozkrój płyt</h1><p>' + summaryEl.textContent + '</p><img src="' + img + '"></body></html>');
      w.document.close();
      setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 400);
    } catch (e) {}
  }

  function render() {
    var bw = boardW * scale, bh = boardH * scale;
    var gap = 16, headerH = 24;
    var totalH = pad;
    groups.forEach(function (g) { totalH += headerH + gap + g.boards.length * (bh + gap); });
    canvas.width = Math.max(360, bw + pad * 2);
    canvas.height = Math.max(160, totalH + pad);
    ctx.fillStyle = '#1b1c21';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    layout = [];
    var y = pad;
    groups.forEach(function (g) {
      ctx.fillStyle = '#e8e9ec';
      ctx.font = 'bold 13px system-ui';
      ctx.textAlign = 'left';
      ctx.fillText(g.mat + ' · ' + g.t + ' mm  —  ' + g.boards.length + ' × ' + boardW + '×' + boardH, pad, y + 14);
      y += headerH + gap;
      g.boards.forEach(function (b) {
        var oy = y;
        ctx.fillStyle = '#fbfaf7';
        ctx.fillRect(pad, oy, bw, bh);
        ctx.strokeStyle = '#8891a0'; ctx.lineWidth = 2;
        ctx.strokeRect(pad, oy, bw, bh);
        b.placed.forEach(function (p) {
          var px = pad + p.x * scale, py = oy + p.y * scale, pw = p.w * scale, ph = p.h * scale;
          ctx.fillStyle = p.grain === 90 ? '#e6d8c0' : '#f1e9d7';
          ctx.fillRect(px, py, pw, ph);
          ctx.strokeStyle = '#a97b3f'; ctx.lineWidth = 1;
          ctx.strokeRect(px, py, pw, ph);
          if (pw > 30 && ph > 14) {
            ctx.fillStyle = '#3a2f28'; ctx.textAlign = 'center';
            ctx.font = 'bold 10px system-ui'; ctx.fillText(p.nr, px + pw / 2, py + ph / 2 - 1);
            if (pw > 60 && ph > 30) { ctx.font = '9px system-ui'; ctx.fillText(p.w + '×' + p.h, px + pw / 2, py + ph / 2 + 10); }
          }
        });
        layout.push({ board: b, ox: pad, oy: oy, bw: bw, bh: bh });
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
    var nx = Math.max(0, Math.min(boardW - drag.p.w, (pos.x - drag.dx - target.ox) / scale));
    var ny = Math.max(0, Math.min(boardH - drag.p.h, (pos.y - drag.dy - target.oy) / scale));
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

  function csv() {
    var L = ['Nr;Nazwa;Material;Grubosc;Szerokosc;Wysokosc;Plyta;X;Y'];
    groups.forEach(function (g) { g.boards.forEach(function (b, bi) { b.placed.forEach(function (p) { L.push([p.nr, p.name, g.mat, g.t, p.w, p.h, bi + 1, p.x, p.y].join(';')); }); }); });
    download('rozkroj.csv', L.join('\n'), 'text/csv;charset=utf-8');
  }
  function dxf() {
    function rect(x, y, w, h) {
      var x0 = Math.round(x), x1 = Math.round(x + w);
      var y0 = Math.round(boardH - (y + h)), y1 = Math.round(boardH - y);
      return '0\nLWPOLYLINE\n8\n0\n90\n4\n70\n1\n43\n0\n10\n' + x0 + '\n20\n' + y0 + '\n10\n' + x1 + '\n20\n' + y0 + '\n10\n' + x1 + '\n20\n' + y1 + '\n10\n' + x0 + '\n20\n' + y1 + '\n';
    }
    function txt(x, y, s) { return '0\nTEXT\n8\n0\n10\n' + Math.round(x) + '\n20\n' + Math.round(y) + '\n40\n70\n1\n' + s + '\n'; }
    var out = '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n';
    var xOff = 0, gap = 300;
    groups.forEach(function (g) { g.boards.forEach(function (b, bi) {
      var ox = xOff;
      out += rect(ox, 0, boardW, boardH);
      b.placed.forEach(function (p) { out += rect(ox + p.x, p.y, p.w, p.h); });
      out += txt(ox + boardW / 2, boardH + 100, g.mat + ' ' + g.t + 'mm — plyta ' + (bi + 1));
      xOff += boardW + gap;
    }); });
    out += '0\nENDSEC\n0\nEOF\n';
    download('rozkroj.dxf', out, 'application/dxf');
  }
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 200);
  }

  document.getElementById('gen').onclick = function () {
    boardW = Number(bwEl.value) || 2800;
    boardH = Number(bhEl.value) || 2070;
    kerf = Number(kerfEl.value) || 5;
    compute();
  };
  rotEl.onchange = compute;
  document.getElementById('csv').onclick = csv;
  document.getElementById('dxf').onclick = dxf;
  var pr = document.getElementById('print');
  if (pr) pr.onclick = printPlan;

  compute();
})();
