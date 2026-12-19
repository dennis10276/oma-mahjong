# Oma's Mahjong Cloud Functions (the Familiepas purchase check)

Design, accounts and switch-on order: `source/analysis/familiepas.md`.

- `npm ci && npm test`: the tests (no Google access needed). The GitHub workflow "Functions" runs them on every push.
- Deploy (needs Firebase Blaze): by itself. The workflow "Deploy" (`source/tools/deploy.yml`) runs after every push to
  `main` (a release) that changes this folder: tests, then `firebase deploy --only functions`, always after the database
  rules (same workflow, `tools/publish_rules.js`). By hand: Actions > Deploy > Run workflow on main, what = functions;
  check = yes makes a dry run that changes nothing. It never uses `--force`: a deploy that would delete a live function
  stops and says so. Fallback from Cloud Shell, from a fresh clone of main:
  `cd ~ && rm -rf fn && git clone --depth 1 https://github.com/dennis10276/oma-mahjong.git fn && cd fn/source/functions && npx firebase-tools deploy --only functions --project oma-mahjong`.

## Deploying from GitHub

Keyless, like the website: GitHub proves to Google that the run comes from dennis10276/oma-mahjong (pool `github`,
provider `oma-mahjong-repo`) and may then act for a few minutes as one of two service accounts:
`github-rules@` (Firebase Realtime Database Admin only: publishes `source/firebase/rules.json`) and `github-functions@`
(Cloud Functions, Cloud Run, Eventarc, Scheduler, Artifact Registry, Pub/Sub; Secret Manager read only; may act as
`omajong-pass@` and the default compute account). The owner made them once with `source/tools/setup_deploy_accounts.sh`
(Cloud Shell; safe to run again). Before 19 Dec 2026 the deploy failed with "Failed to authenticate, have you run
firebase login?": `github-functions@` had never been created (Google answered 404 to GitHub's sign-in). A deploy that
fails on a missing permission names it in the log ("Permission X denied"): add that role to the script and run it again.
- Secrets (Secret Manager; never in git, never in a chat): `firebase functions:secrets:set MOLLIE_API_KEY`,
  `firebase functions:secrets:set SMTP_PASSWORD`. Settings with defaults: `SITE`, `API_URL`, `SMTP_HOST`
  (empty = no confirmation e-mail). `SMTP_USER` defaults to the Brevo login; override it in a `.env.oma-mahjong` file here if it changes.
- `siteHit` is the website's visit counter (`lib/site.js`): no secrets, at most 2 instances, writes only `ops/site/`.
- `passedFamily`, `passedWorld`, `passedTest`, `passedLater` are the "someone passed you" seintjes (`lib/passed.js`): database
  triggers on circle cards and 🌐 Iedereen score lines, and a 15-minute sweep for passes made at night. They send with
  Firebase Cloud Messaging, so the service account below needs the role **Firebase Cloud Messaging API Admin**
  (`roles/firebasecloudmessaging.admin`) once. They need `push` and the `scores` index on `world` from rules.json.
- Runs as `omajong-pass@oma-mahjong.iam.gserviceaccount.com` in europe-west1, at most 3 instances per function.
- Logs: Google Cloud console > Logging, or `firebase functions:log`. Test purchases say `test: true`.
