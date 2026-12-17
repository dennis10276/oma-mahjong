/* 2.02 part C: the daily-puzzle streak as plain logic (rewards/streak.js, StreakCalc). A day counts when its puzzle was
   won that day or within 2 days after it; days won before 2.02 (no dailyAt) count; today not played yet and a day that
   can still be caught up do not break it. Milestones pay once per run; the gift follows the streak day. */
'use strict';
const { StreakCalc: C, STREAK_RULES } = require('../www/js/features/rewards/streak.js');

const T = '2026-10-07';
const back = n => C.addDays(T, -n);
// daily: days won ({ day: stars }); at: { day: day played }
const st = (days, at = {}) => C.state(Object.fromEntries(days.map(d => [d, 3])), at, T);
const GIFT = { base: 5, byDay: [5, 5, 6, 6, 8, 8, 12], after: 8, weekly: 12 };

module.exports = [
  {
    name: 'streak C: on-time days, today still open, a gap breaks it',
    async run(t) {
      t.eq(st([T, back(1), back(2)]).n, 3, 'three days in a row');
      t.eq(st([back(1), back(2)]).n, 2, 'today not played yet does not break it');
      t.eq(st([back(1), back(2)]).todayDone, false, 'today is still open');
      t.eq(st([T, back(1), back(4), back(5)]).n, 2, 'a day missed for good (3 days ago) ends the older run');
      t.eq(st([]).n, 0, 'nothing played');
    },
  },
  {
    name: 'streak C: a missed day can be caught up within 2 days, later it does not count',
    async run(t) {
      const open = st([T, back(2), back(3)]);
      t.eq([open.n, open.open], [3, [back(1)]], 'yesterday open: the streak does not drop, yesterday can be caught up');
      const open2 = st([T, back(3), back(4)]);
      t.eq([open2.n, open2.open], [3, [back(1), back(2)]], 'two open days');
      t.eq(st([T, back(1), back(2), back(3)], { [back(1)]: T }).n, 4, 'yesterday caught up today counts');
      t.eq(st([T, back(1), back(2), back(3)], { [back(2)]: T }).n, 4, 'the day before yesterday caught up today counts');
      // a day played 3 days late is just a calendar play: it breaks the run there
      t.eq(st([T, back(1), back(2), back(3), back(4)], { [back(3)]: T }).n, 3, 'a calendar play 3 days late does not count');
      t.eq(st([back(1), back(5), back(6)], { [back(5)]: back(1) }).n, 1, 'old calendar plays never count');
      t.eq(st([back(1), back(2)], {}).n, 2, 'days from before 2.02 (no dailyAt) count as on time');
      t.eq(st([]).open, [], 'no streak: nothing to catch up');
    },
  },
  {
    name: 'streak C: milestones pay once per run, again in a new run; an updated save pays no old ones',
    async run(t) {
      const ms = STREAK_RULES.milestones;
      t.eq(ms.map(m => [m.n, m.coins]), [[3, 10], [7, 25], [14, 40], [30, 75], [60, 100], [100, 150]], 'the milestones');
      t.eq(ms.filter(m => m.title).map(m => m.n), [7, 30, 100], 'titles at 7, 30 and 100');
      const run = (n, start) => ({ n, start, open: [], todayDone: true });
      let m = C.milestones(run(3, back(2)), 0, null);
      t.eq([m.due.map(x => x.n), m.paid, m.run], [[3], 3, back(2)], 'day 3 pays 10');
      m = C.milestones(run(3, back(2)), m.paid, m.run);
      t.eq(m.due, [], 'not twice');
      m = C.milestones(run(4, back(3)), 3, back(2));
      t.eq([m.due, m.paid, m.run], [[], 3, back(3)], 'caught up backwards: same run');
      m = C.milestones(run(8, back(7)), 3, back(3));
      t.eq(m.due.map(x => x.n), [7], 'a jump over 7 pays 7');
      m = C.milestones(run(3, back(2)), 7, back(20));
      t.eq([m.due.map(x => x.n), m.paid], [[3], 3], 'a new run (later start) pays from 3 again');
      m = C.milestones(run(20, back(19)), undefined, undefined);
      t.eq([m.due, m.paid], [[], 14], 'an older save: nothing below today paid out');
      m = C.milestones(run(14, back(13)), undefined, undefined);
      t.eq(m.due.map(x => x.n), [14], 'an older save reaching 14 today: 14 pays');
    },
  },
  {
    name: 'streak C: the daily gift by streak day, never below 5',
    async run(t) {
      t.eq([1, 2, 3, 4, 5, 6, 7].map(d => C.giftFor(d, GIFT)), [5, 5, 6, 6, 8, 8, 12], 'day 1 to 7');
      t.eq([8, 13, 14, 15, 21, 22].map(d => C.giftFor(d, GIFT)), [8, 8, 12, 8, 12, 8], 'after day 7: 8, every 7th day 12');
      t.eq(C.giftFor(0, GIFT), 5, 'no streak: 5');
      t.eq(C.giftDay(st([back(1), back(2), back(3)])), 4, 'played 3 days, today not yet: today is day 4');
      t.eq(C.giftDay(st([T, back(1)])), 2, 'today played: day 2');
      t.eq(C.giftDay(st([])), 1, 'no streak: day 1');
    },
  },
];
