/* The website's side of the family door (owner, 17 Dec 2026: "if i click family pass now and then play with your family
   it should be smarter then to just open in the game", "the apk and web app on the home page should be done").
   The real website is built (website/build.js) and played as https://omasmahjong.nl with the game at /play/.
   - Family buttons open the game on making a family or typing a code; the payment page takes the pass code along.
   - On Android every game button opens the installed app and falls back to the game in the browser; never inside
     another app's built-in browser.
   - The home page shows the install steps of this phone only (a computer gets both and a QR code), and the Android
     app is downloaded from omajong.nl itself. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const SITE = 'https://omasmahjong.nl/';   // the public address since 19 Dec 2026 (omajong.nl before)
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const IN_APP = 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/440.0.0.0;]';
const intent = (what, web) => `intent://${what}#Intent;scheme=omajong;package=nl.oma.mahjong;S.browser_fallback_url=${encodeURIComponent(web)};end`;
let built = null;
const closeAll = async t => { for (const c of (t.visitors || []).splice(0)) await c.close(); };   // the visitors' windows of this test
function site(lib) {                  // one build and one server for this file
  return built = built || (async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omajong-site-'));
    execFileSync('node', [path.join(lib.ROOT, 'website', 'build.js'), dir], { stdio: 'pipe' });
    return { dir, srv: await lib.serve(dir, { '/play/': lib.WWW }) };
  })();
}
const routes = (s, extra = []) => [[SITE + '**', async route => {
  const u = new URL(route.request().url());
  // (a request still under way when the test closes its page must not take the whole run down: CI, 2026-12-17,
  // "route.fetch: Request context disposed" as an uncaught error ended part 3 of 4)
  try { return await route.fulfill({ response: await route.fetch({ url: s.srv.url + u.pathname.slice(1) + u.search }) }); }
  catch (e) { if (!/disposed|closed/i.test(String(e))) throw e; }
}], ...extra];
// a visitor of the website on some device (no game state): the pages only
async function visitor(t, lib, s, { ua, size = [390, 820], extra = [], count = 120 } = {}) {
  const ctx = await lib.browser.newContext({ viewport: { width: size[0], height: size[1] }, ...(ua ? { userAgent: ua } : {}), locale: 'nl-NL' });
  await ctx.route(/firebasedatabase\.app\/founders\/count\.json/, r => r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: String(count) }));
  await ctx.route(/firebasedatabase\.app\/sale\/pass\.json/, r => r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: 'true' }));
  for (const [pat, fn] of routes(s, extra)) await ctx.route(pat, fn);
  const p = await ctx.newPage();
  p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
  p.href = sel => p.evaluate(q => { const a = document.querySelector(q); return a ? a.getAttribute('href') : null; }, sel);
  p.shown = sel => p.evaluate(q => [...document.querySelectorAll(q)].map(e => e.offsetParent !== null), sel);
  (t.visitors = t.visitors || []).push(ctx);
  return p;
}

module.exports = [
  {
    name: 'site family: the family buttons open the game on the right screen, and Android opens the app',
    async run(t, lib) {
      const s = await site(lib);
      try {
        // a computer: plain links with the door in them
        const pc = await visitor(t, lib, s, { size: [1280, 800] });
        await pc.goto(SITE);
        t.eq(await pc.href('.x-family a[data-family="nieuw"]'), SITE + 'play/?familie=nieuw', 'Speel met je familie opens the game on making a family');
        t.eq(await pc.href('.x-family a[data-family="code"]'), SITE + 'play/?familie=code', 'Code invullen opens the game on typing a code');
        t.eq(await pc.href('.x-hero a[data-game]'), SITE + 'play/', 'Speel gratis is the game itself');
        await pc.goto(SITE + 'familiepas/');
        t.eq(await pc.href('.page-head a[data-family]'), SITE + 'play/?familie=nieuw', 'the pass page has the same door');
        await pc.goto(SITE + 'en/');
        t.eq(await pc.href('.x-family a[data-family="nieuw"]'), SITE + 'play/?familie=nieuw', 'English too');

        // Android in Chrome: the app when it is installed, the game in the browser when it is not
        const an = await visitor(t, lib, s, { ua: ANDROID, size: [412, 915] });
        await an.goto(SITE);
        t.eq(await an.href('.x-family a[data-family="nieuw"]'), intent('family?do=nieuw', SITE + 'play/?familie=nieuw'), 'Android: the family button opens the app, or the browser game');
        t.eq(await an.href('.x-family a[data-family="code"]'), intent('family?do=code', SITE + 'play/?familie=code'), 'Android: Code invullen the same');
        t.eq(await an.href('.x-hero a[data-game]'), intent('play', SITE + 'play/'), 'Android: Speel gratis opens the app a player already has');
        await an.goto(SITE + 'uitnodiging/?c=abcd2345&van=Oma');
        t.eq(await an.href('.invite a[data-game]'), intent('join?kring=abcd2345', SITE + 'play/?kring=abcd2345'), 'Android: an invite goes to the app with its code');
        t.ok((await an.href('a[data-android-app]')).startsWith('intent://join?kring=abcd2345#Intent;scheme=omajong;package=nl.oma.mahjong;S.browser_fallback_url=' + encodeURIComponent(SITE + 'Omajong.apk')),
          'the invite page\'s Android button still installs the app when it is missing, from the website itself', await an.href('a[data-android-app]'));
        // the tap also puts the invite on the clipboard for the app's first start; always in the omajong.nl form, because the
        // apps up to 1.0.6 (APK code 129) only read that one (MainActivity.inviteFromText; omajong.nl forwards it here)
        t.eq(await an.evaluate(() => {
          const got = []; navigator.clipboard.writeText = x => { got.push(x); return Promise.resolve(); };
          const a = document.querySelector('a[data-android-app]'); a.addEventListener('click', e => e.preventDefault()); a.click();
          return got;
        }), ['https://omajong.nl/uitnodiging/?c=abcd2345'], 'the clipboard gets the invite in the form every installed app reads');
        // a challenge link from a sunny level: the level with its sunflower and the time to beat (circles/challenge.js)
        await an.goto(SITE + 'uitnodiging/?c=KX7P2QRM&van=Daan&u=1&lv=25&s=161&z=1');
        t.eq(await an.evaluate(() => [document.querySelector('h1')?.innerText.trim(), document.querySelector('[data-chal]')?.innerText.replace(/\s+/g, ' ').trim()]),
          ['Daan daagt je uit', '🎯 🌻 Level 25 · tijd om te verslaan: 2:41'], 'the challenge page names the sunny level and the time');
        await an.goto(SITE + 'uitnodiging/?c=KX7P2QRM&van=Daan&u=1&lv=60&s=161');
        t.eq(await an.evaluate(() => document.querySelector('[data-chal]')?.innerText.replace(/\s+/g, ' ').trim()), '🎯 Level 60 · tijd om te verslaan: 2:41', 'a steep level without it');

        // inside another app's browser (a link opened in Facebook) and on an iPhone: never an app link
        const fb = await visitor(t, lib, s, { ua: IN_APP, size: [412, 915] });
        await fb.goto(SITE);
        t.eq(await fb.href('.x-family a[data-family="nieuw"]'), SITE + 'play/?familie=nieuw', 'inside another app: the plain link');
        const ip = await visitor(t, lib, s, { ua: lib.IPHONE_UA });
        await ip.goto(SITE);
        t.eq(await ip.href('.x-family a[data-family="nieuw"]'), SITE + 'play/?familie=nieuw', 'iPhone: the plain link (the game keeps it for the home screen)');
        for (const p of [pc, an, fb, ip]) t.eq(p.errors, [], 'no errors');
      } finally { await closeAll(t); }
    },
  },
  {
    name: 'site family: from the website button to "Nieuwe familie" in the game, and the payment page takes the pass along',
    async run(t, lib) {
      const { FakeDB, modal } = lib;
      const s = await site(lib);
      try {
        // a player who is in the game on this computer clicks the website's button
        const init = arg => { window.__familyLaunch = true; window.__move = { on: true, home: arg.home }; if (location.hostname === 'omasmahjong.nl') try { delete Navigator.prototype.serviceWorker; } catch (e) { } };
        const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Content-Type': 'application/json' };
        const api = [[/cloudfunctions\.net\/passApi\/voucher/, r => r.fulfill({ status: 200, headers: cors, body: JSON.stringify({ found: true, used: false, life: 'big' }) })],
          [/cloudfunctions\.net\/passApi\/status\?ref=code/, r => r.fulfill({ status: 200, headers: cors, body: JSON.stringify({ state: 'paid', voucher: 'PASS2345', life: 'big' }) })],
          [/cloudfunctions\.net\/passApi\/status\?ref=fam/, r => r.fulfill({ status: 200, headers: cors, body: JSON.stringify({ state: 'paid', name: 'De Zonnebloemen', life: 'big', until: 9999 }) })]];
        const p = await t.phone({ db: new FakeDB({ founders: { count: 120 } }), init, initArg: { home: SITE + 'play/' }, routes: routes(s, api), url: SITE + 'play/', size: [1280, 800],
          state: { level: 5, pid: 'test-site-a', name: 'Famke', moveAsked: 1 } });
        await p.goto(SITE);
        await p.click('.x-family a[data-family="nieuw"]');
        await p.waitForFunction(() => window.__mjReady === true, null, { timeout: 8000 });
        await p.waitForSelector('#ciName', { timeout: 6000 });
        t.ok(/Nieuwe familie/.test((await modal(p)).title), 'the website button ends on Nieuwe familie in the game');

        // paid without a family: the pass code is on the page and "Naar het spel" takes it into the game
        await p.goto(SITE + 'familiepas/klaar/?ref=code');
        await p.waitForSelector('[data-state="paid-code"]:not([hidden])', { timeout: 6000 });
        t.eq(await p.evaluate(() => document.querySelector('[data-state="paid-code"] a[data-code-link]').getAttribute('href')), SITE + 'play/?kring=PASS2345', 'the button carries the pass code');
        await p.click('[data-state="paid-code"] a[data-code-link]');
        await p.waitForFunction(() => window.__mjReady === true, null, { timeout: 8000 });
        await p.waitForSelector('#vcNew', { timeout: 6000 });
        t.ok(/Je Familiepas/.test((await modal(p)).title), 'and the game opens "Je Familiepas" with it');

        // paid for a family: back to that family
        await p.goto(SITE + 'familiepas/klaar/?ref=fam');
        await p.waitForSelector('[data-state="paid-life"]:not([hidden])', { timeout: 6000 });
        t.eq(await p.evaluate(() => document.querySelector('[data-state="paid-life"] a[data-game]').getAttribute('href')), SITE + 'play/?familie=open', 'a pass on a family leads back to the families');
        t.eq(p.errors, [], 'no errors');
      } finally { await closeAll(t); }
    },
  },
  {
    name: 'site install: the home page shows the steps of this phone, and the Android app comes from omajong.nl',
    async run(t, lib) {
      const s = await site(lib);
      try {
        const cards = p => p.evaluate(() => [...document.querySelectorAll('#install .x-plan')].filter(e => e.offsetParent !== null).map(e => e.querySelector('h3').textContent.trim()));
        const ip = await visitor(t, lib, s, { ua: lib.IPHONE_UA });
        await ip.goto(SITE);
        t.eq(await cards(ip), ['iPhone & iPad'], 'iPhone: its own steps only');
        t.eq(await ip.href('.x-hero .x-ios'), '#install', 'the iPhone button at the top leads to the steps');
        t.eq(await ip.shown('.x-hero .x-android'), [false], 'no Android button on an iPhone');
        t.eq(await ip.href('#install a[data-game]'), SITE + 'play/', 'Open Oma\'s Mahjong opens the game (it shows the home-screen steps itself)');

        const an = await visitor(t, lib, s, { ua: ANDROID, size: [412, 915] });
        await an.goto(SITE);
        t.eq(await cards(an), ['Android'], 'Android: its own steps only');
        t.eq(await an.href('.x-hero .x-android'), '#install', 'the Android button at the top leads to the steps');
        t.eq(await an.href('#install a[download]'), '/Omajong.apk', 'the app is downloaded from omajong.nl itself');
        t.ok(fs.statSync(path.join(s.dir, 'Omajong.apk')).size > 1e6, 'and the build carries the app');

        const pc = await visitor(t, lib, s, { size: [1280, 800] });
        await pc.goto(SITE);
        t.eq((await cards(pc)).length, 3, 'a computer: the QR code, iPhone and Android', await cards(pc));
        t.eq(await pc.shown('#install a.btn'), [false, false], 'no phone buttons on a computer');
        t.ok(fs.readFileSync(path.join(s.dir, 'assets', 'qr.svg'), 'utf8').includes('<svg'), 'the QR code is there');
        for (const f of ['index.html', 'en/index.html', 'hulp/index.html', 'uitnodiging/index.html'])
          t.ok(!/github\.io/.test(fs.readFileSync(path.join(s.dir, f), 'utf8')), f + ': nothing points to the old address');

        // the game the website carries at /play/ has families switched on, also while the pass is on sale
        const play = fs.mkdtempSync(path.join(os.tmpdir(), 'omajong-play-'));
        execFileSync('python3', [path.join(lib.ROOT, 'release.py'), '--web-only', play], { stdio: 'pipe' });
        t.ok(fs.readFileSync(path.join(play, 'index.html'), 'utf8').includes('window.__familyLaunch = true'), 'the website\'s game has the families on');

        // omajong.nl itself on the home screen: the icon opens the game
        const hs = await visitor(t, lib, s, { ua: lib.IPHONE_UA });
        await hs.addInitScript(() => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true }));
        await hs.goto(SITE).catch(() => { });
        await hs.waitForURL(SITE + 'play/', { timeout: 6000 });
        t.ok(true, 'the website as a home-screen icon goes on to the game');
        for (const p of [ip, an, pc]) t.eq(p.errors, [], 'no errors');
      } finally { await closeAll(t); }
    },
  },
];
