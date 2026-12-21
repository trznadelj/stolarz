// Walidacja wymiarowa / bezpieczeństwa wg norm branżowych (najlepszy wysiłek, wartości
// orientacyjne — nie zastępują pełnej certyfikacji):
//   PN-EN 1116  — meble kuchenne i łazienkowe: wymiary szafek (szerokości, wysokości robocze)
//   PN-EN 14749 — meble do przechowywania: stabilność / test tip-over (przewrócenie)
//   PN-EN 527   — meble biurowe (biurka/stoły): wysokość, stabilność
// Czysta matematyka, brak zależności od three.js.

// ---------- typowe szerokości szafek kuchennych (PN-EN 1116 / skok modułowy) ----------
export const KITCHEN_MODULE = [150, 200, 250, 300, 400, 450, 500, 600, 800, 900, 1000, 1200];
export const KITCHEN_WIDTH_TOL = 2; // mm
export const WORKTOP_RANGE = [850, 900]; // wysokość blatu roboczego (mm)
export const WALL_CABINET_GAP = [450, 650]; // prześwit blat–szafka wisząca (mm)

// ---------- PN-EN 1116 ----------
// Zwraca listę uwag: { code, level:'error'|'warn'|'info', text, elId? }
export function checkKitchenDimensions(assemblies) {
  const issues = [];
  for (const g of assemblies || []) {
    const kind = g && g.assembly ? g.assembly.kind : (g && g.kind);
    if (!kind || !/kuchn|szafka|kitchen|cabinet/i.test(String(kind))) continue;
    const p = (g.assembly && g.assembly.params) || (g.params) || {};
    const w = Number(p.width) || 0;
    if (w > 0) {
      const ok = KITCHEN_MODULE.some((m) => Math.abs(w - m) <= KITCHEN_WIDTH_TOL);
      if (!ok) issues.push({ code: 'en1116.width', level: 'warn', text: 'Szerokość szafki ' + w + ' mm poza modułem kuchennym (PN-EN 1116)' });
    }
  }
  return issues;
}

// ---------- PN-EN 14749 (tip-over) ----------
// Uproszczony test stateczności: mebel do przechowywania nie może się przewrócić pod wpływem
// wysuniętej szuflady/otwartych drzwi. Przyjmujemy, że obciążenie frontu działa na wysokości
// połowy frontu; sprawdzamy, czy środek ciężkości + moment obciążenia mieści się w podstawie.
// Wejście: mebel { width, depth, height, cg:[x,y,z] (środek masy, opcjonalnie), openFront: 0..depth (wysunięcie) }
export function tipOverStable(furniture) {
  const depth = Number(furniture && furniture.depth) || 0;
  const height = Number(furniture && furniture.height) || 0;
  if (depth <= 0 || height <= 0) return { ok: true, ratio: 0 };
  // Uproszczony model: moment przewracający = siła pozioma 0.2·W na wysokości mebla
  // + front/wysunięta szuflada 0.15·W wysunięta o `open`; moment stabilizujący = W·depth/2.
  // Stabilny, gdy 0.2·height + 0.15·open ≤ depth/2.
  const open = Math.max(0, Math.min(depth, Number(furniture.openFront) || 0));
  const limit = depth / 2;
  const demand = 0.2 * height + 0.15 * open;
  const ratio = limit > 0 ? demand / limit : 1;
  return { ok: demand <= limit, ratio: Math.round(ratio * 100) / 100 };
}

// ---------- PN-EN 527 (meble biurowe) ----------
export const DESK_HEIGHT = [680, 760]; // wysokość blatu roboczego biurka (mm) — typowo 720–760
export const DESK_MIN_DEPTH = 600; // minimalna głębokość blatu (mm)
export function checkOfficeDimensions(el) {
  const issues = [];
  // dekoracje (modele/proceduralne, np. „Deska do prasowania”) nie są meblami biurowymi
  if (el && (el.type === 'appliance' || el.type === 'model')) return issues;
  const w = Number(el && el.width) || 0;
  const h = Number(el && el.height) || 0;
  const d = Number(el && (el.depth || el.thickness)) || 0;
  const kind = String(el && (el.kind || el.name || ''));
  const isDesk = /biur|desk|stol|table/i.test(kind);
  if (!isDesk) return issues;
  if (h > 0 && (h < DESK_HEIGHT[0] || h > DESK_HEIGHT[1])) issues.push({ code: 'en527.height', level: 'warn', text: 'Wysokość biurka ' + h + ' mm poza 680–760 mm (PN-EN 527)' });
  if (d > 0 && d < DESK_MIN_DEPTH) issues.push({ code: 'en527.depth', level: 'info', text: 'Głębokość blatu ' + d + ' mm < 600 mm (PN-EN 527)' });
  return issues;
}

// ---------- zbiorczy przebieg po stanie projektu ----------
// state: { elements, groups } (jak store.state). Zwraca { issues, tipOver }.
export function runStandardsCheck(state) {
  const issues = [];
  const tipOver = [];
  const els = (state && state.elements) || [];
  const groups = (state && state.groups) || [];
  issues.push(...checkKitchenDimensions(groups));
  for (const el of els) {
    issues.push(...checkOfficeDimensions(el));
    // test tip-over dla mebli wysokich/wąskich z frontem
    if (el.type === 'door' && el.doorType !== 'sliding') {
      const g = el.groupId ? groups.find((x) => x.id === el.groupId) : null;
      const prm = g && g.assembly ? g.assembly.params : {};
      const depth = Number(prm.depth) || Number(el.depth) || 400;
      const height = Number(prm.height) || Number(el.height) || 700;
      const t = tipOverStable({ depth, height, openFront: el.open ? depth * 0.8 : 0 });
      if (!t.ok) tipOver.push({ elId: el.id, name: el.name, ratio: t.ratio, text: 'Ryzyko przewrócenia — mebel wysoki/wąski, zakotwicz do ściany (PN-EN 14749)' });
    }
  }
  // meble wysokie (grupy) — ogólna kontrola stosunku wysokości do głębokości
  for (const g of groups) {
    const prm = g.assembly ? g.assembly.params : {};
    const h = Number(prm.height) || 0, d = Number(prm.depth) || 0;
    if (h > 1200 && d > 0) {
      const t = tipOverStable({ depth: d, height: h, openFront: 0 });
      if (!t.ok) tipOver.push({ groupId: g.id, name: g.name, ratio: t.ratio, text: 'Stosunek wysokość/głębokość — zakotwicz do ściany (PN-EN 14749)' });
    }
  }
  return { issues, tipOver };
}
