// S369: UI „AI mebel” — opis mebla (PL) -> brief (LLM BYOK) -> plan z silnika S368 -> elementy projektu.
// Czysta logika (bez DOM): request/parse, plan z naprawa, mapowanie planu na elementy store,
// brief z formularza (tryb bez sieci), podpowiedzi bledow. Warstwa DOM: dialog #overlay-ai-furniture.
// Silnik S368 (ai-furniture.js) nie jest tu modyfikowany — AI wypelnia brief, a deterministyczny
// silnik buduje plyty, drzwi i szuflady. Ustawienia BYOK wspolne z „Wyceną ze zdjecia” (photo-quote.js).
import * as store from './store.js';
import * as i18n from './i18n.js';
import * as pq from './photo-quote.js';
import {
  normalizeFurnitureBrief, buildFurniturePlan, validateFurniturePlan, repairFurniturePlan,
  buildFurniturePrompt, parseFurnitureResponse, decideNextStep, elementAabb,
  briefFromElements, applyBriefEdit, briefFromText
} from './ai-furniture.js';
import { chatCompletionsUrl, chatHeaders, postChatCompletion, hasLocalAi, isLocalRequest, localAiUrl, localChatHeaders } from './ai-http.js';
import { createAiSettingsUI } from './ai-settings-ui.js';
import { escHtml as esc } from './util.js';

const DEFAULT_BASE_URL = 'https://api.deepseek.com';
const DEFAULT_MODEL = 'deepseek-flash';
const MAX_REPAIR_LOOPS = 2;

const AI_SETTINGS_PREFIX = 'aif';

function t(key) { return i18n.t(key); }
function tf(key, vars) {
  let s = i18n.t(key);
  if (vars) {
    Object.keys(vars).forEach((k) => { s = s.split('{' + k + '}').join(String(vars[k])); });
  }
  return s;
}
function round1(n) { const v = Math.round(Number(n) * 10) / 10; return v === 0 ? 0 : v; }
function numOrNull(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v).trim().replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

// ── Czysta logika: brief / prompt / LLM / plan / mapowanie ───────────────────────────────────

/** Wykorzystuje te same ustawienia BYOK co „Szacunek ze zdjęcia” i „Zaprojektuj wnętrze (AI)”. */
export function aiFurnitureSettings() { return pq.loadSettings(); }

/** Brief z formularza trybu bez sieci (W/H/D, półki, drzwi, szuflady, cokół, plecy, wnęka). */
export function buildBriefFromForm(form) {
  const f = form || {};
  const raw = {
    kind: f.kind || 'cabinet',
    width: numOrNull(f.width), height: numOrNull(f.height), depth: numOrNull(f.depth),
    shelves: numOrNull(f.shelves), doors: numOrNull(f.doors), drawers: numOrNull(f.drawers)
  };
  const plinth = numOrNull(f.plinth);
  if (plinth != null) raw.plinth = plinth;
  const thickness = numOrNull(f.thickness);
  if (thickness != null) raw.thickness = thickness;
  if (f.hasBack !== undefined && f.hasBack !== null && f.hasBack !== '') {
    raw.hasBack = f.hasBack === true || f.hasBack === 'true' || f.hasBack === '1';
  }
  // S395: drążek/wieszaki/nóżki/półki na wysokościach/uchwyty z formularza (gdy podane).
  if (f.rod !== undefined && f.rod !== null && f.rod !== '') raw.rod = f.rod;
  if (f.hangers !== undefined && f.hangers !== null && f.hangers !== '') { const hn = numOrNull(f.hangers); if (hn != null) raw.hangers = hn; }
  if (f.legs !== undefined && f.legs !== null && f.legs !== '') { const ln = numOrNull(f.legs); if (ln != null) raw.legs = ln; }
  if (f.legsHeight !== undefined && f.legsHeight !== null && f.legsHeight !== '') { const lh = numOrNull(f.legsHeight); if (lh != null) raw.legsHeight = lh; }
  if (f.handle !== undefined && f.handle !== null && f.handle !== '') raw.handle = String(f.handle);
  if (f.shelfPositions !== undefined && f.shelfPositions !== null && f.shelfPositions !== '') {
    const arr = Array.isArray(f.shelfPositions) ? f.shelfPositions : String(f.shelfPositions).split(/[;,\s]+/).map((x) => numOrNull(x));
    const nums = arr.filter((x) => x != null && Number.isFinite(x));
    if (nums.length) raw.shelfPositions = nums;
  }
  const alc = {};
  const aw = numOrNull(f.alcoveWidth), ah = numOrNull(f.alcoveHeight), ad = numOrNull(f.alcoveDepth), sl = numOrNull(f.slopeDeg);
  if (aw != null) alc.width = aw;
  if (ah != null) alc.height = ah;
  if (ad != null) alc.depth = ad;
  if (sl != null) alc.slopeDeg = sl;
  if (Object.keys(alc).length) raw.alcove = alc;
  return raw;
}

/** Prefill wnęki z pokoju/skosu projektu (opcjonalny, gdy nie ma jawnej wnęki). */
export function prefillAlcoveFromRoom(room, slopeInfo) {
  const out = { width: null, height: null, depth: null, slopeDeg: null };
  if (room && typeof room === 'object') {
    const w = numOrNull(room.width), h = numOrNull(room.height);
    if (w != null && w > 0) out.width = Math.round(w);
    if (h != null && h > 0) out.height = Math.round(h);
  }
  const si = slopeInfo || {};
  const drop = numOrNull(si.drop != null ? si.drop : si.slope);
  const angle = numOrNull(si.angle != null ? si.angle : si.slopeAngle);
  if (drop != null && drop > 0 && angle != null && angle > 0) out.slopeDeg = Math.round(angle);
  return out;
}

/** Dokleja/uzupełnia wnękę z formularza do briefu (surowy obiekt, bez mutacji). */
export function mergeAlcoveIntoBrief(brief, alcove) {
  if (!brief || typeof brief !== 'object' || Array.isArray(brief)) return brief;
  if (!alcove || typeof alcove !== 'object') return brief;
  const out = Object.assign({}, brief);
  const cur = (brief.alcove && typeof brief.alcove === 'object' && !Array.isArray(brief.alcove)) ? Object.assign({}, brief.alcove) : {};
  let any = false;
  ['width', 'height', 'depth'].forEach((k) => {
    const v = alcove[k];
    if (v !== null && v !== undefined && String(v).trim() !== '') { cur[k] = v; any = true; }
  });
  const sl = alcove.slopeDeg != null ? alcove.slopeDeg : alcove.slope;
  if (sl !== null && sl !== undefined && String(sl).trim() !== '') { cur.slopeDeg = sl; any = true; }
  if (!any) return out;
  if (cur.slopeDeg === undefined) cur.slopeDeg = 0;
  out.alcove = cur;
  return out;
}

/** Składa tekst uzytkownika z kontekstem rozmowy: opis + brief + odpowiedzi + poprawka. */
export function composeUserText(opts) {
  const o = opts || {};
  const lang = o.lang === 'en' ? 'en' : 'pl';
  const parts = [];
  const text = String(o.text || '').trim();
  if (text) parts.push(text);
  if (o.brief && typeof o.brief === 'object') {
    const b = o.brief;
    const briefForPrompt = {
      kind: b.kind, width: b.width, height: b.height, depth: b.depth, thickness: b.thickness,
      shelves: b.shelves, doors: b.doors, doorsOpenSide: b.doorsOpenSide, drawers: b.drawers,
      shelfPositions: Array.isArray(b.shelfPositions) ? b.shelfPositions.slice() : null,
      rod: b.rod, hangers: b.hangers, legs: b.legs, legsHeight: b.legsHeight, handle: b.handle || 'auto',
      hasBack: b.hasBack, plinth: b.plinth, materialId: b.materialId || null,
      alcove: b.alcove ? Object.assign({}, b.alcove) : null
    };
    parts.push((lang === 'en' ? 'Current brief (JSON): ' : 'Aktualny brief (JSON): ') + JSON.stringify(briefForPrompt));
  }
  if (Array.isArray(o.answers) && o.answers.length) {
    const lines = o.answers.map((a) => {
      if (a && typeof a === 'object') return (a.q ? (lang === 'en' ? 'Question: ' : 'Pytanie: ') + String(a.q) + ' — ' : '') + (lang === 'en' ? 'answer: ' : 'odpowiedź: ') + String(a.a || '');
      return String(a || '');
    }).filter(Boolean);
    if (lines.length) parts.push((lang === 'en' ? 'Answers:' : 'Odpowiedzi:') + '\n' + lines.join('\n'));
  }
  if (o.fix) parts.push((lang === 'en' ? 'Correction: ' : 'Poprawka: ') + String(o.fix).trim());
  return parts.join('\n');
}

/** Zadanie chat/completions (OpenAI-compatible, BYOK) z briefem mebla jako promptem systemowym. */
export function buildFurnitureRequest(opts) {
  const o = opts || {};
  const lang = o.lang === 'en' ? 'en' : 'pl';
  const userText = String(o.userText || '').trim();
  const system = buildFurniturePrompt(userText, { lang, alcove: o.alcove || null });
  const body = {
    model: String(o.model || '').trim() || DEFAULT_MODEL,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: userText || (lang === 'en' ? 'Describe the furniture.' : 'Opisz mebel.') }
    ],
    temperature: o.temperature != null ? Number(o.temperature) : 0.2,
    max_tokens: o.maxTokens != null ? Number(o.maxTokens) : 1500,
    stream: false
  };
  const local = isLocalRequest(o);
  return {
    url: local ? localAiUrl() : chatCompletionsUrl(o.baseUrl, DEFAULT_BASE_URL),
    headers: local ? localChatHeaders() : chatHeaders(o.apiKey),
    body
  };
}

/** Wysyla prompt do LLM i zwraca { ok, parsed, step, raw } (step z decideNextStep: build/ask/error). */
export async function requestFurniture(opts) {
  const o = opts || {};
  const apiKey = String(o.apiKey || '').trim();
  const fetchImpl = o.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  let local = false;
  if (!apiKey) {
    if (!fetchImpl) return { ok: false, error: 'no_api_key' };
    local = await hasLocalAi(fetchImpl);
    if (!local) return { ok: false, error: 'no_api_key' };
  }
  if (!fetchImpl) return { ok: false, error: 'no_fetch' };
  const req = buildFurnitureRequest(Object.assign({}, o, { localAi: local || isLocalRequest(o) }));
  // parseContent zawsze zwraca ok:true, zeby pytania (ask) nie byly traktowane jako blad HTTP/parsowania.
  const res = await postChatCompletion(req, fetchImpl, (content) => ({ ok: true, data: parseFurnitureResponse(content) }));
  if (!res.ok) return res;
  const parsed = res.data;
  const step = decideNextStep(parsed);
  return { ok: true, parsed, step, raw: res.raw };
}

/** Plan z briefu + automatyczna naprawa (max 2-3 petle) + walidacja. Czysta funkcja. */
export function planFromBrief(rawBrief, opts) {
  const o = opts || {};
  const maxLoops = Math.max(1, Math.min(3, Math.round(o.maxRepair != null ? o.maxRepair : MAX_REPAIR_LOOPS)));
  const norm = normalizeFurnitureBrief(rawBrief);
  if (!norm.ok) {
    return { ok: false, brief: null, plan: null, errors: norm.errors, warnings: norm.warnings, fixes: [], loops: 0 };
  }
  let brief = norm.brief;
  let plan;
  try {
    plan = buildFurniturePlan(brief);
  } catch (e) {
    return { ok: false, brief, plan: null, errors: (e && e.errors) || [{ code: 'build_failed', msg: String((e && e.message) || e) }], warnings: [], fixes: [], loops: 0 };
  }
  let val = validateFurniturePlan(plan, brief);
  const fixes = [];
  let loops = 0;
  while (!val.ok && loops < maxLoops) {
    loops++;
    const rep = repairFurniturePlan(plan, brief);
    if (rep.brief) brief = rep.brief;
    if (rep.plan) plan = rep.plan;
    if (Array.isArray(rep.fixes)) rep.fixes.forEach((f) => fixes.push(f));
    val = { ok: !!rep.ok, errors: rep.errors || [], warnings: rep.warnings || [] };
    if (!rep.fixes || !rep.fixes.length) break;
  }
  return { ok: !!val.ok, brief, plan, errors: val.errors || [], warnings: val.warnings || [], fixes, loops };
}

/** Podsumowanie planu do karty podgladu (W x H x D, polki, drzwi, szuflady, okucia). */
export function summarizePlan(plan, brief, lang) {
  if (!plan || !plan.params) return null;
  const p = plan.params;
  const hw = plan.hardware || {};
  return {
    kind: plan.kind || (brief && brief.kind) || 'cabinet',
    width: p.width, height: p.height, depth: p.depth, thickness: p.thickness,
    shelves: p.shelves, doors: p.doors, drawers: p.drawers,
    shelfPositions: Array.isArray(p.shelfPositions) ? p.shelfPositions.slice() : null,
    rod: !!p.rod, rodY: p.rodY != null ? p.rodY : null, hangers: p.hangers || 0,
    legs: p.legs || 0, legsHeight: p.legsHeight || 0, handle: p.handle || 'auto',
    plinth: p.plinth || 0, hasBack: p.hasBack !== false,
    hinges: hw.hinges || 0, slides: hw.slides || 0,
    shelfPins: hw.shelfPins || 0, confirmats: hw.confirmats || 0, camLocks: hw.camLocks || 0,
    backPanels: hw.backPanels || 0,
    notes: Array.isArray(plan.notes) ? plan.notes.slice() : [],
    alcove: p.alcove ? Object.assign({}, p.alcove) : null,
    lang: lang || 'pl'
  };
}

function localizedName(el, lang) {
  const pl = el.name || el.nameEn || '';
  const en = el.nameEn || el.name || '';
  return lang === 'en' ? (en || pl) : (pl || en);
}

/** Mapuje elementy planu (panel/door/drawer) na elementy projektu w formacie store (bez dodawania). */
export function mapPlanToElements(plan, opts) {
  const o = opts || {};
  const lang = o.lang === 'en' ? 'en' : 'pl';
  const fallbackMat = o.materialId || null;
  const list = (plan && Array.isArray(plan.elements)) ? plan.elements : [];
  const params = (plan && plan.params) || {};
  const innerW = o.innerWidth != null
    ? Number(o.innerWidth)
    : Math.max(10, round1(Number(params.width || 0) - 2 * Number(params.thickness || 18)));
  const out = [];
  list.forEach((el) => {
    if (!el || !el.type) return;
    const mat = el.materialId || fallbackMat;
    const name = localizedName(el, lang);
    if (el.type === 'panel') {
      const eb = el.isShelf ? { top: true, bottom: true, left: false, right: false }
        : (el.isBack ? { top: false, bottom: false, left: false, right: false } : { top: true, bottom: true, left: true, right: true });
      const p = store.newPanel({
        name, width: el.width, height: el.height, thickness: el.thickness, materialId: mat, grain: 0, edgeBanding: eb,
        transform: { x: el.x || 0, y: el.y || 0, z: el.z || 0, rx: el.rx || 0, ry: el.ry || 0, rz: el.rz || 0 }
      });
      if (el.isBack) p.isBackHdf = true;
      if (el.isShelf) p.isShelf = true;
      if (el.isRod) p.isRod = true;
      if (o.groupId) p.groupId = o.groupId;
      out.push(p);
      return;
    }
    if (el.type === 'appliance') {
      // S395: wieszaki na drążku (dekoracja/procedural).
      const a = {
        id: store.newId(), type: 'appliance', appliance: el.appliance || 'hanger',
        name, width: Number(el.width) || 0, height: Number(el.height) || 0, depth: Number(el.depth) || 0,
        diameter: el.diameter != null ? Number(el.diameter) : undefined,
        materialId: mat || null, grain: 0,
        transform: { x: el.x || 0, y: el.y || 0, z: el.z || 0, rx: el.rx || 0, ry: el.ry || 0, rz: el.rz || 0 }
      };
      if (a.diameter === undefined) delete a.diameter;
      if (o.groupId) a.groupId = o.groupId;
      out.push(a);
      return;
    }
    if (el.type === 'leg') {
      // S395: nóżka meblowa (type 'leg' w store).
      const lh = Number(el.height) || 100;
      const lg = {
        id: store.newId(), type: 'leg', name, height: lh, diameter: Number(el.diameter) || 50, materialId: null,
        transform: { x: el.x || 0, y: el.y != null ? el.y : lh / 2, z: el.z || 0, rx: 0, ry: 0, rz: 0 }
      };
      if (o.groupId) lg.groupId = o.groupId;
      out.push(lg);
      return;
    }
    if (el.type === 'door') {
      const d = store.newDoor({
        name, width: el.width, height: el.height, thickness: el.thickness, materialId: mat, grain: 0,
        hingeCount: el.hingeCount || 2, hingeSide: el.hingeSide === 'right' ? 'right' : 'left',
        hingeModel: 'blum-clip', hingeType: 'cup', handle: el.handle !== false,
        handleModel: el.handleModel || 'bar-128-black',
        edgeBanding: { top: true, bottom: true, left: true, right: true },
        transform: { x: el.x || 0, y: el.y || 0, z: el.z || 0, rx: 0, ry: 0, rz: 0 }
      });
      if (el.handleOverride === true) d.handleOverride = true;
      if (o.groupId) d.groupId = o.groupId;
      out.push(d);
      return;
    }
    if (el.type === 'drawer') {
      const front = el.front || {};
      const box = el.box || {};
      const T = Number(front.thickness != null ? front.thickness : el.thickness) || 18;
      const fw = Number(front.width != null ? front.width : el.width) || 0;
      const fh = Number(front.height != null ? front.height : el.height) || 0;
      const slideLen = Number(el.slide && el.slide.length) || 0;
      const boxDepth = Math.max(50, Number(box.depth) || slideLen || 450);
      // W store z=0 to plaszczyzna frontu korpusu (front wystaje w +Z); plan podaje srodek frontu (D/2 + T/2).
      const z = round1((Number(el.z) || 0) - T / 2);
      const dr = store.newDrawer({
        name, width: fw, height: fh, depth: boxDepth,
        frontThickness: T, boardThickness: T, bottomThickness: 16,
        runner: 'lm-rolkowa', runnerLength: boxDepth,
        openingWidth: innerW > 0 ? innerW : undefined,
        handle: el.handle !== false, handleModel: el.handleModel || 'bar-128-black', materialId: mat, grain: 0, frontGrain: 0,
        transform: { x: el.x || 0, y: el.y || 0, z, rx: 0, ry: 0, rz: 0 }
      });
      if (el.handleOverride === true) dr.handleOverride = true;
      dr.dimsV = 2;
      if (o.groupId) dr.groupId = o.groupId;
      out.push(dr);
    }
  });
  return out;
}

function storeProbe(el) {
  if (!el || ['panel', 'door', 'drawer'].indexOf(el.type) < 0) return null;
  const tr = el.transform || {};
  const th = Number(el.thickness != null ? el.thickness : (el.frontThickness != null ? el.frontThickness : 18)) || 18;
  return {
    width: Number(el.width) || 0, height: Number(el.height) || 0, thickness: th,
    x: Number(tr.x) || 0, y: Number(tr.y) || 0, z: Number(tr.z) || 0,
    rx: Number(tr.rx) || 0, ry: Number(tr.ry) || 0, rz: Number(tr.rz) || 0
  };
}

function boundsOf(list, planMode) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, any = false;
  (list || []).forEach((el) => {
    const probe = planMode ? el : storeProbe(el);
    if (!probe) return;
    const b = elementAabb(probe);
    if (!b) return;
    any = true;
    if (b.min.x < minX) minX = b.min.x;
    if (b.max.x > maxX) maxX = b.max.x;
    if (b.min.z < minZ) minZ = b.min.z;
    if (b.max.z > maxZ) maxZ = b.max.z;
  });
  if (!any) return null;
  return { cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2 };
}

/** Pozycja X nowego mebla obok istniejacych (zeby nie nakladal sie na inne). */
export function nextSpawnX(elements, width) {
  let maxX = null;
  (elements || []).forEach((el) => {
    const probe = storeProbe(el);
    if (!probe) return;
    const b = elementAabb(probe);
    if (!b) return;
    if (maxX == null || b.max.x > maxX) maxX = b.max.x;
  });
  if (maxX == null) return 0;
  return round1(maxX + 100 + (Number(width) || 0) / 2);
}

/** Klucz i18n sugerowanej poprawki dla kodu bledu. */
export function suggestionKeyForError(err) {
  const code = String((err && err.code) || '');
  if (!code) return null;
  if (code === 'parse_error') return 'aiF.suggest.parse';
  if (code.indexOf('missing_') === 0) return 'aiF.suggest.missing';
  if (code.indexOf('alcove_') === 0) return 'aiF.suggest.alcove';
  if (/_range$/.test(code)) return 'aiF.suggest.range';
  if (code === 'shelves_too_many' || code === 'shelves_with_drawers') return 'aiF.suggest.shelves';
  if (code === 'door_hits_wall') return 'aiF.suggest.doorWall';
  if (code === 'no_api_key') return 'aiF.suggest.key';
  if (code === 'no_text') return 'aiF.suggest.text';
  return null;
}

/** Unikalne sugestie (klucze i18n) dla listy bledow. */
export function suggestionsForErrors(errors) {
  const out = [];
  const seen = {};
  (Array.isArray(errors) ? errors : []).forEach((e) => {
    const key = suggestionKeyForError(e);
    if (key && !seen[key]) { seen[key] = 1; out.push({ code: String((e && e.code) || ''), key }); }
  });
  return out;
}

// ── Fabryka: sesja + dialog ──────────────────────────────────────────────────────────────────

/** Fabryka „AI mebel”. ctx: getRoom, getSlope, getAlcove, runDRC, afterStateChange, setSelected, frameElements, fetchImpl, getSettings. */
export function createAiFurniture(ctx) {
  const c = ctx || {};
  const $ = (id) => (typeof document !== 'undefined' && document && document.getElementById ? document.getElementById(id) : null);

  function newSession() {
    return {
      stage: 'idle', originalText: '', answers: [], fixText: '', pendingMode: 'describe',
      questions: [], errors: [], warnings: [], fixes: [], brief: null, plan: null,
      alcove: null, offline: false, builtGid: null, targetGid: null, targetLabel: '', drc: null, appliedCount: 0
    };
  }
  let session = newSession();
  let uiBound = false;
  let uiBusy = false;
  let offlineFormOpen = true; // S404: formularz briefu widoczny od razu (tryb bez klucza API)
  let alcoveTouched = false;
  let formDefaultsDone = false;

  function resolveLang(opts) {
    const o = opts || {};
    if (o.lang === 'en' || o.lang === 'pl') return o.lang;
    if (typeof c.getLang === 'function') { try { const l = c.getLang(); if (l === 'en' || l === 'pl') return l; } catch (e) {} }
    try { return i18n.getLang() === 'en' ? 'en' : 'pl'; } catch (e) { return 'pl'; }
  }

  function resolveSettings(opts) {
    const o = opts || {};
    if (o.apiKey !== undefined) {
      return { baseUrl: o.baseUrl || DEFAULT_BASE_URL, model: o.model || DEFAULT_MODEL, apiKey: o.apiKey || '' };
    }
    if (typeof c.getSettings === 'function') { try { const s = c.getSettings(); if (s) return s; } catch (e) {} }
    return aiFurnitureSettings();
  }

  function defaultMaterialId() {
    if (typeof c.getMaterialId === 'function') { try { const id = c.getMaterialId(); if (id) return id; } catch (e) {} }
    const mats = (store.state && Array.isArray(store.state.materials)) ? store.state.materials : [];
    return mats.length ? mats[0].id : null;
  }
  function materialExists(id) {
    const mats = (store.state && Array.isArray(store.state.materials)) ? store.state.materials : [];
    return mats.some((m) => m && m.id === id);
  }

  // ── Sesja / logika ─────────────────────────────────────────────────────────────────────────

  function finishBrief(rawBrief, mode) {
    const merged = mergeAlcoveIntoBrief(rawBrief, session.alcove);
    const built = planFromBrief(merged, { maxRepair: MAX_REPAIR_LOOPS });
    session.brief = built.brief || null;
    session.plan = built.plan || null;
    session.fixes = built.fixes || [];
    session.warnings = built.warnings || [];
    session.errors = built.errors || [];
    session.questions = [];
    session.stage = built.ok ? 'preview' : 'error';
    if (!built.ok) {
      return {
        ok: true, action: 'error', error: 'invalid_plan', errors: built.errors,
        warnings: built.warnings, suggestions: suggestionsForErrors(built.errors)
      };
    }
    session.drc = null;
    session.appliedCount = 0;
    const shouldApply = (mode === 'fix' || mode === 'form') && !!session.builtGid && !!store.getGroup(session.builtGid);
    if (shouldApply) {
      const applied = applyPreview({ fromFix: mode === 'fix' });
      if (applied.ok) {
        session.fixText = '';
        session.answers = [];
        return {
          ok: true, action: 'build', stage: session.stage, brief: session.brief, plan: session.plan,
          fixes: session.fixes, warnings: session.warnings, applied: true, result: applied
        };
      }
      return { ok: false, error: applied.error || 'apply_failed', stage: session.stage };
    }
    return {
      ok: true, action: 'build', stage: session.stage, brief: session.brief, plan: session.plan,
      fixes: session.fixes, warnings: session.warnings, applied: false
    };
  }

  async function runLlm(args) {
    const o = args.opts || {};
    const settings = resolveSettings(o);
    session.pendingMode = args.mode;
    const fetchImpl = o.fetchImpl || c.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    let local = false;
    if (!String(settings.apiKey || '').trim()) {
      local = fetchImpl ? await hasLocalAi(fetchImpl) : false;
      if (!local) {
        session.offline = true;
        return { ok: false, error: 'no_api_key' };
      }
    }
    const alc = (session.alcove && typeof session.alcove === 'object') ? session.alcove : null;
    const res = await requestFurniture({
      userText: args.userText, lang: args.lang, alcove: alc,
      baseUrl: settings.baseUrl, model: settings.model, apiKey: settings.apiKey,
      fetchImpl: o.fetchImpl || c.fetchImpl, localAi: local
    });
    if (!res.ok) return { ok: false, error: res.error, status: res.status, message: res.message };
    const step = res.step || { action: 'error', error: 'invalid_brief', errors: [] };
    session.questions = Array.isArray(step.questions) ? step.questions : [];
    if (step.action === 'ask') {
      session.stage = 'ask';
      session.errors = step.errors || [];
      return { ok: true, action: 'ask', questions: session.questions, errors: session.errors };
    }
    if (step.action === 'build' && step.brief) return finishBrief(step.brief, args.mode);
    const errs = step.errors || [];
    session.stage = 'error';
    session.errors = errs;
    session.questions = [];
    return {
      ok: true, action: 'error', error: step.error || 'invalid_brief', errors: errs,
      suggestions: suggestionsForErrors(errs)
    };
  }

  async function describe(text, opts) {
    const o = opts || {};
    const userText = String(text == null ? '' : text).trim();
    if (!userText) return { ok: false, error: 'no_text' };
    session.originalText = userText;
    session.answers = [];
    session.fixText = '';
    session.builtGid = null; // nowy mebel — nie podmieniamy poprzednio zbudowanego
    session.targetGid = null;
    session.drc = null;
    session.appliedCount = 0;
    if (o.alcove !== undefined) session.alcove = o.alcove;
    const lang = resolveLang(o);
    const composed = composeUserText({ text: userText, lang });
    return runLlm({ mode: 'describe', userText: composed, lang, opts: o });
  }

  async function answer(text, opts) {
    const o = opts || {};
    const ans = String(text == null ? '' : text).trim();
    if (!ans) return { ok: false, error: 'no_text' };
    const q = session.questions.length ? session.questions.join(' | ') : '';
    session.answers.push({ q, a: ans });
    const mode = session.pendingMode || 'describe';
    if (o.alcove !== undefined) session.alcove = o.alcove;
    const lang = resolveLang(o);
    const composed = composeUserText({
      text: session.originalText,
      brief: mode === 'fix' ? session.brief : null,
      fix: mode === 'fix' ? session.fixText : '',
      answers: session.answers, lang
    });
    return runLlm({ mode, userText: composed, lang, opts: o });
  }

  async function fix(text, opts) {
    const o = opts || {};
    const fixText = String(text == null ? '' : text).trim();
    if (!fixText) return { ok: false, error: 'no_text' };
    if (!session.brief) return { ok: false, error: 'no_plan' };
    session.fixText = fixText;
    session.answers = [];
    if (o.alcove !== undefined) session.alcove = o.alcove;
    // S619: typowe poprawki PL/EN działają lokalnie (bez LLM) na briefie istniejącego mebla.
    const loc = applyBriefEdit(session.brief, fixText);
    if (loc.ok && loc.changes.length) {
      const res = finishBrief(loc.brief, 'fix');
      if (res && res.ok) { res.changes = loc.changes; session.fixText = ''; }
      return res;
    }
    const settings = resolveSettings(o);
    if (!String(settings.apiKey || '').trim()) {
      const fImpl = o.fetchImpl || c.fetchImpl || (typeof fetch === 'function' ? fetch : null);
      const hasLocal = fImpl ? await hasLocalAi(fImpl) : false;
      if (!hasLocal) return { ok: false, error: loc.ok ? 'no_changes' : (loc.error || 'edit_not_understood'), changes: [], ops: loc.ops || [] };
    }
    const lang = resolveLang(o);
    const composed = composeUserText({ text: session.originalText, brief: session.brief, fix: fixText, lang });
    return runLlm({ mode: 'fix', userText: composed, lang, opts: o });
  }

  function buildFromForm(form, opts) {
    const o = opts || {};
    if (o.alcove !== undefined) session.alcove = o.alcove;
    if (session.targetGid) { session.targetGid = null; session.builtGid = null; } // formularz = nowy mebel, nie podmienia zaznaczonego
    const raw = buildBriefFromForm(form || {});
    return finishBrief(raw, 'form');
  }

  // S619: wczytanie zaznaczonego/istniejącego mebla do edycji („Popraw”).
  function selectedFurnitureGroup() {
    const els = (store.state && Array.isArray(store.state.elements)) ? store.state.elements : [];
    const selId = store.selectedId || (typeof store.getSelectedId === 'function' ? store.getSelectedId() : null);
    const sel = els.find((e) => e && e.id === selId);
    if (!sel || !sel.groupId) return null;
    const group = (store.state.groups || []).find((g) => g && g.id === sel.groupId);
    if (!group) return null;
    const members = els.filter((e) => e && e.groupId === group.id && ['panel', 'door', 'drawer', 'leg'].indexOf(e.type) >= 0);
    if (!members.some((e) => e.type === 'panel' || e.type === 'door' || e.type === 'drawer')) return null;
    return { gid: group.id, group, members };
  }

  function loadExisting(gid) {
    let group = null, members = [];
    const els = (store.state && Array.isArray(store.state.elements)) ? store.state.elements : [];
    if (gid) {
      group = (store.state.groups || []).find((g) => g && g.id === gid) || null;
      members = els.filter((e) => e && e.groupId === gid && ['panel', 'door', 'drawer', 'leg'].indexOf(e.type) >= 0);
    } else {
      const sf = selectedFurnitureGroup();
      if (sf) { gid = sf.gid; group = sf.group; members = sf.members; }
    }
    if (!group || !members.length) return { ok: false, error: 'no_selection' };
    let nb = { ok: false };
    if (group.aiBrief && typeof group.aiBrief === 'object') nb = normalizeFurnitureBrief(group.aiBrief);
    if (!nb.ok) nb = briefFromElements(members);
    if (!nb.ok) return { ok: false, error: 'invalid_brief', errors: nb.errors, warnings: nb.warnings };
    session = newSession();
    session.targetGid = group.id;
    session.builtGid = group.id;
    session.targetLabel = group.name || '';
    session.brief = nb.brief;
    const built = planFromBrief(nb.brief, { maxRepair: MAX_REPAIR_LOOPS });
    session.plan = built.plan || null;
    session.errors = built.errors || [];
    session.warnings = built.warnings || [];
    session.fixes = built.fixes || [];
    session.stage = built.ok ? 'built' : 'error';
    return { ok: built.ok, gid: group.id, brief: nb.brief, plan: session.plan, errors: session.errors, warnings: session.warnings };
  }

  async function editExisting(text, opts) {
    if (!session.brief || !session.builtGid) {
      const sf = selectedFurnitureGroup();
      if (sf) loadExisting(sf.gid);
    }
    if (!session.brief) return { ok: false, error: 'no_selection' };
    return fix(text, opts);
  }

  function applyPreview(opts) {
    const o = opts || {};
    if (!session.plan || !session.brief) return { ok: false, error: 'no_plan' };
    if (typeof store.isReadOnly === 'function' && store.isReadOnly()) return { ok: false, error: 'read_only' };
    const lang = resolveLang();
    const briefMat = session.brief.materialId;
    const materialId = (briefMat && materialExists(briefMat)) ? briefMat : defaultMaterialId();
    const oldGid = session.builtGid;
    const replacing = !!(oldGid && store.getGroup(oldGid));
    const gid = replacing ? oldGid : store.newId('g');
    const mapped = mapPlanToElements(session.plan, { lang, materialId, groupId: gid });
    if (!mapped.length) return { ok: false, error: 'empty_plan' };
    const params = session.plan.params || {};
    let spawnX = 0, spawnZ = 0;
    if (replacing) {
      const oldEls = (store.state.elements || []).filter((e) => e && e.groupId === gid);
      const ob = boundsOf(oldEls, false);
      const nb = boundsOf(session.plan.elements, true);
      if (ob && nb) { spawnX = round1(ob.cx - nb.cx); spawnZ = round1(ob.cz - nb.cz); }
    } else if (typeof c.getSpawnX === 'function') {
      spawnX = round1(Number(c.getSpawnX(params.width)) || 0);
    } else {
      spawnX = nextSpawnX(store.state.elements || [], params.width);
    }
    const label = replacing ? t('aiF.undoFix') : t('aiF.undoAdd');
    store.pushUndo(label);
    let elements = Array.isArray(store.state.elements) ? store.state.elements : [];
    let groups = Array.isArray(store.state.groups) ? store.state.groups : [];
    if (replacing) {
      elements = elements.filter((e) => !e || e.groupId !== gid);
      groups = groups.filter((g) => !g || g.id !== gid);
    }
    mapped.forEach((e) => {
      e.transform.x = round1(e.transform.x + spawnX);
      e.transform.z = round1(e.transform.z + spawnZ);
    });
    store.state.elements = elements.concat(mapped);
    const kindKey = 'aiF.kind.' + (session.brief.kind || 'cabinet');
    const kindLabel = (i18n.t(kindKey) && i18n.t(kindKey) !== kindKey) ? i18n.t(kindKey) : (session.brief.kind || 'cabinet');
    const groupName = tf('aiF.groupName', { kind: kindLabel, w: round1(params.width), h: round1(params.height), d: round1(params.depth) });
    store.state.groups = groups.concat([{ id: gid, name: groupName, memberIds: mapped.map((e) => e.id), aiBrief: session.brief }]);
    store.setMultiSelect([]);
    store.setPickedGroup(true);
    const selEl = mapped.find((e) => e.type === 'panel') || mapped[0];
    store.setSelectedId(selEl.id);
    if (typeof c.setSelected === 'function') { try { c.setSelected(selEl.id); } catch (e) {} }
    if (typeof c.afterStateChange === 'function') { try { c.afterStateChange(); } catch (e) {} }
    else if (store.hooks && typeof store.hooks.afterStateChange === 'function') store.hooks.afterStateChange();
    if (typeof c.frameElements === 'function') { try { c.frameElements(mapped.map((e) => e.id)); } catch (e) {} }
    let drc = null;
    if (typeof c.runDRC === 'function') {
      try {
        const issues = c.runDRC() || [];
        let errors = 0, warnings = 0;
        issues.forEach((it) => { if (it && it.kind === 'error') errors++; else warnings++; });
        drc = { total: errors + warnings, errors, warnings, issues };
      } catch (e) {
        drc = { total: 0, errors: 0, warnings: 0, error: String((e && e.message) || e) };
      }
    }
    session.builtGid = gid;
    session.drc = drc;
    session.stage = 'built';
    session.appliedCount = mapped.length;
    return { ok: true, gid, elements: mapped, drc, replaced: replacing, count: mapped.length, spawnX, spawnZ };
  }

  function cancelPreview() {
    if (session.stage === 'preview') {
      session.stage = session.builtGid ? 'built' : 'idle';
    }
    return { ok: true };
  }

  function reset() {
    session = newSession();
    offlineFormOpen = true;
    return session;
  }

  function summarize() {
    return summarizePlan(session.plan, session.brief, resolveLang());
  }

  function getAlcoveFromProject() {
    if (typeof c.getAlcove === 'function') {
      try {
        const a = c.getAlcove();
        if (a && typeof a === 'object') {
          return { width: a.width != null ? a.width : null, height: a.height != null ? a.height : null, depth: a.depth != null ? a.depth : null, slopeDeg: a.slopeDeg != null ? a.slopeDeg : null };
        }
      } catch (e) {}
    }
    let room = null, slopeInfo = null;
    if (typeof c.getRoom === 'function') { try { room = c.getRoom(); } catch (e) {} }
    if (typeof c.getSlope === 'function') { try { slopeInfo = c.getSlope(); } catch (e) {} }
    return prefillAlcoveFromRoom(room, slopeInfo);
  }

  // ── Warstwa DOM ────────────────────────────────────────────────────────────────────────────

  function val(id) {
    const el = $(id);
    return el ? String(el.value == null ? '' : el.value).trim() : '';
  }
  function setVal(id, v) {
    const el = $(id);
    if (el) el.value = v == null ? '' : String(v);
  }
  function setStatus(msg, kind) {
    const el = $('aif-status');
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'pq-status' + (kind ? ' pq-status-' + kind : '');
  }
  function focusEl(id) {
    const el = $(id);
    if (el && el.focus) { try { el.focus(); } catch (e) {} }
  }
  function errorMessage(res) {
    const err = String((res && res.error) || '');
    if (err === 'http_401' || err === 'http_403') return tf('aiF.errAuth', { status: (res && res.status) || err.split('_')[1] });
    if (err === 'network') return t('aiF.errNetwork');
    if (err.indexOf('http_') === 0) return t('aiF.errGeneric');
    if (err === 'parse_error' || err === 'invalid_schema' || err === 'empty_response' || err === 'bad_api_json') return t('aiF.errParse');
    if (err === 'no_api_key') return t('aiF.needKey');
    if (err === 'read_only') return t('aiF.errReadOnly');
    if (err === 'no_plan' || err === 'empty_plan') return t('aiF.errNoPlan');
    if (err === 'no_text') return t('aiF.needText');
    return t('aiF.errGeneric');
  }
  function drcText(d) {
    if (!d) return t('aiF.drcUnavailable');
    if (d.error) return t('aiF.drcUnavailable');
    if (!d.total) return t('aiF.drcOk');
    return tf('aiF.drcIssues', { e: d.errors || 0, w: d.warnings || 0 });
  }

  const aiSettings = createAiSettingsUI({
    prefix: AI_SETTINGS_PREFIX, pq, t: (k) => i18n.t(k), esc,
    setStatus: (msg, kind) => setStatus(msg, kind),
    noApiKeyKey: 'aiF.needKey'
  });

  function openSettings(focusKey) {
    const adv = $('aif-advanced');
    if (adv) adv.open = true;
    if (focusKey) focusEl('aif-api-key');
  }

  function currentUiSettings() {
    if (!$('aif-api-key')) return pq.loadSettings();
    const saved = pq.saveSettings(aiSettings.readSettingsInputs());
    aiSettings.fillSettingsInputs(saved);
    return saved;
  }

  function readAlcoveInputs() {
    const w = val('aif-alc-w'), h = val('aif-alc-h'), d = val('aif-alc-d'), s = val('aif-alc-slope');
    if (!w && !h && !d && !s) return null;
    return { width: w || null, height: h || null, depth: d || null, slopeDeg: s || null };
  }

  function readFormInputs() {
    const f = {
      kind: val('aif-kind') || 'cabinet',
      width: val('aif-f-w'), height: val('aif-f-h'), depth: val('aif-f-d'),
      shelves: val('aif-f-shelves'), doors: val('aif-f-doors'), drawers: val('aif-f-drawers'),
      plinth: val('aif-f-plinth')
    };
    const back = $('aif-f-back');
    if (back) f.hasBack = !!back.checked;
    return f;
  }

  function renderQuestions() {
    const box = $('aif-questions');
    if (!box) return;
    const show = session.stage === 'ask' && session.questions.length > 0;
    box.classList.toggle('hidden', !show);
    if (!show) return;
    const ul = $('aif-questions-list');
    if (ul) ul.innerHTML = session.questions.map((q) => '<li>' + esc(String(q)) + '</li>').join('');
  }

  function renderErrors() {
    const box = $('aif-errors');
    if (!box) return;
    const show = session.stage === 'error' && ((session.errors && session.errors.length) || (session.questions && session.questions.length));
    box.classList.toggle('hidden', !show);
    if (!show) return;
    const ul = $('aif-errors-list');
    if (ul) {
      const items = (session.errors || []).map((e) => (e && e.msg) ? e.msg : String(e || ''));
      if (!items.length && session.questions.length) session.questions.forEach((q) => items.push(String(q)));
      ul.innerHTML = items.map((m) => '<li>' + esc(String(m)) + '</li>').join('');
    }
    const sug = $('aif-suggestions');
    if (sug) {
      const list = suggestionsForErrors(session.errors || []);
      sug.innerHTML = list.length
        ? '<div class="pq-meta-title">' + esc(t('aiF.suggestTitle')) + '</div><ul class="aif-list">' + list.map((s) => '<li>' + esc(t(s.key)) + '</li>').join('') + '</ul>'
        : '';
    }
  }

  function renderPreview() {
    const box = $('aif-preview');
    if (!box) return;
    const show = !!session.plan && (session.stage === 'preview' || session.stage === 'built');
    box.classList.toggle('hidden', !show);
    if (!show) return;
    const s = summarizePlan(session.plan, session.brief, resolveLang());
    const body = $('aif-preview-body');
    if (body && s) {
      const kindKey = 'aiF.kind.' + s.kind;
      const kindLabel = (i18n.t(kindKey) && i18n.t(kindKey) !== kindKey) ? i18n.t(kindKey) : s.kind;
      let html = '<div class="aif-rows">';
      html += '<div class="main">' + esc(tf('aiF.summaryMain', { kind: kindLabel, w: s.width, h: s.height, d: s.depth })) + '</div>';
      html += '<div>' + esc([tf('aiF.row.shelves', { n: s.shelves }), tf('aiF.row.doors', { n: s.doors }), tf('aiF.row.drawers', { n: s.drawers })].join(' · ')) + '</div>';
      html += '<div>' + esc([tf('aiF.row.hinges', { n: s.hinges }), tf('aiF.row.slides', { n: s.slides }), tf('aiF.row.pins', { n: s.shelfPins })].join(' · ')) + '</div>';
      html += '<div>' + esc([tf('aiF.row.confirmats', { n: s.confirmats }), tf('aiF.row.camLocks', { n: s.camLocks }), tf('aiF.row.back', { v: s.hasBack ? t('aiF.backYes') : t('aiF.backNo') }), tf('aiF.row.plinth', { n: s.plinth })].join(' · ')) + '</div>';
      html += '</div>';
      if (session.fixes && session.fixes.length) {
        html += '<div class="pq-meta-block"><div class="pq-meta-title">' + esc(t('aiF.fixesTitle')) + '</div><ul class="aif-list">' + session.fixes.map((f) => '<li>' + esc(String((f && f.msg) || '')) + '</li>').join('') + '</ul></div>';
      }
      if (session.warnings && session.warnings.length) {
        html += '<div class="pq-meta-block"><div class="pq-meta-title">' + esc(t('aiF.warningsTitle')) + '</div><ul class="aif-list">' + session.warnings.map((w) => '<li>' + esc(String(w)) + '</li>').join('') + '</ul></div>';
      }
      if (s.notes && s.notes.length) {
        html += '<div class="pq-meta-block"><div class="pq-meta-title">' + esc(t('aiF.notesTitle')) + '</div><ul class="aif-list">' + s.notes.map((n) => '<li>' + esc(String(n)) + '</li>').join('') + '</ul></div>';
      }
      body.innerHTML = html;
    }
    const canBuild = session.stage === 'preview';
    const bBtn = $('aif-build'), cBtn = $('aif-cancel-preview');
    if (bBtn) bBtn.classList.toggle('hidden', !canBuild);
    if (cBtn) cBtn.classList.toggle('hidden', !canBuild);
  }

  function renderResult() {
    const box = $('aif-result');
    if (!box) return;
    if (session.builtGid && session.stage === 'built' && session.drc !== null && session.drc !== undefined) {
      const parts = [tf('aiF.built', { n: session.appliedCount || 0 }), drcText(session.drc)];
      if (session.drc && session.drc.total) parts.push(t('aiF.drcHint'));
      box.innerHTML = '<div class="pq-meta-block"><div class="aif-rows"><div>' + esc(parts.join(' ')) + '</div></div></div>';
    } else {
      box.innerHTML = '';
    }
  }

  function uiHasKey() {
    const k = $('aif-api-key');
    if (k) return !!String(k.value || '').trim();
    try { const s = aiFurnitureSettings(); return !!String((s && s.apiKey) || '').trim(); } catch (e) { return false; }
  }
  function describeLabel() { return t(uiHasKey() ? 'aiF.describe' : 'aiF.describeNoKey'); }

  function render() {
    renderQuestions();
    renderErrors();
    renderPreview();
    renderResult();
    const form = $('aif-form');
    if (form) form.classList.toggle('hidden', !(session.offline || offlineFormOpen));
    const d = $('aif-describe');
    if (d && !uiBusy) d.textContent = describeLabel();
    const fb = $('aif-form-build');
    if (fb) fb.classList.toggle('hidden', !uiHasKey()); // S564: bez klucza jeden CTA (gorny „Zbuduj z formularza”); z kluczem formularz ma swoj przycisk
  }

  function setBusy(busy) {
    uiBusy = !!busy;
    ['aif-describe', 'aif-answer-send', 'aif-build', 'aif-fix-send', 'aif-form-build'].forEach((id) => {
      const el = $(id);
      if (el) el.disabled = !!busy;
    });
    const d = $('aif-describe');
    if (d) d.textContent = busy ? t('aiF.thinking') : describeLabel();
  }

  function handleResult(res) {
    if (!res) { setStatus(t('aiF.errGeneric'), 'error'); render(); return; }
    if (!res.ok) {
      if (res.error === 'no_api_key') {
        session.offline = true;
        offlineFormOpen = true;
        setStatus(t('aiF.needKey'), 'error');
        openSettings(false);
      } else {
        setStatus(errorMessage(res), 'error');
      }
      render();
      return;
    }
    if (res.action === 'ask') { setStatus(t('aiF.needAnswer'), 'info'); render(); return; }
    if (res.action === 'error') { setStatus(t('aiF.invalid'), 'error'); render(); return; }
    if (res.action === 'build') {
      if (res.applied) {
        setStatus(t('aiF.fixed') + ' ' + drcText(res.result && res.result.drc), 'ok');
      } else {
        setStatus(t('aiF.previewReady'), 'info');
      }
      render();
    }
  }

  async function onDescribe() {
    if (uiBusy) return;
    if (!uiHasKey() && !(await hasLocalAi(c.fetchImpl))) { onFormBuild(); return; } // S411/P2: bez klucza (i bez lokalnego AI) CTA buduje z formularza
    const text = val('aif-prompt');
    if (!text) { setStatus(t('aiF.needText'), 'error'); focusEl('aif-prompt'); return; }
    session.alcove = readAlcoveInputs();
    setBusy(true);
    setStatus(t('aiF.thinking'), 'info');
    try {
      const settings = currentUiSettings();
      const res = await describe(text, { apiKey: settings.apiKey, baseUrl: settings.baseUrl, model: settings.model, alcove: session.alcove });
      handleResult(res);
    } catch (e) {
      setStatus(t('aiF.errGeneric'), 'error');
    } finally {
      setBusy(false);
      render();
    }
  }

  async function onAnswer() {
    if (uiBusy) return;
    const a = val('aif-answer');
    if (!a) { setStatus(t('aiF.needAnswer'), 'error'); focusEl('aif-answer'); return; }
    setBusy(true);
    setStatus(t('aiF.thinking'), 'info');
    try {
      const settings = currentUiSettings();
      const res = await answer(a, { apiKey: settings.apiKey, baseUrl: settings.baseUrl, model: settings.model, alcove: session.alcove });
      if (res && res.ok) setVal('aif-answer', '');
      handleResult(res);
    } catch (e) {
      setStatus(t('aiF.errGeneric'), 'error');
    } finally {
      setBusy(false);
      render();
    }
  }

  async function onFix() {
    if (uiBusy) return;
    const f = val('aif-fix');
    if (!f) { setStatus(t('aiF.needFix'), 'error'); focusEl('aif-fix'); return; }
    setBusy(true);
    setStatus(t('aiF.fixing'), 'info');
    try {
      const settings = currentUiSettings();
      const res = await fix(f, { apiKey: settings.apiKey, baseUrl: settings.baseUrl, model: settings.model, alcove: session.alcove });
      if (res && res.ok) setVal('aif-fix', '');
      handleResult(res);
    } catch (e) {
      setStatus(t('aiF.errGeneric'), 'error');
    } finally {
      setBusy(false);
      render();
    }
  }

  function onBuild() {
    const res = applyPreview();
    if (!res.ok) {
      setStatus(errorMessage(res), 'error');
    } else {
      const kind = res.drc && res.drc.errors ? 'error' : (res.drc && res.drc.warnings ? 'info' : 'ok');
      setStatus(tf('aiF.built', { n: res.count }) + ' ' + drcText(res.drc), kind);
    }
    render();
  }

  function onFormBuild() {
    session.alcove = readAlcoveInputs();
    const res = buildFromForm(readFormInputs());
    handleResult(res);
  }

  function onAlcoveInput() {
    alcoveTouched = true;
    session.alcove = readAlcoveInputs();
  }

  function onAlcoveClear() {
    alcoveTouched = true;
    setVal('aif-alc-w', ''); setVal('aif-alc-h', ''); setVal('aif-alc-d', ''); setVal('aif-alc-slope', '');
    session.alcove = null;
    const info = $('aif-alcove-info');
    if (info) info.textContent = t('aiF.alcoveHint');
  }

  function applyFormDefaults() {
    if (!val('aif-kind')) setVal('aif-kind', 'cabinet');
    if (!val('aif-f-w')) setVal('aif-f-w', '800');
    if (!val('aif-f-h')) setVal('aif-f-h', '720');
    if (!val('aif-f-d')) setVal('aif-f-d', '500');
    if (!val('aif-f-shelves')) setVal('aif-f-shelves', '1');
    if (!val('aif-f-doors')) setVal('aif-f-doors', '2');
    if (!val('aif-f-drawers')) setVal('aif-f-drawers', '0');
    if (!val('aif-f-plinth')) setVal('aif-f-plinth', '0');
    const back = $('aif-f-back');
    if (back && back.checked === undefined) back.checked = true;
  }

  function applyAlcovePrefill() {
    const pv = getAlcoveFromProject();
    if (!pv) return;
    if (pv.width != null && pv.width !== '') setVal('aif-alc-w', pv.width);
    if (pv.height != null && pv.height !== '') setVal('aif-alc-h', pv.height);
    if (pv.depth != null && pv.depth !== '') setVal('aif-alc-d', pv.depth);
    if (pv.slopeDeg != null && pv.slopeDeg !== '') setVal('aif-alc-slope', pv.slopeDeg);
    if (pv.width != null || pv.height != null || pv.slopeDeg != null) {
      const info = $('aif-alcove-info');
      if (info) info.textContent = t('aiF.alcovePrefill');
    }
  }

  function bindUi() {
    uiBound = true;
    aiSettings.bindSettingsEvents();
    const on = (id, ev, fn) => {
      const el = $(id);
      if (el && el.addEventListener) el.addEventListener(ev, fn);
    };
    const describeBtn = $('aif-describe'); if (describeBtn) describeBtn.onclick = onDescribe;
    const answerBtn = $('aif-answer-send'); if (answerBtn) answerBtn.onclick = onAnswer;
    const buildBtn = $('aif-build'); if (buildBtn) buildBtn.onclick = onBuild;
    const cancelBtn = $('aif-cancel-preview'); if (cancelBtn) cancelBtn.onclick = () => { cancelPreview(); setStatus('', ''); render(); };
    const fixBtn = $('aif-fix-send'); if (fixBtn) fixBtn.onclick = onFix;
    const formBtn = $('aif-form-build'); if (formBtn) formBtn.onclick = onFormBuild;
    const clearBtn = $('aif-alcove-clear'); if (clearBtn) clearBtn.onclick = onAlcoveClear;
    const settingsBtn = $('aif-settings-link'); if (settingsBtn) settingsBtn.onclick = () => openSettings(true);
    const formToggle = $('aif-form-toggle');
    if (formToggle) formToggle.onclick = () => { offlineFormOpen = !offlineFormOpen; render(); };
    ['aif-alc-w', 'aif-alc-h', 'aif-alc-d', 'aif-alc-slope'].forEach((id) => on(id, 'input', onAlcoveInput));
    on('aif-prompt', 'keydown', (e) => { if (e && (e.ctrlKey || e.metaKey) && e.key === 'Enter') { if (e.preventDefault) e.preventDefault(); onDescribe(); } });
    on('aif-answer', 'keydown', (e) => { if (e && e.key === 'Enter') { if (e.preventDefault) e.preventDefault(); onAnswer(); } });
    on('aif-fix', 'keydown', (e) => { if (e && e.key === 'Enter') { if (e.preventDefault) e.preventDefault(); onFix(); } });
  }

  function open() {
    const ov = $('overlay-ai-furniture');
    if (!ov) return null;
    if (!uiBound) bindUi();
    aiSettings.fillSettingsInputs(pq.loadSettings());
    aiSettings.populateModelList(null);
    if (!formDefaultsDone) { applyFormDefaults(); formDefaultsDone = true; }
    if (!alcoveTouched) applyAlcovePrefill();
    // S619: zaznaczony mebel można od razu poprawić (pole „Popraw”).
    if (session.stage === 'idle' && session.stage !== 'built') {
      const sf = selectedFurnitureGroup();
      if (sf) {
        const loaded = loadExisting(sf.gid);
        if (loaded.ok) setStatus(t('aiF.existingLoaded').replace('{name}', sf.group.name || ''), 'info');
      }
    }
    offlineFormOpen = true; // S404: przy kazdym otwarciu pokaz formularz briefu
    render();
    ov.classList.remove('hidden');
    focusEl('aif-prompt');
    return ov;
  }

  function close() {
    const ov = $('overlay-ai-furniture');
    if (ov) ov.classList.add('hidden');
  }

  return {
    // czyste / sesja
    getState: () => session,
    reset,
    describe,
    answer,
    fix,
    buildFromForm,
    applyPreview,
    cancelPreview,
    summarize,
    getAlcoveFromProject,
    loadExisting,
    editExisting,
    briefFromText,
    // DOM
    open,
    close,
    render,
    _ui: { handleResult, readAlcoveInputs, readFormInputs }
  };
}
