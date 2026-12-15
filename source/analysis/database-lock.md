# Database lock (step 2), December 2026

Until now anyone with the database address could read and overwrite every score, play log and recording.
This change ties every player to the phone that plays it, so only that phone (and the owner) can change its data.

## How it works

- **The phone** signs in invisibly with an anonymous Firebase account (`www/js/core/auth.js`, plain REST, no SDK).
  It claims its player id once: `owners/<pid> = { uid, t }` and `pidOf/<uid> = <pid>`, in one write. The account
  is kept in `localStorage['omamj.auth']`, outside the saved progress, so wiping progress or a restore keeps it.
  Every database request sends the token (`dbUrl()` adds `?auth=`). If Google cannot be reached the game simply
  sends without a token and tries again a minute later: nothing stops the game.
- **the owner** signs in on the dashboard with Google (`site/dash/auth.js`, Firebase JS SDK from gstatic). His account
  is the admin once `admins/<his uid> = true` is set by hand in the console. The admin reads everything and writes
  settings, hearts on someone's behalf and restore codes.
- **New phone:** the dashboard writes the code to `restoreCodes/<CODE> = { pid, t }` (no longer into `plays/cfg-*`,
  which other phones can read). The new phone reads that one code, claims the player with it (the rules check the
  code and its 24 hours), then reads the play log and rebuilds the save as before.

## What the strict rules allow (`firebase/rules.json`)

| Path | Read | Write |
| --- | --- | --- |
| `scores/<pid>` | any signed-in phone (ranking) | owner, admin |
| `hearts/<to>/<from>` | any signed-in phone | sender (owner of from), receiver (seen marker), admin |
| `plays/<pid>` | owner, admin | owner appends; owner may delete all |
| `plays/cfg-<pid>` | any signed-in phone (grandma's look-alike reads hers) | admin; owner only the "code used up" event |
| `plays/msg-<to>`, `plays/gift-<to>` | receiver, admin; a sender its own item | any signed-in phone, in its own name (`from`) |
| `replays/<pid>` | owner, admin | owner; expired ones deleted by the cleanup |
| `forecasts/` (old prediction test) | admin | admin |
| `owners/<pid>` | any signed-in phone | first claim, a valid restore code, admin; owner may delete |
| `pidOf/<uid>`, `restoreCodes/`, `admins/` | own entry / one code / admin | see above; `admins/` only in the console |
| `handover/<code>` (moving the web game to omajong.nl) | one code | owner of its pid creates it; claim within 1 hour; owner deletes |

Players who are not signed in get nothing. `test-` players stay open to signed-in testers. The owner may delete
everything of its own (for "delete my data", built in the circles thread). Checked with 94 cases in the emulator:
`EMULATOR_JAR=... node source/tests/lock_rules_emulator.js`.

## Rollout

1. Console step 1 (owner): Authentication, sign-in methods Anonymous and Google on; `dennis10276.github.io` in
   the authorized domains.
2. Put the Web API key in `FIREBASE_KEY` (`www/js/rules.js`; done 2026-12-14, tests keep sign-in off unless they
   set `window.__fbKey`) and release the game and dashboard (owner approves).
3. Publish `firebase/rules-transition.json` (owner): today's open rules plus the new nodes, so new apps can claim
   while old apps keep working.
4. Dashboard: "Inloggen met Google", copy the uid it shows, set `admins/<uid> = true` in the console (Data tab).
5. Wait until the dashboard line "Telefoons aangemeld" shows every player of the last 30 days. An app updates
   itself the next time it opens.
6. Make a database secret (Project settings, Service accounts, Database secrets) and store it as the GitHub secret
   `FIREBASE_DB_SECRET` in the **oma-mahjong-hub** repository (the nightly replay archive job runs there), so it keeps
   working.
7. Publish `firebase/rules.json` (owner). Undo: publish `rules-transition.json` again.

A player whose app was still old at step 7 is not lost: its writes are refused until the app updates itself on the
next open, then it claims its unclaimed player as usual.

## Known limits

- Anyone can make an anonymous account with the public key, so "signed in" alone does not keep strangers out of
  the ranking and hearts. Narrowing those reads to people in the same circle is the circles work.
- Until step 7 a stranger could claim a real player's id first. With a family-sized game that risk is small, and
  the admin can rewrite `owners/<pid>` in the console.
- Do not switch on automatic clean-up of anonymous accounts (Identity Platform): a deleted account loses its player
  until a restore code is used.
- Google sign-in inside the game (to recover progress without a code) needs the native Android sign-in after the
  Gradle move; Google blocks its web sign-in inside an app's WebView. Restore codes cover new phones until then.
