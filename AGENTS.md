# Working on Oma's Mahjong (for Codex, Claude and anyone else)

The owner uses more than one AI agent on this project. Read this before changing anything.

## Where things are

- `source/www/js/MAP.md` says which file in `js/` holds what.
- `source/` is the complete source: `www/` (the game), `site/` (download page and family
  dashboard), `tests/`, `tools/`, `android/`, `firebase/`, `analysis/`, `release.py`.
- The repository root (`play/`, `dash/`, `index.html`, `OmasMahjong.apk`) is the published site.
  It is written by `release.py`. Never edit it by hand.
- The old working folder on the owner's PC (`the old local folder`) is
  retired as a source. Work in a clone of this repository instead.

## Branches

- `main` is exactly what is live. Releases are made only from an up-to-date, clean `main`.
- Unreleased work lives on its own branch (`wip/...` or `claude/...`), one topic per branch. No pull requests while the
  app is in beta.
- `next` (owner, 2026-12-17: "A but I want every still from all the different features for my ok before or after its
  build"): ONE standing branch that collects finished features for the next release, so a bug-fix release can go out
  every day or two. It must always be releasable: green on the workflow "Tests" and on the "Phone check" when Android
  changed. A feature goes into `next` when all of these hold:
  1. The owner has seen and OK'd its stills: screenshots of every screen or pop-up the feature adds or changes, in the
     sunflower tiles on the sunflower field background (never the classic tiles). The OK may come on the design mockups
     before building or on the built screens after; if the built screens look different from what was OK'd, show
     them again. A change without anything to see (tests, tools, a hidden fix) needs no stills.
  2. Its branch has the latest `next` merged in (`git fetch origin next && git merge origin/next`; conflicts are fixed
     on the feature branch, never on `next`) and the workflow "Tests" is green on that commit (and "Phone check" if
     `source/android/` changed).
  3. Then: `git checkout next && git merge --no-ff <feature branch> && git push origin next`, and add one line to
     `source/analysis/next.md` (in the same push): what it is, the branch, when the owner OK'd the stills, and whether it
     needs new Firebase rules or a new APK.
  If `next` turns red after a merge, whoever merged fixes it at once or reverts their merge (`git revert -m 1 <merge>`).
  A feature that is not finished or not OK'd stays on its branch, or goes in switched off (`RULES.<x>.on = false`).
- Release from `next`: every day or two (or when the owner asks) one agent lists `source/analysis/next.md` for the
  owner (what is in it, rules or APK needed) and asks "release?". Only on the owner's yes: `main` takes `next`
  (`git checkout main && git merge --ff-only origin/next`, or `--no-ff` if `main` moved), then `release.py` as below;
  `next.md` starts a new empty list under the new version. Never merge into `main` or release without that yes.
- `wip/honest-observer`: the honest test player (no peeking at pictures a move would uncover, smart
  guessing, clock planning), re-fitted to real players on 2026-10-15, and the tools that remade
  levels 106-269 for 1.53. Its code is not in the game; only the level table it made is.

## Working together

1. `git pull` before you start, and again right before a release. Look at `git log origin/main`:
   another agent may have released in the meantime. Use the next free version number.
2. Small commits with a clear message. Never force-push `main`.
3. Release: `python3 source/release.py <version> --deploy` from the checkout. The full test suite
   must pass (`node source/tests/run.js`).
   Tests (2026-12-17): every push that changes `source/` runs the whole suite on GitHub in 4 parts side by side (workflow
   "Tests", `source/tools/tests.yml`, about 5 minutes): the green tick on a branch is that suite. A test that fails gets one
   second try alone at the end of `run.js`; passing alone counts as passed but is listed as FLAKY (fix its wait: wait for
   the state with `waitForFunction`, not a fixed `sleep`). Never make a test weaker to get it green. `SHARD=i/n` runs one
   part (split by `tests/timings.json`; refresh it with `TIMINGS_OUT=tests/timings.json node source/tests/run.js` when tests
   are added), `RETRY=0` turns the second try off. A test that keeps a browser tab busy for minutes is `heavy: true` (run a
   few at a time before the others); `cpu: true` is only for tests that compute in the Node process itself.
   Android workflows: Gradle runs through `source/tools/gradle_retry.sh` (tries again only on a download error such as
   Maven Central's 429) and fetches Maven Central from Google's mirror first (`source/android/settings.gradle.kts`). The
   Phone check retries its emulator only when `phone_check.sh` never started (its `started` marker); a check that ran and
   failed is a real failure. In `phone_check.sh` wait for a state (`wait_ok`), not a fixed sleep.
   The name players see is not the release number (owner, 2026-12-17: "we want to name 2.02 1.0"): release with the
   real number as always (`release.py 2.02`, then 2.02.1, 2.03 ...), because phones compare that number to find an
   update and 1.0 would be older than 2.01.5. Players see "Versie 1.0" (2.02), "1.0.1" (2.02.1), "1.1" (2.03):
   `shownVersion` in `www/js/core/save.js` for Settings and the "bijgewerkt" message, `shown_version` in `release.py` for
   the download page and Android's versionName (what Android and Google Play show; versionCode keeps counting up).
   Dashboards, play data and `version.json` keep the real number. Test: `t_version_name.js`.
   The new app is a must (owner, 2026-12-17: "make the players forcefully download the new APK"): an Android app whose
   own number (`Android.shellCode()`, its versionCode; older apps have none) is below `RULES.app.minShell` gets a full
   screen that stays until the new app is installed (`checkMustUpdate` in `www/js/core/update.js`, test
   `t_app_must.js`). It only comes once the website really serves a new enough APK: the APK workflow writes `apk.json`
   (`{code, name}`) next to `OmasMahjong.apk`, the website build copies it to omajong.nl/apk.json, and the game reads it
   first (a release puts the game live minutes before the APK; without this check phones would download the old app
   again and stay locked). Never in a level, in the test app, in a Play install, in a browser or on an iPhone.
   `RULES.app.must = false` switches it off with a game update. Raise `minShell` only when a new APK is a must again,
   and never above the versionCode that release will make.
   Ready for later (owner, same day: "think about things we would want in the future that would need a new apk"):
   `source/android/.../Extras.java` holds things the game does not use yet, all asleep until the game calls them:
   `Android.caps()` (what this app can do), `share(text)` / `shareImage(pngBase64, text)`, `webLinks(on)` (omajong.nl
   invite and /open links open the app; also needs /.well-known/assetlinks.json on the site), `pushOn(appId, apiKey,
   projectId, senderId)` / `pushOff()` (Firebase Cloud Messaging; answers `window.pushEvent`; no token before pushOn;
   a message whose data has `omaText` (+ `omaTitle`, `omaGo`, `omaKind` daily|week, `omaOpen` daily|ranking, `omaId`)
   is shown by `PushService` as one of the game's own reminders, same look and channels: that is how "someone passed
   you" can come later without a new app, cap `pushRemind`),
   `autostart()` / `autostartOpen()` (is the phone's "Autostart" switch on: 1, 0, -1 unknown; and its screen: see Reminders),
   `remindCanAsk()` (will Android still show its own notification question: 1, or 0 when allowed already, refused
   for good or Android 12 and older) and `remindChannelOn(kind)` (is that kind of reminder on in the phone's settings),
   `battery()` / `batteryOpen()` / `appSettingsOpen()` (is the app left out of battery saving: 1, 0, -1; the phone's
   own list for it; the app's page in the phone's settings. Never the direct "leave out of battery saving" question
   and no exact alarms: Google Play allows those only to chat, safety, alarm and calendar apps),
   `playUpdate()` (Google Play's own update screen). Use one only behind a switch in `rules.js` and after checking
   `caps()`; push and web links need the privacy page updated when they go on.
4. The APK signing key (`source/android/keystore/`) is never committed. Keep the same key, or installed
   apps cannot update. The Android shell is a Gradle project (`source/android/`, since December 2026).
   `release.py` raises the version in `source/android/src/main/AndroidManifest.xml`; with the key and
   Android Studio on the computer (the owner's PC) it builds and signs the APK there and checks the
   certificate. Without them (a fresh Claude or Codex session) just release as usual: GitHub builds and
   signs the APK right after the push (workflow "APK", `source/tools/apk.yml`, key in the repository
   secrets `OMA_KEYSTORE` and `OMA_KEYSTORE_PASSWORD`, added by the owner; it refuses any other
   certificate). The Google Play bundle comes from the workflow "AAB" (`source/tools/aab.yml`, Play
   upload key in `OMA_UPLOAD_KEYSTORE` and `OMA_UPLOAD_KEYSTORE_PASSWORD`). Never copy a key into a
   session. Play notes: `source/analysis/play-store/README.md`.
5. Write findings and plans to `source/analysis/`. Raw player exports go to
   `source/analysis/archive/` (ignored by git). Player data from the app is not secret: reading it
   from Firebase for analysis is fine.

## Levels and difficulty (decisions by the owner, 2026-10-15)

- Release 1.72 approved by the owner on 2026-11-20: "release it but only 314 and up. Cause thats what I played already on live".
  Repeated trap ideas get more tray pressure after the trap ("Before we said easy after trap when first time to see the idea
  which I would like to keep. But I see repeated ideas but no increased tray pressure on them"): in 314-349 every level whose
  ideas all appeared before gets 5 pressure parks after the clock (idea seen 1-2 times) or 8 (3+), measured with the builder's
  feel.js expert. First appearances (315, 325) and everything through 313 are unchanged. Only pictures of tiles taken after the
  clock changed: tiles, face-down tiles, specials, clocks and every picture on the route to the clock are identical to 1.71; each
  board keeps its exact clock minimum, its strict witness and every losing move on the way to the clock. Changed boards (34) and
  all repeats past 349 use save revision 13. Evidence: `source/analysis/repeat-pressure-314-349.json`, builder `4cb8d603`.
- Release 1.71 approved by the owner on 2026-11-18: "You may release 1.71 with these new reshaped levels".
  Adds the validated authored boards 301-349, reshaped with their clock limits, traps, special effects and
  prerequisites preserved. Ordinary boards fit at least 58 px on the 392 x 730 reference phone; tenth levels
  use the approved smaller-tile exception. Levels through 300 and their save revisions stay unchanged.
  New boards and repeats use revision 12; repeats now span 150-349. No authored 350+ boards are included.
  Evidence: `source/analysis/refit-301-349.json`, builder `9799afaf`, candidate `6bdf6ddf`.
- Release 1.70 (owner, 2026-11-16: "is codex done with 251-299? if so, release 1.70 for the new levels 251-299 with wip/top-tools"):
  levels 251-299 brought to about 60 px like 100-249 (every ordinary level at least 58 px on the 392 x 730 reference, at most
  6.5 wide and 8 rows, no tile straight on one tile), each with the same trap (exact clock route and spare, special effects and
  prerequisites, wrong moves, own proof; Codex Tasks 20-24, `source/analysis/refit-251-299.json`, `refit-release.md`); approved
  swaps 262<->260 and 277<->280. Saved games on a changed board restart (per-board save revision, `boardVersions`); progress
  and stars stay. Display: 12 px between the tray and the pile (1.69 left 2 px; Gerda, level 219), hint and shuffle as coins
  beside the tray instead of a row under the pile (screen-made levels keep their shape: measured as if the old 48 px row were
  there). Levels 301-370 (builder) are not in this release.
- Release 1.69 (owner, 2026-11-14): levels 250-300 are hand-designed trap boards (ice, locks, keys and the clock
  linked in chains), placed by the owner's own lab verdicts, without bot ratings; 96-tile boards only on levels ending
  in 0. Levels below 250 are unchanged. Saved games on 250 and up start again (generation 9: table fields
  `designedFrom` / `designedVersion`, `Hard.designVersion`); levels past 300 repeat 150-300 mirrored. Display: the
  clock counter stays inside the board, a frozen key or lock shows both markers, a frozen tile's tap lights every
  tile that thaws it, a tap on an untakeable frozen/locked tile shows what it needs; the pile gets 2 px of side
  room and narrower bars when the height limits it, so tiles stay 54 px on the reference phone. Details and the
  level list: `source/analysis/levels-250-300-2026-11-14.md`. The builder lives on `wip/cc-builder-loop`
  (`source/tools/builder/bank/`, decisions in `source/analysis/builder/LEVEL-DESIGN-FACTS.md`); only the table it
  wrote is in the game. The owner approved release with "Release" on 2026-11-14.
- Exception for levels 1-3 (2.02; the owner approved the 2.02 package that contains it on 2026-12-17: "Do the recommended.
  Make it all"): levels 1, 2 and 3 have 24, 36 and 48 tiles instead of 56, 58 and 60 (`FIRST_TARGETS` in `www/layouts.js`),
  on the steep and the sunny route, so a new player's first win comes within about two minutes. Their points stay what they
  were (`ptsScale` against the old size); a game saved on the old board starts again (the tile count differs), stars stay.
  Level 4 and up are unchanged (`tests/t_d_levels.js` compares targetFor with the old rule up to 600). Measured with
  `tools/sim/first_levels.js` (`analysis/first-levels-2.02.json`). Nothing else in 1-91 changes.
- Latest decision (2026-10-16, release 1.54): levels 1-91 stay fixed; 92-269 are reordered using
  both fitted personal players, including retries, in five-point ease bands with smoothing.
  Each complete 1.53 board is preserved exactly, with large boards every tenth level. See
  `source/analysis/reorder-92.json`, its mapping/review, and `source/tools/sim/reorder_honest.js`.
  The offline calibrated engine is frozen in `source/tools/sim/honest/` at commit 316f3b1;
  experimental move-cloning models are not used. Saves through 91 retain generation 7;
  reordered levels use generation 8. Progress, stars and old recordings are not rewritten.
- Historical 1.53 decision: levels 1-105 stayed as they were (75-105: the 1.52 boards), except 94, 98 and 101: in 1.53 their
  pictures were swapped to make them fairer (strong player 10-19% -> 40-59%).
- Levels 106-269 were remade in 1.53 for a new curve, measured with the honest test player
  re-fitted to real play (branch `wip/honest-observer`, `source/analysis/honest-refit.md` there):
  the strong player (fitted to Topspeler) wins about 54% of first tries at 106, 45% at 150,
  then 40% to 269; no level below 20%. Each level is a 1.52 board with its pictures swapped
  (positions, face-down tiles, specials, clock and solution kept). Big boards only on every 10th
  level. Measurements: `source/analysis/remake-1.53.json`; tools: `source/tools/sim/refit/remake_*.js`
  on the branch. The stored chances in the table (fields 8 and 9) for 106+ are the new sensible
  and strong players; up to 105 they are still the old focused measure.
  In 1.54 these packed ratings travel with their boards: use `Hard.ratingModel(level)` rather
  than assuming the model from the level number. The new order uses separate personal ratings
  in `reorder-92.json`, not those legacy packed ratings.
- `Hard.target` / `strongCurve` in the game are the OLD measure (old test player); do not use them
  to judge 106+. Use the branch's test player.
- Keep the current skill level roughly (tray pressure as it is). The alarm clock stays as it is.
- Face-down share: measured later as a side project of the honest test player.
- Everyone plays the same levels (owner, 2026-10-16; from 1.55). Before, levels below 70 were built
  live for the screen shape (and the deal could stop early on a slow phone), so a level could be
  very different per phone (level 51: about 2% on Gerda's screen, 98% on PUK's).
  The family had passed level 52, so the change starts there: levels 51 and 53-69 of the normal track
  come from the ready-made table `www/levels-early.js` (`source/tools/build_early.js`, `--check`
  tests it); 1-50 and 52 are still made for each screen as before. The standard is the board Gerda
  played ("don't make it easier for her"): her recorded boards (`source/analysis/early-gerda.json`,
  from `source/tools/early_from_replays.js`), and for levels she had not played yet the board made
  for her screen shape (1.6). Her very hard 51 (strong test player under 1% first try; she needed
  17 tries) and her 53 are switched: level 53 is now her 51, level 51 her 53. The daily puzzle is made
  for shape 1.6 (`RULES.levels.aspect`). Grandma's own track still follows her screen. The
  extra-large tiles setting is removed (it changed the level). Keep the table: changing it changes
  levels people are playing.
- The sunny route's climb (owner, 2026-12-18: "We want to fix 1-100 and then let the climb adapt like it does now. If the
  player has a higher level on steep route then current sunny then I want it to be made harder and harder without limit if
  they keep winning"; design and plan `source/analysis/sun-climb-2026-12-18*.md`). Sunny levels 1-100 are fixed (the old
  care rule: a few face-down tiles on top, high first-try target). From 101 every level has a place on a climb
  (`CARE_CLIMB`, `Layouts.careFit` from the sunny tries `S.att.Z<n>`): 0 = 8% face-down (family rule) / 75% target,
  100 = the family's 40% / 42%; one place per level, 10 back after a level of 4+ tries, 3 up after 3 first-try wins in a
  row, at most 20 ahead of plan and never past the family. Steep ahead (`S.level` above the sunny level when it first
  opens): neither limit, and the climb starts higher (owner, same day: "start higher and climb from there"): at 101 half a
  place per steep level past 101 (`CARE_CLIMB.head`; steep 150 = place 25, steep 300 = the family level, 500+ = the end
  point); past the family the share and target move over the next 100 places to the end point 70% / 15% and stay there.
  The head start counts only where the climb begins (no stored place yet); a stored place is never lifted.
  The sunny route is never closed (owner, 2026-12-18: "Yes" to keeping it open past 349): `levelBlocked(level, sun)`
  is false for sunny levels, for the built-in gate (`RULES.levels.blockedFrom`) and the dashboard's alike, because sunny
  levels are made on the phone and nothing waits for approval. Test: `t_level_gate.js`. Worked out once when a level first opens and kept in `S.sun.careAt` (every try the same board; logged
  as `cp`), going on from the last stored place below it (`careAtFor` in board.js), so grandma's climb, which started at
  157 before, carries on without a jump. Pile sizes follow the sunny tile rule (`t_sun_size.js`). Never the alarm clock;
  ice and locks stay. Tests: `t_layouts.js`, `t_grandma.js`. History: 1.61 caught her up with the family over 119-143,
  1.88 restarted the climb at 157 ("She's struggling too much": 36 tries on 156, 50+ on 157).
  OmajongTEST follows its own tries on this climb, not grandma's.
  On the dashboard (owner, 2026-12-18: "Make it clear for me on the dash on what difficulty a sunny level is played by a
  player"): `site/dash/sun-level.js` puts one line under every sunny level in Alle levels (🟢 makkelijk 0-33, 🟡 gemiddeld
  34-66, 🟠 pittig 67-99, 🔵 familie-niveau 100, 🔴 zwaarder dan familie 101-199, 🔥 maximaal 200; the place, the
  face-down share from `Layouts.careDiff`, and ▲/▼ when the climb moved more than its one step, with the reason) and the
  card "🌻 Zonnig nu". 1-100 show "vast · oma-niveau", a try without `cp` "moeilijkheid onbekend". The start event of a
  sunny level carries `sa: 1` when the steep route is ahead. The dashboard loads `play/layouts.js` and works without
  `careDiff` (an older game). Test: `t_dash_sun.js`.

- Two routes (owner, 2026-12-15: "build it like this. The perfect is only obtainable from the steile route. For normal players
  the steile route is the spelen button and the zonnige route under it. No clock on the sunny route"). ⛰️ Steile route = the levels
  everyone has (`S.level`, `S.stars`, `S.lvlPts`, saves `L<n>`). 🌻 Zonnige route = grandma's own track (`care`, never the clock)
  with its own progress `S.sun = { level, stars, pts, careAt }`, saves `Z<n>`, tries/fails `Z<n>` (`features/grandma/grandma.js`).
  Anyone plays both from home: Spelen plus a square route tile beside it (owner 15 Dec: the first slim bar under Spelen "should be
  slicker"). Spelen plays the sunny route in grandma mode (part `levels`) and for anyone whose sunny level is higher than
  their steep one (`playSun()`, owner 15 Dec); the tile then shows ⛰️ Steep. PERFECT and the
  3-star filter count the steep route only; points of both count; the ranking shows `topLevel()` with `sun: true` (🌻) in
  `scores/` and circle cards (rule field added: the owner must publish the new rules.json, until then the phone sends without
  `sun`). Grandma-mode players' existing levels moved once to their sunny route (`moveCareToSun`, `S.sunV`); their steep route
  starts at 1. The daily puzzle is one for everyone. Ads, the founders seat, the sunflower frame and level trophies use the
  higher route. Design: project files `grandma-mode/design.md`. Tests: `t_routes.js`, `t_grandma.js`.

- Who shows PERFECT (owner, 2026-12-17: "You only get it if every level on steep route is no helpers and maybe if you beaten
  level 85 on steep"; chosen: "Yes from steep 85. Grandma's always show it but we need a grandma verification by a age fill in
  quick not just oma in the name. Maybe if 70+ you get auto oma tag"; from 2.01). Before, one steep level won without a helper
  was enough, so grandma showed the sign after her first steep win. Now `isPerfect()` (`family/ranking.js`): steep level 85
  beaten (`RULES.perfect.from`) and 3 stars on every steep level; or the part `perfect` ("Altijd PERFECT" in `PARTS`).
  That part is on for grandma herself (her pid) and for a player with the oma tag; the family dashboard switches it per
  player (an explicit switch wins; the family owner's own switch comes with the owner switch on the member card, not built).
  A name starting with "Oma" does NOT give it (it still makes the sunny route the Spelen button, as before).
- The oma tag (`features/grandma/grandma.js`): once, on the home screen, a player with a name is asked "Ben je 70 jaar of
  ouder?" (`askOma`). Yes = `S.oma70 = true` = the tag: always PERFECT, with "Voor ons altijd PERFECT 🌻" on her plaque. Her
  route stays her own choice. Yes/no, not an age: the game never learns that a player is a child. Since 2.02 (design H, the
  owner: "should also give a grandma mark or something ... so that players dont just do that to get a perfect sticker") the
  answers are "👵 Ja, ik ben oma" / "👴 Ja, ik ben opa" / "Nee": `S.gp = 'oma' | 'opa'`, and the mark 👵 / 👴 (`gpMark`)
  shows beside the name on rows, the climb, the family box, the card (pill) and the plaque. No mark, no gift: the always-PERFECT
  counts only with `S.gp`; a yes from before 2.02 is asked once "Oma of opa?" / "Toch niet". The mark is no longer
  phone-only: whether you are an oma or opa (only when you say so yourself) is visible to your family, through the field
  `gp` in `scores/` and circle cards (rules: 'oma' or 'opa'; sent with the `dPts` fall-back, so ONE publish of rules.json
  covers both; until then the mark shows only on her own phone). The privacy page lists it. Never logged in events; the
  "70" answer itself is never uploaded. Settings: "Ik ben 70 of ouder" 👵 Oma / 👴 Opa / uit. A restored or new phone asks
  again. The dashboard does not know the answer: its "Altijd PERFECT" switch shows Uit for such a player until switched by
  hand. Other phones show what is in `scores/<pid>/perfect`: a phone on an older version keeps its old sign until it
  updates. No rule change. Tests: `t_grandma.js` (oma tag), `t_family_ranking.js`, `t_week_win.js`, `t_dash.js`.

## The first five minutes (2.02 part D; the owner approved the 2.02 package on 2026-12-17)

- A new player's first level opens the first lesson (`LESSONS.start`, `www/js/features/lessons.js`) instead of the text
  explanation (`showIntro` in `core/screens.js` hands over when `firstLessonDue()`): three tiny levels she plays herself
  (small piles like the game's: six tiles side by side, a pair with the hand, then alone; a block of six with two tiles on top and tiles waiting in the 4 slots; a block of eight with two on top and one
  face-down tile, alone, ending with "now the real game"). Skip and the language switch from the first card. Finished or
  skipped it sets `S.seenIntro`/`S.seenTray` and logs `intro {step, skip}`. A player with `S.seenIntro` never gets it by
  itself; Settings > How to play > tile tips plays it again. Tests: `t_d_first_lesson.js`, `t_lessons.js`.
- The home screen grows (`www/js/features/start/grow.js`, `homeGrow()` at the end of `renderHome`): a new player sees
  Spelen, the greeting and the settings; level 2 adds Dagpuzzel, coins, Levels (and the tip); 3 Winkel, Prijzen, tasks,
  the goal bar, the family button, Kalender; 4 Ranglijst; 5 (or 3 lost tries in a row on a level) the route button. Each
  new button has a "Nieuw" badge until tapped (`S.seen`, event `home_new {id}`). A player from before 2.02, a restored
  player or one who wiped progress (all have `S.seenIntro`) sees everything at once (`S.seen.all`); a player who came by an
  invite or family link, or has a family, has the family button from the start. grow.js only hides: nothing is locked and
  no button changes what it does (grandma mode keeps its own Spelen). Numbers in `GROW_RULES`. Tests: `t_d_home_grow.js`.

## The week ranking as a race (2.02 part F; the owner approved it on 2026-12-17: "Do the first")

- `www/js/features/family/race.js` (numbers in `RACE_RULES`, plain logic in `RaceCalc`). The week page's tile names the nearest
  goal (the person directly above, the next cup, a new record, or alone "jezelf van vorige week") with a ▶ Speel button that starts
  what the home Spelen button starts, and one honest line only when true today ("Eén winst is genoeg (+15)", the daily
  puzzle, two or three wins; nothing past three). First place: "Je staat N pt voor op X". Sunday: "⏳ Laatste dag", no countdown.
  One zoomed track (0 to the first cup above me and the one I chase) with at most 5 figures: me, then the one above, the one below,
  the second ones; a figure with no free spot (low or high) is left off, so none covers another. The All-time page is unchanged.
- The tile's size and moves (owner, 2026-12-18): the week tile is exactly as tall as the All-time tile (184 px, test "race tile: as
  tall as the All-time tile"), so a swipe does not jump and more rows fit. To fit, the honest line (or "🥇 45 pt voor op X" in
  first place) takes the place of "🏁 N punten" in the top line (the points only show there when there is no line), the chip is
  "⏳ tot zondag", "(+15)" instead of "(+15 punten)", and the cups sit on the bar. Where I am: my picture is the big one with a
  pink rim and "jij · N" under the track, the white bar ends at me, the one I chase has
  an orange rim. Every picture is a button with a button's edge, mine too (my own card); a finger taps one until a picture was
  tapped once (`S.rkTap`). Each visit (`raceIntro`): I run along the track to my place, the others pop up, and on both pages the
  list glides to my own row when it is below the fold (`rankSpotMe`, once per page per visit, not after she moved the list); my
  row pulses, the row above nods. A redraw during the moves goes on where they were (`--el`).
  Nothing moves with reduced motion.
- Rows (one sub-line, ellipsis): "+20 vandaag" / "vandaag nog niet gespeeld" from the score line's `dPts` ("YYYY-MM-DD:n", the day
  inside because a circle card's `t` is its join time; a line without it shows nothing), "▲ 1 plek" since my last look
  (`S.rkSeen`), "📈 Stijger" Thursday to Sunday (largest gain over their own last week, last week played, 30+ points, ties share).
  Monday: last week's Stijger is named in the welcome card / podium and gets 10 coins once (`src: 'riser'`, event `riser`).
- A row is one glance (2.02 H, `designs/H-cards-and-oma-mark.md`, the owner OK'd it 2026-12-17): place, picture, name + PERFECT
  (the name keeps at least 8 letters), ONE line under it (week: `raceRowLine`, first of "📈 Stijger · +55 vandaag", "+40 vandaag
  [· ▲ 1 plek]", "vandaag nog niet gespeeld", nothing; all-time: nickname, else prize avatar, else last seen), the points (a small
  🌻 before them = sunny route), the heart. Last seen, heart seen, prize avatar and route words are on the card behind a tap.
  No line of explanation under the list, no chip of words between the rows, no striped "what is left" piece on the track
  (owner, 2026-12-18: "This doesnt need explaining. It will just work when someone does it"; "I dont like this way of showing
  how far till the next person"): the distance is in the tile's headline only.
- The card behind a tap on a row or a track figure (2.02 H, `www/js/features/family/card.js`, `openRankCard(pid)`; it replaced
  the figure card and the circles player card): picture, name, pills (Stijger, #1 deze week), PERFECT with its reason; between
  you and them (above: "X staat 15 pt voor je" + the tile's honest line + Speel; below: the lead + "Vandaag al +55 gehaald",
  no Speel); this week / today / last week; one line "⛰️ level 14 · ⭐ 39 · 📅 ✔" and a small line with last seen / heart
  seen only when there is any (nickname and prize avatar are pills); a heart, then Sluiten (+ Blokkeren · Melden ·
  Verwijderen with circles). It is a tall sheet with the whole figure on top (24vh with the row of worn pieces from
  `figWornHTML`, 30vh without) and must fit without scrolling: 1.0 at 392x800, 0.85+ at 360x640 (test "cards H 2b").
  In the rows PERFECT sits small on the picture itself (owner, 2026-12-17), a tap on it still opens the plaque.
  My own card: the tile's goal with Speel, my day streak, "Poppetje aankleden". No new reads. Events `card {w: me|up|down}`,
  `race_go {g: 'card'}`. A blocked player gets only the old small card (`openPlayer`) to unblock or report.
- One line of family news on top of the list (replaces the sunny wink there), worked out on the phone from `S.rkSnap`: daily puzzle
  won, new level, cup, passing someone, Stijger. Never about the player, never bad news. "meer ›" opens a sheet of 5 with one-tap hearts.
- `dPts` (and since 2.02 H `gp`, the oma/opa mark) are new fields in `scores/` and circle cards: rules.json carries them; until the
  owner publishes the new rules the phone sends without them (one extra request) and nobody shows the day line or the mark. Tests: `t_f_race.js` (Node), `t_f_ranking.js`.

## The alarm clock, taught in the game (owner, 2026-12-16; from 2.01)

- Why: a family player quit at the clock (27 tries on level 80, 27 on 82, never won 82; 40 of her 54 tries ended with the
  clock ringing). The film did not teach it and the level gave no sign of where to begin. The owner: "full revamp of that
  and how we prevent this in the future", "This goes in 2.01". Findings and numbers: `source/analysis/clock-lessons-2026-12-16.md`.
- Played lessons (`www/js/features/lessons.js`): the first clock level opens three tiny levels she plays herself, in her own
  tiles and background, on the whole screen. A hand points at the next tile, one sentence at a time, only the tile under
  the hand answers; the third lesson she plays alone (the hand comes after 4 s). A lost lesson starts again; "skip" shows
  after two lost tries. Nothing of a lesson is saved, logged or counted (`G.film.lesson`). The clock film is gone; ice,
  lock and the tray pair are still films (`features/intro.js`); the same engine can carry them (`LESSONS.<kind>`). Tests: `t_lessons.js`.
- On the level (`www/js/features/clock/clock.js`, `board.js clockBadge`): the tiles lying on the clock tile have an orange
  rim (`.on-clock`, `onClock()`), the counter says "8 zetten". On a player's first 5 clock levels (`RULES.clockHelp.cards`)
  a sheet at the edge of the screen says where the clock lies and what lies on it; the same sheet opens on a tap on a
  clock tile that cannot be taken. A sheet (`openSheet`) never covers the tile it talks about.
- Who gets that help (owner, 2026-12-18: "I dont want to see this as a good player", "Dont show it to anyone on steep
  route. Only grandma or grandpa's"): `clockHelpOn()` in clock.js = the oma/opa mark (`gpOf(S)`) or grandma's own phone
  (`isGrandma`). Everyone else sees the bare clock with its number: no start card, no hand, no rims, no word after the
  number, no sheet on a tap. The played lessons keep it all; the ring message and the calm clock stay for everyone.
  The word alone ("8 zetten") stays for everyone while the clock is new: up to level `clockFrom + clockHelp.cards` (85),
  `clockWordOn()` (owner, 2026-12-18: "keep that for the first 5 clock levels then skip the moves").
- No help from level 86 (owner, 2026-12-18: "make sure that normal players dont get any help after 85"; grandmas "Only get
  it back once they lose a clock level to the clock 3 times in a row"): on steep levels above `clockFrom + clockHelp.cards`
  the clock is bare for everyone: no word, no rims, no card, no sheet on a tap, no "Laat zien waar ik begin", no calm clock
  (not offered, and one switched on earlier gives no extra moves there; the Settings row hides once a normal player is past
  85), no "5 zetten" warning; the ring message only says after how many moves it rang (`clockText`). A grandma or grandpa
  gets all of it back on that level after `clockHelp.backAfter` (3) rings in a row there (`S.ckRing.r`, a full tray sets it
  back to 0, `clockStuck`); the third ring then offers the calm clock. It stays back on that level until she wins it
  (`S.ckRing.h`). `clockAid()` / `clockHelpNow()` in clock.js. Levels 81-85 and the played lessons are unchanged.
- Where the clock's number sits (owner, 2026-12-19, level 220: the number sat on the covered clock tile's lower edge, over
  the tile below, and jumped above the tile once it came free, so the clock looked a layer lower: "Wekker logo on tile
  should be consistent top preferably but if not possible don't switch"): `Layouts.clockSpot` picks ONE spot from the
  board as dealt and `clockBadge` keeps it for the whole level: above the top right corner, above the top left corner when
  only that shows, or inside the tile's lower part when no top quarter shows (18 levels on 2026-12-19, may only shrink).
  Test: `t_clock_spot.js`.
- The ring message says what still lay on the clock. "Laat zien waar ik begin" starts the level again with the hand on the
  level's own stored solution up to the clock tile and on until the tray is nearly empty (`clockGuide`). Only when she
  asks: the 1.68 rule (no automatic tips between tries) stands. Every clock level needs a stored solution that reaches the
  clock in time (`t_clock_help.js` plays them all).
- The calm clock (`S.calm`; owner: "calm clock fine but not with a blue thingy", so the counter is the Play button's green):
  5 moves more on every clock (`RULES.clockHelp.calmExtra`), offered after the 3rd ring on one level, switched in Settings or
  in the sheet on the clock tile. It costs the third star like a helper (`win.js starsFor`), so PERFECT needs the ordinary
  clock. After 3 levels won at the first try the game asks whether the ordinary clock may come back (then after 6, 12).
  It is not a third route and has no mark in the ranking (that would need a new field in the database rules).
  Events: `calm { on, why }`, `guide`, help messages `clockCard`, `clockRing`, `calm`. Tests: `t_clock_help.js`.
- The clock rule (owner, 2026-12-16: "we shouldn't have a deep unseeable clock like this so early. Maybe even at all. In 350+
  I even made the decision I always want to see a corner and big digging is not wanted"; "81 was doable and 80 and 82 made
  [her] give up"). `source/tools/sim/clock_rule.js` measures a level (`facts`, `check`): a corner of the clock tile always
  shows, and at most `cap(level)` tiles lie on it (0 on 81-83, 1 on 84-89, 2 on 90-109, 3 from 110); through 109 those
  tiles are also face-up, not locked or frozen, each with a twin she can take at the start, and so is the clock's own twin.
  Level 80 has no clock: the first clock is 81.
- Clocks of 80-109 moved in 2.01 (`source/tools/sim/clock_ladder.js`, report `source/analysis/clock-ladder-2026-12-16.json`):
  the SAME boards (tiles, pictures, face-down, ice, locks, keys untouched), only the clock sits on another tile, with a new
  count (the lesson's way: take what lies on it with its twin, then the clock; plus 7 moves on 81-83, 5 on 84-89, 4 on 90-99,
  3 on 100-109), new stored chances (fields 8, 9) and a new stored solution (field 10). 20 clocks lie free, 8 have one tile
  on them, 1 has two; 97, 98, 103 and 104 could not meet "twin in reach" with any tile of their board (listed in the test).
  Never harder for the test players than the buried clock was. Saved games on 80-109 start again (`boardVersions` 14);
  progress and stars stay: say so in the release notes. The older release gates (`t_gate2_versions`, `t_refit_versions`,
  `t_reorder_honest`) judge the rows as released, through `clock_ladder.released()`. Test player's first-try win over 80-109:
  sensible 24% -> 42%, strong 41% -> 61%. Boards 80, 82, 84 and 86 stay hard with any clock (the tray, not the clock):
  easing them means swapping pictures, which is not done.
- Clocks from 110 moved on 2026-12-18 (owner: "fix the 59 buried clocks"; "We do not want face down alarms. Also minimum
  15 moves"; "max 25"; and, on a first try that put clocks anywhere on the board, "why you do this so illogical?").
  `node source/tools/sim/clock_ladder.js --from 110 --to 349 --write`, report `source/analysis/clock-ladder-2026-12-18.json`.
  The clock stays where the designer put it: on its own pile, moved up to the deepest tile that shows a corner with at most
  3 on it, never face-down; only where no tile of the pile fits, the nearest tile beside it (BESIDE in
  `tests/t_clock_rule.js`). Moves: its own count, at least 15, at most 25. "Levels can get harder but not easier", and
  when the clock is reached too quickly "we dont make the clock lower but put on tiles on the route to the clock": where
  the test players (sensible + strong) did better than in 1.0, (A) pictures swap places so the partners of the tiles on
  the clock lie deeper (`deepen`, `swaps` in the report); only where that was not enough (B) one new pair is added, one
  tile on the clock's pile, its partner far away, both resting wholly on two or more tiles below (`addRoute`, `added`
  and the old tiles/pictures in `board`; ADDED in the test). No level of the 58 is easier than in 1.0. Boards 272 and 300 changed
  places ("Keep the origional 272 as 300", the coming boss level): 300 is the original 272, clock and all (excused from
  "at most 3 on it", the corner shows); 272 has 300's board. The stored chances of the designed boards stay 0. Saved games
  on those levels and past 349 start again (`boardVersions` 14, `repeatVersion` 14); progress and stars stay.
- For whoever makes levels (350+, a re-made board) or a new mechanic: every clock level must pass
  `clock_rule.check(level, d)` (the test fails otherwise: no level has an excuse), and every
  clock level keeps a stored solution that reaches the clock in time. A new mechanic that can lie on a clock tile counts as
  "closed" in `facts()`; teach it with a played lesson (`LESSONS.<kind>`), not a film.
- Mockups and screenshots for the owner are always in the sunflower look, never the classic tiles (owner, 2026-12-16).

## Predictions on the dashboard

- Off since 2026-10-22 (owner: not good enough). The Voorspelling card is gone and predict*.json is not
  downloaded; `dash/?pred=1` still shows the old card. Codex and Gemini are making better predictions,
  to show in the live game and the level cards: switch them on there when the owner approves. The files and
  notes below stay as they are.

- Release 1.56 only improves tutorials; all boards are identical to 1.55. Current
  predictions carry the same numbers under version 1.56, with 1.55 registered as
  comparable on all levels and its original file preserved in `predict-1.55.json`.
- Release 1.57 adds actual help-message events to Live verloop; boards and
  prediction numbers are unchanged. The 1.56 file is archived as
  `predict-1.56.json`, and both 1.55 and 1.56 remain comparable on all levels.
- Release 1.58 only makes starting, matching and the lessons smoother; boards and prediction
  numbers are unchanged. The 1.57 file is archived as `predict-1.57.json`; 1.55-1.57 stay
  comparable on all levels.
- Release 1.59 adds the game tips (js/coach.js); boards and prediction numbers are unchanged. The
  1.58 file is archived as `predict-1.58.json`; 1.55-1.58 stay comparable on all levels.
- Release 1.60 fixes the game tips (a better route never takes the clock after its last move) and makes
  the ice, lock and pair explanations real-game films in the player's theme; boards are unchanged
  (predictions are off on the dashboard, predict.json stays at 1.59).
- Release 1.62: on a level with game tips the plain "the alarm went
  off" window (no own film) is no longer logged as help. In 1.59-1.61 it was, so the dashboard showed
  "Uitleg getoond: Wekker" after every lost try (Mrs. Doubtfire, level 132) although the player only saw
  one line. The dashboard also leaves those old one-line messages out.
- Release 1.63: finished attempts cannot be saved/resumed as partial duplicate replays;
  replay uploads time out after 15 seconds and retry on return to the foreground. In Alle levels,
  replay buttons use active duration: under 60 seconds muted red, 60-119 seconds green,
  120+ seconds stronger green, unknown duration neutral. Boards and predictions are unchanged.
- Release 1.64 (owner, 2026-11-06): the peek pair (a turned-over face-down tile and its free twin go together
  without a tray slot, even with 3 waiting) is known to the hint and to `Hard.validSolution` (with `g.down`).
  The hint prefers a way without such a pair; when the pair is the only way out it shows only the face-down
  tile. A tap on a locked tile, free or still covered, wiggles the keys, and tiles lying on a buried key turn
  see-through for a moment (from the on-hold `wip/release-1.63`; its levels 175-200 are NOT in this release:
  players are past them and 175-199 stay as they are). Boards and predictions are unchanged.

- `dash/predict.json` (source: `source/site/dash/predict.json`) holds, per player, the prediction for
  their next 60 levels: first try, within 2 and within 4 tries. The dashboard shows it in the card
  "Voorspelling", with the real results next to it once played. It picks the file of the player's app
  version: older versions keep their own file (`previousVersions`, e.g. `predict-1.54.json`), and
  `comparable` lists older versions whose results still count for some levels (same boards).
- From 1.55 (2026-10-16): the move-based test player per person (`fit.model: 'move'`), made on
  `wip/honest-observer` (`source/tools/sim/refit`, notes in `source/analysis/honest-refit.md` there):
  their own habits from their recorded games (what kind of move per situation: turn a tile over, pair,
  single, fatal 4th tile; `kinds.js`), the engine's choice within that kind (care level 2), memory of a
  lost try 75/50/75%; then corrected for how it has gone lately (per person) with a slope shared by the
  family, plus how the family did on that exact board before (boards are the same for everyone).
  Steps: `dataset.js` (fresh data), `mimic_data.js`, `mbot_chains.js` + `dash_chains.js` per person,
  `mbot_recal2.js` (rolling test, `BOARD=1 SAVE=1`), `predict_mbot.js <name> <from>`,
  `finalize_predict.js`, `publish_mbot.js <version> <file> '<comparable>' '<previous versions>'`.
  Publishing it changes no game version: copy it to both places (`source/site/dash/` and `dash/`).
- A single first try stays close to a coin flip for this family (rolling test: first tries tell won
  from lost with AUC ~0.65); the chances are honest on average, not a promise per level.

## Drawing the board and the lessons (from 1.58)

- The gold coin (owner, 2026-11-27, release 1.84): 🪙 looked silver on Rashmi's iPhone (each phone draws emoji its own
  way). `core/util.js` wraps every 🪙 on screen in `<span class="coin">` showing one gold SVG (`COIN_URL`); the text stays 🪙.
  Keep writing plain 🪙 in code and texts. Test: `tests/t_coin.js`.

- Emoji style (owner, 2026-12-18: "I want an option in the app to switch between ios emotions and android", then "I
  want different Android phones to be able to switch to other brand emojis"): Settings "🌻 Emoji <set> ›" opens a picker:
  the phone's own first (named iPhone, the Android maker from `Android.caps().maker`, else "Mijn telefoon"), then every
  set the owner chose ("google, microsoft 3d and twitter"; `EMO_SETS` in `looks/looks.js`): Google (Noto), Microsoft 3D
  (Fluent 3D, MIT) and Twitter (Twemoji, CC BY 4.0). Twemoji needs the credit line under the picker (`emoCredit`) and
  `www/fonts/EMOJI-LICENSES.md`; never remove them. Fluent flat and OpenMoji were built and left out (emoji_fonts.py). NOT allowed: Apple, Samsung,
  WhatsApp, Facebook/Meta, LG, HTC (no licence for other apps), JoyPixels (paid). `S.emo`, `applyEmoji()` sets
  `body.emo-<id>`; style.css `--emo` (tiles, flying emoji) and `--emo-face` (every emoji in texts, via the body font list)
  name the font. `www/fonts/emoji-<id>.ttf` hold only the game's own emoji (sbix PNGs, each set scaled to fill its square
  like Google's, drawn at Noto's size and place) plus a preview strip `emoji-<id>.png`; a font is fetched only once
  chosen. An Android app from before them (2.02.2 and older) fetches fonts and strips from omajong.nl/play/fonts/
  (second `src`; `website/firebase.json` gives the fonts `Access-Control-Allow-Origin`). Canvas drawings use `emoFont()`;
  pictures made of an SVG (the reminder's tiles picture, a figure turned into an image) keep the phone's own. A NEW EMOJI
  in the game: run `python3 source/tools/emoji_fonts.py` (it scans www/), else `t_emoji_style.js` fails. Recorded as `em`
  in `lookInfo()`.

- Release 1.67 (2026-11-09): direct taps keep the tile under the finger even when blocked; only empty-space taps snap to the nearest free tile within 6–10 CSS pixels. Android portrait opt-outs are application-level manifest properties and require the 1.67 APK (code 83). The selected pink family leaderboard ships too. Physical iPad/Android-tablet testing remains outstanding. Verification: `source/analysis/tablet-tapping-2026-11-09.md`.

- Board tiles live in one group per layer (`#board > .lyr > .tile`); `G.tiles[i].el` is the tile. A
  tile only rises above tiles of its own group: use `glow(i, 'lucky'|'nudge', on)` to show one above
  the pile. Classic faces on the board are shared pictures (`Tiles.boardFace`), not live SVG.
- Build the pile with `renderBoard` (positions first, one insertion); do not measure the page in
  code that runs on every tap. Sparkles are `FX.burst`/`FX.emoji` (graphics chip, `js/core/fx.js`).
- Lessons: `LESSON_SCENES` / `LESSON_STEPS` in `specials.js`. Findings and numbers:
  `source/analysis/smooth-1.58.md`; `tests/perf_probe.js` and `tests/perf_trace.js` measure.

## Game tips (from 1.59, js/coach.js; decisions by the owner, 2026-10-22)

> Removed in the refactor (see source/README.md "Removed features"): the game tips and animated lessons are gone; the intro films (js/features/intro.js) explain a mechanic now. Kept as history only.

- Release 1.68 (owner, 2026-11-12): automatic tips between attempts
  are removed, including retry reminders, restart reviews and clock/tray loss films. Tips remain
  available manually. First appearances of new tiles require instructions before play; animated
  examples must finish once before confirmation. Existing completed introductions remain completed.
  This supersedes the automatic-tip schedule below. The owner approved release on 2026-11-12.

- From level 60 (`RULES.coach`) no lesson shows on its own: no retry reminders, no lesson after a
  clock timeout. First-time introductions of a new tile kind stay (the clock at 80 is a real-game film).
- After a lost try (a 4th tile, the clock, or starting over: a restart counts) the player sees a film
  of their own last moves and the better move, tied to its tip: once at the 3rd lost try of a level,
  then at the 9th, 12th, 15th, 18th and every lost try after the 20th, but from the 9th only when that
  try was more than 60% done. Counted per level in `S.czLoss`.
- A film never shows a picture the player has not seen (in this try or an earlier try of the same
  board this session); unseen tiles show "?". Better moves use only seen tiles.
- The right way always starts at the same moment as the replay. Films get most of the screen.
- Every better move is replayed tap by tap with the game's rules (`czLine`): no tap after the clock
  ran out, never a 4th tile; a film that would break a rule is not shown.
- The Speltips menu: 8 tips (films of real recorded games, no names, `coach-clips.js`, made with
  `source/tools/coach/`), the player's own example per tip, and the tile explanations.

## Level replays (from 1.65, js/pro.js; decisions by the owner, 2026-11-06)

> Removed in the refactor (see source/README.md "Removed features"): the win replays (pro.js) are gone. Kept as history only.

- Switched on per player on the dashboard (part `pro`, "Replay na 5 keer mis"; off by default).
- After the 5th lost try of a level the player has not passed (restarts count, `S.fails`), once per level
  (`S.proSeen`): a full-screen replay of a win of that exact board at 2x speed (pauses capped at 3 s), in the
  watching player's own tiles, background and language. Only a small x at the top (after 3 s) closes it.
- Which win: Topspeler's newest; for a level he has none of on today's board, the win of the player
  who needed the fewest tries (then the quickest). Never the player's own win, grandma's track or another board
  (fingerprint `proSig`).
- Films: `www/pro/L<n>.json`, made by `tools/pro/build_pro.js --fetch`, which `release.py` runs at every
  release (recordings are deleted after 30 days, so existing films are kept; a film whose level changed is
  removed). Loaded from the website (`RULES.pro.url`) only when due. Dashboard feed: "Replay van ...".

## Voorspeltest: locked predictions (owner, 2026-10-22)

> Removed in the refactor (see source/README.md "Removed features"): the dashboard card Voorspeltest is gone; the forecasts data stays untouched. Kept as history only.

- Bot predictions of a player's winning try are only judged when they were locked in Firebase
  BEFORE the player first opened that level: `forecasts/<pid>/<level>` =
  `{ p: 1-8 (8 = 8 or more), t: {".sv": "timestamp"}, by: "<agent>", model: "<free text>" }`.
  The rules (`source/firebase/rules.json`) accept only the server's own time, one write per level,
  and never a change or delete (except `test-` players). A refused write means: already locked.
- Lock one level: `curl -X PUT -d '{"p":3,"t":{".sv":"timestamp"},"by":"gemini","model":"v9"}'
  https://oma-mahjong-default-rtdb.europe-west1.firebasedatabase.app/forecasts/<pid>/<level>.json`
  (several new levels at once: PATCH `forecasts/<pid>.json` with `{ "<level>": {...}, ... }`).
- The dashboard card "Voorspeltest" (`source/site/dash/forecast-score.js`) scores them against the
  real plays and against the plain guess "always 1 try": exact for 1-3 tries, +-1 for 4-5, +-2 for
  6-7, both 8+. Each `model` version is judged on its own levels: its first 20 opened levels per
  player, target 16 of 20. Locks go in unbroken runs of levels; gaps show as "overgeslagen".
  Outcomes come only from `plays/`. Agents never write to `plays/`, `scores/` or `replays/` for
  real players, and do not edit the scorecard to change a result.
- Devices: a level only counts when every try record before the win comes from a normal app session
  (the session's own "open" record: platform + screen width; `ses` is its start time) on a device the
  player already used before the prediction was locked. A new device, or a record without such a
  session, shows as "niet geverifieerd" and is left out. Only the owner approves a new device
  (`APPROVED` in `forecast-score.js`). These fields are public: this stops careless or invented
  records, not a deliberate copy of a known device.
- Rules check without production access: `EMULATOR_JAR=... node source/tests/forecast_rules_emulator.js`.

## Circles and safety tools (owner, 2026-12-14; not live yet)

- Plan: https://claude.ai/artifact/8pptWQuPWxFvFSfvgjbtU2 (money model of 2026-12-07). Private rankings of up to 8
  (`features/circles/`), invite links (`?kring=CODE`, joining always free), the first 500 players who win level 10 get one
  circle free forever (`founders/`), the inviter's circle +2 places when an invitee starts a circle (at most 20 places),
  an extra circle gets a free week and then needs the Familiepas (`familyPass` in `circles/screen.js` is the hook; only the
  server writes `circles/<cid>/pass`). Block, report (dashboard "Meldingen"), terms before the first typed message, private
  heart messages in `msgs/<pid>` (no longer the public `plays/msg-*`), and Settings -> "Mijn gegevens wissen"
  (`deletions/<pid>`, finished nightly by `tools/process_deletions.js`, which needs the `FIREBASE_DB_SECRET` secret).
- Today's players stay in one ranking: the legacy circle `cfamily` (no cap). The owner: "This first circle I want to be able to
  put players in and out still" -> only the dashboard (admin) adds or removes its players; it never gets an invite link.
  New players count toward the 500 and follow the normal rules. The dashboard's "Familiekring maken" makes it once, with
  seats 1..N by first game. Test players get a founder seat (one circle free forever, also below level 10; the owner
  2026-12-15): "Familiekring maken" seats everyone, and a player added to the family circle later gets the next seat.
- Off until `RULES.circles.on`: it needs the database lock's sign-in (`owners/<pid>/uid`, `pidOf/<uid>`, `admins/<uid>`)
  and the circle rules published. The rules are generated: edit `firebase/rules_circles.js`, run
  `node source/firebase/rules_circles.js`; test on the emulator with
  `EMULATOR_JAR=... node source/tests/circles_rules_emulator.js`. Game tests: `tests/t_circles.js`.

## Live dashboard (`dash/live/`, 2026-12-14; not live yet)

- Admin-only overview of the app, players, circles, Familiepas payments, reports and the replay archive:
  `source/site/dash/live/` (`stats.js` the numbers, `live.js` fetch and draw), notes in `source/analysis/live-dashboard.md`.
  It only reads. Never make it read all of `plays/`. A new private node it reads needs an admin `.read` on that node
  and a line in `tests/dash_rules_emulator.js`. Tests: `t_dash_live.js`.
- Stuck players (owner, 2026-12-16, after a family player quit on the clock unseen): the Spelers panel lists "Vastgelopen":
  whoever's last level try was not a win on try 8 or later (`LiveStats.stuck`, `STUCK_TRIES`), with how many of their last
  lost tries on that level were the clock, and "gestopt" after a week of silence (then also on the to-do list). For that the
  page reads the last 10 events of the newest 40 players who went quiet 1-6 weeks ago, once per visit; still never a whole
  history.
- Terugkomen (2.02 part A, the owner 2026-12-17): do players come back (day 1, days 2-7, 8-30 per start week), how visits
  end, days without a win, routes, daily streaks, helpers per week and the 2.02 counters. The page only draws
  `ops/back`; the private hub's nightly job runs `tools/return_stats.js` (only new `plays/` events each night, a digest kept
  in the hub's `archive` branch under `stats/`). Details: `source/analysis/live-dashboard.md`. Tests: `t_a_return.js`.
- Website (the owner, 2026-12-17: "who did what on my site"; chose counts plus anonymous visit trails, no cookie): the
  site sends page views, important clicks and pass steps to the Cloud Function `siteHit` (`functions/lib/site.js`), which
  writes `ops/site/day` (counts) and `ops/site/trail` (30 days). The game sends `newplayer` for a visit in the same tab
  (`main.js siteNewPlayer`): never the player id. Never read all of `ops/site/` from the dashboard. A new button that
  matters gets a click key in `site.js clickKey` and a name in `live.js clickName`. Details: `source/analysis/live-dashboard.md`.
  Tests: `functions/test/site.test.js`, `t_site_visits.js`.
- Who brought whom (the owner, 2026-12-16): `LiveStats.network()` follows `members[pid].via` (invite code) to
  `invites/<code>.by`, falling back to the circle owner when the invite was deleted.
- What players have on (the owner, 2026-12-15: "We need to record the background of players"): every `open` and `start`
  event carries `lookInfo()` (`core/telemetry.js`): `th` tiles, `bg` background, `fin`, `tray`, `fx`, `mu` music track
  (`off` when music is off, `mx: 1` shuffle), `sx` tile sounds (`off`). Before, only the tile set was recorded (in the
  recording's view, to draw the board). A new look category goes into `lookInfo()` too. Test: `t_log.js`.

## The move to omajong.nl (built 2026-12-14, switched on in January; the owner decides)

- One switch: `RULES.move.on` in `www/js/rules.js` (`features/move/move.js`), together with `"gameOnSite": true` in
  `source/website/config.json`. Then Android takes its updates from `omajong.nl/play/`, the old web address shows
  "Omajong verhuist" with a one-time handover code (`handover/<8 chars> = { pid, t, save }`, an hour), invite links go
  to `omajong.nl/uitnodiging/`, and `release.py` publishes `site/moved.html` as the GitHub Pages front page.
  `release.py` refuses to release with the switch on while `omajong.nl/play/version.json` does not answer.
- The website carries the game at `/play/` (`release.py --web-only`); previews also carry `/play-old/` to try the move.
  Steps and console clicks: `source/website/README.md`, "Moving the game". Tests: `tests/t_move.js`.
- Second move (owner, 2026-12-19: "Can we make omasmahjong.nl the public facing site?"): the public address is
  omasmahjong.nl (`RULES.move.home`/`site`); omajong.nl (`RULES.move.prev`) is its own Hosting site that forwards every
  page there and keeps serving `/play/`, `apk.json` and `Omajong.apk` for good. Players are not told ("without players
  noticing and informing"): a browser there hops over by itself with its save, a home-screen app there plays on. Mail stays @omajong.nl. Details: `source/website/README.md`, "Second move".
  Tests: `t_domain_move.js`, `t_move.js`, `t_site_family.js` (clipboard invite in the omajong.nl form for older apps).

## Reminders (2.02, Android app only; the owner chose the review's "Recommended" package, 2026-12-17)

- Opt-in local notifications, no server and no push service: `www/js/features/remind/remind.js` plans them
  (`Remind.plan`, pure, `tests/t_remind_plan.js`) and hands the whole plan to the app (`window.Android.remindSet`);
  `Reminders.java` schedules one WorkManager job per item, `RemindWorker` shows exactly what was planned. Hard limits:
  asked after a daily win from the second day, and again with a streak of 3 and of 7 (at most three times,
  `REMIND_RULES.ask`; the owner, 2026-12-17: "Can we softforce to turn on permissions as much as possible?"; the
  other button is "Niet nu", her own switch-off in the Seintjes pop-up is final: `S.remind.quit`); after a yes that
  the phone still refuses, one step to the phone's settings (`remindStep`; Android shows its own question at most
  twice, `Android.remindCanAsk()`), and one line on the home screen while reminders she asked for cannot come
  (`remindHomeLine`: switched off on the phone, or Autostart off). Never the direct battery question or exact
  alarms (Google Play allows those only to chat, safety, alarm and calendar apps); at most one a day; 21:00-9:00 only in an hour she
  often plays herself (owner, 2026-12-19: "When someone playts a lot in this time it should remind them still": an hour
  with games on 2+ of her play days, `Remind.usualUp`; a play day runs 4:00-4:00); at the time she usually starts playing (owner, 2026-12-19: "pushed more on their normal play time not when they decide"): the
  first game of each of the last 14 play days (`S.remind.plays`, `Remind.notePlay` from board.js `begin`), the busiest
  spot within an hour, its middle game, down to the quarter, else within 9:00-20:45 (`Remind.usualMin`, `REMIND_RULES.play`); a game
  right after a tap on a reminder teaches nothing; no hour of her own any more (Eerder/Later are gone, a saved `hour` is
  ignored; before any game is known: the old hour of the last ten opens); 3 daily, then 3 weekly, then silence until the game is
  opened again (every open plans afresh). The family week one (Sunday 18:00, own switch, only in a family where someone
  else played this week, not when more than 60 points behind) says only what the app knew at the last visit. Never a
  countdown, guilt, a loss or someone "waiting". Not shown while the game is on screen; a tap opens the daily screen.
- Settings has one line "🔔 Seintjes: aan/uit" that opens the Seintjes pop-up (the rows inside Settings made it too long).
  The look (owner, 2026-12-17: "nicer logo also and the app colours and theme", then "more inapplike"; `Reminders.show`):
  small icon = a plain bell (`ic_remind.xml`; not a logo: the owner wants no drawn stand-in for the logo there, "Only the official logo", and turned down a sunflower, a tile with a sunflower and three tiles with the sun; Android always
  draws the small icon in one colour, so the full-colour logo cannot go there), accent = the daily button's orange or the
  family week's green (dark enough that Android leaves them alone). From Android 12 the reminder is an Omajong card
  (`res/layout/remind_card.xml`, closed `remind_row.xml`): a picture of sunflower tiles on the sunflower field
  (`res/drawable-nodpi/remind_pic.webp`, made from the real game), the logo in colour beside the title, Nunito, the game's
  cream and the game's button with the game's own word (`go` in the plan: "Nu spelen" / "Ranglijst bekijken"). Android
  7-11 get the plain look (logo as large icon, whole text, Android's own button). Never make a reminder look like a chat
  message from a person. It can change without a new app (owner: "Can always change it later right?"):
  `Android.remindLook(json)` (`caps()` has `remindLook`) takes `{ daily, week: "#RRGGBB", small, large, pic, picWeek:
  base64 pictures, style: "plain" }` and replaces the whole look, `""` goes back; the game does not call it yet. The
  arrangement of the card itself lives in the APK. `style: "chat"` (owner: "I want the logo in the left corner just like
  whatsapp") shows the reminder as a chat line from the game itself, the only way Android puts a picture in colour in
  the top left corner, in Android's own colours; the tiles and the game's button come inside the message as a picture
  (owner: "cant we use these colors ... In this message"; `chat-text` = without it). The game sets the look with `REMIND_RULES.look` in `remind.js`
  (`remindLookSync`, handed over once and again when it changed; `{}` = the card with the logo). An earlier default was
  `{ style: 'chat', tiles: true }`, the owner's choice after seeing both ("Show no notification icon only the app icon here no
  avatar"): the app logo top left, no sign of our own on its corner (`ic_remind_none`, an empty small icon; Android
  still draws its little circle, and phones like Xiaomi and Samsung put the app's own icon there themselves), the
  tiles and button as a picture in the message. The first daily words were the owner's too: "Nieuwe dagpuzzel. Verlies je
  reeks van N dagen niet!" (shortened later, see below, to fit the folded row). `me: true` (owner: "The small icon should show the apps icon. The bigger one can be your avatar") makes the game draw
  the player's own avatar (emoji, or the head of the figure) as `large`: on the card it is the round picture with the
  app logo in colour as a badge on its corner, in chat style it is the picture top left (Android's own badge there is
  always one colour). `tiles: true` (in the default; owner, after trying it on his own phone: "use the tiles the
  players uses in game") makes the game draw the picture itself, with five tiles of the player's own tile set, tile
  colour and background (`remindTilesPic`: the real tile styles in an SVG picture, 784x392 JPEG, handed over as
  `pic`; sent again when the player changes them and puts the game away; the app's built-in sunflower picture
  stays the fallback). With `tiles: true` the game also draws the pictures of the daily message. A FOLDED reminder
  is one row, and there the phone itself shows the middle square of the message's LAST picture beside the words (no
  app can put it under them); opened, every picture lies under the words. The owner, after trying a scene, a play
  button and a wide button that the folded row cut to "agpuz": "Folded: small daily calendar button (with correct
  date). Opened: normal orange button from daily puzzle." and, after trying that on his phone: "when opened the
  calendar goes under the button. It can go in the button or next to it but under looks weird." So every daily plan
  item carries ONE picture of its own, `chat` (`remindDayPng`, `REMIND_DAY`, `remindPlanOut`; cap `remindOwnPic`; the
  app keeps it as `remind-art/<id>-c` and shows it in place of the look's picture): the orange Dagpuzzel button with
  the calendar leaf of that reminder's OWN day in the MIDDLE, "Dagpuzzel" on its left and the play sign with the
  button word on its right, a PNG with nothing around it. Folded, the phone's middle square is the leaf on orange;
  opened, it is one whole button with nothing under it. Keep the words outside the middle. The look's `chat` picture
  (`remindChatPic`, `REMIND_BTN`: the plain orange button, never what it earns: "No points or coins on there") is
  only the fallback for a reminder without a picture of its own. The app can also add a second, last picture per
  item (`fold`, cap `remindFold`); the game does not use it. The folded row is ONE line and holds about 25 letters
  beside the picture (owner: "the message is cut off at hij sta... Make sure to fit a full message there"), so the
  title is only "Dagpuzzel 🌻" (with "Nieuwe dagpuzzel" as the title his phone put dots beside it: "Folded I see
  ... Next to dagpuzzel. Can that go away?") and the line "Er staat een nieuwe klaar." or "Verlies je reeks niet!
  🔥N" (his first, longer sentences did not fit); `t_remind_plan` keeps them short.
  Words on these pictures are written on the canvas (a markup picture cannot use Nunito). The app only makes them fit; the bare and plain
  looks show it as their big picture. `style: 'bare'` = the plain look without the logo on the right: on a Xiaomi the chat style
  shows the app icon twice (the phone draws its own small one on the corner of ours; owner: "remove the small logo
  on the big logo", which an app cannot do), and the bare look leaves only the phone's own. `Android.caps().maker`
  tells the game who made the phone, so a later game update can pick a look per maker. The test app's Seintjes
  pop-up has "Proefseintje" buttons A (card), B (chat), C (bare), D (`chat-bare`: the message with the picture, no
  chat picture of its own) that plan one reminder 10 seconds ahead (owner: "Make the different seintjes come within 10s").
  FINAL DEFAULT (owner, on his own Xiaomi, which draws the app's icon small on the corner of the big picture; "The
  small icon in the big icon should go away" is something no app can do there): "Then in B make the big icon your
  own avatar and the small the app icon." = `{ style: 'chat', me: true, tiles: true }`: the chat style, the player's
  avatar as the big picture, the small one the phone's own (the app icon on such phones, the bell on stock Android).
  `REMIND_RULES.lookBy` can give the phones of one maker another look (e.g. `chat-bare`, the test app's button D:
  the message without any sender picture, not even Android's letter circle); empty now.
  The ring around the phone's small icon in the chat style (owner: "Can you make the small icon in the avatar not
  fall away cause a black ring?") is drawn by the phone in the message's own colour; no app can change it. The look
  without it is `{ style: 'chat-bare', me: true }` (test button E): the avatar as the sender beside the words and
  the phone's app icon on top, two separate pictures (the app shows the look's `large` as the sender in `chat-bare`).
  Any look later without a new app (owner: "Lets make to APK so that we can switch to any popup but need no new app
  install. Only live updates"): the look keys above switch live per game update (and per phone maker), and a planned
  reminder may bring its own pictures in its plan item (`art` = closed, `artBig` = opened, base64; cap `remindArt`):
  the reminder then IS that picture (`layout/remind_art.xml`), so the game can draw any design. Not used by the
  game yet; the Phone check proves it (shot 9g).
  Closed apps (owner, on his Xiaomi: "If I press seintje and then forcefully close the app it wont come"): Xiaomi,
  Oppo, Vivo, Huawei and the like stop a swiped-away app for good, planned work included, unless the phone's
  "Autostart" switch is on for it; no app can flip that switch. So on those phones (`REMIND_AUTO_MAKERS`, or a Xiaomi
  that says the switch is off) the Seintjes pop-up shows one line with a button to the phone's screen
  (`remindAutoNeed`, `Android.autostartOpen`), and it opens by itself right after "Ja, graag". Event `remind { a: 'auto' }`.
  Two Android channels (Dagpuzzel, Familieweek). Event `remind { a: ask|yes|no|sched|open|off, rk, n }` (never a field
  named `k`: logEvt keeps the event name there). Google's review box: once ever, after a PERFECT level past 10, only in an
  app installed from Play (`installer()`). Tests: `t_remind_plan.js`, `t_remind_game.js`; the Phone check plans one
  reminder (`RemindTest`, test app only), sees it in `dumpsys notification`, taps it, and checks the denied case on 13+.
- "Someone passed you" seintjes (owner, 2026-12-19: "we want them to be send when someone passes them in any way"; limits
  his choice "Quiet at night, max 3 a day"; "No. Push to have seintjes on in a easy way."). Push is ON (`PUSH` in
  rules.js, the Firebase Android app's public settings): the 1.0 app's `Android.pushOn` gives a token and the game PATCHes
  `push/<pid> = { tok, lang, min, tz, t }` (never a PUT: the server keeps `day`, `n`, `later`, `lastBy`, `lastAt` there)
  for everyone whose phone allows notifications, unless "🏃 Iemand haalt je in" is off in the Seintjes pop-up
  (`S.remind.pass === false`, which deletes the record). The server (`functions/lib/passed.js`, triggers in index.js)
  compares a changed circle card / 🌐 Iedereen score line with the others: anyone above or level before and below now
  (week points of this week, or level then stars) gets "Ingehaald! 🏃 / Henk ging je voorbij." through `PushService`
  (button "Pak je plek terug", opens the ranking). Quiet 21:00-9:00 on the phone's clock except her own hours (`push/<pid>/up`;
  a quiet-hour pass waits and comes at her usual play time, `passedLater` every 15 min), at most 3 a day, the same passer once in 15 minutes. Whoever does not
  get them yet has one tap to turn everything on: "🔔 Zeg het me meteen" in the passed pop-up and one small grey line under the
  ranking (`remindEasyOn`; the owner vetoed a full row). One passer: a compact pop-up made from the top of their ranking
  card (`cardHeadHTML`: figure, what they wear with a tap for how, their levels, the gap); several: pictures that open their cards. "Mijn gegevens wissen" removes `push/<pid>`. Tests: `functions/test/passed.test.js`,
  `t_remind_push.js`, `circles_rules_emulator.js`. The privacy page (website/pages/*/privacy.html) lists it.

## Firebase

- The database rules are `source/firebase/rules.json`. They go live by themselves (owner, 2026-12-19: "Is there a way we
  can automate the rules.json updates?"): the workflow "Deploy" (`source/tools/deploy.yml`) runs after a push to `main`
  that changes them, compares the live rules with the file and publishes them when they differ, then reads them back
  (`tools/publish_rules.js`, keyless as `github-rules@`; test `t_rules_publish.js`); the functions deploy comes after it in
  the same run. So a release never needs the console any more: check the run "Deploy" after the release (its summary says
  "published" or "already match"). A change made only in the console is undone by the next release that touches rules.json.
  `rules-transition.json` is history and is never published. Setup and fallback: `source/functions/README.md`,
  "Deploying from GitHub".
- Database lock (2026-12, `source/analysis/database-lock.md`): every phone signs in invisibly with an anonymous
  Firebase account (`www/js/core/auth.js`, REST, no SDK) and claims its player once: `owners/<pid> = { uid, t }`
  plus `pidOf/<uid> = pid`. In `rules.json` only that account (or the admin) writes the player's `scores/`,
  `plays/`, `replays/`; others may only send hearts, messages and gifts in their own name. The admin is the owner's
  Google account on the dashboard (`site/dash/auth.js`), marked by `admins/<uid> = true` (set by hand in the
  console). Restore codes live in `restoreCodes/<CODE> = { pid, t }` (admin writes, a phone reads one code), never
  in `plays/cfg-*`. `rules-transition.json` = the old open rules plus these new nodes, published first so phones
  can claim; `rules.json` (strict) only when the dashboard's "Telefoons aangemeld" line shows every active
  player. Every database request goes through `dbUrl()` / `dbSend()` / `dbGet()` (they add the token); a new
  `fetch` or `EventSource` on the database must call `await dbAuthReady()` first and reopen streams on
  `auth_revoked`. Rules check: `EMULATOR_JAR=... node source/tests/lock_rules_emulator.js`. Tools that read
  locked paths (`prune_replays.js`, `replay_store.js`) use `FIREBASE_DB_SECRET` from the environment.
- Downloads (owner, 2026-12-07; the free plan allows 1 GB stored and 10 GB downloaded a month, and going over turns the
  database off): the dashboard keeps the play history in the browser (`site/dash/plays-cache.js`, IndexedDB `oma-dash`) and
  asks only for newer keys; it used to download all of `plays/` (5.6 MB and growing) at every open or reconnect. The player
  on screen is streamed; the others are fetched when their `scores/` line changes, after a reconnect and every 10 minutes;
  everything is downloaded again once a week. Never read or stream all of `plays/` from the dashboard again. Numbers:
  `source/analysis/firebase-usage-2026-12-07.md`. Test: `t_dash_cache.js`.
- The published rules match `source/firebase/rules.json` (checked by Codex 2026-10-15, including the
  `online` field for the online dots).
- Replays (recordings of tries): the archive lives in the PRIVATE repository `oma-mahjong-hub`, branch `archive`
  (moved there 2026-12 so strangers cannot read players' recordings once the app is on Play). Read them from there
  first; the full rule (nightly job, `source/tools/replay_store.js sync <hub archive checkout> <pid> --push` for newer
  ones, checkout command) is in the hub's `rules/agents.md`, "Replay archive". The job's Firebase key is the GitHub
  secret `FIREBASE_DB_SECRET` of the hub, not of this repository. Never put recordings in this repository.
- Recorded tries (`replays/`): readable by anyone until the strict lock rules go live; then only by the admin
  (dashboard login, option 2 in `source/analysis/replay-access.md`) and the player's own account. The daily cleanup
  then reads them with a key stored as the GitHub secret `FIREBASE_DB_SECRET` (in the oma-mahjong-hub repository, where
  the nightly archive job runs). The key never goes
  into code, the game or the dashboard.

## Players

- Resetting a player to a level: a settings event `{ k: 'cfg', t, redo: <level>, redoId }` in
  `plays/cfg-<pid>` (see `applyRedo` in `www/js/core/save.js`). Only when the owner asks.
- New phone or lost save (owner, 2026-11-27; Rashmi lost hers when iOS cleared Safari's storage after 7 days
  without the app on her home screen): the dashboard's "📱 Nieuwe telefoon" button writes
  `restoreCodes/<6-letter code> = { pid, t }` (valid 24 h; before the database lock it was a `restore` event in
  `plays/cfg-<pid>`, which the app still reads as a fallback). The new phone claims the player with the code first. In the app, Instellingen →
  "Nieuwe telefoon? Voortgang terugzetten" takes the code, rebuilds the save from `scores/<pid>` and `plays/<pid>`
  (levels, stars, points, tries; then the normal old-save migration for coins and themes), takes over the pid and
  clears the code (`restore: ''`). Weekly points come along only from the 1.80+ week system (`wkV` 2).
  Code: `www/js/features/restore/restore.js`; tests: `tests/t_restore.js`.
- Helper used up (owner, 2026-11-28, release 1.85): Gerda read "once per attempt" after her last Spieken and did not
  know about the free one every week. A tap on 👁️/↩️ with stock 0 (also right after using the last one in this try)
  opens a popup (`helperOut` in `board.js`): used up, 1 free every week; "Gratis ophalen" claims this week's free one
  right there (usable now, or in the next try if this try already used one); otherwise "every Monday" and a button to
  the shop on Hulpen. Test: `tests/t_helpers.js`.
- Shop and rewards (owner, 2026-11-30, release 1.86): stars come only from levels. Daily tasks (+2 🪙 each), the chest
  (+15 🪙) and the daily gift (5 or 8 🪙) give only coins and show the amount; no points from tasks or the chest for now
  (maybe later). Stars already earned that way stay. The task-done message shows at the top of the screen. Shop items on
  Bord, Muziek and Familie cost 25% of the 1.85 prices ("An average player should be able to buy stuff"); the helpers stay
  600/450. The home Winkel button shows "🎁 Gratis" while a free weekly helper can be taken, and then opens on Hulpen.
  Later (owner, 2026-11-30: "Yes but no need to change it now"): the dagpuzzel should stop giving stars too; not done yet. Tests: `t_shop.js`, `t_progress.js`, `t_joy.js`.
- A name is required after level 1 (owner, 2026-11-27, release 1.84): without a name nothing reaches the dashboard
  (the play log waits on the phone, max 500 events). `needsName()` (`features/family/profile.js`: no name and
  level >= 2) makes startLevel/startDaily and every exit of the level 1 win screen open the name screen first; it
  cannot be closed. For a player without a name it has no frames and a link "Ik speel al op een andere telefoon" to
  the restore code. Test players have a name by default (`tests/lib.js`); `tests/t_onboarding.js`.
- Offline on the iPhone home screen (owner, 2026-11-30, release 1.87): the web game did not open without internet
  (the old `sw.js` only saved files that passed by, and iOS cut those saves off). `www/sw.js` now saves every file of
  its version when it installs (`release.py` fills in `VERSION` and `FILES`), keeps only that version's `v/` files,
  and serves the saved page when the internet is gone or the page takes over 4 s; it still updates as before once
  online. Test: `tests/t_offline.js`.
- Open right away on the iPhone (owner, 2026-12-03, release 1.91: "I want it to open on there right away"; Rashmi's icon
  opened on the download page's "Speel op iPhone" and only later reached the game). A normal start opens the saved page at
  once; only the game's update reload (`?v=<new>`) asks the internet first (4 s fallback), and the game then drops `?v=`
  from the address. The download page, when it runs as a home-screen app, jumps to `play/` and registers `sw-home.js`
  (published at the site root by `release.py`), which sends later starts of that icon to `play/` at once, also offline.
  Safari visitors still see the download page. Test: `tests/t_offline.js`.
- Shop music (owner, 2026-12-01, release 1.89: "Release"): the 10 shop tracks that shared one 8-note loop
  ("They are very much alike") are now composed songs in `core/audio.js` (`SONGS`, `VOICES`, `startSong`): each its
  own instrument, key, rhythm and accompaniment; Moonlight and the Blue Danube use the public-domain melodies.
  Zachte regen ("Zachte regen and waterfall seem alike") is now rain on a window (high hiss, drops on glass, gutter
  drip, felt-piano tune); Waterval, Zonnebloem Piano and Zomerwals are unchanged. Loudness is matched to 1.88 (about
  -38 LUFS, rain -41) so tile sounds stay on top. Test: `tests/t_music.js` plays every shop track.
- Help on the dashboard (owner, 2026-12-03: "see ... on which levels what help was used"; Blind used Terug twice and still
  had Perfect): the "Hulp gebruikt" card lists per helper the levels (newest first, each a link to its row in Alle levels):
  ✓ = won with help but later won again with 3 stars without help, ★ = the helped win still stands, ✗ = help only in lost tries.
  The Hulp column in Alle levels shows per helped try the helper, the try number and the result. Helpers are tied to the try
  they were used in (`helpTries` in `analyse`). Meekijken draws what the player sees: from 1.81 the cream cards 👁️ Spieken
  (counts down 4…1 and shows the face-down tiles while it runs) and ↩️ Terug; the old 💡/🔀 coins only for recordings of
  apps before 1.81 (`legacyTools` in `playback.js`). Only spieken/terugleggen counts show unless old hint/shuffle data exists.
  Published with `release.py --dashboard-only`. Tests: `t_dash.js`, `t_dash_watch.js`.
- Coins and the shop on the dashboard (owner, 2026-12-03, release 1.90: "Do 1-5 and what you think would be valuable"; no
  Firebase rule change, so the balance is NOT in `scores/`): every play event carries `co` (the coin balance). Every coin in or
  out is one `coin` event `{ d, src, lv }` from `ShopEconomy.onCoins` (set in `core/telemetry.js`); every `addCoins` /
  `spendCoins` call passes `{ src }`: win, task, chest, gift (daily gift), cup, bloom, refund / buy, helper, gift_out, postcard.
  A new coin source must pass its own `src`. Shop visits (`shop/screen.js`): `shop_open { tab, from }` and
  `shop_close { s, tabs, buy, sp, short, play, why }`; putting the app away ends the visit, coming back starts a new one.
  `shop_short { cat, id, p, need }` = a buy popup opened without enough coins. Dashboard: the "Munten" card and the panel
  "Munten en winkel" (`site/dash/shop-stats.js`); `coin` and `shop_open` stay out of Live verloop. The dashboard shows 🪙 as the
  game's gold star coin (`site/dash/coin.js`, a copy of the block in `core/util.js`; Windows draws the emoji as a coin with a
  building). Tests: `t_shop_stats.js`, `t_dash_shop.js`.
  "Gekocht en opgehaald" (owner, 2026-12-06) also lists free weekly helpers, with a Waar column worked out on the dashboard:
  inside a shop_open..shop_close window = 🛍️ Winkel; postcards outside it come from the hearts (💌, "Na een level" when a
  level ended in the 10 minutes before); free helpers outside it from the "op"-melding in a level (🎮); before 1.90: –.
- Tile sounds (owner, 2026-12-03/04, release 1.92: "Release as 1.92"): the 19 buyable packs ("too alike",
  "Only the buyable ones") each have their own tap and match in `core/audio.js` (`PACK_SOUNDS`), e.g. a gong after
  the mahjong clack, a bamboo wind chime, a glass toast, rising bubbles. The combo still raises the pitch. Loudness
  per pack (`PACK_LEVEL`, [tap, match]) is measured against 1.89 (within about 2 dB). Klassiek Ivoor (the free
  starter, `sfx_ivory`) is unchanged.
- Old frames in the shop (owner, 2026-12-06, release 1.93: "those frames should also be buyable", "Make earnable items X5 as
  expensive", "The crown should only be winnable by winning a week. Show it in the shop"): the 7 prize frames from before the
  shop are in the Familie tab (`SHOP_CATALOG.frame`, `ownLook`: drawn with `.avf.fr-<id>`). Still earned for free
  (`FRAMES[].earned` in `family/profile.js`); `syncEarnedFrames()` (run by `renderShop`) puts earned ones in `S.owned.frame`.
  Earnable items cost 5x: Brons 300, Zilver 350, Hartjes 400, Zonnebloem 425, Goud 450, Regenboog 500, and the level-20 prizes
  Zonnebloem tiles 600 and Zonnebloemveld 475. Kroon is `earnOnly`: shown with "Alleen via weekwinst", never bought or given
  (`buyItem` reason `earn_only`, `canGiftShopItem` false). Test: `t_shop.js`.
- Family list lined up (owner, 2026-12-06, release 1.94: "it looks bad if it's not lined up properly and it goes over the
  number"; "(you) can be dropped entirely"): on the win screen (`.compact .win-family`) the rank column fits #10-#99 and the
  avatar column is 40px (28px avatar + the widest frame ring, 6px each side), so a frame never covers the rank and every name
  starts at the same place. `famHTML` rows have no "(you)" tag: the lighter `.fam-row.me` row shows it. A new frame wider
  than 6px needs a wider avatar column.
- Frame rings (owner, 2026-12-07, release 1.95): every frame's ring is a box-shadow OUTSIDE the avatar, at most 6px, never a
  border (a border shrinks the picture's room, and Blind's rocket lay over the Royal Velvet ring). With a frame on, the profile
  button at the top of the ranking has no cream button under it (`#rankName.framed`). Test: `t_family_ranking.js`.
- Ranking screen without "(you)" (owner, 2026-12-07, release 1.96: "Remove you from full ranking screen too"): `rowHTML` and the ranking
  page rows have no tag (the `youTag` text is gone); your own row is marked by `.rrow.me`. Same alignment as the win screen:
  `#ranking .rrow.tight` has a fixed 31px place column (17px digits, #10-#99 fit; before, `max-content` made a #10 row shift
  its picture and name), the climb popup's avatar column is 42px (30px avatar + 6px ring each side). The long-name check in
  `t_family_ranking.js` (Elisabeth-Marie + PERFECT) sets how narrow the place column can be.
- Every pop-up fits on a phone (owner, 2026-12-07, release 1.97: "Every popup should fit on a phone. No scroll to get the full page"): `fitBox` in
  `core/screens.js`. `openModal` first tries the normal look, then `.snug` (less air, letters a little smaller), then makes the
  whole box smaller (`--fit`, at least 0.5). It also refits when the text grows or the screen turns, not while someone types
  (the keyboard). Do not add lists that scroll inside a pop-up. The profile shows its frames six in a row; the line under them
  has the name of the tapped one, or how to get it. A new pop-up goes in the list in `tests/t_popups.js`.
- Removing a player (owner, 2026-12-15: "I should be able to remove players from the dashboard as beheerder"): the family
  dashboard's player settings have "🗑️ Speler verwijderen" (admin only; the name must be typed to confirm). It deletes
  everything of that player in Firebase with `site/dash/remove-player.js` (the same list the nightly
  `tools/process_deletions.js` uses for "Mijn gegevens wissen") and writes `deletions/<pid>`, so the nightly job in the hub
  (`replay-archive.yml`) also removes their archived recordings. The founders seat stays used. Cannot be undone; a phone that
  still plays comes back as a new line. Rules: admin deletes allowed in `rules.json` and `rules-transition.json`; tested in
  `tests/dash_rules_emulator.js` (both rule sets) and `t_dash_live.js`.
- Avatars to show off (owner, 2026-12-15: a player asked for "avatars of poppetjes waarmee je kan sjowen"; the owner liked
  route A and B; design `source/analysis/avatars.md`): route A is built. `SHOP_CATALOG.avatar` holds the 12 free avatars
  plus ones bought with coins (70-400, `rare` for 300+), `earnOnly` ones (level 100 / 300, 3 week wins, 50 hearts:
  `AVATAR_EARN` in `family/profile.js`, synced into `S.owned.avatar` like earned frames) and `pass` ones (anyone in a
  circle with a Familiepas gets them and keeps them; the shop shows that section only while `RULES.circles.pass` is on).
  Earned and pass avatars are never sold for coins or given. An avatar is worn as its emoji (`S.avatar`, scores `avatar`,
  max 8 characters), so no rule change and old app versions show it. New shop tab "Avatars"; the profile shows owned ones
  plus ➕ to the shop. The ranking names an earned avatar quietly in the sub line ("🏆 <name>"), only when there is no
  nickname; no purple anywhere (owner: "make it like the rest of the app"). No random packs, ever; no avatars for real
  money before 500 players. Test: `t_avatars.js`.
- Dressable figure, route B (owner, 2026-12-16: "Rest is okay and this can go in 2.01"; `features/figure/`): 12 bases
  (girl, boy, woman/man 20+..50+, oma, opa), skin and hair as free choices, and pieces in `SHOP_CATALOG.fig`: plain ones for
  coins, the cool ones only earned on the ⛰️ steep route (`steep: N` = past level N, up to the fur coat at 325), nice ones on
  the 🌻 sunny route (`sun: N`), the trophy at 1 week won and the crown at 3 (owner: the bigger crown comes later), two with
  the Familiepas. Earned and pass pieces are never sold or given. `S.fig` (one choice per slot), `S.figOn` (the figure is my
  picture instead of the emoji). Others see it through `scores/<pid>/fig` and circle cards (`Figure.encodeFig`, 10
  characters; only ever APPEND to `Figure.FIG_KEYS`, old codes must keep their meaning). Rule field added in `rules.json`,
  `rules-transition.json` and `rules_circles.js`: the owner must publish the new rules.json; until then the phone sends without
  `fig`. The head shows in every avatar ring, a tap on a family row opens the figure card (with circles on: the circle player
  card shows it), the week podium puts the top three on blocks. Telemetry `lookInfo().fg`. Test: `t_figure.js`.
- The top of the figure's ladder (owner, 2026-12-18: "The golden wings and golden suite should be from the latest current
  level on the steep rout which is 350 now. When new levels come out we need cooler things then that for 500 or so. Make
  sure the max isnt reached yet"; then "Make it 350 and 500 for dragon" and "Spread them"): the gold suit and the golden wings come on
  reaching level 350 (level 349 won, the LAST open steep level; 350 and up are closed, `RULES.levels.blockedFrom`). The
  dragon set is spread over the new levels (flame suit 400, dragon wings 450, flame crown 475, the dragon last, on
  reaching level 500) and waits for them: `figSoon(it)` = a steep piece of a closed level; its card is a locked card like any other ("⛰️ Level 450"),
  a tap says the level is not there yet, and nothing counts down to it. In the catalog `steep` is the level that must be won and
  `label` the level shown when that is the level reached (349/350, 399/400 ... 499/500). When levels are added, keep something
  cooler above the last open level: the best piece must never be reachable while more levels are planned
  (`t_figure.js` checks that pieces wait above the last open level). The headphones are a plain coin piece (140; owner:
  "look basic and should just be buyable"). Nobody has a steep piece before its level (hotfix 2026-12-18; the owner, at
  level 350, had the dragon wings with a tick and "level 450": "How can I already have the 450 stuff?", choice "Take
  them back"): 1.0.1 had let players keep what 1.0 gave lower (gold at 300, the dragon set at 335-349). `figKeepOld`
  (once per save, `S.figV` 3) takes such a piece out of the save and out of `S.figSeen` (so it is told as new when
  earned), and the figure wears the best steep piece that is earned in that place (`figBestSteep`). `figOf(e)` does the
  same for someone else's score line (by its `level`), so the ranking never shows a steep piece above a player's own
  level. Only the headphones stay with whoever had passed level 150 in 1.0 (`was: 150`). Never let a save keep a route
  piece that the ladder does not give: when a level moves up, the piece goes back (`t_figure.js` checks every level).
- The wardrobe is ONE list per place (owner, 2026-12-18: "We should stop with saying in the app what I want outfits to do.
  Like groot en opvallend en lief en klein" and "we can just show in the card how to earn so we can stack it all under
  eachother"): no headings per route, no subtitles; `figOrder` puts free and coin pieces first, then the earned pieces by
  level with both routes together (the card says 🌻 or ⛰️ and the level), then week wins, then the Familiepas. An earned
  piece has a gold card (`.won`). RULE: what the owner wants a group of pieces to be (small, sweet, big, bold, flamboyant)
  is never text in the app; `t_figure.js` looks for those words in every tab and in `TEXT`. The Familiepas pieces and
  avatars are for everyone with a pass (`hasPass()`, profile.js): a family of mine has the pass, or my Familiepas+ credit
  is on no family yet. The ladder has no holes: climbing helmet at steep 75, the Viking helmet moved to 150 ("looks too
  cool already for level 75"; `figKeepOld` `S.figV` 4 takes it back below 150 and the figure wears the climbing helmet),
  a boombox at 140 (the microphone, level 250 up to 1.0.2, is a coin piece of 120 now: "make it buyable and make the earned
  things for 140 something a bit cooler"; `was: 250`, `wasV: 5`: whoever had earned it keeps it); the sunny route earns cool pieces too, only calmer (pilot glasses 120, rainbow jumper 145,
  lantern 225, dragonfly wings 240, sun crown 250, fox 260, sun suit 270).
- Three whole sets above the dragon (owner, 2026-12-18: "not just a suite but a full outfit for future 999", then on the
  drawings: "Make C more themed in my mahjong game. I like B and A as well for 600-800 range but a but tuned down on the
  A one"; on the stills: "The tiles of the grootmeester should be the real tiles. swap A and B on when earned"). Each set
  is six pieces (shoes, pet, hand, hat, back, suit). Night sky: 600, 620, 640, 660, 680, suit 700. Diamond, calm: 720,
  740, 760, 775, 790, suit 800. The Grandmaster of Omajong, all six on reaching level 999: a green and
  gold suit with the wooden tray as its belt and sunflowers on the hem, a crown and a fan of Omajong's own sunflower
  tiles, the golden tile, a golden turtle that carries a small pile, gold slippers. `TILE()` in figure.js is the board's
  real tile, by the numbers of style.css (`body.sunny .tile`: 57 by 71, corners 14%, the cream gradient, yellow rim, green
  side, the emoji of the Zonnebloem faces; gold = `.tile.gold` with ✨). When the tile's look changes in style.css, change
  `TILE()` with it (`t_figure.js` compares the colours). Each picture gets gradient ids of its own (`tilePics`): a
  gradient that sits in a hidden screen's picture does not paint another picture's tiles. A code-themed suit was drawn first and taken out again (the owner:
  "a code themed suite isnt cool for everyone"). The 999 set has `dev: true` in the catalog: the dashboard switch
  "Ontwikkelaar" (`PARTS` id `dev`, `solo`, group Bijzonder; on only when a player's own cfg has `dev: true`, never by
  the "all players" row) gives it to the developer now (never stored in `S.owned`; its card shows 💻 before the level, `figByDev`; `figOf`
  leaves `dev` pieces on in a score line). The same switch makes every COIN item of the whole shop free for the
  developer, to test it all (owner: "Me as developer should have everything unlocked for coins so I can test it all",
  then "only coins items free. Earned still earned"): `ShopEconomy.devOwns`, read by `ownsItem`; nothing is stored, so
  it is gone with the switch. What is earned or comes with the pass stays locked until it is earned. The switch
  needs the dashboard published. A `solo` switch is always the player's OWN record, also for a player who follows
  grandma's settings (`GRANDMA.like`, the test account): the dashboard greys out grandma's parts there but not
  "Ontwikkelaar", saves it in `plays/cfg-<own pid>`, and the game reads it from there (`withOwnSolo` in rules.js; the
  owner on 1.0.3: "I cannot wear the 999 stuff as developer". Tests in `t_dash.js` and `t_grandma.js`).
- Earning a piece is a moment (owner, 2026-12-18: "avatars and the dress-up figure now"; `features/figure/news.js`). Before,
  the win that earned a piece said nothing. Now the rewards after the win screen (or the home screen, as one of the
  "other" pop-ups, at most one per app open) show "Nieuw voor je poppetje!": my own figure wearing the piece, how it was
  earned, what comes next on that route, and "Aantrekken" (puts it on and makes the figure my picture). `S.figSeen` holds
  the pieces a player was told about; a player from before this (many earned, none told) gets ONE pop-up with the count and
  the best seven, never a row of pop-ups (`FIG_NEWS.show`). The win screen names a piece of the route just played that is
  at most 3 levels away (`figNearHTML`); the wardrobe shows the next piece of each route with a bar ("Volgende voor jou",
  a tap goes to its card). The wardrobe's stage has both pictures to choose from, "Poppetje" and "Emoji" (the button
  "Veranderen" switched back to the emoji without saying so). Nothing is uploaded and no rule changes. Event
  `fig_new { n, a: wear|later|see|close, id }`. A new earned piece needs nothing here: it is told by itself. Tests:
  `t_figure.js` ("figure news"), `t_popups.js`. Test players are "told about everything" by default (`tests/lib.js`).
- OmajongTEST (`pmuxw2uqkzcnbgx`) is a test account: it follows grandma's settings and is hidden
  from the rankings.
