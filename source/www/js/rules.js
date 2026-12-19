/* Oma's Mahjong — the rules: every number you might want to tune, in one place.
   Also loaded by the family dashboard (site/dash), so it must not touch the page or the saved game.
   The pile itself (shapes, deals, the 4-slot tray, when ice and locks start) lives in layouts.js. */
'use strict';

// The site passes its launch flag in its generated HTML; the installed Android app has a native bridge.
const FAMILY_201 = typeof window !== 'undefined' && (window.__familyLaunch === true ||
  (typeof window.Android === 'object' && !!window.Android && /Android/i.test(navigator.userAgent || '')));
const RULES = {
  // aspect: ready-made levels and the daily puzzle are the same on every phone (made for this screen
  // shape). Levels 51 and 53-69 come ready-made (levels-early.js): the boards Gerda played (51 and 53
  // switched); 1-50 and 52 are still made for each screen; grandma's own levels follow her screen.
  // blockedFrom: a level number closes that level and all above it (e.g. while new levels wait for approval); null = all open
  levels: { blockedFrom: 350, aspect: 1.6 },
  tools: { fromLevel: 15,                      // 💡 Hint and 🔀 Schudden: one of each per level from here
    earn: { every: 5, stars: 3 } },            // from HELP.toolsGoneFrom on they have to be earned, per block of 5 levels (see board.js)
  // from this level: when no order of the remaining taps can fill the tray any more, the rest plays itself
  // (checked exactly, for at most maxTiles tiles left and within a search budget)
  autoFinish: { fromLevel: 50, sunFrom: 6, maxTiles: 24, budget: 200000, stepMs: 260 },   // sunFrom: the sunny route too, from its level 6, once the steep route is at fromLevel (owner 19 Dec)
  // the harder levels (www/hard.js): from measureFrom the test player designs each level so a
  // sensible player wins about `sense` of first tries; from `from` the levels get harder (a tile on
  // its own twin, face-down tiles where they hurt, deals tuned against the test player), the
  // target going from `start` to `end` at endLevel; from clockFrom the alarm clock.
  // pile: 'classic' (tower piles were tried: fewer choices, but more luck than skill)
  hard: { measureFrom: 70, from: 75, rebuildFrom: 80, clockFrom: 80, sense: 0.69, start: 0.42, end: 0.22, endLevel: 120, strongSense: 0.88,
    strongCurve: [[75, 0.70], [85, 0.60], [100, 0.45], [120, 0.35], [150, 0.30]],
    minTile: 54, minTileBig: 48, pile: 'classic' },
  // help with the alarm clock (features/clock/clock.js): the start card on a player's first `cards` clock levels; the calm clock
  // gives `calmExtra` moves more, is offered after the `calmAfter`-th ring on one level, and after `calmBack` levels won at the
  // first try the game asks whether the ordinary clock may come back
  // From the level after the first `cards` clock levels (86) there is no help; a grandma or grandpa gets it back on a level
  // after `backAfter` rings in a row there (features/clock/clock.js clockAid)
  clockHelp: { cards: 5, calmExtra: 5, calmAfter: 3, calmBack: 3, backAfter: 3 },
  /* PERFECT (owner, 2026-12-17: "You only get it if every level on steep route is no helpers and maybe if you beaten level 85 on
     steep"; "omas should get it always cause they're always perfect", with a switch to turn that off): the sign needs steep
     level `from` beaten and 3 stars on every steep level; a grandma-mode player (part 'perfect') always shows it. */
  perfect: { from: 85 },
  sunflower: { level: 20 },                    // the Zonnebloem avatar frame after this level (the look itself is every new player's start)
  score: {
    pair: 10, maxCombo: 5,                     // a pair is worth 10 × combo (up to ×5)
    perStar: 50,                               // bonus per star when a level is won
    goldMult: 2, lucky: 150, jokerFinale: 200,
  },
  winStreak: { first: 3, every: 5 },           // levels won in a row: a bonus star at 3, then every 5
  specials: { goldFrom: 20, jokerFrom: 30, jokerChance: 0.6 },
  // circles (features/circles): private rankings. Off until the database lock (sign-in) and the circle rules are
  // published; until then the ranking reads scores/ as before. pass: the Familiepas can be bought (Play Billing later).
  // extraBeforePass: allow circles that need the pass before it is on sale (tests). inviteBase: the address in invite links.
  // passApi: the purchase check (source/functions, needs Firebase Blaze); passUrl: the website's pass page (browsers only,
  // never shown in the Android app: Play's payments policy).
  circles: { on: FAMILY_201, launchFree: FAMILY_201, pass: false, extraBeforePass: false, inviteBase: 'https://omasmahjong.nl/play/', termsUrl: 'https://omasmahjong.nl/voorwaarden/',
    passApi: 'https://europe-west1-oma-mahjong.cloudfunctions.net/passApi', passUrl: 'https://omasmahjong.nl/familiepas/' },
  // ads (features/ads, plan 2026-12-07): only in the Android app, only once founders/count reaches 500, only past level 100,
  // never in grandma mode or for a circle with a Familiepas. on: the switch for the whole game (also needs the APK with
  // AdsBridge.java and the real AdMob ids in source/android/gradle.properties). The numbers are in ads/ads.js (AdPlan.ADS).
  // unit: the AdMob interstitial id (ca-app-pub-.../...); empty = the one built into the app. The app id itself is built in.
  // web: Google's game ads on iPhone and the web (ads/web.js; needs AdSense approval for H5 games and omajong.nl),
  // client: the AdSense publisher id (ca-pub-...); webTest: Google's test ads (never in a release). soloUrl: the website's
  // solo pass page (iPhone and web buy it there; the app through Google Play).
  /* The test family on Google Play (circles/screen.js maybePlayTest; owner 2026-12-18: "The current testers&friends
     family should be auto testers"). Members of the test family on Android (the app from omajong.nl, or a browser) get
     one card with two taps: join the Google Group that is the closed test's tester list, then the Play opt-in page, where
     Play installs its own build over the app (same signing key, the game stays). on: switch it on once the closed test
     has a build on Play. (window.__playTest: tests only) */
  playTest: Object.assign({ on: false, group: 'https://groups.google.com/g/omajong',
    optIn: 'https://play.google.com/apps/testing/nl.oma.mahjong', againDays: 3 }, typeof window !== 'undefined' && window.__playTest || {}),
  ads: { on: false, unit: '', web: false, client: '', webTest: false, soloUrl: 'https://omasmahjong.nl/reclamevrij/' },
  hearts: {
    showDays: 7,                               // "hartje onderweg / gezien" next to a name
    popupMs: 6500, popupWithMsgMs: 11000,      // a heart during a level (ready-made messages: quickMsgs in lang.js)
  },
  /* The Android app itself (core/update.js, the must-update screen). must: an app whose own number (Android.shellCode(),
     the versionCode of its APK) is below minShell gets a full screen that stays until the new app is installed (owner,
     2026-12-17: "make the players forcefully download the new APK"). minShell 123 is the APK of 2.02 ("Versie 1.0"),
     the first with shellCode and with the things that sleep in it for later (android/.../Extras.java). Raise minShell
     only when a new APK is a must again; must: false switches the screen off for everyone with the next game update.
     (window.__app: tests only) */
  app: Object.assign({ must: true, minShell: 123 }, typeof window !== 'undefined' && window.__app || {}),
  /* The move to the game's own address (features/move/move.js, source/website/README.md "Moving the game"). One switch:
     on = true in the release that moves. Then the Android app takes its updates from home, invite links point
     at the website, and the old web address shows "Oma's Mahjong verhuist" with a one-time handover code
     (handover/<CODE> = { pid, t, save }, valid codeMin minutes; the database rules accept it for an hour).
     home: where the game lives after the move; old: where it lived before (GitHub Pages, keeps working as a
     signpost). (window.__move: tests only, e.g. { on: true, home: <the test server> })
     prev (owner, 19 Dec 2026: "Can we make omasmahjong.nl the public facing site?"): the second move, from omajong.nl
     to omasmahjong.nl. omajong.nl keeps serving the same game at /play/ for good (old Android apps update from it, the
     old pages forward to omasmahjong.nl). A browser there hops over without a word (owner, same day: "I want this move to
     happen without players noticing and informing"): the whole save goes along, no moving screen, no welcome; a
     home-screen app there (iPhone or Android) simply plays on: its storage cannot come along without the re-install
     steps, and both addresses run the same game. */
  move: Object.assign({ on: true, home: 'https://omasmahjong.nl/play/', site: 'https://omasmahjong.nl/',
    prev: 'https://omajong.nl/play/', old: 'https://dennis10276.github.io/oma-mahjong/play/', codeLen: 8, codeMin: 50 },
    typeof window !== 'undefined' && window.__move || {}),
};

let globalLevelLock = null;
const blockedFrom = () => globalLevelLock ? globalLevelLock.from || null : RULES.levels.blockedFrom;
// sun: a sunny level is never closed (owner, 2026-12-18: they are made on the phone, nothing waits for approval)
const levelBlocked = (level, sun = false) => { if (sun) return false; const from = blockedFrom(); return from != null && level >= from; };
const blockedMessage = () => globalLevelLock?.message || tx('levelsOnHold', blockedFrom());

/* Help: what every player gets. (Grandma's extra help is gone; she keeps only her own, easier levels:
   PARTS below.) */
const HELP = {
  normal: {
    comboMs: 10000,                            // time to keep a combo going (everyone)
    lucky: { fromLevel: 10, perLevel: 1, chance: 0.3 },
    toolsGoneFrom: 50,                         // from this level on 💡 Hint and 🔀 Schudden only when earned: every level so far on 3 stars
    jokersGoneFrom: 50,                        // ... and no 🃏 jokers in the deal
  },
};

/* Grandma mode: one part, switchable per player on the family dashboard. 👵 Super-omamodus turns it
   on (by default only for grandma, see GRANDMA). Old settings for parts that no longer exist
   (gentle, adapt, retry, rescue, nudge, shuffleLater, lucky, keepTools, pro, news) are simply ignored. */
const PARTS = [
  { id: 'levels', group: 'easy', label: 'Zonnige route als hoofdknop', note: 'Spelen start de zonnige route (langzamer moeilijker, geen wekker); de steile route staat eronder' },
  { id: 'perfect', group: 'easy', label: 'Altijd PERFECT', note: 'Het PERFECT-teken staat altijd bij de naam, ook zonder de steile route. Zet uit voor een oma die het zelf wil verdienen' },
  // (solo: a switch of its own, never part of Super-omamodus. The developer's set: owner, 2026-12-18, features/figure)
  { id: 'dev', group: 'special', solo: true, label: 'Ontwikkelaar', note: 'Alles wat in de winkel voor munten te koop is, is gratis (om te testen). Wat je verdient blijft verdienen. Draagt de Grootmeester-set van level 999 (spelers verdienen die op level 999)' },
];
const PART_GROUPS = { easy: 'Makkelijker spelen', special: 'Bijzonder' };

/* Grandma: her player id, or a name starting with "Oma" (in case she ever reinstalls the app).
   `like` = players who always get exactly what grandma gets (OmajongTEST: to see what she sees). */
const GRANDMA = { pids: ['pmuy4wmdp17hbws'], like: ['pmuxw2uqkzcnbgx'], name: /^oma/i };
// Keep the test account available for diagnostics, but out of family competition.
const hiddenFromRanking = (pid, name) => pid === 'pmuxw2uqkzcnbgx' || /^omajongtest$/i.test(String(name || '').trim());
const isGrandma = (pid, name) => GRANDMA.pids.includes(pid) || GRANDMA.like.includes(pid) || GRANDMA.name.test(name || '');
// who else has Super-omamodus by default (besides grandma and OmajongTEST); Mama is not in grandma mode
const CARE = { pids: [] };
// players who start in English until they pick a language in the settings (Mama)
const START_ENGLISH = ['pmv13884fc9vndv'];

/* Settings per player, switched on the family dashboard (⚙️ per player): Super-omamodus and each part
   of it (PARTS). They are small events in plays/cfg-<pid>; the newest one per setting counts. A part
   never switched on its own follows Super-omamodus; that one, never switched, follows the defaults
   above (GRANDMA, CARE). Players in GRANDMA.like follow grandma's settings. */
const cfgKey = pid => pid.startsWith('test-') ? 'test-cfg-' + pid.slice(5) : 'cfg-' + pid;
const isCfgKey = id => id.startsWith('cfg-') || id.startsWith('test-cfg-');
const cfgPid = pid => GRANDMA.like.includes(pid) ? GRANDMA.pids[0] : pid;
function playerCfg(list) {
  const c = {};
  (list || []).filter(e => e && e.k === 'cfg').sort((a, b) => a.t - b.t).forEach(e => {
    for (const [k, v] of Object.entries(e)) if (k !== 'k' && k !== 't') c[k === 'care' ? 'super' : k] = typeof v === 'number' || typeof v === 'string' ? v : !!v;   // (care: the old name; numbers: e.g. redo)
  });
  return c;
}
/* A solo part (PARTS `solo`: the developer's switch) is always the player's OWN, also for a player who follows grandma's
   settings (GRANDMA.like, the test account): `cfg` = the settings that player follows, `own` = those of their own record.
   (owner on 1.0.3, 2026-12-18: "I cannot wear the 999 stuff as developer": for the test account the switch was greyed
   out on the dashboard and the game read grandma's record only) */
const SOLO_PARTS = PARTS.filter(p => p.solo).map(p => p.id);
function withOwnSolo(cfg, own) {
  const c = { ...cfg };
  for (const id of SOLO_PARTS) { delete c[id]; if (own && id in own) c[id] = own[id]; }
  return c;
}
// 👵 Super-omamodus: all parts at once
const isCarePlayer = (pid, name, cfg = {}) => 'super' in cfg ? cfg.super : isGrandma(pid, name) || CARE.pids.includes(pid);
/* (the part 'perfect', "Altijd PERFECT": not for a name that starts with "Oma" (owner, 2026-12-17: "we need a grandma
   verification by a age fill in quick not just oma in the name. Maybe if 70+ you get auto oma tag"). It follows the
   dashboard's Super-omamodus switch when that was set by hand, else it is on for grandma herself and for a player with
   the oma tag: `tag`, her own answer to "70 or older?" on her phone (features/grandma/grandma.js); the dashboard does
   not know that answer and shows the switch as it would be without it) */
const partOn = (id, pid, name, cfg = {}, tag = false) => id === 'dev' ? cfg.dev === true : id in cfg ? cfg[id]
  : id === 'perfect' ? ('super' in cfg ? cfg.super : GRANDMA.pids.includes(pid) || GRANDMA.like.includes(pid) || tag)
  : isCarePlayer(pid, name, cfg);
// the help one player gets: the same for everyone
const helpFor = () => HELP.normal;
// ---------- the database (Firebase Realtime Database) ----------
/* The Android test app ("Oma's Mahjong test", android/src/debug/.../TestChannel.java marks its WebView) plays in its own
   corner of the database, test/ (rules: firebase/rules_test.js): its own players, its own first-500 counter and no family
   ranking, so it plays exactly like a brand-new player, with circles on. Its player id also starts with test-. */
const IS_TEST_APP = typeof navigator !== 'undefined' && /OmaTestApp/.test(navigator.userAgent || '');
const DB_URL = 'https://oma-mahjong-default-rtdb.europe-west1.firebasedatabase.app' + (IS_TEST_APP ? '/test' : '');
/* The website's visit counter (Cloud Function siteHit, website assets/site.js): a player made in a tab that came from
   omajong.nl is reported there as "newplayer" for that visit (main.js siteNewPlayer). */
const SITE_HIT = 'https://europe-west1-oma-mahjong.cloudfunctions.net/siteHit';
if (IS_TEST_APP) RULES.circles.on = true;
/* Sign-in (Firebase Authentication). FIREBASE_KEY is the project's Web API key: public by design, it only
   names the project; the database rules (source/firebase/rules.json) decide who may read or write what.
   '' = no sign-in, every request goes without a token (the game as it was before the lock). */
const FIREBASE_KEY = typeof window !== 'undefined' && typeof window.__fbKey === 'string' ? window.__fbKey : 'AIzaSyAndhOmsRQf9dFTNII0MuUo6d0_lCpvQvo';   // (__fbKey: tests only; '' = no sign-in)
/* Google login on top of the invisible sign-in (js/core/auth.js, features/account/account.js). GOOGLE_CLIENT_ID is
   the project's OAuth "Web client" id (Firebase console > Authentication > Google > Web SDK configuration): public
   by design, like the key above. '' = no Google login anywhere (the game as before).
   ACCOUNT.need: 'optional' (offered once, a button in settings), 'circles' (Android app: circles and the Familiepas
   ask for Google first) or 'play' (Android app: no level before Google). The iPhone/web version never needs Google:
   there the player's name and the invisible sign-in are the account (owner, 2026-12-14).
   ACCOUNT.web: Google login also in a browser (a full-page redirect to Google and back, no popup). */
const GOOGLE_CLIENT_ID = typeof window !== 'undefined' && typeof window.__gClient === 'string' ? window.__gClient : '397009585733-9ocm41lie8rg8cvk1lsun0v9c4mktrsm.apps.googleusercontent.com';   // (__gClient: tests only; '' = off)
const ACCOUNT = { need: 'optional', web: true, offerFrom: 3 };
/* "Someone passed you" seintjes (owner, 2026-12-19: "we want them to be send when someone passes them in any way"): the
   Android app (1.0 and later, PushService) registers for push messages with these public settings of the Firebase project's
   Android app "Oma's Mahjong Android" (google-services.json; not secrets) and the game stores the address in push/<pid>; the
   server (functions/lib/passed.js) sends. on: false = no phone registers (the game as before). remind/remind.js. */
const PUSH = { on: true, app: '1:397009585733:android:1031e1da13928f2423852c', key: 'AIzaSyDLUySxPAmdO0mFl33PIiDjXTKEYwIaT7k', project: 'oma-mahjong', sender: '397009585733' };   // offerFrom: the Android app offers Google once, from this level
/* DB_AUTH: the current sign-in token, kept fresh by js/core/auth.js (game) or the dashboard's sign-in.
   dbAuthReady(): resolves once the token is fresh (or sign-in is not possible right now). */
let DB_AUTH = '';
let dbAuthReady = () => Promise.resolve();
// query: '?a=1&b=2' or 'a=1&b=2'; the token is added to it
const dbUrl = (path, query = '') => {
  const q = [String(query).replace(/^\?/, ''), DB_AUTH ? 'auth=' + encodeURIComponent(DB_AUTH) : ''].filter(Boolean).join('&');
  return `${DB_URL}/${path}.json${q ? '?' + q : ''}`;
};
async function dbSend(path, body, method = 'PUT', signal) {
  await dbAuthReady();
  return fetch(dbUrl(path), { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
}
async function dbGet(path, { strict = false } = {}) {
  await dbAuthReady();
  const r = await fetch(dbUrl(path), { cache: 'no-store' });
  if (strict && !r.ok) throw new Error('Database read unavailable');
  return r.ok ? r.json() : null;
}

/* A heart can carry a short message. The heart lives in hearts/<to>/<from>; the message in
   plays/msg-<to> (the database rules take pieces of at most 40 characters there, so a longer
   message is split over m0, m1, m2) and is matched to the heart by sender and time. */
const MSG = { max: 140, piece: 38 };
/* A restore code (js/features/restore): the dashboard writes { k: 'cfg', t, restore: CODE } into the
   player's settings; a new phone that types it takes over that player for 24 hours, then it expires. */
const RESTORE = { hours: 24, len: 6, chars: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' };
const restoreClean = code => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// the code that is valid now in a player's settings events ('' when none or expired)
function restoreCodeIn(events, now = Date.now()) {
  const last = (events || []).filter(e => e && e.k === 'cfg' && 'restore' in e).sort((a, b) => a.t - b.t).pop();
  if (!last || !last.restore || now - last.t > RESTORE.hours * 36e5) return '';
  return restoreClean(last.restore);
}

const msgKey = pid => pid.startsWith('test-') ? 'test-msg-' + pid.slice(5) : 'msg-' + pid;
const isMsgKey = id => id.startsWith('msg-') || id.startsWith('test-msg-');
function msgParts(txt) {
  const out = {}; let k = 0, cur = '';
  for (const ch of Array.from(String(txt).trim().slice(0, MSG.max))) {
    if ((cur + ch).length > MSG.piece) { out['m' + k++] = cur; cur = ''; if (k > 2) break; }
    cur += ch;
  }
  if (cur && k <= 2) out['m' + k] = cur;
  return out;
}
const msgText = m => [m.m0, m.m1, m.m2].filter(Boolean).join('');

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtN = n => Number(n || 0).toLocaleString(typeof locale === 'function' ? locale() : 'nl-NL');
const medal = r => r <= 3 ? ['🥇', '🥈', '🥉'][r - 1] : '#' + r;
