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

## Since 2.01.5
- 2026-12-17 | Site visitors part 2: the owner's own visits show as 🏠 Jij and are never counted (browser marked once with
  omajong.nl/?ik=beheer, or an admin's player id), G mark for Google-linked players (no e-mail), dash/live: app card
  first, Website card smaller (numbers line, Wie deed wat, tables under Meer cijfers); privacy line on the G mark |
  claude/project-thread-jf11vj | stills OK'd by the owner on 2026-12-17 | no rules, no new APK; functions deploy siteHit
