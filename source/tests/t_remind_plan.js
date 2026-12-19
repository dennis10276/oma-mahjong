/* Reminders (2.02 part E, features/remind/remind.js): the planner on its own, in Node. Remind.plan(state, now) gives the
   list of notifications the Android app schedules: at most one a day, between 21:00 and 9:00 only for night owls, at the player's
   usual hour, 3 daily ones on days the daily puzzle is not done, then 3 weekly ones, then nothing until the player
   opens the game again. The family week one only when switched on, on Sunday 18:00, never when the gap is out of reach. */
'use strict';
const Remind = require('../www/js/features/remind/remind.js');

const at = (d, h = 15, m = 0) => new Date(2026, 9, d, h, m).getTime();   // October 2026, local time; 7 Oct is a Wednesday
const day = ms => { const d = new Date(ms); return `${d.getMonth() + 1}-${d.getDate()}`; };
const hour = ms => new Date(ms).getHours();
const ON = { asked: true, on: true, daily: true, week: false, hour: null };
const base = (extra = {}) => ({ remind: { ...ON }, lang: 'nl', done: {}, streak: 0, fam: null, ...extra });
const wk = Remind.weekId(new Date(at(7)));   // the week of Wednesday 7 October (Monday 5 October)

module.exports = [
  {
    name: 'remind plan: nothing when switched off or never asked',
    async run(t) {
      t.eq(Remind.plan(base({ remind: { ...ON, on: false } }), at(7)), [], 'off: nothing');
      t.eq(Remind.plan(base({ remind: undefined }), at(7)), [], 'never asked: nothing');
      t.eq(Remind.plan(base({ remind: { ...ON, daily: false, week: false } }), at(7)), [], 'both switches off: nothing');
    },
  },
  {
    name: 'remind plan: 3 daily, then 3 weekly at the usual hour, then silence',
    async run(t) {
      const p = Remind.plan(base(), at(7, 15));
      t.eq(p.map(x => x.kind), ['daily', 'daily', 'daily', 'weekly', 'weekly', 'weekly'], 'the 3 + 3 chain');
      t.eq(p.map(x => day(x.at)), ['10-8', '10-9', '10-10', '10-17', '10-24', '10-31'], 'tomorrow on, then one a week');
      t.ok(p.every(x => hour(x.at) === 10 && new Date(x.at).getMinutes() === 0), 'at the default hour 10:00', p.map(x => hour(x.at)));
      t.eq(p.map(x => x.id), [1, 2, 3, 4, 5, 6], 'ids 1..6 in time order');
      t.eq([p[0].title, p[0].text], ['Dagpuzzel 🌻', 'Er staat een nieuwe klaar.'], 'plain daily words: the title and one short line (a folded reminder is one row)');
      t.eq([p[3].title, p[3].text], ['Dagpuzzels 🌻', 'Er staan 7 nieuwe klaar.'], 'weekly words');
      t.ok(p.every(x => x.open === 'daily' && x.title), 'a daily reminder opens the daily screen and has a title');
      t.ok(p.every(x => x.go === 'Nu spelen'), 'the button under a daily reminder says what the tap does', p.map(x => x.go));
      t.eq(Remind.plan(base({ lang: 'en' }), at(7, 15))[0].go, 'Play now', 'in the language of the game');
      t.ok(p.every(x => !/kwijt|mis|laatste kans/i.test(x.text)), 'no pressure words');
    },
  },
  {
    name: 'remind plan: today only while it is still well before the hour and the puzzle is not done',
    async run(t) {
      t.eq(day(Remind.plan(base(), at(7, 7))[0].at), '10-7', '07:00 -> today at 10:00');
      t.eq(day(Remind.plan(base(), at(7, 8, 30))[0].at), '10-8', '08:30 -> not 1.5 hours later: tomorrow');
      t.eq(day(Remind.plan(base({ done: { '2026-10-07': 2 } }), at(7, 7))[0].at), '10-8', 'done today -> tomorrow');
      t.eq(Remind.plan(base({ done: { '2026-10-07': 2 } }), at(7, 7)).length, 6, 'still the full chain');
    },
  },
  {
    name: 'remind plan: before any play time is known, the usual hour from the last ten opens, clamped to 9-20',
    async run(t) {
      const h = opens => Remind.usualHour({ ...ON, opens });
      t.eq(h(undefined), 10, 'no opens yet: 10');
      t.eq(h([19, 19, 19, 8, 8]), 19, 'most common');
      t.eq(h([22, 22, 23]), 20, 'late player: 20, never later');
      t.eq(h([6, 6, 7]), 9, 'early player: 9, never earlier');
      t.eq(h([11, 14]), 14, 'a tie: the most recent');
      t.eq(Remind.usualHour({ ...ON, opens: [19, 19], hour: 12 }), 19, 'a saved hour of her own no longer counts (owner 2026-12-19)');
      let r = { ...ON };
      for (let i = 0; i < 14; i++) r = Remind.noteOpen(r, at(7, i < 4 ? 9 : 18));
      t.eq(r.opens.length, 10, 'the ring keeps ten');
      t.eq(Remind.usualHour(r), 18, 'the old hours dropped out');
      const p = Remind.plan(base({ remind: r }), at(7, 12));
      t.ok(p.every(x => hour(x.at) === 18), 'planned at 18:00', p.map(x => hour(x.at)));
    },
  },
  {
    // owner, 2026-12-19: "The seintjes should be pushed more on their normal play time not when they decide"
    name: 'remind plan: the time she really starts playing, learned from the first game of each day',
    async run(t) {
      const min = plays => Remind.usualMin({ ...ON, plays });
      const days = ms => ms.map((m, i) => [`2026-10-${String(i + 1).padStart(2, '0')}`, m]);
      const hm = (h, m = 0) => h * 60 + m;
      t.eq(min(undefined), 600, 'nothing known: 10:00');
      t.eq(Remind.usualMin({ ...ON, opens: [19, 19] }), hm(19), 'no play times yet: the old hour of the opens');
      t.eq(min(days([hm(19, 40), hm(19, 10), hm(19, 25)])), hm(19, 15), 'the middle game of the busy spot, down to the quarter (19:25 -> 19:15)');
      t.eq(min(days([hm(9, 30), hm(19, 40), hm(19, 10), hm(19, 25), hm(10)])), hm(19, 15), 'the busiest spot wins over a morning or two');
      t.eq(min(days([hm(9, 30), hm(19, 40), hm(10), hm(19, 10)])), hm(19, 0), 'a tie: the most recent spot');
      t.eq(min(days([hm(22, 30), hm(23)])), hm(20, 45), 'a late game now and then: 20:45 (the night stays quiet)');
      t.eq(min(days([hm(6, 10), hm(7)])), hm(9), 'an early game now and then: 9:00');
      // owner, 2026-12-19: "When someone playts a lot in this time it should remind them still"
      t.eq(min(days([hm(22, 40), hm(22, 20), hm(22, 30)])), hm(22, 30), 'a night owl who starts at 22:30 most days: 22:30');
      t.eq(min(days([hm(6, 40), hm(6, 50), hm(6, 35)])), hm(6, 30), 'an early bird at 6:40 most days: 6:30');
      t.eq(Remind.usualUp({ ...ON, plays: days([hm(22, 40), hm(22, 20), hm(12)]) }), 1 << 22, 'her hours: 22 (twice), not 12 (once)');
      t.eq(min(days([null, null])), Remind.usualHour({ ...ON }) * 60, 'days that came from a reminder tap teach nothing');
      t.eq(Remind.usualMin({ ...ON, plays: days([hm(19, 30)]), hour: 12 }), hm(19, 30), 'no hour of her own (Eerder/Later is gone)');
      t.eq(Remind.usualMin({ ...ON, opens: [10, 10, 10], plays: days([hm(19, 30)]) }), hm(19, 30), 'one real game beats the opens');
      // notePlay: the first game of a play day sets its time; every game marks its hour; not right after a tap on a
      // reminder; the last 14 play days; a play day runs 4:00-4:00
      let r = { ...ON };
      r = Remind.notePlay(r, at(7, 19, 35));
      t.ok(Remind.notePlay(r, at(7, 19, 50)) === r, 'a second game in the same hour changes nothing');
      t.eq(r.plays, [['2026-10-07', hm(19, 35), 1 << 19]], 'the first game of 7 October at 19:35');
      r = Remind.notePlay(r, at(7, 22, 50));
      t.eq(r.plays, [['2026-10-07', hm(19, 35), (1 << 19) | (1 << 22)]], 'a later game: its hour marked, the time stays');
      r = Remind.notePlay(r, at(8, 0, 40));
      t.eq(r.plays, [['2026-10-07', hm(19, 35), (1 << 19) | (1 << 22) | 1]], 'after midnight: still the evening of the 7th');
      r = Remind.notePlay(r, at(8, 10, 5), at(8, 10, 0));
      t.eq(r.plays[1], ['2026-10-08', null, 1 << 10], 'five minutes after a tap on a reminder: no time');
      r = Remind.notePlay(r, at(9, 19, 0), at(9, 10, 0));
      t.eq(r.plays[2], ['2026-10-09', hm(19), 1 << 19], 'hours after a tap: it counts');
      for (let d = 10; d <= 30; d++) r = Remind.notePlay(r, at(d, 18, 50));
      t.eq(r.plays.length, 14, 'keeps the last 14 play days');
      t.eq(Remind.usualMin(r), hm(18, 45), '18:50 every day -> 18:45');
      const p = Remind.plan(base({ remind: r }), at(31, 12));
      t.ok(p.every(x => hour(x.at) === 18 && new Date(x.at).getMinutes() === 45), 'planned at 18:45', p.map(x => new Date(x.at).toTimeString().slice(0, 5)));
      t.eq(day(p[0].at), '10-31', 'today still, more than two hours ahead');
    },
  },
  {
    name: 'remind plan: never between 21:00 and 9:00 for who does not play then, never two on one day (many cases)',
    async run(t) {
      let bad = [];
      for (let d = 1; d <= 28; d++) for (let h = 0; h < 24; h += 3) for (const opens of [[0, 0], [23], [12], [9, 20], undefined]) {
        for (const fam of [null, { wk: Remind.weekId(new Date(at(d, h))), lead: false, gap: 20, name: 'Henk' }]) {
          const p = Remind.plan(base({ remind: { ...ON, week: true, opens }, fam, done: d % 2 ? { [`2026-10-${String(d).padStart(2, '0')}`]: 1 } : {} }), at(d, h));
          const days = p.map(x => day(x.at));
          if (p.some(x => hour(x.at) < 9 || hour(x.at) >= 21)) bad.push(['quiet', d, h, p.map(x => hour(x.at))]);
          if (new Set(days).size !== days.length) bad.push(['twice', d, h, days]);
          if (p.length > 6) bad.push(['many', d, h, p.length]);
          if (p.some(x => x.at <= at(d, h))) bad.push(['past', d, h]);
        }
      }
      t.eq(bad.slice(0, 3), [], 'every plan keeps the limits');
      // a night owl (games at 22-23 on most days) gets hers at her own time, also in the night
      let owl = { ...ON };
      for (let d = 1; d <= 6; d++) { owl = Remind.notePlay(owl, at(d, 22, 20)); owl = Remind.notePlay(owl, at(d, 23, 30)); }
      const p = Remind.plan(base({ remind: owl }), at(7, 12));
      t.ok(p.length && p.every(x => hour(x.at) === 22 && new Date(x.at).getMinutes() === 15), 'planned at 22:15', p.map(x => new Date(x.at).toTimeString().slice(0, 5)));
    },
  },
  {
    name: 'remind plan: the streak is mentioned only when it is still alive on that day',
    async run(t) {
      let p = Remind.plan(base({ streak: 4 }), at(7, 7));   // not done today, 4 days up to yesterday
      t.eq(p[0].text, 'Verlies je reeks niet! 🔥4', 'today: the streak so far (the owner\'s words, short enough for one row)');
      t.eq(p[1].text, 'Er staat een nieuwe klaar.', 'tomorrow: not (today is not done yet)');
      p = Remind.plan(base({ streak: 5, done: { '2026-10-07': 3 } }), at(7, 15));
      t.eq(p[0].text, 'Verlies je reeks niet! 🔥5', 'done today: tomorrow mentions it');
      t.ok(!/reeks/.test(p[1].text), 'the day after: not');
      p = Remind.plan(base({ streak: 1, done: { '2026-10-07': 3 } }), at(7, 15));
      t.ok(!/reeks/.test(p[0].text), 'a streak of 1 is not mentioned');
      p = Remind.plan(base({ streak: 3, lang: 'en', done: { '2026-10-07': 3 } }), at(7, 15));
      t.eq([p[0].title, p[0].text], ['Daily puzzle 🌻', "Keep your streak! 🔥3"], 'English');
      t.eq([p[3].title, p[3].text], ['Daily puzzles 🌻', '7 new ones are ready.'], 'English weekly');
      // every line fits the one row of a folded reminder with a picture beside it, also with a streak of a year
      // (the owner's phone showed 25 letters and the dots; the fire counts as two here)
      for (const lang of ['nl', 'en']) for (const it of Remind.plan(base({ streak: 365, lang, done: { '2026-10-07': 3 } }), at(7, 15))) if (it.kind !== 'week') t.ok(it.text.length <= 28 && it.title.length <= 16, 'short enough: ' + it.text, [it.title, it.text]);
    },
  },
  {
    name: 'remind plan: the family week on Sunday 18:00, only when switched on and within reach',
    async run(t) {
      const fam = { wk, lead: false, gap: 30, name: 'Henk' };
      const withWeek = (extra = {}, now = at(7, 15)) => Remind.plan(base({ remind: { ...ON, week: true }, fam, ...extra }), now);
      let p = withWeek();
      let w = p.filter(x => x.kind === 'week');
      t.eq(w.length, 1, 'one family week reminder');
      t.eq(w[0] && [day(w[0].at), hour(w[0].at)], ['10-11', 18], 'Sunday 11 October, 18:00');
      t.eq(w[0] && w[0].text, 'Vanavond eindigt de week. Bij je laatste bezoek stond je 30 punten achter Henk.', 'what the app knew');
      t.eq(w[0] && w[0].open, 'ranking', 'it opens the ranking');
      t.eq(p.length, 6, 'still at most 6');
      // Friday: the daily of Sunday is replaced
      p = withWeek({ fam: { ...fam } }, at(9, 15));
      t.eq(p.filter(x => day(x.at) === '10-11').map(x => x.kind), ['week'], 'in place of the daily of that Sunday');
      t.eq(p.filter(x => x.kind === 'daily').map(x => day(x.at)), ['10-10', '10-12'], 'the other dailies stay');
      t.ok(withWeek({ fam: { ...fam, lead: true, gap: 0, name: '' } }).some(x => x.text === 'Vanavond eindigt de week. Bij je laatste bezoek stond je bovenaan.'), 'leading');
      t.ok(!withWeek({ fam: { ...fam, gap: 61 } }).some(x => x.kind === 'week'), 'more than 60 behind: not sent');
      t.ok(withWeek({ fam: { ...fam, gap: 60 } }).some(x => x.kind === 'week'), '60 behind: sent');
      t.ok(!withWeek({ fam: null }).some(x => x.kind === 'week'), 'alone (nobody else played this week): not sent');
      t.ok(!withWeek({ fam: { ...fam, wk: '2026-09-28' } }).some(x => x.kind === 'week'), 'standings of another week: not sent');
      t.ok(!withWeek({}, at(11, 19)).some(x => x.kind === 'week'), 'Sunday after 18:00: too late');
      t.ok(!Remind.plan(base({ fam }), at(7, 15)).some(x => x.kind === 'week'), 'switch off: not sent');
      p = Remind.plan(base({ remind: { ...ON, daily: false, week: true }, fam }), at(7, 15));
      t.eq(p.map(x => x.kind), ['week'], 'only the family week when the daily switch is off');
      p = Remind.plan(base({ remind: { ...ON, week: true }, fam, lang: 'en' }), at(7, 15));
      t.ok(p.some(x => x.text === 'The week ends tonight. At your last visit you were 30 points behind Henk.'), 'English week');
      t.ok(withWeek({ fam: { ...fam, name: 'A'.repeat(60) } }).find(x => x.kind === 'week').text.length < 120, 'a long name is cut');
    },
  },
  {
    name: 'remind ask: never in the first session; from the second day; again with a streak of 3 and of 7, then never',
    async run(t) {
      const today = '2026-10-07';
      t.ok(!Remind.askDue({ remind: undefined, done: { [today]: 3 }, since: today, today }), 'first day: no');
      t.ok(Remind.askDue({ remind: undefined, done: { [today]: 3 }, since: '2026-10-06', today }), 'started yesterday: yes');
      t.ok(Remind.askDue({ remind: { first: '2026-10-01' }, done: { [today]: 3 }, since: today, today }), 'first open seen earlier: yes');
      t.ok(Remind.askDue({ remind: undefined, done: { '2026-10-05': 1, [today]: 3 }, since: '', today }), 'an earlier daily: yes');
      // the owner, 2026-12-17: "Can we softforce to turn on permissions as much as possible?" = up to three asks
      const again = (remind, streak) => Remind.askDue({ remind, done: { '2026-10-05': 1 }, since: '2026-10-01', today, streak });
      t.ok(!again({ asked: true }, 2), 'asked once (an old save): not without a streak of 3');
      t.ok(again({ asked: true }, 3), 'asked once (an old save), streak 3: again');
      t.ok(!again({ asked: true, asks: 1, askDay: '2026-10-06' }, 3), 'not the day after the last ask');
      t.ok(again({ asked: true, asks: 1, askDay: '2026-10-05' }, 3), 'two days later: yes');
      t.ok(!again({ asked: true, asks: 2, askDay: '2026-10-01' }, 6), 'the third time needs a streak of 7');
      t.ok(again({ asked: true, asks: 2, askDay: '2026-10-01' }, 7), 'streak 7: the third and last time');
      t.ok(!again({ asked: true, asks: 3, askDay: '2026-09-01' }, 30), 'asked three times: never again');
      t.ok(!again({ asked: true, asks: 1, quit: 1 }, 30), 'she switched them off herself: never again');
      t.eq([undefined, {}, { asked: true }, { asked: true, asks: 2 }].map(Remind.askCount), [0, 0, 1, 2], 'askCount');
      t.ok(!Remind.askDue({ remind: { on: true }, done: {}, since: '2026-10-01', today }), 'already on: no');
    },
  },
];
