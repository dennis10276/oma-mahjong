# omajong.nl — the public website

Dutch at the root, English under `/en/`. Plain HTML pages, one stylesheet, one small script, no dependencies.
Started 2026-12-14 on branch `claude/project-thread-9ezrd1`. Not live yet: Dennis approves hosting, DNS and going live.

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

Yellow `[TODO]` marks are things only Dennis can fill in (name, address, KvK, dates) or that wait for other work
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
Omajong launches and advertises in English (Dennis, 15 Dec 2026), a Dutch page sends a first-time visitor whose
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

## Moving the game (planned for January, not done)

Why: GitHub Pages may not host an online business, and the pass is for sale from day one.

1. Ship the game with the website: `release.py` copies the built `play/` into the website's `dist/play/`; `gameUrl`
   in `config.json` becomes `/play/`.
2. Android (APK and later Play): the game runs from the app's own files and only downloads updates. A release changes
   `UPDATE_URL` in `www/js/core/update.js` to `https://omajong.nl/play/bundle.json`; every phone that takes that
   update follows the new address. Progress stays (it lives on the phone, not on a website). GitHub Pages keeps
   publishing `bundle.json`/`version.json` for about three months for phones that were offline.
3. iPhone and browser: their progress is tied to the address `dennis10276.github.io`, so it does not move by itself.
   The last game version on the old address shows "Omajong verhuist": it makes a one-time handover code from the
   player's own save (like today's restore code, but made by the phone itself), opens
   `omajong.nl/play/?overzetten=<code>`, and the new address restores it. iPhone players then add the new icon to
   their home screen and remove the old one. The old address keeps a small page that sends people on for at least
   six months. Needs the database lock (each phone owns its player) so a handover code can move ownership safely.
   The lock branch (`claude/project-thread-lpegbj`) has room for it: the old address writes `handover/<CODE>` =
   `{ pid, t }` (owner only, create-only, 6-12 of A-Z0-9, server time); the new address calls
   `Auth.claimWithCode(pid, code)` (`js/core/auth.js`, accepted for 1 hour) before reading `plays/<pid>`, then
   deletes `handover/<CODE>`. Add `omajong.nl` to Firebase Auth's authorized domains before the move.
4. The dashboard (`dash/`) is for Dennis only and can stay where it is until the hub takes it.
