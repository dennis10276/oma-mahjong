# omajong.nl — the public website

Dutch at the root, English under `/en/`. Plain HTML pages, one stylesheet, one small script, no dependencies.
Started 2026-12-14 on branch `claude/project-thread-9ezrd1`. Not live yet: the owner approves hosting, DNS and going live.

## Pages

| key | Dutch | English | what |
|---|---|---|---|
| home | `/` | `/en/` | the pitch, how it works, prices, the story |
| invite | `/uitnodiging/?c=<code>&van=<name>` | `/en/invite/` | where invite links land (not in the sitemap) |
| pass | `/familiepas/` | `/en/family-pass/` | the Familiepas; the web buy button for iPhone/browser (Mollie, not built) |
| help | `/hulp/` | `/en/help/` | questions, installing on iPhone/Android, new phone, circles |
| privacy | `/privacy/` | `/en/privacy/` | privacy policy (from the Play draft, renamed and extended) |
| terms | `/voorwaarden/` | `/en/terms/` | rules for playing together (Play user-content policy) and the pass |
| delete | `/verwijderen/` | `/en/delete/` | data deletion page (Play asks for this URL) |
| contact | `/contact/` | `/en/contact/` | e-mail and the business details a seller must show |
| | `/404.html` | | both languages |

Yellow `[TODO]` marks are things only the owner can fill in (name, address, KvK, dates) or that wait for other work
(circles, Mollie, Play link). `build.js --live` refuses while any is left.

## Build and check

```
node source/website/build.js --check            # every page builds, one <h1> each, no broken link or asset
node source/website/build.js                    # -> source/website/dist/
node source/website/build.js --preview <dir>    # links end in index.html, for opening without a server
```

Pages are fragments in `pages/<lang>/<key>.html`; `build.js` wraps them in the shared header and footer and fills in
`{{link:<key>}}`, `{{alt}}`, `{{root}}` and `{{cfg:<name>}}` (from `config.json`). A new page needs both languages
and a line in `PAGES` in `build.js`. Fonts come from `source/www/fonts`, pictures from `source/site/img`.

The links to the game (`data-game`) take the invite code along as `?kring=<code>`, which the circles work
(`claude/project-thread-8lg8kz`) reads at boot. After the game move, the game shares
`omajong.nl/uitnodiging/?c=CODE&van=NAME` (`/en/invite/` for English players): keep the `c` and `van` names.
Codes are 8 characters from ABCDEFGHJKLMNPQRSTUVWXYZ23456789.

## Languages: English first

Dutch pages keep their addresses (root, `/uitnodiging/`, `/privacy/` ...), English lives under `/en/`. Because
Oma's Mahjong launches and advertises in English (owner, 15 Dec 2026), a Dutch page sends a first-time visitor whose
browser languages include no Dutch to its English twin (query and #hash kept); search robots and anyone who
clicked the language switch (stored in localStorage) stay put. `x-default` in hreflang points to English. The
404 page never redirects.

## Hosting (recommended: Firebase Hosting in the existing `oma-mahjong` project)

- `firebase.json` / `.firebaserc`: site `omajong` in project `oma-mahjong` (create the site once in the Firebase
  console, Hosting > Add another site; check the project id there).
- `.github/workflows/website.yml` (source: `source/tools/website.yml`, copied by `release.py`): checks every push
  that touches the website and puts the branch on a private preview address for 7 days. Going live is only by hand:
  Actions > Website > Run workflow > `live = yes`.
- No key or secret anywhere: the workflow signs in keyless (Workload Identity Federation). Google project
  `oma-mahjong` (number 397009585733) has pool `github` with OIDC provider `oma-mahjong-repo` (issuer
  `https://token.actions.githubusercontent.com`, condition `assertion.repository=='dennis10276/oma-mahjong'`). Only
  that repository may act as service account `github-website@oma-mahjong.iam.gserviceaccount.com` (role Workload
  Identity User on the account), which holds Firebase Hosting Admin, Cloud Run Viewer and API Keys Viewer.
- Domain: in Firebase, Hosting > Add custom domain `omajong.nl` (and `www` redirecting to it). It gives one TXT and
  the A records to enter at TransIP. Point omajong.com, omajong.eu and omahjong.nl at the same site as redirects.

## Second move: omasmahjong.nl (owner, 19 Dec 2026: "Can we make omasmahjong.nl the public facing site?")

omasmahjong.nl is the public address of the site and the web game; omajong.nl keeps working for good.

- Two Firebase Hosting sites from the same build (`firebase.json`): `omasmahjong` (omasmahjong.nl) serves everything;
  `omajong` (omajong.nl) forwards every website page to the same page on omasmahjong.nl (301, query kept, so old invite
  links, the Play listing's privacy and delete links and payment return links still land) and keeps serving `/play/`,
  `apk.json`, `Omajong.apk` and `/edit/`. Never use the console's "redirect the whole domain" option: it would also move
  `/play/`, and a home-screen game at omajong.nl would start empty.
- The Website workflow creates the `omasmahjong` site when it is missing, deploys it first, and lets omajong.nl forward
  only once `https://omasmahjong.nl/` answers (until then omajong.nl gets the whole site as before). After every
  deploy `tools/check_old_site.js` checks the old address (previews: fails the run; live: a warning).
- The game: `RULES.move.home` = omasmahjong.nl/play/, `RULES.move.prev` = omajong.nl/play/. Players are not told
  (owner: "I want this move to happen without players noticing and informing"): a browser at omajong.nl/play hops over
  by itself with the whole save (`silentMove`, `?overzetten=CODE&stil=1`, no screen, no welcome; an invite travels in
  the save or as `?kring=`); a home-screen app there (iPhone or Android) plays on quietly. Android apps
  update from omasmahjong.nl/play/ (older bundles keep finding omajong.nl/play/). `release.py` refuses a release while
  `omasmahjong.nl/play/version.json` does not answer.
- The invite page puts the invite on the clipboard in the omajong.nl form: apps up to APK code 129 only read that one.
- Stays omajong.nl: the mail addresses (Zoho Free hosts one domain), the Mollie return address (`SITE` in
  `functions/index.js`) until Mollie approved omasmahjong.nl as a website, the emoji font fall-back of old apps.
- Owner's steps: Firebase console > Hosting > site `omasmahjong` > Add custom domain `omasmahjong.nl` (and
  `www.omasmahjong.nl`, redirect to omasmahjong.nl), put the records it shows in TransIP DNS, wait for "Connected";
  Authentication > Settings > Authorized domains > add `omasmahjong.nl`; Mollie > Profiles > add omasmahjong.nl as a
  website; after the release Play Console website/privacy/delete links and the admin mark (`omasmahjong.nl/?ik=beheer`
  once in his own browser).

## Moving the game (built 2026-12-14, switched on in January)

Why: GitHub Pages may not host an online business, and the pass is for sale from day one.
Everything is built and tested on branch `claude/project-thread-27gef6`; nothing changes for players until the switch.

**What is built**

- The game at `omajong.nl/play/`: `python3 source/release.py --web-only <dir>` builds the browser game of the current
  version (same layout as GitHub Pages: `v/<version>/`, `sw.js`, `bundle.json`, `version.json`, the last 5 versions).
  The Website workflow puts it in `dist/play/` of every preview, and of the live site once `config.json` has
  `"gameOnSite": true`. From then on every push to main (a release) puts the site live again. `firebase.json` lets the
  Android app read `play/bundle.json` and `play/version.json` from another origin (CORS) and never caches them.
- One switch in the game, `RULES.move.on` (`www/js/rules.js`, `features/move/move.js`):
  - Android: `UPDATE_URL` becomes `https://omajong.nl/play/bundle.json`. Progress stays (it lives in the app).
    GitHub Pages keeps publishing `play/` too, so a phone that was offline still finds the version that sends it on.
  - Old web address: every start shows "Oma's Mahjong verhuist". It writes `handover/<8 chars> = { pid, t, save }` (the
    whole save, only the owner of pid may write it, valid an hour) and in a browser goes to
    `omajong.nl/play/?overzetten=<code>` with one tap. A home-screen app on an iPhone cannot take its storage along
    (a new home-screen app shares nothing with Safari), so it shows the code with the steps: open omajong.nl/play in
    Safari, add it to the home screen, open the new icon, type the code. "Later" plays on; the screen comes back at
    the next start. A player who never played is simply sent on. When no code can be written (not signed in), a
    browser carries the save in the address (`#verhuis=`, never sent to a server).
  - New address: `?overzetten=<code>` or a typed 8-character code (name screen "Ik speel al op een andere telefoon",
    Settings, or the question a fresh iPhone home-screen app asks once) claims the player with
    `Auth.claimWithCode` and puts the exact save back (coins, themes, everything). The used code is deleted, except in
    Safari on an iPhone (the home-screen app still needs it). A welcome follows.
  - Invite links become `omajong.nl/uitnodiging/?c=CODE&van=NAME` (`/en/invite/` in English); the terms link goes to
    `omajong.nl/voorwaarden/`.
- `site/moved.html`: once `RULES.move.on` is set, `release.py` publishes it as the GitHub Pages front page (a signpost
  to omajong.nl, both languages). Keep GitHub Pages up for at least six months.
- The dashboard (`dash/`) is for the admin only and stays on GitHub Pages until the hub takes it.
- Database rules: `handover/<code>/save` (text, at most 300 000 characters) is new in `rules.json` and
  `rules-transition.json`. Tests: `tests/t_move.js` (game), `tests/lock_rules_emulator.js` (rules).

**Switch-over (January)**

1. Firebase console (owner): Authentication > Settings > Authorized domains > Add domain `omajong.nl` (and
   `omajong.web.app`). Google Cloud console > APIs & Services > Credentials > the Browser key: if "Application
   restrictions" is set to Websites, add `https://omajong.nl/*`, `https://omajong.web.app/*` and
   `https://omajong--*.web.app/*` (previews). If it says None, nothing to do.
2. Publish the rules with `handover/.../save` (they go with the lock rules).
3. Test on a preview: Actions > Website > Run workflow on the branch (live = no); open the preview's `/play/`.
4. The site live with the game: `"gameOnSite": true` in `config.json`, then Actions > Website > live = yes.
   Check `https://omajong.nl/play/version.json` answers.
5. Release with `RULES.move.on = true` (`release.py` refuses while step 4 is not done). Android phones follow at their
   next update check; web players see "Oma's Mahjong verhuist" at their next start; GitHub's front page becomes the signpost.
