// uses: core/*, lang, family/ranking.js, family/race.js, family/presence.js, family/hearts.js, figure/wardrobe.js, circles/screen.js, rewards/streak.js
/* Omajong — family/card: the card behind a tap on a ranking row or a figure on the track (2.02 H, the owner OK'd it
   2026-12-17: "Also clickable cards to see it all"). One card for everyone, top to bottom:
   1. the whole figure large (or the picture large, "Nog geen poppetje"), name, pills (👵 Oma / 👴 Opa, Stijger, #1 this
      week), PERFECT with its reason, what the figure wears (figWornHTML, when the avatars work is in); a tall sheet (2b)
   2. between you and them: above you "X staat 15 pt voor je" + the tile's honest line + Speel; below you the lead (no Speel)
   3. three figures: this week, today, last week
   4. "Alles van X": route and level, stars and all-time points, today's daily puzzle, prize avatar, last seen, heart seen
   5. a heart, then Sluiten · Blokkeren · Melden (and Verwijderen for a family's owner), as the circles card had them.
   My own card: 2 is the tile's goal with Speel, plus my day streak and "Poppetje aankleden".
   Everything comes from the score line the phone already has: no new reads. Kind rules: no red, no countdown, nothing about
   days missed. A blocked player gets only the small card to unblock or report. */
'use strict';

Object.assign(TEXT, {
  cardTop: ['🥇 #1 deze week', '🥇 #1 this week'],
  cardPfGift: ['Voor ons altijd PERFECT 🌻', 'Always PERFECT to us 🌻'],
  cardPfSteep: ['Steile route t/m 85 zonder hulp', 'Steep route to 85 without help'],
  cardAhead: [(n, p) => `${n} staat ${p} pt voor je`, (n, p) => `${n} is ${p} pts ahead of you`],
  cardEven: [n => `Je staat gelijk met ${n}`, n => `You and ${n} are level`],
  cardGot: [n => `Vandaag al +${n} gehaald`, n => `Already +${n} today`],
  cardWeek: ['punten deze week', 'points this week'],
  cardToday: ['vandaag', 'today'],
  cardLast: ['vorige week', 'last week'],
  cardAll: [n => `Alles van ${n}`, n => `All about ${n}`],
  cardAllMe: ['Alles van jou', 'All about you'],
  cardRoute: [(sun, l) => `${sun ? '🌻 Zonnige route' : '⛰️ Steile route'} · level ${l}`, (sun, l) => `${sun ? '🌻 Sunny route' : '⛰️ Steep route'} · level ${l}`],
  cardStars: [(s, p) => `⭐ ${s} sterren · ${p} punten in totaal`, (s, p) => `⭐ ${s} stars · ${p} points in all`],
  cardDaily: [d => `📅 Dagpuzzel van vandaag: ${d ? '✔ gedaan' : 'nog niet'}`, d => `📅 Today's daily puzzle: ${d ? '✔ done' : 'not yet'}`],
  cardOnline: ['🟢 Speelt nu', '🟢 Playing now'],
  cardSeen: [t => `🕒 Laatst gezien: ${t}`, t => `🕒 Last seen: ${t}`],
  cardHeartSeen: ['💛 Je hartje is gezien', '💛 Your heart was seen'],
  cardDress: ['👗 Poppetje aankleden', '👗 Dress your figure'],
  cardNoFig: ['Nog geen poppetje', 'No figure yet'],
});

// the person as the week list sees them (week points, place) and as the all-time list does (points, stars)
function cardPerson(pid) {
  const week = ranking(undefined, 'week'), at = week.findIndex(e => (e.me ? S.pid : e.id) === pid);
  if (at < 0) return null;
  const all = (week[at].me ? myEntry(undefined, 'all') : onlineEntries('all').find(e => e.id === pid)) || week[at];
  return { e: week[at], all, week, rank: at + 1 };
}
// what they scored today: a number, or null when the line does not say (an older app)
function cardToday(e) {
  if (e.me) return raceMyDay();
  const d = RaceCalc.dayPts(e.dPts, raceToday());
  return !d ? null : d.today ? d.n : 0;
}
function cardLastWeek(e) {
  const before = RaceCalc.prevWeek(weekInfo().id);
  if (e.me) return S.prevWk?.id === before ? Number(S.prevWk.pts) || 0 : 0;
  return e.prevWk === before ? Number(e.prevWkPts) || 0 : Number(S.rkHist?.[e.id]?.[before]) || 0;
}

function cardHeadHTML(e, rank, week) {
  // the whole dressed figure, large, on a patch of the sunflower field (2b); no figure yet: the picture large and one grey line
  const f = typeof figOf === 'function' && figOf(e);
  const pic = f ? `<div class="rc-hero"><span class="rc-fig">${Figure.figureSVG({ ...f, face: 'smile' })}</span></div>`
    : `<div class="rc-hero none">${avatarHTML(e, 'ra rc-av')}</div><small class="rc-nofig">${tx('cardNoFig')}</small>`;
  const g = gpOf(e), pills = [
    g ? `<span class="rc-pill">${GP[g]} ${tx('gp_' + g)}</span>` : '',
    raceRisers(week).includes(e.me ? S.pid : e.id) ? `<span class="rc-pill green">${tx('raceRiser')}</span>` : '',
    rank === 1 && e.points > 0 && week.filter(x => !x.bot).length > 1 ? `<span class="rc-pill gold">${tx('cardTop')}</span>` : '',
  ].filter(Boolean).join('');
  const why = (e.me ? perfectGift() : g) ? 'cardPfGift' : 'cardPfSteep';   // the oma/opa mark comes with "always PERFECT"
  const pf = e.perfect ? `<div class="rc-pf">${perfectSticker()}<small>${tx(why)}</small></div>` : '';
  // what the figure wears, each piece with why (figure/wardrobe.js figWornHTML, the avatars work; this card works without it;
  // its taps are its own document listener on [data-figpiece], the piece pop-up opens over this card)
  const worn = f && typeof figWornHTML === 'function' ? figWornHTML(e, !!e.me) : '';
  return `${pic}<div class="rc-who"><h2>${esc(e.name)}</h2>${pills ? `<span class="rc-pills">${pills}</span>` : ''}</div>${pf}${worn}`;
}
function cardGridHTML(e) {
  const today = cardToday(e);
  const box = (b, s) => `<div><b>${b}</b><small>${s}</small></div>`;
  return `<div class="rc-grid">${box(fmtN(e.points), tx('cardWeek'))}${box(today == null ? '–' : today > 0 ? '+' + fmtN(today) : '0', tx('cardToday'))}${box(fmtN(cardLastWeek(e)), tx('cardLast'))}</div>`;
}
function cardAllHTML(e, all) {
  const me = !!e.me, today = raceToday();
  const daily = me ? !!S.daily?.[today] : e.daily === today;
  const lines = [tx('cardRoute', !!e.sun, e.level), tx('cardStars', fmtN(all.stars || 0), fmtN(all.points || 0)), tx('cardDaily', daily)];
  const title = titleOf(e), prize = avTagOf(e);
  if (title) lines.push(title);
  if (prize) lines.push(prize);
  if (!me) {
    const p = presenceOf(e);
    if (p) lines.push(p.online ? tx('cardOnline') : tx('cardSeen', p.text));
    if (heartSeenShort(e.id)) lines.push(tx('cardHeartSeen'));
  }
  return `<div class="rc-h">${me ? tx('cardAllMe') : tx('cardAll', esc(e.name))}</div><div class="rc-list">${lines.map(l => `<div>${l}</div>`).join('')}</div>`;
}

function openRankCard(pid) {
  const p = cardPerson(pid);
  if (!p) return;
  const { e, all, week, rank } = p, me = !!e.me;
  if (!me && typeof isBlocked === 'function' && isBlocked(pid)) { if (circlesOn()) openPlayer(pid); return; }
  const mine = week.find(x => x.me);
  let gap = '', w = 'me';
  if (me) {
    const b = raceGoalBits(week);
    gap = `<div class="rc-gap"><div class="rc-goal"><span class="next">${b.ico}</span><span><b>${tx('cupToGo', fmtN(b.goal.need))}</b><small>${b.until}</small></span></div>${b.line ? `<small class="ok">${b.line}</small>` : ''}<button class="go" id="rcGo">${tx('racePlay')}</button></div>`;
  } else if (e.points > mine.points) {
    w = 'up';
    const need = e.points - mine.points, line = raceEnoughLine(need);
    gap = `<div class="rc-gap"><b>${tx('cardAhead', esc(e.name), fmtN(need))}</b>${line ? `<small class="ok">${line}</small>` : ''}<button class="go" id="rcGo">${tx('racePlay')}</button></div>`;
  } else {
    w = 'down';
    const n = cardToday(e);
    gap = `<div class="rc-gap"><b>${e.points === mine.points ? tx('cardEven', esc(e.name)) : tx('raceLead', fmtN(mine.points - e.points), esc(e.name))}</b>${n > 0 ? `<small>${tx('cardGot', fmtN(n))}</small>` : ''}</div>`;
  }
  const streak = me && typeof streakState === 'function' ? streakState().n : 0;
  const c = circlesOn() && typeof curCircle === 'function' ? curCircle() : null;
  const owner = !me && c && c.owner === S.pid && c.kind !== 'legacy';
  const links = [`<button class="link-btn" id="rcClose">${tx('close')}</button>`,
    ...(!me && circlesOn() ? [`<button class="link-btn" id="rcBlock">${tx('block')}</button>`, `<button class="link-btn" id="rcReport">${tx('report')}</button>`] : []),
    ...(owner ? [`<button class="link-btn" id="rcRemove">${tx('circleRemove')}</button>`] : [])].join('');
  openModal(`<div class="rank-card">${cardHeadHTML(e, rank, week)}${gap}${cardGridHTML(e)}
    ${streak > 0 ? `<div class="rc-streak">${tx('wbStreak', streak)}</div>` : ''}${cardAllHTML(e, all)}
    <div class="rc-foot">${me ? `<button class="big-btn play" id="rcDress"><span class="bb-text"><b>${tx('cardDress')}</b></span></button>`
      : `<button class="big-btn play" id="rcHeart"><span class="bb-text"><b>${tx('sendHeartLbl')} 💛</b></span></button>`}
    <div class="rc-links">${links}</div></div></div>`, true, null, 'rank-card-box');
  logEvt('card', { w });
  rkSeenCardDone();
  $('#rcClose').onclick = closeModal;
  if ($('#rcGo')) $('#rcGo').onclick = () => { logEvt('race_go', { g: 'card' }); closeModal(); startRoute(playSun()); };
  if ($('#rcHeart')) $('#rcHeart').onclick = () => { closeModal(); sendHeart(pid, e.name, null); };
  if ($('#rcDress')) $('#rcDress').onclick = () => { closeModal(); shopTab = 'avatars'; show('shop'); };
  if ($('#rcBlock')) $('#rcBlock').onclick = () => confirmBlock(pid, e.name);
  if ($('#rcReport')) $('#rcReport').onclick = () => openReport(pid, e.name, '');
  if ($('#rcRemove')) $('#rcRemove').onclick = async () => {
    if (await patchRoot(Circles.leaveWrite({ cid: curCircleId(), c, pid, by: S.pid }))) { await fetchCircleRanking(); closeModal(); renderRanking(); }
    else toast(tx('circleFail'));
  };
}
// a card was opened: the "tap someone" hint has done its job
function rkSeenCardDone() { if (S.rkSeen && S.rkSeen.card !== 2) { S.rkSeen.card = 2; save(); } }
