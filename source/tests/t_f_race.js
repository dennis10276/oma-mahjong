/* 2.02 part F: the ranking race as plain logic (family/race.js, RaceCalc). The nearest goal, the honest "one win is
   enough" line, the zoomed track with at most 5 figures, today's points in the score line, the Stijger, and the
   family news worked out from two snapshots. Names here are invented. */
'use strict';
const { RaceCalc: R, RACE_RULES } = require('../www/js/features/family/race.js');

const T = '2026-10-07';                 // a Wednesday (the tests' day)
const WK = '2026-10-05', LAST = '2026-09-28', BEFORE = '2026-09-21';
const STEPS = { steps: [25, 15, 15, 5, 5, 5], minStep: 2 };
const TIERS = [{ id: 'bronze', pt: 100, ico: '🥉' }, { id: 'silver', pt: 250, ico: '🥈' }, { id: 'gold', pt: 500, ico: '🥇' }, { id: 'diamond', pt: 800, ico: '💎' }];
const CUPS = { tiers: TIERS, repeatStep: 200 };
const p = (id, points, more = {}) => ({ id, name: id, points, ...more });

module.exports = [
  {
    name: 'race F: weeks and days (prevWeek, the day code in the score line)',
    async run(t) {
      t.eq(R.prevWeek(WK), LAST, 'the week before');
      t.eq(R.prevWeek('2026-03-02'), '2026-02-23', 'over a month end');
      t.eq(R.dayCode(T, 40), '2026-10-07:40', 'today and the week points of today');
      t.eq(R.dayPts('2026-10-07:40', T), { today: true, n: 40 }, 'a line from today');
      t.eq(R.dayPts('2026-10-06:55', T), { today: false, n: 0 }, 'a line from yesterday: nothing today');
      t.eq(R.dayPts(undefined, T), null, 'an old line without dPts: unknown');
      t.eq(R.dayPts('rubbish', T), null, 'nonsense: unknown');
      t.eq(R.dayPts(40, T), null, 'a bare number (no day): unknown');
      t.ok(R.dayCode(T, 100000).length <= 16, 'fits the rule (16 characters)');
    },
  },
  {
    name: 'race F: the points the next wins really give today',
    async run(t) {
      t.eq(R.winSteps({ day: T, dayWins: 0 }, T, STEPS), [25, 15, 15], 'first win of the day 25');
      t.eq(R.winSteps({ day: T, dayWins: 1 }, T, STEPS), [15, 15, 5], 'after one win: 15');
      t.eq(R.winSteps({ day: '2026-10-06', dayWins: 4 }, T, STEPS), [25, 15, 15], 'yesterday\'s wins do not count today');
      t.eq(R.winSteps({ day: T, dayWins: 6 }, T, STEPS), [2, 2, 2], 'past the steps: the small step');
    },
  },
  {
    name: 'race F: "one win is enough" only when it is true today; nothing past three wins',
    async run(t) {
      t.eq(R.enough(15, [15, 15, 5], 0), { k: 'one', n: 15 }, 'exactly one win (a tie puts you above)');
      t.eq(R.enough(16, [15, 15, 5], 0), { k: 'two' }, '16 with a 15 win: two wins');
      t.eq(R.enough(16, [15, 15, 5], 20), { k: 'daily', n: 20 }, 'the daily puzzle (20) is enough where one win is not');
      t.eq(R.enough(10, [15, 15, 5], 20), { k: 'one', n: 15 }, 'one win is named first when it is enough');
      t.eq(R.enough(35, [15, 15, 5], 0), { k: 'three' }, 'three wins');
      t.eq(R.enough(36, [15, 15, 5], 20), null, 'more than three wins: say nothing');
      t.eq(R.enough(0, [15, 15, 5], 20), null, 'no gap: nothing');
    },
  },
  {
    name: 'race F: the goal is the nearest of the person above, the next cup, the record, the shadow; when first, the lead',
    async run(t) {
      const base = { me: p('me', 125), cupNeed: 125, recordNeed: null };
      t.eq(R.goal({ ...base, above: p('Marjan', 140), below: p('Riet', 95) }), { k: 'person', need: 15, who: 'Marjan' }, 'the person above');
      t.eq(R.goal({ ...base, above: p('Marjan', 300), below: null, cupNeed: 25 }), { k: 'cup', need: 25 }, 'the cup when nearer');
      t.eq(R.goal({ ...base, above: p('Marjan', 300), recordNeed: 10, cupNeed: 25 }), { k: 'record', need: 10 }, 'the record when nearest');
      t.eq(R.goal({ ...base, above: p('Marjan', 135), recordNeed: 10, cupNeed: 10 }), { k: 'person', need: 10, who: 'Marjan' }, 'a tie: the person first');
      t.eq(R.goal({ ...base, above: null, below: null, ghost: { points: 150 }, cupNeed: 125 }), { k: 'ghost', need: 25 }, 'alone: last week\'s shadow');
      const lead = R.goal({ ...base, above: null, below: p('Marjan', 110), cupNeed: 125, recordNeed: 50 });
      t.eq(lead, { k: 'record', need: 50, lead: { who: 'Marjan', by: 15 } }, 'first: the lead over the next one, the goal is a cup or the record');
      t.eq(R.goal({ ...base, me: p('me', 0), above: null, below: p('Marjan', 0) }), { k: 'cup', need: 125 }, 'level with the one below: no lead line');
    },
  },
  {
    name: 'race F: the track zooms to the first cup above me and the person above',
    async run(t) {
      t.eq(R.cupScale(125, CUPS), 250, '125: up to Zilver');
      t.eq(R.cupScale(99, CUPS), 100, '99: up to Brons');
      t.eq(R.cupScale(250, CUPS), 500, 'on Zilver exactly: up to Goud');
      t.eq(R.cupScale(900, CUPS), 1000, 'past Diamant: the next extra cup');
      const cups = R.cupsOn(250, CUPS, 125);
      t.eq(cups.map(c => [c.id, c.pct, c.got]), [['bronze', 40, true], ['silver', 100, false]], 'Brons passed in colour, Zilver grey');
      t.eq(R.cupsOn(1000, CUPS, 900).map(c => c.id), ['bronze', 'silver', 'gold', 'diamond', 'post_1'], 'the extra cup after Diamant');
    },
  },
  {
    name: 'race F: at most 5 figures (me, two above, two below); near ones stand high, nobody covers anybody',
    async run(t) {
      const list = [p('a', 240), p('b', 200), p('c', 175), p('me', 150, { me: true }), p('d', 120), p('e', 60), p('f', 10)];
      const f = R.figures(list, 3, 250);
      t.eq(f.map(x => list[x.i].id), ['b', 'c', 'me', 'd', 'e'], 'two above, me, two below');
      t.eq(f.length, RACE_RULES.figures, 'five at most');
      t.eq(f.find(x => list[x.i].me).pct, 60, 'at their points');
      t.ok(f.every(x => x.lane === 0), 'with room everyone stands low');
      const near = [p('a', 200), p('c', 155), p('me', 150, { me: true }), p('d', 148), p('e', 60)];
      const g = R.figures(near, 2, 250), lane = Object.fromEntries(g.map(x => [near[x.i].id, x.lane]));
      t.eq(lane, { a: 0, c: 1, me: 0, e: 0 }, 'the one above stands high beside me; d (2 points below) has no free spot');
      const crowd = R.figures([p('a', 104), p('b', 103), p('me', 102, { me: true }), p('c', 101), p('d', 100)], 2, 250);
      t.eq(crowd.map(x => [x.i, x.lane]), [[1, 1], [2, 0]], 'five on one spot: me and the one above, nobody covered');
      t.ok(R.figures([p('me', 100, { me: true }), p('x', 9000)], 0, 250).every(x => x.pct >= 0 && x.pct <= 100), 'nobody leaves the track');
      t.eq(R.figures([p('me', 0, { me: true })], 0, 100).length, 1, 'alone: one figure');
    },
  },
  {
    name: 'race F: the Stijger (largest gain over their own last week; last week played, 30 points, from Thursday; ties share)',
    async run(t) {
      const rows = [{ id: 'a', pts: 95, base: 40 }, { id: 'b', pts: 140, base: 180 }, { id: 'c', pts: 60, base: 0 }, { id: 'me', pts: 125, base: 110 }];
      t.eq(R.riser(rows), ['a'], '+55 wins; a drop or no last week never');
      t.eq(R.riser([{ id: 'a', pts: 29, base: 1 }, { id: 'b', pts: 40, base: 35 }]), ['b'], 'under 30 points this week: not yet');
      t.eq(R.riser([{ id: 'a', pts: 80, base: 40 }, { id: 'b', pts: 90, base: 50 }]), ['a', 'b'], 'a tie: both');
      t.eq(R.riser([{ id: 'a', pts: 80, base: 90 }]), [], 'nobody gained: nobody');
      t.eq([1, 2, 3, 4, 5, 6, 0].map(d => R.riserDay(d)), [false, false, false, true, true, true, true], 'shown Thursday to Sunday');
    },
  },
  {
    name: 'race F: the family news from two snapshots (daily, level, cup, passing, Stijger); never me, never bad news',
    async run(t) {
      const line = (id, level, wkPts, daily = '') => ({ id, name: id, level, wk: WK, wkPts, wkV: 2, daily });
      const before = [line('Riet', 9, 75), line('Marjan', 14, 90), line('Tom', 13, 95), line('me', 12, 50)];
      const prev = R.snap(before, WK, ['Tom']);
      const now = [line('Riet', 9, 95, T), line('Marjan', 15, 110), line('Tom', 13, 60), line('me', 13, 300, T)];
      const items = R.news(prev, now, { today: T, week: WK, me: 'me', riser: ['Tom', 'Riet'], tiers: TIERS });
      const keys = items.map(i => `${i.k}:${i.id}${i.lv ? ':' + i.lv : ''}${i.c ? ':' + i.c : ''}${i.m ? ':' + i.m : ''}`).sort();
      t.eq(keys, ['cup:Marjan:bronze', 'daily:Riet', 'level:Marjan:15', 'pass:Marjan:Tom', 'pass:Riet:Tom', 'riser:Riet'].sort(), 'what happened, nothing about me');
      t.ok(!items.some(i => i.id === 'Tom'), 'Tom fell back: not news');
      t.eq(R.news(null, now, { today: T, week: WK, me: 'me', riser: [], tiers: TIERS }).map(i => i.k + ':' + i.id), ['daily:Riet'], 'a first look: only today\'s daily puzzles');
      const nextWeek = R.news(R.snap(before, LAST, []), now, { today: T, week: WK, me: 'me', riser: [], tiers: TIERS });
      t.ok(!nextWeek.some(i => i.k === 'pass' || i.k === 'cup'), 'a snapshot of last week: no passing or cups');
      t.eq(R.news(R.snap(now, WK, []), now, { today: T, week: WK, me: 'me', riser: [], tiers: TIERS }).filter(i => i.k !== 'daily'), [], 'nothing changed: nothing new');
      // kept for today, newest first, no doubles
      const kept = R.keepNews([{ d: '2026-10-06', k: 'daily', id: 'x', t: 1 }, { d: T, k: 'level', id: 'y', lv: 3, t: 2 }], [{ k: 'level', id: 'y', lv: 3, t: 5 }, { k: 'daily', id: 'z', t: 6 }], T);
      t.eq(kept.map(i => i.k + ':' + i.id), ['daily:z', 'level:y'], 'yesterday dropped, a double once, newest first');
      t.ok(R.keepNews([], Array.from({ length: 30 }, (_, i) => ({ k: 'level', id: 'p' + i, lv: 2, t: i })), T).length <= 10, 'at most 10 kept');
    },
  },
  {
    name: 'race F: the week history per player (for the Stijger on Monday) keeps three weeks',
    async run(t) {
      let h = R.remember({}, [{ id: 'a', wk: BEFORE, wkV: 2, wkPts: 40, prevWk: '2026-09-14', prevWkPts: 10 }]);
      h = R.remember(h, [{ id: 'a', wk: LAST, wkV: 2, wkPts: 95, prevWk: BEFORE, prevWkPts: 40 }]);
      h = R.remember(h, [{ id: 'a', wk: WK, wkV: 2, wkPts: 5, prevWk: LAST, prevWkPts: 95 }]);
      t.eq(h.a, { [WK]: 5, [LAST]: 95, [BEFORE]: 40 }, 'three newest weeks');
      t.eq(R.remember({}, [{ id: 'a', wk: WK, wkV: 1, wkPts: 50 }]).a || {}, {}, 'a week of the old system (wkV 1) does not count');
    },
  },
];
