/* Offline on the iPhone (Dennis, 2026-11-30: the home-screen game did not open without internet).
   The service worker (www/sw.js) must save every file of its version when it installs, so the game
   opens offline after a single online start, also after an update, and with a hanging connection. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');

// a published play/ folder the way release.py writes it: scripts in v/<version>/, sw.js filled in
function publish(play, v) {
  const WWW = require('./lib').WWW;
  if (!fs.existsSync(play)) fs.cpSync(WWW, play, { recursive: true });
  let idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const files = eval(idx.match(/FILES = (\[[^\]]*\])/)[1]);
  const vdir = path.join(play, 'v', v);
  for (const f of files.concat('style.css')) { fs.mkdirSync(path.dirname(path.join(vdir, f)), { recursive: true }); fs.copyFileSync(path.join(WWW, f), path.join(vdir, f)); }
  fs.cpSync(path.join(WWW, 'fonts'), path.join(vdir, 'fonts'), { recursive: true });
  idx = idx.replace('href="style.css"', `href="v/${v}/style.css"`).replace(/FILES = \[[^\]]*\]/, 'FILES = [' + files.map(f => `'v/${v}/${f}'`).join(', ') + ']');
  fs.writeFileSync(path.join(play, 'index.html'), idx);
  const offline = files.concat('style.css').map(f => `v/${v}/${f}`)
    .concat(fs.readdirSync(path.join(WWW, 'fonts')).sort().map(f => `v/${v}/fonts/${f}`))
    .concat(fs.readdirSync(path.join(WWW, 'icons')).sort().map(f => `icons/${f}`), ['manifest.webmanifest']);
  const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8')
    .replace(/const VERSION = '[^']*';/, `const VERSION = '${v}';`).replace(/const FILES = \[[^\]]*\];/, `const FILES = ${JSON.stringify(offline)};`);
  fs.writeFileSync(path.join(play, 'sw.js'), sw);
}

module.exports = [
  {
    name: 'offline: the web game opens without internet after one online start, an update and on a hanging connection',
    async run(t, lib) {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'omamj-offline-')), play = path.join(root, 'play');
      publish(play, '9.1');
      const srv = await lib.serve(root);
      const ctx = await lib.browser.newContext({ viewport: { width: 392, height: 730 } });
      await ctx.route(/^https:\/\//, r => r.abort());   // never the real database or website
      const url = srv.url + 'play/';
      const open = async (u, timeout = 8000) => {
        const p = await ctx.newPage(); const s = Date.now();
        await p.goto(u, { timeout }); await p.waitForFunction(() => window.__mjReady === true, null, { timeout });
        return { p, ms: Date.now() - s, code: await p.evaluate(() => [...document.scripts].map(s => s.src).find(s => /main\.js$/.test(s)) || '') };
      };
      const saved = p => p.evaluate(async () => { const c = await caches.open('omamj-web'); return (await c.keys()).map(r => r.url.split('/play/')[1]); });
      try {
        // one online start (the game only registers the worker on https, so the test does it here)
        let r = await open(url);
        await r.p.evaluate(() => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready));
        const list = await saved(r.p);
        t.ok(list.includes('') && list.includes('v/9.1/js/main.js') && list.includes('v/9.1/fonts/nunito-latin-900-normal.woff2'), 'page, scripts and fonts saved at install', list.length);
        await r.p.close();
        await ctx.setOffline(true);
        try { r = await open(url); t.ok(true); await r.p.close(); } catch (e) { t.ok(false, 'opens offline after one online start', e.message.split('\n')[0]); }
        await ctx.setOffline(false);

        // an update: the new worker saves the new version and drops the old one
        publish(play, '9.2');
        r = await open(url + '?v=9.2');
        await r.p.evaluate(() => navigator.serviceWorker.getRegistration().then(g => g.update()));
        for (let i = 0; i < 60 && (await saved(r.p)).some(u => u.startsWith('v/9.1/')); i++) await lib.sleep(250);   // install + activate
        const after = await saved(r.p);
        t.ok(after.includes('v/9.2/js/main.js') && !after.some(u => u.startsWith('v/9.1/')), 'after an update only the new version is saved', after.filter(u => u.startsWith('v/')).map(u => u.split('/')[1]).filter((x, i, a) => a.indexOf(x) === i));
        await r.p.close();
        await ctx.setOffline(true);
        try { r = await open(url); t.ok(r.code.includes('/v/9.2/'), 'offline start runs the new version', r.code); await r.p.close(); }
        catch (e) { t.ok(false, 'opens offline after an update', e.message.split('\n')[0]); }
        await ctx.setOffline(false);

        // weak internet: the page request never answers. A normal start opens the saved page at once
        // (Dennis 2026-12-03: right away on the iPhone); an update reload (?v=) waits a few seconds first.
        await ctx.route(u => /\/play\/(\?.*)?$/.test(u.pathname + u.search), () => { });
        try { r = await open(url, 12000); t.ok(r.ms < 2500, 'a normal start opens the saved page at once, even with a hanging connection', r.ms); await r.p.close(); }
        catch (e) { t.ok(false, 'opens with a hanging connection', e.message.split('\n')[0]); }
        try { r = await open(url + '?v=9.3', 12000); t.ok(r.ms > 3000 && r.ms < 9000, 'an update reload tries the internet first, then the saved page', r.ms);
          t.eq(await r.p.evaluate(() => location.search), '', 'the address drops ?v= after starting'); }
        catch (e) { t.ok(false, 'update reload with a hanging connection', e.message.split('\n')[0]); }
      } finally {
        await ctx.close(); srv.close(); fs.rmSync(root, { recursive: true, force: true });
      }
    },
  },
  {
    name: 'offline: a home-screen icon made from the download page opens the game at once, also without internet',
    async run(t, lib) {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'omamj-home-')), site = path.join(__dirname, '..', 'site');
      for (const f of ['index.html', 'favicon.png', 'sw-home.js']) fs.copyFileSync(path.join(site, f), path.join(root, f));
      publish(path.join(root, 'play'), '9.1');
      const srv = await lib.serve(root);
      const opts = { viewport: { width: 392, height: 730 } };
      const app = await lib.browser.newContext(opts), safari = await lib.browser.newContext(opts);
      await app.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));   // started from the home screen
      for (const c of [app, safari]) await c.route(/^https:\/\//, r => r.abort());
      const open = async (ctx, timeout = 8000) => {
        const p = await ctx.newPage(); const s = Date.now();
        await p.goto(srv.url, { timeout }); await p.waitForURL(/\/play\//, { timeout }); await p.waitForFunction(() => window.__mjReady === true, null, { timeout });
        return { p, ms: Date.now() - s };
      };
      try {
        const sp = await safari.newPage(); await sp.goto(srv.url); await lib.sleep(1700);
        t.ok(!/\/play\//.test(sp.url()) && await sp.isVisible('#dlIos'), 'in Safari the download page stays', sp.url());
        let r = await open(app);
        t.ok(true, 'home-screen start goes to the game');
        await r.p.evaluate(() => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready));   // the game does this itself on https
        await r.p.close();
        r = await open(app); t.ok(r.ms < 2500, 'next start reaches the game at once', r.ms); await r.p.close();
        await app.setOffline(true);
        try { r = await open(app); t.ok(r.ms < 2500, 'without internet the icon still opens the game at once', r.ms); await r.p.close(); }
        catch (e) { t.ok(false, 'opens the game offline from the download-page icon', e.message.split('\n')[0]); }
      } finally {
        await app.close(); await safari.close(); srv.close(); fs.rmSync(root, { recursive: true, force: true });
      }
    },
  },
];
