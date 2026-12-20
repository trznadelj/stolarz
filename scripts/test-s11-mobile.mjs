#!/usr/bin/env node
// Test headless S11 - interfejs pod telefon (390x844, 412x915, 360x740) + brak regresji na desktopie 1280x720.
// Sprawdza: brak poziomego overflow, pasek gorny w 1-2 liniach, przyciski >=44 px, tryby pracy,
// arkusz "Wiecej narzedzi", panele boczne, okna pelnoekranowe, 3 edytory 2D (zakladki, dodanie, wymiar, wstawienie).
// Zrzuty: _dist/mobile_kuchnia.png, mobile_szafa.png, mobile_mebel.png (+ mobile_start/glowny/wiecej/panel/szablony).
import { launch } from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const CAND = [process.env.CHROME_PATH, process.env.BROWSER_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
const BROWSER = CAND.find((p) => existsSync(p));
if (!BROWSER) { console.error('Brak przegladarki'); process.exit(2); }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, '_dist');
try { mkdirSync(DIST, { recursive: true }); } catch (e) {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = false;
const check = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) failed = true; };

const browser = await launch({
  executablePath: BROWSER, headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=430,950']
});

async function newPage(vp, mobile) {
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.evaluateOnNewDocument(() => {
    try {
      localStorage.clear();
      localStorage.setItem('stolarz-intro-done', '1');
      localStorage.setItem('stolarz_profile', 'stolarz');
    } catch (e) {}
  });
  await page.setViewport({ width: vp.w, height: vp.h, deviceScaleFactor: vp.dsf || 1, isMobile: !!mobile, hasTouch: !!mobile });
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !!document.querySelector('#canvas') && document.querySelectorAll('.mode-btn').length >= 4, { timeout: 30000 });
  await page.waitForFunction(() => document.body.dataset.profile === 'stolarz' && document.querySelectorAll('#mode-select-mobile option').length >= 2, { timeout: 60000 });
  await sleep(2500);
  return { page, errs };
}

async function overflowInfo(page) {
  return page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    iw: window.innerWidth,
    bodySw: document.body.scrollWidth,
    topSw: document.getElementById('topbar').scrollWidth,
    topCw: document.getElementById('topbar').clientWidth
  }));
}
async function checkNoOverflow(page, label) {
  const o = await overflowInfo(page);
  check(o.sw <= o.iw + 1 && o.bodySw <= o.iw + 1, label + ': brak poziomego overflow (scrollWidth ' + o.sw + ' <= ' + o.iw + ')');
  check(o.topSw <= o.topCw + 1, label + ': pasek gorny bez przewijania w poziomie (' + o.topSw + ' <= ' + o.topCw + ')');
}

async function topbarInfo(page) {
  return page.evaluate(() => {
    const tb = document.getElementById('topbar');
    const tr = tb.getBoundingClientRect();
    const els = [...tb.querySelectorAll('button, select, input')].filter((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 && r.bottom <= tr.bottom + 1 && r.right <= window.innerWidth + 1;
    });
    return {
      height: Math.round(tr.height),
      items: els.map((el) => ({ id: el.id || el.className, tag: el.tagName, w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) }))
    };
  });
}

async function checkTopbar(page, label, expectMobile) {
  const info = await topbarInfo(page);
  if (expectMobile) {
    check(info.height <= 135, label + ': pasek gorny w 1-2 liniach (wys. ' + info.height + ' px)');
    const small = info.items.filter((it) => it.w < 44 || it.h < 44);
    check(small.length === 0, label + ': widoczne przyciski paska >= 44x44 px' + (small.length ? ' (' + JSON.stringify(small) + ')' : ''));
    const ids = info.items.map((it) => it.id);
    for (const need of ['btn-file', 'project-name', 'mode-select-mobile', 'view-btn', 'btn-undo', 'btn-redo', 'btn-more', 'btn-panel-left', 'btn-panel-right']) {
      check(ids.indexOf(need) >= 0, label + ': pasek zawiera #' + need);
    }
    check(ids.indexOf('grid-btn') < 0 && ids.indexOf('layer-btn') < 0 && ids.indexOf('assist-btn') < 0 && ids.indexOf('tool-move') < 0, label + ': siatka/warstwy/asysty/narzedzia ukryte w menu "..."');
  } else {
    check(info.height <= 60, label + ': pasek gorny na desktopie w 1 linii (wys. ' + info.height + ' px)');
    const ids = info.items.map((it) => it.id);
    check(ids.indexOf('mode-group') >= 0 ? true : await page.evaluate(() => getComputedStyle(document.getElementById('mode-group')).display !== 'none'), label + ': tryby na desktopie widoczne');
    check(ids.indexOf('mode-select-mobile') < 0, label + ': mobilny select trybow ukryty na desktopie');
  }
}

async function checkFullscreenOverlay(page, label, ovId) {
  const info = await page.evaluate((id) => {
    const ov = document.getElementById(id);
    const dlg = ov.querySelector('.dialog');
    const r = dlg ? dlg.getBoundingClientRect() : null;
    const close = ov.querySelector('.dialog-head .close');
    const cr = close ? close.getBoundingClientRect() : null;
    return {
      open: !ov.classList.contains('hidden'),
      w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0,
      iw: window.innerWidth, ih: window.innerHeight,
      cw: cr ? Math.round(cr.width) : 0, ch: cr ? Math.round(cr.height) : 0,
      ovSw: ov.scrollWidth, ovCw: ov.clientWidth,
      sw: document.documentElement.scrollWidth
    };
  }, ovId);
  check(info.open, label + ': okno otwarte');
  check(info.w >= info.iw - 1 && info.h >= info.ih - 1, label + ': pelny ekran (' + info.w + 'x' + info.h + ' / ' + info.iw + 'x' + info.ih + ')');
  check(info.cw >= 44 && info.ch >= 44, label + ': duzy przycisk zamkniecia (' + info.cw + 'x' + info.ch + ')');
  check(info.sw <= info.iw + 1 && info.ovSw <= info.ovCw + 2, label + ': brak poziomego overflow okna');
  return info;
}

async function runEditor(page, vp, kind, shotName) {
  const cfg = {
    kitchen: { open: '#btn-kitchen', insert: '#kt-insert', ov: 'overlay-kitchen', tabItems: '.kd-left', tabSet: '.kd-right', pal: '.kd-left .kt-pal-btn', dim: '#kt-sel-w', dimVal: '720', dimCheck: async () => page.evaluate(async () => { const kt = await import('/js/kitchen.js'); return kt.ensureKitchenRun().items[0].width; }), dimExpect: 720, count: async () => page.evaluate(async () => { const kt = await import('/js/kitchen.js'); return kt.ensureKitchenRun().items.length; }), groups: () => page.evaluate(async () => { const s = await import('/js/store.js'); return (s.state.groups || []).filter((g) => g.kitchenRun).length; }) },
    wardrobe: { open: '#btn-wardrobe-2d', insert: '#wd-insert', ov: 'overlay-wardrobe', tabItems: '.kd-right', tabSet: '.kd-left', pal: '.kd-right .wd-mod-add button[data-add="shelf"]', dim: '#wd-width', dimVal: '2600', dimCheck: async () => page.evaluate(async () => { const w = await import('/js/wardrobe.js'); return w.ensureWardrobeRun().width; }), dimExpect: 2600, count: async () => page.evaluate(async () => { const w = await import('/js/wardrobe.js'); const r = w.ensureWardrobeRun(); return r.sectionModules.reduce((a, x) => a + (x ? x.length : 0), 0); }), groups: () => page.evaluate(async () => { const s = await import('/js/store.js'); return (s.state.groups || []).filter((g) => g.wardrobeRun).length; }) },
    cabinet: { open: '#btn-cabinet', insert: '#cb-insert', ov: 'overlay-cabinet', tabItems: '.kd-right', tabSet: '.kd-left', pal: '.kd-right .kt-pal-btn[data-add-mod="shelf"]', dim: '#cb-width', dimVal: '1500', dimCheck: async () => page.evaluate(async () => { const c = await import('/js/cabinet.js'); return c.ensureCabinetConfig().width; }), dimExpect: 1500, count: async () => page.evaluate(async () => { const c = await import('/js/cabinet.js'); const cfg = c.ensureCabinetConfig(); return cfg.sections.reduce((a, s) => a + s.modules.length, 0); }), groups: () => page.evaluate(async () => { const s = await import('/js/store.js'); return (s.state.groups || []).filter((g) => g.cabinetRun).length; }) }
  }[kind];
  const label = kind + '@' + vp.w;
  await page.evaluate((sel) => { const b = document.querySelector(sel); if (b) b.click(); }, cfg.open);
  await sleep(700);
  const openInfo = await page.evaluate((ovId) => {
    const ov = document.getElementById(ovId);
    const ed = ov.querySelector('.kitchen-editor');
    const r = ed ? ed.getBoundingClientRect() : null;
    const tabs = [...ov.querySelectorAll('.kd-tab')].map((t) => ({ t: t.textContent, h: Math.round(t.getBoundingClientRect().height), w: Math.round(t.getBoundingClientRect().width), active: t.classList.contains('active') }));
    const cols = ['kd-left', 'kd-center', 'kd-right'].filter((c) => { const el = ov.querySelector('.' + c); return el && getComputedStyle(el).display !== 'none'; });
    const hint = ov.querySelector('.kd-mhint');
    const insertBtn = ov.querySelector('.kd-actions .primary');
    const ir = insertBtn ? insertBtn.getBoundingClientRect() : null;
    return {
      open: !ov.classList.contains('hidden'),
      w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0, iw: window.innerWidth, ih: window.innerHeight,
      tabs, cols, hint: hint ? getComputedStyle(hint).display : 'none',
      svg: !!ov.querySelector('.kd-canvas svg'),
      insertOk: !!(ir && ir.width >= 44 && ir.height >= 44 && ir.right <= window.innerWidth + 1 && ir.bottom <= window.innerHeight + 1),
      sw: document.documentElement.scrollWidth
    };
  }, cfg.ov);
  check(openInfo.open, label + ': edytor otwarty');
  check(openInfo.w >= openInfo.iw - 1 && openInfo.h >= openInfo.ih - 1, label + ': edytor na calym ekranie (' + openInfo.w + 'x' + openInfo.h + ')');
  check(openInfo.tabs.length === 3 && openInfo.tabs.every((t) => t.w >= 44 && t.h >= 44), label + ': 3 zakladki >= 44 px (' + openInfo.tabs.map((t) => t.t + ':' + t.w + 'x' + t.h).join(', ') + ')');
  check(openInfo.cols.length === 1 && openInfo.cols[0] === 'kd-center', label + ': start na zakladce Rysunek (widoczny tylko rysunek: ' + openInfo.cols.join(',') + ')');
  check(openInfo.svg, label + ': rysunek SVG widoczny');
  check(openInfo.hint !== 'none', label + ': krotka podpowiedz "co dalej" widoczna');
  check(openInfo.sw <= openInfo.iw + 1, label + ': brak poziomego overflow edytora');
  check(openInfo.insertOk, label + ': przycisk Wstaw widoczny i >= 44 px w dolnym pasku');
  if (shotName) await page.screenshot({ path: path.join(DIST, shotName) });

  // zakladka Elementy + dodanie elementu
  await page.evaluate((ovId) => document.querySelector('#' + ovId + ' .kd-tab[data-kdtab="items"]').click(), cfg.ov);
  await sleep(350);
  const before = await cfg.count();
  const itemsInfo = await page.evaluate(({ ovId, col }) => {
    const ov = document.getElementById(ovId);
    const c = ov.querySelector(col);
    const pal = ov.querySelector(col + ' .kt-pal-btn');
    const pr = pal ? pal.getBoundingClientRect() : null;
    return {
      colVisible: c && getComputedStyle(c).display !== 'none',
      palH: pr ? Math.round(pr.height) : 0,
      sw: document.documentElement.scrollWidth, iw: window.innerWidth
    };
  }, { ovId: cfg.ov, col: cfg.tabItems });
  check(itemsInfo.colVisible, label + ': zakladka Elementy pokazuje liste/palete');
  check(itemsInfo.palH >= 44, label + ': przycisk palety >= 44 px (h=' + itemsInfo.palH + ')');
  check(itemsInfo.sw <= itemsInfo.iw + 1, label + ': brak overflow na zakladce Elementy');
  await page.evaluate(({ ovId, pal }) => { const b = document.querySelector('#' + ovId + ' ' + pal); if (b) b.click(); }, { ovId: cfg.ov, pal: cfg.pal });
  await sleep(500);
  const after = await cfg.count();
  check(after > before, label + ': dodanie elementu dziala (' + before + ' -> ' + after + ')');

  // zakladka Ustawienia + zmiana wymiaru
  await page.evaluate((ovId) => document.querySelector('#' + ovId + ' .kd-tab[data-kdtab="settings"]').click(), cfg.ov);
  await sleep(350);
  const setInfo = await page.evaluate(({ ovId, col, dim }) => {
    const ov = document.getElementById(ovId);
    const c = ov.querySelector(col);
    const inp = ov.querySelector(dim);
    const cs = inp ? getComputedStyle(inp) : null;
    const r = inp ? inp.getBoundingClientRect() : null;
    return { colVisible: c && getComputedStyle(c).display !== 'none', hasInput: !!inp, h: r ? Math.round(r.height) : 0, font: cs ? parseFloat(cs.fontSize) : 0, sw: document.documentElement.scrollWidth, iw: window.innerWidth };
  }, { ovId: cfg.ov, col: cfg.tabSet, dim: cfg.dim });
  check(setInfo.colVisible, label + ': zakladka Ustawienia pokazuje wymiary');
  check(setInfo.hasInput && setInfo.h >= 44 && setInfo.font >= 16, label + ': pole wymiaru >= 44 px i czcionka >= 16 px (' + setInfo.h + ' px, ' + setInfo.font + ' px)');
  await page.evaluate(({ ovId, dim, val }) => {
    const inp = document.querySelector('#' + ovId + ' ' + dim);
    inp.value = val;
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  }, { ovId: cfg.ov, dim: cfg.dim, val: cfg.dimVal });
  await sleep(500);
  const dimNow = await cfg.dimCheck();
  check(Math.abs(Number(dimNow) - cfg.dimExpect) < 0.5, label + ': zmiana wymiaru zapisana w modelu (' + cfg.dimExpect + ' -> ' + dimNow + ')');
  await page.evaluate((ovId) => document.querySelector('#' + ovId + ' .kd-tab[data-kdtab="draw"]').click(), cfg.ov);
  await sleep(250);
  const backDraw = await page.evaluate((ovId) => document.querySelector('#' + ovId + ' .kd-body').classList.contains('kd-mtab-draw'), cfg.ov);
  check(backDraw, label + ': powrot na zakladke Rysunek');

  // zapis (Wstaw do projektu)
  const gBefore = await cfg.groups();
  await page.evaluate((sel) => document.querySelector(sel).click(), cfg.insert);
  await sleep(800);
  const afterSave = await page.evaluate((ovId) => document.getElementById(ovId).classList.contains('hidden'), cfg.ov);
  check(afterSave, label + ': zapis (Wstaw) zamyka edytor');
  const gAfter = await cfg.groups();
  check(gAfter > gBefore, label + ': elementy trafily do projektu (grupy ' + gBefore + ' -> ' + gAfter + ')');
}

try {
  for (const vp of [{ w: 390, h: 844, dsf: 2 }, { w: 412, h: 915, dsf: 2.625 }, { w: 360, h: 740, dsf: 2 }]) {
    const label = vp.w + 'x' + vp.h;
    const { page, errs } = await newPage(vp, true);
    await checkNoOverflow(page, label);
    await checkTopbar(page, label, true);
    const tap = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--tap').trim());
    check(parseInt(tap, 10) >= 44, label + ': --tap >= 44 px (' + tap + ')');

    // tryby pracy: Rzut / Mebel / Pokoj / Prezentacja
    for (const m of ['plan', 'construction', 'furniture', 'presentation']) {
      await page.evaluate((mode) => {
        const sel = document.getElementById('mode-select-mobile');
        sel.value = mode;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }, m);
      await sleep(350);
      await checkNoOverflow(page, label + ' tryb=' + m);
      const tb = await page.evaluate(() => {
        const r = document.getElementById('topbar').getBoundingClientRect();
        const items = [...document.querySelectorAll('#topbar button, #topbar select, #topbar input')].filter((el) => {
          const rr = el.getBoundingClientRect(); const cs = getComputedStyle(el);
          return cs.display !== 'none' && rr.width > 0 && rr.height > 0 && rr.bottom <= r.bottom + 1;
        }).map((el) => ({ id: el.id || el.className, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }));
        return { h: Math.round(r.height), active: document.querySelector('.mode-btn.active') && document.querySelector('.mode-btn.active').dataset.mode, small: items.filter((it) => it.w < 44 || it.h < 44), n: items.length };
      });
      check(tb.active === m, label + ' tryb=' + m + ': aktywny tryb zgodny');
      check(tb.h <= 135 && tb.small.length === 0 && tb.n >= 6, label + ' tryb=' + m + ': pasek 2 linie i przyciski >= 44 px');
    }
    await page.evaluate(() => { const sel = document.getElementById('mode-select-mobile'); sel.value = 'construction'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    await sleep(300);
    if (vp.w === 390) await page.screenshot({ path: path.join(DIST, 'mobile_glowny.png') });

    // arkusz "Wiecej narzedzi" (...)
    await page.evaluate(() => document.getElementById('btn-more').click());
    await sleep(450);
    const moreInfo = await page.evaluate(() => {
      const root = document.getElementById('mobile-more');
      const sheet = root.querySelector('.mobile-more-sheet');
      const r = sheet.getBoundingClientRect();
      const btns = [...root.querySelectorAll('button')].filter((b) => { const rr = b.getBoundingClientRect(); return rr.width > 0 && rr.height > 0 && getComputedStyle(b).display !== 'none'; });
      return { open: !root.classList.contains('hidden'), w: Math.round(r.width), h: Math.round(r.height), iw: innerWidth, ih: innerHeight, small: btns.filter((b) => b.getBoundingClientRect().height < 44 || b.getBoundingClientRect().width < 44).map((b) => b.id || b.className), sw: document.documentElement.scrollWidth };
    });
    check(moreInfo.open && moreInfo.w >= moreInfo.iw - 1, label + ': arkusz "Wiecej narzedzi" otwarty');
    check(moreInfo.h <= moreInfo.ih && moreInfo.h >= 200, label + ': arkusz miesci sie na ekranie (h=' + moreInfo.h + ')');
    check(moreInfo.small.length === 0, label + ': wszystkie przyciski arkusza >= 44 px' + (moreInfo.small.length ? ' (' + moreInfo.small.join(',') + ')' : ''));
    check(moreInfo.sw <= moreInfo.iw + 1, label + ': brak overflow przy otwartym arkuszu');
    if (vp.w === 390) await page.screenshot({ path: path.join(DIST, 'mobile_wiecej.png') });
    // siatka w arkuszu otwiera swoje opcje jako panel
    await page.evaluate(() => document.getElementById('grid-btn').click());
    await sleep(300);
    const gridOpen = await page.evaluate(() => { const m = document.getElementById('grid-menu'); const r = m.getBoundingClientRect(); return { open: !m.classList.contains('hidden'), right: Math.round(r.right), left: Math.round(r.left), iw: innerWidth, sw: document.documentElement.scrollWidth }; });
    check(gridOpen.open && gridOpen.right <= gridOpen.iw + 1 && gridOpen.left >= -1 && gridOpen.sw <= gridOpen.iw + 1, label + ': menu siatki w arkuszu miesci sie w ekranie');
    await page.evaluate(() => document.getElementById('mobile-more-close').click());
    await sleep(350);
    check(await page.evaluate(() => document.getElementById('mobile-more').classList.contains('hidden')), label + ': arkusz zamyka sie');

    // panele boczne
    await page.evaluate(() => document.getElementById('btn-panel-left').click());
    await sleep(400);
    const panel = await page.evaluate(() => {
      const l = document.getElementById('left');
      const r = l.getBoundingClientRect();
      const bd = document.getElementById('panel-backdrop');
      const close = document.getElementById('btn-toggle-left');
      const cr = close.getBoundingClientRect();
      const ctrls = [...l.querySelectorAll('button, input[type="text"], input[type="number"], select')].filter((el) => { const rr = el.getBoundingClientRect(); return rr.width > 0 && rr.height > 0 && !el.closest('details:not([open])'); });
      const bad = ctrls.filter((el) => el.getBoundingClientRect().height < 44 || (el.tagName === 'INPUT' || el.tagName === 'SELECT') && parseFloat(getComputedStyle(el).fontSize) < 16).map((el) => (el.id || el.textContent || el.tagName).trim().slice(0, 18) + ':' + Math.round(el.getBoundingClientRect().height));
      return { open: l.classList.contains('open'), w: Math.round(r.width), iw: innerWidth, bd: !bd.classList.contains('hidden') && getComputedStyle(bd).display !== 'none', cw: Math.round(cr.width), ch: Math.round(cr.height), bad, sw: document.documentElement.scrollWidth };
    });
    check(panel.open && panel.bd, label + ': lewy panel otwarty z backdropem');
    check(panel.w >= panel.iw * 0.88 - 2, label + ': lewy panel szuflada 88vw+ (' + panel.w + ' / ' + panel.iw + ')');
    check(panel.cw >= 44 && panel.ch >= 44, label + ': duzy X w panelu (' + panel.cw + 'x' + panel.ch + ')');
    check(panel.bad.length === 0, label + ': kontrolki panelu >= 44 px i czcionka >= 16 px' + (panel.bad.length ? ' (' + panel.bad.slice(0, 4).join(', ') + ')' : ''));
    check(panel.sw <= panel.iw + 1, label + ': brak overflow przy otwartym panelu');
    if (vp.w === 390) await page.screenshot({ path: path.join(DIST, 'mobile_panel.png') });
    await page.evaluate(() => document.getElementById('panel-backdrop').click());
    await sleep(350);
    check(await page.evaluate(() => !document.getElementById('left').classList.contains('open') && document.getElementById('panel-backdrop').classList.contains('hidden')), label + ': panel zamyka sie tapnieciem tla');
    await page.evaluate(() => document.getElementById('btn-panel-right').click());
    await sleep(350);
    const pr = await page.evaluate(() => ({ open: document.getElementById('right').classList.contains('open'), w: Math.round(document.getElementById('right').getBoundingClientRect().width), iw: innerWidth, sw: document.documentElement.scrollWidth }));
    check(pr.open && pr.w >= pr.iw * 0.88 - 2 && pr.sw <= pr.iw + 1, label + ': prawy panel otwarty (szuflada 88vw)');
    await page.evaluate(() => document.getElementById('btn-toggle-right').click());
    await sleep(300);
    check(await page.evaluate(() => !document.getElementById('right').classList.contains('open')), label + ': prawy panel zamyka sie przyciskiem X');

    // okna (pelny ekran)
    await page.evaluate(() => document.getElementById('btn-templates').click());
    await sleep(500);
    await checkFullscreenOverlay(page, label + ' Szablony', 'overlay-templates');
    if (vp.w === 390) await page.screenshot({ path: path.join(DIST, 'mobile_szablony.png') });
    const creatorCards = await page.evaluate(() => [...document.querySelectorAll('#tpl-creators .creator-card')].filter((b) => !b.classList.contains('hidden') && !b.classList.contains('profile-hidden')).map((b) => ({ id: b.id, h: Math.round(b.getBoundingClientRect().height), vis: b.getBoundingClientRect().width > 0 })));
    check(creatorCards.length >= 4 && creatorCards.every((c) => c.vis && c.h >= 44), label + ': karty kreatorow widoczne i >= 44 px (' + creatorCards.map((c) => c.id).join(',') + ')');
    await page.evaluate(() => document.querySelector('#overlay-templates .close').click());
    await sleep(300);

    await page.evaluate(() => document.getElementById('btn-room-presets').click());
    await sleep(500);
    await checkFullscreenOverlay(page, label + ' Przykłady', 'overlay-rooms');
    await page.evaluate(() => document.querySelector('#overlay-rooms .close').click());
    await sleep(250);

    await page.evaluate(() => { const b = document.querySelector('#rooms-grid #btn-room-new'); if (b) b.click(); else document.getElementById('btn-room-presets').click(); });
    await sleep(500);
    if (await page.evaluate(() => !!document.querySelector('#rooms-grid #btn-room-new'))) {
      await page.evaluate(() => document.getElementById('btn-room-presets').click());
      await sleep(300);
      await page.evaluate(() => { const b = document.querySelector('#rooms-grid #btn-room-new'); if (b) b.click(); });
      await sleep(400);
    }
    await checkFullscreenOverlay(page, label + ' Nowe pomieszczenie', 'overlay-room-new');
    await page.evaluate(() => document.querySelector('#overlay-room-new .close').click());
    await sleep(250);

    await page.evaluate(() => document.getElementById('btn-bom').click());
    await sleep(500);
    await checkFullscreenOverlay(page, label + ' BOM', 'overlay-bom');
    await page.evaluate(() => document.querySelector('#overlay-bom .close').click());
    await sleep(250);

    // 3 edytory 2D
    await runEditor(page, vp, 'kitchen', vp.w === 390 ? 'mobile_kuchnia.png' : null);
    await runEditor(page, vp, 'wardrobe', vp.w === 390 ? 'mobile_szafa.png' : null);
    await runEditor(page, vp, 'cabinet', vp.w === 390 ? 'mobile_mebel.png' : null);

    await checkNoOverflow(page, label + ' po testach');
    check(errs.length === 0, label + ': brak bledow JS' + (errs.length ? ' (' + errs.slice(0, 3).join(' | ') + ')' : ''));
    await page.close();
  }

  // ekran startowy na telefonie (bez pomijania intro)
  {
    const page = await browser.newPage();
    await page.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch (e) {} });
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => !!document.querySelector('#intro-profiles .profile-card'), { timeout: 30000 });
    await sleep(2000);
    const start = await page.evaluate(() => {
      const ov = document.getElementById('overlay-intro');
      const dlg = ov.querySelector('.dialog'); const r = dlg.getBoundingClientRect();
      const cards = [...ov.querySelectorAll('.start-card')].filter((c) => !c.classList.contains('hidden'));
      return { open: !ov.classList.contains('hidden'), w: Math.round(r.width), h: Math.round(r.height), iw: innerWidth, ih: innerHeight, cards: cards.map((c) => c.id), small: cards.filter((c) => c.getBoundingClientRect().height < 44).length, sw: document.documentElement.scrollWidth };
    });
    check(start.open && start.w >= start.iw - 1 && start.h >= start.ih - 1, '390 start: ekran startowy pelnoekranowy');
    check(start.sw <= start.iw + 1, '390 start: brak poziomego overflow');
    check(['btn-start-kuchnia', 'btn-start-szafa', 'btn-start-mebel', 'btn-start-pokoj', 'btn-start-rzut'].every((id) => start.cards.indexOf(id) >= 0), '390 start: 5 dużych kafli-akcji (' + start.cards.join(',') + ')');
    check(start.small === 0, '390 start: kafle >= 44 px');
    await page.screenshot({ path: path.join(DIST, 'mobile_start.png') });
    await page.close();
  }

  // desktop 1280x720 - bez regresji
  {
    const { page, errs } = await newPage({ w: 1280, h: 720, dsf: 1 }, false);
    await checkNoOverflow(page, 'desktop 1280');
    await checkTopbar(page, 'desktop 1280', false);
    const dt = await page.evaluate(() => {
      const tb = document.getElementById('topbar');
      const tr = tb.getBoundingClientRect();
      const items = [...tb.querySelectorAll('button, select, input')].filter((el) => { const rr = el.getBoundingClientRect(); const cs = getComputedStyle(el); return cs.display !== 'none' && rr.width > 0 && rr.height > 0 && rr.bottom <= tr.bottom + 1; });
      return { n: items.length, brand: getComputedStyle(document.querySelector('.brand')).display !== 'none', mobileHidden: getComputedStyle(document.getElementById('btn-panel-left')).display === 'none', panelLeft: getComputedStyle(document.getElementById('left')).position !== 'fixed', gridVisible: getComputedStyle(document.getElementById('grid-wrap')).display !== 'none' };
    });
    check(dt.brand && dt.mobileHidden && dt.panelLeft, 'desktop 1280: brand i panele stacjonarne jak dawniej');
    check(dt.gridVisible, 'desktop 1280: siatka/warstwy widoczne w pasku');
    // okno Szablony na desktopie: dialog wycentrowany, nie pelnoekranowy
    await page.evaluate(() => document.getElementById('btn-templates').click());
    await sleep(500);
    const dlg = await page.evaluate(() => { const d = document.querySelector('#overlay-templates .dialog'); const r = d.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), iw: innerWidth, ih: innerHeight }; });
    check(dlg.w < dlg.iw - 20 && dlg.h < dlg.ih - 20, 'desktop 1280: Szablony jako okno (nie pelny ekran) ' + dlg.w + 'x' + dlg.h);
    await page.evaluate(() => document.querySelector('#overlay-templates .close').click());
    await sleep(250);
    // edytory na desktopie: 3 kolumny, bez zakladek
    for (const [openSel, ovId, cols] of [['#btn-kitchen', 'overlay-kitchen', ['.kd-left', '.kd-center', '.kd-right']], ['#btn-wardrobe-2d', 'overlay-wardrobe', ['.kd-left', '.kd-center', '.kd-right']], ['#btn-cabinet', 'overlay-cabinet', ['.kd-left', '.kd-center', '.kd-right']]]) {
      await page.evaluate((s) => document.querySelector(s).click(), openSel);
      await sleep(600);
      const info = await page.evaluate(({ ovId, cols }) => {
        const ov = document.getElementById(ovId);
        const tabs = ov.querySelector('.kd-tabs');
        const vis = cols.map((c) => { const el = ov.querySelector(c); const r = el.getBoundingClientRect(); return { c, d: getComputedStyle(el).display, w: Math.round(r.width), x: Math.round(r.left) }; });
        return { tabsHidden: tabs && getComputedStyle(tabs).display === 'none', vis, sw: document.documentElement.scrollWidth, iw: innerWidth };
      }, { ovId, cols });
      check(info.tabsHidden && info.vis.every((v) => v.d !== 'none' && v.w > 150) && info.vis[0].x < info.vis[1].x && info.vis[1].x < info.vis[2].x, 'desktop 1280 ' + ovId + ': uklad 3 kolumn jak dawniej');
      check(info.sw <= info.iw + 1, 'desktop 1280 ' + ovId + ': brak overflow');
      await page.evaluate((id) => { const c = document.querySelector('#' + id + ' .kd-close'); if (c) c.click(); }, ovId);
      await sleep(300);
    }
    check(errs.length === 0, 'desktop 1280: brak bledow JS' + (errs.length ? ' (' + errs.slice(0, 3).join(' | ') + ')' : ''));
    await page.screenshot({ path: path.join(DIST, 'mobile_desktop_1280.png') });
    await page.close();
  }

  // prostota na desktopie: profile Dom i DIY maja mniej przyciskow, ale kafle kreatorow zostaja
  for (const prof of ['dom', 'diy']) {
    const page = await browser.newPage();
    await page.evaluateOnNewDocument((p) => { try { localStorage.clear(); localStorage.setItem('stolarz-intro-done', '1'); localStorage.setItem('stolarz_profile', p); } catch (e) {} }, prof);
    await page.setViewport({ width: 1280, height: 720 });
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => document.body.dataset.profile === 'dom' || document.body.dataset.profile === 'diy', { timeout: 30000 });
    await sleep(800);
    const s = await page.evaluate(() => {
      const vis = (id) => { const el = document.getElementById(id); return !!el && getComputedStyle(el).display !== 'none' && !el.classList.contains('profile-hidden'); };
      const tb = document.getElementById('topbar');
      return {
        profile: document.body.dataset.profile,
        hidden: ['tool-resize', 'tool-pencil', 'tool-measure', 'grid-wrap', 'layer-wrap', 'render-wrap', 'btn-cinema', 'btn-shot-png'].filter(vis),
        keepView: vis('view-btn') && vis('btn-undo') && vis('btn-redo'),
        tiles: ['btn-start-kuchnia', 'btn-start-szafa', 'btn-start-mebel', 'btn-start-pokoj'].filter((id) => !document.getElementById(id).classList.contains('hidden')),
        sw: document.documentElement.scrollWidth, iw: innerWidth, tbH: Math.round(tb.getBoundingClientRect().height)
      };
    });
    check(s.profile === prof, 'desktop profil ' + prof + ': aktywny');
    check(s.hidden.length === 0, 'desktop profil ' + prof + ': zaawansowane przyciski ukryte (' + s.hidden.join(',') + ')');
    check(s.keepView, 'desktop profil ' + prof + ': widok/cofnij/ponow zostaja');
    check(s.tiles.length >= 4, 'desktop profil ' + prof + ': kafle kreatorow dostepne (' + s.tiles.join(',') + ')');
    check(s.sw <= s.iw + 1 && s.tbH <= 60, 'desktop profil ' + prof + ': pasek 1 linia, brak overflow');
    await page.close();
  }
} catch (e) {
  console.error('FAIL wyjatek: ' + (e && e.stack || e));
  failed = true;
} finally {
  await browser.close();
}
console.log(failed ? '\nS11 MOBILE: FAIL' : '\nS11 MOBILE: OK');
process.exit(failed ? 1 : 0);
