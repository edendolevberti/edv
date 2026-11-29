// Renders the social share image (WhatsApp / Facebook / LinkedIn preview) → media/site/og.jpg (1200×630).
// Neon-glow ED logo on the site's dark background, with the brand fonts (Rubik + Google Sans).
// Usage: node tools/og.mjs   (needs Chrome or Edge; re-run after changing the name/tagline below)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'site.json'), 'utf8'));
const B = SITE.business;
const host = SITE.seo.origin.replace(/^https?:\/\//, '').replace(/\/$/, '');
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].filter(Boolean).find((c) => fs.existsSync(c));
if (!chrome) { console.error('Chrome/Edge not found. Set CHROME=<path>.'); process.exit(1); }

const LOGO = '<path d="M378 566h584l-92 160H378z"/><path d="M471 886h306l-92 160H471z"/><path d="M694 1147 1029 566h126a399.5 399.5 0 0 1 0 799H378v-160h777a239.5 239.5 0 0 0 0-479h-34L878 1147z"/>';
const tagline = ['בניית אתרים', 'חנויות דיגיטליות', 'גוגל לעסק שלי'];

const html = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@500;700&family=Rubik:wght@700;800&display=block" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0}
html,body{width:1200px;height:630px;overflow:hidden;background:#07080A}
body{position:relative;font-family:'Google Sans',sans-serif;color:#F3F6EF;display:grid;grid-template-columns:560px 1fr;align-items:center}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgb(196 255 61/.09) 1px,transparent 1px),linear-gradient(90deg,rgb(196 255 61/.09) 1px,transparent 1px);background-size:48px 48px;-webkit-mask-image:radial-gradient(ellipse 75% 85% at 72% 50%,#000 25%,transparent 78%)}
.blob{position:absolute;width:820px;height:820px;left:-60px;top:-95px;background:radial-gradient(circle,rgb(196 255 61/.30),rgb(196 255 61/.08) 40%,transparent 66%)}
.frame{position:absolute;inset:22px;border:1.5px solid rgb(196 255 61/.35);border-radius:30px;box-shadow:inset 0 0 40px rgb(196 255 61/.08),0 0 30px rgb(196 255 61/.12)}
.logo{grid-column:2;grid-row:1;justify-self:center;position:relative;width:470px}
.logo svg{width:100%;height:auto;display:block;color:#C4FF3D;overflow:visible;filter:drop-shadow(0 0 6px #C4FF3D) drop-shadow(0 0 22px rgb(196 255 61/.85)) drop-shadow(0 0 60px rgb(196 255 61/.55)) drop-shadow(0 0 120px rgb(196 255 61/.35))}
.logo svg path{fill:#E6FF9E}
.copy{grid-column:1;grid-row:1;position:relative;padding-inline-start:84px;display:grid;gap:22px;justify-items:start}
.eyebrow{direction:ltr;font:700 17px 'Google Sans';letter-spacing:.14em;text-transform:uppercase;color:#C4FF3D;text-shadow:0 0 14px rgb(196 255 61/.7)}
h1{font:800 96px/1 Rubik,sans-serif;letter-spacing:-.02em;text-shadow:0 0 30px rgb(255 255 255/.12)}
.role{font:700 30px Rubik,sans-serif;color:#C4FF3D;text-shadow:0 0 18px rgb(196 255 61/.6),0 0 42px rgb(196 255 61/.3)}
ul{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:10px;max-width:470px}
li{font:500 20px 'Google Sans';padding:8px 18px;border-radius:999px;border:1.5px solid #343A44;background:#111418;color:#D7DCD3}
.url{direction:ltr;font:700 21px 'Google Sans';color:#0A1000;background:#C4FF3D;padding:10px 24px;border-radius:999px;box-shadow:0 0 0 1px rgb(196 255 61/.6),0 0 26px rgb(196 255 61/.55),0 0 70px rgb(196 255 61/.25)}
</style></head><body>
<div class="grid"></div><div class="blob"></div><div class="frame"></div>
<div class="logo"><svg viewBox="378 566 1176 799" aria-hidden="true">${LOGO}</svg></div>
<div class="copy">
  <p class="eyebrow">${B.nameEn} · Digital Presence</p>
  <h1>${B.name}</h1>
  <p class="role">${B.role}</p>
  <ul>${tagline.map((t) => `<li>${t}</li>`).join('')}</ul>
  <p class="url">${host}</p>
</div>
</body></html>`;

const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  const out = path.join(ROOT, 'media', 'site', 'og.jpg');
  await page.screenshot({ path: out, type: 'jpeg', quality: 90 });
  console.log('Saved', path.relative(ROOT, out));
} finally { await browser.close(); }
