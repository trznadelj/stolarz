// Presety starych szablonow szafek/szaf -> konfiguracja uniwersalnego modelu (cabinet-model.js).
// Kazdy kind mapuje swoje parametry (te same co dotychczas w props/generateFor) na config generatora
// generateGenericCabinet. Wyjatki (szafa-przesuwna, szafka-pod-skos, szafka-narozna, szafka-przedpokoj,
// garderoba) zostaja na swoich generatorach.
import * as store from './store.js';
import { t as tr } from './i18n.js';
import { newModuleId } from './cabinet-model.js';
import { normalizeConnType } from './connectors.js';
import { normalizeLift } from './aventos.js';
import { GLASS_DOOR_T } from './cabinet-core.js';
import { normalizeFrontStyle, normalizeFrontProfile, normalizeFrontEdge, normalizeFinish } from './front-style.js';

const num = (v, d) => { const x = Number(v); return Number.isFinite(x) ? x : d; };
const mk = (type, extra) => Object.assign({ id: newModuleId(), type, height: 0 }, extra || {});

function bandedModules(entries, yBot, yTop) {
  const list = entries.slice().sort((a, b) => b.center - a.center);
  const mods = [];
  let cursor = yTop;
  for (const e of list) {
    const top = e.center + e.h / 2;
    const bot = e.center - e.h / 2;
    const space = cursor - top;
    if (space > 0.05) mods.push(mk('space', { height: space }));
    mods.push(e.mod);
    cursor = Math.min(cursor, bot);
  }
  const tail = cursor - yBot;
  if (tail > 0.05) mods.push(mk('space', { height: tail }));
  return mods;
}
function shelfModules(centers, yBot, yTop, t) {
  const uniq = [];
  centers.forEach((c) => {
    const cc = Math.max(yBot + t / 2, Math.min(yTop - t / 2, c));
    if (!uniq.some((x) => Math.abs(x - cc) < 0.5)) uniq.push(cc);
  });
  return bandedModules(uniq.map((c) => ({ center: c, h: t, mod: mk('shelf', { height: 0 }) })), yBot, yTop);
}

function kitchenLegH(p) {
  if (p && p.legsOn === false) return 0;
  const raw = Number(p && p.legs);
  const v = Number.isFinite(raw) && raw > 0 ? raw : 100;
  return Math.round(Math.max(80, Math.min(150, v)));
}

// Klasyczny szkielet szafki (stary generateAssemblyPanels): korpus + szuflady z frontami + drzwi + polki.
function classicConfig(kind, p, opts) {
  opts = opts || {};
  const w = num(p.width, opts.defW != null ? opts.defW : 600);
  const h = num(p.height, opts.defH != null ? opts.defH : 720);
  const d = num(p.depth, opts.defD != null ? opts.defD : 400);
  const t = num(p.thickness, 18);
  // S295: p.kitchenLegs — szablon 'szafka' uzyty w ciagu kuchennym (slupek/wysoka) stoi na takich samych
  // regulowanych nozkach jak szafki dolne, a nie na nozkach plytowych.
  const useKitchenLegs = !!opts.kitchenLegs || !!(p && p.kitchenLegs);
  const legH = useKitchenLegs ? kitchenLegH(p) : (opts.panelLegs ? Math.round(Number(p.legs) || 0) : 0);
  const H = h + legH;
  const topOverlap = (p.topOverlap === 'top' || p.topOverlap === 'sides') ? p.topOverlap : (opts.topOverlap || 'sides');
  const noTop = p.noTop != null ? !!p.noTop : !!opts.noTop;
  const shelfCountRaw = p.shelfCount != null ? Number(p.shelfCount) : (opts.shelfDefault != null ? opts.shelfDefault : 0);
  const shelfCount = Math.max(0, Math.round((opts.forceShelfFallback && !p.shelfCount) ? opts.forceShelfFallback : shelfCountRaw) || 0);
  // S158: podnosnik Aventos (tylko szafka-wiszaca) = jeden front uchylny (HF: dwa fronty), bez szuflad.
  const lift = opts.lift ? normalizeLift(p.lift) : '';
  const drawerCount = lift ? 0 : Math.max(0, Math.round(Number(p.drawers) || 0));
  const doorCount = lift ? 1 : (opts.forceDoors != null ? opts.forceDoors : Math.max(0, Math.min(2, Math.round(Number(p.doors != null ? p.doors : (opts.doorsDefault || 0)) || 0))));
  const mix = drawerCount > 0 && doorCount > 0;
  const drawersBottom = !!p.drawersBottom && mix;
  // S276: fronty szuflad nakladane (external) albo wpuszczone w korpus (inset, lico z czolem - jak drzwi S271)
  const drawerMount = (p.drawerMount === 'inset' || p.drawerMount === 'internal') ? 'inset' : (p.drawerMount === 'external' ? 'external' : (opts.drawerMount || 'external'));

  let drawerZone, doorZone, drawerZoneY0, drawerZoneY1, doorZoneRect = null;
  if (mix) {
    const dzH = Number(p.drawerZoneH) > 0 ? Number(p.drawerZoneH) : (drawerCount * 250 + (drawerCount + 1) * 3 + 24);
    drawerZone = drawersBottom ? Math.min(h * 0.5, dzH) : h * 0.4;
    doorZone = h - drawerZone;
    if (drawersBottom) { drawerZoneY0 = legH; drawerZoneY1 = legH + drawerZone; }
    else { drawerZoneY0 = legH + h - drawerZone; drawerZoneY1 = legH + h - (noTop ? 0 : t); }
    const dzBot = drawersBottom ? legH + drawerZone : legH;
    const dzTop = drawersBottom ? legH + h : legH + doorZone;
    doorZoneRect = { y0: dzBot + 3, y1: dzTop - 3 };
  } else {
    drawerZone = topOverlap === 'top' ? h - t : h;
    doorZone = h;
    drawerZoneY0 = legH;
    drawerZoneY1 = legH + drawerZone;
  }
  // S276 wpuszczone: dolna krawedz frontu 3 mm nad dnem korpusu (dno to plyta 18 mm, yBot = legH + t)
  if (drawerMount === 'inset') {
    drawerZoneY0 = Math.min(drawerZoneY1 - 24, drawerZoneY0 + t);
    drawerZoneY1 = Math.max(drawerZoneY0 + 24, drawerZoneY1);
  }
  const yBot = legH + t;
  const yTop = H - t;
  const centers = [];
  if (shelfCount > 0) {
    const usable = mix ? doorZone : h;
    const bottomOff = mix ? (drawersBottom ? drawerZone : 0) : 0;
    for (let i = 0; i < shelfCount; i++) {
      if (opts.shelfInner) centers.push(legH + t + ((i + 1) * (h - 2 * t)) / (shelfCount + 1));
      else centers.push(legH + bottomOff + t + ((i + 1) * (usable - 2 * t)) / (shelfCount + 1));
    }
  }
  if (mix) centers.push(drawersBottom ? legH + drawerZone + t / 2 : legH + doorZone - t / 2);
  let modules = shelfModules(centers, yBot, yTop, t);
  if (drawerCount > 0) {
    modules = modules.concat([mk('drawer', { count: drawerCount, height: 0, zone: { y0: drawerZoneY0, y1: drawerZoneY1 } })]);
  }
  let hangers = null;
  if (opts.rod) {
    if (p.hangingRail !== false) {
      const railY = H - t - 70;
      const rmods = bandedModules([{ center: railY, h: 60, mod: mk('rod', { height: 60, width: Math.max(60, w - 2 * t - 60) }) }], yBot, yTop);
      modules = modules.filter((m) => m.type !== 'space').concat(rmods);
      // odtworz uklad: najpierw polki, potem drazek (bandedModules wstawia przerwy miedzy)
      const entries = [];
      centers.forEach((c) => entries.push({ center: Math.max(yBot + t / 2, Math.min(yTop - t / 2, c)), h: t, mod: mk('shelf', { height: 0 }) }));
      entries.push({ center: railY, h: 60, mod: mk('rod', { height: 60, width: Math.max(60, w - 2 * t - 60) }) });
      modules = bandedModules(entries, yBot, yTop);
      hangers = num(p.hangers, 6);
    } else {
      hangers = 0;
    }
  }
  const cfg = {
    type: 'skrzydlowa',
    width: w, height: H, depth: d, thickness: t,
    materialId: p.materialId || null,
    // S237: szklany front szafki wiszącej (wall-glass) — szyba 5 mm + zawiasy szklane; styl/frez ignorowane.
    doorMaterialId: p.glassFront ? 'm-glass4' : (p.doorMaterialId || opts.doorMaterialId || null),
    // S317: gładki blat (np. szafka RTV z grafitowym blatem na wenge) — materiał tylko wierzchniej płyty.
    topMaterialId: p.topMaterialId || opts.topMaterialId || null,
    frontStyle: normalizeFrontStyle(p.frontStyle),
    frontProfile: normalizeFrontProfile(p.frontProfile),
    frontEdge: normalizeFrontEdge(p.frontEdge), // S620
    finish: normalizeFinish(p.finish),
    topOverlap, noTop,
    doorMount: p.doorMount === 'internal' ? 'internal' : 'external',
    doorOpenDir: p.doorOpenDir === 'right' ? 'right' : 'left',
    connections: opts.connections !== false,
    connectionTop: normalizeConnType(p.connectionTop),
    connectionBottom: normalizeConnType(p.connectionBottom),
    topRails: noTop && opts.topRails !== false, // S582/S592 (K-10): listwy gornej (trawersy 80 mm pod blatem) takze w szafkach z szufladami
    runner: p.runner || opts.runner || null,
    drawerThickness: Number(p.drawerThickness) || 16,
    drawerConnector: p.drawerConnector === 'eccentric' ? 'eccentric' : 'confirmat',
    drawerMount,
    hangers,
    railStyle: opts.rod ? 'panel' : 'appliance',
    railInset: opts.rod ? 60 : 30,
    plinth: legH > 0 ? { enabled: true, height: legH, type: useKitchenLegs ? 'legs' : 'panelLegs' } : { enabled: false, height: 0, type: 'board' },
    back: { type: p.backType === 'board' ? 'board' : 'mdf', mount: p.backMount === 'groove' ? 'groove' : 'rear' },
    sections: [{ width: Math.max(60, w - 2 * t), modules }],
    doors: {
      perSection: [{ count: doorCount, rows: 1, splitH: 0, ...(doorZoneRect ? { zone: doorZoneRect } : {}) }],
      overlay: true, gap: 4, mirror: !!opts.mirror, drawerGap: 3
    }
  };
  if (lift) {
    cfg.lift = lift;
    if (lift === 'hf') {
      // HF (uchylno-skladany): dolny front wiekszy (~62% wysokosci) + gorny mniejszy (~38%), oba uchylne.
      const y0 = legH + 3;
      const y1 = H - 3;
      const mid = Math.round(y0 + (y1 - y0) * 0.62);
      if (mid - 2 > y0 + 40 && y1 > mid + 2 + 40) {
        cfg.doors.perSection[0] = {
          count: 1, rows: 1, splitH: 0,
          zones: [
            { count: 1, y0: y0, y1: mid - 2, name: tr('n.liftFlapLower') },
            { count: 1, y0: mid + 2, y1: y1, name: tr('n.liftFlapUpper') }
          ]
        };
      }
    }
  }
  return cfg;
}

// S566 (K-02): wspólny układ szafki pod piekarnik (3D/2D/BOM): piekarnik 595 mm na półce nośnej, nad szufladą;
// bez kolizji i bez listwy nad piekarnikiem (mieści się w 720 mm).
export function podPiekarnikLayout(p) {
  const h = num(p && p.height, 720), t = num(p && p.thickness, 18);
  const legH = kitchenLegH(p || {});
  const ovenH = 595, gap = 3, topGap = 3;
  const ovenTop = legH + h - topGap;
  const ovenBottom = ovenTop - ovenH;
  const shelfY1 = ovenBottom;
  const shelfY0 = shelfY1 - t;
  const req = num(p && p.drawerHeight, 115);
  const drawerMax = Math.max(0, shelfY0 - gap - (legH + gap));
  const drawerH = Math.max(0, Math.min(req > 0 ? req : 115, drawerMax));
  return { legH, h, t, ovenH, gap, drawerH, drawerY0: legH + gap, drawerY1: legH + gap + drawerH, shelfY0, shelfY1, ovenBottom, ovenTop, railH: Math.max(0, legH + h - ovenTop - topGap) };
}

function buildPodPiekarnik(p) {
  const w = num(p.width, 600), h = num(p.height, 720), d = num(p.depth, 560), t = num(p.thickness, 18);
  const legH = kitchenLegH(p);
  const H = h + legH;
  const podL = podPiekarnikLayout(p);
  const drH = Math.max(0, podL.drawerH);
  const modules = [mk('drawer', {
    count: 1, height: 0, zone: { y0: podL.legH, y1: podL.legH + drH + 6 },
    depth: 350, runnerLength: 350, runner: p.runner || 'lm-rolkowa',
    boardThickness: 16, bottomThickness: 16, connector: 'confirmat', name: tr('n.drawer')
  })];
  return {
    type: 'skrzydlowa', width: w, height: H, depth: d, thickness: t,
    materialId: p.materialId || null,
    topOverlap: p.topOverlap === 'top' ? 'top' : 'sides',
    noTop: p.noTop != null ? !!p.noTop : true,
    doorMount: p.doorMount === 'internal' ? 'internal' : 'external',
    doorOpenDir: p.doorOpenDir === 'right' ? 'right' : 'left',
    connections: true,
    topRails: true, // S582 (K-10): listwy gornej w szafce pod piekarnik (noTop)
    plinth: legH > 0 ? { enabled: true, height: legH, type: 'legs' } : { enabled: false, height: 0, type: 'board' },
    back: { type: p.backType === 'board' ? 'board' : 'mdf', mount: p.backMount === 'groove' ? 'groove' : 'rear' },
    sections: [{ width: Math.max(60, w - 2 * t), modules }],
    doors: { perSection: [{ count: 0, rows: 1, splitH: 0 }], overlay: true, gap: 4, drawerGap: 3 }
  };
}

// S566 (K-02): półka nośna pod piekarnikiem (między szufladą a AGD) — panel wewnątrz korpusu.
function postPodPiekarnik(p, els) {
  const w = num(p.width, 600), d = num(p.depth, 560), t = num(p.thickness, 18);
  const matId = p.materialId || (store.state.materials[0] && store.state.materials[0].id) || null;
  const L = podPiekarnikLayout(p);
  els.push({
    id: store.newId(), type: 'panel', name: tr('n.shelf') + ' (AGD)', width: w - 2 * t, height: d - 2 * t, thickness: t,
    materialId: matId, grain: 0, edgeBanding: { top: true, bottom: true, left: false, right: false },
    ovenShelf: true,
    transform: { x: 0, y: (L.shelfY0 + L.shelfY1) / 2, z: 0, rx: -Math.PI / 2, ry: 0, rz: 0 }
  });
  // S582 (K-14): otwor wentylacyjny w plecach szafki pod piekarnik (wlot powietrza pod AGD).
  const backP = els.find((e) => e && e.type === 'panel' && /^(tył|plecy|back)/i.test(String(e.name || '').trim()));
  if (backP && backP.width >= 200 && backP.height >= 300) backP.cutouts = [{ type: 'vent', w: Math.min(500, Math.round(backP.width - 80)), d: 80, r: 5, x: Math.round(backP.width / 2), front: 40 }];
  return els;
}

function buildCargo(kind, p) {
  const w = num(p.width, 300), h = num(p.height, 720), d = num(p.depth, 560), t = num(p.thickness, 18);
  const tall = h >= 1400;
  const maxima = p.cargoMaxima === true || p.maxima === true; // S157: Belmeb Maxima - 2 kosze, 2 poziomy
  const legH = (kind === 'szafka-cargo' || kind === 'szafka-cargo-wysoka') ? kitchenLegH(p) : 0; // S582 (K-08): wysokie cargo na nozkach/cokole
  const H = h + legH;
  const innerH = h - 2 * t;
  const n = Math.max(1, Math.round(Number(p.shelfCount) || (maxima ? 2 : (tall ? 5 : 3))));
  const bh = tall ? (maxima ? 200 : 160) : (maxima ? 176 : 120);
  const bandH = Math.max(160, innerH - 90);
  const modules = [
    mk('space', { height: 45 }),
    mk('cargo', { count: n, height: bandH, basketH: bh, spread: true, insetX: 26, cargoMaxima: maxima }),
    mk('space', { height: 45 })
  ];
  return {
    type: 'skrzydlowa', width: w, height: H, depth: d, thickness: t,
    materialId: p.materialId || null,
    topOverlap: p.topOverlap === 'top' ? 'top' : 'sides',
    noTop: !tall,
    doorMount: p.doorMount === 'internal' ? 'internal' : 'external',
    doorOpenDir: p.doorOpenDir === 'right' ? 'right' : 'left',
    connections: true,
    plinth: legH > 0 ? { enabled: true, height: legH, type: 'legs' } : { enabled: false, height: 0, type: 'board' },
    back: { type: p.backType === 'board' ? 'board' : 'mdf', mount: p.backMount === 'groove' ? 'groove' : 'rear' },
    sections: [{ width: Math.max(60, w - 2 * t), modules }],
    doors: {
      perSection: [{ count: 1, pullout: true, name: tr('n.cargoFront'), rows: 1, splitH: 0 }],
      overlay: true, gap: 4, drawerGap: 3
    }
  };
}

function buildKosz(p) {
  const w = num(p.width, 450), h = num(p.height, 720), d = num(p.depth, 560), t = num(p.thickness, 18);
  const legH = kitchenLegH(p);
  const H = h + legH;
  return {
    type: 'skrzydlowa', width: w, height: H, depth: d, thickness: t,
    materialId: p.materialId || null,
    topOverlap: p.topOverlap === 'top' ? 'top' : 'sides',
    noTop: p.noTop != null ? !!p.noTop : true,
    doorMount: p.doorMount === 'internal' ? 'internal' : 'external',
    doorOpenDir: p.doorOpenDir === 'right' ? 'right' : 'left',
    connectionTop: normalizeConnType(p.connectionTop),
    connectionBottom: normalizeConnType(p.connectionBottom),
    connections: true,
    plinth: legH > 0 ? { enabled: true, height: legH, type: 'legs' } : { enabled: false, height: 0, type: 'board' },
    back: { type: p.backType === 'board' ? 'board' : 'mdf', mount: p.backMount === 'groove' ? 'groove' : 'rear' },
    sections: [{ width: Math.max(60, w - 2 * t), modules: [] }],
    doors: {
      perSection: [{ count: 1, pullout: true, name: tr('n.wasteFront'), rows: 1, splitH: 0 }],
      overlay: true, gap: 4, drawerGap: 3
    }
  };
}

// S157: konfiguracja koszy na odpady: '2x30' (standard 2x30 l), '2x15' / '3x15' (segregacja).
export function normalizeWasteConfig(v) {
  return (v === '2x15' || v === '3x15') ? v : '2x30';
}

function postKosz(p, els) {
  const w = num(p.width, 450), h = num(p.height, 720), d = num(p.depth, 560), t = num(p.thickness, 18);
  const legH = kitchenLegH(p);
  const innerW = w - 2 * t, innerD = d - 2 * t;
  const matId = p.materialId || (store.state.materials[0] && store.state.materials[0].id) || null;
  const cfg = normalizeWasteConfig(p.wasteConfig);
  const count = cfg === '3x15' ? 3 : 2;
  const gap = cfg === '3x15' ? 8 : 16;
  const binW = Math.max(80, count === 3 ? (innerW - gap * (count + 1)) / count : (innerW - 34) / 2);
  const binH = cfg === '2x30' ? Math.min(340, Math.max(200, h - 2 * t - 120)) : Math.min(280, Math.max(180, h - 2 * t - 200));
  const binD = Math.min(420, Math.max(200, innerD - 60));
  const by = legH + t + 35;
  const bz = d / 2 - t - 20 - binD / 2;
  const totalW = count * binW + (count - 1) * gap;
  const colors = cfg === '2x15' ? [0xd9a441, 0x3f8f5a] : (cfg === '3x15' ? [0xd9a441, 0x3f8f5a, 0x3b82c4] : []);
  for (let i = 0; i < count; i++) {
    const el = {
      id: store.newId(), type: 'appliance', appliance: 'waste-bin',
      name: (cfg === '2x30' ? tr('n.wasteBin') : tr('n.wasteBin15')) + ' ' + (i + 1),
      width: binW, height: binH, depth: binD, materialId: matId, grain: 0, wasteConfig: cfg, binSlot: i + 1,
      transform: { x: -totalW / 2 + binW / 2 + i * (binW + gap), y: by, z: bz, rx: 0, ry: 0, rz: 0 }
    };
    if (colors[i] != null) el.binColor = colors[i];
    els.push(el);
  }
  return els;
}

function buildObudowa(p) {
  const w = num(p.width, 600), h = num(p.height, 2100), d = num(p.depth, 560), t = num(p.thickness, 18);
  const nicheB = Math.max(0, Math.min(300, num(p.nicheBottom, 100)));
  const nicheH = Math.max(1000, Math.min(h - 2 * t - nicheB - 80, num(p.nicheHeight, 1780)));
  const topZone = h - nicheB - nicheH;
  // S566 (K-03): półki poza niszą (pod 100 i nad 1880) — światło niszy = pełne 1780 mm (lodówka 1770 wchodzi).
  const shelfCenters = [];
  if (nicheB >= t) shelfCenters.push(nicheB - t / 2);
  if (nicheB + nicheH + t <= h - t) shelfCenters.push(nicheB + nicheH + t / 2);
  const yBot = t, yTop = h - t;
  const modules = shelfModules(shelfCenters, yBot, yTop, t);
  const zones = [];
  if (nicheB >= 60) zones.push({ count: 1, y0: 3, y1: nicheB - 3, name: tr('n.door') + ' (d\u00f3\u0142)' });
  if (topZone >= 60) zones.push({ count: 1, y0: h - topZone + 3, y1: h - 3, name: tr('n.door') + ' (g\u00f3ra)' });
  return {
    type: 'skrzydlowa', width: w, height: h, depth: d, thickness: t,
    materialId: p.materialId || null,
    topOverlap: p.topOverlap === 'top' ? 'top' : 'sides', noTop: false,
    doorMount: p.doorMount === 'internal' ? 'internal' : 'external',
    // S295: strona zawiasów obudowy lodówki (front nad lodówką) — z parametru hingeSide (jak skrzydła lodówki)
    doorOpenDir: (p.hingeSide === 'left' || p.hingeSide === 'right') ? p.hingeSide : (p.doorOpenDir === 'right' ? 'right' : 'left'),
    connections: true,
    plinth: { enabled: false, height: 0, type: 'board' },
    back: { type: p.backType === 'board' ? 'board' : 'mdf', mount: p.backMount === 'groove' ? 'groove' : 'rear' },
    sections: [{ width: Math.max(60, w - 2 * t), modules }],
    doors: { perSection: [{ count: 0, zones, rows: 1, splitH: 0 }], overlay: true, gap: 4, drawerGap: 3 }
  };
}

// S295: dolny pas obudowy lodówki to kratka wentylacyjna (wlot powietrza pod lodówkę do zabudowy),
// a nie skrzydło z uchwytem — obudowa czyta się wtedy jak lodówka, nie zwykła szafka.
function postObudowa(p, els) {
  // S582 (K-14): wentylacja niszy lodowki do zabudowy — wlot (dol) i wylot (gora) w plecach.
  const backF = els.find((e) => e && e.type === 'panel' && /^(tył|plecy|back)/i.test(String(e.name || '').trim()));
  if (backF && backF.width >= 200 && backF.height >= 500) {
    const vw = Math.min(500, Math.round(backF.width - 80));
    backF.cutouts = [
      { type: 'vent', w: vw, d: 80, r: 5, x: Math.round(backF.width / 2), front: 40 },
      { type: 'vent', w: vw, d: 80, r: 5, x: Math.round(backF.width / 2), front: Math.round(backF.height - 120) }
    ];
  }
  const lowerName = tr('n.door') + ' (dół)';
  const i = (els || []).findIndex((e) => e && e.type === 'door' && e.name === lowerName);
  if (i < 0) return els;
  const dr = els[i];
  els[i] = {
    id: store.newId(), type: 'appliance', appliance: 'fridge-vent', name: tr('n.fridgeVent'), noCollide: true,
    width: dr.width, height: dr.height, depth: dr.thickness || 18, materialId: dr.materialId, grain: dr.grain || 0,
    transform: { x: dr.transform.x, y: dr.transform.y, z: dr.transform.z, rx: 0, ry: 0, rz: 0 }
  };
  return els;
}

// S206: okap podszafkowy - górna krawędź dokładnie przy dnie szafki nad okapem (transform.y = dół elementu).
export const HOOD_BUILT_H = 62;
export const HOOD_FLUSH_GAP = 0;

function postOkap(p, els) {
  if (p.hood === false) return els;
  const w = Math.max(300, num(p.width, 600)), d = Math.max(150, num(p.depth, 300));
  const matId = p.materialId || (store.state.materials[0] && store.state.materials[0].id) || null;
  const hh = HOOD_BUILT_H, hw = Math.max(360, w - 40), hd = Math.max(220, d - 30); // S199/S206: smukły okap podszafkowy ~62 mm
  // S610: okap do zabudowy — wpuszczany pod szafkę (front szafki zasłania korpus, widać tylko spód z pochłaniaczem/filtrem).
  // Usunięty widoczny komin „tunel" (S432: appliance 'hood' przed frontami) — kanał jest ukryty w szafce.
  els.push({ id: store.newId(), type: 'appliance', appliance: 'hoodbuilt', name: tr('n.hoodBuilt'), width: hw, height: hh, depth: hd, materialId: matId, grain: 0, kitchenRun: true, transform: { x: 0, y: -(hh + HOOD_FLUSH_GAP), z: 0, rx: 0, ry: 0, rz: 0 } });
  return els;
}

function postWitryna(p, els) {
  // S229: szyby 5 mm + zawiasy szklane zaciskowe (bez miseczki Ø35), bez okleiny i wierceń w szkle.
  els.forEach((e) => {
    if (e.type === 'door') {
      e.materialId = 'm-glass4';
      e.thickness = GLASS_DOOR_T;
      e.hingeType = 'glass';
      e.hingeModel = 'glass';
      // S255b: witryna ma uchwyty na szklanych skrzydłach (w drillingu szkło nadal bez otworów)
      e.handle = true;
      e.glassFront = true;
      e.edgeBanding = { top: false, bottom: false, left: false, right: false };
    }
  });
  return els;
}

function postZlew(p, els) {
  const w = num(p.width, 800), h = num(p.height, 720), d = num(p.depth, 560), t = num(p.thickness, 18);
  const legH = kitchenLegH(p);
  const matId = p.materialId || (store.state.materials[0] && store.state.materials[0].id) || null;
  const innerW = w - 2 * t;
  // S582 (K-09): wzmocnienie pod blatem przy wycieciu zlewu — 2 listwy gornej (przod/tyl) + wyciecie na rury w plecach.
  const backP = els.find((e) => e && e.type === 'panel' && /^(tył|plecy|back)/i.test(String(e.name || '').trim()));
  if (backP && backP.width >= 160 && backP.height >= 260) {
    backP.cutouts = [{ type: 'pipe', w: 100, d: 100, r: 10, x: Math.round(backP.width / 2), front: 40 }];
  }
  if (p.pipes) {
    els.push({
      id: store.newId(), type: 'appliance', appliance: 'sink-pipes', name: tr('n.sinkPipes'),
      width: w, height: Math.max(200, h - 2 * t), depth: d, materialId: matId, grain: 0,
      noCollide: true, kitchenRun: true, transform: { x: 0, y: legH, z: 0, rx: 0, ry: 0, rz: 0 }
    });
  }
  if (p.drainer) {
    // S157: ociekacz GTV Basic w szafce pod zlewem (taca + pręty w appliances.js).
    const dw = Math.max(200, Math.min(500, w - 2 * t - 40));
    const dd = Math.max(160, Math.min(380, d - 2 * t - 80));
    const dh = Math.max(120, Math.min(200, h - 2 * t - 120));
    const dz = d / 2 - t - 40 - dd / 2;
    els.push({
      id: store.newId(), type: 'appliance', appliance: 'dish-drainer', name: tr('n.dishDrainer'),
      width: dw, height: dh, depth: dd, materialId: matId, grain: 0, noCollide: true,
      transform: { x: 0, y: legH + t + 8, z: dz, rx: 0, ry: 0, rz: 0 }
    });
  }
  return els;
}

const PRESETS = {
  'szafka': { build: (p) => classicConfig('szafka', p, { panelLegs: true, topOverlap: 'top', defW: 600, defH: 720, defD: 300, doorsDefault: 1, shelfDefault: 1 }) },
  'szafka-kuchenna': { build: (p) => classicConfig('szafka-kuchenna', p, { kitchenLegs: true, topOverlap: 'sides', noTop: true, defW: 600, defH: 720, defD: 560, doorsDefault: 2, shelfDefault: 1 }) },
  // S566 (K-01): noTop + sides → boki pełne 720 mm (bez 18 mm pustki pod blatem).
  'szafka-pod-zlew': { build: (p) => classicConfig('szafka-pod-zlew', p, { kitchenLegs: true, topOverlap: 'sides', noTop: true, defW: 800, defH: 720, defD: 560, doorsDefault: 2 }), post: postZlew },
  'szuflady-kuchnia': { build: (p) => classicConfig('szuflady-kuchnia', p, { kitchenLegs: true, topOverlap: 'sides', noTop: true, defW: 600, defH: 720, defD: 560 }) },
  'szafka-wiszaca': { build: (p) => classicConfig('szafka-wiszaca', p, { topOverlap: 'top', defW: 600, defH: 700, defD: 332, doorsDefault: 2, shelfDefault: 1, lift: true }) },
  // S629: witryna szklana (szafka górna ze szklanymi drzwiami) — preset szafki wiszącej z szybą m-glass4.
  'szafka-wiszaca-szklana': { build: (p) => classicConfig('szafka-wiszaca', Object.assign({}, p, { doorMaterialId: p.doorMaterialId || 'm-glass4' }), { topOverlap: 'top', defW: 600, defH: 700, defD: 330, doorsDefault: 2, shelfDefault: 2 }) },
  'komoda': { build: (p) => classicConfig('komoda', p, { panelLegs: true, topOverlap: 'sides', defW: 1000, defH: 800, defD: 420 }) },
  'komoda-d': { build: (p) => classicConfig('komoda-d', p, { panelLegs: true, topOverlap: 'sides', defW: 1000, defH: 800, defD: 420, doorsDefault: 2, shelfDefault: 2 }) },
  'komoda-mix': { build: (p) => classicConfig('komoda-mix', p, { panelLegs: true, topOverlap: 'sides', defW: 1200, defH: 850, defD: 420, doorsDefault: 2, shelfDefault: 1 }) },
  'nocna': { build: (p) => classicConfig('nocna', p, { panelLegs: true, topOverlap: 'top', defW: 450, defH: 500, defD: 400, drawerMount: 'inset' }) },
  'rtv': { build: (p) => classicConfig('rtv', p, { panelLegs: true, topOverlap: 'sides', defW: 1600, defH: 450, defD: 400, doorsDefault: 2, shelfDefault: 1 }) },
  'slupek': { build: (p) => classicConfig('slupek', p, { topOverlap: 'top', defW: 500, defH: 1600, defD: 420 }) },
  'regal': { build: (p) => classicConfig('regal', p, { topOverlap: 'sides', defW: 800, defH: 1800, defD: 300, shelfDefault: 3 }) },
  'szafa': { build: (p) => classicConfig('szafa', p, { topOverlap: 'sides', defW: 1200, defH: 2000, defD: 600, doorsDefault: 2, shelfDefault: 1, rod: true }) },
  'szafka-lustro': { build: (p) => classicConfig('szafka-lustro', p, { topOverlap: 'sides', defW: 700, defH: 700, defD: 170, doorsDefault: 2, shelfDefault: 1, shelfInner: true, mirror: true, doorMaterialId: 'm-mirror' }) },
  'witryna': { build: (p) => classicConfig('witryna', p, { topOverlap: 'sides', defW: 800, defH: 1800, defD: 400, forceDoors: 2, shelfInner: true, forceShelfFallback: 4, doorMaterialId: 'm-glass4' }), post: postWitryna },
  'szafka-pod-okap': {
    build: (p) => {
      const q = Object.assign({}, p, {
        width: Math.max(300, num(p.width, 600)),
        height: Math.max(200, num(p.height, 360)),
        depth: Math.max(150, num(p.depth, 300)),
        thickness: num(p.thickness, 18)
      });
      // S193: hoodFull ignorowane — szafka pod okap ma jeden rząd frontów jak zwykła szafka wisząca.
      return classicConfig('szafka-pod-okap', q, { topOverlap: 'top', defW: 600, defH: 360, defD: 300, doorsDefault: 2, shelfInner: true });
    },
    post: postOkap
  },
  'szafka-cargo': { build: (p) => buildCargo('szafka-cargo', p) },
  'szafka-cargo-wysoka': { build: (p) => buildCargo('szafka-cargo-wysoka', p) },
  'szafka-pod-piekarnik': { build: buildPodPiekarnik, post: postPodPiekarnik },
  'szafka-kosz': { build: buildKosz, post: postKosz },
  'obudowa-lodowki': { build: buildObudowa, post: postObudowa }
};

export const GENERIC_PRESET_KINDS = Object.keys(PRESETS);

export function getCabinetPreset(kind) { return PRESETS[kind] || null; }
