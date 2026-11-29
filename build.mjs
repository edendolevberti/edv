// Eden Dolev — static site generator (https://edendolev.vercel.app)
// Content lives in ./data/*.json (site texts, projects, testimonials, FAQ). Images live in ./media.
// Output: ./dist (Vercel runs `npm run build` and serves dist/). See README.md.
// Usage: node build.mjs
import fs from 'node:fs/promises';
import fss from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { icon } from './src/icons.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'dist');
const MEDIA = path.join(ROOT, 'media');
const readJson = async (f) => {
  const file = path.join(ROOT, 'data', f);
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (e) { throw new Error(`data/${f}: ${e.message} — check for a missing comma or quote`); }
};

const SITE = await readJson('site.json');
const { projects: ALL_PROJECTS, types: TYPES } = await readJson('projects.json');
const { testimonials: ALL_TESTIMONIALS } = await readJson('testimonials.json');
const { faq: FAQ } = await readJson('faq.json');
const CASES = {};
for (const p of ALL_PROJECTS) {
  const f = path.join(ROOT, 'data', 'case-studies', `${p.slug}.json`);
  if (fss.existsSync(f)) CASES[p.slug] = await readJson(`case-studies/${p.slug}.json`);
}
const B = SITE.business;
const ORIGIN = SITE.seo.origin.replace(/\/$/, '');
const warnings = [];

// ---------- Helpers ----------
const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const waLink = (text) => `https://wa.me/${B.whatsapp}?text=${encodeURIComponent(text)}`;
const ext = 'target="_blank" rel="noopener"';

// The ED monogram from logo.jpg, redrawn as a vector (scales sharply, takes the text color)
const LOGO_PATHS = '<path d="M378 566h584l-92 160H378z"/><path d="M471 886h306l-92 160H471z"/><path d="M694 1147 1029 566h126a399.5 399.5 0 0 1 0 799H378v-160h777a239.5 239.5 0 0 0 0-479h-34L878 1147z"/>';
const logoSvg = (cls = '', label = '') => `<svg class="logo-mark ${cls}" viewBox="378 566 1176 799" fill="currentColor" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true" focusable="false"'}>${LOGO_PATHS}</svg>`;

// ---------- Images: responsive WebP variants → /img/<name>-<hash>-<w>.webp ----------
const imgMemo = new Map();
const imgGenerated = new Set();
function mediaFile(u) {
  const f = path.join(MEDIA, u);
  if (!fss.existsSync(f)) throw new Error(`Missing image: media/${u} — add the file or fix the path in data/*.json`);
  return f;
}
async function img(u, widths, { crop } = {}) {
  const key = u + widths.join(',') + (crop || '');
  if (imgMemo.has(key)) return imgMemo.get(key);
  const job = (async () => {
    const file = mediaFile(u);
    let meta = await sharp(file).metadata();
    const base = path.basename(file).replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '').slice(0, 40) || 'img';
    const st = fss.statSync(file);
    const hash = crypto.createHash('md5').update(u + ':' + st.size + ':' + st.mtimeMs + ':' + (crop || '')).digest('hex').slice(0, 8);
    // crop = target aspect ratio (w/h) taken from the top of the image (screenshots)
    let height = meta.height;
    if (crop && meta.width / meta.height < crop) height = Math.round(meta.width / crop);
    const ws = [...new Set(widths.map((w) => Math.min(w, meta.width)))];
    const out = [];
    for (const w of ws) {
      const name = `${base}-${hash}-${w}.webp`;
      const dest = path.join(OUT, 'img', name);
      if (!fss.existsSync(dest)) {
        await fs.mkdir(path.dirname(dest), { recursive: true });
        let pipe = sharp(file).rotate();
        if (height !== meta.height) pipe = pipe.extract({ left: 0, top: 0, width: meta.width, height });
        await pipe.resize({ width: w, withoutEnlargement: true }).webp({ quality: 80, effort: 5 }).toFile(dest);
      }
      imgGenerated.add(name);
      out.push({ w, url: `/img/${name}` });
    }
    const big = out[out.length - 1];
    return { src: out[Math.min(1, out.length - 1)].url, srcset: out.map((o) => `${o.url} ${o.w}w`).join(', '), w: big.w, h: Math.round(big.w * (height / meta.width)) };
  })();
  imgMemo.set(key, job);
  return job;
}
const picture = (im, { alt = '', sizes = '100vw', cls = '', eager = false } = {}) =>
  `<img class="${cls}" src="${im.src}" srcset="${im.srcset}" sizes="${sizes}" alt="${esc(alt)}" width="${im.w}" height="${im.h}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;

// ---------- Validation (editing mistakes fail with a clear message) ----------
function validate() {
  const slugs = new Set();
  const typeIds = new Set(TYPES.map((t) => t.id));
  for (const [i, p] of ALL_PROJECTS.entries()) {
    const where = `data/projects.json → project #${i + 1}${p.name ? ` (${p.name})` : ''}`;
    for (const k of ['slug', 'name', 'url', 'type', 'desktop']) if (!p[k]) throw new Error(`${where}: missing "${k}"`);
    if (!/^[a-z0-9-]+$/.test(p.slug)) throw new Error(`${where}: "slug" may only contain a-z, 0-9 and "-"`);
    if (slugs.has(p.slug)) throw new Error(`${where}: duplicate slug "${p.slug}"`);
    slugs.add(p.slug);
    if (!typeIds.has(p.type)) throw new Error(`${where}: unknown type "${p.type}" (use one of: ${[...typeIds].join(', ')})`);
    if (!/^https?:\/\//.test(p.url)) throw new Error(`${where}: "url" must start with https://`);
    if (!p.hidden) {
      mediaFile(p.desktop); if (p.mobile) mediaFile(p.mobile);
      const c = CASES[p.slug];
      if (!c) throw new Error(`${where}: missing data/case-studies/${p.slug}.json (every visible project needs a project page)`);
      for (const k of ['theme', 'headline', 'intro', 'challenge', 'approach']) if (!c[k]) throw new Error(`data/case-studies/${p.slug}.json: missing "${k}"`);
      for (const k of ['bg', 'surface', 'text', 'muted', 'line', 'accent', 'accentText', 'headFont', 'bodyFont']) if (!c.theme[k]) throw new Error(`data/case-studies/${p.slug}.json → theme: missing "${k}"`);
    }
  }
  for (const [i, t] of ALL_TESTIMONIALS.entries()) {
    if (!t.name || !t.quote) throw new Error(`data/testimonials.json → #${i + 1}: needs "name" and "quote"`);
    if (t.placeholder && !t.hidden) warnings.push(`Testimonial "${t.name}" is a placeholder — not shown on the site until you add the real quote (data/testimonials.json)`);
  }
  for (const [i, f] of FAQ.entries()) if (!f.q || !f.a) throw new Error(`data/faq.json → #${i + 1}: needs "q" and "a"`);
  for (const s of SITE.services) if (!icon(s.icon).includes('<path') && !icon(s.icon).includes('<rect')) throw new Error(`data/site.json → service "${s.title}": unknown icon "${s.icon}"`);
}

// ---------- Page parts ----------
const FONTS = 'https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;600;700&family=Rubik:wght@500;600;700;800&display=swap';
let CSS_URL, JS_URL, OG_URL;
const NAV = [['#services', 'שירותים'], ['#work', 'עבודות'], ['#process', 'איך זה עובד'], ['#about', 'עליי'], ['#faq', 'שאלות נפוצות'], ['#contact', 'צור קשר']];
const SOCIAL = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['tiktok', 'TikTok'], ['google', 'Google']].filter(([k]) => B.social[k]);

function head({ title, description, canonical, jsonld = [], preload = '', noindex = false, extraFonts = '' }) {
  return `<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<script>(function(){var c=document.documentElement.classList;c.add('js');try{var a=JSON.parse(localStorage.getItem('ed-a11y')||'{}');for(var k in a)if(a[k]&&k!=='font')c.add('a11y-'+k);if(a.font)document.documentElement.style.setProperty('--fs-scale',a.font)}catch(e){}})();</script>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(canonical)}">`}
<meta name="theme-color" content="#C4FF3D"><meta name="msapplication-navbutton-color" content="#C4FF3D"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><link rel="manifest" href="/site.webmanifest">
<meta property="og:type" content="website"><meta property="og:locale" content="he_IL"><meta property="og:site_name" content="${esc(B.name)} | ${esc(B.nameEn)}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${OG_URL}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:alt" content="${esc(B.name)} — ${esc(B.role)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${OG_URL}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/favicon-48.png" sizes="48x48" type="image/png"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
${extraFonts ? `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${esc(extraFonts)}&display=swap">` : ''}
${preload}
<link rel="stylesheet" href="${CSS_URL}">
<script src="${JS_URL}" defer></script>
${jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join('\n')}
</head>`;
}

function header({ home = true } = {}) {
  const href = (h) => (home ? h : '/' + h);
  return `<a class="skip-link" href="#main">דלג לתוכן הראשי</a>
<header class="site-header" data-header>
  <div class="container header-row">
    <a class="brand" href="${home ? '#top' : '/'}" aria-label="${esc(B.name)} — לעמוד הבית">${logoSvg()}<span class="brand-text"><b>${esc(B.name)}</b><small>${esc(B.role)}</small></span></a>
    <nav class="main-nav" aria-label="ניווט ראשי"><ul>${NAV.map(([h, t]) => `<li><a href="${href(h)}">${t}</a></li>`).join('')}</ul></nav>
    <a class="btn btn-wa btn-sm header-cta" href="${waLink(SITE.whatsappMessages.default)}" ${ext}>${icon('whatsapp', { size: 18 })}<span>דברו איתי</span></a>
    <button class="icon-btn menu-btn" type="button" aria-label="פתיחת תפריט" aria-controls="drawer" aria-expanded="false" data-menu-open>${icon('menu')}</button>
  </div>
</header>
<div class="drawer" id="drawer" role="dialog" aria-modal="true" aria-label="תפריט" hidden data-drawer>
  <div class="drawer-backdrop" data-menu-close></div>
  <div class="drawer-panel">
    <div class="drawer-head"><span class="brand">${logoSvg()}<b>${esc(B.name)}</b></span><button class="icon-btn" type="button" aria-label="סגירת תפריט" data-menu-close>${icon('x')}</button></div>
    <ul class="drawer-nav">${NAV.map(([h, t], i) => `<li><a href="${href(h)}"><span>0${i + 1}</span>${t}</a></li>`).join('')}</ul>
    <a class="btn btn-wa btn-block" href="${waLink(SITE.whatsappMessages.default)}" ${ext}>${icon('whatsapp', { size: 20 })} שלחו הודעה בוואטסאפ</a>
    <a class="btn btn-ghost btn-block" href="tel:${B.phoneIntl}">${icon('phone', { size: 18 })} <span dir="ltr">${esc(B.phone)}</span></a>
  </div>
</div>`;
}

const socialLinks = (cls = '') => `<ul class="social ${cls}">${SOCIAL.map(([k, n]) => `<li><a href="${esc(B.social[k])}" ${ext} aria-label="${n}">${icon(k, { size: 20 })}</a></li>`).join('')}</ul>`;

function footer({ home = true } = {}) {
  const href = (h) => (home ? h : '/' + h);
  return `<footer class="site-footer">
  <div class="container footer-grid">
    <div class="footer-brand">
      <a class="brand brand-light" href="${home ? '#top' : '/'}">${logoSvg()}<span class="brand-text"><b>${esc(B.name)}</b><small>${esc(B.role)}</small></span></a>
      <p>אתרי תדמית, חנויות דיגיטליות וגוגל לעסק שלי — לעסקים שרוצים שימצאו אותם.</p>
      ${socialLinks()}
    </div>
    <nav aria-label="ניווט תחתון"><h2>ניווט</h2><ul>${NAV.map(([h, t]) => `<li><a href="${href(h)}">${t}</a></li>`).join('')}</ul></nav>
    <div><h2>יצירת קשר</h2><ul>
      <li><a href="${waLink(SITE.whatsappMessages.default)}" ${ext}>${icon('whatsapp', { size: 18 })} וואטסאפ</a></li>
      <li><a href="tel:${B.phoneIntl}">${icon('phone', { size: 18 })} <span dir="ltr">${esc(B.phone)}</span></a></li>
      <li><a href="mailto:${esc(B.email)}">${icon('mail', { size: 18 })} ${esc(B.email)}</a></li>
      <li><span>${icon('mapPin', { size: 18 })} ${esc(B.area)}</span></li>
    </ul></div>
  </div>
  <div class="container footer-bottom">
    <p>© ${new Date().getFullYear()} ${esc(B.nameEn)} · ${esc(B.name)}. כל הזכויות שמורות.</p>
    <a href="/accessibility/">הצהרת נגישות</a>
  </div>
</footer>
<a class="wa-fab" href="${waLink(SITE.whatsappMessages.default)}" ${ext} aria-label="שלחו הודעה בוואטסאפ">${icon('whatsapp', { size: 30 })}</a>
<button class="a11y-fab" type="button" aria-label="תפריט נגישות" aria-controls="a11y-panel" aria-expanded="false" data-a11y-open>${icon('accessibility', { size: 24 })}</button>
<div class="a11y-panel" id="a11y-panel" role="dialog" aria-label="תפריט נגישות" hidden data-a11y>
  <div class="a11y-head"><h2>נגישות</h2><button class="icon-btn" type="button" aria-label="סגירת תפריט נגישות" data-a11y-close>${icon('x', { size: 20 })}</button></div>
  <div class="a11y-row"><span>גודל טקסט</span><div><button type="button" class="a11y-btn" data-a11y-font="-1" aria-label="הקטנת טקסט">א-</button><button type="button" class="a11y-btn" data-a11y-font="1" aria-label="הגדלת טקסט">א+</button></div></div>
  <button type="button" class="a11y-toggle" data-a11y-toggle="contrast" aria-pressed="false">ניגודיות גבוהה</button>
  <button type="button" class="a11y-toggle" data-a11y-toggle="links" aria-pressed="false">הדגשת קישורים</button>
  <button type="button" class="a11y-toggle" data-a11y-toggle="motion" aria-pressed="false">עצירת אנימציות</button>
  <button type="button" class="a11y-toggle" data-a11y-toggle="readable" aria-pressed="false">גופן קריא</button>
  <button type="button" class="a11y-reset" data-a11y-reset>איפוס הגדרות</button>
  <a href="/accessibility/">הצהרת נגישות</a>
</div>
</body>
</html>`;
}

const sectionHead = (kicker, title, lead = '', { light = false } = {}) =>
  `<div class="section-head reveal${light ? ' is-light' : ''}"><span class="kicker">${esc(kicker)}</span><h2>${title}</h2>${lead ? `<p>${esc(lead)}</p>` : ''}</div>`;

// Browser + phone mock-up of a project
async function mockup(p, { eager = false, sizes = '(min-width: 1100px) 560px, 92vw' } = {}) {
  const d = await img(p.desktop, [480, 800, 1200], { crop: 16 / 10 });
  const m = p.mobile ? await img(p.mobile, [180, 300], { crop: 390 / 760 }) : null;
  const host = p.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
  return `<div class="mock">
    <div class="mock-browser"><div class="mock-bar" aria-hidden="true"><i></i><i></i><i></i><span dir="ltr">${esc(host)}</span></div>${picture(d, { alt: `צילום מסך של האתר ${p.name}`, sizes, eager })}</div>
    ${m ? `<div class="mock-phone">${picture(m, { alt: `${p.name} בנייד`, sizes: '150px', eager })}</div>` : ''}
  </div>`;
}

// ---------- Home page ----------
async function pageHome() {
  const projects = ALL_PROJECTS.filter((p) => !p.hidden);
  // placeholder testimonials are never published; the "what I did" section stands in until real ones arrive
  const testimonials = ALL_TESTIMONIALS.filter((t) => !t.hidden && !t.placeholder);
  const highlights = projects.filter((p) => CASES[p.slug]?.highlight);
  const H = SITE.hero;
  // hero mock-ups: data/site.json → hero.desktopProject / hero.mobileProject (project slugs); falls back to featured projects
  const bySlug = (s) => s && projects.find((p) => p.slug === s);
  for (const k of ['desktopProject', 'mobileProject']) if (H[k] && !bySlug(H[k])) throw new Error(`data/site.json → hero.${k}: no visible project with slug "${H[k]}"`);
  const heroP = bySlug(H.desktopProject) || projects.find((p) => p.featured) || projects[0];
  const heroP2 = bySlug(H.mobileProject) || projects.filter((p) => p !== heroP && p.mobile)[0];
  const heroDesk = await img(heroP.desktop, [480, 800, 1200], { crop: 16 / 10 });
  const heroPhone = heroP2 ? await img(heroP2.mobile, [180, 300], { crop: 390 / 760 }) : null;
  const portrait = await img(SITE.media.portrait, [358]);
  const statValue = (v) => String(v).replace('{projects}', projects.length + '+');
  const usedTypes = TYPES.filter((t) => projects.some((p) => p.type === t.id));

  const cards = [];
  for (const [i, p] of projects.entries()) {
    const typeName = TYPES.find((t) => t.id === p.type)?.name || '';
    const th = CASES[p.slug].theme;
    // card glow takes the project's color, but any green becomes the brand neon (one green on the whole site)
    const tintOf = (hex) => { const [r, g, b] = hexToRgb(hex).map((v) => v / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx - mn < 0.12) return hex; const h = mx === g ? 60 * ((b - r) / (mx - mn) + 2) : mx === r ? 60 * (((g - b) / (mx - mn)) % 6) : 60 * ((r - g) / (mx - mn) + 4); const hue = (h + 360) % 360; return hue >= 65 && hue <= 165 ? 'rgb(196 255 61 / .32)' : hex; };
    cards.push(`<li class="work-card reveal${i === 0 ? ' is-wide' : ''}" data-type="${esc(p.type)}" style="--tint:${esc(tintOf(th.mode === 'dark' ? th.bg : th.accent))}">
      <a class="work-link" href="/work/${p.slug}/">
        ${await mockup(p, { sizes: i === 0 ? '(min-width: 1100px) 1100px, 92vw' : '(min-width: 1100px) 540px, 92vw' })}
        <div class="work-info">
          <div class="work-title"><h3>${esc(p.name)}</h3><span class="work-type">${esc(typeName)}</span></div>
          <p class="work-sub">${esc(p.subtitle || '')}</p>
          <p>${esc(p.description || '')}</p>
          ${p.tags?.length ? `<ul class="tags">${p.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
          <span class="work-go">לסיפור המלא של הפרויקט ${icon('arrowLeft', { size: 18 })}</span>
        </div>
      </a>
    </li>`);
  }

  const jsonld = [
    {
      '@context': 'https://schema.org', '@type': 'ProfessionalService', name: `${B.name} — ${B.nameEn}`, description: SITE.seo.description, url: ORIGIN + '/',
      telephone: B.phoneIntl, email: B.email, image: OG_URL, areaServed: B.area, priceRange: '₪₪',
      founder: { '@type': 'Person', name: B.name, alternateName: B.nameEn, jobTitle: B.role },
      sameAs: SOCIAL.map(([k]) => B.social[k]),
      makesOffer: SITE.services.map((s) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.title, description: s.text } })),
    },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
  ];

  const titleLines = H.titleLines.map((l, i) => i === H.highlight ? `<span class="hl"><span>${esc(l)}</span></span>` : `<span>${esc(l)}</span>`).join(' ');

  const body = `<body id="top">
${header()}
<main id="main">
  <section class="hero" aria-labelledby="hero-title">
    <div class="container hero-grid">
      <div class="hero-copy">
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${esc(B.nameEn)} · ${esc(H.eyebrow)}</p>
        <h1 id="hero-title">${titleLines}</h1>
        <p class="sr-only">${esc(B.name)} — ${esc(B.role)}</p>
        <p class="hero-lead">${esc(H.lead)}</p>
        <div class="hero-ctas">
          <a class="btn btn-wa btn-lg" href="${waLink(SITE.whatsappMessages.hero)}" ${ext}>${icon('whatsapp', { size: 22 })} ${esc(H.ctaPrimary)}</a>
          <a class="btn btn-ghost btn-lg" href="#work">${esc(H.ctaSecondary)} ${icon('arrowLeft', { size: 20 })}</a>
        </div>
        <ul class="hero-proof">${SITE.services.map((s) => `<li>${icon('check', { size: 16 })}${esc(s.title)}</li>`).join('')}</ul>
      </div>
      <div class="hero-visual" aria-hidden="true">
        <div class="hv-browser"><div class="mock-bar"><i></i><i></i><i></i><span dir="ltr">${esc(heroP.url.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</span></div>${picture(heroDesk, { alt: '', sizes: '(min-width: 1000px) 560px, 88vw', eager: true })}</div>
        ${heroPhone ? `<div class="hv-phone">${picture(heroPhone, { alt: '', sizes: '160px', eager: true })}</div>` : ''}
        <span class="sticker st-1">${icon('smartphone', { size: 18 })} מותאם לנייד</span>
        <span class="sticker st-2">${icon('zap', { size: 18 })} מהיר בטירוף</span>
        <span class="sticker st-3">${icon('mapPin', { size: 18 })} נמצאים בגוגל</span>
      </div>
    </div>
  </section>

  <div class="marquee" aria-hidden="true"><div class="marquee-track">${[0, 1].map(() => `<div class="marquee-group">${SITE.marquee.map((m) => `<span>${esc(m)}</span><i>✦</i>`).join('')}</div>`).join('')}</div></div>

  <section class="stats" aria-label="במספרים">
    <ul class="container stats-grid">${SITE.stats.map((s, i) => `<li class="stat c-${['pink', 'yellow', 'cyan', 'lime'][i % 4]} reveal"><b>${esc(statValue(s.value))}</b><span>${esc(s.label)}</span></li>`).join('')}</ul>
  </section>

  <section class="section" id="services" aria-labelledby="services-title">
    <div class="container">
      ${sectionHead('מה אני עושה', '<span id="services-title">פתרונות דיגיטליים מקצה לקצה</span>', 'מבניית האתר ועד הקידום בגוגל — אני דואג שהעסק שלך ייראה מצוין ויעבוד בשבילך.')}
      <ul class="services-grid">${SITE.services.map((s, i) => `<li class="service c-${esc(s.color || 'pink')} reveal">
        <span class="service-num" aria-hidden="true">0${i + 1}</span>
        <span class="service-icon">${icon(s.icon, { size: 28 })}</span>
        <h3>${esc(s.title)}</h3>
        <p>${esc(s.text)}</p>
        ${s.points?.length ? `<ul>${s.points.map((x) => `<li>${icon('check', { size: 16 })}${esc(x)}</li>`).join('')}</ul>` : ''}
      </li>`).join('')}</ul>
    </div>
  </section>

  <section class="section section-work" id="work" aria-labelledby="work-title">
    <div class="container">
      ${sectionHead('עבודות נבחרות', '<span id="work-title">לא רק אתרים יפים — נכסים שעובדים</span>', 'הצצה לפרויקטים שבניתי, משלב האפיון ועד ההשקה. לחצו על פרויקט כדי לראות מה עשיתי בעיצוב ובחוויית המשתמש — כל עמוד בנוי בשפה של האתר עצמו.')}
      ${usedTypes.length > 1 ? `<div class="filters" role="group" aria-label="סינון עבודות"><button type="button" class="chip" aria-pressed="true" data-filter="all">הכל <span>${projects.length}</span></button>${usedTypes.map((t) => `<button type="button" class="chip" aria-pressed="false" data-filter="${esc(t.id)}">${esc(t.name)} <span>${projects.filter((p) => p.type === t.id).length}</span></button>`).join('')}</div>` : ''}
      <ul class="work-grid" data-work>${cards.join('')}</ul>
    </div>
  </section>

  <section class="cta-band" aria-label="בואו נתחיל">
    <div class="container cta-band-inner reveal">
      <h2>רוצים תוצאות כאלה לעסק שלכם?</h2>
      <p>שיחה קצרה בוואטסאפ, ואתם יודעים בדיוק מה צריך, כמה זמן ייקח וכמה זה עולה.</p>
      <a class="btn btn-ink btn-lg" href="${waLink(SITE.whatsappMessages.project)}" ${ext}>${icon('whatsapp', { size: 22 })} בדיקת התאמה בוואטסאפ</a>
    </div>
  </section>

  <section class="section section-dark" id="process" aria-labelledby="process-title">
    <div class="container">
      ${sectionHead('איך זה עובד', '<span id="process-title">מהשיחה הראשונה ועד שגוגל מכיר אתכם</span>', '', { light: true })}
      <ol class="process">${SITE.process.map((s, i) => `<li class="step reveal"><span class="step-num" aria-hidden="true">0${i + 1}</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`).join('')}</ol>
    </div>
  </section>

  <section class="section" id="about" aria-labelledby="about-title">
    <div class="container about-grid">
      <div class="about-photo reveal">
        <div class="photo-frame">${picture(portrait, { alt: `${B.name}, ${B.role}`, sizes: '(min-width: 900px) 340px, 70vw' })}</div>
        <span class="sticker st-about">${logoSvg()} ${esc(B.nameEn)}</span>
      </div>
      <div class="about-copy reveal">
        <span class="kicker">מי אני</span>
        <h2 id="about-title">${esc(SITE.about.title)}</h2>
        ${SITE.about.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}
        <ul class="about-points">${SITE.about.points.map((x) => `<li>${icon('check', { size: 18 })}${esc(x)}</li>`).join('')}</ul>
        <h3 class="timeline-title">הניסיון והרקע שלי</h3>
        <ol class="timeline">${SITE.timeline.map((t) => `<li><span class="tl-years">${esc(t.years)}</span><div><b>${esc(t.title)}</b><span>${esc(t.place)}</span></div></li>`).join('')}</ol>
      </div>
    </div>
  </section>

  ${highlights.length ? `<section class="section section-tint" id="results" aria-labelledby="results-title">
    <div class="container">
      ${sectionHead('מה עשיתי לכל לקוח', '<span id="results-title">התוצאה המרכזית מכל פרויקט</span>', 'בלי סיסמאות — מה בניתי בפועל לכל עסק, ומה זה נתן לו.')}
      <ul class="r-grid">${highlights.map((p) => {
        const h = CASES[p.slug].highlight;
        return `<li class="r-card reveal">
        <div class="r-top"><h3>${esc(p.name)}</h3><span>${esc(p.subtitle || '')}</span></div>
        <p class="r-label">מה עשיתי</p>
        <ul class="r-did">${(h.did || []).map((x) => `<li>${icon('check', { size: 16 })}${esc(x)}</li>`).join('')}</ul>
        <div class="r-result"><span class="r-star" aria-hidden="true">${icon('star', { size: 22 })}</span><div><p class="r-label">התוצאה המרכזית</p><p>${esc(h.result)}</p></div></div>
        <a class="r-link" href="/work/${p.slug}/">לסיפור המלא ${icon('arrowLeft', { size: 16 })}</a>
      </li>`;
      }).join('')}</ul>
    </div>
  </section>` : ''}

  ${testimonials.length ? `<section class="section section-tint" id="testimonials" aria-labelledby="t-title">
    <div class="container">
      ${sectionHead('לקוחות מספרים', '<span id="t-title">מה אומרים עליי</span>')}
      <ul class="t-grid">${testimonials.map((t, i) => `<li class="t-card c-${['pink', 'yellow', 'cyan', 'lime'][i % 4]} reveal${t.placeholder ? ' is-placeholder' : ''}">
        ${t.placeholder ? '<span class="ph-tag">טקסט זמני</span>' : ''}
        <span class="t-quote-ic">${icon('quote', { size: 28 })}</span>
        <div class="stars" role="img" aria-label="${t.stars || 5} מתוך 5 כוכבים">${icon('star', { size: 18 }).repeat(t.stars || 5)}</div>
        <blockquote><p>${esc(t.quote)}</p></blockquote>
        <p class="t-who"><b>${esc(t.name)}</b><span>${esc(t.role || '')}</span></p>
      </li>`).join('')}</ul>
    </div>
  </section>` : ''}

  <section class="section" id="faq" aria-labelledby="faq-title">
    <div class="container faq-grid">
      <div class="faq-side reveal">
        <span class="kicker">שאלות נפוצות</span>
        <h2 id="faq-title">כל מה שרציתם לשאול</h2>
        <p>לא מצאתם תשובה? שלחו לי הודעה ואחזור אליכם.</p>
        <a class="btn btn-wa" href="${waLink('היי עדן, יש לי שאלה:')}" ${ext}>${icon('whatsapp', { size: 20 })} שאלו אותי בוואטסאפ</a>
      </div>
      <div class="faq-list">${FAQ.map((f, i) => `<details class="faq-item reveal"${i === 0 ? ' open' : ''}><summary><span>${esc(f.q)}</span><span class="faq-ic" aria-hidden="true">${icon('plus', { size: 22 })}</span></summary><div class="faq-a"><p>${esc(f.a)}</p></div></details>`).join('')}</div>
    </div>
  </section>

  <section class="section section-dark contact" id="contact" aria-labelledby="contact-title">
    <div class="container contact-grid">
      <div class="contact-copy reveal">
        <span class="kicker">יצירת קשר</span>
        <h2 id="contact-title">${esc(SITE.contact.title)}</h2>
        <p>${esc(SITE.contact.lead)}</p>
        <ul class="contact-list">
          <li><a href="${waLink(SITE.whatsappMessages.default)}" ${ext}><span class="ci c-lime">${icon('whatsapp', { size: 22 })}</span><span><small>וואטסאפ</small><b>שלחו הודעה</b></span></a></li>
          <li><a href="tel:${B.phoneIntl}"><span class="ci c-yellow">${icon('phone', { size: 22 })}</span><span><small>טלפון</small><b dir="ltr">${esc(B.phone)}</b></span></a></li>
          <li><a href="mailto:${esc(B.email)}"><span class="ci c-cyan">${icon('mail', { size: 22 })}</span><span><small>אימייל</small><b>${esc(B.email)}</b></span></a></li>
          <li><span class="contact-static"><span class="ci c-pink">${icon('mapPin', { size: 22 })}</span><span><small>אזור שירות</small><b>${esc(B.area)}</b></span></span></li>
        </ul>
        ${SOCIAL.length ? `<p class="follow">עקבו אחריי</p>${socialLinks('social-light')}` : ''}
      </div>
      <form class="contact-form reveal" data-wa-form novalidate>
        <h3>ספרו לי על העסק</h3>
        <div class="field"><label for="f-name">שם מלא</label><input id="f-name" name="name" autocomplete="name" required></div>
        <div class="field"><label for="f-phone">טלפון</label><input id="f-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" dir="ltr"></div>
        <div class="field"><label for="f-goal">מה המטרה העיקרית?</label><select id="f-goal" name="goal"><option value="">בחרו שירות…</option>${SITE.contact.goals.map((g) => `<option>${esc(g)}</option>`).join('')}</select></div>
        <div class="field"><label for="f-msg">כמה מילים על העסק <small>(לא חובה)</small></label><textarea id="f-msg" name="message" rows="3"></textarea></div>
        <p class="form-error" role="alert" data-form-error hidden>נא למלא שם כדי שאדע למי לחזור 🙂</p>
        <button class="btn btn-wa btn-lg btn-block" type="submit">${icon('whatsapp', { size: 22 })} שליחה בוואטסאפ</button>
        <p class="form-note">הלחיצה פותחת את וואטסאפ עם ההודעה מוכנה — רק לשלוח.</p>
      </form>
    </div>
  </section>
</main>
${footer()}`;
  const preload = `<link rel="preload" as="image" href="${heroDesk.src}" imagesrcset="${heroDesk.srcset}" imagesizes="(min-width: 1000px) 560px, 88vw">`;
  return head({ title: SITE.seo.title, description: SITE.seo.description, canonical: ORIGIN + '/', jsonld, preload }) + body;
}

// ---------- Project (case-study) pages: each one dressed in the live site's own colors and fonts ----------
const hexToRgb = (h) => { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
async function pageCase(p, list) {
  const c = CASES[p.slug];
  const t = c.theme;
  const idx = list.indexOf(p);
  const next = list[(idx + 1) % list.length];
  const prev = list[(idx - 1 + list.length) % list.length];
  const typeName = TYPES.find((x) => x.id === p.type)?.name || '';
  const host = p.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const full = fss.existsSync(path.join(MEDIA, `projects/${p.slug}-full.jpg`)) ? await img(`projects/${p.slug}-full.jpg`, [640, 1200]) : null;
  const mob = p.mobile ? await img(p.mobile, [300, 520], { crop: 390 / 760 }) : null;
  const desk = await img(p.desktop, [480, 800, 1200], { crop: 16 / 10 });
  const vars = {
    '--c-bg': t.bg, '--c-surface': t.surface, '--c-text': t.text, '--c-muted': t.muted, '--c-line': t.line,
    '--c-accent': t.accent, '--c-accent-ink': t.accentText, '--c-accent-2': t.accent2 || t.accent, '--c-dark': t.dark || t.bg,
    '--c-accent-rgb': hexToRgb(t.accent).join(' '), '--c-r': `${t.radius ?? 12}px`, '--c-hw': t.headWeight || 700,
    '--c-head': `'${t.headFont}', system-ui, sans-serif`, '--c-body': `'${t.bodyFont}', system-ui, sans-serif`,
  };
  const style = Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';');
  const swatches = [['רקע', t.bg], ['משטח', t.surface], ['טקסט', t.text], ['הדגשה', t.accent], ['משני', t.accent2], ['כהה', t.dark]]
    .filter(([, v], i, a) => v && a.findIndex(([, w]) => w?.toLowerCase() === v.toLowerCase()) === i);
  const waText = `היי עדן, ראיתי באתר את הפרויקט של ${p.name} ואשמח לאתר ברמה כזאת לעסק שלי`;

  const body = `<body class="page-case">
${header({ home: false })}
<main id="main" class="case case-${esc(p.slug)} case-${t.mode === 'light' ? 'light' : 'dark'}" style="${esc(style)}">
  <section class="case-hero" aria-labelledby="case-title">
    <div class="container">
      <nav class="crumbs" aria-label="פירורי לחם"><a href="/#work">${icon('arrowLeft', { size: 16, cls: 'flip' })} כל העבודות</a><span aria-hidden="true">/</span><span aria-current="page">${esc(p.name)}</span></nav>
      <div class="case-hero-grid">
        <div class="case-hero-copy">
          <p class="case-kicker">${esc(p.name)} · ${esc(p.subtitle || typeName)}</p>
          <h1 id="case-title">${esc(c.headline)}</h1>
          <p class="case-lead">${esc(c.intro)}</p>
          <div class="case-ctas">
            <a class="c-btn c-btn-accent" href="${esc(p.url)}" ${ext}>לאתר החי ${icon('externalLink', { size: 18 })}<span class="sr-only">(נפתח בלשונית חדשה)</span></a>
            <a class="c-btn c-btn-line" href="#case-ux">מה עשיתי ${icon('arrowLeft', { size: 18 })}</a>
          </div>
        </div>
        <div class="case-hero-visual">
          <div class="c-browser"><div class="c-bar" aria-hidden="true"><i></i><i></i><i></i><span dir="ltr">${esc(host)}</span></div>${picture(desk, { alt: `עמוד הבית של ${p.name}`, sizes: '(min-width: 1000px) 640px, 92vw', eager: true })}</div>
          ${mob ? `<div class="c-phone">${picture(mob, { alt: `${p.name} בנייד`, sizes: '170px', eager: true })}</div>` : ''}
        </div>
      </div>
      <dl class="case-meta">
        <div><dt>סוג</dt><dd>${esc(typeName)}</dd></div>
        <div><dt>תחום</dt><dd>${esc(c.meta?.field || p.subtitle || '')}</dd></div>
        <div><dt>פלטפורמה</dt><dd>${esc(c.meta?.platform || '')}</dd></div>
        <div><dt>מה עשיתי</dt><dd><ul class="c-chips">${(c.meta?.role || []).map((r) => `<li>${esc(r)}</li>`).join('')}</ul></dd></div>
      </dl>
    </div>
  </section>

  <section class="case-section case-story" aria-label="האתגר והגישה">
    <div class="container story-grid">
      <article class="story reveal"><span class="story-num" aria-hidden="true">01</span><h2>האתגר</h2><p>${esc(c.challenge)}</p></article>
      <article class="story reveal"><span class="story-num" aria-hidden="true">02</span><h2>הגישה שלי</h2><p>${esc(c.approach)}</p></article>
    </div>
  </section>

  <section class="case-section case-design" aria-labelledby="design-title">
    <div class="container">
      <div class="c-head reveal"><span class="c-kicker">שפת העיצוב</span><h2 id="design-title">איך זה נראה — ולמה</h2></div>
      <div class="design-grid">
        <div class="palette reveal" aria-label="פלטת הצבעים של האתר">
          <h3>פלטת צבעים</h3>
          <ul>${swatches.map(([n, v]) => `<li><span class="sw" style="background:${esc(v)}"></span><b>${n}</b><code dir="ltr">${esc(v.toUpperCase())}</code></li>`).join('')}</ul>
        </div>
        <div class="type-card reveal">
          <h3>טיפוגרפיה</h3>
          <p class="type-sample" aria-hidden="true">אבג<span>Aa</span></p>
          <p class="type-name" dir="ltr">${esc(t.headFont)}${t.bodyFont !== t.headFont ? ` + ${esc(t.bodyFont)}` : ''} · ${esc(String(t.headWeight || 700))}</p>
        </div>
      </div>
      ${c.designNotes?.length ? `<ul class="notes">${c.designNotes.map((n) => `<li class="note reveal"><h3>${esc(n.title)}</h3><p>${esc(n.text)}</p></li>`).join('')}</ul>` : ''}
    </div>
  </section>

  ${full ? `<section class="case-section case-scroll" aria-labelledby="scroll-title">
    <div class="container">
      <div class="c-head reveal"><span class="c-kicker">סיור באתר</span><h2 id="scroll-title">גוללים בעמוד הבית</h2><p>העמוד המלא, מלמעלה עד הפוטר. אפשר לגלול בתוך המסגרת.</p></div>
      <div class="scroll-stage reveal">
        <div class="c-browser c-browser-tall"><div class="c-bar" aria-hidden="true"><i></i><i></i><i></i><span dir="ltr">${esc(host)}</span></div>
          <div class="scroll-window" tabindex="0" role="region" aria-label="צילום מסך מלא של עמוד הבית — ניתן לגלול" data-autoscroll>${picture(full, { alt: `צילום מסך מלא של עמוד הבית של ${p.name}`, sizes: '(min-width: 1000px) 820px, 92vw' })}</div>
        </div>
        ${mob ? `<div class="c-phone c-phone-lg">${picture(mob, { alt: '', sizes: '240px' })}</div>` : ''}
      </div>
    </div>
  </section>` : ''}

  <section class="case-section case-ux" id="case-ux" aria-labelledby="ux-title">
    <div class="container">
      <div class="c-head reveal"><span class="c-kicker">UX / UI</span><h2 id="ux-title">ההחלטות שעושות את ההבדל</h2></div>
      <ol class="ux-grid">${(c.ux || []).map((u, i) => `<li class="ux-card reveal"><span class="ux-num" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><h3>${esc(u.title)}</h3><p>${esc(u.text)}</p></li>`).join('')}</ol>
    </div>
  </section>

  ${c.features?.length ? `<section class="case-section case-features" aria-labelledby="feat-title">
    <div class="container">
      <div class="c-head reveal"><span class="c-kicker">מה יש באתר</span><h2 id="feat-title">ארגז הכלים של ${esc(p.name)}</h2></div>
      <ul class="feat-list reveal">${c.features.map((f) => `<li>${icon('check', { size: 18 })}${esc(f)}</li>`).join('')}</ul>
    </div>
  </section>` : ''}

  <section class="case-cta" aria-label="בואו נדבר">
    <div class="container case-cta-inner reveal">
      <h2>רוצים אתר ברמה הזאת לעסק שלכם?</h2>
      <p>ספרו לי על העסק, ואחזור אליכם עם כיוון, לוח זמנים והצעת מחיר.</p>
      <div class="case-ctas">
        <a class="btn btn-neon btn-lg" href="${waLink(waText)}" ${ext}>${icon('whatsapp', { size: 22 })} בואו נדבר בוואטסאפ</a>
        <a class="btn btn-ghost btn-lg" href="${esc(p.url)}" ${ext}>לאתר של ${esc(p.name)} ${icon('externalLink', { size: 18 })}</a>
      </div>
    </div>
  </section>

  <nav class="case-next" aria-label="פרויקטים נוספים">
    <div class="container next-grid">
      <a class="next-link" href="/work/${prev.slug}/"><small>${icon('arrowLeft', { size: 16, cls: 'flip' })} הפרויקט הקודם</small><b>${esc(prev.name)}</b><span>${esc(prev.subtitle || '')}</span></a>
      <a class="next-link is-next" href="/work/${next.slug}/"><small>הפרויקט הבא ${icon('arrowLeft', { size: 16 })}</small><b>${esc(next.name)}</b><span>${esc(next.subtitle || '')}</span></a>
    </div>
  </nav>
</main>
${footer({ home: false })}`;
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'CreativeWork', name: `${p.name} — ${p.subtitle || ''}`, headline: c.headline, description: c.intro, url: `${ORIGIN}/work/${p.slug}/`, image: ORIGIN + desk.src, creator: { '@type': 'Person', name: B.name }, about: p.url },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'עבודות', item: `${ORIGIN}/#work` }, { '@type': 'ListItem', position: 2, name: p.name, item: `${ORIGIN}/work/${p.slug}/` }] },
  ];
  return head({ title: `${p.name} — ${p.subtitle || typeName} | עבודות של ${B.name}`, description: c.intro.slice(0, 160), canonical: `${ORIGIN}/work/${p.slug}/`, jsonld, extraFonts: t.fonts || '', preload: `<link rel="preload" as="image" href="${desk.src}" imagesrcset="${desk.srcset}" imagesizes="(min-width: 1000px) 640px, 92vw">` }) + body;
}

function pageAccessibility() {
  const body = `<body class="page-text">
${header({ home: false })}
<main id="main">
  <section class="page-hero"><div class="container"><h1>הצהרת נגישות</h1></div></section>
  <div class="container prose">
    <p>אני רואה חשיבות רבה בכך שהאתר יהיה נגיש לכל אחד, ופועל להנגשתו בהתאם לתקן הישראלי ת"י 5568 ולהנחיות WCAG 2.1 ברמה AA.</p>
    <h2>מה נעשה באתר</h2>
    <ul>
      <li>מבנה כותרות היררכי ושימוש ברכיבי HTML סמנטיים.</li>
      <li>ניווט מלא במקלדת, קישור "דלג לתוכן" וסימון פוקוס בולט.</li>
      <li>ניגודיות צבעים של 4.5:1 לפחות לטקסט, וטקסט חלופי לתמונות.</li>
      <li>התאמה מלאה לנייד ולהגדלת טקסט, ללא גלילה אופקית.</li>
      <li>כיבוד הגדרת "הפחתת תנועה" של מערכת ההפעלה.</li>
      <li>תפריט נגישות: הגדלת טקסט, ניגודיות גבוהה, הדגשת קישורים, עצירת אנימציות וגופן קריא.</li>
    </ul>
    <h2>נתקלתם בבעיה?</h2>
    <p>אם נתקלתם ברכיב שאינו נגיש, אשמח לשמוע ולתקן:</p>
    <ul>
      <li>טלפון: <a href="tel:${B.phoneIntl}" dir="ltr">${esc(B.phone)}</a></li>
      <li>אימייל: <a href="mailto:${esc(B.email)}">${esc(B.email)}</a></li>
    </ul>
    <p>הצהרה זו עודכנה לאחרונה: ${new Date().toLocaleDateString('he-IL')}.</p>
  </div>
</main>
${footer({ home: false })}`;
  return head({ title: `הצהרת נגישות | ${B.name}`, description: `הצהרת הנגישות של האתר של ${B.name}`, canonical: ORIGIN + '/accessibility/' }) + body;
}

function page404() {
  const body = `<body class="page-text">
${header({ home: false })}
<main id="main">
  <section class="page-hero"><div class="container"><span class="big-404" aria-hidden="true">404</span><h1>העמוד לא נמצא</h1><p class="page-lead">ייתכן שהקישור השתנה. אפשר לחזור לעמוד הבית — או פשוט לשלוח לי הודעה.</p>
  <div class="hero-ctas"><a class="btn btn-ink" href="/">לעמוד הבית ${icon('arrowLeft', { size: 18 })}</a><a class="btn btn-wa" href="${waLink(SITE.whatsappMessages.default)}" ${ext}>${icon('whatsapp', { size: 20 })} וואטסאפ</a></div></div></section>
</main>
${footer({ home: false })}`;
  return head({ title: `העמוד לא נמצא | ${B.name}`, description: 'העמוד לא נמצא', canonical: ORIGIN + '/', noindex: true }) + body;
}

// ---------- Build ----------
async function write(rel, html) {
  const f = path.join(OUT, rel);
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, html);
}

async function brandAssets() {
  // favicon: ink monogram on a yellow tile
  const tile = (size, pad) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#C4FF3D"/><svg x="${pad}" y="${pad}" width="${100 - pad * 2}" height="${100 - pad * 2}" viewBox="378 566 1176 799" fill="#121016">${LOGO_PATHS}</svg></svg>`;
  await write('favicon.svg', tile(64, 16));
  await sharp(Buffer.from(tile(48, 16))).png().toFile(path.join(OUT, 'favicon-48.png'));
  await sharp(Buffer.from(tile(180, 18).replace('rx="22"', 'rx="0"'))).png().toFile(path.join(OUT, 'apple-touch-icon.png'));
  // social share image: media/site/og.jpg (made by `node tools/og.mjs`), served under a content-hashed
  // name so WhatsApp/Facebook fetch the new image whenever it changes
  const ogSrc = SITE.seo.ogImage && fss.existsSync(path.join(MEDIA, SITE.seo.ogImage)) ? path.join(MEDIA, SITE.seo.ogImage) : null;
  if (ogSrc) {
    const buf = await fs.readFile(ogSrc);
    const name = `og-${crypto.createHash('md5').update(buf).digest('hex').slice(0, 8)}.jpg`;
    await write(name, buf);
    OG_URL = `${ORIGIN}/${name}`;
    return;
  }
  // fallback: logo tile + featured project screenshot
  const projects = ALL_PROJECTS.filter((p) => !p.hidden);
  const p = projects.find((x) => x.featured) || projects[0];
  const shot = await sharp(mediaFile(p.desktop)).extract({ left: 0, top: 0, width: 1440, height: 900 }).resize(640, 400).png().toBuffer();
  const frame = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#FFF6E6"/><rect x="40" y="40" width="1120" height="550" rx="28" fill="#FF5C8A" stroke="#121016" stroke-width="6"/><rect x="476" y="106" width="664" height="436" rx="16" fill="#121016"/><rect x="460" y="90" width="664" height="436" rx="16" fill="#fff" stroke="#121016" stroke-width="6"/><rect x="100" y="165" width="300" height="300" rx="40" fill="#FFD23F" stroke="#121016" stroke-width="6"/><svg x="140" y="205" width="220" height="220" viewBox="378 566 1176 799" fill="#121016">${LOGO_PATHS}</svg></svg>`);
  const og = path.join(OUT, 'og.jpg');
  await sharp(frame).composite([{ input: shot, left: 472, top: 114 }]).jpeg({ quality: 85, mozjpeg: true }).toFile(og);
  OG_URL = ORIGIN + '/og.jpg';
}

async function main() {
  const t0 = Date.now();
  validate();
  await fs.mkdir(OUT, { recursive: true });
  for (const e of await fs.readdir(OUT)) if (e !== 'img') await fs.rm(path.join(OUT, e), { recursive: true, force: true });

  const css = (await fs.readFile(path.join(ROOT, 'src', 'style.css'), 'utf8')) + '\n' + (await fs.readFile(path.join(ROOT, 'src', 'case.css'), 'utf8'));
  const js = (await fs.readFile(path.join(ROOT, 'src', 'app.js'), 'utf8')).replace('__WA__', B.whatsapp);
  const h = (s) => crypto.createHash('md5').update(s).digest('hex').slice(0, 8);
  CSS_URL = `/assets/style.${h(css)}.css`; JS_URL = `/assets/app.${h(js)}.js`;
  await write(CSS_URL, css);
  await write(JS_URL, js);
  await brandAssets();

  await write('index.html', await pageHome());
  const visible = ALL_PROJECTS.filter((p) => !p.hidden);
  for (const p of visible) await write(`work/${p.slug}/index.html`, await pageCase(p, visible));
  await write('accessibility/index.html', pageAccessibility());
  await write('404.html', page404());

  const today = new Date().toISOString().slice(0, 10);
  await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['/', ...visible.map((p) => `/work/${p.slug}/`), '/accessibility/'].map((u) => `  <url><loc>${ORIGIN}${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  // web app manifest: neon browser/app bar when the site is installed or opened from the home screen
  await write('site.webmanifest', JSON.stringify({ name: `${B.name} — ${B.role}`, short_name: B.name, lang: 'he', dir: 'rtl', start_url: '/', display: 'standalone', theme_color: '#C4FF3D', background_color: '#07080A', icons: [{ src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }, { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' }] }, null, 2));
  await write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);

  let removed = 0;
  for (const f of await fs.readdir(path.join(OUT, 'img'))) if (!imgGenerated.has(f)) { await fs.rm(path.join(OUT, 'img', f)); removed++; }
  const shown = ALL_PROJECTS.filter((p) => !p.hidden).length;
  console.log(`Built home (${shown} projects, ${ALL_TESTIMONIALS.filter((t) => !t.hidden).length} testimonials, ${FAQ.length} FAQ) in ${((Date.now() - t0) / 1000).toFixed(1)}s → dist/${removed ? ` (removed ${removed} unused images)` : ''}`);
  for (const w of warnings) console.warn('⚠ ' + w);
}
main().catch((e) => { console.error('\n✖ ' + e.message + '\n'); process.exit(1); });
