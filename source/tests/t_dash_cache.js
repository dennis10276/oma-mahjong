/* The dashboard keeps the play history in the browser and only asks the database for what is new
   (site/dash/plays-cache.js): the free Firebase plan allows 10 GB of downloads a month. */
'use strict';
const path = require('path');
const DAY = 864e5, SITE = path.join(__dirname, '..', 'site');

// a key like Firebase makes when an event is uploaded: 8 characters for the time, 12 random ones
const ABC = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
let serial = 0;
function pushKey(t) {
  let key = '';
  for (let i = 0, n = t; i < 8; i++) { key = ABC[n % 64] + key; n = Math.floor(n / 64); }
  return key + String(++serial).padStart(12, '0');
}
function history(now = Date.now()) {
  const oma = {}, den = {};
  for (let i = 0; i < 300; i++) { const at = now - 20 * DAY + i * 3600e3; oma[pushKey(at)] = { k: i % 2 ? 'end' : 'start', r: i % 2 ? 'win' : undefined, lv: 1 + (i >> 1), at: 1, n: 72, t: at, v: '1.97' }; }
  for (let i = 0; i < 40; i++) { const at = now - 10 * DAY + i * 3600e3; den[pushKey(at)] = { k: 'start', lv: 30 + i, at: 1, n: 72, t: at, v: '1.97' }; }
  return { scores: { pOma: { name: 'OmaHanny', level: 151, points: 1, t: now - DAY }, pDen: { name: 'Dennis', level: 70, points: 1, t: now - DAY } }, plays: JSON.parse(JSON.stringify({ pOma: oma, pDen: den })) };
}
const playBytes = db => db.log.filter(e => e.m === 'GET' && e.p.startsWith('/plays')).reduce((n, e) => n + e.bytes, 0);
const count = (p, pid) => p.evaluate(pid => events(pid).length, pid);

// run(open, db): open() is a new dashboard tab in the same browser, as on the next day on Dennis's PC
async function withDash({ serve, FakeDB, browser, WWW, sleep }, run) {
  const site = await serve(SITE, { '/play/': WWW }), db = new FakeDB(history()), errs = [];
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  let broken = 0;
  await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => broken ? r.fulfill({ status: broken, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"error":"over quota"}' }) : db.handle(r));
  const open = async (init, arg) => {
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    if (init) await p.addInitScript(init, arg);
    await p.goto(site.url + 'dash/#pOma');
    return p;
  };
  // (the fake stream closes at once, so liveOK goes on and off: wait for the data, and a moment for the rest)
  const loaded = async p => { await p.waitForFunction(() => events('pOma').length >= 299 && events('pDen').length >= 40, null, { timeout: 10000 }); await sleep(1500); };
  // the first visit: everything is downloaded once and kept
  const first = async () => { const p = await open(); await loaded(p); await sleep(2000); await p.close(); };
  try { await run({ db, open, loaded, first, errs, breakDb: status => { broken = status; } }); }
  finally { await ctx.close(); site.close(); }
}

module.exports = [
  {
    name: 'dashboard cache: signed in as admin, the "only what is new" reads keep their query (2026-12-15: "verbinding kwijt")',
    run: (t, lib) => withDash(lib, async ({ db, open, loaded, first, errs }) => {
      await first();
      db.log = [];
      // the admin's sign-in token, as ../auth.js sets it; before the fix the query was glued on after "?auth=...",
      // which Firebase refuses with 400, so the dashboard stayed on "verbinding kwijt" once signed in
      const p = await open(() => { window.__fbKey = ''; });
      await loaded(p);
      db.log = [];
      await p.evaluate(async () => { DB_AUTH = 'tok'; await cache.syncAll(); });
      const reads = db.log.filter(e => e.p === '/plays/pOma' && e.m === 'GET' && !e.stream);
      t.ok(reads.length && reads.every(e => e.auth === 'tok' && e.from), 'the token and the query stay apart', reads.map(e => [e.auth, e.from]));
      t.ok(await p.evaluate(() => cache.streamUrl('pOma').includes('auth=tok&') || /auth=tok$/.test(cache.streamUrl('pOma').split('?')[1])), 'the live stream too');
      t.ok(!(await p.evaluate(() => cache.streamUrl('pOma'))).includes('tok?'), 'never "?auth=...?"');
      t.eq(errs, [], 'no errors on the dashboard');
    }),
  },
  {
    name: 'dashboard cache: opening again downloads only what is new, and shows everything',
    run: (t, lib) => withDash(lib, async ({ db, open, loaded, first, errs }) => {
      await first();
      t.ok(playBytes(db) > 20000, 'the first visit downloads the history', playBytes(db));
      db.log = [];
      const now = Date.now();
      db.set('plays/pOma/' + pushKey(now), { k: 'open', lv: 151, t: now - 2 * DAY, v: '1.97' });   // played offline two days ago, uploaded now
      db.set('plays/pDen/' + pushKey(now), { k: 'open', lv: 70, t: now, v: '1.97' });
      const p = await open(); await loaded(p);
      t.eq([await count(p, 'pOma'), await count(p, 'pDen')], [301, 41], 'old and new events of every player');
      t.ok(playBytes(db) < 3000, 'only the new events were downloaded', db.log.filter(e => e.p.startsWith('/plays')));
      t.eq(errs, [], 'no errors on the dashboard');
    }),
  },
  {
    name: 'dashboard cache: a dropped connection does not download the history again',
    run: (t, lib) => withDash(lib, async ({ db, open, loaded, errs }) => {
      const p = await open(); await loaded(p);
      db.log = [];
      const now = Date.now();
      db.set('plays/pDen/' + pushKey(now), { k: 'open', lv: 70, t: now, v: '1.97' });
      await lib.sleep(8000);     // the fake stream closes at once, so the browser reconnects every 3 seconds
      t.ok(db.log.filter(e => e.p === '/plays/pOma').length >= 2, 'it did reconnect');
      t.eq(await count(p, 'pDen'), 41, 'the new event of a player who is not on screen came in');
      t.ok(playBytes(db) < 6000, 'reconnecting is small', playBytes(db));
      t.eq(errs, [], 'no errors on the dashboard');
    }),
  },
  {
    name: 'dashboard cache: the database refusing (over the limit) leaves the saved history on screen',
    run: (t, lib) => withDash(lib, async ({ open, loaded, first, errs, breakDb }) => {
      await first();
      breakDb(402);
      let p = await open();
      await p.waitForFunction(() => events('pOma').length === 300, null, { timeout: 8000 });
      await lib.sleep(4000);
      t.eq([await count(p, 'pOma'), await count(p, 'pDen')], [300, 40], 'the saved history is still there');
      t.eq(await p.evaluate(() => liveOK), false, 'and it does not claim to be live');
      await p.close(); breakDb(0);
      p = await open();
      await loaded(p);
      t.eq([await count(p, 'pOma'), await count(p, 'pDen')], [300, 40], 'nothing was lost from the saved history');
      t.eq(errs, [], 'no errors on the dashboard');
    }),
  },
  {
    name: 'dashboard cache: after the database refused for a while, the player on screen is live again',
    run: (t, lib) => withDash(lib, async ({ db, open, loaded, errs, breakDb }) => {
      const p = await open(); await loaded(p);
      breakDb(402); await lib.sleep(4500);      // the browser gives up on a stream that is refused
      breakDb(0); db.log = [];
      await p.evaluate(() => tick()); await lib.sleep(1500);
      t.ok(db.log.some(e => e.stream && e.p === '/plays/pOma'), 'it follows her live again', db.log.map(e => e.p));
      t.eq(errs, [], 'no errors on the dashboard');
    }),
  },
  {
    name: 'dashboard cache: a removed player goes away, and once a week everything is checked again',
    run: (t, lib) => withDash(lib, async ({ db, open, loaded, first, errs }) => {
      db.set('plays/pGone', { [pushKey(Date.now() - DAY)]: { k: 'open', name: 'Weg', lv: 3, t: Date.now() - DAY } });
      await first();
      db.set('plays/pGone', null);
      const gone = Object.keys(db.get('plays/pOma'))[5];
      db.set('plays/pOma/' + gone, null);
      let p = await open();
      await loaded(p);
      t.eq(await count(p, 'pGone'), 0, 'the removed player is gone');
      await p.close();
      p = await open(() => { const real = Date.now; Date.now = () => real() + 8 * 864e5; });
      await loaded(p);
      t.eq(await count(p, 'pOma'), 299, 'a week later an event removed from the database is gone too');
      t.eq(errs, [], 'no errors on the dashboard');
    }),
  },
  {
    name: 'dashboard cache: a browser that cannot keep data still shows everything',
    run: (t, lib) => withDash(lib, async ({ open, loaded, errs }) => {
      const p = await open(() => Object.defineProperty(window, 'indexedDB', { get() { throw new Error('not allowed'); } }));
      await loaded(p);
      t.eq([await count(p, 'pOma'), await count(p, 'pDen')], [300, 40], 'all events');
      t.eq(errs, [], 'no errors on the dashboard');
    }),
  },
  {
    name: 'dashboard cache: no notifications for old alerts while the history is still coming in',
    run: (t, lib) => withDash(lib, async ({ db, open, loaded, first, errs }) => {
      await first();
      // Dennis got stuck twice while the dashboard was closed
      const now = Date.now();
      for (const at of [1, 2]) db.set('plays/pDen/' + pushKey(now - 60000 + at), { k: 'end', r: 'stuck', lv: 69, at, n: 72, left: 9, dur: 100, tp: 50, t: now - 60000 + at, v: '1.97' });
      const p = await open(() => {
        window.__notes = [];
        window.Notification = class { constructor(title) { window.__notes.push(title); } close() { } };
        window.Notification.permission = 'granted';
      });
      await loaded(p);
      t.ok(/Dennis zit vast/.test(await p.locator('#alerts').innerText()), 'the alert shows');
      t.eq(await p.evaluate(() => window.__notes), [], 'without a notification for what was already there');
      t.eq(errs, [], 'no errors on the dashboard');
    }),
  },
  {
    name: 'dashboard cache: the script URL changes whenever its contents change',
    async run(t) {
      const fs = require('fs'), html = fs.readFileSync(path.join(SITE, 'dash', 'index.html'), 'utf8'), file = path.join(SITE, 'dash', 'plays-cache.js');
      const hash = fs.existsSync(file) && require('crypto').createHash('sha256').update(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 12);
      t.ok(html.includes(`src="plays-cache.js?v=${hash}"`), 'plays-cache.js reference matches its contents');
    },
  },
];
