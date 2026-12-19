# What is in `next` (the next release)

The rules: AGENTS.md, "Branches". One line per feature merged into `next`, newest last:
`date | what (in plain words) | branch | stills OK'd by the owner on <date> (or: nothing to see) | rules.json? APK?`

## Since 2.01

- 2026-12-17 | Tests that do not fail for false reasons: workflow "Tests" (whole suite on every push, 4 parts, ~5 min), a
  failed test gets one try alone (FLAKY), Android builds through Google's Maven Central mirror with a cache and retries
  on download errors, Phone check builds the APK once and survives emulator hiccups | claude/project-thread-aro1jk |
  nothing to see | no rules, no new APK needed (Android build settings only)
- 2026-12-17 | Live dashboard: panel Website (who did what on omajong.nl: visits, buttons, new players, pass funnel, every
  visit step by step; counts plus anonymous visit trails, no cookie) with the Cloud Function siteHit, and panel
  Terugkomen (do players come back, from the hub's nightly job) | claude/project-thread-4qt4p5 (includes
  claude/project-thread-pyyjz0) | stills OK'd by the owner on 2026-12-17 | no rules; no new APK; needs the functions
  deployed (siteHit), the website published and the hub branch claude/project-thread-pyyjz0 merged into hub main

## Since 2.01.1 (released as 2.01.2 on 2026-12-17)
- 2026-12-17 | 2.01 fixes: a family read that fails (no sign-in yet, no network) never drops a family from a player's
  list; family dashboard marks sunny-route levels with 🌻 (they looked like steep levels 1-4) and always shows the
  families panel; Android apps from before 2.01 get a pop-up (once, again after a week) to install the new app from
  omajong.nl (icon, name Omajong and invite links only change with a new APK) | claude/project-thread-ksavrh |
  stills of the pop-up OK'd by the owner on 2026-12-17 | no rules, no new APK needed

## Since 2.01.2 (released as 2.01.3 on 2026-12-17)
- 2026-12-17 | 2.01.3 hotfix: the new-app pop-up's icon is inside the code (old apps showed an empty box and the
  load-error bar); the family dashboard can rename a family (✏️); the home family bar no longer runs under the coins
  and the gear | claude/project-thread-ksavrh | rename still OK'd by the owner on 2026-12-17; rest nothing new to see |
  no rules, no new APK
- 2026-12-17 | Familiepas+ (one family of 24 or three of 8, for life) and the free year for the first 250 (was 500),
  the shorter pass screen, testers get a seat and a lifetime Familiepas+ with a one-time gift pop-up |
  claude/project-thread-dm1c4e | owner: "No stills needed", 2026-12-17 | NEW rules.json (PASS_CAP 24, FOUNDERS 250),
  functions redeploy, then tester-life.js

## Since 2.01.3 (released as 2.01.4 on 2026-12-17)
- 2026-12-17 | Figures v3: named after their look (no ages), 101 pieces (was 41) with a new Rug slot, sunny pieces small
  and sweet, steep pieces big and bold (golden wings past 300, the dragon set 335-349), week wins 5 mantle and 10 lion;
  not earned yet = a grey card with a lock, earned = a green "how" tag; every box fits what is worn; "Zo zie ik eruit" +
  Veranderen; `figWornHTML`/`openPiece` (what a player wears, a pop-up per piece with my own distance) for the 2.02
  ranking card | claude/project-thread-xdb86a | stills OK'd by the owner on 2026-12-17 | no rules (the `fig` code got
  an 11th character, still <= 24), no new APK
- 2026-12-17 | Test app follows `next` only: the workflow "Test app" publishes on pushes to next (release `test-next`), no
  longer on every branch push (the last pushed branch won, so the phone fell behind); each build also goes on the old
  `test-app` release as an app to install, which moves an installed test app over | claude/project-thread-rbqg05 |
  nothing to see (test app only) | no rules, no new APK for players (test app: one install)
- 2026-12-17 | 2.01.4 hotfix: the ranking's pink list fits the space under the tile (whole rows, rounded bottom always on
  screen, other rows scroll inside); the Familie buttons had pushed it under the bottom edge. Regression tests for it and
  for the 2.01.3 fixes (home family bar gap, a broken picture shows no load-error bar) | claude/project-thread-ksavrh |
  still OK'd by the owner on 2026-12-17 | no rules, no new APK

## Since 2.01.4 (released as 2.01.5 on 2026-12-17)
- 2026-12-17 | Site visitors: siteHit keeps the full IP address and the player id of a visit (site reads the game save's
  pid; the game's "newplayer" carries it), ops/site/playerIp/<pid> (last 5 IPs, 30 days), deleting a player wipes it;
  privacy pages say so; Gemini's dash/live visitor view now in source/site/dash/live | claude/project-thread-jf11vj |
  stills OK'd by the owner on 2026-12-17 ("can this go live now") | no rules, no new APK; functions deploy siteHit after
  the release (Cloud Shell)

## Since 2.01.5 (released as 2.02, shown as Versie 1.0, on 2026-12-17)
- 2026-12-17 | Site visitors part 2: the owner's own visits show as 🏠 Jij and are never counted (browser marked once with
  omajong.nl/?ik=beheer, or an admin's player id), G mark for Google-linked players (no e-mail), dash/live: app card
  first, Website card smaller (numbers line, Wie deed wat, tables under Meer cijfers); privacy line on the G mark |
  claude/project-thread-jf11vj | stills OK'd by the owner on 2026-12-17 | no rules, no new APK; functions deploy siteHit
- 2026-12-17 | 2.02 "more reason to come back", all parts on one branch. B kinder losses: a calm loss screen, after
  the 3rd loss two ways out that look like the home buttons (🌻 sunny route, 📅 daily puzzle), a helper offered at
  loss 5 on the sunny route and in grandma mode (prices unchanged), win effects in every tile theme. C the day loop: daily streak, one welcome card on the
  first visit of the day (gift, hearts, who passed you, last week), at most one other pop-up per app open, a rival for
  players without a family, the task chip. D the first five minutes: a first lesson on small piles like the real
  game, levels 1-3 with 24/36/48 tiles, a home screen that grows with the player. E reminders on Android, only after
  the player says yes (WorkManager, quiet hours). F+H the week ranking as a race: goal + Speel, the track, "+N
  vandaag", Stijger, news line, short rows, a card behind a tap with the whole figure, what it wears and a pop-up per
  piece, PERFECT as a badge on the picture (rows, card, All-time tile with the figure on a stage), the 70+ answer
  gives an Oma/Opa mark that the family sees, a smooth swipe between Deze week and All-time. Also: stuck tiles are
  always dark (the Settings switch is gone); no lesson board has a floating tile or a tower (test for every lesson) |
  claude/project-thread-pike1y (includes mjmx0d, hi9qhn, 42jzm3, kyxjj1, aklmkc) | stills shown to the owner on
  2026-12-17 and his comments built (E "Fine.", ranking card "Perfect."); in on his "Can we release everything planned
  for 2.02 now as next release?" (2026-12-17) | NEW rules.json (score fields dPts and gp; until it is published the
  phone sends without them and "+N vandaag" and the Oma/Opa mark stay hidden for others); NEW APK (reminders)
- 2026-12-17 | The release number 2.02 is shown to players as "Versie 1.0" (Settings, the updated message, the
  download page, Android's versionName); phones keep comparing the real number | claude/project-thread-pike1y |
  owner: "we want to name 2.02 1.0" (2026-12-17), nothing else to see | no rules; the new APK carries the name
- 2026-12-17 | Old Android apps must install the new app: a full screen that stays until it is installed
  (RULES.app.minShell 123), only once omajong.nl/apk.json says the site serves the new APK; never in a level, the test
  app, a Play install, a browser or on an iPhone. The new app is ready for later, all asleep: push messages, share
  with a picture, omajong.nl links that open the app, Google Play's update screen, the phone's battery list and the
  app's settings page, Android.caps() |
  claude/project-thread-pike1y | stills OK'd by the owner on 2026-12-17 ("OK, release 1.0 with it") | no rules; NEW
  APK (this is the one); the APK workflow now also writes apk.json
- 2026-12-17 | The reminder's look on Android: a chat line from the game itself with the player's own avatar as the
  big picture (the phone adds its app icon), ONE picture per reminder (the orange Dagpuzzel button with the calendar
  leaf of that reminder's own day in the middle, so a folded reminder shows the calendar and an opened one the whole
  button), words short enough for the folded row ("Dagpuzzel" / "Er staat een nieuwe klaar." or "Verlies je reeks
  niet!" with the streak), one reminder at a time. The game chooses the look (REMIND_RULES.look -> Android.remindLook,
  also per phone maker with Android.caps().maker) and may send pictures per reminder (chat, fold, art), so a later
  change needs no new app; other looks stay in the app (card, plain, bare, chat-bare, chat-text). Phones that stop
  closed apps (Xiaomi and the like) get one line with a button to "Autostart" in the Seintjes pop-up. A push message
  can be shown as a reminder later (PushService, asleep). The test app's Seintjes pop-up has Proefseintje buttons A-F
  (10 s) | claude/project-thread-pike1y | tried by the owner on his own phone in test builds on 2026-12-17, his
  choice: look B, "Perfect. We ship this" | no rules; in the NEW APK
- 2026-12-17 | Reminders are asked for up to three times instead of once (after a daily win: from day two, at a
  streak of 3, at a streak of 7; "Niet nu" only waits, the third says it is the last; her own switch-off stays
  final), after a yes that the phone still refuses one step "Nog één stap" to the phone's settings, and one line on
  the home screen while reminders she asked for cannot come (switched off on the phone, or Autostart off). The app
  tells whether Android will still show its own question (remindCanAsk) and whether a reminder kind is on
  (remindChannelOn). The helper at the 5th loss in a row is only on the sunny route and in grandma mode now; the
  steep route and the daily puzzle set none ready and give none | claude/project-thread-pike1y | proposal OK'd by
  the owner in words and the stills on 2026-12-17 ("OK, release 1.0"); "Make them only on sunny" + his card pick "Only the
  helper at loss 5" | no rules; the app part is in the NEW APK

## Since 2.02 (released as 2.02.1, shown as Versie 1.0.1, on 2026-12-18)

- 2026-12-18 | The figure: earning a piece is a moment. A win that earns a piece shows "Nieuw voor je poppetje!" (my
  own figure wearing it, how it was earned, what comes next, "Aantrekken"); players from before get ONE pop-up for
  everything they had earned; the win screen names a piece that is 3 levels or less away; the wardrobe shows "Volgende
  voor jou" per route and a clear choice "Mijn plaatje in de ranglijst: Poppetje | Emoji" (replaces "Veranderen"). The
  top of the ladder: gold suit and golden wings on reaching level 350 (the last open level), the dragon pieces wait
  for the new levels (flame suit 400, dragon wings 450, flame crown 475, the dragon 500, shown under "Nieuwe levels ·
  komen nog"), the headphones are a coin piece (140); whoever had a piece in 1.0 keeps it | claude/project-thread-qbmo49
  | stills OK'd by the owner on 2026-12-18 ("yes this is good", then the changes asked for, "Then OK") | no rules, no new APK
- 2026-12-18 | The ranking's yellow week tile is as tall as the All-time tile (184 px, was 244), so more rows fit under it
  and a swipe between the pages does not jump: the honest line ("✔ Eén winst is genoeg (+15)", or "🥇 45 pt voor op X")
  stands in the top line in place of the points, the chip reads "⏳ tot zondag", the cups sit on the bar. Where you are:
  your picture is the big one with a pink rim and "jij · N" under the track, the one you chase has an orange rim. Every
  picture on the track is a button, your own too (your own card); a finger taps one until a picture was tapped once.
  Each visit you run along the track, the others pop up, and on both pages the list glides to your own row when it is
  below the fold (your row pulses, the row above nods). The "Tik op iemand voor de hele kaart" line is gone |
  claude/project-thread-hih6e8 | stills OK'd by the owner on 2026-12-18 (three things taken out on his comments, then
  "OK") | no rules, no new APK
- 2026-12-18 | The clock's help is only for grandmas and grandpas (the 👵/👴 mark, or a name that starts with Oma): the
  start card with the hand, the orange rims, the sheet on a tap on a covered clock. Everyone else on the steep route sees
  the bare clock with its number; the word after the number ("8 zetten") stays for everyone up to level 85 (the first
  five clock levels), then only for grandmas and grandpas. The played lessons, the ring message and the calm clock are
  unchanged | claude/project-thread-3aj8va | stills OK'd by the owner on 2026-12-18 ("yes OK") | no rules, no new APK
- 2026-12-18 | The test family to Google Play: a member of the test family on Android (the app from omajong.nl or a
  browser; never iPhone, computer, grandma mode or the Play app) gets one card "Omajong via Google Play" with two taps:
  "1. Word tester" (the Google Group omajong@googlegroups.com, the closed test's tester list; gets a ✓) and "2. Naar
  Google Play" (Play's tester page, then "Bijwerken"). After "Niet nu" once more three days later, never after step 2.
  OFF until the closed test has a build: RULES.playTest.on (game update, no APK) | claude/project-thread-w5kh14 |
  stills OK'd by the owner on 2026-12-18 ("Ok on the test card but make sure only android user get this") | no rules,
  no new APK

## Since 2.02.1 (released as 2.02.2, shown as Versie 1.0.2, on 2026-12-18)

- 2026-12-18 | HOTFIX ranking: the hearts were cut off on the right (owner on 1.0.1: "On the right side the heart is
  cut off"). A long line of family news on top of the list made the list's one column, and every row with it, wider than
  the pink block. The column can no longer grow past the block (also the All-time list, the news pop-up, the task
  list); the news line ends in "…". Regression test "ranking hotfix: a long family news line..." (red on 1.0.1) |
  claude/project-thread-hih6e8 | still OK'd by the owner on 2026-12-18 ("OK") | no rules, no new APK
- 2026-12-18 | The 58 buried clocks from level 110 are moved: every clock shows a corner, lies face-up with at most 3
  tiles on it, and stays on its own pile (the deepest tile that fits) or, for 10 levels, the nearest tile beside it.
  Moves are the level's own count, at least 15 and at most 25. No level got easier: on 51 levels pictures swapped places
  so the partners of the tiles on the route lie deeper; 122, 160, 201, 213, 222, 224 and 280 also got one new pair (one
  tile on the clock's pile, both resting on two or more tiles). 272 and 300 changed boards: 300 is the original 272 (the
  coming boss level), 272 has 300's board. Saved games on these levels and past 349 start the level again (revision 14);
  progress and stars stay | claude/project-thread-9szmu1 | stills OK'd by the owner on 2026-12-18 ("Clock levels can be
  added to that yes") | no rules, no new APK
- 2026-12-18 | Hotfix figure: nobody has a route piece before its level. 1.0.1 moved the gold set to level 350 and the
  dragon pieces to 400-500 but let players keep what 1.0 had given lower, so a player at level 350 had the dragon wings
  with a tick and "level 450". Those pieces go back (out of the save; told as new on the day they are earned), the
  figure wears the best steep piece that is earned in their place, and the ranking never shows a steep piece above a
  player's own level. Only the headphones (a coin piece now) stay with whoever had passed level 150. Regression test
  "figure: nobody has a route piece before its level" (red on 1.0.1; checks every level 1-350) |
  claude/project-thread-qbmo49 | the owner's choice on 2026-12-18 ("Take them back", "first take back the stuff in a
  hotfix"); the cards look as in the stills OK'd that morning | no rules, no new APK

## Since 2.02.2 (released as 2.02.3, shown as Versie 1.0.3, on 2026-12-18)

- 2026-12-18 | Sunny route tile size: the same rule as the steep route's refit (at most 6.5 tiles wide and 8 rows, 58 px
  or more on the 392 x 730 phone; tenth levels at most 7 x 8.5, 52 px or more). Sunny boards are made on the phone and had
  no cap (level 5 was 7 x 9 at 52 px, some 9 wide at 42 px); now ordinary levels are 58-75 px, tenth levels 54.5 px.
  Difficulty unchanged (same tile counts, face-down share and adaptive climb); steep and daily boards unchanged. Half-played
  sunny boards saved before this start that level again (sunny saves now carry a board version); progress and stars stay.
  Test t_sun_size.js | claude/sun-tile-size | stills (sunny 5, 20, 42 before/after) OK'd by the owner on 2026-12-18
  ("Yes") | no rules, no new APK
- 2026-12-18 | Hotfix streak: the extra gold pair that the win screen promises ("3 op rij · Extra gouden paar op level
  N") now also comes on the sunny route. It was promised on both routes but only the steep route ever got it (the owner,
  9 in a row on the sunny route: "It's says I get an extra gold pair but I didn't get it ... I should get it"). A save
  that was promised pairs on the sunny route gets them once: the pair it was last promised waits on its next sunny level,
  and a gold pair's coins (1 each) for the earlier promises of that streak, with one line on home ("N gouden paren die
  je nog tegoed had: +N"). Regression test in t_joy.js "the extra gold pair that the win screen promises..." (red on
  1.0.1; both routes, through the win screen) | claude/project-thread-qbmo49 | the owner's words on 2026-12-18; one new
  toast line, no other screen changed | no rules, no new APK
- 2026-12-18 | Site visits: which app players visit the site. The game (also in the installed Android app, by live
  update) tells the site counter at most once an hour that this player plays on this network (no visit, no count; only
  ops/site/playerIp/<pid>, marked app). A site visit from that network shows the player on dash/live ("via IP · speelt op
  dit netwerk"). Privacy page nl/en says so. Tests t_site_visits.js + functions/test/site.test.js |
  claude/project-thread-a22sq3 | still OK'd by the owner on 2026-12-18 ("OK") | no rules, no new APK; FUNCTIONS
  DEPLOY of siteHit (Cloud Shell) needed with the release
- 2026-12-18 | Sunny route climb: levels 1-100 fixed; from 101 the adaptive climb (it started at 157): 8% face-down / 75%
  first-try target at 101 up to the family's 40% / 42% over 100 places, 10 back after a level of 4+ tries, 3 up after 3
  first-try wins in a row, at most 20 ahead, never past the family. A player whose steep level is higher than the sunny
  level has no ceiling: past the family up to 70% face-down / 15% target. Grandma's climb carries on from her last stored
  place (no jump). Sunny 101+ get new boards for whoever has not played them; a half-played sunny board starts again
  (sunny board version 3); progress and stars stay | claude/sun-climb | owner approved the design on 2026-12-18 ("Your
  design it good", "build it"); no screen changes, so no stills | no rules, no new APK
- 2026-12-18 | The figure's wardrobe and three top sets. The wardrobe is one list per place: no route headings and no
  words about what a group of pieces is meant to be; each card says how it is earned, an earned piece has a gold card.
  The Familiepas pieces and avatars are for everyone with a pass (also a Familiepas+ that is on no family yet). The
  ladder's holes are filled: climbing helmet at steep 75, the Viking helmet moved to 150 (players between 75 and 150
  hand it back and wear the climbing helmet), microphone at 140, and seven calm cool pieces on the sunny route (120 to
  270). Three whole sets of six pieces wait for the new levels: Night sky 600-700, Diamond 720-800, and the
  Grandmaster of Omajong at level 999, made of the board's real tiles. The dashboard switch "Ontwikkelaar" (per
  player, off for everyone) gives the 999 set to the developer now. Tests t_figure.js, t_dash.js |
  claude/project-thread-qbmo49 | stills OK'd by the owner on 2026-12-18 ("Ok in next") | no rules, no new APK; the
  switch "Ontwikkelaar" needs the family dashboard published (comes with the release, or `release.py --dashboard-only`)
- 2026-12-18 | HOTFIX family promo + the family button. A Familiepas+ holder (owner on 1.0.1, a tester with the pass:
  "I don't want to see this as a family pass+ holder") gets no "start a family, a year free" line after a win, no
  "you are player N" news, and nobody who already plays in a family (the test family included) is asked to start one.
  The line after a win is a gold button now (start / invite / "Familiepas+ kopen"). The Familiepas+ is promoted where it
  can be bought, never to holders, in grandma mode or on the test family: after a win and on the home screen's family
  button ("Familiepas+ kopen · Voor altijd · nog N"), not on the ranking. A holder's home button shows "Nog N van de 250"
  and is gone once the 250 are taken. Pass screen: "Zonder Familiepas+: een jaar gratis, tot <date>". The free family of
  the first 250 stays one year (owner's card choice). Regression cases in t_family_win_promo.js |
  claude/project-thread-vspvpe | stills OK'd by the owner on 2026-12-18 ("OK", 17:54 CET) | no rules, no new APK
- 2026-12-18 | Settings: no "Voortgang wissen" (one tap erased everything). "Mijn gegevens wissen" is a request: the phone
  writes deletions/<pid>, settings show "Wissen aangevraagd op …", the player plays on. The owner clicks Wissen (removes
  everything online at once, writes { t, ok }) or Afwijzen (removes the request, the button comes back) on the family
  dashboard, section Gegevens wissen; the live dashboard counts waiting requests and puts them on the to-do list. The
  nightly job only finishes approved ones (archive) and marks them done; the phone wipes itself once approved. Site
  delete/privacy pages nl+en follow ("binnen 30 dagen"). Regression tests t_progress.js "no erase progress", t_circles.js
  (dashboard, nightly job, phone flow), circles_rules_emulator.js | claude/project-thread-wqatkh | stills OK'd by the
  owner on 2026-12-18 ("OK", 18:09 CET) | NEW rules.json (only the admin writes the approval); no new APK, no functions
- 2026-12-18 | Sunny route: never closed (the 350 gate and the dashboard's gate are for the steep route only; sunny levels
  are made on the phone); a player whose steep level is ahead starts the sunny climb at 101 higher: half a place per steep
  level past 101 (steep 150 = place 25, 300 = family level, 500+ = the hardest), then climbs from there (hard levels still
  step back) | claude/sun-head | the owner's choices on 2026-12-18 ("Yes" to sunny past 349; "start higher and climb from
  there"); the screens only lose the 🔒 past 349, no stills | no rules, no new APK
- 2026-12-18 | Clock help stops after level 85: from steep level 86 nobody gets help with the clock (no "zetten", orange
  rims, card, sheet on a tap, "Laat zien waar ik begin", calm clock or "5 zetten" warning; the ring message only says after
  how many moves it rang). A grandma or grandpa gets it all back on a level after the clock rang there 3 times in a row
  (a full tray breaks the row; the third ring offers the calm clock), until she wins it. Levels 81-85 and the lessons as
  before. Regression tests t_clock_help.js | claude/project-thread-bdttap | stills OK'd by the owner on 2026-12-18
  ("OK", 22:24 CET) | no rules, no new APK
- 2026-12-18 | Website pictures: the home page gallery (nl + en) has fresh pictures of the current game (family bar, week
  ranking card with grandma on top, sunny and steep levels, daily calendar, clock with a corner) and an 8th picture of the
  figure wardrobe; the route cards use the new sunny and steep pictures; the unused old shop picture is gone. Remake
  script in project files website/stills-18dec/tools | claude/project-thread-7mt09v | stills OK'd by the owner on
  2026-12-18 ("OK") | no rules, no new APK; reaches omajong.nl with the next site publish (release, or a Website run live=yes)
- 2026-12-18 | Hotfix "a flying bike" (a player on level 124/125, a cupcake in the Keuken tiles). (1) Only the sunflower
  bee flies across the board after a big combo; since 1.0 every tile theme flew its own picture (Hollands a bike, Keuken
  a cupcake), which looked like a loose tile; every theme keeps its own shower (owner's choice on the card). (2) Steen
  terugleggen ("Terug") put a tile back on its old spot after the tiles under it had left the board, so it hung in the
  air: it now goes to a free spot beside the pile, and a saved game with such a tile moves it there when opened.
  Regression tests t_b_fx.js and t_helpers.js (both red on the old code); new t_piles.js checks every board of every
  route (no tile floats on any) | claude/project-thread-gxps0r | stills OK'd by the owner on 2026-12-18 ("OK", 22:25
  CET) | no rules, no new APK
- 2026-12-18 | Dashboard: how hard each sunny level was (a line under every sunny level in Alle levels: word, place on the
  climb, face-down share, ▲/▼ with the reason; card "🌻 Zonnig nu"); sunny start events carry `sa: 1` when the steep
  route is ahead | claude/dash-sun-difficulty | stills OK'd by the owner on 2026-12-18 ("OK") | no rules, no new APK;
  the dashboard shows percentages once this game version is live
- 2026-12-18 | Emoji style in Settings: "🌻 Emoji" opens a picker with the phone's own emoji (named iPhone / the
  Android maker / Mijn telefoon), Google, Microsoft 3D and Twitter; tiles, flying emoji and texts follow; each set is a
  small font fetched only when chosen (Apple, Samsung etc. may not be shipped) | claude/project-thread-hrgz2g | stills
  OK'd by the owner on 2026-12-18 ("Add option for google, microsoft 3d and twitter emojis in settings") | no rules, no
  functions, no new APK; the website publish carries a CORS header for /play/fonts/emoji-*.ttf (older APKs fetch the
  fonts from omajong.nl)

## Since 2.02.3 (released as 2.02.4, shown as Versie 1.0.4, on 2026-12-19)

- 2026-12-18 | Figure: the microphone is a coin piece (120 coins; whoever earned it at level 250 keeps it), a boombox
  is earned at ⛰️ level 140 instead; the dashboard switch "Ontwikkelaar" also makes every coin item of the shop free
  while it is on (nothing is stored in the save; what is earned or comes with a pass stays earned, also for the
  developer) | claude/project-thread-qbmo49 | stills OK'd by the owner on 2026-12-18 (card "Yes, add it"; "only coins
  items free. Earned still earned") | no rules, no functions, no new APK; the switch "Ontwikkelaar" needs the family
  dashboard published (a release does it)
- 2026-12-18 | Hotfix: the dashboard switch "Ontwikkelaar" is each player's own, also for the test account that
  follows grandma's settings (there it was greyed out and the game read grandma's record only; the owner on 1.0.3: "I
  cannot wear the 999 stuff as developer"); regression tests in t_dash.js and t_grandma.js | claude/project-thread-qbmo49
  | nothing new to see (the switch is no longer grey for the test account on the dashboard) | no rules, no functions,
  no new APK; needs the family dashboard published (a release does it)
- 2026-12-18 | Website: the home page shows the Google Play name "Omajong: Oma's Mahjong Puzzle" and the short
  description (nl + en) above the headline, and uses them as its title, search text, share name and schema.org app
  data (config.json appName, shortDescEn/Nl; change them together with Play Console); test t_site_name.js |
  claude/project-thread-thymtx | stills OK'd by the owner on 2026-12-18 ("OK"; project files website/play-name/) |
  no rules, no functions, no new APK; LIVE on omajong.nl since 2026-12-19 (site only: the website files went to main
  in 57a2cb2 on the owner's "go"; the game stayed 2.02.3)
- 2026-12-19 | Improvements from the 19 Dec sweep: 🌐 Iedereen ranking chip (only players who said yes; one question
  above her own row, a Settings switch, privacy page line + date; strangers get no heart or card; a player without
  family starts there; top 50 + the few around me); no 🎁 without family; shop opens on Avatars, tabs are a picture
  over a word, wardrobe parts one swipe row; win title by oma/opa mark or name, no solo line, Ranglijst/Menu buttons;
  Settings: Sluiten under "Hoe speel je?", rare actions below; levels page scrolls as one on whole rows; player card
  shows all stars and both routes; loss pop-up drops a share under 10%; plurals for 1, chest text, Spieken "4
  seconden", music names wrap; tests t_world.js, t_improve_1219.js | claude/project-thread-ggymtp | stills OK'd by
  the owner on 2026-12-19 ("Ok"; project files improvements-19dec/built/) | RULES: publish rules.json (scores/ stLv,
  zLv, world); no functions, no new APK; the privacy page change goes live with the website
- 2026-12-19 | Bug fix: in a family the ranking (row, card, win screen, climb, passed pop-up) showed the day someone
  joined the family as "last online" (a family card's t is the join time), so many players read "gisteren" (the
  owner: "a lot of players in the ranking last online yesterday but I know it's been longer"); the phone now reads
  scores/<pid>/t per member; regression test in t_family_ranking.js | claude/project-thread-mwa39q | nothing new to
  see (a wrong word goes, the real last visit shows) | no rules, no functions, no new APK

## Since 2.02.4 (released as 2.02.5, shown as Versie 1.0.5, on 2026-12-19)

- 2026-12-19 | Tool: database rules and functions go live by themselves (the owner: "Is there a way we can automate
  the rules.json updates?"). Workflow "Deploy" (tools/deploy.yml) after a push to main: compares the live rules with
  rules.json, publishes when they differ and reads them back (tools/publish_rules.js, keyless as github-rules@), then
  deploys the functions when source/functions changed (github-functions@). The old GitHub functions deploy failed
  because its service account had never been created; the owner made both with tools/setup_deploy_accounts.sh. Test
  t_rules_publish.js | claude/project-thread-wd4f7v | nothing to see | put on main at once with the owner's yes
  (19 Dec 03:46 CET) to publish the 1.0.4 rules (stLv, zLv, world); no game change, no new APK
- 2026-12-19 | How to play: Settings > Hoe speel je? (and a level 1 for a player who has not seen it, not a new player:
  she still plays the first lesson) opens a small film pop-up like Bevroren stenen: one pile that plays itself (covered
  tile stuck, free tile to a slot, pair gone, free = nothing on top + one side open), one short line, Begrepen, then
  "Uitleg over stenen" and the language on one row; the old long text with the tray picture is gone (the owner: "way
  to big and unclear in the picture"). In Uitleg over stenen, Zo speel je and De wekker open that same pop-up (a clock
  film: 5 → 5 covered, 5 → 4, 3 → 2 "Op tijd!") instead of the full-screen lessons; first meetings keep the played
  lessons. Test t_how_to_play.js | claude/project-thread-hoy8fo | stills OK'd by the owner on 2026-12-19 ("ok";
  project files how-to-play-19dec/) | no rules, no functions, no new APK
- Hotfix "Nieuwe familie" refused (the owner's phone, 19 Dec 04:14 CET, "Dat lukte niet. Heb je internet?"): a new family
  and its invite were stamped with the phone's clock, and the rules take those only when not in the future (t <= now), so
  a phone clock a few seconds ahead could never make a family. createWrite/joinWrite now send the database clock
  ({'.sv': 'timestamp'}); a refused family or join logs circle_fail with the HTTP status. Test t_server_time.js (every
  rule with a strict "<= now" against the game's writes) + emulator line | claude/project-thread-ish1s8 | no stills
  (nothing to see) | no rules, no functions, no new APK
- 2026-12-19 | Family week: a grandma (👵/👴 mark, or grandma herself) gets extra family week points right after a win
  that gives week points, so she often ends just above the best non-grandma (the owner, 19 Dec: option A, nothing on
  screen tells about it). Close behind (40 pt or less): at most 40% of the win; far behind: up to 3x the win; at most
  200% of her real week points a week; only up to 1-6 pt above the best other. Only her family cards carry it (wkPts,
  prevWkPts, dPts); scores/ keeps her real points (🌐 Iedereen for strangers, cups, records); family members see the
  family number in 🌐 Iedereen. Numbers in LIFT_RULES (family/lift.js). Test t_lift.js | claude/project-thread-np4gf7 |
  stills OK'd by the owner on 2026-12-19 ("OK"; project files grandma-lift/gebouwd-stills.jpg) | no rules, no
  functions, no new APK
- 2026-12-19 | Families and invites (the owner: "We need players to want to create their own families and mostly invite
  more people"): (1) 🎯 Daag iemand uit on the win screen, once a day, after a win without helpers on any level (steep
  or 🌻 sunny): the challenge carries the sender's board exactly as dealt (challenges/<code>, b + z), the receiver plays
  that board free without helpers and without touching their own progress, a win is reported (a loss never), then "Speel
  mee in <familie>"; the sender hears every result on the next start ("Je uitdaging is gespeeld!", also later and when
  someone gets faster) and can try again; (2) free places row "Wie mist er nog?" in the family list and on the win
  screen; (3) the +2 places bonus told (owner panel line, invitees asked after a week to pass it on), full family offers
  an own family; (4) invite sheet with Vrienden first and a picture of the real ranking screen (names on it, privacy page
  says so); (5) the inviter hears who joined + earned piece Welkomstbloemen; (6) shared family week goal (Samen
  weekdoel, chest +15 coins); (7) omajong.nl invite page names the family and the challenge (🌻 Level 25, time to
  beat); family panel buttons reworked; site counter hidden until it has the real number; privacy page lines; dashboard
  counters. The win screen shows the family line first, the challenge on a later win that day. Tests t_family_grow.js,
  t_challenge.js, popups, site, emulator lines | claude/project-thread-cpb71b | stills OK'd by the owner on 2026-12-19
  ("update privacy page and ok", sunny challenge stills "ok"; project files family-invites/built/) | rules change
  (challenges/) goes out with the release's automatic rules publish; no functions; no new APK
- 2026-12-19 | Seintjes at the player's usual play time + "someone passed you" seintjes (the owner: "The seintjes should
  be pushed more on their normal play time not when they decide", "we want them to be send when someone passes them in
  any way", "Push to have seintjes on in a easy way"): the daily seintje comes at the first game of the day (last 14
  play days, to the quarter; Eerder/Later gone); a push seintje when someone passes you in the family week, family
  all-time or 🌐 Iedereen, to everyone whose phone allows notifications; max 3 a day, quiet at night except in hours the
  player often plays (night passes wait to the play time); own switch "🏃 Iemand haalt je in"; "🔔 Zeg het me meteen"
  in the passed pop-up and a small line on the ranking while seintjes can't come; passed pop-up = compact ranking card
  head of the passer with a gold "X haalde je in" banner; the seintje picture = the golden week race with the player
  right behind you (exact passer: next APK). Tests t_remind_plan, t_remind_game, t_remind_push, functions
  passed.test.js, emulator lines | claude/project-thread-1fw7tt | stills OK'd by the owner on 2026-12-19 ("OK";
  project files seintjes-play-time/) | rules (push/, scores .indexOn world) and functions passedFamily, passedWorld,
  passedTest, passedLater go out with the release's automatic deploy; one-time IAM role "Firebase Cloud Messaging API
  Admin" for the functions' service account; no new APK

## Since 2.02.5 (released as 2.02.6, shown as Versie 1.0.6, on 2026-12-19)

- Familie maken quick + invite sheet calm (the owner, 19 Dec: "Making a family felt a bit slow", "a big screen quick then
  going to a smaller screen. Looks yellow and green"): busy text at once, the invite sheet right after the save with the
  pass server call and reads behind it; the picture box waits with the logo and family name (no dark block), keeps its
  size, no bounce on opening. Tests t_pass.js "quick", t_invite_sheet.js | claude/project-thread-ish1s8 | stills OK'd
  19 Dec 11:57 CET (family-quick/overzicht.jpg) | no rules, no functions, no new APK

## Since 2.02.6 (released as 2.02.7, shown as Versie 1.0.7, on 2026-12-19)
- Clock number keeps one spot for the whole level (owner, 2026-12-19, level 220: the number sat on a covered clock's lower
  edge, over the tile below, and jumped above the tile once free, so the clock looked a layer lower): `Layouts.clockSpot`,
  top right / top left / inside the lower part (18 levels). Test t_clock_spot.js | claude/project-thread-7b7z1q | stills
  OK'd 19 Dec 12:14 CET ("Good fix for 220"; project files clock-220/) | no rules, no functions, no new APK
- 2026-12-19 | Samen deze week (family week goal on the ranking) is one slim row: 👪 Samen, the bar with a marker per
  player and the chest, the count or ✔ Gehaald; room above and below (it sat right on the ranking list, 102 px tall);
  a tap explains it (the owner on 1.0.6: "Didnt we fix samen deze week being smaller and not touching other stuff").
  Regression test in t_family_grow.js (height, room above/below, All-time too) | claude/project-thread-cpb71b | stills
  OK'd by the owner on 2026-12-19 ("Samen deze week ok"; project files family-invites/built/samen-smal.jpg) | no rules,
  no functions, no new APK
- 2026-12-19 | Invite for another family than the one on screen shows THAT family: the message's place, the ranking under
  the sheet and after Sluiten (the saved list says which family it is of; chips, home button, join/leave too). The invite
  picture works in the Android app (file:// could not read the logo, styles and fonts: they come from the website) and is
  the inviter's whole ranking screen with their own theme and background, shown small beside the message (owner 1.0.6:
  "it shows that family ranking in the message and when I click sluiten", "Show the real ranking fitting for that
  screen"). Tests t_family_switch.js, t_invite_sheet.js (file://) | claude/project-thread-ish1s8 | stills OK'd 19 Dec
  12:48 CET (project files family-switch/) | no rules, no functions, no new APK; needs the website publish
  (firebase.json lets the app read icon192.png, nunito fonts, style.css), which the release does by itself
- 2026-12-19 | Passed seintjes hotfix + which ranking (the owner: "I got a message that blind passed me but he didn't. He
  was already ahead of me", "Passed you in weekly ranking or all time ranking for family x. You can have more familys",
  "No calendar logo in the popup for weekly ranking only for daypuzzle"): 🌐 Iedereen no longer judges the passer's own
  family (judged on scores/ real points, while the game shows family members with their family card's points, which
  carry a grandma's lift; passedFamily judges them); the seintje's title names the family (or 🌐 Iedereen), the text
  the ranking ("deze week" / "in 🏆 All-time"), a night's list per name when they differ; the in-game passed pop-up says
  "Jij staat nu 3e in 🏆 All-time van <familie>"; the win screen's week lines and the week climb pop-up without 📅 (the
  ranking page's own "📅 Deze week" tab unchanged). Tests functions/test/passed.test.js, t_passed.js,
  t_real_rankings.js (red on the old code) | claude/project-thread-1fw7tt | stills OK'd by the owner on 2026-12-19
  ("Okay fine"; project files seintjes-play-time/5, 6, 7) | functions passedFamily, passedWorld, passedLater redeploy
  by themselves with the release; no rules, no new APK

## Since 2.02.7 (released as 2.02.8, shown as Versie 1.0.8, on 2026-12-19)
- 2026-12-19 | The name is Oma's Mahjong again (the owner: "We are going for Oma's Mahjong in the app and website. Change
  everything now"): game texts, home heading, manifest, Android app name and the reminder's sender, the whole website
  (header fits down to 320 px, home gallery picture), purchase mails, Mollie payment lines, mail sender name, dash
  titles. Google Play name "Oma's Mahjong Puzzle" (his pick), but no title on the site says Puzzle ("Dont mention Puzzle
  in titles on the site"). Stays Omajong: omajong.nl, mail addresses, Omajong.apk, log tags, and the KvK business name
  "Omajong (eenmanszaak)" in privacy/terms/contact. Tests t_brand_name.js (red on the old code), t_site_name.js |
  claude/project-thread-kk4hti | stills OK'd by the owner on 2026-12-19 13:22 CET (project files rename-omas-mahjong/) |
  NEW APK for the name under the Android icon, normal update, no forced install (owner: "Leave it to normal update");
  functions (mail/Mollie texts, SMTP_FROM) redeploy by themselves with the release; no rules. The owner changes the
  Play Console app name and uploads the new feature graphics + screenshot 1 (project files play-store/graphics-1.0/)
- 2026-12-19 | Ranglijst: the moves on opening are calmer and no longer jump ahead (the owner on 1.0.5, 06:43: "it looks
  like the animation is faster now if you go to the screen. Too fast"). A redraw when fresh scores came in counted from
  the first draw instead of what the screen showed, so the run jumped ahead; now it reads the running animation
  (`raceAt`). The run takes 1.4 s after the screen's fade, the others come one by one, the list glides to my row after
  the run. Write-up and how to check: `analysis/rank-anim-2026-12-19.md`. Test in t_f_ranking.js | claude/rank-anim-calm
  | the owner, 19 Dec 15:14 CET: "The animation but write it up and let me check it if its still there in another
  session" (no new screens: same screens, slower; recording Ranglijst binnenkomen.mp4) | no rules, no functions, no new APK
- 2026-12-19 | Test app number: test builds count from the newest released version (the owner's test app showed
  "5.100192" while 1.0.7 was out, because a release bumps the number on main only and next kept 2.02.5).
  tools/test_bundle.py takes the highest of save.js and the versions this file names. Regression test in t_test_app.js
  (red on the old script) | claude/project-thread-kk4hti | nothing to see in the game (tool only) | no rules, no
  functions, no new APK
- 2026-12-19 | Test app only: its player gets 1000 coins and the owner's look (Zonnebloem tiles on Zonnebloemveld) once
  (owner: "Show me the test app in my theme I use on the normal app and with 1000 coins"; main.js TEST_SEED, raise v to
  give it again). Never in the real app. Test in t_test_app.js | claude/project-thread-kk4hti | nothing new to see in
  the real game | no rules, no functions, no new APK
- 2026-12-19 | Test app only: TEST_SEED v2 puts on the owner's real background Sterrennacht ('night', seen in his phone
  screenshot) instead of Zonnebloemveld, coins back to 1000 once (owner: "I don't have the same background then my normal
  account") | claude/project-thread-kk4hti | nothing new to see in the real game | no rules, no functions, no new APK
- 2026-12-19 | Test app hotfix: the player is claimed in the test area too. The first test builds (15 Dec) played in the live
  area and claimed the player there; the phone never claimed in test/, so making or joining a family was refused in the
  test app (owner: "Can't make a family in the test app?"). A claim counts only in its own area; live phones unchanged.
  Test in t_auth.js | claude/project-thread-ish1s8 | nothing to see, no stills | no rules, no functions, no new APK
- 2026-12-19 | Ranking: the 🌐 Iedereen chip sits top left, before the family chips, as a small round globe without text
  (owner: "The 🌎 should go to the left in the top and not have text"); aria-label keeps Iedereen/Everyone. Test in
  t_world.js | claude/project-thread-tarcg2 | stills OK 19 Dec 17:54 CET (project files ranking-globe/) | no rules, no
  functions, no new APK
- 2026-12-19 | Auto-finish on the sunny route: from sunny level 6 for a player whose steep route is at 50+ (where the
  steep auto-finish already starts), same +2 coins on a fresh board; sunny 1-5 never (owner: "After the first 5 levels in
  sunny route. If a player already gets auto finish from steel route it should also do the auto finish on sunny route").
  RULES.autoFinish.sunFrom. Test in t_finish.js | claude/project-thread-e527xv | stills OK 19 Dec 19:51 CET (project
  files sunny-auto-finish/) | no rules, no functions, no new APK
- 2026-12-19 | Cleanup, nothing changes for players: 56 obsolete notes, throwaway tools and old test logs removed from
  source/analysis and source/tools; dead game code removed (10 unused functions, 35 unused texts, 21 unused style
  rules); AGENTS.md and READMEs without history-only sections and with today's rules (first 250, Familie, automatic
  deploy) (owner: "go through all docs and code and delete what is obselete") | claude/project-thread-1b15rb | nothing
  to see, no stills | no rules, no functions, no new APK
- 2026-12-19 | Thread branches clean themselves up, nothing changes for players: the workflow "Branches" deletes a
  claude/ branch once its work is in next or main (a day after its last commit) and puts one that sat untouched for 7
  days away on the branch archive/threads before deleting it (owner: 36 branches "Seems like a lot", card "Automatic
  cleanup"). Test in t_branch_cleanup.js | claude/project-thread-1b15rb | nothing to see, no stills | no rules, no
  functions, no new APK
- 2026-12-19 | The website and the web game move to omasmahjong.nl (owner: "Can we make omasmahjong.nl the public facing
  site? it fits the new name better"; "I want this move to happen without players noticing and informing"). Two Hosting
  sites from one build: `omasmahjong` serves everything; `omajong` keeps /play/, apk.json, Omajong.apk and /edit/ for
  good and forwards every website page with a 301 (query kept, so ?c= invites and ?ref= links work). Browsers at
  omajong.nl/play/ hop over silently with their save (handover code, ?stil=1, no screen, no welcome); home-screen apps
  at the old address keep playing there quietly. Android apps update from omasmahjong.nl/play/. The site's invite
  clipboard stays in the omajong.nl form (old APKs read only that); the APK reads both hosts from this release on.
  Mail stays @omajong.nl; the Mollie return address (functions SITE) stays omajong.nl until Mollie approves the new
  domain. The Website workflow deploys the new site first and forwards the old one only once https://omasmahjong.nl/
  answers (tools/check_old_site.js checks it). Tests t_domain_move.js, t_move.js (+2) | claude/project-thread-rzzzh7 |
  owner tapped "Yes, release when Connected" 19 Dec 22:19 CET (help page still in project files omasmahjong-domain/;
  no move screen by his wish) | no rules, no functions change, Android part rides along with the normal APK update

## Since 2.02.8
