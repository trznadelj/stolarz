// S220b: druk Rzutu dla projektu z JEDNYM meblem — zamiast planu pomieszczenia
// generujemy arkusz A4 z rysunkiem 2D mebla (3 widoki + wymiary gabarytowe), biale tlo, ciemny atrament.
import { furnitureDrawingSVG } from './detail-drawing.js';
import { elementDims } from './furniture-detail-model.js';
import { isConnType } from './connectors.js';
import { t } from './i18n.js';

const FURN_TYPES = new Set(['panel', 'door', 'drawer', 'frame', 'leg']);

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Zwraca { members, name, groupId } gdy projekt to dokladnie jeden mebel (jedna grupa albo jeden luzny element meblowy).
// W przeciwnym razie (wiele mebli, urzadzony pokoj, drzwi pokojowe itp.) zwraca null -> druk planu pomieszczenia.
export function singleFurnitureProject(elements, groups) {
  const els = (elements || []).filter((e) => e && !e.light);
  if (!els.length) return null;
  const byGroup = new Map();
  const looseFurn = [];
  const looseOther = [];
  els.forEach((e) => {
    if (e.groupId) {
      if (!byGroup.has(e.groupId)) byGroup.set(e.groupId, []);
      byGroup.get(e.groupId).push(e);
      return;
    }
    if (isConnType(e.type)) return;
    if (FURN_TYPES.has(e.type)) looseFurn.push(e);
    else looseOther.push(e);
  });
  if (byGroup.size === 1 && !looseFurn.length && !looseOther.length) {
    const gid = [...byGroup.keys()][0];
    const members = byGroup.get(gid);
    if (!members.some((e) => FURN_TYPES.has(e.type))) return null;
    const grp = (groups || []).find((g) => g && g.id === gid) || null;
    const fallback = (members.find((e) => e.name) || {}).name || t('fd.furniture');
    return { groupId: gid, members, name: (grp && grp.name) || fallback };
  }
  if (!byGroup.size && looseFurn.length === 1 && !looseOther.length) {
    const el = looseFurn[0];
    // luzne drzwi to zwykle drzwi pokoju, nie mebel
    if (el.type === 'door') return null;
    return { groupId: null, members: [el], name: el.name || t('fd.furniture') };
  }
  return null;
}

// Drawery w szablonach maja transform.z na plaszczyznie frontu (nie w srodku skrzyni) —
// do AABB rysunku przesuwamy skrzynie w tyl, zeby glebokosc mebla nie byla zawyzona.
function drawingMembers(members) {
  return (members || []).map((el) => {
    if (!el || el.type !== 'drawer') return el;
    const tr = el.transform || {};
    const dims = elementDims(el);
    if (!(dims.d > 0)) return el;
    return Object.assign({}, el, { transform: Object.assign({}, tr, { z: (Number(tr.z) || 0) - dims.d / 2 }) });
  });
}

export function buildFurniturePrintSVG(furn) {
  if (!furn || !furn.members || !furn.members.length) return '';
  return furnitureDrawingSVG(drawingMembers(furn.members), { name: furn.name });
}

export function buildFurniturePrintHTML(furn, opts) {
  const o = opts || {};
  const lang = o.lang === 'en' ? 'en' : 'pl';
  const name = String((furn && furn.name) || t('fd.furniture'));
  const svg = buildFurniturePrintSVG(furn);
  const sub = lang === 'en' ? 'Furniture drawing 2D · dimensions in mm' : 'Rysunek mebla 2D · wymiary w mm';
  const printLabel = lang === 'en' ? 'Print' : 'Drukuj';
  return '<!doctype html><html lang="' + lang + '"><head><meta charset="utf-8"><title>' + esc(name) + '</title><style>' +
    '@page{size:A4 landscape;margin:10mm}html,body{margin:0;padding:0}body{font-family:Arial,Helvetica,sans-serif;color:#111;background:#fff}' +
    'h1{font-size:16px;margin:4mm 6mm 0}p.sub{font-size:11px;color:#444;margin:1mm 6mm 2mm}' +
    'svg{display:block;width:auto;height:auto;max-width:100%;max-height:160mm;margin:0 auto;break-inside:avoid;page-break-inside:avoid;background:#fff}' +
    'button{margin:8px 6mm;padding:6px 12px;font-size:13px}@media print{button{display:none}}' +
    '</style></head><body><button onclick="window.print()">🖨 ' + esc(printLabel) + '</button>' +
    '<h1>' + esc(name) + '</h1><p class="sub">' + esc(sub) + '</p>' + svg + '</body></html>';
}
