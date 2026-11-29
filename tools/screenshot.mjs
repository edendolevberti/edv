// Takes desktop + mobile screenshots of the projects in data/projects.json
// and saves them to media/projects/<slug>-desktop.png and <slug>-mobile.png.
// Usage:  node tools/screenshot.mjs            → only projects that don't have screenshots yet
//         node tools/screenshot.mjs barbike    → (re)take only this project
//         node tools/screenshot.mjs --all      → retake everything
//         node tools/screenshot.mjs slug --url=http://…  → load another address (e.g. before HTTPS works)
// Uses your installed Google Chrome or Microsoft Edge (set CHROME=<path> to override).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'media', 'projects');
const projects = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'projects.json'), 'utf8')).projects;

const chrome = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].filter(Boolean).find((c) => fs.existsSync(c));
if (!chrome) { console.error('Chrome/Edge not found. Set CHROME=<path to browser>.'); process.exit(1); }

const args = process.argv.slice(2);
const all = args.includes('--all');
const only = args.filter((a) => !a.startsWith('--'));
const urlArg = (args.find((a) => a.startsWith('--url=')) || '').slice(6); // e.g. --url=http://site (when HTTPS isn't ready yet)
fs.mkdirSync(OUT, { recursive: true });

const VIEWS = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1 },
  mobile: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

// Hide cookie banners / chat bubbles so they don't cover the screenshot (nothing is clicked or accepted)
const HIDE_OVERLAYS = () => {
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
    const r = el.getBoundingClientRect();
    const t = (el.innerText || '').slice(0, 400);
    if (/cookie|עוגיות|פרטיות|privacy/i.test(t) && r.top > 80) el.style.setProperty('display', 'none', 'important');
  }
};

const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--hide-scrollbars', '--lang=he-IL', ...(urlArg.startsWith('http:') ? ['--disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable,HttpsFirstModeV2ForTypicallySecureUsers'] : [])] });
try {
  for (const p of projects) {
    if (only.length ? !only.includes(p.slug) : p.hidden) continue;
    for (const [kind, viewport] of Object.entries(VIEWS)) {
      const file = path.join(OUT, `${p.slug}-${kind}.png`);
      if (fs.existsSync(file) && !all && !only.length) continue;
      process.stdout.write(`${p.slug} (${kind})… `);
      const page = await browser.newPage();
      try {
        await page.setViewport(viewport);
        if (viewport.isMobile) await page.setUserAgent(MOBILE_UA);
        await page.goto(urlArg || p.url, { waitUntil: 'networkidle2', timeout: 45000 });
        await new Promise((r) => setTimeout(r, 2500)); // let entrance animations finish
        await page.evaluate(HIDE_OVERLAYS);
        await page.screenshot({ path: file, type: 'png' });
        console.log('ok');
      } catch (e) {
        console.log('FAILED — ' + e.message.split('\n')[0]);
      } finally { await page.close(); }
    }
  }
} finally { await browser.close(); }
