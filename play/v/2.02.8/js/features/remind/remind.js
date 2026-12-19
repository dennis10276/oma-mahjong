// uses: core/*, rules, lang, rewards/streak, family/week, family/ranking, telemetry, screens (openModal), Android bridge (MainActivity.java)
/* Oma's Mahjong — remind: reminders the player asks for (2.02, Android only, step one).

   No server and no push service: the app plans a few local notifications itself and hands them to Android
   (window.Android.remindSet, MainActivity -> Reminders.java -> WorkManager), which shows them at their time.
   The plan is made again whenever something changes (opening the app, a daily win, a switch in Settings, putting the
   app away), so opening the game always starts the chain afresh: 3 daily reminders on days the daily puzzle is not
   done, then 3 weekly ones, then silence until the player opens the game again. Nothing is checked online when one
   fires; Android shows what was planned, and skips it while the game is on screen.

   The rules (hard limits from the review, 2.02 ground rules):
   - opt-in, asked after a daily win from the second day the player plays, at most three times (REMIND_RULES.ask);
     "Niet nu" only waits, her own switch-off in the Seintjes pop-up is final
   - at most one a day, at the time the player usually starts playing (REMIND_RULES.play); between 21:00 and 9:00 only
     for someone who often plays at that hour herself (owner 2026-12-19: "When someone playts a lot in this time it
     should remind them still")
   - plain texts: no countdowns, no guilt, no loss; the family week one says only what the app knew at the last visit
   Save: S.remind = { asked, asks: <times asked>, askDay: <day of the last ask>, quit: 1 once she switched them off
   herself, on, daily, week, opens: [hours of the last ten opens], plays: [[play day, minute of its first game | null,
   the hours it had games in (bits 0-23)], the last 14 play days; a play day runs from 4:00 to 4:00], first: <first day seen>, auto: 1 once sent to
   the phone's Autostart screen, rev: 1 once the Play review box was asked for }.
   Events: remind { a: ask|yes|no|step|step_ok|home|auto|sched|open|off, rk: daily|week, n }.

   The top part (Remind) is plain logic, also loaded by Node tests (tests/t_remind_plan.js). */
'use strict';

const Remind = (() => {
  const REMIND_RULES = Object.freeze({
    daily: 3,            // daily reminders, on days the daily puzzle is not done
    weekly: 3,           // then one a week this many times, then nothing
    max: 6,              // never more planned than this
    hourMin: 9,          // the night: nothing before 9:00 ...
    hourMax: 20,         // ... and nothing after 20:59 (the last time is 20:45), unless the player is up then herself:
    // an hour is hers when she started games in it on at least `upDays` of her last play days (usualUp; the owner,
    // 2026-12-19: "When someone playts a lot in this time it should remind them still"). The server's passed seintjes
    // use the same hours (push/<pid>/up).
    defaultHour: 10,     // before the game knows when the player plays
    ring: 10,            // (fallback for saves from before play times: the most common hour of this many last opens)
    // The time of a reminder (owner, 2026-12-19: "The seintjes should be pushed more on their normal play time not when
    // they decide"): the time the player really starts playing, learned from the first game of each day (days: the last
    // this many play days). The busiest spot wins (the most first games within `near` minutes of each other, a tie: the
    // most recent), its middle game sets the time, rounded down to `step` minutes. A first game that starts within
    // `tapMin` minutes of a tap on a reminder does not count (it would teach the reminder its own time). No hour of her
    // own to pick any more (the Eerder/Later buttons of 2.02 are gone; a saved `hour` is ignored).
    play: Object.freeze({ days: 14, near: 60, step: 15, tapMin: 30, dayFrom: 4, upDays: 2 }),
    aheadH: 2,           // today's reminder only when the hour is at least this far away (not right after a visit)
    streakFrom: 2,       // mention the streak from this many days
    weekHour: 18,        // the family week one: Sunday at this hour
    weekGap: 60,         // ... not sent when the player is further behind than this (out of reach only discourages)
    // how a reminder looks on the phone, for apps that can take a look from the game (Android.remindLook, from the
    // 1.0 app): {} = the app's built-in look (the Oma's Mahjong card). { style: 'chat' | 'plain', daily: '#RRGGBB',
    // week: '#RRGGBB', small, large, pic, picWeek: base64 pictures }: see Reminders.java. me: true = the player's own
    // avatar (the emoji or the head of the figure) is the large picture. Changing it here changes it on every phone
    // at its next game update, without a new app.
    // The owner's choice (2026-12-17, after seeing the card with his avatar and the chat style side by side, on the
    // picture top left of the chat style): "Show no notification icon only the app icon here no avatar". So: the
    // chat style, whose picture top left is the app logo in colour; the tiles and the game's button come inside the
    // message as a picture. { me: true } = the card with the player's avatar and the logo as its badge;
    // { style: 'chat', me: true } = the chat style with the avatar top left. style 'chat-bare' = the message with
    // the picture, without a chat picture top left (the test app's button D).
    // tiles: true (owner, same evening, after trying it on his own phone: "use the tiles the players uses in game")
    // = the picture shows five tiles of the player's own tile set, tile colour and background (remindTilesPic),
    // handed over as `pic`. style 'bare' = the plain look without the logo on the right, for phones that put the
    // app's own icon top left themselves (the test app's button C).
    // Any other look, later (owner: "Lets make to APK so that we can switch to any popup but need no new app
    // install. Only live updates"): an app with cap "remindArt" shows a planned reminder as the game's own pictures
    // when its plan item carries `art` (closed) and/or `artBig` (opened), base64 pictures drawn here. Not used yet.
    // Then, on his own phone, where the phone itself draws the app's icon small on the corner of the big picture
    // ("The small icon in the big icon should go away": no app can do that): "Then in B make the big icon your own
    // avatar and the small the app icon." So the DEFAULT: the chat style, the player's own avatar as the big picture
    // (me), the tiles and the home screen's Dagpuzzel row as the picture in the message (tiles). The small one is the
    // phone's: the app icon in colour on phones that draw it there, the bell on the others.
    look: Object.freeze(typeof window !== 'undefined' && window.__remindLook || { style: 'chat', me: true, tiles: true }),
    // another look for the phones of one maker (Android.caps().maker, e.g. { xiaomi: { style: 'chat-bare', tiles: true } }:
    // the message without a chat picture of its own, the test app's button D). None now: one look everywhere.
    lookBy: Object.freeze(typeof window !== 'undefined' && window.__remindLookBy || {}),
    // The question "Een seintje?" comes up to three times (owner, 2026-12-17: "Can we softforce to turn on permissions
    // as much as possible?", and his OK on: day two, a streak of 3, a streak of 7, with "Niet nu"): the first after a
    // daily win from the second day, the next ones after a daily win with a streak worth keeping, never within
    // gapDays of the last one, never after she said yes or switched the reminders off herself. Then it stops.
    ask: Object.freeze({ max: 3, streak: Object.freeze([0, 3, 7]), gapDays: 2 }),
  });
  const R = REMIND_RULES;
  // texts are fixed at planning time, in the player's language (nl, en)
  const T = {
    // The owner's words (2026-12-17): "Say: Nieuwe dagpuzzel. Verlies je reeks van 5 dagen niet!". A folded reminder
    // is ONE row, and with a picture beside it his phone cut that sentence at "Hij sta..." (owner: "Make sure to fit
    // a full message there"). So the line is short enough for that row (about 24 letters); the streak is the game's
    // own flame with the number of days. The title is short too: with "Nieuwe dagpuzzel" as the title his phone put
    // dots beside it in the folded row ("Folded I see ... Next to dagpuzzel. Can that go away?"); "Dagpuzzel" with
    // the flower was whole there, so "new" moved into the line.
    dailyTitle: ['Dagpuzzel 🌻', 'Daily puzzle 🌻'],
    streak: [n => `Verlies je reeks niet! 🔥${n}`, n => `Keep your streak! 🔥${n}`],
    noStreak: ['Er staat een nieuwe klaar.', 'A new one is ready.'],
    weeklyTitle: ['Dagpuzzels 🌻', 'Daily puzzles 🌻'],
    weekly: ['Er staan 7 nieuwe klaar.', '7 new ones are ready.'],
    weekTitle: ['Familieweek 🏆', 'Family week 🏆'],
    weekBehind: [(n, who) => `Vanavond eindigt de week. Bij je laatste bezoek stond je ${n} punten achter ${who}.`,
      (n, who) => `The week ends tonight. At your last visit you were ${n} points behind ${who}.`],
    // the word on the button under the reminder (it does what a tap on the reminder does)
    go: ['Nu spelen', 'Play now'], goWeek: ['Ranglijst bekijken', 'See the ranking'],
    weekLead: ['Vanavond eindigt de week. Bij je laatste bezoek stond je bovenaan.', 'The week ends tonight. At your last visit you were in first place.'],
  };
  const pad2 = n => String(n).padStart(2, '0');
  const dayKey = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const atHour = (d, k, h, m = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + k, h, m, 0, 0);
  const atMin = (d, k, min) => atHour(d, k, Math.floor(min / 60), min % 60);
  const clampH = h => Math.max(R.hourMin, Math.min(R.hourMax, Math.round(h)));
  const clampM = m => Math.max(R.hourMin * 60, Math.min(R.hourMax * 60 + 60 - R.play.step, m));
  const night = h => h < R.hourMin || h > R.hourMax;
  // a play day starts at 4:00 (a night owl's game after midnight still belongs to her evening)
  const playDay = now => dayKey(new Date(now - R.play.dayFrom * 36e5));
  const shift = m => (m - R.play.dayFrom * 60 + 1440) % 1440, unshift = m => (m + R.play.dayFrom * 60) % 1440;
  // the week as the game counts it (family/week.js weekInfo): Monday's day key
  const weekId = d => dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)));

  // the hours the player is up and playing: bit h set when she started games in hour h on at least upDays play days
  function usualUp(r) {
    const count = new Array(24).fill(0);
    for (const p of (r && Array.isArray(r.plays) ? r.plays : [])) {
      const mask = Array.isArray(p) && Number.isInteger(p[2]) ? p[2] : Array.isArray(p) && Number.isFinite(p[1]) ? 1 << Math.floor(p[1] / 60) : 0;
      for (let h = 0; h < 24; h++) if (mask & (1 << h)) count[h]++;
    }
    return count.reduce((m, c, h) => c >= R.play.upDays ? m | (1 << h) : m, 0);
  }
  // the time the player usually starts playing, in minutes after midnight (REMIND_RULES.play): within 9:00-20:45,
  // or in the night when that is an hour she is up herself (usualUp)
  function usualMin(r) {
    const P = R.play;
    const ms = (r && Array.isArray(r.plays) ? r.plays : []).map(p => Array.isArray(p) ? p[1] : null).filter(Number.isFinite).map(shift);
    if (!ms.length) return usualHour(r) * 60;
    const close = c => ms.filter(x => Math.abs(x - c) <= P.near);
    let best = ms[ms.length - 1];
    for (let i = ms.length - 1; i >= 0; i--) if (close(ms[i]).length > close(best).length) best = ms[i];
    const near = close(best).sort((a, b) => a - b);
    const m = unshift(Math.floor(near[(near.length - 1) >> 1] / P.step) * P.step);
    return night(Math.floor(m / 60)) && !(usualUp(r) & (1 << Math.floor(m / 60))) ? clampM(m) : m;
  }
  // before any play time is known: the most common hour of the last opens (a tie: the most recent), within 9-20
  function usualHour(r) {
    const opens = (r && Array.isArray(r.opens) ? r.opens : []).filter(Number.isFinite);
    if (!opens.length) return R.defaultHour;
    const count = {};
    opens.forEach(h => count[h] = (count[h] || 0) + 1);
    let best = opens[opens.length - 1];
    for (let i = opens.length - 1; i >= 0; i--) if (count[opens[i]] > count[best]) best = opens[i];
    return clampH(best);
  }
  // an app open at this time: its hour joins the ring of the last ten
  function noteOpen(r, now) {
    r = { ...(r || {}) };
    const d = new Date(now);
    r.opens = [...(Array.isArray(r.opens) ? r.opens : []), d.getHours()].slice(-R.ring);
    if (!r.first) r.first = dayKey(d);
    return r;
  }
  // a game starts: the first one of the play day gives that day's play time (none when it came right after a tap on a
  // reminder); every game marks its hour (usualUp). The same object back when nothing new was learned.
  function notePlay(r, now, tapAt) {
    r = r || {};
    const d = new Date(now), day = playDay(now), bit = 1 << d.getHours();
    const plays = (Array.isArray(r.plays) ? r.plays : []).filter(p => Array.isArray(p) && typeof p[0] === 'string');
    const i = plays.findIndex(p => p[0] === day);
    if (i >= 0) {
      const mask = Number.isInteger(plays[i][2]) ? plays[i][2] : 0;
      if (mask & bit) return r;
      const p = [...plays]; p[i] = [plays[i][0], plays[i][1], mask | bit];
      return { ...r, plays: p };
    }
    r = { ...r };
    const tapped = Number.isFinite(tapAt) && now >= tapAt && now - tapAt < R.play.tapMin * 60000;
    r.plays = [...plays, [day, tapped ? null : d.getHours() * 60 + d.getMinutes(), bit]].slice(-R.play.days);
    return r;
  }
  // how often the question came already (a save from before 2.02's three asks only knows "asked")
  const askCount = r => !r ? 0 : Number.isInteger(r.asks) ? r.asks : r.asked ? 1 : 0;
  const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
  // ask after a daily win: the first time never on the first day the player plays; later only with a streak worth
  // keeping (REMIND_RULES.ask); never once it is on, she switched it off herself (quit) or it was asked max times
  function askDue({ remind, done, since, today, streak }) {
    const r = remind || {}, n = askCount(r);
    if (r.on || r.quit || n >= R.ask.max) return false;
    if (n > 0) {
      if ((streak | 0) < R.ask.streak[n]) return false;
      return !(typeof r.askDay === 'string' && r.askDay.length === 10) || daysBetween(r.askDay, today) >= R.ask.gapDays;
    }
    const before = k => typeof k === 'string' && k.length === 10 && k < today;
    return before(r.first) || before(since) || Object.keys(done || {}).some(k => before(k) && done[k]);
  }

  /* The notifications to hand to Android. st = { remind: S.remind, lang: 'nl'|'en', done: S.daily, streak: streak()
     now, fam: null | { wk: week id, lead, gap, name } (the family week standing the app knew, only when someone else
     played this week) }. Returns [{ id, at, kind: daily|weekly|week, title, text, open: daily|ranking, go: the button's word }]. */
  function plan(st, now) {
    const r = st && st.remind;
    if (!r || !r.on || (!r.daily && !r.week)) return [];
    const L = st.lang === 'en' ? 1 : 0, t = k => T[k][L];
    const today = new Date(now), m = usualMin(r), done = st.done || {};
    const items = [];
    if (r.daily) {
      let last = null;
      for (let k = 0; k < 14 && items.length < R.daily; k++) {
        const at = atMin(today, k, m);
        if (at.getTime() < now + R.aheadH * 36e5) continue;
        if (done[dayKey(at)]) continue;
        // the streak is still alive on that day only when nothing was missed in between:
        // today (before playing it) or tomorrow when today is done
        const alive = (k === 0 || (k === 1 && done[dayKey(today)])) && (st.streak || 0) >= R.streakFrom;
        items.push({ at: at.getTime(), kind: 'daily', title: t('dailyTitle'), text: alive ? T.streak[L](st.streak) : t('noStreak'), open: 'daily', go: t('go') });
        last = { k };
      }
      if (last) for (let w = 1; w <= R.weekly; w++) {
        const at = atMin(today, last.k + 7 * w, m);
        items.push({ at: at.getTime(), kind: 'weekly', title: t('weeklyTitle'), text: t('weekly'), open: 'daily', go: t('go') });
      }
    }
    const f = st.fam;
    if (r.week && f && f.wk === weekId(today) && (f.lead || (Number(f.gap) >= 0 && Number(f.gap) <= R.weekGap))) {
      const sunday = atHour(today, (7 - today.getDay()) % 7, R.weekHour);
      if (sunday.getTime() > now) {
        const who = String(f.name || '').slice(0, 24);
        const text = f.lead ? t('weekLead') : T.weekBehind[L](Math.round(f.gap), who);
        const same = dayKey(sunday);
        for (let i = items.length - 1; i >= 0; i--) if (dayKey(new Date(items[i].at)) === same) items.splice(i, 1);
        items.push({ at: sunday.getTime(), kind: 'week', title: t('weekTitle'), text, open: 'ranking', go: t('goWeek') });
      }
    }
    items.sort((a, b) => a.at - b.at);
    return items.slice(0, R.max).map((x, i) => ({ id: i + 1, ...x }));
  }

  const api = { REMIND_RULES, plan, usualMin, usualUp, usualHour, noteOpen, notePlay, askDue, askCount, weekId, dayKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  return api;
})();

// ---------------------------------------------------------------------------------------------------------------
// In the game (the browser part; Node tests only load the planner above)
if (typeof window !== 'undefined' && typeof TEXT !== 'undefined') {
  Object.assign(TEXT, {
    remAskTitle: ['Een seintje?', 'A little reminder?'],
    remAskText: ['Zal ik je een seintje geven als de nieuwe dagpuzzel klaarstaat?', 'Shall I let you know when the new daily puzzle is ready?'],
    remAskNote: ['Hooguit één per dag. Uitzetten kan altijd bij Instellingen.', 'At most one a day. You can always switch it off in Settings.'],
    remYes: ['Ja, graag', 'Yes, please'],
    remNo: ['Niet nu', 'Not now'],
    remAskTitleStreak: [n => `🔥 ${tx('daysInRow', n)}!`, n => `🔥 ${tx('daysInRow', n)}!`],
    remAskTextStreak: ['Zal ik je een seintje geven, zodat je je reeks niet kwijtraakt?', 'Shall I send you a reminder, so you do not lose your streak?'],
    remAskNoteLast: ['Ik vraag het hierna niet meer. Aanzetten kan altijd bij Instellingen.', 'I will not ask again after this. You can always switch it on in Settings.'],
    remStepTitle: ['Nog één stap', 'One more step'],
    remStepText: ['Seintjes staan nog uit op je telefoon. Zet ze aan, dan kan ik je een seintje geven.', 'Reminders are still off on your phone. Switch them on and I can let you know.'],
    remStepGo: ['Aanzetten', 'Switch on'],
    remStepOk: ['🔔 Seintjes staan aan!', '🔔 Reminders are on!'],
    remHome: ['Je seintjes komen nog niet aan. Tik hier om ze aan te zetten.', 'Your reminders cannot reach you yet. Tap here to switch them on.'],
    remHead: ['🔔 Seintjes', '🔔 Reminders'],
    set_remDaily: ['🧩 Dagpuzzel', '🧩 Daily puzzle'],
    set_remWeek: ['🏆 Familieweek', '🏆 Family week'],
    set_remPass: ['🏃 Iemand haalt je in', '🏃 Someone passes you'],
    remEasy: ['🔔 Zeg het me meteen', '🔔 Tell me right away'],
    remEasyLine: ['🔔 Hoor wie je inhaalt', '🔔 Hear who passes you'],
    remBlocked: ['Seintjes staan uit in de instellingen van je telefoon.', 'Reminders are switched off in your phone\'s settings.'],
    remOpenSettings: ['Aanzetten', 'Switch on'],
    remAuto: ['Is het spel dicht, dan komt het seintje alleen als „Automatisch starten” aan staat.', 'With the game closed, a reminder only comes when "Autostart" is on.'],
    remLink: [on => `🔔 Seintjes: ${on ? 'aan' : 'uit'}`, on => `🔔 Reminders: ${on ? 'on' : 'off'}`],
    remDone: ['Klaar', 'Done'],
  });
  // MainActivity calls these: a tap on a reminder while the game is open, and the answers of remindAsk / reviewAsk
  window.remindOpen = (kind, open) => { try { remindOpened(String(kind || ''), String(open || '')); } catch (e) { } };
  window.remindEvent = json => onRemindEvent(json);
  window.pushEvent = json => onPushEvent(json);
}

// the Android app of 2.02 and later; older apps (or the web game) have no reminders at all
function remindBridge() {
  try { return typeof window !== 'undefined' && window.Android && typeof window.Android.remindSupported === 'function' && !!window.Android.remindSupported(); }
  catch (e) { return false; }
}
function remState() {
  if (!S.remind || typeof S.remind !== 'object') S.remind = { asked: false, on: false, daily: false, week: false, hour: null };
  return S.remind;
}
// the family week as the app knows it now: only when someone else played this week
function remindFam() {
  try {
    const list = ranking(undefined, 'week').filter(e => !e.bot);
    if (!list.some(e => !e.me && e.points > 0)) return null;
    const i = list.findIndex(e => e.me), above = list[i - 1];
    return { wk: weekInfo().id, lead: i === 0, gap: above ? above.points - list[i].points : 0, name: above ? above.name : '' };
  } catch (e) { return null; }
}
const inFamily = () => { try { return onlineEntries('all').some(e => !e.bot); } catch (e) { return false; } };
function remindPlanNow(now = Date.now()) {
  const plan = Remind.plan({ remind: remState(), lang: isEn() ? 'en' : 'nl', done: S.daily || {}, streak: streak(), fam: remindFam() }, now);
  if (remindTestOn() && remindTestAt > now) {   // the test app's "Proefseintje": a real reminder's words, ten seconds from now
    const like = Remind.plan({ remind: { on: true, asked: true, daily: true, hour: 12 }, lang: isEn() ? 'en' : 'nl', done: {}, streak: streak(), fam: null }, new Date(now).setHours(8, 0, 0, 0))[0];
    if (like) return [{ ...like, id: 1, at: remindTestAt }, ...plan.slice(0, Remind.REMIND_RULES.max - 1).map((x, i) => ({ ...x, id: i + 2 }))];
  }
  return plan;
}
// ---- test app only (owner, 2026-12-17: "Let me test it on the test app on my xiaomi"): a button in the Seintjes pop-up
// that plans one reminder ten seconds ahead (owner: "Make the different seintjes come within 10s"), so the look can be seen on a real phone. Never in the real app.
let remindTestAt = 0, remindTestLook = null;   // (the look for the test: the card or the chat style, until the app restarts)
const remindTestOn = () => IS_TEST_APP || !!(typeof window !== 'undefined' && window.__remindTestBtn);
function remindTestGo(look) {
  remindAskAndroid(async ok => {
    if (!ok) { toast(tx('remBlocked'), 5000); return; }
    remindTestLook = look;
    await remindLookSync();
    remindTestAt = Date.now() + 10000;
    remindSent = null; remindSync();
    closeModal();
    toast(isEn() ? 'Put the game away now (home button). The test reminder comes in 10 seconds.' : 'Zet het spel nu weg (thuisknop). Het proefseintje komt over 10 seconden.', 9000);
  });
}
// my avatar as a square PNG (base64, no prefix) for the reminders: the head of my figure when that is my picture,
// else my emoji, on the cream of the avatar ring. Android cuts it round.
// someone's picture as a round-ready square PNG (base64, no prefix): mine, or who = a score line (the chaser below)
function remindAvatarPng(who) {
  const f = who ? (typeof figOf === 'function' ? figOf(who) : null) : S.figOn && typeof Figure !== 'undefined' && typeof myFig === 'function' ? myFig() : null;
  const emoji = who ? who.avatar || '🙂' : S.avatar || '👵';
  return new Promise(done => {
    try {
      const N = 192, c = document.createElement('canvas'); c.width = c.height = N;
      const x = c.getContext('2d'), g = x.createRadialGradient(N / 2, N * 0.4, N * 0.1, N / 2, N / 2, N * 0.75);
      g.addColorStop(0, '#fffbee'); g.addColorStop(1, '#ffe2a0');
      x.fillStyle = g; x.fillRect(0, 0, N, N);
      const out = () => { try { done(c.toDataURL('image/png').split(',')[1] || ''); } catch (e) { done(''); } };
      if (f && typeof Figure !== 'undefined') {
        const img = new Image();
        img.onload = () => { try { x.drawImage(img, -N * 0.1, -N * 0.29, N * 1.2, N * 1.2); } catch (e) { } out(); };
        img.onerror = () => done('');
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(Figure.headSVG(f).replace('<svg ', `<svg width="${N}" height="${N}" `));
        return;
      }
      // (my emoji in the emoji style of Settings, once its font is in: looks/looks.js)
      (typeof emoReady !== 'undefined' ? emoReady : Promise.resolve()).then(() => {
        x.font = `${Math.round(N * 0.6)}px ${typeof emoFont === 'function' ? emoFont() : "'Noto Color Emoji','Apple Color Emoji','Segoe UI Emoji',sans-serif"}`;
        x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(emoji, N / 2, N * 0.54);
        out();
      });
    } catch (e) { done(''); }
  });
}
// The reminder's picture with MY tiles (owner, 2026-12-17: "use the tiles the players uses in game"): five tiles of
// the tile set, tile colour and background I play with, laid out like the app's built-in picture (remind_pic: 2 wide
// to 1 high, the tiles around the middle; the app cuts its band out of that). The real tile styles are read from the
// page and drawn by the browser itself (an SVG picture with the markup in it), so a new look needs no change here.
// Answers base64 (JPEG, no prefix), or '' when this phone cannot draw it: the app then keeps its own picture.
const REMIND_PIC = { w: 392, h: 196, tw: 66.8, th: 83.2, gap: 3.8, top: 61.5, d: 5.8, fs: 45.2, scale: 2,
  // the five faces: a pair in it, as on the board (sunflower: the built-in picture's bee, sunflower, honey, ladybird)
  faces: theme => theme === 'sunflower' ? [1, 0, 32, 0, 2] : theme === 'classic' ? [31, 34, 35, 34, 32] : [0, 4, 8, 4, 12] };
const remindPicSig = () => [S.theme, ShopEconomy.resolveEquippedItem(S, 'finish'), ShopEconomy.resolveEquippedItem(S, 'bg'),
  document.body.classList.contains('nonum') ? 'n' : '', isEn() ? 'e' : '', REMIND_BTN.v].join(',');
// the background and a row of five of my tiles, as the markup of an SVG picture (w x h CSS px); L = where the tiles go
function remindTilesMarkup(w, h, L, field) {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  // one real tile, off screen, tells how a tile looks right now (set, colour, depth)
  const probe = document.createElement('div');
  probe.style.cssText = `position:fixed;left:-999px;top:0;--d:${L.d}px`;
  probe.innerHTML = `<div class="tile" style="width:${L.tw}px;height:${L.th}px"></div>`;
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe.firstChild), face = cs.backgroundImage, color = cs.backgroundColor, shadow = cs.boxShadow;
  probe.remove();
  const bgId = ShopEconomy.resolveEquippedItem(S, 'bg'), bg = (findCatalogItem('bg', bgId) || BGS[0]).css;
  const emo = `font-family:'Noto Color Emoji','Apple Color Emoji','Segoe UI Emoji',sans-serif`;
  const x0 = (w - 5 * L.tw - 4 * L.gap) / 2;
  const tiles = REMIND_PIC.faces(S.theme).map((k, i) => `<div style="position:absolute;left:${(x0 + i * (L.tw + L.gap)).toFixed(1)}px;top:${L.top}px;width:${L.tw}px;height:${L.th}px;border-radius:14%;background:${esc(color)} ${esc(face)};box-shadow:${esc(shadow)}">` +
    `<div style="position:absolute;left:6%;right:6%;top:5%;bottom:5%;display:flex;align-items:center;justify-content:center">${Tiles.flatFace(S.theme, k)
      .replace('<span class="emo">', `<span style="font-size:${L.fs}px;line-height:1;${emo}">`)
      .replace('<svg ', '<svg width="100%" height="100%" ')}</div></div>`).join('');
  // (the sunflower field has its row of sunflowers along the bottom, as in the game)
  const row = field && bgId === 'sunfield' ? [0, 1, 2, 3, 4, 5, 6].map(i => `<span style="position:absolute;left:${70 * i - 30}px;bottom:-14px;width:80px;text-align:center;font-size:64px;line-height:1.3;opacity:.85;${emo}">🌻</span>`).join('') : '';
  return `<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${w}px;height:${h}px;overflow:hidden;background:${esc(bg)}">${row}${tiles}</div>`;
}
// that markup as a canvas, `scale` times as large (the browser draws it: an SVG picture with the markup in it)
function remindCanvas(w, h, scale, markup) {
  return new Promise(done => {
    try {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="0" width="${w}" height="${h}">${markup}</foreignObject></svg>`;
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(h * scale);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          done(c);
        } catch (e) { done(null); }
      };
      img.onerror = () => done(null);
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    } catch (e) { done(null); }
  });
}
const remindJpeg = c => { try { return c ? c.toDataURL('image/jpeg', 0.92).split(',')[1] || '' : ''; } catch (e) { return ''; } };
async function remindTilesPic() {
  try {
    const R = REMIND_PIC;
    return remindJpeg(await remindCanvas(R.w, R.h, R.scale, remindTilesMarkup(R.w, R.h, R, true)));
  } catch (e) { return ''; }
}
// The picture in the daily message (owner, 2026-12-17, trying each on his own phone). First a small scene (my tiles,
// the Dagpuzzel and Kalender buttons); then "can you make it as if the picture looks like a button to play it only";
// then, seeing a FOLDED reminder (one row, where the phone itself shows the middle square of the message's last
// picture beside the words, so a wide button was cut to "agpuz"): "Folded: small daily calendar button (with correct
// date). Opened: normal orange button from daily puzzle."; and when the calendar came as a second picture, which
// an opened message puts under the first: "It can go in the button or next to it but under looks weird."
// So it is ONE picture per reminder (remindDayPng, in the plan item as `chat`, because it shows that reminder's own
// day): the orange Dagpuzzel button with the calendar leaf of the day in its MIDDLE, "Dagpuzzel" left of it and the
// reminder's own word ("Nu spelen") right of it. Folded, the phone shows the middle: the leaf on the button's
// orange. Opened, the whole button lies under the words. Nothing but the leaf may come within 0.6 of the height
// from the middle (his phone's cut is a little wider than a square). Never what the puzzle earns ("No points or
// coins on there"). A PNG with nothing around the button, so it lies on the phone's own light or dark message.
// The look's own `chat` picture (remindChatPic: the plain orange button with its two lines) is what a reminder
// without a picture of its own shows, such as one sent later by the server.
// A tap anywhere on a reminder opens the daily puzzle with its calendar.
const REMIND_BTN = { w: 196, h: 60, scale: 4, bh: 54, r: 18, lip: 5, v: 'b5' };
const remindPng = c => { try { return c ? c.toDataURL('image/png').split(',')[1] || '' : ''; } catch (e) { return ''; } };
async function remindChatPic() {
  try {
    const B = REMIND_BTN, W = B.w, H = B.h, K = B.scale;
    const root = getComputedStyle(document.documentElement), v = (n, d) => root.getPropertyValue(n).trim() || d;
    const probe = document.createElement('button'); probe.className = 'big-btn daily'; probe.style.cssText = 'position:fixed;left:-999px;top:0';
    document.body.appendChild(probe);
    const grad = getComputedStyle(probe).backgroundImage;
    probe.remove();
    const c = await remindCanvas(W, H, K, `<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${W}px;height:${H}px">` +
      `<div style="position:absolute;left:0;top:0;width:${W}px;height:${B.bh}px;border-radius:${B.r}px;background:${grad.replace(/"/g, '&quot;')};box-shadow:0 ${B.lip}px 0 ${v('--orange-d', '#d9621a')}"></div></div>`);
    if (!c) return '';
    try { await Promise.all([document.fonts.load('900 20px Nunito'), document.fonts.load('800 14px Nunito')]); } catch (e) { }
    const x = c.getContext('2d'); x.scale(K, K); x.textBaseline = 'middle';
    // "Dagpuzzel" and the line under it, white with the button's soft shadow
    x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.18)'; x.shadowOffsetY = 2 * K; x.shadowBlur = 0;
    const font = (wt, px) => `${wt} ${px}px Nunito, 'Segoe UI', Roboto, Arial, sans-serif`;
    x.font = font(900, 23); x.fillText(tx('daily'), 16, 19.5, W - 30);
    x.font = font(800, 13.5); x.fillText(tx('dailyWaiting'), 16, 39.5, W - 30);
    return remindPng(c);
  } catch (e) { return ''; }
}
// The picture in a ranking seintje: "someone passed you" (sent by the server, functions/lib/passed.js) and the family
// week's Sunday one. The owner on the stills (2026-12-19): the tiles were "not in theme for whats meant", then "Go back to
// the same golden screen as the live weekranking". The look's `chatWeek` is drawn like the ranking's golden race tile
// (style.css .week-tile.race-tile): the gold card, the track white up to me, the medal marks, me with the pink rim and
// the "jij" tag under the track, and the one who passes me raised on a long stalk with the orange rim: the picture of the
// one right behind me (remindChaser; drawn ahead, so no names and no points), with a small runner; nobody behind me: a
// runner. Folded, the phone shows its middle square: me and them. PNG, no prefix; '' when it cannot be drawn.
const REMIND_WEEK = { w: 300, h: 104, scale: 3 };
// who will most likely pass me next (owner: "If this is the live ranking and shows the icon of the player that passed
// you its OK"): the 1.0 app shows one picture drawn ahead for every passed seintje (Reminders.java chatWeek, push
// messages bring none), so it shows the one right behind me in the family week race, else in all-time; redrawn when
// that changes (remindLookSync). null: no one behind me (the runner then).
function remindChaser() {
  try {
    for (const mode of ['week', 'all']) {
      const l = ranking(undefined, mode).filter(e => !e.bot), i = l.findIndex(e => e.me);
      if (i >= 0 && l[i + 1] && (mode === 'all' || l[i + 1].points > 0)) return l[i + 1];
    }
  } catch (e) { }
  return null;
}
const remindChaserSig = c => c ? [c.id, c.fig || '', c.avatar || ''].join(':') : '';
async function remindWeekPic() {
  try {
    const W = REMIND_WEEK.w, H = REMIND_WEEK.h, me = await remindAvatarPng(), chaser = remindChaser(), them = chaser ? await remindAvatarPng(chaser) : '';
    // both inside the middle square (H wide) the phone shows folded
    const mx = W / 2 - 24, rx = W / 2 + 26, ty = 60, x0 = 22, x1 = W - 22;
    const emo = `font-family:'Noto Color Emoji','Apple Color Emoji','Segoe UI Emoji',sans-serif`;
    const at = (x, y, w, h, css, inner = '') => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${css}">${inner}</div>`;
    const ring = (x, y, size, rim, inner) => at(x - size / 2, y - size, size, size, `border-radius:50%;background:#fff;box-shadow:${rim};overflow:hidden;display:flex;align-items:center;justify-content:center`, inner);
    const mark = (x, ico) => at(x - 9, ty - 4, 18, 18, `font-size:16px;line-height:1;text-align:center;${emo};filter:drop-shadow(0 1px 0 rgba(255,255,255,.7))`, ico);
    const you = isEn() ? 'you' : 'jij';
    const c = await remindCanvas(W, H, REMIND_WEEK.scale, `<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${W}px;height:${H}px;font-family:Nunito,Arial,sans-serif;color:#5a3a00">` +
      // the gold card of the week tile
      at(0, 0, W, H - 6, 'border-radius:22px;background:linear-gradient(160deg,#fff1a8,#ffd75e 45%,#f6b92b);box-shadow:0 6px 0 #d99a12') +
      // the track: white up to me, the medals on it
      at(x0, ty, x1 - x0, 12, 'border-radius:9px;background:rgba(90,58,0,.18)') +
      at(x0, ty, mx - x0, 12, 'border-radius:9px;background:#fff;box-shadow:0 0 0 2px rgba(255,255,255,.4)') +
      mark(x0 + (x1 - x0) * 0.72, '🥉') + mark(x0 + (x1 - x0) * 0.86, '🥈') + mark(x1 - 4, '🥇') +
      // the one who passes me: raised on a long stalk, the orange rim (the race tile's rival)
      at(rx - 1, 38, 2, ty - 38 + 2, 'background:rgba(90,58,0,.45)') +
      ring(rx, 41, 34, '0 0 0 2px #fff,0 0 0 4px #ff8a1f,0 4px 0 3px rgba(90,58,0,.42)', them ? `<img src="data:image/png;base64,${them}" style="width:100%;height:100%"/>` : `<span style="font-size:21px;line-height:1;${emo}">🏃</span>`) +
      (them ? at(rx + 10, 25, 20, 20, `font-size:17px;line-height:1;${emo};filter:drop-shadow(0 1px 0 #fff)`, '🏃') : '') +
      // me: the pink rim, the "jij" tag under the track (the race tile's .ryou)
      at(mx - 1.5, ty - 12, 3, 14, 'background:#e85d9a') +
      ring(mx, ty - 10, 40, '0 0 0 2px #fff,0 0 0 5px #e85d9a,0 5px 0 4px rgba(120,30,70,.45)', me ? `<img src="data:image/png;base64,${me}" style="width:100%;height:100%"/>` : `<span style="font-size:26px;${emo}">${S.avatar || '🙂'}</span>`) +
      at(mx - 4, ty + 17, 0, 0, 'border:4px solid transparent;border-top:0;border-bottom-color:#e85d9a') +
      at(mx - 20, ty + 21, 40, 15, 'text-align:center;border-radius:8px;background:#e85d9a;color:#fff;font-size:11px;font-weight:900;line-height:15px;box-shadow:0 2px 0 #b83a72', you) +
      `</div>`);
    return remindPng(c);
  } catch (e) { return ''; }
}
// the orange button with the calendar leaf of one day in its middle (base64 PNG, no prefix; '' when it cannot be
// drawn). Drawn with the canvas alone, so it is ready at once when the plan is handed over.
const REMIND_MONTHS = { nl: ['JAN', 'FEB', 'MRT', 'APR', 'MEI', 'JUN', 'JUL', 'AUG', 'SEP', 'OKT', 'NOV', 'DEC'], en: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] };
const REMIND_DAY = { w: 300, h: 62, scale: 3, bh: 57, r: 19 };
const remindDayMade = {};
function remindDayPng(at, go) {
  try {
    const d = new Date(at), lang = isEn() ? 'en' : 'nl', key = [d.getFullYear(), d.getMonth(), d.getDate(), lang, go].join('-');
    if (remindDayMade[key]) return remindDayMade[key];
    const B = REMIND_DAY, W = B.w, H = B.h, K = B.scale, c = document.createElement('canvas'); c.width = W * K; c.height = H * K;
    const x = c.getContext('2d'); x.scale(K, K);
    const root = getComputedStyle(document.documentElement), v = (n, dflt) => root.getPropertyValue(n).trim() || dflt;
    const box = (X, Y, w, h, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); };
    // the button: the home screen's Dagpuzzel orange (read from the real button) with its darker edge under it
    const probe = document.createElement('button'); probe.className = 'big-btn daily'; probe.style.cssText = 'position:fixed;left:-999px;top:0';
    document.body.appendChild(probe);
    const cols = getComputedStyle(probe).backgroundImage.match(/rgba?\([^)]*\)/g) || [];
    probe.remove();
    x.fillStyle = v('--orange-d', '#d9621a'); box(0, H - B.bh, W, B.bh, B.r); x.fill();
    const g = x.createLinearGradient(0, 0, 0, B.bh); g.addColorStop(0, cols[0] || '#ffa962'); g.addColorStop(1, cols[cols.length - 1] || '#ff8a3d');
    x.fillStyle = g; box(0, 0, W, B.bh, B.r); x.fill();
    // the leaf in the middle: white with a red top that names the month, the day large under it
    const lw = 42, lh = 46, lx = (W - lw) / 2, ly = (B.bh - lh) / 2, top = 15;
    x.save(); x.shadowColor = 'rgba(0,0,0,.25)'; x.shadowOffsetY = 1.5 * K; x.shadowBlur = 2 * K;
    x.fillStyle = '#fff'; box(lx, ly, lw, lh, 7); x.fill(); x.restore();
    x.save(); box(lx, ly, lw, lh, 7); x.clip(); x.fillStyle = '#e5483f'; x.fillRect(lx, ly, lw, top); x.restore();
    const font = (wt, px) => `${wt} ${px}px Nunito, 'Segoe UI', Roboto, Arial, sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#fff'; x.font = font(900, 10.5); x.fillText(REMIND_MONTHS[lang][d.getMonth()], W / 2, ly + top / 2 + 0.5);
    x.fillStyle = v('--ink', '#3b2a14'); x.font = font(900, 26); x.fillText(String(d.getDate()), W / 2, ly + top + (lh - top) / 2 + 1);
    // "Dagpuzzel" left of it and the reminder's own word right of it, white with the button's soft shadow
    const side = (W - 1.2 * H) / 2, mid = B.bh / 2;
    x.fillStyle = x.strokeStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.18)'; x.shadowOffsetY = 1.5 * K; x.shadowBlur = 0;
    x.textAlign = 'left'; x.font = font(900, 19); x.fillText(tx('daily'), 15, mid, side - 19);
    if (go) {
      x.font = font(900, 14.5);
      const tw = Math.min(x.measureText(go).width, side - 15 - 16), sx = W - side + (side - 11 - 13 - tw) / 2, t = 5.5;
      x.fillText(go, sx + 13, mid + 0.5, tw);
      // (the play sign before it: its shadow first, then the sign, so the shadow never lies on the sign itself)
      const play = (oy, col) => { x.fillStyle = x.strokeStyle = col; x.beginPath(); x.moveTo(sx, mid - t + oy); x.lineTo(sx + t * 1.5, mid + oy); x.lineTo(sx, mid + t + oy); x.closePath(); x.fill(); x.stroke(); };
      x.shadowColor = 'transparent'; x.lineJoin = 'round'; x.lineWidth = 2;
      play(1.5, 'rgba(0,0,0,.18)'); play(0, '#fff');
    }
    const png = c.toDataURL('image/png').split(',')[1] || '';
    // (kept only when it was drawn in the game's own font; before the font is there it is drawn again next time)
    let own = true; try { own = document.fonts.check('900 19px Nunito'); } catch (e) { }
    if (png && own) remindDayMade[key] = png;
    return png;
  } catch (e) { return ''; }
}
// the plan as the app gets it: each daily reminder of a look with pictures in a message brings the picture of its own day
function remindPlanOut(plan) {
  const L = remindTestLook || remindLookRule(), st = String(L.style || '');
  if (!L.tiles || !/^chat/.test(st) || st === 'chat-text') return plan;
  return plan.map(it => { if (it.kind === 'week') return it; const chat = remindDayPng(it.at, it.go); return chat ? { ...it, chat } : it; });
}
// the look for this phone: the rule for its maker when there is one (REMIND_RULES.lookBy), else the general one
function remindLookRule() {
  const R = Remind.REMIND_RULES;
  try {
    if (typeof window.__remindLook === 'undefined' && typeof window.Android.caps === 'function') {
      const by = R.lookBy[String(JSON.parse(window.Android.caps()).maker || '')];
      if (by) return by;
    }
  } catch (e) { }
  return R.look || {};
}
// the look of the reminders (REMIND_RULES.look): handed to the app once, and again only when it (or my avatar, or
// my tiles) changed. `me` and `tiles` are the game's own keys: the app gets the pictures they stand for.
let remindLookBusy = false;
async function remindLookSync() {
  try {
    const A = window.Android;
    if (!A || typeof A.remindLook !== 'function' || remindLookBusy) return;
    const { me, tiles, ...look } = remindTestLook || remindLookRule();
    const mark = JSON.stringify(look) + (me ? '|' + (S.figOn && typeof figCode === 'function' ? figCode() : S.avatar || '') : '') + (tiles ? '|t:' + remindPicSig() + '|c:' + remindChaserSig(remindChaser()) : '');
    if (localStorage.getItem('omamj.rlook') === mark) return;
    remindLookBusy = true;
    let drawn = true;
    if (me) { const png = await remindAvatarPng(); if (png) look.large = png; else drawn = false; }
    if (tiles && !look.pic) { const pic = await remindTilesPic(); if (pic) look.pic = pic; else drawn = false; }
    if (tiles && !look.chat) { const pic = await remindChatPic(); if (pic) look.chat = pic; else drawn = false; }
    if (tiles && !look.chatWeek) { const pic = await remindWeekPic(); if (pic) look.chatWeek = pic; else drawn = false; }
    const want = JSON.stringify(look);
    // (no picture this time: the look goes without it, and is tried again at the next start)
    if (A.remindLook(want === '{}' ? '' : want) !== false && drawn) localStorage.setItem('omamj.rlook', mark);
  } catch (e) { }
  remindLookBusy = false;
}
let remindSent = null;   // the last plan handed to Android (as text): the same plan is not sent twice
function remindSync() {
  if (!remindBridge()) return;
  const plan = remindPlanOut(remindPlanNow()), json = JSON.stringify(plan);
  if (json === remindSent) return;
  remindSent = json;
  try { if (plan.length) window.Android.remindSet(json); else window.Android.remindClear(); } catch (e) { }
  const r = remState(), today = todayKey();
  if (plan.length && r.schedDay !== today) {   // counted at most once a day per player (the dashboard counts players, not plans)
    r.schedDay = today; save();
    logEvt('remind', { a: 'sched', rk: plan.some(x => x.kind === 'week') ? 'week' : 'daily', n: plan.length });
  }
}
// tapped on a reminder: count it, and go where it points (never out of a level being played)
let remindTapAt = NaN;   // (a game that starts right after a tap on a reminder does not teach the play time)
// a game starts (board.js begin): the first of the day is that day's play time
function remindNotePlay() {
  if (!remindBridge()) return;
  const r = remState(), next = Remind.notePlay(r, Date.now(), remindTapAt);
  if (next !== r) { S.remind = next; save(); }   // (the plan follows when the game is put away)
}
function remindOpened(kind, open) {
  remindTapAt = Date.now();
  const rk = kind === 'week' ? 'week' : 'daily';
  logEvt('remind', { a: 'open', rk });
  if (curScreen === 'game' && G && !G.done) return;
  if (open === 'ranking') $('#btnRanking').onclick();
  else if (open === 'daily') $('#btnCalendar').onclick();
}
// answers from MainActivity: { type: 'perm', granted } after remindAsk, { type: 'review' } after reviewAsk
let remindWait = {};
function onRemindEvent(json) {
  let m = {};
  try { m = typeof json === 'string' ? JSON.parse(json) : json || {}; } catch (e) { return; }
  const cb = remindWait[m.type]; delete remindWait[m.type];
  if (cb) cb(m);
}
// ask Android for the notification permission (Android 13+ shows its own question; older phones answer at once)
function remindAskAndroid(then) {
  let done = false;
  const finish = m => { if (done) return; done = true; then(!!(m && m.granted)); };
  remindWait.perm = finish;
  setTimeout(() => finish({ granted: remindAllowed() }), 30000);   // (no answer: carry on, the settings line tells the rest)
  try { window.Android.remindAsk(); } catch (e) { finish({ granted: false }); }
}
// "Autostart" (owner, 2026-12-17, on his own Xiaomi: "If I press seintje and then forcefully close the app it wont
// come"): Xiaomi, Oppo, Vivo, Huawei and others stop a closed app for good, planned reminders and all, unless that
// switch is on for it. The app cannot flip it, so the Seintjes pop-up shows one line with a button to the phone's
// screen. A Xiaomi tells whether it is on (the line goes away by itself); the others do not, so there the line goes
// once the player has been sent to the screen.
const REMIND_AUTO_MAKERS = ['xiaomi', 'redmi', 'poco', 'oppo', 'realme', 'oneplus', 'vivo', 'iqoo', 'huawei', 'honor', 'asus', 'meizu', 'tecno', 'infinix'];
function remindAutoNeed() {
  try {
    const A = window.Android;
    if (typeof A.autostart !== 'function' || typeof A.autostartOpen !== 'function') return false;
    const st = A.autostart();
    if (st === 1) return false;
    if (st === 0) return true;
    return !remState().auto && REMIND_AUTO_MAKERS.includes(String(JSON.parse(A.caps()).maker || ''));
  } catch (e) { return false; }
}
const remindAllowed = () => { try { return typeof window.Android.remindAllowed === 'function' ? !!window.Android.remindAllowed() : true; } catch (e) { return true; } };

// at start (main.js): the hour of this open, a tap on a reminder, a fresh plan; and again whenever the app comes back
function remindBoot() {
  if (!remindBridge()) return;
  S.remind = Remind.noteOpen(remState(), Date.now()); save();
  const q = new URLSearchParams(location.search), kind = q.get('remind');
  if (kind) {
    try { history.replaceState(null, '', location.pathname); } catch (e) { }
    remindOpened(kind, q.get('open') || '');
  }
  remindLookSync();
  remindSync();
  pushSync();   // (someone passed you: the phone's push address, when it may show them)
  let away = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { away = Date.now(); remindLookSync(); remindSync(); return; }   // (a new avatar goes along when the game is put away)
    if (away && Date.now() - away > 10 * 60000) { S.remind = Remind.noteOpen(remState(), Date.now()); save(); }
    remindSent = null;   // back in the game: plan afresh from now (Android also cleared what it showed)
    remindSync();
  });
}

// after a win (win.js runRewards): the reminder question after a daily win, Google's review box after a PERFECT level
function remindAfterWin({ daily, stars, sun, level }) {
  if (!remindBridge()) return null;
  if (daily && Remind.askDue({ remind: S.remind, done: S.daily, since: S.since, today: todayKey(), streak: streak() })) return { type: 'remind', run: askRemind };
  if (!daily && !sun && stars === 3 && level > 10 && reviewDue()) return { type: 'remind', run: askReview };
  return null;
}
// Will Android still show its own question? (An app from before this check: assume yes; the answer then comes back
// refused at once and the step to the phone's settings follows.)
const remindCanAsk = () => { try { return typeof window.Android.remindCanAsk === 'function' ? window.Android.remindCanAsk() === 1 : true; } catch (e) { return true; } };
function askRemind(next) {
  const r = remState(), n = Remind.askCount(r), last = n + 1 >= Remind.REMIND_RULES.ask.max;
  r.asked = true; r.asks = n + 1; r.askDay = todayKey(); save();
  logEvt('remind', { a: 'ask', rk: 'daily', n: n + 1 });
  // the first time about the new puzzle, later about the streak she has built up
  openModal(`<div class="rem-bell">🔔</div><h2>${n ? tx('remAskTitleStreak', streak()) : tx('remAskTitle')}</h2>
    <p class="oma-q">${tx(n ? 'remAskTextStreak' : 'remAskText')}</p>
    <button class="big-btn play" id="remYes"><span class="bb-text"><b>${tx('remYes')}</b></span></button>
    <button class="btn2" id="remNo">${tx('remNo')}</button>
    <p class="rem-note">${tx(last ? 'remAskNoteLast' : 'remAskNote')}</p>`, false);
  $('#remNo').onclick = () => { closeModal(); logEvt('remind', { a: 'no', rk: 'daily', n: n + 1 }); next(); };
  $('#remYes').onclick = () => {
    closeModal();
    Object.assign(remState(), { on: true, daily: true }); save();
    logEvt('remind', { a: 'yes', rk: 'daily', n: n + 1 });
    // allowed: on a phone that needs "Autostart" for it, the Seintjes pop-up follows (its line tells and has the
    // button). Not allowed (she refused Android's question, now or earlier): one step to the phone's settings.
    const after = ok => {
      remindSent = null; remindSync(); pushSync();
      if (!ok) remindStep(next);
      else if (remindAutoNeed()) openRemindSettings(() => { closeModal(); next(); });
      else next();
    };
    if (!remindAllowed() && !remindCanAsk()) after(false);
    else remindAskAndroid(after);
  };
}
// "Nog één stap": she said yes, but the phone holds the reminders back and Android no longer asks. A button to the
// phone's own screen; back in the game with them allowed, it says so and goes on.
function remindStep(next) {
  logEvt('remind', { a: 'step' });
  let left = false;
  const done = () => { document.removeEventListener('visibilitychange', back); closeModal(); next(); };
  const back = () => {
    if (document.hidden || !left || !$('#remStepGo')) return;
    if (remindAllowed()) { logEvt('remind', { a: 'step_ok' }); remindSent = null; remindSync(); pushSync(); toast(tx('remStepOk'), 3000); done(); }
  };
  openModal(`<div class="rem-bell">🔔</div><h2>${tx('remStepTitle')}</h2>
    <p class="oma-q">${tx('remStepText')}</p>
    <button class="big-btn play" id="remStepGo"><span class="bb-text"><b>${tx('remStepGo')}</b></span></button>
    <button class="btn2" id="remStepNo">${tx('remNo')}</button>`, false);
  $('#remStepNo').onclick = done;
  $('#remStepGo').onclick = () => { left = true; try { window.Android.remindSettings(); } catch (e) { } };
  document.addEventListener('visibilitychange', back);
}
// The home screen's line under the greeting (core/screens.js renderHome), in place of the tip: she said yes, and the
// phone still holds the reminders back (switched off in its settings, or "Autostart" is off on a phone that stops
// closed apps). A tap opens the Seintjes pop-up, whose line has the button to the phone's screen. Gone by itself
// once they can come.
function remindHomeLine() {
  const el = $('#homeTip');
  if (!el || !remindBridge()) return false;
  const r = remState();
  if (!(r.on && (r.daily || r.week)) || (remindAllowed() && !remindAutoNeed())) return false;
  const n = document.createElement('button');
  n.type = 'button'; n.className = 'tip-box home-tip home-remind';
  n.innerHTML = '<i class="tip-tile">🔔</i><span class="tip-txt"><b></b></span>';
  n.querySelector('b').textContent = tx('remHome');
  n.onclick = () => { logEvt('remind', { a: 'home' }); openRemindSettings(() => { closeModal(); renderHome(); }); };
  el.replaceWith(n); n.id = 'homeTip';
  return true;
}
// the Play review box: once ever, only in an app that came from Google Play (a sideloaded APK never shows it)
function reviewDue() {
  if (remState().rev) return false;
  try { return typeof window.Android.reviewAsk === 'function' && window.Android.installer() === 'com.android.vending'; } catch (e) { return false; }
}
function askReview(next) {
  remState().rev = 1; save();
  let done = false;
  const go = () => { if (!done) { done = true; next(); } };
  remindWait.review = go;
  setTimeout(go, 15000);
  try { window.Android.reviewAsk(); } catch (e) { go(); }
}

// ---- Settings: one line "🔔 Seintjes: aan/uit" that opens the Seintjes pop-up (only in the Android app with reminders).
// (a pop-up of its own: the rows inside Settings itself made Settings too long to read on a phone, t_popups.js)
function remindSettingsHTML() {
  if (!remindBridge()) return '';
  const r = remState();
  return `<button class="link-btn rem-link" id="mRemind">${tx('remLink', r.on && (r.daily || r.week))}</button>`;
}
function bindRemindSettings(back) {
  if ($('#mRemind')) $('#mRemind').onclick = () => openRemindSettings(back);
}
function openRemindSettings(back = closeModal) {
  if (!remindBridge()) return;
  const r = remState(), fam = inFamily() || r.week;
  const row = (k, on) => `<div class="set-row">${fx('set_' + k)}<button class="tog rem-tog ${on ? 'on' : ''}" data-rk="${k}"></button></div>`;
  const any = r.on && (r.daily || r.week);
  openModal(`<h2>${tx('remHead')}</h2>
    <div class="rem-set">${row('remDaily', r.on && r.daily)}${fam ? row('remWeek', r.on && r.week) : ''}${pushCan() ? row('remPass', passOn()) : ''}
    ${any && !remindAllowed() ? `<div class="rem-blocked"><span>${tx('remBlocked')}</span><button class="btn2 small" id="remSys">${tx('remOpenSettings')}</button></div>` : ''}</div>
    ${any && remindAllowed() && remindAutoNeed() ? `<div class="rem-blocked rem-auto"><span>${tx('remAuto')}</span><button class="btn2 small" id="remAuto">${tx('remOpenSettings')}</button></div>` : ''}
    ${remindTestOn() ? `<div class="set-row rem-test"><span>🧪 ${isEn() ? 'Test reminder (10 s)' : 'Proefseintje (10 s)'}</span><span class="rem-hbtn"><button class="btn2 small" id="remTest">${isEn() ? 'A card' : 'A kaart'}</button><button class="btn2 small" id="remTestB">${isEn() ? 'B message' : 'B bericht'}</button><button class="btn2 small" id="remTestC">${isEn() ? 'C plain' : 'C gewoon'}</button><button class="btn2 small" id="remTestD">D</button><button class="btn2 small" id="remTestE">E</button><button class="btn2 small" id="remTestF">F</button></span></div>` : ''}
    <button class="big-btn play" id="remDone"><span class="bb-text"><b>${tx('remDone')}</b></span></button>`);
  const reopen = () => openRemindSettings(back);
  $('#remDone').onclick = () => back();
  $('#modalBox').querySelectorAll('.rem-tog').forEach(b => b.onclick = () => {
    if (b.dataset.rk === 'remPass') {   // (its own switch: the daily ones stay as they are)
      const r = remState(), on = !passOn();
      r.pass = on; save();
      logEvt('remind', { a: on ? 'yes' : 'off', rk: 'pass' });
      if (on) remindAskAndroid(() => { pushSync(); reopen(); }); else { pushSync(); reopen(); }
      return;
    }
    const r = remState(), key = b.dataset.rk === 'remWeek' ? 'week' : 'daily', rk = key;
    const turnOn = !(r.on && r[key]);
    r.asked = true;
    if (turnOn) {
      if (!r.on) { r.daily = false; r.week = false; }
      r.on = true; r[key] = true; delete r.quit; save();
      logEvt('remind', { a: 'yes', rk });
      remindAskAndroid(() => { remindSent = null; remindSync(); reopen(); });
      return;
    }
    r[key] = false;
    if (!r.daily && !r.week) { r.on = false; r.quit = 1; }   // (her own choice: the question never comes again)
    save(); logEvt('remind', { a: 'off', rk });
    remindSync(); reopen();
  });
  if ($('#remTest')) $('#remTest').onclick = () => remindTestGo({ me: true, tiles: true });
  if ($('#remTestB')) $('#remTestB').onclick = () => remindTestGo({ style: 'chat', me: true, tiles: true });
  if ($('#remTestC')) $('#remTestC').onclick = () => remindTestGo({ style: 'bare', tiles: true });
  if ($('#remTestD')) $('#remTestD').onclick = () => remindTestGo({ style: 'chat-bare', tiles: true });
  if ($('#remTestE')) $('#remTestE').onclick = () => remindTestGo({ style: 'chat-bare', me: true, tiles: true });
  // (F: the chat style without a picture in the message: a folded reminder then has nothing beside its words, and
  // opened it has Android's own button under them; owner, on the folded row: "not be besides it")
  if ($('#remTestF')) $('#remTestF').onclick = () => remindTestGo({ style: 'chat-text', me: true });
  // (back from the phone's screen the pop-up is drawn again: on a Xiaomi the line is then gone when the switch is on)
  if ($('#remAuto')) $('#remAuto').onclick = () => {
    remState().auto = 1; save(); logEvt('remind', { a: 'auto' });
    try { window.Android.autostartOpen(); } catch (e) { }
    const again = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', again); if ($('#remAuto')) reopen(); };
    document.addEventListener('visibilitychange', again);
  };
  if ($('#remSys')) $('#remSys').onclick = () => { try { window.Android.remindSettings(); } catch (e) { } };
}

// ---- "someone passed you" seintjes (owner, 2026-12-19: "we want them to be send when someone passes them in any way";
// server: functions/lib/passed.js, never 21:00-9:00, at most 3 a day). The phone registers its push address
// (Android.pushOn, the 1.0 app's PushService) once it may show notifications and "🏃 Iemand haalt je in" is not switched
// off in the Seintjes pop-up (S.remind.pass === false). Everyone whose phone allows notifications gets them, not only
// who switched the daily ones on; turning them on is one tap ("No. Push to have seintjes on in a easy way."): the
// "X ging je voorbij" pop-up and the ranking carry a button for whoever does not get them yet (remindEasyOn).
// push/<pid> = { tok, lang, min: the usual play time, tz: the phone's clock, t } (rules: push in rules_circles.js).
const pushCan = () => { try { return PUSH.on && remindBridge() && typeof window.Android.pushOn === 'function' && !!S.pid && !!S.name; } catch (e) { return false; } };
const passOn = () => remState().pass !== false && remindAllowed();
function pushSync() {
  if (!pushCan()) return;
  if (!passOn()) { pushDrop(); return; }
  try { window.Android.pushOn(PUSH.app, PUSH.key, PUSH.project, PUSH.sender); } catch (e) { }
}
function onPushEvent(json) {
  let m = {};
  try { m = typeof json === 'string' ? JSON.parse(json) : json || {}; } catch (e) { return; }
  if (m.type === 'token' && m.ok && typeof m.value === 'string' && m.value) pushSave(m.value);
}
// the address and what the server needs, sent when it changed (and once a week, so a lost write comes back)
async function pushSave(tok) {
  const r = remState();
  const rec = { tok: tok.slice(0, 4096), lang: isEn() ? 'en' : 'nl', min: Remind.usualMin(r), up: Remind.usualUp(r), tz: new Date().getTimezoneOffset() };
  const key = JSON.stringify(rec);
  if (r.pushSent === key && Date.now() - (r.pushAt || 0) < 7 * 864e5) return;
  try {
    const res = await dbSend(`push/${S.pid}`, { ...rec, t: Date.now() }, 'PATCH');
    if (!res.ok) return;
    const first = !r.pushSent;
    Object.assign(remState(), { pushSent: key, pushAt: Date.now() }); save();
    if (first) logEvt('remind', { a: 'push' });
  } catch (e) { }
}
async function pushDrop() {
  const r = remState();
  if (!r.pushSent) return;
  try {
    const res = await dbSend(`push/${S.pid}`, null, 'DELETE');
    if (res.ok) { delete remState().pushSent; save(); }
  } catch (e) { }
}
// does this player hear about it already? (the daily ones on, passes on, and the phone lets them through)
const remindEasyDue = () => remindBridge() && !(remState().on && remState().daily && passOn());
// one tap: the daily ones and the passes on, Android's question if it still comes, else the step to the phone's settings
function remindEasyOn(done = () => { }) {
  const r = remState();
  Object.assign(r, { asked: true, on: true, daily: true, pass: true }); delete r.quit; save();
  logEvt('remind', { a: 'yes', rk: 'easy' });
  const after = ok => {
    remindSent = null; remindSync(); pushSync();
    if (ok) { toast(tx('remStepOk'), 3000); done(); } else remindStep(done);
  };
  if (!remindAllowed() && !remindCanAsk()) after(false);
  else remindAskAndroid(after);
}
// the ranking's quiet line (family/ranking.js rankPageHTML)
// (owner, on the stills: "design better so it fits in": one row like the players' rows, the bell in the picture's place,
// a small green "Aan" where the points stand; the whole row is the button)
// (owner, 2026-12-19, on the stills: the row "is too prominent. Im vetoing it here in this big way"): one quiet grey
// line under the list, like "Iedereen uit"
const remindEasyLineHTML = () => remindEasyDue() ? `<p class="world-off rem-easy"><button class="link-btn" data-remon="1">${tx('remEasyLine')}</button></p>` : '';

