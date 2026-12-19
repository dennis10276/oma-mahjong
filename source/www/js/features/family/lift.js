// uses: core/*, rules, family/week, family/race, grandma/grandma, circles/circles, circles/screen
/* Oma's Mahjong — family/lift: a few extra family week points for a grandma or grandpa (the 👵/👴 mark), so in her family she
   often ends just above the best of the others (the owner, 2026-12-19: "I want grandma to make more points but only her",
   then "way more subtle ... make it believable"). Nothing on screen tells about it: her family simply sees her number.
   - Only right after she wins (a level or the Daily that gives week points), never at any other moment.
   - Only in a family: scores/ (🌐 Iedereen for strangers) keeps her real points; cups, coins and records use them too.
   - Small when she is close: at most `share` of what that win gave; far behind (more than `bigGap` points, the owner:
     "Make it extras of 50% if its necessary when the gap is big") up to `shareBig` of it. Never more than `cap` of her
     real week points in the whole week, and only up to just above the best non-grandma of that family (a margin of 1
     to `marginMax` points).
   - Two grandmas: neither counts as a target for the other; the margin grows with her own real points, so between
     them the one who played more stays on top.
   GpLift is plain logic (Node tests load this file: tests/t_lift.js); the rest is the game's side.
   Save: S.wk.lift { cid: { x: extra this week, d: day, dx: extra that day } }; at the new week S.prevWk.lift { cid: x }
   (family/week.js). Score line: the family card's wkPts, prevWkPts and dPts carry it (circles/screen.js pushCircleCards). */
'use strict';

// numbers the owner may want to change (a live update, no new app)
const LIFT_RULES = Object.freeze({
  on: true,
  share: 0.4,      // close behind: at most this part of one win's week points comes on top (25 -> 10, 15 -> 6, 5 -> 2, Daily 20 -> 8)
  bigGap: 40,      // more than this many points behind ...
  shareBig: 3,     // ... at most this part of the win on top (25 -> 75: the win counts four times; the owner: "Make it even higher
                   // so that she would be close to blind")
  cap: 2,          // never more than this part of her real week points in the whole week (the owner: extras "when needed";
                   // close behind she never gets near it: the extra stops just above the best other)
  perPts: 40,      // the margin above the best other grows 1 point per this many of her real week points ...
  marginMax: 6,    // ... up to this
});

const GpLift = (() => {
  const count = v => { const n = Number(v); return Number.isSafeInteger(n) && n >= 0 ? n : 0; };

  /* The extra points of one win in one family. real: her real week points after this win; have: what this family
     already got on top this week; step: the week points this win gave; others: the week points of the others in
     that family who are no grandma (this week only). */
  function extra({ real, have, step, others }, R = LIFT_RULES) {
    real = count(real); have = count(have); step = count(step);
    const rest = (others || []).map(count);
    if (!R.on || !step || !rest.length) return 0;
    const margin = 1 + Math.min(R.marginMax - 1, Math.floor(real / R.perPts));
    const gap = Math.max(...rest) + margin - (real + have);
    const room = Math.floor(real * R.cap) - have;
    return Math.max(0, Math.min(gap, Math.round(step * (gap > R.bigGap ? R.shareBig : R.share)), room));
  }

  // what one family got on top: this week, today, last week
  const of = (wk, cid) => count(wk && wk.lift && wk.lift[cid] && wk.lift[cid].x);
  const ofDay = (wk, cid, today) => wk && wk.lift && wk.lift[cid] && wk.lift[cid].d === today ? count(wk.lift[cid].dx) : 0;
  const ofLast = (prev, cid) => count(prev && prev.lift && prev.lift[cid]);
  function add(wk, cid, n, today) {
    if (!n) return;
    const now = (wk.lift ??= {})[cid] || { x: 0, d: today, dx: 0 };
    wk.lift[cid] = { x: count(now.x) + n, d: today, dx: (now.d === today ? count(now.dx) : 0) + n };
  }
  // for the new week (WeekEconomy.ensureWeek): only the totals
  const totals = wk => {
    const out = {};
    for (const [cid, v] of Object.entries((wk && wk.lift) || {})) if (count(v && v.x)) out[cid] = count(v.x);
    return Object.keys(out).length ? out : null;
  };

  return { extra, of, ofDay, ofLast, add, totals };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = { GpLift, LIFT_RULES };
else {
  // ---- the game's side ----
  // the mark, or grandma herself (GRANDMA.pids in rules.js: she is never asked the 70+ question, so she has no mark)
  const isGp = e => e && (e.gp === 'oma' || e.gp === 'opa' || GRANDMA.pids.includes(e.id));
  const meGp = () => !!gpOf(S) || GRANDMA.pids.includes(S.pid);
  // the families I have a card in
  const liftCids = () => typeof circlesOn === 'function' && circlesOn()
    ? myCircleIds().filter(cid => circleData.list[cid] && circleData.list[cid].members && circleData.list[cid].members[S.pid]) : [];
  // the others of one family who are no grandma, with their points of this week
  const liftOthers = cid => Circles.entries(circleData.list[cid])
    .filter(e => e.id !== S.pid && !isGp(e) && e.wk === S.wk.id && e.wkV === S.wk.v).map(e => e.wkPts);

  /* Right after a win gave `step` week points (features/win.js): the extra in each of my families; returns the extra
     in the family on screen. */
  globalThis.liftWin = step => {
    if (!LIFT_RULES.on || !step || !meGp()) return 0;
    const today = todayKey(), cur = curCircleId();
    let mine = 0;
    for (const cid of liftCids()) {
      const n = GpLift.extra({ real: S.wk.pts, have: GpLift.of(S.wk, cid), step, others: liftOthers(cid) });
      GpLift.add(S.wk, cid, n, today);
      if (cid === cur) mine = n;
    }
    save();
    return mine;
  };

  // my week points as a family sees them (the family on screen when no cid is given)
  globalThis.famWeekPts = (cid = typeof curCircleId === 'function' ? curCircleId() : '') => myWeekPts() + (cid ? GpLift.of(S.wk, cid) : 0);
  // my week points of today as the family on screen sees them ("+N vandaag" on my own row)
  globalThis.famDayPts = () => raceMyDay() + (typeof curCircleId === 'function' && curCircleId() ? GpLift.ofDay(S.wk, curCircleId(), raceToday()) : 0);
  // my card in one family: week points, last week and today as that family sees them
  globalThis.liftCard = (score, cid) => {
    if (!score || !('wkPts' in score)) return score;
    const x = GpLift.of(S.wk, cid), px = GpLift.ofLast(S.prevWk, cid), dx = GpLift.ofDay(S.wk, cid, raceToday());
    if (!x && !px && !dx) return score;
    return { ...score, wkPts: score.wkPts + x, prevWkPts: Math.min(100000, (score.prevWkPts || 0) + px),
      ...('dPts' in score ? { dPts: RaceCalc.dayCode(raceToday(), raceMyDay() + dx) } : {}) };
  };
  // last week's extra in the family on screen (the podium on Monday, family/week.js)
  globalThis.liftLastWeek = last => typeof curCircleId === 'function' && curCircleId() ? GpLift.ofLast(last, curCircleId()) : 0;
}
