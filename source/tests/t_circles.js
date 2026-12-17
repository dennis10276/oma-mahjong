/* Circles (features/circles): a seat among the first 500, starting a circle, an invite link, only circle mates in the
   ranking, a typed message after the terms, block, report and "delete my data". With a fake database shared by
   the phones; the database rules themselves are tested on the real emulator (circles_rules_emulator.js). */
'use strict';

const score = (name, level) => ({ name, avatar: '😊', points: level * 100, level, t: 1, wk: '2026-10-05', wkPts: 100, wkV: 2 });
const scoresOf = names => Object.fromEntries(Object.entries(names).map(([pid, [name, level]]) => [pid, score(name, level)]));
// circles are switched on in the game's rules before any script runs (fetchOnline at start-up reads them)
const routes = [[/\/js\/rules\.js/, async route => {
  const res = await route.fetch();
  route.fulfill({ response: res, body: (await res.text()) + '\nRULES.circles.on = true;\n' });
}]];

module.exports = [
  {
    name: 'circles: seat 1, start a circle, invite link, join, only circle mates, message after the terms',
    async run(t, { FakeDB, sleep, modal, click }) {
      const db = new FakeDB({ scores: scoresOf({ 'test-ann': ['Ann', 12], 'test-eve': ['Eve', 40] }) });
      const ann = await t.phone({ db, routes, state: { level: 12, pid: 'test-ann', name: 'Ann' } });
      await ann.evaluate(() => window.__mjBoot); await sleep(300);
      t.eq(db.get('founders/count'), 1, 'Ann took the first seat');
      t.eq(db.get('founders/of/test-ann'), 1, 'her seat number');
      t.ok(/speler 1!/.test((await modal(ann) || {}).title || ''), 'she is told at home', await modal(ann));
      await click(ann, '#stGo'); await sleep(500);
      t.ok(/Speler 1: deze familie krijgt een jaar gratis de Familiepas/.test((await modal(ann) || {}).text || ''), 'a free circle: a year of the Familiepas (owner, 17 Dec 2026)', await modal(ann));
      await ann.fill('#ciName', 'Familie');
      await click(ann, '#ciMake'); await sleep(900);
      const cid = await ann.evaluate(() => S.circleCur), code = await ann.evaluate(() => S.circleCodes[S.circleCur]);
      const c = db.get('circles/' + cid);
      t.ok(c && c.kind === 'founder' && c.owner === 'test-ann' && c.n === 1 && c.members['test-ann'], 'the circle in the database', c);
      const yr = await ann.evaluate(c => { const now = Date.now(), st = Circles.state(c, now), later = Circles.state(c, c.t + 366 * 864e5);
        return { id: st.id, pass: st.pass, free: st.freeYear, days: Math.round((st.until - c.t) / 864e5), ads: adPassCircle(), later: later.id }; }, c);
      t.eq(yr, { id: 'free', pass: true, free: true, days: 365, ads: true, later: 'sleeping' }, 'a normal Familiepas for a year (no ads), then it sleeps until someone takes the pass');
      t.eq(db.get('invites/' + code + '/cid'), cid, 'its invite');
      t.eq(db.get('founders/free/test-ann'), cid, 'her free circle is used');
      const share = await modal(ann);
      t.ok(share && share.text.includes('?kring=' + code), 'the invite link is shown', share);
      await click(ann, '#ivClose');

      // Bob opens the link
      const bob = await t.phone({ db, routes, url: undefined, state: { level: 3, pid: 'test-bob', name: 'Bob' } });
      await bob.goto(new URL('?kring=' + code, bob.url()).href); await bob.waitForFunction(() => window.__mjReady === true);
      await bob.evaluate(() => window.__mjBoot); await sleep(700);
      const offer = await modal(bob);
      t.ok(offer && /Ann nodigt je uit voor Familie/.test(offer.title), 'Bob sees who invites him', offer);
      t.ok(!/kring=/.test(await bob.evaluate(() => location.search)), 'the code is taken out of the address');
      await click(bob, '#ivJoin'); await sleep(1200);
      const c2 = db.get('circles/' + cid);
      t.ok(c2.n === 2 && c2.members['test-bob'] && c2.members['test-bob'].via === code && c2.members['test-bob'].j === 3, 'Bob joined with the code', c2);
      t.ok(db.get('myCircles/test-bob/' + cid), 'in his list of circles');
      const rows = await bob.evaluate(() => document.querySelector('#rankList').innerText);
      t.ok(rows.includes('Ann') && !rows.includes('Eve'), 'Bob sees Ann, not Eve (no shared circle)', rows);
      t.ok((await bob.evaluate(() => document.querySelector('#circleBar').innerText)).includes('Familie'), 'the circle button');

      // a typed message: the terms first, then it goes to Ann's private inbox with the circle
      await bob.evaluate(() => __mj.sendHeart('test-ann', 'Ann')); await sleep(400);
      await bob.fill('#hmMessage', 'Goed gedaan Ann');
      await click(bob, '#hmNone'); await sleep(400);
      t.eq((await modal(bob) || {}).title, 'Even afspreken', 'the terms before the first typed message');
      await click(bob, '#tmOk'); await sleep(900);
      const inbox = Object.values(db.get('msgs/test-ann') || {});
      t.ok(inbox.some(m => m.from === 'test-bob' && m.c === cid && m.m0), 'message in msgs/<ann> with the circle', inbox);
      t.ok(!db.get('plays/test-msg-ann'), 'not in the public play log');
      t.ok(await bob.evaluate(() => S.termsOk > 0), 'terms remembered');

      // Bob's score reaches the circle when he plays
      await bob.evaluate(() => { S.level = 4; return __mj.pushScore(); }); await sleep(400);
      t.eq(db.get(`circles/${cid}/members/test-bob/level`), 4, 'Bob\'s level in the circle');
      t.eq(db.get(`circles/${cid}/members/test-bob/t`), c2.members['test-bob'].t, 'his join time stays');
    },
  },
  {
    name: 'circles: block, report and delete my data',
    async run(t, { FakeDB, sleep, modal, click }) {
      const now = Date.now();
      const card = (name, level, extra = {}) => ({ name, avatar: '😊', points: level * 100, level, j: level, t: now, ...extra });
      const db = new FakeDB({
        scores: scoresOf({ 'test-ann': ['Ann', 12], 'test-bob': ['Bob', 6] }),
        founders: { count: 1, of: { 'test-ann': 1 }, free: { 'test-ann': 'cfam' } },
        circles: { cfam: { name: 'Familie', owner: 'test-ann', kind: 'founder', cap: 8, n: 2, t: now,
          members: { 'test-ann': card('Ann', 12), 'test-bob': card('Bob', 6, { via: 'ABCD2345' }) } } },
        myCircles: { 'test-ann': { cfam: now }, 'test-bob': { cfam: now } },
        msgs: { 'test-ann': { m1: { k: 'msg', t: now, from: 'test-bob', name: 'Bob', c: 'cfam', m0: 'iets lelijks' } } },
        hearts: { 'test-ann': { 'test-bob': { name: 'Bob', t: now } } },
      });
      const ann = await t.phone({ db, routes, state: { level: 12, pid: 'test-ann', name: 'Ann' } });
      await ann.evaluate(() => window.__mjBoot); await sleep(600);
      // the heart and message pop up at home; she reports the message from there
      const pop = await modal(ann);
      t.ok(pop && /iets lelijks/.test(pop.text), 'the message pops up', pop);
      await click(ann, '.msg-report'); await sleep(300);
      t.ok(/Bob melden/.test((await modal(ann) || {}).title || ''), 'report a message');
      await click(ann, '[data-r="message"]'); await sleep(600);
      const reports = Object.values(db.get('reports') || {});
      t.ok(reports.length === 1 && reports[0].about === 'test-bob' && reports[0].what === 'message' && reports[0].text === 'iets lelijks' && reports[0].by === 'test-ann', 'the report with a copy', reports);
      await click(ann, '#rpBlock'); await sleep(300);
      await click(ann, '#bkYes'); await sleep(500);
      t.ok(db.get('blocks/test-ann/test-bob'), 'Bob blocked in the database');
      await ann.evaluate(() => __mj.show('ranking')); await sleep(800);
      t.ok(!(await ann.evaluate(() => !!document.querySelector('.rrow[data-pid="test-bob"] .heart-btn'))), 'no heart button for Bob');
      t.ok((await ann.evaluate(() => document.querySelector('#rankList').innerText)).includes('Bob'), 'Bob stays in the ranking');

      // Bob deletes his data
      const bob = await t.phone({ db, routes, state: { level: 6, pid: 'test-bob', name: 'Bob' } });
      await bob.evaluate(() => window.__mjBoot); await sleep(500);
      await bob.evaluate(() => { closeModal(); openSettings(); }); await sleep(300);
      await click(bob, '#mDelete'); await sleep(300);
      t.eq((await modal(bob) || {}).title, 'Al je gegevens wissen?', 'asked first');
      await click(bob, '#delYes'); await sleep(1500);
      t.ok(db.get('deletions/test-bob') > 0, 'deletion request for the nightly job');
      const c = db.get('circles/cfam');
      t.ok(c && c.n === 1 && !c.members['test-bob'] && c.gone === 'test-bob', 'Bob left the circle', c);
      for (const p of ['scores/test-bob', 'myCircles/test-bob', 'hearts/test-bob', 'blocks/test-bob', 'msgs/test-bob']) t.eq(db.get(p), null, p + ' deleted');
      const st = await bob.evaluate(() => ({ level: S.level, name: S.name || '', pid: S.pid }));
      t.ok(st.level === 1 && !st.name && st.pid !== 'test-bob', 'the phone starts over', st);
      t.eq(db.get('founders/count'), 1, 'the counter stays');
    },
  },
  {
    name: 'circles: the counter, a full circle and the legacy family circle',
    async run(t, { FakeDB, sleep, modal }) {
      const now = Date.now();
      const members = Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['test-p' + i, { name: 'P' + i, avatar: '😊', points: 1, level: 5, j: 5, t: now }]));
      const db = new FakeDB({ scores: {}, founders: { count: 241 }, circles: { cfull: { name: 'Vol', owner: 'test-p0', kind: 'extra', cap: 8, n: 8, t: now, members } },
        invites: { FULLKAAS: { cid: 'cfull', by: 'test-p0', bn: 'P0', t: now } } });
      const cas = await t.phone({ db, routes, state: { level: 4, pid: 'test-cas', name: 'Cas' } });
      await cas.evaluate(() => window.__mjBoot); await sleep(300);
      t.eq(db.get('founders/count'), 241, 'no seat before level 10 is won');
      await cas.evaluate(() => openCircles()); await sleep(300);
      t.ok(/Win level 10 voor je plek\. Nog 9 plekken/.test((await modal(cas) || {}).text || ''), 'the counter and how to get a place', await modal(cas));
      await cas.evaluate(() => offerInvite('FULLKAAS')); await sleep(600);
      t.ok(/vol/.test((await modal(cas) || {}).text || ''), 'a full circle says so', await modal(cas));
      t.eq(db.get('circles/cfull/n'), 8, 'nobody joined');
      // pure logic: the legacy family circle takes no invites; the bonus stops at 20 places
      const r = await cas.evaluate(() => ({
        legacyFull: Circles.isFull({ kind: 'legacy', n: 3 }),
        bonus: Circles.bonusWrite({ from: { kind: 'extra', cap: 20, owner: 'x', members: { me: { via: 'C' } } }, fromCid: 'cx', pid: 'me', cid: 'cn' }),
        trial: [Circles.trialDue({ kind: 'extra', members: { a: { j: 1, level: 50 } } }), Circles.trialDue({ kind: 'extra', members: { a: { j: 1, level: 20 }, b: { j: 2, level: 19 } } }), Circles.trialDue({ kind: 'extra', members: { a: { j: 80, level: 300 } } })],
      }));
      t.ok(r.legacyFull, 'the family circle is never joined with a link');
      t.ok(!('circles/cx/cap' in r.bonus) && r.bonus['circles/cx/bonus/me'] === 'cn', 'at 20 places the bonus is recorded but adds none', r.bonus);
      t.eq(r.trial, [true, false, false], 'the free week: one new player at 50, or all new players at 20; old hands do not count');
      // the first 250 get the gifts; seats go on past them, counting players for the ads at 500 (owner, 17 Dec 2026)
      const late = await cas.evaluate(() => [Circles.canTakeSeat(12, { count: 260 }), Circles.giftSeat({ of: 261 }), Circles.giftSeat({ of: 250 }),
        Circles.startOption(S, { of: 261, count: 261 }).kind, Circles.startOption(S, { of: 250, count: 261 }).kind, Circles.placesLeft({ count: 261 })]);
      t.eq(late, [true, 0, 250, 'extra', 'founder', 0], 'seat 261 counts but gets no free family; seat 250 does');
    },
  },
  {
    name: 'circles: the dashboard makes the family circle once, puts players in and out, and lists reports',
    async run(t, { serve, FakeDB, browser, WWW, sleep }) {
      const path = require('path');
      const site = await serve(path.join(__dirname, '..', 'site'), { '/play/': WWW });
      const now = Date.now();
      const scores = { pDen: { ...score('Topspeler', 300), t: now }, pOma: { ...score('OmaHanny', 160), t: now }, pNew: { ...score('Nieuw', 2), t: now } };
      const plays = { pOma: { a: { k: 'open', t: now - 9e8 } }, pDen: { a: { k: 'open', t: now - 5e8 } } };
      const db = new FakeDB({ scores, plays, reports: { r1: { by: 'pOma', about: 'pNew', what: 'name', text: 'Nieuw', cid: 'cfamily', t: now } } });
      const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      const p = await ctx.newPage();
      const answers = ['Topspeler'];
      p.on('dialog', d => d.type() === 'prompt' ? d.accept(answers.shift()) : d.accept());
      try {
        await p.goto(site.url + 'dash/?kringen=1#pDen');
        await p.waitForSelector('#circlesAdmin:not([hidden]) #caMake');
        t.ok((await p.locator('#circlesAdmin').innerText()).includes('Nieuw'), 'the report is listed');
        await p.click('#caMake'); await sleep(800);
        const c = db.get('circles/cfamily');
        t.ok(c && c.kind === 'legacy' && c.owner === 'pDen' && c.n === 3 && Object.keys(c.members).length === 3, 'family circle with today\'s players', c);
        t.eq([db.get('founders/seats/1'), db.get('founders/seats/2'), db.get('founders/seats/3'), db.get('founders/count')], ['pOma', 'pDen', 'pNew', 3], 'seats by first game');
        await p.click('[data-out="pNew"]'); await sleep(800);
        t.ok(!db.get('circles/cfamily/members/pNew') && db.get('circles/cfamily/n') === 2 && !db.get('myCircles/pNew/cfamily'), 'The owner takes a player out');
        await p.selectOption('#caAdd', 'pNew'); await p.click('#caAddGo'); await sleep(800);
        t.ok(db.get('circles/cfamily/members/pNew') && db.get('circles/cfamily/n') === 3, 'and puts him back in');
        t.eq([db.get('founders/of/pNew'), db.get('founders/count')], [3, 3], 'a player who has a seat keeps it (no second one)');
        // a tester added later without a seat gets the next one, whatever their level
        await p.click('[data-out="pNew"]'); await sleep(800);
        db.set('founders/seats/3', null); db.set('founders/of/pNew', null); db.set('founders/count', 2);
        await p.click('#caRefresh'); await sleep(800);
        await p.selectOption('#caAdd', 'pNew'); await p.click('#caAddGo'); await sleep(800);
        t.eq([db.get('founders/seats/3'), db.get('founders/of/pNew'), db.get('founders/count')], ['pNew', 3, 3], 'a late tester gets a founder seat');
        // the admin renames a family
        answers.push('  Familie   Klaassen  ');
        await p.click('[data-rename-c="cfamily"]'); await sleep(800);
        t.eq(db.get('circles/cfamily/name'), 'Familie Klaassen', 'the admin renames the family (spaces tidied)');
        t.ok((await p.locator('#circlesAdmin').innerText()).includes('Familie Klaassen'), 'the new name is shown');
        await p.click('[data-done="r1"]'); await sleep(600);
        t.eq(db.get('reports/r1/done'), true, 'a report marked as handled');
      } finally { await ctx.close(); site.close(); }
    },
  },
  {
    name: 'circles: the nightly job finishes a deletion (sent hearts and messages, circles, archive)',
    async run(t, { FakeDB }) {
      const fs = require('fs'), os = require('os'), path = require('path');
      const { processDeletions } = require('../tools/process_deletions');
      const db = new FakeDB({
        deletions: { pX: 1 },
        hearts: { pA: { pX: { name: 'X', t: 1 }, pB: { name: 'B', t: 1 } } },
        msgs: { pA: { m1: { from: 'pX', m0: 'hoi' }, m2: { from: 'pB', m0: 'ok' } } },
        plays: { 'msg-pA': { o1: { from: 'pX', m0: 'oud' } }, pX: { e: { k: 'open', t: 1 } } },
        circles: { c1: { owner: 'pX', n: 2, members: { pX: { t: 1 }, pA: { t: 2 } } }, c2: { owner: 'pX', n: 1, members: { pX: { t: 1 } } } },
        pidOf: { uX: 'pX', uA: 'pA' }, owners: { pX: { uid: 'uX' } }, scores: { pX: { name: 'X' } },
      });
      // the database over REST, as the job sees it
      const request = async (href, opts = {}) => {
        const u = new URL(href), p = u.pathname.replace(/\.json$/, ''), m = opts.method || 'GET';
        t.eq(u.searchParams.get('auth'), 'SECRET', 'admin key on every call');
        let out = null;
        if (m === 'GET') { out = db.get(p); if (u.searchParams.get('shallow') && out) out = Object.fromEntries(Object.keys(out).map(k => [k, true])); }
        else if (m === 'DELETE') db.set(p, null); else if (m === 'PUT') db.set(p, JSON.parse(opts.body));
        return { ok: true, json: async () => out };
      };
      const archive = fs.mkdtempSync(path.join(os.tmpdir(), 'arch-'));
      fs.mkdirSync(path.join(archive, 'replays', 'pX'), { recursive: true }); fs.writeFileSync(path.join(archive, 'replays', 'pX', 'a.json'), '{}');
      t.ok((await processDeletions({ base: 'https://x.firebasedatabase.app', request, archiveDir: archive, log: () => {} })).skipped, 'nothing without the key');
      await processDeletions({ base: 'https://x.firebasedatabase.app', secret: 'SECRET', apply: true, request, archiveDir: archive, log: () => {} });
      t.eq(db.get('hearts/pA'), { pB: { name: 'B', t: 1 } }, 'the heart X sent is gone, others stay');
      t.eq(Object.keys(db.get('msgs/pA')), ['m2'], 'the message X sent is gone');
      t.eq(Object.keys(db.get('plays/msg-pA') || {}), [], 'also in the old inbox');
      t.eq(db.get('circles/c1'), { owner: 'pA', n: 1, members: { pA: { t: 2 } } }, 'X left c1, which went to A');
      t.eq(db.get('circles/c2'), null, 'X\'s own empty circle closed');
      t.eq([db.get('scores/pX'), db.get('owners/pX'), db.get('pidOf/uX'), db.get('plays/pX'), db.get('deletions/pX')], [null, null, null, null, null], 'the rest and the request are gone');
      t.eq(db.get('pidOf/uA'), 'pA', 'other players untouched');
      t.ok(!fs.existsSync(path.join(archive, 'replays', 'pX')), 'archived recordings removed');
    },
  },
  {
    name: 'circles: rules.json carries the current circle rules (firebase/rules_circles.js)',
    async run(t) {
      const fs = require('fs'), path = require('path');
      const file = path.join(__dirname, '..', 'firebase', 'rules.json'), text = fs.readFileSync(file, 'utf8');
      t.ok(require('../firebase/rules_circles').mergedText(text) === text, 'run node source/firebase/rules_circles.js after changing the circle rules');
    },
  },
  {
    name: 'circles: a family read that fails (no sign-in yet, the network) keeps the family; a family that is gone leaves the list',
    async run(t, { FakeDB, sleep }) {
      const legacy = { name: 'Familie', owner: 'test-ann', kind: 'legacy', n: 2, t: 1, members: { 'test-ann': { ...score('Ann', 12), j: 1 }, 'test-eve': { ...score('Eve', 40), j: 1 } } };
      const db = new FakeDB({ scores: scoresOf({ 'test-ann': ['Ann', 12], 'test-eve': ['Eve', 40] }), circles: { cfamily: legacy }, myCircles: { 'test-ann': { cfamily: 1 } } });
      let fail = 0;
      const failing = [/circles\/cfamily\.json/, route => fail ? route.fulfill({ status: fail, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"error":"x"}' }) : route.fallback()];
      const ann = await t.phone({ db, routes: [...routes, failing], state: { level: 12, pid: 'test-ann', name: 'Ann' } });
      await ann.evaluate(() => window.__mjBoot); await sleep(300);
      const sync = () => ann.evaluate(async () => { await syncCircles(); return Object.keys(circleData.list); });
      t.eq(await sync(), ['cfamily'], 'the family is there');
      for (const status of [500, 401]) {
        fail = status;
        t.eq(await sync(), ['cfamily'], `a failed read (${status}, not signed in) keeps the family`);
        t.ok(db.get('myCircles/test-ann/cfamily'), `and its place in my list (${status})`);
      }
      fail = 0;
      db.set ? db.set('circles/cfamily', null) : delete db.data.circles.cfamily;
      t.eq(await sync(), [], 'a family that is really gone leaves');
      await sleep(300);
      t.ok(!db.get('myCircles/test-ann/cfamily'), 'and leaves my list in the database');
    },
  },
];
