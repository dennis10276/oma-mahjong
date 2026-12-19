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
     {{if:<name>}}...{{else}}...{{end}}   the first part when config.json's <name> is true or a non-empty string, else the second (may nest)
     <mark class="todo">...</mark>   something the owner still has to fill in (--live refuses these)
   No dependencies: plain Node. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { createHash } = require('crypto');

const HERE = __dirname, SOURCE = path.join(HERE, '..'), REPO = path.join(SOURCE, '..');
const CFG = JSON.parse(fs.readFileSync(path.join(HERE, 'config.json'), 'utf8'));
// androidUrl: where the Android buttons point: Google Play once playStoreUrl is filled in, the APK until then
// The Android app itself is on this site too (apkOnSite): the repository's OmasMahjong.apk is copied to /Omajong.apk,
// so the download is at omajong.nl like everything else. apk.yml builds that file after every release and then
// starts the Website workflow again (source/tools/apk.yml).
const APK = path.join(REPO, 'OmasMahjong.apk');
if (CFG.apkOnSite && fs.existsSync(APK)) CFG.apkUrl = '/Omajong.apk';
CFG.androidUrl = (typeof CFG.playStoreUrl === 'string' && CFG.playStoreUrl.trim()) || CFG.apkUrl;
// androidHome: the Android button at the top of the home page: Google Play, or the install steps further down
CFG.androidHome = (typeof CFG.playStoreUrl === 'string' && CFG.playStoreUrl.trim()) || '#install';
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
    tag: 'Beat grandma at her own game!', home: 'Oma\'s Mahjong, naar de beginpagina' },
  en: { lang: 'Nederlands', langCode: 'nl', play: 'Play free', pass: 'Family Pass', help: 'Help', menu: 'Menu',
    privacy: 'Privacy', terms: 'Terms', delete: 'Delete my data', contact: 'Contact', skip: 'Skip to content',
    tag: 'Beat grandma at her own game!', home: 'Oma\'s Mahjong, to the home page' },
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

function fill(text, lang, key, addr, file) {
  const other = LANGS.find(l => l !== lang);
  // {{if}} blocks may be nested: resolve the innermost ones first (a block with no {{if: inside it).
  const inner = /\{\{if:(\w+)\}\}((?:(?!\{\{if:)[\s\S])*?)(?:\{\{else\}\}((?:(?!\{\{if:)[\s\S])*?))?\{\{end\}\}/g;
  for (let guard = 0; inner.test(text) && guard < 20; guard++) {
    inner.lastIndex = 0;
    text = text.replace(inner, (_, n, yes, no = '') => {
      if (!(n in CFG)) throw new Error(`${file}: unknown setting {{if:${n}}}`);
      return CFG[n] === true || (typeof CFG[n] === 'string' && CFG[n].trim().length > 0) ? yes : no;
    });
    inner.lastIndex = 0;
  }
  return text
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

// {{cfg:<name>}} in a page's title and description (plain text, escaped where it is written)
const metaText = (s, file) => String(s).replace(/\{\{cfg:(\w+)\}\}/g, (_, n) => {
  if (!(n in CFG)) throw new Error(`${file}: unknown setting {{cfg:${n}}}`);
  return CFG[n];
});
// The home page tells search engines which app this is, by its Play Store name and short description (schema.org).
const appData = (lang) => `<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org', '@type': 'MobileApplication', name: CFG.appName, alternateName: 'Oma\'s Mahjong',
  description: lang === 'nl' ? CFG.shortDescNl : CFG.shortDescEn, inLanguage: lang, applicationCategory: 'GameApplication',
  operatingSystem: 'Android, iOS, Web', url: CFG.site + '/' + PAGES.home[lang],
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
}).replace(/</g, '\\u003c')}</script>\n`;

function layout(lang, key, addr, meta, body) {
  meta = { ...meta, title: metaText(meta.title, key), desc: metaText(meta.desc, key) };
  const u = UI[lang], other = u.langCode, root = '../'.repeat(depth(addr));
  const L = k => rel(addr, PAGES[k][lang]);
  const canonical = CFG.site + '/' + addr;
  const altUrl = CFG.site + '/' + PAGES[key][other];
  const title = key === 'home' ? meta.title : `${meta.title} · Oma's Mahjong`;
  return `<!doctype html>
<html lang="${lang}"${CFG.hitApi ? ` data-hit="${esc(CFG.hitApi)}"` : ''}>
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
<meta property="og:site_name" content="${esc(CFG.appName)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${CFG.site}/img/icon.png">
<link rel="icon" href="${root}favicon.png">
<link rel="apple-touch-icon" href="${root}img/icon180.png">
<link rel="preload" href="${root}assets/fonts/nunito-latin-900-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}assets/site.css?v=${CSS_VERSION}">
${meta.app ? appData(lang) : ''}${meta.noindex ? '<meta name="robots" content="noindex">\n' : ''}</head>
<body class="p-${key}">
<a class="skip" href="#main">${u.skip}</a>
<header class="top">
  <div class="wrap top-in">
    <a class="logo" href="${L('home')}" aria-label="${u.home}"><img class="brand-icon" src="${root}img/icon.png" alt="" width="44" height="44"><span>Oma's Mahjong</span></a>
    <nav class="nav" aria-label="${u.menu}">
${CFG.circlesPublic ? `      <a href="${L('pass')}"${key === 'pass' ? ' aria-current="page"' : ''}>${u.pass}</a>` : ''}
      <a href="${L('help')}"${key === 'help' ? ' aria-current="page"' : ''}>${u.help}</a>
      <a href="${rel(addr, PAGES[key][other])}" hreflang="${other}" lang="${other}" data-lang="${other}"><span class="lang-long">${u.lang}</span><span class="lang-short">${other.toUpperCase()}</span></a>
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
      <a class="logo" href="${L('home')}"><img class="brand-icon" src="${root}img/icon.png" alt="" width="44" height="44"><span>Oma's Mahjong</span></a>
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
    <p class="legal">© ${CFG.year} Oma's Mahjong · ${lang === 'nl' ? 'KvK' : 'Dutch Chamber of Commerce (KvK)'} ${CFG.kvk}${CFG.vatId ? ` · ${lang === 'nl' ? 'btw-id' : 'VAT ID'} ${esc(CFG.vatId)}` : ''}</p>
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
  if (CFG.apkUrl === '/Omajong.apk' && !check) fs.copyFileSync(APK, path.join(OUT, 'Omajong.apk'));
  // which APK that is (apk.json, written next to the APK by the APK workflow): the game's must-update screen reads it
  // before it asks an old app to install (www/js/core/update.js). Only together with the APK itself, never alone.
  const APK_INFO = path.join(REPO, 'apk.json');
  if (CFG.apkUrl === '/Omajong.apk' && !check && fs.existsSync(APK_INFO)) fs.copyFileSync(APK_INFO, path.join(OUT, 'apk.json'));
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
  // the website editor (BEWERKEN.md) at /edit/: it saves through GitHub with the owner's own key, to config.json's editBranch
  if (!/^[\w./-]+$/.test(CFG.editBranch || '')) throw new Error('config.json: editBranch must be a branch name');
  fs.mkdirSync(path.join(OUT, 'edit'), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'edit', 'index.html'), fs.readFileSync(path.join(HERE, 'editor.html'), 'utf8')
    .replace(/const DEFAULT_BRANCH = '[^']*'/, `const DEFAULT_BRANCH = '${CFG.editBranch}'`));
  fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /edit/\nSitemap: ${CFG.site}/sitemap.xml\n`);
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

