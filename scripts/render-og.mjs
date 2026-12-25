#!/usr/bin/env node
// Generuje baner Open Graph public/og-image.png (1200x630) ze zdjęciem kuchni z public/share/kuchnia/photo-1.jpg.
// Wymaga: npm i -D puppeteer-core + Chrome/Edge. Użycie: node scripts/render-og.mjs
import { launch } from 'puppeteer-core';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const BROWSER = [process.env.CHROME_PATH, process.env.EDGE_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((p) => existsSync(p));
if (!BROWSER) { console.error('Nie znaleziono Chrome/Edge (ustaw CHROME_PATH)'); process.exit(1); }

const photo = (await readFile(path.join(PUB, 'share/kuchnia/photo-1.jpg'))).toString('base64');
const icon = (await readFile(path.join(PUB, 'icons/app-192.png'))).toString('base64');
const html = `<!doctype html><html lang="pl"><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}
body{width:1200px;height:630px;overflow:hidden;background:#17181c;color:#e8e9ec;font-family:"Segoe UI",system-ui,Arial,sans-serif;position:relative}
.bg{position:absolute;inset:0;background:radial-gradient(circle at 8% 10%,#2b2f3a 0,#17181c 58%)}
.glow{position:absolute;right:-120px;bottom:-180px;width:620px;height:620px;border-radius:50%;background:radial-gradient(circle,rgba(224,163,59,.28) 0,rgba(224,163,59,0) 68%)}
.wrap{position:absolute;inset:0;display:flex;align-items:center;gap:42px;padding:52px 54px}
.left{width:555px;flex:0 0 555px}
.brand{display:flex;align-items:center;gap:14px;margin-bottom:26px}
.brand img{width:64px;height:64px;border-radius:15px;border:1px solid #3a3d47;background:#1e1f24}
.brand b{font-size:30px;letter-spacing:.4px}
.brand span{display:block;font-size:14px;color:#9aa0ad;font-weight:400;letter-spacing:.2px}
h1{font-size:56px;line-height:1.06;letter-spacing:-1.2px;font-weight:800}
h1 em{font-style:normal;color:#e0a33b}
.sub{margin-top:20px;font-size:22px;line-height:1.35;color:#cfd3db}
.pills{display:flex;gap:10px;flex-wrap:wrap;margin-top:26px}
.pill{padding:8px 14px;border-radius:999px;background:#1e1f24;border:1px solid #3a3d47;font-size:17px;color:#d5d8df}
.pill b{color:#e0a33b}
.url{margin-top:30px;font-size:23px;font-weight:700;color:#e0a33b;letter-spacing:.3px}
.right{flex:1;min-width:0;position:relative}
.frame{position:relative;border-radius:22px;overflow:hidden;border:2px solid #3a3d47;box-shadow:0 30px 80px rgba(0,0,0,.55);transform:rotate(-1.2deg)}
.frame img{display:block;width:100%;height:390px;object-fit:cover}
.tag{position:absolute;left:18px;bottom:18px;padding:9px 14px;border-radius:10px;background:rgba(23,24,28,.86);border:1px solid rgba(224,163,59,.55);font-size:16px;font-weight:600;color:#e8e9ec}
</style></head><body>
<div class="bg"></div><div class="glow"></div>
<div class="wrap">
  <div class="left">
    <div class="brand"><img src="data:image/png;base64,${icon}" alt=""><div><b>Stolarz</b><span>projektant mebli 3D w przeglądarce</span></div></div>
    <h1>Zaprojektuj meble <em>na wymiar</em> w 3D</h1>
    <p class="sub">Kuchnie, szafy przesuwne, komody — z listą części, rozkrojem płyt i wyceną.</p>
    <div class="pills">
      <span class="pill"><b>3D</b> w przeglądarce</span>
      <span class="pill"><b>DXF</b>/CNC</span>
      <span class="pill">lista części + wycena</span>
      <span class="pill"><b>0 zł</b>, bez rejestracji</span>
    </div>
    <div class="url">stolarz.app</div>
  </div>
  <div class="right">
    <div class="frame"><img src="data:image/jpeg;base64,${photo}" alt=""><div class="tag">Kuchnia na wymiar · projekt 3D</div></div>
  </div>
</div>
</body></html>`;

const browser = await launch({ executablePath: BROWSER, headless: true, args: ['--no-sandbox', '--hide-scrollbars', '--force-color-profile=srgb'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  const png = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 1200, height: 630 } });
  await writeFile(path.join(PUB, 'og-image.png'), png);
  console.log('og-image.png zapisany:', png.length, 'B');
} finally {
  await browser.close();
}
