/* 2.02 part A: do players come back? The nightly numbers (tools/return_stats.js, run by the private hub) and the
   "Terugkomen" panel of the live dashboard (site/dash/live/). All database traffic is simulated. */
'use strict';
const path = require('path'), fs = require('fs'), os = require('os'), vm = require('vm');
const RULES_JS = path.join(__dirname, '../www/js/rules.js');
global.hiddenFromRanking = global.hiddenFromRanking || vm.runInNewContext(fs.readFileSync(RULES_JS, 'utf8') + ';hiddenFromRanking', { window: {} });
const R = require('../tools/return_stats.js');
const LiveStats = require('../site/dash/live/stats.js');

const MIN = 60e3, H = 36e5, D = 864e5;
// a time in Amsterdam (December: UTC+1)
const at = (day, hh = 12, mm = 0) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d, hh - 1, mm); };
const NOW = Date.UTC(2026, 11, 17, 3, 41);   // the job's run: 03:41 UTC = 04:41 in Amsterdam, 17 December 2026
const visit = (day, hh = 9) => ({ k: 'open', t: at(day, hh) });
const end = (day, hh, mm, r, extra = {}) => ({ k: 'end', t: at(day, hh, mm), r, dur: 60, ...extra });

// Ann and Bob start in the week of 30 November, Cas in the week of 2 November, Dea yesterday
function players() {
  return {
    pAnn: { name: 'Ann', ev: [
      visit('2026-12-01'), visit('2026-12-02'), visit('2026-12-05'),
      end('2026-12-05', 15, 0, 'stuck'), end('2026-12-05', 15, 5, 'stuck'),                  // a short visit that ends on a loss (12 days ago)
      visit('2026-12-15', 10),
      end('2026-12-15', 10, 0, 'stuck', { dur: 120 }),                                        // steep
      end('2026-12-15', 10, 5, 'win', { m: 'd', d: '2026-12-15', dur: 200 }),                 // the daily puzzle; this visit ends on a win
      end('2026-12-15', 11, 0, 'stuck', { z: 1 }),                                            // 53 minutes later: a new visit, sunny route
      end('2026-12-15', 11, 10, 'restart'),                                                   // that ends on a restart
    ] },
    pBob: { name: 'Bob', ev: [
      visit('2026-12-01'), visit('2026-12-08'),                                                // no day 1, back on day 7
      end('2026-12-16', 20, 0, 'stuck'), end('2026-12-16', 20, 5, 'stuck'), end('2026-12-16', 20, 10, 'stuck'),   // three tries, no win
    ] },
    pCas: { name: 'Cas', ev: [visit('2026-11-02'), visit('2026-11-03'), end('2026-11-03', 10, 0, 'win')] },   // day 1, then gone
    pDea: { name: 'Dea', ev: [visit('2026-12-16', 18)] },
    pFut: { name: 'Fut', ev: [visit('2027-03-01'), { k: 'open', t: 5 }] },                    // a phone with a wrong clock                                      // started yesterday: day 1 is today
    'test-x': { name: 'Test', ev: [visit('2026-12-01'), visit('2026-12-02')] },
    pmuxw2uqkzcnbgx: { name: 'omajongtest', ev: [visit('2026-12-01'), visit('2026-12-02')] },
  };
}

// a fake Firebase REST server for the job: plays/ (shallow, paged by $key), scores/, and writes to ops/back
function fakeFirebase(plays, scores) {
  const calls = [], writes = [];
  const request = async (url, opt = {}) => {
    const u = new URL(url), p = decodeURIComponent(u.pathname.replace(/\.json$/, '')).split('/').filter(Boolean);
    const method = opt.method || 'GET';
    calls.push({ p: p.join('/'), method, q: Object.fromEntries(u.searchParams) });
    if (u.searchParams.get('auth') !== 'sec') return { ok: false, status: 401, text: async () => '{"error":"Permission denied"}' };
    let data = null;
    if (method !== 'GET') { writes.push({ p: p.join('/'), method, body: JSON.parse(opt.body) }); }
    else if (p[0] === 'scores') data = scores;
    else if (p[0] === 'plays' && p.length === 1) { if (u.searchParams.get('shallow') !== 'true') throw Error('never all of plays/'); data = Object.fromEntries(Object.keys(plays).map(k => [k, true])); }
    else if (p[0] === 'plays' && p.length === 2) {
      if (u.searchParams.get('orderBy') !== '"$key"') throw Error('ordered by key');
      const from = u.searchParams.get('startAt') ? JSON.parse(u.searchParams.get('startAt')) : '', n = +u.searchParams.get('limitToFirst');
      const keys = Object.keys(plays[p[1]] || {}).sort().filter(k => k >= from).slice(0, n);
      data = keys.length ? Object.fromEntries(keys.map(k => [k, plays[p[1]][k]])) : null;
    }
    return { ok: true, status: 200, text: async () => JSON.stringify(data) };
  };
  return { request, calls, writes };
}

module.exports = [
  {
    name: 'return numbers (part A): Amsterdam days and weeks, and only what the panel needs is kept',
    async run(t) {
      t.eq(R.dayKey(Date.UTC(2026, 11, 16, 23, 30)), '2026-12-17', 'half past midnight in Amsterdam is the next day (winter)');
      t.eq(R.dayKey(Date.UTC(2026, 6, 1, 22, 30)), '2026-07-02', 'and in summer time');
      t.eq(R.weekOf('2026-12-06'), '2026-11-30', 'a Sunday belongs to the week of the Monday before');
      t.eq(R.weekOf('2026-12-07'), '2026-12-07', 'a Monday starts its own week');
      t.eq(R.dayNum('2026-12-08') - R.dayNum('2026-12-01'), 7, 'day numbers count days');
      t.eq(R.digest({ k: 'end', t: 5, r: 'win', lv: 40, z: 1, m: 'd', d: '2026-12-01', dur: 31, sc: 900, v: '2.02', dev: 'web', ses: 'x', co: 12, bp: 80 }),
        { k: 'end', t: 5, r: 'win', z: 1, m: 'd', d: '2026-12-01', dur: 31 }, 'an end keeps its result, route, daily date and length');
      t.eq(R.digest({ k: 'open', t: 5, name: 'Ann', lv: 3, vw: 400, th: 'sunflower' }), { k: 'open', t: 5, name: 'Ann' }, 'an app start keeps the name');
      t.eq(R.digest({ k: 'shop_buy', t: 5, cat: 'helper', id: 'peek', p: 450 }), { k: 'shop_buy', t: 5, id: 'peek' }, 'a bought helper');
      t.eq(R.digest({ k: 'shop_buy', t: 5, cat: 'bg', id: 'jade' }), null, 'other purchases are not needed');
      t.eq(R.digest({ k: 'loss_gift', t: 5, tool: 'peek', own: 1 }), { k: 'loss_gift', t: 5, tool: 'peek', own: 1 }, 'a 2.02 event with its field');
      t.eq(R.digest({ k: 'remind', t: 5, a: 'sched', rk: 'daily', n: 2 }), { k: 'remind', t: 5, a: 'sched', rk: 'daily' }, 'a reminder (its kind is rk: k is the event name)');
      for (const k of ['coin', 'show', 'hide', 'err', 'help_msg', 'heart_out']) t.eq(R.digest({ k, t: 5 }), null, k + ' is not kept');
      t.eq(R.digest({ k: 'end' }), null, 'an event without a time is not kept');
    },
  },
  {
    name: 'return numbers (part A): came back on day 1, days 2-7 and days 8-30, per start week, unfinished windows apart',
    async run(t) {
      const s = R.summarize(players(), NOW, { hidden: global.hiddenFromRanking });
      t.eq(s.players, 4, 'four real players (test players, the hidden test account and events from a wrong clock left out)');
      t.eq(s.today, '2026-12-17', 'the day of the run');
      const wk = Object.fromEntries(s.cohorts.map(c => [c.wk, c]));
      t.eq(s.cohorts.map(c => c.wk), ['2026-12-14', '2026-11-30', '2026-11-02'], 'start weeks, newest first');
      const W = wk['2026-11-30'];
      t.eq([W.n, W.d1, W.d7, W.d30], [2, { n: 2, back: 1, open: 0 }, { n: 2, back: 2, open: 0 }, { n: 0, back: 0, open: 2 }],
        'Ann and Bob: one came back the next day, both in days 2-7 (Bob on day 7 itself), days 8-30 still running');
      t.eq([wk['2026-11-02'].d1, wk['2026-11-02'].d7, wk['2026-11-02'].d30], [{ n: 1, back: 1, open: 0 }, { n: 1, back: 0, open: 0 }, { n: 1, back: 0, open: 0 }], 'Cas: day 1 only');
      t.eq(wk['2026-12-14'].d1, { n: 0, back: 0, open: 1 }, 'Dea started yesterday: her day 1 is today, so not counted yet');
      t.eq(s.head.d1, { n: 3, back: 2 }, 'top line: came back the next day, 2 of the 3 whose day 1 is over');
      t.eq(s.head.wk, { n: 3, back: 3 }, 'top line: came back within a week (days 1-7)');
    },
  },
  {
    name: 'return numbers (part A): how visits end, days without a win, what they play, daily wins',
    async run(t) {
      const s = R.summarize(players(), NOW, { hidden: global.hiddenFromRanking });
      t.eq(s.ends.d7, { n: 3, win: 1, loss: 1, restart: 1 }, 'last 7 days: three visits (a gap of 30 minutes or more starts a new one)');
      t.eq(s.ends.d30, { n: 4, win: 1, loss: 2, restart: 1 }, 'last 30 days: plus the short visit of 12 days ago');
      t.eq(s.ends.per.map(p => [p.name, p.d30.n, p.d30.win]), [['Ann', 3, 1], ['Bob', 1, 0]], 'per player, most visits first');
      t.eq(s.head.win, { n: 4, win: 1 }, 'top line: visits that end on a win (30 days)');
      t.eq([s.dry.d7, s.dry.d30], [1, 1], 'one player-day with 3 or more tries and no win (two tries is not enough)');
      t.eq(s.dry.list, [{ name: 'Bob', day: '2026-12-16', tries: 3 }], 'with the name');
      t.eq(s.routes.d7, { steep: 5, sun: 1, daily: 1 }, 'tries per route, last 7 days');
      t.eq(s.routes.d30, { steep: 7, sun: 1, daily: 1 }, 'and 30 days');
      t.eq(s.daily, [{ day: '2026-12-15', wins: 1, players: 1 }], 'daily puzzle wins per day');
      t.eq(s.head.at, undefined, 'no stray fields');
    },
  },
  {
    name: 'return numbers (part A): the daily streak follows the 2.02 rule (on time or caught up within 2 days)',
    async run(t) {
      const T = R.dayNum('2026-12-17');
      const win = (d, played) => ({ k: 'end', r: 'win', m: 'd', d, t: at(played) });
      const streakOf = ev => R.streak(ev, T);
      t.eq(streakOf([]), 0, 'no daily wins');
      t.eq(streakOf([win('2026-12-17', '2026-12-17'), win('2026-12-16', '2026-12-16')]), 2, 'today and yesterday');
      t.eq(streakOf([win('2026-12-15', '2026-12-15'), win('2026-12-14', '2026-12-14')]), 2, 'today and yesterday not played yet: still open, the streak stands');
      t.eq(streakOf([win('2026-12-14', '2026-12-14'), win('2026-12-13', '2026-12-13')]), 2, 'the day before yesterday can still be caught up today: the streak stands');
      t.eq(streakOf([win('2026-12-13', '2026-12-13'), win('2026-12-12', '2026-12-12')]), 0, 'a day that can no longer be caught up ends it');
      t.eq(streakOf([win('2026-12-15', '2026-12-15'), win('2026-12-14', '2026-12-16'), win('2026-12-13', '2026-12-13')]), 3, 'a day caught up 2 days later counts');
      t.eq(streakOf([win('2026-12-15', '2026-12-15'), win('2026-12-14', '2026-12-17'), win('2026-12-13', '2026-12-13')]), 1, 'caught up 3 days later: does not count');
      t.eq(streakOf([{ k: 'end', r: 'stuck', m: 'd', d: '2026-12-17', t: at('2026-12-17') }]), 0, 'a lost daily puzzle does not count');
      const ps = players(); ps.pAnn.ev.push(win('2026-12-14', '2026-12-16'));
      const s = R.summarize(ps, NOW, { hidden: global.hiddenFromRanking });
      t.eq(s.streaks, [{ name: 'Ann', n: 2 }], 'current streaks per player, only those with one');
    },
  },
  {
    name: 'return numbers (part A): helpers per week and the 2.02 counters',
    async run(t) {
      const e = (k, day, extra = {}) => ({ k, t: at(day), ...extra });
      const ps = { pAnn: { name: 'Ann', ev: [
        visit('2026-12-01'),
        e('peek_use', '2026-12-15'), e('shop_buy', '2026-12-15', { id: 'peek' }), e('peek_free', '2026-12-14'), e('undo_use', '2026-12-08'),
        e('loss_gift', '2026-12-16', { tool: 'peek', own: 0 }), e('loss_gift', '2026-12-16', { tool: 'undo', own: 1 }),
        e('best', '2026-12-16', { p: 80 }), e('best', '2026-12-16', { p: 90 }), e('loss_exit', '2026-12-16', { to: 'sun' }), e('loss_exit', '2026-12-01', { to: 'daily' }),
        e('petal', '2026-12-16', { n: 2 }), e('intro', '2026-12-16', { step: 1, skip: 1 }), e('intro', '2026-12-15', { step: 3 }),
        e('remind', '2026-12-16', { a: 'yes', rk: 'daily' }), e('remind', '2026-12-16', { a: 'open', rk: 'daily' }), e('welcome', '2026-12-16', { tap: 'play' }),
        e('heart_back', '2026-12-16'), e('streak', '2026-12-16', { n: 3, coins: 10 }), e('home_new', '2026-12-16', { id: 'btnShop' }),
      ] } };
      const s = R.summarize(ps, NOW, {});
      const wk = Object.fromEntries(s.helpers.map(h => [h.wk, h]));
      t.eq(s.helpers.length, 8, 'eight weeks, newest first');
      t.eq(s.helpers[0].wk, '2026-12-14', 'this week first');
      t.eq(wk['2026-12-14'], { wk: '2026-12-14', peek: { use: 1, buy: 1, free: 1, gift: 1, point: 0 }, undo: { use: 0, buy: 0, free: 0, gift: 0, point: 1 } },
        'this week: Spieken used, bought, claimed free and given after losses; Terug only pointed at (she had one)');
      t.eq(wk['2026-12-07'].undo.use, 1, 'last week: Terug used once');
      const c7 = s.c202.d7, c30 = s.c202.d30;
      t.eq(c7.best, { n: 2 }, 'new bests');
      t.eq([c7.loss_exit, c30.loss_exit], [{ n: 1, by: { sun: 1 } }, { n: 2, by: { daily: 1, sun: 1 } }], 'exits after losses by where they lead');
      t.eq(c7.loss_gift, { n: 2, by: { gift: 1, point: 1 } }, 'helper gifts and pointers');
      t.eq(c7.petal, { n: 1 }, 'petals');
      t.eq(c7.intro, { n: 2, by: { done: 1, skip: 1 } }, 'first lesson finished or skipped');
      t.eq(c7.remind, { n: 2, by: { open: 1, yes: 1 } }, 'reminders by answer');
      t.eq([c7.welcome, c7.heart_back, c7.streak, c7.home_new], [{ n: 1, by: { play: 1 } }, { n: 1 }, { n: 1, by: { 3: 1 } }, { n: 1 }], 'welcome card taps, hearts back, streak milestones, new home buttons');
      t.eq(R.summarize({}, NOW, {}).c202.d7.best, { n: 0 }, 'zero before 2.02 ships');
    },
  },
  {
    name: 'return numbers (part A): the nightly job reads only new events, keeps a digest, forgets removed players and writes ops/back',
    async run(t) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ret-'));
      const ev = (day, k, extra = {}) => ({ k, t: at(day), v: '2.02', dev: 'web', ses: 'a', co: 5, ...extra });
      const plays = {
        pAnn: { '-a1': ev('2026-12-01', 'open', { name: 'Ann' }), '-a2': ev('2026-12-02', 'open'), '-a3': ev('2026-12-02', 'coin', { d: 5 }) },
        pBob: { '-b1': ev('2026-12-01', 'open') },
        'cfg-pAnn': { x: { k: 'cfg' } }, 'msg-pAnn': { x: {} }, 'gift-pAnn': { x: {} }, 'test-z': { x: ev('2026-12-01', 'open') }, 'cfg-global': { x: {} },
      };
      const scores = { pAnn: { name: 'Ann', level: 3 }, pBob: { name: 'Bob', level: 1 } };
      try {
        let fb = fakeFirebase(plays, scores);
        const r1 = await R.runJob({ base: 'https://fixture.invalid', secret: 'sec', request: fb.request, cacheDir: dir, now: NOW, page: 2, run: '42', write: true });
        t.eq(fb.calls.filter(c => c.p.startsWith('plays/')).map(c => c.p).sort(), ['plays/pAnn', 'plays/pAnn', 'plays/pBob'], 'only real players, paged (2 per page)');
        t.eq([r1.players, r1.added], [2, 3], 'three events kept (the coin event is not needed)');
        t.ok(fs.existsSync(path.join(dir, 'plays', 'pAnn', '2026-12.jsonl')), 'a digest per player per month');
        t.eq(fb.writes.length, 1, 'one write');
        const w = fb.writes[0];
        t.eq([w.p, w.method, w.body.ok, w.body.run, w.body.t], ['ops/back', 'PUT', true, '42', { '.sv': 'timestamp' }], 'to ops/back, with the server time');
        const data = JSON.parse(w.body.data);
        t.eq([data.v, data.players, data.head.d1], [1, 2, { n: 2, back: 1 }], 'the summary travels as one JSON text');
        // the next night: one new event for Ann, Bob removed his data
        plays.pAnn['-a4'] = ev('2026-12-16', 'end', { r: 'win', dur: 30 }); delete plays.pBob;
        fb = fakeFirebase(plays, scores);
        const r2 = await R.runJob({ base: 'https://fixture.invalid', secret: 'sec', request: fb.request, cacheDir: dir, now: NOW, page: 2, run: '43', write: true });
        const asked = fb.calls.find(c => c.p === 'plays/pAnn');
        t.eq(asked.q.startAt, '"-a3"', 'the next night asks only from the last key it has');
        t.eq([r2.players, r2.added], [1, 1], 'one new event');
        t.ok(!fs.existsSync(path.join(dir, 'plays', 'pBob')), 'a player whose plays are gone (removed, or "delete my data") is gone from the digest too');
        const lines = fs.readFileSync(path.join(dir, 'plays', 'pAnn', '2026-12.jsonl'), 'utf8').trim().split('\n');
        t.eq(lines.length, 3, 'no event twice');
        // a refused read changes nothing on disk and writes nothing
        fb = fakeFirebase(plays, scores);
        const before = fs.readFileSync(path.join(dir, 'cursor.json'), 'utf8');
        let err = '';
        await R.runJob({ base: 'https://fixture.invalid', secret: 'wrong', request: fb.request, cacheDir: dir, now: NOW, write: true }).catch(e => { err = e.message; });
        t.ok(/401/.test(err), 'a refused read fails the job', err);
        t.eq(fs.readFileSync(path.join(dir, 'cursor.json'), 'utf8'), before, 'and leaves the digest as it was');
      } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    },
  },
  {
    name: 'live dashboard (part A): the "Terugkomen" numbers from ops/back, a warning when they are old or failed',
    async run(t) {
      const data = R.summarize(players(), NOW, { hidden: global.hiddenFromRanking });
      const ok = LiveStats.summarize({ ops: { back: { t: NOW, ok: true, run: '7', data: JSON.stringify(data) } } }, NOW + 2 * H).back;
      t.eq([ok.known, ok.late, ok.ok, ok.head.d1], [true, false, true, { n: 3, back: 2 }], 'read from ops/back');
      const todo = s => s.todo.map(([, txt]) => txt).join(' | ');
      const late = LiveStats.summarize({ ops: { back: { t: NOW - 40 * H, ok: true, data: JSON.stringify(data) } } }, NOW);
      t.ok(late.back.late && /Terugkomen/.test(todo(late)), 'older than 36 hours: on the to-do list', todo(late));
      const bad = LiveStats.summarize({ ops: { back: { t: NOW, ok: false, err: 'HTTP 401', data: JSON.stringify(data) } } }, NOW);
      t.ok(!bad.back.ok && bad.back.head && /401/.test(todo(bad)), 'a failed night keeps the last numbers and says why', todo(bad));
      const none = LiveStats.summarize({}, NOW);
      t.eq([none.back.known, todo(none).includes('Terugkomen')], [false, false], 'not there yet: no numbers, no alarm');
      const broken = LiveStats.summarize({ ops: { back: { t: NOW, ok: true, data: '{not json' } } }, NOW);
      t.eq(broken.back.known, false, 'unreadable data is treated as missing');
    },
  },
  {
    name: 'live dashboard (part A): the "Terugkomen" panel draws the numbers, and says so when there are none yet',
    async run(t, { serve, FakeDB, browser, WWW, sleep }) {
      const site = await serve(path.join(__dirname, '..', 'site'), { '/play/': WWW });
      const now = Date.now(), data = R.summarize(players(), NOW, { hidden: global.hiddenFromRanking });
      const shots = process.env.BACK_SHOT;
      for (const withData of [true, false]) {
        const db = new FakeDB({ scores: { pAnn: { name: 'Ann', level: 3, t: now } }, ops: withData ? { back: { t: now - H, ok: true, run: '7', data: JSON.stringify(data) } } : {} });
        const ctx = await browser.newContext({ viewport: { width: 1300, height: 1000 } });
        await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
        await ctx.route(u => u.hostname === 'www.gstatic.com', r => r.abort());
        await ctx.route(u => u.hostname === 'api.github.com' || u.hostname.endsWith('.github.io'), r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"workflow_runs":[]}' }));
        await ctx.route(/\/play\/version\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"v":"2.02"}' }));
        await ctx.addInitScript(() => { window.__fbKey = 'test-key'; });
        const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
        try {
          await p.goto(site.url + 'dash/live/'); await sleep(800);
          await p.evaluate(() => { DashAuth.admin = () => true; Live.start(); });
          await p.waitForFunction(() => document.querySelector('#back') && document.querySelector('#back').textContent.length > 20);
          await sleep(200);
          const text = await p.locator('#back').innerText();
          if (withData) {
            for (const want of ['De volgende dag terug', '2 van 3', 'Binnen een week terug', 'Bezoeken die eindigen met winst', '1 van 4', 'nog bezig',
              'Startweek', 'Dag 1', 'Dag 2-7', 'Dag 8-30', 'Bob', '16 dec', 'Steile route', 'Zonnige route', 'Dagpuzzel', 'Spieken', 'Terug', 'GameAnalytics'])
              t.ok(text.includes(want), 'the panel shows ' + want, text.slice(0, 400));
            t.ok(/50%[\s\S]*1 van 2/.test(text), 'a percentage always has its counts beside it');
            if (shots) await p.locator('#back').locator('..').screenshot({ path: shots });
          } else t.ok(/nog geen gegevens/i.test(text), 'no numbers yet: says so', text);
          t.eq(db.log.filter(e => e.m === 'GET' && /^\/plays$/.test(e.p)).length, 0, 'never all of plays/');
          t.eq(errs, [], 'no errors on the page');
        } finally { await ctx.close(); }
      }
      site.close();
    },
  },
];
