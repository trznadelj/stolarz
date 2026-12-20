// Presety starych szablonow szafek/szaf -> konfiguracja uniwersalnego modelu (cabinet-model.js).
// Kazdy kind mapuje swoje parametry (te same co dotychczas w props/generateFor) na config generatora
// generateGenericCabinet. Wyjatki (szafa-przesuwna, szafka-pod-skos, szafka-narozna, szafka-przedpokoj,
// garderoba) zostaja na swoich generatorach.
import * as store from './store.js';
import { t as tr } from './i18n.js';
import { newModuleId } from './cabinet-model.js';
import { normalizeConnType } from './connectors.js';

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
  const legH = opts.kitchenLegs ? kitchenLegH(p) : (opts.panelLegs ? Math.round(Number(p.legs) || 0) : 0);
  const H = h + legH;
  const topOverlap = (p.topOverlap === 'top' || p.topOverlap === 'sides') ? p.topOverlap : (opts.topOverlap || 'sides');
  const noTop = p.noTop != null ? !!p.noTop : !!opts.noTop;
  const shelfCountRaw = p.shelfCount != null ? Number(p.shelfCount) : (opts.shelfDefault != null ? opts.shelfDefault : 0);
  const shelfCount = Math.max(0, Math.round((opts.forceShelfFallback && !p.shelfCount) ? opts.forceShelfFallback : shelfCountRaw) || 0);
  const drawerCount = Math.max(0, Math.round(Number(p.drawers) || 0));
  const doorCount = opts.forceDoors != null ? opts.forceDoors : Math.max(0, Math.min(2, Math.round(Number(p.doors != null ? p.doors : (opts.doorsDefault || 0)) || 0)));
  const mix = drawerCount > 0 && doorCount > 0;
  const drawersBottom = !!p.drawersBottom && mix;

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
  const yBot = legH + t;
  const yTop = H - t;
  const centers = [];
  if (shelfCount > 0) {
    const usable = mix ? doorZone : h;
    const bottomOff = mix ? (drawersBottom ? drawerZone : 0) : 0;
    for (let i = 0; i < shelfCount; i++) {
      if (opts.shelfInner) centers.push(legH + t + ((i + 1) * (h - 2 * t)) / (shelfCount + 1));
      else centers.push(legH + bottomOff + t + ((i + 1) * usable) / (shelfCount + 1));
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
  return {
    type: 'skrzydlowa',
    width: w, height: H, depth: d, thickness: t,
    materialId: p.materialId || null,
    doorMaterialId: opts.doorMaterialId || null,
    topOverlap, noTop,
    doorMount: p.doorMount === 'internal' ? 'internal' : 'external',
    doorOpenDir: p.doorOpenDir === 'right' ? 'right' : 'left',
    connections: opts.connections !== false,
    connectionTop: normalizeConnType(p.connectionTop),
    connectionBottom: normalizeConnType(p.connectionBottom),
    runner: p.runner || opts.runner || null,
    drawerThickness: Number(p.drawerThickness) || 16,
    drawerConnector: p.drawerConnector === 'eccentric' ? 'eccentric' : 'confirmat',
    hangers,
    railStyle: opts.rod ? 'panel' : 'appliance',
    railInset: opts.rod ? 60 : 30,
    plinth: legH > 0 ? { enabled: true, height: legH, type: opts.kitchenLegs ? 'legs' : 'panelLegs' } : { enabled: false, height: 0, type: 'board' },
    back: { type: p.backType === 'mdf' ? 'mdf' : 'board', mount: p.backMount === 'groove' ? 'groove' : 'rear' },
    sections: [{ width: Math.max(60, w - 2 * t), modules }],
    doors: {
      perSection: [{ count: doorCount, rows: 1, splitH: 0, ...(doorZoneRect ? { zone: doorZoneRect } : {}) }],
      overlay: true, gap: 4, mirror: !!opts.mirror, drawerGap: 3
    }
  };
}

function buildPodPiekarnik(p) {
  const w = num(p.width, 600), h = num(p.height, 720), d = num(p.depth, 560), t = num(p.thickness, 18);
  const legH = kitchenLegH(p);
  const H = h + legH;
  const drH = Math.max(60, num(p.drawerHeight, 115));
  const modules = [mk('drawer', {
    count: 1, height: 0, zone: { y0: legH, y1: legH + 3 + drH + 3 },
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
    connections: false,
    plinth: legH > 0 ? { enabled: true, height: legH, type: 'legs' } : { enabled: false, height: 0, type: 'board' },
    back: { type: p.backType === 'mdf' ? 'mdf' : 'board', mount: p.backMount === 'groove' ? 'groove' : 'rear' },
    sections: [{ width: Math.max(60, w - 2 * t), modules }],
    doors: { perSection: [{ count: 0, rows: 1, splitH: 0 }], overlay: true, gap: 4, drawerGap: 3 }
  };
}

function buildCargo(kind, p) {
  const w = num(p.width, 300), h = num(p.height, 720), d = num(p.depth, 560), t = num(p.thickness, 18);
  const tall = h >= 1400;
  const legH = kind === 'szafka-cargo' ? kitchenLegH(p) : 0;
  const H = h + legH;
  const innerH = h - 2 * t;
  const n = Math.max(1, Math.round(Number(p.shelfCount) || (tall ? 5 : 3)));
  const bh = tall ? 160 : 120;
  const bandH = Math.max(160, innerH - 90);
  const modules = [
    mk('space', { height: 45 }),
    mk('cargo', { count: n, height: bandH, basketH: bh, spread: true, insetX: 26 }),
    mk('space', { height: 45 })
  ];
  return {
    type: 'skrzydlowa', width: w, height: H, depth: d, thickness: t,
    materialId: p.materialId || null,
    topOverlap: p.topOverlap === 'top' ? 'top' : 'sides',
    noTop: !tall,
    doorMount: p.doorMount === 'internal' ? 'internal' : 'external',
    doorOpenDir: p.doorOpenDir === 'right' ? 'right' : 'left',
    connections: false,
    plinth: legH > 0 ? { enabled: true, height: legH, type: 'legs' } : { enabled: false, height: 0, type: 'board' },
    back: { type: p.backType === 'mdf' ? 'mdf' : 'board', mount: p.backMount === 'groove' ? 'groove' : 'rear' },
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
    back: { type: p.backType === 'mdf' ? 'mdf' : 'board', mount: p.backMount === 'groove' ? 'groove' : 'rear' },
    sections: [{ width: Math.max(60, w - 2 * t), modules: [] }],
    doors: {
      perSection: [{ count: 1, pullout: true, name: tr('n.wasteFront'), rows: 1, splitH: 0 }],
      overlay: true, gap: 4, drawerGap: 3
    }
  };
}

function postKosz(p, els) {
  const w = num(p.width, 450), h = num(p.height, 720), d = num(p.depth, 560), t = num(p.thickness, 18);
  const legH = kitchenLegH(p);
  const innerW = w - 2 * t, innerD = d - 2 * t;
  const matId = p.materialId || (store.state.materials[0] && store.state.materials[0].id) || null;
  const binW = Math.max(100, (innerW - 34) / 2);
  const binH = Math.min(340, Math.max(200, h - 2 * t - 120));
  const binD = Math.min(420, Math.max(200, innerD - 60));
  const by = legH + t + 35;
  const bz = d / 2 - t - 20 - binD / 2;
  for (const sx of [-1, 1]) {
    els.push({
      id: store.newId(), type: 'appliance', appliance: 'waste-bin', name: tr('n.wasteBin') + (sx < 0 ? ' 1' : ' 2'),
      width: binW, height: binH, depth: binD, materialId: matId, grain: 0,
      transform: { x: sx * (binW / 2 + 8), y: by, z: bz, rx: 0, ry: 0, rz: 0 }
    });
  }
  return els;
}

function buildObudowa(p) {
  const w = num(p.width, 600), h = num(p.height, 2100), d = num(p.depth, 560), t = num(p.thickness, 18);
  const nicheB = Math.max(0, Math.min(300, num(p.nicheBottom, 100)));
  const nicheH = Math.max(1000, Math.min(h - 2 * t - nicheB - 80, num(p.nicheHeight, 1780)));
  const topZone = h - nicheB - nicheH;
  const yB = nicheB + t / 2;
  const yT = nicheB + nicheH - t / 2;
  const yBot = t, yTop = h - t;
  const modules = shelfModules([yB, yT], yBot, yTop, t);
  const zones = [];
  if (nicheB >= 60) zones.push({ count: 1, y0: 3, y1: nicheB - 3, name: tr('n.door') + ' (d\u00f3\u0142)' });
  if (topZone >= 60) zones.push({ count: 1, y0: h - topZone + 3, y1: h - 3, name: tr('n.door') + ' (g\u00f3ra)' });
  return {
    type: 'skrzydlowa', width: w, height: h, depth: d, thickness: t,
    materialId: p.materialId || null,
    topOverlap: p.topOverlap === 'top' ? 'top' : 'sides', noTop: false,
    doorMount: p.doorMount === 'internal' ? 'internal' : 'external',
    doorOpenDir: p.doorOpenDir === 'right' ? 'right' : 'left',
    connections: false,
    plinth: { enabled: false, height: 0, type: 'board' },
    back: { type: p.backType === 'mdf' ? 'mdf' : 'board', mount: p.backMount === 'groove' ? 'groove' : 'rear' },
    sections: [{ width: Math.max(60, w - 2 * t), modules }],
    doors: { perSection: [{ count: 0, zones, rows: 1, splitH: 0 }], overlay: true, gap: 4, drawerGap: 3 }
  };
}

function postOkap(p, els) {
  if (p.hood === false) return els;
  const w = Math.max(300, num(p.width, 600)), d = Math.max(150, num(p.depth, 300));
  const matId = p.materialId || (store.state.materials[0] && store.state.materials[0].id) || null;
  const hh = 130, hw = Math.max(360, w - 40), hd = Math.max(220, d - 30);
  els.push({ id: store.newId(), type: 'appliance', appliance: 'hoodbuilt', name: tr('n.hoodBuilt'), width: hw, height: hh, depth: hd, materialId: matId, grain: 0, transform: { x: 0, y: -hh, z: 15, rx: 0, ry: 0, rz: 0 } });
  return els;
}

function postWitryna(p, els) {
  els.forEach((e) => {
    if (e.type === 'door') {
      e.materialId = 'm-glass4';
      e.edgeBanding = { top: false, bottom: false, left: false, right: false };
    }
  });
  return els;
}

const PRESETS = {
  'szafka': { build: (p) => classicConfig('szafka', p, { panelLegs: true, topOverlap: 'top', defW: 600, defH: 720, defD: 300, doorsDefault: 1, shelfDefault: 1 }) },
  'szafka-kuchenna': { build: (p) => classicConfig('szafka-kuchenna', p, { kitchenLegs: true, topOverlap: 'sides', noTop: true, defW: 600, defH: 720, defD: 560, doorsDefault: 2, shelfDefault: 1 }) },
  'szafka-pod-zlew': { build: (p) => classicConfig('szafka-pod-zlew', p, { kitchenLegs: true, topOverlap: 'top', noTop: true, defW: 800, defH: 720, defD: 560, doorsDefault: 2 }) },
  'szuflady-kuchnia': { build: (p) => classicConfig('szuflady-kuchnia', p, { kitchenLegs: true, topOverlap: 'sides', noTop: true, defW: 600, defH: 720, defD: 560 }) },
  'szafka-wiszaca': { build: (p) => classicConfig('szafka-wiszaca', p, { topOverlap: 'top', defW: 600, defH: 700, defD: 320, doorsDefault: 2, shelfDefault: 1 }) },
  'komoda': { build: (p) => classicConfig('komoda', p, { panelLegs: true, topOverlap: 'sides', defW: 1000, defH: 800, defD: 420 }) },
  'komoda-d': { build: (p) => classicConfig('komoda-d', p, { panelLegs: true, topOverlap: 'sides', defW: 1000, defH: 800, defD: 420, doorsDefault: 2, shelfDefault: 2 }) },
  'komoda-mix': { build: (p) => classicConfig('komoda-mix', p, { panelLegs: true, topOverlap: 'sides', defW: 1200, defH: 850, defD: 420, doorsDefault: 2, shelfDefault: 1 }) },
  'nocna': { build: (p) => classicConfig('nocna', p, { panelLegs: true, topOverlap: 'top', defW: 450, defH: 500, defD: 400 }) },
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
      return classicConfig('szafka-pod-okap', q, { topOverlap: 'top', defW: 600, defH: 360, defD: 300, doorsDefault: 2, shelfInner: true });
    },
    post: postOkap
  },
  'szafka-cargo': { build: (p) => buildCargo('szafka-cargo', p) },
  'szafka-cargo-wysoka': { build: (p) => buildCargo('szafka-cargo-wysoka', p) },
  'szafka-pod-piekarnik': { build: buildPodPiekarnik },
  'szafka-kosz': { build: buildKosz, post: postKosz },
  'obudowa-lodowki': { build: buildObudowa }
};

export const GENERIC_PRESET_KINDS = Object.keys(PRESETS);

export function getCabinetPreset(kind) { return PRESETS[kind] || null; }
