# Live dashboard (dash/live/), December 2026

The business side of the game on one page, next to the family dashboard (which follows one player at a time).
Built 14 December 2026 on branch `claude/project-thread-90tuh4` (on top of the Familiepas branch
`claude/project-thread-ip0yzz`). Published with the rest of `source/site/dash/` (`release.py`, or
`release.py --dashboard-only`), at `.../oma-mahjong/dash/live/`; it moves with the game to omajong.nl.

## What it shows

| Panel | From | Warns when |
| --- | --- | --- |
| Nu doen | everything below | see the other rows; urgent (red) first |
| Website (the owner, 2026-12-17: "who did what on my site") | `ops/site/day/<date>` (31 days) and `ops/site/trail/<date>` (today and yesterday; 7 days on "Meer dagen"), written by the Cloud Function `siteHit` | (shows: visits per day, into the game, new players from the site, app downloads, the Familiepas funnel, where visitors came from, buttons, pages, device and language, and every visit step by step) |
| Terugkomen (2.02, the owner 2026-12-17) | `ops/back`, written each night by the hub's job (`tools/return_stats.js`) | the night's count failed; numbers older than 36 h |
| De app | `play/version.json`; newest `plays/<pid>` event per player seen this week (`v`, `dev`); last 24 h of events of players seen today (`open`, `end`, `err`, `pass_error`); GitHub workflow runs APK, AAB, Website, Functions (public API) | under 80% of this week's players on the live version; app errors in 24 h |
| Spelers | `scores/` (`t`, `online`), `owners/`, `founders/count` | (shows who is not signed in yet: the strict rules wait for that list to be empty) |
| Kringen | `circles/` (kinds, members, states as in the game, passes ending within 30 days) | |
| Uitnodigingen: wie bracht wie (the owner, 2026-12-16) | `circles/` members (`via` invite code, `j` join level) and `invites/` (`by` inviter); the family circle (`kind: legacy`) is left out | (shows: new players, how many own a circle, how many were invited, how many of the invited invite on (k), generations, top inviters, a tree of who brought whom, and who sits in whose circle) |
| Betalingen | `passOrders/`, `passPending/`, `passCheckout/` (e-mail addresses are never shown), `passApi/status` once `RULES.circles.pass` is on | server down; an order stuck in `granting` over 1 h; a Play purchase without a circle after 1 day; a paid website order without confirmation mail; a paid pass on a deleted circle |
| Meldingen en privacy | `reports/`, `blocks/`, `deletions/` | open reports; a deletion request older than 3 days |
| Wat spelers aan hebben | the newest app or level start per player this week (`th`, `bg`, `mu`, ... from `lookInfo()` in `core/telemetry.js`, from the version after 1.98); names and icons from the shop catalog | |
| Replay-archief | `ops/archive` written by the hub's nightly job | last run failed or older than 36 h |

Revenue is gross: paid passes times EUR 19.99 incl. btw, before Google's or Mollie's fees. Actions (handling a
report, the family circle) stay on the family dashboard; this page only reads.

## Website: who did what on omajong.nl (the owner, 2026-12-17)

He chose "counts plus anonymous visit trails" over counts only or a cookie banner. No cookie, no IP address, no player id:
`website/assets/site.js` keeps a random visit number in `sessionStorage` (this tab only; a new one after 30 quiet
minutes) and sends each page view, each click that matters (game buttons, family buttons, app download, store, e-mail,
phone, language, the picture strip once) and the pass steps (code found, checkout, Mollie, paid) with `sendBeacon` to
the Cloud Function `siteHit` (`<html data-hit>`, config `hitApi`). The game at `/play/` reads the same number and sends
`newplayer` when its start makes a new player (`www/js/main.js siteNewPlayer`; same tab only, so not the Android app).
`functions/lib/site.js` checks each message and writes `ops/site/day/<Amsterdam date>` (counts, kept) and
`ops/site/trail/<date>/<visit>` (steps, deleted after 30 days); `uv/uc/ue/ug` count once per visit for the funnels.
Robots (link previews, headless browsers) are not counted. `ops/` is admin read and server write already: no rule
change. The privacy page (both languages) says all this. Tests: `functions/test/site.test.js`, `tests/t_site_visits.js`
(the built site, clicks, the game, the counter and the dashboard end to end).

Goes live in three steps, each on the owner's OK: deploy the functions (Actions > Functions > deploy = yes), publish the
website (live = yes; until then nothing is counted), publish the dashboard (release, or `release.py --dashboard-only`).
The game's `newplayer` comes with the next game release.

## Terugkomen: do players come back? (2.02 part A)

Every other 2.02 change is a guess until this number is known. The page cannot work it out itself (it would need all
of `plays/`), so the private hub's nightly job (`replay-archive.yml`, 03:41 UTC, after the archive) runs
`source/tools/return_stats.js` from the game's main with the database secret:

- It downloads only the `plays/<pid>` events that are new since last night (`orderBy="$key"`, `startAt` = the last key
  it has, 1000 per page). The few fields it needs (`digest()`: open/start/end with result, route, daily date and length;
  helper events; the 2.02 events) go to the hub's `archive` branch as `stats/plays/<pid>/<YYYY-MM>.jsonl`, with
  `stats/cursor.json`. A player whose `plays/` is gone (removed, "delete my data") is dropped from it the same night.
  The first night reads everything once (about the size of `plays/`, 5.6 MB in early December); after that only the day's
  new events.
- It counts from the whole digest (`summarize()`, pure, `tests/t_a_return.js`) and writes
  `ops/back = { t, ok, run, data: "<JSON text>" }` (about 5 KB for 12 players; lists are capped at 40 players). A failed
  night writes `{ t, ok: false, err }` and keeps the last good `data`. The job prints counts only, no names.
- No rule change: `ops/` is already admin read and server write. Names and ids live only in `ops/back` (admin) and the
  private hub.

What it counts (real players only: `test-` and the hidden test account are left out; days are days in Amsterdam):

- Came back: a player's first day is their first `open`, `start` or `end`. Day 1, days 2-7 and days 8-30 after it,
  per start week. A window counts only once it is over ("nog bezig" until then). Top line: next day (day 1), within a
  week (days 1-7), and visits that end on a win (30 days), with the GameAnalytics 2026 benchmarks in small print.
- Visits: tries (`end` events) of one player with less than 30 minutes between the end of one and the start of the next
  (`dur`); a visit ends on a win, a loss (`stuck`) or a restart.
- Days without a win: 3 or more tries on a day and no win.
- Tries per route (steep, sunny `z`, daily `m: 'd'`), daily puzzle wins per day, and the current daily streak by the
  2.02 rule (won on its day or up to 2 days later; today, yesterday and the day before may still be open).
- Helpers per week: used (`peek_use`, `undo_use`), bought (`shop_buy` helper), free weekly (`peek_free`, `undo_free`),
  given after losses (`loss_gift`, `own: 0`) or pointed at (`own: 1`).
- 2.02 counters, 7 and 30 days: `best`, `loss_exit` by `to`, `loss_gift`, `petal`, `streak` by `n`, `welcome` by `tap`,
  `heart_back`, `intro` (done or skipped), `home_new`, `remind` by `a` (its kind is `rk`). Zero until 2.02 is on phones.
- Numbers to tune: `BACK_RULES` at the top of `return_stats.js`.

## Privacy

- The page holds no data. It loads only after the Google sign-in of the admin account (`../auth.js`,
  `admins/<uid> = true`); anyone else sees a sign-in note and the page reads nothing (`tests/t_dash_live.js`).
- Under the strict rules every private node it reads is admin-only. `tests/dash_rules_emulator.js` (real
  Firebase emulator) checks that the admin can make each read, and that a signed-in phone and a visitor cannot.
- `noindex`, no referrer. No personal name on the page.

## Rule changes (in `firebase/rules_circles.js`, so `rules.json`)

- `circles/` and `blocks/` get an admin `.read` at the top. Before, only `circles/<cid>` was readable, so the
  admin could not list all circles: the family dashboard's Kringen panel (`circles-admin.js`, `dbGet('circles')`)
  would have come up empty under the strict rules. Phones still read only their own circles and blocks.
- `invites/` gets an admin `.read` at the top (2026-12-16, for the Uitnodigingen panel). Phones still open one invite
  by its code only.
- New `ops/`: admin read, no writes through the rules (the hub job writes with the database secret).
- Only in the strict `rules.json`; the transition rules are not changed.

## Downloads

Never all of `plays/`. Per refresh: `scores`, `owners`, `circles`, the small pass and report nodes, the newest 10 events per
player seen this week (`limitToLast=10`, enough to find their last start) and the last 24 h for players seen today. Refreshes every 10 minutes
while the tab is visible, or with the button.

## Open

- `ops/archive` appears after the first nightly run that has `FIREBASE_DB_SECRET` in the hub's secrets (hub branch
  `claude/project-thread-90tuh4`, `.github/workflows/replay-archive.yml`).
- Terugkomen shows "Nog geen gegevens" until `tools/return_stats.js` is on the game's `main` (the hub job runs the
  game's main) and the job has run once.
- The payment panels stay empty until the Familiepas is switched on (combined release).
