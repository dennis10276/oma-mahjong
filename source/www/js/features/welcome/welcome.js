// uses: core/*, rules, lang, rewards/*, family/*, circles/screen, account, grandma, tips
/* Oma's Mahjong — welcome: ONE card on the first home visit of the day (2.02, part C of "players want to come back").
   It gathers what used to be separate pop-ups: the daily gift, hearts received, who passed you in the family,
   last week's result (with last week's points as this week's target), the streak and today's daily puzzle.
   Those pop-ups stay away when the card showed them. The other start-up pop-ups (seat number, sunny nudge,
   "70 or older?", the Google offer, the iPhone tip, pieces earned for the figure) keep their own pop-up, but at most ONE per app open, after
   the card, in OTHER_ORDER; the rest wait for the next open. Must-see notices (the move, a family link the
   player just tapped, the account login the game needs) are never held. Save: S.wbDay (the day the card showed). */
'use strict';

const WELCOME = Object.freeze({
  fromLevel: 2,       // not before level 2 (a new player has the intro and the first levels first)
  waitMs: 2500,       // how long the card waits for the online news (hearts, the family, last week) at most
  hearts: 3,          // heart rows at most (2 on a short screen); the others keep the hearts pop-up right after the card
  shortScreen: 700,   // px of height below which the card holds fewer heart rows
  tomorrowMs: 5 * 60000,   // how long the "Tomorrow: ..." line stays after the day's last thing
});
// the other start-up pop-ups, most important first: at most one per app open
const OTHER_ORDER = ['seat', 'joined', 'chal', 'famgoal', 'tester', 'playtest', 'fig', 'sun', 'oma', 'google', 'ios'];

Object.assign(TEXT, {
  wbHi: [(h, name) => (h < 6 ? 'Goedenacht' : h < 12 ? 'Goedemorgen' : h < 18 ? 'Goedemiddag' : 'Goedenavond') + (name ? ', ' + name : '') + '!',
    (h, name) => (h < 6 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + (name ? ', ' + name : '') + '!'],
  wbGift: ['Je cadeau van vandaag', "Today's gift"],
  wbGiftTap: ['Tik om te openen', 'Tap to open'],
  wbGiftGot: [n => `+${n} ${pl(n, 'munt', 'munten')}`, n => `+${n} ${pl(n, 'coin', 'coins')}`],
  giftDayN: [n => `Dag ${n}`, n => `Day ${n}`],
  wbHeartFrom: [n => `${n} stuurde je een hartje`, n => `${n} sent you a heart`],
  wbHeartsMore: [n => `En nog ${n} ${pl(n, 'hartje', 'hartjes')}: die zie je zo`, n => `And ${n} more ${pl(n, 'heart', 'hearts')}: you will see them next`],
  wbHeartBack: ['💛 Terug', '💛 Back'],
  wbHeartSent: ['💛✓', '💛✓'],
  wbPassedOne: [(n, lv) => `${n} haalde je in (level ${lv})`, (n, lv) => `${n} passed you (level ${lv})`],
  wbPassedMany: [n => `${n} familieleden haalden je in`, n => `${n} family members passed you`],
  wbPlace: [r => `Je staat nu ${r}e in de familie`, r => `You are now #${r} in the family`],
  wbWeekRank: [r => `Vorige week werd je #${r}`, r => `Last week you came #${r}`],
  wbWeekWon: ['👑 Je won vorige week!', '👑 You won last week!'],
  wbTarget: [p => `Jij, vorige week: ${p} punten. Haal je dat weer?`, p => `You, last week: ${p} points. Can you do it again?`],
  wbStreak: [n => `🔥 ${tx('daysInRow', n)}`, n => `🔥 ${tx('daysInRow', n)}`],
  wbDailyOpen: ['De dagpuzzel van vandaag wacht', "Today's daily puzzle is waiting"],
  wbDailyOpenShort: ['vandaag nog open', 'today still open'],
  wbDailyDone: ['Dagpuzzel van vandaag gehaald 👑', "Today's daily puzzle done 👑"],
  wbDaily: ['📅 Dagpuzzel', '📅 Daily puzzle'],
  wbTomorrow: ['Morgen: nieuw cadeau, nieuwe taken, nieuwe dagpuzzel.', 'Tomorrow: a new gift, new tasks, a new daily puzzle.'],
  // the streak (rewards/streak.js) and the daily screen
  streakOpen: [n => `🔥 ${n} · vandaag nog open`, n => `🔥 ${n} · today still open`],
  streakMile: [(n, c) => `${tx('daysInRow', n)}! +${c} 🪙`, (n, c) => `${tx('daysInRow', n)}! +${c} 🪙`],
  streakTitle: [(ico, name) => `Nieuwe bijnaam: ${ico} ${name}`, (ico, name) => `New nickname: ${ico} ${name}`],
  catchUpDay: ['nog in te halen', 'still to catch up'],
  catchUpYesterday: ['Haal gisteren in', 'Catch up yesterday'],
  catchUpDate: [(d, m) => `Haal ${d} ${m} in`, (d, m) => `Catch up ${d} ${m}`],
  how_streak7: ['7 dagen 🔥', '7 days 🔥'],
  how_streak30: ['30 dagen 🔥', '30 days 🔥'],
  how_streak100: ['100 dagen 🔥', '100 days 🔥'],
  titleHow: [h => `Deze bijnaam is niet te koop. Je krijgt hem met: ${h}`, h => `This nickname is not for sale. You get it with: ${h}`],
  // someone to beat when you play alone (family/ranking.js)
  ghostLastWeek: ['Jij, vorige week', 'You, last week'],
  ghostBest: ['Jouw beste week', 'Your best week'],
  prToGo: [n => `Nog ${n} punten tot je record`, n => `${n} points to your record`],
  prSmall: ['Je beste week ooit', 'Your best week ever'],
  // tasks (rewards/tasks.js)
  taskChip: [(d, n) => `Taken ${d}/${n}`, (d, n) => `Tasks ${d}/${n}`],
  taskChipChest: ['🎁 Kist', '🎁 Chest'],
  taskChipDone: ['Taken ✅', 'Tasks ✅'],
  task_heart: ['Stuur een hartje', 'Send a heart'],
  // small things on home
  sunNudgeWeek: ['Je winst op de zonnige route telt ook mee voor de week.', 'Your wins on the sunny route count for the week too.'],
  holdOpen: ['Intussen kun je dit spelen:', 'Meanwhile you can play:'],
  holdStars: [n => `⭐ ${n} ${pl(n, 'level', 'levels')} zonder 3 sterren`, n => `⭐ ${n} ${pl(n, 'level', 'levels')} without 3 stars`],
  holdSun: [n => `🌻 Zonnige route, level ${n}`, n => `🌻 Sunny route, level ${n}`],
  holdDaily: ['📅 De dagpuzzel', '📅 The daily puzzle'],
});

const Welcome = { open: false, other: false, waiting: new Set(), pending: false, tomorrowUntil: 0, award: [] };
const welcomeDue = () => S.wbDay !== todayKey() && !!S.seenIntro && topLevel() >= WELCOME.fromLevel && curScreen === 'home';
// the card is on screen, or will be: the gift, hearts, passed and last-week pop-ups wait for it
const welcomeOnScreen = () => !modalFree() && $('#modalBox').classList.contains('welcome-card');
function welcomeHolds() {
  if (Welcome.open && !welcomeOnScreen()) Welcome.open = false;   // another pop-up took its place (a family link): the card is over
  return Welcome.open || welcomeDue();
}
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- at most one other pop-up per app open ----------
const OTHER_FNS = {
  seat: () => { if (!S.seatNews || curScreen !== 'home' || !modalFree()) return false; showSeatNews(); return !modalFree(); },
  joined: () => { if (!joinNewsDue() || curScreen !== 'home' || !modalFree()) return false; return showJoinNews(); },   // (someone came in through my invite, circles/invite.js)
  chal: () => { if (!chalNewsDue() || curScreen !== 'home' || !modalFree()) return false; return showChalNews(); },   // (my challenge was played: circles/challenge.js)
  famgoal: () => { if (!famGoalChestDue() || curScreen !== 'home' || !modalFree()) return false; return showFamGoalChest(); },   // (the family week goal was reached last week)
  tester: () => { if (curScreen !== 'home' || !modalFree()) return false; maybeTesterThanks(); return !modalFree(); },   // (the testers' free Familiepas+, circles/screen.js)
  playtest: () => curScreen === 'home' && maybePlayTest(),   // (the test family to Google Play, circles/screen.js)
  fig: () => { if (typeof figNewsDue !== 'function' || !figNewsDue() || curScreen !== 'home' || !modalFree()) return false; showFigNews(figNewsTake(), () => renderHome()); return true; },   // (pieces earned for the figure, figure/news.js)
  sun: () => maybeSunNudge(),
  oma: () => { if (!omaAskDue() || curScreen !== 'home' || !modalFree()) return false; askOma(); return !modalFree(); },
  google: () => maybeOfferGoogle(),
  ios: () => iosHomeTip(),
};
function otherPopup(id) {
  if (Welcome.other) return false;
  if (welcomeHolds()) { Welcome.waiting.add(id); return false; }
  const shown = !!OTHER_FNS[id]();
  if (shown) { Welcome.other = true; Welcome.waiting.clear(); }
  return shown;
}
// after the card: the first one that is due, in OTHER_ORDER
function runWaiting() {
  for (const id of OTHER_ORDER) {
    if (!Welcome.waiting.has(id)) continue;
    Welcome.waiting.delete(id);
    if (otherPopup(id)) return;
  }
}

// ---------- the card ----------
async function welcomeReady() {
  const until = Date.now() + WELCOME.waitMs;
  await Promise.race([window.__mjBoot || Promise.resolve(), wait(WELCOME.waitMs)]);
  if (S.lastWeek) checkLastWeek();   // starts reading last week (it shows nothing while the card holds)
  while (Date.now() < until && (heartsBusy || (S.lastWeek && !lastWeekReady()))) await wait(100);
}
async function maybeWelcome() {
  if (!welcomeDue() || Welcome.open || Welcome.pending) return;
  Welcome.pending = true;
  try { await welcomeReady(); } finally { Welcome.pending = false; }
  if (!welcomeDue() || Welcome.open) return;
  if (!modalFree() || ($('#heartPop') && $('#heartPop').classList.contains('on'))) { setTimeout(maybeWelcome, 1200); return; }   // a must-see notice first
  openWelcome();
}

const row = (ico, main, sub = '', extra = '', cls = '') =>
  `<div class="wb-row${cls ? ' ' + cls : ''}"><span class="wb-ico">${ico}</span><span class="wb-txt"><b>${main}</b>${sub ? `<small>${sub}</small>` : ''}</span>${extra}</div>`;

function openWelcome() {
  const today = todayKey();
  S.wbDay = today;
  Welcome.open = true;
  // hearts (a postcard keeps its own pop-up, with the card's picture); senders past the card's rows keep the hearts
  // pop-up right after the card, so every message is read in full
  const max = innerHeight < WELCOME.shortScreen ? WELCOME.hearts - 1 : WELCOME.hearts;
  const plain = S.pendingHearts.filter(h => !h.pc), firstSenders = [...new Set(plain.map(h => h.from || h.name))].slice(0, max);
  const hearts = plain.filter(h => firstSenders.includes(h.from || h.name));
  S.pendingHearts = S.pendingHearts.filter(h => !hearts.includes(h));
  const laterSenders = new Set(S.pendingHearts.filter(h => !h.pc).map(h => h.from || h.name)).size;
  const passed = S.passedNews; S.passedNews = null;
  const lw = takeLastWeek();
  Welcome.award = lw ? lw.award : [];
  save();
  const parts = [];
  // the gift
  if (giftDue()) {
    const day = giftDayLabel();
    parts.push(`<button class="wb-row wb-gift" id="wbGift"><span class="wb-ico" id="wbGiftIco">🎁</span><span class="wb-txt"><b id="wbGiftMain">${tx('wbGift')}</b><small id="wbGiftSub">${day ? `🔥 ${day} · ` : ''}${tx('wbGiftTap')}</small></span></button>`);
  }
  // hearts received since last time, each with a heart back
  const senders = [...new Map(hearts.map(h => [h.from || h.name, h])).values()];
  if (senders.length) {
    markHeartsSeen(hearts); logHeartIn(hearts, 'welcome');
    senders.forEach(h => {
      const back = h.from && h.from !== S.pid && S.name && !isBlocked(h.from)
        ? `<button class="wb-btn${sentToday(h.from) ? ' sent' : ''}" data-back="${esc(h.from)}" data-name="${esc(h.name)}"${sentToday(h.from) ? ' disabled' : ''}>${tx(sentToday(h.from) ? 'wbHeartSent' : 'wbHeartBack')}</button>` : '';
      parts.push(row('💛', tx('wbHeartFrom', esc(h.name)), h.msg ? `“${esc(h.msg)}”` : '', back, 'wb-heart'));
    });
    if (laterSenders) parts.push(`<p class="wb-more">${tx('wbHeartsMore', laterSenders)}</p>`);
  }
  // who passed you
  if (passed && passed.by && passed.by.length) {
    const one = passed.by.length === 1, latest = new Map(onlineEntries('all').map(e => [e.id, e]));
    const lv = one ? (latest.get(passed.by[0].id) || passed.by[0]).level : 0;
    parts.push(row('🏃', one ? tx('wbPassedOne', esc(passed.by[0].name), lv) : tx('wbPassedMany', passed.by.length), tx('wbPlace', passed.rank)));
  }
  // last week: place, cup, and last week's points as this week's target
  if (lw) {
    const r = lw.result, cup = lw.tier ? `${lw.tier.ico} ${tx('lastWeekCup', '', cupName(lw.tier)).trim()}` : '';
    const main = r.wonWeek ? tx('wbWeekWon') : lw.family ? tx('wbWeekRank', r.myRank) : tx('lastWeekPoints', fmtN(r.myPts));
    parts.push(row('📅', main, [cup, tx('wbTarget', fmtN(r.myPts))].filter(Boolean).join('<br>'), '', 'wb-week'));
    if (lw.riser) parts.push(row('📈', riserLine(lw.riser).replace(/^📈 /, ''), '', '', 'wb-riser'));   // last week's Stijger (family/race.js)
  }
  // the streak and today's daily puzzle
  const st = streakState(), done = !!S.daily[today];
  parts.push(row(st.n >= 2 ? '🔥' : '📅', st.n >= 2 ? tx('wbStreak', st.n).replace(/^🔥 /, '') : tx(done ? 'wbDailyDone' : 'wbDailyOpen'),
    st.n >= 2 ? tx(done ? 'wbDailyDone' : 'wbDailyOpen') : '', '', 'wb-daily'));
  const play = $('#playLabel') ? $('#playLabel').textContent : '';
  openModal(`<h2 class="wb-hi">${esc(tx('wbHi', new Date().getHours(), S.name || ''))}</h2>
    <div class="wb-list">${parts.join('')}</div>
    <div class="btn-row wb-go"><button class="big-btn play" id="wbPlay"><span class="bb-text"><b>▶ ${tx('play')}</b><small>${esc(play)}</small></span></button>
    ${done ? '' : `<button class="big-btn gold" id="wbDaily"><span class="bb-text"><b>${tx('wbDaily')}</b></span></button>`}</div>
    <button class="link-btn" id="wbClose">${tx('close')}</button>`, true, () => finishWelcome(), 'welcome-card');
  if (senders.length) heartRain();
  const gift = $('#wbGift');
  if (gift) gift.onclick = () => {
    const coins = claimDailyGift();
    if (!coins) return;
    gift.classList.add('open'); gift.disabled = true;
    $('#wbGiftIco').textContent = '🪙';
    $('#wbGiftMain').textContent = tx('wbGiftGot', coins);
    $('#wbGiftSub').textContent = tx('giftEnjoy');
    Sound.trophy(); buzz([20, 40, 20, 40, 60]);
    const r = gift.getBoundingClientRect(); FX.emoji(r.left + 30, r.top + r.height / 2, ['🪙', '✨', '🎉'], 12);
  };
  document.querySelectorAll('#modalBox [data-back]').forEach(b => b.onclick = async () => {
    if (b.disabled || sentToday(b.dataset.back)) return;
    b.disabled = true;
    if (await doSendHeart(b.dataset.back, b.dataset.name, null, '', false)) {
      b.textContent = tx('wbHeartSent'); b.classList.add('sent');
      logEvt('heart_back');
    } else { b.disabled = false; toast(tx('heartFail')); }
  });
  Welcome.tap = 'close';
  $('#wbPlay').onclick = () => { Welcome.tap = 'play'; closeModal(); };
  if ($('#wbDaily')) $('#wbDaily').onclick = () => { Welcome.tap = 'daily'; closeModal(); };
  $('#wbClose').onclick = () => { Welcome.tap = 'close'; closeModal(); };
}
// the card closed (a button, a tap beside it, the back button): a gift not opened is not lost
function finishWelcome() {
  if (!Welcome.open) return;
  Welcome.open = false;
  const tap = Welcome.tap || 'close', award = Welcome.award;
  Welcome.award = [];
  const gift = claimDailyGift();
  if (gift) toast(tx('giftCoins', gift), 2400);
  logEvt('welcome', { tap });
  const go = () => {
    if (tap === 'play') return startRoute(playSun());
    if (tap === 'daily') return startDaily(todayKey());
    if (curScreen === 'home') { renderHome(); runWaiting(); }
  };
  // a week won: its trophy comes right after the card (part of last week's result)
  if (award.length) setTimeout(() => showTrophies(award, go), 0); else setTimeout(go, 0);
}

// ---------- "Tomorrow: ..." on home after the day's last thing ----------
// (win.js: leaving a win screen with Menu) the gift opened, the chest opened and today's daily won
function noteDayDone() {
  const today = todayKey();
  if (!giftDue() && S.tasks && S.tasks.date === today && S.tasks.chest && S.daily[today]) Welcome.tomorrowUntil = Date.now() + WELCOME.tomorrowMs;
}
function homeTomorrow() {
  if (Date.now() > Welcome.tomorrowUntil) return false;
  const el = tipEl('🌙', '', 'home-tip home-tomorrow');
  el.querySelector('.tip-txt b').textContent = tx('wbTomorrow');
  $('#homeTip').replaceWith(el); el.id = 'homeTip';
  return true;
}

// ---------- the home screen's parts of the day loop (core/screens.js renderHome) ----------
function renderDayLoop() {
  setTimeout(maybeWelcome, 900);
  // the daily button: the streak, "today still open" until today's is done
  const st = streakState(), done = !!S.daily[todayKey()], lbl = $('#dailyLabel');
  if (st.n >= 2 && lbl) {
    if (!done) lbl.innerHTML = `<span class="daily-streak">${tx('streakOpen', st.n)}</span>`;
    else lbl.insertAdjacentHTML('afterbegin', `<span class="daily-streak">🔥 ${st.n}</span> `);
  }
  // nobody to rank against: no "#1"
  const badge = $('#rankBadge');
  if (badge) badge.hidden = !onlineEntries('all').some(e => !e.bot);
}
