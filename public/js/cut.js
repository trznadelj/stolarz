import * as store from './store.js';
import { drawerDims } from './drawer-systems.js';

export const DEFAULT_BOARD_W = 2800;
export const DEFAULT_BOARD_H = 2070;
export const DEFAULT_KERF = 5;

export function collectPanels(scope) {
  const scopeSet = store.scopeIds ? store.scopeIds(scope) : null;
  const panels = [];
  let nr = 0;
  store.state.elements.forEach((el) => {
    if (scopeSet && !scopeSet.has(el.id)) return;
    const md = store.materialDef(el.materialId);
    const matName = md ? md.name : '?';
    const w = Math.round(el.width || 0), h = Math.round(el.height || 0);
    if (w <= 0 || h <= 0) return;
    const hasGrain = store.materialHasGrain(md);
    const rotatable = !hasGrain; // płyta jednolita (bez kierunku usłojenia) może być obracana
    if ((el.type === 'panel' || el.type === 'door') && !el.light) {
      nr++;
      panels.push({ nr: 'P' + nr, name: el.name, w, h, t: el.thickness || 18, mat: matName, matId: el.materialId, grain: hasGrain ? (el.grain || 0) : 0, rotatable });
    } else if (el.type === 'drawer') {
      if (el.dimsV === 2) {
        const dv = drawerDims(el);
        const push = (suffix, pw, ph, pt) => {
          nr++;
          panels.push({ nr: 'P' + nr, name: el.name + ' — ' + suffix, w: Math.round(pw), h: Math.round(ph), t: pt, mat: matName, matId: el.materialId, grain: 0, rotatable });
        };
        push('front', dv.frontW, dv.frontH, dv.frontT);
        if (!dv.metal) {
          push('bok', dv.boxDepth, dv.sideH, dv.sideT);
          push('bok', dv.boxDepth, dv.sideH, dv.sideT);
          if (dv.backH > 0) push('tył', dv.backW, dv.backH, dv.sideT);
        }
        push('dno', dv.bottomW, dv.bottomD, dv.bottomT);
      } else {
        nr++;
        panels.push({ nr: 'P' + nr, name: el.name, w, h, t: el.frontThickness || 18, mat: matName, matId: el.materialId, grain: 0, rotatable });
      }
    }
  });
  return panels;
}

function packBoards(items, boardW, boardH, kerf) {
  const sorted = items.slice().sort((a, b) => (b.h - a.h) || (b.w - a.w));
  const boards = [];
  let board = { usedH: 0, shelves: [], placed: [] };
  boards.push(board);
  sorted.forEach((item) => {
    const iw = item.w + kerf, ih = item.h + kerf;
    let shelf = board.shelves.find((s) => s.usedW + iw <= boardW && s.height >= ih);
    if (!shelf) {
      if (board.usedH + ih > boardH) {
        board = { usedH: 0, shelves: [], placed: [] };
        boards.push(board);
      }
      shelf = { y: board.usedH, height: ih, usedW: 0, items: [] };
      board.shelves.push(shelf);
      board.usedH += ih;
    }
    const placed = Object.assign({}, item, { x: shelf.usedW, y: shelf.y });
    shelf.items.push(placed);
    shelf.usedW += iw;
    board.placed.push(placed);
  });
  return boards;
}

export function computeCutPlan(boardW, boardH, kerf, scope) {
  const groups = new Map();
  collectPanels(scope).forEach((p) => {
    const key = p.matId + '|' + p.t;
    if (!groups.has(key)) groups.set(key, { mat: p.mat, matId: p.matId, t: p.t, items: [] });
    groups.get(key).items.push(p);
  });
  const plan = [];
  groups.forEach((g) => {
    const boards = packBoards(g.items, boardW, boardH, kerf);
    let usedArea = 0;
    boards.forEach((b) => b.placed.forEach((p) => { usedArea += p.w * p.h; }));
    plan.push({ mat: g.mat, matId: g.matId, t: g.t, boards, count: boards.length, usedArea, totalArea: boards.length * boardW * boardH });
  });
  return plan;
}

export function cutSummary(plan) {
  const boards = plan.reduce((s, g) => s + g.count, 0);
  const used = plan.reduce((s, g) => s + g.usedArea, 0);
  const total = plan.reduce((s, g) => s + g.totalArea, 0);
  const waste = total ? Math.round((1 - used / total) * 1000) / 10 : 0;
  return { boards, waste };
}

export function cutCSV(plan) {
  const L = ['Nr;Nazwa;Material;Grubosc;Szerokosc;Wysokosc;Plyta;X;Y'];
  plan.forEach((g) => {
    g.boards.forEach((b, bi) => {
      b.placed.forEach((p) => {
        L.push([p.nr, p.name, g.mat, g.t, p.w, p.h, bi + 1, p.x, p.y].join(';'));
      });
    });
  });
  return L.join('\n');
}

function dxfRect(x, y, w, h, boardH) {
  const x0 = Math.round(x), x1 = Math.round(x + w);
  const y0 = Math.round(boardH - (y + h)), y1 = Math.round(boardH - y);
  return '0\nLWPOLYLINE\n8\n0\n90\n4\n70\n1\n43\n0\n' +
    '10\n' + x0 + '\n20\n' + y0 + '\n' +
    '10\n' + x1 + '\n20\n' + y0 + '\n' +
    '10\n' + x1 + '\n20\n' + y1 + '\n' +
    '10\n' + x0 + '\n20\n' + y1 + '\n';
}

function dxfText(x, y, str, h) {
  return '0\nTEXT\n8\n0\n10\n' + Math.round(x) + '\n20\n' + Math.round(y) + '\n40\n' + (h || 70) + '\n1\n' + str + '\n';
}

export function cutDXF(plan, boardW, boardH) {
  let out = '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n';
  let xOffset = 0;
  const gap = 300;
  plan.forEach((g) => {
    g.boards.forEach((b, bi) => {
      const ox = xOffset;
      out += dxfRect(ox, 0, boardW, boardH, boardH);
      b.placed.forEach((p) => { out += dxfRect(ox + p.x, p.y, p.w, p.h, boardH); });
      out += dxfText(ox + boardW / 2, boardH + 100, g.mat + ' ' + g.t + 'mm — plyta ' + (bi + 1), 70);
      xOffset += boardW + gap;
    });
  });
  out += '0\nENDSEC\n0\nEOF\n';
  return out;
}

export function renderCut(canvas, plan, boardW, boardH) {
  const ctx = canvas.getContext('2d');
  const scale = 0.28;
  const pad = 20;
  const bw = boardW * scale, bh = boardH * scale;
  const gap = 16, headerH = 24;
  let totalH = pad;
  plan.forEach((g) => { totalH += headerH + gap + g.boards.length * (bh + gap); });
  canvas.width = Math.max(360, bw + pad * 2);
  canvas.height = Math.max(160, totalH + pad);
  ctx.fillStyle = '#1b1c21';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let y = pad;
  plan.forEach((g) => {
    ctx.fillStyle = '#e8e9ec';
    ctx.font = 'bold 13px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(g.mat + ' · ' + g.t + ' mm  —  ' + g.count + ' × ' + boardW + '×' + boardH, pad, y + 14);
    y += headerH + gap;
    g.boards.forEach((b) => {
      ctx.fillStyle = '#fbfaf7';
      ctx.fillRect(pad, y, bw, bh);
      ctx.strokeStyle = '#8891a0';
      ctx.lineWidth = 2;
      ctx.strokeRect(pad, y, bw, bh);
      b.placed.forEach((it) => {
        const px = pad + it.x * scale, py = y + it.y * scale, pw = it.w * scale, ph = it.h * scale;
        ctx.fillStyle = it.grain === 90 ? '#e6d8c0' : '#f1e9d7';
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeStyle = '#a97b3f';
        ctx.lineWidth = 1;
        ctx.strokeRect(px, py, pw, ph);
        if (pw > 30 && ph > 14) {
          ctx.fillStyle = '#3a2f28';
          ctx.textAlign = 'center';
          ctx.font = 'bold 10px system-ui';
          ctx.fillText(it.nr, px + pw / 2, py + ph / 2 - 1);
          if (pw > 60 && ph > 30) { ctx.font = '9px system-ui'; ctx.fillText(it.w + '×' + it.h, px + pw / 2, py + ph / 2 + 10); }
        }
      });
      y += bh + gap;
    });
    y += gap;
  });
}
