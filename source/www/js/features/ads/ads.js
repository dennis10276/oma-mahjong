/* Omajong — ads: the plain rules of who sees an ad and when (the money plan of 2026-12-07).
   Plain logic only, no page and no database calls, so Node tests and the dashboard can load it too.
   The phone side (the Android app's AdsBridge.java, the consent question, the win screen) is in ads/screen.js.

   The plan, in short:
   - Ads start only once the first 500 players have their place (founders/count reaches 500), and only in the
     Android app (on iPhone and the web the game is a web page, where game ads don't work: none there).
   - Nobody sees one before winning level 100, and never in grandma mode (she never even gets the consent question).
   - One ad for every three levels won, only after a win, and only when the player taps on to the next level.
   - Everyone in a circle with a Familiepas plays without ads.
   - Play with a friend: when someone you invited reaches level 85, you both get a month without ads. The month
     starts at the moment your first ad would come, so nobody loses it before level 100.

   Data: adGifts/<pid>/<other pid> = the invite code that links them (firebase/rules_circles.js checks it).
   Saved on the phone: S.ads = { wins, shown, last, freeUntil, used: { <other pid>: t }, intro, sent } */
'use strict';

(function (globalScope) {
  const ADS = {
    founders: 500,      // ads only once this many players have their place among the first 500
    fromLevel: 100,     // no ads up to and including this level: the first ad can follow the win of level 101
    every: 3,           // one ad for every 3 levels won
    giftLevel: 85,      // an invited friend reaching this level gives both a month without ads
    giftDays: 30,       // "a month"
    minGapMs: 60e3,     // [guess] never two ads within a minute, however fast someone wins
  };
  const DAY = 864e5;

  /* Why this player sees no ad now ('' = ads may be shown). In order of the checks:
     off      RULES.ads.on is false (the switch for the whole game)
     web      not in the Android app, or an app without the ad bridge (too old)
     grandma  grandma mode
     counter  fewer than 500 players have their place
     level    level 100 not yet won
     pass     in a circle with a Familiepas
     free     a month without ads is running (a friend's gift) */
  function why({ on, app, care, founders, won, pass, freeUntil, now = Date.now() }) {
    if (!on) return 'off';
    if (!app) return 'web';
    if (care) return 'grandma';
    if ((Number(founders) || 0) < ADS.founders) return 'counter';
    if ((Number(won) || 0) <= ADS.fromLevel) return 'level';
    if (pass) return 'pass';
    if ((Number(freeUntil) || 0) > now) return 'free';
    return '';
  }
  // the reasons that can pass by themselves later in this session; everything before 'pass' rules out the consent question too
  const needsConsent = reason => reason === '' || reason === 'pass' || reason === 'free';

  const fresh = a => ({ wins: 0, shown: 0, last: 0, freeUntil: 0, used: {}, ...(a || {}) });
  // a level won while ads apply: one more towards the next ad
  function countWin(a) { a = fresh(a); return { ...a, wins: a.wins + 1 }; }
  const due = (a, now = Date.now()) => fresh(a).wins >= ADS.every && now - fresh(a).last >= ADS.minGapMs;
  function shown(a, now = Date.now()) { a = fresh(a); return { ...a, wins: 0, shown: a.shown + 1, last: now }; }

  /* Gifts: adGifts/<me> as read from the database ({ <other pid>: code }). Those not yet used, oldest first. */
  const openGifts = (gifts, a) => Object.keys(gifts || {}).filter(pid => !fresh(a).used[pid]).sort();
  // An ad is due and a gift waits: use it instead (a month from now, after any month still running).
  function useGift(a, from, now = Date.now()) {
    a = fresh(a);
    const start = Math.max(now, Number(a.freeUntil) || 0);
    return { ...a, wins: 0, freeUntil: start + ADS.giftDays * DAY, used: { ...a.used, [from]: now } };
  }

  /* The gift write when I reach level 85: one entry for the friend who invited me and one for me, in one PATCH.
     by = the player who made the invite I joined with (invites/<code>/by), code = that invite code. */
  function giftWrite({ me, by, code }) {
    if (!me || !by || !code || me === by) return {};
    return { [`adGifts/${by}/${me}`]: code, [`adGifts/${me}/${by}`]: code };
  }
  // The invite I came in with: the first circle I joined through a code (not one I started). cards: { <cid>: my card }
  function myInvite(circles, me) {
    const mine = Object.values(circles || {})
      .filter(c => c && c.members && c.members[me] && c.members[me].via && c.owner !== me)
      .sort((x, y) => (Number(x.members[me].t) || 0) - (Number(y.members[me].t) || 0));
    return mine.length ? mine[0].members[me].via : '';
  }

  const api = { ADS, why, needsConsent, fresh, countWin, due, shown, openGifts, useGift, giftWrite, myInvite };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalScope.AdPlan = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
