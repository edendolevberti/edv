// Analyzes each live project site and writes tools/analysis/<slug>.json:
// fonts, main colors, section headings, UI features (WhatsApp, forms, accessibility widget, languages…),
// plus a full-page desktop screenshot (media/projects/<slug>-full.jpg) for the case-study page.
// Usage: node tools/analyze.mjs [slug…] [--url=<address to load instead>]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'tools', 'analysis');
const MEDIA = path.join(ROOT, 'media', 'projects');
const { projects } = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'projects.json'), 'utf8'));
const args = process.argv.slice(2);
const urlArg = (args.find((a) => a.startsWith('--url=')) || '').slice(6); // e.g. --url=http://site (when HTTPS isn't ready yet)
const only = args.filter((a) => !a.startsWith('--'));
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].filter(Boolean).find((c) => fs.existsSync(c));
fs.mkdirSync(OUT, { recursive: true });

function inspect() {
  const rgb = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const [r, g, b, a = 1] = m[1].split(',').map((x) => parseFloat(x)); if (a < 0.5) return null; return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''); };
  const bg = {}, fg = {}, fonts = {};
  const els = [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
  for (const e of els) {
    const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); const area = r.width * r.height;
    const b = rgb(cs.backgroundColor); if (b) bg[b] = (bg[b] || 0) + area;
    if (e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) {
      const f = rgb(cs.color); const len = e.textContent.trim().length; if (f) fg[f] = (fg[f] || 0) + len;
      const fam = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(); fonts[fam] = (fonts[fam] || 0) + len;
    }
  }
  const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
  const btns = [...document.querySelectorAll('a,button')].filter((e) => { const cs = getComputedStyle(e); return rgb(cs.backgroundColor) && e.offsetWidth > 60 && e.textContent.trim(); }).slice(0, 12)
    .map((e) => ({ text: e.textContent.trim().slice(0, 40), bg: rgb(getComputedStyle(e).backgroundColor), color: rgb(getComputedStyle(e).color), radius: getComputedStyle(e).borderRadius }));
  const h1 = document.querySelector('h1');
  const headingFont = h1 ? getComputedStyle(h1).fontFamily : '';
  const html = document.documentElement.outerHTML;
  return {
    title: document.title,
    description: document.querySelector('meta[name=description]')?.content || '',
    lang: document.documentElement.lang, dir: document.documentElement.dir || getComputedStyle(document.body).direction,
    generator: document.querySelector('meta[name=generator]')?.content || '',
    fonts: top(fonts, 5), headingFont, h1: h1?.textContent.trim().replace(/\s+/g, ' ').slice(0, 140) || '',
    h1Weight: h1 ? getComputedStyle(h1).fontWeight : '', h1Size: h1 ? getComputedStyle(h1).fontSize : '',
    backgrounds: top(bg, 8), textColors: top(fg, 6), buttons: btns,
    headings: [...document.querySelectorAll('h2,h3')].map((h) => h.textContent.trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, 40),
    nav: [...document.querySelectorAll('header a, nav a')].map((a) => a.textContent.trim()).filter((t) => t && t.length < 30).slice(0, 25),
    features: {
      whatsapp: /wa\.me|api\.whatsapp|whatsapp/i.test(html), tel: !!document.querySelector('a[href^="tel:"]'), mailto: !!document.querySelector('a[href^="mailto:"]'),
      forms: document.querySelectorAll('form').length, inputs: document.querySelectorAll('input:not([type=hidden]),textarea,select').length,
      accessibility: /נגישות|accessib|enable|userway|nagish/i.test(html), english: /English|\/en\//.test(html), video: document.querySelectorAll('video,iframe[src*="youtube"],iframe[src*="vimeo"]').length,
      map: !!document.querySelector('iframe[src*="google.com/maps"],iframe[src*="maps.google"]'), schema: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => { try { const j = JSON.parse(s.textContent); return [].concat(j['@graph'] || j).map((x) => x['@type']).join(','); } catch { return '?'; } }),
      cookie: /cookie|עוגיות/i.test(document.body.innerText), images: document.images.length, sections: document.querySelectorAll('section').length,
      wordpress: /wp-content|wp-json/.test(html), elementor: /elementor/.test(html), woocommerce: /woocommerce/.test(html),
    },
    pageHeight: document.documentElement.scrollHeight,
    links: [...new Set([...document.querySelectorAll('a[href]')].map((a) => a.href).filter((h) => h.startsWith(location.origin)).map((h) => h.split('#')[0]))].slice(0, 40),
  };
}

const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--hide-scrollbars', '--lang=he-IL', ...(urlArg.startsWith('http:') ? ['--disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable,HttpsFirstModeV2ForTypicallySecureUsers'] : [])] });
try {
  for (const p of projects) {
    if (only.length ? !only.includes(p.slug) : p.hidden) continue;
    process.stdout.write(p.slug + '… ');
    const page = await browser.newPage();
    try {
      await page.setViewport({ width: 1440, height: 900 });
      const t0 = Date.now();
      await page.goto(urlArg || p.url, { waitUntil: 'networkidle2', timeout: 60000 });
      const loadMs = Date.now() - t0;
      // scroll through so lazy content and entrance animations render
      await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 180)); } window.scrollTo(0, 0); });
      await new Promise((r) => setTimeout(r, 1500));
      const data = await page.evaluate(inspect);
      data.loadMs = loadMs;
      fs.writeFileSync(path.join(OUT, `${p.slug}.json`), JSON.stringify(data, null, 2));
      await page.evaluate(() => { for (const el of document.querySelectorAll('body *')) { const cs = getComputedStyle(el); if (cs.position === 'fixed' || cs.position === 'sticky') { const t = (el.innerText || '').slice(0, 300); if (/cookie|עוגיות|פרטיות/i.test(t)) el.style.display = 'none'; } } });
      const buf = await page.screenshot({ fullPage: true, type: 'png', captureBeyondViewport: true });
      const meta = await sharp(buf).metadata();
      await sharp(buf).extract({ left: 0, top: 0, width: meta.width, height: Math.min(meta.height, 9000) }).resize({ width: 1200 }).jpeg({ quality: 80, mozjpeg: true }).toFile(path.join(MEDIA, `${p.slug}-full.jpg`));
      console.log(`ok (${meta.height}px tall)`);
    } catch (e) { console.log('FAILED — ' + e.message.split('\n')[0]); } finally { await page.close(); }
  }
} finally { await browser.close(); }
