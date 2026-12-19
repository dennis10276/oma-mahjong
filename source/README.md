# Oma's Mahjong

> This folder is the complete source; it lives in git (`source/` of the site repository). Read `AGENTS.md` at the repository root before changing anything: branches, releases, the level rules and the Firebase rules.

Family Mahjong solitaire for Android (and the web / iPhone), in Dutch or English.

- `OmasMahjong.apk`: the app, ready to install
- `www/`: the game itself (HTML/JS, open `www/index.html` in a browser to play)
  - `tiles.js` tile pictures and themes,
    `layouts.js` the engine: piles, deals, difficulty, solver, ice/lock placement (also runs in Node for tests)
  - `js/` the game, in folders (one job per file; `js/MAP.md` has the full list). The load order is the `FILES` list in the boot loader in `index.html`:
    | file | what |
    |---|---|
    | `rules.js` | **every number you may want to tune** (see below); also used by the dashboard |
    | `lang.js` | every text of the game in Dutch and English (`tx('key')`), the language switch; `fx('key')` + `fitTexts()` keep English in the exact Dutch layout |
    | `core/` | `util.js` helpers, dates, messages; `save.js` saved progress (`S`); `fx.js` particles; `update.js` self-update; `screens.js` menus and pop-ups; `telemetry.js` play log; `audio.js` sounds |
    | `board.js` | playing a level: the pile, the tray, tapping, matching, hint, shuffle |
    | `specials.js` | gold pair, joker, ice, lock & key |
    | `features/` | `intro.js` the intro films; `win.js` the win screen; `tips/`, `looks/` (themes, backgrounds, Zonnebloem), `trophies/` (and the prize cabinet), `settings/`, `rewards/` (tasks, chest, lucky, gift, streak), `grandma/`, `redo/`; `family/` `week.js`, `ranking.js`, `presence.js`, `passed.js`, `profile.js`, `hearts.js` |
    | `main.js` | buttons, touch, start-up (always last) |
  - `style.css` all styles
- `site/dash/`: the family dashboard (live play data from the database): stuck alert with a
  "send a heart" button (with a message), desktop notifications, how close she got, her difficulty
  step, all levels and a live feed. It loads `play/js/rules.js`, so it always matches the game.
- `tests/`: the test suite (see below)
- Removed in the refactor of 1.73 (see "Removed features" below): the game tips, the 1.58 lessons, the win replays, the Apeldoorn news and
  stories, the one-time wipe and the dashboard's Voorspeltest.
- `firebase/rules.json`: database rules
- Compact attempt replays: [recording, phone limits, storage measurements and deployment notes](analysis/replay-recording.md).
  `tools/replays.js` reconstructs exported attempts offline; `tools/measure_replays.js` measures
  size/CPU with a fake database. `tools/prune_replays.js` does the daily cleanup after
  30 days (shipped with the replay database rules in version 1.50); since 2026-12 the private oma-mahjong-hub runs it
  nightly and keeps the archive there, so recordings stay out of this public repository.
- `tools/return_stats.js`: the nightly return numbers (do players come back) for the live dashboard's "Terugkomen" panel;
  run by the same hub job, it writes `ops/back` ([live-dashboard.md](analysis/live-dashboard.md)).
- `android/`: the small Android wrapper (WebView), a Gradle project: `./gradlew assembleRelease` (APK) or
  `./gradlew bundleRelease` (Play bundle); GitHub builds and signs both (`tools/apk.yml`, `tools/aab.yml`); `release.py` can build the APK here too.
  The signing key is never in git. KEEP IT SAFE: updates must be signed with this same key or Android
  refuses to install them over the old version (and grandma would lose her progress).
- `site/`: the public download page (GitHub Pages)

To make an update: edit `www/`, then `python3 release.py <version> --deploy` (see below).
`release.py` builds and signs the APK on this computer when the key is in `android/keystore/` and
Android Studio is installed (it brings the JDK and the Android SDK); otherwise GitHub builds it.

## Changing the rules (`www/js/rules.js`)

- `RULES`: from which level the tools, the Zonnebloem prize, gold pairs and jokers come; points per
  pair, combo, stars, gold, lucky moment and joker finale; the win-streak bonus; the chest; the daily
  gift; hearts (how long the pop-up stays; the ready-made messages are in `lang.js`, `quickMsgs`).
- `RULES.autoFinish`: from level 50, when no order of the remaining taps can fill the tray any more
  (checked exactly by `finishSafe` in `board.js`, trying every order; not while ice, locks or a joker
  are left), the last tiles play themselves. In practice that is the last 4-7 tiles.
- `HELP.normal`: the help everyone gets: combo time, lucky moments, and the level from which Hint/Schudden have to be earned (`toolsGoneFrom`) and the jokers go (`jokersGoneFrom`).
  `toolsGoneFrom`: from that level on Hint/Schudden have to be earned (50, for everyone). The levels go in blocks of `RULES.tools.earn.every` (5): 50-54, 55-59, ... In a block you have
  them when every level before the block has `earn.stars` (3) stars; playing a missing level again for 3
  stars brings them back right away. Without them the toolbar is hidden and the pile gets its space. A
  popup tells it at every new block and whenever it changes (`S.toolsSt` = what was told last).
  `jokersGoneFrom`: from that level on no jokers are dealt (normal: 50; grandma mode: never).
- Planned: a shop where hints, shuffles and jokers can be bought. A bought joker used on a pair costs a
  star, one that finishes the level does not; the stars are counted in one place (`starsFor` in
  `win.js`) for that.
- `GRANDMA`: grandma's player id (or a name starting with "Oma"); `like` = players who always get
  exactly what she gets (OmajongTEST, to see what she sees).
- `CARE`: who else has Super-omamodus by default (nobody now; Mama is not in grandma mode).
- `START_ENGLISH`: player ids that start in English (Mama). Anyone can switch in the settings
  (🌐 Language); that choice is saved in `S.lang` and always wins.
- When ice and locks start is in `layouts.js` (`MECH`), the tray size there too (`SLOTS`).
- The tests can change these per test: `t.phone({ tune: { HELP: { normal: { comboMs: 5000 } } } })`.

## Updates (from version 1.5)

The app updates itself: on start (and when it comes back to the foreground) it checks
`play/version.json` on the website and then downloads `play/bundle.json`. A newer version is kept on
the phone and used from the home screen on. If a downloaded version does not start, the app falls
back to its built-in version and skips that update. New files in `js/` only need to be added to the
`FILES` list in `index.html`.

The web / iPhone version reloads when `play/version.json` is newer. Each version's scripts, style and
fonts are in their own folder `play/v/<version>/` (`index.html` points there; the last 5 stay online),
so a page or a kept `index.html` never mixes old and new scripts (that gave "Can't find variable"
errors in 1.26). The reload goes to `?v=<version>` so the browser fetches the new page.

    python3 release.py 1.6 --deploy   # phones update themselves, and the download page
                                      # always gets a fresh APK of the same version

## Grandma's own levels (grandma mode)

Everyone in grandma mode plays a separate, gentler set of levels (`forCare` in `layouts.js`, track
`care`; the level numbers, stars and prizes are the same):
- the difficulty climbs at a quarter of the normal speed (her level 35 plays like a normal level 13);
- piles of 64-80 tiles in their own shapes, a party pile of 96 every 10 levels; points are scaled so a
  level is worth the same as the normal level (`ptsScale`);
- few face-down tiles: none before level 10, then 2, one more every 15 levels, at most 6, only on tiles
  with nothing on top and never both tiles of a picture (`careDownN`);
- ice and locks at the same level numbers as everyone (35 and 45);
- deals are picked so a sensible player clears ~90% first time (tested for every 3rd level up to 100);
A level saved from the other set of levels is not resumed (it starts fresh). The dashboard shows
"In één keer goed" for the last 7 days.

## Closing levels (`RULES.levels.blockedFrom`)
- A level number closes that level and everything above it for everyone (also saved games; the
  daily puzzle and earlier levels stay open, progress is kept). `null` = all open (now). Used from
  1.42 to hold 75+ while the harder levels waited for approval; opened in 1.43.

## The test player and the harder levels (`www/hard.js`, `RULES.hard`)
- **The test player** plays like a person: it only knows a face-down tile once it can turn it over,
  cannot see under a tile lying right on top, respects ice, locks and the alarm clock, takes a
  tray match at once, and otherwise weighs each pair and each tile it could park (how full the
  tray gets, how deep the twins of the waiting tiles lie, how much is free afterwards). It makes
  human mistakes (`temp`) and plans the last tiles exactly when it can see them all (`end`).
- **Fitted to real players** (`tools/sim/calibrate.js`, data in `tools/sim/real.json`): their levels
  50-74 were made again as their phones made them. `strong` plays like Topspeler (won 89% of
  his tries, the test player 87%), `average` like Mrs. Doubtfire (43%; test player 33%, and it finds
  the same levels hard). `sensible` sits between and is the yardstick.
- **From `measureFrom` (70)** every level is designed (`Hard.make`) so the sensible test player wins
  about `sense` (0.69, what it wins on the old levels 65-74) of first tries.
- **Historical 1.47 calibration**: the sensible player (42% at reference level 75 to 22% at 120) and the strong player, who
  plays like Topspeler (the 1.47 `strongCurve`: 70% at reference level 75, 60% at 85, 45% at 100, 35% at 120 and 30% from 150). A level that only suits the
  middle player can be a coin flip or a walk-over for a good one, so both count. Every level is
  measured on fresh games while it is built; one that misses by more than 0.1 is made again
  (a failed candidate is regenerated; no closest miss is silently published).
- **Tile size**: a pile from 75 must give tiles of at least `minTile` (54) pixels on a typical phone
  (`minTileBig` 48 every 10th level, which may hold up to 96 tiles).
- **Redo from a level**: a settings event `{ k: 'cfg', t, redo: 75, redoId }` in `plays/cfg-<pid>`
  sends that player back to level 75 once (stars, points and tries from there wiped).
- **From `from` (75)** the levels get harder: target from `start` (0.42) to `end` (0.22) at
  `endLevel` (120). The shipped redesign begins at `rebuildFrom` (80); earlier boards are preserved. Deals along a known way through, often with a tile lying on its own twin;
  face-down tiles (same share as before) only on tiles you can see but not take yet, never on the
  way out of a "3 waiting" moment; tray pressure kept near the old levels (`risky`); improved step by
  step against the test player. Fair: the strong test player must win at least as often as the
  sensible one. Fewer choices: of 8 piles for the level, the one with the fewest free tiles at the
  start (13 options per move instead of 19). Tower piles (`pile: 'tower'`, tiles right on top of each
  other) were tried too: fewer choices, but more luck than skill, so they are off.
- **The alarm clock (from `clockFrom`, 80)**: one tile shows ⏰ with the moves left; every tile taken
  is a move; at 0 with the clock tile still there, the level is over (logged as `end` with `ck: 1`).
- **1.47 redesigns levels from 80**: levels through 79 and grandma's separate levels stay intact.
  The strong target interpolates to 65% at 80, 60% at 85, 45% at 100, 35% at 120 and 30% from 150.
  New clocks leave 3–4 route moves at 80–89, 2–3 at 90–109, and 1–2 from 110.
  Complete solutions are packed with the boards. In-progress normal boards from earlier designs
  at 80+ start fresh, keeping player progression; boards below 80 and grandma's saves still resume.
  `tools/sim/build_levels.js 80 269 8` resumes generation from an analysis checkpoint; acceptance
  screens candidates with separate 160-, 300- and 600-game samples for both personas, followed
  by independent whole-table validation on 600 fresh games per persona. Per-level limits are
  8 percentage points at 80–89 and 10 afterwards; band averages must be within 3 points.
  `analysis/difficulty-1.47.md` and `analysis/validation-1.47.json` record the final results.
  Historical 1.46 clock-only results are retained in `analysis/clock-changes.md`.
- **1.48 calibrates 80+ to the clock-focused player** (`Hard.REF.focused`: `temp: 0.7`, `end: 20`,
  `clockFocus: 4`), chosen by the owner as the closer model of his play. The approved strong curve
  stays the same; the middle and average players are now diagnostics. Difficulty is added by
  rearranging faces away from the original clock-removal prefix. Clock counters, positions,
  full solution routes, geometry, hidden tiles, ice, locks, keys and gold positions stay exactly
  as in 1.47; faces along the clock route and the key/gold pairs stay fixed too.
  `node tools/sim/tune_boards.js 80 269 8` resumes tuning against `analysis/levels-1.47.js`.
  `node tools/sim/validate_focused.js` independently measures 600 games per persona and checks
  that clock reach and expiry losses have not worsened beyond sampling tolerance (3 points per
  level, 1 per band). Focused win-rate limits remain 8 points at 80–89, 10 afterwards, 3 per band.
  Results are in `analysis/difficulty-1.48.md` and `analysis/validation-1.48.json`. New level start
  events record the focused win chance in `pr` and identify it with `pm: 'focused'`.

- **1.49 explains the clock before playing**: the first active clock level (normally 80) opens a
  Dutch/English popup before any tiles are taken. Existing players also see the updated explanation
  once, remembered by `seenSp.clockMoves` when acknowledged. Every clock timeout repeats the full
  explanation with Retry/Menu. It explains one move per tile (two per pair), free peeking and blocked
  taps, free Hint/Shuffle, and taking the clock tile on the last allowed move. Popups fit a 360 × 640
  phone. The 1.48 boards, counters and difficulty targets are unchanged; see `analysis/clock-help-1.49.md`.
- **Made in advance, the same for everyone**: designing takes seconds, so the levels are designed once
  on the computer (the current tuning tool is `node tools/sim/tune_boards.js 80 269 8`) for one screen shape
  (`Hard.ASPECT`; the pile is fitted to every screen) and ship in `www/levels-hard.js`. They start at
  once. Past the last one, the levels from `cycleFrom` (150) come round again, mirrored and with other
  pictures. After changing hard.js or `RULES.hard`: run the build again (and `GENV` + 1).
  The start of a level logs `pr`, the test player's chance, so real results can be compared later.
  `node tools/sim/measure.js` measures the shipped levels with the three test players (other games
  than the designer used) and prints the curve per band (`tools/sim/measure.json`).
- An easier try (help after losing) plays the usual level made easier; grandma's levels are her own.

## Special tiles and mechanics (everyone)

- level 20+: a gold pair (double points)
- level 30+: the joker 🃏 fits every picture: it takes a tile from the tray away together with its
  twin (with an empty tray it waits and takes the next tile); as the very last tile it gives a bonus
- level 35+: ice 🧊: a frozen tile can only be taken after a tile next to / on / under it is gone
  (thick ice ❄️❄️: two). Level 45+: lock 🔒 and key 🔑: locked tiles open once the key pair is played.
  Placed from a known solution (`Layouts.obstacles`), so every level stays solvable; if nothing at all
  can be taken the ice melts / the locks open by themselves.
- a face-down tile whose twin waits in the tray matches as soon as it is tapped

Piles (1.26): many different shapes, roughly the screen's shape (a random pick among the good fits, so
every level looks different); a pile that comes out too flat is built again. The board is sized on where
the tiles really are and centred: even space left and right, and between the tray and the buttons. Messages while playing show in the title spot of the top bar, so the pile gets all the room.
An upper tile never sits exactly on one tile. Each layer first tries to rest every tile
on 4 tiles below (half a tile shifted both ways, the stepped pyramid look), otherwise on 2 (shifted
sideways or down), so taking a tile always uncovers part of several.

Level difficulty: each deal is judged on 24 computer games and checked with 400 more; if it is far
from the level's target the dealing is tuned (fewer/more "parked" tiles, fewer/more pictures), within a
0.4 s limit. Schudden tries 8 new deals and keeps the one the computer clears most often.

Hearts can carry a short message: from the dashboard (type it, or pick an idea) or in the app (four
ready-made lines, no typing). The heart stays in `hearts/<to>/<from>`; the message goes to
`plays/msg-<to>` (pieces m0..m2 of at most 40 characters, so the database rules allow it) and is
matched to the heart by sender and time.

## Removed features

These are gone from the code (the refactor of 1.73). Old saves keep their fields (`S.vg`, `S.proSeen`, `S.czLoss`, the `omamj.reset` key, old
settings such as `news` and `pro`); the game ignores them.

- The game tips and the 1.58 animated lessons (`coach.js`, `coach-clips.js`, `tools/coach`): the intro films (`js/intro.js`) explain a mechanic now.
- The win replays after five lost tries (`pro.js`, `www/pro/`, `tools/pro`, `update_pro` in `release.py`).
- The Apeldoorn news and the made-up stories (`village.js`, `stories.js`, the news job). The collected news stays on the `news` branch of the
  GitHub repository as an archive.
- The one-time wipe of 2026-10-07 in `js/core/save.js`.
- The dashboard's Voorspeltest card (`forecast-score.js`); `firebase/rules.json` and the `forecasts/` data are untouched.

## Settings per player (family dashboard)

Grandma mode has one part left (`PARTS` in `rules.js`), switchable per player on the dashboard's
⚙️ card: her own, easier levels (default: only grandma; OmajongTEST follows her). The old parts (a gentler
deal, adaptive difficulty, easier retries, putting tiles back, the helper, later shuffling, extra lucky
moments, keeping Hint / Schudden / jokers after 50) are gone; old settings for them are ignored.
Each switch is a small event in `plays/cfg-<pid>` (the newest counts; `playerCfg`, `partOn`,
`helpFor` in `rules.js`); the app reads it at start, on return and every 30 s. Combos last 10 s for
everyone.

## A new phone: restore code (from 1.82)

On the dashboard's ⚙️ card, "📱 Nieuwe telefoon → Maak code" makes a 6-letter code (valid 24 hours). The player
types it in the app under Instellingen → "Nieuwe telefoon? Voortgang terugzetten" and gets their level, stars and
points back on that phone (`www/js/features/restore/restore.js`). On iPhone the game should be on the home screen:
Safari clears a web page's saved data after 7 days without a visit, a home-screen app keeps it.

## Tests

    cd tests && npm install          # once: Playwright (uses Chromium; set CHROME=... if needed)
    node tests/run.js                # all offline tests, with a fake database (about 3 minutes)
    node tests/run.js rescue         # only the tests whose name (or file) contains "rescue"
    JOBS=1 node tests/run.js         # one at a time (default 3 at once)
    node tests/run.js --online       # also the real-database test (test- players, cleaned up)

| file | covers |
|---|---|
| `t_layouts` | the engine (in Node): every level solvable, easier deals, ice/locks, even difficulty |
| `t_play` | tapping fast, face-down tiles, winning levels and the daily puzzle |
| `t_grandma` | tray rescue, easier retries, adaptive difficulty, no early shuffle; none of it for others |
| `t_joy` | messages in the top bar, the helper, win streak, daily gift, face-down match, see-through |
| `t_mech` | gold, joker (also as the last tile), ice, lock & key |
| `t_progress` | tasks and chest, the weekly reset, unlocking backgrounds and the prize, wiping progress, resuming |
| `t_rules` | changing `rules.js` really changes the game |
| `t_ranking`, `t_hearts` | climbing, hearts with messages |
| `t_screens` | every screen opens, themes, nothing needs scrolling on small phones |
| `t_log`, `t_dash` | the play log and the family dashboard |
| `t_dash_cache` | the dashboard keeps the history in the browser and downloads only what is new |
| `t_lang` | every text in both languages, the language switch, Mama starts in English, equal layout |
| `t_finish` | auto-finish: the exact check, the end playing itself from level 50, speed |
| `t_smooth` | the pile as pictures in layer groups, glowing tiles above it, sparkles on the graphics chip, intro films that move instead of redrawing |
| `t_update` | self-update from an old 1.5 app and the current one; a broken update is thrown away |
| `t_online` | (with `--online`) a heart and the play log through the real database |

`release.py` runs the offline tests first and releases nothing if one fails.
