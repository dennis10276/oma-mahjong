// uses: core/*, rules, lang, shop/catalog, shop/shop, family/week, family/ranking, family/hearts, family/presence, family/profile
/* Oma's Mahjong — family/race: the week ranking as a race you can see (2.02 part F). The tile names the nearest goal
   (the person directly above, the next cup, a new record or, alone, your own last week) with a Speel button and
   one honest line ("Eén winst is genoeg"), the family stands on one zoomed track, every row says what that person
   did today, the Stijger, and one line of family news. Real players only: never an invented one.
   RaceCalc is plain logic (Node tests load this file: tests/t_f_race.js); the rest draws it.
   Save (all optional): S.rkSeen { wk, r } my week place at my last look; S.rkSnap the family as this phone saw it
   last (for the news); S.rkNews [items] today's news; S.rkHist { pid: { weekId: pts } } three weeks per player (the
   Stijger on Monday); S.riserPaid the week whose Stijger prize was paid; S.rkTap 1 = a picture on the track was tapped once (the finger stops). Score line: dPts "YYYY-MM-DD:n". */
'use strict';

// numbers the owner may want to change
const RACE_RULES = Object.freeze({
  maxWins: 3,          // the honest line says nothing when the goal takes more wins than this
  above: 2, below: 2,  // figures on the track besides me
  figures: 5,
  near: 10,            // % of the track one figure needs (the game measures it from the screen: raceNear)
  lanes: 2,            // heights on the track: low, and high on a long stalk
  riserMin: 30,        // the Stijger needs at least this many points this week
  riserDays: Object.freeze([4, 5, 6, 0]),   // the Stijger shows Thursday to Sunday (Date.getDay)
  riserCoins: 10,      // Monday: last week's Stijger gets this
  newsKeep: 10,        // news items kept for today
  newsSheet: 5,        // items in the "meer" sheet
  histWeeks: 3,        // weeks of points kept per family member
  introMs: 5500,       // the opening moves of a visit (the run along the track, the list gliding to my row) last this long
  spotMs: 2000,        // ... the list glides to my own row this long after the screen opened (after the run on the track)
  glideMs: 900,        // ... and takes this long (a phone's own smooth scroll is a jump)
});

const RaceCalc = (() => {
  const pad2 = n => String(n).padStart(2, '0');
  const keyOf = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const addDays = (k, n) => { const [y, m, d] = k.split('-').map(Number); return keyOf(new Date(y, m - 1, d + n)); };
  const prevWeek = id => addDays(id, -7);
  const count = v => { const n = Number(v); return Number.isSafeInteger(n) && n >= 0 ? n : 0; };

  // today's week points in the score line: one field, its own day inside (a circle card's t is the join time)
  const dayCode = (day, n) => `${day}:${Math.min(99999, count(n))}`;
  function dayPts(code, today) {
    const m = typeof code === 'string' && /^(\d{4}-\d{2}-\d{2}):(\d{1,5})$/.exec(code);
    if (!m) return null;
    return m[1] === today ? { today: true, n: Number(m[2]) } : { today: false, n: 0 };
  }

  // the week points of the next wins today (the steps restart every day)
  function winSteps(wk, today, rules, n = 3) {
    const done = wk && wk.day === today ? count(wk.dayWins) : 0;
    return Array.from({ length: n }, (_, i) => rules.steps[done + i] ?? rules.minStep);
  }
  // is it within reach today? one win, the daily puzzle, two or three wins; nothing past that
  function enough(need, wins, daily = 0, max = RACE_RULES.maxWins) {
    if (!(need > 0)) return null;
    if (need <= wins[0]) return { k: 'one', n: wins[0] };
    if (daily && need <= daily) return { k: 'daily', n: daily };
    let sum = wins[0];
    for (let i = 1; i < Math.min(max, wins.length); i++) {
      sum += wins[i];
      if (need <= sum) return { k: i === 1 ? 'two' : 'three' };
    }
    return null;
  }

  /* The nearest goal. On a tie the order is: the person above, my shadow, the record, the cup.
     A tie on points puts me above (ranking.js), so the person above is reached at equal points. */
  function goal({ me, above, below, cupNeed, recordNeed, ghost }) {
    const c = [];
    if (above) c.push({ k: 'person', need: Math.max(0, above.points - me.points), who: above.name });
    if (ghost && ghost.points > me.points) c.push({ k: 'ghost', need: ghost.points - me.points });
    if (recordNeed > 0) c.push({ k: 'record', need: recordNeed });
    c.push({ k: 'cup', need: cupNeed });
    let best = c[0];
    for (const x of c) if (x.need < best.need) best = x;
    if (!above && below && me.points > below.points) best = { ...best, lead: { who: below.name, by: me.points - below.points } };
    return best;
  }

  // the cups as one list, the extra ones after Diamant included, up to `upTo`
  function cupList(cups, upTo) {
    const out = cups.tiers.map(t => ({ ...t }));
    const top = cups.tiers[cups.tiers.length - 1];
    for (let i = 1; top.pt + (i - 1) * cups.repeatStep <= upTo; i++) out.push({ id: 'post_' + i, pt: top.pt + i * cups.repeatStep, ico: '✨' });
    return out;
  }
  // the track runs from 0 to the first cup above `top`
  const cupScale = (top, cups) => cupList(cups, top).find(t => t.pt > top).pt;
  const cupsOn = (scale, cups, pts) => cupList(cups, scale).filter(t => t.pt <= scale)
    .map(t => ({ id: t.id, pt: t.pt, ico: t.ico, pct: Math.round(t.pt / scale * 1000) / 10, got: pts >= t.pt }));

  /* The figures on the track: me, up to two above and two below (list: highest first), placed in that order of
     importance (me, the one above, the one below, then the second ones). Each stands low, or high on a long stalk
     when its spot is taken; a figure with no free spot left is not drawn (its row is still in the list), so no
     figure ever covers another. near: the % of the track one figure needs. */
  function figures(list, meIdx, scale, near = RACE_RULES.near) {
    const pctOf = i => Math.round(Math.min(100, Math.max(0, list[i].points / scale * 100)) * 10) / 10;
    const want = [meIdx, meIdx - 1, meIdx + 1, meIdx - 2, meIdx + 2].filter(i => i >= 0 && i < list.length);
    const lanes = Array.from({ length: RACE_RULES.lanes }, () => []), out = [];
    for (const i of want) {
      const pct = pctOf(i), lane = lanes.findIndex(l => l.every(x => Math.abs(x - pct) >= near));
      if (lane < 0) continue;
      lanes[lane].push(pct); out.push({ i, pct, lane });
    }
    return out.sort((a, b) => a.i - b.i).slice(0, RACE_RULES.figures);
  }

  /* The Stijger: the largest gain over their own last week. Last week played, at least riserMin points this week,
     a real gain. A tie: all of them. rows: { id, pts, base } (base = last week's points, 0 = not played or unknown) */
  function riser(rows, min = RACE_RULES.riserMin) {
    const ok = rows.filter(r => r.base > 0 && r.pts >= min && r.pts > r.base);
    if (!ok.length) return [];
    const top = Math.max(...ok.map(r => r.pts - r.base));
    return ok.filter(r => r.pts - r.base === top).map(r => r.id);
  }
  const riserDay = day => RACE_RULES.riserDays.includes(day);

  /* The family as this phone saw it (for the news next time). lines: score lines (onlineEntries('all')). */
  const weekPts = (line, week) => line.wk === week && line.wkV === 2 ? count(line.wkPts) : 0;
  function snap(lines, week, riserIds = []) {
    const p = {};
    for (const l of lines) if (l && l.id) p[l.id] = { l: count(l.level), w: weekPts(l, week), dy: l.daily || '' };
    return { wk: week, p, rs: [...riserIds] };
  }
  /* What happened since the snapshot `prev`: a daily puzzle won today, a new level, a cup this week, someone passing
     someone, a new Stijger. Never about me, never bad news (nobody "fell back"). A first look: only today's dailies. */
  function news(prev, lines, { today, week, me, riser: riserIds = [], tiers }) {
    const out = [], cupsOf = pts => tiers.filter(t => pts >= t.pt);
    const others = lines.filter(l => l && l.id && l.id !== me);
    for (const l of others) {
      const was = prev && prev.p[l.id], name = l.name;
      if (l.daily === today && (!was || was.dy !== today)) out.push({ k: 'daily', id: l.id, n: name });
      if (!was) continue;
      if (count(l.level) > was.l) out.push({ k: 'level', id: l.id, n: name, lv: count(l.level) });
      if (prev.wk === week) {
        const got = cupsOf(weekPts(l, week)), had = cupsOf(was.w).length;
        if (got.length > had) out.push({ k: 'cup', id: l.id, n: name, c: got[got.length - 1].id });
      }
      if (riserIds.includes(l.id) && !(prev.rs || []).includes(l.id)) out.push({ k: 'riser', id: l.id, n: name });
    }
    if (prev && prev.wk === week) {
      for (const a of others) for (const b of others) {
        if (a === b || !prev.p[a.id] || !prev.p[b.id]) continue;
        if (prev.p[a.id].w < prev.p[b.id].w && weekPts(a, week) > weekPts(b, week)) out.push({ k: 'pass', id: a.id, n: a.name, m: b.name });
      }
    }
    return out;
  }
  const newsKey = i => [i.k, i.id, i.lv || '', i.c || '', i.m || ''].join('|');
  // today's items, newest first, each once (the first time it was seen keeps its time)
  function keepNews(old, fresh, today) {
    const seen = new Set(), out = [];
    for (const i of [...(old || []).filter(i => i.d === today), ...fresh.map(i => ({ ...i, d: today }))]) {
      const key = newsKey(i);
      if (!seen.has(key)) { seen.add(key); out.push(i); }
    }
    return out.sort((a, b) => (b.t || 0) - (a.t || 0)).slice(0, RACE_RULES.newsKeep);
  }
  // the week points of each family member, three weeks (the Stijger on Monday needs the week before last)
  function remember(hist, lines, keep = RACE_RULES.histWeeks) {
    const out = { ...(hist || {}) };
    for (const l of lines || []) {
      if (!l || !l.id) continue;
      const add = {};
      if (l.prevWk) add[l.prevWk] = count(l.prevWkPts);
      if (l.wk && l.wkV === 2) add[l.wk] = count(l.wkPts);
      if (!Object.keys(add).length) continue;
      const all = { ...(out[l.id] || {}), ...add };
      out[l.id] = Object.fromEntries(Object.keys(all).sort().reverse().slice(0, keep).map(k => [k, all[k]]));
    }
    return out;
  }

  return { addDays, prevWeek, dayCode, dayPts, winSteps, enough, goal, cupScale, cupsOn, figures, riser, riserDay, snap, news, keepNews, remember };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = { RaceCalc, RACE_RULES };

// ---------- in the game ----------
if (typeof TEXT !== 'undefined') Object.assign(TEXT, {
  raceHead: [n => `🏁 ${n} punten`, n => `🏁 ${n} points`],   // (the tab above says "Deze week")
  raceLastDay: ['⏳ Laatste dag', '⏳ Last day'],
  raceEnds: ['⏳ tot zondag', '⏳ until Sunday'],   // (short: the honest line needs the room beside it)
  racePlay: ['▶ Speel', '▶ Play'],
  raceRecord: ['tot je record', 'to your record'],   // (the number beats it: a tie is no record)
  raceGhostLast: ['tot vorige week', 'to last week'],
  raceGhostBest: ['tot je beste week', 'to your best week'],
  raceOne: [n => `✔ Eén winst is genoeg (+${n})`, n => `✔ One win is enough (+${n})`],   // (short: it shares the tile's top line with the chip)
  raceDaily: [n => `✔ De dagpuzzel is genoeg (+${n})`, n => `✔ The daily puzzle is enough (+${n})`],
  raceTwo: ['✔ Twee winsten en je bent er', '✔ Two wins and you are there'],
  raceThree: ['✔ Drie winsten en je bent er', '✔ Three wins and you are there'],
  raceLead: [(n, who) => `Je staat ${n} pt voor op ${who}`, (n, who) => `You are ${n} pt ahead of ${who}`],
  raceLeadShort: [(n, who) => `🥇 ${n} pt voor op ${who}`, (n, who) => `🥇 ${n} pt ahead of ${who}`],   // (the tile's top line: short, a long name ends in …)
  raceToday: [n => `+${n} vandaag`, n => `+${n} today`],
  raceNotYet: ['vandaag nog niet gespeeld', 'not played yet today'],
  raceUp: [n => `▲ ${n} ${pl(n, 'plek', 'plekken')}`, n => `▲ ${n} ${pl(n, 'place', 'places')}`],
  raceRiser: ['📈 Stijger', '📈 Climber'],
  raceYou: ['jij', 'you'],
  raceRiserHow: ['Stijger: de meeste punten erbij vergeleken met de eigen vorige week', 'Climber: the most points gained on their own last week'],
  newsTitle: ['Vandaag in de familie', 'Today in the family'],
  newsMore: ['meer ›', 'more ›'],
  news_daily: [n => `${n} won de dagpuzzel`, n => `${n} won the daily puzzle`],
  news_level: [(n, lv) => `${n} haalde level ${lv}`, (n, lv) => `${n} reached level ${lv}`],
  news_cup: [(n, c) => `${n} haalde ${c}`, (n, c) => `${n} won ${c}`],
  news_pass: [(n, m) => `${n} ging ${m} voorbij`, (n, m) => `${n} passed ${m}`],
  news_riser: [n => `${n} is de Stijger van de week`, n => `${n} is this week's Climber`],
  riserLast: [names => `📈 Stijger van vorige week: ${names}`, names => `📈 Last week's Climber: ${names}`],
  riserYou: [c => `📈 Jij was de Stijger van vorige week! +${c} 🪙`, c => `📈 You were last week's Climber! +${c} 🪙`],
});

const raceVisit = { from: 0 };    // my week place at the last look before this visit (the "▲ 1 plek")
const raceToday = () => todayKey();
// my own "today": the week points of today (WeekEconomy keeps S.wk.dayPts)
const raceMyDay = () => { const wk = S.wk, today = raceToday(); return wk && wk.day === today ? Math.max(0, Number(wk.dayPts) || 0) : 0; };
const raceDayCode = () => RaceCalc.dayCode(raceToday(), raceMyDay());
// the % of the track one figure needs on this screen (a figure is about 34 px wide; the track is the screen minus the tile's sides)
const raceNear = () => Math.max(6, 34 / Math.max(200, Math.min(innerWidth, 560) - 76) * 100);

// the week list as the race sees it: real players (highest first) and, alone, my shadow
function raceView(list) {
  const real = list.filter(e => !e.bot), meIdx = real.findIndex(e => e.me), me = real[meIdx];
  const g = typeof ghostEntry === 'function' ? ghostEntry(list) : null;
  const ghost = g ? { ...g, ghost: true, id: '', avatar: me.avatar, fig: me.fig, frame: 'none' } : null;
  const order = [...real];
  if (ghost) { const at = order.findIndex(e => e.points < ghost.points); order.splice(at < 0 ? order.length : at, 0, ghost); }
  return { real, me, meIdx, above: real[meIdx - 1] || null, below: real[meIdx + 1] || null, ghost, order };
}

// the Stijger this week (Thursday to Sunday, with someone to compare to)
function raceRisers(list) {
  const real = list.filter(e => !e.bot);
  if (real.length < 2 || !RaceCalc.riserDay(new Date().getDay())) return [];
  const before = RaceCalc.prevWeek(weekInfo().id), hist = S.rkHist || {};
  return RaceCalc.riser(real.map(e => ({
    id: e.me ? S.pid : e.id, pts: e.points,
    base: e.me ? (S.prevWk?.id === before ? Number(S.prevWk.pts) || 0 : 0) : e.prevWk === before ? Number(e.prevWkPts) || 0 : Number(hist[e.id]?.[before]) || 0,
  })));
}

/* The goal as the tile and my own card show it: what I chase, its picture, "tot X", and the one honest line. */
function raceGoalBits(list) {
  const v = raceView(list), g = WeekEconomy.getCupGoalState(S), me = v.me;
  const best = Math.max(0, Number(S.bestWeekPts) || 0);
  const recordNeed = g.prMarkPct != null && !S.wk?.prPaid && best >= g.pts ? best - g.pts + 1 : 0;
  const goal = RaceCalc.goal({ me, above: v.above, below: v.below, cupNeed: g.ptsToNext, recordNeed, ghost: v.ghost });
  const shadow = e => avatarHTML({ ...e, frame: 'none' }, 'ra rg ghost');
  const [ico, until] = goal.k === 'person' ? [avatarHTML(v.above, 'ra rg'), tx('cupUntil', esc(v.above.name))]
    : goal.k === 'ghost' ? [shadow(v.ghost), tx(v.ghost.name === tx('ghostBest') ? 'raceGhostBest' : 'raceGhostLast')]
    : goal.k === 'record' ? ['🏁', tx('raceRecord')]
    : [g.nextTier.ico, tx('cupUntil', cupName(g.nextTier))];
  // the one line under it: the lead when first, otherwise how little it takes today (only when true)
  const line = goal.lead ? tx('raceLead', fmtN(goal.lead.by), esc(goal.lead.who)) : raceEnoughLine(goal.need);
  const top = goal.lead ? tx('raceLeadShort', fmtN(goal.lead.by), esc(goal.lead.who)) : line;   // the same, as the tile's top line says it
  return { v, g, me, best, goal, ico, until, line, top, shadow };
}
// "✔ Eén winst is genoeg (+15)", the daily puzzle, two or three wins; '' when today cannot close the gap
function raceEnoughLine(need) {
  const today = raceToday();
  const daily = !S.daily?.[today] && WeekEconomy.dailyCounts(S.wk || {}, today) ? SHOP_RULES.week.dailyPt : 0;
  const e = RaceCalc.enough(need, RaceCalc.winSteps(S.wk, today, SHOP_RULES.week), daily);
  return !e ? '' : e.k === 'one' ? tx('raceOne', e.n) : e.k === 'daily' ? tx('raceDaily', e.n) : tx(e.k === 'two' ? 'raceTwo' : 'raceThree');
}

/* The tile: the goal with a Speel button, one honest line, the track with the cups and the family.
   Owner, 2026-12-18: it is as tall as the All-time tile (184 px, so swiping between the two does not jump and more rows
   fit under it), it must be plain where I am (my picture is the big one with "jij" under it, the white bar ends at me,
   the one I chase has an orange ring; how far it is stays in the headline only: the owner took a striped piece on
   the track out on 2026-12-18, "I dont like this way of showing how far till the next person") and that the pictures can be tapped
   (mine too: every picture is a button with a button's edge, and a finger taps one until a card was opened that way,
   S.rkTap). The moves of a visit are in raceIntro. */
function raceTileHTML(list) {
  const { v, g, me, best, goal, ico, until, top: line, shadow } = raceGoalBits(list);
  // the track: from 0 to the first cup above me and the one I chase
  const top = Math.max(me.points, v.above ? v.above.points : 0, v.ghost ? v.ghost.points : 0);
  const scale = RaceCalc.cupScale(top, SHOP_RULES.cups);
  const pct = n => Math.round(Math.min(100, Math.max(0, n / scale * 100)) * 10) / 10;
  const cups = RaceCalc.cupsOn(scale, SHOP_RULES.cups, me.points).map(c =>
    `<span class="cupmark${c.got ? '' : ' not'}${goal.k === 'cup' && c.id === g.nextTier.id ? ' aim' : ''}" style="left:${c.pct}%">${c.ico}</span>`).join('');
  const flag = g.prMarkPct != null && best <= scale ? `<span class="prmark${g.pts > best ? ' beaten' : ''}" style="left:${Math.round(best / scale * 1000) / 10}%" aria-label="${tx('prSmall')}">🏁</span>` : '';
  const shown = RaceCalc.figures(v.order, v.order.indexOf(me), scale, raceNear());
  // the finger taps the one I chase when that is a person on the track, otherwise my own picture
  const rival = goal.k === 'person' && shown.some(f => v.order[f.i] === v.above) ? v.above : null;
  const tapOn = S.rkTap ? null : rival && isFam(rival) ? rival : me;
  const figs = shown.map((f, k) => {
    const e = v.order[f.i], cls = `rfig lane${f.lane}${e.me ? ' me' : ''}${e.ghost ? ' ghost' : ''}${e === rival ? ' rival' : ''}`, pic = e.ghost ? shadow(e) : avatarHTML(e, 'ra rf');
    const css = `left:${f.pct}%;--k:${k}`, tap = e === tapOn ? '<span class="rtap" aria-hidden="true">👆</span>' : '';
    return e.me ? `<button class="${cls}" style="${css}" data-pid="${esc(S.pid)}" aria-label="${esc(e.name)} · ${fmtN(e.points)}">${pic}<i></i><b class="ryou">${tx('raceYou')} · ${fmtN(e.points)}</b>${tap}</button>`
      : isFam(e) ? `<button class="${cls}" style="${css}" data-pid="${esc(e.id)}" aria-label="${esc(e.name)} · ${fmtN(e.points)}">${pic}<i></i>${tap}</button>`
      : `<span class="${cls}" style="${css}" aria-label="${esc(e.name)} · ${fmtN(e.points)}">${pic}<i></i></span>`;
  }).join('');
  const at = pct(me.points);
  const chip = new Date().getDay() === 0 ? tx('raceLastDay') : tx('raceEnds');
  // the top line: the honest line (or my lead) when there is one today, otherwise the week's points; my points are always under my picture
  const head = line ? `<span class="now race-line${goal.lead ? ' lead' : ''}">${line}</span>` : `<span class="now">${tx('raceHead', fmtN(g.pts))}</span>`;
  return `<div class="week-tile race-tile"><div class="wt-top">${head}<span class="wt-end">${chip}</span></div>
    <div class="wgoal race-goal goal-${goal.k}"><span class="next">${ico}</span><div class="gt"><b>${tx('cupToGo', fmtN(goal.need))}</b><small>${until}</small></div><button class="go race-go" id="rkGo">${tx('racePlay')}</button></div>
    <div class="race-track"><div class="race-figs">${figs}</div><div class="track"><i style="width:${at}%"></i>${flag}${cups}</div></div></div>`;
}

/* The moves of a visit (owner, 2026-12-18: "more animations are always good like showing where you are on the ranking
   if a bit down and who you are competing with"). On the week tile my picture runs along the track to its place, the
   others pop up. In the list the rows glide until my own row shows (rankSpotMe, on
   both pages), my row pulses and the row of the one I chase nods (no words: the owner took the "🎯 nog 40 pt" chip
   and the "tap someone" line out on 2026-12-18, "This doesnt need explaining"). It is all CSS on the classes set here; --el is how far the visit already is, so a redraw during the moves
   (fresh scores come in) goes on where they were instead of starting over. Nothing moves with reduced motion. */
/* prev: how far the moves on screen were before this redraw (raceAt), so the new ones go on exactly there. Counting from
   the moment of the first draw ran them ahead by the time a phone needs to show that first frame (owner, 19 Dec 2026:
   "the animation is faster now": every redraw when fresh scores came in made them jump on). */
function raceAt(root) {
  const a = root && root.querySelector('.race-tile.intro .track > i');
  const an = a && a.getAnimations ? a.getAnimations().find(x => x.animationName === 'raceFill') : null;
  return an && an.currentTime != null ? Number(an.currentTime) : null;
}
function raceIntro(root, newVisit = false, prev = null) {
  if (newVisit) {
    raceVisit.t0 = performance.now(); raceVisit.spot = {}; raceVisit.touched = false;
    clearTimeout(raceVisit.timer);
    raceVisit.timer = setTimeout(() => { if (curScreen === 'ranking') rankSpotMe($('#rankList'), rankMode); }, RACE_RULES.spotMs);
  }
  if (!newVisit && prev != null) raceVisit.t0 = performance.now() - prev;   // the clock of the moves is what the screen showed
  const el = newVisit ? 0 : performance.now() - (raceVisit.t0 || -1e9);
  if (el > RACE_RULES.introMs) return;
  const tile = root.querySelector('.race-tile'), rows = root.querySelector('.rl-scroll'), mine = rows && rows.querySelector('.rrow.me');
  for (const x of [tile, rows]) if (x) { x.style.setProperty('--el', -Math.round(el) + 'ms'); x.classList.add('intro'); }
  if (!mine) return;
  const goal = tile && tile.querySelector('.race-goal.goal-person');
  let above = mine.previousElementSibling;
  while (above && !above.matches('.rrow:not(.ghost)')) above = above.previousElementSibling;
  if (goal && above) above.classList.add('rival-row');
}
if (typeof document !== 'undefined') document.addEventListener('touchstart', e => { if (e.target.closest && e.target.closest('#ranking .rl-scroll')) raceVisit.touched = true; }, { passive: true, capture: true });
/* The list glides until my own row shows, with the row above it on top (once per page per visit, and not when she
   already moved the list herself). Both pages: Deze week and All-time. */
function rankSpotMe(root, mode) {
  if (!root || !raceVisit.spot || raceVisit.spot[mode]) return;
  raceVisit.spot[mode] = true;
  const rows = root.querySelector('.rl-scroll'), mine = rows && rows.querySelector('.rrow.me');
  if (!mine || rows.scrollTop > 0 || raceVisit.touched) return;   // her finger is on the list: it is hers
  const box = rows.getBoundingClientRect(), m = mine.getBoundingClientRect();
  if (m.bottom <= box.bottom + 1) return;   // already in view
  let first = mine.previousElementSibling;
  while (first && !first.matches('.rrow')) first = first.previousElementSibling;
  const top = (first || mine).getBoundingClientRect().top - box.top;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { rows.scrollTop = top; return; }
  // a calm glide of its own; her finger on the list stops it. The rows snap: off while it glides, or every step would
  // snap back to a row. A redraw (fresh scores) puts a new list in its place: the glide goes on with that one.
  const from = rows.scrollTop, t0 = performance.now(), ease = x => x < .5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
  let r = rows;
  const step = now => {
    if (!r.isConnected) r = root.querySelector('.rl-scroll');
    if (!r) return;
    const x = Math.min(1, (now - t0) / RACE_RULES.glideMs), end = x >= 1 || raceVisit.touched || rankMode !== mode;
    r.style.scrollSnapType = end ? '' : 'none';
    if (raceVisit.touched || rankMode !== mode) return;
    r.scrollTop = from + (top - from) * ease(x);
    if (!end) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// the one line under a name on the week page (2.02 H), the first that applies: "📈 Stijger · +55 vandaag",
// "+40 vandaag" (own row: "· ▲ 1 plek"), "vandaag nog niet gespeeld" (grey), or nothing (an older app without day points)
function raceRowLine(e, rank, risers = []) {
  const out = [], today = raceToday();
  if (risers.includes(e.me ? S.pid : e.id)) {   // the word hides on narrow phones (style.css), so "+N vandaag" stays whole beside it
    const [ico, ...w] = tx('raceRiser').split(' ');
    out.push(`<span class="rris" title="${tx('raceRiserHow')}">${ico}<span class="rw"> ${w.join(' ')}</span></span>`);
  }
  if (e.me) {
    const n = rankWorld() || typeof famDayPts !== 'function' ? raceMyDay() : famDayPts();
    if (n > 0) out.push(`<span class="rday">${tx('raceToday', fmtN(n))}</span>`);
    if (raceVisit.from && rank < raceVisit.from) out.push(`<span class="rup">${tx('raceUp', raceVisit.from - rank)}</span>`);
  } else if (isFam(e)) {
    const d = RaceCalc.dayPts(e.dPts, today);
    if (d && d.today && d.n > 0) out.push(`<span class="rday">${tx('raceToday', fmtN(d.n))}</span>`);
    else if (d && !d.today && !out.length) out.push(`<span class="rnot">${tx('raceNotYet')}</span>`);
  }
  return out.join(' · ');
}
// the Stijger pill on someone's card (family/card.js)
const riserBadge = () => `<span class="riser" title="${tx('raceRiserHow')}">${tx('raceRiser')}</span>`;

// the news line: the newest thing of today in the family, with a heart; "meer ›" opens the rest
const newsText = i => tx('news_' + i.k, esc(i.n), i.k === 'level' ? i.lv : i.k === 'cup' ? cupLabel(i.c) : i.k === 'pass' ? esc(i.m) : undefined);
const cupLabel = id => { const c = SHOP_RULES.cups.tiers.find(t => t.id === id); return c ? `${c.ico} ${cupName(c)}` : ''; };
const newsItems = () => (S.rkNews || []).filter(i => i.d === raceToday() && i.id !== S.pid && !(typeof isBlocked === 'function' && isBlocked(i.id)));
function newsHeart(i, cls = 'heart-btn') {
  if (!i.id || (typeof isBlocked === 'function' && isBlocked(i.id))) return '';
  const sent = sentToday(i.id);
  return `<button class="${cls} news-heart${sent ? ' sent' : ''}" data-pid="${esc(i.id)}" data-name="${esc(i.n)}" aria-label="${tx('sendHeartLbl')}">${sent ? '❤️' : '💛'}</button>`;
}
function raceNewsHTML() {
  const items = newsItems();
  if (!items.length) return '';
  return `<div class="rk-news"><span class="nw-txt">📣 ${newsText(items[0])}</span>${newsHeart(items[0])}${items.length > 1 ? `<button class="nw-more" id="rkNewsMore">${tx('newsMore')}</button>` : ''}</div>`;
}
function openRaceNews() {
  const items = newsItems().slice(0, RACE_RULES.newsSheet);
  if (!items.length) return;
  openSheet(`<h2>${tx('newsTitle')}</h2><div class="news-list">${items.map(i => `<div class="nw-row"><span class="nw-txt">${newsText(i)}</span>${newsHeart(i, 'nw-heart')}</div>`).join('')}</div>
    <button class="link-btn" id="nwClose">${tx('close')}</button>`, true, null, 'news-sheet');
  $('#nwClose').onclick = closeModal;
  // one tap sends a heart (no message), the same one-a-day rule as everywhere
  $('#modalBox').querySelectorAll('.nw-heart').forEach(b => b.onclick = async () => {
    if (b.disabled || b.classList.contains('sent') || sentToday(b.dataset.pid)) { toast(tx('heartAlreadyShort')); return; }
    b.disabled = true;
    if (await doSendHeart(b.dataset.pid, b.dataset.name, null, '', false)) {
      $('#modalBox').querySelectorAll(`.nw-heart[data-pid="${CSS.escape(b.dataset.pid)}"]`).forEach(x => { x.textContent = '❤️'; x.classList.add('sent'); });
      heartRain();
    } else { b.disabled = false; toast(tx('heartFail')); }
  });
}

/* Each look at the ranking: news since the last look, my place, the family snapshot and the week history.
   newVisit: the screen was just opened (the "▲" compares with the place at the end of the last visit). */
function raceNote(newVisit = false) {
  const today = raceToday(), week = weekInfo().id, lines = onlineEntries('all');
  const wl = ranking(undefined, 'week'), rank = wl.findIndex(e => e.me) + 1;
  if (newVisit) raceVisit.from = S.rkSeen && S.rkSeen.wk === week ? Number(S.rkSeen.r) || 0 : 0;
  S.rkSeen = { wk: week, r: rank };
  const ris = raceRisers(wl), now = Date.now();
  const fresh = RaceCalc.news(S.rkSnap || null, lines, { today, week, me: S.pid, riser: ris, tiers: SHOP_RULES.cups.tiers })
    .concat(typeof circleJoinNews === 'function' ? circleJoinNews(today) : []);   // "Sanne doet mee" (circles/invite.js)
  S.rkNews = RaceCalc.keepNews(S.rkNews, fresh.map((i, k) => ({ ...i, t: now + k })), today);
  S.rkSnap = RaceCalc.snap(lines, week, ris);
  S.rkHist = RaceCalc.remember(S.rkHist, lines);
  save();
}
// every fresh read of the family (presence.js fetchOnline, circles fetchCircleRanking) adds to the week history
function raceRemember(lines) { S.rkHist = RaceCalc.remember(S.rkHist, lines); }

function bindRace(root) {
  const go = root.querySelector('#rkGo');
  if (go) go.onclick = () => { logEvt('race_go', { g: (root.querySelector('.race-goal')?.className.match(/goal-(\w+)/) || [])[1] }); startRoute(playSun()); };
  // a picture on the track: the card (family/card.js); the tapping finger has done its job
  root.querySelectorAll('.rfig[data-pid]').forEach(b => b.onclick = () => {
    if (!S.rkTap) { S.rkTap = 1; save(); document.querySelectorAll('#ranking .rtap').forEach(x => x.remove()); }
    openRankCard(b.dataset.pid);
  });
  const more = root.querySelector('#rkNewsMore');
  if (more) more.onclick = openRaceNews;
}

/* Monday: last week's Stijger, named beside the top three; when it is me, the prize (once per week).
   last: S.lastWeek as it was before it was judged ({ id, pts, base }); rows: the family's score lines read for it. */
function raceLastRiser(last, rows) {
  if (!last || !last.id) return null;
  S.rkHist = RaceCalc.remember(S.rkHist, rows || []);
  const before = RaceCalc.prevWeek(last.id), hist = S.rkHist;
  const others = (rows || []).filter(e => e && e.id && e.id !== S.pid && !(typeof hiddenFromRanking === 'function' && hiddenFromRanking(e.id, e.name)));
  const ids = RaceCalc.riser([{ id: S.pid, pts: Number(last.pts) || 0, base: Number(last.base) || 0 },
    ...others.map(e => ({ id: e.id, pts: Number(hist[e.id]?.[last.id]) || 0, base: Number(hist[e.id]?.[before]) || 0 }))]);
  if (!ids.length) return null;
  const me = ids.includes(S.pid);
  if (me && S.riserPaid !== last.id) {
    S.riserPaid = last.id;
    ShopEconomy.addCoins(S, RACE_RULES.riserCoins, { src: 'riser' });
    logEvt('riser', { c: RACE_RULES.riserCoins });
  }
  save();
  return { me, coins: RACE_RULES.riserCoins, names: others.filter(e => ids.includes(e.id)).map(e => e.name) };
}
const riserLine = r => !r ? '' : r.me ? tx('riserYou', r.coins) : r.names.length ? tx('riserLast', r.names.map(esc).join(', ')) : '';
