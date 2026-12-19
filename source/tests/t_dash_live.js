/* The live dashboard (dash/live/): its numbers (site/dash/live/stats.js) and the page itself (admin only). */
'use strict';
const path = require('path');
const fs = require('fs'), vm = require('vm');
// the game's rules (who is hidden from rankings), as the page loads them before stats.js
global.hiddenFromRanking = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../www/js/rules.js'), 'utf8') + ';hiddenFromRanking', { window: {} });
const LiveStats = require('../site/dash/live/stats.js');

const H = 36e5, D = 864e5;
function sample(now) {
  return {
    liveV: '1.99',
    scores: {
      pA: { name: 'Ann', level: 40, t: now - 20e3, online: now - 30e3 },     // online now
      pB: { name: 'Bob', level: 12, t: now - 3 * H },                       // today (unless just after midnight)
      pC: { name: 'Cas', level: 7, t: now - 3 * D },                        // this week
      pD: { name: 'Dirk', level: 3, t: now - 20 * D },                      // this month
      pE: { name: 'Eve', level: 2, t: now - 90 * D },
      'test-x': { name: 'Test', level: 1, t: now },
      pmuxw2uqkzcnbgx: { name: 'omajongtest', level: 9, t: now },            // hidden test account
    },
    owners: { pA: { uid: 'uA', t: 1 }, pB: { uid: 'uB', t: 1 } },
    last: {
      pA: { k: 'end', v: '1.99', dev: 'android', t: now - 60e3 },
      pB: { k: 'open', v: '1.98', dev: 'ios', t: now - 3 * H },
      pC: { k: 'open', v: '1.99', dev: 'web', t: now - 3 * D },
      pmuxw2uqkzcnbgx: { k: 'open', v: '1.90', dev: 'web', t: now },
    },
    ends: {
      pA: [{ lv: 39, at: 12, r: 'stuck', t: now - 2 * H }, { lv: 39, at: 13, r: 'win', t: now - H }],                                   // many tries, but won
      pC: [{ lv: 7, at: 8, r: 'stuck', ck: 1, t: now - 3 * D - H }, { lv: 7, at: 9, r: 'stuck', t: now - 3 * D }],                     // stuck, still playing
      pD: [{ lv: 82, at: 25, r: 'stuck', ck: 1, t: now - 21 * D }, { lv: 82, at: 26, r: 'restart', t: now - 20 * D - H }, { lv: 82, at: 27, r: 'stuck', ck: 1, t: now - 20 * D }],   // gave up on the clock
      pB: [{ lv: 12, at: 3, r: 'stuck', t: now - 3 * H }],                                                                              // an ordinary lost try
      'test-x': [{ lv: 1, at: 30, r: 'stuck', t: now }],
    },
    recent: {
      pA: { a: { k: 'open', v: '1.99', t: now - 2 * H }, b: { k: 'end', v: '1.99', t: now - H }, c: { k: 'err', v: '1.99', dev: 'android', msg: 'x is undefined', t: now - 50 * 60e3 }, old: { k: 'err', v: '1.98', t: now - 2 * D } },
      pB: { a: { k: 'open', v: '1.98', t: now - 3 * H }, b: { k: 'pass_error', v: '1.98', t: now - 3 * H } },
    },
    look: { pA: { k: 'start', th: 'sunflower', bg: 'sunfield', mu: 'mus_sunflower', mx: 1, t: now - H }, pB: { k: 'open', th: 'classic', bg: 'jade', mu: 'off', t: now - 3 * H } },
    founders: { count: 123 },
    circles: {
      cfamily: { name: 'Familie', owner: 'pA', kind: 'legacy', cap: 8, t: 1, members: { pA: {}, pB: {}, pC: {} } },
      c1: { name: 'Oma club', owner: 'pA', kind: 'founder', cap: 8, t: now - 5 * D, members: { pA: {}, pB: {}, x1: {}, x2: {}, x3: {}, x4: {}, x5: {}, x6: {} } },
      c2: { name: 'Buren', owner: 'pB', kind: 'extra', cap: 8, t: now - 2 * D, members: { pB: {}, pC: {} }, pass: { until: now + 10 * D } },
      c3: { name: 'Tennis', owner: 'pC', kind: 'extra', cap: 8, t: now - D, members: { pC: {} }, trial: { start: now - 2 * D } },
      c4: { name: 'Slaap', owner: 'pD', kind: 'extra', cap: 8, t: now - 30 * D, members: { pD: {} }, trial: { start: now - 20 * D } },
    },
    reports: { r1: { by: 'pA', about: 'pB', what: 'name', t: now - H }, r2: { by: 'pA', about: 'pC', what: 'avatar', t: now - 2 * H, done: true } },
    blocks: { pA: { pB: 1, pC: 2 }, pB: { pC: 3 } },
    deletions: { pZ: now - 5 * D, pDone: { t: now - 9 * D, ok: now - 8 * D, done: now - 8 * D } },   // (an approved one is not waiting)
    passOrders: {
      o1: { cid: 'c2', src: 'play', order: 'GPA.1', state: 'granted', t: now - 2 * D },
      o2: { cid: 'c2', src: 'mollie', order: 'tr_1', state: 'granted', t: now - 40 * D },
      o3: { cid: 'c3', src: 'mollie', order: 'tr_2', state: 'refunded', t: now - 10 * D },
      o4: { cid: 'c3', src: 'play', order: 'GPA.2', state: 'granting', t: now - 2 * H },
      o5: { cid: 'gone', src: 'play', order: 'GPA.3', state: 'orphan', t: now - 3 * D },
    },
    passPending: { k1: { token: 't', t: now - 2 * D }, k2: { token: 't', t: now - H } },
    passCheckout: { r1: { cid: 'c2', pay: 'tr_1', t: now - 2 * H }, r2: { cid: 'c3', pay: 'tr_9', t: now - H } },
    ops: { archive: { t: now - 40 * H, ok: true, n: 12, run: '123' } },
    passApi: { up: false, ms: 8000 },
  };
}

// who brought whom: Oma (family) -> Ann -> Bob, Cas -> Dea; Ed via a deleted code
function netSample(now) {
  const sc = (name, level) => ({ name, level, t: now });
  const card = (name, extra = {}) => ({ name, avatar: '🙂', points: 1, level: 5, t: now, ...extra });
  return {
    scores: { pOma: sc('Oma', 200), pAnn: sc('Ann', 30), pBob: sc('Bob', 12), pCas: sc('Cas', 4), pDea: sc('Dea', 2), pEd: sc('Ed', 1) },
    circles: {
      cfamily: { name: 'Familie', owner: 'pOma', kind: 'legacy', members: { pOma: card('Oma') } },
      // Oma (family) invites Ann; Ann starts her own circle and invites Bob and Cas; Bob starts one and invites Dea
      c1: { name: 'Oma club', owner: 'pOma', kind: 'founder', t: 1, members: { pOma: card('Oma', { t: 1 }), pAnn: card('Ann', { t: 2, via: 'INVOMA11' }) } },
      c2: { name: 'Ann haar kring', owner: 'pAnn', kind: 'extra', from: 'c1', t: 3, members: { pAnn: card('Ann', { t: 3 }), pBob: card('Bob', { t: 4, via: 'INVANN22' }), pCas: card('Cas', { t: 5, via: 'INVANN22' }) } },
      c3: { name: 'Bob zijn kring', owner: 'pBob', kind: 'extra', from: 'c2', t: 6, members: { pBob: card('Bob', { t: 6 }), pDea: card('Dea', { t: 7, via: 'INVBOB33' }) } },
      // Ed joined with a code that no longer exists: the circle's owner counts as the one who brought him
      c4: { name: 'Losse code', owner: 'pCas', kind: 'extra', t: 8, members: { pCas: card('Cas', { t: 8 }), pEd: card('Ed', { t: 9, via: 'GONE0000' }) } },
    },
    invites: { INVOMA11: { cid: 'c1', by: 'pOma', t: 1 }, INVANN22: { cid: 'c2', by: 'pAnn', t: 3 }, INVBOB33: { cid: 'c3', by: 'pBob', t: 6 } },
  };
}

module.exports = [
  {
    name: 'live dashboard: who brought whom (new players, own circles, invites, generations, tree)',
    async run(t) {
      const now = Date.now(), d = netSample(now);
      const N = LiveStats.summarize(d, now).network;
      t.eq([N.fresh, N.invited, N.ownCircle, N.inviter], [5, 5, 3, 3], 'new players (not in the family circle), invited, own circle, invited someone');
      t.eq(Math.round(N.k * 100) / 100, 0.8, 'new players brought in per invited new player: (Ann 2 + Bob 1 + Cas 1) / 5');
      t.eq(N.gens.map(g => [g.g, g.n]), [[1, 1], [2, 2], [3, 2]], 'generations: Ann; Bob and Cas; Dea and Ed');
      t.eq(N.top.slice(0, 2).map(r => [r.name, r.n, r.further]), [['Ann', 2, 2], ['Bob', 1, 0]], 'who brings the most, and how many of them went on');
      const tree = N.tree[0];
      t.eq([tree.name, tree.kids.map(k => k.name), tree.kids[0].kids.map(k => k.name)], ['Oma', ['Ann'], ['Bob', 'Cas']], 'the tree starts at Oma');
      t.eq(tree.kids[0].owns.map(c => c.name), ['Ann haar kring'], 'with each player\'s own circles');
      const c2 = N.circles.find(c => c.cid === 'c2');
      t.eq([c2.ownerName, c2.from, c2.members.map(m => [m.name, m.by])], ['Ann', 'Oma club', [['Ann', ''], ['Bob', 'Ann'], ['Cas', 'Ann']]], 'whose circle, started from where, members and who brought them');
      t.ok(!N.circles.some(c => c.kind === 'legacy'), 'the family circle is not in the list');
    },
  },
  {
    name: 'live dashboard: players, versions, circles, payments, reports and archive add up',
    async run(t) {
      const now = new Date(2026, 11, 14, 20, 0).getTime();   // 20:00, so "3 hours ago" is still today
      const s = LiveStats.summarize(sample(now), now);
      const P = s.players;
      t.eq([P.total, P.online, P.today, P.week, P.month], [5, 1, 2, 3, 4], 'players: total, online, today, 7 and 30 days (test accounts left out)');
      t.eq([P.signedWeek, P.unsignedWeek], [2, ['Cas']], 'phones signed in this week, and who is missing');
      t.eq(P.founders, { count: 123, of: 250, left: 127 }, 'the first-250 counter');
      t.eq(s.stuck.map(r => [r.name, r.level, r.tries, r.clock, r.of, r.gone, r.quiet]), [['Dirk', 82, 27, 2, 2, true, 20], ['Cas', 7, 9, 1, 2, false, 3]], 'stuck players: who stopped first, then the most tries; a win, a few tries and test accounts are left out');
      const A = s.app;
      t.eq([A.live, A.n, A.current], ['1.99', 3, 2], 'two of three players this week run the live version');
      t.eq(A.versions.map(v => [v.v, v.n, v.live]), [['1.99', 2, true], ['1.98', 1, false]], 'versions, newest first');
      t.eq(A.behind.map(b => b.name), ['Bob'], 'who is behind');
      t.eq([A.day.opens, A.day.ends, A.day.errors, A.day.passErrors], [2, 1, 1, 1], 'the last 24 hours (an older error is left out)');
      t.eq(A.errors[0].msg, 'x is undefined', 'the error text');
      t.eq(LiveStats.verCmp('1.100', '1.99') > 0, true, 'versions compare as numbers');
      const L = s.looks;
      t.eq([L.n, L.unknown], [2, 1], 'what two players of this week have on; one not known yet');
      t.eq(L.players.map(p => [p.name, p.bg, p.mu, p.mx]), [['Ann', 'sunfield', 'mus_sunflower', true], ['Bob', 'jade', 'off', false]], 'per player');
      t.eq(L.counts.bg, [['jade', 1], ['sunfield', 1]], 'backgrounds in use');
      const C = s.circles;
      t.eq([C.total, C.kinds.legacy, C.kinds.founder, C.kinds.extra], [5, 1, 1, 3], 'circles per kind');
      t.eq([C.members, C.full, C.biggest], [12, 1, 8], 'members outside the family circle, full circles, the biggest');
      t.eq([C.states.free, C.states.pass, C.states.trial, C.states.sleeping], [2, 1, 1, 1], 'circle states as in the game');
      t.eq(C.expiring.map(c => c.name), ['Buren'], 'a pass that ends within 30 days');
      const M = s.payments;
      t.eq([M.paid, M.refunded, M.week, M.month, M.stuck, M.orphan], [3, 1, 2, 2, 1, 1], 'payments: paid, refunded, this week, 30 days, stuck, orphan');
      t.eq([M.src.play.paid, M.src.mollie.paid, M.src.mollie.refunded], [2, 1, 1], 'per payment route');
      t.eq(M.gross, 59.97, 'gross: paid passes times the price');
      t.eq([M.pending, M.pendingLate, M.checkouts, M.open, M.unmailed], [2, 1, 2, 1, 1], 'Play purchases waiting, website checkouts, missing confirmation mail');
      const K = s.care;
      t.eq([K.reports.length, K.blockPairs, K.blockers, K.deletions.length], [1, 3, 2, 1], 'open reports, blocks, deletion requests');
      t.eq([s.archive.known, s.archive.ok, s.archive.late, s.archive.n], [true, true, true, 12], 'the archive ran, but too long ago');
      const todo = s.todo.map(([lv, txt]) => lv + ': ' + txt).join('\n');
      for (const want of ['passApi', 'granting', 'Play-aankoop', 'bevestigingsmail', 'niet meer bestaat', 'melding', 'wissen', 'replay-archief', 'foutmelding', 'Dirk (level 82, 27 pogingen, wekker)'])
        t.ok(todo.includes(want), 'the to-do list names: ' + want, todo);
      t.eq(s.todo[0][0], 'bad', 'the urgent things come first');
      const empty = LiveStats.summarize({}, now);
      t.eq([empty.players.total, empty.circles.total, empty.payments.paid, empty.archive.known, empty.todo.length], [0, 0, 0, false, 0], 'an empty database gives zeros, not errors');
    },
  },
  {
    name: 'live dashboard: a visitor sees only the sign-in; the admin sees every panel',
    async run(t, { serve, FakeDB, browser, WWW, sleep }) {
      const site = await serve(path.join(__dirname, '..', 'site'), { '/play/': WWW });
      const now = Date.now(), d = sample(now);
      const plays = {};
      for (const [pid, e] of Object.entries(d.last)) plays[pid] = { ...(d.recent[pid] || {}), '~last': e };
      plays.pD = Object.fromEntries(d.ends.pD.map((e, i) => ['-e' + i, { k: 'end', v: '1.99', ...e }]));   // (went quiet 20 days ago, after 27 tries on level 82)
      plays.pC = { ...Object.fromEntries(d.ends.pC.map((e, i) => ['-e' + i, { k: 'end', v: '1.99', ...e }])), ...plays.pC };
      plays.pA['~0look'] = { k: 'start', v: '1.99', dev: 'android', t: now - 2 * 60e3, th: 'sunflower', bg: 'sunfield', mu: 'mus_sunflower' };
      const db = new FakeDB({ scores: d.scores, owners: d.owners, plays, founders: d.founders, circles: { ...d.circles, ...netSample(now).circles }, invites: netSample(now).invites, reports: d.reports, blocks: d.blocks,
        deletions: d.deletions, passOrders: d.passOrders, passPending: d.passPending, passCheckout: d.passCheckout, ops: d.ops });
      const ctx = await browser.newContext({ viewport: { width: 1300, height: 1000 } });
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      await ctx.route(u => u.hostname === 'www.gstatic.com', r => r.abort());   // no Google sign-in in a test
      await ctx.route(u => u.hostname === 'api.github.com', r => r.fulfill({ status: 200, contentType: 'application/json',
        body: JSON.stringify({ workflow_runs: [{ name: 'APK', status: 'completed', conclusion: 'success', head_branch: 'main', updated_at: new Date(now - H).toISOString(), html_url: 'https://github.com/x' },
          { name: 'Website', status: 'completed', conclusion: 'failure', head_branch: 'main', updated_at: new Date(now - 2 * H).toISOString(), html_url: 'https://github.com/y' }] }) }));
      await ctx.route(u => u.hostname.endsWith('.github.io'), r => r.fulfill({ status: 404, body: '' }));   // (no public runs file yet)
      await ctx.route(/\/play\/version\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"v":"1.99"}' }));
      await ctx.addInitScript(() => { window.__fbKey = 'test-key'; });
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      try {
        await p.goto(site.url + 'dash/live/'); await sleep(1200);
        t.ok(await p.isVisible('#gate'), 'not signed in: only the sign-in note');
        t.ok(!(await p.isVisible('#players')), 'no panels');
        t.eq(db.log.filter(e => e.m === 'GET').length, 0, 'and nothing is read from the database');
        await p.evaluate(() => { DashAuth.admin = () => true; Live.start(); });   // (as if the admin signed in with Google)
        await p.waitForFunction(() => document.querySelector('#players .tile'));
        await sleep(300);
        const text = await p.locator('main').innerText();
        for (const want of ['1.99', 'Nu online', '123', 'Familiepas', '€ 59,97', 'Open meldingen', 'Laatste run', 'x is undefined', 'gelukt', 'failure', 'Cas', 'Wat spelers aan hebben', 'Zonnebloem', 'wie bracht wie', 'Bob zijn kring', 'VASTGELOPEN', 'gestopt, 20 dagen stil', 'speelt nog'])
          t.ok(text.includes(want), 'the page shows ' + want);
        if (process.env.LIVE_SHOT) await p.locator('#network').locator('..').screenshot({ path: process.env.LIVE_SHOT });
        t.ok(!(await p.isVisible('#gate')), 'the sign-in note is gone');
        const reads = db.log.filter(e => e.m === 'GET').map(e => e.p);
        t.ok(!reads.includes('/plays'), 'never all of plays/', reads);
        t.ok(!reads.some(p => /plays\/pE$/.test(p)), 'no history of a player who left long ago', reads);
        t.eq(reads.filter(p => /plays\/pD$/.test(p)).length, 1, 'a player who went quiet in the last six weeks: one read (the last events only)', reads);
        await p.evaluate(() => Live.refresh()); await sleep(600);
        t.eq(db.log.filter(e => e.m === 'GET' && /plays\/pD$/.test(e.p)).length, 1, 'and not again at the next refresh', reads);
        t.eq(db.log.filter(e => e.m !== 'GET').length, 0, 'the live dashboard writes nothing');
        t.eq(errs, [], 'no errors on the page');
      } finally { await ctx.close(); site.close(); }
    },
  },
  {
    // The game repo goes private (owner, 2026-12-19): GitHub then answers the dashboard's question about the builds
    // with "not found". The workflow "Runs" keeps the same few facts in a public file; the card reads that instead.
    name: 'live dashboard: with a private repo the build card reads the public runs file, and the workflow keeps that file for the same builds',
    async run(t, { serve, FakeDB, browser, WWW, sleep }) {
      const site = await serve(path.join(__dirname, '..', 'site'), { '/play/': WWW });
      const now = Date.now(), d = sample(now);
      const db = new FakeDB({ scores: d.scores, owners: d.owners, ops: d.ops });
      const ctx = await browser.newContext({ viewport: { width: 1300, height: 1000 } });
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      await ctx.route(u => u.hostname === 'www.gstatic.com', r => r.abort());
      await ctx.route(u => u.hostname === 'api.github.com', r => r.fulfill({ status: 404, contentType: 'application/json', body: '{"message":"Not Found"}' }));
      const asked = [];
      await ctx.route(u => u.hostname.endsWith('.github.io'), r => { asked.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ workflow_runs: [{ name: 'AAB', status: 'completed', conclusion: 'success', head_branch: 'main', updated_at: new Date(now - H).toISOString(), html_url: 'https://github.com/a' },
          { name: 'Functions', status: 'in_progress', conclusion: null, head_branch: 'main', updated_at: new Date(now - 60e3).toISOString(), html_url: 'https://github.com/f' }] }) }); });
      await ctx.route(/\/play\/version\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"v":"1.99"}' }));
      await ctx.addInitScript(() => { window.__fbKey = 'test-key'; });
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      try {
        await p.goto(site.url + 'dash/live/'); await sleep(600);
        await p.evaluate(() => { DashAuth.admin = () => true; Live.start(); });
        await p.waitForFunction(() => document.querySelector('#app table'));
        await sleep(300);
        const rows = await p.evaluate(() => [...document.querySelectorAll('#app tr')].map(r => r.innerText.replace(/\s+/g, ' ').trim()).filter(x => /^(APK|AAB|Website|Functions)\b/.test(x)));
        t.ok(rows.some(r => /^AAB gelukt main/.test(r)), 'the AAB build from the public file is shown', rows);
        t.ok(rows.some(r => /^Functions bezig main/.test(r)), 'and a build that is still running', rows);
        t.ok(rows.some(r => /^APK –/.test(r)), 'a build the file does not know stays a dash', rows);
        t.ok(asked.length && asked.every(u => /^https:\/\/dennis10276\.github\.io\/oma-mahjong-status\/runs\.json/.test(u)), 'read from the status folder of the public pages repo', asked);
        t.eq(errs, [], 'no errors on the page');
      } finally { await ctx.close(); site.close(); }
      // the workflow that writes the file covers exactly the builds the card lists, under the names the card uses
      const tools = path.join(__dirname, '..', 'tools'), yml = fs.readFileSync(path.join(tools, 'runs.yml'), 'utf8');
      const card = /const WORKFLOWS = \[([^\]]*)\]/.exec(fs.readFileSync(path.join(__dirname, '..', 'site', 'dash', 'live', 'live.js'), 'utf8'))[1].replace(/['\s]/g, '').split(',');
      const woken = /workflows: \[([^\]]*)\]/.exec(yml)[1].replace(/\s/g, '').split(',');
      t.eq(woken, card, 'the workflow wakes up for the builds on the card');
      const files = /for f in ([a-z ]+); do/.exec(yml)[1].trim().split(' ');
      t.eq(files.map(f => /^name: (.+)$/m.exec(fs.readFileSync(path.join(tools, f + '.yml'), 'utf8'))[1]), card, 'and looks up those same builds');
      t.ok(fs.readFileSync(path.join(__dirname, '..', 'release.py'), 'utf8').includes('runs.yml'), 'the release copies the workflow to .github/workflows');
    },
  },
  {
    name: 'family dashboard: the admin removes a player, only after typing the name (owner, 2026-12-15)',
    async run(t, { serve, FakeDB, browser, WWW, sleep }) {
      const site = await serve(path.join(__dirname, '..', 'site'), { '/play/': WWW });
      const now = Date.now();
      const db = new FakeDB({
        scores: { pGone: { name: 'Dubbel', avatar: '🙂', level: 3, points: 1, t: now }, pAnn: { name: 'Ann', avatar: '🌷', level: 40, points: 9, t: now } },
        plays: { pGone: { a: { k: 'open', t: now - 6e4, lv: 3 } }, 'cfg-pGone': { c: { k: 'cfg', t: now } }, pAnn: { a: { k: 'open', t: now - 6e4, lv: 40 } }, 'msg-pAnn': { m: { from: 'pGone', k: 'msg', t: now } } },
        hearts: { pAnn: { pGone: { name: 'Dubbel', t: now } } }, owners: { pGone: { uid: 'u1', t: 1 } }, pidOf: { u1: 'pGone' },
      });
      const ctx = await browser.newContext({ viewport: { width: 1200, height: 1000 } });
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      await ctx.route(u => u.hostname === 'www.gstatic.com', r => r.abort());
      await ctx.addInitScript(() => { window.__fbKey = 'test-key'; });
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      const answers = ['dubbel', 'Dubbel'];   // first a wrong name, then the right one
      p.on('dialog', d => d.type() === 'prompt' ? d.accept(answers.shift()) : d.accept());
      try {
        await p.goto(site.url + 'dash/#pGone'); await sleep(1800);
        t.ok(!(await p.$('[data-remove]')), 'no remove button without the admin sign-in');
        await p.evaluate(() => { DashAuth.admin = () => true; const el = document.querySelector('#cfgBox'); el.dataset.html = ''; renderCfg(); });
        await p.evaluate(() => document.querySelector('#cfgBox [data-remove]').click()); await sleep(600);
        t.ok(db.get('scores/pGone'), 'a wrong name removes nothing');
        await p.evaluate(() => document.querySelector('#cfgBox [data-remove]').click()); await sleep(1500);
        t.eq([db.get('scores/pGone'), db.get('plays/pGone'), db.get('plays/cfg-pGone'), db.get('hearts/pAnn/pGone'), db.get('plays/msg-pAnn/m'), db.get('owners/pGone'), db.get('pidOf/u1')],
          [null, null, null, null, null, null, null], 'everything of the player is gone');
        t.ok(db.get('deletions/pGone/ok') > 0 && db.get('deletions/pGone/t') > 0, 'approved at once: the nightly job is told (archive recordings)', db.get('deletions/pGone'));
        t.ok(db.get('scores/pAnn') && db.get('plays/pAnn'), 'the others stay');
        t.eq(errs, [], 'no errors on the dashboard');
      } finally { await ctx.close(); site.close(); }
    },
  },
];
