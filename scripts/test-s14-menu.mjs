#!/usr/bin/env node
// Test headless S14 - hamburger menu w podmenu (drill-down): max 8 pozycji na ekran.
// Desktop 1280x720 + telefon 390x844: root <=8, kazda grupa <=8, Projekt->Historia szkicow,
// Warsztat->Kontrola, Pomoc->Jezyk, Wstecz, Esc, klik poza menu, profil dom, logowanie dynamiczne,
// menu miesci sie na telefonie, brak bledow konsoli/404.
// Zrzuty: _dist/menu_root.png, _dist/menu_warsztat.png, _dist/mobile_menu_root.png, _dist/mobile_menu_warsztat.png.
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

const ALL_IDS = ['btn-new', 'btn-open', 'btn-save', 'btn-restore-draft', 'btn-draft-history', 'btn-download', 'btn-fbx', 'btn-gltf', 'btn-cmd', 'btn-elevations', 'btn-bom', 'btn-cut-menu', 'btn-assembly-menu', 'btn-shop', 'btn-drc', 'btn-price-list-menu', 'btn-room-presets', 'btn-lang-menu', 'btn-profile-menu', 'btn-learn-menu', 'btn-help', 'btn-install-pwa', 'btn-login', 'btn-register', 'btn-logout'];

const browser = await launch({
  executablePath: BROWSER, headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=1300,900']
});
const errors = [];
const badResponses = [];

async function newPage(vp, label) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(label + ': pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(label + ': console: ' + m.text()); });
  page.on('response', (res) => { if (res.status() >= 400) badResponses.push(label + ': ' + res.status() + ' ' + res.url()); });
  await page.evaluateOnNewDocument(() => {
    try {
      localStorage.clear();
      localStorage.setItem('stolarz-intro-done', '1');
      localStorage.setItem('stolarz_profile', 'stolarz');
      localStorage.setItem('stolarz_draft', JSON.stringify({ name: 'test', elements: [] }));
      localStorage.setItem('stolarz_draft_hist', JSON.stringify([{ t: Date.now(), name: 'test', data: JSON.stringify({ name: 'test', elements: [] }) }]));
    } catch (e) {}
  });
  await page.setViewport({ width: vp.w, height: vp.h, deviceScaleFactor: vp.dsf || 1, isMobile: !!vp.mobile, hasTouch: !!vp.mobile });
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !!document.querySelector('#canvas') && document.querySelectorAll('.mode-btn').length >= 4, { timeout: 30000 });
  await page.waitForFunction(() => document.body.dataset.profile === 'stolarz' && !!document.getElementById('file-menu') && !!document.querySelector('#file-menu .fm-group-btn'), { timeout: 60000 });
  await sleep(2200);
  return page;
}

async function menuState(page) {
  return page.evaluate(() => {
    const m = document.getElementById('file-menu');
    const open = !m.classList.contains('hidden');
    const view = m.querySelector('[data-fm-view]:not(.hidden)');
    const vis = (el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    };
    const items = view ? [...view.querySelectorAll('button, .file-item')].filter((el) => !el.hasAttribute('data-fm-back') && vis(el)) : [];
    const rootGroups = [...m.querySelectorAll('.fm-group-btn')].filter(vis);
    const r = m.getBoundingClientRect();
    return {
      open, view: view ? view.getAttribute('data-fm-view') : null,
      count: items.length,
      ids: items.map((el) => el.id || el.className || (el.textContent || '').trim()),
      labels: items.map((el) => (el.textContent || '').trim()),
      minRowH: items.length ? Math.min.apply(null, items.map((el) => Math.round(el.getBoundingClientRect().height))) : 0,
      rootGroupCount: rootGroups.length,
      rootGroupLabels: rootGroups.map((b) => b.textContent.trim()),
      rootGroupData: rootGroups.map((b) => b.dataset.fmGroup),
      rect: { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height), w: Math.round(r.width) },
      scrollH: m.scrollHeight, clientH: m.clientHeight,
      aria: document.getElementById('btn-file').getAttribute('aria-expanded'),
      role: m.getAttribute('role'),
      docScrollH: document.documentElement.scrollHeight, iw: window.innerWidth, ih: window.innerHeight
    };
  });
}

async function openRoot(page) {
  const hidden = await page.evaluate(() => document.getElementById('file-menu').classList.contains('hidden'));
  if (hidden) await page.evaluate(() => document.getElementById('btn-file').click());
  await sleep(120);
  // wroc do rootu jesli trzeba
  await page.evaluate(() => { const m = document.getElementById('file-menu'); if (m.dataset.view && m.dataset.view !== 'root') { const b = m.querySelector('[data-fm-view]:not(.hidden) [data-fm-back]'); if (b) b.click(); } });
  await sleep(80);
}
async function clickGroup(page, g) {
  await page.evaluate((grp) => { const b = document.querySelector('#file-menu .fm-group-btn[data-fm-group="' + grp + '"]'); if (b) b.click(); }, g);
  await sleep(120);
}
async function isVisible(page, sel) {
  return page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return false;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
  }, sel);
}

try {
  // ===================== DESKTOP 1280x720 =====================
  const page = await newPage({ w: 1280, h: 720, label: 'desktop' }, 'desktop');

  // zachowane wszystkie id przyciskow (26) + brak kreatorow w #file-menu (S8)
  const idInfo = await page.evaluate((ids) => {
    const missing = ids.filter((id) => !document.querySelector('#file-menu #' + id));
    const creators = [...document.querySelectorAll('#file-menu #btn-kitchen, #file-menu #btn-kitchen-resume, #file-menu #btn-wardrobe-2d, #file-menu #btn-wardrobe-wizard, #file-menu #btn-cabinet, #file-menu #btn-start-kuchnia, #file-menu #btn-start-szafa')].length;
    return { missing, creators };
  }, ALL_IDS);
  check(idInfo.missing.length === 0, 'desktop: wszystkie 26 dotychczasowych id w #file-menu (brak: ' + idInfo.missing.join(',') + ')');
  check(idInfo.creators === 0, 'desktop: brak kreatorow w #file-menu (S8)');

  await openRoot(page);
  let st = await menuState(page);
  check(st.open && st.view === 'root', 'desktop: hamburger otwiera root menu');
  check(st.role === 'menu', 'desktop: #file-menu ma role=menu');
  check(st.aria === 'true', 'desktop: #btn-file aria-expanded=true po otwarciu');
  check(st.count >= 4 && st.count <= 8, 'desktop: root ma <=8 widocznych pozycji (' + st.count + ': ' + st.labels.join(' | ') + ')');
  check(st.rootGroupCount >= 4 && st.rootGroupCount <= 8, 'desktop: root ma 4-8 grup (' + st.rootGroupCount + ')');
  check(st.rootGroupLabels.some((l) => /Projekt/.test(l)) && st.rootGroupLabels.some((l) => /Eksport/.test(l)) && st.rootGroupLabels.some((l) => /Warsztat/.test(l)) && st.rootGroupLabels.some((l) => /Pomoc/.test(l)) && st.rootGroupLabels.some((l) => /Konto/.test(l)), 'desktop: etykiety grup PL (' + st.rootGroupLabels.join(', ') + ')');
  check(st.rect.h <= 620 && st.rect.h < 600, 'desktop: menu kompaktowe, nie 2 ekrany (wys. ' + st.rect.h + ' px)');
  await page.screenshot({ path: path.join(DIST, 'menu_root.png') });
  check(existsSync(path.join(DIST, 'menu_root.png')), 'zrzut _dist/menu_root.png');

  // kazda grupa: <=8 pozycji, Wstecz dziala
  const groups = await page.evaluate(() => [...document.querySelectorAll('#file-menu .fm-group-btn')].map((b) => b.dataset.fmGroup));
  for (const g of groups) {
    await openRoot(page);
    await clickGroup(page, g);
    const gs = await menuState(page);
    check(gs.open && gs.view === g, 'desktop: grupa "' + g + '" otwiera podmenu');
    check(gs.count > 0 && gs.count <= 8, 'desktop: podmenu "' + g + '" ma <=8 widocznych pozycji (' + gs.count + ')');
    const hasBack = await page.evaluate(() => {
      const v = document.querySelector('#file-menu [data-fm-view]:not(.hidden)');
      const b = v && v.querySelector('[data-fm-back]');
      if (!b) return false;
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && /Wstecz/.test(b.textContent);
    });
    check(hasBack, 'desktop: podmenu "' + g + '" ma widoczny przycisk Wstecz');
    await page.evaluate(() => document.querySelector('#file-menu [data-fm-view]:not(.hidden) [data-fm-back]').click());
    await sleep(100);
    const bs = await menuState(page);
    check(bs.open && bs.view === 'root', 'desktop: Wstecz z "' + g + '" wraca do rootu');
  }

  // zrzut warsztatu
  await openRoot(page);
  await clickGroup(page, 'workshop');
  await sleep(150);
  await page.screenshot({ path: path.join(DIST, 'menu_warsztat.png') });
  check(existsSync(path.join(DIST, 'menu_warsztat.png')), 'zrzut _dist/menu_warsztat.png');

  // drill: Projekt -> Historia szkicow
  await openRoot(page);
  await clickGroup(page, 'project');
  check(await isVisible(page, '#btn-draft-history'), 'desktop: Historia szkicow widoczna w podmenu Projekt');
  await page.evaluate(() => document.getElementById('btn-draft-history').click());
  await sleep(250);
  let r1 = await page.evaluate(() => ({
    menuHidden: document.getElementById('file-menu').classList.contains('hidden'),
    ov: !document.getElementById('overlay-draft-history').classList.contains('hidden'),
    view: document.getElementById('file-menu').dataset.view
  }));
  check(r1.menuHidden && r1.ov, 'desktop: Projekt->Historia szkicow zamyka menu i otwiera overlay');
  check(r1.view === 'root', 'desktop: stan podmenu zresetowany po kliknieciu pozycji');
  await page.evaluate(() => document.getElementById('overlay-draft-history').classList.add('hidden'));

  // drill: Warsztat -> Kontrola (DRC)
  await openRoot(page);
  await clickGroup(page, 'workshop');
  check(await isVisible(page, '#btn-drc'), 'desktop: Kontrola widoczna w podmenu Warsztat');
  await page.evaluate(() => document.getElementById('btn-drc').click());
  await sleep(300);
  const r2 = await page.evaluate(() => ({
    menuHidden: document.getElementById('file-menu').classList.contains('hidden'),
    ov: !document.getElementById('overlay-drc').classList.contains('hidden')
  }));
  check(r2.menuHidden && r2.ov, 'desktop: Warsztat->Kontrola zamyka menu i otwiera DRC');
  await page.evaluate(() => document.getElementById('overlay-drc').classList.add('hidden'));

  // drill: Pomoc -> Jezyk
  await openRoot(page);
  await clickGroup(page, 'help');
  check(await isVisible(page, '#btn-lang-menu'), 'desktop: Jezyk widoczny w podmenu Pomoc');
  await page.evaluate(() => document.getElementById('btn-lang-menu').click());
  await sleep(250);
  const r3 = await page.evaluate(() => ({
    menuHidden: document.getElementById('file-menu').classList.contains('hidden'),
    ov: !document.getElementById('overlay-lang').classList.contains('hidden')
  }));
  check(r3.menuHidden && r3.ov, 'desktop: Pomoc->Jezyk zamyka menu i otwiera overlay jezyka');
  await page.evaluate(() => document.getElementById('overlay-lang').classList.add('hidden'));

  // Esc: najpierw Wstecz, potem zamkniecie
  await openRoot(page);
  await clickGroup(page, 'export');
  await page.keyboard.press('Escape');
  await sleep(120);
  let esc1 = await menuState(page);
  check(esc1.open && esc1.view === 'root', 'desktop: Esc w podmenu wraca do rootu (nie zamyka)');
  await page.keyboard.press('Escape');
  await sleep(120);
  let esc2 = await menuState(page);
  check(!esc2.open && esc2.aria === 'false', 'desktop: Esc w root zamyka menu i aria-expanded=false');

  // klik poza menu zamyka
  await openRoot(page);
  await clickGroup(page, 'workshop');
  await page.mouse.click(700, 420);
  await sleep(150);
  const out = await menuState(page);
  check(!out.open, 'desktop: klik poza menu zamyka menu');

  // logowanie dynamiczne
  await page.evaluate(async () => { const s = await import('/js/store.js'); s.setUser('test-token', 'jan'); });
  await sleep(200);
  await openRoot(page);
  await clickGroup(page, 'account');
  const accLogged = await menuState(page);
  check(accLogged.count <= 8, 'desktop: podmenu Konto <=8 pozycji po zalogowaniu (' + accLogged.count + ')');
  check((await isVisible(page, '#btn-logout')) && !(await isVisible(page, '#btn-login')) && !(await isVisible(page, '#btn-register')), 'desktop: zalogowany -> widoczny Wyloguj, ukryte Zaloguj/Rejestracja');
  await page.evaluate(() => document.getElementById('file-menu').classList.add('hidden'));
  await page.evaluate(async () => { const s = await import('/js/store.js'); s.setUser(null, null); });
  await page.evaluate(async () => { try { localStorage.removeItem('stolarz_token'); localStorage.removeItem('stolarz_user'); } catch (e) {} });
  await sleep(200);
  await openRoot(page);
  await clickGroup(page, 'account');
  const accOut = await menuState(page);
  check((await isVisible(page, '#btn-login')) && (await isVisible(page, '#btn-register')) && !(await isVisible(page, '#btn-logout')), 'desktop: niezalogowany -> widoczne Zaloguj/Rejestracja, ukryty Wyloguj');
  check(accOut.count <= 8, 'desktop: podmenu Konto <=8 pozycji niezalogowany (' + accOut.count + ')');
  await page.evaluate(() => document.getElementById('file-menu').classList.add('hidden'));

  // profil dom ukrywa wlasciwe pozycje
  await page.evaluate(() => { const b = document.querySelector('#profile-grid .profile-card[data-profile="dom"]'); if (b) b.click(); });
  await sleep(300);
  const domProfile = await page.evaluate(() => document.body.dataset.profile);
  check(domProfile === 'dom', 'desktop: przelaczenie profilu na dom');
  await openRoot(page);
  st = await menuState(page);
  check(st.count <= 8 && st.rootGroupCount >= 4, 'desktop: profil dom -> root nadal <=8 pozycji (' + st.count + ')');
  await clickGroup(page, 'workshop');
  const domW = await menuState(page);
  check(domW.count > 0 && domW.count <= 8, 'desktop: profil dom -> Warsztat <=8 (' + domW.count + ')');
  check(!(await isVisible(page, '#btn-drc')) && !(await isVisible(page, '#btn-bom')) && (await isVisible(page, '#btn-elevations')), 'desktop: profil dom ukrywa DRC/BOM w Warsztacie, zostawia Elewacje');
  check(await page.evaluate(() => !!document.getElementById('btn-drc')), 'desktop: ukryte pozycje nadal istnieja w DOM (id zachowane)');
  await page.evaluate(() => document.querySelector('#file-menu [data-fm-view]:not(.hidden) [data-fm-back]').click());
  await sleep(100);
  await clickGroup(page, 'export');
  check(!(await isVisible(page, '#btn-fbx')) && !(await isVisible(page, '#file-import-label')) && (await isVisible(page, '#btn-download')), 'desktop: profil dom ukrywa FBX/Wgraj w Eksporcie');
  await page.evaluate(() => document.querySelector('#file-menu [data-fm-view]:not(.hidden) [data-fm-back]').click());
  await sleep(100);
  await clickGroup(page, 'help');
  check(!(await isVisible(page, '#btn-learn-menu')) && !(await page.$('#btn-vr')) && (await isVisible(page, '#btn-lang-menu')), 'desktop: profil dom ukrywa Tryb nauki (VR/AR usuniete z Pomocy w S272)');
  await page.evaluate(() => document.getElementById('file-menu').classList.add('hidden'));
  // pusta grupa (wszystkie pozycje ukryte) znika z rootu
  await page.evaluate(() => {
    document.querySelectorAll('#file-menu [data-fm-view="export"] .file-menu-group button, #file-menu [data-fm-view="export"] .file-menu-group .file-item').forEach((el) => el.classList.add('profile-hidden'));
  });
  await sleep(150);
  const hiddenGroup = await page.evaluate(() => {
    const b = document.querySelector('#file-menu .fm-group-btn[data-fm-group="export"]');
    const r = b.getBoundingClientRect();
    return { hidden: b.classList.contains('profile-hidden'), visible: r.width > 0 && r.height > 0 };
  });
  check(hiddenGroup.hidden && !hiddenGroup.visible, 'desktop: grupa bez widocznych pozycji jest ukryta w root');
  // przywroc profil stolarz
  await page.evaluate(() => { const b = document.querySelector('#profile-grid .profile-card[data-profile="stolarz"]'); if (b) b.click(); });
  await sleep(300);
  const restored = await page.evaluate(() => ({ prof: document.body.dataset.profile, exportVisible: !document.querySelector('#file-menu .fm-group-btn[data-fm-group="export"]').classList.contains('profile-hidden') }));
  check(restored.prof === 'stolarz' && restored.exportVisible, 'desktop: powrot profilu stolarz przywraca grupe Eksport');

  // ===================== MOBILE 390x844 =====================
  const mpage = await newPage({ w: 390, h: 844, mobile: true, label: 'mobile' }, 'mobile');
  await openRoot(mpage);
  let ms = await menuState(mpage);
  check(ms.open && ms.view === 'root', 'mobile 390x844: hamburger otwiera root menu');
  check(ms.count >= 4 && ms.count <= 8, 'mobile: root <=8 widocznych pozycji (' + ms.count + ')');
  check(ms.rect.left >= -1 && ms.rect.right <= ms.iw + 1 && ms.rect.top >= -1 && ms.rect.bottom <= ms.ih + 1, 'mobile: menu miesci sie w ekranie (rect ' + JSON.stringify(ms.rect) + ', ekran ' + ms.iw + 'x' + ms.ih + ')');
  check(ms.docScrollH <= ms.ih + 1, 'mobile: otwarcie menu nie przewija calego ekranu (doc ' + ms.docScrollH + ' <= ' + ms.ih + ')');
  check(ms.scrollH <= ms.clientH + 2, 'mobile: root menu bez przewijania wewnetrznego (' + ms.scrollH + ' <= ' + ms.clientH + ')');
  check(ms.minRowH >= 44, 'mobile: wiersze root >=44 px (min ' + ms.minRowH + ')');
  await mpage.screenshot({ path: path.join(DIST, 'mobile_menu_root.png') });
  check(existsSync(path.join(DIST, 'mobile_menu_root.png')), 'zrzut _dist/mobile_menu_root.png');

  await clickGroup(mpage, 'workshop');
  ms = await menuState(mpage);
  check(ms.open && ms.view === 'workshop' && ms.count > 0 && ms.count <= 8, 'mobile: Warsztat <=8 widocznych pozycji (' + ms.count + ')');
  check(ms.rect.left >= -1 && ms.rect.right <= ms.iw + 1 && ms.rect.top >= -1 && ms.rect.bottom <= ms.ih + 1, 'mobile: podmenu Warsztat miesci sie w ekranie (rect ' + JSON.stringify(ms.rect) + ')');
  check(ms.scrollH <= ms.clientH + 2, 'mobile: podmenu Warsztat bez przewijania wewnetrznego (' + ms.scrollH + ' <= ' + ms.clientH + ')');
  check(ms.minRowH >= 44, 'mobile: wiersze Warsztatu >=44 px (min ' + ms.minRowH + ')');
  await mpage.screenshot({ path: path.join(DIST, 'mobile_menu_warsztat.png') });
  check(existsSync(path.join(DIST, 'mobile_menu_warsztat.png')), 'zrzut _dist/mobile_menu_warsztat.png');

  // mobile: Wstecz + Esc + klik poza
  await mpage.evaluate(() => document.querySelector('#file-menu [data-fm-view]:not(.hidden) [data-fm-back]').click());
  await sleep(100);
  ms = await menuState(mpage);
  check(ms.view === 'root' && ms.open, 'mobile: Wstecz wraca do rootu');
  await clickGroup(mpage, 'help');
  await mpage.keyboard.press('Escape');
  await sleep(100);
  ms = await menuState(mpage);
  check(ms.view === 'root' && ms.open, 'mobile: Esc w podmenu wraca do rootu');
  await mpage.keyboard.press('Escape');
  await sleep(100);
  ms = await menuState(mpage);
  check(!ms.open, 'mobile: Esc w root zamyka menu');
  await openRoot(mpage);
  await mpage.mouse.click(200, 120);
  await sleep(150);
  ms = await menuState(mpage);
  check(!ms.open, 'mobile: klik poza menu zamyka menu');

  // mobile: dynamiczne logowanie
  await mpage.evaluate(async () => { const s = await import('/js/store.js'); s.setUser('t', 'ola'); });
  await sleep(150);
  await openRoot(mpage);
  await clickGroup(mpage, 'account');
  check((await isVisible(mpage, '#btn-logout')) && !(await isVisible(mpage, '#btn-login')), 'mobile: zalogowany -> Wyloguj zamiast Zaloguj/Rejestracja');
  await mpage.evaluate(() => document.getElementById('file-menu').classList.add('hidden'));
  await mpage.evaluate(async () => { const s = await import('/js/store.js'); s.setUser(null, null); try { localStorage.removeItem('stolarz_token'); localStorage.removeItem('stolarz_user'); } catch (e) {} });
  await sleep(150);

  // bledy konsoli / 404
  await sleep(300);
  check(errors.length === 0, 'brak bledow konsoli/pageerror (' + errors.length + ')' + (errors.length ? ' :: ' + errors.slice(0, 5).join(' | ') : ''));
  check(badResponses.length === 0, 'brak odpowiedzi 4xx/5xx (' + badResponses.length + ')' + (badResponses.length ? ' :: ' + badResponses.slice(0, 5).join(' | ') : ''));
} catch (e) {
  console.error('WYJATEK: ' + (e && e.stack || e));
  failed = true;
} finally {
  await browser.close().catch(() => {});
}

console.log(failed ? 'S14 FAIL' : 'S14 OK');
process.exit(failed ? 1 : 0);
