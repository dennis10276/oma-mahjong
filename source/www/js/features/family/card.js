// uses: core/*, lang, family/ranking.js, family/race.js, family/presence.js, family/hearts.js, figure/wardrobe.js, circles/screen.js, rewards/streak.js
/* Omajong — family/card: the card behind a tap on a ranking row or a figure on the track (2.02 H, the owner OK'd it
   2026-12-17: "Also clickable cards to see it all"). One card for everyone, top to bottom:
   1. the whole figure large (or the picture large, "Nog geen poppetje"), name, pills (👵 Oma / 👴 Opa, Stijger, #1 this
      week), PERFECT top left on the picture (a tap: the plaque), what the figure wears (figWornHTML, when the avatars work is in); a tall sheet (2b)
   2. between you and them: above you "X staat 15 pt voor je" + the tile's honest line + Speel; below you the lead (no Speel)
   3. three figures: this week, today, last week
   4. one line: route and level, stars, today's daily puzzle; a small line with last seen and heart seen when there is any
   5. a heart, then Sluiten · Blokkeren · Melden (and Verwijderen for a family's owner), as the circles card had them.
   My own card: 2 is the tile's goal with Speel, plus my day streak and "Poppetje aankleden".
   Everything comes from the score line the phone already has: no new reads. Kind rules: no red, no countdown, nothing about
   days missed. A blocked player gets only the small card to unblock or report. */
'use strict';

Object.assign(TEXT, {
  cardTop: ['🥇 #1 deze week', '🥇 #1 this week'],
  cardAhead: [(n, p) => `${n} staat ${p} pt voor je`, (n, p) => `${n} is ${p} pts ahead of you`],
  cardEven: [n => `Je staat gelijk met ${n}`, n => `You and ${n} are level`],
  cardGot: [n => `Vandaag al +${n} gehaald`, n => `Already +${n} today`],
  cardWeek: ['punten deze week', 'points this week'],
  cardToday: ['vandaag', 'today'],
  cardLast: ['vorige week', 'last week'],
  cardDaily: [d => `📅 ${d ? '✔' : 'nog niet'}`, d => `📅 ${d ? '✔' : 'not yet'}`],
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

// an earned avatar (never sold) as a pill: "🏆 <name>"
const cardPrize = e => { const it = typeof avatarItemByIcon === 'function' && avatarItemByIcon(e.avatar); return it && it.earnOnly ? `🏆 ${isEn() ? it.en : it.nl}` : ''; };
function cardHeadHTML(e, rank, week) {
  // the whole dressed figure, large, on a patch of the sunflower field (2b); no figure yet: the picture large and one grey line
  const f = typeof figOf === 'function' && figOf(e);
  const worn = f && typeof figWornHTML === 'function' ? figWornHTML(e, !!e.me) : '';
  // PERFECT sits in the top left corner of the picture (owner, 2026-12-17: "move to avatar on top", "lop left preferably");
  // a tap on it opens the plaque, which says why (the reason line under the name is gone)
  const onPic = e.perfect ? `<button class="pf-button rc-pfon" id="rcPerfect" aria-label="PERFECT · ${esc(e.name)}">${perfectSticker()}</button>` : '';
  const pic = f ? `<div class="rc-hero${worn ? ' with-worn' : ''}${onPic ? ' with-pf' : ''}"><span class="rc-fig">${Figure.figureSVG({ ...f, face: 'smile' })}</span>${onPic}</div>`
    : `<div class="rc-hero none${onPic ? ' with-pf' : ''}">${avatarHTML(e, 'ra rc-av')}${onPic}</div><small class="rc-nofig">${tx('cardNoFig')}</small>`;
  const g = gpOf(e), pills = [
    g ? `<span class="rc-pill">${GP[g]} ${tx('gp_' + g)}</span>` : '',
    raceRisers(week).includes(e.me ? S.pid : e.id) ? `<span class="rc-pill green">${tx('raceRiser')}</span>` : '',
    rank === 1 && e.points > 0 && week.filter(x => !x.bot).length > 1 ? `<span class="rc-pill gold">${tx('cardTop')}</span>` : '',
    titleOf(e) ? `<span class="rc-pill">${titleOf(e)}</span>` : '',
    cardPrize(e) ? `<span class="rc-pill gold">${cardPrize(e)}</span>` : '',
  ].filter(Boolean).join('');
  // what the figure wears, each piece with why (figure/wardrobe.js figWornHTML, the avatars work; this card works without it;
  // its taps are its own document listener on [data-figpiece], the piece pop-up opens over this card)
  return `${pic}<div class="rc-who"><h2>${esc(e.name)}</h2>${pills ? `<span class="rc-pills">${pills}</span>` : ''}</div>${worn}`;
}
function cardGridHTML(e) {
  const today = cardToday(e);
  const box = (b, s) => `<div><b>${b}</b><small>${s}</small></div>`;
  return `<div class="rc-grid">${box(fmtN(e.points), tx('cardWeek'))}${box(today == null ? '–' : today > 0 ? '+' + fmtN(today) : '0', tx('cardToday'))}${box(fmtN(cardLastWeek(e)), tx('cardLast'))}</div>`;
}
// the rest in one short line (route and level, stars, today's daily puzzle) and, only when there is something to say,
// one small line: playing now / last seen and "je hartje is gezien" (shorter card for the worn pieces, 2b)
function cardAllHTML(e, all) {
  const me = !!e.me, today = raceToday();
  const daily = me ? !!S.daily?.[today] : e.daily === today;
  // both routes once both are played (stLv/zLv, family/presence.js), else the one level as before
  const lv = all.stLv && all.zLv ? `⛰️ ${tx('levelWord', all.stLv)} · 🌻 ${tx('levelWord', all.zLv)}` : `${e.sun ? '🌻' : '⛰️'} ${tx('levelWord', e.level)}`;
  const facts = [lv, `⭐ ${fmtN(all.stars || 0)}`, tx('cardDaily', daily)];
  const more = [];
  if (!me) {
    const p = presenceOf(e);
    if (p) more.push(p.online ? tx('cardOnline') : tx('cardSeen', p.text));
    if (heartSeenShort(e.id)) more.push(tx('cardHeartSeen'));
  }
  return `<div class="rc-facts">${facts.join(' · ')}</div>${more.length ? `<div class="rc-more">${more.join(' · ')}</div>` : ''}`;
}

// extra (the "Ingehaald" news, family/passed.js; owner 2026-12-19: "Use the screen when you open an avatar from the
// ranking and make it from those"): { top: above the card, foot: under the heart, w: the event's word, bind() }
function openRankCard(pid, extra = {}) {
  const p = cardPerson(pid);
  if (!p) return false;
  const { e, all, week, rank } = p, me = !!e.me;
  if (!me && typeof isBlocked === 'function' && isBlocked(pid)) { if (circlesOn()) openPlayer(pid); return true; }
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
  openModal(`<div class="rank-card">${extra.top || ''}${cardHeadHTML(e, rank, week)}${gap}${cardGridHTML(e)}
    ${streak > 0 ? `<div class="rc-streak">${tx('wbStreak', streak)}</div>` : ''}${cardAllHTML(e, all)}
    <div class="rc-foot">${me ? `<button class="big-btn play" id="rcDress"><span class="bb-text"><b>${tx('cardDress')}</b></span></button>`
      : `<button class="big-btn play" id="rcHeart"><span class="bb-text"><b>${tx('sendHeartLbl')} 💛</b></span></button>`}${extra.foot || ''}
    <div class="rc-links">${links}</div></div></div>`, true, null, 'rank-card-box');
  logEvt('card', { w: extra.w || w });
  $('#rcClose').onclick = closeModal;
  if ($('#rcGo')) $('#rcGo').onclick = () => { logEvt('race_go', { g: 'card' }); closeModal(); startRoute(playSun()); };
  if ($('#rcPerfect')) $('#rcPerfect').onclick = () => showPerfectPlaque(e);   // the plaque says why (closing it ends there)
  if ($('#rcHeart')) $('#rcHeart').onclick = () => { closeModal(); sendHeart(pid, e.name, null); };
  if ($('#rcDress')) $('#rcDress').onclick = () => { closeModal(); shopTab = 'avatars'; show('shop'); };
  if ($('#rcBlock')) $('#rcBlock').onclick = () => confirmBlock(pid, e.name);
  if ($('#rcReport')) $('#rcReport').onclick = () => openReport(pid, e.name, '');
  if ($('#rcRemove')) $('#rcRemove').onclick = async () => {
    if (await patchRoot(Circles.leaveWrite({ cid: curCircleId(), c, pid, by: S.pid }))) { await fetchCircleRanking(); closeModal(); renderRanking(); }
    else toast(tx('circleFail'));
  };
  if (extra.bind) extra.bind(e);
  return true;
}
