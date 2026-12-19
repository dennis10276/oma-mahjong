// uses: core/*, rules, lang, shop/catalog, shop/shop, family/week
/* Oma's Mahjong — rewards/streak: days in a row of the daily puzzle (2.02: a day may be caught up within two days),
   its milestones and the daily gift by streak day. StreakCalc is plain logic (Node tests load this file). */
'use strict';

// numbers the owner may want to change (the gift amounts stay in SHOP_RULES.dailyGift)
const STREAK_RULES = Object.freeze({
  catchUp: 2,             // a day still counts when its puzzle is won within this many days after it
  // paid once per streak run, on the daily win screen; a title can only be earned, never bought
  milestones: Object.freeze([
    Object.freeze({ n: 3, coins: 10 }),
    Object.freeze({ n: 7, coins: 25, title: 'ttl_streak7' }),
    Object.freeze({ n: 14, coins: 40 }),
    Object.freeze({ n: 30, coins: 75, title: 'ttl_streak30' }),
    Object.freeze({ n: 60, coins: 100 }),
    Object.freeze({ n: 100, coins: 150, title: 'ttl_streak100' }),
  ]),
});

const StreakCalc = (() => {
  const pad2 = n => String(n).padStart(2, '0');
  const keyOf = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const dateOf = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (k, n) => { const d = dateOf(k); return keyOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
  const daysBetween = (a, b) => Math.round((dateOf(b) - dateOf(a)) / 864e5);

  /* A day counts when its puzzle was won on that day or within `catchUp` days after it. A day won before 2.02
     has no dailyAt: it counts as won on time, so nobody loses a streak by updating. */
  function counts(daily, at, k, catchUp = STREAK_RULES.catchUp) {
    if (!daily || !daily[k]) return false;
    const when = at && at[k];
    return !when || daysBetween(k, when) <= catchUp;
  }

  /* The streak today: n days, `open` the days that can still be caught up (newest first), `start` the first day
     of this run. Today not played yet does not break it; neither does an open day. */
  function state(daily, at, today, catchUp = STREAK_RULES.catchUp) {
    let n = 0, start = null, k = today;
    const open = [];
    for (let i = 0; i < 20000; i++, k = addDays(k, -1)) {
      if (counts(daily, at, k, catchUp)) { n++; start = k; }
      else if (k === today) continue;
      else if (!(daily && daily[k]) && daysBetween(k, today) <= catchUp) open.push(k);
      else break;
    }
    // an open day older than the run's first day joins nothing: catching it up only adds itself
    return { n, start, open: n ? open : [], todayDone: counts(daily, at, today, catchUp) };
  }

  /* Milestones after a daily win. st = state(...) after the win. paid = the highest milestone paid in this run,
     run = the first day of the run they were paid in. A run that starts later is a new run: everything again.
     An older save (paid undefined) starts with what lies below today's number, so an update pays no old ones. */
  function milestones(st, paid, run, list = STREAK_RULES.milestones) {
    if (!st.n) return { due: [], paid: 0, run: null };
    let base = Number(paid) || 0;
    if (paid === undefined || paid === null) base = Math.max(0, ...list.filter(m => m.n < st.n).map(m => m.n));
    else if (!run || st.start > run) base = 0;
    const due = list.filter(m => m.n > base && m.n <= st.n);
    return { due, paid: Math.max(base, ...due.map(m => m.n)), run: st.start };
  }

  /* The day of the streak that today is (today counted as played), and the gift for it.
     g = SHOP_RULES.dailyGift: byDay for day 1.., then `after`, with `weekly` on every 7th day. */
  function giftDay(st) { return st.n ? st.n + (st.todayDone ? 0 : 1) : 1; }
  function giftFor(day, g) {
    if (day < 1) return g.base;
    if (day <= g.byDay.length) return g.byDay[day - 1];
    return day % 7 === 0 ? g.weekly : g.after;
  }

  return { addDays, daysBetween, counts, state, milestones, giftDay, giftFor };
})();

// ---------- in the game ----------
const streakState = () => StreakCalc.state(S.daily, S.dailyAt, todayKey());
function streak() { return streakState().n; }

/* A daily won (win.js): note on which day it was played (first win only) and pay the milestones it reaches.
   firstWin: this date had no stars before. Returns the milestones paid ([] for none) for the win screen. */
function streakOnDailyWin(date, firstWin) {
  if (firstWin) S.dailyAt = { ...(S.dailyAt || {}), [date]: todayKey() };
  const st = streakState();
  if (st.n > (S.bestStreak || 0)) S.bestStreak = st.n;
  const m = StreakCalc.milestones(st, S.streakPaid, S.streakRun);
  S.streakPaid = m.paid; S.streakRun = m.run;
  const coins = m.due.reduce((t, x) => t + x.coins, 0);
  if (coins) ShopEconomy.addCoins(S, coins, { src: 'streak' });
  for (const x of m.due) {
    if (x.title) { S.owned.title = [...new Set([...(Array.isArray(S.owned.title) ? S.owned.title : []), x.title])]; }
    logEvt('streak', { n: x.n, coins: x.coins });
  }
  return m.due;
}
// the line on the daily win screen: the streak, and the milestone with its coins (and title)
function streakWinHTML(paid) {
  const n = streak();
  if (!paid.length) return `<p>🔥 ${tx('daysInRow', n)}!</p>`;
  const coins = paid.reduce((t, x) => t + x.coins, 0), title = paid.map(x => x.title).filter(Boolean).pop();
  const it = title && SHOP_CATALOG.title.find(x => x.id === title);
  return `<div class="streak-mile" id="wStreakMile">🔥 ${tx('streakMile', n, coins)}${it ? `<small>${tx('streakTitle', it.icon, isEn() ? it.en : it.nl)}</small>` : ''}</div>`;
}
// the coins fly once the win screen is up (win.js)
function streakWinFx() {
  const el = $('#wStreakMile');
  if (!el) return;
  const r = el.getBoundingClientRect();
  FX.emoji(r.left + r.width / 2, r.top + r.height / 2, ['🪙', '🔥', '✨'], 14);
  Sound.trophy();
}
// the daily gift by streak day (rewards/gift.js and the welcome card)
const giftDayNow = () => StreakCalc.giftDay(streakState());
const giftCoinsNow = () => StreakCalc.giftFor(giftDayNow(), SHOP_RULES.dailyGift);

if (typeof module !== 'undefined' && module.exports) module.exports = { StreakCalc, STREAK_RULES };
