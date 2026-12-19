/* A grandma's few extra family week points (family/lift.js, the owner 2026-12-19: "grandma ... just above" the others, then
   "way more subtle ... make it believable"). Plain logic first, then the game: her family card carries the extra, scores/
   (🌐 Iedereen for strangers) keeps her real points, a player without the mark never gets any. Names here are invented. */
'use strict';
const { GpLift: L, LIFT_RULES: R } = require('../www/js/features/family/lift.js');

const WK = '2026-10-05', T = '2026-10-07', LAST = '2026-09-28';

module.exports = [
  {
    name: 'lift: small, only up to just above the best other, never past its caps',
    async run(t) {
      // close behind Henk (at most 40 points): at most 40% of the win
      t.eq(L.extra({ real: 230, have: 0, step: 25, others: [255, 190] }), 10, 'close: a first win gets +10 on top of +25');
      t.eq(L.extra({ real: 230, have: 0, step: 5, others: [255] }), 2, 'close: a 5-point win +2');
      t.eq(L.extra({ real: 230, have: 0, step: 20, others: [255] }), 8, 'close: the Daily (20) +8');
      // far behind (more than 40): up to the whole win again (the owner: "extras of 50% if its necessary when the gap is big")
      t.eq(L.extra({ real: 140, have: 0, step: 25, others: [255, 190] }), 75, 'far behind: a first win of 25 gets +75');
      t.eq(L.extra({ real: 140, have: 0, step: 2, others: [255] }), 6, 'far behind: a 2-point win +6');
      // just above: margin 1 + 1 per 40 real points (140 -> 4)
      t.eq(L.extra({ real: 150, have: 0, step: 25, others: [152] }), 6, 'close behind: only up to 4 above (152 + 4 = 156)');
      t.eq(L.extra({ real: 270, have: 0, step: 25, others: [255] }), 0, 'already on top (255 + 6 = 261): nothing');
      t.eq(L.extra({ real: 400, have: 0, step: 25, others: [395] }), 1, 'margin stops at 6 (395 + 6 = 401)');
      t.eq(L.extra({ real: 400, have: 0, step: 25, others: [410] }), 10, 'gap 16: close, so 40%');
      t.eq(L.extra({ real: 100, have: 195, step: 25, others: [400] }), 5, 'the week cap: 200% of 100, 195 already given');
      t.eq(L.extra({ real: 100, have: 200, step: 25, others: [400] }), 0, 'cap reached: nothing more this week');
      t.eq(L.extra({ real: 25, have: 0, step: 25, others: [] }), 0, 'alone in the family: nothing');
      t.eq(L.extra({ real: 25, have: 0, step: 0, others: [100] }), 0, 'no week points from this win: nothing');
      t.eq(L.extra({ real: 140, have: 0, step: 25, others: [255] }, { ...R, on: false }), 0, 'switched off: nothing');
      // never more than the cap over a whole week of wins, however far behind
      let have = 0, real = 0;
      for (const step of [25, 15, 15, 5, 5, 5, 20, 25, 15, 15, 5, 2, 2, 2]) { real += step; have += L.extra({ real, have, step, others: [2000] }); }
      t.ok(have <= Math.floor(real * R.cap) && have > 0, `a week far behind: ${have} on top of ${real}, at most 200%`);
      // two grandmas behind Henk: the one with more real points ends higher
      const oma = 300 + L.extra({ real: 300, have: 0, step: 25, others: [295] }), opa = 290 + L.extra({ real: 290, have: 0, step: 25, others: [295] });
      t.ok(oma > opa && opa > 295, `both above Henk (295), the one who played more on top: ${oma} / ${opa}`);
    },
  },
  {
    name: 'lift: kept per family, per day, and handed to the new week',
    async run(t) {
      const wk = { id: WK };
      L.add(wk, 'c1', 10, T); L.add(wk, 'c1', 6, T); L.add(wk, 'c2', 4, T);
      t.eq([L.of(wk, 'c1'), L.ofDay(wk, 'c1', T), L.of(wk, 'c2'), L.of(wk, 'c3')], [16, 16, 4, 0], 'each family its own');
      L.add(wk, 'c1', 2, '2026-10-08');
      t.eq([L.of(wk, 'c1'), L.ofDay(wk, 'c1', '2026-10-08'), L.ofDay(wk, 'c1', T)], [18, 2, 0], 'a new day starts its own count');
      t.eq(L.totals(wk), { c1: 18, c2: 4 }, 'the totals for last week');
      t.eq(L.totals({ id: WK }), null, 'nothing given: nothing kept');
      t.eq(L.ofLast({ id: LAST, pts: 90, lift: { c1: 18 } }, 'c1'), 18, 'last week, per family');
    },
  },
  {
    name: 'lift: in the game only a grandma\'s family card goes up, her scores/ line stays real',
    async run(t, { FakeDB, sleep, startLevel }) {
      const card = (name, wkPts, more = {}) => ({ name, avatar: '🙂', frame: 'none', points: 100, level: 20, wk: WK, wkPts, wkV: 2, j: 1, t: 1, ...more });
      const make = (pid, me) => new FakeDB({
        scores: { [pid]: { ...me, t: 1, world: true }, henk: { ...card('Henk', 255), world: true } },
        circles: { c1: { name: 'Familie Test', owner: 'henk', kind: 'founder', cap: 8, n: 3, t: Date.parse('2026-10-01'), members: { henk: card('Henk', 255), lisa: card('Lisa', 190), [pid]: me } } },
        myCircles: { [pid]: { c1: 1 } }, founders: { count: 10, of: { [pid]: 5, henk: 4 }, free: { henk: 'c1' } } });
      const winOne = async (p) => {
        await p.waitForFunction(() => typeof circleData !== 'undefined' && circleData.at > 0, null, { timeout: 8000 });
        await startLevel(p, 30);
        await p.waitForFunction(() => __mj.G && __mj.G.key && !document.querySelector('#buildMsg'), null, { timeout: 30000 });
        await p.evaluate(() => win());
        await p.waitForSelector('#wNext', { timeout: 8000 });
        await p.waitForFunction(() => __mj.S.wk.pts === 165, null, { timeout: 4000 }).catch(() => {});
        await sleep(1500);
      };
      const init = () => { window.__familyLaunch = true; };
      const wk = { id: WK, v: 2, pts: 140, day: T, dayWins: 0, dayPts: 0, cups: [] };

      // Oma (the mark): +25 real, +10 on her family card only
      const omaCard = card('Oma Test', 140, { gp: 'oma' });
      const db = make('test-oma1', omaCard);
      const p = await t.phone({ db, init, state: { pid: 'test-oma1', name: 'Oma Test', level: 30, oma70: true, gp: 'oma', circleCur: 'c1', wk } });
      await winOne(p);
      const c = db.get('circles/c1/members/test-oma1') || {}, s = db.get('scores/test-oma1') || {};
      t.eq(c.wkPts, 240, 'far behind Henk: her family card 140 + 25 + 75', c);
      t.eq(s.wkPts, 165, 'scores/ (strangers, Iedereen): her real 140 + 25', s);
      t.eq(String(c.dPts || '').split(':')[1], '100', 'her "+N vandaag" in the family counts it too');
      t.eq(String(s.dPts || '').split(':')[1], '25', 'scores/ shows the real day');
      t.ok(await p.evaluate(() => /\+100 pt/.test(document.querySelector('.win-payout')?.textContent || '')), 'her own win screen says +100 pt, like her family sees');
      t.eq(await p.evaluate(() => [__mj.S.wk.pts, famWeekPts('c1'), ranking(undefined, 'week').find(e => e.me).points, ranking(undefined, 'week', 'world').find(e => e.me).points]), [165, 240, 240, 165], 'her own phone: the family list shows 240, Iedereen 165');
      // a new week hands it to last week's card
      const prev = await p.evaluate(() => { const st = JSON.parse(JSON.stringify(__mj.S)); WeekEconomy.ensureWeek(st, new Date(2026, 9, 12, 10)); return st.prevWk; });
      t.eq(prev, { id: WK, pts: 165, v: 2, lift: { c1: 75 } }, 'the new week keeps last week\'s extra per family');
      await p.evaluate(p => { __mj.S.prevWk = p; pushScore(); }, prev);
      await p.waitForFunction(() => true); await sleep(1200);
      t.eq(db.get('circles/c1/members/test-oma1/prevWkPts'), 240, 'last week on her family card: with the extra');
      t.eq(db.get('scores/test-oma1/prevWkPts'), 165, 'last week in scores/: real');
      await p.ctx.close();

      // grandma herself (GRANDMA.pids) has no mark (never asked the 70+ question) and still gets it
      const db3 = make('pmuy4wmdp17hbws', card('OmaHanny', 140));
      const g = await t.phone({ db: db3, init, state: { pid: 'pmuy4wmdp17hbws', name: 'OmaHanny', level: 30, circleCur: 'c1', wk } });
      await winOne(g);
      t.eq(db3.get('circles/c1/members/pmuy4wmdp17hbws/wkPts'), 240, 'grandma without a mark: her family card 240 too');
      await g.ctx.close();

      // the same win without the mark: nothing on top anywhere (regression: only grandmas)
      const db2 = make('test-kid1', card('Tim', 140));
      const q = await t.phone({ db: db2, init, state: { pid: 'test-kid1', name: 'Tim', level: 30, oma70: false, circleCur: 'c1', wk } });
      await winOne(q);
      t.eq(db2.get('circles/c1/members/test-kid1/wkPts'), 165, 'no mark: the family card has the real 165');
      t.eq(await q.evaluate(() => __mj.S.wk.lift), undefined, 'and nothing is kept');
      await q.ctx.close();
    },
  },
  {
    name: 'lift: 🌐 Iedereen shows a family member with the points the family sees, strangers with scores/',
    async run(t, { FakeDB, sleep }) {
      const line = (name, wkPts, more = {}) => ({ name, avatar: '🙂', frame: 'none', points: 100, level: 20, wk: WK, wkPts, wkV: 2, t: 1, world: true, ...more });
      const me = { ...line('Daan', 160), j: 1 };
      const db = new FakeDB({
        scores: { 'test-daan': me, oma: line('Oma', 165, { gp: 'oma' }), bram: line('Bram', 170) },
        circles: { c1: { name: 'Familie Test', owner: 'test-daan', kind: 'founder', cap: 8, n: 2, t: Date.parse('2026-10-01'), members: { 'test-daan': me, oma: { ...line('Oma', 175, { gp: 'oma' }), j: 1 } } } },
        myCircles: { 'test-daan': { c1: 1 } }, founders: { count: 10, of: { 'test-daan': 5 }, free: { 'test-daan': 'c1' } } });
      const p = await t.phone({ db, init: () => { window.__familyLaunch = true; }, state: { pid: 'test-daan', name: 'Daan', level: 30, circleCur: 'c1', world: true, wk: { id: WK, v: 2, pts: 160, day: T, dayWins: 0, dayPts: 0, cups: [] } } });
      await p.waitForFunction(() => typeof circleData !== 'undefined' && circleData.at > 0, null, { timeout: 8000 });
      await p.evaluate(async () => { await fetchCircleRanking(); await fetchWorld(true); });
      await sleep(300);
      const pts = await p.evaluate(() => Object.fromEntries(ranking(undefined, 'week', 'world').map(e => [e.name, e.points])));
      t.eq([pts.Oma, pts.Bram, pts.Daan], [175, 170, 160], 'Oma as the family sees her, a stranger as is');
      await p.ctx.close();
    },
  },
];
