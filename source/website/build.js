#!/usr/bin/env node
/* Builds the omajong.nl website (Dutch at the root, English under /en/) into a folder.

     node source/website/build.js                 -> source/website/dist/
     node source/website/build.js <out>           -> <out>/
     node source/website/build.js --check         build to a temp folder and check every page and link
     node source/website/build.js --preview <out> links end in index.html (for viewing without a web server)
     node source/website/build.js --live <out>    refuses when a page still has an open [TODO]

   Pages are fragments in pages/<lang>/<key>.html. The first line is a JSON comment with the
   page's title and description. In a fragment:
     {{link:<key>}}   the address of another page in the same language (keys in PAGES below)
     {{alt}}          the address of this page in the other language
     {{root}}         the way back to the site root (for /assets, /img)
     {{cfg:<name>}}   a value from config.json
     {{if:<name>}}...{{else}}...{{end}}   the first part when config.json's <name> is true or a non-empty string, else the second (no nesting)
     <mark class="todo">...</mark>   something the owner still has to fill in (--live refuses these)
   No dependencies: plain Node. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { createHash } = require('crypto');

const HERE = __dirname, SOURCE = path.join(HERE, '..'), REPO = path.join(SOURCE, '..');
const CFG = JSON.parse(fs.readFileSync(path.join(HERE, 'config.json'), 'utf8'));
if (CFG.gameOnSite) CFG.gameUrl = '/play/';   // the game lives on this site (README.md, "Moving the game")
// Bust long-lived asset caches whenever the content changes.
const assetVersion = f => createHash('sha256').update(fs.readFileSync(path.join(HERE, 'assets', f))).digest('hex').slice(0, 12);
const CSS_VERSION = assetVersion('site.css'), JS_VERSION = assetVersion('site.js');
const LANGS = ['nl', 'en'];
// key -> address per language ('' = the root of that language)
const PAGES = {
  home: { nl: '', en: 'en/' },
  invite: { nl: 'uitnodiging/', en: 'en/invite/' },
  pass: { nl: 'familiepas/', en: 'en/family-pass/' },
  passDone: { nl: 'familiepas/klaar/', en: 'en/family-pass/done/' },   // Mollie sends the buyer back here (functions/lib/mollie.js)
  adfree: { nl: 'reclamevrij/', en: 'en/ad-free/' },                  // the solo ad-free pass (the game opens it with ?p=<player>)
  adfreeDone: { nl: 'reclamevrij/klaar/', en: 'en/ad-free/done/' },
  help: { nl: 'hulp/', en: 'en/help/' },
  privacy: { nl: 'privacy/', en: 'en/privacy/' },
  terms: { nl: 'voorwaarden/', en: 'en/terms/' },
  delete: { nl: 'verwijderen/', en: 'en/delete/' },
  contact: { nl: 'contact/', en: 'en/contact/' },
};
const UI = {
  nl: { lang: 'English', langCode: 'en', play: 'Speel gratis', pass: 'Familiepas', help: 'Hulp', menu: 'Menu',
    privacy: 'Privacy', terms: 'Voorwaarden', delete: 'Gegevens verwijderen', contact: 'Contact', skip: 'Naar de inhoud',
    tag: 'Beat grandma at her own game!', home: 'Omajong, naar de beginpagina' },
  en: { lang: 'Nederlands', langCode: 'nl', play: 'Play free', pass: 'Family Pass', help: 'Help', menu: 'Menu',
    privacy: 'Privacy', terms: 'Terms', delete: 'Delete my data', contact: 'Contact', skip: 'Skip to content',
    tag: 'Beat grandma at her own game!', home: 'Omajong, to the home page' },
};

const args = process.argv.slice(2);
const check = args.includes('--check'), preview = args.includes('--preview'), live = args.includes('--live');
const outArg = args.find(a => !a.startsWith('--'));
const OUT = check ? fs.mkdtempSync(path.join(os.tmpdir(), 'omajong-')) : path.resolve(outArg || path.join(HERE, 'dist'));

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const depth = addr => addr.split('/').filter(Boolean).length;
// English first (owner, 2026-12-15: "We should advertise and go out in English"). A Dutch page sends a
// visitor on to its English twin, keeping ?query and #hash, only when: they never picked a language here
// (the switch link stores it), none of their browser languages is Dutch, and it is not a search robot.
// Dutch addresses stay the same, so invites (/uitnodiging/?c=) and the Play privacy links keep working.
const langRedirect = (en) => `<script>(function(){try{if(localStorage.getItem('lang'))return;}catch(e){}
var l=(navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||'']).join(',');
if(/(^|,)nl/i.test(l)||/bot|crawl|spider|slurp|preview|lighthouse/i.test(navigator.userAgent))return;
location.replace(${JSON.stringify(en)}+location.search+location.hash);})();</script>\n`;
const rel = (from, to) => {               // relative link from page address `from` to page address `to`
  const up = '../'.repeat(depth(from));
  const target = to + (preview ? 'index.html' : '');
  return (up + target) || './';
};

function readPage(lang, key) {
  const file = path.join(HERE, 'pages', lang, (key === 'pass' && CFG.familyLaunch && !CFG.passOnSale ? 'passLaunch' : key) + '.html');
  const text = fs.readFileSync(file, 'utf8');
  const m = /^<!--(\{[\s\S]*?\})-->\n/.exec(text);
  if (!m) throw new Error(file + ': first line must be <!--{"title":...,"desc":...}-->');
  return { meta: JSON.parse(m[1]), body: text.slice(m[0].length), file };
}

const CONTENT = JSON.parse(fs.readFileSync(path.join(HERE, 'content.json'), 'utf8'));

function installActions(lang, addr) {
  const nl = lang === 'nl', help = rel(addr, PAGES.help[lang]);
  return `<div class="sunny-install">
    <div data-show="ios"><a class="btn" href="${help}#iphone-install">${nl ? 'Zet op beginscherm' : 'Add to Home Screen'}</a><p>${nl ? 'Open in Safari en tik op Deel → Zet op beginscherm.' : 'Open in Safari and tap Share → Add to Home Screen.'}</p></div>
    <div data-show="android"><a class="btn" href="${esc(CFG.apkUrl)}">${nl ? 'Download de APK' : 'Download the APK'}</a><p><a href="${help}#android-install">${nl ? 'Zo installeer je Omajong op Android' : 'How to install Omajong on Android'}</a></p></div>
    <div data-show="desktop"><a class="btn" href="${help}#${nl ? 'installeren' : 'install'}">${nl ? 'Zet Omajong op je telefoon' : 'Get Omajong on your phone'}</a></div>
    <a class="sunny-browser-link" href="${esc(CFG.gameUrl)}" data-game>${nl ? 'Liever eerst spelen in je browser?' : 'Prefer to try it in your browser first?'}</a>
  </div>`;
}

function sunnyGallery(lang, addr) {
  const ui = lang === 'nl' ? ['Vorige afbeelding', 'Volgende afbeelding', 'Afbeelding', 'Veeg voor meer'] : ['Previous image', 'Next image', 'Image', 'Swipe for more'];
  const copy = CONTENT[lang], slides = CONTENT.slides, root = '../'.repeat(depth(addr));
  if (!copy || !Array.isArray(slides) || !slides.length || slides.length > 12) throw new Error('content.json: add 1–12 gallery images');
  const mult = slides.length > 1;
  const first = slides[0][lang] || {};
  return `<div class="wrap sunny-still">
    <div><p class="sunny-still-kicker">${esc(copy.kicker)}</p><div class="sunny-story" aria-live="polite" aria-atomic="true"><h2 id="shots-h" data-slide-title>${esc(first.title || copy.heading)}</h2><p class="sunny-still-lead" data-slide-description>${esc(first.description || copy.intro)}</p></div>${installActions(lang, addr)}</div>
    <div class="sunny-gallery" data-gallery data-label="${ui[2]}">
      <div class="sunny-track" ${mult ? 'tabindex="0" role="group" aria-label="${esc(copy.kicker)}"' : ''}>
        ${slides.map(({ image: defaultImage, panel, width, height, [lang]: text }, index) => {
          const image = text?.image || defaultImage;
          if (!/^[a-zA-Z0-9_-]+\.(webp|png|jpe?g)$/.test(image) || !text?.alt?.trim() ||
              !fs.existsSync(path.join(HERE, 'assets', image))) throw new Error(`content.json: invalid slide ${index + 1} image or alt text`);
          const w = Number.isSafeInteger(width) && width > 0 ? width : 1080;
          const h = Number.isSafeInteger(height) && height > 0 ? height : 1920;
          let art = `<img src="${root}assets/${image}" alt="${esc(text.alt)}" loading="${index === 0 ? 'eager' : 'lazy'}" decoding="async" width="${w}" height="${h}">`;
          if (panel) {
            const { x, y, w, h, sourceWidth, sourceHeight } = panel;
            if (![x, y, w, h, sourceWidth, sourceHeight].every(Number.isInteger) ||
                x < 0 || y < 0 || w < 1 || h < 1 || x + w > sourceWidth || y + h > sourceHeight) {
              throw new Error(`content.json: invalid image window at slide ${index + 1}`);
            }
            art = `<span class="sunny-image-window" style="--panel-ratio:${w}/${h};--panel-x:${-100*x/w}%;--panel-y:${-100*y/h}%;--panel-width:${100*sourceWidth/w}%"><img src="${root}assets/${image}" alt="${esc(text.alt)}" loading="lazy" decoding="async" width="${sourceWidth}" height="${sourceHeight}"></span>`;
          }
          return `<figure class="sunny-slide" data-title="${esc(text.title || text.caption || copy.heading)}" data-description="${esc(text.description || copy.intro)}">${art}${text.caption ? `<figcaption>${esc(text.caption)}</figcaption>` : ''}</figure>`;
        }).join('')}
      </div>
      ${mult ? `<div class="sunny-controls" hidden><button type="button" data-prev aria-label="${ui[0]}">←</button><span data-position aria-live="polite">${ui[2]} 1 / ${slides.length}</span><button type="button" data-next aria-label="${ui[1]}">→</button></div><p class="sunny-hint">${ui[3]}</p>` : ''}
    </div>
  </div>`;
}

function fill(text, lang, key, addr, file) {
  const other = LANGS.find(l => l !== lang);
  return text
    .replace('{{sunnyGallery}}', () => sunnyGallery(lang, addr))
    .replace('{{installActions}}', () => installActions(lang, addr))
    .replace(/\{\{if:(\w+)\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{end\}\}/g, (_, n, yes, no = '') => {
      if (!(n in CFG)) throw new Error(`${file}: unknown setting {{if:${n}}}`);
      return CFG[n] === true || (typeof CFG[n] === 'string' && CFG[n].trim().length > 0) ? yes : no;
    })
    .replace(/\{\{link:([a-z]+)(#[\w-]+)?\}\}/g, (_, k, hash) => {
      if (!PAGES[k]) throw new Error(`${file}: unknown page {{link:${k}}}`);
      return rel(addr, PAGES[k][lang]) + (hash || '');
    })
    .replace(/\{\{alt\}\}/g, () => rel(addr, PAGES[key][other]))
    .replace(/\{\{root\}\}/g, () => '../'.repeat(depth(addr)))
    .replace(/\{\{cfg:(\w+)\}\}/g, (_, n) => {
      if (!(n in CFG)) throw new Error(`${file}: unknown setting {{cfg:${n}}}`);
      return esc(CFG[n]);
    });
}

function layout(lang, key, addr, meta, body) {
  const u = UI[lang], other = u.langCode, root = '../'.repeat(depth(addr));
  const L = k => rel(addr, PAGES[k][lang]);
  const canonical = CFG.site + '/' + addr;
  const altUrl = CFG.site + '/' + PAGES[key][other];
  const title = key === 'home' ? meta.title : `${meta.title} · Omajong`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(meta.desc)}">
<meta name="theme-color" content="#f4fbff">
<link rel="canonical" href="${canonical}">
<link rel="alternate" hreflang="${lang}" href="${canonical}">
<link rel="alternate" hreflang="${other}" href="${altUrl}">
<link rel="alternate" hreflang="x-default" href="${CFG.site}/${PAGES[key].en}">
${lang === 'nl' ? langRedirect(rel(addr, PAGES[key].en)) : ''}
<meta property="og:title" content="${esc(meta.title)}">
<meta property="og:description" content="${esc(meta.desc)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${CFG.site}/img/icon.png">
<link rel="icon" href="${root}favicon.png">
<link rel="apple-touch-icon" href="${root}img/icon180.png">
<link rel="preload" href="${root}assets/fonts/nunito-latin-900-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}assets/site.css?v=${CSS_VERSION}">
${meta.noindex ? '<meta name="robots" content="noindex">\n' : ''}</head>
<body class="p-${key}">
<a class="skip" href="#main">${u.skip}</a>
<header class="top">
  <div class="wrap top-in">
    <a class="logo" href="${L('home')}" aria-label="${u.home}"><img class="brand-icon" src="${root}img/icon.png" alt="" width="44" height="44"><span>Omajong</span></a>
    <nav class="nav" aria-label="${u.menu}">
${CFG.circlesPublic ? `      <a href="${L('pass')}"${key === 'pass' ? ' aria-current="page"' : ''}>${u.pass}</a>` : ''}
      <a href="${L('help')}"${key === 'help' ? ' aria-current="page"' : ''}>${u.help}</a>
      <a href="${rel(addr, PAGES[key][other])}" hreflang="${other}" lang="${other}" data-lang="${other}">${u.lang}</a>
      <a class="btn btn-sm" href="${esc(CFG.gameUrl)}" data-game>${u.play}</a>
    </nav>
  </div>
</header>
<main id="main">
${body.trim()}
</main>
<footer class="foot">
  <div class="wrap foot-in">
    <div>
      <a class="logo" href="${L('home')}"><img class="brand-icon" src="${root}img/icon.png" alt="" width="44" height="44"><span>Omajong</span></a>
      <p class="slogan" lang="en">${u.tag}</p>
    </div>
    <nav class="foot-links" aria-label="${u.menu}">
${CFG.circlesPublic ? `      <a href="${L('pass')}">${u.pass}</a>` : ''}
      <a href="${L('help')}">${u.help}</a>
      <a href="${L('privacy')}">${u.privacy}</a>
      <a href="${L('terms')}">${u.terms}</a>
      <a href="${L('delete')}">${u.delete}</a>
      <a href="${L('contact')}">${u.contact}</a>
      <a href="${rel(addr, PAGES[key][other])}" hreflang="${other}" lang="${other}" data-lang="${other}">${u.lang}</a>
    </nav>
    <p class="legal">© ${CFG.year} Omajong · ${lang === 'nl' ? 'KvK' : 'Dutch Chamber of Commerce (KvK)'} ${CFG.kvk}</p>
  </div>
</footer>
<script src="${root}assets/site.js?v=${JS_VERSION}" defer></script>
</body>
</html>
`;
}

function copyDir(from, to, filter = () => true) {
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(from)) {
    const a = path.join(from, f), b = path.join(to, f);
    if (fs.statSync(a).isDirectory()) copyDir(a, b, filter);
    else if (filter(f)) fs.copyFileSync(a, b);
  }
}

function build() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const written = [];
  for (const lang of LANGS) for (const key of Object.keys(PAGES)) {
    const addr = PAGES[key][lang];
    const { meta, body, file } = readPage(lang, key);
    const html = layout(lang, key, addr, meta, fill(body, lang, key, addr, file));
    const dest = path.join(OUT, addr, 'index.html');
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, html);
    written.push({ lang, key, addr, dest, html });
  }
  // 404: one bilingual page at the root, links from the root
  const nf = readPage('nl', '404');
  const nfHtml = layout('nl', 'home', '', nf.meta, fill(nf.body, 'nl', 'home', '', nf.file))
    .replace('<link rel="canonical"', '<meta name="robots" content="noindex">\n<link rel="canonical"')
    .replace(/<script>\(function\(\)\{try\{if\(localStorage[\s\S]*?<\/script>\n/, '');   // the 404 page is bilingual: never send it away
  fs.writeFileSync(path.join(OUT, '404.html'), nfHtml);
  written.push({ lang: 'nl', key: '404', addr: '404.html', dest: path.join(OUT, '404.html'), html: nfHtml });

  copyDir(path.join(HERE, 'assets'), path.join(OUT, 'assets'));
  copyDir(path.join(SOURCE, 'www', 'fonts'), path.join(OUT, 'assets', 'fonts'), f => /^nunito-latin-(700|800|900)-normal\.woff2$/.test(f));
  copyDir(path.join(SOURCE, 'site', 'img'), path.join(OUT, 'img'), f => !/^qr\.svg$/.test(f));
  fs.copyFileSync(path.join(SOURCE, 'site', 'favicon.png'), path.join(OUT, 'favicon.png'));
  // app-ads.txt: AdMob checks that the ads in the app are sold for its developer's own site (the Play listing's website)
  if (CFG.admobPublisherId) {
    if (!/^pub-\d{10,20}$/.test(CFG.admobPublisherId)) throw new Error('config.json: admobPublisherId must look like pub-1234567890123456');
    fs.writeFileSync(path.join(OUT, 'app-ads.txt'), `google.com, ${CFG.admobPublisherId}, DIRECT, f08c47fec0942fa0\n`);
  }
  // ads.txt: AdSense checks the same for the game's ads in the browser (iPhone and web, features/ads/web.js)
  if (CFG.adsensePublisherId) {
    if (!/^pub-\d{10,20}$/.test(CFG.adsensePublisherId)) throw new Error('config.json: adsensePublisherId must look like pub-1234567890123456');
    fs.writeFileSync(path.join(OUT, 'ads.txt'), `google.com, ${CFG.adsensePublisherId}, DIRECT, f08c47fec0942fa0\n`);
  }
  fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${CFG.site}/sitemap.xml\n`);
  const urls = written.filter(w => w.key !== '404' && w.key !== 'invite' && w.key !== 'passDone' && w.key !== 'adfreeDone').map(w => `  <url><loc>${CFG.site}/${w.addr}</loc></url>`);
  fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
  return written;
}

function verify(written) {
  const problems = [];
  let todos = 0;
  for (const w of written) {
    if (/\{\{/.test(w.html)) problems.push(`${w.addr}: unfilled {{...}}`);
    const n = (w.html.match(/class="todo"/g) || []).length;
    todos += n;
    if ((w.html.match(/<h1[\s>]/g) || []).length !== 1) problems.push(`${w.addr || '/'}: needs exactly one <h1>`);
    // every relative link and asset must exist in the output
    for (const m of w.html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const u = m[1];
      if (/^(https?:|mailto:|tel:|#|data:|\/)/.test(u)) continue;   // absolute links only on the 404 page
      const clean = u.split('#')[0].split('?')[0];
      if (!clean) continue;
      let target = path.resolve(path.dirname(w.dest), clean);
      if (clean.endsWith('/') || clean === '.' || clean === './') target = path.join(target, 'index.html');
      if (!fs.existsSync(target)) problems.push(`${w.addr || '/'}: broken link ${u}`);
    }
  }
  return { problems, todos };
}

const written = build();
const { problems, todos } = verify(written);
for (const p of problems) console.error('✗ ' + p);
console.log(`${written.length} pages in ${OUT}; ${todos} open [TODO] marks; ${problems.length} problems`);
if (check) fs.rmSync(OUT, { recursive: true, force: true });
if (problems.length) process.exit(1);
if (live && todos) { console.error('✗ --live: fill in every [TODO] first (search for class="todo" in pages/)'); process.exit(1); }

