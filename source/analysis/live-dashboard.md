# Live dashboard (dash/live/), December 2026

The business side of the game on one page, next to the family dashboard (which follows one player at a time).
Built 14 December 2026 on branch `claude/project-thread-90tuh4` (on top of the Familiepas branch
`claude/project-thread-ip0yzz`). Published with the rest of `source/site/dash/` (`release.py`, or
`release.py --dashboard-only`), at `.../oma-mahjong/dash/live/`; it moves with the game to omajong.nl.

## What it shows

| Panel | From | Warns when |
| --- | --- | --- |
| Nu doen | everything below | see the other rows; urgent (red) first |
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
- The payment panels stay empty until the Familiepas is switched on (combined release).
