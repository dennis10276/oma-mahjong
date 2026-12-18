/* The family dashboard (site/dash): stuck alert, heart from the PC, closeness chart, new events. */
'use strict';
const path = require('path');

function fixture() {
  const now = Date.now(), min = 60e3;
  let n = 0;
  const ev = (pid, mAgo, e) => [pid, '-e' + String(++n).padStart(4, '0'), { t: now - mAgo * min, v: '1.14', dev: 'android', ses: 's1', ...e }];
  const rows = [
    ev('pOma', 300, { k: 'open', lv: 11, name: 'OmaHanny' }),
    ev('pOma', 299, { k: 'start', lv: 11, at: 1, n: 72 }),
    ev('pOma', 290, { k: 'end', r: 'win', lv: 11, at: 1, n: 72, left: 0, dur: 0, tp: 0, st: 3, sc: 1200 }),   // the old 0-second bug
    ev('pOma', 60, { k: 'start', lv: 12, at: 1, n: 72 }),
    ev('pOma', 55, { k: 'rescue', lv: 12, at: 1, s: 180, left: 30 }),
    ev('pOma', 50, { k: 'end', r: 'stuck', lv: 12, at: 1, n: 72, left: 6, dur: 420, tp: 80, rb: 1, tm: 4 }),
    ev('pOma', 45, { k: 'adapt', from: 0, to: 1, rate: 40, n: 10, lv: 12 }),
    ev('pOma', 40, { k: 'start', lv: 12, at: 2, n: 72, ez: 1.5, ad: 1 }),
    ev('pOma', 30, { k: 'err', msg: 'test error', w: 'board.js:12', lv: 12 }),
    ev('pOma', 20, { k: 'end', r: 'stuck', lv: 12, at: 2, n: 72, left: 20, dur: 300, tp: 60, tm: 4 }),
    ev('pDen', 100, { k: 'open', lv: 26, name: 'Daan' }),
    ev('pDen', 99, { k: 'start', lv: 26, at: 1, n: 80 }),
    ev('pDen', 90, { k: 'end', r: 'win', lv: 26, at: 1, n: 80, left: 0, dur: 170, tp: 100, st: 3, sc: 1500 }),
    ev('pDen', 600, { k: 'start', lv: 27, at: 1, n: 84 }),                 // started in the morning, paused,
    ev('pDen', 598, { k: 'pause', lv: 27, at: 1, left: 68, s: 82 }),
    ev('pDen', 30, { k: 'start', lv: 27, at: 1, n: 84, res: true }),       // and continued in the evening
  ];
  const plays = {};
  for (const [pid, id, e] of rows) (plays[pid] = plays[pid] || {})[id] = e;
  return { plays, scores: { pOma: { name: 'OmaHanny', avatar: '👵', level: 12, points: 12000, t: now }, pDen: { name: 'Daan', avatar: '😊', level: 27, points: 40000, t: now } } };
}

module.exports = [
  {
    name: 'dashboard: leaderboard shows online and last seen, respects hiding and expires heartbeats',
    async run(t, { serve, FakeDB, browser, WWW }) {
      const site = await serve(path.join(__dirname, '..', 'site'), { '/play/': WWW });
      const now = Date.now(), minute = 60000;
      const scores = {
        pOnline: { name: 'Online speler', level: 10, online: now, t: now - 10 * minute },
        pLegacy: { name: 'Oudere app', level: 9 },
        pOffline: { name: 'Weggegaan', level: 8, online: 0 },
        pStale: { name: 'Verlopen', level: 7, online: now - 90000 },
        pHidden: { name: 'Verborgen', level: 6, online: now - 2000 },
        pUnknown: { name: 'Onbekend', level: 5 },
        pScore: { name: 'Alleen score', level: 4, t: now - minute },
        pOldHidden: { name: 'Oud verborgen', level: 3 },
      };
      const plays = {
        pOnline: { a: { k: 'open', t: now - 10 * minute } },
        pLegacy: { a: { k: 'start', t: now - minute } },
        pOffline: { a: { k: 'start', t: now - minute } },
        pStale: { a: { k: 'start', t: now - minute } },
        pHidden: { a: { k: 'open', t: now - 2 * minute }, b: { k: 'hide', t: now - 1000 } },
        pOldHidden: { a: { k: 'open', t: now - 2 * minute }, b: { k: 'hide', t: now - minute }, c: { k: 'err', t: now - 1000 } },
      };
      const ctx = await browser.newContext({ viewport: { width: 2048, height: 1000 } });
      await ctx.addInitScript(value => { window.__presenceNow = value; Date.now = () => window.__presenceNow; }, now);
      const db = new FakeDB({ scores, plays });
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      const p = await ctx.newPage();
      const status = name => p.locator(`#ranking a[href="#${Object.keys(scores).find(id => scores[id].name === name)}"]`).locator('..').locator('.ranking-status');
      try {
        await p.goto(site.url + 'dash/#pOnline');
        await p.waitForFunction(() => !!PLAYS.pLegacy);
        t.eq(await status('Online speler').innerText(), 'Online', 'fresh heartbeat is online despite an older play log');
        t.eq(await status('Oudere app').innerText(), 'Online', 'recent foreground activity supports older apps');
        for (const name of ['Weggegaan', 'Verlopen', 'Verborgen', 'Alleen score', 'Oud verborgen']) {
          t.ok((await status(name).innerText()).startsWith('Laatst gezien '), name + ' is offline');
          t.eq(await status(name).evaluate(el => el.classList.contains('online')), false, name + ' has no green online label');
        }
        t.eq(await status('Onbekend').innerText(), 'Laatst gezien onbekend', 'missing activity does not invent a last-seen time');
        t.eq(await p.locator('#live').evaluate(el => el.classList.contains('on')), true, 'selected player header agrees with online status');
        await p.evaluate(() => { window.__presenceNow += 90000; render(); });
        t.ok((await status('Online speler').innerText()).startsWith('Laatst gezien '), 'heartbeat expires at ninety seconds');
        t.eq(await p.locator('#live').evaluate(el => el.classList.contains('on')), false, 'header also goes offline');
        await p.evaluate(() => { SCORES.pOffline.online = Date.now(); renderRanking(); });
        t.eq(await status('Weggegaan').innerText(), 'Online', 'a new foreground heartbeat restores online status');
        await p.setViewportSize({ width: 390, height: 844 });
        t.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'status wraps without making mobile page wider');
        t.eq(db.log.filter(e => e.m !== 'GET').length, 0, 'viewing presence writes nothing to the database');
      } finally { await ctx.close(); site.close(); }
    },
  },
  {
    name: 'dashboard: compact leaderboard ranks by level, shares ties and follows live progress',
    async run(t, { serve, FakeDB, browser, WWW }) {
      const site = await serve(path.join(__dirname, '..', 'site'), { '/play/': WWW });
      const f = fixture();
      f.scores.pOma.points = 999999;
      f.scores.pAnna = { name: 'Anna <3', avatar: '🌷', level: 27, points: 1 };
      f.scores['test-hidden'] = { name: 'Test', level: 999, points: 9999999 };
      f.scores.pmuxw2uqkzcnbgx = { name: 'Renamed test account', level: 999, points: 9999999 };
      f.scores.pNamedTest = { name: 'omajongTest', level: 999, points: 9999999 };
      f.plays.pLog = { a: { k: 'open', name: 'Logspeler', lv: 15, t: Date.now() }, b: { k: 'start', m: 'd', lv: 999, t: Date.now() + 1 } };
      f.plays.pPreview = { a: { k: 'open', name: 'X', lv: 999, t: Date.now() } };
      f.plays['msg-pOma'] = { a: { k: 'msg', name: 'Message', lv: 999, t: Date.now() } };
      f.plays['cfg-pOma'] = { a: { k: 'cfg', name: 'Settings', lv: 999, t: Date.now() } };
      f.plays['gift-pOma'] = { a: { k: 'shop_gift', name: 'Gift', lv: 999, t: Date.now() } };
      f.plays['test-gift-pOma'] = { a: { k: 'shop_gift', name: 'TestGift', lv: 999, t: Date.now() } };
      const db = new FakeDB(f);
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      const rows = () => p.locator('#ranking tbody tr').evaluateAll(rs => rs.map(r => [...r.cells].map(c => (c.querySelector('a') || c).textContent.trim())));
      try {
        await p.goto(site.url + 'dash/#pOma');
        await p.waitForFunction(() => [...document.querySelectorAll('#ranking tbody tr')].some(r => r.textContent.includes('Logspeler')));
        t.eq(await p.locator('#fcScore, #fcTitle').count(), 0, 'retired forecast scorecard is absent');
        t.eq(db.log.filter(e => e.p === 'forecasts').length, 0, 'dashboard does not request the retired scorecard feed');
        t.eq(await p.locator('#who option[value="pPreview"]').count(), 0, 'leaked X preview is hidden from the picker');
        t.eq(await p.locator('#who option[value="gift-pOma"], #who option[value="test-gift-pOma"]').count(), 0, 'gift queues are excluded from the picker');
        t.eq(await rows(), [['1', '🌷 Anna <3', '27'], ['1', '😊 Daan', '27'], ['3', '🙂 Logspeler', '15'], ['4', '👵 OmaHanny', '12']], 'levels rank above points, ties share places, logs work without scores and daily/message/settings/gift/test entries are excluded');
        await p.locator('#ranking a').filter({ hasText: 'Anna <3' }).click();
        t.eq(await p.locator('#name').textContent(), 'Anna <3', 'click opens that player');
        t.eq(await p.locator('#who').inputValue(), 'pAnna', 'picker follows the clicked player');
        t.eq(await p.locator('#ranking .selected a').getAttribute('aria-current'), 'true', 'selected player highlighted accessibly');
        t.ok(await p.locator('#ranking').evaluate(el => el.scrollWidth <= el.clientWidth), 'compact ranking fits mobile width');
        db.set('plays/pOma/-rankWin', { k: 'end', r: 'win', lv: 30, t: Date.now() + 2 });
        await p.waitForFunction(() => document.querySelector('#ranking tbody tr').textContent.includes('OmaHanny'), null, { timeout: 10000 });
        t.eq((await rows())[0], ['1', '👵 OmaHanny', '31'], 'live win updates ranking before score refresh');
        db.set('scores/pAnna/level', 40);
        await p.evaluate(async () => { await loadScores(); render(); });
        t.eq((await rows())[0], ['1', '🌷 Anna <3', '40'], 'score refresh updates ranking');
        await p.evaluate(() => { PLAYS = {}; SCORES = {}; sel = null; render(); });
        t.eq(await p.locator('#ranking').innerText(), 'Nog geen spelers', 'empty leaderboard renders without a selected player');
        t.eq(errs, [], 'no dashboard errors');
      } finally { await ctx.close(); site.close(); }
    },
  },
  {
    name: 'dashboard: stuck alert, heart from the PC, closeness chart and new events',
    async run(t, { serve, FakeDB, browser, sleep, WWW }) {
      const site = await serve(path.join(__dirname, '..', 'site'), { '/play/': WWW });   // the dashboard uses the game's rules.js
      const db = new FakeDB(fixture());
      const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
      await ctx.addInitScript(() => {
        window.__notes = [];
        window.Notification = class { constructor(title, o) { window.__notes.push(title); } close() { } static requestPermission() { return Promise.resolve('granted'); } };
        window.Notification.permission = 'granted';
      });
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      try {
        await p.goto(site.url + 'dash/'); await sleep(2000);
        const txt = s => p.evaluate(s => (document.querySelector(s) || {}).innerText || '', s);
        const alert = await txt('#alerts');
        t.ok(/OmaHanny/.test(alert) && /level 12/.test(alert) && /2× niet gelukt/.test(alert) && /6 stenen over/.test(alert), 'stuck alert', alert);
        t.ok(!/makkelijker/.test(alert), 'no promise of an easier next try any more', alert);
        t.ok(!/Daan zit vast/.test(alert), 'no alert for Daan');
        t.ok((await p.evaluate(() => document.title)).startsWith('😟'), 'tab title shows it');
        t.eq(await p.evaluate(() => window.__notes.length), 0, 'no notification for what was already there');
        const kpi = await txt('#kpis');
        t.ok(/Vastgelopen\s*67%/.test(kpi), 'stuck rate KPI', kpi);
        t.ok(/Tijd per level\s*–/.test(kpi), 'the 0-second win does not count as a time', kpi);
        t.ok(/Totaal gespeeld\s*12:00/.test(kpi) && /per speeldag/.test(kpi), 'all-time play time (420 s + 300 s of tries)', kpi);
        t.ok(!/Moeilijkheid/.test(kpi), 'no difficulty step tile any more', kpi);
        t.ok(await p.evaluate(() => document.querySelectorAll('#chClose .bar').length) === 2, 'closeness chart has both failed tries');
        const tbl = await txt('#tbl'), feed = await txt('#feed');
        // a sunny-route level (z: 1, its own numbers from 1) is named apart from the steep level with the same number
        const sun = await p.evaluate(() => ({ z: lvlName({ lv: 3, z: 1 }), l: lvlName({ lv: 3 }), same: lvlKey({ lv: 3, z: 1 }) === lvlKey({ lv: 3 }) }));
        t.ok(sun.z === '🌻 Zonnige level 3' && sun.l === 'Level 3' && !sun.same, 'sunny levels are marked on the dashboard', sun);
        t.ok(await p.evaluate(() => !document.querySelector('#circlesAdmin').hidden), 'the families panel shows without ?kringen=1');
        const when = await p.evaluate(() => { const l = analyse(events('pDen')).levels; return { order: l.sort((a, b) => b.last - a.last).map(x => x.lv), ago: Math.round((Date.now() - l.find(x => x.lv === 27).last) / 60e3) }; });
        t.ok(when.order[0] === 27 && when.ago >= 29 && when.ago <= 32, 'a level continued later shows when it was last played (not when it was first started)', when);
        t.ok(/↩/.test(tbl) && /6 over/.test(tbl), 'table shows the rescue and the closest try', tbl.slice(0, 300));
        t.ok(/Stenen teruggelegd/.test(feed) && /tijd onbekend/.test(feed) && /Foutje in de app: test error/.test(feed), 'feed shows the new events', feed.slice(0, 600));
        // send a heart from the PC as a player
        await p.evaluate(() => { const s = document.querySelector('#alerts select'); s.value = 'pDen'; s.dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('#alerts .hmsg').value = 'Goed bezig oma, wie haalt level 13 eerst? 😉'; document.querySelector('#alerts [data-heart]').click(); });
        await sleep(800);
        const h = db.get('hearts/pOma/pDen');
        t.ok(h && h.name === 'Daan' && h.t > 0, 'heart written to the database', h);
        t.ok(/verstuurd/.test(await txt('#alerts')), 'shows it was sent');
        const msgs = Object.values(db.get('plays/msg-pOma') || {});
        t.ok(msgs.length === 1 && msgs[0].from === 'pDen' && msgs[0].t === h.t && [msgs[0].m0, msgs[0].m1, msgs[0].m2].join('') === 'Goed bezig oma, wie haalt level 13 eerst? 😉' && [msgs[0].m0, msgs[0].m1].every(x => x.length <= 40), 'message stored in pieces of at most 40', msgs);
        t.ok(/met berichtje/.test(await txt('#alerts')), 'says it went with a message');
        await sleep(5000);
        t.ok(/Bericht van Daan: “Goed bezig oma/.test(await txt('#feed')), 'message in her feed');
        t.ok(!(await p.evaluate(() => [...document.querySelectorAll('#who option')].map(o => o.value))).some(v => v.startsWith('msg-')), 'the messages are not a player in the list');
        db.set('hearts/pOma/pDen', { name: 'Daan', t: -h.t });       // Oma's app marks it seen
        await p.evaluate(() => checkHeartsSeen()); await sleep(500);
        t.ok(/gezien/.test(await txt('#alerts')), 'shows it was seen');
        // that player fails twice too: a new alert, with a notification
        const now = Date.now();
        db.set('plays/pDen/-x1', { k: 'end', r: 'stuck', lv: 27, at: 1, n: 80, left: 10, dur: 100, tp: 50, t: now, v: '1.14' });
        db.set('plays/pDen/-x2', { k: 'end', r: 'restart', lv: 27, at: 2, n: 80, left: 70, dur: 20, tp: 5, t: now + 1, v: '1.14' });
        // and Oma wins her level: her alert goes away
        db.set('plays/pOma/-x3', { k: 'end', r: 'win', lv: 12, at: 3, n: 72, left: 0, dur: 250, tp: 70, st: 3, sc: 1100, t: now + 2, v: '1.14' });
        await sleep(5000);   // the live stream reconnects and brings the new data
        const a2 = await txt('#alerts');
        t.ok(/Daan zit vast op level 27/.test(a2) && !/OmaHanny zit vast/.test(a2), 'alerts follow the live data', a2);
        t.ok((await p.evaluate(() => window.__notes)).some(n => /Daan zit vast/.test(n)), 'notification for the new alert');
        t.eq(errs, [], 'no errors on the dashboard');
      } finally { await ctx.close(); site.close(); }
    },
  },
  {
    name: 'dashboard: prediction from the player\'s own test player, with the real results next to it',
    async run(t, { serve, FakeDB, browser, sleep, WWW }) {
      const site = await serve(path.join(__dirname, '..', 'site'), { '/play/': WWW });
      const data = fixture();
      for (const es of Object.values(data.plays)) for (const e of Object.values(es)) e.v = '1.53';
      const db = new FakeDB(data);
      const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      const levels = {}; for (let lv = 26; lv < 46; lv++) levels[lv] = [lv === 26 ? 80 : 40, 70, lv === 30 ? 50 : 90, lv >= 30 ? 9 : 0];
      const pred = { made: '2026-10-16', version: '1.53', players: { pDen: { name: 'Daan', from: 26, fit: { firstTries: 74, retries: 21, levels: [42, 105], memory: [75, 75, 75], blunder: 15 }, levels } } };
      await ctx.route(u => /\/dash\/predict\.json/.test(u.pathname), r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(pred) }));
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      try {
        await p.goto(site.url + 'dash/?pred=1#pDen'); await sleep(2000);
        const txt = await p.evaluate(() => document.querySelector('#pred').innerText);
        t.ok(!txt.includes('%'), 'old percentage chance metrics are completely absent from the Voorspelling card', txt);
        t.ok(/8\+ pogingen verwacht[\s\S]*Level 30/i.test(txt), '8+ attempt levels are highlighted in the summary', txt.slice(0, 300));
        t.ok(/26[^\n]*1e poging[^\n]*gehaald in 1 poging/.test(txt), 'a level played since the prediction shows the projected attempt and real result', txt);
        t.ok(/27[^\n]*nog bezig|27[^\n]*begonnen/.test(txt), 'the level being played');
        t.ok(/Eigen persoonlijke bot van Daan/.test(txt), 'explains the personal attempt-predicting bot', txt.slice(-300));
        t.eq(await p.evaluate(() => [...document.querySelectorAll('#pred tr.hard td:first-child')].map(td => td.textContent)), ['30'], '8+ / trap level marked');
        await p.evaluate(() => selectPlayer('pOma')); await sleep(300);
        t.ok(/Nog geen eigen testspeler voor OmaHanny/.test(await p.evaluate(() => document.querySelector('#pred').innerText)), 'a player without a test player');
        t.eq(errs, [], 'no errors on the dashboard');
      } finally { await ctx.close(); site.close(); }
    },
  },
  {
    name: 'dashboard: her own levels and always-PERFECT are the switches per player; old settings of deleted parts do not break it',
    async run(t, { serve, FakeDB, browser, sleep, WWW }) {
      const site = await serve(path.join(__dirname, '..', 'site'), { '/play/': WWW });
      const f = fixture();
      f.plays['cfg-pDen'] = { a: { k: 'cfg', t: 1, adapt: true, rescue: true, nudge: true, gentle: true, retry: true, super: false } };   // a player with old settings of deleted parts only
      f.scores.pRash = { name: 'Rashmi', avatar: '🌷', level: 5, points: 500, t: Date.now() };   // nothing switched on
      const db = new FakeDB(f);
      const ctx = await browser.newContext({ viewport: { width: 1200, height: 1100 } });
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      try {
        await p.goto(site.url + 'dash/#pOma'); await sleep(1800);
        const sw = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#cfgBox .sw')].map(b => [b.dataset.k, b.textContent])));
        t.eq(await p.evaluate(() => document.querySelector('#cfgBox details').open), true, 'grandma: settings open');
        const oma = await sw();
        t.eq(oma, { levels: 'Aan', perfect: 'Uit', dev: 'Uit' }, 'a player called Oma: her own levels on by her name; always PERFECT is not given by a name (grandma herself and a 70+ player have it); the developer switch is off for everyone until it is set');
        t.ok(await p.evaluate(() => document.querySelector('#cfgBox').innerText.includes('Zonnige route als hoofdknop')), 'with its label');
        t.ok(!(await p.evaluate(() => [...document.querySelectorAll('#who option')].some(o => o.value.startsWith('cfg-')))), 'settings are not a player in the list');
        await p.evaluate(() => document.querySelector('#cfgBox .sw[data-k="levels"]').click()); await sleep(400);
        const post = db.log.find(l => l.m === 'POST' && /plays\/cfg-pOma/.test(l.p));
        t.ok(post && post.body.k === 'cfg' && post.body.levels === false && Object.keys(post.body).length === 3, 'switched off for her: only that is saved', post);
        await p.evaluate(() => document.querySelector('#cfgBox .sw[data-k="perfect"]').click()); await sleep(400);
        const post2 = db.log.filter(l => l.m === 'POST' && /plays\/cfg-pOma/.test(l.p)).pop();
        t.ok(post2 && post2.body.perfect === true && Object.keys(post2.body).length === 3, 'always PERFECT switched on for her by hand: only that is saved', post2);
        t.eq(await p.evaluate(() => [partOn('perfect', GRANDMA.pids[0], '', {}), partOn('perfect', GRANDMA.pids[0], '', { perfect: false })]), [true, false], 'grandma herself has it, and it can be switched off for a grandma who wants to earn it');
        await p.evaluate(() => { document.querySelector('#who').value = 'pDen'; document.querySelector('#who').dispatchEvent(new Event('change')); }); await sleep(400);
        t.eq(await sw(), { levels: 'Uit', perfect: 'Uit', dev: 'Uit' }, 'Daan: old part settings are ignored, all switches off');
        // the developer switch (the level 999 set for the figure) is set per player only, and saves only itself
        await p.evaluate(() => document.querySelector('#cfgBox .sw[data-k="dev"]').click()); await sleep(400);
        const post3 = db.log.filter(l => l.m === 'POST' && /plays\/cfg-pDen/.test(l.p)).pop();
        t.ok(post3 && post3.body.dev === true, 'Ontwikkelaar switched on for this player', post3);
        t.eq(await p.evaluate(() => [partOn('dev', 'pDen', 'Daan', { dev: true }), partOn('dev', 'pDen', 'Daan', {}), partOn('dev', GRANDMA.pids[0], 'Oma', {})]), [true, false, false], 'on only by a player\'s own setting, never by a name or for grandma');
        // someone with nothing switched on: collapsed, with a one-line summary; opening it is remembered
        await p.evaluate(() => { document.querySelector('#who').value = 'pRash'; document.querySelector('#who').dispatchEvent(new Event('change')); }); await sleep(400);
        t.eq(await p.evaluate(() => [document.querySelector('#cfgBox details').open, document.querySelector('#cfgBox summary').innerText.includes('alles uit')]), [false, true], 'nothing switched on: collapsed');
        await p.evaluate(() => document.querySelector('#cfgBox summary').click()); await sleep(200);
        await p.evaluate(() => { render(); }); await sleep(200);
        t.eq(await p.evaluate(() => document.querySelector('#cfgBox details').open), true, 'opened by hand: stays open');
        t.eq(errs, [], 'no errors');
      } finally { await ctx.close(); site.close(); }
    },
  },
  {
    // owner, 2026-12-18, on 1.0.3: "I cannot wear the 999 stuff as developer in the new update". The test account follows
    // grandma's settings (GRANDMA.like): all its switches were greyed out and saved into grandma's record, so "Ontwikkelaar"
    // could not be set for it (and grandma's would have counted for it)
    name: 'dashboard: the developer switch is each player\'s own, also for the test account that follows grandma\'s settings',
    async run(t, { serve, FakeDB, browser, sleep, WWW }) {
      const site = await serve(path.join(__dirname, '..', 'site'), { '/play/': WWW });
      const f = fixture(), LIKE = 'pmuxw2uqkzcnbgx', GM = 'pmuy4wmdp17hbws';
      f.scores[LIKE] = { name: 'OmajongTEST', avatar: '🧪', level: 350, points: 10, t: Date.now() };
      f.scores[GM] = { name: 'Oma', avatar: '👵', level: 40, points: 20, t: Date.now() };
      f.plays['cfg-' + GM] = { a: { k: 'cfg', t: 1, dev: true } };   // grandma's own switch: never the follower's
      const db = new FakeDB(f);
      const ctx = await browser.newContext({ viewport: { width: 1200, height: 1100 } });
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      try {
        await p.goto(site.url + 'dash/#' + LIKE); await sleep(1800);
        const sw = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#cfgBox .sw')].map(b => [b.dataset.k, b.textContent + (b.disabled ? ' vast' : '')])));
        t.eq(await sw(), { levels: 'Aan vast', perfect: 'Aan vast', dev: 'Uit' }, 'the test account: grandma\'s parts are hers to switch (greyed out here); Ontwikkelaar is its own, free to switch and not on because grandma\'s is');
        await p.evaluate(() => document.querySelector('#cfgBox .sw[data-k="dev"]').click()); await sleep(600);
        const posts = db.log.filter(l => l.m === 'POST' && /plays\/cfg-/.test(l.p));
        t.eq(posts.map(l => [l.p.replace(/^.*plays\//, '').replace(/\.json.*$/, ''), l.body.dev]), [['cfg-' + LIKE, true]], 'switched on: saved in the test account\'s own record, not in grandma\'s');
        await p.evaluate(() => render()); await sleep(300);
        t.eq((await sw()).dev, 'Aan', 'and it shows as on');
        await p.evaluate(gm => { document.querySelector('#who').value = gm; document.querySelector('#who').dispatchEvent(new Event('change')); }, GM); await sleep(500);
        t.eq(await sw(), { levels: 'Aan', perfect: 'Aan', dev: 'Aan' }, 'grandma: her own switches, all free');
        t.eq(errs, [], 'no errors');
      } finally { await ctx.close(); site.close(); }
    },
  },
  {
    name: 'dashboard: no Voorspeltest card, the Voorspelling card is still there',
    async run(t, { serve, FakeDB, browser, WWW }) {
      const site = await serve(path.join(__dirname, '..', 'site'), { '/play/': WWW });
      const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
      const db = new FakeDB(fixture());
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
      try {
        await p.goto(site.url + 'dash/?pred=1#pOma');   // ?pred=1: the Voorspelling card is hidden without it
        await p.waitForFunction(() => !!PLAYS.pOma);
        t.eq(await p.evaluate(() => [!!document.querySelector('#fcScore'), typeof ForecastScore, typeof loadForecasts, !!document.querySelector('#predTitle')]),
          [false, 'undefined', 'undefined', true], 'no Voorspeltest card or code; the Voorspelling card stays');
        t.eq(errs, [], 'no page errors');
      } finally { await ctx.close(); site.close(); }
    },
  },
  {
    name: 'dashboard: skips gift queues and formats legacy events, Prep A events and textless postcards',
    async run(t, { serve, FakeDB, browser, WWW }) {
      const site = await serve(path.join(__dirname, '..', 'site'), { '/play/': WWW });
      const f = fixture();
      const now = Date.now(), min = 60e3;
      Object.assign(f.plays.pOma, {
        '-g01': { k: 'end', r: 'win', lv: 11, at: 2, n: 72, left: 0, dur: 140, st: 3, sc: 1500, t: now - 15 * min, v: '1.79' },
        '-g02': { k: 'chest', pts: 400, t: now - 14 * min, v: '1.79' },
        '-g03': { k: 'gift', stars: 2, t: now - 13 * min, v: '1.79' },
        '-g04': { k: 'end', r: 'win', lv: 12, at: 1, n: 72, left: 0, dur: 160, st: 3, sc: 0, cn: 6, pt: 25, t: now - 12 * min, v: '1.80' },
        '-g05': { k: 'chest', coins: 15, t: now - 11 * min, v: '1.80' },
        '-g06': { k: 'gift', coins: 8, t: now - 10 * min, v: '1.80' },
        '-g07': { k: 'grit_bloom', coins: 15, via: 'stuck', t: now - 9 * min, v: '1.80' },
        '-g08': { k: 'shop_buy', cat: 'tiles', id: 'tiles_dutch', p: 480, t: now - 8 * min, v: '1.80' },
        '-g09': { k: 'shop_buy', cat: 'helper', id: 'undo', p: 600, t: now - 7 * min, v: '1.80' },
        '-g10': { k: 'shop_gift_out', to: 'pDen', cat: 'bg', id: 'surf_linen', p: 340, t: now - 6 * min, v: '1.80' },
        '-g11': { k: 'shop_gift_in', from: 'pDen', cat: 'frame', id: 'frm_velvet', t: now - 5 * min, v: '1.80' },
        '-g12': { k: 'undo_free', stock: 1, t: now - 4 * min, v: '1.80' },
        '-g13': { k: 'undo_use', lv: 12, stock: 0, t: now - 3 * min, v: '1.80' },
        '-g14': { k: 'peek_free', stock: 1, t: now - 2 * min, v: '1.80' },
        '-g15': { k: 'peek_use', lv: 12, stock: 0, t: now - 1 * min, v: '1.80' },
      });
      f.plays['msg-pOma'] = {
        '-m01': { k: 'msg', from: 'pDen', name: 'Daan', m0: 'Veel plezier!', t: now - 14.5 * min },
        '-m02': { k: 'msg', from: 'pDen', name: 'Daan', pc: 'pc_sun', t: now - 1.5 * min },
        '-m03': { k: 'msg', from: 'pDen', name: 'Daan', pc: 'pc_coffee', m0: 'Even pauze!', t: now - 0.5 * min },
      };
      f.plays['gift-pOma'] = {
        '-gf01': { k: 'shop_gift', from: 'pDen', name: 'GiftQueue', cat: 'tiles', item: 'tiles_dutch', lv: 999, t: now },
      };
      f.plays['test-gift-pOma'] = {
        '-gf02': { k: 'shop_gift', from: 'test-pDen', name: 'TestGiftQueue', cat: 'bg', item: 'surf_linen', lv: 999, t: now },
      };
      const db = new FakeDB(f);
      const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
      try {
        await p.goto(site.url + 'dash/#pOma');
        await p.waitForFunction(() => document.querySelector('#feed').innerText.includes('Spieken gebruikt'));
        const summaryValues = await p.evaluate(() => ({
          picker: [...document.querySelectorAll('#who option')].map(o => o.value),
          ranking: document.querySelector('#ranking').innerText,
          alerts: document.querySelector('#alerts').innerText,
          senders: [...document.querySelectorAll('#heartTop select option, #alerts select option')].map(o => o.value),
        }));
        t.ok(!summaryValues.picker.includes('gift-pOma') && !summaryValues.picker.includes('test-gift-pOma'), 'gift queues skipped in picker', summaryValues.picker);
        t.ok(!summaryValues.ranking.includes('GiftQueue') && !summaryValues.ranking.includes('TestGiftQueue'), 'gift queues skipped in ranking');
        t.ok(!summaryValues.alerts.includes('GiftQueue') && !summaryValues.alerts.includes('TestGiftQueue'), 'gift queues skipped in alerts');
        t.ok(!summaryValues.senders.includes('gift-pOma') && !summaryValues.senders.includes('test-gift-pOma'), 'gift queues skipped in heart sender list');
        const feed = await p.locator('#feed').innerText();
        t.ok(!feed.includes('undefined'), 'no undefined units in feed', feed);
        t.ok(feed.includes('1500 punten') && feed.includes('Schatkist geopend (+400 punten)') && feed.includes('Dagcadeau geopend: +2 ⭐') && feed.includes('Bericht van Daan: “Veel plezier!”'), 'legacy reward and message events keep legacy units');
        t.ok(feed.includes('6 🪙 · 25 pt') && feed.includes('Schatkist geopend (+15 🪙)') && feed.includes('Dagcadeau geopend: +8 🪙') && feed.includes('Bijna-bloem vol (+15 🪙)'), 'Prep A reward events render coin and point units');
        t.ok(feed.includes('Gekocht in winkel: stenen: tiles_dutch (480 🪙)') && feed.includes('Gekocht in winkel: Steen terugleggen (600 🪙)') && feed.includes('Cadeau gestuurd naar Daan: tafel: surf_linen (340 🪙)') && feed.includes('Cadeau ontvangen van Daan: lijstje: frm_velvet'), 'shop and gift events render cleanly');
        t.ok(feed.includes('Gratis steen terugleggen gepakt (voorraad 1)') && feed.includes('Steen teruggelegd in level 12 (nog 0 op voorraad)') && feed.includes('Gratis spieken gepakt (voorraad 1)') && feed.includes('Spieken gebruikt in level 12 (nog 0 op voorraad)'), 'helper events render cleanly');
        t.ok(feed.includes('Hartjeskaart van Daan (🌻 Zonnebloem)') && !feed.includes('(🌻 Zonnebloem): “”') && feed.includes('Hartjeskaart van Daan (☕ Kopje koffie): “Even pauze!”'), 'textless and text postcards render cleanly');
        t.eq(errs, [], 'no page errors');
      } finally { await ctx.close(); site.close(); }
    },
  },
  {
    name: 'dashboard: Hulp gebruikt lists per helper the levels, and whether a helped win was later redone with 3 stars',
    async run(t, { serve, FakeDB, browser, sleep, WWW }) {
      const site = await serve(path.join(__dirname, '..', 'site'), { '/play/': WWW });
      const now = Date.now(), min = 60e3; let n = 0;
      const ev = (mAgo, e) => ['-h' + String(++n).padStart(4, '0'), { t: now - mAgo * min, v: '1.89', dev: 'android', ses: 's1', ...e }];
      const rows = [
        ev(100, { k: 'start', lv: 4, at: 1, n: 62 }), ev(99, { k: 'end', r: 'stuck', lv: 4, at: 1, n: 62, left: 10, dur: 60 }),
        ev(98, { k: 'start', lv: 4, at: 2, n: 62 }), ev(97, { k: 'undo_use', lv: 4, stock: 0 }),
        ev(96, { k: 'end', r: 'win', lv: 4, at: 2, n: 62, left: 0, dur: 80, st: 2, rb: 1 }),           // won with Terug: 2 stars
        ev(90, { k: 'start', lv: 19, at: 1, n: 78 }), ev(89, { k: 'undo_use', lv: 19, stock: 0 }),
        ev(88, { k: 'end', r: 'win', lv: 19, at: 1, n: 78, left: 0, dur: 200, st: 2, rb: 1 }),
        ev(80, { k: 'start', lv: 4, at: 3, n: 62 }), ev(79, { k: 'end', r: 'win', lv: 4, at: 3, n: 62, left: 0, dur: 50, st: 3 }),   // redone without help
        ev(70, { k: 'start', lv: 20, at: 1, n: 78 }), ev(69, { k: 'peek_use', lv: 20, stock: 0 }),
        ev(68, { k: 'end', r: 'stuck', lv: 20, at: 1, n: 78, left: 9, dur: 90, rb: 1 }),
        ev(60, { k: 'start', lv: 20, at: 2, n: 78 }), ev(59, { k: 'end', r: 'win', lv: 20, at: 2, n: 78, left: 0, dur: 90, st: 3 }),
      ];
      const db = new FakeDB({ plays: { pB: Object.fromEntries(rows) }, scores: { pB: { name: 'Blind', level: 21, t: now } } });
      const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      try {
        await p.goto(site.url + 'dash/#pB'); await sleep(1500);
        const kpi = await p.evaluate(() => [...document.querySelectorAll('#kpis .kpi')].find(k => /Hulp gebruikt/.test(k.innerText)).innerText);
        t.ok(/1× spieken · 2× terugleggen/.test(kpi) && !/hint|schudden/.test(kpi), 'only the helpers that were used, no old hint/shuffle', kpi);
        const chips = await p.evaluate(() => [...document.querySelectorAll('#kpis a.help-lv')].map(a => [a.textContent, a.className]));
        t.eq(chips, [['L20✗', 'help-lv help-lost'], ['L4✓', 'help-lv help-redo'], ['L19★', 'help-lv help-kept']], 'per helper the levels, newest first: lost, redone, kept');
        t.ok(/1× later ⭐⭐⭐ zonder hulp/.test(kpi) && /1× hulp-winst blijft staan/.test(kpi), 'summary of redone and kept', kpi);
        const cell = lv => p.evaluate(lv => { const r = document.getElementById('lvl-L' + lv); return r ? r.cells[6].innerText : null; }, lv);
        const c4 = await cell(4);
        t.ok(/poging 2/.test(c4) && /✓ 2⭐/.test(c4) && /later opnieuw ⭐⭐⭐ zonder hulp/.test(c4), 'level 4: Terug in try 2, later 3 stars without help', c4);
        t.ok(/gehaald met hulp, niet opnieuw/.test(await cell(19)), 'level 19 kept its helped win');
        t.ok(/👁️/.test(await cell(20)) && /met hulp niet gehaald/.test(await cell(20)), 'level 20: Spieken in a lost try');
        t.ok(/^–/.test(await cell(19 + 2) || '–'), 'a level without help shows a dash');
        await p.click('#kpis a[data-lvl="L4"]'); await sleep(300);
        t.ok(await p.evaluate(() => document.getElementById('lvl-L4').classList.contains('flash')), 'a level in the card jumps to its row');
        t.eq(errs, [], 'no dashboard errors');
      } finally { await ctx.close(); site.close(); }
    },
  },
];
module.exports.fixture = fixture;   // also used to make screenshots of the dashboard
