// uses: core/*, rules, lang, board, looks, trophies, rewards/*, family/*, circles/screen (familyWinPromo, showSeatNews, openCircles), figure/news
/* Oma's Mahjong — finishing a level: the win screen and the rewards that follow it. */
'use strict';

// ---------- winning ----------
/* 3 stars, one less for each help used: hint, shuffle, putting the tray back.
   (Planned: hints, shuffles and jokers bought in a shop; each bought joker used on a pair will cost a
   star too, a joker that finishes the level will not. Count them here, e.g. G.boughtJokersUsed.) */
// (the calm clock costs a star like a helper: PERFECT needs the ordinary clock, features/clock/clock.js)
const starsFor = G => Math.max(1, 3 - [G.usedHint, G.usedShuffle, G.rescued, G.clock && G.clock.calm].filter(Boolean).length - (G.boughtJokersUsed || 0));
let winFamilyRefresh = null;
addEventListener('resize', () => { if (winFamilyRefresh) winFamilyRefresh(); });

/* Once per save (S.momV 1), hotfix 2026-12-18. Until 1.0.1 the win screen promised the streak's extra gold pair on the
   sunny route too ("3 op rij · Extra gouden paar op level N"), but it only ever came on the steep route. The owner, 9 in
   a row on the sunny route: "I didn't get it also the past levels. I should get it." A save whose streak stands on a sunny
   win (3 or more in a row and nothing armed: a steep win would have armed its next level) gets the pair it was last
   promised on its next sunny level, and a gold pair's coins for each earlier promise of this streak. */
function streakMakeGood() {
  if (S.momV >= 1) return;
  S.momV = 1;
  const at = SHOP_RULES.winStreak.momentumAt, n = Number(S.winStreak) || 0, lv = sunLevel();
  if (n < at || lv < 2 || S.momentumLevel) { save(); return; }
  S.momentumLevel = lv; S.momentumSun = true;
  const missed = Math.min(n - at, lv - 2);   // earlier promises of this streak that fell on sunny levels already played
  if (missed > 0) {
    ShopEconomy.addCoins(S, missed * SHOP_RULES.coins.goldPair, { src: 'mompair' });
    setTimeout(() => toast(tx('momentumBack', missed, missed * SHOP_RULES.coins.goldPair), 4200), 1200);
  }
  logEvt('mom_back', { n: missed, lv });
  save();
}
function win() {
  if (G.winSettled) return;
  G.winSettled = true;
  if (G.mode === 'chal') return chalWin();   // (a challenge: its own result card, nothing counted: circles/challenge.js)
  syncClock(); G.tStart = 0;
  if (G.autoFin) autoBanner(false);
  const stars = starsFor(G);
  G.score += stars * RULES.score.perStar;
  endLevel('win', { st: stars });
  const rankBefore = myRank(undefined, 'all');
  const wkBefore = famWeekPts();   // (as my family sees them: family/lift.js)
  const today = todayKey(), daily = G.mode === 'daily', sun = !daily && !!G.o.sun;   // sun: the sunny route (grandma/grandma.js)
  const prevStars = daily ? S.daily[G.date] : sun ? sunStars(G.level) : mainLevelStars(G.level);
  const fresh = !G.film && !prevStars && (daily ? G.date === today : G.level === (sun ? sunLevel() : S.level));
  // daily tasks + statistics
  if (G.mode === 'level') taskProgress('levels'); else taskProgress('daily');
  if (stars === 3) taskProgress('stars3');
  if (!G.usedHint && !G.usedShuffle && !G.rescued && (toolsOpen() || toolsGone())) taskProgress('nohelp');
  delete S.fails[G.key];   // won: the next level starts without easier retries
  lossWon();               // (and without its best-try mark: features/loss/loss.js)
  clockWon();
  const streakResult = PrepBoard.stepWinStreak(S, { mode: G.mode, fresh, won: true });
  if (streakResult.changed) {
    S.bestWinStreak = Math.max(S.bestWinStreak || 0, S.winStreak);
    // the extra gold pair of a streak is for the next level of the route that was just played (hotfix 2026-12-18: the
    // sunny route was promised it on the win screen but never got it)
    if (streakResult.momentumArmed) { S.momentumLevel = G.level + 1; if (sun) S.momentumSun = true; else delete S.momentumSun; }
    else { delete S.momentumLevel; delete S.momentumSun; }
  }
  bumpStat('wins'); bumpStat('playSec', Math.round(G.elapsed));
  const winHour = new Date().getHours();
  if (winHour < 9) bumpStat('earlyWins');
  if (winHour >= 22) bumpStat('nightWins');
  if (sun) { const z = sunState(); z.pts[G.level] = Math.max(z.pts[G.level] || 0, G.score); }
  else if (G.mode === 'level') S.lvlPts[G.level] = Math.max(S.lvlPts[G.level] || 0, G.score);
  else S.dayPts[G.date] = Math.max(S.dayPts[G.date] || 0, G.score);
  let earnedCoins = 0;
  let weekReward = { ptAdded: 0, weekPts: wkBefore, unlockedCups: [] };
  if (!G.film) {
    const receipt = ShopEconomy.rewardWin(S, {
      mode: G.mode, level: G.level, date: G.date, today, fresh, stars, prevStars, boardCoins: G.boardCoins,
    });
    // a Daily of an earlier day this week still counts for the week once (WeekEconomy.dailyCounts)
    weekReward = WeekEconomy.awardWin(S, { mode: G.mode, fresh: daily ? !prevStars : fresh, date: G.date });
    earnedCoins = receipt.total + weekReward.cupCoins;
    if (weekReward.ptAdded) weekReward.ptAdded += liftWin(weekReward.ptAdded);   // (family/lift.js)
  }
  const wkAfter = famWeekPts();
  let streakPaid = [];
  if (sun) {
    const z = sunState();
    z.stars[G.level] = Math.max(prevStars, stars);
    if (G.level === z.level) z.level++;
  } else if (G.mode === 'level') {
    const legacyKey = 'L' + G.level;
    const starKey = G.level in S.stars || !(legacyKey in S.stars) ? G.level : legacyKey;
    S.stars[starKey] = Math.max(prevStars, stars);
    if (G.level === S.level) { S.level++; notePassedBaseline(false); }
  } else {
    const firstDaily = !S.daily[G.date];
    S.daily[G.date] = Math.max(S.daily[G.date] || 0, stars);
    streakPaid = streakOnDailyWin(G.date, firstDaily);   // 2.02: the day it was played, milestones (rewards/streak.js)
  }
  if (save()) clearCur();
  const rewards = [];
  ensureId();
  // the weekly challenge moves most, so its climb comes first; otherwise the all-time list
  const wkRankBefore = myRank(wkBefore, 'week'), wkRankAfter = myRank(wkAfter, 'week');
  const rankAfter = myRank(topLevel(), 'all');
  const climbMode = wkRankAfter < wkRankBefore ? 'week' : rankAfter < rankBefore ? 'all' : null;
  const overtaken = climbMode ? ranking(undefined, climbMode).slice(climbMode === 'week' ? wkRankAfter : rankAfter, climbMode === 'week' ? wkRankBefore : rankBefore) : [];
  const rankChange = climbMode ? `<p class="chase win-rank-up">${tx(climbMode === 'week' ? 'thisWeek' : 'allTime')} · ${tx('winRankUp', climbMode === 'week' ? wkRankBefore : rankBefore, climbMode === 'week' ? wkRankAfter : rankAfter)}${overtaken.length === 1 ? ' · ' + tx('passedOne', esc(overtaken[0].name)) : ''}</p>` : '';
  // the family is always on the win screen, so you see where everyone stands
  // the week box starts on the old standings and plays the climb once the stars are in (animateFamClimb)
  const famClimb = { oldRank: wkRankBefore, newRank: wkRankAfter, oldPts: wkBefore, newPts: wkAfter };
  const famBox = () => winSeatsRow(famHTML('week', ranking(wkAfter, 'week'), tx('famWeek'), true, true, wkRankAfter < wkRankBefore ? wkRankBefore : 0));   // (+ the free places: circles/invite.js)
  const famNow = famBox();
  const climbsInBox = famNow && wkAfter !== wkBefore;
  pushScore();
  adWin();
  const heartsP = Promise.race([fetchHearts({ queue: true }), new Promise(r => setTimeout(r, 2500))]);
  const standingsText = () => {
    const list = ranking(wkAfter, 'week'), rank = list.findIndex(e => e.me) + 1;
    const nextUp = list[rank - 2];
    // alone (no family yet) nothing stands here: "Elke puzzel telt mee voor jouw week!" said the same on every win (the owner 2026-12-19)
    return rankChange || (nextUp || list.length > 1 ? `<p class="chase">${nextUp ? tx('chase', rank, fmtN(nextUp.points - wkAfter + 1), nextUp.avatar + ' ' + esc(nextUp.name)) : tx('winLeading')}</p>` : '');
  };
  if (S.level >= RULES.tools.fromLevel && !S.toolsSeen) rewards.push({ type: 'tools' });
  const tr = newTrophies();
  if (tr.length) rewards.push({ type: 'trophies', list: tr });
  if (!G.film && figNewsDue()) rewards.push({ type: 'fig' });   // this win earned a piece for the figure (figure/news.js)
  const figNear = G.film || daily ? '' : figNearHTML(sun ? 'sun' : 'steep');   // or one is close
  const remindStep = G.film ? null : remindAfterWin({ daily, stars, sun, level: G.level });   // (features/remind: the reminder question, the Play review box)
  if (remindStep) rewards.push(remindStep);
  const mins = Math.floor(G.elapsed / 60), secs = Math.round(G.elapsed % 60);
  // the time only when it is a personal best on a level won before (2.02); the sound rises with first-try wins in a row
  const bestT = bestTime(!!prevStars);
  const backLv = exitBackLevel();   // she came here from a hard level after 3 losses: "Terug naar level N" first
  Sound.win(winStep(fresh && streakResult.changed)); FX.confetti(); buzz([30, 60, 30, 60, 60]);
  const title = G.mode === 'daily' ? tx('dailyWon') : winTitle();
  const extra = G.mode === 'daily' ? streakWinHTML(streakPaid) : stars < 3 ? `<p class="note">${tx(G.clock && G.clock.calm && !G.rescued && !G.usedHint && !G.usedShuffle ? 'calmStars' : G.rescued && !G.usedHint && !G.usedShuffle ? 'noRescueStars' : 'noHelpStars')}</p>` : '';
  const nextLevel = daily ? S.level : G.level + 1, nextSun = sun;
  const nextLbl = tx(nextSun ? 'nextSunLevel' : 'nextLevel', nextLevel);
  const cups = weekReward.unlockedCups.map(cup =>
    `<div class="win-cup-reached">${tx('cupReached', cup.ico, cup.id === 'pr' ? tx('weekPersonalBest') : cupName(cup), cup.coins)}</div>`).join('');
  const momentum = streakResult.momentumArmed ? `<div class="win-momentum">${tx('momentumReady', streakResult.winStreak, nextLevel)}</div>` : '';
  // 🎯 Daag iemand uit (circles/challenge.js), at most once a day; on that win screen it takes the family line's place
  // one button under the win: the family line first (start or fill a family, while that is free; features/circles), else
  // the challenge (circles/challenge.js). Each comes at most once a day, so the other shows on a later win.
  const famPromo = G.film ? '' : familyWinPromo();
  const chalBtn = G.film || famPromo ? '' : chalWinBtn({ stars, sun, daily });
  // this win passed a family member (in the week or the all-time list) who got no heart from me today: one line to send one (at most one per win screen)
  const passedPal = G.film || !climbMode ? null : overtaken.find(e => !e.me && !e.bot && e.id && !sentToday(e.id) && !isBlocked(e.id));
  const heartLine = passedPal ? `<div class="win-heart" id="wHeart"><span>${tx('winHeartQ', esc(passedPal.name))}</span><button class="heart-btn" id="wHeartBtn" data-pid="${esc(passedPal.id)}" data-name="${esc(passedPal.name)}" aria-label="${tx('sendHeartLbl')}">💛</button></div>` : '';
  setTimeout(() => {
    openModal(`<h2>${title}</h2>
      <div class="stars"><span class="st">★</span><span class="st">★</span><span class="st">★</span></div>
      <div class="win-stats"><div class="win-payout"><b>+${earnedCoins} 🪙 · +${weekReward.ptAdded} pt</b></div>${bestT ? `<div class="win-time">${tx('timeWord')}<b>${mins}:${pad(secs)}</b> · ${tx('winBestTime')}</div>` : ''}</div>
      <div class="perfect" id="wPerfect">${stars === 3 && !sun ? tx('perfect') : ''}</div>
      ${cups}${momentum}${extra}<div id="wStanding"${climbsInBox && climbMode === 'week' ? ' class="wait"' : ''}>${standingsText()}</div>${heartLine}<div id="wFamily">${famNow}</div>
      ${chalBtn}${famPromo}${figNear}
      <div class="goal" id="wGoal"></div>
      ${backLv ? `<button class="big-btn play pulse" id="wBack"><span class="bb-text"><b>⛰️ ${tx('lossBack', backLv)}</b></span></button>` : ''}
      ${adNoteHTML()}<button class="big-btn play${backLv ? '' : ' pulse'}" id="wNext"><span class="bb-text"><b>${nextLbl}</b></span></button>
      <div class="win-links">${famNow ? '' : `<button class="btn2 win-link" id="wRanking">${tx('winRankBtn')}</button>`}${daily ? `<button class="btn2 win-link" id="wCalendar">📅 ${tx('dailyCalendar')}</button>` : ''}<button class="btn2 win-link" id="wMenu">${tx('winMenuBtn')}</button></div>`, false, null, 'compact');
    renderGoal($('#wGoal'));
    if (streakPaid.length) setTimeout(streakWinFx, 450 + stars * 420 + 300);
    const familyNode = $('#wFamily');
    const bindHearts = () => {
      [...familyNode.querySelectorAll('.heart-btn'), $('#wHeartBtn')].filter(Boolean).forEach(btn => btn.onclick = () => {
        const height = parseFloat(getComputedStyle($('#modalBox')).height), resume = keepModal();
        sendHeart(btn.dataset.pid, btn.dataset.name, btn, { height, restore: () => { resume(); winFamilyRefresh(); } });
      });
      // the family box is the way to the full ranking (no separate link under it)
      const title = familyNode.querySelector('.fam-title');
      if (title) { title.classList.add('go'); title.onclick = () => go('ranking'); }
    };
    let climbing = climbsInBox, refreshLater = false, stopClimb = null;
    winFamilyRefresh = () => {
      if (!$('#wNext') || $('#wFamily') !== familyNode) return;
      if (climbing) { refreshLater = true; return; }   // new online data waits until the climb has played
      familyNode.innerHTML = famBox();
      $('#wStanding').innerHTML = standingsText();
      bindHearts();
    };
    bindHearts();
    if (climbing) {
      const box = familyNode.querySelector('.fam-box');
      // set the old places at once (no flash of the new order), play after the stars
      let play = null;
      familyNode.classList.add('climbing');
      stopClimb = animateFamClimb(box, famClimb, () => {
        climbing = false; familyNode.classList.remove('climbing'); $('#wStanding')?.classList.remove('wait');
        if (refreshLater && winFamilyRefresh) setTimeout(winFamilyRefresh, 1200);   // after the glow
      }, go => play = go);
      setTimeout(() => play && play(), 450 + stars * 420 + 350);
    }
    fetchOnline().then(winFamilyRefresh);
    const sts = document.querySelectorAll('.stars .st');
    for (let i = 0; i < stars; i++) setTimeout(() => {
      sts[i].classList.add('on'); Sound.star(i); buzz(20);
      const c = centerOf(sts[i]); FX.burst(c.x, c.y, 26, true);
      FX.emoji(c.x, c.y, themeFx().star, 5);   // (every tile theme its own puff: THEME_FX, looks/looks.js)
    }, 450 + i * 420);
    const perfectEl = $('#wPerfect');
    if (stars === 3 && !sun) setTimeout(() => { perfectEl.classList.add('on'); Sound.perfect(); }, 450 + 3 * 420 + 150);
    const go = (dest) => {
      if (dest === 'back') exitBackUsed();
      winFamilyRefresh = null;
      if (stopClimb) stopClimb();
      closeModal();
      const finish = () => {
        if (updateReady) {   // a new version is waiting: switch now, then carry on where we were going
          S.afterUpdate = dest === 'next' ? { level: nextLevel, sun: nextSun || undefined } : dest === 'back' ? { level: backLv } : { show: dest === 'calendar' ? 'daily' : ['ranking', 'family', 'plus', 'invite', 'newfam'].includes(dest) ? 'ranking' : 'home', ...(dest === 'chal' ? { chal: 1 } : {}) };
          save(); updateReady = false; toast(tx('newVersion'), 1500);
          return setTimeout(() => location.reload(), 900);
        }
        if (dest === 'next') startRoute(nextSun, nextLevel);
        else if (dest === 'back') startLevel(backLv);
        else if (dest === 'family') { show('ranking'); openCircles(); }
        else if (dest === 'invite') { show('ranking'); const cid = curCircleId(); shareInvite(cid, circleData.list[cid]); }   // (the free places in the family box)
        else if (dest === 'newfam') { show('ranking'); startCircle(); }   // (Maak ook je eigen familie, circles/invite.js)
        else if (dest === 'chal' && S.chalPend) chalSend(S.chalPend);   // (the challenge sheet, circles/challenge.js)
        else if (dest === 'plus') { show('ranking'); openPlusPromo('win'); }   // (the Familiepas+ screen, circles/screen.js)
        else show(dest === 'calendar' ? 'daily' : dest === 'ranking' ? 'ranking' : 'home');
      };
      heartsP.then(() => {
        const all = S.pendingHearts;
        if (all.length) { S.pendingHearts = []; save(); rewards.unshift({ type: 'hearts', list: all }); }
        // the win just took one of the first 500 places (features/circles syncCircles): say so now, not at the next start
        if (S.seatNews && circlesOn()) rewards.push({ type: 'seat' });
        // after level 1 every way out of the win screen first asks for a name (owner, 2026-11-27)
        const after = () => adBeforeNext(dest, finish);   // an ad, at most one per 3 wins, only on "next level" (features/ads)
        if (needsName()) askName(() => runRewards(rewards, after)); else runRewards(rewards, after);
      });
    };
    if (climbMode && !climbsInBox) familyNode.querySelector('.me')?.classList.add('win-rank-rise');
    if ($('#wRanking')) $('#wRanking').onclick = () => go('ranking');
    if (backLv) $('#wBack').onclick = () => go('back');
    if ($('#wChal')) $('#wChal').onclick = () => go('chal');
    if ($('#wFamPromo')) $('#wFamPromo').onclick = () => go({ plus: 'plus', new: 'newfam' }[$('#wFamPromo').dataset.go] || 'family');
    $('#wFamily').addEventListener('click', ev => { if (ev.target.closest('#wSeatsInvite')) { logEvt('seats_invite', { at: 'win' }); go('invite'); } });   // (the box is drawn again after the climb: one listener on its holder)
    $('#wNext').onclick = () => go('next');
    $('#wMenu').onclick = () => { noteDayDone(); go('menu'); };   // (features/welcome: "Morgen: ..." on home)
    if (daily) $('#wCalendar').onclick = () => go('calendar');
  }, 700);
}

function runRewards(queue, then) {
  const r = queue.shift();
  if (!r) return then();
  const next = () => runRewards(queue, then);
  if (r.type === 'hearts') showHearts(r.list, next);
  else if (r.type === 'rank') { if (!S.name) askName(() => showClimb(r.from, r.to, next, r.mode)); else showClimb(r.from, r.to, next, r.mode); }
  else if (r.type === 'tools') showToolsUnlock(next);
  else if (r.type === 'trophies') showTrophies(r.list, next);
  else if (r.type === 'seat') showSeatNews(next);
  else if (r.type === 'fig') showFigNews(figNewsTake(), next);
  else if (r.type === 'remind') r.run(next);
}
function showToolsUnlock(then) {
  S.toolsSeen = true; save();
  Sound.unlock(); FX.confetti(); buzz([20, 40, 20, 40, 40]);
  openModal(`<h2>${tx('toolsNew')}</h2>
    <div class="tools-new"><span>👁️</span><span>↩️</span></div>
    <p>${tx('toolsText')}</p>
    <p class="note">${tx('toolsNote')}</p>
    <button class="big-btn play" id="tlOk"><span class="bb-text"><b>${tx('top')}</b></span></button>`, false);
  $('#tlOk').onclick = () => { closeModal(); then(); };
}
function showTrophies(list, then) {
  Sound.trophy(); FX.confetti(); buzz([20, 40, 20, 40, 60]);
  openModal(`<h2>${tx('newTrophies', list.length)}</h2>
    <div class="tr-new">${list.map(t => `<div class="trn"><span>${t.ico}</span><div><b>${t.name}</b><small>${t.desc}</small></div></div>`).join('')}</div>
    <button class="big-btn play" id="trOk"><span class="bb-text"><b>${tx('hooray')}</b></span></button>
    <button class="link-btn" id="trSee">${tx('seeCabinet')}</button>`, false);
  $('#trOk').onclick = () => { closeModal(); then(); };
  $('#trSee').onclick = () => { closeModal(); show('trophies'); };
}


/* The win title (the owner 2026-12-19 on "Geweldig, oma!" for every player: "Do something"): a random praise, where the
   personal one says who won: "Geweldig, oma!" / "Geweldig, opa!" only with the oma/opa mark (grandma/grandma.js gpOf),
   else the player's name, and without a name just "Geweldig!". */
function winTitle() {
  const list = tx('winTitles'), k = Math.floor(Math.random() * (list.length + 1));
  if (k < list.length) return list[k];
  const gp = gpOf(S), name = (S.name || '').trim();
  return gp ? tx('winTitleGp_' + gp) : name ? tx('winTitleName', esc(name)) : tx('winTitlePlain');
}
