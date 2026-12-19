/* The website's visit counter (owner, 17 Dec 2026: "I want to see who did what on my site"; he chose counts plus
   anonymous visit trails, no cookie). The whole road: the real website is built (website/build.js) and visited as
   https://omasmahjong.nl with the game at /play/; what the pages send to the counter (Cloud Function siteHit) goes through
   the counter's own code (functions/lib/site.js record) into a fake database, and the admin's live dashboard
   (site/dash/live, panel "Website") draws it.
   SITE_SHOT=<file.png> saves a picture of the panel. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const SiteCount = require('../functions/lib/site.js');
const SITE = 'https://omasmahjong.nl/';   // the public address since 19 Dec 2026 (the counter counts omajong.nl too)
const HIT = /^https:\/\/europe-west1-oma-mahjong\.cloudfunctions\.net\/siteHit/;
const PASS = /^https:\/\/europe-west1-oma-mahjong\.cloudfunctions\.net\/passApi\//;
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';   // (a headless browser's own name counts as a robot)
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const json = (body, status = 200) => ({ status, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// the counter's database interface (functions/index.js siteDb) on the tests' fake database
const counterDb = db => ({
  transaction: async (p, fn) => { const n = fn(db.get(p)); if (n !== undefined) db.set(p, n); },
  increment: async (p, names) => { for (const n of names) db.set(p + '/' + n, (db.get(p + '/' + n) || 0) + 1); },
  dropTrailsUpTo: async upTo => { for (const k of Object.keys(db.get('ops/site/trail') || {})) if (k <= upTo) db.set('ops/site/trail/' + k, null); },
  dropPlayerIpsBefore: async () => {},
  ownPids: async () => [],
});

module.exports = [
  {
    name: 'site visits: pages, clicks, a new player and a paid pass reach the counter, and the live dashboard shows who did what',
    async run(t, { ROOT, WWW, serve, browser, FakeDB, IPHONE_UA, sleep }) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omajong-site-'));
      execFileSync('node', [path.join(ROOT, 'website', 'build.js'), dir], { stdio: 'pipe' });
      const srv = await serve(dir, { '/play/': WWW });
      const dash = await serve(path.join(ROOT, 'site'), { '/play/': WWW });
      const db = new FakeDB({ scores: {}, founders: { count: 37 }, sale: { pass: true } });
      const store = new FakeDB({});   // the counter's own data (ops/site), apart from what the game writes while it plays
      const cdb = counterDb(store), hits = [];
      const ctxs = [];
      async function visitor({ ua, size = [390, 820], addr = '84.104.12.77' } = {}) {
        const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, ...(ua ? { userAgent: ua } : {}), locale: 'nl-NL', serviceWorkers: 'block' });
        ctxs.push(ctx);
        await ctx.route(SITE + '**', async route => {
          const u = new URL(route.request().url());
          return route.fulfill({ response: await route.fetch({ url: srv.url + u.pathname.slice(1) + u.search }) });
        });
        await ctx.route(/^https:\/\/[^/]*firebasedatabase\.app\//, r => db.handle(r));
        await ctx.route(/^https:\/\/(identitytoolkit|securetoken)\.googleapis\.com\//, r => r.abort());
        await ctx.route(HIT, async r => {
          const req = r.request(), body = JSON.parse(req.postData() || 'null');
          hits.push(body);
          if (!SiteCount.isBot(req.headers()['user-agent'])) await SiteCount.record(cdb, body, Date.now(), `${addr}, 35.191.0.1`);
          return r.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
        });
        await ctx.route(PASS, r => {
          const u = new URL(r.request().url());
          if (u.pathname.endsWith('/circle')) return r.fulfill(json({ found: true, name: 'De Jansens', members: 4, buyable: true }));
          if (u.pathname.endsWith('/checkout')) return r.fulfill(json({ url: SITE + 'familiepas/klaar/?ref=r1' }));
          if (u.pathname.endsWith('/status')) return r.fulfill(json({ state: 'paid', name: 'De Jansens', until: Date.now() + 864e5 * 365, life: 'big' }));
          return r.fulfill(json({}, 404));
        });
        // (test browsers are never counted: __hitTest lets this one through; the game: no sign-in, no move)
        await ctx.addInitScript(() => { window.__hitTest = true; window.__fbKey = ''; window.__gClient = ''; window.__move = { on: false }; });
        const p = await ctx.newPage();
        p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
        return p;
      }
      const waitHit = async (what, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if (hits.some(h => h.w === what)) return true; await sleep(100); } return false; };
      try {
        // 1. a computer, from Facebook: looks at the pictures, goes to the Familiepas page, then "Speel met je familie": a new player
        const pc = await visitor({ ua: DESKTOP, size: [1280, 900] });
        await pc.goto(SITE, { referer: 'https://l.facebook.com/' });
        await pc.click('.swipe-nav .arrow:last-child'); await pc.click('.swipe-nav .arrow:last-child');
        await pc.click('header .nav a[href*="familiepas"]');
        await pc.waitForURL(/familiepas/);
        await pc.click('.page-head a[data-family="nieuw"]');
        t.ok(await waitHit('newplayer'), 'the game at /play/ (same tab) reports a brand-new player for this visit', hits);
        const first = hits[0];
        t.eq([first.k, first.w, first.f, first.r, first.d, first.l], ['v', 'home', 1, 'l.facebook.com', 'desktop', 'nl'], 'the first message: page, first, where from, device, language');
        const pcPid = await pc.evaluate(() => JSON.parse(localStorage.getItem('omamj.v1') || '{}').pid || '');
        t.ok(/^p[a-z0-9]+$/.test(pcPid), 'the game made a player', pcPid);
        t.eq(hits.find(h => h.w === 'newplayer').pid, pcPid, 'the "newplayer" step carries the new player id');
        t.ok(hits.filter(h => h.w !== 'newplayer' && h.k !== 'a').every(h => !h.pid), 'before the game, the site had no player id to send');
        // the same browser comes back to the site later: now every step carries the player id
        const before = hits.length;
        await pc.goto(SITE + 'familiepas/');
        for (let i = 0; i < 80 && hits.length === before; i++) await sleep(100);
        t.ok(hits.length > before && hits.slice(before).every(h => h.pid === pcPid), 'back on the site, the visit carries the player id', hits.slice(before));
        t.eq(hits.filter(h => h.w === 'gallery').length, 1, 'swiping through the pictures counts once per page');
        t.ok(await pc.evaluate(() => !document.cookie), 'no cookie');

        // 2. an iPhone from a newsletter link: the Familiepas, a family code, pays (Mollie), and comes back paid
        const ip = await visitor({ ua: IPHONE_UA, addr: '2a02:a46:1234:5678::1' });
        await ip.goto(SITE + 'familiepas/?utm_source=nieuwsbrief');
        await ip.waitForSelector('[data-pass-form]:not([hidden])');
        await ip.fill('[data-pass-form] input[name="code"]', 'ABCD2345');
        t.ok(await waitHit('pass-code'), 'a family code that was found');
        await ip.fill('[data-pass-form] input[name="email"]', 'koper@example.com');
        await ip.check('[data-pass-form] input[name="consent"]');
        await ip.click('[data-pass-form] button[type="submit"]');
        t.ok(await waitHit('paid'), 'checkout, Mollie and back: paid');
        t.ok(!JSON.stringify(hits).includes('koper@'), 'the e-mail address never goes to the counter');

        // 3. an Android phone that only looks at the home page and downloads the app; 4. a robot (link preview): not counted
        const an = await visitor({ ua: ANDROID, size: [412, 915], addr: '84.104.12.77' });
        await an.goto(SITE);
        await an.evaluate(() => document.querySelector('a[href$=".apk"][download]').addEventListener('click', e => e.preventDefault(), { once: true }));
        await an.click('a[href$=".apk"][download]');
        t.ok(await waitHit('apk'), 'the app download');
        // 5. the owner's own browser, marked once with ?ik=beheer: kept as "Jij", never counted (also on the next page)
        const me = await visitor({ ua: DESKTOP, size: [1280, 900], addr: '10.9.8.7' });
        await me.goto(SITE + '?ik=beheer');
        await me.goto(SITE + 'familiepas/');
        t.ok(await (async () => { for (let i = 0; i < 80; i++) { if (hits.filter(h => h.own === 1).length >= 2) return true; await sleep(100); } return false; })(), 'the owner\'s pages are sent marked own');
        // 6. an app player who never visited the site (owner, 18 Dec 2026: "I want to know who of the app players visit
        //    the site"): the game tells the counter it is played on this network, at most once an hour; later a
        //    computer on that same home network visits the site without any save: the dashboard names the player
        const app = await visitor({ ua: ANDROID, size: [412, 915], addr: '77.161.5.9' });
        const appHits = () => hits.filter(h => h.k === 'a');
        const n0 = appHits().length;
        await app.goto(SITE + 'play/');
        for (let i = 0; i < 80 && appHits().length === n0; i++) await sleep(100);
        const appPid = await app.evaluate(() => JSON.parse(localStorage.getItem('omamj.v1') || '{}').pid || '');
        t.eq(appHits().slice(n0).map(h => [h.pid, h.d]), [[appPid, 'android']], 'the game says once that this player plays here');
        await app.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }); await sleep(300);
        t.eq(appHits().length, n0 + 1, 'not again within the hour');
        t.ok(!store.get('ops/site/trail/' + SiteCount.dayKey(Date.now()) + '/' + appPid), 'no visit trail from the game');
        const home = await visitor({ ua: DESKTOP, size: [1280, 900], addr: '77.161.5.9' });
        await home.goto(SITE);
        for (let i = 0; i < 80 && !hits.some(h => h.k === 'v' && !h.pid && hits.indexOf(h) > hits.indexOf(appHits()[n0])); i++) await sleep(100);
        const bot = await visitor({ ua: 'facebookexternalhit/1.1' });
        await bot.goto(SITE); await sleep(400);

        const today = SiteCount.dayKey(Date.now()), day = store.get('ops/site/day/' + today);
        t.eq([day.visits, day.src.facebook, day.src.nieuwsbrief, day.src.direct, day.ug.game, day.ue.newplayer, day.ue.paid, day.ug.install],
          [4, 1, 1, 2, 1, 1, 1, 1], 'four visits counted (not the robot, not the game\'s "plays here"), where they came from, into the game, new player, paid, app download', day);
        const trails = store.get('ops/site/trail/' + today);
        t.eq(Object.keys(trails).length, 5, 'one trail per visit (the owner\'s too)');
        t.eq(Object.values(trails).filter(v => v.own === 1).length, 1, 'the owner\'s visit is marked own');
        const pcTrail = Object.values(trails).find(v => v.src === 'facebook');
        t.eq(pcTrail.s.split('\n').map(l => l.split(' ').slice(1, 3).join(' ')),
          ['v home', 'c gallery', 'v pass', 'c family-new', 'e newplayer', 'v pass'], 'the computer\'s visit, step by step', pcTrail.s);
        t.eq([pcTrail.ip, pcTrail.pid, pcTrail.known], ['84.104.12.77', pcPid, 1], 'the visit keeps the address and becomes linked to the player');
        t.eq(Object.values(trails).find(v => v.src === 'nieuwsbrief').ip, '2a02:a46:1234:5678::1', 'an IPv6 address is kept too');
        t.eq(store.get('ops/site/playerIp/' + pcPid), { ip: '84.104.12.77', ips: ['84.104.12.77'], t: store.get('ops/site/playerIp/' + pcPid).t, app: 1 }, 'the player\'s last network (also played there)');
        t.eq(store.get('ops/site/playerIp/' + appPid), { ip: '77.161.5.9', ips: ['77.161.5.9'], t: store.get('ops/site/playerIp/' + appPid).t, app: 1 }, 'the app player\'s network, marked as from the game');
        store.set('scores/' + pcPid, { name: 'Oma Riet', level: 3, t: Date.now() });
        store.set('scores/' + appPid, { name: 'Opa Kees', level: 41, t: Date.now() });
        for (const p of [pc, ip, an, app, home]) t.eq(p.errors.filter(e => !/Failed to fetch|NetworkError/.test(e)), [], 'no errors on the pages');

        // the admin's live dashboard
        const ctx = await browser.newContext({ viewport: { width: 1300, height: 1000 } }); ctxs.push(ctx);
        await ctx.route(/^https:\/\/[^/]*firebasedatabase\.app\//, r => store.handle(r));
        await ctx.route(u => u.hostname === 'www.gstatic.com', r => r.abort());
        await ctx.route(u => u.hostname === 'api.github.com', r => r.fulfill(json({ workflow_runs: [] })));
        await ctx.route(/\/play\/version\.json/, r => r.fulfill(json({ v: '2.01' })));
        await ctx.addInitScript(() => { window.__fbKey = 'test-key'; });
        const d = await ctx.newPage(); const errs = []; d.on('pageerror', e => errs.push(e.message));
        await d.goto(dash.url + 'dash/live/'); await sleep(600);
        store.log.length = 0;
        await d.evaluate(() => { DashAuth.admin = () => true; Live.start(); });
        await d.waitForFunction(() => document.querySelector('#site .kpi'));
        await sleep(200);
        t.ok(await d.evaluate(() => { const s = [...document.querySelectorAll('main section h2')].map(h => h.textContent); return s.indexOf('De app') < s.indexOf('Website'); }), 'the app card comes before the website card');
        t.ok(await d.evaluate(() => !document.querySelector('#siteMore').open), 'the website tables are folded away');
        if (process.env.SITE_SHOT) {   // the app card and the website card under it, tables folded
          const a = await d.locator('#app').locator('..').boundingBox(), b = await d.locator('#site').locator('..').boundingBox();
          await d.screenshot({ path: process.env.SITE_SHOT, fullPage: true, clip: { x: a.x, y: a.y, width: a.width, height: b.y + b.height - a.y } });
        }
        await d.click('#siteMore > summary');
        const text = await d.locator('#site').innerText();
        for (const want of ['🏠 Jij', 'Oma Riet', '84.104.12.77', 'via IP', 'Bekende spelers', 'bezoeken vandaag', 'nieuwe spelers', 'Meer cijfers', 'Facebook', 'nieuwsbrief', 'Speel met je familie', 'Nieuwe speler', 'Betaald', 'Familiecode gevonden', 'Android-app downloaden', 'Wie deed wat', '5 bezoeken', 'Opa Kees', 'speelt op dit netwerk'])
          t.ok(text.toLowerCase().includes(want.toLowerCase()), 'the Website panel shows ' + want, text.slice(0, 600));
        const reads = store.log.filter(e => e.m === 'GET').map(e => e.p);
        t.ok(!reads.includes('/ops') && !reads.includes('/ops/site') && !reads.includes('/ops/site/trail'), 'ops/ is read per part, never whole (the trails grow every day)', reads);
        t.eq(reads.filter(p => p.startsWith('/ops/site/trail/')).length, 2, 'trails of today and yesterday only', reads);
        await d.click('#moreTrails');
        await d.waitForFunction(() => !document.querySelector('#moreTrails'));
        t.eq(store.log.filter(e => e.m === 'GET' && e.p.startsWith('/ops/site/trail/')).length, 2 + 7, '"Meer dagen" reads a week of trails', store.log.map(e => e.p));
        t.eq(errs, [], 'no errors on the dashboard');
      } finally { for (const c of ctxs) await c.close(); srv.close(); dash.close(); }
    },
  },
];
